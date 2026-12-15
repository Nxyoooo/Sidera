// =====================================================================
//  ASCOM-Treiber (Windows) über die Brücke des Desktop-Programms – Geräte-Adapter ohne DOM
//  Gleiche Schnittstelle wie AlpacaDevice/IndiDevice: get/put mit Alpaca-Namen, connect, imageArray.
//  Transport: async t({ op, h, member, value, args, timeout }) → Wert; Fehler als { message, number }
// =====================================================================
// Alpaca-„put“-Namen, die in ASCOM Methoden sind (mit der Reihenfolge ihrer Argumente)
const ASCOM_METHODS = {
  startexposure: ['StartExposure', ['Duration', 'Light']], abortexposure: ['AbortExposure', []], stopexposure: ['StopExposure', []],
  move: ['Move', ['Position']], halt: ['Halt', []], findhome: ['FindHome', []],
  slewtocoordinatesasync: ['SlewToCoordinatesAsync', ['RightAscension', 'Declination']], synctocoordinates: ['SyncToCoordinates', ['RightAscension', 'Declination']],
  abortslew: ['AbortSlew', []], park: ['Park', []], unpark: ['Unpark', []], pulseguide: ['PulseGuide', ['Direction', 'Duration']], moveaxis: ['MoveAxis', ['Axis', 'Rate']]
};
class AscomDevice {
  constructor(transport, handle, type, name, progid) { this.t = transport; this.h = handle; this.type = type; this.name = name || progid; this.progid = progid; this.kind = 'ascom'; }
  async _do(req) {
    try { return await this.t({ ...req, h: this.h }); }
    catch (e) { throw e instanceof AlpacaError ? e : new AlpacaError(String(e && e.message || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, ''), (e && e.number) | 0); }
  }
  get(m) { return this._do({ op: 'get', member: m }); }
  async put(m, params = {}, timeout = 15000) {
    const meth = ASCOM_METHODS[m];
    if (meth) return this._do({ op: 'call', member: meth[0], args: meth[1].map(k => params[k]), timeout });
    const v = Object.values(params)[0];
    return this._do({ op: 'set', member: m, value: v, timeout });
  }
  async connect(on = true) { await this.put('connected', { Connected: on }, 60000); return this.get('connected'); }
  async imageArray(maxADU = 65535) { return alpacaDecodeImageBytes(await this._do({ op: 'image' }), maxADU); }
  release() { return this._do({ op: 'release' }).catch(() => {}); }
}
