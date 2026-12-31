// =====================================================================
//  Werkzeuge: Dateien öffnen/speichern, Masken, Skript-Editor (Worker),
//  Blink, Leitfaden, Hilfe, Einstellungen, Aktionen, Tastenkürzel, Start
// =====================================================================

// ---------- Dateien öffnen ----------
async function decodeBrowserImage(blob) {
  let bmp;
  try { bmp = await createImageBitmap(blob); }
  catch (e) { throw new Error('Format nicht erkannt (unterstützt: FITS, XISF, TIFF, PNG, JPEG, WebP)'); }
  const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height;
  const ctx = cv.getContext('2d'); ctx.drawImage(bmp, 0, 0);
  const d = ctx.getImageData(0, 0, bmp.width, bmp.height).data, n = bmp.width * bmp.height;
  let gray = true; for (let i = 0; i < d.length; i += 4) if (d[i] !== d[i + 1] || d[i] !== d[i + 2]) { gray = false; break; }
  const img = new Img(bmp.width, bmp.height, gray ? 1 : 3);
  for (let i = 0; i < n; i++) { img.ch[0][i] = d[4 * i] / 255; if (!gray) { img.ch[1][i] = d[4 * i + 1] / 255; img.ch[2][i] = d[4 * i + 2] / 255; } }
  return { img, fits: [], info: { format: 'Browser (8 Bit)', note: '8-Bit-Bild: für die Astro-Bearbeitung besser FITS, XISF oder TIFF mit 16/32 Bit verwenden' } };
}
async function readImageFile(f) {
  let buf = await f.arrayBuffer(), u8 = new Uint8Array(buf);
  const head = asciiOf(u8, 0, Math.min(8, u8.length));
  const kind = head.startsWith('SIMPLE') ? 'fits' : head === 'XISF0100' ? 'xisf' : (u8[0] === 0x49 && u8[1] === 0x49 && u8[2] === 42) || (u8[0] === 0x4D && u8[1] === 0x4D && u8[3] === 42) ? 'tiff' : u8[0] === 0x89 && u8[1] === 0x50 ? 'png' : null;
  if (kind && u8.length > 1e6) { // große Dateien im Rechen-Thread einlesen (die Oberfläche bleibt bedienbar)
    const r = await computeParse(kind, buf);
    if (r) return r;
    if (r === null && kind === 'png') return decodeBrowserImage(f);
    if (!buf.byteLength) { buf = await f.arrayBuffer(); u8 = new Uint8Array(buf); } // übergebener Puffer ist leer → neu lesen
  }
  if (head.startsWith('SIMPLE')) return parseFITS(buf);
  if (head === 'XISF0100') return parseXISF(buf);
  if ((u8[0] === 0x49 && u8[1] === 0x49 && u8[2] === 42) || (u8[0] === 0x4D && u8[1] === 0x4D && u8[3] === 42)) return parseTIFF(buf);
  if (u8[0] === 0x89 && u8[1] === 0x50) { const r = await parsePNG(buf); if (r) return r; }
  if (/\.(cr2|cr3|nef|arw|dng|raf|orf|rw2)$/i.test(f.name)) throw new Error('Kamera-RAW wird nicht unterstützt – bitte als FITS/TIFF exportieren (z. B. mit der Aufnahmesoftware)');
  return decodeBrowserImage(f);
}
async function openFiles(files) {
  let list = [...files]; if (!list.length) return;
  if (App.busy) { toast('Bitte warten – ein Prozess läuft noch'); return; } // sonst verschwinden Fortschritt und Abbruch des laufenden Prozesses
  // Planetenvideos (SER, AVI, MP4 …) öffnen den Planeten-Stacker
  const vids = list.filter(f => VIDEO_EXT.test(f.name));
  if (vids.length) { await openPlanetVideo(vids); list = list.filter(f => !VIDEO_EXT.test(f.name)); if (!list.length) return; }
  const job = new Job((f, m) => setBusy(f, m)); showBusy('Dateien öffnen', job);
  let last = null;
  try {
    for (let i = 0; i < list.length; i++) {
      const f = list[i]; await job.step(i / list.length, f.name);
      if (/\.json$/i.test(f.name)) { importIconsFrom(await f.text()); continue; }
      if (/\.(js|txt)$/i.test(f.name)) { openScriptEditor(await f.text()); continue; }
      if (/\.sidera$/i.test(f.name)) { await openProjectFile(f, job); continue; }
      try {
        const r = await readImageFile(f);
        const v = addView(r.img, { id: f.name, fits: r.fits, meta: { bayer: (r.info && r.info.bayer) || null }, info: r.info, source: f.name, created: 'Geöffnet: ' + f.name, activate: false, stfAuto: Array.isArray(r.stfAuto) ? r.stfAuto : null });
        last = v;
        log(`Geöffnet: ${f.name} → ${v.id} (${r.img.w}×${r.img.h}, ${r.img.nc > 1 ? 'RGB' : 'Graustufen'}, ${r.info ? r.info.format : ''})` + (r.info && r.info.note ? ' – ' + r.info.note : ''));
        if (r.info && r.info.bayer) log(`  CFA-Rohbild (Bayer ${r.info.bayer}) – mit Debayer in ein Farbbild umwandeln.`, 'warn');
      } catch (e) { log(`${f.name}: ${e.message}`, 'err'); toast(`${f.name}: ${e.message}`, 'err'); }
    }
  } catch (e) { if (!e.cancelled) toast(e.message, 'err'); }
  finally { hideBusy(); }
  if (last) { setActive(last.id); if (last.meta.bayer) toast(t('CFA-Rohbild erkannt ({0}) – Debayer anwenden', last.meta.bayer)); }
}

