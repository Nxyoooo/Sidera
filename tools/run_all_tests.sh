#!/usr/bin/env bash
# Baut die App und führt alle Tests aus. Browser-Tests brauchen Python + Playwright (Chromium).
# INDI-Tests brauchen indiserver mit Simulatoren (apt install indi-bin), ASCOM-Tests unter Linux Mono (mcs, mono);
# fehlt etwas, wird der Teil übersprungen und gemeldet.
set -e
cd "$(dirname "$0")/.."
python3 i18n/build_i18n.py && python3 build.py
for t in engine_test.js extra_test.js pc_test.js eta_test.js chess_test.js planet_test.js raw_test.js io_security_test.js project_test.js more_procs_test.js capture_test.js indi_test.js desktop_ascom_test.js sky_test.js; do echo "== $t"; python3 tools/run_node_test.py "$t"; done
echo "== desktop_updater_test.js"; node test/desktop_updater_test.js
echo "== desktop_splash_test.js"; node test/desktop_splash_test.js
echo "== desktop_alpaca_test.js"; node test/desktop_alpaca_test.js
echo "== desktop_indi_test.js"; node test/desktop_indi_test.js
echo "== desktop_stellarium_test.js"; node test/desktop_stellarium_test.js
echo "== ai_engine_test.js"; python3 tools/run_node_test.py ai_engine_test.js --ai
echo "== rust_test.js"; python3 tools/run_node_test.py rust_test.js --ai
echo "== review_fixes_test.js"; python3 tools/run_node_test.py review_fixes_test.js --ai
echo "== ai_versions_test.js"; python3 tools/run_node_test.py ai_versions_test.js --ai
echo "== galaxy_protect_test.js"; python3 tools/run_node_test.py galaxy_protect_test.js --ai
python3 tools/run_node_test.py make_test_video.js
for t in test/browser_test.py test/extra_browser_test.py test/ws_test.py test/ai_browser_test.py; do echo "== $t"; python3 "$t"; done
python3 test/i18n_test.py en ru de
for t in test/ui/langbug.py test/ui/planet_ui.py test/ui/chess_ui.py test/ui/scan_new.py test/ui/assist_ui.py test/ui/palette_ui.py test/ui/ai_versions_ui.py test/ui/raw_ui.py test/ui/csp_ui.py test/ui/capture_ui.py test/ui/capture_tab_ui.py test/ui/theme_ui.py test/ui/capture_drivers_ui.py test/ui/sky_ui.py test/ui/sky_stellarium_ui.py test/ui/worker_ui.py test/ui/rust_ui.py test/ui/project_ui.py test/ui/design_ui.py test/ui/langmenu_ui.py; do echo "== $t"; python3 "$t"; done
