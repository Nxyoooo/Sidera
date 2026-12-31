// =====================================================================
//  UI-Rahmen: Menüs, Prozess-Explorer, Tabs, Werkzeugleiste, Seiten-
//  panels (Verlauf, Icons, Info, Konsole), Busy-Anzeige, Modale
// =====================================================================

const ICO = {
  fit: '<path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4"/>',
  zin: '<circle cx="8.5" cy="8.5" r="5.5"/><path d="M12.5 12.5l4.5 4.5M8.5 6v5M6 8.5h5"/>',
  zout: '<circle cx="8.5" cy="8.5" r="5.5"/><path d="M12.5 12.5l4.5 4.5M6 8.5h5"/>',
  stf: '<path d="M3 17h14"/><path d="M3 16c4 0 4-11 14-12"/>',
  stfu: '<path d="M3 17h14"/><path d="M3 16c4 0 4-11 14-12" style="stroke:var(--ch-r)"/><path d="M3 16c5 0 5-8 14-9" style="stroke:var(--ch-g)"/><path d="M3 16c6 0 6-5 14-6" style="stroke:var(--ch-b)"/>',
  stfoff: '<path d="M3 17h14"/><path d="M3 16L17 3"/><path d="M14 14l4 4M18 14l-4 4"/>',
  mask: '<rect x="3" y="3" width="14" height="14" rx="1"/><circle cx="10" cy="10" r="3.6"/>',
  rect: '<rect x="3.5" y="4.5" width="13" height="11" rx="1" stroke-dasharray="2.6 2"/>',
  pan: '<path d="M10 2v16M2 10h16M10 2l-2.5 2.5M10 2l2.5 2.5M10 18l-2.5-2.5M10 18l2.5-2.5M2 10l2.5-2.5M2 10l2.5 2.5M18 10l-2.5-2.5M18 10l-2.5 2.5"/>',
  probe: '<circle cx="10" cy="10" r="6"/><path d="M10 1v4M10 15v4M1 10h4M15 10h4"/>',
  undo: '<path d="M7 5L3 9l4 4"/><path d="M3 9h9a5 5 0 0 1 0 10H9"/>',
  redo: '<path d="M13 5l4 4-4 4"/><path d="M17 9H8a5 5 0 0 0 0 10h3"/>',
  open: '<path d="M2.5 6.5V16h15V8.5H9.5L8 6.5z"/><path d="M2.5 6.5V4h5l1.5 2"/>',
  save: '<path d="M4 3h10l3 3v11H4z"/><path d="M7 3v5h6V3M7 17v-5h7v5"/>',
  procs: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>',
  hist: '<path d="M3 17V9M7 17V5M11 17v-6M15 17V7"/>',
  icons: '<path d="M10 3l7 12H3z"/>',
  info: '<circle cx="10" cy="10" r="7.5"/><path d="M10 9v5M10 6v.5"/>',
  term: '<rect x="2.5" y="3.5" width="15" height="13" rx="1.5"/><path d="M5.5 8l3 2.5-3 2.5M10 13h4"/>',
  menu: '<path d="M3 5h14M3 10h14M3 15h14"/>',
  close: '<path d="M5 5l10 10M15 5L5 15"/>',
  sun: '<circle cx="10" cy="10" r="3.6"/><path d="M10 1.8v2M10 16.2v2M1.8 10h2M16.2 10h2M4.2 4.2l1.4 1.4M14.4 14.4l1.4 1.4M4.2 15.8l1.4-1.4M14.4 5.6l1.4-1.4"/>',
  moon: '<path d="M16 12.6A6.6 6.6 0 0 1 7.4 4a6.6 6.6 0 1 0 8.6 8.6z"/>'
};
const svgIco = (k, size = 18) => `<svg class="ico" width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[k] || ''}</svg>`;
const catLabel = c => (PROC_CATS.find(x => x[0] === c) || [c, c])[1];

// ---------- Toasts & Busy ----------
function toast(msg, kind = 'info', ms = 3800) {
  const t = el('div', { class: 'toast ' + kind, role: 'status' }, msg);
  $('#toasts').append(t); setTimeout(() => t.classList.add('out'), ms); setTimeout(() => t.remove(), ms + 400);
}
function fmtDuration(sec) {
  sec = Math.max(0, sec);
  if (sec < 60) return t('{0} s', Math.max(1, Math.round(sec)));
  if (sec < 3600) { const r = Math.round(sec / 5) * 5, m = Math.floor(r / 60), s = r % 60; return s ? t('{0} min {1} s', m, s) : t('{0} min', m); }
  const m = Math.round(sec / 60); return t('{0} h {1} min', Math.floor(m / 60), String(m % 60).padStart(2, '0'));
}
function etaText(rem) {
  if (rem === null || rem === undefined) return t('Restzeit wird geschätzt …');
  if (rem < 2.5) return t('gleich fertig');
  return t('noch ca. {0}', fmtDuration(rem));
}
// Erfahrungswerte: Sekunden pro Megapixel je Prozess (gleitender Mittelwert, lokal gespeichert)
function procTimePrior(procId, mp) { const tab = store.get('ptimes', {}), e = tab[procId]; return e && e.spm > 0 ? e.spm * Math.max(0.05, mp) : null; }
function procTimeLearn(procId, mp, sec) {
  if (!(sec > 0.3)) return; const tab = store.get('ptimes', {}), e = tab[procId], spm = sec / Math.max(0.05, mp);
  tab[procId] = { spm: e ? 0.6 * e.spm + 0.4 * spm : spm, n: (e ? e.n : 0) + 1 }; store.set('ptimes', tab);
}
const CHESS_OFFER_SEC = 10;
function busyTick() {
  const st = App.busyState; if (!st) return;
  const rem = st.eta.remaining(); st.rem = rem;
  const e = $('#busyEta'); if (e) e.textContent = etaText(rem);
  if (rem !== null && rem > CHESS_OFFER_SEC && !st.offered) { st.offered = true; const btn = $('#busyChess'); if (btn) btn.hidden = false; }
  if (typeof chessBusyUpdate === 'function') chessBusyUpdate();
}
function showBusy(title, job, opts = {}) {
  App.busy = job; const b = $('#busy');
  $('#busyTitle').textContent = title; $('#busyMsg').textContent = 'Wird berechnet …'; $('#busyBar').style.width = '0%';
  App.busyState = { title, eta: new EtaEstimator(opts.prior), offered: false, rem: null, f: 0, t0: now() };
  $('#busyEta').textContent = etaText(opts.prior > 0 ? opts.prior : null); $('#busyChess').hidden = true;
  if (opts.prior > CHESS_OFFER_SEC) { App.busyState.offered = true; $('#busyChess').hidden = false; }
  clearInterval(App._etaT); App._etaT = setInterval(busyTick, 500);
  b.hidden = false; b.classList.remove('visible'); clearTimeout(App._busyT);
  App._busyT = setTimeout(() => b.classList.add('visible'), 120);
  if (typeof chessBusyUpdate === 'function') chessBusyUpdate();
}
function setBusy(f, m) {
  $('#busyBar').style.width = (100 * clamp01(f)).toFixed(1) + '%'; if (m) $('#busyMsg').textContent = m;
  const st = App.busyState; if (st) { st.f = clamp01(f); st.eta.update(f); if (now() - (st.lastTick || 0) > 250) { st.lastTick = now(); busyTick(); } }
}
function hideBusy() {
  const st = App.busyState; App.busy = null; App.busyState = null; clearInterval(App._etaT); clearTimeout(App._busyT);
  const b = $('#busy'); b.hidden = true; b.classList.remove('visible'); $('#busyChess').hidden = true;
  if (typeof chessBusyDone === 'function' && st) chessBusyDone(st);
}

