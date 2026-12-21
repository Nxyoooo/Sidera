// =====================================================================
//  Weitere Prozesse (Teil 1): Hilfsfunktionen (FFT, Poisson-Löser, Simplex-Rauschen),
//  Intensität, Rauschen, Fourier/Restaurierung, Gradientenverfahren
// =====================================================================

// ---------- FFT (Radix 2, komplex, in place) ----------
const nextPow2 = n => 1 << Math.ceil(Math.log2(Math.max(1, n)));
function fft1(re, im, inv) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = 2 * Math.PI / len * (inv ? 1 : -1), wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < half; j++) {
        const a = i + j, b = a + half, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; }
}
async function fft2(re, im, W, H, inv, job = NOJOB) {
  { const K = rsKernel(W * H); if (K && K.fft2(re, im, W, H, inv)) { await job.step(1); return; } }
  const rr = new Float64Array(W), ri = new Float64Array(W);
  for (let y = 0; y < H; y++) {
    const o = y * W; for (let x = 0; x < W; x++) { rr[x] = re[o + x]; ri[x] = im[o + x]; }
    fft1(rr, ri, inv); for (let x = 0; x < W; x++) { re[o + x] = rr[x]; im[o + x] = ri[x]; }
    if ((y & 63) === 0) await job.step(0.5 * y / H);
  }
  const cr = new Float64Array(H), ci = new Float64Array(H);
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) { cr[y] = re[y * W + x]; ci[y] = im[y * W + x]; }
    fft1(cr, ci, inv); for (let y = 0; y < H; y++) { re[y * W + x] = cr[y]; im[y * W + x] = ci[y]; }
    if ((x & 63) === 0) await job.step(0.5 + 0.5 * x / W);
  }
}
function fftGuard(W, H) { if (W * H > 16777216) throw new Error('Bild zu groß für die FFT (höchstens 4096×4096 nach dem Auffüllen) – bitte vorher verkleinern'); }
const mirrorP = (i, n) => { const p = 2 * n; i %= p; if (i < 0) i += p; return i < n ? i : p - 1 - i; };
// Kanal gespiegelt in ein 2^k-Raster einbetten (Bild links oben)
function padMirror(src, w, h, W, H) {
  const re = new Float64Array(W * H);
  for (let y = 0; y < H; y++) { const sy = mirrorP(y, h) * w, o = y * W; for (let x = 0; x < W; x++) re[o + x] = src[sy + mirrorP(x, w)]; }
  return re;
}
// PSF (Gauß oder Moffat) zentriert im Ursprung (periodisch) → Übertragungsfunktion
async function psfOTF(W, H, model, fwhm, beta, job) {
  const re = new Float64Array(W * H), im = new Float64Array(W * H);
  const sig = fwhm / 2.3548, al = fwhm / (2 * Math.sqrt(Math.pow(2, 1 / beta) - 1)), R = Math.ceil(fwhm * 6) + 2;
  let s = 0;
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const r2 = dx * dx + dy * dy, v = model === 'moffat' ? Math.pow(1 + r2 / (al * al), -beta) : Math.exp(-r2 / (2 * sig * sig));
    re[((dy + H) % H) * W + ((dx + W) % W)] += v; s += v;
  }
  for (let i = 0; i < re.length; i++) re[i] /= s;
  await fft2(re, im, W, H, false, job);
  return { re, im };
}

// ---------- Poisson-Löser (Mehrgitter, Neumann-Rand) ----------
// Löst Σ_Nachbarn (u_j − u_i) = f_i ; Startwert u (wird überschrieben)
function poissonSmooth(u, f, w, h, it) {
  for (let k = 0; k < it; k++) for (let par = 0; par < 2; par++) for (let y = 0; y < h; y++) {
    for (let x = (y + par) & 1; x < w; x += 2) {
      const i = y * w + x; let s = 0, n = 0;
      if (x > 0) { s += u[i - 1]; n++; } if (x < w - 1) { s += u[i + 1]; n++; }
      if (y > 0) { s += u[i - w]; n++; } if (y < h - 1) { s += u[i + w]; n++; }
      if (n) u[i] = (s - f[i]) / n;
    }
  }
}
function poissonResidual(u, f, w, h) {
  const r = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let s = 0, n = 0;
    if (x > 0) { s += u[i - 1]; n++; } if (x < w - 1) { s += u[i + 1]; n++; }
    if (y > 0) { s += u[i - w]; n++; } if (y < h - 1) { s += u[i + w]; n++; }
    r[i] = f[i] - (s - n * u[i]);
  }
  return r;
}
function poissonVCycle(u, f, w, h) {
  { const K = rsKernel(w * h); if (K && K.poissonVCycle(u, f, w, h)) return; }
  if (w <= 4 || h <= 4) { poissonSmooth(u, f, w, h, 60); return; }
  poissonSmooth(u, f, w, h, 3);
  const r = poissonResidual(u, f, w, h), cw = Math.ceil(w / 2), chh = Math.ceil(h / 2), rc = new Float32Array(cw * chh);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) rc[(y >> 1) * cw + (x >> 1)] += r[y * w + x];
  const ec = new Float32Array(cw * chh);
  poissonVCycle(ec, rc, cw, chh); poissonVCycle(ec, rc, cw, chh);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) u[y * w + x] += ec[(y >> 1) * cw + (x >> 1)];
  poissonSmooth(u, f, w, h, 3);
}
// Divergenz eines Gradientenfelds (gx: Vorwärtsdifferenz in x, gy in y) und Lösung
async function poissonFromGradients(gx, gy, w, h, init, cycles = 8, job = NOJOB) {
  const f = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x; let d = 0;
    if (x < w - 1) d += gx[i]; if (x > 0) d -= gx[i - 1];
    if (y < h - 1) d += gy[i]; if (y > 0) d -= gy[i - w];
    f[i] = d;
  }
  const u = init ? Float32Array.from(init) : new Float32Array(w * h);
  for (let c = 0; c < cycles; c++) { poissonVCycle(u, f, w, h); await job.step((c + 1) / cycles); }
  return u;
}
function rescaleTo01(a, lo = 0, hi = 1, pLo = 0, pHi = 1) {
  const s = sampleOf(a, 1e6), mn = pLo > 0 ? percentileOf(s, pLo) : minMaxOf(a)[0], mx = pHi < 1 ? percentileOf(s, pHi) : minMaxOf(a)[1];
  const k = mx > mn ? (hi - lo) / (mx - mn) : 0, out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) out[i] = clamp01(lo + (a[i] - mn) * k);
  return out;
}

// ---------- Simplex-Rauschen (2D, nach S. Gustavson) ----------
function makeSimplex2(seed) {
  const rng = mulberry32(seed | 0), p = new Uint8Array(256); for (let i = 0; i < 256; i++) p[i] = i;
  for (let i = 255; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = p[i]; p[i] = p[j]; p[j] = t; }
  const perm = new Uint8Array(512); for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]], F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;
  return (xin, yin) => {
    const s = (xin + yin) * F2, i = Math.floor(xin + s), j = Math.floor(yin + s), t = (i + j) * G2;
    const x0 = xin - (i - t), y0 = yin - (j - t), i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
    const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2, x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2, ii = i & 255, jj = j & 255;
    const c = (gi, x, y) => { let tt = 0.5 - x * x - y * y; if (tt < 0) return 0; tt *= tt; const g = G[gi & 7]; return tt * tt * (g[0] * x + g[1] * y); };
    return 70 * (c(perm[ii + perm[jj]], x0, y0) + c(perm[ii + i1 + perm[jj + j1]], x1, y1) + c(perm[ii + 1 + perm[jj + 1]], x2, y2));
  };
}

