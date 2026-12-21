// =====================================================================
//  Prozess-Registry, Parameter-Helfer, gemeinsame Bausteine
// =====================================================================

const PROCS = Object.create(null); // ohne Prototyp: Namen wie „constructor“ aus importierten Icons/Skripten sind keine Prozesse
const PROC_CATS = [
  ['preproc', 'Vorverarbeitung'], ['planetary', 'Planeten (Video)'], ['background', 'Hintergrund'], ['color', 'Farbe & Kanäle'], ['intensity', 'Intensität & Stretch'],
  ['noise', 'Rauschreduzierung'], ['sharpen', 'Schärfen & Faltung'], ['mask', 'Sterne & Masken'], ['geometry', 'Geometrie'],
  ['paint', 'Retusche & Beschriftung'], ['pixelmath', 'PixelMath'], ['analysis', 'Analyse'], ['misc', 'Bildverwaltung'], ['ai', 'KI (eigene Netze)']
];
// Frühere Prozessnamen (bis 1.2.0): alte Skripte, Process-Icons, Container und „Zuletzt benutzt“ laufen weiter.
// Die Aliasse sind nicht aufzählbar – Prozesslisten und -zählungen zeigen nur die aktuellen Namen.
const PROC_ALIASES = Object.freeze(Object.assign(Object.create(null), { NoiseX: 'Lenis', StarX: 'Caelum', BlurX: 'Acies' }));
for (const [old, id] of Object.entries(PROC_ALIASES)) Object.defineProperty(PROCS, old, { get: () => PROCS[id], enumerable: false });
const procList = v => (Array.isArray(v) ? v : []);
const procCanon = id => (typeof id === 'string' && PROC_ALIASES[id]) || id;
// Icons/Container (auch verschachtelt) auf die aktuellen Prozessnamen bringen
function procCanonIcon(ic) {
  if (!ic || typeof ic !== 'object') return ic;
  const o = { ...ic, proc: procCanon(ic.proc), params: ic.params && typeof ic.params === 'object' ? ic.params : {} };
  if (ic.name !== undefined) o.name = String(ic.name);
  // Aus Dateien kommen auch unvollständige Container: fehlende Listen und leere Einträge abfangen
  if (o.proc === 'ProcessContainer') o.params = { ...o.params, items: (Array.isArray(o.params.items) ? o.params.items : []).filter(i => i && typeof i === 'object').map(procCanonIcon) };
  return o;
}
function defProc(d) { d.params = d.params || []; d.kind = d.kind || 'view'; PROCS[d.id] = d; return d; }
function procDefaults(id) {
  const d = PROCS[id], p = {};
  if (!d) throw new Error('Unbekannter Prozess: ' + id);
  for (const q of d.params) if (q.k) p[q.k] = deepClone(q.def);
  return p;
}
const BAD_PARAM_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
// Standardwerte + übergebene Parameter. Werte aus Dateien/Skripten werden gegen das Schema geprüft:
// falscher Typ → Standardwert (Zahl als Text wird umgewandelt), gefährliche Schlüssel werden ignoriert.
function procParamsMerged(id, p) {
  const d = procDefaults(id), src = deepClone(p || {});
  if (src && typeof src === 'object' && !Array.isArray(src)) for (const k of Object.keys(src)) if (!BAD_PARAM_KEYS.has(k)) d[k] = src[k];
  for (const q of PROCS[id].params) {
    if (!q.k) continue;
    const v = d[q.k];
    if (q.t === 'num' || q.t === 'int') {
      if (typeof v === 'number' && Number.isFinite(v)) continue;
      const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
      d[q.k] = Number.isFinite(n) ? n : deepClone(q.def);
    } else if (q.t === 'bool' && typeof v !== 'boolean') d[q.k] = deepClone(q.def);
    else if ((q.t === 'text' || q.t === 'expr') && typeof v !== 'string') d[q.k] = deepClone(q.def);
  }
  return d;
}

