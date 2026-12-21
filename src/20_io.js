// =====================================================================
//  Datei-Ein-/Ausgabe: FITS, XISF, TIFF, PNG (8/16 Bit), ZIP, Debayer
// =====================================================================

const te = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null;
const td = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null;
function asciiOf(u8, off, len) { let s = ''; for (let i = 0; i < len; i++) s += String.fromCharCode(u8[off + i]); return s; }

// maxOut > 0: Abbruch, sobald die entpackten Daten größer werden (Schutz vor „Zip-Bomben“ in manipulierten Dateien)
async function inflateBytes(u8, format = 'deflate', maxOut = 0) {
  if (typeof DecompressionStream === 'undefined') throw new Error('Dekompression wird von diesem Browser nicht unterstützt');
  const stream = new Blob([u8]).stream().pipeThrough(new DecompressionStream(format));
  const rd = stream.getReader(), parts = []; let n = 0;
  for (;;) {
    let r;
    // Der Dekoder meldet beschädigte Daten als TypeError ohne verständlichen Text → eigene Meldung
    try { r = await rd.read(); } catch (e) { throw new Error('Komprimierte Daten beschädigt – Datei defekt?'); }
    if (r.done) break;
    n += r.value.length;
    if (maxOut > 0 && n > maxOut) { try { await rd.cancel(); } catch (e) { /* egal */ } throw new Error('Entpackte Daten größer als im Dateikopf angegeben – Datei beschädigt?'); }
    parts.push(r.value);
  }
  if (parts.length === 1 && parts[0].byteOffset === 0 && parts[0].byteLength === parts[0].buffer.byteLength) return parts[0];
  const out = new Uint8Array(n); let o = 0; for (const q of parts) { out.set(q, o); o += q.length; }
  return out;
}
// Bildgröße aus einem Dateikopf prüfen, bevor Speicher reserviert wird (manipulierte oder beschädigte Dateien)
const MAX_IMG_SIDE = 100000, MAX_IMG_PIXELS = 6e8;
function checkImageDims(w, h, fmt) {
  const tr = (k, ...a) => (typeof t === 'function' ? t(k, ...a) : k.replace(/\{(\d)\}/g, (_, i) => a[i]));
  if (!(Number.isInteger(w) && Number.isInteger(h) && w > 0 && h > 0)) throw new Error(tr('{0}: ungültige Bildgröße', fmt));
  if (w > MAX_IMG_SIDE || h > MAX_IMG_SIDE || w * h > MAX_IMG_PIXELS) throw new Error(tr('{0}: Bild zu groß ({1} × {2} Pixel)', fmt, w, h));
}
async function deflateBytes(u8, format = 'deflate') {
  if (typeof CompressionStream === 'undefined') throw new Error('Kompression wird von diesem Browser nicht unterstützt');
  const stream = new Blob([u8]).stream().pipeThrough(new CompressionStream(format));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

// ---------- Geometrie-Helfer ----------
function flipV(img) {
  const out = img.blank(), w = img.w, h = img.h;
  for (let c = 0; c < img.nc; c++) for (let y = 0; y < h; y++) out.ch[c].set(img.ch[c].subarray(y * w, y * w + w), (h - 1 - y) * w);
  return out;
}
function flipH(img) {
  const out = img.blank(), w = img.w, h = img.h;
  for (let c = 0; c < img.nc; c++) { const s = img.ch[c], d = out.ch[c]; for (let y = 0; y < h; y++) { const o = y * w; for (let x = 0; x < w; x++) d[o + x] = s[o + w - 1 - x]; } }
  return out;
}
function rotate90(img, cw = true) {
  const w = img.w, h = img.h, out = new Img(h, w, img.nc);
  for (let c = 0; c < img.nc; c++) {
    const s = img.ch[c], d = out.ch[c];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (cw) d[x * h + (h - 1 - y)] = s[y * w + x]; else d[(w - 1 - x) * h + y] = s[y * w + x];
    }
  }
  return out;
}
function rotate180(img) {
  const out = img.blank();
  for (let c = 0; c < img.nc; c++) { const s = img.ch[c], d = out.ch[c], n = s.length; for (let i = 0; i < n; i++) d[i] = s[n - 1 - i]; }
  return out;
}

// ---------- FITS ----------
const FITS_STRUCT = new Set(['SIMPLE', 'BITPIX', 'NAXIS', 'NAXIS1', 'NAXIS2', 'NAXIS3', 'NAXIS4', 'EXTEND', 'BZERO', 'BSCALE', 'END',
  'XTENSION', 'PCOUNT', 'GCOUNT', 'ROWORDER', 'CHECKSUM', 'DATASUM', 'BLANK']);
