# Sidera – Hinweise für Claude Code

Antworten an den Nutzer auf **Deutsch**. Kommentare und UI-Texte im Code ebenfalls auf Deutsch.

## Build & Tests
- Nach jeder Änderung: `python3 build.py` (bei geänderten Texten vorher `python3 i18n/build_i18n.py`).
- Syntaxprüfung: beide Skripte aus `dist/index.html` (`<script id="sidera-core">` und das folgende UI-Skript) mit `node --check` prüfen.
- Node-Tests: `python3 tools/run_node_test.py <datei>` (`--ai` für KI-Tests). Alle: `tools/run_all_tests.sh`.
- UI-Tests unter `test/ui/` brauchen `test/out/jupiter_test.ser` → `python3 tools/run_node_test.py make_test_video.js`.
- Browser-Tests starten Chromium über `test/pwlaunch.py` (`from pwlaunch import launch`), nicht direkt.

## Architektur
- Eine HTML-Datei ohne Laufzeit-Abhängigkeiten; Dateien in `src/` werden in der Reihenfolge aus `build.py` verkettet (globaler Scope, keine Module). Neue Dateien in `build.py` eintragen.
- Dateien mit Präfix < 80 dürfen kein DOM benutzen (werden in Node getestet).
- `Img(w, h, nc, ch)`: Float32-Kanäle, Werte 0…1. Prozesse über `defProc({ id, cat, kind, params, run, widget, realtime })`, Parameter mit `pNum/pInt/pBool/pSel/pView/pViews/pText/pHid`. Widgets in `WIDGETS.<name>`.
- Datei-Leser: Bildgröße mit `checkImageDims` und Datenlänge prüfen, bevor `new Img` Speicher reserviert; `inflateBytes(u8, fmt, maxOut)`
  immer mit Obergrenze. Test: `python3 tools/run_node_test.py io_security_test.js`.
- Parameter aus Dateien/Skripten laufen durch `procParamsMerged` (Typprüfung gegen das Schema); `PROCS` hat keinen Prototyp.
- Lange Prozesse rufen `await job.step(f, msg)` auf → Fortschritt, Restzeit (`EtaEstimator` in `10_core.js`) und Abbruch.

## Rechen-Thread (Worker)
- `build.py` teilt die Seite in zwei Skripte: Kern (`<script id="sidera-core">`: Präfix < 80 und `84_`, `85_ai`, `87_`, `88_`) und
  UI. Der Kern läuft zusätzlich als Worker (`src/79w_worker.js`, Hauptseite `src/80w_ui_compute.js`): Prozesse, Echtzeitvorschau,
  Verlauf-Rekonstruktion und das Lesen großer Dateien (FITS/XISF/TIFF/PNG) laufen dort, die Oberfläche bleibt flüssig.
  Kern-Dateien dürfen deshalb auch kein `window`/`document` voraussetzen.
- Prozesse, die DOM, Schriften oder Videoquellen brauchen, mit `main: true` im Hauptthread lassen. Fehlt im Worker etwas
  (`ReferenceError`/`TypeError`/nicht übertragbare Daten, unbekannter Prozess, > 1,5 GB), läuft der Prozess automatisch im
  Hauptthread weiter (`Compute.stats`). Einstellung `App.settings.worker`. Neue Prozesse mit `python3 test/ui/worker_ui.py <Id>`
  prüfen (gleiches Ergebnis in beiden Threads); Ruckeln über den größten Abstand zwischen zwei Bildern (Test „flüssig“).
- Projektdatei `.sidera` (`src/79p_project.js` Format + Prüfung, `src/83p_ui_project.js` Speichern/Öffnen und Vorher/Nachher mit
  Taste V): Kopf vor dem Reservieren gegen die Dateigröße prüfen, Parameter über `procParamsMerged`. Tests:
  `python3 tools/run_node_test.py project_test.js`, `python3 test/ui/project_ui.py`.

