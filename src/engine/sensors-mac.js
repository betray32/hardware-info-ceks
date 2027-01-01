// The Mac's own sensors: chip temperature from the HID sensor hub (Apple silicon) and fans from the SMC.
import koffi from 'koffi';
import { totalmem } from 'node:os';
import { eachService, property } from './iokit.js';

const CF = koffi.load('/System/Library/Frameworks/CoreFoundation.framework/CoreFoundation');
const IO = koffi.load('/System/Library/Frameworks/IOKit.framework/IOKit');
const str = (() => { const make = CF.func('void *CFStringCreateWithCString(void *a, const char *s, uint32 e)'), all = new Map(); return (s) => { if (!all.has(s)) all.set(s, make(null, s, 0x08000100)); return all.get(s); }; })();
const release = CF.func('void CFRelease(void *o)');

// ---------- chip temperature ----------
let hid = null;
function openHid() {
  hid = { list: [] };
  try {
    const number = CF.func('void *CFNumberCreate(void *a, long type, int32 *v)'), dict = CF.func('void *CFDictionaryCreate(void *a, void **k, void **v, long n, void *kc, void *vc)');
    const match = dict(null, [str('PrimaryUsagePage'), str('PrimaryUsage')], [number(null, 3, [0xff00]), number(null, 3, [5])], 2, CF.symbol('kCFTypeDictionaryKeyCallBacks', 'void *'), CF.symbol('kCFTypeDictionaryValueCallBacks', 'void *'));
    const client = IO.func('void *IOHIDEventSystemClientCreate(void *a)')(null);
    IO.func('int IOHIDEventSystemClientSetMatching(void *c, void *m)')(client, match);
    const all = IO.func('void *IOHIDEventSystemClientCopyServices(void *c)')(client);
    if (!all) return;
    hid.event = IO.func('void *IOHIDServiceClientCopyEvent(void *s, int64 type, int32 o, int64 t)'); hid.value = IO.func('double IOHIDEventGetFloatValue(void *e, int32 f)');
    const prop = IO.func('void *IOHIDServiceClientCopyProperty(void *s, void *k)'), text = CF.func('bool CFStringGetCString(void *s, _Out_ uint8 *b, long n, uint32 e)');
    const count = Number(CF.func('long CFArrayGetCount(void *a)')(all)), at = CF.func('void *CFArrayGetValueAtIndex(void *a, long i)');
    for (let i = 0; i < count; i++) {
      const s = at(all, i), p = prop(s, str('Product')); if (!p) continue;
      const b = Buffer.alloc(128); text(p, b, 128, 0x08000100); release(p);
      hid.list.push({ s, name: b.toString('utf8', 0, b.indexOf(0)) });
    }
  } catch { hid.list = []; }
}
function chip() {
  if (!hid) openHid();
  let hottest = null;
  for (const { s, name } of hid.list) {
    if (!/tdie|SOC MTR|pACC|eACC/i.test(name)) continue;
    const e = hid.event(s, 15, 0, 0); if (!e) continue;
    const v = hid.value(e, 15 << 16); release(e);
    if (v > 5 && v < 130 && v > (hottest ?? 0)) hottest = v;
  }
  return hottest;
}

// ---------- fans ----------
let smc = null;
function openSmc() {
  smc = {};
  try {
    const port = [0], self = koffi.load('/usr/lib/libSystem.B.dylib').symbol('mach_task_self_', 'uint32');
    const service = IO.func('uint32 IOServiceGetMatchingService(uint32 p, void *m)')(0, IO.func('void *IOServiceMatching(const char *n)')('AppleSMC'));
    if (service && !IO.func('int IOServiceOpen(uint32 s, uint32 task, uint32 type, _Out_ uint32 *c)')(service, koffi.decode(self, 'uint32'), 0, port)) smc.port = port[0];
    smc.call = IO.func('int IOConnectCallStructMethod(uint32 c, uint32 sel, void *i, size_t il, _Out_ void *o, _Inout_ size_t *ol)');
  } catch { /* no fans to show */ }
}
function smcRead(key) {
  const ask = (fill) => { const i = Buffer.alloc(80), o = Buffer.alloc(80), n = [80]; i.writeUInt32LE(Buffer.from(key).readUInt32BE(0), 0); fill(i); return smc.call(smc.port, 2, i, 80, o, n) || o[40] ? null : o; };
  const info = ask((b) => { b[42] = 9; }); if (!info) return null;
  const size = info.readUInt32LE(28), type = Buffer.from([info[35], info[34], info[33], info[32]]).toString();
  const out = ask((b) => { b.writeUInt32LE(size, 28); b[42] = 5; }); if (!out) return null;
  return type === 'flt ' ? out.readFloatLE(48) : type === 'fpe2' ? out.readUInt16BE(48) / 4 : out.readUIntBE(48, Math.min(size, 4));
}
export function sensors() {
  if (!smc) openSmc();
  const out = { heat: [], fans: [], fanless: false }, temp = chip();
  try { eachService('IOAccelerator', (e) => { const v = property(e, 'PerformanceStatistics')?.['Device Utilization %']; if (v != null) out.load = Math.max(out.load ?? 0, Math.min(1, v / 100)); }); } catch { /* not told */ }
  if (temp != null) out.heat.push({ id: 'chip', name: '', kind: 'cpu', temp: Math.round(temp), limit: 100, limitKnown: false });
  if (smc.port) {
    const count = smcRead('FNum'); out.fanless = !count && smcRead('#KEY') > 0;   // the SMC answers, and knows of no fan
    for (let i = 0; i < (count ?? 0); i++) { const rpm = smcRead(`F${i}Ac`), max = smcRead(`F${i}Mx`); if (rpm != null) out.fans.push({ id: 'fan' + i, of: 'mac', name: count > 1 ? `Fan #${i + 1}` : '', count: 1, rpm: Math.round(rpm), percent: max ? Math.min(100, Math.round(rpm / max * 100)) : null }); }
  }
  return out;
}
export const links = () => [], facts = () => [];
/** The graphics part of the chip, as the system itself counts it. */
export function live() {
  const out = [];
  try { eachService('IOAccelerator', (e) => { const p = property(e, 'PerformanceStatistics'); if (!p) return; const part = (k) => (p[k] == null ? null : Math.min(1, p[k] / 100));
    out.push({ id: 'gpu' + out.length, name: '', load: part('Device Utilization %'), render: part('Renderer Utilization %'), tiler: part('Tiler Utilization %'), memory: p['In use system memory'] ? { used: p['In use system memory'], total: totalmem(), shared: true } : null }); }); } catch { /* not told */ }
  return out;
}
