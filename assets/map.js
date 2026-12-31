/* Wind map: one arrow per station, forecast zones underneath, details in a panel. */
{
  const {$, esc, clock, full, dayClock, link, color, card, r0, fresh, sev, now} = S;
  const v = S.remember(); $('#back').href = v === 'mobile' || v === 'desktop' ? AREA.pages + v + '.html' : AREA.index;
  const css = n => getComputedStyle(document.body).getPropertyValue(n);
  const map = L.map('map', {zoomControl: false, minZoom: 5, maxZoom: 13, zoomSnap: .5, maxBounds: AREA.limits, maxBoundsViscosity: .8});
  const ALL = AREA.bounds, home = () => { const {at: [y, x], r} = S.region(), d = Math.max(.28, r * .0125); return [[y - d, x - d * 2], [y + d, x + d * 2]]; };
  let wide = false; const whole = $('#whole'), label = () => { whole.textContent = wide ? 'My region' : 'Whole area'; };
  map.fitBounds(home()); whole.onclick = () => { wide = !wide; map.fitBounds(wide ? ALL : home()); label(); };
  S.regionSelect(() => { wide = false; label(); map.fitBounds(home()); panel.hidden = true; });
  L.control.zoom({position: 'topright'}).addTo(map); map.attributionControl.setPrefix('Leaflet');
  for (const [n, z] of [['zones', 350], ['land', 360], ['names', 610]]) map.createPane(n).style.zIndex = z;
  map.getPane('land').style.pointerEvents = 'none'; map.getPane('names').style.pointerEvents = 'none';
  const pc = document.createElement('i'); pc.style.color = 'var(--land)'; document.body.append(pc);
  const tone = n => { pc.style.color = `var(${n})`; return getComputedStyle(pc).color; };
  const landLook = () => ({color: '#8a7a45', weight: .8, fillColor: tone('--land'), fillOpacity: 1});
  /* USGS Topo is the background. Tiles are requested one level deeper and drawn at half size, because USGS only
     draws detailed shorelines from level 11 in. The built-in simple coastline is used when the person picks it or USGS cannot be reached. */
  const USGS = 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}';
  const saved = k => { try { if (k) localStorage.setItem('base', k); return localStorage.getItem('base'); } catch { return k; } };
  let topo = saved() !== 'simple', works = null, misses = 0;
  const tiles = L.tileLayer(USGS, {tileSize: 128, zoomOffset: 1, maxZoom: 13, className: 'topo', attribution: '<a href="https://www.usgs.gov/programs/national-geospatial-program/national-map">USGS The National Map</a>'});
  const baseBtn = document.createElement('button'); baseBtn.type = 'button'; baseBtn.id = 'base'; $('#whole').after(baseBtn);
  let coast, marks = [], layer = L.layerGroup().addTo(map), zoneLayers = [], zl;
  matchMedia('(prefers-color-scheme:dark)').addEventListener('change', () => coast?.setStyle(landLook()));

  const TOWNS = AREA.towns;
  const names = L.layerGroup().addTo(map);

  /* ---------- panel ---------- */
  const panel = $('#panel'); let openId = null;
  const close = () => { panel.hidden = true; openId = null; };
  map.on('click', close); document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  const show = html => { panel.innerHTML = html; panel.hidden = false; panel.scrollTop = 0; $('.x', panel).onclick = close; };
  const head = t => `<div class="head"><h2>${esc(t)}</h2><button class="x" aria-label="Close">×</button></div>`;
  const rows = (list, gap) => { const out = []; let last = -1e12; for (const r of list) if (r[0] - last >= gap - 60) { out.push(r); last = r[0]; } return out; };
  async function station(s) {
    openId = s.id; const n = s.now, ok = fresh(n);
    show(head(s.name) + `<details open><summary>Current conditions</summary>${n ? `<div class="facts"><div><b>${n.wind == null ? '–' : n.wind === 0 ? 'Calm' : `${r0(n.wind)} kt`}</b>${n.wind && n.dir != null ? `Wind from ${card(n.dir)}` : 'Wind'}</div><div><b>${n.gust == null ? '–' : r0(n.gust) + ' kt'}</b>Gust</div><div><b>${n.air == null ? '–' : r0(n.air) + '°F'}</b>Air</div>${n.water != null ? `<div><b>${r0(n.water)}°F</b>Water</div>` : ''}${n.wave != null ? `<div><b>${n.wave} ft</b>Waves</div>` : ''}</div>` : '<p class="none">No recent report from this station.</p>'}
<p class="src">${n ? `${ok ? 'Read' : '<b>Old reading,</b> from'} ${esc(full(n.t))}. ` : ''}${link(S.stationUrl(s), S.sourceName(s))}</p></details><div class="wp"></div><div class="more"><p class="none">Loading history and forecast</p></div>`);
    let d; try { const r = await fetch(`${AREA.data}stations/${encodeURIComponent(s.id)}.json?t=${S.d.made}`); if (!r.ok) throw 0; d = await r.json(); } catch { if (openId === s.id) $('.more', panel).innerHTML = '<p class="none">History and forecast could not be loaded.</p>'; return; }
    if (openId !== s.id) return;
    const t = now(), past = d.history.filter(r => r[0] >= t - 90000), fut = d.forecast.filter(r => r[0] >= t - 3600 && r[0] <= t + 48 * 3600), any = past.some(r => r[2] != null);
    const table = (list, chance) => `<table><thead><tr><th>Time</th><th>Wind (kt)</th><th>Gust (kt)</th><th>${chance ? 'Precip' : 'Air °F'}</th></tr></thead><tbody>${list.map(r => `<tr><td>${esc(dayClock(r[0]))}</td><td>${S.windCell(r[1], r[2])}</td><td>${S.gustCell(r[3])}</td><td>${chance ? `${r[4] == null ? '–' : r[4] + '%'}<small>${esc(r[6])}</small>` : r[5] == null ? '–' : r0(r[5]) + '°'}</td></tr>`).join('')}</tbody></table>`;
    const pre = S.d.preview ? '<p class="none">Not loaded in this preview.</p>' : null;
    $('.more', panel).innerHTML = `<details${any ? ' open' : ''}><summary>Past 24 hours</summary><div class="a"></div>${any ? table(rows([...past].reverse().map(r => r).reduce((o, r) => (o.push([-r[0], ...r.slice(1)]), o), []), 3600).map(r => [-r[0], ...r.slice(1)])) : pre || '<p class="none">This station has not reported wind in the past day.</p>'}<p class="src">${link(S.stationUrl(s), S.sourceName(s))}</p></details>
<details${fut.length ? ' open' : ''}><summary>NWS forecast at this spot</summary><div class="b"></div>${fut.length ? table(rows(fut, 10800), true) : pre || '<p class="none">No point forecast is loaded.</p>'}<p class="src">${d.made ? `Forecast made ${esc(full(Date.parse(d.made) / 1000))}. ` : ''}${link(S.pointUrl(s), 'View source: NWS point forecast')}</p></details>`;
    if (any) S.windPlot($('.a', panel), past, 'Measured wind (kt)', past[0][0], past[past.length - 1][0]);
    if (fut.length) S.windPlot($('.b', panel), fut, 'Forecast wind (kt)', fut[0][0], fut[fut.length - 1][0]);
  }
  function snow(s) {
    openId = s.id; const ok = S.snowNow(s);
    show(head(s.name + ' snow') + `<div class="facts"><div><b>${ok ? s.depth + ' in' : '–'}</b>Snow depth</div><div><b>${ok ? S.delta(s.d1) : '–'}</b>1 day, in</div><div><b>${ok ? S.delta(s.d7) : '–'}</b>7 days, in</div><div><b>${s.swe == null ? '–' : s.swe + ' in'}</b>Water in snow</div><div><b>${s.temp == null ? '–' : r0(s.temp) + '°F'}</b>Air</div><div><b>${s.elev.toLocaleString('en-US')} ft</b>Elevation</div></div><div class="sp"></div><p class="src">${s.t ? `${ok ? 'Depth read' : '<b>Last depth reading</b>'} ${esc(full(s.t))}. ` : ''}${link(S.snowUrl(s), 'View source: USDA SNOTEL page')}</p>`);
    S.snowPlot($('.sp', panel), s);
  }
  /* ---------- forecast spots ---------- (listed in spots.txt and spots-pws.txt) */
  async function spot(s) {
    openId = s.id; const src = `<p class="src">${link(S.pointUrl(s), 'View source: NWS point forecast')}</p>`;
    show(head(s.name) + '<div class="more"><p class="none">Loading the NWS forecast</p></div>');
    let d; try { const r = await fetch(`${AREA.data}stations/${encodeURIComponent(s.id)}.json?t=${S.d.made}`); if (!r.ok) throw 0; d = await r.json(); } catch { d = null; }
    if (openId !== s.id) return;
    const t = now(), fut = (d?.forecast || []).filter(r => r[0] >= t - 3600 && r[0] <= t + 48 * 3600), box = $('.more', panel);
    if (!fut.length) { box.innerHTML = '<p class="none">This forecast could not be loaded. Use the source link.</p>' + src; return; }
    // One extra column: waves on the water, snow level on land, when NWS gives them
    const [label, cell] = !s.land && fut.some(r => r[7] != null) ? ['Waves', r => r[7] == null ? '–' : r0(r[7]) + ' ft'] : s.land && fut.some(r => r[8] != null) ? ['Snow level', r => r[8] == null ? '–' : (Math.round(r[8] / 100) * 100).toLocaleString('en-US') + ' ft'] : [];
    box.innerHTML = `<p class="src">NWS forecast for this spot, not a measurement.</p><div class="b"></div><table><thead><tr><th>Time</th><th>Wind (kt)</th><th>Gust (kt)</th>${label ? `<th>${label}</th>` : ''}<th>Air °F</th><th>Precip</th></tr></thead><tbody>${rows(fut, 10800).map(r => `<tr><td>${esc(dayClock(r[0]))}</td><td>${S.windCell(r[1], r[2])}</td><td>${S.gustCell(r[3])}</td>${label ? `<td>${cell(r)}</td>` : ''}<td>${r[5] == null ? '–' : r0(r[5]) + '°'}</td><td>${r[4] == null ? '–' : r[4] + '%'}<small>${esc(r[6])}</small></td></tr>`).join('')}</tbody></table>${d.made ? `<p class="src">Forecast made ${esc(full(Date.parse(d.made) / 1000))}.</p>` : ''}${src}`;
    S.windPlot($('.b', panel), fut, 'Forecast wind (kt)', fut[0][0], fut[fut.length - 1][0]);
  }
  // Press and hold, or right-click, gives any point's coordinates and its NWS page
  map.on('contextmenu', e => {
    const la = e.latlng.lat.toFixed(3), lo = e.latlng.wrap().lng.toFixed(3), text = `${la}, ${lo}`; openId = 'point';
    show(head('This point') + `<div class="facts"><div><b>${text}</b>Latitude, longitude</div></div><p><button type="button" class="btn copy">Copy coordinates</button></p><p class="src">${link(S.pointUrl({lat: la, lon: lo}), 'Open the NWS forecast for this point')}</p>`);
    $('.copy', panel).onclick = async ev => { const b = ev.currentTarget; try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Copy failed. Select the numbers above.'; } };
  });
  // Every spot by name, since some sit under a station's arrow until the map is zoomed in
  const list = document.createElement('select'); list.id = 'spots'; list.hidden = true; list.setAttribute('aria-label', 'Forecast spots'); baseBtn.after(list);
  const fillList = () => {
    const a = [...(S.d.spots || [])].sort((p, q) => p.name.localeCompare(q.name)); list.hidden = !a.length;
    const group = (label, b) => b.length ? `<optgroup label="${label}">${b.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</optgroup>` : '';
    list.innerHTML = '<option value="">Forecast spots</option>' + group('Water', a.filter(s => !s.land)) + group('Land', a.filter(s => s.land));
  };
  list.onchange = () => {
    const s = S.d.spots.find(x => x.id === list.value); list.value = ''; list.blur(); if (!s) return;
    const z = Math.max(map.getZoom(), 11), p = map.project([s.lat, s.lon], z), side = innerWidth > 820;      // keep the spot clear of the panel
    map.setView(map.unproject(p.add(side ? [200, 0] : [0, map.getSize().y * .27]), z), z); spot(s);
  };
  const pin = '<svg width="24" height="32" viewBox="0 0 24 32"><path d="M12 31C12 31 23 19 23 11.5A11 11 0 0 0 1 11.5C1 19 12 31 12 31Z" stroke="#fff" stroke-width="2"/><circle cx="12" cy="11.5" r="4.2" fill="#fff"/></svg>';
  const zone = z => { openId = z.id; show(head(z.name) + S.zoneHtml(z, false)); };

  /* ---------- arrows ---------- */
  const icon = (s, small, more, text) => {
    const n = s.now, ok = fresh(n) && n.wind != null, c = ok ? color(n.wind) : '#8b979e', g = ok && n.gust != null ? color(n.gust) : 'none';
    if (small || !ok) { const r = small ? 5 : 7; return L.divIcon({className: 'st', iconSize: [24, 24], html: `<svg width="24" height="24"><circle cx="12" cy="12" r="${r}" fill="${c}" stroke="#14222c"/></svg>`}); }
    const lab = text ? `<span class="lab ${text}">${n.wind ? r0(n.wind) + ' kt' : 'Calm'}${n.air != null ? `<i>${r0(n.air)}°F</i>` : ''}</span>` : '';
    const shape = !n.wind || n.dir == null ? `<circle cx="22" cy="22" r="8" fill="${c}" stroke="#14222c"/>` : `<path transform="rotate(${n.dir + 180} 22 22)" d="M22 7 32 22H26V36H18V22H12Z" fill="${c}" stroke="#14222c" stroke-width="1.2"/>`;
    return L.divIcon({className: 'st', iconSize: [44, 44], html: `<svg width="44" height="44"><circle cx="22" cy="22" r="19" fill="rgba(255,255,255,.72)" stroke="${g}" stroke-width="4.5"/>${shape}</svg>${more ? `<b>+${more}</b>` : ''}${lab}`});
  };
  function arrows() {                       // where stations crowd together, open water beats town, then the windiest shows and the rest become dots
    layer.clearLayers(); names.clearLayers(); const z = map.getZoom(), onTopo = topo && works, shown = [], text = z >= 7;
    // every arrow, number and name claims a box [left, top, right, bottom] so nothing prints over anything else
    const at = o => map.latLngToLayerPoint([o.lat, o.lon]), taken = [], box = (p, l, t, w, h) => [p.x + l, p.y + t, p.x + l + w, p.y + t + h];
    const hits = k => taken.find(q => q.b[0] < k[2] && k[0] < q.b[2] && q.b[1] < k[3] && k[1] < q.b[3]), take = (k, o) => taken.push({b: k, o});
    const has = s => fresh(s.now) && s.now.wind != null, list = [...S.d.stations].sort((a, b) => has(b) - has(a) || (a.town ? 1 : 0) - (b.town ? 1 : 0) || (has(a) ? b.now.wind - a.now.wind : 0));
    for (const s of list) {
      const p = at(s), w = has(s), k = w ? 19 : 9, me = box(p, -k, -k, 2 * k, 2 * k), q = {s, p, m: [], side: null}; let hit = hits(me);
      if (!hit && w && text) { const R = box(p, 20, -17, 48, 34), L_ = box(p, -68, -17, 48, 34), c = !hits(R) ? ['r', R] : !hits(L_) ? ['l', L_] : null; if (c) { q.side = c[0]; take(c[1], q); } else hit = hits(R); }
      if (hit && z < 13) hit.o.m.push(s); else { take(me, q); shown.push(q); }
    }
    const snows = (S.d.mountain || []).filter(s => { const k = box(at(s), -26, -13, 52, 26); if (!(S.snowNow(s) || z >= 9) || z < 9 && hits(k)) return false; take(k, {m: []}); return true; });
    const spots = z < 8 ? [] : S.d.spots || [], pins = new Set(z < 10 ? [] : spots.filter(s => { const k = box(at(s), -12, -32, 24, 32); if (hits(k)) return false; take(k, {m: []}); return true; }));    // dots until there is room for pins
    const top = new Map(shown.map(q => [q.s.id, q]));
    for (const s of [...list].reverse()) {
      const big = top.has(s.id), n = s.now, ok = fresh(n) && n.wind != null;
      if (!big && z < 9) continue;
      L.marker([s.lat, s.lon], {icon: icon(s, !big, top.get(s.id)?.m.length, top.get(s.id)?.side), zIndexOffset: big ? 1000 + (ok ? n.wind * 10 : 0) : 0, title: s.name, riseOnHover: true, alt: `${s.name}${ok ? `, wind ${card(n.dir)} ${r0(n.wind)} knots` : ', no current wind'}`}).on('click', () => {
        const group = top.get(s.id)?.m || [];
        station(s); if (group.length) { const d = document.createElement('p'); d.className = 'src'; d.innerHTML = 'Also here: ' + group.map(o => `<a href="#" data-id="${esc(o.id)}">${esc(o.name)}</a>`).join(', '); $('.head', panel).after(d); d.onclick = e => { e.preventDefault(); const o = S.d.stations.find(k => k.id === e.target.dataset.id); if (o) station(o); }; }
      }).addTo(layer);
    }
    const name = (text_, la, lo, cls, spots, w, h, style) => {        // spots: direction, x and y offset, tried in order
      const p = at({lat: la, lon: lo});
      for (const [dir, x, y] of spots) {
        const k = box(p, dir === 'right' ? x : dir === 'left' ? x - w : x - w / 2, y - h / 2, w, h); if (hits(k)) continue;
        take(k, {m: []}); L.tooltip({permanent: true, direction: dir, className: cls, pane: 'names', offset: [x, y]}).setLatLng([la, lo]).setContent(style ? `<span style="${style}">${esc(text_)}</span>` : esc(text_)).addTo(names); return;
      }
    };
    for (const s of spots) {
      const big = pins.has(s);
      L.marker([s.lat, s.lon], {icon: L.divIcon({className: 'st spot' + (s.land ? ' land' : ''), iconSize: big ? [36, 40] : [28, 28], iconAnchor: big ? [18, 38] : [14, 14], html: big ? pin : '<i class="dot"></i>'}), zIndexOffset: big ? 3000 : 400, title: s.name + ' forecast', alt: s.name + ' forecast'}).on('click', () => spot(s)).addTo(layer);
      if (z >= 10) name(s.name, s.lat, s.lon, 'town', big ? [['right', 13, -18], ['left', -13, -18], ['center', 0, 10], ['center', 0, -42]] : [['right', 9, 0], ['left', -9, 0], ['center', 0, 16], ['center', 0, -16]], s.name.length * 7.2, 18);
    }
    for (const [n, la, lo, min] of TOWNS) if (z >= min) name(n, la, lo, 'town', [['right', 2, 0], ['left', -2, 0], ['right', 2, 26], ['right', 2, -26], ['left', -2, 26], ['left', -2, -26], ['right', 22, 0], ['left', -22, 0], ['right', 2, 40], ['right', 2, -40]], n.length * 7.5, 18);
    for (const s of snows) L.marker([s.lat, s.lon], {icon: L.divIcon({className: 'sn', iconSize: [0, 0], html: `<span>${S.snowNow(s) ? s.depth + ' in' : 'Snow'}</span>`}), zIndexOffset: 500, title: `${s.name} snow depth`, alt: `${s.name} snow depth`}).on('click', () => snow(s)).addTo(layer);
    if (z >= 8) for (const q of S.d.zones) if (q.lat) { const n = q.name.split(',')[0]; name(n, q.lat, q.lon + (q.id === 'PKZ031' ? .12 : 0), 'zn', [0, 30, -30, 60, -60, 90].map(y => ['center', 0, y]), Math.min(110, n.length * 7.5), n.length > 14 ? 32 : 16, onTopo && q.alerts.length ? `display:inline-block;padding:2px 6px;border-radius:3px;background:${alertColor(q)};color:${alertColor(q) === '#e8b400' ? '#14222c' : '#fff'};text-shadow:none` : ''); }
  }
  const alertColor = z => { const a = z.alerts.map(sev); return a.includes('storm') ? '#7a2fb0' : a.includes('gale') ? '#c51f36' : z.alerts.length ? '#e8b400' : ''; };
  /* Only the lines where one zone meets another, or that cross open ocean. The stretches that follow the shore are left out,
     because they are coarser than the topo's own shoreline. */
  function borders() {
    const segs = [], grid = new Map(), C = .05, key = (x, y) => Math.floor(x / C) + ',' + Math.floor(y / C);
    for (const [id, polys] of Object.entries(zl.zones || {})) for (const p of polys) for (const ring of p) for (let i = 1; i < ring.length; i++) {
      const a = ring[i - 1], b = ring[i], len = Math.hypot((a[0] - b[0]) * .53, a[1] - b[1]); if (len < .004) continue;
      const q = {id, a, b, len}; segs.push(q);
      const x0 = Math.floor(Math.min(a[0], b[0]) / C - .1), x1 = Math.floor(Math.max(a[0], b[0]) / C + .1), y0 = Math.floor(Math.min(a[1], b[1]) / C - .1), y1 = Math.floor(Math.max(a[1], b[1]) / C + .1);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { const k = x + ',' + y; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(q); }
    }
    const off = (x, y, {a, b}) => { const ux = (b[0] - a[0]) * .53, uy = b[1] - a[1], px = (x - a[0]) * .53, py = y - a[1], t = Math.max(0, Math.min(1, (px * ux + py * uy) / (ux * ux + uy * uy))); return Math.hypot(px - t * ux, py - t * uy); };
    return segs.filter(s => {
      const next = [.3, .7].map(f => { const x = s.a[0] + (s.b[0] - s.a[0]) * f, y = s.a[1] + (s.b[1] - s.a[1]) * f; return (grid.get(key(x, y)) || []).find(o => o.id !== s.id && off(x, y, o) < .004)?.id; });
      return next[0] && next[1] ? s.id < next[0] : s.len > .15;                // a shared line is drawn once
    }).map(s => [[s.a[1], s.a[0]], [s.b[1], s.b[0]]]);
  }
  function zones() {
    zoneLayers.forEach(l => l.remove()); zoneLayers = []; const onTopo = topo && works, far = map.getZoom() < 8;
    if (onTopo) zoneLayers.push(L.polyline(edges ??= borders(), {pane: 'zones', color: '#173f58', weight: 1.6, dashArray: '6 5', opacity: .75, interactive: false}).addTo(map));
    for (const z of S.d.zones) {
      const g = zl.zones?.[z.id]; if (!g) continue;
      const f = alertColor(z) || '#5fa8c8';
      zoneLayers.push(L.polygon(g.map(p => p.map(r => r.map(([x, y]) => [y, x]))), {pane: 'zones', color: '#1d5672', weight: 1.2, dashArray: '5 4', stroke: !onTopo, fillColor: f, fillOpacity: onTopo ? (far && z.alerts.length ? .25 : 0) : z.alerts.length ? .22 : .05}).on('click', e => { L.DomEvent.stopPropagation(e); if (panel.hidden) zone(z); else close(); }).addTo(map));
    }
  }
  const legend = () => { $('#legend').innerHTML = `Wind (kt), ring shows gusts<i style="background:linear-gradient(90deg,${[0, 5, 10, 12.5, 15, 17.5, 20, 25, 30, 35, 40].map(k => `${color(k)} ${k / .4}%`).join(',')})"></i><div class="tk"><span>0</span><span>10</span><span>20</span><span>30</span><span>40+</span></div>${topo && works ? 'Zone names turn' : 'Shaded water:'} <span style="color:light-dark(#a3001f,#ff9aa8)">${topo && works ? 'red for gale' : 'gale'}</span> or <span style="color:light-dark(#7a5b00,#ffd54a)">${topo && works ? 'yellow for small craft' : 'small craft'}</span>. Tap ${topo && works ? 'water' : ''} for the forecast.<br>Blue box: snow depth.${S.d?.spots?.length ? '<br>Dot or pin: NWS forecast,<br>blue on water, green on land.' : ''}<br>Hold anywhere for its NWS link.`; };
  const get = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
  let edges = null, asked = null, ready = false;
  const redraw = () => { legend(); if (ready) { zones(); arrows(); } };
  const simple = show => {                    // the coastline file is only downloaded if it is needed
    if (!show) { coast?.remove(); return; }
    (asked ??= get(AREA.coast)).then(c => { coast ??= L.geoJSON(c, {pane: 'land', interactive: false, attribution: 'Coastline: GSHHG', renderer: L.canvas({pane: 'land', padding: .4}), style: landLook}); if (!(topo && works)) coast.addTo(map); }).catch(() => { asked = null; });
  };
  function base() {
    baseBtn.textContent = topo && works !== false ? 'Simple map' : 'Topo map'; document.body.classList.toggle('on-topo', topo && !!works);
    if (topo) { tiles.addTo(map); simple(works === false); } else { tiles.remove(); simple(true); }
    redraw();
  }
  tiles.on('tileload', () => { misses = 0; if (!works) { works = true; base(); } });
  tiles.on('tileerror', () => { if (++misses > 5 && works !== false) { works = false; base(); } });
  setTimeout(() => { if (works === null && topo) { works = false; base(); } }, 6000);      // slow or blocked: show the simple coast meanwhile
  baseBtn.onclick = () => { topo = !topo || works === false; saved(topo ? 'topo' : 'simple'); if (topo) { works = null; misses = 0; tiles.redraw(); } base(); };
  base();
  Promise.all([S.load(), get(AREA.data + 'zones.json').catch(() => get(AREA.outlines))]).then(([, z]) => {
    zl = z; ready = true; fillList(); if (!z.official) map.attributionControl.addAttribution('Zone lines approximate');
    redraw(); map.on('zoomend', () => { zones(); arrows(); });
    setInterval(() => { if (!document.hidden) { const was = S.d.made; S.load().then(() => { if (S.d.made !== was) { legend(); fillList(); zones(); arrows(); } }).catch(() => {}); } }, 300000);
  }).catch(() => { $('#updated').textContent = 'The map data could not be loaded. Reload to try again.'; });
}
