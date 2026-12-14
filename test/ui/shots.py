import asyncio
from playwright.async_api import async_playwright
import os
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUTDIR = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUTDIR, exist_ok=True)
VIDEO = os.path.join(OUTDIR, 'jupiter_test.ser')

async def main():
    async with async_playwright() as p:
        b = await launch(p); pg = await b.new_page(viewport={'width': 1280, 'height': 800})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.join(ROOT, 'dist', 'index.html'))
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await pg.wait_for_timeout(400)
        print('views at start:', await pg.evaluate('App.views.size'))
        await pg.screenshot(path=os.path.join(OUTDIR, f'start_de.png'))
        m = await b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        await m.goto('file://' + os.path.join(ROOT, 'dist', 'index.html'))
        await m.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await m.evaluate("setLanguage('ru')"); await m.evaluate('newSynthImage()'); await m.wait_for_function('() => App.views.size >= 1 && !App.busy')
        await m.evaluate("openProcess('FastIntegration')"); await m.wait_for_timeout(400)
        await m.screenshot(path=os.path.join(OUTDIR, f'fast_ru_mobile.png'))
        await m.evaluate("setLanguage('en')"); await m.wait_for_timeout(300)
        await m.screenshot(path=os.path.join(OUTDIR, f'fast_en_mobile.png'))
        print('errors', errs); await b.close()
asyncio.run(main())
