# Content-Security-Policy des Desktop-Programms: Die App wird mit genau der Richtlinie aus desktop/main.js ausgeliefert
# (lokaler Server) und muss damit vollständig funktionieren – Schriften, Prozesse, Web-Worker (KI, TGV, Skripte),
# Rechen-Thread (Prozesse im blob:-Worker), Echtzeitvorschau, Export und Startfenster. Jede Meldung „Refused …“/„Content Security Policy“ ist ein Fehler.
import asyncio, http.server, json, os, re, sys, threading
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DIST = os.path.join(ROOT, 'dist')
main_js = open(os.path.join(ROOT, 'desktop', 'main.js'), encoding='utf-8').read()
m = re.search(r"const CSP = \[(.*?)\]\.join\('; '\)", main_js, re.S)
CSP = '; '.join(re.findall(r'"([^"]+)"', m.group(1)))
assert "default-src 'none'" in CSP and 'frame-ancestors' in CSP, CSP


class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=DIST, **k)
    def end_headers(self):
        if self.path.split('?')[0].endswith(('.html', '/')): self.send_header('Content-Security-Policy', CSP)
        super().end_headers()
    def log_message(self, *a): pass


async def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); port = srv.server_address[1]
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{port}/'
    async with async_playwright() as p:
        b = await launch(p); pg = await b.new_page(viewport={'width': 1400, 'height': 900}); csp, errs = [], []
        pg.on('console', lambda m: csp.append(m.text) if re.search(r'Refused|Content Security Policy', m.text) else None)
        pg.on('pageerror', lambda e: errs.append(str(e)))
        # Startfenster
        await pg.goto(base + 'splash.html?standalone=1&v=1'); await pg.wait_for_timeout(800)
        res = {'Startfenster': await pg.evaluate('() => document.body.children.length > 0')}
        # Hauptprogramm
        await pg.goto(base + 'index.html')
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        res['CSP-Header aktiv'] = await pg.evaluate("async () => (await fetch(location.href)).headers.get('content-security-policy') !== null")
        res['Schriften'] = await pg.evaluate("async () => Promise.all(['Sidera Sans', 'Sidera Mono', 'Sidera Serif'].map(async f => { const r = await document.fonts.load('12px \"' + f + '\"').catch(() => []); return r.length > 0 && r.every(x => x.status === 'loaded'); }))")
        await pg.evaluate('newSynthImage()'); await pg.wait_for_function('() => App.views.size >= 1 && !App.busy', timeout=60000)
        res['Prozesse'] = await pg.evaluate(r'''async () => {
          const out = {};
          for (const [id, p] of [['ArcsinhStretch', {}], ['TGVDenoise', {}], ['Lenis', {}], ['Caelum', {}]]) {
            const nerr = App.logs.filter(l => l.level === 'err').length;
            const r = await runProcess(id, { ...procDefaults(id), ...p });
            const e = App.logs.filter(l => l.level === 'err').slice(nerr).map(l => l.msg);
            out[id] = !!r && !e.length ? 'ok' : e.join(' | ') || 'fehlgeschlagen';
          }
          return out;
        }''')
        await pg.evaluate("() => openProcess('RawDevelop')"); await pg.wait_for_timeout(300)
        await pg.evaluate("() => { const d = App.dialogs.get('RawDevelop'); d.rtBox.checked = true; d.toggleRT(true); d.change('exposure', 0.3); d.change('clarity', 20); }")
        await pg.wait_for_timeout(1500)
        res['Echtzeitvorschau'] = await pg.evaluate("() => !!(activeView().rt && activeView().rt.canvas)")
        # Rechen-Thread (Kern aus <script id="sidera-core"> als blob:-Worker): die Prozesse oben liefen dort, nicht im Hauptthread
        res['Rechen-Thread'] = await pg.evaluate("() => ({ broken: Compute.broken, worker: Compute.stats.worker, fallback: Compute.stats.fallback.slice(0, 3) })")
        await pg.evaluate("() => App.dialogs.get('RawDevelop').close && App.dialogs.get('RawDevelop').close()")
        res['Skript-Worker'] = await pg.evaluate(r'''() => new Promise(res => { const lines = []; runScript('console.log("hallo aus dem Skript")', (t, l) => { lines.push(t); if (/Fertig|Fehler|nicht gestartet/.test(t)) res(lines.join(' / ')); }); setTimeout(() => res(lines.join(' / ') + ' (Zeitüberschreitung)'), 8000); })''')
        res['Export PNG/TIFF/FITS'] = await pg.evaluate(r'''async () => { const v = activeView(); const png = await writePNG(v.img, 16), tif = writeTIFF(v.img, 16), fit = writeFITS(v.img);
          const blobUrl = URL.createObjectURL(new Blob([png], { type: 'image/png' }));
          const ok = await new Promise(r => { const im = new Image(); im.onload = () => r(im.width === v.img.w); im.onerror = () => r(false); im.src = blobUrl; });
          return ok && tif.length > 1000 && fit.length > 1000; }''')
        res['Zwischenablage/Canvas'] = await pg.evaluate("() => { const c = document.createElement('canvas'); c.width = c.height = 8; return c.toDataURL().startsWith('data:image/png'); }")
        # Fehlermeldung eines Skripts nennt die richtige Zeile (nicht den Port der Blob-Adresse)
        res['Skript-Fehlerzeile'] = await pg.evaluate(r'''() => new Promise(res => { runScript('const a = 1;\nconst b = 2;\nnichtDa();', (t, l) => { if (l === 'err') res(t); }); setTimeout(() => res('keine Meldung'), 8000); })''')
        await pg.screenshot(path=os.path.join(ROOT, 'test', 'out', 'csp_ui.png'))
        print(json.dumps(res, ensure_ascii=False, indent=0))
        ok = (res['Startfenster'] and res['CSP-Header aktiv'] and all(res['Schriften']) and all(v == 'ok' for v in res['Prozesse'].values())
              and res['Echtzeitvorschau'] and not res['Rechen-Thread']['broken'] and res['Rechen-Thread']['worker'] >= 4 and not res['Rechen-Thread']['fallback'] and 'hallo aus dem Skript' in res['Skript-Worker'] and 'Fertig' in res['Skript-Worker'] and '(Zeile 3)' in res['Skript-Fehlerzeile']
              and res['Export PNG/TIFF/FITS'] and res['Zwischenablage/Canvas'] and not csp and not errs)
        print('CSP-Verstöße:', csp[:5] or 'keine'); print('Seitenfehler:', errs[:5] or 'keine')
        print('Ergebnis:', 'OK' if ok else 'FEHLER')
        await b.close(); srv.shutdown()
        sys.exit(0 if ok else 1)
asyncio.run(main())
