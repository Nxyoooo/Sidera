// Nur für UI-Tests: stellt die echten Desktop-Brücken (desktop/indi_bridge.js, desktop/ascom_bridge.js, desktop/stellarium_bridge.js) per HTTP
// auf 127.0.0.1 bereit, damit die Seite im Test-Browser sie wie über window.SideraDesktop benutzen kann.
// ASCOM läuft dabei als Test-Build des Hilfsprozesses unter Mono mit den Test-Treibern (wie test/desktop_ascom_test.js).
// Aufruf: node test/ui/driver_relay.js   → schreibt „Port <n>“ (und „ASCOM ja/nein“)
'use strict';
const http = require('http'), path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..', '..');
const indi = require(path.join(ROOT, 'desktop', 'indi_bridge.js'));
const ascom = require(path.join(ROOT, 'desktop', 'ascom_bridge.js'));
const stel = require(path.join(ROOT, 'desktop', 'stellarium_bridge.js'));

let ascomOk = false;
try {
  execFileSync('mcs', ['--version'], { stdio: 'ignore' }); execFileSync('mono', ['--version'], { stdio: 'ignore' });
  const out = path.join(ROOT, 'test', 'out', 'ascom'); fs.mkdirSync(out, { recursive: true });
  const refs = ['-r:System.Web.Extensions.dll', '-r:System.Windows.Forms.dll'];
  execFileSync('mcs', ['-nologo', '-langversion:5', '-define:SIDERA_TEST', '-target:exe', ...refs, '-out:' + path.join(out, 'SideraAscomTest.exe'), path.join(ROOT, 'desktop', 'ascom', 'SideraAscom.cs')]);
  execFileSync('mcs', ['-nologo', '-langversion:5', '-target:library', '-out:' + path.join(out, 'SideraTestDrivers.dll'), path.join(ROOT, 'test', 'ascom', 'SideraTestDrivers.cs')]);
  process.env.SIDERA_ASCOM_TEST_ASSEMBLY = path.join(out, 'SideraTestDrivers.dll');
  ascom._setCommand({ 64: ['mono', path.join(out, 'SideraAscomTest.exe')] });
  ascomOk = true;
} catch (e) { /* ohne Mono kein ASCOM-Teil */ }

const events = []; let waiting = [];
const emit = (id, type, data) => { events.push({ id, type, data }); const w = waiting; waiting = []; w.forEach(f => f()); };
const stelEvents = []; let stelWaiting = [];
const stelEmit = m => { stelEvents.push(m); const w = stelWaiting; stelWaiting = []; w.forEach(f => f()); };
const body = req => new Promise(res => { const p = []; req.on('data', c => p.push(c)); req.on('end', () => { try { res(JSON.parse(Buffer.concat(p).toString() || '{}')); } catch (e) { res({}); } }); });

const srv = http.createServer(async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.end(); return; }
  const send = (o, st = 200) => { res.writeHead(st, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
  try {
    const b = req.method === 'POST' ? await body(req) : {};
    switch (req.url) {
      case '/indi/open': send({ id: await indi.open('page', b.host, b.port, emit) }); break;
      case '/indi/send': send({ ok: indi.send('page', b.id, b.text) }); break;
      case '/indi/close': send({ ok: indi.close('page', b.id) }); break;
      case '/indi/events': {
        if (!events.length) await new Promise(r => { waiting.push(r); setTimeout(r, 1000); });
        send(events.splice(0)); break;
      }
      case '/ascom': {
        const r = await ascom.call(b);
        // Bilddaten (Uint8Array) als Base64, die Seite wandelt zurück
        if (r.ok && r.value instanceof Uint8Array) r.value = { b64: Buffer.from(r.value).toString('base64') };
        send(r); break;
      }
      case '/stel/http': { const r = await stel.request(b); send({ status: r.status, contentType: r.contentType, b64: Buffer.from(r.body).toString('base64') }); break; }
      case '/stel/server': if (b.on) await stel.startServer(b.port, stelEmit); else stel.stopServer(); send(stel.serverState()); break;
      case '/stel/pos': send({ n: stel.sendPos(+b.ra, +b.dec) }); break;
      case '/stel/events': {
        if (!stelEvents.length) await new Promise(r => { stelWaiting.push(r); setTimeout(r, 1000); });
        send(stelEvents.splice(0)); break;
      }
      default: send({ error: 'unbekannt' }, 404);
    }
  } catch (e) { send({ error: e.message }, 500); }
});
srv.listen(0, '127.0.0.1', () => { console.log('Port ' + srv.address().port + ' ASCOM ' + (ascomOk ? 'ja' : 'nein')); });
process.on('SIGTERM', () => { indi.closeAll(); ascom.shutdown(); stel.stopServer(); process.exit(0); });
