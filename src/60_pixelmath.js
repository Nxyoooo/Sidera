// =====================================================================
//  PixelMath: Tokenizer, Parser (Präzedenz), Closure-Compiler
//  (kommt ohne eval aus – läuft auch unter strikter CSP)
// =====================================================================

const PM_OPS = ['<=', '>=', '==', '!=', '&&', '||', '+', '-', '*', '/', '%', '^', '(', ')', ',', ';', '[', ']', '?', ':', '<', '>', '!', '~', '='];
function pmTokenize(src) {
  const toks = []; let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '/' && src[i + 1] === '/') { while (i < src.length && src[i] !== '\n') i++; continue; }
    if (ch === '/' && src[i + 1] === '*') { const e = src.indexOf('*/', i + 2); i = e < 0 ? src.length : e + 2; continue; }
    if (/[0-9.]/.test(ch) && !(ch === '.' && !/[0-9]/.test(src[i + 1] || ''))) {
      const m = /^(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(src.slice(i));
      toks.push({ t: 'num', v: parseFloat(m[0]), p: i }); i += m[0].length; continue;
    }
    if (/[A-Za-z_$]/.test(ch)) {
      const m = /^[A-Za-z_$][A-Za-z0-9_$]*/.exec(src.slice(i));
      toks.push({ t: 'id', v: m[0], p: i }); i += m[0].length; continue;
    }
    const op = PM_OPS.find(o => src.startsWith(o, i));
    if (!op) throw new Error(`PixelMath: unerwartetes Zeichen „${ch}“ an Position ${i + 1}`);
    toks.push({ t: 'op', v: op, p: i }); i += op.length;
  }
  toks.push({ t: 'eof', p: src.length });
  return toks;
}
function pmParse(src) {
  const T = pmTokenize(src); let k = 0;
  const peek = () => T[k], next = () => T[k++];
  const isOp = v => T[k].t === 'op' && T[k].v === v;
  const expect = v => { if (!isOp(v)) throw new Error(`PixelMath: „${v}“ erwartet bei Position ${T[k].p + 1}`); k++; };
  const bin = (sub, ops) => () => { let a = sub(); while (T[k].t === 'op' && ops.includes(T[k].v)) { const op = next().v; a = { t: 'bin', op, a, b: sub() }; } return a; };
  const primary = () => {
    const tk = next();
    if (tk.t === 'num') return { t: 'num', v: tk.v };
    if (tk.t === 'id') {
      if (isOp('(')) {
        k++; const args = [];
        if (!isOp(')')) { do { args.push(expr()); } while (isOp(',') && ++k); }
        expect(')'); return { t: 'call', name: tk.v, args };
      }
      return { t: 'id', name: tk.v };
    }
    if (tk.t === 'op' && tk.v === '(') { const e = expr(); expect(')'); return e; }
    throw new Error(`PixelMath: unerwartetes Symbol bei Position ${tk.p + 1}`);
  };
  const postfix = () => { let a = primary(); while (isOp('[')) { k++; const ix = expr(); expect(']'); a = { t: 'idx', base: a, index: ix }; } return a; };
  const unary = () => {
    if (T[k].t === 'op' && ['-', '+', '!', '~'].includes(T[k].v)) { const op = next().v; return { t: 'un', op, a: unary() }; }
    return power();
  };
  const power = () => { const a = postfix(); if (isOp('^')) { k++; return { t: 'bin', op: '^', a, b: unary() }; } return a; };
  const mul = bin(unary, ['*', '/', '%']), add = bin(mul, ['+', '-']), rel = bin(add, ['<', '<=', '>', '>=']);
  const eq = bin(rel, ['==', '!=']), and = bin(eq, ['&&']), or = bin(and, ['||']);
  const expr = () => { const c = or(); if (isOp('?')) { k++; const a = expr(); expect(':'); const b = expr(); return { t: 'cond', c, a, b }; } return c; };
  const stmt = () => {
    if (T[k].t === 'id' && T[k + 1].t === 'op' && T[k + 1].v === '=' ) { const name = next().v; k++; return { t: 'assign', name, v: expr() }; }
    return expr();
  };
  const stmts = [];
  while (peek().t !== 'eof') { if (isOp(';')) { k++; continue; } stmts.push(stmt()); if (!isOp(';') && peek().t !== 'eof') throw new Error(`PixelMath: „;“ oder Ende erwartet bei Position ${T[k].p + 1}`); }
  if (!stmts.length) throw new Error('PixelMath: leerer Ausdruck');
  return stmts;
}
function pmParseSymbols(s) { // "k = 0.5, a, b=2"
  const out = [];
  for (const part of String(s || '').split(',')) {
    const t = part.trim(); if (!t) continue;
    const m = /^([A-Za-z_][A-Za-z0-9_]*)\s*(=\s*(.+))?$/.exec(t);
    if (!m) throw new Error(`PixelMath: ungültige Symboldefinition „${t}“`);
    out.push({ name: m[1], init: m[3] !== undefined ? m[3] : null });
  }
  return out;
}
const pmOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k); // „constructor“ usw. sind keine PixelMath-Namen
const PM_F1 = {
  abs: Math.abs, sqrt: x => (x > 0 ? Math.sqrt(x) : 0), exp: Math.exp, ln: x => (x > 0 ? Math.log(x) : -1e30), log: x => (x > 0 ? Math.log10(x) : -1e30),
  log2: x => (x > 0 ? Math.log2(x) : -1e30), lg: x => (x > 0 ? Math.log10(x) : -1e30), sin: Math.sin, cos: Math.cos, tan: Math.tan,
  asin: x => Math.asin(clamp(x, -1, 1)), acos: x => Math.acos(clamp(x, -1, 1)), atan: Math.atan, sinh: Math.sinh, cosh: Math.cosh, tanh: Math.tanh,
  floor: Math.floor, ceil: Math.ceil, round: Math.round, trunc: Math.trunc, frac: x => x - Math.trunc(x), sign: Math.sign
};
const PM_F2 = { pow: (a, b) => Math.pow(a, b), atan2: Math.atan2, mtf: (m, x) => mtf(m, x), bin: (x, t) => (x >= t ? 1 : 0), hypot: Math.hypot, mod: (a, b) => a % b };
const PM_F3 = { clamp: (x, a, b) => clamp(x, a, b), range: (x, a, b) => clamp(x, a, b), rescale: (x, a, b) => (b !== a ? (x - a) / (b - a) : 0), lerp: (a, b, t) => a + (b - a) * t };
const PM_STATS = ['mean', 'med', 'median', 'sdev', 'stdDev', 'mad', 'avgdev', 'avgDev', 'min', 'max', 'modulus', 'noise'];
const PM_COLORF = ['CIEL', 'CIEa', 'CIEb', 'CIEc', 'CIEh', 'CIEX', 'CIEY', 'CIEZ', 'H', 'S', 'V', 'I', 'Lum'];

