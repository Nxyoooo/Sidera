// =====================================================================
//  KI-Prozesse: NoiseX, BlurX, StarX und das KI-Labor (Training im Browser).
//  Eigene Sidera-Netze – keine Produkte von RC-Astro.
// =====================================================================
const AI_NETS = {
  noise: { title: 'NoiseX', proc: 'NoiseX', cin: 3, cout: 3, file: 'sidera-noisex' },
  star: { title: 'StarX', proc: 'StarX', cin: 3, cout: 3, file: 'sidera-starx' },
  blur: { title: 'BlurX', proc: 'BlurX', cin: 2, cout: 1, file: 'sidera-blurx' }
};
const AI_MODEL_OPTS = [['auto', 'Eigenes, falls trainiert – sonst Werksmodell'], ['werk', 'Werksmodell (vortrainiert)']];
const AI = { factory: {}, custom: {}, customLoaded: false, listeners: new Set(), ver: 0 };
const AI_DATA_CREDITS = [
  ['2MASS J/H/K, Milchstraßenfeld', 'Two Micron All Sky Survey – UMass, IPAC/Caltech, NASA, NSF', 'aplpy-examples', 'NoiseX, StarX, BlurX'],
  ['RCW 79: Spitzer IRAC 3,6/4,5/8,0 µm und MIPS 24 µm', 'NASA/JPL-Caltech', 'glue-example-data', 'NoiseX, StarX, BlurX'],
  ['Spitzer-IRAC-Feld', 'NASA/JPL-Caltech', 'astropy/photutils-datasets', 'NoiseX, StarX, BlurX'],
  ['W5: WISE 12 µm', 'NASA/JPL-Caltech/UCLA', 'glue-example-data', 'NoiseX, StarX, BlurX'],
  ['MSX Band E', 'Midcourse Space Experiment (AFRL)', 'aplpy-examples', 'NoiseX, StarX'],
  ['M67, Pferdekopfnebel, Helixnebel-Feld', 'Digitized Sky Survey (Palomar/UK Schmidt), STScI/AURA', 'astropy-data, photutils-datasets', 'NoiseX, StarX, BlurX'],
  ['M105 in R, V, B (Apogee-CCD)', 'Beispieldaten des photutils-Projekts', 'photutils-datasets', 'NoiseX, StarX, BlurX'],
  ['M51, B-Band 600 s (Kitt Peak, 1987)', 'Beispieldaten des photutils-Projekts', 'photutils-datasets', 'NoiseX, StarX, BlurX'],
  ['M13: fünf Einzelbilder à 5 s (Amateurkamera)', 'astropy-Tutorialdaten – liefern echtes Kamerarauschen', 'astropy-data', 'NoiseX'],
  ['100 Galaxien aus COSMOS (HST/ACS)', 'NASA/ESA, COSMOS-Team', 'GalSim-Beispieldaten', 'NoiseX, StarX, BlurX'],
  ['Hubble Deep Field', 'NASA/ESA, R. Williams (STScI)', 'scikit-image', 'NoiseX, StarX, BlurX'],
  ['M81 (Hubble/Spitzer/GALEX)', 'NASA/JPL-Caltech/ESA/CfA', 'astropy-data', 'NoiseX, StarX, BlurX'],
  ['Zwei Roh-Stacks (Orion, Plejaden) und vier Astrofotos (Abell 85, IC 63, Plejaden, M33)', 'für das Training von Sidera bereitgestellt', 'Projektdaten', 'NoiseX, BlurX'],
  ['Fünf Astrofotos (NGC 7331, NGC 6188, Pelikannebel, Taurus-Molekülwolke 4, NGC 6888)', 'für das Training von Sidera bereitgestellt', 'Projektdaten', 'NoiseX']
];

// ---------- Modellspeicher (IndexedDB, pro Browser) ----------
let _aiDb;
function aiDB() {
  if (_aiDb !== undefined) return Promise.resolve(_aiDb);
  return new Promise(res => {
    try {
      if (typeof indexedDB === 'undefined') { _aiDb = null; return res(null); }
      const r = indexedDB.open('sidera-ai', 1);
      r.onupgradeneeded = () => { try { r.result.createObjectStore('models'); } catch (e) { /* */ } };
      r.onsuccess = () => { _aiDb = r.result; res(_aiDb); };
      r.onerror = () => { _aiDb = null; res(null); };
      r.onblocked = () => { _aiDb = null; res(null); };
    } catch (e) { _aiDb = null; res(null); }
  });
}
async function aiDbOp(mode, fn) {
  const db = await aiDB(); if (!db) return undefined;
  return new Promise(res => {
    try { const tx = db.transaction('models', mode), st = tx.objectStore('models'), rq = fn(st); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(undefined); }
    catch (e) { res(undefined); }
  });
}
async function aiLoadCustom() {
  if (AI.customLoaded) return;
  AI.customLoaded = true;
  for (const k of Object.keys(AI_NETS)) {
    const r = await aiDbOp('readonly', st => st.get(k));
    if (r && r.flat && r.spec) AI.custom[k] = { spec: r.spec, flat: r.flat instanceof Float32Array ? r.flat : new Float32Array(r.flat), meta: r.meta || {}, source: 'eigen', key: k + ':eigen:' + (r.meta && r.meta.saved || 0) };
  }
}
async function aiSaveCustom(net, spec, flat, meta) {
  meta = Object.assign({}, meta, { saved: Date.now() });
  AI.custom[net] = { spec, flat, meta, source: 'eigen', key: net + ':eigen:' + meta.saved };
  const ok = await aiDbOp('readwrite', st => st.put({ spec, flat, meta }, net));
  AI.ver++; aiNotify({ type: 'model', net });
  return ok !== undefined;
}
async function aiDeleteCustom(net) { delete AI.custom[net]; await aiDbOp('readwrite', st => st.delete(net)); AI.ver++; aiNotify({ type: 'model', net }); }
function aiFactory(net) {
  if (AI.factory[net]) return AI.factory[net];
  const d = typeof AI_WEIGHTS !== 'undefined' ? AI_WEIGHTS[net] : null;
  if (!d) throw new Error('Kein Werksmodell für ' + AI_NETS[net].title + ' eingebettet');
  const spec = { arch: d.arch, layers: d.layers };
  return (AI.factory[net] = { spec, flat: NN.decodeFlat(d), meta: d.meta || {}, source: 'werk', key: net + ':werk' });
}
async function aiGetModel(net, which = 'auto') {
  await aiLoadCustom();
  if (which !== 'werk' && AI.custom[net]) return AI.custom[net];
  return aiFactory(net);
}
function aiNotify(ev) { for (const f of AI.listeners) try { f(ev); } catch (e) { /* */ } }
function aiModelLabel(rec) {
  if (!rec) return '–';
  const m = rec.meta || {};
  if (rec.source === 'eigen') return `${t('Eigenes Modell')} – ${m.steps || '?'} ${t('Schritte im KI-Labor')} (${m.modeLabel ? t(m.modeLabel) : m.mode || ''}${m.views ? ', ' + m.views : ''})${m.date ? ', ' + m.date : ''}`;
  const v = m.val && m.val.mse_in > 0 ? `, ${t('Validierungsfehler')} −${Math.round(100 * (1 - m.val.mse_out / m.val.mse_in))} %` : '';
  return `${t('Werksmodell – vortrainiert auf echten Astrofotos')} (${m.steps || '?'} ${t('Schritte')}${v}${m.date ? ', ' + m.date : ''})`;
}

