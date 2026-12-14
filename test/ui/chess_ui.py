import asyncio, json, sys
from playwright.async_api import async_playwright
import os
import os as _os, sys as _sys
_sys.path.insert(0, _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), '..'))
from pwlaunch import launch
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUTDIR = os.path.join(ROOT, 'test', 'out'); os.makedirs(OUTDIR, exist_ok=True)
VIDEO = os.path.join(OUTDIR, 'jupiter_test.ser')

MOBILE = '--mobile' in sys.argv; LANG = sys.argv[sys.argv.index('--lang') + 1] if '--lang' in sys.argv else 'de'
async def main():
    async with async_playwright() as p:
        b = await launch(p)
        ctx = await b.new_context(viewport={'width': 390, 'height': 844} if MOBILE else {'width': 1300, 'height': 860}, device_scale_factor=2 if MOBILE else 1, is_mobile=MOBILE, has_touch=MOBILE)
        pg = await ctx.new_page(); errs = []
        pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
        await pg.goto('file://' + os.path.join(ROOT, 'dist', 'index.html'))
        await pg.wait_for_function('() => typeof App !== "undefined" && App.ready', timeout=60000)
        if LANG != 'de': await pg.evaluate(f"setLanguage('{LANG}')")
        # Langer Prozess (simuliert): Erfahrungswert 25 s → Schachangebot im Fortschrittsfenster
        await pg.evaluate('() => { window._job = new Job((f, m) => setBusy(f, m)); showBusy("BlurX", window._job, { prior: 25 }); setBusy(0.12, "Kachel 3/24"); }')
        await pg.wait_for_timeout(700)
        offer = await pg.evaluate('() => ({ chessBtn: !document.getElementById("busyChess").hidden, eta: document.getElementById("busyEta").textContent, btn: document.getElementById("busyChess").textContent.trim() })')
        print('Angebot:', offer)
        await pg.screenshot(path=os.path.join(OUTDIR, f'ch_0_offer_{LANG}{"_m" if MOBILE else ""}.png'))
        await pg.click('#busyChess')
        await pg.wait_for_timeout(1300)
        st = await pg.evaluate('() => ({ pieces: CHESS.board.querySelectorAll("svg.cp").length, job: CHESS.jobTitle.textContent + " | " + CHESS.jobEta.textContent, status: CHESS.status.textContent, pz: CHESS.pz, solver: CHESS.solver, idx: CHESS.idx })')
        print('Rätsel:', json.dumps(st, ensure_ascii=False))
        await pg.screenshot(path=os.path.join(OUTDIR, f'ch_1_board_{LANG}{"_m" if MOBILE else ""}.png'))
        # Falscher Zug → Rückmeldung und Rücknahme
        wrong = await pg.evaluate('''() => { const p = CHESS.pos, want = CHESS.pz.moves[CHESS.idx]; const m = p.legal().find(x => { if (p.uci(x) === want) return false; p.make(x); const mt = p.isMate(); p.unmake(); return !mt && !Chess.mPromo(x); }); return m ? [Chess.mFrom(m), Chess.mTo(m), p.uci(m)] : null; }''')
        async def click_sq(s):
            el = await pg.query_selector(f'.chess-board [data-sq="{s}"]'); bb = await el.bounding_box()
            await pg.mouse.click(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2)
        if wrong:
            await click_sq(wrong[0]); await click_sq(wrong[1]); await pg.wait_for_timeout(150)
            w1 = await pg.evaluate('() => CHESS.status.textContent + " / " + CHESS.status.className')
            await pg.wait_for_timeout(900)
            print('Falscher Zug', wrong[2], '→', w1, '| zurückgenommen:', await pg.evaluate('() => !CHESS.lock'))
        # Tipp
        await pg.evaluate('() => chessHint()'); print('Tipp:', await pg.evaluate('() => CHESS.status.textContent'))
        # Richtige Lösung per Ziehen (Drag) bzw. Tippen
        n = 0
        while not await pg.evaluate('() => CHESS.done') and n < 6:
            mv = await pg.evaluate('() => { const m = CHESS.pos.fromUci(CHESS.pz.moves[CHESS.idx]); return [Chess.mFrom(m), Chess.mTo(m), Chess.mPromo(m)]; }')
            if n == 0 and not MOBILE:
                a = await (await pg.query_selector(f'.chess-board [data-sq="{mv[0]}"]')).bounding_box(); c = await (await pg.query_selector(f'.chess-board [data-sq="{mv[1]}"]')).bounding_box()
                await pg.mouse.move(a['x'] + a['width'] / 2, a['y'] + a['height'] / 2); await pg.mouse.down()
                await pg.mouse.move(c['x'] + c['width'] / 2, c['y'] + c['height'] / 2, steps=8); await pg.mouse.up()
            else:
                await click_sq(mv[0]); await click_sq(mv[1])
            if mv[2]:
                await pg.wait_for_timeout(100); await pg.click('.chess-promo .cp-btn')
            await pg.wait_for_timeout(1000); n += 1
        print('Ergebnis:', await pg.evaluate('() => ({ done: CHESS.done, status: CHESS.status.textContent, meta: CHESS.meta.textContent })'))
        await pg.screenshot(path=os.path.join(OUTDIR, f'ch_2_solved_{LANG}{"_m" if MOBILE else ""}.png'))
        # Prozess endet
        await pg.evaluate('() => hideBusy()'); await pg.wait_for_timeout(200)
        print('Nach Prozessende:', await pg.evaluate('() => CHESS.jobTitle.textContent + " | Knopf: " + !CHESS.jobDone.hidden'))
        # Viele Rätsel ohne Wiederholung
        ids = await pg.evaluate('() => { const s = new Set(); for (let i = 0; i < 60; i++) { chessNext(); s.add(CHESS.pz.id); } return s.size; }')
        print('60 × „Nächstes Rätsel“ → verschiedene:', ids)
        await pg.wait_for_timeout(900)
        await pg.screenshot(path=os.path.join(OUTDIR, f'ch_3_next_{LANG}{"_m" if MOBILE else ""}.png'))
        print('Fehler:', errs[:5]); await b.close()
asyncio.run(main())