// Kurzschreibweisen für Parameter-Schemas
const pNum = (k, l, def, min, max, step, x = {}) => ({ k, t: 'num', l, def, min, max, step, ...x });
const pInt = (k, l, def, min, max, x = {}) => ({ k, t: 'int', l, def, min, max, step: 1, ...x });
const pBool = (k, l, def, x = {}) => ({ k, t: 'bool', l, def, ...x });
const pSel = (k, l, def, opts, x = {}) => ({ k, t: 'select', l, def, opts, ...x });
const pView = (k, l, x = {}) => ({ k, t: 'view', l, def: '', ...x });
const pViews = (k, l, x = {}) => ({ k, t: 'views', l, def: [], ...x });
const pText = (k, l, def, x = {}) => ({ k, t: 'text', l, def, ...x });
const pExpr = (k, l, def, x = {}) => ({ k, t: 'expr', l, def, ...x });
const pInfo = (l, x = {}) => ({ t: 'info', l, ...x });
const pHid = (k, def) => ({ k, t: 'hidden', def });
const INTERP_OPTS = [['bicubic', 'Bikubisch'], ['lanczos3', 'Lanczos-3'], ['bilinear', 'Bilinear'], ['nearest', 'Nächster Nachbar']];
const TARGET_OPTS = [['lum', 'Luminanz'], ['rgb', 'RGB-Kanäle einzeln'], ['chroma', 'Nur Chrominanz']];