// ---------- Inferenz: Worker-Pool, Kacheln, Normierung ----------
let _aiPool = null;
function aiPool() {
  if (_aiPool !== null) return _aiPool;
  try {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL || typeof navigator === 'undefined') return (_aiPool = false);
    const src = nnCore.toString() + `
const NN = nnCore(), models = {};
self.onmessage = e => {
  const d = e.data;
  try {
    if (d.cmd === 'load') { models[d.key] = NN.build(d.spec, d.flat); return; }
    if (d.cmd === 'run') { const Y = NN.forward(models[d.key], NN.fromPlanar(d.x, d.c, d.h, d.w)), y = NN.toPlanar(Y); self.postMessage({ id: d.id, y }, [y.buffer]); }
  } catch (err) { self.postMessage({ id: d.id, error: err.message || String(err) }); }
};`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
    _aiPool = { workers: Array.from({ length: n }, () => new Worker(url)), loaded: Array.from({ length: n }, () => new Set()) };
  } catch (e) { _aiPool = false; }
  return _aiPool;
}
function aiPoolReset() { if (_aiPool) for (const w of _aiPool.workers) w.terminate(); _aiPool = null; }
function aiNorm(ch, w, h) {
  const m = medianOf(sampleOf(ch, 1e6)), s = Math.max(1e-5, noiseSigma(ch, w, h));
  return { m, s, sq: Math.max(s, aiQuantFloor(ch)) };
}
// Untergrenze für σ bei 8-Bit-Daten (JPEG/PNG aus Stack-Programmen): dort ist der Hintergrund oft glattgebügelt (σ≈0),
// und schon ein Graustufen-Sprung oder JPEG-Artefakt erschiene als vielfaches Rauschen. sq wird nur für Schwellen benutzt.
function aiQuantFloor(ch) {
  const s = sampleOf(ch, 20000); let q8 = 0;
  for (let i = 0; i < s.length; i++) { const v = s[i] * 255; if (Math.abs(v - Math.round(v)) < 2e-3) q8++; }
  return q8 > 0.95 * s.length ? 0.5 / 255 : 0;
}
// Scheiben um helle, kompakte Sterne (azimutales Median-Profil wie bei StarRemoval). Begrenzt die verkleinerten
// StarX-Durchgänge auf echte Sterne, damit Nebelkerne (z. B. M42) und Galaxien nicht als „große Sterne“ abgetragen werden.
// removed (optional): was der Durchgang in voller Auflösung entfernt hat – nur Quellen, deren Kern das Netz dort schon
// als Stern entfernt hat, bekommen eine Scheibe (ein Nebelkern bleibt in voller Auflösung stehen).
// starless (optional): sternloses Ergebnis in voller Auflösung – ein übrig gebliebener Halo ist viel schwächer als der
// Stern selbst; liegt der Stern auf einer hellen Fläche (Nebelkern), bleibt er ohne Scheibe.
function aiBrightStarDiscs(L, w, h, noise, maxR = 64, removed = null, starless = null) {
  const K = maxR + 6, n = w * h, mask = new Float32Array(n);
  const st = detectStars(L, w, h, { maxStars: 2500, sensitivity: 5, bg: backgroundMap(L, w, h, 32), noise, minFWHM: 0.7, maxFWHM: 60, maxEcc: 0.95, border: 2 });
  if (!st.length) return { mask, count: 0 };
  const fw = medianOf(Float32Array.from(st.slice(0, 400).map(s => s.fwhm))), khT = Math.max(1.5, 0.5 * fw);
  const side = 2 * (K + 1) + 1, vbuf = new Float32Array(side * side), kbuf = new Int32Array(side * side), cnt = new Int32Array(K + 2), off = new Int32Array(K + 3);
  const P = new Float32Array(K + 1), Q = new Float32Array(K + 1);
  const profile = (src, cx, cy, out) => { // azimutales Median-Profil in 1-px-Ringen
    const R = K + 1, xi = Math.round(cx), yi = Math.round(cy); let m = 0; cnt.fill(0);
    for (let dy = -R; dy <= R; dy++) { const y = yi + dy; if (y < 0 || y >= h) continue; for (let dx = -R; dx <= R; dx++) { const x = xi + dx; if (x < 0 || x >= w) continue; const k = Math.floor(Math.hypot(x - cx, y - cy)); if (k > K) continue; kbuf[m] = k; vbuf[m] = src[y * w + x]; cnt[k]++; m++; } }
    off[0] = 0; for (let k = 0; k <= K; k++) off[k + 1] = off[k] + cnt[k];
    const pos = off.slice(), sorted = new Float32Array(m);
    for (let i = 0; i < m; i++) sorted[pos[kbuf[i]]++] = vbuf[i];
    for (let k = 0; k <= K; k++) { const c = cnt[k]; out[k] = c ? quickselect(sorted.subarray(off[k], off[k] + c), c, c >> 1) : (k ? out[k - 1] : 0); }
  };
  let count = 0;
  for (const s of st.slice(0, 800)) {
    profile(L, s.x, s.y, P);
    const amp = P[0] - P[K]; if (amp < 12 * noise) continue;
    let kh = K, k10 = K, k3 = K;
    for (let k = 0; k <= K; k++) { const v = P[k] - P[K]; if (kh === K && v < 0.5 * amp) kh = k; if (k10 === K && v < 0.1 * amp) k10 = k; if (v < 0.03 * amp) { k3 = k; break; } }
    if (kh > 3 * khT + 1 || k10 > 8 * khT + 3) continue; // ausgedehnt: Nebelkern, Galaxie
    if (removed) { let rm = 0, c9 = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = Math.round(s.x) + dx, y = Math.round(s.y) + dy; if (x >= 0 && y >= 0 && x < w && y < h) { rm += removed[y * w + x]; c9++; } } if (rm / c9 < 0.5 * amp) continue; }
    if (starless) { profile(starless, s.x, s.y, Q); if (Q[Math.min(K, 2 * kh + 1)] - Q[K] > 0.3 * amp) continue; } // Stern auf heller Fläche
    const r = Math.min(maxR, Math.max(2 * k10, Math.min(1.5 * k3, 5 * k10 + 4)) + 3), R = Math.ceil(r); // langsamer 3-%-Abfall = Nebel, kein Halo
    for (let y = Math.max(0, Math.floor(s.y - R)); y <= Math.min(h - 1, Math.ceil(s.y + R)); y++) for (let x = Math.max(0, Math.floor(s.x - R)); x <= Math.min(w - 1, Math.ceil(s.x + R)); x++) {
      const v = clamp01((r - Math.hypot(x - s.x, y - s.y)) / 3); if (v > mask[y * w + x]) mask[y * w + x] = v;
    }
    count++;
  }
  return { mask, count };
}
function aiToZ(ch, st) { const z = new Float32Array(ch.length), k = 1 / (NN.KZ * st.s), m = st.m; for (let i = 0; i < ch.length; i++) z[i] = Math.asinh((ch[i] - m) * k); return z; }
function aiFromZ(z, st) { const o = new Float32Array(z.length), k = NN.KZ * st.s, m = st.m; for (let i = 0; i < z.length; i++) o[i] = m + k * Math.sinh(z[i]); return o; }
// planes: Eingabekanäle (je w*h) im z-Raum; liefert cout Ausgabekanäle (z-Raum)
async function aiInfer(rec, planes, w, h, job, label = 'KI') {
  const A = rec.spec.arch, cin = A.cin, cout = A.cout, q = 1 << (A.ch.length - 1);
  if (planes.length !== cin) throw new Error(`Netz erwartet ${cin} Eingabekanäle, erhalten ${planes.length}`);
  const r16 = v => Math.ceil(v / q) * q;
  const TW = Math.min(384, r16(w)), TH = Math.min(384, r16(h)), STEPX = TW - 48, STEPY = TH - 48;
  const xs = [], ys = [];
  for (let x = 0; ; x += STEPX) { if (x + TW >= w) { xs.push(Math.max(0, w - TW)); break; } xs.push(x); }
  for (let y = 0; ; y += STEPY) { if (y + TH >= h) { ys.push(Math.max(0, h - TH)); break; } ys.push(y); }
  const tiles = []; for (const y of ys) for (const x of xs) tiles.push([x, y]);
  const uniq = [...new Map(tiles.map(t => [t.join(','), t])).values()];
  const out = Array.from({ length: cout }, () => new Float32Array(w * h)), wsum = new Float32Array(w * h);
  const mirror = (i, n) => { if (n === 1) return 0; const p = 2 * n - 2; i = ((i % p) + p) % p; return i < n ? i : p - i; };
  const prep = t => {
    const [x0, y0] = uniq[t], x = new Float32Array(cin * TH * TW);
    for (let c = 0; c < cin; c++) { const src = planes[c]; for (let yy = 0; yy < TH; yy++) { const sy = mirror(y0 + yy, h) * w, o = (c * TH + yy) * TW; for (let xx = 0; xx < TW; xx++) x[o + xx] = src[sy + mirror(x0 + xx, w)]; } }
    return { x0, y0, x };
  };
  const ramp = (j, n, atStart, atEnd) => { let d = 1e9; if (!atStart) d = j; if (!atEnd) d = Math.min(d, n - 1 - j); return d >= 1e9 ? 1 : Math.min(1, Math.max(1e-3, (d - 6) / 24)); };
  const blend = (q0, y) => {
    const { x0, y0 } = q0;
    for (let yy = 0; yy < TH; yy++) {
      const gy = y0 + yy; if (gy >= h) break;
      const wy = ramp(yy, TH, y0 === 0, y0 + TH >= h);
      for (let xx = 0; xx < TW; xx++) {
        const gx = x0 + xx; if (gx >= w) break;
        const wt = wy * ramp(xx, TW, x0 === 0, x0 + TW >= w), k = gy * w + gx, o = yy * TW + xx;
        for (let c = 0; c < cout; c++) out[c][k] += y[c * TH * TW + o] * wt;
        wsum[k] += wt;
      }
    }
  };
  const report = done => { if (job.root.onProgress) job.root.onProgress(job.a + (job.b - job.a) * done / uniq.length, `${label}: ${i18nLookup('Kachel')} ${done}/${uniq.length}`); };
  const pool = uniq.length > 1 || w * h > 40000 ? aiPool() : false;
  if (pool) {
    await new Promise((resolve, reject) => {
      let next = 0, done = 0, failed = false;
      const start = (wk, wi) => {
        if (next >= uniq.length || failed) return;
        const t = next++, q0 = prep(t);
        wk.onmessage = e => {
          if (failed) return;
          if (e.data.error) { failed = true; aiPoolReset(); reject(new Error('KI-Worker: ' + e.data.error)); return; }
          if (job.isCancelled) { failed = true; aiPoolReset(); reject(new Cancelled()); return; }
          blend(q0, e.data.y); done++; report(done);
          if (done === uniq.length) resolve(); else start(wk, wi);
        };
        wk.onerror = err => { if (failed) return; failed = true; aiPoolReset(); reject(new Error('KI-Worker: ' + (err.message || 'Fehler – zu wenig Speicher?'))); };
        if (!pool.loaded[wi].has(rec.key)) { wk.postMessage({ cmd: 'load', key: rec.key, spec: rec.spec, flat: rec.flat }); pool.loaded[wi].add(rec.key); }
        wk.postMessage({ cmd: 'run', id: t, key: rec.key, x: q0.x, c: cin, h: TH, w: TW }, [q0.x.buffer]);
      };
      pool.workers.forEach((wk, wi) => start(wk, wi));
    });
  } else {
    const M = rec._model || (rec._model = NN.build(rec.spec, rec.flat));
    for (let t = 0; t < uniq.length; t++) {
      await job.step(t / uniq.length, `${label}: ${i18nLookup('Kachel')} ${t + 1}/${uniq.length}`);
      const q0 = prep(t); blend(q0, NN.toPlanar(NN.forward(M, NN.fromPlanar(q0.x, cin, TH, TW))));
    }
  }
  for (let c = 0; c < cout; c++) { const o = out[c]; for (let i = 0; i < o.length; i++) o[i] /= wsum[i]; }
  return out;
}
// Netz auf ein Bild anwenden (3-Kanal-Netze: Mono wird repliziert und gemittelt)
async function aiApply3(net, img, p, job, label) {
  const rec = await aiGetModel(net, p.model), w = img.w, h = img.h;
  const st = img.ch.map(c => aiNorm(c, w, h)), z = img.ch.map((c, i) => aiToZ(c, st[i]));
  const planes = img.nc >= 3 ? z.slice(0, 3) : [z[0], z[0], z[0]];
  const o = await aiInfer(rec, planes, w, h, job, label);
  const res = img.blank();
  if (img.nc >= 3) for (let c = 0; c < 3; c++) res.ch[c] = aiFromZ(o[c], st[c]);
  else { const m = new Float32Array(w * h); for (let i = 0; i < m.length; i++) m[i] = (o[0][i] + o[1][i] + o[2][i]) / 3; res.ch[0] = aiFromZ(m, st[0]); }
  for (let c = 3; c < img.nc; c++) res.ch[c] = img.ch[c].slice();
  return { res, rec, st };
}
function aiNoteModel(ctx, rec, name) { ctx.log(`${name}: ${aiModelLabel(rec)}`); }
function aiUpsample(src, w2, h2, w, h) { // bilinear auf w×h (Pixelmitten ausgerichtet)
  const out = new Float32Array(w * h), sx = w2 / w, sy = h2 / h;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(h2 - 1, Math.max(0, (y + 0.5) * sy - 0.5)), y0 = Math.floor(fy), y1 = Math.min(h2 - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(w2 - 1, Math.max(0, (x + 0.5) * sx - 0.5)), x0 = Math.floor(fx), x1 = Math.min(w2 - 1, x0 + 1), tx = fx - x0;
      const a = src[y0 * w2 + x0] + (src[y0 * w2 + x1] - src[y0 * w2 + x0]) * tx, b = src[y1 * w2 + x0] + (src[y1 * w2 + x1] - src[y1 * w2 + x0]) * tx;
      out[y * w + x] = a + (b - a) * ty;
    }
  }
  return out;
}

