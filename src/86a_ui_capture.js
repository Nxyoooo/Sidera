// =====================================================================
//  Aufnahme (eigener Arbeitsbereich, Reiter „Aufnahme“ oben): Geräte (ASCOM Alpaca, INDI, ASCOM-Treiber unter Windows) verbinden, belichten, Live-Ansicht, Live-Stacking,
//  Fokussierer mit Autofokus, Montierung (GoTo, Nachführung, Parken), Sequenzen mit Speichern
// =====================================================================
const CAP = { dlg: null, dev: {}, info: {}, busy: false, stop: false, loop: false, stack: null, poll: null, saveDir: null, liveId: null, af: null, seq: null, filters: [] };

// Transport: im Desktop-Programm über den Hauptprozess (lokales Netz), im Browser per fetch (nur CORS-fähige Server)
async function capFetchTransport(req) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), req.timeout || 10000), h = {};
  if (req.contentType) h['Content-Type'] = req.contentType;
  if (req.accept) h.Accept = req.accept;
  try {
    const r = await fetch(req.url, { method: req.method, body: req.body || undefined, headers: h, signal: ctl.signal, cache: 'no-store' });
    return { status: r.status, contentType: r.headers.get('content-type') || '', body: new Uint8Array(await r.arrayBuffer()) };
  } catch (e) {
    throw new Error(e && e.name === 'AbortError' ? t('Zeitüberschreitung – Gerät antwortet nicht') : t('Gerät nicht erreichbar. Im Browser klappt das nur mit einem Alpaca-Server, der CORS erlaubt – sonst das Desktop-Programm verwenden.'));
  } finally { clearTimeout(tm); }
}
function capTransport() { return typeof window !== 'undefined' && window.SideraDesktop && window.SideraDesktop.alpaca ? req => window.SideraDesktop.alpaca(req) : capFetchTransport; }
const capSleep = ms => new Promise(r => setTimeout(r, ms));
// Abbruch durch den Nutzer: am Merkmal erkennen, nicht am (übersetzten) Text
const capAborted = () => Object.assign(new Error(t('Abgebrochen')), { cancelled: true });
// Pause, die „Stopp“ sofort beendet
async function capPause(ms) { for (const tEnd = now() + Math.max(0, ms || 0); now() < tEnd;) { if (CAP.stop) throw capAborted(); await capSleep(Math.min(250, Math.max(1, tEnd - now()))); } }
async function capUntil(f, ms, what) { const t0 = now(); for (;;) { if (CAP.stop) throw capAborted(); if (await f()) return; if (now() - t0 > ms) throw new Error(t('Zeitüberschreitung: {0}', what)); await capSleep(250); } }

// Wechselt in den Arbeitsbereich „Aufnahme“ (Menü, Reiter oben, Skripte)
function openCapture() { setAppMode('capture'); }
const capVisible = () => App.mode === 'capture';
// Baut das Aufnahme-Panel beim ersten Wechsel in den Arbeitsbereich auf
function buildCapture() {
  if (CAP.dlg) return;
  const root = $('#capturePanel'); if (!root) return;
  const status = el('span', { class: 'cap-status', text: 'Nicht verbunden' });
  const head = el('div', { class: 'panel-head cap-head' }, el('h2', { text: 'Aufnahme' }), status);
  const tabs = [['dev', 'Geräte'], ['cam', 'Kamera'], ['foc', 'Fokus'], ['sky', 'Himmel'], ['mount', 'Montierung'], ['seq', 'Sequenz']];
  const seg = el('div', { class: 'seg wrap cap-tabs', role: 'tablist' }), panes = {};
  const body = el('div', { class: 'cap-body' });
  for (const [k, l] of tabs) {
    const b = el('button', { class: 'seg-btn', text: l, 'data-tab': k, role: 'tab', onclick: () => show(k) }); seg.append(b);
    panes[k] = el('div', { class: 'cap-pane', 'data-pane': k, role: 'tabpanel' }); panes[k].hidden = true; body.append(panes[k]);
  }
  const logEl = el('div', { class: 'cap-log', 'aria-live': 'polite', 'data-noi18n': '' });
  const show = k => {
    if (!panes[k]) k = 'dev';
    seg.querySelectorAll('.seg-btn').forEach(b => { const on = b.dataset.tab === k; b.classList.toggle('on', on); b.setAttribute('aria-selected', on ? 'true' : 'false'); });
    for (const [p, e] of Object.entries(panes)) e.hidden = p !== k;
    store.set('capTab', k);
    skyOnTab(); // Himmelskarte statt der Bildfläche
  };
  root.append(head, el('div', { class: 'cap-tabbar' }, seg), body, logEl);
  CAP.dlg = { root, status, panes, logEl, show };
  buildCapDevices(panes.dev); buildCapCamera(panes.cam); buildCapFocus(panes.foc); buildCapMount(panes.mount); buildCapSequence(panes.seq); buildCapSky(panes.sky);
  show(store.get('capTab', 'dev'));
  capRefreshState();
}
// Beim Zurückwechseln in die Aufnahme Anzeigen (Temperatur, Position, Koordinaten) sofort auffrischen
function capOnMode(mode) { if (mode === 'capture' && CAP.tick) CAP.tick(); skyOnTab(); }
function capLog(msg, kind = 'info') {
  log('[Aufnahme] ' + msg, kind);
  if (!CAP.dlg) return;
  const line = el('div', { class: 'cap-line ' + kind, text: new Date().toLocaleTimeString().slice(0, 8) + '  ' + msg });
  CAP.dlg.logEl.prepend(line); while (CAP.dlg.logEl.children.length > 60) CAP.dlg.logEl.lastChild.remove();
}
// Meldungen aus dem Hauptprozess und dem ASCOM-Hilfsprogramm: IPC-Vorsatz entfernen, bekannte deutsche Texte übersetzen
function capMsg(e) {
  const m = String((e && e.message) || e).replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '');
  const k = /^(Kein ASCOM-Treiber|Treiber nicht registriert|Ungültiger Wert|Nicht erlaubt|Unbekannter Gerätetyp): (.{1,200})$/.exec(m);
  return k ? t(k[1] + ': {0}', k[2]) : t(m);
}
function capErr(e) { const m = capMsg(e); capLog(m, 'err'); toast(m, 'err'); }
const capRow = (label, ...kids) => el('div', { class: 'cap-row' }, el('span', { class: 'cap-lbl', text: label }), ...kids);
const capNum = (val, step, attrs = {}) => el('input', { type: 'number', class: 'inp num', value: String(val), step: String(step), inputmode: 'decimal', ...attrs });
const capVal = (inp, d = 0) => { const v = parseFloat(String(inp.value).replace(',', '.')); return Number.isFinite(v) ? v : d; };