function parseFitsCard(s) {
  const key = s.slice(0, 8).trim();
  if (s.slice(8, 10) !== '= ') return { k: key, v: null, c: s.slice(8).replace(/\s+$/, '') };
  let rest = s.slice(10).replace(/^\s+/, ''), v = null, c = '';
  if (rest[0] === "'") {
    let i = 1, str = '';
    while (i < rest.length) {
      if (rest[i] === "'") { if (rest[i + 1] === "'") { str += "'"; i += 2; continue; } i++; break; }
      str += rest[i++];
    }
    v = str.replace(/\s+$/, '');
    const sl = rest.indexOf('/', i); if (sl >= 0) c = rest.slice(sl + 1).trim();
  } else {
    const sl = rest.indexOf('/'), vs = (sl >= 0 ? rest.slice(0, sl) : rest).trim();
    if (sl >= 0) c = rest.slice(sl + 1).trim();
    if (vs === 'T') v = true; else if (vs === 'F') v = false; else if (vs === '') v = null;
    else { const num = Number(vs.replace(/D/g, 'E')); v = isFinite(num) ? num : vs; }
  }
  return { k: key, v, c };
}
function fitsHeaderAt(u8, off) {
  const cards = []; let pos = off, end = false;
  while (!end) {
    if (pos + 2880 > u8.length) throw new Error('FITS-Header unvollständig');
    for (let i = 0; i < 36; i++) {
      const s = asciiOf(u8, pos + i * 80, 80);
      if (s.slice(0, 8).trim() === 'END') { end = true; break; }
      if (s.trim() === '') continue;
      cards.push(parseFitsCard(s));
    }
    pos += 2880;
  }
  return { cards, dataStart: pos };
}
function fitsKV(cards) { const o = {}; for (const c of cards) if (c.v !== null && !(c.k in o)) o[c.k] = c.v; return o; }
function normalizeFloatData(img, info) {
  let mn = Infinity, mx = -Infinity;
  for (const c of img.ch) for (let i = 0; i < c.length; i++) { const v = c[i]; if (v === v && v !== Infinity && v !== -Infinity) { if (v < mn) mn = v; if (v > mx) mx = v; } }
  img.sanitize();
  if (!(mx > mn)) return;
  if (mx <= 1.0001 && mn >= -0.05) { info.note = null; }
  else if (mn >= -50 && mx <= 65535 * 1.001 && mx > 1.5) { const s = 1 / 65535; for (const c of img.ch) for (let i = 0; i < c.length; i++) c[i] *= s; info.note = 'Gleitkommadaten im Bereich 0…65535 → durch 65535 geteilt'; }
  else { const s = 1 / (mx - mn); for (const c of img.ch) for (let i = 0; i < c.length; i++) c[i] = (c[i] - mn) * s; info.note = `Gleitkommadaten [${fmt(mn, 3)}, ${fmt(mx, 3)}] auf [0,1] reskaliert`; }
  img.clamp01();
}
function bayerFlipRows(pat) { return pat.slice(2, 4) + pat.slice(0, 2); }
function bayerFlipCols(pat) { return pat[1] + pat[0] + pat[3] + pat[2]; }
function bayerShift(pat, dx, dy) { if (dx & 1) pat = bayerFlipCols(pat); if (dy & 1) pat = bayerFlipRows(pat); return pat; }

