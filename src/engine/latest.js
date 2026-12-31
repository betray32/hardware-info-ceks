// Looks for newer versions, only when asked. Windows Update and Apple are asked through the system itself.
// NVIDIA is asked for its newest driver, and its answer lists the cards it is for: the match is made here, so the
// question never says which card this computer has.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { powershell } from './hardware.js';

const run = promisify(execFile);
const NVIDIA = 'https://gfwsl.geforce.com/services_toolkit/services/com/nvidia/services/AjaxDriverService.php?func=DriverManualLookup&pfid=1070&osID=135&languageCode=1033&isWHQL=1&dch=1&sort1=0&numberOfResults=1';
const plain = (s) => { try { return decodeURIComponent(s ?? ''); } catch { return s ?? ''; } };

/** The newest GeForce driver if its list of cards has this one, else null. */
export function parseNvidia(j, card) {
  const d = j?.IDS?.[0]?.downloadInfo; if (!d || !/^\d+\.\d+$/.test(d.Version ?? '')) return null;
  const clean = (s) => plain(s).replace(/^NVIDIA\s+/i, '').replace(/\s+(laptop|notebook) gpu$/i, '').trim().toLowerCase();
  const cards = (d.series ?? []).flatMap((s) => (s.products ?? []).map((p) => clean(p.productName)));
  if (!cards.includes(clean(card))) return null;
  const date = new Date(plain(d.ReleaseDateTime)), url = plain(d.DetailsURL);
  return { version: d.Version, date: isNaN(date) ? null : date.toISOString(), url: url.startsWith('https://www.nvidia.com/') ? url : 'https://www.nvidia.com/drivers/' };
}
export function parseMacUpdates(text, now = '') {
  const same = (v) => v.split('.')[0] === String(now).split('.')[0];   // 14.8.1 to 14.8.2 is a fix, 14 to 15 is a big change
  return [...text.matchAll(/^\s*Title: (.+?), Version: ([\w.]+)/gm)].map(([, title, version]) => ({ title: title.includes(version) ? title : `${title} ${version}`, version, driver: false, optional: false, major: /^macOS/.test(title) && !same(version) }));
}
const UPDATES = "$ErrorActionPreference='Stop';$r=(New-Object -ComObject Microsoft.Update.Session).CreateUpdateSearcher().Search('IsInstalled=0 and IsHidden=0'); ConvertTo-Json -Compress @{list=@($r.Updates | ForEach-Object { @{title=$_.Title;driver=($_.Type -eq 2);optional=[bool]$_.BrowseOnly;model=$_.DriverModel} })}";

export async function latest(hw) {
  const os = process.platform === 'darwin'
    ? run('/usr/sbin/softwareupdate', ['-l'], { timeout: 120000 }).then(({ stdout, stderr }) => parseMacUpdates(stdout + stderr, hw.os.version))
    : powershell(UPDATES, 120000).then((j) => (j.list ?? []).map((u) => ({ title: u.title, version: '', driver: u.driver, optional: u.optional, model: u.model })));
  const card = hw.platform === 'win' && hw.gpus.find((g) => g.vendor === 'nvidia');
  const gpu = card ? fetch(NVIDIA, { signal: AbortSignal.timeout(20000) }).then((r) => { if (!r.ok) throw new Error('http'); return r.json(); }).then((j) => parseNvidia(j, card.name)) : Promise.resolve(null);
  const [a, b] = await Promise.allSettled([os, gpu]);
  return { at: Date.now(), updates: a.status === 'fulfilled' ? a.value : null, gpu: b.status === 'fulfilled' ? b.value : null, gpuFailed: b.status === 'rejected' };
}
