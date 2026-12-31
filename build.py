import pathlib, re
root = pathlib.Path(__file__).parent
src = root / 'src'
order = ['10_core.js','11_rust.js','12_rust_wasm.js','20_io.js','30_stars.js','40_stack.js','50_synth.js','60_pixelmath.js','70_proc_base.js','71_proc_intensity_color.js','72_proc_bg_noise.js','73_proc_mask_geo_pre.js', '74_proc_extra.js', '75_proc_extra2.js', '75t_proc_tone.js', '75r_proc_raw.js', '75m_proc_more.js', '76_video.js', '76p_planetary.js', '76c_capture.js', '76i_indi.js', '76d_ascom.js', '76k_skycat.js', '76s_sky.js', '77_chess.js', '78_chess_puzzles.js','79_i18n.js','79w_worker.js','79p_project.js','80_ui_core.js','80w_ui_compute.js','81_ui_shell.js','81i_proc_icons.js','81w_ui_windows.js','82_ui_dialogs.js', '82p_ui_points.js', '82v_ui_video.js','83_ui_tools.js','83p_ui_project.js','84_ai_engine.js','85_ai_procs.js','85h_proc_help.js','86_ai_ui.js', '86c_chess_ui.js', '86t_ui_assistant.js', '86a_ui_capture.js', '86s_ui_sky.js','87_ai_weights.js','88_i18n_data.js']
# Zwei Skripte: der Kern (ohne DOM, Präfix < 80 sowie KI-Engine, KI-Prozesse, Gewichte und Übersetzungen) steht in
# <script id="sidera-core"> – der Rechen-Thread (80w_ui_compute.js) startet ihn als Worker; danach die Oberfläche.
CORE_AI = ('84_', '85_ai', '87_', '88_')
core = [f for f in order if f[:2] < '80' or f.startswith(CORE_AI)]
core_js = '\n'.join((src / f).read_text(encoding='utf-8') for f in core)
ui_js = "'use strict';\n" + '\n'.join((src / f).read_text(encoding='utf-8') for f in order if f not in core)
js = core_js + '\n' + ui_js
# Der eingebettete Rust-Kern muss zum Quelltext in rust/ passen (Bauen selbst braucht kein Rust)
import subprocess, sys
if subprocess.call([sys.executable, str(root / 'tools' / 'build_rust.py'), '--check']): sys.exit(1)
assert '</script' not in js.lower(), 'script end tag inside JS'
css = (src / 'styles.css').read_text(encoding='utf-8') + '\n' + (src / 'splash.css').read_text(encoding='utf-8')
# Startbanner: läuft als eigenes kleines Skript ganz am Anfang des <body> (erscheint, bevor das Hauptskript geladen ist)
app_version = re.search(r"const APP_VERSION = '([^']+)'", js).group(1)
# Logo (tools/make_logo.py): Hubble-Bild des Pferdekopfnebels als eingebettete Daten-URLs
import base64
LOGO_BANNER = 'data:image/jpeg;base64,' + base64.b64encode((src / 'logo' / 'banner.jpg').read_bytes()).decode()
LOGO_MARK = 'data:image/png;base64,' + base64.b64encode((src / 'logo' / 'mark.png').read_bytes()).decode()
splash_js = (src / 'splash.js').read_text(encoding='utf-8').replace('__APP_VERSION__', app_version).replace('__LOGO_BANNER__', LOGO_BANNER)
assert '</script' not in splash_js.lower()
# Eingebettete Schriften (SIL OFL, siehe src/fonts/OFL.txt): Dateiname familie-subset-gewicht-stil.woff2
import base64
FAMILIES = {'open-sans': 'Sidera Sans', 'ibm-plex-mono': 'Sidera Mono', 'spectral': 'Sidera Serif'}
RANGES = {'latin': 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD',
          'cyrillic': 'U+0301, U+0400-045F, U+0490-0491, U+04B0-04B1, U+2116'}
faces = []
for f in sorted((src / 'fonts').glob('*.woff2')):
    m = re.match(r'(.+)-(latin|cyrillic)-(\d+)-(normal|italic)\.woff2$', f.name)
    fam = FAMILIES[m.group(1)]
    data = base64.b64encode(f.read_bytes()).decode()
    faces.append(f"@font-face{{font-family:'{fam}';font-style:{m.group(4)};font-weight:{m.group(3)};font-display:swap;src:url(data:font/woff2;base64,{data}) format('woff2');unicode-range:{RANGES[m.group(2)]}}}")
css = '\n'.join(faces) + '\n' + css
html = (src / 'template.html').read_text(encoding='utf-8').replace('__LOGO_MARK__', LOGO_MARK).replace('/*__CSS__*/', css).replace('/*__SPLASH__*/', splash_js).replace('/*__CORE__*/', core_js).replace('/*__JS__*/', ui_js)
out = root / 'dist' / 'index.html'
out.write_text(html, encoding='utf-8')
# Eigenes Startfenster des Desktop-Programms (desktop/main.js): nur Farben, zwei Schriften und der Banner
tokens = css[css.index(':root {'):css.index('}', css.index(':root {')) + 1]
i0 = css.index('html.theme-dark,'); tokens += '\n' + css[i0:css.index('}', i0) + 1]  # Startfenster immer dunkel
i0 = css.index('html.rotlicht {'); night = css[i0:css.index('}', i0) + 1] + '\nhtml.rotlicht canvas { filter: grayscale(1) sepia(1) saturate(7) hue-rotate(-38deg) brightness(0.8); }'
small = [f for f in faces if ("'Sidera Serif';font-style:normal;font-weight:500" in f or "'Sidera Mono';font-style:normal;font-weight:400" in f or "'Sidera Sans';font-style:normal;font-weight:400" in f)]
splash_css = (src / 'splash.css').read_text(encoding='utf-8')
splash_html = ('<!DOCTYPE html>\n<html lang="de" class="theme-dark">\n<head>\n<meta charset="utf-8">\n<meta name="color-scheme" content="dark">\n<title>Sidera</title>\n<style>\n'
               + '\n'.join(small) + '\n' + tokens + '\n' + night + '\nhtml, body { margin: 0; background: var(--deep); overflow: hidden; }\n' + splash_css
               + '\n</style>\n</head>\n<body>\n<script>\n' + splash_js + '\n</script>\n</body>\n</html>\n')
(root / 'dist' / 'splash.html').write_text(splash_html, encoding='utf-8')
print('geschrieben', out, len(html)//1024, 'KB,', js.count('\n'), 'JS-Zeilen')
