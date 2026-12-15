# Erzeugt src/76k_skycat.js: eingebetteter Himmelskatalog (J2000) für die Himmelskarte im Aufnahme-Reiter.
#  - Sterne bis 6,5 mag, Sternnamen, Sternbildlinien und -namen: d3-celestial 0.7.35 (Olaf Frohn, BSD-3-Clause;
#    Sterne aus XHIP/Hipparcos, Linien nach IAU), über die npm-Registry
#  - Deep-Sky-Objekte: OpenNGC (Mattia Verga, CC BY-SA 4.0), github.com/mattiaverga/OpenNGC – Auswahl: alle Messier-
#    Objekte, NGC/IC bis 11,5 mag oder ab 8′ Größe; deutsche/russische Namen aus d3-celestial (dsonames.json)
# Aufruf: python3 tools/make_skycat.py   (lädt die Quellen einmal nach tools/.skycache)
import csv, io, json, os, re, tarfile, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'tools', '.skycache')
OUT = os.path.join(ROOT, 'src', '76k_skycat.js')
ONGC = 'https://raw.githubusercontent.com/mattiaverga/OpenNGC/{rev}/database_files/{f}'
ONGC_REV = 'master'
D3C = 'https://registry.npmjs.org/d3-celestial/-/d3-celestial-0.7.35.tgz'


def fetch(url, name):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, name)
    if not os.path.exists(p):
        with urllib.request.urlopen(url, timeout=120) as r, open(p, 'wb') as f:
            f.write(r.read())
    return p


def d3file(tgz, name):
    with tarfile.open(tgz, 'r:gz') as t:
        return json.loads(t.extractfile('package/data/' + name).read().decode('utf-8'))


def ra_of(lon):  # GeoJSON-Länge (−180…180) → RA in Grad (0…360)
    return lon + 360 if lon < 0 else lon


def sexa(s, hours):
    s = s.strip()
    if not s:
        return None
    sign = -1 if s.startswith('-') else 1
    a = [float(x) for x in s.lstrip('+-').split(':')]
    v = a[0] + a[1] / 60 + (a[2] if len(a) > 2 else 0) / 3600
    return sign * v * (15 if hours else 1)


def num(s):
    try:
        return float(s)
    except (TypeError, ValueError):
        return None


# Objektarten (Kurzcode in der Karte)
TYPES = {'G': 'G', 'GPair': 'G', 'GTrpl': 'G', 'GGroup': 'G', 'OCl': 'OC', '*Ass': 'OC', 'GCl': 'GC', 'PN': 'PN',
         'Cl+N': 'EN', 'HII': 'EN', 'EmN': 'EN', 'Neb': 'EN', 'RfN': 'RN', 'SNR': 'SNR', 'DrkN': 'DN', '**': 'DS', '*': 'DS'}


def short_id(name):
    m = re.fullmatch(r'(NGC|IC)0*(\d+)([A-Z]?)(?:_NED\d+)?', name)
    if m:
        return '%s %s%s' % (m.group(1), m.group(2), m.group(3))
    m = re.fullmatch(r'M0*(\d+)', name)
    if m:
        return 'M' + m.group(1)
    m = re.fullmatch(r'([A-Za-z]+)0*(\d+)', name)
    if m:
        return '%s %s' % (m.group(1), m.group(2))
    return name


