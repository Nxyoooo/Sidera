# Erscheinungsbild (Einstellungen → Erscheinungsbild: System | Hell | Dunkel): Standard folgt dem System, Wechsel wirkt sofort,
# „Abbrechen“ nimmt ihn zurück, „Speichern“ bleibt über Neuladen erhalten, kein Aufblitzen beim Start (Klasse schon vor dem
# Hauptskript), Rotlicht übersteuert beide Themen, Diagramme werden mit den neuen Farben neu gezeichnet, Startbanner bleibt dunkel.
import asyncio, json, os, sys, http.server, threading
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(self, *a): pass

STATE = """() => { const cs = getComputedStyle(document.documentElement), r = document.documentElement.classList;
  const px = (sel) => { const c = document.querySelector(sel); if (!c || !c.width) return null; const d = c.getContext('2d').getImageData(2, 2, 1, 1).data; return [d[0], d[1], d[2]]; };
  return { dark: r.contains('theme-dark'), night: r.contains('rotlicht'), bg: cs.getPropertyValue('--bg').trim(), mode: cs.getPropertyValue('--chart-mode').trim(),
    scheme: cs.colorScheme, body: getComputedStyle(document.body).backgroundColor, hist: px('#infoBody .mini-hist'), theme: App.settings.theme || null }; }"""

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
            # ---------- System hell / System dunkel (ohne gespeicherte Einstellung) ----------
            for scheme in ['light', 'dark']:
                ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, color_scheme=scheme); pg = await ctx.new_page()
                pg.on('pageerror', lambda e: errs.append(str(e)))
                early = []
                await pg.expose_function('report', lambda v: early.append(v))
                # Klasse muss schon gesetzt sein, bevor das Hauptskript läuft (kein helles Aufblitzen im Dunkelmodus)
                await ctx.add_init_script("document.addEventListener('DOMContentLoaded', () => window.report(document.documentElement.classList.contains('theme-dark')));")
                await pg.goto(URL); await ready(pg)
                s = await pg.evaluate(STATE); res['System ' + scheme] = s
                check('System ' + scheme, s['dark'] == (scheme == 'dark') and s['scheme'] == scheme, s)
                check('früh gesetzt ' + scheme, early[:1] == [scheme == 'dark'], early)
                if scheme == 'light':
                    check('helle Fläche', s['bg'] == '#faf9f5' and s['body'] == 'rgb(250, 249, 245)', s)
                    # Systemwechsel während des Betriebs
                    await pg.emulate_media(color_scheme='dark'); await pg.wait_for_timeout(200)
                    s2 = await pg.evaluate(STATE); res['Systemwechsel'] = s2
                    check('Systemwechsel folgt', s2['dark'] and s2['bg'] == '#262624', s2)
                await ctx.close()

            # ---------- Einstellung wählen, Abbrechen, Speichern, Neuladen ----------
            ctx = await b.new_context(viewport={'width': 1280, 'height': 800}, color_scheme='light'); pg = await ctx.new_page()
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.goto(URL); await ready(pg)
            await pg.evaluate("() => newSynthImage()"); await pg.wait_for_function('() => App.views.size > 0 && !App.busy', timeout=60000)
            await pg.evaluate("() => setSideTab('info')"); await pg.wait_for_timeout(300)
            light = await pg.evaluate(STATE); res['Hell mit Bild'] = light
            check('Histogramm hell', light['hist'] and min(light['hist']) > 230, light['hist'])
            await pg.evaluate("() => doAction('settings')"); await pg.wait_for_timeout(200)
            seg = await pg.evaluate("() => [...document.querySelectorAll('#setTheme .seg-btn')].map(b => [b.dataset.v, b.textContent, b.classList.contains('on')])")
            res['Auswahl'] = seg
            check('Auswahl', [x[0] for x in seg] == ['system', 'light', 'dark'] and seg[0][2], seg)
            await pg.click('#setTheme .seg-btn[data-v=dark]'); await pg.wait_for_timeout(200)
            s = await pg.evaluate(STATE); res['Dunkel gewählt'] = s
            check('sofort dunkel', s['dark'] and s['mode'] == 'dark', s)
            check('Histogramm neu gezeichnet', s['hist'] and max(s['hist']) < 60, s['hist'])
            await pg.click('.modal-foot .btn.ghost'); await pg.wait_for_timeout(200)  # Abbrechen
            s = await pg.evaluate(STATE); res['Abbrechen'] = s
            check('Abbrechen nimmt zurück', not s['dark'] and s['theme'] == 'system' and min(s['hist']) > 230, s)
            await pg.evaluate("() => doAction('settings')"); await pg.wait_for_timeout(200)
            await pg.click('#setTheme .seg-btn[data-v=dark]'); await pg.click('.modal-foot .btn.primary'); await pg.wait_for_timeout(200)
            stored = await pg.evaluate("() => JSON.parse(localStorage.getItem('sidera.settings')).theme")
            check('gespeichert', stored == 'dark', stored)
            await pg.reload(); await ready(pg)
            s = await pg.evaluate(STATE); res['nach Neuladen'] = s
            check('bleibt dunkel', s['dark'] and s['theme'] == 'dark', s)
            # Hell erzwingen trotz dunklem System
            await pg.emulate_media(color_scheme='dark')
            await pg.evaluate("() => { App.settings.theme = 'light'; store.set('settings', App.settings); applyTheme(); }"); await pg.wait_for_timeout(100)
            s = await pg.evaluate(STATE); check('hell trotz dunklem System', not s['dark'], s)

            # ---------- Rotlicht übersteuert beide Themen ----------
            await pg.evaluate("() => newSynthImage()"); await pg.wait_for_function('() => App.views.size > 0 && !App.busy', timeout=60000)
            await pg.evaluate("() => setSideTab('info')"); await pg.wait_for_timeout(300)
            for th in ['light', 'dark']:
                await pg.evaluate(f"() => {{ App.settings.theme = '{th}'; applyTheme(); if (!document.documentElement.classList.contains('rotlicht')) doAction('night'); }}"); await pg.wait_for_timeout(200)
                s = await pg.evaluate(STATE); res['Rotlicht ' + th] = s
                check('Rotlicht ' + th, s['night'] and s['bg'] == '#0a0302' and s['mode'] == 'dark' and s['scheme'] == 'dark' and max(s['hist']) < 40, s)
            await pg.evaluate("() => doAction('night')"); await pg.wait_for_timeout(200)
            s = await pg.evaluate(STATE); check('Rotlicht aus', not s['night'] and s['bg'] == '#262624', s)
            # Startbanner („Über Sidera“) bleibt im hellen Thema dunkel
            await pg.evaluate("() => { App.settings.theme = 'light'; applyTheme(); doAction('about'); }"); await pg.wait_for_timeout(400)
            card = await pg.evaluate("() => { const c = document.querySelector('.about-banner .splash-card'); return c ? [getComputedStyle(c).getPropertyValue('--deep').trim(), getComputedStyle(c.querySelector('.splash-title')).color] : null; }")
            res['Banner'] = card
            check('Banner dunkel', card and card[0] == '#1b1a19' and card[1] == 'rgb(245, 244, 239)', card)
            await ctx.close()

            # ---------- Sprachen: Auswahl übersetzt ----------
            for lang, want in [('en', ['System', 'Light', 'Dark', 'Appearance']), ('ru', ['Как в системе', 'Светлое', 'Тёмное', 'Оформление'])]:
                ctx = await b.new_context(viewport={'width': 1280, 'height': 800}); pg = await ctx.new_page()
                await ctx.add_init_script(f"localStorage.setItem('sidera.lang', JSON.stringify('{lang}'));")
                await pg.goto(URL); await ready(pg)
                await pg.evaluate("() => doAction('settings')"); await pg.wait_for_timeout(300)
                got = await pg.evaluate("() => [...document.querySelectorAll('#setTheme .seg-btn')].map(b => b.textContent).concat([document.querySelector('#setTheme').previousElementSibling.textContent])")
                res['Sprache ' + lang] = got
                check('Sprache ' + lang, got == want, got)
                await ctx.close()
            await b.close()
    finally:
        srv.shutdown()
    print(json.dumps(res, ensure_ascii=False, indent=1))
    print('Seitenfehler:', errs or 'keine')
    if bad or errs:
        print('FEHLER:\n  ' + '\n  '.join(bad)); sys.exit(1)
    print('Ergebnis: OK')

asyncio.run(main())
