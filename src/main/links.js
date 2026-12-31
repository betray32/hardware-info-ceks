// Everything the window may open outside the app. The window sends a name, never an address.
import { shell } from 'electron';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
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
/** The program each maker has for its cards, when it is installed here. */
const PROGRAMS = { nvidia: [['NVIDIA App', 'NVIDIA Corporation/NVIDIA App/CEF/NVIDIA App.exe'], ['GeForce Experience', 'NVIDIA Corporation/NVIDIA GeForce Experience/NVIDIA GeForce Experience.exe']], amd: [['AMD Software', 'AMD/CNext/CNext/RadeonSoftware.exe']], intel: [['Intel Graphics Software', 'Intel/Intel Graphics Software/IntelGraphicsSoftware.exe'], ['Intel Driver & Support Assistant', 'Intel/Driver and Support Assistant/DSATray.exe']] };
function program(vendor) {
  if (!win || !Object.hasOwn(PROGRAMS, vendor ?? '')) return null;
  for (const [name, file] of PROGRAMS[vendor]) for (const root of new Set([process.env.ProgramW6432, process.env.ProgramFiles, process.env['ProgramFiles(x86)']])) if (root) { const full = path.join(root, file); if (fs.existsSync(full)) return { name, file: full }; }
  return null;
}
const CEKSIZE = () => (win ? [path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'CekSizePlus', 'CekSizePlus.exe'), path.join(process.env.ProgramFiles ?? '', 'CekSizePlus', 'CekSizePlus.exe')] : ['/Applications/CekSize+.app', path.join(os.homedir(), 'Applications/CekSize+.app')]).find((f) => path.isAbsolute(f) && fs.existsSync(f)) ?? null;
export const apps = () => ({ ...Object.fromEntries(Object.keys(PROGRAMS).map((v) => [v, program(v)?.name ?? null])), ceksize: !!CEKSIZE() });
/** Its sister app looks at the whole tree. With it installed, it opens on that drive; without it, its page. */
export async function ceksize(root) {
  const app = CEKSIZE(); if (!app) { await shell.openExternal('https://github.com/betray32/ceksize-plus-32/releases'); return true; }
  if (!path.isAbsolute(root) || /^[\\/]{2}/.test(root) || !fs.existsSync(root)) return false;
  return new Promise((done) => { const c = win ? spawn(app, [root], { detached: true, stdio: 'ignore' }) : spawn('/usr/bin/open', ['-a', app, '--args', root], { detached: true, stdio: 'ignore' }); c.once('error', () => done(false)); c.once('spawn', () => { c.unref(); done(true); }); });
}
export async function open(name, known) {
  const [what, vendor] = name.split(':'), own = what === 'gpu-driver' ? program(vendor) : null; if (own && !(await shell.openPath(own.file))) return true;   // if it cannot start, the website
  // Opened as a document, because its program asks for permission and cannot be started directly.
  if (name === 'device-manager') return win && !(await shell.openPath(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'devmgmt.msc')));
  const url = target(name, known); if (!url) return false;
  await shell.openExternal(url); return true;
}
