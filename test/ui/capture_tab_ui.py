# Arbeitsbereich „Aufnahme“ als eigener Reiter: Umschalten, Panel statt Prozess-Explorer, Speichern über Neuladen,
# Menü/Aktionen, Kopfzeile ohne Überlauf (Desktop-Breiten, Handy, alle Sprachen), Schubladen am Handy, Hilfe-Text
import asyncio, json, os, sys, http.server, threading
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUT, exist_ok=True)

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(self, *a): pass

STATE = """() => { const d = s => { const e = document.querySelector(s); return e ? getComputedStyle(e).display : 'fehlt'; }, w = s => Math.round(document.querySelector(s).getBoundingClientRect().width);
  const tb = document.querySelector('.topbar');
  return { mode: App.mode, cls: document.getElementById('app').classList.contains('mode-capture'), explorer: d('#explorer'), panel: d('#capturePanel'),
    panelW: w('#capturePanel'), stageW: w('.stage'), side: d('#side'), sel: [...document.querySelectorAll('.mode-tab')].filter(b => b.getAttribute('aria-selected') === 'true').map(b => b.dataset.mode).join(),
    built: !!(CAP.dlg && CAP.dlg.root.querySelector('.cap-pane')), over: tb.scrollWidth - tb.clientWidth }; }"""
OVER = "() => { const tb = document.querySelector('.topbar'); return tb.scrollWidth - tb.clientWidth; }"

async def ready(pg):
    await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)

