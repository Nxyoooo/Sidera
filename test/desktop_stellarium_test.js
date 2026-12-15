// Stellarium-Brücke des Desktop-Programms ohne Electron: Fernsteuerung (nur lokales Netz, nur drei Adressen) gegen einen
// nachgebauten Remote-Control-Server, Teleskop-Server (Stellarium-Protokoll) mit echtem TCP-Client.
// Aufruf: node test/desktop_stellarium_test.js
const path = require('path'), http = require('http'), net = require('net');
const S = require(path.join(__dirname, '..', 'desktop', 'stellarium_bridge.js'));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const rejects = async (p, re) => { try { await p; return false; } catch (e) { return re.test(e.message) ? e.message : false; } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function waitFor(f, ms = 3000) { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > ms) return false; await sleep(10); } return true; }

(async () => {
  // ---------- Fernsteuerung (HTTP) ----------
  const seen = [];
  const srv = http.createServer((req, res) => {
    let body = ''; req.on('data', d => { body += d; });
    req.on('end', () => {
      seen.push({ method: req.method, url: req.url, body });
      if (req.url.startsWith('/api/objects/info')) { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify({ raJ2000: 10.68, decJ2000: 41.27, name: 'M31' })); }
      else if (req.url === '/api/main/focus') res.end('ok');
      else if (req.url === '/big') res.end(Buffer.alloc(2 << 20));
      else { res.statusCode = 404; res.end(); }
    });
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + srv.address().port;
  try {
    const r = await S.request({ method: 'GET', url: base + '/api/objects/info?format=json' });
    ok(r.status === 200 && JSON.parse(Buffer.from(r.body).toString()).name === 'M31', 'ausgewähltes Objekt über die Brücke');
    const f = await S.request({ method: 'POST', url: base + '/api/main/focus', body: 'target=M42' });
    ok(f.status === 200 && seen[1].body === 'target=M42' && seen[1].method === 'POST', 'Ausrichten per POST');
    ok(await rejects(S.request({ method: 'GET', url: 'http://8.8.8.8:8090/api/main/status' }), /lokalen Netz/), 'öffentliche IP abgelehnt');
    ok(await rejects(S.request({ method: 'GET', url: base + '/api/stelaction/do?id=actionQuit' }), /Stellarium-Adressen/), 'andere Stellarium-Befehle (z. B. Beenden) abgelehnt');
    ok(await rejects(S.request({ method: 'GET', url: base + '/big' }), /Stellarium-Adressen/), 'fremder Pfad abgelehnt');
    ok(await rejects(S.request({ method: 'GET', url: base + '/api/main/focus' }), /Methode/) && await rejects(S.request({ method: 'POST', url: base + '/api/objects/info' }), /Methode/), 'falsche Methode abgelehnt');
    ok(await rejects(S.request({ method: 'POST', url: base + '/api/main/focus', body: 'x'.repeat(5000) }), /zu groß/), 'zu große Anfrage abgelehnt');
    ok(await rejects(S.request({ method: 'GET', url: 'https://127.0.0.1/api/main/status' }), /Ungültige Adresse/) && await rejects(S.request({ method: 'GET', url: 'http://u:p@127.0.0.1/api/main/status' }), /Ungültige Adresse/), 'nur http ohne Zugangsdaten in der Adresse');
    ok(await rejects(S.request({ method: 'GET', url: 'http://127.0.0.1:1/api/main/status' }), /abgelehnt/), 'nicht laufendes Stellarium gemeldet');
  } finally { srv.close(); }

  // ---------- Protokoll ----------
  const m = S.encodePos(83.82, -5.39, 1700000000000);
  ok(m.length === 24 && m.readUInt16LE(0) === 24 && m.readUInt16LE(2) === 0 && m.readBigInt64LE(4) === 1700000000000000n, 'Positionsmeldung: Kopf und Zeit (µs)');
  ok(Math.abs(m.readUInt32LE(12) / 2 ** 32 * 360 - 83.82) < 1e-6 && Math.abs(m.readInt32LE(16) / 2 ** 30 * 90 + 5.39) < 1e-6, 'Positionsmeldung: RA/Dec');
  const goto = (ra, dec) => { const b = Buffer.alloc(20); b.writeUInt16LE(20, 0); b.writeUInt16LE(0, 2); b.writeBigInt64LE(0n, 4); b.writeUInt32LE(Math.round(ra / 360 * 2 ** 32) >>> 0, 12); b.writeInt32LE(Math.round(dec / 90 * 2 ** 30), 16); return b; };
  const two = Buffer.concat([goto(10.68, 41.27), goto(359.99, -89.5), Buffer.from([20, 0])]);
  const pr = S.parseMessages(two);
  ok(pr.msgs.length === 2 && Math.abs(pr.msgs[0].ra - 10.68) < 1e-6 && Math.abs(pr.msgs[1].dec + 89.5) < 1e-6 && pr.rest.length === 2, 'GoTo-Nachrichten lesen, angefangene Nachricht bleibt im Puffer');
  let bad = false; try { S.parseMessages(Buffer.from([2, 0, 0, 0])); } catch (e) { bad = true; }
  ok(bad, 'unsinnige Länge → Protokollfehler');

  // ---------- Teleskop-Server ----------
  const ev = [];
  ok(await rejects(S.startServer(80, e => ev.push(e)), /Port/), 'Port unter 1024 abgelehnt');
  const port = await S.startServer(0 || 18000 + (process.pid % 1000), e => ev.push(e));
  ok(S.serverState().on && S.serverState().port === port, 'Server läuft auf Port ' + port);
  const c = net.connect({ host: '127.0.0.1', port }); const got = [];
  c.on('data', d => got.push(d));
  await new Promise(r => c.on('connect', r));
  ok(await waitFor(() => ev.some(e => e.kind === 'clients' && e.n === 1)), 'Stellarium verbunden (1 Client gemeldet)');
  ok(S.sendPos(83.82, -5.39) === 1 && await waitFor(() => Buffer.concat(got).length >= 24), 'Position an Stellarium gesendet');
  const back = Buffer.concat(got);
  ok(Math.abs(back.readUInt32LE(12) / 2 ** 32 * 360 - 83.82) < 1e-6, 'Position kommt richtig an');
  // GoTo in zwei Stücken (wie TCP es liefern kann)
  const g = goto(201.365, -43.019); c.write(g.subarray(0, 7)); await sleep(30); c.write(g.subarray(7));
  ok(await waitFor(() => ev.some(e => e.kind === 'goto')), 'GoTo aus Stellarium empfangen');
  const ge = ev.find(e => e.kind === 'goto');
  ok(Math.abs(ge.ra - 201.365) < 1e-6 && Math.abs(ge.dec + 43.019) < 1e-6, `GoTo-Ziel ${ge.ra.toFixed(3)} ${ge.dec.toFixed(3)}`);
  ok(S.sendPos(NaN, 0) === 0 && S.sendPos(10, 95) === 0, 'ungültige Position wird nicht gesendet');
  // Unsinn trennt nur diesen Client
  const c2 = net.connect({ host: '127.0.0.1', port }); await new Promise(r => c2.on('connect', r));
  const closed2 = new Promise(r => c2.on('close', r)); c2.on('error', () => {});
  c2.write(Buffer.from([1, 0, 0, 0, 0, 0]));
  ok(await Promise.race([closed2.then(() => true), sleep(2000).then(() => false)]) && !c.destroyed, 'Protokollfehler trennt nur den fehlerhaften Client');
  // höchstens 4 Clients
  const extra = []; for (let i = 0; i < 5; i++) { const s = net.connect({ host: '127.0.0.1', port }); s.on('error', () => {}); extra.push(s); }
  await sleep(300);
  ok(await waitFor(() => { const last = ev.filter(e => e.kind === 'clients').pop(); return last && last.n <= 4; }) && S.serverState().clients <= 4, 'höchstens 4 gleichzeitige Verbindungen (' + S.serverState().clients + ')');
  for (const s of extra) s.destroy();
  // zweiter Start auf demselben Port ersetzt den ersten
  const p2 = await S.startServer(port, e => ev.push(e));
  ok(p2 === port && S.serverState().on, 'Neustart auf demselben Port');
  const blocker = net.createServer(); await new Promise(r => blocker.listen(port + 1, '127.0.0.1', r));
  ok(await rejects(S.startServer(port + 1, () => {}), /belegt/) && !S.serverState().on, 'belegter Port wird gemeldet');
  blocker.close();
  S.stopServer();
  ok(!S.serverState().on && await rejects(new Promise((res, rej) => { const s = net.connect({ host: '127.0.0.1', port }); s.on('connect', () => { s.destroy(); res(); }); s.on('error', rej); }), /ECONNREFUSED/), 'Server gestoppt');
  c.destroy();
  console.log(fails ? `\n${fails} Fehler` : '\nStellarium-Brücke: alle Tests bestanden');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
