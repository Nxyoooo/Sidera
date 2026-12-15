// =====================================================================
//  KI-Training auf der Kommandozeile (aufgerufen über tools/train_ai.py).
//  Trainiert Lenis, Caelum oder Acies mit Bildern aus einem lokalen Ordner
//  weiter – mit derselben Engine und denselben Trainingsdaten-Verfahren wie
//  das KI-Labor im Programm. Ein Teil der Bilder wird zur Validierung
//  zurückgehalten; Werksgewichte werden nur ersetzt, wenn sich der
//  Validierungsfehler verbessert (oder mit --force).
// =====================================================================
(async () => {
  const fs = require('fs'), path = require('path');
  const A = JSON.parse(process.env.SIDERA_ARGS || '{}');
  const ROOT = process.env.SIDERA_ROOT;
  const log = (...a) => console.log(...a);
  const die = m => { console.error('Fehler: ' + m); process.exit(1); };

  // Versionen: jedes übernommene Modell wird eine neue Werksversion models/<netz>-v<N>.json (float16), eingetragen in
  // models/manifest.json (Größe, SHA-256) – von dort laden installierte Programme sie beim Start. Die neueste Version
  // jedes Netzes wird zusätzlich in src/87_ai_weights.js eingebettet (sofort verfügbar, auch offline).
  const MODELS = path.join(ROOT, 'models'), MIN_APP = '1.1.0';
  const modelFiles = () => fs.existsSync(MODELS) ? fs.readdirSync(MODELS).filter(f => /^(noise|star|blur)-v\d+\.json$/.test(f)) : [];
  const writeManifest = () => {
    const crypto = require('crypto');
    const models = modelFiles().map(f => {
      const buf = fs.readFileSync(path.join(MODELS, f)), d = JSON.parse(buf.toString('utf8')), m = d.meta || {};
      if (d.format !== 'sidera-unet-1' || !AI_NETS[d.net] || !Number.isInteger(m.version) || f !== `${d.net}-v${m.version}.json`) die('Ungültige Modelldatei ' + f);
      return { net: d.net, version: m.version, file: f, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), date: m.date || '', minApp: m.minApp || MIN_APP, notes: m.notes || '' };
    }).sort((a, b) => (a.net === b.net ? a.version - b.version : Object.keys(AI_NETS).indexOf(a.net) - Object.keys(AI_NETS).indexOf(b.net)));
    fs.writeFileSync(path.join(MODELS, 'manifest.json'), JSON.stringify({ format: 'sidera-models-1', updated: new Date().toISOString().slice(0, 10), models }, null, 1) + '\n');
    log(`models/manifest.json: ${models.length} Versionen (${Object.keys(AI_NETS).map(k => AI_NETS[k].title + ' ' + models.filter(m => m.net === k).map(m => m.version).join('/')).join(', ')})`);
  };
  const installWeights = (net0, spec, flat, meta) => {
    fs.mkdirSync(MODELS, { recursive: true });
    const n = Math.max(0, ...modelFiles().filter(f => f.startsWith(net0 + '-v')).map(f => +f.match(/-v(\d+)\.json$/)[1])) + 1;
    const notes = A.notesEn || A.notesRu ? { de: A.notes || '', en: A.notesEn || A.notes || '', ru: A.notesRu || A.notesEn || A.notes || '' } : A.notes || meta.notes || '';
    const m = Object.assign({}, meta, { version: n, minApp: MIN_APP, notes });
    const d = { format: 'sidera-unet-1', net: net0, arch: spec.arch, layers: spec.layers, dtype: 'f16', weights: NN.encodeFlat(flat, 'f16'), meta: m };
    fs.writeFileSync(path.join(MODELS, `${net0}-v${n}.json`), JSON.stringify(d));
    const wf = path.join(ROOT, 'src', '87_ai_weights.js'), txt = fs.readFileSync(wf, 'utf8'), i = txt.indexOf('{'), W = JSON.parse(txt.slice(i, txt.lastIndexOf('}') + 1));
    W[net0] = { format: 'sidera-unet-1', arch: spec.arch, layers: spec.layers, weights: d.weights, meta: m };
    const head = '// Automatisch erzeugt: Gewichte der Sidera-KI-Netze (float16, Base64). Weitertrainiert mit tools/train_ai.py\n';
    fs.writeFileSync(wf, head + 'const AI_WEIGHTS = ' + JSON.stringify(W) + ';\n');
    writeManifest();
    log(`${AI_NETS[net0].title} ${n}: models/${net0}-v${n}.json angelegt und in src/87_ai_weights.js eingebettet – jetzt python3 build.py, python3 tools/make_nn_ref.py und die KI-Tests ausführen.`);
  };
  if (A.manifest) { writeManifest(); return; }
  if (A.install) {
    const d = JSON.parse(fs.readFileSync(A.install, 'utf8')), n0 = d.net || (d.meta && d.meta.net);
    if (d.format !== 'sidera-unet-1' || !AI_NETS[n0]) die('--install ist keine Sidera-Modelldatei');
    installWeights(n0, { arch: d.arch, layers: d.layers }, NN.decodeFlat(d), d.meta || {}); return;
  }
  const MODES = { noise: ['ne2ne', 'n2n', 'synthnoise'], star: ['synthstars', 'pair'], blur: ['blur'] };
  const net = A.net || 'noise';
  if (!AI_NETS[net]) die('--net muss noise, star oder blur sein');
  const mode = A.mode || MODES[net][0];
  if (!MODES[net].includes(mode)) die(`--mode ${mode} passt nicht zu ${net} (möglich: ${MODES[net].join(', ')})`);
  const md = AI_MODES[mode], info = AI_NETS[net];
  if (!A.data) die('--data <Ordner> fehlt');
  if (md.needT && !A.targets) die(`Modus ${mode} braucht --targets <Ordner> mit Bildern gleichen Namens (${mode === 'pair' ? 'sternlose Versionen' : 'zweite Aufnahme mit unabhängigem Rauschen'})`);
  if (mode === 'synthstars') log('Hinweis: Im Modus synthstars müssen die Bilder STERNLOS sein (z. B. mit Caelum/StarRemoval erzeugt) – echte Sterne würden sonst als „Hintergrund“ gelernt.');
  if (mode === 'blur') log(A.fwhm && A.fwhm !== 'auto' ? 'Hinweis: Acies lernt aus möglichst scharfen Aufnahmen; --fwhm sollte der gemessenen Sterngröße entsprechen (DynamicPSF).' : 'Acies: Sterngröße (FWHM) wird je Bild gemessen (--fwhm X gibt einen festen Wert vor).');
  const P = +(A.patch || 64), steps = +(A.steps || 1000), batch = +(A.batch || 4), lr = +(A.lr || 2e-4);
  const need = md.crop(P), CS = Math.max(need, Math.min(256, 2 * need));

  // ---------- Bilder einlesen ----------
  const EXT = /\.(fits?|fts|xisf|tiff?|png)$/i;
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : EXT.test(e.name) ? [path.join(d, e.name)] : []);
  if (!fs.existsSync(A.data)) die('Ordner nicht gefunden: ' + A.data);
  let files = walk(A.data).sort();
  if (A.limit) files = files.slice(0, +A.limit);
  if (!files.length) die('Keine Bilder (FITS, XISF, TIFF, PNG) in ' + A.data);
  async function load(f) {
    const buf = new Uint8Array(fs.readFileSync(f)), ext = f.toLowerCase();
    const r = /\.xisf$/.test(ext) ? await parseXISF(buf) : /\.tiff?$/.test(ext) ? await parseTIFF(buf) : /\.png$/.test(ext) ? await parsePNG(buf) : parseFITS(buf);
    let img = r.img;
    const bayer = r.info && r.info.bayer || (r.fits || []).find(c => c.k === 'BAYERPAT') && String((r.fits || []).find(c => c.k === 'BAYERPAT').v).trim();
    if (img.nc === 1 && bayer && /^[RGB]{4}$/.test(bayer)) img = debayer(img, bayer, 'bilinear');
    return img;
  }
  let rs = (+(A.seed || 20261203)) >>> 0 || 1; const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
  const perImage = +(A.crops || 24);
  const banks = [];
  for (const f of files) {
    try {
      const img = await load(f), w = img.w, h = img.h;
      if (w < CS || h < CS) { log(`  übersprungen (zu klein, ${w}×${h}): ${path.relative(A.data, f)}`); continue; }
      let tgt = null;
      if (md.needT) {
        const tf = path.join(A.targets, path.relative(A.data, f));
        if (!fs.existsSync(tf)) { log(`  übersprungen (kein Ziel in --targets): ${path.relative(A.data, f)}`); continue; }
        tgt = await load(tf);
        if (!img.sameSize(tgt) || img.nc !== tgt.nc) { log(`  übersprungen (Ziel hat andere Größe): ${path.relative(A.data, f)}`); continue; }
      }
      const C = mode === 'blur' ? img.nc : Math.min(3, img.nc), stats = img.ch.slice(0, C).map(c => aiNorm(c, w, h));
      let fw = null; // Acies: FWHM dieses Bildes (aiImageFWHM in 85_ai_procs.js)
      if (mode === 'blur' && (!A.fwhm || A.fwhm === 'auto')) {
        const r = aiImageFWHM(luminanceOf(img), w, h); fw = r.n >= 10 ? r.fwhm : 3;
      }
      const list = [];
      for (let k = 0; k < perImage; k++) {
        const x0 = Math.floor(rnd() * (w - CS + 1)), y0 = Math.floor(rnd() * (h - CS + 1));
        const cut = im => Array.from({ length: C }, (_, c) => { const o = new Float32Array(CS * CS), s = im.ch[c]; for (let y = 0; y < CS; y++) o.set(s.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + CS), y * CS); return o; });
        list.push({ c: C, w: CS, h: CS, d: cut(img), t: tgt ? cut(tgt) : null, m: stats.map(s => s.m), s: stats.map(s => s.sq || s.s), f: fw }); // 8-Bit: Untergrenze für σ
      }
      banks.push({ file: path.relative(A.data, f), list });
      log(`  ${path.relative(A.data, f)}: ${w}×${h}, ${img.nc} Kanal/Kanäle, Rauschen σ≈${stats[0].s.toExponential(2)}${stats[0].sq > stats[0].s ? ` (8-Bit, gerechnet mit ${stats[0].sq.toExponential(2)})` : ''}${fw ? `, FWHM ${fw.toFixed(2)} px` : ''}`);
    } catch (e) { log(`  übersprungen (${e.message}): ${path.relative(A.data, f)}`); }
  }
  if (!banks.length) die('Keine verwendbaren Bilder');
  // Validierung: jedes 5. Bild (bei nur einem Bild: ein Viertel seiner Ausschnitte)
  let train = [], val = [];
  if (banks.length >= 2) banks.forEach((b, i) => (i % 5 === 4 || (banks.length < 5 && i === banks.length - 1) ? val : train).push(...b.list));
  else { const l = banks[0].list, n = Math.max(1, Math.floor(l.length / 4)); val = l.slice(0, n); train = l.slice(n); }
  log(`${banks.length} Bilder → ${train.length} Trainings- und ${val.length} Validierungsausschnitte à ${CS}² px`);

  // ---------- Startmodell ----------
  let base = aiFactory(net), baseLabel = 'Werksmodell';
  if (A.init && A.init !== 'werk') {
    const d = JSON.parse(fs.readFileSync(A.init, 'utf8'));
    if (d.format !== 'sidera-unet-1' || (d.net || d.meta && d.meta.net) !== net) die('--init ist keine Sidera-Modelldatei für ' + info.title);
    base = { spec: { arch: d.arch, layers: d.layers }, flat: NN.decodeFlat(d), meta: d.meta || {} }; baseLabel = path.basename(A.init);
  }
  let fwhm = 3;
  if (mode === 'blur') {
    const fs_ = banks.map(b => b.list[0].f).filter(Boolean).sort((a, b) => a - b);
    fwhm = A.fwhm && A.fwhm !== 'auto' ? +A.fwhm : fs_.length ? fs_[fs_.length >> 1] : 3; // Median für die Metadaten
  }
  // Acies: Anteil der Proben mit Bildfehler-PSF (Koma, Astigmatismus, Trefoil, Defokus, Nachführfehler) und mit Drizzle 2×
  const aberr = mode === 'blur' ? Math.max(0, Math.min(1, +(A.aberr ?? 0.5))) : 0, drizzle = mode === 'blur' ? Math.max(0, Math.min(1, +(A.drizzle ?? 0.1))) : 0;
  if (mode === 'blur') log(`Acies: ${Math.round(aberr * 100)} % der Proben mit Bildfehlern, ${Math.round(drizzle * 100)} % als Drizzle 2× (--aberr/--drizzle)`);
  const motion = Math.max(0, Math.min(1, +(A.motion ?? 0.3)));
  // Caelum: Anteil der Proben mit kompakten Galaxien im Hintergrund (sollen stehen bleiben)
  // Simulierte Galaxien: Caelum lernt, kompakte Galaxien (M32/M110) stehen zu lassen – bisher auf Kosten echter Sterne
  // (mehr Reste auf nicht trainierten Bildern), daher Standard 0 und nur zum Experimentieren
  const galaxies = mode === 'synthstars' ? Math.max(0, Math.min(1, +(A.galaxies ?? 0))) : 0;
  if (mode === 'synthstars' && galaxies > 0) log(`Caelum: ${Math.round(galaxies * 100)} % der Proben mit kompakten Galaxien, die erhalten bleiben sollen (--galaxies)`);
  // Caelum: echte Sterne aus Aufnahmen MIT Sternen (--stars <Ordner>); Anteil der Proben mit echten Sternen: --realstars (Standard 0,6)
  let stamps = null; const realStars = Math.max(0, Math.min(1, +(A.realstars ?? 0.6)));
  if (mode === 'synthstars' && A.stars) {
    if (!fs.existsSync(A.stars)) die('Ordner nicht gefunden: ' + A.stars);
    stamps = [];
    for (const f of walk(A.stars).sort()) {
      try { const img = await load(f), st = aiStarStamps(img, +(A.stamps || 400)); stamps.push(...st); log(`  Sterne aus ${path.relative(A.stars, f)}: ${st.length}`); }
      catch (e) { log(`  übersprungen (${e.message}): ${path.relative(A.stars, f)}`); }
    }
    if (!stamps.length) die('Keine echten Sterne gefunden in ' + A.stars);
    log(`Caelum: ${stamps.length} echte Sterne, ${Math.round(realStars * 100)} % der Proben mit echten Sternen (--stars/--realstars)`);
  }
  const cfg = { mode, cin: base.spec.arch.cin || info.cin, cout: info.cout, patch: P, batch, steps, lr, loss: md.loss, fwhm, aberr, drizzle, motion, galaxies, stamps, realStars, seed: (+(A.seed || 20261203)) | 1 };

  // ---------- Trainings-Worker im selben Prozess ----------
  const self = { postMessage: m => self._on && self._on(m) };
  const src = nnTrainWorkerMain.toString().replace('self.onmessage = ', 'self.__sample = sample; self.__seed = s => { rngState = (s >>> 0) || 1; }; self.onmessage = ');
  new Function('self', 'nnCore', '(' + src + ')();')(self, nnCore);

  // feste Validierungsproben (gleicher Zufall für vorher/nachher)
  const valSet = c => { self.__seed(424242); const o = []; for (let i = 0, tries = 0; o.length < +(A.valSamples || 48) && tries < 500; tries++) { const s = self.__sample(c, val, P); if (s) o.push(s); } return o; };
  const vs = valSet(cfg);
  // Acies: zusätzlich getrennt nach runder PSF und Bildfehler-PSF (zeigt, ob die bisherige Aufgabe schlechter wird)
  const vparts = mode === 'blur' && (aberr > 0 || drizzle > 0) ? [['nur runde PSF', valSet({ ...cfg, aberr: 0, drizzle: 0 })], ['nur Bildfehler', valSet({ ...cfg, aberr: 1, drizzle: 0 })], ['nur Drizzle', valSet({ ...cfg, aberr: 0, drizzle: 1 })]]
    : mode === 'synthstars' && galaxies > 0 ? [['ohne Galaxien', valSet({ ...cfg, galaxies: 0 })], ['mit Galaxien', valSet({ ...cfg, galaxies: 1 })]] : [];
  const logParts = flat => vparts.forEach(([n, set]) => { const v = evaluate(flat, set); log(`  ${n}: L1 ${v.l1_out.toFixed(4)} (ohne Netz ${v.l1_in.toFixed(4)})`); });
  function evaluate(flat, set = vs) {
    const M = NN.build(base.spec, flat); let l1 = 0, l2 = 0, i1 = 0, i2 = 0, n = 0;
    for (const s of set) {
      const Y = NN.toPlanar(NN.forward(M, NN.fromPlanar(s.x, cfg.cin, P, P)));
      for (let i = 0; i < Y.length; i++) { const d = Y[i] - s.y[i], d0 = s.x[i] - s.y[i]; l1 += Math.abs(d); l2 += d * d; i1 += Math.abs(d0); i2 += d0 * d0; n++; }
    }
    return { l1_in: i1 / n, mse_in: i2 / n, l1_out: l1 / n, mse_out: l2 / n };
  }
  const v0 = evaluate(base.flat);
  log(`Validierung vorher (${baseLabel}): L1 ${v0.l1_out.toFixed(4)}, MSE ${v0.mse_out.toFixed(4)}  (ohne Netz: L1 ${v0.l1_in.toFixed(4)})`);
  logParts(base.flat);

  log(`Training ${info.title} · ${md.label} · ${steps} Schritte × ${batch} × ${P}² px · Lernrate ${lr}`);
  const t0 = Date.now();
  const res = await new Promise((resolve, reject) => {
    self._on = m => {
      if (m.type === 'progress' && (m.step % Math.max(1, Math.round(steps / 40)) === 0 || m.step === steps)) {
        const sec = (Date.now() - t0) / 1000, eta = sec / m.step * (steps - m.step);
        log(`  Schritt ${m.step}/${steps} · Verlust ${m.avg.toFixed(4)} · ${Math.round(sec)} s, noch ~${Math.round(eta)} s`);
      } else if (m.type === 'done') resolve(m);
      else if (m.type === 'error') reject(new Error(m.message));
    };
    self.onmessage({ data: { cmd: 'train', spec: base.spec, flat: base.flat, bank: train, cfg } });
  });
  const v1 = evaluate(res.flat), better = v1.l1_out < v0.l1_out;
  log(`Validierung nachher: L1 ${v1.l1_out.toFixed(4)}, MSE ${v1.mse_out.toFixed(4)} → ${better ? 'besser' : 'nicht besser'} (${(100 * (v1.l1_out / v0.l1_out - 1)).toFixed(1)} %)`);
  logParts(res.flat);

  // ---------- Ergebnis speichern ----------
  const meta = { net, mode, modeLabel: md.label, steps: (base.meta.steps || 0) + steps, round: (base.meta.round || 2) + 1, date: new Date().toISOString().slice(0, 10),
    data: A.name || path.basename(path.resolve(A.data)), images: banks.length, val: v1, valBefore: v0, fwhm: mode === 'blur' ? fwhm : undefined, aberr: mode === 'blur' ? aberr : undefined, drizzle: mode === 'blur' ? drizzle : undefined, galaxies: mode === 'synthstars' ? galaxies : undefined };
  const out = A.out || path.join(ROOT, 'test', 'out', `${info.file}-trainiert.json`);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify({ format: 'sidera-unet-1', net, arch: base.spec.arch, layers: base.spec.layers, dtype: 'f32', weights: NN.encodeFlat(res.flat, 'f32'), meta }));
  log('Modell gespeichert (im KI-Labor importierbar): ' + out);
  if (A.write) {
    if (!better && !A.force) { log('Werksgewichte NICHT ersetzt – Validierung hat sich nicht verbessert (mit --force trotzdem schreiben).'); process.exit(2); }
    installWeights(net, base.spec, res.flat, meta);
  }
})().catch(e => { console.error(e); process.exit(1); });
