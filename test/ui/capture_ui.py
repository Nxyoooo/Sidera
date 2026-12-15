# Aufnahme-Fenster gegen den Alpaca-Simulator: Geräte abrufen, verbinden, belichten, Autofokus, GoTo, Sequenz, Sprachen
import asyncio, json, os, re, subprocess, sys, http.server, threading
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUT, exist_ok=True)

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(self, *a): pass

async def main():
    sim = subprocess.Popen(['node', os.path.join(ROOT, 'tools', 'alpaca_sim.js'), '--port', '0', '--speed', '20', '--width', '640', '--height', '480', '--discovery-port', '0', '--seed', '5'], stdout=subprocess.PIPE, text=True)
    port = int(re.search(r'Port (\d+)', sim.stdout.readline()).group(1))
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    res, errs = {}, []
    try:
        async with async_playwright() as p:
            b = await launch(p); pg = await b.new_page(viewport={'width': 1440, 'height': 960})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html?nosplash')
            await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
            await pg.evaluate("doAction('capture')"); await pg.wait_for_timeout(200)
            D = "document.querySelector('#capturePanel')"
            await pg.evaluate(f"() => {{ const a = {D}.querySelector('.cap-addr'); a.value = '127.0.0.1:{port}'; }}")
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Geräte abrufen').click()")
            await pg.wait_for_function(f"() => {D}.querySelectorAll('.cap-devlist select').length === 4", timeout=10000)
            await pg.evaluate(f"() => [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Verbinden').click()")
            await pg.wait_for_function(f"() => /4 Geräte verbunden/.test({D}.querySelector('.cap-status').textContent)", timeout=15000)
            res['Status'] = await pg.evaluate(f"() => {D}.querySelector('.cap-status').textContent")
            res['Filter'] = await pg.evaluate(f"() => [...{D}.querySelectorAll('.cap-filter option')].map(o => o.textContent).join(',')")
            # Kamera: eine Aufnahme
            await pg.evaluate(f"() => {{ CAP.dlg.show('cam'); CAP.ui.exp.value = '1'; [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Aufnahme').click(); }}")
            await pg.wait_for_function("() => CAP.liveId && App.views.has(CAP.liveId) && !CAP.busy", timeout=30000)
            res['Aufnahme'] = await pg.evaluate("() => { const v = App.views.get(CAP.liveId); return v.img.w + '×' + v.img.h + ' · ' + CAP.ui.meas.textContent + ' · EXPTIME ' + (v.fits.find(c => c.k === 'EXPTIME') || {}).v; }")
            # Autofokus
            await pg.evaluate(f"() => {{ CAP.dlg.show('foc'); CAP.afUi.step.value = '1000'; CAP.afUi.npts.value = '9'; CAP.afUi.afExp.value = '0.5'; [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Autofokus starten').click(); }}")
            await pg.wait_for_function("() => !CAP.busy && /Bester Fokus|fehlgeschlagen/.test(CAP.afUi.res.textContent)", timeout=90000)
            res['Autofokus'] = await pg.evaluate("() => CAP.afUi.res.textContent")
            await pg.screenshot(path=os.path.join(OUT, 'capture_af.png'))
            # Montierung: GoTo
            await pg.evaluate(f"() => {{ CAP.dlg.show('mount'); const i = {D}.querySelectorAll('[data-pane=mount] input.inp'); i[0].value = '05:35:17'; i[1].value = '-05:23:28'; [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Schwenken').click(); }}")
            await pg.wait_for_function(f"() => !CAP.busy && /Ziel erreicht/.test({D}.querySelector('.cap-log').textContent)", timeout=60000)
            await pg.wait_for_timeout(2300)
            res['Montierung'] = await pg.evaluate(f"() => {D}.querySelector('.cap-radec').textContent + ' · ' + {D}.querySelector('.cap-mstate').textContent")
            # Sequenz: 2 Bilder Ha + 1 Bild OIII (gedithert), dann Flat (Belichtung automatisch) und Dark, ohne Ordner → Fenster
            nv0 = await pg.evaluate("() => App.views.size")
            await pg.evaluate(f"""() => {{ CAP.dlg.show('seq'); const rows = [{{ type: 'Light', filter: 4, exposure: 0.5, count: 2, bin: 1 }}, {{ type: 'Light', filter: 5, exposure: 0.5, count: 1, bin: 2 }},
                {{ type: 'Flat', filter: 0, exposure: 1, count: 1, bin: 1 }}, {{ type: 'Dark', filter: 0, exposure: 0.5, count: 1, bin: 1 }}];
              store.set('capSeq', rows); store.set('capDitherEvery', 1); store.set('capDitherPx', 10); store.set('capSettle', 0); store.set('capAutoFlat', true);
              const p = CAP.dlg.panes.seq; p.innerHTML = ''; buildCapSequence(p);
              [...p.querySelectorAll('button')].find(b => b.textContent === 'Sequenz starten').click(); }}""")
            await pg.wait_for_function("() => !CAP.busy && /Sequenz fertig/.test(CAP.dlg.panes.seq.textContent)", timeout=90000)
            res['Sequenz'] = await pg.evaluate(f"""() => ({{ neu: App.views.size - {nv0}, namen: [...App.views.keys()].slice(-5), filter: [...App.views.values()].slice(-5).map(v => (v.fits.find(c => c.k === 'IMAGETYP') || {{}}).v + ' ' + (v.fits.find(c => c.k === 'FILTER') || {{}}).v + ' ' + v.img.w),
              dither: ({D}.querySelector('.cap-log').textContent.match(/Gedithert/g) || []).length, flat: (({D}.querySelector('.cap-log').textContent.match(/Flat-Belichtung: [0-9.]+ s/) || [])[0]) || '' }})""")
            await pg.screenshot(path=os.path.join(OUT, 'capture_seq.png'))
            # Sprachen
            for lang in ['en', 'ru']:
                await pg.evaluate(f"setLanguage('{lang}')"); await pg.wait_for_timeout(300)
                for tab in ['dev', 'cam', 'foc', 'mount', 'seq']:
                    await pg.evaluate(f"CAP.dlg.show('{tab}')"); await pg.wait_for_timeout(60)
                res[lang] = await pg.evaluate(f"""() => {{ const out = new Set(); for (const pane of {D}.querySelectorAll('.cap-pane, .cap-head, .cap-tabbar')) {{ pane.hidden = false;
                  pane.querySelectorAll('button, span, label, h3, h4, summary, p, option').forEach(e => {{ if (e.children.length || e.closest('[data-noi18n]')) return; const s = e.textContent.trim(); if (/[äöüßÄÖÜ]|Aufnahme|Belichtung|Verstärkung|Montierung|Fokus|Gerät|Schwenken|Parken|Zeile|Ordner|Objekt|Speichern|Kühlung|Nachführung/.test(s)) out.add(s); }}); }} return [...out].slice(0, 12); }}""")
                await pg.screenshot(path=os.path.join(OUT, f'capture_{lang}.png'))
            await pg.evaluate("setLanguage('de')")
            await b.close()
    finally:
        sim.kill(); srv.shutdown()
    print(json.dumps(res, ensure_ascii=False, indent=0))
    af = re.search(r'Bester Fokus (\d+)', res.get('Autofokus', ''))
    ok = ('4 Geräte' in res.get('Status', '') and 'Ha' in res.get('Filter', '') and 'HFR' in res.get('Aufnahme', '') and af and abs(int(af.group(1)) - 25000) < 600
          and '05h 35m' in res.get('Montierung', '') and res.get('Sequenz', {}).get('neu') == 5
          and res['Sequenz'].get('dither') == 2 and re.match(r'Flat-Belichtung: ([0-9.]+) s', res['Sequenz'].get('flat', '')) and float(res['Sequenz']['flat'].split(': ')[1].split(' ')[0]) < 60 and any(n.startswith('Flat_L_') for n in res['Sequenz']['namen'])
          and any(re.match(r'Dark_0[._]5s_', n) for n in res['Sequenz']['namen']) and res['Sequenz']['filter'][-1].startswith('Dark ') and not res.get('en') and not res.get('ru') and not errs)
    print('Seitenfehler:', errs[:5] or 'keine'); print('Ergebnis:', 'OK' if ok else 'FEHLER')
    sys.exit(0 if ok else 1)
asyncio.run(main())
