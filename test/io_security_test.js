// Sicherheitstest der Datei-Leser: manipulierte Dateiköpfe, Entpack-Bomben, abgeschnittene und zufällig beschädigte Dateien.
// Erwartet: verständlicher Fehler (oder ein gültiges Bild), nie eine Endlosschleife oder ein riesiger Speicherblock.
const ok = (c, m) => { if (!c) { console.error('✗ ' + m); process.exitCode = 1; } else console.log('✓ ' + m); };
const asBytes = b => (b instanceof Uint8Array ? b : new Uint8Array(b.buffer || b));
async function expectErr(name, fn, re) {
  const t0 = Date.now();
  try { await fn(); ok(false, name + ': kein Fehler'); }
  catch (e) { ok(re.test(e.message) && Date.now() - t0 < 3000, `${name}: „${e.message}“ (${Date.now() - t0} ms)`); }
}
function be32(v) { return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
function fitsHeader(cards) {
  let s = cards.map(c => c.padEnd(80)).join('') + 'END'.padEnd(80);
  while (s.length % 2880) s += ' ';
  return Uint8Array.from(s, c => c.charCodeAt(0));
}
function pngFile(W, H, depth, ctype, idat) {
  const ihdr = new Uint8Array([...be32(W), ...be32(H), depth, ctype, 0, 0, 0]);
  const parts = [new Uint8Array([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]), pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
function xisfFile(xml, data = new Uint8Array(0)) {
  const x = new TextEncoder().encode(xml), out = new Uint8Array(16 + x.length + data.length);
  out.set(Uint8Array.from('XISF0100', c => c.charCodeAt(0))); new DataView(out.buffer).setUint32(8, x.length, true);
  out.set(x, 16); out.set(data, 16 + x.length); return out;
}
function tiffFile(entries, extra = 0) { // entries: [tag, type, count, value]
  const n = entries.length, out = new Uint8Array(8 + 2 + n * 12 + 4 + extra), dv = new DataView(out.buffer);
  out[0] = out[1] = 0x49; dv.setUint16(2, 42, true); dv.setUint32(4, 8, true); dv.setUint16(8, n, true);
  entries.forEach(([tag, type, count, val], i) => { const e = 10 + i * 12; dv.setUint16(e, tag, true); dv.setUint16(e + 2, type, true); dv.setUint32(e + 4, count, true); if (type === 3 && count === 1) dv.setUint16(e + 8, val, true); else dv.setUint32(e + 8, val, true); });
  return out;
}

(async () => {
  // --- Manipulierte Bildgrößen ---
  await expectErr('FITS 1e6 × 1e6', () => parseFITS(fitsHeader(['SIMPLE  =                    T', 'BITPIX  =                   16', 'NAXIS   =                    2', 'NAXIS1  =              1000000', 'NAXIS2  =              1000000'])), /zu groß/);
  await expectErr('FITS negative Größe', () => parseFITS(fitsHeader(['SIMPLE  =                    T', 'BITPIX  =                   16', 'NAXIS   =                    2', 'NAXIS1  =                 -100', 'NAXIS2  =                  100'])), /ungültige Bildgröße/);
  await expectErr('FITS BITPIX 7', () => parseFITS(fitsHeader(['SIMPLE  =                    T', 'BITPIX  =                    7', 'NAXIS   =                    2', 'NAXIS1  =                   10', 'NAXIS2  =                   10'])), /BITPIX/);
  await expectErr('FITS negative Länge (Endlosschleife)', () => { const h = fitsHeader(['SIMPLE  =                    T', 'BITPIX  =                   16', 'NAXIS   =                    1', 'NAXIS1  =              -100000']); const f = new Uint8Array(h.length * 3); f.set(h); f.set(h, h.length); return parseFITS(f); }, /FITS/);
  await expectErr('FITS abgeschnitten', () => parseFITS(fitsHeader(['SIMPLE  =                    T', 'BITPIX  =                   16', 'NAXIS   =                    2', 'NAXIS1  =                 4000', 'NAXIS2  =                 3000'])), /unvollständig/);
  await expectErr('XISF 200000²', () => parseXISF(xisfFile('<xisf><Image geometry="200000:200000:1" sampleFormat="UInt16" location="attachment:0:10"/></xisf>')), /zu groß/);
  await expectErr('XISF 1000 Kanäle', () => parseXISF(xisfFile('<xisf><Image geometry="10:10:1000" sampleFormat="UInt16" location="attachment:0:10"/></xisf>')), /Kanalzahl/);
  await expectErr('XISF Datenblock zu kurz', () => parseXISF(xisfFile('<xisf><Image geometry="5000:5000:3" sampleFormat="Float32" location="attachment:100:200"/></xisf>', new Uint8Array(300))), /zu kurz/);
  await expectErr('PNG 100000 × 100000', async () => pngFile(100000, 100000, 16, 2, await deflateBytes(new Uint8Array(16))) && parsePNG(pngFile(100000, 100000, 16, 2, await deflateBytes(new Uint8Array(16)))), /zu groß/);
  // --- Entpack-Bomben ---
  await expectErr('PNG-Bombe (1×1, 200 MB Nullen)', async () => { const z = await deflateBytes(new Uint8Array(200 * 1024 * 1024)); return parsePNG(pngFile(1, 1, 8, 0, z)); }, /größer als im Dateikopf/);
  await expectErr('XISF-Bombe (10×10, 200 MB Nullen)', async () => { const z = await deflateBytes(new Uint8Array(200 * 1024 * 1024)); return parseXISF(xisfFile(`<xisf><Image geometry="10:10:1" sampleFormat="UInt8" compression="zlib:100" location="attachment:${16 + 200}:${z.length}"/></xisf>`.padEnd(200), z)); }, /größer als im Dateikopf/);
  await expectErr('PNG abgeschnitten', async () => parsePNG(pngFile(64, 64, 8, 0, await deflateBytes(new Uint8Array(100)))), /unvollständig/);
  // --- TIFF ---
  await expectErr('TIFF 20000² in 200 Bytes', () => parseTIFF(tiffFile([[256, 4, 1, 20000], [257, 4, 1, 20000], [258, 3, 1, 16], [273, 4, 1, 100], [279, 4, 1, 100]], 100)), /unvollständig/);
  await expectErr('TIFF 4 Mrd. Werte in einem Eintrag', () => parseTIFF(tiffFile([[256, 4, 1, 10], [257, 4, 1, 10], [258, 3, 1, 8], [273, 4, 4000000000, 100], [279, 4, 1, 100]], 100)), /keine Bilddaten/);
  await expectErr('TIFF 60000 Kanäle', () => parseTIFF(tiffFile([[256, 4, 1, 10], [257, 4, 1, 10], [258, 3, 1, 8], [277, 3, 1, 60000], [273, 4, 1, 100], [279, 4, 1, 100]], 100)), /Kanalzahl/);
  await expectErr('TIFF IFD außerhalb', () => { const f = tiffFile([]); new DataView(f.buffer).setUint32(4, 99999, true); return parseTIFF(f); }, /TIFF/);

  // --- Zufällig beschädigte gültige Dateien (Fuzzing): Fehler oder Bild, aber nie hängen ---
  const src = new Img(48, 32, 3), rng = mulberry32(3);
  for (const c of src.ch) for (let i = 0; i < c.length; i++) c[i] = rng();
  const files = {
    FITS: [asBytes(writeFITS(src)), b => parseFITS(b)],
    XISF: [asBytes(writeXISF(src)), b => parseXISF(b)],
    TIFF: [asBytes(writeTIFF(src, 16)), b => parseTIFF(b)],
    PNG: [asBytes(await writePNG(src, 16)), b => parsePNG(b)],
  };
  for (const [name, [good, parse]] of Object.entries(files)) {
    const r0 = await parse(good); ok(r0 && r0.img.w === 48 && r0.img.h === 32, name + ': unbeschädigte Datei lesbar');
    let errs = 0, imgs = 0, worst = 0, bad = '';
    for (let k = 0; k < 400; k++) {
      const f = good.slice(0, k % 5 === 0 ? Math.floor(rng() * good.length) : good.length);
      const nflip = 1 + Math.floor(rng() * 8);
      for (let j = 0; j < nflip; j++) f[Math.floor(rng() * Math.min(f.length, k % 2 ? 400 : f.length))] = Math.floor(rng() * 256);
      const t0 = Date.now();
      try { const r = await parse(f); if (r && r.img) { imgs++; if (!(r.img.w > 0 && r.img.w * r.img.h <= MAX_IMG_PIXELS)) bad = 'ungültiges Bild'; } }
      catch (e) { errs++; if (!(e instanceof Error) || !e.message) bad = 'Fehler ohne Text'; }
      worst = Math.max(worst, Date.now() - t0);
    }
    ok(!bad && worst < 3000, `${name}: 400 beschädigte Varianten → ${errs} Fehler, ${imgs} Bilder, längste ${worst} ms ${bad}`);
  }
  console.log(process.exitCode ? '\nFEHLER in den Sicherheitstests' : '\nAlle Sicherheitstests der Datei-Leser bestanden');
})().catch(e => { console.error(e); process.exitCode = 1; });
