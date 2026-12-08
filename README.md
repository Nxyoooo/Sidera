# Sidera – Astro-Werkbank im Browser

Bildbearbeitung für Astrofotos nach dem Vorbild von PixInsight, als **eine einzige HTML-Datei** ohne Server und ohne Abhängigkeiten zur Laufzeit. Läuft am Desktop und am Handy.

- über 120 Prozesse (Kalibrierung, Stacking, Hintergrund, Rauschen, Strecken, Farbe, Geometrie, PixelMath, Masken …)
- eigene neuronale Netze: **BlurX**, **NoiseX**, **StarX** plus KI-Labor zum Weitertrainieren
- **Planeten**: SER/AVI/MP4/WebM/Bildfolgen, Stacking mit Ausrichtungspunkten (wie AutoStakkert), PIPP-Export, Wavelets (wie RegiStax), RGB-Ausrichtung
- Fenster-Arbeitsfläche mit Prozess-Icons, Verlauf, Skripte, Batch
- Restzeit-Schätzung für jeden Prozess, bei Wartezeiten über 10 s ein **Schachrätsel** (1.552 geprüfte Aufgaben)
- Sprachen: Deutsch (Quelle), Englisch, Russisch
- **Info-Knopf „i“** bei jedem Prozess: was er kann, wie er funktioniert, wie man ihn einsetzt, alle Einstellungen
- **Desktop-Programm** für Windows und macOS (und Linux) mit automatischer Update-Prüfung bei jedem Start
- **Bearbeitungs-Assistent** (Werkzeuge → Assistent): acht Schritte vom Stapel zum fertigen Bild (Zuschnitt, Hintergrund,
  Farbe, Schärfe, Strecken, Tonkurve, Sterne, Feinschliff) mit Schrittzähler „06 / 08“, Histogramm und Kurve; jeder Schritt
  automatisch oder von Hand. Am Ende **Reel-Export** als Hochformat-Video (1080×1920, MP4/H.264 wo der Browser es kann)
- **Tonkurve** (ToneCurve): Kontrastkurve gezielt auf den Nebel mit geschütztem Himmel und Sternen plus Feinschärfung 0–3,
  Histogramm und Kurve übereinander, Drehpunkt per Ziehen; **StarReduction**: Sterne in einem Schritt verkleinern
- Gestaltung „Sternwarte“: warmes Schwarz, Papierschrift, ein roter Akzent, Skalenstriche; eingebettete Schriften
  (Fira Sans Condensed, IBM Plex Mono, Spectral – OFL, siehe `src/fonts/OFL.txt`); **Rotlicht-Modus** (Umschalt+R)
  schont die Dunkeladaption am Teleskop

## Bauen

```bash
python3 i18n/build_i18n.py   # Übersetzungen → src/88_i18n_data.js
python3 build.py             # src/* → dist/index.html
```

`dist/index.html` einfach im Browser öffnen.

## Desktop-Programm (Windows, macOS, Linux)

Die Desktop-Version liegt in `desktop/`: eine Electron-Hülle um `dist/index.html` mit Installer und Updater.

```bash
python3 build.py && cd desktop && npm ci
npm start                 # Programm direkt starten
npm run dist:win          # Installer bauen (dist:mac / dist:linux), Ausgabe in desktop/release/
```

**Updates:** Bei jedem Start fragt Sidera die GitHub-Releases dieses Repos ab (Menü *Hilfe → Nach Updates suchen …* jederzeit).
Ist eine neuere Version da, kann man sie installieren, später erinnern lassen oder überspringen. Windows und Linux (AppImage)
laden das Update herunter und installieren es beim Neustart; macOS ersetzt sich nur mit Developer-ID-Signatur selbst –
sonst öffnet Sidera die Release-Seite zum Herunterladen.

**Neue Version veröffentlichen:**

```bash
node desktop/scripts/version.js 1.1.0     # setzt desktop/package.json und APP_VERSION
python3 build.py
git commit -am "Version 1.1.0" && git tag v1.1.0 && git push && git push --tags
```

