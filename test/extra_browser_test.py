import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# Browser-Test der Zusatzprozesse: Dialoge öffnen, mit Standardwerten ausführen, Punkte-Widget antippen
import asyncio, json, sys
from playwright.async_api import async_playwright
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '.'))
from pwlaunch import launch
URL = 'file://' + os.path.join(ROOT, 'dist', 'index.html')
NEW = ['AutoHistogram','AdaptiveStretch','ExponentialTransformation','DigitalDevelopment','MultiscaleAdaptiveStretch','SampleFormatConversion','ACDNR','ATrousWaveletTransform',
       'MultiscaleMedianTransform','GREYCstoration','NoiseGenerator','SimplexNoise','FourierTransform','InverseFourierTransform','RestorationFilter','LarsonSekanina','GradientCorrection',
       'GradientHDRCompression','GradientHDRComposition','GradientMergeMosaic','HDRComposition','Divide','AssistedColorCalibration','Crop','DynamicCrop','SplitCFA','MergeCFA','DynamicAlignment',
       'DefectMap','Superbias','LocalNormalization','DrizzleIntegration','FastIntegration','CometAlignment','Annotation','CloneStamp','NewImage','NoOperation','ImageIdentifier','FITSHeader']
async def main():
    async with async_playwright() as p:
        b = await launch(p); pg = await b.new_page(viewport={'width': 1400, 'height': 900})
        errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL)
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        await pg.evaluate('newSynthImage()')
        await pg.wait_for_function('() => App.views.size >= 1 && !App.busy', timeout=60000)
        res = await pg.evaluate('''async (NEW) => {
          const out = [], base = 'Testfeld';
          setActive(base); await runProcess('Resample', { mode: 'percent', percent: 50 });
          await runProcess('ChannelExtraction', { space: 'RGB' }); setActive(base);
          const ids = [...App.views.keys()];
          const h0 = App.views.get(base).hIndex;
          const P = { InverseFourierTransform: null, GradientHDRComposition: { targets: [base + '_R', base + '_G'] }, GradientMergeMosaic: { targets: [base + '_R', base + '_G'] },
            HDRComposition: { targets: [base + '_R', base + '_G'] }, Divide: { operand: base }, MergeCFA: { c0: base + '_R', c1: base + '_G', c2: base + '_B', c3: base + '_R' },
            DynamicAlignment: { reference: base, target: base, refPts: '10, 10', tgtPts: '12, 11' }, DefectMap: { map: base + '_R' }, LocalNormalization: { reference: base, targets: [base] },
            DrizzleIntegration: { reference: base, targets: [base], scale: 2 }, FastIntegration: { reference: base, targets: [base] }, CometAlignment: { targets: [base, base], x0: 50, y0: 50, x1: 60, y1: 55 },
            SplitCFA: 'mono', Superbias: 'mono', ImageIdentifier: { id: 'umbenannt' } };
          for (const id of NEW) {
            const rec = { id };
            try {
              const d = openProcess(id); rec.dialog = !!d;
              if (d && d.widget === WIDGETS.points) { const v = activeView(); const ok = d.widget.pointer(d, 'down', 30.5, 40.5, v); rec.tap = ok; render(); }
              if (P[id] === null) { d && d.close && d.close(); out.push(rec); continue; }
              if (P[id] === 'mono') setActive(base + '_R'); else setActive(App.views.has(base) ? base : 'umbenannt');
              const before = App.views.size, r = await runProcess(id, P[id] && typeof P[id] === 'object' ? P[id] : {});
              rec.ok = !!r; rec.newViews = App.views.size - before;
              if (id === 'FourierTransform' && r) { const m = r.outputs[0].id, ph = r.outputs[1].id; const ri = await runProcess('InverseFourierTransform', { mag: m, phase: ph }); rec.inverse = !!ri; }
              if (d && d.close) d.close();
            } catch (e) { rec.err = e.message; }
            { const vb = App.views.get(base) || App.views.get('umbenannt'); if (vb && vb.hIndex > h0) await goHistory(vb, h0); }
            out.push(rec);
          }
          return { out, logErr: App.logs.filter(l => l.level === 'err').map(l => l.msg) };
        }''', NEW)
        bad = [r for r in res['out'] if not (r.get('ok') or r.get('dialog') and r['id'] == 'InverseFourierTransform') or r.get('err')]
        for r in res['out']: print(json.dumps(r, ensure_ascii=False))
        print('Fehlerhafte:', bad); print('Log-Fehler:', res['logErr']); print('Browser-Fehler:', errs)
        await pg.screenshot(path=os.path.join(ROOT, 'test', 'out', 'extra_browser.png'))
        await b.close()
asyncio.run(main())
