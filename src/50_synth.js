// =====================================================================
//  Synthetische Testdaten: Deep-Sky-Feld (linear) und komplette
//  Aufnahme-Session (Lights/Darks/Flats/Bias, optional OSC/CFA)
// =====================================================================

function hash2(ix, iy, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash2(ix, iy, seed), b = hash2(ix + 1, iy, seed), c = hash2(ix, iy + 1, seed), d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x, y, oct, seed) {
  let s = 0, amp = 0.5, f = 1, norm = 0;
  for (let o = 0; o < oct; o++) { s += amp * vnoise(x * f, y * f, seed + o * 131); norm += amp; amp *= 0.5; f *= 2.03; }
  return s / norm;
}
const smoothstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
function starColor(T) { // Planck bei 610/530/450 nm, auf Sonnenfarbe weiß abgeglichen
  const B = (lam, t) => 1 / (Math.pow(lam, 5) * (Math.exp(14388 / (lam * t)) - 1));
  const sun = [B(0.61, 5800), B(0.53, 5800), B(0.45, 5800)], c = [B(0.61, T) / sun[0], B(0.53, T) / sun[1], B(0.45, T) / sun[2]];
  const m = (c[0] + c[1] + c[2]) / 3; return c.map(v => v / m);
}
function renderStar(img, x, y, peak, fwhm, col, beta = 3.2, gain = [1, 1, 1]) {
  const alpha = fwhm / (2 * Math.sqrt(Math.pow(2, 1 / beta) - 1));
  const R = Math.ceil(Math.min(60, fwhm * (2.2 + 2.6 * Math.sqrt(Math.max(0, peak) * 6))));
  const w = img.w, h = img.h, xi = Math.round(x), yi = Math.round(y), a2 = alpha * alpha;
  for (let dy = -R; dy <= R; dy++) {
    const yy = yi + dy; if (yy < 0 || yy >= h) continue;
    for (let dx = -R; dx <= R; dx++) {
      const xx = xi + dx; if (xx < 0 || xx >= w) continue;
      const ddx = xx - x, ddy = yy - y, r2 = ddx * ddx + ddy * ddy; if (r2 > R * R) continue;
      const v = peak * Math.pow(1 + r2 / a2, -beta), o = yy * w + xx;
      for (let c = 0; c < img.nc; c++) img.ch[c][o] += v * col[Math.min(c, 2)] * gain[Math.min(c, 2)];
    }
  }
}
function synthScene(o = {}) {
  const w = o.w || 1600, h = o.h || 1100, seed = o.seed || 42, rng = mulberry32(seed), gauss = makeGauss(mulberry32(seed + 99));
  const img = new Img(w, h, 3), [R, G, B] = img.ch, n = w * h;
  const sky = o.sky ?? 0.022, gradAmp = o.gradient ?? 1, nebAmp = o.nebula ?? 1;
  // Nebelfelder auf grobem Raster
  const q = 4, qw = Math.ceil(w / q) + 2, qh = Math.ceil(h / q) + 2;
  const fHa = new Float32Array(qw * qh), fO = new Float32Array(qw * qh), fD = new Float32Array(qw * qh);
  const c1x = 0.56 * w, c1y = 0.52 * h, c2x = 0.47 * w, c2y = 0.46 * h, s1 = 0.30 * w, s2 = 0.16 * w;
  for (let qy = 0; qy < qh; qy++) for (let qx = 0; qx < qw; qx++) {
    const x = qx * q, y = qy * q, nx = x / w * 3.0, ny = y / w * 3.0;
    const wx = nx + 0.7 * fbm(nx * 0.8 + 3.1, ny * 0.8 + 7.7, 4, seed), wy = ny + 0.7 * fbm(nx * 0.8 + 9.2, ny * 0.8 + 1.3, 4, seed + 1);
    const base = fbm(wx * 1.7, wy * 1.7, 6, seed + 2);
    const rid = 1 - Math.abs(2 * fbm(wx * 3.1, wy * 3.1, 5, seed + 5) - 1);
    const e1 = Math.exp(-((x - c1x) ** 2 + (y - c1y) ** 2) / (2 * s1 * s1)), e2 = Math.exp(-((x - c2x) ** 2 + (y - c2y) ** 2) / (2 * s2 * s2));
    const k = qy * qw + qx;
    fHa[k] = e1 * smoothstep(0.32, 0.82, base) * (0.45 + 0.9 * rid * rid * rid);
    fO[k] = e2 * smoothstep(0.38, 0.88, fbm(wx * 2.3 + 11, wy * 2.3 + 5, 5, seed + 9));
    fD[k] = e1 * smoothstep(0.56, 0.74, fbm(wx * 2.6 + 20, wy * 2.6 + 3, 5, seed + 13));
  }
  const at = (f, x, y) => {
    const fx = x / q, fy = y / q, i0 = Math.floor(fx), j0 = Math.floor(fy), tx = fx - i0, ty = fy - j0, k = j0 * qw + i0;
    return (f[k] * (1 - tx) + f[k + 1] * tx) * (1 - ty) + (f[k + qw] * (1 - tx) + f[k + qw + 1] * tx) * ty;
  };
  // kleine Galaxie
  const gx = 0.2 * w, gy = 0.26 * h, gr = 0.035 * w, gq = 0.45, gang = 0.6;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const ha = at(fHa, x, y) * 0.085 * nebAmp, oo = at(fO, x, y) * 0.05 * nebAmp, dust = 1 - 0.75 * at(fD, x, y);
    const grad = gradAmp * (0.011 * (x / w) + 0.006 * (y / h) + 0.004 * (((x - 0.3 * w) ** 2 + (y - 0.2 * h) ** 2) / (w * w)));
    const s = sky + grad;
    // Galaxie: exponentielle Scheibe mit Spiralarmen + heller Kern
    const dx = x - gx, dy = y - gy, u = (dx * Math.cos(gang) + dy * Math.sin(gang)), v = (-dx * Math.sin(gang) + dy * Math.cos(gang)) / gq;
    const r = Math.hypot(u, v), th = Math.atan2(v, u);
    let gal = 0;
    if (r < gr * 6) {
      const arms = 1 + 0.7 * Math.cos(2 * (th - Math.log(r / gr + 0.05) / 0.35));
      gal = 0.09 * Math.exp(-r / gr) * arms + 0.75 * Math.exp(-Math.pow(r / (0.18 * gr), 0.6) * 3.2);
    }
    R[i] = s * 1.16 + (0.95 * ha + 0.08 * oo) * dust + gal * 1.05;
    G[i] = s * 1.06 + 0.0015 + (0.13 * ha + 0.55 * oo) * dust + gal * 0.95;
    B[i] = s * 0.86 + (0.10 * ha + 0.64 * oo) * dust + gal * 0.8;
  }
  // Sterne
  const nStars = o.stars ?? Math.round(n / 620), fw = o.fwhm || 2.7;
  const starList = [];
  for (let k = 0; k < nStars; k++) {
    const x = rng() * w, y = rng() * h;
    const peak = 0.0035 * Math.pow(10, Math.pow(rng(), 2.4) * 2.75);
    const T = 3100 + 9500 * Math.pow(rng(), 1.7), col = starColor(T);
    const f = fw * (1 + 0.06 * gauss());
    renderStar(img, x, y, peak, f, col);
    if (peak > 0.5) { // breiter Halo heller Sterne
      const hw = f * 7;
      renderStar(img, x, y, peak * 0.006, hw, col, 1.6);
    }
    starList.push({ x, y, peak });
  }
  if (o.noise !== false) {
    const rn = o.readNoise ?? 0.0008, sk = o.shotNoise ?? 0.0007;
    for (let c = 0; c < 3; c++) { const d = img.ch[c]; for (let i = 0; i < n; i++) { const v = d[i]; d[i] = v + gauss() * Math.sqrt(rn * rn + sk * Math.max(0, v) * 0.01); } }
  }
  img.clamp01();
  const fits = [
    { k: 'OBJECT', v: 'Sidera Testfeld', c: 'Synthetisches Objekt' }, { k: 'IMAGETYP', v: 'Light', c: '' },
    { k: 'EXPTIME', v: 14400, c: 'Belichtung [s] (simuliert)' }, { k: 'XPIXSZ', v: 3.76, c: 'Pixelgroesse [um]' },
    { k: 'FOCALLEN', v: 530, c: 'Brennweite [mm]' }, { k: 'INSTRUME', v: 'Sidera Synth', c: 'Kamera (simuliert)' }
  ];
  return { img, fits, stars: starList };
}

