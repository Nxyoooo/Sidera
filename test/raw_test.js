// Tests für die Raw-Entwicklung (RawDevelop): Neutralität, Richtung der Regler, Wertebereich, Graubilder
const assert = (c, m) => { if (!c) { console.error('✗ ' + m); process.exitCode = 1; } else console.log('✓ ' + m); };
function testImg(w = 160, h = 120) { // Verlauf + Farbflächen + Sterne + Rauschen, gestreckt
  const img = new Img(w, h, 3), rng = mulberry32(7), g = makeGauss(rng);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, t = x / (w - 1), u = y / (h - 1);
    let r = 0.1 + 0.7 * t, gg = 0.12 + 0.5 * t * (1 - u), b = 0.15 + 0.6 * u;
    if (x > 20 && x < 50 && y > 20 && y < 50) { r = 0.8; gg = 0.2; b = 0.25; }
    if (x > 90 && x < 130 && y > 60 && y < 100) { r = 0.2; gg = 0.3; b = 0.8; }
    const s = Math.exp(-((x - 70) ** 2 + (y - 30) ** 2) / 3) * 0.9;
    img.ch[0][i] = clamp01(r + s + 0.01 * g()); img.ch[1][i] = clamp01(gg + s + 0.01 * g()); img.ch[2][i] = clamp01(b + s + 0.01 * g());
  }
  return img;
}
const mean = a => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i]; return s / a.length; };
const run = async (img, o) => rawDevelopRun(img, procParamsMerged('RawDevelop', o), { job: NOJOB });
const finite = im => im.ch.every(c => c.every(v => v >= 0 && v <= 1 && v === v));
(async () => {
  const img = testImg(), L0 = mean(luminanceOf(img));
  const id = await run(img, {});
  assert(id.ch.every((c, k) => c.every((v, i) => v === img.ch[k][i])), 'Standardwerte ändern nichts');
  assert(rawIsNeutral(procParamsMerged('RawDevelop', { hslMode: 'lum', cgRegion: 'high', vigStyle: 'paint', grainSize: 70 })), 'Nur Anzeige-/Unterregler gelten als neutral');
  // Belichtung
  const e1 = await run(img, { exposure: 1 }), e2 = await run(img, { exposure: -1 });
  assert(mean(luminanceOf(e1)) > L0 + 0.05 && mean(luminanceOf(e2)) < L0 - 0.05, 'Belichtung hellt auf/dunkelt ab');
  // Temperatur: wärmer = mehr Rot, weniger Blau
  const t1 = await run(img, { temp: 60 });
  assert(mean(t1.ch[0]) > mean(img.ch[0]) && mean(t1.ch[2]) < mean(img.ch[2]), 'Temperatur + macht wärmer');
  const ti = await run(img, { tint: 60 });
  assert(mean(ti.ch[1]) < mean(img.ch[1]), 'Tönung + nimmt Grün weg (magenta)');
  // Kontrast: Standardabweichung der Helligkeit steigt
  const sd = a => { const m = mean(a); let s = 0; for (const v of a) s += (v - m) ** 2; return Math.sqrt(s / a.length); };
  const c1 = await run(img, { contrast: 60 }), c2 = await run(img, { contrast: -60 }), S0 = sd(luminanceOf(img));
  assert(sd(luminanceOf(c1)) > S0 * 1.05 && sd(luminanceOf(c2)) < S0 * 0.95, 'Kontrast wirkt in beide Richtungen');
  // Tiefen hellen dunkle Bereiche auf, Lichter dämpfen helle
  const sh = await run(img, { shadows: 80 }), hl = await run(img, { highlights: -80 }), L = luminanceOf(img), Ls = luminanceOf(sh), Lh = luminanceOf(hl);
  let dDark = 0, nD = 0, dBright = 0, nB = 0;
  for (let i = 0; i < L.length; i++) { if (L[i] < 0.25) { dDark += Ls[i] - L[i]; nD++; } if (L[i] > 0.6) { dBright += Lh[i] - L[i]; nB++; } }
  assert(dDark / nD > 0.02, 'Tiefen + hellt Schatten auf (' + (dDark / nD).toFixed(3) + ')');
  assert(dBright / nB < -0.02, 'Lichter − dunkelt helle Bereiche ab (' + (dBright / nB).toFixed(3) + ')');
  // Weiß/Schwarz
  const wh = await run(img, { whites: 80 }), bk = await run(img, { blacks: -80 });
  assert(Math.max(...luminanceOf(wh)) >= Math.max(...L) && mean(luminanceOf(bk)) < L0, 'Weiß/Schwarz verschieben die Enden');
  // Sättigung/Dynamik
  const chroma = im => { let s = 0; for (let i = 0; i < im.n; i++) { const r = im.ch[0][i], g = im.ch[1][i], b = im.ch[2][i]; s += Math.max(r, g, b) - Math.min(r, g, b); } return s / im.n; };
  const C0 = chroma(img), s1 = await run(img, { saturation: 50 }), s0 = await run(img, { saturation: -100 }), v1 = await run(img, { vibrance: 60 });
  assert(chroma(s1) > C0 * 1.2 && chroma(s0) < 0.01 && chroma(v1) > C0 * 1.05, 'Sättigung/Dynamik (' + [C0, chroma(s1), chroma(s0), chroma(v1)].map(v => v.toFixed(3)).join(' / ') + ')');
  // Monochrom
  const mo = await run(img, { profile: 'mono' });
  assert(chroma(mo) < 0.01, 'Profil Monochrom ergibt Graustufen');
  // Farbmischer: Blau-Luminanz senkt das blaue Feld, das rote bleibt
  const hb = await run(img, { lumBlue: -100 }), at = (im, x, y) => LUMW[0] * im.ch[0][y * im.w + x] + LUMW[1] * im.ch[1][y * im.w + x] + LUMW[2] * im.ch[2][y * im.w + x];
  assert(at(hb, 110, 80) < at(img, 110, 80) - 0.03 && Math.abs(at(hb, 35, 35) - at(img, 35, 35)) < 0.01, 'Farbmischer wirkt nur auf Blau');
  const hr = await run(img, { hueRed: 100 });
  { const i = 35 * img.w + 35; assert(hr.ch[1][i] > img.ch[1][i] + 0.02, 'Farbton Rot + schiebt Richtung Orange'); }
  // Color-Grading: blaue Tiefen
  const cg = await run(img, { cgShHue: 240, cgShSat: 80 });
  { let d = 0, nn = 0; for (let i = 0; i < img.n; i++) if (L[i] < 0.3) { d += (cg.ch[2][i] - cg.ch[0][i]) - (img.ch[2][i] - img.ch[0][i]); nn++; } assert(d / nn > 0.01, 'Color-Grading färbt die Tiefen'); }
  // Klarheit, Struktur, Dunst, Schärfen, Rauschreduzierung, Effekte, Kalibrierung, Optik: endlich und im Wertebereich
  const all = await run(img, { clarity: 70, texture: 50, dehaze: 40, sharpAmount: 80, sharpMask: 30, nrLum: 50, nrColor: 50, grain: 30, vigAmount: -50, lensVig: 40, defPurple: 8, defGreen: 6, caRemove: true, calRedHue: 30, calBlueSat: -40, calShadowTint: 20, pcHighlights: -30, pcShadows: 30, curves: { K: [[0, 0], [0.5, 0.6], [1, 1]], R: [[0, 0], [1, 1]], G: [[0, 0], [1, 1]], B: [[0, 0], [0.5, 0.45], [1, 1]] } });
  assert(finite(all), 'Alle Regler zusammen: Werte endlich und in [0, 1]');
  const dz = await run(img, { dehaze: 60 }), dzn = await run(img, { dehaze: -60 });
  assert(mean(luminanceOf(dz)) < L0 && sd(luminanceOf(dz)) > S0 && mean(luminanceOf(dzn)) > L0, 'Dunst entfernen +/−');
  const nr = await run(img, { nrLum: 80 }), noise = im => noiseSigma(luminanceOf(im), im.w, im.h);
  assert(noise(nr) < noise(img) * 0.8, 'Rauschreduzierung senkt das Rauschen (' + noise(img).toExponential(2) + ' → ' + noise(nr).toExponential(2) + ')');
  const vg = await run(img, { vigAmount: -80 }), cr = (im, x, y) => at(im, x, y);
  assert(cr(vg, 2, 2) < cr(img, 2, 2) - 0.02 && Math.abs(cr(vg, 80, 60) - cr(img, 80, 60)) < 0.005, 'Vignettierung dunkelt nur die Ecken');
  // Querfehler: künstlich verschobener Rotkanal wird erkannt
  { const ca = testImg(320, 240), R = ca.ch[0].slice(), s = 0.0015, cx = 159.5, cy = 119.5, smp = makeSampler('bicubic');
    for (let y = 0; y < 240; y++) for (let x = 0; x < 320; x++) { const v = smp(R, 320, 240, cx + (x - cx) / (1 + s), cy + (y - cy) / (1 + s)); ca.ch[0][y * 320 + x] = v === v ? v : R[y * 320 + x]; }
    const E = [ca.ch[0].slice(), ca.ch[1].slice(), ca.ch[2].slice()], r = rawLateralCA(E, 320, 240);
    assert(Math.abs(r.r - s) < 6e-4, 'Querfehler erkannt (R ' + r.r.toExponential(2) + ', soll ' + s + ')'); }
  // Graubild
  const g1 = new Img(80, 60, 1); for (let i = 0; i < g1.n; i++) g1.ch[0][i] = (i % 80) / 80;
  const gm = await run(g1, { exposure: 0.5, contrast: 30, clarity: 20, temp: 50, saturation: 30 });
  assert(gm.nc === 1 && finite(gm) && mean(gm.ch[0]) > mean(g1.ch[0]), 'Graubild bleibt einkanalig und wird heller');
  // Automatisch
  const flat = new Img(100, 80, 3); for (let i = 0; i < flat.n; i++) { const v = 0.2 + 0.5 * (i % 100) / 100; flat.ch[0][i] = flat.ch[1][i] = flat.ch[2][i] = v; }
  const au = rawAutoTone(flat);
  assert(au.blacks < 0 && au.whites > 0, 'Automatisch spreizt ein flaues Bild (' + JSON.stringify(au) + ')');
  // Tempo
  const big = testImg(1200, 800), t0 = Date.now();
  await run(big, { exposure: 0.3, contrast: 20, highlights: -40, shadows: 30, clarity: 25, vibrance: 20, hueBlue: 10 });
  console.log('Tempo 1200×800 (Echtzeit-Vorschau-Größe): ' + (Date.now() - t0) + ' ms');
  console.log(process.exitCode ? 'FEHLER' : 'Alle Raw-Tests bestanden');
})();