// Helligkeit bzw. Kanäle eines Bildes mit einer Funktion bearbeiten, Farben dabei erhalten
function applyLum(img, fn) {
  if (img.nc < 3) return new Img(img.w, img.h, 1, [fn(img.ch[0])]);
  const lab = rgbToLab(img); return labToRgbInto(fn(lab.L), lab.A, lab.B, img.blank());
}
function applyRatio(img, L, L2) { // RGB mit dem Verhältnis L2/L skalieren (farberhaltende Streckung)
  const out = img.blank();
  for (let c = 0; c < img.nc; c++) { const s = img.ch[c], d = out.ch[c]; for (let i = 0; i < s.length; i++) { const y = L[i]; d[i] = y > 1e-7 ? clamp01(s[i] * L2[i] / y) : L2[i]; } }
  return out;
}
const mtfFor = (med, target) => (med <= 0 ? 0.5 : clamp((target - 1) * med / ((2 * target - 1) * med - target), 1e-6, 1 - 1e-6));

// =====================================================================
//  Intensität
// =====================================================================
defProc({
  id: 'AutoHistogram', cat: 'intensity', short: 'AutoHist', stretch: true,
  desc: 'Automatische Histogrammstreckung: schneidet Schatten und Lichter um einen kleinen Anteil ab und bringt den Median auf einen Zielwert – gemeinsam oder pro Kanal.',
  params: [pBool('linked', 'Kanäle verknüpft', true), pNum('clipLow', 'Abschneiden Schatten (%)', 0.05, 0, 10, 0.01), pNum('clipHigh', 'Abschneiden Lichter (%)', 0, 0, 10, 0.01),
    pNum('target', 'Ziel-Median', 0.15, 0.01, 0.9, 0.01)],
  run(img, p) {
    const stats = img.ch.map(c => { const s = sampleOf(c, 1e6); return [percentileOf(s, p.clipLow / 100), percentileOf(s, 1 - p.clipHigh / 100), medianOf(s)]; });
    let st = stats;
    if (p.linked && img.nc > 1) { const a = stats.reduce((q, s) => [q[0] + s[0], q[1] + s[1], q[2] + s[2]], [0, 0, 0]).map(v => v / stats.length); st = stats.map(() => a); }
    return lutOp(img, st.map(([c0, c1, med]) => { const m = mtfFor(clamp01((med - c0) / Math.max(1e-9, c1 - c0)), p.target); return x => htApply(x, c0, m, c1); }));
  }
});
defProc({
  id: 'AdaptiveStretch', cat: 'intensity', short: 'AdaptS', stretch: true,
  desc: 'Adaptive nichtlineare Streckung: Helligkeitsbereiche mit vielen kontrastreichen Nachbarpixeln (oberhalb der Rauschschwelle) werden stärker gespreizt, rauschdominierte Bereiche geschont. Für lineare Bilder.',
  params: [pNum('noise', 'Rauschschwelle', 0.001, 0.00001, 0.1, 0.00001), pNum('protection', 'Kontrastschutz', 0.5, 0, 1, 0.01), pInt('points', 'Kurvenpunkte', 4096, 256, 65536),
    pBool('lum', 'Nur Helligkeit (farberhaltend)', true)],
  async run(img, p, ctx) {
    const L = luminanceOf(img), w = img.w, h = img.h, N = p.points, dif = new Float64Array(N + 2);
    const add = (a, b, v) => { const lo = Math.floor(clamp01(Math.min(a, b)) * N), hi = Math.floor(clamp01(Math.max(a, b)) * N); dif[lo] += v; dif[hi + 1] -= v; };
    const step = Math.max(1, Math.floor(Math.sqrt(w * h / 4e6)));
    for (let y = 0; y < h - step; y += step) {
      for (let x = 0; x < w - step; x += step) {
        const i = y * w + x, a = L[i];
        for (const b of [L[i + step], L[i + step * w]]) { const d = Math.abs(a - b); if (d > p.noise) add(a, b, 1); else if (d > 0) add(a, b, -p.protection); }
      }
      if ((y & 255) === 0) await ctx.job.step(0.6 * y / h);
    }
    const dens = new Float64Array(N + 1); let run = 0, tot = 0;
    for (let k = 0; k <= N; k++) { run += dif[k]; dens[k] = Math.max(0, run); tot += dens[k]; }
    const floor = tot / (N + 1) * 0.02; tot = 0; for (let k = 0; k <= N; k++) { dens[k] += floor; tot += dens[k]; }
    const lut = new Float32Array(N + 1); let c = 0; for (let k = 0; k <= N; k++) { c += dens[k]; lut[k] = c / tot; }
    const f = x => lutEval(lut, x);
    if (p.lum && img.nc >= 3) { const L2 = new Float32Array(L.length); for (let i = 0; i < L.length; i++) L2[i] = f(L[i]); return applyRatio(img, L, L2); }
    return lutOp(img, [f]);
  }
});
defProc({
  id: 'ExponentialTransformation', cat: 'intensity', short: 'ExpT', realtime: true,
  desc: 'Exponentielle Transformation mit geglätteter Helligkeit s als Steuerung: PIP (Power of Inverted Pixels) y = x^(k·(1−s)+s) hellt dunkle Bereiche auf und schont helle; SMI (Screen Mask Invert) blendet das Bild mit sich selbst, gewichtet mit der invertierten Maske.',
  params: [pSel('fn', 'Funktion', 'pip', [['pip', 'PIP (Power of Inverted Pixels)'], ['smi', 'SMI (Screen Mask Invert)']]), pNum('order', 'Ordnung', 0.6, 0.1, 6, 0.01),
    pNum('sigma', 'Glättung (σ)', 2, 0, 50, 0.1), pBool('lightness', 'Helligkeitsmaske', true)],
  run(img, p) {
    const L = luminanceOf(img), s = gaussBlur(L, img.w, img.h, p.sigma), out = img.blank();
    for (let c = 0; c < img.nc; c++) {
      const a = img.ch[c], d = out.ch[c];
      for (let i = 0; i < a.length; i++) {
        const x = a[i], m = p.lightness ? clamp01(s[i]) : 0;
        if (p.fn === 'pip') d[i] = Math.pow(clamp01(x), p.order * (1 - m) + m);
        else { const b = clamp01(x * (1 - m) * p.order); d[i] = clamp01(1 - (1 - x) * (1 - b)); }
      }
    }
    return out;
  }
});
defProc({
  id: 'DigitalDevelopment', cat: 'intensity', short: 'DDP', stretch: true,
  desc: 'Digital Development Processing (Okano): hyperbolische Streckung y = x / (u + a) mit Knickpunkt a, wobei u eine unscharfe Version des Bildes ist (Kantenbetonung). Für lineare Bilder.',
  params: [pNum('a', 'Knickpunkt a (0 = automatisch)', 0, 0, 1, 0.0001), pNum('sigma', 'Kantenbetonung (σ, 0 = aus)', 1.5, 0, 20, 0.1), pNum('bg', 'Ziel-Hintergrund', 0.1, 0, 0.5, 0.01)],
  run(img, p, ctx) {
    const L = luminanceOf(img), s = sampleOf(L, 1e6), med = medianOf(s), mad = madOf(s, med) * 1.4826;
    const a = p.a > 0 ? p.a : Math.max(1e-5, med + 4 * mad);
    ctx.log(`DigitalDevelopment: a = ${fmt(a, 5)}`);
    const out = img.blank(), w = img.w, h = img.h;
    for (let c = 0; c < img.nc; c++) {
      const x = img.ch[c], u = p.sigma > 0 ? gaussBlur(x, w, h, p.sigma) : x, y = new Float32Array(x.length);
      for (let i = 0; i < x.length; i++) y[i] = x[i] / (Math.max(0, u[i]) + a);
      const ys = sampleOf(y, 1e6), lo = medianOf(ys), hi = Math.max(lo + 1e-9, percentileOf(ys, 0.9999)), k = (1 - p.bg) / (hi - lo), d = out.ch[c];
      for (let i = 0; i < y.length; i++) d[i] = clamp01(p.bg + (y[i] - lo) * k);
    }
    return out;
  }
});
defProc({
  id: 'MultiscaleAdaptiveStretch', cat: 'intensity', short: 'MAS', stretch: true,
  desc: 'Mehrskalige adaptive Streckung: die großräumige Helligkeit wird auf einen Ziel-Hintergrund gestreckt, feine Strukturen werden mit der lokalen Steigung der Kurve zurückgegeben – so bleibt lokaler Kontrast in hellen Bereichen erhalten. Farberhaltend.',
  params: [pNum('target', 'Ziel-Hintergrund', 0.12, 0.02, 0.5, 0.01), pNum('aggr', 'Aggressivität', 1, 0, 1, 0.01), pNum('detail', 'Detailerhaltung', 0.8, 0, 1.5, 0.01),
    pInt('layers', 'Skala (Wavelet-Layer)', 5, 2, 8), pNum('clip', 'Schatten-Clipping (σ)', 2.8, 0, 10, 0.1)],
  async run(img, p, ctx) {
    const L = luminanceOf(img), w = img.w, h = img.h, s = sampleOf(L, 1e6), med = medianOf(s), madn = madOf(s, med) * 1.4826, c0 = Math.max(0, med - p.clip * madn);
    const base = await atrousStream(L, w, h, p.layers, () => {}, ctx.job.sub(0, 0.7));
    const med1 = clamp01((med - c0) / (1 - c0)), m = mtfFor(med1, p.target), mA = 0.5 + (m - 0.5) * (0.4 + 0.6 * p.aggr);
    const F = x => mtf(mA, clamp01(x)), k1 = 1 / (1 - c0), L2 = new Float32Array(L.length);
    for (let i = 0; i < L.length; i++) {
      const bn = (base[i] - c0) * k1, fb = F(bn), slope = (F(bn + 1e-3) - F(bn - 1e-3)) / 2e-3, gain = bn > 1e-4 ? Math.min(50, fb / bn) : slope;
      const g = slope + (gain - slope) * Math.min(1, p.detail) + (p.detail > 1 ? (p.detail - 1) * slope : 0);
      L2[i] = clamp01(fb + (L[i] - base[i]) * k1 * g);
    }
    if (img.nc < 3) return new Img(w, h, 1, [L2]);
    return applyRatio(img, L, L2);
  }
});
defProc({
  id: 'SampleFormatConversion', cat: 'intensity', short: 'Format',
  desc: 'Wandelt das Abtastformat: rundet die Pixelwerte auf 8, 16 oder 32 Bit Ganzzahl bzw. 32/64 Bit Gleitkomma (intern bleibt das Bild 32-Bit-Gleitkomma, die Werte entsprechen danach dem Zielformat).',
  params: [pSel('format', 'Format', 'i16', [['i8', '8 Bit Ganzzahl'], ['i16', '16 Bit Ganzzahl'], ['i32', '32 Bit Ganzzahl'], ['f32', '32 Bit Gleitkomma'], ['f64', '64 Bit Gleitkomma']])],
  run(img, p, ctx) {
    const bits = { i8: 8, i16: 16, i32: 32 }[p.format];
    if (ctx.setMeta && ctx.view) ctx.setMeta(ctx.view.id, { sampleFormat: p.format });
    if (!bits) return img.clone();
    const M = Math.pow(2, bits) - 1; return pointOp(img, x => Math.round(clamp01(x) * M) / M);
  }
});

