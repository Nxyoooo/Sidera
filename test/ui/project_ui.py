# Projektdatei (.sidera, src/79p_project.js + src/83p_ui_project.js) und Vorher/Nachher-Vergleich (Taste V):
# speichern → schließen → öffnen ergibt dieselben Bilder, Verläufe, STF, Masken (neu verknüpft), Vorschau und FITS-Kopf;
# Zwischenstände lassen sich aus dem Verlauf neu berechnen; kompakte Projekte, kaputte Dateien, Menüs und Übersetzung.
# Aufruf: python3 test/ui/project_ui.py
import asyncio, json, os, sys, http.server, threading
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(self, *a): pass

SETUP = r"""async () => {
  window.__errs = []; window.__toasts = [];
  const log0 = log; window.log = (m, l) => { if (l === 'err') window.__errs.push(String(m)); return log0(m, l); };
  const toast0 = toast; window.toast = (m, l) => { window.__toasts.push(String(m)); return toast0(m, l); };
  window.saveBlob = async (name, blob) => { window.__saved = { name, blob }; };
  window.__sum = img => { let s = 0, s2 = 0; for (const c of img.ch) for (let i = 0; i < c.length; i++) { s += c[i]; s2 += c[i] * c[i] * (i % 5 + 1); } return [img.w, img.h, img.nc, +s.toFixed(6), +s2.toFixed(6)].join('/'); };
  window.__state = () => App.order.map(id => App.views.get(id)).map(v => ({ id: v.id, sum: __sum(v.img), hIndex: v.hIndex,
    hist: v.hist.map(e => [e.label, e.proc, JSON.stringify(e.params), e.mask ? e.mask.id + (e.mask.inverted ? '!' : '') : null]),
    stf: JSON.stringify(v.stf, (k, x) => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map(q => [q, x[q]])) : x), mask: v.mask ? v.mask.id + (v.mask.inverted ? '!' : '') : null, preview: JSON.stringify(v.preview || null), fits: JSON.stringify(v.fits || []) }));
  for (const id of [...App.views.keys()]) closeView(id);
  // Testbild mit Verlauf, Maske, Vorschau, eigenem STF und FITS-Kopf
  const w = 96, h = 64, img = new Img(w, h, 3), m = new Img(w, h, 1);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; img.ch[0][i] = 0.1 + 0.5 * x / w; img.ch[1][i] = 0.2 + 0.3 * y / h; img.ch[2][i] = ((x * 7 + y * 13) % 17) / 40; m.ch[0][i] = x < w / 2 ? 1 : 0.25; }
  addView(m, { id: 'Maske', activate: false });
  const v = addView(img, { id: 'Bild', activate: true, fits: [{ k: 'OBJECT', v: 'M 42', c: 'Testobjekt' }, { k: 'EXPTIME', v: 300, c: 's' }, { k: 'HISTORY', v: null, c: 'kalibriert' }] });
  v.mask = { id: 'Maske', inverted: true };
  const sums = [__sum(v.img)];
  await runProcess('Convolution', { mode: 'gauss', sigma: 1.5 }); sums.push(__sum(v.img));
  v.mask = null;
  await runProcess('Invert'); sums.push(__sum(v.img));
  await runProcess('Rotation', { angle: 90, interp: 'bicubic', expand: true, fill: 0 }); sums.push(__sum(v.img));
  await runProcess('ArcsinhStretch'); sums.push(__sum(v.img));
  // Nach der Drehung passt nur eine hochkant liegende Maske
  const m2 = new Img(h, w, 1); for (let i = 0; i < m2.ch[0].length; i++) m2.ch[0][i] = (i % h) / h;
  addView(m2, { id: 'Hochkant', activate: false }); setActive('Bild');
  v.mask = { id: 'Hochkant', inverted: false };
  v.preview = { x: 3, y: 4, w: 20, h: 16 };
  applyAutoSTF(v, false); v.stf.enabled = true;
  window.__sums = sums;
  return { n: v.hist.length, sums, errs: __errs.slice() };
}"""

