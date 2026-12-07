// =====================================================================
//  Bearbeitungs-Assistent: acht Schritte vom Stapel zum fertigen Bild,
//  mit Schrittanzeige („06 / 08“), Histogramm und Kurve übereinander
//  und Export als Hochformat-Video (Reel, 9:16). Außerdem das Widget
//  der Tonkurve.
// =====================================================================

// ---------- Histogramm + Kurve (gemeinsam für Widget, Assistent und Reel) ----------
// o: { before, after: Float64Array-Histogramme, curve: Funktion oder Float32Array(257), pivot, reveal (0…1, Kurve teilweise),
//      mix (0…1 Überblendung vorher→nachher), font (Skalierung), colors }
function drawScope(ctx, x0, y0, W, H, o = {}) {
  const s = o.scale || 1, cs = getComputedStyle(document.documentElement);
  const col = k => (cs.getPropertyValue(k) || '').trim();
  const C = { deep: o.deep || col('--deep') || '#090807', line: col('--line') || '#2e2a24', line2: col('--line-2') || '#474036', ink: col('--ink') || '#ece6d9', muted: col('--muted') || '#9a917f', accent: col('--accent') || '#e9573a', sel: col('--sel') || '#d6c497' };
  ctx.save(); ctx.translate(x0, y0);
  ctx.fillStyle = C.deep; ctx.fillRect(0, 0, W, H);
  // Raster mit Skalenstrichen wie auf einem Messinstrument
  ctx.strokeStyle = C.line; ctx.lineWidth = 1 * s;
  for (let i = 1; i < 4; i++) { const x = Math.round(W * i / 4) + 0.5, y = Math.round(H * i / 4) + 0.5; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
  ctx.strokeStyle = C.line2;
  for (let i = 0; i <= 40; i++) { const x = Math.round(W * i / 40) + 0.5, l = (i % 10 === 0 ? 9 : i % 5 === 0 ? 6 : 3) * s; ctx.beginPath(); ctx.moveTo(x, H); ctx.lineTo(x, H - l); ctx.stroke(); }
  const area = (h, fill, stroke) => {
    if (!h) return; const n = h.length; let mx = 0; for (let i = 1; i < n - 1; i++) mx = Math.max(mx, Math.log1p(h[i]));
    ctx.beginPath(); ctx.moveTo(0, H);
    for (let i = 0; i < n; i++) { const v = Math.log1p(h[i]) / (mx || 1); ctx.lineTo((i + 0.5) / n * W, H - Math.min(1, v) * (H - 8 * s)); }
    ctx.lineTo(W, H); ctx.closePath();
    if (fill) { ctx.fillStyle = fill; ctx.fill(); } if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5 * s; ctx.stroke(); }
  };
  const mix = o.mix === undefined ? 1 : o.mix;
  if (o.before) { ctx.globalAlpha = o.after ? 1 - 0.55 * mix : 1; area(o.before, 'rgba(154,145,127,0.30)'); ctx.globalAlpha = 1; }
  if (o.after) { ctx.globalAlpha = mix; area(o.after, null, C.ink); ctx.globalAlpha = 1; }
  // Diagonale = keine Änderung
  ctx.strokeStyle = C.line2; ctx.setLineDash([3 * s, 4 * s]); ctx.lineWidth = 1 * s; ctx.beginPath(); ctx.moveTo(0, H); ctx.lineTo(W, 0); ctx.stroke(); ctx.setLineDash([]);
  if (o.curve) {
    const f = typeof o.curve === 'function' ? o.curve : x => { const c = o.curve, t = clamp01(x) * (c.length - 1), i = Math.floor(t); return i >= c.length - 1 ? c[c.length - 1] : c[i] + (c[i + 1] - c[i]) * (t - i); };
    const rv = o.reveal === undefined ? 1 : o.reveal;
    ctx.strokeStyle = C.accent; ctx.lineWidth = 2.4 * s; ctx.lineJoin = 'round'; ctx.beginPath();
    const N = 256; for (let i = 0; i <= N * rv; i++) { const x = i / N, y = clamp01(f(x)); if (i) ctx.lineTo(x * W, H - y * H); else ctx.moveTo(0, H - y * H); }
    ctx.stroke();
    if (o.pivot !== undefined && o.pivot !== null && rv >= 1) {
      const px = o.pivot * W, py = H - clamp01(f(o.pivot)) * H;
      ctx.strokeStyle = C.sel; ctx.setLineDash([2 * s, 3 * s]); ctx.beginPath(); ctx.moveTo(px, H); ctx.lineTo(px, py); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = C.deep; ctx.strokeStyle = C.sel; ctx.lineWidth = 1.6 * s; ctx.beginPath(); ctx.arc(px, py, 4.5 * s, 0, 2 * Math.PI); ctx.fill(); ctx.stroke();
    }
  }
  ctx.strokeStyle = C.line2; ctx.lineWidth = 1 * s; ctx.strokeRect(0.5, 0.5, W - 1, H - 1);
  ctx.restore();
}
const scopeHist = img => histOf(img.nc >= 3 ? luminanceOf(img) : img.ch[0], 256);

