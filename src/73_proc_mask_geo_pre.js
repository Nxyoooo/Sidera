// =====================================================================
//  Prozesse: Sterne & Masken, Geometrie, Vorverarbeitung, PixelMath,
//  Analyse
// =====================================================================

const SHAPE_OPTS = [['circle', 'Kreis'], ['square', 'Quadrat'], ['diamond', 'Raute']];
defProc({
  id: 'StarMask', cat: 'mask', short: 'StarMask', kind: 'create',
  desc: 'Erzeugt eine Sternmaske aus kleinskaligen Wavelet-Strukturen – mit getrenntem Wachstum für kleine und große Sterne, Glättung und Masken-Transferfunktion.',
  params: [pNum('threshold', 'Schwelle', 0.1, 0, 1, 0.005), pInt('scale', 'Skala (Wavelet-Layer)', 5, 2, 8), pInt('smallGrowth', 'Wachstum kleine Sterne', 1, 0, 10),
    pInt('largeGrowth', 'Wachstum große Sterne', 2, 0, 12), pNum('smoothness', 'Glättung', 3, 0, 16, 0.1), pBool('binarize', 'Binär', false),
    pBool('excludeFirst', 'Ersten Layer ignorieren (Rauschen)', true), pNum('shadows', 'Masken-Schatten', 0, 0, 1, 0.001, { g: 'Masken-Transferfunktion' }),
    pNum('midtones', 'Masken-Mitteltöne', 0.5, 0.001, 0.999, 0.001, { g: 'Masken-Transferfunktion' }), pNum('highlights', 'Masken-Lichter', 1, 0, 1, 0.001, { g: 'Masken-Transferfunktion' }),
    pBool('invert', 'Invertieren', false)],
  async run(img, p, ctx) {
    const L = luminanceOf(img), w = img.w, h = img.h, n = w * h, small = new Float32Array(n), large = new Float32Array(n), split = Math.min(2, p.scale - 1);
    await atrousStream(L, w, h, p.scale, (j, wl) => { if (j === 0 && p.excludeFirst) return; const t = j < split ? small : large; for (let i = 0; i < n; i++) if (wl[i] > 0) t[i] += wl[i]; }, ctx.job.sub(0, 0.6));
    const S = new Float32Array(n); for (let i = 0; i < n; i++) S[i] = small[i] + large[i];
    const rmax = Math.max(1e-9, percentileOf(sampleOf(S, 2e6), 0.9995)), thr = p.threshold * rmax;
    let ms = new Float32Array(n), ml = new Float32Array(n);
    for (let i = 0; i < n; i++) { if (S[i] <= thr) continue; const v = p.binarize ? 1 : clamp01(S[i] / rmax); if (small[i] >= large[i]) ms[i] = v; else ml[i] = v; }
    if (p.smallGrowth > 0) ms = morphFilter(ms, w, h, true, 'circle', p.smallGrowth);
    if (p.largeGrowth > 0) ml = morphFilter(ml, w, h, true, 'circle', p.largeGrowth);
    let m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = Math.max(ms[i], ml[i]);
    await ctx.job.step(0.8, 'Glätten');
    if (p.smoothness > 0) m = gaussBlur(m, w, h, p.smoothness * 0.5);
    const mx = Math.max(1e-9, minMaxOf(m)[1]);
    for (let i = 0; i < n; i++) { let v = htApply(m[i] / mx, p.shadows, p.midtones, p.highlights); m[i] = p.invert ? 1 - v : v; }
    return { outputs: [{ id: ctx.viewId + '_starmask', img: new Img(w, h, 1, [m]), isMask: true }] };
  }
});
defProc({
  id: 'RangeSelection', cat: 'mask', short: 'Range', kind: 'create',
  desc: 'Bereichsmaske: wählt Pixel zwischen unterer und oberer Grenze (mit weichem Übergang und Glättung) – z. B. Luminanzmasken für Nebel.',
  params: [pNum('lower', 'Untere Grenze', 0.2, 0, 1, 0.001), pNum('upper', 'Obere Grenze', 1, 0, 1, 0.001), pNum('fuzz', 'Weichheit', 0.05, 0, 1, 0.001),
    pNum('smooth', 'Glättung (σ)', 2, 0, 50, 0.1), pBool('lightness', 'Helligkeit L* verwenden', true), pBool('invert', 'Invertieren', false)],
  run(img, p, ctx) {
    const L = p.lightness ? lightnessOf(img) : luminanceOf(img), n = L.length, f = Math.max(1e-6, p.fuzz);
    let m = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = L[i]; let a = v < p.lower ? clamp01(1 - (p.lower - v) / f) : v > p.upper ? clamp01(1 - (v - p.upper) / f) : 1; if (p.fuzz === 0) a = v >= p.lower && v <= p.upper ? 1 : 0; m[i] = a; }
    if (p.smooth > 0) m = gaussBlur(m, img.w, img.h, p.smooth);
    if (p.invert) for (let i = 0; i < n; i++) m[i] = 1 - m[i];
    return { outputs: [{ id: ctx.viewId + '_range', img: new Img(img.w, img.h, 1, [m]).clamp01(), isMask: true }] };
  }
});
defProc({
  id: 'MorphologicalTransformation', cat: 'mask', short: 'MT',
  desc: 'Morphologische Filter (Erosion, Dilatation, Öffnen, Schließen, Median, Mittelpunkt, Auswahl) – mit Sternmaske die klassische Sternreduktion.',
  params: [pSel('op', 'Operator', 'erosion', [['erosion', 'Erosion (Minimum)'], ['dilation', 'Dilatation (Maximum)'], ['opening', 'Öffnen (Opening)'], ['closing', 'Schließen (Closing)'], ['median', 'Median'], ['midpoint', 'Mittelpunkt'], ['selection', 'Auswahl']]),
    pSel('shape', 'Strukturelement', 'circle', SHAPE_OPTS), pInt('size', 'Größe (px, ungerade)', 5, 3, 25), pInt('iterations', 'Iterationen', 1, 1, 10),
    pNum('amount', 'Stärke', 1, 0, 1, 0.01), pNum('selection', 'Auswahlpunkt', 0.5, 0, 1, 0.01, { when: p => p.op === 'selection' })],
  async run(img, p, ctx) {
    const r = Math.max(1, (p.size | 1) >> 1), w = img.w, h = img.h;
    if ((p.op === 'median' || p.op === 'selection') && r > 5) throw new Error('Median/Auswahl: maximale Größe 11 px');
    const out = img.blank();
    for (let c = 0; c < img.nc; c++) {
      let x = img.ch[c];
      for (let it = 0; it < p.iterations; it++) {
        switch (p.op) {
          case 'erosion': x = morphFilter(x, w, h, false, p.shape, r); break;
          case 'dilation': x = morphFilter(x, w, h, true, p.shape, r); break;
          case 'opening': x = morphFilter(morphFilter(x, w, h, false, p.shape, r), w, h, true, p.shape, r); break;
          case 'closing': x = morphFilter(morphFilter(x, w, h, true, p.shape, r), w, h, false, p.shape, r); break;
          case 'median': x = rankFilter(x, w, h, p.shape, r, 0.5); break;
          case 'selection': x = rankFilter(x, w, h, p.shape, r, p.selection); break;
          case 'midpoint': { const a = morphFilter(x, w, h, false, p.shape, r), b = morphFilter(x, w, h, true, p.shape, r), m = new Float32Array(x.length); for (let i = 0; i < m.length; i++) m[i] = 0.5 * (a[i] + b[i]); x = m; break; }
        }
        await ctx.job.step((c + (it + 1) / p.iterations) / img.nc);
      }
      const s = img.ch[c], d = out.ch[c]; for (let i = 0; i < s.length; i++) d[i] = s[i] + (x[i] - s[i]) * p.amount;
    }
    return out;
  }
});
defProc({
  id: 'StarRemoval', cat: 'mask', short: 'Starless', kind: 'create',
  desc: 'Klassische (nicht KI-basierte) Sterntrennung: erkennt sternförmige Quellen, schätzt ihren Radius aus dem Profil, maskiert sie als Scheiben und füllt sie per Push-Pull-Inpainting. Nebel und Galaxien bleiben weitgehend erhalten. Liefert ein sternloses und ein Nur-Sterne-Bild.',
  params: [pNum('sensitivity', 'Erkennungsschwelle (σ)', 3, 1.5, 30, 0.1), pInt('maxR', 'Maximaler Sternradius (px)', 40, 4, 150), pNum('radiusScale', 'Radius-Faktor', 1.0, 0.5, 3, 0.05),
    pInt('growth', 'Zusätzlicher Rand (px)', 1, 0, 10), pNum('feather', 'Weiche Kante (σ)', 1.2, 0, 8, 0.1), pBool('noise', 'Rauschen in gefüllten Bereichen ergänzen', true),
    pBool('unscreen', 'Sternbild per „Unscreen“ (für Screen-Rekombination)', true), pBool('starless', 'Sternloses Bild erzeugen', true), pBool('stars', 'Nur-Sterne-Bild erzeugen', true)],
  async run(img, p, ctx) {
    const L = luminanceOf(img), w = img.w, h = img.h, n = w * h;
    const K = p.maxR + 6, side = 2 * (K + 1) + 1, vbuf = new Float32Array(side * side), kbuf = new Int32Array(side * side), cnt = new Int32Array(K + 2), off = new Int32Array(K + 3), pr = new Float32Array(K + 1);
    const profile = (Ls, cx, cy) => { // azimutales Median-Profil in 1-px-Ringen
      const R = K + 1, xi = Math.round(cx), yi = Math.round(cy); let m = 0; cnt.fill(0);
      for (let dy = -R; dy <= R; dy++) { const y = yi + dy; if (y < 0 || y >= h) continue; for (let dx = -R; dx <= R; dx++) { const x = xi + dx; if (x < 0 || x >= w) continue; const ex = x - cx, ey = y - cy, k = Math.floor(Math.sqrt(ex * ex + ey * ey)); if (k > K) continue; kbuf[m] = k; vbuf[m] = Ls[y * w + x]; cnt[k]++; m++; } }
      off[0] = 0; for (let k = 0; k <= K; k++) off[k + 1] = off[k] + cnt[k];
      const pos = off.slice(), sorted = new Float32Array(m);
      for (let i = 0; i < m; i++) sorted[pos[kbuf[i]]++] = vbuf[i];
      for (let k = 0; k <= K; k++) { const c = cnt[k]; pr[k] = c ? quickselect(sorted.subarray(off[k], off[k] + c), c, c >> 1) : (k ? pr[k - 1] : 0); }
      return pr;
    };
    const discMask = (Ls, mask) => {
      const bg = backgroundMap(Ls, w, h, 16), noise = Math.max(1e-7, noiseSigma(Ls, w, h));
      const st = detectStars(Ls, w, h, { maxStars: 60000, sensitivity: p.sensitivity, bg, noise, minFWHM: 0.7, maxFWHM: 80, maxEcc: 0.95, border: 1 });
      let cnt2 = 0; const khs = [], bright = [];
      const disc = (s, r) => {
        r = Math.min(p.maxR, r) * p.radiusScale + p.growth + 0.5;
        const R = Math.ceil(r), xi = Math.round(s.x), yi = Math.round(s.y);
        for (let dy = -R; dy <= R; dy++) { const y = yi + dy; if (y < 0 || y >= h) continue; for (let dx = -R; dx <= R; dx++) { const x = xi + dx; if (x < 0 || x >= w) continue; if ((x - s.x) ** 2 + (y - s.y) ** 2 <= r * r) mask[y * w + x] = 1; } }
        cnt2++;
      };
      for (const s of st) {
        const P = profile(Ls, s.x, s.y);
        let amp0 = 0; for (let k = 1; k <= K; k++) amp0 = Math.max(amp0, P[0] - P[k]);
        let rf = -1, k0 = 1;
        while (k0 < p.maxR && P[0] - P[k0] < 0.5 * amp0) k0++; // Plateau gesättigter Kerne überspringen
        for (let k = k0; k <= p.maxR; k++) if (P[k] - P[Math.min(K, k + 4)] < 1.5 * noise + 0.01 * amp0) { rf = k; break; }
        if (rf < 0) { bright.push({ s, P: P.slice() }); continue; } // evtl. heller Stern mit weitem Halo – unten prüfen
        const base = P[rf], amp = P[0] - base; if (amp < 4 * noise) continue;
        let kh = rf; for (let k = 0; k <= rf; k++) if (P[k] - base < 0.5 * amp) { kh = k; break; }
        if (kh > Math.max(2.5, 0.45 * rf)) { bright.push({ s, P: P.slice() }); continue; } // nicht kompakt: als heller Stern oder ausgedehnt prüfen
        khs.push(kh); disc(s, rf);
      }
      // Helle Sterne: Profil relativ zum äußeren Ring; kompakter Kern und rascher Abfall unterscheiden sie von Galaxienkernen
      const khT = khs.length ? Math.max(1.5, medianOf(Float32Array.from(khs))) : 2;
      for (const { s, P } of bright) {
        const amp = P[0] - P[K]; if (amp < 8 * noise) continue;
        let kh = K, k10 = K, k3 = K;
        for (let k = 0; k <= K; k++) { const v = P[k] - P[K]; if (kh === K && v < 0.5 * amp) kh = k; if (k10 === K && v < 0.1 * amp) k10 = k; if (v < 0.03 * amp) { k3 = k; break; } }
        if (kh > 3 * khT + 1 || k10 > 8 * khT + 3) continue; // ausgedehnt: Galaxie oder Nebelstruktur
        disc(s, Math.max(k10 * 1.3, k3));
      }
      return cnt2;
    };
    const mask = new Float32Array(n);
    let nStars = discMask(L, mask);
    await ctx.job.step(0.2, 'Sterne erkannt');
    { // zweiter Durchgang: im vorläufig gefüllten Bild übersehene Sterne finden
      const w1 = new Float32Array(n); for (let i = 0; i < n; i++) w1[i] = 1 - mask[i];
      const F = pushPullFill(L, w1, w, h), L1 = new Float32Array(n); for (let i = 0; i < n; i++) L1[i] = mask[i] > 0 ? F[i] : L[i];
      nStars += discMask(L1, mask);
    }
    await ctx.job.step(0.4, 'Maske fertig');
    let blend = mask;
    if (p.feather > 0) { const g = gaussBlur(mask, w, h, p.feather); blend = new Float32Array(n); for (let i = 0; i < n; i++) blend[i] = Math.max(mask[i], clamp01(g[i] * 1.5)); }
    const wts = new Float32Array(n); for (let i = 0; i < n; i++) wts[i] = 1 - mask[i];
    const starless = img.blank(), gauss = makeGauss(mulberry32(4711));
    for (let c = 0; c < img.nc; c++) {
      const x = img.ch[c], f = pushPullFill(x, wts, w, h), sgm = p.noise ? noiseSigma(x, w, h) : 0, d = starless.ch[c];
      for (let i = 0; i < n; i++) { const b = blend[i]; d[i] = x[i] * (1 - b) + (f[i] + (sgm ? gauss() * sgm * b : 0)) * b; }
      await ctx.job.step(0.4 + 0.55 * (c + 1) / img.nc, 'Inpainting');
    }
    starless.clamp01();
    const outputs = [];
    if (p.starless) outputs.push({ id: ctx.viewId + '_starless', img: starless });
    if (p.stars) {
      const st = img.blank();
      for (let c = 0; c < img.nc; c++) { const x = img.ch[c], sl = starless.ch[c], d = st.ch[c]; for (let i = 0; i < n; i++) d[i] = p.unscreen ? clamp01(1 - (1 - x[i]) / Math.max(1e-6, 1 - sl[i])) : Math.max(0, x[i] - sl[i]); }
      outputs.push({ id: ctx.viewId + '_stars', img: st });
    }
    ctx.log(`StarRemoval: ${nStars} Sterne entfernt, ${(100 * mask.reduce((a, b) => a + b, 0) / n).toFixed(2)} % der Pixel maskiert`);
    return { outputs };
  }
});

