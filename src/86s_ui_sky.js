// =====================================================================
//  Himmel (Reiter im Arbeitsbereich Aufnahme): Himmelskarte statt der Bildfläche, Objektsuche, Höhe und Durchgang,
//  Bildfeld und Mosaik einrahmen (Rahmen in der Karte ziehen, drehen), GoTo je Feld, Mosaik aufnehmen,
//  Stellarium (Fernsteuerung per Plugin „Remote Control“ und – im Desktop-Programm – Teleskop-Server für das
//  Plugin „Teleskopsteuerung“). Rechenkern ohne DOM: 76s_sky.js, Katalog: 76k_skycat.js
// =====================================================================
const SKY = { ui: null, map: null, tgt: null, mount: null, stel: { on: false, clients: 0, off: null }, siteAsked: false };
const SKY_DEF = { view: { ra: 83.82, dec: -5.39, fov: 60 }, frame: { ra: 83.82, dec: -5.39, rot: 0, cols: 1, rows: 1, overlap: 15 }, cam: { focal: 400, pix: 3.76, w: 6248, h: 4176 },
  site: { lat: 50, lon: 10, minAlt: 20 }, layers: { grid: true, lines: true, names: true, horizon: true, dso: true } };
const skyGet = k => { const v = store.get('sky_' + k, null); return v && typeof v === 'object' ? { ...SKY_DEF[k], ...v } : { ...SKY_DEF[k] }; };
const skySet = (k, v) => store.set('sky_' + k, v);
const skyLang = () => (typeof I18N !== 'undefined' && I18N.lang) || 'de';
const skyFmtTime = d => (d ? d.toLocaleTimeString(skyLang(), { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }) : '–');
const SKY_TYPE = { G: 'Galaxie', OC: 'Offener Sternhaufen', GC: 'Kugelsternhaufen', PN: 'Planetarischer Nebel', EN: 'Emissionsnebel', RN: 'Reflexionsnebel', SNR: 'Supernovaüberrest', DN: 'Dunkelnebel', DS: 'Sterngruppe' };

function skyTransport() {
  const D = typeof window !== 'undefined' && window.SideraDesktop;
  return D && D.stellarium ? req => D.stellarium(req) : async req => {
    try { return await capFetchTransport(req); } catch (e) { throw new Error(t('Stellarium nicht erreichbar. Im Browser im Plugin „Remote Control“ CORS erlauben – oder das Desktop-Programm verwenden.')); }
  };
}

