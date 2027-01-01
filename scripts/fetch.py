#!/usr/bin/env python3
"""Pulls NOAA and NWS data and writes the JSON files the web pages read.

Only the Python standard library is used. If a source fails, the last good copy
is kept, so the pages show older data with its real time instead of a blank.
"""
import html
import json
import math
import re
import sys
import time
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
CFG = json.loads((ROOT / "scripts" / "config.json").read_text())
UA = "seak-weather (personal marine weather page; github.com)"
FORECAST_MAX_AGE = 55 * 60      # refetch point forecasts about once an hour
MS_TO_KT = 1.943844
MPH_TO_KT = 0.868976
errors = []


# ---------- helpers ----------
def get(url, limit=None, tries=3):
    for i in range(tries):
        try:
            headers = {"User-Agent": UA}
            if limit:
                headers["Range"] = f"bytes=0-{limit - 1}"
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=30) as r:
                return (r.read(limit) if limit else r.read()).decode("utf-8", "replace")
        except Exception as e:                      # noqa: BLE001
            if i == tries - 1:
                raise RuntimeError(f"{url}: {e}") from e
            time.sleep(2 * (i + 1))


_shared = {}


def once(url):
    """Lists that cover every area are downloaded a single time per run."""
    if url not in _shared:
        _shared[url] = get(url)
    return _shared[url]


def load(path, default):
    try:
        return json.loads(Path(path).read_text())
    except (OSError, ValueError):
        return default


def save(path, obj):
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, separators=(",", ":"), ensure_ascii=False))


def num(s):
    try:
        v = float(s)
        return v if math.isfinite(v) else None
    except (TypeError, ValueError):
        return None


def kt(s):
    v = num(s)
    return None if v is None else round(v * MS_TO_KT, 1)


def c_to_f(s):
    v = num(s)
    return None if v is None else round(v * 9 / 5 + 32, 1)


# ---------- stations (NDBC) ----------
def discover_stations(xml_text):
    """Every NDBC station inside the area, so new ones show up on their own."""
    b, known = CFG["bbox"], CFG["stations"]
    out = [dict(id=i, name=n, lat=la, lon=lo, group=g, town=t) for i, n, la, lo, g, t in known]
    ids = {s["id"] for s in out} | set(CFG.get("skip", []))      # skip: tide or water sensors with no weather
    if not xml_text:
        return out
    for el in ET.fromstring(xml_text).iter("station"):
        sid, la, lo = el.get("id", "").upper(), num(el.get("lat")), num(el.get("lon"))
        if sid in ids or la is None or lo is None:
            continue
        if b["lat_min"] <= la <= b["lat_max"] and b["lon_min"] <= lo <= b["lon_max"]:
            near = min(known, key=lambda s: (s[2] - la) ** 2 + ((s[3] - lo) * 0.53) ** 2)
            name = re.sub(r",?\s*(AK|Alaska)\s*$", "", el.get("name", sid)).strip()
            out.append(dict(id=sid, name=name, lat=la, lon=lo, group=near[4], town=0))
    return out


def parse_latest_obs(text):
    """latest_obs.txt: one current reading per station, metric units, UTC."""
    out = {}
    for line in text.splitlines():
        p = line.split()
        if len(p) < 22 or line.startswith("#"):
            continue
        try:
            t = datetime(*map(int, p[3:8]), tzinfo=timezone.utc)
        except ValueError:
            continue
        wv = num(p[11])
        out[p[0].upper()] = dict(
            t=int(t.timestamp()), dir=num(p[8]), wind=kt(p[9]), gust=kt(p[10]),
            wave=None if wv is None else round(wv * 3.28084, 1), per=num(p[12]),
            pres=num(p[15]), air=c_to_f(p[17]), water=c_to_f(p[18]))
    return out


def parse_history(text, now, hours=24):
    """realtime2/ID.txt: newest first. Returns [t, dir, wind, gust, pres, air, waves ft], oldest first."""
    rows = []
    for line in text.splitlines():
        p = line.split()
        if line.startswith("#") or len(p) < 14:
            continue
        try:
            t = int(datetime(*map(int, p[:5]), tzinfo=timezone.utc).timestamp())
        except ValueError:
            continue
        if t < now - hours * 3600:
            break
        rows.append([t, num(p[5]), kt(p[6]), kt(p[7]), num(p[12]), c_to_f(p[13]),
                     None if num(p[8]) is None else round(num(p[8]) * 3.28084, 1)])
    return rows[::-1]


