// Kopiert die gebaute Web-App (dist/index.html, dist/splash.html) in desktop/app/ und prüft,
// dass die Versionsnummer der Web-App (APP_VERSION) zur Desktop-Version passt.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..', '..');
const pkg = require('../package.json');
const html = fs.readFileSync(path.join(root, 'dist', 'index.html'), 'utf8');
const m = html.match(/const APP_VERSION = '([^']+)'/);
if (!m) { console.error('APP_VERSION nicht in dist/index.html gefunden'); process.exit(1); }
if (m[1] !== pkg.version) {
  console.error(`Versionen passen nicht: Web-App ${m[1]}, Desktop ${pkg.version}. Mit "node desktop/scripts/version.js <x.y.z>" angleichen und python3 build.py ausführen.`);
  process.exit(1);
}
const out = path.join(__dirname, '..', 'app');
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
// Startbanner-Fenster (von build.py erzeugt)
const splash = path.join(root, 'dist', 'splash.html');
if (!fs.existsSync(splash)) { console.error('dist/splash.html fehlt – python3 build.py ausführen'); process.exit(1); }
fs.copyFileSync(splash, path.join(out, 'splash.html'));
console.log('Web-App', m[1], 'nach desktop/app/ kopiert (' + Math.round(html.length / 1024) + ' KB, mit Startbanner)');
