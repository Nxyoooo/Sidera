// =====================================================================
//  Sidera Desktop: Electron-Hülle um die Web-App (dist/index.html).
//  Die App wird über das eigene Protokoll sidera://app/ geladen – so bleibt
//  der Ursprung über Updates hinweg gleich und Einstellungen sowie im
//  KI-Labor trainierte Modelle (localStorage/IndexedDB) bleiben erhalten.
// =====================================================================
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain, dialog, session, screen } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const updater = require('./updater');
const alpaca = require('./alpaca_bridge');
const indi = require('./indi_bridge');
const ascom = require('./ascom_bridge');
const stel = require('./stellarium_bridge');

const APP_DIR = path.join(__dirname, 'app');
const START_URL = 'sidera://app/index.html';

protocol.registerSchemesAsPrivileged([{
  scheme: 'sidera',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
}]);

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let win = null, splash = null, splashT0 = 0, revealed = false, startMax = false;

// ---------- Fenstergröße merken ----------
const winStateFile = () => path.join(app.getPath('userData'), 'window.json');
function loadWinState() {
  let st; try { st = JSON.parse(fs.readFileSync(winStateFile(), 'utf8')); } catch (e) { st = null; }
  if (!st || typeof st !== 'object') return { width: 1440, height: 900, maximized: true };
  // Position verwerfen, wenn dort kein Bildschirm mehr ist (z. B. zweiter Monitor abgezogen) – das Fenster wäre sonst unsichtbar
  try {
    const seen = screen.getAllDisplays().some(d => { const a = d.workArea; return st.x < a.x + a.width - 80 && st.x + (st.width || 0) > a.x + 80 && st.y >= a.y - 20 && st.y < a.y + a.height - 40; });
    if (!seen) { delete st.x; delete st.y; }
  } catch (e) { /* ohne Bildschirmangaben unverändert */ }
  return st;
}
function saveWinState() {
  if (!win || win.isDestroyed()) return;
  const b = win.getNormalBounds();
  try { fs.writeFileSync(winStateFile(), JSON.stringify({ ...b, maximized: win.isMaximized() })); } catch (e) { /* egal */ }
}

// ---------- Dateien der Web-App ausliefern ----------
// Content-Security-Policy für die Seiten der App: Skripte nur aus der App selbst (eingebettet) und Web-Worker aus blob:,
// keine fremden Skripte, Frames, Formulare oder Plug-ins; Netzzugriffe der Seite nur per HTTPS (KI-Modelle)
const CSP = ["default-src 'none'", "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:", "worker-src 'self' blob:", "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:", "font-src 'self' data:", "media-src 'self' data: blob:", "connect-src 'self' data: blob: https:",
  "object-src 'none'", "base-uri 'none'", "form-action 'none'", "frame-src 'none'", "frame-ancestors 'none'"].join('; ');
function serveApp() {
  protocol.handle('sidera', async req => {
    let u, p;
    try { u = new URL(req.url); p = decodeURIComponent(u.pathname); } catch (e) { return new Response('Ungültige Adresse', { status: 400 }); }
    if (p === '/' || p === '') p = '/index.html';
    const file = path.normalize(path.join(APP_DIR, p));
    if (u.host !== 'app' || !file.startsWith(APP_DIR + path.sep)) return new Response('Nicht gefunden', { status: 404 });
    const res = await net.fetch(pathToFileURL(file).toString());
    if (!/\.html?$/i.test(file)) return res;
    const h = new Headers(res.headers); h.set('Content-Security-Policy', CSP); h.set('X-Content-Type-Options', 'nosniff');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  });
}
// Berechtigungen: Die App braucht nur das Schreiben in die Zwischenablage – Kamera, Mikrofon, Standort, Benachrichtigungen usw. ablehnen
const ALLOWED_PERMISSIONS = new Set(['clipboard-sanitized-write']);
function lockPermissions() {
  const ses = session.defaultSession;
  ses.setPermissionRequestHandler((wc, perm, cb) => cb(ALLOWED_PERMISSIONS.has(perm)));
  ses.setPermissionCheckHandler((wc, perm) => ALLOWED_PERMISSIONS.has(perm));
}
// Keine eingebetteten <webview>-Elemente und keine weiteren Fenster aus beliebigen Inhalten
app.on('web-contents-created', (e, wc) => {
  wc.on('will-attach-webview', ev => ev.preventDefault());
});

