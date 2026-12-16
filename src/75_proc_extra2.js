// =====================================================================
//  Weitere Prozesse (Teil 2): Vorverarbeitung, Geometrie, Retusche, Bildverwaltung
// =====================================================================
const nums2 = s => String(s || '').split(/[;\n]+/).map(q => q.split(/[,\s]+/).filter(Boolean).map(Number)).filter(q => q.length >= 2 && q.every(isFinite));
function fitsDateOf(fits) {
  const c = (fits || []).find(q => q.k === 'DATE-OBS' || q.k === 'DATE-BEG'); if (!c || !c.v) return NaN;
  const s = String(c.v).trim(); return Date.parse(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z');
}
function robustStats(ch) { const s = sampleOf(ch, 5e5), m = medianOf(s); return [m, Math.max(1e-7, madOf(s, m) * 1.4826)]; }

// =====================================================================
//  Geometrie
// =====================================================================
defProc({
  id: 'Crop', cat: 'geometry', short: 'Margins', geometry: true,
  desc: 'Beschneidet oder erweitert das Bild um feste Ränder (positive Werte schneiden ab, negative fügen Fläche mit dem Füllwert hinzu).',
  params: [pInt('left', 'Links (px)', 0, -20000, 20000), pInt('top', 'Oben (px)', 0, -20000, 20000), pInt('right', 'Rechts (px)', 0, -20000, 20000), pInt('bottom', 'Unten (px)', 0, -20000, 20000),
    pNum('fill', 'Füllwert', 0, 0, 1, 0.001)],
  run(img, p) {
    const W = img.w - p.left - p.right, H = img.h - p.top - p.bottom;
    if (W < 1 || H < 1) throw new Error('Die Ränder sind größer als das Bild');
    const out = img.crop(p.left, p.top, W, H);
    if (p.fill > 0 && (p.left < 0 || p.top < 0 || p.right < 0 || p.bottom < 0)) for (const d of out.ch) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const sx = x + p.left, sy = y + p.top; if (sx < 0 || sy < 0 || sx >= img.w || sy >= img.h) d[y * W + x] = p.fill;
    }
    return out;
  }
});
defProc({
  id: 'SplitCFA', cat: 'geometry', short: 'SplitCFA', kind: 'create',
  desc: 'Zerlegt ein CFA-Rohbild (Bayer-Matrix) in vier Teilbilder halber Größe – eines pro Position der 2×2-Matrix (CFA0 = oben links, CFA1 = oben rechts, CFA2 = unten links, CFA3 = unten rechts).',
  params: [],
  run(img, p, ctx) {
    if (img.nc !== 1) throw new Error('SplitCFA benötigt ein einkanaliges CFA-Rohbild');
    const w2 = Math.floor(img.w / 2), h2 = Math.floor(img.h / 2), s = img.ch[0], outputs = [];
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([ox, oy], k) => {
      const o = new Img(w2, h2, 1), d = o.ch[0];
      for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) d[y * w2 + x] = s[(2 * y + oy) * img.w + 2 * x + ox];
      outputs.push({ id: ctx.viewId + '_CFA' + k, img: o });
    });
    return { outputs };
  }
});
defProc({
  id: 'MergeCFA', cat: 'geometry', short: 'MergeCFA', kind: 'global',
  desc: 'Setzt vier Teilbilder (z. B. aus SplitCFA, einzeln bearbeitet) wieder zu einem CFA-Rohbild doppelter Größe zusammen.',
  params: [pView('c0', 'CFA0 (oben links)', { filter: 'mono' }), pView('c1', 'CFA1 (oben rechts)', { filter: 'mono' }), pView('c2', 'CFA2 (unten links)', { filter: 'mono' }),
    pView('c3', 'CFA3 (unten rechts)', { filter: 'mono' }), pText('name', 'Name des neuen Bildes', 'CFA')],
  run(_, p, ctx) {
    const parts = [p.c0, p.c1, p.c2, p.c3].map(id => ctx.getImg(id)), w2 = parts[0].w, h2 = parts[0].h;
    for (const q of parts) if (!q.sameSize(parts[0])) throw new Error('Alle Kanäle müssen dieselbe Größe haben');
    const out = new Img(w2 * 2, h2 * 2, 1), d = out.ch[0];
    [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([ox, oy], k) => { const s = parts[k].ch[0]; for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) d[(2 * y + oy) * out.w + 2 * x + ox] = s[y * w2 + x]; });
    return { outputs: [{ id: p.name || 'CFA', img: out }] };
  }
});
defProc({
  id: 'DynamicAlignment', cat: 'preproc', short: 'DynAlign', kind: 'global',
  desc: 'Manuelle Registrierung über Punktpaare: dieselben Sterne im Referenz- und im Zielbild antippen (gleiche Reihenfolge). Ab 1 Paar Verschiebung, ab 2 Ähnlichkeit, ab 3 affin – für Bilder, bei denen die automatische Sternerkennung versagt.',
  params: [pView('reference', 'Referenzbild'), pView('target', 'Zielbild'), pText('refPts', 'Punkte im Referenzbild (x, y; …)', ''), pText('tgtPts', 'Punkte im Zielbild (x, y; …)', ''),
    pSel('model', 'Transformation', 'similarity', [['translation', 'Nur Verschiebung'], ['similarity', 'Ähnlichkeit (Drehung + Skalierung)'], ['affine', 'Affin']]), pSel('interp', 'Interpolation', 'bicubic', INTERP_OPTS), pText('suffix', 'Namenszusatz', '_da')],
  widget: 'points', pointLists: [{ key: 'refPts', label: 'Referenz', view: q => q.reference }, { key: 'tgtPts', label: 'Ziel', view: q => q.target }],
  async run(_, p, ctx) {
    const ri = ctx.getImg(p.reference), tv = ctx.getView(p.target), A = nums2(p.refPts), B = nums2(p.tgtPts), n = Math.min(A.length, B.length);
    if (!n) throw new Error('Mindestens ein Punktpaar nötig');
    const model = n >= 3 ? p.model : n === 2 && p.model !== 'translation' ? 'similarity' : 'translation';
    const pairs = []; for (let k = 0; k < n; k++) pairs.push([A[k][0], A[k][1], B[k][0], B[k][1]]);
    const T = fitTransform(pairs, model);
    let rms = 0; for (const q of pairs) { const x = T[0] * q[0] + T[1] * q[1] + T[2], y = T[3] * q[0] + T[4] * q[1] + T[5]; rms += (x - q[2]) ** 2 + (y - q[3]) ** 2; }
    ctx.log(`DynamicAlignment: ${n} Punktpaare, Modell ${model}, RMS ${fmt(Math.sqrt(rms / n), 2)} px`);
    const out = await warpAffine(tv.img, T, ri.w, ri.h, p.interp, 0, ctx.job);
    return { outputs: [{ id: tv.id + p.suffix, img: out, fits: tv.fits, meta: { ...(tv.meta || {}) } }] };
  }
});

