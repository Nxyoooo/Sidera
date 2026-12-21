// =====================================================================
//  KI-Prozesse: Lenis, Acies, Caelum und das KI-Labor (Training im Browser).
//  Eigene Sidera-Netze.
// =====================================================================
const AI_NETS = {
  noise: { title: 'Lenis', proc: 'Lenis', cin: 3, cout: 3, file: 'sidera-lenis' },
  star: { title: 'Caelum', proc: 'Caelum', cin: 3, cout: 3, file: 'sidera-caelum' },
  blur: { title: 'Acies', proc: 'Acies', cin: 2, cout: 1, file: 'sidera-acies' }
};
const AI_SHAPE_K = 4; // Skalierung der Formebenen von Acies (Elongation × cos/sin 2θ), wie im Trainings-Worker
const AI_DATA_CREDITS = [
  ['2MASS J/H/K, Milchstraßenfeld', 'Two Micron All Sky Survey – UMass, IPAC/Caltech, NASA, NSF', 'aplpy-examples', 'Lenis, Caelum, Acies'],
  ['RCW 79: Spitzer IRAC 3,6/4,5/8,0 µm und MIPS 24 µm', 'NASA/JPL-Caltech', 'glue-example-data', 'Lenis, Caelum, Acies'],
  ['Spitzer-IRAC-Feld', 'NASA/JPL-Caltech', 'astropy/photutils-datasets', 'Lenis, Caelum, Acies'],
  ['W5: WISE 12 µm', 'NASA/JPL-Caltech/UCLA', 'glue-example-data', 'Lenis, Caelum, Acies'],
  ['MSX Band E', 'Midcourse Space Experiment (AFRL)', 'aplpy-examples', 'Lenis, Caelum'],
  ['M67, Pferdekopfnebel, Helixnebel-Feld', 'Digitized Sky Survey (Palomar/UK Schmidt), STScI/AURA', 'astropy-data, photutils-datasets', 'Lenis, Caelum, Acies'],
  ['M105 in R, V, B (Apogee-CCD)', 'Beispieldaten des photutils-Projekts', 'photutils-datasets', 'Lenis, Caelum, Acies'],
  ['M51, B-Band 600 s (Kitt Peak, 1987)', 'Beispieldaten des photutils-Projekts', 'photutils-datasets', 'Lenis, Caelum, Acies'],
  ['M13: fünf Einzelbilder à 5 s (Amateurkamera)', 'astropy-Tutorialdaten – liefern echtes Kamerarauschen', 'astropy-data', 'Lenis'],
  ['100 Galaxien aus COSMOS (HST/ACS)', 'NASA/ESA, COSMOS-Team', 'GalSim-Beispieldaten', 'Lenis, Caelum, Acies'],
  ['Hubble Deep Field', 'NASA/ESA, R. Williams (STScI)', 'scikit-image', 'Lenis, Caelum, Acies'],
  ['M81 (Hubble/Spitzer/GALEX)', 'NASA/JPL-Caltech/ESA/CfA', 'astropy-data', 'Lenis, Caelum, Acies'],
  ['Zwei Roh-Stacks (Orion, Plejaden) und vier Astrofotos (Abell 85, IC 63, Plejaden, M33)', 'für das Training von Sidera bereitgestellt', 'Projektdaten', 'Lenis, Acies'],
  ['Fünf Astrofotos (NGC 7331, NGC 6188, Pelikannebel, Taurus-Molekülwolke 4, NGC 6888)', 'für das Training von Sidera bereitgestellt', 'Projektdaten', 'Lenis, Acies'],
  ['Vier Astrofotos (Andromeda mit M32/M110, California-Nebel, Plejaden, Running-Man-Nebel)', 'für das Training von Sidera bereitgestellt', 'Projektdaten', 'Lenis, Acies'],
  ['Fünf Astrofotos (M42, M78, Weihnachtsbaum-Haufen NGC 2264, IC 1805, LBN 746)', 'für das Training von Sidera bereitgestellt', 'Projektdaten', 'Lenis, Acies'],
  ['Vier Astrofotos (Supernovaüberrest, Nebel mit OIII-Bogen, Adlernebel M16 mit Umgebung, M81/M82 mit IFN)', 'für das Training von Sidera bereitgestellt', 'Projektdaten', 'Lenis']
];

// ---------- Modellspeicher mit Versionen ----------
// Jede Trainingsrunde ergibt eine neue Version statt die alte zu ersetzen:
//   Werksversionen (werk:N) – die neueste ist eingebettet, ältere und neuere lädt Sidera beim Start aus dem
//     Ordner models/ des GitHub-Repos (models/manifest.json) und legt sie in IndexedDB ab;
//   eigene Versionen (eigen:N) – jedes Training im KI-Labor und jeder Import legt eine neue an.
// Welche Version die Prozesse benutzen, steht je Netz in den Einstellungen („neu“ = immer die neueste Werksversion).
const AI_MODELS_URL = 'https://raw.githubusercontent.com/Nxyoooo/Sidera/HEAD/models/';
const AI_MODEL_OPTS = [['auto', 'Aktive Version (im KI-Labor gewählt)'], ['werk', 'Neueste Werksversion']]; // feste Einträge vor der Versionsliste
const AI = { vers: {}, embedded: false, loaded: null, listeners: new Set(), ver: 0, manifest: null,
  sync: { state: 'idle', at: 0, added: [], failed: [], error: '', promise: null } };
for (const k of Object.keys(AI_NETS)) AI.vers[k] = new Map();

let _aiDb;
function aiDB() {
  if (_aiDb !== undefined) return Promise.resolve(_aiDb);
  return new Promise(res => {
    try {
      if (typeof indexedDB === 'undefined') { _aiDb = null; return res(null); }
      const r = indexedDB.open('sidera-ai', 1);
      r.onupgradeneeded = () => { try { r.result.createObjectStore('models'); } catch (e) { /* */ } };
      r.onsuccess = () => { _aiDb = r.result; res(_aiDb); };
      r.onerror = () => { _aiDb = null; res(null); };
      r.onblocked = () => { _aiDb = null; res(null); };
    } catch (e) { _aiDb = null; res(null); }
  });
}
async function aiDbOp(mode, fn) {
  const db = await aiDB(); if (!db) return undefined;
  return new Promise(res => {
    try { const tx = db.transaction('models', mode), st = tx.objectStore('models'), rq = fn(st); rq.onsuccess = () => res(rq.result); rq.onerror = () => res(undefined); }
    catch (e) { res(undefined); }
  });
}
// Einstellungen (aktive Version je Netz, automatischer Download, Adresse der Modellliste) – in Node ohne Speicher
function aiPrefs() {
  try { const v = typeof localStorage !== 'undefined' && localStorage.getItem('sidera.aiVersions'); const p = v ? JSON.parse(v) : {}; return { active: {}, auto: true, ...p }; }
  catch (e) { return { active: {}, auto: true }; }
}
function aiSetPrefs(fn) { const p = aiPrefs(); fn(p); try { if (typeof localStorage !== 'undefined') localStorage.setItem('sidera.aiVersions', JSON.stringify(p)); } catch (e) { /* */ } return p; }
function aiNotify(ev) { for (const f of AI.listeners) try { f(ev); } catch (e) { /* */ } }
function aiToday() { return new Date().toISOString().slice(0, 10); }

let _aiRecNo = 0;
function aiMakeRec(net, kind, n, spec, flat, meta, src, d) {
  const id = kind + ':' + n;
  return { net, id, kind, n, spec, flat: flat || null, d: d || null, meta: Object.assign({}, meta, { version: n }), src, source: kind,
    key: net + ':' + id + (kind === 'eigen' ? '#' + (++_aiRecNo) : '') }; // Schlüssel der Zwischenspeicher in den Workern: nach Löschen und neuem Training trägt ein anderes eigenes Modell dieselbe Nummer
}
function aiFlat(rec) { if (!rec.flat) rec.flat = NN.decodeFlat(rec.d); return rec.flat; }
// Eingebettete Werksversionen (die jeweils neueste beim Bauen) – sofort verfügbar, auch offline
function aiInitEmbedded() {
  if (AI.embedded || typeof AI_WEIGHTS === 'undefined') return; // 87_ai_weights.js wird nach diesem Teil geladen
  AI.embedded = true;
  for (const net of Object.keys(AI_NETS)) {
    const d = AI_WEIGHTS[net]; if (!d) continue;
    const n = (d.meta && d.meta.version) || 1;
    AI.vers[net].set('werk:' + n, aiMakeRec(net, 'werk', n, { arch: d.arch, layers: d.layers }, null, d.meta || {}, 'eingebettet', d));
  }
}
// Gespeicherte Versionen aus IndexedDB laden; ein eigenes Modell aus älteren Sidera-Versionen (Schlüssel = Netzname)
// wird zur eigenen Version 1 und bleibt aktiv
function aiLoadVersions() {
  aiInitEmbedded();
  if (AI.loaded) return AI.loaded;
  return (AI.loaded = (async () => {
    const keys = await aiDbOp('readonly', st => st.getAllKeys()) || [];
    for (const key of keys) {
      const r = await aiDbOp('readonly', st => st.get(key));
      if (!r || !r.flat || !r.spec) continue;
      const flat = r.flat instanceof Float32Array ? r.flat : new Float32Array(r.flat);
      if (AI_NETS[key]) { // altes Format: ein eigenes Modell je Netz
        if ([...AI.vers[key].values()].some(v => v.kind === 'eigen')) continue;
        const rec = aiMakeRec(key, 'eigen', 1, r.spec, flat, r.meta || {}, r.meta && r.meta.imported ? 'import' : 'training');
        AI.vers[key].set(rec.id, rec);
        await aiDbOp('readwrite', st => st.put({ net: key, kind: 'eigen', n: 1, spec: r.spec, flat, meta: rec.meta, src: rec.src }, key + '|eigen:1'));
        await aiDbOp('readwrite', st => st.delete(key));
        if (!aiPrefs().active[key]) aiSetPrefs(p => { p.active[key] = 'eigen:1'; });
        continue;
      }
      const m = /^(\w+)\|(werk|eigen):(\d+)$/.exec(key); if (!m || !AI_NETS[m[1]]) continue;
      const [, net, kind, ns] = m, n = +ns;
      if (AI.vers[net].has(kind + ':' + n)) continue; // eingebettete Version hat Vorrang
      AI.vers[net].set(kind + ':' + n, aiMakeRec(net, kind, n, r.spec, flat, r.meta || {}, r.src || (kind === 'werk' ? 'heruntergeladen' : 'training')));
    }
    AI.ver++;
  })());
}
async function aiStoreRec(rec) {
  AI.vers[rec.net].set(rec.id, rec); AI.ver++;
  return (await aiDbOp('readwrite', st => st.put({ net: rec.net, kind: rec.kind, n: rec.n, spec: rec.spec, flat: aiFlat(rec), meta: rec.meta, src: rec.src }, rec.net + '|' + rec.id))) !== undefined;
}
// Versionen eines Netzes: Werksversionen (neueste zuerst), dann eigene (neueste zuerst)
function aiVersions(net) {
  aiInitEmbedded();
  return [...AI.vers[net].values()].sort((a, b) => (a.kind === b.kind ? b.n - a.n : a.kind === 'werk' ? -1 : 1));
}
function aiNewest(net, kind = 'werk') { let b = null; for (const r of AI.vers[net].values()) if (r.kind === kind && (!b || r.n > b.n)) b = r; return b; }
function aiActiveId(net) { const a = aiPrefs().active[net]; return a && (a === 'neu' || AI.vers[net].has(a)) ? a : 'neu'; }
function aiSetActive(net, id) { aiSetPrefs(p => { p.active[net] = id; }); AI.ver++; aiNotify({ type: 'model', net }); }
// Neueste Werksversion (synchron; für Tests, Werkzeuge und „Startgewichte: Werksmodell“)
function aiFactory(net) {
  aiInitEmbedded();
  const rec = aiNewest(net, 'werk');
  if (!rec) throw new Error(t('Kein Werksmodell für {0} eingebettet', AI_NETS[net].title));
  aiFlat(rec); return rec;
}
// which: 'auto' (aktive Version), 'werk' (neueste Werksversion) oder eine feste Version ('werk:3', 'eigen:1')
async function aiGetModel(net, which = 'auto') {
  await aiLoadVersions();
  const id = !which || which === 'auto' ? aiActiveId(net) : which;
  let rec = id === 'neu' || id === 'werk' ? aiNewest(net, 'werk') : AI.vers[net].get(id) || null;
  if (!rec && /^werk:\d+$/.test(id)) { // ältere Werksversionen werden erst geladen, wenn sie jemand wählt
    try { rec = await aiDownloadVersion(net, +id.slice(5)); }
    catch (e) { throw new Error(t('{0} {1} konnte nicht geladen werden: {2}', AI_NETS[net].title, id.slice(5), e.message)); }
  }
  if (!rec) throw new Error(t('{0}: Version „{1}“ ist nicht vorhanden – im Dialog eine andere KI-Version wählen.', AI_NETS[net].title, id));
  aiFlat(rec); return rec;
}
async function aiSaveCustom(net, spec, flat, meta, src = 'training') {
  await aiLoadVersions();
  const last = aiNewest(net, 'eigen'), rec = aiMakeRec(net, 'eigen', last ? last.n + 1 : 1, spec, flat, Object.assign({}, meta, { saved: Date.now() }), src);
  const ok = await aiStoreRec(rec);
  aiSetActive(net, rec.id);
  return { ok, rec };
}
async function aiDeleteVersion(net, id) {
  const rec = AI.vers[net].get(id); if (!rec || rec.src === 'eingebettet') return false;
  AI.vers[net].delete(id); await aiDbOp('readwrite', st => st.delete(net + '|' + id));
  if (aiPrefs().active[net] === id) aiSetPrefs(p => { p.active[net] = 'neu'; });
  AI.ver++; aiNotify({ type: 'model', net }); return true;
}
function aiVersionName(rec) {
  if (!rec) return '–';
  return rec.kind === 'werk' ? `${AI_NETS[rec.net].title} ${rec.n}` : `${AI_NETS[rec.net].title} · ${t('eigenes Training')} ${rec.n}`;
}
// Versionshinweis in der Sprache der Oberfläche ({de, en, ru} oder ein deutscher Text aus älteren Dateien)
function aiNotes(n) {
  if (!n) return '';
  if (typeof n === 'string') return n;
  const l = typeof I18N !== 'undefined' && I18N.lang || 'de';
  return String(n[l] || n.en || n.de || '');
}
function aiModelLabel(rec) {
  if (!rec) return '–';
  const m = rec.meta || {};
  if (rec.kind === 'eigen') return `${aiVersionName(rec)} – ${m.steps || '?'} ${t('Schritte im KI-Labor')} (${m.modeLabel ? t(m.modeLabel) : m.mode || ''}${m.views ? ', ' + m.views : ''})${m.date ? ', ' + m.date : ''}`;
  const v = m.val && m.val.mse_in > 0 ? `, ${t('Validierungsfehler')} −${Math.round(100 * (1 - m.val.mse_out / m.val.mse_in))} %` : '';
  return `${aiVersionName(rec)} – ${t('Werksmodell – vortrainiert auf echten Astrofotos')} (${m.steps || '?'} ${t('Schritte')}${v}${m.date ? ', ' + m.date : ''})`;
}
// Auswahlliste „KI-Version“ der Prozesse: aktive/neueste Version, dann jede Werksversion (auch noch nicht geladene aus der
// Modellliste – sie wird beim Anwenden geladen) und die eigenen Versionen
function aiModelOpts(net) {
  const o = AI_MODEL_OPTS.map(([k, l]) => [k, t(l)]), all = aiVersions(net), werk = all.filter(r => r.kind === 'werk').map(r => [r.n, r.id, `${aiVersionName(r)}${r.meta.date ? ' · ' + r.meta.date : ''}`]);
  if (AI.manifest) for (const e of AI.manifest) if (e.net === net && !AI.vers[net].has('werk:' + e.version)) werk.push([e.version, 'werk:' + e.version, `${AI_NETS[net].title} ${e.version}${e.date ? ' · ' + e.date : ''} · ${t('wird beim Anwenden geladen')}`]);
  werk.sort((a, b) => b[0] - a[0]);
  for (const [, id, l] of werk) o.push([id, l]);
  for (const r of all) if (r.kind === 'eigen') o.push([r.id, aiVersionName(r) + (r.meta.date ? ' · ' + r.meta.date : '')]);
  return o;
}
function pModel(net) { // Parameter mit Liste, die sich bei neuen Versionen aktualisiert
  const q = pSel('model', 'KI-Version', 'auto', []); q.dyn = true;
  Object.defineProperty(q, 'opts', { get: () => aiModelOpts(net), enumerable: true });
  return q;
}

