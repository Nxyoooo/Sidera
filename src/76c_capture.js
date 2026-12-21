// =====================================================================
//  Aufnahme: ASCOM-Alpaca-Geräte steuern (Kamera, Montierung, Fokussierer, Filterrad)
//  Protokoll, Bilddekodierung, HFR, Autofokus-Kurve, Sequenzen, Live-Stacking – ohne DOM (in Node testbar)
// =====================================================================
// Transport: async t({ method, url, body, contentType, accept, timeout }) → { status, contentType, body: Uint8Array }
//   Browser: fetch (Alpaca-Geräte senden meist keine CORS-Kopfzeilen → dort nur mit dem Simulator)
//   Desktop: IPC an den Hauptprozess (nur Adressen im lokalen Netz), Node-Tests: http-Modul

const ALPACA_TYPES = ['camera', 'telescope', 'focuser', 'filterwheel', 'rotator', 'dome', 'switch', 'safetymonitor', 'observingconditions', 'covercalibrator'];
const ALPACA_CLIENT_ID = 1 + Math.floor(Math.random() * 65000);
let _alpacaTx = 0;
class AlpacaError extends Error { constructor(msg, num = 0) { super(msg); this.alpacaNumber = num; } }
const _ct = (k, ...a) => (typeof t === 'function' ? t(k, ...a) : k.replace(/\{(\d)\}/g, (_, i) => a[i]));
const _td8 = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
const _utf8 = u8 => (_td8 ? _td8.decode(u8) : String.fromCharCode(...u8));