// ---------- Modale Dialoge ----------
function openModal({ title, body, actions = [], wide = false, onClose = null }) {
  const layer = $('#modalLayer');
  const close = () => { box.remove(); back.remove(); if (onClose) onClose(); };
  const back = el('div', { class: 'modal-back', onclick: close });
  const box = el('div', { class: 'modal' + (wide ? ' wide' : ''), role: 'dialog', 'aria-modal': 'true', 'aria-label': title });
  const head = el('div', { class: 'modal-head' }, el('h2', { text: title }), el('button', { class: 'icon-btn', 'aria-label': 'Schließen', html: svgIco('close'), onclick: close }));
  const content = el('div', { class: 'modal-body' }); if (typeof body === 'string') content.innerHTML = body; else if (body) content.append(body);
  const foot = el('div', { class: 'modal-foot' });
  for (const a of actions) foot.append(el('button', { class: 'btn' + (a.primary ? ' primary' : a.danger ? ' danger' : ' ghost'), text: a.label, onclick: async () => { const r = a.onClick ? await a.onClick() : true; if (r !== false) close(); } }));
  box.append(head, content); if (actions.length) box.append(foot);
  layer.append(back, box);
  const first = box.querySelector('input, select, textarea, button.primary'); if (first) setTimeout(() => first.focus(), 30);
  return { close, box };
}
function promptModal(title, label, value, onOk) {
  const inp = el('input', { type: 'text', class: 'inp', value, id: 'promptInput', 'aria-label': label });
  const m = openModal({ title, body: el('div', { class: 'field' }, el('label', { for: 'promptInput', text: label }), inp), actions: [{ label: 'Abbrechen' }, { label: 'OK', primary: true, onClick: () => onOk(inp.value) }] });
  inp.addEventListener('keydown', e => { if (e.key === 'Enter') { if (onOk(inp.value) !== false) m.close(); } });
}
function confirmModal(title, text, okLabel, onOk) { openModal({ title, body: el('p', { text }), actions: [{ label: 'Abbrechen' }, { label: okLabel, primary: true, onClick: onOk }] }); }
function contextMenu(x, y, items) {
  closeContextMenu();
  const m = el('div', { class: 'ctx-menu', role: 'menu' });
  for (const it of items) {
    if (it === '-') { m.append(el('div', { class: 'sep' })); continue; }
    m.append(el('button', { role: 'menuitem', class: 'ctx-item', disabled: it.disabled, onclick: () => { closeContextMenu(); it.action(); } }, it.label));
  }
  document.body.append(m);
  const r = m.getBoundingClientRect();
  m.style.left = Math.min(x, innerWidth - r.width - 8) + 'px'; m.style.top = Math.min(y, innerHeight - r.height - 8) + 'px';
  setTimeout(() => document.addEventListener('pointerdown', App._ctxClose = e => { if (!m.contains(e.target)) closeContextMenu(); }), 0);
}
function closeContextMenu() { $$('.ctx-menu').forEach(m => m.remove()); if (App._ctxClose) document.removeEventListener('pointerdown', App._ctxClose); App._ctxClose = null; }