## Rust-Rechenkern (WebAssembly)
- `rust/` (ohne Crates, nur `extern "C"`-Funktionen `rs_*`) → `python3 tools/build_rust.py` → `src/12_rust_wasm.js` (erzeugt, nicht von Hand ändern,
  mit einchecken). Braucht Rust mit `wasm32-unknown-unknown`; `build.py` selbst nicht, es prüft aber die Prüfsumme und bricht bei
  veraltetem Kern ab (`tools/build_rust.py --check`).
- Brücke `src/11_rust.js`: `rsKernel(n)` liefert den Kern oder `null`; jede Funktion gibt bei Fehlern `undefined` zurück → der
  JavaScript-Code darunter rechnet. **Die JS-Fassungen bleiben Referenz und Rückfall**: Änderungen am Algorithmus immer in beiden.
  Bitgleich, außer KI-Netze, TGV und Ausrichtungspunkte der Planeten (Toleranzen in den Tests). `RS.off = true` erzwingt JavaScript.
- Tests: `python3 tools/run_node_test.py rust_test.js --ai` (`SIDERA_BENCH=1` zeigt Laufzeiten), `python3 test/ui/rust_ui.py`
  (Browser mit und ohne WebAssembly). Die CSP des Desktop-Programms braucht `'wasm-unsafe-eval'`.
- Neue Schleifen nur nach Rust holen, wenn es messbar schneller ist (Statistik/Quickselect war es nicht).

## Übersetzung (wichtig)
- Deutsche Texte sind die Schlüssel. Schlüssel **nie neu generieren**, nur anhängen:
  - kurze Texte: an `i18n/keys12.json` und in `keys_final.json` am Ende von Tier 1+2 (vor dem ersten Tier-3-Eintrag); Zeilen in `tr/en.txt`/`tr/ru.txt` anhängen (Abschnitte `§n` à 25 Zeilen, `=` = wie Deutsch)
  - lange Texte: Tier 3 am Ende von `keys_final.json`, Einträge in `tr/*_t3.txt` getrennt durch `\n⁂\n`
- Dynamische Texte mit `t('… {0} …', wert)`; Template-Literals werden nicht übersetzt.
- Nur `de`, `en`, `ru` werden gebaut (`INCLUDE` in `build_i18n.py`).

## Prozess-Erklärungen (Info-Knopf)
- Neue Prozesse brauchen einen Eintrag in `PROC_HELP` (`src/85h_proc_help.js`): `[wie er funktioniert, wie man ihn einsetzt]`. Beide Texte als Stufe-3-Schlüssel übersetzen.
- …und ein Symbol in `PROC_ICO` (`src/81i_proc_icons.js`, 20×20-Strichzeichnung in `currentColor`, ohne feste Farben); ohne Eintrag
  erscheint das Symbol der Kategorie (`PROC_CAT_ICO`). `procIco(id, size)` liefert das SVG (Explorer, Menüs, Dialogkopf, Erklärung, Process-Icons).

## Desktop-Programm
- `desktop/` (Electron). `npm start` dort startet die App mit dem aktuellen `dist/index.html`.
- Version nur über `node desktop/scripts/version.js x.y.z` ändern (hält `APP_VERSION` und `desktop/package.json` gleich). Release = Tag `vx.y.z` pushen oder Workflow „Desktop-App“ manuell mit `release: true` starten (legt Release + Tag selbst an; Hinweise in `desktop/release-notes.md`).
- macOS: universelles, nur ad hoc signiertes Paket (ohne Apple-Zertifikat nicht notarisiert → Erststart über „Dennoch öffnen“,
  Anleitung `desktop/build/mac-erststart.txt` liegt im DMG). Jeder Mac-Build prüft `desktop/scripts/check-mac.sh` (Signatur,
  x86_64 + arm64, Gatekeeper, Start über `desktop/scripts/smoke.js` nativ und per Rosetta); `smoke.js` läuft auch lokal:
  `xvfb-run -a node scripts/smoke.js node_modules/electron/dist/electron . --no-sandbox` in `desktop/`.
