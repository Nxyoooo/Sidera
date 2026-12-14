import asyncio, json
from playwright.async_api import async_playwright
import os
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUTDIR = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUTDIR, exist_ok=True)
VIDEO = os.path.join(OUTDIR, 'jupiter_test.ser')

JS_SCAN = '''(root) => { const bad = new Set(); const w = document.createTreeWalker(root || document.body, 4); let n;
  while ((n = w.nextNode())) { const v = n.nodeValue.trim(); if (!v || !n.parentElement || n.parentElement.offsetParent === null) continue;
    if (/[äöüßÄÖÜ]|\\b(der|die|das|und|oder|mit|für|nach|aus|Bild|Bilder|Wert|Frames? analysieren|Ebene|Zug|Rätsel|Gelöst|Serie|noch ca|Restzeit|gleich fertig)\\b/.test(v)) bad.add(v.slice(0, 70)); }
  return [...bad]; }'''
async def main():
    async with async_playwright() as p:
        b = await launch(p); pg = await b.new_page(viewport={'width': 1400, 'height': 950}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.join(ROOT, 'dist', 'index.html'))
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await pg.set_input_files('#fileInput', VIDEO)
        await pg.wait_for_function('() => App.dialogs.has("PlanetaryStacking") && !App.busy', timeout=60000)
        await pg.evaluate('() => WIDGETS.video.analyze(App.dialogs.get("PlanetaryStacking"))')
        await pg.wait_for_function('() => !App.busy && VIDEO_SOURCES.values().next().value.analysis', timeout=120000)
        await pg.evaluate('newSynthImage()'); await pg.wait_for_function('() => App.views.size >= 1 && !App.busy')
        for lang in ['en', 'ru']:
            await pg.evaluate(f"setLanguage('{lang}')"); out = {}
            for pid in ['PlanetaryStacking', 'PlanetaryExport', 'PlanetaryWavelets', 'RGBAlign']:
                await pg.evaluate(f"() => {{ const d = openProcess('{pid}'); d.root.querySelectorAll('details, .grp').forEach(g => g.open = true); if (d.widget === WIDGETS.video) {{ d.change('video', [...VIDEO_SOURCES.keys()][0]); WIDGETS.video.sync(d); }} }}")
                await pg.wait_for_timeout(250)
                r = await pg.evaluate(f"(s) => (new Function('return ' + s))()(App.dialogs.get('{pid}').root)", JS_SCAN)
                if r: out[pid] = r
                if pid != 'PlanetaryStacking': await pg.evaluate(f"() => App.dialogs.get('{pid}').close()")
            await pg.evaluate('() => { window._j = new Job((f, m) => setBusy(f, m)); showBusy("Test", window._j, { prior: 30 }); setBusy(0.2, t("Stapeln {0}/{1}", 3, 40)); openChess(); }')
            await pg.wait_for_timeout(1200)
            r = await pg.evaluate("(s) => (new Function('return ' + s))()(document.querySelector('.chess-layer'))", JS_SCAN); out['chess'] = r
            await pg.evaluate('() => chessHint()'); await pg.wait_for_timeout(100)
            out['hint'] = await pg.evaluate('() => CHESS.status.textContent + " | " + CHESS.meta.textContent')
            out['busy'] = await pg.evaluate('() => [document.getElementById("busyEta").textContent, document.getElementById("busyMsg").textContent, document.getElementById("busyChess").textContent.trim(), CHESS.jobEta.textContent]')
            await pg.screenshot(path=os.path.join(OUTDIR, f'scan_{lang}.png'))
            await pg.evaluate('() => { hideBusy(); chessClose(); }')
            print(lang, json.dumps(out, ensure_ascii=False, indent=0))
        print('Fehler:', errs[:5]); await b.close()
asyncio.run(main())