function alpacaValue(r) {
  const text = _utf8(r.body || new Uint8Array(0));
  if (r.status !== 200) throw new AlpacaError(`HTTP ${r.status}: ${text.slice(0, 200)}`, r.status);
  let o; try { o = JSON.parse(text); } catch (e) { throw new AlpacaError(_ct('Ungültige Antwort des Geräts')); }
  if (o.ErrorNumber) throw new AlpacaError(o.ErrorMessage || _ct('Gerätefehler {0}', o.ErrorNumber), o.ErrorNumber);
  return o.Value;
}
// Basisadresse prüfen und vereinheitlichen: nur http(s)://host:port ohne Pfad
function alpacaBase(s) {
  let u; try { u = new URL(/^https?:\/\//i.test(s) ? s : 'http://' + s); } catch (e) { throw new AlpacaError(_ct('Ungültige Geräteadresse: {0}', s)); }
  if (!/^https?:$/.test(u.protocol) || !u.hostname) throw new AlpacaError(_ct('Ungültige Geräteadresse: {0}', s));
  return u.protocol + '//' + u.host;
}

class AlpacaDevice {
  constructor(transport, base, type, num = 0, name = '') {
    if (!ALPACA_TYPES.includes(type)) throw new AlpacaError(_ct('Unbekannter Gerätetyp: {0}', type));
    this.t = transport; this.base = alpacaBase(base); this.type = type; this.num = num | 0; this.name = name || type + ' ' + num;
  }
  url(m) { return `${this.base}/api/v1/${this.type}/${this.num}/${m}`; }
  query(extra = {}) { return new URLSearchParams({ ...extra, ClientID: ALPACA_CLIENT_ID, ClientTransactionID: ++_alpacaTx }).toString(); }
  async get(m, params = {}, timeout = 10000) { return alpacaValue(await this.t({ method: 'GET', url: this.url(m) + '?' + this.query(params), timeout })); }
  async put(m, params = {}, timeout = 15000) {
    const p = {}; for (const [k, v] of Object.entries(params)) p[k] = typeof v === 'boolean' ? (v ? 'True' : 'False') : String(v);
    return alpacaValue(await this.t({ method: 'PUT', url: this.url(m), body: this.query(p), contentType: 'application/x-www-form-urlencoded', timeout }));
  }
  async connect(on = true) { await this.put('connected', { Connected: on }); return this.get('connected'); }
  async imageArray(maxADU = 65535) {
    const r = await this.t({ method: 'GET', url: this.url('imagearray') + '?' + this.query(), accept: 'application/imagebytes', timeout: 120000 });
    if (r.status !== 200) alpacaValue(r);
    if (/imagebytes/i.test(r.contentType || '')) return alpacaDecodeImageBytes(r.body, maxADU);
    const o = JSON.parse(_utf8(r.body)); if (o.ErrorNumber) throw new AlpacaError(o.ErrorMessage, o.ErrorNumber);
    return alpacaDecodeImageJSON(o, maxADU);
  }
}
async function alpacaDevices(transport, base) {
  const b = alpacaBase(base);
  const list = alpacaValue(await transport({ method: 'GET', url: b + '/management/v1/configureddevices?' + new URLSearchParams({ ClientID: ALPACA_CLIENT_ID, ClientTransactionID: ++_alpacaTx }), timeout: 5000 }));
  if (!Array.isArray(list)) throw new AlpacaError(_ct('Ungültige Geräteliste'));
  return list.filter(d => d && ALPACA_TYPES.includes(String(d.DeviceType).toLowerCase()))
    .map(d => ({ base: b, type: String(d.DeviceType).toLowerCase(), num: d.DeviceNumber | 0, name: String(d.DeviceName || '').slice(0, 80), id: String(d.UniqueID || '').slice(0, 80) }));
}

// ---------- Bilddaten ----------
// Alpaca-ImageArray ist [x][y] (bzw. [x][y][Ebene]): Index = (x * Höhe + y) * Ebenen + Ebene
function alpacaPlanesToImg(get, w, h, planes, maxADU) {
  checkImageDims(w, h, 'Alpaca');
  const nc = planes >= 3 ? 3 : 1, img = new Img(w, h, nc), s = 1 / Math.max(1, maxADU);
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) {
    const o = y * w + x, base = (x * h + y) * planes;
    for (let c = 0; c < nc; c++) { const v = get(base + c) * s; img.ch[c][o] = v < 0 ? 0 : v > 1 ? 1 : v; }
  }
  return img;
}
const ALPACA_ELEM = { 1: [2, 'Int16'], 2: [4, 'Int32'], 3: [8, 'Float64'], 4: [4, 'Float32'], 6: [1, 'Uint8'], 8: [2, 'Uint16'], 9: [4, 'Uint32'] };
function alpacaDecodeImageBytes(u8, maxADU = 65535) {
  if (!(u8 && u8.length >= 44)) throw new AlpacaError(_ct('Bilddaten unvollständig'));
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), I = k => dv.getInt32(4 * k, true);
  const err = I(1), start = I(4), ttype = I(6), rank = I(7), w = I(8), h = I(9), planes = rank === 3 ? I(10) : 1;
  if (err) throw new AlpacaError(_utf8(u8.subarray(Math.max(44, start))) || _ct('Gerätefehler {0}', err), err);
  const el = ALPACA_ELEM[ttype];
  if (!el || (rank !== 2 && rank !== 3) || start < 44 || start > u8.length) throw new AlpacaError(_ct('Bildformat wird nicht unterstützt (Typ {0}, Rang {1})', ttype, rank));
  if (!(planes >= 1 && planes <= 4)) throw new AlpacaError(_ct('Ungültige Ebenenzahl'));
  checkImageDims(w, h, 'Alpaca');
  const n = w * h * planes;
  if (start + n * el[0] > u8.length) throw new AlpacaError(_ct('Bilddaten unvollständig'));
  const get = { Int16: i => dv.getInt16(start + 2 * i, true), Int32: i => dv.getInt32(start + 4 * i, true), Float64: i => dv.getFloat64(start + 8 * i, true),
    Float32: i => dv.getFloat32(start + 4 * i, true), Uint8: i => u8[start + i], Uint16: i => dv.getUint16(start + 2 * i, true), Uint32: i => dv.getUint32(start + 4 * i, true) }[el[1]];
  return alpacaPlanesToImg(get, w, h, planes, maxADU);
}
function alpacaDecodeImageJSON(o, maxADU = 65535) {
  const a = o && o.Value; if (!Array.isArray(a) || !Array.isArray(a[0])) throw new AlpacaError(_ct('Bilddaten unvollständig'));
  const w = a.length, h = a[0].length, rank = Array.isArray(a[0][0]) ? 3 : 2, planes = rank === 3 ? a[0][0].length : 1;
  return alpacaPlanesToImg(i => { const p = i % planes, q = (i - p) / planes, x = Math.floor(q / h), y = q - x * h; const col = a[x]; const v = rank === 3 ? col && col[y] && col[y][p] : col && col[y]; return +v || 0; }, w, h, planes, maxADU);
}
// Kodieren (für den Simulator und Tests): Uint16, [x][y]
function alpacaEncodeImageBytes(img, maxADU = 65535, tx = 0) {
  const w = img.w, h = img.h, planes = img.nc >= 3 ? 3 : 1, n = w * h * planes, u8 = new Uint8Array(44 + 2 * n), dv = new DataView(u8.buffer);
  [1, 0, tx, tx, 44, 2, 8, planes === 3 ? 3 : 2, w, h, planes === 3 ? 3 : 0].forEach((v, k) => dv.setInt32(4 * k, v, true));
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) for (let c = 0; c < planes; c++) dv.setUint16(44 + 2 * ((x * h + y) * planes + c), Math.round(clamp01(img.ch[c][y * w + x]) * maxADU), true);
  return u8;
}