function decodeFitsData(u8, off, K, cards) {
  const bitpix = K.BITPIX | 0, w = K.NAXIS1 | 0, h = K.NAXIS2 | 0, n3 = (K.NAXIS | 0) >= 3 ? (K.NAXIS3 | 0) : 1;
  const nc = n3 >= 3 ? 3 : 1, bpp = Math.abs(bitpix) / 8, np = w * h;
  checkImageDims(w, h, 'FITS');
  if (![8, 16, 32, 64, -32, -64].includes(bitpix)) throw new Error('FITS: BITPIX ' + bitpix + ' wird nicht unterstützt');
  if (off + np * bpp * nc > u8.length) throw new Error('FITS-Daten unvollständig (Datei abgeschnitten?)');
  const bzero = +K.BZERO || 0, bscale = K.BSCALE === undefined ? 1 : +K.BSCALE;
  const img = new Img(w, h, nc), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), info = { format: 'FITS', bitpix, note: null };
  let lo = 0, hi = 1;
  for (let c = 0; c < nc; c++) {
    const d = img.ch[c], base = off + c * np * bpp;
    switch (bitpix) {
      case 8: for (let i = 0; i < np; i++) d[i] = u8[base + i]; lo = 0; hi = 255; break;
      case 16: for (let i = 0; i < np; i++) { const o = base + 2 * i; d[i] = ((u8[o] << 24) >> 16) | u8[o + 1]; } lo = -32768; hi = 32767; break;
      case 32: for (let i = 0; i < np; i++) d[i] = dv.getInt32(base + 4 * i, false); lo = -2147483648; hi = 2147483647; break;
      case 64: for (let i = 0; i < np; i++) d[i] = Number(dv.getBigInt64(base + 8 * i, false)); lo = -9223372036854775808; hi = 9223372036854775807; break;
      case -32: for (let i = 0; i < np; i++) d[i] = dv.getFloat32(base + 4 * i, false); break;
      case -64: for (let i = 0; i < np; i++) d[i] = dv.getFloat64(base + 8 * i, false); break;
      default: throw new Error('FITS: BITPIX ' + bitpix + ' wird nicht unterstützt');
    }
  }
  if (bitpix > 0) {
    const plo = bzero + bscale * lo, phi = bzero + bscale * hi, sc = 1 / (phi - plo);
    for (const d of img.ch) for (let i = 0; i < np; i++) d[i] = ((bzero + bscale * d[i]) - plo) * sc;
    img.clamp01();
  } else {
    if (bzero !== 0 || bscale !== 1) for (const d of img.ch) for (let i = 0; i < np; i++) d[i] = bzero + bscale * d[i];
    normalizeFloatData(img, info);
  }
  let out = img;
  let pat = typeof K.BAYERPAT === 'string' ? K.BAYERPAT.trim().toUpperCase() : (typeof K.CFAPAT === 'string' ? K.CFAPAT.trim().toUpperCase() : null);
  if (pat && !/^[RGB]{4}$/.test(pat)) pat = null;
  if (pat) pat = bayerShift(pat, K.XBAYROFF | 0, K.YBAYROFF | 0);
  if (String(K.ROWORDER || '').toUpperCase().startsWith('BOTTOM')) {
    out = flipV(img); info.note = (info.note ? info.note + '; ' : '') + 'ROWORDER=BOTTOM-UP → vertikal gespiegelt';
    if (pat && (h % 2 === 0)) pat = bayerFlipRows(pat);
  }
  info.bayer = nc === 1 ? pat : null;
  return { img: out, fits: cards.filter(c => !FITS_STRUCT.has(c.k)), info };
}
function parseFITS(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (asciiOf(u8, 0, 6) !== 'SIMPLE') throw new Error('Keine FITS-Datei');
  let off = 0, primary = null;
  while (off + 2880 <= u8.length) {
    const { cards, dataStart } = fitsHeaderAt(u8, off), K = fitsKV(cards);
    if (!primary) primary = cards;
    if (K.XTENSION === 'BINTABLE' && K.ZIMAGE === true) throw new Error('Tile-komprimierte FITS-Dateien (fpack) werden nicht unterstützt – bitte unkomprimiert speichern');
    const naxis = K.NAXIS | 0;
    if (naxis >= 2 && (off === 0 || String(K.XTENSION).trim() === 'IMAGE')) {
      const all = off === 0 ? cards : [...primary.filter(c => !FITS_STRUCT.has(c.k)), ...cards];
      return decodeFitsData(u8, dataStart, K, all);
    }
    let size = 0;
    if (naxis > 0) { size = Math.abs(K.BITPIX | 0) / 8; for (let i = 1; i <= naxis; i++) size *= (K['NAXIS' + i] | 0); }
    size = (size + (K.PCOUNT | 0)) * ((K.GCOUNT | 0) || 1);
    if (!(size > 0 && Number.isFinite(size))) size = 0; // negative/ungültige Angaben dürfen nicht rückwärts springen (Endlosschleife)
    off = dataStart + Math.ceil(size / 2880) * 2880;
  }
  throw new Error('Keine Bilddaten in der FITS-Datei gefunden');
}
function fitsNumStr(v) {
  if (Number.isInteger(v) && Math.abs(v) < 1e15) return String(v);
  let s = v.toPrecision(12).toUpperCase();
  if (s.includes('E')) { let [m, e] = s.split('E'); if (!m.includes('.')) m += '.'; m = m.replace(/0+$/, ''); if (m.endsWith('.')) m += '0'; s = m + 'E' + e; }
  else if (s.includes('.')) { s = s.replace(/0+$/, ''); if (s.endsWith('.')) s += '0'; }
  return s;
}
function fitsCard(k, v, c) {
  const key = String(k).toUpperCase().slice(0, 8).padEnd(8);
  if (v === null || v === undefined) return (key + (c ? ' ' + String(c) : '')).slice(0, 80).padEnd(80);
  let vs;
  if (typeof v === 'boolean') vs = (v ? 'T' : 'F').padStart(20);
  else if (typeof v === 'number') vs = (Number.isFinite(v) ? fitsNumStr(v) : '').padStart(20); // FITS kennt kein NaN: Wert leer lassen
  else { // höchstens 68 Zeichen zwischen den Anführungszeichen, verdoppelte ' nicht zerschneiden
    let s = ''; for (const ch of String(v)) { const q = ch === "'" ? "''" : ch; if (s.length + q.length > 68) break; s += q; }
    vs = ("'" + s.padEnd(8) + "'").padEnd(20);
  }
  let card = key + '= ' + vs;
  if (c) card += ' / ' + String(c);
  return card.slice(0, 80).padEnd(80);
}
function fitsHistoryCards(lines) {
  const out = [];
  for (const l of lines) { let s = String(l); do { out.push(fitsCard('HISTORY', null, s.slice(0, 71))); s = s.slice(71); } while (s.length); }
  return out;
}
function writeFITS(img, cards = [], bitpix = -32, history = []) {
  const nc = img.nc >= 3 ? 3 : 1, np = img.n, bpp = Math.abs(bitpix) / 8;
  const hdr = [fitsCard('SIMPLE', true, 'Standard FITS'), fitsCard('BITPIX', bitpix, bitpix < 0 ? 'IEEE 32-bit float' : '16-bit Ganzzahl'),
    fitsCard('NAXIS', nc > 1 ? 3 : 2), fitsCard('NAXIS1', img.w, 'Breite'), fitsCard('NAXIS2', img.h, 'Höhe'.replace('ö', 'oe'))];
  if (nc > 1) hdr.push(fitsCard('NAXIS3', nc, 'Kanaele'));
  if (bitpix === 16) { hdr.push(fitsCard('BZERO', 32768, 'Offset fuer vorzeichenlose Daten')); hdr.push(fitsCard('BSCALE', 1)); }
  hdr.push(fitsCard('ROWORDER', 'TOP-DOWN', 'Zeilenreihenfolge'));
  for (const c of cards) {
    if (!c || !c.k || FITS_STRUCT.has(c.k) || c.k === 'SWCREATE' || c.k === 'DATE') continue;
    if (c.k === 'HISTORY' || c.k === 'COMMENT') hdr.push(fitsCard(c.k, null, c.c || ''));
    else hdr.push(fitsCard(c.k, c.v, c.c));
  }
  hdr.push(fitsCard('SWCREATE', APP_NAME + ' ' + APP_VERSION, 'Software'));
  hdr.push(fitsCard('DATE', new Date().toISOString().slice(0, 19), 'Erstellungsdatum UTC'));
  hdr.push(...fitsHistoryCards(history));
  hdr.push('END'.padEnd(80));
  const hdrLen = Math.ceil(hdr.length * 80 / 2880) * 2880, dataLen = np * nc * bpp, dataPad = Math.ceil(dataLen / 2880) * 2880;
  const out = new Uint8Array(hdrLen + dataPad); out.fill(32, 0, hdrLen);
  const hs = hdr.join('');
  for (let i = 0; i < hs.length; i++) { const cc = hs.charCodeAt(i); out[i] = cc < 128 ? cc : 63; }
  const dv = new DataView(out.buffer);
  for (let c = 0; c < nc; c++) {
    const s = img.ch[Math.min(c, img.nc - 1)], base = hdrLen + c * np * bpp;
    if (bitpix === -32) for (let i = 0; i < np; i++) dv.setFloat32(base + 4 * i, s[i], false);
    else for (let i = 0; i < np; i++) dv.setInt16(base + 2 * i, Math.round(clamp01(s[i]) * 65535) - 32768, false);
  }
  return out;
}

