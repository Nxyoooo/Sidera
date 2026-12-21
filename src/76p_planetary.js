// =====================================================================
//  Planeten: Stacking im Stil von PIPP und AutoStakkert (Planet finden
//  und zentrieren, Qualität bewerten, Referenz, Ausrichtungspunkte mit
//  lokaler Frame-Auswahl, Skalierung) und Bearbeitung im Stil von
//  RegiStax (Wavelets, RGB-Ausrichtung)
// =====================================================================

// ---------- Planet finden (Schwerpunkt über der Helligkeitsschwelle) ----------
function detectPlanet(L, w, h) {
  const step = Math.max(1, Math.floor(Math.sqrt(w * h / 30000))), smp = [];
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) smp.push(L[y * w + x]);
  smp.sort((a, b) => a - b);
  const bg = smp[Math.floor(smp.length * 0.1)], mx = smp[Math.min(smp.length - 1, Math.floor(smp.length * 0.9995))];
  if (!(mx - bg > 0.015)) return { ok: false, cx: w / 2, cy: h / 2, diam: 0, bg, mx, partial: false };
  const thr = bg + 0.25 * (mx - bg);
  let cx = 0, cy = 0, r = Infinity;
  for (let it = 0; it < 3; it++) {
    let sw = 0, sx = 0, sy = 0, cnt = 0; const r2 = r * r;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = L[y * w + x]; if (v <= thr) continue;
      if (r2 < Infinity && (x - cx) * (x - cx) + (y - cy) * (y - cy) > r2) continue;
      const wt = v - bg; sw += wt; sx += wt * x; sy += wt * y; cnt++;
    }
    if (!sw) break;
    cx = sx / sw; cy = sy / sw; const diam = 2 * Math.sqrt(cnt / Math.PI); r = 0.8 * diam + 4;
    if (it === 2 || cnt < 20) {
      const rad = diam / 2, partial = cx - rad < 2 || cy - rad < 2 || cx + rad > w - 3 || cy + rad > h - 3;
      return { ok: cnt >= 20, cx, cy, diam, bg, mx, partial };
    }
  }
  return { ok: false, cx: w / 2, cy: h / 2, diam: 0, bg, mx, partial: false };
}
// Schärfe: Laplace-Energie der (rauschrobust) geglätteten Helligkeit, normiert auf die Helligkeit²
function sharpnessOf(L, w, h, x0, y0, x1, y1, sigma) {
  x0 = Math.max(0, Math.floor(x0)); y0 = Math.max(0, Math.floor(y0)); x1 = Math.min(w, Math.ceil(x1)); y1 = Math.min(h, Math.ceil(y1));
  const rw = x1 - x0, rh = y1 - y0; if (rw < 8 || rh < 8) return 0;
  let reg = new Float32Array(rw * rh);
  for (let y = 0; y < rh; y++) reg.set(L.subarray((y + y0) * w + x0, (y + y0) * w + x1), y * rw);
  if (sigma > 0.25) reg = gaussBlur(reg, rw, rh, sigma);
  let e = 0, m = 0, n = 0;
  for (let y = 2; y < rh - 2; y++) for (let x = 2; x < rw - 2; x++) {
    const i = y * rw + x, lap = 4 * reg[i] - reg[i - 1] - reg[i + 1] - reg[i - rw] - reg[i + rw];
    e += lap * lap; m += reg[i]; n++;
  }
  m /= Math.max(1, n); return n ? e / n / (m * m + 1e-6) : 0;
}
// Frame lesen und bei Bedarf debayern
async function readFrame(src, i, pat) {
  let img = await src.read(i);
  if (pat && img.nc === 1) img = debayer(img, pat, 'bilinear');
  return img;
}
function stackPattern(src, p) { return p.debayer === 'auto' ? (src.bayer || null) : p.debayer === 'none' ? null : p.debayer; }
function frameRange(src, p) { const a = Math.max(0, Math.min(src.frames - 1, (p.start | 0))), b = p.end > 0 ? Math.min(src.frames, p.end | 0) : src.frames; return [a, Math.max(a + 1, b)]; }

