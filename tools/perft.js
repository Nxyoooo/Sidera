const C = require('../src/77_chess.js');
function perft(p, d) { if (!d) return 1; let n = 0; for (const m of p.legal()) { p.make(m); n += perft(p, d - 1); p.unmake(); } return n; }
const cases = [
  ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 4, 197281],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 5, 674624],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 4, 422333],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', 3, 62379],
  ['r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10', 3, 89890]];
let ok = true; const t0 = Date.now();
for (const [fen, d, want] of cases) {
  const p = new C.Pos(fen), h0 = p.key, f0 = p.fen(), n = perft(p, d);
  const good = n === want && p.key === h0 && p.fen() === f0; ok = ok && good;
  // Hash-Konsistenz: inkrementell vs. neu berechnet
  console.log((good ? '✓' : '✗'), d, n, want);
}
const p = new C.Pos(); let bad = 0;
(function walk(d) { if (!d) return; for (const m of p.legal()) { p.make(m); const a = p.key; p.rehash(); if (p.key !== a) bad++; walk(d - 1); p.unmake(); } })(3);
console.log('Hash-Fehler', bad, 'Zeit', Date.now() - t0, 'ms');
const q = new C.Pos('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4');
console.log('SAN', q.legal().map(m => q.san(m)).filter(s => /[#+]/.test(s)).join(' '), '| DE', q.san(q.fromUci('h5f7'), 'KDTLS'));
console.log('Matt in 1:', C.mateDistance(q, 3), C.matingMoves(q, 1).map(m => q.uci(m)));
process.exit(ok && !bad ? 0 : 1);
