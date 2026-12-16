// =====================================================================
//  Projekt speichern / öffnen (Datei-Menü, Strg+⇧+S) und Vorher/Nachher-Vergleich (Taste V halten).
//  Dateiformat und Prüfung: 79p_project.js.
// =====================================================================

// ---------- Projekt speichern ----------
// Je Bild: Ausgangszustand, aktueller Stand, der Stand davor (für Vorher/Nachher) und alle Stände nach Schritten
// ohne Prozess (z. B. Malen) – alles andere rechnet der Verlauf beim Zurückgehen aus den gespeicherten Parametern nach.
function projectViews(compact) {
  return App.order.map(id => App.views.get(id)).filter(Boolean).map(v => {
    saveStfToEntry(v);
    const snaps = [], hist = compact ? [{ label: 'Gespeicherter Stand', proc: null, params: null, stf: deepClone(v.stf), time: Date.now() }] : v.hist;
    if (compact) snaps.push([0, v.img]);
    else v.hist.forEach((e, k) => { if (e.snap && (k === 0 || k === v.hIndex || k === v.hIndex - 1 || !e.proc || !PROCS[e.proc])) snaps.push([k, e.snap]); });
    if (!compact && !snaps.some(s => s[0] === v.hIndex)) snaps.push([v.hIndex, v.img]);
    const mask = v.mask ? { id: v.mask.id, inverted: !!v.mask.inverted } : null;
    return { id: v.id, snaps, hist, hIndex: compact ? 0 : v.hIndex, fits: v.fits, meta: v.meta, stf: v.stf, mask, preview: v.preview, source: v.source, info: v.info };
  });
}
function openProjectSave() {
  if (!App.views.size) return toast('Keine Bilder geöffnet');
  const name = el('input', { class: 'inp', id: 'projName', value: App.projectName || 'Sidera-Projekt' });
  const full = el('input', { type: 'checkbox', id: 'projHist', checked: true });
  const info = el('p', { class: 'muted sm' });
  const upd = () => {
    const P = projectBuild(projectViews(!full.checked));
    info.textContent = t('{0} Bilder · etwa {1} MB', App.views.size, Math.max(1, Math.round(P.bytes / 1048576)));
  };
  full.addEventListener('change', upd); upd();
  openModal({ title: 'Projekt speichern', body: el('div', { class: 'form' },
    el('div', { class: 'field' }, el('label', { for: 'projName', text: 'Dateiname' }), name),
    el('label', { class: 'prm-bool', for: 'projHist' }, full, el('span', { text: 'Verlauf mitspeichern (Ausgangszustand + alle Schritte)' })),
    el('p', { class: 'muted sm', text: 'Speichert alle offenen Bilder mit STF, Masken, Vorschau-Rechtecken und FITS-Kopf in einer .sidera-Datei. Mit „Projekt öffnen“ geht es später genau dort weiter.' }), info),
  actions: [{ label: 'Abbrechen' }, { label: 'Speichern', primary: true, onClick: () => { saveProject(name.value, !full.checked); } }] });
}
async function saveProject(name, compact = false) {
  if (App.busy) return toast('Bitte warten – ein Prozess läuft noch');
  if (!App.views.size) return toast('Keine Bilder geöffnet');
  compareEnd();
  const job = new Job((f, m) => setBusy(f, m)); showBusy('Projekt speichern', job);
  try {
    const P = projectBuild(projectViews(compact), { active: App.activeId });
    // Datei Stück für Stück zusammensetzen: kurze Kopien, die Oberfläche bleibt bedienbar
    let blob = new Blob([P.head]), i = 0;
    for (const part of P.parts) { blob = new Blob([blob, part]); await job.step(++i / P.parts.length, t('Bilddaten')); }
    const base = sanitizeId(String(name || 'Sidera-Projekt').replace(/\.sidera$/i, '')) || 'Sidera-Projekt';
    App.projectName = base;
    await saveBlob(base + '.sidera', blob);
    log(t('Projekt gespeichert: {0} ({1} Bilder, {2} MB)', base + '.sidera', App.views.size, (P.bytes / 1048576).toFixed(1)), 'ok');
  } catch (e) { if (!e.cancelled) { log(e.message, 'err'); toast(e.message, 'err'); } }
  finally { hideBusy(); }
}

