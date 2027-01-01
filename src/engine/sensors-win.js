// NVIDIA cards answer in full detail through their driver's own library. Any other card is read from Windows, which
// gives ordinary programs no reading of the processor's temperature or of the fans plugged into the board.
import koffi from 'koffi';
import path from 'node:path';
import { read } from './gpu-win.js';

let cards = null, api = null;
function open() {
  cards = []; if (process.env.CEKTEMP_GPU === 'windows') return;   // to try, on an NVIDIA card, what the others get
  try {
    const lib = koffi.load(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'nvml.dll'));
    const num = (n) => lib.func(`int ${n}(void *d, _Out_ uint32 *v)`);
    if (lib.func('int nvmlInit_v2()')()) return;
    api = {
      heat: lib.func('int nvmlDeviceGetTemperature(void *d, int sensor, _Out_ uint32 *v)'), edge: lib.func('int nvmlDeviceGetTemperatureThreshold(void *d, int kind, _Out_ uint32 *v)'),
      fan: num('nvmlDeviceGetFanSpeed'), load: num('nvmlDeviceGetUtilizationRates'), pcieBoard: num('nvmlDeviceGetMaxPcieLinkGeneration'),
    };
    const extra = { memory: 'nvmlDeviceGetMemoryInfo(void *d, _Out_ void *b)', clock: 'nvmlDeviceGetClockInfo(void *d, int kind, _Out_ void *b)', clockMax: 'nvmlDeviceGetMaxClockInfo(void *d, int kind, _Out_ void *b)', power: 'nvmlDeviceGetPowerUsage(void *d, _Out_ void *b)', powerMax: 'nvmlDeviceGetEnforcedPowerLimit(void *d, _Out_ void *b)', gen: 'nvmlDeviceGetCurrPcieLinkGeneration(void *d, _Out_ void *b)', width: 'nvmlDeviceGetCurrPcieLinkWidth(void *d, _Out_ void *b)', widthMax: 'nvmlDeviceGetMaxPcieLinkWidth(void *d, _Out_ void *b)', cores: 'nvmlDeviceGetNumGpuCores(void *d, _Out_ void *b)', bus: 'nvmlDeviceGetMemoryBusWidth(void *d, _Out_ void *b)', why: 'nvmlDeviceGetCurrentClocksThrottleReasons(void *d, _Out_ void *b)' };
    for (const [k, f] of Object.entries(extra)) try { api[k] = lib.func('int ' + f); } catch { /* old driver */ }
    for (const [k, f] of [['encode', 'nvmlDeviceGetEncoderUtilization'], ['decode', 'nvmlDeviceGetDecoderUtilization']]) try { api[k] = lib.func(`int ${f}(void *d, _Out_ void *b, _Out_ uint32 *every)`); } catch { /* old driver */ }
    try { api.vbios = lib.func('int nvmlDeviceGetVbiosVersion(void *d, _Out_ void *b, uint32 n)'); } catch { /* old driver */ }
    try { api.pcieCard = num('nvmlDeviceGetGpuMaxPcieLinkGeneration'); api.fans = num('nvmlDeviceGetNumFans'); } catch { /* old driver */ }
    try { api.eachFan = lib.func('int nvmlDeviceGetFanSpeed_v2(void *d, uint32 fan, _Out_ uint32 *v)'); api.turns = lib.func('int nvmlDeviceGetFanSpeedRPM(void *d, _Inout_ void *b)'); } catch { /* old driver */ }
    const at = lib.func('int nvmlDeviceGetHandleByIndex_v2(uint32 i, _Out_ void **d)'), named = lib.func('int nvmlDeviceGetName(void *d, _Out_ uint8 *b, uint32 n)'), count = [0];
    lib.func('int nvmlDeviceGetCount_v2(_Out_ uint32 *n)')(count);
    for (let i = 0; i < count[0]; i++) {
      const d = [null], b = Buffer.alloc(96); if (at(i, d)) continue;
      named(d[0], b, 96); cards.push({ handle: d[0], id: 'gpu' + i, name: b.toString('latin1', 0, b.indexOf(0)) });
    }
  } catch { /* no NVIDIA driver */ }
}
const two = [0, 0], two2 = [0];
const get = (fn, ...args) => { const v = [0, 0]; return fn && fn(...args, v) === 0 ? v[0] : null; };

/** The cards that NVIDIA's library does not know, numbered after the ones it does. */
const others = () => { try { return read((name) => cards.some((c) => c.name === name)).map((g, i) => ({ id: 'gpu' + (cards.length + i), ...g })); } catch { return []; } };

