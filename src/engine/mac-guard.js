// macOS asks the person before an app reads some folders, one question for each kind, and the read waits for the answer.
// With Full Disk Access it never asks. Without it, a scan leaves those folders out unless the person wants the questions.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Only an app with Full Disk Access can open this file. Trying does not ask anything.
export function fullAccess({ platform = process.platform, home = os.homedir() } = {}) {
  if (platform !== 'darwin') return true;
  try { fs.closeSync(fs.openSync(path.posix.join(home, 'Library/Application Support/com.apple.TCC/TCC.db'), 'r')); return true; } catch (e) { return e.code === 'ENOENT'; }
}
const ASKED = ['Desktop', 'Documents', 'Downloads', 'Music/Music', 'Music/iTunes', 'Movies/TV', 'Library/Containers', 'Library/Group Containers', 'Library/Daemon Containers', 'Library/Mobile Documents', 'Library/CloudStorage', 'Library/Calendars', 'Library/Reminders', 'Library/Application Support/AddressBook', 'Library/Application Support/CloudDocs', 'Library/Application Support/FileProvider'];
export const guarded = (home = os.homedir()) => ASKED.map((d) => path.posix.join(home, d).toLowerCase());
export const isLibrary = (p) => /\.(photos|music|tv)library$/.test(p);
