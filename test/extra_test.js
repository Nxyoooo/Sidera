// Tests der zusätzlichen Prozesse (werden hinter die Engine-Quellen gehängt und mit Node ausgeführt)
(async () => {
  let fails = 0; const t0 = Date.now();
  const ok = (c, m) => { if (!c) { fails++; console.log('  ✗ ' + m); } else console.log('  ✓ ' + m); };
  const views = new Map();
  const add = (id, img, extra = {}) => views.set(id, { id, img, fits: extra.fits || [], meta: extra.meta || {} });
  const ctxFor = id => ({ job: NOJOB, log: () => {}, viewId: id || 'Bild', view: id ? { id, fits: views.get(id).fits, meta: views.get(id).meta, preview: null } : null,
    getView: k => { const v = views.get(k); if (!v) throw new Error('Bild nicht gefunden: ' + k); return v; }, getImg: k => { const v = views.get(k); if (!v) throw new Error('Bild nicht gefunden: ' + k); return v.img; }, setMeta: () => {} });
  const run = async (id, params, target) => { const def = PROCS[id], p = procParamsMerged(id, params || {}), v = target ? views.get(target) : null;
    if (def.init && v) def.init(p, v.img); Object.assign(p, params || {});
    const r = await def.run.call(def, v && def.kind !== 'global' ? v.img : null, p, ctxFor(target)); return r instanceof Img ? { img: r } : r; };
  const finite01 = img => img.ch.every(c => { for (let i = 0; i < c.length; i++) if (!(c[i] >= -1e-6 && c[i] <= 1 + 1e-6)) return false; return true; });
  const rmsd = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s / a.length); };
  const corr = (a, b) => { let ma = 0, mb = 0; for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i]; } ma /= a.length; mb /= b.length; let sab = 0, saa = 0, sbb = 0; for (let i = 0; i < a.length; i++) { const x = a[i] - ma, y = b[i] - mb; sab += x * y; saa += x * x; sbb += y * y; } return sab / Math.sqrt(saa * sbb); };

  const sc = synthScene({ w: 360, h: 260, seed: 5 }), A = sc.img;
  const stretched = lutOp(A, [x => mtf(0.02, x)]);
  add('A', A, { fits: [{ k: 'DATE-OBS', v: '2026-01-01T20:00:00', c: '' }] }); add('S', stretched);
  const G = toGray(A); add('G', G);
  // verschobene Kopien (für Ausrichtung)
  const sh = (img, dx, dy) => warpAffine(img, [1, 0, dx, 0, 1, dy], img.w, img.h, 'bicubic', 0);
  add('B', await sh(A, 3.4, -2.1), { fits: [{ k: 'DATE-OBS', v: '2026-01-01T20:10:00', c: '' }] }); add('C', await sh(A, -1.7, 2.6), { fits: [{ k: 'DATE-OBS', v: '2026-01-01T20:20:00', c: '' }] });

  console.log('Einfache Bildprozesse:');
  const simple = [['AutoHistogram', {}, 'A'], ['AdaptiveStretch', {}, 'A'], ['ExponentialTransformation', {}, 'S'], ['ExponentialTransformation', { fn: 'smi' }, 'S'], ['DigitalDevelopment', {}, 'A'],
    ['MultiscaleAdaptiveStretch', {}, 'A'], ['SampleFormatConversion', { format: 'i8' }, 'S'], ['ACDNR', {}, 'S'], ['ATrousWaveletTransform', {}, 'S'], ['MultiscaleMedianTransform', {}, 'S'],
    ['GREYCstoration', {}, 'S'], ['NoiseGenerator', {}, 'S'], ['NoiseGenerator', { dist: 'poisson' }, 'S'], ['SimplexNoise', {}, 'S'], ['RestorationFilter', {}, 'A'], ['RestorationFilter', { filter: 'cls', model: 'moffat' }, 'A'],
    ['LarsonSekanina', { cx: 180, cy: 130 }, 'S'], ['GradientCorrection', {}, 'A'], ['GradientHDRCompression', {}, 'S'], ['GradientHDRCompression', { log: true, lum: false }, 'S'], ['Divide', { operand: 'S' }, 'A'],
    ['AssistedColorCalibration', { r: 1.1 }, 'A'], ['Crop', { left: 10, top: 5, right: 20, bottom: -10, fill: 0.2 }, 'A'], ['DefectMap', { map: 'G' }, 'A'], ['CloneStamp', {}, 'S'], ['NoOperation', {}, 'A']];
  for (const [id, prm, tg] of simple) {
    try { const t = Date.now(), r = await run(id, prm, tg); ok(r.img && finite01(r.img), `${id} ${JSON.stringify(prm)} → ${r.img.w}×${r.img.h}×${r.img.nc} (${Date.now() - t} ms)`); }
    catch (e) { ok(false, id + ': ' + e.message); }
  }
  console.log('Spezielle Prüfungen:');
  { // FFT hin und zurück
    const r = await run('FourierTransform', {}, 'A'); add('M', r.outputs[0].img, { meta: r.outputs[0].meta }); add('P', r.outputs[1].img, { meta: r.outputs[1].meta });
    const b = await run('InverseFourierTransform', { mag: 'M', phase: 'P' });
    const e = Math.max(...A.ch.map((c, k) => rmsd(c, b.outputs[0].img.ch[k])));
    ok(e < 2e-4, `FourierTransform → InverseFourierTransform: RMS-Abweichung ${e.toExponential(2)}`);
  }
  { // Poisson-Rekonstruktion ohne Kompression
    const L = luminanceOf(stretched), r = await run('GradientHDRCompression', { maxGrad: 1, minGrad: 0, exponent: 1, log: false, lum: false }, 'S');
    const c = corr(r.img.ch[0], stretched.ch[0]); ok(c > 0.995, `Poisson-Rekonstruktion: Korrelation ${c.toFixed(5)}`);
  }
  { // Kompression reduziert Dynamik großer Strukturen
    const r = await run('GradientHDRCompression', { exponent: 0.5, maxGrad: 0.2 }, 'S'); ok(r.img && finite01(r.img), 'GradientHDRCompression mit Kompression');
  }
  { // SplitCFA / MergeCFA
    const r = await run('SplitCFA', {}, 'G'); r.outputs.forEach((o, k) => add('Q' + k, o.img));
    const m = await run('MergeCFA', { c0: 'Q0', c1: 'Q1', c2: 'Q2', c3: 'Q3' }); const e = rmsd(m.outputs[0].img.ch[0], G.ch[0]);
    ok(e === 0, 'SplitCFA → MergeCFA exakt');
  }
  { // DefectMap repariert gezielt gestörte Pixel
    const bad = G.clone(), map = new Img(G.w, G.h, 1); for (let k = 0; k < 400; k++) { const i = (k * 9973) % G.n; bad.ch[0][i] = 1; map.ch[0][i] = 1; }
    add('Gbad', bad); add('Map', map); const r = await run('DefectMap', { map: 'Map', op: 'median' }, 'Gbad');
    ok(rmsd(r.img.ch[0], G.ch[0]) < rmsd(bad.ch[0], G.ch[0]) / 5, `DefectMap: Fehler ${rmsd(bad.ch[0], G.ch[0]).toFixed(4)} → ${rmsd(r.img.ch[0], G.ch[0]).toFixed(4)}`);
  }
  { // DynamicAlignment mit bekannten Punktpaaren (B ist um (3.4, −2.1) verschoben: Quelle = Ziel + d)
    const r = await run('DynamicAlignment', { reference: 'A', target: 'B', refPts: '100, 100; 200, 50; 300, 200', tgtPts: '96.6, 102.1; 196.6, 52.1; 296.6, 202.1', model: 'affine' });
    const e = rmsd(r.outputs[0].img.ch[1].subarray(20 * 360, 240 * 360), A.ch[1].subarray(20 * 360, 240 * 360)); ok(e < 0.01, `DynamicAlignment: RMS ${e.toFixed(5)}`);
  }
  { // Drizzle (Skalierung 1) und FastIntegration
    const r = await run('DrizzleIntegration', { reference: 'A', targets: ['A', 'B', 'C'], scale: 1, drop: 1, reject: 0 });
    const o = r.outputs[0].img, c = corr(o.ch[1], A.ch[1]); ok(c > 0.97, `DrizzleIntegration ×1: Korrelation ${c.toFixed(4)}`);
    const r2 = await run('DrizzleIntegration', { reference: 'A', targets: ['A', 'B', 'C'], scale: 2, drop: 0.8, reject: 4 }); ok(r2.outputs[0].img.w === 720 && finite01(r2.outputs[0].img), 'DrizzleIntegration ×2 mit Verwerfung');
    const r3 = await run('FastIntegration', { reference: 'A', targets: ['A', 'B', 'C'] }); const c3 = corr(r3.outputs[0].img.ch[1], A.ch[1]); ok(c3 > 0.97, `FastIntegration: Korrelation ${c3.toFixed(4)}`);
  }
  { // LocalNormalization: B mit künstlichem Gradienten wird an A angepasst
    const Bg = views.get('B').img.clone(); for (const ch of Bg.ch) for (let i = 0; i < ch.length; i++) ch[i] = clamp01(ch[i] * 1.3 + 0.05 * (i % 360) / 360);
    add('Bg', Bg); const r = await run('LocalNormalization', { reference: 'A', targets: ['Bg'], scale: 128 });
    const L0 = medianOf(views.get('A').img.ch[1]), L1 = medianOf(r.outputs[0].img.ch[1]); ok(Math.abs(L0 - L1) < 0.01, `LocalNormalization: Median ${L1.toFixed(4)} vs. Referenz ${L0.toFixed(4)}`);
  }
  { // CometAlignment
    const r = await run('CometAlignment', { targets: ['A', 'B', 'C'], x0: 100, y0: 100, x1: 110, y1: 104 }); ok(r.outputs.length === 4, 'CometAlignment: 3 Bilder + Stack');
  }
  { // HDR
    const dark = lutOp(A, [x => x * 0.2]); add('Dark', dark); const r = await run('HDRComposition', { targets: ['A', 'Dark'], mask: true }); ok(r.outputs.length === 2 && finite01(r.outputs[0].img), 'HDRComposition');
    const r2 = await run('GradientHDRComposition', { targets: ['S', 'Dark'] }); ok(finite01(r2.outputs[0].img), 'GradientHDRComposition');
    const half = (img, left) => { const o = img.clone(); for (const c of o.ch) for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) if (left ? x > 220 : x < 140) c[y * img.w + x] = 0; else c[y * img.w + x] = clamp01(c[y * img.w + x] + (left ? 0 : 0.05)); return o; };
    add('L', half(stretched, true)); add('R', half(stretched, false)); const r3 = await run('GradientMergeMosaic', { targets: ['L', 'R'] });
    const c = corr(r3.outputs[0].img.ch[1], stretched.ch[1]); ok(c > 0.97, `GradientMergeMosaic: Korrelation mit Original ${c.toFixed(4)}`);
  }
  { // Schmalband-Paletten: Hα-, [OIII]- und gemischte Felder eines Dual-Band-Farbbilds
    const P = new Img(60, 20, 3), px = (x0, r, g, b) => { for (let y = 0; y < 20; y++) for (let x = x0; x < x0 + 20; x++) { const i = y * 60 + x; P.ch[0][i] = r; P.ch[1][i] = g; P.ch[2][i] = b; } };
    px(0, 0.6, 0.05, 0.05); px(20, 0.05, 0.45, 0.5); px(40, 0.5, 0.4, 0.4); add('NB', P);
    const at = (img, x) => img.ch.map(c => c[10 * 60 + x]), fmt = v => v.map(q => q.toFixed(2)).join('/');
    const g = (await run('NarrowbandPalette', { fit: false }, 'NB')).img, ha = at(g, 10), o3 = at(g, 30);
    ok(ha[0] > ha[1] && ha[1] > 1.5 * ha[2] && o3[2] > o3[1] && o3[1] > o3[0], `Hubble Gold/Blau: Hα gold ${fmt(ha)}, [OIII] blau ${fmt(o3)}`);
    const L0 = rgbToLab(P).L, L1 = rgbToLab(g).L; let dL = 0; for (let i = 0; i < L0.length; i++) dL = Math.max(dL, Math.abs(L0[i] - L1[i]));
    ok(dL < 0.01, `Helligkeit beibehalten: größte Abweichung L* ${(dL * 100).toFixed(2)}`);
    const id = (await run('NarrowbandPalette', { source: 'sho', palette: 'SHO', fit: false, keepLum: false }, 'NB')).img;
    ok(Math.max(...P.ch.map((c, k) => rmsd(c, id.ch[k]))) < 1e-6, 'SHO aus SHO-Bild ändert nichts');
    const fx = (await run('NarrowbandPalette', { source: 'sho', palette: 'foraxxSHO', fit: false, keepLum: false }, 'NB')).img, [s, h, o] = at(P, 50);
    const po = o ** (1 - o), poh = (o * h) ** (1 - o * h), want = [po * s + (1 - po) * h, poh * h + (1 - poh) * o, o];
    ok(at(fx, 50).every((v, k) => Math.abs(v - want[k]) < 1e-5), `Foraxx SHO nach Formel: ${fmt(at(fx, 50))}`);
    const half = (await run('NarrowbandPalette', { amount: 0.5, fit: false, keepLum: false, palette: 'HOO' }, 'NB')).img;
    ok(finite01(half) && Math.abs(at(half, 10)[1] - 0.5 * (0.05 + at((await run('NarrowbandPalette', { fit: false, keepLum: false, palette: 'HOO' }, 'NB')).img, 10)[1])) < 1e-5, 'Stärke 0,5 mischt mit dem Original');
    add('Hm', toGray(P)); const nb = await run('NarrowbandCombination', { ha: 'Hm', oiii: 'Hm', palette: 'SHOgold' });
    ok(nb.outputs[0].img.nc === 3 && finite01(nb.outputs[0].img), 'NarrowbandCombination: Hubble Gold/Blau ohne [SII]-Bild (nachgebildet)');
  }
  { // Verwaltung
    const r = await run('NewImage', { width: 64, height: 32, space: 'rgb', v0: 0.2, v1: 0.4, v2: 0.6 }); ok(r.outputs[0].img.ch[2][5] === Float32Array.of(0.6)[0], 'NewImage');
    const f = await run('FITSHeader', { key: 'object', value: 'M 42', comment: 'Orion' }, 'A'); ok(f.fits.some(c => c.k === 'OBJECT' && c.v === 'M 42'), 'FITSHeader setzt OBJECT');
    const f2 = await run('FITSHeader', { key: 'EXPTIME', value: '300' }, 'A'); ok(f2.fits.find(c => c.k === 'EXPTIME').v === 300, 'FITSHeader erkennt Zahlen');
    const i = await run('ImageIdentifier', { id: 'neu' }, 'A'); ok(i.rename === 'neu', 'ImageIdentifier');
    const s = await run('Superbias', {}, 'G'); ok(s.outputs[0].img.w === G.w, 'Superbias');
  }
  console.log(`\n${fails ? fails + ' Fehler' : 'Alle Zusatztests bestanden'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  if (fails) process.exitCode = 1;
})().catch(e => { console.error(e); process.exitCode = 1; });
