# Sidera – Astro-Werkbank im Browser

Bildbearbeitung für Astrofotos nach dem Vorbild von PixInsight, als **eine einzige HTML-Datei** ohne Server und ohne Abhängigkeiten zur Laufzeit. Läuft am Desktop und am Handy.

- über 120 Prozesse (Kalibrierung, Stacking, Hintergrund, Rauschen, Strecken, Farbe, Geometrie, PixelMath, Masken …)
- eigene neuronale Netze: **Acies**, **Lenis**, **Caelum** plus KI-Labor zum Weitertrainieren; jedes Nachtraining ergibt eine
  **neue Version**, die man im Prozess und im KI-Labor auswählen kann – neue Versionen lädt Sidera beim Start automatisch
- **Startbanner** beim Öffnen (Web und Desktop) mit Version und Ladestand; abschaltbar in den Einstellungen oder mit `?nosplash`
- **Planeten**: SER/AVI/MP4/WebM/Bildfolgen, Stacking mit Ausrichtungspunkten (wie AutoStakkert), PIPP-Export, Wavelets (wie RegiStax), RGB-Ausrichtung
- Fenster-Arbeitsfläche mit Prozess-Icons, Verlauf, Skripte, Batch
- Restzeit-Schätzung für jeden Prozess, bei Wartezeiten über 10 s ein **Schachrätsel** (1.552 geprüfte Aufgaben)
- Sprachen: Deutsch (Quelle), Englisch, Russisch
- **Info-Knopf „i“** bei jedem Prozess: was er kann, wie er funktioniert, wie man ihn einsetzt, alle Einstellungen
- **Desktop-Programm** für Windows 10/11 (Installer, x64 und ARM) und macOS (und Linux) mit automatischer Update-Prüfung
  bei jedem Start – ohne Internet startet es einfach, die Prüfung wird nachgeholt, sobald eine Verbindung besteht
- **Farbpaletten** (NarrowbandPalette): Hubble (SHO), Hubble Gold/Blau, Foraxx, HOO, HSO, OHS, Echtfarben-Näherung direkt auf
  ein Farbbild mit Dual-/Tri-Band-Filter oder ein SHO-Bild; dieselben Paletten in NarrowbandCombination für getrennte Aufnahmen
- **Bearbeitungs-Assistent** (Werkzeuge → Assistent): acht Schritte vom Stapel zum fertigen Bild (Zuschnitt, Hintergrund,
  Farbe, Schärfe, Strecken, Tonkurve, Sterne, Feinschliff) mit Schrittzähler „06 / 08“, Histogramm und Kurve; jeder Schritt
  automatisch oder von Hand. Am Ende **Reel-Export** als Hochformat-Video (1080×1920, MP4/H.264 wo der Browser es kann)
- **Tonkurve** (ToneCurve): Kontrastkurve gezielt auf den Nebel mit geschütztem Himmel und Sternen plus Feinschärfung 0–3,
  Histogramm und Kurve übereinander, Drehpunkt per Ziehen; **StarReduction**: Sterne in einem Schritt verkleinern
- **Raw-Entwicklung** (RawDevelop): angelehnt an den Camera-Raw-Filter (kein Adobe-Produkt) – Weißabgleich, Belichtung,
  Kontrast, Lichter/Tiefen/Weiß/Schwarz, Klarheit, Struktur, Dunst entfernen, Dynamik/Sättigung, parametrische und
  Punktkurve (RGB/R/G/B), Schärfen mit Kantenmaske, Rauschreduzierung, Farbmischer (8 Farben), Color-Grading (Tiefen,
  Mitteltöne, Lichter, global), Objektivkorrektur (Farbquerfehler, Farbsäume, Vignette), Effekte (Vignette, Körnung),
  Kalibrierung und Profile; „Automatisch“ setzt Schwarz/Weiß/Lichter/Tiefen nach dem Histogramm, Echtzeitvorschau
