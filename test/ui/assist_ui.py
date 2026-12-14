# Bearbeitungs-Assistent: alle acht Schritte automatisch, Tonkurve-Dialog, Übersetzung der Karte,
# Rotlicht-Modus und Reel-Aufnahme (Hochformat-Video)
import asyncio, json, os
from playwright.async_api import async_playwright
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUT, exist_ok=True)

JS_GERMAN = '''() => { const bad = new Set(), card = document.querySelector('#assist'); const w = document.createTreeWalker(card, 4); let n;
  while ((n = w.nextNode())) { const v = n.nodeValue.trim(); if (!v || n.parentElement.offsetParent === null) continue;
    if (/[äöüßÄÖÜ]|\\b(der|die|das|und|mit|Schritt|Schritten|Weiter|Zurück|Überspringen|Automatisch|Sterne|Himmel|Nebel)\\b/.test(v)) bad.add(v.slice(0, 70)); }
  return [...bad]; }'''

async def main():
    async with async_playwright() as p:
        b = await launch(p); pg = await b.new_page(viewport={'width': 1440, 'height': 900}); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto('file://' + os.path.join(ROOT, 'dist', 'index.html'))
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await pg.evaluate('newSynthImage()'); await pg.wait_for_function('() => App.views.size >= 1 && !App.busy', timeout=60000)
        await pg.click('#qAssist'); await pg.wait_for_timeout(300)
        head = await pg.evaluate("() => document.querySelector('#assist .as-count').textContent")
        assert head.replace(' ', '') == '01/08', head
        await pg.evaluate('assistRunAll()')
        await pg.wait_for_function('() => App.assist && !App.assist.busy && !App.busy', timeout=900000)
        rec = await pg.evaluate("() => App.assist.rec.map((r, i) => ASSIST_STEPS[i].id + ':' + (r ? (r.skipped ? 'skip' : (r.procs || []).join('+')) : '-'))")
        print('Schritte:', '  '.join(rec))
        assert all(not r.endswith(':-') for r in rec), rec
        done = await pg.evaluate('() => App.assist.rec.filter(r => r && !r.skipped).length')
        assert done >= 5, done
        tone = await pg.evaluate("() => { const r = App.assist.rec[5]; return r && !r.skipped && (r.procs || []).includes('ToneCurve') && !!r.curve; }")
        assert tone, 'Tonkurve ohne Kurve aufgezeichnet'
        await pg.evaluate('assistEnter(5)'); await pg.wait_for_timeout(300)
        await pg.screenshot(path=os.path.join(OUT, 'assist_tone.png'))
        # Übersetzung der Karte
        for lang in ['en', 'ru']:
            await pg.evaluate(f"setLanguage('{lang}')"); await pg.evaluate('renderAssistant()'); await pg.wait_for_timeout(250)
            left = await pg.evaluate(JS_GERMAN)
            print(lang, 'Titel:', await pg.evaluate("() => document.querySelector('#assist .as-title').textContent"), '| deutsch übrig:', left)
            assert not left, left
        await pg.evaluate("setLanguage('de')")
        # Tonkurve-Dialog: Widget zeichnet Histogramm + Kurve, Ziehen schaltet auf manuellen Drehpunkt
        info = await pg.evaluate('''async () => { const d = openProcess('ToneCurve'); await new Promise(r => setTimeout(r, 300));
          const cv = d.state.cv, r = cv.getBoundingClientRect();
          const ev = (t, x, y) => cv.dispatchEvent(new PointerEvent(t, { clientX: r.left + x * r.width, clientY: r.top + y * r.height, bubbles: true, pointerId: 1 }));
          ev('pointerdown', 0.5, 0.5); ev('pointermove', 0.6, 0.4); ev('pointerup', 0.6, 0.4);
          const o = { mode: d.params.pivotMode, pivot: d.params.pivot, info: d.state.info.textContent }; d.close(); return o; }''')
        print('Tonkurve-Dialog:', json.dumps(info, ensure_ascii=False))
        assert info['mode'] == 'manual' and abs(info['pivot'] - 0.6) < 0.02, info
        # Rotlicht
        night = await pg.evaluate("() => { doAction('night'); const on = document.documentElement.classList.contains('rotlicht'); doAction('night'); return [on, document.documentElement.classList.contains('rotlicht')]; }")
        assert night == [True, False], night
        # Reel (2 s je Schritt)
        r = await pg.evaluate('''async () => { const cv = document.createElement('canvas'); cv.width = 1080; cv.height = 1920; const mime = reelMime();
          if (!mime) return { mime: null }; const blob = await recordReel(cv, { title: 'Testfeld', sec: 2, mime }, () => {}, () => {});
          return { mime, size: blob ? blob.size : 0, type: blob ? blob.type : '' }; }''')
        print('Reel:', r)
        assert r['mime'] and r['size'] > 50000 and r['type'].startswith('video/'), r
        print('Fehler:', errs)
        assert not errs, errs
        await b.close()

asyncio.run(main())
