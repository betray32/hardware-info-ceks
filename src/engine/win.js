// Windows: asks each drive through DeviceIoControl. The handles are opened without read or write access,
// which is why none of this needs administrator rights and why it cannot change anything on the drive.
import koffi from 'koffi';
import { parseAta, parseNvme, parseNvmeLimits, usualLimit } from './smart.js';

const k = koffi.load('kernel32.dll');
const CreateFileW = k.func('intptr_t __stdcall CreateFileW(str16 name, uint32 access, uint32 share, void *sec, uint32 how, uint32 flags, intptr_t tpl)');
const CloseHandle = k.func('bool __stdcall CloseHandle(intptr_t h)');
const DeviceIoControl = k.func('bool __stdcall DeviceIoControl(intptr_t h, uint32 code, void *i, uint32 il, _Out_ void *o, uint32 ol, _Out_ uint32 *got, void *ov)');
const GetDevicePowerState = k.func('bool __stdcall GetDevicePowerState(intptr_t h, _Out_ int *on)');
const GetLogicalDrives = k.func('uint32 __stdcall GetLogicalDrives()');
const GetDriveTypeW = k.func('uint32 __stdcall GetDriveTypeW(str16 root)');
const GetDiskFreeSpaceExW = k.func('bool __stdcall GetDiskFreeSpaceExW(str16 root, _Out_ uint64 *mine, _Out_ uint64 *total, _Out_ uint64 *free)');
const GetVolumeInformationW = k.func('bool __stdcall GetVolumeInformationW(str16 root, _Out_ uint16 *label, uint32 n, void *serial, void *max, void *flags, void *fs, uint32 fsn)');

const QUERY = 0x2d1400, GEOMETRY = 0x700a0, PERFORMANCE = 0x70020, PREDICT = 0x2d1100, EXTENTS = 0x560000;
const BUSES = { 1: 'SCSI', 3: 'ATA', 7: 'USB', 8: 'RAID', 10: 'SAS', 11: 'SATA', 12: 'SD', 13: 'MMC', 17: 'NVMe' };

function withDevice(name, fn) {
  const h = CreateFileW(`\\\\.\\${name}`, 0, 3, null, 3, 0, 0);
  if (Number(h) === -1) return null;
  const ask = (code, input, size) => {
    const out = Buffer.alloc(size), got = [0];
    return DeviceIoControl(h, code, input, input ? input.length : 0, out, size, got, null) ? out.subarray(0, got[0]) : null;
  };
  try { return fn(ask, h); } finally { CloseHandle(h); }
}
const query = (id) => { const b = Buffer.alloc(12); b.writeUInt32LE(id, 0); return b; };
function nvmePage(ask, property, type, value, size) {
  const b = Buffer.alloc(48 + size);
  [property, 0, 3, type, value, 0, 40, size].forEach((n, i) => b.writeUInt32LE(n, i * 4));
  const out = ask(QUERY, b, b.length);
  return out && out.length >= 48 + size ? out.subarray(48) : null;
}
const text = (b, at) => { if (!at || at >= b.length) return ''; const end = b.indexOf(0, at); return b.toString('latin1', at, end < 0 ? b.length : end).trim(); };
const awake = (h) => { const on = [1]; return !GetDevicePowerState(h, on) || on[0] !== 0; };

