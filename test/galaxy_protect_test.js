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
console.log(process.exitCode ? '\nFEHLER im Galaxienschutz-Test' : '\nGalaxienschutz: alle Tests bestanden');