// ---------- Neue Werksversionen beim Start laden ----------
function aiModelsBase() {
  try { const q = typeof location !== 'undefined' && new URLSearchParams(location.search).get('models'); if (q) return q.endsWith('/') ? q : q + '/'; } catch (e) { /* */ }
  const u = aiPrefs().url; return u ? (u.endsWith('/') ? u : u + '/') : AI_MODELS_URL;
}
function aiVerCmp(a, b) { const p = s => String(s || '0').split('.').map(x => parseInt(x, 10) || 0); const x = p(a), y = p(b); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0; }
async function aiFetch(url, ms, kind) {
  const ac = typeof AbortController !== 'undefined' ? new AbortController() : null, tm = setTimeout(() => ac && ac.abort(), ms);
  try {
    const r = await fetch(url, { cache: 'no-cache', signal: ac ? ac.signal : undefined });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return kind === 'json' ? await r.json() : new Uint8Array(await r.arrayBuffer());
  } catch (e) { throw new Error(e && e.name === 'AbortError' ? t('Zeitüberschreitung') : (e && e.message) || String(e)); }
  finally { clearTimeout(tm); }
}
// SHA-256 (Web Crypto, sonst eigene Umsetzung – z. B. auf http:// ohne sicheren Kontext)
async function aiSha256Hex(bytes) {
  try { if (typeof crypto !== 'undefined' && crypto.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join(''); } catch (e) { /* Ersatz unten */ }
  return aiSha256Js(bytes);
}
function aiSha256Js(bytes) {
  const K = new Uint32Array([0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070, 0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const n = bytes.length, total = Math.ceil((n + 9) / 64) * 64, m = new Uint8Array(total); m.set(bytes); m[n] = 0x80;
  const dv = new DataView(m.buffer); dv.setUint32(total - 8, Math.floor(n / 0x20000000)); dv.setUint32(total - 4, (n << 3) >>> 0);
  const W = new Uint32Array(64), r = (x, s) => (x >>> s) | (x << (32 - s));
  for (let o = 0; o < total; o += 64) {
    for (let i = 0; i < 16; i++) W[i] = dv.getUint32(o + 4 * i);
    for (let i = 16; i < 64; i++) { const a = W[i - 15], b = W[i - 2]; W[i] = (W[i - 16] + (r(a, 7) ^ r(a, 18) ^ (a >>> 3)) + W[i - 7] + (r(b, 17) ^ r(b, 19) ^ (b >>> 10))) >>> 0; }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + W[i]) >>> 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    H[0] += a; H[1] += b; H[2] += c; H[3] += d; H[4] += e; H[5] += f; H[6] += g; H[7] += h;
  }
  return [...H].map(x => x.toString(16).padStart(8, '0')).join('');
}
// Eintrag der Modellliste prüfen: bekanntes Netz, gültige Version und Datei, passende Sidera-Version
function aiManifestOk(e) {
  return e && AI_NETS[e.net] && Number.isInteger(e.version) && e.version > 0 && typeof e.file === 'string' && /^[\w.-]+\.json$/.test(e.file)
    && typeof e.sha256 === 'string' && /^[0-9a-f]{64}$/i.test(e.sha256) && aiVerCmp(e.minApp, typeof APP_VERSION !== 'undefined' ? APP_VERSION : '0') <= 0;
}
async function aiDownloadEntry(e) {
  const bytes = await aiFetch(aiModelsBase() + e.file, 90e3, 'bin');
  if (e.bytes && bytes.length !== e.bytes) throw new Error(t('Dateigröße stimmt nicht'));
  if ((await aiSha256Hex(bytes)) !== e.sha256.toLowerCase()) throw new Error(t('Prüfsumme stimmt nicht'));
  const d = JSON.parse(new TextDecoder().decode(bytes)), info = AI_NETS[e.net];
  if (d.format !== 'sidera-unet-1' || (d.net || (d.meta && d.meta.net)) !== e.net) throw new Error(t('Keine Sidera-KI-Modelldatei'));
  if (!d.arch || d.arch.cin !== info.cin || d.arch.cout !== info.cout) throw new Error(t('Architektur passt nicht zu {0}', info.title));
  const flat = NN.decodeFlat(d), spec = { arch: d.arch, layers: d.layers };
  NN.build(spec, flat); // wirft, wenn Gewichtszahl und Schichten nicht zusammenpassen
  for (let i = 0; i < flat.length; i++) if (!Number.isFinite(flat[i])) throw new Error(t('Ungültige Gewichte'));
  const rec = aiMakeRec(e.net, 'werk', e.version, spec, flat, Object.assign({}, d.meta, { downloaded: aiToday(), notes: e.notes || (d.meta && d.meta.notes) }), 'heruntergeladen');
  await aiStoreRec(rec);
  aiNotify({ type: 'model', net: e.net, rec });
  return rec;
}
async function aiDownloadVersion(net, n) {
  let e = AI.manifest && AI.manifest.find(x => x.net === net && x.version === n);
  if (!e) { await aiSyncModels({ download: false }); e = AI.manifest && AI.manifest.find(x => x.net === net && x.version === n); }
  if (!e) throw new Error(t('{0} {1} ist nicht in der Modellliste', AI_NETS[net].title, n));
  return aiDownloadEntry(e);
}
// Modellliste abrufen und fehlende Werksversionen laden (neueste zuerst). Ohne Internet: still beenden und
// nachholen, sobald der Browser wieder online ist. Ergebnis in AI.sync, Ereignis 'sync' an die Oberfläche.
function aiSyncModels(o = {}) {
  if (AI.sync.promise) return AI.sync.promise;
  const S = AI.sync;
  const run = async () => {
    await aiLoadVersions();
    S.added = []; S.failed = []; S.error = '';
    if (typeof fetch !== 'function') { S.state = 'off'; return S; }
    if (typeof navigator !== 'undefined' && navigator.onLine === false) { S.state = 'offline'; aiRetryWhenOnline(); return S; }
    S.state = 'busy'; aiNotify({ type: 'sync', state: 'busy' });
    let man;
    try { man = await aiFetch(aiModelsBase() + 'manifest.json', o.timeout || 10e3, 'json'); }
    catch (e) { S.state = 'error'; S.error = e.message; aiRetryWhenOnline(); return S; }
    if (!man || man.format !== 'sidera-models-1' || !Array.isArray(man.models)) { S.state = 'error'; S.error = t('Modellliste ungültig'); return S; }
    AI.manifest = man.models.filter(aiManifestOk);
    S.at = Date.now();
    if (o.download !== false) { // nur Versionen, die neuer sind als die vorhandenen; ältere erst, wenn jemand sie wählt
      const newest = {}; for (const k of Object.keys(AI_NETS)) { const r = aiNewest(k, 'werk'); newest[k] = r ? r.n : 0; }
      const missing = AI.manifest.filter(e => !AI.vers[e.net].has('werk:' + e.version) && (o.all || e.version > newest[e.net])).sort((a, b) => b.version - a.version);
      for (const e of missing) {
        if (o.onStatus) o.onStatus(t('Lade {0} {1} …', AI_NETS[e.net].title, e.version));
        try { S.added.push(await aiDownloadEntry(e)); } catch (err) { S.failed.push({ net: e.net, version: e.version, error: err.message }); }
      }
    }
    S.state = S.failed.length ? 'partial' : 'ok';
    return S;
  };
  S.promise = run().catch(e => { S.state = 'error'; S.error = e.message || String(e); return S; })
    .finally(() => { S.promise = null; aiNotify({ type: 'sync', state: S.state }); });
  return S.promise;
}
// Beim Start: gespeicherte Versionen laden und (wenn erlaubt und online) neue Werksversionen holen.
// Wartet höchstens maxWait ms (für den Startbanner); der Download läuft danach im Hintergrund weiter.
async function aiStartupSync(onStatus, maxWait = 2500) {
  await aiLoadVersions();
  if (!aiPrefs().auto) return 'aus';
  const before = {}; for (const k of Object.keys(AI_NETS)) { const r = aiNewest(k, 'werk'); before[k] = r ? r.n : 0; }
  const p = aiSyncModels({ onStatus }).then(S => {
    for (const r of S.added) {
      if (r.n <= before[r.net]) continue; // ältere Versionen still nachladen
      toast(aiActiveId(r.net) === 'neu' ? t('Neue KI-Version {0} geladen – wird ab jetzt verwendet.', aiVersionName(r)) : t('Neue KI-Version {0} geladen – im KI-Labor auswählbar.', aiVersionName(r)), 'ok', 6000);
      log(t('KI: neue Werksversion {0} heruntergeladen ({1})', aiVersionName(r), r.meta.date || ''), 'ok');
    }
    for (const f of S.failed) log(t('KI: {0} {1} nicht geladen – {2}', AI_NETS[f.net].title, f.version, f.error), 'warn');
    if (S.state === 'error') log(t('KI: Modellliste nicht erreichbar ({0}) – es werden die vorhandenen Versionen benutzt.', S.error));
    return S.state;
  });
  return Promise.race([p, new Promise(r => setTimeout(() => r('läuft'), maxWait))]);
}
// Kurzzeile der aktiven Versionen (Startbanner, „Über Sidera“): „Lenis 4 · Caelum 2 · Acies 3“, eigene mit „E“
function aiModelsLine() {
  return Object.keys(AI_NETS).map(k => {
    const id = aiActiveId(k), r = id === 'neu' ? aiNewest(k, 'werk') : AI.vers[k].get(id);
    return r ? `${AI_NETS[k].title} ${r.kind === 'eigen' ? 'E' : ''}${r.n}` : '';
  }).filter(Boolean).join(' · ');
}
let _aiOnlineHook = false;
function aiRetryWhenOnline() {
  if (_aiOnlineHook || typeof window === 'undefined' || !window.addEventListener) return;
  _aiOnlineHook = true;
  window.addEventListener('online', () => { _aiOnlineHook = false; if (aiPrefs().auto) aiSyncModels(); }, { once: true });
}

// ---------- Inferenz: Worker-Pool, Kacheln, Normierung ----------
let _aiPool = null;
function aiPool() {
  if (_aiPool !== null) return _aiPool;
  try {
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL || typeof navigator === 'undefined') return (_aiPool = false);
    const src = rsCore.toString() + '\n' + nnCore.toString() + `
let K = null;
const NN = nnCore(() => K), models = {};
self.onmessage = e => {
  const d = e.data;
  try {
    if (d.cmd === 'rust') { try { K = rsCore(d.mod); } catch (err) { K = null; } return; }
    if (d.cmd === 'load') { models[d.key] = NN.build(d.spec, d.flat); return; }
    if (d.cmd === 'run') { const y = NN.infer(models[d.key], d.x, d.c, d.h, d.w); self.postMessage({ id: d.id, y }, [y.buffer]); }
  } catch (err) { self.postMessage({ id: d.id, error: err.message || String(err) }); }
};`;
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    const n = Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 4) - 1));
    _aiPool = { workers: Array.from({ length: n }, () => new Worker(url)), loaded: Array.from({ length: n }, () => new Set()) };
    if (rsKernel()) for (const w of _aiPool.workers) w.postMessage({ cmd: 'rust', mod: RS.mod });
  } catch (e) { _aiPool = false; }
  return _aiPool;
}
function aiPoolReset() { if (_aiPool) for (const w of _aiPool.workers) w.terminate(); _aiPool = null; }
function aiNorm(ch, w, h) {
  const m = medianOf(sampleOf(ch, 1e6)), s = Math.max(1e-5, noiseSigma(ch, w, h));
  return { m, s, sq: Math.max(s, aiQuantFloor(ch)) };
}
// Untergrenze für σ bei 8-Bit-Daten (JPEG/PNG aus Stack-Programmen): dort ist der Hintergrund oft glattgebügelt (σ≈0),
// und schon ein Graustufen-Sprung oder JPEG-Artefakt erschiene als vielfaches Rauschen. sq wird nur für Schwellen benutzt.
function aiQuantFloor(ch) {
  const s = sampleOf(ch, 20000); let q8 = 0;
  for (let i = 0; i < s.length; i++) { const v = s[i] * 255; if (Math.abs(v - Math.round(v)) < 2e-3) q8++; }
  return q8 > 0.95 * s.length ? 0.5 / 255 : 0;
}
// Scheiben um helle, kompakte Sterne (azimutales Median-Profil wie bei StarRemoval). Begrenzt die verkleinerten
// Caelum-Durchgänge auf echte Sterne, damit Nebelkerne (z. B. M42) und Galaxien nicht als „große Sterne“ abgetragen werden.
// removed (optional): was der Durchgang in voller Auflösung entfernt hat – nur Quellen, deren Kern das Netz dort schon
// als Stern entfernt hat, bekommen eine Scheibe (ein Nebelkern bleibt in voller Auflösung stehen).
// starless (optional): sternloses Ergebnis in voller Auflösung – ein übrig gebliebener Halo ist viel schwächer als der
// Stern selbst; liegt der Stern auf einer hellen Fläche (Nebelkern), bleibt er ohne Scheibe.
// Der Radius der Scheibe kommt aus dem Profil des Entfernten (sonst bläht Galaxien- oder Nebellicht um einen Stern sie bis
// maxR auf), der Rand läuft weich aus (harte Kanten blieben als Kreise im Bild stehen). protect (optional): geschützte
// Flächen (erkannte Galaxien und Kerne) – dort keine Scheiben.
function aiBrightStarDiscs(L, w, h, noise, maxR = 64, removed = null, starless = null, protect = null) {
  const K = maxR + 6, n = w * h, mask = new Float32Array(n);
  const st = detectStars(L, w, h, { maxStars: 2500, sensitivity: 5, bg: backgroundMap(L, w, h, 32), noise, minFWHM: 0.7, maxFWHM: 60, maxEcc: 0.95, border: 2 });
  if (!st.length) return { mask, count: 0 };
  const fw = medianOf(Float32Array.from(st.slice(0, 400).map(s => s.fwhm))), khT = Math.max(1.5, 0.5 * fw);
  const side = 2 * (K + 1) + 1, vbuf = new Float32Array(side * side), kbuf = new Int32Array(side * side), cnt = new Int32Array(K + 2), off = new Int32Array(K + 3);
  const P = new Float32Array(K + 1), Q = new Float32Array(K + 1), PRm = new Float32Array(K + 1);
  const profile = (src, cx, cy, out) => { // azimutales Median-Profil in 1-px-Ringen
    const R = K + 1, xi = Math.round(cx), yi = Math.round(cy); let m = 0; cnt.fill(0);
    for (let dy = -R; dy <= R; dy++) { const y = yi + dy; if (y < 0 || y >= h) continue; for (let dx = -R; dx <= R; dx++) { const x = xi + dx; if (x < 0 || x >= w) continue; const k = Math.floor(hypot2(x - cx, y - cy)); if (k > K) continue; kbuf[m] = k; vbuf[m] = src[y * w + x]; cnt[k]++; m++; } }
    off[0] = 0; for (let k = 0; k <= K; k++) off[k + 1] = off[k] + cnt[k];
    const pos = off.slice(), sorted = new Float32Array(m);
    for (let i = 0; i < m; i++) sorted[pos[kbuf[i]]++] = vbuf[i];
    for (let k = 0; k <= K; k++) { const c = cnt[k]; out[k] = c ? quickselect(sorted.subarray(off[k], off[k] + c), c, c >> 1) : (k ? out[k - 1] : 0); }
  };
  let count = 0;
  for (const s of st.slice(0, 800)) {
    if (protect && protect[Math.round(s.y) * w + Math.round(s.x)] > 0) continue;
    profile(L, s.x, s.y, P);
    const amp = P[0] - P[K]; if (amp < 12 * noise) continue;
    let kh = K, k10 = K, k3 = K;
    for (let k = 0; k <= K; k++) { const v = P[k] - P[K]; if (kh === K && v < 0.5 * amp) kh = k; if (k10 === K && v < 0.1 * amp) k10 = k; if (v < 0.03 * amp) { k3 = k; break; } }
    if (kh > 3 * khT + 1 || k10 > 8 * khT + 3) continue; // ausgedehnt: Nebelkern, Galaxie
    if (removed) { let rm = 0, c9 = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = Math.round(s.x) + dx, y = Math.round(s.y) + dy; if (x >= 0 && y >= 0 && x < w && y < h) { rm += removed[y * w + x]; c9++; } } if (rm / c9 < 0.5 * amp) continue; }
    if (starless) { profile(starless, s.x, s.y, Q); if (Q[Math.min(K, 2 * kh + 1)] - Q[K] > 0.3 * amp) continue; } // Stern auf heller Fläche
    if (removed) { // Ausdehnung des Sterns selbst: Profil des Entfernten (frei von Galaxie und Nebel darunter)
      profile(removed, s.x, s.y, PRm); const aR = PRm[0] - Math.min(0, PRm[K]);
      if (aR > 0) { k10 = K; k3 = K; for (let k = 0; k <= K; k++) { const v = PRm[k]; if (k10 === K && v < 0.1 * aR) k10 = k; if (v < 0.03 * aR) { k3 = k; break; } } }
    }
    const r = Math.min(maxR, Math.max(2 * k10, Math.min(1.5 * k3, 5 * k10 + 4)) + 3), edge = Math.max(3, 0.35 * r), R = Math.ceil(r); // langsamer 3-%-Abfall = Nebel, kein Halo
    for (let y = Math.max(0, Math.floor(s.y - R)); y <= Math.min(h - 1, Math.ceil(s.y + R)); y++) for (let x = Math.max(0, Math.floor(s.x - R)); x <= Math.min(w - 1, Math.ceil(s.x + R)); x++) {
      const v = clamp01((r - hypot2(x - s.x, y - s.y)) / edge); if (v > mask[y * w + x]) mask[y * w + x] = v;
    }
    count++;
  }
  return { mask, count };
}
function aiToZ(ch, st) { const z = new Float32Array(ch.length), k = 1 / (NN.KZ * st.s), m = st.m; for (let i = 0; i < ch.length; i++) z[i] = Math.asinh((ch[i] - m) * k); return z; }
function aiFromZ(z, st) { const o = new Float32Array(z.length), k = NN.KZ * st.s, m = st.m; for (let i = 0; i < z.length; i++) o[i] = m + k * Math.sinh(z[i]); return o; }
// planes: Eingabekanäle (je w*h) im z-Raum; liefert cout Ausgabekanäle (z-Raum)
async function aiInfer(rec, planes, w, h, job, label = 'KI') {
  const A = rec.spec.arch, cin = A.cin, cout = A.cout, q = 1 << (A.ch.length - 1);
  if (planes.length !== cin) throw new Error(`Netz erwartet ${cin} Eingabekanäle, erhalten ${planes.length}`);
  const r16 = v => Math.ceil(v / q) * q;
  const TW = Math.min(384, r16(w)), TH = Math.min(384, r16(h)), STEPX = TW - 48, STEPY = TH - 48;
  const xs = [], ys = [];
  for (let x = 0; ; x += STEPX) { if (x + TW >= w) { xs.push(Math.max(0, w - TW)); break; } xs.push(x); }
  for (let y = 0; ; y += STEPY) { if (y + TH >= h) { ys.push(Math.max(0, h - TH)); break; } ys.push(y); }
  const tiles = []; for (const y of ys) for (const x of xs) tiles.push([x, y]);
  const uniq = [...new Map(tiles.map(t => [t.join(','), t])).values()];
  const out = Array.from({ length: cout }, () => new Float32Array(w * h)), wsum = new Float32Array(w * h);
  const mirror = (i, n) => { if (n === 1) return 0; const p = 2 * n - 2; i = ((i % p) + p) % p; return i < n ? i : p - i; };
  const prep = t => {
    const [x0, y0] = uniq[t], x = new Float32Array(cin * TH * TW);
    for (let c = 0; c < cin; c++) { const src = planes[c]; for (let yy = 0; yy < TH; yy++) { const sy = mirror(y0 + yy, h) * w, o = (c * TH + yy) * TW; for (let xx = 0; xx < TW; xx++) x[o + xx] = src[sy + mirror(x0 + xx, w)]; } }
    return { x0, y0, x };
  };
  const ramp = (j, n, atStart, atEnd) => { let d = 1e9; if (!atStart) d = j; if (!atEnd) d = Math.min(d, n - 1 - j); return d >= 1e9 ? 1 : Math.min(1, Math.max(1e-3, (d - 6) / 24)); };
  const blend = (q0, y) => {
    const { x0, y0 } = q0;
    for (let yy = 0; yy < TH; yy++) {
      const gy = y0 + yy; if (gy >= h) break;
      const wy = ramp(yy, TH, y0 === 0, y0 + TH >= h);
      for (let xx = 0; xx < TW; xx++) {
        const gx = x0 + xx; if (gx >= w) break;
        const wt = wy * ramp(xx, TW, x0 === 0, x0 + TW >= w), k = gy * w + gx, o = yy * TW + xx;
        for (let c = 0; c < cout; c++) out[c][k] += y[c * TH * TW + o] * wt;
        wsum[k] += wt;
      }
    }
  };
  const report = done => { if (job.root.onProgress) job.root.onProgress(job.a + (job.b - job.a) * done / uniq.length, `${label}: ${i18nLookup('Kachel')} ${done}/${uniq.length}`); };
  const pool = uniq.length > 1 || w * h > 40000 ? aiPool() : false;
  if (pool) {
    await new Promise((resolve, reject) => {
      let next = 0, done = 0, failed = false;
      const start = (wk, wi) => {
        if (next >= uniq.length || failed) return;
        const t = next++, q0 = prep(t);
        wk.onmessage = e => {
          if (failed) return;
          if (e.data.error) { failed = true; aiPoolReset(); reject(new Error('KI-Worker: ' + e.data.error)); return; }
          if (job.isCancelled) { failed = true; aiPoolReset(); reject(new Cancelled()); return; }
          blend(q0, e.data.y); done++; report(done);
          if (done === uniq.length) resolve(); else start(wk, wi);
        };
        wk.onerror = err => { if (failed) return; failed = true; aiPoolReset(); reject(new Error('KI-Worker: ' + (err.message || 'Fehler – zu wenig Speicher?'))); };
        if (!pool.loaded[wi].has(rec.key)) { wk.postMessage({ cmd: 'load', key: rec.key, spec: rec.spec, flat: rec.flat }); pool.loaded[wi].add(rec.key); }
        wk.postMessage({ cmd: 'run', id: t, key: rec.key, x: q0.x, c: cin, h: TH, w: TW }, [q0.x.buffer]);
      };
      pool.workers.forEach((wk, wi) => start(wk, wi));
    });
  } else {
    const M = rec._model || (rec._model = NN.build(rec.spec, rec.flat));
    for (let t = 0; t < uniq.length; t++) {
      await job.step(t / uniq.length, `${label}: ${i18nLookup('Kachel')} ${t + 1}/${uniq.length}`);
      const q0 = prep(t); blend(q0, NN.infer(M, q0.x, cin, TH, TW));
    }
  }
  for (let c = 0; c < cout; c++) { const o = out[c]; for (let i = 0; i < o.length; i++) o[i] /= wsum[i]; }
  return out;
}
// Netz auf ein Bild anwenden (3-Kanal-Netze: Mono wird repliziert und gemittelt)
async function aiApply3(net, img, p, job, label) {
  const rec = await aiGetModel(net, p.model), w = img.w, h = img.h;
  const st = img.ch.map(c => aiNorm(c, w, h)), z = img.ch.map((c, i) => aiToZ(c, st[i]));
  const planes = img.nc >= 3 ? z.slice(0, 3) : [z[0], z[0], z[0]];
  const o = await aiInfer(rec, planes, w, h, job, label);
  const res = img.blank();
  if (img.nc >= 3) for (let c = 0; c < 3; c++) res.ch[c] = aiFromZ(o[c], st[c]);
  else { const m = new Float32Array(w * h); for (let i = 0; i < m.length; i++) m[i] = (o[0][i] + o[1][i] + o[2][i]) / 3; res.ch[0] = aiFromZ(m, st[0]); }
  for (let c = 3; c < img.nc; c++) res.ch[c] = img.ch[c].slice();
  return { res, rec, st };
}
function aiNoteModel(ctx, rec, name) { ctx.log(`${name}: ${aiModelLabel(rec)}`); }
function aiUpsample(src, w2, h2, w, h) { // bilinear auf w×h (Pixelmitten ausgerichtet)
  const out = new Float32Array(w * h), sx = w2 / w, sy = h2 / h;
  for (let y = 0; y < h; y++) {
    const fy = Math.min(h2 - 1, Math.max(0, (y + 0.5) * sy - 0.5)), y0 = Math.floor(fy), y1 = Math.min(h2 - 1, y0 + 1), ty = fy - y0;
    for (let x = 0; x < w; x++) {
      const fx = Math.min(w2 - 1, Math.max(0, (x + 0.5) * sx - 0.5)), x0 = Math.floor(fx), x1 = Math.min(w2 - 1, x0 + 1), tx = fx - x0;
      const a = src[y0 * w2 + x0] + (src[y0 * w2 + x1] - src[y0 * w2 + x0]) * tx, b = src[y1 * w2 + x0] + (src[y1 * w2 + x1] - src[y1 * w2 + x0]) * tx;
      out[y * w + x] = a + (b - a) * ty;
    }
  }
  return out;
}

// ---------- Lenis ----------
defProc({
  id: 'Lenis', cat: 'ai', short: 'LE',
  desc: 'KI-Rauschreduzierung mit einem eigenen neuronalen Netz von Sidera. Vortrainiert auf echten Astrofotos (2MASS, Spitzer, WISE, DSS-Platten, Hubble, CCD-Aufnahmen) mit echtem Kamerarauschen und simulierten Rauschmodellen; im KI-Labor mit eigenen Aufnahmen weiter trainierbar. Für lineare und gestreckte Bilder. Die Stärke lässt sich für feine und grobe Strukturen getrennt einstellen.',
  params: [pNum('amountHF', 'Stärke – feine Strukturen', 0.9, 0, 1, 0.01), pNum('amountLF', 'Stärke – grobe Strukturen', 0.6, 0, 1, 0.01),
    pNum('scale', 'Grenze fein/grob (px)', 3, 0.5, 20, 0.1, { log: true }), pNum('detail', 'Details der Objekte schützen', 0.9, 0, 1, 0.01),
    pBool('protect', 'Helle Strukturen (Sterne, Kerne) schützen', true), pModel('noise')],
  async run(img, p, ctx) {
    const { res, rec, st } = await aiApply3('noise', img, p, ctx.job.sub(0, 0.92), 'Lenis');
    aiNoteModel(ctx, rec, 'Lenis');
    const w = img.w, h = img.h;
    for (let c = 0; c < Math.min(3, img.nc); c++) {
      await ctx.job.step(0.92 + 0.08 * c / 3, 'Frequenzen mischen');
      const x = img.ch[c], y = res.ch[c], r = new Float32Array(x.length);
      for (let i = 0; i < r.length; i++) r[i] = x[i] - y[i];
      if (p.detail > 0) { // Detailschutz: räumlich zusammenhängende Reste sind Struktur, kein Rauschen → zurückgeben
        const cr = gaussBlur(r, w, h, 1), r2 = new Float32Array(r.length);
        for (let i = 0; i < r.length; i++) r2[i] = r[i] * r[i];
        const sl = gaussBlur(r2, w, h, 12), step = Math.max(1, Math.floor(r.length / 400000)), a = [], b = [];
        for (let i = 0; i < r.length; i += step) { a.push(Math.abs(cr[i])); b.push(Math.abs(r[i])); }
        const kappa = Math.min(0.9, Math.max(0.2, medianOf(a) / Math.max(1e-12, medianOf(b)))); let restored = 0;
        for (let i = 0; i < r.length; i++) {
          const t = Math.abs(cr[i]) / (kappa * Math.sqrt(sl[i]) + 1e-12), wd = Math.min(1, Math.max(0, (t - 2.5) / 2)) * p.detail;
          if (wd > 0) { r[i] -= wd * cr[i]; restored++; }
        }
        if (c === 0) ctx.log(`Lenis: Detailschutz – ${(100 * restored / r.length).toFixed(1)} % der Pixel mit Struktur im Rest (Korrelation ${kappa.toFixed(2)})`);
      }
      // Helligkeitstreue: großräumige Abweichungen sind kein Rauschen → zurückgeben (enthält kaum Rauschleistung)
      const bias = gaussBlur(r, w, h, Math.max(8, 2.5 * p.scale));
      for (let i = 0; i < r.length; i++) r[i] -= bias[i];
      const rl = gaussBlur(r, w, h, p.scale);
      const m = st[c].m, sg = st[c].s, P0 = p._p0 || 10 + (1 - p.detail) * 90, P1 = p._p1 || 4 * P0; // je mehr Detailschutz, desto früher bleibt helle Struktur unangetastet
      for (let i = 0; i < r.length; i++) {
        let v = x[i] - p.amountHF * (r[i] - rl[i]) - p.amountLF * rl[i];
        if (p.protect) { const u = (y[i] - m) / sg; if (u > P0) { const wt = Math.min(1, (u - P0) / (P1 - P0)); v += wt * (x[i] - v); } } // dort ist Rauschen relativ klein
        y[i] = clamp01(v);
      }
    }
    return res;
  }
});

