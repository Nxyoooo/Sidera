// =====================================================================
//  KI-Labor: Dialog-Widget mit Modellstatus, Verlaufskurve und Modellverwaltung
// =====================================================================
WIDGETS.ailab = {
  mount(d, box) {
    const S = d.state;
    S.status = el('div', { class: 'ai-status' });
    S.canvas = el('canvas', { class: 'ai-chart', width: 600, height: 150, 'aria-label': 'Verlauf des Trainingsverlusts' });
    S.hist = []; S.cap = el('div', { class: 'muted sm ai-cap', text: 'Noch kein Training in dieser Sitzung.' });
    const fileIn = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
    fileIn.addEventListener('change', async () => {
      const f = fileIn.files[0]; fileIn.value = ''; if (!f) return;
      try { const net = await aiImportModel(f); d.params.net = net; d.syncControls(); toast(`${AI_NETS[net].title}: ${t('importiertes Modell ist jetzt aktiv')}`); } catch (e) { toast(e.message, 'err'); }
      this.refresh(d);
    });
    box.append(S.status, S.canvas, S.cap, el('div', { class: 'row gap-s wrap ai-btns' },
      el('button', { class: 'btn ghost xs', text: 'Modell exportieren', title: 'Aktives Modell als JSON-Datei speichern', onclick: () => aiExportModel(d.params.net).catch(e => toast(e.message, 'err')) }),
      el('button', { class: 'btn ghost xs', text: 'Importieren …', title: 'Sidera-Modelldatei (.json) laden und aktivieren', onclick: () => fileIn.click() }),
      el('button', { class: 'btn ghost xs', text: 'Werksmodell', title: 'Eigenes Modell löschen und zum vortrainierten Werksmodell zurückkehren', onclick: () => {
        const net = d.params.net;
        if (!AI.custom[net]) return toast(`${AI_NETS[net].title}: ${t('Werksmodell ist bereits aktiv')}`);
        confirmModal('Werksmodell wiederherstellen', t('Das eigene Modell ({0}) wird aus diesem Browser gelöscht. Vorher exportieren, falls du es behalten willst.', AI_NETS[net].title), 'Löschen', async () => { await aiDeleteCustom(net); toast('Werksmodell aktiv'); this.refresh(d); });
      } }),
      el('button', { class: 'btn ghost xs', text: 'Trainingsdaten', title: 'Mit welchen echten Aufnahmen die Werksmodelle trainiert wurden', onclick: () => openModal({ title: 'Trainingsdaten der KI-Werksmodelle', wide: true, body: aiCreditsBody() }) }), fileIn));
    S.listener = ev => {
      if (ev.net && ev.net !== d.params.net) return;
      if (ev.type === 'start') { S.hist = []; S.cap.textContent = 'Training läuft …'; }
      if (ev.type === 'progress') { S.hist.push(ev.avg); S.cap.textContent = `${t('Schritt')} ${ev.step}/${ev.steps} · ${t('Verlust')} ${ev.avg.toFixed(4)} (${t('gleitender Mittelwert')})`; this.draw(d); }
      if (ev.type === 'end' || ev.type === 'model') this.refresh(d);
    };
    AI.listeners.add(S.listener);
    this.refresh(d);
  },
  unmount(d) { AI.listeners.delete(d.state.listener); },
  update(d, k) { if (k === 'net') { d.state.hist = []; d.state.cap.textContent = 'Noch kein Training in dieser Sitzung.'; this.refresh(d); } },
  sync(d) { this.refresh(d); },
  viewChanged(d) {
    const v = activeView();
    if (v && (!d.params.src || !App.views.has(d.params.src))) { d.params.src = v.id; d.syncControls(); }
  },
  async refresh(d) {
    const net = d.params.net, S = d.state; let rec = null;
    try { rec = await aiGetModel(net, 'auto'); } catch (e) { /* */ }
    S.status.innerHTML = '';
    S.status.append(el('b', { text: AI_NETS[net].title + ' · ' + t('aktiv') + ': ' }), el('span', { text: rec ? aiModelLabel(rec) : t('kein Modell verfügbar') }));
    this.draw(d);
  },
  draw(d) {
    const c = d.state.canvas, g = c.getContext && c.getContext('2d'); if (!g) return;
    const W = c.width, H = c.height, h = d.state.hist, cs = getComputedStyle(document.documentElement);
    const fg = cs.getPropertyValue('--muted').trim() || '#9aa', ac = cs.getPropertyValue('--accent').trim() || '#e8a33d', grid = cs.getPropertyValue('--line').trim() || 'rgba(128,128,128,.25)';
    g.clearRect(0, 0, W, H); g.font = '20px system-ui, sans-serif'; g.fillStyle = fg;
    if (h.length < 2) { g.fillText(t('Verlust-Kurve erscheint beim Training'), 16, H / 2 + 7); return; }
    const lo = Math.min(...h), hi = Math.max(...h), l0 = Math.log(Math.max(1e-9, lo)), l1 = Math.log(Math.max(1e-9, hi)) + 1e-9;
    g.strokeStyle = grid; g.lineWidth = 1; for (let i = 1; i < 4; i++) { g.beginPath(); g.moveTo(0, H * i / 4); g.lineTo(W, H * i / 4); g.stroke(); }
    g.strokeStyle = ac; g.lineWidth = 3; g.beginPath();
    const X0 = 96;
    h.forEach((v, i) => { const x = X0 + (W - X0 - 10) * i / (h.length - 1), y = 12 + (H - 24) * (1 - (Math.log(Math.max(1e-9, v)) - l0) / (l1 - l0 || 1)); if (i) g.lineTo(x, y); else g.moveTo(x, y); });
    g.stroke(); g.fillStyle = fg; g.fillText(hi.toFixed(4), 8, 26); g.fillText(lo.toFixed(4), 8, H - 10);
  }
};