// ---------- XISF ----------
const xmlUnesc = s => s.replace(/&#(x[0-9a-f]{1,6}|\d{1,7});/gi, (m, n) => { const c = /^x/i.test(n) ? parseInt(n.slice(1), 16) : +n; return c > 0 && c <= 0x10ffff ? (c === 38 ? '&amp;' : String.fromCodePoint(c)) : m; }).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const xmlEsc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
function xmlAttrs(s) { const o = {}; s.replace(/([\w:]+)\s*=\s*"([^"]*)"/g, (_, k, v) => { o[k] = xmlUnesc(v); return ''; }); return o; }
function fitsValueFromString(s) {
  s = String(s).trim();
  if (s.startsWith("'")) return s.replace(/^'/, '').replace(/'$/, '').replace(/''/g, "'").replace(/\s+$/, '');
  if (s === 'T') return true; if (s === 'F') return false; if (s === '') return null;
  const n = Number(s.replace(/D/g, 'E')); return isFinite(n) ? n : s;
}
function fitsValueToString(v) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'boolean') return v ? 'T' : 'F';
  if (typeof v === 'number') return fitsNumStr(v);
  return "'" + String(v).replace(/'/g, "''") + "'";
}
async function parseXISF(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  if (asciiOf(u8, 0, 8) !== 'XISF0100') throw new Error('Keine XISF-Datei');
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), hlen = dv.getUint32(8, true);
  const xml = td.decode(u8.subarray(16, 16 + hlen));
  const m = xml.match(/<Image\b([^>]*?)(\/?)>/);
  if (!m) throw new Error('XISF: kein Image-Element');
  const at = xmlAttrs(m[1]);
  const geo = (at.geometry || '').split(':').map(Number);
  const w = geo[0], h = geo[1], nch = geo.length > 2 ? geo[geo.length - 1] : 1;
  if (!w || !h) throw new Error('XISF: ungültige Geometrie');
  checkImageDims(w, h, 'XISF');
  if (!(Number.isInteger(nch) && nch > 0 && nch <= 64)) throw new Error('XISF: ungültige Kanalzahl');
  const fmtS = at.sampleFormat || 'UInt16', storage = at.pixelStorage || 'Planar';
  const bps = { UInt8: 1, UInt16: 2, UInt32: 4, Float32: 4, Float64: 8 }[fmtS];
  if (!bps) throw new Error('XISF: Sample-Format ' + fmtS + ' wird nicht unterstützt');
  const endIdx = m[2] === '/' ? m.index + m[0].length : xml.indexOf('</Image>', m.index);
  const body = xml.slice(m.index, endIdx);
  const fits = [];
  body.replace(/<FITSKeyword\b([^>]*?)\/>/g, (_, a) => { const k = xmlAttrs(a); if (k.name && !FITS_STRUCT.has(k.name)) fits.push({ k: k.name, v: k.name === 'HISTORY' || k.name === 'COMMENT' ? null : fitsValueFromString(k.value), c: k.name === 'HISTORY' || k.name === 'COMMENT' ? (k.comment || fitsValueFromString(k.value) || '') : (k.comment || '') }); return ''; });
  let bytes;
  const loc = (at.location || '').split(':');
  if (loc[0] === 'attachment') bytes = u8.subarray(+loc[1], +loc[1] + +loc[2]);
  else {
    const dm = body.match(/<Data\b[^>]*>([\s\S]*?)<\/Data>/);
    if (!dm) throw new Error('XISF: Datenblock nicht gefunden');
    const bin = atob(dm[1].trim()); bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  }
  if (at.compression) {
    const cp = at.compression.split(':'), codec = cp[0];
    if (codec !== 'zlib' && codec !== 'zlib+sh') throw new Error('XISF-Kompression „' + codec + '“ wird nicht unterstützt (nur zlib). Bitte unkomprimiert oder mit zlib speichern.');
    bytes = await inflateBytes(bytes, 'deflate', w * h * nch * (bps || 8) + 4096);
    if (codec.endsWith('+sh')) {
      const isz = Math.min(16, Math.max(1, Math.floor(+cp[2]) || bps)), n = Math.floor(bytes.length / isz), out = new Uint8Array(bytes.length);
      for (let j = 0; j < isz; j++) for (let i = 0; i < n; i++) out[i * isz + j] = bytes[j * n + i];
      out.set(bytes.subarray(n * isz), n * isz); bytes = out;
    }
  }
  if (bytes.length < w * h * nch * bps) throw new Error('XISF-Datenblock zu kurz');
  const np = w * h, nc = nch >= 3 ? 3 : 1, img = new Img(w, h, nc);
  const bdv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rd = { UInt8: o => bytes[o], UInt16: o => bdv.getUint16(o, true), UInt32: o => bdv.getUint32(o, true), Float32: o => bdv.getFloat32(o, true), Float64: o => bdv.getFloat64(o, true) }[fmtS];
  const isFloat = fmtS.startsWith('Float');
  let lo = 0, hi = 1;
  if (!isFloat) hi = { UInt8: 255, UInt16: 65535, UInt32: 4294967295 }[fmtS];
  else if (at.bounds) { const b = at.bounds.split(':').map(Number); if (b.length === 2 && b[1] > b[0]) { lo = b[0]; hi = b[1]; } }
  const sc = 1 / (hi - lo);
  if (bytes.length < np * nch * bps) throw new Error('XISF-Datenblock zu kurz');
  for (let c = 0; c < nc; c++) {
    const d = img.ch[c];
    if (storage === 'Normal') for (let i = 0; i < np; i++) d[i] = (rd((i * nch + c) * bps) - lo) * sc;
    else { const base = c * np * bps; for (let i = 0; i < np; i++) d[i] = (rd(base + i * bps) - lo) * sc; }
  }
  const info = { format: 'XISF', note: null };
  if (isFloat) normalizeFloatData(img, info); else img.clamp01();
  const K = fitsKV(fits);
  let pat = typeof K.BAYERPAT === 'string' ? K.BAYERPAT.trim().toUpperCase() : null;
  const cfaM = xml.match(/<ColorFilterArray\b([^>]*?)\/?>/);
  if (!pat && cfaM) { const ca = xmlAttrs(cfaM[1]); if (ca.pattern && /^[RGB]{4}$/.test(ca.pattern)) pat = ca.pattern; }
  if (pat && !/^[RGB]{4}$/.test(pat)) pat = null;
  info.bayer = nc === 1 ? pat : null;
  return { img, fits, info };
}
function writeXISF(img, cards = [], history = []) {
  const nc = img.nc >= 3 ? 3 : 1, np = img.n, dataSize = np * nc * 4;
  const kws = cards.filter(c => c && c.k && !FITS_STRUCT.has(c.k) && c.k !== 'HISTORY' && c.k !== 'COMMENT')
    .map(c => `<FITSKeyword name="${xmlEsc(c.k)}" value="${xmlEsc(fitsValueToString(c.v))}" comment="${xmlEsc(c.c || '')}"/>`);
  for (const hl of history) kws.push(`<FITSKeyword name="HISTORY" value="" comment="${xmlEsc(hl)}"/>`);
  const iso = new Date().toISOString();
  const makeXml = pos => `<?xml version="1.0" encoding="UTF-8"?>\n<xisf version="1.0" xmlns="http://www.pixinsight.com/xisf" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.pixinsight.com/xisf http://pixinsight.com/xisf/xisf-1.0.xsd">\n<Image geometry="${img.w}:${img.h}:${nc}" sampleFormat="Float32" bounds="0:1" colorSpace="${nc >= 3 ? 'RGB' : 'Gray'}" location="attachment:${pos}:${dataSize}">\n${kws.join('\n')}\n</Image>\n<Metadata>\n<Property id="XISF:CreatorApplication" type="String">${APP_NAME} ${APP_VERSION}</Property>\n<Property id="XISF:CreationTime" type="TimePoint" value="${iso}"/>\n</Metadata>\n</xisf>`;
  let pos = Math.ceil((16 + te.encode(makeXml(0)).length + 32) / 4096) * 4096, xmlBytes;
  for (let it = 0; it < 4; it++) { xmlBytes = te.encode(makeXml(pos)); const need = Math.ceil((16 + xmlBytes.length) / 4096) * 4096; if (need <= pos) break; pos = need; }
  const out = new Uint8Array(pos + dataSize);
  out.set(te.encode('XISF0100'), 0);
  const dv = new DataView(out.buffer); dv.setUint32(8, xmlBytes.length, true); dv.setUint32(12, 0, true);
  out.set(xmlBytes, 16);
  for (let c = 0; c < nc; c++) { const s = img.ch[Math.min(c, img.nc - 1)], base = pos + c * np * 4; for (let i = 0; i < np; i++) dv.setFloat32(base + 4 * i, s[i], true); }
  return out;
}

