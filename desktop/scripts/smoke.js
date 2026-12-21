// Starttest für das gebaute Programm (CI, macOS/Windows/Linux): node scripts/smoke.js <Programmdatei>
// Startet Sidera über Playwright, wartet auf das Hauptfenster, erzeugt ein Testbild und rechnet einen Prozess
// im Rechen-Thread; der Rust-Kern (WebAssembly) muss unter der CSP des Programms laden. Beendet sich mit Code 1, wenn etwas davon fehlschlägt oder die Seite Fehler meldet.
const { _electron } = require('playwright-core');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const exe = process.argv[2];
  if (!exe) throw new Error('Pfad zum Programm fehlt');
  const app = await _electron.launch({ executablePath: exe, args: process.argv.slice(3), env: { ...process.env, SIDERA_NO_UPDATE: '1' }, timeout: 180000 });
  const errs = [];
  let page = null;
  const until = Date.now() + 180000;
  while (!page && Date.now() < until) {
    page = app.windows().find(w => w.url().startsWith('sidera://app/index.html')) || null;
    if (!page) await sleep(500);
  }
  if (!page) throw new Error('Hauptfenster erscheint nicht: ' + app.windows().map(w => w.url()).join(', '));
  page.on('pageerror', e => errs.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await page.waitForFunction(() => typeof App !== 'undefined' && App.ready, null, { timeout: 180000 });
  const r = await page.evaluate(async () => {
    await newSynthImage();
    const t0 = performance.now();
    await runProcess('ArcsinhStretch');
    return { version: APP_VERSION, views: App.views.size, worker: Compute.stats.worker, fallback: Compute.stats.fallback, ms: Math.round(performance.now() - t0),
      rust: !!rsKernel(), rustError: RS.error,
      desktop: typeof window.SideraDesktop === 'object', ua: navigator.userAgent, cores: navigator.hardwareConcurrency };
  });
  const arch = await app.evaluate(() => process.arch);
  console.log(JSON.stringify({ arch, ...r, errors: errs }, null, 1));
  await app.close();
  if (!r.views || r.worker < 1 || !r.desktop || !r.rust || errs.length) process.exit(1);
})().catch(e => { console.error(e); process.exit(1); });
