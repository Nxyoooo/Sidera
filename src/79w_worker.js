// =====================================================================
//  Rechen-Thread (Web Worker): Prozesse laufen außerhalb der Oberfläche, damit sie
//  bei langen Berechnungen flüssig bleibt. Dieser Teil gehört zum Kern (ohne DOM):
//  Verpacken von Bildern für postMessage, Maskenmischung und – nur wenn der Kern
//  in einem Worker läuft (self.__SIDERA_WORKER__) – die Ausführung der Aufträge.
//  Die Gegenstelle im Hauptfenster steht in 80w_ui_compute.js.
// =====================================================================

// Ergebnis mit Maske mischen (Maske 1 = Ergebnis, 0 = Original; inv kehrt um)
function blendMask(o, r, m, inv) {
  if (!o.sameSize(r) || o.nc !== r.nc) return r;
  const out = r.blank();
  for (let c = 0; c < r.nc; c++) {
    const mc = m.ch[Math.min(c, m.nc - 1)], a0 = o.ch[c], a1 = r.ch[c], d = out.ch[c];
    for (let i = 0; i < d.length; i++) { const a = inv ? 1 - mc[i] : mc[i]; d[i] = a0[i] + (a1[i] - a0[i]) * a; }
  }
  return out;
}

// Img verliert beim Kopieren zwischen Threads seine Klasse: als markiertes Objekt verpacken.
// transfer (Set) sammelt die Puffer, die ohne Kopie übergeben werden; keep (Set) schließt Puffer aus,
// die der Absender behalten muss. Funktionen lassen sich nicht übertragen → Fehler mit wkClone.
function wkCloneError(what) { const e = new Error('nicht übertragbar: ' + what); e.wkClone = true; return e; }
function wkPack(o, transfer = null, keep = null, depth = 0) {
  if (o === null || o === undefined) return o;
  const ty = typeof o;
  if (ty === 'function' || ty === 'symbol') throw wkCloneError(ty);
  if (ty !== 'object') return o;
  if (depth > 40) throw wkCloneError('zu tief verschachtelt');
  const tr = b => { if (transfer && b instanceof ArrayBuffer && b.byteLength && !(keep && keep.has(b))) transfer.add(b); };
  if (o instanceof Img) {
    const r = { __img: 1, w: o.w, h: o.h, nc: o.nc, ch: o.ch };
    for (const c of o.ch) tr(c.buffer);
    for (const k of Object.keys(o)) if (!(k in r)) r[k] = wkPack(o[k], transfer, keep, depth + 1);
    return r;
  }
  if (ArrayBuffer.isView(o)) { tr(o.buffer); return o; }
  if (o instanceof ArrayBuffer) { tr(o); return o; }
  if (Array.isArray(o)) return o.map(x => wkPack(x, transfer, keep, depth + 1));
  if (o instanceof Map) return new Map([...o].map(([k, x]) => [k, wkPack(x, transfer, keep, depth + 1)]));
  if (o instanceof Set) return new Set([...o].map(x => wkPack(x, transfer, keep, depth + 1)));
  if (o instanceof Date || o instanceof RegExp) return o;
  if (o instanceof Error) return { message: o.message };
  const r = {};
  for (const k of Object.keys(o)) r[k] = wkPack(o[k], transfer, keep, depth + 1);
  return r;
}
// Gegenstück: markierte Objekte wieder zu Img machen (die Kopie wird dabei verändert)
function wkUnpack(o, depth = 0) {
  if (o === null || typeof o !== 'object' || depth > 40 || ArrayBuffer.isView(o)) return o;
  if (o.__img === 1) {
    const im = new Img(o.w, o.h, o.nc, o.ch);
    for (const k of Object.keys(o)) if (!['__img', 'w', 'h', 'nc', 'ch'].includes(k)) im[k] = wkUnpack(o[k], depth + 1);
    return im;
  }
  if (Array.isArray(o)) { for (let i = 0; i < o.length; i++) o[i] = wkUnpack(o[i], depth + 1); return o; }
  if (o instanceof Map) { for (const [k, x] of o) o.set(k, wkUnpack(x, depth + 1)); return o; }
  if (o instanceof Set || o instanceof Date || o instanceof RegExp || o instanceof ArrayBuffer) return o;
  for (const k of Object.keys(o)) o[k] = wkUnpack(o[k], depth + 1);
  return o;
}
// Fehler, die auf eine fehlende Umgebung im Worker hindeuten → im Hauptfenster wiederholen
function wkEnvError(e) {
  if (!e || e.cancelled) return false;
  return !!(e.wkClone || e.name === 'DataCloneError' || e instanceof ReferenceError || e instanceof TypeError);
}
// Bildgröße ohne Daten (wenn ein Prozess nur die Abmessungen des ganzen Bildes braucht)
function wkShapeOnly(s) { const im = Object.create(Img.prototype); im.w = s.w; im.h = s.h; im.nc = s.nc; im.ch = null; return im; }
// Abbild von makeCtx (80_ui_core.js) für den Worker: nur die mitgeschickten Bilder sind erreichbar
function wkCtx(m, job, views, post) {
  const view = id => {
    const w = views.get(id); if (w) return w;
    if (id && m.shapes && m.shapes[id]) return { img: wkShapeOnly(m.shapes[id]), fits: [], meta: {} };
    throw new Error('Bild nicht gefunden: ' + (id || '(keins gewählt)'));
  };
  return {
    job, log: (msg, l) => post({ type: 'log', id: m.id, msg: String(msg), level: l || 'info' }),
    view: m.view || null, viewId: m.viewId || 'Bild',
    getView: id => { const w = view(id); return { id, img: w.img, fits: w.fits, meta: w.meta }; },
    getImg: id => view(id).img,
    allImages: () => new Map([...views].map(([k, w]) => [k, w.img])),
    setMeta: (id, x) => { const w = views.get(id); if (w) Object.assign(w.meta, x); post({ type: 'meta', id: m.id, view: id, meta: deepClone(x) }); },
    batch: null, region: m.region || null, proxyK: m.proxyK || undefined
  };
}

