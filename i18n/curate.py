# Endgültige Schlüsselliste: Störtexte entfernen, Stufen festlegen
import json, re
k = json.load(open('keys.json'))
DROP = {'RGB', 'SHO', 'HSO', 'Narrowband', 'SNR * (1 / FWHM)^2', 'FWHM < 6 && Eccentricity < 0.75 && Stars > 10', 'additive+scaling', 'RGGB', 'BGGR', 'GRBG', 'GBRG', 'HSV', 'HSI',
        'CIE L*a*b*', 'CIE L*c*h*', 'Lanczos-3', 'Moffat', 'Richardson-Lucy', 'Van Cittert', 'PSF', 'SNR', 'Linear Fit', 'Winsorized Sigma', 'Average Neutral', 'Maximum Neutral',
        'Maximum Mask', 'Additive Mask', '8 Bit', '10 Bit', '12 Bit', '128 px', 'RGB/K', 'IHDR', 'IDAT', 'IEND', '/*__JS__*/', 'Sidera', 'Boost', 'G ← OIII', 'R ← OIII', 'R ← SII',
        'G ← SII', 'B ← OIII', 'B ← SII', 'SHO (Hubble)', 'HOO (bicolor)', 'FITS-Header', 'Auto-STF', 'Lights', 'Strg+Enter'}
out = []
for e in k:
    s, ctx, f = e['de'], e['ctx'], e['file']
    if s in DROP or '<svg' in s or re.match(r'^call:p\w+:0$', ctx) or ctx.startswith('call:pngChunk'): continue
    if '\n' in s and '<' not in s: continue                      # Code-Beispiele des Skript-Editors
    tier = e['tier']
    frag = ctx == 'other' and tier == 1 and (re.match(r'^[a-zäöü(“„→·:]', s) or re.search(r'[„(:]$', s) or s.endswith(' ') or s.startswith('“'))
    if frag: tier = 3
    if f == '85_ai_procs.js' and ctx == 'other' and any(x in s for x in ('COSMOS', 'RCW', 'M13', '2MASS', 'astropy', 'Two Micron', 'Digitized', 'Spitzer', 'MSX', 'M67', 'M105', 'M51', 'Hubble', 'M81', 'NASA', 'photutils', 'GalSim', 'scikit', 'glue', 'aplpy', 'Datensätze')): tier = 3
    if f == '83_ui_tools.js' and (ctx == 'other' and tier == 1 and len(s.split()) > 5 or ctx == 'option' and not re.search(r'Bit|JPEG|PNG|TIFF|XISF|FITS', s)): tier = 3
    if f == '83_ui_tools.js' and ctx == 'other' and s in ('Ränder beschneiden', 'Linear schärfen', 'Pixel lesen und schreiben', 'Neues Bild berechnen (Vignette)', 'Prozess auf alle Bilder anwenden', 'Rauschen aller Bilder vergleichen', 'Grund-Workflow für ein lineares Farbbild'): tier = 3
    if re.match(r'^call:(Error|log):', ctx): tier = 3
    out.append(dict(de=s, tier=tier))
# Begriffe aus dynamischen Texten (Bausteine) ergänzen
for s in ['Icon', 'Ausgangszustand', 'Erzeugt von']:
    if s not in {e['de'] for e in out}: out.append(dict(de=s, tier=1))
order = {1: 0, 2: 1, 3: 2}
out.sort(key=lambda e: order[e['tier']])
json.dump(out, open('keys_final.json', 'w'), ensure_ascii=False, indent=0)
from collections import Counter
c = Counter(e['tier'] for e in out); w = Counter()
for e in out: w[e['tier']] += len(re.sub(r'<[^>]+>', ' ', e['de']).split())
print('Stufen:', dict(c), 'Wörter:', dict(w), 'gesamt', len(out))
