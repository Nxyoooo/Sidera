# Rechen-Thread (src/79w_worker.js, src/80w_ui_compute.js): jeder Prozess liefert im Worker dasselbe wie im Hauptthread
# (Bild, Ausgaben, FITS-Kopf, Fehlermeldung), mit Maske und Vorschaubereich; Verlauf rekonstruieren, Echtzeitvorschau,
# KI-Modelle über das Hauptfenster, Abbruch (auch ohne Antwort des Workers) und eine flüssige Oberfläche während langer Prozesse.
# Aufruf: python3 test/ui/worker_ui.py [Prozess,Prozess,…]   („-“ = nur Zusatzprüfungen)
import asyncio, json, os, sys, http.server, threading
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(self, *a): pass

# Läuft im Browser: Prozess einmal im Hauptthread, einmal im Worker; Ergebnis als Prüfsummen zurück
HELPERS = r"""() => {
  window.__errs = [];
  const log0 = log; window.log = (m, l) => { if (l === 'err') window.__errs.push(String(m)); return log0(m, l); };
  const sum = img => { if (!img) return null; let s = 0, s2 = 0, nan = 0; for (const c of img.ch) for (let i = 0; i < c.length; i++) { const v = c[i]; if (v !== v) nan++; else { s += v; s2 += v * v * (i % 7 + 1); } } return { w: img.w, h: img.h, nc: img.nc, s, s2, nan }; };
  const diff = (a, b) => { if (!a || !b) return a === b ? 0 : 1; if (a.w !== b.w || a.h !== b.h || a.nc !== b.nc) return 1; let d = 0; for (let c = 0; c < a.nc; c++) { const x = a.ch[c], y = b.ch[c]; for (let i = 0; i < x.length; i++) { const e = Math.abs(x[i] - y[i]); if (e > d || (e !== e && x[i] === x[i])) d = e !== e ? 1 : e; } } return d; };
  window.__diff = diff; window.__sum = sum;
  window.__runBoth = async (proc, base, o = {}) => {
    const out = {};
    for (const mode of ['main', 'worker']) {
      App.settings.worker = mode === 'worker';
      for (const id of [...App.views.keys()]) closeView(id);
      const v = addView(base.clone(), { id: 'T', activate: true, autoSTF: false });
      if (o.mask) { const m = addView(o.mask.clone(), { id: 'M', activate: false, autoSTF: false }); v.mask = { id: 'M', inverted: !!o.maskInv }; setActive('T'); }
      if (o.extra) for (const [id, im] of Object.entries(o.extra)) addView(im.clone(), { id, activate: false, autoSTF: false });
      setActive('T');
      const before = new Set(App.views.keys()); window.__errs = [];
      const st0 = { ...Compute.stats, fallback: Compute.stats.fallback.length };
      const t0 = performance.now();
      const res = await runProcess(proc, o.params || null, o.region ? { region: o.region } : {});
      const t = performance.now() - t0;
      const newv = [...App.views.keys()].filter(id => !before.has(id)).sort();
      out[mode] = { res, t, img: (o.region ? (res && res.img) : v.img), outs: newv.map(id => App.views.get(id).img), outIds: newv, fits: JSON.stringify(v.fits || []), err: window.__errs.slice(),
        where: Compute.stats.worker > st0.worker ? 'worker' : Compute.stats.fallback.length > st0.fallback ? 'fallback:' + Compute.stats.fallback[Compute.stats.fallback.length - 1] : 'main',
        stf: v.stf.enabled, nhist: v.hist.length, keys: res ? Object.keys(res).sort().join(',') : null, overlay: res && res.overlay ? JSON.stringify(res.overlay).length : 0 };
    }
    App.settings.worker = true;
    const a = out.main, b = out.worker;
    const r = { proc, tMain: Math.round(a.t), tWorker: Math.round(b.t), where: b.where, problems: [] };
    if (a.where !== 'main') r.problems.push('Hauptthread-Lauf nicht im Hauptthread: ' + a.where);
    if (JSON.stringify(a.err) !== JSON.stringify(b.err)) r.problems.push('Fehler verschieden: ' + JSON.stringify(a.err) + ' / ' + JSON.stringify(b.err));
    const d = diff(a.img, b.img); r.d = d; if (d > (o.tol || 0)) r.problems.push('Bild weicht ab: ' + d);
    if (a.outs.length !== b.outs.length) r.problems.push('Anzahl Ausgaben: ' + a.outs.length + ' / ' + b.outs.length);
    else a.outs.forEach((im, i) => { const e = diff(im, b.outs[i]); if (e > (o.tol || 0)) r.problems.push('Ausgabe ' + a.outIds[i] + ' weicht ab: ' + e); });
    if (JSON.stringify(a.outIds) !== JSON.stringify(b.outIds)) r.problems.push('Ausgabe-Namen: ' + a.outIds + ' / ' + b.outIds);
    if (a.fits !== b.fits) r.problems.push('FITS-Kopf verschieden');
    if (a.keys !== b.keys) r.problems.push('Ergebnisfelder: ' + a.keys + ' / ' + b.keys);
    if (a.overlay !== b.overlay) r.problems.push('Overlay verschieden');
    if (a.stf !== b.stf || a.nhist !== b.nhist) r.problems.push('STF/Verlauf verschieden');
    r.err = a.err[0] || '';
    return r;
  };
}"""

