// Aufnahme-Kern gegen den Alpaca-Simulator: Geräteliste, Verbinden, Belichten, Bild laden (ImageBytes und JSON),
// HFR, Autofokus-Kurve, Filterrad, Montierung (GoTo, Parken), Live-Stacking, Fehlerfälle, Sequenzen, Koordinaten
const { spawn } = require('child_process'), http = require('http'), path = require('path');
const ok = (c, m) => { if (!c) { console.error('✗ ' + m); process.exitCode = 1; } else console.log('✓ ' + m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
function nodeTransport(req) {
  return new Promise((resolve, reject) => {
    const u = new URL(req.url), h = {};
    if (req.contentType) h['Content-Type'] = req.contentType;
    if (req.accept) h.Accept = req.accept;
    const r = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: req.method, headers: h, timeout: req.timeout || 10000 }, res => {
      const parts = []; res.on('data', c => parts.push(c)); res.on('end', () => resolve({ status: res.statusCode, contentType: res.headers['content-type'] || '', body: new Uint8Array(Buffer.concat(parts)) }));
    });
    r.on('timeout', () => r.destroy(new Error('Zeitüberschreitung'))); r.on('error', reject);
    if (req.body) r.write(req.body); r.end();
  });
}
async function waitFor(f, ms = 15000) { const t0 = Date.now(); for (;;) { if (await f()) return true; if (Date.now() - t0 > ms) return false; await sleep(50); } }

