// =====================================================================
//  Prozessdialoge: generische Parameter-Oberfläche, Echtzeitvorschau,
//  Bereichsvorschau, Berichte und spezielle Widgets
// =====================================================================

const WIDGETS = {};
let _dlgZ = 50, _dlgCount = 0;

class ProcDialog {
  constructor(procId, params, icon) {
    this.proc = procId; this.def = PROCS[procId]; this.icon = icon || null;
    this.params = procParamsMerged(procId, params);
    this.rt = false; this.ctrls = new Map(); this.groups = []; this.state = {};
    this.widget = this.def.widget ? WIDGETS[this.def.widget] || null : null;
    const v = activeView();
    if (!params && this.def.init && v) { try { this.def.init(this.params, v.img); } catch (e) { /* optional */ } }
    this.build();
  }
  build() {
    const d = this.def, kind = d.kind;
    const root = this.root = el('section', { class: 'dlg', role: 'dialog', 'aria-label': d.id });
    this.descEl = el('p', { class: 'dlg-desc', text: d.desc }); this.descEl.hidden = !!store.get('seenDesc_' + d.id, false);
    const head = el('header', { class: 'dlg-head' },
      el('span', { class: 'dlg-ico', html: procIco(d.id, 16) }),
      el('div', { class: 'dlg-titles', title: catLabel(d.cat) }, el('h3', { text: d.id })),
      el('button', { class: 'icon-btn sm info-btn', title: 'Erklärung: was der Prozess kann und wie er funktioniert', 'aria-label': 'Erklärung', text: 'i', onclick: () => openProcHelp(d.id, { fromDialog: true }) }),
      el('button', { class: 'icon-btn sm only-mobile', title: 'Größe', 'aria-label': 'Dialoggröße umschalten', text: '⇕', onclick: () => { root.classList.toggle('tall'); requestAnimationFrame(updateOcclusion); } }),
      el('button', { class: 'icon-btn sm', title: 'Schließen', 'aria-label': 'Schließen', html: svgIco('close', 14), onclick: () => this.close() }));
    store.set('seenDesc_' + d.id, true);
    this.wbox = el('div', { class: 'dlg-widget' }); this.pbox = el('div', { class: 'dlg-params' });
    this.reportEl = el('div', { class: 'dlg-report' }); this.reportEl.hidden = true;
    this.errEl = el('div', { class: 'dlg-err' }); this.errEl.hidden = true;
    const body = el('div', { class: 'dlg-body' }, this.descEl, this.widget ? this.wbox : null, this.pbox, this.errEl, this.reportEl);
    const foot = el('footer', { class: 'dlg-foot' });
    foot.append(el('button', { class: 'btn ghost sm', title: 'Aktuelle Einstellungen als Process-Icon speichern (wiederverwendbar, per Drag & Drop anwendbar)', html: '◭<span class="hide-m"> Icon</span>', 'aria-label': 'Als Process-Icon speichern', onclick: () => this.saveIcon() }),
      el('button', { class: 'btn ghost sm', title: 'Standardwerte', text: '↺', 'aria-label': 'Zurücksetzen', onclick: () => this.reset() }));
    if (d.realtime) {
      const cb = el('input', { type: 'checkbox', id: 'rt_' + d.id }); cb.addEventListener('change', () => this.toggleRT(cb.checked)); this.rtBox = cb;
      foot.append(el('label', { class: 'rt-toggle', for: 'rt_' + d.id, title: 'Echtzeitvorschau (verkleinert) im Bildfenster' }, cb, el('span', { text: 'Echtzeit' })));
    }
    if ((kind === 'view') && !d.geometry && !d.noPreview) foot.append(el('button', { class: 'btn ghost sm', title: 'Auf das Vorschau-Rechteck (oder den sichtbaren Ausschnitt) anwenden, ohne das Bild zu verändern', text: 'Vorschau', onclick: () => this.previewRegion() }));
    foot.append(el('span', { class: 'spacer' }));
    this.targetEl = el('span', { class: 'dlg-target' }); if (kind !== 'global') foot.append(this.targetEl);
    const label = kind === 'global' ? 'Ausführen' : kind === 'create' ? 'Erzeugen' : kind === 'analysis' ? 'Messen' : 'Anwenden';
    this.applyBtn = el('button', { class: 'btn primary', text: label, onclick: () => this.apply() }); foot.append(this.applyBtn);
    this.chip = el('div', { class: 'preview-chip' }, el('span', { text: 'Vorschau aktiv' }), el('button', { class: 'btn ghost sm', text: 'Verwerfen', onclick: () => this.clearPreview() })); this.chip.hidden = true;
    root.append(head, this.chip, body, foot);
    $('#dialogLayer').append(root);
    if (!isMobile()) {
      const n = _dlgCount++ % 6, side = $('#side'), sw = side && side.offsetWidth ? side.offsetWidth : 0;
      root.style.right = (sw + 8 + n * 22) + 'px'; this.place($('#canvasWrap').getBoundingClientRect().top + 8 + n * 24);
      this.makeDraggable(head);
    }
    if (this.widget) this.widget.mount(this, this.wbox);
    this.renderParams(); this.refreshTarget();
    root.addEventListener('pointerdown', () => this.focus(), true);
    root.addEventListener('keydown', e => { if (e.key === 'Escape') this.close(); });
  }
  // Oberkante setzen; die Höhe endet am Fensterrand, damit die Knopfleiste immer erreichbar bleibt (beim Hochziehen wächst der Dialog)
  place(top) {
    this.root.style.top = top + 'px';
    if (this.topMin === undefined || top < this.topMin) { this.topMin = top; this.root.style.setProperty('--dlg-top', top + 'px'); }
  }
  makeDraggable(handle) {
    let sx, sy, ox, oy, drag = false;
    handle.addEventListener('pointerdown', e => {
      if (e.target.closest('button')) return;
      drag = true; handle.setPointerCapture(e.pointerId); const r = this.root.getBoundingClientRect();
      sx = e.clientX; sy = e.clientY; ox = r.left; oy = r.top; this.root.style.right = 'auto';
    });
    handle.addEventListener('pointermove', e => {
      if (!drag) return;
      this.root.style.left = clamp(ox + e.clientX - sx, 0, innerWidth - 80) + 'px'; this.place(clamp(oy + e.clientY - sy, 28, innerHeight - 40));
    });
    handle.addEventListener('pointerup', () => { drag = false; });
  }
  focus() {
    if (App.focusDlg === this && this.root.classList.contains('focused')) return;
    $$('.dlg.focused').forEach(d => d.classList.remove('focused'));
    this.root.classList.add('focused'); this.root.style.zIndex = ++_dlgZ; App.focusDlg = this; render();
  }
  digits(q) { return q.digits ?? (q.t === 'int' ? 0 : q.step < 0.001 ? 5 : q.step < 0.01 ? 4 : q.step < 0.1 ? 3 : q.step < 1 ? 2 : 1); }
  makeControl(q) {
    const id = 'p_' + this.proc + '_' + (q.k || Math.random().toString(36).slice(2));
    if (q.t === 'info') return { el: el('p', { class: 'prm-info', text: q.l }), set() {} };
    if (q.t === 'num' || q.t === 'int') {
      const lo = q.min, hi = q.max, lg = q.log && lo > 0;
      const toPos = v => 1000 * (lg ? (Math.log(Math.max(lo, v)) - Math.log(lo)) / (Math.log(hi) - Math.log(lo)) : (v - lo) / (hi - lo));
      const fromPos = p => { let v = lg ? Math.exp(Math.log(lo) + (Math.log(hi) - Math.log(lo)) * p / 1000) : lo + (hi - lo) * p / 1000; if (q.t === 'int') v = Math.round(v); else v = +v.toFixed(this.digits(q)); return clamp(v, lo, hi); };
      const num = el('input', { type: 'number', id, class: 'inp num', step: q.t === 'int' ? 1 : q.step || 'any', min: lo, max: hi, inputmode: 'decimal' });
      const rng = el('input', { type: 'range', class: 'rng', min: 0, max: 1000, step: 1, 'aria-label': q.l, tabindex: '-1' });
      const set = v => { num.value = q.t === 'int' ? String(Math.round(v)) : (+v).toFixed(this.digits(q)); rng.value = String(clamp(toPos(v), 0, 1000)); };
      rng.addEventListener('input', () => { const v = fromPos(+rng.value); num.value = q.t === 'int' ? String(v) : v.toFixed(this.digits(q)); this.change(q.k, v); });
      num.addEventListener('change', () => { let v = parseFloat(String(num.value).replace(',', '.')); if (!isFinite(v)) v = this.params[q.k]; v = clamp(q.t === 'int' ? Math.round(v) : v, lo, hi); set(v); this.change(q.k, v); });
      const top = el('div', { class: 'prm-top' }, el('label', { for: id, text: q.l, title: q.tip || '' }), num);
      if (q.action === 'median') top.append(el('button', { class: 'btn ghost xs', title: 'Median der Luminanz des aktiven Bildes übernehmen', text: 'Median', onclick: () => { const v = activeView(); if (!v) return; const m = +medianOf(sampleOf(luminanceOf(v.img), 1e6)).toFixed(5); set(m); this.change(q.k, m); } }));
      return { el: el('div', { class: 'prm prm-num' }, top, rng), set };
    }
    if (q.t === 'bool') {
      const cb = el('input', { type: 'checkbox', id });
      cb.addEventListener('change', () => this.change(q.k, cb.checked));
      return { el: el('label', { class: 'prm prm-bool', for: id }, cb, el('span', { text: q.l })), set: v => { cb.checked = !!v; } };
    }
    if (q.t === 'select') {
      const s = el('select', { id, class: 'inp' });
      // q.dyn: Liste kann sich zur Laufzeit ändern (z. B. neue KI-Versionen) – unbekannter Wert bleibt als Eintrag sichtbar
      const fill = () => {
        const cur = this.params[q.k], opts = q.opts; s.innerHTML = '';
        for (const [v, l] of opts) s.append(el('option', { value: v, text: l }));
        if (cur !== undefined && !opts.some(o => o[0] === cur)) s.append(el('option', { value: cur, text: cur + ' – ' + t('nicht vorhanden') }));
        if (cur !== undefined) s.value = cur;
      };
      fill();
      s.addEventListener('change', () => this.change(q.k, s.value));
      return { el: el('div', { class: 'prm prm-sel' }, el('label', { for: id, text: q.l }), s), set: v => { if (q.dyn) fill(); s.value = v; }, refresh: q.dyn ? fill : undefined };
    }
    if (q.t === 'view') {
      const s = el('select', { id, class: 'inp' });
      const fill = () => {
        const cur = this.params[q.k], av = activeView(); s.innerHTML = '';
        if (q.optional || !App.views.size) s.append(el('option', { value: '', text: q.optional ? '(keins)' : '(kein Bild offen)' }));
        for (const id2 of App.order) {
          const w = App.views.get(id2); if (!w) continue;
          if (q.filter === 'mono' && w.img.nc !== 1) continue;
          if (q.filter === 'color' && w.img.nc < 3) continue;
          if (q.filter === 'same' && av && !w.img.sameSize(av.img)) continue;
          s.append(el('option', { value: id2, text: `${id2} · ${w.img.w}×${w.img.h}${w.img.nc > 1 ? ' RGB' : ''}` }));
        }
        if (cur && [...s.options].some(o => o.value === cur)) s.value = cur;
        else { const g = guessView(q, this.params); s.value = g && [...s.options].some(o => o.value === g) ? g : (s.options[0] ? s.options[0].value : ''); this.params[q.k] = s.value; }
      };
      s.addEventListener('change', () => this.change(q.k, s.value));
      return { el: el('div', { class: 'prm prm-sel' }, el('label', { for: id, text: q.l }), s), set: () => fill(), refresh: fill };
    }
    if (q.t === 'views') {
      const list = el('div', { class: 'views-list', id });
      const fill = () => {
        list.innerHTML = ''; const cur = new Set(this.params[q.k] || []);
        if (!App.views.size) list.append(el('p', { class: 'muted sm', text: 'Keine Bilder geöffnet.' }));
        for (const id2 of App.order) {
          const w = App.views.get(id2), cid = id + '_' + id2, cb = el('input', { type: 'checkbox', id: cid, checked: cur.has(id2) });
          cb.addEventListener('change', () => { const s2 = new Set(this.params[q.k] || []); cb.checked ? s2.add(id2) : s2.delete(id2); this.change(q.k, App.order.filter(x => s2.has(x))); });
          list.append(el('label', { class: 'vl-item', for: cid }, cb, el('span', { text: id2 }), el('small', { text: `${w.img.w}×${w.img.h}${w.img.nc > 1 ? ' RGB' : ''}${w.meta.weight !== undefined ? ' · w ' + fmt(w.meta.weight, 2) : ''}` })));
        }
        this.params[q.k] = (this.params[q.k] || []).filter(x => App.views.has(x));
      };
      const all = el('button', { class: 'btn ghost xs', text: 'Alle', onclick: () => { this.change(q.k, App.order.slice()); fill(); } });
      const none = el('button', { class: 'btn ghost xs', text: 'Keine', onclick: () => { this.change(q.k, []); fill(); } });
      const same = el('button', { class: 'btn ghost xs', text: 'Wie aktives', title: 'Alle Bilder mit der Größe des aktiven Bildes', onclick: () => { const av = activeView(); if (!av) return; this.change(q.k, App.order.filter(x => App.views.get(x).img.sameSize(av.img))); fill(); } });
      return { el: el('div', { class: 'prm prm-views' }, el('div', { class: 'prm-top' }, el('label', { text: q.l }), el('span', { class: 'row gap-s' }, all, same, none)), list), set: () => fill(), refresh: fill };
    }
    if (q.t === 'text' || q.t === 'expr') {
      const inp = q.t === 'expr' ? el('textarea', { id, class: 'inp code', rows: 3, spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' }) : el('input', { id, type: 'text', class: 'inp', spellcheck: 'false', autocapitalize: 'off' });
      inp.addEventListener('input', () => this.change(q.k, inp.value, true));
      inp.addEventListener('focus', () => { this.state.lastExpr = inp; });
      return { el: el('div', { class: 'prm prm-text' }, el('label', { for: id, text: q.l }), inp), set: v => { inp.value = v ?? ''; }, input: inp };
    }
    return { el: el('div'), set() {} };
  }
  renderParams() {
    this.pbox.innerHTML = ''; this.ctrls.clear(); this.groups = [];
    let cur = null, gb = null, gi = 0;
    for (const q of this.def.params) {
      if (q.t === 'hidden') continue;
      const c = this.makeControl(q); c.q = q;
      if (q.g) {
        if (q.g !== cur) { cur = q.g; gb = el('details', { class: 'prm-group' }, el('summary', { text: q.g })); if (gi++ < 2) gb.open = true; this.pbox.append(gb); this.groups.push({ box: gb, ctrls: [] }); }
        gb.append(c.el); this.groups[this.groups.length - 1].ctrls.push(c);
      } else { cur = null; this.pbox.append(c.el); }
      this.ctrls.set(q.k || ('_' + this.ctrls.size), c);
      if (q.k) c.set(this.params[q.k]);
    }
    this.refreshVisibility();
  }
  refreshVisibility() {
    for (const c of this.ctrls.values()) c.el.hidden = !!(c.q.when && !c.q.when(this.params));
    for (const g of this.groups) g.box.hidden = g.ctrls.every(c => c.el.hidden);
  }
  syncControls() { for (const [k, c] of this.ctrls) if (c.q.k) c.set(this.params[c.q.k]); this.refreshVisibility(); }
  change(k, v, quiet) {
    this.params[k] = v; this.errEl.hidden = true;
    this.refreshVisibility();
    if (this.widget && this.widget.update) this.widget.update(this, k);
    this.scheduleRT();
  }
  setParams(p) { this.params = procParamsMerged(this.proc, p); this.syncControls(); if (this.widget && this.widget.sync) this.widget.sync(this); this.scheduleRT(); }
  reset() { const v = activeView(); this.params = procDefaults(this.proc); if (this.def.init && v) try { this.def.init(this.params, v.img); } catch (e) { /* */ } this.syncControls(); if (this.widget && this.widget.sync) this.widget.sync(this); this.scheduleRT(); }
  refreshTarget() {
    const v = activeView();
    this.targetEl.textContent = v ? '→ ' + v.id : '→ kein Bild';
    this.targetEl.title = v ? 'Wird auf das aktive Bild angewendet' : '';
    for (const c of this.ctrls.values()) if (c.refresh) c.refresh();
    if (this.widget && this.widget.viewChanged) this.widget.viewChanged(this);
    if (this.rt) this.scheduleRT();
  }
  saveIcon() { addIcon(this.proc, this.params); }
  showError(msg) { this.errEl.textContent = msg; this.errEl.hidden = false; }
  async apply() {
    if (this.rt) { this.toggleRT(false); if (this.rtBox) this.rtBox.checked = false; }
    this.clearPreview();
    const opts = {}; if (this.def.widget === 'batch') opts.batch = this.state.batch;
    if (this.widget && this.widget.beforeApply) this.widget.beforeApply(this);
    const res = await runProcess(this.proc, this.params, opts);
    if (res && res.report) this.showReport(res.report);
    if (this.widget && this.widget.afterApply) this.widget.afterApply(this, res);
    if (this.icon) { this.icon.params = deepClone(this.params); saveIcons(); }
  }
  showReport(rep) {
    const r = this.reportEl; r.hidden = false; r.innerHTML = '';
    const tbl = el('table', { class: 'report' }, el('thead', {}, el('tr', {}, ...rep.columns.map(c => el('th', { text: c })))), el('tbody', {}, ...rep.rows.map(row => el('tr', {}, ...row.map(c => el('td', { text: c }))))));
    r.append(el('div', { class: 'report-head' }, el('h4', { text: rep.title }), el('button', { class: 'btn ghost xs', text: 'Kopieren', onclick: () => copyText(rep.columns.join('\t') + '\n' + rep.rows.map(x => x.join('\t')).join('\n')) })), el('div', { class: 'report-wrap' }, tbl));
    log(rep.title + ': ' + rep.rows.slice(0, 12).map(x => x.join(' ')).join(' | '));
  }
  toggleRT(on) {
    this.rt = on;
    if (!on) { for (const v of App.views.values()) if (v.rt && v.rt.dlg === this) v.rt = null; render(); }
    else { for (const d of App.dialogs.values()) if (d !== this && d.rt) { d.rt = false; if (d.rtBox) d.rtBox.checked = false; } this.scheduleRT(); }
  }
  scheduleRT() {
    if (!this.rt) return;
    if (this._rtBusy) { this._rtPending = true; return; }
    this._rtBusy = true;
    requestAnimationFrame(async () => {
      try { await this.computeRT(); }
      catch (e) { this.showError(e.message); this.toggleRT(false); if (this.rtBox) this.rtBox.checked = false; }
      finally { this._rtBusy = false; if (this._rtPending) { this._rtPending = false; this.scheduleRT(); } }
    });
  }
  async computeRT() {
    const v = activeView(); if (!v || !this.rt) return;
    const px = proxyOf(v), def = this.def, params = deepClone(this.params);
    // Langsame Vorschauen (> 40 ms) rechnet der Rechen-Thread, damit Regler und Bild flüssig bleiben
    let r;
    if (this._rtWorker && computeEligible(def)) {
      try { r = await computeRTRun(def, px, params, v); }
      catch (e) { if (!e.fallback) throw e; if (!e.killed) this._rtWorker = false; r = undefined; }
      if (activeView() !== v || !this.rt) return;
    }
    if (r === undefined) {
      const t0 = now(), rctx = makeCtx(v, NOJOB); rctx.proxyK = v.disp.proxyK || 1; // Verkleinerungsfaktor: Radien in Pixeln passend skalieren
      r = await def.run.call(def, px, params, rctx);
      if (this._rtWorker === undefined && now() - t0 > 40) this._rtWorker = true;
    }
    if (r instanceof Img) r = { img: r };
    if (!r || !r.img) return;
    let out = r.img;
    if (v.mask && !def.geometry) { const m = maskImgOf(v); if (m) { if (v.disp.mpFor !== m || v.disp.mpK !== v.disp.proxyK) { v.disp.mp = v.disp.proxyK > 1 ? blockAverage(m, v.disp.proxyK) : m; v.disp.mpFor = m; v.disp.mpK = v.disp.proxyK; } if (v.disp.mp.sameSize(px)) out = blendMask(px, out, v.disp.mp, v.mask.inverted); } }
    if (!this.rt) return;
    v.rt = { canvas: imgToCanvas(out, def.stretch ? stfLUTs(v, true) : stfLUTs(v), v.rt && v.rt.canvas), dlg: this };
    render();
  }
  async previewRegion() {
    const v = activeView(); if (!v) return toast('Kein Bild aktiv');
    let r = v.preview;
    if (!r) {
      const g = geom(v), x0 = clamp(-g.ox / g.z, 0, v.img.w), y0 = clamp(-g.oy / g.z, 0, v.img.h), x1 = clamp((g.W - g.ox) / g.z, 0, v.img.w), y1 = clamp((g.H - g.oy) / g.z, 0, v.img.h);
      const cw = Math.min(900, x1 - x0), ch = Math.min(900, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
      r = { x: Math.round(cx - cw / 2), y: Math.round(cy - ch / 2), w: Math.max(8, Math.round(cw)), h: Math.max(8, Math.round(ch)) };
    }
    const res = await runProcess(this.proc, this.params, { region: r });
    if (!res || !res.img) return;
    v.regionPreview = { ...r, canvas: imgToCanvas(res.img, this.def.stretch ? stfLUTs(v, true) : stfLUTs(v)), dlg: this };
    this.chip.hidden = false; render();
  }
  clearPreview() { for (const v of App.views.values()) if (v.regionPreview && v.regionPreview.dlg === this) v.regionPreview = null; this.chip.hidden = true; render(); }
  close() {
    this.toggleRT(false); this.clearPreview();
    if (this.widget && this.widget.unmount) this.widget.unmount(this);
    this.root.remove(); App.dialogs.delete(this.proc); requestAnimationFrame(updateOcclusion);
    if (App.focusDlg === this) { const rest = [...App.dialogs.values()]; App.focusDlg = rest[rest.length - 1] || null; if (App.focusDlg) App.focusDlg.root.classList.add('focused'); }
    render();
  }
}
function guessView(q, params) {
  const ids = App.order, find = re => ids.find(id => re.test(id));
  const av = activeView();
  switch (q.k) {
    case 'ha': return find(/h(a|alpha)/i); case 'oiii': return find(/o(iii|3)/i); case 'sii': return find(/s(ii|2)/i);
    case 'lum': return find(/^(l|lum|luminan)/i) || find(/_L$/);
    case 'reference': return av ? av.id : ids[0];
    case 'ch0': return find(/_(R|L|H)$/); case 'ch1': return find(/_(G|a|c|S)$/); case 'ch2': return find(/_(B|b|h|V|I)$/);
  }
  return '';
}
function openProcess(id, params, icon) {
  id = procCanon(id);
  if (!PROCS[id]) return toast('Unbekannter Prozess: ' + id, 'err');
  const ex = App.dialogs.get(id);
  if (ex) { if (params) ex.setParams(params); if (icon) ex.icon = icon; ex.focus(); return ex; }
  if (isMobile()) for (const d of [...App.dialogs.values()]) d.close();
  const d = new ProcDialog(id, params, icon); App.dialogs.set(id, d); d.focus();
  requestAnimationFrame(updateOcclusion);
  return d;
}
function refreshDialogsForView() { for (const d of App.dialogs.values()) d.refreshTarget(); }
function copyText(t) {
  try { navigator.clipboard.writeText(t).then(() => toast('In die Zwischenablage kopiert', 'ok'), () => toast('Kopieren nicht möglich', 'err')); }
  catch (e) { toast('Kopieren nicht möglich', 'err'); }
}

// ---------- Hilfsfunktionen für Diagramme ----------
function prepCanvas(cv) {
  const dpr = window.devicePixelRatio || 1, W = cv.clientWidth || cv.width, H = cv.clientHeight || cv.height;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); return { ctx, W, H };
}
function histOf(arr, bins = 512) { const h = new Float64Array(bins), st = Math.max(1, Math.floor(arr.length / 1e6)); for (let i = 0; i < arr.length; i += st) h[Math.min(bins - 1, Math.max(0, Math.floor(arr[i] * bins)))]++; return h; }
function drawHistBars(ctx, h, W, H, color, logS, x0 = 0, x1 = 1) {
  const bins = h.length; let mx = 0;
  for (let i = 1; i < bins - 1; i++) { const b = i / bins; if (b < x0 || b > x1) continue; mx = Math.max(mx, logS ? Math.log1p(h[i]) : h[i]); }
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H);
  for (let i = 0; i < bins; i++) { const b = (i + 0.5) / bins; if (b < x0 || b > x1) continue; const v = logS ? Math.log1p(h[i]) : h[i]; ctx.lineTo((b - x0) / (x1 - x0) * W, H - Math.min(1, v / (mx || 1)) * (H - 6)); }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}
function drawGrid(ctx, W, H, n = 4, P = chartPal()) {
  ctx.strokeStyle = P.grid; ctx.lineWidth = 1;
  for (let i = 1; i < n; i++) { const x = Math.round(W * i / n) + 0.5, y = Math.round(H * i / n) + 0.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
}
// Kanalfarben der Diagramme kommen aus chartPal().ch (hell/dunkel/Rotlicht)

// ---------- Widget: Histogramm-Transformation ----------
WIDGETS.histogram = {
  mount(d, box) {
    d.state.ch = 'K'; d.state.log = true;
    const v = activeView(), color = v && v.img.nc >= 3;
    d.state.seg = el('div', { class: 'seg', role: 'tablist' }, ...['K', 'R', 'G', 'B'].map(c => el('button', { class: 'seg-btn', 'data-ch': c, text: c === 'K' ? 'RGB/K' : c, onclick: () => { d.state.ch = c; this.sync(d); } })));
    d.state.cv = el('canvas', { class: 'ht-canvas', 'aria-label': 'Histogramm mit Reglern' });
    d.state.info = el('div', { class: 'ht-info' });
    const mk = (key, label, lo, hi) => { const n = el('input', { type: 'number', class: 'inp num', step: 0.00001, min: lo, max: hi, id: 'ht_' + key, inputmode: 'decimal' }); n.addEventListener('change', () => { const ch = d.state.ch, val = clamp(parseFloat(n.value.replace(',', '.')) || 0, lo, hi); d.params[ch + key] = val; this.fix(d, key); d.change(ch + key, d.params[ch + key]); this.sync(d); }); return [el('label', { for: 'ht_' + key, text: label }), n]; };
    const [l0, n0] = mk('c0', 'Schatten', 0, 1), [l1, n1] = mk('m', 'Mitteltöne', 0.00001, 0.99999), [l2, n2] = mk('c1', 'Lichter', 0, 1);
    d.state.nums = { c0: n0, m: n1, c1: n2 };
    const fields = el('div', { class: 'ht-fields' }, el('div', {}, l0, n0), el('div', {}, l1, n1), el('div', {}, l2, n2));
    const btns = el('div', { class: 'row gap-s wrap' },
      el('button', { class: 'btn ghost xs', text: 'Von STF übernehmen', onclick: () => this.fromSTF(d) }),
      el('button', { class: 'btn ghost xs', text: 'Auto', title: 'Automatische Streckung (STF-Algorithmus)', onclick: () => { const v2 = activeView(); if (!v2) return; const p = autoSTFParams(v2.img, true)[0]; Object.assign(d.params, { Kc0: +p.c0.toFixed(6), Km: +p.m.toFixed(6), Kc1: 1 }); for (const c of 'RGB') Object.assign(d.params, { [c + 'c0']: 0, [c + 'm']: 0.5, [c + 'c1']: 1 }); d.change('Km', d.params.Km); this.sync(d); } }),
      el('button', { class: 'btn ghost xs', text: 'Kanal zurücksetzen', onclick: () => { const c = d.state.ch; Object.assign(d.params, { [c + 'c0']: 0, [c + 'm']: 0.5, [c + 'c1']: 1 }); d.change(c + 'm', 0.5); this.sync(d); } }),
      el('label', { class: 'prm-bool inline' }, el('input', { type: 'checkbox', checked: true, onchange: e => { d.state.log = e.target.checked; this.draw(d); } }), el('span', { text: 'log' })));
    box.append(d.state.seg, d.state.cv, d.state.info, fields, btns);
    if (!color) d.state.seg.hidden = true;
    this.initPointer(d);
    this.viewChanged(d);
  },
  fix(d, key) { const c = d.state.ch; let c0 = d.params[c + 'c0'], c1 = d.params[c + 'c1']; if (c1 <= c0 + 1e-5) { if (key === 'c0') c0 = Math.max(0, c1 - 1e-5); else c1 = Math.min(1, c0 + 1e-5); } d.params[c + 'c0'] = c0; d.params[c + 'c1'] = c1; },
  fromSTF(d) {
    const v = activeView(); if (!v) return;
    if (!v.stf.enabled) { toast('Für dieses Bild ist keine STF aktiv'); return; }
    if (v.stf.linked || v.img.nc < 3) { const s = v.stf.ch[0]; Object.assign(d.params, { Kc0: s.c0, Km: s.m, Kc1: s.c1 }); for (const c of 'RGB') Object.assign(d.params, { [c + 'c0']: 0, [c + 'm']: 0.5, [c + 'c1']: 1 }); }
    else { Object.assign(d.params, { Kc0: 0, Km: 0.5, Kc1: 1 }); 'RGB'.split('').forEach((c, i) => { const s = v.stf.ch[i]; Object.assign(d.params, { [c + 'c0']: s.c0, [c + 'm']: s.m, [c + 'c1']: s.c1 }); }); }
    d.change('Km', d.params.Km); this.sync(d); toast('STF-Parameter übernommen – „Anwenden“ macht die Streckung dauerhaft', 'ok');
  },
  viewChanged(d) {
    const v = activeView();
    d.state.hist = v ? proxyOf(v).ch.map(c => histOf(c, 512)) : null;
    d.state.lum = v && v.img.nc >= 3 ? histOf(luminanceOf(proxyOf(v)), 512) : (d.state.hist ? d.state.hist[0] : null);
    if (d.state.seg) d.state.seg.hidden = !(v && v.img.nc >= 3);
    this.sync(d);
  },
  sync(d) {
    const c = d.state.ch;
    $$('.seg-btn', d.state.seg).forEach(b => b.classList.toggle('on', b.dataset.ch === c));
    for (const k of ['c0', 'm', 'c1']) d.state.nums[k].value = (+d.params[c + k]).toFixed(5);
    this.draw(d);
  },
  update(d) { this.sync(d); },
  draw(d) {
    const cv = d.state.cv; if (!cv.isConnected) return;
    const { ctx, W, H } = prepCanvas(cv), c = d.state.ch, padB = 18, HH = H - padB, P = chartPal();
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, HH);
    drawGrid(ctx, W, HH, 4, P);
    const hs = d.state.hist;
    if (hs) {
      ctx.globalCompositeOperation = P.blend;
      if (c === 'K') { if (hs.length >= 3) P.rgb.forEach((col, i) => drawHistBars(ctx, hs[i], W, HH, col, d.state.log)); else drawHistBars(ctx, hs[0], W, HH, P.mono, d.state.log); }
      else drawHistBars(ctx, hs['RGB'.indexOf(c)] || hs[0], W, HH, P.ch[c] + (P.dark ? '99' : '80'), d.state.log);
      ctx.globalCompositeOperation = 'source-over';
    }
    const c0 = d.params[c + 'c0'], m = d.params[c + 'm'], c1 = d.params[c + 'c1'];
    ctx.fillStyle = P.dim; ctx.fillRect(0, 0, c0 * W, HH); ctx.fillRect(c1 * W, 0, W - c1 * W, HH);
    ctx.strokeStyle = P.accent; ctx.lineWidth = 1.6; ctx.beginPath();
    for (let i = 0; i <= 200; i++) { const x = i / 200, y = htApply(x, c0, m, c1); if (i) ctx.lineTo(x * W, HH - y * (HH - 2)); else ctx.moveTo(x * W, HH - y * (HH - 2)); }
    ctx.stroke();
    const mx = c0 + m * (c1 - c0), tri = (x, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x * W, HH + 2); ctx.lineTo(x * W - 7, H - 1); ctx.lineTo(x * W + 7, H - 1); ctx.closePath(); ctx.fill(); ctx.strokeStyle = P.dark ? '#141413' : P.faint; ctx.lineWidth = 1; ctx.stroke(); };
    tri(c0, P.dark ? '#2a2b2c' : '#1b1c1d'); tri(mx, '#8c8f92'); tri(c1, P.dark ? '#f0f0f0' : '#ffffff');
    if (hs) {
      const h = c === 'K' ? d.state.lum : hs['RGB'.indexOf(c)] || hs[0], tot = h.reduce((a, b) => a + b, 0) || 1;
      let lo = 0, hi = 0; for (let i = 0; i < h.length; i++) { const b = (i + 0.5) / h.length; if (b < c0) lo += h[i]; if (b > c1) hi += h[i]; }
      d.state.info.textContent = `Abgeschnitten: Schatten ${(100 * lo / tot).toFixed(3)} % · Lichter ${(100 * hi / tot).toFixed(3)} %`;
    }
  },
  initPointer(d) {
    const cv = d.state.cv; let drag = null;
    const xOf = e => { const r = cv.getBoundingClientRect(); return clamp((e.clientX - r.left) / r.width, 0, 1); };
    cv.addEventListener('pointerdown', e => {
      const x = xOf(e), c = d.state.ch, c0 = d.params[c + 'c0'], m = d.params[c + 'm'], c1 = d.params[c + 'c1'], mx = c0 + m * (c1 - c0);
      const cand = [['c0', Math.abs(x - c0)], ['m', Math.abs(x - mx)], ['c1', Math.abs(x - c1)]].sort((a, b) => a[1] - b[1]);
      drag = cand[0][0]; cv.setPointerCapture(e.pointerId); this.move(d, drag, x);
    });
    cv.addEventListener('pointermove', e => { if (drag) this.move(d, drag, xOf(e)); });
    cv.addEventListener('pointerup', () => { drag = null; });
  },
  move(d, k, x) {
    const c = d.state.ch;
    if (k === 'm') { const c0 = d.params[c + 'c0'], c1 = d.params[c + 'c1']; d.params[c + 'm'] = clamp((x - c0) / Math.max(1e-6, c1 - c0), 0.00001, 0.99999); }
    else { d.params[c + k] = x; this.fix(d, k); }
    d.change(c + k, d.params[c + k]); this.sync(d);
  }
};