// ---------- Reiter ----------
function buildCapSky(p) {
  const frame = skyGet('frame'), cam = skyGet('cam'), site = skyGet('site'), layers = skyGet('layers');
  const D = (typeof window !== 'undefined' && window.SideraDesktop) || {};
  // Suche
  const q = el('input', { class: 'inp', type: 'search', placeholder: 'M31, NGC 7000, Wega, 05:35 −05:23 …', 'aria-label': 'Objekt suchen', autocomplete: 'off' });
  const res = el('div', { class: 'sky-results', role: 'listbox', 'data-noi18n': '' }); res.hidden = true;
  const runSearch = () => {
    const hits = skySearch(q.value, skyLang(), 10); res.innerHTML = ''; res.hidden = !hits.length;
    for (const h of hits) res.append(el('button', { class: 'sky-hit', role: 'option', text: h.label, onclick: () => { skySetTarget(h, true); res.hidden = true; } }));
    return hits;
  };
  q.addEventListener('input', runSearch);
  q.addEventListener('keydown', e => { if (e.key === 'Enter') { const h = runSearch()[0]; if (h) { skySetTarget(h, true); res.hidden = true; } else toast(t('Nichts gefunden'), 'err'); } else if (e.key === 'Escape') res.hidden = true; });
  // Ziel
  const tName = el('div', { class: 'sky-tname', 'data-noi18n': '' }), tSub = el('div', { class: 'sky-tsub muted sm', 'data-noi18n': '' }), tPos = el('div', { class: 'cap-meas', 'data-noi18n': '' });
  const tAlt = el('div', { class: 'sky-talt sm', 'data-noi18n': '' }), altCv = el('canvas', { class: 'sky-altcv', width: 600, height: 170, 'aria-label': 'Höhenverlauf' });
  const card = el('div', { class: 'sky-card' }, tName, tSub, tPos, tAlt, altCv,
    el('div', { class: 'cap-btns' },
      el('button', { class: 'btn primary sm', text: 'GoTo', title: 'Montierung auf die Bildmitte schwenken', 'data-need': 'telescope', onclick: () => skyGotoFrame() }),
      el('button', { class: 'btn ghost sm', text: 'In der Karte zeigen', onclick: () => skyCenterOn(SKY.tgt) }),
      el('button', { class: 'btn ghost sm', text: 'Rahmen aufs Ziel', title: 'Bildmitte wieder auf das Objekt setzen', onclick: () => { if (SKY.tgt) skySetFrame({ ra: SKY.tgt.ra, dec: SKY.tgt.dec }); } })));
  card.hidden = true;
  // Bildfeld
  const num = (v, step, a) => capNum(v, step, a);
  const focal = num(cam.focal, 1, { min: 10, max: 20000, 'aria-label': 'Brennweite' }), pix = num(cam.pix, 0.01, { min: 0.5, max: 30, 'aria-label': 'Pixelgröße' });
  const sw = num(cam.w, 1, { min: 16, max: 30000, 'aria-label': 'Sensorbreite' }), sh = num(cam.h, 1, { min: 16, max: 30000, 'aria-label': 'Sensorhöhe' });
  const rot = num(frame.rot, 1, { min: -180, max: 360, 'aria-label': 'Drehung' }), rotR = el('input', { type: 'range', min: '0', max: '359', step: '1', value: String(skyNorm360(frame.rot)), 'aria-label': 'Drehung' });
  const cols = num(frame.cols, 1, { min: 1, max: 10, 'aria-label': 'Spalten' }), rows = num(frame.rows, 1, { min: 1, max: 10, 'aria-label': 'Zeilen' }), ov = num(frame.overlap, 1, { min: 0, max: 60, 'aria-label': 'Überlappung' });
  const fovTxt = el('div', { class: 'cap-meas', 'data-noi18n': '' }), panels = el('div', { class: 'sky-panels', 'data-noi18n': '' });
  const camChange = () => { skySet('cam', { focal: capVal(focal, 400), pix: capVal(pix, 3.76), w: Math.round(capVal(sw, 6000)), h: Math.round(capVal(sh, 4000)) }); skyRefresh(); };
  [focal, pix, sw, sh].forEach(x => x.addEventListener('change', camChange));
  const frameChange = r => {
    const f = skyGet('frame');
    f.rot = skyNorm360(r != null ? r : capVal(rot, 0)); f.cols = Math.max(1, Math.min(10, Math.round(capVal(cols, 1)))); f.rows = Math.max(1, Math.min(10, Math.round(capVal(rows, 1)))); f.overlap = Math.max(0, Math.min(60, capVal(ov, 15)));
    skySet('frame', f); skyRefresh();
  };
  rot.addEventListener('change', () => frameChange()); rotR.addEventListener('input', () => frameChange(+rotR.value));
  [cols, rows, ov].forEach(x => x.addEventListener('change', () => frameChange()));
  const fromDev = el('button', { class: 'btn ghost xs', text: 'Von den Geräten', title: 'Brennweite der Montierung, Pixelgröße und Sensorgröße der Kamera übernehmen', onclick: () => {
    const c = CAP.info.camera, m = CAP.info.mount; let n = 0;
    if (m && m.focal > 0) { focal.value = String(Math.round(m.focal)); n++; }
    if (c && c.pix > 0) { pix.value = String(+c.pix.toFixed(2)); n++; }
    if (c && c.w > 0 && c.h > 0) { sw.value = String(c.w); sh.value = String(c.h); n++; }
    if (!n) toast(t('Keine Angaben von den Geräten – erst Kamera und Montierung verbinden'), 'err'); else camChange();
  } });
  // Ort
  const lat = num(site.lat, 0.01, { min: -90, max: 90, 'aria-label': 'Breite' }), lon = num(site.lon, 0.01, { min: -180, max: 180, 'aria-label': 'Länge' }), minAlt = num(site.minAlt, 1, { min: -5, max: 80, 'aria-label': 'Mindesthöhe' });
  const siteChange = () => { skySet('site', { lat: Math.max(-90, Math.min(90, capVal(lat, 50))), lon: Math.max(-180, Math.min(180, capVal(lon, 10))), minAlt: Math.max(-5, Math.min(80, capVal(minAlt, 20))) }); skyRefresh(); };
  [lat, lon, minAlt].forEach(x => x.addEventListener('change', siteChange));
  const siteBtn = el('button', { class: 'btn ghost xs', text: 'Von der Montierung', 'data-need': 'telescope', onclick: () => skySiteFromMount(true) });
  // Anzeige
  const layerBox = el('div', { class: 'sky-layers' });
  for (const [k, l] of [['grid', 'Koordinatennetz'], ['lines', 'Sternbilder'], ['names', 'Namen'], ['horizon', 'Horizont'], ['dso', 'Deep-Sky-Objekte']]) {
    const cb = el('input', { type: 'checkbox' }); cb.checked = layers[k] !== false;
    cb.addEventListener('change', () => { const L = skyGet('layers'); L[k] = cb.checked; skySet('layers', L); skyDraw(); });
    layerBox.append(el('label', { class: 'prm-bool inline' }, cb, el('span', { text: l })));
  }
  // Stellarium
  const stAddr = el('input', { class: 'inp', value: store.get('skyStelAddr', '127.0.0.1:8090'), placeholder: '127.0.0.1:8090', 'aria-label': 'Stellarium-Adresse' });
  stAddr.addEventListener('change', () => store.set('skyStelAddr', stAddr.value.trim()));
  const stBtns = el('div', { class: 'cap-btns' },
    el('button', { class: 'btn ghost sm', text: 'Auswahl aus Stellarium', title: 'Das in Stellarium ausgewählte Objekt als Ziel übernehmen', onclick: () => skyFromStellarium() }),
    el('button', { class: 'btn ghost sm', text: 'In Stellarium zeigen', title: 'Stellarium auf das Ziel ausrichten', onclick: () => skyToStellarium() }));
  const stBox = el('div', { class: 'sky-stel' }, capRow('Adresse (Remote Control)', stAddr), stBtns);
  if (D.stelServer) {
    const on = el('input', { type: 'checkbox' }), port = capNum(store.get('skyStelPort', 10001), 1, { min: 1024, max: 65535, 'aria-label': 'Port' });
    const doGoto = el('input', { type: 'checkbox' }); doGoto.checked = store.get('skyStelGoto', true);
    doGoto.addEventListener('change', () => store.set('skyStelGoto', doGoto.checked));
    const st = el('span', { class: 'muted sm sky-stelst', text: 'aus' });
    on.addEventListener('change', () => skyStelServer(on.checked, Math.round(capVal(port, 10001))));
    port.addEventListener('change', () => { store.set('skyStelPort', Math.round(capVal(port, 10001))); if (on.checked) skyStelServer(true, Math.round(capVal(port, 10001))); });
    SKY.stel.ui = { on, st, doGoto };
    stBox.append(el('label', { class: 'prm prm-bool' }, on, el('span', { text: 'Teleskop-Server für Stellarium' })), capRow('Port', port, st),
      el('label', { class: 'prm prm-bool' }, doGoto, el('span', { text: 'GoTo-Befehle aus Stellarium ausführen' })),
      el('details', { class: 'cap-help sm muted' }, el('summary', { text: 'So richtest du Stellarium ein' }),
        el('p', { text: 'Teleskop: Plugin „Teleskopsteuerung“ aktivieren → Teleskop hinzufügen → „Externe Software oder entfernter Rechner“, Host localhost, Port wie oben, Koordinatensystem J2000. Stellarium zeigt dann die Position der Montierung, und Strg+1 schwenkt sie über Sidera zum ausgewählten Objekt.' }),
        el('p', { text: 'Ziel holen/zeigen: Plugin „Remote Control“ aktivieren und starten (Port 8090).' })));
  } else {
    stBox.append(el('p', { class: 'muted sm', text: 'Im Browser: Plugin „Remote Control“ in Stellarium aktivieren und dort CORS erlauben. Den Teleskop-Server (GoTo aus Stellarium) gibt es nur im Desktop-Programm.' }));
  }
  p.append(q, res, card,
    el('h4', { class: 'cap-h', text: 'Bildfeld' }),
    capRow('Brennweite (mm)', focal), capRow('Pixelgröße (µm)', pix), el('div', { class: 'cap-row sky-sensor' }, el('span', { class: 'cap-lbl', text: 'Sensor (px)' }), sw, el('span', { class: 'muted', text: '×' }), sh), fromDev, fovTxt,
    capRow('Drehung (°)', rot), rotR,
    el('div', { class: 'cap-row sky-mos' }, el('span', { class: 'cap-lbl', text: 'Mosaik' }), cols, el('span', { class: 'muted', text: '×' }), rows),
    capRow('Überlappung (%)', ov), panels,
    el('div', { class: 'cap-btns' },
      el('button', { class: 'btn primary sm', text: 'GoTo Bildmitte', 'data-need': 'telescope', onclick: () => skyGotoFrame() }),
      el('button', { class: 'btn ghost sm sky-mosrun', text: 'Mosaik aufnehmen', title: 'Jedes Feld anfahren und die Sequenz aus dem Reiter „Sequenz“ aufnehmen', 'data-need': 'camera', onclick: () => skyRunMosaic() })),
    el('p', { class: 'muted sm', text: 'In der Karte: Rahmen ziehen verschiebt den Bildausschnitt, Klick wählt ein Objekt, Doppelklick setzt die Bildmitte.' }),
    el('h4', { class: 'cap-h', text: 'Standort' }),
    capRow('Breite (°, Nord +)', lat), capRow('Länge (°, Ost +)', lon), capRow('Mindesthöhe (°)', minAlt), siteBtn,
    el('h4', { class: 'cap-h', text: 'Anzeige' }), layerBox,
    el('h4', { class: 'cap-h', text: 'Stellarium' }), stBox,
    el('p', { class: 'sky-credit muted', text: 'Sterne: Hipparcos (XHIP) über d3-celestial (BSD-3-Clause) · Objekte: OpenNGC (CC BY-SA 4.0)' }));
  SKY.ui = { q, res, card, tName, tSub, tPos, tAlt, altCv, fovTxt, panels, rot, rotR, lat, lon, minAlt, focal, pix, sw, sh, cols, rows, ov };
  if (D.onStel) SKY.stel.off = D.onStel(skyOnStelEvent);
  const tg = store.get('sky_target', null);
  if (tg && Number.isFinite(tg.ra) && Number.isFinite(tg.dec)) skySetTarget(skyRehydrate(tg), false, true);
  skyEnsureMap();
  skyRefresh();
}
// gespeichertes Ziel wieder mit dem Katalogobjekt verbinden (Name in der aktuellen Sprache)
function skyRehydrate(tg) {
  if (tg.kind === 'dso' && tg.id) { const o = skyCatalog().index.get(skyKey(tg.id)); if (o) return skyDsoHit(o, skyLang()); }
  if (tg.kind === 'star' && Number.isInteger(tg.star) && tg.star >= 0 && tg.star < skyCatalog().stars.n) return skyStarHit(tg.star, skyLang());
  return { kind: 'coord', ra: tg.ra, dec: tg.dec, label: String(tg.label || '').slice(0, 80) };
}
// Ziel wählen: Infokarte, Rahmen dorthin (wenn moveFrame), Karte zentrieren
function skySetTarget(h, moveFrame, quiet) {
  if (!h || !Number.isFinite(h.ra) || !Number.isFinite(h.dec)) return;
  if (h.kind === 'con') { skyCenterOn(h, 60); return; } // Sternbild: nur hinschauen
  SKY.tgt = h;
  store.set('sky_target', { kind: h.kind, ra: h.ra, dec: h.dec, id: h.obj ? h.obj.id : null, star: h.star != null ? h.star : null, label: h.label });
  if (moveFrame) skySetFrame({ ra: h.ra, dec: h.dec }, true);
  if (!quiet) skyCenterOn(h);
  skyRefresh();
}
function skySetFrame(pos, noRefresh) { const f = skyGet('frame'); f.ra = skyNorm360(pos.ra); f.dec = Math.max(-90, Math.min(90, pos.dec)); skySet('frame', f); if (!noRefresh) skyRefresh(); }
// kurzer Name für Sequenz/Dateien und Stellarium (M31, NGC 7000, Vega)
function skyTargetName(h) {
  if (!h) return '';
  if (h.obj) return h.obj.id;
  if (h.kind === 'star') { const nm = skyCatalog().stars.names.get(h.star) || {}; return nm.en || nm.bayer || ''; }
  return '';
}
function skyCenterOn(h, fov) {
  if (!h || !SKY.map) return;
  const v = SKY.map.view; v.ra = h.ra; v.dec = h.dec;
  if (fov) v.fov = fov;
  else if (h.obj && h.obj.maj) v.fov = Math.max(1.5, Math.min(v.fov, Math.max(4, h.obj.maj / 60 * 8)));
  skySaveView(); skyDraw();
}

