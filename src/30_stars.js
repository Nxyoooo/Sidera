// =====================================================================
//  Sterne: Hintergrundkarte, Detektion, PSF-Fit (Levenberg-Marquardt),
//  Registrierung über Dreiecks-Asterismen
// =====================================================================

function backgroundMap(L, w, h, tile = 48) {
  const gx = Math.max(1, Math.round(w / tile)), gy = Math.max(1, Math.round(h / tile));
  const tw = w / gx, th = h / gy, grid = new Float32Array(gx * gy);
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const x0 = Math.floor(i * tw), x1 = Math.max(x0 + 1, Math.floor((i + 1) * tw)), y0 = Math.floor(j * th), y1 = Math.max(y0 + 1, Math.floor((j + 1) * th));
    const cnt = (x1 - x0) * (y1 - y0), step = Math.max(1, Math.floor(Math.sqrt(cnt / 2500)));
    const v = [];
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) v.push(L[y * w + x]);
    const a = Float32Array.from(v);
    let med = medianOf(a), sig = madOf(a, med) * 1.4826;
    const kept = a.filter(q => q < med + 2.5 * sig && q > med - 4 * sig);
    if (kept.length > 10) { med = medianOf(kept); }
    grid[j * gx + i] = med;
  }
  // 3×3-Median auf dem Raster gegen Ausreißer (Nebel, helle Sterne)
  const g2 = gx >= 3 && gy >= 3 ? rankFilter(grid, gx, gy, 'square', 1, 0.5) : grid;
  const bg = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = clamp((y + 0.5) / th - 0.5, 0, gy - 1), j0 = Math.floor(fy), j1 = Math.min(gy - 1, j0 + 1), ty = fy - j0;
    for (let x = 0; x < w; x++) {
      const fx = clamp((x + 0.5) / tw - 0.5, 0, gx - 1), i0 = Math.floor(fx), i1 = Math.min(gx - 1, i0 + 1), tx = fx - i0;
      bg[y * w + x] = (g2[j0 * gx + i0] * (1 - tx) + g2[j0 * gx + i1] * tx) * (1 - ty) + (g2[j1 * gx + i0] * (1 - tx) + g2[j1 * gx + i1] * tx) * ty;
    }
  }
  return bg;
}