// ---------- Widget: Screen Transfer Function ----------
WIDGETS.stf = {
  mount(d, box) {
    d.state.rows = el('div', { class: 'stf-rows' });
    box.append(el('div', { class: 'row gap-s wrap' },
      el('button', { class: 'btn ghost xs', text: 'Auto (verknüpft)', onclick: () => { const v = activeView(); if (v) { applyAutoSTF(v, true); this.load(d); } } }),
      el('button', { class: 'btn ghost xs', text: 'Auto (einzeln)', onclick: () => { const v = activeView(); if (v) { applyAutoSTF(v, false); this.load(d); } } }),
      el('button', { class: 'btn ghost xs', text: 'Boost', title: 'Stärkere Auto-STF (Ziel-Hintergrund 0,35)', onclick: () => { const v = activeView(); if (!v) return; const p = autoSTFParams(v.img, v.stf.linked, -2.8, 0.35); v.stf.ch = [0, 1, 2].map(c => ({ ...p[Math.min(c, p.length - 1)] })); v.stf.enabled = true; v.invalidate(); render(); this.load(d); } }),
      el('button', { class: 'btn ghost xs', text: 'Aus', onclick: () => { const v = activeView(); if (v) { v.stf.enabled = false; v.invalidate(); render(); refreshViewbar(); this.load(d); } } })), d.state.rows,
    el('p', { class: 'prm-info', text: '„Anwenden“ überträgt die STF dauerhaft auf die Pixel (nichtlineare Streckung).' }));
    this.load(d);
  },
  load(d) {
    const v = activeView(), box = d.state.rows; box.innerHTML = '';
    if (!v) { box.append(el('p', { class: 'muted sm', text: 'Kein Bild aktiv.' })); return; }
    const n = v.img.nc >= 3 && !v.stf.linked ? 3 : 1, names = n === 3 ? ['R', 'G', 'B'] : ['RGB/K'];
    'RGB'.split('').forEach((c, i) => { const s = v.stf.ch[v.stf.linked ? 0 : i]; Object.assign(d.params, { [c + 'c0']: s.c0, [c + 'm']: s.m, [c + 'c1']: s.c1 }); });
    d.params.linked = v.stf.linked;
    for (let i = 0; i < n; i++) {
      const s = v.stf.ch[i], row = el('div', { class: 'stf-row' }, el('span', { class: 'stf-ch', style: { color: n === 3 ? `var(--ch-${'rgb'[i]})` : 'var(--ink)' }, text: names[i] }));
      for (const [k, lab, lo, hi] of [['c0', 'Schatten', 0, 1], ['m', 'Mitteltöne', 0.00001, 0.99999], ['c1', 'Lichter', 0, 1]]) {
        const id = `stf_${i}_${k}`, inp = el('input', { type: 'number', class: 'inp num', id, step: 0.00001, min: lo, max: hi, value: (+s[k]).toFixed(5), inputmode: 'decimal' });
        inp.addEventListener('change', () => {
          const val = clamp(parseFloat(inp.value.replace(',', '.')) || 0, lo, hi);
          const targets = n === 1 ? [0, 1, 2] : [i]; for (const t of targets) v.stf.ch[t][k] = val;
          v.stf.enabled = true; v.invalidate(); render(); refreshViewbar(); this.load(d);
        });
        row.append(el('label', { class: 'stf-f', for: id }, el('span', { text: lab }), inp));
      }
      box.append(row);
    }
    if (!v.stf.enabled) box.append(el('p', { class: 'muted sm', text: 'STF ist aus – Werte eingeben oder Auto wählen.' }));
  },
  viewChanged(d) { this.load(d); },
  sync(d) { this.load(d); },
  beforeApply(d) {
    const v = activeView(); if (!v) return;
    'RGB'.split('').forEach((c, i) => { const s = v.stf.enabled ? v.stf.ch[v.stf.linked ? 0 : i] : { c0: 0, m: 0.5, c1: 1 }; Object.assign(d.params, { [c + 'c0']: s.c0, [c + 'm']: s.m, [c + 'c1']: s.c1 }); });
  },
  afterApply(d) { this.load(d); }
};

