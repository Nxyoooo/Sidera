import pathlib, re
root = pathlib.Path(__file__).parent
src = root / 'src'
order = ['10_core.js','20_io.js','30_stars.js','40_stack.js','50_synth.js','60_pixelmath.js','70_proc_base.js','71_proc_intensity_color.js','72_proc_bg_noise.js','73_proc_mask_geo_pre.js', '74_proc_extra.js', '75_proc_extra2.js', '76_video.js', '76p_planetary.js', '77_chess.js', '78_chess_puzzles.js','79_i18n.js','80_ui_core.js','81_ui_shell.js','81w_ui_windows.js','82_ui_dialogs.js', '82p_ui_points.js', '82v_ui_video.js','83_ui_tools.js','84_ai_engine.js','85_ai_procs.js','85h_proc_help.js','86_ai_ui.js', '86c_chess_ui.js','87_ai_weights.js','88_i18n_data.js']
js = '\n'.join((src / f).read_text() for f in order)
assert '</script' not in js.lower(), 'script end tag inside JS'
css = (src / 'styles.css').read_text()
html = (src / 'template.html').read_text().replace('/*__CSS__*/', css).replace('/*__JS__*/', js)
out = root / 'dist' / 'index.html'
out.write_text(html)
print('geschrieben', out, len(html)//1024, 'KB,', js.count('\n'), 'JS-Zeilen')
