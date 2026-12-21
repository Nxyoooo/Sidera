'use strict';
// =====================================================================
//  Sidera – Astro-Bildbearbeitung im Browser
//  Engine-Kern: Bildmodell, Jobs, Statistik, Farbräume, Filter,
//  Wavelets, Morphologie, Interpolation
// =====================================================================

const APP_NAME = 'Sidera';
const APP_VERSION = '1.5.1';

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const clamp01 = v => (v > 0 ? (v < 1 ? v : 1) : 0); // NaN -> 0
const deepClone = o => (o === undefined ? undefined : JSON.parse(JSON.stringify(o)));
const fmt = (v, d = 4) => (v === undefined || v === null || !isFinite(v) ? '–' : Number(v).toFixed(d));

// ---------- Zufall (deterministisch) ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function makeGauss(rng) {
  let spare = null;
  return function () {
    if (spare !== null) { const s = spare; spare = null; return s; }
    let u, v, s;
    do { u = rng() * 2 - 1; v = rng() * 2 - 1; s = u * u + v * v; } while (s >= 1 || s === 0);
    const m = Math.sqrt(-2 * Math.log(s) / s);
    spare = v * m; return u * m;
  };
}

// ---------- Kooperatives Multitasking ----------
const _yieldQ = [];
let _yieldMC = null;
if (typeof setImmediate !== 'function' && typeof MessageChannel !== 'undefined') {
  try {
    _yieldMC = new MessageChannel();
    _yieldMC.port1.onmessage = () => { const q = _yieldQ.splice(0); for (const f of q) f(); };
  } catch (e) { _yieldMC = null; }
}
function yieldNow() {
  return new Promise(res => {
    if (typeof setImmediate === 'function') setImmediate(res);
    else if (_yieldMC) { _yieldQ.push(res); _yieldMC.port2.postMessage(0); }
    else setTimeout(res, 0);
  });
}
class Cancelled extends Error {
  constructor() { super('Vorgang abgebrochen'); this.cancelled = true; }
}
class Job {
  constructor(onProgress) {
    this.onProgress = onProgress || null; this.cancelled = false;
    this._t = 0; this.a = 0; this.b = 1; this.root = this; this.msg = '';
  }
  sub(f0, f1) {
    const j = Object.create(Job.prototype);
    j.root = this.root; j.a = this.a + (this.b - this.a) * f0; j.b = this.a + (this.b - this.a) * f1;
    return j;
  }
  cancel() { this.root.cancelled = true; }
  get isCancelled() { return this.root.cancelled; }
  async step(f, msg) {
    const r = this.root;
    if (msg) r.msg = msg;
    const t = now();
    if (t - r._t > 35) {
      r._t = t;
      if (r.onProgress) r.onProgress(this.a + (this.b - this.a) * clamp01(f), r.msg);
      await yieldNow();
    }
    if (r.cancelled) throw new Cancelled();
  }
}
const NOJOB = new Job(null);

// ---------- Restzeit-Schätzung ----------
// Kombiniert den Fortschritt (Gesamtrate und jüngste Rate) mit einem Erfahrungswert aus früheren Läufen
// desselben Prozesses (Sekunden pro Megapixel). Die Anzeige zählt flüssig herunter und wird geglättet.
class EtaEstimator {
  constructor(prior = null, t0 = now()) { this.t0 = t0; this.prior = prior > 0 ? prior : null; this.f = 0; this.samples = [[t0, 0]]; this.disp = null; this.tDisp = t0; }
  update(f, t = now()) {
    f = clamp01(f); if (f < this.f) return; this.f = f;
    const last = this.samples[this.samples.length - 1]; if (f > last[1]) this.samples.push([t, f]);
    while (this.samples.length > 2 && t - this.samples[1][0] > 60000) this.samples.shift();
  }
  raw(t = now()) {
    const el = (t - this.t0) / 1000, f = this.f;
    if (f >= 0.999) return 0;
    const last = this.samples[this.samples.length - 1], tl = last[0], elL = (tl - this.t0) / 1000;
    let rp = null;
    if (el >= 0.8 && f >= 0.015 && elL > 0.2) {
      const rAll = f / elL, gap = Math.max(0.5, elL / Math.max(1, this.samples.length - 1)), since = Math.max(0, (t - tl) / 1000);
      const win = Math.max(1.5, 0.15 * elL) * 1000;
      let old = this.samples[0]; for (const sm of this.samples) { if (tl - sm[0] >= win) old = sm; else break; }
      const df = f - old[1], dt = (tl - old[0]) / 1000, rRec = df > 0 && dt > 0.3 ? df / dt : null;
      const r = rRec || rAll;
      // zwischen zwei Meldungen virtuell weiterrechnen; bleibt eine Meldung deutlich aus, sinkt die Rate
      const fv = Math.min(0.999, f + r * Math.min(since, 1.5 * gap)), stall = since > 1.5 * gap;
      const tRec = (1 - fv) / (stall ? Math.max(1e-9, Math.min(r, fv / el)) : r), tAll = (1 - fv) / Math.max(1e-9, stall ? fv / el : rAll);
      rp = rRec ? 0.85 * tRec + 0.15 * tAll : tAll;
    }
    const rPrior = this.prior ? Math.max(0, this.prior - el) : null;
    if (rp === null) return rPrior;
    if (rPrior === null) return rp;
    const w = clamp01(f / 0.2); return w * rp + (1 - w) * rPrior;
  }
  remaining(t = now()) {
    const r = this.raw(t); if (r === null) return null;
    if (this.disp === null) { this.disp = r; this.tDisp = t; return r; }
    const cd = Math.max(0, this.disp - (t - this.tDisp) / 1000), dev = Math.abs(r - cd) / Math.max(1, r);
    this.disp = cd + (dev > 0.25 ? 0.5 : 0.3) * (r - cd); this.tDisp = t;
    return this.disp;
  }
}