// ---------- Menüs ----------
function menuModel() {
  const procSub = PROC_CATS.map(([c, l]) => ({ label: l, sub: Object.values(PROCS).filter(d => d.cat === c).map(d => ({ label: d.id, proc: d.id, ico: d.id })) }));
  return [
    { label: 'Datei', items: [{ label: 'Öffnen …', act: 'open', key: 'Strg+O' }, { label: 'Planetenvideo öffnen …', act: 'openVideo' }, { label: 'Projekt öffnen …', act: 'openProject' }, '-',
      { label: 'Speichern unter …', act: 'save', key: 'Strg+S' }, { label: 'Projekt speichern …', act: 'saveProject', key: 'Strg+⇧+S' }, { label: 'Process-Icons exportieren', act: 'exportIcons' }, { label: 'Process-Icons importieren …', act: 'importIcons' }, '-',
      { label: 'Bild schließen', act: 'close' }, { label: 'Alle schließen', act: 'closeAll' }] },
    { label: 'Bearbeiten', items: [{ label: 'Rückgängig', act: 'undo', key: 'Strg+Z' }, { label: 'Wiederholen', act: 'redo', key: 'Strg+Y' }, '-', { label: 'Duplizieren', act: 'duplicate', key: 'Strg+D' },
      { label: 'Umbenennen …', act: 'rename' }, '-', { label: 'Vorschau als neues Bild', act: 'previewToImage' }, { label: 'Vorschau-Rechteck entfernen', act: 'clearPreview' }, '-', { label: 'Einstellungen …', act: 'settings' }] },
    { label: 'Bild', items: [{ label: 'Auto-STF (verknüpft)', act: 'stfAuto', key: 'Strg+A' }, { label: 'Auto-STF (Kanäle einzeln)', act: 'stfAutoU', key: 'Strg+⇧+A' }, { label: 'STF ausschalten', act: 'stfOff', key: 'Strg+F12' },
      { label: 'STF dauerhaft anwenden', act: 'stfApply' }, '-', { label: 'Vorher/Nachher vergleichen', act: 'compare', key: 'V' }, { label: 'Einpassen', act: 'zoomFit', key: '0' }, { label: 'Zoom 1:1', act: 'zoom1', key: '1' }, '-',
      { label: 'In Graustufen umwandeln', proc: 'ConvertToGrayscale', direct: true }, { label: 'In RGB umwandeln', proc: 'ConvertToRGB', direct: true }, { label: 'Invertieren', proc: 'Invert', direct: true },
      { label: '90° im Uhrzeigersinn', act: 'rotCW' }, { label: '90° gegen den Uhrzeigersinn', act: 'rotCCW' }, { label: '180° drehen', act: 'rot180' }, { label: 'Horizontal spiegeln', act: 'flipH' }, { label: 'Vertikal spiegeln', act: 'flipV' }, '-',
      { label: 'Statistik', proc: 'Statistics' }, { label: 'FITS-Header', act: 'fitsHeader' }] },
    { label: 'Maske', items: [{ label: 'Maske wählen …', act: 'maskSelect' }, { label: 'Maske entfernen', act: 'maskRemove' }, { label: 'Maske invertieren', act: 'maskInvert' }, { label: 'Maske anzeigen', act: 'maskShow', key: 'Strg+K' }, '-',
      { label: 'Sternmaske erzeugen', proc: 'StarMask' }, { label: 'Bereichsmaske erzeugen', proc: 'RangeSelection' }, { label: 'Luminanzmaske aus aktivem Bild', act: 'lumMask' }] },
    { label: 'Prozesse', items: [{ label: 'Prozess-Explorer', act: 'explorer' }, '-', ...procSub] },
    { label: 'KI', items: [{ label: 'Lenis – Rauschen entfernen', proc: 'Lenis', ico: 'Lenis' }, { label: 'Acies – Schärfen (Dekonvolution)', proc: 'Acies', ico: 'Acies' }, { label: 'Caelum – Sterne entfernen', proc: 'Caelum', ico: 'Caelum' }, { label: 'StarReduction – Sterne verkleinern', proc: 'StarReduction', ico: 'StarReduction' }, '-',
      { label: 'KI-Labor – mit eigenen Bildern trainieren', proc: 'KILabor', ico: 'KILabor' }, { label: 'Trainingsdaten der Werksmodelle', act: 'aiCredits' }] },
    { label: 'Fenster', items: [{ label: 'Nebeneinander anordnen', act: 'winTile' }, { label: 'Überlappend anordnen', act: 'winCascade' }, '-', { label: 'Alle zu Symbolen verkleinern', act: 'winMinAll' },
      { label: 'Alle Fenster wiederherstellen', act: 'winRestoreAll' }, { label: 'Aktives Fenster maximieren', act: 'winMax' }, '-', { label: 'Geöffnete Bilder …', act: 'winList' }, '-',
      { label: 'Erscheinungsbild', sub: [['dark', 'Dunkel'], ['light', 'Hell'], ['system', 'System']].map(([v, l]) => ({ label: l, act: 'theme_' + v, check: () => (App.settings.theme || 'dark') === v })) },
      { label: 'Rotlicht-Modus (Nachtsicht)', act: 'night', key: '⇧+R' }] },
    { label: 'Werkzeuge', items: [{ label: 'Bearbeitungs-Assistent (8 Schritte)', act: 'assistant' }, { label: 'Aufnahme (Kamera, Fokus, Montierung)', act: 'capture' }, '-', { label: 'Blink', act: 'blink' }, { label: 'Schachrätsel', act: 'chess' }, { label: 'Skript-Editor', act: 'script' }, { label: 'Process Container aus Verlauf', act: 'containerFromHistory' }, { label: 'Workflow-Leitfaden', act: 'guide' }] },
    { label: 'Hilfe', items: [{ label: 'Erste Schritte', act: 'help' }, { label: 'Tastenkürzel', act: 'shortcuts' }, { label: 'Über Sidera', act: 'about' },
      ...(window.SideraDesktop ? ['-', { label: 'Nach Updates suchen …', act: 'checkUpdates' }] : [])] },
    { label: 'Sprache', items: languageMenuItems() }
  ];
}
function runMenuItem(it) {
  closeMenus();
  if (it.proc) { if (it.direct) runProcess(it.proc, {}); else openProcess(it.proc); }
  else if (it.act && it.act.startsWith('lang:')) setLanguage(it.act.slice(5));
  else if (it.act) doAction(it.act);
}
function buildMenubar() {
  const bar = $('#menubar'); bar.innerHTML = '';
  for (const m of menuModel()) {
    const btn = el('button', { class: 'menu-btn', 'aria-haspopup': 'true', text: m.label });
    btn.addEventListener('click', e => { e.stopPropagation(); const open = btn.classList.contains('open'); closeMenus(); if (!open) openDropdown(btn, m.items); });
    btn.addEventListener('mouseenter', () => { if ($('.dropdown') && !btn.classList.contains('open')) { closeMenus(); openDropdown(btn, m.items); } });
    bar.append(btn);
  }
}
function openDropdown(btn, items, sub = false) {
  const r = btn.getBoundingClientRect(), dd = el('div', { class: 'dropdown', role: 'menu' });
  if (!sub) btn.classList.add('open');
  for (const it of items) {
    if (it === '-') { dd.append(el('div', { class: 'sep' })); continue; }
    const on = it.check && it.check();
    const b = el('button', { class: 'dd-item' + (it.sub ? ' has-sub' : '') + (on ? ' checked' : ''), role: it.check ? 'menuitemradio' : 'menuitem', 'aria-checked': it.check ? String(!!on) : null, 'data-noi18n': it.noI18n ? '' : null }, el('span', { class: 'dd-chk', text: it.check ? (on ? '✓' : '\u2003') : '' }), it.flag ? flagEl(it.flag) : null, it.ico ? el('span', { class: 'dd-ico', html: procIco(it.ico, 16) }) : null, el('span', { class: 'dd-label', text: it.label }), it.key ? el('kbd', { text: it.key }) : null, it.sub ? el('span', { class: 'chev', text: '›' }) : null);
    if (it.sub) {
      const openSub = () => { $$('.dropdown.sub').forEach(d => d.remove()); openDropdown(b, it.sub, true); };
      b.addEventListener('mouseenter', openSub); b.addEventListener('click', e => { e.stopPropagation(); openSub(); });
    } else {
      b.addEventListener('mouseenter', () => { if (!sub) $$('.dropdown.sub').forEach(d => d.remove()); });
      b.addEventListener('click', e => { e.stopPropagation(); runMenuItem(it); });
    }
    dd.append(b);
  }
  if (sub) dd.classList.add('sub');
  document.body.append(dd);
  const dr = dd.getBoundingClientRect();
  if (sub) { dd.style.left = Math.min(r.right - 2, innerWidth - dr.width - 6) + 'px'; dd.style.top = Math.min(r.top - 4, innerHeight - dr.height - 6) + 'px'; }
  else { dd.style.left = Math.min(r.left, innerWidth - dr.width - 6) + 'px'; dd.style.top = r.bottom + 'px'; }
}
// „open“ bei jedem Auslöser zurücknehmen, nicht nur in der Menüleiste (der Globus-Knopf blieb sonst gesperrt)
function closeMenus() { $$('.dropdown').forEach(d => d.remove()); $$('.menu-btn.open, .icon-btn.open').forEach(b => b.classList.remove('open')); }
function openDrawerMenu() {
  const body = el('div', { class: 'drawer-menu' });
  for (const m of menuModel()) {
    const det = el('details', { class: 'dm-group' }, el('summary', { text: m.label }));
    const list = el('div', { class: 'dm-list' });
    const addItems = (items, depth) => {
      for (const it of items) {
        if (it === '-') continue;
        if (it.sub) { list.append(el('div', { class: 'dm-sub', text: it.label })); addItems(it.sub, depth + 1); continue; }
        list.append(el('button', { class: 'dm-item' + (depth ? ' indent' : '') + (it.check && it.check() ? ' checked' : ''), 'data-noi18n': it.noI18n ? '' : null, onclick: () => { modal.close(); runMenuItem(it); } }, it.check && it.check() ? '✓ ' : '', it.flag ? flagEl(it.flag) : null, it.ico ? el('span', { class: 'dd-ico', html: procIco(it.ico, 16) }) : null, it.label));
      }
    };
    addItems(m.items, 0); det.append(list); body.append(det);
  }
  const modal = openModal({ title: 'Menü', body });
}