function ringMedian(L, w, h, cx, cy, r0, r1, buf) {
  const R = Math.ceil(r1), xi = Math.round(cx), yi = Math.round(cy); let n = 0;
  for (let dy = -R; dy <= R; dy++) {
    const y = yi + dy; if (y < 0 || y >= h) continue;
    for (let dx = -R; dx <= R; dx++) {
      const x = xi + dx; if (x < 0 || x >= w) continue;
      const d2 = (x - cx) ** 2 + (y - cy) ** 2; if (d2 < r0 * r0 || d2 > r1 * r1) continue;
      if (n < buf.length) buf[n++] = L[y * w + x];
    }
  }
  return n >= 8 ? quickselect(buf, n, n >> 1) : NaN;
}
const _ringBuf = new Float32Array(8192);
function measureStar(L, bg, w, h, x0, y0, noise, sat) {
  const xi = Math.round(x0), yi = Math.round(y0);
  let b = bg[yi * w + xi], cx = x0, cy = y0, r = 5, fwhm = 3, peak = -Infinity;
  for (let it = 0; it < 3; it++) {
    const R = Math.ceil(r), lb = ringMedian(L, w, h, cx, cy, R + 1.5, R + 5, _ringBuf);
    if (lb === lb) b = lb; // lokaler Hintergrund aus einem Ring (robust gegen Nebel)
    const sw2 = Math.max(1, (fwhm / 2.3548) * 1.5) ** 2;
    let sw = 0, sx = 0, sy = 0; peak = -Infinity;
    for (let dy = -R; dy <= R; dy++) {
      const y = Math.round(cy) + dy; if (y < 0 || y >= h) continue;
      for (let dx = -R; dx <= R; dx++) {
        const x = Math.round(cx) + dx; if (x < 0 || x >= w) continue;
        const ddx = x - cx, ddy = y - cy, d2 = ddx * ddx + ddy * ddy; if (d2 > R * R) continue;
        const raw = L[y * w + x]; if (raw > peak) peak = raw;
        const v = raw - b; if (v <= 0) continue;
        const g = Math.exp(-d2 / (2 * sw2)) * v;
        sw += g; sx += g * x; sy += g * y;
      }
    }
    if (sw <= 0) return null;
    cx = sx / sw; cy = sy / sw;
    // Halbfluss-Radius als robuste Größenschätzung
    let fl = 0, fr = 0;
    for (let dy = -R; dy <= R; dy++) {
      const y = Math.round(cy) + dy; if (y < 0 || y >= h) continue;
      for (let dx = -R; dx <= R; dx++) {
        const x = Math.round(cx) + dx; if (x < 0 || x >= w) continue;
        const ddx = x - cx, ddy = y - cy, d2 = ddx * ddx + ddy * ddy; if (d2 > R * R) continue;
        const v = L[y * w + x] - b; if (v <= 2 * noise) continue;
        fl += v; fr += v * Math.sqrt(d2);
      }
    }
    if (fl <= 0) return null;
    fwhm = Math.max(0.5, 1.879 * fr / fl);
    r = clamp(3 * fwhm, 4, 24);
  }
  // Fluss und Momente
  const R = Math.ceil(r);
  let flux = 0, mxx = 0, myy = 0, mxy = 0, mw = 0;
  for (let dy = -R; dy <= R; dy++) {
    const y = Math.round(cy) + dy; if (y < 0 || y >= h) continue;
    for (let dx = -R; dx <= R; dx++) {
      const x = Math.round(cx) + dx; if (x < 0 || x >= w) continue;
      const ddx = x - cx, ddy = y - cy; if (ddx * ddx + ddy * ddy > R * R) continue;
      const v = L[y * w + x] - b; flux += v;
      if (v > 3 * noise) { mxx += v * ddx * ddx; myy += v * ddy * ddy; mxy += v * ddx * ddy; mw += v; }
    }
  }
  let ecc = 0, theta = 0;
  if (mw > 0) {
    mxx /= mw; myy /= mw; mxy /= mw;
    const tr = mxx + myy, det = mxx * myy - mxy * mxy, disc = Math.sqrt(Math.max(0, tr * tr / 4 - det));
    const l1 = tr / 2 + disc, l2 = Math.max(1e-9, tr / 2 - disc);
    ecc = l1 > 0 ? Math.sqrt(Math.max(0, 1 - l2 / l1)) : 0; theta = 0.5 * Math.atan2(2 * mxy, mxx - myy);
  }
  return { x: cx, y: cy, flux, peak, bg: b, fwhm, ecc, theta, sat: peak >= sat, snr: noise > 0 ? flux / (noise * Math.sqrt(Math.PI) * R) : 0 };
}

