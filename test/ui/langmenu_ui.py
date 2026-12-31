# Sprachwechsel mit echten Klicks: Globus-Knopf in der Kopfzeile (PC und Handy) und Menü „Sprache“ müssen beliebig oft
# hintereinander funktionieren; ein zweiter Klick auf den Knopf, ein Klick daneben und Escape schließen die Auswahl.
import asyncio, os, sys
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
URL = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
NAME = {'de': 'Deutsch', 'en': 'English', 'ru': 'Русский'}
TAB = {'de': 'Verlauf', 'en': 'History', 'ru': 'История'}
bad, errs = [], []
def check(name, ok, info=''):
    print(('  ✓ ' if ok else '  ✗ ') + name + ('' if ok else f': {info}'))
    if not ok: bad.append(name)

async def page(b, **k):
    c = await b.new_context(**k); pg = await c.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(URL); await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
    return pg
menus = "() => [document.querySelectorAll('.dropdown').length, document.querySelector('#qLang').classList.contains('open')]"

async def pick(pg, lang, name):
    try:
        await pg.locator('.dropdown .dd-item', has_text=NAME[lang]).click(timeout=2500)
        await pg.wait_for_timeout(150)
    except Exception:
        check(name, False, 'Auswahl öffnet sich nicht'); return
    st = await pg.evaluate("() => [I18N.lang, document.querySelector('.side-tab[data-tab=history]').textContent, document.querySelectorAll('.dropdown').length]")
    check(name, st == [lang, TAB[lang], 0], st)

async def globe(b, art, **k):
    pg = await page(b, **k)
    press = pg.tap if k.get('has_touch') else pg.click
    for lang in ['en', 'ru', 'de', 'en', 'de']:
        await press('#qLang'); await pick(pg, lang, f'Globus {art} → {lang}')
    await press('#qLang'); a = await pg.evaluate(menus); await press('#qLang'); z = await pg.evaluate(menus)
    check(f'Globus {art}: zweiter Klick schließt', a == [1, True] and z == [0, False], [a, z])
    if art == 'PC':
        for how in ['daneben', 'Escape']:
            await pg.click('#qLang'); a = await pg.evaluate(menus)
            if how == 'daneben': await pg.mouse.click(640, 500)
            else: await pg.keyboard.press('Escape')
            z = await pg.evaluate(menus); check(f'{how} schließt', a[0] == 1 and z == [0, False], [a, z])
        await pg.click('#qLang'); await pg.hover('.menu-btn >> nth=0'); z = await pg.evaluate(menus)
        check('Überfahren eines anderen Menüs löst die Sprachauswahl ab', z == [1, False], z)

async def menu(b):
    pg = await page(b, viewport={'width': 1280, 'height': 800})
    for lang in ['ru', 'en', 'de', 'ru']:
        await pg.locator('.menu-btn').last.click(); await pick(pg, lang, f'Menü → {lang}')

async def main():
    async with async_playwright() as p:
        b = await launch(p)
        await asyncio.gather(globe(b, 'PC', viewport={'width': 1280, 'height': 800}), menu(b), globe(b, 'Handy', viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True))
        await b.close()
    print('Seitenfehler:', errs or 'keine')
    print('Ergebnis: ' + ('FEHLER' if bad or errs else 'OK')); sys.exit(1 if bad or errs else 0)
asyncio.run(main())
