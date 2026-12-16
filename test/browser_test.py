import asyncio, json, sys, time
from playwright.async_api import async_playwright
import os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


URL = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
OUT = os.path.join(ROOT, 'test', 'out') + '/'

async def main(quick=False):
    async with async_playwright() as p:
        browser = await launch(p)
        errors = []
        page = await browser.new_page(viewport={'width': 1440, 'height': 900})
        page.on('console', lambda m: errors.append('console.' + m.type + ': ' + m.text) if m.type in ('error',) else None)
        page.on('pageerror', lambda e: errors.append('pageerror: ' + str(e)))
        t = time.time()
        await page.goto(URL)
        await page.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await page.evaluate('newSynthImage()')
        await page.wait_for_function('() => App.views.size >= 1 && !App.busy', timeout=60000)
        print('Start + Testbild: %.1f s' % (time.time() - t))
        await page.wait_for_timeout(600)
        await page.screenshot(path=OUT + 'shot_desktop.png')
        # Alle Prozesse durchlaufen
        res = await page.evaluate(r'''async () => {
          const out = [];
          const base = App.views.get('Testfeld');
          // Hilfsbilder
          setActive('Testfeld');
          await runProcess('ChannelExtraction', { space: 'RGB' });
          const ids = [...App.order];
          setActive('Testfeld');
          const special = {
            LinearFit: { reference: 'Testfeld' }, LRGBCombination: { lum: 'Testfeld_G' }, ChannelCombination: { ch0: 'Testfeld_R', ch1: 'Testfeld_G', ch2: 'Testfeld_B' },
            NarrowbandCombination: { ha: 'Testfeld_R', oiii: 'Testfeld_G', sii: 'Testfeld_B' }, ImageCalibration: { targets: ['Testfeld'] }, SubframeSelector: { targets: ['Testfeld_R', 'Testfeld_G'] },
            StarAlignment: { reference: 'Testfeld_R', targets: ['Testfeld_G'] }, ImageIntegration: { targets: ['Testfeld_R', 'Testfeld_G', 'Testfeld_B'] },
            TGVDenoise: { iterations: 40 }, Deconvolution: { iterations: 6 }, KILabor: { src: 'Testfeld', steps: 2, batch: 1, patch: '48' }, Debayer: { pattern: 'RGGB' }, PixelMath: { exprK: 'iif($T > med($T), $T, 0)' },
            GradientHDRComposition: { targets: ['Testfeld_R', 'Testfeld_G'] }, GradientMergeMosaic: { targets: ['Testfeld_R', 'Testfeld_G'] }, HDRComposition: { targets: ['Testfeld_R', 'Testfeld_G'] },
            Divide: { operand: 'Testfeld_G' }, DefectMap: { map: 'Testfeld_B' }, MergeCFA: { c0: 'Testfeld_R', c1: 'Testfeld_G', c2: 'Testfeld_B', c3: 'Testfeld_R' },
            DynamicAlignment: { reference: 'Testfeld_R', target: 'Testfeld_G', refPts: '100, 100; 400, 300', tgtPts: '102, 101; 402, 301' },
            LocalNormalization: { reference: 'Testfeld_R', targets: ['Testfeld_G'] }, DrizzleIntegration: { reference: 'Testfeld_R', targets: ['Testfeld_R', 'Testfeld_G'] },
            FastIntegration: { reference: 'Testfeld_R', targets: ['Testfeld_R', 'Testfeld_G', 'Testfeld_B'] }, CometAlignment: { targets: ['Testfeld_R', 'Testfeld_G'] }, StarRecombination: { stars: 'Testfeld' }, NarrowbandRGB: { ha: 'Testfeld_R', oiii: 'Testfeld_G' },
            PlanetaryStacking: { frames: ['Testfeld_R', 'Testfeld_G', 'Testfeld_B'], mode: 'surface', keep: 100, apSize: 64 }, PlanetaryExport: { frames: ['Testfeld_R', 'Testfeld_G', 'Testfeld_B'], mode: 'surface', target: 'views' }
          };
          const skip = new Set(['BatchPreprocessing', 'InverseFourierTransform', 'ImageIdentifier']); // beide in extra_browser_test.py mit passender Eingabe geprüft
          for (const id of Object.keys(PROCS)) {
            if (skip.has(id)) continue;
            const d = PROCS[id];
            const target = ['Debayer', 'CosmeticCorrection', 'SplitCFA', 'Divide', 'DefectMap'].includes(id) ? 'Testfeld_R' : 'Testfeld';
            setActive(target);
            const before = App.views.size, nerr = App.logs.filter(l => l.level === 'err').length;
            const p = procDefaults(id); if (d.init) d.init(p, App.views.get(target).img); Object.assign(p, special[id] || {});
            const t0 = performance.now();
            const r = await runProcess(id, p);
            const dt = performance.now() - t0;
            const errs = App.logs.filter(l => l.level === 'err').slice(nerr).map(l => l.msg);
            out.push({ id, ok: !!r && !errs.length, ms: Math.round(dt), err: errs.join(' | '), created: App.views.size - before });
            // aufräumen
            const v = App.views.get(target); if (v && v.hIndex > 0) await goHistory(v, 0);
            for (const vid of [...App.order]) if (!ids.includes(vid)) closeView(vid);
          }
          return out;
        }''')
        bad = [r for r in res if not r['ok']]
        for r in res:
            print(('  ✓ ' if r['ok'] else '  ✗ ') + r['id'], r['ms'], 'ms', r['err'])
        # Dialoge, Echtzeit und Vorschau
        dres = await page.evaluate(r'''async () => {
          const log = [];
          setActive('Testfeld');
          for (const id of ['HistogramTransformation', 'CurvesTransformation', 'GeneralizedHyperbolicStretch', 'ArcsinhStretch', 'DynamicBackgroundExtraction', 'DynamicCrop', 'PixelMath', 'ScreenTransferFunction', 'MultiscaleLinearTransform', 'BatchPreprocessing', 'DynamicPSF', 'ImageIntegration']) {
            try { const d = openProcess(id); log.push(id + ': offen'); } catch (e) { log.push(id + ': FEHLER ' + e.message); }
          }
          const ht = App.dialogs.get('HistogramTransformation'); WIDGETS.histogram.fromSTF(ht); ht.toggleRT(true);
          await new Promise(r => setTimeout(r, 600));
          log.push('Echtzeit HT: ' + (!!activeView().rt));
          ht.toggleRT(false);
          const mlt = App.dialogs.get('MultiscaleLinearTransform'); await mlt.previewRegion();
          log.push('Bereichsvorschau MLT: ' + (!!activeView().regionPreview));
          mlt.clearPreview();
          const dbe = App.dialogs.get('DynamicBackgroundExtraction'); dbe.params.samples = dbeAutoSamples(activeView().img, 12, 10, 1); WIDGETS.dbe.refresh(dbe);
          log.push('DBE-Proben: ' + dbe.params.samples.length);
          return log;
        }''')
        print('\n'.join('  ' + x for x in dres))
        await page.wait_for_timeout(300)
        await page.screenshot(path=OUT + 'shot_dialogs.png')
        # Batch mit Demo-Daten
        t = time.time()
        bres = await page.evaluate(r'''async () => {
          for (const d of [...App.dialogs.values()]) if (d.proc !== 'BatchPreprocessing') d.close();
          const d = App.dialogs.get('BatchPreprocessing');
          await WIDGETS.batch.demo(d);
          await d.apply();
          const v = App.views.get('batch_integration');
          return v ? { ok: true, w: v.img.w, h: v.img.h, nc: v.img.nc, views: [...App.order] } : { ok: false, logs: App.logs.slice(-15).map(l => l.msg) };
        }''')
        print('Batch: %.1f s' % (time.time() - t), json.dumps(bres)[:400])
        await page.wait_for_timeout(500)
        await page.screenshot(path=OUT + 'shot_batch.png')
        # Skript (Worker)
        sres = await page.evaluate(r'''async () => {
          const lines = [];
          await new Promise(res => { runScript(`const v = await S.active(); console.log('aktiv', v.id, v.w, v.h); const st = await S.stats(v.id); console.log('noise', st[0].noise > 0); const img = await S.getImage(v.id); for (const c of img.ch) for (let i = 0; i < c.length; i++) c[i] = Math.min(1, c[i] * 1.1); await S.setImage(v.id, img, 'Skripttest'); await S.run('Invert', {});`, (t, l) => { lines.push(l + ': ' + t); if (t.startsWith('■') || t.startsWith('✗')) res(); }); setTimeout(res, 20000); });
          return lines;
        }''')
        print('Skript:', sres)
        # Speichern (Fallback-Download)
        sv = await page.evaluate(r'''async () => { try { const v = activeView(); for (const f of ['fits32', 'xisf', 'tif16', 'png16', 'png8', 'jpg']) await exportView(v, f, 'test', f === 'png8' || f === 'jpg'); return 'ok'; } catch (e) { return 'FEHLER ' + e.message; } }''')
        print('Speichern:', sv)
        await page.close()
        # Mobil
        ctx = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        mp = await ctx.new_page()
        mp.on('pageerror', lambda e: errors.append('mobile pageerror: ' + str(e)))
        mp.on('console', lambda m: errors.append('mobile console.' + m.type + ': ' + m.text) if m.type == 'error' else None)
        await mp.goto(URL)
        await mp.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await mp.evaluate('newSynthImage()')
        await mp.wait_for_function('() => App.views.size >= 1 && !App.busy', timeout=60000)
        await mp.wait_for_timeout(500)
        await mp.screenshot(path=OUT + 'shot_mobile.png')
        await mp.evaluate("openProcess('CurvesTransformation')")
        await mp.wait_for_timeout(400)
        await mp.screenshot(path=OUT + 'shot_mobile_dialog.png')
        await mp.evaluate("App.dialogs.get('CurvesTransformation').close(); openDrawer('explorer')")
        await mp.wait_for_timeout(400)
        await mp.screenshot(path=OUT + 'shot_mobile_explorer.png')
        await browser.close()
        print('\nFehlgeschlagene Prozesse:', [b['id'] for b in bad])
        print('Browser-Fehler:', errors[:30])

asyncio.run(main())