// ---------- Analyse aller Frames: Position, Größe, Helligkeit, Qualität ----------
function analysisKey(src, p) { const [a, b] = frameRange(src, p); return JSON.stringify([a, b, stackPattern(src, p), p.mode, p.noiseRob, p.mode !== 'surface' && p.rejectPartial !== false]); }
async function analyzeFrames(src, p, job, log) {
  const pat = stackPattern(src, p), [a, b] = frameRange(src, p), key = analysisKey(src, p);
  if (src.analysis && src.analysis.key === key) { await job.step(1); return src.analysis; }
  const recs = [];
  for (let i = a; i < b; i++) {
    const img = await readFrame(src, i, pat), L = img.nc === 1 ? img.ch[0] : luminanceOf(img), w = img.w, h = img.h;
    let d, box;
    if (p.mode === 'surface') { d = { ok: true, cx: w / 2, cy: h / 2, diam: Math.min(w, h), partial: false }; box = [w * 0.15, h * 0.15, w * 0.85, h * 0.85]; }
    else { d = detectPlanet(L, w, h); const r = Math.max(16, d.diam * 0.6); box = [d.cx - r, d.cy - r, d.cx + r, d.cy + r]; }
    let mean = 0; { let n = 0; const st = Math.max(1, (w * h) >> 14); for (let k = 0; k < w * h; k += st) { mean += L[k]; n++; } mean /= n; }
    const q = d.ok ? sharpnessOf(L, w, h, box[0], box[1], box[2], box[3], 0.5 * p.noiseRob) : 0;
    // Helligkeit: bei Planeten die Signalhöhe der Scheibe (robust gegen verrauschten Hintergrund), sonst der Mittelwert
    recs.push({ i, cx: d.cx, cy: d.cy, diam: d.diam, ok: d.ok, partial: d.partial, mean: p.mode === 'surface' ? mean : Math.max(0, d.mx - d.bg), q });
    await job.step((i - a + 1) / (b - a), t('Analyse {0}/{1}', i - a + 1, b - a));
  }
  // Wolken/Aussetzer: zu dunkle Frames verwerfen; angeschnittene Planeten (PIPP) ebenfalls
  const means = recs.filter(r => r.ok).map(r => r.mean).sort((x, y) => x - y), medMean = means.length ? means[means.length >> 1] : 0;
  for (const r of recs) r.valid = r.ok && r.q > 0 && r.mean > (p.mode === 'surface' ? 0.35 : 0.45) * medMean && !(p.mode !== 'surface' && r.partial && p.rejectPartial !== false);
  const valid = recs.filter(r => r.valid), diams = valid.map(r => r.diam).sort((x, y) => x - y);
  const res = { key, recs, diam: diams.length ? diams[diams.length >> 1] : 0, w: src.w, h: src.h, pat };
  res.order = valid.slice().sort((x, y) => y.q - x.q).map(r => r.i);
  src.analysis = res;
  if (log) log(`Analyse: ${recs.length} Frames, ${valid.length} brauchbar${p.mode !== 'surface' ? `, Planetendurchmesser ≈ ${res.diam.toFixed(0)} px` : ''}`);
  return res;
}
function stackCropSize(an, p, src) {
  if (p.mode === 'surface') return [src.w, src.h];
  let s = p.crop > 0 ? p.crop : Math.ceil((an.diam * 1.45 + 24) / 16) * 16;
  return [Math.min(src.w, Math.max(32, s)), Math.min(src.h, Math.max(32, s))];
}
// Ausschnitt um den Planeten (ganzzahlig; der Rest wird von der Ausrichtung erledigt)
function centerCrop(img, rec, W, H, p) {
  if (p.mode === 'surface') return img;
  return img.crop(Math.round(rec.cx - W / 2), Math.round(rec.cy - H / 2), W, H);
}
const lumOf = img => img.nc === 1 ? img.ch[0] : luminanceOf(img);

// ---------- Ausrichtungspunkte ----------
const MAX_APS = 400;
function placeAPs(refL, W, H, size, minBright, R) {
  let mx = 0; for (let i = 0; i < refL.length; i++) if (refL[i] > mx) mx = refL[i];
  const half = size >> 1, m = half + R + 2;
  // bei sehr großen Feldern (Mond, Sonne) den Abstand vergrößern, damit es höchstens MAX_APS Punkte werden
  for (let sp = Math.max(8, Math.round(size * 0.75)); ; sp = Math.round(sp * 1.25)) {
    const aps = [];
    for (let y = m; y <= H - m; y += sp) for (let x = m; x <= W - m; x += sp) {
      let s = 0, n = 0;
      for (let yy = y - half; yy < y + half; yy += 2) for (let xx = x - half; xx < x + half; xx += 2) { s += refL[yy * W + xx]; n++; }
      if (s / n >= minBright * mx) aps.push({ x, y });
    }
    if (aps.length <= MAX_APS) return aps;
  }
}
// Blocksuche per normierter Kreuzkorrelation (unabhängig von Helligkeit und Kontrast), grob mit Schrittweite 2,
// dann vollaufgelöst um das Maximum mit Subpixel-Parabel; cur ist bereits global ausgerichtet
function znccAt(ref, cur, W, ap, half, dx, dy, st) {
  let sr = 0, sc = 0, srr = 0, scc = 0, src = 0, n = 0;
  for (let y = ap.y - half; y < ap.y + half; y += st) { const ro = y * W, co = (y + dy) * W + dx; for (let x = ap.x - half; x < ap.x + half; x += st) { const a = ref[ro + x], b = cur[co + x]; sr += a; sc += b; srr += a * a; scc += b * b; src += a * b; n++; } }
  const cov = src - sr * sc / n, vr = srr - sr * sr / n, vc = scc - sc * sc / n;
  return vr > 1e-12 && vc > 1e-12 ? cov / Math.sqrt(vr * vc) : -1;
}
function matchAP(ref, cur, W, ap, half, R) {
  let best = -2, bx = 0, by = 0;
  const cs = half >= 24 ? 4 : half >= 14 ? 3 : 2;   // grobe Suche auf ausgedünntem Raster, danach vollaufgelöst
  for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const z = znccAt(ref, cur, W, ap, half, dx, dy, cs); if (z > best) { best = z; bx = dx; by = dy; } }
  const edge = Math.abs(bx) === R || Math.abs(by) === R;
  const c = znccAt(ref, cur, W, ap, half, bx, by, 1);
  const par = (m, c0, p) => { const d = m - 2 * c0 + p; return d < -1e-12 ? 0.5 * (m - p) / d : 0; };
  let fx = bx, fy = by;
  if (!edge) {
    fx += clamp(par(znccAt(ref, cur, W, ap, half, bx - 1, by, 1), c, znccAt(ref, cur, W, ap, half, bx + 1, by, 1)), -0.5, 0.5);
    fy += clamp(par(znccAt(ref, cur, W, ap, half, bx, by - 1, 1), c, znccAt(ref, cur, W, ap, half, bx, by + 1, 1)), -0.5, 0.5);
  }
  return { dx: fx, dy: fy, edge: edge || c < 0.5, score: c };
}
function matchAPs(ref, cur, W, aps, half, R) { // alle Punkte eines Frames auf einmal (Rust-Kern, sonst einzeln)
  const K = rsKernel(ref.length);
  return (K && K.matchAPs(ref, cur, W, aps, half, R)) || aps.map(ap => matchAP(ref, cur, W, ap, half, R));
}
function patchSharp(L, W, ap, half, ox, oy) {
  let e = 0, m = 0, n = 0;
  for (let y = ap.y - half + 1; y < ap.y + half - 1; y++) for (let x = ap.x - half + 1; x < ap.x + half - 1; x++) {
    const i = (y + oy) * W + x + ox, lap = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - W] - L[i + W]; e += lap * lap; m += L[i]; n++;
  }
  m /= n; return e / n / (m * m + 1e-6);
}
// Bilineares Abtasten eines Kanals (außerhalb: Randwert)
function sampleBilin(c, w, h, x, y) {
  x = Math.max(0, Math.min(w - 1.001, x)); y = Math.max(0, Math.min(h - 1.001, y));
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * w + x0;
  return (c[i] * (1 - fx) + c[i + 1] * fx) * (1 - fy) + (c[i + w] * (1 - fx) + c[i + w + 1] * fx) * fy;
}

