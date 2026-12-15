// Brücke für die Gerätesteuerung (ASCOM Alpaca) im Hauptprozess: Die Web-App darf wegen CORS/CSP selbst keine
// Geräte im Netz ansprechen. Erlaubt sind ausschließlich Alpaca-Adressen (/api/v1/…, /management/…) auf Rechnern im
// lokalen Netz (private IPv4/IPv6-Adressen, localhost) – die Brücke taugt nicht als allgemeiner Netzzugang.
'use strict';
const http = require('http'), https = require('https'), dns = require('dns'), dgram = require('dgram'), os = require('os'), net = require('net');

const MAX_RESPONSE = 768 * 1024 * 1024, MAX_BODY = 64 * 1024, MAX_TIMEOUT = 180000;

function isLocalIP(ip) {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split('.').map(Number);
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  if (net.isIPv6(ip)) {
    const s = ip.toLowerCase();
    if (s === '::1') return true;
    const m = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(s); if (m) return isLocalIP(m[1]);
    return /^f[cd]/.test(s) || /^fe[89ab]/.test(s); // fc00::/7 (ULA), fe80::/10 (link-local)
  }
  return false;
}
// alle Adressen eines Namens – nur wenn jede im lokalen Netz liegt (z. B. „localhost“ → ::1 und 127.0.0.1)
async function resolveLocalAll(host) {
  const h = host.replace(/^\[|\]$/g, '');
  if (net.isIP(h)) { if (!isLocalIP(h)) throw new Error('Nur Geräte im lokalen Netz sind erlaubt'); return [h]; }
  const all = await dns.promises.lookup(h, { all: true });
  if (!all.length || !all.every(a => isLocalIP(a.address))) throw new Error('Nur Geräte im lokalen Netz sind erlaubt');
  return all.map(a => a.address); // aufgelöste Adressen verwenden (kein zweites, anderes DNS-Ergebnis)
}
async function resolveLocal(host) { return (await resolveLocalAll(host))[0]; }
function checkRequest(req) {
  if (!req || typeof req !== 'object') throw new Error('Ungültige Anfrage');
  const method = String(req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'PUT') throw new Error('Methode nicht erlaubt');
  let u; try { u = new URL(String(req.url)); } catch (e) { throw new Error('Ungültige Adresse'); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Nur http/https');
  if (u.username || u.password) throw new Error('Ungültige Adresse');
  if (!/^\/(api\/v1\/[a-z]+\/\d+\/[a-z]+|management\/(apiversions|v1\/(description|configureddevices)))$/i.test(u.pathname)) throw new Error('Nur Alpaca-Adressen sind erlaubt');
  const body = req.body == null ? null : String(req.body);
  if (body && body.length > MAX_BODY) throw new Error('Anfrage zu groß');
  const timeout = Math.min(MAX_TIMEOUT, Math.max(500, +req.timeout || 10000));
  const accept = typeof req.accept === 'string' && /^[\w/+.,;= -]{1,100}$/.test(req.accept) ? req.accept : 'application/json';
  return { method, u, body, timeout, accept };
}
async function request(req) {
  const { method, u, body, timeout, accept } = checkRequest(req);
  const ip = await resolveLocal(u.hostname);
  const lib = u.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const headers = { Accept: accept, Host: u.host };
    if (body != null) { headers['Content-Type'] = 'application/x-www-form-urlencoded'; headers['Content-Length'] = Buffer.byteLength(body); }
    const r = lib.request({ host: ip, port: u.port || (u.protocol === 'https:' ? 443 : 80), path: u.pathname + u.search, method, headers, timeout, servername: net.isIP(u.hostname) ? undefined : u.hostname }, res => {
      const parts = []; let n = 0;
      res.on('data', c => { n += c.length; if (n > MAX_RESPONSE) { r.destroy(new Error('Antwort zu groß')); return; } parts.push(c); });
      res.on('end', () => { const b = Buffer.concat(parts); resolve({ status: res.statusCode, contentType: String(res.headers['content-type'] || ''), body: new Uint8Array(b.buffer, b.byteOffset, b.length) }); });
      res.on('error', reject);
    });
    r.on('timeout', () => r.destroy(new Error('Zeitüberschreitung – Gerät antwortet nicht')));
    r.on('error', e => reject(new Error(e.code === 'ECONNREFUSED' ? 'Verbindung abgelehnt – läuft der Alpaca-Server?' : e.message)));
    if (body != null) r.write(body);
    r.end();
  });
}
// Alpaca-Suche: UDP-Rundruf „alpacadiscovery1“ an Port 32227 (alle Netzwerkkarten), Antwort {"AlpacaPort": n}
function broadcastAddrs() {
  const out = new Set(['255.255.255.255']);
  for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) {
    if (a.family !== 'IPv4' && a.family !== 4) continue; if (a.internal) { out.add('127.0.0.1'); continue; }
    const ip = a.address.split('.').map(Number), m = a.netmask.split('.').map(Number);
    out.add(ip.map((x, i) => (x | (~m[i] & 255)) & 255).join('.'));
  }
  return [...out];
}
function discover(opts = {}) {
  const port = opts.port || 32227, wait = Math.min(5000, Math.max(300, opts.timeout || 1500));
  return new Promise(resolve => {
    const found = new Map(), sock = dgram.createSocket('udp4');
    const done = () => { try { sock.close(); } catch (e) { /* schon zu */ } resolve([...found.values()]); };
    sock.on('error', done);
    sock.on('message', (msg, rinfo) => {
      try { const o = JSON.parse(String(msg)); const p = o.AlpacaPort | 0; if (p > 0 && p < 65536 && isLocalIP(rinfo.address)) found.set(rinfo.address + ':' + p, { host: rinfo.address, port: p }); } catch (e) { /* keine Alpaca-Antwort */ }
    });
    sock.bind(0, () => {
      try { sock.setBroadcast(true); } catch (e) { /* egal */ }
      for (const a of broadcastAddrs()) sock.send('alpacadiscovery1', port, a, () => {});
      setTimeout(done, wait);
    });
  });
}
module.exports = { request, discover, isLocalIP, resolveLocal, resolveLocalAll, checkRequest };