# ---------- airports (Aviation Weather Center) ----------
METAR = "https://aviationweather.gov/api/data/metar?format=json&hours=24&ids="


def parse_metars(obj):
    """Airport reports, wind already in knots. Returns {id: (lat, lon, history rows, oldest first)}."""
    out = {}
    for m in obj:
        d = m.get("wdir")
        row = [int(m["obsTime"]), num(d) if d != "VRB" else None, num(m.get("wspd")), num(m.get("wgst")), num(m.get("slp")), c_to_f(m.get("temp"))]
        out.setdefault(m["icaoId"], (m["lat"], m["lon"], {}))[2][row[0]] = row
    return {k: (la, lo, [h[t] for t in sorted(h)]) for k, (la, lo, h) in out.items()}


def airports():
    ids, out = [a[0] for a in CFG["airports"]], {}
    for i in range(0, len(ids), 5):
        part = ids[i:i + 5]
        out.update(attempt("airports " + ",".join(part), lambda: parse_metars(json.loads(get(METAR + ",".join(part)))), {}))
    return out


# ---------- marine zone forecasts (NWS text) ----------
PERIOD = re.compile(r"(?:^|\s)\.([A-Z][A-Z' ]+?)\.\.\.(.*?)(?=\s\.[A-Z][A-Z' ]+?\.\.\.|\s*\$\$|$)")
WET = re.compile(r"rain|snow|shower|thunder|drizzle|sleet|freezing|spray|fog|ice|precip|flurr|volcanic|smoke", re.I)


def split_period(text):
    r = dict(wind=[], gust=[], seas=[], wx=[], text=text.strip())
    for s in re.split(r"(?<=[a-z0-9])\.\s+", text.strip().rstrip(".") + ". "):
        s = s.strip().rstrip(".")
        if not s:
            continue
        if re.match(r"(wind )?gusts?\b", s, re.I):
            r["gust"].append(re.sub(r"^(wind )?gusts?( up)? to ", "", s, flags=re.I))
        elif re.search(r"\b(seas?|swell|waves?)\b", s, re.I):
            r["seas"].append(re.sub(r"^Seas ", "", s))
        elif re.search(r"\bkt\b", s) or re.search(r"\bwinds?\b", s, re.I):
            m = re.search(r"[,.]?\s*(?:with )?gusts?(?: up)? to (\d+ kt.*)$", s, re.I)
            if m:
                r["gust"].append(m.group(1))
                s = s[:m.start()]
            r["wind"].append(re.sub(r"\s+winds?\b", "", s))
        else:
            r["wx"].append(re.sub(r"^and ", "", s).capitalize() if s.startswith("and ") else s)
    top = [int(x) for x in re.findall(r"(\d+)(?= kt| to \d+ kt)", " ".join(r["wind"]))]
    gst = [int(x) for x in re.findall(r"(\d+)(?= kt)", " ".join(r["gust"]))]
    d = re.search(r"\b(NE|NW|SE|SW|N|E|S|W)\b", " ".join(r["wind"]))
    return dict(wind="; ".join(r["wind"]), gust="; ".join(r["gust"]), seas="; ".join(r["seas"]),
                wx="; ".join(r["wx"]), max=max(top, default=None), gmax=max(gst, default=None),
                dir=d.group(1) if d else None, text=r["text"])


def parse_marine(text, zone):
    t = re.sub(r"\s+", " ", text)
    exp = re.search(r"Expires:(\d{12})", t)
    start = t.find(zone + "-")
    if start < 0:
        raise ValueError(f"{zone}: zone not found in the forecast text")
    body = t[start:].split("$$")[0]
    issued = re.search(r"\d{3,4} [AP]M AK[SD]T \w{3} \w{3} \d{1,2} \d{4}", body)
    if not issued:
        raise ValueError(f"{zone}: no issue time")
    body = body[issued.end():]
    first = re.search(r"\s\.[A-Z][A-Z' ]+?\.\.\.", body)
    head = body[:first.start()] if first else body
    alerts = [re.sub(r"\b(mon|tues|wednes|thurs|fri|satur|sun)day\b", lambda m: m.group(0).capitalize(), a.strip().capitalize())
              for a in re.findall(r"\.\.\.([A-Z][A-Z0-9 ,'/-]+?)\.\.\.", head)]
    periods = [dict(name=n.strip(), **split_period(x)) for n, x in PERIOD.findall(body)]
    if not periods:
        raise ValueError(f"{zone}: no forecast periods")
    expires = None
    if exp:
        expires = int(datetime.strptime(exp.group(1), "%Y%m%d%H%M").replace(tzinfo=timezone.utc).timestamp())
    return dict(issued=issued.group(0), expires=expires, alerts=alerts, periods=periods)


