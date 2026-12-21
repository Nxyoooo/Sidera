// =====================================================================
//  KI-Engine: kleines U-Net (Inferenz + Training) für Acies, Lenis, Caelum.
//  Architektur identisch zum NumPy-Vortraining. Läuft in Web-Workern.
//  nnCore() ist in sich geschlossen und wird als Quelltext in Worker kopiert.
// =====================================================================
// getK liefert den Rust-Kern (11_rust.js) oder null; ohne ihn rechnet alles in JavaScript.
function nnCore(getK = () => null) {
  const KZ = 3; // asinh-Skala in Rauscheinheiten

  // ---------- Tensoren: planar, mit 1-px-Nullrand ----------
  function T(c, h, w) { const s = w + 2, pl = (h + 2) * s; return { c, h, w, s, pl, d: new Float32Array(c * pl) }; }
  function fromPlanar(src, c, h, w) { // src: Float32Array c*h*w ohne Rand
    const X = T(c, h, w);
    for (let k = 0; k < c; k++) for (let y = 0; y < h; y++) X.d.set(src.subarray((k * h + y) * w, (k * h + y + 1) * w), k * X.pl + (y + 1) * X.s + 1);
    return X;
  }
  function toPlanar(X, c0 = 0, c1 = X.c) {
    const { h, w } = X, out = new Float32Array((c1 - c0) * h * w);
    for (let k = c0; k < c1; k++) for (let y = 0; y < h; y++) { const o = k * X.pl + (y + 1) * X.s + 1; out.set(X.d.subarray(o, o + w), ((k - c0) * h + y) * w); }
    return out;
  }

  // ---------- Gewichte ----------
  function half2float(u) {
    const s = (u & 0x8000) ? -1 : 1, e = (u >> 10) & 31, f = u & 1023;
    if (e === 0) return s * f * 5.960464477539063e-8;
    if (e === 31) return f ? NaN : s * Infinity;
    return s * (1 + f / 1024) * Math.pow(2, e - 15);
  }
  function float2half(v) {
    const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer); f32[0] = v; const x = u32[0];
    const sign = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 255) - 127 + 15, m = x & 0x7fffff;
    if (e >= 31) return sign | 0x7c00;
    if (e <= 0) { if (e < -10) return sign; m = (m | 0x800000) >> (1 - e); return sign | ((m + 0x1000) >> 13); }
    const r = sign | (e << 10) | (m >> 13); return (m & 0x1000) ? r + 1 : r;
  }
  function b64ToBytes(s) { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; }
  function bytesToB64(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  // Export-Format (wie NumPy): je Schicht W (co,9,ci) dann b; float16 oder float32
  function decodeFlat(d) {
    const u = b64ToBytes(d.weights);
    if (d.dtype === 'f32') return new Float32Array(u.buffer, u.byteOffset, u.byteLength >> 2).slice();
    const h = new Uint16Array(u.buffer, u.byteOffset, u.byteLength >> 1), f = new Float32Array(h.length);
    for (let i = 0; i < h.length; i++) f[i] = half2float(h[i]);
    return f;
  }
  function build(spec, flat) {
    const L = {}; let o = 0; const list = [];
    for (const [n, ci, co] of spec.layers) {
      const Wr = new Float32Array(co * ci * 9);
      for (let a = 0; a < co; a++) for (let k = 0; k < 9; k++) for (let i = 0; i < ci; i++) Wr[(a * ci + i) * 9 + k] = flat[o + (a * 9 + k) * ci + i];
      o += co * 9 * ci;
      const b = Float32Array.from(flat.subarray(o, o + co)); o += co;
      L[n] = { n, ci, co, Wr, b }; list.push(L[n]);
    }
    if (o !== flat.length) throw new Error('Gewichtsanzahl passt nicht zur Architektur (' + o + ' ≠ ' + flat.length + ')');
    return { arch: spec.arch, spec: { arch: spec.arch, layers: spec.layers }, L, list, n: o };
  }
  function flatten(M) {
    const out = new Float32Array(M.n); let o = 0;
    for (const Ly of M.list) {
      const { ci, co, Wr, b } = Ly;
      for (let a = 0; a < co; a++) for (let k = 0; k < 9; k++) for (let i = 0; i < ci; i++) out[o + (a * 9 + k) * ci + i] = Wr[(a * ci + i) * 9 + k];
      o += co * 9 * ci; out.set(b, o); o += co;
    }
    return out;
  }
  function encodeFlat(flat, dtype) {
    if (dtype === 'f32') return bytesToB64(new Uint8Array(flat.buffer.slice(flat.byteOffset, flat.byteOffset + flat.byteLength)));
    const h = new Uint16Array(flat.length); for (let i = 0; i < flat.length; i++) h[i] = float2half(flat[i]);
    return bytesToB64(new Uint8Array(h.buffer));
  }

  // ---------- Schichten ----------
  function conv(X, Ly, slope) {
    const { h, w, s, pl } = X, ci = Ly.ci, co = Ly.co, W = Ly.Wr, x = X.d;
    if (ci !== X.c) throw new Error('Kanalzahl passt nicht: ' + Ly.n);
    const Y = T(co, h, w), y = Y.d, K = getK(); if (K && K.conv(X, Ly, slope, Y)) return Y;
    for (let o = 0; o < co; o += 2) {
      const two = o + 1 < co, yo0 = o * pl, yo1 = yo0 + pl, b0 = Ly.b[o], b1 = two ? Ly.b[o + 1] : 0;
      for (let r = 1; r <= h; r++) { const q = yo0 + r * s; y.fill(b0, q + 1, q + w + 1); if (two) y.fill(b1, q + pl + 1, q + pl + w + 1); }
      for (let i = 0; i < ci; i++) {
        const k0 = (o * ci + i) * 9, xi = i * pl;
        const a0 = W[k0], a1 = W[k0 + 1], a2 = W[k0 + 2], a3 = W[k0 + 3], a4 = W[k0 + 4], a5 = W[k0 + 5], a6 = W[k0 + 6], a7 = W[k0 + 7], a8 = W[k0 + 8];
        if (two) {
          const k1 = ((o + 1) * ci + i) * 9;
          const c0 = W[k1], c1 = W[k1 + 1], c2 = W[k1 + 2], c3 = W[k1 + 3], c4 = W[k1 + 4], c5 = W[k1 + 5], c6 = W[k1 + 6], c7 = W[k1 + 7], c8 = W[k1 + 8];
          for (let r = 1; r <= h; r++) {
            const q0 = yo0 + r * s, q1 = q0 + pl, u = xi + (r - 1) * s, v = u + s, t = v + s;
            let p00 = x[u], p01 = x[u + 1], p10 = x[v], p11 = x[v + 1], p20 = x[t], p21 = x[t + 1];
            for (let j = 1; j <= w; j++) {
              const p02 = x[u + j + 1], p12 = x[v + j + 1], p22 = x[t + j + 1];
              y[q0 + j] += a0 * p00 + a1 * p01 + a2 * p02 + a3 * p10 + a4 * p11 + a5 * p12 + a6 * p20 + a7 * p21 + a8 * p22;
              y[q1 + j] += c0 * p00 + c1 * p01 + c2 * p02 + c3 * p10 + c4 * p11 + c5 * p12 + c6 * p20 + c7 * p21 + c8 * p22;
              p00 = p01; p01 = p02; p10 = p11; p11 = p12; p20 = p21; p21 = p22;
            }
          }
        } else {
          for (let r = 1; r <= h; r++) {
            const q0 = yo0 + r * s, u = xi + (r - 1) * s, v = u + s, t = v + s;
            let p00 = x[u], p01 = x[u + 1], p10 = x[v], p11 = x[v + 1], p20 = x[t], p21 = x[t + 1];
            for (let j = 1; j <= w; j++) {
              const p02 = x[u + j + 1], p12 = x[v + j + 1], p22 = x[t + j + 1];
              y[q0 + j] += a0 * p00 + a1 * p01 + a2 * p02 + a3 * p10 + a4 * p11 + a5 * p12 + a6 * p20 + a7 * p21 + a8 * p22;
              p00 = p01; p01 = p02; p10 = p11; p11 = p12; p20 = p21; p21 = p22;
            }
          }
        }
      }
      if (slope !== null) for (let oo = o; oo < (two ? o + 2 : o + 1); oo++) for (let r = 1; r <= h; r++) {
        const q = oo * pl + r * s;
        for (let j = q + 1; j <= q + w; j++) { const v = y[j]; if (v < 0) y[j] = v * slope; }
      }
    }
    return Y;
  }
  function pool(X) {
    const h2 = X.h >> 1, w2 = X.w >> 1, Y = T(X.c, h2, w2), x = X.d, y = Y.d;
    for (let c = 0; c < X.c; c++) for (let r = 0; r < h2; r++) {
      const a = c * X.pl + (2 * r + 1) * X.s + 1, b = a + X.s, q = c * Y.pl + (r + 1) * Y.s + 1;
      for (let j = 0; j < w2; j++) y[q + j] = 0.25 * (x[a + 2 * j] + x[a + 2 * j + 1] + x[b + 2 * j] + x[b + 2 * j + 1]);
    }
    return Y;
  }
  function upAdd(Tl, S, slope) { // lrelu(up2(Tl) + S)
    const Y = T(S.c, S.h, S.w), y = Y.d, t = Tl.d, sk = S.d;
    for (let c = 0; c < S.c; c++) for (let r = 0; r < S.h; r++) {
      const q = c * S.pl + (r + 1) * S.s + 1, tq = c * Tl.pl + ((r >> 1) + 1) * Tl.s + 1;
      for (let j = 0; j < S.w; j++) { const v = t[tq + (j >> 1)] + sk[q + j]; y[q + j] = v > 0 ? v : v * slope; }
    }
    return Y;
  }
  function addResidual(Y, X) {
    for (let c = 0; c < Y.c; c++) for (let r = 1; r <= Y.h; r++) { const q = c * Y.pl + r * Y.s; for (let j = q + 1; j <= q + Y.w; j++) Y.d[j] += X.d[j]; }
  }

  // ---------- Vorwärts ----------
  function forward(M, X) {
    const A = M.arch, Lc = A.ch.length, sl = A.slope, skips = []; let h = X;
    for (let l = 0; l < Lc; l++) {
      if (l > 0) h = pool(h);
      for (let k = 0; k < A.enc; k++) h = conv(h, M.L['e' + l + '_' + k], sl);
      if (l < Lc - 1) skips.push(h);
    }
    for (let l = Lc - 2; l >= 0; l--) {
      h = upAdd(conv(h, M.L['u' + l], null), skips[l], sl); skips[l] = null;
      for (let k = 0; k < A.dec; k++) h = conv(h, M.L['d' + l + '_' + k], sl);
    }
    const Y = conv(h, M.L.out, null);
    addResidual(Y, X);
    return Y;
  }

  // Netz auf eine Kachel ohne Rand anwenden (c*h*w → cout*h*w)
  function infer(M, x, c, h, w) { const K = getK(); return (K && K.infer(M, x, c, h, w)) || toPlanar(forward(M, fromPlanar(x, c, h, w))); }

  // ---------- Training: Vorwärts mit Band, Rückwärts, Adam ----------
  function trainForward(M, X) {
    const A = M.arch, Lc = A.ch.length, sl = A.slope, tape = [], skips = []; let h = X;
    for (let l = 0; l < Lc; l++) {
      if (l > 0) { tape.push({ op: 'pool', c: h.c, hh: h.h, ww: h.w }); h = pool(h); }
      for (let k = 0; k < A.enc; k++) { const Ly = M.L['e' + l + '_' + k], y = conv(h, Ly, sl); tape.push({ op: 'conv', Ly, X: h, Y: y, act: true }); h = y; }
      if (l < Lc - 1) { skips.push(h); tape.push({ op: 'skip', l }); }
    }
    for (let l = Lc - 2; l >= 0; l--) {
      const Lu = M.L['u' + l], t = conv(h, Lu, null); tape.push({ op: 'conv', Ly: Lu, X: h, Y: t, act: false });
      const y = upAdd(t, skips[l], sl); tape.push({ op: 'up', l, Y: y, tc: t.c, th: t.h, tw: t.w }); h = y;
      for (let k = 0; k < A.dec; k++) { const Ly = M.L['d' + l + '_' + k], y2 = conv(h, Ly, sl); tape.push({ op: 'conv', Ly, X: h, Y: y2, act: true }); h = y2; }
    }
    const Lo = M.L.out, out = conv(h, Lo, null); tape.push({ op: 'conv', Ly: Lo, X: h, Y: out, act: false });
    addResidual(out, X);
    return { out, tape };
  }
  function lreluBack(D, Y, slope) {
    const d = D.d, y = Y.d;
    for (let c = 0; c < D.c; c++) for (let r = 1; r <= D.h; r++) { const q = c * D.pl + r * D.s; for (let j = q + 1; j <= q + D.w; j++) if (!(y[j] > 0)) d[j] *= slope; }
  }
  function convGrad(X, D, Ly, G) {
    const { h, w, s, pl } = X, ci = Ly.ci, co = Ly.co, x = X.d, d = D.d, gW = G.W, gb = G.b;
    { const K = getK(); if (K && K.convGrad(X, D, Ly, G)) return; }
    for (let o = 0; o < co; o++) {
      const dq = o * pl; let sb = 0;
      for (let r = 1; r <= h; r++) { const q = dq + r * s; for (let j = q + 1; j <= q + w; j++) sb += d[j]; }
      gb[o] += sb;
      for (let i = 0; i < ci; i++) {
        const xi = i * pl; let g0 = 0, g1 = 0, g2 = 0, g3 = 0, g4 = 0, g5 = 0, g6 = 0, g7 = 0, g8 = 0;
        for (let r = 1; r <= h; r++) {
          const q = dq + r * s, u = xi + (r - 1) * s, v = u + s, t = v + s;
          let p00 = x[u], p01 = x[u + 1], p10 = x[v], p11 = x[v + 1], p20 = x[t], p21 = x[t + 1];
          for (let j = 1; j <= w; j++) {
            const p02 = x[u + j + 1], p12 = x[v + j + 1], p22 = x[t + j + 1], dv = d[q + j];
            g0 += dv * p00; g1 += dv * p01; g2 += dv * p02; g3 += dv * p10; g4 += dv * p11; g5 += dv * p12; g6 += dv * p20; g7 += dv * p21; g8 += dv * p22;
            p00 = p01; p01 = p02; p10 = p11; p11 = p12; p20 = p21; p21 = p22;
          }
        }
        const k = (o * ci + i) * 9;
        gW[k] += g0; gW[k + 1] += g1; gW[k + 2] += g2; gW[k + 3] += g3; gW[k + 4] += g4; gW[k + 5] += g5; gW[k + 6] += g6; gW[k + 7] += g7; gW[k + 8] += g8;
      }
    }
  }
  function transposed(Ly) { // für dX: W'[i][o][k] = W[o][i][8-k]
    const { ci, co, Wr } = Ly, Wt = new Float32Array(Wr.length);
    for (let o = 0; o < co; o++) for (let i = 0; i < ci; i++) for (let k = 0; k < 9; k++) Wt[(i * co + o) * 9 + k] = Wr[(o * ci + i) * 9 + 8 - k];
    return { n: Ly.n + 'ᵀ', ci: co, co: ci, Wr: Wt, b: new Float32Array(ci) };
  }
  function poolBack(D, c, hh, ww) {
    const X = T(c, hh, ww), x = X.d, d = D.d;
    for (let k = 0; k < c; k++) for (let r = 0; r < D.h; r++) {
      const q = k * D.pl + (r + 1) * D.s + 1, a = k * X.pl + (2 * r + 1) * X.s + 1, b = a + X.s;
      for (let j = 0; j < D.w; j++) { const v = 0.25 * d[q + j]; x[a + 2 * j] = v; x[a + 2 * j + 1] = v; x[b + 2 * j] = v; x[b + 2 * j + 1] = v; }
    }
    return X;
  }
  function upBack(D, c, th, tw) {
    const R = T(c, th, tw), r_ = R.d, d = D.d;
    for (let k = 0; k < c; k++) for (let r = 0; r < D.h; r++) {
      const q = k * D.pl + (r + 1) * D.s + 1, tq = k * R.pl + ((r >> 1) + 1) * R.s + 1;
      for (let j = 0; j < D.w; j++) r_[tq + (j >> 1)] += d[q + j];
    }
    return R;
  }
  function addInto(A, B) { const a = A.d, b = B.d; for (let i = 0; i < a.length; i++) a[i] += b[i]; }
  function trainBackward(M, tape, dOut, G) {
    const sl = M.arch.slope, dSkip = {}; let d = dOut; const Tcache = {};
    for (let i = tape.length - 1; i >= 0; i--) {
      const e = tape[i];
      if (e.op === 'conv') {
        if (e.act) lreluBack(d, e.Y, sl);
        convGrad(e.X, d, e.Ly, G[e.Ly.n]);
        if (i > 0) d = conv(d, Tcache[e.Ly.n] || (Tcache[e.Ly.n] = transposed(e.Ly)), null);
      } else if (e.op === 'up') { lreluBack(d, e.Y, sl); dSkip[e.l] = d; d = upBack(d, e.tc, e.th, e.tw); }
      else if (e.op === 'skip') addInto(d, dSkip[e.l]);
      else if (e.op === 'pool') d = poolBack(d, e.c, e.hh, e.ww);
    }
  }
  function zeroGrads(M) { const G = {}; for (const Ly of M.list) G[Ly.n] = { W: new Float32Array(Ly.Wr.length), b: new Float32Array(Ly.co) }; return G; }
  function adam(M, G, st, lr, clip = 1) {
    if (!st.m) { st.t = 0; st.m = {}; st.v = {}; for (const Ly of M.list) { st.m[Ly.n] = [new Float32Array(Ly.Wr.length), new Float32Array(Ly.co)]; st.v[Ly.n] = [new Float32Array(Ly.Wr.length), new Float32Array(Ly.co)]; } }
    let g2 = 0; for (const Ly of M.list) { for (const v of G[Ly.n].W) g2 += v * v; for (const v of G[Ly.n].b) g2 += v * v; }
    const gn = Math.sqrt(g2), sc = Math.min(1, clip / (gn + 1e-12)); st.t++;
    const b1 = 0.9, b2 = 0.999, a = lr * Math.sqrt(1 - Math.pow(b2, st.t)) / (1 - Math.pow(b1, st.t));
    for (const Ly of M.list) {
      const P = [Ly.Wr, Ly.b], Gs = [G[Ly.n].W, G[Ly.n].b];
      for (let q = 0; q < 2; q++) {
        const p = P[q], g = Gs[q], m = st.m[Ly.n][q], v = st.v[Ly.n][q];
        for (let i = 0; i < p.length; i++) { const gi = g[i] * sc; m[i] = b1 * m[i] + (1 - b1) * gi; v[i] = b2 * v[i] + (1 - b2) * gi * gi; p[i] -= a * m[i] / (Math.sqrt(v[i]) + 1e-8); }
      }
    }
    return gn;
  }
  // Verlust (Charbonnier ≈ L1 oder L2) mit optionaler Gewichtsmaske (h*w); liefert Gradient-Tensor
  function lossGrad(Y, tgt, wmap, kind, norm) {
    const D = T(Y.c, Y.h, Y.w), n = Y.h * Y.w; let L = 0; const eps2 = 1e-4;
    for (let c = 0; c < Y.c; c++) for (let r = 0; r < Y.h; r++) for (let j = 0; j < Y.w; j++) {
      const q = c * Y.pl + (r + 1) * Y.s + j + 1, wt = wmap ? wmap[r * Y.w + j] : 1;
      if (!wt) continue;
      const df = Y.d[q] - tgt[(c * Y.h + r) * Y.w + j];
      if (kind === 'l2') { L += wt * df * df; D.d[q] = 2 * wt * df / norm; }
      else { const cb = Math.sqrt(df * df + eps2); L += wt * cb; D.d[q] = wt * df / cb / norm; }
    }
    return { L: L / norm, D };
  }

  // ---------- Statistik (wie Sidera noiseSigma) für Trainingsproben ----------
  function noiseSig(a, w, h) {
    const tmp = new Float32Array(w * h), sm = new Float32Array(w * h), mi = (i, n) => i < 0 ? -i : i >= n ? 2 * n - 2 - i : i;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w; tmp[o + x] = 0.375 * a[o + x] + 0.25 * (a[o + mi(x - 1, w)] + a[o + mi(x + 1, w)]) + 0.0625 * (a[o + mi(x - 2, w)] + a[o + mi(x + 2, w)]); }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) sm[y * w + x] = 0.375 * tmp[y * w + x] + 0.25 * (tmp[mi(y - 1, h) * w + x] + tmp[mi(y + 1, h) * w + x]) + 0.0625 * (tmp[mi(y - 2, h) * w + x] + tmp[mi(y + 2, h) * w + x]);
    let s1 = 0, s2 = 0; const n = w * h; for (let i = 0; i < n; i++) { const d = a[i] - sm[i]; tmp[i] = d; s1 += d; s2 += d * d; }
    let sig = Math.sqrt(Math.max(0, s2 / n - (s1 / n) ** 2));
    for (let it = 0; it < 6; it++) {
      const lim = 3 * sig; let a1 = 0, a2 = 0, c = 0;
      for (let i = 0; i < n; i++) { const v = tmp[i]; if (v < lim && v > -lim) { a1 += v; a2 += v * v; c++; } }
      if (c < 10) break; const m = a1 / c, ns = Math.sqrt(Math.max(0, a2 / c - m * m)) / 0.9866;
      if (Math.abs(ns - sig) < 1e-6 * sig) { sig = ns; break; } sig = ns;
    }
    return sig / 0.8907;
  }

  return { KZ, T, fromPlanar, toPlanar, decodeFlat, encodeFlat, build, flatten, forward, infer, trainForward, trainBackward, zeroGrads, adam, lossGrad, noiseSig, conv, pool, upAdd };
}
const NN = nnCore(() => rsKernel());

