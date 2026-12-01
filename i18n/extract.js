// Sammelt sichtbare deutsche Texte per AST (acorn) und ordnet sie Stufen zu.
const fs = require('fs'), acorn = require('/opt/node-tools/node_modules/acorn/dist/acorn.js');
const SRC = require('path').join(__dirname, '..', 'src') + '/';
const files = fs.readdirSync(SRC).filter(f => f.endsWith('.js') && f !== '87_ai_weights.js' && !f.startsWith('88_')).sort();
const keys = new Map();
const PCALL = /^p(Num|Int|Bool|Sel|View|Views|Text|Expr|Info)$/;
const UIKEYS = new Set(['label', 'text', 'title', 'aria-label', 'placeholder', 'desc', 'html']);
const MSG = new Set(['toast', 'log', 'confirmModal', 'promptModal', 'openModal', 'setBusy', 'showBusy', 'step', 'contextMenu']);
const procIds = new Set();
function isCode(s) {
  const x = s.trim();
  if (!/[A-Za-zÄÖÜäöüß]{2}/.test(x)) return true;
  if (/^[#.\[]|^data-|^--|^https?:|^(text|image|application)\/|^sidera|\.(js|png|json)$/.test(x)) return true;
  if (/^[a-z][A-Za-z0-9_]*$/.test(x)) return true;                 // Bezeichner
  if (/^[A-Z][a-z0-9]+(?:[A-Z][a-z0-9]*)+$/.test(x) && !/ /.test(x)) return true; // CamelCase (Prozessnamen)
  if (/^\d+(px|%)?$/.test(x) || /^[\d.]+ ?[a-z]+$/.test(x) && x.length < 6) return true;
  if (/^(rgba?|#|\d+px|600 |700 |bold )/.test(x)) return true;
  return false;
}
function germanish(s) { return /[äöüßÄÖÜ„“–…→]/.test(s) || /\b(der|die|das|und|oder|mit|für|ein|eine|einen|nicht|von|zu|im|auf|bei|als|aus|alle|neu|neue|kein|keine|wird|werden|ist|sind|bitte|zuerst|Bild|Bilder|Maske|Sterne?|Kanal|Kanäle|Wert|Rauschen|Hintergrund|Vorschau|Datei|Fenster|Prozess|Verlauf|Einstellungen)\b/.test(s); }
function add(s, tier, ctx, file, force) {
  s = s.trim(); if (!s || (!force && (isCode(s) || procIds.has(s)))) return;
  const e = keys.get(s);
  if (e) { e.tier = Math.min(e.tier, tier); return; }
  keys.set(s, { tier, ctx, file });
}
// Prozess-IDs vorab sammeln (werden nicht übersetzt)
for (const f of files) for (const m of fs.readFileSync(SRC + f, 'utf8').matchAll(/\bid:\s*'([A-Za-z0-9_]+)'/g)) procIds.add(m[1]);
for (const f of files) {
  const code = fs.readFileSync(SRC + f, 'utf8');
  let ast; try { ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true }); } catch (e) { console.error('Parserfehler', f, e.message); continue; }
  const walk = (node, parent, pkey) => {
    if (!node || typeof node.type !== 'string') return;
    let str = null;
    if (node.type === 'Literal' && typeof node.value === 'string') str = node.value;
    if (node.type === 'TemplateLiteral' && node.expressions.length === 0) str = node.quasis[0].value.cooked;
    if (str !== null) {
      let ctx = 'other', tier = 3;
      if (parent && parent.type === 'Property' && pkey === 'value') { const k = parent.key.name || parent.key.value; ctx = 'prop:' + k; }
      if (parent && (parent.type === 'CallExpression' || parent.type === 'NewExpression')) {
        const c = parent.callee, name = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' ? (c.property.name || '') : '';
        ctx = 'call:' + name + ':' + parent.arguments.indexOf(node);
      }
      if (parent && parent.type === 'ArrayExpression' && parent.elements.length === 2 && parent.elements[1] === node && parent.elements[0] && parent.elements[0].type === 'Literal') ctx = 'option';
      const words = str.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length;
      if (/^call:p(Num|Int|Bool|Sel|View|Views|Text|Expr|Info):1$/.test(ctx) || ctx === 'option') tier = 2;
      else if (ctx === 'prop:desc' || /^call:Error/.test(ctx) || /^call:log:0$/.test(ctx) || words > 14 || /<(p|h4|div|table|ul)\b/.test(str)) tier = 3;
      else tier = 1;
      if (/^call:(t|i18nLookup|tHtml):0$/.test(ctx)) { add(str.startsWith('\n') ? str.trim() : str, words > 14 || /<(p|h4|div)\b/.test(str) ? 3 : 1, ctx, f, true); return; }
      const uiCtx = /^prop:(label|text|title|aria-label|placeholder|desc|html|summary)$/.test(ctx) || /^call:(toast|log|confirmModal|promptModal|openModal|setBusy|showBusy|step|Error|p\w+|el|B|svgLabel|tabMenu|tr|t):[0-9]$/.test(ctx) || ctx === 'option';
      if ((uiCtx && !isCode(str)) || (germanish(str) && !isCode(str))) add(str, tier, ctx, f);
      return;
    }
    for (const k of Object.keys(node)) {
      if (k === 'loc' || k === 'start' || k === 'end') continue;
      const v = node[k];
      if (Array.isArray(v)) v.forEach(ch => walk(ch, node, k)); else if (v && typeof v.type === 'string') walk(v, node, k);
    }
  };
  walk(ast, null, null);
}
const t = fs.readFileSync(SRC + 'template.html', 'utf8'), body = t.slice(t.indexOf('<body>'));
for (const m of body.matchAll(/>([^<>{}]*[A-Za-zÄÖÜäöüß][^<>{}]*)</g)) add(m[1], 1, 'html', 'template.html');
for (const m of body.matchAll(/(?:title|aria-label|placeholder)="([^"]+)"/g)) add(m[1], 1, 'html-attr', 'template.html');
const out = [...keys.entries()].map(([de, v], i) => ({ id: i.toString(36), de, tier: v.tier, ctx: v.ctx, file: v.file }));
fs.writeFileSync(require('path').join(__dirname, 'keys.json'), JSON.stringify(out, null, 0));
const st = {}; for (const e of out) { st[e.tier] = st[e.tier] || [0, 0]; st[e.tier][0]++; st[e.tier][1] += e.de.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length; }
console.log('Schlüssel', out.length, JSON.stringify(st));