// =====================================================================
//  Vorverarbeitung
// =====================================================================
defProc({
  id: 'DefectMap', cat: 'preproc', short: 'Defects',
  desc: 'Repariert defekte Pixel, Spalten oder Zeilen anhand einer Defektkarte: jedes markierte Pixel wird aus den intakten Nachbarn ersetzt (Mittelwert, Median, Gauß, Minimum oder Maximum). Mit CFA-Modus für Rohbilder.',
  params: [pView('map', 'Defektkarte', { filter: 'same' }), pSel('defectIs', 'Defekt, wo die Karte …', 'white', [['white', 'hell ist (> 0,5)'], ['black', 'dunkel ist (< 0,5)']]),
    pSel('op', 'Operation', 'mean', [['mean', 'Mittelwert'], ['median', 'Median'], ['gauss', 'Gauß'], ['min', 'Minimum'], ['max', 'Maximum']]),
    pSel('shape', 'Strukturelement', 'square', [['square', 'Quadrat'], ['circle', 'Kreis'], ['horizontal', 'Horizontal'], ['vertical', 'Vertikal']]), pInt('size', 'Radius (px)', 2, 1, 15), pBool('cfa', 'CFA-Bild (Bayer)', false)],
  run(img, p, ctx) {
    const map = ctx.getImg(p.map); if (!img.sameSize(map)) throw new Error('Die Defektkarte hat eine andere Größe');
    const w = img.w, h = img.h, M = map.ch[0], bad = new Uint8Array(w * h); let nb = 0;
    for (let i = 0; i < bad.length; i++) if (p.defectIs === 'white' ? M[i] > 0.5 : M[i] < 0.5) { bad[i] = 1; nb++; }
    const st = p.cfa ? 2 : 1, r = p.size, offs = [];
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (!dx && !dy) continue;
      if (p.shape === 'circle' && dx * dx + dy * dy > r * r + r) continue;
      if (p.shape === 'horizontal' && dy) continue; if (p.shape === 'vertical' && dx) continue;
      offs.push([dx * st, dy * st, Math.exp(-(dx * dx + dy * dy) / (2 * Math.max(0.5, r / 2) ** 2))]);
    }
    const out = img.clone(), vals = new Float32Array(offs.length), wts = new Float32Array(offs.length); let fixed = 0;
    for (let c = 0; c < img.nc; c++) {
      const s = img.ch[c], d = out.ch[c];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const i = y * w + x; if (!bad[i]) continue;
        let n = 0;
        for (const [dx, dy, g] of offs) { const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue; const j = yy * w + xx; if (bad[j]) continue; vals[n] = s[j]; wts[n++] = g; }
        if (!n) continue;
        let v;
        if (p.op === 'median') v = quickselect(vals, n, (n - 1) >> 1);
        else if (p.op === 'min') { v = Infinity; for (let k = 0; k < n; k++) v = Math.min(v, vals[k]); }
        else if (p.op === 'max') { v = -Infinity; for (let k = 0; k < n; k++) v = Math.max(v, vals[k]); }
        else { let sv = 0, sw = 0; for (let k = 0; k < n; k++) { const q = p.op === 'gauss' ? wts[k] : 1; sv += vals[k] * q; sw += q; } v = sv / sw; }
        d[i] = v; if (c === 0) fixed++;
      }
    }
    ctx.log(`DefectMap: ${nb} defekte Pixel markiert, ${fixed} ersetzt`);
    return out;
  }
});
defProc({
  id: 'Superbias', cat: 'preproc', short: 'Superbias', kind: 'create',
  desc: 'Erzeugt aus einem Master-Bias ein rauschfreies Superbias: Spalten- und/oder Zeilenmuster werden robust (Median) gemessen und geglättet, das zufällige Rauschen verschwindet. Verbessert die Kalibrierung bei wenigen Bias-Aufnahmen.',
  params: [pSel('mode', 'Muster', 'columns', [['columns', 'Spalten'], ['rows', 'Zeilen'], ['both', 'Spalten und Zeilen']]), pInt('smooth', 'Glättung des Profils (px)', 0, 0, 25)],
  run(img, p, ctx) {
    const w = img.w, h = img.h, out = img.blank();
    const smooth1 = (a, r) => { if (r <= 0) return a; const o = new Float32Array(a.length), buf = new Float32Array(2 * r + 1); for (let i = 0; i < a.length; i++) { let n = 0; for (let k = -r; k <= r; k++) { const j = i + k; if (j >= 0 && j < a.length) buf[n++] = a[j]; } o[i] = quickselect(buf, n, (n - 1) >> 1); } return o; };
    for (let c = 0; c < img.nc; c++) {
      const s = img.ch[c], d = out.ch[c], g = medianOf(sampleOf(s, 1e6));
      let col = new Float32Array(w), row = new Float32Array(h);
      if (p.mode !== 'rows') { const tmp = new Float32Array(h); for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) tmp[y] = s[y * w + x]; col[x] = medianOf(tmp) - g; } col = smooth1(col, p.smooth); }
      if (p.mode !== 'columns') { for (let y = 0; y < h; y++) row[y] = medianOf(s.subarray(y * w, (y + 1) * w)) - g; row = smooth1(row, p.smooth); }
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = g + col[x] + row[y];
    }
    return { outputs: [{ id: ctx.viewId + '_superbias', img: out }] };
  }
});
async function localBgScale(ch, w, h, scale, reject, job) {
  const f = Math.max(1, Math.round(scale / 16)), sw = Math.ceil(w / f), sh = Math.ceil(h / f), small = resampleAreaCh(ch, w, h, sw, sh);
  let bg = rankFilter(small, sw, sh, 'square', 3, 0.5);
  const dev = new Float32Array(small.length); for (let i = 0; i < dev.length; i++) dev[i] = Math.abs(small[i] - bg[i]);
  let sc = rankFilter(dev, sw, sh, 'square', 3, 0.5);
  const clipped = new Float32Array(small.length); for (let i = 0; i < clipped.length; i++) clipped[i] = Math.min(small[i], bg[i] + reject * 1.4826 * sc[i]);
  bg = gaussBlur(rankFilter(clipped, sw, sh, 'square', 3, 0.5), sw, sh, Math.max(1, scale / f / 4));
  for (let i = 0; i < dev.length; i++) dev[i] = Math.abs(clipped[i] - bg[i]);
  sc = gaussBlur(rankFilter(dev, sw, sh, 'square', 3, 0.5), sw, sh, Math.max(1, scale / f / 4));
  await job.step(1);
  return { bg: upsampleGrid(bg, sw, sh, f, w, h), sc: upsampleGrid(sc, sw, sh, f, w, h) };
}
defProc({
  id: 'LocalNormalization', cat: 'preproc', short: 'LN', kind: 'global',
  desc: 'Lokale Normalisierung: passt Hintergrund und Signalskala jedes Bildes auf einer wählbaren Skala an das Referenzbild an – so verschwinden unterschiedliche Gradienten zwischen den Aufnahmen vor der Integration.',
  params: [pView('reference', 'Referenzbild'), pViews('targets', 'Bilder'), pInt('scale', 'Skala (px)', 512, 32, 4096), pNum('reject', 'Schutz von Objekten (σ)', 3, 1, 10, 0.1), pText('suffix', 'Namenszusatz', '_n')],
  async run(_, p, ctx) {
    const ri = ctx.getImg(p.reference), w = ri.w, h = ri.h, refS = [];
    for (let c = 0; c < ri.nc; c++) refS.push(await localBgScale(ri.ch[c], w, h, p.scale, p.reject, NOJOB));
    const outputs = [];
    for (let t = 0; t < p.targets.length; t++) {
      const v = ctx.getView(p.targets[t]); if (!v.img.sameSize(ri)) throw new Error('Alle Bilder müssen dieselbe Größe haben');
      const out = v.img.blank();
      for (let c = 0; c < v.img.nc; c++) {
        const R = refS[Math.min(c, refS.length - 1)], T = await localBgScale(v.img.ch[c], w, h, p.scale, p.reject, ctx.job.sub((t + c / v.img.nc) / p.targets.length, (t + (c + 1) / v.img.nc) / p.targets.length));
        const s = v.img.ch[c], d = out.ch[c];
        for (let i = 0; i < s.length; i++) d[i] = clamp01((s[i] - T.bg[i]) * clamp(R.sc[i] / Math.max(1e-7, T.sc[i]), 0.2, 5) + R.bg[i]);
      }
      outputs.push({ id: v.id + p.suffix, img: out, fits: v.fits, meta: { ...(v.meta || {}) } });
    }
    return { outputs };
  }
});
// Verschiebung per Phasenkorrelation (für Bilder ohne Sterne, z. B. Planeten/Mond beim Lucky Imaging)
async function phaseCorrShift(refL, L, w, h) {
  const pw = n => { let k = 1; while (k * 2 <= n && k < 1024) k *= 2; return k; };
  const W = pw(w), H = pw(h), x0 = (w - W) >> 1, y0 = (h - H) >> 1;
  const prep = src => {
    const re = new Float64Array(W * H), im = new Float64Array(W * H); let mu = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) mu += src[(y + y0) * w + x + x0];
    mu /= W * H;
    for (let y = 0; y < H; y++) { const wy = 0.5 - 0.5 * Math.cos(2 * Math.PI * (y + 0.5) / H);
      for (let x = 0; x < W; x++) re[y * W + x] = (src[(y + y0) * w + x + x0] - mu) * wy * (0.5 - 0.5 * Math.cos(2 * Math.PI * (x + 0.5) / W)); }
    return [re, im];
  };
  const [ar, ai] = prep(refL), [br, bi] = prep(L);
  await fft2(ar, ai, W, H, false); await fft2(br, bi, W, H, false);
  for (let i = 0; i < W * H; i++) { const r = br[i] * ar[i] + bi[i] * ai[i], q = bi[i] * ar[i] - br[i] * ai[i], m = hypot2(r, q) + 1e-12; br[i] = r / m; bi[i] = q / m; }
  await fft2(br, bi, W, H, true);
  let best = -Infinity, bx = 0, by = 0;
  for (let i = 0; i < W * H; i++) if (br[i] > best) { best = br[i]; bx = i % W; by = (i / W) | 0; }
  const at = (x, y) => br[((y + H) % H) * W + (x + W) % W];
  const sub = (m, c, p) => { const d = m - 2 * c + p; return Math.abs(d) > 1e-12 ? 0.5 * (m - p) / d : 0; };
  let dx = bx + sub(at(bx - 1, by), best, at(bx + 1, by)), dy = by + sub(at(bx, by - 1), best, at(bx, by + 1));
  if (dx > W / 2) dx -= W; if (dy > H / 2) dy -= H;
  return { T: [1, 0, dx, 0, 1, dy], m: null };
}
// Subpixel-Verfeinerung einer reinen Verschiebung (Lucas-Kanade auf leicht geglätteter Luminanz, zentraler Ausschnitt)
async function refineShift(refL, L, w, h, T, iters = 6, opts = {}) {
  const ms = opts.maxSide || 1536, cw = Math.min(w, ms), chh = Math.min(h, ms), x0 = (w - cw) >> 1, y0 = (h - chh) >> 1, m = 3;
  const As = opts.blurred ? refL : gaussBlur(refL, w, h, 1), Bs = new Img(w, h, 1, [opts.blurred ? L : gaussBlur(L, w, h, 1)]);
  let dx = T[2], dy = T[5];
  for (let it = 0; it < iters; it++) {
    const Bw = (await warpAffine(Bs, [1, 0, x0 + dx, 0, 1, y0 + dy], cw, chh, 'bicubic', NaN)).ch[0];
    let sxx = 0, sxy = 0, syy = 0, bx = 0, by = 0;
    for (let y = m; y < chh - m; y++) for (let x = m; x < cw - m; x++) {
      const i = y * cw + x, a = As[(y + y0) * w + x + x0], b = Bw[i];
      if (b !== b || Bw[i - 1] !== Bw[i - 1] || Bw[i + 1] !== Bw[i + 1] || Bw[i - cw] !== Bw[i - cw] || Bw[i + cw] !== Bw[i + cw]) continue;
      const ai = (y + y0) * w + x + x0;
      const gx = 0.25 * (Bw[i + 1] - Bw[i - 1] + As[ai + 1] - As[ai - 1]), gy = 0.25 * (Bw[i + cw] - Bw[i - cw] + As[ai + w] - As[ai - w]), e = a - b;
      sxx += gx * gx; sxy += gx * gy; syy += gy * gy; bx += gx * e; by += gy * e;
    }
    const det = sxx * syy - sxy * sxy; if (!(det > 1e-20)) break;
    const ddx = (syy * bx - sxy * by) / det, ddy = (sxx * by - sxy * bx) / det;
    dx += ddx; dy += ddy;
    if (Math.hypot(dx - T[2], dy - T[5]) > 3) return T;
    if (Math.hypot(ddx, ddy) < 0.002) break;
  }
  return [1, 0, dx, 0, 1, dy];
}
async function alignTransform(ri, rs, img, model, sens, isRef) {
  if (isRef) return { T: [1, 0, 0, 0, 1, 0], m: null };
  const st = detectStars(luminanceOf(img), img.w, img.h, { maxStars: 400, sensitivity: sens });
  const m = matchStarSets(rs, st, { model, tolerance: 2.5 }); return { T: m.T, m };
}
defProc({
  id: 'DrizzleIntegration', cat: 'preproc', short: 'Drizzle', kind: 'global',
  desc: 'Drizzle-Integration: die unregistrierten Einzelbilder werden mit der aus den Sternen bestimmten Transformation als verkleinerte „Tropfen“ auf ein feineres Raster gelegt – höhere Auflösung bei unterabgetasteten Aufnahmen. Mit Normalisierung und Ausreißer-Verwerfung.',
  params: [pView('reference', 'Referenzbild'), pViews('targets', 'Bilder (nicht registriert)'), pInt('scale', 'Skalierung', 2, 1, 4), pNum('drop', 'Tropfengröße', 0.9, 0.1, 1, 0.01),
    pNum('reject', 'Verwerfen ab (σ, 0 = aus)', 4, 0, 20, 0.1), pNum('sensitivity', 'Stern-Empfindlichkeit (σ)', 6, 3, 30, 0.5), pText('name', 'Name des Ergebnisses', 'drizzle_integration')],
  async run(_, p, ctx) {
    const rv = ctx.getView(p.reference), ri = rv.img, S = p.scale, OW = ri.w * S, OH = ri.h * S, nc = ri.nc;
    if (OW * OH * (nc + 1) > 2.5e8) throw new Error('Ergebnis wäre zu groß – kleinere Skalierung wählen');
    const rs = detectStars(luminanceOf(ri), ri.w, ri.h, { maxStars: 400, sensitivity: p.sensitivity }), refSt = ri.ch.map(robustStats);
    const frames = [];
    for (const id of p.targets) {
      const v = ctx.getView(id); if (v.img.nc !== nc) throw new Error('Alle Bilder müssen dieselbe Kanalzahl haben');
      const { T, m } = await alignTransform(ri, rs, v.img, 'similarity', p.sensitivity, id === rv.id);
      const Ti = invertAffine(T); if (!Ti) throw new Error('Transformation nicht invertierbar: ' + id);
      frames.push({ v, T, Ti, st: v.img.ch.map(robustStats) });
      if (m) ctx.log(`  ${id}: ${m.matches} Sterne, RMS ${fmt(m.rms, 3)} px`);
    }
    const norm = (f, c, x) => (x - f.st[c][0]) * (refSt[c][1] / f.st[c][1]) + refSt[c][0];
    let med = null, sig = null;
    if (p.reject > 0 && frames.length >= 3) {
      const reg = []; for (const f of frames) reg.push(await warpAffine(f.v.img, f.T, ri.w, ri.h, 'bilinear', NaN));
      med = new Img(ri.w, ri.h, nc); sig = refSt.map(s => s[1]); const buf = new Float32Array(frames.length);
      for (let c = 0; c < nc; c++) for (let i = 0; i < ri.n; i++) { let n = 0; for (let k = 0; k < reg.length; k++) { const q = reg[k].ch[c][i]; if (q === q) buf[n++] = norm(frames[k], c, q); } med.ch[c][i] = n ? quickselect(buf, n, (n - 1) >> 1) : NaN; }
      await ctx.job.step(0.2);
    }
    const acc = new Img(OW, OH, nc), wt = new Float32Array(OW * OH), smp = makeSampler('bilinear'); let rejected = 0;
    for (let k = 0; k < frames.length; k++) {
      const f = frames[k], im = f.v.img, [a, b, c0, d, e, f0] = f.Ti, pix = Math.sqrt(Math.abs(a * e - b * d)), hs = p.drop * S * pix / 2;
      for (let ty = 0; ty < im.h; ty++) {
        for (let tx = 0; tx < im.w; tx++) {
          const rx = a * tx + b * ty + c0, ry = d * tx + e * ty + f0; if (rx < -0.5 || ry < -0.5 || rx > ri.w - 0.5 || ry > ri.h - 0.5) continue;
          const ti = ty * im.w + tx, vals = [];
          let bad = false;
          for (let c = 0; c < nc; c++) { const q = norm(f, c, im.ch[c][ti]); vals.push(q); if (med) { const m = smp(med.ch[c], ri.w, ri.h, rx, ry); if (m === m && Math.abs(q - m) > p.reject * sig[c] * (1 + 4 * Math.abs(m - refSt[c][0]) / Math.max(1e-6, 1 - refSt[c][0]))) bad = true; } }
          if (bad) { rejected++; continue; }
          const ox = (rx + 0.5) * S - 0.5, oy = (ry + 0.5) * S - 0.5;
          const x0 = Math.max(0, Math.floor(ox - hs + 0.5)), x1 = Math.min(OW - 1, Math.floor(ox + hs + 0.5)), y0 = Math.max(0, Math.floor(oy - hs + 0.5)), y1 = Math.min(OH - 1, Math.floor(oy + hs + 0.5));
          for (let yy = y0; yy <= y1; yy++) {
            const ay = Math.min(oy + hs, yy + 0.5) - Math.max(oy - hs, yy - 0.5); if (ay <= 0) continue;
            for (let xx = x0; xx <= x1; xx++) {
              const ax = Math.min(ox + hs, xx + 0.5) - Math.max(ox - hs, xx - 0.5); if (ax <= 0) continue;
              const wgt = ax * ay, o = yy * OW + xx; wt[o] += wgt; for (let c = 0; c < nc; c++) acc.ch[c][o] += vals[c] * wgt;
            }
          }
        }
        if ((ty & 31) === 0) await ctx.job.step(0.2 + 0.75 * (k + ty / im.h) / frames.length);
      }
    }
    const filled = new Float32Array(wt.length); let holes = 0;
    for (let i = 0; i < wt.length; i++) { if (wt[i] > 0) { filled[i] = 1; for (let c = 0; c < nc; c++) acc.ch[c][i] /= wt[i]; } else holes++; }
    if (holes) for (let c = 0; c < nc; c++) acc.ch[c] = pushPullFill(acc.ch[c], filled, OW, OH);
    for (const ch of acc.ch) for (let i = 0; i < ch.length; i++) ch[i] = clamp01(ch[i]);
    ctx.log(`DrizzleIntegration: ${frames.length} Bilder, ${OW}×${OH} px, ${rejected} Pixel verworfen, ${holes} Lücken aufgefüllt`);
    return { outputs: [{ id: p.name || 'drizzle_integration', img: acc, fits: rv.fits }] };
  }
});
defProc({
  id: 'FastIntegration', cat: 'preproc', short: 'FastStack', kind: 'global',
  desc: 'Schnelle Integration vieler Bilder (z. B. Lucky Imaging oder kurze Belichtungen): Ausrichtung nur per Verschiebung – über Sterne oder, bei Planeten und Mond ohne Sterne, per Phasenkorrelation, jeweils subpixelgenau verfeinert –, additive Normalisierung und Mittelwert mit einfachem Sigma-Clipping in zwei Durchgängen.',
  params: [pView('reference', 'Referenzbild'), pViews('targets', 'Bilder'), pNum('clip', 'Sigma-Clipping (σ, 0 = aus)', 3, 0, 10, 0.1),
    pSel('align', 'Ausrichtung', 'auto', [['auto', 'Automatisch (Sterne, sonst Korrelation)'], ['stars', 'Sterne'], ['corr', 'Phasenkorrelation (ohne Sterne)']]),
    pNum('sensitivity', 'Stern-Empfindlichkeit (σ)', 6, 3, 30, 0.5, { when: q => q.align !== 'corr' }), pText('name', 'Name des Ergebnisses', 'fast_integration')],
  async run(_, p, ctx) {
    const rv = ctx.getView(p.reference), ri = rv.img, refL = luminanceOf(ri), refSt = ri.ch.map(robustStats);
    const rs = p.align === 'corr' ? null : detectStars(refL, ri.w, ri.h, { maxStars: 300, sensitivity: p.sensitivity });
    const shiftOf = async (img, id) => {
      if (id === rv.id) return [1, 0, 0, 0, 1, 0];
      const L = luminanceOf(img);
      if (p.align !== 'corr') try {
        const { T, m } = await alignTransform(ri, rs, img, 'translation', p.sensitivity, false);
        if (p.align === 'stars' || (m.matches >= 8 && m.rms < 0.75)) return refineShift(refL, L, ri.w, ri.h, T);
      } catch (e) { if (p.align === 'stars') throw e; }
      const T = await refineShift(refL, L, ri.w, ri.h, (await phaseCorrShift(refL, L, ri.w, ri.h)).T);
      ctx.log(`FastIntegration: ${id} per Phasenkorrelation ausgerichtet (${T[2].toFixed(2)}, ${T[5].toFixed(2)} px)`); return T;
    };
    const n = ri.n, nc = ri.nc, mean = new Img(ri.w, ri.h, nc), m2 = new Img(ri.w, ri.h, nc), cnt = new Float32Array(n), shifts = [];
    const load = async (k, id) => {
      const v = ctx.getView(id); if (!v.img.sameSize(ri)) throw new Error('Alle Bilder müssen dieselbe Größe haben');
      if (!shifts[k]) shifts[k] = await shiftOf(v.img, id);
      const img = await warpAffine(v.img, shifts[k], ri.w, ri.h, 'bilinear', NaN), st = v.img.ch.map(robustStats);
      for (let c = 0; c < nc; c++) { const d = img.ch[c], off = refSt[c][0] - st[c][0]; for (let i = 0; i < n; i++) if (d[i] === d[i]) d[i] += off; }
      return img;
    };
    for (let k = 0; k < p.targets.length; k++) {
      const img = await load(k, p.targets[k]);
      for (let i = 0; i < n; i++) { if (img.ch[0][i] !== img.ch[0][i]) continue; const c1 = ++cnt[i]; for (let c = 0; c < nc; c++) { const x = img.ch[c][i], mu = mean.ch[c], dl = x - mu[i]; mu[i] += dl / c1; m2.ch[c][i] += dl * (x - mu[i]); } }
      await ctx.job.step(0.5 * (k + 1) / p.targets.length);
    }
    let out = mean;
    if (p.clip > 0 && p.targets.length >= 3) {
      const sum = new Img(ri.w, ri.h, nc), num = new Float32Array(n * nc);
      for (let k = 0; k < p.targets.length; k++) {
        const img = await load(k, p.targets[k]);
        for (let c = 0; c < nc; c++) { const d = img.ch[c], mu = mean.ch[c], q = m2.ch[c], s = sum.ch[c]; for (let i = 0; i < n; i++) { const x = d[i]; if (x !== x) continue; const sd = Math.sqrt(q[i] / Math.max(1, cnt[i] - 1)); if (Math.abs(x - mu[i]) <= p.clip * sd + 1e-9) { s[i] += x; num[c * n + i]++; } } }
        await ctx.job.step(0.5 + 0.5 * (k + 1) / p.targets.length);
      }
      for (let c = 0; c < nc; c++) { const s = sum.ch[c], mu = mean.ch[c]; for (let i = 0; i < n; i++) { const k = num[c * n + i]; s[i] = k ? s[i] / k : mu[i]; } }
      out = sum;
    }
    for (const ch of out.ch) for (let i = 0; i < ch.length; i++) ch[i] = clamp01(ch[i]);
    ctx.log(`FastIntegration: ${p.targets.length} Bilder integriert`);
    return { outputs: [{ id: p.name || 'fast_integration', img: out, fits: rv.fits }] };
  }
});
defProc({
  id: 'CometAlignment', cat: 'preproc', short: 'Comet', kind: 'global',
  desc: 'Richtet sterngerechte (registrierte) Bilder auf einen bewegten Kometen aus: Kometenposition im ersten und letzten Bild antippen, die Zwischenpositionen werden aus DATE-OBS (oder der Reihenfolge) interpoliert. Optional mit Median-Stack.',
  params: [pViews('targets', 'Bilder (registriert, zeitlich geordnet)'), pNum('x0', 'Komet x im ersten Bild', 0, -1e5, 1e5, 0.1), pNum('y0', 'Komet y im ersten Bild', 0, -1e5, 1e5, 0.1),
    pNum('x1', 'Komet x im letzten Bild', 0, -1e5, 1e5, 0.1), pNum('y1', 'Komet y im letzten Bild', 0, -1e5, 1e5, 0.1), pSel('interp', 'Interpolation', 'bicubic', INTERP_OPTS),
    pBool('stack', 'Zusätzlich Median-Stack erzeugen', true), pText('suffix', 'Namenszusatz', '_ca')],
  widget: 'points', points: [{ x: 'x0', y: 'y0', label: 'Komet (erstes Bild)', view: q => q.targets[0] }, { x: 'x1', y: 'y1', label: 'Komet (letztes Bild)', view: q => q.targets[q.targets.length - 1] }],
  async run(_, p, ctx) {
    if (p.targets.length < 2) throw new Error('Bitte mindestens zwei Bilder wählen');
    const vs = p.targets.map(id => ctx.getView(id)), ref = vs[0].img; for (const v of vs) if (!v.img.sameSize(ref)) throw new Error('Alle Bilder müssen dieselbe Größe haben');
    let tms = vs.map(v => fitsDateOf(v.fits)); const useTime = tms.every(isFinite) && tms[tms.length - 1] !== tms[0];
    if (!useTime) tms = vs.map((_, k) => k);
    ctx.log(`CometAlignment: Zeitbasis ${useTime ? 'DATE-OBS' : 'Reihenfolge'}`);
    const outputs = [], al = [];
    for (let k = 0; k < vs.length; k++) {
      const f = (tms[k] - tms[0]) / (tms[tms.length - 1] - tms[0]), cx = p.x0 + f * (p.x1 - p.x0), cy = p.y0 + f * (p.y1 - p.y0);
      const out = await warpAffine(vs[k].img, [1, 0, cx - p.x0, 0, 1, cy - p.y0], ref.w, ref.h, p.interp, 0, ctx.job.sub(k / vs.length, (k + 1) / vs.length));
      outputs.push({ id: vs[k].id + p.suffix, img: out, fits: vs[k].fits, meta: { ...(vs[k].meta || {}) } }); al.push(out);
    }
    if (p.stack && al.length >= 2) {
      const st = new Img(ref.w, ref.h, ref.nc), buf = new Float32Array(al.length);
      for (let c = 0; c < ref.nc; c++) for (let i = 0; i < ref.n; i++) { for (let k = 0; k < al.length; k++) buf[k] = al[k].ch[Math.min(c, al[k].nc - 1)][i]; st.ch[c][i] = quickselect(buf, al.length, (al.length - 1) >> 1); }
      outputs.push({ id: 'comet_stack', img: st });
    }
    return { outputs };
  }
});

