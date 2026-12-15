# Stellarium über die echte Desktop-Brücke (desktop/stellarium_bridge.js via test/ui/driver_relay.js): Teleskop-Server
# einschalten, ein Python-Client spielt Stellarium (binäres Protokoll: Positionsmeldungen lesen, GoTo senden), die App
# übernimmt das Ziel und schwenkt die Simulator-Montierung; Fernsteuerung (Remote Control) ohne CORS über die Brücke.
import asyncio, json, os, re, socket, struct, subprocess, sys, time, http.server, threading
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUT, exist_ok=True)

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(self, *a): pass

# Remote-Control-Attrappe OHNE CORS (im Browser nicht erreichbar, über die Brücke schon)
SEEN = []
class S(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        SEEN.append(('GET', self.path))
        b = json.dumps({'raJ2000': 83.8221, 'decJ2000': -5.3911, 'name': 'M42', 'localized-name': 'Orion Nebula'}).encode()
        self.send_response(200); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(b)
    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0)); SEEN.append(('POST', self.path, self.rfile.read(n).decode()))
        self.send_response(200); self.end_headers(); self.wfile.write(b'ok')

FAKE = """(() => {
  const R = 'http://127.0.0.1:%d';
  const post = (p, o) => fetch(R + p, { method: 'POST', body: JSON.stringify(o) }).then(async r => { const j = await r.json(); if (r.status !== 200) throw new Error(j.error); return j; });
  const subs = new Set(); let pumping = false;
  const pump = async () => { if (pumping) return; pumping = true;
    while (subs.size) { try { const ev = await fetch(R + '/stel/events').then(r => r.json()); for (const m of ev) for (const f of [...subs]) f(m); } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
    pumping = false; };
  window.SideraDesktop = { platform: 'linux', startup: () => {}, version: async () => 'test',
    stellarium: async req => { const j = await post('/stel/http', req); const s = atob(j.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return { status: j.status, contentType: j.contentType, body: u }; },
    stelServer: (on, port) => post('/stel/server', { on, port }),
    stelPos: (ra, dec) => post('/stel/pos', { ra, dec }).then(j => j.n),
    onStel: cb => { subs.add(cb); pump(); return () => subs.delete(cb); } };
})();"""

fails = []
def ok(c, m):
    print(('  ✓ ' if c else '  ✗ ') + m)
    if not c: fails.append(m)

def read_pos(sock, timeout=8):
    """letzte vollständige Positionsmeldung (24 Byte) innerhalb von timeout Sekunden"""
    sock.settimeout(0.3); buf = b''; last = None; t0 = time.time()
    while time.time() - t0 < timeout:
        try: d = sock.recv(4096)
        except socket.timeout: d = b''
        if d: buf += d
        while len(buf) >= 24:
            ln, ty = struct.unpack_from('<HH', buf, 0)
            if ln == 24 and ty == 0:
                _, ra, dec, st = struct.unpack_from('<qIii', buf, 4); last = (ra / 2**32 * 360, dec / 2**30 * 90)
            buf = buf[ln:]
        if last and not d: return last
    return last

