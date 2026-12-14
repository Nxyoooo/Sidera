// =====================================================================
//  Raw-Entwicklung: Bildentwicklung mit den Reglern eines Raw-Konverters
//  (angelehnt an den Camera-Raw-Filter, kein Adobe-Produkt). Ohne DOM.
//  Arbeitet auf gestreckten (nichtlinearen) Bildern; alle Regler in den
//  gewohnten Einheiten (−100 … +100, Belichtung in Blendenstufen).
//  Bei Standardwerten liefert der Prozess exakt das Eingangsbild.
// =====================================================================

const RAW_BANDS = [['Red', 'Rot', 0], ['Orange', 'Orange', 30], ['Yellow', 'Gelb', 60], ['Green', 'Grün', 120], ['Aqua', 'Aquamarin', 180], ['Blue', 'Blau', 240], ['Purple', 'Lila', 270], ['Magenta', 'Magenta', 300]];
const RAW_CG = [['Sh', 'shadows'], ['Mid', 'mid'], ['Hi', 'high'], ['Gl', 'global']];
// Werte, die nur die Anzeige im Dialog steuern (keine Bildwirkung)
const RAW_UI_KEYS = new Set(['hslMode', 'cgRegion']);

// ---------- Farbraum OKLab (aus linearem RGB) ----------
function rawOklab(r, g, b, o) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  o[0] = 0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s;
  o[1] = 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s;
  o[2] = 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s;
  return o;
}
function rawOklabInv(L, a, b, o) {
  const l = L + 0.3963377774 * a + 0.2158037573 * b, m = L - 0.1055613458 * a - 0.0638541728 * b, s = L - 0.0894841775 * a - 1.2914855480 * b;
  const l3 = l * l * l, m3 = m * m * m, s3 = s * s * s;
  o[0] = 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  o[1] = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  o[2] = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3;
  return o;
}
// OKLab-Richtung (Einheitsvektor a/b) und Farbwinkel eines HSV-Farbtons (Grad)
function rawHueDir(deg) {
  const c = hsvToRGB(deg / 360, 1, 1), o = rawOklab(lin(c[0]), lin(c[1]), lin(c[2]), [0, 0, 0]), r = Math.sqrt(o[1] * o[1] + o[2] * o[2]) || 1;
  return { a: o[1] / r, b: o[2] / r, ang: (Math.atan2(o[2], o[1]) * 180 / Math.PI + 360) % 360 };
}
let _rawBandC = null;
function rawBandCenters() { return _rawBandC || (_rawBandC = RAW_BANDS.map(b => rawHueDir(b[2]).ang)); }
// Gewichte der acht Farbbereiche für einen OKLab-Farbwinkel (weicher Übergang zwischen Nachbarn)
function rawBandWeights(ang, wt) {
  const C = rawBandCenters(); wt.fill(0);
  for (let k = 0; k < 8; k++) {
    const a = C[k], b = k < 7 ? C[k + 1] : C[0] + 360; let t = ang; if (t < a) t += 360;
    if (t >= a && t < b) { const s = 0.5 + 0.5 * Math.cos(Math.PI * (t - a) / (b - a)); wt[k] = s; wt[(k + 1) % 8] = 1 - s; return wt; }
  }
  wt[0] = 1; return wt;
}
const rawSmooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- Kantenerhaltende Glättung (Guided Filter nach He et al., auf verkleinertem Raster) ----------
function rawDown(src, w, h, s) {
  const sw = Math.ceil(w / s), sh = Math.ceil(h / s), out = new Float32Array(sw * sh), cnt = new Float32Array(sw * sh);
  for (let y = 0; y < h; y++) { const o = ((y / s) | 0) * sw; for (let x = 0; x < w; x++) { const k = o + ((x / s) | 0); out[k] += src[y * w + x]; cnt[k]++; } }
  for (let i = 0; i < out.length; i++) out[i] /= cnt[i];
  return out;
}
function rawUpInto(small, sw, sh, s, w, h, f) { // bilinear auf volle Größe; f(i, wert)
  for (let y = 0; y < h; y++) {
    const v = clamp((y + 0.5) / s - 0.5, 0, sh - 1), y0 = Math.floor(v), y1 = Math.min(sh - 1, y0 + 1), fy = v - y0;
    for (let x = 0; x < w; x++) {
      const u = clamp((x + 0.5) / s - 0.5, 0, sw - 1), x0 = Math.floor(u), x1 = Math.min(sw - 1, x0 + 1), fx = u - x0;
      const a = small[y0 * sw + x0] * (1 - fx) + small[y0 * sw + x1] * fx, b = small[y1 * sw + x0] * (1 - fx) + small[y1 * sw + x1] * fx;
      f(y * w + x, a + (b - a) * fy);
    }
  }
}
function rawBox(src, w, h, r, tmp) { const out = new Float32Array(w * h); boxBlur1D(src, tmp, w, h, r, true); boxBlur1D(tmp, out, w, h, r, false); return out; }
function rawGuided(I, w, h, r, eps) { // selbstgeführt: q = a·I + b
  const s = Math.max(1, Math.floor(r / 6)), sw = Math.ceil(w / s), sh = Math.ceil(h / s), n = sw * sh, rr = Math.max(1, Math.round(r / s));
  const Is = s > 1 ? rawDown(I, w, h, s) : I, tmp = new Float32Array(n), sq = new Float32Array(n);
  for (let i = 0; i < n; i++) sq[i] = Is[i] * Is[i];
  const mI = rawBox(Is, sw, sh, rr, tmp), mII = rawBox(sq, sw, sh, rr, tmp), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = Math.max(0, mII[i] - mI[i] * mI[i]), a = v / (v + eps); A[i] = a; B[i] = mI[i] - a * mI[i]; }
  const mA = rawBox(A, sw, sh, rr, tmp), mB = rawBox(B, sw, sh, rr, tmp), out = new Float32Array(w * h);
  if (s === 1) { for (let i = 0; i < out.length; i++) out[i] = mA[i] * I[i] + mB[i]; return out; }
  rawUpInto(mA, sw, sh, s, w, h, (i, v) => { out[i] = v * I[i]; });
  rawUpInto(mB, sw, sh, s, w, h, (i, v) => { out[i] += v; });
  return out;
}

