// =====================================================================
//  Projektdatei (.sidera): alle offenen Bilder mit Verlauf (Prozess + Parameter je Schritt), STF, Maske,
//  Vorschau-Rechteck, FITS-Kopf. Gespeichert werden je Bild der Ausgangszustand und der aktuelle Zustand
//  (auf Wunsch nur der aktuelle); Zwischenstände rechnet der Verlauf bei Bedarf aus den Parametern nach.
//  Aufbau: "SIDERAPJ" · Version (uint32 LE) · Länge des Kopfes (uint32 LE) · Kopf (JSON, UTF-8, aufgefüllt
//  auf 4 Byte) · Bilddaten (Float32 little-endian, Kanal für Kanal; Positionen stehen im Kopf).
//  Ohne DOM: Kopf bauen/prüfen. Lesen und Schreiben der Datei: 83p_ui_project.js.
// =====================================================================
const PROJECT_MAGIC = 'SIDERAPJ', PROJECT_VERSION = 1, PROJECT_PRE = 16;
const PROJECT_MAX_HEAD = 64 << 20, PROJECT_MAX_VIEWS = 400, PROJECT_MAX_HIST = 2000;

// Kopf und Datenteile: views = [{ id, snaps: [[Verlaufsindex, Img] …], hist, hIndex, fits, meta, stf, mask, preview, source, info }]
// (snaps muss den aktuellen Stand hIndex enthalten)
// Liefert { head: Uint8Array, parts: [Float32Array …], bytes } – parts liegen in dieser Reihenfolge hinter dem Kopf.
function projectBuild(views, o = {}) {
  const parts = [], at = new Map(); let off = 0;
  const put = img => { // dasselbe Bild nur einmal speichern
    if (at.has(img)) return at.get(img);
    const r = { off, w: img.w, h: img.h, nc: img.nc };
    for (const c of img.ch) { parts.push(c); off += c.length * 4; }
    at.set(img, r); return r;
  };
  const vs = views.map(v => {
    const snaps = (v.snaps || []).map(([k, img]) => Object.assign({ k }, put(img)));
    const hist = (v.hist || []).map(e => ({ label: String(e.label || ''), proc: e.proc || null, params: e.params || null, mask: e.mask ? { id: e.mask.id, inverted: !!e.mask.inverted } : null, stf: e.stf || null, time: e.time || 0 }));
    return { id: v.id, snaps, hist, hIndex: v.hIndex | 0, fits: v.fits || [], meta: v.meta || {}, stf: v.stf || null, mask: v.mask || null, preview: v.preview || null, source: v.source || '', info: v.info || null };
  });
  const json = JSON.stringify({ app: typeof APP_VERSION !== 'undefined' ? APP_VERSION : '', saved: o.saved || new Date().toISOString(), active: o.active || null, views: vs });
  const jb = new TextEncoder().encode(json), pad = (4 - (jb.length % 4)) % 4;
  const head = new Uint8Array(PROJECT_PRE + jb.length + pad);
  for (let i = 0; i < 8; i++) head[i] = PROJECT_MAGIC.charCodeAt(i);
  const dv = new DataView(head.buffer); dv.setUint32(8, PROJECT_VERSION, true); dv.setUint32(12, jb.length + pad, true);
  head.set(jb, PROJECT_PRE); head.fill(32, PROJECT_PRE + jb.length); // Auffüllen mit Leerzeichen (gültiges JSON)
  return { head, parts, bytes: head.length + off };
}
// Die ersten 16 Byte prüfen → Länge des Kopfes
function projectPrelude(u8) {
  if (!u8 || u8.length < PROJECT_PRE) throw new Error(t('Keine Sidera-Projektdatei'));
  for (let i = 0; i < 8; i++) if (u8[i] !== PROJECT_MAGIC.charCodeAt(i)) throw new Error(t('Keine Sidera-Projektdatei'));
  const dv = new DataView(u8.buffer, u8.byteOffset, PROJECT_PRE), ver = dv.getUint32(8, true), len = dv.getUint32(12, true);
  if (ver < 1 || ver > PROJECT_VERSION) throw new Error(t('Projektdatei aus einer neueren Sidera-Version – bitte Sidera aktualisieren'));
  if (len < 2 || len > PROJECT_MAX_HEAD || len % 4) throw new Error(t('Projektdatei beschädigt'));
  return len;
}
// Kopf lesen und gegen die Dateigröße prüfen (bevor Speicher für Bilder reserviert wird).
// Liefert die Ansichten mit absoluten Datenpositionen (pos) und bereinigtem Verlauf.
function projectParseHead(u8, fileSize) {
  const bad = () => new Error(t('Projektdatei beschädigt'));
  let H;
  try { H = JSON.parse(new TextDecoder().decode(u8)); } catch (e) { throw bad(); }
  if (!H || typeof H !== 'object' || !Array.isArray(H.views) || H.views.length > PROJECT_MAX_VIEWS) throw bad();
  const data0 = PROJECT_PRE + u8.length, isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  const img = d => {
    if (!isObj(d)) throw bad();
    const { w, h, nc, off, k } = d;
    checkImageDims(w, h, 'Projekt');
    if (!Number.isInteger(nc) || nc < 1 || nc > 4 || !Number.isInteger(off) || off < 0 || off % 4 || !Number.isInteger(k) || k < 0) throw bad();
    const pos = data0 + off, len = w * h * nc * 4;
    if (pos + len > fileSize) throw new Error(t('Projektdatei unvollständig'));
    return { k, w, h, nc, pos };
  };
  const views = H.views.map(v => {
    if (!isObj(v) || !Array.isArray(v.snaps) || !v.snaps.length) throw bad();
    let hist = (Array.isArray(v.hist) ? v.hist : []).slice(0, PROJECT_MAX_HIST).map(e => {
      if (!isObj(e)) e = {};
      const proc = typeof e.proc === 'string' && PROCS[procCanon(e.proc)] ? procCanon(e.proc) : null;
      let params = null;
      if (proc) { try { params = procParamsMerged(proc, isObj(e.params) ? e.params : {}); } catch (x) { params = null; } }
      const mask = isObj(e.mask) && typeof e.mask.id === 'string' ? { id: e.mask.id, inverted: !!e.mask.inverted } : null;
      return { label: typeof e.label === 'string' ? e.label.slice(0, 200) : '', proc: params ? proc : null, params, mask, stf: projectStf(e.stf), time: Number.isFinite(e.time) ? e.time : 0 };
    });
    if (!hist.length) hist = [{ label: '', proc: null, params: null, mask: null, stf: null, time: 0 }];
    const snaps = v.snaps.slice(0, hist.length).map(img).filter(s => s.k < hist.length);
    const hIndex = Number.isInteger(v.hIndex) && v.hIndex >= 0 && v.hIndex < hist.length ? v.hIndex : -1;
    if (!snaps.some(s => s.k === hIndex)) throw bad(); // aktueller Stand muss gespeichert sein
    const stf = projectStf(v.stf);
    const mask = isObj(v.mask) && typeof v.mask.id === 'string' ? { id: v.mask.id, inverted: !!v.mask.inverted } : null;
    const pv = isObj(v.preview) && ['x', 'y', 'w', 'h'].every(k => Number.isFinite(v.preview[k])) ? { x: v.preview.x, y: v.preview.y, w: v.preview.w, h: v.preview.h } : null;
    const fits = Array.isArray(v.fits) ? v.fits.filter(c => isObj(c) && typeof c.k === 'string' && c.k).slice(0, 5000).map(projectCard) : [];
    return { id: typeof v.id === 'string' && v.id ? v.id.slice(0, 120) : 'Bild', snaps, hist, hIndex, stf, mask, preview: pv, fits,
      meta: isObj(v.meta) ? projectClean(v.meta) : {}, source: typeof v.source === 'string' ? v.source.slice(0, 300) : '', info: isObj(v.info) ? projectClean(v.info) : null };
  });
  return { app: typeof H.app === 'string' ? H.app : '', saved: typeof H.saved === 'string' ? H.saved : '', active: typeof H.active === 'string' ? H.active : null, views };
}
// FITS-Karte { k: Schlüssel, v: Wert (Zahl, Text, Wahrheitswert oder null), c: Kommentar }
function projectCard(c) {
  const v = c.v;
  return { k: c.k.slice(0, 80), v: v === null || v === undefined ? null : typeof v === 'number' ? (Number.isFinite(v) ? v : null) : typeof v === 'boolean' ? v : String(v).slice(0, 200),
    c: typeof c.c === 'string' ? c.c.slice(0, 200) : '' };
}
// Einfache Daten aus der Datei übernehmen: ohne __proto__/constructor/prototype, begrenzte Tiefe
function projectClean(x, depth = 0) {
  if (x === null || typeof x !== 'object') return typeof x === 'string' ? x.slice(0, 2000) : typeof x === 'function' ? null : x;
  if (depth > 8) return null;
  if (Array.isArray(x)) return x.slice(0, 10000).map(y => projectClean(y, depth + 1));
  const o = {};
  for (const k of Object.keys(x)) if (!BAD_PARAM_KEYS.has(k)) o[k] = projectClean(x[k], depth + 1);
  return o;
}
// STF-Einstellung prüfen (Zahlen 0…1)
function projectStf(s) {
  if (!s || typeof s !== 'object' || !Array.isArray(s.ch) || s.ch.length !== 3) return null;
  const ch = s.ch.map(c => ({ c0: clamp01(+c.c0 || 0), m: clamp(+c.m || 0.5, 1e-6, 0.999999), c1: clamp01(c.c1 === undefined ? 1 : +c.c1) }));
  return { enabled: !!s.enabled, linked: s.linked !== false, ch };
}
// Bilddaten aus einem Puffer (Kanal für Kanal ab pos) – für Tests und kleine Dateien
function projectImgFrom(buf, d) {
  const n = d.w * d.h, out = new Img(d.w, d.h, d.nc);
  for (let c = 0; c < d.nc; c++) out.ch[c] = new Float32Array(buf.slice(d.pos + c * n * 4, d.pos + (c + 1) * n * 4));
  return out;
}
