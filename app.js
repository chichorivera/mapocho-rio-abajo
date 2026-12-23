'use strict';
(() => {
const D = window.DATOS, $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const H = 36e5, esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const url = u => /^https?:\/\//i.test(u || '') ? esc(u) : '#';
const TZ = 'America/Santiago';
const fmt = (t, o) => new Intl.DateTimeFormat('es-CL', {timeZone: TZ, ...o}).format(t);
const num = (v, d) => v.toLocaleString('es-CL', {maximumFractionDigits: d ?? (v < 1 ? 2 : v < 10 ? 1 : 0)});
const quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
const movil = () => innerWidth <= 860;

/* ───────── Parámetros del modelo (se explican en el panel Método) ───────── */
const VEL = 4.2;              // km/h. 25 nov: rebalse 03:40 en la faena, agua amarilla 12:00 cerca del km 35
const VIGENCIA = 6 * H;       // cuánto vale una muestra antes de la primera o después de la última
const HUECO = 36 * H;         // no se interpola entre muestras más separadas que esto
const FRENTE = +new Date('2026-12-19T07:00:00-03:00'); // caída del pH en Los Almendros
const ESC = {mn: [.2, 1, 5, 20, 100, 250], cu: [.2, 1, 5, 20, 100, 640]};
const REF = {mn: '0,2 mg/L es el máximo para riego (NCh 1333)', cu: '0,2 mg/L es el máximo para riego (NCh 1333)'};
const COL = ['#4f9db8', '#d9b93c', '#ee9434', '#dd4a2a', '#ab1748', '#4d0b46'];
const TIPOS = {medido: ['var(--c-agua)', 'Medido'], autoridad: ['var(--c-verde)', 'Informado por la autoridad'], empresa: ['var(--c-ocre)', 'Informado por la empresa'], juicio: ['var(--c-juicio)', 'Afirmado en una causa en curso'], prensa: ['var(--c-gris)', 'Versiones enfrentadas']};

/* ───────── Eje del río con kilometraje ───────── */
const rad = Math.PI / 180;
const dist = (a, b) => 6371 * Math.hypot((b[1] - a[1]) * rad * Math.cos(a[0] * rad), (b[0] - a[0]) * rad);
const eje = D.rio.split('/').map(s => s.split(' ').map(Number));
{ let k = 0; const c = [0]; for (let i = 1; i < eje.length; i++) c.push(k += dist(eje[i - 1], eje[i]));
  // Se ajusta el kilometraje a la longitud real del trazado de OSM entre confluencias conocidas.
  const ind = ll => eje.reduce((m, p, i) => dist(p, ll) < dist(eje[m], ll) ? i : m, 0);
  const an = [[0, 0], [ind([-33.3390, -70.3649]), 20.84], [ind([-33.3678, -70.3941]), D.kmMapocho], [ind([-33.6899, -70.9920]), D.kmMaipo], [eje.length - 1, D.kmTotal]];
  eje.forEach((p, i) => { let j = 1; while (i > an[j][0]) j++; const [a, ka] = an[j - 1], [b, kb] = an[j]; p[2] = ka + (kb - ka) * (c[i] - c[a]) / (c[b] - c[a]); }); }
const enKm = km => { let lo = 0, hi = eje.length - 1; while (hi - lo > 1) { const m = lo + hi >> 1; eje[m][2] <= km ? lo = m : hi = m; } const a = eje[lo], b = eje[hi], u = Math.min(1, Math.max(0, (km - a[2]) / (b[2] - a[2]))); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
const kmDe = ll => { let m = 1e9, r = 0; for (let i = 1; i < eje.length; i++) { const a = eje[i - 1], b = eje[i], cx = Math.cos(ll[0] * rad), dx = (b[1] - a[1]) * cx, dy = b[0] - a[0], px = (ll[1] - a[1]) * cx, py = ll[0] - a[0]; const u = Math.min(1, Math.max(0, (px * dx + py * dy) / (dx * dx + dy * dy || 1))), d = Math.hypot(px - u * dx, py - u * dy); if (d < m) { m = d; r = a[2] + (b[2] - a[2]) * u; } } return [r, m * 111]; };

/* ───────── Mediciones ───────── */
const diaISO = (d, h) => +new Date(`2026-12-${String(d).padStart(2, '0')}T${h}:00-03:00`);
const est = {};
function cargarPuntos() {
  for (const [id, p] of Object.entries(D.puntos)) {
    est[id] = {id, ...p, km: p.km ?? (p.control ? null : kmDe(p.ll)[0]), ll: p.ll || enKm(p.km),
      mn: p.s.map(x => [diaISO(x[0], x[1]), x[2]]), cu: p.s.map(x => [diaISO(x[0], x[1]), x[3]])};
  }
}
cargarPuntos();
D.sueltos.forEach(s => { s.ll ??= enKm(s.km); s.km ??= kmDe(s.ll)[0]; s.ts = +new Date(s.f); });
const linea = () => ['SF-VTO', 'SF-PMS', 'SF-AYL', 'RM-LA'].map(i => est[i]);
/* Dilución aguas abajo: única campaña con datos en la ciudad, 4 de diciembre, contra manganeso total en Los Almendros (35,13). */
const DIL = [[est['RM-LA'].km, 1], [37, 18.772 / 35.13], [D.sueltos[1].km, 14.446 / 35.13], [D.kmMaipo, 14.446 / 35.13]];
const KM_MEDIDO = D.sueltos[1].km;

function muestra(e, m, t) {
  const s = e[m]; if (!s.length) return null;
  if (t < s[0][0]) return s[0][0] - t <= VIGENCIA ? s[0][1] : null;
  const f = s[s.length - 1]; if (t >= f[0]) return t - f[0] <= VIGENCIA ? f[1] : null;
  let i = 1; while (s[i][0] <= t) i++;
  const [a, va] = s[i - 1], [b, vb] = s[i];
  if (b - a > HUECO) return t - a <= VIGENCIA ? va : b - t <= VIGENCIA ? vb : null;
  const fr = FRENTE - (est['RM-LA'].km - e.km) / VEL * H;
  if (e.km != null && a < fr && b > fr) return t < fr ? va : vb;
  return Math.exp(Math.log(va) + (Math.log(vb) - Math.log(va)) * (t - a) / (b - a));
}
/* Devuelve {v, tipo}: tipo 1 = entre puntos medidos, 2 = estimado aguas abajo. null = sin dato vigente. */
function valor(km, t, m) {
  const S = linea(), u = S[S.length - 1];
  if (km < S[0].km || km > D.kmMaipo) return null;
  if (km > u.km) {
    if (m !== 'mn') return null;
    const v = muestra(u, m, t - (km - u.km) / VEL * H); if (v == null) return null;
    let i = 1; while (i < DIL.length - 1 && DIL[i][0] < km) i++;
    const [a, x] = DIL[i - 1], [b, y] = DIL[i];
    return {v: v * (x + (y - x) * Math.min(1, (km - a) / (b - a))), tipo: 2};
  }
  let i = 1; while (S[i].km < km) i++;
  const A = S[i - 1], B = S[i], w = (km - A.km) / (B.km - A.km);
  const va = muestra(A, m, t - (km - A.km) / VEL * H), vb = muestra(B, m, t + (B.km - km) / VEL * H);
  if (va == null && vb == null) return null;
  if (va == null || vb == null) return {v: va ?? vb, tipo: 1};
  return {v: Math.exp(Math.log(va) * (1 - w) + Math.log(vb) * w), tipo: 1};
}
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const RGB = COL.map(hex);
function color(v, m) {
  const c = ESC[m]; if (v <= c[0]) return COL[0]; if (v >= c[5]) return COL[5];
  let i = 1; while (v > c[i]) i++;
  const u = Math.log(v / c[i - 1]) / Math.log(c[i] / c[i - 1]);
  return `rgb(${RGB[i].map((x, k) => Math.round(RGB[i - 1][k] + (x - RGB[i - 1][k]) * u)).join(',')})`;
}

/* ───────── Estado ───────── */
const T0 = +new Date('2026-11-25T00:00:00-03:00'); let T1 = +new Date('2026-12-23T12:00:00-03:00');
const S = {t: +new Date('2026-12-20T08:00:00-03:00'), m: 'mn', h: 0, esc: 'sin', play: false, ambito: 'nac', cultivo: 'todos', especie: '', capas: {rio: 1, flujo: 1, puntos: 1, canales: 0, comunas: 0, huertos: 0, bocatomas: 0, vacio: 1, fauna: 0, geologia: 0, satelite: 0}};
const guardar = (k, v) => { try { localStorage.setItem('mm-' + k, v); } catch {} }, leer = k => { try { return localStorage.getItem('mm-' + k); } catch { return null; } };

/* ───────── Mapa ───────── */
const map = L.map('mapa', {zoomControl: false, preferCanvas: true, minZoom: 8, maxZoom: 18, zoomSnap: .25});
map.attributionControl.setPrefix(false).setPosition('bottomleft');
const ref = {referrerPolicy: 'strict-origin-when-cross-origin'};
const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {...ref, maxZoom: 19, className: 'base', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}).addTo(map);
const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {...ref, maxZoom: 18, attribution: 'Imagen: Esri, Maxar, Earthstar Geographics'});
[['zonas', 350], ['lineas', 390], ['rio', 420], ['flujo', 430], ['pts', 450]].forEach(([n, z]) => { map.createPane(n).style.zIndex = z; });
map.getPane('rio').style.pointerEvents = map.getPane('flujo').style.pointerEvents = 'none';
const cuenca = L.latLngBounds([[-33.72, -71.08], [-33.19, -70.28]]);
function encuadre(b = cuenca) {
  const p = movil() ? [[14, 160], [60, alto() + 80]] : [[110, 20], [S_prensa() ? 372 : 20, alto() + 24]];
  map.fitBounds(b, {paddingTopLeft: p[0], paddingBottomRight: p[1], animate: false});
}
const alto = () => $('#pie').offsetHeight, S_prensa = () => !$('#prensa').hidden;

/* Trazo del río: lienzo propio para poder pintar el degradado tramo por tramo. */
const PASO = .3, tramos = [];
for (let k = 0; k < D.kmTotal; k += PASO) tramos.push(k);
const Lienzo = L.Layer.extend({
  initialize(pane, dibujo) { this.p = pane; this.d = dibujo; },
  onAdd(m) { this.c = L.DomUtil.create('canvas', '', m.getPane(this.p)); m.on('moveend zoomend resize viewreset', this.pos, this); m.on('zoomstart', this.off, this); this.pos(); },
  onRemove(m) { this.c.remove(); m.off('moveend zoomend resize viewreset', this.pos, this); m.off('zoomstart', this.off, this); },
  off() { this.c.style.visibility = 'hidden'; },
  pos() { const s = map.getSize(), r = Math.min(2, devicePixelRatio || 1), m = 200; this.m = m; this.o = map.containerPointToLayerPoint([-m, -m]); L.DomUtil.setPosition(this.c, this.o);
    this.c.width = (s.x + 2 * m) * r; this.c.height = (s.y + 2 * m) * r; this.c.style.width = s.x + 2 * m + 'px'; this.c.style.height = s.y + 2 * m + 'px'; this.c.style.visibility = '';
    this.x = this.c.getContext('2d'); this.x.setTransform(r, 0, 0, r, 0, 0);
    this.pts = tramos.map(k => map.latLngToLayerPoint(enKm(k)).subtract(this.o)); this.w = s.x + 2 * m; this.h = s.y + 2 * m;
    this.eje = eje.map(p => { const q = map.latLngToLayerPoint(p).subtract(this.o); q.km = p[2]; return q; }); this.draw(); },
  draw() { if (this.x) { this.x.clearRect(0, 0, this.w, this.h); this.d(this.x, this); } }
});
const grosor = () => Math.max(5, Math.min(15, 5 + (map.getZoom() - 9.500) * 2));
function pintarRio(x, l) {
  if (!S.capas.rio) return; const g = grosor(); x.lineCap = 'round'; x.lineJoin = 'round';
  const oscuro = document.body.classList.contains('oscuro');
  const via = (desde, hasta) => { x.beginPath(); let a = false; for (const p of l.eje) if (p.km >= desde && p.km <= hasta) { a ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y); a = true; } x.stroke(); };
  x.strokeStyle = oscuro ? '#121011' : '#fff'; x.lineWidth = g + 4; via(0, 999);
  if (S.h) return pintarFuturo(x, l, g, via);
  x.strokeStyle = oscuro ? '#8a7d7b' : '#a39a98'; x.lineWidth = g * .55; via(0, 999);
  const v = l.pts.map((p, i) => valor(tramos[i], S.t, S.m)); l.val = v;
  for (const pas of [0, 1]) for (let i = 1; i < v.length; i++) {
    const e = v[i]; if (!e) continue; const a = l.pts[i - 1], b = l.pts[i];
    if (Math.max(a.x, b.x) < 0 || Math.min(a.x, b.x) > l.w || Math.max(a.y, b.y) < 0 || Math.min(a.y, b.y) > l.h) continue;
    x.strokeStyle = color(e.v, S.m);
    if (pas === 0) { if (e.tipo === 1) { x.globalAlpha = .2; x.lineWidth = g * 2.6; } else continue; }
    else { x.globalAlpha = 1; x.lineWidth = e.tipo === 1 ? g : g * .62; if (e.tipo === 2 && tramos[i] > KM_MEDIDO && Math.floor(tramos[i] / 1.2) % 2) continue; }
    x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke();
  }
  x.globalAlpha = 1;
}
const capaRio = new Lienzo('rio', pintarRio).addTo(map);
let fase = 0;
const capaFlujo = new Lienzo('flujo', (x, l) => {
  if (!S.capas.flujo || !S.capas.rio) return; const g = grosor(), sep = Math.max(1.200, 30 / Math.max(.5, l.pxkm || (l.pxkm = 1)));
  x.lineCap = 'round'; x.lineWidth = Math.max(1.600, g * .24); x.strokeStyle = '#ffffffd9'; x.beginPath();
  for (let k = fase % sep; k < D.kmTotal - .4; k += sep) { const i = Math.floor(k / PASO), a = l.pts[i], b = l.pts[Math.min(l.pts.length - 1, i + 1)]; if (!a || a.x < 0 || a.x > l.w || a.y < 0 || a.y > l.h) continue; const u = k / PASO - i, x0 = a.x + (b.x - a.x) * u, y0 = a.y + (b.y - a.y) * u, d = Math.hypot(b.x - a.x, b.y - a.y) || 1, L_ = 6; x.moveTo(x0, y0); x.lineTo(x0 + (b.x - a.x) / d * L_, y0 + (b.y - a.y) / d * L_); }
  x.stroke();
}).addTo(map);
const escalaFlujo = () => { const a = map.latLngToLayerPoint([-33.4, -70.6]), b = map.latLngToLayerPoint([-33.4, -70.6 + 1 / 92.9]); capaFlujo.pxkm = Math.abs(b.x - a.x); };
map.on('zoomend moveend', escalaFlujo);