// ---------- Bildmodell ----------
// Kanäle als Float32Array, Werte normiert auf [0,1], Zeilen von oben nach unten.
class Img {
  constructor(w, h, nc = 1, ch = null) {
    this.w = w | 0; this.h = h | 0; this.nc = nc | 0;
    this.ch = ch || Array.from({ length: this.nc }, () => new Float32Array(this.w * this.h));
  }
  get n() { return this.w * this.h; }
  get color() { return this.nc >= 3; }
  get bytes() { return this.w * this.h * this.nc * 4; }
  clone() { return new Img(this.w, this.h, this.nc, this.ch.map(c => c.slice())); }
  blank(nc = this.nc) { return new Img(this.w, this.h, nc); }
  sameSize(o) { return o && o.w === this.w && o.h === this.h; }
  crop(x0, y0, cw, chh) {
    x0 = Math.round(x0); y0 = Math.round(y0); cw = Math.max(1, Math.round(cw)); chh = Math.max(1, Math.round(chh));
    const out = new Img(cw, chh, this.nc);
    const xs = Math.max(0, -x0), xe = Math.min(cw, this.w - x0);
    for (let c = 0; c < this.nc; c++) {
      const s = this.ch[c], d = out.ch[c];
      for (let y = 0; y < chh; y++) {
        const sy = y + y0;
        if (sy < 0 || sy >= this.h || xe <= xs) continue;
        d.set(s.subarray(sy * this.w + x0 + xs, sy * this.w + x0 + xe), y * cw + xs);
      }
    }
    return out;
  }
  pasteInto(dst, x0, y0) { // kopiert dieses Bild in dst (in place)
    for (let c = 0; c < Math.min(this.nc, dst.nc); c++) {
      const s = this.ch[c], d = dst.ch[c];
      for (let y = 0; y < this.h; y++) {
        const dy = y + y0; if (dy < 0 || dy >= dst.h) continue;
        const xs = Math.max(0, -x0), xe = Math.min(this.w, dst.w - x0);
        if (xe > xs) d.set(s.subarray(y * this.w + xs, y * this.w + xe), dy * dst.w + x0 + xs);
      }
    }
    return dst;
  }
  sanitize() { // NaN/Inf -> 0
    for (const c of this.ch) for (let i = 0; i < c.length; i++) { const v = c[i]; if (!(v === v) || v === Infinity || v === -Infinity) c[i] = 0; }
    return this;
  }
  clamp01() { for (const c of this.ch) for (let i = 0; i < c.length; i++) c[i] = clamp01(c[i]); return this; }
}

const LUMW = [0.2126, 0.7152, 0.0722];
function luminanceOf(img) {
  if (img.nc < 3) return img.ch[0].slice();
  const [r, g, b] = img.ch, n = img.n, L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = LUMW[0] * r[i] + LUMW[1] * g[i] + LUMW[2] * b[i];
  return L;
}
function toGray(img) {
  return new Img(img.w, img.h, 1, [luminanceOf(img)]);
}
function toRGB(img) {
  if (img.nc >= 3) return img.clone();
  return new Img(img.w, img.h, 3, [img.ch[0].slice(), img.ch[0].slice(), img.ch[0].slice()]);
}

// Betrag von (x, y) – in Pixelschleifen ~9× schneller als Math.hypot (Werte hier weit weg von Über-/Unterlauf)
function hypot2(x, y) { return Math.sqrt(x * x + y * y); }