// Kompiliert eine Anweisungsliste für Kanal c. env: { images: Map, target, w, h, vars: Map name->slot, nc }
function pmCompile(stmts, env, c) {
  const statsCache = env.statsCache || (env.statsCache = new Map());
  const imgOf = name => {
    if (name === '$T' || name === '$target') { if (!env.target) throw new Error('PixelMath: $T benötigt ein Zielbild'); return env.target; }
    return env.images.get(name);
  };
  const chanArr = (img, ci) => img.ch[Math.min(ci, img.nc - 1)];
  const globalStat = (fname, img, ci) => {
    const key = fname + '|' + (img.__pmid || (img.__pmid = Math.random().toString(36).slice(2))) + '|' + ci;
    if (statsCache.has(key)) return statsCache.get(key);
    const a = chanArr(img, ci); let v;
    switch (fname) {
      case 'mean': v = meanStdOf(a)[0]; break;
      case 'med': case 'median': v = medianOf(a); break;
      case 'sdev': case 'stdDev': v = meanStdOf(a)[1]; break;
      case 'mad': v = madOf(a, medianOf(a)); break;
      case 'avgdev': case 'avgDev': v = avgDevOf(a, medianOf(a)); break;
      case 'min': v = minMaxOf(a)[0]; break;
      case 'max': v = minMaxOf(a)[1]; break;
      case 'modulus': { let s = 0; for (let i = 0; i < a.length; i++) s += Math.abs(a[i]); v = s; break; }
      case 'noise': v = noiseSigma(a, img.w, img.h); break;
    }
    statsCache.set(key, v); return v;
  };
  const colorArr = (fname, img) => {
    const key = 'C' + fname + '|' + (img.__pmid || (img.__pmid = Math.random().toString(36).slice(2)));
    if (statsCache.has(key)) return statsCache.get(key);
    const n = img.n, out = new Float32Array(n);
    if (img.nc < 3) out.set(img.ch[0]);
    if (fname === 'CIEL' || fname === 'CIEa' || fname === 'CIEb' || fname === 'CIEc' || fname === 'CIEh') {
      const lab = rgbToLab(img);
      for (let i = 0; i < n; i++) {
        const L = lab.L[i], A = lab.A[i], B = lab.B[i];
        out[i] = fname === 'CIEL' ? L : fname === 'CIEa' ? clamp01(0.5 + A / 2) : fname === 'CIEb' ? clamp01(0.5 + B / 2) : fname === 'CIEc' ? clamp01(Math.hypot(A, B) / 1.5) : ((Math.atan2(B, A) / (2 * Math.PI)) + 1) % 1;
      }
    } else if (img.nc >= 3) {
      const [r, g, b] = img.ch, M = M_RGB2XYZ;
      for (let i = 0; i < n; i++) {
        const R = r[i], G = g[i], Bv = b[i];
        switch (fname) {
          case 'CIEX': out[i] = M[0] * lin(R) + M[1] * lin(G) + M[2] * lin(Bv); break;
          case 'CIEY': out[i] = M[3] * lin(R) + M[4] * lin(G) + M[5] * lin(Bv); break;
          case 'CIEZ': out[i] = M[6] * lin(R) + M[7] * lin(G) + M[8] * lin(Bv); break;
          case 'Lum': out[i] = LUMW[0] * R + LUMW[1] * G + LUMW[2] * Bv; break;
          case 'H': out[i] = rgbToHSV(R, G, Bv)[0]; break;
          case 'S': out[i] = rgbToHSV(R, G, Bv)[1]; break;
          case 'V': out[i] = Math.max(R, G, Bv); break;
          case 'I': out[i] = (R + G + Bv) / 3; break;
        }
      }
    }
    statsCache.set(key, out); return out;
  };
  const constOf = n => (n.t === 'num' ? n.v : n.t === 'un' && n.op === '-' && n.a.t === 'num' ? -n.a.v : null);
  const comp = n => {
    switch (n.t) {
      case 'num': { const v = n.v; return () => v; }
      case 'id': {
        if (env.vars.has(n.name)) { const s = env.vars.get(n.name); return e => e.v[s]; }
        const im = imgOf(n.name);
        if (im) {
          if (env.w && (im.w !== env.w || im.h !== env.h)) throw new Error(`PixelMath: Bild „${n.name}“ hat eine andere Größe (${im.w}×${im.h})`);
          const a = chanArr(im, c); return e => a[e.i];
        }
        if (n.name === 'pi') return () => Math.PI;
        if (n.name === 'e') return () => Math.E;
        if (env.scalars && pmOwn(env.scalars, n.name)) { const v = env.scalars[n.name]; return () => v; }
        throw new Error(`PixelMath: unbekanntes Symbol „${n.name}“ (kein offenes Bild und keine Variable)`);
      }
      case 'idx': {
        if (n.base.t !== 'id') throw new Error('PixelMath: Kanalindex nur für Bilder erlaubt');
        const im = imgOf(n.base.name); if (!im) throw new Error(`PixelMath: unbekanntes Bild „${n.base.name}“`);
        const ci = constOf(n.index); if (ci === null) throw new Error('PixelMath: Kanalindex muss eine Konstante sein');
        if (!Number.isInteger(ci) || ci < 0 || ci >= im.nc) throw new Error(`PixelMath: „${n.base.name}“ hat keinen Kanal ${ci}`);
        const a = im.ch[ci]; return e => a[e.i];
      }
      case 'un': {
        const a = comp(n.a);
        if (n.op === '-') return e => -a(e); if (n.op === '+') return a;
        if (n.op === '!') return e => (a(e) ? 0 : 1);
        return e => 1 - a(e); // ~ Inversion
      }
      case 'bin': {
        const a = comp(n.a), b = comp(n.b);
        switch (n.op) {
          case '+': return e => a(e) + b(e); case '-': return e => a(e) - b(e);
          case '*': return e => a(e) * b(e); case '/': return e => { const d = b(e); return d !== 0 ? a(e) / d : 0; };
          case '%': return e => a(e) % b(e); case '^': return e => Math.pow(a(e), b(e));
          case '<': return e => (a(e) < b(e) ? 1 : 0); case '<=': return e => (a(e) <= b(e) ? 1 : 0);
          case '>': return e => (a(e) > b(e) ? 1 : 0); case '>=': return e => (a(e) >= b(e) ? 1 : 0);
          case '==': return e => (a(e) === b(e) ? 1 : 0); case '!=': return e => (a(e) !== b(e) ? 1 : 0);
          case '&&': return e => (a(e) && b(e) ? 1 : 0); case '||': return e => (a(e) || b(e) ? 1 : 0);
        }
        break;
      }
      case 'cond': { const cc = comp(n.c), a = comp(n.a), b = comp(n.b); return e => (cc(e) ? a(e) : b(e)); }
      case 'assign': {
        if (!env.vars.has(n.name)) env.vars.set(n.name, env.vars.size);
        const s = env.vars.get(n.name), v = comp(n.v); return e => (e.v[s] = v(e));
      }
      case 'call': {
        const nm = n.name, A = n.args, na = A.length;
        if (nm === 'iif' || nm === 'iff') { if (na !== 3) throw new Error('PixelMath: iif(Bedingung, a, b) erwartet 3 Argumente'); const cc = comp(A[0]), a = comp(A[1]), b = comp(A[2]); return e => (cc(e) ? a(e) : b(e)); }
        if (PM_STATS.includes(nm) && na === 1 && (A[0].t === 'id' || A[0].t === 'idx')) {
          const nmImg = A[0].t === 'id' ? A[0].name : A[0].base.name, im = imgOf(nmImg);
          if (im) { const ci = A[0].t === 'idx' ? constOf(A[0].index) : c; const v = globalStat(nm, im, ci); return () => v; }
        }
        if (PM_COLORF.includes(nm) && na === 1 && A[0].t === 'id') {
          const im = imgOf(A[0].name); if (!im) throw new Error(`PixelMath: ${nm}() benötigt ein Bild`);
          const arr = colorArr(nm, im); return e => arr[e.i];
        }
        if (nm === 'x' && !na) return e => e.x; if (nm === 'y' && !na) return e => e.y;
        if ((nm === 'w' || nm === 'width') && !na) { const v = env.w; return () => v; }
        if ((nm === 'h' || nm === 'height') && !na) { const v = env.h; return () => v; }
        if ((nm === 'n' || nm === 'nc') && !na) { const v = env.nc; return () => v; }
        if (nm === 'c' && !na) { const v = c; return () => v; }
        if (nm === 'pi' && !na) return () => Math.PI; if (nm === 'e' && !na) return () => Math.E;
        if (nm === 'random' && !na) { const r = env.rng; return () => r(); }
        if (nm === 'gauss' && !na) { const g = env.gauss; return () => g(); }
        if (pmOwn(PM_F1, nm)) { if (na !== 1) throw new Error(`PixelMath: ${nm}() erwartet 1 Argument`); const f = PM_F1[nm], a = comp(A[0]); return e => f(a(e)); }
        if (pmOwn(PM_F2, nm)) { if (na !== 2) throw new Error(`PixelMath: ${nm}() erwartet 2 Argumente`); const f = PM_F2[nm], a = comp(A[0]), b = comp(A[1]); return e => f(a(e), b(e)); }
        if (pmOwn(PM_F3, nm)) { if (na !== 3) throw new Error(`PixelMath: ${nm}() erwartet 3 Argumente`); const f = PM_F3[nm], a = comp(A[0]), b = comp(A[1]), d = comp(A[2]); return e => f(a(e), b(e), d(e)); }
        if (['min', 'max', 'mean', 'avg', 'med', 'median'].includes(nm)) {
          if (na < 1) throw new Error(`PixelMath: ${nm}() benötigt Argumente`);
          const fs = A.map(comp);
          if (nm === 'min') return e => { let m = Infinity; for (const f of fs) { const v = f(e); if (v < m) m = v; } return m; };
          if (nm === 'max') return e => { let m = -Infinity; for (const f of fs) { const v = f(e); if (v > m) m = v; } return m; };
          if (nm === 'mean' || nm === 'avg') return e => { let s = 0; for (const f of fs) s += f(e); return s / fs.length; };
          const buf = new Float64Array(fs.length);
          return e => { for (let i = 0; i < fs.length; i++) buf[i] = fs[i](e); buf.sort(); const m = buf.length >> 1; return buf.length & 1 ? buf[m] : 0.5 * (buf[m - 1] + buf[m]); };
        }
        throw new Error(`PixelMath: unbekannte Funktion „${nm}()“`);
      }
    }
    throw new Error('PixelMath: interner Fehler');
  };
  const fns = stmts.map(comp), last = fns.length - 1;
  if (!last) return fns[0];
  return e => { for (let s = 0; s < last; s++) fns[s](e); return fns[last](e); };
}
// Führt PixelMath aus. opts: { exprs: [K] oder [R,G,B], symbols, images: Map, target: Img|null, w, h, nc, rescale, truncate }
async function runPixelMath(opts, job = NOJOB) {
  const target = opts.target || null, w = opts.w || (target && target.w), h = opts.h || (target && target.h);
  if (!w || !h) throw new Error('PixelMath: Bildgröße unbekannt');
  const nc = opts.nc || (target ? target.nc : 1);
  const exprs = opts.exprs.map(s => String(s || '').trim());
  const rng = mulberry32(12345), env = { images: opts.images || new Map(), target, w, h, nc, vars: new Map(), rng, gauss: makeGauss(rng), statsCache: new Map() };
  const syms = pmParseSymbols(opts.symbols);
  for (const s of syms) env.vars.set(s.name, env.vars.size);
  const parsed = exprs.map((s, i) => (s ? pmParse(s) : (i > 0 ? null : (() => { throw new Error('PixelMath: Ausdruck fehlt'); })())));
  const initFns = syms.map(s => (s.init !== null ? pmCompile(pmParse(s.init), env, 0) : null));
  const out = new Img(w, h, nc);
  for (let c = 0; c < nc; c++) {
    const ast = parsed[Math.min(c, parsed.length - 1)] || parsed[0];
    const f = pmCompile(ast, env, c), d = out.ch[c];
    const e = { i: 0, x: 0, y: 0, v: new Float64Array(Math.max(1, env.vars.size + 16)) };
    for (let y = 0; y < h; y++) {
      e.y = y;
      for (let x = 0; x < w; x++) {
        e.x = x; e.i = y * w + x;
        for (let s = 0; s < initFns.length; s++) if (initFns[s]) e.v[s] = initFns[s](e);
        d[e.i] = f(e);
      }
      if ((y & 31) === 0) await job.step((c + y / h) / nc);
    }
  }
  for (const d of out.ch) for (let i = 0; i < d.length; i++) { const v = d[i]; if (!(v === v) || v === Infinity || v === -Infinity) d[i] = 0; }
  if (opts.rescale) {
    let mn = Infinity, mx = -Infinity; for (const d of out.ch) { const m = minMaxOf(d); mn = Math.min(mn, m[0]); mx = Math.max(mx, m[1]); }
    if (mx > mn) for (const d of out.ch) for (let i = 0; i < d.length; i++) d[i] = (d[i] - mn) / (mx - mn);
  } else if (opts.truncate !== false) out.clamp01();
  return out;
}
// Skalare Auswertung (z. B. Gewichtungsformeln im SubframeSelector)
function evalScalarExpr(expr, scalars) {
  const env = { images: new Map(), target: null, w: 0, h: 0, nc: 1, vars: new Map(), scalars, rng: mulberry32(1), gauss: () => 0 };
  const f = pmCompile(pmParse(expr), env, 0);
  return f({ i: 0, x: 0, y: 0, v: new Float64Array(env.vars.size + 16) });
}