// ---------- Prozess-Explorer ----------
function renderExplorer() {
  const box = $('#explorerList'); if (!box) return;
  const q = ($('#procSearch').value || '').trim().toLowerCase();
  box.innerHTML = '';
  const item = d => el('div', { class: 'proc-row' },
    el('button', { class: 'proc-item', title: d.desc, onclick: () => { openProcess(d.id); if (isMobile()) closeDrawers(); } },
      el('span', { class: 'proc-ico-tile', html: procIco(d.id) }), el('span', { class: 'proc-name', text: d.id })),
    el('button', { class: 'proc-info info-btn', title: 'Erklärung: was der Prozess kann und wie er funktioniert', 'aria-label': 'Erklärung', text: 'i', onclick: e => { e.stopPropagation(); openProcHelp(d.id); } }));
  // Kategorien lassen sich wie in einem Dateibaum zuklappen (bleibt gespeichert); bei einer Suche sind alle offen
  const closed = new Set(store.get('procClosed', []));
  const group = (key, label) => {
    const shut = !q && closed.has(key), g = el('div', { class: 'proc-group' + (shut ? ' closed' : '') });
    const head = el('button', { class: 'proc-cat', type: 'button', 'aria-expanded': String(!shut), text: label, onclick: () => {
      const now = g.classList.toggle('closed'); head.setAttribute('aria-expanded', String(!now));
      if (now) closed.add(key); else closed.delete(key);
      store.set('procClosed', [...closed]);
    } });
    g.append(head); return g;
  };
  if (!q && App.recent.length) {
    const g = group('_recent', 'Zuletzt verwendet');
    for (const id of App.recent) if (PROCS[id]) g.append(item(PROCS[id]));
    box.append(g);
  }
  for (const [c, l] of PROC_CATS) {
    const list = Object.values(PROCS).filter(d => d.cat === c && (!q || d.id.toLowerCase().includes(q) || (d.short || '').toLowerCase().includes(q) || (d.desc || '').toLowerCase().includes(q)));
    if (!list.length) continue;
    const g = group(c, l);
    list.forEach(d => g.append(item(d)));
    box.append(g);
  }
  if (!box.children.length) box.append(el('p', { class: 'muted pad', text: 'Kein Prozess gefunden.' }));
}

// ---------- Tabs ----------
function tabMenu(v, x, y) {
  const act = activeView();
  contextMenu(x, y, [
    { label: v.win && v.win.min ? 'Fenster wiederherstellen' : 'Zu Symbol verkleinern', action: () => (v.win && v.win.min ? restoreWindow(v) : minimizeWindow(v)) },
    { label: v.win && v.win.max ? 'Fenstergröße wiederherstellen' : 'Maximieren', action: () => toggleMaxWindow(v) }, '-',
    { label: 'Duplizieren', action: () => duplicateView(v) }, { label: 'Umbenennen …', action: () => promptModal('Bild umbenennen', 'Neuer Bezeichner', v.id, n => renameView(v, n)) },
    { label: 'Speichern unter …', action: () => { setActive(v.id); openSaveDialog(v); } },
    { label: act && act !== v ? `Als Maske für ${act.id} verwenden` : 'Als Maske verwenden', disabled: !act || act === v || !act.img.sameSize(v.img), action: () => setMask(act, v.id) }, '-',
    { label: 'Schließen', action: () => askClose(v) }
  ]);
}
function askClose(v) {
  if (v.modified) confirmModal('Bild schließen', t('„{0}“ wurde bearbeitet. Ungespeicherte Änderungen gehen verloren.', v.id), 'Schließen', () => closeView(v.id));
  else closeView(v.id);
}
function duplicateView(v) { if (!v) return; addView(v.img.clone(), { id: v.id + '_clone', fits: v.fits.slice(), meta: { ...v.meta }, created: 'Duplikat von ' + v.id, autoSTF: false }); const n = activeView(); n.stf = deepClone(v.stf); n.invalidate(); render(); }

