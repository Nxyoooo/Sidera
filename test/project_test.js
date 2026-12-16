// Projektdatei (src/79p_project.js): Speichern und Lesen ergeben dieselben Bilder, Verlauf, STF, Masken und FITS-Kopf;
// manipulierte Dateien (falsche Kennung, zu großer Kopf, Daten außerhalb der Datei, riesige Bilder, __proto__,
// unbekannte Prozesse, falsche Parametertypen) werden abgelehnt oder bereinigt.
// Außerdem: Bilder verpacken für den Rechen-Thread (wkPack/wkUnpack, 79w_worker.js).
const ok = (c, m) => { if (!c) { console.error('✗ ' + m); process.exitCode = 1; } else console.log('✓ ' + m); };
const err = (name, fn, re) => { try { fn(); ok(false, name + ': kein Fehler'); } catch (e) { ok(re.test(e.message), `${name}: „${e.message}“`); } };
const join = P => { const out = new Uint8Array(P.bytes); out.set(P.head, 0); let o = P.head.length; for (const c of P.parts) { out.set(new Uint8Array(c.buffer, c.byteOffset, c.byteLength), o); o += c.byteLength; } return out; };
const same = (a, b) => a.w === b.w && a.h === b.h && a.nc === b.nc && a.ch.every((c, i) => c.length === b.ch[i].length && c.every((x, j) => Object.is(x, b.ch[i][j])));
function open(u8) {
  const len = projectPrelude(u8.subarray(0, PROJECT_PRE));
  return projectParseHead(u8.subarray(PROJECT_PRE, PROJECT_PRE + len), u8.length);
}

// ---------- Rundweg ----------
const A0 = synthScene({ w: 120, h: 80, seed: 1 }).img, A1 = lutOp(A0, [x => x * 0.5, x => x * 0.6, x => x * 0.7]), A2 = A1.clone(); A2.ch[0][5] = NaN;
const M = new Img(120, 80, 1); M.ch[0].fill(0.25);
const stf = { enabled: true, linked: false, ch: [{ c0: 0.01, m: 0.2, c1: 1 }, { c0: 0.02, m: 0.3, c1: 0.9 }, { c0: 0, m: 0.5, c1: 1 }] };
const views = [
  { id: 'Licht', snaps: [[0, A0], [2, A2]], hist: [{ label: 'Geöffnet', proc: null }, { label: 'Invert', proc: 'Invert', params: {} }, { label: 'Malen', proc: null }],
    hIndex: 2, fits: [{ k: 'OBJECT', v: 'M42', c: 'Ziel' }, { k: 'EXPTIME', v: 120, c: '' }, { k: 'HISTORY', v: null, c: 'kalibriert' }], meta: { bayer: null, weight: 0.8 }, stf, mask: { id: 'Maske', inverted: true }, preview: { x: 4, y: 5, w: 30, h: 20 }, source: 'm42.fits' },
  { id: 'Maske', snaps: [[0, M]], hist: [{ label: 'Neu' }], hIndex: 0, fits: [], meta: {}, stf: null, mask: null, preview: null }
];
const P = projectBuild(views, { active: 'Licht', saved: '2026-12-16T10:00:00Z' });
const u8 = join(P), R = open(u8);
ok(u8.length === P.bytes && P.parts.length === 3 + 3 + 1, 'Größe und Datenteile stimmen (' + u8.length + ' Byte)');
ok(R.active === 'Licht' && R.views.length === 2 && R.saved === '2026-12-16T10:00:00Z', 'Kopf: aktives Bild, Anzahl, Zeitpunkt');
const L = R.views[0], snapOf = (v, k) => projectImgFrom(u8.buffer, v.snaps.find(s => s.k === k));
ok(same(snapOf(L, 0), A0) && same(snapOf(L, 2), A2), 'Bilder bitgenau (auch NaN)');
ok(L.hIndex === 2 && L.hist.length === 3 && L.hist[1].proc === 'Invert' && L.hist[0].proc === null, 'Verlauf mit Prozessen');
ok(JSON.stringify(L.stf) === JSON.stringify(stf) && L.mask.id === 'Maske' && L.mask.inverted && L.preview.w === 30, 'STF, Maske, Vorschau');
ok(L.fits.length === 3 && L.fits[1].v === 120 && L.fits[0].c === 'Ziel' && L.fits[2].v === null && L.meta.weight === 0.8 && L.source === 'm42.fits', 'FITS-Kopf, Metadaten, Quelle');
// dasselbe Bild in zwei Ständen wird nur einmal gespeichert
const P2 = projectBuild([{ id: 'X', snaps: [[0, A0], [1, A0]], hist: [{}, {}], hIndex: 1 }]);
ok(P2.parts.length === 3 && open(join(P2)).views[0].snaps.every(s => s.pos === PROJECT_PRE + P2.head.length - PROJECT_PRE), 'gleiches Bild nur einmal gespeichert');

