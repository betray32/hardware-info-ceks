// What fills a drive, at a glance: its kinds of file, its heaviest folders and its heaviest files.
// A small cousin of the scanner of CekSize+: it adds up as it goes and keeps no tree.
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { fullAccess, guarded } from './mac-guard.js';

const mac = process.platform === 'darwin';
/** Joins the sums of the parts into the picture of the whole. */
export function join(root, parts, sep = path.sep) {
  const tops = new Map(), all = { size: 0, files: 0, blocked: 0, kinds: Array(8).fill(0), big: [], folders: [] }, start = root.endsWith(sep) ? root : root + sep;
  for (const p of parts) {
    all.size += p.size; all.files += p.files; all.blocked += p.blocked; p.kinds.forEach((v, i) => { all.kinds[i] += v; }); all.big.push(...p.big);
    const name = p.path === root ? null : p.path.slice(start.length).split(sep)[0]; if (!name) continue;
    const top = tops.get(name) ?? { name, path: start + name, size: 0, files: 0, kinds: Array(8).fill(0), inside: [] }; tops.set(name, top);
    top.size += p.size; top.files += p.files; p.kinds.forEach((v, i) => { top.kinds[i] += v; }); if (p.path !== top.path && p.size) top.inside.push({ name: p.path.slice(top.path.length + 1), path: p.path, size: p.size });
  }
  all.folders = [...tops.values()].filter((x) => x.size).sort((a, b) => b.size - a.size).slice(0, 12).map((x) => ({ ...x, inside: x.inside.sort((a, b) => b.size - a.size).slice(0, 6) }));
  all.big = all.big.sort((a, b) => b.size - a.size).slice(0, 10); return all;
}
function add(parts, x, was) {
  if (!was) { parts.set(x.path, x); return; }
  was.size += x.size; was.files += x.files; was.blocked += x.blocked; x.kinds.forEach((v, i) => { was.kinds[i] += v; }); was.big = [...was.big, ...x.big].sort((a, b) => b.size - a.size).slice(0, 12);
}
/** One thread for a disk that spins, because its head can only be in one place; several for the rest. */
export function measure(root, { spins = false, signal, onProgress }) {
  const stop = new SharedArrayBuffer(4), halt = new Int32Array(stop), count = spins ? 1 : Math.max(2, Math.min(8, os.availableParallelism() >> 1)), began = performance.now();
  const skip = (mac ? [...(root === '/' ? ['/System/Volumes', '/Volumes', '/dev', '/private/var/vm'] : []), ...(fullAccess() ? [] : guarded())] : []).map((s) => s.toLowerCase());
  return new Promise((settle, fail) => {
    const queue = [{ path: root, stack: [root], deep: false }], idle = [], workers = [], parts = new Map(); let busy = 0, seen = 0, over = false, told = 0;
    const end = (error) => { if (over) return; over = true; Atomics.store(halt, 0, 1); for (const w of workers) w.postMessage(null); if (error) fail(error); else settle({ ...join(root, [...parts.values()]), ms: Math.round(performance.now() - began) }); };
    const go = () => { if (signal?.aborted) return end(new Error('stopped')); while (idle.length && queue.length) { busy++; idle.pop().postMessage(queue.shift()); } if (!busy && !queue.length) end(); };
    signal?.addEventListener('abort', () => end(new Error('stopped')), { once: true });
    for (let i = 0; i < count; i++) {
      const w = new Worker(new URL('./space-worker.js', import.meta.url), { workerData: { sep: path.sep, skip, stop } }); workers.push(w);
      w.on('error', (e) => end(e)); w.on('message', (m) => {
        if (over) return;
        if (m.done) {
          const x = m.done, was = parts.get(x.path); busy--; seen += x.size; add(parts, x, was);
          // The first two levels are the ones that get a name. What is further down is shared among the threads that wait.
          if (!m.deep) for (const p of x.left) queue.push({ path: p, stack: [p], deep: x.path !== root });
          else if (x.left.length) { const each = Math.ceil(x.left.length / Math.max(1, Math.min(x.left.length, idle.length + 1))); for (let i = 0; i < x.left.length; i += each) queue.push({ path: x.path, stack: x.left.slice(i, i + each), deep: true }); }
        }
        if (performance.now() - told > 150) { told = performance.now(); onProgress?.(seen); }
        if (m.ready || m.done) { idle.push(w); go(); }
      });
    }
  });
}
