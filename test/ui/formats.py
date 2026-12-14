import asyncio, json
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
        b = await launch(p); pg = await b.new_page(viewport={'width': 1300, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.join(ROOT, 'dist', 'index.html'))
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        for f in [os.path.join(OUTDIR, n) for n in ('jup_rgb.avi', 'jup_y800.avi', 'jup.webm')]:
            await pg.set_input_files('#fileInput', f)
            await pg.wait_for_function('() => !App.busy && App.dialogs.has("PlanetaryStacking")', timeout=60000)
            await pg.wait_for_timeout(800)
            r = await pg.evaluate('''async () => { const s = [...VIDEO_SOURCES.values()].pop(); const im = await s.read(30); const d = detectPlanet(im.nc === 1 ? im.ch[0] : luminanceOf(im), im.w, im.h);
              let mx = 0; for (const c of im.ch) for (const v of c) if (v > mx) mx = v;
              return { kind: s.kind, frames: s.frames, w: s.w, h: s.h, nc: im.nc, fps: s.fps && +s.fps.toFixed(2), planet: d.ok, cx: +d.cx.toFixed(1), cy: +d.cy.toFixed(1), diam: +d.diam.toFixed(1), max: +mx.toFixed(3) }; }''')
            print(f.split('/')[-1], json.dumps(r))
        # Stacking aus WebM
        await pg.evaluate('() => { const d = App.dialogs.get("PlanetaryStacking"); d.change("video", [...VIDEO_SOURCES.keys()].pop()); d.apply(); }')
        await pg.wait_for_timeout(500); await pg.wait_for_function('() => !App.busy', timeout=300000)
        print('WebM-Stack:', await pg.evaluate('() => App.logs.filter(l => /PlanetaryStacking:/.test(l.msg)).map(l => l.msg).pop()'))
        print('Fehler:', errs[:5]); await b.close()
asyncio.run(main())