// ---------- TIFF ----------
function lzwDecode(input, expected) {
  const out = new Uint8Array(expected); let op = 0;
  const prefix = new Int32Array(4096), suffix = new Uint8Array(4096), first = new Uint8Array(4096), len = new Int32Array(4096);
  for (let i = 0; i < 256; i++) { prefix[i] = -1; suffix[i] = i; first[i] = i; len[i] = 1; }
  let codeLen = 9, next = 258, old = -1, bitPos = 0;
  const nbits = input.length * 8;
  const readCode = () => {
    if (bitPos + codeLen > nbits) return 257;
    let v = 0;
    for (let i = 0; i < codeLen; i++) { const b = bitPos + i; v = (v << 1) | ((input[b >> 3] >> (7 - (b & 7))) & 1); }
    bitPos += codeLen; return v;
  };
  const emit = (code) => {
    const L = len[code]; if (op + L > expected) { let c = code; const tmp = []; while (c >= 0) { tmp.push(suffix[c]); c = prefix[c]; } for (let i = tmp.length - 1; i >= 0 && op < expected; i--) out[op++] = tmp[i]; return; }
    let c = code; for (let i = L - 1; i >= 0; i--) { out[op + i] = suffix[c]; c = prefix[c]; } op += L;
  };
  while (op < expected) {
    const code = readCode();
    if (code === 257) break;
    if (code === 256) { codeLen = 9; next = 258; old = -1; continue; }
    if (old === -1) { if (code > 255) break; emit(code); old = code; continue; }
    if (code < next) {
      emit(code);
      if (next < 4096) { prefix[next] = old; suffix[next] = first[code]; first[next] = first[old]; len[next] = len[old] + 1; next++; }
    } else {
      if (next < 4096) { prefix[next] = old; suffix[next] = first[old]; first[next] = first[old]; len[next] = len[old] + 1; next++; }
      emit(next - 1);
    }
    old = code;
    if (next + 1 >= (1 << codeLen) && codeLen < 12) codeLen++;
  }
  return out;
}
function packBitsDecode(input, expected) {
  const out = new Uint8Array(expected); let ip = 0, op = 0;
  while (ip < input.length && op < expected) {
    const n = (input[ip++] << 24) >> 24;
    if (n >= 0) { for (let i = 0; i <= n && op < expected; i++) out[op++] = input[ip++]; }
    else if (n !== -128) { const v = input[ip++]; for (let i = 0; i < 1 - n && op < expected; i++) out[op++] = v; }
  }
  return out;
}
async function parseTIFF(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const le = u8[0] === 0x49;
  const g16 = o => dv.getUint16(o, le), g32 = o => dv.getUint32(o, le);
  if (g16(2) === 43) throw new Error('BigTIFF wird nicht unterstützt');
  if (g16(2) !== 42) throw new Error('Keine gültige TIFF-Datei');
  const ifd = g32(4); if (ifd + 2 > u8.length) throw new Error('Keine gültige TIFF-Datei');
  const n = Math.min(g16(ifd), Math.floor((u8.length - ifd - 2) / 12)), tags = {};
  const TS = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 6: 1, 7: 1, 8: 2, 9: 4, 10: 8, 11: 4, 12: 8, 16: 8 };
  for (let i = 0; i < n; i++) {
    const e = ifd + 2 + i * 12, tag = g16(e), type = g16(e + 2), count = g32(e + 4);
    const sz = (TS[type] || 1) * count, vo = sz <= 4 ? e + 8 : g32(e + 8), vals = [];
    if (!TS[type] || vo + sz > u8.length) continue; // Eintrag zeigt aus der Datei heraus (beschädigt/manipuliert) → überspringen
    for (let k = 0; k < count; k++) {
      switch (type) {
        case 1: case 2: case 7: vals.push(u8[vo + k]); break;
        case 3: vals.push(g16(vo + 2 * k)); break;
        case 4: vals.push(g32(vo + 4 * k)); break;
        case 5: vals.push(g32(vo + 8 * k) / (g32(vo + 8 * k + 4) || 1)); break;
        case 8: vals.push(dv.getInt16(vo + 2 * k, le)); break;
        case 9: vals.push(dv.getInt32(vo + 4 * k, le)); break;
        case 11: vals.push(dv.getFloat32(vo + 4 * k, le)); break;
        case 12: vals.push(dv.getFloat64(vo + 8 * k, le)); break;
        default: vals.push(0);
      }
    }
    tags[tag] = type === 2 ? vals.map(c => String.fromCharCode(c)).join('').replace(/\0+$/, '') : vals;
  }
  const T = (t, d) => (tags[t] !== undefined ? tags[t][0] : d);
  const W = T(256), H = T(257), bps = T(258, 1), spp = T(277, 1), comp = T(259, 1), photo = T(262, 1), planar = T(284, 1), pred = T(317, 1), sfmt = T(339, 1);
  if (![8, 16, 32].includes(bps)) throw new Error('TIFF: ' + bps + ' Bit pro Sample wird nicht unterstützt');
  if (photo === 3) throw new Error('TIFF mit Farbpalette wird nicht unterstützt');
  if (pred === 3) throw new Error('TIFF: Gleitkomma-Prädiktor wird nicht unterstützt');
  checkImageDims(W, H, 'TIFF');
  if (!(Number.isInteger(spp) && spp >= 1 && spp <= 16)) throw new Error('TIFF: ungültige Kanalzahl');
  // Datenmenge plausibel? Verhindert, dass eine winzige Datei riesige Bildpuffer anfordert (Kompression höchstens ~4000:1)
  const maxRatio = comp === 1 ? 2 : comp === 32773 ? 130 : 4200;
  if (u8.length * maxRatio < W * H * spp * (bps / 8)) throw new Error('TIFF-Daten unvollständig (Datei abgeschnitten?)');
  const tiled = tags[322] !== undefined;
  const tw = tiled ? T(322) : W, th = tiled ? T(323) : Math.min(H, T(278, H));
  if (!(tw > 0 && th > 0 && tw <= 65536 && th <= 65536 && tw * th <= 2 ** 26 * (tiled ? 1 : 16))) throw new Error('TIFF: ungültige Kachel- oder Streifengröße');
  const offsets = tiled ? tags[324] : tags[273], counts = tiled ? tags[325] : tags[279];
  if (!offsets) throw new Error('TIFF: keine Bilddaten');
  const spc = planar === 1 ? spp : 1, bytesPS = bps / 8, nc = spp >= 3 ? 3 : 1;
  const across = tiled ? Math.ceil(W / tw) : 1, down = Math.ceil(H / th), perPlane = across * down;
  const img = new Img(W, H, nc);
  const isFloat = sfmt === 3, isSigned = sfmt === 2;
  for (let ci = 0; ci < offsets.length; ci++) {
    const plane = planar === 2 ? Math.floor(ci / perPlane) : 0;
    if (plane >= nc) continue;
    const idx = ci % perPlane, cx = (idx % across) * tw, cy = Math.floor(idx / across) * th;
    const rows = tiled ? th : Math.min(th, H - cy), cw = tiled ? tw : W;
    const expected = cw * rows * spc * bytesPS;
    let data = u8.subarray(offsets[ci], offsets[ci] + (counts ? counts[ci] : expected));
    if (comp === 5) data = lzwDecode(data, expected);
    else if (comp === 8 || comp === 32946) data = await inflateBytes(data, 'deflate', expected + 4096);
    else if (comp === 32773) data = packBitsDecode(data, expected);
    else if (comp !== 1) throw new Error('TIFF-Kompression ' + comp + ' wird nicht unterstützt (unterstützt: keine, LZW, Deflate, PackBits)');
    const ddv = new DataView(data.buffer, data.byteOffset, data.byteLength), ns = cw * rows * spc;
    const smp = new Float64Array(ns);
    for (let i = 0; i < ns && (i + 1) * bytesPS <= data.length; i++) {
      const o = i * bytesPS;
      if (bps === 8) smp[i] = isSigned ? ddv.getInt8(o) : data[o];
      else if (bps === 16) smp[i] = isSigned ? ddv.getInt16(o, le) : ddv.getUint16(o, le);
      else smp[i] = isFloat ? ddv.getFloat32(o, le) : isSigned ? ddv.getInt32(o, le) : ddv.getUint32(o, le);
    }
    if (pred === 2 && !isFloat) {
      const mod = 2 ** bps;
      for (let r = 0; r < rows; r++) { const o = r * cw * spc; for (let i = spc; i < cw * spc; i++) smp[o + i] = (smp[o + i] + smp[o + i - spc]) % mod; }
      // Mit Vorzeichen: Überlauf in den gültigen Bereich zurückholen
      if (isSigned) for (let i = 0; i < ns; i++) { const v = ((smp[i] % mod) + mod) % mod; smp[i] = v >= mod / 2 ? v - mod : v; }
    }
    for (let r = 0; r < rows; r++) {
      const y = cy + r; if (y >= H) break;
      for (let x = 0; x < cw; x++) {
        const X = cx + x; if (X >= W) break;
        for (let s = 0; s < spc; s++) {
          const ch = planar === 2 ? plane : s; if (ch >= nc) continue;
          img.ch[ch][y * W + X] = smp[(r * cw + x) * spc + s];
        }
      }
    }
  }
  const info = { format: 'TIFF', note: null };
  if (isFloat) normalizeFloatData(img, info);
  else {
    const lo = isSigned ? -(2 ** (bps - 1)) : 0, hi = isSigned ? 2 ** (bps - 1) - 1 : 2 ** bps - 1, s = 1 / (hi - lo);
    for (const c of img.ch) for (let i = 0; i < c.length; i++) c[i] = (c[i] - lo) * s;
  }
  if (photo === 0) for (const c of img.ch) for (let i = 0; i < c.length; i++) c[i] = 1 - c[i];
  return { img: img.clamp01(), fits: [], info };
}
function writeTIFF(img, bits = 16) {
  const W = img.w, H = img.h, spp = img.nc >= 3 ? 3 : 1, bytesPS = bits / 8, dataSize = W * H * spp * bytesPS;
  const entries = []; // [tag, type, count, valueOrArray]
  const soft = APP_NAME + ' ' + APP_VERSION + '\0';
  entries.push([256, 4, 1, [W]], [257, 4, 1, [H]], [258, 3, spp, Array(spp).fill(bits)], [259, 3, 1, [1]], [262, 3, 1, [spp === 3 ? 2 : 1]],
    [273, 4, 1, [0]], [277, 3, 1, [spp]], [278, 4, 1, [H]], [279, 4, 1, [dataSize]], [282, 5, 1, [72]], [283, 5, 1, [72]], [284, 3, 1, [1]],
    [296, 3, 1, [2]], [305, 2, soft.length, soft], [339, 3, spp, Array(spp).fill(bits === 32 ? 3 : 1)]);
  entries.sort((a, b) => a[0] - b[0]);
  const ifdOff = 8, ifdSize = 2 + entries.length * 12 + 4;
  let extra = ifdOff + ifdSize; const extraBlocks = [];
  const TS = { 2: 1, 3: 2, 4: 4, 5: 8 };
  for (const e of entries) { const sz = TS[e[1]] * e[2]; if (sz > 4) { e.push(extra); extraBlocks.push(e); extra += sz + (sz & 1); } }
  const dataOff = Math.ceil(extra / 8) * 8;
  entries.find(e => e[0] === 273)[3] = [dataOff];
  const out = new Uint8Array(dataOff + dataSize), dv = new DataView(out.buffer);
  out[0] = 0x49; out[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, ifdOff, true);
  dv.setUint16(ifdOff, entries.length, true);
  const writeVals = (e, off) => {
    const [, type, count, v] = e;
    for (let k = 0; k < count; k++) {
      if (type === 2) out[off + k] = v.charCodeAt(k);
      else if (type === 3) dv.setUint16(off + 2 * k, v[k], true);
      else if (type === 4) dv.setUint32(off + 4 * k, v[k], true);
      else if (type === 5) { dv.setUint32(off + 8 * k, v[k], true); dv.setUint32(off + 8 * k + 4, 1, true); }
    }
  };
  entries.forEach((e, i) => {
    const o = ifdOff + 2 + i * 12; dv.setUint16(o, e[0], true); dv.setUint16(o + 2, e[1], true); dv.setUint32(o + 4, e[2], true);
    if (e.length > 4) dv.setUint32(o + 8, e[4], true); else writeVals(e, o + 8);
  });
  dv.setUint32(ifdOff + 2 + entries.length * 12, 0, true);
  for (const e of extraBlocks) writeVals(e, e[4]);
  const np = W * H;
  for (let i = 0; i < np; i++) for (let s = 0; s < spp; s++) {
    const v = img.ch[Math.min(s, img.nc - 1)][i], o = dataOff + (i * spp + s) * bytesPS;
    if (bits === 32) dv.setFloat32(o, v, true); else if (bits === 16) dv.setUint16(o, Math.round(clamp01(v) * 65535), true); else out[o] = Math.round(clamp01(v) * 255);
  }
  return out;
}

