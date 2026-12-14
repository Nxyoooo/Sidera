# KI-Versionen und Startbanner im Browser: Banner beim Start, neue Werksversion automatisch laden, ältere bei Bedarf,
# Auswahl im Prozess und im KI-Labor (bleibt nach Neuladen), Übernahme eines eigenen Modells aus älteren Sidera-Versionen,
# Modellliste nicht erreichbar, offline → online, „Über Sidera“, Banner abschaltbar, Englisch/Russisch ohne deutsche Reste.
# Aufruf: python3 test/ui/ai_versions_ui.py   (startet einen eigenen lokalen Webserver; keine Internetzugriffe)
import asyncio, hashlib, json, os, re, shutil, socket, subprocess, sys, time
from playwright.async_api import async_playwright
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUT, exist_ok=True)
FAKE = os.path.join(OUT, 'models_fake')

# Modellordner wie auf GitHub, dazu eine „neue“ NoiseX-Version (Kopie der neuesten mit höherer Nummer)
shutil.rmtree(FAKE, ignore_errors=True); os.makedirs(FAKE)
man = json.load(open(os.path.join(ROOT, 'models', 'manifest.json'), encoding='utf-8'))
for e in man['models']: shutil.copy(os.path.join(ROOT, 'models', e['file']), FAKE)
newest = max(e['version'] for e in man['models'] if e['net'] == 'noise'); NEW = newest + 1
d = json.load(open(os.path.join(ROOT, 'models', 'noise-v%d.json' % newest), encoding='utf-8'))
d['meta'] = {**d['meta'], 'version': NEW, 'date': '2099-01-01', 'notes': {'de': 'Testversion', 'en': 'Test version', 'ru': 'Тестовая версия'}}
raw = json.dumps(d, separators=(',', ':')).encode('utf-8'); open(os.path.join(FAKE, 'noise-v%d.json' % NEW), 'wb').write(raw)
man['models'].append({'net': 'noise', 'version': NEW, 'file': 'noise-v%d.json' % NEW, 'bytes': len(raw), 'sha256': hashlib.sha256(raw).hexdigest(),
                      'date': '2099-01-01', 'minApp': '1.1.0', 'notes': d['meta']['notes']})
