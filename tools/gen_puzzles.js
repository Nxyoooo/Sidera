// Rätselgenerator: Engine-Partien mit gelegentlichen Fehlern → Stellungen mit eindeutiger Lösung
const C = require('../src/77_chess.js');
const SEED = +process.argv[2] || 1, MINUTES = +process.argv[3] || 10, OUT = process.argv[4] || require('path').join(__dirname, '..', 'test', 'out', 'puz_' + SEED + '.txt');
const fs = require('fs');
let s = SEED * 2654435761 >>> 0;
const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = a => a[Math.floor(rnd() * a.length)];
const T_END = Date.now() + MINUTES * 60000;
const seen = new Set(), out = { write: l => fs.appendFileSync(OUT, l), end() {} };
const matOf = (p, side) => { let m = 0; for (let q = 0; q < 128; q++) { if (q & 0x88) { q += 7; continue; } const pc = p.b[q]; if (pc && ((pc & 8) ? 1 : 0) === side && (pc & 7) !== 6) m += [0, 1, 3, 3, 5, 9][pc & 7]; } return m; };

function playGame() {
  const p = new C.Pos(), recs = [], openN = 4 + Math.floor(rnd() * 8), blunderP = 0.06 + rnd() * 0.12;
  for (let ply = 0; ply < 180; ply++) {
    if (p.status() !== 'play' || p.repeated()) break;
    const S = new C.Searcher(p); S.limit = 60000;
    let ranked; try { ranked = S.multi(ply < openN ? 1 : 2); } catch (e) { break; }
    let mv, mistake = false;
    if (ply < openN) mv = pick(ranked.slice(0, Math.min(6, ranked.length)))[1];
    else if (rnd() < blunderP && ranked.length > 2) {
      const cand = ranked.slice(1).filter(x => x[0] < ranked[0][0] - 80 && x[0] > ranked[0][0] - 900);
      if (cand.length) { mv = pick(cand)[1]; mistake = true; } else mv = ranked[0][1];
    } else { const near = ranked.filter(x => x[0] >= ranked[0][0] - 12); mv = pick(near)[1]; }
    recs.push({ fen: p.fen(), mv: p.uci(mv), mistake, cap: !!(C.mFlag(mv) & C.F_CAP), to: C.mTo(mv) });
    p.make(mv);
  }
  return recs;
}
function mateLine(p, d) {
  const line = []; let tt = new Map();
  for (let k = d; k >= 1; k--) {
    const mm = C.matingMoves(p, k, tt);
    if (!mm.length) return null;
    if (mm.length > 1 && k === d) return null;          // Schlüsselzug muss eindeutig sein
    if (mm.length > 1 && k > 1) return null;            // Zwischenzüge ebenfalls eindeutig
    const m = mm[0]; line.push(p.uci(m)); p.make(m);
    if (k === 1) { const ok = p.isMate(); for (let i = 0; i < line.length; i++) p.unmake(); return ok ? line : null; }
    // Verteidigung: längster Widerstand
    let best = 0, bd = -1;
    for (const r of p.legal()) { p.make(r); const dd = C.mateDistance(p, k - 1, tt); p.unmake(); if (!dd) { for (let i = 0; i < line.length; i++) p.unmake(); return null; } if (dd > bd) { bd = dd; best = r; } }
    if (!best || bd !== k - 1) { for (let i = 0; i < line.length; i++) p.unmake(); return null; }
    line.push(p.uci(best)); p.make(best);
  }
  return null;
}
function tacticLine(p, setup) {
  const us = p.side, S0 = new C.Searcher(p); S0.limit = 200000;
  let r2; try { r2 = S0.multi(2); } catch (e) { return null; }
  if (r2.length < 2 || r2[0][0] < 150 || r2[0][0] - r2[1][0] < 150) return null;   // billiger Vorfilter
  const S = new C.Searcher(p); S.limit = 1500000;
  let r4; try { r4 = S.multi(4); } catch (e) { return null; }
  if (r4.length < 2) return null;
  const [b1, b2] = r4;
  if (!(b1[0] >= 250 && b2[0] <= 100 && b1[0] - b2[0] >= 250 && Math.abs(b1[0]) < C.MATE - 1000)) return null;
  if (C.mTo(b1[1]) === setup.to && (C.mFlag(b1[1]) & C.F_CAP)) return null; // bloßes Zurückschlagen / freie Figur
  let r5; try { const S5 = new C.Searcher(p); S5.limit = 4000000; r5 = S5.multi(5); } catch (e) { return null; }
  if (r5[0][1] !== b1[1] || r5[0][0] < 200 || r5[0][0] - r5[1][0] < 200 || Math.abs(r5[0][0]) > C.MATE - 1000) return null;
  const line = [p.uci(b1[1])]; p.make(b1[1]); let made = 1;
  try {
    const D = new C.Searcher(p); D.limit = 2000000; const [, rep] = D.best(4);
    if (rep) {
      p.make(rep); made++;
      const S2 = new C.Searcher(p); S2.limit = 2000000; const r = S2.multi(4);
      if (r.length >= 2 && r[0][0] >= 200 && r[0][0] - r[1][0] >= 220 && Math.abs(r[0][0]) < C.MATE - 1000) { line.push(p.uci(rep), p.uci(r[0][1])); p.make(r[0][1]); made++; }
      else { p.unmake(); made--; }
    }
    // Endstellung muss für den Löser tatsächlich vorteilhaft sein
    const Q = new C.Searcher(p); const qs = -Q.qs(-C.MATE, C.MATE, 0);
    if (qs < 150) return null;
    return line;
  } catch (e) { return null; } finally { for (let i = 0; i < made; i++) p.unmake(); }
}
let games = 0, counts = { m1: 0, m2: 0, m3: 0, t: 0 }, lowMat = 0;
while (Date.now() < T_END) {
  const recs = playGame(); games++; let fromGame = 0;
  for (let i = 0; i < recs.length && fromGame < 3; i++) {
    const r = recs[i], p = new C.Pos(r.fen), setup = p.fromUci(r.mv); p.make(setup);
    if (p.status() !== 'play') continue;
    const key = p.fen().split(' ').slice(0, 4).join(' '); if (seen.has(key)) continue;
    const solver = p.side, defMat = matOf(p, solver ^ 1);
    const d = C.mateDistance(p, 3);
    let line = null, type = '';
    if (d) {
      if (defMat < 5 && lowMat > (counts.m1 + counts.m2 + counts.m3) * 0.12) continue;
      line = mateLine(p, d); type = 'm' + d;
      if (line && defMat < 5) lowMat++;
    } else if (r.mistake || rnd() < 0.15) { line = tacticLine(p, r); type = 't'; }
    if (!line) continue;
    seen.add(key); fromGame++; counts[type]++; i += 6;
    out.write(`${r.fen.split(' ').slice(0, 4).join(' ')}|${[r.mv, ...line].join(' ')}|${type}\n`);
  }
  if (games % 20 === 0) console.log(SEED, 'Partien', games, JSON.stringify(counts));
}
console.log(SEED, 'fertig', games, JSON.stringify(counts)); out.end();
