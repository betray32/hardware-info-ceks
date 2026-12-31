// Everything the window may open outside the app. The window sends a name, never an address.
import { shell } from 'electron';
import path from 'node:path';
import { BOARDS, GPUS } from '../shared/analyze.js';

const win = process.platform === 'win32';
export function target(name, { hw, latest } = {}) {
  const [what, vendor] = name.split(':');
  switch (what) {
    case 'gpu-driver': return (vendor === 'nvidia' && latest?.gpu?.url) || (Object.hasOwn(GPUS, vendor ?? '') ? GPUS[vendor] : null);
    case 'board-support': return BOARDS[hw?.board?.maker] ?? BOARDS[hw?.system?.maker] ?? null;
    case 'system-update': return win ? 'ms-settings:windowsupdate' : 'x-apple.systempreferences:com.apple.Software-Update-Settings.extension';
    case 'display-settings': return win ? 'ms-settings:display-advanced' : 'x-apple.systempreferences:com.apple.Displays-Settings.extension';
    case 'code': return 'https://github.com/betray32/hardware-info-ceks';
    default: return null;
  }
}
export async function open(name, known) {
  // Opened as a document, because its program asks for permission and cannot be started directly.
  if (name === 'device-manager') return win && !(await shell.openPath(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'devmgmt.msc')));
  const url = target(name, known); if (!url) return false;
  await shell.openExternal(url); return true;
}