// ---------- Geometrie ----------
defProc({
  id: 'DynamicCrop', cat: 'geometry', short: 'Crop', geometry: true, widget: 'crop',
  desc: 'Beschneiden mit optionaler Drehung (DynamicCrop): Rechteck im Bild ziehen oder Werte eingeben. Entfernt z. B. Stapelränder vor der Hintergrundmodellierung.',
  params: [pInt('x', 'Links (px)', 0, 0, 100000), pInt('y', 'Oben (px)', 0, 0, 100000), pInt('width', 'Breite (px)', 100, 1, 100000), pInt('height', 'Höhe (px)', 100, 1, 100000),
    pNum('angle', 'Drehwinkel (°)', 0, -180, 180, 0.01), pSel('interp', 'Interpolation', 'bicubic', INTERP_OPTS, { when: p => p.angle !== 0 })],
  init(p, img) { if (img) { const mx = Math.round(img.w * 0.03), my = Math.round(img.h * 0.03); Object.assign(p, { x: mx, y: my, width: img.w - 2 * mx, height: img.h - 2 * my }); } },
  async run(img, p, ctx) {
    const W = clamp(Math.round(p.width), 1, 100000), H = clamp(Math.round(p.height), 1, 100000);
    if (!p.angle) {
      const x0 = clamp(Math.round(p.x), 0, img.w - 1), y0 = clamp(Math.round(p.y), 0, img.h - 1);
      return img.crop(x0, y0, Math.min(W, img.w - x0), Math.min(H, img.h - y0));
    }
    // Pixelmitten liegen auf ganzen Zahlen: die Mitte von W Pixeln ist (W − 1) / 2, nicht W / 2
    const [ca, sa] = cosSinDeg(p.angle), ox = (W - 1) / 2, oy = (H - 1) / 2, cx = p.x + ox, cy = p.y + oy;
    return warpAffine(img, [ca, -sa, cx - ca * ox + sa * oy, sa, ca, cy - sa * ox - ca * oy], W, H, p.interp, 0, ctx.job);
  }
});
defProc({
  id: 'Rotation', cat: 'geometry', short: 'Rotate', geometry: true,
  desc: 'Dreht das Bild um einen beliebigen Winkel (gegen den Uhrzeigersinn positiv), optional mit vergrößerter Arbeitsfläche.',
  params: [pNum('angle', 'Winkel (°)', 90, -180, 180, 0.01), pSel('interp', 'Interpolation', 'bicubic', INTERP_OPTS), pBool('expand', 'Arbeitsfläche erweitern', true), pNum('fill', 'Füllwert', 0, 0, 1, 0.01)],
  run(img, p, ctx) {
    const [ca, sa] = cosSinDeg(-p.angle);
    const W = p.expand ? Math.round(Math.abs(img.w * ca) + Math.abs(img.h * sa)) : img.w, H = p.expand ? Math.round(Math.abs(img.w * sa) + Math.abs(img.h * ca)) : img.h;
    const cx = (img.w - 1) / 2, cy = (img.h - 1) / 2, ox = (W - 1) / 2, oy = (H - 1) / 2; // Pixelmitten auf ganzen Zahlen
    return warpAffine(img, [ca, sa, cx - ca * ox - sa * oy, -sa, ca, cy + sa * ox - ca * oy], W, H, p.interp, p.fill, ctx.job);
  }
});
defProc({
  id: 'FastRotation', cat: 'geometry', short: 'Fast', geometry: true, desc: 'Verlustfreie Drehung um 90°/180° und Spiegelung.',
  params: [pSel('op', 'Operation', 'cw90', [['cw90', '90° im Uhrzeigersinn'], ['ccw90', '90° gegen den Uhrzeigersinn'], ['r180', '180°'], ['flipH', 'Horizontal spiegeln'], ['flipV', 'Vertikal spiegeln']])],
  run: (img, p) => ({ cw90: () => rotate90(img, true), ccw90: () => rotate90(img, false), r180: () => rotate180(img), flipH: () => flipH(img), flipV: () => flipV(img) })[p.op]()
});
defProc({
  id: 'Resample', cat: 'geometry', short: 'Resample', geometry: true, desc: 'Skaliert das Bild auf einen Prozentsatz oder eine Zielgröße (Verkleinerung per Flächenmittelung, Vergrößerung per Interpolation).',
  params: [pSel('mode', 'Modus', 'percent', [['percent', 'Prozent'], ['size', 'Zielgröße']]), pNum('percent', 'Skalierung (%)', 50, 1, 800, 0.5, { when: p => p.mode === 'percent' }),
    pInt('width', 'Breite (px)', 1000, 1, 50000, { when: p => p.mode === 'size' }), pInt('height', 'Höhe (px)', 0, 0, 50000, { when: p => p.mode === 'size', tip: '0 = Seitenverhältnis beibehalten' }),
    pSel('interp', 'Methode', 'auto', [['auto', 'Automatisch'], ['area', 'Flächenmittelung'], ...INTERP_OPTS])],
  async run(img, p, ctx) {
    let W, H;
    if (p.mode === 'percent') { W = Math.max(1, Math.round(img.w * p.percent / 100)); H = Math.max(1, Math.round(img.h * p.percent / 100)); }
    else { W = Math.max(1, p.width); H = p.height > 0 ? p.height : Math.max(1, Math.round(img.h * W / img.w)); }
    const area = (im, aw, ah) => { const out = new Img(aw, ah, im.nc); for (let c = 0; c < im.nc; c++) out.ch[c] = resampleAreaCh(im.ch[c], im.w, im.h, aw, ah); return out; };
    let m = p.interp;
    if (m === 'auto') { // je Achse: verkleinern per Flächenmittelung, vergrößern per Interpolation
      const aw = Math.min(W, img.w), ah = Math.min(H, img.h);
      if (aw < img.w || ah < img.h) img = area(img, aw, ah);
      if (W === img.w && H === img.h) return aw === W && ah === H ? img.clone() : img;
      m = 'bicubic';
    }
    if (m === 'area') return area(img, W, H);
    const sx = img.w / W, sy = img.h / H;
    return warpAffine(img, [sx, 0, (sx - 1) / 2, 0, sy, (sy - 1) / 2], W, H, m, 0, ctx.job);
  }
});
defProc({
  id: 'IntegerResample', cat: 'geometry', short: 'Binning', geometry: true, desc: 'Ganzzahliges Binning (Verkleinern um Faktor 2–8 per Mittelwert oder Median) bzw. Vergrößern durch Pixelwiederholung.',
  params: [pInt('factor', 'Faktor', 2, 2, 8), pSel('dir', 'Richtung', 'down', [['down', 'Verkleinern (Binning)'], ['up', 'Vergrößern']]), pSel('method', 'Methode', 'average', [['average', 'Mittelwert'], ['median', 'Median'], ['max', 'Maximum']], { when: p => p.dir === 'down' })],
  run(img, p) {
    const k = p.factor;
    if (p.dir === 'up') { const out = new Img(img.w * k, img.h * k, img.nc); for (let c = 0; c < img.nc; c++) { const s = img.ch[c], d = out.ch[c]; for (let y = 0; y < out.h; y++) for (let x = 0; x < out.w; x++) d[y * out.w + x] = s[((y / k) | 0) * img.w + ((x / k) | 0)]; } return out; }
    if (p.method === 'average') return blockAverage(img, k);
    const W = Math.floor(img.w / k), H = Math.floor(img.h / k), out = new Img(W, H, img.nc), buf = new Float32Array(k * k);
    for (let c = 0; c < img.nc; c++) { const s = img.ch[c], d = out.ch[c]; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let t = 0; for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) buf[t++] = s[(y * k + j) * img.w + x * k + i]; d[y * W + x] = p.method === 'max' ? Math.max(...buf) : quickselect(buf, buf.length, buf.length >> 1); } }
    return out;
  }
});

