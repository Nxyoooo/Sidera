// KI-Tests (hinter Engine- und KI-Quellen gehängt, mit Node ausgeführt)
(async () => {
  const fs = require('fs');
  let fails = 0;
  const ok = (cond, msg) => { if (!cond) { fails++; console.log('  ✗ ' + msg); } else console.log('  ✓ ' + msg); };
  const rms = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s / a.length); };
  const ctx = id => ({ job: NOJOB, log: () => {}, viewId: id });
  // 1) Parität mit NumPy (Referenz aus ai/make_ref.py)
  const ref = require('path').join(process.env.SIDERA_ROOT || process.cwd(), 'test', 'nn_ref') + '/';
  if (fs.existsSync(ref + 'meta.json')) {
    const rd = f => { const b = fs.readFileSync(ref + f); return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4); };
    const meta = JSON.parse(fs.readFileSync(ref + 'meta.json', 'utf8'));
    for (const net of ['noise', 'star', 'blur']) {
      const rec = aiFactory(net), M = NN.build(rec.spec, rec.flat), [c, h, w] = meta[net].shape;
      const y = NN.toPlanar(NN.forward(M, NN.fromPlanar(rd(net + '_x.bin'), c, h, w))), yr = rd(net + '_y.bin');
      let md = 0; for (let i = 0; i < y.length; i++) md = Math.max(md, Math.abs(y[i] - yr[i]));
      ok(md < 1e-3, `${net}: JS-Vorwärtsrechnung = NumPy (max. Abweichung ${md.toExponential(1)})`);
    }
  } else console.log('  (keine NumPy-Referenz vorhanden)');
  // 2) NoiseX: synthetische Szene mit bekanntem rauschfreiem Original
  let t = Date.now();
  const clean = synthScene({ w: 384, h: 320, seed: 11, noise: false }).img, noisy = synthScene({ w: 384, h: 320, seed: 11 }).img;
  const nx = await PROCS.NoiseX.run(noisy, procDefaults('NoiseX'), ctx('n'));
  const c1 = clean.ch[1], med = medianOf(c1.slice()), bgIdx = []; for (let i = 0; i < c1.length; i++) if (c1[i] < med + 0.01) bgIdx.push(i);
  const pick = a => Float32Array.from(bgIdx, i => a[i]);
  const r0 = rms(pick(noisy.ch[1]), pick(c1)), r1 = rms(pick(nx.ch[1]), pick(c1));
  ok(r1 < 0.6 * r0, `NoiseX senkt den Fehler zum rauschfreien Original (Hintergrund/Nebel): ${r0.toExponential(2)} → ${r1.toExponential(2)} (${Date.now() - t} ms)`);
  const Lc = luminanceOf(clean), Lx = luminanceOf(nx), pk = detectStars(Lc, clean.w, clean.h, { sensitivity: 10, maxStars: 200 }).filter(s => !s.sat && s.fwhm < 8).slice(0, 15);
  const ratios = pk.map(s => { const k = Math.round(s.y) * clean.w + Math.round(s.x); return Lx[k] / Lc[k]; }), worst = Math.max(...ratios.map(r => Math.abs(r - 1)));
  ok(worst < 0.06, `NoiseX erhält Sternspitzen (max. Abweichung ${(100 * worst).toFixed(1)} % bei ${pk.length} Sternen)`);
  ok(nx.ch.every(c => c.every(v => v >= 0 && v <= 1)), 'NoiseX: Werte im Bereich 0…1');
  // 3) StarX: Sterne weg, Hintergrund bleibt
  t = Date.now();
  const sx = await PROCS.StarX.run(noisy, procDefaults('StarX'), ctx('s'));
  const L0 = luminanceOf(noisy), L1 = luminanceOf(sx.img);
  const n0 = detectStars(L0, noisy.w, noisy.h, { sensitivity: 10, maxStars: 5000 }).length, n1 = detectStars(L1, noisy.w, noisy.h, { sensitivity: 10, maxStars: 5000 }).length;
  ok(n1 < 0.35 * n0, `StarX entfernt Sterne: ${n0} → ${n1} erkannte Sterne (${Date.now() - t} ms)`);
  const m0 = medianOf(L0.slice()), m1 = medianOf(L1.slice());
  ok(Math.abs(m1 - m0) < 0.15 * m0, `StarX erhält den Hintergrund (Median ${m0.toFixed(4)} → ${m1.toFixed(4)})`);
  ok(sx.outputs && sx.outputs[0].img.ch[0].some(v => v > 0), 'StarX liefert ein Nur-Sterne-Bild');
  // 4) BlurX: unscharfe Szene → kleinere gemessene PSF
  t = Date.now();
  const soft = synthScene({ w: 384, h: 320, seed: 12, fwhm: 4.2 }).img;
  const Ls = luminanceOf(soft), f0 = psfSummary(Ls, soft.w, soft.h, detectStars(Ls, soft.w, soft.h, { sensitivity: 8, maxStars: 300, maxEcc: 0.6 }), 40, 'moffat').fwhm;
  const bx = await PROCS.BlurX.run(soft, Object.assign(procDefaults('BlurX'), { sharpenStars: 1, sharpenNonstellar: 1 }), ctx('b'));
  const Lb = luminanceOf(bx), f1 = psfSummary(Lb, soft.w, soft.h, detectStars(Lb, soft.w, soft.h, { sensitivity: 8, maxStars: 300, maxEcc: 0.6 }), 40, 'moffat').fwhm;
  ok(f1 < 0.85 * f0, `BlurX verkleinert die PSF: FWHM ${f0.toFixed(2)} → ${f1.toFixed(2)} px (${Date.now() - t} ms)`);
  // 5) Training im Kern (ohne Worker): Verlust sinkt bei festem Ausschnitt
  const rec = aiFactory('noise'), M = NN.build(rec.spec, rec.flat), st = {}, P = 32;
  const xs = new Float32Array(3 * P * P), ys = new Float32Array(3 * P * P);
  for (let c = 0; c < 3; c++) for (let i = 0; i < P * P; i++) { const v = Math.sin(i * 0.07 + c) * 2; ys[c * P * P + i] = v; xs[c * P * P + i] = v + (((i * 7919 + c * 104729) % 997) / 997 - 0.5) * 1.5; }
  const losses = [];
  for (let s = 0; s < 8; s++) { const G = NN.zeroGrads(M), r = NN.trainForward(M, NN.fromPlanar(xs, 3, P, P)), lg = NN.lossGrad(r.out, ys, null, 'l2', 3 * P * P); NN.trainBackward(M, r.tape, lg.D, G); NN.adam(M, G, st, 1e-3); losses.push(lg.L); }
  ok(losses[7] < losses[0], `Training (Adam) senkt den Verlust: ${losses[0].toFixed(4)} → ${losses[7].toFixed(4)}`);
  console.log(fails ? `${fails} KI-Test(s) fehlgeschlagen` : 'Alle KI-Tests bestanden');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
