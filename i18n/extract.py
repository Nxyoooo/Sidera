import os
# Sammelt alle sichtbaren deutschen Texte (Schlüssel) aus Vorlage und Quelltext und ordnet sie Stufen zu:
#  1 = Bedienoberfläche, 2 = Prozessparameter/Optionen, 3 = Beschreibungen, Meldungen, Hilfetexte
import re, glob, json, collections
SRC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src') + '/'
files = [f for f in sorted(glob.glob(SRC + '*.js')) if not f.endswith('87_ai_weights.js')]
keys = collections.OrderedDict()
def add(s, tier, where):
    s = s.replace("\\'", "'").replace('\\n', '\n').strip()
    if not s or not re.search(r'[A-Za-zÄÖÜäöüß]{2}', s): return
    if re.fullmatch(r'[A-Za-z0-9_]+', s) and not re.search(r'[a-zäöüß]{3}', s): return
    if s in keys: keys[s]['tier'] = min(keys[s]['tier'], tier); return
    keys[s] = dict(tier=tier, where=where)
LIT = r"'((?:[^'\\\n]|\\.)*)'"
TPL = r"`((?:[^`\\$]|\\.|\$(?!\{))*)`"          # Template-Literale ohne ${…}
CODEISH = re.compile(r"^(?:[#.\[]|data-|--|https?:|text/|image/|application/|sidera|[a-z]+\.[a-z]+$)|^[a-z][A-Za-z0-9]*$|^[A-Z][A-Za-z0-9]+[A-Z][A-Za-z0-9]*$|\.(?:js|png|json|fits?|xisf|tiff?)$")
GERMANISH = re.compile(r"[äöüßÄÖÜ]|\b(?:der|die|das|und|oder|mit|für|ein|eine|nicht|von|zu|im|auf|bei|als|aus|alle|neu|Bild|Bilder|Maske|Stern|Sterne|Kanal|Schritt|Wert|Größe|Rauschen|Hintergrund|Vorschau|Anwenden|Abbrechen|Schließen|Öffnen|Speichern|Datei|Fenster|Hilfe|Werkzeuge|Bearbeiten|Prozess|Prozesse|Verlauf|Konsole|Einstellungen|Linear|Automatisch|Keine|Kein|Aus|Ein|Ja|Nein)\b")
def visible(s):
    if CODEISH.search(s.strip()): return False
    return bool(GERMANISH.search(s)) or (' ' in s.strip() and re.search(r'[A-ZÄÖÜ][a-zäöüß]', s))
for f in files:
    s = open(f).read(); name = f.split('/')[-1]
    for m in re.finditer(r"\bp(?:Num|Int|Bool|Sel|View|Views|Text|Expr|Info)\(\s*'[^']*'\s*,\s*" + LIT, s): add(m.group(1), 2, name)
    for m in re.finditer(r"\[\s*'[^']*'\s*,\s*" + LIT + r"\s*\]", s):
        if visible(m.group(1)) or len(m.group(1)) > 2: add(m.group(1), 2, name)
    for m in re.finditer(r"\bdesc:\s*" + LIT, s): add(m.group(1), 3, name)
    for m in re.finditer(r"throw new Error\(\s*" + LIT, s): add(m.group(1), 3, name)
    for m in re.finditer(r"\b(?:log|ctx\.log)\(\s*" + LIT, s): add(m.group(1), 3, name)
    for m in re.finditer(LIT + '|' + TPL, s):
        x = m.group(1) if m.group(1) is not None else m.group(2)
        if x is None or not visible(x): continue
        if '<' in x and len(x.split()) > 40: add(x, 3, name); continue
        add(x, 3 if len(x.split()) > 12 else 1, name)
t = open(SRC + 'template.html').read()
body = t[t.index('<body>'):]
for m in re.finditer(r">([^<>{}]*[A-Za-zÄÖÜäöüß][^<>{}]*)<", body): add(m.group(1), 1, 'template.html')
for m in re.finditer(r'(?:title|aria-label|placeholder)="([^"]+)"', body): add(m.group(1), 1, 'template.html')
out = [dict(id=i, de=k, tier=v['tier'], where=v['where']) for i, (k, v) in enumerate(keys.items())]
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'keys.json'), 'w'), ensure_ascii=False, indent=0)
c = collections.Counter(); w = collections.Counter()
for e in out: c[e['tier']] += 1; w[e['tier']] += len(re.sub(r'<[^>]+>', ' ', e['de']).split())
print({k: (c[k], w[k]) for k in sorted(c)}, 'gesamt', len(out))
