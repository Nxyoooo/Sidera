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
        b = await launch(p); ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.join(ROOT, 'dist', 'index.html'))
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await pg.set_input_files('#fileInput', VIDEO)
        await pg.wait_for_function('() => App.dialogs.has("PlanetaryStacking") && !App.busy && App.dialogs.get("PlanetaryStacking").state.frame', timeout=60000)
        await pg.evaluate('() => WIDGETS.video.analyze(App.dialogs.get("PlanetaryStacking"))')
        await pg.wait_for_function('() => !App.busy && VIDEO_SOURCES.values().next().value.analysis', timeout=120000)
        await pg.evaluate('() => App.dialogs.get("PlanetaryStacking").root.classList.add("tall")'); await pg.wait_for_timeout(400)
        await pg.screenshot(path=os.path.join(OUTDIR, f'pl_mobile.png'))
        print('Fehler:', errs[:3]); await b.close()
asyncio.run(main())