// ---------- CRC32, PNG, ZIP ----------
const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8, crc = 0) { crc = ~crc >>> 0; for (let i = 0; i < u8.length; i++) crc = CRC_TABLE[(crc ^ u8[i]) & 0xFF] ^ (crc >>> 8); return (~crc) >>> 0; }
async function parsePNG(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (u8[0] !== 0x89 || u8[1] !== 0x50) return null;
  let off = 8, W = 0, H = 0, depth = 0, ctype = 0, inter = 0; const idat = [];
  while (off + 8 <= u8.length) {
    const len = dv.getUint32(off), type = asciiOf(u8, off + 4, 4), data = u8.subarray(off + 8, off + 8 + len);
    if (type === 'IHDR') { W = dv.getUint32(off + 8); H = dv.getUint32(off + 12); depth = u8[off + 16]; ctype = u8[off + 17]; inter = u8[off + 20]; }
    else if (type === 'IDAT') idat.push(data);
    else if (type === 'IEND') break;
    off += 12 + len;
  }
  if (inter !== 0 || ctype === 3 || depth < 8) return null; // Browser-Dekoder übernimmt
  const chans = { 0: 1, 2: 3, 4: 2, 6: 4 }[ctype]; if (!chans || (depth !== 8 && depth !== 16)) return null;
  checkImageDims(W, H, 'PNG');
  const total = idat.reduce((s, d) => s + d.length, 0), comp = new Uint8Array(total); let p = 0; for (const d of idat) { comp.set(d, p); p += d.length; }
  const bpp = chans * depth / 8, stride = W * bpp, cur = new Uint8Array(stride), prev = new Uint8Array(stride);
  const raw = await inflateBytes(comp, 'deflate', (stride + 1) * H + 4096);
  if (raw.length < (stride + 1) * H) throw new Error('PNG-Daten unvollständig (Datei abgeschnitten?)');
  const nc = chans >= 3 ? 3 : 1, img = new Img(W, H, nc), sc = depth === 16 ? 1 / 65535 : 1 / 255;
  for (let y = 0; y < H; y++) {
    const o = y * (stride + 1), ft = raw[o];
    for (let i = 0; i < stride; i++) {
      const x = raw[o + 1 + i], a = i >= bpp ? cur[i - bpp] : 0, b = prev[i], c = i >= bpp ? prev[i - bpp] : 0;
      let v;
      switch (ft) {
        case 0: v = x; break; case 1: v = x + a; break; case 2: v = x + b; break; case 3: v = x + ((a + b) >> 1); break;
        case 4: { const pp = a + b - c, pa = Math.abs(pp - a), pb = Math.abs(pp - b), pc = Math.abs(pp - c); v = x + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c); break; }
        default: v = x;
      }
      cur[i] = v & 255;
    }
    for (let xI = 0; xI < W; xI++) for (let c = 0; c < nc; c++) {
      const si = xI * bpp + c * (depth / 8);
      img.ch[c][y * W + xI] = (depth === 16 ? (cur[si] << 8 | cur[si + 1]) : cur[si]) * sc;
    }
    prev.set(cur);
  }
  return { img, fits: [], info: { format: 'PNG', bitDepth: depth, note: null } };
}
function pngChunk(type, data) {
  const out = new Uint8Array(12 + data.length), dv = new DataView(out.buffer);
  dv.setUint32(0, data.length); for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8); dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