const share = (percent) => (percent == null ? null : Math.min(1, percent / 100));

/** Each fan of a card. An old driver gives one speed for all of them. */
function fansOf({ handle, id }) {
  const count = Math.min(8, get(api.fans, handle) ?? 1), all = [], about = Buffer.alloc(12);
  for (let i = 0; i < count; i++) {
    const percent = get(api.eachFan, handle, i); if (percent == null) break;
    about.writeUInt32LE((1 << 24) | 12, 0); about.writeUInt32LE(i, 4); about.writeUInt32LE(0, 8);   // the version of what is asked, and which fan
    all.push({ id: `${id}fan${i || ''}`, of: 'gpu', at: i + 1, count, percent: Math.min(100, percent), rpm: api.turns && api.turns(handle, about) === 0 ? about.readUInt32LE(8) : null });
  }
  if (all.length) return all;
  const speed = get(api.fan, handle); return speed == null ? [] : [{ id: id + 'fan', of: 'gpu', count, percent: Math.min(100, speed), rpm: null }];
}

const raw = Buffer.alloc(64);
const word = (fn, ...args) => (fn && fn(...args, raw) === 0 ? raw.readUInt32LE(0) : null);
/** Everything about each card right now, for the page that watches it. */
export function live() {
  if (!cards) open();
  return [...cards.map((c) => {
    const d = c.handle, busy = api.load && api.load(d, two) === 0 ? two : null, mem = api.memory && api.memory(d, raw) === 0 ? { total: Number(raw.readBigUInt64LE(0)), used: Number(raw.readBigUInt64LE(16)) } : null, watts = (v) => (v == null ? null : v / 1000);
    const code = (fn) => (fn && fn(d, raw, two2) === 0 ? raw.readUInt32LE(0) / 100 : null);
    return { id: c.id, name: c.name, load: busy ? busy[0] / 100 : null, traffic: busy ? busy[1] / 100 : null, memory: mem, clock: word(api.clock, d, 0), clockMax: word(api.clockMax, d, 0), memClock: word(api.clock, d, 2), memClockMax: word(api.clockMax, d, 2), power: watts(word(api.power, d)), powerMax: watts(word(api.powerMax, d)), temp: get(api.heat, d, 0), fan: get(api.fan, d), gen: word(api.gen, d), width: word(api.width, d), encode: code(api.encode), decode: code(api.decode), why: api.why && api.why(d, raw) === 0 ? Number(raw.readBigUInt64LE(0)) : null };
  }), ...others()];
}
/** What never changes about each card. */
export function facts() {
  if (!cards) open();
  return cards.map((c) => { const b = Buffer.alloc(32), ok = api.vbios?.(c.handle, b, 32) === 0; return { name: c.name, cores: word(api.cores, c.handle), bus: word(api.bus, c.handle), clockMax: word(api.clockMax, c.handle, 0), powerMax: (word(api.powerMax, c.handle) ?? 0) / 1000 || null, width: word(api.widthMax, c.handle), vbios: ok ? b.toString('latin1', 0, b.indexOf(0)) : '' }; });
}

export function sensors() {
  if (!cards) open();
  const out = { heat: [], fans: [], fanless: false, gpus: [] };
  for (const c of cards) {
    out.gpus.push({ id: c.id, name: c.name, load: share(get(api.load, c.handle)) });
    const temp = get(api.heat, c.handle, 0), limit = get(api.edge, c.handle, 3) ?? get(api.edge, c.handle, 1);
    if (temp) out.heat.push({ id: c.id, name: c.name, kind: 'gpu', temp, limit: limit > 50 && limit < 120 ? limit : 88, limitKnown: limit > 50 && limit < 120, load: share(get(api.load, c.handle)) });
    out.fans.push(...fansOf(c));
  }
  for (const g of others()) {
    out.gpus.push({ id: g.id, name: g.name, load: g.load });
    if (g.temp) out.heat.push({ id: g.id, name: g.name, kind: 'gpu', temp: Math.round(g.temp), limit: g.limit ?? 95, limitKnown: !!g.limit, load: g.load });
    if (g.rpm != null) out.fans.push({ id: g.id + 'fan', of: 'gpu', count: 1, percent: g.fan, rpm: g.rpm });
  }
  if (!out.heat.length) out.load = out.gpus[0]?.load ?? undefined;   // no thermometer: how busy it is still counts
  return out;
}
/** Which generation of PCI Express the card could use, and which one it gets. */
export function links() {
  if (!cards) open();
  return cards.map((c) => ({ name: c.name, card: get(api.pcieCard, c.handle), board: get(api.pcieBoard, c.handle) }));
}