// ---------- Sprache der Oberfläche (für die Update-Dialoge) ----------
async function uiLang() {
  try {
    if (win && !win.isDestroyed()) return await win.webContents.executeJavaScript('typeof I18N !== "undefined" ? I18N.lang : "de"');
  } catch (e) { /* Seite noch nicht bereit */ }
  const l = (app.getLocale() || 'de').slice(0, 2);
  return ['de', 'en', 'ru'].includes(l) ? l : 'en';
}

// ---------- Menü ----------
function buildMenu() {
  if (process.platform !== 'darwin') { Menu.setApplicationMenu(null); return; } // Sidera hat eine eigene Menüleiste
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: app.name, submenu: [
      { role: 'about' }, { label: 'Nach Updates suchen …', click: () => updater.check({ manual: true }) },
      { type: 'separator' }, { role: 'hide' }, { role: 'hideOthers' }, { role: 'unhide' }, { type: 'separator' }, { role: 'quit' }] },
    { role: 'editMenu' },
    { label: 'Ansicht', submenu: [{ role: 'reload' }, { role: 'toggleDevTools' }, { type: 'separator' }, { role: 'resetZoom' }, { role: 'zoomIn' }, { role: 'zoomOut' }, { type: 'separator' }, { role: 'togglefullscreen' }] },
    { role: 'windowMenu' }
  ]));
}

// ---------- Startbanner ----------
// Eigenes kleines Fenster, das sofort erscheint, während das Hauptfenster (unsichtbar) die Web-App lädt.
// Die Web-App meldet ihre Ladeschritte über die Brücke (preload.js → 'sidera:startup'); ist sie fertig,
// erscheint das Hauptfenster und der Banner schließt (frühestens nach 1,5 s, spätestens 15 s nach dem Laden).
function createSplash() {
  splash = new BrowserWindow({
    width: 640, height: 360, useContentSize: true, frame: false, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    show: false, center: true, backgroundColor: '#1b1a19', title: 'Sidera', icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }
  });
  splash.once('ready-to-show', () => { if (splash && !revealed) { splash.show(); splashT0 = Date.now(); } });
  splash.on('closed', () => { splash = null; });
  splash.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  splash.webContents.on('will-navigate', e => e.preventDefault());
  splash.loadURL('sidera://app/splash.html?standalone=1&v=' + encodeURIComponent(app.getVersion())).catch(() => revealMain());
}
function splashCall(fn, ...args) {
  if (!splash || splash.isDestroyed()) return;
  splash.webContents.executeJavaScript(`window.sideraSplash && sideraSplash.${fn}(${args.map(a => JSON.stringify(a ?? null)).join(',')})`).catch(() => { /* Banner schon zu */ });
}
function revealMain() {
  if (revealed) return; revealed = true;
  const wait = splashT0 ? Math.max(0, 1500 - (Date.now() - splashT0)) : 0;
  setTimeout(() => {
    if (win && !win.isDestroyed()) { if (startMax) win.maximize(); win.show(); win.focus(); }
    if (splash && !splash.isDestroyed()) splash.close();
  }, wait);
}