// ---------- Vorverarbeitung ----------
// Gewicht aus dem SubframeSelector (0 = Bild nicht verwenden); ohne Messung 1
const subWeight = v => { const g = v.meta && v.meta.weight; return Number.isFinite(g) && g >= 0 ? g : 1; };
const exposureOf = v => { const k = fitsKV(v.fits || []); return +(k.EXPTIME ?? k.EXPOSURE ?? 0) || 0; };
defProc({
  id: 'ImageCalibration', cat: 'preproc', short: 'Calib', kind: 'global',
  desc: 'Kalibriert Lightframes mit Master-Bias, Master-Dark (optional skaliert/optimiert) und Master-Flat. Erzeugt neue, kalibrierte Bilder.',
  params: [pViews('targets', 'Lightframes'), pView('bias', 'Master-Bias', { optional: true }), pView('dark', 'Master-Dark', { optional: true }), pView('flat', 'Master-Flat', { optional: true }),
    pBool('darkHasBias', 'Dark enthält Bias', true), pSel('darkScale', 'Dark-Skalierung', 'none', [['none', 'Keine'], ['exposure', 'Nach Belichtungszeit'], ['optimize', 'Optimieren (Rauschminimum)']]),
    pNum('pedestal', 'Ausgabe-Sockel', 0, 0, 0.05, 0.0001, { digits: 4 }), pBool('cfaFlat', 'CFA-Flat pro Farbkanal normieren', true), pText('suffix', 'Namenszusatz', '_c')],
  async run(_, p, ctx) {
    if (!p.targets.length) throw new Error('Keine Lightframes ausgewählt');
    const bias = p.bias ? ctx.getImg(p.bias) : null, darkV = p.dark ? ctx.getView(p.dark) : null, flatV = p.flat ? ctx.getView(p.flat) : null;
    const flatN = flatV ? normalizeFlat(flatV.img, p.cfaFlat && flatV.img.nc === 1 && !!(flatV.meta && flatV.meta.bayer)) : null, outputs = [];
    for (let t = 0; t < p.targets.length; t++) {
      const v = ctx.getView(p.targets[t]); let k = 1;
      if (darkV && p.darkScale === 'exposure') { const le = exposureOf(v), de = exposureOf(darkV); k = le > 0 && de > 0 ? le / de : 1; }
      else if (darkV && p.darkScale === 'optimize') k = optimizeDarkScale(v.img, bias, darkV.img, p.darkHasBias);
      const out = calibrateImage(v.img, { bias, dark: darkV ? darkV.img : null, flatN, darkHasBias: p.darkHasBias, darkScale: k, pedestal: p.pedestal });
      outputs.push({ id: v.id + p.suffix, img: out, fits: v.fits, meta: { ...(v.meta || {}) } });
      ctx.log(`ImageCalibration: ${v.id}` + (darkV ? ` (Dark-Faktor ${fmt(k, 3)})` : ''));
      await ctx.job.step((t + 1) / p.targets.length);
    }
    return { outputs };
  }
});
defProc({
  id: 'CosmeticCorrection', cat: 'preproc', short: 'CC-Fix',
  desc: 'Entfernt heiße und kalte Pixel – automatisch (lokaler Vergleich, sternsicher) und/oder anhand einer Fehlerkarte aus dem Master-Dark. CFA-tauglich.',
  params: [pBool('hot', 'Heiße Pixel automatisch', true), pNum('hotSigma', 'Heiß: Schwelle (σ)', 3, 1, 20, 0.1, { when: p => p.hot }), pBool('cold', 'Kalte Pixel automatisch', true),
    pNum('coldSigma', 'Kalt: Schwelle (σ)', 3, 1, 20, 0.1, { when: p => p.cold }), pSel('cfa', 'CFA-Bild (Bayer)', 'auto', [['auto', 'Automatisch'], ['yes', 'Ja'], ['no', 'Nein']]),
    pView('dark', 'Master-Dark für Fehlerkarte', { optional: true, filter: 'same' }), pNum('darkSigma', 'Dark-Schwelle (σ)', 5, 2, 50, 0.5, { when: p => !!p.dark })],
  run(img, p, ctx) {
    const cfa = p.cfa === 'auto' ? img.nc === 1 && !!(ctx.view && ctx.view.meta && ctx.view.meta.bayer) : p.cfa === 'yes';
    const map = p.dark ? hotMapFromDark(ctx.getImg(p.dark), p.darkSigma) : null;
    const r = cosmeticCorrect(img, { hot: p.hot, hotSigma: p.hotSigma, cold: p.cold, coldSigma: p.coldSigma, cfa, defectMap: map });
    ctx.log(`CosmeticCorrection: ${r.nHot} heiße, ${r.nCold} kalte Pixel korrigiert` + (map ? `, ${r.nMap} aus Fehlerkarte` : ''));
    return r.img;
  }
});
defProc({
  id: 'Debayer', cat: 'preproc', short: 'Debayer', kind: 'create',
  desc: 'Wandelt ein CFA-Rohbild (Farbkamera, Bayer-Matrix) in ein RGB-Bild um. Das Muster wird aus dem FITS-Header (BAYERPAT) gelesen.',
  params: [pSel('pattern', 'Bayer-Muster', 'auto', [['auto', 'Automatisch (Header)'], ['RGGB', 'RGGB'], ['BGGR', 'BGGR'], ['GRBG', 'GRBG'], ['GBRG', 'GBRG']]),
    pSel('method', 'Methode', 'bilinear', [['bilinear', 'Bilinear'], ['superpixel', 'SuperPixel (halbe Größe)']])],
  run(img, p, ctx) {
    if (img.nc !== 1) throw new Error('Debayer benötigt ein einkanaliges CFA-Rohbild');
    const pat = p.pattern === 'auto' ? ctx.view && ctx.view.meta && ctx.view.meta.bayer : p.pattern;
    if (!pat) throw new Error('Kein Bayer-Muster im Header gefunden – bitte manuell wählen');
    return { outputs: [{ id: ctx.viewId + '_RGB', img: debayer(img, pat, p.method), fits: ctx.view.fits, meta: { ...(ctx.view.meta || {}), bayer: null } }] };
  }
});
defProc({
  id: 'SubframeSelector', cat: 'preproc', short: 'SFS', kind: 'analysis', global: true,
  desc: 'Vermisst Einzelbilder (FWHM, Exzentrizität, Sternanzahl, Rauschen, SNR), berechnet Gewichte per Formel und markiert Bilder als angenommen/abgelehnt. Die Gewichte nutzt ImageIntegration („Subframe-Gewichte“).',
  params: [pViews('targets', 'Bilder'), pSel('model', 'PSF-Modell', 'gaussian', [['gaussian', 'Gauß'], ['moffat', 'Moffat']]),
    pText('weight', 'Gewichtsformel', 'SNR * (1 / FWHM)^2'), pText('approve', 'Annahme-Bedingung', 'FWHM < 6 && Eccentricity < 0.75 && Stars > 10'),
    pInfo('Variablen: FWHM, FWHMarcsec, Eccentricity, SNR, Noise, Stars, Median, Index')],
  async run(_, p, ctx) {
    if (!p.targets.length) throw new Error('Keine Bilder ausgewählt');
    const rows = [];
    for (let t = 0; t < p.targets.length; t++) {
      const v = ctx.getView(p.targets[t]), m = measureFrame(v.img, { model: p.model }), k = fitsKV(v.fits || []);
      const scale = k.XPIXSZ && k.FOCALLEN ? 206.265 * k.XPIXSZ / k.FOCALLEN : null;
      rows.push({ id: v.id, FWHM: m.fwhm, FWHMarcsec: scale ? m.fwhm * scale : m.fwhm, Eccentricity: m.ecc, SNR: m.snr, Noise: m.noise, Stars: m.stars, Median: m.median, Index: t + 1 });
      await ctx.job.step((t + 1) / p.targets.length, `Vermesse ${t + 1}/${p.targets.length}`);
    }
    for (const r of rows) {
      const vars = { ...r }; for (const k of Object.keys(vars)) if (typeof vars[k] === 'number' && !isFinite(vars[k])) vars[k] = 0;
      try { r.weight = evalScalarExpr(p.weight, vars); } catch (e) { throw new Error('Gewichtsformel: ' + e.message); }
      try { r.approved = !!evalScalarExpr(p.approve || '1', vars); } catch (e) { throw new Error('Annahme-Bedingung: ' + e.message); }
    }
    for (const r of rows) if (!(Number.isFinite(r.weight) && r.weight > 0)) r.weight = 0; // z. B. Division durch 0 in der Formel
    const mx = rows.reduce((m, r) => Math.max(m, r.weight), 0) || 1;
    rows.forEach(r => { r.weight /= mx; ctx.setMeta(r.id, { weight: r.weight, approved: r.approved, fwhm: r.FWHM, ecc: r.Eccentricity, snr: r.SNR }); });
    return { report: { title: 'SubframeSelector', columns: ['Bild', 'FWHM px', 'Exz.', 'Sterne', 'SNR', 'Rauschen', 'Gewicht', 'OK'],
      rows: rows.map(r => [r.id, fmt(r.FWHM, 2), fmt(r.Eccentricity, 3), r.Stars, fmt(r.SNR, 2), r.Noise.toExponential(2), fmt(r.weight, 3), r.approved ? '✓' : '✗']) } };
  }
});
defProc({
  id: 'StarAlignment', cat: 'preproc', short: 'Align', kind: 'global',
  desc: 'Registriert Bilder auf ein Referenzbild: Sternerkennung, Dreiecks-Asterismen-Matching, robuste Transformation (Verschiebung, Ähnlichkeit oder affin) und Interpolation.',
  params: [pView('reference', 'Referenzbild'), pViews('targets', 'Zu registrierende Bilder'), pSel('model', 'Transformation', 'similarity', [['translation', 'Nur Verschiebung'], ['similarity', 'Ähnlichkeit (Drehung + Skalierung)'], ['affine', 'Affin']]),
    pSel('interp', 'Interpolation', 'bicubic', INTERP_OPTS), pNum('sensitivity', 'Stern-Empfindlichkeit (σ)', 6, 3, 30, 0.5), pNum('tolerance', 'Toleranz (px)', 2.5, 0.5, 10, 0.1), pText('suffix', 'Namenszusatz', '_r')],
  async run(_, p, ctx) {
    const rv = ctx.getView(p.reference), ri = rv.img, Lr = luminanceOf(ri);
    const rs = detectStars(Lr, ri.w, ri.h, { maxStars: 400, sensitivity: p.sensitivity });
    ctx.log(`StarAlignment: ${rs.length} Sterne im Referenzbild ${rv.id}`);
    const outputs = [];
    for (let t = 0; t < p.targets.length; t++) {
      const v = ctx.getView(p.targets[t]);
      if (v.id === rv.id) { outputs.push({ id: v.id + p.suffix, img: ri.clone(), fits: v.fits, meta: { ...(v.meta || {}) } }); continue; }
      const L = luminanceOf(v.img), st = detectStars(L, v.img.w, v.img.h, { maxStars: 400, sensitivity: p.sensitivity });
      const m = matchStarSets(rs, st, { model: p.model, tolerance: p.tolerance });
      const out = await warpAffine(v.img, m.T, ri.w, ri.h, p.interp, 0, ctx.job.sub(t / p.targets.length, (t + 1) / p.targets.length));
      ctx.log(`  ${v.id}: ${m.matches} Sterne, RMS ${fmt(m.rms, 3)} px, Δx ${fmt(m.dx, 2)}, Δy ${fmt(m.dy, 2)}, Drehung ${fmt(m.rotation, 3)}°, Skala ${fmt(m.scale, 5)}`);
      outputs.push({ id: v.id + p.suffix, img: out, fits: v.fits, meta: { ...(v.meta || {}) } });
    }
    return { outputs };
  }
});
defProc({
  id: 'ImageIntegration', cat: 'preproc', short: 'Stack', kind: 'global',
  desc: 'Stapelt registrierte Bilder: Normalisierung, Gewichtung, Pixel-Rejection (Min/Max, Perzentil, Sigma, Winsorized Sigma, Linear Fit) und Kombination. Optional mit Rejection-Karten.',
  params: [pViews('targets', 'Bilder'), pSel('combine', 'Kombination', 'average', [['average', 'Mittelwert'], ['median', 'Median'], ['min', 'Minimum'], ['max', 'Maximum']]),
    pSel('normalization', 'Normalisierung', 'additive+scaling', [['none', 'Keine'], ['additive', 'Additiv'], ['multiplicative', 'Multiplikativ'], ['additive+scaling', 'Additiv + Skalierung']]),
    pSel('weights', 'Gewichte', 'noise', [['none', 'Keine'], ['noise', 'Rauschbewertung'], ['snr', 'SNR'], ['exposure', 'Belichtungszeit'], ['subframe', 'Subframe-Gewichte']]),
    pSel('rejection', 'Rejection', 'auto', [['auto', 'Automatisch (nach Anzahl)'], ['none', 'Keine'], ['minmax', 'Min/Max'], ['percentile', 'Perzentil'], ['sigma', 'Sigma-Clipping'], ['winsorized', 'Winsorized Sigma'], ['linearfit', 'Linear Fit']]),
    pNum('sigmaLow', 'Sigma unten', 4, 0.5, 10, 0.1, { when: p => ['sigma', 'winsorized', 'linearfit', 'auto'].includes(p.rejection) }),
    pNum('sigmaHigh', 'Sigma oben', 3, 0.5, 10, 0.1, { when: p => ['sigma', 'winsorized', 'linearfit', 'auto'].includes(p.rejection) }),
    pInt('minmaxLow', 'Min/Max: niedrigste verwerfen', 1, 0, 20, { when: p => p.rejection === 'minmax' }), pInt('minmaxHigh', 'Min/Max: höchste verwerfen', 1, 0, 20, { when: p => p.rejection === 'minmax' }),
    pNum('pctLow', 'Perzentil unten', 0.2, 0, 1, 0.01, { when: p => p.rejection === 'percentile' || p.rejection === 'auto' }), pNum('pctHigh', 'Perzentil oben', 0.1, 0, 1, 0.01, { when: p => p.rejection === 'percentile' || p.rejection === 'auto' }),
    pBool('clipLow', 'Bereichsverwerfung unten (leere Ränder)', true), pBool('maps', 'Rejection-Karten erzeugen', false),
    pBool('halves', 'Zusätzlich zwei Halbstapel (für KI-Labor: Noise2Noise)', false), pText('name', 'Name des Ergebnisses', 'integration')],
  async run(_, p, ctx) {
    if (p.targets.length < 2) throw new Error('Mindestens zwei Bilder auswählen');
    const views = p.targets.map(id => ctx.getView(id));
    const r = await integrateImages(views.map(v => v.img), {
      combine: p.combine, normalization: p.normalization, weights: p.weights === 'subframe' ? 'custom' : p.weights, rejection: p.rejection, sigmaLow: p.sigmaLow, sigmaHigh: p.sigmaHigh,
      minmaxLow: p.minmaxLow, minmaxHigh: p.minmaxHigh, pctLow: p.pctLow, pctHigh: p.pctHigh, clipLow: p.clipLow, rejectionMaps: p.maps,
      exposures: views.map(exposureOf), customWeights: views.map(subWeight)
    }, p.halves && views.length >= 4 ? ctx.job.sub(0, 0.5) : ctx.job, m => ctx.log(m));
    const fits = (views[0].fits || []).filter(c => c.k !== 'EXPTIME' && c.k !== 'NCOMBINE');
    const te = views.reduce((s, v) => s + exposureOf(v), 0);
    fits.push({ k: 'NCOMBINE', v: views.length, c: 'Anzahl integrierter Bilder' }); if (te > 0) fits.push({ k: 'EXPTIME', v: te, c: 'Gesamtbelichtung [s]' });
    const gain = r.noiseRef.map((nr, c) => (r.noise[c] > 0 ? nr / r.noise[c] : 0));
    ctx.log(`ImageIntegration: Rauschreduktion gegenüber Referenz ×${gain.map(g => fmt(g, 2)).join(' / ')}`);
    const outputs = [{ id: p.name || 'integration', img: r.img, fits }];
    if (p.maps) outputs.push({ id: (p.name || 'integration') + '_rejLow', img: r.rejLow }, { id: (p.name || 'integration') + '_rejHigh', img: r.rejHigh });
    if (p.halves) {
      if (views.length < 4) ctx.log('ImageIntegration: für Halbstapel sind mindestens 4 Bilder nötig', 'warn');
      else for (const [k, sfx] of [[0, '_A'], [1, '_B']]) {
        const vs = views.filter((_, i) => i % 2 === k);
        const rh = await integrateImages(vs.map(v => v.img), {
          combine: p.combine, normalization: p.normalization, weights: p.weights === 'subframe' ? 'custom' : p.weights, rejection: p.rejection, sigmaLow: p.sigmaLow, sigmaHigh: p.sigmaHigh,
          minmaxLow: p.minmaxLow, minmaxHigh: p.minmaxHigh, pctLow: p.pctLow, pctHigh: p.pctHigh, clipLow: p.clipLow, rejectionMaps: false,
          exposures: vs.map(exposureOf), customWeights: vs.map(subWeight)
        }, ctx.job.sub(0.5 + 0.25 * k, 0.75 + 0.25 * k), () => {});
        outputs.push({ id: (p.name || 'integration') + sfx, img: rh.img, fits });
      }
      if (views.length >= 4) ctx.log('ImageIntegration: Halbstapel _A (gerade) und _B (ungerade) erzeugt – unabhängiges Rauschen, gleiches Signal → KI-Labor, Modus Noise2Noise');
    }
    return { outputs };
  }
});
defProc({
  id: 'BatchPreprocessing', cat: 'preproc', short: 'Batch', kind: 'global', widget: 'batch',
  desc: 'Komplette Vorverarbeitung in einem Durchgang: Master-Bias/-Dark/-Flat, Kalibrierung, Cosmetic Correction, Debayer, Vermessung & Gewichtung, Registrierung und Integration.',
  params: [pSel('cfa', 'Farbkamera (CFA)', 'auto', [['auto', 'Automatisch (Header)'], ['none', 'Nein (Monochrom)'], ['RGGB', 'RGGB'], ['BGGR', 'BGGR'], ['GRBG', 'GRBG'], ['GBRG', 'GBRG']]),
    pSel('debayerMethod', 'Debayer-Methode', 'bilinear', [['bilinear', 'Bilinear'], ['superpixel', 'SuperPixel']]), pBool('cosmetic', 'Cosmetic Correction', true),
    pSel('darkScale', 'Dark-Skalierung', 'none', [['none', 'Keine'], ['exposure', 'Nach Belichtungszeit'], ['optimize', 'Optimieren']]), pNum('pedestal', 'Ausgabe-Sockel', 0, 0, 0.05, 0.0001, { digits: 4 }),
    pSel('regModel', 'Registrierung', 'similarity', [['translation', 'Verschiebung'], ['similarity', 'Ähnlichkeit'], ['affine', 'Affin']]), pSel('interp', 'Interpolation', 'bicubic', INTERP_OPTS),
    pSel('rejection', 'Rejection', 'auto', [['auto', 'Automatisch'], ['percentile', 'Perzentil'], ['sigma', 'Sigma'], ['winsorized', 'Winsorized Sigma'], ['linearfit', 'Linear Fit'], ['none', 'Keine']]),
    pSel('weights', 'Gewichtung', 'quality', [['quality', 'Qualität (SNR × FWHM)'], ['snr', 'SNR'], ['noise', 'Rauschen']]),
    pNum('maxFWHM', 'Max. FWHM (0 = aus)', 0, 0, 20, 0.1), pNum('maxEcc', 'Max. Exzentrizität (0 = aus)', 0, 0, 1, 0.01),
    pBool('masters', 'Master-Frames als Bilder ausgeben', true), pBool('maps', 'Rejection-Karten ausgeben', false)],
  async run(_, p, ctx) {
    const input = ctx.batch;
    if (!input || !input.lights.length) throw new Error('Keine Lightframes in der Liste');
    const r = await runBatchPreprocessing(input, { ...p, rejectionMaps: p.maps }, ctx.job, m => ctx.log(m));
    const outputs = [];
    if (p.masters) for (const [k, im] of Object.entries(r.masters)) if (im) outputs.push({ id: 'master_' + k, img: im, meta: { bayer: input.lights[0] && input.lights[0].info ? input.lights[0].info.bayer : null } });
    outputs.push({ id: 'batch_integration', img: r.result, fits: r.fits });
    if (p.maps && r.rejLow) outputs.push({ id: 'batch_rejLow', img: r.rejLow }, { id: 'batch_rejHigh', img: r.rejHigh });
    return { outputs, report: { title: 'Batch-Vorverarbeitung', columns: ['Frame', 'FWHM', 'Exz.', 'Sterne', 'Gewicht', 'Status'],
      rows: r.report.map(x => [x.name, fmt(x.fwhm, 2), fmt(x.ecc, 3), x.stars, fmt(x.weight, 3), !x.approved ? 'abgelehnt' : x.registered ? 'integriert' : 'nicht registriert']) } };
  }
});

