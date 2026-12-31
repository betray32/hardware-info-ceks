// From CekSize+ (github.com/betray32/ceksize-plus-32), by the same author.
// One job: list a directory together with every entry's size, as fast as the OS allows.
//
//   Windows  GetFileInformationByHandleEx(FileFullDirectoryInfo): 256 KB of entries per call,
//            each carrying logical size, allocated size and date. No per-file stat.
//   macOS    getattrlistbulk(2), the same idea.
//   other    readdir + lstat. Also the fallback if a native lister cannot be loaded or
//            disagrees with Node about a known directory.
//
// A lister is (path, sink) => 0 when fine, 1 when the directory could not be read.
// sink(name, kind, size, alloc, mtimeSeconds), kind: 0 file, 1 directory, 2 link (never followed).
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
export const FILE = 0, DIR = 1, LINK = 2;

export function fsLister(dir, sink) {
  let list;
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return 1; }
  for (const d of list) {
    try {
      const s = fs.lstatSync(path.join(dir, d.name));
      const kind = s.isSymbolicLink() ? LINK : s.isDirectory() ? DIR : FILE;
      const plain = s.isFile();
      sink(d.name, kind, plain ? s.size : 0, plain ? (s.blocks ?? 0) * 512 : 0, Math.max(0, Math.floor(s.mtimeMs / 1000)));
    } catch { /* vanished between listing and stat */ }
  }
  return 0;
}

// \\?\ lifts the 260 character limit and stops Windows from "fixing" names such as "con" or "a.".
export function longPath(p) {
  if (p.startsWith('\\\\?\\')) return p;
  if (p.startsWith('\\\\')) return '\\\\?\\UNC\\' + p.slice(2);
  return '\\\\?\\' + p;
}

function windowsLister() {
  const koffi = require('koffi');
  const k = koffi.load('kernel32.dll');
  const CreateFileW = k.func('intptr_t __stdcall CreateFileW(str16 name, uint32_t access, uint32_t share, void *sec, uint32_t disp, uint32_t flags, void *tmpl)');
  const CloseHandle = k.func('int __stdcall CloseHandle(intptr_t h)');
  const Query = k.func('int __stdcall GetFileInformationByHandleEx(intptr_t h, int cls, _Out_ uint8_t *buf, uint32_t size)');
  const GetLastError = k.func('uint32_t __stdcall GetLastError()');

  const SIZE = 256 * 1024;
  const ab = new ArrayBuffer(SIZE);
  const bytes = new Uint8Array(ab), u16 = new Uint16Array(ab), u32 = new Uint32Array(ab);
  const FULL_DIR = 14, REPARSE = 0x400, DIRECTORY = 0x10, NAME_SURROGATE = 0x20000000;
  const HI = 4294967296, EPOCH = 11644473600;

  return function (dir, sink) {
    const h = CreateFileW(longPath(dir), 1, 7, null, 3, 0x02000000, null);
    if (Number(h) === -1) return 1;
    let status = 0, first = true;
    try {
      while (Query(h, FULL_DIR, bytes, SIZE)) {
        first = false;
        for (let off = 0; ;) {
          const w = off >> 2;
          const attrs = u32[w + 14], len = u32[w + 15] >> 1, n = (off + 68) >> 1;
          const dot = u16[n] === 46 && (len === 1 || (len === 2 && u16[n + 1] === 46));
          if (!dot) {
            // For reparse points EaSize holds the tag. Junctions and symlinks are "name surrogates";
            // cloud placeholders and compressed files are not, and count as normal entries.
            const link = (attrs & REPARSE) && (u32[w + 16] & NAME_SURROGATE);
            const kind = link ? LINK : (attrs & DIRECTORY) ? DIR : FILE;
            const mtime = Math.max(0, Math.floor((u32[w + 7] * HI + u32[w + 6]) / 1e7 - EPOCH));
            const name = String.fromCharCode.apply(null, u16.subarray(n, n + len));
            if (kind === FILE) sink(name, FILE, u32[w + 11] * HI + u32[w + 10], u32[w + 13] * HI + u32[w + 12], mtime);
            else sink(name, kind, 0, 0, mtime, (attrs & 6) === 6);   // hidden and system, as the vault leaves a folder
          }
          const next = u32[w];
          if (!next) break;
          off += next;
        }
      }
      if (first) { const e = GetLastError(); if (e !== 18 && e !== 2) status = 1; } // 18: no more files
    } finally { CloseHandle(h); }
    return status;
  };
}

