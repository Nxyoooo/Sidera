// =====================================================================
//  Arbeitsfläche: jedes Bild in einem eigenen, frei verschiebbaren Fenster.
//  Fenster lassen sich nebeneinander anordnen, maximieren und zu quadratischen
//  Symbolen (mit Bildname) verkleinern, die ebenfalls frei platzierbar sind.
// =====================================================================
const WS = { z: 10, cascade: 0, get TITLE() { return isMobile() ? 34 : 30; } };
const iconSize = () => (isMobile() ? 78 : 92);
const wsSize = () => ({ W: App.ws ? App.ws.clientWidth : 800, H: App.ws ? App.ws.clientHeight : 600 });
Object.assign(ICO, {
  wmin: '<path d="M5 14h10"/>',
  wmax: '<rect x="4.5" y="4.5" width="11" height="11" rx="1.5"/>',
  wrest: '<rect x="3.5" y="7" width="9" height="9" rx="1.2"/><path d="M7 7V4.5h9v9h-3.5"/>',
  tile: '<rect x="3" y="3" width="6" height="6" rx="1"/><rect x="11" y="3" width="6" height="6" rx="1"/><rect x="3" y="11" width="6" height="6" rx="1"/><rect x="11" y="11" width="6" height="6" rx="1"/>',
  casc: '<rect x="2.5" y="2.5" width="9" height="7" rx="1"/><rect x="5.5" y="6" width="9" height="7" rx="1"/><rect x="8.5" y="9.5" width="9" height="7" rx="1"/>',
  wicons: '<rect x="2.5" y="11.5" width="6" height="6" rx="1"/><rect x="11.5" y="11.5" width="6" height="6" rx="1"/><path d="M5.5 3v5M3.5 6l2 2 2-2M14.5 3v5M12.5 6l2 2 2-2"/>'
});

function initialRect(v) {
  const { W, H } = wsSize(), a = v.img.w / v.img.h, T = WS.TITLE, mob = isMobile();
  const maxW = mob ? W - 12 : Math.max(260, W * 0.62), maxH = mob ? H * 0.56 : Math.max(200, H * 0.7);
  let iw = Math.min(maxW, (maxH - T) * a), ih = iw / a;
  iw = Math.max(mob ? 160 : 220, iw); ih = Math.max(90, ih);
  const k = WS.cascade++ % 7, off = mob ? 18 : 28;
  const x = clamp(8 + k * off, 0, Math.max(0, W - iw - 4)), y = clamp(8 + k * off, 0, Math.max(0, H - ih - T - 4));
  return { x, y, w: iw, h: ih + T, min: false, max: false, z: ++WS.z, ix: null, iy: null };
}
function raiseWindow(v) { if (!v || !v.win) return; v.win.z = ++WS.z; if (v.el) v.el.style.zIndex = v.win.z; if (v.iconEl) v.iconEl.style.zIndex = 5000 + v.win.z; }

