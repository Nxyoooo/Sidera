// =====================================================================
//  Weitere Prozesse: Sterne wieder einfügen (StarRecombination), Streifen entfernen (BandingReduction),
//  Schmalband in RGB einmischen mit Kontinuum-Abzug (NarrowbandRGB)
// =====================================================================

// ---------- Sterne wieder einfügen ----------
// Nach Caelum/StarRemoval: das bearbeitete sternlose Bild ist aktiv, das Sternbild wird wieder hineingemischt.
function starBlend(a, s, mode) {
  if (mode === 'add') return a + s;
  if (mode === 'lighten') return a > s ? a : s;
  return 1 - (1 - a) * (1 - (s < 1 ? s : 1)); // Screen: ~((~a)*(~s))
}
defProc({
  id: 'StarRecombination', cat: 'mask', short: 'Sterne+',
  desc: 'Fügt ein Sternbild (z. B. von Caelum oder StarRemoval) wieder in das bearbeitete sternlose Bild ein – per Screen, Addition oder Aufhellen. Helligkeit, Farbsättigung und Größe der Sterne lassen sich dabei getrennt einstellen.',
  params: [pView('stars', 'Sternbild', { filter: 'same' }),
    pSel('mode', 'Mischung', 'screen', [['screen', 'Screen (gestreckte Bilder, empfohlen)'], ['add', 'Addition (lineare Bilder)'], ['lighten', 'Aufhellen (Maximum)']]),
    pNum('amount', 'Sternhelligkeit', 1, 0, 3, 0.01), pNum('sat', 'Sternfarbe (Sättigung)', 1, 0, 3, 0.01),
    pNum('shrink', 'Sterne verkleinern', 0, 0, 1, 0.01)],
  run(img, p, ctx) {
    let S = ctx.getImg(p.stars);
    if (!S.sameSize(img)) throw new Error('Sternbild und Zielbild müssen gleich groß sein');
    const n = img.n, nc = img.nc, out = img.blank();
    // Verkleinern: Sternbild sanft erodieren (Minimum 3×3) und mit dem Original mischen – Kerne bleiben, Säume schrumpfen
    if (p.shrink > 0) {
      const ch = S.ch.map(c => { const e = rankFilter(c, S.w, S.h, 'circle', 1, 0), d = new Float32Array(n); for (let i = 0; i < n; i++) d[i] = c[i] + (e[i] - c[i]) * p.shrink; return d; });
      S = new Img(S.w, S.h, S.nc, ch);
    }
    const sc = S.nc >= 3 ? S.ch : [S.ch[0], S.ch[0], S.ch[0]];
    for (let i = 0; i < n; i++) {
      let r = sc[0][i], g = sc[1][i], b = sc[2][i];
      if (p.sat !== 1) { const L = (r + g + b) / 3; r = L + (r - L) * p.sat; g = L + (g - L) * p.sat; b = L + (b - L) * p.sat; }
      r = Math.max(0, r * p.amount); g = Math.max(0, g * p.amount); b = Math.max(0, b * p.amount);
      if (nc >= 3) {
        out.ch[0][i] = clamp01(starBlend(img.ch[0][i], r, p.mode)); out.ch[1][i] = clamp01(starBlend(img.ch[1][i], g, p.mode)); out.ch[2][i] = clamp01(starBlend(img.ch[2][i], b, p.mode));
        for (let c = 3; c < nc; c++) out.ch[c][i] = img.ch[c][i];
      } else out.ch[0][i] = clamp01(starBlend(img.ch[0][i], (r + g + b) / 3, p.mode));
    }
    ctx.log(t('Sterne eingefügt aus {0} ({1})', p.stars, p.mode));
    return out;
  }
});