// ---------- Manipulierte Dateien ----------
const mk = (head, extra = 0) => { const jb = new TextEncoder().encode(JSON.stringify(head)), pad = (4 - jb.length % 4) % 4, out = new Uint8Array(16 + jb.length + pad + extra);
  out.set(Uint8Array.from(PROJECT_MAGIC, c => c.charCodeAt(0))); const dv = new DataView(out.buffer); dv.setUint32(8, 1, true); dv.setUint32(12, jb.length + pad, true); out.set(jb, 16); out.fill(32, 16 + jb.length, 16 + jb.length + pad); return out; };
const snap = (o = {}) => Object.assign({ k: 0, off: 0, w: 10, h: 10, nc: 1 }, o);
err('falsche Kennung', () => open(Uint8Array.from('SIMPLE  ' + 'x'.repeat(40), c => c.charCodeAt(0))), /Keine Sidera-Projektdatei/);
err('zu kurz', () => open(new Uint8Array(5)), /Keine Sidera-Projektdatei/);
{ const b = u8.slice(); new DataView(b.buffer).setUint32(8, 99, true); err('neuere Version', () => open(b), /neueren Sidera-Version/); }
{ const b = u8.slice(); new DataView(b.buffer).setUint32(12, 0x7ffffff0, true); err('riesiger Kopf', () => open(b), /beschädigt/); }
err('kaputtes JSON', () => { const b = mk({ views: [] }); b[20] = 0x7b; b[21] = 0x7b; return open(b); }, /beschädigt/);
err('Daten außerhalb der Datei', () => open(mk({ views: [{ id: 'a', snaps: [snap({ off: 1 << 20 })], hist: [{}], hIndex: 0 }] }, 400)), /unvollständig/);
err('Bild zu groß', () => open(mk({ views: [{ id: 'a', snaps: [snap({ w: 200000, h: 200000 })], hist: [{}], hIndex: 0 }] })), /zu groß/);
err('negative Größe', () => open(mk({ views: [{ id: 'a', snaps: [snap({ w: -5 })], hist: [{}], hIndex: 0 }] })), /ungültige Bildgröße/);
err('Kanalzahl 99', () => open(mk({ views: [{ id: 'a', snaps: [snap({ nc: 99 })], hist: [{}], hIndex: 0 }] }, 400)), /beschädigt/);
err('aktueller Stand fehlt', () => open(mk({ views: [{ id: 'a', snaps: [snap({ k: 0 })], hist: [{}, {}], hIndex: 1 }] }, 400)), /beschädigt/);
err('zu viele Bilder', () => open(mk({ views: Array.from({ length: 401 }, () => ({})) })), /beschädigt/);
{
  const r = open(mk({ active: 'a', views: [{ id: 'a', snaps: [snap()], hist: [{ proc: 'GibtsNicht', params: {} }, { proc: 'Invert' }, { proc: 'MultiscaleLinearTransform', params: { layers: 'viele', __proto__: { x: 1 } } }],
    hIndex: 0, meta: JSON.parse('{"__proto__": {"polluted": 1}, "constructor": {"prototype": {"bad": 1}}, "ok": 2}'), stf: { enabled: true, ch: [{ c0: -5, m: 9 }, {}, {}] }, fits: [{ k: 'A', v: { x: 1 }, c: 'b' }, 'kaputt', ['X', 1], { k: 'B', v: Infinity, c: 7 }, { v: 1 }] }] }, 400));
  const v = r.views[0];
  ok(v.hist[0].proc === null && v.hist[1].proc === 'Invert', 'unbekannter Prozess wird zum Schritt ohne Prozess');
  ok(typeof v.hist[2].params.layers === 'number', 'falscher Parametertyp → Standardwert');
  ok(v.meta.ok === 2 && !('polluted' in {}) && !Object.prototype.hasOwnProperty.call(v.meta, '__proto__') && !Object.prototype.hasOwnProperty.call(v.meta, 'constructor') && ({}).bad === undefined, '__proto__/constructor entfernt');
  ok(v.stf.ch[0].c0 === 0 && v.stf.ch[0].m < 1 && v.stf.ch[1].m === 0.5, 'STF-Werte begrenzt');
  ok(v.fits.length === 2 && v.fits[0].v === '[object Object]' && v.fits[1].v === null && v.fits[1].c === '', 'FITS-Karten bereinigt');
}
// zufällig beschädigte Dateien: Fehler oder gültiges Ergebnis, nie eine Ausnahme anderer Art
{
  const rng = mulberry32(7); let n = 0;
  for (let i = 0; i < 300; i++) {
    const b = u8.slice(0, Math.max(16, Math.floor(rng() * u8.length))); for (let j = 0; j < 4; j++) b[Math.floor(rng() * Math.min(b.length, 600))] = Math.floor(rng() * 256);
    try { open(b); n++; } catch (e) { if (!(e instanceof Error) || !/Projekt|Bild|Größe|groß/.test(e.message)) { ok(false, 'unerwarteter Fehler: ' + e.message); break; } }
  }
  ok(true, `300 beschädigte Dateien geprüft (${n} lesbar)`);
}