// Sterne finden: liefert nach Fluss sortierte Liste
function detectStars(L, w, h, opts = {}) {
  const sens = opts.sensitivity ?? 5, maxStars = opts.maxStars ?? 500, border = opts.border ?? 6, sat = opts.saturation ?? 0.98;
  const bg = opts.bg || backgroundMap(L, w, h, opts.tile || 48);
  const S = gaussBlur(L, w, h, 1.0), n = w * h, R = new Float32Array(n);
  for (let i = 0; i < n; i++) R[i] = S[i] - bg[i];
  const sR = sampleOf(R, 1e6), medR = medianOf(sR), sigR = Math.max(1e-7, madOf(sR, medR) * 1.4826);
  const noise = opts.noise ?? noiseSigma(L, w, h);
  const thr = medR + sens * sigR;
  let cand = [];
  for (let y = border; y < h - border; y++) for (let x = border; x < w - border; x++) {
    const o = y * w + x, v = R[o]; if (v <= thr) continue;
    let isMax = true;
    for (let dy = -2; dy <= 2 && isMax; dy++) for (let dx = -2; dx <= 2; dx++) {
      if (!dx && !dy) continue;
      const q = R[o + dy * w + dx];
      if (q > v || (q === v && (dy < 0 || (dy === 0 && dx < 0)))) { isMax = false; break; }
    }
    if (isMax) cand.push([o, v]);
  }
  if (cand.length > 20000) { cand.sort((a, b) => b[1] - a[1]); cand = cand.slice(0, 20000); }
  const stars = [];
  for (const [o] of cand) {
    const s = measureStar(L, bg, w, h, o % w, Math.floor(o / w), noise, sat);
    if (!s || !(s.flux > 0) || s.fwhm < (opts.minFWHM ?? 0.9) || s.fwhm > (opts.maxFWHM ?? 40) || s.ecc > (opts.maxEcc ?? 0.9)) continue;
    if (s.x < 1 || s.y < 1 || s.x > w - 2 || s.y > h - 2) continue;
    stars.push(s);
  }
  stars.sort((a, b) => b.flux - a.flux);
  // Duplikate entfernen (räumliches Raster)
  const cell = 4, gw = Math.ceil(w / cell), grid = new Map(), out = [];
  for (const s of stars) {
    const gxi = Math.floor(s.x / cell), gyi = Math.floor(s.y / cell); let dup = false;
    for (let j = -1; j <= 1 && !dup; j++) for (let i = -1; i <= 1; i++) {
      const lst = grid.get((gyi + j) * gw + gxi + i); if (!lst) continue;
      for (const t of lst) if ((t.x - s.x) ** 2 + (t.y - s.y) ** 2 < Math.max(4, (0.6 * t.fwhm) ** 2)) { dup = true; break; }
      if (dup) break;
    }
    if (dup) continue;
    const key = gyi * gw + gxi; if (!grid.has(key)) grid.set(key, []); grid.get(key).push(s);
    out.push(s); if (out.length >= maxStars) break;
  }
  return out;
}

