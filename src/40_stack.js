// =====================================================================
//  Stacking: Integration mit Pixel-Rejection, Kalibrierung, Cosmetic
//  Correction, Subframe-Vermessung, Batch-Vorverarbeitung
// =====================================================================

function insertionSortPair(v, wts, n) {
  for (let i = 1; i < n; i++) {
    const x = v[i], wx = wts[i]; let j = i - 1;
    while (j >= 0 && v[j] > x) { v[j + 1] = v[j]; wts[j + 1] = wts[j]; j--; }
    v[j + 1] = x; wts[j + 1] = wx;
  }
}
function rangeMeanStd(v, lo, hi) {
  let s = 0; const n = hi - lo; for (let i = lo; i < hi; i++) s += v[i];
  const m = s / n; let q = 0; for (let i = lo; i < hi; i++) { const d = v[i] - m; q += d * d; }
  return [m, Math.sqrt(q / Math.max(1, n - 1))];
}
const rangeMedian = (v, lo, hi) => { const n = hi - lo, k = lo + (n >> 1); return n & 1 ? v[k] : 0.5 * (v[k - 1] + v[k]); };
// Rejection auf sortierten Werten v[0..m): liefert [lo, hi)
function rejectSorted(v, m, alg, o, wbuf) {
  let lo = 0, hi = m;
  if (m < 3 || alg === 'none') return [lo, hi];
  switch (alg) {
    case 'minmax': {
      const nl = Math.min(o.minmaxLow | 0, m - 1), nh = Math.min(o.minmaxHigh | 0, m - 1 - nl);
      return [nl, m - nh];
    }
    case 'percentile': {
      const med = rangeMedian(v, 0, m);
      if (med <= 0) return [lo, hi];
      while (lo < hi - 1 && (med - v[lo]) / med > o.pctLow) lo++;
      while (hi > lo + 1 && (v[hi - 1] - med) / med > o.pctHigh) hi--;
      return [lo, hi];
    }
    case 'sigma': {
      for (let it = 0; it < 20; it++) {
        if (hi - lo < 3) break;
        const med = rangeMedian(v, lo, hi), sd = rangeMeanStd(v, lo, hi)[1];
        if (!(sd > 0)) break;
        let nl = lo, nh = hi;
        while (nl < nh && v[nl] < med - o.sigmaLow * sd) nl++;
        while (nh > nl && v[nh - 1] > med + o.sigmaHigh * sd) nh--;
        if (nl === lo && nh === hi) break; lo = nl; hi = nh;
      }
      return [lo, Math.max(lo + 1, hi)];
    }
    case 'winsorized': {
      for (let it = 0; it < 20; it++) {
        const n = hi - lo; if (n < 3) break;
        let med = rangeMedian(v, lo, hi), sd = rangeMeanStd(v, lo, hi)[1];
        if (!(sd > 0)) break;
        for (let k = 0; k < 10; k++) {
          const t0 = med - 1.5 * sd, t1 = med + 1.5 * sd;
          for (let i = lo; i < hi; i++) wbuf[i - lo] = v[i] < t0 ? t0 : v[i] > t1 ? t1 : v[i];
          med = rangeMedian(wbuf, 0, n);
          const ns = 1.134 * rangeMeanStd(wbuf, 0, n)[1];
          if (Math.abs(ns - sd) < 5e-4 * sd) { sd = ns; break; }
          sd = ns;
        }
        if (!(sd > 0)) break;
        let nl = lo, nh = hi;
        while (nl < nh && v[nl] < med - o.sigmaLow * sd) nl++;
        while (nh > nl && v[nh - 1] > med + o.sigmaHigh * sd) nh--;
        if (nl === lo && nh === hi) break; lo = nl; hi = nh;
      }
      return [lo, Math.max(lo + 1, hi)];
    }
    case 'linearfit': {
      for (let it = 0; it < 20; it++) {
        const n = hi - lo; if (n < 4) break;
        let sx = 0, sy = 0, sxx = 0, sxy = 0;
        for (let i = lo; i < hi; i++) { sx += i; sy += v[i]; sxx += i * i; sxy += i * v[i]; }
        const den = n * sxx - sx * sx; if (!den) break;
        const b = (n * sxy - sx * sy) / den, a = (sy - b * sx) / n;
        let ad = 0; for (let i = lo; i < hi; i++) ad += Math.abs(v[i] - (a + b * i));
        const sd = ad / n; if (!(sd > 0)) break;
        let nl = lo, nh = hi;
        while (nl < nh && v[nl] < a + b * nl - o.sigmaLow * sd) nl++;
        while (nh > nl && v[nh - 1] > a + b * (nh - 1) + o.sigmaHigh * sd) nh--;
        if (nl === lo && nh === hi) break; lo = nl; hi = nh;
      }
      return [lo, Math.max(lo + 1, hi)];
    }
  }
  return [lo, hi];
}
function autoRejection(n) { return n < 3 ? 'none' : n < 6 ? 'percentile' : n < 15 ? 'winsorized' : 'linearfit'; }

