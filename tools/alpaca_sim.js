#!/usr/bin/env node
// ASCOM-Alpaca-Simulator für Sidera: Kamera (Sternfeld, Fokus abhängig vom Fokussierer), Fokussierer, Filterrad,
// Montierung (GoTo, Nachführung, Parken) und Netzwerksuche (UDP 32227). Ohne Abhängigkeiten.
//   node tools/alpaca_sim.js [--port 11111] [--speed 1] [--width 800] [--height 600] [--color] [--discovery-port 32227|0] [--seed 1]
// Gibt beim Start „Alpaca-Simulator auf Port N“ aus. --speed 10 lässt Belichtungen und Bewegungen zehnmal schneller ablaufen.
'use strict';
const http = require('http'), dgram = require('dgram');
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : true); };
const PORT = +arg('port', 11111), SPEED = Math.max(0.01, +arg('speed', 1)), W = +arg('width', 800), H = +arg('height', 600), COLOR = !!arg('color', false);
const DISC = +arg('discovery-port', 32227), SEED = +arg('seed', 1);
const now = () => Date.now() * SPEED; // simulierte Zeit in ms

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const gauss = r => () => { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };

// ---------- Gerätezustand ----------
const FILTERS = ['L', 'R', 'G', 'B', 'Ha', 'OIII', 'SII'], FTRANS = [1, 0.38, 0.42, 0.36, 0.09, 0.07, 0.05], FOFFS = [0, 30, 0, -40, 80, 60, 90];
const cam = { connected: false, binx: 1, biny: 1, gain: 100, offset: 10, cooler: false, temp: 15, setpoint: -10, state: 0, start: 0, duration: 0, light: true,
  ready: false, image: null, lastDur: 0, lastStart: '', exposures: 0 };
const foc = { connected: false, pos: 22000, from: 22000, target: 22000, t0: 0, best: 25000, max: 50000 };
const fw = { connected: false, pos: 0, moveUntil: 0 };
const tel = { connected: false, ra: 5.5, dec: -5.4, tracking: false, slewing: false, from: null, to: null, t0: 0, dur: 0, parked: false, tra: 5.5, tdec: -5.4,
  lat: 50.1, lon: 8.7, guideUntil: 0, drift: [0, 0], offX: 0, offY: 0 };
const GUIDE_RATE = 0.5 * 15.041 / 3600, FOCAL = 0.4; // Führgeschwindigkeit [Grad/s], Brennweite [m]

function focuserPos() { const t = (now() - foc.t0) / 1000, d = foc.target - foc.from, v = 4000; if (Math.abs(d) <= v * t) return foc.target; return Math.round(foc.from + Math.sign(d) * v * t); }
function filterPos() { return now() < fw.moveUntil ? -1 : fw.pos; }
function telState() {
  if (tel.slewing) { const f = Math.min(1, (now() - tel.t0) / tel.dur); tel.ra = tel.from[0] + (tel.to[0] - tel.from[0]) * f; tel.dec = tel.from[1] + (tel.to[1] - tel.from[1]) * f; if (f >= 1) tel.slewing = false; }
  return tel;
}
function lst() { const d = Date.now() / 86400000 + 2440587.5 - 2451545.0; return (((18.697374558 + 24.06570982441908 * d + tel.lon / 15) % 24) + 24) % 24; }
function altAz() {
  const ha = (lst() - tel.ra) * 15 * Math.PI / 180, dec = tel.dec * Math.PI / 180, lat = tel.lat * Math.PI / 180;
  const alt = Math.asin(Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha) * Math.cos(dec), Math.cos(lat) * Math.sin(dec) - Math.sin(lat) * Math.cos(dec) * Math.cos(ha));
  return [alt * 180 / Math.PI, ((az * 180 / Math.PI) + 360) % 360];
}

