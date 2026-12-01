// Planeten-Stacking: synthetisches „Jupiter“-Video mit Luftunruhe als SER (Bayer RGGB, 8 Bit)
{
const rnd = mulberry32(42), gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const FW = 360, FH = 300, D = 150, NF = +(globalThis.PT_NF || 160), NOISE = +(globalThis.PT_NOISE || 0.04), AMPMAX = globalThis.PT_AMP !== undefined ? +globalThis.PT_AMP : 2.2;
// Wahrheit: Scheibe mit Bändern, Randverdunklung, Fleck und Feinstruktur
const truth = new Img(FW, FH, 3), tx = FW / 2, ty = FH / 2;
const tex = new Float32Array(FW * FH); for (let i = 0; i < tex.length; i++) tex[i] = rnd() - 0.5;
const texS = gaussBlur(tex, FW, FH, 1.2);
for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
  const dx = (x - tx) / (D / 2), dy = (y - ty) / (D / 2 * 0.94), r2 = dx * dx + dy * dy, i = y * FW + x;
  if (r2 >= 1) { for (let c = 0; c < 3; c++) truth.ch[c][i] = 0.02; continue; }
  const limb = 0.55 + 0.45 * Math.sqrt(1 - r2), lat = dy;
  let band = 0.75 + 0.18 * Math.sin(lat * 11) + 0.08 * Math.sin(lat * 27 + dx * 2) + 0.9 * texS[i];
  const gs = ((dx - 0.25) / 0.16) ** 2 + ((dy - 0.35) / 0.09) ** 2; const spot = gs < 1 ? 0.25 * (1 - gs) : 0;
  const v = clamp01(limb * band * 0.78);
  truth.ch[0][i] = clamp01(v * 1.0 + spot); truth.ch[1][i] = clamp01(v * 0.88 - spot * 0.2); truth.ch[2][i] = clamp01(v * 0.72 - spot * 0.3);
}
// Frames erzeugen
const sig = [], frames = [], kinds = [];
let gx = 0, gy = 0;
const f0 = [1 + rnd() * 2, 1 + rnd() * 2, 1 + rnd() * 2, 1 + rnd() * 2], ph = () => rnd() * 6.283;
for (let k = 0; k < NF; k++) {
  gx = clamp(gx + gauss() * 4, -40, 40); gy = clamp(gy + gauss() * 4, -30, 30);
  const s = 0.6 + 2.6 * rnd() ** 1.5, amp = AMPMAX ? 0.3 + AMPMAX * rnd() : 0; sig.push(s);
  let kind = 'ok'; if (k % 37 === 5) kind = 'cloud'; if (k % 53 === 7) kind = 'partial'; kinds.push(kind);
  const offx = kind === 'partial' ? FW / 2 - 20 : gx, offy = gy;
  const bl = truth.ch.map(c => gaussBlur(c, FW, FH, s)), p1 = ph(), p2 = ph(), p3 = ph(), p4 = ph(), fr = f0.map(f => f / 60);
  const mono = new Img(FW, FH, 1), m = mono.ch[0], bright = (kind === 'cloud' ? 0.25 : 1) * (0.92 + 0.16 * rnd());
  for (let y = 0; y < FH; y++) for (let x = 0; x < FW; x++) {
    const lx = amp * (Math.sin(x * fr[0] + p1) * Math.cos(y * fr[1] + p2)), ly = amp * (Math.cos(x * fr[2] + p3) * Math.sin(y * fr[3] + p4));
    const sx = x - offx - lx, sy = y - offy - ly, c = (y & 1) * 2 + (x & 1); // RGGB
    const ch = c === 0 ? 0 : c === 3 ? 2 : 1;
    m[y * FW + x] = clamp01(sampleBilin(bl[ch], FW, FH, sx, sy) * bright + NOISE * gauss());
  }
  frames.push(mono);
}
// SER-Datei im Speicher (8 Bit, Bayer RGGB)
const parts = [serHeader(FW, FH, 1, 8, NF, { observer: 'Test' }, 'RGGB')];
for (const f of frames) parts.push(serFrameBytes(f, 8));
const blob = new Blob(parts), file = { name: 'jupiter_test.ser', size: blob.size, slice: (a, b) => blob.slice(a, b) };
const corr = (a, b, mask) => { let sa = 0, sb = 0, n = 0; for (let i = 0; i < a.length; i++) if (mask[i]) { sa += a[i]; sb += b[i]; n++; } sa /= n; sb /= n; let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) if (mask[i]) { const u = a[i] - sa, v = b[i] - sb; ab += u * v; aa += u * u; bb += v * v; } return ab / Math.sqrt(aa * bb); };
(async () => {
  const t0 = Date.now(), src = await openSER(file);
  console.log(`  SER gelesen: ${src.w}×${src.h}, ${src.frames} Frames, ${src.depth} Bit, Bayer ${src.bayer}`);
  if (src.bayer !== 'RGGB' || src.frames !== NF) throw new Error('SER-Kopf falsch gelesen');
  const p = { ...procDefaults('PlanetaryStacking') };
  const an = await analyzeFrames(src, p, NOJOB);
  // Qualitätsrangfolge vs. wahre Unschärfe (Spearman)
  const ok = an.recs.filter((r, k) => kinds[k] === 'ok'), rank = a => { const o = a.map((v, i) => [v, i]).sort((x, y) => x[0] - y[0]), r = new Array(a.length); o.forEach((x, k) => r[x[1]] = k); return r; };
  const rq = rank(ok.map(r => r.q)), rs = rank(ok.map(r => -sig[r.i])), n = ok.length; let d2 = 0; for (let i = 0; i < n; i++) d2 += (rq[i] - rs[i]) ** 2;
  const spear = 1 - 6 * d2 / (n * (n * n - 1));
  const rejCloud = an.recs.filter((r, k) => kinds[k] === 'cloud').every(r => !r.valid), rejPart = an.recs.filter((r, k) => kinds[k] === 'partial').every(r => !r.valid);
  const posErr = Math.max(...ok.slice(0, 20).map(r => Math.abs(r.diam - D * 0.97)));
  console.log(`  Qualität ↔ Seeing (Spearman): ${spear.toFixed(3)} · Wolken verworfen: ${rejCloud} · angeschnittene verworfen: ${rejPart} · Ø ${an.diam.toFixed(1)} px`);
  if (spear < 0.8 || !rejCloud || !rejPart) throw new Error('Analyse unzuverlässig');
  // Vergleich: bestes Einzelbild, globaler Stack, AP-Stack
  const evalImg = async (img, label) => {
    const L = luminanceOf(img), W = img.w, H = img.h, tL = luminanceOf(truth.crop(Math.round(tx - W / 2), Math.round(ty - H / 2), W, H));
    const T = await refineShift(tL, L, W, H, (await phaseCorrShift(tL, L, W, H)).T), Lw = (await warpAffine(new Img(W, H, 1, [L]), T, W, H, 'bilinear', 0)).ch[0];
    const mask = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const dx = (x - W / 2) / (D * 0.42), dy = (y - H / 2) / (D * 0.4); mask[y * W + x] = dx * dx + dy * dy < 1 ? 1 : 0; }
    const c = corr(tL, Lw, mask), hp = a => { const b = gaussBlur(a, W, H, 2); return a.map((v, i) => v - b[i]); }, ch = corr(hp(tL), hp(Lw), mask);
    console.log(`  ${label.padEnd(26)} Korrelation ${c.toFixed(4)} · Feinstruktur ${ch.toFixed(3)}`);
    return ch;
  };
  const best = an.order[0], rec = an.recs.find(r => r.i === best), W0 = 224;
  const bestImg = centerCrop(await readFrame(src, best, 'RGGB'), rec, W0, W0, p);
  const cBest = await evalImg(bestImg, `bestes Einzelbild (σ ${sig[best].toFixed(2)})`);
  const tG = Date.now(), rG = await planetaryStack(src, { ...p, useAP: false, crop: W0 }, NOJOB); const cG = await evalImg(rG.img, `globaler Stack (${rG.info.keep} Fr.)`); const dtG = Date.now() - tG;
  const tA = Date.now(), rA = await planetaryStack(src, { ...p, crop: W0 }, NOJOB); const cA = await evalImg(rA.img, `AP-Stack (${rA.info.aps} APs)`); const dtA = Date.now() - tA;
  console.log(`  Zeiten: global ${dtG} ms, mit APs ${dtA} ms · mittlere lokale Korrektur ${rA.info.medLocal.toFixed(2)} px`);
  if (globalThis.PT_QUICK) return;
  const rS = await planetaryStack(src, { ...p, crop: W0, scale: '1.5' }, NOJOB);
  console.log(`  Skalierung 1,5×: ${rS.img.w}×${rS.img.h}`);
  if (rS.img.w !== 336) throw new Error('Skalierung falsch');
  if (!(cA > cBest && cG > cBest * 0.98 && cA >= cG - 0.005)) throw new Error('Stacking nicht besser als das beste Einzelbild');
  // PIPP-Export und erneutes Einlesen
  const ex = await planetaryExportSER(src, { ...procDefaults('PlanetaryExport'), keepN: 12 }, NOJOB), b2 = new Blob(ex.parts);
  const s2 = await openSER({ name: 'x.ser', size: b2.size, slice: (a, b) => b2.slice(a, b) });
  console.log(`  PIPP-Export: ${s2.frames} Frames ${s2.w}×${s2.h}, Bayer ${s2.bayer}`);
  if (s2.frames !== 12 || s2.bayer !== 'RGGB') throw new Error('Export fehlerhaft');
  // 16-Bit-SER mit „falschem“ Endianness-Flag
  const big = [serHeader(64, 48, 1, 12, 2)], fr16 = new Uint8Array(64 * 48 * 2), dv = new DataView(fr16.buffer);
  for (let i = 0; i < 64 * 48; i++) dv.setUint16(2 * i, Math.round(2000 + 1500 * Math.sin(i * 0.01)), false); // big endian
  big.push(fr16, fr16); new DataView(big[0].buffer).setInt32(22, 1, true);
  const b3 = new Blob(big), s3 = await openSER({ name: 'y.ser', size: b3.size, slice: (a, b) => b3.slice(a, b) }), im3 = await s3.read(0);
  const v0 = im3.ch[0][0] * 4095; console.log(`  16-Bit big endian erkannt: ${!s3.little}, Wert ${v0.toFixed(0)} (soll 2000)`);
  if (s3.little || Math.abs(v0 - 2000) > 1) throw new Error('Bytereihenfolge falsch erkannt');
  // Wavelets und RGB-Ausrichtung
  const ctx = { job: NOJOB, log: () => {}, getImg: () => rA.img, viewId: 'x', region: null };
  const wv = await PROCS.PlanetaryWavelets.run(rA.img, procDefaults('PlanetaryWavelets'), ctx); await evalImg(wv, 'nach Wavelets');
  const shifted = rA.img.clone(); shifted.ch[0] = (await warpAffine(new Img(rA.img.w, rA.img.h, 1, [rA.img.ch[0]]), [1, 0, 1.3, 0, 1, -0.7], rA.img.w, rA.img.h, 'bicubic', 0)).ch[0];
  let logged = ''; const al = await PROCS.RGBAlign.run(shifted, procDefaults('RGBAlign'), { ...ctx, log: m => logged = m });
  console.log('  ' + logged);
  const m = logged.match(/Rot \(([-\d.]+), ([-\d.]+)\)/); if (!m || Math.abs(+m[1] - 1.3) > 0.1 || Math.abs(+m[2] + 0.7) > 0.1) throw new Error('RGBAlign ungenau');
  console.log(`Planeten-Tests bestanden (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
})().catch(e => { console.error(e); process.exit(1); });
}
