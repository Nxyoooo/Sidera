# Sidera – Astro-Werkbank im Browser

Bildbearbeitung für Astrofotos nach dem Vorbild von PixInsight, als **eine einzige HTML-Datei** ohne Server und ohne Abhängigkeiten zur Laufzeit. Läuft am Desktop und am Handy.

- über 120 Prozesse (Kalibrierung, Stacking, Hintergrund, Rauschen, Strecken, Farbe, Geometrie, PixelMath, Masken …)
- eigene neuronale Netze: **BlurX**, **NoiseX**, **StarX** plus KI-Labor zum Weitertrainieren
- **Planeten**: SER/AVI/MP4/WebM/Bildfolgen, Stacking mit Ausrichtungspunkten (wie AutoStakkert), PIPP-Export, Wavelets (wie RegiStax), RGB-Ausrichtung
- Fenster-Arbeitsfläche mit Prozess-Icons, Verlauf, Skripte, Batch
- Restzeit-Schätzung für jeden Prozess, bei Wartezeiten über 10 s ein **Schachrätsel** (1.552 geprüfte Aufgaben)
- Sprachen: Deutsch (Quelle), Englisch, Russisch

## Bauen

```bash
python3 i18n/build_i18n.py   # Übersetzungen → src/88_i18n_data.js
python3 build.py             # src/* → dist/index.html
```

`dist/index.html` einfach im Browser öffnen.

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
| `tools/` | Testrunner, Schach-Perft, Rätselgenerator und -prüfer |
| `test/` | Node-Tests (`*.js`), Browser-Tests (`*.py`, `ui/`), Ausgaben in `test/out/` |
