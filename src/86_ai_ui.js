// =====================================================================
//  KI-Labor: Dialog-Widget mit Modellstatus, Verlaufskurve und Versionsverwaltung
//  (Versionen wählen, exportieren, eigene löschen, neue Werksversionen laden)
// =====================================================================
WIDGETS.ailab = {
  mount(d, box) {
    const S = d.state;
    S.status = el('div', { class: 'ai-status' });
    S.canvas = el('canvas', { class: 'ai-chart', width: 600, height: 150, 'aria-label': 'Verlauf des Trainingsverlusts' });
    S.hist = []; S.cap = el('div', { class: 'muted sm ai-cap', text: 'Noch kein Training in dieser Sitzung.' });
    S.vers = el('div', { class: 'ai-vers', role: 'radiogroup', 'aria-label': 'KI-Versionen' });
    S.sync = el('div', { class: 'muted sm ai-sync' });
    const fileIn = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files[0]; fileIn.value = ''; if (!f) return;
      try { const { net, rec } = await aiImportModel(f); d.params.net = net; d.syncControls(); toast(t('{0} importiert und aktiv', aiVersionName(rec))); } catch (e) { toast(e.message, 'err'); }
      this.refresh(d);
    });
    const auto = el('input', { type: 'checkbox', id: 'aiAutoDl' }); auto.checked = aiPrefs().auto !== false;
    auto.addEventListener('change', () => aiSetPrefs(p => { p.auto = auto.checked; }));
    S.checkBtn = el('button', { class: 'btn ghost xs', text: 'Nach neuen Versionen suchen', title: 'Modellliste auf GitHub abrufen und neue Werksversionen laden', onclick: () => this.checkNow(d) });
    box.append(S.status, S.canvas, S.cap,
      el('div', { class: 'ai-vers-head' }, el('span', { text: 'KI-Versionen' }), el('small', { class: 'muted', text: 'Gewählte Version gilt für alle Prozesse mit „Aktive Version“' })),
      S.vers,
      el('div', { class: 'row gap-s wrap ai-btns' }, S.checkBtn,
        el('button', { class: 'btn ghost xs', text: 'Importieren …', title: 'Sidera-Modelldatei (.json) als neue eigene Version laden', onclick: () => fileIn.click() }),
        el('button', { class: 'btn ghost xs', text: 'Trainingsdaten', title: 'Mit welchen echten Aufnahmen die Werksmodelle trainiert wurden', onclick: () => openModal({ title: 'Trainingsdaten der KI-Werksmodelle', wide: true, body: aiCreditsBody() }) }), fileIn),
      el('label', { class: 'prm prm-bool ai-auto', for: 'aiAutoDl' }, auto, el('span', { text: 'Neue KI-Versionen beim Start automatisch laden' })),
      S.sync);
    S.listener = ev => {
      if (ev.type === 'sync') { this.refresh(d); return; }
      if (ev.net && ev.net !== d.params.net) return;
      if (ev.type === 'start') { S.hist = []; S.cap.textContent = t('Training läuft …'); }
      if (ev.type === 'progress') { S.hist.push(ev.avg); S.cap.textContent = `${t('Schritt')} ${ev.step}/${ev.steps} · ${t('Verlust')} ${ev.avg.toFixed(4)} (${t('gleitender Mittelwert')})`; this.draw(d); }
      if (ev.type === 'end' || ev.type === 'model') this.refresh(d);
    };
    AI.listeners.add(S.listener);
    this.refresh(d);
  },
  unmount(d) { AI.listeners.delete(d.state.listener); },
  update(d, k) { if (k === 'net') { d.state.hist = []; d.state.cap.textContent = t('Noch kein Training in dieser Sitzung.'); this.refresh(d); } },
  sync(d) { this.refresh(d); },
  viewChanged(d) {
    const v = activeView();
    if (v && (!d.params.src || !App.views.has(d.params.src))) { d.params.src = v.id; d.syncControls(); }
  },
  async checkNow(d) {
    const S = d.state; S.checkBtn.disabled = true;
    try {
      const r = await aiSyncModels();
      if (r.state === 'offline') toast('Keine Internetverbindung – Sidera sucht beim nächsten Start wieder nach neuen KI-Versionen.', 'warn');
      else if (r.state === 'error') toast(t('Modellliste nicht erreichbar: {0}', r.error), 'warn');
      else if (r.added.length) toast(t('Neu geladen: {0}', r.added.map(aiVersionName).join(', ')), 'ok');
      else if (!r.failed.length) toast('Alle KI-Versionen sind aktuell.');
      if (r.failed.length) toast(t('Nicht geladen: {0}', r.failed.map(f => `${AI_NETS[f.net].title} ${f.version} (${f.error})`).join(', ')), 'err');
    } finally { S.checkBtn.disabled = false; this.refresh(d); }
  },
  async refresh(d) {
    const net = d.params.net, S = d.state; let rec = null;
    try { rec = await aiGetModel(net, 'auto'); } catch (e) { /* */ }
    if (!S.status.isConnected && !S.vers.isConnected) return;
    S.status.innerHTML = '';
    S.status.append(el('b', { text: AI_NETS[net].title + ' · ' + t('aktiv') + ': ' }), el('span', { text: rec ? aiModelLabel(rec) : t('kein Modell verfügbar') }));
    this.renderVersions(d, rec);
    this.renderSync(d);
    this.draw(d);
  },
  renderVersions(d, activeRec) {
    const net = d.params.net, S = d.state, act = aiActiveId(net), name = 'aiv_' + net;
    S.vers.innerHTML = '';
    const row = (id, label, sub, actions, notes) => {
      const rid = 'aiv_' + net + '_' + id.replace(/\W/g, '_'), rb = el('input', { type: 'radio', name, id: rid, value: id, checked: act === id });
      rb.addEventListener('change', () => { if (rb.checked) { aiSetActive(net, id); toast(t('{0}: aktiv ist jetzt {1}', AI_NETS[net].title, id === 'neu' ? t('die neueste Werksversion') : label)); } });
      return el('div', { class: 'ai-ver' + (act === id ? ' on' : ''), title: notes || null }, el('label', { for: rid }, rb, el('span', { class: 'ai-ver-name', text: label }), sub ? el('small', { text: sub }) : null), el('span', { class: 'ai-ver-act' }, ...actions));
    };
    const newest = aiNewest(net, 'werk');
    S.vers.append(row('neu', t('Immer die neueste Werksversion'), newest ? t('zurzeit {0}', aiVersionName(newest)) : '', []));
    // Werksversionen nach Nummer (noch nicht geladene aus der Modellliste an ihrer Stelle, mit „Laden“), dann eigene
    const items = aiVersions(net).map(r => ({ n: r.kind === 'werk' ? r.n : -1, r }));
    if (AI.manifest) for (const e of AI.manifest) if (e.net === net && !AI.vers[net].has('werk:' + e.version)) items.push({ n: e.version, e });
    items.sort((a, b) => b.n - a.n || (a.r && b.r ? b.r.n - a.r.n : 0));
    for (const { r, e } of items) {
      if (e) {
        S.vers.append(el('div', { class: 'ai-ver off', title: aiNotes(e.notes) || null }, el('label', {}, el('span', { class: 'ai-ver-name', text: `${AI_NETS[net].title} ${e.version}` }), el('small', { text: [e.date, t('noch nicht geladen')].filter(Boolean).join(' · ') })),
          el('span', { class: 'ai-ver-act' }, el('button', { class: 'btn ghost xs', text: 'Laden', onclick: async ev => { ev.target.disabled = true; try { const rec = await aiDownloadEntry(e); toast(t('{0} geladen', aiVersionName(rec)), 'ok'); } catch (err) { toast(err.message, 'err'); ev.target.disabled = false; } this.refresh(d); } }))));
        continue;
      }
      const m = r.meta || {}, bits = [m.date, r.kind === 'werk' ? t(r.src === 'eingebettet' ? 'im Programm' : 'heruntergeladen') : t(r.src === 'import' ? 'importiert' : 'im KI-Labor trainiert')];
      if (m.val && m.val.l1_out > 0 && m.valBefore && m.valBefore.l1_out > 0 && r.kind === 'werk') { const pc = 100 * (m.val.l1_out / m.valBefore.l1_out - 1); bits.push(t('Fehler {0} % ggü. Vorversion', (pc < 0 ? '−' : '+') + Math.abs(pc).toFixed(1))); }
      if (m.images) bits.push(t('{0} Bilder', m.images));
      const acts = [el('button', { class: 'btn ghost xs', text: 'Export', title: 'Diese Version als JSON-Datei speichern', onclick: () => aiExportModel(net, r.id).catch(err => toast(err.message, 'err')) })];
      if (r.kind === 'eigen') acts.push(el('button', { class: 'btn ghost xs', text: 'Löschen', title: 'Diese eigene Version aus diesem Browser löschen', onclick: () => confirmModal('Version löschen', t('„{0}“ wird aus diesem Browser gelöscht. Vorher exportieren, falls du sie behalten willst.', aiVersionName(r)), 'Löschen', async () => { await aiDeleteVersion(net, r.id); toast(t('{0} gelöscht', aiVersionName(r))); this.refresh(d); }) }));
      S.vers.append(row(r.id, aiVersionName(r), bits.filter(Boolean).join(' · '), acts, aiNotes(m.notes)));
    }
  },
  renderSync(d) {
    const S = AI.sync, box = d.state.sync, when = S.at ? new Date(S.at).toLocaleString(I18N.lang === 'de' ? 'de-DE' : I18N.lang, { dateStyle: 'short', timeStyle: 'short' }) : '';
    box.textContent = S.state === 'busy' ? t('Suche nach neuen KI-Versionen …')
      : S.state === 'offline' ? t('Offline – neue KI-Versionen werden geladen, sobald eine Internetverbindung besteht.')
      : S.state === 'error' ? t('Modellliste nicht erreichbar: {0}', S.error)
      : S.at ? t('Zuletzt geprüft: {0}', when) + (S.added.length ? ' · ' + t('neu geladen: {0}', S.added.map(aiVersionName).join(', ')) : '') : '';
  },
  draw(d) {
    const c = d.state.canvas, g = c.getContext && c.getContext('2d'); if (!g) return;
    const W = c.width, H = c.height, h = d.state.hist, cs = getComputedStyle(document.documentElement);
    const fg = cs.getPropertyValue('--muted').trim() || '#9aa', ac = cs.getPropertyValue('--accent').trim() || '#e9573a', grid = cs.getPropertyValue('--line').trim() || 'rgba(128,128,128,.25)';
    g.clearRect(0, 0, W, H); g.font = '20px "Sidera Sans", system-ui, sans-serif'; g.fillStyle = fg;
    if (h.length < 2) { g.fillText(t('Verlust-Kurve erscheint beim Training'), 16, H / 2 + 7); return; }
    const lo = Math.min(...h), hi = Math.max(...h), l0 = Math.log(Math.max(1e-9, lo)), l1 = Math.log(Math.max(1e-9, hi)) + 1e-9;
    g.strokeStyle = grid; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, H * i / 4); g.lineTo(W, H * i / 4); g.stroke(); }
    g.strokeStyle = ac; g.lineWidth = 3; g.beginPath();
    const X0 = 96;
    h.forEach((v, i) => { const x = X0 + (W - X0 - 10) * i / (h.length - 1), y = 12 + (H - 24) * (1 - (Math.log(Math.max(1e-9, v)) - l0) / (l1 - l0 || 1)); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke(); g.fillStyle = fg; g.fillText(hi.toFixed(4), 8, 26); g.fillText(lo.toFixed(4), 8, H - 10);
  }
};

// Auswahllisten „KI-Version“ in offenen Prozessdialogen nachführen, wenn Versionen dazukommen oder wechseln
function refreshDynamicParams() {
  if (!App.dialogs) return;
  for (const dl of App.dialogs.values()) for (const c of dl.ctrls.values()) if (c.q && c.q.dyn && c.refresh) c.refresh();
}
AI.listeners.add(ev => { if (ev.type === 'model' || ev.type === 'sync') refreshDynamicParams(); });