- **Aufnahme** (eigener Reiter „Aufnahme“ oben neben dem Programmnamen; links steht dann das Aufnahme-Panel statt des
  Prozess-Explorers, Bilder erscheinen auf derselben Bildfläche): Kamera, Filterrad, Fokussierer und Montierung über **ASCOM Alpaca** (LAN/WLAN),
  **INDI** (Linux, macOS, Raspberry Pi, StellarMate, Astroberry) oder direkt über die **ASCOM-Treiber** unter Windows
  steuern – Belichtung, Gain, Binning, Kühlung, Live-Ansicht mit HFR, Live-Stacking (Sterne ausrichten und mitteln),
  Autofokus mit V-Kurve (Hyperbel-Anpassung, zweiter Durchlauf, wenn der Fokus am Rand liegt), GoTo/Parken/Nachführung,
  Handsteuerung, Sequenzen (Light/Flat/Dark/Bias, Filter, Belichtung, Anzahl, Binning; abwechselnd, Autofokus bei
  Filterwechsel/alle N Bilder, Dithern über die Pulsführung der Montierung, Flat-Belichtung automatisch auf 50 %)
  mit FITS-Kopf (Bildart, Belichtung, Gain, Temperatur, Filter, Fokus, Koordinaten, Pixelgröße, Brennweite, Bayer-Muster)
  direkt in einen Ordner – passend für BatchPreprocessing („Offene Bilder zuordnen“ liest IMAGETYP)
- **Himmel** (Aufnahme → „Himmel“, ähnlich der Planung in Stellarium oder auf dem ASIAIR): Himmelskarte mit 5000 Sternen,
  Sternbildern und 1300 Deep-Sky-Objekten (alle Messier-, NGC-/IC-Objekte bis zur Helligkeitsgrenze), Suche nach Name,
  Kennung oder Koordinaten, Höhenverlauf der Nacht mit Durchgang, Auf-/Untergang und Dämmerung, **Bildfeld-Rahmen** aus
  Brennweite und Sensor (auch „Von den Geräten“) mit Drehung, **Mosaik** (Spalten, Zeilen, Überlappung) – Rahmen auf der
  Karte ziehen, **GoTo** auf die Bildmitte oder jedes Mosaikfeld, „Mosaik aufnehmen“ fährt die Felder ab und nimmt je Feld die
  Sequenz auf; die Teleskopposition wird live angezeigt. **Stellarium**: Auswahl aus Stellarium übernehmen und Ziele in
  Stellarium zeigen (Plugin „Remote Control“), im Desktop-Programm zusätzlich als Teleskop für Stellarium („Telescope
  Control“ → „External software or a remote computer“, `localhost`, Port 10001) – GoTo-Befehle aus Stellarium fahren dann
  auf Wunsch die Montierung. Stellarium selbst ist ein eigenes Programm (GPL) und wird nicht eingebettet.
- **Caelum schützt Galaxien**: kompakte und elliptische Galaxien (z. B. M32, der Kern von M31, kleine Hintergrundgalaxien)
  werden nicht mehr als Sterne entfernt; Vordergrundsterne auf den Galaxien verschwinden weiterhin (abschaltbar mit
  „Galaxien schützen“)
- Nüchterne, dichte Oberfläche wie bei klassischer Astro-Software: neutrales Grau, schmale Titelleisten, Prozessliste als
  Baum (Kategorien zuklappbar), Dialoge mit Beschriftung, Zahl und Regler in einer Zeile. Dunkel (Standard), Hell oder
  wie das System über Einstellungen → Erscheinungsbild; bei Touch-Bedienung werden Knöpfe und Regler größer. Bildfenster bleiben innen dunkel. Eingebettete Schriften (Open Sans, IBM Plex Mono, Spectral – OFL, siehe
  `src/fonts/OFL.txt`); **Rotlicht-Modus** (Umschalt+R) schont die Dunkeladaption am Teleskop
- Logo: Pferdekopfnebel im Infrarot, Bild: NASA, ESA, and The Hubble Heritage Team (STScI/AURA) – im App-Symbol,
  Startbanner und Dialog „Über Sidera“ klein unten links genannt; Dateien erzeugt `tools/make_logo.py` aus `src/logo/horsehead.jpg`

## Acies – Dekonvolution und Bildfehler-Korrektur

Acies ist ein eigenes Netz von Sidera. Das Netz arbeitet in einem Durchlauf ohne Iteration und
erfindet keine Details: Es lernt nur, eine bekannte Unschärfe rückgängig zu machen.