// ---------- Widget: Kurven ----------
const CURVE_CHANNELS = [['K', 'RGB/K'], ['R', 'R'], ['G', 'G'], ['B', 'B'], ['L', 'L*'], ['a', 'a*'], ['b', 'b*'], ['c', 'c*'], ['H', 'H'], ['S', 'S']];
WIDGETS.curves = {
  mount(d, box) {
    d.state.ch = 'K'; d.state.sel = null;
    d.state.seg = el('div', { class: 'seg wrap' }, ...(d.def.curveChannels || CURVE_CHANNELS).map(([c, l]) => el('button', { class: 'seg-btn', 'data-ch': c, text: l, onclick: () => { d.state.ch = c; d.state.sel = null; this.sync(d); } })));
    d.state.cv = el('canvas', { class: 'curve-canvas', 'aria-label': 'Kurveneditor' });
    const px = el('input', { type: 'number', class: 'inp num', id: 'cv_x', step: 0.001, min: 0, max: 1, inputmode: 'decimal' }), py = el('input', { type: 'number', class: 'inp num', id: 'cv_y', step: 0.001, min: 0, max: 1, inputmode: 'decimal' });
    const setSel = () => { const pts = this.pts(d), i = d.state.sel; if (i === null || !pts[i]) return; let x = clamp(parseFloat(px.value) || 0, 0, 1), y = clamp(parseFloat(py.value) || 0, 0, 1); if (i === 0) x = 0; if (i === pts.length - 1 && pts[i][0] === 1) x = 1; pts[i] = [x, y]; this.commit(d); };
    px.addEventListener('change', setSel); py.addEventListener('change', setSel);
    d.state.px = px; d.state.py = py;
    box.append(d.state.seg, d.state.cv, el('div', { class: 'row gap-s wrap curve-tools' },
      el('label', { for: 'cv_x', text: 'x' }), px, el('label', { for: 'cv_y', text: 'y' }), py,
      el('button', { class: 'btn ghost xs', text: 'Punkt löschen', onclick: () => { const pts = this.pts(d), i = d.state.sel; if (i !== null && i > 0 && i < pts.length - 1) { pts.splice(i, 1); d.state.sel = null; this.commit(d); } } }),
      el('button', { class: 'btn ghost xs', text: 'Kurve zurücksetzen', onclick: () => { d.params.curves[d.state.ch] = [[0, 0], [1, 1]]; d.state.sel = null; this.commit(d); } }),
      el('button', { class: 'btn ghost xs', text: 'S-Kurve', title: 'Klassische Kontrastkurve', onclick: () => { d.params.curves[d.state.ch] = [[0, 0], [0.25, 0.18], [0.75, 0.82], [1, 1]]; this.commit(d); } })),
      el('p', { class: 'prm-info', text: 'Tippen fügt einen Punkt hinzu, Ziehen verschiebt ihn, Doppeltipp löscht ihn.' }));
    this.initPointer(d); this.viewChanged(d);
  },
  pts(d) { if (!d.params.curves) d.params.curves = IDENTITY_CURVES(); if (!d.params.curves[d.state.ch]) d.params.curves[d.state.ch] = [[0, 0], [1, 1]]; return d.params.curves[d.state.ch]; },
  commit(d) { const pts = this.pts(d); const s = d.state.sel !== null ? pts[d.state.sel] : null; pts.sort((a, b) => a[0] - b[0]); if (s) d.state.sel = pts.indexOf(s); d.change('curves', d.params.curves); this.sync(d); },
  viewChanged(d) {
    const v = activeView(); d.state.h = {};
    if (v) { const p = proxyOf(v); d.state.h.K = histOf(luminanceOf(p)); if (p.nc >= 3) { d.state.h.R = histOf(p.ch[0]); d.state.h.G = histOf(p.ch[1]); d.state.h.B = histOf(p.ch[2]); d.state.h.L = histOf(lightnessOf(p)); } else d.state.h.L = d.state.h.K; }
    this.sync(d);
  },
  sync(d) {
    $$('.seg-btn', d.state.seg).forEach(b => { const ch = b.dataset.ch; b.classList.toggle('on', ch === d.state.ch); b.classList.toggle('mod', !isIdentityCurve(d.params.curves && d.params.curves[ch])); });
    const pts = this.pts(d), i = d.state.sel;
    d.state.px.value = i !== null && pts[i] ? pts[i][0].toFixed(3) : ''; d.state.py.value = i !== null && pts[i] ? pts[i][1].toFixed(3) : '';
    this.draw(d);
  },
  update(d) { this.sync(d); },
  draw(d) {
    const cv = d.state.cv; if (!cv.isConnected) return;
    const { ctx, W, H } = prepCanvas(cv), ch = d.state.ch, P = chartPal(), col = P.ch[ch] || P.ch.K;
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H); drawGrid(ctx, W, H, 4, P);
    const h = d.state.h && d.state.h[ch]; if (h) drawHistBars(ctx, h, W, H, P.area(P.dark ? 0.16 : 0.09), true);
    ctx.strokeStyle = P.area(P.dark ? 0.3 : 0.25); ctx.setLineDash([3, 4]); ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W, 0); ctx.stroke(); ctx.setLineDash([]);
    if (d.def.curveBase && ch === 'K') { // Grundkurve aus den übrigen Reglern (Kontrast, Weiß/Schwarz, parametrische Kurve)
      let fb = null; try { fb = d.def.curveBase(d.params); } catch (e) { fb = null; }
      if (fb) { ctx.strokeStyle = P.sel; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.2; ctx.beginPath(); for (let i = 0; i <= 256; i++) { const x = i / 256, y = clamp01(fb(x)); if (i) ctx.lineTo(x * W, H - y * H); else ctx.moveTo(x * W, H - y * H); } ctx.stroke(); ctx.globalAlpha = 1; }
    }
    const pts = this.pts(d), lut = curveLUT(pts, d.params.interp);
    ctx.strokeStyle = col; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= 256; i++) { const x = i / 256, y = lutEval(lut, x); if (i) ctx.lineTo(x * W, H - y * H); else ctx.moveTo(x * W, H - y * H); }
    ctx.stroke();
    pts.forEach((p, i) => { ctx.fillStyle = i === d.state.sel ? P.accent : P.bg; ctx.strokeStyle = col; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(p[0] * W, H - p[1] * H, 5.5, 0, 2 * Math.PI); ctx.fill(); ctx.stroke(); });
  },
  initPointer(d) {
    const cv = d.state.cv; let drag = null, lastTap = { t: 0, i: -1 };
    const at = e => { const r = cv.getBoundingClientRect(); return [clamp((e.clientX - r.left) / r.width, 0, 1), clamp(1 - (e.clientY - r.top) / r.height, 0, 1), r]; };
    cv.addEventListener('pointerdown', e => {
      e.preventDefault();
      const [x, y, r] = at(e), pts = this.pts(d), tol = 14 / r.width;
      let i = pts.findIndex(p => Math.hypot(p[0] - x, (p[1] - y) * r.height / r.width) < tol);
      const t = performance.now();
      if (i >= 0 && lastTap.i === i && t - lastTap.t < 350 && i > 0 && i < pts.length - 1) { pts.splice(i, 1); d.state.sel = null; this.commit(d); lastTap = { t: 0, i: -1 }; return; }
      if (i < 0) { pts.push([x, y]); pts.sort((a, b) => a[0] - b[0]); i = pts.findIndex(p => p[0] === x && p[1] === y); }
      lastTap = { t, i }; d.state.sel = i; drag = i; cv.setPointerCapture(e.pointerId); this.commit(d); drag = d.state.sel;
    });
    cv.addEventListener('pointermove', e => {
      if (drag === null) return;
      const [x, y] = at(e), pts = this.pts(d), i = drag, lo = i > 0 ? pts[i - 1][0] + 0.004 : 0, hi = i < pts.length - 1 ? pts[i + 1][0] - 0.004 : 1;
      pts[i] = [i === 0 ? 0 : i === pts.length - 1 && pts[i][0] === 1 ? 1 : clamp(x, lo, hi), y];
      d.change('curves', d.params.curves); this.sync(d);
    });
    cv.addEventListener('pointerup', () => { drag = null; });
  }
};

