import asyncio, json, sys
from playwright.async_api import async_playwright
import os
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUTDIR = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUTDIR, exist_ok=True)
VIDEO = os.path.join(OUTDIR, 'jupiter_test.ser')

MOBILE = '--mobile' in sys.argv
async def main():
    async with async_playwright() as p:
        b = await launch(p)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844} if MOBILE else {'width': 1400, 'height': 900}, device_scale_factor=2 if MOBILE else 1, is_mobile=MOBILE, has_touch=MOBILE)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto('file://' + os.path.join(ROOT, 'dist', 'index.html'))
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await pg.set_input_files('#fileInput', VIDEO)
        await pg.wait_for_function('() => App.dialogs.has("PlanetaryStacking") && !App.busy && App.dialogs.get("PlanetaryStacking").state.frame', timeout=60000)
        info = await pg.evaluate('() => { const d = App.dialogs.get("PlanetaryStacking"); return { video: d.params.video, info: d.state.info.textContent, n: VIDEO_SOURCES.size } }')
        print('Dialog:', info)
        await pg.wait_for_timeout(300); await pg.screenshot(path=os.path.join(OUTDIR, f'pl_1_open.png'))
        await pg.evaluate('() => WIDGETS.video.analyze(App.dialogs.get("PlanetaryStacking"))')
        await pg.wait_for_function('() => !App.busy && VIDEO_SOURCES.values().next().value.analysis', timeout=120000)
        print('Analyse:', await pg.evaluate('() => App.dialogs.get("PlanetaryStacking").state.gInfo.textContent'))
        await pg.evaluate('() => { const d = App.dialogs.get("PlanetaryStacking"); d.state.slider.value = VIDEO_SOURCES.values().next().value.analysis.order[0]; return WIDGETS.video.showFrame(d, +d.state.slider.value) }')
        await pg.wait_for_timeout(300)
        await pg.evaluate('() => App.dialogs.get("PlanetaryStacking").wbox.scrollIntoView()')
        await pg.screenshot(path=os.path.join(OUTDIR, f'pl_2_analysed.png'))
        # Stacking mit Restzeit-Beobachtung
        await pg.evaluate('() => { window._eta = []; window._chess = false; const o = setInterval(() => { const e = document.getElementById("busyEta"); if (App.busy && e) { window._eta.push(e.textContent); if (!document.getElementById("busyChess").hidden) window._chess = true; } if (!App.busy && window._started) clearInterval(o); }, 400); window._started = true; App.dialogs.get("PlanetaryStacking").apply(); }')
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=os.path.join(OUTDIR, f'pl_3_busy.png'))
        await pg.wait_for_function('() => !App.busy', timeout=300000)
        res = await pg.evaluate('() => ({ views: [...App.views.keys()], eta: [...new Set(window._eta)].slice(0, 12), chess: window._chess, logs: App.logs.slice(-4).map(l => l.msg) })')
        print('Ergebnis:', json.dumps(res, ensure_ascii=False, indent=0))
        await pg.wait_for_timeout(500); await pg.screenshot(path=os.path.join(OUTDIR, f'pl_4_result.png'))
        print('Fehler:', errs[:6])
        await b.close()
asyncio.run(main())