| Aufgabe | Umsetzung in Sidera |
| --- | --- |
| PSF automatisch aus den Sternen | Moffat-Fits an Sternen aller Helligkeiten, Median über das Feld |
| PSF in hellen Nebeln | Sternebene ohne Nebel (morphologisches Öffnen), nur die kleinste deutliche Größengruppe zählt als Sterne – Nebelknoten und Galaxienkerne verfälschen die PSF nicht (sonst erfindet die Dekonvolution wurmartige Strukturen) |
| ortsabhängige PSF (Ecken ≠ Mitte) | Raster der FWHM über das Bildfeld, je Pixel interpoliert als Eingang des Netzes |
| Koma, Astigmatismus, Bildfeldwölbung, Verkippung | über die ortsabhängige PSF ausgeglichen; Training mit simulierten Bildfehlern (Zernike-Spotdiagramme: Koma, Astigmatismus, Trefoil, Defokus, sphärische Aberration) im KI-Labor bzw. mit `tools/train_ai.py --aberr` |
| stark verzogene oder kometenförmige Sterne (Nachführsprung, Wind) | vor dem Netz: Stern-PSF aus hellen, freistehenden Sternen (Median der auf den Schwerpunkt ausgerichteten Ausschnitte, je Feld eines 3×3-Rasters), daraus ein Formkern (rund → gemessene Form), beschleunigter Richardson-Lucy auf leicht geglätteter Luminanz; nachgemessen und verworfen, wenn die Sterne nicht deutlich runder werden oder zu stark schrumpfen |
| Nachführfehler, Wind (gleich gerichtet längliche Sterne) | nach dem Netz Richardson-Lucy entlang der gemessenen Richtung, kachelweise aus dem PSF-Raster, nach unten durch den sternlosen Hintergrund begrenzt (keine dunklen Flecken); Option „Längliche Sterne runden“ |
| Seeing / Unschärfe je Farbkanal, Farblängsfehler | Sternbreite je Kanal gemessen, eigene Bedingung je Kanal |
| Farbquerfehler | Sternlagen Rot/Blau gegen Grün: Skalierung um die Bildmitte plus Verschiebung, vor der Dekonvolution ausgeglichen |
| Drizzle 2× | Drizzle-Simulation (versetzte Teilbilder, Tropfengröße, korreliertes Rauschen) für das Training (`--drizzle`) |
| Sterne und Flächen getrennt | Sternmaske; „Sterne schärfen“, „Nichtstellare Strukturen schärfen“, eigene PSF für Nichtstellares, Sternhalos anpassen |
| nur korrigieren, nicht schärfen | „Nur korrigieren“ bringt das korrigierte Ergebnis wieder rund auf die gemessene Sterngröße |
| Analyse | **PSFField**: FWHM, Elongation und Ausrichtung in neun Bereichen, Verkippung, Bildfeldwölbung, Farbfehler, 3×3-Mosaik |

Messwerte (Ausschnitte 960×720, Werkseinstellungen; FWHM aus dem Radialprofil, Achsenverhältnis aus gewichteten Momenten
heller, freistehender Sterne):

| Aufnahme | FWHM vorher → nachher | Achsenverhältnis vorher → nachher | nur korrigieren: Achsen |
| --- | --- | --- | --- |
| Orion (Roh-Stack, Nachführfehler) | 2,13 → 1,85 px | 1,46 → 1,38 | 1,28 |
| Plejaden (Roh-Stack, Nachführfehler) | 2,32 → 1,88 px | 1,43 → 1,33 | 1,29 |
| Taurus (HQ-Aufnahme) | 1,85 → 1,28 px | 1,21 → 1,19 | 1,07 |

Simulierte Koma + Astigmatismus + Farbquerfehler (Wahrheit 1,87 px / Achsen 1,21): Mitte 3,89 → 1,79 px, Rand 5,15 → 2,01 px,
Achsen am Rand 1,27 → 1,23, Farbversatz 0,71 → 0,25 px.

Lineares Sternfeld (1000×700, Moffat-Sterne, Wahrheit 2,16 px / Achsen 1,02) mit simuliertem Nachführfehler:

| Fehler | vorher | Acies ohne Stern-PSF | Acies mit Stern-PSF |
| --- | --- | --- | --- |
| Kometenschweif 9 px (heller Kopf, ausklingende Spur) | 3,88 px / Achsen 2,11 | 3,01 px / 1,84 | 1,98 px / 1,20 |
| gleichmäßige Spur 5 px | 3,62 px / Achsen 1,88 | 2,60 px / 1,83 | 2,00 px / 1,29 |

Nichtstellare Details (HQ-Aufnahme 2×2 gebinnt = Wahrheit, Moffat 3,2 px + Rauschen; gemessen nur außerhalb der Sterne;
„Detail-Korrelation“ = Hochpass-Korrelation mit der Wahrheit, „Detailstärke“ = Hochpass-Amplitude relativ zur Wahrheit):