// ---------- NoiseX ----------
defProc({
  id: 'NoiseX', cat: 'ai', short: 'NX',
  desc: 'KI-Rauschreduzierung mit einem eigenen neuronalen Netz von Sidera (kein RC-Astro-Produkt). Vortrainiert auf echten Astrofotos (2MASS, Spitzer, WISE, DSS-Platten, Hubble, CCD-Aufnahmen) mit echtem Kamerarauschen und simulierten Rauschmodellen; im KI-Labor mit eigenen Aufnahmen weiter trainierbar. Für lineare und gestreckte Bilder. Die Stärke lässt sich für feine und grobe Strukturen getrennt einstellen.',
  params: [pNum('amountHF', 'Stärke – feine Strukturen', 0.9, 0, 1, 0.01), pNum('amountLF', 'Stärke – grobe Strukturen', 0.6, 0, 1, 0.01),
    pNum('scale', 'Grenze fein/grob (px)', 3, 0.5, 20, 0.1, { log: true }), pNum('detail', 'Details der Objekte schützen', 0.9, 0, 1, 0.01),
    pBool('protect', 'Helle Strukturen (Sterne, Kerne) schützen', true), pSel('model', 'Modell', 'auto', AI_MODEL_OPTS)],
  async run(img, p, ctx) {
    const { res, rec, st } = await aiApply3('noise', img, p, ctx.job.sub(0, 0.92), 'NoiseX');
    aiNoteModel(ctx, rec, 'NoiseX');
    const w = img.w, h = img.h;
    for (let c = 0; c < Math.min(3, img.nc); c++) {
      await ctx.job.step(0.92 + 0.08 * c / 3, 'Frequenzen mischen');
      const x = img.ch[c], y = res.ch[c], r = new Float32Array(x.length);
      for (let i = 0; i < r.length; i++) r[i] = x[i] - y[i];
      if (p.detail > 0) { // Detailschutz: räumlich zusammenhängende Reste sind Struktur, kein Rauschen → zurückgeben
        const cr = gaussBlur(r, w, h, 1), r2 = new Float32Array(r.length);
        for (let i = 0; i < r.length; i++) r2[i] = r[i] * r[i];
        const sl = gaussBlur(r2, w, h, 12), step = Math.max(1, Math.floor(r.length / 400000)), a = [], b = [];
        for (let i = 0; i < r.length; i += step) { a.push(Math.abs(cr[i])); b.push(Math.abs(r[i])); }
        const kappa = Math.min(0.9, Math.max(0.2, medianOf(a) / Math.max(1e-12, medianOf(b)))); let restored = 0;
        for (let i = 0; i < r.length; i++) {
          const t = Math.abs(cr[i]) / (kappa * Math.sqrt(sl[i]) + 1e-12), wd = Math.min(1, Math.max(0, (t - 2.5) / 2)) * p.detail;
          if (wd > 0) { r[i] -= wd * cr[i]; restored++; }
        }
        if (c === 0) ctx.log(`NoiseX: Detailschutz – ${(100 * restored / r.length).toFixed(1)} % der Pixel mit Struktur im Rest (Korrelation ${kappa.toFixed(2)})`);
      }
      // Helligkeitstreue: großräumige Abweichungen sind kein Rauschen → zurückgeben (enthält kaum Rauschleistung)
      const bias = gaussBlur(r, w, h, Math.max(8, 2.5 * p.scale));
      for (let i = 0; i < r.length; i++) r[i] -= bias[i];
      const rl = gaussBlur(r, w, h, p.scale);
      const m = st[c].m, sg = st[c].s, P0 = p._p0 || 10 + (1 - p.detail) * 90, P1 = p._p1 || 4 * P0; // je mehr Detailschutz, desto früher bleibt helle Struktur unangetastet
      for (let i = 0; i < r.length; i++) {
        let v = x[i] - p.amountHF * (r[i] - rl[i]) - p.amountLF * rl[i];
        if (p.protect) { const u = (y[i] - m) / sg; if (u > P0) { const wt = Math.min(1, (u - P0) / (P1 - P0)); v += wt * (x[i] - v); } } // dort ist Rauschen relativ klein
        y[i] = clamp01(v);
      }
    }
    return res;
  }
});