// ---------- Anzeige im Reiter ----------
function skyFovNow() { const c = skyGet('cam'); return skyFov({ focal: c.focal, pix: c.pix, w: c.w, h: c.h }); }
function skyRefresh() {
  const U = SKY.ui; if (!U) return;
  const f = skyGet('frame'), fov = skyFovNow(), s = skyGet('site'), L = skyLang();
  if (document.activeElement !== U.rot) U.rot.value = String(+f.rot.toFixed(1));
  U.rotR.value = String(Math.round(skyNorm360(f.rot)) % 360);
  if (fov) {
    const sz = skyMosaicSize(fov, f.cols, f.rows, f.overlap / 100), dm = v => v >= 2 ? v.toFixed(2) + '°' : (v * 60).toFixed(1) + '′';
    U.fovTxt.textContent = t('Bildfeld {0} × {1} · {2}″/px', dm(fov.w), dm(fov.h), fov.scale.toFixed(2)) + (f.cols * f.rows > 1 ? ' · ' + t('Mosaik {0} × {1}', dm(sz[0]), dm(sz[1])) : '');
  } else U.fovTxt.textContent = t('Brennweite, Pixel- und Sensorgröße angeben');
  // Felder des Mosaiks mit GoTo
  U.panels.innerHTML = '';
  if (fov && f.cols * f.rows > 1) {
    for (const pn of skyMosaic(f.ra, f.dec, fov, f.rot, f.cols, f.rows, f.overlap / 100)) {
      U.panels.append(el('div', { class: 'sky-panel' }, el('span', { class: 'sky-pn', text: String(pn.n) }), el('span', { class: 'mono sm', text: formatSexagesimal(pn.ra / 15, true) + '  ' + formatSexagesimal(pn.dec, false) }),
        el('button', { class: 'btn ghost xs', text: 'GoTo', 'data-need': 'telescope', onclick: () => capRun(() => capGoto(pn.ra / 15, pn.dec)) })));
    }
  }
  // Infokarte
  const h = SKY.tgt; U.card.hidden = !h;
  if (h) {
    const o = h.obj;
    U.tName.textContent = o ? o.ids.slice(0, 2).join(' · ') + (skyDsoName(o, L) ? ' – ' + skyDsoName(o, L) : '') : h.label;
    U.tSub.textContent = o ? [t(SKY_TYPE[o.type] || 'Objekt'), o.mag != null ? o.mag.toFixed(1) + ' mag' : null, o.maj ? (o.maj >= 1 ? o.maj.toFixed(o.maj < 10 ? 1 : 0) + '′' : (o.maj * 60).toFixed(0) + '″') + (o.min && o.min !== o.maj ? ' × ' + (o.min >= 1 ? o.min.toFixed(o.min < 10 ? 1 : 0) + '′' : (o.min * 60).toFixed(0) + '″') : '') : null].filter(Boolean).join(' · ')
      : h.kind === 'star' ? t('Stern') : t('Koordinaten');
    U.tPos.textContent = 'J2000  ' + formatSexagesimal(h.ra / 15, true) + '   ' + formatSexagesimal(h.dec, false);
    const now = new Date(), aa = skyAltAz(h.ra, h.dec, s.lat, s.lon, now), tr = skyTransit(h.ra, h.dec, s.lat, s.lon, now, s.minAlt);
    const parts = [t('Jetzt {0}° hoch, Azimut {1}°', aa.alt.toFixed(0), aa.az.toFixed(0)), t('Kulmination {0} ({1}°)', skyFmtTime(tr.transit), tr.maxAlt.toFixed(0))];
    parts.push(tr.always ? t('immer über {0}°', s.minAlt) : tr.never ? t('nie über {0}°', s.minAlt) : t('über {0}°: {1}–{2}', s.minAlt, skyFmtTime(tr.rise), skyFmtTime(tr.set)));
    U.tAlt.textContent = parts.join(' · ');
    skyDrawAlt();
  }
  capRefreshState();
  skyDraw();
}
// Höhenverlauf von 12 Uhr bis 12 Uhr (Ortszeit des Rechners) mit Dämmerung/Nacht und Mindesthöhe
function skyDrawAlt() {
  const U = SKY.ui, h = SKY.tgt; if (!U || !h || U.card.hidden) return;
  const cv = U.altCv, dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round((cv.clientWidth || 300) * dpr), H = Math.round(W * 0.28);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d'), P = chartPal(), s = skyGet('site'), now = new Date();
  const t0 = new Date(now); t0.setHours(now.getHours() < 12 ? -12 : 12, 0, 0, 0); const t1 = new Date(t0.getTime() + 864e5);
  const cur = skyAltCurve(h.ra, h.dec, s.lat, s.lon, t0, t1, 145), pad = 4 * dpr, fs = Math.round(10 * dpr);
  const X = d => pad + (W - 2 * pad) * (d - t0) / (t1 - t0), Y = a => H - fs - 4 * dpr - (H - fs - 8 * dpr) * Math.max(0, Math.min(90, a)) / 90;
  g.clearRect(0, 0, W, H); g.fillStyle = P.bg; g.fillRect(0, 0, W, H);
  // Dämmerung (Sonne < −6°) und Nacht (< −18°)
  const lvl = sn => (sn < -18 ? 3 : sn < -12 ? 2 : sn < -6 ? 1 : 0);
  for (let i = 0; i < cur.length - 1;) { // gleiche Stufen zusammenfassen (keine Streifen an den Kanten)
    const k = lvl(cur[i].sun); let j = i + 1; while (j < cur.length - 1 && lvl(cur[j].sun) === k) j++;
    if (k) { const x0 = Math.round(X(cur[i].t)), x1 = Math.round(X(cur[j].t)); g.fillStyle = P.area([0, 0.05, 0.1, 0.16][k]); g.fillRect(x0, 0, x1 - x0, H - fs - 4 * dpr); }
    i = j;
  }
  g.strokeStyle = P.grid; g.lineWidth = dpr; g.setLineDash([3 * dpr, 3 * dpr]);
  g.beginPath(); g.moveTo(pad, Y(s.minAlt) + 0.5); g.lineTo(W - pad, Y(s.minAlt) + 0.5); g.stroke(); g.setLineDash([]);
  g.strokeStyle = P.accent; g.lineWidth = 1.6 * dpr; g.beginPath();
  cur.forEach((c, i) => { const x = X(c.t), y = Y(c.alt); if (i) g.lineTo(x, y); else g.moveTo(x, y); }); g.stroke();
  g.strokeStyle = P.sel; g.lineWidth = dpr; g.beginPath(); g.moveTo(X(now) + 0.5, 0); g.lineTo(X(now) + 0.5, H - fs - 4 * dpr); g.stroke();
  g.fillStyle = P.muted; g.font = fs + 'px "Sidera Sans", sans-serif'; g.textBaseline = 'bottom';
  for (let k = 0; k <= 24; k += 3) { const d = new Date(t0.getTime() + k * 36e5), x = X(d); g.textAlign = k === 0 ? 'left' : k === 24 ? 'right' : 'center'; g.fillText(String(d.getHours()).padStart(2, '0'), x, H); }
  g.textAlign = 'left'; g.textBaseline = 'top'; g.fillText('90°', pad, 2 * dpr);
}

