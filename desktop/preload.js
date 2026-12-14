// Schmale Brücke zur Web-App: Version abfragen, Update-Prüfung auslösen, Ladeschritte an den Startbanner melden.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('SideraDesktop', {
  platform: process.platform,
  version: () => ipcRenderer.invoke('sidera:version'),
  checkForUpdates: () => ipcRenderer.invoke('sidera:check-updates'),
  startup: (text, frac, ready, models) => ipcRenderer.send('sidera:startup', {
    text: typeof text === 'string' ? text : null, frac: typeof frac === 'number' ? frac : null, ready: !!ready, models: typeof models === 'string' ? models : null
  })
});