/* Puntos */
const gPuntos = L.layerGroup().addTo(map), gVacio = L.layerGroup().addTo(map);
const renderPts = L.canvas({pane: 'pts', padding: .3}), renderZ = L.canvas({pane: 'zonas', padding: .3}), renderL = L.canvas({pane: 'lineas', padding: .3});
function ultima(e, m, t) { let r = null; for (const x of e[m]) if (x[0] <= t) r = x; return r; }
function mini(e, m) {
  const s = e[m], W = 230, A = 54, l0 = Math.log(.3), l1 = Math.log(700), X = t => (t - T0) / (T1 - T0) * W, Y = v => A - (Math.log(Math.max(.3, v)) - l0) / (l1 - l0) * A;
  return `<svg viewBox="0 0 ${W} ${A}" style="width:230px;height:54px"><line x1="0" x2="${W}" y1="${A}" y2="${A}" stroke="var(--linea)"/>${s.map(p => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="3" stroke="none" fill="${color(p[1], m)}"/>`).join('')}<line x1="${X(S.t)}" x2="${X(S.t)}" y1="0" y2="${A}" stroke="var(--tinta)" stroke-width="1"/></svg>`;
}
function puntos() {
  gPuntos.clearLayers(); gVacio.clearLayers(); if (S.capas.puntos && !S.h) {
    for (const e of Object.values(est)) {
      const u = ultima(e, S.m, S.t), vig = u && S.t - u[0] < 26 * H;
      L.circleMarker(e.ll, {renderer: renderPts, radius: vig ? 8 + Math.min(9, Math.max(0, Math.log10(u[1] * 5)) * 3) : 7, color: '#fff', weight: 2.500, fillColor: vig ? color(u[1], S.m) : '#8c8280', fillOpacity: vig ? 1 : .55})
        .bindTooltip(`${esc(e.corto)}${vig ? `: ${num(u[1])} mg/L` : ': sin medición en 24 h'}`, {direction: 'top', offset: [0, -8]})
        .bindPopup(() => `<strong>${esc(e.n)}</strong>${u ? `<b class="v">${num(u[1])} mg/L</b>${S.m === 'mn' ? 'manganeso disuelto' : 'cobre total'}, ${fmt(u[0], {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'})}` : '<p>Sin medición hasta esta fecha.</p>'}${mini(e, S.m)}<p class="nota">Laboratorio contratado por la empresa, reportado a la SMA.${e.aprox ? ' Ubicación aproximada: no se encontraron coordenadas publicadas.' : e.control ? ' Se dibuja al lado de su lugar real, la junta con el San Francisco, para que no tape el otro punto.' : ''}</p><a href="https://snifa.sma.gob.cl/MedidaProvisional/Ficha/536" target="_blank" rel="noopener">Ver expediente</a>`).addTo(gPuntos);
    }
    if (S.m === 'mn') for (const s of D.sueltos) if (S.t >= s.ts && S.t - s.ts < 26 * H)
      L.circleMarker(s.ll, {renderer: renderPts, radius: 11, color: '#1a1a1a', weight: 2, dashArray: '3 3', fillColor: color(s.mn, 'mn'), fillOpacity: 1}).bindTooltip(`${esc(s.n)}: ${num(s.mn, 1)} mg/L`, {direction: 'top'})
        .bindPopup(`<strong>${esc(s.n)}</strong><b class="v">${num(s.mn, 1)} mg/L</b><p>${esc(s.q)}</p><p class="nota">Muestra aislada, ubicación aproximada.</p><a href="${url(s.u)}" target="_blank" rel="noopener">Ver fuente</a>`).addTo(gPuntos);
  }
  if (S.capas.puntos) L.circleMarker(enKm(2.500), {renderer: renderPts, radius: 9, color: '#1a1a1a', weight: 3, fillColor: '#fff', fillOpacity: 1}).bindTooltip('Zona de descarga, Los Bronces', {permanent: true, direction: 'left', className: 'rotulo', offset: [-10, -4]}).bindPopup('<strong>Zona de descarga de Los Bronces</strong><p>Ubicación aproximada: ni la empresa ni la SMA han publicado las coordenadas de los puntos de vertido.</p>').addTo(gPuntos);
  if (S.capas.vacio && !S.h) L.marker(enKm(95), {interactive: false, opacity: 0}).bindTooltip(movil() ? 'Sin mediciones públicas' : 'Sin mediciones públicas desde Quinta Normal', {permanent: true, direction: 'right', className: 'rotulo'}).addTo(gVacio);
}

/* ───────── Capas oficiales, cargadas a pedido ───────── */
const CIREN = 'https://esri.ciren.cl/server/rest/services/IDEMINAGRI/', ENV = '-71.35,-33.80,-70.45,-33.33';
const q = (p, o) => fetch(p + '/query?' + new URLSearchParams({where: '1=1', outSR: 4326, f: 'geojson', ...o})).then(r => { if (!r.ok) throw Error(r.status); return r.json(); }).then(j => { if (j.error || !j.features) throw Error('respuesta'); return j; });
const env = {geometry: ENV, geometryType: 'esriGeometryEnvelope', inSR: 4326};
const local = n => fetch(`data/${n}.geojson`).then(r => r.ok ? r.json() : Promise.reject());
const FUENTE = {
  canales: () => q(CIREN + 'INFRAESTRUCTURA_RIEGO_DESCARGA/MapServer/2', {where: "LOWER(fuentehid) LIKE '%mapocho%'", outFields: 'nomcan,jv,oua', geometryPrecision: 5, maxAllowableOffset: .0003}),
  comunas: () => q(CIREN + 'CENSO_AGROPECUARIO/MapServer/23', {where: "nom_reg LIKE '%Metropolitana%'", outFields: 'nom_com', geometryPrecision: 4, maxAllowableOffset: .0015}),
  bocatomas: () => q(CIREN + 'INFRAESTRUCTURA_DE_RIEGO_CIREN/MapServer/12', {...env, outFields: 'nomcan', geometryPrecision: 5}),
  huertos: async () => { const f = []; for (let o = 0; o < 16000; o += 2000) { const j = await q(CIREN + 'CATASTRO_FRUTICOLA/MapServer/60', {...env, outFields: 'objectid,especie_01,desccomu', orderByFields: 'objectid', resultOffset: o, resultRecordCount: 2000, geometryPrecision: 4, maxAllowableOffset: .0003}); f.push(...j.features); if (j.features.length < 2000) break; } return {type: 'FeatureCollection', features: f}; },
  geologia: () => q('https://services.arcgis.com/vQbRu5CNjGqIxk8R/arcgis/rest/services/geologia_chile_f/FeatureServer/0', {geometry: '-71.7,-33.95,-70.1,-33.05', geometryType: 'esriGeometryEnvelope', inSR: 4326, outFields: 'RESUMEN,NOMBRE_DE_,EDAD,CD_GEOL', geometryPrecision: 4, maxAllowableOffset: .003}),
  fauna: async () => { const f = new Map();
    await Promise.all(Array.from({length: 14}, (_, i) => { const a = i * 9, P = []; for (let k = a; k <= a + 9; k += .5) P.push(enKm(k)); const la = P.map(p => p[0]), lo = P.map(p => p[1]), e = .006, s = Math.min(...la) - e, n = Math.max(...la) + e, w = Math.min(...lo) - e, o = Math.max(...lo) + e;
      return fetch('https://api.gbif.org/v1/occurrence/search?' + new URLSearchParams({geometry: `POLYGON((${w} ${s},${o} ${s},${o} ${n},${w} ${n},${w} ${s}))`, year: '2000,2026', phylumKey: 44, limit: 300})).then(r => r.json()).then(j => j.results.forEach(x => { if (!x.species || kmDe([x.decimalLatitude, x.decimalLongitude])[1] > .5) return; const k = x.species + Math.round(x.decimalLatitude * 60) + Math.round(x.decimalLongitude * 60); if (!f.has(k)) f.set(k, {type: 'Feature', geometry: {type: 'Point', coordinates: [x.decimalLongitude, x.decimalLatitude]}, properties: {sp: x.species, cl: x.class, cat: x.iucnRedListCategory, key: x.key}}); })); }));
    return {type: 'FeatureCollection', features: [...f.values()]}; }
};
const cache = {}, capaL = {}, fallas = {};
const pedir = n => cache[n] ??= local(n).catch(FUENTE[n]).catch(e => { delete cache[n]; throw e; });
const CULT = {todos: 'Todos los cultivos', hort: 'Hortalizas', fru: 'Frutales', cer: 'Cereales', leg: 'Legumbres y papas', forr: 'Forrajeras', vin: 'Viñas'};
const ha = n => { const c = D.comunas[n]; if (!c) return null; return S.cultivo === 'todos' ? ['hort', 'fru', 'cer', 'leg', 'forr', 'vin'].reduce((a, k) => a + c[k], 0) : c[S.cultivo]; };
let reja = null;
function cerca(can) { // cuadrícula de ~250 m con las celdas a menos de ~500 m de un canal
  const c = new Set(), G = .00225; for (const f of can.features) for (const l of f.geometry.type === 'LineString' ? [f.geometry.coordinates] : f.geometry.coordinates) for (let i = 1; i < l.length; i++) { const [a, b] = [l[i - 1], l[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / G)); for (let j = 0; j <= n; j++) { const x = Math.round((a[0] + (b[0] - a[0]) * j / n) / G), y = Math.round((a[1] + (b[1] - a[1]) * j / n) / G); for (let u = -2; u <= 2; u++) for (let v = -2; v <= 2; v++) c.add((x + u) + ',' + (y + v)); } } return p => c.has(Math.round(p[0] / G) + ',' + Math.round(p[1] / G)); }
const DIBUJO = {
  canales: j => L.geoJSON(j, {pane: 'lineas', renderer: renderL, style: {color: '#1f6f63', weight: 2.200, opacity: .9}, onEachFeature: (f, l) => l.bindPopup(`<strong>Canal ${esc(f.properties.nomcan || 'sin nombre')}</strong><p>Fuente: río Mapocho</p><p>${esc(f.properties.jv || '')}</p><p class="nota">Catastro de la Comisión Nacional de Riego. El 19 de diciembre se ordenó cerrar las bocatomas.</p>`)}),
  comunas: j => { const mx = Math.max(...Object.keys(D.comunas).map(ha)) || 1; return L.geoJSON(j, {pane: 'zonas', renderer: renderZ, filter: f => !!D.comunas[f.properties.nom_com], style: f => ({color: '#4a6b2c', weight: 1.200, fillColor: '#5d8a33', fillOpacity: .1 + .6 * Math.sqrt(ha(f.properties.nom_com) / mx)}), onEachFeature: (f, l) => { const n = f.properties.nom_com, c = D.comunas[n]; l.bindTooltip(`${n}: ${num(ha(n), 0)} ha de ${CULT[S.cultivo].toLowerCase()}`, {sticky: true}).bindPopup(`<strong>${esc(n)}</strong><table><tbody>${Object.keys(CULT).slice(1).map(k => `<tr><td>${CULT[k]}</td><td>${num(c[k], 0)} ha</td></tr>`).join('')}</tbody></table><p>${num(c.canal, 0)} km de canales del Mapocho</p><p>Más plantado: ${esc(c.d)}</p><p class="nota">Es toda la superficie de la comuna, no solo la regada con el Mapocho. Censo 2021.</p>`); }}); },
  bocatomas: j => L.geoJSON(j, {pane: 'pts', pointToLayer: (f, p) => L.circleMarker(p, {renderer: renderPts, radius: 4.500, color: '#fff', weight: 1.300, fillColor: '#1f6f63', fillOpacity: 1}), onEachFeature: (f, l) => l.bindPopup(`<strong>Bocatoma ${esc(f.properties.nomcan || 'sin nombre')}</strong><p class="nota">Catastro CIREN 2025. Incluye tomas de todos los cauces de la zona. La DGA no publicó la lista de las 19 cerradas.</p>`)}),
  huertos: async j => { reja ??= cerca(await pedir('canales')); const cen = f => { const c = (f.geometry.type === 'Polygon' ? f.geometry.coordinates : f.geometry.coordinates[0])[0]; return c[0]; };
    return L.geoJSON(j, {pane: 'zonas', renderer: renderZ, filter: f => f.geometry && (!S.especie || f.properties.especie_01 === S.especie), style: f => { const c = f.properties._c ??= reja(cen(f)); return {color: c ? '#7a3b8c' : '#6d8a5a', weight: .8, fillColor: c ? '#9a55ad' : '#8fae78', fillOpacity: c ? .7 : .38}; }, onEachFeature: (f, l) => l.bindPopup(`<strong>${esc((f.properties.especie_01 || 'Frutal').toLowerCase())}</strong><p>${esc(f.properties.desccomu || '')}</p><p>${f.properties._c ? 'A unos 500 m o menos de un canal con agua del Mapocho.' : 'Lejos de los canales registrados del Mapocho.'}</p><p class="nota">La cercanía no prueba que se haya regado con esa agua. Catastro Frutícola CIREN 2025.</p>`)}); },
  geologia: j => { const C = {}, P = ['#c9b27c', '#a7685a', '#7d8a5b', '#6f7f9c', '#9a7fa3', '#b98f5e', '#5f8f8a']; return L.geoJSON(j, {pane: 'zonas', renderer: renderZ, style: f => ({color: '#5a5348', weight: .5, fillColor: P[(C[f.properties.RESUMEN] ??= Object.keys(C).length) % 7], fillOpacity: .42}), onEachFeature: (f, l) => l.bindPopup(`<strong>${esc(f.properties.NOMBRE_DE_)}</strong><p>${esc(f.properties.RESUMEN || '')}</p><p>${esc(f.properties.EDAD || '')}</p><p class="nota">Mapa Geológico de Chile 1:1.000.000, Sernageomin.</p>`)}); },
  fauna: j => { const C = {CR: '#8a1c4a', EN: '#b3372b', VU: '#d98324', NT: '#c2a72e'}, N = {CR: 'En peligro crítico', EN: 'En peligro', VU: 'Vulnerable', NT: 'Casi amenazada', LC: 'Preocupación menor'}; return L.geoJSON(j, {pointToLayer: (f, p) => L.circleMarker(p, {renderer: renderPts, radius: C[f.properties.cat] ? 6.500 : 4, color: '#fff', weight: 1.200, fillColor: C[f.properties.cat] || '#3f7a4d', fillOpacity: .95}), onEachFeature: (f, l) => l.bindPopup(`<strong><i>${esc(f.properties.sp)}</i></strong><p>${esc(N[f.properties.cat] || 'Sin categoría en el registro')} (UICN)</p><p class="nota">Registro cerca del río desde 2000. Indica que estuvo ahí, no que sufriera daño.</p><a href="https://www.gbif.org/occurrence/${+f.properties.key}" target="_blank" rel="noopener">Ver en GBIF</a>`)}); }
};
async function remota(n) {
  if (capaL[n]) { capaL[n].remove(); capaL[n] = null; }
  if (!S.capas[n]) return;
  fallas[n] = 'Cargando…'; notaCapa(n);
  try { const j = await pedir(n), l = await DIBUJO[n](j); if (!S.capas[n]) return; capaL[n]?.remove(); capaL[n] = l.addTo(map); fallas[n] = ''; if (n === 'huertos') especies(j); }
  catch { fallas[n] = 'La fuente no respondió. Apágala y enciéndela para reintentar.'; }
  notaCapa(n);
}
const notaCapa = n => { const e = $(`[data-nota="${n}"]`); if (e) { e.textContent = fallas[n] || ''; e.hidden = !fallas[n]; } };
let listaEsp = [];
function especies(j) { const c = {}; j.features.forEach(f => { const e = f.properties.especie_01; if (e) c[e] = (c[e] || 0) + 1; }); listaEsp = Object.entries(c).sort((a, b) => b[1] - a[1]); const s = $('#especie'); if (s) s.innerHTML = opEsp(); }
const opEsp = () => `<option value="">Todas las especies</option>` + listaEsp.map(([e, n]) => `<option value="${esc(e)}"${S.especie === e ? ' selected' : ''}>${esc(e.toLowerCase())} (${n})</option>`).join('');

/* ───────── Escenarios ───────── */
/* Índice ilustrativo de metales en el sedimento, hoy = 100. No es una concentración. */
const ESCEN = {
  rem: {n: 'Cesan y se remedia', f: a => Math.exp(-.184 * a), d: 'Usa como referencia cuatro cuencas de EE. UU. que volvieron a condiciones casi naturales entre 10 y 15 años después de empezar la limpieza.'},
  sin: {n: 'Cesan, sin limpiar', f: a => Math.exp(-.069 * a), d: 'Usa como referencia el río Guadiamar (España): el riesgo en sedimentos seguía siendo extremo a los 4 años y era moderado a los 20.'},
  rep: {n: 'Se repiten', f: a => Math.min(1.35, 1 + .07 * a), d: 'Supone nuevos vertimientos con los deshielos. El lecho recibe metales antes de recuperarse.'}
};
const RAMPA_F = ['#cfd8d6', '#c9b8d0', '#a884bd', '#7a4c9a', '#471d66'].map(hex);
const colF = i => { const v = Math.max(0, Math.min(3.999, i * 4)), k = Math.floor(v), u = v - k; return `rgb(${RAMPA_F[k].map((x, j) => Math.round(x + (RAMPA_F[k + 1][j] - x) * u)).join(',')})`; };
const huella0 = km => km < 2.500 ? 0 : km <= 26 ? 1 : km <= KM_MEDIDO ? 1 - .35 * (km - 26) / (KM_MEDIDO - 26) : km <= D.kmMaipo ? .65 - .25 * (km - KM_MEDIDO) / (D.kmMaipo - KM_MEDIDO) : .25;
function pintarFuturo(x, l, g, via) {
  x.strokeStyle = document.body.classList.contains('oscuro') ? '#8a7d7b' : '#c9c0be'; x.lineWidth = g * .7; via(0, 999);
  const f = ESCEN[S.esc].f(S.h);
  for (let i = 1; i < l.pts.length; i++) { const k = tramos[i], v = huella0(k) * f / 1.350; if (v <= 0) continue; if (k > KM_MEDIDO && Math.floor(k / 1.2) % 2) continue; if (k > D.kmMaipo) break; x.strokeStyle = colF(v); x.lineWidth = k > KM_MEDIDO ? g * .8 : g * 1.300; x.beginPath(); x.moveTo(l.pts[i - 1].x, l.pts[i - 1].y); x.lineTo(l.pts[i].x, l.pts[i].y); x.stroke(); }
  x.lineCap = 'round';
}
function futuro() {
  const e = $('#futuro'), hz = {.5: '6 meses', 1: '1 año', 2: '2 años', 5: '5 años', 10: '10 años'}[S.h], i = Math.round(ESCEN[S.esc].f(S.h) * 100);
  const agua = S.esc === 'rep' ? 'Agua: cada vertimiento la haría empeorar otra vez, como el 5, 11 y 19 de diciembre.' : 'Agua: puede mejorar rápido. En Los Almendros el manganeso bajó de 36 a 3 mg/L entre el 5 y el 10 de diciembre. Una crecida puede volver a soltar metales del fondo.';
  e.innerHTML = `<div><p class="grande">Escenario a ${hz}, no pronóstico</p><div class="segmento">${Object.entries(ESCEN).map(([k, v]) => `<button data-esc="${k}" aria-pressed="${k === S.esc}">${v.n}</button>`).join('')}</div></div><div><p>Metales en el fondo del río: <strong>${i} de 100</strong>, si hoy fuera 100. ${ESCEN[S.esc].d}</p><p>${agua}</p><p class="nota">Nadie ha publicado mediciones del sedimento del Mapocho. El color es un índice ilustrativo, no mg/L. La investigadora Paulina Bahamonde (IRIS) habla de años o décadas. <button data-ir="metodo" style="text-decoration:underline">Cómo se calcula</button></p></div>`;
}

/* ───────── Línea de tiempo ───────── */
const pct = t => (t - T0) / (T1 - T0) * 100;
const dga = () => D.dga.filas || (D.dga.filas = D.dga.ph.map((p, i) => [+new Date(D.dga.ini) + i * D.dga.paso * H, null, D.dga.ce[i], p, null]));
function cerca_(t) { let r = null; for (const f of dga()) { if (f[0] > t) break; if (f[3] != null) r = f; } return r && t - r[0] < 3 * H ? r : null; }
function pista() {
  const c = $('#cursor'); c.min = 0; c.max = Math.round((T1 - T0) / H); c.value = Math.round((S.t - T0) / H);
  const Y = p => (1 - (Math.min(8.500, Math.max(4, p)) - 4) / 4.500) * 38, W = 1000; let d = '', on = false, ant = 0;
  for (const f of dga()) { if (f[3] == null || f[0] < T0) { continue; } const cmd = on && f[0] - ant < 5 * H ? 'L' : 'M'; d += `${cmd}${(pct(f[0]) * 10).toFixed(1)} ${Y(f[3]).toFixed(1)}`; on = true; ant = f[0]; }
  const s = $('#traza'); s.setAttribute('viewBox', `0 0 ${W} 38`);
  s.innerHTML = `<line x1="0" x2="${W}" y1="${Y(6)}" y2="${Y(6)}" stroke="var(--linea)" stroke-width="1" vector-effect="non-scaling-stroke"/><path d="${d}" stroke="var(--rio)" stroke-width="2" vector-effect="non-scaling-stroke"/>`;
  $('#marcas').innerHTML = D.hitos.map((h, i) => `<button data-hito="${i}" class="${h.g ? 'g' : ''}" style="left:${pct(+new Date(h.f))}%;--c:${TIPOS[h.tipo][0]}" aria-label="${esc(h.t)}" title="${esc(h.t)}"></button>`).join('');
  let e = ''; const paso = movil() ? 7 : 2; for (let t = T0, i = 0; t <= T1; t += 24 * H, i++) if (i % paso === 0 && pct(t) < 97) e += `<span style="left:${Math.max(movil() ? 6 : 1.800, pct(t))}%">${fmt(t + 12 * H, {day: 'numeric', month: 'short'}).replace('.', '')}</span>`;
  $('#ejes').innerHTML = e;
}
function lectura() {
  $('#fecha').textContent = fmt(S.t, {weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false}).replace(/^./, c => c.toUpperCase());
  const v = muestra(est['RM-LA'], S.m, S.t), p = cerca_(S.t), a = [];
  a.push(v != null ? `Los Almendros: ${num(v)} mg/L de ${S.m === 'mn' ? 'manganeso' : 'cobre'}` : `Sin medición de ${S.m === 'mn' ? 'manganeso' : 'cobre'} vigente`);
  if (p) a.push(`pH ${num(p[3], 1)}${p[3] < 6 ? ', agua ácida' : ''}`);
  $('#resumen').textContent = a.join('. ');
  $('#cursor').setAttribute('aria-valuetext', $('#fecha').textContent + '. ' + $('#resumen').textContent);
}
let hPrev = null;
function refrescar(todo) {
  capaRio.draw(); if (S.h) return; lectura();
  const k = Math.floor(S.t / (6 * H)) + S.m; if (todo || k !== hPrev) { hPrev = k; puntos(); }
}
const poner = t => { S.t = Math.max(T0, Math.min(T1, t)); $('#cursor').value = (S.t - T0) / H; refrescar(); };
const ICO = {play: '<path d="M7 4v16l13-8z"/>', pausa: '<path d="M7 4h4v16H7zM14 4h4v16h-4z"/>'};
function jugar(on) { S.play = on; $('#play svg').innerHTML = on ? ICO.pausa : ICO.play; $('#play').setAttribute('aria-label', on ? 'Pausar' : 'Reproducir'); if (on && S.t >= T1 - H) poner(+new Date('2026-12-02T12:00:00-03:00')); }
let antes = performance.now(), acum = 0;
(function bucle(n) {
  const dt = Math.min(100, n - antes); antes = n;
  if (S.play && !S.h) { S.t += dt / 1000 * 7 * H; if (S.t >= T1) { S.t = T1; jugar(false); } acum += dt; if (acum > 45) { acum = 0; $('#cursor').value = (S.t - T0) / H; refrescar(); } }
  if (!quieto && !document.hidden && S.capas.flujo) { fase += dt / 1000 * 14 / Math.max(.6, capaFlujo.pxkm || 1); capaFlujo.draw(); }
  requestAnimationFrame(bucle);
})(antes);
function horizonte(h) {
  S.h = h; jugar(false); $$('#modos [data-h]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.h === h)); $('#tiempo').hidden = !!h; $('#futuro').hidden = !h;
  if ($('#plegar').getAttribute('aria-expanded') === 'false') plegar(true);
  if (h) futuro(); leyenda(); refrescar(true); puntos(); medir();
}
function plegar(ab) { $('#plegar').setAttribute('aria-expanded', ab); $('#plegar').setAttribute('aria-label', ab ? 'Plegar línea de tiempo' : 'Abrir línea de tiempo'); $('#tiempo').hidden = !ab || !!S.h; $('#futuro').hidden = !ab || !S.h; medir(); }
const medir = () => document.documentElement.style.setProperty('--pie', alto() + 'px');

function leyenda() {
  const l = $('#leyenda'); if (S.h) { l.innerHTML = `<strong>Metales en el fondo, índice ilustrativo</strong><div class="rampa" style="background:linear-gradient(90deg,${[0, .25, .5, .75, 1].map(colF)})"></div><div class="cortes"><span style="left:0">Menos</span><span style="left:100%">Más</span></div>`; return; }
  const c = ESC[S.m]; l.innerHTML = `<strong>${S.m === 'mn' ? 'Manganeso' : 'Cobre'} en el agua, mg/L</strong><div class="rampa" style="background:linear-gradient(90deg,${COL})" title="${REF[S.m]}"></div><div class="cortes">${c.map((v, i) => `<span style="left:${i * 20}%">${num(v)}</span>`).join('')}</div><div class="extra"><span><i></i>Sin dato</span>${S.m === 'mn' ? '<span class="est"><i></i>Estimado</span>' : ''}</div>`;
}

/* ───────── Compartir (íconos: Simple Icons, CC0) ───────── */
// ?v obliga a las redes a leer de nuevo la miniatura: súbelo si cambia la imagen.
const ENLACE = $('link[rel=canonical]').href + '?v=2', FRASE = 'Río Abajo: mapa y mediciones de las descargas de Los Bronces al río Mapocho';
const cod = encodeURIComponent, REDES = [
  ['WhatsApp', `https://wa.me/?text=${cod(FRASE + ' ' + ENLACE)}`, 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z'],
  ['Telegram', `https://t.me/share/url?url=${cod(ENLACE)}&text=${cod(FRASE)}`, 'M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z'],
  ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${cod(ENLACE)}`, 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z'],
  ['X', `https://x.com/intent/post?text=${cod(FRASE)}&url=${cod(ENLACE)}`, 'M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z'],
  ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${cod(ENLACE)}`, 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667h-3.554V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z']
];
const CORREO = `mailto:?subject=${cod('Río Abajo | Monitor Mapocho')}&body=${cod(FRASE + '\n' + ENLACE)}`;
function compartir() {
  return `<p>Comparte el mapa con quien le pueda servir.</p><div class="redes">${REDES.map(([n, u, i]) => `<a href="${esc(u)}" target="_blank" rel="noopener"><svg class="marca" viewBox="0 0 24 24" aria-hidden="true"><path d="${i}"/></svg>${n}</a>`).join('')}