// ---------- Geräte ----------
// Drei Treiber-Standards: Alpaca (Netzwerk, überall), INDI (TCP 7624, nur Desktop), ASCOM-COM-Treiber (nur Windows-Programm)
const CAP_KINDS = [['alpaca', 'Alpaca'], ['indi', 'INDI'], ['ascom', 'ASCOM']];
function capCanKind(k) {
  const D = (typeof window !== 'undefined' && window.SideraDesktop) || {};
  return k === 'alpaca' || (k === 'indi' && !!D.indiOpen) || (k === 'ascom' && !!D.ascom && D.platform === 'win32');
}
function buildCapDevices(p) {
  let kind = store.get('capKind', 'alpaca'); if (!capCanKind(kind)) kind = 'alpaca';
  const list = el('div', { class: 'cap-devlist' });
  const kseg = el('div', { class: 'seg cap-kind' }), subs = {};
  const kindTitle = { alpaca: 'ASCOM Alpaca: Geräte im Netzwerk (alle Systeme)', indi: 'INDI-Server: Linux, macOS, Raspberry Pi, StellarMate, Astroberry (Port 7624)', ascom: 'ASCOM-Treiber, die auf diesem Windows-PC installiert sind' };
  const kindOff = { indi: 'INDI gibt es nur im Desktop-Programm', ascom: 'ASCOM-Treiber gibt es nur im Windows-Programm' };
  const setKind = k => {
    kind = k; store.set('capKind', k); list.innerHTML = '';
    kseg.querySelectorAll('.seg-btn').forEach(b => b.classList.toggle('on', b.dataset.kind === k));
    for (const [n, e] of Object.entries(subs)) e.hidden = n !== k;
    if (k === 'ascom') loadAscom();
  };
  for (const [k, l] of CAP_KINDS) {
    const okK = capCanKind(k);
    kseg.append(el('button', { class: 'seg-btn', text: l, 'data-kind': k, title: okK ? kindTitle[k] : kindOff[k], disabled: okK ? null : '', onclick: () => setKind(k) }));
  }
  // --- Alpaca ---
  const addr = el('input', { class: 'inp cap-addr', value: store.get('capAddr', '127.0.0.1:11111'), spellcheck: 'false', 'aria-label': 'Adresse des Alpaca-Servers' });
  const found = el('div', { class: 'cap-found' });
  const desktop = !!(window.SideraDesktop && window.SideraDesktop.alpacaDiscover);
  const scan = el('button', { class: 'btn ghost sm', text: 'Im Netz suchen', title: desktop ? 'Alpaca-Server im lokalen Netz suchen (UDP-Rundruf)' : 'Die Netzwerksuche gibt es nur im Desktop-Programm', disabled: desktop ? null : '', onclick: async () => {
    scan.disabled = true; found.textContent = t('Suche …');
    try {
      const r = await window.SideraDesktop.alpacaDiscover(1500); found.innerHTML = '';
      if (!r.length) found.textContent = t('Kein Alpaca-Server gefunden.');
      for (const s of r) found.append(el('button', { class: 'btn ghost xs', text: s.host + ':' + s.port, onclick: () => { addr.value = s.host + ':' + s.port; } }));
    } catch (e) { capErr(e); } finally { scan.disabled = false; }
  } });
  const load = el('button', { class: 'btn sm', text: 'Geräte abrufen', onclick: async () => {
    try {
      store.set('capAddr', addr.value.trim());
      const devs = await alpacaDevices(capTransport(), addr.value.trim());
      capFillDevList(list, devs, { first: true });
      capLog(t('{0} Geräte gefunden', devs.length), 'ok');
    } catch (e) { capErr(e); }
  } });
  subs.alpaca = el('div', { class: 'cap-sub' }, capRow('Alpaca-Server', addr), el('div', { class: 'cap-btns' }, load, scan), found);
  // --- INDI ---
  const iaddr = el('input', { class: 'inp cap-addr', value: store.get('capIndiAddr', '127.0.0.1:7624'), spellcheck: 'false', 'aria-label': 'Adresse des INDI-Servers' });
  const iload = el('button', { class: 'btn sm', text: 'Geräte abrufen', onclick: async () => {
    iload.disabled = true;
    try {
      store.set('capIndiAddr', iaddr.value.trim());
      const [host, port] = capSplitAddr(iaddr.value, 7624);
      await capDisconnect(true);
      const devs = await capIndiLoad(host, port);
      capFillDevList(list, devs, { first: true });
      capLog(t('{0} Geräte gefunden', devs.length), 'ok');
    } catch (e) { capErr(e); } finally { iload.disabled = false; }
  } });
  subs.indi = el('div', { class: 'cap-sub' }, capRow('INDI-Server', iaddr), el('div', { class: 'cap-btns' }, iload));
  // --- ASCOM (Windows) ---
  const aload = el('button', { class: 'btn sm', text: 'Treiberliste neu laden', onclick: () => loadAscom() });
  async function loadAscom() {
    if (!capCanKind('ascom')) return;
    try {
      const devs = (await capAscomT()({ op: 'list' })).map(d => ({ kind: 'ascom', type: d.type, progid: d.progid, name: d.name || d.progid }));
      capFillDevList(list, devs, { ascom: true, keepEmpty: true });
      if (!devs.length) list.prepend(el('p', { class: 'muted sm', text: 'Keine ASCOM-Treiber gefunden – die ASCOM-Plattform (ascom-standards.org) und die Treiber des Herstellers installieren.' }));
    } catch (e) { capErr(e); }
  }
  subs.ascom = el('div', { class: 'cap-sub' }, el('p', { class: 'muted sm', text: 'Treiber aus dem ASCOM-Profil dieses PCs. „Auswahl …“ öffnet das ASCOM-Auswahlfenster, „Einrichten …“ das Einstellungsfenster des Treibers (COM-Port, Modell usw.).' }), el('div', { class: 'cap-btns' }, aload));
  for (const e of Object.values(subs)) e.hidden = true;
  const conn = el('button', { class: 'btn primary sm', text: 'Verbinden', onclick: () => capConnect(list) });
  const disc = el('button', { class: 'btn ghost sm', text: 'Trennen', onclick: () => capDisconnect() });
  p.append(
    capRow('Treiber', kseg), subs.alpaca, subs.indi, subs.ascom, list, el('div', { class: 'cap-btns' }, conn, disc),
    el('details', { class: 'prm-group cap-help' }, el('summary', { text: 'Welche Geräte gehen?' }),
      el('p', { class: 'muted sm', text: 'Sidera spricht die drei offenen Treiber-Standards der Astronomie: ASCOM Alpaca (Netzwerk, alle Systeme), INDI (Linux, macOS, Raspberry Pi, StellarMate, Astroberry – Port 7624) und im Windows-Programm direkt die installierten ASCOM-Treiber. Damit läuft jedes Gerät, für das der Hersteller einen dieser Treiber anbietet – das sind fast alle Kameras, Montierungen, Fokussierer und Filterräder.' }),
      el('p', { class: 'muted sm', text: 'Die Treiber selbst kommen vom Hersteller (z. B. ZWO, QHY, Player One, Celestron, Sky-Watcher, Pegasus) oder aus der ASCOM-Plattform bzw. dem INDI-Paket und werden einmal installiert – Sidera bringt keine eigenen Gerätetreiber mit.' }),
      el('p', { class: 'muted sm', text: 'Die ASIAIR hat kein offenes Steuerprotokoll für fremde Programme – Kamera und Montierung dafür an den PC oder an einen Mini-PC bzw. Raspberry Pi mit INDI- oder Alpaca-Server anschließen.' }),
      el('p', { class: 'muted sm', text: 'Zum Ausprobieren ohne Geräte: node tools/alpaca_sim.js starten (Kamera, Fokussierer, Filterrad, Montierung) und 127.0.0.1:11111 verbinden.' }),
      el('p', { class: 'muted sm', text: 'INDI ohne Geräte: indiserver indi_simulator_ccd indi_simulator_telescope indi_simulator_focus indi_simulator_wheel starten und 127.0.0.1:7624 verbinden. ASCOM: die ASCOM-Plattform bringt Simulatoren für alle Gerätearten mit.' })));
  setKind(kind);
}
// Auswahlliste je Gerätetyp; d._devs hält die Geräte (Alpaca: base/num, INDI: device, ASCOM: progid)
function capFillDevList(list, devs, o = {}) {
  list.innerHTML = '';
  if (!devs.length && !o.keepEmpty) list.append(el('p', { class: 'muted sm', text: 'Der Server meldet keine Geräte.' }));
  for (const type of ['camera', 'filterwheel', 'focuser', 'telescope']) {
    const ds = devs.filter(d => d.type === type); if (!ds.length && !o.ascom) continue;
    const sel = el('select', { class: 'inp', 'data-type': type }, el('option', { value: '', text: '– keins –' }), ...ds.map((d, i) => el('option', { value: String(i), text: d.name, title: d.progid || '', 'data-noi18n': '' })));
    sel._devs = ds;
    const last = store.get('capDev_' + (o.ascom ? 'ascom_' : '') + type, '');
    const li = ds.findIndex(d => (d.progid || d.device || d.name) === last);
    sel.value = li >= 0 ? String(li) : o.first && ds.length ? '0' : '';
    const extra = [];
    if (o.ascom) {
      extra.push(el('button', { class: 'btn ghost xs', text: 'Auswahl …', title: 'ASCOM-Auswahlfenster öffnen', onclick: async () => {
        try {
          const cur = sel.value === '' ? '' : sel._devs[+sel.value].progid;
          const pid = await capAscomT()({ op: 'choose', type, progid: cur });
          if (!pid) return;
          let i = sel._devs.findIndex(d => d.progid.toLowerCase() === String(pid).toLowerCase());
          if (i < 0) { sel._devs.push({ kind: 'ascom', type, progid: pid, name: pid }); i = sel._devs.length - 1; sel.append(el('option', { value: String(i), text: pid, 'data-noi18n': '' })); }
          sel.value = String(i);
        } catch (e) { capErr(e); }
      } }));
      extra.push(el('button', { class: 'btn ghost xs', text: 'Einrichten …', title: 'Einstellungsfenster des Treibers öffnen', onclick: async () => {
        if (sel.value === '') return;
        try { await capAscomT()({ op: 'setup', type, progid: sel._devs[+sel.value].progid }); } catch (e) { capErr(e); }
      } }));
    }
    const row = capRow(CAP_TYPE_LABEL[type], sel, ...extra); if (o.ascom) row.classList.add('cap-arow');
    list.append(row);
  }
}
const CAP_FRAME_TYPES = [['Light', 'Light'], ['Flat', 'Flat'], ['Dark', 'Dark'], ['Bias', 'Bias']];
const CAP_TYPE_LABEL = { camera: 'Kamera', filterwheel: 'Filterrad', focuser: 'Fokussierer', telescope: 'Montierung' };

