{ const rnd = mulberry32(5), W = 1280, H = 720, N = 40;
  const base = new Float32Array(W * H); for (let i = 0; i < base.length; i++) base[i] = rnd();
  const t1 = gaussBlur(base, W, H, 6), t2 = gaussBlur(base, W, H, 1.5), tex = new Float32Array(W * H);
  for (let i = 0; i < tex.length; i++) tex[i] = clamp01(0.45 + 3 * (t1[i] - 0.5) + 0.8 * (t2[i] - 0.5));
  const frames = [];
  for (let k = 0; k < N; k++) { const s = 0.7 + 1.8 * rnd(), b = gaussBlur(tex, W, H, s), f = new Img(W, H, 1), dx = 8 * (rnd() - 0.5), dy = 8 * (rnd() - 0.5);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) f.ch[0][y * W + x] = clamp01(sampleBilin(b, W, H, x - dx - Math.sin(y / 70 + k) * 1.2, y - dy - Math.cos(x / 90 + k) * 1.2) + 0.02 * (rnd() - 0.5));
    frames.push(f); }
  const src = imageListSource('mond', N, W, H, 1, i => frames[i]);
  (async () => { const t0 = Date.now(), r = await planetaryStack(src, { ...procDefaults('PlanetaryStacking'), mode: 'surface', keep: 50 }, NOJOB);
    console.log(`  Mond 1280×720 × ${N}: ${r.info.aps} APs, ${((Date.now() - t0) / 1000).toFixed(1)} s, lokale Korrektur ${r.info.medLocal.toFixed(2)} px`);
    if (r.info.aps > MAX_APS) throw new Error('zu viele APs'); })().catch(e => { console.error(e); process.exit(1); }); }
