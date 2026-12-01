// =====================================================================
//  Schach: regelkonforme Zuggenerierung (0x88), FEN, SAN, Mattsuche und
//  eine kleine Alpha-Beta-Suche – Grundlage für die Schachrätsel
// =====================================================================
const Chess = (() => {
  const P = 1, N = 2, B = 3, R = 4, Q = 5, K = 6, BLACK = 8;
  const N_OFF = [-33, -31, -18, -14, 14, 18, 31, 33], K_OFF = [-17, -16, -15, -1, 1, 15, 16, 17];
  const B_OFF = [-17, -15, 15, 17], R_OFF = [-16, -1, 1, 16];
  // Feld = Reihe * 16 + Linie, Reihe 0 = 8. Reihe (wie in der FEN)
  const sqName = s => 'abcdefgh'[s & 7] + (8 - (s >> 4));
  const sqOf = n => (8 - +n[1]) * 16 + 'abcdefgh'.indexOf(n[0]);
  const onBoard = s => !(s & 0x88);
  // Rochaderechte: 1 = weiß kurz, 2 = weiß lang, 4 = schwarz kurz, 8 = schwarz lang
  const CMASK = new Uint8Array(128).fill(15);
  CMASK[sqOf('e1')] = 15 & ~3; CMASK[sqOf('h1')] = 15 & ~1; CMASK[sqOf('a1')] = 15 & ~2;
  CMASK[sqOf('e8')] = 15 & ~12; CMASK[sqOf('h8')] = 15 & ~4; CMASK[sqOf('a8')] = 15 & ~8;
  // Zobrist-Schlüssel (zwei 26-Bit-Hälften → sicher als JS-Zahl kombinierbar)
  let seed = 0x9E3779B9;
  const rnd = () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) & 0x3FFFFFF; };
  const ZP = Array.from({ length: 16 }, () => Array.from({ length: 128 }, () => [rnd(), rnd()]));
  const ZS = [rnd(), rnd()], ZC = Array.from({ length: 16 }, () => [rnd(), rnd()]), ZE = Array.from({ length: 8 }, () => [rnd(), rnd()]);
  const VAL = [0, 100, 320, 330, 500, 900, 20000];
  // Figurentabellen aus weißer Sicht (Index 0 = a8 … 63 = h1)
  const PST = {
    1: [0, 0, 0, 0, 0, 0, 0, 0, 60, 60, 60, 60, 60, 60, 60, 60, 20, 20, 25, 35, 35, 25, 20, 20, 8, 8, 12, 25, 25, 12, 8, 8, 0, 0, 5, 20, 20, 5, 0, 0, 4, -4, -8, 2, 2, -8, -4, 4, 4, 8, 8, -18, -18, 8, 8, 4, 0, 0, 0, 0, 0, 0, 0, 0],
    2: [-45, -35, -25, -25, -25, -25, -35, -45, -35, -15, 0, 3, 3, 0, -15, -35, -25, 3, 12, 16, 16, 12, 3, -25, -25, 5, 16, 22, 22, 16, 5, -25, -25, 0, 14, 20, 20, 14, 0, -25, -25, 5, 10, 14, 14, 10, 5, -25, -35, -15, 0, 5, 5, 0, -15, -35, -45, -30, -25, -25, -25, -25, -30, -45],
    3: [-18, -10, -10, -10, -10, -10, -10, -18, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 6, 10, 10, 6, 0, -10, -10, 5, 6, 10, 10, 6, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 6, 0, 0, 0, 0, 6, -10, -18, -10, -12, -10, -10, -12, -10, -18],
    4: [0, 0, 0, 0, 0, 0, 0, 0, 6, 12, 12, 12, 12, 12, 12, 6, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 3, 7, 7, 3, 0, 0],
    5: [-18, -10, -10, -5, -5, -10, -10, -18, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, -5, 0, 5, 5, 5, 5, 0, -5, -10, 3, 5, 5, 5, 5, 0, -10, -10, 0, 3, 0, 0, 0, 0, -10, -18, -10, -10, -5, -5, -10, -10, -18],
    6: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 15, 15, 0, -5, -5, 0, 15, 15, 15, 28, 10, 0, 0, 10, 28, 15]
  };
  const KEND = [-40, -25, -15, -10, -10, -15, -25, -40, -25, -10, 0, 5, 5, 0, -10, -25, -15, 0, 15, 22, 22, 15, 0, -15, -10, 5, 22, 28, 28, 22, 5, -10, -10, 5, 22, 28, 28, 22, 5, -10, -15, 0, 15, 22, 22, 15, 0, -15, -25, -10, 0, 5, 5, 0, -10, -25, -40, -25, -15, -10, -10, -15, -25, -40];
  const pst = (pc, s) => { const t = pc & 7, i = (s >> 4) * 8 + (s & 7), j = pc & BLACK ? 56 - (i & 56) + (i & 7) : i; return PST[t][j]; };
  const MATE = 100000;
  const mFrom = m => m & 127, mTo = m => (m >> 7) & 127, mPromo = m => (m >> 14) & 7, mFlag = m => m >> 17;
  const F_CAP = 1, F_EP = 2, F_CASTLE = 4, F_DOUBLE = 8;
  const mk = (f, t, promo = 0, flag = 0) => f | (t << 7) | (promo << 14) | (flag << 17);

  class Pos {
    constructor(fen) { this.b = new Int8Array(128); this.side = 0; this.cast = 0; this.ep = -1; this.half = 0; this.full = 1; this.kings = [0, 0]; this.stack = []; this.keys = []; this.h1 = 0; this.h2 = 0; this.load(fen || 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'); }
    load(fen) {
      const [pl, sd, cs, ep, hm, fm] = fen.trim().split(/\s+/); this.b.fill(0); let r = 0, f = 0;
      for (const c of pl) {
        if (c === '/') { r++; f = 0; continue; }
        if (c >= '1' && c <= '8') { f += +c; continue; }
        const t = 'pnbrqk'.indexOf(c.toLowerCase()) + 1; if (!t || r > 7 || f > 7) throw new Error('FEN ungültig');
        const pc = t | (c === c.toLowerCase() ? BLACK : 0), s = r * 16 + f; this.b[s] = pc; if (t === K) this.kings[pc & BLACK ? 1 : 0] = s; f++;
      }
      this.side = sd === 'b' ? 1 : 0; this.cast = 0;
      for (const c of cs || '-') this.cast |= c === 'K' ? 1 : c === 'Q' ? 2 : c === 'k' ? 4 : c === 'q' ? 8 : 0;
      this.ep = ep && ep !== '-' ? sqOf(ep) : -1; this.half = +hm || 0; this.full = +fm || 1; this.stack = []; this.keys = [];
      this.rehash(); return this;
    }
    rehash() {
      let a = 0, c = 0;
      for (let s = 0; s < 128; s++) if (onBoard(s) && this.b[s]) { a ^= ZP[this.b[s]][s][0]; c ^= ZP[this.b[s]][s][1]; }
      if (this.side) { a ^= ZS[0]; c ^= ZS[1]; } a ^= ZC[this.cast][0]; c ^= ZC[this.cast][1];
      if (this.ep >= 0) { a ^= ZE[this.ep & 7][0]; c ^= ZE[this.ep & 7][1]; }
      this.h1 = a; this.h2 = c;
    }
    get key() { return this.h1 * 67108864 + this.h2; }
    fen() {
      let s = '';
      for (let r = 0; r < 8; r++) {
        let e = 0;
        for (let f = 0; f < 8; f++) { const pc = this.b[r * 16 + f]; if (!pc) { e++; continue; } if (e) { s += e; e = 0; } const ch = ' pnbrqk'[pc & 7]; s += pc & BLACK ? ch : ch.toUpperCase(); }
        if (e) s += e; if (r < 7) s += '/';
      }
      let c = (this.cast & 1 ? 'K' : '') + (this.cast & 2 ? 'Q' : '') + (this.cast & 4 ? 'k' : '') + (this.cast & 8 ? 'q' : '');
      return `${s} ${this.side ? 'b' : 'w'} ${c || '-'} ${this.ep >= 0 ? sqName(this.ep) : '-'} ${this.half} ${this.full}`;
    }
    attacked(s, by) {
      const b = this.b, col = by ? BLACK : 0;
      if (by) { if (onBoard(s - 15) && b[s - 15] === (P | BLACK)) return true; if (onBoard(s - 17) && b[s - 17] === (P | BLACK)) return true; }
      else { if (onBoard(s + 15) && b[s + 15] === P) return true; if (onBoard(s + 17) && b[s + 17] === P) return true; }
      for (const o of N_OFF) { const t = s + o; if (onBoard(t) && b[t] === (N | col)) return true; }
      for (const o of K_OFF) { const t = s + o; if (onBoard(t) && b[t] === (K | col)) return true; }
      for (const o of B_OFF) for (let t = s + o; onBoard(t); t += o) { const pc = b[t]; if (pc) { if ((pc & BLACK) === col && ((pc & 7) === B || (pc & 7) === Q)) return true; break; } }
      for (const o of R_OFF) for (let t = s + o; onBoard(t); t += o) { const pc = b[t]; if (pc) { if ((pc & BLACK) === col && ((pc & 7) === R || (pc & 7) === Q)) return true; break; } }
      return false;
    }
    inCheck(side = this.side) { return this.attacked(this.kings[side], side ^ 1); }
    pseudo(out, capsOnly = false) {
      const b = this.b, us = this.side, col = us ? BLACK : 0;
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) { s += 7; continue; }
        const pc = b[s]; if (!pc || (pc & BLACK) !== col) continue;
        const t = pc & 7;
        if (t === P) {
          const dir = us ? 16 : -16, row = s >> 4, last = us ? 7 : 0, start = us ? 1 : 6, to = s + dir;
          const push = (f, d, flag) => { if ((d >> 4) === last) { for (const pr of [Q, R, B, N]) out.push(mk(f, d, pr, flag)); } else out.push(mk(f, d, 0, flag)); };
          if (onBoard(to) && !b[to]) {
            if (!capsOnly || (to >> 4) === last) push(s, to, 0);
            if (!capsOnly && row === start && !b[to + dir]) out.push(mk(s, to + dir, 0, F_DOUBLE));
          }
          for (const d of [to - 1, to + 1]) {
            if (!onBoard(d)) continue;
            if (b[d] && (b[d] & BLACK) !== col) push(s, d, F_CAP);
            else if (d === this.ep) out.push(mk(s, d, 0, F_CAP | F_EP));
          }
          continue;
        }
        if (t === N || t === K) {
          for (const o of t === N ? N_OFF : K_OFF) { const d = s + o; if (!onBoard(d)) continue; const q = b[d]; if (!q) { if (!capsOnly) out.push(mk(s, d)); } else if ((q & BLACK) !== col) out.push(mk(s, d, 0, F_CAP)); }
          if (t === K && !capsOnly) {
            const r0 = us ? 0 : 112, them = us ^ 1;
            if (this.cast & (us ? 4 : 1) && !b[r0 + 5] && !b[r0 + 6] && b[r0 + 7] === (R | col) && !this.attacked(r0 + 4, them) && !this.attacked(r0 + 5, them)) out.push(mk(r0 + 4, r0 + 6, 0, F_CASTLE));
            if (this.cast & (us ? 8 : 2) && !b[r0 + 3] && !b[r0 + 2] && !b[r0 + 1] && b[r0] === (R | col) && !this.attacked(r0 + 4, them) && !this.attacked(r0 + 3, them)) out.push(mk(r0 + 4, r0 + 2, 0, F_CASTLE));
          }
          continue;
        }
        const offs = t === B ? B_OFF : t === R ? R_OFF : K_OFF;
        for (const o of offs) for (let d = s + o; onBoard(d); d += o) { const q = b[d]; if (!q) { if (!capsOnly) out.push(mk(s, d)); continue; } if ((q & BLACK) !== col) out.push(mk(s, d, 0, F_CAP)); break; }
      }
      return out;
    }
    xorP(pc, s) { this.h1 ^= ZP[pc][s][0]; this.h2 ^= ZP[pc][s][1]; }
    make(m) {
      const b = this.b, f = mFrom(m), t = mTo(m), fl = mFlag(m), pc = b[f], us = this.side;
      let cap = b[t], capSq = t;
      if (fl & F_EP) { capSq = t + (us ? -16 : 16); cap = b[capSq]; }
      this.stack.push([m, cap, this.cast, this.ep, this.half, this.h1, this.h2]); this.keys.push(this.key);
      if (cap) { this.xorP(cap, capSq); b[capSq] = 0; }
      this.xorP(pc, f); b[f] = 0;
      const np = mPromo(m) ? (mPromo(m) | (pc & BLACK)) : pc; b[t] = np; this.xorP(np, t);
      if (fl & F_CASTLE) { const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1, rk = b[rf]; this.xorP(rk, rf); b[rf] = 0; b[rt] = rk; this.xorP(rk, rt); }
      if ((pc & 7) === K) this.kings[us] = t;
      this.h1 ^= ZC[this.cast][0]; this.h2 ^= ZC[this.cast][1]; this.cast &= CMASK[f] & CMASK[t]; this.h1 ^= ZC[this.cast][0]; this.h2 ^= ZC[this.cast][1];
      if (this.ep >= 0) { this.h1 ^= ZE[this.ep & 7][0]; this.h2 ^= ZE[this.ep & 7][1]; }
      this.ep = fl & F_DOUBLE ? (f + t) >> 1 : -1;
      if (this.ep >= 0) { this.h1 ^= ZE[this.ep & 7][0]; this.h2 ^= ZE[this.ep & 7][1]; }
      this.half = cap || (pc & 7) === P ? 0 : this.half + 1; if (us) this.full++;
      this.side ^= 1; this.h1 ^= ZS[0]; this.h2 ^= ZS[1];
    }
    unmake() {
      const [m, cap, cast, ep, half, h1, h2] = this.stack.pop(); this.keys.pop();
      const b = this.b, f = mFrom(m), t = mTo(m), fl = mFlag(m);
      this.side ^= 1; const us = this.side; if (us) this.full--;
      const pc = b[t], orig = mPromo(m) ? (P | (pc & BLACK)) : pc;
      b[f] = orig; b[t] = 0;
      if (fl & F_EP) b[t + (us ? -16 : 16)] = cap; else b[t] = cap;
      if (fl & F_CASTLE) { const rf = t > f ? t + 1 : t - 2, rt = t > f ? t - 1 : t + 1; b[rf] = b[rt]; b[rt] = 0; }
      if ((orig & 7) === K) this.kings[us] = f;
      this.cast = cast; this.ep = ep; this.half = half; this.h1 = h1; this.h2 = h2;
    }
    legal(capsOnly = false) {
      const out = [], ps = this.pseudo([], capsOnly), us = this.side;
      for (const m of ps) { this.make(m); if (!this.attacked(this.kings[us], us ^ 1)) out.push(m); this.unmake(); }
      return out;
    }
    hasLegal() { const ps = this.pseudo([]), us = this.side; for (const m of ps) { this.make(m); const ok = !this.attacked(this.kings[us], us ^ 1); this.unmake(); if (ok) return true; } return false; }
    givesCheck(m) { this.make(m); const c = this.inCheck(); this.unmake(); return c; }
    isMate() { return this.inCheck() && !this.hasLegal(); }
    repeated() { const k = this.key; let n = 0; for (let i = this.keys.length - 2, lim = Math.max(0, this.keys.length - this.half - 1); i >= lim; i -= 2) if (this.keys[i] === k && ++n >= 1) return true; return false; }
    insufficient() {
      let minor = 0;
      for (let s = 0; s < 128; s++) { if (s & 0x88) { s += 7; continue; } const t = this.b[s] & 7; if (!t || t === K) continue; if (t === B || t === N) { if (++minor > 1) return false; } else return false; }
      return true;
    }
    status() { const any = this.hasLegal(); if (!any) return this.inCheck() ? 'mate' : 'stalemate'; if (this.half >= 100) return 'fifty'; if (this.insufficient()) return 'material'; return 'play'; }
    // ---------- Notation ----------
    uci(m) { return sqName(mFrom(m)) + sqName(mTo(m)) + (mPromo(m) ? ' pnbrq'[mPromo(m)] : ''); }
    fromUci(u) { const f = sqOf(u.slice(0, 2)), t = sqOf(u.slice(2, 4)), pr = u[4] ? 'pnbrq'.indexOf(u[4]) : 0; return this.legal().find(m => mFrom(m) === f && mTo(m) === t && mPromo(m) === pr) || 0; }
    san(m, L = 'KQRBN') {
      const f = mFrom(m), t = mTo(m), pc = this.b[f], ty = pc & 7, fl = mFlag(m);
      let s;
      if (fl & F_CASTLE) s = t > f ? 'O-O' : 'O-O-O';
      else {
        const LL = Array.isArray(L) ? L : L.split(''), idx = t2 => [0, 0, 4, 3, 2, 1, 0][t2];
        s = ty === P ? '' : LL[idx(ty)];
        if (ty === P) { if (fl & F_CAP) s = 'abcdefgh'[f & 7]; }
        else {
          const others = this.legal().filter(o => o !== m && mTo(o) === t && (this.b[mFrom(o)] & 7) === ty);
          if (others.length) {
            const sameFile = others.some(o => (mFrom(o) & 7) === (f & 7)), sameRank = others.some(o => (mFrom(o) >> 4) === (f >> 4));
            s += !sameFile ? 'abcdefgh'[f & 7] : !sameRank ? String(8 - (f >> 4)) : sqName(f);
          }
        }
        if (fl & F_CAP) s += 'x';
        s += sqName(t);
        if (mPromo(m)) s += '=' + LL[idx(mPromo(m))];
      }
      this.make(m); const ch = this.inCheck(), mate = ch && !this.hasLegal(); this.unmake();
      return s + (mate ? '#' : ch ? '+' : '');
    }
    // ---------- Bewertung ----------
    evaluate() {
      let mg = 0, ph = 0; const b = this.b;
      for (let s = 0; s < 128; s++) {
        if (s & 0x88) { s += 7; continue; }
        const pc = b[s]; if (!pc) continue; const t = pc & 7, sg = pc & BLACK ? -1 : 1;
        if (t !== K) { mg += sg * (VAL[t] + pst(pc, s)); if (t !== P) ph += t === Q ? 4 : t === R ? 2 : 1; }
      }
      const eg = ph <= 6;
      for (const side of [0, 1]) { const s = this.kings[side], i = (s >> 4) * 8 + (s & 7), j = side ? 56 - (i & 56) + (i & 7) : i; mg += (side ? -1 : 1) * (eg ? KEND[i] : PST[6][j]); }
      return this.side ? -mg : mg;
    }
  }

  // ---------- Suche (Alpha-Beta mit Ruhesuche, Transpositionstabelle) ----------
  class Searcher {
    constructor(pos) { this.p = pos; this.tt = new Map(); this.nodes = 0; this.killers = []; this.limit = Infinity; }
    order(ms, ttm, ply) {
      const b = this.p.b, k = this.killers[ply] || [];
      return ms.map(m => {
        let sc = 0; if (m === ttm) sc = 1e7;
        else if (mFlag(m) & F_CAP) sc = 1e6 + 10 * VAL[(mFlag(m) & F_EP) ? P : b[mTo(m)] & 7] - VAL[b[mFrom(m)] & 7];
        else if (mPromo(m)) sc = 9e5 + VAL[mPromo(m)];
        else if (m === k[0] || m === k[1]) sc = 8e5;
        return [sc, m];
      }).sort((a, c) => c[0] - a[0]).map(x => x[1]);
    }
    qs(alpha, beta, ply) {
      const p = this.p; this.nodes++;
      if (this.nodes > this.limit) throw new Error('limit');
      const chk = p.inCheck();
      if (!chk) { const sp = p.evaluate(); if (sp >= beta) return sp; if (sp > alpha) alpha = sp; if (ply > 24) return sp; }
      const ms = chk ? p.legal() : p.legal(true);
      if (chk && !ms.length) return -MATE + ply;
      for (const m of this.order(ms, 0, ply)) {
        p.make(m); const sc = -this.qs(-beta, -alpha, ply + 1); p.unmake();
        if (sc >= beta) return sc; if (sc > alpha) alpha = sc;
      }
      return alpha;
    }
    search(depth, alpha, beta, ply) {
      const p = this.p;
      if (ply && (p.half >= 100 || p.repeated())) return 0;
      const chk = p.inCheck(); if (chk) depth++;
      if (depth <= 0) return this.qs(alpha, beta, ply);
      this.nodes++; if (this.nodes > this.limit) throw new Error('limit');
      const key = p.key, e = this.tt.get(key); let ttm = 0;
      if (e) { ttm = e.m; if (e.d >= depth && ply) { if (e.f === 0) return e.s; if (e.f === 1 && e.s >= beta) return e.s; if (e.f === 2 && e.s <= alpha) return e.s; } }
      const ms = p.legal(); if (!ms.length) return chk ? -MATE + ply : 0;
      const a0 = alpha; let best = -Infinity, bm = 0;
      for (const m of this.order(ms, ttm, ply)) {
        p.make(m); const sc = -this.search(depth - 1, -beta, -alpha, ply + 1); p.unmake();
        if (sc > best) { best = sc; bm = m; }
        if (sc > alpha) alpha = sc;
        if (alpha >= beta) { if (!(mFlag(m) & F_CAP)) { const k = this.killers[ply] || (this.killers[ply] = [0, 0]); if (k[0] !== m) { k[1] = k[0]; k[0] = m; } } break; }
      }
      this.tt.set(key, { d: depth, s: best, f: best <= a0 ? 2 : best >= beta ? 1 : 0, m: bm });
      if (this.tt.size > 400000) this.tt.clear();
      return best;
    }
    // Bewertung aller Züge (für Rätsel: bester vs. zweitbester Zug)
    multi(depth) {
      const p = this.p, res = [];
      for (const m of this.order(p.legal(), 0, 0)) { p.make(m); let sc; try { sc = -this.search(depth - 1, -MATE - 1, MATE + 1, 1); } finally { p.unmake(); } res.push([sc, m]); }
      return res.sort((a, b) => b[0] - a[0]);
    }
    best(depth) { let bm = 0, bs = -Infinity; for (let d = 1; d <= depth; d++) { const r = this.multi(d); bs = r[0][0]; bm = r[0][1]; } return [bs, bm]; }
  }

  // ---------- Mattsuche: kann die Seite am Zug in höchstens n Zügen erzwungen mattsetzen? ----------
  function canMate(p, n, tt = new Map()) {
    const key = p.key; let e = tt.get(key); if (e && e[n] !== undefined) return e[n];
    const us = p.side; let ok = false;
    const ms = p.pseudo([]);
    // Schachgebote zuerst
    const scored = ms.map(m => { p.make(m); const legal = !p.attacked(p.kings[us], us ^ 1), chk = legal && p.inCheck(); p.unmake(); return [legal ? (chk ? 2 : 1) : 0, m]; }).filter(x => x[0]).sort((a, b) => b[0] - a[0]);
    for (const [ch, m] of scored) {
      if (n === 1 && ch < 2) break;
      p.make(m);
      let win;
      if (!p.hasLegal()) win = p.inCheck();
      else win = n > 1 && allLose(p, n - 1, tt);
      p.unmake();
      if (win) { ok = true; break; }
    }
    if (!e) tt.set(key, e = []); e[n] = ok; return ok;
  }
  function allLose(p, k, tt) {
    for (const r of p.legal()) { p.make(r); const ok = canMate(p, k, tt); p.unmake(); if (!ok) return false; }
    return true;
  }
  // Kürzeste Mattdistanz (1..nmax) oder 0
  function mateDistance(p, nmax, tt = new Map()) { for (let n = 1; n <= nmax; n++) if (canMate(p, n, tt)) return n; return 0; }
  // Alle Züge, die in höchstens n Zügen mattsetzen
  function matingMoves(p, n, tt = new Map()) {
    const out = [];
    for (const m of p.legal()) { p.make(m); const ok = !p.hasLegal() ? p.inCheck() : n > 1 && allLose(p, n - 1, tt); p.unmake(); if (ok) out.push(m); }
    return out;
  }

  return { Pos, Searcher, canMate, allLose, mateDistance, matingMoves, sqName, sqOf, mFrom, mTo, mPromo, mFlag, MATE, P, N, B, R, Q, K, BLACK, F_CAP, F_CASTLE, F_EP };
})();
if (typeof module !== 'undefined') module.exports = Chess;
