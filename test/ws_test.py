import asyncio, sys
from playwright.async_api import async_playwright
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


URL = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
OUT = os.path.join(ROOT, 'test', 'out') + '/'


async def main(mobile=False):
    tag = '_m' if mobile else ''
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
        await page.wait_for_timeout(400)
        r = await page.evaluate('''() => { const v = activeView(); const r = v.el.getBoundingClientRect(); return { n: document.querySelectorAll('.iw').length, w: Math.round(r.width), h: Math.round(r.height), cv: v.cv.width + 'x' + v.cv.height }; }''')
        print('Start:', r)
        # weitere Bilder: Duplikate + Kanäle
        await page.evaluate('''async () => { duplicateView(activeView()); setActive('Testfeld'); await runProcess('ChannelExtraction', { space: 'RGB' }); }''')
        await page.wait_for_timeout(300)
        n = await page.evaluate("() => [...App.order].length + ' Bilder, Fenster: ' + document.querySelectorAll('.iw:not([hidden])').length")
        print('Nach Erzeugen:', n)
        await page.evaluate("() => doAction('winTile')")
        await page.wait_for_timeout(400)
        lay = await page.evaluate('''() => [...App.order].map(id => { const v = App.views.get(id); return id + ':' + Math.round(v.win.x) + ',' + Math.round(v.win.y) + ' ' + Math.round(v.win.w) + 'x' + Math.round(v.win.h); })''')
        print('Nebeneinander:', lay)
        await page.screenshot(path=OUT + 'ws_tile%s.png' % tag)
        # Fenster per Titelleiste ziehen
        box = await page.evaluate("() => { const t = App.views.get('Testfeld').el.querySelector('.iw-title').getBoundingClientRect(); return [t.left + 40, t.top + 12]; }")
        before = await page.evaluate("() => [App.views.get('Testfeld').win.x, App.views.get('Testfeld').win.y]")
        if mobile:
            # Touch-Ziehen über Pointer-Events simulieren
            await page.evaluate('''([x, y]) => { const t = App.views.get('Testfeld').el.querySelector('.iw-title');
              const ev = (type, cx, cy) => t.dispatchEvent(new PointerEvent(type, { clientX: cx, clientY: cy, pointerId: 7, pointerType: 'touch', bubbles: true, isPrimary: true }));
              ev('pointerdown', x, y); ev('pointermove', x + 20, y + 30); ev('pointermove', x + 40, y + 60); ev('pointerup', x + 40, y + 60); }''', box)
        else:
            await page.mouse.move(box[0], box[1]); await page.mouse.down(); await page.mouse.move(box[0] + 60, box[1] + 50, steps=6); await page.mouse.up()
        after = await page.evaluate("() => [App.views.get('Testfeld').win.x, App.views.get('Testfeld').win.y]")
        print('Ziehen:', [round(x) for x in before], '→', [round(x) for x in after])
        # zu Symbol verkleinern, Symbol verschieben, wiederherstellen
        await page.evaluate("() => { const v = App.views.get('Testfeld_R'); minimizeWindow(v); }")
        await page.wait_for_timeout(250)
        ic = await page.evaluate("() => { const v = App.views.get('Testfeld_R'); const r = v.iconEl.getBoundingClientRect(); return { shown: !!v.iconEl && v.el.hidden, x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), label: v.iconEl.textContent, active: App.activeId }; }")
        print('Symbol:', ic)
        await page.evaluate("() => doAction('winMinAll')")
        await page.wait_for_timeout(300)
        await page.screenshot(path=OUT + 'ws_icons%s.png' % tag)
        icons = await page.evaluate("() => document.querySelectorAll('.iw-icon').length")
        print('Alle als Symbole:', icons)
        # Symbol antippen → Fenster wieder da
        await page.evaluate('''() => { const v = App.views.get('Testfeld_G'), t = v.iconEl, r = t.getBoundingClientRect();
          const ev = type => t.dispatchEvent(new PointerEvent(type, { clientX: r.left + 20, clientY: r.top + 20, pointerId: 3, pointerType: 'mouse', bubbles: true, isPrimary: true, button: 0 }));
          ev('pointerdown'); ev('pointerup'); }''')
        await page.wait_for_timeout(250)
        st = await page.evaluate("() => ({ active: App.activeId, visible: !App.views.get('Testfeld_G').el.hidden, icons: document.querySelectorAll('.iw-icon').length })")
        print('Nach Antippen:', st)
        await page.evaluate("() => doAction('winRestoreAll')"); await page.evaluate("() => doAction('winTile')")
        await page.wait_for_timeout(300)
        # Prozess auf aktives Fenster, Darstellung bleibt korrekt
        res = await page.evaluate('''async () => { setActive('Testfeld'); const r = await runProcess('Invert', {}); const v = activeView(); return { ok: !!r, hist: v.hist.length, title: v.el.querySelector('.iw-badges').innerHTML.includes('iw-dot') }; }''')
        print('Prozess:', res)
        # Maximieren und zurück
        mx = await page.evaluate('''() => { const v = activeView(); toggleMaxWindow(v); const a = v.el.getBoundingClientRect(), w = App.ws.getBoundingClientRect(); const full = Math.abs(a.width - w.width) < 2 && Math.abs(a.height - w.height) < 2; toggleMaxWindow(v); return full; }''')
        print('Maximieren füllt Arbeitsfläche:', mx)
        # DBE-Proben per Klick in das Fenster (Widget-Zeigerinteraktion)
        await page.evaluate("() => { setActive('Testfeld'); openProcess('DynamicBackgroundExtraction'); }")
        await page.wait_for_timeout(500)
        pt = await page.evaluate("() => { const c = App.views.get('Testfeld').cv.getBoundingClientRect(); return [c.left + c.width * 0.4, c.top + c.height * 0.45]; }")
        n0 = await page.evaluate("() => App.dialogs.get('DynamicBackgroundExtraction').params.samples.length")
        if not mobile:
            await page.mouse.click(pt[0], pt[1])
        else:
            await page.touchscreen.tap(pt[0], pt[1])
        await page.wait_for_timeout(300)
        n1 = await page.evaluate("() => App.dialogs.get('DynamicBackgroundExtraction').params.samples.length")
        print('DBE-Proben:', n0, '→', n1)
        await page.screenshot(path=OUT + 'ws_dbe%s.png' % tag)
        print('Fehler:', errs or 'keine')
        await b.close()

asyncio.run(main('--mobile' in sys.argv))