// ---------- Projekt öffnen ----------
// Liest erst den Kopf (geprüft gegen die Dateigröße), dann jedes Bild Kanal für Kanal direkt aus der Datei
async function openProjectFile(f, job) {
  const own = !job;
  if (own) { if (App.busy) return toast('Bitte warten – ein Prozess läuft noch'); job = new Job((x, m) => setBusy(x, m)); showBusy('Projekt öffnen', job); }
  try {
    const len = projectPrelude(new Uint8Array(await f.slice(0, PROJECT_PRE).arrayBuffer()));
    if (PROJECT_PRE + len > f.size) throw new Error(t('Projektdatei unvollständig'));
    const P = projectParseHead(new Uint8Array(await f.slice(PROJECT_PRE, PROJECT_PRE + len).arrayBuffer()), f.size);
    const read = new Map(), total = P.views.reduce((s, v) => s + v.snaps.length, 0) || 1, ids = new Map(), made = [];
    let done = 0;
    const load = async s => {
      if (read.has(s.pos)) return read.get(s.pos);
      const n = s.w * s.h, img = new Img(s.w, s.h, s.nc, []);
      for (let c = 0; c < s.nc; c++) {
        const ab = await f.slice(s.pos + c * n * 4, s.pos + (c + 1) * n * 4).arrayBuffer();
        if (ab.byteLength !== n * 4) throw new Error(t('Projektdatei unvollständig'));
        img.ch.push(new Float32Array(ab));
      }
      read.set(s.pos, img); return img;
    };
    for (const pv of P.views) {
      const snap = new Map();
      for (const s of pv.snaps) { await job.step(done++ / total, pv.id); snap.set(s.k, await load(s)); }
      const cur = snap.get(pv.hIndex);
      const v = addView(cur, { id: pv.id, fits: pv.fits, meta: pv.meta, info: pv.info, source: pv.source, created: pv.hist[0].label || 'Ausgangszustand', autoSTF: !pv.stf, activate: false });
      ids.set(pv.id, v.id); made.push([v, pv]);
      v.hist = pv.hist.map((e, k) => ({ label: e.label || (e.proc || ''), proc: e.proc, params: e.params, mask: e.mask, stf: e.stf, time: e.time, snap: snap.get(k) || null, keep: k === 0 }));
      v.hIndex = pv.hIndex;
      if (pv.stf) { v.stf = pv.stf; v.invalidate(); }
      const p = pv.preview; if (p && p.w >= 2 && p.h >= 2 && p.x >= 0 && p.y >= 0 && p.x + p.w <= cur.w && p.y + p.h <= cur.h) v.preview = p;
    }
    // Masken erst jetzt verknüpfen (Bezeichner können sich beim Öffnen geändert haben)
    for (const [v, pv] of made) {
      for (const e of v.hist) if (e.mask) e.mask = ids.has(e.mask.id) ? { id: ids.get(e.mask.id), inverted: e.mask.inverted } : null;
      if (pv.mask && ids.has(pv.mask.id)) { v.mask = { id: ids.get(pv.mask.id), inverted: pv.mask.inverted }; if (!maskImgOf(v)) v.mask = null; }
    }
    enforceHistoryBudget();
    const act = (P.active && ids.get(P.active)) || (made.length ? made[made.length - 1][0].id : null);
    if (act) setActive(act);
    App.projectName = f.name.replace(/\.sidera$/i, '');
    log(t('Projekt geöffnet: {0} ({1} Bilder, gespeichert mit Sidera {2})', f.name, made.length, P.app || '?'), 'ok');
    render(); refreshPanels(); if (typeof refreshViewbar === 'function') refreshViewbar();
    return made.length;
  } catch (e) {
    if (e.cancelled) return 0;
    log(`${f.name}: ${e.message}`, 'err'); toast(`${f.name}: ${e.message}`, 'err'); return 0;
  } finally { if (own) hideBusy(); }
}
function pickProjectFile() {
  const inp = el('input', { type: 'file', accept: '.sidera', hidden: true });
  inp.addEventListener('change', () => { const f = inp.files[0]; inp.remove(); if (f) openProjectFile(f); });
  document.body.append(inp); inp.click();
}

// ---------- Vorher/Nachher ----------
// Solange V gedrückt ist (oder bis zum zweiten Klick im Menü), zeigt das aktive Bild den Stand vor dem letzten Schritt.
// Die Anzeige-Zwischenspeicher beider Stände bleiben erhalten – das Umschalten ist sofort da.
function compareStart() {
  const v = activeView(); if (!v || App.busy || App.compare) return false;
  if (v.hIndex < 1) { toast('Noch kein Bearbeitungsschritt zum Vergleichen'); return false; }
  const prev = v.hist[v.hIndex - 1].snap;
  if (!prev) { toast('Der vorherige Stand ist nicht mehr im Speicher – im Verlauf darauf klicken, um ihn neu zu berechnen'); return false; }
  const c = v._cmp && v._cmp.prev === prev && v._cmp.cur === v.img ? v._cmp : { prev, cur: v.img, disp: null };
  v._cmp = c;
  App.compare = { v, label: v.hist[v.hIndex - 1].label || t('Ausgangszustand'), disp: v.disp, rt: v.rt };
  if (!c.disp) { c.disp = Object.assign({}, v.disp, { dirty: true, base: null, small: null, smallFor: null, proxy: null, proxyFor: null, detail: null, maskBase: null, maskDetail: null, lutKey: null, luts: null }); }
  v.img = prev; v.disp = c.disp; v.rt = null;
  if (prev.w !== c.cur.w || prev.h !== c.cur.h) v.needFit = true;
  render(); return true;
}
function compareEnd() {
  const C = App.compare; if (!C) return;
  App.compare = null;
  const v = C.v, c = v._cmp;
  if (c) { c.disp = v.disp; v.img = c.cur; }
  v.disp = C.disp; v.rt = C.rt;
  if (c && (c.prev.w !== c.cur.w || c.prev.h !== c.cur.h)) v.needFit = true;
  render();
}
function compareToggle() { if (App.compare) compareEnd(); else compareStart(); }
// Hinweis im Bild, solange der Vergleich läuft
function drawCompareBadge(v, ctx) {
  const C = App.compare; if (!C || C.v !== v) return;
  const txt = t('Vorher: {0}', C.label);
  ctx.font = '600 12px "Sidera Sans", system-ui, sans-serif';
  const w = ctx.measureText(txt).width + 16;
  ctx.fillStyle = 'rgba(15,13,11,0.82)'; ctx.fillRect(10, 10, w, 24);
  ctx.fillStyle = '#d97757'; ctx.fillRect(10, 10, 3, 24);
  ctx.fillStyle = '#f1ece4'; ctx.fillText(txt, 18, 26);
}