function createWindow() {
  const st = loadWinState();
  win = new BrowserWindow({
    width: st.width || 1440, height: st.height || 900, x: st.x, y: st.y,
    minWidth: 900, minHeight: 600, backgroundColor: '#262624', title: 'Sidera', show: false, // wie das Erscheinungsbild „Dunkel“ (Standard)
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }
  });
  startMax = !!st.maximized; // maximize() würde das Fenster sofort zeigen – erst nach dem Startbanner
  // Falls die Web-App ihr „fertig“ nicht meldet (z. B. Fehler beim Start): spätestens 15 s nach dem Laden zeigen
  win.once('ready-to-show', () => { if (!splash) revealMain(); else setTimeout(revealMain, 15e3); });
  win.webContents.once('did-fail-load', () => revealMain());
  win.on('close', saveWinState);
  win.on('closed', () => { win = null; });

  // Links ins Web im Standardbrowser öffnen, die App selbst nie wegnavigieren
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith('sidera://app/')) { e.preventDefault(); if (/^https?:\/\//.test(url)) shell.openExternal(url); }
  });
  // Unter Windows/Linux ohne Menü: F11 Vollbild, Strg+Umschalt+I Entwicklerwerkzeuge
  win.webContents.on('before-input-event', (e, inp) => {
    if (inp.type !== 'keyDown') return;
    if (inp.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    if (inp.key.toLowerCase() === 'i' && inp.shift && (inp.control || inp.meta)) { win.webContents.toggleDevTools(); e.preventDefault(); }
  });
  // Bei jedem Start nach Updates suchen, kurz nachdem die Oberfläche steht – ohne Internet startet Sidera einfach so,
  // die Prüfung wird nachgeholt, sobald eine Verbindung besteht
  win.webContents.once('did-finish-load', () => setTimeout(() => updater.auto(), 2500));
  win.loadURL(START_URL);
}

