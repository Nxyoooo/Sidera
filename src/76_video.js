// =====================================================================
//  Planetenvideos: SER, unkomprimiertes AVI, Browser-Videos (MP4/WebM/MOV)
//  und Bildfolgen – Bild für Bild gelesen, ohne die Datei ganz zu laden
// =====================================================================
const VIDEO_SOURCES = new Map(); let _videoSeq = 0;
const VIDEO_EXT = /\.(ser|avi|mp4|m4v|mov|webm|mkv|ogv)$/i;
function registerVideo(src) {
  src.id = 'video' + (++_videoSeq); VIDEO_SOURCES.set(src.id, src);
  if (typeof refreshVideoWidgets === 'function') refreshVideoWidgets();
  return src;
}
const readBytes = async (file, off, len) => new Uint8Array(await file.slice(off, off + len).arrayBuffer());
const ascii4 = (u8, o) => String.fromCharCode(u8[o], u8[o + 1], u8[o + 2], u8[o + 3]);
// Kennung „Video“ für die Anzeige
function videoLabel(src) { return `${src.name} · ${src.frames} Frames · ${src.w}×${src.h}${src.bayer ? ' ' + src.bayer : src.nc > 1 ? ' RGB' : ''}${src.depth ? ' · ' + src.depth + ' Bit' : ''}`; }

