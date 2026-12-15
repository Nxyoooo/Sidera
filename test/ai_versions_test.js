// KI-Versionen: Liste, aktive Version, eigene Versionen, Modellliste (Manifest) und Download beim Start –
// mit nachgebautem fetch (liest models/ von der Platte), ohne Browser und ohne Netz.
(async () => {
  const fs = require('fs'), path = require('path'), crypto = require('crypto');
  const ROOT = process.env.SIDERA_ROOT, M = path.join(ROOT, 'models');
  let fails = 0; const ok = (c, m) => { console.log((c ? '  ok  ' : '  FEHLER ') + m); if (!c) fails++; };
  const mem = {}; globalThis.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); } };

  // 1) SHA-256: eigene Umsetzung = Node
  for (const n of [0, 1, 55, 56, 63, 64, 65, 119, 120, 1000, 100000]) {
    const b = crypto.randomBytes(n);
    if (aiSha256Js(new Uint8Array(b)) !== crypto.createHash('sha256').update(b).digest('hex')) { ok(false, 'SHA-256 bei ' + n + ' Bytes'); break; }
  }
  ok(aiSha256Js(new TextEncoder().encode('abc')) === 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad', 'SHA-256 eigene Umsetzung (Testvektoren, 0…100000 Bytes)');

  // 2) Eingebettete Versionen und Manifest passen zusammen
  const man = JSON.parse(fs.readFileSync(path.join(M, 'manifest.json'), 'utf8'));
  ok(man.format === 'sidera-models-1' && man.models.length >= 6, 'models/manifest.json gültig (' + man.models.length + ' Versionen)');
  for (const net of Object.keys(AI_NETS)) {
    const emb = AI_WEIGHTS[net], n = emb.meta.version, e = man.models.filter(x => x.net === net).sort((a, b) => b.version - a.version)[0];
    ok(e && e.version === n, `${AI_NETS[net].title}: eingebettet ist die neueste Version (${n})`);
    const file = JSON.parse(fs.readFileSync(path.join(M, e.file), 'utf8'));
    ok(file.weights === emb.weights && JSON.stringify(file.layers) === JSON.stringify(emb.layers), `${AI_NETS[net].title} ${n}: Datei und eingebettete Gewichte identisch`);
  }
  for (const e of man.models) {
    const buf = fs.readFileSync(path.join(M, e.file));
    if (buf.length !== e.bytes || crypto.createHash('sha256').update(buf).digest('hex') !== e.sha256) ok(false, 'Prüfsumme/Größe ' + e.file);
  }
  ok(true, 'Größe und SHA-256 aller Modelldateien stimmen mit dem Manifest');

  // 3) Manifest-Einträge prüfen (Pfade, Netz, Prüfsumme, Mindestversion)
  const good = { net: 'noise', version: 9, file: 'noise-v9.json', sha256: 'a'.repeat(64), minApp: APP_VERSION };
  ok(aiManifestOk(good), 'gültiger Eintrag angenommen');
  ok(!aiManifestOk({ ...good, file: '../geheim.json' }) && !aiManifestOk({ ...good, file: 'x/y.json' }) && !aiManifestOk({ ...good, file: 'a.js' }), 'Pfade außerhalb von models/ abgelehnt');
  ok(!aiManifestOk({ ...good, net: 'evil' }) && !aiManifestOk({ ...good, version: 0 }) && !aiManifestOk({ ...good, version: 1.5 }) && !aiManifestOk({ ...good, sha256: 'xyz' }), 'unbekanntes Netz, Version und Prüfsumme abgelehnt');
  ok(!aiManifestOk({ ...good, minApp: '99.0.0' }) && aiManifestOk({ ...good, minApp: '0.9.9' }), 'Mindestversion von Sidera beachtet');
  for (const e of man.models) if (!e.notes || !e.notes.de || !e.notes.en || !e.notes.ru) ok(false, 'Hinweis nicht dreisprachig: ' + e.file);
  ok(aiNotes({ de: 'a', en: 'b', ru: 'c' }) === (typeof I18N !== 'undefined' ? { de: 'a', en: 'b', ru: 'c' }[I18N.lang] : 'a') && aiNotes('nur deutsch') === 'nur deutsch' && aiNotes(undefined) === '', 'Versionshinweise dreisprachig (DE/EN/RU), alte Textform weiter lesbar');
  ok(aiVerCmp('1.10.0', '1.9.3') > 0 && aiVerCmp('1.1.0', '1.1.0') === 0 && aiVerCmp(undefined, '1.0.0') < 0, 'Versionsvergleich');

  // 4) Download mit nachgebautem fetch: nur neuere Versionen automatisch (eine gute, eine kaputte), ältere erst bei Bedarf
  const extra = {}; let calls = [], online = true, failHost = false;
  const fake = JSON.parse(fs.readFileSync(path.join(M, 'noise-v1.json'), 'utf8')); fake.meta = { ...fake.meta, version: 99, date: '2099-01-01', notes: 'Test' };
  extra['noise-v99.json'] = Buffer.from(JSON.stringify(fake));
  extra['blur-v98.json'] = Buffer.from('{"format":"sidera-unet-1","net":"blur"}'); // Prüfsumme wird absichtlich falsch eingetragen
  const manifest = () => ({ format: 'sidera-models-1', models: [...man.models,
    { net: 'noise', version: 99, file: 'noise-v99.json', bytes: extra['noise-v99.json'].length, sha256: crypto.createHash('sha256').update(extra['noise-v99.json']).digest('hex'), minApp: APP_VERSION },
    { net: 'blur', version: 98, file: 'blur-v98.json', bytes: extra['blur-v98.json'].length, sha256: 'b'.repeat(64), minApp: APP_VERSION },
    { net: 'star', version: 97, file: 'star-v97.json', bytes: 10, sha256: 'c'.repeat(64), minApp: '99.0.0' }] });
  Object.defineProperty(globalThis, 'navigator', { value: { get onLine() { return online; } }, configurable: true, writable: true });
  globalThis.fetch = async url => {
    calls.push(url);
    if (failHost) throw new TypeError('Failed to fetch');
    const f = url.replace('https://example.invalid/models/', '');
    const body = f === 'manifest.json' ? Buffer.from(JSON.stringify(manifest())) : extra[f] || (fs.existsSync(path.join(M, f)) ? fs.readFileSync(path.join(M, f)) : null);
    if (!body) return { ok: false, status: 404 };
    return { ok: true, status: 200, json: async () => JSON.parse(body.toString('utf8')), arrayBuffer: async () => body.buffer.slice(body.byteOffset, body.byteOffset + body.length) };
  };
  aiSetPrefs(p => { p.url = 'https://example.invalid/models'; });
  const embedded = Object.fromEntries(Object.keys(AI_NETS).map(k => [k, AI_WEIGHTS[k].meta.version]));
  online = false; calls = [];
  let S = await aiSyncModels();
  ok(S.state === 'offline' && calls.length === 0, 'offline: keine Anfrage, Zustand „offline“');
  online = true; failHost = true;
  S = await aiSyncModels();
  ok(S.state === 'error' && /Failed to fetch/.test(S.error), 'Server nicht erreichbar: Zustand „error“, kein Absturz');
  failHost = false; calls = [];
  const t0 = Date.now(); S = await aiSyncModels();
  ok(S.state === 'partial' && S.added.length === 1, `${S.added.length} Version(en) automatisch geladen (erwartet 1: die neuere), Zustand „${S.state}“`);
  ok(!calls.some(u => man.models.some(e => e.version < embedded[e.net] && u.endsWith('/' + e.file))), 'ältere Werksversionen nicht automatisch geladen');
  ok(S.failed.length === 1 && S.failed[0].net === 'blur' && S.failed[0].version === 98 && /Prüfsumme/.test(S.failed[0].error), 'Datei mit falscher Prüfsumme abgelehnt');
  ok(!calls.some(u => /star-v97/.test(u)), 'Version mit zu hoher Mindestversion nicht angefragt');
  ok(S.added[0].n === 99, 'neueste Version zuerst geladen');
  ok(!calls.some(u => u.endsWith(`noise-v${embedded.noise}.json`)), 'eingebettete Version nicht erneut geladen');
  const all = aiVersions('noise').map(r => r.id);
  ok(all[0] === 'werk:99' && !all.includes('werk:1'), 'Versionsliste Lenis: ' + all.join(', '));
  calls = []; S = await aiSyncModels();
  ok(S.added.length === 0 && calls.filter(u => !u.endsWith('manifest.json') && !/blur-v98/.test(u)).length === 0, 'zweiter Start: nur Modellliste, nichts doppelt geladen');

  // 5) Aktive Version
  let r = await aiGetModel('noise', 'auto');
  ok(r.id === 'werk:99' && aiActiveId('noise') === 'neu', '„immer neueste“ nimmt die neu geladene Version');
  const opts0 = aiModelOpts('noise');
  ok(opts0.findIndex(o => o[0] === 'werk:99') < opts0.findIndex(o => o[0] === 'werk:1') && /beim Anwenden geladen/.test((opts0.find(o => o[0] === 'werk:1') || [])[1]), 'Auswahlliste zeigt auch noch nicht geladene ältere Versionen (absteigend)');
  failHost = true; let err0 = null; try { await aiGetModel('noise', 'werk:2'); } catch (e) { err0 = e; } failHost = false;
  ok(err0 && /konnte nicht geladen werden/.test(err0.message), 'ältere Version ohne Verbindung: Fehler mit Grund – ' + (err0 && err0.message));
  calls = []; r = await aiGetModel('noise', 'werk:2');
  ok(r.id === 'werk:2' && r.src === 'heruntergeladen' && calls.some(u => u.endsWith('/noise-v2.json')), 'ältere Version wird beim Anwenden geladen');
  aiSetActive('noise', 'werk:2'); r = await aiGetModel('noise', 'auto');
  ok(r.id === 'werk:2' && JSON.parse(mem['sidera.aiVersions']).active.noise === 'werk:2', 'feste Version gewählt und gespeichert');
  ok((await aiGetModel('noise', 'werk')).id === 'werk:99', '„Neueste Werksversion“ unabhängig von der aktiven');
  ok((await aiGetModel('noise', 'werk:1')).id === 'werk:1', 'Prozess kann eine Version fest wählen');
  let err = null; try { await aiGetModel('noise', 'eigen:7'); } catch (e) { err = e; }
  ok(err && /nicht vorhanden/.test(err.message), 'fehlende Version: verständlicher Fehler');
  const opts = aiModelOpts('noise').map(o => o[0]);
  ok(opts[0] === 'auto' && opts[1] === 'werk' && opts.includes('werk:99') && opts.includes('werk:1'), 'Auswahlliste im Dialog: ' + opts.join(', '));
  const q = pModel('noise');
  ok(q.dyn && q.opts.length === opts.length, 'Parameter „KI-Version“ liefert die aktuelle Liste');

  // 6) Eigene Versionen: jedes Training eine neue, wird aktiv; Löschen setzt auf „neueste“ zurück
  const base = aiFactory('noise'), flat = base.flat.slice(); flat[0] += 0.01;
  const a = await aiSaveCustom('noise', base.spec, flat, { steps: 10, mode: 'ne2ne', date: '2026-12-14' });
  const b = await aiSaveCustom('noise', base.spec, flat, { steps: 20, mode: 'ne2ne', date: '2026-12-14' });
  ok(a.rec.id === 'eigen:1' && b.rec.id === 'eigen:2' && aiActiveId('noise') === 'eigen:2', 'zwei Trainings → eigene Versionen 1 und 2, die neueste ist aktiv');
  ok((await aiGetModel('noise')).id === 'eigen:2' && aiVersions('noise').filter(v => v.kind === 'eigen').length === 2, 'Prozesse benutzen die eigene Version');
  ok(await aiDeleteVersion('noise', 'eigen:2') && aiActiveId('noise') === 'neu' && !AI.vers.noise.has('eigen:2'), 'Löschen der aktiven Version → wieder neueste Werksversion');
  ok(!(await aiDeleteVersion('noise', 'werk:' + embedded.noise)), 'eingebettete Version lässt sich nicht löschen');
  ok(aiModelLabel(await aiGetModel('noise', 'eigen:1')).startsWith('Lenis · eigenes Training 1'), 'Bezeichnung eigener Versionen');

  // 7) Startablauf: wartet höchstens maxWait
  let slow = true; const of = globalThis.fetch; globalThis.fetch = async (u, o) => { if (slow) await new Promise(r2 => setTimeout(r2, 2000)); return of(u, o); };
  const t1 = Date.now(); globalThis.toast = () => {}; globalThis.log = () => {};
  const st = await aiStartupSync(null, 300);
  ok(st === 'läuft' && Date.now() - t1 < 1000, 'Start wartet höchstens die vorgegebene Zeit, Download läuft weiter');
  await AI.sync.promise; slow = false;
  aiSetPrefs(p => { p.auto = false; });
  ok((await aiStartupSync(null, 300)) === 'aus', 'automatischer Download abschaltbar');
  // Frühere Prozessnamen (bis 1.2.0) laufen weiter, tauchen aber in keiner Liste auf
  const OLD = { NoiseX: 'Lenis', StarX: 'Caelum', BlurX: 'Acies' };
  ok(Object.entries(OLD).every(([o, n]) => PROCS[o] === PROCS[n] && PROCS[n].id === n && o in PROCS && procCanon(o) === n), 'alte Namen → Lenis, Caelum, Acies');
  ok(!Object.keys(PROCS).some(k => k in OLD) && !Object.values(PROCS).some(d => /BlurX|NoiseX|StarX/.test(d.id + d.short)), 'alte Namen in keiner Prozessliste');
  ok(JSON.stringify(procDefaults('BlurX')) === JSON.stringify(procDefaults('Acies')) && procParamsMerged('NoiseX', { amount: 0.5 }).amount === procParamsMerged('Lenis', { amount: 0.5 }).amount, 'Standardwerte und Parameter über alte Namen');
  const icon = procCanonIcon({ name: 'Alt', proc: 'ProcessContainer', params: { items: [{ proc: 'NoiseX', params: {} }, { proc: 'ProcessContainer', params: { items: [{ proc: 'StarX' }] } }, { proc: 'Curves' }] } });
  ok(icon.params.items[0].proc === 'Lenis' && icon.params.items[1].params.items[0].proc === 'Caelum' && icon.params.items[2].proc === 'Curves' && procCanonIcon({ proc: 'BlurX' }).proc === 'Acies', 'Process-Icons und verschachtelte Container umgeschrieben');
  ok(procCanon('constructor') === 'constructor' && procCanon(42) === 42 && procCanon('__proto__') === '__proto__', 'unbekannte Namen bleiben unverändert');
  console.log(fails ? `\n${fails} FEHLER` : '\nAlle KI-Versions-Tests bestanden');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
