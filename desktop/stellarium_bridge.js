// Stellarium-Anbindung im Hauptprozess:
//  1. Fernsteuerung über das Stellarium-Plugin „Remote Control“ (HTTP, Standard-Port 8090): nur Rechner im lokalen Netz,
//     nur die drei benötigten Adressen (Status, ausgewähltes Objekt, Ausrichten) – kein allgemeiner Netzzugang.
//  2. Teleskop-Server für das Stellarium-Plugin „Teleskopsteuerung“ (Typ „Externe Software oder entfernter Rechner“,
//     binäres Stellarium-Protokoll): lauscht nur auf diesem Rechner (127.0.0.1/::1). Stellarium schickt GoTo-Befehle
//     (J2000), Sidera meldet die Position der Montierung zurück; ob ein GoTo die Montierung bewegt, entscheidet die App.
'use strict';
const http = require('http'), net = require('net');
const { resolveLocal } = require('./alpaca_bridge');

const MAX_RESPONSE = 1 << 20, MAX_BODY = 4096, MAX_CLIENTS = 4, MAX_TIMEOUT = 15000;
const PATHS = /^\/api\/(main\/status|objects\/info|main\/focus)$/;

function checkRequest(req) {
  if (!req || typeof req !== 'object') throw new Error('Ungültige Anfrage');
  const method = String(req.method || 'GET').toUpperCase();
  let u; try { u = new URL(String(req.url)); } catch (e) { throw new Error('Ungültige Adresse'); }
  if (u.protocol !== 'http:' || u.username || u.password) throw new Error('Ungültige Adresse');
  const m = PATHS.exec(u.pathname); if (!m) throw new Error('Nur Stellarium-Adressen sind erlaubt');
  // Ausrichten nur per POST, Abfragen nur per GET
  if (method !== (m[1] === 'main/focus' ? 'POST' : 'GET')) throw new Error('Methode nicht erlaubt');
  if (u.search.length > 200) throw new Error('Ungültige Adresse');
  const body = req.body == null ? null : String(req.body);
  if (body && body.length > MAX_BODY) throw new Error('Anfrage zu groß');
  if (method === 'GET' && body) throw new Error('Ungültige Anfrage');
  const timeout = Math.min(MAX_TIMEOUT, Math.max(500, +req.timeout || 5000));
  return { method, u, body, timeout };
}
async function request(req) {
  const { method, u, body, timeout } = checkRequest(req);
  const ip = await resolveLocal(u.hostname);
  return new Promise((resolve, reject) => {
    const headers = { Accept: 'application/json', Host: u.host };
    if (body != null) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; headers['Content-Length'] = Buffer.byteLength(body); }
    const r = http.request({ host: ip, port: u.port || 80, path: u.pathname + u.search, method, headers, timeout }, res => {
      const parts = []; let n = 0;
      res.on('data', c => { n += c.length; if (n > MAX_RESPONSE) { r.destroy(new Error('Antwort zu groß')); return; } parts.push(c); });
      res.on('end', () => { const b = Buffer.concat(parts); resolve({ status: res.statusCode, contentType: String(res.headers['content-type'] || ''), body: new Uint8Array(b.buffer, b.byteOffset, b.length) }); });
      res.on('error', reject);
    });
    r.on('timeout', () => r.destroy(new Error('Zeitüberschreitung – Stellarium antwortet nicht')));
    r.on('error', e => reject(new Error(e.code === 'ECONNREFUSED' ? 'Verbindung abgelehnt – läuft Stellarium mit dem Plugin „Remote Control“?' : e.message)));
    if (body != null) r.write(body);
    r.end();
  });
}