async function writePNG(img, bits = 16) {
  const W = img.w, H = img.h, ch = img.nc >= 3 ? 3 : 1, bpp = ch * bits / 8, stride = W * bpp;
  const raw = new Uint8Array((stride + 1) * H), row = new Uint8Array(stride);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) for (let c = 0; c < ch; c++) {
      const v = clamp01(img.ch[Math.min(c, img.nc - 1)][y * W + x]);
      if (bits === 16) { const q = Math.round(v * 65535), o = x * bpp + c * 2; row[o] = q >> 8; row[o + 1] = q & 255; }
      else row[x * bpp + c] = Math.round(v * 255);
    }
    const o = y * (stride + 1); raw[o] = 1; // Filter „Sub“
    for (let i = 0; i < stride; i++) raw[o + 1 + i] = (row[i] - (i >= bpp ? row[i - bpp] : 0)) & 255;
  }
  const ihdr = new Uint8Array(13), hv = new DataView(ihdr.buffer);
  hv.setUint32(0, W); hv.setUint32(4, H); ihdr[8] = bits; ihdr[9] = ch === 3 ? 2 : 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const z = await deflateBytes(raw, 'deflate');
  const parts = [new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), pngChunk('IHDR', ihdr), pngChunk('IDAT', z), pngChunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let p = 0; for (const q of parts) { out.set(q, p); p += q.length; }
  return out;
}
function makeZip(files) { // Methode „stored“, UTF-8-Dateinamen
  const d = new Date(), dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  const locals = [], centrals = []; let offset = 0;
  for (const f of files) {
    const name = te.encode(f.name), crc = crc32(f.data), size = f.data.length;
    const lh = new Uint8Array(30 + name.length), lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true); lv.setUint16(8, 0, true);
    lv.setUint16(10, dosTime, true); lv.setUint16(12, dosDate, true); lv.setUint32(14, crc, true); lv.setUint32(18, size, true); lv.setUint32(22, size, true);
    lv.setUint16(26, name.length, true); lv.setUint16(28, 0, true); lh.set(name, 30);
    const ch = new Uint8Array(46 + name.length), cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true); cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true);
    cv.setUint16(12, dosTime, true); cv.setUint16(14, dosDate, true); cv.setUint32(16, crc, true); cv.setUint32(20, size, true); cv.setUint32(24, size, true);
    cv.setUint16(28, name.length, true); cv.setUint32(42, offset, true); ch.set(name, 46);
    locals.push(lh, f.data); centrals.push(ch); offset += lh.length + size;
  }
  const cdSize = centrals.reduce((s, c) => s + c.length, 0), end = new Uint8Array(22), ev = new DataView(end.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, files.length, true); ev.setUint16(10, files.length, true); ev.setUint32(12, cdSize, true); ev.setUint32(16, offset, true);
  return new Blob([...locals, ...centrals, end], { type: 'application/zip' });
}