// ---------- Widget: Raw-Entwicklung (Automatisch + Kurvenfenster RGB/R/G/B mit Grundkurve) ----------
const RAW_BASIC_KEYS = ['exposure', 'contrast', 'highlights', 'shadows', 'whites', 'blacks', 'texture', 'clarity', 'dehaze', 'vibrance', 'saturation', 'temp', 'tint'];
WIDGETS.rawdev = {
  mount(d, box) {
    const auto = el('button', { class: 'btn ghost xs', text: 'Automatisch', title: 'Schwarz, Weiß, Lichter und Tiefen aus dem Histogramm des aktiven Bildes setzen', onclick: () => {
      const v = activeView(); if (!v) return toast('Kein Bild aktiv');
      Object.assign(d.params, rawAutoTone(proxyOf(v))); d.syncControls(); this.sync(d); d.scheduleRT();
    } });
    const reset = el('button', { class: 'btn ghost xs', text: 'Grundeinstellungen zurücksetzen', onclick: () => {
      const def = procDefaults(d.proc); for (const k of RAW_BASIC_KEYS) d.params[k] = def[k]; d.syncControls(); this.sync(d); d.scheduleRT();
    } });
    // Punktkurve eingeklappt, damit die Regler ohne Scrollen sichtbar sind
    const det = el('details', { class: 'prm-group raw-curve' }, el('summary', { text: 'Punktkurve' }));
    det.addEventListener('toggle', () => { if (det.open) WIDGETS.curves.draw(d); });
    box.append(el('div', { class: 'row gap-s wrap curve-tools' }, auto, reset), det);
    WIDGETS.curves.mount(d, det);
  },
  viewChanged(d) { WIDGETS.curves.viewChanged(d); },
  sync(d) { WIDGETS.curves.sync(d); },
  update(d, k) { WIDGETS.curves.update(d, k); }
};