// =====================================================================
//  Retusche & Beschriftung
// =====================================================================
const ANNO_COLORS = { white: [1, 1, 1], yellow: [1, 0.86, 0.25], red: [1, 0.3, 0.25], green: [0.35, 1, 0.45], cyan: [0.35, 0.85, 1], black: [0, 0, 0] };
defProc({
  id: 'Annotation', cat: 'paint', short: 'Text', main: true, // Schrift "Sidera Sans" gibt es nur im Dokument (nicht im Worker)
  desc: 'Beschriftet das Bild mit Text und optionaler Hinweislinie mit Pfeil (z. B. Objektnamen). Antippen im Bild setzt Textposition bzw. Pfeilspitze.',
  params: [pText('text', 'Text', 'M 42'), pNum('x', 'Text x (px)', 50, -1e5, 1e5, 1), pNum('y', 'Text y (px)', 50, -1e5, 1e5, 1), pInt('size', 'Schriftgröße (px)', 32, 6, 600),
    pSel('color', 'Farbe', 'white', [['white', 'Weiß'], ['yellow', 'Gelb'], ['red', 'Rot'], ['green', 'Grün'], ['cyan', 'Cyan'], ['black', 'Schwarz']]), pNum('opacity', 'Deckkraft', 1, 0, 1, 0.01),
    pBool('bold', 'Fett', false), pBool('leader', 'Hinweislinie mit Pfeil', false), pNum('lx', 'Pfeilspitze x (px)', 200, -1e5, 1e5, 1, { when: q => q.leader }), pNum('ly', 'Pfeilspitze y (px)', 200, -1e5, 1e5, 1, { when: q => q.leader })],
  widget: 'points', points: [{ x: 'x', y: 'y', label: 'Text' }, { x: 'lx', y: 'ly', label: 'Pfeilspitze' }],
  init(p, img) { if (img) { p.size = Math.max(12, Math.round(Math.min(img.w, img.h) / 25)); p.x = Math.round(img.w * 0.05); p.y = Math.round(img.h * 0.05); p.lx = Math.round(img.w * 0.3); p.ly = Math.round(img.h * 0.3); } },
  run(img, p) {
    const w = img.w, h = img.h;
    const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : (typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: w, height: h }) : null);
    if (!cv) throw new Error('Text kann in dieser Umgebung nicht gezeichnet werden');
    const g = cv.getContext('2d'); g.fillStyle = '#fff'; g.strokeStyle = '#fff'; g.lineCap = 'round';
    g.font = `${p.bold ? '700 ' : ''}${p.size}px "Sidera Sans", system-ui, sans-serif`; g.textBaseline = 'top'; g.fillText(p.text, p.x, p.y);
    if (p.leader) {
      const tw = g.measureText(p.text).width, ax = p.lx < p.x ? p.x - p.size * 0.2 : p.lx > p.x + tw ? p.x + tw + p.size * 0.2 : p.x + tw / 2, ay = p.ly > p.y + p.size ? p.y + p.size * 1.1 : p.ly < p.y ? p.y - p.size * 0.1 : p.y + p.size / 2;
      const lw = Math.max(1, p.size / 14), ang = Math.atan2(p.ly - ay, p.lx - ax), hl = Math.max(6, p.size * 0.45);
      g.lineWidth = lw; g.beginPath(); g.moveTo(ax, ay); g.lineTo(p.lx, p.ly); g.stroke();
      g.beginPath(); g.moveTo(p.lx, p.ly); g.lineTo(p.lx - hl * Math.cos(ang - 0.4), p.ly - hl * Math.sin(ang - 0.4)); g.lineTo(p.lx - hl * Math.cos(ang + 0.4), p.ly - hl * Math.sin(ang + 0.4)); g.closePath(); g.fill();
    }
    const A = g.getImageData(0, 0, w, h).data, col = ANNO_COLORS[p.color] || [1, 1, 1], gray = col[0] === col[1] && col[1] === col[2];
    const out = img.nc < 3 && !gray ? toRGB(img) : img.clone();
    for (let c = 0; c < out.nc; c++) { const d = out.ch[c], v = col[Math.min(c, 2)]; for (let i = 0; i < d.length; i++) { const a = A[i * 4 + 3] / 255 * p.opacity; if (a > 0) d[i] = d[i] * (1 - a) + v * a; } }
    return out;
  }
});
defProc({
  id: 'CloneStamp', cat: 'paint', short: 'Clone',
  desc: 'Klonstempel: kopiert einen runden Bereich von der Quelle an das Ziel, mit weichem Rand – z. B. um Satellitenspuren, Staubflecken oder Reflexe zu überdecken. Antippen setzt Ziel bzw. Quelle.',
  params: [pNum('x', 'Ziel x (px)', 100, -1e5, 1e5, 0.5), pNum('y', 'Ziel y (px)', 100, -1e5, 1e5, 0.5), pNum('sx', 'Quelle x (px)', 140, -1e5, 1e5, 0.5), pNum('sy', 'Quelle y (px)', 100, -1e5, 1e5, 0.5),
    pNum('radius', 'Radius (px)', 15, 1, 2000, 0.5), pNum('soft', 'Weichheit', 0.5, 0, 1, 0.01), pNum('opacity', 'Deckkraft', 1, 0, 1, 0.01)],
  widget: 'points', points: [{ x: 'x', y: 'y', label: 'Ziel', r: 'radius' }, { x: 'sx', y: 'sy', label: 'Quelle', r: 'radius' }],
  init(p, img) { if (img) { p.x = Math.round(img.w / 2); p.y = Math.round(img.h / 2); p.radius = Math.max(5, Math.round(Math.min(img.w, img.h) / 60)); p.sx = p.x + 3 * p.radius; p.sy = p.y; } },
  run(img, p) {
    const out = img.clone(), w = img.w, h = img.h, R = p.radius, smp = makeSampler('bilinear'), dx = p.sx - p.x, dy = p.sy - p.y;
    for (let y = Math.max(0, Math.floor(p.y - R)); y <= Math.min(h - 1, Math.ceil(p.y + R)); y++) for (let x = Math.max(0, Math.floor(p.x - R)); x <= Math.min(w - 1, Math.ceil(p.x + R)); x++) {
      const r = hypot2(x - p.x, y - p.y); if (r > R) continue;
      const e = 1 - p.soft, a = (r <= R * e ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (r - R * e) / Math.max(1e-6, R - R * e))) * p.opacity, i = y * w + x;
      for (let c = 0; c < img.nc; c++) { const v = smp(img.ch[c], w, h, x + dx, y + dy); if (v === v) out.ch[c][i] = img.ch[c][i] * (1 - a) + v * a; }
    }
    return out;
  }
});