// ---------- Bild erzeugen: Sternfeld des aktuellen Himmelsausschnitts, Schärfe nach Fokussiererposition ----------
function renderFrame(dur, light) {
  const bx = cam.binx, w = Math.floor(W / bx), h = Math.floor(H / bx), n = w * h;
  const r = rng(SEED * 7919 + Math.round(tel.ra * 60) * 131 + Math.round(tel.dec * 60) * 17), nz = gauss(rng(SEED + cam.exposures * 31 + 7));
  const fp = filterPos() < 0 ? 0 : fw.pos, trans = FTRANS[fp], g = Math.pow(10, cam.gain / 200);
  const defocus = Math.abs(focuserPos() - (foc.best + FOFFS[fp]));
  const fwhm = (2.2 + defocus / 450) / bx, sig = fwhm / 2.3548;
  // Nachführfehler: ohne Nachführung wandern die Sterne, mit Nachführung leichte Drift zwischen den Aufnahmen
  const jit = rng(cam.exposures * 977 + 3); const dx = ((tel.tracking ? (jit() - 0.5) * 6 : 15 * dur) + tel.offX) / bx, dy = ((tel.tracking ? (jit() - 0.5) * 6 : 0) + tel.offY) / bx;
  const sky = light ? 0.02 * dur * g * trans + 0.002 : 0.0, pix = new Float32Array(n * (COLOR ? 1 : 1));
  for (let i = 0; i < n; i++) pix[i] = sky;
  if (light) {
    const N = 220;
    for (let k = 0; k < N; k++) {
      const x0 = r() * W / bx + dx, y0 = r() * H / bx + dy, mag = Math.pow(r(), 3), amp = (0.02 + 3 * mag) * dur * g * trans / (sig * sig * 2 * Math.PI) * 2;
      const R = Math.ceil(4 * sig + 2);
      for (let y = Math.max(0, Math.floor(y0 - R)); y <= Math.min(h - 1, Math.ceil(y0 + R)); y++) for (let x = Math.max(0, Math.floor(x0 - R)); x <= Math.min(w - 1, Math.ceil(x0 + R)); x++) {
        const d2 = (x - x0) ** 2 + (y - y0) ** 2; pix[y * w + x] += amp * Math.exp(-d2 / (2 * sig * sig));
      }
    }
  }
  const out = new Uint16Array(n), adu = 65535, off = cam.offset * 20;
  for (let i = 0; i < n; i++) { const s = pix[i], noise = Math.sqrt(Math.max(0, s) * 0.0004 + 0.00002); out[i] = Math.max(0, Math.min(adu, Math.round(off + (s + noise * nz()) * adu * 0.25))); }
  return { w, h, data: out };
}
function imageBytes(img, tx) {
  const { w, h, data } = img, buf = Buffer.alloc(44 + 2 * w * h);
  [1, 0, tx, tx, 44, 2, 8, 2, w, h, 0].forEach((v, k) => buf.writeInt32LE(v, 4 * k));
  for (let x = 0; x < w; x++) for (let y = 0; y < h; y++) buf.writeUInt16LE(data[y * w + x], 44 + 2 * (x * h + y));
  return buf;
}
function imageJSON(img) { const { w, h, data } = img, a = new Array(w); for (let x = 0; x < w; x++) { const col = new Array(h); for (let y = 0; y < h; y++) col[y] = data[y * w + x]; a[x] = col; } return a; }
function camState() {
  if (cam.state === 2 && now() - cam.start >= cam.duration * 1000) { cam.image = renderFrame(cam.duration, cam.light); cam.exposures++; cam.ready = true; cam.state = 0; cam.lastDur = cam.duration; }
  if (cam.cooler) cam.temp += (cam.setpoint - cam.temp) * 0.2; else cam.temp += (15 - cam.temp) * 0.2;
  return cam;
}

// ---------- HTTP ----------
let serverTx = 0;
const ERR = { notConnected: [0x407, 'Nicht verbunden'], invalid: [0x401, 'Ungültiger Wert'], invalidOp: [0x40B, 'Ungültige Operation'], notImpl: [0x400, 'Nicht implementiert'] };
class AErr extends Error { constructor(e) { super(e[1]); this.num = e[0]; } }
const need = d => { if (!d.connected) throw new AErr(ERR.notConnected); };
const num = (p, k, lo, hi) => { const v = Number(p[k.toLowerCase()]); if (!Number.isFinite(v) || v < lo || v > hi) throw new AErr(ERR.invalid); return v; };
const bool = (p, k) => { const v = String(p[k.toLowerCase()] || '').toLowerCase(); if (v !== 'true' && v !== 'false') throw new AErr(ERR.invalid); return v === 'true'; };

