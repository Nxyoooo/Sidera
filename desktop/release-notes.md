## Neu in 1.3.2

- **macOS:** Sidera 1.3.1 jetzt auch für macOS (bei 1.3.1 waren auf GitHub keine Mac-Build-Rechner frei). Inhaltlich gleich wie 1.3.1 – Himmel-Reiter mit Stellarium-Anbindung, Galaxienschutz in Caelum, neues Design und Logo (siehe unten).

**English:** Sidera 1.3.1 now also for macOS (no macOS build machines were available on GitHub for 1.3.1). Same content as 1.3.1 – Sky tab with Stellarium connection, galaxy protection in Caelum, new design and logo (see below).

## Neu in 1.3.1

Diese Version enthält alles, was für 1.3.0 geplant war (1.3.0 wurde nicht separat veröffentlicht).

- **Himmel im Aufnahme-Reiter – planen, Rahmen setzen, GoTo:** Neuer Reiter *Himmel* mit Himmelskarte (rund 5000 Sterne, Sternbilder, 1300 Galaxien, Nebel und Sternhaufen – alle Messier-Objekte und die hellen NGC/IC-Objekte). Objekte suchen (Name, Kennung oder Koordinaten), Höhenverlauf der Nacht mit Durchgang, Auf- und Untergang und Dämmerung. Das **Bildfeld** der Kamera erscheint als Rahmen (aus Brennweite und Sensor oder „Von den Geräten“), lässt sich auf der Karte verschieben und drehen; **Mosaike** mit Spalten, Zeilen und Überlappung. **GoTo** auf die Bildmitte oder jedes Mosaikfeld, *Mosaik aufnehmen* fährt die Felder nacheinander an und nimmt jeweils die Sequenz auf. Die aktuelle Position des Teleskops wird auf der Karte angezeigt; der Beobachtungsort lässt sich von der Montierung übernehmen.
- **Stellarium-Anbindung:** Auswahl aus Stellarium übernehmen und Ziele in Stellarium zeigen (Plugin *Remote Control*). Im Desktop-Programm kann Sidera außerdem als Teleskop in Stellarium eingetragen werden (*Telescope Control* → *External software or a remote computer*, `localhost`, Port 10001): Stellarium zeigt dann die Teleskopposition, und GoTo-Befehle aus Stellarium fahren auf Wunsch die Montierung. Stellarium selbst ist ein eigenständiges Programm und wird nicht in Sidera eingebaut.
- **Caelum erkennt Galaxien:** Kompakte und elliptische Galaxien – z. B. M32, der helle Kern von M31 oder kleine Hintergrundgalaxien – wurden bisher teils als Sterne entfernt. Caelum erkennt sie jetzt an Form und Helligkeitsverlauf und lässt sie stehen; Vordergrundsterne auf den Galaxien und helle Sterne mit Beugungsspikes werden weiterhin entfernt. Abschaltbar mit *Galaxien schützen*.
- **Neues Design:** ruhige, helle Oberfläche (warmes Papierweiß, abgerundete Flächen, ein orangefarbener Akzent) und ein passendes dunkles Thema – *Einstellungen → Erscheinungsbild*: System, Hell oder Dunkel. Der Rotlicht-Modus bleibt.
- **Neues Logo:** der Pferdekopfnebel (Hubble-Aufnahme; Bildnachweis: NASA, ESA, and The Hubble Heritage Team (STScI/AURA)) mit dem Schriftzug Sidera – im App-Symbol, im Startbanner und unter *Über Sidera*.

**English:** This release includes everything planned for 1.3.0 (1.3.0 was not released separately). New *Sky* tab in Capture: sky map with ~5000 stars, constellations and 1300 deep-sky objects, search, altitude chart for the night, camera **field-of-view frame** with rotation (drag it on the map), **mosaics**, **GoTo** to the frame centre or any mosaic panel, and *Capture mosaic* to slew and run the sequence per panel; the telescope position is shown live. **Stellarium:** take over the selection from Stellarium and show targets there (*Remote Control* plugin); in the desktop app Sidera can also act as a telescope for Stellarium (*Telescope Control* → *External software*, `localhost`, port 10001), so GoTo commands from Stellarium can move the mount. Stellarium itself is a separate program and is not embedded. **Caelum** no longer removes compact and elliptical galaxies (e.g. M32, the core of M31) as stars, while foreground stars and bright spiky stars are still removed (option *Protect galaxies*). New calm light design with a matching dark theme (*Settings → Appearance*), and a new Horsehead Nebula logo (Hubble image: NASA, ESA, and The Hubble Heritage Team (STScI/AURA)).

## Neu in 1.2.1

