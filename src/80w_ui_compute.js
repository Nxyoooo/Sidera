// =====================================================================
//  Rechen-Thread – Seite der Oberfläche. Startet den Kern (<script id="sidera-core">) als Web Worker,
//  schickt Prozessaufträge samt der nötigen Bilder hin und übernimmt Fortschritt, Meldungen und
//  Ergebnis. Große Bilder gehen in kurzen Teilstücken, damit auch das Kopieren nicht ruckelt.
//  Ohne Worker (alter Browser, gesperrte blob:-Adressen), bei Prozessen, die die Oberfläche brauchen
//  (def.main), oder wenn im Worker etwas fehlt, läuft der Prozess wie bisher im Hauptthread.
//  Gegenstück im Kern: 79w_worker.js.
// =====================================================================
const Compute = { w: null, ready: null, gen: 0, broken: false, seq: 0, runs: new Map(), rtKeys: new WeakMap(), url: null, stats: { worker: 0, main: 0, fallback: [] } };
// Statistik (für Tests): wo die Prozesse liefen, warum einer zurück in den Hauptthread musste
function computeNote(where, procId, why) { if (where === 'fallback') { Compute.stats.fallback.push(procId + ': ' + why); if (Compute.stats.fallback.length > 50) Compute.stats.fallback.shift(); } else Compute.stats[where]++; }
const COMPUTE_MAX_BYTES = 1.5e9;   // mehr Bilddaten bleiben im Hauptthread (der Speicher würde doppelt belegt)
const COMPUTE_INLINE = 4e6;        // kleinere Bilder (Bytes) gehen direkt mit dem Auftrag
const COMPUTE_CHUNK = 2 << 20;     // Werte je Teilstück (8 MB) beim Senden großer Bilder

function computeEnabled() { return App.settings.worker !== false; }
function computeSupported() {
  return !Compute.broken && computeEnabled() && typeof Worker !== 'undefined' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && !!URL.createObjectURL && !!document.getElementById('sidera-core');
}
// Prozess im Worker ausführbar? (Video-, Trainings- und Stapelprozesse brauchen die Oberfläche)
function computeEligible(def, opts = {}) { return !def.main && !opts.batch && computeSupported(); }
function computeFallback(msg, extra) { const e = new Error(msg || 'Rechen-Thread nicht verfügbar'); e.fallback = true; return Object.assign(e, extra || {}); }

