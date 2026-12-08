// Prüft den Updater der Desktop-App ohne Electron: electron und electron-updater werden nachgebildet.
// Aufruf: node test/desktop_updater_test.js
const Module = require('module'), path = require('path');
let isOnline = false, dialogs = [], checks = 0, checkImpl = null, timers = [];
const fakeElectron = {
  app: { isPackaged: true, getVersion: () => '1.0.0', getPath: () => require('os').tmpdir() },
  dialog: { showMessageBox: async o => { dialogs.push(o.message); return { response: 1 }; } },
  shell: { openExternal: async () => {} },
  net: { isOnline: () => isOnline }
};
const fakeUpdater = { autoUpdater: { on() {}, setFeedURL() {}, checkForUpdates: () => { checks++; return checkImpl(); }, downloadUpdate: async () => {}, quitAndInstall() {} } };
const origResolve = Module._resolveFilename;
Module._resolveFilename = function (req, ...a) { return req === 'electron' || req === 'electron-updater' ? req : origResolve.call(this, req, ...a); };
require.cache.electron = { id: 'electron', filename: 'electron', loaded: true, exports: fakeElectron };
require.cache['electron-updater'] = { id: 'electron-updater', filename: 'electron-updater', loaded: true, exports: fakeUpdater };
// Zeitgeber abfangen: nur merken, nicht ablaufen lassen
const realSetTimeout = global.setTimeout;
global.setTimeout = (f, ms) => { if (ms >= 60e3) { timers.push(ms); return { unref() {} }; } return realSetTimeout(f, ms); };
const updater = require(path.join(__dirname, '..', 'desktop', 'updater.js'));
updater.init({ getWindow: () => null, getLang: async () => 'de', timeout: 400 });

let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
(async () => {
  // 1) offline: kein Netz → keine Prüfung, kein Dialog, in einer Minute erneut nachsehen
  await updater.auto();
  ok(checks === 0 && dialogs.length === 0 && timers.at(-1) === 60e3, `offline: Start ohne Prüfung und ohne Meldung, nächster Versuch in ${timers.at(-1) / 1000} s`);
  // 2) Netz da, aber Server nicht erreichbar → still, in 15 Minuten erneut
  isOnline = true; checkImpl = () => Promise.reject(new Error('net::ERR_NAME_NOT_RESOLVED'));
  await updater.auto();
  ok(checks === 1 && dialogs.length === 0 && timers.at(-1) === 15 * 60e3, `Server nicht erreichbar: keine Meldung, nächster Versuch in ${timers.at(-1) / 60e3} min`);
  // 3) Prüfung hängt → Zeitlimit (im Programm 30 s, hier 0,4 s), der Start wird nie blockiert
  checkImpl = () => new Promise(() => {});
  const t0 = Date.now(); const r = await updater.check({ manual: false });
  ok(r.status === 'error' && /Zeitüberschreitung/.test(r.message) && Date.now() - t0 < 2000, `hängende Prüfung nach ${Date.now() - t0} ms abgebrochen`);
  // 4) aktuell → nach sechs Stunden erneut
  checkImpl = async () => ({ isUpdateAvailable: false, updateInfo: { version: '1.0.0' } });
  await updater.auto();
  ok(dialogs.length === 0 && timers.at(-1) === 6 * 3600e3, 'aktuell: keine Meldung, erneut in 6 h');
  // 5) Update verfügbar → Dialog; „Später“ → in dieser Sitzung nicht noch einmal fragen
  checkImpl = async () => ({ isUpdateAvailable: true, updateInfo: { version: '1.1.0', releaseNotes: '<p>Neu</p>' } });
  await updater.auto(); const n1 = dialogs.length; await updater.auto();
  ok(n1 === 1 && dialogs.length === 1 && /1\.1\.0/.test(dialogs[0]), `Update 1.1.0 angeboten (${dialogs[0]}), nach „Später“ nicht erneut`);
  // 6) manuell offline → Hinweis
  isOnline = false; const r6 = await updater.check({ manual: true });
  ok(r6.status === 'offline' && dialogs.at(-1) === 'Keine Internetverbindung.', 'manuell ohne Netz: Hinweis „Keine Internetverbindung.“');
  console.log(fails ? `${fails} Updater-Test(s) fehlgeschlagen` : 'Updater-Tests bestanden');
  process.exit(fails ? 1 : 0);
})();
