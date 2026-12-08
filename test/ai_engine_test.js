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
  // 4b) Bildfehler-Messung: Sternfeld mit Farbquerfehler (Rot +10‱, Blau −12‱ um die Mitte) und unschärferem Blau
  t = Date.now();
  let rs = 99; const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return ((rs >>> 0) % 1e9) / 1e9; };
  const starField = (w, h, n, sc, fwx, fwy, ang, seed) => { // elliptische Gauß-Sterne je Kanal (fwx/fwy je Kanal), Skalierung sc je Kanal
    rs = seed; const im = new Img(w, h, 3), cx = (w - 1) / 2, cy = (h - 1) / 2, ca = Math.cos(ang), sa = Math.sin(ang);
    for (let c = 0; c < 3; c++) im.ch[c].fill(0.05);
    for (let s = 0; s < n; s++) {
      const x = 12 + rnd() * (w - 24), y = 12 + rnd() * (h - 24), A = 0.03 + 0.5 * rnd() ** 3;
      for (let c = 0; c < 3; c++) {
        const xs = x + sc[c] * (x - cx), ys = y + sc[c] * (y - cy), sx = fwx[c] / 2.3548, sy = fwy[c] / 2.3548, C = im.ch[c];
        for (let yy = Math.max(0, Math.floor(ys - 10)); yy <= Math.min(h - 1, ys + 10); yy++) for (let xx = Math.max(0, Math.floor(xs - 10)); xx <= Math.min(w - 1, xs + 10); xx++) {
          const u = (xx - xs) * ca + (yy - ys) * sa, v = -(xx - xs) * sa + (yy - ys) * ca; C[yy * w + xx] += A * Math.exp(-u * u / (2 * sx * sx) - v * v / (2 * sy * sy));
        }
      }
    }
    for (let c = 0; c < 3; c++) for (let i = 0; i < w * h; i++) im.ch[c][i] = clamp01(im.ch[c][i] + 0.002 * (rnd() + rnd() + rnd() - 1.5));
    return im;
  };
  const caImg = starField(900, 640, 450, [0.001, 0, -0.0012], [2.4, 2.3, 3.0], [2.4, 2.3, 3.0], 0, 99), W9 = caImg.w, H9 = caImg.h;
  const fld = aiPsfField(caImg, luminanceOf(caImg), { channels: true }), lca = aiLateralCA(fld.pairs, W9, H9), rc = Math.hypot(W9 - 1, H9 - 1) / 2;
  ok(fld.chan && fld.chan[2].ratio > 1.12 && Math.abs(fld.chan[0].ratio - 1) < 0.08, `Unschärfe je Kanal erkannt: R ${fld.chan[0].ratio.toFixed(2)} · G ${fld.chan[1].ratio.toFixed(2)} · B ${fld.chan[2].ratio.toFixed(2)}`);
  ok(Math.abs(lca[0].s - 0.001) < 1.5e-4 && Math.abs(lca[1].s + 0.0012) < 1.5e-4, `Farbquerfehler gemessen: Rot ${(lca[0].s * 1e4).toFixed(1)}‱ (10), Blau ${(lca[1].s * 1e4).toFixed(1)}‱ (−12) – Ecke ${(lca[0].s * rc).toFixed(2)} / ${(lca[1].s * rc).toFixed(2)} px`);
  const fixed = caImg.clone(); fixed.ch[0] = aiApplyCA(caImg.ch[0], W9, H9, lca[0]); fixed.ch[2] = aiApplyCA(caImg.ch[2], W9, H9, lca[1]);
  const lca2 = aiLateralCA(aiPsfField(fixed, luminanceOf(fixed), { channels: true }).pairs, W9, H9);
  ok(lca2[0].max < 0.1 && lca2[1].max < 0.1, `Farbquerfehler ausgeglichen: Rest in den Ecken ${lca2[0].max.toFixed(3)} / ${lca2[1].max.toFixed(3)} px (${Date.now() - t} ms)`);
  // 4c) Form der PSF: Sterne 3,4 × 2,0 px, große Achse bei 30° → gerichtete Elongation ≈ 0,41 bei 30°
  const elImg = starField(700, 500, 260, [0, 0, 0], [3.4, 3.4, 3.4], [2.0, 2.0, 2.0], Math.PI / 6, 7), elF = aiPsfField(elImg, luminanceOf(elImg), {});
  const elA = ((Math.atan2(elF.e2, elF.e1) / 2) * 180 / Math.PI + 180) % 180, elE = Math.hypot(elF.e1, elF.e2);
  ok(Math.abs(elA - 30) < 5 && Math.abs(elE - 0.41) < 0.1, `Gerichtete Elongation gemessen: ${elE.toFixed(2)} bei ${elA.toFixed(0)}° (Soll 0,41 bei 30°)`);
  // 4e) Längliche Sterne runden: Richardson-Lucy entlang der gemessenen Richtung, ohne dunkle Flecken unter dem Hintergrund
  t = Date.now();
  const elL = luminanceOf(elImg), { mask: elM } = aiStarMask(elL, elImg.w, elImg.h, elF.fwhm);
  const rnd4 = await aiRoundStars(elImg.ch.slice(0, 3), elImg.w, elImg.h, elF.grid, elF, elM, NOJOB), rImg = elImg.clone(); for (let c = 0; c < 3; c++) rImg.ch[c] = rnd4.chs[c];
  const elR = aiPsfField(rImg, luminanceOf(rImg), {}), elE2 = Math.hypot(elR.e1, elR.e2), low = im => im.ch[1].reduce((n, v) => n + (v < 0.045 ? 1 : 0), 0);
  ok(elE2 < 0.7 * elE && elR.fwhm < elF.fwhm && low(rImg) <= low(elImg) + 20, `Längliche Sterne gerundet: Elongation ${elE.toFixed(2)} → ${elE2.toFixed(2)}, FWHM ${elF.fwhm.toFixed(2)} → ${elR.fwhm.toFixed(2)} px, Pixel unter dem Hintergrund ${low(elImg)} → ${low(rImg)} (${Date.now() - t} ms)`);
  // 4f) Kometenförmige Sterne (Nachführsprung: helle Spitze, ausklingender Schweif 8 px): gemessene Stern-PSF → Formkern →
  // beschleunigter Richardson-Lucy; runde Sterne lösen nichts aus
  t = Date.now();
  const comet = (() => {
    rs = 31; const w = 520, h = 400, im = new Img(w, h, 3), ang = -0.44, ca = Math.cos(ang), sa = Math.sin(ang), sg = 2.2 / 2.3548, pts = [];
    let sw = 0; for (let k = 0; k < 40; k++) { const tt = (k + 0.5) / 40, q = Math.exp(-2.2 * tt); pts.push([8 * tt, q]); sw += q; }
    for (let c = 0; c < 3; c++) im.ch[c].fill(0.02);
    for (let s = 0; s < 320; s++) {
      const x = 14 + rnd() * (w - 34), y = 14 + rnd() * (h - 28), A = 0.03 + 0.4 * rnd() ** 3;
      for (const [d, q] of pts) { const px = x + d * ca, py = y + d * sa, a = A * q / sw * 8;
        for (let yy = Math.max(0, Math.floor(py - 5)); yy <= Math.min(h - 1, py + 5); yy++) for (let xx = Math.max(0, Math.floor(px - 5)); xx <= Math.min(w - 1, px + 5); xx++) {
          const v = a * Math.exp(-((xx - px) ** 2 + (yy - py) ** 2) / (2 * sg * sg)); for (let c = 0; c < 3; c++) im.ch[c][yy * w + xx] += v;
        } }
    }
    for (let c = 0; c < 3; c++) for (let i = 0; i < w * h; i++) im.ch[c][i] = clamp01(im.ch[c][i] + 0.0015 * (rnd() + rnd() + rnd() - 1.5));
    return im;
  })();
  const cL = luminanceOf(comet), cE = aiEmpiricalPSF(cL, comet.w, comet.h);
  const cS = await aiShapeCorrect(comet, cL, cE, NOJOB), cE2 = aiEmpiricalPSF(cS.L, comet.w, comet.h);
  const rE = aiEmpiricalPSF(luminanceOf(caImg), caImg.w, caImg.h);
  ok(cE && aiShapeStrong(cE.glob.st) && cE2 && cE2.glob.st.ratio < cE.glob.st.ratio - 0.25 && cE2.glob.st.off < 0.6 * cE.glob.st.off && rE && !aiShapeStrong(rE.glob.st),
    `Kometensterne gerundet: Achsenverhältnis ${cE?.glob.st.ratio.toFixed(2)} → ${cE2?.glob.st.ratio.toFixed(2)}, Versatz Spitze–Schwerpunkt ${cE?.glob.st.off.toFixed(2)} → ${cE2?.glob.st.off.toFixed(2)} px; runde Sterne ${rE?.glob.st.ratio.toFixed(2)} (keine Korrektur) (${Date.now() - t} ms)`);
  // 4g) Sterngröße in hellen Nebeln: 12 Sterne (3,5 px) zwischen 90 Nebelknoten (8–14 px) → die Sterne zählen;
  // ein gewöhnliches Sternfeld mit Ausreißern bleibt ganz
  rs = 5; const nebF = [...Array.from({ length: 12 }, () => 3.5 * (0.92 + 0.16 * rnd())), ...Array.from({ length: 90 }, () => 8 + 6 * rnd())];
  const fldF = [...Array.from({ length: 200 }, () => 2.2 * (0.85 + 0.3 * rnd())), ...Array.from({ length: 15 }, () => 4 + 8 * rnd())];
  const [nLo, nHi] = aiCompactRange(nebF), [fLo, fHi] = aiCompactRange(fldF), nebM = aiMedian(nebF.filter(v => v >= nLo && v <= nHi)), fldM = aiMedian(fldF.filter(v => v >= fLo && v <= fHi));
  ok(Math.abs(nebM - 3.5) < 0.3 && Math.abs(fldM - 2.2) < 0.15 && fldF.filter(v => v >= fLo && v <= fHi).length >= 200, `Sterngröße zwischen Nebelknoten: ${nebM.toFixed(2)} px (Soll 3,5), Sternfeld ${fldM.toFixed(2)} px (Soll 2,2)`);
  // 4d) PSFField: neun Bereiche + Mosaik
  const pf = PROCS.PSFField.run(caImg, procDefaults('PSFField'), ctx('f'));
  ok(pf.report.rows.length >= 10 && pf.outputs[0].img.w > 3 * 100 && pf.overlay.stars.length > 50, `PSFField: ${pf.report.rows.length} Zeilen, Mosaik ${pf.outputs[0].img.w}×${pf.outputs[0].img.h}, ${pf.overlay.stars.length} Sterne`);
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