// ---------- Komplettes Stacking ----------
async function planetaryStack(src, p, job = NOJOB, log = () => {}) {
  const pat = stackPattern(src, p), cached = src.analysis && src.analysis.key === analysisKey(src, p);
  // Fortschrittsanteile: Analyse (falls nötig), Referenz, Ausrichten, Stapeln
  const P0 = cached ? 0 : 0.32, sub = (a, b) => job.sub(P0 + (1 - P0) * a, P0 + (1 - P0) * b);
  const an = await analyzeFrames(src, p, job.sub(0, P0 || 1e-6), log);
  const order = an.order; if (!order.length) throw new Error('Keine brauchbaren Frames gefunden (Planet nicht erkannt oder alle Frames verworfen)');
  const recOf = new Map(an.recs.map(r => [r.i, r]));
  const keep = Math.max(1, Math.min(order.length, p.keepN > 0 ? p.keepN | 0 : Math.round(order.length * p.keep / 100)));
  const useAP = p.useAP && order.length > 1, cand = order.slice(0, useAP && p.localSel ? Math.min(order.length, Math.max(keep, Math.round(keep * 2))) : keep);
  const [W, H] = stackCropSize(an, p, src), S = +p.scale || 1, OW = Math.round(W * S), OH = Math.round(H * S);
  if (OW * OH * 8 > 3e8) throw new Error('Ergebnis wäre zu groß – kleinere Skalierung oder kleineren Ausschnitt wählen');
  const sig = Math.max(0.6, 0.5 * p.noiseRob);
  // Referenz aus den besten Frames
  const nRef = Math.max(1, Math.min(cand.length, Math.round(Math.max(3, Math.min(30, keep * 0.2)))));
  const j1 = sub(0, 0.12);
  let refImg = null, refL0 = null, nc = 1;
  for (let k = 0; k < nRef; k++) {
    const fr = centerCrop(await readFrame(src, order[k], pat), recOf.get(order[k]), W, H, p); nc = fr.nc;
    const L = gaussBlur(lumOf(fr), W, H, sig);
    if (!refImg) { refImg = fr.clone(); refL0 = L; }
    else {
      const T = await refineShift(refL0, L, W, H, (await phaseCorrShift(refL0, L, W, H)).T, 6, { blurred: true, maxSide: 640 });
      const wf = await warpAffine(fr, T, W, H, 'bilinear', NaN);
      for (let c = 0; c < nc; c++) { const d = refImg.ch[c], s = wf.ch[c]; for (let i = 0; i < d.length; i++) d[i] += s[i] === s[i] ? s[i] : d[i] / k; }
    }
    await j1.step((k + 1) / nRef, t('Referenz'));
  }
  for (const c of refImg.ch) for (let i = 0; i < c.length; i++) c[i] /= nRef;
  const refL = gaussBlur(lumOf(refImg), W, H, sig);
  let refMean = 0, nMean = 0; { let mx = 0; for (const v of refL) if (v > mx) mx = v; for (const v of refL) if (v > 0.15 * mx) { refMean += v; nMean++; } refMean /= Math.max(1, nMean); }
  // Ausrichtungspunkte auf der Referenz
  const R = Math.max(2, Math.round(p.apSize / 10)), half = Math.max(6, p.apSize >> 1);
  const aps = useAP ? placeAPs(refL, W, H, p.apSize, p.apMinBright, R) : [];
  if (useAP) log(`${aps.length} Ausrichtungspunkte (Größe ${p.apSize} px)`);
  // Durchgang 1: globale + lokale Verschiebungen und lokale Qualität je Frame
  const NA = aps.length, NC = cand.length, gsh = new Float64Array(2 * NC), scl = new Float32Array(NC).fill(1);
  const loc = new Float32Array(NC * NA * 2), lq = new Float32Array(NC * NA);
  const j2 = sub(0.12, 0.59);
  for (let k = 0; k < NC; k++) {
    const fr = centerCrop(await readFrame(src, cand[k], pat), recOf.get(cand[k]), W, H, p), L0 = lumOf(fr), L = gaussBlur(L0, W, H, sig);
    const T = await refineShift(refL, L, W, H, (await phaseCorrShift(refL, L, W, H)).T, 6, { blurred: true, maxSide: 640 }); gsh[2 * k] = T[2]; gsh[2 * k + 1] = T[5];
    if (p.normalize || NA) {
      const Lw = (await warpAffine(new Img(W, H, 1, [L]), T, W, H, 'bilinear', 0)).ch[0];
      if (p.normalize) { let s = 0, n = 0; let mx = 0; for (const v of refL) if (v > mx) mx = v; for (let i = 0; i < Lw.length; i++) if (refL[i] > 0.15 * mx) { s += Lw[i]; n++; } scl[k] = n && s > 0 ? clamp(refMean / (s / n), 0.5, 2) : 1; }
      const ms = NA ? matchAPs(refL, Lw, W, aps, half, R) : [];
      for (let j = 0; j < NA; j++) {
        const m = ms[j], o = 2 * (k * NA + j);
        if (m.edge) { loc[o] = 0; loc[o + 1] = 0; lq[k * NA + j] = -1; continue; }
        loc[o] = m.dx; loc[o + 1] = m.dy; lq[k * NA + j] = patchSharp(Lw, W, aps[j], half, Math.round(m.dx), Math.round(m.dy));
      }
    }
    await j2.step((k + 1) / NC, t('Ausrichten {0}/{1}', k + 1, NC));
  }
  // Auswahl: global die besten „keep“ Frames; je AP die lokal besten „keep“ aus den Kandidaten
  const qg = cand.map(i => recOf.get(i).q), qmax = Math.max(...qg);
  const selAP = [];
  for (let j = 0; j < NA; j++) {
    const idx = []; for (let k = 0; k < NC; k++) if (lq[k * NA + j] >= 0) idx.push(k);
    if (p.localSel) idx.sort((x, y) => lq[y * NA + j] - lq[x * NA + j]); else idx.sort((x, y) => qg[y] - qg[x]);
    const lmax = idx.length ? lq[idx[0] * NA + j] : 1;
    selAP.push(new Map(idx.slice(0, keep).map(k => [k, p.weight ? Math.max(0.05, (p.localSel ? lq[k * NA + j] / lmax : qg[k] / qmax)) : 1])));
  }
  // Durchgang 2: Stapeln (Hintergrund global, Planet je AP mit weichen Fenstern)
  const sum = Array.from({ length: nc }, () => new Float32Array(OW * OH)), wsum = new Float32Array(OW * OH);
  const bsum = Array.from({ length: nc }, () => new Float32Array(OW * OH)), bw = new Float32Array(OW * OH);
  const winH = Math.max(4, Math.round(p.apSize * 0.75)), win = new Float32Array(2 * winH + 1);
  for (let d = -winH; d <= winH; d++) { const c = Math.cos(0.5 * Math.PI * d / (winH + 1)); win[d + winH] = c * c; }
  const j3 = sub(0.59, 1); let used = 0;
  for (let k = 0; k < NC; k++) {
    const inGlobal = k < keep, apsHere = []; for (let j = 0; j < NA; j++) if (selAP[j].has(k)) apsHere.push(j);
    if (!inGlobal && !apsHere.length) { await j3.step((k + 1) / NC); continue; }
    used++;
    const fr = centerCrop(await readFrame(src, cand[k], pat), recOf.get(cand[k]), W, H, p), gx = gsh[2 * k], gy = gsh[2 * k + 1], s = scl[k];
    if (inGlobal) {
      const wgt = p.weight ? Math.max(0.05, qg[k] / qmax) : 1;
      const ws = wgt * s;
      for (let Y = 0; Y < OH; Y++) {
        let yr = (Y + 0.5) / S - 0.5 + gy; yr = yr < 0 ? 0 : yr > H - 1.001 ? H - 1.001 : yr; const y0 = yr | 0, fy = yr - y0;
        for (let X = 0; X < OW; X++) {
          let xr = (X + 0.5) / S - 0.5 + gx; xr = xr < 0 ? 0 : xr > W - 1.001 ? W - 1.001 : xr; const x0 = xr | 0, fx = xr - x0, i = y0 * W + x0, o = Y * OW + X;
          const a00 = (1 - fx) * (1 - fy), a10 = fx * (1 - fy), a01 = (1 - fx) * fy, a11 = fx * fy;
          for (let c = 0; c < nc; c++) { const ch = fr.ch[c]; bsum[c][o] += ws * (ch[i] * a00 + ch[i + 1] * a10 + ch[i + W] * a01 + ch[i + W + 1] * a11); }
          bw[o] += wgt;
        }
      }
    }
    for (const j of apsHere) {
      const ap = aps[j], o2 = 2 * (k * NA + j), dx = gx + loc[o2], dy = gy + loc[o2 + 1], wq = selAP[j].get(k);
      const X0 = Math.max(0, Math.floor((ap.x - winH) * S)), X1 = Math.min(OW - 1, Math.ceil((ap.x + winH) * S)), Y0 = Math.max(0, Math.floor((ap.y - winH) * S)), Y1 = Math.min(OH - 1, Math.ceil((ap.y + winH) * S));
      for (let Y = Y0; Y <= Y1; Y++) {
        const yr = (Y + 0.5) / S - 0.5, wy = win[Math.round(yr - ap.y) + winH]; if (!(wy > 0)) continue;
        for (let X = X0; X <= X1; X++) {
          const xr = (X + 0.5) / S - 0.5, wx = win[Math.round(xr - ap.x) + winH]; if (!(wx > 0)) continue;
          const wt = wx * wy * wq, o = Y * OW + X;
          let sx = xr + dx, sy = yr + dy; sx = sx < 0 ? 0 : sx > W - 1.001 ? W - 1.001 : sx; sy = sy < 0 ? 0 : sy > H - 1.001 ? H - 1.001 : sy;
          const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, i = y0 * W + x0, ws = wt * s;
          const a00 = (1 - fx) * (1 - fy), a10 = fx * (1 - fy), a01 = (1 - fx) * fy, a11 = fx * fy;
          for (let c = 0; c < nc; c++) { const ch = fr.ch[c]; sum[c][o] += ws * (ch[i] * a00 + ch[i + 1] * a10 + ch[i + W] * a01 + ch[i + W + 1] * a11); }
          wsum[o] += wt;
        }
      }
    }
    await j3.step((k + 1) / NC, t('Stapeln {0}/{1}', k + 1, NC));
  }
  const out = new Img(OW, OH, nc);
  for (let o = 0; o < OW * OH; o++) {
    const wA = wsum[o], wB = bw[o], bl = wA / (wA + 0.02 + 1e-9);   // weicher Übergang AP-Stack → globaler Stack
    for (let c = 0; c < nc; c++) {
      const vB = wB > 0 ? bsum[c][o] / wB : 0, vA = wA > 0 ? sum[c][o] / wA : vB;
      out.ch[c][o] = Math.max(0, wA > 0 ? bl * vA + (1 - bl) * vB : vB);
    }
  }
  // Wertebereich: Überläufe zurücknehmen, sehr dunkle Stacks (z. B. 12 Bit in 16-Bit-Containern) anheben
  let mx = 0; { const smp = []; const st = Math.max(1, (OW * OH) >> 15); for (const c of out.ch) for (let i = 0; i < c.length; i += st) smp.push(c[i]); smp.sort((a, b) => a - b); mx = smp[Math.min(smp.length - 1, Math.floor(smp.length * 0.9999))]; }
  const gain = mx > 1 ? 1 / mx : mx > 1e-6 && mx < 0.35 ? 0.9 / mx : 1;
  if (gain !== 1) for (const c of out.ch) for (let i = 0; i < c.length; i++) c[i] = Math.min(1, c[i] * gain);
  const shifts = []; for (let k = 0; k < NC; k++) for (let j = 0; j < NA; j++) if (lq[k * NA + j] >= 0) shifts.push(Math.hypot(loc[2 * (k * NA + j)], loc[2 * (k * NA + j) + 1]));
  shifts.sort((x, y) => x - y);
  const info = { frames: an.recs.length, valid: order.length, keep, cand: NC, used, aps: NA, W, H, S, medLocal: shifts.length ? shifts[shifts.length >> 1] : 0, ref: refImg };
  return { img: out, info };
}