// ---------- Caelum: Galaxienschutz ----------
// Das Netz hält kompakte, helle Flecken für Sterne – auch Kugel- und elliptische Galaxien (M32, M110, Kerne von
// Spiralgalaxien). Nach dem Entfernen werden die großen entfernten Flecken vermessen: Galaxien sind elliptisch, haben ein
// anderes Profil als die Sterne gleicher Helligkeit im selben Bild oder sind deutlich größer. Doppelsterne, Spike-Sterne
// und Sterne auf Nebelfetzen fallen über zerfranste oder verschobene Isophoten und Winkelstruktur heraus.
// Median-Profil in Ellipsenringen (q = Achsenverhältnis, th = Winkel der großen Achse) bis K; bei großem K Stichprobe
function aiEllProfile(src, w, h, cx, cy, K, q = 1, th = 0) {
  const st = Math.max(1, Math.floor(K / 120)), cs = Math.cos(th), sn = Math.sin(th), iq = 1 / Math.max(0.2, q);
  const kn = rsKernel(4 * K * K), kr = kn && kn.ellProfile(src, w, h, cx, cy, K, st, cs, sn, iq); if (kr) return kr;
  const cnt = new Int32Array(K + 1), xi = Math.round(cx), yi = Math.round(cy);
  const rho = (dx, dy) => { const u = dx * cs + dy * sn, v = (dy * cs - dx * sn) * iq; return Math.floor(Math.sqrt(u * u + v * v)); };
  for (let dy = -K; dy <= K; dy += st) { const y = yi + dy; if (y < 0 || y >= h) continue; for (let dx = -K; dx <= K; dx += st) { const x = xi + dx; if (x < 0 || x >= w) continue; const k = rho(x - cx, y - cy); if (k <= K) cnt[k]++; } }
  const off = new Int32Array(K + 2); for (let k = 0; k <= K; k++) off[k + 1] = off[k] + cnt[k];
  const pos = off.slice(), buf = new Float32Array(off[K + 1]);
  for (let dy = -K; dy <= K; dy += st) { const y = yi + dy; if (y < 0 || y >= h) continue; for (let dx = -K; dx <= K; dx += st) { const x = xi + dx; if (x < 0 || x >= w) continue; const k = rho(x - cx, y - cy); if (k <= K) buf[pos[k]++] = src[y * w + x]; } }
  const P = new Float32Array(K + 1);
  for (let k = 0; k <= K; k++) { const c = cnt[k]; P[k] = c ? quickselect(buf.subarray(off[k], off[k] + c), c, c >> 1) : (k ? P[k - 1] : 0); }
  return P;
}
function aiProfRadius(P, base, level) { // erster Radius (interpoliert), an dem P − base unter level fällt
  for (let k = 1; k < P.length; k++) { const b = P[k] - base; if (b < level) { const a = P[k - 1] - base; return k - 1 + (a - level) / Math.max(1e-12, a - b); } }
  return P.length - 1;
}
// Form auf dem entfernten Anteil R (frei vom Hintergrund): Elliptizität und Winkel aus zweiten Momenten bis r25,
// Winkelstruktur auf Kreisen zwischen r50 und r10 (Oberwellen m = 3…24 ≈ Spikes, Knoten, Ränder)
function aiShapeR(R, Rs, w, h, cx, cy, ampR, r25, r50, r10) {
  let sw = 0, sxx = 0, syy = 0, sxy = 0; const RR = Math.max(2, r25), Ri = Math.ceil(RR), xi = Math.round(cx), yi = Math.round(cy);
  for (let dy = -Ri; dy <= Ri; dy++) for (let dx = -Ri; dx <= Ri; dx++) {
    const x = xi + dx, y = yi + dy; if (x < 0 || y < 0 || x >= w || y >= h || dx * dx + dy * dy > RR * RR) continue;
    const v = Math.min(ampR, Math.max(0, R[y * w + x])), ex = x - cx, ey = y - cy; sw += v; sxx += v * ex * ex; syy += v * ey * ey; sxy += v * ex * ey;
  }
  if (!(sw > 0)) return { ell: 0, th: 0, hf: 0 };
  const a = sxx / sw, b = syy / sw, c = sxy / sw, t = (a + b) / 2, d = Math.sqrt(Math.max(0, (a - b) * (a - b) / 4 + c * c));
  const ell = 1 - Math.sqrt(Math.max(0, t - d) / Math.max(1e-12, t + d)), th = 0.5 * Math.atan2(2 * c, a - b);
  let hf = 0; const NB = 96, ang = new Float32Array(NB);
  for (const rr of [r50, 0.5 * (r50 + r10), r10]) {
    if (rr < 3) continue;
    for (let q = 0; q < NB; q++) {
      const t2 = 2 * Math.PI * q / NB, x = cx + rr * Math.cos(t2), y = cy + rr * Math.sin(t2), x0 = Math.floor(x), y0 = Math.floor(y);
      if (x0 < 0 || y0 < 0 || x0 >= w - 1 || y0 >= h - 1) { ang[q] = 0; continue; }
      const fx = x - x0, fy = y - y0, k = y0 * w + x0; ang[q] = (Rs[k] * (1 - fx) + Rs[k + 1] * fx) * (1 - fy) + (Rs[k + w] * (1 - fx) + Rs[k + w + 1] * fx) * fy;
    }
    let mean = 0; for (let q = 0; q < NB; q++) mean += ang[q] / NB; if (mean <= 0) continue;
    let pw = 0; for (let m = 3; m <= 24; m++) { let re = 0, im = 0; for (let q = 0; q < NB; q++) { const t2 = 2 * Math.PI * m * q / NB; re += ang[q] * Math.cos(t2); im += ang[q] * Math.sin(t2); } pw += (re * re + im * im) / (NB * NB / 4); }
    hf = Math.max(hf, pw / (mean * mean));
  }
  return { ell, th, hf: Math.sqrt(hf) };
}
// Isophote von L (über dem Grund): zusammenhängende Fläche um die Mitte über level. Galaxie = gefüllte, zentrierte
// Ellipsen; Spike-Stern, Doppelstern oder Stern mit Nebelfetzen = ausgefranste, zerfallene oder verschobene Flächen.
function aiIsophote(L, w, h, cx, cy, base, level, Rmax) {
  const xi = Math.round(cx), yi = Math.round(cy), Ri = Math.ceil(Rmax), side = 2 * Ri + 1, seen = new Uint8Array(side * side), st = [];
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h && L[y * w + x] - base > level;
  let sx = xi, sy = yi, bv = -Infinity; // Start: hellster Punkt in 2 px um die Mitte
  for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const x = xi + dx, y = yi + dy; if (x >= 0 && y >= 0 && x < w && y < h && L[y * w + x] > bv) { bv = L[y * w + x]; sx = x; sy = y; } }
  if (!inside(sx, sy) || Math.abs(sx - xi) > Ri || Math.abs(sy - yi) > Ri) return null;
  let n = 0, mx = 0, my = 0, mxx = 0, myy = 0, mxy = 0, edge = false;
  st.push(sx, sy); seen[(sy - yi + Ri) * side + sx - xi + Ri] = 1;
  while (st.length) {
    const y = st.pop(), x = st.pop(), dx = x - cx, dy = y - cy; n++; mx += dx; my += dy; mxx += dx * dx; myy += dy * dy; mxy += dx * dy;
    for (let a = 0; a < 4; a++) {
      const X = x + (a === 0 ? 1 : a === 1 ? -1 : 0), Y = y + (a === 2 ? 1 : a === 3 ? -1 : 0), u = X - xi + Ri, v = Y - yi + Ri;
      if (u < 0 || v < 0 || u >= side || v >= side) { edge = true; continue; }
      const q = v * side + u; if (seen[q] || !inside(X, Y)) continue; seen[q] = 1; st.push(X, Y);
    }
  }
  mx /= n; my /= n; const a = mxx / n - mx * mx, b = myy / n - my * my, c = mxy / n - mx * my, t = (a + b) / 2, d = Math.sqrt(Math.max(0, (a - b) * (a - b) / 4 + c * c));
  const l1 = Math.max(1e-6, t + d), l2 = Math.max(1e-6, t - d);
  return { n, fill: Math.min(2, n / (4 * Math.PI * Math.sqrt(l1 * l2))), ell: 1 - Math.sqrt(l2 / l1), x: cx + mx, y: cy + my, r: Math.sqrt(n / Math.PI), edge };
}
// Enger Doppelstern: zwei getrennte Maxima (dazwischen eine Senke) innerhalb von rad um die Mitte, beide über 30 % der
// Höhe – das Netz-Residuum und der geglättete Fleck zeigen dann nur ein Maximum.
function aiTwoPeaks(Ls, w, h, cx, cy, rad, base, amp) {
  const pk = [], Ri = Math.ceil(rad), x0 = Math.round(cx), y0 = Math.round(cy);
  for (let y = Math.max(1, y0 - Ri); y <= Math.min(h - 2, y0 + Ri); y++) for (let x = Math.max(1, x0 - Ri); x <= Math.min(w - 2, x0 + Ri); x++) {
    if (Math.hypot(x - cx, y - cy) > rad) continue;
    const i = y * w + x, v = Ls[i]; if (v - base < 0.3 * amp) continue;
    let mx = true; for (let dy = -1; dy <= 1 && mx; dy++) for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && Ls[i + dy * w + dx] >= v) { mx = false; break; }
    if (mx) pk.push([x, y, v - base]);
  }
  for (let a = 0; a < pk.length; a++) for (let b = a + 1; b < pk.length; b++) {
    const [x1, y1, v1] = pk[a], [x2, y2, v2] = pk[b], d = Math.hypot(x2 - x1, y2 - y1); if (d < 2) continue;
    let lo = Infinity; const m = Math.ceil(2 * d);
    for (let k = 1; k < m; k++) { const t = k / m, x = x1 + t * (x2 - x1), y = y1 + t * (y2 - y1), xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, j = yi * w + xi;
      lo = Math.min(lo, (Ls[j] * (1 - fx) + Ls[j + 1] * fx) * (1 - fy) + (Ls[j + w] * (1 - fx) + Ls[j + w + 1] * fx) * fy - base); }
    if (lo <= 0.8 * Math.min(v1, v2)) return true;
  }
  return false;
}
// Sockel unter kompakten Quellen: Öffnung des sternlosen Bildes (entfernt übrige Sterne) und Glättung, bei großen Bildern
// verkleinert. Ein Galaxienkern sitzt genau auf dem Maximum eines ausgedehnten, hellen Sockels (Bulge) – ein Stern auf
// einer Galaxie oder einem Nebel liegt daneben, ein Stern auf dunklem Himmel hat keinen Sockel; der Halo heller Sterne
// zählt nicht (das Netz entfernt ihn mit dem Stern).
function aiPedestal(L, w, h, ro) {
  const f = Math.max(1, Math.round(Math.sqrt(w * h / 2.5e6))), gw = Math.max(1, Math.floor(w / f)), gh = Math.max(1, Math.floor(h / f));
  const S = f > 1 ? resampleAreaCh(L, w, h, gw, gh) : L, r = Math.max(2, Math.round(ro / f));
  const G = gaussBlur(morphFilter(morphFilter(S, gw, gh, false, 'circle', r), gw, gh, true, 'circle', r), gw, gh, Math.max(1, r / 2));
  return { G, f, gw, gh, r };
}
// Vermisst die vom Netz entfernten Quellen (R = L − Ly) und gibt die als Galaxie oder Galaxienkern erkannten zurück.
// L = Luminanz des Originals, Ly = Luminanz des sternlosen Bildes, noise = σ von L.
// Kandidaten sind lokale Maxima des entfernten Anteils – so werden auch Galaxien vermessen, deren entfernte Fläche mit
// Sternen oder Nebelfasern zusammenhängt (z. B. M82). Klassen: E elliptisch, C Kern mit weitem Halo, S größer als Sterne
// gleicher Helligkeit, B große, unregelmäßige Galaxie, N Kern auf dem Maximum eines Bulges (z. B. M31).
function aiFindGalaxies(L, Ly, w, h, noise, maxN = 2500) {
  const n = w * h, R = new Float32Array(n); for (let i = 0; i < n; i++) R[i] = L[i] - Ly[i];
  const Rs = gaussBlur(R, w, h, 1.5), thr = 4 * noise, pk = [];
  for (let y = 2; y < h - 2; y++) for (let x = 2; x < w - 2; x++) {
    const i = y * w + x, v = Rs[i]; if (v <= thr) continue;
    let mx = true;
    for (let dy = -2; dy <= 2 && mx; dy++) for (let dx = -2; dx <= 2; dx++) { const o = dy * w + dx; if (!o) continue; const u = Rs[i + o]; if (u > v || (u === v && o < 0)) { mx = false; break; } }
    if (mx) pk.push(i);
  }
  pk.sort((a, b) => Rs[b] - Rs[a]); if (pk.length > maxN) pk.length = maxN;
  const src = [];
  for (const i of pk) {
    const px = i % w, py = (i - px) / w; let sw = 0, sx = 0, sy = 0;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const v = Math.max(0, Rs[i + dy * w + dx] - 0.5 * Rs[i]); sw += v; sx += v * dx; sy += v * dy; }
    const cx = px + (sw > 0 ? sx / sw : 0), cy = py + (sw > 0 ? sy / sw : 0);
    let K = 12, PR; // Reichweite des Entfernten: verdoppeln, bis das Ring-Median-Profil abgefallen ist
    for (;;) { PR = aiEllProfile(R, w, h, cx, cy, K); if (K >= 320 || PR[K] < 0.06 * PR[0]) break; K = Math.min(320, 2 * K); }
    const ampR = PR[0]; if (!(ampR > 6 * noise)) continue;
    const s50 = aiProfRadius(PR, 0, 0.5 * ampR), s25 = aiProfRadius(PR, 0, 0.25 * ampR), s10 = aiProfRadius(PR, 0, 0.1 * ampR);
    const KL = Math.min(320, Math.max(12, Math.ceil(3 * s10) + 4)), P = aiEllProfile(L, w, h, cx, cy, KL), base = P[KL], amp = P[0] - base;
    const r50 = aiProfRadius(P, base, 0.5 * amp), r10 = aiProfRadius(P, base, 0.1 * amp), r3 = aiProfRadius(P, base, 0.03 * amp);
    const sh = aiShapeR(R, Rs, w, h, cx, cy, ampR, s25, s50, s10);
    const iso = amp > 0 ? [0.5, 0.25, 0.1].map(f => aiIsophote(L, w, h, cx, cy, base, f * amp, Math.min(KL, 3 * Math.max(r10, 4)))) : [null, null, null];
    for (const q of iso) if (q) q.off = iso[0] ? Math.hypot(q.x - iso[0].x, q.y - iso[0].y) / Math.max(1, q.r) : 1;
    src.push({ cx, cy, amp, ampR, snr: amp / noise, peak: P[0], base, r50, r10, r3, s50, s25, s10, ell: sh.ell, th: sh.th, hf: sh.hf, iso });
  }
  // Nebenmaxima im Bereich einer helleren Quelle (Spikes, Halo-Knoten, Begleiter) sind keine eigenen Objekte
  src.sort((a, b) => b.ampR - a.ampR);
  for (let a = 0; a < src.length; a++) { const s = src[a]; if (s.cov) continue; for (let b = a + 1; b < src.length; b++) { const t = src[b]; if (!t.cov && t.ampR < 0.6 * s.ampR && Math.hypot(t.cx - s.cx, t.cy - s.cy) < Math.max(2.5, s.s10)) { t.cov = true; t.by = s; } } }
  // Vergleichswerte der Sterne im selben Bild: Form (Nachführfehler, Optik), Größe und Sättigungsniveau
  const pct = (arr, f) => { if (!arr.length) return NaN; const a = Float64Array.from(arr).sort(); return a[Math.min(a.length - 1, Math.floor(f * (a.length - 1)))]; };
  const top = src.filter(s => !s.cov), bright = top.filter(s => s.snr >= 30 && s.hf < 1.5 && s.amp > 0), cmp = bright.filter(s => s.s10 < 15).length >= 5 ? bright.filter(s => s.s10 < 15) : bright;
  const eS = cmp.length ? pct(cmp.map(s => s.ell), 0.5) : 0, r10t = cmp.length ? pct(cmp.map(s => s.r10), 0.5) : 3, r50t = cmp.length ? pct(cmp.map(s => s.r50), 0.5) : 1.5;
  const satP = cmp.length ? pct(cmp.map(s => s.peak), 0.9) : 1;
  let c2 = 0, s2 = 0; for (const s of cmp) { c2 += s.ell * Math.cos(2 * s.th); s2 += s.ell * Math.sin(2 * s.th); } const thS = 0.5 * Math.atan2(s2, c2); // Vorzugsrichtung länglicher Sterne
  const angOff = th => { let d = Math.abs(th - thS) % Math.PI; return Math.min(d, Math.PI - d); };
  const Ls = gaussBlur(L, w, h, 0.7), ped = aiPedestal(Ly, w, h, Math.max(3, Math.min(10, Math.round(2.5 * r10t)))), G = ped.G, gw = ped.gw, gh = ped.gh, gf = ped.f;
  const nucleus = s => { // true: s ist ein Galaxienkern (s.rg50 = Halbwertsradius des Sockels)
    if (!(s.ampR >= 6 * noise && s.s10 < 6 * r10t)) return false;
    let gx = Math.min(gw - 1, Math.max(0, Math.round(s.cx / gf))), gy = Math.min(gh - 1, Math.max(0, Math.round(s.cy / gf)));
    for (let it = 0; it < 6 * ped.r + 8; it++) { // Aufstieg zum Maximum des Sockels
      let bx = gx, by = gy, bv = G[gy * gw + gx];
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = gx + dx, y = gy + dy; if (x >= 0 && y >= 0 && x < gw && y < gh && G[y * gw + x] > bv) { bv = G[y * gw + x]; bx = x; by = y; } }
      if (bx === gx && by === gy) break; gx = bx; gy = by;
    }
    const d = Math.hypot(gx * gf + 0.5 * (gf - 1) - s.cx, gy * gf + 0.5 * (gf - 1) - s.cy);
    if (d > Math.max(2.5, 0.6 * ped.r * gf)) return false;
    const Kg = Math.min(320, Math.ceil(16 * ped.r)), Pg = aiEllProfile(G, gw, gh, gx, gy, Kg), prom = Pg[0] - Pg[Kg];
    if (!(prom >= 20 * noise)) return false;
    const rg50 = gf * aiProfRadius(Pg, Pg[Kg], 0.5 * prom), iG = aiIsophote(G, gw, gh, gx, gy, Pg[Kg], 0.5 * prom, Kg);
    // Sockel hell gegenüber der Quelle – oder (spitzer Bulge, dessen Mitte die Öffnung abschneidet) etwas schwächer,
    // aber das Licht um die Quelle läuft viel weiter aus als bei Sternen (ein Stern auf einem Nebelknoten fällt steil ab)
    const ratio = prom / Math.max(1e-6, s.peak - Pg[Kg]);
    if (!(ratio >= 0.35 || (ratio >= 0.15 && s.r10 >= 2.5 * r10t && s.r3 >= 4 * r10t))) return false;
    if (!(rg50 >= Math.max(4 * r10t, 2 * ped.r * gf, 2 * s.s10) && iG && !iG.edge && iG.fill >= 0.8)) return false;
    s.rg50 = rg50; return true;
  };
  const gals = [], found = new Set();
  for (const s of src) {
    if (!(s.amp > 0)) continue;
    // von einer helleren Quelle überdeckt: nur als Kern prüfen – und nur, wenn diese nicht schon als Galaxie gilt
    // (sonst bliebe ein Kern ungeschützt, dessen Bulge das Netz als breiten Fleck mit anderem Maximum entfernt hat)
    if (s.cov) { if (!found.has(s.by) && nucleus(s)) gals.push({ ...s, rx: Math.round(s.cx), ry: Math.round(s.cy), why: 'N' }); continue; }
    const A = s.amp, like = top.filter(q => q !== s && q.amp >= 0.6 * A && q.amp <= 1.6 * A && q.ell < 0.1 && q.snr >= 15);
    const sa = like.length >= 8 ? s.r10 / pct(like.map(q => q.r10), 0.75) : 0, sa50 = like.length >= 8 ? s.r50 / Math.max(0.5, pct(like.map(q => q.r50), 0.75)) : 0;
    const [i50, i25, i10] = s.iso, cc = s.r10 / Math.max(0.5, s.r50), big = s.s50 >= 3 * Math.max(1, r50t) && s.s10 >= 2.5 * r10t;
    const unsat = s.peak < 0.85 * satP;
    const isoOk = i50 && i25 && i10 && i50.fill >= 0.8 && i25.fill >= 0.8 && i10.fill >= (big ? 0.5 : 0.7) && i25.off <= (big ? 0.4 : 0.2) && i10.off <= (big ? 1 : 0.75);
    // Doppel- und Mehrfachsterne: eine weitere helle Quelle im Fleck (bei großen Galaxien sind das Vordergrundsterne)
    const multi = !big && (src.some(t => t !== s && t.amp >= 0.25 * A && Math.hypot(t.cx - s.cx, t.cy - s.cy) >= 1.5 && Math.hypot(t.cx - s.cx, t.cy - s.cy) < 1.5 * Math.max(3, s.r10))
      || aiTwoPeaks(Ls, w, h, s.cx, s.cy, Math.max(2.5, 1.5 * s.s50 + 1), s.base, A));
    let why = '';
    if (isoOk && s.snr >= 20 && s.s10 >= Math.max(6, 2 * r10t) && !multi) {
      // E: deutlich elliptischer als die Sterne, auch in den Isophoten (Spikes strecken nur den entfernten Fleck)
      if (s.hf <= (s.r50 < 15 ? 0.5 : s.r50 < 40 ? 0.65 : 0.8) && s.ell >= Math.max(0.08, eS + 0.05, 2.5 * eS) && i25.ell >= 0.5 * s.ell && i50.ell >= 0.35 * s.ell
        && Math.max(i50.ell, i25.ell) >= 0.8 * s.ell && (eS < 0.08 || s.ell >= eS + 0.15 || angOff(s.th) > 0.45)) why += 'E';
      // C: Kern mit weit auslaufendem Halo (Sérsic-Profil), ungesättigt, ohne Spikes und mit breiterem Kern als die Sterne
      if (s.hf <= 0.3 && cc >= 2.8 && s.r3 / Math.max(0.5, s.r10) >= 1.7 && unsat && s.s10 >= 2.5 * r10t && (like.length >= 8 ? sa50 >= 1.6 : s.r50 >= 2 * r50t)) why += 'C';
      // S: viel größer als die Sterne gleicher Helligkeit (nur ungesättigt aussagekräftig)
      if (s.hf <= 0.5 && sa >= 3 && cc >= 2.4 && unsat) why += 'S';
    }
    // kleine Hintergrundgalaxien: schwächer und nur wenig größer als Sterne, aber länglich oder breiter als Sterne gleicher Helligkeit
    s.sa = sa; s.sa50 = sa50;
    // (Größenmaße sind bei schwachen Quellen verrauscht: mindestens 20 σ bzw. 30 σ und Halbwertsradius deutlich über dem der Sterne)
    if (!why && isoOk && !multi && s.snr >= 20 && s.s10 >= 1.2 * r10t && s.s50 >= 1.5 * Math.max(1.2, r50t) && s.hf <= 0.6 && unsat) {
      // zwei verschmolzene Sterne sind ebenfalls länglich – aber innen am längsten gestreckt (außen rundet der Halo ab),
      // eine Galaxie bleibt nach außen gleich elliptisch oder wird es mehr (Scheibe); die kurze Achse ist breiter als ein Stern
      const e2 = 0.5 * (i50.ell + i25.ell), minor = Math.sqrt(i50.n / Math.PI * (1 - i50.ell)), rS = like.length >= 8 ? pct(like.map(q => q.r50), 0.5) : r50t;
      if (e2 >= Math.max(0.25, eS + 0.15) && s.ell >= Math.max(0.1, eS + 0.08) && (eS < 0.08 || angOff(s.th) > 0.45 || e2 >= eS + 0.3)
        && i10.ell >= 0.85 * i50.ell && minor >= 1.3 * rS) why += 'e';
      if (s.snr >= 30 && sa >= 1.8 && sa50 >= 1.5) why += 's';
    }
    // B: große Galaxie mit unregelmäßigem Rand (Staub, Sternentstehung) – Kern viel breiter als jeder Sternkern, länglich
    // oder (ungesättigt) deutlich breiter als Sterne gleicher Helligkeit; gesättigte runde Sterne bleiben ausgeschlossen
    if (!why && big && s.snr >= 20 && s.hf <= 0.9 && i50 && i50.fill >= 0.7 && i50.off === 0
      && ((i50.ell >= Math.max(0.3, eS + 0.2) && i25 && i25.ell >= 0.15) || (unsat && sa50 >= 2))) why += 'B';
    // N: Galaxienkern – kompakte Quelle genau auf dem Maximum eines ausgedehnten, hellen Sockels
    if (!why && nucleus(s)) why = 'N';
    if (!why) continue;
    // Mitte für die Wiederherstellung aus dem Original: hellster Punkt (3×3-Mittel) nahe dem Schwerpunkt des Entfernten
    const rr = Math.max(2, Math.min(10, 0.5 * s.s50 + 2)), Ri = Math.ceil(rr), x0 = Math.round(s.cx), y0 = Math.round(s.cy);
    let bx = x0, by = y0, bv = -Infinity;
    for (let dy = -Ri; dy <= Ri; dy++) for (let dx = -Ri; dx <= Ri; dx++) {
      const x = x0 + dx, y = y0 + dy; if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1 || dx * dx + dy * dy > rr * rr) continue;
      let v = 0; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) v += L[(y + j) * w + x + k];
      if (v > bv) { bv = v; bx = x; by = y; }
    }
    gals.push({ ...s, rx: bx, ry: by, why }); found.add(s);
  }
  // dieselbe Galaxie über mehrere Maxima (Knoten, Staubband): nur die größte Messung behalten
  gals.sort((a, b) => b.s50 - a.s50);
  const out = [];
  for (const g of gals) if (g.why === 'N' || !out.some(o => o.why !== 'N' && Math.hypot(o.rx - g.rx, o.ry - g.ry) < Math.max(3, o.s50))) out.push(g);
  return { R, gals: out, starR: r10t, cand: src };
}
// Holt erkannte Galaxien zurück: Ziel ist das elliptische Median-Profil des entfernten Anteils (Vordergrundsterne auf
// der Galaxie liegen darüber und bleiben entfernt) plus breite Strukturen (Öffnung, z. B. Spiralarme), höchstens R.
// Pro Kanal wird der Anteil f = Rziel/R des Entfernten zurückgegeben – die Farbe der Galaxie bleibt erhalten.
// keep (optional): Scheiben heller Sterne (aiBrightStarDiscs) – dort nichts zurückholen, außer innerhalb der
// Schutzfläche prot der Galaxien (aiGalaxyMask).
function aiRestoreGalaxies(img, res, nc, R, gals, noise, w, h, starR = 3, keep = null, prot = null) {
  const n = w * h, F = new Float32Array(n);
  let open = null;
  for (const g of gals) {
    if (g.why === 'N') { // Galaxienkern: im Kernbereich alles Entfernte zurück; Sterne auf dem Bulge bleiben entfernt
      const rN = Math.max(3, 1.5 * g.s10), Ri = Math.ceil(rN + 2), x0 = Math.round(g.cx), y0 = Math.round(g.cy);
      for (let y = Math.max(0, y0 - Ri); y <= Math.min(h - 1, y0 + Ri); y++) for (let x = Math.max(0, x0 - Ri); x <= Math.min(w - 1, x0 + Ri); x++) {
        const f = clamp01((rN + 1.5 - Math.hypot(x - g.cx, y - g.cy)) / 1.5), i = y * w + x; if (f > F[i]) F[i] = f;
      }
      continue;
    }
    const q = Math.max(0.3, 1 - g.ell), th = g.th, cs = Math.cos(th), sn = Math.sin(th);
    // Reichweite: bis das Ring-Median-Profil des Entfernten auf ≈ 0 fällt (das Netz trägt um helle Flecken oft einen
    // breiten, flachen Sockel mit ab – ohne ihn bliebe um die Galaxie ein dunkler Hof)
    const gx = g.rx, gy = g.ry, K = Math.min(800, Math.max(24, Math.ceil(6 * g.s10 / Math.sqrt(q)) + 16, Math.ceil(2 * g.r3 / Math.sqrt(q)) + 8)), P = aiEllProfile(R, w, h, gx, gy, K, q, th);
    let end = K; for (let k = 2, run = 0; k <= K; k++) { run = P[k] < 0.3 * noise ? run + 1 : 0; if (run >= 3) { end = k - 2; break; } }
    // auf Nebel- oder IFN-Feldern fällt das Profil nie ganz ab – höchstens etwa dreimal der 10-%-Radius
    end = Math.min(end, Math.ceil(3 * g.s10 / Math.sqrt(q)) + 8);
    const lim = 1.15 * end + 3, Ri = Math.ceil(lim), coreR = Math.min(g.s50, 2 * starR + 2);
    if (!open) { const ro = Math.max(3, Math.min(8, Math.round(1.5 * starR))); open = morphFilter(morphFilter(R, w, h, false, 'circle', ro), w, h, true, 'circle', ro); } // breite Strukturen ohne Sterne
    for (let y = Math.max(0, gy - Ri); y <= Math.min(h - 1, gy + Ri); y++) for (let x = Math.max(0, gx - Ri); x <= Math.min(w - 1, gx + Ri); x++) {
      const dx = x - gx, dy = y - gy, u = dx * cs + dy * sn, v = (dy * cs - dx * sn) / q, rho = Math.sqrt(u * u + v * v);
      if (rho >= lim) continue;
      const i = y * w + x, r = R[i]; if (!(r > noise)) continue;
      const k0 = Math.min(K - 1, Math.floor(rho)), fr = Math.min(1, rho - k0), m = Math.max(0, P[k0] * (1 - fr) + P[k0 + 1] * fr);
      // im innersten Kern (wenige Sternradien) alles zurück – dort ist das Entfernte der Galaxienkern; außen Modell + breite Strukturen
      const core = clamp01((1.5 * coreR - rho) / Math.max(1, 0.5 * coreR));
      // Öffnung + kleine Toleranz: glatte Bereiche kommen ganz zurück, nur kompakte Spitzen (Vordergrundsterne) nicht
      const tgt = Math.min(r, Math.max(core * r, 1.3 * m + 2 * noise, open[i] + 2 * noise + 0.06 * open[i]));
      const wt = clamp01((lim - rho) / (0.15 * end + 3)), f = wt * tgt / r;
      if (f > F[i]) F[i] = f;
    }
  }
  if (keep) for (let i = 0; i < n; i++) if (keep[i] > 0) F[i] *= 1 - keep[i] * (prot ? 1 - prot[i] : 1);
  for (let c = 0; c < nc; c++) { const x = img.ch[c], y = res.ch[c]; for (let i = 0; i < n; i++) if (F[i] > 0) y[i] += F[i] * (x[i] - y[i]); }
  return F;
}

