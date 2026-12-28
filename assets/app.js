/* Shared by every page: data loading, formatting, tables and plots. */
const S = {};
{
  const TZ = 'America/Juneau';
  const $ = (q, el = document) => el.querySelector(q);
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const fmt = o => { const f = new Intl.DateTimeFormat('en-US', {timeZone: TZ, ...o}); return t => f.format(new Date(t * 1000)); };
  const clock = fmt({hour: 'numeric', minute: '2-digit'}), dayClock = fmt({weekday: 'short', hour: 'numeric', minute: '2-digit'});
  const full = fmt({weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit'});
  const dayName = fmt({weekday: 'short', month: 'short', day: 'numeric'}), wd = fmt({weekday: 'short'}), hourOnly = fmt({hour: 'numeric'});
  const hour24 = fmt({hour: '2-digit', hourCycle: 'h23'});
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
  const windCell = (dir, kt) => kt == null ? '–' : `<span class="w">${arrow(dir, kt)}${kt === 0 ? 'Calm' : `${card(dir)} ${r0(kt)}`}</span>`;
  const gustCell = kt => kt == null ? '–' : `<span class="w"><i class="sw" style="--c:${color(kt)}"></i>${r0(kt)}</span>`;
  const sev = a => /storm|hurricane|high wind/i.test(a) ? 'storm' : /gale/i.test(a) ? 'gale' : '';
  const nice = n => { const s = n.toLowerCase(); return s[0].toUpperCase() + s.slice(1).replace(/\b(mon|tue|wed|thu|fri|sat|sun)\b/g, m => m[0].toUpperCase() + m.slice(1)); };
  const stationUrl = id => `https://www.ndbc.noaa.gov/station_page.php?station=${encodeURIComponent(id.toLowerCase())}`;
  const zoneUrl = id => `https://forecast.weather.gov/MapClick.php?zoneid=${encodeURIComponent(id)}`;
  const tideUrl = id => `https://tidesandcurrents.noaa.gov/noaatidepredictions.html?id=${encodeURIComponent(id)}`;
  const pointUrl = s => `https://forecast.weather.gov/MapClick.php?lat=${s.lat}&lon=${s.lon}`;

  /* ---------- near Juneau first ----------
     Distances are statute miles from Juneau airport. Anything past NEAR waits behind a More button. */
  const JNU = [58.355, -134.576], NEAR = 22, HOME_ZONES = ['PKZ013', 'PKZ031'];
  const TIDE_AT = {9452263: [58.38, -134.65], 9452210: [58.299, -134.411], 9452400: [59.45, -135.327], 9452435: [59.23, -135.433], 9452438: [58.108, -135.444], 9452534: [58.457, -135.883], 9452437: [58.417, -135.447], 9452634: [58.195, -136.347], 9452611: [57.958, -136.227], 9452321: [58.255, -134.895], 9452123: [58.068, -134.012], 9452386: [57.779, -135.22], 9451895: [57.47, -134.565], 9451600: [57.051, -135.344], 9451528: [56.948, -133.895], 9451439: [56.815, -132.957]};
  const miles = (la, lo) => Math.hypot((la - JNU[0]) * 69.2, (lo - JNU[1]) * 69.2 * Math.cos(JNU[0] * Math.PI / 180));
  const split = (list, at) => { const a = list.map(x => [x, at(x)]).sort((p, q) => p[1] - q[1]); return [a.filter(p => p[1] <= NEAR).map(p => p[0]), a.filter(p => p[1] > NEAR).map(p => p[0])]; };
  const nearStations = () => split(S.d.stations, s => miles(s.lat, s.lon));
  const zonesBy = () => { const h = HOME_ZONES.map(id => S.d.zones.find(z => z.id === id)).filter(Boolean); return [h, S.d.zones.filter(z => !HOME_ZONES.includes(z.id)).sort((a, b) => miles(a.lat, a.lon) - miles(b.lat, b.lon))]; };
  const townAt = w => { const m = /lat=([\d.-]+)&lon=([\d.-]+)/.exec(w.url) || [0, 0, 0]; return miles(+m[1], +m[2]); };
  const more = {};
  const moreBtn = (id, text, less = 'Show only near Juneau') => `<button type="button" class="more-btn" data-more="${id}" aria-expanded="${!!more[id]}">${more[id] ? less : text}</button>`;
  const onMore = (el, redraw) => el.querySelectorAll('[data-more]').forEach(b => { b.onclick = () => { more[b.dataset.more] = !more[b.dataset.more]; redraw(el); $(`[data-more="${b.dataset.more}"]`, el)?.focus({preventScroll: true}); }; });

  /* ---------- plots ---------- */
  function plot(el, c) {
    const box = document.createElement('div'); box.className = 'plot';
    box.innerHTML = `<h4>${esc(c.title)}<span></span></h4><svg role="img" aria-label="${esc(c.title)}"></svg>`; el.append(box);
    const svg = $('svg', box), out = $('span', box), H = c.h || 150, L = 30, R = 8, T = 10, B = 24;
    const pts = c.series.flatMap(s => s.pts.map(p => p[1])).filter(v => v != null);
    let lo = c.min ?? Math.min(...pts), hi = c.max ?? Math.max(...pts, c.atLeast ?? -1e9);
    const step = [1, 2, 5, 10, 20, 25, 50].find(s => (hi - lo) / s <= 4.5) || 50;
    lo = c.min ?? Math.floor(lo / step) * step; hi = c.max ?? Math.ceil((hi + .01) / step) * step;
    let W = 0, pick = null;
    const X = t => L + (t - c.t0) / (c.t1 - c.t0) * (W - L - R), Y = v => T + (hi - v) / (hi - lo) * (H - T - B);
    const path = p => { let d = '', up = true; for (const [t, v] of p) { if (v == null) { up = true; continue; } d += (up ? 'M' : 'L') + X(t).toFixed(1) + ' ' + Y(v).toFixed(1); up = false; } return d; };
    const draw = () => {
      W = svg.clientWidth; if (!W) return;
      svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      let g = '';
      for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-6; v += step) g += `<line class="grid" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 5}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`;
      const every = (c.t1 - c.t0) / 3600 * 46 / (W - L - R), hrs = [3, 6, 12, 24].find(h => h >= every) || 48;
      for (let t = Math.ceil(c.t0 / 3600) * 3600; t <= c.t1; t += 3600) {
        const h = +hour24(t); if (h % Math.min(hrs, 24)) continue;
        if (h === 0) g += `<line class="grid" stroke-dasharray="2 3" x1="${X(t)}" x2="${X(t)}" y1="${T}" y2="${H - B}"/>`;
        if (X(t) > L + 8 && X(t) < W - 20) g += `<text x="${X(t)}" y="${H - 6}" text-anchor="middle">${h === 0 ? wd(t) : hourOnly(t).replace(/\s/g, '').toLowerCase()}</text>`;
      }
      for (const s of c.series) {
        if (s.kind === 'bars') { const w = Math.max(1, X(3600) - X(0) - 1); g += s.pts.map(([t, v]) => v ? `<rect class="fill" x="${X(t)}" y="${Y(v)}" width="${w}" height="${Y(lo) - Y(v)}"/>` : '').join(''); }
        else if (s.kind === 'area') { const p = s.pts; g += `<path class="fill" d="${path(p)}L${X(p[p.length - 1][0])} ${H - B}L${X(p[0][0])} ${H - B}Z"/><path class="ln" d="${path(p)}"/>`; }
        else { g += `<path class="${s.cls || 'ln'}" d="${path(s.pts)}"/>`; if (s.dots) g += s.pts.map(([t, v]) => v == null ? '' : `<circle class="dotg" r="2.4" cx="${X(t)}" cy="${Y(v)}"/>`).join(''); }
      }
      if (c.freeze && lo < 32 && hi > 32) g += `<line x1="${L}" x2="${W - R}" y1="${Y(32)}" y2="${Y(32)}" stroke="#2f7fd1" stroke-width="1.5"/><text x="${W - R}" y="${Y(32) - 4}" text-anchor="end">Freezing</text>`;
      const n = now();
      if (n >= c.t0 && n <= c.t1) { g += `<line class="nowl" x1="${X(n)}" x2="${X(n)}" y1="${T}" y2="${H - B}"/>`; if (c.dot) g += `<circle cx="${X(n)}" cy="${Y(c.dot(n))}" r="7" fill="var(--mark)" stroke="var(--paper)" stroke-width="2.5"/>`; }
      if (c.marks) g += c.marks.filter(m => m[0] >= c.t0 && m[0] <= c.t1).map(([t, v, k]) => `<text x="${Math.max(L + 26, Math.min(W - 30, X(t)))}" y="${k === 'H' ? Y(v) - 6 : Y(v) + 17}" text-anchor="middle" style="fill:var(--ink)">${v} ft</text>`).join('');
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
  let tideId = '9452263';
  function tides(el) {
    const [close, far] = split(S.d.tides, x => TIDE_AT[x.id] ? miles(...TIDE_AT[x.id]) : 999);
    if (!more.tides && !close.some(x => x.id === tideId)) tideId = '9452263';
    const {s, v, n} = tideNow(tideId), t = now();
    el.innerHTML = pick('tideSel', 'Location', (more.tides ? [...close, ...far] : close).map(x => [x.id, x.name]), tideId) + moreBtn('tides', `More locations (${far.length})`)
      + (v == null || !n ? '<p class="none">No tide prediction is loaded for this place right now.</p>' : `<div class="now"><span class="big">${v.toFixed(1)} ft</span><span>${n[2] === 'H' ? 'Rising' : 'Falling'}. ${n[2] === 'H' ? 'High' : 'Low'} ${n[1]} ft at ${esc(clock(n[0]))}</span></div>`)
      + '<div class="curve"></div>' + (s.note ? `<p class="src">${esc(s.note)}</p>` : '')
      + (S.d.gauge && ['9452263', '9452210'].includes(s.id) ? `<p class="src">Measured at the downtown Juneau gauge: <b>${S.d.gauge.ft} ft</b> at ${esc(dayClock(S.d.gauge.t))}. Wind and pressure can push real water levels off the prediction.</p>` : '')
      + '<div class="days"></div>' + `<p class="src">Predicted heights above MLLW. ${link(tideUrl(s.id), 'View source: NOAA tides')}</p>`;
    $('select', el).onchange = e => { tideId = e.target.value; tides(el); refreshHints(); };
    onMore(el, e => { tides(e); refreshHints(); });
    const h = s.hilo; if (h.length < 2) return;
    const t0 = Math.max(h[0][0], t - 6 * 3600), t1 = Math.min(h[h.length - 1][0], t0 + 30 * 3600), pts = [];
    for (let k = t0; k <= t1; k += 600) pts.push([k, height(h, k)]);
    plot($('.curve', el), {title: 'Tide', h: 220, t0, t1, series: [{kind: 'area', pts}], atLeast: Math.max(...h.map(x => x[1])) + 1.5, dot: k => height(h, k) ?? 0, marks: h,
      read: k => `${esc(dayClock(k))}: ${(height(h, k) ?? 0).toFixed(1)} ft`});
    const days = {}; for (const x of h) (days[dayName(x[0])] ??= []).push(x);
    const today = dayName(t), keys = Object.keys(days); const from = Math.max(0, keys.indexOf(today));
    $('.days', el).innerHTML = `<table><thead><tr><th>Day</th><th>High</th><th>Low</th></tr></thead><tbody>${keys.slice(from, from + 7).map(d => `<tr><td>${esc(d)}</td>${['H', 'L'].map(k => `<td>${days[d].filter(x => x[2] === k).map(x => `${esc(clock(x[0]))}, <b>${x[1].toFixed(1)} ft</b>`).join('<br>') || '–'}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }

  /* ---------- shorter wording for the tables ----------
     The untouched NWS text stays one tap away under "Full NWS wording". */
  const when = s => s.replace(/\bearly in the (morning|afternoon|evening)\b/gi, (_, a) => 'early ' + PART[a.toLowerCase()]).replace(/\blate in the (morning|afternoon|evening)\b/gi, (_, a) => 'late ' + PART[a.toLowerCase()])
    .replace(/\bin the (morning|afternoon|evening)\b/gi, (_, a) => 'in ' + PART[a.toLowerCase()]);
  const PART = {morning: 'AM', afternoon: 'PM', evening: 'eve'};
  const shortWind = s => when(s || '').replace(/,?\s+(?:then\s+)?becoming\s+/gi, ', then ').replace(/,?\s+(?:then\s+)?(?:increasing|building|rising)\s+to\s+/gi, ', up to ').replace(/,?\s+(?:then\s+)?(?:diminishing|decreasing|subsiding|easing)\s+to\s+/gi, ', down to ')
    .replace(/, except (\d+ ft) near ocean entrances/gi, ', $1 near entrances').replace(/near ocean entrances/gi, 'near entrances').replace(/\b(\d+ ft) or less/gi, '≤$1').replace(/(\d) (kt|ft)\b/g, '$1\u00a0$2');
  const shortTown = s => shortWind((s || '').replace(/ mph/g, '')).replace(/\b(north|south)(east|west)?\b|\b(east|west)\b/gi, m => ({north: 'N', south: 'S', east: 'E', west: 'W', northeast: 'NE', northwest: 'NW', southeast: 'SE', southwest: 'SW'})[m.toLowerCase()]).replace(/\baround (\d)/g, '$1').replace(/(\d+) to (\d+)/g, '$1-$2');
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
  let zoneSel = 'all';
  function marine(el) {
    const [home, far] = zonesBy();
    el.innerHTML = `<div class="zones">${home.map(z => zoneHtml(z)).join('')}</div>${moreBtn('marine', `More zones (${far.length})`)}`
      + (more.marine ? pick('zoneSel', 'Other zones', [['all', 'All, closest first'], ...far.map(z => [z.id, z.name])], zoneSel) + `<div class="zones">${far.filter(z => zoneSel === 'all' || z.id === zoneSel).map(z => zoneHtml(z)).join('')}</div>` : '')
      + `<p class="src">Wind and gusts in knots. Colors follow the strongest wind in each period. The % is the highest hourly chance at one NWS forecast point in the zone.${S.d.preview ? ' In this preview, only Stephens Passage has the % loaded.' : ''}</p>`;
    if (more.marine) $('select', el).onchange = e => { zoneSel = e.target.value; marine(el); };
    onMore(el, marine);
  }

  /* ---------- stations ---------- */
  const inHg = mb => mb == null ? '–' : (mb / 33.8639).toFixed(2);
  function stations(el) {
    const row = s => {
      const n = s.now, ok = fresh(n);
      const extra = n && ok ? [n.wave != null && `Waves ${n.wave} ft${n.per ? ` at ${r0(n.per)} s` : ''}`, n.water != null && `Water ${r0(n.water)}°F`].filter(Boolean).join(', ') : '';
      return `<tr><td>${link(stationUrl(s.id), s.name)}<small>${n ? esc(ok ? clock(n.t) : `Last report ${full(n.t)}`) : 'No recent report'}${extra ? `<br>${esc(extra)}` : ''}</small></td><td>${ok ? windCell(n.dir, n.wind) : '–'}</td><td>${ok ? gustCell(n.gust) : '–'}</td><td>${ok && n.air != null ? r0(n.air) + '°' : '–'}</td></tr>`;
    };
    const [close, far] = nearStations();
    const FIRST = [3, 1], rank = g => FIRST.includes(g) ? FIRST.indexOf(g) : 9;   // Stephens Passage, then Southern Lynn, then by distance
    const grouped = list => [...new Set(list.map(x => x.group))].sort((a, b) => rank(a) - rank(b)).map(g => `<tr class="group"><td colspan="4">${esc(S.d.groups[g])}</td></tr>` + list.filter(x => x.group === g).map(row).join('')).join('');
    const table = list => `<table class="stn"><thead><tr><th>Station</th><th>Wind (kt)</th><th>Gust (kt)</th><th>Air °F</th></tr></thead><tbody>${grouped(list)}</tbody></table>`;
    el.innerHTML = table(close) + moreBtn('stations', `More stations (${far.length})`) + (more.stations ? table(far) : '')
      + '<p class="src">Each station name opens its NDBC page. Arrows point the way the wind is blowing. Tap an arrow on the <a href="map.html">wind map</a> for the past 24 hours and forecast.</p>';
    onMore(el, stations);
  }

  /* ---------- towns ---------- */
  let townSel = 'Auke Bay';
  function land(el) {
    const [close, far] = split(S.d.towns, townAt);
    if (!more.land && !close.some(x => x.name === townSel)) townSel = 'Auke Bay';
    const w = S.d.towns.find(x => x.name === townSel) || S.d.towns[0], t = now();
    el.innerHTML = pick('townSel', 'Community', (more.land ? [...close, ...far] : close).map(x => [x.name, x.name]), w.name) + moreBtn('land', `More communities (${far.length})`) + w.alerts.map(a => `<span class="alert ${sev(a.name)}">${link(a.url, a.name)}</span>`).join('') + '<div class="hourly"></div>'
      + (w.periods.length ? `<table><thead><tr><th>Period</th><th>Temp</th><th>Wind (mph)</th><th>Gust</th><th>Precip</th></tr></thead><tbody>${w.periods.map(p => `<tr><td>${esc(p.name)}<small>${esc(p.wx)}</small></td><td>${p.label === 'High' ? 'High' : 'Low'} ${p.temp}°</td><td>${p.wind ? esc(shortTown(p.wind)) : '–'}</td><td>${p.gust ?? '–'}</td><td>${p.pop != null ? p.pop + '%' : '–'}</td></tr>`).join('')}</tbody></table><details class="txt"><summary>Full NWS wording</summary>${w.periods.map(p => `<p><b>${esc(p.name)}.</b> ${esc(p.text)}</p>`).join('')}</details>`
        : `<p class="none">${S.d.preview ? 'Not loaded in this preview. Auke Bay, Haines and Sitka have real data; the live site fills in every town.' : 'This forecast could not be loaded. Use the source link.'}</p>`)
      + `<p class="src">${w.made ? `Forecast made ${esc(full(Date.parse(w.made) / 1000))}. ` : ''}${link(w.url, 'View source: NWS forecast page')}</p>`;
    $('select', el).onchange = e => { townSel = e.target.value; land(el); refreshHints(); };
    onMore(el, e => { land(e); refreshHints(); });
    const h = w.hourly.filter(r => r[0] >= t - 3600 && r[0] <= t + 48 * 3600), box = $('.hourly', el);
    if (h.length < 3) { if (w.periods.length && S.d.preview) box.innerHTML = '<p class="none">Hourly plots are only loaded for Auke Bay in this preview.</p>'; return; }
    const t0 = h[0][0], t1 = h[h.length - 1][0], at = k => near(h, k);
    plot(box, {title: 'Temperature (°F)', h: 140, t0, t1, freeze: true, series: [{pts: h.map(r => [r[0], r[5]])}], read: k => `${esc(dayClock(at(k)[0]))}: ${at(k)[5]}°F`});
    plot(box, {title: 'Chance of rain or snow (%)', h: 120, t0, t1, min: 0, max: 100, series: [{kind: 'bars', pts: h.map(r => [r[0], r[4]])}], read: k => `${esc(dayClock(at(k)[0]))}: ${at(k)[4] ?? '–'}%${at(k)[6] ? ` ${esc(at(k)[6])}` : ''}`});
    windPlot(box, h, 'Wind (mph)', t0, t1, 'mph');
  }

  /* ---------- page ---------- */
  const hint = {
    marine: () => zonesBy()[0].map(z => `${z.name}: ${z.alerts.length ? z.alerts[0].replace(/^(gale warning|small craft advisory|storm warning).*/i, '$1').toLowerCase() : 'no warnings'}`).join('. '),
    stations: () => { const b = nearStations()[0].filter(s => fresh(s.now) && s.now.wind != null).sort((x, y) => y.now.wind - x.now.wind)[0]; return b ? `Windiest near Juneau: ${b.name}, ${r0(b.now.wind)} kt${b.now.gust ? ` gusting ${r0(b.now.gust)}` : ''}` : 'No current readings near Juneau'; },
    tides: () => { const x = tideNow(tideId); return `${x.s.name}: ${x.line}`; },
    land: () => { const w = S.d.towns.find(x => x.name === townSel), p = w?.periods[0]; return p ? `${w.name}: ${p.label.toLowerCase()} ${p.temp}°F${w.alerts.length ? `. ${w.alerts.map(x => x.name).join(', ')}` : ''}` : `${townSel}: forecast not loaded`; },
  };
  const PARTS = [['marine', 'Marine zone forecasts', marine], ['stations', 'Buoy and station data', stations], ['tides', 'Tides', tides], ['land', 'Land forecasts', land]];
  const refreshHints = () => document.querySelectorAll('[data-hint]').forEach(e => { e.textContent = hint[e.dataset.hint](); });
  function build(view) {
    const main = $('#main');
    if (view === 'mobile') {
      main.innerHTML = PARTS.map(([id, name]) => `<details class="menu" id="${id}"><summary>${name}<small data-hint="${id}"></small></summary><div class="body"></div></details>`).join('') + '<p><a class="btn" href="map.html">Open the wind map</a></p>';
      for (const [id, , fn] of PARTS) $('#' + id).addEventListener('toggle', e => { if (e.target.id === id && e.target.open) fn($('.body', e.target)); });
    } else {
      main.innerHTML = `<div class="card two"><section id="tides"><h2>Tides</h2><div class="body"></div></section><section><h2>Active marine warnings</h2><div id="warn"></div></section></div>`
        + [['marine', 'Marine zone forecasts'], ['stations', 'Buoy and station data'], ['land', 'Land forecasts']].map(([id, n]) => `<section class="card" id="${id}"><h2>${n}</h2><div class="body"></div></section>`).join('');
    }
    paint(view);
  }
  function paint(view) {
    refreshHints();
    if (view === 'mobile') { for (const [id, , fn] of PARTS) if ($('#' + id).open) fn($('#' + id + ' .body')); return; }
    for (const [id, , fn] of PARTS) fn($('#' + id + ' .body'));
    const warn = el => {
      const [home, far] = zonesBy(), busy = far.filter(z => z.alerts.length), chips = l => l.map(z => z.alerts.map(a => `<span class="alert ${sev(a)}">${esc(z.name)}<br><span style="font-weight:400">${esc(a)}</span></span>`).join('')).join('');
      el.innerHTML = (chips(home) || '<p>None near Juneau right now.</p>') + (busy.length ? moreBtn('warn', `More warnings (${busy.length} ${busy.length === 1 ? 'zone' : 'zones'})`) : '') + (more.warn ? chips(busy) : '');
      onMore(el, warn);
    };
    warn($('#warn'));
  }
  async function load() {
    const r = await fetch('data/latest.json?t=' + Math.floor(Date.now() / 60000)); if (!r.ok) throw new Error(r.status);
    S.d = await r.json();
    const u = $('#updated'), n = $('#notice'), age = Date.now() / 1000 - S.d.made;
    u.textContent = S.d.preview ? `Preview from ${full(S.d.made)}` : `Updated ${full(S.d.made)}`;
    if (n) { n.hidden = !(S.d.preview || age > 5400); n.textContent = S.d.preview ? 'Preview only. These numbers are a snapshot and do not update. Do not use them for a trip.' : `Data has not updated since ${full(S.d.made)}. Check the source links for current conditions.`; }
    return S.d;
  }
  const remember = v => { try { if (v) localStorage.setItem('view', v); return localStorage.getItem('view'); } catch { return v; } };
  Object.assign(S, {$, esc, clock, full, dayClock, link, color, arrow, card, r0, inHg, fresh, sev, near, now, windPlot, windCell, gustCell, zoneHtml, stationUrl, pointUrl, load, remember});
  const want = document.body.dataset.view;
  if (want) {
    const view = want === 'auto' ? (innerWidth < 821 ? 'mobile' : 'desktop') : want;
    document.body.dataset.layout = view; remember(want === 'auto' ? 'index' : view);
    const sw = $('.switch'); sw.textContent = view === 'mobile' ? 'Desktop version' : 'Mobile version'; sw.href = view === 'mobile' ? 'desktop.html' : 'mobile.html';
    load().then(() => build(view)).catch(() => { $('#updated').textContent = 'The data could not be loaded. Check your connection and reload.'; });
    let busy = false;
    const again = () => { if (document.hidden || busy || !S.d || document.activeElement?.tagName === 'SELECT') return; const was = S.d.made; busy = true; load().then(() => { if (S.d.made !== was) paint(view); else refreshHints(); }).catch(() => {}).finally(() => { busy = false; }); };
    setInterval(again, 300000); document.addEventListener('visibilitychange', again);
  }
}