// Punktoperation ohne Tabelle – für Funktionen mit Sprüngen (Schwellen, Runden), die eine Tabelle verschmieren würde
function pointOp(img, f) {
  const out = img.blank();
  for (let c = 0; c < img.nc; c++) { const s = img.ch[c], d = out.ch[c]; for (let i = 0; i < s.length; i++) d[i] = f(s[i]); }
  return out;
}
// Kosinus und Sinus eines Winkels in Grad; Vielfache von 90° exakt (sonst fallen Randpixel durch Rundung aus dem Bild)
function cosSinDeg(deg) {
  const q = deg / 90;
  if (Number.isInteger(q)) return [[1, 0], [0, 1], [-1, 0], [0, -1]][((q % 4) + 4) % 4];
  const a = deg * Math.PI / 180; return [Math.cos(a), Math.sin(a)];
}
// Punktoperation über Lookup-Tabelle (65536 Stützstellen, linear interpoliert)
function lutOp(img, fs) {
  const N = 65536, out = img.blank();
  for (let c = 0; c < img.nc; c++) {
    const f = fs[Math.min(c, fs.length - 1)], lut = new Float32Array(N + 2);
    for (let k = 0; k <= N; k++) lut[k] = f(k / N);
    lut[N + 1] = lut[N];
    const s = img.ch[c], d = out.ch[c];
    for (let i = 0; i < s.length; i++) {
      const x = s[i];
      if (x <= 0) d[i] = lut[0]; else if (x >= 1) d[i] = lut[N];
      else { const t = x * N, k = t | 0; d[i] = lut[k] + (lut[k + 1] - lut[k]) * (t - k); }
    }
  }
  return out;
}
// Wendet fn auf Luminanz / Kanäle / Chrominanz an
async function applyTarget(img, target, fn, job = NOJOB, combine = 'add') {
  const nc = img.nc, out = img.blank();
  if (nc < 3 || target === 'rgb') {
    for (let c = 0; c < nc; c++) out.ch[c] = await fn(img.ch[c], c, job.sub(c / nc, (c + 1) / nc));
    return out.clamp01();
  }
  const Y = luminanceOf(img);
  if (target === 'chroma') {
    for (let c = 0; c < nc; c++) {
      const s = img.ch[c], dlt = new Float32Array(s.length);
      for (let i = 0; i < s.length; i++) dlt[i] = s[i] - Y[i];
      const r = await fn(dlt, c, job.sub(c / nc, (c + 1) / nc)), d = out.ch[c];
      for (let i = 0; i < s.length; i++) d[i] = Y[i] + r[i];
    }
    return out.clamp01();
  }
  const Y2 = await fn(Y, 0, job);
  for (let c = 0; c < nc; c++) {
    const s = img.ch[c], d = out.ch[c];
    if (combine === 'ratio') for (let i = 0; i < s.length; i++) { const y = Y[i]; d[i] = y > 1e-7 ? s[i] * clamp(Y2[i] / y, 0, 20) : s[i] + (Y2[i] - y); }
    else for (let i = 0; i < s.length; i++) d[i] = s[i] + (Y2[i] - Y[i]);
  }
  return out.clamp01();
}
// Hintergrund-Kacheln automatisch finden (dunkelste, strukturarme Bereiche)
function autoBackgroundRects(img, frac = 0.15) {
  const L = luminanceOf(img), w = img.w, h = img.h, gx = 24, gy = Math.max(4, Math.round(24 * h / w));
  const tw = w / gx, th = h / gy, tiles = [];
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const x0 = Math.floor(i * tw), x1 = Math.floor((i + 1) * tw), y0 = Math.floor(j * th), y1 = Math.floor((j + 1) * th);
    if (x1 - x0 < 2 || y1 - y0 < 2) continue;
    const step = Math.max(1, Math.floor(Math.sqrt((x1 - x0) * (y1 - y0) / 1500))), v = [];
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) v.push(L[y * w + x]);
    const a = Float32Array.from(v), med = medianOf(a), madn = madOf(a, med) * 1.4826;
    if (med <= 0) continue; // Randbereiche ohne Daten
    tiles.push({ x0, y0, x1, y1, score: med + 1.5 * madn });
  }
  tiles.sort((a, b) => a.score - b.score);
  return tiles.slice(0, Math.max(3, Math.round(tiles.length * frac)));
}
function rectsValues(img, c, rects, upper = 1, useLum = null) {
  const out = [], s = img.ch[c], w = img.w;
  for (const r of rects) for (let y = r.y0; y < r.y1; y++) for (let x = r.x0; x < r.x1; x++) {
    const i = y * w + x, ref = useLum ? useLum[i] : s[i];
    if (ref <= upper) out.push(s[i]);
  }
  return Float32Array.from(out);
}
function previewRect(ctx) {
  const p = ctx && ctx.view && ctx.view.preview;
  return p ? { x0: Math.round(p.x), y0: Math.round(p.y), x1: Math.round(p.x + p.w), y1: Math.round(p.y + p.h) } : null;
}
// Lokale Minima/Maxima für Deringing
function deringClamp(orig, res, w, h, r, dark, bright) {
  if (!(dark > 0) && !(bright > 0)) return res;
  const lo = morphFilter(orig, w, h, false, 'square', r), hi = morphFilter(orig, w, h, true, 'square', r), out = new Float32Array(res.length);
  for (let i = 0; i < res.length; i++) {
    let v = res[i];
    if (v < lo[i]) v = lo[i] + (v - lo[i]) * (1 - dark);
    else if (v > hi[i]) v = hi[i] + (v - hi[i]) * (1 - bright);
    out[i] = v;
  }
  return out;
}
// Push-Pull-Inpainting: füllt Pixel mit Gewicht 0 aus der Umgebung
function pushPullFill(vals, wts, w, h) {
  const levels = [{ v: vals, wt: wts, w, h }];
  while (levels[levels.length - 1].w > 1 || levels[levels.length - 1].h > 1) {
    const L = levels[levels.length - 1], nw = Math.ceil(L.w / 2), nh = Math.ceil(L.h / 2);
    const v = new Float32Array(nw * nh), wt = new Float32Array(nw * nh);
    for (let y = 0; y < nh; y++) for (let x = 0; x < nw; x++) {
      let sv = 0, sw = 0;
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) {
        const xx = 2 * x + i, yy = 2 * y + j; if (xx >= L.w || yy >= L.h) continue;
        const k = yy * L.w + xx, q = L.wt[k]; sv += L.v[k] * q; sw += q;
      }
      v[y * nw + x] = sw > 0 ? sv / sw : 0; wt[y * nw + x] = Math.min(1, sw);
    }
    levels.push({ v, wt, w: nw, h: nh });
    if (levels.length > 30) break;
  }
  for (let l = levels.length - 2; l >= 0; l--) {
    const F = levels[l], C = levels[l + 1], nv = new Float32Array(F.w * F.h);
    for (let y = 0; y < F.h; y++) for (let x = 0; x < F.w; x++) {
      const k = y * F.w + x, q = F.wt[k];
      let cv;
      { const fx = clamp((x + 0.5) / 2 - 0.5, 0, C.w - 1), fy = clamp((y + 0.5) / 2 - 0.5, 0, C.h - 1), i0 = Math.floor(fx), j0 = Math.floor(fy), i1 = Math.min(C.w - 1, i0 + 1), j1 = Math.min(C.h - 1, j0 + 1), tx = fx - i0, ty = fy - j0;
        cv = (C.v[j0 * C.w + i0] * (1 - tx) + C.v[j0 * C.w + i1] * tx) * (1 - ty) + (C.v[j1 * C.w + i0] * (1 - tx) + C.v[j1 * C.w + i1] * tx) * ty; }
      nv[k] = q >= 1 ? F.v[k] : F.v[k] * q + cv * (1 - q);
    }
    F.v = nv; F.wt = new Float32Array(F.w * F.h).fill(1);
  }
  return levels[0].v;
}
// Grobes Raster → volle Auflösung (bilinear)
function upsampleGrid(grid, gw, gh, step, w, h) {
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = Math.min(gh - 1, y / step), j0 = Math.floor(fy), j1 = Math.min(gh - 1, j0 + 1), ty = fy - j0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(gw - 1, x / step), i0 = Math.floor(fx), i1 = Math.min(gw - 1, i0 + 1), tx = fx - i0;
      out[y * w + x] = (grid[j0 * gw + i0] * (1 - tx) + grid[j0 * gw + i1] * tx) * (1 - ty) + (grid[j1 * gw + i0] * (1 - tx) + grid[j1 * gw + i1] * tx) * ty;
    }
  }
  return out;
}
// Wie upsampleGrid, aber für Raster aus Flächenmittelwerten (resampleAreaCh): der Wert gehört zur Mitte der Kachel,
// nicht zu ihrer linken oberen Ecke – sonst liegt das Ergebnis um eine halbe Kachel verschoben
function upsampleCells(grid, gw, gh, w, h) {
  const out = new Float32Array(w * h), i0 = new Int32Array(w), i1 = new Int32Array(w), tx = new Float64Array(w);
  for (let x = 0; x < w; x++) { const f = clamp((x + 0.5) * gw / w - 0.5, 0, gw - 1); i0[x] = Math.floor(f); i1[x] = Math.min(gw - 1, i0[x] + 1); tx[x] = f - i0[x]; }
  for (let y = 0; y < h; y++) {
    const f = clamp((y + 0.5) * gh / h - 0.5, 0, gh - 1), j0 = Math.floor(f), ty = f - j0, a = j0 * gw, b = Math.min(gh - 1, j0 + 1) * gw, o = y * w;
    for (let x = 0; x < w; x++) {
      const p = i0[x], q = i1[x], t = tx[x];
      out[o + x] = (grid[a + p] * (1 - t) + grid[a + q] * t) * (1 - ty) + (grid[b + p] * (1 - t) + grid[b + q] * t) * ty;
    }
  }
  return out;
}
function evalOnGrid(w, h, f) { // f(x,y) → Wert; wertet auf grobem Raster aus
  const step = Math.max(2, Math.round(Math.max(w, h) / 320)), gw = Math.ceil((w - 1) / step) + 1, gh = Math.ceil((h - 1) / step) + 1, g = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) g[j * gw + i] = f(Math.min(w - 1, i * step), Math.min(h - 1, j * step));
  return upsampleGrid(g, gw, gh, step, w, h);
}
// Kurven (formerhaltende kubische Hermite-Interpolation)
function curveLUT(pts, method = 'pchip', N = 4096) {
  const P = pts.slice().sort((a, b) => a[0] - b[0]).filter((p, i, arr) => i === 0 || p[0] > arr[i - 1][0] + 1e-6);
  const n = P.length, lut = new Float32Array(N + 1);
  if (n === 1) { lut.fill(P[0][1]); return lut; }
  const xs = P.map(p => p[0]), ys = P.map(p => p[1]);
  let m = null;
  if (method !== 'linear') {
    const hh = [], d = [];
    for (let k = 0; k < n - 1; k++) { hh.push(xs[k + 1] - xs[k]); d.push((ys[k + 1] - ys[k]) / hh[k]); }
    m = new Array(n).fill(0);
    if (n === 2) { m[0] = m[1] = d[0]; }
    else {
      m[0] = d[0]; m[n - 1] = d[n - 2];
      for (let k = 1; k < n - 1; k++) {
        if (d[k - 1] * d[k] <= 0) m[k] = 0;
        else { const w1 = 2 * hh[k] + hh[k - 1], w2 = hh[k] + 2 * hh[k - 1]; m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]); }
      }
    }
  }
  let seg = 0;
  for (let i = 0; i <= N; i++) {
    const x = i / N; let y;
    if (x <= xs[0]) y = ys[0];
    else if (x >= xs[n - 1]) y = ys[n - 1];
    else {
      while (seg < n - 2 && x > xs[seg + 1]) seg++;
      const x0 = xs[seg], hseg = xs[seg + 1] - x0, t = (x - x0) / hseg;
      if (!m) y = ys[seg] + (ys[seg + 1] - ys[seg]) * t;
      else { const t2 = t * t, t3 = t2 * t; y = (2 * t3 - 3 * t2 + 1) * ys[seg] + (t3 - 2 * t2 + t) * hseg * m[seg] + (-2 * t3 + 3 * t2) * ys[seg + 1] + (t3 - t2) * hseg * m[seg + 1]; }
    }
    lut[i] = clamp01(y);
  }
  return lut;
}
const lutEval = (lut, x) => { const N = lut.length - 1; if (!(x > 0)) return lut[0]; if (x >= 1) return lut[N]; const t = x * N, k = t | 0; return lut[k] + (lut[k + 1] - lut[k]) * (t - k); };
const isIdentityCurve = pts => !pts || (pts.length === 2 && pts.some(p => p[0] === 0 && p[1] === 0) && pts.some(p => p[0] === 1 && p[1] === 1));
const IDENTITY_CURVES = () => ({ K: [[0, 0], [1, 1]], R: [[0, 0], [1, 1]], G: [[0, 0], [1, 1]], B: [[0, 0], [1, 1]], L: [[0, 0], [1, 1]], a: [[0, 0], [1, 1]], b: [[0, 0], [1, 1]], c: [[0, 0], [1, 1]], H: [[0, 0], [1, 1]], S: [[0, 0], [1, 1]] });