// ---------- Rechen-Thread: Verpacken ----------
{
  const im = A0.clone(); im.extra = { a: 1 };
  const res = { img: im, outputs: [{ id: 'x', img: A1 }, { id: 'y', img: im }], overlay: { stars: [{ x: 1, y: 2 }] }, m: new Map([['k', A1]]) };
  const tr = new Set(), packed = wkPack(res, tr), keep = new Set([A1.ch[0].buffer]), tr2 = new Set(); wkPack(res, tr2, keep);
  ok(packed.img.__img === 1 && !(packed.img instanceof Img) && tr.size === 6, 'Img wird markiert, Puffer werden zur Übergabe gesammelt (' + tr.size + ')');
  ok(!tr2.has(A1.ch[0].buffer) && tr2.size === 5, 'Puffer, die der Absender behält, werden nicht übergeben');
  const back = wkUnpack(structuredClone(packed));
  ok(back.img instanceof Img && same(back.img, im) && back.img.extra.a === 1 && back.outputs[0].img instanceof Img && back.m.get('k') instanceof Img && back.overlay.stars[0].y === 2, 'Rückweg ergibt wieder Img (auch in Map und Ausgaben)');
  err('Funktion im Ergebnis', () => wkPack({ img: im, f: () => 1 }), /nicht übertragbar/);
  ok(wkEnvError(new ReferenceError('document is not defined')) && wkEnvError(new TypeError('x')) && !wkEnvError(new Error('Bitte zwei Bilder wählen')) && !wkEnvError(new Cancelled()), 'Umgebungsfehler → Hauptthread, normale Fehler nicht');
  const sh = wkShapeOnly({ w: 7, h: 5, nc: 3 });
  ok(sh instanceof Img && sh.n === 35 && sh.ch === null, 'Bildgröße ohne Daten');
  const o = new Img(4, 1, 1, [new Float32Array([0, 0, 0, 0])]), r2 = new Img(4, 1, 1, [new Float32Array([1, 1, 1, 1])]), m2 = new Img(4, 1, 1, [new Float32Array([0, 0.5, 1, 0.25])]);
  ok(blendMask(o, r2, m2, false).ch[0].join() === '0,0.5,1,0.25' && blendMask(o, r2, m2, true).ch[0].join() === '1,0.5,0,0.75', 'Maskenmischung (normal/invertiert)');
}
// kthSmallest/madOf: viele gleiche Werte (Masken, Sternbilder) ohne Sortieren, Ergebnis exakt
{
  const rng = mulberry32(3), ref = (a, k) => Float32Array.from(a).sort()[k]; let bad = 0;
  for (let t = 0; t < 40; t++) {
    const n = [5000, 70000][t % 2], a = new Float32Array(n), mode = t % 4;
    for (let i = 0; i < n; i++) a[i] = mode === 0 ? rng() : mode === 1 ? (rng() < 0.9 ? 0 : rng()) : mode === 2 ? (rng() < 0.5 ? 0.25 : 0.25 + 1e-7 * rng()) : Math.round(rng() * 3) / 3;
    const k = Math.floor(rng() * n); if (kthSmallest(a, k) !== ref(a, k)) bad++;
    const m = medianOf(a); if (madOf(a, m) !== ref(Float32Array.from(a, x => Math.abs(x - m)), (n - 1) >> 1)) bad++;
  }
  const big = new Float32Array(3e6); const rr = mulberry32(5); for (let i = 0; i < big.length; i++) big[i] = rr() < 0.97 ? 0 : rr();
  const t0 = Date.now(); medianOf(big); madOf(big, 0);
  ok(!bad && Date.now() - t0 < 2000, `Median/MAD exakt, 3 Mio. fast gleiche Werte in ${Date.now() - t0} ms`);
}