| Aufnahme | RMSE vorher → nachher | Detail-Korrelation | Detailstärke |
| --- | --- | --- | --- |
| Galaxie NGC 7331, Standard 0,5 | 12,6 → 9,8 ·10⁻³ | 0,68 → 0,79 | 0,40 → 0,69 |
| Galaxie NGC 7331, 0,75 | 12,6 → 9,6 ·10⁻³ | 0,68 → 0,79 | 0,40 → 0,79 |
| Pelikan-Nebel (hell, wenige Sterne), Standard 0,5 | 17,7 → 16,3 ·10⁻³ | 0,70 → 0,71 | 0,40 → 0,53 |

Vor der Messung auf der Sternebene wurde im Pelikan-Nebel eine PSF von 25 px gemessen (Nebelknoten statt Sternen); Acies
verschlechterte das Bild auf RMSE 37,8·10⁻³ mit erfundenen Strukturen. Für Galaxien und Nebel ist „Nichtstellare Strukturen
schärfen“ 0,75 einen Versuch wert; der Standard bleibt 0,5, weil die Sterne in echten Aufnahmen damit minimal besser
bleiben.

Grenze: Auf bereits gestreckten Bildern ist die gemittelte Stern-PSF unzuverlässig. Eine starke simulierte Drift auf einer
gestreckten Aufnahme (Achsenverhältnis 1,56–1,73) wird zwar kleiner (FWHM 4,6 → 2,0 px), die Formkorrektur wird dort aber
verworfen, und die Sterne bleiben länglich. Acies gehört vor das Strecken.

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

**Windows 10/11:** `Sidera-Setup-x.y.z.exe` installiert wahlweise nur für den angemeldeten Benutzer (ohne Administratorrechte) oder für alle (Ordner wählbar,
Verknüpfungen auf dem Desktop und im Startmenü); ein Installer enthält x64 und ARM64. Einstellungen und im KI-Labor trainierte
Modelle bleiben bei Updates und beim Deinstallieren erhalten.

**Updates:** Bei jedem Start fragt Sidera die GitHub-Releases dieses Repos ab (Menü *Hilfe → Nach Updates suchen …* jederzeit).
Die Prüfung läuft im Hintergrund und hält den Start nie auf: ohne Internetverbindung startet Sidera ohne Meldung und prüft,
sobald eine Verbindung besteht (jede Minute nachsehen); ist der Server nicht erreichbar, still in 15 Minuten erneut, bei langen
Sitzungen alle sechs Stunden. Ist eine neuere Version da, kann man sie installieren, später erinnern lassen (in dieser Sitzung
nicht noch einmal) oder überspringen. Windows und Linux (AppImage) laden das Update herunter und installieren es beim Neustart
oder beim Beenden; macOS ersetzt sich nur mit Developer-ID-Signatur selbst – sonst öffnet Sidera die Release-Seite zum
Herunterladen. Den Updater prüft `node test/desktop_updater_test.js` (offline, Server weg, Zeitüberschreitung, Update da).

**Neue Version veröffentlichen:**

```bash
node desktop/scripts/version.js 1.1.0     # setzt desktop/package.json und APP_VERSION
python3 build.py
git commit -am "Version 1.1.0" && git tag v1.1.0 && git push && git push --tags
```

Ohne Tag geht es auch über GitHub: *Actions → Desktop-App → Run workflow*, Zweig wählen und *Als Release veröffentlichen*
ankreuzen – der Workflow legt das Release und den Tag `v<Version>` dann selbst an (eine schon veröffentlichte Version lehnt er ab).
Die Installationshinweise im Release stehen in `desktop/release-notes.md`.

Der Workflow `.github/workflows/desktop.yml` baut dann Windows-Installer (x64 + ARM), macOS-DMG (Universal) und Linux-AppImage
und veröffentlicht sie als Release – ab dann bieten alle installierten Programme das Update an. Für signierte Programme
die im Workflow genannten Secrets hinterlegen (ohne Signatur: Windows zeigt beim Installieren eine SmartScreen-Warnung,
macOS braucht beim ersten Start Rechtsklick → *Öffnen*).

## KI-Versionen

Jedes Netz (Lenis, Caelum, Acies) hat nummerierte **Werksversionen** in `models/` (`<netz>-v<N>.json`, float16) und
eine Liste `models/manifest.json` (Format `sidera-models-1`: Netz, Version, Datum, Größe, SHA-256, Beschreibung auf
Deutsch/Englisch/Russisch). Die neueste Werksversion ist zusätzlich in `src/87_ai_weights.js` eingebettet, damit Sidera
ohne Internet vollständig funktioniert.