// ---------- Statistik ----------
function minMaxOf(a) {
  let mn = Infinity, mx = -Infinity;
  for (let i = 0; i < a.length; i++) { const v = a[i]; if (v < mn) mn = v; if (v > mx) mx = v; }
  return [mn, mx];
}
// k-kleinster Wert (0-basiert), exakt, O(n) via 16-Bit-Histogramm + Feinauswahl
function kthSmallest(a, k, mn, mx) {
  const n = a.length;
  if (!n) return 0;
  if (mn === undefined) { const m = minMaxOf(a); mn = m[0]; mx = m[1]; }
  if (!(mx > mn)) return mn;
  k = clamp(k | 0, 0, n - 1);
  if (n <= 4096) { // kleine Mengen (z. B. Hintergrundkacheln): sortieren ist schneller als ein 64-k-Histogramm, Ergebnis identisch
    const buf = new Float32Array(n); let m = 0;
    for (let i = 0; i < n; i++) { const v = a[i]; if (v >= mn && v <= mx) buf[m++] = v; }
    const s = buf.subarray(0, m); s.sort();
    return k < m ? s[k] : mx;
  }
  const B = 65536, hist = new Uint32Array(B), sc = (B - 1) / (mx - mn);
  for (let i = 0; i < n; i++) { const v = a[i]; if (v >= mn && v <= mx) hist[((v - mn) * sc) | 0]++; }
  let cum = 0, b = 0;
  for (; b < B; b++) { if (cum + hist[b] > k) break; cum += hist[b]; }
  if (b >= B) return mx;
  const cnt = hist[b], buf = new Float32Array(cnt); let j = 0;
  for (let i = 0; i < n; i++) { const v = a[i]; if (v >= mn && v <= mx && (((v - mn) * sc) | 0) === b) buf[j++] = v; }
  return kthOfBin(buf, Math.min(cnt - 1, k - cum));
}
// Feinauswahl in einem Histogramm-Fach: viele gleiche Werte (Masken, Sternbilder, Nullen) nicht sortieren,
// sondern das Fach erneut per Histogramm teilen – das Ergebnis bleibt exakt
function kthOfBin(buf, k) {
  if (buf.length <= 4096) { buf.sort(); return buf[k]; }
  const [lo, hi] = minMaxOf(buf);
  return hi > lo ? kthSmallest(buf, k, lo, hi) : lo;
}
function medianOf(a) { return kthSmallest(a, (a.length - 1) >> 1); }
function percentileOf(a, p) { return kthSmallest(a, Math.round(clamp(p, 0, 1) * (a.length - 1))); }
// Median der absoluten Abweichungen von m (ohne Zusatzspeicher in voller Größe)
function madOf(a, m) {
  const n = a.length; if (!n) return 0;
  let mx = 0;
  for (let i = 0; i < n; i++) { const d = Math.abs(a[i] - m); if (d > mx) mx = d; }
  if (!(mx > 0)) return 0;
  if (n <= 4096) { // kleine Mengen direkt sortieren (wie kthSmallest)
    const buf = new Float32Array(n); let j = 0;
    for (let i = 0; i < n; i++) { const d = Math.abs(a[i] - m); if (d <= mx) buf[j++] = d; }
    const s = buf.subarray(0, j); s.sort(); const k = (n - 1) >> 1;
    return k < j ? s[k] || 0 : 0;
  }
  const k = (n - 1) >> 1, B = 65536, hist = new Uint32Array(B), sc = (B - 1) / mx;
  for (let i = 0; i < n; i++) { const d = Math.abs(a[i] - m); if (d <= mx) hist[(d * sc) | 0]++; }
  let cum = 0, b = 0;
  for (; b < B; b++) { if (cum + hist[b] > k) break; cum += hist[b]; }
  const cnt = hist[b] || 1, buf = new Float32Array(cnt); let j = 0;
  for (let i = 0; i < n && j < cnt; i++) { const d = Math.abs(a[i] - m); if (((d * sc) | 0) === b) buf[j++] = d; }
  return (j ? kthOfBin(buf.subarray(0, j), Math.min(j - 1, k - cum)) : 0) || 0;
}
function meanStdOf(a) {
  let s = 0, n = a.length;
  for (let i = 0; i < n; i++) s += a[i];
  const m = s / n; let v = 0;
  for (let i = 0; i < n; i++) { const d = a[i] - m; v += d * d; }
  return [m, Math.sqrt(v / Math.max(1, n - 1))];
}
function avgDevOf(a, m) { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i] - m); return s / a.length; }
// Unterabtastung für schnelle Schätzungen auf großen Bildern
function sampleOf(a, max = 2e6) {
  if (a.length <= max) return a;
  const step = a.length / max, out = new Float32Array(max);
  for (let i = 0; i < max; i++) out[i] = a[Math.floor(i * step)];
  return out;
}
// Rauschschätzung: erster B3-Wavelet-Layer + iteratives k-Sigma-Clipping
const B3_NOISE = [0.8907, 0.2007, 0.0856, 0.0413, 0.0205, 0.0103, 0.0052, 0.0026, 0.0013, 0.0007];
function noiseSigma(a, w, h) {
  let src = a, ww = w, hh = h;
  if (w * h > 4e6) { // mittlerer Ausschnitt reicht für die Schätzung
    const cw = Math.min(w, 2000), chh = Math.min(h, 2000), x0 = (w - cw) >> 1, y0 = (h - chh) >> 1;
    src = new Float32Array(cw * chh);
    for (let y = 0; y < chh; y++) src.set(a.subarray((y + y0) * w + x0, (y + y0) * w + x0 + cw), y * cw);
    ww = cw; hh = chh;
  }
  const s = b3Smooth(src, ww, hh, 1);
  const n = ww * hh; const d = new Float32Array(n);
  for (let i = 0; i < n; i++) d[i] = src[i] - s[i];
  let sig = meanStdOf(d)[1];
  for (let it = 0; it < 6; it++) {
    const lim = 3 * sig; let sum = 0, sum2 = 0, cnt = 0;
    for (let i = 0; i < n; i++) { const v = d[i]; if (v < lim && v > -lim) { sum += v; sum2 += v * v; cnt++; } }
    if (cnt < 10) break;
    const m = sum / cnt, ns = Math.sqrt(Math.max(0, sum2 / cnt - m * m)) / 0.9866;
    if (Math.abs(ns - sig) < 1e-6 * sig) { sig = ns; break; }
    sig = ns;
  }
  return sig / B3_NOISE[0];
}
function channelStats(a, w, h, withNoise = true) {
  const [mn, mx] = minMaxOf(a);
  const [mean, sd] = meanStdOf(a);
  const med = kthSmallest(a, (a.length - 1) >> 1, mn, mx);
  const mad = madOf(a, med);
  const r = { count: a.length, mean, median: med, stdDev: sd, avgDev: avgDevOf(a, med), mad, madn: mad * 1.4826, min: mn, max: mx };
  if (withNoise && w && h && w >= 8 && h >= 8) { r.noise = noiseSigma(a, w, h); r.snr = r.noise > 0 ? r.madn / r.noise : 0; }
  return r;
}
function imageStats(img, withNoise = true) {
  return img.ch.map(c => channelStats(c, img.w, img.h, withNoise));
}

// ---------- Midtones Transfer Function ----------
function mtf(m, x) {
  if (x <= 0) return 0; if (x >= 1) return 1;
  if (m === 0.5) return x;
  if (m <= 0) return x > 0 ? 1 : 0; if (m >= 1) return 0;
  return ((m - 1) * x) / ((2 * m - 1) * x - m);
}
// Auto-STF (Standardparameter wie gewohnt: Schatten -2.8 MADN, Zielhintergrund 0.25)
function autoSTFParams(img, linked = true, shadowsClip = -2.8, targetBg = 0.25) {
  const per = img.ch.map(c => {
    const s = sampleOf(c, 3e6);
    const med = medianOf(s), madn = madOf(s, med) * 1.4826;
    return { med, madn };
  });
  const calc = (med, madn) => {
    const inverted = med > 0.5;
    if (!inverted) {
      const c0 = clamp(madn > 0 ? med + shadowsClip * madn : 0, 0, 1);
      const x = (med - c0) / Math.max(1e-9, 1 - c0);
      return { c0, c1: 1, m: clamp(mtf(targetBg, x), 1e-6, 0.999999) };
    } else {
      const c1 = clamp(madn > 0 ? med - shadowsClip * madn : 1, 0, 1);
      const x = (c1 - med) / Math.max(1e-9, c1);
      return { c0: 0, c1, m: clamp(1 - mtf(targetBg, x), 1e-6, 0.999999) };
    }
  };
  if (linked || img.nc < 3) {
    const med = per.reduce((s, p) => s + p.med, 0) / per.length;
    const madn = per.reduce((s, p) => s + p.madn, 0) / per.length;
    const r = calc(med, madn);
    return per.map(() => ({ ...r }));
  }
  return per.map(p => calc(p.med, p.madn));
}
function htApply(x, c0, m, c1) {
  const d = c1 - c0;
  const v = d > 0 ? (x - c0) / d : (x >= c1 ? 1 : 0);
  return mtf(m, clamp01(v));
}