// ---------- Speichern ----------
const DL_EXT = new Set(['gif', 'png', 'jpg', 'jpeg', 'webp', 'txt', 'json', 'md', 'csv', 'html', 'svg', 'pdf', 'zip']);
async function saveBlob(filename, blob) {
  const ext = filename.split('.').pop().toLowerCase();
  if (App.dl) {
    let fn = filename, data = blob;
    if (!DL_EXT.has(ext)) { data = makeZip([{ name: filename, data: new Uint8Array(await blob.arrayBuffer()) }]); fn = filename + '.zip'; }
    try {
      await App.dl.save({ filename: fn, data });
      toast(fn !== filename ? `${fn} gespeichert (enthält ${filename})` : `${fn} gespeichert`, 'ok'); log('Gespeichert: ' + fn);
    } catch (e) {
      const c = e && e.code;
      if (c === 'declined') toast('Speichern abgebrochen');
      else if (c === 'rate_limited') toast('Bitte kurz warten und erneut versuchen');
      else if (c === 'rejected_extension' || c === 'extension_not_enabled') toast('Dieses Format kann hier nicht gespeichert werden', 'err');
      else toast('Speichern nicht möglich: ' + ((e && e.message) || c || 'unbekannter Fehler'), 'err');
    }
    return;
  }
  const url = URL.createObjectURL(blob), a = el('a', { href: url, download: filename });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 5000);
  toast(filename + ' wird heruntergeladen', 'ok'); log('Gespeichert: ' + filename);
}
function stretchedCopy(v) {
  if (!v.stf.enabled) return v.img;
  const n = v.img.nc >= 3 ? 3 : 1;
  return lutOp(v.img, Array.from({ length: n }, (_, c) => { const s = v.stf.ch[v.stf.linked ? 0 : c]; return x => htApply(x, s.c0, s.m, s.c1); }));
}
async function exportView(v, f, name, stretched, quality = 0.92) {
  const img = stretched ? stretchedCopy(v) : v.img;
  const hist = v.hist.slice(1, v.hIndex + 1).map(h => `${h.label}${h.proc ? ': ' + paramSummary(h.proc, h.params) : ''}`);
  let bytes, ext;
  switch (f) {
    case 'fits32': bytes = writeFITS(img, v.fits, -32, hist); ext = 'fits'; break;
    case 'fits16': bytes = writeFITS(img, v.fits, 16, hist); ext = 'fits'; break;
    case 'xisf': bytes = writeXISF(img, v.fits, hist); ext = 'xisf'; break;
    case 'tif16': bytes = writeTIFF(img, 16); ext = 'tif'; break;
    case 'tif32': bytes = writeTIFF(img, 32); ext = 'tif'; break;
    case 'png16': bytes = await writePNG(img, 16); ext = 'png'; break;
    case 'png8': bytes = await writePNG(img, 8); ext = 'png'; break;
    case 'jpg': {
      const cv = imgToCanvas(img, [ID_LUT, ID_LUT, ID_LUT]);
      const blob = await new Promise((res, rej) => cv.toBlob(b => (b ? res(b) : rej(new Error('JPEG-Kodierung fehlgeschlagen'))), 'image/jpeg', quality));
      bytes = new Uint8Array(await blob.arrayBuffer()); ext = 'jpg'; break;
    }
  }
  await saveBlob(sanitizeId(name || v.id) + '.' + ext, new Blob([bytes]));
}
function openSaveDialog(v = activeView()) {
  if (!v) return toast('Kein Bild aktiv');
  const F = [['fits32', 'FITS · 32-Bit Gleitkomma (verlustfrei, empfohlen)'], ['fits16', 'FITS · 16-Bit Ganzzahl'], ['xisf', 'XISF · 32-Bit Gleitkomma'], ['tif16', 'TIFF · 16-Bit'],
    ['tif32', 'TIFF · 32-Bit Gleitkomma'], ['png16', 'PNG · 16-Bit'], ['png8', 'PNG · 8-Bit'], ['jpg', 'JPEG · 8-Bit (Web)']];
  const sel = el('select', { class: 'inp', id: 'saveFmt' }, ...F.map(([k, l]) => el('option', { value: k, text: l })));
  const name = el('input', { class: 'inp', id: 'saveName', value: v.id });
  const st = el('input', { type: 'checkbox', id: 'saveStretch', disabled: !v.stf.enabled });
  const q = el('input', { type: 'range', id: 'saveQ', min: 50, max: 100, value: 92 });
  const qRow = el('div', { class: 'field' }, el('label', { for: 'saveQ', text: 'JPEG-Qualität' }), q);
  const note = el('p', { class: 'muted sm' });
  const upd = () => {
    const f = sel.value, web = f === 'png8' || f === 'jpg';
    st.checked = v.stf.enabled && web; qRow.hidden = f !== 'jpg';
    note.textContent = (App.dl && ['fits32', 'fits16', 'xisf', 'tif16', 'tif32'].includes(f) ? 'Im Claude-Viewer wird die Datei als ZIP geliefert (diese Endung ist dort nicht direkt erlaubt) – einfach entpacken. ' : '') +
      (web ? 'Für das Web: Mit STF wird das Bild so gespeichert, wie es angezeigt wird.' : 'Lineare Daten bleiben unverändert erhalten – ideal zum Weiterbearbeiten.');
  };
  sel.addEventListener('change', upd); upd();
  openModal({ title: 'Speichern unter', body: el('div', { class: 'form' },
    el('div', { class: 'field' }, el('label', { for: 'saveFmt', text: 'Format' }), sel), el('div', { class: 'field' }, el('label', { for: 'saveName', text: 'Dateiname' }), name),
    el('label', { class: 'prm-bool', for: 'saveStretch' }, st, el('span', { text: v.stf.enabled ? 'STF-Streckung einrechnen' : 'STF-Streckung einrechnen (STF ist aus)' })), qRow, note),
    actions: [{ label: 'Abbrechen' }, { label: 'Speichern', primary: true, onClick: async () => {
      const job = new Job(); showBusy('Speichern', job);
      try { await exportView(v, sel.value, name.value, st.checked, +q.value / 100); } catch (e) { toast(e.message, 'err'); } finally { hideBusy(); }
    } }] });
}

// ---------- Masken ----------
function setMask(v, id, inverted = false, shown = true) {
  if (!v) return;
  const m = App.views.get(id); if (!m) return;
  if (!m.img.sameSize(v.img)) return toast('Die Maske muss dieselbe Größe wie das Bild haben', 'err');
  if (m === v) return toast('Ein Bild kann nicht seine eigene Maske sein', 'err');
  v.mask = { id, inverted, shown }; v.invalidate(); render(); renderTabs(); refreshPanels();
  log(`Maske ${id}${inverted ? ' (invertiert)' : ''} auf ${v.id} gesetzt – Prozesse wirken nur, wo die Maske hell ist.`);
}
function openMaskDialog() {
  const v = activeView(); if (!v) return toast('Kein Bild aktiv');
  const cand = App.order.filter(id => id !== v.id && App.views.get(id).img.sameSize(v.img));
  if (!cand.length) return toast('Kein passendes Maskenbild (gleiche Größe) offen – z. B. mit StarMask oder RangeSelection erzeugen');
  const sel = el('select', { class: 'inp', id: 'maskSel' }, ...cand.map(id => el('option', { value: id, text: `${id}${App.views.get(id).img.nc > 1 ? ' (RGB)' : ''}` })));
  if (v.mask && cand.includes(v.mask.id)) sel.value = v.mask.id;
  const inv = el('input', { type: 'checkbox', id: 'maskInv', checked: !!(v.mask && v.mask.inverted) }), sh = el('input', { type: 'checkbox', id: 'maskSh', checked: true });
  openModal({ title: 'Maske für ' + v.id, body: el('div', { class: 'form' }, el('div', { class: 'field' }, el('label', { for: 'maskSel', text: 'Maskenbild' }), sel),
    el('label', { class: 'prm-bool', for: 'maskInv' }, inv, el('span', { text: 'Maske invertieren' })), el('label', { class: 'prm-bool', for: 'maskSh' }, sh, el('span', { text: 'Maske anzeigen (rot = geschützt)' }))),
    actions: [{ label: 'Abbrechen' }, { label: 'Maske setzen', primary: true, onClick: () => setMask(v, sel.value, inv.checked, sh.checked) }] });
}