// ---------- Teleskop-Server (Stellarium-Protokoll) ----------
// Nachricht = Länge (uint16 LE, inkl. Kopf), Typ (uint16 LE, 0), Zeit (int64 µs), RA (uint32, 2^32 = 24 h), Dec (int32, 2^30 = 90°)
// GoTo (Stellarium → Sidera): 20 Byte. Position (Sidera → Stellarium): 24 Byte mit zusätzlichem Status (int32, 0 = ok).
function encodePos(raDeg, decDeg, timeMs = Date.now()) {
  const b = Buffer.alloc(24);
  b.writeUInt16LE(24, 0); b.writeUInt16LE(0, 2); b.writeBigInt64LE(BigInt(Math.round(timeMs)) * 1000n, 4);
  const ra = ((raDeg % 360) + 360) % 360;
  b.writeUInt32LE(Math.round(ra / 360 * 4294967296) % 4294967296, 12);
  b.writeInt32LE(Math.max(-1073741824, Math.min(1073741824, Math.round(decDeg / 90 * 1073741824))), 16);
  b.writeInt32LE(0, 20);
  return b;
}
// Liest alle vollständigen Nachrichten aus buf; liefert { msgs: [{ ra, dec }], rest } oder wirft bei Unsinn
function parseMessages(buf) {
  const msgs = []; let o = 0;
  while (buf.length - o >= 4) {
    const len = buf.readUInt16LE(o), type = buf.readUInt16LE(o + 2);
    if (len < 4 || len > 256) throw new Error('Protokollfehler');
    if (buf.length - o < len) break;
    if (type === 0 && len === 20) {
      const ra = buf.readUInt32LE(o + 12) / 4294967296 * 360, dec = buf.readInt32LE(o + 16) / 1073741824 * 90;
      if (Number.isFinite(ra) && dec >= -90 && dec <= 90) msgs.push({ ra, dec });
    }
    o += len;
  }
  return { msgs, rest: buf.subarray(o) };
}
let server = null;
// startServer(port, emit): emit({ kind: 'goto', ra, dec }) bzw. ({ kind: 'clients', n }); liefert den Port
function startServer(port, emit) {
  port = +port || 10001;
  if (!Number.isInteger(port) || port < 1024 || port > 65535) return Promise.reject(new Error('Ungültiger Port'));
  stopServer();
  const clients = new Set(), servers = [];
  const count = () => emit({ kind: 'clients', n: clients.size });
  const onConn = s => {
    // nur Programme auf diesem Rechner (Server lauscht ohnehin nur auf der Loopback-Adresse)
    const ra = String(s.remoteAddress || '').replace(/^::ffff:/, '');
    if ((ra !== '127.0.0.1' && ra !== '::1') || clients.size >= MAX_CLIENTS) { s.destroy(); return; }
    clients.add(s); count();
    let buf = Buffer.alloc(0);
    s.setNoDelay(true);
    s.on('data', d => {
      buf = buf.length ? Buffer.concat([buf, d]) : d;
      if (buf.length > 4096) { s.destroy(); return; }
      try { const r = parseMessages(buf); buf = Buffer.from(r.rest); for (const m of r.msgs) emit({ kind: 'goto', ra: m.ra, dec: m.dec }); }
      catch (e) { s.destroy(); }
    });
    s.on('error', () => {});
    s.on('close', () => { clients.delete(s); count(); });
  };
  const listen = host => new Promise((resolve, reject) => {
    const srv = net.createServer(onConn);
    srv.maxConnections = MAX_CLIENTS;
    srv.once('error', reject);
    srv.listen({ host, port, exclusive: true }, () => { srv.removeListener('error', reject); srv.on('error', () => {}); servers.push(srv); resolve(); });
  });
  server = { clients, servers, port };
  const me = server;
  // IPv4 muss klappen, IPv6 (::1, für „localhost“) ist optional
  return listen('127.0.0.1').then(() => listen('::1').catch(() => {})).then(() => {
    if (server !== me) { for (const s of servers) s.close(); throw new Error('Abgebrochen'); }
    return port;
  }, e => { if (server === me) server = null; for (const s of servers) s.close(); throw new Error(e.code === 'EADDRINUSE' ? 'Port ist schon belegt' : e.message); });
}
function stopServer() {
  if (!server) return;
  for (const c of server.clients) c.destroy();
  for (const s of server.servers) s.close();
  server = null;
}
// Position der Montierung (J2000, Grad) an alle verbundenen Stellarium-Fenster
function sendPos(raDeg, decDeg) {
  if (!server || !Number.isFinite(raDeg) || !Number.isFinite(decDeg) || decDeg < -90 || decDeg > 90) return 0;
  const msg = encodePos(raDeg, decDeg);
  for (const c of server.clients) if (!c.destroyed) c.write(msg);
  return server.clients.size;
}
const serverState = () => (server ? { on: true, port: server.port, clients: server.clients.size } : { on: false });

module.exports = { request, checkRequest, startServer, stopServer, sendPos, serverState, encodePos, parseMessages };
