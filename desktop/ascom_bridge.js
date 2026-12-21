// Brücke zu ASCOM-Treibern (nur Windows): startet den Hilfsprozess SideraAscom-x64.exe und bei Bedarf -x86.exe
// (32-Bit-Treiber lassen sich nur in einem 32-Bit-Prozess laden) und spricht mit ihm über JSON-Zeilen.
// Die Seite schickt nur geprüfte Anfragen; Treiber-ProgIDs und erlaubte Befehle prüft zusätzlich der Hilfsprozess.
'use strict';
const { spawn } = require('child_process');
const path = require('path'), fs = require('fs'), os = require('os');

const OPS = new Set(['ping', 'list', 'choose', 'setup', 'create', 'get', 'set', 'call', 'image', 'release']);
const TYPES = new Set(['camera', 'telescope', 'focuser', 'filterwheel']);
const CLASS_NOT_REG = -2147221164; // 0x80040154: Klasse nicht registriert (meist: Treiber nur für 32 Bit)
const IMG_DIR = () => path.join(os.tmpdir(), 'sidera-ascom');
// gleicher Ordner? (Windows: Kurznamen wie RUNNER~1 und Groß-/Kleinschreibung auflösen)
function sameDir(a, b) {
  try { a = fs.realpathSync.native(a); b = fs.realpathSync.native(b); } catch (e) { return false; }
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

let command = null; // für Tests: { 64: [cmd, ...args], 32: [...] }, sonst die mitgelieferten .exe-Dateien
function exe(bits) {
  if (command) return command[bits] || null;
  const name = `SideraAscom-x${bits === 64 ? '64' : '86'}.exe`;
  for (const p of [process.resourcesPath && path.join(process.resourcesPath, 'ascom', name), path.join(__dirname, 'ascom', 'bin', name)])
    if (p && fs.existsSync(p)) return [p];
  return null;
}
function available() { return (process.platform === 'win32' || !!command) && !!exe(64); }

class Host {
  constructor(cmd) {
    this.pending = new Map(); this.id = 0; this.dead = false; this.buf = '';
    this.p = spawn(cmd[0], cmd.slice(1), { stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    this.ready = new Promise((res, rej) => { this._ready = res; this._fail = rej; });
    this.ready.catch(() => {}); // Fehler meldet die nächste Anfrage
    this.p.stdout.setEncoding('utf8');
    this.p.stdout.on('data', d => {
      this.buf += d; if (this.buf.length > 4e6) { this.p.kill(); return; }
      let i; while ((i = this.buf.indexOf('\n')) >= 0) { const line = this.buf.slice(0, i).trim(); this.buf = this.buf.slice(i + 1); if (line) this._line(line); }
    });
    const gone = err => { if (this.dead) return; this.dead = true; this._fail(err || new Error('ASCOM-Hilfsprogramm beendet')); for (const p of this.pending.values()) { clearTimeout(p.tm); p.rej(new Error('ASCOM-Hilfsprogramm beendet')); } this.pending.clear(); };
    this.p.on('error', gone); this.p.on('exit', () => gone()); this.p.stdin.on('error', () => {});
    setTimeout(() => this._fail(new Error('ASCOM-Hilfsprogramm startet nicht')), 30000).unref?.();
  }
  _line(line) {
    let o; try { o = JSON.parse(line); } catch (e) { return; }
    if (o.ready) { this.bits = o.bits; this._ready(o); return; }
    const p = this.pending.get(o.id); if (!p) return;
    this.pending.delete(o.id); clearTimeout(p.tm);
    if (o.ok) p.res(o.value); else { const e = new Error(String(o.error || 'ASCOM-Fehler').slice(0, 500)); e.number = o.number | 0; e.hr = o.hr | 0; p.rej(e); }
  }
  async request(req, timeout) {
    await this.ready;
    if (this.dead) throw new Error('ASCOM-Hilfsprogramm beendet');
    const id = ++this.id;
    return new Promise((res, rej) => {
      const tm = setTimeout(() => { this.pending.delete(id); rej(Object.assign(new Error('Zeitüberschreitung – Treiber antwortet nicht'), { number: 0x500 })); }, timeout);
      this.pending.set(id, { res, rej, tm });
      this.p.stdin.write(JSON.stringify({ ...req, id }) + '\n');
    });
  }
  close() { if (!this.dead) { try { this.p.stdin.end(); } catch (e) { /* schon zu */ } const p = this.p; setTimeout(() => { try { p.kill(); } catch (e) { /* schon beendet */ } }, 3000).unref?.(); } }
}
const hosts = {};
function host(bits) {
  if (!hosts[bits] || hosts[bits].dead) { const c = exe(bits); if (!c) throw Object.assign(new Error(bits === 32 ? 'Kein 32-Bit-Hilfsprogramm vorhanden' : 'ASCOM-Anbindung nicht verfügbar'), { number: 0x500 }); hosts[bits] = new Host(c); }
  return hosts[bits];
}
const handles = new Map(); let nextHandle = 1; // Handle für die Seite → { p: Hilfsprozess, h }

// ---------- Prüfen, was die Seite schickt ----------
const str = (v, re, max = 200) => typeof v === 'string' && v.length <= max && re.test(v);
const isVal = v => typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v));
function check(req) {
  if (!req || typeof req !== 'object' || !OPS.has(req.op)) throw new Error('Ungültige Anfrage');
  const o = { op: req.op };
  if (['choose', 'setup', 'create'].includes(req.op)) {
    if (!TYPES.has(req.type)) throw new Error('Unbekannter Gerätetyp');
    o.type = req.type;
    if (req.progid !== undefined && req.progid !== '') { if (!str(req.progid, /^[A-Za-z0-9_.\-]+$/)) throw new Error('Ungültiger Treiber'); o.progid = req.progid; }
    if (req.op !== 'choose' && !o.progid) throw new Error('Ungültiger Treiber');
  }
  if (['get', 'set', 'call', 'image', 'release'].includes(req.op)) {
    if (!handles.has(req.h)) throw new Error('Unbekanntes Gerät');
    o.h = req.h;
  }
  if (['get', 'set', 'call'].includes(req.op)) { if (!str(req.member, /^[A-Za-z]{2,40}$/)) throw new Error('Ungültiger Befehl'); o.member = req.member; }
  if (req.op === 'set') { if (!isVal(req.value)) throw new Error('Ungültiger Wert'); o.value = req.value; }
  if (req.op === 'call') { const a = req.args || []; if (!Array.isArray(a) || a.length > 4 || !a.every(isVal)) throw new Error('Ungültige Argumente'); o.args = a; }
  const t = +req.timeout;
  o.timeout = req.op === 'choose' || req.op === 'setup' ? 30 * 60000 : req.op === 'image' ? 300000 : Number.isFinite(t) ? Math.min(300000, Math.max(1000, t)) : 15000;
  return o;
}

async function request(req) {
  const r = check(req), { timeout } = r; delete r.timeout;
  switch (r.op) {
    case 'ping': return host(64).request(r, timeout);
    case 'list': return host(64).request(r, timeout);
    case 'choose': return host(64).request(r, timeout);
    case 'setup': try { return await host(64).request(r, timeout); } catch (e) { if (e.hr === CLASS_NOT_REG && exe(32)) return host(32).request(r, timeout); throw e; }
    case 'create': {
      let bits = 64, h;
      try { h = await host(64).request(r, timeout); } catch (e) { if (e.hr !== CLASS_NOT_REG || !exe(32)) throw e; bits = 32; h = await host(32).request(r, timeout); }
      // Hilfsprozess merken: Nach einem Absturz vergibt der neue Prozess dieselben Nummern für andere Geräte
      const id = nextHandle++; handles.set(id, { p: host(bits), h }); return { h: id, bits };
    }
    case 'release': { const d = handles.get(r.h); handles.delete(r.h); return d.p.request({ ...r, h: d.h }, timeout).catch(() => true); }
    case 'image': {
      const d = handles.get(r.h), o = await d.p.request({ ...r, h: d.h }, timeout);
      // nur Dateien aus dem eigenen Temp-Ordner lesen und danach löschen
      const f = o && typeof o.file === 'string' ? path.resolve(o.file) : '';
      if (!f || !sameDir(path.dirname(f), IMG_DIR()) || !/^img-[0-9a-f]{32}\.bin$/.test(path.basename(f))) throw new Error('Ungültige Bilddatei');
      try { const buf = await fs.promises.readFile(f); if (buf.length > 2.5e9) throw new Error('Bild zu groß'); return new Uint8Array(buf.buffer, buf.byteOffset, buf.length); }
      finally { fs.promises.unlink(f).catch(() => {}); }
    }
    default: { const d = handles.get(r.h); return d.p.request({ ...r, h: d.h }, timeout); }
  }
}
function shutdown() { for (const k of Object.keys(hosts)) { if (hosts[k]) hosts[k].close(); delete hosts[k]; } handles.clear(); }

// Für das Fenster: Antwort als { ok, value } bzw. { ok: false, error, number } – über IPC ginge die Fehlernummer sonst verloren
async function call(req) {
  if (!available()) return { ok: false, error: 'ASCOM-Treiber gibt es nur im Windows-Programm', number: 0x500 };
  try { return { ok: true, value: await request(req) }; }
  catch (e) { return { ok: false, error: String((e && e.message) || e).slice(0, 500), number: (e && e.number) | 0 }; }
}
module.exports = { request, call, available, shutdown, check, _setCommand: c => { shutdown(); command = c; } };