// ---------- Tonkurve (Weiß, Schwarz, Kontrast, parametrische Kurve, Punktkurve RGB) ----------
function rawParamPts(p) {
  let s1 = clamp(p.split1 / 100, 0.05, 0.9), s2 = clamp(p.split2 / 100, s1 + 0.02, 0.95), s3 = clamp(p.split3 / 100, s2 + 0.02, 0.98);
  const xs = [s1 / 2, (s1 + s2) / 2, (s2 + s3) / 2, (s3 + 1) / 2], d = [p.pcShadows, p.pcDarks, p.pcLights, p.pcHighlights].map(v => 0.13 * v / 100);
  const pts = [[0, 0]]; let prev = 0;
  for (let k = 0; k < 4; k++) { const y = clamp(xs[k] + d[k], prev + 0.004, 1 - 0.004 * (4 - k)); pts.push([xs[k], y]); prev = y; }
  pts.push([1, 1]); return pts;
}
// Zusammengesetzte Kurve f(v) für v in [0, 2] (Werte über 1 = Lichter jenseits des Weißpunkts)
function rawToneFn(p, prof) {
  const k = p.blacks / 100, wv = p.whites / 100, c = clamp((p.contrast + prof.contrast) / 100, -1, 1);
  const par = [p.pcShadows, p.pcDarks, p.pcLights, p.pcHighlights].some(v => v) ? curveLUT(rawParamPts(p), 'pchip') : null;
  const K = p.curves && p.curves.K && !isIdentityCurve(p.curves.K) ? curveLUT(p.curves.K, 'pchip') : null;
  if (!k && !wv && !c && !par && !K) return null;
  return v => {
    let y = v;
    if (k) { const q = Math.max(0, 1 - v), q2 = q * q; y += (k > 0 ? 0.12 : 0.15) * k * q2 * q2 * q2; }
    if (wv) { const q = Math.min(1, Math.max(0, v)), q2 = q * q; y += 0.15 * wv * q2 * q2 * q2; }
    if (c && y > 0 && y < 1) y -= c * 0.12 * Math.sin(2 * Math.PI * y);
    if (par) y = y >= 1 ? y : lutEval(par, y);
    if (K) y = y >= 1 ? lutEval(K, 1) + (y - 1) : lutEval(K, y);
    return y;
  };
}
// Tabelle über [0, 2] für schnelle Auswertung
function rawLUT2(f, N = 8192) { const t = new Float32Array(N + 2); for (let i = 0; i <= N; i++) t[i] = f(2 * i / N); t[N + 1] = t[N]; return t; }
const rawLut2Eval = (T, v) => { const N = T.length - 2; if (!(v > 0)) return T[0] + (v < 0 ? v * (T[1] - T[0]) * N / 2 : 0); if (v >= 2) return T[N]; const x = v * N / 2, i = x | 0; return T[i] + (x - i) * (T[i + 1] - T[i]); };
// Farbtontreue Anwendung einer Kurve auf RGB (größter und kleinster Kanal über die Kurve, mittlerer anteilig – wie im DNG-Standard)
function rawRGBTone(T, r, g, b, o) {
  let hi, mid, lo, ih, im, il;
  if (r >= g) { if (g >= b) { hi = r; mid = g; lo = b; ih = 0; im = 1; il = 2; } else if (b > r) { hi = b; mid = r; lo = g; ih = 2; im = 0; il = 1; } else { hi = r; mid = b; lo = g; ih = 0; im = 2; il = 1; } }
  else { if (r >= b) { hi = g; mid = r; lo = b; ih = 1; im = 0; il = 2; } else if (b > g) { hi = b; mid = g; lo = r; ih = 2; im = 1; il = 0; } else { hi = g; mid = b; lo = r; ih = 1; im = 2; il = 0; } }
  const H = rawLut2Eval(T, hi), L = rawLut2Eval(T, lo);
  o[ih] = H; o[il] = L; o[im] = hi > lo ? L + (H - L) * (mid - lo) / (hi - lo) : H;
  return o;
}
const RAW_PROFILES = { color: { contrast: 0, sat: 1 }, vivid: { contrast: 12, sat: 1.22 }, neutral: { contrast: -14, sat: 0.88 }, mono: { contrast: 0, sat: 1 } };

// ---------- Kalibrierung: Primärfarben drehen/sättigen, Weiß bleibt Weiß ----------
function rawCalibMatrix(p) {
  const prim = [[1, 0, 0, p.calRedHue, p.calRedSat], [0, 1, 0, p.calGreenHue, p.calGreenSat], [0, 0, 1, p.calBlueHue, p.calBlueSat]];
  if (prim.every(q => !q[3] && !q[4])) return null;
  const cols = prim.map(([r, g, b, hu, sa]) => {
    const o = rawOklab(r, g, b, [0, 0, 0]), C = Math.sqrt(o[1] * o[1] + o[2] * o[2]) * (1 + 0.6 * sa / 100), th = Math.atan2(o[2], o[1]) + hu / 100 * 25 * Math.PI / 180;
    return rawOklabInv(o[0], C * Math.cos(th), C * Math.sin(th), [0, 0, 0]);
  });
  const M = [0, 1, 2].map(i => cols.map(c => c[i])), s = solveLinear(M.map(r => r.slice()), [1, 1, 1]);
  return M.map(row => row.map((v, j) => v * s[j]));
}