// ---------- SER (Lucam-Recorder-Format, Standard bei Planetenkameras) ----------
const SER_BAYER = { 8: 'RGGB', 9: 'GRBG', 10: 'GBRG', 11: 'BGGR' };
async function openSER(file) {
  if (file.size < 178) throw new Error('SER-Datei zu kurz');
  const h = await readBytes(file, 0, 178), dv = new DataView(h.buffer);
  const sig = String.fromCharCode(...h.subarray(0, 14));
  if (!/^LUCAM-RECORDER/.test(sig)) throw new Error('Keine SER-Datei');
  const colorId = dv.getInt32(18, true), leFlag = dv.getInt32(22, true), w = dv.getInt32(26, true), hh = dv.getInt32(30, true), depth = dv.getInt32(34, true);
  let frames = dv.getInt32(38, true);
  const txt = (o, n) => String.fromCharCode(...h.subarray(o, o + n)).replace(/\0[\s\S]*$/, '').trim();
  if (!(w > 0 && hh > 0 && depth > 0 && depth <= 16)) throw new Error('SER: ungültige Bildgröße oder Bittiefe');
  checkImageDims(w, hh, 'SER');
  const planes = colorId >= 100 ? 3 : 1, bpp = depth > 8 ? 2 : 1, fb = w * hh * planes * bpp;
  frames = Math.max(0, Math.min(frames, Math.floor((file.size - 178) / fb)));
  if (!frames) throw new Error('SER: keine vollständigen Frames gefunden');
  let times = null;
  const tOff = 178 + frames * fb;
  if (file.size >= tOff + 8 * frames) {
    const tb = await readBytes(file, tOff, 8 * frames), tv = new DataView(tb.buffer); times = new Float64Array(frames); let ok = true;
    for (let i = 0; i < frames; i++) { const lo = tv.getUint32(8 * i, true), hi = tv.getUint32(8 * i + 4, true), ticks = hi * 4294967296 + lo; times[i] = ticks / 1e4 - 62135596800000; if (!(times[i] > 0)) ok = false; }
    if (!ok) times = null;
  }
  const src = {
    kind: 'SER', file, name: file.name, w, h: hh, nc: planes, depth, frames, times, bayer: SER_BAYER[colorId] || null, bgr: colorId === 101,
    meta: { observer: txt(42, 40), instrument: txt(82, 40), telescope: txt(122, 40) }, little: true, maxVal: (1 << depth) - 1
  };
  if (bpp === 2) {
    // Bytereihenfolge: das Flag wird von Aufnahmeprogrammen uneinheitlich gesetzt → am Bild prüfen (glatter = richtig)
    const raw = await readBytes(file, 178, fb), rough = le => { const v = new DataView(raw.buffer); let s = 0, n = 0, mx = 0; const step = Math.max(1, (w * hh) >> 14);
      for (let i = 0; i + 1 < w * hh * planes; i += step) { const a = v.getUint16(2 * i, le), b = v.getUint16(2 * i + 2, le); s += Math.abs(a - b); n++; if (a > mx) mx = a; } return [s / Math.max(1, n), mx]; };
    const [rl, ml] = rough(true), [rb, mb] = rough(false); src.little = rl <= rb; const mx = src.little ? ml : mb;
    if (mx > src.maxVal) src.maxVal = 65535;
    if (leFlag !== (src.little ? 0 : 1) && leFlag !== (src.little ? 1 : 0)) { /* unbekanntes Flag – Erkennung gilt */ }
  }
  src.read = async i => {
    i = Math.max(0, Math.min(frames - 1, i | 0));
    const b = await readBytes(file, 178 + i * fb, fb), img = new Img(w, hh, planes), n = w * hh, k = 1 / src.maxVal;
    if (bpp === 1) {
      if (planes === 1) { const c = img.ch[0]; for (let p = 0; p < n; p++) c[p] = b[p] * k; }
      else for (let p = 0; p < n; p++) for (let c = 0; c < 3; c++) img.ch[src.bgr ? 2 - c : c][p] = b[3 * p + c] * k;
    } else {
      const v = new DataView(b.buffer), le = src.little;
      if (planes === 1) { const c = img.ch[0]; for (let p = 0; p < n; p++) c[p] = Math.min(1, v.getUint16(2 * p, le) * k); }
      else for (let p = 0; p < n; p++) for (let c = 0; c < 3; c++) img.ch[src.bgr ? 2 - c : c][p] = Math.min(1, v.getUint16(6 * p + 2 * c, le) * k);
    }
    return img;
  };
  return src;
}
// SER schreiben (für den PIPP-artigen Export zentrierter Frames)
function serHeader(w, h, nc, depth, frames, meta = {}, bayer = null) {
  const u8 = new Uint8Array(178), dv = new DataView(u8.buffer), put = (o, s, n) => { for (let i = 0; i < n; i++) u8[o + i] = i < s.length ? s.charCodeAt(i) & 0x7F : 0; };
  put(0, 'LUCAM-RECORDER', 14); dv.setInt32(14, 0, true);
  const cid = nc === 3 ? 100 : bayer ? +Object.keys(SER_BAYER).find(k => SER_BAYER[k] === bayer) : 0;
  dv.setInt32(18, cid, true); dv.setInt32(22, 1, true); dv.setInt32(26, w, true); dv.setInt32(30, h, true); dv.setInt32(34, depth, true); dv.setInt32(38, frames, true);
  put(42, meta.observer || '', 40); put(82, meta.instrument || '', 40); put(122, meta.telescope || 'Sidera', 40);
  return u8;
}
function serFrameBytes(img, depth) {
  const n = img.w * img.h, nc = img.nc, bpp = depth > 8 ? 2 : 1, out = new Uint8Array(n * nc * bpp), mx = (1 << depth) - 1;
  if (bpp === 1) { for (let p = 0; p < n; p++) for (let c = 0; c < nc; c++) out[nc * p + c] = Math.round(clamp01(img.ch[c][p]) * mx); }
  else { const dv = new DataView(out.buffer); for (let p = 0; p < n; p++) for (let c = 0; c < nc; c++) dv.setUint16(2 * (nc * p + c), Math.round(clamp01(img.ch[c][p]) * mx), true); }
  return out;
}

