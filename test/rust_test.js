// Rust-Rechenkern (rust/, src/11_rust.js) gegen die JS-Fassungen: gleiche Eingaben, gleiche Ergebnisse.
// „bitgleich“ = jeder Wert identisch; nur KI, TGV und Ausrichtungspunkte dürfen in der Rundung abweichen.
// Mit SIDERA_BENCH=1 zusätzlich Laufzeiten auf 6 Megapixeln.
(async () => {
  let fails = 0;
  const ok = (c, m) => { if (!c) { fails++; console.log('  ✗ ' + m); } else console.log('  ✓ ' + m); };
  const maxDiff = (a, b) => { if (a.length !== b.length) return Infinity; let m = 0; for (let i = 0; i < a.length; i++) if (!Object.is(a[i], b[i])) { const d = Math.abs(a[i] - b[i]); if (!(d <= m)) m = d === d ? d : Infinity; } return m; };
  const js = async f => { RS.off = true; try { return await f(); } finally { RS.off = false; } };
  ok(!!rsKernel(), 'Rust-Kern geladen' + (RS.error ? ' – ' + RS.error : ''));
  if (!rsKernel()) { process.exitCode = 1; return; }
  // Zählt, ob wirklich der Kern gerechnet hat (und nicht unbemerkt der Rückfall)
  const real = RS.k, calls = new Map(); let refused = [];
  RS.k = new Proxy(real, { get: (o, n) => (typeof o[n] !== 'function' ? o[n] : (...a) => { const r = o[n](...a); calls.set(n, (calls.get(n) || 0) + 1); if (r === undefined) refused.push(n); return r; }) });

  const rng = mulberry32(77), g = makeGauss(rng);
  const field = (w, h) => { const a = new Float32Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = 0.1 + 0.05 * Math.sin(x / 9) * Math.cos(y / 13) + 0.01 * g() + (rng() < 0.002 ? rng() : 0); return a; };
  const same = async (name, f, tol = 0) => {
    refused = []; const before = [...calls.values()].reduce((s, v) => s + v, 0), r = await f(), used = [...calls.values()].reduce((s, v) => s + v, 0) > before, j = await js(f);
    const A = Array.isArray(r) ? r : [r], B = Array.isArray(j) ? j : [j]; let d = 0;
    A.forEach((x, i) => { d = Math.max(d, typeof x === 'number' ? (Object.is(x, B[i]) ? 0 : Math.abs(x - B[i])) : maxDiff(x, B[i])); });
    ok(used && !refused.length && A.length === B.length && d <= tol, `${name}: ${d === 0 ? 'bitgleich' : 'max. Abweichung ' + d.toExponential(1)}${used ? '' : ' – Kern nicht benutzt'}${refused.length ? ' – Kern lehnte ab: ' + refused : ''}`);
  };
  // verschiedene Formen: krumme Größen, schmale und flache Bilder (Ränder größer als das Bild)
  const shapes = [[211, 157], [64, 64], [5, 401], [700, 3], [1, 1500], [1500, 1], [1031, 97]];
  const F = shapes.map(([w, h]) => [field(w, h), w, h]), all = f => () => F.map(q => f(...q));
  await same('Faltung Gauß σ 0,5', all((a, w, h) => gaussBlur(a, w, h, 0.5)));
  await same('Faltung Gauß σ 2', all((a, w, h) => gaussBlur(a, w, h, 2)));
  await same('Faltung Gauß σ 9', all((a, w, h) => gaussBlur(a, w, h, 9)));
  await same('Faltung unsymmetrisch', all((a, w, h) => convolveSep(a, w, h, Float32Array.from([0.1, 0.2, 0.5, 0.15, 0.05]), Float32Array.from([0.3, 0.6, 0.1]))));
  await same('Gauß über Boxfilter σ 20', all((a, w, h) => gaussBlur(a, w, h, 20)));
  await same('Boxfilter r 7 (beide Richtungen)', () => F.flatMap(([a, w, h]) => [true, false].map(hz => { const d = new Float32Array(w * h); boxBlur1D(a, d, w, h, 7, hz); return d; })));
  for (const s of [1, 2, 16]) await same('B3-Glättung Schritt ' + s, all((a, w, h) => b3Smooth(a, w, h, s)));
  await same('Faltung 2D 5×3', all((a, w, h) => convolve2D(a, w, h, Float32Array.from({ length: 15 }, (_, i) => (i - 3) / 50), 5, 3)));
  await same('Flächenmittelung', () => F.slice(0, 2).flatMap(([a, w, h]) => [resampleAreaCh(a, w, h, 50, 41), resampleAreaCh(a, w, h, w - 1, h - 3)]));
  const big = field(900, 700);
  for (const sh of ['square', 'diamond', 'circle']) await same('Erosion/Dilatation ' + sh, () => F.slice(0, 4).flatMap(([a, w, h]) => [1, 2, 9].flatMap(r => [true, false].map(mx => morphFilter(a, w, h, mx, sh, r)))));
  await same('Rangfilter', () => F.flatMap(([a, w, h]) => [median3x3(a, w, h), rankFilter(a, w, h, 'circle', 2, 0.5), rankFilter(a, w, h, 'square', 4, 0.7), rankFilter(a, w, h, 'circle', 7, 0.5), rankFilter(a, w, h, 'diamond', 3, 0), rankFilter(a, w, h, 'square', 1, 0.2)]));
  const rgb = new Img(211, 157, 3, [field(211, 157), field(211, 157), field(211, 157)]), T = [0.93, -0.21, 6.3, 0.2, 0.95, -3.7];
  for (const [m, tol] of [['bilinear', 0], ['bicubic', 0], ['lanczos3', 1e-7]]) await same('Affine Abbildung ' + m, async () => [...(await warpAffine(rgb, T, 240, 170, m, 0.25)).ch, ...(await warpAffine(rgb, [1, 0, 0.5, 0, 1, -0.5], 211, 157, m)).ch], tol);
  const FT = [[256, 64], [32, 128], [2, 1024], [1, 16], [1024, 256]].map(([W, H]) => [W, H, Float64Array.from(field(W, H))]);
  await same('FFT 2D hin und zurück', async () => { const o = []; for (const [W, H, src] of FT) { const re = src.slice(), im = new Float64Array(W * H); await fft2(re, im, W, H, false); o.push(re.slice(), im.slice()); await fft2(re, im, W, H, true); o.push(re, im); } return o; });
  await same('Poisson-Löser', async () => { const o = []; for (const [a, w, h] of F.slice(0, 2)) o.push(await poissonFromGradients(a, a.map(v => v * v), w, h, null, 3)); return o; });
  const tg = field(150, 90).map(v => v / 0.01);
  await same('TGV (Werte in σ)', () => { const K = rsKernel(); return [0.33, tg.map((v, i) => 0.1 + (i % 7) / 10)].map(l => (K && K.tgv(tg, 150, 90, l, 1, 2, 120)) || tgvCore(tg, 150, 90, l, 1, 2, 120)); }, 2e-2);
  // Integration: alle Verfahren, mit Rejection-Karten, wenige und viele Bilder, Lücken (0) und heiße Pixel
  const frames = n => Array.from({ length: n }, (_, k) => { const im = new Img(90, 60, 2, [field(90, 60), field(90, 60)]); for (let i = 0; i < 200; i++) im.ch[k & 1][(rng() * 5400) | 0] = i & 1 ? 0 : 0.99; for (let i = 0; i < 40; i++) im.ch[0][i] = 0; return im; });
  const f7 = frames(7), f40 = frames(40);
  for (const rejection of ['none', 'minmax', 'percentile', 'sigma', 'winsorized', 'linearfit']) await same('Integration ' + rejection, async () => {
    const o = []; for (const fr of [f7, f40]) for (const combine of rejection === 'sigma' ? ['average', 'median', 'min', 'max'] : ['average']) { const r = await integrateImages(fr, { rejection, combine, rejectionMaps: true, clipHigh: combine === 'median', sigmaLow: 2, sigmaHigh: 2 }); o.push(...r.img.ch, ...r.rejLow.ch, ...r.rejHigh.ch, Float64Array.from(r.totals.flatMap(t => [t.low, t.high, t.range]))); } return o;
  });
  const ref = gaussBlur(field(300, 240), 300, 240, 1.5), cur = (await warpAffine(new Img(300, 240, 1, [ref]), [1, 0, 1.3, 0, 1, -0.7], 300, 240, 'bicubic', 0.1)).ch[0];
  const aps = placeAPs(ref, 300, 240, 40, 0, 5);
  for (const half of [8, 20, 26]) await same('Ausrichtungspunkte ±' + half, () => Float64Array.from(matchAPs(ref, cur, 300, aps.filter(a => a.x > 40 && a.y > 40 && a.x < 260 && a.y < 200), half, 5).flatMap(m => [m.dx, m.dy, +m.edge, m.score])), 1e-9);

  if (typeof aiEllProfile === 'function') {
    await same('Ellipsenprofile', () => [[100, 80, 40, 1, 0], [3.4, 150.2, 60, 0.4, 0.7], [205.5, 1.5, 33, 0.7, 2], [120.3, 70.7, 320, 1, 0]].map(([x, y, K, q, th]) => aiEllProfile(F[0][0], 211, 157, x, y, K, q, th)));
    for (const net of ['noise', 'star', 'blur']) {
      const rec = aiFactory(net), M = NN.build(rec.spec, rec.flat), c = rec.spec.arch.cin, xs = [[96, 112], [16, 48], [80, 16]].map(([h, w]) => [Float32Array.from({ length: c * h * w }, () => g()), h, w]);
      await same('Netz ' + net, () => xs.map(([x, h, w]) => NN.infer(M, x, c, h, w)), 5e-5);
    }
    // Training: Faltung und Gradienten auf krummer Größe, ein- und mehrkanalig
    const Ly = (ci, co) => ({ n: 't', ci, co, Wr: Float32Array.from({ length: ci * co * 9 }, () => 0.2 * g()), b: Float32Array.from({ length: co }, () => 0.1 * g()) });
    const X = c => { const t = NN.T(c, 41, 37); return NN.fromPlanar(Float32Array.from({ length: c * 41 * 37 }, () => g()), c, 41, 37) || t; };
    const x5 = X(5), d3 = X(3), l = Ly(5, 3);
    await same('Faltungsschicht', () => [NN.conv(x5, l, 0.1).d, NN.conv(x5, l, null).d], 1e-5);
    const M = NN.build(aiFactory('blur').spec, aiFactory('blur').flat), xb = NN.fromPlanar(Float32Array.from({ length: 2 * 48 * 48 }, () => g()), 2, 48, 48), tgt = Float32Array.from({ length: 48 * 48 }, () => g());
    const grads = () => { const { out, tape } = NN.trainForward(M, xb), { D } = NN.lossGrad(out, tgt, null, 'l1', 48 * 48), G = NN.zeroGrads(M); NN.trainBackward(M, tape, D, G); return Object.values(G).flatMap(q => [q.W, q.b]); };
    await same('Trainingsgradienten', grads, 1e-4);
  }

  // Rückfall: gesperrter Kern, abgelehnte Eingaben und ein echter Absturz im Kern dürfen nie zu falschen Ergebnissen führen
  RS.k = real;
  ok(real.fft2(new Float64Array(12), new Float64Array(12), 3, 4, false) === undefined && real.b3(new Float32Array(10), 5, 5, 1) === undefined, 'unpassende Eingaben werden abgelehnt');
  const m0 = real.stats().mem; for (let i = 0; i < 60; i++) real.b3(big, 900, 700, 1);
  ok(real.stats().mem - m0 < 64 << 20, 'Speicher wächst bei Wiederholung nicht');
  ok(real.stats().fails === 0, 'kein Absturz im Kern');
  { const w = console.warn; let warned = 0; console.warn = () => { warned++; }; const r = real.rank(big, 900, 700, [2, 2, 2], 1, 999); console.warn = w; // Rang außerhalb → Trap
    ok(r === undefined && warned === 1 && maxDiff(real.b3(big, 900, 700, 1), await js(() => b3Smooth(big, 900, 700, 1))) === 0, 'Absturz im Kern wird abgefangen, danach rechnet er wieder richtig'); }

  if (process.env.SIDERA_BENCH) {
    const w = 3000, h = 2000, a = field(w, h), im = new Img(w, h, 1, [a]), fr = Array.from({ length: 12 }, () => new Img(1000, 700, 1, [field(1000, 700)]));
    const B = [['Gauß σ 2', () => gaussBlur(a, w, h, 2)], ['Gauß σ 9', () => gaussBlur(a, w, h, 9)], ['Gauß σ 30 (Box)', () => gaussBlur(a, w, h, 30)], ['B3-Wavelet', () => b3Smooth(a, w, h, 1)], ['Wavelet Schritt 16', () => b3Smooth(a, w, h, 16)],
      ['Erosion Quadrat r 5', () => morphFilter(a, w, h, false, 'square', 5)], ['Dilatation Kreis r 5', () => morphFilter(a, w, h, true, 'circle', 5)],
      ['Median 3×3', () => median3x3(a, w, h)], ['Rang Kreis r 2', () => rankFilter(a, w, h, 'circle', 2, 0.5)], ['Warp bikubisch', () => warpAffine(im, T, w, h, 'bicubic')], ['Warp Lanczos', () => warpAffine(im, T, w, h, 'lanczos3')], ['Warp bilinear', () => warpAffine(im, T, w, h, 'bilinear')],
      ['Verkleinern ×0,4', () => resampleAreaCh(a, w, h, 1200, 800)], ['FFT 2048²', () => fft2(new Float64Array(4194304).fill(0.5), new Float64Array(4194304), 2048, 2048, false)], ['Poisson V-Zyklus', () => poissonVCycle(new Float32Array(w * h), a, w, h)],
      ['TGV 360², 120 It.', () => { const f = a.subarray(0, 129600).map(v => v * 100), K = rsKernel(); return (K && K.tgv(f, 360, 360, 0.33, 1, 2, 120)) || tgvCore(f, 360, 360, 0.33, 1, 2, 120); }], ['Integration 12 × 0,7 MP', () => integrateImages(fr, { rejection: 'winsorized', weights: 'none' })]];
    if (typeof aiFactory === 'function') { const rec = aiFactory('noise'), M = NN.build(rec.spec, rec.flat), x = new Float32Array(3 * 384 * 384).fill(0.3); B.push(['KI-Kachel 384²', () => NN.infer(M, x, 3, 384, 384)]); }
    const best = async (f, n) => { let b = 1e9; for (let i = 0; i < n; i++) { const t = now(); await f(); b = Math.min(b, now() - t); } return b; };
    console.log('Laufzeit in ms (JS → Rust)');
    for (const [n, f] of B) { const j = await js(() => best(f, 1)), r = await best(f, 3); console.log(`  ${n.padEnd(26)} ${j.toFixed(0).padStart(6)} → ${r.toFixed(0).padStart(5)}   ×${(j / r).toFixed(1)}`); }
  }
  console.log(fails ? `\n${fails} Rust-Tests fehlgeschlagen` : '\nRust-Kern: alle Tests bestanden');
  if (fails) process.exitCode = 1;
})();