// ASCOM über das Desktop-Programm: Antwort { ok, value } bzw. { ok:false, error, number } (IPC verliert sonst die Fehlernummer)
function capAscomT() {
  return async req => {
    const r = await window.SideraDesktop.ascom(req);
    if (r && r.ok === false) throw Object.assign(new Error(r.error || 'ASCOM'), { number: r.number | 0 });
    return r && r.ok ? r.value : r;
  };
}
// INDI über das Desktop-Programm (TCP im Hauptprozess)
async function capIndiConn(host, port) {
  const D = window.SideraDesktop, early = []; let id = null, onData = null, onClose = null, closed = false;
  const deliver = m => {
    if (m.type === 'data') { if (onData) onData(String(m.data)); else early.push(String(m.data)); }
    else if (m.type === 'close' && !closed) { closed = true; off(); if (onClose) onClose(m.data ? new Error(String(m.data)) : null); }
  };
  // Ereignisse schon vor der Antwort auf indiOpen annehmen und nach Verbindungsnummer filtern
  const off = D.onIndi(m => { if (!m) return; if (id === null) early.push(m); else if (m.id === id) deliver(m); });
  try { id = await D.indiOpen(host, port); } catch (e) { off(); throw e; }
  const pre = early.splice(0); for (const m of pre) if (m && typeof m === 'object' && m.id === id) deliver(m);
  return {
    send: x => { D.indiSend(id, x).catch(e => capLog(capMsg(e), 'err')); },
    onData: f => { onData = f; for (const d of early.splice(0)) f(d); },
    onClose: f => { onClose = f; },
    close: () => { if (!closed) { closed = true; off(); D.indiClose(id).catch(() => {}); } }
  };
}
async function capIndiLoad(host, port) {
  capIndiClose();
  const conn = await capIndiConn(host, port), client = new IndiClient(conn);
  CAP.indi = client;
  client.onMessage = m => { if (CAP.indi === client) capLog((m.device ? m.device + ': ' : '') + m.text, /\[(ERROR|WARNING)\]/i.test(m.text) ? 'warn' : 'info'); };
  conn.onClose(err => { if (CAP.indi === client) capLog(t('INDI-Verbindung getrennt') + (err ? ': ' + capMsg(err) : ''), 'err'); });
  client.getProperties();
  // warten, bis die Treiber ihre Eigenschaften gemeldet haben (nichts Neues mehr seit 0,8 s, höchstens 8 s)
  const cnt = () => { let n = 0; for (const d of client.devices.values()) n += d.size; return n; };
  let last = -1, still = 0; const t0 = now();
  while (now() - t0 < 8000) {
    await capSleep(200); if (client.closed) throw client.error || new Error(t('INDI-Verbindung getrennt'));
    const n = cnt(); if (n > 0 && n === last) { still += 200; if (still >= 800) break; } else { still = 0; last = n; }
  }
  return indiDeviceList(client);
}
function capIndiClose() { if (CAP.indi) { const c = CAP.indi; CAP.indi = null; c.close(); } }
async function capMakeDevice(d) {
  if (d.kind === 'indi') {
    if (!CAP.indi || CAP.indi.closed) throw new Error(t('INDI-Verbindung getrennt'));
    return new IndiDevice(CAP.indi, d.device, d.type, d.name);
  }
  if (d.kind === 'ascom') { const T = capAscomT(), r = await T({ op: 'create', type: d.type, progid: d.progid }); return new AscomDevice(T, r.h, d.type, d.name, d.progid); }
  return new AlpacaDevice(capTransport(), d.base, d.type, d.num, d.name);
}
async function capConnect(list) {
  try {
    await capDisconnect(true);
    for (const sel of list.querySelectorAll('select[data-type]')) {
      if (sel.value === '') continue;
      const d = sel._devs[+sel.value], dev = await capMakeDevice(d);
      try { await dev.connect(true); } catch (e) { if (dev.release) dev.release(); throw e; }
      CAP.dev[d.type] = dev; capLog(t('{0} verbunden', d.name), 'ok');
      store.set('capDev_' + (d.kind === 'ascom' ? 'ascom_' : '') + d.type, d.progid || d.device || d.name);
    }
    const c = CAP.dev.camera;
    if (c) {
      const g = async (k, def) => { try { return await c.get(k); } catch (e) { return def; } };
      CAP.info.camera = { w: await g('cameraxsize', 0), h: await g('cameraysize', 0), maxADU: await g('maxadu', 65535), sensor: await g('sensortype', 0), bx: await g('bayeroffsetx', 0), by: await g('bayeroffsety', 0),
        gainMin: await g('gainmin', null), gainMax: await g('gainmax', null), canCool: await g('cansetccdtemperature', false), maxBin: await g('maxbinx', 1), name: d0(c.name),
        pix: await g('pixelsizex', null), expMin: await g('exposuremin', 0.001) };
      const gi = CAP.dlg.panes.cam.querySelector('[data-k="gain"]'); if (gi && CAP.info.camera.gainMax != null) { gi.min = CAP.info.camera.gainMin; gi.max = CAP.info.camera.gainMax; }
    }
    const m = CAP.dev.telescope;
    if (m) {
      const g = async (k, def) => { try { const v = await m.get(k); return Number.isFinite(v) && v > 0 ? v : def; } catch (e) { return def; } };
      // Brennweite (Alpaca: Meter) und Führgeschwindigkeit (Grad/s; sonst 0,5× siderisch) fürs Dithern und den FITS-Kopf;
      // Koordinatensystem: 1 = Datum (JNow), 2 = J2000
      const f = await g('focallength', null), sid = 0.5 * 15.041 / 3600;
      CAP.info.mount = { focal: f ? f * 1000 : null, rateRA: await g('guideraterightascension', sid), rateDec: await g('guideratedeclination', sid), canPulse: await m.get('canpulseguide').catch(() => false),
        eqsys: await m.get('equatorialsystem').catch(() => 0) };
    }
    if (CAP.dev.filterwheel) { try { CAP.filters = (await CAP.dev.filterwheel.get('names')) || []; } catch (e) { CAP.filters = []; } capFillFilters(); }
    capRefreshState(); capStartPoll();
  } catch (e) { capErr(e); }
}
// Position der Montierung in J2000 (für Anzeige und FITS-Kopf)
async function capMountJ2000() {
  const m = CAP.dev.telescope; if (!m) return [null, null];
  const [ra, dec] = await Promise.all([m.get('rightascension').catch(() => null), m.get('declination').catch(() => null)]);
  return Number.isFinite(ra) && Number.isFinite(dec) ? mountToJ2000(ra, dec, CAP.info.mount && CAP.info.mount.eqsys) : [null, null];
}
function d0(s) { return String(s || '').slice(0, 60); }
async function capDisconnect(silent) {
  capStopPoll(); CAP.stop = true;
  for (const d of Object.values(CAP.dev)) { try { await d.connect(false); } catch (e) { /* Gerät schon weg */ } if (d.release) await d.release(); }
  CAP.dev = {}; CAP.info = {}; CAP.filters = []; CAP.lastBin = null; capFillFilters(); CAP.stop = false; skyOnMount(NaN, NaN);
  if (!silent) capLog(t('Getrennt'));
  capRefreshState();
}
function capRefreshState() {
  if (!CAP.dlg) return;
  const n = Object.keys(CAP.dev).length;
  CAP.dlg.status.textContent = n ? t('{0} Geräte verbunden', n) : t('Nicht verbunden');
  CAP.dlg.status.classList.toggle('on', n > 0);
  CAP.dlg.root.querySelectorAll('[data-need]').forEach(e => { e.disabled = !CAP.dev[e.dataset.need] || (CAP.busy && !e.hasAttribute('data-always')); });
}
function capStartPoll() {
  capStopPoll();
  const tick = async () => {
    if (!CAP.dlg || !capVisible()) return;
    try {
      const c = CAP.dev.camera, f = CAP.dev.focuser, m = CAP.dev.telescope, w = CAP.dev.filterwheel, P = CAP.dlg.panes;
      if (c) { const temp = await c.get('ccdtemperature').catch(() => null); P.cam.querySelector('.cap-temp').textContent = temp == null ? '–' : temp.toFixed(1) + ' °C'; }
      if (f) { const pos = await f.get('position'); P.foc.querySelector('.cap-fpos').textContent = String(pos); }
      if (w) { const pos = await w.get('position'); const fs = P.cam.querySelector('.cap-fstate'); if (fs) fs.textContent = pos < 0 ? t('dreht …') : (CAP.filters[pos] || '#' + pos); }
      if (m) {
        const [trk, park, slew] = await Promise.all(['tracking', 'atpark', 'slewing'].map(k => m.get(k).catch(() => null)));
        const [ra, dec] = await capMountJ2000();
        skyOnMount(ra, dec);
        const alt = await m.get('altitude').catch(() => null);
        P.mount.querySelector('.cap-radec').textContent = formatSexagesimal(ra, true) + '   ' + formatSexagesimal(dec, false);
        P.mount.querySelector('.cap-mstate').textContent = [park ? t('geparkt') : slew ? t('schwenkt …') : trk ? t('führt nach') : t('steht'), alt == null ? '' : t('Höhe {0}°', alt.toFixed(1))].filter(Boolean).join(' · ');
        P.mount.querySelector('.cap-track').checked = !!trk;
      }
    } catch (e) { /* einzelne Abfrage fehlgeschlagen – nächster Versuch */ }
  };
  let running = false; // langsame Geräte: keine zweite Abfrage starten, solange die erste läuft
  CAP.tick = tick; CAP.poll = setInterval(async () => { if (running) return; running = true; try { await tick(); } finally { running = false; } }, 2000); tick();
}
function capStopPoll() { if (CAP.poll) clearInterval(CAP.poll); CAP.poll = null; CAP.tick = null; }
// Nach einem Sprachwechsel: per t() gesetzte Statuszeilen sofort neu schreiben
function capOnLanguage() { if (!CAP.dlg) return; capRefreshState(); if (CAP.tick) CAP.tick(); skyOnLanguage(); }

