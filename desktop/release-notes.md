## Neu in 1.1.0

- **Raw-Entwicklung** (Intensität → RawDevelop): angelehnt an den Camera-Raw-Filter (kein Adobe-Produkt) – Weißabgleich, Belichtung, Kontrast, Lichter/Tiefen/Weiß/Schwarz, Klarheit, Struktur, Dunst entfernen, Dynamik und Sättigung, parametrische und Punktkurve (RGB/R/G/B), Schärfen mit Kantenmaske, Rauschreduzierung, Farbmischer mit 8 Farben, Color-Grading, Objektivkorrekturen (Farbquerfehler, Farbsäume, Vignette), Vignette und Körnung, Kalibrierung, Profile und „Automatisch“ – mit Echtzeitvorschau.
- **KI:** **NoiseX 5** und **BlurX 4**, nachtrainiert mit fünf weiteren Aufnahmen (M42, M78, Weihnachtsbaum-Haufen, IC 1805, LBN 746) – etwas sauberere Glättung, engere Sterne und ruhigerer Nebel. Installierte Programme laden die neuen Versionen beim Start automatisch; im Prozess und im KI-Labor lässt sich jede Version auswählen. StarX bleibt bei Version 1 (die neuen Trainingsläufe entfernten echte Sterne schlechter).
- **Sicherheit:** Datei-Leser gegen manipulierte und beschädigte Dateien gehärtet (Bildgröße, Datenlänge, Entpack-Bomben, Endlosschleifen); Desktop-Programm mit Content-Security-Policy, Kamera/Mikrofon/Standort gesperrt, keine eingebetteten Fremdseiten; Parameter aus importierten Process-Icons und Skripten werden geprüft.
- **Fehler behoben:** Skript-Fehlermeldungen nennen wieder die richtige Zeile; beschädigte komprimierte Dateien melden einen verständlichen Fehler.

**English:** New *RawDevelop* process (inspired by the Camera Raw filter; not an Adobe product) with white balance, tone, presence, curves, HSL mixer, color grading, optics, effects and calibration. NoiseX 5 and BlurX 4 retrained with five more images (downloaded automatically on start). Hardened file readers against malicious or damaged files, Content Security Policy and locked permissions in the desktop app, script error lines fixed.

## Installieren

- **Windows 10/11:** `Sidera-Setup-….exe` herunterladen und starten (ein Installer für x64 und ARM64). Wahlweise nur für dich (ohne Administratorrechte) oder für alle Benutzer. Der Installer ist nicht signiert: Zeigt Windows „Der Computer wurde durch Windows geschützt“, auf *Weitere Informationen* → *Trotzdem ausführen* klicken.
- **macOS:** `Sidera-…-mac.dmg` öffnen und Sidera in *Programme* ziehen. Beim ersten Start Rechtsklick auf Sidera → *Öffnen*.
- **Linux:** `Sidera-….AppImage` ausführbar machen (`chmod +x`) und starten.

Sidera sucht bei jedem Start mit Internetverbindung nach Updates und bietet neue Versionen zum Installieren an. Ohne Internet startet das Programm einfach ohne Update-Prüfung. Einstellungen und trainierte KI-Modelle bleiben bei Updates erhalten.

**English:** Windows: run `Sidera-Setup-….exe` (if SmartScreen appears: *More info* → *Run anyway*). macOS: open the DMG, first start via right-click → *Open*. Linux: `chmod +x` the AppImage. Sidera checks for updates on start when online.