json.dump(man, open(os.path.join(FAKE, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False)
OLDER = [e['version'] for e in man['models'] if e['net'] == 'noise' and e['version'] < newest]

s = socket.socket(); s.bind(('127.0.0.1', 0)); PORT = s.getsockname()[1]; s.close()
srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '--bind', '127.0.0.1'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
BASE = 'http://127.0.0.1:%d' % PORT
APP = BASE + '/dist/index.html'
MODELS = BASE + '/test/out/models_fake/'
GERMAN = re.compile(r'[äöüßÄÖÜ]|\b(?:Version löschen|Werksversion|geladen|Bilder|heruntergeladen|importiert|trainiert|zurzeit|Immer|Nach neuen|Laden|Neue|Aktive|Zuletzt|im Programm|Diese|eigenes)\b')
fails = []
def ok(c, m):
    print(('  ✓ ' if c else '  ✗ ') + m)
    if not c: fails.append(m)

async def ready(pg, t=60000):
    await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=t)
async def synced(pg):
    await pg.wait_for_function('() => !AI.sync.promise && AI.sync.state !== "busy" && AI.sync.state !== "idle"', timeout=60000)

async def main():
    for _ in range(50):
        try: socket.create_connection(('127.0.0.1', PORT), 0.2).close(); break
        except OSError: time.sleep(0.1)
    async with async_playwright() as p:
        b = await launch(p); errs = []
        def watch(pg):
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'ERR_CONNECTION_REFUSED' not in m.text and 'Failed to load resource' not in m.text else None)
            return pg
        # 1) Erster Start: Banner sofort, neue Werksversion wird geladen, ältere nicht
        ctx = await b.new_context(viewport={'width': 1400, 'height': 900}); pg = watch(await ctx.new_page())
        await pg.goto(APP + '?splash=1&models=' + MODELS, wait_until='commit')
        await pg.wait_for_selector('#splash .splash-card', timeout=10000)
        early = await pg.evaluate('() => ({ title: document.querySelector("#splash .splash-title").textContent, cw: document.querySelector("#splash canvas").width, app: typeof App !== "undefined" && App.ready })')
        ok(early['title'] == 'Sidera' and early['cw'] > 0 and not early['app'], 'Startbanner erscheint, bevor die Oberfläche fertig ist')
        await pg.screenshot(path=os.path.join(OUT, 'ai_splash.png'))
        await ready(pg)
        ok(await pg.evaluate('() => !!document.getElementById("splash")'), 'Banner bleibt kurz stehen (mindestens 1,5 s)')
        await pg.wait_for_function('() => !document.getElementById("splash")', timeout=8000)
        ok(True, 'Banner verschwindet nach dem Start')
        await synced(pg)
        st = await pg.evaluate('() => ({ state: AI.sync.state, added: AI.sync.added.map(r => r.key), line: aiModelsLine(), toasts: [...document.querySelectorAll(".toast")].map(t => t.textContent).join(" | ") })')
        ok(st['state'] == 'ok' and st['added'] == ['noise:werk:%d' % NEW], 'neue Werksversion automatisch geladen, ältere nicht: %s' % st['added'])
        ok(('NoiseX %d' % NEW) in st['line'], 'aktive Versionen: ' + st['line'])
        await pg.wait_for_function('() => [...document.querySelectorAll(".toast")].some(t => /NoiseX %d/.test(t.textContent))' % NEW, timeout=5000)
        ok(True, 'Hinweis „Neue KI-Version … geladen“ erscheint')
        # 2) Prozessdialog: Versionsliste, ältere Version beim Anwenden laden
        await pg.evaluate("() => { addView(synthScene({ w: 480, h: 320, seed: 3 }).img, { id: 'Klein' }); setActive('Klein'); openProcess('NoiseX'); }")
        await pg.wait_for_timeout(400)
        opts = await pg.evaluate("() => [...App.dialogs.get('NoiseX').root.querySelectorAll('select')].map(s => [...s.options].map(o => [o.value, o.textContent])).find(l => l.some(o => o[0] === 'auto'))")
        vals = [o[0] for o in opts]
        ok(vals[:3] == ['auto', 'werk', 'werk:%d' % NEW] and ('werk:%d' % OLDER[0]) in vals, 'Auswahl „KI-Version“: ' + ', '.join(vals))
        lazy = dict(opts).get('werk:%d' % OLDER[0], '')
        ok('beim Anwenden geladen' in lazy, 'nicht geladene Version gekennzeichnet: ' + lazy)
        await pg.evaluate("() => App.dialogs.get('NoiseX').change('model', 'werk:%d')" % OLDER[0])
        await pg.evaluate("() => App.dialogs.get('NoiseX').apply()")
        await pg.wait_for_function('() => !App.busy', timeout=120000); await pg.wait_for_timeout(300)
        r = await pg.evaluate("() => ({ has: AI.vers.noise.has('werk:%d'), log: App.logs.slice(-12).map(l => l.msg).join(' | ') })" % OLDER[0])
        ok(r['has'] and ('NoiseX %d' % OLDER[0]) in r['log'], 'ältere Version beim Anwenden geladen und benutzt')
        # 3) KI-Labor: Versionsliste, Version wählen, nach Neuladen weiter aktiv, nichts doppelt geladen
        await pg.evaluate("() => { for (const d of [...App.dialogs.values()]) d.close(); openProcess('KILabor'); App.dialogs.get('KILabor').change('net', 'noise'); }")
        await pg.wait_for_timeout(500)
        rows = await pg.evaluate("() => [...document.querySelectorAll('.ai-vers .ai-ver')].map(r => r.querySelector('.ai-ver-name').textContent + (r.classList.contains('off') ? ' (Laden)' : ''))")
        nums = [int(re.search(r'NoiseX (\d+)', x).group(1)) for x in rows[1:] if re.match(r'NoiseX \d+', x)]
        ok(rows[0].startswith('Immer') and nums and nums[0] == NEW and nums == sorted(nums, reverse=True) and any(x.endswith('(Laden)') for x in rows), 'KI-Labor-Liste nach Nummer: ' + ', '.join(rows))
        dl = await pg.query_selector('.dlg[aria-label="KILabor"]') or await pg.query_selector('.ai-vers')
        await dl.screenshot(path=os.path.join(OUT, 'ai_kilabor.png'))
        await pg.evaluate("() => [...document.querySelectorAll('.ai-ver.off')].find(r => /NoiseX %d$/.test(r.querySelector('.ai-ver-name').textContent)).querySelector('button').click()" % OLDER[-1])
        await pg.wait_for_function("() => !!document.querySelector('#aiv_noise_werk_%d')" % OLDER[-1], timeout=20000)
        await pg.click('label[for="aiv_noise_werk_%d"]' % OLDER[-1])
        ok(await pg.evaluate("() => aiPrefs().active.noise") == 'werk:%d' % OLDER[-1], 'Version im KI-Labor gewählt (NoiseX %d)' % OLDER[-1])
        await pg.reload(); await ready(pg); await synced(pg)
        await pg.wait_for_function('() => !document.getElementById("splash")', timeout=8000)  # Banner steht mindestens 1,5 s
        r = await pg.evaluate("() => ({ act: aiActiveId('noise'), added: AI.sync.added.length })")
        ok(r['act'] == 'werk:%d' % OLDER[-1] and r['added'] == 0, 'nach Neuladen weiter aktiv, nichts erneut geladen (%s)' % r)
        await pg.evaluate("() => { openProcess('KILabor'); App.dialogs.get('KILabor').change('net', 'noise'); }"); await pg.wait_for_timeout(400)
        ok(await pg.evaluate("() => document.querySelector('#aiv_noise_werk_%d').checked" % OLDER[-1]), 'Auswahlknopf zeigt die aktive Version')
        # 4) „Über Sidera“ mit Banner
        await pg.evaluate("() => { for (const d of [...App.dialogs.values()]) d.close(); openAbout(); }"); await pg.wait_for_timeout(400)
        ab = await pg.evaluate("() => ({ c: !!document.querySelector('.about-banner .splash-card canvas'), m: (document.querySelector('.about-banner .splash-models') || {}).textContent || '' })")
        ok(ab['c'] and 'NoiseX' in ab['m'], '„Über Sidera“ zeigt den Banner mit Versionen: ' + ab['m'])
        await pg.screenshot(path=os.path.join(OUT, 'ai_about.png'))
        await pg.evaluate("() => document.querySelectorAll('.modal-back').forEach(b => b.click())")
        # 5) Englisch/Russisch: KI-Labor, Prozessdialog und Banner ohne deutsche Reste
        for lang in ['en', 'ru']:
            await pg.evaluate("(l) => { setLanguage(l); openProcess('KILabor'); App.dialogs.get('KILabor').change('net', 'noise'); openProcess('NoiseX'); }", lang)
            await pg.wait_for_timeout(500)
            txt = await pg.evaluate('''() => { const k = App.dialogs.get('KILabor').root, n = App.dialogs.get('NoiseX').root;
              const parts = [...k.querySelectorAll('.ai-vers, .ai-vers-head, .ai-btns, .ai-auto, .ai-sync')].map(e => e.innerText);
              parts.push(...[...k.querySelectorAll('[title]')].map(e => e.title));
              parts.push(...[...n.querySelectorAll('option')].map(o => o.textContent));
              return parts.join('\\n'); }''')
            left = sorted(set(m.group(0) for m in GERMAN.finditer(txt)))
            ok(not left, '%s: keine deutschen Reste im KI-Labor/Versionsauswahl %s' % (lang, left))
            await pg.screenshot(path=os.path.join(OUT, 'ai_kilabor_%s.png' % lang))
            await pg.evaluate("() => { for (const d of [...App.dialogs.values()]) d.close(); }")
        await pg.evaluate("() => setLanguage('en')")
        pg2 = watch(await ctx.new_page()); await pg2.goto(APP + '?splash=1&models=' + MODELS, wait_until='commit')
        await pg2.wait_for_selector('#splash .splash-sub'); await ready(pg2)
        sp = await pg2.evaluate("() => ({ sub: document.querySelector('#splash .splash-sub').textContent, st: document.querySelector('#splash .splash-status').textContent })")
        ok(sp['sub'] == 'Astro Workbench' and sp['st'] == 'Ready', 'Banner auf Englisch: %s' % sp)
        await pg2.evaluate("() => setLanguage('de')"); await pg2.close()
        # 6) Offline → online: still weiter, beim Wiederverbinden nachholen
        await ctx.set_offline(True)
        o1 = await pg.evaluate("async () => (await aiSyncModels()).state")
        await ctx.set_offline(False)
        await pg.wait_for_function("() => AI.sync.state === 'ok' && !AI.sync.promise", timeout=20000)
        ok(o1 == 'offline', 'offline: Zustand „offline“, beim Wiederverbinden automatisch erneut gesucht')
        # 7) Banner abschaltbar
        await pg.evaluate("() => { App.settings.splash = false; store.set('settings', App.settings); }")
        await pg.goto(APP + '?splash=1&models=' + MODELS); await ready(pg)
        ok(not await pg.evaluate("() => !!document.getElementById('splash') || window.sideraSplash.shown"), 'Einstellung „Startbanner“ aus → kein Banner')
        await ctx.close()

        # 8) Modellliste nicht erreichbar: Start läuft normal, eingebettete Versionen arbeiten
        ctx = await b.new_context(); pg = watch(await ctx.new_page()); t0 = time.time()
        await pg.goto(APP + '?splash=1&models=http://127.0.0.1:9/'); await ready(pg); await synced(pg)
        r = await pg.evaluate("async () => ({ state: AI.sync.state, rec: (await aiGetModel('noise', 'auto')).id })")
        ok(r['state'] == 'error' and r['rec'] == 'werk:%d' % newest and time.time() - t0 < 30, 'Modellliste nicht erreichbar: Start ohne Fehler, NoiseX %d eingebettet (%s)' % (newest, r))
        # 9) Eigenes Modell aus älteren Sidera-Versionen (Schlüssel = Netzname) wird zur eigenen Version 1 und bleibt aktiv
        await pg.evaluate('''async () => { const f = aiFactory('star'), flat = Float32Array.from(aiFlat(f));
          await aiDbOp('readwrite', st => st.put({ spec: f.spec, flat, meta: { steps: 50, mode: 'pair', date: '2026-01-02' } }, 'star')); }''')
        await pg.reload(); await ready(pg)
        r = await pg.evaluate("async () => ({ ids: aiVersions('star').map(v => v.id), act: aiActiveId('star'), keys: await aiDbOp('readonly', st => st.getAllKeys()) })")
        ok('eigen:1' in r['ids'] and r['act'] == 'eigen:1' and 'star' not in r['keys'] and 'star|eigen:1' in r['keys'], 'altes eigenes StarX-Modell übernommen: %s' % r)
        await ctx.close(); await b.close()
        ok(not errs, 'keine Skriptfehler' + ('' if not errs else ': ' + ' | '.join(errs[:5])))

try:
    asyncio.run(main())
finally:
    srv.terminate(); shutil.rmtree(FAKE, ignore_errors=True)
print('KI-Versionen im Browser: ' + ('%d Fehler' % len(fails) if fails else 'alles in Ordnung'))
sys.exit(1 if fails else 0)
