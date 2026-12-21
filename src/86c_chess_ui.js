// =====================================================================
//  Schachrätsel: Brett mit eigenen Figuren, Tippen oder Ziehen, Umwandlung,
//  Tipps, keine Wiederholungen; zeigt nebenbei den laufenden Prozess
// =====================================================================
const CHESS_PIECES = {
  p: '<circle cx="22.5" cy="12.6" r="5.2"/><path d="M17.6 21.6c.7-2.3 2.6-3.6 4.9-3.6s4.2 1.3 4.9 3.6z"/><path d="M18.6 21.6h7.8c.4 5 3.1 9.2 5.6 11.9H13c2.5-2.7 5.2-6.9 5.6-11.9z"/><rect x="11.5" y="33.5" width="22" height="4.6" rx="1.6"/>',
  r: '<rect x="11" y="33.6" width="23" height="4.6" rx="1.4"/><path d="M14.4 33.6 15.8 19h13.4l1.4 14.6z"/><path d="M13 19v-9h3.6v3.2H20V10h5v3.2h3.4V10H32v9z"/><path class="dt" d="M15.8 19h13.4M15.2 26h14.6"/>',
  n: '<rect x="12.5" y="33.6" width="21" height="4.6" rx="1.4"/><path d="M31.4 33.6c.6-7.6.1-15.6-4.9-21.1-.7-.8-.9-2.2-.5-3.9-1.6.6-2.8 1.4-3.4 2.4-1-.2-2.1 0-2.9.6-2.2 1.7-5.9 6.2-7.7 9.9-.5 1.1 0 2.5 1.2 2.9 1.2.4 2.4 0 3.3-.8 1-.9 2.7-1 4.1-1.4-1 3.3-4.6 6.3-5.1 11.4z"/><circle class="df" cx="20.4" cy="15.6" r="1.15"/><circle class="df" cx="14.3" cy="21.3" r=".75"/><path class="dt" d="M26.2 13.8c2.6 3.6 3.6 8.6 3.2 14"/>',
  b: '<rect x="12" y="33.6" width="21" height="4.6" rx="1.4"/><path d="M15.6 33.6c1-3.4 1.4-4.8 1.4-6.2h11c0 1.4.4 2.8 1.4 6.2z"/><path d="M17 27.4c-2.5-3-2-9 5.5-16 7.5 7 8 13 5.5 16z"/><circle cx="22.5" cy="9.1" r="2.6"/><path class="dt" d="M24.8 15.4 21 20.6M17 27.4h11"/>',
  q: '<rect x="11" y="33.6" width="23" height="4.6" rx="1.4"/><path d="M13 33.6c1-4 1.5-6 1-8h17c-.5 2 0 4 1 8z"/><path d="M14 25.6 10.5 13.4 17 21.8l.8-11 2.6 8.7 2.1-11.4 2.1 11.4 2.6-8.7.8 11 6.5-8.4L31 25.6z"/><circle cx="10.5" cy="12.3" r="2"/><circle cx="17.8" cy="9.6" r="2"/><circle cx="22.5" cy="7.5" r="2"/><circle cx="27.2" cy="9.6" r="2"/><circle cx="34.5" cy="12.3" r="2"/><path class="dt" d="M14 25.6h17"/>',
  k: '<rect x="11" y="33.6" width="23" height="4.6" rx="1.4"/><path d="M13 33.6c1-3.4 1.5-5.4 1-7.4h17c-.5 2 0 4 1 7.4z"/><path d="M14 26.2c-4-4.5-2.5-11 3-11 2.5 0 4.5 1.5 5.5 3.5 1-2 3-3.5 5.5-3.5 5.5 0 7 6.5 3 11z"/><path d="M21.2 5h2.6v3h3v2.6h-3v4.6h-2.6v-4.6h-3V8h3z"/><path class="dt" d="M14 26.2h17"/>'
};
function chessPieceSVG(pc) {
  const white = !(pc & Chess.BLACK), t2 = ' pnbrqk'[pc & 7];
  return `<svg viewBox="0 0 45 45" class="cp ${white ? 'w' : 'b'}" aria-hidden="true">${CHESS_PIECES[t2]}</svg>`;
}
const PIECE_NAMES = { 1: 'Bauer', 2: 'Springer', 3: 'Läufer', 4: 'Turm', 5: 'Dame', 6: 'König' };
const CHESS_LETTERS = { de: 'KDTLS', en: 'KQRBN', ru: ['Кр', 'Ф', 'Л', 'С', 'К'] };
// ---------- Rätselsammlung ----------
const ChessPuzzles = {
  list: null,
  load() {
    if (this.list) return this.list;
    const raw = typeof CHESS_PUZZLES !== 'undefined' ? CHESS_PUZZLES : '';
    this.list = raw.split('\n').filter(Boolean).map((l, id) => { const [fen, mv, type] = l.split('|'); const moves = mv.split(' '); return { id, fen: fen + ' 0 1', moves, type, level: chessLevel(type, moves) }; });
    return this.list;
  },
  pick(level) {
    const all = this.load(), seen = new Set(store.get('chessSeen', [])), pool = all.filter(p => level === 'mix' || p.level === level);
    let cand = pool.filter(p => !seen.has(p.id));
    if (!cand.length) { const keep = [...seen].filter(id => !pool.some(p => p.id === id)); store.set('chessSeen', keep); cand = pool; }
    return cand[Math.floor(Math.random() * cand.length)] || null;
  },
  markSeen(id) { const s = store.get('chessSeen', []); if (!s.includes(id)) { s.push(id); store.set('chessSeen', s); } }
};
function chessLevel(type, moves) { const solverMoves = moves.length >> 1; return type === 'm1' ? 'easy' : type === 'm3' || (type === 't' && solverMoves >= 2) ? 'hard' : 'medium'; }
const CHESS_GOALS = { m1: 'Matt in 1', m2: 'Matt in 2', m3: 'Matt in 3', t: 'Gewinne Material' };
let CHESS = null;