// ---------- Debayer ----------
function cfaColorIndex(pat, x, y) { return 'RGB'.indexOf(pat[(y & 1) * 2 + (x & 1)]); }
function debayer(mono, pat = 'RGGB', method = 'bilinear') {
  pat = (pat || 'RGGB').toUpperCase();
  const w = mono.w, h = mono.h, s = mono.ch[0];
  if (method === 'superpixel') {
    const nw = w >> 1, nh = h >> 1, out = new Img(nw, nh, 3);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      const acc = [0, 0, 0], cnt = [0, 0, 0];
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const c = cfaColorIndex(pat, i, j); acc[c] += s[(2 * y + j) * w + 2 * x + i]; cnt[c]++; }
      for (let c = 0; c < 3; c++) out.ch[c][y * nw + x] = cnt[c] ? acc[c] / cnt[c] : 0;
    }
    return out;
  }
  const out = new Img(w, h, 3);
  // Für jede der 4 CFA-Positionen und jeden Kanal: Liste der 3×3-Nachbarn mit dieser Farbe
  const tab = [];
  for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) {
    const per = [[], [], []];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) per[cfaColorIndex(pat, px + dx + 2, py + dy + 2)].push([dx, dy]);
    for (let c = 0; c < 3; c++) {
      const self = per[c].find(o => o[0] === 0 && o[1] === 0);
      if (self) per[c] = [[0, 0]];
      else if (c === 1 || per[c].length === 4) { /* Kreuz oder Diagonale */ }
    }
    tab.push(per);
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const per = tab[(y & 1) * 2 + (x & 1)], o = y * w + x;
    for (let c = 0; c < 3; c++) {
      const offs = per[c]; let acc = 0;
      for (let k = 0; k < offs.length; k++) { const xx = mirrorIdx(x + offs[k][0], w), yy = mirrorIdx(y + offs[k][1], h); acc += s[yy * w + xx]; }
      out.ch[c][o] = offs.length ? acc / offs.length : 0; // Muster ohne diese Farbe
    }
  }
  return out;
}
