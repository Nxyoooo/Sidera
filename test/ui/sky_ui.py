# Himmel-Reiter der Aufnahme gegen den Alpaca-Simulator: Karte statt Bildfläche, Suche, Ziel mit Höhe, Bildfeld von den
# Geräten, Rahmen ziehen/drehen, Mosaik mit GoTo je Feld, Klick wählt Objekt, Teleskop-Markierung, Standort von der
# Montierung, Mosaik aufnehmen, Stellarium (Attrappe des Remote-Control-Servers mit CORS), Themen und Sprachen
import asyncio, json, os, re, subprocess, sys, http.server, threading
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUT, exist_ok=True)

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(self, *a): pass

# nachgebautes Stellarium-Plugin „Remote Control“ (mit CORS wie bei eingeschalteter Option)
STEL = {'focus': []}
class S(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def cors(self):
        self.send_header('Access-Control-Allow-Origin', '*'); self.send_header('Access-Control-Allow-Headers', 'Content-Type')
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()
    def do_GET(self):
        if self.path.startswith('/api/objects/info'):
            b = json.dumps({'raJ2000': 201.365, 'decJ2000': -43.019, 'name': 'NGC 5128', 'localized-name': 'Centaurus A'}).encode()
            self.send_response(200); self.cors(); self.send_header('Content-Type', 'application/json'); self.end_headers(); self.wfile.write(b)
        else: self.send_response(404); self.cors(); self.end_headers()
    def do_POST(self):
        n = int(self.headers.get('Content-Length', 0)); STEL['focus'].append(self.rfile.read(n).decode())
        self.send_response(200); self.cors(); self.end_headers(); self.wfile.write(b'ok')

fails = []
def ok(c, m):
    print(('  ✓ ' if c else '  ✗ ') + m)
    if not c: fails.append(m)

async def main():
    sim = subprocess.Popen(['node', os.path.join(ROOT, 'tools', 'alpaca_sim.js'), '--port', '0', '--speed', '20', '--width', '640', '--height', '480', '--discovery-port', '0', '--seed', '5'], stdout=subprocess.PIPE, text=True)
    port = int(re.search(r'Port (\d+)', sim.stdout.readline()).group(1))
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    stel = http.server.ThreadingHTTPServer(('127.0.0.1', 0), S); threading.Thread(target=stel.serve_forever, daemon=True).start()
    errs = []
    try:
        async with async_playwright() as p:
            b = await launch(p); pg = await b.new_page(viewport={'width': 1440, 'height': 900})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html?nosplash')
            await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
            await pg.evaluate("doAction('capture')"); await pg.wait_for_timeout(200)
            D = "document.querySelector('#capturePanel')"
            # Geräte verbinden
            await pg.evaluate(f"() => {{ const a = {D}.querySelector('.cap-addr'); a.value = '127.0.0.1:{port}'; }}")
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Geräte abrufen').click()")
            await pg.wait_for_function(f"() => {D}.querySelectorAll('.cap-devlist select').length === 4", timeout=10000)
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Verbinden').click()")
            await pg.wait_for_function(f"() => /4 Geräte verbunden/.test({D}.querySelector('.cap-status').textContent)", timeout=15000)
            # Himmel-Reiter: Karte ersetzt die Bildfläche
            await pg.evaluate("CAP.dlg.show('sky')"); await pg.wait_for_timeout(300)
            vis = await pg.evaluate("() => { const m = document.querySelector('#skymap'); const r = m.getBoundingClientRect(); return [getComputedStyle(m).display, r.width > 300 && r.height > 300, document.querySelector('#app').classList.contains('sky-on')]; }")
            ok(vis[0] == 'block' and vis[1] and vis[2], 'Karte sichtbar im Reiter „Himmel“')
            # Standort aus der Montierung (Simulator meldet lat/lon)
            await pg.wait_for_function("() => /Standort von der Montierung/.test(CAP.dlg.logEl.textContent)", timeout=10000)
            site = await pg.evaluate("() => skyGet('site')")
            ok(abs(site['lat']) > 0, f"Standort von der Montierung: {site['lat']} {site['lon']}")
            # Suche
            await pg.evaluate("() => { const q = SKY.ui.q; q.value = 'M 31'; q.dispatchEvent(new Event('input')); }")
            hits = await pg.evaluate("() => [...SKY.ui.res.querySelectorAll('.sky-hit')].map(b => b.textContent)")
            ok(len(hits) >= 1 and 'M31' in hits[0], 'Suche „M 31“: ' + (hits[0] if hits else '–'))
            await pg.evaluate("() => SKY.ui.res.querySelector('.sky-hit').click()"); await pg.wait_for_timeout(200)
            card = await pg.evaluate("() => [SKY.ui.tName.textContent, SKY.ui.tSub.textContent, SKY.ui.tPos.textContent, SKY.ui.tAlt.textContent]")
            ok('Andromeda' in card[0] and 'Galaxie' in card[1] and '00h 42m' in card[2] and 'Kulmination' in card[3], 'Infokarte: ' + ' | '.join(card))
            fr = await pg.evaluate("() => skyGet('frame')")
            ok(abs(fr['ra'] - 10.685) < 0.01 and abs(fr['dec'] - 41.269) < 0.01, 'Rahmen auf M31')
            # Bildfeld von den Geräten
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Von den Geräten').click()"); await pg.wait_for_timeout(100)
            cam = await pg.evaluate("() => [skyGet('cam'), SKY.ui.fovTxt.textContent, CAP.info.camera, CAP.info.mount && CAP.info.mount.focal]")
            ok(cam[0]['w'] == cam[2]['w'] and cam[0]['h'] == cam[2]['h'] and 'Bildfeld' in cam[1], 'Bildfeld von den Geräten: ' + cam[1])
            # feste Optik für reproduzierbare Bilder: 400 mm, 3,76 µm, 6248×4176, Mosaik 2×2 mit 20 %, Drehung 30°
            await pg.evaluate("""() => { const U = SKY.ui; U.focal.value = '400'; U.pix.value = '3.76'; U.sw.value = '6248'; U.sh.value = '4176'; U.focal.dispatchEvent(new Event('change'));
              U.cols.value = '2'; U.rows.value = '2'; U.ov.value = '20'; U.rot.value = '30'; U.rot.dispatchEvent(new Event('change')); }""")
            await pg.evaluate("() => skyCenterOn({ ra: 10.685, dec: 41.269 }, 14)"); await pg.wait_for_timeout(200)
            pan = await pg.evaluate("() => [SKY.ui.panels.querySelectorAll('.sky-panel').length, SKY.ui.fovTxt.textContent]")
            ok(pan[0] == 4 and 'Mosaik' in pan[1], 'Mosaik 2×2: ' + pan[1])
            await pg.screenshot(path=os.path.join(OUT, 'sky_m31.png'))
            # Rahmen in der Karte ziehen
            box = await pg.evaluate("() => { const r = SKY.map.cv.getBoundingClientRect(); const f = skyGet('frame'); const d = Math.min(2, devicePixelRatio || 1); const [x, y] = skyProj(SKY.map.pr, f.ra, f.dec); return [r.left + x / d, r.top + y / d]; }")
            f0 = await pg.evaluate("() => skyGet('frame')")
            await pg.mouse.move(box[0] + 5, box[1] + 5); await pg.mouse.down(); await pg.mouse.move(box[0] + 85, box[1] + 45, steps=6); await pg.mouse.up()
            f1 = await pg.evaluate("() => skyGet('frame')")
            ok(f1['ra'] < f0['ra'] - 0.3 and f1['dec'] < f0['dec'] - 0.2, f"Rahmen gezogen: {f0['ra']:.2f}/{f0['dec']:.2f} → {f1['ra']:.2f}/{f1['dec']:.2f} (nach Westen/Süden)")
            # Karte ziehen (verschiebt nur die Ansicht)
            v0 = await pg.evaluate("() => ({...SKY.map.view})")
            r = await pg.evaluate("() => { const r = SKY.map.cv.getBoundingClientRect(); return [r.left + 40, r.top + r.height - 60]; }")
            await pg.mouse.move(r[0], r[1]); await pg.mouse.down(); await pg.mouse.move(r[0] + 120, r[1], steps=5); await pg.mouse.up()
            v1 = await pg.evaluate("() => ({...SKY.map.view})"); f2 = await pg.evaluate("() => skyGet('frame')")
            ok(v1['ra'] > v0['ra'] and abs(f2['ra'] - f1['ra']) < 1e-9, 'Karte verschoben, Rahmen bleibt')
            # Mausrad zoomt
            await pg.mouse.move(r[0] + 200, r[1] - 200); await pg.mouse.wheel(0, -400); await pg.wait_for_timeout(100)
            v2 = await pg.evaluate("() => SKY.map.view.fov")
            ok(v2 < v1['fov'], f"Zoom mit dem Mausrad: {v1['fov']:.1f}° → {v2:.1f}°")
            # Klick auf M32 wählt das Objekt
            await pg.evaluate("() => skyCenterOn({ ra: 10.685, dec: 41.269 }, 6)"); await pg.wait_for_timeout(100)
            pos = await pg.evaluate("() => { const o = skyCatalog().index.get('M32'); const r = SKY.map.cv.getBoundingClientRect(); const d = Math.min(2, devicePixelRatio || 1); const [x, y] = skyProj(SKY.map.pr, o.ra, o.dec); return [r.left + x / d, r.top + y / d]; }")
            # Rahmen weg vom Klickpunkt, damit der Klick nicht als Rahmen-Ziehen zählt
            await pg.evaluate("() => skySetFrame({ ra: 30, dec: 60 })")
            await pg.mouse.click(pos[0] + 2, pos[1] + 1); await pg.wait_for_timeout(150)
            ok('M32' in await pg.evaluate("() => SKY.ui.tName.textContent"), 'Klick wählt M32: ' + await pg.evaluate("() => SKY.ui.tName.textContent"))
            # Doppelklick setzt die Bildmitte
            await pg.mouse.dblclick(pos[0], pos[1]); await pg.wait_for_timeout(150)
            f3 = await pg.evaluate("() => skyGet('frame')")
            ok(abs(f3['ra'] - 10.674) < 0.05 and abs(f3['dec'] - 40.865) < 0.05, f"Doppelklick setzt Bildmitte: {f3['ra']:.3f} {f3['dec']:.3f}")
            # GoTo auf ein Mosaikfeld und Teleskop-Markierung
            await pg.evaluate("() => { const U = SKY.ui; U.cols.value = '2'; U.rows.value = '1'; U.rot.value = '0'; U.rot.dispatchEvent(new Event('change')); skySetTarget(skySearch('M31')[0], true); }")
            await pg.wait_for_timeout(100)
            await pg.evaluate("() => SKY.ui.panels.querySelectorAll('.sky-panel button')[1].click()")
            await pg.wait_for_function("() => !CAP.busy && /Ziel erreicht/.test(CAP.dlg.logEl.textContent)", timeout=60000)
            P2 = "skyMosaic(skyGet('frame').ra, skyGet('frame').dec, skyFovNow(), 0, 2, 1, skyGet('frame').overlap / 100)[1]"
            await pg.wait_for_function(f"() => SKY.mount && skySep(SKY.mount[0], SKY.mount[1], {P2}.ra, {P2}.dec) < 0.01", timeout=8000)
            tel = await pg.evaluate(f"() => [SKY.mount, {P2}, skySep(SKY.mount[0], SKY.mount[1], {P2}.ra, {P2}.dec)]")
            ok(tel[2] < 0.01 and tel[1]['ra'] < 10.685, f"GoTo Feld 2 (westlich): Montierung bei {tel[0][0]:.3f}/{tel[0][1]:.3f}, Feld {tel[1]['ra']:.3f}/{tel[1]['dec']:.3f}")
            await pg.evaluate("() => skyCenterOn({ ra: 10.685, dec: 41.269 }, 12)"); await pg.wait_for_timeout(200)
            await pg.screenshot(path=os.path.join(OUT, 'sky_m31_goto.png'))
            await pg.evaluate("() => skySetTarget(skySearch('M42')[0], true)")
            # Mosaik aufnehmen: 2 Felder × 1 Bild, ohne Ordner → Fenster mit Feldnamen
            nv0 = await pg.evaluate("() => App.views.size")
            await pg.evaluate("""() => { store.set('capSeq', [{ type: 'Light', filter: 0, exposure: 0.3, count: 1, bin: 2 }]); store.set('capDitherEvery', 0); store.set('capSettle', 0); store.set('capObj', 'M42');
              const p = CAP.dlg.panes.seq; p.innerHTML = ''; buildCapSequence(p); document.querySelector('.sky-mosrun').click(); }""")
            await pg.wait_for_function("() => !CAP.busy && /Mosaik fertig|Fehler/.test(CAP.dlg.logEl.textContent)", timeout=120000)
            mos = await pg.evaluate(f"() => [App.views.size - {nv0}, [...App.views.keys()].slice(-2), CAP.dlg.logEl.textContent.includes('Mosaik fertig')]")
            ok(mos[0] >= 2 and mos[2] and any('M42_P1_' in k for k in mos[1]) and any('M42_P2_' in k for k in mos[1]), f"Mosaik aufgenommen ({mos[0]} neue Fenster): {mos[1]}" + ('' if mos[2] else ' · Log: ' + await pg.evaluate("() => CAP.dlg.logEl.textContent.slice(0, 600)")))
            await pg.evaluate("CAP.dlg.show('sky')"); await pg.wait_for_timeout(200)
            # Stellarium (Browser: fetch mit CORS)
            await pg.evaluate(f"() => {{ store.set('skyStelAddr', '127.0.0.1:{stel.server_address[1]}'); }}")
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Auswahl aus Stellarium').click()")
            await pg.wait_for_function("() => /Ziel aus Stellarium/.test(CAP.dlg.logEl.textContent)", timeout=8000)
            st = await pg.evaluate("() => [SKY.ui.tName.textContent, skyGet('frame').ra]")
            ok('5128' in st[0] and abs(st[1] - 201.365) < 0.01, 'Ziel aus Stellarium: ' + st[0])
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'In Stellarium zeigen').click()")
            await pg.wait_for_function("() => /Stellarium ausgerichtet/.test(CAP.dlg.logEl.textContent)", timeout=8000)
            ok(STEL['focus'] and STEL['focus'][-1] == 'target=NGC%205128', 'In Stellarium zeigen: ' + (STEL['focus'][-1] if STEL['focus'] else '–'))
            # anderer Reiter → Bildfläche zurück
            await pg.evaluate("CAP.dlg.show('cam')"); await pg.wait_for_timeout(100)
            ok(await pg.evaluate("() => getComputedStyle(document.querySelector('#skymap')).display") == 'none', 'anderer Reiter: Bildfläche statt Karte')
            await pg.evaluate("doAction('edit')") if await pg.evaluate("() => typeof ACTIONS !== 'undefined' && !!ACTIONS.edit") else await pg.evaluate("setAppMode('edit')")
            ok(await pg.evaluate("() => getComputedStyle(document.querySelector('#skymap')).display") == 'none', 'Bearbeitung: keine Karte')
            await pg.evaluate("setAppMode('capture')"); await pg.evaluate("CAP.dlg.show('sky')"); await pg.wait_for_timeout(200)
            # Themen und Rotlicht
            for th in ['dark', 'light']:
                await pg.evaluate(f"() => {{ App.settings.theme = '{th}'; applyTheme(); }}"); await pg.wait_for_timeout(150)
                await pg.screenshot(path=os.path.join(OUT, f'sky_theme_{th}.png'))
            await pg.evaluate("setNightMode(true)"); await pg.wait_for_timeout(150); await pg.screenshot(path=os.path.join(OUT, 'sky_rotlicht.png')); await pg.evaluate("setNightMode(false)")
            # Sprachen: Texte übersetzt, Objektnamen in der Sprache
            for lang, word in [('en', 'Andromeda Galaxy'), ('ru', 'Галактика Андромеды')]:
                await pg.evaluate(f"setLanguage('{lang}')"); await pg.evaluate("() => skySetTarget(skySearch('M31')[0], true)"); await pg.wait_for_timeout(300)
                txt = await pg.evaluate("() => SKY.ui.tName.textContent + ' | ' + SKY.ui.tAlt.textContent + ' | ' + CAP.dlg.panes.sky.querySelector('h4').textContent")
                ok(word in txt and 'Kulmination' not in txt and 'Bildfeld' not in txt, f'{lang}: {txt}')
                # keine deutschen Schlüssel mehr in Reiter und Karte (Texte und title/placeholder/aria-label)
                left = await pg.evaluate('''() => { const bad = new Set(), K = i18nKeys(), roots = [CAP.dlg.panes.sky, document.querySelector('#skymap'), document.querySelector('.cap-tabs')];
                  for (const r of roots) { r.querySelectorAll('details').forEach(d => d.open = true);
                    const w = document.createTreeWalker(r, 4); let n; while ((n = w.nextNode())) { const v = n.nodeValue.trim(); if (v && !n.parentElement.closest('[data-noi18n]') && K.has(v) && i18nLookup(v) !== v) bad.add(v); }
                    r.querySelectorAll('[title],[placeholder],[aria-label]').forEach(e => { for (const a of ['title', 'placeholder', 'aria-label']) { const v = (e.getAttribute(a) || '').trim(); if (v && K.has(v) && i18nLookup(v) !== v) bad.add(a + ': ' + v); } }); }
                  return [...bad]; }''')
                ok(not left, f'{lang}: alles übersetzt' + (': ' + '; '.join(left[:6]) if left else ''))
                await pg.screenshot(path=os.path.join(OUT, f'sky_{lang}.png'))
            await pg.evaluate("setLanguage('de')")
            # mobil: Panel als Schublade, Karte füllt die Bildfläche
            await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(300)
            mob = await pg.evaluate("() => { const r = document.querySelector('#skymap').getBoundingClientRect(); return [r.width, r.height]; }")
            ok(mob[0] > 300 and mob[1] > 400, f'mobil: Karte {mob[0]:.0f}×{mob[1]:.0f}')
            await pg.screenshot(path=os.path.join(OUT, 'sky_mobile.png'))
            await b.close()
    finally:
        sim.kill(); srv.shutdown(); stel.shutdown()
    ok(not errs, 'keine Skriptfehler' + (': ' + '; '.join(errs[:3]) if errs else ''))
    print('\n' + (f'{len(fails)} Fehler' if fails else 'Himmel: alle Tests bestanden'))
    sys.exit(1 if fails else 0)

asyncio.run(main())