function createWindow(v) {
  v.win = v.win || initialRect(v);
  const name = el('span', { class: 'iw-name' }), badges = el('span', { class: 'iw-badges' });
  const B = (k, label, fn) => el('button', { class: 'iw-btn', title: label, 'aria-label': label, html: svgIco(k, 15), onclick: e => { e.stopPropagation(); fn(); } });
  const bMax = B('wmax', 'Maximieren', () => toggleMaxWindow(v)), bMin = B('wmin', 'Zu Symbol verkleinern', () => minimizeWindow(v));
  const bMore = el('button', { class: 'iw-btn more', title: 'Fenster-Menü', 'aria-label': 'Fenster-Menü', text: '⋯', onclick: e => { e.stopPropagation(); const r = bMore.getBoundingClientRect(); tabMenu(v, r.left, r.bottom); } });
  bMin.classList.add('opt'); bMax.classList.add('opt');
  const title = el('div', { class: 'iw-title' }, el('span', { class: 'iw-kind' }), name, badges, el('span', { class: 'iw-sp' }),
    bMin, bMax, bMore, B('close', 'Schließen', () => askClose(v)));
  const cv = el('canvas', { class: 'iw-cv' });
  const rs = el('div', { class: 'iw-resize', title: 'Größe ändern', 'aria-hidden': 'true' });
  const w = el('div', { class: 'iw', role: 'group' }, title, el('div', { class: 'iw-body' }, cv), rs);
  w._name = name; w._badges = badges; w._bMax = bMax;
  App.ws.append(w); v.el = w; v.cv = cv;
  w.addEventListener('pointerdown', () => { if (App.activeId !== v.id) setActive(v.id); else raiseWindow(v); }, true);
  title.addEventListener('dblclick', e => { if (!e.target.closest('.iw-btn')) toggleMaxWindow(v); });
  title.addEventListener('contextmenu', e => { e.preventDefault(); tabMenu(v, e.clientX, e.clientY); });
  bindMove(title, v, 'win'); bindResize(rs, v); bindCanvas(v);
}
function createIcon(v) {
  const thumb = el('canvas', { class: 'iw-thumb', width: 160, height: 160 });
  const ic = el('div', { class: 'iw-icon', role: 'button', tabindex: '0' }, thumb, el('div', { class: 'iw-ilabel' }));
  ic._thumb = thumb; App.ws.append(ic); v.iconEl = ic; v.disp.thumbKey = null;
  ic.addEventListener('contextmenu', e => { e.preventDefault(); tabMenu(v, e.clientX, e.clientY); });
  ic.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); restoreWindow(v); } });
  ic.addEventListener('dblclick', () => restoreWindow(v));
  bindMove(ic, v, 'icon');
}
function drawIconThumb(v) {
  const ic = v.iconEl; if (!ic) return;
  const key = v.img.w + 'x' + v.img.h + ':' + stfKey(v) + ':' + v.hIndex + ':' + v.hist.length;
  if (v.disp.thumbKey === key && v.disp.thumbImg === v.img) return;
  const pb = ensureProxyBase(v), c = ic._thumb, ctx = c.getContext('2d'), S = c.width, a = v.img.w / v.img.h;
  const w = a >= 1 ? S : S * a, h = a >= 1 ? S / a : S;
  ctx.fillStyle = '#070605'; ctx.fillRect(0, 0, S, S); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(pb, (S - w) / 2, (S - h) / 2, w, h);
  v.disp.thumbKey = key; v.disp.thumbImg = v.img;
}
function freeIconSlot(v) {
  const { W, H } = wsSize(), S = iconSize(), gap = 10, taken = [];
  for (const w of App.views.values()) if (w !== v && w.win && w.win.min && w.win.ix !== null) taken.push([w.win.ix, w.win.iy]);
  for (let row = 0; row < 20; row++) for (let col = 0; col < Math.max(1, Math.floor((W - gap) / (S + gap))); col++) {
    const x = gap + col * (S + gap), y = H - (row + 1) * (S + gap + 14);
    if (y < 0) break;
    if (!taken.some(([tx, ty]) => Math.abs(tx - x) < S && Math.abs(ty - y) < S)) return [x, y];
  }
  return [gap, Math.max(0, H - S - gap)];
}

// Fenster/Symbole an den Zustand der Ansichten anpassen (ersetzt die frühere Tab-Leiste)
function renderTabs() {
  if (!App.ws) return;
  const live = new Set();
  for (const id of App.order) {
    const v = App.views.get(id); if (!v) continue;
    if (!v.el) createWindow(v);
    live.add(v.el);
    const w = v.win, act = id === App.activeId;
    v.el.hidden = !!w.min;
    v.el.classList.toggle('active', act); v.el.classList.toggle('max', !!w.max); v.el.classList.toggle('narrow', (w.max ? wsSize().W : w.w) < 270);
    v.el.dataset.id = id; v.el.setAttribute('aria-label', t('Bild') + ' ' + id);
    if (w.max) Object.assign(v.el.style, { left: '0px', top: '0px', width: '100%', height: '100%' });
    else Object.assign(v.el.style, { left: w.x + 'px', top: w.y + 'px', width: w.w + 'px', height: w.h + 'px' });
    v.el.style.zIndex = w.z;
    v.el.firstChild.firstChild.className = 'iw-kind ' + (v.img.nc > 1 ? 'rgb' : 'gray');
    v.el._name.textContent = id; v.el._name.title = `${id} · ${v.img.w}×${v.img.h}${v.img.nc > 1 ? ' RGB' : ' Graustufen'}${v.source ? ' · ' + v.source : ''}`;
    v.el._badges.innerHTML = (v.mask ? `<span class="iw-mask" title="Maske: ${escHtml(v.mask.id)}">M</span>` : '') + (v.modified ? '<span class="iw-dot" title="Bearbeitet"></span>' : '');
    v.el._bMax.innerHTML = svgIco(w.max ? 'wrest' : 'wmax', 15); v.el._bMax.title = w.max ? 'Wiederherstellen' : 'Maximieren';
    if (w.min) {
      if (!v.iconEl) createIcon(v);
      if (w.ix === null) { const [x, y] = freeIconSlot(v); w.ix = x; w.iy = y; }
      const S = iconSize();
      Object.assign(v.iconEl.style, { left: w.ix + 'px', top: w.iy + 'px', width: S + 'px', height: S + 14 + 'px', zIndex: 5000 + w.z });
      v.iconEl.dataset.id = id; v.iconEl.title = `${id} – ${t('antippen zum Öffnen')}`; v.iconEl.setAttribute('aria-label', t('Bild') + ' ' + id);
      v.iconEl.classList.toggle('active', act);
      v.iconEl.lastChild.textContent = id;
      drawIconThumb(v); live.add(v.iconEl);
    } else if (v.iconEl) { v.iconEl.remove(); v.iconEl = null; }
  }
  for (const e of [...App.ws.querySelectorAll('.iw, .iw-icon')]) if (!live.has(e)) e.remove();
}
function renderTabsDots() { renderTabs(); }

