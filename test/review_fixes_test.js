// Regressionstests zu behobenen Fehlern in Kern und Prozessen
// Aufruf: python3 tools/run_node_test.py review_fixes_test.js --ai
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.error('✗ ' + m); } else console.log('✓ ' + m); };
const P = async (id, img, over = {}, vs = { A: img }) => PROCS[id].run.call(PROCS[id], img && img.clone(), { ...procDefaults(id), ...over },
  { job: NOJOB, log() {}, getImg: i => vs[i], getView: i => ({ id: i, img: vs[i], fits: [], meta: {} }), allImages: () => new Map(Object.entries(vs)), setMeta() {}, view: { id: 'A', meta: {}, fits: [] }, viewId: 'A' });
const diff = (a, b) => { let m = a.w === b.w && a.h === b.h ? 0 : Infinity; for (let c = 0; c < a.nc; c++) for (let i = 0; i < a.n; i++) m = Math.max(m, Math.abs(a.ch[c][i] - b.ch[c][i])); return m; };

(async () => {
  const W = 60, H = 40, ramp = new Img(W, H, 1), flat = new Img(W, H, 1); flat.ch[0].fill(0.5);
  for (let i = 0; i < W * H; i++) ramp.ch[0][i] = (i + 1) / (W * H + 1);

  // Geometrie: Vielfache von 90° ohne Versatz und ohne schwarzen Rand
  for (const [a, q] of [[90, rotate90(ramp, false)], [-90, rotate90(ramp, true)], [180, rotate180(ramp)]]) ok(diff(await P('Rotation', ramp, { angle: a }), q) < 1e-6, `Rotation ${a}° = verlustfreie Drehung`);
  ok(diff(await P('DynamicCrop', ramp, { x: 0, y: 0, width: W, height: H, angle: 180 }), rotate180(ramp)) < 1e-6, 'DynamicCrop mit 180° ohne schwarzen Rand');
  { const im = new Img(200, 200, 1); for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) im.ch[0][(100 + y) * 200 + 160 + x] = 1;
    const cy = r => { let s = 0, sy = 0; r.ch[0].forEach((v, i) => { s += v; sy += v * Math.floor(i / 200); }); return sy / s - 99.5; };
    ok(Math.abs(cy(await P('DynamicCrop', im, { x: 0, y: 0, width: 200, height: 200, angle: 20 })) - cy(await P('Rotation', im, { angle: 20, expand: false }))) < 0.01, 'DynamicCrop und Rotation drehen in dieselbe Richtung'); }
  { const m = minMaxOf((await P('Resample', flat, { percent: 200 })).ch[0]); ok(m[0] === 0.5 && m[1] === 0.5, 'Vergrößern ohne dunklen Rand'); }

  // Intensität und Zahlenformate
  { const f = new Img(300, 300, 1); for (let i = 0; i < f.n; i++) f.ch[0][i] = 0.4999 + i * 2.2e-9;
    ok((await P('Binarize', f, { threshold: 0.5 })).ch[0].every(v => v === 0 || v === 1), 'Binarize liefert nur 0 und 1'); }
  { const g = mulberry32(3), r = new Img(300, 300, 1); for (let i = 0; i < r.n; i++) r.ch[0][i] = g();
    for (const [f, m] of [['i8', 255], ['i16', 65535]]) ok((await P('SampleFormatConversion', r, { format: f })).ch[0].every(v => Math.abs(v * m - Math.round(v * m)) < 0.01), `Umwandlung ${f} trifft das Raster`); }
  for (const n of [0.005, 0.1, 1]) ok(Math.abs((await P('RestorationFilter', flat, { noise: n, derDark: 0, derBright: 0 })).ch[0][500] - 0.5) < 1e-4, `Wiener-Filter erhält die Helligkeit (Rauschen ${n})`);
  { const pl = new Img(1024, 768, 1); for (let i = 0; i < pl.n; i++) pl.ch[0][i] = 0.1 + 0.3 * (i % 1024) / 1024;
    const gm = await gradientModel(pl.ch[0], 1024, 768, 64, 2, NOJOB); let e = 0; for (let x = 300; x < 700; x++) e += gm[400 * 1024 + x] - pl.ch[0][400 * 1024 + x];
    ok(Math.abs(e / 400 / (0.3 / 1024)) < 0.6, 'Gradientenmodell ohne Versatz'); }

  // Integration, Debayer, FITS-Kopf
  { const a = new Img(50, 50, 1), b = new Img(50, 50, 1); a.ch[0].fill(0.2); b.ch[0].fill(0.6);
    const r = await integrateImages([a, b], { weights: 'custom', customWeights: [1, 0], normalization: 'none', rejection: 'none' }); ok(Math.abs(r.img.ch[0][5] - 0.2) < 1e-6, 'eigenes Gewicht 0 schließt das Bild aus'); }
  { let r = null; try { r = debayer(ramp, 'RRRR'); } catch (e) { /* Fehlermeldung ist auch in Ordnung */ } ok(!r || r.ch.every(c => c.every(v => v === v)), 'Debayer mit ungültigem Muster erzeugt kein NaN'); }
  { const v = "Andromeda's ".repeat(4).trim(), b = parseFITS(writeFITS(flat, [{ k: 'OBJECT', v, c: '' }, { k: 'X', v: NaN, c: '' }])), o = b.fits.find(f => f.k === 'OBJECT');
    ok(o && o.v === v && diff(b.img, flat) < 1e-6, 'FITS: Hochkommas und NaN im Kopf überstehen Schreiben und Lesen');
    const l = parseFITS(writeFITS(flat, [{ k: 'OBJECT', v: "M31's ".repeat(30), c: 'Kommentar' }])); ok(diff(l.img, flat) < 1e-6 && l.fits.some(f => f.k === 'OBJECT' && "M31's ".repeat(30).startsWith(f.v)), 'FITS: überlange Zeichenkette wird sauber gekürzt'); }

  { // TIFF, 16 Bit mit Vorzeichen und Prädiktor 2 (Differenzen zum linken Nachbarn, Überlauf modulo 2^16)
    const vals = [-30000, 30000, -5, 5, 0, -32768], u = new Uint8Array(writeTIFF(new Img(6, 1, 1), 16)), dv = new DataView(u.buffer), n = dv.getUint16(8, true), tag = {};
    for (let i = 0; i < n; i++) { const o = 10 + 12 * i; tag[dv.getUint16(o, true)] = o + 8; }
    dv.setUint16(tag[339], 2, true); dv.setUint16(tag[296] - 8, 317, true); // Einheit (296) durch Prädiktor (317) = 2 ersetzen
    const at = dv.getUint32(tag[273], true); vals.forEach((v, i) => dv.setUint16(at + 2 * i, (v - (i ? vals[i - 1] : 0)) & 0xffff, true));
    const r = await parseTIFF(u.buffer); ok(vals.every((v, i) => Math.abs(r.img.ch[0][i] - (v + 32768) / 65535) < 1e-6), 'TIFF mit Vorzeichen und Prädiktor 2'); }
  ok(xmlUnesc('A&#10;B &#x3b1; &#38;lt; &amp;#65; &#0;') === 'A\nB α &lt; &#65; &#0;', 'XML: Zeichen als Zahl werden aufgelöst');

  // Process-Icons aus Dateien: immer gültige Struktur
  for (const bad of [{ id: 'Invert', params: null }, { id: 'Invert', params: 5 }, { id: 'ProcessContainer', params: {}, items: 'x' }]) {
    let c = null, e = null; try { c = procCanonIcon(bad); } catch (x) { e = x; }
    ok(!e && (!c || (c.params && typeof c.params === 'object')), 'beschädigtes Process-Icon: ' + JSON.stringify(bad)); }

  // KI: gleiche Versionsnummer nach dem Löschen darf in den Workern nicht das alte Modell treffen
  if (typeof aiMakeRec === 'function') { const f = aiFactory('noise'), d = () => aiMakeRec('noise', 'eigen', 1, f.spec, f.flat, {}, 'training');
    let a, b; try { a = d(); b = d(); } catch (e) { console.error(e.message); } ok(a && b && a.key !== b.key, 'jedes geladene KI-Modell hat einen eigenen Schlüssel'); }

  // Prozesse mit mehreren Bildern: Rust-Kern und JavaScript stimmen überein (sie laufen im allgemeinen Vergleich nicht mit)
  const both = async (name, f, tol = 0) => {
    RS.off = false; const r = await f(); RS.off = true; const j = await f(); RS.off = false; let m = r.length === j.length ? 0 : Infinity; r.forEach((a, i) => { m = Math.max(m, diff(a, j[i])); });
    ok(rsKernel() && r.length && r.some(a => minMaxOf(a.ch[0])[1] > minMaxOf(a.ch[0])[0]) && m <= tol, `${name}: Rust = JavaScript (Abweichung ${m})`); };
  const base = synthScene({ w: 360, h: 260, seed: 5 }).img, vs = {};
  for (const [k, dx, dy] of [['A', 0, 0], ['B', 2.3, -1.6], ['C', -3.4, 2.2], ['D', 1.1, 3.7]]) vs[k] = await warpAffine(base, [1, 0, dx, 0, 1, dy], 360, 260, 'bicubic');
  await both('DrizzleIntegration', async () => (await P('DrizzleIntegration', null, { reference: 'B', targets: ['A', 'B', 'C', 'D'] }, vs)).outputs.map(o => o.img));
  await both('DynamicAlignment', async () => (await P('DynamicAlignment', null, { reference: 'A', target: 'B', refPts: '30, 40; 300, 200', tgtPts: '32.3, 38.4; 302.3, 198.4' }, vs)).outputs.map(o => o.img));
  await both('FourierTransform hin und zurück', async () => {
    let meta = null; const ctx = { job: NOJOB, log() {}, getImg: i => vs[i], viewId: 'A', view: { id: 'A', meta: {}, fits: [] } }, f = await PROCS.FourierTransform.run(vs.A, procDefaults('FourierTransform'), ctx);
    const [mg, ph] = f.outputs; meta = mg.meta; const r = await PROCS.InverseFourierTransform.run(null, { mag: 'm', phase: 'p' }, { ...ctx, getView: i => ({ img: i === 'm' ? mg.img : ph.img, meta }) });
    if (!(diff(r.outputs[0].img, vs.A) < 1e-3)) ok(false, 'iFFT stellt das Bild nicht wieder her'); return r.outputs.map(o => o.img); });
  const cfa = toGray(base); await both('Debayer', async () => [debayer(cfa, 'RGGB'), debayer(cfa, 'GBRG')]);
  const ses = await synthSession({ w: 300, h: 220, lights: 5, darks: 3, flats: 3, bias: 3 });
  await both('BatchPreprocessing', async () => [(await runBatchPreprocessing(ses, {}, NOJOB, () => {})).result]);

  console.log(fails ? `\n${fails} FEHLER` : '\nRegressionstests bestanden');
  if (fails) process.exitCode = 1;
})().catch(e => { console.error(e); process.exit(1); });
