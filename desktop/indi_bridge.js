// INDI-Verbindungen (TCP, XML auf Port 7624) im Hauptprozess für die Web-App. Wie bei Alpaca nur zu Rechnern im
// lokalen Netz (nach DNS-Auflösung), und gesendet werden nur einzeilige INDI-Befehle (getProperties, enableBLOB,
// new…Vector) – die Brücke taugt nicht als allgemeiner TCP-Zugang ins Netz.
'use strict';
const net = require('net');
const { resolveLocalAll } = require('./alpaca_bridge');

const MAX_CONN = 8, MAX_SEND = 1 << 20, CONNECT_TIMEOUT = 10000, FLUSH_BYTES = 4 << 20;
const conns = new Map(); let nextId = 1;
const CMD = /^<(getProperties|enableBLOB|new(Number|Switch|Text|BLOB)Vector)[\s/>]/;

function checkSend(text) {
  if (typeof text !== 'string' || !text.length || text.length > MAX_SEND) throw new Error('Ungültiger INDI-Befehl');
  if (/[\r\n\0]/.test(text) || !CMD.test(text) || !text.endsWith('>')) throw new Error('Ungültiger INDI-Befehl');
  return text;
}
function checkTarget(host, port) {
  host = String(host == null ? '' : host).trim(); port = port == null || port === '' ? 7624 : +port;
  if (!host || host.length > 253 || !/^[\w.\-:[\]%]+$/.test(host)) throw new Error('Ungültige Adresse');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Ungültiger Port');
  return { host, port };
}
// owner: Kennung des Fensters; emit(id, type, data) liefert 'data' (Text) und 'close' (Fehlertext oder null)
async function open(owner, host, port, emit) {
  const t = checkTarget(host, port);
  if ([...conns.values()].filter(c => c.owner === owner).length >= MAX_CONN) throw new Error('Zu viele INDI-Verbindungen');
  // indiserver lauscht oft nur auf IPv4: alle aufgelösten Adressen der Reihe nach versuchen
  let err = null;
  for (const ip of await resolveLocalAll(t.host)) {
    try { return await connectOne(owner, ip, t.port, emit); } catch (e) { err = e; }
  }
  throw err;
}
function connectOne(owner, ip, port, emit) {
  return new Promise((resolve, reject) => {
    const id = nextId++, s = net.connect({ host: ip, port });
    let opened = false, lastErr = null, buf = '', timer = null;
    // Daten gesammelt weitergeben (große Bilder kommen in vielen kleinen Stücken)
    const flush = () => { timer = null; if (buf) { const d = buf; buf = ''; emit(id, 'data', d); } };
    s.setEncoding('utf8');
    s.setTimeout(CONNECT_TIMEOUT);
    s.on('connect', () => { opened = true; s.setTimeout(0); s.setKeepAlive(true, 30000); s.setNoDelay(true); conns.set(id, { s, owner }); resolve(id); });
    s.on('timeout', () => s.destroy(new Error('Zeitüberschreitung – INDI-Server antwortet nicht')));
    s.on('data', d => { buf += d; if (buf.length >= FLUSH_BYTES) { clearTimeout(timer); flush(); } else if (!timer) timer = setTimeout(flush, 15); });
    s.on('error', e => { lastErr = e.code === 'ECONNREFUSED' ? 'Verbindung abgelehnt – läuft der INDI-Server?' : e.message; });
    s.on('close', () => {
      clearTimeout(timer); flush(); conns.delete(id);
      if (opened) emit(id, 'close', lastErr); else reject(new Error(lastErr || 'Verbindung fehlgeschlagen'));
    });
  });
}
function send(owner, id, text) {
  const c = conns.get(id); if (!c || c.owner !== owner) throw new Error('INDI-Verbindung getrennt');
  c.s.write(checkSend(text));
  return true;
}
function close(owner, id) { const c = conns.get(id); if (c && c.owner === owner) { c.s.destroy(); conns.delete(id); } return true; }
function closeAll(owner) { for (const [id, c] of conns) if (owner === undefined || c.owner === owner) { c.s.destroy(); conns.delete(id); } }

module.exports = { open, send, close, closeAll, checkSend, checkTarget };