async def main():
    relay = subprocess.Popen(['node', os.path.join(ROOT, 'test', 'ui', 'driver_relay.js')], stdout=subprocess.PIPE, text=True)
    rport = int(re.search(r'Port (\d+)', relay.stdout.readline()).group(1))
    sim = subprocess.Popen(['node', os.path.join(ROOT, 'tools', 'alpaca_sim.js'), '--port', '0', '--speed', '20', '--width', '320', '--height', '240', '--discovery-port', '0', '--seed', '3'], stdout=subprocess.PIPE, text=True)
    aport = int(re.search(r'Port (\d+)', sim.stdout.readline()).group(1))
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    rc = http.server.ThreadingHTTPServer(('127.0.0.1', 0), S); threading.Thread(target=rc.serve_forever, daemon=True).start()
    tport = 19000 + os.getpid() % 900
    errs = []; D = "document.querySelector('#capturePanel')"
    try:
        async with async_playwright() as p:
            b = await launch(p); pg = await b.new_page(viewport={'width': 1440, 'height': 900})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script(FAKE % rport)
            await pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html?nosplash')
            await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
            await pg.evaluate("doAction('capture')"); await pg.wait_for_timeout(200)
            # Alpaca-Simulator (Montierung) – im Test per fetch, da die Attrappe nur Stellarium nachbildet
            await pg.evaluate(f"() => {{ CAP.dlg.show('dev'); const a = {D}.querySelector('.cap-addr'); a.value = '127.0.0.1:{aport}'; }}")
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Geräte abrufen').click()")
            await pg.wait_for_function(f"() => {D}.querySelectorAll('.cap-devlist select').length === 4", timeout=10000)
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Verbinden').click()")
            await pg.wait_for_function(f"() => /4 Geräte verbunden/.test({D}.querySelector('.cap-status').textContent)", timeout=15000)
            await pg.evaluate("CAP.dlg.show('sky')"); await pg.wait_for_timeout(200)
            ok(await pg.evaluate("() => !!SKY.stel.ui && !!CAP.dlg.panes.sky.querySelector('details')"), 'Desktop: Teleskop-Server-Schalter und Anleitung sichtbar')
            # Teleskop-Server einschalten
            await pg.evaluate(f"() => {{ const pi = [...CAP.dlg.panes.sky.querySelectorAll('input[type=number]')].find(i => i.getAttribute('aria-label') === 'Port'); pi.value = '{tport}'; pi.dispatchEvent(new Event('change')); }}")
            await pg.evaluate("() => { SKY.stel.ui.on.checked = true; SKY.stel.ui.on.dispatchEvent(new Event('change')); }")
            await pg.wait_for_function("() => SKY.stel.on", timeout=8000)
            ok(await pg.evaluate("() => SKY.stel.ui.st.textContent") == 'wartet auf Stellarium', 'Server läuft, wartet auf Stellarium')
            st = socket.create_connection(('127.0.0.1', tport), timeout=5)
            await pg.wait_for_function("() => SKY.stel.ui.st.textContent === 'Stellarium verbunden'", timeout=8000)
            ok(True, 'Stellarium (Python-Client) verbunden, Anzeige aktualisiert')
            pos = read_pos(st)
            mount = await pg.evaluate("() => SKY.mount")
            ok(pos and mount and abs(pos[0] - mount[0]) < 0.01 and abs(pos[1] - mount[1]) < 0.01, f'Position der Montierung kommt in Stellarium an: {pos}')
            # GoTo aus Stellarium auf M31 → Ziel übernommen, Montierung schwenkt
            ra, dec = 10.6847, 41.2690
            st.sendall(struct.pack('<HHqIi', 20, 0, int(time.time() * 1e6), int(round(ra / 360 * 2**32)) & 0xffffffff, int(round(dec / 90 * 2**30))))
            await pg.wait_for_function("() => /GoTo aus Stellarium/.test(CAP.dlg.logEl.textContent)", timeout=8000)
            ok('M31' in await pg.evaluate("() => SKY.ui.tName.textContent"), 'Ziel aus dem Stellarium-GoTo: ' + await pg.evaluate("() => SKY.ui.tName.textContent"))
            await pg.wait_for_function("() => !CAP.busy && /Ziel erreicht/.test(CAP.dlg.logEl.textContent)", timeout=60000)
            await pg.wait_for_function(f"() => SKY.mount && skySep(SKY.mount[0], SKY.mount[1], {ra}, {dec}) < 0.01", timeout=8000)
            pos = read_pos(st, 5)
            ok(pos and abs(pos[0] - ra) < 0.01 and abs(pos[1] - dec) < 0.01, f'Montierung geschwenkt, Stellarium sieht die neue Position: {pos}')
            # GoTo nicht ausführen, wenn abgeschaltet
            await pg.evaluate("() => { SKY.stel.ui.doGoto.checked = false; SKY.stel.ui.doGoto.dispatchEvent(new Event('change')); }")
            n0 = await pg.evaluate("() => (CAP.dlg.logEl.textContent.match(/Schwenke nach/g) || []).length")
            st.sendall(struct.pack('<HHqIi', 20, 0, 0, int(round(83.82 / 360 * 2**32)), int(round(-5.39 / 90 * 2**30))))
            await pg.wait_for_function("() => /M42/.test(SKY.ui.tName.textContent)", timeout=8000); await pg.wait_for_timeout(800)
            n1 = await pg.evaluate("() => (CAP.dlg.logEl.textContent.match(/Schwenke nach/g) || []).length")
            ok(n1 == n0, 'GoTo-Ausführung abgeschaltet: nur Ziel übernommen, Montierung bleibt')
            # Remote Control über die Brücke (Server ohne CORS)
            await pg.evaluate(f"() => store.set('skyStelAddr', '127.0.0.1:{rc.server_address[1]}')")
            await pg.evaluate(f"() => skySetTarget(skySearch('M31')[0], true)")
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Auswahl aus Stellarium').click()")
            await pg.wait_for_function("() => /Ziel aus Stellarium/.test(CAP.dlg.logEl.textContent)", timeout=8000)
            ok('M42' in await pg.evaluate("() => SKY.ui.tName.textContent") and SEEN and SEEN[0] == ('GET', '/api/objects/info?format=json'), 'Auswahl aus Stellarium über die Brücke')
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'In Stellarium zeigen').click()")
            await pg.wait_for_function("() => /Stellarium ausgerichtet/.test(CAP.dlg.logEl.textContent)", timeout=8000)
            ok(SEEN[-1] == ('POST', '/api/main/focus', 'target=M42'), 'In Stellarium zeigen über die Brücke: ' + str(SEEN[-1]))
            # Server aus
            await pg.evaluate("() => { SKY.stel.ui.on.checked = false; SKY.stel.ui.on.dispatchEvent(new Event('change')); }")
            await pg.wait_for_function("() => !SKY.stel.on && SKY.stel.ui.st.textContent === 'aus'", timeout=8000)
            st.settimeout(3)
            try: closed = st.recv(10) == b''
            except Exception: closed = True
            ok(closed, 'Server aus: Verbindung zu Stellarium getrennt')
            st.close()
            await pg.screenshot(path=os.path.join(OUT, 'sky_stellarium.png'))
            await b.close()
    finally:
        relay.terminate(); sim.kill(); srv.shutdown(); rc.shutdown()
    ok(not errs, 'keine Skriptfehler' + (': ' + '; '.join(errs[:3]) if errs else ''))
    print('\n' + (f'{len(fails)} Fehler' if fails else 'Stellarium (Desktop-Brücke): alle Tests bestanden'))
    sys.exit(1 if fails else 0)

asyncio.run(main())
