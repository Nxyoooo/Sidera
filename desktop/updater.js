// =====================================================================
//  Updater: prüft bei jedem Start (und auf Wunsch) die GitHub-Releases.
//  Windows und Linux (AppImage) laden das Update herunter und installieren
//  es nach Rückfrage. macOS kann nur signierte Programme selbst ersetzen –
//  ohne Developer-ID-Signatur wird die Release-Seite zum Download geöffnet.
//  SIDERA_UPDATE_URL=<url> nutzt einen eigenen Update-Server (zum Testen),
//  SIDERA_NO_UPDATE=1 schaltet die automatische Prüfung ab.
// =====================================================================
const { app, dialog, shell } = require('electron');
const { autoUpdater } = require('electron-updater');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const REPO = 'Nxyoooo/Sidera';
const TXT = {
  de: {
    title: 'Sidera-Update', available: 'Sidera {0} ist verfügbar.', installed: 'Installiert ist Version {0}.',
    now: 'Jetzt aktualisieren', later: 'Später', skip: 'Diese Version überspringen', download: 'Herunterladen',
    macManual: 'Die neue Version wird im Browser heruntergeladen. Danach die DMG öffnen und Sidera in den Programme-Ordner ziehen.',
    manual: 'Die neue Version wird im Browser heruntergeladen. Danach das Installationsprogramm starten.',
    ready: 'Sidera {0} wurde heruntergeladen.', readyDetail: 'Zum Installieren wird Sidera neu gestartet. Ungespeicherte Bilder vorher speichern!',
    restart: 'Jetzt neu starten', onQuit: 'Beim Beenden installieren',
    upToDate: 'Sidera ist aktuell.', upToDateDetail: 'Version {0} ist die neueste Version.',
    failed: 'Die Update-Prüfung ist fehlgeschlagen.', notes: 'Neu in dieser Version:', ok: 'OK'
  },
  en: {
    title: 'Sidera update', available: 'Sidera {0} is available.', installed: 'Installed version: {0}.',
    now: 'Update now', later: 'Later', skip: 'Skip this version', download: 'Download',
    macManual: 'The new version will be downloaded in your browser. Then open the DMG and drag Sidera into the Applications folder.',
    manual: 'The new version will be downloaded in your browser. Then run the installer.',
    ready: 'Sidera {0} has been downloaded.', readyDetail: 'Sidera will restart to install it. Save unsaved images first!',
    restart: 'Restart now', onQuit: 'Install on quit',
    upToDate: 'Sidera is up to date.', upToDateDetail: 'Version {0} is the latest version.',
    failed: 'Checking for updates failed.', notes: 'What’s new:', ok: 'OK'
  },
  ru: {
    title: 'Обновление Sidera', available: 'Доступна Sidera {0}.', installed: 'Установлена версия {0}.',
    now: 'Обновить сейчас', later: 'Позже', skip: 'Пропустить эту версию', download: 'Скачать',
    macManual: 'Новая версия будет скачана в браузере. Затем откройте DMG и перетащите Sidera в папку «Программы».',
    manual: 'Новая версия будет скачана в браузере. Затем запустите установщик.',
    ready: 'Sidera {0} загружена.', readyDetail: 'Для установки Sidera перезапустится. Сначала сохраните несохранённые изображения!',
    restart: 'Перезапустить', onQuit: 'Установить при выходе',
    upToDate: 'Установлена последняя версия Sidera.', upToDateDetail: 'Версия {0} — самая новая.',
    failed: 'Не удалось проверить обновления.', notes: 'Что нового:', ok: 'OK'
  }
};

let ctx = { getWindow: () => null, getLang: async () => 'de' };
let lang = 'de', busy = false;
const tr = (k, ...a) => ((TXT[lang] || TXT.en)[k] || TXT.de[k]).replace(/\{(\d)\}/g, (m, i) => (a[i] !== undefined ? a[i] : m));

// ---------- gemerkter Zustand (übersprungene Version) ----------
const stateFile = () => path.join(app.getPath('userData'), 'update-state.json');
function loadState() { try { return JSON.parse(fs.readFileSync(stateFile(), 'utf8')); } catch (e) { return {}; } }
function saveState(s) { try { fs.writeFileSync(stateFile(), JSON.stringify(s)); } catch (e) { /* egal */ } }

function enabled() {
  if (process.env.SIDERA_NO_UPDATE) return false;
  return app.isPackaged || !!process.env.SIDERA_UPDATE_URL;
}