// ---------- StarX ----------
defProc({
  id: 'StarX', cat: 'ai', short: 'SX',
  desc: 'KI-Sternentfernung mit einem eigenen neuronalen Netz von Sidera (kein RC-Astro-Produkt). Trainiert auf echten Hintergründen (Nebel, Galaxien) mit echten Sternprofilen aus 2MASS, Spitzer, WISE und DSS sowie simulierten Sternen; im KI-Labor mit eigenen Bildpaaren weiter trainierbar. Ersetzt das Bild durch die sternlose Version und kann ein Nur-Sterne-Bild erzeugen.',
  params: [pBool('stars', 'Nur-Sterne-Bild erzeugen', true), pSel('starsMode', 'Sternbild berechnen per', 'auto', [['auto', 'Automatisch (gestreckt → Unscreen)'], ['subtract', 'Subtraktion (linear)'], ['unscreen', 'Unscreen (für Screen-Rekombination)']], { when: p => p.stars }),
    pBool('bigStars', 'Große Sterne gründlicher entfernen (2. Durchgang)', true),
    pBool('repair', 'Dunkle Reste heller Sterne auffüllen', true), pBool('noiseFill', 'Rauschen in entfernten Bereichen ergänzen', true), pSel('model', 'Modell', 'auto', AI_MODEL_OPTS)],
  async run(img, p, ctx) {
    const big = p.bigStars && Math.min(img.w, img.h) >= 192;
    const { res, rec, st } = await aiApply3('star', img, p, ctx.job.sub(0, big ? 0.72 : 0.9), 'StarX');
    aiNoteModel(ctx, rec, 'StarX');
    const n = img.n, nc = Math.min(3, img.nc), w = img.w, h = img.h;
    if (big) { // verkleinerte Durchgänge (1/2, 1/4): große Sterne samt Halo und Spikes erscheinen kleiner und werden vollständiger erfasst
      let touched = 0;
      const Lum = luminanceOf(img), Ly = luminanceOf(res), rem = new Float32Array(n);
      for (let i = 0; i < n; i++) rem[i] = Lum[i] - Ly[i];
      const disc = aiBrightStarDiscs(Lum, w, h, Math.max(1e-6, aiNorm(Lum, w, h).sq), 64, rem, Ly);
      const levels = [2, 4].filter(k => Math.min(w, h) / k >= 96);
      for (let li = 0; li < levels.length; li++) {
        const k = levels[li], w2 = Math.floor(w / k), h2 = Math.floor(h / k), half = new Img(w2, h2, img.nc);
        for (let c = 0; c < img.nc; c++) half.ch[c] = resampleAreaCh(img.ch[c], w, h, w2, h2);
        const r2 = await aiApply3('star', half, p, ctx.job.sub(0.72 + 0.18 * li / levels.length, 0.72 + 0.18 * (li + 1) / levels.length), `StarX · große Sterne (1/${k})`);
        const starL = new Float32Array(w2 * h2);
        for (let c = 0; c < nc; c++) { const a = half.ch[c], b = r2.res.ch[c], s2 = Math.max(1e-7, r2.st[c].s, st[c].sq / k); for (let i = 0; i < starL.length; i++) { const v = (a[i] - b[i]) / s2; if (v > starL[i]) starL[i] = v; } }
        const ext = new Float32Array(w2 * h2); for (let i = 0; i < ext.length; i++) ext[i] = starL[i] > 3 ? 1 : 0;
        const area = gaussBlur(ext, w2, h2, 2.5), bigM = new Float32Array(w2 * h2);
        for (let i = 0; i < bigM.length; i++) bigM[i] = area[i] > 0.55 ? 1 : 0;
        const Mh = gaussBlur(morphFilter(bigM, w2, h2, true, 'circle', 2 + li), w2, h2, 1.5), M = aiUpsample(Mh, w2, h2, w, h);
        for (let i = 0; i < n; i++) M[i] *= disc.mask[i]; // nur um echte, kompakte Sterne
        for (let c = 0; c < nc; c++) {
          const up = aiUpsample(r2.res.ch[c], w2, h2, w, h), y = res.ch[c], s = st[c].sq;
          for (let i = 0; i < n; i++) if (M[i] > 0.01) { const d = y[i] - up[i] - s; if (d > 0) { y[i] -= M[i] * d; if (c === 0) touched++; } }
        }
      }
      ctx.log(`StarX: verkleinerte Durchgänge (${levels.map(k => '1/' + k).join(', ')}) – ${disc.count} helle Sterne, ${(100 * touched / n).toFixed(2)} % der Fläche nachgebessert`);
    }
    if (p.repair) { // Sterne addieren nur Licht: wo entfernt wurde, nicht unter den von außen interpolierten Hintergrund fallen
      await ctx.job.step(0.92, 'Sternbereiche prüfen');
      const R = new Float32Array(n);
      for (let c = 0; c < nc; c++) { const x = img.ch[c], y = res.ch[c], s = st[c].sq; for (let i = 0; i < n; i++) if (x[i] - y[i] > 3 * s) R[i] = 1; }
      const Rd = morphFilter(R, w, h, true, 'circle', 2), wts = new Float32Array(n);
      let cnt = 0; for (let i = 0; i < n; i++) { wts[i] = Rd[i] > 0 ? 0 : 1; cnt += Rd[i] > 0; }
      if (cnt > 0 && cnt < n) for (let c = 0; c < nc; c++) {
        const x = img.ch[c], y = res.ch[c], B = pushPullFill(y.slice(), wts, w, h); let fixed = 0;
        for (let i = 0; i < n; i++) if (Rd[i] > 0) { const f = Math.min(x[i], B[i]); if (y[i] < f) { y[i] = f; fixed++; } }
        if (c === 0) ctx.log(`StarX: ${(100 * cnt / n).toFixed(1)} % der Fläche als Sternbereich erkannt, ${(100 * fixed / Math.max(1, cnt)).toFixed(1)} % davon angehoben`);
      }
    }
    let rnd = 987654321; const gauss = () => { let u = 0; while (!u) { rnd ^= rnd << 13; rnd ^= rnd >>> 17; rnd ^= rnd << 5; u = (rnd >>> 0) / 4294967296; } rnd ^= rnd << 13; rnd ^= rnd >>> 17; rnd ^= rnd << 5; return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * ((rnd >>> 0) / 4294967296)); };
    for (let c = 0; c < nc; c++) {
      const x = img.ch[c], y = res.ch[c], s = st[c].s, sq = st[c].sq;
      for (let i = 0; i < n; i++) {
        let v = y[i];
        if (p.noiseFill) { const d = (x[i] - v) / sq; if (d > 2) v += s * gauss() * Math.min(1, (d - 2) / 4); }
        y[i] = clamp01(v);
      }
    }
    const out = { img: res };
    if (p.stars) {
      const L = luminanceOf(img), stretched = medianOf(sampleOf(L, 2e5)) > 0.08;
      const un = p.starsMode === 'unscreen' || (p.starsMode === 'auto' && stretched);
      const sI = img.blank();
      for (let c = 0; c < img.nc; c++) {
        const x = img.ch[c], y = c < nc ? res.ch[c] : x, o = sI.ch[c];
        for (let i = 0; i < n; i++) o[i] = un ? clamp01((x[i] - y[i]) / Math.max(1e-6, 1 - y[i])) : Math.max(0, x[i] - y[i]);
      }
      out.outputs = [{ id: ctx.viewId + '_stars', img: sI }];
      ctx.log(`StarX: Sternbild per ${un ? 'Unscreen (Rekombination: ~((~sternlos)*(~sterne)))' : 'Subtraktion (Rekombination: sternlos + sterne)'}`);
    }
    return out;
  }
});