// ---------- Farbräume ----------
const RGBWS_GAMMA = 2.2;
const M_RGB2XYZ = [0.4124564, 0.3575761, 0.1804375, 0.2126729, 0.7151522, 0.0721750, 0.0193339, 0.1191920, 0.9503041];
const M_XYZ2RGB = [3.2404542, -1.5371385, -0.4985314, -0.9692660, 1.8760108, 0.0415560, 0.0556434, -0.2040259, 1.0572252];
const WHITE_X = 0.95047, WHITE_Z = 1.08883;
// Potenzen und Kubikwurzel über Tabellen mit linearer Interpolation (65 536 Stützstellen, Fehler < 1e-7): Math.pow/cbrt je
// Pixel waren der größte Teil der Rechenzeit von SCNR, „Helligkeit erhalten“, LRGB usw. Außerhalb von [0, 1] (und bei unlin
// sehr nah an 0, wo die Kurve zu steil ist) wird exakt gerechnet. Tabellen entstehen beim ersten Gebrauch.
const _LUT_N = 65536, _UNLIN_A = 1 / 256, _CBRT_A = 0.008856451679;
let _lutLin = null, _lutUnlin = null, _lutCbrt = null;
const _mkLut = (f, a, b) => { const t = new Float64Array(_LUT_N + 2); for (let i = 0; i <= _LUT_N; i++) t[i] = f(a + (b - a) * i / _LUT_N); t[_LUT_N + 1] = t[_LUT_N]; return t; };
const labF = t => {
  if (!(t > _CBRT_A)) return 7.787037037 * t + 0.137931034;
  if (t >= 1) return Math.cbrt(t);
  const T = _lutCbrt || (_lutCbrt = _mkLut(Math.cbrt, _CBRT_A, 1)), x = (t - _CBRT_A) * (_LUT_N / (1 - _CBRT_A)), i = x | 0;
  return T[i] + (x - i) * (T[i + 1] - T[i]);
};
const labFi = f => { const f3 = f * f * f; return f3 > 0.008856451679 ? f3 : (f - 0.137931034) / 7.787037037; };
const lin = v => {
  if (!(v > 0)) return 0;
  if (v >= 1) return Math.pow(v, RGBWS_GAMMA);
  const T = _lutLin || (_lutLin = _mkLut(x => Math.pow(x, RGBWS_GAMMA), 0, 1)), x = v * _LUT_N, i = x | 0;
  return T[i] + (x - i) * (T[i + 1] - T[i]);
};
const unlin = v => {
  if (!(v > 0)) return 0;
  if (v < _UNLIN_A || v >= 1) return Math.pow(v, 1 / RGBWS_GAMMA);
  const T = _lutUnlin || (_lutUnlin = _mkLut(x => Math.pow(x, 1 / RGBWS_GAMMA), _UNLIN_A, 1)), x = (v - _UNLIN_A) * (_LUT_N / (1 - _UNLIN_A)), i = x | 0;
  return T[i] + (x - i) * (T[i + 1] - T[i]);
};

// L in [0,1], a/b ~ [-1,1] (= a*/100, b*/100)
function rgbToLab(img) {
  const n = img.n, L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
  if (img.nc < 3) {
    const g = img.ch[0];
    for (let i = 0; i < n; i++) L[i] = (116 * labF(lin(g[i])) - 16) / 100;
    return { L, A, B };
  }
  const [r, g, b] = img.ch, M = M_RGB2XYZ;
  for (let i = 0; i < n; i++) {
    const R = lin(r[i]), G = lin(g[i]), Bl = lin(b[i]);
    const X = (M[0] * R + M[1] * G + M[2] * Bl) / WHITE_X;
    const Y = M[3] * R + M[4] * G + M[5] * Bl;
    const Z = (M[6] * R + M[7] * G + M[8] * Bl) / WHITE_Z;
    const fx = labF(X), fy = labF(Y), fz = labF(Z);
    L[i] = (116 * fy - 16) / 100; A[i] = 5 * (fx - fy); B[i] = 2 * (fy - fz);
  }
  return { L, A, B };
}
function labToRgbInto(L, A, B, out) {
  const n = L.length, M = M_XYZ2RGB;
  if (out.nc < 3) {
    const g = out.ch[0];
    for (let i = 0; i < n; i++) g[i] = clamp01(unlin(labFi((L[i] * 100 + 16) / 116)));
    return out;
  }
  const [r, g, b] = out.ch;
  for (let i = 0; i < n; i++) {
    const fy = (L[i] * 100 + 16) / 116, fx = fy + A[i] / 5, fz = fy - B[i] / 2;
    const X = labFi(fx) * WHITE_X, Y = labFi(fy), Z = labFi(fz) * WHITE_Z;
    r[i] = clamp01(unlin(M[0] * X + M[1] * Y + M[2] * Z));
    g[i] = clamp01(unlin(M[3] * X + M[4] * Y + M[5] * Z));
    b[i] = clamp01(unlin(M[6] * X + M[7] * Y + M[8] * Z));
  }
  return out;
}
function lightnessOf(img) {
  if (img.nc < 3) return img.ch[0].slice();
  const [r, g, b] = img.ch, n = img.n, L = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const Y = M_RGB2XYZ[3] * lin(r[i]) + M_RGB2XYZ[4] * lin(g[i]) + M_RGB2XYZ[5] * lin(b[i]);
    L[i] = (116 * labF(Y) - 16) / 100;
  }
  return L;
}
// Ersetzt die CIE-L*-Komponente eines RGB-Bildes (Farbe bleibt erhalten)
function replaceLightness(img, newL) {
  if (img.nc < 3) return new Img(img.w, img.h, 1, [newL]);
  const lab = rgbToLab(img);
  return labToRgbInto(newL, lab.A, lab.B, img.blank());
}
function rgbToHSV(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 0) {
    if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4;
    h /= 6; if (h < 0) h += 1;
  }
  return [h, mx > 0 ? d / mx : 0, mx];
}
function hsvToRGB(h, s, v) {
  h = (h - Math.floor(h)) * 6; const i = Math.floor(h), f = h - i;
  const p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f));
  switch (i % 6) {
    case 0: return [v, t, p]; case 1: return [q, v, p]; case 2: return [p, v, t];
    case 3: return [p, q, v]; case 4: return [t, p, v]; default: return [v, p, q];
  }
}
function rgbToHSI(r, g, b) {
  const I = (r + g + b) / 3, mn = Math.min(r, g, b);
  const S = I > 0 ? 1 - mn / I : 0;
  const num = 0.5 * ((r - g) + (r - b)), den = Math.sqrt((r - g) * (r - g) + (r - b) * (g - b));
  let H = den > 1e-12 ? Math.acos(clamp(num / den, -1, 1)) / (2 * Math.PI) : 0;
  if (b > g) H = 1 - H;
  return [H, S, I];
}
function hsiToRGB(H, S, I) {
  const h = (H - Math.floor(H)) * 2 * Math.PI; let r, g, b;
  const f = (a) => I * (1 + S * Math.cos(a) / Math.cos(Math.PI / 3 - a));
  if (h < 2 * Math.PI / 3) { b = I * (1 - S); r = f(h); g = 3 * I - r - b; }
  else if (h < 4 * Math.PI / 3) { const hh = h - 2 * Math.PI / 3; r = I * (1 - S); g = f(hh); b = 3 * I - r - g; }
  else { const hh = h - 4 * Math.PI / 3; g = I * (1 - S); b = f(hh); r = 3 * I - g - b; }
  return [r, g, b];
}