def split_land(text):
    """Sort the sentences of one land period into weather, temperature and wind (mph)."""
    r = dict(wx=[], temp=[], wind=[])
    for s in re.split(r"\.\s+", text.strip().rstrip(".")):
        s = s.strip()
        if s:
            k = "wind" if re.search(r"\bwinds?\b|\bgust", s, re.I) else "temp" if re.search(r"\b(highs?|lows?|temperatures?|wind chills?)\b", s, re.I) else "wx"
            r[k].append(s)
    return {k: ". ".join(v) for k, v in r.items()}


def parse_land(text, zone):
    """Zone Forecast Product for one public zone. Its layout matches the marine text, plus a table after &&."""
    i = text.find(zone + "-")
    if i < 0:
        raise ValueError(f"{zone}: zone not found in the forecast text")
    r = parse_marine(text[:i] + text[i:].split("&&")[0], zone)
    r["alerts"] = [re.sub(r"\b(am|pm|akst|akdt)\b", lambda m: m.group(0).upper(), a) for a in r["alerts"]]
    r["periods"] = [dict(name=p["name"], text=p["text"], **split_land(p["text"])) for p in r["periods"]]
    return r


def ak_now(ts):
    from zoneinfo import ZoneInfo
    return datetime.fromtimestamp(ts, ZoneInfo("America/Juneau"))


def add_precip_chance(zone, hourly, now):
    """Highest hourly chance of precipitation inside each named period."""
    days = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]
    if not hourly:
        return
    base = ak_now(zone.get("issued_ts") or now).replace(hour=0, minute=0, second=0, microsecond=0)
    names = [p["name"] for p in zone["periods"]]
    for p in zone["periods"]:
        n = p["name"]
        p["pop"] = None
        if re.search(r"TODAY|THIS (MORNING|AFTERNOON)", n):
            a, b = base, base + timedelta(hours=18)
        elif re.search(r"TONIGHT|OVERNIGHT|THIS EVENING", n):
            a, b = base + timedelta(hours=18), base + timedelta(hours=30)
        else:
            m = re.match(r"(MON|TUE|WED|THU|FRI|SAT|SUN)", n)
            if not m:
                continue
            ahead = (days.index(m.group(1)) - base.weekday()) % 7 or 7
            d = base + timedelta(days=ahead)
            has_night = f"{m.group(1)} NIGHT" in names
            if "NIGHT" in n and " AND " not in n:
                a, b = d + timedelta(hours=18), d + timedelta(hours=30)
            else:
                a, b = d + timedelta(hours=6), d + timedelta(hours=18 if has_night else 30)
                m = re.search(r"(?:THROUGH|AND) (MON|TUE|WED|THU|FRI|SAT|SUN)", n)
                if m:
                    b = a + timedelta(days=(days.index(m.group(1)) - d.weekday()) % 7 + 1)
        v = [h[4] for h in hourly if a.timestamp() <= h[0] < b.timestamp() and h[4] is not None]
        if v:
            p["pop"] = max(v)


def issued_ts(s):
    m = re.match(r"(\d{1,2})(\d\d) ([AP])M (AK[SD]T) \w{3} (\w{3} \d{1,2} \d{4})", s)
    if not m:
        return None
    d = datetime.strptime(m.group(5), "%b %d %Y")
    h = int(m.group(1)) % 12 + (12 if m.group(3) == "P" else 0)
    off = 8 if m.group(4) == "AKDT" else 9
    return int((d + timedelta(hours=h + off, minutes=int(m.group(2)))).replace(tzinfo=timezone.utc).timestamp())


# ---------- NWS point forecasts ----------
# Main source: api.weather.gov grid data, which states the unit of every value.
UNITS = {"km_h-1": lambda v: v * 0.539957, "m_s-1": lambda v: v * 1.943844, "kt": lambda v: v,
         "degC": lambda v: v * 9 / 5 + 32, "degF": lambda v: v, "percent": lambda v: v,
         "degree_(angle)": lambda v: v, "m": lambda v: v * 3.28084}