- **Beim Start** liest Sidera das Manifest (`https://raw.githubusercontent.com/Nxyoooo/Sidera/HEAD/models/`, mit `?models=<URL>`
  überschreibbar) und lädt nur Versionen, die **neuer** sind als die vorhandenen, im Hintergrund herunter. Jede Datei wird
  über Größe, SHA-256, Format und den Aufbau des Netzes geprüft und dann in IndexedDB gespeichert; ohne Internet startet Sidera
  einfach mit dem, was da ist, und holt es später nach. Abschaltbar im KI-Labor (*Neue KI-Versionen beim Start automatisch laden*).
- **Auswahl:** Jeder KI-Prozess hat ein Feld *KI-Version*: *Aktive Version* (im KI-Labor gewählt, sonst die neueste),
  *Neueste Werksversion* oder eine bestimmte Werks- bzw. eigene Version. Ältere Werksversionen stehen ebenfalls in der Liste und werden erst geladen, wenn man sie anwendet oder im
  KI-Labor auf *Laden* klickt.
- **Eigene Versionen:** Was im KI-Labor trainiert oder importiert wird, wird *eigenes Training N* und lässt sich exportieren
  und löschen; Werksversionen bleiben unverändert.
- **Neue Werksversion veröffentlichen:** `python3 tools/train_ai.py --install modell.json --notes "…" --notes-en "…" --notes-ru "…"`
  legt `models/<netz>-v<N+1>.json` an, trägt sie ins Manifest ein und bettet sie ein. Danach `python3 tools/make_nn_ref.py`,
  `python3 build.py` und die KI-Tests; nach dem Push laden installierte Programme sie beim nächsten Start.
  `--manifest` schreibt das Manifest aus den Dateien in `models/` neu.

## KI-Netze mit eigenen Datensätzen trainieren

Neben dem KI-Labor im Programm gibt es ein Kommandozeilen-Werkzeug, das Lenis, Caelum oder Acies mit allen Bildern
eines Ordners weitertrainiert (FITS, XISF, TIFF, PNG; Farbkamera-Rohbilder werden debayert). Ein Teil der Bilder wird
zur Validierung zurückgehalten; das Ergebnis ist eine Modelldatei, die im KI-Labor importiert werden kann.

```bash
python3 tools/train_ai.py --net noise --data ~/astro/datensatz --steps 2000            # Lenis aus verrauschten Einzelbildern
python3 tools/train_ai.py --net star --mode pair --data bilder/ --targets sternlos/   # Caelum aus Bildpaaren
python3 tools/train_ai.py --net blur --data stacks/ --steps 4000 --write             # Acies; Sterngröße je Bild gemessen, --write ersetzt die Werksgewichte, wenn die Validierung besser ist
python3 tools/train_ai.py --net blur --data stacks/ --aberr 0.5 --drizzle 0.1        # Acies mit Anteil simulierter Bildfehler bzw. Drizzle-Bilder (Standard)
python3 tools/train_ai.py --net star --mode synthstars --data starless/                 # Caelum: sternlose Bilder + künstliche Sterne (--galaxies X: experimentell, Anteil mit Galaxien)
python3 tools/train_ai.py --net star --mode synthstars --data starless/ --stars fotos/  # zusätzlich echte Sterne: Sternstempel aus den Aufnahmen in fotos/ (--realstars 0.6 Anteil, --stamps 400 je Bild)
python3 tools/train_ai.py --install modell.json                                       # Modelldatei als neue Werksversion übernehmen (models/ + Manifest + eingebettet)
python3 tools/train_ai.py --help                                                     # alle Optionen
python3 tools/make_nn_ref.py                                                         # danach: NumPy-Referenzen für den Paritätstest neu erzeugen
```

Bilder mit 8 Bit (PNG/JPEG) haben eine Quantisierungsstufe von 1/255; die Normierung setzt deshalb eine Untergrenze für
das Rauschen, damit flache Bereiche nicht als „rauschfrei“ gelten. Neue Gewichte immer gegen die Werksgewichte prüfen
(`python3 tools/run_node_test.py ai_engine_test.js --ai`) und das Ergebnis auch ansehen – eine bessere Validierungszahl
allein reicht nicht. Besonders bei Caelum im Modus `synthstars`: Die Validierung misst simulierte Sterne; ob echte Sterne
weiterhin vollständig verschwinden, zeigt nur ein Vergleich an echten, nicht trainierten Aufnahmen. Sternlose Hintergründe,
die selbst mit Caelum erzeugt wurden, enthalten schwache Sternreste – das Netz lernt sonst, solche Reste stehen zu lassen
(mit echten Sternstempeln verstärkt sich das).