// ---------- Widget: Transferkurve (Arcsinh, GHS) ----------
WIDGETS.curvePlot = {
  mount(d, box) {
    d.state.zoom = d.proc === 'GeneralizedHyperbolicStretch';
    d.state.cv = el('canvas', { class: 'plot-canvas', 'aria-label': 'Transferfunktion' });
    const zb = el('label', { class: 'prm-bool inline' }, el('input', { type: 'checkbox', checked: d.state.zoom, onchange: e => { d.state.zoom = e.target.checked; this.draw(d); } }), el('span', { text: 'x-Achse 0 … 0,2 (Schatten)' }));
    box.append(d.state.cv, zb); this.viewChanged(d);
  },
  viewChanged(d) { const v = activeView(); d.state.h = v ? histOf(luminanceOf(proxyOf(v)), 2048) : null; this.draw(d); },
  update(d) { this.draw(d); },
  sync(d) { this.draw(d); },
  draw(d) {
    const cv = d.state.cv; if (!cv.isConnected) return;
    const { ctx, W, H } = prepCanvas(cv), x1 = d.state.zoom ? 0.2 : 1, P = chartPal();
    ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H); drawGrid(ctx, W, H, 4, P);
    if (d.state.h) drawHistBars(ctx, d.state.h, W, H, P.area(P.dark ? 0.18 : 0.1), true, 0, x1);
    let f; try { f = d.def.fn.call(d.def, d.params); } catch (e) { return; }
    ctx.strokeStyle = P.accent; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i <= 300; i++) { const x = i / 300 * x1, y = f(x); if (i) ctx.lineTo(i / 300 * W, H - y * (H - 2)); else ctx.moveTo(0, H - y * (H - 2)); }
    ctx.stroke();
    if (d.params.SP !== undefined && d.params.SP <= x1) { ctx.strokeStyle = P.sel; ctx.setLineDash([4, 3]); const x = d.params.SP / x1 * W; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); ctx.setLineDash([]); ctx.fillStyle = P.sel; ctx.font = '11px "Sidera Mono", monospace'; ctx.fillText('SP', x + 3, 12); }
    ctx.fillStyle = P.muted; ctx.font = '10px "Sidera Mono", monospace'; ctx.fillText(x1 === 1 ? '1' : '0,2', W - (x1 === 1 ? 10 : 24), H - 4);
  }
};

