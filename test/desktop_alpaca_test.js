// Alpaca-Brücke des Desktop-Programms ohne Electron: nur lokales Netz, nur Alpaca-Pfade, Netzwerksuche, Bilddaten.
// Aufruf: node test/desktop_alpaca_test.js
const path = require('path'), { spawn } = require('child_process');
const B = require(path.join(__dirname, '..', 'desktop', 'alpaca_bridge.js'));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const rejects = async (p, re) => { try { await p; return false; } catch (e) { return re.test(e.message) ? e.message : false; } };

(async () => {
  ok(['127.0.0.1', '10.0.0.5', '172.20.1.1', '192.168.178.30', '169.254.3.3', '::1', 'fe80::1', 'fd00::5', '::ffff:192.168.1.2'].every(B.isLocalIP), 'private Adressen erkannt');
  ok(!['8.8.8.8', '172.32.0.1', '100.64.1.1', '2001:4860::8888', '::ffff:8.8.8.8', 'localhost'].some(B.isLocalIP), 'öffentliche Adressen abgelehnt');
  const sim = spawn(process.execPath, [path.join(__dirname, '..', 'tools', 'alpaca_sim.js'), '--port', '0', '--speed', '50', '--width', '320', '--height', '240', '--discovery-port', '32299']);
  const port = await new Promise((res, rej) => { sim.stdout.on('data', d => { const m = /Port (\d+)/.exec(String(d)); if (m) res(+m[1]); }); setTimeout(() => rej(new Error('Simulator startet nicht')), 8000); });
  const base = 'http://127.0.0.1:' + port;
  try {
    const r = await B.request({ method: 'GET', url: base + '/management/v1/configureddevices?ClientID=1&ClientTransactionID=1' });
    ok(r.status === 200 && JSON.parse(Buffer.from(r.body).toString()).Value.length === 4, 'Geräteliste über die Brücke');
    const lh = await B.request({ method: 'GET', url: 'http://localhost:' + port + '/api/v1/camera/0/connected?ClientID=1&ClientTransactionID=2' });
    ok(lh.status === 200, 'Hostname „localhost“ wird aufgelöst und zugelassen');
    ok(await rejects(B.request({ method: 'GET', url: 'http://8.8.8.8/api/v1/camera/0/connected' }), /lokalen Netz/), 'öffentliche IP abgelehnt');
    ok(await rejects(B.request({ method: 'GET', url: base + '/admin/config' }), /Nur Alpaca/), 'fremder Pfad abgelehnt');
    ok(await rejects(B.request({ method: 'GET', url: base + '/api/v1/camera/0/../../../etc' }), /Nur Alpaca|lokalen/), 'Pfad mit ../ abgelehnt');
    ok(await rejects(B.request({ method: 'DELETE', url: base + '/api/v1/camera/0/connected' }), /Methode/), 'Methode DELETE abgelehnt');
    ok(await rejects(B.request({ method: 'GET', url: 'file:///etc/passwd' }), /http/), 'file:-Adresse abgelehnt');
    ok(await rejects(B.request({ method: 'GET', url: 'http://user:pw@127.0.0.1:' + port + '/api/v1/camera/0/connected' }), /Ungültige/), 'Zugangsdaten in der Adresse abgelehnt');
    ok(await rejects(B.request({ method: 'PUT', url: base + '/api/v1/camera/0/connected', body: 'x'.repeat(70000) }), /zu groß/), 'zu große Anfrage abgelehnt');
    ok(await rejects(B.request({ method: 'GET', url: 'http://127.0.0.1:1/api/v1/camera/0/connected' }), /abgelehnt|ECONN/), 'nicht laufender Server: verständlicher Fehler');
    // Belichten und Bild über die Brücke laden
    const put = (m, body) => B.request({ method: 'PUT', url: `${base}/api/v1/camera/0/${m}`, body });
    await put('connected', 'Connected=True&ClientID=1&ClientTransactionID=3');
    await put('startexposure', 'Duration=1&Light=True&ClientID=1&ClientTransactionID=4');
    let ready = false; for (let k = 0; k < 100 && !ready; k++) { await new Promise(r => setTimeout(r, 30)); ready = JSON.parse(Buffer.from((await B.request({ method: 'GET', url: base + '/api/v1/camera/0/imageready?ClientID=1&ClientTransactionID=5' })).body).toString()).Value; }
    const img = await B.request({ method: 'GET', url: base + '/api/v1/camera/0/imagearray?ClientID=1&ClientTransactionID=6', accept: 'application/imagebytes' });
    ok(ready && img.status === 200 && /imagebytes/.test(img.contentType) && img.body.length === 44 + 2 * 320 * 240 && img.body instanceof Uint8Array, 'Bild (ImageBytes) über die Brücke: ' + img.body.length + ' Bytes');
    // Netzwerksuche
    const found = await B.discover({ port: 32299, timeout: 800 });
    ok(found.some(f => f.port === port), 'Netzwerksuche findet den Simulator: ' + JSON.stringify(found));
  } finally { sim.kill(); }
  console.log(fails ? `\n${fails} Fehler in den Brücken-Tests` : '\nAlpaca-Brücke: alle Tests bestanden');
  process.exitCode = fails ? 1 : 0;
})().catch(e => { console.error(e); process.exitCode = 1; });