// GHS – Generalized Hyperbolic Stretch
function ghsT(b, D) {
  if (b === 0) return [x => 1 - Math.exp(-D * x), x => D * Math.exp(-D * x)];
  if (b > 0) return [x => 1 - Math.pow(1 + b * D * x, -1 / b), x => D * Math.pow(1 + b * D * x, -(1 + b) / b)];
  const be = -b;
  if (Math.abs(be - 1) < 1e-9) return [x => Math.log1p(D * x), x => D / (1 + D * x)];
  return [x => (Math.pow(1 + be * D * x, (be - 1) / be) - 1) / (be - 1), x => D * Math.pow(1 + be * D * x, -1 / be)];
}
function ghsFunction(D, b, SP, LP, HP, BP = 0) {
  const bpS = v => clamp01((v - BP) / Math.max(1e-6, 1 - BP));
  if (!(D > 0)) return bpS;
  SP = bpS(SP); LP = Math.min(bpS(LP), SP); HP = Math.max(bpS(HP), SP);
  const [T, Td] = ghsT(b, D);
  const f = x => {
    if (x < LP) return -T(SP - LP) - (LP - x) * Td(SP - LP);
    if (x < SP) return -T(SP - x);
    if (x <= HP) return T(x - SP);
    return T(HP - SP) + (x - HP) * Td(HP - SP);
  };
  const f0 = f(0), f1 = f(1), sc = 1 / (f1 - f0 || 1);
  return x => clamp01((f(bpS(x)) - f0) * sc);
}