// ---------- Faltung & Glättung ----------
function mirrorIdx(i, n) {
  if (n <= 1) return 0;
  while (i < 0 || i >= n) { if (i < 0) i = -i; if (i >= n) i = 2 * n - 2 - i; }
  return i;
}
function gaussKernel(sigma) {
  const r = Math.max(1, Math.ceil(sigma * 3.5)), k = new Float32Array(2 * r + 1); let s = 0;
  for (let i = -r; i <= r; i++) { const v = Math.exp(-(i * i) / (2 * sigma * sigma)); k[i + r] = v; s += v; }
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return k;
}
function convolveSep(src, w, h, kx, ky = kx) {
  const K = rsKernel(w * h), kr = K && K.convolveSep(src, w, h, kx, ky); if (kr) return kr;
  // Trennbare Faltung mit Spiegelrand. Symmetrische Kerne (Gauß usw.) nutzen k[r-j] = k[r+j] und sparen die Hälfte der Multiplikationen.
  const rx = kx.length >> 1, ry = ky.length >> 1, nkx = kx.length, nky = ky.length;
  const sym = k => { for (let j = 0; j < k.length >> 1; j++) if (k[j] !== k[k.length - 1 - j]) return false; return (k.length & 1) === 1; };
  const sx = sym(kx), sy = sym(ky);
  const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
  const row = new Float32Array(w + 2 * rx);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = -rx; x < w + rx; x++) row[x + rx] = src[o + (x >= 0 && x < w ? x : mirrorIdx(x, w))];
    if (sx) {
      const c = kx[rx];
      for (let x = 0; x < w; x++) { const m = x + rx; let s = c * row[m]; for (let j = 1; j <= rx; j++) s += kx[rx + j] * (row[m - j] + row[m + j]); tmp[o + x] = s; }
    } else for (let x = 0; x < w; x++) { let s = 0; for (let k = 0; k < nkx; k++) s += kx[k] * row[x + k]; tmp[o + x] = s; }
  }
  const acc = new Float64Array(w);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    if (sy) {
      const c = ky[ry], yc = y * w;
      for (let x = 0; x < w; x++) acc[x] = c * tmp[yc + x];
      for (let j = 1; j <= ry; j++) {
        const ya = mirrorIdx(y - j, h) * w, yb = mirrorIdx(y + j, h) * w, kv = ky[ry + j];
        for (let x = 0; x < w; x++) acc[x] += kv * (tmp[ya + x] + tmp[yb + x]);
      }
    } else {
      acc.fill(0);
      for (let k = 0; k < nky; k++) {
        const yy = mirrorIdx(y + k - ry, h) * w, kv = ky[k];
        for (let x = 0; x < w; x++) acc[x] += kv * tmp[yy + x];
      }
    }
    for (let x = 0; x < w; x++) out[o + x] = acc[x];
  }
  return out;
}
function boxBlur1D(src, dst, w, h, r, horiz) {
  const K = rsKernel(w * h); if (K && K.box1D(src, dst, w, h, r, horiz)) return;
  const len = horiz ? w : h, lines = horiz ? h : w, inv = 1 / (2 * r + 1);
  for (let l = 0; l < lines; l++) {
    const base = horiz ? l * w : l, step = horiz ? 1 : w;
    let acc = 0;
    for (let k = -r; k <= r; k++) acc += src[base + mirrorIdx(k, len) * step];
    for (let i = 0; i < len; i++) {
      dst[base + i * step] = acc * inv;
      const iOut = mirrorIdx(i - r, len), iIn = mirrorIdx(i + r + 1, len);
      acc += src[base + iIn * step] - src[base + iOut * step];
    }
  }
}
function gaussBlur(src, w, h, sigma) {
  if (!(sigma > 0.25)) return src.slice();
  if (sigma <= 14) return convolveSep(src, w, h, gaussKernel(sigma));
  // drei Boxfilter ≈ Gauß
  const n = 3, wIdeal = Math.sqrt((12 * sigma * sigma / n) + 1);
  let wl = Math.floor(wIdeal); if (wl % 2 === 0) wl--;
  const wu = wl + 2, mIdeal = (12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4);
  const m = Math.round(mIdeal);
  const rad = Array.from({ length: n }, (_, i) => ((i < m ? wl : wu) - 1) >> 1);
  const K = rsKernel(w * h), kr = K && K.box3(src, w, h, rad); if (kr) return kr;
  let a = src.slice(), b = new Float32Array(w * h);
  for (const r of rad) {
    boxBlur1D(a, b, w, h, r, true); boxBlur1D(b, a, w, h, r, false);
  }
  return a;
}
function convolve2D(src, w, h, kernel, kw, kh) {
  const K = rsKernel(w * h), kr = K && K.convolve2D(src, w, h, kernel, kw, kh); if (kr) return kr;
  const rx = kw >> 1, ry = kh >> 1, out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let s = 0;
    for (let j = 0; j < kh; j++) {
      const yy = mirrorIdx(y + j - ry, h) * w;
      for (let i = 0; i < kw; i++) s += kernel[j * kw + i] * src[yy + mirrorIdx(x + i - rx, w)];
    }
    out[y * w + x] = s;
  }
  return out;
}