const COMMON = d => ({ get: { connected: () => d.connected, name: () => d.name, description: () => d.name + ' (Sidera-Simulator)', driverinfo: () => 'Sidera Alpaca-Simulator', driverversion: () => '1.0', interfaceversion: () => 3, supportedactions: () => [] },
  put: { connected: p => { d.connected = bool(p, 'Connected'); } } });
const DEV = {
  camera: Object.assign(cam, { name: COLOR ? 'Sim-Farbkamera' : 'Sim-Kamera' }),
  focuser: Object.assign(foc, { name: 'Sim-Fokussierer' }),
  filterwheel: Object.assign(fw, { name: 'Sim-Filterrad' }),
  telescope: Object.assign(tel, { name: 'Sim-Montierung' })
};
const API = {
  camera: { get: { cameraxsize: () => W, cameraysize: () => H, maxbinx: () => 4, maxbiny: () => 4, binx: () => cam.binx, biny: () => cam.biny, startx: () => 0, starty: () => 0,
      numx: () => Math.floor(W / cam.binx), numy: () => Math.floor(H / cam.biny), gain: () => cam.gain, gainmin: () => 0, gainmax: () => 600, offset: () => cam.offset, offsetmin: () => 0, offsetmax: () => 100,
      ccdtemperature: () => +camState().temp.toFixed(1), cooleron: () => cam.cooler, coolerpower: () => (cam.cooler ? 45 : 0), setccdtemperature: () => cam.setpoint, cansetccdtemperature: () => true, cangetcoolerpower: () => true,
      sensortype: () => (COLOR ? 2 : 0), bayeroffsetx: () => 0, bayeroffsety: () => 0, maxadu: () => 65535, exposuremin: () => 0.001, exposuremax: () => 3600, exposureresolution: () => 0.001,
      pixelsizex: () => 3.76, pixelsizey: () => 3.76, sensorname: () => 'SIM-2600', electronsperadu: () => 0.8, fullwellcapacity: () => 50000, hasshutter: () => false, canabortexposure: () => true, canstopexposure: () => true,
      canasymmetricbin: () => false, canfastreadout: () => false, canpulseguide: () => false, readoutmode: () => 0, readoutmodes: () => ['Normal'],
      camerastate: () => camState().state, imageready: () => camState().ready, percentcompleted: () => { camState(); return cam.state === 2 ? Math.min(100, Math.round((now() - cam.start) / (cam.duration * 10))) : 100; },
      lastexposureduration: () => cam.lastDur, lastexposurestarttime: () => cam.lastStart },
    put: { binx: p => { cam.binx = cam.biny = num(p, 'BinX', 1, 4) | 0; }, biny: p => { cam.biny = cam.binx = num(p, 'BinY', 1, 4) | 0; }, gain: p => { cam.gain = num(p, 'Gain', 0, 600) | 0; },
      offset: p => { cam.offset = num(p, 'Offset', 0, 100) | 0; }, cooleron: p => { cam.cooler = bool(p, 'CoolerOn'); }, setccdtemperature: p => { cam.setpoint = num(p, 'SetCCDTemperature', -50, 30); },
      numx: () => {}, numy: () => {}, startx: () => {}, starty: () => {},
      startexposure: p => { camState(); if (cam.state === 2) throw new AErr(ERR.invalidOp); cam.duration = num(p, 'Duration', 0, 3600); cam.light = bool(p, 'Light'); cam.ready = false; cam.state = 2; cam.start = now(); cam.lastStart = new Date().toISOString().slice(0, 19); },
      abortexposure: () => { cam.state = 0; cam.ready = false; }, stopexposure: () => { if (cam.state === 2) { cam.duration = (now() - cam.start) / 1000; } } } },
  focuser: { get: { absolute: () => true, position: () => focuserPos(), ismoving: () => focuserPos() !== foc.target, maxstep: () => foc.max, maxincrement: () => foc.max, stepsize: () => 3.7,
      temperature: () => 8.5, tempcomp: () => false, tempcompavailable: () => false },
    put: { move: p => { const t = num(p, 'Position', 0, foc.max) | 0; foc.from = focuserPos(); foc.target = t; foc.t0 = now(); }, halt: () => { foc.target = foc.from = focuserPos(); } } },
  filterwheel: { get: { names: () => FILTERS, focusoffsets: () => FOFFS, position: () => filterPos() },
    put: { position: p => { const v = num(p, 'Position', 0, FILTERS.length - 1) | 0; if (v !== fw.pos) fw.moveUntil = now() + 1200; fw.pos = v; } } },
  telescope: { get: { rightascension: () => telState().ra, declination: () => telState().dec, altitude: () => altAz()[0], azimuth: () => altAz()[1], tracking: () => tel.tracking, slewing: () => telState().slewing,
      atpark: () => tel.parked, athome: () => false, canpark: () => true, canunpark: () => true, canslew: () => true, canslewasync: () => true, cansettracking: () => true, canpulseguide: () => true, canmoveaxis: () => true,
      cansync: () => true, sideofpier: () => (lst() - tel.ra + 24) % 24 < 12 ? 0 : 1, siderealtime: () => lst(), sitelatitude: () => tel.lat, sitelongitude: () => tel.lon, siteelevation: () => 120,
      utcdate: () => new Date().toISOString(), targetrightascension: () => tel.tra, targetdeclination: () => tel.tdec, equatorialsystem: () => 2, alignmentmode: () => 2, ispulseguiding: () => now() < tel.guideUntil,
      trackingrate: () => 0, trackingrates: () => [0, 1, 2, 3], guideraterightascension: () => GUIDE_RATE, guideratedeclination: () => GUIDE_RATE,
      focallength: () => FOCAL, aperturediameter: () => 0.08 },
    put: { tracking: p => { if (tel.parked) throw new AErr(ERR.invalidOp); tel.tracking = bool(p, 'Tracking'); },
      slewtocoordinatesasync: p => { if (tel.parked) throw new AErr([0x408, 'Montierung ist geparkt']); const ra = num(p, 'RightAscension', 0, 24), dec = num(p, 'Declination', -90, 90); telState();
        tel.tra = ra; tel.tdec = dec; tel.from = [tel.ra, tel.dec]; tel.to = [ra, dec]; tel.t0 = now(); tel.dur = 1000 + 400 * Math.hypot((ra - tel.ra) * 15, dec - tel.dec); tel.slewing = true; },
      synctocoordinates: p => { tel.ra = num(p, 'RightAscension', 0, 24); tel.dec = num(p, 'Declination', -90, 90); },
      abortslew: () => { telState(); tel.slewing = false; }, park: () => { telState(); tel.slewing = false; tel.tracking = false; tel.parked = true; tel.ra = (lst() + 6) % 24; tel.dec = 90; }, unpark: () => { tel.parked = false; },
      // Pulsführung verschiebt das Feld: Führgeschwindigkeit 0,5× siderisch, Bildmaßstab aus Pixelgröße und Brennweite
      pulseguide: p => { const d = num(p, 'Direction', 0, 3), ms = num(p, 'Duration', 0, 30000); if (tel.parked) throw new AErr(ERR.invalidOp);
        const px = ms / 1000 * GUIDE_RATE * 3600 / (206.265 * 3.76 / (FOCAL * 1000)); if (d === 0) tel.offY -= px; else if (d === 1) tel.offY += px; else if (d === 2) tel.offX += px; else tel.offX -= px;
        tel.guideUntil = now() + ms; },
      moveaxis: p => { const axis = num(p, 'Axis', 0, 2), rate = num(p, 'Rate', -10, 10); if (axis === 0) tel.ra = ((tel.ra + rate * 0.01) % 24 + 24) % 24; else if (axis === 1) tel.dec = Math.max(-90, Math.min(90, tel.dec + rate * 0.1)); } } }
};

