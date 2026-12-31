// How much of the processor and of the memory is in use, from what the system counts anyway.
import os from 'node:os';

let last = null, mac = null;
/** Share of the time that the cores were busy since the previous call, from 0 to 1. */
export function busy(cores = os.cpus()) {
  let idle = 0, all = 0; for (const { times } of cores) { idle += times.idle; for (const k in times) all += times[k]; }
  const was = last; last = { idle, all };
  return was && all > was.all ? Math.min(1, Math.max(0, 1 - (idle - was.idle) / (all - was.all))) : null;
}
/** macOS fills spare memory with files it can drop at once. Those pages are not really in use. */
async function openMac() {
  const { default: koffi } = await import('koffi'), call = koffi.load('/usr/lib/libSystem.B.dylib').func('int sysctlbyname(const char *n, _Out_ uint32 *v, _Inout_ size_t *l, void *p, size_t z)');
  const read = (n) => { const v = [0]; if (call(n, v, [4], null, 0)) throw new Error(n); return v[0]; };
  const page = read('vm.pagesize'); return () => (read('vm.page_free_count') + read('vm.page_purgeable_count') + read('vm.page_pageable_external_count')) * page;
}
if (process.platform === 'darwin') try { mac = await openMac(); mac(); } catch { mac = null; }
/** The same, for each core and as often as the page that shows them asks. */
let before = null;
export function each(cores = os.cpus()) {
  const now = cores.map(({ times }) => ({ idle: times.idle, all: Object.values(times).reduce((a, b) => a + b, 0) })), was = before; before = now;
  return was?.length === now.length ? now.map((c, i) => (c.all > was[i].all ? Math.min(1, Math.max(0, 1 - (c.idle - was[i].idle) / (c.all - was[i].all))) : 0)) : null;
}
export const memory = () => Math.min(1, Math.max(0, 1 - (mac ? mac() : os.freemem()) / os.totalmem()));