// ---------- À-trous-Wavelets (B3-Spline, Starlet) ----------
function b3Smooth(src, w, h, s, out, tmp) {
  const K = rsKernel(w * h), kr = K && K.b3(src, w, h, s, out); if (kr) return kr;
  out = out || new Float32Array(w * h); tmp = tmp || new Float32Array(w * h);
  const xm1 = new Int32Array(w), xp1 = new Int32Array(w), xm2 = new Int32Array(w), xp2 = new Int32Array(w);
  for (let x = 0; x < w; x++) { xm1[x] = mirrorIdx(x - s, w); xp1[x] = mirrorIdx(x + s, w); xm2[x] = mirrorIdx(x - 2 * s, w); xp2[x] = mirrorIdx(x + 2 * s, w); }
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++)
      tmp[o + x] = 0.375 * src[o + x] + 0.25 * (src[o + xm1[x]] + src[o + xp1[x]]) + 0.0625 * (src[o + xm2[x]] + src[o + xp2[x]]);
  }
  for (let y = 0; y < h; y++) {
    const o = y * w, a1 = mirrorIdx(y - s, h) * w, b1 = mirrorIdx(y + s, h) * w, a2 = mirrorIdx(y - 2 * s, h) * w, b2 = mirrorIdx(y + 2 * s, h) * w;
    for (let x = 0; x < w; x++)
      out[o + x] = 0.375 * tmp[o + x] + 0.25 * (tmp[a1 + x] + tmp[b1 + x]) + 0.0625 * (tmp[a2 + x] + tmp[b2 + x]);
  }
  return out;
}
// Streaming-Zerlegung: cb(j, layer) für j = 0..n-1, gibt Residuum zurück
async function atrousStream(src, w, h, nLayers, cb, job = NOJOB) {
  let c = src, next = new Float32Array(w * h);
  const tmp = new Float32Array(w * h), layer = new Float32Array(w * h);
  let spare = null;
  for (let j = 0; j < nLayers; j++) {
    b3Smooth(c, w, h, 1 << j, next, tmp);
    for (let i = 0; i < layer.length; i++) layer[i] = c[i] - next[i];
    await cb(j, layer);
    await job.step((j + 1) / nLayers);
    if (c === src) { c = next; next = spare || new Float32Array(w * h); }
    else { const t = c; c = next; next = t; }
  }
  return c;
}
function atrousLayers(src, w, h, nLayers) { // alle Layer im Speicher (für kleine Bilder)
  const layers = []; let c = src;
  for (let j = 0; j < nLayers; j++) {
    const nx = b3Smooth(c, w, h, 1 << j), l = new Float32Array(w * h);
    for (let i = 0; i < l.length; i++) l[i] = c[i] - nx[i];
    layers.push(l); c = nx;
  }
  return { layers, residual: c };
}

// ---------- Morphologie ----------
function spanHalfWidths(shape, r) {
  const a = [];
  for (let dy = -r; dy <= r; dy++) {
    if (shape === 'square') a.push(r);
    else if (shape === 'diamond') a.push(r - Math.abs(dy));
    else { const v = (r + 0.5) * (r + 0.5) - dy * dy; a.push(v >= 0 ? Math.floor(Math.sqrt(v)) : -1); }
  }
  return a;
}
function vanHerkRow(src, off, n, a, isMax, out, outOff, pad, g, hh) {
  if (a <= 0) { for (let x = 0; x < n; x++) out[outOff + x] = src[off + x]; return; }
  const k = 2 * a + 1, m = n + 2 * a;
  for (let i = 0; i < m; i++) { let j = i - a; if (j < 0) j = 0; else if (j >= n) j = n - 1; pad[i] = src[off + j]; }
  if (isMax) {
    for (let i = 0; i < m; i++) g[i] = (i % k === 0) ? pad[i] : (g[i - 1] > pad[i] ? g[i - 1] : pad[i]);
    for (let i = m - 1; i >= 0; i--) hh[i] = (i === m - 1 || (i + 1) % k === 0) ? pad[i] : (hh[i + 1] > pad[i] ? hh[i + 1] : pad[i]);
    for (let x = 0; x < n; x++) { const u = hh[x], v = g[x + k - 1]; out[outOff + x] = u > v ? u : v; }
  } else {
    for (let i = 0; i < m; i++) g[i] = (i % k === 0) ? pad[i] : (g[i - 1] < pad[i] ? g[i - 1] : pad[i]);
    for (let i = m - 1; i >= 0; i--) hh[i] = (i === m - 1 || (i + 1) % k === 0) ? pad[i] : (hh[i + 1] < pad[i] ? hh[i + 1] : pad[i]);
    for (let x = 0; x < n; x++) { const u = hh[x], v = g[x + k - 1]; out[outOff + x] = u < v ? u : v; }
  }
}
// Erosion (isMax=false) / Dilatation (isMax=true) mit Strukturelement shape, Radius r
function morphFilter(src, w, h, isMax, shape, r) {
  if (r <= 0) return src.slice();
  const K = rsKernel(w * h), kr = K && K.morph(src, w, h, isMax, shape === 'square' ? null : spanHalfWidths(shape, r), r); if (kr) return kr;
  const L = Math.max(w, h) + 2 * r + 2;
  const pad = new Float32Array(L), g = new Float32Array(L), hh = new Float32Array(L);
  if (shape === 'square') {
    const tmp = new Float32Array(w * h), out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) vanHerkRow(src, y * w, w, r, isMax, tmp, y * w, pad, g, hh);
    const col = new Float32Array(h), colOut = new Float32Array(h);
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) col[y] = tmp[y * w + x];
      vanHerkRow(col, 0, h, r, isMax, colOut, 0, pad, g, hh);
      for (let y = 0; y < h; y++) out[y * w + x] = colOut[y];
    }
    return out;
  }
  const spans = spanHalfWidths(shape, r);
  const distinct = [...new Set(spans.filter(a => a >= 0))];
  const out = new Float32Array(w * h).fill(isMax ? -Infinity : Infinity);
  const fr = new Float32Array(w);
  for (let sy = -r; sy < h + r; sy++) {
    const srcRow = clamp(sy, 0, h - 1) * w;
    for (const a of distinct) {
      vanHerkRow(src, srcRow, w, a, isMax, fr, 0, pad, g, hh);
      for (let dy = -r; dy <= r; dy++) {
        if (spans[dy + r] !== a) continue;
        const y = sy - dy; if (y < 0 || y >= h) continue;
        const o = y * w;
        if (isMax) { for (let x = 0; x < w; x++) if (fr[x] > out[o + x]) out[o + x] = fr[x]; }
        else { for (let x = 0; x < w; x++) if (fr[x] < out[o + x]) out[o + x] = fr[x]; }
      }
    }
  }
  return out;
}
function quickselect(buf, n, k) {
  let lo = 0, hi = n - 1;
  while (hi > lo) {
    const pivot = buf[(lo + hi) >> 1]; let i = lo, j = hi;
    while (i <= j) {
      while (buf[i] < pivot) i++;
      while (buf[j] > pivot) j--;
      if (i <= j) { const t = buf[i]; buf[i] = buf[j]; buf[j] = t; i++; j--; }
    }
    if (k <= j) hi = j; else if (k >= i) lo = i; else break;
  }
  return buf[k];
}
// Rangfilter (q=0 Minimum, 0.5 Median, 1 Maximum) – für kleine Fenster
function rankFilter(src, w, h, shape, r, q) {
  const spans = spanHalfWidths(shape, r), offs = [];
  for (let dy = -r; dy <= r; dy++) { const a = spans[dy + r]; for (let dx = -a; dx <= a; dx++) offs.push([dx, dy]); }
  const N = offs.length, k = Math.round(clamp(q, 0, 1) * (N - 1));
  const K = rsKernel(w * h), kr = K && K.rank(src, w, h, spans, r, k); if (kr) return kr;
  const buf = new Float32Array(N), out = new Float32Array(w * h);
  const odx = Int32Array.from(offs.map(o => o[0])), ody = Int32Array.from(offs.map(o => o[1]));
  for (let y = 0; y < h; y++) {
    const inner = y >= r && y < h - r;
    for (let x = 0; x < w; x++) {
      if (inner && x >= r && x < w - r) {
        const o = y * w + x;
        for (let t = 0; t < N; t++) buf[t] = src[o + ody[t] * w + odx[t]];
      } else {
        for (let t = 0; t < N; t++) buf[t] = src[clamp(y + ody[t], 0, h - 1) * w + clamp(x + odx[t], 0, w - 1)];
      }
      out[y * w + x] = quickselect(buf, N, k);
    }
  }
  return out;
}
function median3x3(src, w, h) { return rankFilter(src, w, h, 'square', 1, 0.5); }