// Schutzfläche der erkannten Galaxien und Kerne (für die verkleinerten Durchgänge): Kreis bis etwa zum 10-%-Radius und
// – mit R (vom Netz entfernter Anteil) – die zusammenhängende entfernte Fläche der Galaxie über 10 % ihrer Höhe (lange,
// schmale Galaxien wie M82 ragen weit aus dem Kreis heraus), um 3 px erweitert.
function aiGalaxyMask(gals, w, h, R = null) {
  const n = w * h, M = new Float32Array(n), Rs = R ? gaussBlur(R, w, h, 1.5) : null, reg = R ? new Uint8Array(n) : null;
  for (const g of gals) {
    const r = g.why === 'N' ? 1.5 * g.s10 + 3 : 1.3 * Math.max(g.s10, g.r10) + 3, Ri = Math.ceil(r + 3), x0 = Math.round(g.cx), y0 = Math.round(g.cy);
    for (let y = Math.max(0, y0 - Ri); y <= Math.min(h - 1, y0 + Ri); y++) for (let x = Math.max(0, x0 - Ri); x <= Math.min(w - 1, x0 + Ri); x++) {
      const v = clamp01((r + 3 - Math.hypot(x - g.cx, y - g.cy)) / 3), i = y * w + x; if (v > M[i]) M[i] = v;
    }
    if (!Rs || g.why === 'N' || x0 < 0 || y0 < 0 || x0 >= w || y0 >= h) continue;
    const lev = 0.1 * g.ampR, Rmax = 3 * g.s10 + 8, st = [y0 * w + x0];
    if (!(Rs[st[0]] > lev)) continue;
    reg[st[0]] = 1;
    while (st.length) {
      const i = st.pop(), x = i % w, y = (i - x) / w;
      for (let a = 0; a < 4; a++) {
        const X = x + (a === 0 ? 1 : a === 1 ? -1 : 0), Y = y + (a === 2 ? 1 : a === 3 ? -1 : 0);
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const j = Y * w + X; if (reg[j] || !(Rs[j] > lev) || Math.hypot(X - g.cx, Y - g.cy) > Rmax) continue;
        reg[j] = 1; st.push(j);
      }
    }
  }
  if (reg) {
    const D = gaussBlur(morphFilter(reg, w, h, true, 'circle', 3), w, h, 1.5);
    for (let i = 0; i < n; i++) if (D[i] > M[i]) M[i] = Math.min(1, D[i]);
  }
  return M;
}
// Sternbereich für die Reparatur: wo das Netz mehr als 3σ entfernt hat. Große zusammenhängende Flächen (das Netz senkt
// z. B. einen ganzen hellen Galaxienkern leicht ab) zählen nur mit ihrem kompakten Anteil (Top-Hat) – sonst gäbe es dort
// keinen Rand, von dem aus Löcher unter entfernten Sternen und Kernen aufgefüllt werden können („Sternschatten“).
function aiStarRegion(img, res, nc, st, w, h, starR = 3) {
  const n = w * h, M = new Uint8Array(n);
  for (let c = 0; c < nc; c++) { const x = img.ch[c], y = res.ch[c], s = st[c].sq; for (let i = 0; i < n; i++) if (x[i] - y[i] > 3 * s) M[i] = 1; }
  const amax = Math.max(2000, Math.PI * (12 * starR) ** 2), lab = new Int32Array(n), sizes = [0]; let stack = new Int32Array(4096);
  for (let i = 0; i < n; i++) if (M[i] && !lab[i]) {
    const id = sizes.length; let sp = 0, cnt = 0; stack[sp++] = i; lab[i] = id;
    while (sp) {
      const j = stack[--sp], x = j % w, y = (j - x) / w; cnt++;
      for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; for (let dx = -1; dx <= 1; dx++) { const xx = x + dx; if (xx < 0 || xx >= w) continue; const k = yy * w + xx; if (M[k] && !lab[k]) { lab[k] = id; if (sp >= stack.length) { const t = new Int32Array(stack.length * 2); t.set(stack); stack = t; } stack[sp++] = k; } } }
    }
    sizes.push(cnt);
  }
  const out = new Float32Array(n); let broad = false;
  for (let i = 0; i < n; i++) if (lab[i]) { if (sizes[lab[i]] <= amax) out[i] = 1; else broad = true; }
  if (broad) {
    const Lx = luminanceOf(img), Ly = luminanceOf(res), Rl = new Float32Array(n); for (let i = 0; i < n; i++) Rl[i] = Lx[i] - Ly[i];
    const ro = Math.max(3, Math.min(10, Math.round(2.5 * starR))), op = morphFilter(morphFilter(Rl, w, h, false, 'circle', ro), w, h, true, 'circle', ro);
    const sL = Math.max(1e-6, Math.min(...st.slice(0, nc).map(q => q.sq)));
    for (let i = 0; i < n; i++) if (lab[i] && sizes[lab[i]] > amax && Rl[i] - op[i] > 3 * sL) out[i] = 1;
  }
  return out;
}

// ---------- Caelum ----------
defProc({
  id: 'Caelum', cat: 'ai', short: 'CL',
  desc: 'KI-Sternentfernung mit einem eigenen neuronalen Netz von Sidera. Trainiert auf echten Hintergründen (Nebel, Galaxien) mit echten Sternprofilen aus 2MASS, Spitzer, WISE und DSS sowie simulierten Sternen; im KI-Labor mit eigenen Bildpaaren weiter trainierbar. Ersetzt das Bild durch die sternlose Version und kann ein Nur-Sterne-Bild erzeugen.',
  params: [pBool('stars', 'Nur-Sterne-Bild erzeugen', true), pSel('starsMode', 'Sternbild berechnen per', 'auto', [['auto', 'Automatisch (gestreckt → Unscreen)'], ['subtract', 'Subtraktion (linear)'], ['unscreen', 'Unscreen (für Screen-Rekombination)']], { when: p => p.stars }),
    pBool('bigStars', 'Große Sterne gründlicher entfernen (2. Durchgang)', true),
    pBool('galaxies', 'Galaxien schützen (nicht als Sterne entfernen)', true),
    pBool('repair', 'Dunkle Reste heller Sterne auffüllen', true), pBool('noiseFill', 'Rauschen in entfernten Bereichen ergänzen', true), pModel('star')],
  async run(img, p, ctx) {
    const big = p.bigStars && Math.min(img.w, img.h) >= 192;
    const { res, rec, st } = await aiApply3('star', img, p, ctx.job.sub(0, big ? 0.72 : 0.9), 'Caelum');
    aiNoteModel(ctx, rec, 'Caelum');
    const n = img.n, nc = Math.min(3, img.nc), w = img.w, h = img.h;
    // Galaxienschutz: Erkennung auf dem Hauptdurchgang (dafür abgestimmt), Wiederherstellung nach den Zusatzdurchgängen
    let gal = null;
    if (p.galaxies) {
      await ctx.job.step(big ? 0.72 : 0.9, 'Galaxien prüfen');
      const L = luminanceOf(img), sg = Math.max(1e-6, aiNorm(L, w, h).sq), f = aiFindGalaxies(L, luminanceOf(res), w, h, sg);
      gal = { L, noise: sg, gals: f.gals, starR: f.starR, protect: aiGalaxyMask(f.gals, w, h, f.R) };
    }
    if (big) { // verkleinerte Durchgänge (1/2, 1/4): große Sterne samt Halo und Spikes erscheinen kleiner und werden vollständiger erfasst
      let touched = 0;
      const Lum = luminanceOf(img), Ly = luminanceOf(res), rem = new Float32Array(n);
      for (let i = 0; i < n; i++) rem[i] = Lum[i] - Ly[i];
      const disc = aiBrightStarDiscs(Lum, w, h, Math.max(1e-6, aiNorm(Lum, w, h).sq), 64, rem, Ly, gal && gal.protect);
      if (gal) gal.keep = disc.mask;
      const levels = [2, 4].filter(k => Math.min(w, h) / k >= 96);
      for (let li = 0; li < levels.length; li++) {
        const k = levels[li], w2 = Math.floor(w / k), h2 = Math.floor(h / k), half = new Img(w2, h2, img.nc);
        for (let c = 0; c < img.nc; c++) half.ch[c] = resampleAreaCh(img.ch[c], w, h, w2, h2);
        const r2 = await aiApply3('star', half, p, ctx.job.sub(0.72 + 0.18 * li / levels.length, 0.72 + 0.18 * (li + 1) / levels.length), `Caelum · große Sterne (1/${k})`);
        const starL = new Float32Array(w2 * h2);
        for (let c = 0; c < nc; c++) { const a = half.ch[c], b = r2.res.ch[c], s2 = Math.max(1e-7, r2.st[c].s, st[c].sq / k); for (let i = 0; i < starL.length; i++) { const v = (a[i] - b[i]) / s2; if (v > starL[i]) starL[i] = v; } }
        const ext = new Float32Array(w2 * h2); for (let i = 0; i < ext.length; i++) ext[i] = starL[i] > 3 ? 1 : 0;
        const area = gaussBlur(ext, w2, h2, 2.5), bigM = new Float32Array(w2 * h2);
        for (let i = 0; i < bigM.length; i++) bigM[i] = area[i] > 0.55 ? 1 : 0;
        const Mh = gaussBlur(morphFilter(bigM, w2, h2, true, 'circle', 2 + li), w2, h2, 1.5), M = aiUpsample(Mh, w2, h2, w, h);
        for (let i = 0; i < n; i++) M[i] *= disc.mask[i] * (gal ? 1 - gal.protect[i] : 1); // nur um echte, kompakte Sterne
        // Nur abziehen, was der verkleinerte Durchgang zusätzlich als Stern entfernt hat – nicht den allgemeinen Pegelunterschied
        // zwischen beiden Auflösungen (der bliebe sonst als heller oder dunkler Kreis um jeden großen Stern stehen):
        // Grundlinie der Differenz aus der Umgebung der Scheiben interpolieren und abziehen
        const out0 = new Float32Array(n); for (let i = 0; i < n; i++) out0[i] = M[i] > 0.01 ? 0 : 1;
        for (let c = 0; c < nc; c++) {
          const up = aiUpsample(r2.res.ch[c], w2, h2, w, h), y = res.ch[c], s = st[c].sq, dd = new Float32Array(n);
          for (let i = 0; i < n; i++) dd[i] = y[i] - up[i];
          const base = pushPullFill(dd, out0, w, h);
          for (let i = 0; i < n; i++) if (M[i] > 0.01) { const d = dd[i] - base[i] - s; if (d > 0) { y[i] -= M[i] * d; if (c === 0) touched++; } }
        }
      }
      ctx.log(`Caelum: verkleinerte Durchgänge (${levels.map(k => '1/' + k).join(', ')}) – ${disc.count} helle Sterne, ${(100 * touched / n).toFixed(2)} % der Fläche nachgebessert`);
    }
    if (gal && gal.gals.length) { // erkannte Galaxien mit dem endgültigen entfernten Anteil zurückholen
      const Lyf = luminanceOf(res), R = new Float32Array(n);
      for (let i = 0; i < n; i++) R[i] = gal.L[i] - Lyf[i];
      aiRestoreGalaxies(img, res, nc, R, gal.gals, gal.noise, w, h, gal.starR, gal.keep || null, gal.protect);
      ctx.log(`Caelum: ${gal.gals.length} ${gal.gals.length === 1 ? 'Galaxie' : 'Galaxien'} geschützt (x/y: ${gal.gals.slice(0, 8).map(g => g.rx + '/' + g.ry).join(', ')}${gal.gals.length > 8 ? ', …' : ''})`);
    }
    if (p.repair) { // Sterne addieren nur Licht: wo entfernt wurde, nicht unter den von außen interpolierten Hintergrund fallen
      await ctx.job.step(0.92, 'Sternbereiche prüfen');
      const R = aiStarRegion(img, res, nc, st, w, h, gal ? gal.starR : 3);
      const Rd = morphFilter(R, w, h, true, 'circle', 2), wts = new Float32Array(n);
      let cnt = 0; for (let i = 0; i < n; i++) { wts[i] = Rd[i] > 0 ? 0 : 1; cnt += Rd[i] > 0; }
      if (cnt > 0 && cnt < n) for (let c = 0; c < nc; c++) {
        const x = img.ch[c], y = res.ch[c], B = pushPullFill(y.slice(), wts, w, h); let fixed = 0;
        for (let i = 0; i < n; i++) if (Rd[i] > 0) { const f = Math.min(x[i], B[i]); if (y[i] < f) { y[i] = f; fixed++; } }
        if (c === 0) ctx.log(`Caelum: ${(100 * cnt / n).toFixed(1)} % der Fläche als Sternbereich erkannt, ${(100 * fixed / Math.max(1, cnt)).toFixed(1)} % davon angehoben`);
      }
    }
    let rnd = 987654321; const gauss = () => { let u = 0; while (!u) { rnd ^= rnd << 13; rnd ^= rnd >>> 17; rnd ^= rnd << 5; u = (rnd >>> 0) / 4294967296; } rnd ^= rnd << 13; rnd ^= rnd >>> 17; rnd ^= rnd << 5; return Math.sqrt(-2 * Math.log(u)) * Math.cos(6.283185307 * ((rnd >>> 0) / 4294967296)); };
    for (let c = 0; c < nc; c++) {
      const x = img.ch[c], y = res.ch[c], s = st[c].s, sq = st[c].sq;
      for (let i = 0; i < n; i++) {
        let v = y[i];
        if (p.noiseFill) { const d = (x[i] - v) / sq; if (d > 2) v += s * gauss() * Math.min(1, (d - 2) / 4); }
        y[i] = clamp01(v);
      }
    }
    const out = { img: res };
    if (p.stars) {
      const L = luminanceOf(img), stretched = medianOf(sampleOf(L, 2e5)) > 0.08;
      const un = p.starsMode === 'unscreen' || (p.starsMode === 'auto' && stretched);
      const sI = img.blank();
      for (let c = 0; c < img.nc; c++) {
        const x = img.ch[c], y = c < nc ? res.ch[c] : x, o = sI.ch[c];
        for (let i = 0; i < n; i++) o[i] = un ? clamp01((x[i] - y[i]) / Math.max(1e-6, 1 - y[i])) : Math.max(0, x[i] - y[i]);
      }
      out.outputs = [{ id: ctx.viewId + '_stars', img: sI }];
      ctx.log(`Caelum: Sternbild per ${un ? 'Unscreen (Rekombination: ~((~sternlos)*(~sterne)))' : 'Subtraktion (Rekombination: sternlos + sterne)'}`);
    }
    return out;
  }
});