app.whenReady().then(() => {
  lockPermissions();
  serveApp();
  buildMenu();
  updater.init({ getWindow: () => win, getLang: uiLang });
  ipcMain.handle('sidera:version', () => app.getVersion());
  ipcMain.handle('sidera:check-updates', () => updater.check({ manual: true }));
  // Gerätesteuerung (Alpaca): nur für Seiten der App selbst; die Brücke prüft Adresse (lokales Netz) und Pfad
  const fromApp = e => { try { return new URL(e.senderFrame.url).protocol === 'sidera:'; } catch (er) { return false; } };
  ipcMain.handle('sidera:alpaca', (e, req) => { if (!fromApp(e)) throw new Error('Nicht erlaubt'); return alpaca.request(req); });
  ipcMain.handle('sidera:alpaca-discover', (e, o) => (fromApp(e) ? alpaca.discover({ timeout: o && +o.timeout }) : []));
  // INDI (Linux, macOS, Raspberry Pi, StellarMate …): TCP nur ins lokale Netz, nur INDI-Befehle; Daten gehen an das
  // öffnende Fenster. Beim Neuladen oder Schließen des Fensters werden seine Verbindungen getrennt.
  const indiOwners = new Set();
  ipcMain.handle('sidera:indi-open', (e, o) => {
    if (!fromApp(e)) throw new Error('Nicht erlaubt');
    const wc = e.sender, owner = wc.id;
    if (!indiOwners.has(owner)) {
      indiOwners.add(owner);
      wc.once('destroyed', () => { indiOwners.delete(owner); indi.closeAll(owner); });
      wc.on('did-start-navigation', d => { if (d && d.isMainFrame && !d.isSameDocument) indi.closeAll(owner); });
    }
    return indi.open(owner, o && o.host, o && o.port, (id, type, data) => { if (!wc.isDestroyed()) wc.send('sidera:indi-event', { id, type, data }); });
  });
  ipcMain.handle('sidera:indi-send', (e, id, text) => { if (!fromApp(e)) throw new Error('Nicht erlaubt'); return indi.send(e.sender.id, id, text); });
  ipcMain.handle('sidera:indi-close', (e, id) => (fromApp(e) ? indi.close(e.sender.id, id) : false));
  // ASCOM-Treiber (Windows): über den Hilfsprozess desktop/ascom; die Brücke prüft jede Anfrage
  ipcMain.handle('sidera:ascom', (e, req) => { if (!fromApp(e)) throw new Error('Nicht erlaubt'); return ascom.call(req); });
  // Stellarium: Fernsteuerung (HTTP, nur lokales Netz, nur drei Adressen) und Teleskop-Server auf 127.0.0.1 –
  // GoTo-Befehle aus Stellarium gehen nur an das Fenster, das den Server gestartet hat
  ipcMain.handle('sidera:stel-http', (e, req) => { if (!fromApp(e)) throw new Error('Nicht erlaubt'); return stel.request(req); });
  let stelOwner = null; const stelWatched = new Set(); // Kennung des Fensters, das den Server betreibt
  const stelStopIf = id => { if (stelOwner === id) { stel.stopServer(); stelOwner = null; } };
  ipcMain.handle('sidera:stel-server', async (e, o) => {
    if (!fromApp(e)) throw new Error('Nicht erlaubt');
    const wc = e.sender, id = wc.id;
    if (!(o && o.on)) { if (stelOwner === null || stelOwner === id) stelStopIf(stelOwner); return stel.serverState(); }
    if (!stelWatched.has(id)) {
      stelWatched.add(id);
      wc.once('destroyed', () => { stelWatched.delete(id); stelStopIf(id); });
      wc.on('did-start-navigation', d => { if (d && d.isMainFrame && !d.isSameDocument) stelStopIf(id); });
    }
    stelOwner = id;
    await stel.startServer(o.port, m => { if (stelOwner === id && !wc.isDestroyed()) wc.send('sidera:stel-event', m); });
    return stel.serverState();
  });
  ipcMain.handle('sidera:stel-pos', (e, ra, dec) => (fromApp(e) && stelOwner === e.sender.id ? stel.sendPos(+ra, +dec) : 0));
  // Aufnahmen speichern: Ordner nur per Dialog wählbar, Dateinamen ohne Pfad, vorhandene Dateien werden nie überschrieben
  let captureDir = null;
  ipcMain.handle('sidera:capture-dir', async e => {
    if (!fromApp(e)) throw new Error('Nicht erlaubt');
    const lang = await uiLang().catch(() => 'en');
    const r = await dialog.showOpenDialog(win, { title: lang === 'de' ? 'Ordner für Aufnahmen' : lang === 'ru' ? 'Папка для снимков' : 'Folder for captures', properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    captureDir = r.filePaths[0]; return captureDir;
  });
  ipcMain.handle('sidera:capture-write', async (e, name, data) => {
    if (!fromApp(e)) throw new Error('Nicht erlaubt');
    if (!captureDir) throw new Error('Kein Ordner gewählt');
    const n = String(name || '');
    // nur einfache Namen; unter Windows keine Gerätenamen (CON, NUL, COM1 …)
    if (!/^[A-Za-z0-9_+-][A-Za-z0-9_+.-]{0,150}\.(fits|fit|xisf|tif|tiff|png)$/i.test(n) || n.includes('..') || /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(n)) throw new Error('Ungültiger Dateiname');
    if (!(data instanceof Uint8Array) || data.length > 4 * 1024 * 1024 * 1024) throw new Error('Ungültige Daten');
    const dot = n.lastIndexOf('.');
    for (let k = 0; k < 1000; k++) {
      const file = path.join(captureDir, k ? n.slice(0, dot) + '_' + k + n.slice(dot) : n);
      if (path.dirname(file) !== captureDir) throw new Error('Ungültiger Dateiname');
      try { await fs.promises.writeFile(file, data, { flag: 'wx' }); return path.basename(file); } catch (er) { if (er.code !== 'EEXIST') throw er; }
    }
    throw new Error('Zu viele gleichnamige Dateien');
  });
  ipcMain.on('sidera:startup', (e, m) => {
    if (!m || typeof m !== 'object') return;
    if (typeof m.models === 'string') splashCall('models', m.models.slice(0, 120));
    if (typeof m.text === 'string' || typeof m.frac === 'number') splashCall('status', typeof m.text === 'string' ? m.text.slice(0, 160) : null, typeof m.frac === 'number' ? m.frac : null);
    if (m.ready) revealMain();
  });
  createSplash();
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) { revealed = false; createWindow(); revealMain(); } });
}).catch(e => { dialog.showErrorBox('Sidera', String(e && e.stack || e)); app.quit(); });

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
// Geräte sauber trennen (ASCOM-Hilfsprozesse trennen ihre Treiber beim Beenden selbst)
app.on('will-quit', () => { indi.closeAll(); ascom.shutdown(); stel.stopServer(); });
