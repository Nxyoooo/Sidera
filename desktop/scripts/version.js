// Setzt die Versionsnummer überall: desktop/package.json und APP_VERSION in src/10_core.js.
// Aufruf: node desktop/scripts/version.js 1.1.0   – danach python3 build.py, committen, Tag v1.1.0 pushen.
const fs = require('fs'), path = require('path');
const v = process.argv[2];
if (!/^\d+\.\d+\.\d+$/.test(v || '')) { console.error('Aufruf: node desktop/scripts/version.js <major.minor.patch>'); process.exit(1); }
const pkgFile = path.join(__dirname, '..', 'package.json'), lockFile = path.join(__dirname, '..', 'package-lock.json');
const pkg = JSON.parse(fs.readFileSync(pkgFile, 'utf8')); pkg.version = v; fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2) + '\n');
if (fs.existsSync(lockFile)) { const l = JSON.parse(fs.readFileSync(lockFile, 'utf8')); l.version = v; if (l.packages && l.packages['']) l.packages[''].version = v; fs.writeFileSync(lockFile, JSON.stringify(l, null, 2) + '\n'); }
const core = path.join(__dirname, '..', '..', 'src', '10_core.js');
const s = fs.readFileSync(core, 'utf8'), s2 = s.replace(/const APP_VERSION = '[^']+'/, `const APP_VERSION = '${v}'`);
if (s === s2 && !s.includes(`'${v}'`)) { console.error('APP_VERSION in src/10_core.js nicht gefunden'); process.exit(1); }
fs.writeFileSync(core, s2);
console.log('Version', v, 'gesetzt. Jetzt: python3 build.py && git commit -am "Version ' + v + '" && git tag v' + v + ' && git push --tags');
