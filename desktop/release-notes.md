## Neu in 1.2.0

- **Aufnahme** (Werkzeuge → Aufnahme): Kamera, Filterrad, Fokussierer und Montierung per LAN/WLAN über **ASCOM Alpaca** steuern – Belichtung, Gain, Binning, Kühlung, Live-Ansicht mit HFR-Messung, Live-Stacking, Autofokus mit V-Kurve, GoTo, Parken, Nachführung, Handsteuerung und Sequenzen mit Light, Flat, Dark und Bias, Dithern über die Montierung und automatischer Flat-Belichtung – mit vollständigem FITS-Kopf direkt in einen Ordner gespeichert. Geräte im Netz werden automatisch gesucht. Alpaca-Server gibt es in vielen Treibern, mit ASCOM Remote für jeden ASCOM-Treiber und für INDI über eine Brücke. ASIAIR und StellarMate bieten keine offene Steuerung für fremde Programme.
- Zum Ausprobieren ohne Geräte: `node tools/alpaca_sim.js` startet einen Simulator (Kamera, Fokussierer, Filterrad, Montierung).

**English:** New *Capture* window (Tools → Capture): control camera, filter wheel, focuser and mount over LAN/Wi-Fi via ASCOM Alpaca – exposure, gain, binning, cooling, live view with HFR, live stacking, V-curve autofocus, GoTo/park/tracking, manual slewing and sequences (light, flat, dark, bias; dithering via pulse guiding; automatic flat exposure) saved as FITS with full headers. ASIAIR and StellarMate offer no open control API for third-party programs.

## Installieren

- **Windows 10/11:** `Sidera-Setup-….exe` herunterladen und starten (ein Installer für x64 und ARM64). Wahlweise nur für dich (ohne Administratorrechte) oder für alle Benutzer. Der Installer ist nicht signiert: Zeigt Windows „Der Computer wurde durch Windows geschützt“, auf *Weitere Informationen* → *Trotzdem ausführen* klicken.
- **macOS:** `Sidera-…-mac.dmg` öffnen und Sidera in *Programme* ziehen. Beim ersten Start Rechtsklick auf Sidera → *Öffnen*.
- **Linux:** `Sidera-….AppImage` ausführbar machen (`chmod +x`) und starten.

Sidera sucht bei jedem Start mit Internetverbindung nach Updates und bietet neue Versionen zum Installieren an. Ohne Internet startet das Programm einfach ohne Update-Prüfung. Einstellungen und trainierte KI-Modelle bleiben bei Updates erhalten.

**English:** Windows: run `Sidera-Setup-….exe` (if SmartScreen appears: *More info* → *Run anyway*). macOS: open the DMG, first start via right-click → *Open*. Linux: `chmod +x` the AppImage. Sidera checks for updates on start when online.