// ---------- PIPP-artiger Export: zentrierte, nach Qualität sortierte Frames als SER ----------
async function planetaryExportSER(src, p, job = NOJOB, log = () => {}) {
  const pat = stackPattern(src, p), P0 = src.analysis && src.analysis.key === analysisKey(src, p) ? 1e-6 : 0.4, an = await analyzeFrames(src, p, job.sub(0, P0), log);
  const recOf = new Map(an.recs.map(r => [r.i, r]));
  let list = an.order.slice(0, Math.max(1, p.keepN > 0 ? p.keepN | 0 : Math.round(an.order.length * p.keep / 100)));
  if (!p.sortQuality) list = list.slice().sort((a, b) => a - b);
  const [W, H] = stackCropSize(an, p, src), depth = src.depth > 8 ? 16 : 8;
  const nc = p.debayerOut && pat ? 3 : src.nc;
  const parts = [serHeader(W, H, nc, depth, list.length, src.meta, null)];
  const j = job.sub(P0, 1);
  for (let k = 0; k < list.length; k++) {
    const rec = recOf.get(list[k]);
    let fr = await src.read(list[k]);
    if (pat && p.debayerOut) fr = debayer(fr, pat, 'bilinear');
    // bei Rohdaten (Bayer) gerade Versätze, damit das Muster erhalten bleibt
    const ox = Math.round(rec.cx - W / 2), oy = Math.round(rec.cy - H / 2);
    const cr = p.mode === 'surface' ? fr : fr.crop(pat && !p.debayerOut ? ox & ~1 : ox, pat && !p.debayerOut ? oy & ~1 : oy, W, H);
    parts.push(serFrameBytes(cr, depth));
    await j.step((k + 1) / list.length, t('Export {0}/{1}', k + 1, list.length));
  }
  if (src.times) { const tb = new Uint8Array(8 * list.length), dv = new DataView(tb.buffer); list.forEach((i, k) => { const ticks = (src.times[i] + 62135596800000) * 1e4; dv.setUint32(8 * k, ticks % 4294967296, true); dv.setUint32(8 * k + 4, Math.floor(ticks / 4294967296), true); }); parts.push(tb); }
  // Bayer-Muster im Kopf nur, wenn gerade Versätze genutzt wurden
  if (pat && !p.debayerOut) { const cid = +Object.keys(SER_BAYER).find(k => SER_BAYER[k] === pat); new DataView(parts[0].buffer).setInt32(18, cid, true); }
  return { parts, frames: list.length, W, H, nc, depth };
}

