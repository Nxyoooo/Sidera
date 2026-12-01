// Schach: Zuggenerator (Perft), alle eingebetteten Rätsel nachspielen und prüfen, Notation
{
const perft = (p, d) => { if (!d) return 1; let n = 0; for (const m of p.legal()) { p.make(m); n += perft(p, d - 1); p.unmake(); } return n; };
const t0 = Date.now();
for (const [fen, d, want] of [['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', 3, 8902], ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', 3, 97862], ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', 4, 43238], ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', 3, 9467]]) {
  const n = perft(new Chess.Pos(fen), d); if (n !== want) throw new Error(`Perft falsch: ${fen} → ${n} statt ${want}`);
}
console.log(`  Perft (Rochade, en passant, Umwandlung): ok (${Date.now() - t0} ms)`);
const lines = CHESS_PUZZLES.split('\n').filter(Boolean), cnt = { m1: 0, m2: 0, m3: 0, t: 0 }, keys = new Set();
let bad = 0; const t1 = Date.now();
for (const l of lines) {
  const [fen, mv, type] = l.split('|'), moves = mv.split(' '), p = new Chess.Pos(fen + ' 0 1');
  let ok = moves.length % 2 === 0;
  for (let k = 0; k < moves.length && ok; k++) { const m = p.fromUci(moves[k]); if (!m) ok = false; else { p.make(m); if (k === 0) { const key = p.fen().split(' ').slice(0, 4).join(' '); if (keys.has(key)) ok = false; keys.add(key); } } }
  if (ok && type[0] === 'm') ok = p.isMate();
  if (ok && type === 't') { const S = new Chess.Searcher(p); ok = -S.qs(-Chess.MATE, Chess.MATE, 0) >= 150; }
  if (!ok) { bad++; if (bad < 4) console.log('  ✗', l); }
  cnt[type]++;
}
console.log(`  ${lines.length} Rätsel nachgespielt (${JSON.stringify(cnt)}), fehlerhaft: ${bad} (${Date.now() - t1} ms)`);
if (bad || lines.length < 200) throw new Error('Rätselsammlung fehlerhaft');
// Eindeutigkeit der Schlüsselzüge bei Mattaufgaben (Stichprobe)
let chk = 0;
for (const l of lines.filter(x => /\|m[12]$/.test(x)).slice(0, 150)) {
  const [fen, mv, type] = l.split('|'), p = new Chess.Pos(fen + ' 0 1'); p.make(p.fromUci(mv.split(' ')[0]));
  if (Chess.mateDistance(p, 3) !== +type[1] || Chess.matingMoves(p, +type[1]).length !== 1) throw new Error('Mattaufgabe nicht eindeutig: ' + l); chk++;
}
console.log(`  Schlüsselzug eindeutig und Mattdistanz exakt: ${chk} Mattaufgaben geprüft`);
const q = new Chess.Pos('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4'), m = q.fromUci('h5f7');
const sans = [q.san(m), q.san(m, 'KDTLS'), q.san(m, ['Кр', 'Ф', 'Л', 'С', 'К'])];
console.log('  Notation:', sans.join(' · '));
if (sans.join() !== 'Qxf7#,Dxf7#,Фxf7#') throw new Error('SAN falsch');
console.log('Schach-Tests bestanden');
}
