// Any graphics card, whatever its maker, read from Windows itself: the same figures the Task Manager shows.
import koffi from 'koffi';
import { builtIn } from '../shared/graphics.js';

const ADAPTER = 0, SEGMENT = 3, NODE = 5;   // what the statistics are asked about
const SIZES = 3, NAMES = 8, TYPE = 15, ENGINE = 25, NOW = 62, CAPS = 63;   // what is asked of a card
const DECODE = 2, ENCODE = 3;   // engines that only do video
let cards = null, gdi = null, opened = 0;

function load() {
  const lib = koffi.load('gdi32.dll'), f = (name) => lib.func(`int D3DKMT${name}(_Inout_ void *q)`);
  return { info: f('QueryAdapterInfo'), stats: f('QueryStatistics'), all: f('EnumAdapters2'), close: f('CloseAdapter') };
}
/** Asks one thing about a card. Null when its driver does not answer it. */
function ask(handle, type, size, first = 0) {
  const data = Buffer.alloc(size), q = Buffer.alloc(24); data.writeUInt32LE(first, 0);
  q.writeUInt32LE(handle, 0); q.writeUInt32LE(type, 4); q.writeBigUInt64LE(koffi.address(data), 8); q.writeUInt32LE(size, 16);
  return gdi.info(q) === 0 ? data : null;
}
/** The counters of a card, of one of its engines or of one of its memories. The answer starts at byte 24. */
function count(card, type, id = 0) {
  const b = Buffer.alloc(808); b.writeUInt32LE(type, 0); card.luid.copy(b, 4); b.writeUInt32LE(id, 800);
  return gdi.stats(b) === 0 ? b.subarray(24) : null;
}
const drop = (handle) => { const b = Buffer.alloc(4); b.writeUInt32LE(handle, 0); gdi.close(b); };

function open() {
  for (const c of cards ?? []) drop(c.handle);
  cards = []; opened = performance.now();
  try {
    gdi ??= load();
    const list = Buffer.alloc(20 * 32), q = Buffer.alloc(16); q.writeUInt32LE(32, 0); q.writeBigUInt64LE(koffi.address(list), 8); if (gdi.all(q)) return;
    for (let i = 0; i < q.readUInt32LE(0); i++) {
      const at = i * 20, card = { handle: list.readUInt32LE(at), luid: Buffer.from(list.subarray(at + 4, at + 12)), last: null, share: null };
      const type = ask(card.handle, TYPE, 4)?.readUInt32LE(0) ?? 0, names = ask(card.handle, NAMES, 2080), all = count(card, ADAPTER);
      if (!(type & 1) || type & 4 || !names || !all) { drop(card.handle); continue; }   // it has to draw, and not be made of software
      const s = names.toString('utf16le', 0, 520), sizes = ask(card.handle, SIZES, 24), caps = ask(card.handle, CAPS, 40);
      Object.assign(card, { name: s.slice(0, s.indexOf('\0')).replace(/\((R|TM|C)\)/gi, '').replace(/\s+/g, ' ').trim(), segments: Math.min(64, all.readUInt32LE(0)), own: sizes ? Number(sizes.readBigUInt64LE(0)) : 0, shared: sizes ? Number(sizes.readBigUInt64LE(16)) : 0, fanMax: caps?.readUInt32LE(24) ?? 0, limit: (caps?.readUInt32LE(28) ?? 0) / 10 });
      card.engines = Array.from({ length: Math.min(64, all.readUInt32LE(4)) }, (_, n) => ask(card.handle, ENGINE, 78, n)?.readUInt32LE(4) ?? 0);
      cards.push(card);
    }
    cards.sort((a, b) => builtIn(a.name) - builtIn(b.name));   // the card people mean goes first
  } catch { /* an older Windows */ }
}

/** Turns what the driver said into what the app shows. Zero is how a driver says that it does not know. */
export function describe({ name, engines, share, own, shared, used, usedShared, temp, rpm, fanMax, power, memHz, limit }) {
  const most = (kind) => (share && engines.includes(kind) ? Math.max(...share.filter((_, n) => engines[n] === kind)) : null), inside = own < 2 ** 30;   // it borrows the memory of the computer
  const total = inside ? own + shared : own, hot = temp > 0 && temp < 130 ? temp : null;
  return {
    name, load: share ? Math.max(0, ...share) : null, decode: most(DECODE), encode: most(ENCODE), memory: total ? { used: Math.min(total, inside ? used + usedShared : used), total, shared: inside } : null,
    temp: hot, limit: limit > 50 && limit < 120 ? limit : null, rpm: rpm > 0 || fanMax > 0 ? rpm : null, fan: fanMax > 0 ? Math.min(100, Math.round(rpm / fanMax * 100)) : null, powerPart: power > 0 && power <= 200 ? power / 100 : null, memClock: memHz > 0 ? Math.round(memHz / 1e6) : null,
  };
}
/** Everything about each card right now. `skip` leaves out the ones that are already read in more detail. */
export function read(skip = () => false) {
  const now = performance.now(); if (!cards) open();
  const out = []; let gone = false;
  for (const c of cards) {
    if (skip(c.name)) continue;
    const time = c.engines.map((_, n) => { const b = count(c, NODE, n); return b ? Number(b.readBigInt64LE(0)) : null; }), was = c.last;
    if (time.length && time.every((v) => v == null)) { gone = true; continue; }   // unplugged, or its driver started again
    // Two pages can ask at almost the same time: an instant is too short to measure.
    if (!was || now - was.at > 400) { c.share = was ? time.map((v, n) => (v == null || was.time[n] == null ? 0 : Math.min(1, Math.max(0, (v - was.time[n]) / 1e4 / (now - was.at))))) : null; c.last = { at: now, time }; }
    let used = 0, usedShared = 0;
    for (let i = 0; i < c.segments; i++) { const b = count(c, SEGMENT, i); if (!b) continue; const n = Number(b.readBigUInt64LE(16)); if (b.readUInt32LE(40)) usedShared += n; else used += n; }
    const p = ask(c.handle, NOW, 64);
    out.push(describe({ ...c, used, usedShared, temp: p ? p.readUInt32LE(56) / 10 : 0, rpm: p?.readUInt32LE(48) ?? 0, power: p ? p.readUInt32LE(52) / 10 : 0, memHz: p ? Number(p.readBigUInt64LE(8)) : 0 }));
  }
  if (gone && now - opened > 5000) open();
  return out;
}
