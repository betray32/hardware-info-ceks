// Everything the window may open outside the app. The window sends a name, never an address.
import { shell } from 'electron';
import { spawn } from 'node:child_process';
import path from 'node:path';

const win = process.platform === 'win32';
const BOARDS = { MSI: 'https://www.msi.com/support', ASUS: 'https://www.asus.com/support/', Gigabyte: 'https://www.gigabyte.com/Support', ASRock: 'https://www.asrock.com/support/index.asp', Dell: 'https://www.dell.com/support/home', HP: 'https://support.hp.com/drivers', Lenovo: 'https://pcsupport.lenovo.com/', Acer: 'https://www.acer.com/support/drivers-and-manuals', Apple: 'https://support.apple.com/' };
const GPUS = { nvidia: 'https://www.nvidia.com/drivers/', amd: 'https://www.amd.com/en/support/download/drivers.html', intel: 'https://www.intel.com/content/www/us/en/download-center/home.html' };
export function target(name, { hw, latest } = {}) {
  switch (name) {
    case 'gpu-driver': { const v = hw?.gpus?.find((g) => g.vendor in GPUS)?.vendor; return (v === 'nvidia' && latest?.gpu?.url) || GPUS[v] || null; }
    case 'board-support': return BOARDS[hw?.board?.maker] ?? BOARDS[hw?.system?.maker] ?? null;
    case 'system-update': return win ? 'ms-settings:windowsupdate' : 'x-apple.systempreferences:com.apple.Software-Update-Settings.extension';
    case 'display-settings': return win ? 'ms-settings:display-advanced' : 'x-apple.systempreferences:com.apple.Displays-Settings.extension';
    case 'code': return 'https://github.com/betray32/hardware-info-ceks';
    default: return null;
  }
}
export async function open(name, known) {
  if (name === 'device-manager' && win) { spawn(path.join(process.env.SystemRoot, 'System32', 'mmc.exe'), [path.join(process.env.SystemRoot, 'System32', 'devmgmt.msc')], { detached: true, stdio: 'ignore' }).on('error', () => {}).unref(); return true; }
  const url = target(name, known); if (!url) return false;
  await shell.openExternal(url); return true;
}