// ---------- Fensteraktionen ----------
function minimizeWindow(v) {
  if (!v || !v.win) return;
  v.win.min = true; v.win.ix = null; v.rt = null;
  if (App.activeId === v.id) {
    const next = App.order.map(id => App.views.get(id)).filter(w => w && w.win && !w.win.min).sort((a, b) => b.win.z - a.win.z)[0];
    if (next) { setActive(next.id); return; }
  }
  renderTabs(); refreshPanels(); render();
}
function restoreWindow(v) { if (!v || !v.win) return; v.win.min = false; raiseWindow(v); if (App.activeId !== v.id) setActive(v.id); else { renderTabs(); render(); } }
function toggleMaxWindow(v) { if (!v || !v.win) return; v.win.max = !v.win.max; v.win.min = false; if (v.fitted || v.win.max) v.needFit = true; raiseWindow(v); renderTabs(); render(); }
function arrangeWindows(mode) {
  const vs = App.order.map(id => App.views.get(id)).filter(v => v && v.win && (mode === 'restore' || !v.win.min));
  if (!vs.length) return;
  const { W, H } = wsSize(), gap = 6, T = WS.TITLE;
  if (mode === 'minimize') { for (const v of vs) { v.win.min = true; v.win.ix = null; } renderTabs(); refreshPanels(); render(); return; }
  if (mode === 'restore') for (const v of vs) v.win.min = false;
  const hasIcons = App.order.some(id => { const v = App.views.get(id); return v && v.win && v.win.min; });
  const Hu = H - (hasIcons ? iconSize() + 26 : 0);
  if (mode === 'cascade' || mode === 'restore') {
    WS.cascade = 0;
    for (const v of vs) { const r = initialRect(v); Object.assign(v.win, { x: r.x, y: r.y, w: r.w, h: r.h, max: false }); v.needFit = true; raiseWindow(v); }
  } else { // nebeneinander: Raster mit möglichst großer sichtbarer Bildfläche
    let best = null;
    for (let cols = 1; cols <= vs.length; cols++) {
      const rows = Math.ceil(vs.length / cols), cw = (W - gap * (cols + 1)) / cols, ch = (Hu - gap * (rows + 1)) / rows;
      if (cw < 90 || ch < 70) continue;
      let area = 0; for (const v of vs) { const a = v.img.w / v.img.h, iw = Math.min(cw, (ch - T) * a); area += iw * iw / a; }
      if (!best || area > best.area) best = { cols, cw, ch, area };
    }
    if (!best) best = { cols: Math.ceil(Math.sqrt(vs.length)), cw: 90, ch: 70 };
    vs.forEach((v, i) => { const c = i % best.cols, r = Math.floor(i / best.cols); Object.assign(v.win, { x: gap + c * (best.cw + gap), y: gap + r * (best.ch + gap), w: best.cw, h: best.ch, max: false }); v.needFit = true; });
  }
  renderTabs(); refreshPanels(); render();
}
function keepInside() { // nach Größenänderung der Arbeitsfläche
  const { W, H } = wsSize(), S = iconSize();
  for (const v of App.views.values()) {
    const w = v.win; if (!w) continue;
    w.w = Math.min(w.w, Math.max(160, W)); w.h = Math.min(w.h, Math.max(120, H));
    w.x = clamp(w.x, Math.min(0, 60 - w.w), Math.max(0, W - 60)); w.y = clamp(w.y, 0, Math.max(0, H - WS.TITLE));
    if (w.ix !== null) { w.ix = clamp(w.ix, 0, Math.max(0, W - S)); w.iy = clamp(w.iy, 0, Math.max(0, H - S - 14)); }
    if (v.fitted) v.needFit = true;
  }
  renderTabs();
}
function openWindowList() {
  const list = el('div', { class: 'wl' });
  for (const id of App.order) {
    const v = App.views.get(id); if (!v) continue;
    list.append(el('button', { class: 'wl-item' + (id === App.activeId ? ' on' : ''), onclick: () => { m.close(); restoreWindow(v); } },
      el('span', { class: 'iw-kind ' + (v.img.nc > 1 ? 'rgb' : 'gray') }), el('span', { class: 'wl-name', text: id }),
      el('span', { class: 'muted sm', text: `${v.img.w}×${v.img.h}${v.win && v.win.min ? ' · ' + t('Symbol') : ''}` })));
  }
  const m = openModal({ title: 'Geöffnete Bilder', body: App.order.length ? list : el('p', { class: 'muted', text: 'Keine Bilder geöffnet.' }) });
}