// ---------- Optik: Querfehler (laterale chromatische Aberration) ----------
// Sucht die radiale Vergrößerung von R und B gegenüber G, bei der die Kanten am besten übereinstimmen, und skaliert die Kanäle.
function rawLateralCA(E, w, h) {
  const [R, G, B] = E, n = w * h, cx = (w - 1) / 2, cy = (h - 1) / 2, gr = new Float32Array(n), bd = Math.max(3, Math.round(0.03 * Math.min(w, h)));
  for (let y = bd; y < h - bd; y++) for (let x = bd; x < w - bd; x++) { const i = y * w + x, gx = G[i + 1] - G[i - 1], gy = G[i + w] - G[i - w]; gr[i] = gx * gx + gy * gy; }
  const smp = sampleOf(gr, 2e5), thr = percentileOf(smp.slice(), 0.985), pts = [];
  if (!(thr > 1e-7)) return { r: 0, b: 0 };
  const stride = Math.max(1, Math.round(n / 6e5));
  for (let i = 0; i < n && pts.length < 40000; i += stride) if (gr[i] >= thr) { const y = (i / w) | 0, x = i - y * w; if (Math.hypot(x - cx, y - cy) > 0.25 * Math.hypot(cx, cy)) pts.push(i); }
  if (pts.length < 200) return { r: 0, b: 0 };
  // Vergleich über Gradienten (Kanäle haben verschiedene Helligkeit, aber Kanten an derselben Stelle)
  const grad = C => { const gx = new Float32Array(n), gy = new Float32Array(n); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; gx[i] = C[i + 1] - C[i - 1]; gy[i] = C[i + w] - C[i - w]; } return [gx, gy]; };
  const samp = makeSampler('bilinear'), [Gx, Gy] = grad(G), gxv = pts.map(i => Gx[i]), gyv = pts.map(i => Gy[i]);
  const score = (D, s) => { // Kosinus-Ähnlichkeit der Gradienten an den Kantenpunkten
    const [Dx, Dy] = D; let sab = 0, saa = 0, sbb = 0;
    for (let k = 0; k < pts.length; k++) {
      const i = pts[k], y = (i / w) | 0, x = i - y * w, X = cx + (x - cx) * (1 + s), Y = cy + (y - cy) * (1 + s), ax = samp(Dx, w, h, X, Y), ay = samp(Dy, w, h, X, Y);
      if (!(ax === ax) || !(ay === ay)) continue;
      sab += ax * gxv[k] + ay * gyv[k]; saa += ax * ax + ay * ay; sbb += gxv[k] * gxv[k] + gyv[k] * gyv[k];
    }
    return saa > 0 && sbb > 0 ? sab / Math.sqrt(saa * sbb) : 0;
  };
  const best = C => {
    const D = grad(C), step = 1.25e-4, sc = []; let bi = 0;
    for (let k = -24; k <= 24; k++) { sc.push(score(D, k * step)); if (sc[sc.length - 1] > sc[bi]) bi = sc.length - 1; }
    if (bi === 0 || bi === sc.length - 1) return 0; // kein klares Maximum im Suchbereich
    let s = (bi - 24) * step;
    if (bi > 0 && bi < sc.length - 1) { const a = sc[bi - 1], b = sc[bi], c = sc[bi + 1], den = a - 2 * b + c; if (den < 0) s += clamp(0.5 * (a - c) / den, -0.5, 0.5) * step; }
    return Math.abs(s) < 2e-5 ? 0 : s;
  };
  const sr = best(R), sb = best(B), cub = makeSampler('bicubic');
  for (const [C, s] of [[R, sr], [B, sb]]) {
    if (!s) continue;
    const src = C.slice();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = cub(src, w, h, cx + (x - cx) * (1 + s), cy + (y - cy) * (1 + s)); C[y * w + x] = v === v ? v : src[y * w + x]; }
  }
  return { r: sr, b: sb };
}

// ---------- Details: Rauschreduzierung ----------
async function rawLumaNR(E, w, h, p, K, job) {
  const n = w * h, l = new Float32Array(n);
  for (let i = 0; i < n; i++) l[i] = LUMW[0] * E[0][i] + LUMW[1] * E[1][i] + LUMW[2] * E[2][i];
  const sig = Math.max(1e-5, noiseSigma(l, w, h)), amt = p.nrLum / 100, keep = 0.6 * p.nrLumDetail / 100, con = p.nrLumContrast / 100, acc = new Float32Array(n);
  const nl = K > 1.5 ? 4 : 5;
  const res = await atrousStream(l, w, h, nl, (j, layer) => {
    const T = amt * 3.2 * sig * B3_NOISE[j] * (j >= 2 ? 1 - 0.7 * con : 1) * (j === 0 ? 1.15 : 1);
    for (let i = 0; i < n; i++) { const c = layer[i], s = c > T ? T : c < -T ? -T : c; acc[i] += c - s * (1 - keep); }
  }, job);
  for (let i = 0; i < n; i++) { const d = acc[i] + res[i] - l[i]; E[0][i] += d; E[1][i] += d; E[2][i] += d; }
}
function rawColorNR(E, w, h, p, K) {
  const n = w * h, sg = (0.6 + 3.4 * p.nrColor / 100) * (0.6 + 0.8 * p.nrColorSmooth / 100) / K, keep = p.nrColorDetail / 100;
  if (sg < 0.3) return;
  const l = new Float32Array(n);
  for (let i = 0; i < n; i++) l[i] = LUMW[0] * E[0][i] + LUMW[1] * E[1][i] + LUMW[2] * E[2][i];
  const D = [0, 1, 2].map(c => { const d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = E[c][i] - l[i]; return d; });
  const S = D.map(d => gaussBlur(d, w, h, sg)), sc = Math.max(1e-5, 1.4826 * noiseSigma(D[0], w, h));
  for (let i = 0; i < n; i++) {
    const e = Math.abs(D[0][i] - S[0][i]) + Math.abs(D[1][i] - S[1][i]) + Math.abs(D[2][i] - S[2][i]), wk = keep * rawSmooth(2 * sc, 8 * sc, e);
    for (let c = 0; c < 3; c++) E[c][i] = l[i] + S[c][i] + wk * (D[c][i] - S[c][i]);
  }
}

// ---------- Dunst entfernen (Dunkelkanal-Verfahren) ----------
function rawDehaze(E, w, h, amt, diag) {
  const n = w * h, dark = new Float32Array(n), gray = new Float32Array(n);
  for (let i = 0; i < n; i++) { const r = E[0][i], g = E[1][i], b = E[2][i]; dark[i] = Math.min(r, g, b); gray[i] = LUMW[0] * r + LUMW[1] * g + LUMW[2] * b; }
  const rp = Math.max(1, Math.round(diag * 0.006)), dm = morphFilter(dark, w, h, false, 'square', rp);
  // Luftlicht: Mittel der Pixel mit dem hellsten Dunkelkanal (oberste 0,1 %)
  const thr = percentileOf(sampleOf(dm, 2e5).slice(), 0.999), A = [0, 0, 0]; let cnt = 0;
  for (let i = 0; i < n; i++) if (dm[i] >= thr) { A[0] += E[0][i]; A[1] += E[1][i]; A[2] += E[2][i]; cnt++; }
  for (let c = 0; c < 3; c++) A[c] = clamp(cnt ? A[c] / cnt : 1, 0.05, 2);
  if (amt > 0) {
    const t = new Float32Array(n), om = 0.95 * amt;
    for (let i = 0; i < n; i++) t[i] = 1 - om * Math.min(E[0][i] / A[0], E[1][i] / A[1], E[2][i] / A[2]);
    const tm = morphFilter(t, w, h, true, 'square', rp), tf = rawGuidedWith(gray, tm, w, h, rp * 4, 1e-3);
    for (let i = 0; i < n; i++) { const ti = Math.max(0.1, tf[i]); for (let c = 0; c < 3; c++) E[c][i] = (E[c][i] - A[c]) / ti + A[c]; }
  } else {
    const k = 0.5 * -amt;
    for (let i = 0; i < n; i++) { const kk = k * (0.4 + 0.6 * (1 - clamp01(dm[i] / A[1]))); for (let c = 0; c < 3; c++) E[c][i] += kk * (A[c] - E[c][i]); }
  }
}
function rawGuidedWith(I, P, w, h, r, eps) { // geführt durch I, gefiltert wird P
  const s = Math.max(1, Math.floor(r / 6)), sw = Math.ceil(w / s), sh = Math.ceil(h / s), n = sw * sh, rr = Math.max(1, Math.round(r / s));
  const Is = s > 1 ? rawDown(I, w, h, s) : I, Ps = s > 1 ? rawDown(P, w, h, s) : P, tmp = new Float32Array(n), ii = new Float32Array(n), ip = new Float32Array(n);
  for (let i = 0; i < n; i++) { ii[i] = Is[i] * Is[i]; ip[i] = Is[i] * Ps[i]; }
  const mI = rawBox(Is, sw, sh, rr, tmp), mP = rawBox(Ps, sw, sh, rr, tmp), mII = rawBox(ii, sw, sh, rr, tmp), mIP = rawBox(ip, sw, sh, rr, tmp), A = new Float32Array(n), B = new Float32Array(n);
  for (let i = 0; i < n; i++) { const v = Math.max(0, mII[i] - mI[i] * mI[i]), cv = mIP[i] - mI[i] * mP[i], a = cv / (v + eps); A[i] = a; B[i] = mP[i] - a * mI[i]; }
  const mA = rawBox(A, sw, sh, rr, tmp), mB = rawBox(B, sw, sh, rr, tmp), out = new Float32Array(w * h);
  if (s === 1) { for (let i = 0; i < out.length; i++) out[i] = mA[i] * I[i] + mB[i]; return out; }
  rawUpInto(mA, sw, sh, s, w, h, (i, v) => { out[i] = v * I[i]; });
  rawUpInto(mB, sw, sh, s, w, h, (i, v) => { out[i] += v; });
  return out;
}