// =====================================================================
//  Rauschen
// =====================================================================
defProc({
  id: 'ACDNR', cat: 'noise', short: 'ACDNR',
  desc: 'Adaptive Contrast-Driven Noise Reduction: glättet Helligkeit und Farbe getrennt mit einem Gauß-Filter, schützt Kanten (Abweichung über der Kantenschwelle) und – über eine Helligkeitsmaske – helle Strukturen.',
  params: [pNum('sigmaL', 'Glättung Helligkeit (σ)', 1.5, 0, 8, 0.1), pNum('sigmaC', 'Glättung Farbe (σ)', 2.5, 0, 12, 0.1), pNum('amount', 'Stärke', 0.8, 0, 1, 0.01),
    pInt('iterations', 'Iterationen', 1, 1, 6), pNum('edge', 'Kantenschutz (σ Rauschen)', 3, 0, 20, 0.1), pBool('lumMask', 'Helligkeitsmaske (helle Bereiche schützen)', true),
    pNum('maskMid', 'Maske: Mitteltöne', 0.5, 0.01, 0.99, 0.01, { when: q => q.lumMask })],
  async run(img, p, ctx) {
    const w = img.w, h = img.h, lab = rgbToLab(img), noise = Math.max(1e-6, noiseSigma(lab.L, w, h));
    const mask = new Float32Array(w * h).fill(1);
    if (p.lumMask) { const Ls = gaussBlur(lab.L, w, h, 1.5); for (let i = 0; i < mask.length; i++) mask[i] = 1 - mtf(p.maskMid, clamp01(Ls[i])); }
    const smooth = (a, sig, protect) => {
      let x = a;
      for (let it = 0; it < p.iterations; it++) {
        const s = gaussBlur(x, w, h, sig), o = new Float32Array(x.length), thr = p.edge * noise;
        for (let i = 0; i < x.length; i++) {
          let k = p.amount * mask[i];
          if (protect && thr > 0) { const d = Math.abs(s[i] - x[i]); if (d > thr) k *= Math.max(0, 1 - (d - thr) / thr); }
          o[i] = x[i] + (s[i] - x[i]) * k;
        }
        x = o;
      }
      return x;
    };
    const L2 = p.sigmaL > 0 ? smooth(lab.L, p.sigmaL, true) : lab.L;
    await ctx.job.step(0.5);
    if (img.nc < 3) return new Img(w, h, 1, [L2]);
    const A2 = p.sigmaC > 0 ? smooth(lab.A, p.sigmaC, false) : lab.A, B2 = p.sigmaC > 0 ? smooth(lab.B, p.sigmaC, false) : lab.B;
    return labToRgbInto(L2, A2, B2, img.blank());
  }
});
defProc({
  id: 'ATrousWaveletTransform', cat: 'noise', short: 'ATWT',
  desc: 'À-trous-Wavelet-Transformation (B3-Spline): pro Layer eine Gewichtung (Bias > 0 verstärkt, < 0 dämpft) und eine Rauschschwelle in σ mit Stärke. Residuum kann ausgeblendet werden (z. B. für Strukturbilder).',
  params: [pInt('layers', 'Wavelet-Layer', 5, 1, 9), pText('bias', 'Bias pro Layer (Komma-getrennt)', '0, 0, 0, 0, 0'), pText('thresholds', 'Rauschschwelle pro Layer in σ', '3, 2, 1, 0, 0'),
    pNum('amount', 'Stärke der Rauschreduzierung', 1, 0, 1, 0.01), pBool('residual', 'Residuum behalten', true), pSel('target', 'Anwenden auf', 'lum', TARGET_OPTS)],
  async run(img, p, ctx) {
    const nums = s => String(s).split(/[,;\s]+/).filter(Boolean).map(Number).map(v => (isFinite(v) ? v : 0));
    const bias = nums(p.bias), thr = nums(p.thresholds), w = img.w, h = img.h;
    return applyTarget(img, p.target, async (src, c, job) => {
      const acc = new Float32Array(src.length), ns = noiseSigma(src, w, h);
      const res = await atrousStream(src, w, h, p.layers, (j, layer) => {
        const k = 1 + (bias[j] || 0), t = (thr[j] || 0) * (B3_NOISE[j] || 0.001) * ns;
        for (let i = 0; i < layer.length; i++) {
          let v = layer[i];
          if (t > 0) { const a = Math.abs(v); const vs = a > t ? Math.sign(v) * (a - t) : 0; v = v + (vs - v) * p.amount; }
          acc[i] += v * k;
        }
      }, job);
      if (p.residual) for (let i = 0; i < acc.length; i++) acc[i] += res[i];
      else for (let i = 0; i < acc.length; i++) acc[i] += 0.5;
      return acc;
    }, ctx.job);
  }
});
// Mehrskalige Median-Zerlegung (große Skalen über verkleinerte Kopien angenähert)
function medianScale(src, w, h, j) {
  if (j <= 1) return rankFilter(src, w, h, 'circle', j === 0 ? 1 : 2, 0.5);
  const f = 1 << (j - 1), sw = Math.ceil(w / f), sh = Math.ceil(h / f), small = resampleAreaCh(src, w, h, sw, sh);
  const m = rankFilter(small, sw, sh, 'circle', 2, 0.5), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) { const fy = clamp((y + 0.5) / f - 0.5, 0, sh - 1), y0 = Math.floor(fy), y1 = Math.min(sh - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) { const fx = clamp((x + 0.5) / f - 0.5, 0, sw - 1), x0 = Math.floor(fx), x1 = Math.min(sw - 1, x0 + 1), tx = fx - x0;
      out[y * w + x] = (m[y0 * sw + x0] * (1 - tx) + m[y0 * sw + x1] * tx) * (1 - ty) + (m[y1 * sw + x0] * (1 - tx) + m[y1 * sw + x1] * tx) * ty; } }
  return out;
}
defProc({
  id: 'MultiscaleMedianTransform', cat: 'noise', short: 'MMT',
  desc: 'Mehrskalige Median-Transformation: Zerlegung mit Medianfiltern wachsender Größe (keine Ringe um Sterne). Pro Layer Rauschschwelle (σ) und Bias – zum Entrauschen oder Schärfen.',
  params: [pInt('layers', 'Layer', 4, 1, 7), pText('thresholds', 'Rauschschwelle pro Layer in σ', '3, 2, 1, 0'), pText('bias', 'Bias pro Layer (Komma-getrennt)', '0, 0, 0, 0'),
    pNum('amount', 'Stärke der Rauschreduzierung', 1, 0, 1, 0.01), pSel('target', 'Anwenden auf', 'lum', TARGET_OPTS)],
  async run(img, p, ctx) {
    const nums = s => String(s).split(/[,;\s]+/).filter(Boolean).map(Number).map(v => (isFinite(v) ? v : 0));
    const thr = nums(p.thresholds), bias = nums(p.bias), w = img.w, h = img.h;
    return applyTarget(img, p.target, async (src, c, job) => {
      let cur = src; const acc = new Float32Array(src.length);
      for (let j = 0; j < p.layers; j++) {
        const nx = medianScale(cur, w, h, j), layer = new Float32Array(src.length);
        for (let i = 0; i < layer.length; i++) layer[i] = cur[i] - nx[i];
        const s = sampleOf(layer, 5e5), sig = madOf(s, medianOf(s)) * 1.4826, t = (thr[j] || 0) * sig, k = 1 + (bias[j] || 0);
        for (let i = 0; i < layer.length; i++) { let v = layer[i]; if (t > 0 && Math.abs(v) < t) v *= 1 - p.amount; acc[i] += v * k; }
        cur = nx; await job.step((j + 1) / p.layers);
      }
      for (let i = 0; i < acc.length; i++) acc[i] += cur[i];
      return acc;
    }, ctx.job);
  }
});
defProc({
  id: 'GREYCstoration', cat: 'noise', short: 'GREYC',
  desc: 'Anisotrope Diffusion nach GREYCstoration: glättet entlang von Kanten und Filamenten (Richtung aus dem Strukturtensor), aber kaum quer dazu – Rauschen verschwindet, Strukturen bleiben scharf.',
  params: [pNum('amplitude', 'Amplitude (Weglänge px)', 3, 0.5, 20, 0.1), pNum('sharpness', 'Kantenschärfe', 0.7, 0, 1, 0.01), pNum('anisotropy', 'Anisotropie', 0.3, 0, 1, 0.01),
    pNum('alpha', 'Glättung Gradient (α)', 0.6, 0, 5, 0.05), pNum('sigma', 'Glättung Tensor (σ)', 1.1, 0, 5, 0.05), pInt('iterations', 'Iterationen', 1, 1, 6), pSel('target', 'Anwenden auf', 'lum', TARGET_OPTS)],
  async run(img, p, ctx) {
    const w = img.w, h = img.h;
    return applyTarget(img, p.target, async (src, c, job) => {
      let u = src;
      for (let it = 0; it < p.iterations; it++) {
        const us = gaussBlur(u, w, h, p.alpha), Jxx = new Float32Array(w * h), Jxy = new Float32Array(w * h), Jyy = new Float32Array(w * h);
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
          const i = y * w + x, gx = (us[y * w + Math.min(w - 1, x + 1)] - us[y * w + Math.max(0, x - 1)]) / 2, gy = (us[Math.min(h - 1, y + 1) * w + x] - us[Math.max(0, y - 1) * w + x]) / 2;
          Jxx[i] = gx * gx; Jxy[i] = gx * gy; Jyy[i] = gy * gy;
        }
        const Sxx = gaussBlur(Jxx, w, h, p.sigma), Sxy = gaussBlur(Jxy, w, h, p.sigma), Syy = gaussBlur(Jyy, w, h, p.sigma);
        const s = sampleOf(Sxx, 3e5), sc = 1 / Math.max(1e-12, percentileOf(s, 0.9) * 4), out = new Float32Array(w * h), L = Math.ceil(p.amplitude);
        const smp = makeSampler('bilinear');
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const i = y * w + x, a = Sxx[i] * sc, b = Sxy[i] * sc, d = Syy[i] * sc, tr = a + d, det = Math.sqrt(Math.max(0, (a - d) * (a - d) / 4 + b * b));
            const l1 = tr / 2 + det, l2 = tr / 2 - det; let ex = b, ey = l1 - a; if (Math.abs(ex) + Math.abs(ey) < 1e-12) { ex = 1; ey = 0; }
            const nn = Math.hypot(ex, ey), vx = -ey / nn, vy = ex / nn; // Richtung entlang der Kante
            const strength = 1 / Math.pow(1 + l1 + l2, p.sharpness * 0.5), iso = (1 - p.anisotropy) / Math.pow(1 + l1 + l2, p.sharpness * 1.5);
            let sum = u[i], wsum = 1;
            for (let k = 1; k <= L; k++) {
              const g = Math.exp(-k * k / (2 * p.amplitude * p.amplitude / 4)) * strength;
              const s1 = smp(u, w, h, x + vx * k, y + vy * k), s2 = smp(u, w, h, x - vx * k, y - vy * k);
              if (s1 === s1) { sum += g * s1; wsum += g; } if (s2 === s2) { sum += g * s2; wsum += g; }
            }
            if (iso > 0.01) { const n4 = (u[y * w + Math.max(0, x - 1)] + u[y * w + Math.min(w - 1, x + 1)] + u[Math.max(0, y - 1) * w + x] + u[Math.min(h - 1, y + 1) * w + x]); sum += iso * n4; wsum += 4 * iso; }
            out[i] = sum / wsum;
          }
          if ((y & 63) === 0) await job.step((it + y / h) / p.iterations);
        }
        u = out;
      }
      return u;
    }, ctx.job);
  }
});
defProc({
  id: 'NoiseGenerator', cat: 'noise', short: 'Noise+',
  desc: 'Fügt künstliches Rauschen hinzu: gaußförmig, gleichverteilt, Poisson (Photonenrauschen) oder Impulsrauschen (Salz & Pfeffer) – z. B. zum Testen von Rauschfiltern.',
  params: [pSel('dist', 'Verteilung', 'gauss', [['gauss', 'Gauß'], ['uniform', 'Gleichverteilt'], ['poisson', 'Poisson'], ['impulse', 'Impuls (Salz & Pfeffer)']]),
    pNum('amount', 'Stärke (σ bzw. Anteil)', 0.01, 0, 0.5, 0.0005), pInt('photons', 'Photonen bei Wert 1 (Poisson)', 1000, 10, 100000, { when: q => q.dist === 'poisson' }), pInt('seed', 'Startwert', 1, 0, 99999)],
  run(img, p) {
    const rng = mulberry32(p.seed * 7919 + 1), g = makeGauss(rng), out = img.clone();
    for (const d of out.ch) for (let i = 0; i < d.length; i++) {
      const x = d[i];
      if (p.dist === 'gauss') d[i] = clamp01(x + g() * p.amount);
      else if (p.dist === 'uniform') d[i] = clamp01(x + (rng() * 2 - 1) * p.amount * Math.sqrt(3));
      else if (p.dist === 'poisson') { const lam = Math.max(0, x) * p.photons; d[i] = clamp01((lam < 30 ? (() => { let k = 0, L = Math.exp(-lam), q = 1; do { k++; q *= rng(); } while (q > L); return k - 1; })() : Math.max(0, lam + g() * Math.sqrt(lam))) / p.photons); }
      else { const r = rng(); if (r < p.amount / 2) d[i] = 0; else if (r < p.amount) d[i] = 1; }
    }
    return out;
  }
});
defProc({
  id: 'SimplexNoise', cat: 'noise', short: 'Simplex',
  desc: 'Erzeugt Simplex-Rauschen (fraktal, mit mehreren Oktaven) und addiert, multipliziert oder ersetzt das Bild – für Texturen, Tests und künstliche Hintergründe.',
  params: [pNum('amplitude', 'Amplitude', 0.1, 0, 1, 0.001), pNum('scale', 'Skala (px)', 100, 2, 4000, 1), pInt('octaves', 'Oktaven', 3, 1, 8),
    pSel('op', 'Operation', 'add', [['add', 'Addieren'], ['mul', 'Multiplizieren'], ['replace', 'Ersetzen']]), pInt('seed', 'Startwert', 1, 0, 99999)],
  run(img, p) {
    const sn = makeSimplex2(p.seed), out = img.blank(), w = img.w, h = img.h, nf = new Float32Array(w * h);
    let norm = 0; for (let o = 0; o < p.octaves; o++) norm += Math.pow(0.5, o);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = 0; for (let o = 0; o < p.octaves; o++) { const f = Math.pow(2, o) / p.scale; v += sn(x * f + o * 17.3, y * f - o * 9.1) * Math.pow(0.5, o); }
      nf[y * w + x] = v / norm;
    }
    for (let c = 0; c < img.nc; c++) { const s = img.ch[c], d = out.ch[c];
      for (let i = 0; i < s.length; i++) d[i] = clamp01(p.op === 'add' ? s[i] + nf[i] * p.amplitude : p.op === 'mul' ? s[i] * (1 + nf[i] * p.amplitude) : 0.5 + nf[i] * p.amplitude); }
    return out;
  }
});