// ---------- StarReduction: Sterne verkleinern in einem Schritt ----------
defProc({
  id: 'StarReduction', cat: 'ai', short: 'Stern−',
  desc: 'Sterne verkleinern in einem Schritt: StarX trennt Sterne und Nebel, die Sterne werden geschrumpft (Halos stärker als Kerne) und leicht abgeschwächt und per Screen wieder eingemischt. Der Nebel selbst bleibt unverändert. Für gestreckte Bilder.',
  params: [pNum('amount', 'Verkleinern', 0.5, 0, 1, 0.01), pNum('dim', 'Abschwächen', 0.15, 0, 0.9, 0.01), pBool('stars', 'Sternbild zusätzlich ausgeben', false), pSel('model', 'Modell', 'auto', AI_MODEL_OPTS)],
  summary: p => `Verkleinern ${p.amount.toFixed(2)} · Abschwächen ${p.dim.toFixed(2)}`,
  async run(img, p, ctx) {
    const sx = await PROCS.StarX.run(img, { ...procDefaults('StarX'), stars: false, model: p.model }, { ...ctx, job: ctx.job.sub(0, 0.85) });
    const y = sx.img, w = img.w, h = img.h, n = w * h, a = p.amount, out = img.blank(), sI = p.stars ? img.blank() : null;
    await ctx.job.step(0.88, 'Sterne verkleinern');
    for (let c = 0; c < img.nc; c++) {
      const x = img.ch[c], yy = c < Math.min(3, img.nc) ? y.ch[c] : x, s = new Float32Array(n);
      for (let i = 0; i < n; i++) s[i] = clamp01((x[i] - yy[i]) / Math.max(1e-6, 1 - yy[i])); // Unscreen: reines Sternbild
      const er = a > 0 ? morphFilter(s, w, h, false, 'circle', a > 0.66 ? 2 : 1) : s, k = 1 + 2 * a, o = out.ch[c];
      for (let i = 0; i < n; i++) {
        const s0 = s[i], s1 = Math.max(er[i], Math.pow(s0, k)), sr = (1 - p.dim) * (s0 + a * (s1 - s0));
        o[i] = clamp01(1 - (1 - yy[i]) * (1 - sr)); if (sI) sI.ch[c][i] = sr;
      }
    }
    ctx.log(`StarReduction: Sterne verkleinert (${a.toFixed(2)}) und abgeschwächt (${p.dim.toFixed(2)})`);
    return sI ? { img: out, outputs: [{ id: ctx.viewId + '_stars', img: sI }] } : out;
  }
});