// ---------- Kamera ----------
function buildCapCamera(p) {
  const exp = capNum(store.get('capExp', 5), 0.1, { min: 0.001, max: 3600, 'data-k': 'exp' }), gain = capNum(store.get('capGain', 100), 1, { min: 0, max: 1000, 'data-k': 'gain' });
  const bin = el('select', { class: 'inp' }, ...[1, 2, 3, 4].map(b => el('option', { value: String(b), text: b + '×' + b })));
  const filt = el('select', { class: 'inp cap-filter', 'data-need': 'filterwheel' });
  const cool = el('input', { type: 'checkbox' }), setp = capNum(-10, 1, { min: -50, max: 30 });
  const stackCb = el('input', { type: 'checkbox' });
  const prog = el('div', { class: 'cap-prog' }, el('div', { class: 'cap-bar' })), meas = el('div', { class: 'cap-meas', text: '', 'data-noi18n': '' });
  const shoot = el('button', { class: 'btn primary sm', text: 'Aufnahme', 'data-need': 'camera', onclick: () => capRun(async () => { await capExposeShow(capCamSettings()); }) });
  const live = el('button', { class: 'btn sm', text: 'Live-Ansicht', 'data-need': 'camera', onclick: () => capRun(async () => {
    CAP.loop = true; capLog(t('Live-Ansicht gestartet'));
    while (CAP.loop && !CAP.stop) await capExposeShow(capCamSettings());
  }) });
  const stop = el('button', { class: 'btn ghost sm', text: 'Stopp', 'data-need': 'camera', 'data-always': '', onclick: () => capStopAll() });
  const reset = el('button', { class: 'btn ghost xs', text: 'Stapel leeren', onclick: () => { CAP.stack = null; capLog(t('Live-Stapel geleert')); } });
  cool.addEventListener('change', () => capRun(async () => { const c = CAP.dev.camera; if (cool.checked) await c.put('setccdtemperature', { SetCCDTemperature: capVal(setp, -10) }); await c.put('cooleron', { CoolerOn: cool.checked }); capLog(cool.checked ? t('Kühlung an') : t('Kühlung aus')); }, true));
  filt.addEventListener('change', () => capRun(() => capSetFilter(+filt.value), true));
  CAP.ui = { exp, gain, bin, filt, cool, setp, stackCb, prog, meas };
  p.append(capRow('Belichtung (s)', exp), capRow('Verstärkung', gain), capRow('Binning', bin),
    capRow('Filter', filt, el('span', { class: 'muted sm cap-fstate' })),
    capRow('Kühlung', el('div', { class: 'cap-inline cap-cool' }, el('label', { class: 'cap-inline' }, cool, el('span', { text: 'an' })), setp, el('span', { class: 'muted sm', text: '°C' }), el('span', { class: 'cap-temp muted sm', text: '–' }))),
    el('label', { class: 'prm prm-bool' }, stackCb, el('span', { text: 'Live-Stacking (Bilder ausrichten und mitteln)' })), reset,
    el('div', { class: 'cap-btns' }, shoot, live, stop), prog, meas);
}
function capFillFilters() {
  const s = CAP.ui && CAP.ui.filt; if (!s) return;
  s.innerHTML = ''; CAP.filters.forEach((n, i) => s.append(el('option', { value: String(i), text: n })));
  if (CAP.seqUi) CAP.seqUi.redraw();
  capRefreshState();
}
function capCamSettings() { const u = CAP.ui; store.set('capExp', capVal(u.exp, 5)); store.set('capGain', capVal(u.gain, 100)); return { exposure: Math.max(0.001, capVal(u.exp, 5)), gain: capVal(u.gain, 100), bin: +u.bin.value || 1 }; }
async function capRun(f, quiet) {
  if (CAP.busy) { if (!quiet) toast(t('Aufnahme läuft bereits'), 'err'); return; }
  CAP.busy = true; CAP.stop = false; capRefreshState();
  try { await f(); } catch (e) { if (!e.cancelled) capErr(e); else capLog(t('Abgebrochen')); }
  finally { CAP.busy = false; CAP.loop = false; capRefreshState(); capProgress(0); }
}
function capStopAll() {
  CAP.stop = true; CAP.loop = false; if (CAP.seq) CAP.seq.stop = true;
  const c = CAP.dev.camera; if (c) c.put('abortexposure').catch(() => {});
  const m = CAP.dev.telescope; if (m && CAP.slewing) m.put('abortslew').catch(() => {});
}
function capProgress(f, text) { if (!CAP.ui) return; CAP.ui.prog.firstChild.style.width = Math.round(clamp01(f) * 100) + '%'; if (text != null) CAP.ui.prog.title = text; }
async function capSetFilter(i) {
  const w = CAP.dev.filterwheel; if (!w || !(i >= 0)) return;
  if (await w.get('position') === i) return;
  await w.put('position', { Position: i });
  await capUntil(async () => (await w.get('position')) === i, 60000, t('Filterrad'));
  capLog(t('Filter {0}', CAP.filters[i] || i));
}
// Eine Belichtung: Einstellungen setzen, belichten, laden. Gibt { img (roh), disp (für die Anzeige), cards } zurück
async function capExpose(s) {
  const c = CAP.dev.camera, info = CAP.info.camera || {};
  if (!c) throw new Error(t('Keine Kamera verbunden'));
  try { if (s.bin && s.bin !== CAP.lastBin) { await c.put('binx', { BinX: s.bin }); await c.put('biny', { BinY: s.bin }); await c.put('numx', { NumX: Math.floor(info.w / s.bin) }); await c.put('numy', { NumY: Math.floor(info.h / s.bin) }); CAP.lastBin = s.bin; } } catch (e) { capLog(t('Binning nicht gesetzt: {0}', e.message), 'warn'); }
  try { if (Number.isFinite(s.gain)) await c.put('gain', { Gain: Math.round(s.gain) }); } catch (e) { /* Kamera ohne Verstärkungsregelung */ }
  const date = new Date().toISOString().slice(0, 23);
  if (c.setFrameType) c.setFrameType(s.type || 'Light'); // INDI: Bildart an den Treiber (Alpaca/ASCOM kennen nur hell/dunkel)
  await c.put('startexposure', { Duration: s.exposure, Light: s.type !== 'Dark' && s.type !== 'Bias' });
  const t0 = now();
  await capUntil(async () => { capProgress(Math.min(0.97, (now() - t0) / 1000 / Math.max(0.2, s.exposure)), ''); return c.get('imageready'); }, s.exposure * 1000 + 120000, t('Belichtung'));
  capProgress(1);
  const raw = await c.imageArray(info.maxADU || 65535);
  const bayer = raw.cfa || alpacaBayerPattern(info.sensor, info.bx, info.by);
  const disp = bayer && raw.nc === 1 ? debayer(raw, bayer, 'bilinear') : raw;
  const m = await capMountJ2000();
  const focus = CAP.dev.focuser ? await CAP.dev.focuser.get('position').catch(() => null) : null;
  const temp = await c.get('ccdtemperature').catch(() => null);
  const fpos = CAP.dev.filterwheel ? await CAP.dev.filterwheel.get('position').catch(() => -1) : -1;
  const cards = captureFitsCards({ type: s.type || 'Light', exposure: s.exposure, date, camera: info.name, gain: s.gain, temp, bin: s.bin, filter: fpos >= 0 ? CAP.filters[fpos] : null,
    focus, mount: CAP.dev.telescope && CAP.dev.telescope.name, ra: m[0], dec: m[1], j2000: true, bayer, object: s.object, software: APP_NAME + ' ' + APP_VERSION,
    pixel: info.pix ? info.pix * (s.bin || 1) : null, focal: CAP.info.mount && CAP.info.mount.focal });
  return { img: raw, disp, cards };
}
async function capExposeShow(s) {
  const r = await capExpose(s);
  let shown = r.disp, extra = '';
  const light = !s.type || s.type === 'Light';
  if (CAP.ui.stackCb.checked && light) {
    if (!CAP.stack) CAP.stack = new LiveStack();
    const a = await CAP.stack.add(r.disp);
    if (a.ok) { shown = CAP.stack.image(); extra = ' · ' + t('Stapel: {0} Bilder', CAP.stack.n); } else extra = ' · ' + t('nicht gestapelt: {0}', a.reason);
  }
  capShow(shown, r.cards, CAP.ui.stackCb.checked && light ? 'Live-Stapel' : 'Live');
  if (!light) { CAP.ui.meas.textContent = t('Median {0} %', (imageMedian(r.img) * 100).toFixed(1)); return { ...r, hfr: NaN }; }
  const q = measureHFR(r.disp);
  CAP.ui.meas.textContent = t('HFR {0} px · {1} Sterne', Number.isFinite(q.hfr) ? q.hfr.toFixed(2) : '–', q.stars) + extra;
  return { ...r, hfr: q.hfr };
}
// Bild im Fenster „Live“ zeigen (wird bei jeder Aufnahme ersetzt, ohne Verlauf)
function capShow(img, cards, id) {
  let v = CAP.liveId && App.views.get(CAP.liveId);
  if (!v || v.id.replace(/_\d+$/, '') !== id) { v = addView(img, { id, created: 'Aufnahme', fits: cards }); CAP.liveId = v.id; }
  else { v.setImage(img); v.hist = [{ label: 'Aufnahme', proc: null, params: null, snap: img, keep: true, time: Date.now() }]; v.hIndex = 0; v.fits = cards; applyAutoSTF(v, true, false); }
  if (typeof render === 'function') render();
  if (typeof refreshPanels === 'function') refreshPanels();
}

