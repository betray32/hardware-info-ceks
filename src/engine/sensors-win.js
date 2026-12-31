// NVIDIA cards answer temperature and fan speed through their driver's own library. Windows gives ordinary
// programs no reading of the processor's temperature or of the fans plugged into the board.
import koffi from 'koffi';
import path from 'node:path';

let cards = null, api = null;
function open() {
  cards = [];
  try {
    const lib = koffi.load(path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'nvml.dll'));
    const num = (n) => lib.func(`int ${n}(void *d, _Out_ uint32 *v)`);
    if (lib.func('int nvmlInit_v2()')()) return;
    api = {
      heat: lib.func('int nvmlDeviceGetTemperature(void *d, int sensor, _Out_ uint32 *v)'), edge: lib.func('int nvmlDeviceGetTemperatureThreshold(void *d, int kind, _Out_ uint32 *v)'),
      fan: num('nvmlDeviceGetFanSpeed'), load: num('nvmlDeviceGetUtilizationRates'), pcieBoard: num('nvmlDeviceGetMaxPcieLinkGeneration'),
    };
    try { api.pcieCard = num('nvmlDeviceGetGpuMaxPcieLinkGeneration'); api.fans = num('nvmlDeviceGetNumFans'); } catch { /* old driver */ }
    const at = lib.func('int nvmlDeviceGetHandleByIndex_v2(uint32 i, _Out_ void **d)'), named = lib.func('int nvmlDeviceGetName(void *d, _Out_ uint8 *b, uint32 n)'), count = [0];
    lib.func('int nvmlDeviceGetCount_v2(_Out_ uint32 *n)')(count);
    for (let i = 0; i < count[0]; i++) {
      const d = [null], b = Buffer.alloc(96); if (at(i, d)) continue;
      named(d[0], b, 96); cards.push({ handle: d[0], id: 'gpu' + i, name: b.toString('latin1', 0, b.indexOf(0)) });
    }
  } catch { /* no NVIDIA driver */ }
}
const get = (fn, ...args) => { const v = [0, 0]; return fn && fn(...args, v) === 0 ? v[0] : null; };

const share = (percent) => (percent == null ? null : Math.min(1, percent / 100));

export function sensors() {
  if (!cards) open();
  const out = { heat: [], fans: [], fanless: false };
  for (const c of cards) {
    const temp = get(api.heat, c.handle, 0), limit = get(api.edge, c.handle, 3) ?? get(api.edge, c.handle, 1);
    if (temp) out.heat.push({ id: c.id, name: c.name, kind: 'gpu', temp, limit: limit > 50 && limit < 120 ? limit : 88, limitKnown: limit > 50 && limit < 120, load: share(get(api.load, c.handle)) });
    const speed = get(api.fan, c.handle);
    if (speed != null) out.fans.push({ id: c.id + 'fan', of: 'gpu', count: get(api.fans, c.handle) ?? 1, percent: Math.min(100, speed), rpm: null });
  }
  return out;
}
/** Which generation of PCI Express the card could use, and which one it gets. */
export function links() {
  if (!cards) open();
  return cards.map((c) => ({ name: c.name, card: get(api.pcieCard, c.handle), board: get(api.pcieBoard, c.handle) }));
}
