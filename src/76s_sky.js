// =====================================================================
//  Himmelskarte – Kern ohne DOM: Katalog (76k_skycat.js), Koordinaten (J2000, Grad), Projektionen, Bildfeld und
//  Mosaik, Objektsuche, Sternzeit, Höhe und Durchgang, Stellarium-Fernsteuerung (Plugin „Remote Control“, HTTP)
// =====================================================================
const SKY_R = Math.PI / 180;
let _skyCat = null;
// Katalog einmal entpacken: Sterne als Float32-Spalten mit Einheitsvektoren, Objekte mit Kennungen und Namen
function skyCatalog() {
  if (_skyCat) return _skyCat;
  const C = SKY_CAT, S = C.stars, n = S.length / 4;
  const st = { n, ra: new Float32Array(n), dec: new Float32Array(n), mag: new Float32Array(n), bv: new Float32Array(n), x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), names: new Map() };
  for (let i = 0; i < n; i++) {
    const ra = S[4 * i] / 1000, dec = S[4 * i + 1] / 1000, v = skyVec(ra, dec);
    st.ra[i] = ra; st.dec[i] = dec; st.mag[i] = S[4 * i + 2] / 10; st.bv[i] = S[4 * i + 3] / 10; st.x[i] = v[0]; st.y[i] = v[1]; st.z[i] = v[2];
  }
  for (const [i, en, de, ru, bayer] of C.starNames) st.names.set(i, { en, de: de || en, ru: ru || en, bayer });
  const dso = C.dso.map(d => {
    const ids = d[0].split('|');
    return { ids, id: ids[0], type: d[1], ra: d[2] / 1000, dec: d[3] / 1000, mag: d[4] == null ? null : d[4] / 10, maj: d[5] == null ? null : d[5] / 10, min: d[6] == null ? null : d[6] / 10, pa: d[7], name: { en: d[8], de: d[9] || d[8], ru: d[10] || d[8] }, v: skyVec(d[2] / 1000, d[3] / 1000) };
  });
  const index = new Map();
  for (const o of dso) for (const id of o.ids) { const k = skyKey(id); if (!index.has(k)) index.set(k, o); }
  for (const [a, b] of Object.entries(C.alias)) { const o = index.get(skyKey(b)); if (o && !index.has(skyKey(a))) index.set(skyKey(a), o); }
  const lines = C.lines.map(([id, segs]) => ({ id, segs: segs.map(s => { const a = new Float32Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s[i] / 100; return a; }) }));
  const cons = C.cons.map(([id, ra, dec, rank, la, de, en, ru]) => ({ id, ra: ra / 100, dec: dec / 100, rank, name: { la, de, en, ru } }));
  return (_skyCat = { stars: st, dso, index, lines, cons });
}
const skyKey = s => String(s).toUpperCase().replace(/[\s_]+/g, '');
const skyNorm360 = a => ((a % 360) + 360) % 360;
function skyVec(ra, dec) { const a = ra * SKY_R, d = dec * SKY_R, c = Math.cos(d); return [c * Math.cos(a), c * Math.sin(a), Math.sin(d)]; }
function skyRaDec(v) { const r = Math.hypot(v[0], v[1], v[2]) || 1; return [skyNorm360(Math.atan2(v[1], v[0]) / SKY_R), Math.asin(Math.max(-1, Math.min(1, v[2] / r))) / SKY_R]; }
function skySep(ra1, dec1, ra2, dec2) { // Winkelabstand in Grad (Haversine, auch für kleine Abstände genau)
  const d1 = dec1 * SKY_R, d2 = dec2 * SKY_R, s = Math.sin((d2 - d1) / 2) ** 2 + Math.cos(d1) * Math.cos(d2) * Math.sin((ra2 - ra1) * SKY_R / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(s))) / SKY_R;
}
// Tangentialebene um (ra0, dec0): ξ nach Osten, η nach Norden. gnomonisch (Kamera, Mosaik) oder stereografisch (Karte)
function skyToPlane(ra, dec, ra0, dec0, stereo) {
  const d = dec * SKY_R, d0 = dec0 * SKY_R, da = (ra - ra0) * SKY_R, cd = Math.cos(d), sd = Math.sin(d), cd0 = Math.cos(d0), sd0 = Math.sin(d0), cda = Math.cos(da);
  const c = sd0 * sd + cd0 * cd * cda, k = stereo ? 2 / (1 + c) : 1 / c;
  return [k * cd * Math.sin(da), k * (cd0 * sd - sd0 * cd * cda), c];
}
function skyFromPlane(xi, eta, ra0, dec0, stereo) {
  const rho = Math.hypot(xi, eta); if (rho < 1e-15) return [skyNorm360(ra0), dec0];
  const c = stereo ? 2 * Math.atan(rho / 2) : Math.atan(rho), sc = Math.sin(c), cc = Math.cos(c), d0 = dec0 * SKY_R, sd0 = Math.sin(d0), cd0 = Math.cos(d0);
  const dec = Math.asin(Math.max(-1, Math.min(1, cc * sd0 + eta * sc * cd0 / rho)));
  const ra = ra0 * SKY_R + Math.atan2(xi * sc, rho * cd0 * cc - eta * sd0 * sc);
  return [skyNorm360(ra / SKY_R), dec / SKY_R];
}
// Bildfeld der Kamera: Breite/Höhe in Grad und Bildmaßstab (″/px)
function skyFov(o) {
  const px = +o.pix || 0, f = +o.focal || 0, w = +o.w || 0, h = +o.h || 0, b = +o.bin || 1;
  if (!(px > 0 && f > 0 && w > 0 && h > 0)) return null;
  const tw = w * px * 1e-3 / f, th = h * px * 1e-3 / f; // Ausdehnung in der Tangentialebene (Lochkamera)
  return { tw, th, w: 2 * Math.atan(tw / 2) / SKY_R, h: 2 * Math.atan(th / 2) / SKY_R, scale: 206.264806 * px * b / f };
}
// Ausrichtung: rot = Positionswinkel der Bildoberkante (Grad von Nord über Ost). Ergibt die Einheitsrichtungen
// „rechts“ und „oben“ des Bildes in der Tangentialebene (ohne Spiegelung: Nord oben → Ost links)
function skyAxes(rot) { const t = rot * SKY_R; return { up: [Math.sin(t), Math.cos(t)], right: [-Math.cos(t), Math.sin(t)] }; }
// Mosaik: Mittelpunkte und Ecken aller Felder (Zeile für Zeile von oben links, in der Ebene um die Mosaikmitte).
// u/v = Feldmitte in der Tangentialebene (Bildrichtungen rechts/oben)
function skyMosaic(ra0, dec0, fov, rot = 0, cols = 1, rows = 1, overlap = 0.1) {
  cols = Math.max(1, Math.min(10, cols | 0)); rows = Math.max(1, Math.min(10, rows | 0)); overlap = Math.max(0, Math.min(0.9, +overlap || 0));
  const sw = fov.tw * (1 - overlap), sh = fov.th * (1 - overlap), out = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const u = (i - (cols - 1) / 2) * sw, v = ((rows - 1) / 2 - j) * sh, [ra, dec] = skyPlanePoint(ra0, dec0, rot, u, v);
    const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([a, b]) => skyPlanePoint(ra0, dec0, rot, u + a * fov.tw / 2, v + b * fov.th / 2));
    out.push({ n: out.length + 1, i, j, u, v, ra, dec, corners });
  }
  return out;
}
// Punkt (u rechts, v oben) der um rot gedrehten Bildebene um (ra0, dec0) → J2000
function skyPlanePoint(ra0, dec0, rot, u, v) { const { up, right } = skyAxes(rot); return skyFromPlane(u * right[0] + v * up[0], u * right[1] + v * up[1], ra0, dec0, false); }
// Umriss eines Rechtecks (Mitte u/v, Größe tw×th in der Ebene) als Folge von J2000-Punkten (Kanten sind Großkreise)
function skyRectOutline(ra0, dec0, rot, u, v, tw, th, steps = 8) {
  const pts = [], C = [[-1, 1], [1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let k = 0; k < 4; k++) for (let s = 0; s < steps; s++) {
    const f = s / steps, a = C[k][0] + (C[k + 1][0] - C[k][0]) * f, b = C[k][1] + (C[k + 1][1] - C[k][1]) * f;
    pts.push(skyPlanePoint(ra0, dec0, rot, u + a * tw / 2, v + b * th / 2));
  }
  return pts;
}
// Gesamtausdehnung eines Mosaiks in Grad
function skyMosaicSize(fov, cols, rows, overlap) {
  const tw = fov.tw * (1 + (cols - 1) * (1 - overlap)), th = fov.th * (1 + (rows - 1) * (1 - overlap));
  return [2 * Math.atan(tw / 2) / SKY_R, 2 * Math.atan(th / 2) / SKY_R];
}

// ---------- Suche ----------
// „M31“, „ngc 7000“, „IC434“, „Andromeda“, „Vega“, „α Lyr“, „Orion“ (Sternbild) oder Koordinaten
// („05:35:17 -05:23:28“, „5h35m17s −5°23′28″“, „83.82 -5.39“ in Grad). Liefert bis zu max Treffer { kind, ra, dec, label, obj }
function skySearch(q, lang = 'de', max = 12) {
  q = String(q || '').trim().slice(0, 80); if (!q) return [];
  const cat = skyCatalog(), out = [], seen = new Set();
  const add = r => { const k = r.kind + ':' + r.label; if (!seen.has(k) && out.length < max) { seen.add(k); out.push(r); } };
  const c = skyParseCoords(q); if (c) add({ kind: 'coord', ra: c[0], dec: c[1], label: formatSexagesimal(c[0] / 15, true) + ' ' + formatSexagesimal(c[1], false) });
  const k = skyKey(q).replace(/^MESSIER/, 'M');
  const exact = cat.index.get(k); if (exact) add(skyDsoHit(exact, lang));
  // Katalognummer als Präfix (M4 → M4, M45 …), dann Namen
  if (/^(M|NGC|IC|C|B|MEL|CR)\d+$/.test(k)) for (const [key, o] of cat.index) { if (key.startsWith(k) && /\d$/.test(key) && key.length <= k.length + 2) add(skyDsoHit(o, lang)); if (out.length >= max) break; }
  const ql = q.toLowerCase();
  if (ql.length >= 2) {
    for (const cs of cat.cons) if (Object.values(cs.name).some(n => n && n.toLowerCase() === ql) || cs.id.toLowerCase() === ql) add({ kind: 'con', ra: cs.ra, dec: cs.dec, label: cs.name[lang] || cs.name.la, sub: cs.name.la });
    for (const o of cat.dso) if ([o.name.en, o.name.de, o.name.ru].some(n => n && n.toLowerCase().includes(ql))) add(skyDsoHit(o, lang));
    for (const [i, nm] of cat.stars.names) if ([nm.en, nm.de, nm.ru, nm.bayer].some(n => n && n.toLowerCase().startsWith(ql))) add(skyStarHit(i, lang));
    for (const cs of cat.cons) if (Object.values(cs.name).some(n => n && n.toLowerCase().startsWith(ql))) add({ kind: 'con', ra: cs.ra, dec: cs.dec, label: cs.name[lang] || cs.name.la, sub: cs.name.la });
  }
  return out;
}
function skyDsoName(o, lang) { return (o.name && (o.name[lang] || o.name.en)) || ''; }
function skyDsoHit(o, lang) { const nm = skyDsoName(o, lang); return { kind: 'dso', ra: o.ra, dec: o.dec, label: o.ids.slice(0, 2).join(' · ') + (nm ? ' – ' + nm : ''), obj: o }; }
function skyStarHit(i, lang) {
  const st = skyCatalog().stars, nm = st.names.get(i) || {};
  return { kind: 'star', ra: st.ra[i], dec: st.dec[i], label: [nm[lang] || nm.en, nm.bayer].filter(Boolean).join(' · ') + ' (' + st.mag[i].toFixed(1) + ' mag)', star: i };
}
// Koordinaten: zwei Teile (RA, Dec), getrennt durch Komma/Semikolon, das Vorzeichen der Deklination oder in der Mitte.
// RA in Stunden („05:35:17“, „5h35m17s“, „5 35 17“); zwei reine Dezimalzahlen gelten als Grad („83.82 -5.39“)
function skyParseCoords(q) {
  const s = String(q).trim().replace(/[−–]/g, '-');
  let a, b;
  const sep = /[,;]/.exec(s);
  if (sep) { a = s.slice(0, sep.index).trim(); b = s.slice(sep.index + 1).trim(); }
  else {
    const toks = s.split(/\s+/); if (toks.length < 2 || toks.length > 6) return null;
    let k = toks.findIndex((x, i) => i > 0 && /^[+-]/.test(x)); if (k < 0) { if (toks.length % 2) return null; k = toks.length / 2; }
    a = toks.slice(0, k).join(' '); b = toks.slice(k).join(' ');
  }
  if (!a || !b) return null;
  const num = x => /^[+-]?\d+(\.\d+)?$/.test(x);
  if (num(a) && num(b)) { const ra = +a, dec = +b; return ra >= 0 && ra < 360 && dec >= -90 && dec <= 90 ? [ra, dec] : null; }
  if (!/^[\d\s:.hmsHMS]+$/.test(a) || !/^[+-]?[\d\s:.°'"′″dDmMsS]+$/.test(b)) return null;
  const ra = parseSexagesimal(a, true), dec = parseSexagesimal(b, false);
  return Number.isFinite(ra) && Number.isFinite(dec) ? [ra * 15, dec] : null;
}
// nächstes Objekt (DSO oder Stern) zu einer Position innerhalb von r Grad; DSO bevorzugt
function skyNearest(ra, dec, r, magLimit = 99) {
  const cat = skyCatalog(), v = skyVec(ra, dec), cr = Math.cos(r * SKY_R); let best = null, bd = -2;
  for (const o of cat.dso) { const d = o.v[0] * v[0] + o.v[1] * v[1] + o.v[2] * v[2]; if (d > cr && d > bd) { bd = d; best = { kind: 'dso', obj: o, ra: o.ra, dec: o.dec }; } }
  if (best) return best;
  const S = cat.stars;
  for (let i = 0; i < S.n; i++) { if (S.mag[i] > magLimit) continue; const d = S.x[i] * v[0] + S.y[i] * v[1] + S.z[i] * v[2]; if (d > cr && d > bd) { bd = d; best = { kind: 'star', star: i, ra: S.ra[i], dec: S.dec[i] }; } }
  return best;
}

// ---------- Zeit und Ort ----------
// Mittlere Sternzeit Greenwich in Grad (IAU 1982), Ortssternzeit = + östliche Länge
function skyGmst(date = new Date()) { const jd = jdOf(date), d = jd - JD_J2000, T = d / 36525; return skyNorm360(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - T * T * T / 38710000); }
function skyLst(date, lon) { return skyNorm360(skyGmst(date) + lon); }
// Höhe/Azimut (Grad, Azimut von Nord über Ost) einer J2000-Position für Ort und Zeit (mit Präzession aufs Datum)
function skyAltAz(ra, dec, lat, lon, date = new Date()) {
  const [rh, d] = precessRaDec(ra / 15, dec, JD_J2000, jdOf(date)), H = (skyLst(date, lon) - rh * 15) * SKY_R, p = lat * SKY_R, de = d * SKY_R;
  const alt = Math.asin(Math.sin(p) * Math.sin(de) + Math.cos(p) * Math.cos(de) * Math.cos(H));
  const az = Math.atan2(-Math.cos(de) * Math.sin(H), Math.sin(de) * Math.cos(p) - Math.cos(de) * Math.cos(H) * Math.sin(p));
  return { alt: alt / SKY_R, az: skyNorm360(az / SKY_R) };
}
// Umkehrung (für den Horizont in der Karte): Höhe/Azimut → J2000
function skyFromAltAz(alt, az, lat, lon, date = new Date()) {
  const h = alt * SKY_R, A = az * SKY_R, p = lat * SKY_R;
  const sd = Math.sin(p) * Math.sin(h) + Math.cos(p) * Math.cos(h) * Math.cos(A), d = Math.asin(Math.max(-1, Math.min(1, sd)));
  const H = Math.atan2(-Math.sin(A) * Math.cos(h), Math.cos(p) * Math.sin(h) - Math.sin(p) * Math.cos(h) * Math.cos(A));
  const ra = skyNorm360(skyLst(date, lon) - H / SKY_R), [r2, d2] = precessRaDec(ra / 15, d / SKY_R, jdOf(date), JD_J2000);
  return [r2 * 15, d2];
}
// Durchgang (Kulmination) nach date, größte Höhe und Zeiten über einer Mindesthöhe (null = nie / immer)
function skyTransit(ra, dec, lat, lon, date = new Date(), minAlt = 0) {
  const [rh, d] = precessRaDec(ra / 15, dec, JD_J2000, jdOf(date)), ha = skyNorm360(skyLst(date, lon) - rh * 15);
  const solar = 360.98564736629, toTransit = ((360 - ha) % 360) / solar; // Tage
  const transit = new Date(date.getTime() + toTransit * 864e5), maxAlt = 90 - Math.abs(lat - d);
  const p = lat * SKY_R, de = d * SKY_R, cosH = (Math.sin(minAlt * SKY_R) - Math.sin(p) * Math.sin(de)) / (Math.cos(p) * Math.cos(de));
  let rise = null, set = null, always = false, never = false;
  if (cosH <= -1) always = true; else if (cosH >= 1) never = true;
  else { const H0 = Math.acos(cosH) / SKY_R / solar; rise = new Date(transit.getTime() - H0 * 864e5); set = new Date(transit.getTime() + H0 * 864e5); }
  return { transit, maxAlt, rise, set, always, never };
}

// Sonne (vereinfacht, ±0,01°, Koordinaten des Datums) → Höhe über dem Horizont; für Dämmerung und Nacht
function skySunAlt(date, lat, lon) {
  const n = jdOf(date) - JD_J2000, g = (357.528 + 0.9856003 * n) * SKY_R, L = 280.460 + 0.9856474 * n;
  const lam = (L + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) * SKY_R, eps = (23.439 - 4e-7 * n) * SKY_R;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lam), Math.cos(lam)), dec = Math.asin(Math.sin(eps) * Math.sin(lam));
  const H = skyLst(date, lon) * SKY_R - ra, p = lat * SKY_R;
  return Math.asin(Math.sin(p) * Math.sin(dec) + Math.cos(p) * Math.cos(dec) * Math.cos(H)) / SKY_R;
}
// Höhenverlauf eines Objekts und der Sonne von t0 bis t1 (n Stützstellen) – für das Höhendiagramm
function skyAltCurve(ra, dec, lat, lon, t0, t1, n = 97) {
  const out = [];
  for (let i = 0; i < n; i++) { const d = new Date(t0.getTime() + (t1 - t0) * i / (n - 1)); out.push({ t: d, alt: skyAltAz(ra, dec, lat, lon, d).alt, sun: skySunAlt(d, lat, lon) }); }
  return out;
}

// ---------- Stellarium (Plugin „Remote Control“, Standard-Port 8090) ----------
// transport(req) → { status, body } wie bei Alpaca (Desktop: Hauptprozess, Browser: fetch – dann in Stellarium CORS erlauben)
function skyStelBase(addr) {
  const [host, port] = capSplitAddr(addr || '127.0.0.1:8090', 8090);
  return 'http://' + (host.includes(':') ? '[' + host + ']' : host) + ':' + port;
}
async function skyStelSelected(transport, addr) {
  const r = await transport({ method: 'GET', url: skyStelBase(addr) + '/api/objects/info?format=json', timeout: 5000 });
  const txt = new TextDecoder().decode(r.body || new Uint8Array(0));
  let o = null; try { o = JSON.parse(txt); } catch (e) { /* kein JSON: nichts ausgewählt */ }
  if (r.status !== 200 || !o || !Number.isFinite(+o.raJ2000) || !Number.isFinite(+o.decJ2000)) throw new Error(t('In Stellarium ist kein Objekt ausgewählt'));
  const name = String(o['localized-name'] || o.name || '').slice(0, 80);
  return { ra: skyNorm360(+o.raJ2000), dec: +o.decJ2000, name };
}
// Stellarium auf ein Objekt (Name aus dem Katalog) oder eine Position (J2000-Vektor) ausrichten
async function skyStelShow(transport, addr, tgt) {
  const body = tgt.name ? 'target=' + encodeURIComponent(tgt.name) : 'position=' + encodeURIComponent(JSON.stringify(skyVec(tgt.ra, tgt.dec).map(x => +x.toFixed(9))));
  const r = await transport({ method: 'POST', url: skyStelBase(addr) + '/api/main/focus', body, contentType: 'application/x-www-form-urlencoded', timeout: 5000 });
  if (r.status !== 200) throw new Error(t('Stellarium antwortet mit Fehler {0}', r.status));
  return true;
}
