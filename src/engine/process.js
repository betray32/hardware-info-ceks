// Runs apart from the window, so a slow drive can never freeze it.
import { rates } from './smart.js';
import { speedTest } from './bench.js';
import { busy, each, memory } from './load.js';

const mac = process.platform === 'darwin';
const sys = mac ? await import('./mac.js') : await import('./win.js');
let chips = null;   // loaded after the first reading, so the drives show up sooner
const EVERY = { temp: 5000, health: 60000, list: 10000, space: 60000 };
const known = new Map();   // id -> { disk, last, temp, health, volumes, asleep, hot }
const due = { temp: 0, health: 0, list: 0, space: 0 };
let extra = { heat: [], fans: [], fanless: false }, load = { cpu: null, memory: null };
const extraHot = new Map();
let watching = false;   // the performance page is open: it wants the processor and the graphics card every second
let port = null, pace = 1000, timer = null, test = null;

const late = (what, now) => { if (now < due[what]) return false; due[what] = now + EVERY[what] - 50; return true; };
const safe = (fn, otherwise) => { try { return fn(); } catch { return otherwise; } };

function refreshList() {
  const seen = sys.list(), ids = new Set(seen.map((d) => d.id));
  for (const id of known.keys()) if (!ids.has(id)) known.delete(id);
  let fresh = false;
  for (const disk of seen) {
    const was = known.get(disk.id);
    if (was && was.disk.name === disk.name && was.disk.size === disk.size) continue;
    known.set(disk.id, { disk, last: null, temp: null, health: null, volumes: [], asleep: false, missed: 0, hot: 0, alerted: false }); fresh = true;
  }
  if (fresh) due.temp = due.health = due.space = 0;
}
let measuring = false;
async function refreshSpace() {
  if (measuring) return; measuring = true;
  try {
    const all = [...known.values()], map = await sys.volumes(new Set(all.filter((s) => s.asleep).map((s) => s.disk.number)));
    for (const s of all) if (!s.asleep) s.volumes = map[s.disk.number] ?? [];
  } catch { /* next time */ } finally { measuring = false; }
}
async function readChips() {
  try { chips ??= mac ? await import('./sensors-mac.js') : await import('./sensors-win.js'); extra = chips.sensors(); } catch { extra = { heat: [], fans: [], fanless: false }; }
  for (const h of extra.heat) { if (!extraHot.has(h.id)) extraHot.set(h.id, { hot: 0, alerted: false }); const s = extraHot.get(h.id); s.disk = h; s.temp = h.temp; watchHeat(s); }
}
function watchHeat(s) {
  if (s.temp == null) return;
  s.hot = s.temp >= s.disk.limit ? s.hot + 1 : 0;
  if (s.hot >= 2 && !s.alerted) { s.alerted = true; process.parentPort.postMessage({ hot: { name: s.disk.name, temp: s.temp, limit: s.disk.limit } }); }
  if (s.temp < s.disk.limit - 5) s.alerted = false;
}

function tick() {
  const now = Date.now();
  if (late('list', now)) safe(refreshList);
  const all = sys.allCounters ? safe(sys.allCounters, new Map()) : null;
  const temps = late('temp', now), healths = late('health', now);
  const disks = [...known.values()].map((s) => {
    const c = all ? all.get(s.disk.id) : safe(() => sys.counters(s.disk), null);
    const perf = c && s.last ? rates(s.last, c) : null;
    if (c) { s.asleep = c.asleep; s.last = c; }
    if (temps) { const v = s.asleep ? null : safe(() => sys.temperature(s.disk), null); s.missed = v == null ? s.missed + 1 : 0; if (v != null || s.asleep || s.missed > 3) { s.temp = v; watchHeat(s); } }   // one reading that fails says nothing
    if (healths) { const h = safe(() => sys.health(s.disk), null); if (h != null) s.health = h; }
    return { ...s.disk, temp: s.temp, asleep: s.asleep, health: s.health, volumes: s.volumes, perf };
  });
  if (late('space', now)) refreshSpace();
  if (temps) load = { cpu: safe(busy, null) ?? load.cpu, memory: safe(memory, null) };
  const live = watching && pace === 1000 ? { cores: safe(each, null), memory: safe(memory, null), gpus: safe(() => chips?.live() ?? [], []) } : null;
  port?.postMessage({ type: 'sample', at: now, pace, disks, live, ...extra, load: { ...load, gpu: extra.load ?? null } });
  if (temps) readChips();
}
function beat() { clearTimeout(timer); const start = performance.now(); safe(tick); timer = setTimeout(beat, Math.max(100, pace - (performance.now() - start))); }

async function runTest({ id, root }) {
  const s = known.get(id);
  if (test) return;
  if (!s?.volumes.some((v) => v.root === root)) return port?.postMessage({ type: 'speed', id, error: 'failed' });
  test = new AbortController();
  const say = (m) => port?.postMessage({ type: 'speed', id, ...m });
  try { say({ result: await speedTest(root, { spins: s.disk.kind === 'hdd', signal: test.signal, onProgress: (progress) => say({ progress }) }) }); }
  catch (e) { say({ error: ['space', 'readonly', 'stopped'].includes(e.message) ? e.message : 'failed' }); }
  finally { test = null; due.space = 0; }
}

let looking = null;
/** Looks at what fills a drive. It only reads, and it can be stopped at any moment. */
async function runSpace({ id, root }) {
  const s = known.get(id); if (looking || !s?.volumes.some((v) => v.root === root)) return;
  looking = new AbortController(); const say = (m) => port?.postMessage({ type: 'space', id, root, ...m });
  try { const { measure } = await import('./space.js'); say({ result: await measure(root, { spins: s.disk.kind === 'hdd', signal: looking.signal, onProgress: (seen) => say({ seen }) }) }); }
  catch (e) { say({ error: e.message === 'stopped' ? 'stopped' : 'failed' }); } finally { looking = null; }
}
async function answer({ ask, id, data }) {
  if (ask === 'quit') { test?.abort(); looking?.abort(); for (let i = 0; test && i < 40; i++) await new Promise((r) => setTimeout(r, 50)); return process.exit(0); }
  if (ask === 'awake') { for (const s of known.values()) s.last = null; for (const k in due) due[k] = 0; return; }
  try {
    let value;
    if (ask === 'hardware') { value = await (await import('./hardware.js')).hardware(); chips ??= mac ? await import('./sensors-mac.js') : await import('./sensors-win.js'); value.links = safe(() => chips.links(), []); value.cards = safe(() => chips.facts(), []); }
    if (ask === 'devices') value = mac ? null : (await import('./devices-win.js')).devices();
    if (ask === 'latest') value = await (await import('./latest.js')).latest(data);
    process.parentPort.postMessage({ reply: { id, value } });
  } catch { process.parentPort.postMessage({ reply: { id, error: true } }); }
}

process.parentPort.on('message', (e) => {
  if (e.data?.ask) return answer(e.data);
  port = e.ports[0];
  port.on('message', ({ data }) => {
    if (data.type === 'pace') { const next = data.slow ? 5000 : 1000; if (next !== pace) { pace = next; beat(); } }
    if (data.type === 'watch') { if (data.on && !watching) safe(each, null); watching = data.on === true; }
    if (data.type === 'speed') runTest(data);
    if (data.type === 'stop') test?.abort();
    if (data.type === 'space') runSpace(data);
    if (data.type === 'space-stop') looking?.abort();
  });
  port.start(); beat();
});