// ---------- Ziehen: Titelleiste (Fenster) und Symbole ----------
function bindMove(handle, v, what) {
  let st = null, moved = false, lp = null;
  handle.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('.iw-btn')) return;
    const w = v.win; if (what === 'win' && w.max) return;
    try { handle.setPointerCapture(e.pointerId); } catch (err) { /* synthetische Ereignisse */ } moved = false;
    st = { px: e.clientX, py: e.clientY, x: what === 'win' ? w.x : w.ix, y: what === 'win' ? w.y : w.iy };
    if (e.pointerType === 'touch') lp = setTimeout(() => { if (!moved) { st = null; tabMenu(v, e.clientX, e.clientY); } }, 600);
    e.preventDefault();
  });
  handle.addEventListener('pointermove', e => {
    if (!st) return;
    const dx = e.clientX - st.px, dy = e.clientY - st.py;
    if (!moved && Math.hypot(dx, dy) < 5) return;
    moved = true; clearTimeout(lp);
    const { W, H } = wsSize(), w = v.win;
    if (what === 'win') {
      w.x = clamp(st.x + dx, 60 - w.w, W - 60); w.y = clamp(st.y + dy, 0, H - WS.TITLE);
      v.el.style.left = w.x + 'px'; v.el.style.top = w.y + 'px';
    } else {
      const S = iconSize(); w.ix = clamp(st.x + dx, 0, W - S); w.iy = clamp(st.y + dy, 0, H - S - 14);
      v.iconEl.style.left = w.ix + 'px'; v.iconEl.style.top = w.iy + 'px';
    }
  });
  const end = () => { clearTimeout(lp); if (!st) return; st = null; if (what === 'icon' && !moved) restoreWindow(v); };
  handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', () => { clearTimeout(lp); st = null; });
}
function bindResize(handle, v) {
  let st = null;
  handle.addEventListener('pointerdown', e => { if (v.win.max) return; try { handle.setPointerCapture(e.pointerId); } catch (err) { /* */ } st = { px: e.clientX, py: e.clientY, w: v.win.w, h: v.win.h }; e.preventDefault(); e.stopPropagation(); });
  handle.addEventListener('pointermove', e => {
    if (!st) return;
    const { W, H } = wsSize(), w = v.win;
    w.w = clamp(st.w + e.clientX - st.px, 150, Math.max(150, W - w.x + 40)); w.h = clamp(st.h + e.clientY - st.py, 110, Math.max(110, H - w.y));
    v.el.style.width = w.w + 'px'; v.el.style.height = w.h + 'px'; v.el.classList.toggle('narrow', w.w < 270);
    if (v.fitted) v.needFit = true; render();
  });
  const end = () => { st = null; }; handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
}

