// =====================================================================
//  Planeten-Widget: Video wählen/öffnen, Frame-Vorschau mit erkanntem
//  Planeten, Ausschnitt und Ausrichtungspunkten, Qualitätskurve
// =====================================================================
const VIDEO_ACCEPT = '.ser,.avi,.mp4,.m4v,.mov,.webm,.mkv,.ogv,.fit,.fits,.fts,.xisf,.tif,.tiff,.png,.jpg,.jpeg';
function refreshVideoWidgets() { if (typeof App === 'undefined' || !App.dialogs) return; for (const d of App.dialogs.values()) if (d.widget === WIDGETS.video) WIDGETS.video.sync(d); }
function pickVideoFiles(cb) {
  const inp = el('input', { type: 'file', multiple: true, accept: VIDEO_ACCEPT, hidden: true });
  inp.addEventListener('change', () => { const fs = [...inp.files]; inp.remove(); if (fs.length) cb(fs); });
  document.body.append(inp); inp.click();
}
async function openVideoFiles(files) {
  const vids = files.filter(f => VIDEO_EXT.test(f.name)), imgs = files.filter(f => !VIDEO_EXT.test(f.name));
  if (App.busy) { toast('Bitte warten – ein Prozess läuft noch'); return null; }
  const job = new Job((f, m) => setBusy(f, m)); showBusy('Video öffnen', job);
  let last = null;
  try {
    for (const f of vids) {
      try {
        await job.step(0, f.name); last = registerVideo(await openVideoFile(f));
        log(`Video geöffnet: ${videoLabel(last)}`);
        if (last.lossy) log('Hinweis: verlustbehaftet komprimiertes Video – für beste Ergebnisse SER oder unkomprimiertes AVI verwenden.', 'warn');
      } catch (e) { log(`${f.name}: ${e.message}`, 'err'); toast(`${f.name}: ${e.message}`, 'err'); }
    }
    if (imgs.length >= 2) { last = registerVideo(await openImageSequence(imgs)); log(`Bildfolge geöffnet: ${videoLabel(last)}`); }
    else if (imgs.length === 1 && !vids.length) toast('Für eine Bildfolge mindestens zwei Bilder wählen');
  } catch (e) { if (!e.cancelled) toast(e.message, 'err'); }
  finally { hideBusy(); }
  return last;
}
async function openPlanetVideo(files) {
  const src = await openVideoFiles(files); if (!src) return;
  const d = openProcess('PlanetaryStacking'); if (d) { d.change('video', src.id); WIDGETS.video.sync(d); }
}
WIDGETS.video = {
  src(d) { return VIDEO_SOURCES.get(d.params.video) || null; },
  mount(d, box) {
    const st = d.state; st.tok = 0;
    st.sel = el('select', { class: 'inp', 'aria-label': 'Video', onchange: () => { d.change('video', st.sel.value); this.sync(d); } });
    st.info = el('div', { class: 'prm-info vid-info' });
    st.cv = el('canvas', { class: 'vid-canvas', width: 320, height: 200, 'aria-label': 'Frame-Vorschau' });
    st.slider = el('input', { type: 'range', min: 0, max: 0, value: 0, step: 1, class: 'vid-slider', 'aria-label': 'Frame' });
    st.slider.addEventListener('input', () => { clearTimeout(st.st); st.st = setTimeout(() => this.showFrame(d, +st.slider.value), 40); });
    st.fno = el('span', { class: 'vid-fno' });
    st.graph = el('canvas', { class: 'vid-graph', width: 640, height: 150, 'aria-label': 'Qualitätskurve' });
    st.gInfo = el('div', { class: 'prm-info' });
    st.stage = el('div', { class: 'vid-stage' }, st.cv, st.empty = el('div', { class: 'vid-empty', text: 'Noch kein Video – SER, AVI, MP4/WebM/MOV oder mehrere Einzelbilder öffnen.' }));
    box.append(
      el('div', { class: 'vid-top' }, el('button', { class: 'btn sm primary', text: 'Video öffnen …', onclick: () => pickVideoFiles(async fs => { const s = await openVideoFiles(fs); if (s) { d.change('video', s.id); this.sync(d); } }) }), st.sel),
      st.info, st.stage,
      st.scrub = el('div', { class: 'vid-scrub' }, st.slider, st.fno, el('button', { class: 'btn ghost xs', text: 'Bestes', title: 'Schärfstes Frame zeigen (nach der Analyse)', onclick: () => { const s = this.src(d); if (s && s.analysis && s.analysis.order.length) { st.slider.value = s.analysis.order[0]; this.showFrame(d, s.analysis.order[0]); } else toast('Erst die Frames analysieren'); } })),
      el('div', { class: 'vid-actions' }, el('button', { class: 'btn ghost sm', text: 'Frames analysieren', onclick: () => this.analyze(d) })),
      st.graph, st.gInfo);
    this.sync(d);
  },
  fillSelect(d) {
    const st = d.state, cur = d.params.video; st.sel.innerHTML = '';
    st.sel.append(el('option', { value: '', text: VIDEO_SOURCES.size ? '— Video wählen —' : '— kein Video geöffnet —' }));
    for (const s of VIDEO_SOURCES.values()) st.sel.append(el('option', { value: s.id, text: `${s.name} (${s.frames})` }));
    st.sel.value = VIDEO_SOURCES.has(cur) ? cur : '';
    if (!VIDEO_SOURCES.has(cur) && cur) d.params.video = '';
  },
  sync(d) {
    const st = d.state, src = this.src(d); this.fillSelect(d);
    st.info.textContent = src ? videoLabel(src) + (src.lossy ? ' · ' + t('verlustbehaftet komprimiert') : '') : '';
    st.info.hidden = !src; st.scrub.hidden = !src; st.cv.hidden = !src; st.empty.hidden = !!src;
    if (src) { st.slider.max = String(src.frames - 1); if (+st.slider.value > src.frames - 1) st.slider.value = '0'; this.showFrame(d, +st.slider.value); }
    this.drawGraph(d);
  },
  update(d, k) {
    if (['debayer', 'mode'].includes(k)) { const s = this.src(d); if (s) this.showFrame(d, +d.state.slider.value); }
    else if (['crop', 'apSize', 'apMinBright', 'useAP', 'keep', 'keepN', 'noiseRob'].includes(k)) { this.draw(d); this.drawGraph(d); }
    else if (k === 'video') this.sync(d);
  },
  async showFrame(d, i) {
    const st = d.state, src = this.src(d); if (!src) return;
    const tok = ++st.tok;
    try {
      const img = await readFrame(src, i, stackPattern(src, d.params)); if (tok !== st.tok) return;
      st.frame = { i, img }; st.fno.textContent = `${i + 1} / ${src.frames}`; this.draw(d);
    } catch (e) { st.info.textContent = e.message; }
  },
  draw(d) {
    const st = d.state, fr = st.frame, src = this.src(d); if (!fr || !src) return;
    const img = fr.img, cv = st.cv, sc = Math.min(1, 640 / img.w), cw = Math.max(1, Math.round(img.w * sc)), ch = Math.max(1, Math.round(img.h * sc));
    cv.width = cw; cv.height = ch;
    const L = img.nc === 1 ? img.ch[0] : luminanceOf(img), smp = []; const step = Math.max(1, (img.n / 20000) | 0); for (let k = 0; k < img.n; k += step) smp.push(L[k]); smp.sort((a, b) => a - b);
    const hi = Math.max(1e-4, smp[Math.floor(smp.length * 0.999)]), lo = smp[Math.floor(smp.length * 0.02)] * 0.8;
    const off = document.createElement('canvas'); off.width = img.w; off.height = img.h;
    const oc = off.getContext('2d'), id = oc.createImageData(img.w, img.h), dd = id.data, k = 255 / (hi - lo);
    for (let p = 0; p < img.n; p++) { const r = img.ch[0][p], g = img.ch[Math.min(1, img.nc - 1)][p], b = img.ch[Math.min(2, img.nc - 1)][p]; dd[4 * p] = (r - lo) * k; dd[4 * p + 1] = (g - lo) * k; dd[4 * p + 2] = (b - lo) * k; dd[4 * p + 3] = 255; }
    oc.putImageData(id, 0, 0);
    const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(off, 0, 0, cw, ch);
    // Planet, Ausschnitt und Ausrichtungspunkte
    const p = d.params; c.lineWidth = 1.5;
    if (p.mode !== 'surface') {
      const det = detectPlanet(L, img.w, img.h); if (!det.ok) { st.gInfo.textContent = t('Kein Planet erkannt'); return; }
      const an = src.analysis, W = p.crop > 0 ? p.crop : Math.ceil(((an && an.diam || det.diam) * 1.45 + 24) / 16) * 16;
      c.strokeStyle = det.partial ? '#ff6b6b' : '#9cc27f'; c.beginPath(); c.arc(det.cx * sc, det.cy * sc, det.diam / 2 * sc, 0, 2 * Math.PI); c.stroke();
      const x0 = Math.round(det.cx - W / 2), y0 = Math.round(det.cy - W / 2);
      c.strokeStyle = '#d97757'; c.setLineDash([5, 4]); c.strokeRect(x0 * sc, y0 * sc, W * sc, W * sc); c.setLineDash([]);
      if (p.useAP) this.drawAPs(c, img, L, x0, y0, Math.min(W, img.w), Math.min(W, img.h), sc, p);
    } else if (p.useAP) this.drawAPs(c, img, L, 0, 0, img.w, img.h, sc, p);
  },
  drawAPs(c, img, L, x0, y0, W, H, sc, p) {
    const crop = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sx = x + x0, sy = y + y0; crop[y * W + x] = sx >= 0 && sy >= 0 && sx < img.w && sy < img.h ? L[sy * img.w + sx] : 0; }
    const R = Math.max(2, Math.round(p.apSize / 10)), aps = placeAPs(gaussBlur(crop, W, H, 1), W, H, p.apSize, p.apMinBright, R), hs = p.apSize / 2;
    c.strokeStyle = 'rgba(120, 190, 255, 0.85)'; c.lineWidth = 1;
    for (const a of aps) c.strokeRect((a.x + x0 - hs) * sc, (a.y + y0 - hs) * sc, p.apSize * sc, p.apSize * sc);
    c.fillStyle = 'rgba(13,12,10,0.7)'; c.fillRect(4, 4, 92, 20); c.fillStyle = '#cfe3ff'; c.font = '12px system-ui, sans-serif'; c.fillText(`${aps.length} APs`, 10, 18);
  },
  drawGraph(d) {
    const st = d.state, src = this.src(d), cv = st.graph, c = cv.getContext('2d'), W = cv.width, H = cv.height;
    c.clearRect(0, 0, W, H);
    const an = src && src.analysis;
    st.graph.hidden = !an;
    if (!an) { st.gInfo.textContent = src ? t('Noch nicht analysiert – „Frames analysieren“ zeigt die Qualitätskurve.') : ''; return; }
    const recQ = new Map(an.recs.map(r => [r.i, r.q])), q = an.order.map(i => recQ.get(i)), qm = q[0] || 1, n = q.length;
    const keep = Math.max(1, Math.min(n, d.params.keepN > 0 ? d.params.keepN : Math.round(n * d.params.keep / 100)));
    const L = 34, B = 22, T = 10, Rr = 8, gw = W - L - Rr, gh = H - T - B;
    const P = chartPal();
    c.fillStyle = P.accent; c.globalAlpha = 0.14; c.fillRect(L, T, gw * keep / Math.max(1, n), gh); c.globalAlpha = 1;
    c.strokeStyle = P.grid; c.lineWidth = 1; for (let k = 0; k <= 4; k++) { const y = T + gh * k / 4; c.beginPath(); c.moveTo(L, y); c.lineTo(L + gw, y); c.stroke(); }
    c.strokeStyle = P.accent; c.lineWidth = 2; c.beginPath();
    for (let k = 0; k < n; k++) { const x = L + gw * (n > 1 ? k / (n - 1) : 0), y = T + gh * (1 - q[k] / qm); k ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
    c.fillStyle = P.muted; c.font = '20px "Sidera Sans", system-ui, sans-serif'; c.fillText('100 %', 0, T + 14); c.fillText('0', 14, T + gh);
    c.fillText(t('Frames nach Qualität sortiert'), L, H - 2);
    const rej = an.recs.length - n;
    st.gInfo.textContent = t('{0} von {1} Frames brauchbar · {2} werden gestapelt (markiert){3}', n, an.recs.length, keep, rej ? ' · ' + t('{0} verworfen (Wolken/angeschnitten)', rej) : '');
  },
  async analyze(d) {
    const src = this.src(d); if (!src) return toast('Bitte zuerst ein Video öffnen');
    if (App.busy) return toast('Bitte warten – ein Prozess läuft noch');
    const job = new Job((f, m) => setBusy(f, m)); showBusy('Frames analysieren', job);
    try { await analyzeFrames(src, d.params, job, m => log(m)); }
    catch (e) { if (!e.cancelled) toast(e.message, 'err'); }
    finally { hideBusy(); }
    this.drawGraph(d); this.draw(d);
  },
  afterApply(d) { this.drawGraph(d); this.draw(d); },
  unmount() {}
};