function macLister() {
  const koffi = require('koffi');
  const lib = koffi.load('/usr/lib/libSystem.B.dylib');
  const open = lib.func('int open(const char *path, int flags, ...)');
  const close = lib.func('int close(int fd)');
  const bulk = lib.func('int getattrlistbulk(int fd, void *attrs, _Out_ uint8_t *buf, size_t size, uint64_t options)');

  const NAME = 0x1, TYPE = 0x8, MTIME = 0x400, ERROR = 0x20000000, RETURNED = 0x80000000;
  const TOTAL = 0x2, ALLOC = 0x4;
  const want = Buffer.alloc(24);
  want.writeUInt16LE(5, 0);
  want.writeUInt32LE((RETURNED | NAME | TYPE | MTIME | ERROR) >>> 0, 4);
  want.writeUInt32LE(TOTAL | ALLOC, 16);
  const SIZE = 256 * 1024;
  const buf = Buffer.alloc(SIZE);
  const O_DIRECTORY = 0x100000, O_CLOEXEC = 0x1000000;

  return function (dir, sink) {
    const fd = open(dir, O_DIRECTORY | O_CLOEXEC);
    if (fd < 0) return 1;
    try {
      for (;;) {
        const n = bulk(fd, want, buf, SIZE, 0);
        if (n < 0) return 1;
        if (n === 0) return 0;
        let off = 0;
        for (let i = 0; i < n; i++) {
          const len = buf.readUInt32LE(off);
          const common = buf.readUInt32LE(off + 4), file = buf.readUInt32LE(off + 16);
          let p = off + 24, name = '', type = 0, mtime = 0, size = 0, alloc = 0, failed = false;
          if (common & ERROR) { failed = buf.readUInt32LE(p) !== 0; p += 4; }
          if (common & NAME) {
            const at = p + buf.readInt32LE(p), l = buf.readUInt32LE(p + 4);
            name = buf.toString('utf8', at, at + l - 1);
            p += 8;
          }
          if (common & TYPE) { type = buf.readUInt32LE(p); p += 4; }
          if (common & MTIME) { mtime = Math.max(0, Number(buf.readBigInt64LE(p))); p += 16; }
          if (file & TOTAL) { size = Number(buf.readBigInt64LE(p)); p += 8; }
          if (file & ALLOC) { alloc = Number(buf.readBigInt64LE(p)); p += 8; }
          if (name && !failed) {
            const kind = type === 2 ? DIR : type === 5 ? LINK : FILE;
            sink(name, kind, kind === FILE ? size : 0, kind === FILE ? alloc : 0, mtime);
          }
          off += len;
        }
      }
    } finally { close(fd); }
  };
}

// Compare against Node on a directory that is certain to exist: this one.
export function agrees(lister, dir = import.meta.dirname) {
  const read = (l) => { const m = new Map(); if (l(dir, (n, k, s) => m.set(n, k + ':' + s))) return null; return m; };
  const a = read(lister), b = read(fsLister);
  return !!a && !!b && a.size === b.size && [...b].every(([n, v]) => a.get(n) === v);
}

let chosen;
export function getLister() {
  if (chosen) return chosen;
  chosen = { list: fsLister, native: false };
  const make = { win32: windowsLister, darwin: macLister }[process.platform];
  if (make && !process.env.CEKTEMP_PORTABLE) {   // set it to compare against the portable lister
    try {
      const list = make();
      // Inside app.asar the check directory is virtual; use the folder holding the executable instead.
      const dir = import.meta.dirname.includes('app.asar') ? path.dirname(process.execPath) : import.meta.dirname;
      if (agrees(list, dir)) chosen = { list, native: true };
    } catch { /* stay on the portable lister */ }
  }
  return chosen;
}
