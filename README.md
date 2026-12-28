# SEAK Marine Weather Hub

Marine zone forecasts, station readings, tides, town forecasts and a wind map for Southeast Alaska.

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

## How it works

`scripts/fetch.py` runs about every 20 minutes on GitHub, pulls the public feeds, and writes the files in `data/`. The pages only read those files. If a source is down, the last good data stays up with its original time.

Edit `scripts/config.json` to add or remove stations, zones, tide locations or towns. New NDBC stations inside the area are picked up automatically.

## Keep in mind

- GitHub turns off scheduled runs after 60 days with no changes to the repository. It emails first. To turn it back on, open **Actions** and select **Enable workflow**.
- This is not an official forecast.

## Sources

NDBC (buoys and shore stations), Aviation Weather Center (airports), NRCS SNOTEL (mountain snow), NWS Juneau (marine and land forecasts), NOAA CO-OPS (tides). Coastline: GSHHG. Map library: Leaflet.