- Updater testen: `SIDERA_UPDATE_URL=http://…/` zeigt auf einen Ordner mit `latest-*.yml` (generic provider).
- Updater-Logik (offline, Zeitlimit, Wiederholung) ohne Electron prüfen: `node test/desktop_updater_test.js`.
- Content-Security-Policy (`CSP` in `desktop/main.js`) nur zusammen mit `python3 test/ui/csp_ui.py` ändern (liest die Richtlinie
  aus `main.js` und prüft die App damit: Worker, Export, Echtzeit). Berechtigungen: nur `clipboard-sanitized-write`.
- Python-Build-Skripte immer mit `encoding='utf-8'` lesen/schreiben – der Windows-Runner nutzt sonst cp1252.

## Aufnahme (Alpaca, INDI, ASCOM)
- Kern ohne DOM in `src/76c_capture.js` (Alpaca-Client mit austauschbarem Transport, ImageBytes, HFR, Autofokus, Sequenzen,
  Live-Stacking), `src/76i_indi.js` (INDI-Client + `IndiDevice`, Präzession J2000↔JNow) und `src/76d_ascom.js` (`AscomDevice`);
  alle Geräte-Adapter haben dieselbe Schnittstelle (`get`/`put` mit Alpaca-Namen, `connect`, `imageArray`).
  Oberfläche in `src/86a_ui_capture.js`: eigener Arbeitsbereich (Reiter „Bearbeitung | Aufnahme“ oben, `setAppMode` in
  `81_ui_shell.js`), Panel `#capturePanel` ersetzt links den Prozess-Explorer (am Handy dieselbe Schublade).
  Gerätenamen und Log mit `data-noi18n` (nicht übersetzen).
- Ohne Geräte testen: `node tools/alpaca_sim.js` (Port 11111); INDI: `apt install indi-bin`, Simulatoren `indi_simulator_*`;
  ASCOM unter Linux: Mono (`mcs`, `mono`) mit `test/ascom/SideraTestDrivers.cs`.
- Tests: `python3 tools/run_node_test.py capture_test.js`, `… indi_test.js`, `… desktop_ascom_test.js`,
  `node test/desktop_alpaca_test.js`, `node test/desktop_indi_test.js`, `python3 test/ui/capture_ui.py`, `python3 test/ui/capture_tab_ui.py`,
  `python3 test/ui/capture_drivers_ui.py` (INDI + ASCOM über die echten Brücken via `test/ui/driver_relay.js`).
  Echtes COM unter Windows prüft der Workflow „ASCOM-Brücke“ (`.github/workflows/ascom.yml`) – nach Änderungen an
  `desktop/ascom/` oder `desktop/ascom_bridge.js` dessen Lauf ansehen.
- Desktop-Brücken: `desktop/alpaca_bridge.js` (nur lokale IPs nach DNS-Auflösung, nur Alpaca-Pfade, GET/PUT),
  `desktop/indi_bridge.js` (nur lokale IPs, nur einzeilige INDI-Befehle, ≤ 8 Verbindungen je Fenster),
  `desktop/ascom_bridge.js` + Hilfsprogramm `desktop/ascom/SideraAscom.cs` (C# 5, .NET Framework 4; nur Treiber aus dem
  ASCOM-Profil, feste Listen erlaubter Eigenschaften/Methoden – neue Member dort und in `ASCOM_METHODS` eintragen).
  IPC prüft den Absender (`sidera:`). Gespeichert wird nur mit geprüftem Dateinamen im gewählten Ordner (`sidera:capture-write`).
