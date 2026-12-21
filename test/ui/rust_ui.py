# Rust-Rechenkern im Browser (src/11_rust.js): läuft im Haupt- und im Rechen-Thread; ohne WebAssembly rechnet JavaScript dasselbe.
# Dazu: Der gedrehte Rahmen von DynamicCrop zeigt genau den Ausschnitt, den der Prozess liefert, und seine Griffe lassen sich fassen.
# Aufruf: python3 test/ui/rust_ui.py
import asyncio, functools, http.server, json, os, sys, threading
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from playwright.async_api import async_playwright
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(self, *a): pass

RUN = """async () => {
  const out = {}, img = synthScene({ w: 320, h: 240, seed: 6 }).img;
  for (const id of ['MultiscaleLinearTransform', 'MorphologicalTransformation', 'TGVDenoise', 'Lenis']) for (const worker of [true, false]) {
    App.settings.worker = worker; for (const k of [...App.views.keys()]) closeView(k);
    const v = addView(img.clone(), { id: 'T' }), n0 = Compute.stats.worker; await runProcess(id, null);
    out[id + (worker ? ' (Rechen-Thread)' : ' (Hauptthread)')] = { px: Array.from({ length: 2000 }, (_, i) => v.img.ch[i % 3][(i * 7919) % v.img.n]), worker: Compute.stats.worker > n0, hist: v.hist.length };
  }
  App.settings.worker = true;
  return { out, kern: !!rsKernel(), err: RS.error, fails: RS.k ? RS.k.stats().fails : 0 }; }"""

# Rahmen bei 25°: Punkt an der gezeichneten rechten Kante fassen, ziehen; danach Eckpunkte des Rahmens gegen das Ergebnis prüfen
CROP = """async () => {
  for (const k of [...App.views.keys()]) closeView(k);
  const im = new Img(400, 300, 1); im.ch[0].fill(0.1);
  const v = addView(im, { id: 'C', autoSTF: false }); openProcess('DynamicCrop'); const d = App.dialogs.get('DynamicCrop'), W = d.widget, p = d.params;
  Object.assign(p, { x: 120, y: 90, width: 160, height: 100, angle: 25, interp: 'nearest' });
  // gezeichnete Mitte der rechten Kante aus der Transformation des Canvas lesen
  const drawn = () => { const c = document.createElement('canvas').getContext('2d'), L = []; const fr = c.fillRect.bind(c); c.fillRect = (x, y, w, h) => { const q = c.getTransform().transformPoint(new DOMPoint(x + w / 2, y + h / 2)); L.push([q.x, q.y]); fr(x, y, w, h); }; W.overlay(d, c, { ox: 0, oy: 0, z: 1 }, v); return L; };
  const H0 = drawn(), e = H0[3], left0 = H0[7], a = 25 * Math.PI / 180;
  W.pointer(d, 'down', e[0], e[1], v); const op = d.state.op;
  W.pointer(d, 'move', e[0] + 30 * Math.cos(a), e[1] + 30 * Math.sin(a), v); W.pointer(d, 'up', 0, 0, v);
  const H1 = drawn(), left1 = H1[7], width = p.width, height = p.height;
  // Marken knapp innerhalb der gezeichneten Ecken: im Ergebnis müssen sie in denselben Ecken liegen
  const ci = [0, 2, 4, 6], cx = (H1[0][0] + H1[4][0]) / 2, cy = (H1[0][1] + H1[4][1]) / 2;
  ci.forEach((k, i) => { const x = Math.round(cx + 0.9 * (H1[k][0] - cx)), y = Math.round(cy + 0.9 * (H1[k][1] - cy)); for (let j = -2; j <= 2; j++) for (let q = -2; q <= 2; q++) im.ch[0][(y + j) * 400 + x + q] = 0.3 + 0.2 * i; });
  const r = await PROCS.DynamicCrop.run(im, { ...p }, { job: NOJOB }), at = (x, y) => +r.ch[0][Math.round(y) * r.w + Math.round(x)].toFixed(2);
  d.close && d.close();
  return { op, width, height, left: Math.hypot(left1[0] - left0[0], left1[1] - left0[1]), corners: [at(0.05 * r.w, 0.05 * r.h), at(0.95 * r.w, 0.05 * r.h), at(0.95 * r.w, 0.95 * r.h), at(0.05 * r.w, 0.95 * r.h)] }; }"""

async def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(H)); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url, bad = f'http://127.0.0.1:{srv.server_port}/index.html', []
    def check(name, ok, info=''):
        print(('✓ ' if ok else '✗ ') + name + ('' if ok else '  ' + info[:300]))
        if not ok: bad.append(name)
    async with async_playwright() as pw:
        b = await launch(pw); res = []
        for wasm in (True, False):
            pg = await b.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
            if not wasm:  # auch der Rechen-Thread (Blob-Worker) bekommt kein WebAssembly
                await pg.add_init_script("""delete globalThis.WebAssembly; const B = Blob; globalThis.Blob = class extends B { constructor(p, o) { super(o && /javascript/.test(o.type || '') ? ['delete globalThis.WebAssembly;\\n', ...p] : p, o); } };""")
            await pg.goto(url); await pg.wait_for_function('typeof App !== "undefined" && typeof runProcess === "function"'); await pg.wait_for_timeout(800)
            r = await pg.evaluate(RUN); res.append(r)
            check(('Rust-Kern aktiv' if wasm else 'ohne WebAssembly: Kern aus') + ', kein Absturz', r['kern'] == wasm and r['fails'] == 0, json.dumps({k: r[k] for k in ('kern', 'err', 'fails')}))
            check(('mit' if wasm else 'ohne') + ' WebAssembly: alle Prozesse im vorgesehenen Thread angewendet', all(v['hist'] == 2 and v['worker'] == ('Rechen' in k) for k, v in r['out'].items()), json.dumps({k: [v['worker'], v['hist']] for k, v in r['out'].items()}))
            if wasm:
                c = await pg.evaluate(CROP)
                check('gedrehter Zuschnitt: gezeichneter Griff lässt sich fassen und zieht nur seine Kante', c['op'] == 'h3' and abs(c['width'] - 190) <= 1 and c['height'] == 100 and c['left'] < 1.5, json.dumps(c))
                check('gedrehter Zuschnitt: Ergebnis = gezeichneter Rahmen', c['corners'] == [0.3, 0.5, 0.7, 0.9], json.dumps(c))
            check('keine Seitenfehler', not errs, '; '.join(errs[:3])); await pg.close()
        for k, v in res[0]['out'].items():
            d = max(abs(x - y) for x, y in zip(v['px'], res[1]['out'][k]['px']))
            check(f'{k}: Rust = JavaScript ({d:.1e})', d < 1e-5, str(d))
        await b.close()
    srv.shutdown()
    print('\n' + ('ALLES OK' if not bad else f'{len(bad)} FEHLER:\n' + '\n'.join(bad))); sys.exit(1 if bad else 0)

asyncio.run(main())