// ---------- Neutral-Prüfung: bei Standardwerten wird nichts gerechnet ----------
function rawIsNeutral(p) {
  const d = procDefaults('RawDevelop');
  for (const k of Object.keys(d)) {
    if (RAW_UI_KEYS.has(k) || k === 'curves') continue;
    if (k === 'vigStyle' || k === 'vigMid' || k === 'vigRound' || k === 'vigFeather' || k === 'vigHighlights') { if (!p.vigAmount) continue; }
    if (k === 'grainSize' || k === 'grainRough') { if (!p.grain) continue; }
    if (k === 'lensVigMid' && !p.lensVig) continue;
    if ((k === 'sharpRadius' || k === 'sharpDetail' || k === 'sharpMask') && !p.sharpAmount) continue;
    if ((k === 'nrLumDetail' || k === 'nrLumContrast') && !p.nrLum) continue;
    if ((k === 'nrColorDetail' || k === 'nrColorSmooth') && !p.nrColor) continue;
    if (k.startsWith('split') && ![p.pcShadows, p.pcDarks, p.pcLights, p.pcHighlights].some(v => v)) continue;
    if (k.startsWith('cg') && k.endsWith('Hue')) { if (!p[k.replace('Hue', 'Sat')]) continue; }
    if ((k === 'cgBlend' || k === 'cgBalance') && !['Sh', 'Mid', 'Hi'].some(r => p['cg' + r + 'Sat'] || p['cg' + r + 'Lum'])) continue;
    if (JSON.stringify(p[k]) !== JSON.stringify(d[k])) return false;
  }
  const C = p.curves || {};
  return ['K', 'R', 'G', 'B'].every(c => isIdentityCurve(C[c]));
}