// ---------- BlurX ----------
function aiStarMask(L, w, h, fwhm) {
  const bg = backgroundMap(L, w, h, 32), noise = Math.max(1e-7, noiseSigma(L, w, h));
  const stars = detectStars(L, w, h, { sensitivity: 3, maxStars: 20000, bg, noise, minFWHM: 0.5, maxFWHM: Math.max(6, fwhm * 4), maxEcc: 0.9, border: 1 });
  const m = new Float32Array(w * h);
  for (const s of stars) {
    const r = Math.min(60, (s.fwhm || fwhm) * (1.2 + 0.25 * Math.log1p(Math.max(0, s.snr || 0) / 10)) + 1.5), R = Math.ceil(r + 2);
    for (let y = Math.max(0, Math.floor(s.y - R)); y <= Math.min(h - 1, Math.ceil(s.y + R)); y++) for (let x = Math.max(0, Math.floor(s.x - R)); x <= Math.min(w - 1, Math.ceil(s.x + R)); x++) {
      const d = Math.hypot(x - s.x, y - s.y), v = clamp01((r + 1 - d) / 2); if (v > m[y * w + x]) m[y * w + x] = v;
    }
  }
  return { mask: gaussBlur(m, w, h, 1), count: stars.length };
}
defProc({
  id: 'BlurX', cat: 'ai', short: 'BX',
  desc: 'KI-Schärfung/Dekonvolution mit einem eigenen neuronalen Netz von Sidera (kein RC-Astro-Produkt). Das Netz kennt die PSF-Halbwertsbreite (automatisch gemessen oder vorgegeben) und wurde mit echten, scharfen Aufnahmen (Hubble, Spitzer, 2MASS, DSS, CCD) und zufälligen PSFs trainiert; im KI-Labor auf eigenen Aufnahmen selbstüberwacht weiter trainierbar. Für lineare Daten vor dem Strecken. Sterne und flächige Strukturen getrennt steuerbar.',
  params: [pNum('sharpenStars', 'Sterne schärfen', 0.6, 0, 1, 0.01), pNum('sharpenNonstellar', 'Nichtstellare Strukturen schärfen', 0.5, 0, 1, 0.01),
    pBool('autoPSF', 'PSF automatisch messen', true), pNum('fwhm', 'PSF-Halbwertsbreite (px)', 3, 1, 9, 0.05, { when: p => !p.autoPSF }),
    pBool('lumOnly', 'Nur Luminanz (schneller, farbneutral)', false), pSel('model', 'Modell', 'auto', AI_MODEL_OPTS)],
  async run(img, p, ctx) {
    const w = img.w, h = img.h, L = luminanceOf(img);
    let f = p.fwhm;
    if (p.autoPSF) {
      await ctx.job.step(0.01, 'PSF messen');
      // Median über Sterne aller Helligkeiten (helle Sterne sind in bearbeiteten Bildern aufgebläht); bei wenigen Sternen die hellsten
      const md = aiImageFWHM(L, w, h);
      const ps = md.n >= 10 ? md : psfSummary(L, w, h, detectStars(L, w, h, { sensitivity: 8, maxStars: 300, maxEcc: 0.85, maxFWHM: 24 }), 40, 'moffat');
      if (ps && ps.n >= 3 && ps.fwhm > 0) { f = ps.fwhm; ctx.log(`BlurX: PSF gemessen – FWHM ${f.toFixed(2)} px aus ${ps.n} Sternen`); }
      else ctx.log(`BlurX: zu wenige messbare Sterne – verwende FWHM ${f.toFixed(2)} px`, 'warn');
    }
    const f0 = f, rec = await aiGetModel('blur', p.model); aiNoteModel(ctx, rec, 'BlurX');
    const deconv = async (chs, ww, hh, fw, job0, tag = '') => { // Netz je Kanal, FWHM als Bedingung
      const cond = new Float32Array(ww * hh).fill((Math.min(9, Math.max(1.25, fw)) - 3) / 2), D = [];
      for (let c = 0; c < chs.length; c++) {
        const st = aiNorm(chs[c], ww, hh), sj = job0.sub(c / chs.length, (c + 1) / chs.length);
        const o = await aiInfer(rec, [aiToZ(chs[c], st), cond], ww, hh, sj, `BlurX${tag} ${chs.length > 1 ? 'Kanal ' + (c + 1) : ''}`.trim());
        D.push(aiFromZ(o[0], st));
      }
      return D;
    };
    let chans = p.lumOnly && img.nc >= 3 ? [L] : img.ch.slice(0, Math.min(3, img.nc)), j0 = 0.03;
    // Große PSF (z. B. verkleinerte oder unscharfe Aufnahmen): zuerst verkleinert schärfen, wo die PSF im Trainingsbereich liegt,
    // die Korrektur hochskalieren und danach in voller Auflösung nachschärfen
    const k = f > 9.5 ? Math.min(8, Math.ceil(f / 4.5)) : 1;
    if (k > 1 && Math.min(w, h) / k >= 48) {
      const w2 = Math.floor(w / k), h2 = Math.floor(h / k), small = chans.map(c => resampleAreaCh(c, w, h, w2, h2));
      const Ds = await deconv(small, w2, h2, f / k, ctx.job.sub(0.03, 0.2), ` 1/${k}`);
      chans = chans.map((c, i) => { const d = new Float32Array(w2 * h2); for (let q = 0; q < d.length; q++) d[q] = Ds[i][q] - small[i][q]; const up = aiUpsample(d, w2, h2, w, h), o = new Float32Array(w * h); for (let q = 0; q < o.length; q++) o[q] = clamp01(c[q] + up[q]); return o; });
      const Lp = chans.length === 1 ? chans[0] : (() => { const t = img.clone(); for (let c = 0; c < chans.length; c++) t.ch[c] = chans[c]; return luminanceOf(t); })();
      const ps2 = psfSummary(Lp, w, h, detectStars(Lp, w, h, { sensitivity: 8, maxStars: 300, maxEcc: 0.85, maxFWHM: 24 }), 40, 'moffat');
      const f2 = ps2.n >= 3 && ps2.fwhm > 0 ? ps2.fwhm : f / 1.5;
      ctx.log(`BlurX: große PSF – erst in 1/${k} Auflösung geschärft (FWHM ${f.toFixed(1)} → ${f2.toFixed(1)} px), dann in voller Auflösung`);
      f = f2; j0 = 0.2;
    }
    if (f < 1.25 || f > 9) ctx.log(`BlurX: FWHM ${f.toFixed(2)} px liegt außerhalb des Trainingsbereichs (1,25–9 px) – wird begrenzt`, 'warn');
    const fc = Math.min(9, Math.max(1.25, f));
    const D = await deconv(chans, w, h, fc, ctx.job.sub(j0, 0.88));
    await ctx.job.step(0.9, 'Sternmaske');
    const { mask, count } = aiStarMask(L, w, h, Math.min(30, Math.max(fc, f0)));
    ctx.log(`BlurX: ${count} Sterne in der Sternmaske`);
    const res = img.clone(), aS = p.sharpenStars, aN = p.sharpenNonstellar;
    if (chans.length === 1 && img.nc >= 3) {
      const d = D[0];
      for (let i = 0; i < w * h; i++) { const a = aS * mask[i] + aN * (1 - mask[i]), dl = (d[i] - L[i]) * a; for (let c = 0; c < 3; c++) res.ch[c][i] = clamp01(img.ch[c][i] + dl); }
    } else {
      for (let c = 0; c < D.length; c++) { const x = img.ch[c], o = res.ch[c], d = D[c]; for (let i = 0; i < w * h; i++) { const a = aS * mask[i] + aN * (1 - mask[i]); o[i] = clamp01(x[i] + a * (d[i] - x[i])); } }
    }
    return res;
  }
});

