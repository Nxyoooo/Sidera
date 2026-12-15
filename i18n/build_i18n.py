import os
# Übersetzungen prüfen und als src/88_i18n_data.js einbetten.
#  tr/<lang>.txt     – Stufe 1+2: Abschnitte "§n" mit je 25 Zeilen (letzter kürzer), "=" = wie Deutsch
#  tr/<lang>_t3.txt  – Stufe 3: Einträge getrennt durch eine Zeile "⁂" (mehrzeilig möglich), "=" = wie Deutsch
import json, re, os, sys, glob
D = os.path.dirname(os.path.abspath(__file__)) + '/'
keys = json.load(open(D + 'keys_final.json', encoding='utf-8'))
k12 = [e['de'] for e in keys if e['tier'] in (1, 2)]; k3 = [e['de'] for e in keys if e['tier'] == 3]
assert k12 == json.load(open(D + 'keys12.json', encoding='utf-8')), 'Schlüsselliste 1+2 hat sich verändert'
ALL = k12 + k3
def ph(s): return sorted(re.findall(r'\{\d\}', s))
def tags(s): return re.findall(r'</?([a-z0-9]+)', s)
errors = []
def load12(lang):
    lines = open(D + 'tr/%s.txt' % lang, encoding='utf-8').read().split('\n')
    secs, cur = {}, None
    for ln in lines:
        m = re.fullmatch(r'§(\d+)', ln.strip())
        if m: cur = int(m.group(1)); secs[cur] = []; continue
        if cur is not None and ln.strip() != '': secs[cur].append(ln.rstrip())
    out = []
    n = (len(k12) + 24) // 25
    for si in range(n):
        want = k12[si * 25:(si + 1) * 25]; got = secs.get(si, [])
        if len(got) != len(want): errors.append('%s §%d: %d statt %d Zeilen' % (lang, si, len(got), len(want))); got = (got + [''] * 25)[:len(want)]
        for de, tr in zip(want, got):
            tr = de if tr.strip() == '=' else tr.strip()
            if ph(de) != ph(tr): errors.append('%s: Platzhalter fehlen in „%s“ → „%s“' % (lang, de[:40], tr[:40]))
            out.append(tr)
    return out
def load3(lang):
    p = D + 'tr/%s_t3.txt' % lang
    if not os.path.exists(p): return [None] * len(k3)
    parts = open(p, encoding='utf-8').read().split('\n⁂\n')
    parts = [x.strip('\n') for x in parts]
    if parts and parts[-1].strip() == '': parts = parts[:-1]
    if len(parts) != len(k3): errors.append('%s Stufe 3: %d statt %d Einträge' % (lang, len(parts), len(k3))); parts = (parts + [None] * len(k3))[:len(k3)]
    out = []
    for de, tr in zip(k3, parts):
        if tr is None: out.append(None); continue
        tr = de if tr.strip() == '=' else tr.strip()
        if ph(de) != ph(tr): errors.append('%s: Platzhalter in Stufe 3 „%s“' % (lang, de[:40]))
        if tags(de) != tags(tr): errors.append('%s: HTML-Tags weichen ab in „%s“' % (lang, de[:50]))
        out.append(tr)
    return out
INCLUDE = ['en', 'ru']   # weitere Übersetzungen liegen in tr/, werden aber nicht eingebaut
langs = [l for l in INCLUDE if os.path.exists(D + 'tr/%s.txt' % l)]
data = {}
for lang in langs:
    arr = load12(lang) + load3(lang)
    data[lang] = [None if (x is None or x == ALL[i]) else x for i, x in enumerate(arr)]
if errors:
    print('\n'.join(errors[:60])); print(len(errors), 'Fehler'); sys.exit(1)
# Veraltete Schlüssel ("obsolete": true, z. B. frühere Produktnamen) bleiben in den Listen (Zeilen-Zuordnung),
# werden aber nicht ins Programm eingebettet
keep = [not e.get('obsolete') for e in keys if e['tier'] in (1, 2)] + [not e.get('obsolete') for e in keys if e['tier'] == 3]
ALL = [k for k, m in zip(ALL, keep) if m]
data = {l: [x for x, m in zip(v, keep) if m] for l, v in data.items()}
k12n = sum(keep[:len(k12)])
js = '// Automatisch erzeugt (i18n/build_i18n.py): Schlüssel (deutsch) und Übersetzungen in gleicher Reihenfolge\nconst I18N_KEYS = ' + json.dumps(ALL, ensure_ascii=False) + ';\nconst I18N_DATA = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n'
open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', '88_i18n_data.js'), 'w', encoding='utf-8').write(js)
cov = {l: '%d/%d' % (sum(1 for x in v[:k12n] if x is not None), sum(1 for x in v[k12n:] if x is not None)) for l, v in data.items()}
print('Sprachen:', len(langs), cov, 'Größe %.0f KB' % (len(js.encode()) / 1024))
