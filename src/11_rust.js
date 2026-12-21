// =====================================================================
//  Rust-Rechenkern (WebAssembly mit SIMD): Brücke zwischen den Pixelschleifen in JavaScript und der Bibliothek in rust/.
//  Die JS-Fassungen bleiben Referenz und Rückfall: Jede Funktion hier liefert undefined, wenn WebAssembly fehlt oder
//  gesperrt ist, der Speicher nicht reicht oder der Kern abbricht – der Aufrufer rechnet dann in JavaScript.
//  rsCore() ist in sich geschlossen und wird (wie nnCore/tgvCore) als Quelltext in Worker kopiert.
//  Die Binärdatei steht in 12_rust_wasm.js und wird von tools/build_rust.py erzeugt.
// =====================================================================
function rsCore(mod) {
  const ABI = 1, KEEP = 128 << 20; // nach großen Bildern den Speicher freigeben (WebAssembly-Speicher schrumpft nie)
  let inst = null, idle = 0, fails = 0;
  const get = () => {
    if (!inst) { inst = new WebAssembly.Instance(mod, {}).exports; if (inst.rs_abi() !== ABI) throw new Error('Rust-Kern: falsche Version'); }
    return inst;
  };
  get(); // unpassende Binärdatei sofort melden
  const release = () => {
    if (idle || !inst || inst.memory.buffer.byteLength <= KEEP) return;
    idle = setTimeout(() => { idle = 0; inst = null; }, 1500);
    if (idle && typeof idle === 'object' && idle.unref) idle.unref(); // Node: Prozess nicht offen halten
  };
  // Führt fn(X, S) aus. S reserviert Speicher, kopiert hinein (put) und heraus (get/into); am Ende wird alles freigegeben.
  function scope(fn, X = null) {
    if (fails > 2) return undefined;
    if (idle) { clearTimeout(idle); idle = 0; }
    const al = [];
    try {
      X = X || get();
      const S = {
        alloc(bytes) { const p = X.rs_alloc(bytes) >>> 0; if (!p) throw new RangeError('Speicher'); al.push([p, bytes]); return p; },
        put(a) { const p = S.alloc(a.byteLength); new a.constructor(X.memory.buffer, p, a.length).set(a); return p; },
        f32(n) { return S.alloc(4 * n); },
        view(p, n, C = Float32Array) { return new C(X.memory.buffer, p, n); },
        get(p, n, C = Float32Array) { return new C(X.memory.buffer, p, n).slice(); }
      };
      return fn(X, S);
    } catch (e) {
      // Trap oder Speichermangel: Instanz verwerfen (ihr Zustand ist unbestimmt). Nur echte Abstürze zählen als Fehler.
      if (X === inst) inst = null;
      al.length = 0;
      if (!(e instanceof RangeError)) { fails++; if (typeof console !== 'undefined') console.warn('Rust-Kern:', e.message || e, '– JavaScript übernimmt'); }
      return undefined;
    } finally { for (const [p, n] of al) X.rs_free(p, n); release(); }
  }
  const F = a => (a instanceof Float32Array ? a : null);
  const out1 = (src, n, f) => (F(src) && src.length === n && n > 0 ? scope((X, S) => { const p = S.put(src), o = S.f32(n); f(X, S, p, o); return S.get(o, n); }) : undefined);

  // ---------- Filter ----------
  const convolveSep = (src, w, h, kx, ky) => (F(kx) && F(ky) && kx.length & 1 && ky.length & 1 ? out1(src, w * h, (X, S, p, o) => X.rs_convolve_sep(p, w, h, S.put(kx), kx.length, S.put(ky), ky.length, o)) : undefined);
  const box3 = (src, w, h, r) => (F(src) && src.length === w * h && src.length ? scope((X, S) => { const p = S.put(src), q = S.f32(w * h); X.rs_box3(p, q, w, h, r[0], r[1], r[2]); return S.get(p, w * h); }) : undefined);
  const box1D = (src, dst, w, h, r, horiz) => (F(src) && F(dst) && src.length === w * h && dst.length === w * h && src.length ? scope((X, S) => { const p = S.put(src), o = S.f32(w * h); X.rs_box1d(p, o, w, h, r, horiz ? 1 : 0); dst.set(S.view(o, w * h)); return true; }) : undefined);
  const b3 = (src, w, h, s, dst) => (F(src) && src.length === w * h && src.length ? scope((X, S) => {
    const p = S.put(src), o = S.f32(w * h), t = S.f32(w * h); X.rs_b3(p, w, h, s, o, t);
    if (dst) { dst.set(S.view(o, w * h)); return dst; } return S.get(o, w * h);
  }) : undefined);
  const convolve2D = (src, w, h, k, kw, kh) => (F(k) && k.length === kw * kh ? out1(src, w * h, (X, S, p, o) => X.rs_convolve2d(p, w, h, S.put(k), kw, kh, o)) : undefined);
  const resampleArea = (src, w, h, nw, nh) => (F(src) && src.length === w * h && src.length && nw > 0 && nh > 0 ? scope((X, S) => { const p = S.put(src), o = S.f32(nw * nh); X.rs_resample_area(p, w, h, nw, nh, o); return S.get(o, nw * nh); }) : undefined);
  const morph = (src, w, h, isMax, spans, r) => out1(src, w * h, (X, S, p, o) => X.rs_morph(p, w, h, isMax ? 1 : 0, spans ? 0 : 1, r, S.put(Int32Array.from(spans || [0])), o));
  const rank = (src, w, h, spans, r, k) => out1(src, w * h, (X, S, p, o) => X.rs_rank(p, w, h, r, S.put(Int32Array.from(spans)), k, o));

  // Affine Abbildung in Zeilenbändern (zwischen den Bändern kann der Aufrufer Fortschritt melden und abbrechen)
  function warp(chs, w, h, T, ow, oh, mode, fill) {
    const m = { bilinear: 1, bicubic: 2, lanczos3: 3 }[mode], np = w * h, nc = chs.length;
    if (!m || !nc || !np || chs.some(c => !F(c) || c.length !== np) || T.some(v => !isFinite(v))) return undefined;
    let X, p = 0;
    const open = scope(I => { p = I.rs_alloc(4 * np * nc) >>> 0; if (!p) throw new RangeError('Speicher'); chs.forEach((c, i) => new Float32Array(I.memory.buffer, p + 4 * np * i, np).set(c)); X = I; return true; });
    if (!open) return undefined;
    return {
      rows(y0, y1, dst) {
        const n = (y1 - y0) * ow;
        return scope((I, S) => { const t = S.put(Float64Array.from(T)), o = S.f32(n * nc); I.rs_warp(p, w, h, nc, t, ow, y0, y1, m, fill, o); for (let c = 0; c < nc; c++) dst[c].set(S.view(o + 4 * n * c, n), y0 * ow); return true; }, X);
      },
      close() { try { X.rs_free(p, 4 * np * nc); } catch (e) { /* */ } release(); }
    };
  }

  // ---------- Schwere Verfahren ----------
  function fft2(re, im, W, H, inv) {
    const n = W * H, pow2 = v => v > 0 && (v & (v - 1)) === 0;
    if (!(re instanceof Float64Array) || !(im instanceof Float64Array) || re.length !== n || im.length !== n || !pow2(W) || !pow2(H)) return undefined;
    return scope((X, S) => {
      const wr = [], wi = []; for (let len = 2; len <= Math.max(W, H, 2); len <<= 1) { const a = 2 * Math.PI / len * (inv ? 1 : -1); wr.push(Math.cos(a)); wi.push(Math.sin(a)); }
      const c = S.put(Float64Array.from(wr)), s = S.put(Float64Array.from(wi)), p = S.put(re), q = S.put(im);
      X.rs_fft2(p, q, W, H, c, s, inv ? 1 : 0);
      re.set(S.view(p, n, Float64Array)); im.set(S.view(q, n, Float64Array)); return true;
    });
  }
  const poissonVCycle = (u, f, w, h) => (F(u) && F(f) && u.length === w * h && f.length === w * h && u.length ? scope((X, S) => { const p = S.put(u); X.rs_poisson_vcycle(p, S.put(f), w, h); u.set(S.view(p, w * h)); return true; }) : undefined);
  const tgv = (f, w, h, lam, a1, a0, iters) => out1(f, w * h, (X, S, p, o) => {
    if (typeof lam !== 'number' && lam.length !== w * h) throw new RangeError('lam');
    X.rs_tgv(p, w, h, typeof lam === 'number' ? S.put(new Float32Array(w * h).fill(lam)) : S.put(lam), a1, a0, iters, o);
  });
  // Pixel p0..p0+m der Integration; o = Optionen von integrateImages, cnt = [niedrig, hoch, Bereich] wird erhöht
  const ALG = ['none', 'minmax', 'percentile', 'sigma', 'winsorized', 'linearfit'], COMB = ['average', 'median', 'min', 'max'];
  function integrate(srcs, p0, m, A, B, W, o, d, rl, rh, cnt) {
    const N = srcs.length, alg = ALG.indexOf(o.rejection), comb = Math.max(0, COMB.indexOf(o.combine));
    if (alg < 0 || o.minmaxLow < 0 || o.minmaxHigh < 0 || srcs.some(s => !F(s))) return undefined;
    return scope((X, S) => {
      const s = S.f32(N * m), v = S.view(s, N * m);
      for (let k = 0; k < N; k++) v.set(srcs[k].subarray(p0, p0 + m), k * m);
      const par = [alg, comb, o.sigmaLow, o.sigmaHigh, o.minmaxLow | 0, o.minmaxHigh | 0, o.pctLow, o.pctHigh, o.clipLow ? 1 : 0, o.rangeLow, o.clipHigh ? 1 : 0, o.rangeHigh];
      const F64 = a => S.put(Float64Array.from(a)), a = F64(A), b = F64(B), w = F64(W), pr = F64(par), c = F64(cnt), out = S.f32(m), l = rl ? S.f32(m) : 0, h = rh ? S.f32(m) : 0;
      X.rs_integrate(s, N, m, a, b, w, pr, out, l, h, c);
      d.set(S.view(out, m), p0); if (rl) rl.set(S.view(l, m), p0); if (rh) rh.set(S.view(h, m), p0);
      const r = S.view(c, 3, Float64Array); cnt[0] = r[0]; cnt[1] = r[1]; cnt[2] = r[2];
      return true;
    });
  }
  // Ausrichtungspunkte: liefert je Punkt { dx, dy, edge, score }
  function matchAPs(ref, cur, W, aps, half, R) {
    const n = ref.length, H = n / W;
    if (!F(ref) || !F(cur) || cur.length !== n || !aps.length || aps.some(a => a.x - half - R < 1 || a.y - half - R < 1 || a.x + half + R >= W || a.y + half + R >= H)) return undefined;
    return scope((X, S) => {
      const r = S.put(ref), c = S.put(cur), p = S.put(Int32Array.from(aps.flatMap(a => [a.x, a.y]))), o = S.alloc(32 * aps.length);
      X.rs_match_aps(r, c, W, H, p, aps.length, half, R, o);
      const v = S.view(o, 4 * aps.length, Float64Array); return aps.map((_, i) => ({ dx: v[4 * i], dy: v[4 * i + 1], edge: v[4 * i + 2] === 1, score: v[4 * i + 3] }));
    });
  }
  // Median je elliptischem Ring (aiEllProfile): nur der benötigte Ausschnitt wird kopiert
  function ellProfile(src, w, h, cx, cy, K, st, cs, sn, iq) {
    if (!F(src) || src.length !== w * h) return undefined;
    const lim = (c, n) => { let a = c - K, b = c + K; if (a < 0) a += Math.ceil(-a / st) * st; b = Math.min(n - 1, b); return a > b ? null : [a, Math.floor((b - a) / st) + 1]; };
    const X0 = lim(Math.round(cx), w), Y0 = lim(Math.round(cy), h); if (!X0 || !Y0) return undefined;
    return scope((X, S) => {
      const [x0, ww] = X0, [y0, wh] = Y0, p = S.f32(ww * wh), v = S.view(p, ww * wh);
      for (let y = 0; y < wh; y++) { const o = (y0 + y * st) * w + x0; if (st === 1) v.set(src.subarray(o, o + ww), y * ww); else for (let x = 0; x < ww; x++) v[y * ww + x] = src[o + x * st]; }
      const o = S.f32(K + 1); X.rs_ell_profile(p, ww, wh, x0, y0, st, cx, cy, cs, sn, iq, K + 1, o); return S.get(o, K + 1);
    });
  }

  // ---------- Neuronales Netz ----------
  const nets = new WeakMap(); // Modell → { X, p }
  function netOf(M, X, S) {
    const c = nets.get(M); if (c && c.X === X) return c.p;
    const A = M.arch, order = [], Lc = A.ch.length;
    for (let l = 0; l < Lc; l++) for (let k = 0; k < A.enc; k++) order.push('e' + l + '_' + k);
    for (let l = Lc - 2; l >= 0; l--) { order.push('u' + l); for (let k = 0; k < A.dec; k++) order.push('d' + l + '_' + k); }
    order.push('out');
    const Ls = order.map(n => M.L[n]); if (Ls.some(l => !l)) throw new RangeError('Netzaufbau');
    const flat = new Float32Array(Ls.reduce((s, l) => s + l.Wr.length + l.b.length, 0)); let o = 0;
    for (const l of Ls) { flat.set(l.Wr, o); o += l.Wr.length; flat.set(l.b, o); o += l.b.length; }
    const p = X.rs_nn_new(Lc, A.enc, A.dec, A.slope, S.put(Uint32Array.from(Ls.flatMap(l => [l.ci, l.co]))), Ls.length, S.put(flat), flat.length) >>> 0;
    if (!p) throw new RangeError('Netzaufbau');
    nets.set(M, { X, p }); return p;
  }
  // x: cin × h × w ohne Rand → cout × h × w. Nur für fertige Netze (die Gewichte werden beim ersten Aufruf übernommen).
  function infer(M, x, c, h, w) {
    const q = 1 << (M.arch.ch.length - 1), co = M.arch.cout;
    if (!F(x) || x.length !== c * h * w || !x.length || h % q || w % q || c !== M.arch.cin || co > c) return undefined;
    return scope((X, S) => { const n = netOf(M, X, S), p = S.put(x), o = S.f32(co * h * w); X.rs_nn_run(n, p, c, h, w, o, co); return S.get(o, co * h * w); });
  }
  // Tensoren mit Rand (Training): Y.d bzw. die Gradienten werden gefüllt
  const conv = (X0, Ly, slope, Y) => scope((X, S) => {
    const o = S.f32(Y.d.length); X.rs_conv(S.put(X0.d), X0.h, X0.w, Ly.ci, Ly.co, S.put(Ly.Wr), S.put(Ly.b), slope === null ? 0 : 1, slope === null ? 0 : slope, o);
    Y.d.set(S.view(o, Y.d.length)); return true;
  });
  const convGrad = (X0, D, Ly, G) => scope((X, S) => {
    const x = S.put(X0.d), d = S.put(D.d), gw = S.put(G.W), gb = S.put(G.b);
    X.rs_conv_grad(x, d, Ly.ci, Ly.co, X0.h, X0.w, gw, gb); G.W.set(S.view(gw, G.W.length)); G.b.set(S.view(gb, G.b.length)); return true;
  });
  return { convolveSep, box3, box1D, b3, convolve2D, resampleArea, morph, rank, warp, fft2, poissonVCycle, tgv, integrate, matchAPs, ellProfile, infer, conv, convGrad,
    stats: () => ({ mem: inst ? inst.memory.buffer.byteLength : 0, fails }) };
}

