// Qualitätsprüfung: Entrauschen, Streckungen, Restaurierung (Node, hinter Engine-Quellen)
(async () => {
  const ctx = { job: NOJOB, log: () => {}, viewId: 'X', view: null, getImg: () => null, getView: () => null, setMeta: () => {} };
  const run = async (id, p, img) => { const pp = procParamsMerged(id, p); const r = await PROCS[id].run(img, pp, ctx); return r instanceof Img ? r : r.img; };
  const sc = synthScene({ w: 400, h: 300, seed: 9 }).img, clean = lutOp(sc, [x => mtf(0.03, x)]);
  const rng = makeGauss(mulberry32(3)), noisy = clean.clone(); for (const c of noisy.ch) for (let i = 0; i < c.length; i++) c[i] = clamp01(c[i] + rng() * 0.03);
  const err = (a, b) => { let s = 0; for (let c = 0; c < a.nc; c++) for (let i = 0; i < a.n; i++) s += (a.ch[c][i] - b.ch[c][i]) ** 2; return Math.sqrt(s / a.n / a.nc); };
  console.log('Rauschen: Fehler zum sauberen Bild vorher', err(noisy, clean).toFixed(4));
  for (const [id, p] of [['ACDNR', { sigmaL: 1.5, amount: 1, lumMask: false, edge: 4 }], ['GREYCstoration', { target: 'rgb' }], ['MultiscaleMedianTransform', { target: 'rgb' }], ['ATrousWaveletTransform', { target: 'rgb' }], ['TGVDenoise', { target: 'rgb' }], ['MultiscaleLinearTransform', { target: 'rgb' }]]) {
    const r = await run(id, p, noisy); console.log(' ', id.padEnd(28), 'Fehler', err(r, clean).toFixed(4));
  }
  console.log('Streckungen (linear, Median vorher', medianOf(luminanceOf(sc)).toFixed(4) + '):');
  for (const [id, p] of [['AutoHistogram', {}], ['AdaptiveStretch', {}], ['DigitalDevelopment', {}], ['MultiscaleAdaptiveStretch', {}]]) {
    const r = await run(id, p, sc), L = luminanceOf(r); console.log(' ', id.padEnd(28), 'Median', medianOf(L).toFixed(3), 'P99.9', percentileOf(L, 0.999).toFixed(3));
  }
  const blurred = new Img(clean.w, clean.h, 3, clean.ch.map(c => gaussBlur(c, clean.w, clean.h, 1.3)));
  console.log('Restaurierung: Fehler unscharf', err(blurred, clean).toFixed(4));
  for (const p of [{ fwhm: 3.06, noise: 0.002, derDark: 0, target: 'rgb' }, { filter: 'cls', fwhm: 3.06, noise: 0.0005, derDark: 0, target: 'rgb' }]) { const r = await run('RestorationFilter', p, blurred); console.log('  RestorationFilter', p.filter || 'wiener', 'Fehler', err(r, clean).toFixed(4)); }
})();