// ---------- Zeigerinteraktion im Bild (pro Fenster) ----------
function bindCanvas(v) {
  const cv = v.cv, ptrs = new Map();
  let mode = null, last = null, pinch = null, lpTimer = null, downAt = null, moved = false;
  const pos = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  cv.addEventListener('pointerdown', e => {
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* */ } ptrs.set(e.pointerId, pos(e)); moved = false; downAt = pos(e);
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), c: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; mode = 'pinch'; clearTimeout(lpTimer); return; }
    const [sx, sy] = pos(e), [ix, iy] = toImage(v, sx, sy), fd = App.focusDlg;
    if (fd && fd.widget && fd.widget.pointer && App.dialogs.get(fd.proc) === fd && fd.widget.pointer(fd, 'down', ix, iy, v, e)) { mode = 'widget'; return; }
    if (App.tool === 'preview') { mode = 'rect'; App.dragRect = { x0: ix, y0: iy, x: ix, y: iy, w: 0, h: 0 }; return; }
    if (App.tool === 'probe') { showReadout(v, ix, iy); mode = 'probe'; return; }
    mode = 'pan'; last = [sx, sy];
    if (e.pointerType === 'touch') lpTimer = setTimeout(() => { if (!moved) showReadout(v, ix, iy); }, 450);
  });
  cv.addEventListener('pointermove', e => {
    const p = pos(e), [ix, iy] = toImage(v, p[0], p[1]);
    if (!ptrs.has(e.pointerId)) { if (e.pointerType === 'mouse') showReadout(v, ix, iy); return; }
    ptrs.set(e.pointerId, p);
    if (downAt && Math.hypot(p[0] - downAt[0], p[1] - downAt[1]) > 6) { moved = true; clearTimeout(lpTimer); }
    if (mode === 'pinch' && ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      App.interacting = true; zoomAt(v, d / pinch.d, c[0], c[1]); v.cx -= (c[0] - pinch.c[0]) / v.zoom; v.cy -= (c[1] - pinch.c[1]) / v.zoom; pinch = { d, c }; render();
    } else if (mode === 'pan' && moved) {
      App.interacting = true; v.fitted = false; v.cx -= (p[0] - last[0]) / v.zoom; v.cy -= (p[1] - last[1]) / v.zoom; last = p; render();
    } else if (mode === 'rect') {
      const r = App.dragRect, x0 = clamp(Math.min(r.x0, ix), 0, v.img.w), y0 = clamp(Math.min(r.y0, iy), 0, v.img.h), x1 = clamp(Math.max(r.x0, ix), 0, v.img.w), y1 = clamp(Math.max(r.y0, iy), 0, v.img.h);
      Object.assign(r, { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }); render();
    } else if (mode === 'widget') { const fd = App.focusDlg; if (fd && fd.widget) fd.widget.pointer(fd, 'move', ix, iy, v, e); }
    else if (mode === 'probe') showReadout(v, ix, iy);
    if (e.pointerType === 'mouse') showReadout(v, ix, iy);
  });
  const end = e => {
    clearTimeout(lpTimer);
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (mode === 'rect') {
      const r = App.dragRect; App.dragRect = null;
      if (r && r.w >= 4 && r.h >= 4) { v.preview = { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) }; log(`Vorschau-Rechteck: ${v.preview.w}×${v.preview.h} px bei (${v.preview.x}, ${v.preview.y})`); setTool('pan'); refreshDialogsForView(); }
    } else if (mode === 'widget') { const fd = App.focusDlg; if (fd && fd.widget) { const [ix, iy] = toImage(v, ...pos(e)); fd.widget.pointer(fd, 'up', ix, iy, v, e); } }
    if (ptrs.size === 0) { mode = null; pinch = null; if (App.interacting) App.interacting = false; render(); }
    else if (ptrs.size === 1 && mode === 'pinch') { mode = 'pan'; last = [...ptrs.values()][0]; }
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse' && !ptrs.size) $('#readout').textContent = ''; });
  let wheelT;
  cv.addEventListener('wheel', e => {
    e.preventDefault(); if (App.activeId !== v.id) setActive(v.id);
    const [sx, sy] = pos(e), dy = e.deltaMode === 1 ? e.deltaY * 30 : e.deltaY;
    App.interacting = true; zoomAt(v, Math.exp(-dy * 0.0016), sx, sy); render();
    clearTimeout(wheelT); wheelT = setTimeout(() => { App.interacting = false; render(); }, 160);
  }, { passive: false });
  cv.addEventListener('dblclick', e => { const [sx, sy] = pos(e); if (v.fitted) zoomAt(v, 1 / v.zoom, sx, sy); else fitView(v); render(); });
  cv.addEventListener('dragover', e => e.preventDefault());
  cv.addEventListener('drop', e => {
    e.preventDefault();
    const icId = e.dataTransfer.getData('text/sidera-icon');
    if (icId) { const ic = App.icons.find(i => i.id === icId); if (ic) { setActive(v.id); applyIcon(ic); } return; }
    if (e.dataTransfer.files && e.dataTransfer.files.length) openFiles(e.dataTransfer.files);
  });
}
function initWorkspace() {
  App.ws = $('#ws');
  App.ws.addEventListener('dragover', e => e.preventDefault());
  App.ws.addEventListener('drop', e => {
    if (e.defaultPrevented) return; e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length) openFiles(e.dataTransfer.files);
  });
}