// =====================================================================
//  Fourier & Restaurierung
// =====================================================================
defProc({
  id: 'FourierTransform', cat: 'sharpen', short: 'FFT', kind: 'create',
  desc: 'Diskrete Fourier-Transformation (FFT, auf 2^n gespiegelt aufgefüllt): erzeugt ein Betragsbild (logarithmisch, zentriert) und ein Phasenbild. Nach Bearbeitung (z. B. periodische Störungen wegmaskieren) setzt InverseFourierTransform das Bild wieder zusammen.',
  params: [pBool('centered', 'Nullfrequenz in der Mitte', true)],
  async run(img, p, ctx) {
    const w = img.w, h = img.h, W = nextPow2(w), H = nextPow2(h); fftGuard(W, H);
    const mag = new Img(W, H, img.nc), ph = new Img(W, H, img.nc), lmax = [];
    for (let c = 0; c < img.nc; c++) {
      const re = padMirror(img.ch[c], w, h, W, H), im = new Float64Array(W * H);
      await fft2(re, im, W, H, false, ctx.job.sub(c / img.nc, (c + 1) / img.nc));
      let mx = 0; for (let i = 0; i < re.length; i++) mx = Math.max(mx, hypot2(re[i], im[i]));
      const lm = Math.log1p(mx); lmax.push(lm);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, o = p.centered ? ((y + H / 2) % H) * W + ((x + W / 2) % W) : i;
        mag.ch[c][o] = Math.log1p(hypot2(re[i], im[i])) / (lm || 1); ph.ch[c][o] = (Math.atan2(im[i], re[i]) + Math.PI) / (2 * Math.PI);
      }
    }
    const meta = { dft: { w, h, W, H, lmax, centered: !!p.centered } };
    return { outputs: [{ id: ctx.viewId + '_DFT_mag', img: mag, meta }, { id: ctx.viewId + '_DFT_phase', img: ph, meta }] };
  }
});
defProc({
  id: 'InverseFourierTransform', cat: 'sharpen', short: 'iFFT', kind: 'global',
  desc: 'Inverse Fourier-Transformation: setzt Betrags- und Phasenbild aus FourierTransform wieder zu einem Bild in Originalgröße zusammen.',
  params: [pView('mag', 'Betragsbild'), pView('phase', 'Phasenbild'), pText('name', 'Name des Ergebnisses', 'IDFT')],
  async run(_, p, ctx) {
    const mv = ctx.getView(p.mag), pv = ctx.getView(p.phase), D = (mv.meta && mv.meta.dft) || (pv.meta && pv.meta.dft);
    if (!D) throw new Error('Das Betragsbild stammt nicht aus FourierTransform');
    const M = mv.img, P = pv.img; if (!M.sameSize(P) || M.w !== D.W || M.h !== D.H) throw new Error('Betrag und Phase müssen dieselbe Größe haben');
    const out = new Img(D.w, D.h, M.nc), W = D.W, H = D.H;
    for (let c = 0; c < M.nc; c++) {
      const re = new Float64Array(W * H), im = new Float64Array(W * H), lm = D.lmax[Math.min(c, D.lmax.length - 1)];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, o = D.centered ? ((y + H / 2) % H) * W + ((x + W / 2) % W) : i;
        const a = Math.expm1(M.ch[c][o] * lm), ph = P.ch[Math.min(c, P.nc - 1)][o] * 2 * Math.PI - Math.PI;
        re[i] = a * Math.cos(ph); im[i] = a * Math.sin(ph);
      }
      await fft2(re, im, W, H, true, ctx.job.sub(c / M.nc, (c + 1) / M.nc));
      const d = out.ch[c]; for (let y = 0; y < D.h; y++) for (let x = 0; x < D.w; x++) d[y * D.w + x] = clamp01(re[y * W + x]);
    }
    return { outputs: [{ id: p.name || 'IDFT', img: out }] };
  }
});
defProc({
  id: 'RestorationFilter', cat: 'sharpen', short: 'Wiener',
  desc: 'Bildrestaurierung im Frequenzraum mit bekannter PSF (Gauß oder Moffat): Wiener-Filter oder Constrained Least Squares (Laplace-Regularisierung). Schnell, ohne Iterationen; Deringing begrenzt Überschwinger.',
  params: [pSel('filter', 'Filter', 'wiener', [['wiener', 'Wiener'], ['cls', 'Constrained Least Squares']]), pSel('model', 'PSF-Modell', 'gaussian', [['gaussian', 'Gauß'], ['moffat', 'Moffat']]),
    pNum('fwhm', 'PSF-FWHM (px)', 2.5, 0.5, 20, 0.05), pNum('beta', 'Moffat β', 4, 1.2, 10, 0.1, { when: q => q.model === 'moffat' }), pNum('noise', 'Rausch-Regularisierung', 0.005, 0.00001, 1, 0.00001),
    pNum('amount', 'Stärke', 1, 0, 1, 0.01), pNum('derDark', 'Deringing dunkel', 0.3, 0, 1, 0.01), pNum('derBright', 'Deringing hell', 0, 0, 1, 0.01), pSel('target', 'Anwenden auf', 'lum', TARGET_OPTS)],
  async run(img, p, ctx) {
    const w = img.w, h = img.h, pad = Math.ceil(p.fwhm * 4) + 8, W = nextPow2(w + 2 * pad), H = nextPow2(h + 2 * pad); fftGuard(W, H);
    const otf = await psfOTF(W, H, p.model, p.fwhm, p.beta, ctx.job.sub(0, 0.1));
    let lap = null;
    if (p.filter === 'cls') { lap = new Float64Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const fx = 2 * Math.sin(Math.PI * x / W), fy = 2 * Math.sin(Math.PI * y / H); lap[y * W + x] = (fx * fx + fy * fy) ** 2; } }
    const dc = lap ? 1 : 1 + p.noise; // Wiener dämpft auch den Mittelwert um 1/(1+Rauschen) – ausgleichen, damit das Bild nicht dunkler wird
    return applyTarget(img, p.target, async (src, c, job) => {
      const re = new Float64Array(W * H);
      for (let y = 0; y < H; y++) { const sy = mirrorP(y - pad, h) * w; for (let x = 0; x < W; x++) re[y * W + x] = src[sy + mirrorP(x - pad, w)]; }
      const im = new Float64Array(W * H);
      await fft2(re, im, W, H, false, job.sub(0, 0.45));
      for (let i = 0; i < re.length; i++) {
        const hr = otf.re[i], hi = otf.im[i], h2 = hr * hr + hi * hi, den = h2 + p.noise * (lap ? lap[i] : 1), gr = dc * hr / den, gi = -dc * hi / den;
        const xr = re[i] * gr - im[i] * gi, xi = re[i] * gi + im[i] * gr; re[i] = xr; im[i] = xi;
      }
      await fft2(re, im, W, H, true, job.sub(0.45, 0.9));
      const res = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) res[y * w + x] = re[(y + pad) * W + x + pad];
      const dr = deringClamp(src, res, w, h, Math.max(1, Math.round(p.fwhm)), p.derDark, p.derBright);
      for (let i = 0; i < dr.length; i++) dr[i] = src[i] + (dr[i] - src[i]) * p.amount;
      return dr;
    }, ctx.job);
  }
});
defProc({
  id: 'LarsonSekanina', cat: 'sharpen', short: 'L-S',
  desc: 'Larson-Sekanina-Filter für Kometen: vergleicht das Bild mit radial verschobenen und gedrehten Kopien um den Kometenkopf (Antippen im Bild setzt das Zentrum) und macht Strahlen, Hüllen und Jets sichtbar.',
  params: [pNum('cx', 'Zentrum x (px)', 0, -1e5, 1e5, 0.1), pNum('cy', 'Zentrum y (px)', 0, -1e5, 1e5, 0.1), pNum('dr', 'Radiale Verschiebung (px)', 0, 0, 100, 0.1),
    pNum('dt', 'Drehwinkel (°)', 10, 0, 90, 0.1), pSel('mode', 'Ausgabe', 'enhance', [['enhance', 'Ins Bild einrechnen'], ['gradient', 'Nur Gradientenbild']]), pNum('amount', 'Stärke', 0.5, 0, 5, 0.01)],
  widget: 'points', points: [{ x: 'cx', y: 'cy', label: 'Zentrum' }],
  init(p, img) { if (!p.cx && !p.cy) { p.cx = img.w / 2; p.cy = img.h / 2; } },
  run(img, p) {
    const w = img.w, h = img.h, smp = makeSampler('bilinear'), out = img.blank(), a = p.dt * Math.PI / 180;
    for (let c = 0; c < img.nc; c++) {
      const s = img.ch[c], d = out.ch[c], g = new Float32Array(s.length);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const dx = x - p.cx, dy = y - p.cy, r = hypot2(dx, dy), th = Math.atan2(dy, dx), r2 = Math.max(0, r - p.dr);
        let v1 = smp(s, w, h, p.cx + r2 * Math.cos(th + a), p.cy + r2 * Math.sin(th + a)), v2 = smp(s, w, h, p.cx + r2 * Math.cos(th - a), p.cy + r2 * Math.sin(th - a));
        const i = y * w + x; if (v1 !== v1) v1 = s[i]; if (v2 !== v2) v2 = s[i];
        g[i] = 2 * s[i] - v1 - v2;
      }
      if (p.mode === 'enhance') for (let i = 0; i < s.length; i++) d[i] = clamp01(s[i] + g[i] * p.amount);
      else for (let i = 0; i < s.length; i++) d[i] = clamp01(0.5 + g[i] * p.amount * 4);
    }
    return out;
  }
});

