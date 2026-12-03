// Schmale Brücke zur Web-App: Version abfragen und Update-Prüfung auslösen.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('SideraDesktop', {
  platform: process.platform,
  version: () => ipcRenderer.invoke('sidera:version'),
  checkForUpdates: () => ipcRenderer.invoke('sidera:check-updates')
});