async function integrateImages(frames, opts = {}, job = NOJOB, log = () => {}) {
  const N = frames.length;
  if (N < 1) throw new Error('Keine Bilder zum Integrieren');
  const w = frames[0].w, h = frames[0].h, nc = Math.min(...frames.map(f => f.nc)), np = w * h;
  for (const f of frames) if (f.w !== w || f.h !== h) throw new Error('Alle Bilder müssen dieselbe Größe haben (registrieren?)');
  const o = {
    combine: 'average', normalization: 'additive+scaling', weights: 'noise', rejection: 'winsorized',
    sigmaLow: 4, sigmaHigh: 3, minmaxLow: 1, minmaxHigh: 1, pctLow: 0.2, pctHigh: 0.1,
    clipLow: true, rangeLow: 0, clipHigh: false, rangeHigh: 0.98, rejectionMaps: false, refIndex: 0, customWeights: null, exposures: null, ...opts
  };
  if (o.rejection === 'auto') o.rejection = autoRejection(N);
  const needNoise = o.weights === 'noise' || o.weights === 'snr';
  const st = [];
  for (let k = 0; k < N; k++) {
    st.push([]);
    for (let c = 0; c < nc; c++) {
      const a = sampleOf(frames[k].ch[c], 1.5e6), med = medianOf(a), scale = Math.max(1e-7, madOf(a, med) * 1.4826);
      st[k].push({ med, scale, noise: needNoise ? noiseSigma(frames[k].ch[c], w, h) : 0 });
    }
    await job.step(0.15 * (k + 1) / N, 'Statistik ' + (k + 1) + '/' + N);
  }
  const ref = clamp(o.refIndex | 0, 0, N - 1), A = [], B = [], W = [];
  for (let k = 0; k < N; k++) {
    A.push([]); B.push([]); W.push([]);
    for (let c = 0; c < nc; c++) {
      const { med: m, scale: s, noise } = st[k][c], { med: mr, scale: sr } = st[ref][c];
      let a = 1, b = 0;
      switch (o.normalization) {
        case 'additive': b = mr - m; break;
        case 'multiplicative': a = m > 0 ? mr / m : 1; break;
        case 'additive+scaling': a = sr / s; b = mr - m * a; break;
      }
      A[k].push(a); B[k].push(b);
      let wt = 1;
      if (o.weights === 'noise') wt = noise > 0 ? 1 / ((noise * a) ** 2) : 1;
      else if (o.weights === 'snr') wt = noise > 0 ? (s / noise) ** 2 : 1;
      else if (o.weights === 'exposure') wt = (o.exposures && o.exposures[k]) || 1;
      else if (o.weights === 'custom') { const cw = o.customWeights ? o.customWeights[k] : 1; wt = Number.isFinite(cw) && cw >= 0 ? cw : 1; } // 0 = Bild zählt nicht
      W[k].push(wt);
    }
  }
  for (let c = 0; c < nc; c++) { let mx = 0; for (let k = 0; k < N; k++) mx = Math.max(mx, W[k][c]); for (let k = 0; k < N; k++) W[k][c] = mx > 0 ? W[k][c] / mx : 1; }
  log(`Integration: ${N} Bilder, Kombination ${o.combine}, Normalisierung ${o.normalization}, Gewichte ${o.weights}, Rejection ${o.rejection}`);
  const out = new Img(w, h, nc), rejL = o.rejectionMaps ? new Img(w, h, nc) : null, rejH = o.rejectionMaps ? new Img(w, h, nc) : null;
  const v = new Float64Array(N), wt = new Float64Array(N), wbuf = new Float64Array(N);
  const totals = [];
  for (let c = 0; c < nc; c++) {
    const src = frames.map(f => f.ch[c]), Ac = A.map(a => a[c]), Bc = B.map(b => b[c]), Wc = W.map(x => x[c]), d = out.ch[c];
    let rl = 0, rh = 0, rr = 0, p0 = 0;
    const K = rsKernel(np);
    if (K) { // Rust-Kern in Bändern; bricht er ab, rechnet die Schleife darunter ab dort weiter
      const cnt = [0, 0, 0], BAND = Math.max(4096, Math.min(1 << 18, Math.floor((64 << 20) / (4 * N))));
      while (p0 < np) {
        const m = Math.min(BAND, np - p0);
        if (!K.integrate(src, p0, m, Ac, Bc, Wc, o, d, rejL && rejL.ch[c], rejH && rejH.ch[c], cnt)) break;
        p0 += m;
        await job.step(0.15 + 0.85 * (c + p0 / np) / nc, 'Integriere Kanal ' + (c + 1) + '/' + nc);
      }
      rl = cnt[0]; rh = cnt[1]; rr = cnt[2];
    }
    for (let p = p0; p < np; p++) {
      let m = 0, rangeLowCnt = 0, rangeHighCnt = 0;
      for (let k = 0; k < N; k++) {
        const raw = src[k][p];
        if (o.clipLow && raw <= o.rangeLow) { rangeLowCnt++; continue; }
        if (o.clipHigh && raw >= o.rangeHigh) { rangeHighCnt++; continue; }
        v[m] = raw * Ac[k] + Bc[k]; wt[m] = Wc[k]; m++;
      }
      if (m === 0) { d[p] = 0; rr += N; continue; }
      insertionSortPair(v, wt, m);
      const [lo, hi] = rejectSorted(v, m, o.rejection, o, wbuf);
      let r;
      switch (o.combine) {
        case 'median': r = rangeMedian(v, lo, hi); break;
        case 'min': r = v[lo]; break;
        case 'max': r = v[hi - 1]; break;
        default: { let s = 0, sw = 0; for (let i = lo; i < hi; i++) { s += v[i] * wt[i]; sw += wt[i]; } r = sw > 0 ? s / sw : rangeMedian(v, lo, hi); }
      }
      d[p] = r;
      rl += lo; rh += m - hi; rr += rangeLowCnt + rangeHighCnt;
      if (rejL) { rejL.ch[c][p] = (lo + rangeLowCnt) / N; rejH.ch[c][p] = (m - hi + rangeHighCnt) / N; }
      if ((p & 16383) === 0) await job.step(0.15 + 0.85 * (c + p / np) / nc, 'Integriere Kanal ' + (c + 1) + '/' + nc);
    }
    totals.push({ low: rl / (np * N), high: rh / (np * N), range: rr / (np * N) });
  }
  out.clamp01();
  totals.forEach((t, c) => log(`  Kanal ${c}: verworfen ${(100 * t.low).toFixed(2)} % niedrig, ${(100 * t.high).toFixed(2)} % hoch, ${(100 * t.range).toFixed(2)} % Bereich`));
  const noiseOut = out.ch.map(ch => noiseSigma(ch, w, h));
  const noiseIn = st[ref].map(s => s.noise || 0);
  return { img: out, rejLow: rejL, rejHigh: rejH, totals, weights: W.map(x => x[0]), noise: noiseOut, noiseRef: noiseIn };
}