// ---------- Levenberg-Marquardt ----------
function lmFit(model, p0, X, Y, V, opts = {}) {
  const n = p0.length, m = V.length, maxIt = opts.maxIt || 40, constrain = opts.constrain || (p => p);
  let p = constrain(p0.slice());
  const resid = (pp, out) => { let c = 0; for (let i = 0; i < m; i++) { const r = V[i] - model(pp, X[i], Y[i]); out[i] = r; c += r * r; } return c; };
  const r = new Float64Array(m), rn = new Float64Array(m), J = new Float64Array(m * n);
  let cost = resid(p, r), lambda = 1e-3;
  for (let it = 0; it < maxIt; it++) {
    for (let k = 0; k < n; k++) {
      const hstep = Math.max(1e-6, Math.abs(p[k]) * 1e-4), pp = p.slice(); pp[k] += hstep;
      for (let i = 0; i < m; i++) J[i * n + k] = (model(pp, X[i], Y[i]) - (V[i] - r[i])) / hstep;
    }
    const JtJ = Array.from({ length: n }, () => new Array(n).fill(0)), Jtr = new Array(n).fill(0);
    for (let i = 0; i < m; i++) {
      const row = i * n;
      for (let a = 0; a < n; a++) { const ja = J[row + a]; Jtr[a] += ja * r[i]; for (let b = a; b < n; b++) JtJ[a][b] += ja * J[row + b]; }
    }
    for (let a = 0; a < n; a++) for (let b = 0; b < a; b++) JtJ[a][b] = JtJ[b][a];
    let improved = false;
    for (let tries = 0; tries < 10; tries++) {
      const A = JtJ.map((row, a) => row.map((v, b) => (a === b ? v * (1 + lambda) + 1e-12 : v)));
      const d = solveLinear(A, Jtr);
      if (!d) { lambda *= 10; continue; }
      const pn = constrain(p.map((v, k) => v + d[k]));
      const cn = resid(pn, rn);
      if (cn < cost) {
        const rel = (cost - cn) / Math.max(1e-30, cost);
        p = pn; cost = cn; r.set(rn); lambda = Math.max(1e-9, lambda / 3); improved = true;
        if (rel < 1e-8) it = maxIt;
        break;
      }
      lambda *= 4; if (lambda > 1e10) break;
    }
    if (!improved) break;
  }
  return { p, cost, rms: Math.sqrt(cost / Math.max(1, m - n)) };
}
const PSF_MODELS = {
  gaussian: (p, x, y) => {
    const dx = x - p[2], dy = y - p[3], c = Math.cos(p[6]), s = Math.sin(p[6]);
    const u = c * dx + s * dy, v = -s * dx + c * dy;
    return p[0] + p[1] * Math.exp(-0.5 * (u * u / (p[4] * p[4]) + v * v / (p[5] * p[5])));
  },
  moffat: (p, x, y) => {
    const dx = x - p[2], dy = y - p[3], c = Math.cos(p[6]), s = Math.sin(p[6]);
    const u = c * dx + s * dy, v = -s * dx + c * dy;
    return p[0] + p[1] * Math.pow(1 + u * u / (p[4] * p[4]) + v * v / (p[5] * p[5]), -p[7]);
  }
};
function fitPSF(L, w, h, star, model = 'gaussian', sat = 0.98) {
  const R = clamp(Math.round(2.2 * star.fwhm), 4, 11), xi = Math.round(star.x), yi = Math.round(star.y);
  const X = [], Y = [], V = [];
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) {
    const x = xi + dx, y = yi + dy; if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const v = L[y * w + x]; if (v >= sat) continue;
    X.push(x); Y.push(y); V.push(v);
  }
  if (V.length < 20) return null;
  const s0 = Math.max(0.6, star.fwhm / 2.3548), A0 = Math.max(1e-5, star.peak - star.bg);
  let p0, constrain;
  if (model === 'moffat') {
    const beta = 3, a0 = star.fwhm / (2 * Math.sqrt(Math.pow(2, 1 / beta) - 1));
    p0 = [star.bg, A0, star.x, star.y, a0, a0, 0, beta];
    constrain = p => { p[1] = Math.max(1e-7, p[1]); p[4] = clamp(Math.abs(p[4]), 0.3, 3 * R); p[5] = clamp(Math.abs(p[5]), 0.3, 3 * R); p[7] = clamp(p[7], 1.0, 12); return p; };
  } else {
    p0 = [star.bg, A0, star.x, star.y, s0, s0, 0];
    constrain = p => { p[1] = Math.max(1e-7, p[1]); p[4] = clamp(Math.abs(p[4]), 0.25, R); p[5] = clamp(Math.abs(p[5]), 0.25, R); return p; };
  }
  const res = lmFit(PSF_MODELS[model], p0, X, Y, V, { constrain, maxIt: 30 });
  const p = res.p;
  if (Math.abs(p[2] - star.x) > R || Math.abs(p[3] - star.y) > R) return null;
  let fx, fy;
  if (model === 'moffat') { const k = 2 * Math.sqrt(Math.pow(2, 1 / p[7]) - 1); fx = k * p[4]; fy = k * p[5]; }
  else { fx = 2.3548 * p[4]; fy = 2.3548 * p[5]; }
  const fmax = Math.max(fx, fy), fmin = Math.min(fx, fy);
  let th = p[6] + (fx < fy ? Math.PI / 2 : 0); th = ((th % Math.PI) + Math.PI) % Math.PI;
  return { model, x: p[2], y: p[3], B: p[0], A: p[1], fwhmX: fmax, fwhmY: fmin, fwhm: Math.sqrt(fx * fy), ecc: Math.sqrt(Math.max(0, 1 - (fmin / fmax) ** 2)), theta: th * 180 / Math.PI, beta: model === 'moffat' ? p[7] : null, rms: res.rms, rmsRel: res.rms / p[1] };
}
// PSF-Statistik über die hellsten ungesättigten Sterne
function psfSummary(L, w, h, stars, nFit = 40, model = 'gaussian') {
  const fits = [];
  for (const s of stars) {
    if (s.sat) continue;
    const f = fitPSF(L, w, h, s, model);
    if (f && f.rmsRel < 0.25 && f.fwhm > 0.6 && f.fwhm < 30) fits.push(f);
    if (fits.length >= nFit) break;
  }
  if (!fits.length) return null;
  const med = arr => { const a = Float32Array.from(arr); return medianOf(a); };
  return { n: fits.length, fwhm: med(fits.map(f => f.fwhm)), ecc: med(fits.map(f => f.ecc)), beta: model === 'moffat' ? med(fits.map(f => f.beta)) : null, fits };
}