function send(res, code, body, type = 'application/json') {
  res.writeHead(code, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type, Accept', 'Access-Control-Expose-Headers': 'Content-Type' });
  res.end(body);
}
function reply(res, q, value, err) {
  const o = { ClientTransactionID: +(q.clienttransactionid || 0), ServerTransactionID: ++serverTx, ErrorNumber: err ? err.num : 0, ErrorMessage: err ? err.message : '' };
  if (!err && value !== undefined) o.Value = value;
  send(res, 200, JSON.stringify(o));
}
const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, '');
  const u = new URL(req.url, 'http://x'), q = {}; u.searchParams.forEach((v, k) => { q[k.toLowerCase()] = v; });
  let body = ''; req.on('data', c => { body += c; if (body.length > 1e5) req.destroy(); });
  req.on('end', () => {
    if (req.method === 'PUT') new URLSearchParams(body).forEach((v, k) => { q[k.toLowerCase()] = v; });
    const parts = u.pathname.toLowerCase().split('/').filter(Boolean);
    try {
      if (parts[0] === 'management') {
        if (parts[1] === 'apiversions') return reply(res, q, [1]);
        if (parts[2] === 'description') return reply(res, q, { ServerName: 'Sidera Alpaca-Simulator', Manufacturer: 'Sidera', ManufacturerVersion: '1.0', Location: 'Simulation' });
        if (parts[2] === 'configureddevices') return reply(res, q, Object.entries(DEV).map(([t, d]) => ({ DeviceName: d.name, DeviceType: t[0].toUpperCase() + t.slice(1), DeviceNumber: 0, UniqueID: 'sidera-sim-' + t })));
      }
      if (parts[0] !== 'api' || parts[1] !== 'v1' || !DEV[parts[2]] || parts[3] !== '0' || !parts[4]) return send(res, 400, 'Unbekannte Adresse', 'text/plain');
      const type = parts[2], m = parts[4], d = DEV[type], c = COMMON(d), api = API[type];
      if (req.method === 'GET') {
        if (type === 'camera' && m === 'imagearray') {
          need(d); camState(); if (!cam.ready || !cam.image) throw new AErr(ERR.invalidOp);
          if (/imagebytes/i.test(req.headers.accept || '')) { res.writeHead(200, { 'Content-Type': 'application/imagebytes', 'Access-Control-Allow-Origin': '*', 'Access-Control-Expose-Headers': 'Content-Type' }); return res.end(imageBytes(cam.image, +(q.clienttransactionid || 0))); }
          return send(res, 200, JSON.stringify({ Type: 2, Rank: 2, Value: imageJSON(cam.image), ClientTransactionID: +(q.clienttransactionid || 0), ServerTransactionID: ++serverTx, ErrorNumber: 0, ErrorMessage: '' }));
        }
        const f = c.get[m] || api.get[m]; if (!f) return send(res, 400, 'Unbekannte Eigenschaft ' + m, 'text/plain');
        if (!c.get[m]) need(d);
        return reply(res, q, f());
      }
      if (req.method === 'PUT') {
        const f = c.put[m] || api.put[m]; if (!f) return send(res, 400, 'Unbekannte Methode ' + m, 'text/plain');
        if (!c.put[m]) need(d);
        f(q); return reply(res, q, undefined);
      }
      send(res, 405, 'Methode nicht erlaubt', 'text/plain');
    } catch (e) { if (e instanceof AErr) reply(res, q, undefined, e); else send(res, 500, String(e.message || e), 'text/plain'); }
  });
});
server.listen(PORT, () => {
  const port = server.address().port;
  console.log('Alpaca-Simulator auf Port ' + port + (SPEED !== 1 ? ` (Zeitraffer ×${SPEED})` : ''));
  if (DISC > 0) {
    const sock = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    sock.on('message', (msg, rinfo) => { if (String(msg).startsWith('alpacadiscovery1')) sock.send(JSON.stringify({ AlpacaPort: port }), rinfo.port, rinfo.address); });
    sock.on('error', e => console.log('Netzwerksuche nicht verfügbar: ' + e.message));
    sock.bind(DISC);
  }
});
process.on('SIGTERM', () => process.exit(0));