async function synthSession(o = {}, job = NOJOB) {
  const w = o.w || 960, h = o.h || 640, nL = o.lights || 10, nD = o.darks || 6, nF = o.flats || 6, nB = o.bias || 8;
  const seed = o.seed || 7, cfa = o.cfa !== false, pat = 'RGGB', margin = 40;
  const rng = mulberry32(seed), gauss = makeGauss(mulberry32(seed + 5));
  const scene = synthScene({ w: w + 2 * margin, h: h + 2 * margin, seed: seed + 1, noise: false, fwhm: 2.2, sky: 0.035, gradient: 1.4 }).img;
  await job.step(0.1, 'Szene');
  // Vignettierung + Staubkörner (Flatfeld)
  const flatF = new Float32Array(w * h), cx = w / 2, cy = h / 2, rmax = Math.hypot(cx, cy);
  const dusts = Array.from({ length: 3 }, () => ({ x: 80 + rng() * (w - 160), y: 80 + rng() * (h - 160), r: 22 + rng() * 22, d: 0.07 + rng() * 0.07 }));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let f = 1 - 0.38 * Math.pow(Math.hypot(x - cx, y - cy) / rmax, 2.2);
    for (const d of dusts) { const r = Math.hypot(x - d.x, y - d.y); f *= 1 - d.d * Math.exp(-(((r - d.r) / (0.4 * d.r)) ** 2)) - 0.5 * d.d * Math.exp(-((r / (0.5 * d.r)) ** 2)); }
    flatF[y * w + x] = f;
  }
  const colPat = Float32Array.from({ length: w }, () => gauss() * 0.0005);
  const hot = new Map();
  for (let k = 0; k < Math.round(w * h * 0.0004); k++) hot.set(Math.floor(rng() * w * h), 0.03 + Math.pow(rng(), 2) * 0.5);
  const biasL = 0.031, rd = 0.0016, gainK = 0.00045, dc = 0.0012;
  const chanAt = (x, y) => cfa ? cfaColorIndex(pat, x, y) : -1;
  const q16 = v => Math.round(clamp01(v) * 65535) / 65535;
  const mkFits = (type, exp, k) => {
    const f = [{ k: 'IMAGETYP', v: type, c: 'Bildtyp' }, { k: 'EXPTIME', v: exp, c: 'Belichtung [s]' }, { k: 'CCD-TEMP', v: -10, c: 'Sensortemperatur [C]' },
      { k: 'XPIXSZ', v: 3.76, c: 'Pixelgroesse [um]' }, { k: 'FOCALLEN', v: 530, c: 'Brennweite [mm]' }, { k: 'INSTRUME', v: 'Sidera Synth OSC', c: '' },
      { k: 'DATE-OBS', v: new Date(Date.UTC(2026, 9, 14, 21, 0, 0) + k * 130000).toISOString().slice(0, 19), c: '' }];
    if (cfa) f.push({ k: 'BAYERPAT', v: pat, c: 'CFA-Muster' });
    if (type === 'Light Frame') f.push({ k: 'OBJECT', v: 'Sidera Testfeld', c: '' });
    return f;
  };
  const session = { lights: [], darks: [], flats: [], bias: [] };
  const info = { format: 'Synth', bayer: cfa ? pat : null };
  for (let k = 0; k < nL; k++) {
    const ang = (rng() - 0.5) * 0.6 * Math.PI / 180, dx = margin + (rng() - 0.5) * 26, dy = margin + (rng() - 0.5) * 26;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const T = [ca, -sa, dx + cx - ca * cx + sa * cy, sa, ca, dy + cy - sa * cx - ca * cy];
    let fr = await warpAffine(scene, T, w, h, 'bilinear', 0);
    const seeing = rng() * 0.8 + (k === 4 ? 0.9 : 0);
    if (seeing > 0.3) fr = new Img(w, h, 3, fr.ch.map(c => gaussBlur(c, w, h, seeing)));
    const trans = 0.9 + 0.1 * rng(), img = new Img(w, h, 1), d = img.ch[0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = chanAt(x, y), s = (c < 0 ? LUMW[0] * fr.ch[0][i] + LUMW[1] * fr.ch[1][i] + LUMW[2] * fr.ch[2][i] : fr.ch[c][i]) * flatF[i] * trans;
      const dark = dc + (hot.get(i) || 0);
      d[i] = q16(biasL + colPat[x] + dark + s + gauss() * Math.sqrt(rd * rd + gainK * (s + dark)));
    }
    if (k === 3) { // Satellitenspur
      const y1 = h * (0.2 + 0.6 * rng()), y2 = h * (0.2 + 0.6 * rng());
      for (let x = 0; x < w; x++) { const yy = y1 + (y2 - y1) * x / w; for (let t = -2; t <= 2; t++) { const y = Math.round(yy + t); if (y >= 0 && y < h) d[y * w + x] = Math.min(1, d[y * w + x] + 0.22 * Math.exp(-t * t / 1.5)); } }
    }
    for (let c = 0; c < 18; c++) { const i = Math.floor(rng() * w * h); d[i] = Math.min(1, d[i] + 0.3 + 0.6 * rng()); }
    session.lights.push({ name: `Light_${String(k + 1).padStart(3, '0')}`, img, fits: mkFits('Light Frame', 120, k), info: { ...info } });
    await job.step(0.1 + 0.6 * (k + 1) / nL, 'Lights');
  }
  for (let k = 0; k < nD; k++) {
    const img = new Img(w, h, 1), d = img.ch[0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, dark = dc + (hot.get(i) || 0); d[i] = q16(biasL + colPat[x] + dark + gauss() * Math.sqrt(rd * rd + gainK * dark)); }
    session.darks.push({ name: `Dark_${String(k + 1).padStart(3, '0')}`, img, fits: mkFits('Dark Frame', 120, k), info: { ...info } });
  }
  const resp = [0.95, 1.0, 0.8];
  for (let k = 0; k < nF; k++) {
    const img = new Img(w, h, 1), d = img.ch[0], lvl = 0.42 + 0.03 * rng();
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, c = chanAt(x, y), s = lvl * flatF[i] * (c < 0 ? 1 : resp[c]);
      d[i] = q16(biasL + colPat[x] + s + gauss() * Math.sqrt(rd * rd + gainK * s));
    }
    session.flats.push({ name: `Flat_${String(k + 1).padStart(3, '0')}`, img, fits: mkFits('Flat Field', 2, k), info: { ...info } });
  }
  for (let k = 0; k < nB; k++) {
    const img = new Img(w, h, 1), d = img.ch[0];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = q16(biasL + colPat[x] + gauss() * rd);
    session.bias.push({ name: `Bias_${String(k + 1).padStart(3, '0')}`, img, fits: mkFits('Bias Frame', 0.001, k), info: { ...info } });
  }
  await job.step(1, 'Fertig');
  return session;
}