// ---------- StarReduction: Sterne verkleinern in einem Schritt ----------
defProc({
  id: 'StarReduction', cat: 'ai', short: 'Stern−',
  desc: 'Sterne verkleinern in einem Schritt: Caelum trennt Sterne und Nebel, die Sterne werden geschrumpft (Halos stärker als Kerne) und leicht abgeschwächt und per Screen wieder eingemischt. Der Nebel selbst bleibt unverändert. Für gestreckte Bilder.',
  params: [pNum('amount', 'Verkleinern', 0.5, 0, 1, 0.01), pNum('dim', 'Abschwächen', 0.15, 0, 0.9, 0.01), pBool('stars', 'Sternbild zusätzlich ausgeben', false), pModel('star')],
  summary: p => `Verkleinern ${p.amount.toFixed(2)} · Abschwächen ${p.dim.toFixed(2)}`,
  async run(img, p, ctx) {
    const sx = await PROCS.Caelum.run(img, { ...procDefaults('Caelum'), stars: false, model: p.model }, { ...ctx, job: ctx.job.sub(0, 0.85) });
    const y = sx.img, w = img.w, h = img.h, n = w * h, a = p.amount, out = img.blank(), sI = p.stars ? img.blank() : null;
    await ctx.job.step(0.88, 'Sterne verkleinern');
    for (let c = 0; c < img.nc; c++) {
      const x = img.ch[c], yy = c < Math.min(3, img.nc) ? y.ch[c] : x, s = new Float32Array(n);
      for (let i = 0; i < n; i++) s[i] = clamp01((x[i] - yy[i]) / Math.max(1e-6, 1 - yy[i])); // Unscreen: reines Sternbild
      const er = a > 0 ? morphFilter(s, w, h, false, 'circle', a > 0.66 ? 2 : 1) : s, k = 1 + 2 * a, o = out.ch[c];
      for (let i = 0; i < n; i++) {
        const s0 = s[i], s1 = Math.max(er[i], Math.pow(s0, k)), sr = (1 - p.dim) * (s0 + a * (s1 - s0));
        o[i] = clamp01(1 - (1 - yy[i]) * (1 - sr)); if (sI) sI.ch[c][i] = sr;
      }
    }
    ctx.log(`StarReduction: Sterne verkleinert (${a.toFixed(2)}) und abgeschwächt (${p.dim.toFixed(2)})`);
    return sI ? { img: out, outputs: [{ id: ctx.viewId + '_stars', img: sI }] } : out;
  }
});