GRID_KINDS = dict(windDirection=("degree_(angle)",), windSpeed=("km_h-1", "m_s-1", "kt"), windGust=("km_h-1", "m_s-1", "kt"),
                  probabilityOfPrecipitation=("percent",), temperature=("degC", "degF"), waveHeight=("m",), snowLevel=("m",), skyCover=("percent",))


def span(valid):
    """'2026-12-28T15:00:00+00:00/P1DT3H' gives the start time and the number of hours."""
    start, dur = valid.split("/")
    m = re.fullmatch(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:\d+M)?)?", dur)
    if not m:
        raise ValueError(f"odd time span {valid}")
    return int(datetime.fromisoformat(start.replace("Z", "+00:00")).timestamp()), int(m.group(1) or 0) * 24 + int(m.group(2) or 0) or 1


def describe(value):
    out = []
    for w in value or []:
        if w.get("weather"):
            words = [w.get("coverage"), w.get("intensity"), w["weather"]]
            t = " ".join(x.replace("_", " ") for x in words if x and x != "definite")
            out.append(t)
    return ", ".join(dict.fromkeys(out)).capitalize()


def snow_season(ts):
    """Snow level is only shown for October 1 through March 31, Alaska time."""
    from zoneinfo import ZoneInfo
    return datetime.fromtimestamp(ts, ZoneInfo("America/Juneau")).month in (10, 11, 12, 1, 2, 3)


def parse_grid(obj, now, days=7):
    """Hourly rows of [t, dir, wind kt, gust kt, chance %, temp F, weather, waves ft, snow level ft, cloud cover %]."""
    p, cols = obj["properties"], {}
    for name, allowed in GRID_KINDS.items():
        layer = p.get(name) or {}
        vals, col = layer.get("values") or [], {}
        if vals:
            unit = str(layer.get("uom", "")).split(":")[-1]
            if unit not in allowed:
                raise ValueError(f"{name} came in an unexpected unit: {unit}")
            for v in vals:
                t, n = span(v["validTime"])
                if v["value"] is not None:
                    for k in range(n):
                        col[t + 3600 * k] = round(UNITS[unit](v["value"]), 1)
        cols[name] = col
    if not cols["windSpeed"]:
        raise ValueError("no wind in the grid data")
    wx = {}
    for v in (p.get("weather") or {}).get("values") or []:
        t, n = span(v["validTime"])
        for k in range(n):
            wx[t + 3600 * k] = describe(v["value"])
    rows = [[t] + [cols[k].get(t) for k in list(GRID_KINDS)[:5]] + [wx.get(t, ""), cols["waveHeight"].get(t), cols["snowLevel"].get(t) if snow_season(t) else None, cols["skyCover"].get(t)]
            for t in sorted(cols["windSpeed"]) if now - 7200 <= t < now + days * 86400]
    if not rows:
        raise ValueError("the grid data has no current hours")
    return dict(made=p.get("updateTime"), rows=rows)


def parse_hourly(obj):
    """Backup source: the forecast.weather.gov hourly feed, same row layout.

    It does not label units. On land it is mph. For water points it runs low by the
    knots-to-mph factor against NWS's own graph for the same spot, so it is scaled back up.
    """
    to_kt = 1 / MPH_TO_KT if obj.get("location", {}).get("locationType") == "marine" else MPH_TO_KT
    rows = []
    for key in sorted(obj["PeriodNameList"], key=int):
        p = obj.get(obj["PeriodNameList"][key])
        if not p:
            continue
        for i, t in enumerate(p["unixtime"]):
            def v(k):
                a = p.get(k) or []
                return num(a[i]) if i < len(a) else None
            w, g, wx = v("windSpeed"), v("windGust"), p.get("weather") or []
            rows.append([int(t), v("windDirection"),
                         None if w is None else round(w * to_kt, 1),
                         None if g is None else round(g * to_kt, 1),
                         v("pop"), v("temperature"), wx[i].strip() if i < len(wx) else "", v("significantWaveHeight"), None, v("cloudAmount")])
    if not rows:
        raise ValueError("no hourly rows")
    return dict(made=obj.get("creationDate"), rows=rows)


WINDS = re.compile(r"((?:Light|Calm|Variable|Breezy|Windy|North|South|East|West)[^.]*?\bwinds?\b[^.]*|Calm wind)", re.I)


