// =====================================================================
//  Prozesse: Hintergrundmodellierung (ABE, DBE), Rauschreduzierung,
//  Schärfen & Faltung
// =====================================================================

function polyTerms(d) { const t = []; for (let i = 0; i <= d; i++) for (let j = 0; j <= d - i; j++) t.push([i, j]); return t; }
function polyFit(S, terms, key) {
  const m = terms.length, A = Array.from({ length: m }, () => new Array(m).fill(0)), b = new Array(m).fill(0), bs = new Float64Array(m);
  for (const s of S) {
    for (let k = 0; k < m; k++) bs[k] = Math.pow(s.u, terms[k][0]) * Math.pow(s.v, terms[k][1]);
    const val = key(s);
    for (let a = 0; a < m; a++) { b[a] += bs[a] * val; for (let c = 0; c < m; c++) A[a][c] += bs[a] * bs[c]; }
  }
  for (let a = 0; a < m; a++) A[a][a] += 1e-9 * (1 + A[a][a]);
  const sol = solveLinear(A, b);
  if (sol) return sol;
  const z = new Array(m).fill(0); z[0] = S.reduce((q, s) => q + key(s), 0) / Math.max(1, S.length); return z;
}
function polyEval(coef, terms, u, v) { let s = 0; for (let k = 0; k < terms.length; k++) s += coef[k] * Math.pow(u, terms[k][0]) * Math.pow(v, terms[k][1]); return s; }
// Robuster Kastenwert pro Kanal (Sterne im Kasten werden verworfen)
function boxSampleValues(img, L, x, y, r) {
  const w = img.w, h = img.h, idx = [];
  for (let dy = -r; dy <= r; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -r; dx <= r; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; idx.push(yy * w + xx); } }
  if (idx.length < 4) return null;
  const Lv = Float32Array.from(idx.map(i => L[i])), mL = medianOf(Lv), sL = madOf(Lv, mL) * 1.4826;
  const keep = idx.filter(i => L[i] <= mL + 2.5 * sL + 1e-9);
  const vals = img.ch.map(ch => medianOf(Float32Array.from(keep.map(i => ch[i]))));
  return { vals, L: mL, spread: sL };
}
function sampleRejection(S, tol, fitFn) {
  let acc = S.slice();
  for (let it = 0; it < 4; it++) {
    const pred = fitFn(acc);
    const res = Float32Array.from(S.map(s => s.L - pred(s))), m = medianOf(res), sg = Math.max(1e-7, madOf(res, m) * 1.4826);
    const next = S.filter((s, i) => res[i] - m <= tol * sg && res[i] - m >= -3 * tol * sg);
    if (next.length < 6 || next.length === acc.length) { if (next.length >= 6) acc = next; break; }
    acc = next;
  }
  S.forEach(s => (s.rejected = !acc.includes(s)));
  return acc;
}
function applyBackgroundModel(img, models, mode) {
  const out = img.blank();
  for (let c = 0; c < img.nc; c++) {
    const M = models[c], s = img.ch[c], d = out.ch[c], med = medianOf(sampleOf(M, 1e6));
    if (mode === 'divide') for (let i = 0; i < s.length; i++) d[i] = M[i] > 1e-6 ? s[i] / M[i] * med : s[i];
    else if (mode === 'subtract') for (let i = 0; i < s.length; i++) d[i] = s[i] - M[i] + med;
    else d.set(s);
  }
  return out.clamp01();
}
function modelImage(img, models) { const o = new Img(img.w, img.h, img.nc, models.map(m => Float32Array.from(m))); return o.clamp01(); }