// =====================================================================
//  Hintergrund & Gradientenverfahren
// =====================================================================
async function gradientModel(ch, w, h, scale, reject, job) {
  const f = Math.max(1, Math.round(Math.max(w, h) / 256)), sw = Math.ceil(w / f), sh = Math.ceil(h / f);
  let small = resampleAreaCh(ch, w, h, sw, sh);
  const sg = Math.max(1, scale / f / 2.5);
  let model = gaussBlur(rankFilter(small, sw, sh, 'square', 2, 0.5), sw, sh, sg);
  for (let it = 0; it < 4; it++) {
    const d = new Float32Array(small.length); for (let i = 0; i < d.length; i++) d[i] = small[i] - model[i];
    const s = sampleOf(d, 2e5), med = medianOf(s), sig = Math.max(1e-7, madOf(s, med) * 1.4826), work = new Float32Array(small.length);
    for (let i = 0; i < d.length; i++) work[i] = d[i] - med > reject * sig ? model[i] + med : small[i];
    model = gaussBlur(work, sw, sh, sg); await job.step((it + 1) / 4);
  }
  return upsampleCells(model, sw, sh, w, h);
}
defProc({
  id: 'GradientCorrection', cat: 'background', short: 'GC',
  desc: 'Automatische Gradientenkorrektur: modelliert Lichtverschmutzung und Vignettierung als glatte Fläche auf großen Skalen, wobei Sterne und Nebel iterativ ausgeschlossen werden, und subtrahiert bzw. dividiert sie. Ohne Probenpunkte.',
  params: [pInt('scale', 'Strukturgröße (px)', 512, 32, 8192), pNum('reject', 'Schutz von Objekten (σ)', 2, 0.5, 10, 0.1),
    pSel('mode', 'Korrektur', 'subtract', [['subtract', 'Subtraktion (Lichtverschmutzung)'], ['divide', 'Division (Vignettierung)']]), pBool('model', 'Hintergrundmodell als neues Bild', false)],
  async run(img, p, ctx) {
    const out = img.blank(), model = img.blank(), w = img.w, h = img.h;
    for (let c = 0; c < img.nc; c++) {
      const m = await gradientModel(img.ch[c], w, h, p.scale, p.reject, ctx.job.sub(c / img.nc, (c + 1) / img.nc)), s = img.ch[c], d = out.ch[c], ref = medianOf(sampleOf(m, 1e6));
      model.ch[c] = m;
      for (let i = 0; i < s.length; i++) d[i] = clamp01(p.mode === 'divide' ? s[i] * ref / Math.max(1e-6, m[i]) : s[i] - m[i] + ref);
    }
    return p.model ? { img: out, outputs: [{ id: ctx.viewId + '_background', img: model }] } : out;
  }
});
defProc({
  id: 'GradientHDRCompression', cat: 'intensity', short: 'GHDRC',
  desc: 'Dynamikkompression im Gradientenraum: große Helligkeitssprünge werden gestaucht, kleine Gradienten (Details) bleiben erhalten; anschließend wird das Bild über eine Poisson-Gleichung rekonstruiert.',
  params: [pNum('maxGrad', 'Max. Gradient (relativ)', 0.4, 0.001, 1, 0.001), pNum('minGrad', 'Min. Gradient (relativ)', 0, 0, 0.5, 0.001), pNum('exponent', 'Exponent', 0.8, 0.1, 1, 0.01),
    pBool('log', 'Im Logarithmus rechnen', false), pBool('lum', 'Nur Helligkeit (farberhaltend)', true)],
  async run(img, p, ctx) {
    const w = img.w, h = img.h;
    const proc = async (src, job) => {
      const u = p.log ? Float32Array.from(src, v => Math.log(Math.max(v, 1e-5))) : src, gx = new Float32Array(w * h), gy = new Float32Array(w * h);
      let gmax = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (x < w - 1) gx[i] = u[i + 1] - u[i]; if (y < h - 1) gy[i] = u[i + w] - u[i]; gmax = Math.max(gmax, Math.abs(gx[i]), Math.abs(gy[i])); }
      const gM = p.maxGrad * gmax, gm = p.minGrad * gmax;
      const map = g => { const a = Math.abs(g); if (a < gm) return 0; let v = gmax * Math.pow(a / Math.max(1e-12, gmax), p.exponent); v = Math.min(v, gM); return Math.sign(g) * v; };
      for (let i = 0; i < gx.length; i++) { gx[i] = map(gx[i]); gy[i] = map(gy[i]); }
      const r = await poissonFromGradients(gx, gy, w, h, u, 8, job);
      const back = p.log ? Float32Array.from(r, v => Math.exp(v)) : r;
      return rescaleTo01(back, 0, 1, 0.00002, 0.99998);
    };
    if (p.lum && img.nc >= 3) { const L = luminanceOf(img), L2 = await proc(L, ctx.job); return applyRatio(img, L, L2); }
    const out = img.blank(); for (let c = 0; c < img.nc; c++) out.ch[c] = await proc(img.ch[c], ctx.job.sub(c / img.nc, (c + 1) / img.nc)); return out;
  }
});
defProc({
  id: 'GradientHDRComposition', cat: 'intensity', short: 'GHDR', kind: 'global',
  desc: 'HDR-Komposition im Gradientenraum: aus mehreren registrierten Belichtungen wird pro Pixel der stärkste nicht gesättigte Gradient übernommen und das Ergebnis per Poisson-Gleichung rekonstruiert.',
  params: [pViews('targets', 'Bilder (registriert)'), pNum('sat', 'Sättigungsgrenze', 0.95, 0.5, 1, 0.005), pBool('log', 'Im Logarithmus rechnen', true), pText('name', 'Name des Ergebnisses', 'HDR')],
  async run(_, p, ctx) {
    const imgs = p.targets.map(id => ctx.getImg(id)); if (imgs.length < 2) throw new Error('Bitte mindestens zwei Bilder wählen');
    const ref = imgs[0]; for (const m of imgs) if (!m.sameSize(ref)) throw new Error('Alle Bilder müssen dieselbe Größe haben');
    const w = ref.w, h = ref.h, nc = Math.max(...imgs.map(m => m.nc)), out = new Img(w, h, nc);
    for (let c = 0; c < nc; c++) {
      const chs = imgs.map(m => m.ch[Math.min(c, m.nc - 1)]), us = chs.map(a => (p.log ? Float32Array.from(a, v => Math.log(Math.max(v, 1e-5))) : a));
      const gx = new Float32Array(w * h), gy = new Float32Array(w * h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x;
        for (let k = 0; k < chs.length; k++) {
          const a = chs[k];
          if (x < w - 1 && a[i] < p.sat && a[i + 1] < p.sat) { const g = us[k][i + 1] - us[k][i]; if (Math.abs(g) > Math.abs(gx[i])) gx[i] = g; }
          if (y < h - 1 && a[i] < p.sat && a[i + w] < p.sat) { const g = us[k][i + w] - us[k][i]; if (Math.abs(g) > Math.abs(gy[i])) gy[i] = g; }
        }
      }
      const r = await poissonFromGradients(gx, gy, w, h, us[0], 8, ctx.job.sub(c / nc, (c + 1) / nc));
      out.ch[c] = rescaleTo01(p.log ? Float32Array.from(r, v => Math.exp(v)) : r, 0, 1, 0.00002, 0.99998);
    }
    return { outputs: [{ id: p.name || 'HDR', img: out }] };
  }
});
defProc({
  id: 'GradientMergeMosaic', cat: 'geometry', short: 'GMM', kind: 'global',
  desc: 'Nahtloses Mosaik: registrierte Kacheln (gleiche Leinwandgröße, außerhalb der Kachel schwarz) werden im Gradientenraum zusammengesetzt – Helligkeitssprünge an den Nähten verschwinden.',
  params: [pViews('targets', 'Kacheln (registriert)'), pInt('shrink', 'Rand verkleinern (px)', 2, 0, 50), pNum('black', 'Schwellwert „kein Signal“', 0, 0, 0.1, 0.0001),
    pSel('overlap', 'Überlappung', 'average', [['average', 'Mittelwert'], ['first', 'Erste Kachel oben']]), pText('name', 'Name des Ergebnisses', 'Mosaik')],
  async run(_, p, ctx) {
    const imgs = p.targets.map(id => ctx.getImg(id)); if (imgs.length < 2) throw new Error('Bitte mindestens zwei Bilder wählen');
    const ref = imgs[0]; for (const m of imgs) if (!m.sameSize(ref)) throw new Error('Alle Bilder müssen dieselbe Größe haben');
    const w = ref.w, h = ref.h, nc = Math.max(...imgs.map(m => m.nc)), out = new Img(w, h, nc);
    const masks = imgs.map(m => { const L = luminanceOf(m), mk = new Float32Array(w * h); for (let i = 0; i < mk.length; i++) mk[i] = L[i] > p.black ? 1 : 0; return p.shrink > 0 ? morphFilter(mk, w, h, false, 'square', p.shrink) : mk; });
    const any = new Uint8Array(w * h); for (const mk of masks) for (let i = 0; i < any.length; i++) if (mk[i] > 0) any[i] = 1;
    for (let c = 0; c < nc; c++) {
      const chs = imgs.map(m => m.ch[Math.min(c, m.nc - 1)]), gx = new Float32Array(w * h), gy = new Float32Array(w * h), init = new Float32Array(w * h);
      let sum = 0, cnt = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; let sx = 0, nx = 0, sy = 0, ny = 0, si = 0, ni = 0;
        for (let k = 0; k < chs.length; k++) {
          const mk = masks[k], a = chs[k];
          if (mk[i]) { si += a[i]; ni++; }
          if (x < w - 1 && mk[i] && mk[i + 1] && !(p.overlap === 'first' && nx)) { sx += a[i + 1] - a[i]; nx++; }
          if (y < h - 1 && mk[i] && mk[i + w] && !(p.overlap === 'first' && ny)) { sy += a[i + w] - a[i]; ny++; }
        }
        if (nx) gx[i] = sx / nx; if (ny) gy[i] = sy / ny; if (ni) { init[i] = si / ni; sum += init[i]; cnt++; }
      }
      const r = await poissonFromGradients(gx, gy, w, h, init, 10, ctx.job.sub(c / nc, (c + 1) / nc));
      let rs = 0; for (let i = 0; i < r.length; i++) if (any[i]) rs += r[i];
      const off = cnt ? (sum - rs) / cnt : 0, d = out.ch[c];
      for (let i = 0; i < r.length; i++) d[i] = any[i] ? clamp01(r[i] + off) : 0;
    }
    return { outputs: [{ id: p.name || 'Mosaik', img: out }] };
  }
});
defProc({
  id: 'HDRComposition', cat: 'intensity', short: 'HDR', kind: 'global',
  desc: 'HDR-Komposition linearer Belichtungen: die Bilder werden per LinearFit auf die längste Belichtung skaliert, gesättigte Bereiche mit weichem Übergang aus kürzeren Belichtungen ersetzt und das Ergebnis auf [0,1] normiert.',
  params: [pViews('targets', 'Bilder (registriert, linear)'), pNum('sat', 'Ersetzen ab', 0.9, 0.3, 1, 0.005), pNum('soft', 'Übergang (Glättung σ)', 3, 0, 30, 0.1), pBool('mask', 'HDR-Maske ausgeben', false), pText('name', 'Name des Ergebnisses', 'HDR')],
  run(_, p, ctx) {
    const imgs = p.targets.map(id => ctx.getImg(id)); if (imgs.length < 2) throw new Error('Bitte mindestens zwei Bilder wählen');
    const ref0 = imgs[0]; for (const m of imgs) if (!m.sameSize(ref0)) throw new Error('Alle Bilder müssen dieselbe Größe haben');
    const order = imgs.map((m, k) => [medianOf(sampleOf(luminanceOf(m), 5e5)), k]).sort((a, b) => b[0] - a[0]).map(q => imgs[q[1]]);
    const w = ref0.w, h = ref0.h, nc = Math.max(...imgs.map(m => m.nc)), acc = new Img(w, h, nc), base = order[0], usedMask = new Float32Array(w * h);
    for (let c = 0; c < nc; c++) acc.ch[c].set(base.ch[Math.min(c, base.nc - 1)]);
    let lum = luminanceOf(acc);
    for (let k = 1; k < order.length; k++) {
      const m = order[k], Lm = luminanceOf(m);
      let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (let i = 0; i < Lm.length; i += 3) { const a = Lm[i], b = lum[i]; if (b < p.sat * 0.9 && a > 0.002) { n++; sx += a; sy += b; sxx += a * a; sxy += a * b; } }
      const den = n * sxx - sx * sx, bb = den > 0 ? (n * sxy - sx * sy) / den : 1, aa = n ? (sy - bb * sx) / n : 0;
      const raw = new Float32Array(w * h); for (let i = 0; i < raw.length; i++) raw[i] = clamp01((lum[i] - p.sat) / (1 - p.sat) * 4);
      const wgt = p.soft > 0 ? gaussBlur(raw, w, h, p.soft) : raw;
      for (let c = 0; c < nc; c++) { const d = acc.ch[c], s = m.ch[Math.min(c, m.nc - 1)]; for (let i = 0; i < d.length; i++) { const t = clamp01(wgt[i]); if (t > 0) d[i] = d[i] * (1 - t) + (aa + bb * s[i]) * t; } }
      for (let i = 0; i < wgt.length; i++) usedMask[i] = Math.max(usedMask[i], clamp01(wgt[i]) * k / (order.length - 1));
      lum = luminanceOf(acc); ctx.log(`HDRComposition: Bild ${k + 1} skaliert mit Faktor ${fmt(bb, 3)}`);
    }
    let mx = 0; for (const d of acc.ch) for (let i = 0; i < d.length; i++) mx = Math.max(mx, d[i]);
    for (const d of acc.ch) for (let i = 0; i < d.length; i++) d[i] = Math.max(0, d[i]) / (mx || 1);
    const outs = [{ id: p.name || 'HDR', img: acc }]; if (p.mask) outs.push({ id: (p.name || 'HDR') + '_mask', img: new Img(w, h, 1, [usedMask]), isMask: true });
    return { outputs: outs };
  }
});
defProc({
  id: 'Divide', cat: 'background', short: 'Divide',
  desc: 'Dividiert das Bild durch ein Operandenbild (z. B. ein Flat oder ein Hintergrundmodell), wahlweise auf dessen Median normiert, mit optionalem Sockel.',
  params: [pView('operand', 'Operandenbild', { filter: 'same' }), pBool('normalize', 'Auf Median des Operanden normieren', true), pNum('pedestal', 'Sockel', 0, 0, 0.5, 0.0001)],
  run(img, p, ctx) {
    const op = ctx.getImg(p.operand); if (!img.sameSize(op)) throw new Error('Operand hat eine andere Größe');
    const out = img.blank();
    for (let c = 0; c < img.nc; c++) {
      const s = img.ch[c], o = op.ch[Math.min(c, op.nc - 1)], d = out.ch[c], k = p.normalize ? medianOf(sampleOf(o, 1e6)) : 1;
      for (let i = 0; i < s.length; i++) d[i] = clamp01(s[i] * k / Math.max(1e-6, o[i]) + p.pedestal);
    }
    return out;
  }
});
defProc({
  id: 'AssistedColorCalibration', cat: 'color', short: 'ACC', realtime: true,
  desc: 'Manueller Weißabgleich: Hintergrund pro Kanal abziehen (automatisch erkannte Bereiche oder Vorschau-Rechteck) und die Kanäle mit frei wählbaren Faktoren gewichten – mit Echtzeitvorschau.',
  params: [pNum('r', 'Gewicht Rot', 1, 0, 3, 0.001), pNum('g', 'Gewicht Grün', 1, 0, 3, 0.001), pNum('b', 'Gewicht Blau', 1, 0, 3, 0.001),
    pSel('bg', 'Hintergrund-Referenz', 'auto', [['auto', 'Automatisch (dunkle Bereiche)'], ['preview', 'Vorschau-Rechteck'], ['none', 'Keine']])],
  run(img, p, ctx) {
    if (img.nc < 3) throw new Error('Dieser Prozess benötigt ein RGB-Farbbild');
    let bgs = [0, 0, 0];
    if (p.bg !== 'none') {
      const rects = p.bg === 'preview' ? [previewRect(ctx)] : autoBackgroundRects(img);
      if (!rects[0]) throw new Error('Kein Vorschau-Rechteck definiert');
      bgs = [0, 1, 2].map(c => medianOf(rectsValues(img, c, rects)));
    }
    const k = [p.r, p.g, p.b], ref = (bgs[0] + bgs[1] + bgs[2]) / 3;
    return lutOp(img, [0, 1, 2].map(c => x => clamp01((x - bgs[c]) * k[c] + ref)));
  }
});