// ---------- Interpolation ----------
function cubicW(t) {
  const a = -0.5; t = Math.abs(t);
  if (t < 1) return ((a + 2) * t - (a + 3)) * t * t + 1;
  if (t < 2) return ((a * t - 5 * a) * t + 8 * a) * t - 4 * a;
  return 0;
}
function lanczos3W(t) {
  t = Math.abs(t); if (t < 1e-8) return 1; if (t >= 3) return 0;
  const pt = Math.PI * t; return 3 * Math.sin(pt) * Math.sin(pt / 3) / (pt * pt);
}
function makeSampler(method) {
  if (method === 'nearest') return (c, w, h, x, y) => {
    const xi = Math.round(x), yi = Math.round(y);
    return (xi < 0 || yi < 0 || xi >= w || yi >= h) ? NaN : c[yi * w + xi];
  };
  if (method === 'bilinear') return (c, w, h, x, y) => {
    if (x < -0.5 || y < -0.5 || x > w - 0.5 || y > h - 0.5) return NaN;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const xa = clamp(x0, 0, w - 1), xb = clamp(x0 + 1, 0, w - 1), ya = clamp(y0, 0, h - 1) * w, yb = clamp(y0 + 1, 0, h - 1) * w;
    return (c[ya + xa] * (1 - fx) + c[ya + xb] * fx) * (1 - fy) + (c[yb + xa] * (1 - fx) + c[yb + xb] * fx) * fy;
  };
  const R = method === 'lanczos3' ? 3 : 2, W = method === 'lanczos3' ? lanczos3W : cubicW;
  const wx = new Float64Array(2 * R), wy = new Float64Array(2 * R);
  return (c, w, h, x, y) => {
    if (x < -0.5 || y < -0.5 || x > w - 0.5 || y > h - 0.5) return NaN;
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    let sx = 0, sy = 0;
    for (let i = 0; i < 2 * R; i++) { wx[i] = W(fx - (i - R + 1)); sx += wx[i]; wy[i] = W(fy - (i - R + 1)); sy += wy[i]; }
    let s = 0, mn = Infinity, mx = -Infinity;
    for (let j = 0; j < 2 * R; j++) {
      const yy = clamp(y0 + j - R + 1, 0, h - 1) * w; let rs = 0;
      for (let i = 0; i < 2 * R; i++) {
        const v = c[yy + clamp(x0 + i - R + 1, 0, w - 1)]; rs += wx[i] * v;
        if (j >= R - 1 && j <= R && i >= R - 1 && i <= R) { if (v < mn) mn = v; if (v > mx) mx = v; }
      }
      s += wy[j] * rs;
    }
    s /= (sx * sy);
    return s < mn ? mn : s > mx ? mx : s; // Clamping gegen Ringing
  };
}
// Affine Abbildung: T = [a,b,c,d,e,f] bildet Zielkoordinate (x,y) auf Quelle (a x + b y + c, d x + e y + f) ab
async function warpAffine(img, T, ow, oh, method = 'bicubic', fill = 0, job = NOJOB) {
  const out = new Img(ow, oh, img.nc), nc = img.nc, w = img.w, h = img.h;
  const [a, b, c, d, e, f] = T;
  const K = rsKernel(ow * oh), W0 = K && K.warp(img.ch, w, h, T, ow, oh, method, fill);
  if (W0) {
    try {
      let y = 0; const B = Math.max(1, Math.ceil(4e5 / ow));
      for (; y < oh; y += B) { if (!W0.rows(y, Math.min(oh, y + B), out.ch)) break; await job.step(y / oh); }
      if (y >= oh) return out;
    } finally { W0.close(); }
  }
  if (method === 'nearest' || method === 'bilinear') {
    const smp = makeSampler(method);
    for (let y = 0; y < oh; y++) {
      for (let x = 0; x < ow; x++) {
        const sx = a * x + b * y + c, sy = d * x + e * y + f, o = y * ow + x;
        for (let k = 0; k < nc; k++) { const v = smp(img.ch[k], w, h, sx, sy); out.ch[k][o] = v === v ? v : fill; }
      }
      if ((y & 31) === 0) await job.step(y / oh);
    }
    return out;
  }
  const R = method === 'lanczos3' ? 3 : 2, W = method === 'lanczos3' ? lanczos3W : cubicW, n2 = 2 * R;
  const wx = new Float64Array(n2), wy = new Float64Array(n2), ix = new Int32Array(n2), iy = new Int32Array(n2);
  for (let y = 0; y < oh; y++) {
    for (let x = 0; x < ow; x++) {
      const sx = a * x + b * y + c, sy = d * x + e * y + f, o = y * ow + x;
      if (sx < -0.5 || sy < -0.5 || sx > w - 0.5 || sy > h - 0.5) { for (let k = 0; k < nc; k++) out.ch[k][o] = fill; continue; }
      const x0 = Math.floor(sx), y0 = Math.floor(sy), fx = sx - x0, fy = sy - y0;
      let swx = 0, swy = 0;
      for (let i = 0; i < n2; i++) {
        wx[i] = W(fx - (i - R + 1)); swx += wx[i]; wy[i] = W(fy - (i - R + 1)); swy += wy[i];
        ix[i] = clamp(x0 + i - R + 1, 0, w - 1); iy[i] = clamp(y0 + i - R + 1, 0, h - 1) * w;
      }
      const norm = 1 / (swx * swy);
      for (let k = 0; k < nc; k++) {
        const ch = img.ch[k]; let s = 0;
        for (let j = 0; j < n2; j++) { let rs = 0; const yy = iy[j]; for (let i = 0; i < n2; i++) rs += wx[i] * ch[yy + ix[i]]; s += wy[j] * rs; }
        s *= norm;
        const p00 = ch[iy[R - 1] + ix[R - 1]], p01 = ch[iy[R - 1] + ix[R]], p10 = ch[iy[R] + ix[R - 1]], p11 = ch[iy[R] + ix[R]];
        const mn = Math.min(p00, p01, p10, p11), mx = Math.max(p00, p01, p10, p11);
        out.ch[k][o] = s < mn ? mn : s > mx ? mx : s;
      }
    }
    if ((y & 15) === 0) await job.step(y / oh);
  }
  return out;
}
// Flächenmittelung (für Verkleinerungen ohne Aliasing)
function resampleAreaCh(src, w, h, nw, nh) {
  const K = rsKernel(w * h), kr = K && K.resampleArea(src, w, h, nw, nh); if (kr) return kr;
  const tmp = new Float32Array(nw * h), out = new Float32Array(nw * nh);
  const sx = w / nw, sy = h / nh;
  const I0 = new Int32Array(nw), I1 = new Int32Array(nw), covs = [];
  for (let x = 0; x < nw; x++) {
    const x0 = x * sx, x1 = x0 + sx; I0[x] = Math.floor(x0); I1[x] = Math.min(w, Math.ceil(x1));
    const cv = []; for (let i = I0[x]; i < I1[x]; i++) cv.push(Math.max(0, Math.min(i + 1, x1) - Math.max(i, x0)) / sx);
    covs.push(Float64Array.from(cv));
  }
  for (let y = 0; y < h; y++) {
    const o = y * w, d = y * nw;
    for (let x = 0; x < nw; x++) { const cv = covs[x], i0 = I0[x]; let s = 0; for (let t = 0; t < cv.length; t++) s += src[o + i0 + t] * cv[t]; tmp[d + x] = s; }
  }
  for (let y = 0; y < nh; y++) {
    const y0 = y * sy, y1 = y0 + sy, j0 = Math.floor(y0), j1 = Math.min(h, Math.ceil(y1));
    for (let j = j0; j < j1; j++) {
      const cov = (Math.min(j + 1, y1) - Math.max(j, y0)) / sy; if (cov <= 0) continue;
      const o = j * nw, d = y * nw;
      for (let x = 0; x < nw; x++) out[d + x] += tmp[o + x] * cov;
    }
  }
  return out;
}
function blockAverage(img, k) { // ganzzahlige Verkleinerung (Anzeige/Proxy)
  if (k <= 1) return img;
  const nw = Math.max(1, Math.floor(img.w / k)), nh = Math.max(1, Math.floor(img.h / k)), inv = 1 / (k * k);
  const out = new Img(nw, nh, img.nc);
  for (let c = 0; c < img.nc; c++) {
    const s = img.ch[c], d = out.ch[c], row = new Float64Array(nw);
    for (let y = 0; y < nh; y++) {
      row.fill(0);
      for (let j = 0; j < k; j++) {
        const o = (y * k + j) * img.w;
        for (let x = 0; x < nw; x++) { let acc = 0; const b = o + x * k; for (let i = 0; i < k; i++) acc += s[b + i]; row[x] += acc; }
      }
      for (let x = 0; x < nw; x++) d[y * nw + x] = row[x] * inv;
    }
  }
  return out;
}

