// Baut den ASCOM-Hilfsprozess (nur Windows) mit csc aus .NET Framework 4:
//   desktop/ascom/bin/SideraAscom-x64.exe und SideraAscom-x86.exe (32-Bit-Treiber laufen nur im 32-Bit-Prozess)
// Aufruf: node desktop/scripts/build-ascom.js   (der Release-Workflow ruft das vor electron-builder auf)
'use strict';
const { execFileSync } = require('child_process'), path = require('path'), fs = require('fs');
if (process.platform !== 'win32') { console.log('ASCOM-Hilfsprogramm wird nur unter Windows gebaut'); process.exit(0); }
const fw = path.join(process.env.WINDIR || 'C:\\Windows', 'Microsoft.NET');
const csc = ['Framework64', 'Framework'].map(d => path.join(fw, d, 'v4.0.30319', 'csc.exe')).find(f => fs.existsSync(f));
if (!csc) { console.error('csc.exe (.NET Framework 4) nicht gefunden'); process.exit(1); }
const src = path.join(__dirname, '..', 'ascom', 'SideraAscom.cs'), out = path.join(__dirname, '..', 'ascom', 'bin');
fs.mkdirSync(out, { recursive: true });
for (const plat of ['x64', 'x86']) {
  const exe = path.join(out, `SideraAscom-${plat}.exe`);
  execFileSync(csc, ['/nologo', '/target:exe', '/platform:' + plat, '/optimize+', '/r:System.Web.Extensions.dll', '/r:System.Windows.Forms.dll', '/out:' + exe, src], { stdio: 'inherit' });
  console.log('gebaut: ' + exe);
}