// ---------- Acies ----------
// Örtlicher Hintergrund für PSF-Messung und Stern-PSF: morphologisches Öffnen entfernt alles, was kleiner als der Kreis ist
// (Sterne), und behält Nebelstrukturen. Mit dem glatten Hintergrund allein werden in hellen Nebeln Knoten als Sterne gemessen.
function aiLocalBg(L, w, h, r = 8) { return gaussBlur(morphFilter(morphFilter(L, w, h, false, 'circle', r), w, h, true, 'circle', r), w, h, 1.5); }
// Sternebene: Bild minus örtlicher Hintergrund (+ kleiner Sockel). Sterne stehen auf flachem Grund, so dass Sternsuche,
// Größenmessung und Moffat-Fit nicht mehr Nebelpixel mitnehmen. Sättigung wird weiter am Originalbild geprüft.
function aiStarLayer(L, w, h, r = 8) { const b = aiLocalBg(L, w, h, r), o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = L[i] - b[i] + 0.02; return o; }
const aiUnsat = (L, w, q) => L[Math.round(q.y) * w + Math.round(q.x)] < 0.9;
function aiStarMask(L, w, h, fwhm) {
  const bg = backgroundMap(L, w, h, 32), noise = Math.max(1e-7, noiseSigma(L, w, h));
  const stars = detectStars(L, w, h, { sensitivity: 3, maxStars: 20000, bg, noise, minFWHM: 0.5, maxFWHM: Math.max(6, fwhm * 4), maxEcc: 0.9, border: 1 });
  const m = new Float32Array(w * h);
  for (const s of stars) {
    const r = Math.min(60, (s.fwhm || fwhm) * (1.2 + 0.25 * Math.log1p(Math.max(0, s.snr || 0) / 10)) + 1.5), R = Math.ceil(r + 2);
    for (let y = Math.max(0, Math.floor(s.y - R)); y <= Math.min(h - 1, Math.ceil(s.y + R)); y++) for (let x = Math.max(0, Math.floor(s.x - R)); x <= Math.min(w - 1, Math.ceil(s.x + R)); x++) {
      const d = hypot2(x - s.x, y - s.y), v = clamp01((r + 1 - d) / 2); if (v > m[y * w + x]) m[y * w + x] = v;
    }
  }
  return { mask: gaussBlur(m, w, h, 1), count: stars.length };
}
// ---------- PSF über das Bildfeld (Acies, PSFField) ----------
// Misst Sterne aller Helligkeiten mit Moffat-Fits (auch deutlich elliptische, wie bei Koma/Astigmatismus) und liefert die
// Mediane, ein Raster mit FWHM, Elongation und Winkel je Feld sowie auf Wunsch FWHM und Sternorte je Farbkanal.
function aiMedian(a) { if (!a.length) return NaN; const b = Float64Array.from(a).sort(); return b[b.length >> 1]; }
// Größenbereich der eigentlichen Sterne unter den Anpassungen: Nebelknoten, Galaxienkerne und Verschmelzungen sind größer als
// die Sterne und stellen in hellen Nebeln oft die Mehrheit. Dichte über log2(FWHM), Gipfel ohne deutliches Tal dazwischen
// werden zusammengelegt; die kleinste Gruppe mit genug Anpassungen (≥ 8 %, ≥ 5, Gipfel ≥ 1,05 px gegen Hotpixel) sind die
// Sterne – bis zum Tal vor der nächsten Gruppe, höchstens das Dreifache des Gipfels.
function aiCompactRange(f) {
  const n = f.length; if (n < 10) return [0, Infinity];
  const lf = f.map(v => Math.log2(v)), x0 = Math.log2(0.5), st = 0.025, nb = Math.ceil((Math.log2(40) - x0) / st) + 1, bw = 0.15, d = new Float64Array(nb);
  for (const v of lf) { const c = (v - x0) / st, r = Math.ceil(3 * bw / st); for (let b = Math.max(0, Math.floor(c - r)); b <= Math.min(nb - 1, Math.ceil(c + r)); b++) d[b] += Math.exp(-0.5 * ((x0 + b * st - v) / bw) ** 2); }
  let pk = []; for (let b = 0; b < nb; b++) if ((b === 0 || d[b] > d[b - 1]) && (b === nb - 1 || d[b] >= d[b + 1]) && d[b] > 0) pk.push(b);
  const valley = (a, b) => { let m = a; for (let k = a; k <= b; k++) if (d[k] < d[m]) m = k; return m; };
  for (let merged = true; merged && pk.length > 1;) {
    merged = false;
    for (let k = 0; k + 1 < pk.length; k++) {
      const a = pk[k], b = pk[k + 1], v = valley(a, b);
      if (d[v] > 0.6 * Math.min(d[a], d[b])) { pk.splice(d[a] >= d[b] ? k + 1 : k, 1); merged = true; break; }
    }
  }
  const need = Math.max(5, 0.08 * n);
  for (let k = 0; k < pk.length; k++) {
    const vL = k > 0 ? valley(pk[k - 1], pk[k]) : 0, vR = k + 1 < pk.length ? valley(pk[k], pk[k + 1]) : nb - 1;
    const a = x0 + vL * st, b = x0 + vR * st, cnt = lf.filter(v => v >= a && v < b).length, fp = 2 ** (x0 + pk[k] * st);
    if (cnt >= need && (fp >= 1.05 || k === pk.length - 1)) return [Math.max(k > 0 ? 2 ** a : 0, fp / 2), Math.min(k + 1 < pk.length ? 2 ** b : Infinity, 3 * fp)];
  }
  return [0, Infinity];
}
// Moffat-Anpassungen an bis zu maxN Sterne aller Helligkeiten. Gesucht und gemessen wird auf dem Bild selbst; die Sternebene
// (ohne Nebel) nur, wenn sie an einer Stichprobe viel kleinere Sterne findet (unter 60 %) – in hellen Nebeln misst man auf dem Bild
// sonst Nebelknoten – oder das Bild kaum Sterne liefert. In Sternfeldern findet die Ebene zusätzlich viele schwache,
// ausgedehnte Objekte; dort bleibt die Messung wie bisher auf dem Bild.
function aiStarFits(L, w, h, maxN, maxEcc) {
  const src = [L, aiStarLayer(L, w, h)].map(Lm => ({ Lm, st: detectStars(Lm, w, h, { sensitivity: 5, maxStars: 6000, maxEcc }).filter(q => !q.sat && aiUnsat(L, w, q)) }));
  const fit = (c, n) => { // Anpassungen je Stern zwischengespeichert: die Stichprobe zählt beim vollen Durchgang mit
    const F = []; c.memo = c.memo || new Map();
    for (let i = 0, k = Math.max(1, Math.floor(c.st.length / n)); i < c.st.length; i += k) {
      if (!c.memo.has(i)) c.memo.set(i, fitPSF(c.Lm, w, h, c.st[i], 'moffat'));
      const r = c.memo.get(i); if (r && r.rmsRel < 0.25 && r.fwhm > 0.6 && r.fwhm < 30) F.push({ r, s: c.st[i] });
    }
    return F;
  };
  const size = F => { const f = F.map(q => q.r.fwhm), [lo, hi] = aiCompactRange(f), g = f.filter(v => v >= lo && v <= hi); return { m: aiMedian(g), n: g.length }; };
  const n0 = Math.min(maxN, 120), a = size(fit(src[0], n0)), b = size(fit(src[1], n0)), layer = (a.n < 8 && b.n >= 2 * Math.max(1, a.n)) || (b.n >= 8 && b.m < 0.6 * a.m);
  return fit(src[layer ? 1 : 0], maxN);
}
function aiPsfField(img, L, opt = {}) {
  const w = img.w, h = img.h, maxN = opt.maxN || 400;
  let F = aiStarFits(L, w, h, maxN, 0.85).map(({ r, s }) => { const el = 1 - r.fwhmY / r.fwhmX, a = 2 * r.theta * Math.PI / 180; return { x: r.x, y: r.y, f: r.fwhm, e: r.ecc, th: r.theta, e1: el * Math.cos(a), e2: el * Math.sin(a), s }; });
  const [cLo, cHi] = aiCompactRange(F.map(q => q.f)); F = F.filter(q => q.f >= cLo && q.f <= cHi);
  // Form als Vektor (Elongation 1 − kleine/große Achse, doppelter Winkel): Median je Komponente – zufällige
  // Rausch-Elongationen heben sich auf, eine echte, gleich gerichtete Verzerrung bleibt
  const res = { n: F.length, fwhm: aiMedian(F.map(q => q.f)), ecc: aiMedian(F.map(q => q.e)), e1: aiMedian(F.map(q => q.e1)) || 0, e2: aiMedian(F.map(q => q.e2)) || 0, fits: F };
  // Raster: 4 Felder über die lange Seite; je Feld Median der Sterne im um ein Viertel erweiterten Feld, bei wenigen Sternen
  // zum Gesamtwert hin gezogen (n/(n+8))
  const gx = w >= h ? 4 : Math.max(2, Math.round(4 * w / h)), gy = h >= w ? 4 : Math.max(2, Math.round(4 * h / w)), cw = w / gx, ch = h / gy;
  const G = { gx, gy, cw, ch, f: new Float32Array(gx * gy), e: new Float32Array(gx * gy), th: new Float32Array(gx * gy), e1: new Float32Array(gx * gy), e2: new Float32Array(gx * gy), n: new Int32Array(gx * gy) };
  for (let j = 0; j < gy; j++) for (let i = 0; i < gx; i++) {
    const x0 = (i - 0.25) * cw, x1 = (i + 1.25) * cw, y0 = (j - 0.25) * ch, y1 = (j + 1.25) * ch, sel = F.filter(q => q.x >= x0 && q.x < x1 && q.y >= y0 && q.y < y1), g = j * gx + i, n = sel.length;
    const a = n / (n + 8);
    G.n[g] = n; G.f[g] = n >= 4 ? a * aiMedian(sel.map(q => q.f)) + (1 - a) * res.fwhm : res.fwhm; G.e[g] = n >= 4 ? aiMedian(sel.map(q => q.e)) : res.ecc;
    G.e1[g] = n >= 4 ? a * aiMedian(sel.map(q => q.e1)) + (1 - a) * res.e1 : res.e1; G.e2[g] = n >= 4 ? a * aiMedian(sel.map(q => q.e2)) + (1 - a) * res.e2 : res.e2;
    let c2 = 0, s2 = 0; for (const q of sel) { const t = 2 * q.th * Math.PI / 180; c2 += q.e * Math.cos(t); s2 += q.e * Math.sin(t); }
    G.th[g] = ((Math.atan2(s2, c2) / 2 * 180 / Math.PI) + 180) % 180;
  }
  res.grid = G;
  // je Farbkanal (schnell, über Momente): Sternbreite relativ zur Luminanz (Farblängsfehler, Seeing je Kanal) und
  // Schwerpunkt (Farbquerfehler) derselben Sterne
  if (opt.channels && img.nc >= 3 && F.length >= 8) {
    const sub = F.slice(0, Math.min(F.length, opt.maxCh || 300)), mom = (C, q) => {
      // Hintergrund aus einem Ring, dann Momente im Gaußfenster (Nachbarsterne stören kaum)
      const r = Math.max(4, Math.ceil(2.5 * q.f)), xi = Math.round(q.x), yi = Math.round(q.y), ring = [];
      if (xi - r - 2 < 0 || yi - r - 2 < 0 || xi + r + 2 >= w || yi + r + 2 >= h) return null;
      for (let a = 0; a < 16; a++) ring.push(C[Math.round(yi + (r + 1.5) * Math.sin(a * Math.PI / 8)) * w + Math.round(xi + (r + 1.5) * Math.cos(a * Math.PI / 8))]);
      const bg = aiMedian(ring), px = [];
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { if (dx * dx + dy * dy > r * r) continue; const v = C[(yi + dy) * w + xi + dx] - bg; if (v > 0) px.push([dx, dy, v]); }
      if (px.length < 5) return null;
      // gewichtete Momente (Gaußfenster σw): Schwerpunkt iterativ, Breite entfaltet σ² = m·σw²/(σw² − m)
      let mx = q.x - xi, my = q.y - yi, m2 = 0; const sw2 = Math.max(0.8, 0.75 * q.f) ** 2;
      for (let it = 0; it < 6; it++) {
        let ax = 0, ay = 0, aw = 0, aq = 0;
        for (const [dx, dy, v] of px) { const d2 = (dx - mx) ** 2 + (dy - my) ** 2, g = v * Math.exp(-d2 / (2 * sw2)); ax += g * dx; ay += g * dy; aq += g * d2; aw += g; }
        if (!(aw > 0)) return null; m2 = aq / aw / 2; mx = ax / aw; my = ay / aw;
      }
      if (!(m2 < 0.95 * sw2) || Math.hypot(mx - (q.x - xi), my - (q.y - yi)) >= 3) return null;
      return { x: xi + mx, y: yi + my, hfr: Math.sqrt(m2 * sw2 / (sw2 - m2)) };
    };
    const mL = sub.map(q => mom(L, q)), mC = [0, 1, 2].map(c => sub.map(q => mom(img.ch[c], q)));
    res.chan = [0, 1, 2].map(c => { const r = []; sub.forEach((q, k) => { if (mL[k] && mC[c][k]) r.push(mC[c][k].hfr / mL[k].hfr); }); return { ratio: r.length >= 8 ? aiMedian(r) : 1, n: r.length }; });
    res.pairs = sub.map((q, k) => ({ x: q.x, y: q.y, r: mC[0][k], g: mC[1][k], b: mC[2][k] })).filter(t => t.r && t.g && t.b);
  }
  return res;
}
// Wert je Pixel aus dem Raster (bilinear zwischen den Feldmitten)
function aiGridMap(G, key, w, h, scale = 1) {
  const out = new Float32Array(w * h), V = G[key];
  for (let y = 0; y < h; y++) {
    const gyf = clamp(y / G.ch - 0.5, 0, G.gy - 1), j0 = Math.floor(gyf), j1 = Math.min(G.gy - 1, j0 + 1), ty = gyf - j0;
    for (let x = 0; x < w; x++) {
      const gxf = clamp(x / G.cw - 0.5, 0, G.gx - 1), i0 = Math.floor(gxf), i1 = Math.min(G.gx - 1, i0 + 1), tx = gxf - i0;
      out[y * w + x] = scale * ((1 - ty) * ((1 - tx) * V[j0 * G.gx + i0] + tx * V[j0 * G.gx + i1]) + ty * ((1 - tx) * V[j1 * G.gx + i0] + tx * V[j1 * G.gx + i1]));
    }
  }
  return out;
}
// Farbquerfehler: Rot und Blau gegenüber Grün als radiale Skalierung um die Bildmitte plus Verschiebung anpassen
// (robust, mit Ausreißer-Verwerfung). Liefert je Kanal {s, tx, ty, max} – max = größte Korrektur in den Ecken (px).
function aiLateralCA(pairs, w, h) {
  const cx = (w - 1) / 2, cy = (h - 1) / 2, rc = Math.hypot(cx, cy), out = [];
  for (const k of ['r', 'b']) {
    let pts = pairs.map(t => ({ u: t.g.x - cx, v: t.g.y - cy, dx: t[k].x - t.g.x, dy: t[k].y - t.g.y })), sol = null;
    for (let it = 0; it < 3 && pts.length >= 12; it++) {
      // Normalgleichungen für dx = s·u + tx, dy = s·v + ty
      let Suu = 0, Su = 0, Sv = 0, Sd = 0, Sx = 0, Sy = 0; const n = pts.length;
      for (const p of pts) { Suu += p.u * p.u + p.v * p.v; Su += p.u; Sv += p.v; Sd += p.u * p.dx + p.v * p.dy; Sx += p.dx; Sy += p.dy; }
      const det = Suu * n * n - n * (Su * Su + Sv * Sv); if (Math.abs(det) < 1e-9) break;
      const s = (Sd * n - Su * Sx - Sv * Sy) * n / det, tx = (Sx - s * Su) / n, ty = (Sy - s * Sv) / n;
      const rs = pts.map(p => Math.hypot(p.dx - s * p.u - tx, p.dy - s * p.v - ty)), lim = Math.max(0.08, 3 * 1.4826 * aiMedian(rs));
      sol = { s, tx, ty, n, rms: Math.sqrt(rs.reduce((a, b) => a + b * b, 0) / n) };
      pts = pts.filter((p, i) => rs[i] <= lim);
    }
    out.push(sol ? { ...sol, max: Math.abs(sol.s) * rc + Math.hypot(sol.tx, sol.ty) } : null);
  }
  return out;
}
function aiApplyCA(chan, w, h, c) { // Kanal so verschieben/skalieren, dass er auf Grün liegt
  const smp = makeSampler('bicubic'), o = new Float32Array(w * h), cx = (w - 1) / 2, cy = (h - 1) / 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const v = smp(chan, w, h, x + c.s * (x - cx) + c.tx, y + c.s * (y - cy) + c.ty); o[y * w + x] = v === v ? v : chan[y * w + x]; }
  return o;
}
// Längliche Sterne runden: Die gemessene PSF (große/kleine Achse Fu/Fv, Richtung θ) wird als runde PSF der Breite Fv
// gefaltet mit einer 1-D-Gaußunschärfe entlang θ (FWHM k = √(Fu² − Fv²)) beschrieben. Diese 1-D-Unschärfe wird kachelweise
// mit Richardson-Lucy zurückgerechnet (Parameter je Kachel aus dem PSF-Raster) und über die Sternmaske eingemischt.
function aiShapeAt(G, field, x, y) {
  if (!G) return { f: field.fwhm, e1: field.e1, e2: field.e2 };
  const gx = clamp(x / G.cw - 0.5, 0, G.gx - 1), gy = clamp(y / G.ch - 0.5, 0, G.gy - 1), i0 = Math.floor(gx), j0 = Math.floor(gy), i1 = Math.min(G.gx - 1, i0 + 1), j1 = Math.min(G.gy - 1, j0 + 1), tx = gx - i0, ty = gy - j0;
  const at = a => (1 - ty) * ((1 - tx) * a[j0 * G.gx + i0] + tx * a[j0 * G.gx + i1]) + ty * ((1 - tx) * a[j1 * G.gx + i0] + tx * a[j1 * G.gx + i1]);
  return { f: at(G.f), e1: at(G.e1), e2: at(G.e2) };
}
function aiLineKernel(k, th) { // 1-D-Gauß (FWHM k) entlang th, bilinear auf das Pixelraster verteilt: [[dx, dy, w], …]
  const sg = k / 2.3548, T = Math.max(1, Math.ceil(2.5 * sg)), c = Math.cos(th), s = Math.sin(th), acc = new Map(); let tot = 0;
  for (let t = -T; t <= T; t++) {
    const g = Math.exp(-t * t / (2 * sg * sg)), ox = t * c, oy = t * s, ix = Math.floor(ox), iy = Math.floor(oy), fx = ox - ix, fy = oy - iy; tot += g;
    for (const [dx, dy, wq] of [[ix, iy, (1 - fx) * (1 - fy)], [ix + 1, iy, fx * (1 - fy)], [ix, iy + 1, (1 - fx) * fy], [ix + 1, iy + 1, fx * fy]]) if (wq > 1e-6) { const key = dx + ',' + dy; acc.set(key, (acc.get(key) || 0) + g * wq); }
  }
  // sehr kleine Gewichte weglassen (schneller), Rest auf Summe 1
  const K = [...acc].map(([key, v]) => { const [dx, dy] = key.split(',').map(Number); return [dx, dy, v / tot]; }).filter(q => q[2] > 0.004), sk = K.reduce((a, q) => a + q[2], 0);
  return K.map(q => [q[0], q[1], q[2] / sk]);
}
async function aiRoundStars(chs, w, h, G, field, mask, job, iters = 12, pw = 1) {
  // pw > 1: beschleunigtes Richardson-Lucy (Korrekturfaktor potenziert) – schneller, aber mehr Ringe; Vorgabe 1
  const T = 64, out = chs.map(c => c.slice()), nt = Math.ceil(w / T) * Math.ceil(h / T); let done = 0, used = 0;
  // Untergrenze: sternloser Hintergrund (morphologisches Öffnen). Richardson-Lucy zieht Licht aus den Sternenden in den Kern
  // und gräbt dabei dunkle Flecken entlang der Verzerrung; Werte unter dem örtlichen Hintergrund werden darauf angehoben.
  const e0 = Math.min(0.8, Math.hypot(field.e1, field.e2)), rO = Math.max(3, Math.ceil(1.5 * field.fwhm / Math.sqrt(1 - e0)));
  let floor = null;
  for (let ty0 = 0; ty0 < h; ty0 += T) for (let tx0 = 0; tx0 < w; tx0 += T) {
    if ((++done & 15) === 0) await job.step(done / nt);
    const tw = Math.min(T, w - tx0), th_ = Math.min(T, h - ty0);
    const P = aiShapeAt(G, field, tx0 + tw / 2, ty0 + th_ / 2), e = Math.min(0.8, Math.hypot(P.e1, P.e2));
    if (e < 0.06) continue;
    const k = P.f * Math.sqrt(1 / (1 - e) - (1 - e)), K = aiLineKernel(k, Math.atan2(P.e2, P.e1) / 2), M = Math.ceil(1.5 * k) + 3;
    // Sternmaske entlang der Verzerrung aufweiten (die Maske ist rund, die Sterne sind länglich)
    const md = new Float32Array(tw * th_); let mm = 0;
    for (let y = 0; y < th_; y++) for (let x = 0; x < tw; x++) {
      let m = 0; for (const q of K) { const v = mask[clamp(ty0 + y + q[1], 0, h - 1) * w + clamp(tx0 + x + q[0], 0, w - 1)]; if (v > m) m = v; }
      md[y * tw + x] = m; if (m > mm) mm = m;
    }
    if (mm < 0.05) continue;
    const x0 = Math.max(0, tx0 - M), y0 = Math.max(0, ty0 - M), x1 = Math.min(w, tx0 + tw + M), y1 = Math.min(h, ty0 + th_ + M), W = x1 - x0, H = y1 - y0;
    // Faltung über einen am Rand fortgesetzten Puffer mit festen Versätzen (der Kern ist punktsymmetrisch: Faltung = Korrelation)
    const Pd = K.reduce((m, q) => Math.max(m, Math.abs(q[0]), Math.abs(q[1])), 0), PW = W + 2 * Pd, PH = H + 2 * Pd, buf = new Float32Array(PW * PH);
    const off = Int32Array.from(K, q => q[1] * PW + q[0]), kw = Float32Array.from(K, q => q[2]), nk = K.length;
    const conv = (a, o) => {
      for (let y = 0; y < PH; y++) { const r = clamp(y - Pd, 0, H - 1) * W; for (let x = 0; x < PW; x++) buf[y * PW + x] = a[r + clamp(x - Pd, 0, W - 1)]; }
      for (let y = 0; y < H; y++) { let b = (y + Pd) * PW + Pd; const r = y * W; for (let x = 0; x < W; x++, b++) { let v = 0; for (let j = 0; j < nk; j++) v += kw[j] * buf[b + off[j]]; o[r + x] = v; } }
      return o;
    };
    used++;
    if (!floor) floor = chs.map(c => morphFilter(morphFilter(c, w, h, false, 'circle', rO), w, h, true, 'circle', rO));
    for (let c = 0; c < chs.length; c++) {
      const C = chs[c], d = new Float32Array(W * H), Fl = floor[c];
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = Math.max(1e-6, C[(y0 + y) * w + x0 + x]);
      const u = d.slice(), t1 = new Float32Array(W * H), t2 = new Float32Array(W * H);
      for (let it = 0; it < iters; it++) {
        conv(u, t1); for (let i = 0; i < t1.length; i++) t1[i] = d[i] / Math.max(1e-7, t1[i]); conv(t1, t2);
        if (pw === 2) for (let i = 0; i < u.length; i++) u[i] *= t2[i] * t2[i]; else for (let i = 0; i < u.length; i++) u[i] *= Math.pow(t2[i], pw);
      }
      const O = out[c];
      for (let y = 0; y < th_; y++) for (let x = 0; x < tw; x++) { const m = md[y * tw + x], i = (ty0 + y) * w + tx0 + x; if (m > 0) O[i] = C[i] + m * (clamp(u[(ty0 + y - y0) * W + tx0 + x - x0], Math.min(C[i], Fl[i]), 1) - C[i]); }
    }
  }
  return { chs: out, tiles: used };
}
// ---------- Gemessene Stern-PSF und Formkorrektur (stark verzogene, kometenförmige Sterne) ----------
// Statt einer Modellform wird die PSF aus hellen, freistehenden Sternen je Feldbereich gemittelt (Schwerpunkt-zentriert).
// Daraus folgt ein Korrekturkern K mit PSF ≈ K ⊗ T (T: runde Gauß-PSF mit der Breite quer zur Verzerrung); K wird mit
// Richardson-Lucy zurückgerechnet. So werden Nachführspuren, Kometenschweife und einseitige Koma rund – ohne Schärfung.
function aiPatchStats(P, n) {
  const R = (n - 1) / 2; let pk = 0, pi = 0;
  for (let i = 0; i < n * n; i++) if (P[i] > pk) { pk = P[i]; pi = i; }
  let s = 0, mx = 0, my = 0, xx = 0, yy = 0, xy = 0;
  for (let i = 0; i < n * n; i++) { const v = P[i]; if (v > 0.02 * pk) { s += v; mx += v * (i % n - R); my += v * (Math.floor(i / n) - R); } }
  mx /= s; my /= s;
  for (let i = 0; i < n * n; i++) { const v = P[i]; if (v > 0.02 * pk) { const dx = i % n - R - mx, dy = Math.floor(i / n) - R - my; xx += v * dx * dx; yy += v * dy * dy; xy += v * dx * dy; } }
  xx /= s; yy /= s; xy /= s;
  const tr = xx + yy, d = Math.sqrt(Math.max(0, tr * tr / 4 - (xx * yy - xy * xy))), l1 = tr / 2 + d, l2 = Math.max(1e-3, tr / 2 - d), th = 0.5 * Math.atan2(2 * xy, xx - yy);
  // Halbwertsbreite quer zur Hauptachse durch die Spitze (bilinear abgetastet)
  const px = pi % n, py = Math.floor(pi / n), ux = -Math.sin(th), uy = Math.cos(th);
  const at = (x, y) => { const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0; if (x0 < 0 || y0 < 0 || x0 >= n - 1 || y0 >= n - 1) return 0; const o = y0 * n + x0; return (1 - fy) * ((1 - fx) * P[o] + fx * P[o + 1]) + fy * ((1 - fx) * P[o + n] + fx * P[o + n + 1]); };
  let wm = 0; for (const sg of [-1, 1]) { let t = 0; while (t < R && at(px + sg * t * ux, py + sg * t * uy) > 0.5 * pk) t += 0.05; wm += t; }
  return { pk, l1, l2, th, ratio: Math.sqrt(l1 / l2), off: Math.hypot(px - R - mx, py - R - my), fwMinor: Math.max(0.8, wm) };
}
function aiEmpiricalPSF(L, w, h, opt = {}) {
  const L0 = L, noise = Math.max(1e-7, noiseSigma(L, w, h)); L = aiStarLayer(L, w, h, 12); // Nebel abziehen (Sternebene)
  const all = detectStars(L, w, h, { sensitivity: 5, maxStars: 6000, bg: new Float32Array(w * h).fill(0.02), noise, maxEcc: 1, minFWHM: 0.7, maxFWHM: 60 }).filter(q => aiUnsat(L0, w, q));
  const smp = makeSampler('bicubic');
  const cut = (s, R) => { // Ausschnitt um den Stern: Hintergrund aus einem Ring, Schwerpunkt-zentriert (bilinear), Summe 1
    const n = 2 * R + 1, xi = Math.round(s.x), yi = Math.round(s.y);
    if (xi - R - 3 < 0 || yi - R - 3 < 0 || xi + R + 3 >= w || yi + R + 3 >= h) return null;
    const ring = []; for (let a = 0; a < 24; a++) ring.push(L[Math.round(yi + (R + 2) * Math.sin(a * Math.PI / 12)) * w + Math.round(xi + (R + 2) * Math.cos(a * Math.PI / 12))]);
    const b = aiMedian(ring); let pk = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) pk = Math.max(pk, L[(yi + dy) * w + xi + dx] - b);
    let a = 0, mx = 0, my = 0;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) { const v = L[(yi + dy) * w + xi + dx] - b; if (v > 0.1 * pk) { a += v; mx += v * dx; my += v * dy; } }
    if (!(a > 0)) return null; mx /= a; my /= a;
    const P = new Float32Array(n * n); let sum = 0;
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = smp(L, w, h, xi + mx + x - R, yi + my + y - R) - b; P[y * n + x] = v; sum += v; } // bikubisch: kaum Glättung
    // auf den Fluss normieren (Summe mit Vorzeichen: das Rauschen hebt sich auf)
    if (!(sum > 0.3 * a)) return null; for (let i = 0; i < P.length; i++) P[i] /= sum;
    return P;
  };
  // geeignete Sterne: hell, ungesättigt, so groß wie typische Sterne (keine Nebelknoten oder verschmolzenen Paare) und
  // ohne hellen Nachbarn im Ausschnitt
  // Kandidaten: deutlich über dem Rauschen, ungesättigt. Die Konzentration (Spitze/Fluss) ist bei allen Sternen gleich
  // (gleiche PSF), bei Nebelknoten, Haufen und Paaren viel kleiner – Median über alle Kandidaten, nicht nur die hellsten
  const conc = s => (s.peak - s.bg) / s.flux;
  const cand = all.filter(s => !s.sat && L0[Math.round(s.y) * w + Math.round(s.x)] < 0.85 && s.flux > 0 && s.peak - s.bg > 15 * noise), cmed = aiMedian(cand.map(conc));
  const bright = cand.filter(s => conc(s) > 0.5 * cmed && conc(s) < 2 * cmed);
  const good = (R, fr) => bright.filter(s => !all.some(o => o !== s && o.flux > fr * s.flux && (o.x - s.x) ** 2 + (o.y - s.y) ** 2 < (R + 3) ** 2 && (o.x - s.x) ** 2 + (o.y - s.y) ** 2 > 9));
  const goodAny = R => { const g = good(R, 0.03); return g.length >= 40 ? g : good(R, 0.1); }; // dichte Felder: schwache Nachbarn zulassen
  const stackOf = (stars, R) => {
    const n = 2 * R + 1, Ps = []; for (const s of stars) { const P = cut(s, R); if (P) Ps.push(P); if (Ps.length >= 80) break; }
    if (Ps.length < 8) return null;
    const M = new Float32Array(n * n), col = new Float32Array(Ps.length);
    for (let i = 0; i < n * n; i++) { for (let k = 0; k < Ps.length; k++) col[k] = Ps[k][i]; M[i] = aiMedian(col); }
    const edge = []; for (let i = 0; i < n; i++) edge.push(M[i], M[(n - 1) * n + i], M[i * n], M[i * n + n - 1]);
    const b = aiMedian(edge); let sum = 0; for (let i = 0; i < M.length; i++) { M[i] = Math.max(0, M[i] - b); sum += M[i]; }
    for (let i = 0; i < M.length; i++) M[i] /= sum;
    return { P: M, n, R, count: Ps.length };
  };
  // 1) Ausschnittgröße aus einem ersten Mittel (feste Größe 12 px), dann je nach Ausdehnung der PSF
  if (bright.length < 12) return null;
  const s0 = stackOf(goodAny(12), 12); if (!s0 || s0.count < 12) return null;
  const st0 = aiPatchStats(s0.P, s0.n), R = Math.max(6, Math.min(20, Math.ceil(3 * Math.sqrt(st0.l1)) + 3));
  const gs = goodAny(R), glob = stackOf(gs, R); if (!glob || glob.count < 12) return null;
  const cells = [];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    const cw = w / 3, ch = h / 3, x0 = (i - 0.25) * cw, x1 = (i + 1.25) * cw, y0 = (j - 0.25) * ch, y1 = (j + 1.25) * ch;
    const loc = stackOf(gs.filter(s => s.x >= x0 && s.x < x1 && s.y >= y0 && s.y < y1), R) || glob;
    cells.push({ cx: (i + 0.5) * cw, cy: (j + 0.5) * ch, ...loc, st: aiPatchStats(loc.P, loc.n) });
  }
  return { R, n: 2 * R + 1, glob: { ...glob, st: aiPatchStats(glob.P, glob.n) }, cells, stars: gs.length };
}
// Korrekturkern: PSF ≈ K ⊗ T mit T = runde Gauß-PSF (Breite quer zur Verzerrung); K per Richardson-Lucy auf dem Ausschnitt
function aiShapeKernel(P, n, st) {
  const sg = Math.max(0.5, st.fwMinor / 2.3548), r = Math.ceil(3 * sg), T = [];
  let ts = 0; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const v = Math.exp(-(x * x + y * y) / (2 * sg * sg)); T.push([x, y, v]); ts += v; }
  for (const q of T) q[2] /= ts;
  const conv = (a, o, sgn) => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const [dx, dy, q] of T) { const xx = x - sgn * dx, yy = y - sgn * dy; if (xx >= 0 && yy >= 0 && xx < n && yy < n) v += q * a[yy * n + xx]; } o[y * n + x] = v; } return o; };
  const K = Float32Array.from(P, v => v + 1e-7), t1 = new Float32Array(n * n), t2 = new Float32Array(n * n);
  for (let it = 0; it < 60; it++) { conv(K, t1, 1); for (let i = 0; i < t1.length; i++) t1[i] = P[i] / Math.max(1e-9, t1[i]); conv(t1, t2, -1); for (let i = 0; i < K.length; i++) K[i] *= t2[i]; }
  let mx = 0; for (const v of K) mx = Math.max(mx, v);
  const R = (n - 1) / 2, taps = []; let sum = 0;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = K[y * n + x]; if (v > 0.02 * mx) { taps.push([x - R, y - R, v]); sum += v; } }
  for (const q of taps) q[2] /= sum;
  return taps;
}
// Lohnt die Formkorrektur? Deutlich länglich oder deutlich einseitig (Spitze neben dem Schwerpunkt)
function aiShapeStrong(st) { return st.ratio >= 1.15 || (st.off >= 0.8 && st.ratio >= 1.08); }
async function aiShapeCorrect(img, L, E, job, iters = 25) {
  const w = img.w, h = img.h, T = 128, nt = Math.ceil(w / T) * Math.ceil(h / T), out = img.clone();
  const kern = E.cells.map(c => aiShapeStrong(c.st) ? aiShapeKernel(c.P, c.n, c.st) : [[0, 0, 1]]);
  // Signalmaske (Sterne jeder Form und helle Nebel), Hintergrund als Untergrenze (morphologisches Öffnen)
  const bg = backgroundMap(L, w, h, 32), noise = Math.max(1e-7, noiseSigma(L, w, h)), S = gaussBlur(L, w, h, 1.2), mask = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = clamp01((S[i] - bg[i]) / (5 * noise) - 0.6);
  const rO = Math.max(3, E.R), floor = [];
  // Untergrenze je Kanal: Öffnen folgt Nebelstrukturen, liegt im Rauschen aber 1–2 σ zu tief – daher mindestens der glatte
  // Hintergrund (sonst dunkle Kerben neben den Sternen)
  for (let c = 0; c < img.nc; c++) { const o = morphFilter(morphFilter(img.ch[c], w, h, false, 'circle', rO), w, h, true, 'circle', rO), bc = backgroundMap(img.ch[c], w, h, 32); for (let i = 0; i < o.length; i++) if (bc[i] > o[i]) o[i] = bc[i]; floor.push(o); }
  // Richardson-Lucy auf leicht geglätteter Luminanz: das Verhältnis neu/alt ist dann glatt und verstärkt kein Pixelrauschen
  // (sonst helle Rauschpunkte im Umkreis heller Sterne)
  const Ld = gaussBlur(L, w, h, 0.7);
  let done = 0, used = 0;
  for (let ty0 = 0; ty0 < h; ty0 += T) for (let tx0 = 0; tx0 < w; tx0 += T) {
    await job.step(++done / nt);
    const tw = Math.min(T, w - tx0), th_ = Math.min(T, h - ty0), cx = tx0 + tw / 2, cy = ty0 + th_ / 2;
    // Kern bilinear zwischen den Bereichsmitten
    const gx = clamp(cx / (w / 3) - 0.5, 0, 2), gy = clamp(cy / (h / 3) - 0.5, 0, 2), i0 = Math.min(1, Math.floor(gx)), j0 = Math.min(1, Math.floor(gy)), fx = gx - i0, fy = gy - j0, acc = new Map();
    for (const [ci, wq] of [[j0 * 3 + i0, (1 - fx) * (1 - fy)], [j0 * 3 + i0 + 1, fx * (1 - fy)], [(j0 + 1) * 3 + i0, (1 - fx) * fy], [(j0 + 1) * 3 + i0 + 1, fx * fy]])
      if (wq > 1e-4) for (const [dx, dy, v] of kern[ci]) { const k = dx + ',' + dy; acc.set(k, (acc.get(k) || 0) + wq * v); }
    let K = [...acc].map(([k, v]) => { const [dx, dy] = k.split(',').map(Number); return [dx, dy, v]; }); const kmax = K.reduce((m, q) => Math.max(m, q[2]), 0);
    K = K.filter(q => q[2] > 0.03 * kmax); // kleine Gewichte weglassen (Geschwindigkeit)
    if (K.length <= 1) continue;
    const ks = K.reduce((a, q) => a + q[2], 0); for (const q of K) q[2] /= ks;
    // Maske entlang des Kerns aufweiten; leere Kacheln überspringen
    const md = new Float32Array(tw * th_); let mm = 0;
    for (let y = 0; y < th_; y++) for (let x = 0; x < tw; x++) { let m = 0; for (const q of K) { const v = mask[clamp(ty0 + y + q[1], 0, h - 1) * w + clamp(tx0 + x + q[0], 0, w - 1)]; if (v > m) m = v; } md[y * tw + x] = m; if (m > mm) mm = m; }
    if (mm < 0.05) continue;
    used++;
    const M = E.R + 4, x0 = Math.max(0, tx0 - M), y0 = Math.max(0, ty0 - M), x1 = Math.min(w, tx0 + tw + M), y1 = Math.min(h, ty0 + th_ + M), W = x1 - x0, H = y1 - y0;
    const Pd = K.reduce((m, q) => Math.max(m, Math.abs(q[0]), Math.abs(q[1])), 0), PW = W + 2 * Pd, PH = H + 2 * Pd, buf = new Float32Array(PW * PH);
    const offF = Int32Array.from(K, q => -q[1] * PW - q[0]), offA = Int32Array.from(K, q => q[1] * PW + q[0]), kw = Float32Array.from(K, q => q[2]), nk = K.length;
    const conv = (a, o, off) => { // Faltung (off = −Versatz) bzw. adjungierte Faltung (off = +Versatz)
      for (let y = 0; y < PH; y++) { const r = clamp(y - Pd, 0, H - 1) * W; for (let x = 0; x < PW; x++) buf[y * PW + x] = a[r + clamp(x - Pd, 0, W - 1)]; }
      for (let y = 0; y < H; y++) { let b = (y + Pd) * PW + Pd; const r = y * W; for (let x = 0; x < W; x++, b++) { let v = 0; for (let j = 0; j < nk; j++) v += kw[j] * buf[b + off[j]]; o[r + x] = v; } }
      return o;
    };
    const d = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = Math.max(1e-6, Ld[(y0 + y) * w + x0 + x]);
    // Richardson-Lucy mit Biggs-Andrews-Beschleunigung (Extrapolation entlang der letzten Änderung)
    let u = d.slice(), uPrev = d.slice(), gPrev = null, alpha = 0;
    const y = new Float32Array(W * H), g = new Float32Array(W * H), t1 = new Float32Array(W * H), t2 = new Float32Array(W * H);
    for (let it = 0; it < iters; it++) {
      for (let i = 0; i < y.length; i++) y[i] = Math.max(1e-7, u[i] + alpha * (u[i] - uPrev[i]));
      conv(y, t1, offF); for (let i = 0; i < t1.length; i++) t1[i] = d[i] / Math.max(1e-7, t1[i]); conv(t1, t2, offA);
      let num = 0, den = 0;
      for (let i = 0; i < y.length; i++) { const nx = y[i] * t2[i]; g[i] = nx - y[i]; if (gPrev) { num += g[i] * gPrev[i]; den += gPrev[i] * gPrev[i]; } uPrev[i] = u[i]; u[i] = nx; }
      alpha = gPrev && den > 0 ? clamp(num / den, 0, 0.9) : 0;
      gPrev = gPrev || new Float32Array(W * H); gPrev.set(g);
    }
    // Luminanz-Korrektur als Verhältnis auf die Kanäle übertragen (Bewegungsunschärfe ist in allen Kanälen gleich)
    for (let y = 0; y < th_; y++) for (let x = 0; x < tw; x++) {
      const m = md[y * tw + x]; if (!(m > 0)) continue;
      const i = (ty0 + y) * w + tx0 + x, k = u[(ty0 + y - y0) * W + tx0 + x - x0] / Math.max(1e-6, Ld[i]);
      for (let c = 0; c < img.nc; c++) { const C = img.ch[c][i], v = clamp(C * k, Math.min(C, floor[c][i]), 1); out.ch[c][i] = C + m * (v - C); }
    }
  }
  return { img: out, L: luminanceOf(out), tiles: used };
}
// Ortsabhängige Gauß-Unschärfe (σ je Pixel): wenige σ-Stufen rechnen und je Pixel linear dazwischen mischen
function aiVarBlur(src, w, h, sig) {
  let lo = Infinity, hi = 0; for (let i = 0; i < sig.length; i += 7) { lo = Math.min(lo, sig[i]); hi = Math.max(hi, sig[i]); }
  if (!(hi > 0.3)) return src.slice();
  const nl = Math.max(2, Math.min(6, Math.ceil((hi - lo) / 0.25) + 1)), lv = [], B = [];
  for (let k = 0; k < nl; k++) { lv.push(lo + (hi - lo) * k / (nl - 1)); B.push(gaussBlur(src, w, h, lv[k])); }
  const o = new Float32Array(w * h);
  for (let i = 0; i < o.length; i++) {
    const t = hi > lo ? clamp((sig[i] - lo) / (hi - lo) * (nl - 1), 0, nl - 1) : 0, k = Math.min(nl - 2, Math.floor(t)), a = t - k;
    o[i] = (1 - a) * B[k][i] + a * B[k + 1][i];
  }
  return o;
}
defProc({
  id: 'Acies', cat: 'ai', short: 'AC',
  desc: 'KI-Schärfung/Dekonvolution mit einem eigenen neuronalen Netz von Sidera. Misst die PSF über das ganze Bildfeld und je Farbkanal und gleicht damit Koma, Astigmatismus, Bildfeldwölbung und Verkippung aus, rundet durch Nachführfehler längliche und kometenförmige Sterne und korrigiert Farbquer- und Farblängsfehler; Sterne und flächige Strukturen werden getrennt geschärft – oder nur korrigiert, ohne zu schärfen. Trainiert mit echten, scharfen Aufnahmen und simulierten Unschärfen; im KI-Labor auch mit simulierten Bildfehlern (Koma, Astigmatismus, Nachführung, Drizzle) auf eigenen Aufnahmen weiter trainierbar. Für lineare Daten vor dem Strecken.',
  params: [pNum('sharpenStars', 'Sterne schärfen', 0.6, 0, 1, 0.01, { when: p => !p.correctOnly }), pNum('adjustHalos', 'Sternhalos anpassen', 0, -0.5, 0.5, 0.01, { when: p => !p.correctOnly }),
    pNum('sharpenNonstellar', 'Nichtstellare Strukturen schärfen', 0.5, 0, 1, 0.01, { when: p => !p.correctOnly }),
    pBool('correctOnly', 'Nur korrigieren (Bildfehler beheben, nicht schärfen)', false),
    pBool('autoPSF', 'PSF automatisch messen', true), pNum('fwhm', 'PSF-Halbwertsbreite (px)', 3, 1, 9, 0.05, { when: p => !p.autoPSF }),
    pNum('fwhmNonstellar', 'PSF für Nichtstellares (px, 0 = wie Sterne)', 0, 0, 9, 0.05, { when: p => !p.correctOnly }),
    pBool('localPSF', 'PSF ortsabhängig (Bildfehler über das Feld)', true, { g: 'Bildfehler', when: p => p.autoPSF }),
    pBool('perChannel', 'PSF je Farbkanal (Farblängsfehler, Seeing)', true, { g: 'Bildfehler', when: p => p.autoPSF && !p.lumOnly }),
    pBool('lateralCA', 'Farbquerfehler korrigieren', true, { g: 'Bildfehler' }),
    pBool('roundStars', 'Längliche Sterne runden (Nachführfehler, Wind)', true, { g: 'Bildfehler', when: p => p.autoPSF }),
    pBool('lumOnly', 'Nur Luminanz (schneller, farbneutral)', false), pModel('blur')],
  async run(img, p, ctx) {
    const w = img.w, h = img.h, rgb = img.nc >= 3;
    let L = luminanceOf(img), f = p.fwhm, field = null;
    // 1) PSF über das Bildfeld messen (Median, Raster, je Kanal)
    if (p.autoPSF || (p.lateralCA && rgb)) {
      await ctx.job.step(0.01, 'PSF über das Bildfeld messen');
      field = aiPsfField(img, L, { channels: rgb && ((p.autoPSF && p.perChannel && !p.lumOnly) || p.lateralCA) });
    }
    // 2) Farbquerfehler: Rot und Blau auf Grün ausrichten (vor der Dekonvolution)
    if (p.lateralCA && rgb && field && field.pairs && field.pairs.length >= 12) {
      const ca = aiLateralCA(field.pairs, w, h), use = ca.map(c => c && c.max > 0.12 && c.n >= 12);
      if (use.some(Boolean)) {
        const t = img.clone(); [0, 2].forEach((ci, k) => { if (use[k]) t.ch[ci] = aiApplyCA(img.ch[ci], w, h, ca[k]); });
        img = t; L = luminanceOf(img);
        ctx.log(`Acies: Farbquerfehler korrigiert – ${['Rot', 'Blau'].map((n, k) => use[k] ? `${n} bis ${ca[k].max.toFixed(2)} px (Skalierung ${(ca[k].s * 1e4).toFixed(1)}‱)` : null).filter(Boolean).join(', ')}`);
      } else if (ca.some(Boolean)) ctx.log(`Acies: Farbquerfehler unter 0,12 px – keine Korrektur nötig`);
    }
    // 3) Stark verzogene oder kometenförmige Sterne (Nachführfehler, Wind, einseitige Koma): gemessene Stern-PSF je
    //    Feldbereich, Form zurückrechnen. Abgesichert: nur bei gleich gerichteter Elongation laut Moffat-Messung, Richtung
    //    der gemittelten PSF muss passen, und das Ergebnis muss nachgemessen runder sein, ohne dass die Sterngröße einbricht.
    const elong = F => F ? Math.max(Math.hypot(F.e1, F.e2), F.grid && F.n >= 40 ? Math.max(...F.grid.e1.map((v, i) => Math.hypot(v, F.grid.e2[i]))) : 0) : 0;
    const shapeFix = async (im, Lx, Fx, job, wo) => {
      if (!Fx || Fx.n < 20 || elong(Fx) < 0.15) return null;
      const E = aiEmpiricalPSF(Lx, w, h);
      if (!E || E.glob.count < 20 || !E.cells.some(c => aiShapeStrong(c.st))) return null;
      const g = E.glob.st, thF = Math.atan2(Fx.e2, Fx.e1) / 2, dd = Math.abs(g.th - thF) % Math.PI, dth = Math.min(dd, Math.PI - dd);
      if (Math.hypot(Fx.e1, Fx.e2) >= 0.1 && dth > 25 * Math.PI / 180) { ctx.log(`Acies: Sternform ${wo} nicht eindeutig (Richtung ${(g.th * 180 / Math.PI).toFixed(0)}° gegen ${(thF * 180 / Math.PI).toFixed(0)}°) – keine Formkorrektur`); return null; }
      const sc = await aiShapeCorrect(im, Lx, E, job), L2 = luminanceOf(sc.img), F2 = aiPsfField(sc.img, L2);
      // runde Sterne sind so breit wie die kleine Achse vorher (≈ FWHM·√(1 − e)); deutlich darunter = überschärft
      if (!(F2.n >= 10 && elong(F2) < 0.8 * elong(Fx) && F2.fwhm > 0.75 * Fx.fwhm * Math.sqrt(Math.max(0.2, 1 - elong(Fx))))) { ctx.log(`Acies: Formkorrektur ${wo} verworfen (Elongation ${elong(Fx).toFixed(2)} → ${F2.n >= 10 ? elong(F2).toFixed(2) : '?'}, FWHM ${Fx.fwhm.toFixed(2)} → ${F2.fwhm ? F2.fwhm.toFixed(2) : '?'} px)`); return null; }
      ctx.log(`Acies: Sternform ${wo} aus ${E.glob.count} Sternen gemessen (Achsen ${g.ratio.toFixed(2)}, Spitze ${g.off.toFixed(2)} px neben dem Schwerpunkt) und rund gerechnet – Elongation ${elong(Fx).toFixed(2)} → ${elong(F2).toFixed(2)}`);
      return { img: sc.img, L: L2, field: F2 };
    };
    if (p.autoPSF && p.roundStars && field) {
      await ctx.job.step(0.015, 'Sternform messen');
      const r = await shapeFix(img, L, field, ctx.job.sub(0.015, 0.03), 'vor dem Netz');
      if (r) { img = r.img; L = r.L; field = aiPsfField(img, L, { channels: rgb && p.perChannel && !p.lumOnly }); }
    }
    if (p.autoPSF) {
      if (field && field.n >= 10) { f = field.fwhm; ctx.log(`Acies: PSF gemessen – FWHM ${f.toFixed(2)} px aus ${field.n} Sternen, gerichtete Elongation ${Math.hypot(field.e1, field.e2).toFixed(2)} bei ${(((Math.atan2(field.e2, field.e1) / 2) * 180 / Math.PI + 180) % 180).toFixed(0)}°`); }
      else {
        const ps = psfSummary(L, w, h, detectStars(L, w, h, { sensitivity: 8, maxStars: 300, maxEcc: 0.85, maxFWHM: 24 }), 40, 'moffat');
        if (ps && ps.n >= 3 && ps.fwhm > 0) { f = ps.fwhm; ctx.log(`Acies: PSF gemessen – FWHM ${f.toFixed(2)} px aus ${ps.n} Sternen`); }
        else ctx.log(`Acies: zu wenige messbare Sterne – verwende FWHM ${f.toFixed(2)} px`, 'warn');
      }
    }
    // ortsabhängige PSF nur bei genügend Sternen; Bericht Mitte ↔ Rand
    const G = p.autoPSF && p.localPSF && field && field.n >= 40 ? field.grid : null;
    if (G) {
      let mid = [], edge = [];
      for (let j = 0; j < G.gy; j++) for (let i = 0; i < G.gx; i++) ((i === 0 || j === 0 || i === G.gx - 1 || j === G.gy - 1) ? edge : mid).push(j * G.gx + i);
      if (!mid.length) mid = edge;
      const rng = (ix, a) => { const v = ix.map(k => a[k]); return `${Math.min(...v).toFixed(2)}–${Math.max(...v).toFixed(2)}`; };
      ctx.log(`Acies: PSF-Feld ${G.gx}×${G.gy} – FWHM Mitte ${rng(mid, G.f)} px, Rand ${rng(edge, G.f)} px · Elongation Mitte ${rng(mid, G.e)}, Rand ${rng(edge, G.e)}`);
    }
    const chanRatio = c => p.autoPSF && p.perChannel && !p.lumOnly && field && field.chan && field.chan[c].n >= 8 ? clamp(field.chan[c].ratio, 0.6, 1.6) : 1;
    if (p.autoPSF && p.perChannel && !p.lumOnly && field && field.chan) ctx.log(`Acies: FWHM je Kanal (relativ zur Luminanz) R ${field.chan[0].ratio.toFixed(2)} · G ${field.chan[1].ratio.toFixed(2)} · B ${field.chan[2].ratio.toFixed(2)}`);
    const f0 = f, rec = await aiGetModel('blur', p.model); aiNoteModel(ctx, rec, 'Acies');
    // Netz je Kanal; Bedingung = FWHM (fest oder als Karte je Pixel)
    const condOf = (fw, ww, hh, map, ratio) => {
      const c = new Float32Array(ww * hh);
      if (map) for (let i = 0; i < c.length; i++) c[i] = (Math.min(9, Math.max(1.25, map[i] * ratio)) - 3) / 2;
      else c.fill((Math.min(9, Math.max(1.25, fw * ratio)) - 3) / 2);
      return c;
    };
    // Form der PSF (Elongation/Richtung) als zusätzliche Eingänge, wenn das Netz sie kennt (cin ≥ 4)
    const shapeOf = (ww, hh, local) => {
      if (rec.spec.arch.cin < 4) return [];
      const k = AI_SHAPE_K, cap = v => clamp(v, -0.6, 0.6) * k;
      if (local && G && ww === w && hh === h) return ['e1', 'e2'].map(n => { const m = aiGridMap(G, n, w, h); for (let i = 0; i < m.length; i++) m[i] = cap(m[i]); return m; });
      return [field ? field.e1 : 0, field ? field.e2 : 0].map(v => new Float32Array(ww * hh).fill(p.autoPSF ? cap(v) : 0));
    };
    const deconv = async (chs, ww, hh, fw, job0, tag = '', map = null, ratios = null) => {
      const D = [], shp = shapeOf(ww, hh, !!map);
      for (let c = 0; c < chs.length; c++) {
        const st = aiNorm(chs[c], ww, hh), sj = job0.sub(c / chs.length, (c + 1) / chs.length), cond = condOf(fw, ww, hh, map, ratios ? ratios[c] : 1);
        const o = await aiInfer(rec, [aiToZ(chs[c], st), cond, ...shp], ww, hh, sj, `Acies${tag} ${chs.length > 1 ? 'Kanal ' + (c + 1) : ''}`.trim());
        D.push(aiFromZ(o[0], st));
      }
      return D;
    };
    let chans = p.lumOnly && rgb ? [L] : img.ch.slice(0, Math.min(3, img.nc)), j0 = 0.03, mapScale = 1;
    // Elongation (gleich gerichtet) irgendwo im Feld deutlich? → Sterne nach dem Netz entlang der Verzerrung runden
    const doRound = p.autoPSF && p.roundStars && field && field.n >= 10 && elong(field) >= 0.06;
    const ratios = chans.length === 3 ? [0, 1, 2].map(chanRatio) : null;
    // Große PSF (z. B. verkleinerte oder unscharfe Aufnahmen): zuerst verkleinert schärfen, wo die PSF im Trainingsbereich liegt,
    // die Korrektur hochskalieren und danach in voller Auflösung nachschärfen
    const k = f > 9.5 ? Math.min(8, Math.ceil(f / 4.5)) : 1;
    if (k > 1 && Math.min(w, h) / k >= 48) {
      const w2 = Math.floor(w / k), h2 = Math.floor(h / k), small = chans.map(c => resampleAreaCh(c, w, h, w2, h2));
      const Ds = await deconv(small, w2, h2, f / k, ctx.job.sub(0.03, 0.2), ` 1/${k}`, null, ratios);
      chans = chans.map((c, i) => { const d = new Float32Array(w2 * h2); for (let q = 0; q < d.length; q++) d[q] = Ds[i][q] - small[i][q]; const up = aiUpsample(d, w2, h2, w, h), o = new Float32Array(w * h); for (let q = 0; q < o.length; q++) o[q] = clamp01(c[q] + up[q]); return o; });
      const Lp = chans.length === 1 ? chans[0] : (() => { const t = img.clone(); for (let c = 0; c < chans.length; c++) t.ch[c] = chans[c]; return luminanceOf(t); })();
      const ps2 = psfSummary(Lp, w, h, detectStars(Lp, w, h, { sensitivity: 8, maxStars: 300, maxEcc: 0.85, maxFWHM: 24 }), 40, 'moffat');
      const f2 = ps2 && ps2.n >= 3 && ps2.fwhm > 0 ? ps2.fwhm : f / 1.5;
      ctx.log(`Acies: große PSF – erst in 1/${k} Auflösung geschärft (FWHM ${f.toFixed(1)} → ${f2.toFixed(1)} px), dann in voller Auflösung`);
      mapScale = f2 / f; f = f2; j0 = 0.2;
    }
    if (f < 1.25 || f > 9) ctx.log(`Acies: FWHM ${f.toFixed(2)} px liegt außerhalb des Trainingsbereichs (1,25–9 px) – wird begrenzt`, 'warn');
    const fc = Math.min(9, Math.max(1.25, f)), map = G ? aiGridMap(G, 'f', w, h, mapScale) : null;
    const twoPass = !p.correctOnly && p.fwhmNonstellar > 0, jm = twoPass ? (j0 + 0.88) / 2 : 0.88;
    const D = await deconv(chans, w, h, fc, ctx.job.sub(j0, jm), '', map, ratios);
    // eigene PSF für nichtstellare Strukturen (zweiter Durchlauf mit fester FWHM)
    const DN = twoPass ? await deconv(chans, w, h, p.fwhmNonstellar, ctx.job.sub(jm, 0.88), ' (Nichtstellares)') : D;
    await ctx.job.step(0.9, 'Sternmaske');
    const { mask, count } = aiStarMask(L, w, h, Math.min(30, Math.max(fc, f0)));
    ctx.log(`Acies: ${count} Sterne in der Sternmaske`);
    if (doRound) {
      // Netz-Ergebnis messen und die verbliebene, gleich gerichtete Elongation der Sterne zurückrechnen (ein Durchgang mit
      // 12 Richardson-Lucy-Schritten: mehr Schritte oder ein längerer Kern runden die Außenbereiche kaum besser, erzeugen aber Ringe)
      await ctx.job.step(0.9, 'Längliche Sterne runden');
      const t = img.clone(); for (let c = 0; c < D.length; c++) t.ch[c] = D[c];
      const FD = aiPsfField(img, D.length === 1 ? D[0] : luminanceOf(t)); // ohne Kanäle: vom Bild wird nur die Größe gebraucht
      if (FD.n >= 10 && elong(FD) >= 0.06) {
        const r = await aiRoundStars(D, w, h, p.localPSF && FD.n >= 40 ? FD.grid : null, FD, mask, ctx.job.sub(0.9, 0.98));
        for (let c = 0; c < D.length; c++) D[c] = r.chs[c];
        ctx.log(`Acies: längliche Sterne gerundet – Elongation nach dem Netz ${elong(FD).toFixed(2)} bei ${(((Math.atan2(FD.e2, FD.e1) / 2) * 180 / Math.PI + 180) % 180).toFixed(0)}° (${r.tiles} Kacheln)`);
      }
    }
    if (p.correctOnly) {
      // Nur korrigieren: das scharfe, korrigierte Ergebnis wieder rund auf die gemessene FWHM bringen (keine Schärfung)
      const Ld = D.length === 1 ? D[0] : (() => { const t = img.clone(); for (let c = 0; c < D.length; c++) t.ch[c] = D[c]; return luminanceOf(t); })();
      const fo = aiImageFWHM(Ld, w, h), fout = fo.n >= 10 ? fo.fwhm : Math.min(fc, 1.6);
      for (let c = 0; c < D.length; c++) {
        const r = D.length === 3 && ratios ? ratios[c] : 1, sig = new Float32Array(w * h);
        for (let i = 0; i < sig.length; i++) { const ft = (map ? map[i] : f) * r; sig[i] = Math.sqrt(Math.max(0, ft * ft - fout * fout)) / 2.3548; }
        D[c] = aiVarBlur(D[c], w, h, sig);
      }
      ctx.log(`Acies: nur korrigiert – Sterne rund auf die gemessene FWHM gebracht (Netz-Ergebnis ${fout.toFixed(2)} px)`);
    }
    const res = img.clone(), aS = p.correctOnly ? 1 : p.sharpenStars, aN = p.correctOnly ? 1 : p.sharpenNonstellar;
    if (chans.length === 1 && rgb) {
      const d = D[0], dn = DN[0];
      for (let i = 0; i < w * h; i++) { const dl = aS * mask[i] * (d[i] - L[i]) + aN * (1 - mask[i]) * (dn[i] - L[i]); for (let c = 0; c < 3; c++) res.ch[c][i] = clamp01(img.ch[c][i] + dl); }
    } else {
      for (let c = 0; c < D.length; c++) { const x = img.ch[c], o = res.ch[c], d = D[c], dn = DN[c]; for (let i = 0; i < w * h; i++) o[i] = clamp01(x[i] + aS * mask[i] * (d[i] - x[i]) + aN * (1 - mask[i]) * (dn[i] - x[i])); }
    }
    // Sternhalos: Ring um die Sterne gegen ein sternloses Hintergrundmodell (morphologisches Öffnen) heller/dunkler
    if (!p.correctOnly && Math.abs(p.adjustHalos) > 0.005) {
      const rO = Math.max(2, Math.ceil(2.5 * fc)), big = gaussBlur(morphFilter(mask, w, h, true, 'circle', Math.max(2, Math.ceil(2 * fc))), w, h, 1.5);
      for (let c = 0; c < res.nc; c++) {
        const o = res.ch[c], bgm = gaussBlur(morphFilter(morphFilter(o, w, h, false, 'circle', rO), w, h, true, 'circle', rO), w, h, 1);
        for (let i = 0; i < w * h; i++) { const hm = clamp01(big[i] - 0.7 * mask[i]); if (hm > 0) o[i] = clamp01(o[i] + p.adjustHalos * hm * Math.max(0, o[i] - bgm[i])); }
      }
    }
    return res;
  }
});