// ---------- Schärfemaß ----------
// HFR (Half Flux Radius) = Σ r·F / Σ F je Stern, Median über die Sterne
function measureHFR(img, opts = {}) {
  const L = luminanceOf(img), w = img.w, h = img.h, bg = backgroundMap(L, w, h, 48), noise = noiseSigma(L, w, h);
  const st = detectStars(L, w, h, { maxStars: opts.maxStars || 200, sensitivity: opts.sensitivity || 6, bg, noise, maxFWHM: 60, maxEcc: 0.95 }).filter(s => !s.sat);
  const hfr = [], fw = [], ring = [];
  for (const s of st) {
    // Hintergrund je Stern aus einem Ring (Median), Fluss ohne Abschneiden aufsummiert – Rauschen mittelt sich heraus
    const R = Math.min(30, Math.max(5, Math.ceil(2 * s.fwhm) + 2)), R2 = R + 5, xi = Math.round(s.x), yi = Math.round(s.y);
    if (xi - R2 < 0 || yi - R2 < 0 || xi + R2 >= w || yi + R2 >= h) continue;
    if (st.some(o => o !== s && Math.abs(o.x - s.x) < R2 && Math.abs(o.y - s.y) < R2 && Math.hypot(o.x - s.x, o.y - s.y) < R2)) continue; // Nachbarstern im Messfenster
    ring.length = 0;
    for (let dy = -R2; dy <= R2; dy++) for (let dx = -R2; dx <= R2; dx++) { const r = Math.hypot(dx, dy); if (r > R + 1 && r <= R2) ring.push(L[(yi + dy) * w + xi + dx]); }
    const b = medianOf(Float32Array.from(ring));
    let sf = 0, srf = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = xi + dx, y = yi + dy, r = Math.hypot(x - s.x, y - s.y); if (r > R) continue;
      const f = L[y * w + x] - b; sf += f; srf += f * r;
    }
    if (sf > 0 && srf > 0) { const v = srf / sf; if (v < R) { hfr.push(v); fw.push(s.fwhm); } }
  }
  return { stars: hfr.length, hfr: hfr.length ? medianOf(Float32Array.from(hfr)) : NaN, fwhm: fw.length ? medianOf(Float32Array.from(fw)) : NaN };
}
// Autofokus: HFR(x) ≈ √(a² + b²(x−c)²) (Hyperbel) ⇒ HFR² ist eine Parabel – gewichtete Ausgleichsparabel durch HFR²
function fitFocusCurve(points) {
  const P = points.filter(p => Number.isFinite(p.pos) && Number.isFinite(p.hfr) && p.hfr > 0);
  if (P.length < 4) return { ok: false, reason: 'Zu wenige Messpunkte' };
  const x0 = P.reduce((s, p) => s + p.pos, 0) / P.length, sc = Math.max(1, Math.max(...P.map(p => Math.abs(p.pos - x0))));
  // Normalgleichungen für y = A u² + B u + C mit u = (x − x0)/sc, Gewicht 1/HFR² (Ausreißer weit vom Fokus zählen weniger)
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], v = [0, 0, 0];
  for (const p of P) { const u = (p.pos - x0) / sc, y = p.hfr * p.hfr, wt = 1 / y, f = [u * u, u, 1]; for (let i = 0; i < 3; i++) { v[i] += wt * f[i] * y; for (let j = 0; j < 3; j++) M[i][j] += wt * f[i] * f[j]; } }
  const det3 = m => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const D = det3(M); if (!(Math.abs(D) > 1e-12)) return { ok: false, reason: 'Kurve nicht bestimmbar' };
  const sol = [0, 1, 2].map(k => det3(M.map((r, i) => r.map((c, j) => (j === k ? v[i] : c)))) / D), [A, B, C] = sol;
  if (!(A > 0)) return { ok: false, reason: 'Keine V-Kurve – Schrittweite vergrößern oder Startpunkt näher am Fokus' };
  const uc = -B / (2 * A), best = x0 + uc * sc, minHfr = Math.sqrt(Math.max(1e-6, C - B * B / (4 * A)));
  const ys = P.map(p => p.hfr * p.hfr), ym = ys.reduce((s, y) => s + y, 0) / ys.length;
  let ssr = 0, sst = 0; P.forEach((p, i) => { const u = (p.pos - x0) / sc; ssr += (ys[i] - (A * u * u + B * u + C)) ** 2; sst += (ys[i] - ym) ** 2; });
  const r2 = sst > 0 ? 1 - ssr / sst : 0, lo = Math.min(...P.map(p => p.pos)), hi = Math.max(...P.map(p => p.pos));
  const inside = best >= lo && best <= hi;
  return { ok: inside && r2 > 0.8, best: Math.round(best), hfr: minHfr, r2, inside, reason: !inside ? 'Fokus liegt außerhalb der gemessenen Positionen' : r2 <= 0.8 ? 'Messpunkte streuen zu stark' : '' };
}
function focusPositions(center, step, n) { const k = Math.max(5, n | 0), h = (k - 1) / 2; return Array.from({ length: k }, (_, i) => Math.round(center + (i - h) * step)); }