// ---------- Karte ----------
function skyEnsureMap() {
  if (SKY.map) return SKY.map;
  const wrap = $('#canvasWrap'); if (!wrap) return null;
  const cv = el('canvas', { class: 'skymap-cv', 'aria-label': 'Himmelskarte' });
  const read = el('div', { class: 'skymap-read', 'data-noi18n': '' });
  const btn = (txt, title, f) => el('button', { class: 'btn sm skymap-btn', text: txt, title, onclick: f });
  const tools = el('div', { class: 'skymap-tools' },
    btn('+', 'Vergrößern', () => skyZoom(1 / 1.4)), btn('−', 'Verkleinern', () => skyZoom(1.4)),
    btn('Rahmen', 'Karte auf den Bildrahmen zentrieren', () => { const f = skyGet('frame'); skyCenterOn({ ra: f.ra, dec: f.dec }); }),
    btn('Teleskop', 'Karte auf die Position der Montierung zentrieren', () => { if (SKY.mount) skyCenterOn({ ra: SKY.mount[0], dec: SKY.mount[1] }); else toast(t('Keine Montierung verbunden'), 'err'); }));
  const box = el('div', { class: 'skymap', id: 'skymap' }, cv, tools, read);
  wrap.append(box);
  SKY.map = { box, cv, read, view: skyGet('view'), pr: null, ptrs: new Map(), drag: null };
  skyMapInput();
  new ResizeObserver(() => skyDraw()).observe(box);
  setInterval(() => { if (skyMapVisible()) skyDraw(); }, 60000); // Horizont wandert
  return SKY.map;
}
const skyMapVisible = () => !!(SKY.map && typeof App !== 'undefined' && App.mode === 'capture' && store.get('capTab', 'dev') === 'sky');
// vom Reiter-Wechsel und Moduswechsel aufgerufen
function skyOnTab() {
  const on = skyMapVisible(); $('#app').classList.toggle('sky-on', on);
  if (on) { skyRefresh(); if (!SKY.siteAsked && CAP.dev.telescope) skySiteFromMount(false); }
}
function skySaveView() { if (SKY.map) skySet('view', SKY.map.view); }
function skyZoom(f, X, Y) {
  const M = SKY.map; if (!M) return;
  const v = M.view, anchor = X != null && M.pr ? skyUnproj(M.pr, X, Y) : null;
  v.fov = Math.max(0.3, Math.min(180, v.fov * f));
  if (anchor) { // Punkt unter dem Zeiger festhalten
    for (let k = 0; k < 3; k++) { const pr = skyProjOf(M), [x, y] = skyProj(pr, anchor[0], anchor[1]); const c = skyUnproj(pr, pr.cx - (X - x), pr.cy - (Y - y)); v.ra = c[0]; v.dec = c[1]; }
  }
  skySaveView(); skyDraw();
}
function skyProjOf(M) {
  const W = M.cv.width, H = M.cv.height, v = M.view, s = (W / 2) / (2 * Math.tan(v.fov * SKY_R / 4));
  return { W, H, s, cx: W / 2, cy: H / 2, ra0: v.ra, dec0: v.dec, cv: skyVec(v.ra, v.dec), pxDeg: s * SKY_R, visR: 2 * Math.atan(Math.hypot(W, H) / 2 / s / 2) / SKY_R };
}
function skyProj(pr, ra, dec) { const [x, y, c] = skyToPlane(ra, dec, pr.ra0, pr.dec0, true); return [pr.cx - x * pr.s, pr.cy - y * pr.s, c]; }
function skyUnproj(pr, X, Y) { return skyFromPlane((pr.cx - X) / pr.s, (pr.cy - Y) / pr.s, pr.ra0, pr.dec0, true); }
// Linienzug aus [ra, dec]-Punkten; bricht hinter dem Betrachter und bei Sprüngen ab
function skyPath(g, pr, pts, closed) {
  let pen = false, lx = 0, ly = 0, first = null; const lim = Math.max(pr.W, pr.H) * 2;
  g.beginPath();
  for (const [ra, dec] of pts) {
    const [x, y, c] = skyProj(pr, ra, dec);
    if (c < -0.3 || Math.abs(x - pr.cx) > lim * 4 || Math.abs(y - pr.cy) > lim * 4) { pen = false; continue; }
    if (pen && Math.hypot(x - lx, y - ly) < lim) g.lineTo(x, y); else { g.moveTo(x, y); if (!first) first = [x, y]; }
    pen = true; lx = x; ly = y;
  }
  if (closed && first && pen) g.closePath();
}
function skyBvColor(bv) {
  const k = Math.max(-0.3, Math.min(1.8, bv)), f = (k + 0.3) / 2.1;
  const r = Math.round(170 + 85 * Math.min(1, f * 1.8)), gg = Math.round(195 + 55 * (1 - Math.abs(f - 0.45) * 1.6)), b = Math.round(255 - 140 * Math.max(0, f - 0.3) / 0.7);
  return `rgb(${r},${Math.max(150, Math.min(250, gg))},${Math.max(110, b)})`;
}
// Farben der Karte: Hintergrund immer dunkel wie Bildfenster; Rahmen = Signalton, Teleskop = Auswahlfarbe.
// Im Rotlicht färbt der CSS-Filter (html.rotlicht canvas) alles rot.
function skyPal() {
  const P = chartPal(), cs = getComputedStyle(document.documentElement);
  return { bg: (cs.getPropertyValue('--img-bg') || '').trim() || '#141413', accent: P.accent, sel: P.sel,
    grid: 'rgba(130,160,210,0.22)', line: 'rgba(130,165,225,0.42)', con: 'rgba(150,175,225,0.62)', lbl: 'rgba(225,225,215,0.85)', dim: 'rgba(225,225,215,0.55)',
    G: 'rgba(255,160,140,0.9)', neb: 'rgba(130,220,170,0.85)', cl: 'rgba(250,215,120,0.9)', ground: [52, 46, 30], hor: 'rgba(200,190,120,0.85)' };
}
function skyDraw() {
  const M = SKY.map; if (!M || !skyMapVisible()) return;
  const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.max(50, Math.round(M.box.clientWidth * dpr)), H = Math.max(50, Math.round(M.box.clientHeight * dpr));
  if (M.cv.width !== W || M.cv.height !== H) { M.cv.width = W; M.cv.height = H; }
  const g = M.cv.getContext('2d'), pr = skyProjOf(M), C = skyPal(), cat = skyCatalog(), L = skyGet('layers'), site = skyGet('site'), lang = skyLang(), now = new Date();
  M.pr = pr;
  const cosVis = Math.cos(Math.min(179, pr.visR + 2) * SKY_R), vc = pr.cv, vis = v => v[0] * vc[0] + v[1] * vc[1] + v[2] * vc[2] > cosVis;
  const font = (px, w = 400) => w + ' ' + Math.round(px * dpr) + 'px "Sidera Sans", sans-serif';
  g.fillStyle = C.bg; g.fillRect(0, 0, W, H);
  g.lineJoin = 'round'; g.lineCap = 'round';
  // Koordinatennetz
  if (L.grid) {
    const fv = M.view.fov, step = fv > 120 ? 30 : fv > 50 ? 15 : fv > 20 ? 10 : fv > 8 ? 5 : fv > 3 ? 2 : fv > 1.2 ? 1 : 0.5;
    const raStep = [30, 15, 7.5, 5, 2.5, 1.25, 0.5, 0.25].find((s, i, a) => s <= step * 1.5 || i === a.length - 1);
    const smp = Math.max(0.02, pr.visR / 60);
    g.strokeStyle = C.grid; g.lineWidth = dpr;
    for (let d = -90 + step; d < 90 - 1e-9; d += step) {
      if (Math.abs(d - M.view.dec) > pr.visR + step) continue;
      const pts = [], st = smp / Math.max(0.03, Math.cos(d * SKY_R)); for (let ra = 0; ra <= 360 + 1e-9; ra += Math.min(st, 2)) pts.push([ra, d]);
      skyPath(g, pr, pts); g.stroke();
    }
    for (let ra = 0; ra < 360 - 1e-9; ra += raStep) {
      const pts = [], d0 = Math.max(-90, M.view.dec - pr.visR - step), d1 = Math.min(90, M.view.dec + pr.visR + step);
      for (let d = d0; d <= d1 + 1e-9; d += Math.min(smp, 2)) pts.push([ra, Math.min(90, d)]);
      skyPath(g, pr, pts); g.stroke();
    }
  }
  // Sternbildlinien und -namen
  if (L.lines) {
    g.strokeStyle = C.line; g.lineWidth = dpr;
    for (const ln of cat.lines) for (const s of ln.segs) {
      const pts = []; for (let i = 0; i < s.length; i += 2) pts.push([s[i], s[i + 1]]);
      if (!pts.some(p => vis(skyVec(p[0], p[1])))) continue;
      skyPath(g, pr, pts); g.stroke();
    }
  }
  // Sterne (Grenzgröße mit dem Zoom)
  const S = cat.stars, magLim = Math.max(3.2, Math.min(7, 3.6 + 2.4 * Math.log10(180 / M.view.fov)));
  for (let i = 0; i < S.n; i++) {
    const m = S.mag[i]; if (m > magLim) continue;
    if (S.x[i] * vc[0] + S.y[i] * vc[1] + S.z[i] * vc[2] <= cosVis) continue;
    const [x, y] = skyProj(pr, S.ra[i], S.dec[i]); if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
    const r = Math.max(0.55, 0.45 + 0.62 * (magLim - m)) * dpr;
    g.fillStyle = skyBvColor(S.bv[i]); g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.fill();
  }
  // Deep-Sky-Objekte
  const labels = [];
  if (L.dso) {
    const fv = M.view.fov, dLim = fv > 90 ? -99 : fv > 40 ? 8 : fv > 15 ? 10 : 99;
    for (const o of cat.dso) {
      const mess = /^M\d/.test(o.id), big = o.maj && o.maj / 60 * pr.pxDeg > 6 * dpr;
      if (!mess && !big && !(o.mag != null && o.mag <= dLim) && !(dLim === 99)) continue;
      if (!vis(o.v)) continue;
      const [x, y] = skyProj(pr, o.ra, o.dec); if (x < -200 || y < -200 || x > W + 200 || y > H + 200) continue;
      skyDrawDso(g, pr, o, x, y, dpr, C);
      if (L.names && (mess || fv < 25)) labels.push({ x, y, text: o.id + (fv < 12 && skyDsoName(o, lang) ? ' ' + skyDsoName(o, lang) : ''), r: Math.max(5 * dpr, (o.maj || 0) / 120 * pr.pxDeg), col: C.dim });
    }
  }
  // Namen heller Sterne
  if (L.names) {
    for (const [i, nm] of S.names) {
      if (S.mag[i] > Math.min(magLim - 1.5, M.view.fov > 60 ? 1.6 : M.view.fov > 25 ? 2.6 : 4)) continue;
      if (S.x[i] * vc[0] + S.y[i] * vc[1] + S.z[i] * vc[2] <= cosVis) continue;
      const [x, y] = skyProj(pr, S.ra[i], S.dec[i]); labels.push({ x, y, text: nm[lang] || nm.en || nm.bayer, r: 4 * dpr, col: C.dim });
    }
  }
  if (L.lines && L.names) {
    g.font = font(11, 500); g.fillStyle = C.con; g.textAlign = 'center'; g.textBaseline = 'middle';
    const maxRank = M.view.fov > 100 ? 1 : M.view.fov > 50 ? 2 : 3;
    for (const c of cat.cons) {
      if (c.rank > maxRank || !vis(skyVec(c.ra, c.dec))) continue;
      const [x, y, cc] = skyProj(pr, c.ra, c.dec); if (cc < 0) continue;
      g.fillText((c.name[lang] || c.name.la).toUpperCase(), x, y);
    }
  }
  g.font = font(11); g.textAlign = 'left'; g.textBaseline = 'middle';
  for (const l of labels) { if (l.x < -50 || l.x > W + 50 || l.y < -20 || l.y > H + 20) continue; g.fillStyle = l.col; g.fillText(l.text, l.x + l.r + 3 * dpr, l.y); }
  // Horizont (Gelände unter 0° abgedunkelt)
  if (L.horizon && Number.isFinite(site.lat) && Number.isFinite(site.lon)) skyDrawHorizon(g, pr, site, now, C, dpr, font);
  // Bildrahmen / Mosaik
  const f = skyGet('frame'), fov = skyFovNow();
  if (fov) {
    const panels = skyMosaic(f.ra, f.dec, fov, f.rot, f.cols, f.rows, f.overlap / 100);
    g.lineWidth = 1.5 * dpr; g.strokeStyle = C.accent; g.fillStyle = C.accent;
    for (const pn of panels) {
      skyPath(g, pr, skyRectOutline(f.ra, f.dec, f.rot, pn.u, pn.v, fov.tw, fov.th, 8), true);
      g.globalAlpha = 0.1; g.fill(); g.globalAlpha = 1; g.stroke();
      if (panels.length > 1) { const [x, y] = skyProj(pr, pn.ra, pn.dec); g.font = font(12, 600); g.textAlign = 'center'; g.fillText(String(pn.n), x, y); }
    }
    // Pfeil an der Oberkante (zeigt die Bildoberseite)
    const tot = skyMosaicTotal(fov, f), top = skyPlanePoint(f.ra, f.dec, f.rot, 0, tot.th / 2), tip = skyPlanePoint(f.ra, f.dec, f.rot, 0, tot.th / 2 * 1.12);
    const [ax, ay] = skyProj(pr, top[0], top[1]), [bx, by] = skyProj(pr, tip[0], tip[1]);
    if (Math.hypot(bx - ax, by - ay) > 3 * dpr) { g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); }
    M.frameHit = skyRectOutline(f.ra, f.dec, f.rot, 0, 0, tot.tw, tot.th, 6).map(p => skyProj(pr, p[0], p[1]));
  } else M.frameHit = null;
  // Ziel
  if (SKY.tgt) {
    const [x, y, c] = skyProj(pr, SKY.tgt.ra, SKY.tgt.dec);
    if (c > 0) { g.strokeStyle = C.lbl; g.lineWidth = dpr; const r = 9 * dpr; g.beginPath(); for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { g.moveTo(x + a * r, y + b * r); g.lineTo(x + a * r * 1.8, y + b * r * 1.8); } g.stroke(); }
  }
  // Teleskop
  if (SKY.mount) {
    const [x, y, c] = skyProj(pr, SKY.mount[0], SKY.mount[1]);
    if (c > 0) {
      g.strokeStyle = C.sel; g.lineWidth = 2 * dpr; const r = 11 * dpr;
      g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI); g.stroke();
      g.beginPath(); g.moveTo(x - r * 1.7, y); g.lineTo(x - r * 0.5, y); g.moveTo(x + r * 0.5, y); g.lineTo(x + r * 1.7, y); g.moveTo(x, y - r * 1.7); g.lineTo(x, y - r * 0.5); g.moveTo(x, y + r * 0.5); g.lineTo(x, y + r * 1.7); g.stroke();
      g.fillStyle = C.sel; g.font = font(11, 600); g.textAlign = 'left'; g.fillText(t('Teleskop'), x + r * 1.9, y - r);
    }
  }
  // Maßstab unten rechts
  g.fillStyle = C.dim; g.font = font(11); g.textAlign = 'right'; g.textBaseline = 'bottom';
  g.fillText(t('Karte {0}° breit', M.view.fov >= 10 ? M.view.fov.toFixed(0) : M.view.fov.toFixed(1)) + ' · ' + skyFmtTime(now), W - 8 * dpr, H - 6 * dpr);
}
function skyMosaicTotal(fov, f) { const o = f.overlap / 100; return { tw: fov.tw * (1 + (f.cols - 1) * (1 - o)), th: fov.th * (1 + (f.rows - 1) * (1 - o)) }; }
function skyDrawDso(g, pr, o, x, y, dpr, C) {
  const rMaj = Math.max(4 * dpr, (o.maj || 0) / 120 * pr.pxDeg), rMin = Math.max(2.5 * dpr, (o.min || o.maj || 0) / 120 * pr.pxDeg);
  g.lineWidth = 1.2 * dpr; g.setLineDash([]);
  if (o.type === 'G') {
    // Lage der Ellipse: Positionswinkel von Nord über Ost, Richtungen an dieser Stelle der Karte bestimmen
    let ang = -Math.PI / 2;
    if (o.pa != null && rMaj > 6 * dpr) {
      const [nx, ny] = skyProj(pr, o.ra, Math.min(89.99, o.dec + 0.05)), [ex, ey] = skyProj(pr, o.ra + 0.05 / Math.max(0.05, Math.cos(o.dec * SKY_R)), o.dec);
      const n = [nx - x, ny - y], e = [ex - x, ey - y], ln = Math.hypot(...n) || 1, le = Math.hypot(...e) || 1, p = o.pa * SKY_R;
      ang = Math.atan2(Math.cos(p) * n[1] / ln + Math.sin(p) * e[1] / le, Math.cos(p) * n[0] / ln + Math.sin(p) * e[0] / le);
    }
    g.strokeStyle = C.G; g.beginPath(); g.ellipse(x, y, rMaj, Math.min(rMaj, rMin), ang, 0, 2 * Math.PI); g.stroke();
  } else if (o.type === 'OC' || o.type === 'DS') {
    g.strokeStyle = C.cl; g.setLineDash([2.5 * dpr, 2.5 * dpr]); g.beginPath(); g.arc(x, y, rMaj, 0, 2 * Math.PI); g.stroke(); g.setLineDash([]);
  } else if (o.type === 'GC') {
    g.strokeStyle = C.cl; g.beginPath(); g.arc(x, y, rMaj, 0, 2 * Math.PI); g.moveTo(x - rMaj, y); g.lineTo(x + rMaj, y); g.moveTo(x, y - rMaj); g.lineTo(x, y + rMaj); g.stroke();
  } else if (o.type === 'PN') {
    const r = Math.max(3 * dpr, rMaj * 0.7); g.strokeStyle = C.neb; g.beginPath(); g.arc(x, y, r, 0, 2 * Math.PI);
    for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { g.moveTo(x + a * r, y + b * r); g.lineTo(x + a * r * 1.6, y + b * r * 1.6); } g.stroke();
  } else {
    g.strokeStyle = C.neb; if (o.type === 'DN') g.setLineDash([2 * dpr, 3 * dpr]);
    const r = rMaj * 0.9; g.beginPath(); g.roundRect ? g.roundRect(x - r, y - r, 2 * r, 2 * r, 2 * dpr) : g.rect(x - r, y - r, 2 * r, 2 * r); g.stroke(); g.setLineDash([]);
  }
}
// Horizont: Fläche unter 0° in grober Auflösung (je Rasterpunkt Höhe über das Zenit-Skalarprodukt), dann Linie und Himmelsrichtungen
function skyDrawHorizon(g, pr, site, now, C, dpr, font) {
  const zen = skyVec(...skyFromAltAz(90, 0, site.lat, site.lon, now)), step = 6, w = Math.ceil(pr.W / step), h = Math.ceil(pr.H / step);
  const M = SKY.map; if (!M.hcv) M.hcv = document.createElement('canvas');
  const hc = M.hcv; if (hc.width !== w || hc.height !== h) { hc.width = w; hc.height = h; }
  const hg = hc.getContext('2d'), id = hg.createImageData(w, h), d = id.data, [r, gg, b] = C.ground;
  let any = false;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [ra, dec] = skyUnproj(pr, (i + 0.5) * step, (j + 0.5) * step), v = skyVec(ra, dec), s = v[0] * zen[0] + v[1] * zen[1] + v[2] * zen[2];
    const a = Math.max(0, Math.min(1, (-s * 57.3 + 0.5) / 1.5)); // weicher Rand über ~1,5°
    if (a > 0) { any = true; const k = 4 * (j * w + i); d[k] = r; d[k + 1] = gg; d[k + 2] = b; d[k + 3] = Math.round(a * 150); }
  }
  if (any) { hg.putImageData(id, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(hc, 0, 0, w * step, h * step); }
  const pts = []; for (let az = 0; az <= 360; az += 1) pts.push(skyFromAltAz(0, az, site.lat, site.lon, now));
  g.strokeStyle = C.hor; g.lineWidth = 1.5 * dpr; skyPath(g, pr, pts); g.stroke();
  g.fillStyle = C.hor; g.font = font(12, 600); g.textAlign = 'center'; g.textBaseline = 'top';
  for (const [az, n] of [[0, 'Nord'], [90, 'Ost'], [180, 'Süd'], [270, 'West']]) {
    const [ra, dec] = skyFromAltAz(0, az, site.lat, site.lon, now), [x, y, c] = skyProj(pr, ra, dec);
    if (c > -0.2 && x > 0 && y > 0 && x < pr.W && y < pr.H) g.fillText(t(n), x, y + 3 * dpr);
  }
}
function skyInPoly(poly, x, y) {
  if (!poly) return false; let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside; }
  return inside;
}
function skyMapInput() {
  const M = SKY.map, cv = M.cv, dpr = () => Math.min(2, window.devicePixelRatio || 1);
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * dpr(), (e.clientY - r.top) * dpr()]; };
  cv.addEventListener('pointerdown', e => {
    cv.setPointerCapture(e.pointerId); const p = at(e); M.ptrs.set(e.pointerId, p);
    if (M.ptrs.size === 2) { const [a, b] = [...M.ptrs.values()]; M.drag = { kind: 'pinch', d: Math.hypot(a[0] - b[0], a[1] - b[1]), fov: M.view.fov }; return; }
    const f = skyGet('frame'), inFrame = skyInPoly(M.frameHit, p[0], p[1]);
    if (inFrame && M.pr) { const [fx, fy] = skyProj(M.pr, f.ra, f.dec); M.drag = { kind: 'frame', ox: fx - p[0], oy: fy - p[1], x0: p[0], y0: p[1], last: p, moved: false }; }
    else M.drag = { kind: 'pan', x0: p[0], y0: p[1], last: p, moved: false };
  });
  cv.addEventListener('pointermove', e => {
    const p = at(e);
    if (M.pr && !M.drag) { const [ra, dec] = skyUnproj(M.pr, p[0], p[1]), s = skyGet('site'), aa = skyAltAz(ra, dec, s.lat, s.lon, new Date()); M.read.textContent = formatSexagesimal(ra / 15, true) + '   ' + formatSexagesimal(dec, false) + '   ' + t('Höhe {0}°', aa.alt.toFixed(1)); }
    if (!M.ptrs.has(e.pointerId) || !M.drag || !M.pr) return;
    M.ptrs.set(e.pointerId, p);
    const D = M.drag;
    if (D.kind === 'pinch') { if (M.ptrs.size < 2) return; const [a, b] = [...M.ptrs.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d > 10) { M.view.fov = Math.max(0.3, Math.min(180, D.fov * D.d / d)); skyDraw(); } return; }
    if (Math.hypot(p[0] - D.x0, p[1] - D.y0) > 4 * dpr()) D.moved = true;
    if (!D.moved) return;
    if (D.kind === 'pan') { const c = skyUnproj(M.pr, M.pr.cx - (p[0] - D.last[0]), M.pr.cy - (p[1] - D.last[1])); M.view.ra = c[0]; M.view.dec = c[1]; D.last = p; skyDraw(); }
    else { const c = skyUnproj(M.pr, p[0] + D.ox, p[1] + D.oy); skySetFrame({ ra: c[0], dec: c[1] }, true); skyDraw(); }
  });
  const end = e => {
    const D = M.drag; M.ptrs.delete(e.pointerId);
    if (!D) return;
    if (D.kind === 'pinch') { if (!M.ptrs.size) { M.drag = null; skySaveView(); } return; }
    M.drag = null;
    if (e.type === 'pointercancel') return;
    if (D.moved) { if (D.kind === 'frame') skyRefresh(); else skySaveView(); return; }
    // Klick: nächstes Objekt in 14 Pixeln wählen
    const p = at(e), [ra, dec] = skyUnproj(M.pr, p[0], p[1]);
    const hit = skyNearest(ra, dec, 14 * dpr() / M.pr.pxDeg, Math.max(3.2, Math.min(7, 3.6 + 2.4 * Math.log10(180 / M.view.fov))));
    if (hit) skySetTarget(hit.kind === 'dso' ? skyDsoHit(hit.obj, skyLang()) : skyStarHit(hit.star, skyLang()), false, true);
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointerleave', () => { M.read.textContent = ''; });
  cv.addEventListener('dblclick', e => {
    const p = at(e); if (!M.pr) return; const [ra, dec] = skyUnproj(M.pr, p[0], p[1]);
    skySetFrame({ ra, dec });
  });
  cv.addEventListener('wheel', e => { e.preventDefault(); const p = at(e); skyZoom(Math.pow(1.0015, e.deltaY * (e.deltaMode === 1 ? 30 : 1)), p[0], p[1]); }, { passive: false });
}