// Echte Sterne für das Caelum-Training: kleine Ausschnitte um erkannte Sterne. Örtlicher Hintergrund = Median eines Rings,
// Größe und Gewicht aus dem radialen Median-Profil des Sterns (robust gegen Nebel und Nachbarsterne), Rand weich ausgeblendet.
// Ausschnitte mit unruhigem Ring (Nebelkanten) werden verworfen. Gibt bis zu max Ausschnitte mit verteilter Helligkeit zurück.
function aiStarStamps(img, max = 400) {
  const w = img.w, h = img.h, C = Math.min(3, img.nc), L = luminanceOf(img), sig = Math.max(1e-5, noiseSigma(L, w, h)), RM = 44;
  const list = detectStars(L, w, h, { sensitivity: 6, maxStars: 8000, noise: sig, minFWHM: 0.8, maxFWHM: 30, maxEcc: 0.85, border: RM + 4 });
  const ringStats = (cx, cy, r0, r1, ch) => { const v = []; for (let y = -r1; y <= r1; y++) for (let x = -r1; x <= r1; x++) { const r = Math.sqrt(x * x + y * y); if (r >= r0 && r <= r1) v.push(ch[(cy + y) * w + cx + x]); } const a = Float32Array.from(v), m = medianOf(a); return { m, s: 1.4826 * madOf(a, m) }; };
  const profile = (cx, cy, bg, R) => { const bins = Array.from({ length: R + 1 }, () => []); for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const r = Math.round(Math.sqrt(x * x + y * y)); if (r <= R) bins[r].push(L[(cy + y) * w + cx + x] - bg); } return bins.map(b => b.length ? medianOf(Float32Array.from(b)) : 0); };
  const out = [];
  for (const s of list) {
    const A = Math.max(0, s.peak - s.bg); if (A < 8 * sig) continue;
    const cx = Math.round(s.x), cy = Math.round(s.y);
    if (cx - RM - 4 < 0 || cy - RM - 4 < 0 || cx + RM + 4 >= w || cy + RM + 4 >= h) continue;
    // 1. Schätzung mit weitem Ring, dann Radius aus dem Profil, dann Ring direkt außerhalb des Sterns
    let rg = ringStats(cx, cy, RM, RM + 3, L), pr = profile(cx, cy, rg.m, RM), lim = Math.max(1.5 * Math.max(rg.s, sig), 0.01 * A);
    let R = 4; while (R < RM && pr[R] > lim) R++;
    R = Math.min(RM, R + 2);
    rg = ringStats(cx, cy, R, R + 3, L);
    const rs = Math.max(rg.s, sig);
    if (rs > Math.max(3 * sig, 0.04 * A)) continue; // Ring liegt auf Nebelstruktur oder anderen Sternen
    pr = profile(cx, cy, rg.m, R);
    if (!(pr[0] > 6 * rs)) continue;
    const bg = []; for (let c = 0; c < C; c++) bg.push(ringStats(cx, cy, R, R + 3, img.ch[c]).m);
    const D = 2 * R + 1, d = Array.from({ length: C }, () => new Float32Array(D * D)), lum = new Float32Array(D * D);
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) {
      const r = Math.sqrt(x * x + y * y); if (r > R) continue;
      const k = (y + R) * D + x + R, i = (cy + y) * w + cx + x, ri = Math.min(R, Math.round(r));
      const tp = r < 0.7 * R ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (r - 0.7 * R) / (0.3 * R)), ws = tp * clamp01((pr[ri] - 0.5 * rs) / (1.5 * rs));
      let l = 0; for (let c = 0; c < C; c++) { const v = Math.max(0, (img.ch[c][i] - bg[c]) * ws); d[c][k] = v; l += (C === 1 ? 1 : LUMW[c]) * v; }
      lum[k] = l;
    }
    out.push({ r: R, d, lum, a: A });
  }
  if (out.length <= max) return out;
  out.sort((p, q) => p.a - q.a);
  return Array.from({ length: max }, (_, k) => out[Math.floor(k * out.length / max)]);
}