// ---------- Kalibrierung ----------
function normalizeFlat(flat, cfa = false) {
  const out = flat.blank();
  if (cfa && flat.nc === 1) {
    const s = flat.ch[0], d = out.ch[0], sum = [0, 0, 0, 0], cnt = [0, 0, 0, 0], w = flat.w;
    for (let i = 0; i < s.length; i++) { const x = i % w, y = (i / w) | 0, p = (y & 1) * 2 + (x & 1); sum[p] += s[i]; cnt[p]++; }
    const mean = sum.map((v, i) => (cnt[i] ? v / cnt[i] : 1));
    for (let i = 0; i < s.length; i++) { const x = i % w, y = (i / w) | 0, p = (y & 1) * 2 + (x & 1); d[i] = mean[p] > 0 ? s[i] / mean[p] : 1; }
  } else {
    for (let c = 0; c < flat.nc; c++) { const m = meanStdOf(flat.ch[c])[0] || 1; const s = flat.ch[c], d = out.ch[c]; for (let i = 0; i < s.length; i++) d[i] = s[i] / m; }
  }
  return out;
}
function calibrateImage(light, o) {
  const { bias, dark, flatN, darkHasBias = true, darkScale = 1, pedestal = 0 } = o;
  for (const m of [bias, dark, flatN]) if (m && !light.sameSize(m)) throw new Error('Kalibrierbild hat eine andere Größe als das Lightframe');
  const out = light.blank();
  for (let c = 0; c < light.nc; c++) {
    const L = light.ch[c], d = out.ch[c];
    const Bc = bias ? bias.ch[Math.min(c, bias.nc - 1)] : null, Dc = dark ? dark.ch[Math.min(c, dark.nc - 1)] : null, Fc = flatN ? flatN.ch[Math.min(c, flatN.nc - 1)] : null;
    for (let i = 0; i < L.length; i++) {
      let v = L[i];
      if (Dc) {
        if (darkHasBias) { if (Bc) v -= Bc[i] + darkScale * (Dc[i] - Bc[i]); else v -= Dc[i]; }
        else { if (Bc) v -= Bc[i]; v -= darkScale * Dc[i]; }
      } else if (Bc) v -= Bc[i];
      if (Fc) { const f = Fc[i]; if (f > 1e-4) v /= f; }
      v += pedestal;
      d[i] = v > 0 ? (v < 1 ? v : 1) : 0;
    }
  }
  return out;
}
function optimizeDarkScale(light, bias, dark, darkHasBias = true) {
  const w = light.w, h = light.h, cw = Math.min(w, 512), chh = Math.min(h, 512), x0 = (w - cw) >> 1, y0 = (h - chh) >> 1;
  const L = light.crop(x0, y0, cw, chh).ch[0], Bc = bias ? bias.crop(x0, y0, cw, chh).ch[0] : null, D = dark.crop(x0, y0, cw, chh).ch[0];
  const base = new Float32Array(cw * chh), Dc = new Float32Array(cw * chh), tmp = new Float32Array(cw * chh);
  for (let i = 0; i < base.length; i++) { base[i] = L[i] - (Bc ? Bc[i] : 0); Dc[i] = darkHasBias && Bc ? D[i] - Bc[i] : D[i]; }
  if (darkHasBias && !Bc) return 1;
  const f = k => { for (let i = 0; i < tmp.length; i++) tmp[i] = base[i] - k * Dc[i]; return noiseSigma(tmp, cw, chh); };
  let a = 0, b = 2.5; const g = 0.6180339887;
  let x1 = b - g * (b - a), x2 = a + g * (b - a), f1 = f(x1), f2 = f(x2);
  for (let it = 0; it < 18; it++) {
    if (f1 < f2) { b = x2; x2 = x1; f2 = f1; x1 = b - g * (b - a); f1 = f(x1); }
    else { a = x1; x1 = x2; f1 = f2; x2 = a + g * (b - a); f2 = f(x2); }
  }
  return (a + b) / 2;
}

