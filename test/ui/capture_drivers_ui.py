# Aufnahme-Fenster mit INDI und ASCOM: die Seite benutzt die echten Desktop-Brücken über test/ui/driver_relay.js
# (statt Electron-IPC). INDI gegen indiserver mit den vier Simulatoren (apt install indi-bin), ASCOM gegen den
# Hilfsprozess unter Mono mit den Test-Treibern. Fehlt eins davon, wird dieser Teil übersprungen (und gemeldet).
import asyncio, json, os, re, shutil, subprocess, sys, http.server, threading, random, time
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUT, exist_ok=True)

class H(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *a, **k): super().__init__(*a, directory=os.path.join(ROOT, 'dist'), **k)
    def log_message(self, *a): pass

FAKE = """(() => {
  const R = 'http://127.0.0.1:%d';
  const post = (p, o) => fetch(R + p, { method: 'POST', body: JSON.stringify(o) }).then(async r => { const j = await r.json(); if (r.status !== 200) throw new Error(j.error); return j; });
  const subs = new Set(); let pumping = false;
  const pump = async () => { if (pumping) return; pumping = true;
    while (subs.size) { try { const ev = await fetch(R + '/indi/events').then(r => r.json()); for (const m of ev) for (const f of [...subs]) f(m); } catch (e) { await new Promise(r => setTimeout(r, 200)); } }
    pumping = false; };
  window.SideraDesktop = { platform: 'win32', startup: () => {}, version: async () => 'test',
    indiOpen: (host, port) => post('/indi/open', { host, port }).then(j => j.id),
    indiSend: (id, text) => post('/indi/send', { id, text }),
    indiClose: id => post('/indi/close', { id }),
    onIndi: cb => { subs.add(cb); pump(); return () => subs.delete(cb); },
    ascom: async req => { const r = await post('/ascom', req).catch(e => ({ ok: false, error: e.message }));
      if (r.ok && r.value && r.value.b64) { const s = atob(r.value.b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); r.value = u; }
      return r; } };
})();"""