<a href="${esc(CORREO)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 6l9 7 9-7"/></svg>Correo</a>
<button data-copiar class="ancho"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 9h11v11H9zM5 15H4V4h11v1"/></svg><span role="status">Copiar enlace</span></button>
${navigator.share ? '<button data-nativo class="ancho"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12v.1M12 12v.1M19 12v.1"/></svg>Más opciones</button>' : ''}</div>
<p class="nota despues">Para Instagram o TikTok, copia el enlace y pégalo en tu historia o perfil.</p>`;
}
async function copiar(b) {
  const s = b.querySelector('span'); clearTimeout(copiar.t);
  try { await navigator.clipboard.writeText(ENLACE); s.textContent = 'Enlace copiado'; copiar.t = setTimeout(() => s.textContent = 'Copiar enlace', 3000); }
  catch { s.textContent = ENLACE; getSelection().selectAllChildren(s); } // sin permiso: deja el enlace seleccionado
}

/* ───────── Paneles ───────── */
const CAPAS = [
  ['El agua', [['rio', 'Contaminación del río', 'Degradado según las mediciones de cada día'], ['flujo', 'Movimiento del agua', 'Muestra la dirección, no la velocidad real'], ['puntos', 'Puntos de medición', 'Ocho lugares con datos públicos y la zona de descarga'], ['vacio', 'Tramo sin mediciones', 'Desde Quinta Normal al Maipo']]],
  ['Riego y siembras', [['canales', 'Canales con agua del Mapocho', '87 canales. Comisión Nacional de Riego'], ['comunas', 'Siembras por comuna', 'Seis tipos de cultivo. Censo 2021'], ['huertos', 'Huertos frutales', 'Morado: a 500 m o menos de un canal del Mapocho. CIREN 2025'], ['bocatomas', 'Bocatomas', 'Todas las de la zona. CIREN 2025']]],
  ['Entorno', [['fauna', 'Fauna registrada junto al río', 'Vertebrados desde 2000. GBIF'], ['geologia', 'Geología', 'Sernageomin, 1:1.000.000'], ['satelite', 'Imagen satelital', 'No es una imagen del día del derrame. Esri']]]];
const PAN = {
  compartir: ['Compartir', compartir],
  capas: ['Capas', () => CAPAS.map(([g, c]) => `<h3>${g}</h3>` + c.map(([k, n, d]) => `<label class="capa"><input type="checkbox" data-capa="${k}"${S.capas[k] ? ' checked' : ''}><b>${n}</b><small>${d}</small><small class="falla" data-nota="${k}"${fallas[k] ? '' : ' hidden'}>${fallas[k] || ''}</small></label>${k === 'comunas' && S.capas.comunas ? `<div class="opcion"><select id="cultivo" aria-label="Tipo de cultivo">${Object.entries(CULT).map(([a, b]) => `<option value="${a}"${S.cultivo === a ? ' selected' : ''}>${b}</option>`).join('')}</select><table><thead><tr><th>Comuna</th><th>ha</th><th>km de canal</th></tr></thead><tbody>${Object.keys(D.comunas).sort((a, b) => ha(b) - ha(a)).map(c => `<tr><td>${c}</td><td>${num(ha(c), 0)}</td><td>${num(D.comunas[c].canal, 0)}</td></tr>`).join('')}</tbody></table><span class="nota">Hectáreas de toda la comuna. No todas se riegan con el Mapocho ni están dañadas.</span></div>` : ''}${k === 'huertos' && S.capas.huertos ? `<div class="opcion"><select id="especie" aria-label="Especie">${opEsp()}</select></div>` : ''}`).join('')).join('') + `<h3>Apariencia</h3><div class="segmento">${[['auto', 'Automática'], ['claro', 'Clara'], ['oscuro', 'Oscura']].map(([k, n]) => `<button data-tema="${k}" aria-pressed="${(leer('tema') || 'oscuro') === k}">${n}</button>`).join('')}</div>`],
  estacion: ['Estación Los Almendros', () => { const u = D.dga.ult, g = (i, n, a, b, r) => { const f = dga().filter(x => x[i] != null && x[0] >= T0 + 6 * 24 * H), W = 316, A = 74, X = t => (t - f[0][0]) / (f[f.length - 1][0] - f[0][0]) * W, Y = v => A - (Math.min(b, Math.max(a, v)) - a) / (b - a) * A; let d = '', p = 0; f.forEach(x => { d += (x[0] - p < 5 * H ? 'L' : 'M') + X(x[0]).toFixed(1) + ' ' + Y(x[i]).toFixed(1); p = x[0]; }); return `<h3>${n}</h3><svg class="graf" viewBox="0 0 ${W} 92" role="img" aria-label="${n} desde el 2 de diciembre"><line x1="0" x2="${W}" y1="${Y(r[0])}" y2="${Y(r[0])}" stroke="var(--marca)" stroke-dasharray="3 3" stroke-width="1"/><path d="${d}" stroke="var(--rio)" stroke-width="1.6"/><text x="${W}" y="${Y(r[0]) - 4}" text-anchor="end">${r[1]}</text><text x="0" y="90">${fmt(f[0][0], {day: 'numeric', month: 'short'})}</text><text x="${W}" y="90" text-anchor="end">${fmt(f[f.length - 1][0], {day: 'numeric', month: 'short'})}</text></svg>`; };
    return `<p class="nota">Última lectura disponible: ${fmt(+new Date(u.f), {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false})}</p><div class="cifras"><div><b>${num(u.ph, 1)}</b><span>pH</span></div><div><b>${num(u.ce, 0)}</b><span>conductividad, µS/cm</span></div>${u.q != null ? `<div><b>${num(u.q, 1)}</b><span>caudal, m³/s</span></div>` : ''}${u.tu != null ? `<div><b>${num(u.tu, 0)}</b><span>turbiedad, NTU</span></div>` : ''}</div><p>Una caída de pH junto con un alza de conductividad avisa que llegó agua ácida. La estación <strong>no mide metales</strong>.</p>${g(3, 'pH', 4, 8.500, [5.500, 'mínimo para riego: 5,5'])}${g(2, 'Conductividad, µS/cm', 150, 1900, [260, 'nivel de un día tranquilo: cerca de 260'])}<p class="nota">Datos preliminares de la <a href="https://snia.mop.gob.cl/dgasat/pages/dgasat_main/dgasat_main.htm" target="_blank" rel="noopener">DGA</a>, recopilados por <a href="https://mineriatransparente.cl/casopiloto1mapocho.html" target="_blank" rel="noopener">Minería Transparente</a> (CC BY 4.0). Se actualizan cerca de una vez al día.</p><div id="docs">${docs()}</div>`; }],
  hechos: ['Hechos y versiones', () => `<p class="nota">El color indica quién lo afirma. Toca un hecho para verlo en el mapa.</p>` + D.hitos.map((h, i) => `<div class="hecho"><time>${fmt(+new Date(h.f), {day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hour12: false})}</time><button data-hito="${i}">${esc(h.t)}</button><p>${esc(h.d)}</p><span class="tipo" style="--c:${TIPOS[h.tipo][0]}"><i></i>${TIPOS[h.tipo][1]}. <a href="${url(h.u)}" target="_blank" rel="noopener">${esc(h.q)}</a></span></div>`).join('')],
  consejos: ['Qué hacer', () => { const g = {}; D.recomendaciones.forEach(r => (g[r.g] ??= []).push(r)); return `<p class="nota">Resumen de lo dicho por autoridades y especialistas hasta el 23 de diciembre. Revisa los avisos vigentes de la <a href="https://seremi13.redsalud.gob.cl/" target="_blank" rel="noopener">Seremi de Salud</a>.</p>` + Object.entries(g).map(([k, l]) => `<h3>${k}</h3>${l.some(r => r.n) ? '<p class="choque">Hay dos mensajes distintos sobre el lavado. Lavar saca tierra y suciedad, pero no los metales que la planta absorbió.</p>' : ''}${l.map(r => `<div class="consejo"><p>${esc(r.t)}</p><span class="tipo" style="--c:${r.o === 'autoridad' ? TIPOS.autoridad[0] : 'var(--c-agua)'}"><i></i>${esc(r.q)}, ${esc(r.f)}. <a href="${url(r.u)}" target="_blank" rel="noopener">${esc(r.m)}</a></span></div>`).join('')}`).join(''); }],
  metodo: ['Método y límites', () => `<h3>Cómo se pinta el río</h3><p>El color sale de las muestras diarias de manganeso disuelto en cuatro puntos, entre la mina y Los Almendros. Entre punto y punto se interpola en escala logarítmica y se desplaza en el tiempo a ${num(VEL, 1)} km/h.</p><p>Esa velocidad es una estimación: el 25 de noviembre la solución rebalsó a las 03:40 y el agua amarilla se vio en San Enrique a las 12:00, unos 35 km más abajo.</p><p>El 19 de diciembre el avance se ajusta con la caída de pH que registró la estación cerca de las 07:00.</p>