// ---------- Widget: Farbfelder der Schmalband-Palette (welche Linie bekommt welche Farbe) ----------
WIDGETS.palette = {
  mount(d, box) { d.state.sw = el('div', { class: 'pal-swatches', 'aria-label': 'Farben der Palette' }); box.append(d.state.sw); this.draw(d); },
  viewChanged() {},
  update(d) { this.draw(d); },
  sync(d) { this.draw(d); },
  draw(d) {
    const pal = NB_PALETTES[d.params.palette], box = d.state.sw; if (!pal || !box) return;
    const synth = d.params.source !== 'sho', k = synth ? d.params.siiSynth ?? 0.5 : 0, v = 0.75;
    const items = [['Hα', v, 0, k * v], ['[OIII]', 0, v, 0], ...(synth ? [] : [['[SII]', 0, 0, v]]), ['Hα + [OIII]', v, v, k * v]];
    box.replaceChildren(...items.map(([lab, h, o, s]) => {
      const c = nbMix(pal, h, o, s).map(x => Math.round(255 * clamp01(x)));
      return el('div', { class: 'pal-sw' }, el('span', { class: 'pal-chip', style: { background: `rgb(${c.join(',')})` } }), el('span', { text: lab }));
    }));
  }
};

// ---------- Widget: DBE-Proben ----------
WIDGETS.dbe = {
  mount(d, box) {
    d.state.count = el('span', { class: 'muted sm' });
    box.append(el('div', { class: 'row gap-s wrap' },
      el('button', { class: 'btn ghost xs', text: 'Proben erzeugen', onclick: () => { const v = activeView(); if (!v) return; d.params.samples = dbeAutoSamples(v.img, d.params.perRow, d.params.radius, d.params.tolerance); this.refresh(d); render(); } }),
      el('button', { class: 'btn ghost xs', text: 'Alle löschen', onclick: () => { d.params.samples = []; this.refresh(d); render(); } }), d.state.count),
    el('p', { class: 'prm-info', text: 'Bei geöffnetem Dialog: ins Bild tippen setzt eine Probe, Tippen auf eine Probe entfernt sie, Ziehen verschiebt sie. Proben auf reinen Hintergrund setzen – nicht auf Nebel oder helle Sterne.' }));
    this.refresh(d);
  },
  refresh(d) { const n = (d.params.samples || []).length; d.state.count.textContent = n ? `${n} Proben` : 'Keine Proben (werden beim Anwenden automatisch erzeugt)'; },
  sync(d) { this.refresh(d); render(); }, update(d, k) { if (k === 'radius') render(); },
  overlay(d, ctx, g, v) {
    const S = d.params.samples || [], r = d.params.radius;
    ctx.lineWidth = 1.4;
    for (const s of S) {
      const hs = Math.max(4, r * g.z), x = g.ox + (s.x + 0.5) * g.z, y = g.oy + (s.y + 0.5) * g.z;
      ctx.strokeStyle = 'rgba(126,227,154,0.95)'; ctx.strokeRect(x - hs, y - hs, 2 * hs, 2 * hs);
      ctx.fillStyle = 'rgba(126,227,154,0.18)'; ctx.fillRect(x - hs, y - hs, 2 * hs, 2 * hs);
    }
  },
  pointer(d, phase, ix, iy, v) {
    const S = d.params.samples || (d.params.samples = []), tol = Math.max(d.params.radius, 10 / v.zoom);
    if (phase === 'down') {
      if (ix < 0 || iy < 0 || ix >= v.img.w || iy >= v.img.h) return false;
      const i = S.findIndex(s => Math.abs(s.x - ix) <= tol && Math.abs(s.y - iy) <= tol);
      d.state.drag = i >= 0 ? i : S.push({ x: Math.round(ix), y: Math.round(iy) }) - 1; d.state.isNew = i < 0; d.state.moved = false; d.state.start = [ix, iy];
      this.refresh(d); render(); return true;
    }
    if (phase === 'move' && d.state.drag !== null && d.state.drag !== undefined) {
      if (Math.hypot(ix - d.state.start[0], iy - d.state.start[1]) * v.zoom > 5) d.state.moved = true;
      if (d.state.moved) { S[d.state.drag] = { x: Math.round(clamp(ix, 0, v.img.w - 1)), y: Math.round(clamp(iy, 0, v.img.h - 1)) }; render(); }
      return true;
    }
    if (phase === 'up') {
      if (d.state.drag !== null && d.state.drag !== undefined && !d.state.isNew && !d.state.moved) S.splice(d.state.drag, 1);
      d.state.drag = null; this.refresh(d); render(); return true;
    }
    return false;
  }
};