TESTS = r"""async () => {
  const R = []; const ok = (name, c, info) => R.push({ name, ok: !!c, info: info === undefined ? '' : info });
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const v0 = App.views.get('Bild');
  const before = __state();
  // 1) Vollständiges Projekt speichern
  window.__saved = null;
  await saveProject('Mein Test', false);
  const full = __saved;
  ok('speichern: Datei', full && /\.sidera$/.test(full.name) && full.blob.size > 1000, full && [full.name, full.blob.size]);
  const head = new Uint8Array(await full.blob.slice(0, 8).arrayBuffer());
  ok('speichern: Kennung', String.fromCharCode(...head) === 'SIDERAPJ');
  // 2) Alles schließen, wieder öffnen
  for (const id of [...App.views.keys()]) closeView(id);
  await openFiles([new File([full.blob], full.name)]);
  const after = __state();
  ok('öffnen: gleiche Bilder', after.length === before.length, after.map(s => s.id));
  for (const b of before) {
    const a = after.find(s => s.id === b.id);
    if (!a) { ok('öffnen: ' + b.id, false, 'fehlt'); continue; }
    for (const k of ['sum', 'hIndex', 'hist', 'stf', 'mask', 'preview', 'fits']) ok('öffnen: ' + b.id + '.' + k, eq(a[k], b[k]), eq(a[k], b[k]) ? '' : [a[k], b[k]]);
  }
  ok('öffnen: aktives Bild', App.activeId === 'Bild', App.activeId);
  // 3) Zwischenstände ohne gespeicherte Pixel aus dem Verlauf nachrechnen
  const v = App.views.get('Bild');
  const snaps = v.hist.map(e => !!e.snap);
  ok('kompakte Speicherung der Zwischenstände', snaps[0] && snaps[snaps.length - 1] && snaps[snaps.length - 2] && snaps.slice(1, -2).every(s => !s), snaps);
  for (const k of [1, 2, 3, 0, v.hist.length - 1]) { await goHistory(v, k); ok('Verlauf ' + k + ' nachgerechnet', __sum(v.img) === __sums[k], [__sum(v.img), __sums[k]]); }
  // 4) Gleiches Projekt ein zweites Mal öffnen, während die Bilder offen sind: neue Namen, Maske neu verknüpft
  await openFiles([new File([full.blob], full.name)]);
  const ids = [...App.views.keys()];
  const v2 = [...App.views.values()].find(x => x.id !== 'Bild' && x.id.startsWith('Bild'));
  const m2 = [...App.views.values()].find(x => x.id !== 'Maske' && x.id.startsWith('Maske'));
  const h2 = [...App.views.values()].find(x => x.id !== 'Hochkant' && x.id.startsWith('Hochkant'));
  ok('zweimal öffnen: neue Namen', ids.length === 6 && v2 && m2 && h2, ids);
  ok('zweimal öffnen: Maske neu verknüpft', v2 && h2 && v2.mask && v2.mask.id === h2.id, v2 && v2.mask);
  ok('zweimal öffnen: Masken im Verlauf neu verknüpft', v2 && v2.hist[1].mask && v2.hist[1].mask.id === m2.id && v2.hist[1].mask.inverted === true, v2 && v2.hist[1].mask);
  if (v2) { await goHistory(v2, 1); ok('zweimal öffnen: Verlauf mit Maske', __sum(v2.img) === __sums[1]); }
  for (const id of [...App.views.keys()]) if (!['Bild', 'Maske', 'Hochkant'].includes(id)) closeView(id);
  // 5) Kompaktes Projekt (ohne Verlauf)
  setActive('Bild');
  await saveProject('Kompakt', true);
  const comp = __saved;
  ok('kompakt: kleiner', comp.blob.size < full.blob.size * 0.8, [comp.blob.size, full.blob.size]);
  for (const id of [...App.views.keys()]) closeView(id);
  await openFiles([new File([comp.blob], 'Kompakt.sidera')]);
  const vk = App.views.get('Bild');
  ok('kompakt: Bild', vk && __sum(vk.img) === __sums[__sums.length - 1] && vk.hist.length === 1 && vk.hIndex === 0, vk && [vk.hist.length, vk.hIndex]);
  ok('kompakt: Maske', vk && vk.mask && vk.mask.id === 'Hochkant');
  // 6) Kaputte Dateien: Fehlermeldung, nichts geöffnet
  const n0 = App.views.size; __errs.length = 0;
  await openFiles([new File([full.blob.slice(0, full.blob.size - 4096)], 'abgeschnitten.sidera')]);
  ok('abgeschnitten: abgelehnt', App.views.size === n0 && __errs.some(e => /unvollständig/.test(e)), __errs.slice());
  __errs.length = 0;
  await openFiles([new File([new Uint8Array(256)], 'leer.sidera')]);
  ok('fremde Datei: abgelehnt', App.views.size === n0 && __errs.some(e => /Keine Sidera-Projektdatei/.test(e)), __errs.slice());
  __errs.length = 0;
  const bad = new Uint8Array(await full.blob.arrayBuffer()); bad[8] = 99;
  await openFiles([new File([bad], 'neu.sidera')]);
  ok('neuere Version: abgelehnt', App.views.size === n0 && __errs.some(e => /neueren Sidera-Version/.test(e)), __errs.slice());
  // 7) Vorher/Nachher
  for (const id of [...App.views.keys()]) closeView(id);
  await openFiles([new File([full.blob], full.name)]);
  setActive('Bild');
  const vc = App.views.get('Bild'), last = vc.hIndex, prevSnap = vc.hist[last - 1].snap;
  return { R, hasPrev: !!prevSnap, last };
}"""