def parse_town(obj):
    d, t, out = obj["data"], obj["time"], []
    for i, name in enumerate(t["startPeriodName"]):
        txt = (d["text"][i] or "").strip()
        w = WINDS.search(txt)
        g = re.search(r"gust(?:s|ing)?(?: as high as| up to| to)? (\d+) mph", txt)
        out.append(dict(name=name, start=int(datetime.fromisoformat(t["startValidTime"][i]).timestamp()), label=t["tempLabel"][i], temp=num(d["temperature"][i]), pop=num(d["pop"][i]),
                        wx=d["weather"][i], wind=re.sub(r"\s+winds?\b", "", w.group(1)).strip() if w else None,
                        gust=int(g.group(1)) if g else None, text=txt))
    hz = [dict(name=n, url=html.unescape(u)) for n, u in zip(d.get("hazard") or [], d.get("hazardUrl") or [])]
    return dict(made=obj.get("creationDate"), periods=out, alerts=hz)


def point_url(la, lo, kind=None):
    return f"https://forecast.weather.gov/MapClick.php?lat={la}&lon={lo}" + (f"&FcstType={kind}" if kind else "")


# ---------- forecast spots (spots.txt) ----------
MAX_SPOTS = 150


def read_spots(text):
    """One 'Name, latitude, longitude' per line, under a [Water] or [Land] heading. A bad line is reported and skipped, the rest still load."""
    b, out, used, land = CFG["bbox"], [], set(), 0
    for i, line in enumerate(text.lstrip("\ufeff").splitlines(), 1):
        line = line.strip().replace("\u2212", "-")
        if not line or line.startswith("#"):
            continue
        if line.lower() in ("[water]", "[land]"):
            land = int(line.lower() == "[land]")
            continue
        p = [x.strip() for x in line.rsplit(",", 2)]
        la, lo = (num(p[1]), num(p[2])) if len(p) == 3 else (None, None)
        if la is None or lo is None or not p[0]:
            errors.append(f"spots line {i} is not 'Name, latitude, longitude': {line[:60]}")
        elif not (b["lat_min"] <= la <= b["lat_max"] and b["lon_min"] <= lo <= b["lon_max"]):
            errors.append(f"spots line {i} is outside the map area (is the longitude negative?): {line[:60]}")
        elif len(out) >= MAX_SPOTS:
            errors.append(f"spots line {i} skipped, the limit is {MAX_SPOTS}")
        else:
            sid = "spot-" + (re.sub(r"[^a-z0-9]+", "-", p[0].lower()).strip("-") or str(i))
            while sid in used:
                sid += "-2"
            used.add(sid)
            out.append(dict(id=sid, name=p[0][:40], lat=la, lon=lo, land=land))
    return out


# ---------- tides (NOAA CO-OPS) ----------
def parse_tides(obj):
    if "predictions" not in obj:
        raise ValueError(str(obj)[:200])
    return [[int(datetime.strptime(p["t"], "%Y-%m-%d %H:%M").replace(tzinfo=timezone.utc).timestamp()),
             round(float(p["v"]), 1), p["type"][0]] for p in obj["predictions"]]


TIDE_API = "https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?application=seak_weather&datum=MLLW&time_zone=gmt&units=english&format=json"


