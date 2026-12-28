/* Wind map: one arrow per station, forecast zones underneath, details in a panel. */
{
  const {$, esc, clock, full, dayClock, link, color, card, r0, fresh, sev, now} = S;
  const v = S.remember(); $('#back').href = v === 'mobile' ? 'mobile.html' : v === 'desktop' ? 'desktop.html' : 'index.html';
  const css = n => getComputedStyle(document.body).getPropertyValue(n);
  const map = L.map('map', {zoomControl: false, minZoom: 5, maxZoom: 13, zoomSnap: .5, maxBounds: [[53, -145], [61.5, -127]], maxBoundsViscosity: .8});
  const ALL = [[54.7, -140.2], [59.9, -130.6]], home = () => { const {at: [y, x], r} = S.region(), d = Math.max(.28, r * .0125); return [[y - d, x - d * 2], [y + d, x + d * 2]]; };
  let wide = false; const whole = $('#whole'), label = () => { whole.textContent = wide ? 'My region' : 'Whole area'; };
  map.fitBounds(home()); whole.onclick = () => { wide = !wide; map.fitBounds(wide ? ALL : home()); label(); };
  S.regionSelect(() => { wide = false; label(); map.fitBounds(home()); panel.hidden = true; });
  L.control.zoom({position: 'topright'}).addTo(map); map.attributionControl.setPrefix('Leaflet').addAttribution('Coastline: GSHHG');
  for (const [n, z] of [['zones', 350], ['land', 360], ['names', 610]]) map.createPane(n).style.zIndex = z;
  map.getPane('land').style.pointerEvents = 'none'; map.getPane('names').style.pointerEvents = 'none';
  const pc = document.createElement('i'); pc.style.color = 'var(--land)'; document.body.append(pc);
  const tone = n => { pc.style.color = `var(${n})`; return getComputedStyle(pc).color; };
  const landLook = () => ({color: '#8a7a45', weight: .8, fillColor: tone('--land'), fillOpacity: 1});
  let coast, marks = [], layer = L.layerGroup().addTo(map), zoneLayers = [], zl;
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => coast?.setStyle(landLook()));

  const TOWNS = [['Juneau', 58.3, -134.42, 0], ['Haines', 59.236, -135.445, 0], ['Skagway', 59.458, -135.31, 0], ['Sitka', 57.053, -135.33, 0], ['Hoonah', 58.11, -135.44, 0], ['Angoon', 57.503, -134.58, 0], ['Gustavus', 58.413, -135.737, 8], ['Pelican', 57.96, -136.227, 8], ['Tenakee Springs', 57.78, -135.219, 8], ['Elfin Cove', 58.194, -136.343, 9], ['Kake', 56.976, -133.947, 0], ['Petersburg', 56.812, -132.956, 0], ['Wrangell', 56.471, -132.377, 0], ['Ketchikan', 55.342, -131.646, 0], ['Craig', 55.476, -133.148, 0], ['Yakutat', 59.547, -139.727, 0], ['Metlakatla', 55.129, -131.572, 8], ['Hydaburg', 55.205, -132.824, 8], ['Thorne Bay', 55.688, -132.522, 8], ['Port Alexander', 56.248, -134.647, 8]];
  const names = L.layerGroup().addTo(map);

  /* ---------- panel ---------- */
  const panel = $('#panel'); let openId = null;
  const show = html => { panel.innerHTML = html; panel.hidden = false; panel.scrollTop = 0; $('.x', panel).onclick = () => { panel.hidden = true; openId = null; }; };
  const head = t => `<div class="head"><h2>${esc(t)}</h2><button class="x" aria-label="Close">×</button></div>`;
  const rows = (list, gap) => { const out = []; let last = -1e12; for (const r of list) if (r[0] - last >= gap - 60) { out.push(r); last = r[0]; } return out; };
  async function station(s) {
    openId = s.id; const n = s.now, ok = fresh(n);
    show(head(s.name) + `<details open><summary>Current conditions</summary>${n ? `<div class="facts"><div><b>${n.wind == null ? '–' : n.wind === 0 ? 'Calm' : `${r0(n.wind)} kt`}</b>${n.wind && n.dir != null ? `Wind from ${card(n.dir)}` : 'Wind'}</div><div><b>${n.gust == null ? '–' : r0(n.gust) + ' kt'}</b>Gust</div><div><b>${n.air == null ? '–' : r0(n.air) + '°F'}</b>Air</div>${n.water != null ? `<div><b>${r0(n.water)}°F</b>Water</div>` : ''}${n.wave != null ? `<div><b>${n.wave} ft</b>Waves</div>` : ''}</div>` : '<p class="none">No recent report from this station.</p>'}
<p class="src">${n ? `${ok ? 'Read' : '<b>Old reading,</b> from'} ${esc(full(n.t))}. ` : ''}${link(S.stationUrl(s.id), 'View source: NDBC station page')}</p></details><div class="wp"></div><div class="more"><p class="none">Loading history and forecast</p></div>`);
    let d; try { const r = await fetch(`data/stations/${encodeURIComponent(s.id)}.json?t=${S.d.made}`); if (!r.ok) throw 0; d = await r.json(); } catch { if (openId === s.id) $('.more', panel).innerHTML = '<p class="none">History and forecast could not be loaded.</p>'; return; }
    if (openId !== s.id) return;
    const t = now(), past = d.history.filter(r => r[0] >= t - 90000), fut = d.forecast.filter(r => r[0] >= t - 3600 && r[0] <= t + 48 * 3600), any = past.some(r => r[2] != null);
    const table = (list, chance) => `<table><thead><tr><th>Time</th><th>Wind (kt)</th><th>Gust (kt)</th><th>${chance ? 'Precip' : 'Air °F'}</th></tr></thead><tbody>${list.map(r => `<tr><td>${esc(dayClock(r[0]))}</td><td>${S.windCell(r[1], r[2])}</td><td>${S.gustCell(r[3])}</td><td>${chance ? `${r[4] == null ? '–' : r[4] + '%'}<small>${esc(r[6])}</small>` : r[5] == null ? '–' : r0(r[5]) + '°'}</td></tr>`).join('')}</tbody></table>`;
    const pre = S.d.preview ? '<p class="none">Not loaded in this preview. Open Point Arden to see it with real data.</p>' : null;
    $('.more', panel).innerHTML = `<details${any ? ' open' : ''}><summary>Past 24 hours</summary><div class="a"></div>${any ? table(rows([...past].reverse().map(r => r).reduce((o, r) => (o.push([-r[0], ...r.slice(1)]), o), []), 3600).map(r => [-r[0], ...r.slice(1)])) : pre || '<p class="none">This station has not reported wind in the past day.</p>'}<p class="src">${link(S.stationUrl(s.id), 'View source: NDBC station page')}</p></details>
<details${fut.length ? ' open' : ''}><summary>NWS forecast at this spot</summary><div class="b"></div>${fut.length ? table(rows(fut, 10800), true) : pre || '<p class="none">No point forecast is loaded.</p>'}<p class="src">${d.made ? `Forecast made ${esc(full(Date.parse(d.made) / 1000))}. ` : ''}${link(S.pointUrl(s), 'View source: NWS point forecast')}</p></details>`;
    if (any) S.windPlot($('.a', panel), past, 'Measured wind (kt)', past[0][0], past[past.length - 1][0]);
    if (fut.length) S.windPlot($('.b', panel), fut, 'Forecast wind (kt)', fut[0][0], fut[fut.length - 1][0]);
  }
  const zone = z => { openId = z.id; show(head(z.name) + S.zoneHtml(z, false)); };

  /* ---------- arrows ---------- */
  const icon = (s, small, more) => {
    const n = s.now, ok = fresh(n) && n.wind != null, c = ok ? color(n.wind) : '#8b979e', g = ok && n.gust != null ? color(n.gust) : 'none';
    if (small || !ok) { const r = small ? 5 : 7; return L.divIcon({className: 'st', iconSize: [24, 24], html: `<svg width="24" height="24"><circle cx="12" cy="12" r="${r}" fill="${c}" stroke="#14222c"/></svg>`}); }
    const shape = !n.wind || n.dir == null ? `<circle cx="22" cy="22" r="8" fill="${c}" stroke="#14222c"/>` : `<path transform="rotate(${n.dir + 180} 22 22)" d="M22 7 32 22H26V36H18V22H12Z" fill="${c}" stroke="#14222c" stroke-width="1.2"/>`;
    return L.divIcon({className: 'st', iconSize: [44, 44], html: `<svg width="44" height="44"><circle cx="22" cy="22" r="19" fill="rgba(255,255,255,.72)" stroke="${g}" stroke-width="4.5"/>${shape}</svg>${more ? `<b>+${more}</b>` : ''}`});
  };
  function arrows() {                       // where stations crowd together, open water beats town, then the windiest shows and the rest become dots
    layer.clearLayers(); names.clearLayers(); const z = map.getZoom(), shown = [];
    const has = s => fresh(s.now) && s.now.wind != null, list = [...S.d.stations].sort((a, b) => has(b) - has(a) || (a.town ? 1 : 0) - (b.town ? 1 : 0) || (has(a) ? b.now.wind - a.now.wind : 0));
    for (const s of list) { const p = map.latLngToLayerPoint([s.lat, s.lon]), hit = z < 13 && shown.find(q => q.p.distanceTo(p) < 38); if (hit) hit.n++; else shown.push({s, p, n: 0}); }
    const top = new Map(shown.map(q => [q.s.id, q.n]));
    for (const s of [...list].reverse()) {
      const big = top.has(s.id), n = s.now, ok = fresh(n) && n.wind != null;
      if (!big && z < 9) continue;
      L.marker([s.lat, s.lon], {icon: icon(s, !big, top.get(s.id)), zIndexOffset: big ? 1000 + (ok ? n.wind * 10 : 0) : 0, title: s.name, alt: `${s.name}${ok ? `, wind ${card(n.dir)} ${r0(n.wind)} knots` : ', no current wind'}`}).on('click', () => {
        const q = top.get(s.id), group = q ? list.filter(o => map.latLngToLayerPoint([o.lat, o.lon]).distanceTo(map.latLngToLayerPoint([s.lat, s.lon])) < 38) : [];
        station(s); if (group.length > 1 && z < 13) { const d = document.createElement('p'); d.className = 'src'; d.innerHTML = 'Also here: ' + group.filter(o => o !== s).map(o => `<a href="#" data-id="${esc(o.id)}">${esc(o.name)}</a>`).join(', '); $('.head', panel).after(d); d.onclick = e => { e.preventDefault(); const o = S.d.stations.find(k => k.id === e.target.dataset.id); if (o) station(o); }; }
      }).addTo(layer);
    }
    for (const [n, la, lo, min] of TOWNS) if (z >= min) L.tooltip({permanent: true, direction: 'right', className: 'town', pane: 'names', offset: [shown.some(q => q.p.distanceTo(map.latLngToLayerPoint([la, lo])) < 24) ? 20 : 2, 0]}).setLatLng([la, lo]).setContent(n).addTo(names);
    if (z >= 8) for (const q of S.d.zones) if (q.lat) L.tooltip({permanent: true, direction: 'center', className: 'zn', pane: 'names'}).setLatLng([q.lat, q.lon + (q.id === 'PKZ031' ? .12 : 0)]).setContent(esc(q.name.split(',')[0])).addTo(names);
  }
  function zones() {
    zoneLayers.forEach(l => l.remove()); zoneLayers = [];
    for (const z of S.d.zones) {
      const g = zl.zones?.[z.id]; if (!g) continue;
      const a = z.alerts.map(sev), f = a.includes('storm') ? '#7a2fb0' : a.includes('gale') ? '#c51f36' : z.alerts.length ? '#e8b400' : '#5fa8c8';
      zoneLayers.push(L.polygon(g.map(p => p.map(r => r.map(([x, y]) => [y, x]))), {pane: 'zones', color: '#1d5672', weight: 1.2, dashArray: '5 4', fillColor: f, fillOpacity: z.alerts.length ? .22 : .05}).on('click', () => zone(z)).addTo(map));
    }
  }
  $('#legend').innerHTML = `Wind speed (kt). Ring shows gusts.<i style="background:linear-gradient(90deg,${[0, 5, 10, 12.5, 15, 17.5, 20, 25, 30, 35, 40].map(k => `${color(k)} ${k / .4}%`).join(',')})"></i><div class="tk"><span>0</span><span>10</span><span>20</span><span>30</span><span>40+</span></div>Shaded water: <span style="color:light-dark(#a3001f,#ff9aa8)">gale</span> or <span style="color:light-dark(#7a5b00,#ffd54a)">small craft</span>. Tap for the forecast.`;
  const get = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
  Promise.all([S.load(), get('assets/coast.json'), get('data/zones.json').catch(() => get('assets/zones_approx.json'))]).then(([, c, z]) => {
    zl = z; coast = L.geoJSON(c, {pane: 'land', interactive: false, renderer: L.canvas({pane: 'land', padding: .4}), style: landLook}).addTo(map);
    if (!z.official) map.attributionControl.addAttribution('Zone lines approximate');
    zones(); arrows(); map.on('zoomend', arrows);
    setInterval(() => { if (!document.hidden) { const was = S.d.made; S.load().then(() => { if (S.d.made !== was) { zones(); arrows(); } }).catch(() => {}); } }, 300000);
  }).catch(() => { $('#updated').textContent = 'The map data could not be loaded. Reload to try again.'; });
}