// ---------- Skript-Editor ----------
const SCRIPT_EXAMPLES = [
  ['workflow', 'Grund-Workflow für ein lineares Farbbild', `// Automatischer Grund-Workflow für ein lineares Farbbild
const v = await S.active();
if (!v) throw new Error('Bitte zuerst ein Bild öffnen');
console.log('Bearbeite', v.id);
await S.run('AutomaticBackgroundExtractor', { degree: 3 });
await S.run('BackgroundNeutralization', {});
await S.run('ColorCalibration', {});
await S.run('SCNR', { amount: 0.8 });
await S.run('MultiscaleLinearTransform', { layers: 4 });
// Streckung mit den Auto-STF-Parametern
const stf = await S.autoSTF(v.id);
await S.run('HistogramTransformation', { Kc0: stf[0].c0, Km: stf[0].m, Kc1: 1 });
await S.run('CurvesTransformation', { curves: { S: [[0, 0], [0.5, 0.62], [1, 1]] } });
console.log('Fertig – jeder Schritt steht im Verlauf und ist rückgängig machbar.');`],
  ['noise', 'Rauschen aller Bilder vergleichen', `// Rauschen und SNR aller offenen Bilder ausgeben
for (const v of await S.views()) {
  const st = await S.stats(v.id);
  console.log(v.id.padEnd(22), st.map(s => 'σ=' + s.noise.toExponential(2) + ' SNR=' + s.snr.toFixed(2)).join('  '));
}`],
  ['pixels', 'Pixel lesen und schreiben', `// Pixel des aktiven Bildes lesen, verändern und zurückschreiben
const v = await S.active();
const img = await S.getImage(v.id);          // { w, h, nc, ch: [Float32Array, …] }
for (const c of img.ch)
  for (let i = 0; i < c.length; i++) c[i] = Math.sqrt(c[i]);
await S.setImage(v.id, img, 'Skript: Quadratwurzel');
console.log('Quadratwurzel-Streckung angewendet');`],
  ['create', 'Neues Bild berechnen (Vignette)', `// Neues Bild aus einer Formel erzeugen
const w = 800, h = 600, ch = [new Float32Array(w * h)];
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    const r = Math.hypot(x - w / 2, y - h / 2) / Math.hypot(w / 2, h / 2);
    ch[0][y * w + x] = 1 - 0.6 * r * r;
  }
const id = await S.newImage('Vignette', { w, h, nc: 1, ch });
console.log('Bild erstellt:', id);`],
  ['sho', 'SHO-Palette per PixelMath', `// Hubble-Palette aus offenen Bildern „Ha“, „OIII“ und „SII“
await S.pixelMath(['SII', 'Ha', 'OIII'], { dest: 'new', newName: 'SHO', newSpace: 'rgb' });
console.log('SHO erstellt');`],
  ['loop', 'Prozess auf alle Bilder anwenden', `// Auf alle offenen Bilder gleicher Größe eine Rauschreduzierung anwenden
const act = await S.active();
for (const v of await S.views()) {
  if (v.w !== act.w || v.h !== act.h) continue;
  await S.select(v.id);
  await S.run('TGVDenoise', { strength: 1.2, iterations: 80 });
  console.log('entrauscht:', v.id);
}`]
];
const SCRIPT_PRELUDE = `'use strict';
const __p = new Map(); let __id = 0;
self.onmessage = e => { const m = e.data; if (m && m.type === 'res') { const p = __p.get(m.id); if (!p) return; __p.delete(m.id); m.ok ? p.res(m.value) : p.rej(new Error(m.error)); } };
const __call = (cmd, args = [], tr = []) => new Promise((res, rej) => { const id = ++__id; __p.set(id, { res, rej }); self.postMessage({ type: 'call', id, cmd, args }, tr); });
const __fmt = v => { if (typeof v === 'string') return v; try { return JSON.stringify(v); } catch (e) { return String(v); } };
const console = { log: (...a) => self.postMessage({ type: 'log', level: 'info', text: a.map(__fmt).join(' ') }), info: (...a) => console.log(...a),
  warn: (...a) => self.postMessage({ type: 'log', level: 'warn', text: a.map(__fmt).join(' ') }), error: (...a) => self.postMessage({ type: 'log', level: 'err', text: a.map(__fmt).join(' ') }) };
const S = {
  views: () => __call('views'), active: () => __call('active'), select: id => __call('select', [id]),
  run: (proc, params = {}, view = null) => __call('run', [proc, params, view]), defaults: proc => __call('defaults', [proc]), processes: () => __call('processes'),
  getImage: id => __call('getImage', [id]),
  setImage: (id, img, label) => __call('setImage', [id, img, label], img.ch.map(c => c.buffer)),
  newImage: (id, img) => __call('newImage', [id, img], img.ch.map(c => c.buffer)),
  stats: id => __call('stats', [id]), autoSTF: (id, linked = true) => __call('autoSTF', [id, linked]),
  pixelMath: (expr, opts = {}) => __call('pixelMath', [expr, opts]), close: id => __call('close', [id]), rename: (id, n) => __call('rename', [id, n]),
  log: (...a) => console.log(...a), sleep: ms => new Promise(r => setTimeout(r, ms))
};
(async () => {
`;
const SCRIPT_POST = `
})().then(() => self.postMessage({ type: 'done' }), e => self.postMessage({ type: 'error', text: (e && e.message) || String(e), stack: (e && e.stack) || '' }));
`;
const viewInfo = v => ({ id: v.id, w: v.img.w, h: v.img.h, nc: v.img.nc, mask: v.mask ? v.mask.id : null, history: v.hIndex, meta: v.meta, fits: v.fits.filter(c => c.v !== null).reduce((o, c) => ((o[c.k] = c.v), o), {}) });
function scriptView(id) { const v = id ? App.views.get(id) : activeView(); if (!v) throw new Error('Bild nicht gefunden: ' + (id || '(kein aktives Bild)')); return v; }
function toImgFromScript(o) {
  if (!o || !o.w || !o.h || !Array.isArray(o.ch) || !o.ch.length) throw new Error('Ungültiges Bildobjekt – erwartet { w, h, nc, ch: [Float32Array] }');
  const nc = o.ch.length >= 3 ? 3 : 1, n = o.w * o.h, ch = o.ch.slice(0, nc).map(c => { const a = Float32Array.from(c); if (a.length !== n) throw new Error('Kanallänge passt nicht zu w×h'); return a; });
  return new Img(o.w, o.h, nc, ch).sanitize();
}
const SCRIPT_CMDS = {
  views: () => App.order.map(id => viewInfo(App.views.get(id))),
  active: () => { const v = activeView(); return v ? viewInfo(v) : null; },
  select: id => { scriptView(id); setActive(id); return true; },
  run: async (proc, params, id) => {
    proc = procCanon(proc);
    if (!PROCS[proc]) throw new Error('Unbekannter Prozess: ' + proc);
    if (id) setActive(scriptView(id).id);
    const r = await runProcess(proc, params || {});
    if (!r) throw new Error(proc + ' ist fehlgeschlagen – Details in der Konsole');
    return { outputs: (r.outputs || []).map(o => o.id), report: r.report || null };
  },
  defaults: proc => procDefaults(proc), processes: () => Object.keys(PROCS),
  getImage: id => { const v = scriptView(id); return { w: v.img.w, h: v.img.h, nc: v.img.nc, ch: v.img.ch.map(c => c.slice()) }; },
  setImage: (id, o, label) => { const v = scriptView(id), im = toImgFromScript(o); commitHistory(v, im, { label: label || 'Skript', proc: null, params: null, keep: true }); render(); refreshPanels(); return true; },
  newImage: (id, o) => addView(toImgFromScript(o), { id: id || 'Skript', created: 'Erzeugt durch Skript' }).id,
  stats: id => imageStats(scriptView(id).img, true),
  autoSTF: (id, linked) => { const v = scriptView(id); applyAutoSTF(v, linked !== false); return v.stf.ch.map(s => ({ ...s })); },
  pixelMath: async (expr, o) => {
    const ex = Array.isArray(expr) ? expr : [expr];
    const r = await runProcess('PixelMath', { exprK: ex[0], separate: ex.length > 1, exprR: ex[0], exprG: ex[1] || ex[0], exprB: ex[2] || ex[0], ...(o || {}) });
    if (!r) throw new Error('PixelMath ist fehlgeschlagen – Details in der Konsole'); return true;
  },
  close: id => { closeView(scriptView(id).id); return true; },
  rename: (id, n) => renameView(scriptView(id), n)
};
let _worker = null;
function runScript(code, out) {
  stopScript(true);
  const src = SCRIPT_PRELUDE + code + SCRIPT_POST, pre = SCRIPT_PRELUDE.split('\n').length - 1;
  let url;
  try { url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' })); _worker = new Worker(url); }
  catch (e) { out('Skripte können in dieser Umgebung nicht gestartet werden: ' + e.message, 'err'); return; }
  const t0 = now(); out('▶ Skript gestartet', 'info');
  _worker.onmessage = async e => {
    const m = e.data;
    if (m.type === 'log') { out(m.text, m.level); log('[Skript] ' + m.text, m.level); }
    else if (m.type === 'done') { out(`■ Fertig (${((now() - t0) / 1000).toFixed(2)} s)`, 'ok'); stopScript(true); }
    // Zeilennummer: letzte „:Zeile:Spalte“ der Blob-Adresse (nicht den Port des Servers)
    else if (m.type === 'error') { const ln = /(?:<anonymous>|blob:[^\s)]*?):(\d+):\d+/.exec(m.stack || ''); const line = ln ? (+ln[1] - pre) : null; out('✗ ' + m.text + (line > 0 ? ` (Zeile ${line})` : ''), 'err'); log('[Skript] ' + m.text, 'err'); stopScript(true); }
    else if (m.type === 'call') {
      const w = _worker;
      try {
        const f = SCRIPT_CMDS[m.cmd]; if (!f) throw new Error('Unbekannter Befehl ' + m.cmd);
        const value = await f(...(m.args || [])), tr = [];
        if (value && Array.isArray(value.ch)) for (const c of value.ch) tr.push(c.buffer);
        if (w) w.postMessage({ type: 'res', id: m.id, ok: true, value }, tr);
      } catch (err) { if (w) w.postMessage({ type: 'res', id: m.id, ok: false, error: err.message }); }
    }
  };
  _worker.onerror = e => { e.preventDefault(); const line = e.lineno ? e.lineno - pre : null; out('✗ ' + (e.message || 'Syntaxfehler') + (line > 0 ? ` (Zeile ${line})` : ''), 'err'); stopScript(true); };
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
function stopScript(quiet) { if (_worker) { _worker.terminate(); _worker = null; if (!quiet) log('[Skript] gestoppt', 'warn'); } }
function openScriptEditor(code) {
  const ta = el('textarea', { class: 'inp code script-ta', id: 'scriptText', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off', 'aria-label': 'Skript' });
  ta.value = code || store.get('script', SCRIPT_EXAMPLES[0][2]);
  ta.addEventListener('keydown', e => { if (e.key === 'Tab') { e.preventDefault(); const s = ta.selectionStart; ta.value = ta.value.slice(0, s) + '  ' + ta.value.slice(ta.selectionEnd); ta.selectionStart = ta.selectionEnd = s + 2; } if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); go(); } });
  ta.addEventListener('input', () => store.set('script', ta.value));
  const outBox = el('div', { class: 'script-out', 'aria-live': 'polite' });
  const out = (t, lvl = 'info') => { outBox.append(el('div', { class: 'log-row ' + lvl, text: t })); outBox.scrollTop = outBox.scrollHeight; };
  const go = () => { outBox.innerHTML = ''; runScript(ta.value, out); };
  const ex = el('select', { class: 'inp', id: 'scriptEx', 'aria-label': 'Beispielskripte' }, el('option', { value: '', text: 'Beispiele …' }), ...SCRIPT_EXAMPLES.map(([k, l]) => el('option', { value: k, text: l })));
  ex.addEventListener('change', () => { const e = SCRIPT_EXAMPLES.find(x => x[0] === ex.value); if (e) { ta.value = e[2]; store.set('script', ta.value); } ex.value = ''; });
  const fileIn = el('input', { type: 'file', accept: '.js,.txt', hidden: true, onchange: async e => { const f = e.target.files[0]; if (f) { ta.value = await f.text(); store.set('script', ta.value); } } });
  const api = el('details', { class: 'api-ref' }, el('summary', { text: 'API-Referenz (Objekt S, alle Aufrufe mit await)' }), el('pre', { class: 'code-pre', text:
`S.views()                    → [{ id, w, h, nc, mask, fits, meta }]
S.active()                   → aktives Bild oder null
S.select(id)                 → Bild aktivieren
S.run(prozess, parameter)    → Prozess auf aktives Bild / global ausführen
S.defaults(prozess)          → Standardparameter
S.processes()                → Liste aller Prozess-IDs
S.getImage(id)               → { w, h, nc, ch: [Float32Array …] } (Werte 0…1)
S.setImage(id, bild, text)   → Pixel zurückschreiben (neuer Verlaufseintrag)
S.newImage(id, bild)         → neues Bild anlegen, liefert die ID
S.stats(id)                  → Statistik je Kanal (median, mad, noise, snr …)
S.autoSTF(id, verknüpft)     → Auto-STF setzen, liefert Parameter
S.pixelMath(ausdruck(e), opt)→ PixelMath (String oder [R, G, B])
S.close(id), S.rename(id, n), S.sleep(ms), console.log(…)` }));
  openModal({ title: 'Skript-Editor', wide: true, body: el('div', { class: 'script-ed' },
    el('div', { class: 'row gap-s wrap' }, ex, el('button', { class: 'btn primary sm', text: '▶ Ausführen', title: 'Strg+Enter', onclick: go }), el('button', { class: 'btn ghost sm', text: '■ Stopp', onclick: () => { stopScript(); out('■ Gestoppt', 'warn'); } }),
      el('button', { class: 'btn ghost sm', text: 'Öffnen …', onclick: () => fileIn.click() }), el('button', { class: 'btn ghost sm', text: 'Als .txt speichern', onclick: () => saveBlob('sidera-skript.txt', new Blob([ta.value], { type: 'text/plain' })) }), fileIn),
    ta, outBox, api), onClose: () => {} });
}

// ---------- Blink ----------
function openBlink() {
  const v0 = activeView(); if (!v0) return toast('Kein Bild aktiv');
  const ids = App.order.filter(id => App.views.get(id).img.sameSize(v0.img));
  if (ids.length < 2) return toast('Blink benötigt mindestens zwei offene Bilder gleicher Größe');
  closeBlink();
  const B = App.blink = { ids, idx: ids.indexOf(v0.id), timer: null, ms: 600, auto: true };
  const lab = el('span', { class: 'blink-name' });
  const step = k => {
    const prev = App.views.get(B.ids[B.idx]); B.idx = (B.idx + k + B.ids.length) % B.ids.length;
    const v = App.views.get(B.ids[B.idx]); if (!v) return;
    if (prev) { v.zoom = prev.zoom; v.cx = prev.cx; v.cy = prev.cy; v.needFit = false; if (prev.win && v.win) Object.assign(v.win, { x: prev.win.x, y: prev.win.y, w: prev.win.w, h: prev.win.h, max: prev.win.max, min: false }); }
    if (B.auto && !v.stf.enabled) applyAutoSTF(v, true, false);
    setActive(v.id); lab.textContent = `${B.idx + 1}/${B.ids.length} · ${v.id}`;
  };
  const play = el('button', { class: 'btn ghost sm', text: '▶', 'aria-label': 'Abspielen', onclick: () => { if (B.timer) { clearInterval(B.timer); B.timer = null; play.textContent = '▶'; } else { B.timer = setInterval(() => step(1), B.ms); play.textContent = '⏸'; } } });
  const sp = el('input', { type: 'range', min: 150, max: 2000, step: 50, value: B.ms, 'aria-label': 'Intervall', oninput: e => { B.ms = +e.target.value; if (B.timer) { clearInterval(B.timer); B.timer = setInterval(() => step(1), B.ms); } } });
  const bar = $('#blinkBar'); bar.innerHTML = '';
  bar.append(el('b', { text: 'Blink' }), el('button', { class: 'btn ghost sm', text: '◀', 'aria-label': 'Vorheriges', onclick: () => step(-1) }), play, el('button', { class: 'btn ghost sm', text: '▶|', 'aria-label': 'Nächstes', onclick: () => step(1) }), sp,
    el('label', { class: 'prm-bool inline' }, el('input', { type: 'checkbox', checked: true, onchange: e => { B.auto = e.target.checked; } }), el('span', { text: 'Auto-STF' })), lab,
    el('button', { class: 'icon-btn sm', 'aria-label': 'Blink schließen', html: svgIco('close', 12), onclick: closeBlink }));
  bar.hidden = false; step(0);
}
function closeBlink() { if (App.blink && App.blink.timer) clearInterval(App.blink.timer); App.blink = null; const b = $('#blinkBar'); if (b) b.hidden = true; }

// ---------- Leitfaden, Hilfe, Info ----------
const GUIDE = [
  ['Vorverarbeitung', 'Kalibrieren, registrieren und stapeln – alles in einem Durchgang oder Schritt für Schritt.', ['BatchPreprocessing', 'ImageCalibration', 'CosmeticCorrection', 'Debayer', 'SubframeSelector', 'StarAlignment', 'ImageIntegration']],
  ['Ränder beschneiden', 'Stapelränder mit unvollständigen Daten entfernen, bevor Gradienten modelliert werden.', ['DynamicCrop', 'Crop']],
  ['Gradienten entfernen', 'Lichtverschmutzung und Vignettierung modellieren und abziehen bzw. teilen.', ['DynamicBackgroundExtraction', 'AutomaticBackgroundExtractor']],
  ['Farbe kalibrieren', 'Hintergrund neutralisieren, Weißabgleich über Sterne, Grünstich entfernen.', ['BackgroundNeutralization', 'ColorCalibration', 'SCNR']],
  ['Linear schärfen', 'Dekonvolution auf lineare Daten: Acies (KI, misst die PSF selbst) oder klassisch per Deconvolution durch eine Maske, die den Hintergrund schützt.', ['Acies', 'StarMask', 'Deconvolution']],
  ['Entrauschen', 'Lenis (KI) wirkt auf lineare und gestreckte Bilder; klassisch: MLT oder TGV mit invertierter Luminanzmaske, solange das Bild linear ist.', ['Lenis', 'MultiscaleLinearTransform', 'TGVDenoise']],
  ['Strecken', 'Vom linearen zum sichtbaren Bild: STF übernehmen oder gezielt mit GHS/Arcsinh strecken.', ['HistogramTransformation', 'GeneralizedHyperbolicStretch', 'ArcsinhStretch', 'MaskedStretch']],
  ['Kontrast & Farbe', 'Kurven, Sättigung, lokaler Kontrast und Dynamikkompression.', ['CurvesTransformation', 'ColorSaturation', 'LocalHistogramEqualization', 'HDRMultiscaleTransform']],
  ['Sterne', 'Sterne trennen (Caelum per KI oder StarRemoval klassisch), Nebel separat bearbeiten, Sterne verkleinern und per PixelMath zurückmischen.', ['Caelum', 'StarRemoval', 'MorphologicalTransformation', 'PixelMath']],
  ['KI anpassen', 'Lenis, Caelum und Acies mit eigenen Aufnahmen weiter trainieren – z. B. mit zwei Halbstapeln aus ImageIntegration für Lenis.', ['KILabor', 'ImageIntegration']],
  ['Speichern', 'Archiv: FITS/XISF in 32 Bit. Web: PNG/JPEG mit eingerechneter Streckung.', []]
];
function openGuide() {
  const body = el('ol', { class: 'guide' });
  GUIDE.forEach(([t, d, procs]) => body.append(el('li', {}, el('h4', { text: t }), el('p', { class: 'muted', text: d }),
    el('div', { class: 'chips' }, ...procs.map(p => el('button', { class: 'chip', text: p, onclick: () => { m.close(); openProcess(p); } })), !procs.length ? el('button', { class: 'chip', text: 'Speichern unter …', onclick: () => { m.close(); openSaveDialog(); } }) : null))));
  const m = openModal({ title: 'Workflow-Leitfaden', wide: true, body });
}
const HELP_HTML = `
<div class="prose">
<p><b>Sidera</b> ist eine Werkbank für Astrofotos im Browser. Alle Berechnungen laufen lokal auf deinem Gerät – es werden keine Bilder hochgeladen.</p>
<h4>Bilder</h4>
<p>Über <b>Datei → Öffnen</b> (oder per Drag &amp; Drop) lassen sich FITS, XISF, TIFF, PNG, JPEG und WebP laden. Werte werden intern als 32-Bit-Gleitkommazahlen im Bereich 0…1 gehalten. Lineare Aufnahmen wirken zunächst schwarz – die <b>STF</b> (Bildschirmstreckung, Strg+A) macht sie sichtbar, ohne die Daten zu verändern.</p>
<h4>Fenster</h4>
<p>Jedes Bild hat ein eigenes Fenster mit seinem Namen in der Titelleiste. Fenster lassen sich an der Titelleiste frei verschieben, an der unteren rechten Ecke in der Größe ändern und per Doppelklick maximieren. Mit <b>–</b> wird ein Fenster zu einem quadratischen Symbol mit Vorschaubild und Namen verkleinert; Symbole lassen sich ebenfalls frei verschieben und öffnen das Fenster beim Antippen wieder. Das Menü <b>Fenster</b> und die Schaltflächen rechts in der Werkzeugleiste ordnen alle Fenster nebeneinander oder überlappend an bzw. verkleinern alle zu Symbolen. Prozesse wirken immer auf das aktive (orange umrandete) Fenster.</p>
<h4>Prozesse</h4>
<p>Der Prozess-Explorer öffnet Dialoge. <b>Anwenden</b> wirkt auf das aktive Bild. <b>Echtzeit</b> zeigt Punktoperationen sofort an, <b>Vorschau</b> rechnet einen Ausschnitt in voller Auflösung (zuerst mit dem Werkzeug <i>Vorschau-Rechteck</i> einen Bereich aufziehen). Jeder Schritt landet im <b>Verlauf</b> und lässt sich rückgängig machen.</p>
<h4>Masken</h4>
<p>Unter <b>Maske</b> wählst du ein gleich großes Graustufenbild als Maske. Prozesse wirken nur dort, wo die Maske hell ist; rot markiert die geschützten Bereiche. Masken entstehen mit StarMask, RangeSelection oder als Luminanzmaske.</p>
<h4>Process-Icons und Container</h4>
<p>Mit <b>◭ Icon</b> speicherst du Prozesseinstellungen dauerhaft. Icons lassen sich per Drag &amp; Drop auf das Bild ziehen. Aus dem Verlauf wird mit einem Klick ein Process Container – ein wiederholbarer Workflow für weitere Bilder.</p>
<h4>Skripte</h4>
<p>Der Skript-Editor führt JavaScript in einem isolierten Worker aus. Über das Objekt <code>S</code> steuerst du Prozesse und liest oder schreibst Pixel direkt.</p>
<h4>KI-Werkzeuge</h4>
<p><b>Lenis</b> (Rauschen), <b>Acies</b> (Schärfe/Dekonvolution) und <b>Caelum</b> (Sternentfernung) nutzen eigene kleine neuronale Netze von Sidera, vortrainiert auf echten Astrofotos – die Quellen stehen unter <b>KI → Trainingsdaten</b>. Sie laufen lokal in Web-Workern. Im <b>KI-Labor</b> trainierst du sie mit deinen eigenen Aufnahmen weiter; das Ergebnis bleibt in diesem Browser gespeichert und lässt sich als JSON exportieren. Die Netze sind klein und auf einer CPU trainiert – sie ersetzen keine großen kommerziellen Werkzeuge.</p>
<h4>Planeten</h4>
<p><b>Datei → Planetenvideo öffnen</b> lädt SER, unkomprimiertes AVI, MP4/WebM/MOV oder eine Bildfolge und öffnet <b>PlanetaryStacking</b>: Frames analysieren (Schärfe, Wolken, angeschnittene Planeten), den Anteil der besten Frames wählen und mit Ausrichtungspunkten stacken – wie in AutoStakkert. <b>PlanetaryExport</b> speichert zentrierte, nach Qualität sortierte Frames als neue SER-Datei (wie PIPP). Danach schärft <b>PlanetaryWavelets</b> (wie RegiStax), und <b>RGBAlign</b> gleicht die atmosphärische Dispersion aus.</p>
<h4>Aufnahme</h4>
<p>Der Reiter <b>Aufnahme</b> neben dem Programmnamen schaltet in den Aufnahme-Arbeitsbereich: Links steht dann statt des Prozess-Explorers das Aufnahme-Panel mit Geräten, Kamera, Fokus, Montierung und Sequenz. Kamera, Filterrad, Fokussierer und Montierung werden über ASCOM Alpaca verbunden, im Desktop-Programm auch über INDI und unter Windows über ASCOM-Treiber. Belichtungen, Live-Stacking, Autofokus, GoTo und Sequenzen erscheinen auf derselben Bildfläche; mit <b>Bearbeitung</b> geht es zurück zu den Prozessen.</p>
<h4>Restzeit und Schachrätsel</h4>
<p>Während ein Prozess läuft, zeigt das Fortschrittsfenster die geschätzte Restzeit. Dauert es voraussichtlich länger als 10 Sekunden, kannst du nebenbei ein Schachrätsel lösen – der Fortschritt bleibt oben im Rätselfenster sichtbar. Die Rätsel (Matt in 1–3 und Materialgewinn) wurden aus Engine-Partien erzeugt und auf eine eindeutige Lösung geprüft; bereits gesehene Rätsel kommen erst wieder, wenn alle durch sind. Auch über <b>Werkzeuge → Schachrätsel</b>.</p>
<h4>Grenzen</h4>
<p>Nicht enthalten sind Funktionen, die Online-Sternkataloge brauchen (Plate-Solving, photometrische Farbkalibrierung mit Katalogen) und der Kamera-RAW-Import.</p>
</div>`;
function openHelp() {
  const body = el('div', { 'data-noi18n': '' }); body.innerHTML = tHtml(HELP_HTML.trim());
  openModal({ title: 'Erste Schritte', wide: true, body, actions: [{ label: 'Workflow-Leitfaden', onClick: () => { setTimeout(openGuide, 10); } }, { label: 'Los geht’s', primary: true }] });
}
function openShortcuts() {
  const rows = [['Strg+O', 'Öffnen'], ['Strg+S', 'Speichern unter'], ['Strg+⇧+S', 'Projekt speichern'], ['V (halten)', 'Vorher/Nachher vergleichen'], ['Strg+Z / Strg+Y', 'Rückgängig / Wiederholen'], ['Strg+A', 'Auto-STF (verknüpft)'], ['Strg+⇧+A', 'Auto-STF (Kanäle einzeln)'], ['Strg+F12', 'STF aus'],
    ['Strg+K', 'Maske ein/aus'], ['Strg+D', 'Duplizieren'], ['⇧+R', 'Rotlicht-Modus'], ['0 / 1', 'Einpassen / Zoom 1:1'], ['+ / −', 'Zoomen'], ['Doppelklick', 'Einpassen ↔ 1:1'], ['Mausrad / zwei Finger', 'Zoomen'], ['Langes Tippen', 'Pixelwerte anzeigen'], ['Titelleiste ziehen', 'Fenster verschieben'], ['Doppelklick Titelleiste', 'Fenster maximieren ↔ wiederherstellen'], ['–  in der Titelleiste', 'Zu Symbol verkleinern (Symbol antippen öffnet wieder)']];
  openModal({ title: 'Tastenkürzel', body: el('table', { class: 'kv' }, ...rows.map(r => el('tr', {}, el('th', {}, el('kbd', { text: r[0] })), el('td', { text: r[1] })))) });
}
const ABOUT_HTML = `<div class="prose"><p><b>Sidera {0}</b> – Astro-Bildbearbeitung im Browser mit {1} Prozessen, PixelMath, Skripting, Verlauf, Masken und Process-Icons.</p>
<p>Eigenständige Software, inspiriert vom Arbeitsablauf professioneller Astro-Bildbearbeitungsprogramme. Keine Verbindung zu PixInsight oder Pleiades Astrophoto.</p>
<p>Acies, Lenis und Caelum sind Eigenentwicklungen von Sidera mit selbst trainierten Netzen.</p>
<p class="muted">Algorithmen: à-trous-Wavelets (B3-Spline), Thin-Plate-Splines, Total Generalized Variation, Richardson-Lucy, Levenberg-Marquardt-PSF-Fits, Dreiecks-Asterismen-Registrierung, Winsorized-Sigma- und Linear-Fit-Rejection, CLAHE, Generalized Hyperbolic Stretch, U-Net-Netze (Inferenz und Adam-Training im Web-Worker).</p></div>`;
function openAbout() {
  const body = el('div', { 'data-noi18n': '' }); body.innerHTML = tHtml(ABOUT_HTML).replace('{0}', APP_VERSION).replace('{1}', Object.keys(PROCS).length);
  if (window.sideraSplash) { // derselbe Banner wie beim Start, auf die Breite des Fensters skaliert
    const c = window.sideraSplash.card({ version: APP_VERSION, frac: 1 }), box = el('div', { class: 'about-banner' }, c);
    c.querySelector('.splash-models').textContent = aiModelsLine();
    body.prepend(box);
    requestAnimationFrame(() => { const s = Math.min(1, (box.parentElement ? box.parentElement.clientWidth : 640) / 640); c.style.transform = s < 1 ? `scale(${s.toFixed(3)})` : ''; box.style.width = 640 * s + 'px'; box.style.height = 360 * s + 'px'; });
  }
  openModal({ title: 'Über Sidera', body, wide: true });
}
function openSettings() {
  const s = App.settings;
  const a = el('input', { type: 'checkbox', id: 'setAuto', checked: s.autoSTF });
  const r = el('select', { class: 'inp', id: 'setRead' }, el('option', { value: 'norm', text: 'Normiert 0…1' }), el('option', { value: '16', text: '16 Bit 0…65535' }), el('option', { value: '8', text: '8 Bit 0…255' })); r.value = s.readout;
  const h = el('input', { type: 'number', class: 'inp num', id: 'setHist', min: 0, max: 8000, step: 50, value: s.historyMB });
  const sb = el('input', { type: 'checkbox', id: 'setSplash', checked: s.splash !== false });
  const ad = el('input', { type: 'checkbox', id: 'setAiDl', checked: aiPrefs().auto !== false });
  const wk = el('input', { type: 'checkbox', id: 'setWorker', checked: s.worker !== false });
  // Erscheinungsbild: Dunkel (Standard), Hell oder wie das System – wirkt sofort, Abbrechen nimmt es zurück
  const th0 = s.theme || 'dark', th = el('div', { class: 'seg', id: 'setTheme', role: 'radiogroup', 'aria-label': 'Erscheinungsbild' });
  const pickTheme = v => { s.theme = v; applyTheme(); th.querySelectorAll('.seg-btn').forEach(b => { const on = b.dataset.v === v; b.classList.toggle('on', on); b.setAttribute('aria-checked', on ? 'true' : 'false'); }); };
  for (const [v, lab] of [['dark', 'Dunkel'], ['light', 'Hell'], ['system', 'System']]) th.append(el('button', { type: 'button', class: 'seg-btn', role: 'radio', 'data-v': v, text: lab, onclick: () => pickTheme(v) }));
  pickTheme(th0);
  let saved = false;
  openModal({ title: 'Einstellungen', onClose: () => { if (!saved) { s.theme = th0; applyTheme(); } }, body: el('div', { class: 'form' }, el('div', { class: 'field' }, el('label', { text: 'Erscheinungsbild' }), th),
    el('label', { class: 'prm-bool', for: 'setAuto' }, a, el('span', { text: 'Neue Bilder automatisch mit Auto-STF anzeigen' })),
    el('div', { class: 'field' }, el('label', { for: 'setRead', text: 'Pixelwert-Anzeige' }), r), el('div', { class: 'field' }, el('label', { for: 'setHist', text: 'Verlaufsspeicher in MB (0 = automatisch)' }), h),
    el('label', { class: 'prm-bool', for: 'setSplash' }, sb, el('span', { text: 'Startbanner beim Programmstart zeigen' })),
    el('label', { class: 'prm-bool', for: 'setAiDl' }, ad, el('span', { text: 'Neue KI-Versionen beim Start automatisch laden' })),
    el('label', { class: 'prm-bool', for: 'setWorker' }, wk, el('span', { text: 'Schwere Berechnungen im Hintergrund-Thread (Oberfläche bleibt flüssig)' }))),
    actions: [{ label: 'Abbrechen' }, { label: 'Speichern', primary: true, onClick: () => { saved = true; s.autoSTF = a.checked; s.readout = r.value; s.historyMB = Math.max(0, +h.value || 0); s.splash = sb.checked; s.worker = wk.checked; store.set('settings', s); aiSetPrefs(p => { p.auto = ad.checked; }); enforceHistoryBudget(); refreshPanels(); } }] });
}

// ---------- Testbild ----------
async function newSynthImage(big) {
  const job = new Job((f, m) => setBusy(f, m)); showBusy('Testbild wird erzeugt', job);
  await yieldNow(); await new Promise(r => requestAnimationFrame(() => r()));
  try {
    const w = big ? 2000 : isMobile() ? 1200 : 1600, h = Math.round(w * 0.6875);
    const s = synthScene({ w, h, seed: 7 + App.views.size * 13 });
    const v = addView(s.img, { id: 'Testfeld', fits: s.fits, source: 'Synthetisch (linear)', created: 'Synthetisches Testbild (linear, mit Gradient und Farbstich)' });
    log(t('Testbild {0} erzeugt: {1}×{2}, lineare Daten mit Lichtverschmutzungsgradient, Farbstich, Nebel, Galaxie und {3} Sternen.', v.id, w, h, Math.round(w * h / 620)));
  } finally { hideBusy(); }
}

// ---------- Aktionen ----------
function zoomStep(f) { const v = activeView(); if (!v || !v.cv) return; const cv = v.cv; zoomAt(v, f, cv.clientWidth / 2, cv.clientHeight / 2); render(); }
const ACTIONS = {
  open: () => $('#fileInput').click(), openVideo: () => pickVideoFiles(openPlanetVideo), chess: () => openChess(), synth: () => newSynthImage(), save: () => openSaveDialog(), saveProject: () => openProjectSave(), openProject: () => pickProjectFile(), compare: () => compareToggle(), exportIcons: () => exportIcons(), importIcons: () => $('#iconInput').click(),
  demoSession: () => { const d = openProcess('BatchPreprocessing'); if (d && WIDGETS.batch) WIDGETS.batch.demo(d); },
  close: () => { const v = activeView(); if (v) askClose(v); },
  closeAll: () => confirmModal('Alle Bilder schließen', 'Alle offenen Bilder werden geschlossen. Ungespeicherte Änderungen gehen verloren.', 'Alle schließen', () => { for (const id of [...App.order]) closeView(id); }),
  undo, redo, duplicate: () => duplicateView(activeView()),
  rename: () => { const v = activeView(); if (v) promptModal('Bild umbenennen', 'Neuer Bezeichner (für PixelMath)', v.id, n => renameView(v, n)); },
  previewToImage: () => { const v = activeView(); if (!v || !v.preview) return toast('Kein Vorschau-Rechteck definiert'); const p = v.preview; addView(v.img.crop(p.x, p.y, p.w, p.h), { id: v.id + '_preview', fits: v.fits.slice(), created: 'Ausschnitt aus ' + v.id, autoSTF: false }); const n = activeView(); n.stf = deepClone(v.stf); n.invalidate(); render(); },
  clearPreview: () => { const v = activeView(); if (v) { v.preview = null; render(); } },
  settings: openSettings,
  stfAuto: () => { const v = activeView(); if (v) applyAutoSTF(v, true); }, stfAutoU: () => { const v = activeView(); if (v) applyAutoSTF(v, false); },
  stfOff: () => { const v = activeView(); if (v) { v.stf.enabled = false; v.invalidate(); render(); refreshViewbar(); refreshDialogsForView(); } },
  stfApply: () => { const v = activeView(); if (!v) return; if (!v.stf.enabled) return toast('STF ist aus – zuerst Auto-STF wählen'); const p = {}; 'RGB'.split('').forEach((c, i) => { const s = v.stf.ch[v.stf.linked ? 0 : i]; Object.assign(p, { [c + 'c0']: s.c0, [c + 'm']: s.m, [c + 'c1']: s.c1 }); }); runProcess('ScreenTransferFunction', p); },
  zoomFit: () => { const v = activeView(); if (v) { fitView(v); render(); } },
  zoom1: () => { const v = activeView(); if (v) { v.zoom = 1; render(); } }, zoomIn: () => zoomStep(1.25), zoomOut: () => zoomStep(0.8),
  rotCW: () => runProcess('FastRotation', { op: 'cw90' }), rotCCW: () => runProcess('FastRotation', { op: 'ccw90' }), rot180: () => runProcess('FastRotation', { op: 'r180' }),
  flipH: () => runProcess('FastRotation', { op: 'flipH' }), flipV: () => runProcess('FastRotation', { op: 'flipV' }),
  fitsHeader: () => { const v = activeView(); if (v) openFitsEditor(v); },
  maskSelect: openMaskDialog,
  maskRemove: () => { const v = activeView(); if (v && v.mask) { v.mask = null; v.invalidate(); render(); renderTabs(); refreshPanels(); log('Maske entfernt'); } },
  maskInvert: () => { const v = activeView(); if (v && v.mask) { v.mask.inverted = !v.mask.inverted; v.invalidate(); render(); refreshPanels(); } else toast('Keine Maske gesetzt'); },
  maskShow: () => { const v = activeView(); if (v && v.mask) { v.mask.shown = !v.mask.shown; render(); refreshViewbar(); } else toast('Keine Maske gesetzt'); },
  lumMask: () => { const v = activeView(); if (!v) return; addView(new Img(v.img.w, v.img.h, 1, [v.img.nc >= 3 ? lightnessOf(v.img) : v.img.ch[0].slice()]), { id: v.id + '_lum', created: 'Luminanzmaske von ' + v.id, autoSTF: false }); toast('Luminanzmaske erstellt – mit Maske → Maske wählen anwenden'); },
  explorer: () => { setAppMode('edit', { drawer: false }); if (isMobile()) openDrawer('explorer'); else $('#procSearch').focus(); },
  blink: openBlink, script: () => openScriptEditor(), containerFromHistory, guide: openGuide, help: openHelp, shortcuts: openShortcuts, about: openAbout, checkUpdates: () => { if (window.SideraDesktop) window.SideraDesktop.checkForUpdates(); },
  aiCredits: () => openModal({ title: 'Trainingsdaten der KI-Werksmodelle', wide: true, body: aiCreditsBody() }),
  winTile: () => arrangeWindows('tile'), winCascade: () => arrangeWindows('cascade'), winMinAll: () => arrangeWindows('minimize'), winRestoreAll: () => arrangeWindows('restore'),
  winMax: () => { const v = activeView(); if (v) toggleMaxWindow(v); }, winList: openWindowList,
  assistant: () => openAssistant(),
  capture: () => openCapture(),
  night: () => setNightMode(!document.documentElement.classList.contains('rotlicht')),
  themeToggle: () => setTheme(themeIsDark() ? 'light' : 'dark'),
  theme_dark: () => setTheme('dark'), theme_light: () => setTheme('light'), theme_system: () => setTheme('system')
};
// Rotlicht-Modus: ganze Oberfläche und Bilder in Rot (schont die Dunkeladaption am Teleskop)
function setNightMode(on) {
  document.documentElement.classList.toggle('rotlicht', !!on); store.set('rotlicht', !!on);
  const b = $('#qNight'); if (b) { b.classList.toggle('on', !!on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); }
  redrawCharts(); // Diagrammfarben hängen am Rotlicht
}
function doAction(a) {
  // Vorher/Nachher-Ansicht vor jeder anderen Aktion verlassen (sonst würde z. B. der alte Stand gespeichert)
  if (App.compare && !/^(compare|zoom)/.test(a) && typeof compareEnd === 'function') compareEnd();
  const f = ACTIONS[a]; if (f) f(); else toast(t('Aktion nicht verfügbar:') + ' ' + a);
}

// ---------- Start ----------
function initKeys() {
  window.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName || '').toLowerCase();
    if (e.key === 'Escape') { closeMenus(); closeContextMenu(); return; }
    if (['input', 'textarea', 'select'].includes(tag)) return;
    const mod = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const hit = (cond, act) => { if (cond) { e.preventDefault(); doAction(act); return true; } return false; };
    if (hit(mod && k === 'o', 'open') || hit(mod && k === 's', e.shiftKey ? 'saveProject' : 'save') || hit(mod && k === 'z' && !e.shiftKey, 'undo') || hit(mod && (k === 'y' || (k === 'z' && e.shiftKey)), 'redo')
      || hit(mod && k === 'a', e.shiftKey ? 'stfAutoU' : 'stfAuto') || hit(mod && e.key === 'F12', 'stfOff') || hit(mod && k === 'k', 'maskShow') || hit(mod && k === 'd', 'duplicate')) return;
    if (mod || e.altKey) return;
    if (e.shiftKey && k === 'r') { e.preventDefault(); doAction('night'); return; }
    if (k === 'v' && !e.shiftKey) { e.preventDefault(); if (!e.repeat) compareStart(); return; } // Vorher/Nachher: halten
    if (e.key === '+' || e.key === '=') doAction('zoomIn'); else if (e.key === '-') doAction('zoomOut'); else if (e.key === '0') doAction('zoomFit'); else if (e.key === '1') doAction('zoom1');
  });
  window.addEventListener('keyup', e => { if ((e.key || '').toLowerCase() === 'v') compareEnd(); });
  window.addEventListener('blur', () => compareEnd());
}
async function init() {
  // Startbanner (src/splash.js): Ladeschritte anzeigen; im Desktop-Programm gehen sie an dessen Startfenster
  const sp = window.sideraSplash || { shown: false, status() {}, models() {}, done() {} };
  const step = async (txt, f) => { sp.status(txt, f); if (sp.shown) await new Promise(r => requestAnimationFrame(() => setTimeout(r, 0))); };
  i18nStart(); applyTheme();
  await step(t('Oberfläche wird aufgebaut …'), 0.2);
  initWorkspace();
  buildMenubar(); buildViewbar(); renderExplorer(); setSideTab('history'); renderIcons(); initKeys();
  $('#procSearch').addEventListener('input', renderExplorer);
  $$('.side-tab').forEach(b => b.addEventListener('click', () => { setSideTab(b.dataset.tab); b.classList.remove('alert'); }));
  $$('.bn-btn').forEach(b => b.addEventListener('click', () => { const w = b.dataset.open; if (b.classList.contains('on')) closeDrawers(); else openDrawer(w); if (w === 'console') $('.side-tab[data-tab="console"]').classList.remove('alert'); }));
  $('#drawerBack').addEventListener('click', () => closeDrawers());
  $('#btnDrawer').addEventListener('click', openDrawerMenu);
  $$('.mode-tab').forEach(b => b.addEventListener('click', () => setAppMode(b.dataset.mode)));
  $('#qOpen').addEventListener('click', () => doAction('open')); $('#qSave').addEventListener('click', () => doAction('save'));
  $('#qGuide').addEventListener('click', () => doAction('guide'));
  $('#qAssist').addEventListener('click', () => doAction('assistant'));
  $('#qTheme').addEventListener('click', () => doAction('themeToggle')); applyTheme();
  $('#qNight').addEventListener('click', () => doAction('night')); setNightMode(store.get('rotlicht', false));
  $('#qLang').addEventListener('click', e => { e.stopPropagation(); const b = $('#qLang'), open = b.classList.contains('open'); closeMenus(); if (open) return; openDropdown(b, languageMenuItems()); const dd = $$('.dropdown').pop(); if (dd) { const r = b.getBoundingClientRect(), w = dd.getBoundingClientRect().width; dd.style.left = Math.max(6, Math.min(r.right - w, innerWidth - w - 6)) + 'px'; } }); $('#emptyOpen').addEventListener('click', () => doAction('open'));
  $('#fileInput').addEventListener('change', e => { openFiles(e.target.files); e.target.value = ''; });
  $('#iconInput').addEventListener('change', async e => { const f = e.target.files[0]; if (f) importIconsFrom(await f.text()); e.target.value = ''; });
  $('#busyCancel').addEventListener('click', () => { if (App.busy) App.busy.cancel(); });
  $('#busyChess').addEventListener('click', () => openChess());
  $('#consoleClear').addEventListener('click', () => { $('#consoleList').innerHTML = ''; });
  $('#consoleCopy').addEventListener('click', () => copyText(App.logs.map(l => l.t.toTimeString().slice(0, 8) + ' ' + l.msg).join('\n')));
  $('#iconsFromHist').addEventListener('click', containerFromHistory); $('#iconsExport').addEventListener('click', exportIcons); $('#iconsImport').addEventListener('click', () => $('#iconInput').click());
  $('#histUndo').addEventListener('click', undo); $('#histRedo').addEventListener('click', redo); $('#histContainer').addEventListener('click', containerFromHistory);
  document.addEventListener('click', e => { if (!e.target.closest('.dropdown') && !e.target.closest('.menu-btn')) closeMenus(); });
  const app = $('#app');
  app.addEventListener('dragover', e => { if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) { e.preventDefault(); app.classList.add('dropping'); } });
  app.addEventListener('dragleave', e => { if (e.target === app || !app.contains(e.relatedTarget)) app.classList.remove('dropping'); });
  app.addEventListener('drop', e => { app.classList.remove('dropping'); if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length && !e.defaultPrevented) { e.preventDefault(); openFiles(e.dataTransfer.files); } });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { keepInside(); render(); }).observe($('#canvasWrap'));
  window.addEventListener('resize', () => { updateOcclusion(); fitTopbar(); });
  fitTopbar(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitTopbar).catch(() => {});
  try { if (window.claude && typeof window.claude.use === 'function') window.claude.use('downloads').then(ns => { App.dl = ns || null; }).catch(() => { App.dl = null; }); } catch (e) { App.dl = null; }
  if (typeof renderTabs === 'function') renderTabs();
  if (store.get('appMode', 'edit') === 'capture') setAppMode('capture', { drawer: false });
  await step(t('{0} Prozesse geladen', Object.keys(PROCS).length), 0.55);
  // KI-Versionen: gespeicherte laden, neue Werksversionen aus dem Netz holen (ohne Internet sofort weiter).
  // In automatisierten Tests nur mit ?models=… (keine Netzzugriffe nebenbei).
  if (!navigator.webdriver || /[?&]models=/.test(location.search)) {
    await step(t('Suche nach neuen KI-Versionen …'), 0.7);
    try { await aiStartupSync(txt => sp.status(txt, 0.82), sp.shown || window.SideraDesktop ? 2500 : 0); } catch (e) { /* ohne Download weiter */ }
  } else await aiLoadVersions();
  sp.models(aiModelsLine());
  log(t('{0} {1} bereit – {2} Prozesse. Alle Berechnungen laufen lokal im Browser.', APP_NAME, APP_VERSION, Object.keys(PROCS).length), 'ok');
  if (document.fonts && document.fonts.load) document.fonts.load('12px "Sidera Mono"').catch(() => { /* Ersatzschrift */ }); // Diagramme zeichnen sofort damit
  App.ready = true;
  sp.status(t('Bereit'), 1); sp.done();
  if (!store.get('welcomed', false)) { store.set('welcomed', true); setTimeout(() => toast($('#qGuide').offsetParent ? 'Willkommen! „Leitfaden“ oben rechts zeigt den typischen Workflow – Hilfe → Erste Schritte erklärt die Bedienung.' : 'Willkommen! Werkzeuge → Workflow-Leitfaden zeigt den typischen Workflow – Hilfe → Erste Schritte erklärt die Bedienung.', 'info', 7000), sp.shown ? 2200 : 600); }
}
window.addEventListener('DOMContentLoaded', () => { init().catch(e => { console.error(e); log('Startfehler: ' + e.message, 'err'); }); });