// ---------- Prozesse ----------
const PLANET_COMMON = [
  pHid('video', ''), pViews('frames', 'Oder: geöffnete Einzelbilder als Frames'),
  pSel('mode', 'Objekt', 'planet', [['planet', 'Planet (Scheibe zentrieren)'], ['surface', 'Oberfläche (Mond, Sonne)']]),
  pSel('debayer', 'Debayer', 'auto', [['auto', 'Automatisch (Kopfdaten)'], ['none', 'Kein (Mono)'], ['RGGB', 'RGGB'], ['GRBG', 'GRBG'], ['GBRG', 'GBRG'], ['BGGR', 'BGGR']]),
  pInt('start', 'Erstes Frame', 0, 0, 1e7), pInt('end', 'Letztes Frame (0 = bis zum Ende)', 0, 0, 1e7),
  pInt('noiseRob', 'Rauschrobustheit (Glättung)', 3, 1, 8, { g: 'Qualität' }),
  pBool('rejectPartial', 'Angeschnittene Planeten verwerfen', true, { g: 'Qualität', when: q => q.mode === 'planet' }),
  pInt('crop', 'Ausschnitt (px, 0 = automatisch)', 0, 0, 4096, { when: q => q.mode === 'planet' }),
  pNum('keep', 'Beste Frames verwenden (%)', 25, 1, 100, 1), pInt('keepN', 'oder Anzahl (0 = Prozent verwenden)', 0, 0, 100000)
];
function planetSource(p, ctx) {
  if (p.video && VIDEO_SOURCES.has(p.video)) return VIDEO_SOURCES.get(p.video);
  if (p.frames && p.frames.length) {
    const imgs = p.frames.map(id => ctx.getImg(id)), i0 = imgs[0];
    for (const im of imgs) if (!im.sameSize(i0) || im.nc !== i0.nc) throw new Error('Alle Bilder müssen dieselbe Größe haben');
    const key = p.frames.join('|');
    if (!planetSource.cache || planetSource.cache.key !== key) { planetSource.cache = imageListSource('Einzelbilder', imgs.length, i0.w, i0.h, i0.nc, i => imgs[i]); planetSource.cache.key = key; }
    planetSource.cache.read = async i => imgs[Math.max(0, Math.min(imgs.length - 1, i | 0))];
    return planetSource.cache;
  }
  throw new Error('Bitte zuerst ein Video öffnen (SER, AVI, MP4 …) oder Einzelbilder wählen');
}
defProc({
  id: 'PlanetaryStacking', cat: 'planetary', short: 'PStack', kind: 'global', widget: 'video', main: true,
  desc: 'Stackt Planeten-, Mond- und Sonnenvideos wie AutoStakkert: Planet finden und zentrieren (PIPP), jeden Frame nach Schärfe bewerten, eine Referenz aus den besten Frames bilden, mit Ausrichtungspunkten (APs) die lokale Luftunruhe ausgleichen – je AP werden die lokal schärfsten Frames gestapelt – und optional hochskalieren (wie „Drizzle“ 1,5×/2×/3×).',
  params: [...PLANET_COMMON,
    pBool('useAP', 'Ausrichtungspunkte (lokale Verzerrungen ausgleichen)', true, { g: 'Ausrichtungspunkte' }),
    pInt('apSize', 'AP-Größe (px)', 40, 16, 200, { g: 'Ausrichtungspunkte', when: q => q.useAP }),
    pNum('apMinBright', 'AP-Mindesthelligkeit (relativ)', 0.12, 0.01, 0.9, 0.01, { g: 'Ausrichtungspunkte', when: q => q.useAP }),
    pBool('localSel', 'Lokale Frame-Auswahl je AP', true, { g: 'Ausrichtungspunkte', when: q => q.useAP }),
    pSel('scale', 'Ausgabe-Skalierung', '1', [['1', '1×'], ['1.5', '1,5×'], ['2', '2×'], ['3', '3×']]),
    pBool('normalize', 'Helligkeit der Frames angleichen', true), pBool('weight', 'Nach Qualität gewichten', false),
    pBool('outRef', 'Referenzbild zusätzlich ausgeben', false), pText('name', 'Name des Ergebnisses', '')],
  async run(_, p, ctx) {
    const src = planetSource(p, ctx), t0 = now();
    const r = await planetaryStack(src, p, ctx.job, ctx.log), base = (p.name || src.name.replace(/\.[^.]+$/, '').replace(/[^\w-]+/g, '_') + '_stack').slice(0, 60);
    const i = r.info;
    ctx.log(`PlanetaryStacking: ${i.keep} von ${i.valid} brauchbaren Frames (${i.frames} analysiert), ${i.aps} APs, Ausschnitt ${i.W}×${i.H}${i.S !== 1 ? ` → ×${i.S}` : ''}, mittlere lokale Korrektur ${i.medLocal.toFixed(2)} px, ${((now() - t0) / 1000).toFixed(1)} s`);
    const fits = [['NCOMBINE', i.keep, 'Gestapelte Frames'], ['STACKER', 'Sidera PlanetaryStacking', ''], ['SOURCE', src.name.slice(0, 60), '']].map(([k, v, c]) => ({ k, v, c }));
    const outs = [{ id: base, img: r.img, fits, noSTF: true }];
    if (p.outRef) outs.push({ id: base + '_ref', img: r.info.ref, fits, noSTF: true });
    return { outputs: outs, report: planetReport(src, r.info) };
  }
});
function planetReport(src, i) {
  return { title: 'Planeten-Stack', columns: ['Größe', 'Wert'], rows: [['Frames analysiert', String(i.frames)], ['Brauchbar', String(i.valid)], ['Gestapelt (je AP)', String(i.keep)], ['Ausrichtungspunkte', String(i.aps)], ['Ausschnitt', `${i.W}×${i.H}`], ['Skalierung', `${i.S}×`], ['Mittlere lokale Korrektur', i.medLocal.toFixed(2) + ' px']] };
}
defProc({
  id: 'PlanetaryExport', cat: 'planetary', short: 'PIPP', kind: 'global', widget: 'video', main: true,
  desc: 'Vorverarbeitung wie PIPP: findet den Planeten in jedem Frame, schneidet ihn zentriert aus, verwirft angeschnittene und dunkle Frames, sortiert nach Qualität und speichert die besten als neue, kleine SER-Datei (oder öffnet sie als Einzelbilder).',
  params: [...PLANET_COMMON, pBool('sortQuality', 'Nach Qualität sortieren', true), pBool('debayerOut', 'Farbbilder ausgeben (debayert)', false, { when: q => q.debayer !== 'none' }),
    pSel('target', 'Ausgabe', 'ser', [['ser', 'SER-Datei speichern'], ['views', 'Als Einzelbilder öffnen (max. 50)']])],
  async run(_, p, ctx) {
    const src = planetSource(p, ctx);
    if (p.target === 'views') {
      const an = await analyzeFrames(src, p, ctx.job.sub(0, 0.6), ctx.log), recOf = new Map(an.recs.map(r => [r.i, r])), pat = stackPattern(src, p);
      const list = an.order.slice(0, Math.min(50, Math.max(1, p.keepN > 0 ? p.keepN | 0 : Math.round(an.order.length * p.keep / 100))));
      const [W, H] = stackCropSize(an, p, src), outs = [];
      for (let k = 0; k < list.length; k++) { const fr = centerCrop(await readFrame(src, list[k], pat), recOf.get(list[k]), W, H, p); outs.push({ id: `${src.name.replace(/\.[^.]+$/, '')}_${String(k + 1).padStart(3, '0')}`, img: fr, noSTF: true }); await ctx.job.sub(0.6, 1).step((k + 1) / list.length); }
      return { outputs: outs };
    }
    const r = await planetaryExportSER(src, p, ctx.job, ctx.log), name = src.name.replace(/\.[^.]+$/, '') + '_pipp.ser';
    const blob = new Blob(r.parts, { type: 'application/octet-stream' });
    ctx.log(`PlanetaryExport: ${r.frames} Frames ${r.W}×${r.H}, ${r.depth} Bit → ${name} (${(blob.size / 1048576).toFixed(1)} MB)`);
    if (typeof saveBlob === 'function') await saveBlob(name, blob);
    return { report: { title: 'PIPP-Export', columns: ['Größe', 'Wert'], rows: [['Datei', name], ['Frames', String(r.frames)], ['Bildgröße', `${r.W}×${r.H}`], ['Bittiefe', r.depth + ' Bit'], ['Größe', (blob.size / 1048576).toFixed(1) + ' MB']] } };
  }
});