# ---------- zone outlines ----------
def thin(ring, tol):
    """Douglas-Peucker line simplification."""
    if len(ring) < 5:
        return ring
    keep, stack = {0, len(ring) - 1}, [(0, len(ring) - 1)]
    if ring[0] == ring[-1]:
        mid = max(range(len(ring)), key=lambda i: (ring[i][0] - ring[0][0]) ** 2 + (ring[i][1] - ring[0][1]) ** 2)
        keep.add(mid)
        stack = [(0, mid), (mid, len(ring) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = ring[a][:2], ring[b][:2]
        n = math.hypot(x2 - x1, y2 - y1) or 1e-12
        best, at = 0, None
        for i in range(a + 1, b):
            d = abs((x2 - x1) * (y1 - ring[i][1]) - (x1 - ring[i][0]) * (y2 - y1)) / n
            if d > best:
                best, at = d, i
        if at is not None and best > tol:
            keep.add(at)
            stack += [(a, at), (at, b)]
    return [[round(ring[i][0], 4), round(ring[i][1], 4)] for i in sorted(keep)]


def polygons(g):
    if not g:
        return []
    if g["type"] == "Polygon":
        return [g["coordinates"]]
    if g["type"] == "MultiPolygon":
        return g["coordinates"]
    return [p for x in g.get("geometries", []) for p in polygons(x)]


def zone_outlines(old):
    if old.get("official") and all(z[0] in old["zones"] for z in CFG["zones"]):
        return old

    def one(z):
        f = json.loads(get(f"https://api.weather.gov/zones/coastal/{z[0]}"))
        polys = [[thin(p[0], 0.002)] for p in polygons(f["geometry"])]
        polys = [p for p in polys if len(p[0]) > 3]
        if not polys:
            raise ValueError(f"{z[0]}: no outline")
        return z[0], polys
    with ThreadPoolExecutor(4) as ex:
        return dict(official=True, zones=dict(ex.map(one, CFG["zones"])))


def land_outlines(old):
    """Land zone shapes for tapping, and the lines where two land zones meet. NWS changes these about once a year."""
    ids = [z[0] for z in CFG["land_zones"]]
    if sorted(old.get("zones", {})) == sorted(ids) and time.time() - old.get("got", 0) < 30 * 86400:
        return old

    def one(zid):
        return zid, [p[0] for p in polygons(json.loads(get(f"https://api.weather.gov/zones/forecast/{zid}"))["geometry"])]
    with ThreadPoolExecutor(4) as ex:
        raw = dict(ex.map(one, ids))
    spot = lambda p: (round(p[0], 4), round(p[1], 4))
    users = {}
    for zid, rings in raw.items():
        for ring in rings:
            for p in ring:
                users.setdefault(spot(p), set()).add(zid)
    lines, zones = [], {}
    for zid, rings in raw.items():
        for ring in rings:                  # neighbors share the same corner points along a common border
            run, other = [], set()
            for p in ring + [None]:
                near = {o for o in users[spot(p)] if o > zid} if p else set()
                if run and near & other:
                    run.append(p)
                    other = near & other
                    continue
                if len(run) > 1:
                    lines.append(thin(run, 0.002))
                run, other = ([p], near) if near else ([], set())
        area2 = lambda r: abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:])))
        big = [r for r in rings if area2(r) > 0.001] or rings       # leaves out islets under about a square mile
        zones[zid] = [[thin(r, 0.003)] for r in big]
        zones[zid] = [p for p in zones[zid] if len(p[0]) > 3]
        if not zones[zid]:
            raise ValueError(f"{zid}: no outline")
    return dict(got=int(time.time()), zones=zones, lines=lines)


# ---------- run ----------
def attempt(label, fn, fallback=None):
    try:
        return fn()
    except Exception as e:                          # noqa: BLE001
        errors.append(f"{label}: {e}")
        return fallback


