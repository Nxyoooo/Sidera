# Oberfläche: Prozessbaum zuklappen (bleibt gespeichert, Suche öffnet alles), gestaffelte Dialoge bleiben mit ihrer Knopfleiste
# im Fenster, kein Prozessdialog läuft seitlich über (alle Prozesse, de/en/ru), Bediengrößen bei Touch.
import asyncio, os, sys
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
URL = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
bad, errs = [], []
def check(name, ok, info=''):
    print(('  ✓ ' if ok else '  ✗ ') + name + ('' if ok else f': {info}'))
    if not ok: bad.append(name)

async def page(b, lang='de', **k):
    c = await b.new_context(**{'viewport': {'width': 1280, 'height': 800}, **k})
    # Nur für andere Sprachen: ein Init-Skript, das beim Seitenstart in localStorage schreibt, lässt Chromium beim Neuladen
    # mitunter den ganzen Speicher verlieren – der Baum-Test (de) braucht ihn aber
    if lang != 'de': await c.add_init_script(f"localStorage.setItem('sidera.lang', '\"{lang}\"')")
    pg = await c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
    await pg.evaluate('newSynthImage()'); await pg.wait_for_function('() => App.views.size >= 1 && !App.busy', timeout=60000)
    return pg

async def tree(b):
    pg = await page(b)
    vis = "() => [...document.querySelectorAll('.proc-item')].filter(e => e.offsetParent).length"
    n0 = await pg.evaluate(vis); await pg.click('.proc-cat >> nth=0'); n1 = await pg.evaluate(vis)
    check('Kategorie zuklappen', 0 < n1 < n0, [n0, n1])
    await pg.fill('#procSearch', 'calibration')
    check('Suche zeigt auch zugeklappte Kategorien', await pg.evaluate("() => [...document.querySelectorAll('.proc-item')].some(e => e.offsetParent && e.textContent.includes('ImageCalibration'))"))
    await pg.fill('#procSearch', '')  # der Browser stellt Eingaben beim Neuladen wieder her
    await pg.reload(); await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
    st = await pg.evaluate("() => ({ sichtbar: [...document.querySelectorAll('.proc-item')].filter(e => e.offsetParent).length, suche: document.querySelector('#procSearch').value, zu: localStorage.getItem('sidera.procClosed'), offen: document.querySelector('.proc-cat').getAttribute('aria-expanded') })")
    check('bleibt nach Neuladen zu', st['sichtbar'] == n1 and st['offen'] == 'false', [n0, n1, st])
    await pg.click('.proc-cat >> nth=0'); check('wieder aufklappen', await pg.evaluate(vis) == n0)

async def cascade(b):
    pg = await page(b)
    out = await pg.evaluate("""() => ['PlanetaryStacking', 'RawDevelop', 'ImageIntegration', 'Acies', 'StarAlignment', 'DrizzleIntegration'].map(id => {
      const r = openProcess(id).root.getBoundingClientRect(); return [id, Math.round(r.top), Math.round(r.bottom)]; })""")
    check('gestaffelte Dialoge enden im Fenster', all(x[2] <= 800 for x in out), out)
    h = await pg.evaluate("() => { const r = App.dialogs.get('RawDevelop').root; App.dialogs.get('RawDevelop').focus(); return [r.getBoundingClientRect().height, r.offsetLeft, r.offsetTop]; }")
    await pg.mouse.move(h[1] + 200, h[2] + 10); await pg.mouse.down(); await pg.mouse.move(h[1] + 180, 40, steps=4); await pg.mouse.up()
    h2 = await pg.evaluate("() => { const r = App.dialogs.get('RawDevelop').root.getBoundingClientRect(); return [r.height, r.bottom]; }")
    check('beim Hochziehen wächst der Dialog', h2[0] > h[0] and h2[1] <= 800, [h, h2])

async def overflow(b, lang):
    pg = await page(b, lang)
    out = await pg.evaluate("""() => { const res = [];
      for (const id of Object.keys(PROCS)) { const d = openProcess(id); if (!d) continue;
        d.root.querySelectorAll('details').forEach(x => (x.open = true));
        const B = d.root.querySelector('.dlg-body'), F = d.root.querySelector('.dlg-foot'), H = d.root.querySelector('.dlg-head');
        for (const [n, e] of [['Inhalt', B], ['Knopfleiste', F], ['Titel', H]]) if (e.scrollWidth > e.clientWidth + 1) res.push(id + ' ' + n + ' +' + (e.scrollWidth - e.clientWidth));
        d.close(); }
      return res; }""")
    check(f'kein Dialog läuft über ({lang})', not out, out)

async def touch(b):
    pg = await page(b, viewport={'width': 1180, 'height': 820}, is_mobile=True, has_touch=True)
    h = await pg.evaluate("() => { openProcess('Acies'); return ['.dlg-foot .btn', '.dlg .inp', '.proc-item'].map(s => Math.round(document.querySelector(s).getBoundingClientRect().height)); }")
    check('größere Bedienelemente auf dem Tablet', h[0] >= 32 and h[1] >= 32 and h[2] >= 28, h)

async def main():
    async with async_playwright() as p:
        b = await launch(p)
        await asyncio.gather(tree(b), cascade(b), overflow(b, 'de'), overflow(b, 'en'), overflow(b, 'ru'), touch(b))
        await b.close()
    print('Seitenfehler:', errs or 'keine')
    print('Ergebnis: ' + ('FEHLER ' + ', '.join(bad) if bad or errs else 'OK')); sys.exit(1 if bad or errs else 0)
asyncio.run(main())