COMPARE = r"""async (phase) => {
  const R = []; const ok = (name, c, info) => R.push({ name, ok: !!c, info: info === undefined ? '' : info });
  const v = App.views.get('Bild'), n = __sums.length;
  if (phase === 'down') {
    ok('V gedrückt: Vergleich aktiv', App.compare && App.compare.v === v, App.compare && App.compare.label);
    ok('V gedrückt: vorheriger Stand', __sum(v.img) === __sums[n - 2], [__sum(v.img), __sums[n - 2]]);
    ok('V gedrückt: Hinweis', App.compare && App.compare.label === v.hist[v.hIndex - 1].label);
    return R;
  }
  if (phase === 'up') {
    ok('V losgelassen: aktueller Stand', !App.compare && __sum(v.img) === __sums[n - 1]);
    // Umschalten über das Menü; Zoomen bleibt im Vergleich, andere Aktionen beenden ihn
    doAction('compare'); ok('Menü: Vergleich an', !!App.compare);
    doAction('zoomIn'); ok('Zoom: Vergleich bleibt', !!App.compare);
    doAction('compare'); ok('Menü: Vergleich aus', !App.compare && __sum(v.img) === __sums[n - 1]);
    doAction('compare'); doAction('stfAuto'); ok('andere Aktion beendet Vergleich', !App.compare && __sum(v.img) === __sums[n - 1]);
    // Prozess während des Vergleichs: wirkt auf den aktuellen Stand, nicht auf den alten
    const cur = v.img, mk = v.mask; v.mask = null;
    doAction('compare');
    await runProcess('Invert'); v.mask = mk;
    let d = 0; for (let c = 0; c < cur.nc; c++) for (let i = 0; i < cur.ch[c].length; i += 7) d = Math.max(d, Math.abs(v.img.ch[c][i] - (1 - cur.ch[c][i])));
    ok('Prozess im Vergleich: auf aktuellem Stand', !App.compare && d < 1e-6, d);
    await goHistory(v, v.hIndex - 1);
    ok('zurück: aktueller Stand', __sum(v.img) === __sums[n - 1]);
    // Verlauf ändern beendet den Vergleich und gibt das richtige Bild zurück
    doAction('compare'); await goHistory(v, 1);
    ok('Verlauf im Vergleich', !App.compare && __sum(v.img) === __sums[1]);
    await goHistory(v, v.hist.length - 2);
    // Ohne Bearbeitungsschritt / ohne gespeicherten Vorgänger: Hinweis statt Vergleich
    __toasts.length = 0;
    const m = App.views.get('Maske'); setActive('Maske');
    ok('ohne Schritt: kein Vergleich', compareStart() === false && !App.compare && __toasts.some(t => /Noch kein/.test(t)), __toasts.slice());
    setActive('Bild');
    const k = v.hIndex - 1, keep = v.hist[k].snap; v.hist[k].snap = null; __toasts.length = 0;
    ok('Vorgänger verworfen: Hinweis', compareStart() === false && __toasts.some(t => /nicht mehr im Speicher/.test(t)), __toasts.slice());
    v.hist[k].snap = keep;
    // Fenster wechseln beendet den Vergleich
    doAction('compare'); setActive('Maske'); ok('Fensterwechsel beendet Vergleich', !App.compare && __sum(v.img) === __sums[n - 1]);
    setActive('Bild');
    return R;
  }
}"""

