// macOS: the block storage drivers in IOKit keep the counters, and NVMe drives answer the health log without a password.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { statfs } from 'node:fs/promises';
import { above, below, eachService, nvmeHealth, property } from './iokit.js';
import { parseNvme, usualLimit } from './smart.js';

const run = promisify(execFile);
const drivers = (fn) => eachService('IOBlockStorageDriver', (e) => { const id = below(e, 'BSD Name'); if (id) fn(e, id); });

export function list() {
  const found = [];
  drivers((e, id) => {
    const size = below(e, 'Size'), dev = above(e, 'Device Characteristics') ?? {}, link = above(e, 'Protocol Characteristics') ?? {};
    const how = link['Physical Interconnect'] ?? '';
    if (!(size > 0) || /virtual|disk image/i.test(how + (link['Physical Interconnect Location'] ?? ''))) return;
    const nvme = nvmeHealth(e) != null, bus = /apple fabric/i.test(how) ? 'Apple Fabric' : /pci/i.test(how) || nvme ? 'NVMe' : how || 'USB';
    const kind = /solid/i.test(dev['Medium Type'] ?? '') || nvme ? 'ssd' : /rotational/i.test(dev['Medium Type'] ?? '') ? 'hdd' : 'ssd';
    const name = [dev['Vendor Name'], dev['Product Name']].map((s) => (s ?? '').trim()).filter(Boolean).join(' ') || id;
    found.push({ id, number: id, name, firmware: (dev['Product Revision Level'] ?? '').trim(), kind, bus, size, external: link['Physical Interconnect Location'] !== 'Internal', limit: usualLimit(kind, nvme ? 'NVMe' : bus), limitKnown: false });
  });
  return found.sort((a, b) => Number(a.id.slice(4)) - Number(b.id.slice(4)));
}

/** All the drives at once: walking the registry costs the same for one as for all. */
export function allCounters() {
  const out = new Map(), at = performance.now();
  drivers((e, id) => {
    const s = property(e, 'Statistics');
    if (s) out.set(id, { asleep: false, at, read: s['Bytes (Read)'] ?? 0, written: s['Bytes (Write)'] ?? 0, busy: ((s['Total Time (Read)'] ?? 0) + (s['Total Time (Write)'] ?? 0)) / 1e6, idle: null, ops: (s['Operations (Read)'] ?? 0) + (s['Operations (Write)'] ?? 0) });
  });
  return out;
}
export function health(disk) { let out = null; drivers((e, id) => { if (id === disk.id) out = parseNvme(nvmeHealth(e)); }); return out; }
export const temperature = (disk) => health(disk)?.temp ?? null;

/** Pairs what is mounted with the physical disk it lives on, through the APFS containers. */
export function mapVolumes(plist) {
  const out = {}, whole = (id) => id.match(/^disk\d+/)?.[0];
  for (const d of plist.AllDisksAndPartitions ?? []) {
    const home = whole(d.APFSPhysicalStores?.[0]?.DeviceIdentifier ?? d.DeviceIdentifier);
    if (d.APFSVolumes?.length) {   // one container shares its space among its volumes: show it once
      const at = d.APFSVolumes.find((v) => v.MountPoint === '/System/Volumes/Data') ?? d.APFSVolumes.find((v) => v.MountPoint && !v.MountPoint.startsWith('/System/Volumes'));
      if (at) (out[home] ??= []).push({ name: (d.APFSVolumes.find((v) => v.MountPoint?.startsWith('/') && (v.MountPoint === '/' || v.MountedSnapshots?.some((s) => s.SnapshotMountPoint === '/'))) ?? at).VolumeName ?? at.VolumeName, root: at.MountPoint });
    }
    for (const p of [d, ...(d.Partitions ?? [])]) if (p.MountPoint && !p.MountPoint.startsWith('/System/')) (out[home] ??= []).push({ name: p.VolumeName ?? p.DeviceIdentifier, root: p.MountPoint });
  }
  return out;
}
export async function volumes() {
  const { stdout } = await run('/bin/sh', ['-c', '/usr/sbin/diskutil list -plist | /usr/bin/plutil -convert json -o - -'], { timeout: 20000, maxBuffer: 8e6 });
  const map = mapVolumes(JSON.parse(stdout));
  for (const list of Object.values(map)) for (const v of list) {
    try { const s = await statfs(v.root); v.total = s.blocks * s.bsize; v.free = s.bavail * s.bsize; } catch { /* unmounted meanwhile */ }
    v.label = '';
  }
  return Object.fromEntries(Object.entries(map).map(([k, l]) => [k, l.filter((v) => v.total > 0)]));
}
