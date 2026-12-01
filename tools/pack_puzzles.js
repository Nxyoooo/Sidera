// Prüft alle erzeugten Rätsel unabhängig nach und schreibt src/78_chess_puzzles.js
const C = require('../src/77_chess.js'), fs = require('fs');
const files = process.argv.slice(2), seen = new Set(), out = [], stat = { m1: 0, m2: 0, m3: 0, t: 0 }, bad = {};
const fail = why => { bad[why] = (bad[why] || 0) + 1; };
for (const f of files) for (const line of fs.readFileSync(f, 'utf8').split('\n')) {
  if (!line.trim()) continue;
  const [fen, mv, type] = line.split('|'), moves = mv.split(' ');
  const p = new C.Pos(fen + ' 0 1'), setup = p.fromUci(moves[0]); if (!setup) { fail('Vorzug illegal'); continue; }
  p.make(setup); const key = p.fen().split(' ').slice(0, 4).join(' ');
  if (seen.has(key)) { fail('doppelt'); continue; }
  if (moves.length % 2 !== 0) { fail('Länge'); continue; }
  let ok = true;
  if (type[0] === 'm') {
    const n = +type[1];
    if (C.mateDistance(p, 3) !== n) { fail('Mattdistanz'); continue; }
    if (C.matingMoves(p, n).length !== 1) { fail('Schlüsselzug nicht eindeutig'); continue; }
  }
  let made = 0;
  for (let k = 1; k < moves.length; k++) { const m = p.fromUci(moves[k]); if (!m) { ok = false; break; } p.make(m); made++; }
  if (!ok) { fail('Zug illegal'); continue; }
  if (type[0] === 'm' && !p.isMate()) { fail('kein Matt'); continue; }
  if (type === 't') { const S = new C.Searcher(p); const v = -S.qs(-C.MATE, C.MATE, 0); if (v < 150) { fail('kein Gewinn'); continue; } }
  seen.add(key); stat[type]++; out.push(`${fen}|${mv}|${type}`);
}
// deterministisch mischen
let s = 12345; const rnd = () => (s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296;
for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
fs.writeFileSync(__dirname + '/../src/78_chess_puzzles.js', `// Automatisch erzeugt von tools/pack_puzzles.js – ${out.length} geprüfte Schachrätsel\n// (aus Engine-Partien mit eindeutiger Lösung: Matt in 1–3 und Materialgewinn). Format: FEN|Züge (UCI)|Typ\nconst CHESS_PUZZLES = \`${out.join('\n')}\`;\n`);
console.log('geschrieben:', out.length, JSON.stringify(stat), 'verworfen:', JSON.stringify(bad));
