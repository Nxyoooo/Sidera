// =====================================================================
//  INDI: Geräte über einen INDI-Server steuern (Linux, macOS, Raspberry Pi, StellarMate, Astroberry …)
//  XML-Strom über TCP (Port 7624). Hier nur Protokoll und Geräte-Adapter, ohne DOM (in Node testbar).
//  Die Adapter haben dieselbe Schnittstelle wie AlpacaDevice (get/put mit Alpaca-Namen, connect, imageArray),
//  damit die Aufnahme alle Treiberarten gleich behandeln kann.
// =====================================================================
// Verbindung: { send(text), onData(cb(text)), onClose(cb(fehler?)), close() }
//   Desktop: TCP im Hauptprozess (nur lokales Netz), Node-Tests: net.Socket

const INDI_IF = { telescope: 1, camera: 2, focuser: 8, filterwheel: 16, rotator: 4096, dome: 32 };
const INDI_MAX_TEXT = 900e6; // größter Elementinhalt (Base64-Bild) – schützt vor endlosem Speicherverbrauch

// Zeilenumbrüche als Zeichenreferenz: gesendete INDI-Befehle bleiben einzeilig (die Desktop-Brücke lässt nur solche durch)
function indiEsc(s) { return String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/[&<>"'\t\n\r]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;', '\t': '&#9;', '\n': '&#10;', '\r': '&#13;' }[c])); }
function indiUnesc(s) {
  return s.indexOf('&') < 0 ? s : s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|amp|quot|apos);/gi, (m, e) => {
    if (e[0] === '#') { const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : +e.slice(1); return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : ''; }
    return { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" }[e.toLowerCase()];
  });
}
// INDI-Zahlen dürfen sexagesimal sein („5:35:17.2“, „-5 23 28“)
function indiNumber(s) {
  const t = String(s).trim();
  if (!/[:\s]/.test(t)) return +t;
  const p = t.split(/[:\s]+/).map(Number), neg = /^-/.test(t);
  if (p.some(x => !Number.isFinite(x))) return NaN;
  const v = Math.abs(p[0]) + (p[1] || 0) / 60 + (p[2] || 0) / 3600;
  return neg ? -v : v;
}
// Base64 → Bytes (ohne atob/Buffer, damit Browser und Node gleich arbeiten; Zeilenumbrüche werden übersprungen)
const _B64 = (() => { const t = new Int16Array(128).fill(-1); const a = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'; for (let i = 0; i < 64; i++) t[a.charCodeAt(i)] = i; return t; })();
function b64ToBytes(s) {
  const out = new Uint8Array(Math.floor(s.length * 3 / 4) + 3); let n = 0, acc = 0, bits = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i); if (c === 61) break; // '='
    const v = c < 128 ? _B64[c] : -1; if (v < 0) continue;
    acc = (acc << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out[n++] = (acc >> bits) & 255; }
  }
  return out.subarray(0, n);
}

// ---------- XML-Strom zerlegen ----------
// Liefert jedes vollständige Element der obersten Ebene als { tag, attrs, children, text }
class IndiParser {
  constructor(onElement, maxText = INDI_MAX_TEXT) { this.buf = ''; this.stack = []; this.on = onElement; this.max = maxText; }
  feed(chunk) {
    const b = this.buf + chunk; let i = 0;
    for (;;) {
      const lt = b.indexOf('<', i);
      if (lt < 0) { if (this.stack.length) this._text(b.slice(i)); i = b.length; break; }
      if (lt > i && this.stack.length) this._text(b.slice(i, lt));
      const gt = b.indexOf('>', lt);
      if (gt < 0) { i = lt; if (b.length - lt > 1e6) throw new Error(_ct('INDI: ungültige Daten vom Server')); break; }
      const tag = b.slice(lt + 1, gt); i = gt + 1;
      if (tag[0] === '?' || tag[0] === '!') continue;
      if (tag[0] === '/') { const e = this.stack.pop(); if (e) this._close(e); continue; }
      const m = /^([A-Za-z_][\w.:-]*)([\s\S]*?)(\/?)\s*$/.exec(tag); if (!m) continue;
      const attrs = Object.create(null), re = /([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g; let a;
      while ((a = re.exec(m[2]))) attrs[a[1]] = indiUnesc(a[2] !== undefined ? a[2] : a[3]);
      const e = { tag: m[1], attrs, children: [], _t: [], _n: 0 };
      if (this.stack.length > 8) throw new Error(_ct('INDI: ungültige Daten vom Server'));
      if (m[3]) this._close(e); else this.stack.push(e);
    }
    this.buf = b.slice(i);
  }
  _text(s) { const e = this.stack[this.stack.length - 1]; e._n += s.length; if (e._n > this.max) throw new Error(_ct('INDI: Datenblock zu groß')); e._t.push(s); }
  _close(e) {
    const raw = e._t.length === 1 ? e._t[0] : e._t.join(''); delete e._t; delete e._n;
    e.text = e.tag === 'oneBLOB' ? raw : indiUnesc(raw);
    if (this.stack.length) this.stack[this.stack.length - 1].children.push(e); else this.on(e);
  }
}

// ---------- Client: Eigenschaften aller Geräte mitführen ----------
class IndiClient {
  constructor(conn) {
    this.conn = conn; this.devices = new Map(); this.waiters = new Set(); this.messages = []; this.onMessage = null; this.closed = false; this.error = null;
    this.parser = new IndiParser(e => this._handle(e));
    conn.onData(s => { if (this.closed) return; try { this.parser.feed(s); } catch (e) { this.error = e; this.close(); } });
    conn.onClose(err => { this.closed = true; if (err && !this.error) this.error = err; this._wake(); });
  }
  close() { if (!this.closed) { this.closed = true; try { this.conn.close(); } catch (e) { /* schon zu */ } this._wake(); } }
  send(xml) { if (this.closed) throw new Error(_ct('INDI-Verbindung getrennt')); this.conn.send(xml); }
  getProperties(device) { this.send(`<getProperties version="1.7"${device ? ` device="${indiEsc(device)}"` : ''}/>`); }
  enableBLOB(device, mode = 'Also') { this.send(`<enableBLOB device="${indiEsc(device)}">${mode}</enableBLOB>`); }
  dev(name) { return this.devices.get(name); }
  prop(dev, name) { const d = this.devices.get(dev); return d ? d.get(name) : undefined; }
  value(dev, name, el) { const p = this.prop(dev, name), e = p && p.elements.get(el); return e ? e.value : undefined; }
  _handle(e) {
    const A = e.attrs, dev = A.device, tag = e.tag;
    if (A.message && (tag === 'message' || /Vector$/.test(tag))) { const m = { device: dev || '', text: String(A.message).slice(0, 500), time: A.timestamp || '' }; this.messages.push(m); if (this.messages.length > 200) this.messages.shift(); if (this.onMessage) this.onMessage(m); }
    if (!dev) return;
    if (tag === 'delProperty') { const d = this.devices.get(dev); if (d) { if (A.name) d.delete(A.name); else this.devices.delete(dev); } this._wake(); return; }
    const md = /^(def|set)(Number|Switch|Text|Light|BLOB)Vector$/.exec(tag); if (!md || !A.name) return;
    let d = this.devices.get(dev); if (!d) { if (md[1] === 'set') return; d = new Map(); this.devices.set(dev, d); }
    let p = d.get(A.name);
    if (md[1] === 'def') {
      p = { type: md[2], name: A.name, label: A.label || A.name, group: A.group || '', perm: A.perm || 'ro', rule: A.rule || '', state: A.state || 'Idle', elements: new Map(), gen: 0, timeout: +A.timeout || 0 };
      d.set(A.name, p);
    } else if (!p) return;
    if (A.state) p.state = A.state;
    p.gen++;
    for (const c of e.children) {
      const n = c.attrs.name; if (!n) continue;
      let el = p.elements.get(n);
      if (!el) { if (md[1] === 'set') continue; el = { name: n, label: c.attrs.label || n }; p.elements.set(n, el); }
      if (md[2] === 'Number') {
        el.value = indiNumber(c.text);
        if (md[1] === 'def') { el.min = indiNumber(c.attrs.min); el.max = indiNumber(c.attrs.max); el.step = indiNumber(c.attrs.step); el.format = c.attrs.format || ''; }
      } else if (md[2] === 'Switch' || md[2] === 'Light') el.value = c.text.trim();
      else if (md[2] === 'Text') el.value = c.text.trim();
      else if (md[2] === 'BLOB') { if (md[1] === 'set') { el.value = c.text; el.size = +c.attrs.size || 0; el.format = c.attrs.format || ''; el.gen = (el.gen || 0) + 1; } }
    }
    this._wake();
  }
  _wake() { for (const w of [...this.waiters]) w(); }
  // Wartet, bis pred() wahr ist (bei jeder Änderung neu geprüft)
  waitFor(pred, ms = 10000, what = 'INDI') {
    return new Promise((res, rej) => {
      let tm = null;
      const done = (err, v) => { this.waiters.delete(check); if (tm) clearTimeout(tm); err ? rej(err) : res(v); };
      const check = () => {
        let v; try { v = pred(); } catch (e) { return done(e); }
        if (v) return done(null, v);
        if (this.closed) return done(this.error || new Error(_ct('INDI-Verbindung getrennt')));
      };
      this.waiters.add(check); tm = setTimeout(() => done(new Error(_ct('Zeitüberschreitung: {0}', what))), ms); check();
    });
  }
  // Neue Werte senden; der Eintrag gilt bis zur Antwort des Treibers als „Busy“
  _new(kind, dev, name, vals) {
    const p = this.prop(dev, name); if (!p) throw new AlpacaError(_ct('Eigenschaft {0} fehlt', name), 0x400);
    const one = { Number: 'oneNumber', Switch: 'oneSwitch', Text: 'oneText' }[kind];
    let xml = `<new${kind}Vector device="${indiEsc(dev)}" name="${indiEsc(name)}">`;
    for (const [k, v] of Object.entries(vals)) xml += `<${one} name="${indiEsc(k)}">${indiEsc(kind === 'Number' ? (Number.isFinite(+v) ? +v : 0) : v)}</${one}>`;
    this.send(xml + `</new${kind}Vector>`);
    p.state = 'Busy'; p.sent = p.gen;
    return p;
  }
  setNumber(dev, name, vals) { return this._new('Number', dev, name, vals); }
  setText(dev, name, vals) { return this._new('Text', dev, name, vals); }
  setSwitch(dev, name, on) {
    const p = this.prop(dev, name); if (!p) throw new AlpacaError(_ct('Eigenschaft {0} fehlt', name), 0x400);
    // alle Schalter des Eintrags mitschicken: gewählte „On“, übrige „Off“ (leere Liste = alle aus, z. B. Bewegung stoppen)
    const vals = {}; const list = Array.isArray(on) ? on : [on];
    for (const k of p.elements.keys()) vals[k] = list.includes(k) ? 'On' : 'Off';
    return this._new('Switch', dev, name, vals);
  }
  // Auf die Antwort des Treibers warten: Zustand nicht mehr „Busy“; „Alert“ → Fehler mit letzter Meldung
  async settle(dev, name, ms = 15000) {
    const p = this.prop(dev, name);
    await this.waitFor(() => { const q = this.prop(dev, name); return !q || (q.gen > (p.sent ?? -1) && q.state !== 'Busy'); }, ms, name);
    const q = this.prop(dev, name);
    if (q && q.state === 'Alert') { const m = [...this.messages].reverse().find(x => x.device === dev); throw new AlpacaError(m ? m.text : _ct('Gerätefehler {0}', name), 0x500); }
    return q;
  }
}

// Geräte eines Servers: Typen aus DRIVER_INFO.DRIVER_INTERFACE (Bitmaske), sonst aus den Eigenschaften
function indiDeviceList(client) {
  const out = [];
  for (const [name, d] of client.devices) {
    const di = d.get('DRIVER_INFO'), bits = di && di.elements.get('DRIVER_INTERFACE') ? +di.elements.get('DRIVER_INTERFACE').value : NaN;
    for (const [type, bit] of Object.entries(INDI_IF)) {
      if (!['camera', 'telescope', 'focuser', 'filterwheel'].includes(type)) continue;
      const has = Number.isFinite(bits) ? (bits & bit) !== 0
        : (type === 'camera' && d.has('CCD_EXPOSURE')) || (type === 'telescope' && d.has('EQUATORIAL_EOD_COORD')) || (type === 'focuser' && d.has('ABS_FOCUS_POSITION')) || (type === 'filterwheel' && d.has('FILTER_SLOT'));
      // eigenständige Geräte zuerst (eine Kamera mit eingebautem Filterrad steht hinter dem eigentlichen Filterrad)
      if (has) out.push({ kind: 'indi', type, name: name.slice(0, 80), device: name, primary: Number.isFinite(bits) ? Math.log2(bits & -bits) === Math.log2(bit) : true });
    }
  }
  return out.sort((a, b) => (b.primary - a.primary));
}

const INDI_SIDEREAL = 15.041067; // ″/s
const _indiKeyProps = { camera: 'CCD_EXPOSURE', telescope: 'EQUATORIAL_EOD_COORD', focuser: 'ABS_FOCUS_POSITION', filterwheel: 'FILTER_SLOT' };

// ---------- Geräte-Adapter mit Alpaca-Namen ----------
class IndiDevice {
  constructor(client, device, type, name) { this.c = client; this.dev = device; this.type = type; this.name = name || device; this.kind = 'indi'; this.blobGen = 0; this.exposing = false; }
  p(n) { return this.c.prop(this.dev, n); }
  v(n, el) { return this.c.value(this.dev, n, el); }
  need(n, el) { const v = this.v(n, el); if (v === undefined) throw new AlpacaError(_ct('Eigenschaft {0} fehlt', n), 0x400); return v; }
  on(n, el) { return this.v(n, el) === 'On'; }
  async connect(on = true) {
    if (on && this.type === 'camera') this.c.enableBLOB(this.dev, 'Also');
    if (this.on('CONNECTION', on ? 'CONNECT' : 'DISCONNECT') && this.p('CONNECTION').state !== 'Busy') { if (on) await this._ready(); return on; }
    this.c.setSwitch(this.dev, 'CONNECTION', on ? 'CONNECT' : 'DISCONNECT');
    await this.c.waitFor(() => { const p = this.p('CONNECTION'); return p && p.state !== 'Busy' && (this.on('CONNECTION', on ? 'CONNECT' : 'DISCONNECT') || p.state === 'Alert'); }, 30000, this.name);
    if (this.p('CONNECTION').state === 'Alert') await this.c.settle(this.dev, 'CONNECTION', 10);
    if (on) await this._ready();
    return this.on('CONNECTION', 'CONNECT');
  }
  async _ready() {
    // Nach dem Verbinden legt der Treiber seine Eigenschaften an
    await this.c.waitFor(() => this.p(_indiKeyProps[this.type]), 15000, this.name);
    if (this.type === 'camera') {
      // Bild an Sidera schicken (nicht nur auf dem Server speichern), unkomprimiertes FITS
      const sw = (n, el) => { const p = this.p(n); if (p && p.elements.has(el) && !this.on(n, el)) this.c.setSwitch(this.dev, n, el); };
      sw('UPLOAD_MODE', 'UPLOAD_CLIENT'); sw('CCD_TRANSFER_FORMAT', 'FORMAT_FITS'); sw('CCD_COMPRESSION', 'INDI_DISABLED');
    }
  }
  async get(m) {
    const T = this.type;
    if (m === 'connected') return this.on('CONNECTION', 'CONNECT');
    if (T === 'camera') {
      const gainP = this.p('CCD_GAIN') ? ['CCD_GAIN', 'GAIN'] : this.p('CCD_CONTROLS') && this.p('CCD_CONTROLS').elements.has('Gain') ? ['CCD_CONTROLS', 'Gain'] : null;
      const cfa = this.v('CCD_CFA', 'CFA_TYPE');
      switch (m) {
        case 'cameraxsize': return this.need('CCD_INFO', 'CCD_MAX_X');
        case 'cameraysize': return this.need('CCD_INFO', 'CCD_MAX_Y');
        case 'maxadu': { const b = this.v('CCD_INFO', 'CCD_BITSPERPIXEL'); return b > 0 && b <= 32 ? 2 ** b - 1 : 65535; }
        case 'pixelsizex': return this.need('CCD_INFO', 'CCD_PIXEL_SIZE_X');
        case 'sensortype': return cfa && /^[RGB]{4}$/.test(cfa) ? 2 : 0;
        case 'bayeroffsetx': case 'bayeroffsety': return indiBayerOffsets(cfa, this.v('CCD_CFA', 'CFA_OFFSET_X') | 0, this.v('CCD_CFA', 'CFA_OFFSET_Y') | 0)[m === 'bayeroffsetx' ? 0 : 1];
        case 'gain': if (!gainP) throw new AlpacaError(_ct('Eigenschaft {0} fehlt', 'CCD_GAIN'), 0x400); return this.v(...gainP);
        case 'gainmin': case 'gainmax': { if (!gainP) throw new AlpacaError(_ct('Eigenschaft {0} fehlt', 'CCD_GAIN'), 0x400); const e = this.p(gainP[0]).elements.get(gainP[1]); return m === 'gainmin' ? e.min : e.max; }
        case 'cansetccdtemperature': { const p = this.p('CCD_TEMPERATURE'); return !!p && p.perm !== 'ro'; }
        case 'ccdtemperature': return this.need('CCD_TEMPERATURE', 'CCD_TEMPERATURE_VALUE');
        case 'cooleron': return this.on('CCD_COOLER', 'COOLER_ON');
        case 'maxbinx': { const p = this.p('CCD_BINNING'); return p ? p.elements.get('HOR_BIN').max || 1 : 1; }
        case 'exposuremin': { const p = this.p('CCD_EXPOSURE'); return p ? Math.max(0, p.elements.get('CCD_EXPOSURE_VALUE').min || 0) : 0.001; }
        case 'imageready':
          if (this.expErr) { const e = this.expErr; this.expErr = null; throw new AlpacaError(e, 0x500); }
          return !this.exposing && this.blobGen > 0 && this._blob() !== null;
        case 'camerastate': return this.p('CCD_EXPOSURE') && this.p('CCD_EXPOSURE').state === 'Busy' ? 2 : 0;
      }
    } else if (T === 'focuser') {
      switch (m) {
        case 'position': return Math.round(this.need('ABS_FOCUS_POSITION', 'FOCUS_ABSOLUTE_POSITION'));
        case 'ismoving': { const a = this.p('ABS_FOCUS_POSITION'), r = this.p('REL_FOCUS_POSITION'); return (a && a.state === 'Busy') || (r && r.state === 'Busy'); }
        case 'maxstep': { const v = this.v('FOCUS_MAX', 'FOCUS_MAX_VALUE'); return v !== undefined ? v : this.p('ABS_FOCUS_POSITION').elements.get('FOCUS_ABSOLUTE_POSITION').max; }
        case 'absolute': return !!this.p('ABS_FOCUS_POSITION');
        case 'temperature': return this.need('FOCUS_TEMPERATURE', 'TEMPERATURE');
      }
    } else if (T === 'filterwheel') {
      switch (m) {
        case 'position': { const p = this.p('FILTER_SLOT'); if (!p) throw new AlpacaError(_ct('Eigenschaft {0} fehlt', 'FILTER_SLOT'), 0x400); return p.state === 'Busy' ? -1 : Math.round(p.elements.get('FILTER_SLOT_VALUE').value) - 1; }
        case 'names': {
          const slot = this.p('FILTER_SLOT'), n = slot ? Math.round(slot.elements.get('FILTER_SLOT_VALUE').max) || 0 : 0, names = this.p('FILTER_NAME');
          const list = names ? [...names.elements.values()].map(e => String(e.value || e.label)) : [];
          return Array.from({ length: Math.max(n, list.length) }, (_, i) => (list[i] || 'Filter ' + (i + 1)).slice(0, 40));
        }
        case 'focusoffsets': return [];
      }
    } else if (T === 'telescope') {
      switch (m) {
        case 'rightascension': return this.need('EQUATORIAL_EOD_COORD', 'RA');
        case 'declination': return this.need('EQUATORIAL_EOD_COORD', 'DEC');
        case 'equatorialsystem': return 1; // EOD = Koordinaten des Datums (JNow)
        case 'slewing': { const p = this.p('EQUATORIAL_EOD_COORD'), park = this.p('TELESCOPE_PARK'); return (p && p.state === 'Busy') || (park && park.state === 'Busy'); }
        case 'tracking': return this.on('TELESCOPE_TRACK_STATE', 'TRACK_ON');
        case 'atpark': return this.on('TELESCOPE_PARK', 'PARK');
        case 'altitude': return this.need('HORIZONTAL_COORD', 'ALT');
        case 'sitelatitude': return this.need('GEOGRAPHIC_COORD', 'LAT');
        case 'sitelongitude': { const v = this.need('GEOGRAPHIC_COORD', 'LONG'); return v > 180 ? v - 360 : v; } // INDI: 0…360° Ost
        case 'canpulseguide': return !!this.p('TELESCOPE_TIMED_GUIDE_NS') && !!this.p('TELESCOPE_TIMED_GUIDE_WE');
        case 'ispulseguiding': return ['TELESCOPE_TIMED_GUIDE_NS', 'TELESCOPE_TIMED_GUIDE_WE'].some(n => this.p(n) && this.p(n).state === 'Busy');
        case 'guideraterightascension': case 'guideratedeclination': {
          const r = this.v('GUIDE_RATE', m === 'guideraterightascension' ? 'GUIDE_RATE_WE' : 'GUIDE_RATE_NS');
          if (!(r > 0)) throw new AlpacaError(_ct('Eigenschaft {0} fehlt', 'GUIDE_RATE'), 0x400);
          return r * INDI_SIDEREAL / 3600;
        }
        case 'focallength': { const f = this.v('TELESCOPE_INFO', 'TELESCOPE_FOCAL_LENGTH'); if (!(f > 0)) throw new AlpacaError(_ct('Eigenschaft {0} fehlt', 'TELESCOPE_INFO'), 0x400); return f / 1000; }
      }
    }
    throw new AlpacaError(_ct('Wird von diesem Gerät nicht unterstützt: {0}', m), 0x400);
  }
  async put(m, params = {}, timeout = 15000) {
    const T = this.type, c = this.c, D = this.dev;
    if (m === 'connected') return this.connect(!!params.Connected);
    if (T === 'camera') {
      switch (m) {
        case 'binx': case 'biny': { const p = this.p('CCD_BINNING'); if (!p) return; const v = +params.BinX || +params.BinY || 1; c.setNumber(D, 'CCD_BINNING', { HOR_BIN: v, VER_BIN: v }); await c.settle(D, 'CCD_BINNING'); return; }
        case 'numx': case 'numy': case 'startx': case 'starty': return; // INDI belichtet den ganzen Sensor (CCD_FRAME bleibt)
        case 'gain': { const n = this.p('CCD_GAIN') ? ['CCD_GAIN', { GAIN: +params.Gain }] : ['CCD_CONTROLS', { Gain: +params.Gain }]; c.setNumber(D, n[0], n[1]); await c.settle(D, n[0]); return; }
        case 'setccdtemperature': c.setNumber(D, 'CCD_TEMPERATURE', { CCD_TEMPERATURE_VALUE: +params.SetCCDTemperature }); return;
        case 'cooleron': if (this.p('CCD_COOLER')) c.setSwitch(D, 'CCD_COOLER', params.CoolerOn ? 'COOLER_ON' : 'COOLER_OFF'); return;
        case 'startexposure': {
          const ft = { Light: 'FRAME_LIGHT', Flat: 'FRAME_FLAT', Dark: 'FRAME_DARK', Bias: 'FRAME_BIAS' }[this.frameType] || (params.Light === false ? 'FRAME_DARK' : 'FRAME_LIGHT');
          const fp = this.p('CCD_FRAME_TYPE'); if (fp && fp.elements.has(ft) && !this.on('CCD_FRAME_TYPE', ft)) { c.setSwitch(D, 'CCD_FRAME_TYPE', ft); await c.settle(D, 'CCD_FRAME_TYPE').catch(() => {}); }
          const run = this.expRun = (this.expRun || 0) + 1; // Nummer dieser Belichtung: verspätete Antworten einer abgebrochenen zählen nicht
          this.startGen = this._blobGen(); this.exposing = true; this.blobGen = 0; this.expErr = null;
          c.setNumber(D, 'CCD_EXPOSURE', { CCD_EXPOSURE_VALUE: Math.max(0, +params.Duration) });
          // Bild kommt als BLOB „CCD1“; erst wenn es da ist, gilt die Aufnahme als fertig
          c.waitFor(() => this._blobGen() > this.startGen || (this.p('CCD_EXPOSURE').state === 'Alert'), +params.Duration * 1000 + 180000, 'CCD1')
            .then(() => {
              if (run !== this.expRun) return;
              this.exposing = false;
              if (this._blobGen() > this.startGen) this.blobGen = this._blobGen();
              else { const m = [...c.messages].reverse().find(x => x.device === D); this.expErr = m ? m.text : _ct('Belichtung fehlgeschlagen'); }
            }, e => { if (run !== this.expRun) return; this.exposing = false; this.expErr = e.message; });
          return;
        }
        case 'abortexposure': case 'stopexposure': if (this.p('CCD_ABORT_EXPOSURE')) c.setSwitch(D, 'CCD_ABORT_EXPOSURE', 'ABORT'); this.expRun = (this.expRun || 0) + 1; this.exposing = false; return;
      }
    } else if (T === 'focuser') {
      switch (m) {
        case 'move': c.setNumber(D, 'ABS_FOCUS_POSITION', { FOCUS_ABSOLUTE_POSITION: Math.round(+params.Position) }); return;
        case 'halt': if (this.p('FOCUS_ABORT_MOTION')) c.setSwitch(D, 'FOCUS_ABORT_MOTION', 'ABORT'); return;
      }
    } else if (T === 'filterwheel') {
      if (m === 'position') { c.setNumber(D, 'FILTER_SLOT', { FILTER_SLOT_VALUE: (+params.Position | 0) + 1 }); return; }
    } else if (T === 'telescope') {
      switch (m) {
        case 'tracking': {
          if (!this.p('TELESCOPE_TRACK_STATE') || this.on('TELESCOPE_TRACK_STATE', 'TRACK_ON') === !!params.Tracking) return;
          c.setSwitch(D, 'TELESCOPE_TRACK_STATE', params.Tracking ? 'TRACK_ON' : 'TRACK_OFF');
          // nicht jeder Treiber bestätigt den Schalter – kurz warten, ein „Alert“ als Fehler melden
          await c.settle(D, 'TELESCOPE_TRACK_STATE', 5000).catch(e => { if (e.alpacaNumber === 0x500) throw e; });
          return;
        }
        case 'slewtocoordinatesasync': case 'slewtocoordinates':
          if (this.on('TELESCOPE_PARK', 'PARK')) throw new AlpacaError(_ct('Montierung ist geparkt – erst entparken'), 0x408);
          if (this.p('ON_COORD_SET') && !this.on('ON_COORD_SET', 'TRACK')) { c.setSwitch(D, 'ON_COORD_SET', 'TRACK'); await c.settle(D, 'ON_COORD_SET').catch(() => {}); }
          c.setNumber(D, 'EQUATORIAL_EOD_COORD', { RA: +params.RightAscension, DEC: +params.Declination });
          // Ein „Alert“ direkt nach dem Befehl (Ziel unter dem Horizont, Grenzen …) als Fehler melden
          await c.waitFor(() => { const p = this.p('EQUATORIAL_EOD_COORD'); return p.gen > p.sent; }, 5000, 'GoTo').catch(() => {});
          if (this.p('EQUATORIAL_EOD_COORD').state === 'Alert') await c.settle(D, 'EQUATORIAL_EOD_COORD', 10);
          return;
        case 'synctocoordinates':
          c.setSwitch(D, 'ON_COORD_SET', 'SYNC'); await c.settle(D, 'ON_COORD_SET').catch(() => {});
          c.setNumber(D, 'EQUATORIAL_EOD_COORD', { RA: +params.RightAscension, DEC: +params.Declination }); await c.settle(D, 'EQUATORIAL_EOD_COORD');
          c.setSwitch(D, 'ON_COORD_SET', 'TRACK'); return;
        case 'abortslew': if (this.p('TELESCOPE_ABORT_MOTION')) c.setSwitch(D, 'TELESCOPE_ABORT_MOTION', 'ABORT'); return;
        case 'park': c.setSwitch(D, 'TELESCOPE_PARK', 'PARK'); await c.settle(D, 'TELESCOPE_PARK', timeout); return;
        case 'unpark': c.setSwitch(D, 'TELESCOPE_PARK', 'UNPARK'); await c.settle(D, 'TELESCOPE_PARK', timeout); return;
        case 'pulseguide': {
          const dir = +params.Direction | 0, ms = Math.max(0, Math.round(+params.Duration));
          const [prop, el] = [['TELESCOPE_TIMED_GUIDE_NS', 'TIMED_GUIDE_N'], ['TELESCOPE_TIMED_GUIDE_NS', 'TIMED_GUIDE_S'], ['TELESCOPE_TIMED_GUIDE_WE', 'TIMED_GUIDE_E'], ['TELESCOPE_TIMED_GUIDE_WE', 'TIMED_GUIDE_W']][dir] || [];
          if (!prop || !this.p(prop)) throw new AlpacaError(_ct('Eigenschaft {0} fehlt', 'TELESCOPE_TIMED_GUIDE'), 0x400);
          const other = el.endsWith('N') ? 'TIMED_GUIDE_S' : el.endsWith('S') ? 'TIMED_GUIDE_N' : el.endsWith('E') ? 'TIMED_GUIDE_W' : 'TIMED_GUIDE_E';
          c.setNumber(D, prop, { [el]: ms, [other]: 0 }); return;
        }
        case 'moveaxis': {
          const axis = +params.Axis | 0, rate = +params.Rate || 0, prop = axis === 0 ? 'TELESCOPE_MOTION_WE' : 'TELESCOPE_MOTION_NS';
          if (!this.p(prop)) throw new AlpacaError(_ct('Eigenschaft {0} fehlt', prop), 0x400);
          if (rate !== 0) {
            const sr = this.p('TELESCOPE_SLEW_RATE');
            if (sr) { const ks = [...sr.elements.keys()], k = ks[Math.min(ks.length - 1, Math.max(0, Math.round(Math.log2(Math.abs(rate) / 0.5 + 1) / Math.log2(17) * (ks.length - 1))))]; if (!this.on('TELESCOPE_SLEW_RATE', k)) c.setSwitch(D, 'TELESCOPE_SLEW_RATE', k); }
            c.setSwitch(D, prop, axis === 0 ? (rate > 0 ? 'MOTION_EAST' : 'MOTION_WEST') : (rate > 0 ? 'MOTION_NORTH' : 'MOTION_SOUTH'));
          } else c.setSwitch(D, prop, []); // alle Schalter aus → Bewegung stoppen
          return;
        }
      }
    }
    throw new AlpacaError(_ct('Wird von diesem Gerät nicht unterstützt: {0}', m), 0x400);
  }
  setFrameType(t) { this.frameType = t; }
  _blobProp() { return this.p('CCD1'); }
  _blobGen() { const p = this._blobProp(), e = p && p.elements.get('CCD1'); return e ? e.gen || 0 : 0; }
  _blob() { const p = this._blobProp(), e = p && p.elements.get('CCD1'); return e && e.value ? e : null; }
  async imageArray() {
    const e = this._blob(); if (!e) throw new AlpacaError(_ct('Kein Bild vorhanden'), 0x40b);
    const fmt = String(e.format || '').toLowerCase();
    if (!/^\.?fits?$/.test(fmt)) throw new AlpacaError(_ct('Bildformat wird nicht unterstützt (Typ {0}, Rang {1})', fmt || '?', 2));
    const bytes = b64ToBytes(e.value);
    e.value = null; // Speicher freigeben
    const r = parseFITS(bytes);
    r.img.cfa = r.info.bayer || null; r.img.fits = r.fits;
    return r.img;
  }
}
// INDI-Muster (CFA_TYPE + Versatz) → Versatz zum RGGB-Grundmuster, wie Alpaca es meldet
function indiBayerOffsets(cfa, ox = 0, oy = 0) {
  if (!cfa || !/^[RGB]{4}$/.test(cfa)) return [0, 0];
  for (const dy of [0, 1]) for (const dx of [0, 1]) if (bayerShift('RGGB', dx, dy) === bayerShift(cfa, ox, oy)) return [dx, dy];
  return [0, 0];
}

// ---------- Präzession J2000 ↔ Datum (IAU 1976), für Montierungen mit Koordinaten des Datums ----------
const JD_J2000 = 2451545.0;
const jdOf = (date = new Date()) => date.getTime() / 86400000 + 2440587.5;
function precessRaDec(raH, decDeg, jdFrom, jdTo) {
  const R = Math.PI / 180, T = (jdFrom - JD_J2000) / 36525, t = (jdTo - jdFrom) / 36525, as = R / 3600;
  const zeta = ((2306.2181 + 1.39656 * T - 0.000139 * T * T) * t + (0.30188 - 0.000344 * T) * t * t + 0.017998 * t ** 3) * as;
  const z = ((2306.2181 + 1.39656 * T - 0.000139 * T * T) * t + (1.09468 + 0.000066 * T) * t * t + 0.018203 * t ** 3) * as;
  const th = ((2004.3109 - 0.85330 * T - 0.000217 * T * T) * t - (0.42665 + 0.000217 * T) * t * t - 0.041833 * t ** 3) * as;
  const a = raH * 15 * R, d = decDeg * R;
  const A = Math.cos(d) * Math.sin(a + zeta), B = Math.cos(th) * Math.cos(d) * Math.cos(a + zeta) - Math.sin(th) * Math.sin(d), C = Math.sin(th) * Math.cos(d) * Math.cos(a + zeta) + Math.cos(th) * Math.sin(d);
  let ra = (Math.atan2(A, B) + z) / R / 15; ra = ((ra % 24) + 24) % 24;
  return [ra, Math.asin(Math.max(-1, Math.min(1, C))) / R];
}
// Montierungen melden Koordinaten des Datums (JNow: Alpaca/ASCOM equatorialsystem 1, INDI immer) oder J2000 (2).
// Sidera zeigt und speichert J2000 und rechnet beim Schwenken in das System der Montierung um.
function mountToJ2000(ra, dec, eqsys, date = new Date()) { return eqsys === 1 && Number.isFinite(ra) && Number.isFinite(dec) ? precessRaDec(ra, dec, jdOf(date), JD_J2000) : [ra, dec]; }
function j2000ToMount(ra, dec, eqsys, date = new Date()) { return eqsys === 1 && Number.isFinite(ra) && Number.isFinite(dec) ? precessRaDec(ra, dec, JD_J2000, jdOf(date)) : [ra, dec]; }