// ---------- Registrierung ----------
function buildTriangles(stars, k = 6, minSide = 8) {
  const n = stars.length, tris = [], seen = new Set();
  for (let i = 0; i < n; i++) {
    const d = [];
    for (let j = 0; j < n; j++) if (j !== i) d.push([(stars[j].x - stars[i].x) ** 2 + (stars[j].y - stars[i].y) ** 2, j]);
    d.sort((a, b) => a[0] - b[0]);
    const nb = d.slice(0, k).map(q => q[1]);
    for (let a = 0; a < nb.length; a++) for (let b = a + 1; b < nb.length; b++) {
      const t = [i, nb[a], nb[b]].sort((p, q) => p - q), key = t.join(',');
      if (seen.has(key)) continue; seen.add(key);
      const P = t.map(q => stars[q]);
      const dist = (u, v) => Math.hypot(P[u].x - P[v].x, P[u].y - P[v].y);
      const sides = [{ l: dist(1, 2), o: 0 }, { l: dist(0, 2), o: 1 }, { l: dist(0, 1), o: 2 }].sort((p, q) => p.l - q.l);
      if (sides[2].l < minSide || sides[0].l < 0.08 * sides[2].l) continue;
      const v = [t[sides[0].o], t[sides[1].o], t[sides[2].o]];
      const A = stars[v[0]], B = stars[v[1]], C = stars[v[2]];
      const cross = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
      if (Math.abs(cross) < 0.1 * sides[2].l * sides[2].l) continue; // fast kollinear (z. B. Satellitenspur)
      const orient = Math.sign(cross);
      tris.push({ i0: sides[0].l / sides[2].l, i1: sides[1].l / sides[2].l, v, orient });
    }
  }
  return tris;
}
function fitTransform(pairs, model) { // pairs: [[xr,yr,xt,yt],...] → T (ref→tgt)
  const m = pairs.length;
  if (model === 'translation' || m < 2) {
    let dx = 0, dy = 0; for (const p of pairs) { dx += p[2] - p[0]; dy += p[3] - p[1]; }
    return [1, 0, dx / m, 0, 1, dy / m];
  }
  if (model === 'affine' && m >= 3) {
    const A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], bx = [0, 0, 0], by = [0, 0, 0];
    for (const [x, y, u, v] of pairs) {
      const r = [x, y, 1];
      for (let a = 0; a < 3; a++) { bx[a] += r[a] * u; by[a] += r[a] * v; for (let b = 0; b < 3; b++) A[a][b] += r[a] * r[b]; }
    }
    const s1 = solveLinear(A.map(r => r.slice()), bx), s2 = solveLinear(A.map(r => r.slice()), by);
    if (s1 && s2) return [s1[0], s1[1], s1[2], s2[0], s2[1], s2[2]];
  }
  // Ähnlichkeit: x' = a x − b y + tx, y' = b x + a y + ty
  const A = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]], bb = [0, 0, 0, 0];
  for (const [x, y, u, v] of pairs) {
    const r1 = [x, -y, 1, 0], r2 = [y, x, 0, 1];
    for (let a = 0; a < 4; a++) { bb[a] += r1[a] * u + r2[a] * v; for (let b = 0; b < 4; b++) A[a][b] += r1[a] * r1[b] + r2[a] * r2[b]; }
  }
  const s = solveLinear(A, bb);
  if (!s) return [1, 0, 0, 0, 1, 0];
  return [s[0], -s[1], s[2], s[1], s[0], s[3]];
}
const applyT = (T, x, y) => [T[0] * x + T[1] * y + T[2], T[3] * x + T[4] * y + T[5]];
function invertAffine(T) {
  const [a, b, c, d, e, f] = T, det = a * e - b * d;
  if (Math.abs(det) < 1e-12) return null;
  return [e / det, -b / det, (b * f - c * e) / det, -d / det, a / det, (c * d - a * f) / det];
}
function starGrid(stars, cell) {
  const g = new Map();
  stars.forEach((s, i) => { const k = Math.floor(s.x / cell) + ',' + Math.floor(s.y / cell); if (!g.has(k)) g.set(k, []); g.get(k).push(i); });
  return {
    nearest(x, y, tol) {
      const cx = Math.floor(x / cell), cy = Math.floor(y / cell); let best = -1, bd = tol * tol;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const l = g.get((cx + i) + ',' + (cy + j)); if (!l) continue;
        for (const q of l) { const d = (stars[q].x - x) ** 2 + (stars[q].y - y) ** 2; if (d < bd) { bd = d; best = q; } }
      }
      return best;
    }
  };
}
function matchStarSets(refStars, tgtStars, opts = {}) {
  const model = opts.model || 'similarity', tol = opts.tolerance || 2.5, nTri = opts.nTri || 45;
  const rTop = refStars.slice(0, nTri), tTop = tgtStars.slice(0, Math.round(nTri * 1.3));
  if (rTop.length < 4 || tTop.length < 4) throw new Error('Zu wenige Sterne für die Registrierung (' + Math.min(rTop.length, tTop.length) + ')');
  const tr = buildTriangles(rTop), tt = buildTriangles(tTop);
  const eps = opts.triTol || 0.008, cell = eps, hash = new Map();
  tt.forEach((t, idx) => { const k = Math.floor(t.i0 / cell) + ',' + Math.floor(t.i1 / cell); if (!hash.has(k)) hash.set(k, []); hash.get(k).push(idx); });
  const cands = [];
  for (const r of tr) {
    const cx = Math.floor(r.i0 / cell), cy = Math.floor(r.i1 / cell);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const l = hash.get((cx + i) + ',' + (cy + j)); if (!l) continue;
      for (const q of l) {
        const t = tt[q]; if (t.orient !== r.orient) continue;
        const d = Math.hypot(t.i0 - r.i0, t.i1 - r.i1); if (d < eps) cands.push([d, r, t]);
      }
    }
  }
  if (!cands.length) throw new Error('Keine passenden Sternmuster gefunden');
  cands.sort((a, b) => a[0] - b[0]);
  const evalStars = refStars.slice(0, 250), tgtAll = tgtStars.slice(0, 350), grid = starGrid(tgtAll, Math.max(8, tol * 2));
  const countInliers = T => {
    const pairs = [], used = new Set();
    for (const s of evalStars) {
      const [x, y] = applyT(T, s.x, s.y), q = grid.nearest(x, y, tol);
      if (q >= 0 && !used.has(q)) { used.add(q); pairs.push([s.x, s.y, tgtAll[q].x, tgtAll[q].y]); }
    }
    return pairs;
  };
  let best = null, bestPairs = [];
  const maxEval = Math.min(cands.length, 600);
  for (let c = 0; c < maxEval; c++) {
    const [, r, t] = cands[c];
    const pairs = r.v.map((vi, k) => [rTop[vi].x, rTop[vi].y, tTop[t.v[k]].x, tTop[t.v[k]].y]);
    const T = fitTransform(pairs, model === 'translation' ? 'similarity' : model === 'affine' ? 'similarity' : model);
    const sc = Math.hypot(T[0], T[3]); if (sc < 0.5 || sc > 2) continue;
    const inl = countInliers(T);
    if (inl.length > bestPairs.length) { bestPairs = inl; best = T; if (inl.length > 0.8 * evalStars.length) break; }
  }
  const minInl = Math.max(5, Math.round(0.12 * Math.min(evalStars.length, tgtAll.length)));
  if (!best || bestPairs.length < minInl) throw new Error(`Registrierung fehlgeschlagen: nur ${bestPairs.length} übereinstimmende Sterne`);
  let T = best, pairs = bestPairs;
  for (let it = 0; it < 4; it++) { T = fitTransform(pairs, model); const np = countInliers(T); if (np.length < 4) break; pairs = np; }
  let se = 0; for (const p of pairs) { const [x, y] = applyT(T, p[0], p[1]); se += (x - p[2]) ** 2 + (y - p[3]) ** 2; }
  return { T, matches: pairs.length, rms: Math.sqrt(se / pairs.length), rotation: Math.atan2(T[3], T[0]) * 180 / Math.PI, scale: Math.hypot(T[0], T[3]), dx: T[2], dy: T[5], pairs };
}