// Kern dieser Seite bzw. dieses Workers. RS.k ist null, solange (oder falls) der Rust-Kern nicht verfügbar ist.
const RS = { mod: null, k: null, tried: false, off: false, error: '' };
const RS_MIN = 1024; // darunter lohnt der Aufruf nicht (Kopieren und Reservieren)
function rsStart() {
  if (RS.tried) return RS.k;
  RS.tried = true;
  if (typeof WebAssembly === 'undefined' || typeof RUST_WASM_B64 === 'undefined') { RS.error = 'WebAssembly fehlt'; return null; }
  let u;
  const use = mod => { RS.mod = mod; RS.k = rsCore(mod); };
  try {
    const bin = atob(RUST_WASM_B64); u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    use(new WebAssembly.Module(u));
  } catch (e) {
    RS.error = e.message || String(e);
    // Ältere Browser erlauben im Hauptfenster kein sofortiges Übersetzen: im Hintergrund nachholen, bis dahin rechnet JavaScript
    if (u && typeof document !== 'undefined') WebAssembly.compile(u).then(m => { use(m); RS.error = ''; }).catch(() => {});
  }
  return RS.k;
}
// Kern für n Werte, null = in JavaScript rechnen
function rsKernel(n = Infinity) { return RS.off || n < RS_MIN ? null : RS.k || rsStart(); }