// ---------- PixelMath ----------
defProc({
  id: 'PixelMath', cat: 'pixelmath', short: 'PM', kind: 'flex', widget: 'pixelmath', noPreview: true,
  desc: 'Pixelweise Ausdrücke über alle offenen Bilder (Name = Bezeichner, $T = Zielbild): Arithmetik, Vergleiche, iif(), mtf(), Statistik (med, mean, mad …), Farbfunktionen (CIEL, H, S …), Variablen.',
  params: [pExpr('exprK', 'RGB/K-Ausdruck', '$T'), pBool('separate', 'Getrennte Ausdrücke für R, G, B', false),
    pExpr('exprR', 'R/K', '$T', { when: p => p.separate }), pExpr('exprG', 'G', '$T', { when: p => p.separate }), pExpr('exprB', 'B', '$T', { when: p => p.separate }),
    pText('symbols', 'Symbole (z. B. k = 0.5, t)', ''), pSel('dest', 'Ziel', 'replace', [['replace', 'Zielbild ersetzen'], ['new', 'Neues Bild erzeugen']]),
    pText('newName', 'Name des neuen Bildes', 'PixelMath', { when: p => p.dest === 'new' }), pSel('newSpace', 'Farbraum', 'same', [['same', 'Wie Zielbild'], ['gray', 'Graustufen'], ['rgb', 'RGB']], { when: p => p.dest === 'new' }),
    pInt('newW', 'Breite (ohne Zielbild)', 1024, 1, 20000, { when: p => p.dest === 'new' }), pInt('newH', 'Höhe (ohne Zielbild)', 768, 1, 20000, { when: p => p.dest === 'new' }),
    pBool('rescale', 'Ergebnis auf [0,1] reskalieren', false), pBool('truncate', 'Auf [0,1] begrenzen', true)],
  async run(img, p, ctx) {
    if (!img && p.dest === 'replace') throw new Error('Kein Zielbild – „Neues Bild erzeugen“ wählen oder ein Bild aktivieren');
    const nc = p.dest === 'new' ? (p.newSpace === 'gray' ? 1 : p.newSpace === 'rgb' ? 3 : (img ? img.nc : 1)) : img.nc;
    const exprs = p.separate ? [p.exprR, p.exprG || p.exprR, p.exprB || p.exprR] : [p.exprK];
    const out = await runPixelMath({ exprs, symbols: p.symbols, images: ctx.allImages(), target: img, w: img ? img.w : p.newW, h: img ? img.h : p.newH, nc, rescale: p.rescale, truncate: p.truncate }, ctx.job);
    return p.dest === 'new' ? { outputs: [{ id: p.newName || 'PixelMath', img: out }] } : out;
  }
});

