// Neue Prozesse (src/75m_proc_more.js): StarRecombination, BandingReduction, NarrowbandRGB
const ok = (c, m) => { if (!c) { console.error('✗ ' + m); process.exitCode = 1; } else console.log('✓ ' + m); };
const logs = [];
const ctxOf = views => ({ job: NOJOB, log: m => logs.push(m), getImg: id => { if (!views[id]) throw new Error('Bild nicht gefunden: ' + id); return views[id]; }, view: { id: 'T', meta: {}, fits: [] }, viewId: 'T' });
const run = async (id, img, p, views = {}) => { const d = PROCS[id]; const r = await d.run.call(d, img, procParamsMerged(id, p), ctxOf(views)); return r instanceof Img ? { img: r } : r; };
const maxAbs = (a, b) => { let m = 0; for (let c = 0; c < a.nc; c++) for (let i = 0; i < a.n; i++) m = Math.max(m, Math.abs(a.ch[c][i] - b.ch[c][i])); return m; };

(async () => {
  for (const id of ['StarRecombination', 'BandingReduction', 'NarrowbandRGB']) ok(PROCS[id] && PROCS[id].params.length, id + ' registriert');

  // ---------- StarRecombination: Screen ist das Gegenstück zu Unscreen ----------
  {
    const full = synthScene({ w: 300, h: 200, seed: 3, noise: false }).img, bg = synthScene({ w: 300, h: 200, seed: 3, noise: false, stars: 0 }).img;
    const stars = full.blank(); for (let c = 0; c < 3; c++) for (let i = 0; i < full.n; i++) stars.ch[c][i] = clamp01((full.ch[c][i] - bg.ch[c][i]) / Math.max(1e-6, 1 - bg.ch[c][i]));
    const r = (await run('StarRecombination', bg, { stars: 'S' }, { S: stars })).img;
    ok(maxAbs(r, full) < 2e-5, 'Screen(sternlos, Unscreen-Sterne) = Original (' + maxAbs(r, full).toExponential(1) + ')');
    const add = (await run('StarRecombination', bg, { stars: 'S', mode: 'add', amount: 0.5 }, { S: stars })).img;
    ok(Math.abs(add.ch[1][1234] - clamp01(bg.ch[1][1234] + 0.5 * stars.ch[1][1234])) < 1e-6, 'Addition mit halber Helligkeit');
    const none = (await run('StarRecombination', bg, { stars: 'S', amount: 0 }, { S: stars })).img;
    ok(maxAbs(none, bg) < 1e-7, 'Helligkeit 0 → sternloses Bild unverändert');
    const grey = (await run('StarRecombination', bg, { stars: 'S', sat: 0 }, { S: stars })).img;
    let colErr = 0; for (let i = 0; i < bg.n; i++) { const s = stars.ch[0][i] + stars.ch[1][i] + stars.ch[2][i]; if (s > 0.3) colErr = Math.max(colErr, Math.abs((1 - grey.ch[0][i]) / (1 - bg.ch[0][i]) - (1 - grey.ch[2][i]) / (1 - bg.ch[2][i]))); }
    ok(colErr < 1e-4, 'Sättigung 0 → graue Sterne');
    const small = (await run('StarRecombination', bg, { stars: 'S', shrink: 1 }, { S: stars })).img;
    let fFull = 0, fSmall = 0; for (let i = 0; i < bg.n; i++) { fFull += full.ch[1][i] - bg.ch[1][i]; fSmall += small.ch[1][i] - bg.ch[1][i]; }
    ok(fSmall < 0.8 * fFull && fSmall > 0.05 * fFull, `Verkleinern nimmt Sternlicht weg (${(fSmall / fFull).toFixed(2)})`);
    let thrown = ''; try { await run('StarRecombination', bg, { stars: 'S' }, { S: new Img(10, 10, 3) }); } catch (e) { thrown = e.message; }
    ok(/gleich groß/.test(thrown), 'andere Größe → verständlicher Fehler');
  }

  // ---------- BandingReduction ----------
  {
    const base = synthScene({ w: 400, h: 300, seed: 5 }).img, rng = mulberry32(9), band = new Float32Array(300), cb = new Float32Array(400);
    for (let y = 0; y < 300; y++) band[y] = (rng() - 0.5) * 0.004 * (y % 7 === 0 ? 3 : 1);
    for (let x = 0; x < 400; x++) cb[x] = (rng() - 0.5) * 0.003;
    const withH = base.clone(), withHV = base.clone();
    for (let c = 0; c < 3; c++) for (let y = 0; y < 300; y++) for (let x = 0; x < 400; x++) { withH.ch[c][y * 400 + x] += band[y]; withHV.ch[c][y * 400 + x] += band[y] + cb[x]; }
    // Restliche Streifen: Zeilen-/Spaltenmittel der Differenz zum Original (ohne den Gesamtversatz)
    const resid = (img, horiz) => { const len = horiz ? 300 : 400, m = new Float64Array(len); for (let y = 0; y < 300; y++) for (let x = 0; x < 400; x++) m[horiz ? y : x] += img.ch[1][y * 400 + x] - base.ch[1][y * 400 + x]; let mu = 0; for (const v of m) mu += v / len; let s = 0; for (const v of m) s += ((v / (horiz ? 400 : 300)) - mu / (horiz ? 400 : 300)) ** 2; return Math.sqrt(s / len); };
    const r0 = resid(withH, true), r1 = resid((await run('BandingReduction', withH, {})).img, true);
    ok(r1 < 0.35 * r0, `waagerechte Streifen: Rest ${(100 * r1 / r0).toFixed(0)} %`);
    const outHV = (await run('BandingReduction', withHV, { dir: 'hv' })).img;
    const h0 = resid(withHV, true), v0 = resid(withHV, false), h1 = resid(outHV, true), v1 = resid(outHV, false);
    ok(h1 < 0.4 * h0 && v1 < 0.4 * v0, `beide Richtungen: Rest ${(100 * h1 / h0).toFixed(0)} % / ${(100 * v1 / v0).toFixed(0)} %`);
    const clean = (await run('BandingReduction', base, {})).img;
    ok(maxAbs(clean, base) < 0.002, 'ohne Streifen kaum Änderung (' + maxAbs(clean, base).toFixed(4) + ')');
    const half = (await run('BandingReduction', withH, { amount: 0.5 })).img;
    ok(Math.abs(resid(half, true) - 0.5 * r0) < 0.2 * r0, 'Stärke 0,5 → etwa halber Rest');
    // Sterne bleiben erhalten (Fluss im hellsten Stern)
    const out = (await run('BandingReduction', withH, {})).img; let mx = 0, at = 0; for (let i = 0; i < base.n; i++) if (base.ch[1][i] > mx) { mx = base.ch[1][i]; at = i; }
    ok(Math.abs(out.ch[1][at] - base.ch[1][at]) < 0.01, 'hellster Stern unverändert');
  }

  // ---------- NarrowbandRGB: Kontinuum aus Sternen, reine Emission ----------
  {
    const A = synthScene({ w: 500, h: 360, seed: 8, noise: false }).img, C = synthScene({ w: 500, h: 360, seed: 8, noise: false, nebula: 0 }).img;
    const ha = new Img(500, 360, 1), neb = new Float32Array(A.n);
    for (let i = 0; i < A.n; i++) { neb[i] = Math.max(0, A.ch[0][i] - C.ch[0][i]); ha.ch[0][i] = clamp01(0.25 * C.ch[0][i] + 1.2 * neb[i] + 0.01); }
    logs.length = 0;
    const r = await run('NarrowbandRGB', A, { ha: 'Ha', emission: true }, { Ha: ha });
    const kLog = logs.find(l => /Kontinuum-Faktor/.test(l)) || '', k = +((/Faktor ([\d.]+)/.exec(kLog) || [])[1]);
    ok(k > 0.22 && k < 0.28, 'Kontinuum-Faktor aus Sternen ≈ 0,25: ' + kLog);
    const E = r.outputs[0].img.ch[0];
    // an hellen Sternen (ohne Nebel) bleibt kaum Emission übrig
    let starE = 0, starR = 0; for (let i = 0; i < A.n; i++) if (C.ch[0][i] - 0.03 > 0.2 && neb[i] < 0.002) { starE = Math.max(starE, E[i]); starR = Math.max(starR, C.ch[0][i]); }
    ok(starE < 0.06 * starR, `Sterne verschwinden aus der Emission (${(100 * starE / starR).toFixed(1)} %)`);
    let cor = 0, nn = 0, sE = 0, sN = 0; for (let i = 0; i < A.n; i++) { sE += E[i]; sN += neb[i]; } const mE = sE / A.n, mN = sN / A.n; let vE = 0, vN = 0;
    for (let i = 0; i < A.n; i++) { cor += (E[i] - mE) * (neb[i] - mN); vE += (E[i] - mE) ** 2; vN += (neb[i] - mN) ** 2; nn++; }
    ok(cor / Math.sqrt(vE * vN) > 0.95, 'Emission folgt dem Nebel (Korrelation ' + (cor / Math.sqrt(vE * vN)).toFixed(3) + ')');
    let dR = 0, dG = 0; for (let i = 0; i < A.n; i++) { dR += r.img.ch[0][i] - A.ch[0][i]; dG += Math.abs(r.img.ch[1][i] - A.ch[1][i]); }
    ok(dR > 0 && dG === 0, 'nur der Rotkanal wird heller');
    const o = await run('NarrowbandRGB', A, { oiii: 'O', oiiiK: 0.3, oiiiTo: 'gb' }, { O: ha });
    let dB = 0, dR2 = 0; for (let i = 0; i < A.n; i++) { dB += o.img.ch[2][i] - A.ch[2][i]; dR2 += Math.abs(o.img.ch[0][i] - A.ch[0][i]); }
    ok(dB > 0 && dR2 === 0 && !o.outputs, '[OIII] mit festem Faktor → Grün/Blau, Rot unverändert');
    let e1 = ''; try { await run('NarrowbandRGB', ha, { ha: 'Ha' }, { Ha: ha }); } catch (e) { e1 = e.message; }
    let e2 = ''; try { await run('NarrowbandRGB', A, {}, {}); } catch (e) { e2 = e.message; }
    let e3 = ''; try { await run('NarrowbandRGB', A, { ha: 'Ha' }, { Ha: new Img(20, 20, 1) }); } catch (e) { e3 = e.message; }
    ok(/RGB-Farbbild/.test(e1) && /Hα- oder \[OIII\]/.test(e2) && /genauso groß/.test(e3), 'verständliche Fehler (Graustufen-Ziel, nichts gewählt, andere Größe)');
  }
})();
