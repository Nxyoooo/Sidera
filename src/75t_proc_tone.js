// =====================================================================
//  Tonkurve: Kontrastkurve gezielt auf den Nebel (Hintergrund und Sterne
//  geschützt) mit Feinschärfung in drei Stufen. Ohne DOM (Node-testbar).
// =====================================================================

// Kennwerte für die Tonkurve: Hintergrund, Rauschen, Nebel-Mitte (automatischer Drehpunkt)
// Himmel: Median und Streuung der dunklen Hälfte (robust gegen Nebel und Sterne)
function skyStats(L) {
  const smp = sampleOf(L, 4e5), bg = medianOf(smp.slice()), d = [];
  for (let i = 0; i < smp.length; i++) if (smp[i] <= bg) d.push(bg - smp[i]);
  return { smp, bg, sky: d.length > 10 ? 1.4826 * medianOf(Float32Array.from(d)) : 0 };
}
// Mittelton-Parameter m, der x auf y abbildet (Umkehrung der Mittelton-Übertragungsfunktion)
function mtfSolve(x, y) { const d = 2 * x * y - y - x; return Math.abs(d) < 1e-9 ? 0.5 : clamp(x * (y - 1) / d, 0.001, 0.999); }
function toneStats(L, w, h) {
  const { smp, bg, sky } = skyStats(L), sq = (typeof aiQuantFloor === 'function' ? aiQuantFloor(L) : 0);
  const noise = Math.max(1e-4, noiseSigma(L, w, h), sq, 0.5 * sky), lo = bg + 3 * noise;
  const neb = []; for (let i = 0; i < smp.length; i++) if (smp[i] > lo && smp[i] < 0.97) neb.push(smp[i]);
  neb.sort((a, b) => a - b);
  const pivot = neb.length > 50 ? neb[Math.floor(neb.length * 0.45)] : Math.min(0.9, bg + 0.25 * (1 - bg));
  return { bg, noise, pivot: clamp(pivot, 0.02, 0.95), nebFrac: neb.length / smp.length };
}
// Die Kurve selbst: S-Form um den Drehpunkt p; Steigung im Drehpunkt 1 + 1,6·Kontrast, Endpunkte bleiben fest.
// shadows senkt zusätzlich alles unterhalb des Drehpunkts leicht ab (tieferer Himmel), highlights dämpft die Lichter.
function toneCurveFn(p, st) {
  const pv = p.pivotMode === 'manual' ? clamp(p.pivot, 0.02, 0.98) : st.pivot, a = 1 + 1.6 * p.contrast, sh = p.shadows || 0, hl = p.highlights || 0;
  return x => {
    x = clamp01(x);
    let y = x <= pv ? pv * Math.pow(x / pv, a + 1.2 * sh) : 1 - (1 - pv) * Math.pow((1 - x) / (1 - pv), a);
    if (hl > 0 && x > pv) { const t = (x - pv) / (1 - pv); y += hl * t * t * (x - y); } // Lichter zurück Richtung Original
    return clamp01(y);
  };
}
// Gewichtung „nur Nebel“: weich über dem Himmel einsetzend, Sterne ausgespart
function toneNebulaMask(L, w, h, st, p) {
  const n = w * h, m = new Float32Array(n).fill(1);
  if (p.protectBg) {
    const S = gaussBlur(L, w, h, 2), a = st.bg + 1.5 * st.noise, b = st.bg + 6 * st.noise + 0.02 * (1 - st.bg);
    for (let i = 0; i < n; i++) { const t = clamp01((S[i] - a) / Math.max(1e-6, b - a)); m[i] = t * t * (3 - 2 * t); }
  }
  let stars = 0;
  if (p.protectStars) {
    const sm = new Float32Array(n), list = detectStars(L, w, h, { sensitivity: 4, maxStars: 20000, noise: st.noise, minFWHM: 0.6, maxFWHM: 30, maxEcc: 0.9, border: 1 });
    for (const s of list) {
      const r = Math.min(40, 1.6 * (s.fwhm || 2) + 1.5), R = Math.ceil(r + 2);
      for (let y = Math.max(0, Math.floor(s.y - R)); y <= Math.min(h - 1, Math.ceil(s.y + R)); y++) for (let x = Math.max(0, Math.floor(s.x - R)); x <= Math.min(w - 1, Math.ceil(s.x + R)); x++) {
        const v = clamp01((r + 1.5 - Math.hypot(x - s.x, y - s.y)) / 2); if (v > sm[y * w + x]) sm[y * w + x] = v;
      }
    }
    const sb = gaussBlur(sm, w, h, 1); for (let i = 0; i < n; i++) m[i] *= 1 - clamp01(sb[i] * 1.2);
    stars = list.length;
  }
  return { mask: m, stars };
}
defProc({
  id: 'ToneCurve', cat: 'intensity', short: 'Tonkurve', realtime: true, stretch: true, widget: 'tonecurve',
  desc: 'Tonkurve für gestreckte Bilder: eine Kontrastkurve gezielt auf den Nebel – Himmelshintergrund und Sterne bleiben geschützt – plus Feinschärfung in drei Stufen. Histogramm und Kurve liegen übereinander, der Drehpunkt wird automatisch in die Nebel-Mitte gelegt.',
  params: [pNum('contrast', 'Kontrast', 0.35, 0, 1, 0.01), pSel('pivotMode', 'Drehpunkt', 'auto', [['auto', 'Automatisch (Mitte des Nebels)'], ['manual', 'Manuell']]),
    pNum('pivot', 'Drehpunkt', 0.35, 0.02, 0.98, 0.005, { when: p => p.pivotMode === 'manual' }),
    pNum('shadows', 'Schatten absenken', 0.1, 0, 1, 0.01), pNum('highlights', 'Lichter schonen', 0.3, 0, 1, 0.01),
    pBool('protectBg', 'Himmelshintergrund schützen', true), pBool('protectStars', 'Sterne schützen', true),
    pSel('apply', 'Anwenden auf', 'lum', [['lum', 'Helligkeit (farbtreu)'], ['rgb', 'RGB-Kanäle (kräftigere Farben)']]),
    pInt('sharpen', 'Feinschärfung (Stufe 0–3)', 1, 0, 3), pNum('amount', 'Gesamtstärke', 1, 0, 1, 0.01)],
  summary: p => `Kontrast ${p.contrast.toFixed(2)} · Feinschärfung ${p.sharpen}`,
  run(img, p, ctx) {
    const w = img.w, h = img.h, n = w * h, L = luminanceOf(img), st = toneStats(L, w, h), f = toneCurveFn(p, st);
    const lut = new Float32Array(4097); for (let i = 0; i <= 4096; i++) lut[i] = f(i / 4096);
    const F = x => { const t = clamp01(x) * 4096, i = Math.floor(t), r = t - i; return i >= 4096 ? lut[4096] : lut[i] + (lut[i + 1] - lut[i]) * r; };
    const { mask, stars } = toneNebulaMask(L, w, h, st, p), A = p.amount, out = img.blank();
    if (ctx && ctx.log) ctx.log(`ToneCurve: Himmel ${st.bg.toFixed(3)}, Rauschen ${st.noise.toExponential(1)}, Drehpunkt ${(p.pivotMode === 'manual' ? p.pivot : st.pivot).toFixed(3)}${p.protectStars ? `, ${stars} Sterne geschützt` : ''}`);
    if (img.nc >= 3 && p.apply === 'rgb') {
      for (let c = 0; c < img.nc; c++) { const x = img.ch[c], o = out.ch[c]; for (let i = 0; i < n; i++) { const wgt = A * mask[i]; o[i] = clamp01(x[i] + wgt * (F(x[i]) - x[i])); } }
    } else {
      for (let i = 0; i < n; i++) { const d = A * mask[i] * (F(L[i]) - L[i]); for (let c = 0; c < img.nc; c++) out.ch[c][i] = clamp01(img.ch[c][i] + d); }
    }
    if (p.sharpen > 0) { // Feinschärfung: kleiner Unscharf-Maskierer auf der Helligkeit, nur im Nebel, mit Rauschschwelle
      const sg = [0, 0.7, 1.0, 1.4][p.sharpen], amt = [0, 0.45, 0.7, 1.0][p.sharpen] * A, L2 = luminanceOf(out), B = gaussBlur(L2, w, h, sg), thr = 1.2 * st.noise;
      for (let i = 0; i < n; i++) {
        const d = L2[i] - B[i], ad = Math.abs(d); if (ad <= thr) continue;
        const dd = (d > 0 ? ad - thr : thr - ad) * amt * mask[i];
        for (let c = 0; c < img.nc; c++) out.ch[c][i] = clamp01(out.ch[c][i] + dd);
      }
    }
    return out;
  }
});