// =====================================================================
//  Bildverwaltung
// =====================================================================
defProc({
  id: 'NewImage', cat: 'misc', short: 'New', kind: 'global',
  desc: 'Erzeugt ein neues Bild mit wählbarer Größe, Farbraum und konstantem Wert (z. B. als Leinwand, Maske oder für PixelMath).',
  params: [pText('name', 'Name des neuen Bildes', 'Bild'), pInt('width', 'Breite (px)', 1024, 1, 30000), pInt('height', 'Höhe (px)', 768, 1, 30000),
    pSel('space', 'Farbraum', 'gray', [['gray', 'Graustufen'], ['rgb', 'RGB']]), pNum('v0', 'Wert (Grau bzw. Rot)', 0, 0, 1, 0.001), pNum('v1', 'Wert Grün', 0, 0, 1, 0.001, { when: q => q.space === 'rgb' }),
    pNum('v2', 'Wert Blau', 0, 0, 1, 0.001, { when: q => q.space === 'rgb' })],
  run(_, p) {
    if (p.width * p.height > 2.5e8) throw new Error('Bild zu groß');
    const nc = p.space === 'rgb' ? 3 : 1, img = new Img(p.width, p.height, nc);
    for (let c = 0; c < nc; c++) img.ch[c].fill([p.v0, p.v1, p.v2][c]);
    return { outputs: [{ id: p.name || 'Bild', img }] };
  }
});
defProc({ id: 'NoOperation', cat: 'misc', short: 'NoOp', desc: 'Tut nichts – Platzhalter, z. B. in Process Containern oder zum Testen.', params: [], run: img => img.clone() });
defProc({
  id: 'ImageIdentifier', cat: 'misc', short: 'ID', desc: 'Ändert den Bezeichner (Namen) des aktiven Bildes – praktisch in Process Containern und für PixelMath.',
  params: [pText('id', 'Neuer Bezeichner', 'Bild')], run: (img, p) => ({ rename: p.id })
});
function parseFitsValue(s) {
  const t = String(s).trim(); if (t === 'T' || t === 'F') return t === 'T';
  if (/^[+-]?(\d+\.?\d*|\.\d+)([eEdD][+-]?\d+)?$/.test(t)) return Number(t.replace(/[dD]/, 'e'));
  return t.replace(/^'(.*)'$/, '$1');
}
defProc({
  id: 'FITSHeader', cat: 'misc', short: 'FITS',
  desc: 'Fügt FITS-Schlüsselwörter des aktiven Bildes hinzu, ändert oder löscht sie (z. B. OBJECT, FILTER, EXPTIME). Zahlen und T/F werden automatisch erkannt. Die Tabelle im Info-Bereich zeigt alle Schlüsselwörter.',
  params: [pSel('action', 'Aktion', 'set', [['set', 'Setzen (hinzufügen/ersetzen)'], ['add', 'Immer hinzufügen'], ['delete', 'Löschen']]), pText('key', 'Schlüssel', 'OBJECT'),
    pText('value', 'Wert', '', { when: q => q.action !== 'delete' }), pText('comment', 'Kommentar', '', { when: q => q.action !== 'delete' })],
  run(img, p, ctx) {
    const key = String(p.key || '').trim().toUpperCase().slice(0, 8);
    if (!/^[A-Z0-9_-]+$/.test(key)) throw new Error('Ungültiger Schlüssel (A–Z, 0–9, _ und -, höchstens 8 Zeichen)');
    const fits = (ctx.view && ctx.view.fits ? ctx.view.fits : []).map(c => ({ ...c })), card = { k: key, v: key === 'HISTORY' || key === 'COMMENT' ? null : parseFitsValue(p.value), c: key === 'HISTORY' || key === 'COMMENT' ? String(p.value) : String(p.comment || '') };
    let out;
    if (p.action === 'delete') { out = fits.filter(c => c.k !== key); ctx.log(`FITSHeader: ${fits.length - out.length} × ${key} gelöscht`); }
    else if (p.action === 'add') { out = fits.concat([card]); ctx.log(`FITSHeader: ${key} hinzugefügt`); }
    else { const i = fits.findIndex(c => c.k === key); out = fits.slice(); if (i >= 0) out[i] = card; else out.push(card); ctx.log(`FITSHeader: ${key} = ${card.v === null ? card.c : card.v}`); }
    return { fits: out };
  }
});
