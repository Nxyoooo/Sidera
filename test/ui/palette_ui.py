# Paletten-Werkzeug in der Oberfläche: Dialog, Farbfelder, Anwenden, Übersetzung (en/ru)
import asyncio, json, os
from playwright.async_api import async_playwright
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUTDIR = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUTDIR, exist_ok=True)
async def main():
    async with async_playwright() as p:
        b = await launch(p); pg = await b.new_page(viewport={'width': 1400, 'height': 950}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.join(ROOT, 'dist', 'index.html'))
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await pg.evaluate('newSynthImage()'); await pg.wait_for_function('() => App.views.size >= 1 && !App.busy')
        await pg.evaluate("() => openProcess('NarrowbandPalette')"); await pg.wait_for_timeout(300)
        n1 = await pg.evaluate("() => App.dialogs.get('NarrowbandPalette').root.querySelectorAll('.pal-sw').length")
        await pg.evaluate("() => { const d = App.dialogs.get('NarrowbandPalette'); d.change('source', 'sho'); d.change('palette', 'foraxxSHO'); }"); await pg.wait_for_timeout(200)
        n2 = await pg.evaluate("() => App.dialogs.get('NarrowbandPalette').root.querySelectorAll('.pal-sw').length")
        chips = await pg.evaluate("() => [...App.dialogs.get('NarrowbandPalette').root.querySelectorAll('.pal-chip')].map(c => c.style.background)")
        await pg.evaluate("() => App.dialogs.get('NarrowbandPalette').change('palette', 'SHOgold')")
        before = await pg.evaluate("() => { const v = activeView(); return v.img.ch[1][1234]; }")
        await pg.evaluate("() => App.dialogs.get('NarrowbandPalette').apply()"); await pg.wait_for_function('() => !App.busy', timeout=60000); await pg.wait_for_timeout(300)
        after = await pg.evaluate("() => { const v = activeView(); return v.img.ch[1][1234]; }")
        await pg.screenshot(path=os.path.join(OUTDIR, 'palette_de.png'))
        res = {'Farbfelder Dual-Band': n1, 'Farbfelder SHO': n2, 'Farben Foraxx': chips, 'Pixel geändert': before != after}
        for lang in ['en', 'ru']:
            await pg.evaluate(f"setLanguage('{lang}')"); await pg.wait_for_timeout(300)
            res[lang] = await pg.evaluate("() => [...App.dialogs.get('NarrowbandPalette').root.querySelectorAll('label, option, .dlg-desc, p')].map(e => e.textContent.trim()).filter(s => /[äöüß]|Bild|Farb|Grün|Helligkeit|verstärken|nachbilden|Linien/.test(s)).slice(0, 8)")
            await pg.screenshot(path=os.path.join(OUTDIR, f'palette_{lang}.png'))
        await pg.evaluate("setLanguage('de')")
        print(json.dumps(res, ensure_ascii=False, indent=0))
        ok = n1 == 3 and n2 == 4 and before != after and not res['en'] and not res['ru'] and not errs
        print('Fehler:', errs[:5] if errs else ('keine' if ok else 'Prüfung fehlgeschlagen'))
        await b.close()
asyncio.run(main())