async def main():
    relay = subprocess.Popen(['node', os.path.join(ROOT, 'test', 'ui', 'driver_relay.js')], stdout=subprocess.PIPE, text=True)
    m = re.search(r'Port (\d+) ASCOM (\w+)', relay.stdout.readline()); rport, has_ascom = int(m.group(1)), m.group(2) == 'ja'
    has_indi = bool(shutil.which('indiserver')); iport = 17000 + random.randint(0, 1999); indi = None
    if has_indi:
        indi = subprocess.Popen(['indiserver', '-p', str(iport), 'indi_simulator_ccd', 'indi_simulator_telescope', 'indi_simulator_focus', 'indi_simulator_wheel'], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.5)
    srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
    res, errs = {}, []
    D = "document.querySelector('#capturePanel')"
    VIS = f"{D}.querySelector('.cap-sub:not([hidden])')"
    click = lambda root, txt: f"() => [...{root}.querySelectorAll('button')].find(b => b.textContent === '{txt}').click()"
    try:
        async with async_playwright() as p:
            b = await launch(p); pg = await b.new_page(viewport={'width': 1440, 'height': 960})
            pg.on('pageerror', lambda e: errs.append(str(e)))
            await pg.add_init_script(FAKE % rport)
            await pg.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html?nosplash')
            await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
            await pg.evaluate("doAction('capture')"); await pg.wait_for_timeout(200)
            res['Treiberknöpfe'] = await pg.evaluate(f"() => [...{D}.querySelectorAll('.cap-kind .seg-btn')].map(b => b.textContent + (b.disabled ? '(aus)' : '')).join(' ')")
            if has_indi:
                # ---------- INDI ----------
                await pg.evaluate(f"() => {D}.querySelector('[data-kind=indi]').click()")
                await pg.evaluate(f"() => {{ {VIS}.querySelector('.cap-addr').value = 'localhost:{iport}'; }}")
                await pg.evaluate(click(VIS, 'Geräte abrufen'))
                await pg.wait_for_function(f"() => {D}.querySelectorAll('.cap-devlist select').length === 4", timeout=20000)
                res['INDI-Geräte'] = await pg.evaluate(f"() => [...{D}.querySelectorAll('.cap-devlist select')].map(s => s.dataset.type + '=' + s.selectedOptions[0].textContent).join(', ')")
                await pg.evaluate(click(D, 'Verbinden'))
                await pg.wait_for_function(f"() => /4 Geräte verbunden/.test({D}.querySelector('.cap-status').textContent) || /Fehler|getrennt|fehlt/.test({D}.querySelector('.cap-log').textContent)", timeout=60000)
                res['INDI-Status'] = await pg.evaluate(f"() => {D}.querySelector('.cap-status').textContent")
                res['INDI-Filter'] = await pg.evaluate(f"() => [...{D}.querySelectorAll('.cap-filter option')].map(o => o.textContent).join(',')")
                await pg.evaluate(f"() => {{ CAP.dlg.show('cam'); CAP.ui.exp.value = '1'; [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Aufnahme').click(); }}")
                await pg.wait_for_function("() => CAP.liveId && App.views.has(CAP.liveId) && !CAP.busy", timeout=60000)
                res['INDI-Aufnahme'] = await pg.evaluate("() => { const v = App.views.get(CAP.liveId); const K = Object.fromEntries(v.fits.map(c => [c.k, c.v])); return v.img.w + '×' + v.img.h + ' ' + K.IMAGETYP + ' ' + K.EXPTIME + 's ' + (K.EQUINOX || ''); }")
                # Montierung: GoTo in J2000, Montierung arbeitet in JNow
                await pg.evaluate("() => CAP.dlg.show('mount')")
                if await pg.evaluate("() => CAP.dev.telescope.get('atpark')"):
                    await pg.evaluate(click(D, 'Entparken')); await pg.wait_for_function("() => !CAP.busy", timeout=30000)
                await pg.evaluate(f"() => {{ const i = {D}.querySelectorAll('[data-pane=mount] input.inp'); i[0].value = '05:35:17'; i[1].value = '-05:23:28'; [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Schwenken').click(); }}")
                await pg.wait_for_function(f"() => !CAP.busy && /Ziel erreicht|geparkt|Fehler/.test({D}.querySelector('.cap-log').textContent)", timeout=120000)
                await pg.wait_for_timeout(2300)
                res['INDI-Montierung'] = await pg.evaluate(f"""async () => {{ const m = CAP.dev.telescope; const ra = await m.get('rightascension'), dec = await m.get('declination'); const [jr, jd] = await capMountJ2000();
                  return {{ anzeige: {D}.querySelector('.cap-radec').textContent, jnow: [ra, dec], j2000: [jr, jd], eqsys: CAP.info.mount.eqsys }}; }}""")
                await pg.evaluate("() => CAP.dlg.show('foc')"); await pg.wait_for_timeout(2200)
                res['INDI-Fokus'] = await pg.evaluate(f"() => {D}.querySelector('.cap-fpos').textContent")
                await pg.screenshot(path=os.path.join(OUT, 'capture_indi.png'))
                await pg.evaluate("() => CAP.dlg.show('dev')")
                await pg.evaluate(click(D, 'Trennen')); await pg.wait_for_timeout(500)
            if has_ascom:
                # ---------- ASCOM ----------
                await pg.evaluate(f"() => {D}.querySelector('[data-kind=ascom]').click()")
                await pg.wait_for_function(f"() => {D}.querySelectorAll('.cap-devlist select').length === 4", timeout=30000)
                await pg.evaluate(f"() => {{ for (const s of {D}.querySelectorAll('.cap-devlist select')) {{ const i = s._devs.findIndex(d => /^Sidera\\.Test\\./.test(d.progid)); s.value = String(i); }} }}")
                await pg.evaluate(click(D, 'Verbinden'))
                await pg.wait_for_function(f"() => /4 Geräte verbunden/.test({D}.querySelector('.cap-status').textContent) || /Fehler|nicht/.test({D}.querySelector('.cap-log').textContent)", timeout=60000)
                res['ASCOM-Status'] = await pg.evaluate(f"() => {D}.querySelector('.cap-status').textContent")
                res['ASCOM-Filter'] = await pg.evaluate(f"() => [...{D}.querySelectorAll('.cap-filter option')].map(o => o.textContent).join(',')")
                await pg.evaluate(f"() => {{ CAP.dlg.show('cam'); CAP.ui.exp.value = '0.2'; [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Aufnahme').click(); }}")
                await pg.wait_for_function("() => CAP.liveId && App.views.has(CAP.liveId) && !CAP.busy && App.views.get(CAP.liveId).img.w === 64", timeout=60000)
                res['ASCOM-Aufnahme'] = await pg.evaluate("() => { const v = App.views.get(CAP.liveId); return v.img.w + '×' + v.img.h + ' ' + Math.round(v.img.ch[0][5 * 64 + 3] * 65535); }")
                await pg.evaluate("() => CAP.dlg.show('mount')")
                await pg.evaluate(f"() => {{ const i = {D}.querySelectorAll('[data-pane=mount] input.inp'); i[0].value = '05:35:17'; i[1].value = '-05:23:28'; [...{D}.querySelectorAll('button')].find(b => b.textContent === 'Schwenken').click(); }}")
                await pg.wait_for_function("() => !CAP.busy", timeout=30000)
                res['ASCOM-geparkt'] = await pg.evaluate(f"() => /erst entparken/.test({D}.querySelector('.cap-log').textContent)")
                await pg.evaluate(click(D, 'Entparken')); await pg.wait_for_function("() => !CAP.busy", timeout=30000)
                await pg.evaluate(click(D, 'Schwenken'))
                await pg.wait_for_function(f"() => !CAP.busy && /Ziel erreicht/.test({D}.querySelector('.cap-log').textContent)", timeout=60000)
                await pg.wait_for_timeout(2300)
                res['ASCOM-Montierung'] = await pg.evaluate(f"() => {D}.querySelector('.cap-radec').textContent + ' · ' + {D}.querySelector('.cap-mstate').textContent")
                # ASCOM-Auswahlfenster ohne ASCOM-Plattform: verständliche Meldung statt Absturz
                await pg.evaluate("() => CAP.dlg.show('dev')")
                await pg.evaluate(f"() => [...{D}.querySelectorAll('.cap-devlist button')].find(b => b.textContent === 'Auswahl …').click()")
                await pg.wait_for_function(f"() => /ASCOM-Plattform nicht installiert/.test({D}.querySelector('.cap-log').textContent)", timeout=15000)
                res['ASCOM-Auswahl'] = 'Meldung: ASCOM-Plattform nicht installiert'
                await pg.screenshot(path=os.path.join(OUT, 'capture_ascom.png'))
            # Sprachen: neue Texte übersetzt
            for lang in ['en', 'ru']:
                await pg.evaluate(f"setLanguage('{lang}')"); await pg.wait_for_timeout(300)
                res[lang] = await pg.evaluate(f"""() => {{ const out = new Set(); for (const pane of {D}.querySelectorAll('.cap-pane, .cap-sub')) {{ const h = pane.hidden; pane.hidden = false; const det = pane.querySelector('details'); if (det) det.open = true;
                  pane.querySelectorAll('button, span, label, h4, summary, p, option').forEach(e => {{ if (e.children.length || e.closest('[data-noi18n]')) return; const s = e.textContent.trim(); if (/[äöüßÄÖÜ]|Treiber|Gerät|Auswahl|Einrichten|Montierung/.test(s)) out.add(s); }});
                  {D}.querySelectorAll('.cap-kind .seg-btn').forEach(b => {{ if (/[äöüß]|Geräte|Treiber|Netzwerk/.test(b.title)) out.add('title: ' + b.title); }});
                  pane.hidden = h; }} return [...out].slice(0, 12); }}""")
                await pg.screenshot(path=os.path.join(OUT, f'capture_drivers_{lang}.png'))
            await pg.evaluate("setLanguage('de')")
            await b.close()
    finally:
        relay.terminate(); srv.shutdown()
        if indi: indi.kill()
    print(json.dumps(res, ensure_ascii=False, indent=0))
    if not has_indi: print('– indiserver fehlt (apt install indi-bin): INDI-Teil übersprungen')
    if not has_ascom: print('– Mono fehlt: ASCOM-Teil übersprungen')
    ok = not errs and not res.get('en') and not res.get('ru') and 'INDI' in res.get('Treiberknöpfe', '') and '(aus)' not in res.get('Treiberknöpfe', '')
    if has_indi:
        mo = res.get('INDI-Montierung', {}); j = mo.get('j2000') or [0, 0]; jn = mo.get('jnow') or [0, 0]
        ok = ok and '4 Geräte' in res.get('INDI-Status', '') and 'Red' in res.get('INDI-Filter', '') and res.get('INDI-Aufnahme', '').startswith('1280×1024 Light 1s 2000') \
            and mo.get('eqsys') == 1 and abs(j[0] - 5.58806) * 3600 * 15 < 30 and abs(j[1] + 5.39111) * 3600 < 30 and abs(jn[0] - 5.58806) * 3600 * 15 > 300 and '05h 35m' in mo.get('anzeige', '') \
            and res.get('INDI-Fokus', '–') not in ('', '–')
    if has_ascom:
        ok = ok and '4 Geräte' in res.get('ASCOM-Status', '') and 'Ha' in res.get('ASCOM-Filter', '') and res.get('ASCOM-Aufnahme') == '64×48 1305' and res.get('ASCOM-geparkt') \
            and '05h 35m 17' in res.get('ASCOM-Montierung', '') and res.get('ASCOM-Auswahl')
    print('Seitenfehler:', errs[:5] or 'keine'); print('Ergebnis:', 'OK' if ok else 'FEHLER')
    sys.exit(0 if ok else 1)
asyncio.run(main())