// ---------- Widget: Beschneiden ----------
WIDGETS.crop = {
  mount(d, box) {
    box.append(el('div', { class: 'row gap-s wrap' },
      el('button', { class: 'btn ghost xs', text: 'Ganzes Bild', onclick: () => this.set(d, 0, 0, null, null) }),
      el('button', { class: 'btn ghost xs', text: '3 % Rand', onclick: () => { const v = activeView(); if (v) { const mx = Math.round(v.img.w * 0.03), my = Math.round(v.img.h * 0.03); this.set(d, mx, my, v.img.w - 2 * mx, v.img.h - 2 * my); } } }),
      el('button', { class: 'btn ghost xs', text: 'Aus Vorschau', onclick: () => { const v = activeView(); if (v && v.preview) this.set(d, v.preview.x, v.preview.y, v.preview.w, v.preview.h); else toast('Kein Vorschau-Rechteck definiert'); } })),
    el('p', { class: 'prm-info', text: 'Im Bild ziehen: Rahmen verschieben, an den Ecken/Kanten Größe ändern, außerhalb neu aufziehen.' }));
  },
  set(d, x, y, w, h) { const v = activeView(); if (!v) return; Object.assign(d.params, { x: Math.round(x), y: Math.round(y), width: Math.round(w ?? v.img.w), height: Math.round(h ?? v.img.h) }); d.syncControls(); render(); },
  update() { render(); }, sync() { render(); },
  viewChanged(d) { const v = activeView(); if (v && (d.params.x + d.params.width > v.img.w || d.params.y + d.params.height > v.img.h)) { const mx = Math.round(v.img.w * 0.03), my = Math.round(v.img.h * 0.03); this.set(d, mx, my, v.img.w - 2 * mx, v.img.h - 2 * my); } render(); },
  rectS(d, g) { const p = d.params; return { x: g.ox + p.x * g.z, y: g.oy + p.y * g.z, w: p.width * g.z, h: p.height * g.z }; },
  overlay(d, ctx, g) {
    const r = this.rectS(d, g), p = d.params;
    ctx.save();
    if (p.angle) { ctx.translate(r.x + r.w / 2, r.y + r.h / 2); ctx.rotate(p.angle * Math.PI / 180); ctx.translate(-(r.x + r.w / 2), -(r.y + r.h / 2)); } // wie im Prozess: der Rahmen kippt im Uhrzeigersinn, der Inhalt dreht sich dagegen
    ctx.fillStyle = 'rgba(7,6,5,0.55)'; ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 2e5); ctx.rect(r.x, r.y, r.w, r.h); ctx.fill('evenodd');
    ctx.strokeStyle = MARK_COL; ctx.lineWidth = 1.5; ctx.strokeRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = 'rgba(240,180,64,0.4)'; ctx.lineWidth = 1;
    for (let i = 1; i < 3; i++) { ctx.beginPath(); ctx.moveTo(r.x + r.w * i / 3, r.y); ctx.lineTo(r.x + r.w * i / 3, r.y + r.h); ctx.moveTo(r.x, r.y + r.h * i / 3); ctx.lineTo(r.x + r.w, r.y + r.h * i / 3); ctx.stroke(); }
    ctx.fillStyle = MARK_COL;
    for (const [hx, hy] of this.handles(r)) ctx.fillRect(hx - 5, hy - 5, 10, 10);
    ctx.restore();
  },
  handles(r) { return [[r.x, r.y], [r.x + r.w / 2, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h / 2], [r.x + r.w, r.y + r.h], [r.x + r.w / 2, r.y + r.h], [r.x, r.y + r.h], [r.x, r.y + r.h / 2]]; },
  pointer(d, phase, ix, iy, v) {
    const p = d.params, z = v.zoom, tol = 16 / z, [ca, sa] = cosSinDeg(p.angle || 0);
    // gedrehter Rahmen: mit den Koordinaten des Rahmens arbeiten (Drehung um seine Mitte beim Antippen)
    const c = phase === 'move' && d.state.op ? d.state.start.c : [p.x + p.width / 2, p.y + p.height / 2];
    if (p.angle) { const ux = ix - c[0], uy = iy - c[1]; ix = c[0] + ca * ux + sa * uy; iy = c[1] - sa * ux + ca * uy; }
    const back = (x, y) => [c[0] + ca * (x - c[0]) - sa * (y - c[1]), c[1] + sa * (x - c[0]) + ca * (y - c[1])];
    if (phase === 'down') {
      const H = [[p.x, p.y], [p.x + p.width / 2, p.y], [p.x + p.width, p.y], [p.x + p.width, p.y + p.height / 2], [p.x + p.width, p.y + p.height], [p.x + p.width / 2, p.y + p.height], [p.x, p.y + p.height], [p.x, p.y + p.height / 2]];
      const hi = H.findIndex(([hx, hy]) => Math.abs(hx - ix) < tol && Math.abs(hy - iy) < tol);
      d.state.op = hi >= 0 ? 'h' + hi : (ix > p.x && ix < p.x + p.width && iy > p.y && iy < p.y + p.height ? 'move' : 'new');
      d.state.start = { ix, iy, x: p.x, y: p.y, w: p.width, h: p.height, c }; return true;
    }
    if (phase === 'move' && d.state.op) {
      const s = d.state.start, dx = ix - s.ix, dy = iy - s.iy, W = v.img.w, Hh = v.img.h; let x = s.x, y = s.y, w = s.w, h = s.h;
      if (d.state.op === 'move') { x = clamp(s.x + ca * dx - sa * dy, 0, W - w); y = clamp(s.y + sa * dx + ca * dy, 0, Hh - h); }
      else if (d.state.op === 'new') { x = Math.min(s.ix, ix); y = Math.min(s.iy, iy); w = Math.abs(dx); h = Math.abs(dy); }
      else {
        const k = +d.state.op.slice(1);
        if ([0, 6, 7].includes(k)) { x = s.x + dx; w = s.w - dx; } if ([2, 3, 4].includes(k)) w = s.w + dx;
        if ([0, 1, 2].includes(k)) { y = s.y + dy; h = s.h - dy; } if ([4, 5, 6].includes(k)) h = s.h + dy;
      }
      if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; }
      if (p.angle && d.state.op !== 'move') { const m = back(x + w / 2, y + h / 2); x = m[0] - w / 2; y = m[1] - h / 2; }
      x = clamp(x, 0, W - 1); y = clamp(y, 0, Hh - 1); w = clamp(w, 1, W - x); h = clamp(h, 1, Hh - y);
      Object.assign(p, { x: Math.round(x), y: Math.round(y), width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) }); d.syncControls(); render(); return true;
    }
    if (phase === 'up') { d.state.op = null; return true; }
    return false;
  }
};

// ---------- Widget: DynamicPSF ----------
WIDGETS.psf = {
  mount(d, box) {
    d.state.tap = true; d.state.list = [];
    d.state.tbl = el('div', { class: 'psf-list' });
    box.append(el('label', { class: 'prm-bool inline' }, el('input', { type: 'checkbox', checked: true, onchange: e => { d.state.tap = e.target.checked; } }), el('span', { text: 'Sterne durch Antippen einzeln messen' })),
      el('div', { class: 'row gap-s' }, el('button', { class: 'btn ghost xs', text: 'Markierungen entfernen', onclick: () => { const v = activeView(); if (v) v.stars = null; d.state.list = []; this.table(d); render(); } })), d.state.tbl);
  },
  unmount() { for (const v of App.views.values()) v.stars = null; render(); },
  table(d) {
    const t = d.state.tbl; t.innerHTML = ''; if (!d.state.list.length) return;
    t.append(el('table', { class: 'report' }, el('thead', {}, el('tr', {}, ...['x', 'y', 'FWHM', 'Exz.', 'Winkel', d.params.model === 'moffat' ? 'β' : 'A'].map(c => el('th', { text: c })))),
      el('tbody', {}, ...d.state.list.map(f => el('tr', {}, ...[fmt(f.x, 1), fmt(f.y, 1), fmt(f.fwhm, 2), fmt(f.ecc, 3), fmt(f.theta, 0) + '°', d.params.model === 'moffat' ? fmt(f.beta, 2) : fmt(f.A, 4)].map(c => el('td', { text: c })))))));
  },
  pointer(d, phase, ix, iy, v) {
    if (!d.state.tap || phase !== 'down') return false;
    const L = v.img.nc >= 3 ? luminanceOf(v.img.crop(Math.round(ix) - 24, Math.round(iy) - 24, 49, 49)) : v.img.crop(Math.round(ix) - 24, Math.round(iy) - 24, 49, 49).ch[0];
    let bi = 0; for (let i = 0; i < L.length; i++) { const x = i % 49 - 24, y = Math.floor(i / 49) - 24; if (Math.hypot(x, y) <= 10 && L[i] > L[bi]) bi = i; }
    const bx = bi % 49, by = Math.floor(bi / 49), bgv = medianOf(L), noise = Math.max(1e-6, madOf(L, bgv) * 1.4826);
    const bg = new Float32Array(L.length).fill(bgv), st = measureStar(L, bg, 49, 49, bx, by, noise, 0.98);
    if (!st) { toast('Kein Stern an dieser Stelle gefunden'); return true; }
    const f = fitPSF(L, 49, 49, st, d.params.model);
    if (!f) { toast('PSF-Fit fehlgeschlagen'); return true; }
    f.x += Math.round(ix) - 24; f.y += Math.round(iy) - 24;
    d.state.list.unshift(f); d.state.list = d.state.list.slice(0, 12); this.table(d);
    v.stars = [...(v.stars || []), f]; render();
    log(`DynamicPSF: Stern bei (${fmt(f.x, 1)}, ${fmt(f.y, 1)}) FWHM ${fmt(f.fwhm, 2)} px, Exz. ${fmt(f.ecc, 3)}`);
    return true;
  }
};

