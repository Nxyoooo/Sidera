// INDI-Brücke des Desktop-Programms ohne Electron: nur lokales Netz, nur INDI-Befehle, Daten und Trennen.
// Mit installiertem indiserver (apt install indi-bin) auch gegen den echten CCD-Simulator.
// Aufruf: node test/desktop_indi_test.js
const path = require('path'), net = require('net'), { spawn, execFileSync } = require('child_process');
const B = require(path.join(__dirname, '..', 'desktop', 'indi_bridge.js'));
let fails = 0;
const ok = (c, m) => { if (!c) fails++; console.log((c ? '  ✓ ' : '  ✗ ') + m); };
const rejects = async (p, re) => { try { await p; return false; } catch (e) { return re.test(e.message) ? e.message : false; } };
const throws = (f, re) => { try { f(); return false; } catch (e) { return re.test(e.message); } };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const noop = () => {};

(async () => {
  // ---------- Prüfungen ohne Server ----------
  ok(await rejects(B.open('w', '8.8.8.8', 7624, noop), /lokalen Netz/), 'öffentliche IP abgelehnt');
  ok(await rejects(B.open('w', 'a b', 7624, noop), /Ungültige Adresse/), 'Adresse mit Leerzeichen abgelehnt');
  ok(await rejects(B.open('w', 'http://127.0.0.1/', 7624, noop), /Ungültige Adresse/), 'URL statt Rechnername abgelehnt');
  ok(await rejects(B.open('w', '127.0.0.1', 70000, noop), /Port/), 'Port außerhalb 1–65535 abgelehnt');
  ok(await rejects(B.open('w', '127.0.0.1', 1, noop), /abgelehnt|ECONN/), 'nicht laufender Server: verständlicher Fehler');
  const good = ['<getProperties version="1.7"/>', '<enableBLOB device="CCD Simulator">Also</enableBLOB>',
    '<newNumberVector device="X" name="CCD_EXPOSURE"><oneNumber name="CCD_EXPOSURE_VALUE">1</oneNumber></newNumberVector>'];
  ok(good.every(g => { try { return B.checkSend(g) === g; } catch (e) { return false; } }), 'INDI-Befehle werden durchgelassen');
  const bad = ['GET / HTTP/1.1', '<getProperties/>\r\nFLUSHALL', '<getProperties/>\nx', 'INFO', '<foo/>', '<getProperties', '', 'x'.repeat(2e6), 42, null];
  ok(bad.every(b => throws(() => B.checkSend(b), /INDI-Befehl/)), 'andere Protokolle, Zeilenumbrüche und Übergrößen abgelehnt');
  ok(throws(() => B.send('w', 999, good[0]), /getrennt/), 'Senden an unbekannte Verbindung abgelehnt');

  // ---------- Daten fließen (einfacher Server, der jede Zeile zurückschickt) ----------
  const got = [];
  const echo = net.createServer(s => { s.on('data', d => { got.push(String(d)); s.write('<defTextVector device="E" name="T"><defText name="a">' + 'x'.repeat(300000) + '</defText></defTextVector>'); }); });
  await new Promise(r => echo.listen(0, '127.0.0.1', r));
  const ev = [];
  const id = await B.open('w', '127.0.0.1', echo.address().port, (i, type, data) => ev.push({ i, type, data }));
  ok(Number.isInteger(id), 'Verbindung geöffnet');
  ok(throws(() => B.send('anderes-fenster', id, good[0]), /getrennt/), 'fremdes Fenster kann die Verbindung nicht benutzen');
  B.send('w', id, good[0]);
  for (let k = 0; k < 50 && ev.filter(e => e.type === 'data').reduce((n, e) => n + e.data.length, 0) < 300000; k++) await sleep(20);
  const recv = ev.filter(e => e.type === 'data' && e.i === id).map(e => e.data).join('');
  ok(got.join('') === good[0] && recv.length > 300000 && recv.startsWith('<defTextVector'), `Daten in beide Richtungen (${recv.length} Zeichen in ${ev.length} Paketen)`);
  // Höchstzahl Verbindungen je Fenster
  const ids = [id]; for (let k = 0; k < 7; k++) ids.push(await B.open('w', '127.0.0.1', echo.address().port, noop));
  ok(await rejects(B.open('w', '127.0.0.1', echo.address().port, noop), /Zu viele/), 'höchstens 8 Verbindungen je Fenster');
  B.closeAll('w'); await sleep(100);
  ok(ev.some(e => e.type === 'close' && e.i === id), 'Trennen wird gemeldet');
  echo.close();

  // ---------- echter INDI-Server ----------
  let have = true; try { execFileSync('which', ['indiserver'], { stdio: 'ignore' }); } catch (e) { have = false; }
  if (!have) console.log('  – indiserver nicht installiert: echter Server nicht geprüft');
  else {
    const port = 19000 + Math.floor(Math.random() * 900);
    const srv = spawn('indiserver', ['-p', String(port), 'indi_simulator_ccd'], { stdio: 'ignore' });
    try {
      let id2 = null; const data = [];
      for (let k = 0; k < 50 && id2 === null; k++) { try { id2 = await B.open('w2', 'localhost', port, (i, type, d) => { if (type === 'data') data.push(d); }); } catch (e) { await sleep(200); } }
      B.send('w2', id2, '<getProperties version="1.7"/>');
      for (let k = 0; k < 50 && !/DRIVER_INFO/.test(data.join('')); k++) await sleep(100);
      ok(/device="CCD Simulator"/.test(data.join('')) && /name="DRIVER_INFO"/.test(data.join('')), 'echter INDI-Server über „localhost“: Eigenschaften des CCD-Simulators empfangen');
      B.close('w2', id2);
    } finally { srv.kill(); }
  }
  console.log(fails ? `\n${fails} Fehler in der INDI-Brücke` : '\nINDI-Brücke in Ordnung');
  process.exit(fails ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