defProc({
  id: 'AutomaticBackgroundExtractor', cat: 'background', short: 'ABE',
  desc: 'Modelliert Gradienten (Lichtverschmutzung, Vignettierung) automatisch mit einem 2D-Polynom aus einem Raster von Hintergrundproben und zieht sie ab bzw. teilt durch sie.',
  params: [pInt('perRow', 'Proben pro Zeile', 16, 4, 60), pInt('radius', 'Probenradius (px)', 8, 2, 50), pInt('degree', 'Polynomgrad', 4, 1, 6),
    pNum('tolerance', 'Toleranz (σ)', 1.5, 0.3, 10, 0.1), pSel('correction', 'Korrektur', 'subtract', [['subtract', 'Subtraktion (Lichtverschmutzung)'], ['divide', 'Division (Vignettierung)'], ['none', 'Keine (nur Modell)']]),
    pBool('model', 'Hintergrundmodell als neues Bild', false)],
  async run(img, p, ctx) {
    const L = luminanceOf(img), w = img.w, h = img.h, nx = p.perRow, ny = Math.max(3, Math.round(nx * h / w)), S = [];
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = Math.round((i + 0.5) * w / nx), y = Math.round((j + 0.5) * h / ny), b = boxSampleValues(img, L, x, y, p.radius);
      if (b && b.vals.every(v => v > 0)) S.push({ x, y, u: 2 * x / w - 1, v: 2 * y / h - 1, ...b });
    }
    await ctx.job.step(0.3, 'Proben');
    if (S.length < 6) throw new Error('Zu wenige gültige Hintergrundproben');
    const terms = polyTerms(p.degree);
    const acc = sampleRejection(S, p.tolerance, set => { const c = polyFit(set, terms, s => s.L); return s => polyEval(c, terms, s.u, s.v); });
    ctx.log(`ABE: ${acc.length} von ${S.length} Proben verwendet, Polynomgrad ${p.degree}`);
    const models = [];
    for (let c = 0; c < img.nc; c++) {
      const coef = polyFit(acc, terms, s => s.vals[c]);
      models.push(evalOnGrid(w, h, (x, y) => polyEval(coef, terms, 2 * x / w - 1, 2 * y / h - 1)));
      await ctx.job.step(0.3 + 0.6 * (c + 1) / img.nc, 'Modell');
    }
    const res = { img: p.correction === 'none' ? null : applyBackgroundModel(img, models, p.correction), outputs: [] };
    if (p.model || p.correction === 'none') res.outputs.push({ id: ctx.viewId + '_ABE', img: modelImage(img, models) });
    return res;
  }
});
function dbeAutoSamples(img, perRow = 12, radius = 10, tolerance = 1.0) {
  const L = luminanceOf(img), w = img.w, h = img.h, nx = perRow, ny = Math.max(3, Math.round(nx * h / w)), S = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = Math.round((i + 0.5) * w / nx), y = Math.round((j + 0.5) * h / ny), b = boxSampleValues(img, L, x, y, radius);
    if (b && b.vals.every(v => v > 0)) S.push({ x, y, u: x / w, v: y / w, ...b });
  }
  if (S.length < 6) return S.map(s => ({ x: s.x, y: s.y }));
  const terms = polyTerms(2);
  const acc = sampleRejection(S, tolerance * 2, set => { const c = polyFit(set, terms, s => s.L); return s => polyEval(c, terms, s.u, s.v); });
  return acc.map(s => ({ x: s.x, y: s.y }));
}
function tpsSolve(pts, vals, lambda) {
  const n = pts.length, N = n + 3, A = new Float64Array(N * N), b = new Float64Array(N);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) { const r2 = (pts[i].u - pts[j].u) ** 2 + (pts[i].v - pts[j].v) ** 2; A[i * N + j] = r2 > 0 ? 0.5 * r2 * Math.log(r2) : 0; }
    A[i * N + i] += lambda;
    A[i * N + n] = 1; A[i * N + n + 1] = pts[i].u; A[i * N + n + 2] = pts[i].v;
    A[n * N + i] = 1; A[(n + 1) * N + i] = pts[i].u; A[(n + 2) * N + i] = pts[i].v;
    b[i] = vals[i];
  }
  const x = solveDense(A, b, N);
  if (!x) return null;
  return (u, v) => { let s = x[n] + x[n + 1] * u + x[n + 2] * v; for (let i = 0; i < n; i++) { const r2 = (u - pts[i].u) ** 2 + (v - pts[i].v) ** 2; if (r2 > 0) s += x[i] * 0.5 * r2 * Math.log(r2); } return s; };
}
defProc({
  id: 'DynamicBackgroundExtraction', cat: 'background', short: 'DBE', widget: 'dbe',
  desc: 'Hintergrundmodell aus frei platzierten Proben (Antippen im Bild setzt/entfernt Proben) mit glättenden Thin-Plate-Splines – ideal für komplexe Gradienten.',
  summary: p => `${(p.samples || []).length || 'automatische'} Proben · Toleranz ${p.tolerance} · Glättung ${p.smoothing} · ${p.correction === 'divide' ? 'Division' : p.correction === 'none' ? 'nur Modell' : 'Subtraktion'}`,
  params: [pHid('samples', []), pInt('perRow', 'Proben pro Zeile (automatisch)', 12, 4, 40), pInt('radius', 'Probenradius (px)', 10, 2, 60),
    pNum('tolerance', 'Toleranz (σ)', 1.0, 0.2, 8, 0.1), pNum('smoothing', 'Glättung', 0.4, 0, 1, 0.01),
    pSel('correction', 'Korrektur', 'subtract', [['subtract', 'Subtraktion (Lichtverschmutzung)'], ['divide', 'Division (Vignettierung)'], ['none', 'Keine (nur Modell)']]),
    pBool('model', 'Hintergrundmodell als neues Bild', false)],
  async run(img, p, ctx) {
    let samples = (p.samples || []).filter(s => s.x >= 0 && s.y >= 0 && s.x < img.w && s.y < img.h);
    if (!samples.length) { samples = dbeAutoSamples(img, p.perRow, p.radius, p.tolerance); ctx.log(`DBE: ${samples.length} Proben automatisch erzeugt`); }
    const L = luminanceOf(img), w = img.w, h = img.h, S = [];
    for (const s of samples) { const b = boxSampleValues(img, L, Math.round(s.x), Math.round(s.y), p.radius); if (b && b.vals.every(v => v > 0)) S.push({ x: s.x, y: s.y, u: s.x / w, v: s.y / w, ...b }); }
    if (S.length < 4) throw new Error('Zu wenige gültige Proben (mindestens 4)');
    const vals = Float32Array.from(S.map(s => s.L)), m = medianOf(vals), sg = Math.max(1e-7, madOf(vals, m) * 1.4826);
    const acc = S.filter(s => s.L - m <= p.tolerance * 3 * sg && m - s.L <= p.tolerance * 6 * sg);
    ctx.log(`DBE: ${acc.length} von ${S.length} Proben verwendet`);
    if (acc.length < 4) throw new Error('Nach der Toleranzprüfung bleiben zu wenige Proben – Toleranz erhöhen');
    const lambda = 1e-4 * Math.pow(10, 4 * p.smoothing) * acc.length / 50, models = [];
    for (let c = 0; c < img.nc; c++) {
      const f = tpsSolve(acc, acc.map(s => s.vals[c]), lambda);
      if (!f) throw new Error('Spline-Gleichungssystem nicht lösbar – Proben überprüfen');
      models.push(evalOnGrid(w, h, (x, y) => f(x / w, y / w)));
      await ctx.job.step((c + 1) / img.nc, 'Modell');
    }
    const res = { img: p.correction === 'none' ? null : applyBackgroundModel(img, models, p.correction), outputs: [] };
    if (p.model || p.correction === 'none') res.outputs.push({ id: ctx.viewId + '_DBE', img: modelImage(img, models) });
    return res;
  }
});