// Bildfeld-PSF: Sterngröße, Elongation und Farbfehler in neun Bereichen (Ecken, Ränder, Mitte) – zeigt Verkippung,
// Bildfeldwölbung, Koma/Astigmatismus in den Ecken und Farbquerfehler; dazu ein 3×3-Mosaik der Bereiche
defProc({
  id: 'PSFField', cat: 'analysis', short: 'Feld', kind: 'create',
  desc: 'Misst die Sterne über das ganze Bildfeld (Moffat-Fits) und vergleicht Ecken, Ränder und Mitte: FWHM, Elongation und Ausrichtung je Bereich, Farbquerfehler und Unschärfe je Farbkanal. Erzeugt ein 3×3-Mosaik der neun Bereiche zum Vergleichen.',
  params: [pInt('panel', 'Kachelgröße (px, 0 = automatisch)', 0, 0, 1024), pBool('mosaic', 'Mosaik erzeugen', true)],
  run(img, p, ctx) {
    const w = img.w, h = img.h, L = luminanceOf(img), F = aiPsfField(img, L, { channels: img.nc >= 3, maxN: 600 });
    if (F.n < 5) throw new Error('Zu wenige messbare Sterne');
    const ps = Math.min(Math.floor(Math.min(w, h) / 3), p.panel > 0 ? p.panel : clamp(Math.round(Math.min(w, h) / 5), 48, 400));
    const xs = [0, Math.round((w - ps) / 2), w - ps], ys = [0, Math.round((h - ps) / 2), h - ps];
    const names = ['oben links', 'oben', 'oben rechts', 'links', 'Mitte', 'rechts', 'unten links', 'unten', 'unten rechts'], rows = [], fr = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      // Sterne im Bereich (für mehr Sterne auf die anderthalbfache Größe erweitert)
      const m = ps / 4, sel = F.fits.filter(q => q.x >= xs[i] - m && q.x < xs[i] + ps + m && q.y >= ys[j] - m && q.y < ys[j] + ps + m);
      let c2 = 0, s2 = 0; for (const q of sel) { const an = 2 * q.th * Math.PI / 180; c2 += q.e * Math.cos(an); s2 += q.e * Math.sin(an); }
      const f = sel.length >= 3 ? aiMedian(sel.map(q => q.f)) : NaN; fr.push(f);
      rows.push([t(names[j * 3 + i]), sel.length >= 3 ? fmt(f, 2) : '–', sel.length >= 3 ? fmt(aiMedian(sel.map(q => q.e)), 2) : '–', sel.length >= 3 ? fmt(((Math.atan2(s2, c2) / 2 * 180 / Math.PI) + 180) % 180, 0) + '°' : '–', String(sel.length)]);
    }
    rows.push([t('Gesamt'), fmt(F.fwhm, 2), fmt(F.ecc, 2), '', String(F.n)]);
    const corners = [fr[0], fr[2], fr[6], fr[8]].filter(Number.isFinite);
    if (corners.length >= 2) rows.push([t('Ecken: Unterschied (Verkippung)'), fmt(100 * (Math.max(...corners) / Math.min(...corners) - 1), 0) + ' %', '', '', '']);
    if (Number.isFinite(fr[4]) && corners.length) rows.push([t('Ecken gegenüber Mitte (Bildfeldwölbung)'), (aiMedian(corners) >= fr[4] ? '+' : '') + fmt(100 * (aiMedian(corners) / fr[4] - 1), 0) + ' %', '', '', '']);
    if (F.chan) {
      rows.push([t('FWHM je Kanal R / G / B (relativ)'), F.chan.map(c => fmt(c.ratio, 2)).join(' / '), '', '', '']);
      const ca = F.pairs && F.pairs.length >= 12 ? aiLateralCA(F.pairs, w, h) : [null, null];
      if (ca[0] || ca[1]) rows.push([t('Farbquerfehler Rot / Blau (Ecke, px)'), ca.map(c => c ? fmt(c.max, 2) : '–').join(' / '), '', '', '']);
    }
    const out = { report: { title: `PSFField · ${ctx.viewId}`, columns: ['Bereich', 'FWHM (px)', 'Elongation', 'Winkel', 'Sterne'], rows }, overlay: { stars: F.fits.map(q => ({ x: q.x, y: q.y, fwhm: q.f })) } };
    if (p.mosaic) {
      const g = Math.max(2, Math.round(ps / 60)), M = new Img(3 * ps + 2 * g, 3 * ps + 2 * g, img.nc);
      for (let c = 0; c < img.nc; c++) {
        const C = img.ch[c], O = M.ch[c]; O.fill(minMaxOf(C)[0]);
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) for (let y = 0; y < ps; y++) O.set(C.subarray((ys[j] + y) * w + xs[i], (ys[j] + y) * w + xs[i] + ps), (j * (ps + g) + y) * M.w + i * (ps + g));
      }
      out.outputs = [{ id: ctx.viewId + '_feld', img: M }];
    }
    return out;
  }
});