// ---------- Cosmetic Correction ----------
function cosmeticCorrect(img, o = {}) {
  const opt = { hot: true, hotSigma: 3, cold: true, coldSigma: 3, cfa: false, ratio: 3, defectMap: null, ...o };
  const s = opt.cfa ? 2 : 1, w = img.w, h = img.h, out = img.clone();
  let nHot = 0, nCold = 0, nMap = 0;
  const nb = new Float64Array(8), ring = new Float64Array(16);
  const OFF = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([x, y]) => [x * s, y * s]);
  const RING = [];
  for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (Math.max(Math.abs(x), Math.abs(y)) === 2) RING.push([x * s, y * s]);
  const neighMed = (src, x, y) => {
    for (let k = 0; k < 8; k++) nb[k] = src[mirrorIdx(y + OFF[k][1], h) * w + mirrorIdx(x + OFF[k][0], w)];
    nb.sort(); return 0.5 * (nb[3] + nb[4]);
  };
  for (let c = 0; c < img.nc; c++) {
    const src = img.ch[c], d = out.ch[c];
    if (opt.defectMap) for (const p of opt.defectMap) { d[p] = neighMed(src, p % w, (p / w) | 0); nMap++; }
    if (!opt.hot && !opt.cold) continue;
    // globale Streuung der Abweichung vom lokalen Median (Stichprobe)
    const samp = [], step = Math.max(1, Math.floor(w * h / 150000));
    for (let p = 0; p < w * h; p += step) { const x = p % w, y = (p / w) | 0; samp.push(src[p] - neighMed(src, x, y)); }
    const sa = Float32Array.from(samp), sm = medianOf(sa), sg = Math.max(1e-6, madOf(sa, sm) * 1.4826);
    const B = 2 * s;
    for (let y = B; y < h - B; y++) for (let x = B; x < w - B; x++) {
      const o2 = y * w + x, v = src[o2];
      for (let k = 0; k < 8; k++) nb[k] = src[o2 + OFF[k][1] * w + OFF[k][0]];
      let mn = nb[0], mx = nb[0];
      for (let k = 1; k < 8; k++) { if (nb[k] < mn) mn = nb[k]; if (nb[k] > mx) mx = nb[k]; }
      if (opt.hot && v - mx > opt.hotSigma * sg) {
        for (let k = 0; k < 16; k++) ring[k] = src[o2 + RING[k][1] * w + RING[k][0]];
        ring.sort(); const bg = 0.5 * (ring[7] + ring[8]);
        if (v - bg > opt.ratio * Math.max(1e-9, mx - bg)) { nb.sort(); d[o2] = 0.5 * (nb[3] + nb[4]); nHot++; }
      } else if (opt.cold && mn - v > opt.coldSigma * sg) { nb.sort(); d[o2] = 0.5 * (nb[3] + nb[4]); nCold++; }
    }
  }
  return { img: out, nHot, nCold, nMap };
}
function hotMapFromDark(dark, sigma = 5) {
  const a = dark.ch[0], s = sampleOf(a, 2e6), med = medianOf(s), sg = Math.max(1e-6, madOf(s, med) * 1.4826), idx = [];
  for (let i = 0; i < a.length; i++) if (a[i] > med + sigma * sg) idx.push(i);
  return Uint32Array.from(idx);
}