- Himmel (Reiter „Himmel“ im Aufnahme-Panel): Kern ohne DOM `src/76s_sky.js` (Suche, Projektionen, Bildfeld `skyFov`, Mosaik
  `skyMosaic`, Sternzeit/Höhe, Stellarium-Fernsteuerung), Katalog `src/76k_skycat.js` wird von `tools/make_skycat.py` erzeugt
  (nicht von Hand ändern; Daten: OpenNGC CC BY-SA 4.0, d3-celestial/XHIP BSD-3 – Nachweis im Reiter beibehalten). Oberfläche
  `src/86s_ui_sky.js` (Karte `#skymap` über der Bildfläche). Desktop: `desktop/stellarium_bridge.js` (Remote Control nur lokal,
  drei Pfade; Teleskop-Server nur 127.0.0.1/::1, ≤ 4 Clients). Stellarium selbst wird nicht eingebettet (GPL).
  Tests: `… sky_test.js`, `node test/desktop_stellarium_test.js`, `python3 test/ui/sky_ui.py`, `python3 test/ui/sky_stellarium_ui.py`.
- ASIAIR hat keine offene Steuer-API – nicht als „unterstützt“ bezeichnen. StellarMate/Astroberry laufen über INDI.

## Schachrätsel
- `tools/gen_puzzles.js <seed> <minuten>` erzeugt Kandidaten, `tools/pack_puzzles.js <dateien…>` prüft sie unabhängig und schreibt `src/78_chess_puzzles.js`. Engine-Änderungen mit `node tools/perft.js` prüfen.

## Gestaltung
- Leitbild: nüchternes, dichtes Werkzeugprogramm wie klassische Astro-Software (Vorbild im Charakter: PixInsight; Name, Logo und
  Symbole anderer Programme nicht übernehmen). Keine Karten mit großen Radien, Pillen-Reiter, getönten Symbol-Kacheln, weichen
  Schatten oder Serifen-Überschriften in der Oberfläche.
- Farben/Schriften nur über die Tokens in `:root` (`src/styles.css`): `--bg` (Arbeitsfläche), `--panel`, `--raise` (Knöpfe), `--field`,
  `--title`/`--title-on` (Titelleisten, Abschnittsbalken/aktives Fenster), `--ink`, `--muted`, `--sel` + `--sel-bg`/`--sel-ink` (Blau: Auswahl,
  Fokus, Hauptknopf), `--accent` (Bernstein, nur Markierungen: Kurven, Rahmen, „bearbeitet“), `--r` (2px), `--img-bg` (Bildfenster innen,
  immer dunkel). Keine festen Farben in CSS – Tönungen mit `color-mix(in srgb, var(--sel) 10%, transparent)`. Markierungen im Bild
  (Canvas): `MARK_COL` (`80_ui_core.js`). Canvas-Schriften: `"Sidera Sans"` (Open Sans), `"Sidera Mono"`; `"Sidera Serif"` nur im Startbanner.
- Größen über `--fs`/`--fs-s`/`--fs-xs`/`--fs-l`, `--ctl`/`--ctl-s` (Höhe von Knöpfen/Feldern), `--title-h`, `--row-y`: dicht mit der Maus, größer im
  Block `@media (pointer: coarse), (max-width: 999px)` – deshalb keine festen Schrift- und Knopfgrößen setzen.
- Prozessdialoge am PC: Beschriftung rechtsbündig | Zahl | Regler in einer Zeile (Abschnitt „Feinschliff“), am Handy untereinander.
- Drei Themen: hell = `:root`, dunkel = Klasse `theme-dark` (Standard), Rotlicht = Klasse `rotlicht` (übersteuert beide, steht
  zuletzt). Neue Tokens in allen drei Blöcken setzen. Einstellung `App.settings.theme` (`dark` = Standard, auch ohne Eintrag/`light`/`system`), angewendet in
  `src/splash.js` (vor dem ersten Bild) und `applyTheme` (`81_ui_shell.js`); umschalten mit `setTheme(v)` (Knopf `#qTheme` in der Kopfzeile,
  Menü „Fenster → Erscheinungsbild“, Einstellungen). Startbanner ist immer dunkel.