// ---------- KI-Labor: Training im Browser ----------
const AI_MODES = {
  ne2ne: { net: 'noise', label: 'Ein verrauschtes Bild (Neighbor2Neighbor)', loss: 'l2', needT: false, crop: P => 2 * P },
  n2n: { net: 'noise', label: 'Zwei Bilder mit unabhängigem Rauschen (Noise2Noise)', loss: 'l2', needT: true, crop: P => P },
  synthnoise: { net: 'noise', label: 'Rauscharmes Bild + simuliertes Rauschen', loss: 'l1', needT: false, crop: P => P },
  pair: { net: 'star', label: 'Bild + sternlose Version (Paar)', loss: 'l1', needT: true, crop: P => P },
  synthstars: { net: 'star', label: 'Sternloses Bild + simulierte Sterne', loss: 'l1', needT: false, crop: P => P },
  blur: { net: 'blur', label: 'Eigene lineare Aufnahme (selbstüberwacht)', loss: 'l1', needT: false, crop: P => 2 * (P + 16) }
};
const aiModeOpts = net => Object.entries(AI_MODES).filter(([, m]) => m.net === net).map(([k, m]) => [k, m.label]);
let _aiTrainer = null;
defProc({
  id: 'KILabor', cat: 'ai', short: 'KI', kind: 'global', widget: 'ailab',
  desc: 'Trainiert NoiseX, StarX oder BlurX mit deinen eigenen Aufnahmen weiter (Feintuning im Browser, in einem Hintergrund-Worker). Das Ergebnis wird in diesem Browser gespeichert und automatisch verwendet; Export/Import als JSON. Rauschen: aus einem einzelnen verrauschten Bild (Neighbor2Neighbor) oder zwei Bildern mit unabhängigem Rauschen (z. B. zwei Halbstapel aus ImageIntegration). Sterne: Bild + sternlose Version oder sternloses Bild + simulierte Sterne. Schärfe: selbstüberwacht aus einer linearen Aufnahme.',
  params: [pSel('net', 'Netz', 'noise', [['noise', 'NoiseX – Rauschen'], ['star', 'StarX – Sterne'], ['blur', 'BlurX – Schärfe']], { g: 'Netz & Daten' }),
    pSel('modeNoise', 'Trainingsdaten', 'ne2ne', aiModeOpts('noise'), { g: 'Netz & Daten', when: p => p.net === 'noise' }),
    pSel('modeStar', 'Trainingsdaten', 'pair', aiModeOpts('star'), { g: 'Netz & Daten', when: p => p.net === 'star' }),
    pSel('modeBlur', 'Trainingsdaten', 'blur', aiModeOpts('blur'), { g: 'Netz & Daten', when: p => p.net === 'blur' }),
    pView('src', 'Bild (Eingabe / Bild A)', { g: 'Netz & Daten' }),
    pView('tgt', 'Ziel (sternlos / Bild B)', { g: 'Netz & Daten', when: p => AI_MODES[aiModeOf(p)].needT }),
    pInt('steps', 'Trainingsschritte', 150, 5, 5000, { g: 'Training' }), pInt('batch', 'Ausschnitte je Schritt', 4, 1, 16, { g: 'Training' }),
    pSel('patch', 'Ausschnittgröße', '64', [['48', '48 px'], ['64', '64 px'], ['96', '96 px'], ['128', '128 px']], { g: 'Training' }),
    pNum('lr', 'Lernrate', 2e-4, 1e-5, 3e-3, 1e-5, { g: 'Training', log: true, digits: 5 }),
    pSel('init', 'Startgewichte', 'current', [['current', 'Aktives Modell (Feintuning)'], ['werk', 'Werksmodell']], { g: 'Training' })],
  async run(img, p, ctx) {
    const mode = aiModeOf(p), md = AI_MODES[mode], net = md.net, info = AI_NETS[net];
    const A = ctx.getView(p.src); let B = null;
    if (md.needT) { B = ctx.getView(p.tgt); if (!A.img.sameSize(B.img) || A.img.nc !== B.img.nc) throw new Error('Bild und Ziel müssen gleich groß sein und gleich viele Kanäle haben'); if (A.id === B.id) throw new Error('Bild und Ziel müssen verschiedene Bilder sein'); }
    const P = +p.patch, img0 = A.img, w = img0.w, h = img0.h, need = md.crop(P);
    if (w < need || h < need) throw new Error(`Bild zu klein für ${P}-px-Ausschnitte (mindestens ${need}×${need} px)`);
    const base = p.init === 'werk' ? aiFactory(net) : await aiGetModel(net, 'auto');
    let fwhm = 3;
    if (mode === 'blur') {
      const r = aiImageFWHM(luminanceOf(img0), w, h);
      if (r.n >= 10) fwhm = r.fwhm; ctx.log(`KI-Labor: PSF-FWHM des Bildes ${fwhm.toFixed(2)} px (${r.n} Sterne) – scharfe Vorlage durch 2×2-Binning: ${(fwhm / 2).toFixed(2)} px`);
    }
    // Normierung wie bei der Anwendung: Median und Rauschen des ganzen Bildes je Kanal
    const C = mode === 'blur' ? img0.nc : Math.min(3, img0.nc), stats = img0.ch.slice(0, C).map(c => aiNorm(c, w, h));
    const nCrops = Math.max(24, Math.min(256, Math.ceil(p.steps * p.batch / 3))), CS = Math.min(Math.min(w, h), Math.max(need, Math.min(256, 2 * need)));
    const bank = [];
    let rs = 2463534242; const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
    for (let k = 0; k < nCrops; k++) {
      const x0 = Math.floor(rnd() * (w - CS + 1)), y0 = Math.floor(rnd() * (h - CS + 1)), cut = im => Array.from({ length: C }, (_, c) => { const o = new Float32Array(CS * CS), s = im.ch[c]; for (let y = 0; y < CS; y++) o.set(s.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + CS), y * CS); return o; });
      bank.push({ c: C, w: CS, h: CS, d: cut(img0), t: B ? cut(B.img) : null, m: stats.map(s => s.m), s: stats.map(s => s.sq || s.s) }); // 8-Bit: Untergrenze für σ
    }
    const cfg = { mode, cin: info.cin, cout: info.cout, patch: P, batch: p.batch, steps: p.steps, lr: p.lr, loss: md.loss, fwhm, seed: (Date.now() & 0x7fffffff) | 1 };
    ctx.log(`KI-Labor: ${info.title} · ${md.label} · ${nCrops} Ausschnitte à ${CS}² px · ${p.steps} Schritte × ${p.batch} × ${P}² px · Start: ${aiModelLabel(base)}`);
    const src = nnCore.toString() + '\n' + nnTrainWorkerMain.toString() + '\nnnTrainWorkerMain();';
    let worker;
    try { worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); }
    catch (e) { throw new Error('Training benötigt Web-Worker – in dieser Umgebung nicht verfügbar'); }
    _aiTrainer = worker;
    const t0 = now(), hist = [];
    aiNotify({ type: 'start', net, steps: p.steps });
    let last = base.flat, stopped = false, first = null, lastAvg = null;
    const result = await new Promise((resolve, reject) => {
      const poll = setInterval(() => { if (ctx.job.isCancelled && !stopped) { stopped = true; worker.postMessage({ cmd: 'stop' }); ctx.log('KI-Labor: Stopp angefordert – aktueller Stand wird gespeichert …'); } }, 200);
      worker.onmessage = e => {
        const d = e.data;
        if (d.type === 'progress') {
          hist.push(d.avg); if (first === null) first = d.loss; lastAvg = d.avg;
          const eta = d.step > 2 ? (d.sec / d.step) * (p.steps - d.step) : 0;
          if (ctx.job.root.onProgress) ctx.job.root.onProgress(d.step / p.steps, `${t('Schritt')} ${d.step}/${p.steps} · ${t('Verlust')} ${d.avg.toFixed(4)}${eta ? ' · ~' + fmtDur(eta) : ''}`);
          aiNotify({ type: 'progress', net, step: d.step, steps: p.steps, loss: d.loss, avg: d.avg });
        } else if (d.type === 'weights') last = d.flat;
        else if (d.type === 'done') { clearInterval(poll); resolve(d); }
        else if (d.type === 'error') { clearInterval(poll); reject(new Error('Training: ' + d.message)); }
      };
      worker.onerror = err => { clearInterval(poll); reject(new Error('Training-Worker: ' + (err.message || 'Fehler – evtl. zu wenig Speicher'))); };
      worker.postMessage({ cmd: 'train', spec: base.spec, flat: base.flat, bank, cfg });
    }).finally(() => { worker.terminate(); _aiTrainer = null; });
    const steps = result.steps || 0, dur = (now() - t0) / 1000;
    if (!steps) { aiNotify({ type: 'end', net }); throw new Error('Training beendet, bevor ein Schritt abgeschlossen war'); }
    const prevSteps = base.source === 'eigen' ? (base.meta.steps || 0) : 0;
    const meta = { net, mode, modeLabel: md.label, steps: prevSteps + steps, views: [A.id, B && B.id].filter(Boolean).join(' + '), date: new Date().toISOString().slice(0, 10),
      base: base.source === 'eigen' ? 'eigenes Modell' : 'Werksmodell', loss: lastAvg, fwhm: mode === 'blur' ? fwhm : undefined };
    const saved = await aiSaveCustom(net, base.spec, result.flat || last, meta);
    aiNotify({ type: 'end', net, hist });
    ctx.log(`KI-Labor: ${steps} Schritte in ${fmtDur(dur)} · Verlust ${first !== null ? first.toFixed(4) : '–'} → ${lastAvg !== null ? lastAvg.toFixed(4) : '–'}${stopped ? ' (vorzeitig gestoppt)' : ''} · ${saved ? 'in diesem Browser gespeichert – ' + info.title + ' verwendet jetzt das eigene Modell' : 'nur für diese Sitzung aktiv (Browserspeicher nicht verfügbar)'}`, 'ok');
    return { report: { title: 'KI-Labor – ' + info.title, columns: ['Modus', 'Schritte', 'Verlust Anfang', 'Verlust Ende', 'Dauer'], rows: [[md.label, String(steps), first !== null ? first.toFixed(4) : '–', lastAvg !== null ? lastAvg.toFixed(4) : '–', fmtDur(dur)]] } };
  }
});
// Sterngröße eines Bildes für das BlurX-Training: Median der Moffat-Anpassungen an bis zu 400 Sterne aller Helligkeiten
// (nur die hellsten Sterne wären aufgebläht, in Nebeln würden Filamente als Sterne gemessen)
function aiImageFWHM(L, w, h) {
  const st = detectStars(L, w, h, { sensitivity: 5, maxStars: 3000, maxEcc: 0.5 }).filter(q => !q.sat), fws = [];
  for (let i = 0, k = Math.max(1, Math.floor(st.length / 400)); i < st.length; i += k) { const r = fitPSF(L, w, h, st[i], 'moffat'); if (r && r.rmsRel < 0.25 && r.fwhm > 0.6 && r.fwhm < 30) fws.push(r.fwhm); }
  fws.sort((a, b) => a - b);
  return { fwhm: fws.length ? fws[fws.length >> 1] : 3, n: fws.length };
}
function aiModeOf(p) { return p.net === 'star' ? p.modeStar : p.net === 'blur' ? p.modeBlur : p.modeNoise; }
function fmtDur(s) { s = Math.round(s); return s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1) + ' h'; }
async function aiExportModel(net) {
  const rec = await aiGetModel(net, 'auto'), info = AI_NETS[net];
  const d = { format: 'sidera-unet-1', net, arch: rec.spec.arch, layers: rec.spec.layers, dtype: rec.source === 'eigen' ? 'f32' : 'f16', weights: NN.encodeFlat(rec.flat, rec.source === 'eigen' ? 'f32' : 'f16'), meta: Object.assign({}, rec.meta, { exported: new Date().toISOString(), source: rec.source }) };
  await saveBlob(`${info.file}-${rec.source === 'eigen' ? 'eigen' : 'werk'}.json`, new Blob([JSON.stringify(d)], { type: 'application/json' }));
}
async function aiImportModel(file) {
  const d = JSON.parse(await file.text());
  if (d.format !== 'sidera-unet-1') throw new Error('Keine Sidera-KI-Modelldatei');
  const net = d.net || (d.meta && d.meta.net); if (!AI_NETS[net]) throw new Error('Unbekanntes Netz in der Datei');
  const ref = aiFactory(net).spec;
  if (JSON.stringify(ref.layers) !== JSON.stringify(d.layers)) throw new Error('Architektur passt nicht zu ' + AI_NETS[net].title);
  const flat = NN.decodeFlat(d); NN.build({ arch: d.arch, layers: d.layers }, flat);
  await aiSaveCustom(net, { arch: d.arch, layers: d.layers }, flat, Object.assign({}, d.meta, { imported: new Date().toISOString().slice(0, 10) }));
  return net;
}
function aiCreditsBody() {
  const rows = AI_DATA_CREDITS.map(r => el('tr', {}, ...r.map(c => el('td', { text: c }))));
  return el('div', {},
    el('p', { text: 'Die Werksmodelle von NoiseX, StarX und BlurX wurden für Sidera mit diesen echten astronomischen Aufnahmen vortrainiert (aus öffentlichen Beispieldatensätzen; jeweils rechts der Herkunftsort). Ergänzend wurden Rauschen, Sterne und PSFs simuliert, weil sich für Sternentfernung und Schärfung keine perfekten Zielbilder messen lassen. In einer zweiten Trainingsrunde kamen hinzu: helle Sterne mit langen Beugungsspikes, Halos und Reflexringen (StarX), Fokusfehler, Nachführfehler, Astigmatismus und Koma (BlurX) sowie ein Verlust, der Strukturen der Objekte stärker gewichtet (NoiseX). Die Netze sind klein (≈ 340 000 Parameter je Netz) und auf einer CPU trainiert – sie erreichen nicht die Qualität großer kommerzieller Werkzeuge, lassen sich aber im KI-Labor mit eigenen Aufnahmen verbessern.' }),
    el('div', { class: 'report-wrap' }, el('table', { class: 'report' }, el('thead', {}, el('tr', {}, el('th', { text: 'Daten' }), el('th', { text: 'Quelle / Danksagung' }), el('th', { text: 'Bezug über' }), el('th', { text: 'Netze' }))), el('tbody', {}, ...rows))),
    el('p', { class: 'muted sm', text: 'The Digitized Sky Surveys were produced at the Space Telescope Science Institute under U.S. Government grant NAG W-2166. This publication makes use of data products from the Two Micron All Sky Survey, the Wide-field Infrared Survey Explorer and the Spitzer Space Telescope (NASA/JPL-Caltech).' }));
}