// ---------- Sequenzen ----------
// Plan: [{ filter, exposure, count, binning, gain, type }] → einzelne Aufnahmen in Reihenfolge (gruppiert oder abwechselnd)
function expandSequence(plan, opts = {}) {
  const rows = (plan || []).filter(r => r && r.count > 0 && r.exposure > 0).map(r => ({ ...r, count: Math.min(9999, r.count | 0) }));
  const out = [];
  // abwechselnd nur bei Lights; Kalibrierbilder (Dark, Flat, Bias) folgen danach in ihrer Reihenfolge
  const isLight = r => !r.type || r.type === 'Light';
  if (opts.alternate) {
    const lights = rows.filter(isLight), left = lights.map(r => r.count);
    while (left.some(n => n > 0)) lights.forEach((r, i) => { if (left[i] > 0) { out.push({ ...r, index: r.count - left[i] + 1 }); left[i]--; } });
    rows.filter(r => !isLight(r)).forEach(r => { for (let i = 1; i <= r.count; i++) out.push({ ...r, index: i }); });
  } else rows.forEach(r => { for (let i = 1; i <= r.count; i++) out.push({ ...r, index: i }); });
  return out;
}
function sequenceDuration(frames, overhead = 2) { return frames.reduce((s, f) => s + f.exposure + overhead, 0); }

// ---------- Adressen ----------
// „host:port“, „[fe80::1]:7624“ oder nur „host“
function capSplitAddr(s, defPort) {
  s = String(s || '').trim();
  const m = /^\[([^\]]+)\](?::(\d{1,5}))?$/.exec(s) || /^([^:\s]+)(?::(\d{1,5}))?$/.exec(s);
  if (m) return [m[1], m[2] ? +m[2] : defPort];
  if (/^[0-9a-f:]+$/i.test(s) && s.includes('::')) return [s, defPort];
  throw new Error(t('Adresse ungültig: {0}', s.slice(0, 60)));
}