// ---------- Rauschreduzierung ----------
const MLT_PARAMS = [pInt('layers', 'Wavelet-Layer', 4, 1, 8), pSel('target', 'Anwenden auf', 'lum', TARGET_OPTS), pBool('residual', 'Residuum behalten', true)];
const MLT_DEF = [[3, 0.5], [2, 0.5], [1, 0.5], [0.5, 0.5], [0.5, 0.3], [0.5, 0.2], [0.5, 0.1], [0.5, 0.1]];
for (let j = 1; j <= 8; j++) {
  const g = `Layer ${j} · ${2 ** (j - 1)} px`, on = p => p.layers >= j;
  MLT_PARAMS.push(pBool('on' + j, 'Layer aktiv', true, { g, when: on }), pNum('bias' + j, 'Bias (Schärfen > 0)', 0, -1, 5, 0.01, { g, when: on }),
    pBool('nr' + j, 'Rauschreduzierung', j <= 4, { g, when: on }), pNum('thr' + j, 'Schwelle (σ)', MLT_DEF[j - 1][0], 0, 10, 0.05, { g, when: p => on(p) && p['nr' + j] }),
    pNum('amt' + j, 'Stärke', MLT_DEF[j - 1][1], 0, 1, 0.01, { g, when: p => on(p) && p['nr' + j] }));
}
async function mltChannel(src, w, h, p, job) {
  const noise = noiseSigma(src, w, h), out = new Float32Array(src.length);
  const residual = await atrousStream(src, w, h, p.layers, (j, wl) => {
    const k = j + 1; if (!p['on' + k]) return;
    const T = p['nr' + k] ? p['thr' + k] * noise * B3_NOISE[j] : 0, a = p['amt' + k], g = 1 + p['bias' + k];
    for (let i = 0; i < wl.length; i++) {
      let v = wl[i];
      if (T > 0) { const av = Math.abs(v), st = av > T ? (v > 0 ? av - T : T - av) : 0; v = v * (1 - a) + st * a; }
      out[i] += v * g;
    }
  }, job);
  if (p.residual) for (let i = 0; i < out.length; i++) out[i] += residual[i];
  return out;
}
defProc({
  id: 'MultiscaleLinearTransform', cat: 'noise', short: 'MLT',
  desc: 'Wavelet-Zerlegung (à trous, B3-Spline) mit Rauschreduzierung (weiches Schwellwertverfahren) und Bias pro Skala – für Entrauschen und Schärfen. Standard: lineare Rauschreduzierung.',
  params: MLT_PARAMS,
  run: (img, p, ctx) => applyTarget(img, p.target, (ch, c, job) => mltChannel(ch, img.w, img.h, p, job), ctx.job)
});
function tgvCore(f, w, h, lam, a1, a0, iters) {
  // Primal-duales TGV²-Verfahren (Chambolle–Pock). Innenpixel laufen ohne Randabfragen, Randpixel über dieselben Formeln mit Nullen.
  const n = w * h, u = f.slice(), ub = f.slice(), w1 = new Float32Array(n), w2 = new Float32Array(n), wb1 = new Float32Array(n), wb2 = new Float32Array(n);
  const p1 = new Float32Array(n), p2 = new Float32Array(n), q11 = new Float32Array(n), q22 = new Float32Array(n), q12 = new Float32Array(n);
  const tau = 1 / Math.sqrt(12), sig = 1 / Math.sqrt(12), lamA = typeof lam === 'number' ? null : lam, lamC = typeof lam === 'number' ? lam : 0, a1q = a1 * a1, a0q = a0 * a0;
  // u-Schritt: (u + τ·div p + τλf)/(1 + τλ) = (u + τ·div p)·ka + kb – Faktoren einmal vorab
  const ka = new Float32Array(n), kb = new Float32Array(n);
  for (let i = 0; i < n; i++) { const l = lamA ? lamA[i] : lamC, k = 1 / (1 + tau * l); ka[i] = k; kb[i] = tau * l * f[i] * k; }
  const dual = (i, lx, ly) => {
    const gx = (lx ? ub[i + 1] - ub[i] : 0) - wb1[i], gy = (ly ? ub[i + w] - ub[i] : 0) - wb2[i];
    let a = p1[i] + sig * gx, b = p2[i] + sig * gy; const nr = Math.sqrt(a * a + b * b) / a1; if (nr > 1) { a /= nr; b /= nr; } p1[i] = a; p2[i] = b;
    const e11 = lx ? wb1[i + 1] - wb1[i] : 0, e22 = ly ? wb2[i + w] - wb2[i] : 0, e12 = 0.5 * ((ly ? wb1[i + w] - wb1[i] : 0) + (lx ? wb2[i + 1] - wb2[i] : 0));
    let c = q11[i] + sig * e11, d = q22[i] + sig * e22, e = q12[i] + sig * e12; const nq = Math.sqrt(c * c + d * d + 2 * e * e) / a0; if (nq > 1) { c /= nq; d /= nq; e /= nq; }
    q11[i] = c; q22[i] = d; q12[i] = e;
  };
  const primal = (i, lx, ly, fx, fy) => {
    const div = (lx ? p1[i] : 0) - (fx ? p1[i - 1] : 0) + (ly ? p2[i] : 0) - (fy ? p2[i - w] : 0);
    const uo = u[i], un = (uo + tau * div) * ka[i] + kb[i];
    u[i] = un; ub[i] = 2 * un - uo;
    const d1 = (lx ? q11[i] : 0) - (fx ? q11[i - 1] : 0) + (ly ? q12[i] : 0) - (fy ? q12[i - w] : 0);
    const d2 = (lx ? q12[i] : 0) - (fx ? q12[i - 1] : 0) + (ly ? q22[i] : 0) - (fy ? q22[i - w] : 0);
    const w1o = w1[i], w1n = w1o + tau * (p1[i] + d1); w1[i] = w1n; wb1[i] = 2 * w1n - w1o;
    const w2o = w2[i], w2n = w2o + tau * (p2[i] + d2); w2[i] = w2n; wb2[i] = 2 * w2n - w2o;
  };
  for (let it = 0; it < iters; it++) {
    for (let y = 0; y < h - 1; y++) {
      const o = y * w, e = o + w - 1;
      for (let i = o; i < e; i++) {
        const u0 = ub[i], v1 = wb1[i], v2 = wb2[i];
        let a = p1[i] + sig * (ub[i + 1] - u0 - v1), b = p2[i] + sig * (ub[i + w] - u0 - v2); const s1 = a * a + b * b; if (s1 > a1q) { const k = a1 / Math.sqrt(s1); a *= k; b *= k; } p1[i] = a; p2[i] = b;
        let c = q11[i] + sig * (wb1[i + 1] - v1), d = q22[i] + sig * (wb2[i + w] - v2), g = q12[i] + sig * (0.5 * ((wb1[i + w] - v1) + (wb2[i + 1] - v2)));
        const s2 = c * c + d * d + 2 * g * g; if (s2 > a0q) { const k = a0 / Math.sqrt(s2); c *= k; d *= k; g *= k; }
        q11[i] = c; q22[i] = d; q12[i] = g;
      }
      dual(e, false, true);
    }
    for (let x = 0, o = (h - 1) * w; x < w; x++) dual(o + x, x < w - 1, false);
    for (let x = 0; x < w; x++) primal(x, x < w - 1, h > 1, x > 0, false);
    for (let y = 1; y < h - 1; y++) {
      const o = y * w, e = o + w - 1;
      primal(o, w > 1, true, false, true);
      for (let i = o + 1; i < e; i++) {
        const div = p1[i] - p1[i - 1] + p2[i] - p2[i - w];
        const uo = u[i], un = (uo + tau * div) * ka[i] + kb[i];
        u[i] = un; ub[i] = 2 * un - uo;
        const d1 = q11[i] - q11[i - 1] + q12[i] - q12[i - w], d2 = q12[i] - q12[i - 1] + q22[i] - q22[i - w];
        const w1o = w1[i], w1n = w1o + tau * (p1[i] + d1); w1[i] = w1n; wb1[i] = 2 * w1n - w1o;
        const w2o = w2[i], w2n = w2o + tau * (p2[i] + d2); w2[i] = w2n; wb2[i] = 2 * w2n - w2o;
      }
      if (e > o) primal(e, false, true, true, true);
    }
    if (h > 1) for (let x = 0, o = (h - 1) * w; x < w; x++) primal(o + x, x < w - 1, false, x > 0, true);
  }
  return u;
}
let _tgvPool = null;
function tgvPool() {
  if (_tgvPool !== null) return _tgvPool;
  try {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL || typeof navigator === 'undefined') return (_tgvPool = false);
    const src = rsCore.toString() + '\n' + tgvCore.toString() + `
let K = null;
self.onmessage = e => {
  const d = e.data;
  if (d.rust) { try { K = rsCore(d.rust); } catch (err) { K = null; } return; }
  const u = (K && K.tgv(d.f, d.w, d.h, d.lam, d.a1, d.a0, d.iters)) || tgvCore(d.f, d.w, d.h, d.lam, d.a1, d.a0, d.iters);
  self.postMessage({ u }, [u.buffer]);
};`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
    _tgvPool = { workers: Array.from({ length: n }, () => new Worker(url)) };
    if (rsKernel()) for (const w of _tgvPool.workers) w.postMessage({ rust: RS.mod });
  } catch (e) { _tgvPool = false; }
  return _tgvPool;
}
function tgvPoolReset() { if (_tgvPool) for (const w of _tgvPool.workers) w.terminate(); _tgvPool = null; }
async function tgvDenoise(src, w, h, p, job) {
  const sigma = Math.max(1e-6, noiseSigma(src, w, h)), med = medianOf(sampleOf(src, 1e6));
  const f = new Float32Array(src.length); for (let i = 0; i < f.length; i++) f[i] = src[i] / sigma;
  const lam0 = 1 / (2 * p.strength);
  let lam = lam0;
  if (p.protection > 0) { lam = new Float32Array(f.length); for (let i = 0; i < f.length; i++) { const s = (src[i] - med) / sigma; lam[i] = lam0 * (1 + 10 * p.protection * clamp01(s / 25)); } }
  const T = 320, ov = 20, out = new Float32Array(f.length), wsum = new Float32Array(f.length);
  const tiles = []; for (let ty = 0; ty < h; ty += T) for (let tx = 0; tx < w; tx += T) tiles.push([tx, ty]);
  const prep = t => {
    const [tx, ty] = tiles[t], x0 = Math.max(0, tx - ov), y0 = Math.max(0, ty - ov), x1 = Math.min(w, tx + T + ov), y1 = Math.min(h, ty + T + ov), tw = x1 - x0, th = y1 - y0;
    const sub = new Float32Array(tw * th), sl = typeof lam === 'number' ? lam : new Float32Array(tw * th);
    for (let y = 0; y < th; y++) { sub.set(f.subarray((y + y0) * w + x0, (y + y0) * w + x1), y * tw); if (typeof lam !== 'number') sl.set(lam.subarray((y + y0) * w + x0, (y + y0) * w + x1), y * tw); }
    return { x0, y0, tw, th, sub, sl };
  };
  const blend = (q, r) => {
    const { x0, y0, tw, th } = q;
    for (let y = 0; y < th; y++) for (let x = 0; x < tw; x++) {
      const gx = x + x0, gy = y + y0;
      const wx = Math.min(1, (gx === 0 ? ov : x + 1) / ov, (gx === w - 1 ? ov : tw - x) / ov), wy = Math.min(1, (gy === 0 ? ov : y + 1) / ov, (gy === h - 1 ? ov : th - y) / ov);
      const wt = Math.max(1e-3, wx * wy), k = gy * w + gx; out[k] += r[y * tw + x] * wt; wsum[k] += wt;
    }
  };
  const pool = tiles.length > 1 ? tgvPool() : false;
  if (pool) {
    await new Promise((resolve, reject) => {
      let next = 0, done = 0, failed = false;
      const start = wk => {
        if (next >= tiles.length || failed) return;
        const t = next++, q = prep(t);
        wk.onmessage = e => {
          if (failed) return;
          if (job.isCancelled) { failed = true; tgvPoolReset(); reject(new Cancelled()); return; }
          blend(q, e.data.u); done++;
          if (job.root.onProgress) job.root.onProgress(job.a + (job.b - job.a) * done / tiles.length, `TGV Kachel ${done}/${tiles.length}`);
          if (done === tiles.length) resolve(); else start(wk);
        };
        wk.onerror = err => { if (failed) return; failed = true; tgvPoolReset(); reject(new Error('TGV-Worker: ' + (err.message || 'Fehler'))); };
        const msg = { f: q.sub, w: q.tw, h: q.th, lam: q.sl, a1: 1, a0: p.smoothness, iters: p.iterations };
        wk.postMessage(msg, typeof q.sl === 'number' ? [q.sub.buffer] : [q.sub.buffer, q.sl.buffer]);
      };
      pool.workers.forEach(start);
    });
  } else {
    for (let t = 0; t < tiles.length; t++) {
      const q = prep(t), K = rsKernel(q.sub.length);
      blend(q, (K && K.tgv(q.sub, q.tw, q.th, q.sl, 1, p.smoothness, p.iterations)) || tgvCore(q.sub, q.tw, q.th, q.sl, 1, p.smoothness, p.iterations));
      await job.step((t + 1) / tiles.length, `TGV Kachel ${t + 1}/${tiles.length}`);
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = out[i] / wsum[i] * sigma;
  return out;
}
defProc({
  id: 'TGVDenoise', cat: 'noise', short: 'TGV',
  desc: 'Rauschreduzierung über Total Generalized Variation (2. Ordnung): glättet Rauschen, erhält Kanten und vermeidet Treppeneffekte. Stärke ist relativ zum gemessenen Rauschen.',
  params: [pNum('strength', 'Stärke', 1.5, 0.1, 20, 0.05, { log: true }), pNum('smoothness', 'Glätte (α₀/α₁)', 2, 1, 10, 0.1), pInt('iterations', 'Iterationen', 120, 20, 1000),
    pSel('target', 'Anwenden auf', 'lum', TARGET_OPTS), pNum('protection', 'Schutz heller Strukturen', 0.3, 0, 1, 0.01)],
  run: (img, p, ctx) => applyTarget(img, p.target, (ch, c, job) => tgvDenoise(ch, img.w, img.h, p, job), ctx.job)
});

// ---------- Schärfen & Faltung ----------
async function deconvolve(f, w, h, sigma, p, job) {
  const k = gaussKernel(sigma), n = f.length, base = f.map(v => Math.max(1e-6, v));
  let u = base.slice();
  for (let it = 0; it < p.iterations; it++) {
    const est = convolveSep(u, w, h, k);
    if (p.algorithm === 'vc') {
      for (let i = 0; i < n; i++) u[i] = Math.max(0, u[i] + (base[i] - est[i]));
    } else {
      let ratio = new Float32Array(n); for (let i = 0; i < n; i++) ratio[i] = base[i] / Math.max(1e-7, est[i]);
      if (p.regularization > 0) { const sm = gaussBlur(ratio, w, h, 0.8), r = p.regularization; for (let i = 0; i < n; i++) ratio[i] = ratio[i] * (1 - r) + sm[i] * r; }
      const corr = convolveSep(ratio, w, h, k);
      for (let i = 0; i < n; i++) u[i] = Math.min(2, u[i] * corr[i]);
    }
    await job.step((it + 1) / p.iterations, `Iteration ${it + 1}/${p.iterations}`);
  }
  if (p.deringing) u = deringClamp(f, u, w, h, Math.max(1, Math.ceil(2 * sigma)), p.dering, p.dering * 0.25);
  return u;
}
defProc({
  id: 'Deconvolution', cat: 'sharpen', short: 'Decon',
  desc: 'Richardson-Lucy- bzw. Van-Cittert-Dekonvolution mit Gauß-PSF (manuell oder aus Sternen gemessen) und Deringing. Auf lineare Daten anwenden, am besten durch eine Sternmaske/Luminanzmaske.',
  params: [pSel('algorithm', 'Algorithmus', 'rl', [['rl', 'Richardson-Lucy'], ['vc', 'Van Cittert']]), pSel('psf', 'PSF', 'auto', [['auto', 'Aus Sternen messen'], ['manual', 'Gauß manuell']]),
    pNum('fwhm', 'PSF-FWHM (px)', 2.5, 0.5, 15, 0.05, { when: p => p.psf === 'manual' }), pInt('iterations', 'Iterationen', 20, 1, 200),
    pSel('target', 'Anwenden auf', 'lum', [['lum', 'Luminanz'], ['rgb', 'RGB-Kanäle einzeln']]), pNum('regularization', 'Rausch-Regularisierung', 0.3, 0, 1, 0.01),
    pBool('deringing', 'Deringing', true), pNum('dering', 'Deringing-Stärke', 0.7, 0, 1, 0.01, { when: p => p.deringing })],
  async run(img, p, ctx) {
    let fw = p.fwhm;
    if (p.psf === 'auto') {
      const L = luminanceOf(img), st = detectStars(L, img.w, img.h, { maxStars: 200, sensitivity: 8 }), ps = psfSummary(L, img.w, img.h, st, 30);
      if (!ps) throw new Error('PSF konnte nicht gemessen werden – bitte FWHM manuell angeben');
      fw = ps.fwhm; ctx.log(`Deconvolution: gemessene PSF-FWHM ${fmt(fw, 2)} px aus ${ps.n} Sternen`);
    }
    const sigma = fw / 2.3548;
    return applyTarget(img, p.target, (ch, c, job) => deconvolve(ch, img.w, img.h, sigma, p, job), ctx.job, 'ratio');
  }
});
defProc({
  id: 'UnsharpMask', cat: 'sharpen', short: 'USM',
  desc: 'Klassische Unscharfmaskierung: verstärkt Strukturen auf der Skala der Gauß-Unschärfe, mit Deringing gegen dunkle Säume. Für gestreckte Bilder.',
  params: [pNum('sigma', 'Radius σ (px)', 2, 0.3, 50, 0.1, { log: true }), pNum('amount', 'Stärke', 0.5, 0, 0.99, 0.01), pSel('target', 'Anwenden auf', 'lum', [['lum', 'Luminanz'], ['rgb', 'RGB-Kanäle einzeln']]),
    pBool('deringing', 'Deringing', true), pNum('dark', 'Deringing dunkel', 0.2, 0, 1, 0.01, { when: p => p.deringing }), pNum('bright', 'Deringing hell', 0, 0, 1, 0.01, { when: p => p.deringing })],
  run(img, p, ctx) {
    return applyTarget(img, p.target, ch => {
      const bl = gaussBlur(ch, img.w, img.h, p.sigma), out = new Float32Array(ch.length), a = p.amount;
      for (let i = 0; i < ch.length; i++) out[i] = (ch[i] - a * bl[i]) / (1 - a);
      return p.deringing ? deringClamp(ch, out, img.w, img.h, Math.max(1, Math.ceil(p.sigma)), p.dark, p.bright) : out;
    }, ctx.job);
  }
});
function parseKernel(text) {
  const rows = String(text).trim().split(/[\n;]+/).map(r => r.trim().split(/[\s,]+/).filter(Boolean).map(Number)).filter(r => r.length);
  const kw = rows[0] ? rows[0].length : 0;
  if (!kw || rows.some(r => r.length !== kw || r.some(v => !isFinite(v)))) throw new Error('Kernel: alle Zeilen müssen gleich viele Zahlen enthalten');
  if (kw % 2 === 0 || rows.length % 2 === 0) throw new Error('Kernel: Breite und Höhe müssen ungerade sein');
  return { k: Float32Array.from(rows.flat()), kw, kh: rows.length };
}
defProc({
  id: 'Convolution', cat: 'sharpen', short: 'Conv',
  desc: 'Faltung mit Gauß-, Box- oder frei definiertem Kernel (z. B. zum Weichzeichnen von Masken).',
  params: [pSel('mode', 'Filter', 'gauss', [['gauss', 'Gauß'], ['box', 'Box'], ['custom', 'Eigener Kernel']]), pNum('sigma', 'σ (px)', 2, 0.3, 100, 0.1, { log: true, when: p => p.mode === 'gauss' }),
    pInt('size', 'Größe (px)', 5, 3, 101, { when: p => p.mode === 'box' }), pExpr('kernel', 'Kernel (Zeilen mit Zeilenumbruch oder ;)', '1 2 1\n2 4 2\n1 2 1', { when: p => p.mode === 'custom' }),
    pBool('normalize', 'Kernel normieren', true, { when: p => p.mode === 'custom' }), pSel('target', 'Anwenden auf', 'rgb', [['rgb', 'RGB-Kanäle einzeln'], ['lum', 'Luminanz']])],
  run(img, p, ctx) {
    let kern = null;
    if (p.mode === 'custom') { kern = parseKernel(p.kernel); if (p.normalize) { const s = kern.k.reduce((a, b) => a + b, 0); if (Math.abs(s) > 1e-12) kern.k = kern.k.map(v => v / s); } }
    return applyTarget(img, p.target, ch => {
      if (p.mode === 'gauss') return gaussBlur(ch, img.w, img.h, p.sigma);
      if (p.mode === 'box') { const r = (p.size | 1) >> 1, a = new Float32Array(ch.length), b = new Float32Array(ch.length); boxBlur1D(ch, a, img.w, img.h, r, true); boxBlur1D(a, b, img.w, img.h, r, false); return b; }
      return convolve2D(ch, img.w, img.h, kern.k, kern.kw, kern.kh);
    }, ctx.job);
  }
});
