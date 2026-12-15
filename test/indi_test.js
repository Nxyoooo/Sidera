// INDI-Client gegen echte INDI-Treiber: indiserver mit Kamera-, Montierungs-, Fokussierer- und Filterrad-Simulator.
// Braucht das Paket indi-bin (indiserver, indi_simulator_*). Fehlt es, werden nur die Protokoll-Tests ausgeführt.
const { spawn, execSync } = require('child_process'), net = require('net');
const ok = (c, m) => { if (!c) { console.error('✗ ' + m); process.exitCode = 1; } else console.log('✓ ' + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function nodeConn(host, port) {
  return new Promise((res, rej) => {
    const s = net.connect(port, host); let onData = null, onClose = null;
    s.setEncoding('utf8');
    s.on('data', d => onData && onData(d)); s.on('close', () => onClose && onClose()); s.on('error', e => { rej(e); onClose && onClose(e); });
    s.on('connect', () => res({ send: x => s.write(x), onData: f => { onData = f; }, onClose: f => { onClose = f; }, close: () => s.destroy() }));
  });
}

(async () => {
  // ---------- Protokoll ohne Server ----------
  const got = []; const P = new IndiParser(e => got.push(e));
  const xml = '<defNumberVector device="Kam &amp; Co" name="CCD_EXPOSURE" state="Idle" perm="rw"><defNumber name="CCD_EXPOSURE_VALUE" min="0" max="3600" step="1" format="%g">\n 1 \n</defNumber></defNumberVector>'
    + '<setNumberVector device="M" name="EQUATORIAL_EOD_COORD" state="Busy"><oneNumber name="RA">5:35:17.2</oneNumber><oneNumber name="DEC">-5 23 28</oneNumber></setNumberVector><message device="M" message="Ziel &lt;erreicht&gt;"/>';
  for (let i = 0; i < xml.length; i += 7) P.feed(xml.slice(i, i + 7)); // in kleinen Stücken wie aus dem Netz
  ok(got.length === 3 && got[0].attrs.device === 'Kam & Co' && got[0].children[0].text.trim() === '1' && got[2].attrs.message === 'Ziel <erreicht>', 'XML-Strom in Stücken zerlegt, Entities dekodiert');
  ok(Math.abs(indiNumber('5:35:17.2') - 5.58811) < 1e-4 && Math.abs(indiNumber('-5 23 28') + 5.39111) < 1e-4 && indiNumber(' 12.5 ') === 12.5 && indiNumber('-0:30:00') === -0.5, 'Zahlen auch sexagesimal');
  const raw = new Uint8Array(1000).map((_, i) => (i * 37) & 255), b64 = Buffer.from(raw).toString('base64').replace(/(.{72})/g, '$1\n');
  ok(Buffer.compare(Buffer.from(b64ToBytes(b64)), Buffer.from(raw)) === 0, 'Base64 mit Zeilenumbrüchen dekodiert');
  let thrown = ''; try { new IndiParser(() => {}, 100).feed('<setBLOBVector device="a" name="b"><oneBLOB name="c">' + 'A'.repeat(200)); } catch (e) { thrown = e.message; }
  ok(/zu groß/.test(thrown), 'übergroßer Datenblock abgelehnt');
  const [ra2, de2] = precessRaDec(5.5881, -5.3911, JD_J2000, JD_J2000 + 26 * 365.25), [ra0, de0] = precessRaDec(ra2, de2, JD_J2000 + 26 * 365.25, JD_J2000);
  ok(ra2 - 5.5881 > 0.020 && ra2 - 5.5881 < 0.024 && Math.abs(de2 + 5.3911 - 0.0156) < 0.003 && Math.abs(ra0 - 5.5881) < 1e-7 && Math.abs(de0 + 5.3911) < 1e-6,
    `Präzession J2000 → 2026: ΔRA ${((ra2 - 5.5881) * 3600).toFixed(1)} s, ΔDec ${((de2 + 5.3911) * 3600).toFixed(1)}″, zurück exakt`);
  ok(JSON.stringify(indiBayerOffsets('RGGB')) === '[0,0]' && JSON.stringify(indiBayerOffsets('GRBG')) === '[1,0]' && JSON.stringify(indiBayerOffsets('BGGR')) === '[1,1]', 'Bayer-Muster → Versatz');

  // ---------- echter INDI-Server ----------
  let have = true; try { execSync('command -v indiserver', { stdio: 'ignore' }); } catch (e) { have = false; }
  if (!have) { console.log('– indiserver nicht installiert (apt install indi-bin): Gerätetests übersprungen'); return; }
  const port = 17000 + Math.floor(Math.random() * 2000);
  const srv = spawn('indiserver', ['-p', String(port), 'indi_simulator_ccd', 'indi_simulator_telescope', 'indi_simulator_focus', 'indi_simulator_wheel'], { stdio: 'ignore' });
  let client;
  try {
    let conn = null;
    for (let i = 0; i < 50 && !conn; i++) { try { conn = await nodeConn('127.0.0.1', port); } catch (e) { await sleep(200); } }
    client = new IndiClient(conn); client.getProperties();
    await client.waitFor(() => ['CCD Simulator', 'Telescope Simulator', 'Focuser Simulator', 'Filter Simulator'].every(d => client.prop(d, 'DRIVER_INFO')), 10000, 'Geräteliste');
    const list = indiDeviceList(client);
    const pick = t => list.find(d => d.type === t && d.primary);
    ok(pick('camera') && pick('telescope') && pick('focuser') && pick('filterwheel') && pick('filterwheel').device === 'Filter Simulator', 'Geräteliste: ' + list.map(d => d.type + ':' + d.device).join(', '));
    const cam = new IndiDevice(client, 'CCD Simulator', 'camera'), tel = new IndiDevice(client, 'Telescope Simulator', 'telescope'), foc = new IndiDevice(client, 'Focuser Simulator', 'focuser'), fw = new IndiDevice(client, 'Filter Simulator', 'filterwheel');
    for (const d of [tel, cam, foc, fw]) ok(await d.connect(true) === true, d.dev + ' verbunden');
    // Kamera
    const W = await cam.get('cameraxsize'), H = await cam.get('cameraysize');
    ok(W > 100 && H > 100 && await cam.get('maxadu') === 65535 && await cam.get('pixelsizex') > 0, `Kameradaten: ${W}×${H}, ${await cam.get('pixelsizex')} µm`);
    await cam.put('gain', { Gain: 50 }).catch(() => {}); // nicht jede Kamera hat Gain
    await cam.put('binx', { BinX: 2 });
    cam.setFrameType('Light'); await cam.put('startexposure', { Duration: 1, Light: true });
    ok(await cam.get('imageready') === false, 'Belichtung läuft, Bild noch nicht fertig');
    const t0 = Date.now(); while (!(await cam.get('imageready'))) { if (Date.now() - t0 > 30000) throw new Error('Bild kommt nicht'); await sleep(100); }
    const img = await cam.imageArray();
    ok(img.w === Math.floor(W / 2) && img.h === Math.floor(H / 2) && img.nc === 1, `Bild über INDI geladen (FITS-BLOB) ${img.w}×${img.h}, gebinnt 2×2`);
    let mn = 1, mx = 0; for (let i = 0; i < img.n; i += 7) { mn = Math.min(mn, img.ch[0][i]); mx = Math.max(mx, img.ch[0][i]); }
    ok(mx > mn && await cam.get('imageready') === false, `Bilddaten plausibel (${mn.toFixed(4)}…${mx.toFixed(4)}), danach kein „fertig“ mehr`);
    await cam.put('binx', { BinX: 1 });
    cam.setFrameType('Dark'); await cam.put('startexposure', { Duration: 0.5, Light: false });
    await client.waitFor(() => cam.on('CCD_FRAME_TYPE', 'FRAME_DARK'), 5000, 'Dark');
    ok(true, 'Bildart Dark an den Treiber gemeldet');
    { const t1 = Date.now(); while (!(await cam.get('imageready'))) { if (Date.now() - t1 > 30000) throw new Error('Dark kommt nicht'); await sleep(100); } }
    ok((await cam.imageArray()).w === W, 'Dark geladen (wieder ungebinnt)');
    if (await cam.get('cansetccdtemperature')) { await cam.put('setccdtemperature', { SetCCDTemperature: -5 }); await sleep(300); ok(Number.isFinite(await cam.get('ccdtemperature')), 'Kühlung: Temperatur ' + (await cam.get('ccdtemperature')).toFixed(1) + ' °C'); }
    // Fokussierer
    const p0 = await foc.get('position'), target = p0 + 1500;
    await foc.put('move', { Position: target });
    const tf = Date.now(); while ((await foc.get('ismoving')) || (await foc.get('position')) !== target) { if (Date.now() - tf > 30000) throw new Error('Fokussierer kommt nicht an'); await sleep(100); }
    ok(true, `Fokussierer: ${p0} → ${await foc.get('position')} (max ${await foc.get('maxstep')})`);
    // Filterrad
    const names = await fw.get('names');
    await fw.put('position', { Position: 2 });
    const tw = Date.now(); while ((await fw.get('position')) !== 2) { if (Date.now() - tw > 20000) throw new Error('Filterrad dreht nicht'); await sleep(100); }
    ok(names.length >= 4, `Filterrad auf Position 3 (${names[2]}), Filter: ${names.join(', ')}`);
    // Montierung
    if (await tel.get('atpark')) await tel.put('unpark');
    ok(await tel.get('atpark') === false, 'Montierung entparkt');
    const lst = await tel.get('rightascension'); // Ziel in der Nähe des Meridians
    const [tra, tdec] = [((lst + 0.5) % 24 + 24) % 24, 30];
    await tel.put('slewtocoordinatesasync', { RightAscension: tra, Declination: tdec });
    const ts = Date.now(); await sleep(300); while (await tel.get('slewing')) { if (Date.now() - ts > 120000) throw new Error('GoTo endet nicht'); await sleep(250); }
    const ra = await tel.get('rightascension'), dec = await tel.get('declination');
    ok(Math.abs(((ra - tra + 36) % 24) - 12) * 15 < 0.05 && Math.abs(dec - tdec) < 0.05, `GoTo: Ziel ${tra.toFixed(4)} h / ${tdec}° erreicht (${ra.toFixed(4)} h / ${dec.toFixed(4)}°)`);
    await tel.put('tracking', { Tracking: true }); ok(await tel.get('tracking') === true, 'Nachführung an');
    ok(await tel.get('canpulseguide') === true && (await tel.get('guideraterightascension')) > 0, 'Pulsführung vorhanden, Führgeschwindigkeit ' + ((await tel.get('guideraterightascension')) * 3600).toFixed(2) + ' ″/s');
    await tel.put('pulseguide', { Direction: 2, Duration: 500 });
    await client.waitFor(() => !tel.p('TELESCOPE_TIMED_GUIDE_WE') || tel.p('TELESCOPE_TIMED_GUIDE_WE').state !== 'Busy', 5000, 'Puls');
    ok(true, 'Pulsführung Ost 500 ms ausgeführt');
    const dec0 = await tel.get('declination');
    await tel.put('moveaxis', { Axis: 1, Rate: 2 });
    const started = await client.waitFor(() => tel.on('TELESCOPE_MOTION_NS', 'MOTION_NORTH'), 3000, 'Nord').catch(() => false);
    await sleep(600); await tel.put('moveaxis', { Axis: 1, Rate: 0 });
    const stopped = await client.waitFor(() => !tel.on('TELESCOPE_MOTION_NS', 'MOTION_NORTH') && !tel.on('TELESCOPE_MOTION_NS', 'MOTION_SOUTH'), 3000, 'Stopp').catch(() => false);
    // Hinweis: der Simulator aus INDI 1.9.9 fährt bei MOTION_NORTH zu kleinerer Deklination; geprüft wird daher nur Anfahren und Stoppen
    const dec1 = await tel.get('declination'); await sleep(800); const dec2 = await tel.get('declination');
    ok(started && stopped && Math.abs(dec1 - dec0) > 0.05 && Math.abs(dec2 - dec1) < 0.01, `Handsteuerung Dec gestartet und gestoppt (${dec0.toFixed(3)} → ${dec1.toFixed(3)}°, danach still)`);
    thrown = ''; try { await tel.get('gibtsnicht'); } catch (e) { thrown = e.message; } ok(/nicht unterstützt/.test(thrown), 'unbekannte Abfrage → verständlicher Fehler');
    await tel.put('park', {}, 120000); ok(await tel.get('atpark') === true, 'Montierung geparkt');
    thrown = ''; try { await tel.put('slewtocoordinatesasync', { RightAscension: 1, Declination: 1 }); } catch (e) { thrown = e.message; }
    ok(/geparkt/.test(thrown), 'GoTo im geparkten Zustand abgelehnt');
    for (const d of [cam, foc, fw, tel]) await d.connect(false);
    ok(!cam.on('CONNECTION', 'CONNECT'), 'Geräte getrennt');
    console.log('Meldungen der Treiber (Auszug): ' + client.messages.slice(-3).map(m => m.device + ': ' + m.text).join(' | '));
  } finally { if (client) client.close(); srv.kill(); }
  console.log(process.exitCode ? '\nFEHLER in den INDI-Tests' : '\nAlle INDI-Tests bestanden');
})().catch(e => { console.error(e); process.exitCode = 1; });