<h3>Qué es estimación</h3><p>Desde Los Almendros hacia abajo se aplica la proporción medida el 4 de diciembre en El Arrayán (53 %) y Quinta Normal (41 %). Es una sola campaña. Desde Quinta Normal la línea va cortada, y después del Maipo no se colorea.</p><p>Si no hay muestra cercana en el tiempo, el río queda gris. Así ocurre antes del 3 de diciembre, el 7 y 8, y después del 20.</p>
<h3>Escenarios de 6 meses a 10 años</h3><p>No existe un pronóstico publicado ni una medición del sedimento. El índice parte en 100 hoy y baja con dos ritmos supuestos:</p><p><strong>Con limpieza:</strong> llega a cerca de 10 en 12,5 años, el punto medio del <a href="https://news.ucsc.edu/2021/05/mine-remediation.html" target="_blank" rel="noopener">estudio de cuatro cuencas de EE. UU.</a> Que 10 equivalga a “casi natural” es un supuesto de este sitio.</p><p><strong>Sin limpieza:</strong> baja a la mitad cada 10 años, coherente con el <a href="https://phys.org/news/2020-06-analysing-effects-decades.pdf" target="_blank" rel="noopener">Guadiamar</a>, donde sí hubo limpieza inicial. El Mapocho podría comportarse distinto.</p><p><strong>Se repiten:</strong> sube 7 puntos por año. Es un supuesto, sin estudio detrás.</p>
<h3>Siembras</h3><p>Las hectáreas son de toda la comuna. Que un huerto esté cerca de un canal no prueba que se regó con esa agua ni que tenga daño. No se encontraron resultados publicados de análisis de suelos o cosechas.</p>
<h3>Fuentes de datos</h3><p><a href="https://snifa.sma.gob.cl/MedidaProvisional/Ficha/536" target="_blank" rel="noopener">SMA, expediente MP-016-2026</a><br><a href="https://snifa.sma.gob.cl/General/Descargar/2060100101657" target="_blank" rel="noopener">SMA, formulación de cargos D-310-2026</a><br><a href="https://mineriatransparente.cl/casopiloto1mapocho.html" target="_blank" rel="noopener">Minería Transparente</a>, recopilación de reportes SMA y serie DGA<br><a href="https://esri.ciren.cl/server/rest/services/IDEMINAGRI" target="_blank" rel="noopener">IDE Minagri</a>: CIREN, CNR e INE<br><a href="https://www.gbif.org" target="_blank" rel="noopener">GBIF</a>, fauna<br><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>, mapa y trazado de los ríos</p><p class="nota">La sanción y la responsabilidad están en discusión en procedimientos en curso.</p>`]
};
const docs = () => D.snifa?.docs?.length ? `<h3>Últimos documentos en la SMA</h3>` + D.snifa.docs.slice(0, 6).map(d => `<div class="consejo"><a href="${url(d.u)}" target="_blank" rel="noopener">${esc(d.n)}</a> <span class="tipo">${esc(d.f || '')}</span></div>`).join('') : '';
let abierto = null;
function panel(k) {
  if (k === 'prensa') { cerrarPanel(); return prensa($('#prensa').hidden); }
  if (movil()) prensa(false);
  if (abierto === k) return cerrarPanel(); abierto = k; $('#panel').hidden = false; $('#panel-titulo').textContent = PAN[k][0]; $('#panel-cuerpo').innerHTML = PAN[k][1](); $('#panel-cuerpo').scrollTop = 0; riel(); leyendaVis();
}
const cerrarPanel = () => { const k = abierto; abierto = null; $('#panel').hidden = true; riel(); leyendaVis(); if (k) $(`[data-panel=${k}]`).focus({preventScroll: true}); };
const repintar = () => { if (abierto) { const c = $('#panel-cuerpo'), y = c.scrollTop; c.innerHTML = PAN[abierto][1](); c.scrollTop = y; } };
const riel = () => $$('[data-panel]').forEach(b => b.setAttribute('aria-expanded', b.dataset.panel === 'prensa' ? !$('#prensa').hidden : b.dataset.panel === abierto));
const leyendaVis = () => { $('#leyenda').style.left = !movil() && abierto ? '462px' : ''; $('#leyenda').hidden = !movil() && abierto && innerWidth - 462 - (S_prensa() ? 430 : 60) < 290; };
function prensa(ab) { $('#prensa').hidden = !ab; $('#abrir-prensa').hidden = ab; document.body.classList.toggle('sin-prensa', !ab); if (ab) { nuevas.clear(); $('#nuevas').hidden = true; } riel(); leyendaVis(); if (!movil()) guardar('prensa', ab ? 1 : 0); }

/* ───────── Prensa ───────── */
const ENF = [['Empresa y mercado', 'var(--c-ocre)', /ceo|merger|teck|share|invest|acci[oó]n|mercado|copper mine shut|halts|compensaci|disculp|apolog|confianza|compañ[ií]a/i], ['Justicia y regulación', 'var(--c-juicio)', /fiscal|demand|denunci|querell|cargos|charges|regulator|imputad|sma\b|cde\b|multa|paraliz|suspend|chocan|court|lawsuit/i], ['Agua, salud y campo', 'var(--c-agua)', /hortaliz|agricul|minsal|salud|sanitari|agua potable|m[eé]dico|riego|h[eé]ctareas|drinking|health|farm|crop/i], ['Daño ambiental', 'var(--c-verde)', /contamina|derrame|spill|pollution|ambiental|environment|sediment|r[ií]o|river|vertid/i]];
const enfoque = t => (ENF.find(e => e[2].test(t)) || ['Otros', 'var(--c-gris)'])[0];
let notas = D.noticias.map(([a, f, t, m, u]) => ({a, f, t, m, u})); const nuevas = new Set(); let vistas = new Set(notas.map(n => n.u)), pulso = null;
const hace = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'recién' : m < 60 ? `hace ${m} min` : m < 1440 ? `hace ${Math.round(m / 60)} h` : fmt(t, {day: 'numeric', month: 'short'}); };
function listar() {
  const b = $('#buscar').value.trim().toLowerCase(), L_ = notas.filter(n => n.a === S.ambito), f = L_.filter(n => !b || (n.t + n.m).toLowerCase().includes(b)).sort((x, y) => String(y.f).localeCompare(String(x.f))); let h = '', dia = '';
  for (const n of f) { const hora = n.f.length > 10, t = +new Date(hora ? n.f : n.f + 'T12:00:00-03:00'), d = fmt(t, {weekday: 'long', day: 'numeric', month: 'long'}); if (d !== dia) { h += `<h3>${d}</h3>`; dia = d; } h += `<a href="${url(n.u)}" target="_blank" rel="noopener" class="${nuevas.has(n.u) ? 'nueva' : ''}"><b>${esc(n.t)}</b><span>${esc(n.m)}${hora ? ', ' + hace(t) : ''}</span></a>`; }
  $('#lista').innerHTML = h || '<p>No hay titulares que coincidan. Prueba con otra palabra.</p>';
  const c = {}; L_.forEach(n => { const e = enfoque(n.t); c[e] = (c[e] || 0) + 1; }); const E = [...ENF.map(e => [e[0], e[1]]), ['Otros', 'var(--c-gris)']].filter(e => c[e[0]]);
  $('#enfoque').innerHTML = `<strong>${S.ambito === 'nac' ? 'De qué habla la prensa chilena' : 'Cómo se cuenta desde afuera'}</strong><div class="tira" aria-hidden="true">${E.map(e => `<i style="flex:${c[e[0]]};background:${e[1]}"></i>`).join('')}</div><ul>${E.map(e => `<li><i style="background:${e[1]}"></i>${e[0]} ${c[e[0]]}</li>`).join('')}</ul>`;
  $('#prensa-pie').textContent = pulso ? `Se revisa cada minuto. Última captura: ${hace(pulso)}. El enfoque se clasifica por palabras del titular.` : 'Titulares guardados al 23 de diciembre. Activa el recolector para verlos en vivo. El enfoque se clasifica por palabras del titular.';
}
const traer = n => fetch(`data/${n}.json?_=${Math.floor(Date.now() / 3e4)}`, {cache: 'no-store'}).then(r => r.ok ? r.json() : null).catch(() => null);
async function vivo() {
  if (!/^http/.test(location.protocol)) return estado(); const [n, e, p, s] = await Promise.all(['noticias', 'estacion', 'puntos', 'snifa'].map(traer));
  if (n?.items?.length) { const primera = !pulso; pulso = +new Date(n.actualizado); const U = new Map(notas.map(x => [x.u, x])); n.items.forEach(x => { if (x.u && x.t && /^20/.test(x.f || '') && (x.a === 'nac' || x.a === 'int')) { if (!vistas.has(x.u)) { vistas.add(x.u); if (!primera) nuevas.add(x.u); } U.set(x.u, x); } }); const T = new Set(); notas = [...U.values()].filter(x => { const k = x.a + x.t.toLowerCase().slice(0, 70); return !T.has(k) && T.add(k); }); listar(); if ($('#prensa').hidden && nuevas.size) { $('#nuevas').hidden = false; $('#nuevas').textContent = nuevas.size; } }
  let cambio = false;
  if (e?.filas?.length > 100) { const f = e.filas.map(x => [+new Date(x[0]), x[1], x[2], x[3], x[4]]), u = f[f.length - 1]; if (u[0] > +new Date(D.dga.ult.f)) cambio = true; D.dga.filas = f; D.dga.ult = {f: u[0], q: u[1], ce: u[2] ?? D.dga.ult.ce, ph: u[3] ?? D.dga.ult.ph, tu: u[4]}; D.dga.vivo = 1; if (cambio && u[3] != null && u[3] < 6.500) avisar(`Alerta: pH ${num(u[3], 1)} en Los Almendros. Puede haber llegado agua ácida.`); }
  if (p?.puntos) for (const [id, v] of Object.entries(p.puntos)) if (est[id]) for (const m of ['mn', 'cu']) if (v[m]?.length >= est[id][m].length) { if (v[m].length > est[id][m].length) cambio = true; est[id][m] = v[m].map(x => [+new Date(x[0]), +x[1]]).filter(x => x[1] > 0).sort((a, b) => a[0] - b[0]); }
  if (s?.docs) { if (D.snifa && s.total > D.snifa.total) avisar('La SMA publicó un documento nuevo en el expediente.'); D.snifa = s; if (abierto === 'estacion') $('#docs').innerHTML = docs(); }
  const fin = Math.max(T1, +new Date(D.dga.ult.f) + 12 * H, ...Object.values(est).map(x => (x.mn.at(-1)?.[0] || 0) + 12 * H)); if (fin > T1 || cambio) { T1 = fin; pista(); refrescar(true); }
  estado();
}
const avisar = t => { const a = $('#aviso'); a.textContent = t; a.hidden = false; clearTimeout(avisar.t); avisar.t = setTimeout(() => a.hidden = true, 12e3); };
function estado() { const m = Math.max(...linea().map(e => e.mn.at(-1)[0])); $('#estado').textContent = `Metales: ${fmt(m, {day: 'numeric', month: 'short'})}. Estación: ${fmt(+new Date(D.dga.ult.f), {day: 'numeric', month: 'short'})}.${pulso ? ` Prensa: ${hace(pulso)}.` : ''}`; }

/* ───────── Interacción ───────── */
function tema() { const t = leer('tema') || 'oscuro'; t === 'auto' ? delete document.documentElement.dataset.tema : document.documentElement.dataset.tema = t; document.body.classList.toggle('oscuro', t === 'oscuro' || t === 'auto' && matchMedia('(prefers-color-scheme:dark)').matches); capaRio.draw(); }
matchMedia('(prefers-color-scheme:dark)').addEventListener('change', tema);
const irHito = i => { const h = D.hitos[i]; if (S.h) horizonte(0); jugar(false); poner(+new Date(h.f)); refrescar(true);
  L.popup({autoPan: false}).setLatLng(enKm(/pH|amarilla|estación/i.test(h.t) ? 33 : 2.500)).setContent(`<strong>${esc(h.t)}</strong><p>${esc(h.d)}</p><span class="tipo" style="--c:${TIPOS[h.tipo][0]}"><i></i>${TIPOS[h.tipo][1]}</span><br><a href="${url(h.u)}" target="_blank" rel="noopener">${esc(h.q)}</a>`).openOn(map); };
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.panel) panel(d.panel); else if (d.ir) { if (abierto !== d.ir) panel(d.ir); }
  else if (d.copiar != null) copiar(b); else if (d.nativo != null) navigator.share({title: document.title, text: FRASE, url: ENLACE}).catch(() => {});
  else if (b.closest('#panel') && b.classList.contains('cerrar')) cerrarPanel();
  else if (b.closest('#prensa') && b.classList.contains('cerrar')) prensa(false);
  else if (b.id === 'abrir-prensa') prensa(true);
  else if (d.ambito) { S.ambito = d.ambito; $$('[role=tab]').forEach(t => { const o = t === b; t.setAttribute('aria-selected', o); t.tabIndex = o ? 0 : -1; }); $('#lista').setAttribute('aria-labelledby', b.id); $('#lista').scrollTop = 0; listar(); }
  else if (d.h != null) horizonte(+d.h); else if (d.esc) { S.esc = d.esc; futuro(); capaRio.draw(); medir(); $(`[data-esc=${d.esc}]`).focus(); }
  else if (b.id === 'play') jugar(!S.play); else if (b.id === 'plegar') plegar(b.getAttribute('aria-expanded') === 'false');
  else if (d.hito != null) irHito(+d.hito); else if (d.z) map.zoomBy ? map.zoomBy(+d.z) : map.setZoom(map.getZoom() + +d.z); else if (b.id === 'todo') encuadre();
  else if (b.id === 'limpio') limpio(); else if (d.tema) { guardar('tema', d.tema); tema(); repintar(); }
});
const limpio = () => { const o = document.body.classList.toggle('limpio'); $('#limpio').setAttribute('aria-pressed', o); $('#limpio').setAttribute('aria-label', o ? 'Mostrar los paneles' : 'Ocultar los paneles'); };
$('[role=tablist]').addEventListener('keydown', e => { if (/Arrow(Left|Right)/.test(e.key)) { const o = $('[role=tab][tabindex="-1"]'); o.click(); o.focus(); } });
document.addEventListener('keydown', e => { if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.id !== 'cursor' || e.ctrlKey || e.metaKey) return; if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); if (!S.h) jugar(!S.play); } else if (e.key.toLowerCase() === 'h') limpio(); else if (e.key === 'Escape') abierto ? cerrarPanel() : document.body.classList.contains('limpio') && limpio(); });
$('#cursor').addEventListener('input', e => { jugar(false); S.t = T0 + +e.target.value * H; refrescar(); });
$('#metal').addEventListener('change', e => { S.m = e.target.value; leyenda(); refrescar(true); });
$('#buscar').addEventListener('input', listar);
$('#panel').addEventListener('change', e => { const k = e.target.dataset.capa; if (k) { S.capas[k] = e.target.checked ? 1 : 0; if (k === 'satelite') { S.capas[k] ? (sat.addTo(map), osm.remove()) : (osm.addTo(map), sat.remove()); } else if (DIBUJO[k]) { remota(k); if (k === 'comunas' || k === 'huertos') { repintar(); $(`[data-capa=${k}]`).focus(); } } else { capaRio.draw(); capaFlujo.draw(); puntos(); } }
  else if (e.target.id === 'cultivo') { S.cultivo = e.target.value; remota('comunas'); repintar(); $('#cultivo').focus(); } else if (e.target.id === 'especie') { S.especie = e.target.value; remota('huertos'); } });
map.on('click', e => { if (S.h) return; const [km, d] = kmDe([e.latlng.lat, e.latlng.lng]); if (map.latLngToContainerPoint(enKm(km)).distanceTo(e.containerPoint) > 16) return; const v = valor(km, S.t, S.m);
  L.popup().setLatLng(enKm(km)).setContent(`<strong>Kilómetro ${num(km, 0)} desde la faena</strong>${v ? `<b class="v">${num(v.v)} mg/L</b>${v.tipo === 1 ? 'Interpolado entre puntos medidos' : 'Estimado aguas abajo, con poca evidencia'}` : '<p>Sin dato vigente aquí para esta hora.</p>'}${km > 2.500 ? `<p>El agua que sale de la faena tardaría cerca de ${num(km / VEL, 0)} h en llegar, a ${num(VEL, 1)} km/h.</p>` : ''}`).openOn(map); });
let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { medir(); pista(); leyendaVis(); }, 120); });
new ResizeObserver(medir).observe($('#pie'));

/* ───────── Arranque ───────── */
prensa(!movil() && leer('prensa') !== '0'); pista(); leyenda(); listar(); lectura(); medir(); encuadre(); escalaFlujo(); tema(); puntos(); estado(); vivo(); setInterval(vivo, 6e4);
if (!/^http/.test(location.protocol)) avisar('Abre el sitio desde un servidor web. Abierto como archivo, OpenStreetMap puede bloquear el mapa.');
window.__mm = {S, valor, est, eje, kmDe, poner, horizonte, map};
})();