// ---------- Widget: PixelMath ----------
const PM_PRESETS = [
  ['', '— Vorlage wählen —'],
  ['screen', 'Sterne per Screen zurückmischen'], ['autostretch', 'Auto-Streckung (MTF)'], ['bgsub', 'Hintergrund-Sockel angleichen'], ['lummask', 'Luminanzmaske (neues Bild)'],
  ['sho', 'SHO-Palette aus Ha, OIII, SII'], ['hoo', 'HOO-Palette aus Ha, OIII'], ['hargb', 'Hα in den Rotkanal mischen'], ['green', 'Grün aus Rot und Blau synthetisieren']
];
function pmApplyPreset(d, key) {
  const P = d.params, set = o => { Object.assign(P, { separate: false, symbols: '', dest: 'replace', rescale: false, truncate: true, ...o }); };
  switch (key) {
    case 'screen': set({ exprK: '~(~$T * ~STERNE)' }); toast('„STERNE“ durch den Namen deines Sternbildes ersetzen'); break;
    case 'autostretch': set({ exprK: 'mtf(mtf(0.25, med($T) - c0), max(0, ($T - c0) / ~c0))', symbols: 'c0 = max(0, med($T) - 2.8 * 1.4826 * mad($T))' }); break;
    case 'bgsub': set({ exprK: '$T - med($T) + 0.05' }); break;
    case 'lummask': set({ exprK: 'CIEL($T)', dest: 'new', newName: 'Luminanzmaske', newSpace: 'gray' }); break;
    case 'sho': set({ separate: true, exprR: 'SII', exprG: 'Ha', exprB: 'OIII', dest: 'new', newName: 'SHO', newSpace: 'rgb' }); break;
    case 'hoo': set({ separate: true, exprR: 'Ha', exprG: 'OIII', exprB: 'OIII', dest: 'new', newName: 'HOO', newSpace: 'rgb' }); break;
    case 'hargb': set({ separate: true, exprR: 'max($T[0], 0.6 * $T[0] + 0.4 * Ha)', exprG: '$T[1]', exprB: '$T[2]' }); toast('Benötigt ein Bild mit dem Namen „Ha“ in gleicher Größe'); break;
    case 'green': set({ separate: true, exprR: '$T[0]', exprG: '($T[0] + $T[2]) / 2', exprB: '$T[2]' }); break;
  }
  d.syncControls();
}
WIDGETS.pixelmath = {
  mount(d, box) {
    const pre = el('select', { class: 'inp', id: 'pmPreset', 'aria-label': 'Vorlage' }, ...PM_PRESETS.map(([v, l]) => el('option', { value: v, text: l })));
    pre.addEventListener('change', () => { if (pre.value) pmApplyPreset(d, pre.value); pre.value = ''; });
    d.state.chips = el('div', { class: 'chips' });
    const fnGroups = [['Bilder & Koordinaten', ['$T', 'x()', 'y()', 'w()', 'h()', 'c()']], ['Arithmetik', ['abs(', 'sqrt(', 'pow(', 'exp(', 'ln(', 'log(', 'min(', 'max(', 'mean(', 'med(', 'clamp(', 'rescale(']],
      ['Statistik (Bild)', ['med(', 'mean(', 'mad(', 'sdev(', 'avgdev(', 'min(', 'max(', 'noise(']], ['Logik', ['iif(', '&&', '||', '==', '>=', '<=', '~']],
      ['Farbe', ['CIEL(', 'CIEa(', 'CIEb(', 'CIEc(', 'CIEh(', 'Lum(', 'H(', 'S(', 'V(', 'I(']], ['Spezial', ['mtf(', 'bin(', 'random()', 'gauss()', 'pi']]];
    const fns = el('details', { class: 'pm-fns' }, el('summary', { text: 'Funktionen & Operatoren' }), ...fnGroups.map(([g, l]) => el('div', { class: 'pm-fg' }, el('span', { class: 'muted sm', text: g }), el('div', { class: 'chips' }, ...l.map(f => el('button', { class: 'chip', text: f, onclick: () => this.insert(d, f) }))))));
    box.append(el('div', { class: 'row gap-s' }, pre), el('div', { class: 'pm-ids' }, el('span', { class: 'muted sm', text: 'Bilder (antippen fügt ein):' }), d.state.chips), fns);
    this.viewChanged(d);
  },
  insert(d, t) {
    const inp = d.state.lastExpr || (d.ctrls.get('exprK') && d.ctrls.get('exprK').input); if (!inp) return;
    const s = inp.selectionStart ?? inp.value.length, e = inp.selectionEnd ?? inp.value.length;
    inp.value = inp.value.slice(0, s) + t + inp.value.slice(e); inp.focus(); inp.selectionStart = inp.selectionEnd = s + t.length;
    inp.dispatchEvent(new Event('input'));
  },
  viewChanged(d) { const c = d.state.chips; c.innerHTML = ''; for (const id of App.order) c.append(el('button', { class: 'chip id', text: id, onclick: () => this.insert(d, id) })); if (!App.order.length) c.append(el('span', { class: 'muted sm', text: '–' })); }
};

// ---------- Widget: Batch-Vorverarbeitung ----------
WIDGETS.batch = {
  mount(d, box) {
    d.state.batch = d.state.batch || { lights: [], darks: [], flats: [], bias: [] };
    d.state.lists = el('div', { class: 'batch-lists' });
    box.append(el('div', { class: 'row gap-s wrap' },
      el('button', { class: 'btn ghost xs', text: 'Offene Bilder zuordnen', title: 'Ordnet offene Bilder anhand von IMAGETYP zu', onclick: () => this.fromViews(d) }),
      el('button', { class: 'btn ghost xs', text: 'Alles leeren', onclick: () => { d.state.batch = { lights: [], darks: [], flats: [], bias: [] }; this.draw(d); } })), d.state.lists);
    this.draw(d);
  },
  draw(d) {
    const box = d.state.lists, B = d.state.batch; box.innerHTML = '';
    for (const [k, label] of [['lights', 'Lights'], ['darks', 'Darks'], ['flats', 'Flats'], ['bias', 'Bias']]) {
      const list = B[k], mb = list.reduce((s, f) => s + f.img.bytes, 0) / 1048576;
      const inp = el('input', { type: 'file', multiple: true, accept: '.fit,.fits,.fts,.xisf,.tif,.tiff,.png', hidden: true });
      inp.addEventListener('change', async () => { await this.addFiles(d, k, inp.files); inp.value = ''; });
      const det = el('details', { class: 'batch-cat' }, el('summary', {}, el('b', { text: label }), el('span', { class: 'muted sm', text: ` ${list.length} ${t('Bilder')}${list.length ? ' · ' + mb.toFixed(0) + ' MB' : ''}` })),
        el('div', { class: 'batch-items' }, ...list.map((f, i) => el('div', { class: 'bi-row' }, el('span', { text: f.name }), el('small', { class: 'muted', text: `${f.img.w}×${f.img.h}` }), el('button', { class: 'icon-btn sm', 'aria-label': 'Entfernen', html: svgIco('close', 11), onclick: () => { list.splice(i, 1); this.draw(d); } })))));
      box.append(el('div', { class: 'batch-row' }, det, el('button', { class: 'btn ghost xs', text: '+ Dateien', onclick: () => inp.click() }), inp));
    }
  },
  async addFiles(d, k, files) {
    const job = new Job((f, m) => setBusy(f, m)); showBusy('Dateien laden', job);
    try {
      let i = 0;
      for (const f of files) {
        await job.step(i++ / files.length, f.name);
        try { const r = await readImageFile(f); d.state.batch[k].push({ name: f.name.replace(/\.[^.]+$/, ''), img: r.img, fits: r.fits || [], info: r.info || {} }); }
        catch (e) { log(`${f.name}: ${e.message}`, 'err'); }
      }
    } finally { hideBusy(); }
    this.draw(d);
  },
  fromViews(d) {
    let n = 0;
    for (const id of App.order) {
      const v = App.views.get(id), t = String(fitsKV(v.fits).IMAGETYP || '').toLowerCase();
      const k = t.includes('dark') ? 'darks' : t.includes('flat') ? 'flats' : t.includes('bias') || t.includes('offset') ? 'bias' : t.includes('light') ? 'lights' : null;
      if (!k) continue;
      d.state.batch[k].push({ name: id, img: v.img, fits: v.fits, info: { bayer: v.meta.bayer } }); n++;
    }
    toast(n ? t('{0} offene Bilder zugeordnet', n) : t('Keine offenen Bilder mit IMAGETYP gefunden')); this.draw(d);
  },
  async demo(d) {
    const job = new Job((f, m) => setBusy(f, m)); showBusy('Demo-Session wird erzeugt', job);
    try {
      const s = await synthSession({ w: isMobile() ? 800 : 1000, h: isMobile() ? 540 : 680, lights: 10, darks: 6, flats: 6, bias: 8 }, job);
      d.state.batch = s; log('Demo-Session: 10 Lights (OSC, RGGB), 6 Darks, 6 Flats, 8 Bias erzeugt – mit Vignettierung, Staub, heißen Pixeln und einer Satellitenspur.');
    } catch (e) { if (!e.cancelled) toast(e.message, 'err'); } finally { hideBusy(); }
    this.draw(d);
  }
};