// ---------- Unkomprimiertes AVI (RIFF, auch OpenDML > 1 GB) ----------
async function openAVI(file) {
  const head = await readBytes(file, 0, 12);
  if (ascii4(head, 0) !== 'RIFF' || ascii4(head, 8) !== 'AVI ') throw new Error('Keine AVI-Datei');
  let bih = null, usPerFrame = 0, pal = null, curType = ''; const frames = [];
  const walk = async (start, end, depthLvl) => {
    let p = start;
    while (p + 8 <= end) {
      const hd = await readBytes(file, p, 12), id = ascii4(hd, 0), sz = new DataView(hd.buffer).getUint32(4, true);
      if (id === 'LIST') {
        const typ = ascii4(hd, 8);
        if (typ === 'hdrl' || typ === 'strl') await walk(p + 12, p + 8 + sz, depthLvl + 1);
        else if (typ === 'movi' || typ === 'rec ') await walk(p + 12, p + 8 + sz, depthLvl + 1);
      } else if (id === 'strh') { curType = ascii4(await readBytes(file, p + 8, 4), 0);
      } else if (id === 'avih') { const b = await readBytes(file, p + 8, Math.min(sz, 56)); usPerFrame = new DataView(b.buffer).getUint32(0, true); }
      else if (id === 'strf' && !bih && curType === 'vids') {
        const b = await readBytes(file, p + 8, sz), dv = new DataView(b.buffer);
        bih = { w: dv.getInt32(4, true), h: dv.getInt32(8, true), bits: dv.getUint16(14, true), comp: dv.getUint32(16, true), fourcc: ascii4(b, 16), clrUsed: dv.getUint32(32, true) };
        if (bih.bits <= 8 && sz > 40) { const n = Math.min(256, bih.clrUsed || 256, (sz - 40) >> 2); pal = []; for (let i = 0; i < n; i++) pal.push([b[40 + 4 * i + 2], b[40 + 4 * i + 1], b[40 + 4 * i]]); }
      } else if (/^\d\d(db|dc)$/.test(id) && sz > 0) frames.push([p + 8, sz]);
      p += 8 + sz + (sz & 1);
    }
  };
  let pos = 0;
  while (pos + 12 <= file.size) {
    const hd = await readBytes(file, pos, 12); if (ascii4(hd, 0) !== 'RIFF') break;
    const sz = new DataView(hd.buffer).getUint32(4, true);
    await walk(pos + 12, Math.min(file.size, pos + 8 + sz), 0);
    pos += 8 + sz + (sz & 1);
  }
  if (!bih) throw new Error('AVI: kein Videostream gefunden');
  const fcc = bih.fourcc.toUpperCase(), w = bih.w, topDown = bih.h < 0, h = Math.abs(bih.h);
  const gray8 = fcc === 'Y800' || fcc === 'Y8  ' || fcc === 'GREY' || (bih.comp === 0 && bih.bits === 8 && (!pal || pal.every(c => c[0] === c[1] && c[1] === c[2])));
  const gray16 = fcc === 'Y16 ' || (bih.comp === 0 && bih.bits === 16);
  const rgb = bih.comp === 0 && (bih.bits === 24 || bih.bits === 32), palRGB = bih.comp === 0 && bih.bits === 8 && !gray8;
  if (!(gray8 || gray16 || rgb || palRGB || fcc === 'YUY2')) throw new Error(`AVI mit Codec „${bih.fourcc.trim() || bih.comp}“ wird nicht unterstützt – bitte unkomprimiert (Y800/RGB) oder als SER aufnehmen bzw. mit PIPP umwandeln`);
  checkImageDims(w, h, 'AVI');
  if (!frames.length) throw new Error('AVI: keine Frames gefunden');
  const nc = gray8 || gray16 ? 1 : 3, bpp = gray16 ? 2 : fcc === 'YUY2' ? 2 : bih.bits >> 3;
  const stride = fcc === 'Y800' || fcc === 'Y8  ' || fcc === 'GREY' || fcc === 'YUY2' || fcc === 'Y16 ' ? w * bpp : ((w * bpp + 3) & ~3);
  const flip = (bih.comp === 0 && !topDown);
  const src = { kind: 'AVI', file, name: file.name, w, h, nc, depth: gray16 ? 16 : 8, frames: frames.length, times: null, bayer: null, fps: usPerFrame ? 1e6 / usPerFrame : 0, meta: {} };
  src.read = async i => {
    i = Math.max(0, Math.min(frames.length - 1, i | 0));
    const [off, sz] = frames[i], b = await readBytes(file, off, sz), img = new Img(w, h, nc);
    for (let y = 0; y < h; y++) {
      const ro = (flip ? h - 1 - y : y) * stride, o = y * w;
      if (ro + w * bpp > b.length) break;
      if (gray8) { const c = img.ch[0]; for (let x = 0; x < w; x++) c[o + x] = b[ro + x] / 255; }
      else if (gray16) { const c = img.ch[0]; for (let x = 0; x < w; x++) c[o + x] = (b[ro + 2 * x] | (b[ro + 2 * x + 1] << 8)) / 65535; }
      else if (palRGB) { for (let x = 0; x < w; x++) { const q = pal[b[ro + x]] || [0, 0, 0]; img.ch[0][o + x] = q[0] / 255; img.ch[1][o + x] = q[1] / 255; img.ch[2][o + x] = q[2] / 255; } }
      else if (fcc === 'YUY2') {
        for (let x = 0; x < w; x++) {
          const yv = b[ro + 2 * x], pair = ro + 4 * (x >> 1), u = b[pair + 1] - 128, v = b[pair + 3] - 128;
          img.ch[0][o + x] = clamp01((yv + 1.402 * v) / 255); img.ch[1][o + x] = clamp01((yv - 0.344 * u - 0.714 * v) / 255); img.ch[2][o + x] = clamp01((yv + 1.772 * u) / 255);
        }
      } else for (let x = 0; x < w; x++) { const q = ro + x * bpp; img.ch[0][o + x] = b[q + 2] / 255; img.ch[1][o + x] = b[q + 1] / 255; img.ch[2][o + x] = b[q] / 255; }
    }
    return img;
  };
  return src;
}

