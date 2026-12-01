// Phasenkorrelation: sternloses Planetenscheibchen um bekannte Beträge verschieben und wiederfinden
(async () => {
  const w = 400, h = 300, ref = new Img(w, h, 1), rnd = mulberry32(7);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = Math.hypot(x - 200, (y - 150) * 1.1), band = 0.08 * Math.sin(y * 0.35) + 0.05 * Math.sin(x * 0.11 + y * 0.05);
    ref.ch[0][y * w + x] = r < 90 ? 0.55 + band - 0.25 * (r / 90) ** 4 : 0.02;
  }
  let worst = 0; const frames = [];
  for (const [dx, dy] of [[3.4, -2.7], [-7.25, 5.5], [0.6, 0.3], [12, -9.8]]) {
    const img = await warpAffine(ref, [1, 0, -dx, 0, 1, -dy], w, h, 'bicubic', 0.02);
    for (let i = 0; i < img.n; i++) img.ch[0][i] += (rnd() - 0.5) * 0.04;
    const r0 = await phaseCorrShift(ref.ch[0], img.ch[0], w, h), r = { T: await refineShift(ref.ch[0], img.ch[0], w, h, r0.T) };
    const e = Math.hypot(r.T[2] - dx, r.T[5] - dy); worst = Math.max(worst, e);
    console.log(`  soll (${dx}, ${dy})  ist (${r.T[2].toFixed(2)}, ${r.T[5].toFixed(2)})  Fehler ${e.toFixed(3)} px`);
    frames.push(img);
  }
  if (worst > 0.05) throw new Error('Phasenkorrelation zu ungenau: ' + worst);
  // FastIntegration im Automatikmodus: keine Sterne → Fallback auf Korrelation
  const views = new Map([['ref', { id: 'ref', img: ref, fits: [] }], ...frames.map((img, k) => ['f' + k, { id: 'f' + k, img, fits: [] }])]);
  const logs = [];
  const ctx = { job: NOJOB, log: m => logs.push(m), getView: id => { const v = views.get(id); if (!v) throw new Error('fehlt ' + id); return v; }, getImg: id => views.get(id).img };
  const res = await PROCS.FastIntegration.run(null, { ...procDefaults('FastIntegration'), reference: 'ref', targets: ['ref', 'f0', 'f1', 'f2', 'f3'] }, ctx);
  const out = res.outputs[0].img.ch[0]; let se = 0, n = 0;
  for (let y = 30; y < h - 30; y++) for (let x = 30; x < w - 30; x++) { const d = out[y * w + x] - ref.ch[0][y * w + x]; se += d * d; n++; }
  const rms = Math.sqrt(se / n); console.log('  FastIntegration RMS zur Referenz', rms.toFixed(4), '|', logs.filter(l => /Phasen/.test(l)).length, 'Bilder per Korrelation');
  if (rms > 0.012) throw new Error('FastIntegration-Fallback ungenau');
  console.log('Phasenkorrelation ok');
})().catch(e => { console.error(e); process.exit(1); });