// ---------- Wavelets im Stil von RegiStax ----------
const RSX_DEF = [[3, 0.15], [2, 0.08], [1.3, 0], [1, 0], [1, 0], [1, 0]];
defProc({
  id: 'PlanetaryWavelets', cat: 'planetary', short: 'Wavelet', kind: 'view', realtime: true,
  desc: 'Wavelet-Schärfung wie in RegiStax: sechs Ebenen (fein bis grob), je Ebene eine Verstärkung (1 = unverändert) und eine Entrauschung. Dyadische Ebenen (1, 2, 4 … 32 px) oder lineare (1 … 6 px). Ideal für gestackte Planetenbilder – mit Echtzeitvorschau.',
  params: [pSel('scheme', 'Ebenen', 'dyadic', [['dyadic', 'Dyadisch (1, 2, 4, 8, 16, 32 px)'], ['linear', 'Linear (1, 2, 3, 4, 5, 6 px)']]),
    ...RSX_DEF.flatMap(([g, d], j) => [pNum('g' + (j + 1), `Ebene ${j + 1} – Verstärkung`, g, 0, 20, 0.05, { g: `Ebene ${j + 1}` }), pNum('d' + (j + 1), `Ebene ${j + 1} – Entrauschen`, d, 0, 1, 0.01, { g: `Ebene ${j + 1}` })]),
    pBool('lumOnly', 'Nur Helligkeit (farberhaltend)', true), pBool('clipNeg', 'Auf [0,1] begrenzen', true)],
  async run(img, p, ctx) {
    let k = 1; try { const full = ctx.getImg(ctx.viewId); if (!ctx.region && full && img.w < full.w) k = full.w / img.w; } catch (e) { /* ohne Bild */ }
    const scales = (p.scheme === 'linear' ? [1, 2, 3, 4, 5, 6] : [1, 2, 4, 8, 16, 32]).map(s => s / k);
    const work = (src, job) => {
      const w = img.w, h = img.h; let prev = src, out = null; const layers = [];
      for (let j = 0; j < 6; j++) { const sm = scales[j] * 0.85 > 0.25 ? gaussBlur(src, w, h, scales[j] * 0.85) : src.slice(); const L = new Float32Array(src.length); for (let i = 0; i < L.length; i++) L[i] = prev[i] - sm[i]; layers.push(L); prev = sm; }
      out = prev.slice();
      for (let j = 0; j < 6; j++) {
        const g = p['g' + (j + 1)], d = p['d' + (j + 1)], L = layers[j];
        let thr = 0; if (d > 0) { const st = Math.max(1, L.length >> 15), a = []; for (let i = 0; i < L.length; i += st) a.push(Math.abs(L[i])); a.sort((x, y) => x - y); thr = d * 3 * a[a.length >> 1] / 0.6745; }
        for (let i = 0; i < L.length; i++) { let v = L[i]; if (thr) { const av = Math.abs(v); v = av <= thr ? 0 : Math.sign(v) * (av - thr); } out[i] += g * v; }
      }
      return out;
    };
    if (p.lumOnly && img.nc >= 3) {
      const L = luminanceOf(img), L2 = work(L, ctx.job), res = img.blank();
      for (let i = 0; i < L.length; i++) { const r = L[i] > 1e-6 ? L2[i] / L[i] : 1; for (let c = 0; c < 3; c++) { let v = img.ch[c][i] * r; if (L[i] <= 1e-6) v = img.ch[c][i] + (L2[i] - L[i]); res.ch[c][i] = p.clipNeg ? clamp01(v) : v; } }
      for (let c = 3; c < img.nc; c++) res.ch[c].set(img.ch[c]);
      return res;
    }
    const res = img.blank();
    for (let c = 0; c < img.nc; c++) { const o = work(img.ch[c], ctx.job); for (let i = 0; i < o.length; i++) res.ch[c][i] = p.clipNeg ? clamp01(o[i]) : o[i]; await ctx.job.step((c + 1) / img.nc); }
    return res;
  }
});

