// Walks one folder at a time and only adds up: how much of each kind, and the heaviest files. Nothing is kept by name but those.
import { parentPort, workerData } from 'node:worker_threads';
import { categoryOf } from '../shared/categories.js';
import { isLibrary } from './mac-guard.js';
import { DIR, FILE, getLister } from './listers.js';

const { sep, skip, stop } = workerData, halt = new Int32Array(stop), avoid = new Set(skip), { list } = getLister(), KEEP = 12;
const kindOf = (name) => { const dot = name.lastIndexOf('.'); return categoryOf(dot < 1 ? '' : name.slice(dot + 1).toLowerCase()); };
const under = (dir, name) => (dir.endsWith(sep) ? dir + name : dir + sep + name);

/** Adds up folders for a moment and gives back the ones it did not get to, so the others can share them. */
export function walk({ path: owner, stack, deep }) {
  const sum = { path: owner, size: 0, files: 0, kinds: Array(8).fill(0), big: [], left: [], blocked: 0 }, until = performance.now() + 40; let floor = 0;
  while (stack.length && !Atomics.load(halt, 0)) {
    const dir = stack.pop();
    if (dir !== owner && (avoid.has(dir.toLowerCase()) || isLibrary(dir.toLowerCase()))) { sum.blocked++; continue; }
    sum.blocked += list(dir, (name, kind, size, alloc) => {
      if (kind === DIR) { (deep ? stack : sum.left).push(under(dir, name)); return; } if (kind !== FILE) return;
      sum.size += alloc; sum.files++; sum.kinds[kindOf(name)] += alloc;
      if (alloc > floor) { sum.big.push({ path: under(dir, name), size: alloc }); if (sum.big.length > KEEP * 4) trim(); }
    });
    if (performance.now() > until) break;
  }
  function trim() { sum.big.sort((a, b) => b.size - a.size); if (sum.big.length > KEEP) { sum.big.length = KEEP; floor = sum.big.at(-1).size; } }
  trim(); sum.left.push(...stack); return sum;
}
parentPort.on('message', (m) => { if (!m) return parentPort.close(); parentPort.postMessage({ done: walk(m), deep: m.deep }); });
parentPort.postMessage({ ready: true });