Der Workflow `.github/workflows/desktop.yml` baut dann Windows-Installer (x64 + ARM), macOS-DMG (Universal) und Linux-AppImage
und veröffentlicht sie als Release – ab dann bieten alle installierten Programme das Update an. Für signierte Programme
die im Workflow genannten Secrets hinterlegen (ohne Signatur: Windows zeigt beim Installieren eine SmartScreen-Warnung,
macOS braucht beim ersten Start Rechtsklick → *Öffnen*).

## KI-Netze mit eigenen Datensätzen trainieren

Neben dem KI-Labor im Programm gibt es ein Kommandozeilen-Werkzeug, das NoiseX, StarX oder BlurX mit allen Bildern
eines Ordners weitertrainiert (FITS, XISF, TIFF, PNG; Farbkamera-Rohbilder werden debayert). Ein Teil der Bilder wird
zur Validierung zurückgehalten; das Ergebnis ist eine Modelldatei, die im KI-Labor importiert werden kann.

```bash
python3 tools/train_ai.py --net noise --data ~/astro/datensatz --steps 2000            # NoiseX aus verrauschten Einzelbildern
python3 tools/train_ai.py --net star --mode pair --data bilder/ --targets sternlos/   # StarX aus Bildpaaren
python3 tools/train_ai.py --net blur --data stacks/ --steps 4000 --write             # BlurX; Sterngröße je Bild gemessen, --write ersetzt die Werksgewichte, wenn die Validierung besser ist
python3 tools/train_ai.py --install modell.json                                       # Modelldatei als Werksgewichte übernehmen
python3 tools/train_ai.py --help                                                     # alle Optionen
python3 tools/make_nn_ref.py                                                         # danach: NumPy-Referenzen für den Paritätstest neu erzeugen
```

Bilder mit 8 Bit (PNG/JPEG) haben eine Quantisierungsstufe von 1/255; die Normierung setzt deshalb eine Untergrenze für
das Rauschen, damit flache Bereiche nicht als „rauschfrei“ gelten. Neue Gewichte immer gegen die Werksgewichte prüfen
(`python3 tools/run_node_test.py ai_engine_test.js --ai`) und das Ergebnis auch ansehen – eine bessere Validierungszahl
allein reicht nicht.

Nur Daten verwenden, deren Lizenz das Training erlaubt, und die Herkunft in `AI_DATA_CREDITS` (`src/85_ai_procs.js`) eintragen.

## Testen

```bash
tools/run_all_tests.sh                          # alles (Browser-Tests brauchen: pip install playwright && playwright install chromium)
python3 tools/run_node_test.py planet_test.js   # einzelner Node-Test gegen die Quellen
```

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/10–78_*.js` | Kern ohne DOM: Bildklasse, I/O, Sterne, Stacking, Prozesse, Video, Schach (in Node testbar) |
| `src/79_i18n.js` | Übersetzung (deutsche Texte sind die Schlüssel, MutationObserver übersetzt das DOM) |
| `src/80–86*.js` | Oberfläche |
| `src/84–87_ai*.js` | KI-Engine, KI-Prozesse, Gewichte |
| `src/88_i18n_data.js` | generiert aus `i18n/` |
| `src/template.html`, `src/styles.css` | Gerüst und Gestaltung |
| `build.py` | Reihenfolge der Quelldateien und Zusammenbau |
| `i18n/` | Schlüssel und Übersetzungen (`tr/en.txt`, `tr/ru.txt`, `*_t3.txt` für lange Texte) |
| `src/85h_proc_help.js` | Erklärungen für den Info-Knopf jedes Prozesses |
| `desktop/` | Desktop-Programm: `main.js` (Fenster, Protokoll `sidera://`), `updater.js`, `preload.js`, Build-Konfiguration in `package.json` |
| `.github/workflows/desktop.yml` | baut und veröffentlicht die Installer bei einem Versions-Tag |
| `tools/` | Testrunner, Schach-Perft, Rätselgenerator und -prüfer, KI-Training (`train_ai.py`), NumPy-Referenz (`make_nn_ref.py`) |
| `src/75t_proc_tone.js`, `src/86t_ui_assistant.js` | Tonkurve; Bearbeitungs-Assistent und Reel-Export |
| `src/fonts/` | eingebettete Schriften (woff2, werden von `build.py` als base64 eingebaut) |
| `test/` | Node-Tests (`*.js`), Browser-Tests (`*.py`, `ui/`), Ausgaben in `test/out/` |
