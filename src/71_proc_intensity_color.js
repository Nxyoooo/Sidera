// =====================================================================
//  Prozesse: Intensität & Stretch, Farbe & Kanäle
// =====================================================================

// ---------- Intensität ----------
const HT_PARAMS = [];
for (const c of ['K', 'R', 'G', 'B']) HT_PARAMS.push(pHid(c + 'c0', 0), pHid(c + 'm', 0.5), pHid(c + 'c1', 1));
function htFromParams(p, nc) {
  const K = x => htApply(x, p.Kc0, p.Km, p.Kc1);
  if (nc < 3) return [K];
  return ['R', 'G', 'B'].map(ch => {
    const c0 = p[ch + 'c0'], m = p[ch + 'm'], c1 = p[ch + 'c1'];
    if (c0 === 0 && m === 0.5 && c1 === 1) return K;
    return x => K(htApply(x, c0, m, c1));
  });
}
defProc({
  id: 'HistogramTransformation', cat: 'intensity', short: 'HT', realtime: true, stretch: true, widget: 'histogram',
  desc: 'Dauerhafte nichtlineare Streckung mit Schatten-, Mitteltöne- und Lichter-Reglern, pro Kanal oder gemeinsam (RGB/K). „Von STF übernehmen“ macht die Bildschirmstreckung dauerhaft.',
  params: HT_PARAMS,
  summary: p => ['K', 'R', 'G', 'B'].filter(c => !(p[c + 'c0'] === 0 && p[c + 'm'] === 0.5 && p[c + 'c1'] === 1)).map(c => `${c === 'K' ? 'RGB/K' : c}: ${(+p[c + 'c0']).toFixed(4)} / ${(+p[c + 'm']).toFixed(4)} / ${(+p[c + 'c1']).toFixed(3)}`).join(' · ') || 'Identität',
  run: (img, p) => lutOp(img, htFromParams(p, img.nc))
});
const STF_PARAMS = [pBool('linked', 'Kanäle verknüpft', true), pNum('shadowsClip', 'Schatten-Clipping (MADN)', -2.8, -6, 0, 0.1), pNum('targetBg', 'Ziel-Hintergrund', 0.25, 0.05, 0.6, 0.01)];
for (const c of ['R', 'G', 'B']) STF_PARAMS.push(pHid(c + 'c0', 0), pHid(c + 'm', 0.5), pHid(c + 'c1', 1));
defProc({
  id: 'ScreenTransferFunction', cat: 'intensity', short: 'STF', stretch: true, widget: 'stf',
  desc: 'Bildschirmstreckung: verändert nur die Anzeige, nicht die Daten. „Anwenden“ überträgt die STF dauerhaft (wie STF → HistogramTransformation).',
  params: STF_PARAMS,
  summary: p => ['R', 'G', 'B'].map(c => `${c}: ${(+p[c + 'c0']).toFixed(4)} / ${(+p[c + 'm']).toFixed(4)}`).join(' · '),
  run: (img, p) => lutOp(img, ['R', 'G', 'B'].slice(0, Math.max(1, Math.min(3, img.nc))).map(ch => x => htApply(x, p[ch + 'c0'], p[ch + 'm'], p[ch + 'c1'])))
});
defProc({
  id: 'CurvesTransformation', cat: 'intensity', short: 'Kurven', realtime: true, stretch: true, widget: 'curves',
  desc: 'Gradationskurven für RGB/K, R, G, B, CIE L*, a*, b*, Chroma c*, Farbton H und Sättigung S. Punkte antippen/ziehen, Doppeltipp entfernt einen Punkt.',
  params: [pHid('curves', IDENTITY_CURVES()), pSel('interp', 'Interpolation', 'pchip', [['pchip', 'Glatt (formerhaltend)'], ['linear', 'Linear']])],
  summary: p => { const m = Object.keys(p.curves || {}).filter(k => !isIdentityCurve(p.curves[k])); return m.length ? 'Kurven: ' + m.map(k => (k === 'K' ? 'RGB/K' : k)).join(', ') : 'keine Änderung'; },
  run(img, p) {
    const C = p.curves || IDENTITY_CURVES(), M = p.interp;
    const L = k => (C[k] && !isIdentityCurve(C[k]) ? curveLUT(C[k], M) : null);
    const lK = L('K'), lL = L('L');
    if (img.nc < 3) {
      let out = lK ? lutOp(img, [x => lutEval(lK, x)]) : img.clone();
      if (lL) out = lutOp(out, [x => lutEval(lL, x)]);
      return out;
    }
    const chans = [L('R'), L('G'), L('B')];
    let out = (lK || chans.some(Boolean)) ? lutOp(img, chans.map(lc => x => { const v = lc ? lutEval(lc, x) : x; return lK ? lutEval(lK, v) : v; })) : img.clone();
    const la = L('a'), lb = L('b'), lc = L('c');
    if (lL || la || lb || lc) {
      const lab = rgbToLab(out), n = out.n;
      for (let i = 0; i < n; i++) {
        if (lL) lab.L[i] = lutEval(lL, lab.L[i]);
        let A = lab.A[i], B = lab.B[i];
        if (la) A = lutEval(la, clamp01(0.5 + A / 2)) * 2 - 1;
        if (lb) B = lutEval(lb, clamp01(0.5 + B / 2)) * 2 - 1;
        if (lc) { const cc = Math.hypot(A, B), c2 = lutEval(lc, clamp01(cc / 1.5)) * 1.5, f = cc > 1e-9 ? c2 / cc : 0; A *= f; B *= f; }
        lab.A[i] = A; lab.B[i] = B;
      }
      out = labToRgbInto(lab.L, lab.A, lab.B, out.blank());
    }
    const lH = L('H'), lS = L('S');
    if (lH || lS) {
      const [r, g, b] = out.ch;
      for (let i = 0; i < out.n; i++) {
        let [H, S, V] = rgbToHSV(r[i], g[i], b[i]);
        if (lH) H = lutEval(lH, H); if (lS) S = lutEval(lS, S);
        const q = hsvToRGB(H, S, V); r[i] = q[0]; g[i] = q[1]; b[i] = q[2];
      }
    }
    return out;
  }
});
defProc({
  id: 'ArcsinhStretch', cat: 'intensity', short: 'Arcsinh', realtime: true, stretch: true, widget: 'curvePlot',
  desc: 'Farberhaltende Streckung über die Areasinus-hyperbolicus-Funktion – Sternfarben bleiben auch bei starker Streckung erhalten.',
  params: [pNum('stretch', 'Stretch-Faktor', 30, 1, 1000, 1, { log: true }), pNum('blackPoint', 'Schwarzpunkt', 0, 0, 0.3, 0.0001, { digits: 5 }),
    pBool('protect', 'Lichter schützen (kein Clipping)', true), pBool('rgbws', 'Luminanz-Gewichte (Rec. 709)', true)],
  fn(p) { const s = p.stretch, bp = p.blackPoint, nrm = Math.asinh(s); return x => { const v = Math.max(0, (x - bp) / (1 - bp)); return v > 0 ? Math.asinh(s * v) / nrm : 0; }; },
  run(img, p) {
    const s = p.stretch, bp = p.blackPoint, nrm = Math.asinh(s);
    if (img.nc < 3) return lutOp(img, [this.fn(p)]);
    const out = img.blank(), [r, g, b] = img.ch, [R, G, B] = out.ch, W = p.rgbws ? LUMW : [1 / 3, 1 / 3, 1 / 3];
    for (let i = 0; i < img.n; i++) {
      const a = Math.max(0, (r[i] - bp) / (1 - bp)), c = Math.max(0, (g[i] - bp) / (1 - bp)), d = Math.max(0, (b[i] - bp) / (1 - bp));
      const Lm = W[0] * a + W[1] * c + W[2] * d, k = Lm > 1e-10 ? Math.asinh(s * Lm) / (Lm * nrm) : s / nrm;
      let x = a * k, y = c * k, z = d * k;
      if (p.protect) { const m = Math.max(x, y, z); if (m > 1) { x /= m; y /= m; z /= m; } }
      R[i] = clamp01(x); G[i] = clamp01(y); B[i] = clamp01(z);
    }
    return out;
  }
});
defProc({
  id: 'GeneralizedHyperbolicStretch', cat: 'intensity', short: 'GHS', realtime: true, stretch: true, widget: 'curvePlot',
  desc: 'Generalized Hyperbolic Stretch: präzise Kontrolle, wo die Streckung ansetzt (Symmetriepunkt), wie stark (D) und wie lokal (b), mit Schutz für Schatten und Lichter.',
  params: [pNum('lnD', 'Stretch-Faktor ln(D+1)', 2.5, 0, 10, 0.01), pNum('b', 'Lokale Intensität b', 6, -5, 15, 0.1),
    pNum('SP', 'Symmetriepunkt SP', 0.02, 0, 1, 0.0001, { digits: 5, action: 'median' }), pNum('LP', 'Schattenschutz LP', 0, 0, 1, 0.0001, { digits: 5 }),
    pNum('HP', 'Lichterschutz HP', 1, 0, 1, 0.001), pNum('BP', 'Schwarzpunkt', 0, 0, 0.3, 0.0001, { digits: 5 }),
    pSel('mode', 'Farbmodus', 'rgb', [['rgb', 'RGB/K unabhängig'], ['lum', 'Luminanz (farberhaltend)']])],
  init(p, img) { if (img) { const L = sampleOf(luminanceOf(img), 1e6); p.SP = +medianOf(L).toFixed(5); } },
  fn(p) { return ghsFunction(Math.exp(p.lnD) - 1, p.b, p.SP, p.LP, p.HP, p.BP); },
  run(img, p) {
    const f = this.fn(p);
    if (img.nc < 3 || p.mode === 'rgb') return lutOp(img, [f]);
    const N = 65536, lut = new Float32Array(N + 1); for (let k = 0; k <= N; k++) lut[k] = f(k / N);
    const out = img.blank(), [r, g, b] = img.ch, [R, G, B] = out.ch;
    for (let i = 0; i < img.n; i++) {
      const Y = LUMW[0] * r[i] + LUMW[1] * g[i] + LUMW[2] * b[i], Y2 = lutEval(lut, Y);
      let k = Y > 1e-9 ? Y2 / Y : 0, x = r[i] * k, y = g[i] * k, z = b[i] * k; const m = Math.max(x, y, z);
      if (m > 1) { x /= m; y /= m; z /= m; }
      R[i] = x; G[i] = y; B[i] = z;
    }
    return out;
  }
});
defProc({
  id: 'MaskedStretch', cat: 'intensity', short: 'MS', stretch: true,
  desc: 'Streckt das Bild in vielen kleinen Schritten durch eine Maske aus sich selbst. Helle Bereiche (Sternkerne) werden geschont, der Hintergrund erreicht den Zielwert.',
  params: [pNum('target', 'Ziel-Hintergrund', 0.125, 0.01, 0.5, 0.001), pInt('iterations', 'Iterationen', 100, 10, 1000), pNum('clip', 'Clipping-Anteil Schatten', 0.0005, 0, 0.05, 0.0001, { digits: 4 }),
    pSel('mode', 'Modus', 'lum', [['lum', 'Luminanz (farberhaltend)'], ['rgb', 'Kanäle einzeln']])],
  run(img, p) {
    const n = p.iterations, N = 65536;
    const iterate = (v, m) => { for (let k = 0; k < n; k++) v = v * v + mtf(m, v) * (1 - v); return v; };
    const buildLut = (med) => {
      let lo = 1e-7, hi = 0.5;
      for (let it = 0; it < 50; it++) { const mid = Math.sqrt(lo * hi); if (iterate(med, mid) > p.target) lo = mid; else hi = mid; }
      const m = Math.sqrt(lo * hi), lut = new Float32Array(N + 1);
      for (let k = 0; k <= N; k++) lut[k] = iterate(k / N, m);
      return lut;
    };
    const prep = a => { const s = sampleOf(a, 2e6), c0 = p.clip > 0 ? percentileOf(s, p.clip) : 0, med = (medianOf(s) - c0) / (1 - c0); return { c0, lut: buildLut(clamp(med, 1e-6, 0.99)) }; };
    if (img.nc < 3 || p.mode === 'rgb') {
      const out = img.blank();
      for (let c = 0; c < img.nc; c++) { const { c0, lut } = prep(img.ch[c]), s = img.ch[c], d = out.ch[c]; for (let i = 0; i < s.length; i++) d[i] = lutEval(lut, (s[i] - c0) / (1 - c0)); }
      return out;
    }
    const Y = luminanceOf(img), { c0, lut } = prep(Y), out = img.blank();
    for (let i = 0; i < img.n; i++) {
      const y0 = Math.max(0, (Y[i] - c0) / (1 - c0)), y1 = lutEval(lut, y0), k = Y[i] > 1e-9 ? y1 / Y[i] : 0;
      let a = img.ch[0][i] * k, b = img.ch[1][i] * k, c = img.ch[2][i] * k; const m = Math.max(a, b, c); if (m > 1) { a /= m; b /= m; c /= m; }
      out.ch[0][i] = a; out.ch[1][i] = b; out.ch[2][i] = c;
    }
    return out;
  }
});
function clahe(L, w, h, radius, clipLimit, nb) {
  const tile = Math.max(8, 2 * radius), tx = Math.max(1, Math.round(w / tile)), ty = Math.max(1, Math.round(h / tile)), tw = w / tx, th = h / ty;
  const maps = new Float32Array(tx * ty * nb);
  for (let j = 0; j < ty; j++) for (let i = 0; i < tx; i++) {
    const x0 = Math.floor(i * tw), x1 = Math.floor((i + 1) * tw), y0 = Math.floor(j * th), y1 = Math.floor((j + 1) * th);
    const hist = new Float64Array(nb); let cnt = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { hist[Math.min(nb - 1, Math.floor(clamp01(L[y * w + x]) * nb))]++; cnt++; }
    const limit = Math.max(1, clipLimit * cnt / nb); let excess = 0;
    for (let k = 0; k < nb; k++) if (hist[k] > limit) { excess += hist[k] - limit; hist[k] = limit; }
    const add = excess / nb; let cum = 0; const base = (j * tx + i) * nb;
    for (let k = 0; k < nb; k++) { cum += hist[k] + add; maps[base + k] = cum / Math.max(1, cnt); }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const fy = clamp((y + 0.5) / th - 0.5, 0, ty - 1), j0 = Math.floor(fy), j1 = Math.min(ty - 1, j0 + 1), ay = fy - j0;
    for (let x = 0; x < w; x++) {
      const fx = clamp((x + 0.5) / tw - 0.5, 0, tx - 1), i0 = Math.floor(fx), i1 = Math.min(tx - 1, i0 + 1), ax = fx - i0;
      const k = Math.min(nb - 1, Math.floor(clamp01(L[y * w + x]) * nb));
      const v00 = maps[(j0 * tx + i0) * nb + k], v10 = maps[(j0 * tx + i1) * nb + k], v01 = maps[(j1 * tx + i0) * nb + k], v11 = maps[(j1 * tx + i1) * nb + k];
      out[y * w + x] = (v00 * (1 - ax) + v10 * ax) * (1 - ay) + (v01 * (1 - ax) + v11 * ax) * ay;
    }
  }
  return out;
}
defProc({
  id: 'LocalHistogramEqualization', cat: 'intensity', short: 'LHE',
  desc: 'Kontrastbegrenzter lokaler Histogrammausgleich (CLAHE) auf der Helligkeit – hebt Strukturen in Nebeln hervor. Für gestreckte Bilder.',
  params: [pInt('radius', 'Kernel-Radius', 64, 8, 512), pNum('limit', 'Kontrastgrenze', 2, 1, 64, 0.1), pNum('amount', 'Stärke', 0.6, 0, 1, 0.01),
    pSel('bins', 'Histogramm-Auflösung', '1024', [['256', '8 Bit'], ['1024', '10 Bit'], ['4096', '12 Bit']])],
  run(img, p) {
    const op = L => { const e = clahe(L, img.w, img.h, p.radius, p.limit, +p.bins), o = new Float32Array(L.length); for (let i = 0; i < L.length; i++) o[i] = L[i] * (1 - p.amount) + e[i] * p.amount; return o; };
    if (img.nc < 3) return new Img(img.w, img.h, 1, [op(img.ch[0])]);
    const lab = rgbToLab(img); return labToRgbInto(op(lab.L), lab.A, lab.B, img.blank());
  }
});
defProc({
  id: 'HDRMultiscaleTransform', cat: 'intensity', short: 'HDRMT',
  desc: 'Komprimiert den Dynamikumfang großer Strukturen (Wavelet-Residuum) und macht Details in hellen Kernen von Galaxien und Nebeln sichtbar. Für gestreckte Bilder.',
  params: [pInt('layers', 'Wavelet-Layer', 6, 1, 10), pInt('iterations', 'Iterationen', 1, 1, 8), pBool('mask', 'Helligkeitsmaske', true), pNum('amount', 'Stärke', 1, 0, 1, 0.01)],
  async run(img, p, ctx) {
    const op = async (L, job) => {
      let x = L;
      for (let it = 0; it < p.iterations; it++) {
        const res = await atrousStream(x, img.w, img.h, p.layers, () => {}, job.sub(it / p.iterations, (it + 1) / p.iterations));
        const y = new Float32Array(x.length); for (let i = 0; i < y.length; i++) y[i] = x[i] - res[i];
        const s = sampleOf(y, 1e6), lo = percentileOf(s, 0.0005), hi = percentileOf(s, 0.9995), sc = 1 / Math.max(1e-9, hi - lo);
        const nx = new Float32Array(x.length);
        for (let i = 0; i < y.length; i++) { const yn = clamp01((y[i] - lo) * sc), m = p.mask ? x[i] : 1, v = x[i] * (1 - m) + yn * m; nx[i] = x[i] + (v - x[i]) * p.amount; }
        x = nx;
      }
      return x;
    };
    if (img.nc < 3) return new Img(img.w, img.h, 1, [await op(img.ch[0], ctx.job)]);
    const lab = rgbToLab(img); return labToRgbInto(await op(lab.L, ctx.job), lab.A, lab.B, img.blank());
  }
});
defProc({ id: 'Invert', cat: 'intensity', short: 'Invert', realtime: true, desc: 'Invertiert das Bild (1 − x).', params: [], run: img => lutOp(img, [x => 1 - x]) });
defProc({
  id: 'Rescale', cat: 'intensity', short: 'Rescale', desc: 'Normiert die Pixelwerte auf [0, 1] (global oder pro Kanal).',
  params: [pSel('mode', 'Modus', 'global', [['global', 'Alle Kanäle gemeinsam'], ['channel', 'Pro Kanal']])],
  run(img, p) {
    const out = img.blank(); let g = null;
    if (p.mode === 'global') { let mn = Infinity, mx = -Infinity; for (const c of img.ch) { const m = minMaxOf(c); mn = Math.min(mn, m[0]); mx = Math.max(mx, m[1]); } g = [mn, mx]; }
    img.ch.forEach((s, c) => { const [mn, mx] = g || minMaxOf(s), k = mx > mn ? 1 / (mx - mn) : 0, d = out.ch[c]; for (let i = 0; i < s.length; i++) d[i] = (s[i] - mn) * k; });
    return out;
  }
});
defProc({
  id: 'Binarize', cat: 'intensity', short: 'Binarize', realtime: true, desc: 'Setzt Pixel oberhalb der Schwelle auf 1, alle anderen auf 0 (z. B. für Masken).',
  params: [pNum('threshold', 'Schwelle', 0.5, 0, 1, 0.001)], run: (img, p) => lutOp(img, [x => (x >= p.threshold ? 1 : 0)])
});