// ---------- Subframe-Vermessung ----------
function measureFrame(img, o = {}) {
  const L = img.nc >= 3 ? luminanceOf(img) : img.ch[0], w = img.w, h = img.h;
  const noise = noiseSigma(L, w, h), s = sampleOf(L, 2e6), med = medianOf(s), madn = madOf(s, med) * 1.4826;
  const stars = detectStars(L, w, h, { maxStars: o.maxStars || 300, sensitivity: o.sensitivity || 6, noise });
  const psf = psfSummary(L, w, h, stars, o.nFit || 30, o.model || 'gaussian');
  return { noise, median: med, madn, snr: noise > 0 ? (madn / noise) ** 2 : 0, stars: stars.length, fwhm: psf ? psf.fwhm : NaN, ecc: psf ? psf.ecc : NaN, psfN: psf ? psf.n : 0, starList: stars };
}

// ---------- Batch-Vorverarbeitung (WBPP-ähnlich) ----------
async function runBatchPreprocessing(input, opts, job = NOJOB, log = () => {}) {
  const o = {
    cfa: 'auto', debayerMethod: 'bilinear', cosmetic: true, hotSigma: 3, coldSigma: 3, darkScale: 'none', pedestal: 0,
    register: true, regModel: 'similarity', interp: 'bicubic', rejection: 'auto', sigmaLow: 4, sigmaHigh: 3,
    weights: 'quality', reference: 'best', maxFWHM: 0, maxEcc: 0, minStars: 0, separateCFAFlat: true, rejectionMaps: false, ...opts
  };
  const T0 = now(), res = { masters: {}, report: [], result: null };
  const lights = input.lights.slice();
  if (!lights.length) throw new Error('Keine Lightframes angegeben');
  const w = lights[0].img.w, h = lights[0].img.h;
  for (const l of lights) if (l.img.w !== w || l.img.h !== h) throw new Error('Lightframes haben unterschiedliche Größen: ' + l.name);
  const kv = f => fitsKV(f.fits || []);
  let pattern = null;
  if (o.cfa === 'auto') { const k = kv(lights[0]); pattern = lights[0].img.nc === 1 ? (lights[0].info && lights[0].info.bayer) || (typeof k.BAYERPAT === 'string' ? k.BAYERPAT.trim() : null) : null; }
  else if (o.cfa !== 'none') pattern = o.cfa;
  const isCFA = !!pattern && lights[0].img.nc === 1;
  log(`Batch: ${lights.length} Lights, ${input.darks.length} Darks, ${input.flats.length} Flats, ${input.bias.length} Bias` + (isCFA ? `, CFA ${pattern}` : ''));
  const integrateMaster = async (frames, name, extra, jb) => {
    const n = frames.length;
    const r = await integrateImages(frames.map(f => f.img), { combine: 'average', normalization: 'none', weights: 'none', rejection: n >= 6 ? 'winsorized' : n >= 3 ? 'percentile' : 'none', sigmaLow: 3, sigmaHigh: 3, clipLow: false, ...extra }, jb, () => {});
    log(`  Master ${name} aus ${n} Bildern erstellt`); return r.img;
  };
  // 1) Master-Bias / Dark / Flat
  let mBias = null, mDark = null, mFlat = null;
  if (input.bias.length) mBias = res.masters.bias = await integrateMaster(input.bias, 'Bias', {}, job.sub(0, 0.06));
  if (input.darks.length) mDark = res.masters.dark = await integrateMaster(input.darks, 'Dark', {}, job.sub(0.06, 0.14));
  if (input.flats.length) {
    const cal = input.flats.map(f => ({ img: mBias ? calibrateImage(f.img, { bias: mBias }) : f.img }));
    if (!mBias) log('  Hinweis: keine Bias-Frames – Flats werden unkalibriert verwendet');
    mFlat = res.masters.flat = await integrateMaster(cal, 'Flat', { normalization: 'multiplicative' }, job.sub(0.14, 0.22));
  }
  const flatN = mFlat ? normalizeFlat(mFlat, isCFA && o.separateCFAFlat) : null;
  const hotMap = mDark && o.cosmetic ? hotMapFromDark(mBias ? calibrateImage(mDark, { bias: mBias }) : mDark, 6) : null;
  if (hotMap) log(`  ${hotMap.length} heiße Pixel aus dem Master-Dark kartiert`);
  // 2) Kalibrieren, Cosmetic, Debayer
  const darkExp = mDark ? exposureOf(input.darks[0]) : 0;
  const frames = [];
  for (let i = 0; i < lights.length; i++) {
    const L = lights[i]; let img = L.img;
    if (mBias || mDark || flatN) {
      let k = 1;
      if (mDark && o.darkScale === 'exposure') { const le = exposureOf(L); k = darkExp > 0 && le > 0 ? le / darkExp : 1; }
      else if (mDark && o.darkScale === 'optimize') k = optimizeDarkScale(img, mBias, mDark, true);
      img = calibrateImage(img, { bias: mBias, dark: mDark, flatN, darkHasBias: true, darkScale: k, pedestal: o.pedestal });
    }
    if (o.cosmetic) {
      const cc = cosmeticCorrect(img, { hotSigma: o.hotSigma, coldSigma: o.coldSigma, cfa: isCFA, defectMap: hotMap });
      img = cc.img;
      if (i === 0) log(`  Cosmetic Correction (Bild 1): ${cc.nMap} kartiert, ${cc.nHot} heiß, ${cc.nCold} kalt`);
    }
    if (isCFA) img = debayer(img, pattern, o.debayerMethod);
    frames.push({ name: L.name, img, fits: L.fits || [] });
    lights[i] = null;
    await job.step((i + 1) / lights.length * 0.25 + 0.22, 'Kalibriere ' + (i + 1) + '/' + lights.length);
  }
  // 3) Vermessen und gewichten
  const meas = [];
  for (let i = 0; i < frames.length; i++) {
    meas.push(measureFrame(frames[i].img, { nFit: 25 }));
    await job.step(0.47 + 0.13 * (i + 1) / frames.length, 'Vermesse ' + (i + 1) + '/' + frames.length);
  }
  const fwMin = Math.min(...meas.map(m => (isFinite(m.fwhm) ? m.fwhm : 99)));
  meas.forEach((m, i) => {
    const q = o.weights === 'noise' ? 1 / (m.noise * m.noise) : o.weights === 'snr' ? m.snr : m.snr * (isFinite(m.fwhm) ? (fwMin / m.fwhm) ** 2 : 0.5);
    m.weight = q;
    m.approved = !((o.maxFWHM > 0 && m.fwhm > o.maxFWHM) || (o.maxEcc > 0 && m.ecc > o.maxEcc) || (o.minStars > 0 && m.stars < o.minStars) || m.stars < 4);
  });
  const wMax = Math.max(...meas.map(m => m.weight));
  meas.forEach((m, i) => { m.weight /= wMax || 1; res.report.push({ name: frames[i].name, fwhm: m.fwhm, ecc: m.ecc, stars: m.stars, noise: m.noise, snr: m.snr, weight: m.weight, approved: m.approved, registered: false }); });
  let idx = frames.map((_, i) => i).filter(i => meas[i].approved);
  if (!idx.length) throw new Error('Kein Lightframe hat die Qualitätskriterien erfüllt');
  if (idx.length < frames.length) log(`  ${frames.length - idx.length} Frames wegen Qualitätskriterien verworfen`);
  const refI = o.reference === 'first' ? idx[0] : idx.reduce((a, b) => (meas[b].weight > meas[a].weight ? b : a), idx[0]);
  log(`  Referenzbild: ${frames[refI].name} (FWHM ${fmt(meas[refI].fwhm, 2)} px)`);
  // 4) Registrieren
  const aligned = [], wts = [], used = []; // used: Nummern der tatsächlich gestapelten Bilder (gleiche Reihenfolge wie aligned)
  if (o.register) {
    const refStars = meas[refI].starList;
    for (let t = 0; t < idx.length; t++) {
      const i = idx[t];
      if (i === refI) { aligned.push(frames[i].img); used.push(i); wts.push(meas[i].weight); res.report[i].registered = true; continue; }
      try {
        const m = matchStarSets(refStars, meas[i].starList, { model: o.regModel });
        const im = await warpAffine(frames[i].img, m.T, w2(frames[refI].img), h2(frames[refI].img), o.interp, 0, job.sub(0.6 + 0.2 * t / idx.length, 0.6 + 0.2 * (t + 1) / idx.length));
        aligned.push(im); used.push(i); wts.push(meas[i].weight); res.report[i].registered = true;
        res.report[i].shift = `${fmt(m.dx, 1)}, ${fmt(m.dy, 1)} / ${fmt(m.rotation, 2)}°`;
        log(`  ${frames[i].name}: ${m.matches} Sterne, RMS ${fmt(m.rms, 2)} px, Δ ${fmt(m.dx, 1)}/${fmt(m.dy, 1)} px, ${fmt(m.rotation, 2)}°`);
      } catch (e) { log(`  ${frames[i].name}: Registrierung fehlgeschlagen – ${e.message}`); }
      frames[i].img = null;
    }
  } else for (const i of idx) { aligned.push(frames[i].img); used.push(i); wts.push(meas[i].weight); }
  if (!aligned.length) throw new Error('Keine Frames für die Integration übrig');
  // 5) Integrieren
  const refPos = Math.max(0, used.indexOf(refI)); // auf das Referenzbild normieren, nicht auf das erste
  const ir = await integrateImages(aligned, {
    combine: 'average', normalization: 'additive+scaling', weights: 'custom', customWeights: wts, rejection: o.rejection === 'auto' ? autoRejection(aligned.length) : o.rejection,
    sigmaLow: o.sigmaLow, sigmaHigh: o.sigmaHigh, clipLow: true, rangeLow: 0, refIndex: refPos, rejectionMaps: o.rejectionMaps
  }, job.sub(0.8, 1), log);
  res.result = ir.img; res.rejLow = ir.rejLow; res.rejHigh = ir.rejHigh;
  res.fits = (frames[refI].fits || []).filter(c => !['IMAGETYP', 'EXPTIME', 'EXPOSURE'].includes(c.k));
  const totalExp = used.reduce((s, i) => s + exposureOf(frames[i]), 0);
  res.fits.push({ k: 'IMAGETYP', v: 'Master Light', c: 'Integriertes Bild' }, { k: 'NCOMBINE', v: aligned.length, c: 'Anzahl integrierter Frames' });
  if (totalExp > 0) res.fits.push({ k: 'EXPTIME', v: totalExp, c: 'Gesamtbelichtung [s]' });
  log(`Batch fertig in ${((now() - T0) / 1000).toFixed(1)} s – ${aligned.length} Frames integriert`);
  return res;
}
const w2 = im => im.w, h2 = im => im.h;