// ---------- KI-Labor: Training im Browser ----------
const AI_MODES = {
  ne2ne: { net: 'noise', label: 'Ein verrauschtes Bild (Neighbor2Neighbor)', loss: 'l2', needT: false, crop: P => 2 * P },
  n2n: { net: 'noise', label: 'Zwei Bilder mit unabhängigem Rauschen (Noise2Noise)', loss: 'l2', needT: true, crop: P => P },
  synthnoise: { net: 'noise', label: 'Rauscharmes Bild + simuliertes Rauschen', loss: 'l1', needT: false, crop: P => P },
  pair: { net: 'star', label: 'Bild + sternlose Version (Paar)', loss: 'l1', needT: true, crop: P => P },
  synthstars: { net: 'star', label: 'Sternloses Bild + simulierte Sterne', loss: 'l1', needT: false, crop: P => P },
  blur: { net: 'blur', label: 'Eigene lineare Aufnahme (selbstüberwacht)', loss: 'l1', needT: false, crop: P => 2 * (P + 16) }
};
const aiModeOpts = net => Object.entries(AI_MODES).filter(([, m]) => m.net === net).map(([k, m]) => [k, m.label]);
let _aiTrainer = null;
defProc({
  id: 'KILabor', cat: 'ai', short: 'KI', kind: 'global', widget: 'ailab', main: true,
  desc: 'Trainiert Lenis, Caelum oder Acies mit deinen eigenen Aufnahmen weiter (Feintuning im Browser, in einem Hintergrund-Worker). Jedes Training legt eine neue Version an, die in diesem Browser gespeichert und sofort aktiv wird; frühere eigene Versionen und alle Werksversionen bleiben wählbar (Export/Import als JSON). Rauschen: aus einem einzelnen verrauschten Bild (Neighbor2Neighbor) oder zwei Bildern mit unabhängigem Rauschen (z. B. zwei Halbstapel aus ImageIntegration). Sterne: Bild + sternlose Version oder sternloses Bild + simulierte Sterne. Schärfe: selbstüberwacht aus einer linearen Aufnahme.',
  params: [pSel('net', 'Netz', 'noise', [['noise', 'Lenis – Rauschen'], ['star', 'Caelum – Sterne'], ['blur', 'Acies – Schärfe']], { g: 'Netz & Daten' }),
    pSel('modeNoise', 'Trainingsdaten', 'ne2ne', aiModeOpts('noise'), { g: 'Netz & Daten', when: p => p.net === 'noise' }),
    pSel('modeStar', 'Trainingsdaten', 'pair', aiModeOpts('star'), { g: 'Netz & Daten', when: p => p.net === 'star' }),
    pSel('modeBlur', 'Trainingsdaten', 'blur', aiModeOpts('blur'), { g: 'Netz & Daten', when: p => p.net === 'blur' }),
    pView('src', 'Bild (Eingabe / Bild A)', { g: 'Netz & Daten' }),
    pView('tgt', 'Ziel (sternlos / Bild B)', { g: 'Netz & Daten', when: p => AI_MODES[aiModeOf(p)].needT }),
    pInt('steps', 'Trainingsschritte', 150, 5, 5000, { g: 'Training' }), pInt('batch', 'Ausschnitte je Schritt', 4, 1, 16, { g: 'Training' }),
    pSel('patch', 'Ausschnittgröße', '64', [['48', '48 px'], ['64', '64 px'], ['96', '96 px'], ['128', '128 px']], { g: 'Training' }),
    pNum('lr', 'Lernrate', 2e-4, 1e-5, 3e-3, 1e-5, { g: 'Training', log: true, digits: 5 }),
    pSel('init', 'Startgewichte', 'current', [['current', 'Aktives Modell (Feintuning)'], ['werk', 'Werksmodell']], { g: 'Training' })],
  async run(img, p, ctx) {
    const mode = aiModeOf(p), md = AI_MODES[mode], net = md.net, info = AI_NETS[net];
    const A = ctx.getView(p.src); let B = null;
    if (md.needT) { B = ctx.getView(p.tgt); if (!A.img.sameSize(B.img) || A.img.nc !== B.img.nc) throw new Error('Bild und Ziel müssen gleich groß sein und gleich viele Kanäle haben'); if (A.id === B.id) throw new Error('Bild und Ziel müssen verschiedene Bilder sein'); }
    const P = +p.patch, img0 = A.img, w = img0.w, h = img0.h, need = md.crop(P);
    if (w < need || h < need) throw new Error(`Bild zu klein für ${P}-px-Ausschnitte (mindestens ${need}×${need} px)`);
    const base = await aiGetModel(net, p.init === 'werk' ? 'werk' : 'auto');
    let fwhm = 3;
    if (mode === 'blur') {
      const r = aiImageFWHM(luminanceOf(img0), w, h);
      if (r.n >= 10) fwhm = r.fwhm; ctx.log(`KI-Labor: PSF-FWHM des Bildes ${fwhm.toFixed(2)} px (${r.n} Sterne) – scharfe Vorlage durch 2×2-Binning: ${(fwhm / 2).toFixed(2)} px`);
    }
    // Normierung wie bei der Anwendung: Median und Rauschen des ganzen Bildes je Kanal
    const C = mode === 'blur' ? img0.nc : Math.min(3, img0.nc), stats = img0.ch.slice(0, C).map(c => aiNorm(c, w, h));
    const nCrops = Math.max(24, Math.min(256, Math.ceil(p.steps * p.batch / 3))), CS = Math.min(Math.min(w, h), Math.max(need, Math.min(256, 2 * need)));
    const bank = [];
    let rs = 2463534242; const rnd = () => { rs ^= rs << 13; rs ^= rs >>> 17; rs ^= rs << 5; return (rs >>> 0) / 4294967296; };
    for (let k = 0; k < nCrops; k++) {
      const x0 = Math.floor(rnd() * (w - CS + 1)), y0 = Math.floor(rnd() * (h - CS + 1)), cut = im => Array.from({ length: C }, (_, c) => { const o = new Float32Array(CS * CS), s = im.ch[c]; for (let y = 0; y < CS; y++) o.set(s.subarray((y0 + y) * w + x0, (y0 + y) * w + x0 + CS), y * CS); return o; });
      bank.push({ c: C, w: CS, h: CS, d: cut(img0), t: B ? cut(B.img) : null, m: stats.map(s => s.m), s: stats.map(s => s.sq || s.s) }); // 8-Bit: Untergrenze für σ
    }
    const cfg = { mode, cin: base.spec.arch.cin || info.cin, cout: info.cout, patch: P, batch: p.batch, steps: p.steps, lr: p.lr, loss: md.loss, fwhm, aberr: mode === 'blur' ? 0.5 : 0, drizzle: mode === 'blur' ? 0.1 : 0, galaxies: 0 /* simulierte Galaxien verschlechtern bisher die Entfernung echter Sterne – nur über tools/train_ai.py --galaxies */, seed: (Date.now() & 0x7fffffff) | 1 };
    ctx.log(`KI-Labor: ${info.title} · ${md.label} · ${nCrops} Ausschnitte à ${CS}² px · ${p.steps} Schritte × ${p.batch} × ${P}² px · Start: ${aiModelLabel(base)}`);
    const src = rsCore.toString() + '\n' + nnCore.toString() + '\n' + nnTrainWorkerMain.toString() + '\nnnTrainWorkerMain();';
    let worker;
    try { worker = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' }))); }
    catch (e) { throw new Error('Training benötigt Web-Worker – in dieser Umgebung nicht verfügbar'); }
    _aiTrainer = worker;
    const t0 = now(), hist = [];
    aiNotify({ type: 'start', net, steps: p.steps });
    let last = base.flat, stopped = false, first = null, lastAvg = null;
    const result = await new Promise((resolve, reject) => {
      const poll = setInterval(() => { if (ctx.job.isCancelled && !stopped) { stopped = true; worker.postMessage({ cmd: 'stop' }); ctx.log('KI-Labor: Stopp angefordert – aktueller Stand wird gespeichert …'); } }, 200);
      worker.onmessage = e => {
        const d = e.data;
        if (d.type === 'progress') {
          hist.push(d.avg); if (first === null) first = d.loss; lastAvg = d.avg;
          const eta = d.step > 2 ? (d.sec / d.step) * (p.steps - d.step) : 0;
          if (ctx.job.root.onProgress) ctx.job.root.onProgress(d.step / p.steps, `${t('Schritt')} ${d.step}/${p.steps} · ${t('Verlust')} ${d.avg.toFixed(4)}${eta ? ' · ~' + fmtDur(eta) : ''}`);
          aiNotify({ type: 'progress', net, step: d.step, steps: p.steps, loss: d.loss, avg: d.avg });
        } else if (d.type === 'weights') last = d.flat;
        else if (d.type === 'done') { clearInterval(poll); resolve(d); }
        else if (d.type === 'error') { clearInterval(poll); reject(new Error('Training: ' + d.message)); }
      };
      worker.onerror = err => { clearInterval(poll); reject(new Error('Training-Worker: ' + (err.message || 'Fehler – evtl. zu wenig Speicher'))); };
      worker.postMessage({ cmd: 'train', spec: base.spec, flat: base.flat, bank, cfg, rust: rsKernel() ? RS.mod : null });
    }).catch(e => { aiNotify({ type: 'end', net }); throw e; }).finally(() => { worker.terminate(); _aiTrainer = null; });
    const steps = result.steps || 0, dur = (now() - t0) / 1000;
    if (!steps) { aiNotify({ type: 'end', net }); throw new Error('Training beendet, bevor ein Schritt abgeschlossen war'); }
    const prevSteps = base.kind === 'eigen' ? (base.meta.steps || 0) : 0;
    const meta = { net, mode, modeLabel: md.label, steps: prevSteps + steps, views: [A.id, B && B.id].filter(Boolean).join(' + '), date: aiToday(),
      base: aiVersionName(base), loss: lastAvg, fwhm: mode === 'blur' ? fwhm : undefined };
    const { ok: saved, rec: nrec } = await aiSaveCustom(net, base.spec, result.flat || last, meta);
    aiNotify({ type: 'end', net, hist });
    ctx.log(`KI-Labor: ${steps} Schritte in ${fmtDur(dur)} · Verlust ${first !== null ? first.toFixed(4) : '–'} → ${lastAvg !== null ? lastAvg.toFixed(4) : '–'}${stopped ? ' (vorzeitig gestoppt)' : ''} · ${t('neue Version „{0}“ angelegt und aktiv', aiVersionName(nrec))}${saved ? '' : ' (' + t('nur für diese Sitzung – Browserspeicher nicht verfügbar') + ')'}`, 'ok');
    return { report: { title: 'KI-Labor – ' + info.title, columns: ['Modus', 'Schritte', 'Verlust Anfang', 'Verlust Ende', 'Dauer'], rows: [[md.label, String(steps), first !== null ? first.toFixed(4) : '–', lastAvg !== null ? lastAvg.toFixed(4) : '–', fmtDur(dur)]] } };
  }
});
// Sterngröße eines Bildes für das Acies-Training: Median der Moffat-Anpassungen an bis zu 400 Sterne aller Helligkeiten
// (nur die hellsten Sterne wären aufgebläht, in Nebeln würden Filamente als Sterne gemessen)
function aiImageFWHM(L, w, h) {
  let fws = aiStarFits(L, w, h, 400, 0.5).map(q => q.r.fwhm);
  const [cLo, cHi] = aiCompactRange(fws); fws = fws.filter(f => f >= cLo && f <= cHi).sort((a, b) => a - b);
  return { fwhm: fws.length ? fws[fws.length >> 1] : 3, n: fws.length };
}
function aiModeOf(p) { return p.net === 'star' ? p.modeStar : p.net === 'blur' ? p.modeBlur : p.modeNoise; }
function fmtDur(s) { s = Math.round(s); return s < 90 ? s + ' s' : s < 5400 ? Math.round(s / 60) + ' min' : (s / 3600).toFixed(1) + ' h'; }
async function aiExportModel(net, id = 'auto') {
  const rec = await aiGetModel(net, id), info = AI_NETS[net], dt = rec.kind === 'eigen' ? 'f32' : 'f16';
  const d = { format: 'sidera-unet-1', net, arch: rec.spec.arch, layers: rec.spec.layers, dtype: dt, weights: NN.encodeFlat(rec.flat, dt), meta: Object.assign({}, rec.meta, { exported: new Date().toISOString(), source: rec.kind }) };
  await saveBlob(`${info.file}-${rec.kind}-${rec.n}.json`, new Blob([JSON.stringify(d)], { type: 'application/json' }));
}
async function aiImportModel(file) {
  const d = JSON.parse(await file.text());
  if (d.format !== 'sidera-unet-1') throw new Error('Keine Sidera-KI-Modelldatei');
  const net = d.net || (d.meta && d.meta.net); if (!AI_NETS[net]) throw new Error('Unbekanntes Netz in der Datei');
  const ref = aiFactory(net).spec;
  if (JSON.stringify(ref.layers) !== JSON.stringify(d.layers)) throw new Error(t('Architektur passt nicht zu {0}', AI_NETS[net].title));
  const flat = NN.decodeFlat(d); NN.build({ arch: d.arch, layers: d.layers }, flat);
  const { rec } = await aiSaveCustom(net, { arch: d.arch, layers: d.layers }, flat, Object.assign({}, d.meta, { imported: aiToday() }), 'import');
  return { net, rec };
}
function aiCreditsBody() {
  const rows = AI_DATA_CREDITS.map(r => el('tr', {}, ...r.map(c => el('td', { text: c }))));
  return el('div', {},
    el('p', { text: 'Die Werksmodelle von Lenis, Caelum und Acies wurden für Sidera mit diesen echten astronomischen Aufnahmen vortrainiert (aus öffentlichen Beispieldatensätzen; jeweils rechts der Herkunftsort). Ergänzend wurden Rauschen, Sterne und PSFs simuliert, weil sich für Sternentfernung und Schärfung keine perfekten Zielbilder messen lassen. In einer zweiten Trainingsrunde kamen hinzu: helle Sterne mit langen Beugungsspikes, Halos und Reflexringen (Caelum), Fokusfehler, Nachführfehler, Astigmatismus und Koma (Acies) sowie ein Verlust, der Strukturen der Objekte stärker gewichtet (Lenis). Die Netze sind klein (≈ 340 000 Parameter je Netz) und auf einer CPU trainiert – sie erreichen nicht die Qualität großer kommerzieller Werkzeuge, lassen sich aber im KI-Labor mit eigenen Aufnahmen verbessern.' }),
    el('div', { class: 'report-wrap' }, el('table', { class: 'report' }, el('thead', {}, el('tr', {}, el('th', { text: 'Daten' }), el('th', { text: 'Quelle / Danksagung' }), el('th', { text: 'Bezug über' }), el('th', { text: 'Netze' }))), el('tbody', {}, ...rows))),
    el('p', { class: 'muted sm', text: 'The Digitized Sky Surveys were produced at the Space Telescope Science Institute under U.S. Government grant NAG W-2166. This publication makes use of data products from the Two Micron All Sky Survey, the Wide-field Infrared Survey Explorer and the Spitzer Space Telescope (NASA/JPL-Caltech).' }));
}