function openChess() {
  if (CHESS) { CHESS.panel.hidden = false; if (!App.busyState && !CHESS.justDone) { CHESS.job.hidden = true; CHESS.job.classList.remove('done'); } CHESS.justDone = false; chessBusyUpdate(); return; }
  if (!ChessPuzzles.load().length) return toast('Keine Rätsel verfügbar', 'err');
  const st = CHESS = { level: store.get('chessLevel', 'mix'), stats: store.get('chessStats', { solved: 0, tried: 0, streak: 0, best: 0 }) };
  const levelSel = el('select', { class: 'inp sm', 'aria-label': 'Schwierigkeit', onchange: () => { st.level = levelSel.value; store.set('chessLevel', st.level); chessNext(); } },
    ...[['mix', 'Gemischt'], ['easy', 'Leicht'], ['medium', 'Mittel'], ['hard', 'Schwer']].map(([v, l]) => el('option', { value: v, text: l })));
  levelSel.value = st.level;
  st.jobTitle = el('span', { class: 'cj-title' }); st.jobEta = el('span', { class: 'cj-eta' }); st.jobBar = el('div');
  st.jobDone = el('button', { class: 'btn primary xs', text: 'Zum Ergebnis', onclick: () => chessClose() });
  st.job = el('div', { class: 'chess-job' }, el('div', { class: 'cj-row' }, st.jobTitle, st.jobEta, st.jobDone), el('div', { class: 'bar' }, st.jobBar));
  st.board = el('div', { class: 'chess-board', role: 'grid', 'aria-label': 'Schachbrett' });
  st.status = el('div', { class: 'chess-status', role: 'status' });
  st.meta = el('div', { class: 'chess-meta' });
  st.hintBtn = el('button', { class: 'btn ghost sm', text: 'Tipp', onclick: () => chessHint() });
  st.solBtn = el('button', { class: 'btn ghost sm', text: 'Lösung', onclick: () => chessShowSolution() });
  st.nextBtn = el('button', { class: 'btn sm', text: 'Nächstes Rätsel', onclick: () => chessNext() });
  st.panel = el('div', { class: 'chess-layer' }, el('div', { class: 'chess-panel', role: 'dialog', 'aria-label': 'Schachrätsel' },
    el('div', { class: 'chess-head' }, el('span', { class: 'chess-logo', 'aria-hidden': 'true', text: '♞' }), el('h3', { text: 'Schachrätsel' }), levelSel,
      el('button', { class: 'icon-btn sm', 'aria-label': 'Schließen', title: 'Schließen', html: svgIco('close', 14), onclick: () => chessClose() })),
    st.job, st.board, st.status, el('div', { class: 'chess-actions' }, st.hintBtn, st.solBtn, el('span', { class: 'spacer' }), st.nextBtn), st.meta));
  document.body.append(st.panel);
  st.board.addEventListener('pointerdown', chessPointerDown);
  st.panel.addEventListener('keydown', e => { if (e.key === 'Escape') chessClose(); });
  chessBusyUpdate(); chessNext();
}
function chessClose() { if (CHESS) { CHESS.panel.hidden = true; CHESS.justDone = false; } }
function chessBusyUpdate() {
  const st = CHESS; if (!st || st.panel.hidden && !App.busyState) return;
  const b = App.busyState;
  if (b) {
    st.job.hidden = false; st.job.classList.remove('done'); st.jobDone.hidden = true;
    st.jobTitle.textContent = `${b.title} · ${Math.round(100 * (b.f || 0))} %`; st.jobEta.textContent = etaText(b.rem); st.jobBar.style.width = (100 * (b.f || 0)).toFixed(1) + '%';
  } else if (!st.job.classList.contains('done')) st.job.hidden = true;
}
function chessBusyDone(b) {
  const st = CHESS; if (!st) return;
  st.job.hidden = false; st.job.classList.add('done'); st.jobBar.style.width = '100%';
  st.justDone = !st.panel.hidden;
  st.jobTitle.textContent = t('✓ {0} ist fertig', b.title) + ` (${fmtDuration((now() - b.t0) / 1000)})`; st.jobEta.textContent = ''; st.jobDone.hidden = false;
}
// ---------- Ablauf ----------
function chessNext() {
  const st = CHESS, pz = ChessPuzzles.pick(st.level); if (!pz) return;
  ChessPuzzles.markSeen(pz.id);
  st.pz = pz; st.pos = new Chess.Pos(pz.fen); st.idx = 0; st.solver = st.pos.side ^ 1; st.sel = -1; st.hints = 0; st.failed = false; st.done = false; st.last = null; st.lock = true; st.undo = null;
  st.stats.tried++; store.set('chessStats', st.stats);
  chessRender(); chessSetStatus(t('Gegner zieht …'));
  setTimeout(() => { if (st.pz !== pz || st.done) return; chessPlay(pz.moves[0], true); st.idx = 1; st.lock = false; chessPrompt(); }, 550);
}
function chessPrompt() {
  const st = CHESS; chessSetStatus(`${t(st.solver ? 'Schwarz am Zug' : 'Weiß am Zug')} · ${t(CHESS_GOALS[st.pz.type])}`);
}
function chessSetStatus(s, kind = '') { const st = CHESS; st.status.textContent = s; st.status.className = 'chess-status ' + kind; chessMeta(); }
function chessMeta() {
  const st = CHESS, s = st.stats, lv = { easy: 'Leicht', medium: 'Mittel', hard: 'Schwer' }[st.pz ? st.pz.level : 'medium'];
  st.meta.textContent = `${t('Rätsel #{0}', st.pz ? st.pz.id + 1 : '–')} · ${t(lv)} · ${t('Gelöst: {0}', s.solved)} · ${t('Serie: {0}', s.streak)}${s.best > 1 ? ' · ' + t('Rekord: {0}', s.best) : ''}`;
}
function chessPlay(uci, anim) {
  const st = CHESS, m = st.pos.fromUci(uci); if (!m) return false;
  const from = Chess.mFrom(m), to = Chess.mTo(m), pc = st.pos.b[from];
  st.pos.make(m); st.last = [from, to]; st.sel = -1; st.hint = null;
  chessRender(anim ? { from, to, pc } : null);
  return true;
}
function chessTryMove(from, to, promo) {
  const st = CHESS; if (st.lock || st.done) return;
  const legal = st.pos.legal().filter(m => Chess.mFrom(m) === from && Chess.mTo(m) === to);
  if (!legal.length) { st.sel = -1; chessRender(); return; }
  if (legal.some(m => Chess.mPromo(m)) && !promo) return chessPromo(from, to);
  const m = legal.find(x => (Chess.mPromo(x) || 0) === (promo || 0)) || legal[0], uci = st.pos.uci(m), want = st.pz.moves[st.idx];
  st.pos.make(m); const mate = st.pos.isMate(); st.pos.unmake();
  if (uci === want || mate) {
    chessPlay(uci, false);
    if (mate || st.idx + 1 >= st.pz.moves.length) return chessSolved();
    st.idx++; st.lock = true; chessSetStatus(t('Richtig! Weiter …'), 'ok');
    const pz = st.pz; setTimeout(() => { if (st.done || st.pz !== pz) return; chessPlay(pz.moves[st.idx], true); st.idx++; st.lock = false; chessPrompt(); }, 520);
  } else {
    st.failed = true; chessPlay(uci, false); st.lock = true; chessSetStatus(t('Nicht ganz – versuch es noch einmal.'), 'err');
    // Zurücknehmen nur, solange noch dasselbe Rätsel läuft; „Lösung“ nimmt den Zug sofort zurück (st.undo)
    const undo = st.undo = () => { if (st.undo !== undo) return; st.undo = null; st.pos.unmake(); st.last = null; st.lock = false; chessRender(); };
    setTimeout(undo, 700);
  }
}
function chessSolved() {
  const st = CHESS; st.done = true; st.lock = true;
  const s = st.stats; if (!st.failed && !st.hints) { s.solved++; s.streak++; s.best = Math.max(s.best, s.streak); } else { s.streak = 0; if (!st.failed) s.solved++; }
  store.set('chessStats', s);
  chessSetStatus(st.failed || st.hints ? t('Gelöst – beim nächsten Mal ohne Hilfe?') : t('Gelöst! Stark gespielt.'), 'ok');
}
function chessHint() {
  const st = CHESS; if (st.done || st.lock) return;
  const m = st.pos.fromUci(st.pz.moves[st.idx]); if (!m) return;
  st.hints++; st.hint = st.hints >= 2 ? [Chess.mFrom(m), Chess.mTo(m)] : [Chess.mFrom(m)];
  chessRender(); chessSetStatus(st.hints >= 2 ? t('Zug: {0}', st.pos.san(m, CHESS_LETTERS[I18N.lang] || CHESS_LETTERS.de)) : t('Ziehe mit: {0}', t(PIECE_NAMES[st.pos.b[Chess.mFrom(m)] & 7])));
}
function chessShowSolution() {
  const st = CHESS; if (st.done) return; if (st.undo) st.undo(); const pz = st.pz; st.failed = true; st.lock = true; st.done = true; st.stats.streak = 0; store.set('chessStats', st.stats);
  const rest = st.pz.moves.slice(st.idx), sans = [];
  const step = k => {
    if (st.pz !== pz) return; // inzwischen wurde ein neues Rätsel gewählt
    if (k >= rest.length) { chessSetStatus(t('Lösung: {0}', sans.join(' ')), ''); return; }
    const m = st.pos.fromUci(rest[k]); if (m) sans.push(st.pos.san(m, CHESS_LETTERS[I18N.lang] || CHESS_LETTERS.de));
    chessPlay(rest[k], true); setTimeout(() => step(k + 1), 650);
  };
  step(0);
}
function chessPromo(from, to) {
  const st = CHESS, col = st.pos.side ? Chess.BLACK : 0;
  const box = el('div', { class: 'chess-promo' }, ...[5, 4, 3, 2].map(tp => el('button', { class: 'cp-btn', 'aria-label': t(PIECE_NAMES[tp]), html: chessPieceSVG(tp | col), onclick: () => { box.remove(); chessTryMove(from, to, tp); } })));
  box.append(el('button', { class: 'btn ghost xs', text: 'Abbrechen', onclick: () => { box.remove(); st.sel = -1; chessRender(); } }));
  st.board.append(box);
}
// ---------- Darstellung ----------
function chessSqAt(r, f) { const st = CHESS, flip = st.solver === 1; return flip ? (7 - r) * 16 + (7 - f) : r * 16 + f; }
function chessRender(anim) {
  const st = CHESS, b = st.board, pos = st.pos; b.innerHTML = '';
  const flip = st.solver === 1, targets = new Set(), caps = new Set();
  if (st.sel >= 0) for (const m of pos.legal()) if (Chess.mFrom(m) === st.sel) { targets.add(Chess.mTo(m)); if (pos.b[Chess.mTo(m)] || (Chess.mFlag(m) & Chess.F_EP)) caps.add(Chess.mTo(m)); }
  const chk = pos.inCheck() ? pos.kings[pos.side] : -1, hint = new Set(st.hint || []);
  for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) {
    const s = chessSqAt(r, f), pc = pos.b[s], dark = ((s >> 4) + (s & 7)) & 1;
    const cls = ['sq', dark ? 'd' : 'l']; if (st.last && (st.last[0] === s || st.last[1] === s)) cls.push('last'); if (s === st.sel) cls.push('sel'); if (s === chk) cls.push('check'); if (hint.has(s)) cls.push('hint');
    const cell = el('div', { class: cls.join(' '), 'data-sq': s, role: 'gridcell', 'aria-label': Chess.sqName(s) + (pc ? ' ' + t(PIECE_NAMES[pc & 7]) : '') });
    if (pc && !(anim && s === anim.to)) cell.innerHTML = chessPieceSVG(pc);
    if (targets.has(s)) cell.append(el('span', { class: caps.has(s) ? 'tgt cap' : 'tgt' }));
    if (f === 0) cell.append(el('span', { class: 'coord rk', text: String(8 - (s >> 4)) }));
    if (r === 7) cell.append(el('span', { class: 'coord fl', text: 'abcdefgh'[s & 7] }));
    b.append(cell);
  }
  if (anim) {
    const sz = b.clientWidth / 8, xy = s => { const rr = s >> 4, ff = s & 7; return flip ? [(7 - ff) * sz, (7 - rr) * sz] : [ff * sz, rr * sz]; };
    const [x0, y0] = xy(anim.from), [x1, y1] = xy(anim.to), pc = pos.b[anim.to] || anim.pc;
    const fl = el('div', { class: 'chess-fly', html: chessPieceSVG(pc) }); fl.style.width = fl.style.height = sz + 'px'; fl.style.transform = `translate(${x0}px, ${y0}px)`;
    b.append(fl);
    requestAnimationFrame(() => requestAnimationFrame(() => { fl.style.transform = `translate(${x1}px, ${y1}px)`; }));
    setTimeout(() => { fl.remove(); const cell = b.querySelector(`[data-sq="${anim.to}"]`); if (cell && pos.b[anim.to] && !cell.querySelector('svg')) cell.insertAdjacentHTML('afterbegin', chessPieceSVG(pos.b[anim.to])); }, 260);
  }
}
function chessSquareFromPoint(x, y) {
  const st = CHESS, r = st.board.getBoundingClientRect(), f = Math.floor((x - r.left) / r.width * 8), rk = Math.floor((y - r.top) / r.height * 8);
  if (f < 0 || f > 7 || rk < 0 || rk > 7) return -1; return chessSqAt(rk, f);
}
function chessPointerDown(e) {
  const st = CHESS; if (st.lock || st.done || e.target.closest('.chess-promo')) return;
  const s = chessSquareFromPoint(e.clientX, e.clientY); if (s < 0) return;
  const pc = st.pos.b[s], own = pc && ((pc & Chess.BLACK) ? 1 : 0) === st.pos.side;
  if (st.sel >= 0 && !own) { chessTryMove(st.sel, s); return; }
  if (!own) { st.sel = -1; chessRender(); return; }
  e.preventDefault(); st.sel = s; st.hint = null; chessRender();
  // Ziehen mit Finger/Maus
  const cell = st.board.querySelector(`[data-sq="${s}"]`), svg = cell && cell.querySelector('svg'); if (!svg) return;
  const sz = st.board.clientWidth / 8, br = st.board.getBoundingClientRect(), ghost = el('div', { class: 'chess-fly drag', html: chessPieceSVG(pc) });
  ghost.style.width = ghost.style.height = sz + 'px'; let moved = false;
  const place = ev => { ghost.style.transform = `translate(${ev.clientX - br.left - sz / 2}px, ${ev.clientY - br.top - sz / 2}px)`; };
  const mv = ev => { if (!moved && Math.hypot(ev.clientX - e.clientX, ev.clientY - e.clientY) > 6) { moved = true; st.board.append(ghost); svg.style.opacity = '0.25'; } if (moved) place(ev); };
  const up = ev => {
    window.removeEventListener('pointermove', mv); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up);
    if (!moved) return; ghost.remove(); svg.style.opacity = '';
    const tgt = chessSquareFromPoint(ev.clientX, ev.clientY); if (tgt >= 0 && tgt !== s) chessTryMove(s, tgt); else chessRender();
  };
  window.addEventListener('pointermove', mv); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
}