(async () => {
  // reine Funktionen
  ok(Math.abs(parseSexagesimal('05:35:17', true) - 5.5881) < 1e-3 && Math.abs(parseSexagesimal('-05 23 28', false) + 5.3911) < 1e-3 && Number.isNaN(parseSexagesimal('25:00', true)), 'Koordinaten lesen (RA/Dec, ungültig erkannt)');
  ok(formatSexagesimal(5.5881, true).startsWith('05h 35m') && formatSexagesimal(-5.3911, false).startsWith('−05° 23′'), 'Koordinaten formatieren: ' + formatSexagesimal(5.5881, true) + ' ' + formatSexagesimal(-5.3911, false));
  const seq = expandSequence([{ filter: 'R', exposure: 60, count: 2 }, { filter: 'G', exposure: 60, count: 1 }, { filter: 'B', exposure: 0, count: 5 }], { alternate: true });
  ok(seq.map(f => f.filter + f.index).join(',') === 'R1,G1,R2' && sequenceDuration(seq, 2) === 186, 'Sequenz abwechselnd, ungültige Zeilen verworfen, Dauer');
  const fc = fitFocusCurve(focusPositions(25000, 600, 9).map(p => ({ pos: p, hfr: Math.sqrt(1.8 ** 2 + ((p - 24700) / 400) ** 2) })));
  ok(fc.ok && Math.abs(fc.best - 24700) < 5 && Math.abs(fc.hfr - 1.8) < 0.05, `Autofokus-Kurve (Hyperbel): bester Punkt ${fc.best}, HFR ${fc.hfr.toFixed(2)}`);
  ok(!fitFocusCurve([10, 20, 30, 40, 50].map((p, i) => ({ pos: p, hfr: 5 - i * 0.5 }))).ok, 'Autofokus: Minimum außerhalb des Bereichs wird abgelehnt');
  // Kalibrierbilder: abwechselnd nur bei Lights, Darks danach
  const seqT = expandSequence([{ type: 'Light', filter: 'R', exposure: 60, count: 2 }, { type: 'Dark', exposure: 60, count: 2 }, { filter: 'G', exposure: 60, count: 1 }], { alternate: true });
  ok(seqT.map(f => (f.type || 'Light')[0] + (f.filter || '') + f.index).join(',') === 'LR1,LG1,LR2,D1,D2', 'Sequenz mit Darks: ' + seqT.map(f => (f.type || 'Light')[0] + (f.filter || '') + f.index).join(','));
  // Flat-Belichtung: lineares Modell mit Offset, Sättigung bei 1
  for (const [start, k, off] of [[1, 0.012, 0.03], [100, 0.05, 0.01], [0.01, 2, 0.002]]) {
    const smp = []; let e = start, it = 0;
    for (; it < 6; it++) { const m = Math.min(1, off + k * e); smp.push({ e, m }); if (flatExposureOk(m, 0.5)) break; e = flatExposureNext(smp, 0.5, 0.001, 60); }
    ok(it < 6 && flatExposureOk(Math.min(1, off + k * e), 0.5), `Flat-Belichtung gefunden (Start ${start} s): ${e.toPrecision(3)} s nach ${it + 1} Proben`);
  }
  // Dithern: Pixel → Pulse (0 Nord, 1 Süd, 2 Ost, 3 West)
  const sid = 0.5 * 15.041 / 3600, pl = ditherPulses(10, -6, 2, sid, sid);
  ok(pl.length === 2 && pl[0].dir === 2 && Math.abs(pl[0].ms - 2659) < 3 && pl[1].dir === 0 && Math.abs(pl[1].ms - 1596) < 3 && ditherPulses(1, 1, NaN, sid, sid).length === 0, 'Dither-Pulse: ' + JSON.stringify(pl));
  ok(Math.abs(pixelScale(3.76, 400) - 1.9388) < 1e-3, 'Bildmaßstab 3,76 µm / 400 mm = 1,94″/px');
  const t0img = new Img(31, 17, 1); for (let i = 0; i < t0img.n; i++) t0img.ch[0][i] = (i % 97) / 96;
  const back = alpacaDecodeImageBytes(alpacaEncodeImageBytes(t0img));
  ok(back.w === 31 && back.h === 17 && Math.abs(back.ch[0][40] - t0img.ch[0][40]) < 1e-4 && Math.abs(back.ch[0][31 * 5 + 7] - t0img.ch[0][31 * 5 + 7]) < 1e-4, 'ImageBytes kodieren/dekodieren ([x][y]-Reihenfolge)');
  let thrown = ''; try { alpacaDecodeImageBytes(new Uint8Array(30)); } catch (e) { thrown = e.message; }
  ok(/unvollständig/.test(thrown), 'kaputte Bilddaten → verständlicher Fehler');
  const hdr = alpacaEncodeImageBytes(t0img); new DataView(hdr.buffer).setInt32(32, 200000, true);
  thrown = ''; try { alpacaDecodeImageBytes(hdr); } catch (e) { thrown = e.message; }
  ok(/zu groß|unvollständig/.test(thrown), 'manipulierte Bildgröße im Kopf abgefangen: ' + thrown);
  thrown = ''; try { alpacaBase('javascript:alert(1)'); } catch (e) { thrown = e.message; }
  ok(/Ungültige Geräteadresse/.test(thrown) && alpacaBase('192.168.1.20:11111') === 'http://192.168.1.20:11111', 'Geräteadressen geprüft');

  // Simulator starten
  const sim = spawn(process.execPath, [path.join(process.env.SIDERA_ROOT || '.', 'tools', 'alpaca_sim.js'), '--port', '0', '--speed', '20', '--width', '480', '--height', '360', '--discovery-port', '0', '--seed', '3']);
  const port = await new Promise((res, rej) => { sim.stdout.on('data', d => { const m = /Port (\d+)/.exec(String(d)); if (m) res(+m[1]); }); sim.on('exit', c => rej(new Error('Simulator beendet: ' + c))); setTimeout(() => rej(new Error('Simulator startet nicht')), 8000); });
  const base = 'http://127.0.0.1:' + port, T = nodeTransport;
  try {
    const devs = await alpacaDevices(T, base);
    ok(devs.length === 4 && ['camera', 'focuser', 'filterwheel', 'telescope'].every(t => devs.some(d => d.type === t)), 'Geräteliste: ' + devs.map(d => d.name).join(', '));
    const cam = new AlpacaDevice(T, base, 'camera', 0), foc = new AlpacaDevice(T, base, 'focuser', 0), fwh = new AlpacaDevice(T, base, 'filterwheel', 0), tel = new AlpacaDevice(T, base, 'telescope', 0);
    thrown = ''; try { await cam.get('cameraxsize'); } catch (e) { thrown = e.message; }
    ok(/Nicht verbunden/.test(thrown), 'Gerätefehler (nicht verbunden) wird gemeldet');
    for (const d of [cam, foc, fwh, tel]) ok(await d.connect(true) === true, d.type + ' verbunden');
    ok(await cam.get('cameraxsize') === 480 && await cam.get('sensortype') === 0, 'Kameradaten gelesen');
    await cam.put('gain', { Gain: 120 }); ok(await cam.get('gain') === 120, 'Verstärkung gesetzt');
    thrown = ''; try { await cam.put('gain', { Gain: 9999 }); } catch (e) { thrown = e.message; }
    ok(/Ungültiger Wert/.test(thrown), 'ungültiger Wert abgelehnt');
    // Montierung: Nachführung an, GoTo
    await tel.put('tracking', { Tracking: true });
    await tel.put('slewtocoordinatesasync', { RightAscension: 5.59, Declination: -5.39 });
    ok(await waitFor(async () => !(await tel.get('slewing'))), 'GoTo beendet');
    ok(Math.abs(await tel.get('rightascension') - 5.59) < 1e-6 && Math.abs(await tel.get('declination') + 5.39) < 1e-6, 'Montierung steht auf dem Ziel');
    // Belichten und laden
    async function expose(sec) { await cam.put('startexposure', { Duration: sec, Light: true }); if (!(await waitFor(() => cam.get('imageready')))) throw new Error('Bild nicht fertig'); return cam.imageArray(await cam.get('maxadu')); }
    const img = await expose(2);
    ok(img.w === 480 && img.h === 360 && img.nc === 1, `Bild geladen (ImageBytes) ${img.w}×${img.h}`);
    const h0 = measureHFR(img); ok(h0.stars > 20 && h0.hfr > 1, `HFR gemessen: ${h0.hfr.toFixed(2)} px aus ${h0.stars} Sternen`);
    // JSON-Weg ergibt dasselbe Bild
    const rj = await T({ method: 'GET', url: cam.url('imagearray') + '?' + cam.query() });
    const ij = alpacaDecodeImageJSON(JSON.parse(Buffer.from(rj.body).toString()), 65535);
    ok(ij.w === img.w && Math.abs(ij.ch[0][12345] - img.ch[0][12345]) < 1e-6, 'Bild als JSON identisch');
    // Autofokus über den Fokussierer
    const pts = [];
    for (const p of focusPositions(await foc.get('position'), 1200, 7)) {
      await foc.put('move', { Position: p }); await waitFor(async () => !(await foc.get('ismoving')));
      const m = measureHFR(await expose(1)); pts.push({ pos: p, hfr: m.hfr });
    }
    const af = fitFocusCurve(pts);
    ok(af.ok && Math.abs(af.best - 25000) < 500, `Autofokus findet den Fokus: ${af.best} (wahr 25000), HFR ${af.hfr && af.hfr.toFixed(2)}, R² ${af.r2 && af.r2.toFixed(3)}`);
    await foc.put('move', { Position: af.best }); await waitFor(async () => !(await foc.get('ismoving')));
    const sharp = measureHFR(await expose(2)); ok(sharp.hfr < h0.hfr, `im Fokus schärfer: HFR ${sharp.hfr.toFixed(2)} < ${h0.hfr.toFixed(2)}`);
    // Filterrad
    const names = await fwh.get('names'); await fwh.put('position', { Position: names.indexOf('Ha') });
    ok(await fwh.get('position') === -1, 'Filterrad meldet Bewegung (−1)');
    ok(await waitFor(async () => (await fwh.get('position')) === names.indexOf('Ha')), 'Filter Ha eingeschwenkt');
    await fwh.put('position', { Position: 0 }); await waitFor(async () => (await fwh.get('position')) === 0);
    // Live-Stacking: drei Aufnahmen mit leichtem Versatz
    const ls = new LiveStack(); const res = [];
    for (let k = 0; k < 3; k++) res.push(await ls.add(await expose(2)));
    const st = ls.image();
    ok(res.every(r => r.ok) && ls.n === 3 && st && st.w === 480, 'Live-Stacking: 3 Bilder registriert (' + res.map(r => `Δ ${(r.dx || 0).toFixed(1)}/${(r.dy || 0).toFixed(1)}`).join(', ') + ')');
    const nz1 = noiseSigma(luminanceOf(img), img.w, img.h), nz3 = noiseSigma(luminanceOf(st), st.w, st.h);
    ok(nz3 < nz1 * 0.85, `Rauschen im Stapel geringer: ${nz3.toExponential(2)} < ${nz1.toExponential(2)}`);
    // Dithern über Pulsführung verschiebt das Feld um den gewünschten Betrag
    const scaleSim = pixelScale(await cam.get('pixelsizex'), (await tel.get('focallength')) * 1000), rate = await tel.get('guideraterightascension');
    const lsD = new LiveStack(); await lsD.add(await expose(2));
    for (const p of ditherPulses(24, -14, scaleSim, rate, await tel.get('guideratedeclination'))) { await tel.put('pulseguide', { Direction: p.dir, Duration: p.ms }); await waitFor(async () => !(await tel.get('ispulseguiding'))); }
    const dres = await lsD.add(await expose(2)), dlen = Math.hypot(dres.dx || 0, dres.dy || 0);
    ok(dres.ok && Math.abs(dlen - Math.hypot(24, 14)) < 7 && Math.abs(dres.dx) > Math.abs(dres.dy), `Dithern verschiebt das Feld: Δ ${(dres.dx || 0).toFixed(1)}/${(dres.dy || 0).toFixed(1)} px (Soll 24/−14)`);
    // Flat-Suche gegen die Simulator-Kamera (Himmel wächst linear mit der Belichtung)
    { const smp = []; let e = 1, it = 0;
      for (; it < 6; it++) { const m = imageMedian(await expose(e)); smp.push({ e, m }); if (flatExposureOk(m, 0.5)) break; e = flatExposureNext(smp, 0.5, 0.001, 60); }
      ok(it < 6, `Flat-Belichtung am Simulator: ${e.toPrecision(3)} s nach ${it + 1} Proben (Median ${(smp[smp.length - 1].m * 100).toFixed(1)} %)`); }
    // FITS-Kopf einer Aufnahme
    const cards = captureFitsCards({ exposure: 2, gain: 120, filter: 'L', ra: 5.59, dec: -5.39, camera: 'Sim-Kamera', bin: 1, date: '2026-12-14T22:00:00', software: 'Sidera' });
    const K = Object.fromEntries(cards.map(c => [c.k, c.v]));
    ok(K.EXPTIME === 2 && K.FILTER === 'L' && Math.abs(K.RA - 83.85) < 1e-9 && /^05 35/.test(K.OBJCTRA) && /^-05 23/.test(K.OBJCTDEC), 'FITS-Kopf: ' + K.OBJCTRA + ' / ' + K.OBJCTDEC);
    const fitsBack = parseFITS(writeFITS(img, cards)); ok(fitsBack.fits.some(c => c.k === 'FILTER' && c.v === 'L'), 'Aufnahme als FITS mit Kopf geschrieben und gelesen');
    // Parken
    await tel.put('park'); ok(await tel.get('atpark') === true && await tel.get('tracking') === false, 'Montierung geparkt');
    thrown = ''; try { await tel.put('slewtocoordinatesasync', { RightAscension: 1, Declination: 1 }); } catch (e) { thrown = e.message; }
    ok(/geparkt/.test(thrown), 'GoTo im geparkten Zustand abgelehnt');
    await tel.put('unpark');
    // Abbrechen einer Belichtung
    await cam.put('startexposure', { Duration: 100, Light: true }); await sleep(50); await cam.put('abortexposure');
    ok(await cam.get('camerastate') === 0 && await cam.get('imageready') === false, 'Belichtung abgebrochen');
  } finally { sim.kill(); }
  console.log(process.exitCode ? '\nFEHLER in den Aufnahme-Tests' : '\nAlle Aufnahme-Tests bestanden');
})().catch(e => { console.error(e); process.exitCode = 1; });