async def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{srv.server_address[1]}/index.html?nosplash'
    res, errs, bad = {}, [], []
    def check(name, cond, info=''):
        if not cond: bad.append(f'{name}: {info}')
    try:
        async with async_playwright() as p:
            b = await launch(p)
            # ---------- Desktop ----------
            ctx = await b.new_context(viewport={'width': 1440, 'height': 900}); pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await ready(pg)
            await pg.wait_for_timeout(900)
            res['Willkommen 1440'] = await pg.evaluate("() => document.getElementById('toasts').textContent")
            check('Willkommen breit', '„Leitfaden“ oben rechts' in res['Willkommen 1440'], res['Willkommen 1440'])
            s = await pg.evaluate(STATE); res['Start'] = s
            check('Start', s['mode'] == 'edit' and not s['cls'] and s['explorer'] != 'none' and s['panel'] == 'none' and s['sel'] == 'edit' and not s['built'] and s['over'] <= 0, s)
            await pg.click('.mode-tab[data-mode=capture]'); await pg.wait_for_timeout(300)
            s = await pg.evaluate(STATE); res['Aufnahme'] = s
            check('Aufnahme', s['mode'] == 'capture' and s['cls'] and s['explorer'] == 'none' and s['panel'] == 'flex' and 380 <= s['panelW'] <= 470 and s['stageW'] > 400
                  and s['side'] != 'none' and s['sel'] == 'capture' and s['built'] and s['over'] <= 0, s)
            await pg.evaluate("newSynthImage()"); await pg.wait_for_function("() => App.views.size === 1 && !App.busy", timeout=30000)
            # Prozessdialoge gehen auch im Arbeitsbereich Aufnahme
            await pg.evaluate("openProcess('HistogramTransformation')"); await pg.wait_for_timeout(200)
            res['Dialog'] = await pg.evaluate("() => App.dialogs.size")
            check('Dialog', res['Dialog'] >= 1, res['Dialog'])
            await pg.screenshot(path=os.path.join(OUT, 'capture_tab.png'))
            # Unterreiter merken, Neuladen bleibt in der Aufnahme
            await pg.evaluate("CAP.dlg.show('mount')")
            await pg.reload(); await ready(pg); await pg.wait_for_timeout(200)
            s = await pg.evaluate(STATE); res['Neu geladen'] = s
            mount = await pg.evaluate("() => !document.querySelector('#capturePanel [data-pane=mount]').hidden && document.querySelector('#capturePanel .cap-tabs .seg-btn.on').dataset.tab")
            check('Neu geladen', s['mode'] == 'capture' and s['panel'] == 'flex' and s['built'] and mount == 'mount', [s, mount])
            # Menüaktionen: Prozess-Explorer → Bearbeitung, Aufnahme → Aufnahme; Abfragen ruhen außerhalb der Aufnahme
            await pg.evaluate("doAction('explorer')"); await pg.wait_for_timeout(150)
            s = await pg.evaluate(STATE); foc = await pg.evaluate("() => document.activeElement && document.activeElement.id")
            check('Explorer-Aktion', s['mode'] == 'edit' and s['panel'] == 'none' and s['explorer'] != 'none' and foc == 'procSearch' and not await pg.evaluate('capVisible()'), [s, foc])
            res['Menü'] = await pg.evaluate("() => menuModel().flatMap(m => m.items).find(i => i && i.act === 'capture').label")
            check('Menü', res['Menü'] == 'Aufnahme (Kamera, Fokus, Montierung)', res['Menü'])
            await pg.evaluate("doAction('capture')"); await pg.wait_for_timeout(150)
            s = await pg.evaluate(STATE); check('Aufnahme-Aktion', s['mode'] == 'capture' and s['panel'] == 'flex', s)
            # Hilfe: neuer Abschnitt, keine veraltete Aussage zur Gerätesteuerung
            await pg.evaluate("doAction('help')"); await pg.wait_for_timeout(200)
            hlp = await pg.evaluate("() => document.querySelector('#modalLayer').textContent")
            check('Hilfe', 'Der Reiter Aufnahme' in hlp and 'Gerätesteuerung' not in hlp, hlp[-400:])
            await pg.evaluate("document.querySelectorAll('#modalLayer > *').forEach(e => e.remove())")
            # Sprachen und Breiten: Reitertexte übersetzt, Kopfzeile läuft nie über
            want = {'en': ('Processing', 'Capture', 'The Capture tab'), 'ru': ('Обработка', 'Съёмка', 'Вкладка Съёмка')}
            for lang in ['de', 'en', 'ru']:
                if lang != 'de': await pg.evaluate(f"setLanguage('{lang}')"); await pg.wait_for_timeout(250)
                over = {}
                for wd in [1000, 1100, 1280, 1366, 1440, 1600, 1920]:
                    await pg.set_viewport_size({'width': wd, 'height': 900}); await pg.wait_for_timeout(120)
                    over[wd] = await pg.evaluate(OVER)
                check('Kopfzeile ' + lang, all(v <= 0 for v in over.values()), over)
                await pg.set_viewport_size({'width': 1440, 'height': 900}); await pg.wait_for_timeout(120)
                if lang == 'de': continue
                tabs = await pg.evaluate("() => [...document.querySelectorAll('.mode-tab')].map(b => [b.textContent.trim(), b.title])")
                res['Reiter ' + lang] = tabs
                check('Reiter ' + lang, tabs[0][0] == want[lang][0] and tabs[1][0] == want[lang][1] and not any(any(c in t for c in 'äöüß') or 'Aufnahme' in t or 'Bearbeitung' in t for pair in tabs for t in pair), tabs)
                await pg.evaluate("doAction('help')"); await pg.wait_for_timeout(200)
                hlp = await pg.evaluate("() => document.querySelector('#modalLayer').textContent")
                check('Hilfe ' + lang, want[lang][2] in hlp and 'Aufnahme' not in hlp, hlp[-300:])
                await pg.evaluate("document.querySelectorAll('#modalLayer > *').forEach(e => e.remove())")
                lbl = await pg.evaluate("() => document.querySelector('#capturePanel .cap-head h2').textContent + ' | ' + document.querySelector('#capturePanel').getAttribute('aria-label') + ' | ' + document.querySelector('#modeTabs').getAttribute('aria-label')")
                res['Panel ' + lang] = lbl
                check('Panel ' + lang, 'Aufnahme' not in lbl and 'Arbeitsbereich' not in lbl, lbl)
                await pg.screenshot(path=os.path.join(OUT, f'capture_tab_{lang}.png'))
            await pg.evaluate("setLanguage('de')")
            await ctx.close()
            # ---------- Schmaler Bildschirm: Leitfaden-Knopf ausgeblendet → Begrüßung nennt den Menüweg ----------
            ctx = await b.new_context(viewport={'width': 1000, 'height': 760}); pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await ready(pg); await pg.wait_for_timeout(900)
            res['Willkommen 1000'] = await pg.evaluate("() => [document.getElementById('toasts').textContent, getComputedStyle(document.getElementById('qGuide')).display]")
            check('Willkommen schmal', 'Werkzeuge → Workflow-Leitfaden' in res['Willkommen 1000'][0] and res['Willkommen 1000'][1] == 'none', res['Willkommen 1000'])
            await ctx.close()
            # ---------- Handy ----------
            ctx = await b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True); pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await ready(pg)
            for wd in [360, 390, 430, 768]:
                await pg.set_viewport_size({'width': wd, 'height': 844}); await pg.wait_for_timeout(120)
                o = await pg.evaluate(OVER); check(f'Kopfzeile Handy {wd}', o <= 0, o)
            await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(120)
            await pg.tap('.mode-tab[data-mode=capture]'); await pg.wait_for_timeout(400)
            m = await pg.evaluate("() => ({ open: document.getElementById('capturePanel').classList.contains('open'), exp: document.getElementById('explorer').classList.contains('open'), bn: document.querySelector('.bn-btn').innerText.trim(), x: Math.round(document.getElementById('capturePanel').getBoundingClientRect().left) })")
            res['Handy Aufnahme'] = m
            check('Handy Aufnahme', m['open'] and not m['exp'] and m['bn'] == 'Aufnahme' and m['x'] == 0, m)
            await pg.screenshot(path=os.path.join(OUT, 'capture_tab_mobile.png'))
            await pg.tap('#drawerBack', position={'x': 384, 'y': 400}); await pg.wait_for_timeout(300)
            await pg.tap('.bn-btn[data-open=explorer]'); await pg.wait_for_timeout(300)
            m = await pg.evaluate("() => [document.getElementById('capturePanel').classList.contains('open'), document.getElementById('explorer').classList.contains('open')]")
            check('Handy Schublade', m == [True, False], m)
            await pg.tap('#drawerBack', position={'x': 384, 'y': 400}); await pg.wait_for_timeout(300)
            await pg.tap('.mode-tab[data-mode=edit]'); await pg.wait_for_timeout(300)
            await pg.tap('.bn-btn[data-open=explorer]'); await pg.wait_for_timeout(300)
            m = await pg.evaluate("() => [document.getElementById('capturePanel').classList.contains('open'), document.getElementById('explorer').classList.contains('open'), document.querySelector('.bn-btn').innerText.trim(), App.mode]")
            res['Handy Bearbeitung'] = m
            check('Handy Bearbeitung', m == [False, True, 'Prozesse', 'edit'], m)
            await ctx.close(); await b.close()
    finally:
        srv.shutdown()
    print(json.dumps(res, ensure_ascii=False, indent=0))
    for x in bad: print('FEHLER', x)
    print('Seitenfehler:', errs[:5] or 'keine')
    ok = not bad and not errs
    print('Ergebnis:', 'OK' if ok else 'FEHLER')
    sys.exit(0 if ok else 1)
asyncio.run(main())
