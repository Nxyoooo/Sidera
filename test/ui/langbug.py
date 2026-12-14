import asyncio, re, sys
from playwright.async_api import async_playwright
import os
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUTDIR = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUTDIR, exist_ok=True)
VIDEO = os.path.join(OUTDIR, 'jupiter_test.ser')

URL='file://' + os.path.join(ROOT, 'dist', 'index.html')
CYR = r"""(() => { const out=[]; const w=document.createTreeWalker(document.body,4); let n; while((n=w.nextNode())){ const v=n.nodeValue; if(/[Ѐ-ӿ]/.test(v) && n.parentElement && n.parentElement.offsetParent!==null) out.push(v.trim().slice(0,40)); } return out; })()"""
async def main():
    async with async_playwright() as p:
        b = await launch(p); pg = await b.new_page(viewport={'width':1280,'height':800})
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL); await pg.wait_for_timeout(2500)
        await pg.evaluate("setLanguage('ru')"); await pg.wait_for_timeout(500)
        await pg.evaluate("openProcess('HistogramTransformation')"); await pg.evaluate("openProcess('KILabor')"); await pg.evaluate("openProcess('NoiseX')"); await pg.wait_for_timeout(500)
        for lang in ['en','de']:
            await pg.evaluate(f"setLanguage('{lang}')"); await pg.wait_for_timeout(700)
            c = await pg.evaluate(CYR)
            print(lang, 'Cyrillic visible:', len(c), c[:15])
            await pg.screenshot(path=os.path.join(OUTDIR, f'lang_{lang}.png'))
        print('errors', errs); await b.close()
asyncio.run(main())