// ---------- Werkzeugleiste der Ansicht ----------
function buildViewbar() {
  const bar = $('#viewbar'); bar.innerHTML = '';
  const B = (k, label, fn, id) => el('button', { class: 'vb-btn', id, title: label, 'aria-label': label, html: svgIco(k), onclick: fn });
  bar.append(
    B('fit', 'Einpassen (0)', () => doAction('zoomFit')), el('button', { class: 'vb-btn txt', title: 'Zoom 1:1 (1)', text: '1:1', onclick: () => doAction('zoom1') }),
    B('zout', 'Verkleinern (−)', () => doAction('zoomOut')), B('zin', 'Vergrößern (+)', () => doAction('zoomIn')), el('span', { class: 'vb-sep' }),
    B('stf', 'Auto-STF verknüpft (Strg+A)', () => doAction('stfAuto'), 'vbStf'), B('stfu', 'Auto-STF Kanäle einzeln (Strg+⇧+A)', () => doAction('stfAutoU'), 'vbStfU'), B('stfoff', 'STF aus (Strg+F12)', () => doAction('stfOff'), 'vbStfOff'),
    el('span', { class: 'vb-sep' }), B('pan', 'Verschieben & Zoomen', () => setTool('pan'), 'vbPan'), B('rect', 'Vorschau-Rechteck ziehen', () => setTool('preview'), 'vbRect'),
    B('probe', 'Pixelwerte antippen', () => setTool('probe'), 'vbProbe'), B('mask', 'Maske anzeigen (Strg+K)', () => doAction('maskShow'), 'vbMask'), el('span', { class: 'vb-sep' }),
    B('undo', 'Rückgängig (Strg+Z)', undo, 'vbUndo'), B('redo', 'Wiederholen (Strg+Y)', redo, 'vbRedo'), el('span', { class: 'vb-sep' }),
    B('tile', 'Fenster nebeneinander', () => doAction('winTile')), B('casc', 'Fenster überlappend', () => doAction('winCascade')), B('wicons', 'Alle zu Symbolen verkleinern', () => doAction('winMinAll'))
  );
  refreshViewbar();
}
function setTool(t) { App.tool = t; refreshViewbar(); if (t === 'preview') toast('Rechteck im Bild aufziehen, um eine Vorschau zu definieren'); }
function refreshViewbar() {
  const v = activeView(), on = (id, s) => { const b = $('#' + id); if (b) b.classList.toggle('on', !!s); }, dis = (id, s) => { const b = $('#' + id); if (b) b.disabled = !!s; };
  on('vbStf', v && v.stf.enabled && v.stf.linked); on('vbStfU', v && v.stf.enabled && !v.stf.linked); on('vbMask', v && v.mask && v.mask.shown);
  on('vbPan', App.tool === 'pan'); on('vbRect', App.tool === 'preview'); on('vbProbe', App.tool === 'probe');
  dis('vbUndo', !v || v.hIndex <= 0); dis('vbRedo', !v || v.hIndex >= v.hist.length - 1); dis('vbMask', !v || !v.mask);
}
function updateStatusZoom(v) { const z = $('#zoomInfo'); if (z) z.textContent = v ? `${v.img.w}×${v.img.h} · ${(v.zoom * 100).toFixed(v.zoom < 0.1 ? 1 : 0)} %` : ''; }
function showReadout(v, ix, iy) {
  const x = Math.floor(ix), y = Math.floor(iy), box = $('#readout');
  if (!v || x < 0 || y < 0 || x >= v.img.w || y >= v.img.h) { box.textContent = ''; return; }
  const i = y * v.img.w + x, k = App.settings.readout === '16' ? 65535 : App.settings.readout === '8' ? 255 : 1, d = k === 1 ? 5 : 0;
  const vals = v.img.ch.map(c => (c[i] * k).toFixed(d)), names = v.img.nc > 1 ? ['R', 'G', 'B'] : ['K'];
  box.innerHTML = `<span>x ${x}</span><span>y ${y}</span>` + vals.map((s, j) => `<span class="ch ch-${names[j]}">${names[j]} ${s}</span>`).join('');
  const m = maskImgOf(v); if (m) box.innerHTML += `<span>Maske ${m.ch[0][i].toFixed(3)}</span>`;
}

// ---------- Seitenpanels ----------
function setSideTab(name) {
  $$('.side-tab').forEach(b => b.classList.toggle('on', b.dataset.tab === name));
  $$('.side-pane').forEach(p => (p.hidden = p.dataset.pane !== name));
  App.sideTab = name; refreshPanels();
}
function refreshPanels() {
  refreshViewbar();
  const t = App.sideTab || 'history';
  if (t === 'history') renderHistory(); else if (t === 'icons') renderIcons(); else if (t === 'info') renderInfo();
  renderTabsDots();
  if (typeof renderAssistant === 'function' && App.assist && !App.assist.busy) renderAssistant();
}
function paramSummary(proc, p) {
  if (!p) return '';
  const d = PROCS[proc]; if (!d) return '';
  if (d.summary) { try { return d.summary(p); } catch (e) { /* weiter mit Standard */ } }
  const parts = [];
  for (const q of d.params) {
    if (!q.k || q.t === 'hidden' || q.t === 'info' || (q.when && !q.when(p))) continue;
    let v = p[q.k]; if (v === undefined || v === '' || (Array.isArray(v) && !v.length)) continue;
    if (q.t === 'select') { const o = q.opts.find(x => x[0] === v); v = o ? o[1] : v; }
    else if (q.t === 'num') v = +(+v).toFixed(4);
    else if (q.t === 'bool') { if (!v) continue; v = '✓'; }
    else if (Array.isArray(v)) v = v.join(', ');
    else if (typeof v === 'string' && v.length > 40) v = v.slice(0, 40) + '…';
    parts.push(`${q.l}: ${v}`);
    if (parts.length >= 4) break;
  }
  return parts.join(' · ');
}
function renderHistory() {
  const box = $('#historyList'); if (!box) return;
  const v = activeView(); box.innerHTML = '';
  if (!v) { box.append(el('p', { class: 'muted pad', text: 'Kein Bild geöffnet.' })); return; }
  v.hist.forEach((h, i) => {
    const row = el('div', { class: 'hist-row' + (i === v.hIndex ? ' current' : '') + (i > v.hIndex ? ' future' : ''), role: 'button', tabindex: '0' },
      el('span', { class: 'hist-n', text: i === 0 ? '◦' : String(i) }),
      el('div', { class: 'hist-main' }, el('div', { class: 'hist-label', text: h.label }), h.proc ? el('div', { class: 'hist-sum', text: paramSummary(h.proc, h.params) + (h.mask ? ` · Maske ${h.mask.id}` : '') }) : null),
      h.proc && PROCS[h.proc] ? el('button', { class: 'icon-btn sm', title: 'Als Process-Icon speichern', html: svgIco('icons', 14), onclick: e => { e.stopPropagation(); addIcon(h.proc, h.params); } }) : null,
      !h.snap && i !== v.hIndex ? el('span', { class: 'hist-swap', title: 'Wird bei Bedarf neu berechnet', text: '↻' }) : null);
    row.addEventListener('click', () => goHistory(v, i)); row.addEventListener('keydown', e => { if (e.key === 'Enter') goHistory(v, i); });
    box.append(row);
  });
  $('#histMem').textContent = `${t('Verlaufsspeicher')} ${(snapBytes() / 1048576).toFixed(0)} MB`;
}