// ---------- Farbe & Kanäle ----------
const needColor = img => { if (img.nc < 3) throw new Error('Dieser Prozess benötigt ein RGB-Farbbild'); };
defProc({
  id: 'BackgroundNeutralization', cat: 'color', short: 'BN',
  desc: 'Gleicht den Himmelshintergrund der drei Kanäle an (neutrales Grau). Referenz: automatisch erkannte Hintergrundbereiche, die Vorschau oder das ganze Bild.',
  params: [pSel('reference', 'Hintergrund-Referenz', 'auto', [['auto', 'Automatisch (dunkle Bereiche)'], ['preview', 'Vorschau-Rechteck'], ['image', 'Ganzes Bild']]),
    pNum('upper', 'Obere Grenze', 0.2, 0, 1, 0.001), pSel('mode', 'Arbeitsmodus', 'rescale', [['rescale', 'Bei Bedarf reskalieren'], ['truncate', 'Abschneiden'], ['target', 'Ziel-Hintergrund']]),
    pNum('targetBg', 'Ziel-Hintergrund', 0.001, 0, 0.5, 0.0001, { digits: 4, when: p => p.mode === 'target' })],
  run(img, p, ctx) {
    needColor(img);
    let rects;
    if (p.reference === 'preview') { const r = previewRect(ctx); if (!r) throw new Error('Kein Vorschau-Rechteck definiert (Werkzeug „Vorschau“ in der Bildleiste)'); rects = [r]; }
    else if (p.reference === 'image') rects = [{ x0: 0, y0: 0, x1: img.w, y1: img.h }];
    else rects = autoBackgroundRects(img);
    const b = [0, 1, 2].map(c => { const v = rectsValues(img, c, rects, p.upper); return v.length ? medianOf(v) : medianOf(sampleOf(img.ch[c])); });
    const target = p.mode === 'target' ? p.targetBg : (b[0] + b[1] + b[2]) / 3;
    const out = img.blank();
    for (let c = 0; c < 3; c++) { const s = img.ch[c], d = out.ch[c], off = target - b[c]; for (let i = 0; i < s.length; i++) d[i] = s[i] + off; }
    if (p.mode === 'rescale') {
      let mn = Infinity, mx = -Infinity; for (const c of out.ch) { const m = minMaxOf(c); mn = Math.min(mn, m[0]); mx = Math.max(mx, m[1]); }
      if (mn < 0 || mx > 1) { const lo = Math.min(0, mn), hi = Math.max(1, mx); for (const c of out.ch) for (let i = 0; i < c.length; i++) c[i] = (c[i] - lo) / (hi - lo); }
    }
    ctx.log(`BackgroundNeutralization: Hintergrund R ${fmt(b[0], 5)}, G ${fmt(b[1], 5)}, B ${fmt(b[2], 5)} → ${fmt(target, 5)}`);
    return out.clamp01();
  }
});
function starPhotometry(img, stars, maxN = 300) {
  const res = [], w = img.w, h = img.h;
  for (const s of stars) {
    if (s.sat) continue;
    const r = Math.max(2.5, 2.2 * s.fwhm), r1 = r * 1.6, r2 = r * 2.6, R = Math.ceil(r2), flux = [0, 0, 0], ring = [[], [], []]; let ok = true;
    const ap = [];
    for (let dy = -R; dy <= R && ok; dy++) for (let dx = -R; dx <= R; dx++) {
      const x = Math.round(s.x) + dx, y = Math.round(s.y) + dy; if (x < 0 || y < 0 || x >= w || y >= h) { ok = false; break; }
      const d = Math.hypot(x - s.x, y - s.y), i = y * w + x;
      if (d <= r) ap.push(i); else if (d >= r1 && d <= r2) for (let c = 0; c < 3; c++) ring[c].push(img.ch[c][i]);
    }
    if (!ok || ring[0].length < 8) continue;
    const bg = ring.map(a => medianOf(Float32Array.from(a)));
    for (const i of ap) for (let c = 0; c < 3; c++) flux[c] += img.ch[c][i] - bg[c];
    if (flux.every(f => f > 0)) res.push(flux);
    if (res.length >= maxN) break;
  }
  return res;
}
defProc({
  id: 'ColorCalibration', cat: 'color', short: 'CC',
  desc: 'Weißabgleich über eine Weißreferenz: per Aperturphotometrie gemessene Sterne (Standard), die Vorschau (z. B. eine Spiralgalaxie) oder das ganze Bild. Neutralisiert dabei auch den Hintergrund.',
  params: [pSel('white', 'Weißreferenz', 'stars', [['stars', 'Sterne (automatisch)'], ['preview', 'Vorschau-Rechteck'], ['image', 'Ganzes Bild']]),
    pSel('bg', 'Hintergrund-Referenz', 'auto', [['auto', 'Automatisch'], ['preview', 'Vorschau-Rechteck']]), pNum('sensitivity', 'Stern-Empfindlichkeit (σ)', 8, 3, 30, 0.5, { when: p => p.white === 'stars' })],
  run(img, p, ctx) {
    needColor(img);
    const pr = previewRect(ctx);
    const bgRects = p.bg === 'preview' ? (pr ? [pr] : (() => { throw new Error('Kein Vorschau-Rechteck definiert'); })()) : autoBackgroundRects(img);
    const bg = [0, 1, 2].map(c => { const v = rectsValues(img, c, bgRects, 1); return medianOf(v); });
    let W;
    if (p.white === 'stars') {
      const L = luminanceOf(img), stars = detectStars(L, img.w, img.h, { maxStars: 600, sensitivity: p.sensitivity });
      const ph = starPhotometry(img, stars, 350);
      if (ph.length < 5) throw new Error('Zu wenige ungesättigte Sterne für die Weißreferenz (' + ph.length + ')');
      W = [0, 1, 2].map(c => medianOf(Float32Array.from(ph.map(f => f[c] / ((f[0] + f[1] + f[2]) / 3)))));
      ctx.log(`ColorCalibration: ${ph.length} Sterne als Weißreferenz`);
    } else {
      const rects = p.white === 'preview' ? (pr ? [pr] : (() => { throw new Error('Kein Vorschau-Rechteck definiert'); })()) : [{ x0: 0, y0: 0, x1: img.w, y1: img.h }];
      W = [0, 1, 2].map(c => { const v = rectsValues(img, c, rects, 1); let s = 0; for (let i = 0; i < v.length; i++) s += v[i] - bg[c]; return Math.max(1e-9, s / v.length); });
    }
    const k = W.map(v => 1 / Math.max(1e-9, v)), km = Math.max(...k), kk = k.map(v => v / km);
    const bgm = (bg[0] + bg[1] + bg[2]) / 3, out = img.blank();
    for (let c = 0; c < 3; c++) { const s = img.ch[c], d = out.ch[c]; for (let i = 0; i < s.length; i++) d[i] = (s[i] - bg[c]) * kk[c] + bgm; }
    ctx.log(`ColorCalibration: Faktoren R ${fmt(kk[0], 4)}, G ${fmt(kk[1], 4)}, B ${fmt(kk[2], 4)}`);
    return out.clamp01();
  }
});
defProc({
  id: 'SCNR', cat: 'color', short: 'SCNR', realtime: true,
  desc: 'Subtractive Chromatic Noise Reduction: entfernt Farbstiche bzw. Farbrauschen einer Farbe – typischerweise Grün.',
  params: [pSel('color', 'Zu entfernende Farbe', 'green', [['green', 'Grün'], ['red', 'Rot'], ['blue', 'Blau']]),
    pSel('method', 'Schutzmethode', 'avgNeutral', [['avgNeutral', 'Average Neutral'], ['maxNeutral', 'Maximum Neutral'], ['maxMask', 'Maximum Mask'], ['addMask', 'Additive Mask']]),
    pNum('amount', 'Stärke', 1, 0, 1, 0.01), pBool('preserve', 'Helligkeit erhalten', true)],
  run(img, p) {
    needColor(img);
    const ci = { red: 0, green: 1, blue: 2 }[p.color], o1 = (ci + 1) % 3, o2 = (ci + 2) % 3, a = p.amount;
    const out = img.clone(), s = img.ch[ci], d = out.ch[ci], A = img.ch[o1], B = img.ch[o2];
    for (let i = 0; i < s.length; i++) {
      const v = s[i];
      switch (p.method) {
        case 'avgNeutral': { const m = 0.5 * (A[i] + B[i]); d[i] = v * (1 - a) + Math.min(v, m) * a; break; }
        case 'maxNeutral': { const m = Math.max(A[i], B[i]); d[i] = v * (1 - a) + Math.min(v, m) * a; break; }
        case 'maxMask': { const m = Math.max(A[i], B[i]); d[i] = v * (1 - a) * (1 - m) + m * v; break; }
        case 'addMask': { const m = Math.min(1, A[i] + B[i]); d[i] = v * (1 - a) * (1 - m) + m * v; break; }
      }
    }
    return p.preserve ? replaceLightness(out, lightnessOf(img)) : out;
  }
});
defProc({
  id: 'LinearFit', cat: 'color', short: 'LF',
  desc: 'Passt die Kanäle des Zielbildes linear an ein Referenzbild an (gleiche Hintergrund- und Signalskala) – z. B. vor dem Kombinieren von Schmalband-Aufnahmen.',
  params: [pView('reference', 'Referenzbild', { filter: 'same' }), pNum('rejectLow', 'Untere Grenze', 0, 0, 0.5, 0.001), pNum('rejectHigh', 'Obere Grenze', 0.92, 0.5, 1, 0.001)],
  run(img, p, ctx) {
    const ref = ctx.getImg(p.reference); if (!img.sameSize(ref)) throw new Error('Referenz hat eine andere Größe');
    const out = img.blank();
    for (let c = 0; c < img.nc; c++) {
      const x = img.ch[c], y = ref.ch[Math.min(c, ref.nc - 1)];
      let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      const step = Math.max(1, Math.floor(x.length / 2e6));
      for (let i = 0; i < x.length; i += step) { const a = x[i], b = y[i]; if (a <= p.rejectLow || a >= p.rejectHigh || b <= p.rejectLow || b >= p.rejectHigh) continue; n++; sx += a; sy += b; sxx += a * a; sxy += a * b; }
      const den = n * sxx - sx * sx, bb = den ? (n * sxy - sx * sy) / den : 1, aa = n ? (sy - bb * sx) / n : 0, d = out.ch[c];
      for (let i = 0; i < x.length; i++) d[i] = aa + bb * x[i];
      ctx.log(`LinearFit Kanal ${c}: y = ${fmt(aa, 6)} + ${fmt(bb, 5)}·x`);
    }
    return out.clamp01();
  }
});
const CS_OPTS = [['RGB', 'RGB'], ['Lab', 'CIE L*a*b*'], ['Lch', 'CIE L*c*h*'], ['HSV', 'HSV'], ['HSI', 'HSI']];
const CS_NAMES = { RGB: ['R', 'G', 'B'], Lab: ['L', 'a', 'b'], Lch: ['L', 'c', 'h'], HSV: ['H', 'S', 'V'], HSI: ['H', 'S', 'I'] };
defProc({
  id: 'ChannelExtraction', cat: 'color', short: 'Extract', kind: 'create',
  desc: 'Zerlegt ein Farbbild in einzelne Kanäle als neue Graustufenbilder (RGB, CIE L*a*b*, L*c*h*, HSV, HSI).',
  params: [pSel('space', 'Farbraum', 'RGB', CS_OPTS), pBool('c0', 'Kanal 1', true), pBool('c1', 'Kanal 2', true), pBool('c2', 'Kanal 3', true)],
  run(img, p, ctx) {
    needColor(img);
    const n = img.n, chs = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], [r, g, b] = img.ch;
    if (p.space === 'RGB') { chs[0].set(r); chs[1].set(g); chs[2].set(b); }
    else if (p.space === 'Lab' || p.space === 'Lch') {
      const lab = rgbToLab(img);
      for (let i = 0; i < n; i++) {
        chs[0][i] = lab.L[i];
        if (p.space === 'Lab') { chs[1][i] = clamp01(0.5 + lab.A[i] / 2); chs[2][i] = clamp01(0.5 + lab.B[i] / 2); }
        else { chs[1][i] = clamp01(Math.hypot(lab.A[i], lab.B[i]) / 1.5); chs[2][i] = ((Math.atan2(lab.B[i], lab.A[i]) / (2 * Math.PI)) + 1) % 1; }
      }
    } else for (let i = 0; i < n; i++) { const q = p.space === 'HSV' ? rgbToHSV(r[i], g[i], b[i]) : rgbToHSI(r[i], g[i], b[i]); chs[0][i] = q[0]; chs[1][i] = q[1]; chs[2][i] = q[2]; }
    const names = CS_NAMES[p.space], outputs = [];
    for (let k = 0; k < 3; k++) if (p['c' + k]) outputs.push({ id: ctx.viewId + '_' + names[k], img: new Img(img.w, img.h, 1, [chs[k]]) });
    return { outputs };
  }
});
defProc({
  id: 'ChannelCombination', cat: 'color', short: 'Combine', kind: 'global',
  desc: 'Setzt drei Graustufenbilder zu einem Farbbild zusammen (RGB oder andere Farbräume).',
  params: [pSel('space', 'Farbraum', 'RGB', CS_OPTS), pView('ch0', 'Kanal 1 (R / L / H)', { filter: 'mono', optional: true }), pView('ch1', 'Kanal 2 (G / a / c / S)', { filter: 'mono', optional: true }),
    pView('ch2', 'Kanal 3 (B / b / h / V / I)', { filter: 'mono', optional: true }), pText('name', 'Name des neuen Bildes', 'RGB')],
  run(_, p, ctx) {
    const src = [p.ch0, p.ch1, p.ch2].map(id => (id ? ctx.getImg(id) : null)), ref = src.find(Boolean);
    if (!ref) throw new Error('Mindestens ein Kanal muss gewählt sein');
    for (const s of src) if (s && !s.sameSize(ref)) throw new Error('Alle Kanäle müssen dieselbe Größe haben');
    const n = ref.n, dflt = { RGB: [0, 0, 0], Lab: [0.5, 0.5, 0.5], Lch: [0.5, 0, 0], HSV: [0, 0, 0.5], HSI: [0, 0, 0.5] }[p.space];
    const get = (k, i) => (src[k] ? src[k].ch[0][i] : dflt[k]), out = new Img(ref.w, ref.h, 3);
    if (p.space === 'RGB') for (let k = 0; k < 3; k++) { const d = out.ch[k]; for (let i = 0; i < n; i++) d[i] = get(k, i); }
    else if (p.space === 'Lab' || p.space === 'Lch') {
      const L = new Float32Array(n), A = new Float32Array(n), B = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        L[i] = get(0, i);
        if (p.space === 'Lab') { A[i] = get(1, i) * 2 - 1; B[i] = get(2, i) * 2 - 1; }
        else { const c = get(1, i) * 1.5, hh = get(2, i) * 2 * Math.PI; A[i] = c * Math.cos(hh); B[i] = c * Math.sin(hh); }
      }
      labToRgbInto(L, A, B, out);
    } else for (let i = 0; i < n; i++) { const q = p.space === 'HSV' ? hsvToRGB(get(0, i), get(1, i), get(2, i)) : hsiToRGB(get(0, i), get(1, i), get(2, i)); for (let k = 0; k < 3; k++) out.ch[k][i] = clamp01(q[k]); }
    return { outputs: [{ id: p.name || 'RGB', img: out }] };
  }
});
defProc({
  id: 'LRGBCombination', cat: 'color', short: 'LRGB',
  desc: 'Ersetzt die Helligkeit eines Farbbildes durch eine Luminanzaufnahme. Mit Sättigungs- und Helligkeits-Transferfunktion sowie optionaler Chrominanz-Rauschreduzierung.',
  params: [pView('lum', 'Luminanzbild', { filter: 'mono', optional: true }), pNum('lightness', 'Helligkeit (Mitteltöne)', 0.5, 0.01, 0.99, 0.01),
    pNum('saturation', 'Sättigung (Mitteltöne, < 0.5 = mehr)', 0.5, 0.01, 0.99, 0.01), pBool('chromaNR', 'Chrominanz-Rauschreduzierung', false), pInt('nrLayers', 'NR-Skala (Layer)', 3, 1, 6, { when: p => p.chromaNR })],
  run(img, p, ctx) {
    needColor(img);
    const lab = rgbToLab(img), n = img.n;
    if (p.lum) { const Lm = ctx.getImg(p.lum); if (!img.sameSize(Lm)) throw new Error('Luminanzbild hat eine andere Größe'); lab.L.set(Lm.ch[0]); }
    if (p.lightness !== 0.5) for (let i = 0; i < n; i++) lab.L[i] = mtf(p.lightness, lab.L[i]);
    if (p.chromaNR) { const s = Math.pow(2, p.nrLayers - 1) * 0.8; lab.A = gaussBlur(lab.A, img.w, img.h, s); lab.B = gaussBlur(lab.B, img.w, img.h, s); }
    if (p.saturation !== 0.5) for (let i = 0; i < n; i++) { const c = Math.hypot(lab.A[i], lab.B[i]); if (c > 1e-9) { const f = mtf(p.saturation, clamp01(c / 1.5)) * 1.5 / c; lab.A[i] *= f; lab.B[i] *= f; } }
    return labToRgbInto(lab.L, lab.A, lab.B, img.blank());
  }
});
// ---------- Schmalband-Paletten ----------
// Jede Palette gibt den drei Emissionslinien eine Anzeigefarbe (Matrix: Zeilen R, G, B; Spalten Hα, [OIII], [SII]).
// Gemischt wird „aufhellend“ (1 − Π(1 − Beitrag)): bei schwachen Werten wie eine Summe, helle Stellen laufen weich gegen 1
// statt zu beschneiden. Die dynamischen Foraxx-Paletten mischen je Pixel abhängig vom Verhältnis der Linien.
const NB_PALETTES = {
  SHO: { M: [[0, 0, 1], [1, 0, 0], [0, 1, 0]] },
  SHOgold: { M: [[1.00, 0.05, 1.00], [0.62, 0.50, 0.28], [0.10, 1.00, 0.05]] }, // Hα gold, [OIII] himmelblau, [SII] orangerot
  foraxxSHO: { dyn: 'SHO' },
  HOO: { M: [[1, 0, 0], [0, 1, 0], [0, 1, 0]] },
  foraxxHOO: { dyn: 'HOO' },
  HSO: { M: [[1, 0, 0], [0, 0, 1], [0, 1, 0]] },
  OHS: { M: [[0, 1, 0], [1, 0, 0], [0, 0, 1]] },
  natural: { M: [[1.00, 0.05, 0.85], [0.18, 0.85, 0.00], [0.30, 0.75, 0.05]] } // Hα+Hβ rosarot, [OIII] türkis, [SII] tiefrot
};
const NB_PALETTE_OPTS = [['SHO', 'SHO (Hubble)'], ['SHOgold', 'Hubble Gold/Blau'], ['foraxxSHO', 'Foraxx SHO (dynamisch)'], ['HOO', 'HOO (bicolor)'],
  ['foraxxHOO', 'Foraxx HOO (dynamisch)'], ['HSO', 'HSO'], ['OHS', 'OHS'], ['natural', 'Echtfarben-Näherung']];