// ---------- Streifen entfernen (Banding) ----------
// Je Zeile (bzw. Spalte): Abweichung vom Median der Nachbarzeilen – glatte Strukturen und Kanten bleiben dabei
// erhalten, nur der zeilenweise Versatz bleibt übrig. Davon der Median über die Zeile (zweimal um den eigenen Wert
// beschnitten, damit Sterne und helle Stellen nicht zählen). Für die Geschwindigkeit genügt eine Stichprobe von Spalten.
function bandOffsets(src, w, h, horiz, protect, k) {
  const len = horiz ? h : w, cntAll = horiz ? w : h, step = Math.max(1, Math.ceil(cntAll / 800)), cnt = Math.ceil(cntAll / step);
  const at = (l, j) => (horiz ? l * w + j : j * w + l), nb = new Float32Array(2 * k + 1), R = new Float32Array(len * cnt);
  for (let l = 0; l < len; l++) {
    const a = Math.max(0, l - k), b = Math.min(len - 1, l + k), m = b - a + 1;
    for (let q = 0; q < cnt; q++) {
      const j = q * step;
      for (let r = 0; r < m; r++) nb[r] = src[at(a + r, j)];
      R[l * cnt + q] = src[at(l, j)] - quickselect(nb, m, m >> 1);
    }
  }
  const s = sampleOf(R, 1e6), med = medianOf(s), sig = Math.max(1e-9, madOf(s, med) * 1.4826);
  const off = new Float32Array(len), buf = new Float32Array(cnt);
  for (let l = 0; l < len; l++) {
    const row = R.subarray(l * cnt, (l + 1) * cnt);
    let c = kthSmallest(row.slice(), (cnt - 1) >> 1);
    for (let it = 0; it < 2; it++) {
      let m = 0; for (let q = 0; q < cnt; q++) { const v = row[q]; if (Math.abs(v - c) <= protect * sig) buf[m++] = v; }
      if (m >= Math.max(8, 0.1 * cnt)) c = kthSmallest(buf.subarray(0, m), (m - 1) >> 1);
    }
    off[l] = c - med;
  }
  return off;
}
defProc({
  id: 'BandingReduction', cat: 'background', short: 'Banding',
  desc: 'Entfernt waagerechte und/oder senkrechte Streifen (Banding, Zeilen- und Spaltenrauschen von CMOS- und DSLR-Sensoren). Für jede Zeile bzw. Spalte wird der Versatz gegenüber den Nachbarzeilen robust gemessen – ohne Sterne und helle Objekte – und abgezogen.',
  params: [pSel('dir', 'Richtung', 'h', [['h', 'Waagerechte Streifen (Zeilen)'], ['v', 'Senkrechte Streifen (Spalten)'], ['hv', 'Beide']]),
    pNum('amount', 'Stärke', 1, 0, 1, 0.01), pNum('protect', 'Schutz heller Bereiche (σ)', 2, 0.5, 10, 0.1), pInt('scale', 'Vergleichsfenster (Zeilen)', 8, 2, 64)],
  async run(img, p, ctx) {
    const out = img.clone(), w = img.w, h = img.h, dirs = p.dir === 'hv' ? [true, false] : [p.dir !== 'v'];
    let k = 0, worst = 0;
    for (let c = 0; c < img.nc; c++) for (const horiz of dirs) {
      await ctx.job.step(k++ / (img.nc * dirs.length), t('Streifen messen'));
      const d = out.ch[c], off = bandOffsets(d, w, h, horiz, p.protect, p.scale);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] -= p.amount * off[horiz ? y : x];
      for (const o of off) worst = Math.max(worst, Math.abs(o));
    }
    ctx.log(t('Streifen entfernt – größter Versatz {0}', fmt(worst, 5)));
    return out;
  }
});

