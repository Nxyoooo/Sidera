import asyncio, sys, time
from playwright.async_api import async_playwright
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


URL = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
OUT = os.path.join(ROOT, 'test', 'out') + '/'


async def main(mobile=False):
    async with async_playwright() as p:
        browser = await launch(p)
        ctx = await browser.new_context(viewport={'width': 390, 'height': 844} if mobile else {'width': 1440, 'height': 900}, accept_downloads=True)
        page = await ctx.new_page()
        errors = []
        page.on('console', lambda m: errors.append('console.' + m.type + ': ' + m.text) if m.type == 'error' else None)
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        await page.goto(URL)
        await page.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await page.evaluate('newSynthImage()')
        await page.wait_for_function('() => App.views.size >= 1 && !App.busy', timeout=60000)
        info = await page.evaluate('() => ({ w: activeView().img.w, h: activeView().img.h, cores: navigator.hardwareConcurrency, menu: menuModel().map(m => m.label).join(" | ") })')
        print('Testbild', info)
        res = await page.evaluate(r'''async () => {
          const out = [];
          for (const id of ['Lenis', 'Caelum', 'Acies']) {
            setActive('Testfeld');
            const t0 = performance.now(), before = App.views.size, nerr = App.logs.filter(l => l.level === 'err').length;
            const r = await runProcess(id, {});
            const errs = App.logs.filter(l => l.level === 'err').slice(nerr).map(l => l.msg);
            out.push({ id, ok: !!r && !errs.length, ms: Math.round(performance.now() - t0), err: errs.join(' | '), created: App.views.size - before, pool: _aiPool ? _aiPool.workers.length : 0 });
            const v = App.views.get('Testfeld'); if (v && v.hIndex > 0) await goHistory(v, 0);
          }
          return out;
        }''')
        for r in res: print(('  ✓ ' if r['ok'] else '  ✗ ') + r['id'], r['ms'], 'ms', 'Worker:', r['pool'], 'neu:', r['created'], r['err'])
        # KI-Labor: Dialog, kurzes Training je Modus
        await page.evaluate("() => { setActive('Testfeld'); openProcess('KILabor'); }")
        await page.wait_for_timeout(500)
        await page.screenshot(path=OUT + ('shot_ailab_m.png' if mobile else 'shot_ailab.png'))
        tr = await page.evaluate(r'''async () => {
          const out = [];
          setActive('Testfeld');
          await runProcess('ChannelExtraction', { space: 'RGB' });
          setActive('Testfeld');
          await runProcess('Caelum', { stars: false });   // sternlose Version als Ziel
          const v = App.views.get('Testfeld');
          const sl = v.img.clone(); await goHistory(v, 0);
          addView(sl, { id: 'Testfeld_sl', activate: false });
          const d = App.dialogs.get('KILabor');
          const cases = [['noise', { modeNoise: 'ne2ne', src: 'Testfeld' }], ['noise', { modeNoise: 'n2n', src: 'Testfeld_R', tgt: 'Testfeld_G' }], ['noise', { modeNoise: 'synthnoise', src: 'Testfeld' }],
                         ['star', { modeStar: 'pair', src: 'Testfeld', tgt: 'Testfeld_sl' }], ['star', { modeStar: 'synthstars', src: 'Testfeld_sl' }], ['blur', { modeBlur: 'blur', src: 'Testfeld' }]];
          for (const [net, extra] of cases) {
            d.setParams(Object.assign({ net, steps: 3, batch: 2, patch: '48' }, extra));
            const t0 = performance.now(), nerr = App.logs.filter(l => l.level === 'err').length;
            const r = await runProcess('KILabor', d.params);
            const errs = App.logs.filter(l => l.level === 'err').slice(nerr).map(l => l.msg);
            out.push({ net, mode: aiModeOf(d.params), ok: !!r && !errs.length, ms: Math.round(performance.now() - t0), err: errs.join(' | '), hist: d.state.hist.length, custom: !!aiNewest(net, 'eigen'), status: d.state.status.textContent.slice(0, 90) });
          }
          return out;
        }''')
        for r in tr: print(('  ✓ ' if r['ok'] else '  ✗ ') + 'KILabor %s/%s' % (r['net'], r['mode']), r['ms'], 'ms', 'Kurve:', r['hist'], 'eigen:', r['custom'], '|', r['status'], r['err'])
        await page.wait_for_timeout(300)
        await page.screenshot(path=OUT + ('shot_ailab2_m.png' if mobile else 'shot_ailab2.png'))
        # Eigenes Modell wird nach Neuladen aus IndexedDB verwendet
        await page.reload()
        await page.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await page.evaluate('newSynthImage()')
        await page.wait_for_function('() => App.views.size >= 1 && !App.busy', timeout=60000)
        per = await page.evaluate(r'''async () => { const r = await aiGetModel('noise', 'auto'); return { source: r.source, steps: r.meta.steps, label: aiModelLabel(r) }; }''')
        print('  nach Neuladen:', per)
        # Export als Download
        async with page.expect_download(timeout=20000) as dl:
            await page.evaluate("() => aiExportModel('noise')")
        d = await dl.value
        print('  Export:', d.suggested_filename)
        path = OUT + 'export_test.json'
        await d.save_as(path)
        # Import derselben Datei (Dateiauswahl simulieren)
        imp = await page.evaluate(r'''async (txt) => { const f = new File([txt], 'x.json', { type: 'application/json' }); const { net, rec } = await aiImportModel(f); return { net, id: rec.id, src: rec.source, eigene: aiVersions(net).filter(r => r.kind === 'eigen').length }; }''', open(path, encoding='utf-8').read())
        print('  Import:', imp)
        # eigene Versionen löschen → wieder die Werksversion
        rst = await page.evaluate(r'''async () => { for (const net of ['noise', 'star', 'blur']) for (const r of aiVersions(net)) if (r.kind === 'eigen') await aiDeleteVersion(net, r.id); return (await aiGetModel('noise', 'auto')).source; }''')
        print('  nach Zurücksetzen:', rst)
        # Halbstapel in ImageIntegration
        hs = await page.evaluate(r'''async () => {
          setActive('Testfeld'); await runProcess('ChannelExtraction', { space: 'RGB' });
          const base = [...App.order].filter(i => /_[RGB]$/.test(i)).slice(0, 3); addView(App.views.get(base[0]).img.clone(), { id: 'Testfeld_R2', activate: false });
          const ids = base.concat(['Testfeld_R2']);
          const r = await runProcess('ImageIntegration', { targets: ids, halves: true, name: 'hs' });
          return { ids, ok: !!r, views: [...App.order].filter(i => i.startsWith('hs')) };
        }''')
        print('  Halbstapel:', hs)
        print('Fehler:', errors if errors else 'keine')
        await browser.close()
        checks = [('eigenes Modell nach Neuladen aktiv', per['source'] == 'eigen'), ('Import legt eigene Version an', imp['src'] == 'eigen' and imp['eigene'] >= 2),
                  ('nach Löschen wieder Werksversion', rst == 'werk')]
        for name, good in checks: print(('  ✓ ' if good else '  ✗ ') + name)
        return not errors and all(r['ok'] for r in res) and all(r['ok'] for r in tr) and all(g for _, g in checks)

ok = asyncio.run(main('--mobile' in sys.argv))
print('ERGEBNIS:', 'OK' if ok else 'FEHLER')
sys.exit(0 if ok else 1)