// Eine Linienkombination → RGB (für ein Pixel; auch für die Farbfelder im Dialog)
function nbMix(pal, h, o, s, M) {
  if (pal.dyn) { // Foraxx: x^(1−x) wächst mit der Linienstärke; wo [OIII] stark ist, übernimmt es den Kanal
    const po = Math.pow(o, 1 - o), oh = o * h, poh = Math.pow(oh, 1 - oh), g = poh * h + (1 - poh) * o;
    return pal.dyn === 'SHO' ? [po * s + (1 - po) * h, g, o] : [h, g, o];
  }
  const m = M || pal.M, v = [h, o, s];
  return m.map(row => { let q = 1; for (let k = 0; k < 3; k++) q *= 1 - clamp01(row[k] * v[k]); return 1 - q; });
}
// Lineare Anpassung x → a + b·x an die Referenz (ohne fast gesättigte Pixel)
function nbFit(x, H) {
  const n = H.length, st = Math.max(1, Math.floor(n / 1e6)); let k = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
  for (let i = 0; i < n; i += st) { if (x[i] >= 0.95 || H[i] >= 0.95) continue; k++; sx += x[i]; sy += H[i]; sxx += x[i] * x[i]; sxy += x[i] * H[i]; }
  const d = k * sxx - sx * sx, b = d > 0 ? (k * sxy - sx * sy) / d : 1, a = k ? (sy - b * sx) / k : 0, o = new Float32Array(n);
  if (!(b > 0)) return x.slice();
  for (let i = 0; i < n; i++) o[i] = clamp01(a + b * x[i]);
  return o;
}
// Linien → Farbbild. S fehlt → aus Hα nachgebildet (Anteil k). green: SCNR (Grün auf den Mittelwert aus Rot und Blau)
function nbCompose(H, O, S, w, h, p) {
  const pal = NB_PALETTES[p.palette] || NB_PALETTES.SHO, out = new Img(w, h, 3), [r, g, b] = out.ch, k = p.siiSynth ?? 0.5, ob = p.oiiiBoost ?? 1, gr = p.green || 0;
  for (let i = 0; i < w * h; i++) {
    const hv = H[i], ov = clamp01(O[i] * ob), sv = S ? S[i] : clamp01(k * hv), c = nbMix(pal, hv, ov, sv);
    if (gr > 0) { const m = 0.5 * (c[0] + c[2]); if (c[1] > m) c[1] -= gr * (c[1] - m); }
    r[i] = c[0]; g[i] = c[1]; b[i] = c[2];
  }
  return out;
}
defProc({
  id: 'NarrowbandCombination', cat: 'color', short: 'NB-Palette', kind: 'global',
  desc: 'Kombiniert Schmalband-Aufnahmen (Hα, [OIII], [SII]) zu Farbbildern: Hubble-Palette SHO, HOO, HSO oder frei gewichtet.',
  params: [pView('ha', 'Hα', { filter: 'mono' }), pView('oiii', '[OIII]', { filter: 'mono' }), pView('sii', '[SII]', { filter: 'mono', optional: true }),
    pSel('palette', 'Palette', 'SHO', [...NB_PALETTE_OPTS, ['custom', 'Eigene Gewichte']]),
    pBool('fit', 'O/S per LinearFit an Hα anpassen', true),
    pNum('siiSynth', '[SII] aus Hα nachbilden (ohne [SII]-Bild)', 0.5, 0, 1, 0.01, { when: p => !p.sii }),
    pNum('rH', 'R ← Hα', 0.5, 0, 2, 0.01, { when: p => p.palette === 'custom', g: 'Eigene Gewichte' }), pNum('rO', 'R ← OIII', 0, 0, 2, 0.01, { when: p => p.palette === 'custom', g: 'Eigene Gewichte' }), pNum('rS', 'R ← SII', 0.5, 0, 2, 0.01, { when: p => p.palette === 'custom', g: 'Eigene Gewichte' }),
    pNum('gH', 'G ← Hα', 0.7, 0, 2, 0.01, { when: p => p.palette === 'custom', g: 'Eigene Gewichte' }), pNum('gO', 'G ← OIII', 0.3, 0, 2, 0.01, { when: p => p.palette === 'custom', g: 'Eigene Gewichte' }), pNum('gS', 'G ← SII', 0, 0, 2, 0.01, { when: p => p.palette === 'custom', g: 'Eigene Gewichte' }),
    pNum('bH', 'B ← Hα', 0, 0, 2, 0.01, { when: p => p.palette === 'custom', g: 'Eigene Gewichte' }), pNum('bO', 'B ← OIII', 1, 0, 2, 0.01, { when: p => p.palette === 'custom', g: 'Eigene Gewichte' }), pNum('bS', 'B ← SII', 0, 0, 2, 0.01, { when: p => p.palette === 'custom', g: 'Eigene Gewichte' }),
    pText('name', 'Name des neuen Bildes', 'Narrowband')],
  run(_, p, ctx) {
    const H = ctx.getImg(p.ha).ch[0], Oi = ctx.getImg(p.oiii), O0 = Oi.ch[0], S0 = p.sii ? ctx.getImg(p.sii).ch[0] : null, w = Oi.w, h = Oi.h, n = w * h;
    if (H.length !== n || (S0 && S0.length !== n)) throw new Error('Alle Kanäle müssen dieselbe Größe haben');
    const O = p.fit ? nbFit(O0, H) : O0, S = S0 ? (p.fit ? nbFit(S0, H) : S0) : null;
    if (p.palette === 'custom') { // eigene Gewichte: lineare Summe wie bisher
      const M = [[p.rH, p.rO, p.rS], [p.gH, p.gO, p.gS], [p.bH, p.bO, p.bS]], out = new Img(w, h, 3), k = p.siiSynth ?? 0.5;
      for (let c = 0; c < 3; c++) { const d = out.ch[c], [a, b, sw] = M[c]; for (let i = 0; i < n; i++) d[i] = clamp01(a * H[i] + b * O[i] + sw * (S ? S[i] : k * H[i])); }
      return { outputs: [{ id: p.name || 'Narrowband', img: out }] };
    }
    return { outputs: [{ id: p.name || 'Narrowband', img: nbCompose(H, O, S, w, h, p) }] };
  }
});
defProc({
  id: 'NarrowbandPalette', cat: 'color', short: 'Paletten', realtime: true, widget: 'palette',
  desc: 'Gibt dem Bild eine Schmalband-Farbpalette: Hubble (SHO), Hubble Gold/Blau, Foraxx, HOO, HSO, OHS oder eine Echtfarben-Näherung – direkt aus einem Farbbild mit Dual- oder Tri-Band-Filter (Hα im Rot, [OIII] in Grün und Blau) oder aus einem bereits SHO-gemappten Bild. [SII] wird bei Dual-Band-Aufnahmen aus Hα nachgebildet.',
  params: [pSel('source', 'Bildinhalt', 'hoo', [['hoo', 'Farbbild: Hα im Rot, [OIII] in Grün/Blau (Dual-/Tri-Band)'], ['sho', 'Bereits SHO: R = [SII], G = Hα, B = [OIII]']]),
    pSel('palette', 'Palette', 'SHOgold', NB_PALETTE_OPTS),
    pNum('siiSynth', '[SII] aus Hα nachbilden', 0.5, 0, 1, 0.01, { when: p => p.source !== 'sho' }),
    pBool('fit', 'Linien an Hα angleichen', true),
    pNum('oiiiBoost', '[OIII] verstärken', 1, 0.25, 4, 0.01),
    pNum('green', 'Grün entfernen (SCNR)', 0, 0, 1, 0.01),
    pNum('saturation', 'Sättigung', 1, 0, 2, 0.01),
    pBool('keepLum', 'Helligkeit des Bildes beibehalten', true),
    pNum('amount', 'Stärke', 1, 0, 1, 0.01)],
  run(img, p) {
    needColor(img);
    const w = img.w, h = img.h, n = w * h, [R, G, B] = img.ch;
    let H, O, S = null;
    if (p.source === 'sho') { H = G; O = B; S = R; }
    else { H = R; O = new Float32Array(n); for (let i = 0; i < n; i++) O[i] = 0.5 * (G[i] + B[i]); }
    if (p.fit) { O = nbFit(O, H); if (S) S = nbFit(S, H); }
    let out = nbCompose(H, O, S, w, h, p);
    if (p.keepLum || p.saturation !== 1) { // Helligkeit aus dem Original (L*), Farbe aus der Palette; Sättigung über die Buntheit
      const lab = rgbToLab(out); if (p.keepLum) lab.L.set(rgbToLab(img).L);
      if (p.saturation !== 1) for (let i = 0; i < n; i++) { lab.A[i] *= p.saturation; lab.B[i] *= p.saturation; }
      out = labToRgbInto(lab.L, lab.A, lab.B, out);
    }
    if (p.amount < 1) for (let c = 0; c < 3; c++) { const o = out.ch[c], s = img.ch[c]; for (let i = 0; i < n; i++) o[i] = s[i] + p.amount * (o[i] - s[i]); }
    return out;
  }
});
defProc({
  id: 'ColorSaturation', cat: 'color', short: 'Sättigung', realtime: true,
  desc: 'Erhöht oder verringert die Farbsättigung (CIE L*c*h*), optional mit Hintergrundschutz gegen verstärktes Farbrauschen.',
  params: [pNum('amount', 'Sättigung', 0.4, -1, 2, 0.01), pBool('protect', 'Dunklen Hintergrund schützen', true), pNum('protectLevel', 'Schutz bis Helligkeit', 0.15, 0, 0.6, 0.01, { when: p => p.protect })],
  run(img, p) {
    needColor(img);
    const lab = rgbToLab(img), n = img.n, k = 1 + p.amount;
    for (let i = 0; i < n; i++) {
      let f = k;
      if (p.protect) { const t = smoothstep(0, Math.max(1e-3, p.protectLevel), lab.L[i]); f = 1 + p.amount * t; }
      lab.A[i] *= f; lab.B[i] *= f;
    }
    return labToRgbInto(lab.L, lab.A, lab.B, img.blank());
  }
});
defProc({ id: 'ConvertToGrayscale', cat: 'color', short: 'Grau', desc: 'Wandelt ein Farbbild in Graustufen um (Luminanz Rec. 709).', params: [], run: img => (img.nc < 3 ? img.clone() : toGray(img)) });
defProc({ id: 'ConvertToRGB', cat: 'color', short: 'RGB', desc: 'Wandelt ein Graustufenbild in ein RGB-Bild mit drei identischen Kanälen um.', params: [], run: img => toRGB(img) });
