// Caelum-Galaxienschutz ohne Netz: synthetisches Feld mit runden Sternen, einer elliptischen Galaxie (Sérsic n = 4),
// einer kompakten runden Galaxie und einem hellen Stern mit Beugungsspikes. Als „Sternentfernung“ wird alles Kompakte
// abgezogen (so, wie ein Netz es schlimmstenfalls täte). Erwartet: beide Galaxien erkannt, Sterne und Spike-Stern nicht;
// die Wiederherstellung holt die Galaxien zurück, Vordergrundsterne auf der Galaxie bleiben entfernt.
// Aufruf: python3 tools/run_node_test.py galaxy_protect_test.js --ai
const ok = (c, m) => { if (!c) { console.error('✗ ' + m); process.exitCode = 1; } else console.log('✓ ' + m); };
let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
const w = 900, h = 700, n = w * h, bg = 0.08, sn = 0.004;
const stars = new Float32Array(n), gal = new Float32Array(n), img = new Img(w, h, 1), L = img.ch[0];
const addStar = (A, cx, cy, s, dst) => { const R = Math.ceil(5 * s); for (let y = Math.max(0, Math.floor(cy) - R); y <= Math.min(h - 1, Math.floor(cy) + R); y++) for (let x = Math.max(0, Math.floor(cx) - R); x <= Math.min(w - 1, Math.floor(cx) + R); x++) dst[y * w + x] += A * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s)); };
// Sérsic-Galaxie: I(r) = Ie·exp(−b(n)·((r/Re)^(1/n) − 1)), elliptisch gedreht
const addGal = (Ie, cx, cy, Re, nS, q, th) => { const b = 2 * nS - 1 / 3, c = Math.cos(th), s = Math.sin(th), R = Math.ceil(12 * Re);
  for (let y = Math.max(0, cy - R); y <= Math.min(h - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(w - 1, cx + R); x++) {
    const dx = x - cx, dy = y - cy, u = dx * c + dy * s, v = (dy * c - dx * s) / q, r = Math.max(0.5, Math.hypot(u, v));
    gal[y * w + x] += Math.min(0.9, Ie * Math.exp(-b * (Math.pow(r / Re, 1 / nS) - 1)));
  } };
const blurGal = () => { const g = gaussBlur(gal, w, h, 1.5); gal.set(g); };
// Feldsterne (Seeing σ = 1,5 px), nicht auf den Galaxien
const occupied = (x, y) => Math.hypot(x - 300, y - 330) < 110 || Math.hypot(x - 640, y - 220) < 50 || Math.hypot(x - 650, y - 520) < 80;
for (let k = 0; k < 160; k++) { let x, y; do { x = 15 + rnd() * (w - 30); y = 15 + rnd() * (h - 30); } while (occupied(x, y)); addStar(0.02 + 0.6 * rnd() ** 2.5, x, y, 1.5, stars); }
addGal(0.06, 300, 330, 14, 4, 0.55, 0.6);       // elliptische Galaxie (E4)
addGal(0.03, 640, 220, 10, 2, 0.75, -0.4);       // kompakte Galaxie (E2, wie M32)
blurGal();
// Vordergrundsterne auf der elliptischen Galaxie
for (const [x, y, A] of [[318, 322, 0.3], [276, 350, 0.15], [330, 360, 0.2]]) addStar(A, x, y, 1.5, stars);
// heller Stern mit Halo und vier Beugungsspikes
addStar(0.8, 650, 520, 2.2, stars); addStar(0.12, 650, 520, 6, stars);
// ungleich helle Spikes (ein Paar deutlich stärker, wie bei vielen Teleskopen) – strecken den entfernten Fleck
for (let k = 3; k < 70; k++) for (const [ang, A0] of [[0.5, 0.4], [0.5 + Math.PI, 0.4], [0.5 + Math.PI / 2, 0.12], [0.5 - Math.PI / 2, 0.12]]) {
  const A = A0 * Math.exp(-k / 18), x = 650 + Math.cos(ang) * k, y = 520 + Math.sin(ang) * k;
  for (let o = -1; o <= 1; o++) { const xx = Math.round(x - Math.sin(ang) * o), yy = Math.round(y + Math.cos(ang) * o); stars[yy * w + xx] += A * (o ? 0.35 : 1); }
}
for (let i = 0; i < n; i++) L[i] = bg + gal[i] + stars[i] + sn * gauss();
// „Sternentfernung“, die auch die Galaxien mitnimmt: Ergebnis = Hintergrund + Rauschen
const res = new Img(w, h, 1); for (let i = 0; i < n; i++) res.ch[0][i] = L[i] - gal[i] - stars[i];
const noise = Math.max(1e-6, aiNorm(L, w, h).sq);
const { R, gals, starR } = aiFindGalaxies(L, res.ch[0], w, h, noise);
const near = (x, y, r = 12) => gals.find(g => Math.hypot(g.rx - x, g.ry - y) < r);
ok(near(300, 330), 'elliptische Galaxie erkannt' + (near(300, 330) ? ' (' + near(300, 330).why + ')' : ''));
ok(near(640, 220), 'kompakte Galaxie erkannt' + (near(640, 220) ? ' (' + near(640, 220).why + ')' : ''));
ok(!near(650, 520, 30), 'heller Stern mit Spikes nicht als Galaxie erkannt');
ok(gals.length === 2, `keine weiteren Fehlalarme (${gals.length} erkannt: ${gals.map(g => g.rx + '/' + g.ry + ' ' + g.why).join(', ')}), Sternradius ${starR.toFixed(1)}`);
// Wiederherstellung
aiRestoreGalaxies(img, res, 1, R, gals, noise, w, h, starR);
const Y = res.ch[0];
let gIn = 0, gOut = 0; for (let i = 0; i < n; i++) if (gal[i] > 3 * sn) { gIn += gal[i]; gOut += Y[i] - bg; }
for (const [lo, hi] of [[3, 10], [10, 30], [30, 1e9]]) { let a = 0, b = 0; for (let i = 0; i < n; i++) if (gal[i] > lo * sn && gal[i] <= hi * sn) { a += gal[i]; b += Y[i] - bg; } console.log(`   ${lo}–${hi} σ: ${(100 * b / a).toFixed(1)} %`); }
ok(gOut / gIn > 0.85 && gOut / gIn < 1.1, `Galaxienlicht zurückgeholt: ${(100 * gOut / gIn).toFixed(1)} %`);
const fg = [[318, 322], [276, 350], [330, 360]].map(([x, y]) => { let s = 0, t = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const i = (y + dy) * w + x + dx; s += Y[i] - bg - gal[i]; t += stars[i]; } return s / t; });
ok(fg.every(f => f < 0.3), 'Vordergrundsterne auf der Galaxie bleiben entfernt (Rest ' + fg.map(f => (100 * f).toFixed(0) + ' %').join(', ') + ')');
let sp = 0; for (let k = 10; k < 60; k++) sp += Y[520 * w + 650 + k] - bg; ok(Math.abs(sp / 50) < 3 * sn, 'Spike-Stern bleibt entfernt');

