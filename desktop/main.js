// =====================================================================
//  Sidera Desktop: Electron-Hülle um die Web-App (dist/index.html).
//  Die App wird über das eigene Protokoll sidera://app/ geladen – so bleibt
//  der Ursprung über Updates hinweg gleich und Einstellungen sowie im
//  KI-Labor trainierte Modelle (localStorage/IndexedDB) bleiben erhalten.
// =====================================================================
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const updater = require('./updater');

const APP_DIR = path.join(__dirname, 'app');
const START_URL = 'sidera://app/index.html';

protocol.registerSchemesAsPrivileged([{
  scheme: 'sidera',
  privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true }
}]);

if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let win = null;

// ---------- Fenstergröße merken ----------
const winStateFile = () => path.join(app.getPath('userData'), 'window.json');
function loadWinState() {
  try { return JSON.parse(fs.readFileSync(winStateFile(), 'utf8')); } catch (e) { return { width: 1440, height: 900, maximized: true }; }
}
function saveWinState() {
  if (!win || win.isDestroyed()) return;
  const b = win.getNormalBounds();
  try { fs.writeFileSync(winStateFile(), JSON.stringify({ ...b, maximized: win.isMaximized() })); } catch (e) { /* egal */ }
}

// ---------- Dateien der Web-App ausliefern ----------
function serveApp() {
  protocol.handle('sidera', req => {
    const u = new URL(req.url);
    let p = decodeURIComponent(u.pathname);
    if (p === '/' || p === '') p = '/index.html';
    const file = path.normalize(path.join(APP_DIR, p));
    if (u.host !== 'app' || !file.startsWith(APP_DIR + path.sep)) return new Response('Nicht gefunden', { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
}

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

function createWindow() {
  const st = loadWinState();
  win = new BrowserWindow({
    width: st.width || 1440, height: st.height || 900, x: st.x, y: st.y,
    minWidth: 900, minHeight: 600, backgroundColor: '#080b12', title: 'Sidera', show: false,
    icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false }
  });
  if (st.maximized) win.maximize();
  win.once('ready-to-show', () => win.show());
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
  serveApp();
  buildMenu();
  updater.init({ getWindow: () => win, getLang: uiLang });
  ipcMain.handle('sidera:version', () => app.getVersion());
  ipcMain.handle('sidera:check-updates', () => updater.check({ manual: true }));
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
}).catch(e => { dialog.showErrorBox('Sidera', String(e && e.stack || e)); app.quit(); });

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