// ---------- Fokus ----------
function buildCapFocus(p) {
  const pos = el('span', { class: 'cap-fpos mono', text: '–' }), target = capNum(25000, 1);
  const mv = d => () => capRun(async () => { const f = CAP.dev.focuser, cur = await f.get('position'); await capFocusTo(cur + d); }, true);
  const step = capNum(store.get('capAfStep', 100), 1, { min: 1 }), npts = capNum(store.get('capAfN', 7), 1, { min: 5, max: 15 }), afExp = capNum(store.get('capAfExp', 3), 0.1, { min: 0.01 });
  const cv = el('canvas', { class: 'cap-vcurve', width: 360, height: 160 });
  const res = el('div', { class: 'cap-meas' });
  p.append(capRow('Position', pos),
    el('div', { class: 'cap-btns' }, ...[-1000, -100, -10, 10, 100, 1000].map(d => el('button', { class: 'btn ghost xs', text: (d > 0 ? '+' : '−') + Math.abs(d), 'data-need': 'focuser', onclick: mv(d) }))),
    capRow('Gehe zu', target, el('button', { class: 'btn sm', text: 'Fahren', 'data-need': 'focuser', onclick: () => capRun(() => capFocusTo(Math.round(capVal(target, 0))), true) })),
    el('h4', { class: 'cap-h', text: 'Autofokus' }),
    capRow('Schrittweite', step), capRow('Messpunkte', npts), capRow('Belichtung (s)', afExp),
    el('div', { class: 'cap-btns' }, el('button', { class: 'btn primary sm', text: 'Autofokus starten', 'data-need': 'focuser', onclick: () => capRun(() => capAutofocus({ step: capVal(step, 100), n: capVal(npts, 7), exposure: capVal(afExp, 3) })) }),
      el('button', { class: 'btn ghost sm', text: 'Stopp', 'data-need': 'focuser', 'data-always': '', onclick: () => capStopAll() })),
    cv, res);
  CAP.afUi = { cv, res, step, npts, afExp };
  capDrawVCurve([], null);
}
async function capFocusTo(x) {
  const f = CAP.dev.focuser; if (!f) throw new Error(t('Kein Fokussierer verbunden'));
  const max = await f.get('maxstep').catch(() => 1e9); x = Math.max(0, Math.min(max, Math.round(x)));
  await f.put('move', { Position: x });
  await capUntil(async () => !(await f.get('ismoving')), 180000, t('Fokussierer'));
}
async function capAutofocus(o) {
  if (!CAP.dev.camera) throw new Error(t('Keine Kamera verbunden'));
  store.set('capAfStep', o.step); store.set('capAfN', o.n); store.set('capAfExp', o.exposure);
  const f = CAP.dev.focuser, start = await f.get('position'), pts = [];
  const positions = focusPositions(start, o.step, o.n);
  capLog(t('Autofokus: {0} Punkte um {1}', positions.length, start));
  // Spiel im Getriebe ausgleichen: immer von unten anfahren
  await capFocusTo(positions[0] - 2 * o.step);
  for (const x of positions) {
    await capFocusTo(x);
    const r = await capExposeShow({ ...capCamSettings(), exposure: o.exposure });
    pts.push({ pos: x, hfr: r.hfr }); capDrawVCurve(pts, null);
    capLog(t('Fokus {0}: HFR {1}', x, Number.isFinite(r.hfr) ? r.hfr.toFixed(2) : '–'));
  }
  const fit = fitFocusCurve(pts); capDrawVCurve(pts, fit);
  // Minimum am Rand oder außerhalb der Messpunkte: einmal um die beste Stelle neu messen (zentrierte V-Kurve ist genauer)
  const lo = positions[0], hi = positions[positions.length - 1];
  if (!o.second) {
    let c = null;
    if (fit.ok && (fit.best - lo < 1.5 * o.step || hi - fit.best < 1.5 * o.step)) c = fit.best;
    else if (!fit.ok && !fit.inside) { const P = pts.filter(q => Number.isFinite(q.hfr)); if (P.length) c = P.reduce((a, q) => (q.hfr < a.hfr ? q : a)).pos; }
    if (c !== null && c !== start) { capLog(t('Fokus liegt am Rand – zweiter Durchlauf um {0}', c)); await capFocusTo(c); return capAutofocus({ ...o, second: true }); }
  }
  if (!fit.ok) { await capFocusTo(start); CAP.afUi.res.textContent = t('Autofokus fehlgeschlagen: {0} – zurück auf {1}', t(fit.reason), start); capLog(CAP.afUi.res.textContent, 'err'); return fit; }
  await capFocusTo(fit.best - 2 * o.step); await capFocusTo(fit.best);
  CAP.afUi.res.textContent = t('Bester Fokus {0} (HFR {1}, R² {2})', fit.best, fit.hfr.toFixed(2), fit.r2.toFixed(3));
  capLog(CAP.afUi.res.textContent, 'ok');
  return fit;
}
function capDrawVCurve(pts, fit) {
  const cv = CAP.afUi && CAP.afUi.cv; if (!cv) return;
  CAP.afUi.last = [pts, fit]; // für redrawCharts (Thema/Rotlicht gewechselt)
  const g = cv.getContext('2d'), W = cv.width, H = cv.height, cs = getComputedStyle(document.documentElement);
  const ink = cs.getPropertyValue('--ink').trim() || '#ddd', mut = cs.getPropertyValue('--muted').trim() || '#888', acc = cs.getPropertyValue('--accent').trim() || '#c33', sel = cs.getPropertyValue('--sel').trim() || '#c9b47a';
  g.clearRect(0, 0, W, H); g.strokeStyle = mut; g.globalAlpha = 0.4; g.strokeRect(0.5, 0.5, W - 1, H - 1); g.globalAlpha = 1;
  const P = pts.filter(p => Number.isFinite(p.hfr)); if (!P.length) { g.fillStyle = mut; g.font = '12px "Sidera Sans"'; g.fillText(t('V-Kurve erscheint beim Autofokus'), 10, H / 2); return; }
  const x0 = Math.min(...P.map(p => p.pos)), x1 = Math.max(...P.map(p => p.pos)), y1 = Math.max(...P.map(p => p.hfr)) * 1.1;
  const X = x => 10 + (W - 20) * (x - x0) / Math.max(1, x1 - x0), Y = y => H - 14 - (H - 24) * y / y1;
  if (fit && fit.best) {
    g.strokeStyle = sel; g.beginPath();
    // Hyperbel aus dem Minimum und den Punkten skizzieren: HFR² = hfr² + k(x−best)², k aus den Messpunkten geschätzt
    const k = P.reduce((s, p) => s + Math.max(0, p.hfr * p.hfr - fit.hfr * fit.hfr) / Math.max(1, (p.pos - fit.best) ** 2), 0) / P.length;
    for (let i = 0; i <= 60; i++) { const x = x0 + (x1 - x0) * i / 60, y = Math.sqrt(fit.hfr * fit.hfr + k * (x - fit.best) ** 2); i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)); }
    g.stroke(); g.strokeStyle = acc; g.beginPath(); g.moveTo(X(fit.best), 4); g.lineTo(X(fit.best), H - 14); g.stroke();
  }
  g.fillStyle = ink; for (const p of P) { g.beginPath(); g.arc(X(p.pos), Y(p.hfr), 3, 0, 7); g.fill(); }
  g.fillStyle = mut; g.font = '11px "Sidera Mono"'; g.fillText(String(x0), 6, H - 3); const s1 = String(x1); g.fillText(s1, W - 6 - g.measureText(s1).width, H - 3);
}