async def main():
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:%d/index.html' % srv.server_address[1]
    fails = 0
    async with async_playwright() as p:
        b = await launch(p)
        page = await (await b.new_context(viewport={'width': 1440, 'height': 900})).new_page()
        errs = []
        page.on('pageerror', lambda e: errs.append(str(e)))
        page.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await page.goto(url)
        await page.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        s = await page.evaluate(SETUP)
        print('Testbild:', s['n'], 'Verlaufseinträge', 'Fehler:', s['errs'] or 'keine')
        res = await page.evaluate(TESTS)
        out = res['R']
        if not res['hasPrev']: out.append({'name': 'Vorgänger im Speicher', 'ok': False, 'info': ''})
        # Taste V halten / loslassen (echte Tastatureingabe, Fokus auf der Bildfläche)
        await page.mouse.click(720, 450)
        await page.keyboard.down('v'); await page.wait_for_timeout(120)
        out += await page.evaluate(COMPARE, 'down')
        badge = await page.screenshot(path=os.path.join(ROOT, 'test', 'out', 'project_compare.png'))
        await page.keyboard.up('v'); await page.wait_for_timeout(120)
        out += await page.evaluate(COMPARE, 'up')
        # Menüs (Deutsch und Englisch)
        for lang, want in (('de', ['Projekt öffnen …', 'Projekt speichern …', 'Vorher/Nachher vergleichen']), ('en', ['Open project …', 'Save project …', 'Compare before/after'])):
            await page.evaluate("l => setLanguage(l)", lang); await page.wait_for_timeout(200)
            got = []
            for i in range(2):
                await page.evaluate("i => document.querySelectorAll('#menubar .menu-btn')[i].click()", i)
                await page.wait_for_timeout(80)
                got += await page.evaluate("() => [...document.querySelectorAll('.dropdown .dd-item')].map(b => b.textContent.trim())")
                await page.evaluate("() => closeMenus()")
            bild = await page.evaluate("() => { const m = menuModel().find(m => m.items.some(it => it.act === 'compare')); return [...document.querySelectorAll('#menubar .menu-btn')].findIndex(b => b.textContent === (typeof i18nLookup === 'function' ? i18nLookup(m.label) : m.label)); }")
            if bild >= 0:
                await page.evaluate("i => document.querySelectorAll('#menubar .menu-btn')[i].click()", bild); await page.wait_for_timeout(80)
                got += await page.evaluate("() => [...document.querySelectorAll('.dropdown .dd-item')].map(b => b.textContent.trim())")
                await page.evaluate("() => closeMenus()")
            for w in want:
                found = any(g.startswith(w) for g in got)
                out.append({'name': 'Menü %s: %s' % (lang, w), 'ok': found, 'info': '' if found else got[:40]})
        # Speichern-Dialog übersetzt
        await page.evaluate("() => openProjectSave()"); await page.wait_for_timeout(200)
        dlg = await page.evaluate("() => document.querySelector('.modal') ? document.querySelector('.modal').innerText : ''")
        out.append({'name': 'Dialog en', 'ok': 'Include history' in dlg and 'Save project' in dlg, 'info': dlg[:200]})
        await page.screenshot(path=os.path.join(ROOT, 'test', 'out', 'project_dialog_en.png'))
        await page.evaluate("() => { document.querySelectorAll('.modal-back').forEach(b => b.click()); setLanguage('de'); }")
        for r in out:
            if not r['ok']: fails += 1
            print(('✓ ' if r['ok'] else '✗ ') + r['name'] + ('' if r['ok'] else '  ' + json.dumps(r['info'], ensure_ascii=False)[:600]))
        bad = [e for e in errs if 'favicon' not in e]
        print('Seitenfehler:', bad or 'keine')
        if bad: fails += 1
        await b.close()
    srv.shutdown()
    print('ALLES OK' if not fails else '%d FEHLER' % fails)
    sys.exit(1 if fails else 0)

asyncio.run(main())
