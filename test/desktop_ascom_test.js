// ASCOM-Brücke des Desktop-Programms: Hilfsprozess (desktop/ascom/SideraAscom.cs) + desktop/ascom_bridge.js + Adapter (src/76d_ascom.js)
// Windows (CI): echte COM-Treiber (test/ascom/SideraTestDrivers.cs, mit regasm registriert und im ASCOM-Profil eingetragen),
//               auf Wunsch zusätzlich die Simulatoren der ASCOM-Plattform (SIDERA_ASCOM_SIMULATORS=1).
// Linux:        Hilfsprozess als Test-Build unter Mono, Test-Treiber direkt geladen (ohne COM).
// Aufruf: python3 tools/run_node_test.py desktop_ascom_test.js
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const ROOT = process.env.SIDERA_ROOT || '.';
const bridge = require(path.join(ROOT, 'desktop', 'ascom_bridge.js'));
const ok = (c, m) => { if (!c) { console.error('✗ ' + m); process.exitCode = 1; } else console.log('✓ ' + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function fails(p) { try { await p; return null; } catch (e) { return e; } }

(async () => {
  const win = process.platform === 'win32';
  if (!win) {
    let mcs = true; try { execFileSync('mcs', ['--version'], { stdio: 'ignore' }); execFileSync('mono', ['--version'], { stdio: 'ignore' }); } catch (e) { mcs = false; }
    if (!mcs) { console.log('– weder Windows noch Mono (mcs): ASCOM-Brücke nicht geprüft'); return; }
    const out = path.join(ROOT, 'test', 'out', 'ascom'); fs.mkdirSync(out, { recursive: true });
    const refs = ['-r:System.Web.Extensions.dll', '-r:System.Windows.Forms.dll'];
    execFileSync('mcs', ['-nologo', '-langversion:5', '-define:SIDERA_TEST', '-target:exe', ...refs, '-out:' + path.join(out, 'SideraAscomTest.exe'), path.join(ROOT, 'desktop', 'ascom', 'SideraAscom.cs')]);
    execFileSync('mcs', ['-nologo', '-langversion:5', '-target:library', '-out:' + path.join(out, 'SideraTestDrivers.dll'), path.join(ROOT, 'test', 'ascom', 'SideraTestDrivers.cs')]);
    process.env.SIDERA_ASCOM_TEST_ASSEMBLY = path.join(out, 'SideraTestDrivers.dll');
    bridge._setCommand({ 64: ['mono', path.join(out, 'SideraAscomTest.exe')] });
    console.log('(Linux: Hilfsprozess unter Mono, Test-Treiber ohne COM)');
  } else if (!bridge.available()) { console.log('✗ Hilfsprogramm fehlt – erst node desktop/scripts/build-ascom.js'); process.exitCode = 1; return; }

  // ---------- Anfragen der Seite werden geprüft ----------
  const bad = [{ op: 'exec' }, { op: 'create', type: 'camera', progid: 'a b' }, { op: 'create', type: 'toaster', progid: 'x.y' }, { op: 'get', h: 999, member: 'Name' },
    { op: 'create', type: 'camera', progid: '' }, null, { op: 'choose', type: 'camera', progid: '../x' }];
  const rej = []; for (const b of bad) { try { bridge.check(b); rej.push(false); } catch (e) { rej.push(true); } }
  ok(rej.every(Boolean), 'ungültige Anfragen der Seite abgelehnt');

  const T = req => bridge.request(req);
  try {
    ok(await T({ op: 'ping' }) === 'pong', 'Hilfsprozess antwortet');
    const list = await T({ op: 'list' });
    const has = (t, p) => list.some(d => d.type === t && d.progid === p);
    ok(has('camera', 'Sidera.Test.Camera') && has('focuser', 'Sidera.Test.Focuser') && has('filterwheel', 'Sidera.Test.FilterWheel') && has('telescope', 'Sidera.Test.Telescope'),
      'Treiberliste aus dem ASCOM-Profil: ' + list.map(d => d.progid).join(', '));
    let e = await fails(T({ op: 'create', type: 'camera', progid: 'WScript.Shell' }));
    ok(e && /Kein ASCOM-Treiber/.test(e.message), 'Nicht-Treiber (WScript.Shell) wird nicht erzeugt');
    const mk = async (type, progid) => { const r = await T({ op: 'create', type, progid }); return new AscomDevice(T, r.h, type, progid, progid); };

    // Kamera
    const cam = await mk('camera', 'Sidera.Test.Camera');
    e = await fails(cam.get('cameraxsize'));
    ok(e && e.alpacaNumber === 0x407, 'vor dem Verbinden: ASCOM-Fehler „nicht verbunden“ (0x407): ' + (e && e.message));
    ok(await cam.connect(true) === true, 'Kamera verbunden');
    ok(await cam.get('cameraxsize') === 64 && await cam.get('cameraysize') === 48 && await cam.get('pixelsizex') === 3.76, 'Kameradaten gelesen');
    e = await fails(cam.put('gain', { Gain: 9999 }));
    ok(e && e.alpacaNumber === 0x401, 'ungültiger Wert → 0x401: ' + (e && e.message));
    e = await fails(cam.get('action')); ok(e && e.alpacaNumber === 0x400, 'nicht freigegebener Befehl (Action) abgelehnt');
    e = await fails(T({ op: 'set', h: cam.h, member: 'Connected', value: 'ja' })); ok(e, 'falscher Werttyp abgelehnt');
    await cam.put('gain', { Gain: 120 }); ok(await cam.get('gain') === 120, 'Verstärkung gesetzt');
    await cam.put('binx', { BinX: 2 }); await cam.put('biny', { BinY: 2 });
    await cam.put('startexposure', { Duration: 0.2, Light: true });
    const t0 = Date.now(); while (!(await cam.get('imageready'))) { if (Date.now() - t0 > 10000) throw new Error('Bild kommt nicht'); await sleep(50); }
    const img = await cam.imageArray(65535);
    const px = (x, y) => Math.round(img.ch[0][y * img.w + x] * 65535);
    ok(img.w === 32 && img.h === 24 && px(3, 5) === 1305 && px(31, 0) === 4100, `Bild über die Brücke: ${img.w}×${img.h}, Reihenfolge [x,y] richtig (${px(3, 5)}, ${px(31, 0)})`);
    ok(!fs.existsSync(path.join(require('os').tmpdir(), 'sidera-ascom')) || fs.readdirSync(path.join(require('os').tmpdir(), 'sidera-ascom')).length === 0, 'temporäre Bilddatei gelöscht');
    await cam.put('setccdtemperature', { SetCCDTemperature: -5 }); await cam.put('cooleron', { CoolerOn: true });
    ok(await cam.get('cooleron') === true && Number.isFinite(await cam.get('ccdtemperature')), 'Kühlung gesetzt');
    // Fokussierer
    const foc = await mk('focuser', 'Sidera.Test.Focuser'); await foc.connect(true);
    await foc.put('move', { Position: 30000 });
    const tf = Date.now(); while (await foc.get('ismoving')) { if (Date.now() - tf > 10000) throw new Error('Fokussierer steht nicht'); await sleep(50); }
    ok(await foc.get('position') === 30000 && await foc.get('maxstep') === 50000, 'Fokussierer auf 30000 gefahren');
    e = await fails(foc.get('temperature')); ok(e && e.alpacaNumber === 0x400, 'nicht vorhandene Eigenschaft → 0x400 „nicht unterstützt“');
    // Filterrad
    const fw = await mk('filterwheel', 'Sidera.Test.FilterWheel'); await fw.connect(true);
    const names = await fw.get('names');
    await fw.put('position', { Position: 3 });
    ok(await fw.get('position') === -1, 'Filterrad meldet Bewegung (−1)');
    const tw = Date.now(); while ((await fw.get('position')) !== 3) { if (Date.now() - tw > 5000) throw new Error('Filterrad dreht nicht'); await sleep(50); }
    ok(names.join(',') === 'L,R,G,B,Ha', 'Filterrad: ' + names.join(', ') + ' → B');
    // Montierung
    const tel = await mk('telescope', 'Sidera.Test.Telescope'); await tel.connect(true);
    e = await fails(tel.put('slewtocoordinatesasync', { RightAscension: 5.5, Declination: -5.4 }));
    ok(await tel.get('atpark') === true && e && e.alpacaNumber === 0x408, 'GoTo im geparkten Zustand → 0x408');
    await tel.put('unpark'); await tel.put('tracking', { Tracking: true });
    await tel.put('slewtocoordinatesasync', { RightAscension: 5.5, Declination: -5.4 });
    const ts = Date.now(); await sleep(50); while (await tel.get('slewing')) { if (Date.now() - ts > 10000) throw new Error('GoTo endet nicht'); await sleep(50); }
    ok(await tel.get('rightascension') === 5.5 && await tel.get('declination') === -5.4 && await tel.get('tracking') === true, 'GoTo ausgeführt, Nachführung an');
    await tel.put('pulseguide', { Direction: 2, Duration: 300 }); ok(await tel.get('ispulseguiding') === true, 'Pulsführung läuft');
    await tel.put('moveaxis', { Axis: 0, Rate: 2 }); ok(await tel.get('slewing') === true, 'Handsteuerung bewegt');
    await tel.put('moveaxis', { Axis: 0, Rate: 0 }); ok(await tel.get('slewing') === false, 'Handsteuerung gestoppt');
    ok(Math.abs(await tel.get('focallength') - 0.4) < 1e-9 && await tel.get('equatorialsystem') === 2, 'Brennweite und Koordinatensystem gelesen');
    await tel.put('park', {}, 60000); ok(await tel.get('atpark') === true, 'Montierung geparkt');
    // 32-Bit-Treiber (nur Windows-CI: nur mit 32-Bit-regasm registriert)
    if (win && list.some(d => d.progid === 'Sidera.Test.Focuser32')) {
      const r = await T({ op: 'create', type: 'focuser', progid: 'Sidera.Test.Focuser32' });
      const f32 = new AscomDevice(T, r.h, 'focuser', 'Sidera.Test.Focuser32', 'Sidera.Test.Focuser32'); await f32.connect(true);
      ok(r.bits === 32 && await f32.get('maxstep') === 50000, '32-Bit-Treiber im 32-Bit-Hilfsprozess geladen');
      await f32.connect(false); await f32.release();
    }
    // Simulatoren der ASCOM-Plattform (falls installiert)
    if (process.env.SIDERA_ASCOM_SIMULATORS === '1') {
      const sims = list.filter(d => /^ASCOM\.Simulator\.(Camera|Telescope|Focuser|FilterWheel)$/i.test(d.progid));
      ok(sims.length >= 3, 'ASCOM-Simulatoren gefunden: ' + sims.map(d => d.progid).join(', '));
      const sc = sims.find(d => d.type === 'camera');
      if (sc) {
        const c = await mk('camera', sc.progid); await c.connect(true);
        await c.put('startexposure', { Duration: 0.5, Light: true });
        const t1 = Date.now(); while (!(await c.get('imageready'))) { if (Date.now() - t1 > 30000) throw new Error('Simulator-Bild kommt nicht'); await sleep(100); }
        const im = await c.imageArray(await c.get('maxadu'));
        ok(im.w === await c.get('cameraxsize') && im.h === await c.get('cameraysize'), `ASCOM-Kamerasimulator: Bild ${im.w}×${im.h}`);
        await c.connect(false);
      }
      const st = sims.find(d => d.type === 'telescope');
      if (st) {
        const m = await mk('telescope', st.progid); await m.connect(true);
        if (await m.get('atpark')) await m.put('unpark');
        await m.put('tracking', { Tracking: true });
        const lst = await m.get('siderealtime');
        await m.put('slewtocoordinatesasync', { RightAscension: (lst + 1) % 24, Declination: 40 });
        const t2 = Date.now(); await sleep(200); while (await m.get('slewing')) { if (Date.now() - t2 > 120000) throw new Error('Simulator-GoTo endet nicht'); await sleep(200); }
        ok(Math.abs(await m.get('declination') - 40) < 0.1, 'ASCOM-Montierungssimulator: GoTo ausgeführt');
        await m.connect(false);
      }
    }
    for (const d of [cam, foc, fw, tel]) { await d.connect(false); await d.release(); }
    ok(true, 'Geräte getrennt und freigegeben');
  } finally { bridge.shutdown(); }
  console.log(process.exitCode ? '\nFEHLER in den ASCOM-Tests' : '\nAlle ASCOM-Tests bestanden');
})().catch(e => { console.error(e); bridge.shutdown(); process.exitCode = 1; });