// ---------- GoTo, Mosaik ----------
function skyGotoFrame() {
  const f = skyGet('frame'), name = skyTargetName(SKY.tgt);
  if (name && SKY.tgt && skySep(SKY.tgt.ra, SKY.tgt.dec, f.ra, f.dec) < 1 && CAP.seqUi && CAP.seqUi.setObject) CAP.seqUi.setObject(name);
  capRun(() => capGoto(f.ra / 15, f.dec));
}
function skyRunMosaic() {
  const f = skyGet('frame'), fov = skyFovNow();
  if (!fov) { toast(t('Brennweite, Pixel- und Sensorgröße angeben'), 'err'); return; }
  if (!CAP.dev.telescope) { toast(t('Keine Montierung verbunden'), 'err'); return; }
  if (!CAP.seqUi) return;
  const panels = skyMosaic(f.ra, f.dec, fov, f.rot, f.cols, f.rows, f.overlap / 100), base = CAP.seqUi.opts().object || skyTargetName(SKY.tgt) || 'Mosaik';
  capRun(async () => {
    capLog(t('Mosaik: {0} Felder', panels.length));
    for (const pn of panels) {
      if (CAP.stop) throw new Error(t('Abgebrochen'));
      capLog(t('Mosaik: Feld {0} von {1}', pn.n, panels.length));
      await capGoto(pn.ra / 15, pn.dec);
      await capSleep(Math.max(0, CAP.seqUi.opts().settle || 0) * 1000);
      await capRunSequence(CAP.seqUi.rows, { ...CAP.seqUi.opts(), object: base + ' P' + pn.n });
    }
    capLog(t('Mosaik fertig'), 'ok');
  });
}
// Standort aus der Montierung (Alpaca/ASCOM/INDI: sitelatitude/sitelongitude)
async function skySiteFromMount(loud) {
  SKY.siteAsked = true;
  const m = CAP.dev.telescope; if (!m) { if (loud) toast(t('Keine Montierung verbunden'), 'err'); return; }
  try {
    const [la, lo] = await Promise.all([m.get('sitelatitude'), m.get('sitelongitude')]);
    if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 360 || (la === 0 && lo === 0)) throw new Error(t('Die Montierung kennt ihren Standort nicht'));
    const s = skyGet('site'); s.lat = +la.toFixed(4); s.lon = +(lo > 180 ? lo - 360 : lo).toFixed(4); skySet('site', s);
    if (SKY.ui) { SKY.ui.lat.value = String(s.lat); SKY.ui.lon.value = String(s.lon); }
    capLog(t('Standort von der Montierung: {0}° {1}°', s.lat, s.lon)); skyRefresh();
  } catch (e) { if (loud) capErr(e); }
}
// Position der Montierung (vom Abfragetakt der Aufnahme, J2000 in Stunden/Grad)
function skyOnMount(raH, dec) {
  SKY.mount = Number.isFinite(raH) && Number.isFinite(dec) ? [raH * 15, dec] : null;
  const D = window.SideraDesktop;
  if (SKY.mount && SKY.stel.on && D && D.stelPos) D.stelPos(SKY.mount[0], SKY.mount[1]).catch(() => {});
  if (skyMapVisible()) skyDraw();
}