async def main():
    only = sys.argv[1].split(',') if len(sys.argv) > 1 else None
    extras = not only or '-' in only  # „-“: nur die Zusatzprüfungen ohne die Prozessliste
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    URL = f'http://127.0.0.1:{srv.server_address[1]}/index.html?nosplash'
    bad, errs = [], []
    def check(name, cond, info=''):
        print(('ok   ' if cond else 'FEHL ') + name + (f' – {info}' if info and not cond else ''), flush=True)
        if not cond: bad.append(f'{name}: {info}')
    async with async_playwright() as p:
        b = await launch(p)
        pg = await b.new_page(viewport={'width': 1400, 'height': 900})
        pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(URL)
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        check('Kern als eigenes Skript', await pg.evaluate("() => !!document.getElementById('sidera-core') && document.getElementById('sidera-core').textContent.includes('function wkPack')"))
        check('Worker startet', await pg.evaluate("() => computeStart()"))
        await pg.evaluate(HELPERS)
        await pg.evaluate("""() => { window.__base = synthScene({ w: 256, h: 192, seed: 11 }).img; window.__mono = window.__base.clone(); window.__mono.ch = [window.__base.ch[1].slice()]; window.__mono.nc = 1;
          const m = new Img(256, 192, 1); for (let y = 0; y < 192; y++) for (let x = 0; x < 256; x++) m.ch[0][y * 256 + x] = clamp01((x - 60) / 120); window.__mask = m; }""")
        # ---------- Alle Prozesse: Hauptthread = Worker ----------
        procs = await pg.evaluate("() => Object.values(PROCS).map(d => ({ id: d.id, kind: d.kind, main: !!d.main, cat: d.cat }))")
        skip = {'KILabor', 'PlanetaryStacking', 'PlanetaryExport', 'Annotation'}  # laufen absichtlich im Hauptthread (def.main)
        n_worker = n_ok = 0; slow = []
        for d in procs:
            if only and d['id'] not in only: continue
            if d['id'] in skip:
                check(d['id'] + ' bleibt im Hauptthread', d['main']); continue
            r = await pg.evaluate("async id => { const x = await __runBoth(id, __base); return x; }", d['id'])
            if r['where'] == 'worker': n_worker += 1
            if not r['err']: n_ok += 1
            info = '; '.join(r['problems'])
            # erwartete Ablehnungen (Fehler wie im Hauptthread) sind in Ordnung
            check(f"{d['id']} gleich ({r['where']}, {r['tMain']}/{r['tWorker']} ms){' – ' + r['err'][:60] if r['err'] else ''}", not r['problems'], info)
            if not r['err'] and not r['where'].startswith('worker'): slow.append(d['id'] + ' → ' + r['where'])
        if not only:
            check(f'alle fehlerfreien Prozesse im Worker ({n_worker} von {n_ok})', n_worker == n_ok and n_ok > 60, f'{n_worker} von {n_ok}')
            check('kein Prozess ohne Fehler fiel in den Hauptthread zurück', not slow, '; '.join(slow[:12]))
        # ---------- Graustufen, Maske, Vorschaubereich, Referenzbilder ----------
        for proc in (['ColorSaturation', 'MultiscaleLinearTransform', 'Convolution'] if extras else []):
            r = await pg.evaluate("async p => __runBoth(p, __base, { mask: __mask, maskInv: true })", proc)
            check(f'{proc} mit Maske (invertiert) gleich', not r['problems'] and r['where'] == 'worker', '; '.join(r['problems']) + ' ' + r['where'])
            r = await pg.evaluate("async p => __runBoth(p, __base, { region: { x: 40, y: 30, w: 120, h: 90 }, mask: __mask })", proc)
            check(f'{proc} Vorschaubereich gleich', not r['problems'] and r['where'] == 'worker', '; '.join(r['problems']) + ' ' + r['where'])
        if extras:
            r = await pg.evaluate("async () => __runBoth('MultiscaleLinearTransform', __mono)")
            check('Graustufenbild gleich', not r['problems'] and r['where'] == 'worker', '; '.join(r['problems']))
            r = await pg.evaluate("async () => __runBoth('LinearFit', __base, { extra: { Ref: synthScene({ w: 256, h: 192, seed: 12 }).img }, params: { reference: 'Ref' } })")
            check('Referenzbild (LinearFit) gleich', not r['problems'] and r['where'] == 'worker', '; '.join(r['problems']) + ' ' + r['where'])
            r = await pg.evaluate("async () => __runBoth('PixelMath', __base, { extra: { Zwei: synthScene({ w: 256, h: 192, seed: 13 }).img }, params: { exprK: '0.5*T + 0.5*Zwei' } })")
            check('PixelMath mit zweitem Bild gleich', not r['problems'] and r['where'] == 'worker' and not r['err'], '; '.join(r['problems']) + ' ' + r['where'] + ' ' + r['err'])
            # ---------- Verlauf rekonstruieren (Zwischenstand ohne Speicher) ----------
            h = await pg.evaluate("""async () => {
              const out = {};
              for (const mode of ['main', 'worker']) {
                App.settings.worker = mode === 'worker'; for (const id of [...App.views.keys()]) closeView(id);
                const v = addView(__base.clone(), { id: 'H', autoSTF: false });
                await runProcess('MultiscaleLinearTransform', null); await runProcess('ColorSaturation', null); await runProcess('Invert', null);
                const ref = v.hist[2].snap; v.hist[1].snap = null; v.hist[2].snap = null;
                const w0 = Compute.stats.worker; await goHistory(v, 2);
                out[mode] = { d: __diff(ref, v.img), w: Compute.stats.worker - w0 };
              }
              App.settings.worker = true; return out; }""")
            check('Verlauf: Rekonstruktion im Worker gleich', h['worker']['d'] == 0 and h['main']['d'] == 0, json.dumps(h))
            # ---------- Echtzeitvorschau im Worker ----------
            rt = await pg.evaluate("""async () => {
              for (const id of [...App.views.keys()]) closeView(id);
              const v = addView(synthScene({ w: 1200, h: 900, seed: 3 }).img, { id: 'R' });
              openProcess('PlanetaryWavelets'); const d = App.dialogs.get('PlanetaryWavelets'); d.params.g1 = 3; d.params.g2 = 2;
              d.rt = true; d._rtWorker = false; await d.computeRT(); const a = v.rt && v.rt.canvas.getContext('2d').getImageData(0, 0, v.rt.canvas.width, v.rt.canvas.height).data;
              d._rtWorker = true; await d.computeRT(); await d.computeRT(); const b = v.rt && v.rt.canvas.getContext('2d').getImageData(0, 0, v.rt.canvas.width, v.rt.canvas.height).data;
              let mx = 0; if (a && b) for (let i = 0; i < a.length; i++) mx = Math.max(mx, Math.abs(a[i] - b[i]));
              const ok = d._rtWorker; d.toggleRT(false); d.close && d.close();
              return { mx, same: !!(a && b && a.length === b.length), ok }; }""")
            check('Echtzeitvorschau im Worker gleich', rt['same'] and rt['mx'] <= 1 and rt['ok'], json.dumps(rt))
            # ---------- KI: Modell kommt aus dem Hauptfenster, gewählte Version gilt ----------
            r = await pg.evaluate("async () => __runBoth('Lenis', synthScene({ w: 160, h: 120, seed: 4 }).img)")
            check('Lenis (KI-Modell per Anfrage) gleich', not r['problems'] and r['where'] == 'worker', '; '.join(r['problems']) + ' ' + r['where'])
            # ---------- Abbruch (1000 Iterationen: mit dem Rust-Kern wäre die Voreinstellung vor dem Abbruch fertig) ----------
            c = await pg.evaluate("""async () => {
              for (const id of [...App.views.keys()]) closeView(id);
              addView(synthScene({ w: 2000, h: 1400, seed: 8 }).img, { id: 'C' });
              const t0 = performance.now(); const pr = runProcess('TGVDenoise', { iterations: 1000 });
              await new Promise(r => setTimeout(r, 1200)); App.busy && App.busy.cancel();
              const res = await pr; const t = performance.now() - t0;
              const again = await runProcess('Invert', null);
              return { res: res === null, t: Math.round(t), busy: !!App.busy, again: !!again, hist: App.views.get('C').hist.length }; }""")
            check('Abbruch beendet den Prozess', c['res'] and c['t'] < 5000 and not c['busy'], json.dumps(c))
            check('nach Abbruch läuft der nächste Prozess', c['again'] and c['hist'] == 2, json.dumps(c))
            # Worker antwortet nicht (lange Schleife ohne job.step) → wird beendet und neu gestartet
            k = await pg.evaluate("""async () => {
              // Abbruch-Nachricht verschlucken: so wirkt der Worker, als hinge er in einer langen Schleife
              await computeStart(); const w = Compute.w, pm = w.postMessage.bind(w); w.postMessage = (m, tr) => (m && m.type === 'cancel' ? undefined : pm(m, tr));
              const gen = Compute.gen;
              const pr = runProcess('TGVDenoise', { iterations: 1000 });
              await new Promise(r => setTimeout(r, 600)); App.busy && App.busy.cancel();
              const t0 = performance.now(); const res = await pr; const t = performance.now() - t0;
              const again = await runProcess('Invert', null);
              return { res: res === null, t: Math.round(t), again: !!again, gen: Compute.gen - gen }; }""")
            check('Worker ohne Antwort wird beendet', k['res'] and k['t'] < 4000, json.dumps(k))
            check('danach neuer Worker', k['again'] and k['gen'] >= 1, json.dumps(k))
            # ---------- Oberfläche bleibt flüssig ----------
            g = await pg.evaluate("""async () => {
              for (const id of [...App.views.keys()]) closeView(id);
              addView(synthScene({ w: 2400, h: 1600, seed: 9 }).img, { id: 'G' });
              await new Promise(r => setTimeout(r, 800));
              const gaps = []; let last = performance.now(), on = true; const f = () => { const t = performance.now(); gaps.push(t - last); last = t; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f);
              await runProcess('HDRMultiscaleTransform', null); await runProcess('StarRemoval', null);
              on = false; await new Promise(r => setTimeout(r, 100));
              return { max: Math.round(Math.max(...gaps.slice(2))), n: gaps.length }; }""")
            check('max. Bildlücke während langer Prozesse < 250 ms', g['max'] < 250, json.dumps(g))
            # ---------- Dateien im Worker einlesen (FITS, XISF, TIFF, PNG) ----------
            fo = await pg.evaluate(r"""async () => {
              const img = synthScene({ w: 1600, h: 1100, seed: 21 }).img, out = {};
              const files = { 'a.fits': writeFITS(img, [['OBJECT', 'M42', '']]), 'a.xisf': writeXISF(img), 'a.tif': writeTIFF(img, 16), 'a.png': await writePNG(img, 16) };
              for (const [name, data] of Object.entries(files)) {
                const r = {};
                for (const mode of ['main', 'worker']) {
                  App.settings.worker = mode === 'worker'; const f0 = Compute.stats.fallback.length;
                  const res = await readImageFile(new File([data], name));
                  r[mode] = { img: res.img, fits: JSON.stringify(res.fits || []), stf: res.stfAuto || null, fb: Compute.stats.fallback.length - f0 };
                }
                const v1 = addView(r.main.img.clone(), { id: 'S1', activate: false }), v2 = addView(r.worker.img.clone(), { id: 'S2', activate: false, stfAuto: r.worker.stf });
                out[name] = { d: __diff(r.main.img, r.worker.img), fits: r.main.fits === r.worker.fits, stf: !!r.worker.stf && JSON.stringify(v1.stf) === JSON.stringify(v2.stf), fb: r.worker.fb };
                closeView(v1.id); closeView(v2.id);
              }
              // Oberfläche während des Einlesens einer großen Datei
              App.settings.worker = true;
              const big = writeFITS(synthScene({ w: 4000, h: 3000, seed: 2 }).img), gaps = []; let last = performance.now(), on = true;
              const f = () => { const t = performance.now(); gaps.push(t - last); last = t; if (on) requestAnimationFrame(f); }; requestAnimationFrame(f);
              await openFiles([new File([big], 'gross.fits')]); on = false;
              out.gap = Math.round(Math.max(...gaps.slice(2))); out.opened = [...App.views.keys()].some(k => k.startsWith('gross'));
              return out; }""")
            for name in ['a.fits', 'a.xisf', 'a.tif', 'a.png']:
                r = fo[name]; check(f'{name}: im Worker eingelesen, gleich (Bild, FITS-Kopf, Auto-STF)', r['d'] == 0 and r['fits'] and r['stf'] and r['fb'] == 0, json.dumps(r))
            check('große FITS-Datei öffnen ohne Hängen', fo['opened'] and fo['gap'] < 300, json.dumps({'gap': fo['gap'], 'opened': fo['opened']}))
            # ---------- Ausschalten in den Einstellungen ----------
            o = await pg.evaluate("""async () => { App.settings.worker = false; const w0 = Compute.stats.worker; await runProcess('Invert', null); const r = Compute.stats.worker === w0; App.settings.worker = true; return r; }""")
            check('Einstellung „Rechen-Thread“ aus → Hauptthread', o)
        check('keine Seitenfehler', not errs, '; '.join(errs[:3]))
        await b.close()
    srv.shutdown()
    print('\n' + ('ALLES OK' if not bad else f'{len(bad)} FEHLER:\n' + '\n'.join(bad)))
    sys.exit(1 if bad else 0)

asyncio.run(main())
