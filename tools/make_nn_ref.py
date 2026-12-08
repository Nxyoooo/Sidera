#!/usr/bin/env python3
"""Erzeugt die NumPy-Referenz für den Paritätstest der KI-Netze (test/nn_ref/).

Eine unabhängige NumPy-Umsetzung des Sidera-U-Nets (3×3-Faltung mit Nullrand,
2×2-Mittelwert-Pooling, Nächster-Nachbar-Hochskalierung + Skip, Leaky-ReLU,
Residual) rechnet dieselben Eingaben (test/nn_ref/<netz>_x.bin) mit den aktuellen
Werksgewichten aus src/87_ai_weights.js und schreibt <netz>_y.bin.
Nach jedem Austausch der Werksgewichte ausführen:  python3 tools/make_nn_ref.py
"""
import base64, json, os
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REF = os.path.join(ROOT, 'test', 'nn_ref')


def load_weights():
    txt = open(os.path.join(ROOT, 'src', '87_ai_weights.js'), encoding='utf-8').read()
    return json.loads(txt[txt.index('{'):txt.rindex('}') + 1])


def decode(d):
    raw = base64.b64decode(d['weights'])
    if d.get('dtype') == 'f32':
        return np.frombuffer(raw, dtype='<f4').astype(np.float64)
    return np.frombuffer(raw, dtype='<f2').astype(np.float64)


def build(d):
    flat, o, L = decode(d), 0, {}
    for name, ci, co in d['layers']:
        w = flat[o:o + co * 9 * ci].reshape(co, 9, ci); o += co * 9 * ci  # Ablage: [aus][Kern][ein]
        b = flat[o:o + co]; o += co
        L[name] = (w.transpose(0, 2, 1).reshape(co, ci, 3, 3), b)
    assert o == len(flat), 'Gewichtsanzahl passt nicht'
    return L


def conv(x, wb, slope):
    w, b = wb
    c, h, wd = x.shape
    p = np.zeros((c, h + 2, wd + 2)); p[:, 1:-1, 1:-1] = x
    y = np.zeros((w.shape[0], h, wd)) + b[:, None, None]
    for ky in range(3):
        for kx in range(3):
            y += np.einsum('oi,ihw->ohw', w[:, :, ky, kx], p[:, ky:ky + h, kx:kx + wd])
    return y if slope is None else np.where(y < 0, y * slope, y)


def forward(L, arch, x):
    sl, n = arch['slope'], len(arch['ch'])
    h, skips = x, []
    for l in range(n):
        if l > 0:
            c, hh, ww = h.shape
            h = h[:, :hh // 2 * 2, :ww // 2 * 2].reshape(c, hh // 2, 2, ww // 2, 2).mean(axis=(2, 4))
        for k in range(arch['enc']):
            h = conv(h, L[f'e{l}_{k}'], sl)
        if l < n - 1:
            skips.append(h)
    for l in range(n - 2, -1, -1):
        t = conv(h, L[f'u{l}'], None)
        s = skips[l]
        up = t.repeat(2, axis=1).repeat(2, axis=2)[:, :s.shape[1], :s.shape[2]]
        v = up + s
        h = np.where(v > 0, v, v * sl)
        for k in range(arch['dec']):
            h = conv(h, L[f'd{l}_{k}'], sl)
    y = conv(h, L['out'], None)
    return y + x[:y.shape[0]]


def main():
    W, meta = load_weights(), json.load(open(os.path.join(REF, 'meta.json')))
    for net in ('noise', 'star', 'blur'):
        c, h, w = meta[net]['shape']
        x = np.fromfile(os.path.join(REF, net + '_x.bin'), dtype='<f4').astype(np.float64).reshape(c, h, w)
        cin = W[net]['arch']['cin']
        if cin != c:  # Architektur hat andere Eingangszahl (z. B. BlurX mit Formebenen): Eingabe anpassen
            yy, xx = np.mgrid[0:h, 0:w]
            extra = [0.8 * np.sin(0.11 * xx + 0.07 * yy + k) for k in range(max(0, cin - c))]
            x = np.concatenate([x[:cin]] + ([np.stack(extra)] if extra else []), axis=0)
            x.astype('<f4').tofile(os.path.join(REF, net + '_x.bin'))
            meta[net]['shape'] = [cin, h, w]
            json.dump(meta, open(os.path.join(REF, 'meta.json'), 'w'))
            print(f'{net}: Eingabe auf {cin} Kanäle angepasst')
        y = forward(build(W[net]), W[net]['arch'], x)
        y.astype('<f4').tofile(os.path.join(REF, net + '_y.bin'))
        print(f'{net}: Referenz geschrieben ({y.shape[0]}×{h}×{w})')


if __name__ == '__main__':
    main()