- **Aufnahme als eigener Reiter:** Oben neben dem Programmnamen wechselt *Bearbeitung | Aufnahme* zwischen Bildbearbeitung und Aufnahme. Im Arbeitsbereich Aufnahme steht links das Aufnahme-Panel (Geräte, Kamera, Fokus, Montierung, Sequenz) statt des Prozess-Explorers; Aufnahmen erscheinen auf derselben Bildfläche, Verlauf und Konsole bleiben daneben. Sidera merkt sich den Arbeitsbereich. Am Handy öffnet der Knopf unten links das Aufnahme-Panel.
- **Treiber für (fast) alle Astro-Geräte:** Die Aufnahme spricht jetzt neben **ASCOM Alpaca** auch **INDI** (Linux, macOS, Raspberry Pi, StellarMate, Astroberry – Port 7624) und im Windows-Programm direkt die installierten **ASCOM-Treiber** (mit ASCOM-Auswahlfenster und Treiber-Einstellungen; 32-Bit-Treiber werden automatisch unterstützt). Damit läuft jede Kamera, Montierung, jeder Fokussierer und jedes Filterrad, für das der Hersteller einen ASCOM- oder INDI-Treiber anbietet. Die Treiber selbst installiert man wie gewohnt vom Hersteller bzw. mit der ASCOM-Plattform oder dem INDI-Paket.
- GoTo-Koordinaten werden in J2000 eingegeben und angezeigt; Sidera rechnet für Montierungen, die mit Koordinaten des Datums arbeiten (alle INDI-Montierungen, viele ASCOM-Treiber), automatisch um. Der FITS-Kopf enthält J2000-Koordinaten (`EQUINOX`).
- INDI-Kameras erhalten die Bildart (Light/Flat/Dark/Bias) und liefern das Bild als FITS mit Farbmatrix.
- **Neue Namen für die KI-Werkzeuge:** **Lenis** (Rauschen), **Acies** (Schärfe/Dekonvolution) und **Caelum** (Sternentfernung). Gespeicherte Process-Icons, Process Container und Skripte mit den bisherigen Namen funktionieren weiter.
- Die Kopfzeile passt sich der Fensterbreite und Sprache an – vorher wurden bei schmaleren Fenstern und am Handy rechts Knöpfe (Rotlicht, Sprache, Öffnen, Speichern) abgeschnitten. Die Sequenz-Tabelle zeigt Zahlen auch in schmalen Spalten vollständig.
- Die ASIAIR hat weiterhin keine offene Steuerung für fremde Programme.

**English:** *Capture* is now its own tab: *Processing | Capture* next to the program name switches workspaces; the capture panel (devices, camera, focus, mount, sequence) replaces the Process Explorer on the left, images appear on the same canvas, history and console stay. Capture now also speaks **INDI** (Linux, macOS, Raspberry Pi, StellarMate, Astroberry) and, in the Windows app, the installed **ASCOM drivers** directly (ASCOM Chooser, driver setup, automatic 32-bit support) – in addition to ASCOM Alpaca. Any camera, mount, focuser or filter wheel with an ASCOM or INDI driver from its manufacturer works. GoTo uses J2000 with automatic conversion for mounts working in JNow; FITS headers carry J2000 coordinates. The AI tools are now called **Lenis** (noise), **Acies** (sharpening/deconvolution) and **Caelum** (star removal); saved icons, containers and scripts using the previous names keep working. The header bar adapts to the window width (buttons on the right were cut off in narrow windows and on phones).

## Neu in 1.2.0


- **Aufnahme** (Werkzeuge → Aufnahme): Kamera, Filterrad, Fokussierer und Montierung per LAN/WLAN über **ASCOM Alpaca** steuern – Belichtung, Gain, Binning, Kühlung, Live-Ansicht mit HFR-Messung, Live-Stacking, Autofokus mit V-Kurve, GoTo, Parken, Nachführung, Handsteuerung und Sequenzen mit Light, Flat, Dark und Bias, Dithern über die Montierung und automatischer Flat-Belichtung – mit vollständigem FITS-Kopf direkt in einen Ordner gespeichert. Geräte im Netz werden automatisch gesucht. Alpaca-Server gibt es in vielen Treibern, mit ASCOM Remote für jeden ASCOM-Treiber und für INDI über eine Brücke. Die ASIAIR bietet keine offene Steuerung für fremde Programme; StellarMate läuft über INDI (ab 1.2.1 direkt unterstützt).
- Zum Ausprobieren ohne Geräte: `node tools/alpaca_sim.js` startet einen Simulator (Kamera, Fokussierer, Filterrad, Montierung).

**English:** New *Capture* window (Tools → Capture): control camera, filter wheel, focuser and mount over LAN/Wi-Fi via ASCOM Alpaca – exposure, gain, binning, cooling, live view with HFR, live stacking, V-curve autofocus, GoTo/park/tracking, manual slewing and sequences (light, flat, dark, bias; dithering via pulse guiding; automatic flat exposure) saved as FITS with full headers. ASIAIR offers no open control API for third-party programs; StellarMate works via INDI (supported directly since 1.2.1).

## Installieren

- **Windows 10/11:** `Sidera-Setup-….exe` herunterladen und starten (ein Installer für x64 und ARM64). Wahlweise nur für dich (ohne Administratorrechte) oder für alle Benutzer. Der Installer ist nicht signiert: Zeigt Windows „Der Computer wurde durch Windows geschützt“, auf *Weitere Informationen* → *Trotzdem ausführen* klicken.
- **macOS:** `Sidera-…-mac.dmg` öffnen und Sidera in *Programme* ziehen. Beim ersten Start Rechtsklick auf Sidera → *Öffnen*.
- **Linux:** `Sidera-….AppImage` ausführbar machen (`chmod +x`) und starten.

Sidera sucht bei jedem Start mit Internetverbindung nach Updates und bietet neue Versionen zum Installieren an. Ohne Internet startet das Programm einfach ohne Update-Prüfung. Einstellungen und trainierte KI-Modelle bleiben bei Updates erhalten.

**English:** Windows: run `Sidera-Setup-….exe` (if SmartScreen appears: *More info* → *Run anyway*). macOS: open the DMG, first start via right-click → *Open*. Linux: `chmod +x` the AppImage. Sidera checks for updates on start when online.