// ---------- Widget: Tonkurve ----------
WIDGETS.tonecurve = {
  mount(d, box) {
    d.state.cv = el('canvas', { class: 'scope-canvas', 'aria-label': 'Histogramm und Tonkurve' });
    d.state.info = el('div', { class: 'scope-info' });
    box.append(d.state.cv, d.state.info, el('p', { class: 'prm-info', text: 'Waagrecht ziehen verschiebt den Drehpunkt, senkrecht ändert den Kontrast. Gefüllt: Histogramm vorher, Linie: nachher.' }));
    const cv = d.state.cv; let drag = null;
    cv.addEventListener('pointerdown', e => { const r = cv.getBoundingClientRect(); drag = { y: e.clientY, c: d.params.contrast, r }; cv.setPointerCapture(e.pointerId); this.move(d, e, drag); });
    cv.addEventListener('pointermove', e => { if (drag) this.move(d, e, drag); });
    cv.addEventListener('pointerup', () => { drag = null; });
    this.viewChanged(d);
  },
  move(d, e, drag) {
    const x = clamp((e.clientX - drag.r.left) / drag.r.width, 0.02, 0.98), c = clamp(drag.c + (drag.y - e.clientY) / drag.r.height, 0, 1);
    if (d.params.pivotMode !== 'manual') d.change('pivotMode', 'manual');
    d.change('pivot', +x.toFixed(3)); d.change('contrast', +c.toFixed(2)); d.syncControls(); this.draw(d);
  },
  viewChanged(d) {
    const v = activeView(); d.state.st = null; d.state.h = null;
    if (v) { const p = proxyOf(v), L = luminanceOf(p); d.state.st = toneStats(L, p.w, p.h); d.state.h = histOf(L, 256); d.state.L = L; }
    this.draw(d);
  },
  update(d) { this.draw(d); }, sync(d) { this.draw(d); },
  draw(d) {
    const cv = d.state.cv; if (!cv || !cv.isConnected) return;
    const { ctx, W, H } = prepCanvas(cv), st = d.state.st || { pivot: 0.35, bg: 0.1, noise: 0.01 }, f = toneCurveFn(d.params, st);
    let after = null;
    if (d.state.L) { const L = d.state.L, a = new Float64Array(256), stp = Math.max(1, Math.floor(L.length / 2e5)); for (let i = 0; i < L.length; i += stp) a[Math.min(255, Math.floor(f(L[i]) * 256))]++; after = a; }
    const pv = d.params.pivotMode === 'manual' ? d.params.pivot : st.pivot;
    drawScope(ctx, 0, 0, W, H, { before: d.state.h, after, curve: f, pivot: pv });
    d.state.info.textContent = t('Himmel {0} · Drehpunkt {1} · Kontrast {2}', st.bg.toFixed(3), pv.toFixed(3), d.params.contrast.toFixed(2));
  }
};