if (typeof self !== 'undefined' && typeof document === 'undefined' && typeof postMessage === 'function' && self.__SIDERA_WORKER__) {
  (() => {
    const S = { runs: new Map(), rpc: new Map(), rid: 0, models: new Map(), rt: new Map(), cur: 0 };
    const post = (m, tr) => self.postMessage(m, tr ? [...tr] : []);
    // Meldungen aus dem Kern (z. B. Stacking) gehen an den laufenden Auftrag
    self.log = (msg, level) => post({ type: 'log', id: S.cur, msg: String(msg), level: level || 'info' });
    self.toast = (msg, level) => post({ type: 'log', id: S.cur, msg: String(msg), level: level === 'err' ? 'err' : 'info' });
    const rpc = (op, args) => new Promise((res, rej) => { const r = ++S.rid; S.rpc.set(r, { res, rej }); post({ type: 'rpc', rid: r, op, args }); });
    // KI-Modelle: das Hauptfenster kennt die gewählte Version (Einstellungen, IndexedDB, Downloads)
    if (typeof aiGetModel === 'function') {
      aiGetModel = async (net, which = 'auto') => { // eslint-disable-line no-global-assign
        const r = await rpc('aiModel', { net, which, have: [...S.models.keys()] });
        if (r.flat) {
          const rec = Object.assign({}, r); S.models.set(rec.key, rec);
          while (S.models.size > 3) S.models.delete(S.models.keys().next().value);
          return rec;
        }
        const rec = S.models.get(r.key); if (!rec) throw new Error('KI-Modell fehlt im Rechen-Thread');
        return rec;
      };
    }
    const unpackImg = d => (d.ch ? new Img(d.w, d.h, d.nc, d.ch) : new Img(d.w, d.h, d.nc));
    async function run(R) {
      const m = R.m, def = PROCS[m.procId];
      if (m.lang) I18N.lang = m.lang;
      if (!def) { S.runs.delete(m.id); return post({ type: 'error', id: m.id, fallback: true, message: 'Prozess fehlt im Rechen-Thread' }); }
      const job = R.job = new Job((f, msg) => post({ type: 'progress', id: m.id, f, msg }));
      if (R.cancelled) job.cancel();
      const views = new Map();
      for (const d of m.imgs) if (d.role === 'view') views.set(d.viewId, { img: R.imgs.get(d.same || d.key), fits: d.fits || [], meta: d.meta || {} });
      const input = R.imgs.get('input') || null, mask = R.imgs.get('mask') || null;
      S.cur = m.id;
      try {
        let res = await def.run.call(def, input, m.params, wkCtx(m, job, views, post));
        if (res instanceof Img) res = { img: res };
        res = res || {};
        if (res.img && input && mask && mask.sameSize(input)) res.img = blendMask(input, res.img, mask, !!m.maskInv);
        // Auto-STF neuer Bilder gleich hier berechnen (spart dem Hauptfenster die Statistik über das ganze Bild)
        if (Array.isArray(res.outputs)) for (const o of res.outputs) if (o && o.img instanceof Img && !o.isMask && !o.noSTF && !o.stfAuto) try { o.stfAuto = autoSTFParams(o.img, true); } catch (e) { /* */ }
        const tr = new Set(), keep = R.keep || null, packed = wkPack(res, tr, keep);
        post({ type: 'done', id: m.id, res: packed }, tr);
      } catch (e) {
        post({ type: 'error', id: m.id, cancelled: !!(e && e.cancelled), fallback: wkEnvError(e), message: (e && e.message) || String(e), stack: e && e.stack ? String(e.stack).slice(0, 2000) : '' });
      } finally { S.runs.delete(m.id); if (S.cur === m.id) S.cur = 0; }
    }
    self.onmessage = ev => {
      const m = ev.data;
      if (m.type === 'begin') {
        const R = { m, imgs: new Map(), job: null, cancelled: false, keep: null };
        for (const d of m.imgs) if (!d.same) R.imgs.set(d.key, unpackImg(d));
        S.runs.set(m.id, R);
      } else if (m.type === 'chunk') {
        const R = S.runs.get(m.id); if (R) R.imgs.get(m.key).ch[m.c].set(m.data, m.off);
      } else if (m.type === 'go') {
        const R = S.runs.get(m.id); if (R) run(R);
      } else if (m.type === 'rt') {
        // Echtzeitvorschau: die verkleinerte Darstellung bleibt im Worker, bis sich das Bild ändert
        let px = S.rt.get(m.key);
        if (m.proxy) { px = unpackImg(m.proxy); S.rt.set(m.key, px); while (S.rt.size > 2) S.rt.delete(S.rt.keys().next().value); }
        if (!px) return post({ type: 'error', id: m.id, fallback: true, missing: true, message: 'Vorschau fehlt' });
        const keep = new Set(px.ch.map(c => c.buffer));
        const R = { m: Object.assign({}, m, { imgs: [{ key: 'input', role: 'input' }] }), imgs: new Map([['input', px]]), job: null, cancelled: false, keep };
        S.runs.set(m.id, R); run(R);
      } else if (m.type === 'parse') {
        // Datei einlesen (FITS, XISF, TIFF, PNG) samt Auto-STF – große Dateien blockieren so nicht die Oberfläche
        (async () => {
          try {
            const fn = { fits: parseFITS, xisf: parseXISF, tiff: parseTIFF, png: parsePNG }[m.kind];
            if (!fn) throw wkCloneError('Format');
            const r = await fn(m.buf);
            if (r && r.img instanceof Img) try { r.stfAuto = autoSTFParams(r.img, true); } catch (e) { /* */ }
            const tr = new Set(); post({ type: 'done', id: m.id, res: wkPack(r || null, tr) }, tr);
          } catch (e) { post({ type: 'error', id: m.id, fallback: wkEnvError(e), message: (e && e.message) || String(e) }); }
        })();
      } else if (m.type === 'cancel') {
        const R = S.runs.get(m.id); if (R) { R.cancelled = true; if (R.job) R.job.cancel(); else S.runs.delete(m.id); }
      } else if (m.type === 'rpc') {
        const q = S.rpc.get(m.rid); if (!q) return;
        S.rpc.delete(m.rid); if (m.ok) q.res(m.value); else q.rej(new Error(m.error || 'Fehler'));
      } else if (m.type === 'lang') I18N.lang = m.lang;
    };
    post({ type: 'ready', procs: Object.keys(PROCS).length });
  })();
}
