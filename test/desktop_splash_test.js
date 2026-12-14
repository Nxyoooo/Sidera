// Prüft das Startfenster (Banner) der Desktop-App ohne Electron: electron und electron-updater werden nachgebildet,
// Zeitgeber laufen auf einer virtuellen Uhr. Aufruf: node test/desktop_splash_test.js
const Module = require('module'), path = require('path'), fs = require('fs'), os = require('os');
const MAIN = path.join(__dirname, '..', 'desktop', 'main.js'), UPD = path.join(__dirname, '..', 'desktop', 'updater.js');

// ---------- virtuelle Uhr ----------
let now = 1e12, timers = [];
const realNow = Date.now;
Date.now = () => now;
global.setTimeout = (f, ms = 0) => { const t = { at: now + ms, f, unref() { return t; } }; timers.push(t); return t; };
global.clearTimeout = t => { timers = timers.filter(x => x !== t); };
const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
async function advance(ms) {
  const end = now + ms;
  for (;;) {
    await flush();
    timers.sort((a, b) => a.at - b.at);
    const t = timers[0]; if (!t || t.at > end) break;
    timers.shift(); now = Math.max(now, t.at); t.f();
  }
  now = end; await flush();
}

// ---------- nachgebildetes Electron ----------
let E, wins, ipc, appEv, splashFails;
class Emitter {
  constructor() { this._on = {}; }
  on(ev, f) { (this._on[ev] = this._on[ev] || []).push({ f, once: false }); return this; }
  once(ev, f) { (this._on[ev] = this._on[ev] || []).push({ f, once: true }); return this; }
  emit(ev, ...a) { const l = this._on[ev] || []; this._on[ev] = l.filter(h => !h.once); for (const h of l) h.f(...a); }
}
class FakeWC extends Emitter {
  constructor() { super(); this.js = []; }
  executeJavaScript(code) { this.js.push(code); return Promise.resolve(); }
  setWindowOpenHandler() {}
  toggleDevTools() {}
}
class FakeWin extends Emitter {
  constructor(o) { super(); this.o = o; this.log = []; this.shown = false; this.destroyed = false; this.webContents = new FakeWC(); wins.push(this); }
  get isSplash() { return /splash/.test(this.url || '') || this.o.frame === false; }
  loadURL(u) { this.url = u; return splashFails && /splash\.html/.test(u) ? Promise.reject(new Error('ERR_FILE_NOT_FOUND')) : Promise.resolve(); }
  show() { this.log.push('show'); this.shown = true; }
  focus() { this.log.push('focus'); }
  maximize() { this.log.push('maximize' + (this.shown ? '' : ' (unsichtbar)')); }
  close() { if (this.destroyed) return; this.log.push('close'); this.destroyed = true; this.emit('close'); this.emit('closed'); }
  isDestroyed() { return this.destroyed; }
  isMaximized() { return false; } isMinimized() { return false; } isFullScreen() { return false; }
  getNormalBounds() { return { x: 0, y: 0, width: 1200, height: 800 }; }
  static getAllWindows() { return wins.filter(w => !w.destroyed); }
}
function freshElectron(userData) {
  wins = []; ipc = {}; appEv = {}; splashFails = false;
  E = {
    app: { name: 'Sidera', isPackaged: false, whenReady: () => Promise.resolve(), requestSingleInstanceLock: () => true, quit() {}, getVersion: () => '1.1.0',
      getLocale: () => 'de', getPath: () => userData, on: (ev, f) => { appEv[ev] = f; } },
    BrowserWindow: FakeWin,
    protocol: { registerSchemesAsPrivileged() {}, handle() {} },
    net: { fetch: async () => ({}), isOnline: () => false },
    shell: { openExternal: async () => {} },
    Menu: { setApplicationMenu() {}, buildFromTemplate: t => t },
    ipcMain: { handle() {}, on: (ch, f) => { ipc[ch] = f; } },
    dialog: { showErrorBox() {}, showMessageBox: async () => ({ response: 1 }) },
    session: { defaultSession: { setPermissionRequestHandler(f) { E._permReq = f; }, setPermissionCheckHandler(f) { E._permCheck = f; } } }
  };
  require.cache.electron = { id: 'electron', filename: 'electron', loaded: true, exports: E };
}
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...a) { return req === 'electron' || req === 'electron-updater' ? req : origResolve.call(this, req, ...a); };
require.cache['electron-updater'] = { id: 'electron-updater', filename: 'electron-updater', loaded: true,
  exports: { autoUpdater: { on() {}, setFeedURL() {}, checkForUpdates: async () => ({}), downloadUpdate: async () => {}, quitAndInstall() {} } } };

async function start(state = { width: 1300, height: 820, maximized: true }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sidera-splash-'));
  fs.writeFileSync(path.join(dir, 'window.json'), JSON.stringify(state));
  freshElectron(dir); timers = [];
  delete require.cache[MAIN]; delete require.cache[UPD];
  require(MAIN); await flush();
  const splash = wins.find(w => w.o.frame === false), main = wins.find(w => w.o.webPreferences && w.o.webPreferences.preload);
  return { splash, main };
}
const send = m => ipc['sidera:startup']({}, m);

