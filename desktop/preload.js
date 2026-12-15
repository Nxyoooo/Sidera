// Schmale Brücke zur Web-App: Version abfragen, Update-Prüfung auslösen, Ladeschritte an den Startbanner melden,
// Geräte im lokalen Netz ansprechen (Alpaca).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('SideraDesktop', {
  platform: process.platform,
  version: () => ipcRenderer.invoke('sidera:version'),
  checkForUpdates: () => ipcRenderer.invoke('sidera:check-updates'),
  // Gerätesteuerung über ASCOM Alpaca im lokalen Netz (siehe alpaca_bridge.js)
  alpaca: req => ipcRenderer.invoke('sidera:alpaca', req),
  alpacaDiscover: timeout => ipcRenderer.invoke('sidera:alpaca-discover', { timeout }),
  captureDir: () => ipcRenderer.invoke('sidera:capture-dir'),
  captureWrite: (name, data) => ipcRenderer.invoke('sidera:capture-write', String(name), data instanceof Uint8Array ? data : new Uint8Array(data)),
  startup: (text, frac, ready, models) => ipcRenderer.send('sidera:startup', {
    text: typeof text === 'string' ? text : null, frac: typeof frac === 'number' ? frac : null, ready: !!ready, models: typeof models === 'string' ? models : null
  })
});
