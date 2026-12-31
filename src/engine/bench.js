// The speed test: writes a temporary file and reads it back without the system's cache, then removes it.
import fs from 'node:fs/promises';
import { constants, rmSync } from 'node:fs';
import { randomFillSync } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import koffi from 'koffi';

const MB = 1024 * 1024, PAGE = 4096;
export const SIZE = 512 * MB, SPARE = 2048 * MB;
const DIRECT = 0x02000000;   // libuv turns it into FILE_FLAG_NO_BUFFERING on Windows
const PREFIX = 'cektemp-speed-test-';

/** Memory that starts on a page boundary, which reading without cache requires. */
function aligned(size) {
  const raw = Buffer.allocUnsafeSlow(size + PAGE), off = Number(koffi.address(raw) % BigInt(PAGE));
  return raw.subarray(off ? PAGE - off : 0).subarray(0, size);
}
let fcntl;
function uncached(handle) {
  if (process.platform !== 'darwin') return;
  fcntl ??= koffi.load('/usr/lib/libSystem.B.dylib').func('int fcntl(int fd, int cmd, ...)');
  fcntl(handle.fd, 48, 'int', 1);   // F_NOCACHE
}

/** Removes what a test left behind if the computer went off in the middle of it. */
async function sweep(dir) {
  for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) if (e.isDirectory() && /^cektemp-speed-test-\w{6}$/.test(e.name)) await fs.rm(path.join(dir, e.name), { recursive: true, force: true }).catch(() => {});
}
/** The first folder on that volume where a file can be made. */
async function place(root) {
  const same = (dir) => (process.platform === 'win32' ? path.parse(dir).root.toLowerCase() === root.toLowerCase() : root === '/System/Volumes/Data');
  for (const dir of [...(same(os.tmpdir()) ? [os.tmpdir()] : []), root]) {
    await sweep(dir);
    try { return await fs.mkdtemp(path.join(dir, PREFIX)); } catch { /* not writable: try the next */ }
  }
  throw new Error('readonly');
}

export async function speedTest(root, { onProgress = () => {}, signal, size = SIZE, seconds = 5, spins = false } = {}) {
  const s = await fs.statfs(root);
  if (s.bavail * s.bsize < size + SPARE) throw new Error('space');
  const dir = await place(root), file = path.join(dir, 'data.tmp');
  const cleanUp = () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } };
  process.once('exit', cleanUp);
  const direct = process.platform === 'win32' ? DIRECT : 0;
  const check = () => { if (signal?.aborted) throw new Error('stopped'); };
  // Several requests at a time, like a real copy. A hard drive gets one, larger and in order: they reach it out of order
  // otherwise, and its head jumping between them reads four times slower than the drive can. Stops at the end of the file or when time is up.
  const pass = async (name, lanes, block, limit, work) => {
    const start = performance.now(); let next = 0, done = 0, last = 0;
    await Promise.all(Array.from({ length: lanes }, async (_, lane) => {
      while (next < limit && performance.now() - start < seconds * 1000) {
        check(); const i = next++;
        const n = await work(i, lane); if (n !== block) throw new Error('short');
        done += block;
        const now = performance.now();
        if (now - last > 100) { last = now; onProgress({ phase: name, part: Math.min(1, Math.max(done / (limit * block), (now - start) / (seconds * 1000))), speed: done / (now - start) * 1000 }); }
      }
    }));
    return { bytes: done, speed: done / (performance.now() - start) * 1000 };
  };
  const using = async (flags, fn) => { const h = await fs.open(file, flags); try { uncached(h); return await fn(h); } finally { await h.close(); } };
  try {
    const lanes = spins ? 1 : 4, BLOCK = spins ? 4 * MB : MB, blocks = Array.from({ length: lanes }, () => randomFillSync(aligned(BLOCK)));
    const write = await using(constants.O_CREAT | constants.O_RDWR | direct, async (h) => {
      const start = performance.now();
      const r = await pass('write', lanes, BLOCK, size / BLOCK, async (i, l) => (await h.write(blocks[l], 0, BLOCK, i * BLOCK)).bytesWritten);
      await h.sync();   // counts what the drive still had pending
      return { bytes: r.bytes, speed: r.bytes / (performance.now() - start) * 1000 };
    });
    const written = Math.floor(write.bytes / BLOCK);
    const read = await using(constants.O_RDONLY | direct, (h) => pass('read', lanes, BLOCK, written, async (i, l) => (await h.read(blocks[l], 0, BLOCK, i * BLOCK)).bytesRead));
    const small = aligned(PAGE), spots = written * BLOCK / PAGE;
    const random = await using(constants.O_RDONLY | direct, (h) => pass('random', 1, PAGE, 200000, async () => (await h.read(small, 0, PAGE, Math.floor(Math.random() * spots) * PAGE)).bytesRead));
    return { read: read.speed, write: write.speed, random: random.speed / PAGE, at: Date.now() };
  } finally {
    process.off('exit', cleanUp);
    await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}
