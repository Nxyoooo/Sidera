// Himmelskern ohne DOM: Katalog, Suche, Koordinaten, Projektionen, Bildfeld und Mosaik, Sternzeit, Höhe, Durchgang,
// Sonne, Stellarium-Anfragen (mit Attrappe als Transport)
const ok = (c, m) => { if (!c) { console.error('✗ ' + m); process.exitCode = 1; } else console.log('✓ ' + m); };
const near = (a, b, e) => Math.abs(a - b) <= e;

(async () => {
  // ---------- Katalog ----------
  const cat = skyCatalog();
  ok(cat.stars.n > 4500 && cat.dso.length > 1200 && cat.cons.length >= 88, `Katalog: ${cat.stars.n} Sterne, ${cat.dso.length} Objekte, ${cat.cons.length} Sternbilder`);
  let bad = 0; for (let i = 0; i < cat.stars.n; i++) if (!(cat.stars.ra[i] >= 0 && cat.stars.ra[i] < 360 && Math.abs(cat.stars.dec[i]) <= 90)) bad++;
  for (const o of cat.dso) if (!(o.ra >= 0 && o.ra < 360 && Math.abs(o.dec) <= 90 && o.ids.length)) bad++;
  ok(bad === 0, 'alle Positionen gültig');
  const miss = []; for (let m = 1; m <= 110; m++) if (!cat.index.get('M' + m)) miss.push(m);
  ok(!miss.length, 'alle Messier-Objekte auffindbar (M102 als M101)' + (miss.length ? ': fehlt ' + miss.join(',') : ''));
  const m31 = cat.index.get('M31');
  ok(m31 && near(m31.ra, 10.6847, 0.01) && near(m31.dec, 41.269, 0.01) && m31.type === 'G' && m31.maj > 150, `M31: ${m31.ra} ${m31.dec} ${m31.type} ${m31.maj}′`);
  ok(cat.index.get('NGC224') === m31 && cat.index.get('M102') === cat.index.get('M101'), 'Kennungen und Alias (NGC 224 = M31, M102 → M101)');

  // ---------- Suche ----------
  const s1 = skySearch('m 31', 'de');
  ok(s1[0] && s1[0].obj === m31 && /Andromeda-Galaxie/.test(s1[0].label), 'Suche „m 31“ → ' + (s1[0] && s1[0].label));
  ok(skySearch('Messier 42')[0].obj === cat.index.get('M42') && skySearch('NGC 7000')[0].obj.ids.includes('NGC 7000'), 'Suche „Messier 42“, „NGC 7000“');
  const s2 = skySearch('Andromeda', 'de');
  ok(s2.some(r => r.kind === 'con') && s2.some(r => r.obj === m31), 'Suche „Andromeda“ findet Sternbild und Galaxie');
  const vega = skySearch('Wega', 'de').find(r => r.kind === 'star') || skySearch('Vega', 'en').find(r => r.kind === 'star');
  ok(vega && near(vega.ra, 279.23, 0.05) && near(vega.dec, 38.78, 0.05), 'Stern „Vega“: ' + (vega && vega.label));
  ok(skySearch('Orionnebel', 'de').some(r => r.obj === cat.index.get('M42')) || skySearch('Orion Nebula', 'en').some(r => r.obj === cat.index.get('M42')), 'Suche nach Namen (Orionnebel)');
  ok(skySearch('Туманность Ориона', 'ru').some(r => r.obj === cat.index.get('M42')), 'Suche nach russischem Namen');
  const c1 = skySearch('05:35:17 -05:23:28')[0];
  ok(c1 && c1.kind === 'coord' && near(c1.ra, 83.8208, 1e-3) && near(c1.dec, -5.3911, 1e-3), 'Koordinaten „05:35:17 -05:23:28“');
  const pc = q => skyParseCoords(q);
  ok(near(pc('5h35m17s −5°23′28″')[1], -5.3911, 1e-3) && near(pc('5 35 17 +22 00 52')[0], 83.8208, 1e-3) && near(pc('83.82, -5.39')[0], 83.82, 1e-9)
    && pc('M 31') === null && pc('NGC 224') === null && pc('25:00 10') === null && pc('10 95') === null, 'Koordinaten in mehreren Schreibweisen, Unsinn abgelehnt');
  ok(skySearch('').length === 0 && skySearch('xyzzy-unbekannt').length === 0, 'leere/unbekannte Suche');
  ok(skyNearest(10.70, 41.25, 0.5).obj === m31 && skyNearest(279.2, 38.8, 0.3, 3).kind === 'star', 'nächstes Objekt zu einer Position');

  // ---------- Projektionen ----------
  let err = 0;
  for (const [ra0, dec0] of [[0, 0], [83, -5], [10, 89.9], [200, -70]]) for (const [dr, dd] of [[1, 1], [-3, 2], [0.01, -0.02], [20, -10]]) {
    for (const st of [false, true]) {
      const ra = skyNorm360(ra0 + dr), dec = Math.max(-89.99, Math.min(89.99, dec0 + dd)), [x, y] = skyToPlane(ra, dec, ra0, dec0, st), [r2, d2] = skyFromPlane(x, y, ra0, dec0, st);
      err = Math.max(err, skySep(ra, dec, r2, d2));
    }
  }
  ok(err < 1e-9, 'Ebene hin und zurück (gnomonisch, stereografisch), Fehler ' + err.toExponential(1) + '°');
  const [xe, ye] = skyToPlane(84, -5, 83, -5, false);
  ok(xe > 0 && Math.abs(ye) < 2e-3, 'ξ zeigt nach Osten (größere RA)');
  ok(near(skySep(0, 0, 90, 0), 90, 1e-12) && near(skySep(10, 89, 190, 89), 2, 1e-9) && near(skySep(1, 1, 1, 1 + 1e-7), 1e-7, 1e-12), 'Winkelabstand');

  // ---------- Bildfeld und Mosaik ----------
  const fov = skyFov({ focal: 400, pix: 3.76, w: 6248, h: 4176 });
  ok(near(fov.scale, 1.939, 0.002) && near(fov.w, 3.3641, 0.001) && near(fov.h, 2.2490, 0.001), `Bildfeld ${fov.w.toFixed(3)}° × ${fov.h.toFixed(3)}°, ${fov.scale.toFixed(3)}″/px`);
  ok(skyFov({ focal: 0, pix: 3.76, w: 100, h: 100 }) === null, 'Bildfeld ohne Brennweite → null');
  const one = skyMosaic(83.82, -5.39, fov, 0, 1, 1, 0)[0];
  const diag = skySep(one.corners[0][0], one.corners[0][1], one.corners[2][0], one.corners[2][1]);
  ok(near(one.ra, 83.82, 1e-9) && near(diag, 2 * Math.atan(Math.hypot(fov.tw, fov.th) / 2) * 180 / Math.PI, 1e-9), 'Einzelfeld: Mitte und Diagonale');
  const c0 = one.corners; // oben links, oben rechts, unten rechts, unten links (Norden oben, Osten links)
  ok(c0[0][1] > -5.39 && c0[3][1] < -5.39 && c0[0][0] > 83.82 && c0[1][0] < 83.82, 'Ausrichtung 0°: Norden oben, Osten links');
  const mo = skyMosaic(83.82, -5.39, fov, 0, 2, 1, 0.1);
  ok(mo.length === 2 && mo[0].ra > mo[1].ra && near(skySep(mo[0].ra, mo[0].dec, mo[1].ra, mo[1].dec), 2 * Math.atan(0.9 * fov.tw / 2) * 180 / Math.PI, 2e-3), 'Mosaik 2×1, 10 % Überlappung: Feld 1 östlich, Abstand 0,9 × Breite');
  const mr = skyMosaic(83.82, -5.39, fov, 90, 2, 1, 0.1);
  ok(mr[1].dec > mr[0].dec + 2.5 && near(mr[0].ra, mr[1].ra, 1e-6), 'Drehung 90°: Bildoberkante zeigt nach Osten, Spalten laufen nach Norden');
  const mz = skyMosaic(10, 89.5, fov, 30, 3, 3, 0.2);
  ok(mz.length === 9 && near(skySep(mz[4].ra, mz[4].dec, 10, 89.5), 0, 1e-9) && mz.every(p => Math.abs(p.dec) <= 90), 'Mosaik 3×3 am Pol, Mitte stimmt');
  const sz = skyMosaicSize(fov, 2, 2, 0.1);
  ok(sz[0] > fov.w * 1.8 && sz[0] < fov.w * 2, 'Mosaik-Gesamtgröße ' + sz.map(v => v.toFixed(2)).join(' × ') + '°');
  const ol = skyRectOutline(83.82, -5.39, 0, 0, 0, fov.tw, fov.th, 4);
  ok(ol.length === 16 && near(skySep(ol[0][0], ol[0][1], c0[0][0], c0[0][1]), 0, 1e-9), 'Umriss beginnt in der Ecke oben links');

  // ---------- Zeit, Höhe, Durchgang ----------
  ok(near(skyGmst(new Date(Date.UTC(1987, 3, 10, 0, 0, 0))), 197.693195, 2e-4) && near(skyGmst(new Date(Date.UTC(2000, 0, 1, 12))), 280.46061837, 1e-6), 'Sternzeit Greenwich (Meeus 12.a)');
  const lat = 48.1, lon = 11.6, d0 = new Date(Date.UTC(2026, 11, 15, 21, 0, 0));
  const aa = skyAltAz(83.82, -5.39, lat, lon, d0), back = skyFromAltAz(aa.alt, aa.az, lat, lon, d0);
  ok(skySep(back[0], back[1], 83.82, -5.39) < 1e-6, `Höhe/Azimut hin und zurück (M42: ${aa.alt.toFixed(1)}°/${aa.az.toFixed(1)}°)`);
  const pol = skyAltAz(37.95, 89.264, lat, lon, d0);
  ok(Math.abs(pol.alt - lat) < 1.0, 'Polarstern steht etwa in Höhe der Breite: ' + pol.alt.toFixed(2) + '°');
  const tr = skyTransit(83.82, -5.39, lat, lon, d0, 20);
  const atT = skyAltAz(83.82, -5.39, lat, lon, tr.transit);
  ok(tr.transit > d0 && tr.transit - d0 < 864e5 && near(atT.alt, tr.maxAlt, 0.02) && near(atT.az, 180, 0.1), `Kulmination ${tr.transit.toISOString().slice(11, 16)} UT, ${tr.maxAlt.toFixed(1)}° im Süden`);
  ok(tr.rise && tr.set && near(skyAltAz(83.82, -5.39, lat, lon, tr.rise).alt, 20, 0.05) && near(skyAltAz(83.82, -5.39, lat, lon, tr.set).alt, 20, 0.05), 'über 20°: Auf- und Untergang stimmen');
  ok(skyTransit(37.95, 89.264, lat, lon, d0, 0).always && skyTransit(83.82, -75, lat, lon, d0, 0).never, 'zirkumpolar / nie sichtbar');
  ok(near(skySunAlt(new Date(Date.UTC(2026, 5, 21, 12, 2, 0)), 50, 0), 63.43, 0.15) && skySunAlt(new Date(Date.UTC(2026, 11, 15, 0, 0)), 50, 0) < -60, 'Sonnenhöhe (Sommer-Mittag, Winter-Mitternacht)');
  const cur = skyAltCurve(83.82, -5.39, lat, lon, d0, new Date(d0.getTime() + 864e5), 25);
  ok(cur.length === 25 && near(cur[0].alt, aa.alt, 1e-9), 'Höhenverlauf');

  // ---------- Stellarium (Attrappe) ----------
  const reqs = [];
  const mock = res => async req => { reqs.push(req); return { status: res.status, body: new TextEncoder().encode(res.body) }; };
  const sel = await skyStelSelected(mock({ status: 200, body: JSON.stringify({ raJ2000: 83.822, decJ2000: -5.391, name: 'M42', 'localized-name': 'Orionnebel' }) }), '192.168.1.5:8090');
  ok(sel.name === 'Orionnebel' && near(sel.ra, 83.822, 1e-9) && reqs[0].url === 'http://192.168.1.5:8090/api/objects/info?format=json' && reqs[0].method === 'GET', 'Stellarium: ausgewähltes Objekt lesen');
  let thr = ''; try { await skyStelSelected(mock({ status: 200, body: 'no object selected' }), ''); } catch (e) { thr = e.message; }
  ok(/kein Objekt/.test(thr) && reqs[1].url.startsWith('http://127.0.0.1:8090/'), 'Stellarium: nichts ausgewählt → Meldung, Standardadresse');
  await skyStelShow(mock({ status: 200, body: 'ok' }), '[::1]:8091', { name: 'M31' });
  ok(reqs[2].method === 'POST' && reqs[2].url === 'http://[::1]:8091/api/main/focus' && reqs[2].body === 'target=M31', 'Stellarium: auf Objekt ausrichten (IPv6-Adresse)');
  await skyStelShow(mock({ status: 200, body: 'ok' }), 'localhost', { ra: 90, dec: 0 });
  const pv = JSON.parse(decodeURIComponent(reqs[3].body.replace(/^position=/, '')));
  ok(near(pv[0], 0, 1e-9) && near(pv[1], 1, 1e-9) && near(pv[2], 0, 1e-9), 'Stellarium: auf Position ausrichten (J2000-Vektor)');
  thr = ''; try { await skyStelShow(mock({ status: 401, body: '' }), 'localhost', { name: 'M31' }); } catch (e) { thr = e.message; }
  ok(/401/.test(thr), 'Stellarium: Fehlerstatus gemeldet');

  console.log(process.exitCode ? '\nFEHLER in den Himmels-Tests' : '\nAlle Himmels-Tests bestanden');
})().catch(e => { console.error(e); process.exitCode = 1; });
