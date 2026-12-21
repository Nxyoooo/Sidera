#!/usr/bin/env python3
"""Übersetzt den Rust-Rechenkern (rust/) nach WebAssembly und bettet ihn in src/12_rust_wasm.js ein.

Aufruf:  python3 tools/build_rust.py          # bauen (braucht: rustup target add wasm32-unknown-unknown)
         python3 tools/build_rust.py --check  # nur prüfen, ob die eingebettete Datei zum Quelltext passt
build.py braucht kein Rust, prüft aber die Prüfsumme – nach Änderungen in rust/ also immer dieses Skript ausführen.
"""
import base64, hashlib, os, pathlib, re, subprocess, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
RUST, OUT = ROOT / 'rust', ROOT / 'src' / '12_rust_wasm.js'
FLAGS = '-C target-feature=+simd128,+bulk-memory -C link-arg=--max-memory=4294967296'


def source_hash():
    """Prüfsumme über Cargo.toml, Schalter und Quelltexte (Zeilenenden vereinheitlicht: Windows-Checkout)."""
    h = hashlib.sha256(FLAGS.encode())
    for f in [RUST / 'Cargo.toml'] + sorted((RUST / 'src').glob('*.rs')):
        h.update(f.name.encode() + b'\0' + f.read_bytes().replace(b'\r\n', b'\n'))
    return h.hexdigest()[:16]


def embedded_hash():
    m = re.search(r"const RUST_WASM_SRC = '([0-9a-f]+)'", OUT.read_text(encoding='utf-8')[:2000]) if OUT.exists() else None
    return m.group(1) if m else None


def main():
    if '--check' in sys.argv:
        ok = source_hash() == embedded_hash()
        print('Rust-Kern aktuell' if ok else 'src/12_rust_wasm.js passt nicht zu rust/ – bitte tools/build_rust.py ausführen')
        sys.exit(0 if ok else 1)
    # Pfade des Rechners nicht in die Binärdatei schreiben
    home = os.environ.get('CARGO_HOME') or str(pathlib.Path.home() / '.cargo')
    flags = f'{FLAGS} --remap-path-prefix={ROOT}=. --remap-path-prefix={home}=cargo'
    subprocess.run(['cargo', 'build', '--release', '--target', 'wasm32-unknown-unknown'], cwd=RUST, check=True, env={**os.environ, 'RUSTFLAGS': flags})
    wasm = (RUST / 'target' / 'wasm32-unknown-unknown' / 'release' / 'sidera_kernel.wasm').read_bytes()
    OUT.write_text('// Erzeugt von tools/build_rust.py aus rust/ – nicht von Hand ändern.\n'
                   f"const RUST_WASM_SRC = '{source_hash()}';\nconst RUST_WASM_B64 = '{base64.b64encode(wasm).decode()}';\n", encoding='utf-8')
    print('geschrieben', OUT.relative_to(ROOT), len(wasm) // 1024, 'KB')


if __name__ == '__main__':
    main()