// ---------- Montierung ----------
function buildCapMount(p) {
  const ra = el('input', { class: 'inp', placeholder: '05:35:17', 'aria-label': 'Rektaszension' }), dec = el('input', { class: 'inp', placeholder: '-05:23:28', 'aria-label': 'Deklination' });
  const track = el('input', { type: 'checkbox', class: 'cap-track', 'data-need': 'telescope' });
  track.addEventListener('change', () => capRun(async () => { await CAP.dev.telescope.put('tracking', { Tracking: track.checked }); capLog(track.checked ? t('Nachführung an') : t('Nachführung aus')); }, true));
  const rate = el('select', { class: 'inp' }, ...[[0.5, '0,5°/s'], [2, '2°/s'], [8, '8°/s']].map(([v, l]) => el('option', { value: String(v), text: l })));
  const nudge = (axis, sgn) => {
    const b = el('button', { class: 'btn ghost sm cap-dir', text: { '1+': 'N', '1-': 'S', '0+': 'O', '0-': 'W' }[axis + (sgn > 0 ? '+' : '-')], 'data-need': 'telescope' });
    // Die Montierung darf nie unbemerkt weiterlaufen: Der Zeiger wird festgehalten, und jedes Ende der Berührung stoppt –
    // auch pointercancel (Touch: Wischgeste, Anruf), Fensterwechsel und verlorener Zeiger
    let moving = false;
    const go = on => {
      if (on === moving) return; moving = on;
      const m = CAP.dev.telescope; if (m) m.put('moveaxis', { Axis: axis, Rate: on ? sgn * +rate.value : 0 }).catch(capErr);
    };
    b.style.touchAction = 'none';
    b.addEventListener('pointerdown', e => { if (e.button) return; try { b.setPointerCapture(e.pointerId); } catch (er) { /* künstliches Ereignis */ } go(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => go(false));
    window.addEventListener('blur', () => go(false)); document.addEventListener('visibilitychange', () => { if (document.hidden) go(false); });
    return b;
  };
  p.append(capRow('Position (J2000)', el('span', { class: 'cap-radec mono', text: '–' })), capRow('Zustand', el('span', { class: 'cap-mstate muted sm', text: '–' })),
    capRow('Nachführung', el('label', { class: 'cap-inline' }, track, el('span', { text: 'siderisch' }))),
    el('h4', { class: 'cap-h', text: 'GoTo (J2000)' }), capRow('RA (h:m:s)', ra), capRow('Dec (°:′:″)', dec),
    el('div', { class: 'cap-btns' },
      el('button', { class: 'btn primary sm', text: 'Schwenken', 'data-need': 'telescope', onclick: () => capRun(() => capGoto(parseSexagesimal(ra.value, true), parseSexagesimal(dec.value, false))) }),
      el('button', { class: 'btn ghost sm', text: 'Stopp', 'data-need': 'telescope', 'data-always': '', onclick: () => { CAP.stop = true; CAP.dev.telescope && CAP.dev.telescope.put('abortslew').catch(capErr); } }),
      el('button', { class: 'btn ghost sm', text: 'Parken', 'data-need': 'telescope', onclick: () => capRun(async () => { await CAP.dev.telescope.put('park', {}, 180000); capLog(t('Montierung geparkt'), 'ok'); }) }),
      el('button', { class: 'btn ghost sm', text: 'Entparken', 'data-need': 'telescope', onclick: () => capRun(async () => { await CAP.dev.telescope.put('unpark'); capLog(t('Montierung entparkt')); }) })),
    el('h4', { class: 'cap-h', text: 'Von Hand bewegen' }),
    el('div', { class: 'cap-pad' }, el('span'), nudge(1, 1), el('span'), nudge(0, -1), rate, nudge(0, 1), el('span'), nudge(1, -1), el('span')));
}
async function capGoto(ra, dec) {
  const m = CAP.dev.telescope; if (!m) throw new Error(t('Keine Montierung verbunden'));
  if (!Number.isFinite(ra) || !Number.isFinite(dec)) throw new Error(t('Koordinaten ungültig (RA 0–24 h, Dec −90…+90°)'));
  if (await m.get('atpark').catch(() => false)) throw new Error(t('Montierung ist geparkt – erst entparken'));
  await m.put('tracking', { Tracking: true }).catch(() => {});
  capLog(t('Schwenke nach {0} {1}', formatSexagesimal(ra, true), formatSexagesimal(dec, false)));
  const [mra, mdec] = j2000ToMount(ra, dec, CAP.info.mount && CAP.info.mount.eqsys);
  CAP.slewing = true;
  try { await m.put('slewtocoordinatesasync', { RightAscension: mra, Declination: mdec }); await capUntil(async () => !(await m.get('slewing')), 300000, t('Schwenk')); }
  finally { CAP.slewing = false; }
  capLog(t('Ziel erreicht'), 'ok');
}

// ---------- Sequenz ----------
function buildCapSequence(p) {
  const rows = store.get('capSeq', [{ type: 'Light', filter: 0, exposure: 120, count: 10, bin: 1 }]);
  const tbl = el('div', { class: 'cap-seq' }), obj = el('input', { class: 'inp', value: store.get('capObj', ''), placeholder: 'z. B. M42', 'aria-label': 'Objekt' });
  const alt = el('input', { type: 'checkbox' }), afEvery = capNum(store.get('capAfEvery', 0), 1, { min: 0 }), afFilter = el('input', { type: 'checkbox' }), stackCb = el('input', { type: 'checkbox' });
  const ditherEvery = capNum(store.get('capDitherEvery', 0), 1, { min: 0, max: 100 }), ditherPx = capNum(store.get('capDitherPx', 5), 0.5, { min: 0.5, max: 50 }), settle = capNum(store.get('capSettle', 3), 0.5, { min: 0, max: 120 });
  const autoFlat = el('input', { type: 'checkbox' }); autoFlat.checked = store.get('capAutoFlat', true);
  const dirLbl = el('span', { class: 'muted sm', text: t('nicht gewählt – Bilder bleiben als Fenster offen') });
  const est = el('div', { class: 'cap-meas' }), prog = el('div', { class: 'cap-meas' });
  const save = () => { store.set('capSeq', rows); store.set('capObj', obj.value); store.set('capAfEvery', capVal(afEvery, 0)); store.set('capDitherEvery', capVal(ditherEvery, 0)); store.set('capDitherPx', capVal(ditherPx, 5)); store.set('capSettle', capVal(settle, 3)); store.set('capAutoFlat', autoFlat.checked); const fr = expandSequence(rows.map(r => ({ ...r, filter: CAP.filters[r.filter] || '' }))); est.textContent = t('{0} Aufnahmen · etwa {1}', fr.length, fmtDuration(sequenceDuration(fr, 3))); };
  const redraw = () => {
    tbl.innerHTML = '';
    tbl.append(el('div', { class: 'cap-seq-h' }, ...['Art', 'Filter', 'Belichtung (s)', 'Anzahl', 'Binning', ''].map(h => el('span', { text: h }))));
    rows.forEach((r, i) => {
      const f = el('select', { class: 'inp' }, ...(CAP.filters.length ? CAP.filters : ['–']).map((n, k) => el('option', { value: String(k), text: n }))); f.value = String(r.filter || 0);
      const e = capNum(r.exposure, 1, { min: 0.001 }), n = capNum(r.count, 1, { min: 1, max: 9999 }), b = el('select', { class: 'inp' }, ...[1, 2, 3, 4].map(x => el('option', { value: String(x), text: x + '×' }))); b.value = String(r.bin || 1);
      const ty = el('select', { class: 'inp', 'aria-label': 'Art' }, ...CAP_FRAME_TYPES.map(([v, l]) => el('option', { value: v, text: l }))); ty.value = r.type || 'Light';
      const noFilter = () => { f.disabled = ty.value === 'Dark' || ty.value === 'Bias'; }; noFilter();
      const upd = () => { r.type = ty.value; r.filter = +f.value; r.exposure = capVal(e, 60); r.count = Math.round(capVal(n, 1)); r.bin = +b.value; noFilter(); save(); };
      [ty, f, e, n, b].forEach(x => x.addEventListener('change', upd));
      tbl.append(el('div', { class: 'cap-seq-r' }, ty, f, e, n, b, el('button', { class: 'icon-btn sm', title: 'Zeile entfernen', text: '×', onclick: () => { rows.splice(i, 1); redraw(); save(); } })));
    });
    save();
  };
  const opts = () => ({ object: obj.value.trim(), alternate: alt.checked, afFilter: afFilter.checked, afEvery: capVal(afEvery, 0) | 0, stack: stackCb.checked, prog,
    ditherEvery: capVal(ditherEvery, 0) | 0, ditherPx: capVal(ditherPx, 5), settle: capVal(settle, 3), autoFlat: autoFlat.checked });
  CAP.seqUi = { redraw, rows, opts, setObject: n => { obj.value = String(n).slice(0, 60); save(); } };
  const pickDir = el('button', { class: 'btn ghost sm', text: 'Ordner wählen …', onclick: async () => { try { const d = await capPickDir(); if (d) { CAP.saveDir = d; dirLbl.textContent = d.label; } } catch (e) { capErr(e); } } });
  p.append(tbl, el('button', { class: 'btn ghost xs', text: '+ Zeile', onclick: () => { rows.push({ ...(rows[rows.length - 1] || { filter: 0, exposure: 60, count: 10, bin: 1 }) }); redraw(); } }),
    capRow('Objekt', obj), el('label', { class: 'prm prm-bool' }, alt, el('span', { text: 'Filter abwechselnd (R, G, B, R, G, B …)' })),
    el('label', { class: 'prm prm-bool' }, afFilter, el('span', { text: 'Autofokus bei Filterwechsel' })), capRow('Autofokus alle … Bilder (0 = nie)', afEvery),
    el('label', { class: 'prm prm-bool' }, stackCb, el('span', { text: 'Dabei live stapeln' })),
    capRow('Dithern alle … Bilder (0 = nie)', ditherEvery), capRow('Dither-Stärke (px)', ditherPx), capRow('Beruhigen nach dem Dithern (s)', settle),
    el('label', { class: 'prm prm-bool' }, autoFlat, el('span', { text: 'Flat-Belichtung automatisch (Ziel 50 %)' })),
    capRow('Speichern', pickDir), dirLbl, est,
    el('div', { class: 'cap-btns' }, el('button', { class: 'btn primary sm', text: 'Sequenz starten', 'data-need': 'camera', onclick: () => capRun(() => capRunSequence(rows, opts())) }),
      el('button', { class: 'btn ghost sm', text: 'Stopp', 'data-need': 'camera', 'data-always': '', onclick: () => capStopAll() })), prog);
  [obj, ditherEvery, ditherPx, settle, autoFlat].forEach(x => x.addEventListener('change', save));
  redraw();
}
async function capRunSequence(rows, o) {
  const frames = expandSequence(rows.map(r => ({ ...r, filterIndex: r.filter, filter: CAP.filters[r.filter] || null })), { alternate: o.alternate });
  if (!frames.length) throw new Error(t('Die Sequenz ist leer'));
  CAP.seq = { stop: false }; if (o.stack) CAP.stack = null;
  const prevStack = CAP.ui.stackCb.checked; CAP.ui.stackCb.checked = !!o.stack;
  let lastFilter = null, sinceAf = 0, lights = 0;
  const flatExp = new Map(), rnd = Math.random, af = () => capAutofocus({ step: capVal(CAP.afUi.step, 100), n: capVal(CAP.afUi.npts, 7), exposure: capVal(CAP.afUi.afExp, 3) });
  capLog(t('Sequenz: {0} Aufnahmen', frames.length));
  try {
    for (let i = 0; i < frames.length; i++) {
      if (CAP.seq.stop || CAP.stop) throw capAborted();
      const f = frames[i], type = f.type || 'Light', light = type === 'Light', dark = type === 'Dark' || type === 'Bias';
      // Darks und Bias brauchen weder Filter noch Fokus; Flats den Filter der Zeile
      if (!dark && CAP.dev.filterwheel && f.filterIndex != null && f.filterIndex !== lastFilter) {
        await capSetFilter(f.filterIndex);
        if (light && o.afFilter && CAP.dev.focuser && lastFilter !== null) { await af(); sinceAf = 0; }
        lastFilter = f.filterIndex;
      }
      if (light && o.afEvery > 0 && CAP.dev.focuser && sinceAf >= o.afEvery) { await af(); sinceAf = 0; }
      if (light && o.ditherEvery > 0 && lights > 0 && lights % o.ditherEvery === 0) await capDither(o.ditherPx, o.settle, rnd);
      let exposure = f.exposure;
      if (type === 'Bias') exposure = Math.max(0.0001, (CAP.info.camera && CAP.info.camera.expMin) || 0.001);
      if (type === 'Flat' && o.autoFlat) {
        const key = (f.filterIndex ?? '') + '/' + (f.bin || 1);
        if (!flatExp.has(key)) flatExp.set(key, await capFindFlatExposure(f.exposure, f.bin || 1));
        exposure = flatExp.get(key);
      }
      o.prog.textContent = t('Aufnahme {0} von {1}: {2} {3} s', i + 1, frames.length, (light ? '' : type + ' ') + (dark ? '' : f.filter || ''), +exposure.toPrecision(4));
      const r = await capExposeShow({ exposure, gain: capVal(CAP.ui.gain, 100), bin: f.bin || 1, object: o.object, type });
      if (light) { sinceAf++; lights++; }
      const name = capFileName(o.object, { ...f, exposure: +exposure.toPrecision(4), filter: dark ? null : f.filter }, r.cards);
      if (CAP.saveDir) { await capSaveFile(name, writeFITS(r.img, r.cards)); capLog(t('Gespeichert: {0}', name)); }
      else addView(r.img, { id: name.replace(/\.fits$/, ''), created: 'Aufnahme', fits: r.cards, activate: false });
    }
    o.prog.textContent = t('Sequenz fertig: {0} Aufnahmen', frames.length); capLog(o.prog.textContent, 'ok');
  } finally { CAP.ui.stackCb.checked = prevStack; CAP.seq = null; }
}
function capFileName(object, f, cards) {
  const safe = s => String(s || '').replace(/[^A-Za-z0-9_+-]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 40);
  const d = (cards.find(c => c.k === 'DATE-OBS') || {}).v || new Date().toISOString();
  return [f.type && f.type !== 'Light' ? f.type : safe(object) || 'Light', safe(f.filter), f.exposure + 's', d.replace(/[-:]/g, '').replace('T', '_').slice(0, 15), String(f.index).padStart(4, '0')].filter(Boolean).join('_') + '.fits';
}
// Dithern: zufälliger Versatz über Pulsführung der Montierung, dann warten, bis sie ruhig ist
async function capDither(amp, settle, rnd = Math.random) {
  const m = CAP.dev.telescope, mi = CAP.info.mount, ci = CAP.info.camera || {};
  if (!m || !mi || !mi.canPulse) { if (!CAP.ditherWarned) { capLog(t('Dithern übersprungen: Montierung kann keine Pulsführung'), 'warn'); CAP.ditherWarned = true; } return null; }
  // Bildmaßstab aus Pixelgröße und Brennweite; ohne Angaben 2″/px annehmen
  let scale = pixelScale((ci.pix || 0) * (CAP.lastBin || 1), mi.focal || 0); if (!Number.isFinite(scale)) scale = 2;
  const [dx, dy] = ditherOffset(rnd, amp), pulses = ditherPulses(dx, dy, scale, mi.rateRA, mi.rateDec);
  for (const p of pulses) {
    await m.put('pulseguide', { Direction: p.dir, Duration: p.ms });
    await capUntil(async () => !(await m.get('ispulseguiding').catch(() => false)), p.ms + 15000, t('Dithern'));
  }
  capLog(t('Gedithert: {0} px, {1} px', dx.toFixed(1), dy.toFixed(1)));
  await capPause(settle * 1000);
  return [dx, dy];
}
// Flat-Belichtung suchen: Probebilder, bis der Median bei etwa 50 % liegt (höchstens 6 Versuche)
async function capFindFlatExposure(start, bin) {
  const ci = CAP.info.camera || {}, min = Math.max(0.0001, ci.expMin || 0.001), samples = [];
  let e = Math.min(60, Math.max(min, start || 1));
  for (let k = 0; k < 6; k++) {
    if (CAP.stop || (CAP.seq && CAP.seq.stop)) throw capAborted();
    const r = await capExpose({ exposure: e, gain: capVal(CAP.ui.gain, 100), bin, type: 'Flat' });
    const m = imageMedian(r.img); samples.push({ e, m });
    capLog(t('Flat-Probe {0} s: Median {1} %', +e.toPrecision(4), (m * 100).toFixed(1)));
    if (flatExposureOk(m, 0.5)) break;
    const nx = flatExposureNext(samples, 0.5, min, 60);
    if (Math.abs(nx - e) < 1e-6) break; // Grenze erreicht
    e = nx;
  }
  const last = samples[samples.length - 1];
  if (last && !flatExposureOk(last.m, 0.5)) capLog(t('Flat-Ziel nicht erreicht (Median {0} %) – Lichtquelle heller oder dunkler stellen', (last.m * 100).toFixed(1)), 'warn');
  capLog(t('Flat-Belichtung: {0} s', +e.toPrecision(4)), 'ok');
  return e;
}
// Speicherort: Desktop → Ordner über den Hauptprozess; Browser → File System Access (Chrome/Edge)
async function capPickDir() {
  if (window.SideraDesktop && window.SideraDesktop.captureDir) { const r = await window.SideraDesktop.captureDir(); return r ? { kind: 'desktop', label: r } : null; }
  if (window.showDirectoryPicker) { const h = await window.showDirectoryPicker({ mode: 'readwrite' }); return { kind: 'fsa', handle: h, label: h.name }; }
  throw new Error(t('Dieser Browser kann nicht direkt in einen Ordner speichern – die Bilder bleiben als Fenster offen.'));
}
async function capSaveFile(name, bytes) {
  const d = CAP.saveDir;
  if (d.kind === 'desktop') return window.SideraDesktop.captureWrite(name, bytes);
  const fh = await d.handle.getFileHandle(name, { create: true }), w = await fh.createWritable(); await w.write(bytes); await w.close();
}
