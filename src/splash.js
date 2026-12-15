// =====================================================================
//  Startbanner: wird ganz am Anfang des <body> ausgeführt, noch bevor das große Hauptskript geladen ist,
//  und erscheint so sofort beim Start (wie der Begrüßungsbildschirm großer Astro-Programme – eigenes Sidera-Design:
//  Sternkarte mit Koordinatennetz, Fadenkreuz-Logo, Nonius-Skala als Fortschrittsanzeige).
//  Dieselbe Datei steckt in dist/splash.html (eigenes Startfenster des Desktop-Programms).
//  Ohne Abhängigkeiten, ES5-nah; Schnittstelle: window.sideraSplash.{status, models, done, card}.
// =====================================================================
(function () {
  var D = document, W = window;
  var get = function (k, d) { try { var v = localStorage.getItem('sidera.' + k); return v ? JSON.parse(v) : d; } catch (e) { return d; } };
  var lang = get('lang', 'de');
  var SUB = { de: 'Astro-Werkbank', en: 'Astro Workbench', ru: 'Астро-верстак' }, VER = { de: 'Version', en: 'Version', ru: 'Версия' };
  if (get('rotlicht', false)) D.documentElement.classList.add('rotlicht'); // Nachtsicht schonen, schon vor dem ersten Bild
  // Erscheinungsbild (Einstellungen): hell, dunkel oder wie das System – vor dem ersten Bild setzen, damit nichts aufblitzt
  var theme = (get('settings', {}) || {}).theme;
  try { if (theme === 'dark' || (theme !== 'light' && W.matchMedia && W.matchMedia('(prefers-color-scheme: dark)').matches)) D.documentElement.classList.add('theme-dark'); } catch (e) { /* */ }
  var VERSION = '__APP_VERSION__';
  var LOGO = '<svg class="splash-logo" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="8.4" fill="none" stroke="var(--ink)" stroke-width="0.9"/><path d="M13 1.8v2.6M13 21.6v2.6M1.8 13h2.6M21.6 13h2.6" stroke="var(--muted)" stroke-width="0.8"/><circle cx="9.8" cy="16" r=".7" fill="var(--ink)"/><circle cx="15.8" cy="10.3" r="2.2" fill="var(--accent)"/></svg>';
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  // Sternkarte: deterministischer Zufall, damit der Banner bei jedem Start gleich aussieht
  function drawSky(cv, frac) {
    var dpr = Math.min(2, W.devicePixelRatio || 1), w = 640, h = 360;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    var g = cv.getContext('2d'); if (!g) return; g.setTransform(dpr, 0, 0, dpr, 0, 0);
    var cs = getComputedStyle(cv), tok = function (k, d) { return (cs.getPropertyValue(k) || '').trim() || d; }; // Farben der (immer dunklen) Banner-Karte
    var bg = tok('--deep', '#1b1a19'), line = tok('--line', '#3a3935'), line2 = tok('--line-2', '#4e4d48'), ink = tok('--ink', '#f5f4ef'), ink2 = tok('--ink-2', '#cdcbc1'), sel = tok('--sel', '#6aa8ec'), acc = tok('--accent', '#d97757');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    // Koordinatennetz einer Himmelskarte: Deklinationskreise und Stundenlinien um einen Pol unterhalb des Bildes
    var px = w * 0.72, py = h * 2.35;
    g.strokeStyle = line; g.lineWidth = 0.75;
    for (var k = 0; k < 9; k++) { var R = py - h * 0.08 - k * 46; if (R < 40) break; g.beginPath(); g.arc(px, py, R, Math.PI * 1.08, Math.PI * 1.92); g.stroke(); }
    for (var a = -7; a <= 7; a++) { var an = -Math.PI / 2 + a * 0.055; g.beginPath(); g.moveTo(px + Math.cos(an) * (py - h * 0.95), py + Math.sin(an) * (py - h * 0.95)); g.lineTo(px + Math.cos(an) * (py + 40), py + Math.sin(an) * (py + 40)); g.stroke(); }
    var s = 20261214; var rnd = function () { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
    var cols = [ink, ink, ink2, sel];
    for (var i = 0; i < 520; i++) {
      var x = rnd() * w, y = rnd() * (h - 18), m = Math.pow(rnd(), 3.2), c = cols[Math.floor(rnd() * cols.length)];
      var inText = (x < 380 && y > 80 && y < 240) || y > h - 52 || (x > w - 150 && y < 34); // Schrift ruhig halten
      g.globalAlpha = (0.25 + 0.75 * m) * (inText ? 0.3 : 1); g.fillStyle = c;
      g.beginPath(); g.arc(x, y, 0.35 + 1.35 * m, 0, 6.2832); g.fill();
      if (m > 0.86 && !inText) { // wenige helle Sterne mit feinem Fadenkreuz statt Leuchten
        g.strokeStyle = c; g.lineWidth = 0.5; g.globalAlpha = 0.55; var L = 3 + 7 * m;
        g.beginPath(); g.moveTo(x - L, y); g.lineTo(x + L, y); g.moveTo(x, y - L); g.lineTo(x, y + L); g.stroke();
      }
    }
    g.globalAlpha = 1;
    // Nonius-Skala am unteren Rand – füllt sich mit dem Ladefortschritt
    var n = Math.floor((w - 32) / 8), done = Math.round(n * Math.max(0, Math.min(1, frac || 0)));
    g.strokeStyle = line; g.beginPath(); g.moveTo(16, h - 1.5); g.lineTo(w - 16, h - 1.5); g.stroke();
    for (var j = 0; j <= n; j++) {
      var tx = 16 + j * 8 + 0.5, tl = j % 10 === 0 ? 10 : j % 5 === 0 ? 7 : 4;
      g.strokeStyle = j < done ? acc : line2; g.lineWidth = j % 10 === 0 ? 1 : 0.75;
      g.beginPath(); g.moveTo(tx, h - 2); g.lineTo(tx, h - 2 - tl); g.stroke();
    }
  }

  // Banner-Karte (auch für „Über Sidera“): 640×360, skaliert auf kleine Bildschirme
  function card(opts) {
    opts = opts || {};
    var c = D.createElement('div'); c.className = 'splash-card'; c.setAttribute('data-noi18n', '');
    c.innerHTML = '<canvas class="splash-sky" aria-hidden="true"></canvas>' +
      '<div class="splash-ver">' + esc((VER[lang] || VER.de) + ' ' + (opts.version || VERSION)) + '</div>' +
      '<div class="splash-main">' + LOGO + '<div class="splash-titles"><div class="splash-title">Sidera</div><div class="splash-sub">' + esc(SUB[lang] || SUB.de) + '</div></div></div>' +
      '<div class="splash-status" aria-live="polite"></div><div class="splash-models"></div>';
    var cv = c.querySelector('canvas');
    c._frac = opts.frac || 0;
    c._draw = function () { drawSky(cv, c._frac); };
    return c;
  }
  function fit(c) { var s = Math.min(1, (W.innerWidth - 24) / 640, (W.innerHeight - 24) / 360); c.style.transform = s < 1 ? 'scale(' + s.toFixed(3) + ')' : ''; }

  var q = ''; try { q = W.location.search || ''; } catch (e) { /* */ }
  var standalone = /(^|[?&])standalone=1/.test(q); // dist/splash.html im Desktop-Startfenster
  var settings = get('settings', {}) || {};
  var skip = !standalone && (W.SideraDesktop || /(^|[?&])nosplash/.test(q) || settings.splash === false || (navigator.webdriver && !/(^|[?&])splash=1/.test(q)));
  var ov = null, crd = null, t0 = Date.now(), closed = false;
  if (!skip) {
    var vm = /(^|[?&])v=([\w.-]+)/.exec(q);
    crd = card({ version: vm ? vm[2] : VERSION });
    ov = D.createElement('div'); ov.className = 'splash' + (standalone ? ' standalone' : ''); ov.id = 'splash';
    ov.setAttribute('role', 'status'); ov.setAttribute('aria-label', 'Sidera ' + (SUB[lang] || SUB.de));
    ov.appendChild(crd); (D.body || D.documentElement).appendChild(ov);
    if (!standalone) { fit(crd); W.addEventListener('resize', function () { if (crd) fit(crd); }); ov.addEventListener('click', function () { hide(true); }); }
    crd._draw();
  }
  function hide(now) {
    if (closed || !ov) return; closed = true;
    var el = ov, wait = now ? 0 : Math.max(0, 1500 - (Date.now() - t0));
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 380); }, wait);
  }
  W.sideraSplash = {
    shown: !!ov,
    status: function (text, frac) {
      if (W.SideraDesktop && W.SideraDesktop.startup) try { W.SideraDesktop.startup(text, frac, false); } catch (e) { /* */ }
      if (!crd || closed) return;
      if (text != null) crd.querySelector('.splash-status').textContent = text;
      if (frac != null && frac !== crd._frac) { crd._frac = frac; crd._draw(); }
    },
    models: function (text) {
      if (W.SideraDesktop && W.SideraDesktop.startup) try { W.SideraDesktop.startup(null, null, false, text); } catch (e) { /* */ }
      if (crd) crd.querySelector('.splash-models').textContent = text;
    },
    done: function () {
      if (W.SideraDesktop && W.SideraDesktop.startup) try { W.SideraDesktop.startup(null, 1, true); } catch (e) { /* */ }
      if (crd && !closed) { crd._frac = 1; crd._draw(); }
      hide(false);
    },
    card: function (opts) { var c = card(opts); setTimeout(function () { c._draw(); }, 0); return c; }
  };
})();