- Diagramme (Canvas) holen Farben über `chartPal()` (`81_ui_shell.js`: Hintergrund, Raster, Kanalfarben, `blend`) und werden
  nach Thema-/Rotlicht-Wechsel über `redrawCharts()` neu gezeichnet (Widgets mit `draw(d)`). Test: `python3 test/ui/theme_ui.py`.
- Logo = Hubble-Bild des Pferdekopfnebels (NASA, ESA, and The Hubble Heritage Team (STScI/AURA)); Bildnachweis immer klein
  unten links mitführen. `python3 tools/make_logo.py` erzeugt aus `src/logo/horsehead.jpg` Banner, Symbol und `desktop/build/icon.png`.
- Schriften liegen als woff2 in `src/fonts/` (`<paket>-<latin|cyrillic>-<gewicht>-<normal|italic>.woff2`), `build.py` bettet sie ein.
- Kopfzeile: `fitTopbar` (`81_ui_shell.js`) verdichtet sie stufenweise (`.topbar.fit1…7`), damit nichts abgeschnitten wird;
  neue Knöpfe dort einplanen und mit `test/ui/capture_tab_ui.py` (alle Breiten und Sprachen) prüfen. Dialoge und Prozessbaum: `python3 test/ui/design_ui.py`.

## Assistent & KI-Gewichte
- Schritte in `ASSIST_STEPS` (`src/86t_ui_assistant.js`): `t`, `s`, `why` sind Übersetzungsschlüssel.
- Neue Gewichte: `python3 tools/train_ai.py --install <json> --notes … --notes-en … --notes-ru …` legt eine neue Werksversion
  `models/<netz>-v<N>.json` an, trägt sie in `models/manifest.json` ein und bettet sie in `src/87_ai_weights.js` ein; dann
  `python3 tools/make_nn_ref.py` und KI-Tests; Ergebnis immer auch visuell prüfen. Bestehende Dateien in `models/` nie ändern
  (Prüfsummen im Manifest; installierte Programme laden beim Start nur Versionen, die neuer sind als ihre eigenen).
- Versionslogik testen: `python3 tools/run_node_test.py ai_versions_test.js --ai` und `python3 test/ui/ai_versions_ui.py`
  (Startbanner, Auto-Download über einen lokalen Server, Auswahl, Sprachen). Startfenster des Desktop-Programms: `node test/desktop_splash_test.js`.
- Trainingsdaten: nur die Roh-Stacks und die vom Nutzer bereitgestellten HQ-Bilder; Vorher/Nachher-Beispiele anderer Programme
  nur zum Vergleichen, nie zum Trainieren. Herkunft in `AI_DATA_CREDITS` (`src/85_ai_procs.js`).
- Caelum-Galaxienschutz (`aiFindGalaxies`/`aiRestoreGalaxies`/`aiGalaxyMask` in `85_ai_procs.js`): Regeln nur zusammen mit
  `python3 tools/run_node_test.py galaxy_protect_test.js --ai` und einem Vergleich an echten Bildern (M31/M32, NGC 7331, M81/M82
  mit IFN und Hintergrundgalaxien in zwei Auflösungen, Nebel mit hellen Spike-Sternen wie IC 1805 – dort darf nichts geschützt
  werden) ändern. Klassen: E/C/S/B große, e/s kleine Hintergrundgalaxien, N Kern auf einem Bulge (Sockel aus dem sternlosen Bild).
  Die verkleinerten Durchgänge (große Sterne) brauchen weiche Scheiben und die Grundlinienkorrektur – sonst Kreise/„Sternschatten“.
- Caelum `synthstars`: bessere Validierung ≠ bessere Sternentfernung (simulierte statt echter Sterne). Vor `--install` an echten,
  nicht trainierten Ausschnitten Sternreste gegen die Vorversion messen; `--galaxies`, echte Sternstempel (`--stars`) und
  bereinigte sternlose Hintergründe haben das bisher verschlechtert (Caelum 1 bleibt Werksstand).