def area():
    now = int(time.time())
    old = load(DATA / "latest.json", {})
    if old.get("preview"):
        old = {}

    # Stations
    xml_text = attempt("station list", lambda: once("https://www.ndbc.noaa.gov/activestations.xml"))
    stations = attempt("station list", lambda: discover_stations(xml_text)) or discover_stations(None)
    obs = attempt("latest readings", lambda: parse_latest_obs(once("https://www.ndbc.noaa.gov/data/latest_obs/latest_obs.txt")), {})
    prev = {s["id"]: s for s in old.get("stations", [])}
    metars = airports()
    for aid, name in CFG["airports"]:
        spot = metars.get(aid) or (prev.get(aid) and (prev[aid]["lat"], prev[aid]["lon"], []))
        if spot:
            near = min(CFG["stations"], key=lambda s: (s[2] - spot[0]) ** 2 + ((s[3] - spot[1]) * 0.53) ** 2)
            stations.append(dict(id=aid, name=name, lat=spot[0], lon=spot[1], group=near[4], town=1, kind="airport"))

    # Point forecasts are shared between stations that sit on the same spot
    cache = load(DATA / "grid_cache4.json", {})
    grids = load(DATA / "grids.json", {})

    def hourly(la, lo, exact=False):         # hand-picked spots always use their own NWS grid square
        key = f"{la:.4f},{lo:.4f}" if exact else f"{round(la * 50) / 50:.2f},{round(lo * 25) / 25:.2f}"
        hit = cache.get(key)
        if hit and now - hit["got"] < FORECAST_MAX_AGE:
            return hit
        def grid():
            if key not in grids:
                grids[key] = json.loads(get(f"https://api.weather.gov/points/{la:.4f},{lo:.4f}"))["properties"]["forecastGridData"]
            if not grids[key].startswith("https://api.weather.gov/gridpoints/"):
                raise ValueError("unexpected grid address")
            return parse_grid(json.loads(get(grids[key])), now)
        got = attempt(f"grid {key}", grid) or attempt(f"backup {key}", lambda: parse_hourly(json.loads(get(point_url(la, lo, "digitalJSON")))))
        if got:
            got["got"] = now
            cache[key] = got
            return got
        return hit

    def station(s):
        sid = s["id"]
        f = DATA / "stations" / f"{sid}.json"
        was = load(f, {})
        if was.get("preview"):
            was = {}
        if s.get("kind") == "airport":
            hist = metars[sid][2] if metars.get(sid) else None
        else:
            hist = attempt(f"history {sid}", lambda: parse_history(
                get(f"https://www.ndbc.noaa.gov/data/realtime2/{sid}.txt", limit=24000, tries=1), now))
        if hist is None:
            hist = [r for r in was.get("history", []) if r[0] > now - 86400]
        s["now"] = (obs.get(sid) if s.get("kind") != "airport" else None) or prev.get(sid, {}).get("now")
        if hist and (not s["now"] or hist[-1][0] > s["now"]["t"]):
            t, d, w, g, pr, air = hist[-1][:6]
            s["now"] = {**(s["now"] or {}), "t": t, "dir": d, "wind": w, "gust": g, "pres": pr, "air": air}
            if len(hist[-1]) > 6 and hist[-1][6] is not None:
                s["now"]["wave"] = hist[-1][6]
        fc = hourly(s["lat"], s["lon"])
        save(f, dict(id=sid, history=hist, forecast=[r for r in (fc or {}).get("rows", []) if now - 3600 <= r[0] < now + 3 * 86400],
                     made=(fc or {}).get("made")))
        return s

    with ThreadPoolExecutor(6) as ex:
        stations = list(ex.map(station, stations))

    # Forecast spots picked by hand
    spots = attempt("spots file", lambda: read_spots((ROOT / CFG.get("spots", "spots.txt")).read_text()), [])

    def spot_forecast(s):
        fc = hourly(s["lat"], s["lon"], exact=True) or {}
        f, d = DATA / "stations" / f"{s['id']}.json", dict(id=s["id"], lat=s["lat"], lon=s["lon"], made=fc.get("made"))
        if s["land"]:                       # land spots are also listed under Land forecasts, which needs the period forecast and 7 days
            was = load(f, {})
            if (was.get("lat"), was.get("lon")) != (s["lat"], s["lon"]):
                was = {}                    # the spot was moved, so its old forecast is for the wrong place
            t = was.get("town")
            if not t or now - t["got"] >= FORECAST_MAX_AGE:
                r = attempt(f"land spot {s['name']}", lambda: parse_town(json.loads(get(point_url(s["lat"], s["lon"], "json")))))
                t = {**r, "got": now} if r else t
            d["town"] = t
        d["forecast"] = [r for r in fc.get("rows", []) if now - 3600 <= r[0] < now + (7 if s["land"] else 3) * 86400]
        save(f, d)
    with ThreadPoolExecutor(6) as ex:
        list(ex.map(spot_forecast, spots))

    # Marine zones
    old_z = {z["id"]: z for z in old.get("zones", [])}

    def zone(z):
        zid, name, la, lo = z
        r = attempt(f"zone {zid}", lambda: parse_marine(
            get(f"https://tgftp.nws.noaa.gov/data/forecasts/marine/coastal/pk/{zid.lower()}.txt"), zid))
        if not r:
            return old_z.get(zid) or dict(id=zid, name=name, lat=la, lon=lo, periods=[], alerts=[], issued=None, expires=None)
        r.update(id=zid, name=name, lat=la, lon=lo, issued_ts=issued_ts(r["issued"]))
        add_precip_chance(r, (hourly(la, lo) or {}).get("rows"), now)
        return r
    with ThreadPoolExecutor(4) as ex:
        zones = list(ex.map(zone, CFG["zones"]))

    # Land zones
    old_lz = {z["id"]: z for z in old.get("land_zones", [])}

    def land_zone(z):
        zid, name, short, la, lo = z
        place = dict(id=zid, name=name, short=short, lat=la, lon=lo)
        r = attempt(f"land zone {zid}", lambda: parse_land(get(f"https://tgftp.nws.noaa.gov/data/forecasts/zone/ak/{zid.lower()}.txt"), zid))
        if not r:
            return {**(old_lz.get(zid) or dict(periods=[], alerts=[], issued=None, expires=None)), **place}
        return {**r, **place, "issued_ts": issued_ts(r["issued"])}
    with ThreadPoolExecutor(4) as ex:
        land_zones = list(ex.map(land_zone, CFG.get("land_zones", [])))
    if land_zones:
        shapes = load(DATA / "land_zones.json", {})
        save(DATA / "land_zones.json", attempt("land zone outlines", lambda: land_outlines(shapes)) or shapes)

    # Tides
    old_t = {t["id"]: t for t in old.get("tides", [])}
    day0 = datetime.fromtimestamp(now, timezone.utc) - timedelta(days=1)

    def tide(t):
        tid, name, note, la, lo = t
        place = dict(name=name, note=note, lat=la, lon=lo)
        was = old_t.get(tid)
        if was and now - was.get("got", 0) < 6 * 3600:
            return {**was, **place}
        r = attempt(f"tide {name}", lambda: parse_tides(json.loads(get(
            f"{TIDE_API}&product=predictions&interval=hilo&station={tid}&begin_date={day0:%Y%m%d}&end_date={day0 + timedelta(days=9):%Y%m%d}"))))
        return dict(id=tid, hilo=r, got=now, **place) if r else {**(was or dict(id=tid, hilo=[])), **place}
    with ThreadPoolExecutor(4) as ex:
        tides = list(ex.map(tide, CFG["tides"]))

    # Towns. Each forecast is its own small file, downloaded only when that town is picked.

    def town(w):
        name, la, lo = w
        file = "towns/" + re.sub(r"[^a-z0-9]+", "-", name.lower()) + ".json"
        t = load(DATA / file, {}).get("town")
        if not t or now - t["got"] >= FORECAST_MAX_AGE:
            r = attempt(f"town {name}", lambda: parse_town(json.loads(get(point_url(la, lo, "json")))))
            t = {**r, "got": now} if r else t
        h = hourly(la, lo) or {}
        save(DATA / file, dict(name=name, made=h.get("made"), town=t, forecast=[x for x in h.get("rows", []) if now - 3600 <= x[0] < now + 7 * 86400]))
        first = (t or {}).get("periods") or [None]
        return dict(name=name, url=point_url(la, lo), file=file, alerts=(t or {}).get("alerts", []), periods=[], hourly=[],
                    first=first[0] and dict(label=first[0]["label"], temp=first[0]["temp"]))
    with ThreadPoolExecutor(4) as ex:
        towns = list(ex.map(town, CFG["towns"]))

    shapes = load(DATA / "zones.json", {})
    shapes = attempt("zone outlines", lambda: zone_outlines(shapes)) or shapes or load(ROOT / CFG.get("outlines", "assets/zones_approx.json"), {})
    save(DATA / "zones.json", shapes)
    save(DATA / "grids.json", grids)
    save(DATA / "grid_cache4.json", {k: v for k, v in cache.items() if now - v["got"] < 2 * 86400})
    save(DATA / "latest.json", dict(made=now, groups=CFG["station_groups"], stations=stations, spots=spots, zones=zones, land_zones=land_zones,
                                    tides=tides, towns=towns, problems=len(errors)))

    for e in errors:
        print("WARN", e)
    good = [bool(obs), any(z["periods"] for z in zones), any(t["hilo"] for t in tides), any(w["first"] for w in towns)]
    print(f"stations {len(stations)}  current readings {sum(1 for s in stations if s['now'])}  warnings {len(errors)}")
    return any(good)


def main():
    """config.json is Southeast. Each other config-*.json is one more area with its own page."""
    global CFG, DATA
    home, ok = (CFG, DATA), {}
    for f in [None] + sorted((ROOT / "scripts").glob("config-*.json")):
        try:
            if f:
                CFG = json.loads(f.read_text())
                DATA = home[1].parent / CFG["data"]
            name = CFG.get("name", "Southeast")
            errors.clear()
            print("==", name)
            ok[name] = area()
        except Exception as e:                      # noqa: BLE001  one area must not stop the others
            print("WARN area failed:", f, e)
        finally:
            CFG, DATA = home
    if not any(ok.values()):
        sys.exit("Every source failed. Not publishing.")


if __name__ == "__main__":
    main()