// ---------- Schritte ----------
const ASSIST_STEPS = [
  { id: 'crop', t: 'Zuschnitt', s: 'Stapelränder weg · Ausschnitt festlegen', why: 'Am Rand eines Stapels fehlen Daten. Diese Streifen verfälschen sonst die Hintergrundmodellierung – deshalb kommen sie zuerst weg.', procs: ['Crop', 'DynamicCrop'], auto: assistAutoCrop },
  { id: 'bg', t: 'Hintergrund', s: 'Gradienten modellieren · Lichtverschmutzung abziehen', why: 'Lichtverschmutzung, Mond und Vignettierung legen einen ungleichmäßigen Schleier über das Bild. Er wird aus Hintergrundproben modelliert und abgezogen.', procs: ['AutomaticBackgroundExtractor', 'DynamicBackgroundExtraction', 'GradientCorrection'], auto: () => runProcess('AutomaticBackgroundExtractor', {}) },
  { id: 'color', t: 'Farbe', s: 'Hintergrund neutral · Weißabgleich über Sterne', why: 'Der Himmel soll neutral grau sein, die Sterne liefern den Weißabgleich. Ein verbliebener Grünstich wird zum Schluss entfernt.', procs: ['BackgroundNeutralization', 'ColorCalibration', 'SCNR'], auto: async v => { if (v.img.nc < 3) return 'skip'; if (!await runProcess('BackgroundNeutralization', {})) return null; if (!await runProcess('ColorCalibration', {})) return null; return runProcess('SCNR', {}); } },
  { id: 'sharp', t: 'Schärfe', s: 'BlurX · Sterne kleiner, Nebel feiner', why: 'BlurX misst die Sterngröße (PSF) und rechnet die Unschärfe von Optik und Luftunruhe zurück – Sterne werden kleiner, Nebelstrukturen feiner.', procs: ['BlurX', 'Deconvolution'], auto: () => runProcess('BlurX', {}) },
  { id: 'stretch', t: 'Strecken', s: 'Vom linearen zum sichtbaren Bild', why: 'Die Rohdaten sind linear und fast schwarz. Die Streckung hebt die schwachen Signale an, ohne die hellen Bereiche ausbrennen zu lassen.', procs: ['HistogramTransformation', 'GeneralizedHyperbolicStretch', 'ArcsinhStretch'], auto: assistAutoStretch, curve: true },
  { id: 'tone', t: 'Tonkurve', s: p => t('Kontrastkurve auf den Nebel · Feinschärfung {0}', p && p.sharpen !== undefined ? p.sharpen : 1), why: 'Eine S-Kurve um die Nebel-Mitte gibt Tiefe. Himmel und Sterne bleiben dabei geschützt; eine leichte Feinschärfung holt feine Strukturen heraus.', procs: ['ToneCurve', 'CurvesTransformation'], auto: () => runProcess('ToneCurve', {}), curve: true },
  { id: 'stars', t: 'Sterne', s: 'StarX trennen · verkleinern · zurückmischen', why: 'Die vielen Sterne lenken vom Nebel ab. StarX trennt sie ab, sie werden kleiner und etwas dunkler gerechnet und dann wieder eingemischt.', procs: ['StarReduction', 'StarX'], auto: () => runProcess('StarReduction', {}) },
  { id: 'finish', t: 'Feinschliff', s: 'Rauschen · Sättigung · fertig', why: 'Zum Schluss nimmt NoiseX das Restrauschen, eine behutsame Sättigung bringt die Farben – Sterne und dunkler Himmel bleiben geschützt.', procs: ['NoiseX', 'ColorSaturation'], auto: async v => { const r = await runProcess('NoiseX', { amountHF: 0.7, amountLF: 0.45 }); if (!r) return null; return v.img.nc >= 3 ? runProcess('ColorSaturation', { amount: 0.25 }) : r; } }
];
const stepSub = (st, p) => (typeof st.s === 'function' ? st.s(p) : st.s);

