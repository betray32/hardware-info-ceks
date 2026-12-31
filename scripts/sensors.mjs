// Prepares native/dist, the optional sensor helper for Windows. Downloads two pinned releases, checks them against
// their published SHA-256 and compiles the helper with the C# compiler that comes with Windows.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

if (process.platform !== 'win32') { console.log('The sensor helper is only for Windows.'); process.exit(0); }
const root = path.join(import.meta.dirname, '..'), out = path.join(root, 'native', 'dist'), cache = path.join(root, 'native', 'cache');
const FILES = [
  ['LibreHardwareMonitor-0.9.6.zip', 'https://github.com/LibreHardwareMonitor/LibreHardwareMonitor/releases/download/v0.9.6/LibreHardwareMonitor.zip', '086d9f1b5a99e643edc2cfaaac16051685b551e4c5ac0b32a57c58c0e529c001'],
  ['PawnIO_setup-2.2.0.exe', 'https://github.com/namazso/PawnIO.Setup/releases/download/2.2.0/PawnIO_setup.exe', '1f519a22e47187f70a1379a48ca604981c4fcf694f4e65b734aaa74a9fba3032'],
];
const LIBS = ['LibreHardwareMonitorLib', 'HidSharp', 'BlackSharp.Core', 'DiskInfoToolkit', 'RAMSPDToolkit-NDD', 'System.Buffers', 'System.Memory', 'System.Numerics.Vectors', 'System.Runtime.CompilerServices.Unsafe', 'System.Threading.AccessControl', 'System.Security.AccessControl', 'System.Security.Principal.Windows', 'Microsoft.Bcl.HashCode'];
const hash = (f) => createHash('sha256').update(fs.readFileSync(f)).digest('hex');

fs.mkdirSync(cache, { recursive: true }); fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out);
await Promise.all(FILES.map(async ([name, url, sha]) => {
  const file = path.join(cache, name);
  if (!fs.existsSync(file) || hash(file) !== sha) {
    const r = await fetch(url, { signal: AbortSignal.timeout(120000) }); if (!r.ok) throw new Error(`${url}: ${r.status}`);
    fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  if (hash(file) !== sha) throw new Error(`${name} is not the file that was expected`);
}));
const zip = path.join(cache, 'lhm'); fs.rmSync(zip, { recursive: true, force: true }); fs.mkdirSync(zip);
execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', path.join(cache, FILES[0][0]), '-C', zip]);
for (const lib of LIBS) fs.copyFileSync(path.join(zip, lib + '.dll'), path.join(out, lib + '.dll'));
fs.copyFileSync(path.join(zip, 'LibreHardwareMonitor.exe.config'), path.join(out, 'CekTempSensors.exe.config'));
fs.copyFileSync(path.join(cache, FILES[1][0]), path.join(out, 'PawnIO_setup.exe'));
fs.copyFileSync(path.join(root, 'native', 'NOTICE.txt'), path.join(out, 'NOTICE.txt'));
execFileSync(path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'csc.exe'), ['/nologo', '/target:winexe', '/platform:x64', '/optimize+', '/warn:3', `/out:${path.join(out, 'CekTempSensors.exe')}`, `/reference:${path.join(out, 'LibreHardwareMonitorLib.dll')}`, `/reference:${path.join(process.env.SystemRoot, 'Microsoft.NET', 'Framework64', 'v4.0.30319', 'netstandard.dll')}`, path.join(root, 'native', 'CekTempSensors.cs')], { stdio: 'inherit' });
console.log('native/dist is ready');