// ---------- Hauptablauf ----------
function rawStageLinear(E, w, h, p, mono) {
  const n = w * h, R = E[0], G = E[1], B = E[2];
  // 2) Linear: Objektiv-Vignettierung, Kalibrierung, Weißabgleich, Belichtung, Tiefen-Tönung
  for (let i = 0; i < n; i++) { R[i] = lin(R[i]); G[i] = lin(G[i]); B[i] = lin(B[i]); }
  if (p.lensVig) {
    const cx = w / 2, cy = h / 2, rn = 1 / Math.hypot(cx, cy), ex = 1.5 + 5 * p.lensVigMid / 100, a = p.lensVig / 100 * 1.6;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) * rn, g = Math.pow(2, a * Math.pow(r, ex)), i = y * w + x; R[i] *= g; G[i] *= g; B[i] *= g; }
  }
  const cal = mono ? null : rawCalibMatrix(p), T = p.temp / 100, U = p.tint / 100;
  let gR = Math.pow(2, 0.55 * T + 0.18 * U), gG = Math.pow(2, -0.36 * U), gB = Math.pow(2, -0.55 * T + 0.18 * U);
  const nrm = LUMW[0] * gR + LUMW[1] * gG + LUMW[2] * gB, ex = Math.pow(2, p.exposure); gR *= ex / nrm; gG *= ex / nrm; gB *= ex / nrm;
  if (mono) gR = gG = gB = ex;
  const st = mono ? 0 : p.calShadowTint / 100;
  if (cal || gR !== 1 || gG !== 1 || gB !== 1 || st) {
    const M = cal || [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    for (let i = 0; i < n; i++) {
      const r = R[i], g = G[i], b = B[i];
      let r2 = gR * (M[0][0] * r + M[0][1] * g + M[0][2] * b), g2 = gG * (M[1][0] * r + M[1][1] * g + M[1][2] * b), b2 = gB * (M[2][0] * r + M[2][1] * g + M[2][2] * b);
      if (st) { const l = unlin(LUMW[0] * r2 + LUMW[1] * g2 + LUMW[2] * b2), sw = 1 - rawSmooth(0, 0.5, l); g2 *= Math.pow(2, -0.35 * st * sw); }
      R[i] = Math.max(0, r2); G[i] = Math.max(0, g2); B[i] = Math.max(0, b2);
    }
  }
}
function rawStageDehaze(E, w, h, p, diag) {
  const n = w * h, R = E[0], G = E[1], B = E[2];
  // 3) Dunst entfernen (in kodierten Werten)
  {
    for (let i = 0; i < n; i++) { R[i] = unlin(R[i]); G[i] = unlin(G[i]); B[i] = unlin(B[i]); }
    rawDehaze(E, w, h, clamp(p.dehaze / 100, -1, 1), diag);
    for (let i = 0; i < n; i++) { R[i] = lin(Math.max(0, R[i])); G[i] = lin(Math.max(0, G[i])); B[i] = lin(Math.max(0, B[i])); }
  }
}
function rawStageLocal(E, w, h, p, K, diag) {
  const n = w * h, R = E[0], G = E[1], B = E[2];
  // 4) Lokale Tonwerte: Lichter/Tiefen (kantenerhaltend), Klarheit, Struktur – als Helligkeitsfaktor, Farben bleiben erhalten
  if (p.highlights || p.shadows || p.clarity || p.texture) {
    const l0 = new Float32Array(n);
    for (let i = 0; i < n; i++) l0[i] = unlin(LUMW[0] * R[i] + LUMW[1] * G[i] + LUMW[2] * B[i]);
    let l = l0;
    if (p.highlights || p.shadows) {
      const base = rawGuided(l0, w, h, Math.max(2, Math.round(diag * 0.025)), 0.012), sh = p.shadows / 100, hl = p.highlights / 100, l1 = new Float32Array(n);
      const ks = sh > 0 ? 1.6 : 1.2, kh = hl > 0 ? 0.8 : 1.6, E2G = Math.LN2 / RGBWS_GAMMA;
      for (let i = 0; i < n; i++) {
        const b = base[i], ws = 1 - clamp01(b / 0.6), wh = rawSmooth(0.35, 0.95, b), ev = sh * ks * ws * ws + hl * kh * wh;
        l1[i] = l0[i] * Math.exp(ev * E2G);
      }
      l = l1;
    }
    if (p.clarity) {
      const c = p.clarity / 100, Bc = rawGuided(l, w, h, Math.max(2, Math.round(diag * 0.012)), 0.004), l2 = new Float32Array(n);
      for (let i = 0; i < n; i++) { const v = l[i], mw = clamp01(4 * v * (1 - v)), d = v - Bc[i]; l2[i] = v + (c > 0 ? 1.2 * c * mw : 0.9 * c * (0.5 + 0.5 * mw)) * d; }
      l = l2;
    }
    if (p.texture) {
      const t = p.texture / 100, s1 = 0.7 / K, s2 = 3.5 / K, a1 = gaussBlur(l, w, h, s1), a2 = gaussBlur(l, w, h, s2), l3 = new Float32Array(n), kt = t > 0 ? 1.6 : 0.9;
      for (let i = 0; i < n; i++) l3[i] = l[i] + t * kt * (a1[i] - a2[i]);
      l = l3;
    }
    const GN = 16384, GT = new Float32Array(GN + 2); for (let k = 0; k <= GN; k++) GT[k] = Math.pow(4 * k / GN, RGBWS_GAMMA); GT[GN + 1] = GT[GN];
    for (let i = 0; i < n; i++) {
      const a = l0[i], b = Math.max(0, l[i]);
      if (a > 1e-4) { const q = b / a; let g; if (q < 4) { const x = q * (GN / 4), k = x | 0; g = GT[k] + (x - k) * (GT[k + 1] - GT[k]); } else g = Math.pow(q, RGBWS_GAMMA); R[i] *= g; G[i] *= g; B[i] *= g; }
      else { const v = lin(b); R[i] = G[i] = B[i] = v; }
    }
  }
}
function rawStageTone(E, w, h, p, prof, mono) {
  const n = w * h, R = E[0], G = E[1], B = E[2];
  // 5) Zurück in kodierte Werte, Tonkurve farbtontreu, dann Kanal-Kurven
  for (let i = 0; i < n; i++) { R[i] = unlin(R[i]); G[i] = unlin(G[i]); B[i] = unlin(B[i]); }
  const tf = rawToneFn(p, prof);
  if (tf) { const TL = rawLUT2(tf), o = [0, 0, 0]; for (let i = 0; i < n; i++) { rawRGBTone(TL, R[i], G[i], B[i], o); R[i] = o[0]; G[i] = o[1]; B[i] = o[2]; } }
  if (!mono) for (const [c, A] of [['R', R], ['G', G], ['B', B]]) {
    const pts = p.curves && p.curves[c]; if (!pts || isIdentityCurve(pts)) continue;
    const L = curveLUT(pts, 'pchip'); for (let i = 0; i < n; i++) A[i] = A[i] >= 1 ? lutEval(L, 1) + A[i] - 1 : lutEval(L, A[i]);
  }
}
function rawStageColor(E, w, h, p, prof, K, mono) {
  const n = w * h, R = E[0], G = E[1], B = E[2];
  // 6) Farbe in OKLab: Profil, Dynamik, Sättigung, Farbmischer, Farbsäume, Color-Grading, Monochrom
  const hsl = RAW_BANDS.map(([k]) => [p['hue' + k] || 0, p['sat' + k] || 0, p['lum' + k] || 0]), hslOn = hsl.some(q => q[0] || q[1] || q[2]);
  const cgOn = RAW_CG.some(([r]) => p['cg' + r + 'Sat'] || p['cg' + r + 'Lum']), vib = p.vibrance / 100, sat = (1 + p.saturation / 100) * prof.sat;
  const fringe = !mono && (p.defPurple > 0 || p.defGreen > 0), isMono = p.profile === 'mono';
  if (!mono && (hslOn || cgOn || vib || sat !== 1 || fringe || isMono)) {
    let edge = null;
    if (fringe) { // Umgebung starker Helligkeitskanten (Farbsäume entstehen nur dort)
      const l = new Float32Array(n), gm = new Float32Array(n);
      for (let i = 0; i < n; i++) l[i] = LUMW[0] * R[i] + LUMW[1] * G[i] + LUMW[2] * B[i];
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, gx = l[i + 1] - l[i - 1], gy = l[i + w] - l[i - w]; gm[i] = rawSmooth(0.06, 0.18, Math.sqrt(gx * gx + gy * gy)); }
      const rad = Math.max(1, Math.round(Math.max(p.defPurple, p.defGreen) / 2 / K) + 1);
      edge = gaussBlur(morphFilter(gm, w, h, true, 'square', rad), w, h, Math.max(0.5, rad / 3));
    }
    const cgW = cgOn ? RAW_CG.map(([r]) => { const d = rawHueDir(p['cg' + r + 'Hue'] || 0), s = (p['cg' + r + 'Sat'] || 0) / 100 * 0.07; return { a: d.a * s, b: d.b * s, L: (p['cg' + r + 'Lum'] || 0) / 100 * 0.12 }; }) : null;
    const mid = 0.5 - 0.25 * p.cgBalance / 100, wd = 0.2 + 0.5 * p.cgBlend / 100;
    const o = [0, 0, 0], wt = new Float32Array(8), pur = p.defPurple / 20, grn = p.defGreen / 20;
    const D2R = Math.PI / 180, skA = Math.cos(55 * D2R), skB = Math.sin(55 * D2R), cos30 = Math.cos(30 * D2R);
    for (let i = 0; i < n; i++) {
      rawOklab(lin(R[i]), lin(G[i]), lin(B[i]), o);
      let L = o[0], a = o[1], b = o[2], f = sat;
      const C = Math.sqrt(a * a + b * b);
      if (C > 1e-6) {
        if (vib) { // Hauttöne (um 55° in OKLab) werden weniger angehoben
          const sk = clamp01(((a * skA + b * skB) / C - cos30) / (1 - cos30));
          const q = 1 - Math.min(1, C / 0.22); f *= vib > 0 ? 1 + vib * 1.1 * q * Math.sqrt(q) * (1 - 0.5 * sk) : 1 + vib * (0.45 + 0.55 * q);
        }
        if (hslOn || edge) {
          let ang = (Math.atan2(b, a) / D2R + 360) % 360, dh = 0;
          if (hslOn) {
            rawBandWeights(ang, wt); let ds = 0, dl = 0;
            for (let k = 0; k < 8; k++) if (wt[k]) { dh += wt[k] * hsl[k][0]; ds += wt[k] * hsl[k][1]; dl += wt[k] * hsl[k][2]; }
            f *= Math.max(0, 1 + ds / 100); if (dl) L *= Math.exp(dl * 0.4 * Math.LN2 / 100 * Math.min(1, C / 0.06));
          }
          if (edge && edge[i] > 0) {
            const dp = Math.min(Math.abs(ang - 315), 360 - Math.abs(ang - 315)), dg = Math.abs(ang - 145), kk = edge[i] * (pur * clamp01(1 - dp / 40) + grn * clamp01(1 - dg / 30));
            if (kk > 0) f *= Math.max(0, 1 - kk);
          }
          if (dh) { const th = dh * 0.3 * D2R, cs = Math.cos(th), sn = Math.sin(th), a2 = a * cs - b * sn; b = a * sn + b * cs; a = a2; }
        }
        a *= f; b *= f;
      }
      if (cgW) {
        const hs = rawSmooth(mid - wd, mid + wd, L), ws = (1 - hs) * (1 - hs), wh = hs * hs, wm = Math.min(1, 1.6 * (1 - ws - wh)), q0 = cgW[0], q1 = cgW[1], q2 = cgW[2], q3 = cgW[3];
        a += ws * q0.a + wm * q1.a + wh * q2.a + q3.a; b += ws * q0.b + wm * q1.b + wh * q2.b + q3.b; L += 1.2 * (ws * q0.L + wm * q1.L + wh * q2.L) + q3.L;
      }
      if (isMono) { a = 0; b = 0; }
      rawOklabInv(L, a, b, o);
      R[i] = unlin(Math.max(0, o[0])); G[i] = unlin(Math.max(0, o[1])); B[i] = unlin(Math.max(0, o[2]));
    }
  }
}
function rawStageSharpen(E, w, h, p, K) {
  const n = w * h, R = E[0], G = E[1], B = E[2];
  // 7) Schärfen (Helligkeit, Halo-Dämpfung über „Details“, Kantenmaske über „Maskieren“)
  if (p.sharpAmount > 0 && p.sharpRadius / K > 0.3) {
    const l = new Float32Array(n);
    for (let i = 0; i < n; i++) l[i] = LUMW[0] * R[i] + LUMW[1] * G[i] + LUMW[2] * B[i];
    const bl = gaussBlur(l, w, h, p.sharpRadius / K), h0 = 0.012 + 0.25 * Math.pow(p.sharpDetail / 100, 2), amt = p.sharpAmount / 100 * 1.5;
    let mask = null;
    if (p.sharpMask > 0) {
      const sm = gaussBlur(l, w, h, 1 / K + 0.5), thr = Math.pow(p.sharpMask / 100, 1.5) * 0.06; mask = new Float32Array(n);
      for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, gx = sm[i + 1] - sm[i - 1], gy = sm[i + w] - sm[i - w]; mask[i] = rawSmooth(0.5 * thr, 1.5 * thr, Math.sqrt(gx * gx + gy * gy)); }
    }
    for (let i = 0; i < n; i++) { const hp = l[i] - bl[i], q = hp / h0, d = amt * hp / (1 + q * q) * (mask ? mask[i] : 1); R[i] += d; G[i] += d; B[i] += d; }
  }
}
function rawStageEffects(E, w, h, p, K) {
  const n = w * h, R = E[0], G = E[1], B = E[2];
  // 8) Effekte: Vignettierung nach dem Freistellen, Körnung
  if (p.vigAmount) {
    const am = p.vigAmount / 100, rnd = p.vigRound / 100, pe = rnd < 0 ? 2 + 6 * -rnd : 2, sx0 = w / 2, sy0 = h / 2, mn = Math.min(w, h) / 2;
    const sx = rnd > 0 ? sx0 + (mn - sx0) * rnd : sx0, sy = rnd > 0 ? sy0 + (mn - sy0) * rnd : sy0, r0 = 0.2 + 0.9 * p.vigMid / 100, fw = 0.05 + p.vigFeather / 100, hp = p.vigHighlights / 100;
    const VT = new Float64Array(1025); for (let k = 0; k <= 1024; k++) VT[k] = Math.pow(2, am * 2.2 * k / 1024);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const u = Math.abs((x + 0.5 - sx0) / sx), v = Math.abs((y + 0.5 - sy0) / sy), d = pe === 2 ? Math.sqrt(u * u + v * v) : Math.pow(Math.pow(u, pe) + Math.pow(v, pe), 1 / pe);
      const vg = rawSmooth(r0, r0 + fw, d); if (!vg) continue;
      const i = y * w + x;
      if (p.vigStyle === 'paint') { const t = am < 0 ? 0 : 1, k = Math.abs(am) * vg; R[i] += k * (t - R[i]); G[i] += k * (t - G[i]); B[i] += k * (t - B[i]); continue; }
      let g = VT[Math.round(vg * 1024)];
      if (p.vigStyle === 'hl') { if (am < 0 && hp) { const l = LUMW[0] * R[i] + LUMW[1] * G[i] + LUMW[2] * B[i]; g += (1 - g) * hp * rawSmooth(0.55, 1, l); } g = unlin(g); }
      else g = 1 + (g - 1) * 0.6;
      R[i] *= g; G[i] *= g; B[i] *= g;
    }
  }
  if (p.grain > 0) {
    const rng = mulberry32(0x5eed + w * 31 + h), ga = makeGauss(rng), z = new Float32Array(n), z2 = new Float32Array(n);
    for (let i = 0; i < n; i++) { z[i] = ga(); z2[i] = ga(); }
    const sg = (0.45 + 2.2 * p.grainSize / 100) / K, rough = p.grainRough / 100, g1 = gaussBlur(z, w, h, sg), g2 = gaussBlur(z2, w, h, sg * 0.45);
    const sd = a => { const s = sampleOf(a, 5e4); let q = 0; for (let i = 0; i < s.length; i++) q += s[i] * s[i]; return Math.sqrt(q / s.length) || 1; }, n1 = 1 / sd(g1), n2 = 1 / sd(g2);
    const amp = p.grain / 100 * 0.09;
    for (let i = 0; i < n; i++) {
      const l = clamp01(LUMW[0] * R[i] + LUMW[1] * G[i] + LUMW[2] * B[i]), gv = ((1 - rough) * g1[i] * n1 + rough * g2[i] * n2) * amp * (0.35 + 0.65 * Math.sqrt(4 * l * (1 - l)));
      R[i] += gv; G[i] += gv; B[i] += gv;
    }
  }
}
async function rawDevelopRun(img, p, ctx) {
  const job = (ctx && ctx.job) || NOJOB, K = Math.max(1, (ctx && ctx.proxyK) || 1), w = img.w, h = img.h, n = w * h, mono = img.nc < 3;
  if (rawIsNeutral(p)) return img.clone();
  const diag = Math.hypot(w, h), prof = RAW_PROFILES[p.profile] || RAW_PROFILES.color, notes = [];
  // E: kodierte (gestreckte) Werte je Kanal; bei Graubildern drei gleiche Kanäle
  const E = mono ? [img.ch[0].slice(), img.ch[0].slice(), img.ch[0].slice()] : [img.ch[0].slice(), img.ch[1].slice(), img.ch[2].slice()];
  await job.step(0.02, 'Raw-Entwicklung');
  // 1) Optik: Querfehler und Rauschreduzierung auf den Eingangsdaten
  if (p.caRemove && !mono) { const ca = rawLateralCA(E, w, h); notes.push(`Querfehler R ${(ca.r * 1e4).toFixed(1)}‱, B ${(ca.b * 1e4).toFixed(1)}‱`); }
  if (p.nrLum > 0) await rawLumaNR(E, w, h, p, K, job.sub(0.03, 0.25));
  if (p.nrColor > 0 && !mono) rawColorNR(E, w, h, p, K);
  await job.step(0.28);
  rawStageLinear(E, w, h, p, mono); await job.step(0.34);
  if (p.dehaze) { rawStageDehaze(E, w, h, p, diag); await job.step(0.42); }
  rawStageLocal(E, w, h, p, K, diag); await job.step(0.6);
  rawStageTone(E, w, h, p, prof, mono); await job.step(0.68);
  rawStageColor(E, w, h, p, prof, K, mono); await job.step(0.8);
  rawStageSharpen(E, w, h, p, K);
  rawStageEffects(E, w, h, p, K); await job.step(0.97);
  const out = img.blank(), [R, G, B] = E;
  if (mono) { const o = out.ch[0]; for (let i = 0; i < n; i++) o[i] = clamp01(LUMW[0] * R[i] + LUMW[1] * G[i] + LUMW[2] * B[i]); }
  else { for (let i = 0; i < n; i++) { out.ch[0][i] = clamp01(R[i]); out.ch[1][i] = clamp01(G[i]); out.ch[2][i] = clamp01(B[i]); } for (let c = 3; c < img.nc; c++) out.ch[c] = img.ch[c].slice(); }
  if (ctx && ctx.log && notes.length) ctx.log('RawDevelop: ' + notes.join(', '));
  return out;
}