let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
(async () => {
  // 1) normaler Start: Banner zuerst, Hauptfenster unsichtbar; Ladeschritte gehen an den Banner; „fertig“ → nach 1,5 s umschalten
  let { splash, main } = await start();
  ok(wins.indexOf(splash) === 0 && splash.o.show === false && main.o.show === false, 'Banner-Fenster wird vor dem Hauptfenster angelegt, beide zunächst unsichtbar');
  // Berechtigungen: nur Schreiben in die Zwischenablage, alles andere (Kamera, Mikrofon, Standort …) abgelehnt
  const perm = p => new Promise(r => E._permReq(null, p, r));
  ok(E._permReq && E._permCheck && await perm('clipboard-sanitized-write') === true && await perm('media') === false && await perm('geolocation') === false
     && await perm('notifications') === false && E._permCheck(null, 'media') === false, 'Berechtigungen gesperrt (nur Zwischenablage erlaubt)');
  { const wc = new FakeWC(); appEv['web-contents-created']({}, wc); let prevented = false; wc.emit('will-attach-webview', { preventDefault: () => { prevented = true; } }); ok(prevented, '<webview> wird blockiert'); }
  ok(/^sidera:\/\/app\/splash\.html\?standalone=1&v=1\.1\.0$/.test(splash.url), 'Banner lädt splash.html mit Programmversion: ' + splash.url);
  splash.emit('ready-to-show');
  ok(splash.shown && !main.shown, 'Banner erscheint sofort, Hauptfenster bleibt verborgen');
  main.emit('ready-to-show'); await advance(200);
  ok(!main.shown, 'Hauptfenster geladen, wartet aber auf die Meldung der Web-App');
  send({ text: 'Suche nach neuen KI-Versionen …', frac: 0.7 }); send({ models: 'NoiseX 4 · StarX 2 · BlurX 3' });
  const js = splash.webContents.js.join('\n');
  ok(js.includes('sideraSplash.status("Suche nach neuen KI-Versionen …",0.7)') && js.includes('sideraSplash.models("NoiseX 4 · StarX 2 · BlurX 3")'), 'Ladeschritte und Versionen erscheinen im Banner');
  send({ text: '"); require("child_process"); ("', frac: 0.8 });
  ok(splash.webContents.js.at(-1) === 'window.sideraSplash && sideraSplash.status("\\"); require(\\"child_process\\"); (\\"",0.8)', 'Texte werden sicher als Zeichenkette übergeben (keine Code-Einschleusung)');
  send({ text: 'x'.repeat(500) }); send('kaputt'); send(null); send({ frac: 'x' });
  ok(splash.webContents.js.at(-1).length < 260 && splash.webContents.js.length === 4, 'lange Texte gekürzt, ungültige Meldungen ignoriert');
  await advance(300); send({ ready: true, frac: 1 });
  await advance(100);
  ok(!main.shown && !splash.destroyed, '„fertig“ nach 0,6 s: Banner bleibt bis 1,5 s stehen');
  await advance(1000);
  ok(main.shown && splash.destroyed, 'nach 1,5 s: Hauptfenster sichtbar, Banner geschlossen');
  ok(main.log.join(',') === 'maximize (unsichtbar),show,focus', 'maximiert erst beim Umschalten (sonst wäre es sofort sichtbar): ' + main.log.join(','));
  send({ text: 'spät', frac: 1 }); await advance(10);
  ok(true, 'Meldungen nach dem Schließen des Banners stören nicht');
  await advance(20e3);
  ok(main.log.filter(x => x === 'show').length === 1, 'Ersatz-Zeitgeber (15 s) zeigt das Fenster nicht doppelt');

  // 2) Web-App meldet sich nie (Startfehler): spätestens 15 s nach dem Laden erscheint das Hauptfenster
  ({ splash, main } = await start({ width: 1000, height: 700, maximized: false }));
  splash.emit('ready-to-show'); main.emit('ready-to-show');
  await advance(14e3);
  ok(!main.shown, 'ohne Meldung nach 14 s noch verborgen');
  await advance(1.2e3);
  ok(main.shown && splash.destroyed && !main.log.some(x => x.startsWith('maximize')), 'ohne Meldung nach 15 s sichtbar (nicht maximiert, wie gespeichert)');

  // 3) Hauptseite lädt nicht: sofort zeigen (Fehlerseite statt ewigem Banner)
  ({ splash, main } = await start());
  splash.emit('ready-to-show'); await advance(2000);
  main.webContents.emit('did-fail-load'); await advance(10);
  ok(main.shown && splash.destroyed, 'Ladefehler der Hauptseite: Fenster erscheint sofort');

  // 4) Banner-Seite fehlt: Hauptfenster trotzdem zeigen
  delete require.cache[MAIN]; delete require.cache[UPD];
  { const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sidera-splash-')); freshElectron(dir); splashFails = true; timers = []; require(MAIN); await flush(); }
  main = wins.find(w => w.o.webPreferences && w.o.webPreferences.preload); await advance(10);
  ok(main && main.shown, 'splash.html fehlt: Hauptfenster erscheint ohne Banner');

  // 5) Fertig-Meldung, bevor der Banner überhaupt sichtbar ist: kein Warten, Banner erscheint nicht mehr
  ({ splash, main } = await start());
  send({ ready: true }); await advance(10);
  splash.emit('ready-to-show');
  ok(main.shown && !splash.shown, 'sehr schneller Start: Hauptfenster sofort, Banner bleibt aus');

  // 6) macOS: alle Fenster zu, Dock-Symbol → neues Fenster erscheint
  for (const w of wins) w.close();
  appEv.activate(); await advance(10);
  const w2 = FakeWin.getAllWindows().find(w => w.o.webPreferences && w.o.webPreferences.preload);
  ok(w2 && w2.shown, 'nach „activate“ ohne Fenster: neues Hauptfenster sichtbar');

  Date.now = realNow;
  console.log(fails ? `${fails} Startbanner-Test(s) fehlgeschlagen` : 'Startbanner-Tests (Desktop) bestanden');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