// Kann sich das Programm selbst ersetzen?
function canSelfInstall() {
  if (process.env.SIDERA_UPDATE_URL && !app.isPackaged) return Promise.resolve(false);
  if (process.platform === 'win32') return Promise.resolve(true);
  if (process.platform === 'linux') return Promise.resolve(!!process.env.APPIMAGE);
  if (process.platform !== 'darwin') return Promise.resolve(false);
  // macOS: nur mit Developer-ID-Signatur (Squirrel.Mac prüft die Signatur des Updates)
  const bundle = path.resolve(app.getPath('exe'), '..', '..', '..');
  return new Promise(res => execFile('codesign', ['-dv', '--verbose=2', bundle], (err, so, se) => res(!err && /Authority=Developer ID Application/.test(String(se) + String(so)))));
}

function plainNotes(n) {
  if (!n) return '';
  if (Array.isArray(n)) n = n.map(x => x.note || '').join('\n');
  const s = String(n).replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|li|h\d)>/gi, '\n').replace(/<li>/gi, '• ').replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/\n{3,}/g, '\n\n').trim();
  return s.length > 700 ? s.slice(0, 700) + ' …' : s;
}

async function box(opts) {
  const w = ctx.getWindow();
  const o = { title: tr('title'), noLink: true, ...opts };
  return w && !w.isDestroyed() ? dialog.showMessageBox(w, o) : dialog.showMessageBox(o);
}
function setProgress(v) { const w = ctx.getWindow(); if (w && !w.isDestroyed()) w.setProgressBar(v); }

function init(c) {
  ctx = { ...ctx, ...c };
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.logger = null;
  if (process.env.SIDERA_UPDATE_URL) {
    autoUpdater.forceDevUpdateConfig = !app.isPackaged;
    autoUpdater.setFeedURL({ provider: 'generic', url: process.env.SIDERA_UPDATE_URL });
  }
  autoUpdater.on('download-progress', p => setProgress(Math.max(0.01, (p.percent || 0) / 100)));
}

async function check({ manual = false } = {}) {
  if (busy || (!manual && !enabled())) return { status: busy ? 'busy' : 'disabled' };
  busy = true;
  try {
    lang = await ctx.getLang();
    if (!app.isPackaged && !process.env.SIDERA_UPDATE_URL) {
      await box({ type: 'info', message: tr('upToDate'), detail: tr('upToDateDetail', app.getVersion()) + ' (Entwicklungsversion – Updates nur in der installierten App)', buttons: [tr('ok')] });
      return { status: 'dev' };
    }
    const r = await autoUpdater.checkForUpdates();
    const info = r && r.updateInfo;
    if (!r || !r.isUpdateAvailable || !info) {
      if (manual) await box({ type: 'info', message: tr('upToDate'), detail: tr('upToDateDetail', app.getVersion()), buttons: [tr('ok')] });
      return { status: 'current' };
    }
    const st = loadState();
    if (!manual && st.skip === info.version) return { status: 'skipped', version: info.version };
    const self = await canSelfInstall();
    const notes = plainNotes(info.releaseNotes);
    const detail = tr('installed', app.getVersion()) + (self ? '' : '\n\n' + tr(process.platform === 'darwin' ? 'macManual' : 'manual')) + (notes ? '\n\n' + tr('notes') + '\n' + notes : '');
    const { response } = await box({ type: 'info', message: tr('available', info.version), detail, buttons: [self ? tr('now') : tr('download'), tr('later'), tr('skip')], defaultId: 0, cancelId: 1 });
    if (response === 2) { saveState({ ...st, skip: info.version }); return { status: 'skipped', version: info.version }; }
    if (response !== 0) return { status: 'later', version: info.version };
    if (!self) { await shell.openExternal(`https://github.com/${REPO}/releases/tag/v${info.version}`); return { status: 'browser', version: info.version }; }
    setProgress(0.01);
    await autoUpdater.downloadUpdate();
    setProgress(-1);
    const d = await box({ type: 'info', message: tr('ready', info.version), detail: tr('readyDetail'), buttons: [tr('restart'), tr('onQuit')], defaultId: 0, cancelId: 1 });
    if (d.response === 0) setImmediate(() => autoUpdater.quitAndInstall(false, true));
    return { status: 'downloaded', version: info.version };
  } catch (e) {
    setProgress(-1);
    console.error('Update-Prüfung:', e && e.message);
    if (manual) await box({ type: 'warning', message: tr('failed'), detail: String(e && e.message || e).slice(0, 400), buttons: [tr('ok')] });
    return { status: 'error', message: String(e && e.message || e) };
  } finally { busy = false; }
}

module.exports = { init, check };
