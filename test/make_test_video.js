// Erzeugt test/out/jupiter_test.ser (synthetisches Jupiter-Video, Bayer RGGB) für die UI-Tests in test/ui/
// Planeten-Stacking: synthetisches „Jupiter“-Video mit Luftunruhe als SER (Bayer RGGB, 8 Bit)
{
const rnd = mulberry32(42), gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const FW = 480, FH = 360, D = 190, NF = +(globalThis.PT_NF || 240), NOISE = +(globalThis.PT_NOISE || 0.04), AMPMAX = globalThis.PT_AMP !== undefined ? +globalThis.PT_AMP : 2.2;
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
require('fs').writeFileSync(require('path').join(process.env.SIDERA_ROOT || process.cwd(), 'test', 'out', 'jupiter_test.ser'), Buffer.concat(parts.map(p => Buffer.from(p.buffer, p.byteOffset, p.byteLength)))); console.log('SER geschrieben', parts.length - 1, 'Frames');
}