// ---------- Schmalband in RGB einmischen (HαRGB / OIII) ----------
// Kontinuum-Faktor aus Sternen: Sterne leuchten im Kontinuum, ihr Flussverhältnis Schmalband/Breitband
// ist der Anteil, den das Schmalbandbild vom Breitbandkanal „mitsieht“ – abgezogen bleibt reine Emission.
function continuumFactor(nb, bb, w, h) {
  const stars = detectStars(bb, w, h, { sensitivity: 8, maxStars: 150, maxFWHM: 20 }), buf = new Float32Array(4096), q = [];
  for (const s of stars) {
    const r = Math.max(2, 1.5 * s.fwhm), r2 = r * r, x0 = Math.max(0, Math.floor(s.x - r)), x1 = Math.min(w - 1, Math.ceil(s.x + r)), y0 = Math.max(0, Math.floor(s.y - r)), y1 = Math.min(h - 1, Math.ceil(s.y + r));
    const bN = ringMedian(nb, w, h, s.x, s.y, r + 2, r + 6, buf), bB = ringMedian(bb, w, h, s.x, s.y, r + 2, r + 6, buf);
    let fN = 0, fB = 0, sat = false;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if ((x - s.x) ** 2 + (y - s.y) ** 2 > r2) continue;
      const o = y * w + x; if (bb[o] > 0.97 || nb[o] > 0.97) sat = true;
      fN += nb[o] - bN; fB += bb[o] - bB;
    }
    if (!sat && fB > 0 && fN > 0) q.push(fN / fB);
  }
  return q.length >= 5 ? { k: medianOf(Float32Array.from(q)), n: q.length } : null;
}
// Emission = Schmalband − k · Breitband, Hintergrund auf 0
function emissionOf(nb, bb, k, n) {
  const e = new Float32Array(n);
  for (let i = 0; i < n; i++) e[i] = nb[i] - k * bb[i];
  const m = medianOf(sampleOf(e, 1e6));
  for (let i = 0; i < n; i++) e[i] = Math.max(0, e[i] - m);
  return e;
}
defProc({
  id: 'NarrowbandRGB', cat: 'color', short: 'HαRGB',
  desc: 'Mischt Hα (in Rot) und [OIII] (in Grün und Blau) in ein RGB-Farbbild – für kräftige Emissionsnebel bei natürlichen Sternfarben. Vorher wird das Kontinuum abgezogen: Der Anteil des Breitbandlichts im Schmalbandbild wird an den Sternen gemessen, übrig bleibt reine Emission.',
  params: [pView('ha', 'Hα', { filter: 'mono', optional: true }), pView('oiii', '[OIII]', { filter: 'mono', optional: true }),
    pNum('haBoost', 'Hα-Stärke', 1, 0, 8, 0.05), pNum('oiiiBoost', '[OIII]-Stärke', 1, 0, 8, 0.05),
    pBool('cont', 'Kontinuum abziehen (nur Emission einmischen)', true),
    pNum('haK', 'Kontinuum-Faktor Hα (0 = aus Sternen)', 0, 0, 5, 0.001, { when: p => p.cont }), pNum('oiiiK', 'Kontinuum-Faktor [OIII] (0 = aus Sternen)', 0, 0, 5, 0.001, { when: p => p.cont }),
    pSel('oiiiTo', '[OIII] einmischen in', 'gb', [['gb', 'Grün und Blau'], ['b', 'Blau'], ['g', 'Grün']]),
    pBool('emission', 'Emissionsbilder als neue Bilder ausgeben', false)],
  run(img, p, ctx) {
    if (img.nc < 3) throw new Error('Das Zielbild muss ein RGB-Farbbild sein');
    if (!p.ha && !p.oiii) throw new Error('Bitte ein Hα- oder [OIII]-Bild wählen');
    const n = img.n, w = img.w, h = img.h, out = img.clone(), outputs = [];
    const take = (id, name) => { const m = ctx.getImg(id); if (!m.sameSize(img)) throw new Error(t('{0} muss genauso groß sein wie das Zielbild (registriert)', name)); return m.ch[0]; };
    const mix = (id, name, bb, kSet, boost, add) => {
      const nb = take(id, name);
      let k = 0;
      if (p.cont) {
        if (kSet > 0) k = kSet;
        else { const f = continuumFactor(nb, bb, w, h); if (!f) throw new Error(t('{0}: zu wenige Sterne für den Kontinuum-Faktor – bitte von Hand eintragen', name)); k = f.k; ctx.log(t('{0}: Kontinuum-Faktor {1} (aus {2} Sternen)', name, k.toFixed(4), f.n)); }
      }
      const e = p.cont ? emissionOf(nb, bb, k, n) : emissionOf(nb, bb, 0, n);
      for (const [c, f] of add) { const d = out.ch[c]; for (let i = 0; i < n; i++) d[i] = clamp01(d[i] + boost * f * e[i]); }
      if (p.emission) outputs.push({ id: name.replace(/[^A-Za-z0-9]/g, '') + '_Emission', img: new Img(w, h, 1, [e]) });
    };
    if (p.ha) mix(p.ha, 'Hα', img.ch[0], p.haK, p.haBoost, [[0, 1]]);
    if (p.oiii) {
      const gb = new Float32Array(n); for (let i = 0; i < n; i++) gb[i] = 0.5 * (img.ch[1][i] + img.ch[2][i]);
      mix(p.oiii, 'OIII', gb, p.oiiiK, p.oiiiBoost, p.oiiiTo === 'b' ? [[2, 1]] : p.oiiiTo === 'g' ? [[1, 1]] : [[1, 0.5], [2, 1]]);
    }
    return outputs.length ? { img: out, outputs } : out;
  }
});
