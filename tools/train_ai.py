#!/usr/bin/env python3
"""Trainiert Lenis, Caelum oder Acies mit Bildern aus einem lokalen Ordner weiter.

Beispiele:
  python3 tools/train_ai.py --net noise --data ~/astro/datensatz --steps 2000
  python3 tools/train_ai.py --net star --mode pair --data bilder/ --targets sternlos/ --steps 3000
  python3 tools/train_ai.py --net blur --data stacks/ --steps 4000 --write

Optionen:
  --net noise|star|blur     welches Netz (Standard: noise)
  --mode M                  Trainingsdaten wie im KI-Labor:
                              noise: ne2ne (einzelne verrauschte Bilder, Standard), n2n (Paare), synthnoise (rauscharme Bilder)
                              star:  synthstars (sternlose Bilder, Standard), pair (Bild + sternlose Version)
                              blur:  blur (lineare Aufnahmen)
  --data DIR                Ordner mit FITS/XISF/TIFF/PNG (Unterordner werden mit durchsucht, Farbkamera-Rohbilder mit BAYERPAT werden debayert)
  --targets DIR             zweiter Ordner mit gleichnamigen Dateien (für pair und n2n)
  --steps N --batch N --patch 48|64|96|128 --lr X   Trainingsumfang (Standard 1000 / 4 / 64 / 0.0002)
  --crops N                 Ausschnitte je Bild (Standard 24)   --limit N   höchstens N Bilder
  --fwhm X|auto             Acies: PSF-Halbwertsbreite der Aufnahmen in px (Standard auto: je Bild gemessen)
  --aberr X                 Acies: Anteil der Proben mit Bildfehlern (Koma, Astigmatismus, Trefoil, Defokus, Nachführfehler; Standard 0.5)
  --drizzle X               Acies: Anteil der Proben als Drizzle-2×-Bild (Standard 0.1)
  --motion X                Acies: Anteil der Bildfehler-Proben mit Nachführfehler (Standard 0.3)
  --galaxies X              Caelum (synthstars): Anteil der Proben mit kompakten Galaxien, die erhalten bleiben sollen
                            (Standard 0, experimentell: bisher bleiben dafür mehr echte Sterne stehen – an echten Aufnahmen prüfen)
  --stars DIR               Caelum (synthstars): Ordner mit Aufnahmen MIT Sternen; daraus werden echte Sterne ausgeschnitten und
                            zusätzlich zu den simulierten auf die sternlosen Bilder gesetzt (Bilder, an denen später geprüft wird, nicht verwenden)
  --realstars X             Anteil der Proben mit echten Sternen (Standard 0.6)   --stamps N   höchstens N Sterne je Bild (Standard 400)
  --init DATEI              Startgewichte aus einer exportierten Modelldatei statt Werksmodell
  --out DATEI               Ergebnis (Standard test/out/sidera-<netz>-trainiert.json, im KI-Labor importierbar)
  --write                   Werksgewichte in src/87_ai_weights.js ersetzen, wenn die Validierung besser ist (--force: immer)
  --name TEXT               Name des Datensatzes für die Metadaten
  --install DATEI           ein bereits trainiertes Modell (JSON aus --out oder KI-Labor-Export) als NEUE Werksversion übernehmen:
                            schreibt models/<netz>-v<N>.json, trägt sie in models/manifest.json ein (installierte Programme laden
                            sie beim Start) und bettet sie in src/87_ai_weights.js ein; ältere Versionen bleiben wählbar
  --notes TEXT              Beschreibung der neuen Version (für --install/--write)
  --notes-en TEXT, --notes-ru TEXT
                            dieselbe Beschreibung auf Englisch/Russisch (Tooltip im KI-Labor in der jeweiligen Sprache)
  --manifest                models/manifest.json aus den Dateien in models/ neu schreiben (Größe, SHA-256)
"""
import json, os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if len(sys.argv) < 2 or sys.argv[1] in ('-h', '--help'): sys.exit(__doc__)
args, i, av = {}, 1, sys.argv
while i < len(av):
    a = av[i]
    if not a.startswith('--'): sys.exit('Unerwartetes Argument: ' + a)
    k = re.sub(r'-(\w)', lambda m: m.group(1).upper(), a[2:])
    if k in ('write', 'force', 'manifest'): args[k] = True; i += 1; continue
    if i + 1 >= len(av): sys.exit('Wert fehlt für ' + a)
    args[k] = av[i + 1]; i += 2
for k in ('data', 'targets', 'stars', 'init', 'out', 'install'):
    if k in args: args[k] = os.path.abspath(os.path.expanduser(args[k]))
order = re.findall(r"'(\d\d\w*_[\w]+\.js)'", open(os.path.join(ROOT, 'build.py'), encoding='utf-8').read())
ai = {'84_ai_engine.js', '85_ai_procs.js', '87_ai_weights.js'}
src = '\n'.join(open(os.path.join(ROOT, 'src', f), encoding='utf-8').read() for f in order if f[:2] < '80' or f in ai)
main = open(os.path.join(ROOT, 'tools', 'train_ai_main.js'), encoding='utf-8').read()
os.makedirs(os.path.join(ROOT, 'test', 'out'), exist_ok=True)
out = os.path.join(ROOT, 'test', 'out', '_train_bundle_%d.js' % os.getpid())  # je Lauf eigene Datei: mehrere Trainings gleichzeitig
open(out, 'w', encoding='utf-8').write(src + '\n' + main)
env = {**os.environ, 'SIDERA_ROOT': ROOT, 'SIDERA_ARGS': json.dumps(args)}
try: rc = subprocess.call(['node', '--max-old-space-size=8192', out], cwd=ROOT, env=env)
finally:
    try: os.remove(out)
    except OSError: pass
sys.exit(rc)