// Teil 2: Galaxienkern auf hellem Bulge (das Netz entfernt nur den Kern, der Bulge bleibt) mit Sternen auf dem Bulge,
// kleine Hintergrundgalaxie, Kante-on-Galaxie, verschmolzener Doppelstern und gesättigter heller Stern
{
  console.log('\n— Kern, Hintergrund- und Kante-on-Galaxie, Doppelstern, gesättigter Stern —');
  const w2 = 900, h2 = 700, n2 = w2 * h2, st2 = new Float32Array(n2), kept = new Float32Array(n2), gl2 = new Float32Array(n2), im2 = new Img(w2, h2, 1), L2 = im2.ch[0];
  const star2 = (A, cx, cy, s, dst) => { const R = Math.ceil(6 * s); for (let y = Math.max(0, Math.floor(cy) - R); y <= Math.min(h2 - 1, Math.floor(cy) + R); y++) for (let x = Math.max(0, Math.floor(cx) - R); x <= Math.min(w2 - 1, Math.floor(cx) + R); x++) dst[y * w2 + x] += A * Math.exp(-((x - cx) ** 2 + (y - cy) ** 2) / (2 * s * s)); };
  const sersic = (Ie, cx, cy, Re, nS, q, th, dst) => { const b = 2 * nS - 1 / 3, c = Math.cos(th), s = Math.sin(th), R = Math.ceil(10 * Re);
    for (let y = Math.max(0, cy - R); y <= Math.min(h2 - 1, cy + R); y++) for (let x = Math.max(0, cx - R); x <= Math.min(w2 - 1, cx + R); x++) {
      const dx = x - cx, dy = y - cy, u = dx * c + dy * s, v = (dy * c - dx * s) / q, r = Math.max(0.5, Math.hypot(u, v));
      dst[y * w2 + x] += Ie * Math.exp(-b * (Math.pow(r / Re, 1 / nS) - 1));
    } };
  const busy = (x, y) => Math.hypot(x - 300, y - 350) < 170 || Math.hypot(x - 700, y - 160) < 40 || Math.hypot(x - 700, y - 520) < 70 || Math.hypot(x - 760, y - 330) < 20 || Math.hypot(x - 560, y - 620) < 70;
  for (let k = 0; k < 220; k++) { let x, y; do { x = 15 + rnd() * (w2 - 30); y = 15 + rnd() * (h2 - 30); } while (busy(x, y)); star2(0.02 + 0.6 * rnd() ** 2.5, x, y, 1.5, st2); }
  sersic(0.02, 300, 350, 45, 2, 0.8, 0.3, kept);                       // heller Bulge (Mitte ≈ 0,5) – bleibt im sternlosen Bild
  const nuc = new Float32Array(n2); star2(0.25, 300, 350, 2.6, nuc);    // Kern (breiter als Sterne) – vom Netz entfernt
  for (const [x, y, A] of [[340, 330, 0.35], [262, 380, 0.2], [310, 300, 0.5]]) star2(A, x, y, 1.5, st2); // Sterne auf dem Bulge
  sersic(0.05, 700, 160, 4, 1, 0.45, 0.9, gl2);                          // kleine Hintergrundgalaxie
  sersic(0.06, 700, 520, 14, 1, 0.18, -0.5, gl2);                        // Kante-on-Galaxie
  const g2 = gaussBlur(gl2, w2, h2, 1.5); gl2.set(g2);
  star2(0.3, 759, 330, 1.5, st2); star2(0.25, 762, 331, 1.5, st2);       // verschmolzener Doppelstern
  star2(3, 560, 620, 2.2, st2); star2(0.15, 560, 620, 7, st2);           // gesättigt (wird bei 1 abgeschnitten)
  const res2 = new Img(w2, h2, 1);
  for (let i = 0; i < n2; i++) { const nz = sn * gauss(); L2[i] = Math.min(1, bg + kept[i] + nuc[i] + gl2[i] + st2[i] + nz); res2.ch[0][i] = Math.min(L2[i], bg + kept[i] + nz); }
  const nz2 = Math.max(1e-6, aiNorm(L2, w2, h2).sq), f2 = aiFindGalaxies(L2, res2.ch[0], w2, h2, nz2), G2 = f2.gals;
  const at = (x, y, r = 10) => G2.find(g => Math.hypot(g.cx - x, g.cy - y) < r);
  const kern = at(300, 350, 4);
  ok(kern && kern.why === 'N', 'Galaxienkern auf dem Bulge erkannt' + (kern ? ' (' + kern.why + ')' : ''));
  ok(![[340, 330], [262, 380], [310, 300]].some(([x, y]) => at(x, y, 4)), 'Sterne auf dem Bulge nicht als Kern erkannt');
  ok(at(700, 160), 'kleine Hintergrundgalaxie erkannt' + (at(700, 160) ? ' (' + at(700, 160).why + ')' : ''));
  ok(at(700, 520, 30), 'Kante-on-Galaxie erkannt' + (at(700, 520, 30) ? ' (' + at(700, 520, 30).why + ')' : ''));
  ok(!at(760, 330, 8), 'verschmolzener Doppelstern nicht als Galaxie erkannt');
  ok(!at(560, 620, 40), 'gesättigter heller Stern nicht als Galaxie erkannt');
  ok(G2.length <= 4, `keine weiteren Fehlalarme (${G2.length}: ${G2.map(g => Math.round(g.cx) + '/' + Math.round(g.cy) + ' ' + g.why).join(', ')})`);
  // Wiederherstellung: Kern zurück, Sterne auf dem Bulge bleiben entfernt, kein Loch unter dem Kern
  aiRestoreGalaxies(im2, res2, 1, f2.R, G2, nz2, w2, h2, f2.starR);
  let kIn = 0, kOut = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const i = (350 + dy) * w2 + 300 + dx; kIn += nuc[i]; kOut += res2.ch[0][i] - bg - kept[i]; }
  ok(kOut / kIn > 0.85, `Kernlicht zurückgeholt: ${(100 * kOut / kIn).toFixed(0)} %`);
  const fr = [[340, 330], [262, 380], [310, 300]].map(([x, y]) => { let a = 0, b = 0; for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const i = (y + dy) * w2 + x + dx; a += res2.ch[0][i] - bg - kept[i] - nuc[i]; b += st2[i]; } return a / b; });
  ok(fr.every(f => f < 0.3), 'Sterne auf dem Bulge bleiben entfernt (Rest ' + fr.map(f => (100 * f).toFixed(0) + ' %').join(', ') + ')');
}
console.log(process.exitCode ? '\nFEHLER im Galaxienschutz-Test' : '\nGalaxienschutz: alle Tests bestanden');