// ---------- RGB-Ausrichtung (atmosphärische Dispersion) ----------
defProc({
  id: 'RGBAlign', cat: 'planetary', short: 'RGBAlg', kind: 'view',
  desc: 'Richtet Rot und Blau subpixelgenau auf Grün aus – gleicht die atmosphärische Dispersion bei tief stehenden Planeten aus (farbige Säume oben/unten). Automatisch per Korrelation oder mit festen Verschiebungen.',
  params: [pSel('mode', 'Modus', 'auto', [['auto', 'Automatisch (Korrelation)'], ['manual', 'Manuell']]),
    pNum('rx', 'Rot: Verschiebung x (px)', 0, -30, 30, 0.05, { when: q => q.mode === 'manual' }), pNum('ry', 'Rot: Verschiebung y (px)', 0, -30, 30, 0.05, { when: q => q.mode === 'manual' }),
    pNum('bx', 'Blau: Verschiebung x (px)', 0, -30, 30, 0.05, { when: q => q.mode === 'manual' }), pNum('by', 'Blau: Verschiebung y (px)', 0, -30, 30, 0.05, { when: q => q.mode === 'manual' })],
  async run(img, p, ctx) {
    if (img.nc < 3) throw new Error('Dieser Prozess benötigt ein RGB-Farbbild');
    const w = img.w, h = img.h, out = img.clone(); let sh;
    if (p.mode === 'auto') {
      const G = gaussBlur(img.ch[1], w, h, 0.8), f = async c => { const C2 = gaussBlur(img.ch[c], w, h, 0.8); return refineShift(G, C2, w, h, (await phaseCorrShift(G, C2, w, h)).T); };
      const TR = await f(0), TB = await f(2); sh = [TR[2], TR[5], TB[2], TB[5]];
    } else sh = [-p.rx, -p.ry, -p.bx, -p.by];
    for (const [c, dx, dy] of [[0, sh[0], sh[1]], [2, sh[2], sh[3]]]) out.ch[c] = (await warpAffine(new Img(w, h, 1, [img.ch[c]]), [1, 0, dx, 0, 1, dy], w, h, 'bicubic', 0)).ch[0];
    for (const c of out.ch) for (let i = 0; i < c.length; i++) c[i] = clamp01(c[i]);
    ctx.log(`RGBAlign: Rot (${(-sh[0]).toFixed(2)}, ${(-sh[1]).toFixed(2)}) px, Blau (${(-sh[2]).toFixed(2)}, ${(-sh[3]).toFixed(2)}) px verschoben`);
    return out;
  }
});