// ---------- Process-Icons ----------
function saveIcons() { store.set('icons', App.icons); }
function addIcon(proc, params, name) {
  const base = name || (PROCS[proc] ? PROCS[proc].short || proc : proc);
  let n = base, k = 2; while (App.icons.some(i => i.name === n)) n = base + ' ' + (k++);
  App.icons.push({ id: 'ic' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: n, proc, params: deepClone(params) });
  saveIcons(); renderIcons(); toast(t('Process-Icon „{0}“ gespeichert', n), 'ok');
  if (App.sideTab !== 'icons') { const b = $('.side-tab[data-tab="icons"]'); if (b) { b.classList.add('pulse'); setTimeout(() => b.classList.remove('pulse'), 1200); } }
}
async function applyIcon(ic) {
  if (ic.proc === 'ProcessContainer') return runContainer(ic);
  const def = PROCS[ic.proc]; if (!def) { toast('Unbekannter Prozess im Icon', 'err'); return; }
  if (def.widget === 'batch') { openProcess(ic.proc, ic.params); return; }
  await runProcess(ic.proc, ic.params);
}
async function runContainer(ic) {
  const items = (ic.params && ic.params.items) || [];
  if (!items.length) { toast('Der Container ist leer'); return; }
  log(`Process Container „${ic.name}“: ${items.length} Schritte`);
  for (const it of items) { const r = await runProcess(it.proc, it.params); if (!r) { log('Container abgebrochen', 'warn'); return; } }
}
function renderIcons() {
  const box = $('#iconList'); if (!box) return; box.innerHTML = '';
  if (!App.icons.length) {
    box.append(el('p', { class: 'muted pad', 'data-noi18n': '', html: tHtml('Noch keine Process-Icons. Im Prozessdialog auf <b>Icon</b> tippen oder im Verlauf einen Schritt speichern. Icons lassen sich per Drag &amp; Drop auf ein Bild anwenden.') }));
    return;
  }
  for (const ic of App.icons) {
    const isC = ic.proc === 'ProcessContainer';
    const card = el('div', { class: 'icon-card' + (isC ? ' container' : ''), draggable: !isMobile() ? 'true' : 'false' },
      el('div', { class: 'ic-badge', title: isC ? 'Process Container' : ic.proc, html: procIco(isC ? 'ProcessContainer' : ic.proc, 22) }),
      el('div', { class: 'ic-main' }, el('div', { class: 'ic-name', text: ic.name, title: 'Tippen zum Umbenennen', onclick: () => promptModal('Icon umbenennen', 'Name', ic.name, n => { ic.name = n.trim() || ic.name; saveIcons(); renderIcons(); }) }),
        el('div', { class: 'ic-proc', text: isC ? `${(ic.params.items || []).length} Schritte` : ic.proc })),
      el('div', { class: 'ic-acts' },
        el('button', { class: 'icon-btn sm accent', title: 'Auf aktives Bild anwenden', 'aria-label': 'Anwenden', html: '<svg width="14" height="14" viewBox="0 0 20 20"><path d="M6 4l10 6-10 6z" fill="currentColor"/></svg>', onclick: () => applyIcon(ic) }),
        el('button', { class: 'icon-btn sm', title: 'Bearbeiten', 'aria-label': 'Bearbeiten', text: '✎', onclick: () => (isC ? openContainerDialog(ic) : openProcess(ic.proc, ic.params, ic)) }),
        el('button', { class: 'icon-btn sm', title: 'Löschen', 'aria-label': 'Löschen', html: svgIco('close', 12), onclick: () => { App.icons = App.icons.filter(x => x !== ic); saveIcons(); renderIcons(); } })));
    card.addEventListener('dragstart', e => e.dataTransfer.setData('text/sidera-icon', ic.id));
    box.append(card);
  }
}
function containerFromHistory() {
  const v = activeView(); if (!v) return toast('Kein Bild aktiv');
  const items = v.hist.slice(1, v.hIndex + 1).filter(h => h.proc && PROCS[h.proc] && PROCS[h.proc].kind !== 'global').map(h => ({ proc: h.proc, params: deepClone(h.params) }));
  if (!items.length) return toast('Der Verlauf enthält keine wiederholbaren Schritte');
  App.icons.push({ id: 'ic' + Date.now().toString(36), name: 'Workflow ' + v.id, proc: 'ProcessContainer', params: { items } });
  saveIcons(); setSideTab('icons'); toast(t('Process Container mit {0} Schritten erstellt', items.length), 'ok');
}
function openContainerDialog(ic) {
  const body = el('div', { class: 'container-edit' });
  const draw = () => {
    body.innerHTML = '';
    (ic.params.items || []).forEach((it, i, arr) => body.append(el('div', { class: 'pc-row' }, el('span', { class: 'pc-n', text: i + 1 }),
      el('div', { class: 'pc-main' }, el('b', { text: it.proc }), el('div', { class: 'muted sm', text: paramSummary(it.proc, it.params) })),
      el('button', { class: 'icon-btn sm', title: 'Nach oben', text: '↑', disabled: i === 0, onclick: () => { [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]]; saveIcons(); draw(); } }),
      el('button', { class: 'icon-btn sm', title: 'Nach unten', text: '↓', disabled: i === arr.length - 1, onclick: () => { [arr[i + 1], arr[i]] = [arr[i], arr[i + 1]]; saveIcons(); draw(); } }),
      el('button', { class: 'icon-btn sm', title: 'Schritt öffnen', text: '✎', onclick: () => { m.close(); openProcess(it.proc, it.params); } }),
      el('button', { class: 'icon-btn sm', title: 'Entfernen', html: svgIco('close', 12), onclick: () => { arr.splice(i, 1); saveIcons(); draw(); renderIcons(); } }))));
    if (!(ic.params.items || []).length) body.append(el('p', { class: 'muted', text: 'Leer.' }));
  };
  draw();
  const m = openModal({ title: 'Process Container · ' + ic.name, body, actions: [{ label: 'Schließen' }, { label: 'Auf aktives Bild anwenden', primary: true, onClick: () => { runContainer(ic); } }] });
}
async function exportIcons() {
  const data = JSON.stringify({ app: APP_NAME, version: APP_VERSION, icons: App.icons }, null, 2);
  await saveBlob('sidera-icons.json', new Blob([data], { type: 'application/json' }));
}
function importIconsFrom(text) {
  try {
    const o = JSON.parse(text), list = Array.isArray(o) ? o : o.icons;
    if (!Array.isArray(list)) throw new Error('Keine Icon-Liste gefunden');
    let n = 0; for (const ic0 of list) { const ic = procCanonIcon(ic0); if (ic && ic.proc && (PROCS[ic.proc] || ic.proc === 'ProcessContainer')) { App.icons.push({ ...ic, id: 'ic' + Math.random().toString(36).slice(2, 9) }); n++; } }
    saveIcons(); renderIcons(); setSideTab('icons'); toast(t('{0} Process-Icons importiert', n), 'ok');
  } catch (e) { toast('Import fehlgeschlagen: ' + e.message, 'err'); }
}