// Zuschnitt automatisch: Ränder, in denen mehr als die Hälfte der Pixel leer (0) ist
async function assistAutoCrop(v) {
  const img = v.img, w = img.w, h = img.h, L = img.ch[0], empty = i => !(L[i] > 1e-6) || (img.nc >= 3 && !(img.ch[1][i] > 1e-6) && !(img.ch[2][i] > 1e-6));
  const rowBad = y => { let c = 0; for (let x = 0; x < w; x += 2) if (empty(y * w + x)) c++; return c > 0.25 * w; };
  const colBad = x => { let c = 0; for (let y = 0; y < h; y += 2) if (empty(y * w + x)) c++; return c > 0.25 * h; };
  let t = 0, b = 0, l = 0, r = 0;
  while (t < h / 4 && rowBad(t)) t++; while (b < h / 4 && rowBad(h - 1 - b)) b++;
  while (l < w / 4 && colBad(l)) l++; while (r < w / 4 && colBad(w - 1 - r)) r++;
  if (!(t + b + l + r)) { toast('Keine Stapelränder gefunden – Zuschnitt übersprungen'); return 'skip'; }
  const m = 4; // etwas Sicherheitsabstand
  return runProcess('Crop', { left: -(l + m), top: -(t + m), right: -(r + m), bottom: -(b + m) });
}
// Strecken automatisch: Auto-STF ermitteln und dauerhaft anwenden (nur bei linearen Daten)
async function assistAutoStretch(v) {
  const { bg, sky } = skyStats(luminanceOf(proxyOf(v)));
  if (bg > 0.08) { // schon gestreckt: nur einen zu hellen Himmel abdunkeln (Schwarzpunkt + Mittelton)
    if (bg < 0.13) { toast('Das Bild ist bereits gestreckt – Schritt übersprungen'); return 'skip'; }
    const c0 = Math.max(0, bg - 4 * sky - 0.02), x1 = (bg - c0) / (1 - c0), m = mtfSolve(x1, 0.1);
    log(t('Assistent: Bild ist bereits gestreckt – Himmel {0} → 0,10 (Schwarzpunkt {1}, Mittelton {2})', bg.toFixed(3), c0.toFixed(3), m.toFixed(3)));
    return runProcess('HistogramTransformation', { Kc0: c0, Km: m, Kc1: 1 });
  }
  // wie Auto-STF, aber mit dunklerem Himmel (0,16 statt 0,25): die Tonkurve danach braucht Luft nach unten
  const st = autoSTFParams(v.img, true, -2.8, 0.16);
  v.stf.ch = [0, 1, 2].map(c => ({ ...st[Math.min(c, st.length - 1)] })); v.stf.enabled = true; v.stf.linked = true; v.invalidate();
  const p = {}; 'RGB'.split('').forEach((c, i) => { const s = v.stf.ch[i]; Object.assign(p, { [c + 'c0']: s.c0, [c + 'm']: s.m, [c + 'c1']: s.c1 }); });
  return runProcess('ScreenTransferFunction', p);
}
// Kurve eines Verlaufseintrags (für die Überlagerung im Histogramm)
function assistCurveOf(e, img) {
  if (!e || !e.proc) return null; const def = PROCS[e.proc], p = e.params || {};
  try {
    if (e.proc === 'ToneCurve') { const L = img ? luminanceOf(img) : null; return toneCurveFn(p, L ? toneStats(L, img.w, img.h) : { pivot: p.pivot || 0.35 }); }
    if (e.proc === 'CurvesTransformation') { const c = p.curves && p.curves.K; if (!c || isIdentityCurve(c)) return null; const l = curveLUT(c, p.interp); return x => lutEval(l, x); }
    if (p.Rc0 !== undefined || p.Kc0 !== undefined) return x => { let y = p.Rc0 !== undefined ? htApply(x, p.Rc0, p.Rm, p.Rc1) : x; if (p.Kc0 !== undefined) y = htApply(y, p.Kc0, p.Km, p.Kc1); return y; };
    if (def && def.fn) return def.fn.call(def, p);
  } catch (err) { /* keine Kurve */ }
  return null;
}
function lutsForStf(stf, nc) {
  const n = nc >= 3 ? 3 : 1;
  if (!stf || !stf.enabled) return Array(n).fill(ID_LUT);
  return Array.from({ length: n }, (_, c) => { const s = stf.ch[stf.linked ? 0 : c] || stf.ch[0], L = new Uint8Array(65536); for (let i = 0; i < 65536; i++) L[i] = Math.round(255 * htApply(i / 65535, s.c0, s.m, s.c1)); return L; });
}
// Verkleinerte, für die Anzeige gestreckte Fassung (JPEG) + Histogramm der Daten
async function assistSnap(img, stf) {
  const k = Math.max(1, Math.max(img.w, img.h) / 1200), w2 = Math.max(1, Math.round(img.w / k)), h2 = Math.max(1, Math.round(img.h / k)), nc = Math.min(3, img.nc);
  const small = new Img(w2, h2, nc); for (let c = 0; c < nc; c++) small.ch[c] = k > 1 ? resampleAreaCh(img.ch[c], img.w, img.h, w2, h2) : img.ch[c].slice();
  const cv = imgToCanvas(small, lutsForStf(stf, nc));
  const blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.9));
  return { blob, hist: scopeHist(small), w: w2, h: h2 };
}