/** Every physical drive, with what never changes about it. */
export function list() {
  const found = [];
  for (let n = 0; n < 32; n++) {
    withDevice('PhysicalDrive' + n, (ask) => {
      const d = ask(QUERY, query(0), 1024), g = ask(GEOMETRY, null, 256);
      if (!d || d.length < 36 || !g) return;
      const bus = BUSES[d.readUInt32LE(28)];
      if (!bus) return;   // virtual disks, storage spaces
      const size = Number(g.readBigInt64LE(24));
      if (!(size > 0)) return;   // a card reader without a card
      const seek = ask(QUERY, query(7), 16);
      const kind = bus === 'NVMe' || (seek && seek.length > 8 && !seek[8]) ? 'ssd' : 'hdd';
      const name = [text(d, d.readUInt32LE(12)), text(d, d.readUInt32LE(16))].filter(Boolean).join(' ').replace(/\s+/g, ' ') || 'Disk ' + n;
      const disk = { id: 'PhysicalDrive' + n, number: n, name, firmware: text(d, d.readUInt32LE(20)), kind, bus, size, external: bus === 'USB' || d[10] === 1 };
      const said = bus === 'NVMe' ? parseNvmeLimits(nvmePage(ask, 49, 1, 1, 4096)) : {};
      const warn = ask(QUERY, query(52), 512);
      const own = said.limit ?? (warn && warn.length >= 12 && warn.readInt16LE(10) > 30 && warn.readInt16LE(10) < 120 ? warn.readInt16LE(10) : null);
      found.push({ ...disk, limit: own ?? usualLimit(kind, bus), limitKnown: own != null });
    });
  }
  return found;
}

/** Counters since the computer started. They come from Windows, not from the drive, so they never wake it up. */
export function counters(disk) {
  return withDevice(disk.id, (ask, h) => {
    const p = ask(PERFORMANCE, null, 88);
    if (!p || p.length < 64) return null;
    const n = (at) => Number(p.readBigInt64LE(at));
    return { asleep: !awake(h), at: n(56) / 1e4, read: n(0), written: n(8), busy: (n(16) + n(24)) / 1e4, idle: n(32) / 1e4, ops: p.readUInt32LE(40) + p.readUInt32LE(44) };
  });
}

/** Temperature, or null. A sleeping drive is left alone. */
export function temperature(disk) {
  return withDevice(disk.id, (ask, h) => {
    if (!awake(h)) return null;
    if (disk.bus === 'NVMe') { const t = parseNvme(nvmePage(ask, 50, 2, 2, 512))?.temp; if (t != null) return t; }
    const t = ask(QUERY, query(52), 512);
    if (t && t.length >= 28 && t.readUInt16LE(12) > 0) { const c = t.readInt16LE(26); if (c > 0 && c < 120) return c; }
    return ata(ask)?.temp ?? null;
  });
}
function ata(ask) {
  const p = ask(PREDICT, null, 520);
  return p && p.length >= 366 ? parseAta(p.subarray(4), p.readUInt32LE(0) !== 0) : null;
}
export function health(disk) {
  return withDevice(disk.id, (ask, h) => {
    if (!awake(h)) return undefined;   // keep what was known
    return disk.bus === 'NVMe' ? parseNvme(nvmePage(ask, 50, 2, 2, 512)) : ata(ask);
  });
}

/** Which volumes live on each drive: { number: [{ name, label, root, total, free }] }. */
export async function volumes(asleep = new Set()) {
  const out = {}, mask = GetLogicalDrives();
  for (let i = 0; i < 26; i++) {
    if (!(mask & (1 << i))) continue;
    const letter = String.fromCharCode(65 + i) + ':', root = letter + '\\';
    if (![2, 3].includes(GetDriveTypeW(root))) continue;   // no network drives or DVDs
    const where = withDevice(letter, (ask) => ask(EXTENTS, null, 512));
    if (!where || where.length < 32) continue;
    const on = new Set(); for (let e = 0; e < where.readUInt32LE(0) && 8 + e * 24 < where.length; e++) on.add(where.readUInt32LE(8 + e * 24));
    if ([...on].some((n) => asleep.has(n))) continue;
    const total = [0], free = [0], label = Buffer.alloc(522);
    if (!GetDiskFreeSpaceExW(root, [0], total, free) || !Number(total[0])) continue;
    GetVolumeInformationW(root, label, 261, null, null, null, null, 0);
    const name = label.toString('utf16le').split('\0')[0];
    for (const n of on) (out[n] ??= []).push({ name: letter, label: name, root, total: Number(total[0]), free: Number(free[0]) });
  }
  return out;
}
