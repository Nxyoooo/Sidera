import asyncio, json, re
from playwright.async_api import async_playwright
import os
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUTDIR = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUTDIR, exist_ok=True)
VIDEO = os.path.join(OUTDIR, 'jupiter_test.ser')

NEW = ['AutoHistogram','AdaptiveStretch','ExponentialTransformation','DigitalDevelopment','MultiscaleAdaptiveStretch','SampleFormatConversion','ACDNR','ATrousWaveletTransform',
       'MultiscaleMedianTransform','GREYCstoration','NoiseGenerator','SimplexNoise','FourierTransform','InverseFourierTransform','RestorationFilter','LarsonSekanina','GradientCorrection',
       'GradientHDRCompression','GradientHDRComposition','GradientMergeMosaic','HDRComposition','Divide','AssistedColorCalibration','Crop','DynamicCrop','SplitCFA','MergeCFA','DynamicAlignment',
       'DefectMap','Superbias','LocalNormalization','DrizzleIntegration','FastIntegration','CometAlignment','Annotation','CloneStamp','NewImage','NoOperation','ImageIdentifier','FITSHeader']
async def main():
    async with async_playwright() as p:
        b = await launch(p); pg = await b.new_page(viewport={'width': 1400, 'height': 900})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto('file://' + os.path.join(ROOT, 'dist', 'index.html'))
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await pg.evaluate('newSynthImage()'); await pg.wait_for_function('() => App.views.size >= 1 && !App.busy')
        for lang in ['en', 'ru']:
            await pg.evaluate(f"setLanguage('{lang}')")
            left = await pg.evaluate('''async (NEW) => { const out = {};
              for (const id of NEW) { const d = openProcess(id); await new Promise(r => setTimeout(r, 30)); const root = d.el || d.root || document.querySelector('.dialog:last-of-type');
                const w = document.createTreeWalker(d.el || document.body, 4); let n; const bad = new Set();
                while ((n = w.nextNode())) { const v = n.nodeValue.trim(); if (v && /[äöüßÄÖÜ]|\\b(der|die|das|und|oder|mit|für|Bild|Bilder|Wert|pro|nach|aus)\\b/.test(v) && n.parentElement.offsetParent !== null) bad.add(v.slice(0, 60)); }
                if (bad.size) out[id] = [...bad]; d.close && d.close(); }
              return out; }''', NEW)
            print(lang, json.dumps(left, ensure_ascii=False, indent=0))
        await pg.evaluate("openProcess('CloneStamp')"); await pg.wait_for_timeout(300)
        await pg.screenshot(path=os.path.join(OUTDIR, f'clone_ru.png'))
        print('errors', errs); await b.close()
asyncio.run(main())
