// Restzeit-Schätzung: lineare, ungleichmäßige und stockende Fortschritte
{
const sim = (total, prog, prior, from = 3) => {
  const e = new EtaEstimator(prior, 0), errs = [];
  for (let t = 0; t <= total * 1000; t += 100) {
    const f = prog(t / 1000 / total); e.update(f, t);
    if (t % 500 === 0) { const r = e.remaining(t), truth = total - t / 1000; if (t >= from * 1000 && truth > 2) errs.push(Math.abs(r - truth) / truth); }
  }
  return errs;
};
const med = a => a.slice().sort((x, y) => x - y)[a.length >> 1], max = a => Math.max(...a);
const lin = sim(40, x => x);
console.log('  linear 40 s: Median-Fehler', (100 * med(lin)).toFixed(1) + ' %, max', (100 * max(lin)).toFixed(1) + ' %');
const stair = sim(60, x => Math.floor(x * 12) / 12);  // Fortschritt in groben Stufen
console.log('  Stufen 60 s: Median-Fehler', (100 * med(stair)).toFixed(1) + ' %');
const slow = sim(30, x => x < 0.5 ? x * 1.6 : 0.8 + (x - 0.5) * 0.4, null, 19.5); // erst schnell, dann langsam (Anpassung nach dem Wechsel)
console.log('  erst schnell, dann langsam (ab 65 %): Median-Fehler', (100 * med(slow)).toFixed(1) + ' %');
const e = new EtaEstimator(20, 0); console.log('  Erfahrungswert 20 s ohne Fortschritt nach 0 s:', e.remaining(0).toFixed(1), 's');
if (med(lin) > 0.05 || max(lin) > 0.25 || med(stair) > 0.15 || med(slow) > 0.25) throw new Error('Restzeit zu ungenau');
console.log('Restzeit ok');
}
