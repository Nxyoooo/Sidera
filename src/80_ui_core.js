// =====================================================================
//  UI-Kern: Zustand, Bildansichten, Verlauf, Darstellung (STF),
//  Zeigerinteraktion, Prozess-Ausführung
// =====================================================================

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k !== null && k !== undefined && k !== false) e.append(k.nodeType ? k : document.createTextNode(String(k)));
  return e;
}
const escHtml = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isMobile = () => window.matchMedia('(max-width: 999px)').matches;
const store = {
  get(k, d) { try { const v = localStorage.getItem('sidera.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('sidera.' + k, JSON.stringify(v)); } catch (e) { /* Speicher nicht verfügbar */ } }
};

// Markierungen im Bild (Rahmen, Punkte, Zuschnitt): Bernstein, auf Nebeln wie auf dunklem Himmel gut zu sehen
const MARK_COL = '#f0b440';

const App = {
  views: new Map(), order: [], activeId: null, dialogs: new Map(), focusDlg: null,
  icons: procList(store.get('icons', [])).map(procCanonIcon), recent: procList(store.get('recent', [])).map(procCanon),
  settings: Object.assign({ autoSTF: true, historyMB: 0, readout: 'norm' }, store.get('settings', {})),
  tool: 'pan', interacting: false, dl: null, busy: null, logs: [], canvas: null,
  mode: 'edit' // Arbeitsbereich: 'edit' (Bearbeitung) oder 'capture' (Aufnahme)
};
const activeView = () => App.views.get(App.activeId) || null;
function log(msg, level = 'info') {
  const e = { t: new Date(), msg: String(msg), level };
  App.logs.push(e); if (App.logs.length > 3000) App.logs.shift();
  if (typeof appendLogUI === 'function') appendLogUI(e);
}
function sanitizeId(s) {
  let t = String(s || 'Bild').replace(/\.(fits?|fts|xisf|tiff?|png|jpe?g|webp)$/i, '').replace(/[^A-Za-z0-9_]/g, '_').replace(/_+/g, '_').replace(/^_+|_+$/g, '');
  if (!t) t = 'Bild'; if (/^[0-9]/.test(t)) t = '_' + t;
  return t.slice(0, 48);
}
function uniqueId(base) { const b = sanitizeId(base); let id = b, k = 2; while (App.views.has(id)) id = b + '_' + (k++); return id; }

class View {
  constructor(id, img, o = {}) {
    this.id = id; this.img = img; this.fits = o.fits || []; this.meta = o.meta || {}; this.source = o.source || ''; this.info = o.info || null;
    this.hist = [{ label: o.created || 'Ausgangszustand', proc: null, params: null, snap: img, keep: true, time: Date.now() }];
    this.hIndex = 0;
    this.stf = { enabled: false, linked: true, ch: [0, 1, 2].map(() => ({ c0: 0, m: 0.5, c1: 1 })) };
    this.mask = null; this.preview = null; this.zoom = 1; this.cx = img.w / 2; this.cy = img.h / 2; this.needFit = true;
    this.disp = { dirty: true, base: null, k: 1, small: null, smallFor: null, proxy: null, proxyFor: null, maskBase: null, detail: null, lutKey: null, luts: null };
    this.rt = null; this.regionPreview = null; this.stars = null;
    this.win = null; this.el = null; this.cv = null; this.iconEl = null; // Fenster auf der Arbeitsfläche
  }
  setImage(img) { const sz = !this.img || img.w !== this.img.w || img.h !== this.img.h; this.img = img; this.invalidate(true); if (sz) this.needFit = true; }
  invalidate(data = false) { this.disp.dirty = true; this.disp.detail = null; this.disp.maskDetail = null; if (data) { this.disp.maskBase = null; } }
  get modified() { return this.hist.length > 1; }
}

// ---------- Anzeige ----------
const ID_LUT = (() => { const L = new Uint8Array(65536); for (let i = 0; i < 65536; i++) L[i] = Math.round(i * 255 / 65535); return L; })();
function stfLUTs(v, identity = false) {
  const n = v.img.nc >= 3 ? 3 : 1;
  if (identity || !v.stf.enabled) return Array(n).fill(ID_LUT);
  const key = JSON.stringify(v.stf.ch.slice(0, n));
  if (v.disp.lutKey === key && v.disp.luts) return v.disp.luts;
  const luts = [];
  for (let c = 0; c < n; c++) {
    const L = new Uint8Array(65536), s = v.stf.ch[c];
    for (let i = 0; i < 65536; i++) L[i] = Math.round(255 * htApply(i / 65535, s.c0, s.m, s.c1));
    luts.push(L);
  }
  v.disp.lutKey = key; v.disp.luts = luts; return luts;
}
const stfKey = v => (v.stf.enabled ? JSON.stringify(v.stf.ch) : 'off');
function fillRGBA(data, img, luts, x0, y0, w, h) {
  const W = img.w, color = img.nc >= 3 && luts.length >= 3;
  const r = img.ch[0], g = color ? img.ch[1] : r, b = color ? img.ch[2] : r, lr = luts[0], lg = color ? luts[1] : lr, lb = color ? luts[2] : lr;
  let o = 0;
  for (let y = 0; y < h; y++) {
    let i = (y0 + y) * W + x0;
    for (let x = 0; x < w; x++, i++, o += 4) {
      let q = (r[i] * 65535 + 0.5) | 0; const vr = lr[q < 0 ? 0 : q > 65535 ? 65535 : q]; data[o] = vr;
      if (color) {
        q = (g[i] * 65535 + 0.5) | 0; data[o + 1] = lg[q < 0 ? 0 : q > 65535 ? 65535 : q];
        q = (b[i] * 65535 + 0.5) | 0; data[o + 2] = lb[q < 0 ? 0 : q > 65535 ? 65535 : q];
      } else { data[o + 1] = vr; data[o + 2] = vr; }
      data[o + 3] = 255;
    }
  }
}
function imgToCanvas(img, luts, cv) {
  cv = cv || document.createElement('canvas'); cv.width = img.w; cv.height = img.h;
  const ctx = cv.getContext('2d'), id = ctx.createImageData(img.w, img.h);
  fillRGBA(id.data, img, luts, 0, 0, img.w, img.h); ctx.putImageData(id, 0, 0); return cv;
}
const baseFactor = img => Math.max(1, Math.ceil(Math.sqrt(img.w * img.h / (isMobile() ? 4.2e6 : 9e6))), Math.ceil(Math.max(img.w, img.h) / 4096));
function smallOf(v) {
  const k = baseFactor(v.img);
  if (k === 1) return v.img;
  if (v.disp.smallFor !== v.img || v.disp.smallK !== k) { v.disp.small = blockAverage(v.img, k); v.disp.smallFor = v.img; v.disp.smallK = k; }
  return v.disp.small;
}
function proxyOf(v) {
  if (v.disp.proxy && v.disp.proxyFor === v.img) return v.disp.proxy;
  const k = Math.max(1, Math.ceil(Math.sqrt(v.img.w * v.img.h / (isMobile() ? 0.45e6 : 0.8e6))));
  v.disp.proxy = k > 1 ? blockAverage(v.img, k) : v.img; v.disp.proxyK = k; v.disp.proxyFor = v.img;
  return v.disp.proxy;
}
function maskImgOf(v) {
  if (!v || !v.mask) return null;
  const m = App.views.get(v.mask.id);
  if (!m || !m.img.sameSize(v.img)) return null;
  return m.img;
}
function maskCanvas(mimg, inverted) {
  const cv = document.createElement('canvas'); cv.width = mimg.w; cv.height = mimg.h;
  const ctx = cv.getContext('2d'), id = ctx.createImageData(mimg.w, mimg.h), d = id.data, m = mimg.ch[0];
  for (let i = 0, o = 0; i < m.length; i++, o += 4) { const a = inverted ? m[i] : 1 - m[i]; d[o] = 230; d[o + 1] = 40; d[o + 2] = 48; d[o + 3] = Math.round(clamp01(a) * 150); }
  ctx.putImageData(id, 0, 0); return cv;
}
function ensureBase(v) {
  if (!v.disp.dirty && v.disp.base) return;
  const sm = smallOf(v);
  v.disp.base = imgToCanvas(sm, stfLUTs(v), v.disp.base);
  v.disp.k = v.img.w / sm.w; v.disp.dirty = false; v.disp.detail = null;
}
const occOf = v => (v.win && v.win.max && v.id === App.activeId ? App.occlude || 0 : 0);
function geom(v) {
  const cv = v.cv, W = cv ? cv.clientWidth : 0, H = cv ? cv.clientHeight : 0, z = v.zoom, He = Math.max(80, H - occOf(v));
  return { W, H, z, ox: W / 2 - v.cx * z, oy: He / 2 - v.cy * z };
}
function updateOcclusion() {
  let occ = 0;
  if (isMobile() && App.ws) {
    const ds = [...App.dialogs.values()], d = ds[ds.length - 1];
    if (d) { const cr = App.ws.getBoundingClientRect(), dr = d.root.getBoundingClientRect(); occ = Math.max(0, cr.bottom - dr.top); }
  }
  App.occlude = occ;
  const v = activeView(); if (v && v.fitted) fitView(v);
  render();
}
const toImage = (v, sx, sy) => { const g = geom(v); return [(sx - g.ox) / g.z, (sy - g.oy) / g.z]; };
function fitView(v) {
  const cv = v.cv; if (!cv || !cv.clientWidth || !cv.clientHeight) return;
  const H = Math.max(80, cv.clientHeight - occOf(v));
  v.zoom = Math.min(cv.clientWidth / v.img.w, H / v.img.h) * 0.97; v.cx = v.img.w / 2; v.cy = v.img.h / 2; v.needFit = false; v.fitted = true;
}
function zoomAt(v, factor, sx, sy) {
  const g = geom(v), ix = (sx - g.ox) / g.z, iy = (sy - g.oy) / g.z;
  v.zoom = clamp(v.zoom * factor, 0.01, 40); v.fitted = false;
  v.cx = ix - (sx - g.W / 2) / v.zoom; v.cy = iy - (sy - g.H / 2) / v.zoom;
}
let _renderQueued = false;
function render() { if (_renderQueued) return; _renderQueued = true; requestAnimationFrame(() => { _renderQueued = false; renderNow(); }); }
function ensureProxyBase(v) { // kleine Darstellung für inaktive Fenster und Symbole (spart Speicher)
  const p = proxyOf(v), key = stfKey(v);
  if (!v.disp.pbase || v.disp.pbaseFor !== p || v.disp.pbaseKey !== key) { v.disp.pbase = imgToCanvas(p, stfLUTs(v), v.disp.pbase); v.disp.pbaseFor = p; v.disp.pbaseKey = key; }
  return v.disp.pbase;
}
function renderNow() {
  const em = $('#empty'); if (em) em.hidden = App.order.length > 0;
  for (const v of App.views.values()) {
    if (!v.win) continue;
    if (v.win.min) { if (typeof drawIconThumb === 'function') drawIconThumb(v); continue; }
    if (v.cv) renderView(v);
  }
  if (typeof updateStatusZoom === 'function') updateStatusZoom(activeView());
}
function renderView(v) {
  const cv = v.cv, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
  if (!W || !H) return;
  if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const ctx = cv.getContext('2d');
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
  if (v.needFit) fitView(v);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const act = v.id === App.activeId, g = geom(v), z = g.z, iw = v.img.w, ih = v.img.h;
  ctx.fillStyle = '#060606'; ctx.fillRect(g.ox, g.oy, iw * z, ih * z);
  if (!act && !(v.win && v.win.max) && (z * iw < 2600 && z * ih < 2600)) {
    const pb = ensureProxyBase(v); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(pb, g.ox, g.oy, iw * z, ih * z);
  } else if (act && v.rt && v.rt.canvas) {
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(v.rt.canvas, g.ox, g.oy, iw * z, ih * z);
  } else {
    ensureBase(v);
    const k = v.disp.k, mimg = v.mask && v.mask.shown ? maskImgOf(v) : null;
    if (z * k <= 1.0001 || App.interacting) {
      ctx.imageSmoothingEnabled = z * k < 1; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(v.disp.base, g.ox, g.oy, v.disp.base.width * k * z, v.disp.base.height * k * z);
      if (mimg) {
        if (!v.disp.maskBase || v.disp.maskFor !== mimg || v.disp.maskInv !== v.mask.inverted) {
          const kk = baseFactor(mimg); v.disp.maskBase = maskCanvas(kk > 1 ? blockAverage(mimg, kk) : mimg, v.mask.inverted); v.disp.maskFor = mimg; v.disp.maskInv = v.mask.inverted;
        }
        ctx.drawImage(v.disp.maskBase, g.ox, g.oy, iw * z, ih * z);
      }
    } else {
      const x0 = clamp(Math.floor(-g.ox / z), 0, iw - 1), y0 = clamp(Math.floor(-g.oy / z), 0, ih - 1);
      const x1 = clamp(Math.ceil((g.W - g.ox) / z), x0 + 1, iw), y1 = clamp(Math.ceil((g.H - g.oy) / z), y0 + 1, ih);
      const key = [x0, y0, x1, y1, stfKey(v)].join(',');
      if (!v.disp.detail || v.disp.detail.key !== key || v.disp.detail.img !== v.img) {
        const sub = { w: iw, nc: v.img.nc, ch: v.img.ch };
        const dc = (v.disp.detail && v.disp.detail.canvas) || document.createElement('canvas'); dc.width = x1 - x0; dc.height = y1 - y0;
        const dctx = dc.getContext('2d'), id = dctx.createImageData(x1 - x0, y1 - y0);
        fillRGBA(id.data, sub, stfLUTs(v), x0, y0, x1 - x0, y1 - y0); dctx.putImageData(id, 0, 0);
        v.disp.detail = { key, canvas: dc, img: v.img }; v.disp.maskDetail = null;
      }
      ctx.imageSmoothingEnabled = z < 1;
      ctx.drawImage(v.disp.detail.canvas, g.ox + x0 * z, g.oy + y0 * z, (x1 - x0) * z, (y1 - y0) * z);
      if (mimg) {
        if (!v.disp.maskDetail || v.disp.maskDetail.key !== key + v.mask.inverted) {
          const mc = maskCanvas(mimg.crop(x0, y0, x1 - x0, y1 - y0), v.mask.inverted); v.disp.maskDetail = { key: key + v.mask.inverted, canvas: mc };
        }
        ctx.drawImage(v.disp.maskDetail.canvas, g.ox + x0 * z, g.oy + y0 * z, (x1 - x0) * z, (y1 - y0) * z);
      }
    }
  }
  if (act && v.regionPreview) {
    const r = v.regionPreview; ctx.imageSmoothingEnabled = z < 1;
    ctx.drawImage(r.canvas, g.ox + r.x * z, g.oy + r.y * z, r.w * z, r.h * z);
    ctx.strokeStyle = MARK_COL; ctx.lineWidth = 1.5; ctx.setLineDash([]); ctx.strokeRect(g.ox + r.x * z, g.oy + r.y * z, r.w * z, r.h * z);
  }
  if (v.preview) {
    const p = v.preview; ctx.strokeStyle = '#6aa8ec'; ctx.lineWidth = 1.5; ctx.setLineDash([6, 4]);
    ctx.strokeRect(g.ox + p.x * z, g.oy + p.y * z, p.w * z, p.h * z); ctx.setLineDash([]);
    ctx.fillStyle = '#6aa8ec'; ctx.font = '600 12px "Sidera Sans", system-ui, sans-serif'; ctx.fillText(t('Vorschau'), g.ox + p.x * z + 4, g.oy + p.y * z - 5);
  }
  if (act && v.stars && v.stars.length) {
    ctx.strokeStyle = 'rgba(106,168,236,0.9)'; ctx.lineWidth = 1.2;
    for (const s of v.stars) { const r = Math.max(5, s.fwhm * 1.6 * z); ctx.beginPath(); ctx.arc(g.ox + (s.x + 0.5) * z, g.oy + (s.y + 0.5) * z, r, 0, 2 * Math.PI); ctx.stroke(); }
  }
  if (act && App.dragRect) {
    const d = App.dragRect; ctx.strokeStyle = '#6aa8ec'; ctx.setLineDash([4, 3]); ctx.lineWidth = 1.2;
    ctx.strokeRect(g.ox + d.x * z, g.oy + d.y * z, d.w * z, d.h * z); ctx.setLineDash([]);
  }
  const fd = App.focusDlg;
  if (act && fd && fd.widget && fd.widget.overlay && App.dialogs.get(fd.proc) === fd) fd.widget.overlay(fd, ctx, g, v);
  if (act && App.compare && typeof drawCompareBadge === 'function') drawCompareBadge(v, ctx);
}

// ---------- Ansichten verwalten ----------
function applyAutoSTF(v, linked = true, rerender = true, pre = null) {
  const p = pre || autoSTFParams(v.img, linked); // pre: im Rechen-Thread vorberechnet
  v.stf.ch = [0, 1, 2].map(c => ({ ...p[Math.min(c, p.length - 1)] })); v.stf.enabled = true; v.stf.linked = linked; v.invalidate();
  if (rerender) { render(); if (typeof refreshViewbar === 'function') refreshViewbar(); if (typeof refreshDialogsForView === 'function') refreshDialogsForView(); }
}
function addView(img, o = {}) {
  const id = uniqueId(o.id || 'Bild'), v = new View(id, img, o);
  App.views.set(id, v); App.order.push(id);
  if (o.autoSTF !== false && App.settings.autoSTF) applyAutoSTF(v, true, false, o.stfAuto || null);
  if (o.activate !== false) setActive(id); else if (typeof renderTabs === 'function') renderTabs();
  return v;
}
function setActive(id) {
  if (!App.views.has(id)) return;
  if (App.compare && App.compare.v.id !== id) compareEnd();
  const prev = activeView(); if (prev && prev.id !== id) { prev.rt = null; }
  App.activeId = id;
  const nv = App.views.get(id); if (nv.win && nv.win.min) nv.win.min = false;
  if (typeof raiseWindow === 'function') raiseWindow(nv);
  if (typeof renderTabs === 'function') renderTabs();
  if (typeof refreshPanels === 'function') refreshPanels();
  if (typeof refreshDialogsForView === 'function') refreshDialogsForView();
  render();
}
function closeView(id) {
  const v = App.views.get(id); if (!v) return;
  if (App.compare && App.compare.v === v) compareEnd();
  App.views.delete(id); App.order = App.order.filter(x => x !== id);
  if (v.el) v.el.remove(); if (v.iconEl) v.iconEl.remove(); v.el = v.cv = v.iconEl = null;
  for (const w of App.views.values()) if (w.mask && w.mask.id === id) { w.mask = null; w.invalidate(); }
  if (App.activeId === id) { const rest = App.order.map(x => App.views.get(x)).filter(w => w.win && !w.win.min).sort((a, b) => b.win.z - a.win.z); App.activeId = (rest[0] && rest[0].id) || App.order[App.order.length - 1] || null; }
  if (typeof renderTabs === 'function') renderTabs();
  if (typeof refreshPanels === 'function') refreshPanels();
  if (typeof refreshDialogsForView === 'function') refreshDialogsForView();
  render();
}
function renameView(v, nid) {
  nid = sanitizeId(nid); if (nid === v.id) return true;
  if (App.views.has(nid)) { toast('Der Name „' + nid + '“ ist schon vergeben', 'err'); return false; }
  const old = v.id; App.views.delete(old); v.id = nid; App.views.set(nid, v); App.order = App.order.map(x => (x === old ? nid : x));
  if (App.activeId === old) App.activeId = nid;
  for (const w of App.views.values()) { if (w.mask && w.mask.id === old) w.mask.id = nid; for (const h of w.hist) if (h.mask && h.mask.id === old) h.mask.id = nid; }
  renderTabs(); refreshPanels(); refreshDialogsForView(); return true;
}

// ---------- Verlauf ----------
function snapBytes() {
  const seen = new Set(); let total = 0;
  for (const v of App.views.values()) for (const h of v.hist) for (const im of [h.snap, h.mask && h.mask.img]) if (im && !seen.has(im)) { seen.add(im); total += im.bytes; }
  return total;
}
function enforceHistoryBudget() {
  const budget = (App.settings.historyMB || (isMobile() ? 320 : 1000)) * 1048576;
  let total = snapBytes(); if (total <= budget) return;
  const cand = [];
  for (const v of App.views.values()) v.hist.forEach((h, i) => { if (h.snap && !h.keep && i !== v.hIndex && h.proc) cand.push({ h, t: h.time }); });
  cand.sort((a, b) => a.t - b.t);
  for (const c of cand) { if (total <= budget) break; total -= c.h.snap.bytes; c.h.snap = null; }
}
function saveStfToEntry(v) { const e = v.hist[v.hIndex]; if (e) e.stf = deepClone(v.stf); }
// Hängt das Ergebnis von anderen offenen Bildern ab, muss der Zustand gespeichert bleiben: Diese Bilder können sich
// ändern oder geschlossen werden, eine spätere Neuberechnung ergäbe dann etwas anderes
function histNeedsSnap(def, p, v) {
  for (const q of def.params) {
    const x = q.k ? p[q.k] : null;
    if (q.t === 'view' && x && App.views.has(x)) return true;
    if (q.t === 'views' && Array.isArray(x) && x.length) return true;
    if (q.t === 'expr' && typeof x === 'string') { const ids = new Set(x.match(/[A-Za-z_]\w*/g) || []); for (const id of App.views.keys()) if (ids.has(id)) return true; }
  }
  return false;
}
function commitHistory(v, img, e) {
  saveStfToEntry(v);
  v.hist.splice(v.hIndex + 1);
  v.hist.push({ ...e, snap: img, time: Date.now() }); v.hIndex = v.hist.length - 1;
  v.setImage(img); v.regionPreview = null; v.rt = null; v.stars = null;
  if (v.mask && !maskImgOf(v)) { v.mask = null; toast('Maske entfernt (Bildgröße hat sich geändert)'); }
  enforceHistoryBudget();
}
async function goHistory(v, k) {
  if (typeof compareEnd === 'function') compareEnd();
  if (!v || k < 0 || k >= v.hist.length || k === v.hIndex || App.busy) return;
  let img = v.hist[k].snap;
  if (!img) {
    let j = k; while (j > 0 && !v.hist[j].snap) j--;
    img = v.hist[j].snap;
    const job = new Job((f, m) => setBusy(f, m)); showBusy('Verlauf wird rekonstruiert', job);
    try {
      for (let t = j + 1; t <= k; t++) {
        const e = v.hist[t], def = PROCS[e.proc];
        if (!def) throw new Error('Zustand kann nicht rekonstruiert werden');
        const sj = job.sub((t - j - 1) / (k - j), (t - j) / (k - j)), mv = e.mask && !def.geometry ? App.views.get(e.mask.id) : null, mk = e.mask && !def.geometry ? e.mask.img || (mv && mv.img) || null : null;
        // ohne die damalige Maske käme ein anderes Bild heraus – dann lieber melden als still etwas Falsches zeigen
        if (e.mask && !def.geometry && !(mk && mk.sameSize(img))) throw new Error(t('Zustand kann nicht rekonstruiert werden: Maske {0} fehlt', e.mask.id));
        let r;
        if (computeEligible(def)) {
          try { r = await computeRun(def, img, e.params, v, { mask: mk, maskInv: !!(e.mask && e.mask.inverted) }, sj); }
          catch (err) { if (!err.fallback) throw err; r = undefined; }
        }
        if (r === undefined) {
          r = await def.run.call(def, img, e.params, makeCtx(v, sj));
          if (r instanceof Img) r = { img: r };
          if (mk && r.img.sameSize(img)) r.img = blendMask(img, r.img, mk, e.mask.inverted);
        }
        if (r instanceof Img) r = { img: r };
        img = r.img;
      }
      v.hist[k].snap = img;
    } catch (err) { log('Verlauf: ' + err.message, 'err'); toast(err.message, 'err'); return; }
    finally { hideBusy(); }
  }
  saveStfToEntry(v);
  v.hIndex = k; v.setImage(img); v.regionPreview = null; v.rt = null; v.stars = null;
  if (v.hist[k].stf) { v.stf = deepClone(v.hist[k].stf); v.invalidate(); }
  enforceHistoryBudget(); render(); refreshPanels(); refreshDialogsForView();
}
const undo = () => { const v = activeView(); if (v) goHistory(v, v.hIndex - 1); };
const redo = () => { const v = activeView(); if (v) goHistory(v, v.hIndex + 1); };

// ---------- Prozess-Ausführung ----------
function makeCtx(v, job, o = {}) {
  let pv = v ? v.preview : null;
  if (pv && o.region) {
    const r = o.region, x0 = Math.max(pv.x, r.x) - r.x, y0 = Math.max(pv.y, r.y) - r.y, x1 = Math.min(pv.x + pv.w, r.x + r.w) - r.x, y1 = Math.min(pv.y + pv.h, r.y + r.h) - r.y;
    pv = x1 > x0 + 2 && y1 > y0 + 2 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  }
  return {
    job, log: (m, l) => log(m, l), view: v ? { id: v.id, meta: v.meta, fits: v.fits, preview: pv } : null, viewId: v ? v.id : 'Bild',
    getView: id => { const w = App.views.get(id); if (!w) throw new Error('Bild nicht gefunden: ' + (id || '(keins gewählt)')); return { id: w.id, img: w.img, fits: w.fits, meta: w.meta }; },
    getImg: id => { const w = App.views.get(id); if (!w) throw new Error('Bild nicht gefunden: ' + (id || '(keins gewählt)')); return w.img; },
    allImages: () => new Map([...App.views].map(([k, w]) => [k, w.img])),
    setMeta: (id, m) => { const w = App.views.get(id); if (w) Object.assign(w.meta, m); },
    batch: o.batch || null, region: o.region || null
  };
}
// Arbeitsmenge in Megapixeln (für die Erfahrungswerte der Restzeit)
function procWorkMP(def, v, p, region) {
  if (region) return region.w * region.h / 1e6;
  if (v && def.kind !== 'global') return v.img.n * Math.max(1, v.img.nc / 1.5) / 1e6;
  if (p.video && typeof VIDEO_SOURCES !== 'undefined' && VIDEO_SOURCES.has(p.video)) {
    // Videos: Frames × Bildgröße (bereits analysierte Videos brauchen etwa ein Drittel weniger)
    const sv = VIDEO_SOURCES.get(p.video), [a, b] = frameRange(sv, p), done = sv.analysis && sv.analysis.key === analysisKey(sv, p) ? 0.68 : 1;
    return (b - a) * sv.w * sv.h * Math.max(1, sv.nc) / 1e6 * done * (sv.lossy ? 3 : 1);
  }
  let mp = 0; for (const k of ['targets', 'frames', 'lights']) if (Array.isArray(p[k])) for (const id of p[k]) { const w = App.views.get(id); if (w) mp += w.img.n * Math.max(1, w.img.nc / 1.5) / 1e6; }
  return mp || 1;
}
function procNeedsTarget(def) { return def.kind === 'view' || def.kind === 'create' || (def.kind === 'analysis' && !def.global); }
async function runProcess(procId, params, opts = {}) {
  if (typeof compareEnd === 'function') compareEnd(); // Vorher/Nachher-Ansicht verlassen, bevor gerechnet wird
  procId = procCanon(procId);
  const def = PROCS[procId];
  if (!def) { toast('Unbekannter Prozess: ' + procId, 'err'); return null; }
  if (App.busy) { toast('Bitte warten – ein Prozess läuft noch'); return null; }
  const v = opts.view !== undefined ? opts.view : activeView();
  if (procNeedsTarget(def) && !v) { toast('Kein Bild aktiv – bitte zuerst ein Bild öffnen'); return null; }
  const p = procParamsMerged(procId, params), job = new Job((f, m) => setBusy(f, m)), t0 = now();
  const mp = procWorkMP(def, v, p, opts.region);
  showBusy(opts.region ? procId + ' · Vorschau' : procId, job, { prior: def.estimate ? def.estimate(p, v) : procTimePrior(procId, mp) });
  try {
    const region = opts.region || null;
    let input = v && def.kind !== 'global' ? v.img : null;
    if (region && input) input = input.crop(region.x, region.y, region.w, region.h);
    const useMask = !!(v && input && !def.geometry && def.kind !== 'create' && def.kind !== 'global' && v.mask);
    let mk = useMask ? maskImgOf(v) : null;
    if (mk && region) mk = mk.crop(region.x, region.y, region.w, region.h);
    // Rechnen im Rechen-Thread (80w_ui_compute.js) – die Oberfläche bleibt bedienbar; sonst wie bisher hier
    let res;
    if (computeEligible(def, opts)) {
      try { res = await computeRun(def, input, p, v, { region, mask: mk, maskInv: useMask && v.mask.inverted }, job); computeNote('worker'); }
      catch (e) { if (!e.fallback) throw e; res = undefined; computeNote('fallback', procId, e.message); if (typeof console !== 'undefined') console.info(procId + ': im Hauptthread – ' + e.message); }
    }
    if (res === undefined) {
      computeNote('main');
      res = await def.run.call(def, input, p, makeCtx(v, job, { region, batch: opts.batch }));
      if (res instanceof Img) res = { img: res };
      res = res || {};
      if (res.img && mk) res.img = blendMask(input, res.img, mk, v.mask.inverted);
    }
    if (res instanceof Img) res = { img: res };
    res = res || {};
    if (res.img && useMask && !mk) log('Maske passt nicht zur Bildgröße – ohne Maske angewendet', 'warn');
    if (region) return res;
    if (res.img && v) {
      commitHistory(v, res.img, { label: procId, proc: procId, params: p, keep: histNeedsSnap(def, p, v),
        mask: mk ? { id: v.mask.id, inverted: !!v.mask.inverted, img: mk } : null }); // Maskenbild mitführen: die Maske kann später geändert oder geschlossen werden
      if (def.stretch && v.stf.enabled && !opts.keepSTF) { v.stf.enabled = false; v.invalidate(); log('STF ausgeschaltet – das Bild ist jetzt nichtlinear gestreckt.'); }
    }
    if (res.fits && v) v.fits = res.fits;
    if (res.rename && v) renameView(v, res.rename);
    let last = null;
    for (const o of res.outputs || []) {
      if (!o.img) continue;
      last = addView(o.img, { id: o.id, fits: o.fits || (v ? v.fits : []), meta: o.meta || {}, created: `Erzeugt von ${procId}`, autoSTF: !o.isMask && !o.noSTF, stfAuto: Array.isArray(o.stfAuto) ? o.stfAuto : null, activate: false, source: procId });
      log(`  → neues Bild ${last.id} (${o.img.w}×${o.img.h}${o.img.nc > 1 ? ', RGB' : ''})`);
    }
    if (last && opts.activateOutput !== false) setActive(last.id);
    if (res.overlay && v) v.stars = res.overlay.stars;
    addRecent(procId); procTimeLearn(procId, mp, (now() - t0) / 1000);
    log(`${procId}${v && def.kind !== 'global' ? ' → ' + v.id : ''}: ${((now() - t0) / 1000).toFixed(2)} s`, 'ok');
    render(); refreshPanels(); if (typeof refreshViewbar === 'function') refreshViewbar();
    return res;
  } catch (e) {
    if (e.cancelled) log(`${procId}: abgebrochen`, 'warn');
    else { log(`${procId}: ${e.message}`, 'err'); toast(e.message, 'err'); if (typeof console !== 'undefined') console.error(e); }
    return null;
  } finally { hideBusy(); }
}
function addRecent(id) { App.recent = [id, ...App.recent.filter(x => x !== id)].slice(0, 8); store.set('recent', App.recent); if (typeof renderExplorer === 'function') renderExplorer(); }