// ---------- Assistent: Zustand und Karte ----------
function assistView() { const a = App.assist; return a ? App.views.get(a.viewId) || null : null; }
function openAssistant() {
  const v = activeView();
  if (!v) { toast('Kein Bild aktiv – bitte zuerst ein Bild öffnen'); return; }
  if (!App.assist || App.assist.viewId !== v.id) App.assist = { viewId: v.id, step: 0, rec: [], entry: v.hist[v.hIndex], busy: false };
  let card = $('#assist');
  if (!card) { card = el('section', { class: 'assist', id: 'assist', role: 'dialog', 'aria-label': 'Bearbeitungs-Assistent' }); $('#canvasWrap').append(card); }
  card.hidden = false; renderAssistant();
}
function closeAssistant() { const c = $('#assist'); if (c) c.hidden = true; }
function assistEnter(i) {
  const a = App.assist, v = assistView(); if (!a || !v) return;
  a.step = clamp(i, 0, ASSIST_STEPS.length - 1); a.entry = v.hist[v.hIndex]; renderAssistant();
}
// Schritt abschließen: falls sich das Bild seit Betreten geändert hat, vorher/nachher festhalten
async function assistCommit(skipped = false) {
  const a = App.assist, v = assistView(); if (!a || !v) return;
  const st = ASSIST_STEPS[a.step], cur = v.hist[v.hIndex];
  if (skipped || cur === a.entry) { if (skipped) a.rec[a.step] = { skipped: true }; return; }
  const before = a.entry && a.entry.snap ? a.entry.snap : null;
  const entries = v.hist.slice(v.hist.indexOf(a.entry) + 1, v.hIndex + 1);
  let curve = null, params = null;
  if (st.curve) for (let i = entries.length - 1; i >= 0 && !curve; i--) { curve = assistCurveOf(entries[i], before); if (curve) params = entries[i].params; }
  if (!params) { const last = entries.filter(e => st.procs.includes(e.proc)).pop(); params = last ? last.params : null; }
  const rec = { procs: [...new Set(entries.map(e => e.proc).filter(Boolean))], params, sub: stepSub(st, params) };
  if (before) rec.before = await assistSnap(before, a.entry.stf || v.stf);
  rec.after = await assistSnap(v.img, v.stf);
  if (curve) { const c = new Float32Array(257); for (let i = 0; i <= 256; i++) c[i] = clamp01(curve(i / 256)); rec.curve = c; if (params && params.pivotMode !== undefined) rec.pivot = params.pivotMode === 'manual' ? params.pivot : toneStats(luminanceOf(before || v.img), (before || v.img).w, (before || v.img).h).pivot; }
  a.rec[a.step] = rec; a.entry = cur;
}
async function assistRun(i, { next = true } = {}) {
  const a = App.assist, v = assistView(); if (!a || !v || a.busy) return false;
  if (App.activeId !== v.id) setActive(v.id);
  a.step = i; a.entry = v.hist[v.hIndex]; a.busy = true; renderAssistant();
  let r = null;
  try { r = await ASSIST_STEPS[i].auto(v); } finally { a.busy = false; }
  if (r === 'skip') { a.rec[i] = { skipped: true }; if (next && i < ASSIST_STEPS.length - 1) a.step = i + 1; a.entry = v.hist[v.hIndex]; renderAssistant(); return true; }
  if (!r) { renderAssistant(); return false; }
  await assistCommit(); if (next && i < ASSIST_STEPS.length - 1) { a.step = i + 1; a.entry = v.hist[v.hIndex]; }
  renderAssistant(); return true;
}
async function assistRunAll() {
  const a = App.assist; if (!a) return;
  for (let i = a.step; i < ASSIST_STEPS.length; i++) { if (!(await assistRun(i))) break; }
}
async function assistNext() { const a = App.assist; if (!a || a.busy) return; await assistCommit(); if (a.step < ASSIST_STEPS.length - 1) assistEnter(a.step + 1); else renderAssistant(); }
function renderAssistant() {
  const card = $('#assist'), a = App.assist; if (!card || card.hidden || !a) return;
  const v = assistView(), N = ASSIST_STEPS.length, st = ASSIST_STEPS[a.step], rec = a.rec[a.step];
  const pad = n => String(n).padStart(2, '0'), doneN = a.rec.filter(r => r && !r.skipped).length;
  card.innerHTML = '';
  const ticks = el('div', { class: 'as-ticks', role: 'list' }, ...ASSIST_STEPS.map((s, i) => el('button', { class: 'as-tick' + (i === a.step ? ' on' : '') + (a.rec[i] && !a.rec[i].skipped ? ' done' : '') + (a.rec[i] && a.rec[i].skipped ? ' skip' : ''), title: `${pad(i + 1)} ${i18nLookup(s.t)}`, 'aria-label': i18nLookup(s.t), onclick: () => { if (!a.busy) assistEnter(i); } })));
  const cv = el('canvas', { class: 'scope-canvas as-scope', 'aria-label': 'Histogramm' });
  card.append(
    el('header', { class: 'as-head' },
      el('div', { class: 'as-count' }, el('span', { class: 'as-n', text: pad(a.step + 1) }), el('span', { class: 'as-of', text: ' / ' + pad(N) })),
      el('span', { class: 'as-label', text: 'Assistent' }),
      el('button', { class: 'icon-btn sm', title: 'Assistent schließen', 'aria-label': 'Schließen', html: svgIco('close', 14), onclick: closeAssistant })),
    ticks,
    el('h3', { class: 'as-title', text: st.t }),
    el('p', { class: 'as-sub', text: stepSub(st, rec && rec.params) }),
    cv,
    el('p', { class: 'as-why', text: st.why }),
    rec ? el('p', { class: 'as-state' + (rec.skipped ? ' skip' : ''), text: rec.skipped ? 'Übersprungen' : t('Erledigt mit {0}', (rec.procs || []).join(', ')) }) : null,
    el('div', { class: 'as-acts' },
      el('button', { class: 'btn primary sm', text: a.busy ? 'Läuft …' : 'Automatisch', disabled: a.busy || !v, onclick: () => assistRun(a.step) }),
      el('button', { class: 'btn sm', text: 'Einstellen …', title: t('Öffnet {0} – nach „Anwenden“ mit „Weiter“ fortfahren', st.procs[0]), disabled: a.busy || !v, onclick: () => { a.entry = a.entry || v.hist[v.hIndex]; openProcess(st.procs[0]); } }),
      el('button', { class: 'btn ghost sm', text: 'Überspringen', disabled: a.busy, onclick: async () => { await assistCommit(true); if (a.step < N - 1) assistEnter(a.step + 1); else renderAssistant(); } })),
    el('div', { class: 'as-nav' },
      el('button', { class: 'btn ghost xs', text: '‹ Zurück', disabled: a.busy || a.step === 0, onclick: () => assistEnter(a.step - 1) }),
      el('button', { class: 'btn ghost xs', text: 'Restliche Schritte automatisch', disabled: a.busy || !v, onclick: assistRunAll }),
      el('span', { class: 'spacer' }),
      el('button', { class: 'btn xs', text: a.step === N - 1 ? 'Fertig ✓' : 'Weiter ›', disabled: a.busy, onclick: assistNext })),
    el('footer', { class: 'as-foot' },
      el('span', { class: 'as-meta', text: t('{0} von {1} Schritten aufgezeichnet', doneN, N) }),
      el('button', { class: 'btn ghost xs', text: 'Reel exportieren (9:16)', disabled: !doneN || a.busy, title: 'Hochformat-Video mit allen aufgezeichneten Schritten (vorher/nachher, Histogramm und Kurve)', onclick: () => openReelExport() })));
  requestAnimationFrame(() => {
    if (!cv.isConnected) return; const { ctx, W, H } = prepCanvas(cv);
    if (rec && rec.after) drawScope(ctx, 0, 0, W, H, { before: rec.before && rec.before.hist, after: rec.after.hist, curve: rec.curve || null, pivot: rec.pivot });
    else if (v) { const h = scopeHist(proxyOf(v)); drawScope(ctx, 0, 0, W, H, { before: h, curve: st.id === 'tone' ? toneCurveFn(procDefaults('ToneCurve'), toneStats(luminanceOf(proxyOf(v)), proxyOf(v).w, proxyOf(v).h)) : null }); }
  });
}