// ---------- Lineare Algebra (klein) ----------
function solveLinear(A, b) { // Gauß mit Spaltenpivotisierung; A: Array von Zeilen
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-14) return null;
    [M[c], M[p]] = [M[p], M[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue; const f = M[r][c] / M[c][c]; if (f === 0) continue;
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r[n] / r[i]);
}
// Großes System (Float64Array, zeilenweise, n×n) für Thin-Plate-Splines
function solveDense(A, b, n) {
  const M = A, x = Float64Array.from(b);
  for (let c = 0; c < n; c++) {
    let p = c, best = Math.abs(M[c * n + c]);
    for (let r = c + 1; r < n; r++) { const v = Math.abs(M[r * n + c]); if (v > best) { best = v; p = r; } }
    if (best < 1e-14) return null;
    if (p !== c) {
      for (let k = 0; k < n; k++) { const t = M[c * n + k]; M[c * n + k] = M[p * n + k]; M[p * n + k] = t; }
      const t = x[c]; x[c] = x[p]; x[p] = t;
    }
    const piv = M[c * n + c];
    for (let r = c + 1; r < n; r++) {
      const f = M[r * n + c] / piv; if (f === 0) continue;
      for (let k = c; k < n; k++) M[r * n + k] -= f * M[c * n + k];
      x[r] -= f * x[c];
    }
  }
  for (let r = n - 1; r >= 0; r--) {
    let s = x[r]; for (let k = r + 1; k < n; k++) s -= M[r * n + k] * x[k];
    x[r] = s / M[r * n + r];
  }
  return x;
}