// ---------- Automatisch: Schwarz/Weiß auf die Histogrammenden, Lichter/Tiefen nach Bedarf ----------
function rawAutoTone(img) {
  const L = luminanceOf(img), s = sampleOf(L, 3e5).slice(), lo = percentileOf(s, 0.002), hi = percentileOf(s, 0.9995), md = percentileOf(s, 0.5), clip = s.filter(v => v > 0.97).length / s.length;
  const base = procDefaults('RawDevelop');
  const solve = (key, x, target) => { // Regler so wählen, dass x auf target abgebildet wird (Bisektion, Kurve ist monoton im Regler)
    let a = -100, b = 100;
    for (let it = 0; it < 30; it++) { const m = (a + b) / 2, f = rawToneFn(Object.assign({}, base, { [key]: m }), RAW_PROFILES.color), y = f ? f(x) : x; if (y < target) a = m; else b = m; }
    return Math.round((a + b) / 2);
  };
  const r = { blacks: lo > 0.03 ? solve('blacks', lo, 0.015) : 0, whites: hi < 0.92 ? solve('whites', hi, 0.97) : 0, highlights: clip > 0.002 ? -Math.round(clamp(clip * 4000, 10, 60)) : 0, shadows: md < 0.12 ? 10 : 0 };
  r.blacks = clamp(r.blacks, -60, 40); r.whites = clamp(r.whites, -40, 60);
  return r;
}