// ---------- Reel-Export (Hochformat 1080×1920) ----------
function reelMime() {
  const c = ['video/mp4;codecs=avc1.42E01F', 'video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  if (typeof MediaRecorder === 'undefined') return null;
  return c.find(m => { try { return MediaRecorder.isTypeSupported(m); } catch (e) { return false; } }) || null;
}
function openReelExport() {
  const a = App.assist, v = assistView(); if (!a || !v) return;
  const mime = reelMime();
  if (!mime) { toast('Dieser Browser kann keine Videos aufnehmen (MediaRecorder fehlt)', 'err'); return; }
  const secs = el('input', { type: 'range', class: 'rng', min: 2, max: 5, step: 0.5, value: store.get('reelSec', 3) }), secsOut = el('span', { class: 'ht-info' });
  const title = el('input', { class: 'inp', value: store.get('reelTitle_' + v.id, v.id.replace(/_/g, ' ')) });
  const upd = () => { secsOut.textContent = t('{0} s je Schritt', secs.value); }; secs.addEventListener('input', upd); upd();
  const prev = el('canvas', { class: 'reel-prev', width: 1080, height: 1920 });
  const body = el('div', { class: 'reel-dlg' }, prev, el('div', { class: 'form' },
    el('div', { class: 'field' }, el('label', { text: 'Titel (Objekt)' }), title),
    el('div', { class: 'field' }, el('label', { text: 'Dauer' }), secs, secsOut),
    el('p', { class: 'muted sm', text: t('Format: {0}. Für Instagram/TikTok ist MP4 ideal; WebM lässt sich z. B. mit HandBrake umwandeln.', mime.startsWith('video/mp4') ? 'MP4 (H.264)' : 'WebM') }),
    el('p', { class: 'muted sm', text: 'Die Aufnahme läuft in Echtzeit – das Fenster bitte im Vordergrund lassen.' })));
  let stop = null;
  const m = openModal({ title: 'Reel exportieren', wide: true, body, onClose: () => { if (stop) stop(true); }, actions: [
    { label: 'Abbrechen', onClick: () => true },
    { label: 'Aufnehmen und speichern', primary: true, onClick: async () => {
      store.set('reelSec', +secs.value); store.set('reelTitle_' + v.id, title.value);
      const btn = m.box.querySelector('.btn.primary'); if (btn) { btn.disabled = true; btn.textContent = i18nLookup('Aufnahme läuft …'); }
      try {
        const res = await recordReel(prev, { title: title.value || v.id, sec: +secs.value, mime }, s => { stop = s; }, f => { if (btn) btn.textContent = t('Aufnahme {0} %', Math.round(f * 100)); });
        if (res) { const ext = mime.startsWith('video/mp4') ? 'mp4' : 'webm'; await saveBlob(`${sanitizeId(title.value || v.id)}_reel.${ext}`, res); }
      } catch (e) { toast(e.message || String(e), 'err'); }
      return true;
    } }] });
  reelScenes({ title: title.value || v.id, sec: +secs.value }).then(sc => { const c = prev.getContext('2d'); sc.draw(c, sc.total * 0.45); title.addEventListener('input', () => { sc.title = title.value; sc.draw(c, sc.total * 0.45); }); }).catch(() => { /* Vorschau optional */ });
}
async function reelScenes(o) {
  const a = App.assist, recs = a.rec.map((r, i) => ({ r, i })).filter(x => x.r && x.r.after);
  if (document.fonts && document.fonts.load) await Promise.all(['300 italic 100px "Sidera Serif"', '500 100px "Sidera Serif"', '500 40px "Sidera Mono"', '400 30px "Sidera Mono"', '500 30px "Sidera Sans"'].map(f => document.fonts.load(f).catch(() => null)));
  const bmp = async b => (b ? createImageBitmap(b.blob) : null);
  for (const x of recs) { x.b = await bmp(x.r.before); x.a = await bmp(x.r.after); }
  const last = recs.length ? recs[recs.length - 1].a : null, first = recs.length ? recs[0].b || recs[0].a : null;
  const S = o.sec, INTRO = 2.4, OUTRO = 2.8, total = INTRO + recs.length * S + OUTRO;
  const C = { bg: '#0d0c0a', deep: '#090807', ink: '#ece6d9', muted: '#9a917f', faint: '#6a6255', line: '#2e2a24', line2: '#474036', accent: '#e9573a', sel: '#d6c497' };
  const W = 1080, H = 1920, M = 72, N = ASSIST_STEPS.length, pad = n => String(n).padStart(2, '0');
  const ease = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x));
  const cover = (ctx, im, x, y, w, h, zoom = 1) => { if (!im) return; const k = Math.max(w / im.width, h / im.height) * zoom, sw = w / k, sh = h / k; ctx.drawImage(im, (im.width - sw) / 2, (im.height - sh) / 2, sw, sh, x, y, w, h); };
  const ruler = (ctx, y) => { ctx.strokeStyle = C.line2; ctx.lineWidth = 2; for (let i = 0; i <= 64; i++) { const x = M + (W - 2 * M) * i / 64, l = i % 8 === 0 ? 22 : i % 4 === 0 ? 14 : 7; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - l); ctx.stroke(); } };
  const brand = ctx => { ctx.fillStyle = C.ink; ctx.font = '500 44px "Sidera Serif", Georgia, serif'; ctx.textAlign = 'right'; ctx.fillText('Sidera', W - M, 118); ctx.fillStyle = C.faint; ctx.font = '400 20px "Sidera Mono", monospace'; ctx.fillText(i18nLookup('ASTRO-WERKBANK'), W - M, 148); ctx.textAlign = 'left'; };
  const sc = { total, title: o.title, draw(ctx, tt) {
    ctx.fillStyle = C.bg; ctx.fillRect(0, 0, W, H);
    const box = [M, 430, W - 2 * M, 880];
    if (tt < INTRO || !recs.length) { // Titelkarte
      const f = ease(tt / INTRO);
      ctx.save(); ctx.beginPath(); ctx.rect(...box); ctx.clip(); cover(ctx, first, ...box, 1.08 - 0.05 * f); ctx.restore();
      ctx.strokeStyle = C.line2; ctx.lineWidth = 2; ctx.strokeRect(box[0] + 1, box[1] + 1, box[2] - 2, box[3] - 2);
      brand(ctx);
      ctx.fillStyle = C.ink; ctx.font = '300 italic 104px "Sidera Serif", Georgia, serif'; ctx.fillText(i18nLookup('Vom Stapel'), M, 260); ctx.fillText(i18nLookup('zum Bild'), M, 370);
      ctx.fillStyle = C.muted; ctx.font = '400 30px "Sidera Mono", monospace'; ctx.fillText(this.title.toUpperCase().slice(0, 40), M, 1390);
      ctx.fillStyle = C.faint; ctx.fillText(t('{0} Schritte', recs.length), M, 1440);
      ruler(ctx, 1860); return;
    }
    let t0 = tt - INTRO;
    if (t0 >= recs.length * S) { // Schlusskarte
      const f = ease((t0 - recs.length * S) / OUTRO);
      ctx.save(); ctx.beginPath(); ctx.rect(M, 220, W - 2 * M, 1240); ctx.clip(); cover(ctx, last, M, 220, W - 2 * M, 1240, 1 + 0.04 * f); ctx.restore();
      ctx.strokeStyle = C.line2; ctx.lineWidth = 2; ctx.strokeRect(M + 1, 221, W - 2 * M - 2, 1238);
      brand(ctx);
      ctx.fillStyle = C.ink; ctx.font = '300 italic 112px "Sidera Serif", Georgia, serif'; ctx.fillText(this.title.slice(0, 22), M, 1600);
      ctx.fillStyle = C.muted; ctx.font = '400 28px "Sidera Mono", monospace'; ctx.fillText(i18nLookup('Bearbeitet mit Sidera'), M, 1670);
      ruler(ctx, 1860); return;
    }
    const k = Math.min(recs.length - 1, Math.floor(t0 / S)), x = recs[k], st = ASSIST_STEPS[x.i], u = (t0 - k * S) / S;
    const wipe = ease((u - 0.14) / 0.62), fadeIn = ease(u / 0.08);
    ctx.globalAlpha = fadeIn;
    // Zähler „06 / 08“ und Fortschritt
    ctx.font = '500 64px "Sidera Mono", monospace'; ctx.fillStyle = C.accent; ctx.fillText(pad(x.i + 1), M, 128);
    const wn = ctx.measureText(pad(x.i + 1)).width; ctx.fillStyle = C.faint; ctx.fillText(' / ' + pad(N), M + wn, 128);
    brand(ctx);
    for (let i = 0; i < N; i++) { const sw = (W - 2 * M - (N - 1) * 10) / N, xx = M + i * (sw + 10); ctx.fillStyle = i < x.i ? C.line2 : i === x.i ? C.accent : C.line; ctx.fillRect(xx, 176, sw, i === x.i ? 8 : 4); }
    ctx.fillStyle = C.ink; ctx.font = '500 108px "Sidera Serif", Georgia, serif'; ctx.fillText(i18nLookup(st.t), M, 318);
    ctx.fillStyle = C.muted; ctx.font = '400 29px "Sidera Mono", monospace'; ctx.fillText(x.r.sub ? i18nLookup(x.r.sub) : stepSub(st, x.r.params), M, 374);
    // Bild: vorher → nachher als Wischblende
    const [bx, by, bw, bh] = box;
    ctx.save(); ctx.beginPath(); ctx.rect(bx, by, bw, bh); ctx.clip();
    cover(ctx, x.a, bx, by, bw, bh);
    if (x.b && wipe < 1) { const wx = bx + bw * wipe; ctx.save(); ctx.beginPath(); ctx.rect(wx, by, bx + bw - wx, bh); ctx.clip(); cover(ctx, x.b, bx, by, bw, bh); ctx.restore();
      if (wipe > 0) { ctx.fillStyle = C.accent; ctx.fillRect(wx - 2, by, 4, bh); } }
    ctx.restore();
    ctx.strokeStyle = C.line2; ctx.lineWidth = 2; ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);
    const tag = (s, right) => { ctx.font = '500 22px "Sidera Mono", monospace'; const tw = ctx.measureText(s).width + 24, tx = right ? bx + bw - tw - 16 : bx + 16; ctx.fillStyle = 'rgba(9,8,7,0.78)'; ctx.fillRect(tx, by + 16, tw, 40); ctx.fillStyle = C.ink; ctx.fillText(s, tx + 12, by + 44); };
    if (x.b) { if (wipe < 0.98) tag(i18nLookup('VORHER'), true); if (wipe > 0.02) tag(i18nLookup('NACHHER'), false); }
    // Histogramm + Kurve
    drawScope(ctx, M, 1350, W - 2 * M, 400, { before: x.r.before && x.r.before.hist, after: x.r.after.hist, mix: wipe, curve: x.r.curve || null, reveal: x.r.curve ? wipe : 1, pivot: x.r.pivot, scale: 2,
      deep: C.deep });
    ctx.fillStyle = C.faint; ctx.font = '400 22px "Sidera Mono", monospace'; ctx.fillText((x.r.procs || []).join(' · ').slice(0, 64), M, 1800);
    ruler(ctx, 1860);
    ctx.globalAlpha = 1;
  } };
  return sc;
}
async function recordReel(cv, o, onStop, onProgress) {
  const sc = await reelScenes(o), ctx = cv.getContext('2d'); sc.title = o.title;
  const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: o.mime, videoBitsPerSecond: 10e6 }), chunks = [];
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  let cancelled = false, raf = 0;
  const done = new Promise(res => { rec.onstop = () => res(); });
  onStop(c => { cancelled = !!c; cancelAnimationFrame(raf); if (rec.state !== 'inactive') rec.stop(); });
  sc.draw(ctx, 0); rec.start(250);
  const t0 = performance.now();
  await new Promise(res => {
    const tick = () => {
      const tt = (performance.now() - t0) / 1000; sc.draw(ctx, Math.min(tt, sc.total)); onProgress(Math.min(1, tt / sc.total));
      if (tt >= sc.total + 0.3 || cancelled) { res(); return; }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
  if (rec.state !== 'inactive') rec.stop();
  await done; stream.getTracks().forEach(tr => tr.stop());
  if (cancelled) return null;
  return new Blob(chunks, { type: o.mime.split(';')[0] });
}
