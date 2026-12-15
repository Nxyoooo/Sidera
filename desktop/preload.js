// Schmale Brücke zur Web-App: Version abfragen, Update-Prüfung auslösen, Ladeschritte an den Startbanner melden,
// Geräte steuern (Alpaca und INDI im lokalen Netz, ASCOM-Treiber unter Windows).
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('SideraDesktop', {
  platform: process.platform,
  version: () => ipcRenderer.invoke('sidera:version'),
  checkForUpdates: () => ipcRenderer.invoke('sidera:check-updates'),
  // Gerätesteuerung über ASCOM Alpaca im lokalen Netz (siehe alpaca_bridge.js)
  alpaca: req => ipcRenderer.invoke('sidera:alpaca', req),
  alpacaDiscover: timeout => ipcRenderer.invoke('sidera:alpaca-discover', { timeout }),
  // INDI-Server im lokalen Netz (siehe indi_bridge.js); Ereignisse: { id, type: 'data'|'close', data }
  indiOpen: (host, port) => ipcRenderer.invoke('sidera:indi-open', { host: String(host), port: +port || 7624 }),
  indiSend: (id, text) => ipcRenderer.invoke('sidera:indi-send', +id, String(text)),
  indiClose: id => ipcRenderer.invoke('sidera:indi-close', +id),
  onIndi: cb => {
    const f = (e, m) => { if (m && typeof m === 'object') cb({ id: m.id, type: m.type, data: m.data }); };
    ipcRenderer.on('sidera:indi-event', f);
    return () => ipcRenderer.removeListener('sidera:indi-event', f);
  },
  // ASCOM-Treiber unter Windows (siehe ascom_bridge.js)
  ascom: req => ipcRenderer.invoke('sidera:ascom', req),
  // Stellarium (siehe stellarium_bridge.js): Fernsteuerung per HTTP und Teleskop-Server; Ereignisse { kind: 'goto'|'clients', … }
  stellarium: req => ipcRenderer.invoke('sidera:stel-http', req),
  stelServer: (on, port) => ipcRenderer.invoke('sidera:stel-server', { on: !!on, port: +port || 10001 }),
  stelPos: (ra, dec) => ipcRenderer.invoke('sidera:stel-pos', +ra, +dec),
  onStel: cb => {
    const f = (e, m) => { if (m && typeof m === 'object') cb({ kind: String(m.kind), ra: +m.ra, dec: +m.dec, n: +m.n }); };
    ipcRenderer.on('sidera:stel-event', f);
    return () => ipcRenderer.removeListener('sidera:stel-event', f);
  },
  captureDir: () => ipcRenderer.invoke('sidera:capture-dir'),
  captureWrite: (name, data) => ipcRenderer.invoke('sidera:capture-write', String(name), data instanceof Uint8Array ? data : new Uint8Array(data)),
  startup: (text, frac, ready, models) => ipcRenderer.send('sidera:startup', {
    text: typeof text === 'string' ? text : null, frac: typeof frac === 'number' ? frac : null, ready: !!ready, models: typeof models === 'string' ? models : null
  })
});
