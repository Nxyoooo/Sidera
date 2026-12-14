# Raw-Entwicklung in der Oberfläche: Dialog, Gruppen, Echtzeit, Kurvenfenster, Automatisch, Anwenden, Übersetzung (en/ru)
import asyncio, json, os, sys
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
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
        # gestreckt anwenden (Raw-Entwicklung ist für gestreckte Bilder)
        await pg.evaluate("() => runProcess('ArcsinhStretch', procDefaults('ArcsinhStretch'))"); await pg.wait_for_function('() => !App.busy', timeout=60000)
        await pg.evaluate("() => openProcess('RawDevelop')"); await pg.wait_for_timeout(300)
        res = {}
        res['Gruppen'] = await pg.evaluate("() => [...App.dialogs.get('RawDevelop').root.querySelectorAll('details.prm-group > summary')].map(s => s.textContent)")
        res['sichtbare Farbmischer-Regler'] = await pg.evaluate("() => [...App.dialogs.get('RawDevelop').root.querySelectorAll('.prm')].filter(e => !e.hidden && /^p_RawDevelop_(hue|sat|lum)[A-Z]/.test((e.querySelector('input,select')||{}).id||'')).length")
        await pg.evaluate("() => { const d = App.dialogs.get('RawDevelop'); d.rtBox.checked = true; d.toggleRT(true); d.change('exposure', 0.4); d.change('contrast', 30); d.change('highlights', -40); d.change('clarity', 25); d.change('vibrance', 30); d.change('hslMode', 'lum'); d.change('lumBlue', -40); }")
        await pg.wait_for_timeout(1500)
        res['Echtzeit aktiv'] = await pg.evaluate("() => !!(activeView().rt && activeView().rt.canvas)")
        res['Farbmischer Luminanz sichtbar'] = await pg.evaluate("() => [...App.dialogs.get('RawDevelop').root.querySelectorAll('.prm')].filter(e => !e.hidden && /^p_RawDevelop_lum[A-Z]/.test((e.querySelector('input')||{}).id||'')).length")
        res['Kurvenkanäle'] = await pg.evaluate("() => [...App.dialogs.get('RawDevelop').root.querySelectorAll('.seg-btn')].map(b => b.textContent)")
        await pg.evaluate("() => [...App.dialogs.get('RawDevelop').root.querySelectorAll('button')].find(b => b.textContent === 'Automatisch').click()"); await pg.wait_for_timeout(600)
        res['Automatisch'] = await pg.evaluate("() => { const p = App.dialogs.get('RawDevelop').params; return { blacks: p.blacks, whites: p.whites, highlights: p.highlights, shadows: p.shadows }; }")
        await pg.screenshot(path=os.path.join(OUTDIR, 'raw_de.png'))
        before = await pg.evaluate("() => { const v = activeView(); return [v.img.ch[0][5000], v.img.ch[2][5000]]; }")
        await pg.evaluate("() => App.dialogs.get('RawDevelop').apply()"); await pg.wait_for_function('() => !App.busy', timeout=120000); await pg.wait_for_timeout(300)
        after = await pg.evaluate("() => { const v = activeView(); return [v.img.ch[0][5000], v.img.ch[2][5000]]; }")
        res['Pixel geändert'] = before != after
        res['Verlauf'] = await pg.evaluate("() => { const v = activeView(), e = v.hist[v.hIndex]; return e ? e.proc + ': ' + paramSummary(e.proc, e.params) : null; }")
        for lang in ['en', 'ru']:
            await pg.evaluate(f"setLanguage('{lang}')"); await pg.wait_for_timeout(400)
            await pg.evaluate("() => App.dialogs.get('RawDevelop').root.querySelectorAll('details.prm-group').forEach(d => d.open = true)")
            res[lang] = await pg.evaluate("() => [...App.dialogs.get('RawDevelop').root.querySelectorAll('label, option, .dlg-desc, summary, button')].filter(e => !e.closest('[hidden]')).map(e => e.textContent.trim()).filter(s => /[äöüßÄÖÜ]|Lichter|Tiefen|Klarheit|Dunst|Körnung|Farb|Schärf|Grenze|Kalibr/.test(s)).slice(0, 10)")
            await pg.screenshot(path=os.path.join(OUTDIR, f'raw_{lang}.png'))
        await pg.evaluate("setLanguage('de')")
        print(json.dumps(res, ensure_ascii=False, indent=0))
        ok = (len(res['Gruppen']) == 9 and res['sichtbare Farbmischer-Regler'] == 8 and res['Echtzeit aktiv'] and res['Farbmischer Luminanz sichtbar'] == 8
              and res['Kurvenkanäle'] == ['RGB', 'R', 'G', 'B'] and res['Pixel geändert'] and not res['en'] and not res['ru'] and not errs)
        print('Fehler:', errs[:5] if errs else ('keine' if ok else 'Prüfung fehlgeschlagen'))
        await b.close()
        sys.exit(0 if ok else 1)
asyncio.run(main())