function computeStart() {
  if (Compute.w) return Compute.ready;
  if (!computeSupported()) return Promise.resolve(false);
  try {
    // 'use strict' muss vorne stehen, sonst liefe der Kern im Worker im nachlässigen Modus
    if (!Compute.url) Compute.url = URL.createObjectURL(new Blob(["'use strict';\nself.__SIDERA_WORKER__ = true;\n", document.getElementById('sidera-core').textContent], { type: 'text/javascript' }));
    Compute.w = new Worker(Compute.url);
  } catch (e) { Compute.broken = true; Compute.w = null; return Promise.resolve(false); }
  const w = Compute.w, gen = ++Compute.gen;
  Compute.rtKeys = new WeakMap();
  Compute.ready = new Promise(res => {
    let ok = false;
    const to = setTimeout(() => { if (!ok) { Compute.broken = true; computeKill('Start'); res(false); } }, 30000);
    w.onmessage = ev => {
      const m = ev.data;
      if (m && m.type === 'ready') { ok = true; clearTimeout(to); res(true); return; }
      if (Compute.w === w) computeMsg(w, m);
    };
    w.onerror = ev => {
      if (ev && ev.preventDefault) ev.preventDefault();
      if (!ok) { clearTimeout(to); Compute.broken = true; if (Compute.gen === gen) computeKill('Start'); res(false); return; }
      if (typeof console !== 'undefined') console.warn('Rechen-Thread:', ev && ev.message);
      if (Compute.w === w) computeKill('Fehler');
    };
  });
  w.postMessage({ type: 'lang', lang: I18N.lang });
  return Compute.ready;
}
// Worker beenden (Abbruch ohne Antwort, Absturz); laufende Aufträge enden, der nächste startet ihn neu
function computeKill(why, cancelId = 0) {
  const w = Compute.w; Compute.w = null; Compute.ready = null; Compute.rtKeys = new WeakMap();
  if (w) try { w.terminate(); } catch (e) { /* */ }
  for (const [id, R] of [...Compute.runs]) {
    Compute.runs.delete(id);
    R.fail(id === cancelId ? { cancelled: true } : { fallback: true, killed: true, message: 'Rechen-Thread beendet (' + why + ')' });
  }
}
function computeMsg(w, m) {
  if (!m) return;
  if (m.type === 'rpc') { computeRpc(w, m); return; }
  const R = Compute.runs.get(m.id);
  if (m.type === 'log') { if (!R || !R.rt) log(m.msg, m.level); return; }
  if (!R) return;
  if (m.type === 'progress') {
    const j = R.job, r = j.root; if (m.msg) r.msg = m.msg;
    if (r.onProgress) r.onProgress(j.a + (j.b - j.a) * clamp01(m.f), r.msg);
  } else if (m.type === 'meta') { const v = App.views.get(m.view); if (v) Object.assign(v.meta, m.meta); }
  else if (m.type === 'done') { Compute.runs.delete(m.id); R.done(wkUnpack(m.res)); }
  else if (m.type === 'error') { Compute.runs.delete(m.id); R.fail(m); }
}
// Anfragen des Workers: KI-Modelle liegen im Hauptfenster (gewählte Version, IndexedDB, Downloads)
async function computeRpc(w, m) {
  const reply = msg => { if (Compute.w === w) w.postMessage(Object.assign({ type: 'rpc', rid: m.rid }, msg)); };
  try {
    if (m.op !== 'aiModel') throw new Error('Unbekannte Anfrage: ' + m.op);
    const rec = await aiGetModel(m.args.net, m.args.which);
    if ((m.args.have || []).includes(rec.key)) return reply({ ok: true, value: { key: rec.key } });
    reply({ ok: true, value: { net: rec.net, id: rec.id, kind: rec.kind, n: rec.n, spec: rec.spec, meta: rec.meta, src: rec.src, source: rec.source, key: rec.key, flat: aiFlat(rec), d: null } });
  } catch (e) { reply({ ok: false, error: e.message }); }
}
function computeError(m) {
  if (m.cancelled) return new Cancelled();
  const e = new Error(m.message || 'Fehler im Rechen-Thread');
  if (m.fallback) e.fallback = true;
  if (m.killed) e.killed = true;
  if (m.missing) e.missing = true;
  if (m.stack) e.workerStack = m.stack;
  return e;
}
// Bilder, die ein Prozess über ctx.getImg/getView erreicht: Bild-Parameter, bei PixelMath alle im Ausdruck genannten
function computeViewIds(def, p) {
  const ids = new Set();
  for (const q of def.params) {
    if (q.t === 'view' && typeof p[q.k] === 'string' && p[q.k]) ids.add(p[q.k]);
    else if (q.t === 'views' && Array.isArray(p[q.k])) for (const id of p[q.k]) if (typeof id === 'string') ids.add(id);
  }
  if (def.allImages || /\ballImages\s*\(/.test(String(def.run))) { const s = JSON.stringify(p); for (const id of App.views.keys()) if (s.includes(id)) ids.add(id); }
  return ids;
}
const computeTick = () => new Promise(r => setTimeout(r, 0));
// Kanäle, die nur ein Ausschnitt eines größeren Puffers sind (z. B. aus einer Datei), würden beim Kopieren den ganzen
// Puffer mitnehmen – dann nur den eigenen Teil schicken
const computeOwn = chs => chs.map(c => (c.byteOffset || c.buffer.byteLength !== c.byteLength ? c.slice() : c));
// Führt def.run(input, p, ctx) im Worker aus und liefert das Ergebnis (mit Maske gemischt).
// Wirft Cancelled bei Abbruch, sonst Fehler; e.fallback = im Hauptthread wiederholen.
async function computeRun(def, input, p, v, o, job) {
  const items = [], shapes = {}, region = o.region || null;
  if (input) items.push({ key: 'input', role: 'input', img: input });
  for (const id of computeViewIds(def, p)) {
    const w = App.views.get(id); if (!w) continue;
    const d = { key: 'v:' + id, role: 'view', viewId: id, fits: w.fits, meta: w.meta };
    if (w === v && input === v.img) d.same = 'input'; else d.img = w.img;
    items.push(d);
  }
  if (v && !items.some(d => d.viewId === v.id)) shapes[v.id] = { w: v.img.w, h: v.img.h, nc: v.img.nc };
  if (o.mask) items.push({ key: 'mask', role: 'mask', img: o.mask });
  const bytes = items.reduce((s, d) => s + (d.img ? d.img.bytes : 0), 0);
  if (bytes > COMPUTE_MAX_BYTES) throw computeFallback('zu viele Daten für den Rechen-Thread');
  if (!(await computeStart())) throw computeFallback();
  const w = Compute.w, id = ++Compute.seq, big = [];
  const imgs = items.map(d => {
    const r = { key: d.key, role: d.role, viewId: d.viewId, fits: d.fits, meta: d.meta, same: d.same };
    if (d.img) { r.w = d.img.w; r.h = d.img.h; r.nc = d.img.nc; if (d.img.bytes <= COMPUTE_INLINE) r.ch = computeOwn(d.img.ch); else big.push(d); }
    return r;
  });
  const R = { id, job, rt: false, cancelAt: 0 };
  const result = new Promise((res, rej) => { R.done = res; R.fail = m => rej(computeError(m)); });
  Compute.runs.set(id, R);
  const view = v ? makeCtx(v, job, { region }).view : null;
  let watch = 0;
  try {
    w.postMessage({ type: 'begin', id, procId: def.id, params: p, lang: I18N.lang, view, viewId: v ? v.id : 'Bild', region, proxyK: o.proxyK, shapes, maskInv: !!o.maskInv, imgs });
    // große Bilder in Teilstücken: höchstens ~8 ms Kopieren am Stück, dazwischen darf die Oberfläche zeichnen
    let t0 = now();
    for (const d of big) for (let c = 0; c < d.img.nc; c++) {
      const ch = d.img.ch[c];
      for (let off = 0; off < ch.length; off += COMPUTE_CHUNK) {
        if (job.isCancelled || Compute.w !== w) { if (Compute.w === w) w.postMessage({ type: 'cancel', id }); Compute.runs.delete(id); throw new Cancelled(); }
        const part = ch.slice(off, off + COMPUTE_CHUNK);
        w.postMessage({ type: 'chunk', id, key: d.key, c, off, data: part }, [part.buffer]);
        if (now() - t0 > 8) { await computeTick(); t0 = now(); }
      }
    }
    w.postMessage({ type: 'go', id });
    // Abbruch: der Worker prüft ihn bei job.step; antwortet er nicht rechtzeitig, wird er beendet
    watch = setInterval(() => {
      if (!job.isCancelled || !Compute.runs.has(id)) return;
      if (!R.cancelAt) { R.cancelAt = now(); if (Compute.w === w) w.postMessage({ type: 'cancel', id }); }
      else if (now() - R.cancelAt > 1500 && Compute.w === w) computeKill('Abbruch', id);
    }, 100);
    return await result;
  } finally { if (watch) clearInterval(watch); Compute.runs.delete(id); }
}
// Echtzeitvorschau im Worker: die verkleinerte Darstellung wird nur einmal je Bild geschickt
async function computeRTRun(def, px, params, v, retry = true) {
  if (!(await computeStart())) throw computeFallback();
  const w = Compute.w, id = ++Compute.seq;
  let key = Compute.rtKeys.get(px); const send = !key;
  if (send) { key = id; Compute.rtKeys.set(px, key); }
  const R = { id, job: NOJOB, rt: true };
  const result = new Promise((res, rej) => { R.done = res; R.fail = m => rej(computeError(m)); });
  Compute.runs.set(id, R);
  w.postMessage({ type: 'rt', id, key, procId: def.id, params, lang: I18N.lang, view: { id: v.id, meta: v.meta, fits: v.fits, preview: null }, viewId: v.id,
    proxyK: v.disp.proxyK || 1, shapes: { [v.id]: { w: v.img.w, h: v.img.h, nc: v.img.nc } }, proxy: send ? { w: px.w, h: px.h, nc: px.nc, ch: computeOwn(px.ch) } : null });
  try { return await result; }
  catch (e) {
    if (e.missing && retry) { Compute.rtKeys.delete(px); return computeRTRun(def, px, params, v, false); }
    throw e;
  } finally { Compute.runs.delete(id); }
}
// Datei im Worker einlesen; undefined = nicht möglich (dann liest der Aufrufer selbst). buf wird übergeben (danach leer).
async function computeParse(kind, buf) {
  if (!computeSupported() || !(await computeStart()) || !Compute.w) return undefined;
  const w = Compute.w, id = ++Compute.seq, R = { id, job: NOJOB, rt: false };
  const result = new Promise((res, rej) => { R.done = res; R.fail = m => rej(computeError(m)); });
  Compute.runs.set(id, R);
  try { w.postMessage({ type: 'parse', id, kind, buf }, [buf]); return await result; }
  catch (e) { if (e.fallback) { computeNote('fallback', 'Datei', e.message); return undefined; } throw e; }
  finally { Compute.runs.delete(id); }
}
// Worker vorab starten, sobald die Oberfläche steht (der erste Prozess wartet dann nicht auf das Laden)
if (typeof window !== 'undefined') window.addEventListener('load', () => setTimeout(() => { if (computeSupported()) computeStart(); }, 2500));
