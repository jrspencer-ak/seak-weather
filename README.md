# SEAK, PWS, Kodiak and Kachemak Bay Marine Weather Hubs

Marine zone forecasts, station readings, tides, town forecasts and a wind map for Southeast Alaska, Prince William Sound, Kodiak and Kachemak Bay. Each area only downloads its own data.

## Put it online

1. On GitHub, create a new **public** repository named `seak-weather`.
2. Choose **uploading an existing file**, then drag in everything inside this folder, including the `.github` folder. Commit to `main`.
   On a Mac, `.github` is hidden. Press Command + Shift + period in Finder to show it.
3. Go to **Settings > Pages** and set **Source** to **GitHub Actions**.
4. Go to **Actions > Update weather site > Run workflow**. The first run takes a few minutes.

## Links

- Phone: `https://USERNAME.github.io/seak-weather/mobile`
- Computer: `https://USERNAME.github.io/seak-weather/desktop`
- Map: `https://USERNAME.github.io/seak-weather/map`
- `https://USERNAME.github.io/seak-weather/` picks phone or computer by screen width.
- Prince William Sound: `https://USERNAME.github.io/seak-weather/pws`, with `pws-mobile`, `pws-desktop` and `pws-map`.
- Kodiak and Kachemak Bay: the same, starting with `kodiak` and `kachemak`.

## How it works

`scripts/fetch.py` runs about every 20 minutes on GitHub, pulls the public feeds, and writes the files in `data/`. The pages only read those files. If a source is down, the last good data stays up with its original time.

Edit `scripts/config.json` (Southeast) or `config-pws.json`, `config-kodiak.json` or `config-kachemak.json` beside it to add or remove stations, zones, tide locations or towns. The region menus are in the matching `assets/area-` files. New NDBC stations inside the area are picked up automatically.

## Forecast spots on the map

The pins come from `spots.txt` (Southeast) and `spots-pws.txt` (Prince William Sound), one `Name, latitude, longitude` per line under a `[Water]` or `[Land]` heading. Spots under `[Land]` are also listed in the Land forecasts section. Press and hold on the wind map to read any point's coordinates. Bad lines are skipped and named in the Actions log.

## Land zones on the map

The NWS land forecast zones are listed under `land_zones` in `scripts/config.json`: zone number, official name, map label, and where the label goes.

## Keep in mind

- GitHub turns off scheduled runs after 60 days with no changes to the repository. It emails first. To turn it back on, open **Actions** and select **Enable workflow**.
- This is not an official forecast.

## Sources

NDBC (buoys and shore stations), Aviation Weather Center (airports), NWS Juneau and Anchorage (marine and land forecasts), NOAA CO-OPS (tides). Map background: USGS The National Map, loaded from USGS by each visitor. Simple coastline: GSHHG. Map library: Leaflet.