// ---------- Koordinaten ----------
function parseSexagesimal(s, isRA) {
  if (typeof s === 'number') return s;
  const t = String(s).trim().replace(/[hdms°'"′″]/gi, ' ').replace(/:/g, ' ').trim();
  if (!t) return NaN;
  const neg = /^[-−–]/.test(t), p = t.replace(/^[+\-−–]\s*/, '').split(/\s+/).map(Number);
  if (p.some(x => !Number.isFinite(x))) return NaN;
  const v = (p[0] || 0) + (p[1] || 0) / 60 + (p[2] || 0) / 3600, r = neg ? -v : v;
  return isRA ? (r >= 0 && r < 24 ? r : NaN) : (r >= -90 && r <= 90 ? r : NaN);
}
function formatSexagesimal(v, isRA) {
  if (!Number.isFinite(v)) return '–';
  // zuerst auf die kleinste angezeigte Einheit runden, dann zerlegen – sonst entstehen „60.0s“ und „60″“
  const u = isRA ? 10 : 1; let k = Math.round(Math.abs(v) * 3600 * u); if (isRA) k %= 24 * 3600 * u;
  const neg = v < 0 && k > 0, d = Math.floor(k / (3600 * u)), m = Math.floor(k / (60 * u)) % 60, s = (k % (60 * u)) / u;
  const p2 = n => String(n).padStart(2, '0'), ss = isRA ? s.toFixed(1).padStart(4, '0') : p2(s);
  return isRA ? `${p2(d)}h ${p2(m)}m ${ss}s` : `${neg ? '−' : '+'}${p2(d)}° ${p2(m)}′ ${ss}″`;
}

// ---------- Live-Stacking ----------
// Jedes neue Bild wird auf das erste registriert (Sterne, Dreiecke) und gemittelt; Bilder ohne Treffer werden übersprungen
class LiveStack {
  constructor(opts = {}) { this.opts = { model: 'similarity', sensitivity: 6, ...opts }; this.reset(); }
  reset() { this.ref = null; this.sum = null; this.cnt = null; this.n = 0; this.skipped = 0; this.w = 0; this.h = 0; this.nc = 0; }
  async add(img, job = NOJOB) {
    const L = luminanceOf(img), st = detectStars(L, img.w, img.h, { maxStars: 300, sensitivity: this.opts.sensitivity });
    let aligned = img, info = { dx: 0, dy: 0, rotation: 0, matches: st.length };
    if (!this.ref) {
      if (st.length < 6) { this.skipped++; return { ok: false, reason: 'Zu wenige Sterne im ersten Bild' }; }
      this.ref = st; this.w = img.w; this.h = img.h; this.nc = img.nc;
      this.sum = Array.from({ length: img.nc }, () => new Float32Array(img.w * img.h)); this.cnt = new Float32Array(img.w * img.h);
    } else {
      if (img.w !== this.w || img.h !== this.h || img.nc !== this.nc) { this.skipped++; return { ok: false, reason: 'Bildgröße passt nicht zum Stapel' }; }
      let m; try { m = matchStarSets(this.ref, st, { model: this.opts.model, tolerance: 2.5 }); } catch (e) { this.skipped++; return { ok: false, reason: e.message }; }
      if (!m || m.matches < 6) { this.skipped++; return { ok: false, reason: 'Keine passenden Sterne' }; }
      aligned = await warpAffine(img, m.T, this.w, this.h, 'bilinear', NaN, job);
      info = { dx: m.dx, dy: m.dy, rotation: m.rotation, matches: m.matches };
    }
    const n = this.w * this.h;
    for (let i = 0; i < n; i++) {
      let ok = true; for (let c = 0; c < this.nc; c++) if (!(aligned.ch[c][i] === aligned.ch[c][i])) { ok = false; break; }
      if (!ok) continue;
      for (let c = 0; c < this.nc; c++) this.sum[c][i] += aligned.ch[c][i];
      this.cnt[i]++;
    }
    this.n++;
    return { ok: true, ...info };
  }
  image() {
    if (!this.sum) return null;
    const out = new Img(this.w, this.h, this.nc);
    for (let c = 0; c < this.nc; c++) for (let i = 0; i < out.n; i++) out.ch[c][i] = this.cnt[i] > 0 ? this.sum[c][i] / this.cnt[i] : 0;
    return out;
  }
}

// ---------- FITS-Kopf einer Aufnahme ----------
function captureFitsCards(o) {
  const c = [];
  const add = (k, v, cm) => { if (v !== undefined && v !== null && v !== '' && !(typeof v === 'number' && !Number.isFinite(v))) c.push({ k, v, c: cm }); };
  add('IMAGETYP', o.type || 'Light', 'Art der Aufnahme'); add('EXPTIME', o.exposure, 'Belichtungszeit [s]'); add('DATE-OBS', o.date, 'Beginn der Belichtung (UTC)');
  add('INSTRUME', o.camera, 'Kamera'); add('GAIN', o.gain, 'Verstärkung'); add('OFFSET', o.offset, 'Offset'); add('CCD-TEMP', o.temp, 'Sensortemperatur [°C]');
  add('XBINNING', o.bin, 'Binning'); add('YBINNING', o.bin, 'Binning'); add('FILTER', o.filter, 'Filter'); add('FOCPOS', o.focus, 'Fokussiererposition');
  add('TELESCOP', o.mount, 'Montierung'); add('OBJCTRA', Number.isFinite(o.ra) ? formatSexagesimal(o.ra, true).replace(/[hms]/g, '').trim().replace(/\s+/g, ' ') : null, 'Rektaszension (Montierung)');
  add('OBJCTDEC', Number.isFinite(o.dec) ? formatSexagesimal(o.dec, false).replace(/[°′″]/g, '').replace('−', '-').trim().replace(/\s+/g, ' ') : null, 'Deklination (Montierung)');
  add('RA', Number.isFinite(o.ra) ? o.ra * 15 : null, 'Rektaszension [Grad]'); add('DEC', o.dec, 'Deklination [Grad]');
  add('EQUINOX', Number.isFinite(o.ra) && o.j2000 ? 2000 : null, 'Koordinaten J2000');
  add('XPIXSZ', o.pixel, 'Pixelgröße [µm] (mit Binning)'); add('FOCALLEN', o.focal, 'Brennweite [mm]');
  add('BAYERPAT', o.bayer, 'Farbmatrix'); add('OBJECT', o.object, 'Objekt'); add('SWCREATE', o.software, 'Aufnahmeprogramm');
  return c;
}
// ---------- Flats: Belichtung für einen Ziel-Mittelwert finden ----------
// samples: [{ e: Belichtung [s], m: Median 0…1 }]. Gesättigte Proben (≥ 0,95) zählen nicht für die Gerade.
function flatExposureNext(samples, target = 0.5, min = 0.001, max = 60) {
  const lim = e => Math.min(max, Math.max(min, e));
  const last = samples[samples.length - 1]; if (!last) return lim(1);
  const okS = samples.filter(s => s.m < 0.95 && s.m > 0);
  if (!okS.length) return lim(last.e / (last.m >= 0.95 ? 4 : 0.25));
  const b2 = okS[okS.length - 1], b1 = okS.slice(0, -1).reverse().find(s => Math.abs(s.e - b2.e) > 1e-6);
  if (b1) { const k = (b2.m - b1.m) / (b2.e - b1.e); if (k > 0) { const off = b2.m - k * b2.e, e = (target - off) / k; if (e > 0) return lim(e); } }
  return lim(b2.e * target / b2.m);
}
const flatExposureOk = (m, target = 0.5, tol = 0.1) => Math.abs(m - target) <= tol * target;
// Median eines Bildes (Stichprobe, alle Kanäle), Werte 0…1
function imageMedian(img, maxN = 200000) {
  const step = Math.max(1, Math.floor(img.n * img.nc / maxN)), a = [];
  for (let c = 0; c < img.nc; c++) for (let i = 0; i < img.n; i += step) a.push(img.ch[c][i]);
  a.sort((x, y) => x - y); return a.length ? a[a.length >> 1] : 0;
}

// ---------- Dithern über die Montierung (Pulsführung) ----------
// Bildmaßstab ["/px] aus Pixelgröße [µm] und Brennweite [mm]
const pixelScale = (pixelUm, focalMm) => (pixelUm > 0 && focalMm > 0 ? 206.265 * pixelUm / focalMm : NaN);
// zufälliger Versatz: Richtung beliebig, Länge 50–100 % der Stärke
function ditherOffset(rnd, amp) { const a = rnd() * 2 * Math.PI, r = amp * (0.5 + 0.5 * rnd()); return [r * Math.cos(a), r * Math.sin(a)]; }
// Versatz in Pixeln → Pulse nach ASCOM (0 Nord, 1 Süd, 2 Ost, 3 West); rateRA/rateDec in Grad/s
function ditherPulses(dx, dy, scale, rateRA, rateDec) {
  const ms = (px, rate) => Math.min(10000, Math.round(Math.abs(px) * scale / (rate * 3600) * 1000)), out = [];
  if (!(scale > 0 && rateRA > 0 && rateDec > 0)) return out;
  if (Math.abs(dx) > 0.05) out.push({ dir: dx > 0 ? 2 : 3, ms: ms(dx, rateRA) });
  if (Math.abs(dy) > 0.05) out.push({ dir: dy > 0 ? 1 : 0, ms: ms(dy, rateDec) });
  return out.filter(p => p.ms > 0);
}

// Sensortyp (Alpaca SensorType 2 = RGGB-Farbsensor) und Bayer-Versatz → Muster
function alpacaBayerPattern(sensorType, offX = 0, offY = 0) { return sensorType === 2 ? bayerShift('RGGB', offX | 0, offY | 0) : null; }