// ---------- Browser-Videos (MP4/WebM/MOV …): Frames per Zeitsprung dekodieren ----------
async function openBrowserVideo(file, fpsHint = 0) {
  if (typeof document === 'undefined') throw new Error('Videowiedergabe ist hier nicht verfügbar');
  const url = URL.createObjectURL(file);
  try { return await browserVideoSource(file, url, fpsHint); } catch (e) { URL.revokeObjectURL(url); throw e; }
}
async function browserVideoSource(file, url, fpsHint) {
  const v = document.createElement('video');
  v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url;
  await new Promise((res, rej) => { v.onloadedmetadata = res; v.onerror = () => rej(new Error('Dieses Videoformat kann der Browser nicht dekodieren – bitte SER, unkomprimiertes AVI, MP4 (H.264) oder WebM verwenden')); });
  if (!(v.videoWidth > 0)) throw new Error('Video ohne Bildspur');
  if (!Number.isFinite(v.duration)) { // WebM aus Browser-Aufnahmen nennt keine Länge: ans Ende springen, dann ist sie bekannt
    await new Promise(res => { const chk = () => { if (Number.isFinite(v.duration)) res(); }; v.addEventListener('durationchange', chk); setTimeout(res, 8000); v.currentTime = 1e9; });
    if (!Number.isFinite(v.duration)) throw new Error('Die Länge dieses Videos lässt sich nicht bestimmen – bitte in MP4 oder SER umwandeln');
    await new Promise(res => { v.addEventListener('seeked', res, { once: true }); setTimeout(res, 3000); v.currentTime = 0; });
  }
  let fps = fpsHint;
  if (!fps && 'requestVideoFrameCallback' in v) {
    // Bildrate aus den Zeitstempeln einiger abgespielter Frames bestimmen
    fps = await new Promise(res => {
      const ts = []; let done = false; const fin = () => { if (done) return; done = true; v.pause(); const d = []; for (let i = 1; i < ts.length; i++) if (ts[i] > ts[i - 1]) d.push(ts[i] - ts[i - 1]); d.sort((a, b) => a - b); res(d.length ? 1 / d[d.length >> 1] : 0); };
      const cb = (_, m) => { ts.push(m.mediaTime); if (ts.length >= 10) fin(); else v.requestVideoFrameCallback(cb); };
      v.requestVideoFrameCallback(cb); v.play().catch(fin); setTimeout(fin, 2500);
    });
  }
  if (!(fps > 1 && fps < 1000)) fps = 30;
  const frames = Math.max(1, Math.floor(v.duration * fps + 1e-6)), w = v.videoWidth, h = v.videoHeight;
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const cx = cv.getContext('2d', { willReadFrequently: true });
  const seek = tm => new Promise(res => { const on = () => { v.removeEventListener('seeked', on); res(); }; v.addEventListener('seeked', on); v.currentTime = tm; });
  let gray = null;
  const src = { kind: 'Video', file, url, el: v, name: file.name, w, h, nc: 3, depth: 8, frames, times: null, bayer: null, fps, meta: {}, lossy: true };
  let chain = Promise.resolve();
  src.read = i => (chain = chain.then(async () => {
    i = Math.max(0, Math.min(frames - 1, i | 0));
    await seek(Math.min(v.duration - 1e-3, (i + 0.5) / fps)); cx.drawImage(v, 0, 0);
    const d = cx.getImageData(0, 0, w, h).data, n = w * h;
    if (gray === null) { gray = true; for (let p = 0; p < d.length; p += 4 * 13) if (Math.abs(d[p] - d[p + 1]) > 2 || Math.abs(d[p] - d[p + 2]) > 2) { gray = false; break; } src.nc = gray ? 1 : 3; }
    const img = new Img(w, h, gray ? 1 : 3);
    if (gray) { const c = img.ch[0]; for (let p = 0; p < n; p++) c[p] = (d[4 * p] + d[4 * p + 1] + d[4 * p + 2]) / 765; }
    else for (let p = 0; p < n; p++) { img.ch[0][p] = d[4 * p] / 255; img.ch[1][p] = d[4 * p + 1] / 255; img.ch[2][p] = d[4 * p + 2] / 255; }
    return img;
  }));
  src.close = () => URL.revokeObjectURL(url);
  // Farbtiefe/Graustufen anhand des ersten Frames festlegen
  await src.read(0);
  return src;
}