// ---------- Stellarium ----------
async function skyFromStellarium() {
  try {
    const s = await skyStelSelected(skyTransport(), store.get('skyStelAddr', '127.0.0.1:8090'));
    const near = skyNearest(s.ra, s.dec, 0.05);
    const h = near && near.kind === 'dso' ? skyDsoHit(near.obj, skyLang()) : { kind: 'coord', ra: s.ra, dec: s.dec, label: s.name || formatSexagesimal(s.ra / 15, true) + ' ' + formatSexagesimal(s.dec, false) };
    skySetTarget(h, true); capLog(t('Ziel aus Stellarium: {0}', s.name || h.label));
  } catch (e) { capErr(e); }
}
async function skyToStellarium() {
  const f = skyGet('frame'), name = skyTargetName(SKY.tgt), onTgt = SKY.tgt && skySep(SKY.tgt.ra, SKY.tgt.dec, f.ra, f.dec) < 0.01;
  try { await skyStelShow(skyTransport(), store.get('skyStelAddr', '127.0.0.1:8090'), onTgt && name ? { name } : { ra: f.ra, dec: f.dec }); capLog(t('Stellarium ausgerichtet')); }
  catch (e) { capErr(e); }
}
async function skyStelServer(on, port) {
  const D = window.SideraDesktop, U = SKY.stel.ui; if (!D || !D.stelServer) return;
  store.set('skyStelPort', port);
  try {
    const r = await D.stelServer(on, port);
    SKY.stel.on = !!r.on; SKY.stel.clients = r.clients || 0;
    if (on) capLog(t('Teleskop-Server für Stellarium läuft (Port {0})', r.port), 'ok'); else capLog(t('Teleskop-Server für Stellarium beendet'));
  } catch (e) { SKY.stel.on = false; capErr(e); }
  if (U) { U.on.checked = SKY.stel.on; skyStelStatus(); }
}
function skyStelStatus() { const U = SKY.stel.ui; if (U) U.st.textContent = !SKY.stel.on ? t('aus') : SKY.stel.clients ? t('Stellarium verbunden') : t('wartet auf Stellarium'); }
function skyOnStelEvent(m) {
  if (m.kind === 'clients') { SKY.stel.clients = m.n | 0; skyStelStatus(); return; }
  if (m.kind !== 'goto' || !Number.isFinite(m.ra) || !Number.isFinite(m.dec)) return;
  // Ziel übernehmen (bekanntes Objekt in 3′ bevorzugt), dann – falls erlaubt – schwenken
  const near = skyNearest(m.ra, m.dec, 0.05);
  const h = near && near.kind === 'dso' ? skyDsoHit(near.obj, skyLang()) : { kind: 'coord', ra: m.ra, dec: m.dec, label: formatSexagesimal(m.ra / 15, true) + ' ' + formatSexagesimal(m.dec, false) };
  if (h.kind === 'dso') { h.ra = m.ra; h.dec = m.dec; }
  skySetTarget(h, true, !skyMapVisible());
  capLog(t('GoTo aus Stellarium: {0}', h.label));
  const U = SKY.stel.ui;
  if (U && U.doGoto.checked) {
    if (!CAP.dev.telescope) capLog(t('Keine Montierung verbunden'), 'err');
    else if (CAP.busy) capLog(t('Aufnahme läuft bereits'), 'err');
    else capRun(() => capGoto(m.ra / 15, m.dec));
  }
}
// Sprache/Thema gewechselt
function skyOnLanguage() { if (!SKY.ui) return; if (SKY.tgt) SKY.tgt = skyRehydrate(store.get('sky_target', SKY.tgt)); skyRefresh(); skyStelStatus(); }