// ---------- Info-Panel ----------
function renderInfo() {
  const box = $('#infoBody'); if (!box) return; box.innerHTML = '';
  const v = activeView();
  if (!v) { box.append(el('p', { class: 'muted pad', text: 'Kein Bild geöffnet.' })); return; }
  const k = fitsKV(v.fits), scale = k.XPIXSZ && k.FOCALLEN ? 206.265 * k.XPIXSZ / k.FOCALLEN : null;
  const rows = [['Bezeichner', v.id], ['Größe', `${v.img.w} × ${v.img.h} px`], ['Kanäle', v.img.nc > 1 ? 'RGB (3)' : 'Graustufen (1)'], ['Datentyp', '32-Bit Gleitkomma [0,1]'],
    ['Speicher', `${(v.img.bytes / 1048576).toFixed(1)} MB`], ['Quelle', v.source || '–'], ['CFA-Muster', v.meta.bayer || '–'], ['Maske', v.mask ? `${v.mask.id}${v.mask.inverted ? ' (invertiert)' : ''}` : '–'],
    ['STF', v.stf.enabled ? (v.stf.linked ? 'aktiv, verknüpft' : 'aktiv, Kanäle einzeln') : 'aus'], ['Bildmaßstab', scale ? `${scale.toFixed(3)} ″/px` : '–']];
  if (v.meta.weight !== undefined) rows.push(['Subframe-Gewicht', fmt(v.meta.weight, 3) + (v.meta.approved === false ? ' (abgelehnt)' : '')]);
  if (v.info && v.info.note) rows.push(['Hinweis', v.info.note]);
  box.append(el('table', { class: 'kv' }, ...rows.map(r => el('tr', {}, el('th', { text: r[0] }), el('td', { text: r[1] })))));
  const hc = el('canvas', { class: 'mini-hist', width: 560, height: 140, 'aria-label': 'Histogramm' });
  box.append(el('h4', { text: 'Histogramm (logarithmisch)' }), hc);
  drawHistogram(hc, proxyOf(v), { log: true });
  const sb = el('div', { class: 'stat-out' });
  box.append(el('div', { class: 'row gap-s wrap' }, el('button', { class: 'btn ghost sm', text: 'Statistik berechnen', onclick: () => openProcess('Statistics') }), el('button', { class: 'btn ghost sm', text: 'FITS-Header bearbeiten', onclick: () => openFitsEditor(v) })), sb);
  box.append(el('h4', { text: `${t('FITS-Schlüsselwörter')} (${v.fits.length})` }));
  const ft = el('table', { class: 'fits-table' });
  for (const c of v.fits.slice(0, 200)) ft.append(el('tr', {}, el('td', { class: 'fk', text: c.k }), el('td', { class: 'fv', text: c.v === null ? '' : String(c.v) }), el('td', { class: 'fc', text: c.c || '' })));
  box.append(el('div', { class: 'fits-wrap' }, ft));
}
function openFitsEditor(v) {
  const list = el('div', { class: 'fits-edit' });
  const draw = () => {
    list.innerHTML = '';
    v.fits.forEach((c, i) => list.append(el('div', { class: 'fe-row' }, el('code', { text: c.k }), el('span', { class: 'fe-v', text: c.v === null ? (c.c || '') : String(c.v) }),
      el('button', { class: 'icon-btn sm', title: 'Löschen', html: svgIco('close', 12), onclick: () => { v.fits.splice(i, 1); draw(); } }))));
  };
  draw();
  const k = el('input', { class: 'inp', placeholder: 'SCHLÜSSEL', id: 'feKey', maxlength: 8, 'aria-label': 'Schlüssel' }), val = el('input', { class: 'inp', placeholder: 'Wert', id: 'feVal', 'aria-label': 'Wert' }), com = el('input', { class: 'inp', placeholder: 'Kommentar', id: 'feCom', 'aria-label': 'Kommentar' });
  const add = el('button', { class: 'btn ghost', text: 'Hinzufügen', onclick: () => {
    const key = k.value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, ''); if (!key) return;
    const n = Number(val.value), vv = val.value.trim() === '' ? null : isFinite(n) && val.value.trim() !== '' ? n : val.value === 'T' ? true : val.value === 'F' ? false : val.value;
    const ex = v.fits.find(c => c.k === key && key !== 'HISTORY' && key !== 'COMMENT'); if (ex) { ex.v = vv; ex.c = com.value; } else v.fits.push({ k: key, v: vv, c: com.value });
    k.value = val.value = com.value = ''; draw();
  } });
  openModal({ title: 'FITS-Header · ' + v.id, wide: true, body: el('div', {}, list, el('div', { class: 'fe-add' }, k, val, com, add)), actions: [{ label: 'Fertig', primary: true, onClick: () => renderInfo() }] });
}
// ---------- Erscheinungsbild: 'dark' (Standard) | 'light' | 'system' → Klasse theme-dark an <html> ----------
// splash.js setzt die Klasse schon vor dem ersten Bild; hier nur Wechsel (Einstellungen, System) und neu zeichnen.
const THEME_MQ = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: dark)') : null;
function applyTheme() {
  const pref = App.settings.theme || 'dark', dark = pref !== 'light' && (pref !== 'system' || !!(THEME_MQ && THEME_MQ.matches));
  const root = document.documentElement, was = root.classList.contains('theme-dark');
  root.classList.toggle('theme-dark', dark);
  // Knopf in der Kopfzeile: zeigt, wohin er umschaltet (Sonne im dunklen, Mond im hellen Design)
  const b = typeof $ === 'function' && $('#qTheme');
  if (b) { b.innerHTML = svgIco(dark ? 'sun' : 'moon', 20); b.title = dark ? 'Zu hellem Design wechseln' : 'Zu dunklem Design wechseln'; b.setAttribute('aria-pressed', dark ? 'true' : 'false'); }
  if (was !== dark) redrawCharts();
}
// Auswahl speichern und anwenden (Kopfzeilen-Knopf, Menü „Fenster → Erscheinungsbild“, Einstellungen)
function setTheme(v) { App.settings.theme = v; store.set('settings', App.settings); applyTheme(); }
const themeIsDark = () => document.documentElement.classList.contains('theme-dark');
if (THEME_MQ) { const f = () => applyTheme(); if (THEME_MQ.addEventListener) THEME_MQ.addEventListener('change', f); else if (THEME_MQ.addListener) THEME_MQ.addListener(f); }
// Diagramme zeichnen mit den aktuellen Farben – nach einem Wechsel von Thema oder Rotlicht neu zeichnen
function redrawCharts() {
  try { refreshPanels(); } catch (e) { /* noch nicht aufgebaut */ }
  if (App.dialogs) for (const d of App.dialogs.values()) { try { if (d.widget && d.state) { if (d.widget.draw) d.widget.draw(d); if (d.widget.drawGraph) d.widget.drawGraph(d); } } catch (e) { /* Widget ohne Diagramm */ } }
  try { if (typeof renderAssistant === 'function' && App.assist && $('#assist') && !$('#assist').hidden) renderAssistant(); } catch (e) { /* */ }
  try { if (CAP.afUi && CAP.afUi.last) capDrawVCurve(...CAP.afUi.last); } catch (e) { /* Aufnahme nicht geöffnet */ }
  try { skyDraw(); skyDrawAlt(); } catch (e) { /* Himmel nicht geöffnet */ }
}
// Farben für Histogramme, Kurven und Plots aus den Tokens: hell → dunkle Kanalfarben, 'multiply'; dunkel/Rotlicht → helle Farben, 'lighter'
function chartPal() {
  const cs = getComputedStyle(document.documentElement), v = (k, d) => (cs.getPropertyValue(k) || '').trim() || d;
  const dark = v('--chart-mode', 'dark') !== 'light';
  return {
    dark, blend: dark ? 'lighter' : 'multiply',
    bg: v('--chart-bg', '#1b1c1d'), grid: v('--grid', 'rgba(128,128,128,0.15)'), ink: v('--ink', '#e4e5e6'), muted: v('--muted', '#a3a7aa'),
    faint: v('--faint', '#7d8286'), line2: v('--line-2', '#63676b'), raise: v('--raise', '#3b3e40'), accent: v('--accent', '#e0a840'), sel: v('--sel', '#6ba5dc'),
    rgb: dark ? ['rgba(255,110,100,0.75)', 'rgba(110,225,140,0.7)', 'rgba(110,160,255,0.75)'] : ['rgba(220,70,55,0.5)', 'rgba(40,165,85,0.45)', 'rgba(55,105,225,0.5)'],
    mono: dark ? 'rgba(228,229,230,0.78)' : 'rgba(26,27,28,0.42)',
    area: a => (dark ? 'rgba(228,229,230,' : 'rgba(26,27,28,') + a + ')', // neutrale Fläche (Histogramm hinter Kurven)
    dim: dark ? 'rgba(0,0,0,0.45)' : 'rgba(26,27,28,0.10)',
    ch: dark ? { K: '#e4e5e6', R: '#ff7a6b', G: '#7ee39a', B: '#7fb0ff', L: '#e8e2c8', a: '#f39ad0', b: '#f2d36b', c: '#c9a6ff', H: '#ffb15c', S: '#68d8e8' }
      : { K: '#1a1b1c', R: '#d03a2c', G: '#25934c', B: '#2d66cc', L: '#5c574b', a: '#c03d8c', b: '#b07d00', c: '#7650c9', H: '#cc6a12', S: '#12899b' }
  };
}
function drawHistogram(cv, img, o = {}) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, bins = Math.min(512, W), P = chartPal();
  ctx.clearRect(0, 0, W, H); ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = P.grid; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) { const x = Math.round(W * i / 4) + 0.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  const cols = img.nc >= 3 ? P.rgb : [P.mono];
  const hs = img.ch.slice(0, cols.length).map(c => { const h = new Float64Array(bins); const st = Math.max(1, Math.floor(c.length / 1.5e6)); for (let i = 0; i < c.length; i += st) h[Math.min(bins - 1, Math.max(0, Math.floor(c[i] * bins)))]++; return h; });
  let mx = 0; for (const h of hs) for (let i = 1; i < bins - 1; i++) mx = Math.max(mx, o.log ? Math.log1p(h[i]) : h[i]);
  ctx.globalCompositeOperation = P.blend;
  hs.forEach((h, c) => {
    ctx.fillStyle = cols[c]; ctx.beginPath(); ctx.moveTo(0, H);
    for (let i = 0; i < bins; i++) { const v = o.log ? Math.log1p(h[i]) : h[i]; ctx.lineTo(i / bins * W, H - Math.min(1, v / (mx || 1)) * (H - 4)); }
    ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
  });
  ctx.globalCompositeOperation = 'source-over';
  return hs;
}

