// =====================================================================
//  Sprachen: Übersetzung der Oberfläche zur Laufzeit.
//  Quelltexte sind deutsch; Übersetzungen liegen als Listen in I18N_DATA (88_i18n_data.js),
//  in derselben Reihenfolge wie I18N_KEYS. Fehlt ein Text, wird Englisch, sonst Deutsch gezeigt.
//  Ein MutationObserver übersetzt alle Texte und Attribute (title, aria-label, placeholder),
//  sobald sie im Dokument erscheinen – die Originale bleiben gespeichert, damit ein
//  Sprachwechsel ohne Neuladen (und ohne Verlust geöffneter Bilder) möglich ist.
// =====================================================================
const LANGS = [['de', 'Deutsch'], ['en', 'English'], ['ru', 'Русский']];
// Kleine SVG-Flaggen (Emoji-Flaggen fehlen unter Windows)
const LANG_FLAGS = {
  de: '<svg viewBox="0 0 5 3" width="20" height="12"><rect width="5" height="1" fill="#000"/><rect y="1" width="5" height="1" fill="#D00"/><rect y="2" width="5" height="1" fill="#FFCE00"/></svg>',
  en: '<svg viewBox="0 0 60 30" width="20" height="12"><clipPath id="fgb"><path d="M30,15h30v15zv15h-30zh-30v-15zv-15h30z"/></clipPath><path d="M0,0v30h60v-30z" fill="#012169"/><path d="M0,0 60,30M60,0 0,30" stroke="#fff" stroke-width="6"/><path d="M0,0 60,30M60,0 0,30" clip-path="url(#fgb)" stroke="#C8102E" stroke-width="4"/><path d="M30,0v30M0,15h60" stroke="#fff" stroke-width="10"/><path d="M30,0v30M0,15h60" stroke="#C8102E" stroke-width="6"/></svg>',
  ru: '<svg viewBox="0 0 9 6" width="20" height="12"><rect width="9" height="2" fill="#fff"/><rect y="2" width="9" height="2" fill="#0039A6"/><rect y="4" width="9" height="2" fill="#D52B1E"/></svg>'
};
function flagEl(code) { const s = document.createElement('span'); s.className = 'lang-flag'; s.innerHTML = LANG_FLAGS[code] || ''; return s; }
const I18N = { lang: 'de', maps: {}, keySet: null, orig: new WeakMap(), aorig: new WeakMap(), obs: null, ATTRS: ['title', 'aria-label', 'placeholder'] };
function i18nKeys() {
  if (!I18N.keySet) I18N.keySet = new Set(typeof I18N_KEYS !== 'undefined' ? I18N_KEYS : []);
  return I18N.keySet;
}
function i18nMap(lang) {
  if (lang === 'de') return null;
  if (I18N.maps[lang] !== undefined) return I18N.maps[lang];
  const arr = typeof I18N_DATA !== 'undefined' ? I18N_DATA[lang] : null;
  if (!arr) return (I18N.maps[lang] = null);
  const m = new Map();
  for (let i = 0; i < I18N_KEYS.length && i < arr.length; i++) if (arr[i]) m.set(I18N_KEYS[i], arr[i]);
  return (I18N.maps[lang] = m);
}
function i18nLookup(s, lang = I18N.lang) {
  if (lang === 'de' || !s) return s;
  const m = i18nMap(lang); let r = m ? m.get(s) : undefined;
  if (r === undefined && lang !== 'en') { const e = i18nMap('en'); r = e ? e.get(s) : undefined; }
  return r === undefined ? s : r;
}
// Text übersetzen; {0}, {1} … werden durch die Argumente ersetzt
function t(s, ...args) {
  let r = i18nLookup(s);
  if (args.length) r = r.replace(/\{(\d+)\}/g, (m, k) => (args[+k] !== undefined ? String(args[+k]) : m));
  return r;
}
const tHtml = s => i18nLookup(s);
const SKIP_SEL = '[data-noi18n], script, style, textarea, .iw-name, .iw-ilabel, .wl-name, .readout, .fits-table td';
function i18nText(node) {
  const v = node.nodeValue; if (!v) return;
  let o = I18N.orig.get(node);
  if (!o || o.out !== v) {
    // Neuer oder geänderter Text: nur deutsche Quelltexte (lateinische Schrift) sind Schlüssel.
    // Bereits übersetzte Knoten (z. B. rein kyrillisch) werden über den gespeicherten Datensatz erkannt.
    if (!/[A-Za-zÄÖÜäöüß]/.test(v)) { if (o) I18N.orig.delete(node); return; }
    const p = node.parentElement; if (!p || p.closest(SKIP_SEL)) return;
    const key = v.trim(); if (!i18nKeys().has(key)) { if (o) I18N.orig.delete(node); return; }
    const i = v.indexOf(key); o = { de: key, pre: v.slice(0, i), post: v.slice(i + key.length), out: v }; I18N.orig.set(node, o);
  }
  const out = o.pre + i18nLookup(o.de) + o.post;
  if (out !== v) node.nodeValue = out;
  o.out = out;
}
function i18nAttrs(elm) {
  if (elm.closest && elm.closest('[data-noi18n]')) return;
  for (const a of I18N.ATTRS) {
    if (!elm.hasAttribute || !elm.hasAttribute(a)) continue;
    const v = elm.getAttribute(a); let rec = I18N.aorig.get(elm); let o = rec && rec[a];
    if (!o || o.out !== v) {
      const key = v.trim(); if (!i18nKeys().has(key)) { if (o) delete rec[a]; continue; }
      o = { de: key, out: v }; if (!rec) I18N.aorig.set(elm, rec = {}); rec[a] = o;
    }
    const out = i18nLookup(o.de); if (out !== v) elm.setAttribute(a, out); o.out = out;
  }
}
function i18nTree(root) {
  if (!root) return;
  if (root.nodeType === 3) { i18nText(root); return; }
  if (root.nodeType !== 1 && root.nodeType !== 9 && root.nodeType !== 11) return;
  if (root.nodeType === 1) { if (root.matches && root.matches('script, style, textarea')) return; i18nAttrs(root); }
  const w = document.createTreeWalker(root, 5 /* ELEMENT | TEXT */);
  let n; while ((n = w.nextNode())) { if (n.nodeType === 3) i18nText(n); else i18nAttrs(n); }
}
function i18nStart() {
  I18N.lang = (typeof store !== 'undefined' && store.get('lang', null)) || 'de';
  if (!LANGS.some(l => l[0] === I18N.lang)) I18N.lang = 'de';
  document.documentElement.lang = I18N.lang === 'zh' ? 'zh-CN' : I18N.lang;
  document.title = 'Sidera ' + t('Astro-Werkbank');
  i18nTree(document.body);
  if (typeof MutationObserver === 'undefined') return;
  I18N.obs = new MutationObserver(recs => {
    for (const r of recs) {
      if (r.type === 'childList') r.addedNodes.forEach(n => i18nTree(n));
      else if (r.type === 'characterData') i18nText(r.target);
      else if (r.type === 'attributes') i18nAttrs(r.target);
    }
  });
  I18N.obs.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: I18N.ATTRS });
}
function setLanguage(code) {
  if (!LANGS.some(l => l[0] === code) || code === I18N.lang) return;
  I18N.lang = code; store.set('lang', code);
  document.documentElement.lang = code === 'zh' ? 'zh-CN' : code;
  document.title = 'Sidera ' + t('Astro-Werkbank');
  closeMenus(); buildMenubar(); buildViewbar(); renderExplorer(); renderTabs(); refreshPanels();
  i18nTree(document.body);
  if (typeof refreshDialogsForView === 'function') refreshDialogsForView();
  if (typeof capOnLanguage === 'function') capOnLanguage();
  if (typeof fitTopbar === 'function') fitTopbar(); // Menütexte sind je nach Sprache verschieden breit
  // Widgets mit per t() erzeugten Texten neu aufbauen (z. B. Modellstatus im KI-Labor)
  if (typeof App !== 'undefined' && App.dialogs) for (const d of App.dialogs.values()) if (d.widget && d.widget.sync) { try { d.widget.sync(d); } catch (e) { /* */ } }
  render();
  const tc = document.getElementById('toasts'); if (tc) tc.innerHTML = ''; // alte Meldungen in der vorigen Sprache entfernen
  toast(t('Sprache') + ': ' + LANGS.find(l => l[0] === code)[1]);
}
function languageMenuItems() {
  return LANGS.map(([c, n]) => ({ label: n, flag: c, act: 'lang:' + c, check: () => I18N.lang === c, noI18n: true }));
}
