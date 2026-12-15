#!/usr/bin/env bash
# Baut die App und führt alle Tests aus. Browser-Tests brauchen Python + Playwright (Chromium).
set -e
cd "$(dirname "$0")/.."
python3 i18n/build_i18n.py && python3 build.py
for t in engine_test.js extra_test.js pc_test.js eta_test.js chess_test.js planet_test.js raw_test.js io_security_test.js capture_test.js; do echo "== $t"; python3 tools/run_node_test.py "$t"; done
echo "== desktop_updater_test.js"; node test/desktop_updater_test.js
echo "== desktop_splash_test.js"; node test/desktop_splash_test.js
echo "== desktop_alpaca_test.js"; node test/desktop_alpaca_test.js
echo "== ai_engine_test.js"; python3 tools/run_node_test.py ai_engine_test.js --ai
echo "== ai_versions_test.js"; python3 tools/run_node_test.py ai_versions_test.js --ai
python3 tools/run_node_test.py make_test_video.js
for t in test/browser_test.py test/extra_browser_test.py test/ws_test.py test/ai_browser_test.py; do echo "== $t"; python3 "$t"; done
python3 test/i18n_test.py en ru de
for t in test/ui/langbug.py test/ui/planet_ui.py test/ui/chess_ui.py test/ui/scan_new.py test/ui/assist_ui.py test/ui/palette_ui.py test/ui/ai_versions_ui.py test/ui/raw_ui.py test/ui/csp_ui.py test/ui/capture_ui.py; do echo "== $t"; python3 "$t"; done