// ---------- Konsole ----------
function appendLogUI(e) {
  const box = $('#consoleList'); if (!box) return;
  const t = e.t.toTimeString().slice(0, 8);
  box.append(el('div', { class: 'log-row ' + e.level }, el('span', { class: 'log-t', text: t }), el('span', { class: 'log-m', text: e.msg })));
  while (box.children.length > 1500) box.firstChild.remove();
  box.scrollTop = box.scrollHeight;
  if (e.level === 'err' && App.sideTab !== 'console') { const b = $('.side-tab[data-tab="console"]'); if (b) b.classList.add('alert'); }
}

// ---------- Kopfzeile an die Breite anpassen ----------
// Stufe für Stufe kompakter (Untertitel, Abstände, Leitfaden, Reiter-Texte, Assistent, Logo-Text), bis nichts überläuft.
// Leitfaden und Assistent bleiben über das Menü „Werkzeuge“ erreichbar.
const TOPBAR_FIT_MAX = 7;
function fitTopbar() {
  const tb = $('.topbar'); if (!tb) return;
  for (let i = 1; i <= TOPBAR_FIT_MAX; i++) tb.classList.remove('fit' + i);
  for (let i = 1; i <= TOPBAR_FIT_MAX && tb.scrollWidth > tb.clientWidth + 1; i++) tb.classList.add('fit' + i);
}

// ---------- Arbeitsbereiche: Bearbeitung | Aufnahme ----------
// Aufnahme ersetzt links den Prozess-Explorer durch das Aufnahme-Panel; Bildfläche, Verlauf und Konsole bleiben.
function setAppMode(mode, opts = {}) {
  mode = mode === 'capture' ? 'capture' : 'edit';
  const prev = App.mode; App.mode = mode;
  if (mode === 'capture') buildCapture();
  $('#app').classList.toggle('mode-capture', mode === 'capture');
  $$('.mode-tab').forEach(b => { const on = b.dataset.mode === mode; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
  store.set('appMode', mode);
  if (isMobile()) { closeDrawers(); if (mode === 'capture' && opts.drawer !== false) openDrawer('explorer'); }
  if (prev !== mode) capOnMode(mode);
}

// ---------- Schubladen (mobil) ----------
// „Prozesse“ unten links öffnet im Arbeitsbereich Aufnahme das Aufnahme-Panel
const drawerEl = which => which === 'explorer' ? (App.mode === 'capture' ? $('#capturePanel') : $('#explorer')) : $('#side');
function openDrawer(which) {
  closeDrawers(which);
  const d = drawerEl(which);
  d.classList.add('open'); $('#drawerBack').hidden = false;
  if (which !== 'explorer') setSideTab(which);
  $$('.bn-btn').forEach(b => b.classList.toggle('on', b.dataset.open === which));
}
function closeDrawers(except) {
  for (const d of [$('#explorer'), $('#capturePanel'), $('#side')]) d.classList.remove('open');
  $('#drawerBack').hidden = true; $$('.bn-btn').forEach(b => b.classList.remove('on'));
}