// =====================================================================
//  Trainingsdaten im Worker (aus Ausschnitten, die der Hauptthread schickt)
// =====================================================================
function nnTrainWorkerMain() {
  let rsK = null; // Rust-Kern, falls der Hauptthread ihn mitschickt
  const NN = nnCore(() => rsK);
  let stopReq = false, rngState = 1234567;
  const rnd = () => { rngState ^= rngState << 13; rngState ^= rngState >>> 17; rngState ^= rngState << 5; return ((rngState >>> 0) % 1e9) / 1e9; };
  const gauss = () => { let u = 0, v = 0; while (u === 0) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
  const asinhZ = (v, m, s) => Math.asinh((v - m) / (NN.KZ * s));
  const AI_SHAPE_K = 4; // Skalierung der Formebenen von Acies (wie aiShapePlanes)
  // Ausschnitt-Hilfen: crops = [{c, h, w, d: [Float32Array je Kanal...]}]
  function sub(cr, x0, y0, P, ch) { const o = new Float32Array(P * P), a = cr.d[ch]; for (let y = 0; y < P; y++) o.set(a.subarray((y0 + y) * cr.w + x0, (y0 + y) * cr.w + x0 + P), y * P); return o; }
  function aug(arrs, P) { // gleiche Drehung/Spiegelung für alle
    const k = Math.floor(rnd() * 4), fl = rnd() < 0.5;
    return arrs.map(a => {
      const o = new Float32Array(P * P);
      for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
        let sx = fl ? P - 1 - x : x, sy = y;
        for (let r = 0; r < k; r++) { const t = sx; sx = P - 1 - sy; sy = t; }
        o[y * P + x] = a[sy * P + sx];
      }
      return o;
    });
  }
  function moffatStars(P, C, sig, mono) { // Sterne mit Halo, Beugungsspikes und hellen Einzelsternen (wie im Vortraining)
    const out = Array.from({ length: C }, () => new Float32Array(P * P));
    const f0 = Math.pow(10, Math.log10(1.1) + rnd() * (Math.log10(7) - Math.log10(1.1))), beta = 1.6 + 3.9 * rnd(), e = rnd() < 0.75 ? 0.1 * rnd() : 0.1 + 0.2 * rnd(), ang = Math.PI * rnd();
    const alpha = f0 / (2 * Math.sqrt(Math.pow(2, 1 / beta) - 1)), ca = Math.cos(ang), sa = Math.sin(ang);
    const spk = rnd() < 0.5 ? { th: Math.PI * rnd(), n: rnd() < 0.85 ? 2 : 3, cs: Math.pow(10, -2.3 + 1.15 * rnd()), l0: f0 * (0.7 + 1.8 * rnd()), p: 1 + 0.8 * rnd(), w: 0.35 + 0.55 * rnd() } : null;
    const halo = rnd() < 0.5, hk = 2 + 4 * rnd(), hh = Math.pow(10, -2.5 + 1.2 * rnd());
    const list = [], n = 1 + Math.floor(Math.pow(10, 0.3 + 2.0 * rnd()) * (P / 128) ** 2);
    for (let s = 0; s < n; s++) list.push([rnd() * P, rnd() * P, sig * Math.pow(10, 0.45 + 3.4 * Math.pow(rnd(), 1.8))]);
    if (rnd() < 0.6) for (let s = 0, m = 1 + Math.floor(rnd() * 2); s < m; s++) list.push([P * (0.1 + 0.8 * rnd()), P * (0.1 + 0.8 * rnd()), sig * Math.pow(10, 3 + 1.5 * rnd())]);
    for (const [cx, cy, A] of list) {
      let R = alpha * Math.sqrt(Math.max(0, Math.pow(A / (0.25 * sig), 1 / beta) - 1)) + 3;
      const sp = spk && A > 40 * sig ? spk : null;
      if (sp) R = Math.max(R, sp.l0 * (Math.pow(A * sp.cs / (0.25 * sig), 1 / sp.p) - 1));
      if (halo && A > 100 * sig) R = Math.max(R, hk * f0 * Math.sqrt(Math.max(0, Math.pow(A * hh / (0.25 * sig), 2 / 3) - 1)));
      R = Math.min(110, R);
      let col = [1, 1, 1];
      if (!mono) { const T_ = Math.pow(10, 3.48 + rnd() * 0.7), lam = [0.65, 0.55, 0.45], bb = lam.map(l => 1 / (l ** 5 * (Math.exp(14388 / (l * T_)) - 1))); col = bb.map(v => v / bb[1]); }
      for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(P - 1, Math.ceil(cy + R)); y++) for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(P - 1, Math.ceil(cx + R)); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, rr = Math.hypot(dx, dy); if (rr > R) continue;
        const u = (dx * ca + dy * sa) / (1 + e), v = (-dx * sa + dy * ca) * (1 + e), r2 = u * u + v * v;
        let val = Math.pow(1 + r2 / (alpha * alpha), -beta);
        if (halo && A > 100 * sig) val += hh * Math.pow(1 + r2 / (hk * f0) ** 2, -1.5);
        if (sp) for (let k = 0; k < sp.n; k++) { const t = sp.th + k * Math.PI / sp.n, pu = dx * Math.cos(t) + dy * Math.sin(t), pv = -dx * Math.sin(t) + dy * Math.cos(t); val += sp.cs * Math.exp(-pv * pv / (2 * sp.w * sp.w)) / Math.pow(1 + Math.abs(pu) / sp.l0, sp.p); }
        val *= A * Math.min(1, Math.max(0, (R + 0.5 - rr) / (0.15 * R + 1)));
        for (let c = 0; c < C; c++) out[c][y * P + x] += val * col[Math.min(c, 2)];
      }
    }
    out.f0 = f0;
    return out;
  }
  // Echte Sterne (aus Aufnahmen ausgeschnitten, siehe aiStarStamps) zufällig gedreht/gespiegelt und leicht skaliert einsetzen
  function realStars(P, C, stamps, mono) {
    const out = Array.from({ length: C }, () => new Float32Array(P * P)), n = 1 + Math.floor(Math.pow(10, 0.2 + 1.5 * rnd()) * (P / 128) ** 2);
    for (let k = 0; k < n; k++) {
      const sp = stamps[Math.floor(rnd() * stamps.length)], R = sp.r, D = 2 * R + 1, cx = Math.floor(rnd() * P), cy = Math.floor(rnd() * P), g = 0.7 + 0.6 * rnd(), rot = Math.floor(rnd() * 4), fl = rnd() < 0.5;
      for (let y = -R; y <= R; y++) {
        const py = cy + y; if (py < 0 || py >= P) continue;
        for (let x = -R; x <= R; x++) {
          const px = cx + x; if (px < 0 || px >= P) continue;
          let sx = fl ? -x : x, sy = y; for (let r = 0; r < rot; r++) { const t = sx; sx = -sy; sy = t; }
          const si = (sy + R) * D + sx + R;
          for (let c = 0; c < C; c++) out[c][py * P + px] += g * (mono ? sp.lum[si] : sp.d[Math.min(c, sp.d.length - 1)][si]);
        }
      }
    }
    out.f0 = 2.5;
    return out;
  }
  // Kompakte Galaxien (elliptisches Sérsic-Profil, Kern deutlich breiter als die Sterne, ohne Spikes) gehören zum Hintergrund:
  // Caelum soll sie stehen lassen (z. B. M32 und M110 neben M31 oder kleine Hintergrundgalaxien). f0: FWHM der Sterne der Probe.
  function synthGalaxies(P, C, sig, mono, f0) {
    const out = Array.from({ length: C }, () => new Float32Array(P * P)), m = rnd() < 0.3 ? 2 : 1;
    for (let g = 0; g < m; g++) {
      const n = 0.6 + 3.4 * rnd(), bn = 2 * n - 1 / 3 + 0.009876 / n, q = 0.35 + 0.65 * rnd(), th = Math.PI * rnd(), ct = Math.cos(th), sn = Math.sin(th);
      // Halbwertsradius des Kerns 2,5–5,5 Stern-FWHM: deutlich ausgedehnter als ein Stern – auch als ein gesättigter heller Stern
      // (dessen Kern auf ~2 FWHM Radius abgeschnitten ist); sonst lernt das Netz, helle kompakte Sterne stehen zu lassen
      const core = Math.max(3, f0 * (2.5 + 3 * rnd())), re = core * (1.5 + 6 * rnd());
      const prof = (r, rc) => Math.exp(-bn * (Math.pow(Math.hypot(r, rc) / re, 1 / n) - Math.pow(rc / re, 1 / n)));
      let lo = 0, hi = 4 * core; // Kernglättung rc: Profil fällt bei r = core auf die Hälfte
      for (let it = 0; it < 30; it++) { const rc = 0.5 * (lo + hi); if (prof(core, rc) < 0.5) lo = rc; else hi = rc; }
      const rc = 0.5 * (lo + hi), A = Math.min(0.6, sig * Math.pow(10, 0.9 + 2.4 * rnd())), cx = P * (0.1 + 0.8 * rnd()), cy = P * (0.1 + 0.8 * rnd());
      let R = core; while (R < 1.5 * P && A * prof(R, rc) > 0.25 * sig) R *= 1.15;
      const col = mono ? [1, 1, 1] : rnd() < 0.7 ? [1, 0.8 + 0.15 * rnd(), 0.5 + 0.35 * rnd()] : [0.75 + 0.2 * rnd(), 0.9, 1];
      for (let y = Math.max(0, Math.floor(cy - R)); y <= Math.min(P - 1, Math.ceil(cy + R)); y++) for (let x = Math.max(0, Math.floor(cx - R)); x <= Math.min(P - 1, Math.ceil(cx + R)); x++) {
        const dx = x + 0.5 - cx, dy = y + 0.5 - cy, u = dx * ct + dy * sn, v = (-dx * sn + dy * ct) / q, r = Math.hypot(u, v); if (r > R) continue;
        const val = A * prof(r, rc) * Math.min(1, (R - r) / (0.15 * R + 1));
        for (let c = 0; c < C; c++) out[c][y * P + x] += val * col[Math.min(c, 2)];
      }
    }
    return out;
  }
  function blurKernel(f) {
    const R = Math.max(1, Math.ceil(f * 2.6) + 1), n = 2 * R + 1, k = new Float32Array(n * n), beta = 2 + 6 * rnd(), e = 0.15 * rnd(), ang = Math.PI * rnd();
    const alpha = f / (2 * Math.sqrt(Math.pow(2, 1 / beta) - 1)), ca = Math.cos(ang), sa = Math.sin(ang); let s = 0;
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const u = (x * ca + y * sa) / (1 + e), v = (-x * sa + y * ca) * (1 + e), val = Math.pow(1 + (u * u + v * v) / (alpha * alpha), -beta); k[(y + R) * n + x + R] = val; s += val; }
    for (let i = 0; i < k.length; i++) k[i] /= s;
    return { k, R, n, e, ang };
  }
  // Bildfehler-PSF als Spotdiagramm: Strahlablage = Gradient einer Zernike-Wellenfront (Defokus, Astigmatismus, Koma, Trefoil,
  // sphärische Aberration, sekundärer Astigmatismus; Pupille optional mit Mittenabschattung), dazu Nachführfehler (Drift,
  // periodischer Fehler, Zittern), gefaltet mit Seeing (Moffat). fk: Ziel-Unschärfe des Kerns, fsrc: PSF der Vorlage.
  // Liefert den Kern und die effektive FWHM des Gesamtbilds (Fläche über halbem Maximum – entspricht sqrt(fx·fy) der Sternmessung).
  const ZERN = [
    [0.35, [(x, y) => 2 * (x * x + y * y) - 1]], // Defokus
    [0.45, [(x, y) => x * x - y * y, (x, y) => 2 * x * y]], // Astigmatismus
    [0.5, [(x, y) => (3 * (x * x + y * y) - 2) * x, (x, y) => (3 * (x * x + y * y) - 2) * y]], // Koma
    [0.2, [(x, y) => x * x * x - 3 * x * y * y, (x, y) => 3 * x * x * y - y * y * y]], // Trefoil
    [0.2, [(x, y) => { const r = x * x + y * y; return 6 * r * r - 6 * r + 1; }]], // sphärisch
    [0.1, [(x, y) => (4 * (x * x + y * y) - 3) * (x * x - y * y), (x, y) => (4 * (x * x + y * y) - 3) * 2 * x * y]] // sek. Astigmatismus
  ];
  function aberrRays(geo, pm = 0.3) { // Strahlablagen (px), Schwerpunkt 0, RMS-Radius ≈ 0,6·geo (wie eine Gauß-PSF mit FWHM geo)
    const terms = []; let any = false;
    for (const [p, fs] of ZERN) if (rnd() < p) { any = true; const a = 0.2 + 0.8 * rnd(); for (const f of fs) terms.push([f, a * gauss()]); }
    if (!any) for (const f of ZERN[1 + Math.floor(rnd() * 2)][1]) terms.push([f, gauss()]);
    const eps = rnd() < 0.5 ? 0.2 + 0.25 * rnd() : 0, G = 20, jx = rnd(), jy = rnd(), ax = [], ay = [], e = 1e-3;
    const W = (x, y) => { let s = 0; for (const [f, c] of terms) s += c * f(x, y); return s; };
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = -1 + 2 * (i + jx) / G, y = -1 + 2 * (j + jy) / G, r2 = x * x + y * y;
      if (r2 > 1 || r2 < eps * eps) continue;
      ax.push((W(x + e, y) - W(x - e, y)) / (2 * e)); ay.push((W(x, y + e) - W(x, y - e)) / (2 * e));
    }
    const N = ax.length, norm = a => { let m = 0; for (const v of a) m += v; m /= N; for (let i = 0; i < N; i++) a[i] -= m; };
    let mx = null, my = null, mode = rnd() < pm ? Math.floor(rnd() * 3) : -1;
    if (mode >= 0) { // Nachführfehler entlang einer Richtung (Zeitpunkte gleichmäßig, zufällig den Pupillenpunkten zugeordnet)
      const th = Math.PI * rnd(), ord = Array.from({ length: N }, (_, i) => i), ph = 2 * Math.PI * rnd(); mx = new Array(N); my = new Array(N);
      for (let i = N - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)), t = ord[i]; ord[i] = ord[j]; ord[j] = t; }
      let wx = 0, wy = 0; const walk = [];
      if (mode === 2) for (let i = 0; i < N; i++) { wx = 0.97 * wx + gauss(); wy = 0.97 * wy + 0.4 * gauss(); walk.push([wx, wy]); }
      for (let i = 0; i < N; i++) {
        const t = (ord[i] + 0.5) / N, u = mode === 0 ? t - 0.5 : mode === 1 ? Math.sin(2 * Math.PI * t + ph) : walk[ord[i]][0], v = mode === 2 ? walk[ord[i]][1] : 0;
        mx[i] = u * Math.cos(th) - v * Math.sin(th); my[i] = u * Math.sin(th) + v * Math.cos(th);
      }
      norm(mx); norm(my);
    }
    norm(ax); norm(ay);
    const rms = (a, b) => { let s = 0; for (let i = 0; i < N; i++) s += a[i] * a[i] + b[i] * b[i]; return Math.sqrt(s / N) || 1; };
    const ra = rms(ax, ay), wm = mx ? 0.3 + 0.7 * rnd() : 0, wa = Math.sqrt(1 - wm * wm), rm = mx ? rms(mx, my) : 1, sc = 0.6 * geo;
    const X = new Float32Array(N), Y = new Float32Array(N);
    for (let i = 0; i < N; i++) { X[i] = sc * (wa * ax[i] / ra + (mx ? wm * mx[i] / rm : 0)); Y[i] = sc * (wa * ay[i] / ra + (mx ? wm * my[i] / rm : 0)); }
    return { X, Y, N };
  }
  function spotKernel(rays, f, beta, R, os = 1, x0 = -R, y0 = -R, nx = 2 * R + 1, ny = 2 * R + 1) { // Strahlen ⊗ Moffat(FWHM f)
    const alpha = f / (2 * Math.sqrt(Math.pow(2, 1 / beta) - 1)), a2 = alpha * alpha, out = new Float32Array(nx * ny), { X, Y, N } = rays;
    const r2max = (2 * R + 2) ** 2 * 2, dq = 0.01, lut = new Float32Array(Math.ceil(r2max / dq) + 2);
    for (let i = 0; i < lut.length; i++) lut[i] = Math.pow(1 + i * dq / a2, -beta);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const px = x0 + i / os, py = y0 + j / os; let s = 0;
      for (let q = 0; q < N; q++) { const dx = px - X[q], dy = py - Y[q], t = (dx * dx + dy * dy) / dq, k = t | 0; if (k < lut.length - 1) s += lut[k] + (t - k) * (lut[k + 1] - lut[k]); }
      out[j * nx + i] = s;
    }
    return out;
  }
  function aberrKernel(fk, fsrc, pm) { // pm: Anteil mit Nachführfehler
    const fsee = Math.max(0.7, fk * (0.3 + 0.55 * rnd())), geo = Math.sqrt(Math.max(0.3, fk * fk - fsee * fsee)), beta = 2.5 + 3.5 * rnd();
    const rays = aberrRays(geo, pm); let ext = 0;
    for (let i = 0; i < rays.N; i++) ext = Math.max(ext, Math.hypot(rays.X[i], rays.Y[i]));
    const R = Math.max(2, Math.min(24, Math.ceil(ext + 2.4 * fsee) + 1)), n = 2 * R + 1, k = spotKernel(rays, fsee, beta, R);
    let s = 0; for (let i = 0; i < k.length; i++) s += k[i]; for (let i = 0; i < k.length; i++) k[i] /= s;
    // effektive FWHM mit Vorlage-PSF: grob auf Pixeln, fein (4×) im Bereich über 30 % des Maximums
    const fm = Math.sqrt(fsee * fsee + fsrc * fsrc), cg = spotKernel(rays, fm, beta, R); let mx = 0;
    for (const v of cg) mx = Math.max(mx, v);
    let bx0 = R, bx1 = -R, by0 = R, by1 = -R;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) if (cg[j * n + i] >= 0.3 * mx) { bx0 = Math.min(bx0, i - R); bx1 = Math.max(bx1, i - R); by0 = Math.min(by0, j - R); by1 = Math.max(by1, j - R); }
    const os = 4, fx0 = bx0 - 1, fy0 = by0 - 1, fnx = (bx1 - bx0 + 2) * os + 1, fny = (by1 - by0 + 2) * os + 1, fg = spotKernel(rays, fm, beta, R, os, fx0, fy0, fnx, fny);
    let fmx = 0, cnt = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; for (const v of fg) fmx = Math.max(fmx, v);
    for (let j = 0; j < fny; j++) for (let i = 0; i < fnx; i++) if (fg[j * fnx + i] >= 0.5 * fmx) { const x = i / os, y = j / os; cnt++; sx += x; sy += y; sxx += x * x; syy += y * y; sxy += x * y; }
    // Form: Achsenverhältnis q und Richtung th der großen Achse (Momente der Halbwertsfläche)
    const cxx = sxx / cnt - (sx / cnt) ** 2, cyy = syy / cnt - (sy / cnt) ** 2, cxy = sxy / cnt - (sx / cnt) * (sy / cnt), tr = cxx + cyy, dd = Math.sqrt(Math.max(0, tr * tr / 4 - (cxx * cyy - cxy * cxy)));
    const q = Math.sqrt(Math.max(1e-6, tr / 2 - dd) / Math.max(1e-6, tr / 2 + dd)), th = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
    return { K: { k, R, n }, feff: 2 * Math.sqrt(cnt / (os * os) / Math.PI), q, th };
  }
  // Drizzle 2× simulieren: mehrere gegeneinander versetzte Bilder halber Auflösung, Tropfen der Größe 2·pf (linear, daher
  // Signal und Rauschen getrennt). Liefert {s, n}: gedrizzeltes Signal und gedrizzeltes Rauschen (Standardabweichung sig).
  function drizzle2x(a, Q, sig) {
    const K = 4 + Math.floor(rnd() * 6), pf = 0.7 + 0.3 * rnd(), H = (Q >> 1) + 1, acc = new Float32Array(Q * Q), accN = new Float32Array(Q * Q), wt = new Float32Array(Q * Q);
    const at = (x, y) => { x = Math.max(0, Math.min(Q - 1.001, x)); y = Math.max(0, Math.min(Q - 1.001, y)); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * Q + i; return (1 - v) * ((1 - u) * a[o] + u * a[o + 1]) + v * ((1 - u) * a[o + Q] + u * a[o + Q + 1]); };
    for (let f = 0; f < K; f++) {
      const ox = 2 * rnd() - 1, oy = 2 * rnd() - 1;
      for (let j = 0; j < H; j++) for (let i = 0; i < H; i++) {
        const cx = 2 * i + ox + 0.5, cy = 2 * j + oy + 0.5; // Mittelpunkt des groben Pixels in feinen Koordinaten
        const v = 0.25 * (at(cx - 0.5, cy - 0.5) + at(cx + 0.5, cy - 0.5) + at(cx - 0.5, cy + 0.5) + at(cx + 0.5, cy + 0.5)), nz = gauss();
        for (let y = Math.floor(cy + 0.5 - pf); y <= Math.floor(cy + 0.5 + pf); y++) {
          if (y < 0 || y >= Q) continue; const oyv = Math.min(y + 1, cy + 0.5 + pf) - Math.max(y, cy + 0.5 - pf); if (oyv <= 0) continue;
          for (let x = Math.floor(cx + 0.5 - pf); x <= Math.floor(cx + 0.5 + pf); x++) {
            if (x < 0 || x >= Q) continue; const oxv = Math.min(x + 1, cx + 0.5 + pf) - Math.max(x, cx + 0.5 - pf); if (oxv <= 0) continue;
            const wv = oxv * oyv, o = y * Q + x; acc[o] += wv * v; accN[o] += wv * nz; wt[o] += wv;
          }
        }
      }
    }
    let s2 = 0, nn = 0;
    for (let o = 0; o < Q * Q; o++) { if (wt[o] > 0.05) { acc[o] /= wt[o]; accN[o] /= wt[o]; s2 += accN[o] ** 2; nn++; } else { acc[o] = a[o]; accN[o] = NaN; } }
    const sc = sig / Math.sqrt(s2 / Math.max(1, nn) || 1);
    for (let o = 0; o < Q * Q; o++) accN[o] = Number.isNaN(accN[o]) ? sig * gauss() : accN[o] * sc;
    return { s: acc, n: accN, pf };
  }
  function convolve(a, w, h, K) { // spiegelnder Rand
    const o = new Float32Array(w * h), { k, R, n } = K, mi = (i, m) => i < 0 ? Math.min(m - 1, -i) : i >= m ? Math.max(0, 2 * m - 2 - i) : i;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let j = -R; j <= R; j++) { const yy = mi(y + j, h) * w, kr = (j + R) * n + R; for (let i = -R; i <= R; i++) s += k[kr + i] * a[yy + mi(x + i, w)]; } o[y * w + x] = s; }
    return o;
  }
  // Eine Trainingsprobe erzeugen: liefert {x: Float32Array cin*P*P, y: Float32Array cout*P*P, w: Float32Array|null}
  function sample(cfg, bank, P) {
    const mode = cfg.mode, cr = bank[Math.floor(rnd() * bank.length)], C = cfg.cin;
    const x0 = Math.floor(rnd() * (cr.w - (mode === 'ne2ne' ? 2 * P : mode === 'blur' ? 2 * P : P) + 1)), y0 = Math.floor(rnd() * (cr.h - (mode === 'ne2ne' || mode === 'blur' ? 2 * P : P) + 1));
    const m = cr.m, s = cr.s; // globale Normierung je Kanal
    if (mode === 'n2n' || mode === 'pair') {
      const A = [], B = [];
      for (let c = 0; c < C; c++) { A.push(sub(cr, x0, y0, P, cr.c === 1 ? 0 : c)); B.push(sub({ w: cr.w, d: cr.t }, x0, y0, P, cr.c === 1 ? 0 : c)); }
      let arrs = aug(A.concat(B), P); let a = arrs.slice(0, C), b = arrs.slice(C);
      if (mode === 'n2n' && rnd() < 0.5) [a, b] = [b, a];
      const X = new Float32Array(C * P * P), Y = new Float32Array(C * P * P);
      for (let c = 0; c < C; c++) { const cc = cr.c === 1 ? 0 : c; for (let i = 0; i < P * P; i++) { X[c * P * P + i] = asinhZ(a[c][i], m[cc], s[cc]); Y[c * P * P + i] = asinhZ(b[c][i], m[cc], s[cc]); } }
      return { x: X, y: Y };
    }
    if (mode === 'ne2ne') { // Neighbor2Neighbor: zwei Unterbilder aus je 2×2-Zellen
      const X = new Float32Array(C * P * P), Y = new Float32Array(C * P * P), sel = new Uint8Array(P * P * 2);
      for (let i = 0; i < P * P; i++) { const a = Math.floor(rnd() * 4); let b = Math.floor(rnd() * 3); if (b >= a) b++; sel[2 * i] = a; sel[2 * i + 1] = b; }
      for (let c = 0; c < C; c++) {
        const cc = cr.c === 1 ? 0 : c, src = cr.d[cc];
        for (let y = 0; y < P; y++) for (let x = 0; x < P; x++) {
          const i = y * P + x, pa = sel[2 * i], pb = sel[2 * i + 1];
          const va = src[(y0 + 2 * y + (pa >> 1)) * cr.w + x0 + 2 * x + (pa & 1)], vb = src[(y0 + 2 * y + (pb >> 1)) * cr.w + x0 + 2 * x + (pb & 1)];
          X[c * P * P + i] = asinhZ(va, m[cc], s[cc]); Y[c * P * P + i] = asinhZ(vb, m[cc], s[cc]);
        }
      }
      const r = aug([X, Y].flatMap(a => Array.from({ length: C }, (_, c) => a.subarray(c * P * P, (c + 1) * P * P))), P);
      const X2 = new Float32Array(C * P * P), Y2 = new Float32Array(C * P * P);
      for (let c = 0; c < C; c++) { X2.set(r[c], c * P * P); Y2.set(r[C + c], c * P * P); }
      return { x: X2, y: Y2 };
    }
    if (mode === 'synthnoise' || mode === 'synthstars') {
      const A = []; for (let c = 0; c < C; c++) A.push(sub(cr, x0, y0, P, cr.c === 1 ? 0 : c));
      const a = aug(A, P), mono = cr.c === 1;
      const X = new Float32Array(C * P * P), Y = new Float32Array(C * P * P);
      if (mode === 'synthnoise') {
        const k = 2 + 13 * rnd() ** 2, n0 = new Float32Array(P * P); for (let i = 0; i < P * P; i++) n0[i] = gauss();
        for (let c = 0; c < C; c++) {
          const cc = mono ? 0 : c, sa = k * s[cc], se = Math.sqrt(s[cc] ** 2 + sa ** 2);
          for (let i = 0; i < P * P; i++) { const v = a[c][i], nz = mono ? n0[i] : gauss(); X[c * P * P + i] = asinhZ(v + sa * nz, m[cc], se); Y[c * P * P + i] = asinhZ(v, m[cc], se); }
        }
      } else {
        let st = moffatStars(P, C, Math.max(...s), mono);
        if (cfg.stamps && cfg.stamps.length && rnd() < (cfg.realStars ?? 0.6)) { // echte Sternprofile, teils zusammen mit simulierten
          const rs = realStars(P, C, cfg.stamps, mono);
          if (rnd() < 0.3) for (let c = 0; c < C; c++) for (let i = 0; i < P * P; i++) rs[c][i] += st[c][i];
          st = rs;
        }
        const gal = cfg.galaxies && rnd() < cfg.galaxies ? synthGalaxies(P, C, Math.max(...s), mono, st.f0) : null;
        for (let c = 0; c < C; c++) { const cc = mono ? 0 : c; for (let i = 0; i < P * P; i++) { const v = gal ? Math.min(1, a[c][i] + gal[c][i]) : a[c][i]; X[c * P * P + i] = asinhZ(Math.min(1, v + st[c][i] + s[cc] * gauss() * Math.sqrt(Math.max(0, st[c][i]) / (30 * s[cc]))), m[cc], s[cc]); Y[c * P * P + i] = asinhZ(v, m[cc], s[cc]); } }
      }
      return { x: X, y: Y };
    }
    if (mode === 'blur') { // selbstüberwacht: 2×2-Binning als scharfe Vorlage, zufällige PSF als Eingabe
      const cc = Math.floor(rnd() * cr.c), src = cr.d[cc], Q = P + 16, sharp = new Float32Array(Q * Q);
      const xa = Math.min(x0, cr.w - 2 * Q), ya = Math.min(y0, cr.h - 2 * Q);
      if (xa < 0 || ya < 0) return null;
      for (let y = 0; y < Q; y++) for (let x = 0; x < Q; x++) { const o = (ya + 2 * y) * cr.w + xa + 2 * x; sharp[y * Q + x] = 0.25 * (src[o] + src[o + 1] + src[o + cr.w] + src[o + cr.w + 1]); }
      const fsrc = Math.max(0.6, (cr.f || cfg.fwhm) / 2), // cr.f: je Bild gemessene FWHM
        fin = Math.pow(10, Math.log10(Math.max(1.25, fsrc * 1.05)) + rnd() * (Math.log10(7) - Math.log10(Math.max(1.25, fsrc * 1.05)))), fk = Math.sqrt(Math.max(0, fin * fin - fsrc * fsrc));
      // Anteil cfg.aberr: Bildfehler-PSF (Koma, Astigmatismus, … , Nachführfehler) statt runder/leicht elliptischer Moffat-PSF
      // Form der Gesamt-PSF als FWHM entlang großer/kleiner Achse (fu, fv) und Richtung th
      let feff = fin, bl, fu = fin, fv = fin, th = 0;
      if (fk > 0.4 && rnd() < (cfg.aberr || 0)) { const ab = aberrKernel(fk, fsrc, cfg.motion ?? 0.3); bl = convolve(sharp, Q, Q, ab.K); feff = ab.feff; fu = feff / Math.sqrt(ab.q); fv = feff * Math.sqrt(ab.q); th = ab.th; }
      else if (fk > 0.4) { const K = blurKernel(fk); bl = convolve(sharp, Q, Q, K); fu = Math.hypot(fk * (1 + K.e), fsrc); fv = Math.hypot(fk / (1 + K.e), fsrc); th = K.ang; }
      else bl = sharp.slice();
      const tg = convolve(sharp, Q, Q, (() => { const R = 2, n = 5, k = new Float32Array(25); let t = 0; const sg = 0.9 / 2.3548; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const v = Math.exp(-(x * x + y * y) / (2 * sg * sg)); k[(y + R) * n + x + R] = v; t += v; } for (let i = 0; i < 25; i++) k[i] /= t; return { k, R, n }; })());
      const sb = s[cc] / 2, sa = Math.max(2.5 * sb, sb * (1 + 6 * rnd())), X = new Float32Array(C * P * P), Y = new Float32Array(P * P);
      const crop = (a, i) => { const y = Math.floor(i / P), x = i % P; return a[(y + 8) * Q + x + 8]; };
      const se = Math.sqrt(sb * sb + sa * sa);
      // Anteil cfg.drizzle: Drizzle-2×-Bild (Pixel- und Tropfenkasten erhöhen die effektive FWHM, Rauschen korreliert)
      let nzf = null;
      if (rnd() < (cfg.drizzle || 0)) { const dz = drizzle2x(bl, Q, sa), d2 = 5.545 * (1 + dz.pf * dz.pf) / 3; bl = dz.s; nzf = dz.n; feff = Math.sqrt(feff * feff + d2); fu = Math.sqrt(fu * fu + d2); fv = Math.sqrt(fv * fv + d2); }
      const cv = (Math.min(9, Math.max(1.25, feff * (0.92 + 0.16 * rnd()))) - 3) / 2; // gleiches Rauschen in Eingabe und Ziel: schärfen, nicht entrauschen
      // Formebenen (bei cin ≥ 4): Elongation 1 − fv/fu als Vektor (cos 2θ, sin 2θ), mit Messrauschen wie bei echten Sternen
      const el = Math.max(0, Math.min(0.6, (1 - fv / fu) * (1 + 0.15 * gauss()) + 0.02 * gauss())), ta = 2 * (th + 0.08 * gauss()), c2 = AI_SHAPE_K * el * Math.cos(ta), c3 = AI_SHAPE_K * el * Math.sin(ta);
      for (let i = 0; i < P * P; i++) {
        const nz = nzf ? crop(nzf, i) : sa * gauss(); X[i] = asinhZ(crop(bl, i) + nz, m[cc], se); Y[i] = asinhZ(crop(tg, i) + nz, m[cc], se); X[P * P + i] = cv;
        if (C >= 4) { X[2 * P * P + i] = c2; X[3 * P * P + i] = c3; }
      }
      return { x: X, y: Y };
    }
    throw new Error('Unbekannter Trainingsmodus: ' + mode);
  }
  async function train(d) {
    const M = NN.build(d.spec, d.flat), st = {}, cfg = d.cfg, P = cfg.patch, B = cfg.batch;
    rngState = (cfg.seed || 12345) >>> 0 || 1;
    let lossAvg = null; const t0 = Date.now();
    for (let step = 0; step < cfg.steps; step++) {
      if (stopReq) break;
      const G = NN.zeroGrads(M); let L = 0, nb = 0;
      for (let b = 0; b < B; b++) {
        const smp = sample(cfg, d.bank, P); if (!smp) continue;
        const X = NN.fromPlanar(smp.x, cfg.cin, P, P), { out, tape } = NN.trainForward(M, X);
        const r = NN.lossGrad(out, smp.y, smp.w || null, cfg.loss, B * P * P * cfg.cout);
        NN.trainBackward(M, tape, r.D, G); L += r.L; nb++;
      }
      if (!nb) continue;
      const lr = cfg.lr * Math.min(1, (step + 1) / 20) * (0.1 + 0.9 * 0.5 * (1 + Math.cos(Math.PI * step / cfg.steps)));
      NN.adam(M, G, st, lr);
      L = L * B / nb; lossAvg = lossAvg === null ? L : 0.9 * lossAvg + 0.1 * L;
      self.postMessage({ type: 'progress', step: step + 1, loss: L, avg: lossAvg, sec: (Date.now() - t0) / 1000 });
      if ((step + 1) % 25 === 0) self.postMessage({ type: 'weights', step: step + 1, flat: NN.flatten(M) });
      await new Promise(r => setTimeout(r, 0));
    }
    self.postMessage({ type: 'done', flat: NN.flatten(M), steps: st.t || 0, avg: lossAvg });
  }
  self.onmessage = e => {
    const d = e.data;
    if (d.cmd === 'stop') { stopReq = true; return; }
    if (d.rust && typeof rsCore === 'function') { try { rsK = rsCore(d.rust); } catch (err) { rsK = null; } }
    if (d.cmd === 'train') train(d).catch(err => self.postMessage({ type: 'error', message: err.message || String(err) }));
  };
}
