#!/usr/bin/env python3
"""Führt einen Node-Test aus test/ gegen die Quelldateien aus (ohne Browser).

Aufruf:  python3 tools/run_node_test.py extra_test.js        # Kern + Prozesse (src/ mit Präfix < 80)
         python3 tools/run_node_test.py ai_engine_test.js --ai  # zusätzlich KI-Engine, Gewichte, i18n
Die Dateien werden in der Reihenfolge aus build.py zu test/out/_bundle_<test>.js zusammengefügt.
"""
import os, re, subprocess, sys
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
args = [a for a in sys.argv[1:] if not a.startswith('--')]
if not args: sys.exit(__doc__)
order = re.findall(r"'(\d\d\w*_[\w]+\.js)'", open(os.path.join(ROOT, 'build.py'), encoding='utf-8').read())
ai = {'84_ai_engine.js', '85_ai_procs.js', '87_ai_weights.js', '88_i18n_data.js'}
sel = [f for f in order if f[:2] < '80' or ('--ai' in sys.argv and f in ai)]
src = '\n'.join(open(os.path.join(ROOT, 'src', f), encoding='utf-8').read() for f in sel)
test = open(os.path.join(ROOT, 'test', args[0]), encoding='utf-8').read()
os.makedirs(os.path.join(ROOT, 'test', 'out'), exist_ok=True)
out = os.path.join(ROOT, 'test', 'out', '_bundle_' + os.path.splitext(os.path.basename(args[0]))[0] + '.js')  # eigener Name: Tests dürfen gleichzeitig laufen
open(out, 'w', encoding='utf-8').write(src + '\n' + test)
sys.exit(subprocess.call(['node', out], cwd=ROOT, env={**os.environ, 'SIDERA_ROOT': ROOT}))