// ---------- Analyse ----------
defProc({
  id: 'Statistics', cat: 'analysis', short: 'Stats', kind: 'analysis',
  desc: 'Statistik pro Kanal: Anzahl, Mittelwert, Median, Standardabweichung, mittlere/mediane absolute Abweichung, Minimum, Maximum, Rauschschätzung (Wavelets) und SNR.',
  params: [pSel('region', 'Bereich', 'image', [['image', 'Ganzes Bild'], ['preview', 'Vorschau-Rechteck']]), pBool('noise', 'Rauschen schätzen', true),
    pSel('scale', 'Darstellung', 'norm', [['norm', 'Normiert [0,1]'], ['16', '16 Bit [0,65535]'], ['8', '8 Bit [0,255]']])],
  run(img, p, ctx) {
    let im = img;
    if (p.region === 'preview') { const r = previewRect(ctx); if (!r) throw new Error('Kein Vorschau-Rechteck definiert'); im = img.crop(r.x0, r.y0, r.x1 - r.x0, r.y1 - r.y0); }
    const st = imageStats(im, p.noise), k = p.scale === '16' ? 65535 : p.scale === '8' ? 255 : 1, d = k === 1 ? 6 : 2;
    const names = im.nc >= 3 ? ['R', 'G', 'B'] : ['K'], row = (l, f, dd = d) => [l, ...st.map(s => fmt(f(s) * (f.raw ? 1 : k), dd))];
    const rows = [['Anzahl', ...st.map(s => s.count.toLocaleString('de-DE'))], row('Mittelwert', s => s.mean), row('Median', s => s.median), row('Std.-Abw.', s => s.stdDev),
      row('Mittl. abs. Abw.', s => s.avgDev), row('MAD', s => s.mad), row('Minimum', s => s.min), row('Maximum', s => s.max)];
    if (p.noise) { rows.push(row('Rauschen σ', s => s.noise)); const snr = s => s.snr; snr.raw = true; rows.push(row('SNR (MADN/σ)', snr, 2)); }
    return { report: { title: `Statistik · ${ctx.viewId}` + (p.region === 'preview' ? ' (Vorschau)' : ''), columns: ['', ...names], rows } };
  }
});
defProc({
  id: 'DynamicPSF', cat: 'analysis', short: 'PSF', kind: 'analysis', widget: 'psf',
  desc: 'Erkennt Sterne und passt elliptische Gauß- oder Moffat-Profile an (Levenberg-Marquardt): FWHM (px und ″), Exzentrizität, Winkel, β. Antippen eines Sterns misst ihn einzeln.',
  params: [pSel('model', 'PSF-Modell', 'moffat', [['gaussian', 'Gauß'], ['moffat', 'Moffat']]), pInt('maxStars', 'Max. Sterne', 60, 5, 500), pNum('sensitivity', 'Empfindlichkeit (σ)', 8, 3, 50, 0.5)],
  run(img, p, ctx) {
    const L = luminanceOf(img), st = detectStars(L, img.w, img.h, { maxStars: 1000, sensitivity: p.sensitivity }), ps = psfSummary(L, img.w, img.h, st, p.maxStars, p.model);
    if (!ps) throw new Error('Keine geeigneten Sterne gefunden');
    const k = fitsKV((ctx.view && ctx.view.fits) || []), scale = k.XPIXSZ && k.FOCALLEN ? 206.265 * k.XPIXSZ / k.FOCALLEN : null;
    const rows = [['Erkannte Sterne', String(st.length)], ['Gefittet', String(ps.n)], ['FWHM (Median)', fmt(ps.fwhm, 2) + ' px' + (scale ? ` · ${fmt(ps.fwhm * scale, 2)}″` : '')], ['Exzentrizität', fmt(ps.ecc, 3)]];
    if (ps.beta) rows.push(['Moffat β', fmt(ps.beta, 2)]);
    if (scale) rows.push(['Bildmaßstab', fmt(scale, 3) + ' ″/px']);
    return { report: { title: `DynamicPSF · ${ctx.viewId}`, columns: ['Größe', 'Wert'], rows }, overlay: { stars: ps.fits } };
  }
});