// ---------- Bildfolgen und geöffnete Bilder ----------
function imageListSource(name, n, w, h, nc, readFn, bayer = null) { return { kind: 'Bilder', name, w, h, nc, depth: 0, frames: n, times: null, bayer, meta: {}, read: async i => readFn(Math.max(0, Math.min(n - 1, i | 0))) }; }
async function openImageSequence(files) {
  files = [...files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const first = await readImageFile(files[0]), img0 = first.img;
  const bayer = first.info && first.info.bayer || null;
  const src = imageListSource(`${files[0].name} … (${files.length})`, files.length, img0.w, img0.h, img0.nc, async i => {
    const r = i === 0 ? first : await readImageFile(files[i]); if (r.img.w !== img0.w || r.img.h !== img0.h) throw new Error(`${files[i].name}: andere Bildgröße`); return r.img;
  }, bayer);
  src.files = files; return src;
}
async function openVideoFile(file) {
  const n = file.name.toLowerCase();
  if (n.endsWith('.ser')) return openSER(file);
  if (n.endsWith('.avi')) { try { return await openAVI(file); } catch (e) { if (/Codec/.test(e.message)) { try { return await openBrowserVideo(file); } catch (e2) { /* Fehler des AVI-Lesers ist aussagekräftiger */ } } throw e; } }
  return openBrowserVideo(file);
}