const _rawG = (g, arr) => arr.map(q => Object.assign(q, { g }));
defProc({
  id: 'RawDevelop', cat: 'intensity', short: 'Raw-Entwicklung', realtime: true, stretch: true, widget: 'rawdev',
  desc: 'Bildentwicklung mit den Reglern eines Raw-Konverters (angelehnt an den Camera-Raw-Filter, kein Adobe-Produkt): Weißabgleich, Belichtung, Kontrast, Lichter, Tiefen, Weiß, Schwarz, Struktur, Klarheit, Dunst entfernen, Dynamik und Sättigung; dazu Gradationskurve, Details, Farbmischer, Color-Grading, Optik, Effekte und Kalibrierung. Für gestreckte Bilder.',
  curveChannels: [['K', 'RGB'], ['R', 'R'], ['G', 'G'], ['B', 'B']],
  params: [
    pHid('curves', { K: [[0, 0], [1, 1]], R: [[0, 0], [1, 1]], G: [[0, 0], [1, 1]], B: [[0, 0], [1, 1]] }),
    ..._rawG('Grundeinstellungen', [
      pSel('profile', 'Profil', 'color', [['color', 'Farbe'], ['vivid', 'Lebendig'], ['neutral', 'Neutral'], ['mono', 'Monochrom']]),
      pNum('temp', 'Temperatur', 0, -100, 100, 1), pNum('tint', 'Tönung', 0, -100, 100, 1),
      pNum('exposure', 'Belichtung', 0, -5, 5, 0.05), pNum('contrast', 'Kontrast', 0, -100, 100, 1),
      pNum('highlights', 'Lichter', 0, -100, 100, 1), pNum('shadows', 'Tiefen', 0, -100, 100, 1),
      pNum('whites', 'Weiß', 0, -100, 100, 1), pNum('blacks', 'Schwarz', 0, -100, 100, 1),
      pNum('texture', 'Struktur', 0, -100, 100, 1), pNum('clarity', 'Klarheit', 0, -100, 100, 1), pNum('dehaze', 'Dunst entfernen', 0, -100, 100, 1),
      pNum('vibrance', 'Dynamik', 0, -100, 100, 1), pNum('saturation', 'Sättigung', 0, -100, 100, 1)]),
    ..._rawG('Gradationskurve', [
      pNum('pcHighlights', 'Lichter', 0, -100, 100, 1), pNum('pcLights', 'Helle Töne', 0, -100, 100, 1),
      pNum('pcDarks', 'Dunkle Töne', 0, -100, 100, 1), pNum('pcShadows', 'Tiefen', 0, -100, 100, 1),
      pNum('split1', 'Grenze Tiefen', 25, 5, 45, 1), pNum('split2', 'Grenze Mitte', 50, 30, 70, 1), pNum('split3', 'Grenze Lichter', 75, 55, 95, 1)]),
    ..._rawG('Details', [
      pNum('sharpAmount', 'Schärfen', 0, 0, 150, 1), pNum('sharpRadius', 'Radius', 1, 0.5, 3, 0.1, { when: p => p.sharpAmount > 0 }),
      pNum('sharpDetail', 'Details', 25, 0, 100, 1, { when: p => p.sharpAmount > 0 }), pNum('sharpMask', 'Maskieren', 0, 0, 100, 1, { when: p => p.sharpAmount > 0 }),
      pNum('nrLum', 'Rauschreduzierung (Luminanz)', 0, 0, 100, 1), pNum('nrLumDetail', 'Luminanzdetails', 50, 0, 100, 1, { when: p => p.nrLum > 0 }),
      pNum('nrLumContrast', 'Luminanzkontrast', 0, 0, 100, 1, { when: p => p.nrLum > 0 }),
      pNum('nrColor', 'Farbrauschreduzierung', 0, 0, 100, 1), pNum('nrColorDetail', 'Farbdetails', 50, 0, 100, 1, { when: p => p.nrColor > 0 }),
      pNum('nrColorSmooth', 'Farbglättung', 50, 0, 100, 1, { when: p => p.nrColor > 0 })]),
    ..._rawG('Farbmischer', [
      pSel('hslMode', 'Anpassen', 'hue', [['hue', 'Farbton'], ['sat', 'Sättigung'], ['lum', 'Luminanz']]),
      ...RAW_BANDS.map(([k, l]) => pNum('hue' + k, l, 0, -100, 100, 1, { when: p => p.hslMode === 'hue' })),
      ...RAW_BANDS.map(([k, l]) => pNum('sat' + k, l, 0, -100, 100, 1, { when: p => p.hslMode === 'sat' })),
      ...RAW_BANDS.map(([k, l]) => pNum('lum' + k, l, 0, -100, 100, 1, { when: p => p.hslMode === 'lum' }))]),
    ..._rawG('Color-Grading', [
      pSel('cgRegion', 'Bereich', 'shadows', [['shadows', 'Tiefen'], ['mid', 'Mitteltöne'], ['high', 'Lichter'], ['global', 'Global']]),
      ...RAW_CG.flatMap(([r, reg]) => [pNum('cg' + r + 'Hue', 'Farbton', 0, 0, 360, 1, { when: p => p.cgRegion === reg }), pNum('cg' + r + 'Sat', 'Sättigung', 0, 0, 100, 1, { when: p => p.cgRegion === reg }),
        pNum('cg' + r + 'Lum', 'Luminanz', 0, -100, 100, 1, { when: p => p.cgRegion === reg })]),
      pNum('cgBlend', 'Überblendung', 50, 0, 100, 1), pNum('cgBalance', 'Abgleich', 0, -100, 100, 1)]),
    ..._rawG('Optik', [
      pBool('caRemove', 'Chromatische Aberration entfernen', false),
      pNum('defPurple', 'Lila Farbsäume entfernen', 0, 0, 20, 1), pNum('defGreen', 'Grüne Farbsäume entfernen', 0, 0, 20, 1),
      pNum('lensVig', 'Objektiv-Vignettierung', 0, -100, 100, 1), pNum('lensVigMid', 'Mittelpunkt', 50, 0, 100, 1, { when: p => p.lensVig !== 0 })]),
    ..._rawG('Effekte', [
      pNum('grain', 'Körnung', 0, 0, 100, 1), pNum('grainSize', 'Körnungsgröße', 25, 0, 100, 1, { when: p => p.grain > 0 }), pNum('grainRough', 'Unregelmäßigkeit', 50, 0, 100, 1, { when: p => p.grain > 0 }),
      pNum('vigAmount', 'Vignettierung', 0, -100, 100, 1),
      pSel('vigStyle', 'Stil', 'hl', [['hl', 'Lichterpriorität'], ['color', 'Farbpriorität'], ['paint', 'Farbüberlagerung']], { when: p => p.vigAmount !== 0 }),
      pNum('vigMid', 'Mittelpunkt', 50, 0, 100, 1, { when: p => p.vigAmount !== 0 }), pNum('vigRound', 'Rundheit', 0, -100, 100, 1, { when: p => p.vigAmount !== 0 }),
      pNum('vigFeather', 'Weiche Kante', 50, 0, 100, 1, { when: p => p.vigAmount !== 0 }), pNum('vigHighlights', 'Lichter', 0, 0, 100, 1, { when: p => p.vigAmount < 0 && p.vigStyle === 'hl' })]),
    ..._rawG('Kalibrierung', [
      pNum('calShadowTint', 'Tiefen-Tönung', 0, -100, 100, 1),
      pNum('calRedHue', 'Rot: Farbton', 0, -100, 100, 1), pNum('calRedSat', 'Rot: Sättigung', 0, -100, 100, 1),
      pNum('calGreenHue', 'Grün: Farbton', 0, -100, 100, 1), pNum('calGreenSat', 'Grün: Sättigung', 0, -100, 100, 1),
      pNum('calBlueHue', 'Blau: Farbton', 0, -100, 100, 1), pNum('calBlueSat', 'Blau: Sättigung', 0, -100, 100, 1)])
  ],
  // Grundkurve (ohne Punktkurve) für die Anzeige im Kurvenfenster
  curveBase(p) { const f = rawToneFn(Object.assign({}, p, { curves: null }), RAW_PROFILES[p.profile] || RAW_PROFILES.color); return f || (x => x); },
  summary(p) {
    const d = procDefaults('RawDevelop'), names = { exposure: 'Belichtung', contrast: 'Kontrast', highlights: 'Lichter', shadows: 'Tiefen', whites: 'Weiß', blacks: 'Schwarz', clarity: 'Klarheit', dehaze: 'Dunst entfernen', vibrance: 'Dynamik', saturation: 'Sättigung', temp: 'Temperatur', tint: 'Tönung', texture: 'Struktur' };
    const tr = x => (typeof t === 'function' ? t(x) : x), ch = Object.keys(names).filter(k => p[k] !== d[k]).map(k => tr(names[k]) + ' ' + (p[k] > 0 ? '+' : '') + p[k]);
    return ch.length ? ch.slice(0, 6).join(' · ') + (ch.length > 6 ? ' …' : '') : tr('Grundeinstellungen unverändert');
  },
  run: (img, p, ctx) => rawDevelopRun(img, p, ctx)
});
