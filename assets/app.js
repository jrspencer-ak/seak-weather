/* Shared by every page of both areas: data loading, formatting, tables and plots. */
const S = {};
{
  const TZ = 'America/Juneau';
  const $ = (q, el = document) => el.querySelector(q);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const fmt = o => { const f = new Intl.DateTimeFormat('en-US', {timeZone: TZ, ...o}); return t => f.format(new Date(t * 1000)); };
  const clock = fmt({hour: 'numeric', minute: '2-digit'}), dayClock = fmt({weekday: 'short', hour: 'numeric', minute: '2-digit'});
  const full = fmt({weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  const dayName = fmt({weekday: 'short', month: 'short', day: 'numeric'}), wd = fmt({weekday: 'short'}), monthDay = fmt({month: 'short', day: 'numeric'}), hourOnly = fmt({hour: 'numeric'});
  const dayHour = fmt({weekday: 'short', hour: 'numeric'}), hour24 = fmt({hour: '2-digit', hourCycle: 'h23'});
  const safe = u => /^https:\/\//.test(u || '') ? esc(u) : '#';
  const link = (u, t) => `<a href="${safe(u)}" target="_blank" rel="noopener">${esc(t)}</a>`;
  const r0 = v => v == null ? null : Math.round(v);
  const CARD = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
  const card = d => d == null ? '' : CARD[Math.round(d / 22.5) % 16];
  const DEG = Object.fromEntries(CARD.map((c, i) => [c, i * 22.5]));
  const now = () => { const n = Date.now() / 1000; return S.d?.preview ? Math.max(S.d.made, Math.min(n, S.d.made + 86400)) : n; };
  // A reading is current if it is under two hours old. The preview compares with its own snapshot time.
  const fresh = r => !!r && (S.d.preview ? S.d.made : Date.now() / 1000) - r.t < 7200;

  /* Wind color: green to 10 kt, through yellow and orange, red at 20, then darkening to purple at 40. */
  const STOPS = [[0, 46, 158, 79], [10, 46, 158, 79], [12.5, 240, 200, 10], [17.5, 242, 125, 20], [20.5, 214, 32, 48], [30, 150, 16, 70], [40, 95, 22, 145]];
  const color = kt => {
    if (kt == null) return '#8b979e';
    let i = 1; while (i < STOPS.length - 1 && kt > STOPS[i][0]) i++;
    const a = STOPS[i - 1], b = STOPS[i], f = Math.max(0, Math.min(1, (kt - a[0]) / (b[0] - a[0])));
    return `rgb(${[1, 2, 3].map(k => Math.round(a[k] + (b[k] - a[k]) * f))})`;
  };
  // The arrow points the way the wind is blowing, so it is turned 180 degrees from the reported direction.
  const arrow = (dir, kt, size = 18) => dir == null || !kt ? `<i class="sw" style="--c:${color(kt)}"></i>`
    : `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path transform="rotate(${dir + 180} 12 12)" d="M12 1 20 13H15V23H9V13H4Z" fill="${color(kt)}" stroke="#14222c" stroke-width="1"/></svg>`;
  const windCell = (dir, kt) => kt == null ? '–' : `<span class="w">${arrow(dir, kt)}${kt === 0 ? 'Calm' : `${card(dir) || 'Var'} ${r0(kt)}`}</span>`;
  const gustCell = kt => kt == null ? '–' : `<span class="w"><i class="sw" style="--c:${color(kt)}"></i>${r0(kt)}</span>`;
  const sev = a => /storm|hurricane|high wind/i.test(a) ? 'storm' : /gale/i.test(a) ? 'gale' : '';
  const nice = n => { const s = n.toLowerCase(); return s[0].toUpperCase() + s.slice(1).replace(/\b(mon|tue|wed|thu|fri|sat|sun)\b/g, m => m[0].toUpperCase() + m.slice(1)); };
  const stationUrl = s => s.kind === 'airport' ? `https://www.weather.gov/wrh/timeseries?site=${encodeURIComponent(s.id)}` : `https://www.ndbc.noaa.gov/station_page.php?station=${encodeURIComponent(s.id.toLowerCase())}`;
  const sourceName = s => s.kind === 'airport' ? 'View source: NWS airport page' : 'View source: NDBC station page';
  const zoneUrl = id => `https://forecast.weather.gov/MapClick.php?zoneid=${encodeURIComponent(id)}`;
  const tideUrl = id => `https://tidesandcurrents.noaa.gov/noaatidepredictions.html?id=${encodeURIComponent(id)}`;
  const pointUrl = s => `https://forecast.weather.gov/MapClick.php?lat=${s.lat}&lon=${s.lon}`;

  /* ---------- regions ---------- (listed in area-seak.js and area-pws.js) */
  const REGIONS = AREA.regions;
  const store = (k, v) => { try { if (v) localStorage.setItem(AREA.key + k, v); return localStorage.getItem(AREA.key + k); } catch { return v; } };
  let region = REGIONS[store('region')] ? store('region') : AREA.start;
  const R = () => REGIONS[region];
  const miles = (la, lo) => { const [y, x] = R().at; return Math.hypot((la - y) * 69.2, (lo - x) * 69.2 * Math.cos(y * Math.PI / 180)); };
  // Near means inside the region's radius, topped up to a few places where the coast is sparse.
  const split = (list, at, min) => { const a = list.map(x => [x, at(x)]).sort((p, q) => p[1] - q[1]), ok = a.map((p, i) => p[1] <= R().r || (i < min && p[1] <= 110)); return [a.filter((p, i) => ok[i]).map(p => p[0]), a.filter((p, i) => !ok[i]).map(p => p[0])]; };
  const nearStations = () => {
    const a = S.d.stations.map(s => [s, miles(s.lat, s.lon)]).sort((p, q) => p[1] - q[1]), sea = a.filter(p => !p[0].town && p[1] <= 130).slice(0, 4);
    const ok = p => p[1] <= R().r || sea.includes(p);
    return [a.filter(ok).map(p => p[0]), a.filter(p => !ok(p)).map(p => p[0])];
  };
  const zonesBy = () => { const h = R().zones.map(id => S.d.zones.find(z => z.id === id)).filter(Boolean); return [h, S.d.zones.filter(z => !h.includes(z)).sort((a, b) => miles(a.lat, a.lon) - miles(b.lat, b.lon))]; };
  const tidesBy = () => split(S.d.tides, x => miles(x.lat, x.lon), 2);
  const townsBy = () => split(S.d.towns, townAt, 2);
  const townAt = w => { const m = /lat=([\d.-]+)&lon=([\d.-]+)/.exec(w.url) || [0, 0, 0]; return miles(+m[1], +m[2]); };
  const more = {};
  const moreBtn = (id, text, less = `Show only near ${region}`) => `<button type="button" class="more-btn" data-more="${id}" aria-expanded="${!!more[id]}">${more[id] ? less : text}</button>`;
  const onMore = (el, redraw) => el.querySelectorAll('[data-more]').forEach(b => { b.onclick = () => { more[b.dataset.more] = !more[b.dataset.more]; redraw(el); $(`[data-more="${b.dataset.more}"]`, el)?.focus({preventScroll: true}); }; });

  /* ---------- sunrise and sunset ---------- (NOAA solar equations, good to about a minute for a flat horizon) */
  function sun(lat, lon, t) {                 // for the day whose midday is closest to t, in seconds
    const rad = Math.PI / 180, noon0 = Math.round((t / 86400) - .5 + lon / 360) * 86400 + 43200 - lon * 240;
    const solve = side => {
      let at = noon0;
      for (let i = 0; i < 4; i++) {
        const T = (at / 86400 - 10957.5) / 36525, m = 357.52911 + 35999.05029 * T, l = 280.46646 + 36000.76983 * T;
        const c = (1.914602 - .004817 * T) * Math.sin(m * rad) + .019993 * Math.sin(2 * m * rad) + .000289 * Math.sin(3 * m * rad);
        const node = (125.04 - 1934.136 * T) * rad, lam = (l + c - .00569 - .00478 * Math.sin(node)) * rad, ob = (23.43929 - .01300 * T + .00256 * Math.cos(node)) * rad;
        const dec = Math.asin(Math.sin(ob) * Math.sin(lam)), e = .016709, y = Math.tan(ob / 2) ** 2, L2 = 2 * l * rad, M = m * rad;
        const eot = 240 / rad * (y * Math.sin(L2) - 2 * e * Math.sin(M) + 4 * e * y * Math.sin(M) * Math.cos(L2) - .5 * y * y * Math.sin(2 * L2) - 1.25 * e * e * Math.sin(2 * M));
        const h = (Math.cos(90.833 * rad) - Math.sin(lat * rad) * Math.sin(dec)) / (Math.cos(lat * rad) * Math.cos(dec));
        if (Math.abs(h) > 1) return null;
        at = noon0 - eot + side * Math.acos(h) / rad * 240;
      }
      return Math.round(at);
    };
    const rise = solve(-1), set = solve(1); return rise == null || set == null ? null : {rise, set};
  }
  const sunDay = (s, t) => sun(s.lat, s.lon, t + (13 - +hour24(t)) * 3600);      // by Alaska calendar day

  /* ---------- plots ---------- */
  function plot(el, c) {
    const box = document.createElement('div'); box.className = 'plot';
    box.innerHTML = `<h4>${esc(c.title)}<span></span></h4><svg role="img" aria-label="${esc(c.title)}"></svg>`; el.append(box);
    const svg = $('svg', box), out = $('span', box), H = c.h || 150, L = c.left || 30, R = 8, T = c.sun ? 40 : c.top || 10, B = 24;
    const pts = c.series.flatMap(s => s.pts.map(p => p[1])).filter(v => v != null);
    let lo = c.min ?? Math.min(...pts), hi = c.max ?? Math.max(...pts, c.atLeast ?? -1e9);
    const step = [1, 2, 5, 10, 20, 25, 50, 100, 250, 500, 1000, 2000].find(s => (hi - lo) / s <= 4.5) || 5000;
    lo = c.min ?? Math.floor(lo / step) * step; hi = c.max ?? Math.ceil((hi + .01) / step) * step;
    let W = 0, pick = null;
    const X = t => L + (t - c.t0) / (c.t1 - c.t0) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const path = p => { let d = '', up = true; for (const [t, v] of p) { if (v == null) { up = true; continue; } d += (up ? 'M' : 'L') + X(t).toFixed(1) + ' ' + Y(v).toFixed(1); up = false; } return d; };
    const draw = () => {
      W = svg.clientWidth; if (!W) return;
      svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      let g = '';
      for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-6; v += step) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 5}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
      if (c.days) { const n = Math.ceil((c.t1 - c.t0) / 86400 * 56 / (W - L - R)); for (let t = c.t0 + n * 43200; t < c.t1; t += n * 86400) g += `<text x="${X(t)}" y="${H - 6}" text-anchor="middle">${monthDay(t)}</text>`; }
      const every = c.days ? 1e9 : (c.t1 - c.t0) / 3600 * 46 / (W - L - R), hrs = [3, 6, 12, 24].find(h => h >= every) || 48;
      for (let t = Math.ceil(c.t0 / 3600) * 3600; !c.days && t <= c.t1; t += 3600) {
        const h = +hour24(t); if (h % Math.min(hrs, 24)) continue;
        if (h === 0) g += `<line class="grid" stroke-dasharray="2 3" x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}"/>`;
        if (X(t) > L + 8 && X(t) < W - 20) g += `<text x="${X(t)}" y="${H - 6}" text-anchor="middle">${h === 0 ? wd(t) : hourOnly(t).replace(/\s/g, '').toLowerCase()}</text>`;
      }
      for (const s of c.series) {
        if (s.kind === 'bars') { const w = Math.max(1, X(3600) - X(0) - 1); g += s.pts.map(([t, v, cls]) => v ? `<rect class="${cls || 'fill'}" x="${X(t)}" y="${Y(v)}" width="${w}" height="${Y(lo) - Y(v)}"/>` : '').join(''); 
          let last = -99; const same = []; for (const q of s.icon ? s.pts : []) { const g0 = same[same.length - 1]; if (g0 && g0.k === (q[1] ? q[2] : '')) g0.p.push(q); else same.push({k: q[1] ? q[2] : '', p: [q]}); }
          for (const {k, p} of same) {                              // a symbol over the middle of each stretch, repeated on long ones
            const a = X(p[0][0]), b = X(p[p.length - 1][0]) + w, n = Math.max(1, Math.round((b - a) / 110)), size = k === 'mix' ? 23 : 13; if (!k) continue;
            for (let m = 0; m < n; m++) { const x = Math.max(L + size / 2, Math.min(W - R - size / 2, a + (b - a) * (m + .5) / n)); if (x - size / 2 < last + 3) continue; last = x + size / 2; const top = Math.max(...s.pts.filter(q => X(q[0]) + w > x - size / 2 && X(q[0]) < x + size / 2).map(q => q[1] || 0)); g += `<g class="wet" transform="translate(${x - size / 2} ${Y(top) - 17}) scale(.72)">${s.icon(k)}</g>`; }
          }
        }
        else if (s.kind === 'area') { const p = s.pts; g += `<path class="${s.cls || 'fill'}" d="${path(p)}L${X(p[p.length - 1][0])} ${H - B}L${X(p[0][0])} ${H - B}Z"/><path class="ln" d="${path(p)}"/>`; }
        else { g += `<path class="${s.cls || 'ln'}" d="${path(s.pts)}"/>`; if (s.dots) g += s.pts.map(([t, v]) => v == null ? '' : `<circle class="dotg" r="2.4" cx="${X(t)}" cy="${Y(v)}"/>`).join(''); }
      }
      if (c.sun) {                              // night is shaded, sunrise and sunset are labeled above the plot
        const x = t => X(Math.max(c.t0, Math.min(c.t1, t)));
        for (let i = 0; i <= c.sun.length; i++) { const a = i ? c.sun[i - 1].set : c.t0, b = c.sun[i]?.rise ?? c.t1; if (x(b) > x(a)) g += `<rect class="night" x="${x(a)}" y="${T}" width="${x(b) - x(a)}" height="${H - B - T}"/>`; }
        const ev = c.sun.flatMap(s => [[s.rise, 'Sunrise', 'Rise', 14], [s.set, 'Sunset', 'Set', 29]]), tight = ev.some((e, i) => i && X(e[0]) - X(ev[i - 1][0]) < 58);
        for (const [t, n, short, y] of ev) if (t > c.t0 && t < c.t1) {
          const p = Math.max(L + 4, Math.min(W - 32, X(t))), at = clock(t).replace(/\s/g, '').toLowerCase(); g += `<line class="sunl" x1="${X(t)}" x2="${X(t)}" y1="${T - 6}" y2="${H - B}"/>`;
          if (tight && (X(t) > W - 34 || X(t) < L + 4)) continue;
          g += tight ? `<text class="sunt" x="${p}" y="${y}" text-anchor="middle">${short} ${at}</text>` : `<text class="sunt" x="${p}" y="14" text-anchor="middle">${n}<tspan x="${p}" dy="15">${at}</tspan></text>`;
        }
      }
      if (c.freeze && lo < 32 && hi > 32) g += `<line x1="${L}" x2="${W - R}" y1="${Y(32)}" y2="${Y(32)}" stroke="#2f7fd1" stroke-width="1.5"/><text x="${W - R}" y="${Y(32) - 4}" text-anchor="end">Freezing</text>`;
      const n = now();
      if (n >= c.t0 && n <= c.t1) { g += `<line class="nowl" x1="${X(n)}" x2="${X(n)}" y1="${T}" y2="${H - B}"/>`; if (c.dot) g += `<circle cx="${X(n)}" cy="${Y(c.dot(n))}" r="7" fill="var(--mark)" stroke="var(--paper)" stroke-width="2.5"/>`; }
      if (c.marks) g += c.marks.filter(m => m[0] >= c.t0 && m[0] <= c.t1).map(([t, v, k]) => `<text x="${Math.max(L + 26, Math.min(W - 30, X(t)))}" y="${k === 'H' ? Y(v) - 6 : Y(v) + 17}" text-anchor="middle" style="fill:var(--ink)">${v}${X(44700) - X(0) < 62 ? '' : ' ft'}</text>`).join('');
      if (pick != null) g += `<line x1="${X(pick)}" x2="${X(pick)}" y1="${T}" y2="${H - B}" stroke="var(--ink)"/>`;
      svg.innerHTML = g; out.innerHTML = pick == null ? (c.key || '') : c.read(pick);
    };
    const move = e => { const b = svg.getBoundingClientRect(); pick = Math.max(c.t0, Math.min(c.t1, c.t0 + (e.clientX - b.left - L) / (W - L - R) * (c.t1 - c.t0))); draw(); };
    svg.addEventListener('pointerdown', move); svg.addEventListener('pointermove', move); svg.addEventListener('pointerleave', () => { pick = null; draw(); });
    new ResizeObserver(() => { if (svg.clientWidth !== W) draw(); }).observe(svg); draw();
  }
  const near = (rows, t) => rows.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a);
  const KEY = '<span class="key"><i></i>Wind <i class="g"></i>Gust</span>';
  function windPlot(el, rows, title, t0, t1, unit = 'kt') {
    if (unit === 'mph') rows = rows.map(x => [x[0], x[1], x[2] == null ? null : x[2] / .868976, x[3] == null ? null : x[3] / .868976]);
    const r = rows.filter(x => x[0] >= t0 && x[0] <= t1); if (r.length < 2) return;
    plot(el, {title, h: 170, t0, t1, min: 0, atLeast: 20, key: KEY, series: [{pts: r.map(x => [x[0], x[2]])}, {pts: r.map(x => [x[0], x[3]]), cls: 'gu', dots: r.filter(x => x[3] != null).length < 12}],
      read: t => { const x = near(r, t); return `${esc(dayClock(x[0]))}: ${card(x[1])} ${r0(x[2]) ?? '–'}${x[3] != null ? `, gust ${r0(x[3])}` : ''} ${unit}`; }});
  }

  /* ---------- clouds and precipitation type ----------
     Cloud words follow the NWS zone forecast table: percent of sky covered, with day and night terms. */
  function skyWord(pct, night) {
    if (pct == null) return '';
    const w = night ? [[5, 'Clear'], [25, 'Mostly clear'], [50, 'Partly cloudy'], [87, 'Mostly cloudy'], [100, 'Cloudy']] : [[25, 'Sunny'], [50, 'Mostly sunny'], [69, 'Partly sunny'], [87, 'Mostly cloudy'], [100, 'Cloudy']];
    return w.find(x => pct <= x[0])?.[1] || 'Cloudy';
  }
  const isNight = (s, t) => { const u = sunDay(s, t); return !!u && (t < u.rise || t > u.set); };
  // The NWS weather wording decides rain, snow or both. When it names neither, air temperature does.
  function wet(r) {
    if (!r[4]) return '';
    const w = (r[6] || '').toLowerCase(), ice = /sleet|ice pellets|freezing|wintry/.test(w), snow = /snow|flurr/.test(w), rain = /rain|drizzle/.test(w) || (/shower|thunder/.test(w) && !snow);
    if (ice || (rain && snow)) return 'mix'; if (snow) return 'snow'; if (rain) return 'rain';
    return r[5] == null ? 'rain' : r[5] <= 32 ? 'snow' : r[5] < 37 ? 'mix' : 'rain';
  }
  const WET = {rain: 'Rain', mix: 'Slush', snow: 'Snow'};
  const DROP = x => `<path class="rain" d="M${x} 2.5C${x} 2.5 ${x - 5} 9 ${x - 5} 12.2A5 5 0 0 0 ${x + 5} 12.2C${x + 5} 9 ${x} 2.5 ${x} 2.5Z"/>`;
  const FLAKE = x => `<g class="flake" transform="translate(${x} 10)">${[0, 60, 120].map(a => `<path transform="rotate(${a})" d="M0-7.5V7.5M-2.4-6.2 0-4 2.4-6.2M-2.4 6.2 0 4 2.4 6.2"/>`).join('')}</g>`;
  const wetArt = k => k === 'mix' ? DROP(6) + FLAKE(23) : k === 'rain' ? DROP(9) : FLAKE(9);
  const wetIcon = k => !k ? '' : `<svg class="wet" width="${k === 'mix' ? 32 : 18}" height="20" role="img" aria-label="${{rain: 'rain', snow: 'snow', mix: 'rain and snow'}[k]}">${wetArt(k)}</svg>`;
  const wetCell = r => r[4] == null ? '–' : `<span class="w">${r[4]}%${wetIcon(wet(r))}</span>`;
  const SKY = /\b(?:(?:mostly|partly) (?:sunny|cloudy|clear)|sunny|clear|cloudy|(?:increasing|decreasing) clouds|gradual clearing)\b/i;
  // The words NWS used for the period. It leaves them out when rain or snow is likely, so cloud cover fills in.
  function skyPeriod(w, i) {
    const p = w.periods[i], said = SKY.exec(p.text || '') || SKY.exec(p.wx || ''); if (said) return said[0][0].toUpperCase() + said[0].slice(1).toLowerCase();
    const a = p.start, b = w.periods[i + 1]?.start ?? a + 43200, v = w.hourly.filter(r => r[0] >= a && r[0] < b && r[9] != null).map(r => r[9]);
    return v.length ? skyWord(v.reduce((x, y) => x + y) / v.length, p.label !== 'High') : '';
  }

  /* ---------- tides ---------- */
  function height(hilo, t) {              // smooth curve between NOAA's highs and lows
    for (let i = 1; i < hilo.length; i++) {
      const [a, va] = hilo[i - 1], [b, vb] = hilo[i];
      if (t >= a && t <= b) return va + (vb - va) * (1 - Math.cos(Math.PI * (t - a) / (b - a))) / 2;
    }
    return null;
  }
  const tideNow = id => {
    const s = S.d.tides.find(x => x.id === id), t = now(), v = height(s.hilo, t), n = s.hilo.find(x => x[0] > t);
    return {s, v, n, line: v == null || !n ? 'No prediction loaded' : `${v.toFixed(1)} ft and ${n[2] === 'H' ? 'rising' : 'falling'}, ${n[2] === 'H' ? 'high' : 'low'} at ${clock(n[0])}`};
  };
  const pick = (id, label, opts, val) => `<label class="pick" for="${id}">${label}<select id="${id}">${opts.map(([v, t]) => `<option value="${esc(v)}"${v === val ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select></label>`;
  let tideId = R().tide, tideHours = 24;
  function tides(el) {
    const [close, far] = tidesBy();
    if (!more.tides && !close.some(x => x.id === tideId)) tideId = R().tide;
    const {s, v, n} = tideNow(tideId), t = now();
    el.innerHTML = pick('tideSel', 'Location', (more.tides ? [...close, ...far] : close).map(x => [x.id, x.name]), tideId) + moreBtn('tides', `More locations (${far.length})`)
      + (v == null || !n ? '<p class="none">No tide prediction is loaded for this place right now.</p>' : `<div class="now"><span class="big">${v.toFixed(1)} ft</span><span>${n[2] === 'H' ? 'Rising' : 'Falling'}. ${n[2] === 'H' ? 'High' : 'Low'} ${n[1]} ft at ${esc(clock(n[0]))}</span></div>`)
      + '<div class="curve"></div>' + (s.hilo.length < 2 ? '' : `<label class="span" for="tideSpan"><span></span><input type="range" id="tideSpan" min="24" max="72" step="12" value="${tideHours}"><small>${[24, 36, 48, 60, 72].map(n => `<i>${n}</i>`).join('')}</small></label>`) + (s.note ? `<p class="src">${esc(s.note)}</p>` : '')
      + '<div class="days"></div>' + `<p class="src">Predicted heights above MLLW. ${link(tideUrl(s.id), 'View source: NOAA tides')}</p>`;
    $('select', el).onchange = e => { tideId = e.target.value; tides(el); refreshHints(); };
    onMore(el, e => { tides(e); refreshHints(); });
    const h = s.hilo; if (h.length < 2) return;
    const up = sunDay(s, t), slide = $('#tideSpan', el);
    if (up) $('.span', el).insertAdjacentHTML('afterend', `<p class="src">Today: sunrise ${esc(clock(up.rise))}, sunset ${esc(clock(up.set))}, ${Math.floor((up.set - up.rise) / 3600)} hr ${Math.floor((up.set - up.rise) % 3600 / 60)} min of daylight.</p>`);
    const curve = () => {                    // starts a little before now, then runs as many hours ahead as the slider says
      const t0 = Math.max(h[0][0], t - Math.min(6, tideHours / 4) * 3600), t1 = Math.min(h[h.length - 1][0], t + tideHours * 3600), pts = [], box = $('.curve', el);
      for (let k = t0; k <= t1; k += 600) pts.push([k, height(h, k)]);
      const suns = [-1, 0, 1, 2, 3, 4].map(k => sunDay(s, t0 + k * 86400)).filter(Boolean);
      $('.span span', el).textContent = `Next ${tideHours} hours`; slide.setAttribute('aria-valuetext', `Next ${tideHours} hours`); box.replaceChildren();
      plot(box, {title: 'Tide', h: 250, sun: suns.length === 6 ? suns : null, t0, t1, series: [{kind: 'area', pts}], atLeast: Math.max(...h.map(x => x[1])) + 1.5, dot: k => height(h, k) ?? 0, marks: h,
        read: k => `${esc(dayClock(k))}: ${(height(h, k) ?? 0).toFixed(1)} ft`});
    };
    slide.oninput = () => { tideHours = +slide.value; curve(); }; curve();
    const days = {}; for (const x of h) (days[dayName(x[0])] ??= []).push(x);
    const today = dayName(t), keys = Object.keys(days); const from = Math.max(0, keys.indexOf(today));
    $('.days', el).innerHTML = `<table><thead><tr><th>Day</th><th>High</th><th>Low</th></tr></thead><tbody>${keys.slice(from, from + 7).map(d => `<tr><td>${esc(d)}</td>${['H', 'L'].map(k => `<td>${days[d].filter(x => x[2] === k).map(x => `${esc(clock(x[0]))}, <b>${x[1].toFixed(1)} ft</b>`).join('<br>') || '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }

  /* ---------- shorter wording for the tables ----------
     The untouched NWS text stays one tap away under "Full NWS wording". */
  const when = s => s.replace(/\bearly in the (morning|afternoon|evening)\b/gi, (_, a) => 'early ' + PART[a.toLowerCase()]).replace(/\blate in the (morning|afternoon|evening)\b/gi, (_, a) => 'late ' + PART[a.toLowerCase()])
    .replace(/\bin the (morning|afternoon|evening)\b/gi, (_, a) => 'in ' + PART[a.toLowerCase()]);
  const PART = {morning: 'AM', afternoon: 'PM', evening: 'eve'};
  const shortWind = s => when(s || '').replace(/(?!^)\bVariable\b/g, 'variable').replace(/,?\s+(?:then\s+)?becoming\s+/gi, ', then ').replace(/,?\s+(?:then\s+)?(?:increasing|building|rising)\s+to\s+/gi, ', up to ').replace(/,?\s+(?:then\s+)?(?:diminishing|decreasing|subsiding|easing)\s+to\s+/gi, ', down to ')
    .replace(/\b(variable) less than (\d+)/gi, '$1 <$2').replace(/, except (\d+ ft) near ocean entrances/gi, ', $1 near entrances').replace(/near ocean entrances/gi, 'near entrances').replace(/\b(\d+ ft) or less/gi, '≤$1').replace(/(\d) (kt|ft)\b/g, '$1\u00a0$2');
  const shortTown = s => shortWind((s || '').replace(/ mph/g, '').replace(/,? with gusts as high as \d+/gi, '')).replace(/\b(north|south)(east|west)?\b|\b(east|west)\b/gi, m => ({north: 'N', south: 'S', east: 'E', west: 'W', northeast: 'NE', northwest: 'NW', southeast: 'SE', southwest: 'SW'})[m.toLowerCase()]).replace(/\baround (\d)/g, '$1').replace(/(\d+) to (\d+)/g, '$1-$2');
  // "Rain showers and snow showers" becomes "rain or snow". Heavy, chance and freezing are always kept.
  function shortWx(s) {
    const t = when(s || '').replace(/\b(rain|snow) showers?\b/gi, '$1').replace(/\bsnow (?:with|and|or) rain\b|\brain (?:with|and|or) snow\b/gi, 'rain or snow').replace(/thunderstorms?/gi, 'T-storms').replace(/\bchance of\b/gi, 'chance');
    const out = [];
    for (const seg of t.split(/,\s*then\s+|;\s*|,\s*/i).filter(Boolean)) {
      const m = /^(.*?)\s*\b((?:early|late|in|through|until|after|before)\b.*)?$/i.exec(seg.trim()), what = (m[1] || seg).trim(), at = m[2] || '', prev = out[out.length - 1];
      if (prev && prev.what.toLowerCase() === what.toLowerCase()) { if (!prev.at || !at) prev.at = ''; else if (/^early (AM|PM|eve)$/.test(prev.at) && at === 'in ' + prev.at.slice(6)) prev.at = at; else if (prev.at !== at) prev.at += ' and ' + at; }
      else out.push({what, at});
    }
    const line = out.map(o => (o.what + ' ' + o.at).trim()).join(', then ').toLowerCase().replace(/\bam\b/g, 'AM').replace(/\bpm\b/g, 'PM').replace(/\bt-storms/g, 'T-storms');
    return line && line[0].toUpperCase() + line.slice(1);
  }

  /* ---------- marine zones ---------- */
  function zoneHtml(z, title = true) {
    const late = z.expires && now() > z.expires;
    return `<section class="zone">${title ? `<h3>${esc(z.name)}</h3>` : ''}${z.alerts.map(a => `<span class="alert ${sev(a)}">${esc(a)}</span>`).join('')}${late ? '<span class="alert">This forecast has expired. Check the source.</span>' : ''}`
      + (z.periods.length ? `<table><thead><tr><th>Period</th><th>Wind</th><th>Gust</th><th>Seas</th><th>Precip</th></tr></thead><tbody>${z.periods.map(p => `<tr><td>${esc(nice(p.name))}</td><td>${arrow(DEG[p.dir], p.max, 15)} ${esc(shortWind(p.wind)) || '–'}</td><td>${p.gust ? `<i class="sw" style="--c:${color(p.gmax)}"></i> ${esc(shortWind(p.gust))}` : '–'}</td><td>${esc(shortWind(p.seas)) || '–'}</td><td>${p.pop != null ? `<b>${p.pop}%</b> ` : ''}${esc(shortWx(p.wx)) || (p.pop != null ? '' : '–')}</td></tr>`).join('')}</tbody></table>
<details class="txt"><summary>Full NWS wording</summary>${z.periods.map(p => `<p><b>${esc(nice(p.name))}.</b> ${esc(p.text)}</p>`).join('')}</details>` : '<p class="none">This forecast could not be loaded. Use the source link.</p>')
      + `<p class="src">${z.issued_ts ? `Issued ${esc(full(z.issued_ts))}. ` : ''}${link(zoneUrl(z.id), 'View source: NWS zone page')}</p></section>`;
  }
  // Land zones use the same layout, with weather, temperature and wind in mph
  const shortTemp = s => (s || '').replace(/\bHighs\b/g, 'High').replace(/\bLows\b/g, 'Low').replace(/\bhighs\b/g, 'high').replace(/\blows\b/g, 'low').replace(/\b(High|Low) (?:in the |around )/gi, '$1 ').replace(/\bexcept (?:in the |around )/g, 'except ').replace(/(\d+) to (\d+)/g, '$1-$2');
  function landZoneHtml(z) {
    const late = z.expires && now() > z.expires, wind = s => shortTown((s || '').replace(/\s+winds?\b/gi, '').replace(/^Light$/i, 'Light'));
    return `<section class="zone land">${z.alerts.map(a => `<span class="alert ${sev(a)}">${esc(a)}</span>`).join('')}${late ? '<span class="alert">This forecast has expired. Check the source.</span>' : ''}`
      + (z.periods.length ? `<table><thead><tr><th>Period</th><th>Weather</th><th>Temp °F</th><th>Wind (mph)</th></tr></thead><tbody>${z.periods.map(p => `<tr><td>${esc(nice(p.name))}</td><td>${esc(when(p.wx)) || '–'}</td><td>${esc(shortTemp(p.temp)) || '–'}</td><td>${esc(wind(p.wind)) || '–'}</td></tr>`).join('')}</tbody></table>
<details class="txt"><summary>Full NWS wording</summary>${z.periods.map(p => `<p><b>${esc(nice(p.name))}.</b> ${esc(p.text)}</p>`).join('')}</details>` : '<p class="none">This forecast could not be loaded. Use the source link.</p>')
      + `<p class="src">${z.issued_ts ? `Issued ${esc(full(z.issued_ts))}. ` : ''}${link(zoneUrl(z.id), 'View source: NWS zone page')}</p></section>`;
  }
  let zoneSel = 'all';
  function marine(el) {
    const [home, far] = zonesBy();
    el.innerHTML = `<div class="zones">${home.map(z => zoneHtml(z)).join('')}</div>${moreBtn('marine', `More zones (${far.length})`)}`
      + (more.marine ? pick('zoneSel', 'Other zones', [['all', 'All, closest first'], ...far.map(z => [z.id, z.name])], zoneSel) + `<div class="zones">${far.filter(z => zoneSel === 'all' || z.id === zoneSel).map(z => zoneHtml(z)).join('')}</div>` : '')
      + `<p class="src">Wind and gusts in knots. Colors follow the strongest wind in each period. The % is the highest hourly chance at one NWS forecast point in the zone.${S.d.preview ? ' Most % values are not loaded in this preview.' : ''}</p>`;
    if (more.marine) $('select', el).onchange = e => { zoneSel = e.target.value; marine(el); };
    onMore(el, marine);
  }

  /* ---------- stations ---------- */
  function stations(el) {
    const row = s => {
      const n = s.now, ok = fresh(n);
      const extra = n && ok ? [n.wave != null && `Waves ${n.wave} ft${n.per ? ` at ${r0(n.per)} s` : ''}`, n.water != null && `Water ${r0(n.water)}°F`].filter(Boolean).join(', ') : '';
      return `<tr><td>${link(stationUrl(s), s.name)}<small>${n ? esc(ok ? clock(n.t) : `Last report ${full(n.t)}`) : S.d.preview ? 'Not loaded in this preview' : 'No recent report'}${extra ? `<br>${esc(extra)}` : ''}</small></td><td>${ok ? windCell(n.dir, n.wind) : '–'}</td><td>${ok ? gustCell(n.gust) : '–'}</td><td>${ok && n.air != null ? r0(n.air) + '°' : '–'}</td></tr>`;
    };
    const [close, far] = nearStations();
    const head = t => `<tr class="group"><td colspan="4">${esc(t)}</td></tr>`, first = R().first || [], rank = g => first.includes(g) ? first.indexOf(g) : 9;
    const grouped = list => { const sea = list.filter(x => !x.town), town = list.filter(x => x.town); return [...new Set(sea.map(x => x.group))].sort((a, b) => rank(a) - rank(b)).map(g => head(S.d.groups[g]) + sea.filter(x => x.group === g).map(row).join('')).join('') + (town.length ? head('Harbors, airports and towns') + town.map(row).join('') : ''); };
    const table = list => `<table class="stn"><thead><tr><th>Station</th><th>Wind (kt)</th><th>Gust (kt)</th><th>Air °F</th></tr></thead><tbody>${grouped(list)}</tbody></table>`;
    el.innerHTML = table(close) + moreBtn('stations', `More stations (${far.length})`) + (more.stations ? table(far) : '')
      + `<p class="src">Open water stations come first, closest to ${esc(region)}. Each name opens its official page. Arrows point the way the wind is blowing. Tap an arrow on the <a href="${AREA.pages}map.html">map</a> for the past 24 hours and forecast.</p>`;
    onMore(el, stations);
  }

  /* ---------- towns ---------- */
  const feet = v => v < 100 ? 0 : Math.round(v / 100) * 100;
  const snowSeason = () => { const m = +new Date(now() * 1000).toLocaleString('en-US', {timeZone: 'America/Juneau', month: 'numeric'}); return m >= 10 || m <= 3; };      // same October to March window as fetch.py
  function snowText(w, i) {                  // range of NWS snow level inside one forecast period
    const a = w.periods[i].start, b = w.periods[i + 1]?.start ?? a + 43200, v = w.hourly.filter(r => r[0] >= a && r[0] < b && r[8] != null).map(r => feet(r[8]));
    if (!v.length) return '';
    const lo = Math.min(...v), hi = Math.max(...v), f = x => x.toLocaleString('en-US');
    return hi === 0 ? 'Snow level: sea level' : lo === hi ? `Snow level: ${f(hi)} ft` : `Snow level: ${lo ? f(lo) : 'sea level'} to ${f(hi)} ft`;
  }
  /* The green map spots are listed here too. Each one's forecast is only downloaded when it is picked. */
  const landSpots = () => (S.d.landSpots ??= (S.d.spots || []).filter(s => s.land).map(s => ({name: s.name, id: s.id, lat: s.lat, lon: s.lon, url: pointUrl(s), periods: [], alerts: [], hourly: []})));
  const spotsBy = () => { const a = landSpots().map(s => [s, miles(s.lat, s.lon)]).sort((p, q) => p[0].name.localeCompare(q[0].name)); return [a.filter(p => p[1] <= 60).map(p => p[0]), a.filter(p => p[1] > 60).map(p => p[0])]; };
  const place = v => (v.startsWith('spot-') ? landSpots().find(x => x.id === v) : S.d.towns.find(x => x.name === v)) || S.d.towns.find(x => x.name === R().town) || S.d.towns[0];
  async function loadSpot(w) {
    try { const r = await fetch(`${AREA.data}stations/${encodeURIComponent(w.id)}.json?t=${S.d.made}`); if (!r.ok) throw 0; const d = await r.json(); Object.assign(w, d.town ? {periods: d.town.periods, alerts: d.town.alerts, made: d.town.made} : {made: d.made}, {hourly: d.forecast || []}); } catch { /* shown as not loaded */ }
    w.loaded = true;
  }
  let townSel = R().town;
  function land(el) {
    const [close, far] = townsBy();
    const [spots, farSpots] = spotsBy(), towns = more.land ? [...close, ...far] : close, listed = more.land ? [...spots, ...farSpots] : spots;
    if (!towns.some(x => x.name === townSel) && !listed.some(x => x.id === townSel)) townSel = R().town;
    const w = place(townSel), t = now(), opt = (v, n) => `<option value="${esc(v)}"${v === (w.id || w.name) ? ' selected' : ''}>${esc(n)}</option>`;
    if (w.id && !w.loaded) loadSpot(w).then(() => { if (place(townSel) === w) { if ($('#land').open) land(el); refreshHints(); } });
    el.innerHTML = `<label class="pick" for="townSel">Location<select id="townSel"><optgroup label="Communities">${towns.map(x => opt(x.name, x.name)).join('')}</optgroup>${listed.length ? `<optgroup label="Other land spots">${listed.map(x => opt(x.id, x.name)).join('')}</optgroup>` : ''}</select></label>` + moreBtn('land', `More locations (${far.length + farSpots.length})`) + w.alerts.map(a => `<span class="alert ${sev(a.name)}">${link(a.url, a.name)}</span>`).join('') + '<div class="hourly"></div>'
      + (w.periods.length ? `<table class="town"><thead><tr><th>Period</th><th>Temp</th><th>Wind (mph)</th><th>Gust</th><th>Sky</th><th>Precip</th></tr></thead><tbody>${w.periods.map((p, i) => `<tr><td>${esc(p.name)}${/rain|snow|shower|drizzle|fog|sleet|ice|freez|thunder|flurr|wint|haze|smoke|wind|bliz/i.test(p.wx || '') ? `<small>${esc(p.wx)}</small>` : ''}${snowText(w, i) ? `<small class="snow">${snowText(w, i)}</small>` : ''}</td><td>${p.label === 'High' ? 'High' : 'Low'} ${p.temp}°</td><td>${p.wind ? esc(shortTown(p.wind)) : '–'}</td><td>${p.gust ?? '–'}</td><td>${esc(skyPeriod(w, i)) || '–'}</td><td>${p.pop != null ? p.pop + '%' : '–'}</td></tr>`).join('')}</tbody></table><details class="txt"><summary>Full NWS wording</summary>${w.periods.map(p => `<p><b>${esc(p.name)}.</b> ${esc(p.text)}</p>`).join('')}</details>`
        : `<p class="none">${w.id && !w.loaded ? 'Loading the forecast' : S.d.preview ? 'Not loaded in this preview. The live site fills in every town.' : 'This forecast could not be loaded. Use the source link.'}</p>`)
      + `<p class="src">${w.made ? `Forecast made ${esc(full(Date.parse(w.made) / 1000))}. ` : ''}${link(w.url, 'View source: NWS forecast page')}${snowSeason() ? ' &nbsp; ' + link('https://www.weather.gov/aprfc/snowlvl', 'NWS Alaska snow level maps') : ''}</p>`;
    $('select', el).onchange = e => { townSel = e.target.value; land(el); refreshHints(); };
    onMore(el, e => { land(e); refreshHints(); });
    const h = w.hourly.filter(r => r[0] >= t - 3600 && r[0] <= t + 48 * 3600), box = $('.hourly', el);
    if (h.length < 3) { if (w.periods.length && S.d.preview) box.innerHTML = '<p class="none">Hourly plots are not loaded for this town in the preview.</p>'; return; }
    const t0 = h[0][0], t1 = h[h.length - 1][0], at = k => near(h, k);
    plot(box, {title: 'Temperature (°F)', h: 140, t0, t1, freeze: true, series: [{pts: h.map(r => [r[0], r[5]])}], read: k => `${esc(dayClock(at(k)[0]))}: ${at(k)[5]}°F`});
    plot(box, {title: 'Precip chance (%)', h: 138, top: 24, t0, t1, min: 0, max: 100, key: Object.entries(WET).map(([k, n]) => `<b class="wk ${k}"></b>${n}`).join(' '), series: [{kind: 'bars', icon: wetArt, pts: h.map(r => [r[0], r[4], wet(r)])}], read: k => `${esc(dayClock(at(k)[0]))}: ${at(k)[4] ?? '–'}%${wet(at(k)) ? ` ${WET[wet(at(k))].toLowerCase()}` : ''}`});
    if (h.filter(r => r[9] != null).length > 2) plot(box, {title: 'Cloud cover (%)', h: 120, t0, t1, min: 0, max: 100, series: [{kind: 'area', cls: 'cloud', pts: h.filter(r => r[9] != null).map(r => [r[0], r[9]])}], read: k => { const x = near(h.filter(r => r[9] != null), k), m = /lat=([\d.-]+)&lon=([\d.-]+)/.exec(w.url) || [0, 58.3, -134.4]; return `${esc(dayClock(x[0]))}: ${x[9]}%, ${skyWord(x[9], isNight({lat: +m[1], lon: +m[2]}, x[0])).toLowerCase()}`; }});
    const snow = h.map(r => [r[0], r[8] ?? null]), some = snow.filter(x => x[1] != null);
    if (some.length > 2) {
      plot(box, {title: 'Snow level (ft)', h: 150, t0, t1, min: 0, atLeast: 1000, left: 44, series: [{pts: snow}], read: k => { const x = near(some, k); return `${esc(dayClock(x[0]))}: ${feet(x[1]).toLocaleString('en-US')} ft`; }});
      box.insertAdjacentHTML('beforeend', '<p class="src">Precipitation should fall as snow above this elevation and rain below it.</p>');
    }
    windPlot(box, h, 'Wind (mph)', t0, t1, 'mph');
  }

  /* ---------- page ---------- */
  const hint = {
    marine: () => zonesBy()[0].map(z => `${z.name}: ${z.alerts.length ? z.alerts[0].replace(/^(gale warning|small craft advisory|storm warning).*/i, '$1').toLowerCase() : 'no warnings'}`).join('. '),
    stations: () => { const b = nearStations()[0].filter(s => fresh(s.now) && s.now.wind != null).sort((x, y) => y.now.wind - x.now.wind)[0]; return b ? `Windiest near ${region}: ${b.name}, ${r0(b.now.wind)} kt${b.now.gust ? ` gusting ${r0(b.now.gust)}` : ''}` : `No current readings near ${region}`; },
    tides: () => { const x = tideNow(tideId); return `${x.s.name}: ${x.line}`; },
    land: () => { const w = place(townSel), p = w.periods[0]; return p ? `${w.name}: ${p.label.toLowerCase()} ${p.temp}°F${w.alerts.length ? `. ${w.alerts.map(x => x.name).join(', ')}` : ''}` : `${w.name}: forecast not loaded`; },
  };
  const PARTS = [['marine', 'Marine zone forecasts', marine], ['stations', 'Buoy and station data', stations], ['tides', 'Tides', tides], ['land', 'Land forecasts', land]];
  const refreshHints = () => document.querySelectorAll('[data-hint]').forEach(e => { e.textContent = hint[e.dataset.hint](); });
  // Same sections in the same order everywhere. Phones start closed, desktop starts open.
  function build(view) {
    $('#main').innerHTML = PARTS.map(([id, name]) => `<details class="menu" id="${id}"><summary>${name}<small data-hint="${id}"></small></summary><div class="body"></div></details>`).join('') + '<p><a class="btn" href="' + AREA.pages + 'map.html">Open the map</a></p>';
    for (const [id, , fn] of PARTS) { const d = $('#' + id); d.addEventListener('toggle', () => { if (d.open) fn($('.body', d)); }); if (view === 'desktop') d.open = true; }
    refreshHints();
  }
  function paint() {
    refreshHints();
    for (const [id, , fn] of PARTS) if ($('#' + id).open) fn($('#' + id + ' .body'));
  }
  async function load() {
    const r = await fetch(AREA.data + 'latest.json?t=' + Math.floor(Date.now() / 60000)); if (!r.ok) throw new Error(r.status);
    S.d = await r.json();
    const u = $('#updated'), n = $('#notice'), age = Date.now() / 1000 - S.d.made;
    u.textContent = S.d.preview ? `Preview from ${full(S.d.made)}` : `Updated ${full(S.d.made)}`;
    if (n) { n.hidden = !(S.d.preview || age > 5400); n.textContent = S.d.preview ? 'Preview only. These numbers are a snapshot and do not update. Do not use them for a trip.' : `Data has not updated since ${full(S.d.made)}. Check the source links for current conditions.`; }
    return S.d;
  }
  const remember = v => { try { if (v) localStorage.setItem(AREA.key + 'view', v); return localStorage.getItem(AREA.key + 'view'); } catch { return v; } };
  const setRegion = name => {
    region = name; store('region', name); for (const k in more) delete more[k];
    tideId = R().tide; townSel = R().town; zoneSel = 'all';
  };
  const regionSelect = after => { const el = $('#regionSel'); el.innerHTML = Object.keys(REGIONS).map(n => `<option${n === region ? ' selected' : ''}>${n}</option>`).join(''); el.onchange = () => { setRegion(el.value); el.blur(); after(); }; };
  Object.assign(S, {sun, regionSelect, region: () => R(), $, esc, clock, full, dayClock, dayHour, link, color, arrow, card, r0, fresh, sev, near, now, windPlot, windCell, gustCell, skyWord, isNight, wetCell, zoneHtml, landZoneHtml, stationUrl, sourceName, pointUrl, load, remember});
  const want = document.body.dataset.view;
  if (want) {
    const view = want === 'auto' ? (innerWidth < 821 ? 'mobile' : 'desktop') : want;
    document.body.dataset.layout = view; remember(want === 'auto' ? 'index' : view);
    regionSelect(() => { if (S.d) paint(view); });
    const sw = $('.switch'); sw.textContent = view === 'mobile' ? 'Desktop version' : 'Mobile version'; sw.href = AREA.pages + (view === 'mobile' ? 'desktop.html' : 'mobile.html');
    const o = $('.other'); if (o) { o.textContent = AREA.other.name; o.href = AREA.other.page + '.html'; }
    load().then(() => build(view)).catch(() => { $('#updated').textContent = 'The data could not be loaded. Check your connection and reload.'; });
    let busy = false;
    const again = () => { if (document.hidden || busy || !S.d || document.activeElement?.tagName === 'SELECT') return; const was = S.d.made; busy = true; load().then(() => { if (S.d.made !== was) paint(view); else refreshHints(); }).catch(() => {}).finally(() => { busy = false; }); };
    setInterval(again, 300000); document.addEventListener('visibilitychange', again);
  }
}