Nur Daten verwenden, deren Lizenz das Training erlaubt, und die Herkunft in `AI_DATA_CREDITS` (`src/85_ai_procs.js`) eintragen.

## Aufnahme (Kamera, Fokus, Montierung)

Sidera spricht die drei offenen Treiber-Standards der Astronomie (im Reiter „Aufnahme“ unter „Geräte → Treiber“ wählbar):

| Treiber | Wo | Wie |
|---|---|---|
| **ASCOM Alpaca** | überall, auch im Browser | HTTP im lokalen Netz (`/api/v1/{gerät}/{n}/{methode}`, Bilder als `ImageBytes`, Suche über UDP 32227) |
| **INDI** | Desktop-Programm | XML über TCP (Port 7624) zu einem `indiserver` – Linux, macOS, Raspberry Pi, StellarMate, Astroberry |
| **ASCOM (COM)** | Windows-Programm | die auf dem PC installierten ASCOM-Treiber direkt, mit ASCOM-Auswahlfenster und Treiber-Einstellungen |

Damit läuft jedes Gerät, für das der Hersteller einen dieser Treiber anbietet (praktisch alle Kameras, Montierungen,
Fokussierer und Filterräder von ZWO, QHY, Player One, Celestron, Sky-Watcher, iOptron, Pegasus, ZWO EAF …). Die Treiber
selbst kommen vom Hersteller bzw. aus der [ASCOM-Plattform](https://ascom-standards.org) oder dem INDI-Paket und werden
einmal installiert; Sidera bringt keine eigenen Gerätetreiber mit. Getestet ist die Anbindung gegen die Simulatoren von
INDI und der ASCOM-Plattform sowie eigene COM-Testtreiber, nicht gegen jedes einzelne Gerät.

- **INDI:** `INDI-Server` = Adresse des Rechners mit `indiserver` (z. B. `stellarmate.local:7624`). Sidera schickt
  Bildart (Light/Flat/Dark/Bias), lässt das Bild als FITS an sich senden und rechnet die Koordinaten des Datums (JNow)
  der Montierung in J2000 um.
- **ASCOM unter Windows:** ein kleines Hilfsprogramm (`desktop/ascom/SideraAscom.cs`, als 64- und 32-Bit-Version
  mitgeliefert) lädt die Treiber; reine 32-Bit-Treiber laufen automatisch im 32-Bit-Hilfsprogramm. Erlaubt sind nur
  Treiber aus dem ASCOM-Profil und eine feste Liste von Eigenschaften und Methoden.
- **ASIAIR** hat kein offenes, dokumentiertes Steuerprotokoll für fremde Programme. Sidera steuert sie deshalb nicht;
  Kamera und Montierung werden dafür an einen PC oder an einen Mini-PC/Raspberry Pi mit INDI- oder Alpaca-Server
  angeschlossen. **StellarMate** und **Astroberry** laufen mit INDI und sind über die INDI-Anbindung erreichbar.

Im Browser funktioniert nur Alpaca, und nur, wenn der Alpaca-Server CORS erlaubt. Das Desktop-Programm leitet alles über
den Hauptprozess: Alpaca (`desktop/alpaca_bridge.js`) und INDI (`desktop/indi_bridge.js`) nur zu Adressen im lokalen Netz
(auch nach DNS-Auflösung), Alpaca nur mit Alpaca-Pfaden und GET/PUT, INDI nur mit einzeiligen INDI-Befehlen; ASCOM
(`desktop/ascom_bridge.js`) prüft jede Anfrage (Art, Treiber, Eigenschaft, Werttyp). Bilder werden nur unter geprüften
Dateinamen im gewählten Ordner gespeichert.

Ohne Geräte ausprobieren:

```bash
node tools/alpaca_sim.js            # Kamera (Sternfeld, Fokus-abhängig), Fokussierer, Filterrad, Montierung auf Port 11111
node tools/alpaca_sim.js --color --speed 10 --port 0   # Farbkamera, schneller, freier Port
```

Dann im Reiter „Aufnahme“ `127.0.0.1:11111` → „Geräte abrufen“ → „Verbinden“.

INDI ohne Geräte (Linux, `apt install indi-bin`), dann im Reiter „Aufnahme“ „INDI“ → `127.0.0.1:7624`:

```bash
indiserver indi_simulator_ccd indi_simulator_telescope indi_simulator_focus indi_simulator_wheel
```

ASCOM ohne Geräte: die ASCOM-Plattform installieren – sie bringt Simulatoren für alle Gerätearten mit.
Das Windows-Hilfsprogramm baut `node desktop/scripts/build-ascom.js` (csc aus .NET Framework 4, das jedes Windows 10/11 hat).

## Sicherheit

- Datei-Leser (FITS, XISF, TIFF, PNG, SER) prüfen Bildgröße (höchstens 100 000 Pixel je Seite, 600 Mio. Pixel) und Datenlänge,
  bevor Speicher reserviert wird; komprimierte Daten werden nur bis zur im Dateikopf angegebenen Größe entpackt.
- Skripte laufen in einem Web-Worker mit fester Befehlsliste; PixelMath wertet Ausdrücke ohne `eval` aus.
- Aufnahme: Gerätebilder werden wie Dateien geprüft (Rang, Typ, Größe, Datenlänge); die Desktop-Brücken erreichen nur lokale
  Adressen (Alpaca nur Alpaca-Pfade, INDI nur INDI-Befehle), ASCOM nur Treiber aus dem ASCOM-Profil mit fester Befehlsliste.
- Stellarium (Desktop): Fernsteuerung nur zu lokalen Adressen und nur drei Abfragen; der Teleskop-Server lauscht nur auf
  `127.0.0.1`/`::1` und nimmt höchstens vier Verbindungen an.
- Desktop-Programm: Seiten ohne Node-Zugriff (`contextIsolation`, `sandbox`), Content-Security-Policy für die App-Seiten,
  keine fremden Seiten im Programmfenster (Links öffnen im Browser), Kamera/Mikrofon/Standort/Benachrichtigungen gesperrt.
- KI-Versionen werden vor dem Laden über Größe und SHA-256 aus dem Manifest geprüft.

## Testen

```bash
tools/run_all_tests.sh                          # alles (Browser-Tests brauchen: pip install playwright && playwright install chromium)
python3 tools/run_node_test.py ai_versions_test.js --ai   # KI-Versionen: Manifest, Download, Prüfsummen, Auswahl
python3 test/ui/ai_versions_ui.py               # Startbanner, Auto-Download, Versionsauswahl, Sprachen im Browser
node test/desktop_splash_test.js                # Startfenster des Desktop-Programms (Electron simuliert)
python3 tools/run_node_test.py planet_test.js   # einzelner Node-Test gegen die Quellen
python3 tools/run_node_test.py io_security_test.js   # Datei-Leser gegen manipulierte/beschädigte Dateien (Größen, Entpack-Bomben, Fuzzing)
python3 test/ui/csp_ui.py                       # App mit der Content-Security-Policy des Desktop-Programms (Worker, Export, Vorschau)
python3 test/ui/raw_ui.py                       # Raw-Entwicklung in der Oberfläche
python3 tools/run_node_test.py capture_test.js  # Alpaca-Protokoll, ImageBytes, HFR, Autofokus, Live-Stacking gegen den Simulator
node test/desktop_alpaca_test.js                # Alpaca-Brücke des Desktop-Programms (nur lokales Netz, Pfade, Suche)
python3 test/ui/capture_ui.py                   # Aufnahme mit dem Simulator (Verbinden, Belichten, Autofokus, GoTo, Sequenz)
python3 test/ui/capture_tab_ui.py               # Reiter Aufnahme: Umschalten, Neuladen, Menü, Kopfzeile ohne Überlauf, Handy-Schubladen, Sprachen
python3 tools/run_node_test.py indi_test.js     # INDI-Client gegen indiserver mit den vier Simulatoren (apt install indi-bin)
node test/desktop_indi_test.js                  # INDI-Brücke (nur lokales Netz, nur INDI-Befehle, Datenfluss)
python3 tools/run_node_test.py desktop_ascom_test.js  # ASCOM-Brücke: Windows mit echtem COM, Linux mit Mono (apt install mono-devel)
python3 test/ui/capture_drivers_ui.py           # Aufnahme mit INDI-Simulatoren und ASCOM-Testtreibern über die echten Brücken
python3 tools/run_node_test.py sky_test.js      # Himmelskern: Katalog, Suche, Projektionen, Bildfeld, Mosaik, Sternzeit, Höhe
node test/desktop_stellarium_test.js            # Stellarium-Brücke: Fernsteuerung (nur lokal) und Teleskop-Server mit echtem TCP-Client
python3 test/ui/sky_ui.py                       # Reiter Himmel: Karte, Suche, Rahmen, Mosaik, GoTo mit dem Simulator, Sprachen
python3 test/ui/sky_stellarium_ui.py            # Stellarium über die echte Brücke (nachgebautes Stellarium)
python3 test/ui/langmenu_ui.py                  # Sprachwechsel mit echten Klicks, mehrmals hintereinander (Globus-Knopf, Menü, Handy)
python3 test/ui/design_ui.py                    # Prozessbaum, Dialoge bleiben im Fenster und laufen nicht über (de/en/ru), Touch-Größen
python3 tools/run_node_test.py galaxy_protect_test.js --ai   # Caelum: Galaxien bleiben, Sterne (auch mit Spikes) verschwinden
```

Der Workflow „ASCOM-Brücke“ (`.github/workflows/ascom.yml`) prüft unter Windows mit echtem COM: Hilfsprogramm (64/32 Bit),
registrierte Testtreiber, 32-Bit-Rückfall und die Simulatoren der ASCOM-Plattform.

## Aufbau

| Pfad | Inhalt |
|---|---|
| `src/10–78_*.js` | Kern ohne DOM: Bildklasse, I/O, Sterne, Stacking, Prozesse, Video, Schach (in Node testbar) |
| `src/79_i18n.js` | Übersetzung (deutsche Texte sind die Schlüssel, MutationObserver übersetzt das DOM) |
| `src/80–86*.js` | Oberfläche |
| `src/84–87_ai*.js` | KI-Engine, KI-Prozesse, Gewichte |
| `models/` | alle Werksversionen der KI-Netze und `manifest.json` (Quelle für den Download beim Start) |
| `src/splash.js` | Startbanner (läuft vor allem anderen; im Desktop-Programm als eigenes Fenster `splash.html`) |
| `src/88_i18n_data.js` | generiert aus `i18n/` |
| `src/template.html`, `src/styles.css` | Gerüst und Gestaltung |
| `build.py` | Reihenfolge der Quelldateien und Zusammenbau |
| `i18n/` | Schlüssel und Übersetzungen (`tr/en.txt`, `tr/ru.txt`, `*_t3.txt` für lange Texte) |
| `src/85h_proc_help.js` | Erklärungen für den Info-Knopf jedes Prozesses |
| `desktop/` | Desktop-Programm: `main.js` (Fenster, Protokoll `sidera://`), `updater.js`, `preload.js`, Build-Konfiguration in `package.json` |
| `.github/workflows/desktop.yml` | baut und veröffentlicht die Installer bei einem Versions-Tag oder manuellem Release-Start |
| `tools/` | Testrunner, Schach-Perft, Rätselgenerator und -prüfer, KI-Training (`train_ai.py`), NumPy-Referenz (`make_nn_ref.py`) |
| `src/75t_proc_tone.js`, `src/86t_ui_assistant.js` | Tonkurve; Bearbeitungs-Assistent und Reel-Export |
| `src/75r_proc_raw.js` | Raw-Entwicklung (RawDevelop) |
| `src/76c_capture.js`, `src/86a_ui_capture.js` | Aufnahme: Alpaca-Client, ImageBytes, HFR, Autofokus, Sequenzen, Live-Stacking; Reiter Aufnahme |
| `src/76i_indi.js`, `src/76d_ascom.js` | INDI-Client und ASCOM-Adapter mit derselben Geräte-Schnittstelle wie Alpaca |
| `src/76k_skycat.js`, `tools/make_skycat.py` | Himmelskatalog (erzeugt: Sterne aus Hipparcos/XHIP über d3-celestial, BSD-3-Clause; Objekte aus OpenNGC, CC BY-SA 4.0) |
| `src/76s_sky.js`, `src/86s_ui_sky.js`, `desktop/stellarium_bridge.js` | Himmel: Suche, Projektionen, Bildfeld, Mosaik, Sternzeit (ohne DOM); Reiter Himmel mit Karte; Stellarium-Brücke |
| `desktop/alpaca_bridge.js`, `desktop/indi_bridge.js`, `desktop/ascom_bridge.js`, `desktop/ascom/` | Geräte-Brücken des Desktop-Programms; ASCOM-Hilfsprogramm (C#) |
| `tools/alpaca_sim.js`, `test/ascom/`, `test/ui/driver_relay.js` | Alpaca-Simulator; ASCOM-Testtreiber; Brücken-Weiterleitung für UI-Tests |
| `src/fonts/` | eingebettete Schriften (woff2, werden von `build.py` als base64 eingebaut) |
| `src/logo/`, `tools/make_logo.py` | Logo (Hubble-Bild des Pferdekopfnebels): Startbanner, Kopfzeile, Favicon, App-Symbol `desktop/build/icon.png` |
| `test/` | Node-Tests (`*.js`), Browser-Tests (`*.py`, `ui/`), Ausgaben in `test/out/` |