def main():
    tgz = fetch(D3C, 'd3-celestial-0.7.35.tgz')
    rows = []
    for f in ('NGC.csv', 'addendum.csv'):
        p = fetch(ONGC.format(rev=ONGC_REV, f=f), 'openngc_' + f)
        rows += list(csv.DictReader(io.open(p, encoding='utf-8'), delimiter=';'))
    names = d3file(tgz, 'dsonames.json')

    # ---- Deep-Sky-Objekte ----
    def keep(r):
        if r['Type'] in ('Dup', 'NonEx'):
            return False
        if r['M']:
            return True
        if r['Type'] in ('*', '**', 'Other', 'Nova'):
            return False
        v = num(r['V-Mag']) if num(r['V-Mag']) is not None else num(r['B-Mag'])
        a = num(r['MajAx']) or 0
        return (v is not None and v <= 11.5) or a >= 8 or bool(r['Common names'] and r['Type'] in ('HII', 'Neb', 'EmN', 'RfN', 'DrkN', 'SNR', 'Cl+N'))

    dsos, alias = [], {}
    for r in rows:
        if r['Type'] == 'Dup':  # Doppeleintrag → Hauptobjekt (z. B. M102 → M101 nach OpenNGC)
            tgt = 'M%d' % int(r['M']) if r['M'] else ('NGC ' + r['NGC'].split(',')[0].strip().lstrip('0')) if r['NGC'] else ('IC ' + r['IC'].split(',')[0].strip().lstrip('0')) if r['IC'] else None
            if tgt:
                alias[short_id(r['Name'])] = tgt
            continue
        if not keep(r):
            continue
        ra, dec = sexa(r['RA'], True), sexa(r['Dec'], False)
        if ra is None or dec is None:
            continue
        sid = short_id(r['Name'])
        ids = [sid]
        if r['M']:
            ids.insert(0, 'M%d' % int(r['M']))
        for k in ('NGC', 'IC'):
            for x in filter(None, r[k].split(',')):
                x = x.strip()
                mm = re.fullmatch(r'0*(\d+)([A-Z]?)', x)
                if mm:
                    ids.append('%s %s%s' % (k, mm.group(1), mm.group(2)))
        ids = list(dict.fromkeys(ids))
        nm = None
        for i in ids:
            if i in names:
                nm = names[i]
                break
        en = (r['Common names'].split(',')[0].strip() if r['Common names'] else '') or (nm or {}).get('name', '')
        de = (nm or {}).get('de') or ''
        ru = (nm or {}).get('ru') or ''
        mag = num(r['V-Mag']) if num(r['V-Mag']) is not None else num(r['B-Mag'])
        maj, mi, pa = num(r['MajAx']), num(r['MinAx']), num(r['PosAng'])
        dsos.append(['|'.join(ids), TYPES.get(r['Type'], 'X'), round(ra * 1000), round(dec * 1000),
                     None if mag is None else round(mag * 10), None if maj is None else round(maj * 10),
                     None if mi is None else round(mi * 10), None if pa is None else round(pa), en, de if de != en else '', ru])
    dsos.sort(key=lambda d: (d[4] if d[4] is not None else 999))
    known = {i for d in dsos for i in d[0].split('|')}
    alias = {a: b for a, b in alias.items() if b in known and a not in known}

    # ---- Sterne ----
    stars = d3file(tgz, 'stars.6.json')['features']
    sn = d3file(tgz, 'starnames.json')
    st, snames = [], []
    for f in sorted(stars, key=lambda f: f['properties']['mag']):
        lon, lat = f['geometry']['coordinates']
        bv = num(f['properties'].get('bv'))
        st += [round(ra_of(lon) * 1000), round(lat * 1000), round(f['properties']['mag'] * 10), 0 if bv is None else round(bv * 10)]
        n = sn.get(str(f['id']))
        if n and (n.get('name') or (n.get('bayer') and f['properties']['mag'] <= 4.5)):
            snames.append([len(st) // 4 - 1, n.get('name') or '', n.get('de') if n.get('de') and n.get('de') != n.get('name') else '',
                           n.get('ru') or '', ((n.get('bayer') or '') + ' ' + n.get('c', '')).strip() if n.get('bayer') else ''])

    # ---- Sternbilder ----
    lines = []
    for f in d3file(tgz, 'constellations.lines.json')['features']:
        segs = []
        for ls in f['geometry']['coordinates']:
            seg = []
            for lon, lat in ls:
                seg += [round(ra_of(lon) * 100), round(lat * 100)]
            segs.append(seg)
        lines.append([f['id'], segs])
    cons = []
    for f in d3file(tgz, 'constellations.json')['features']:
        p, (lon, lat) = f['properties'], f['geometry']['coordinates']
        cons.append([f['id'], round(ra_of(lon) * 100), round(lat * 100), int(p.get('rank', 3)), p['name'], p.get('de') or p['name'], p.get('en') or p['name'], p.get('ru') or p['name']])

    js = ('// Automatisch erzeugt (tools/make_skycat.py) – nicht von Hand ändern. Alle Positionen J2000.\n'
          '// Sterne bis 6,5 mag, Sternnamen, Sternbildlinien und -namen: d3-celestial 0.7.35 (Olaf Frohn, BSD-3-Clause;\n'
          '// Sterne aus XHIP/Hipparcos, Anderson & Francis 2012). Deep-Sky-Objekte: OpenNGC (Mattia Verga, CC BY-SA 4.0,\n'
          '// github.com/mattiaverga/OpenNGC) – Auswahl und Kurzformat von Sidera, Namen de/ru aus d3-celestial;\n'
          '// diese bearbeitete Objektliste steht ebenfalls unter CC BY-SA 4.0.\n'
          '// Sterne: flach [ra·1000, dec·1000, mag·10, B−V·10] (Grad); DSO: [Kennungen (mit | getrennt), Art, ra·1000, dec·1000, mag·10,\n'
          '// große Achse·10 (′), kleine Achse·10, Positionswinkel, Name en, de, ru]; Linien/Namen der Sternbilder: Grad·100.\n'
          'const SKY_CAT = {\n'
          '  credits: "Sterne und Sternbilder: d3-celestial (Olaf Frohn, BSD-3-Clause; Hipparcos/XHIP) · Deep-Sky: OpenNGC (Mattia Verga, CC BY-SA 4.0)",\n'
          '  stars: ' + json.dumps(st, separators=(',', ':')) + ',\n'
          '  starNames: ' + json.dumps(snames, ensure_ascii=False, separators=(',', ':')) + ',\n'
          '  dso: ' + json.dumps(dsos, ensure_ascii=False, separators=(',', ':')) + ',\n'
          '  alias: ' + json.dumps(alias, separators=(',', ':')) + ',\n'
          '  lines: ' + json.dumps(lines, separators=(',', ':')) + ',\n'
          '  cons: ' + json.dumps(cons, ensure_ascii=False, separators=(',', ':')) + '\n'
          '};\n')
    open(OUT, 'w', encoding='utf-8').write(js)
    print('Sterne %d, Namen %d, DSO %d, Sternbilder %d → %s (%d KB)' % (len(st) // 4, len(snames), len(dsos), len(cons), OUT, len(js.encode('utf-8')) // 1024))


if __name__ == '__main__':
    main()
