import asyncio, sys, json
from playwright.async_api import async_playwright
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


URL = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
OUT = os.path.join(ROOT, 'test', 'out') + '/'


async def main(langs, mobile=False, shots=True):
    async with async_playwright() as p:
        b = await launch(p)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844} if mobile else {'width': 1440, 'height': 900}, has_touch=mobile, is_mobile=mobile)
        page = await ctx.new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await page.goto(URL)
        await page.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await page.evaluate('newSynthImage()')
        await page.wait_for_function('() => App.views.size >= 1 && !App.busy', timeout=60000)
        report = {}
        for lang in langs:
            await page.evaluate(f"() => setLanguage('{lang}')")
            await page.wait_for_timeout(250)
            # Dialog öffnen, um Parameter-Beschriftungen zu prüfen
            await page.evaluate("() => { setActive('Testfeld'); openProcess('NoiseX'); }")
            await page.wait_for_timeout(400)
            info = await page.evaluate('''() => {
              const menu = [...document.querySelectorAll('#menubar .menu-btn')].map(b => b.textContent);
              const dlg = document.querySelector('.dlg, .proc-dialog, [class*="dialog"]');
              const labels = [...document.querySelectorAll('.prm-label, .prm label, .prm-name')].slice(0, 6).map(e => e.textContent.trim());
              // noch deutsche Texte im sichtbaren UI (grobe Suche nach Schlüsseln)
              const keys = new Set(I18N_KEYS), left = new Set();
              const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
              let n; while ((n = w.nextNode())) { const v = n.nodeValue.trim(); if (v && keys.has(v) && !n.parentElement.closest(SKIP_SEL) && n.parentElement.offsetParent !== null && i18nLookup(v) !== v) left.add(v); }
              return { lang: I18N.lang, html: document.documentElement.lang, title: document.title, menu, labels, untranslated: [...left].slice(0, 8) };
            }''')
            report[lang] = info
            if shots: await page.screenshot(path=OUT + 'i18n_%s%s.png' % (lang, '_m' if mobile else ''))
            await page.evaluate("() => { for (const d of [...App.dialogs.values()]) d.close(); }")
        # Hilfe in der letzten Sprache, dann zurück zu Deutsch
        await page.evaluate("() => doAction('help')"); await page.wait_for_timeout(300)
        helph = await page.evaluate("() => document.querySelector('.modal .modal-body').innerText.slice(0, 120)")
        if shots: await page.screenshot(path=OUT + 'i18n_help%s.png' % ('_m' if mobile else ''))
        await page.evaluate("() => { document.querySelectorAll('.modal-back').forEach(b => b.click()); setLanguage('de'); }")
        await page.wait_for_timeout(250)
        back = await page.evaluate("() => [...document.querySelectorAll('#menubar .menu-btn')].map(b => b.textContent).join(' | ')")
        for k, v in report.items(): print(k, json.dumps(v, ensure_ascii=False))
        print('Hilfe:', helph.replace('\n', ' '))
        print('zurück auf Deutsch:', back)
        print('Fehler:', errs or 'keine')
        await b.close()

langs = [a for a in sys.argv[1:] if not a.startswith('--')] or ['en']
asyncio.run(main(langs, '--mobile' in sys.argv, '--noshots' not in sys.argv))
