// Engine-Tests (werden hinter die Engine-Quellen gehängt und mit Node ausgeführt)
(async () => {
  const t0 = Date.now();
  let fails = 0;
  const ok = (cond, msg) => { if (!cond) { fails++; console.log('  ✗ ' + msg); } else console.log('  ✓ ' + msg); };
  const hasNaN = img => img.ch.some(c => c.some(v => !(v === v)));
  console.log('Synthetische Szene');
  let t = Date.now();
  const sc = synthScene({ w: 640, h: 440, seed: 3 });
  const img = sc.img;
  console.log('  Zeit', Date.now() - t, 'ms');
  const st = imageStats(img);
  st.forEach((s, c) => console.log(`  Kanal ${c}: median ${s.median.toFixed(5)} madn ${s.madn.toFixed(5)} noise ${s.noise.toExponential(2)} max ${s.max.toFixed(3)}`));
  ok(st[0].median > 0.01 && st[0].median < 0.08, 'Hintergrund plausibel');
  const stf = autoSTFParams(img, true);
  console.log('  AutoSTF', JSON.stringify(stf[0]));
  ok(stf[0].m > 0 && stf[0].m < 0.1 && stf[0].c0 > 0, 'AutoSTF plausibel');
  // Median exakt?
  const arr = Float32Array.from({ length: 10001 }, (_, i) => (i * 7919) % 10001 / 10001);
  ok(Math.abs(medianOf(arr) - 0.5) < 1e-3, 'Median exakt');

  console.log('Datei-I/O');
  const f32 = writeFITS(img, sc.fits, -32, ['Test']);
  const r32 = parseFITS(f32.buffer);
  let md = 0; for (let c = 0; c < 3; c++) for (let i = 0; i < img.n; i += 97) md = Math.max(md, Math.abs(r32.img.ch[c][i] - img.ch[c][i]));
  ok(r32.img.w === 640 && r32.img.nc === 3 && md < 1e-7, 'FITS float32 Roundtrip (maxdiff ' + md + ')');
  ok(fitsKV(r32.fits).OBJECT === 'Sidera Testfeld' && fitsKV(r32.fits).XPIXSZ === 3.76, 'FITS Keywords');
  const f16 = writeFITS(img, sc.fits, 16);
  const r16 = parseFITS(f16.buffer); md = 0; for (let i = 0; i < img.n; i += 97) md = Math.max(md, Math.abs(r16.img.ch[1][i] - img.ch[1][i]));
  ok(md < 1 / 65535 + 1e-7, 'FITS 16 Bit Roundtrip (maxdiff ' + md.toExponential(2) + ')');
  const xi = writeXISF(img, sc.fits, ['Hist']);
  const rx = await parseXISF(xi.buffer); md = 0; for (let i = 0; i < img.n; i += 97) md = Math.max(md, Math.abs(rx.img.ch[2][i] - img.ch[2][i]));
  ok(rx.img.nc === 3 && md < 1e-7 && fitsKV(rx.fits).FOCALLEN === 530, 'XISF Roundtrip');
  const tf = writeTIFF(img, 16), rt = await parseTIFF(tf.buffer); md = 0; for (let i = 0; i < img.n; i += 97) md = Math.max(md, Math.abs(rt.img.ch[0][i] - img.ch[0][i]));
  ok(rt.img.w === 640 && md < 1 / 65535 + 1e-7, 'TIFF 16 Bit Roundtrip');
  const tf32 = writeTIFF(img, 32), rt32 = await parseTIFF(tf32.buffer); ok(Math.abs(rt32.img.ch[1][1234] - img.ch[1][1234]) < 1e-7, 'TIFF float Roundtrip');
  const png = await writePNG(img, 16), rp = await parsePNG(png.buffer); md = 0; for (let i = 0; i < img.n; i += 97) md = Math.max(md, Math.abs(rp.img.ch[1][i] - img.ch[1][i]));
  ok(rp.img.nc === 3 && md < 1 / 65535 + 1e-7, 'PNG 16 Bit Roundtrip');
  const gray = new Img(64, 48, 1); for (let i = 0; i < gray.n; i++) gray.ch[0][i] = (i % 64) / 63;
  const pg = await parsePNG((await writePNG(gray, 8)).buffer); ok(pg.img.nc === 1 && Math.abs(pg.img.ch[0][100] - gray.ch[0][100]) < 1 / 255, 'PNG 8 Bit Graustufen');
  // LZW-Encoder (TIFF-Variante) zum Prüfen des Decoders
  const lzwEncode = data => {
    const out = []; let bitBuf = 0, bitCnt = 0, codeLen = 9;
    const put = c => { bitBuf = (bitBuf << codeLen) | c; bitCnt += codeLen; while (bitCnt >= 8) { out.push((bitBuf >>> (bitCnt - 8)) & 255); bitCnt -= 8; } bitBuf &= (1 << bitCnt) - 1; };
    let dict = new Map(), next = 258; put(256);
    let w = String.fromCharCode(data[0]);
    for (let i = 1; i < data.length; i++) {
      const c = String.fromCharCode(data[i]), wc = w + c;
      if (dict.has(wc) || wc.length === 1) { w = wc; continue; }
      put(w.length === 1 ? w.charCodeAt(0) : dict.get(w));
      dict.set(wc, next++);
      if (next >= (1 << codeLen) && codeLen < 12) codeLen++;
      if (next >= 4093) { put(256); dict = new Map(); next = 258; codeLen = 9; }
      w = c;
    }
    put(w.length === 1 ? w.charCodeAt(0) : dict.get(w)); put(257);
    if (bitCnt > 0) out.push((bitBuf << (8 - bitCnt)) & 255);
    return Uint8Array.from(out);
  };
  const raw = Uint8Array.from({ length: 20000 }, (_, i) => (Math.sin(i / 50) * 100 + 128 + (i % 7)) & 255);
  const dec = lzwDecode(lzwEncode(raw), raw.length);
  ok(dec.every((v, i) => v === raw[i]), 'LZW-Decoder');
  const z = makeZip([{ name: 'a.fits', data: f16 }]); ok(z.size > f16.length, 'ZIP erzeugt');
  // Debayer
  const cfa = new Img(8, 8, 1); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) cfa.ch[0][y * 8 + x] = [0.8, 0.5, 0.5, 0.2][(y & 1) * 2 + (x & 1)];
  const db = debayer(cfa, 'RGGB'); ok(Math.abs(db.ch[0][27] - 0.8) < 1e-6 && Math.abs(db.ch[1][27] - 0.5) < 1e-6 && Math.abs(db.ch[2][27] - 0.2) < 1e-6, 'Debayer bilinear (Konstantfarbe)');

  console.log('Sterne & Registrierung');
  t = Date.now();
  const L = luminanceOf(img), stars = detectStars(L, img.w, img.h, { maxStars: 300 });
  const ps = psfSummary(L, img.w, img.h, stars, 30, 'gaussian'), pm = psfSummary(L, img.w, img.h, stars, 30, 'moffat');
  console.log(`  ${stars.length} Sterne, FWHM Gauß ${ps && ps.fwhm.toFixed(2)}, Moffat ${pm && pm.fwhm.toFixed(2)} β ${pm && pm.beta.toFixed(2)}, ecc ${ps && ps.ecc.toFixed(3)} (${Date.now() - t} ms)`);
  ok(stars.length > 100 && ps && Math.abs(pm.fwhm - 2.7) < 0.5, 'Sternerkennung + PSF (Soll-FWHM 2.7)');
  const ang = 0.7 * Math.PI / 180, ca = Math.cos(ang), sa = Math.sin(ang), T = [ca, -sa, 12.3, sa, ca, -7.6];
  const moved = await warpAffine(img, T, img.w, img.h, 'bicubic');
  const st2 = detectStars(luminanceOf(moved), img.w, img.h, { maxStars: 300 });
  // Referenz = moved, Ziel = img → T bildet moved-Koordinaten auf img ab
  const m = matchStarSets(st2, stars, { model: 'similarity' });
  console.log(`  Match: ${m.matches} Paare, RMS ${m.rms.toFixed(3)}, rot ${m.rotation.toFixed(3)}°, dx ${m.dx.toFixed(2)}, dy ${m.dy.toFixed(2)}`);
  ok(Math.abs(m.rotation - 0.7) < 0.02 && Math.abs(m.dx - 12.3) < 0.2 && Math.abs(m.dy + 7.6) < 0.2, 'Registrierung findet Transformation');

  console.log('PixelMath');
  const images = new Map([['Img', img]]);
  const pmo = await runPixelMath({ exprs: ['iif($T > med($T), 1, 0)'], target: img, images });
  ok(Math.abs(pmo.ch[0].reduce((a, b) => a + b, 0) / img.n - 0.5) < 0.01, 'iif/med ~ halbe Pixel');
  const pm2 = await runPixelMath({ exprs: ['k = 2; ~(~$T * ~Img) * k / k'], target: img, images, symbols: 'k' });
  ok(!hasNaN(pm2) && pm2.ch[0][500] >= img.ch[0][500], 'Variablen, Screen-Blend');
  const pm3 = await runPixelMath({ exprs: ['CIEL($T) + 0*x() + 0*y() + min(0.2, 0.3, 0.1)*0'], target: img, images });
  ok(Math.abs(pm3.ch[1][1000] - lightnessOf(img)[1000]) < 1e-5, 'CIEL()');
  ok(evalScalarExpr('SNR * (1/FWHM)^2', { SNR: 4, FWHM: 2 }) === 1, 'Skalare Ausdrücke');
  let err = null; try { await runPixelMath({ exprs: ['$T + foo'], target: img, images }); } catch (e) { err = e.message; }
  ok(err && err.includes('foo'), 'Fehlermeldung für unbekanntes Symbol');

  console.log('Prozesse (Standardparameter)');
  const small = synthScene({ w: 360, h: 260, seed: 5 }).img;
  const mono = toGray(small);
  // zweites Bild für Prozesse mit mehreren Eingaben (HDR, Mosaik, Stapeln …): dasselbe Feld um (3, 2) px verschoben, eigenes Rauschen
  const small2 = new Img(small.w, small.h, small.nc); let rs = 99; const rn = () => { rs = (rs * 1103515245 + 12345) >>> 0; return rs / 4294967296 - 0.5; };
  for (let c = 0; c < small.nc; c++) for (let y = 0; y < small.h; y++) for (let x = 0; x < small.w; x++)
    small2.ch[c][y * small.w + x] = Math.max(0, small.ch[c][Math.max(0, y - 2) * small.w + Math.max(0, x - 3)] + 0.002 * rn());
  const views = new Map([['T', { id: 'T', img: small, fits: sc.fits, meta: {} }], ['T2', { id: 'T2', img: small2, fits: [], meta: {} }], ['M', { id: 'M', img: mono, fits: [], meta: {} }]]);
  const mkCtx = (vid, img) => ({
    job: NOJOB, log: () => {}, viewId: vid, view: { id: vid, meta: {}, fits: sc.fits, preview: { x: 20, y: 20, w: 80, h: 60 } },
    getView: id => { const v = views.get(id); if (!v) throw new Error('Bild nicht gefunden: ' + id); return v; },
    getImg: id => { const v = views.get(id); if (!v) throw new Error('Bild nicht gefunden: ' + id); return v.img; },
    allImages: () => new Map([...views].map(([k, v]) => [k, v.img])), setMeta: () => {}, batch: null
  });
  const special = {
    LinearFit: { reference: 'T' }, LRGBCombination: { lum: 'M' }, ChannelCombination: { ch0: 'M', ch1: 'M', ch2: 'M' },
    NarrowbandCombination: { ha: 'M', oiii: 'M', sii: 'M' }, ImageCalibration: { targets: ['T'] }, SubframeSelector: { targets: ['T', 'M'] },
    StarAlignment: { reference: 'T', targets: ['T'] }, ImageIntegration: { targets: ['T', 'T'] }, Crop: { x: 10, y: 10, width: 300, height: 200, angle: 3 },
    TGVDenoise: { iterations: 30 }, Deconvolution: { iterations: 5 },
    InverseFourierTransform: { mag: 'T_DFT_mag', phase: 'T_DFT_phase' }, Divide: { operand: 'T2' }, MergeCFA: { c0: 'M', c1: 'M', c2: 'M', c3: 'M' }, DefectMap: { map: 'M' },
    GradientHDRComposition: { targets: ['T', 'T2'] }, GradientMergeMosaic: { targets: ['T', 'T2'] }, HDRComposition: { targets: ['T', 'T2'] },
    DynamicAlignment: { reference: 'T', target: 'T2', refPts: '50,50 300,60 180,200', tgtPts: '53,52 303,62 183,202' },
    LocalNormalization: { reference: 'T', targets: ['T2'], scale: 128 }, DrizzleIntegration: { reference: 'T', targets: ['T', 'T2'] },
    FastIntegration: { reference: 'T', targets: ['T', 'T2'] }, CometAlignment: { targets: ['T', 'T2'], x0: 100, y0: 100, x1: 104, y1: 102 },
    StarRecombination: { stars: 'T2' }, NarrowbandRGB: { ha: 'M', oiii: 'M', haK: 0.5, oiiiK: 0.5 }
  };
  { // FourierTransform → InverseFourierTransform ergibt wieder das Bild (Betrag/Phase als Ansichten mit Metadaten)
    const ft = await PROCS.FourierTransform.run(small, procDefaults('FourierTransform'), mkCtx('T', small));
    for (const o of ft.outputs) views.set(o.id, { id: o.id, img: o.img, fits: [], meta: o.meta });
    const back = (await PROCS.InverseFourierTransform.run(null, { ...procDefaults('InverseFourierTransform'), mag: 'T_DFT_mag', phase: 'T_DFT_phase' }, mkCtx('T', null))).outputs[0].img;
    let md = 0; for (let c = 0; c < 3; c++) for (let i = 0; i < small.n; i++) md = Math.max(md, Math.abs(back.ch[c][i] - small.ch[c][i]));
    ok(back.w === small.w && back.h === small.h && md < 5e-3, `Fourier hin und zurück: größte Abweichung ${md.toExponential(1)}`);
  }
  // Annotation zeichnet Text (Canvas fehlt in Node), Planeten-Prozesse brauchen ein Video – beides prüfen die Browser-Tests
  const skip = new Set(['BatchPreprocessing', 'Annotation', 'PlanetaryStacking', 'PlanetaryExport']);
  for (const id of Object.keys(PROCS)) {
    if (skip.has(id)) continue;
    const d = PROCS[id], p = procDefaults(id);
    if (d.init) d.init(p, small);
    Object.assign(p, special[id] || {});
    const input = d.kind === 'global' ? null : (id === 'Debayer' || id === 'SplitCFA' ? mono : small);
    if (id === 'Debayer') p.pattern = 'RGGB';
    const tt = Date.now();
    try {
      const r = await d.run.call(d, input, p, mkCtx('T', input));
      const outImg = r instanceof Img ? r : r && r.img;
      const outs = r && r.outputs ? r.outputs : [];
      const bad = (outImg && hasNaN(outImg)) || outs.some(o => hasNaN(o.img));
      ok(!bad && (outImg || outs.length || (r && (r.report || r.rename || r.fits))), `${id} (${Date.now() - tt} ms)` + (outImg ? ` → ${outImg.w}×${outImg.h}×${outImg.nc}` : '') + (outs.length ? ` → ${outs.map(o => o.id).join(', ')}` : ''));
    } catch (e) { fails++; console.log('  ✗ ' + id + ': ' + e.stack); }
  }
  console.log('Batch-Vorverarbeitung (Demo-Session)');
  t = Date.now();
  const ses = await synthSession({ w: 480, h: 320, lights: 8, darks: 4, flats: 4, bias: 5 });
  console.log('  Session erzeugt in', Date.now() - t, 'ms');
  t = Date.now();
  const logs = [];
  const br = await runBatchPreprocessing(ses, {}, NOJOB, m => logs.push(m));
  console.log('  ' + logs.join('\n  '));
  console.log('  Batch in', Date.now() - t, 'ms', br.result.w, br.result.h, br.result.nc);
  ok(br.result.nc === 3 && !hasNaN(br.result) && br.report.filter(r => r.registered).length >= 6, 'Batch liefert registriertes RGB-Ergebnis');
  const bst = imageStats(br.result);
  console.log('  Ergebnis-Median', bst.map(s => s.median.toFixed(4)).join(' '), 'Rauschen', bst.map(s => s.noise.toExponential(2)).join(' '));
  console.log(fails ? `\n${fails} FEHLER` : '\nAlle Tests bestanden', `(${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
