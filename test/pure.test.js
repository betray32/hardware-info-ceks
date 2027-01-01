import test from 'node:test';
import { builtIn } from '../src/shared/graphics.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { analyze, newer } from '../src/shared/analyze.js';
import { SECTIONS, scaleFor, sources, toggled } from '../src/shared/sections.js';
import { fromMac, fromWindows, nvidiaVersion, ratedSpeed } from '../src/engine/hardware.js';
import { parseMacUpdates, parseNvidia } from '../src/engine/latest.js';
import { parseAta, parseNvme, rates } from '../src/engine/smart.js';
import { Settings } from '../src/main/settings.js';
import { LANGS, language } from '../src/ui/i18n.js';
import { keyOf, tell, untold } from '../src/shared/notices.js';
import { match } from '../src/ui/keys.js';

const disk = (o = {}) => ({ id: 'd', name: 'Disk', kind: 'ssd', bus: 'NVMe', volumes: [], health: null, temp: 40, limit: 80, ...o });
const ids = (r) => r.found.map((x) => x.id);
const windows = (o = {}) => fromWindows({ system: [{ Manufacturer: 'Micro-Star International Co., Ltd.', Model: 'MS-7B' }], board: [{ Manufacturer: 'Micro-Star International Co., Ltd.', Product: 'B450' }], cpu: [{ Name: 'AMD Ryzen 7 5700X 8-Core Processor' }], memory: [{ Manufacturer: 'A-DATA Technology', PartNumber: 'AX4U320016G16A', Capacity: 2 ** 34, ConfiguredClockSpeed: 2667, SMBIOSMemoryType: 26 }], slots: [{ MemoryDevices: 4 }], gpu: [{ name: 'NVIDIA GeForce RTX 4060', driver: '32.0.16.1714', pnp: 'PCI\\X', date: '2026-01-01' }], ...o });

test('NVMe health page', () => {
  const b = Buffer.alloc(512); b.writeUInt16LE(313, 1); b[3] = 100; b[4] = 10; b[5] = 3; b.writeBigUInt64LE(2n, 32);
  assert.deepEqual([parseNvme(b).temp, parseNvme(b).state, parseNvme(b).read], [40, 'good', 1024000]);
  b[0] = 2; assert.equal(parseNvme(b).state, 'good', 'the heat warning alone is not a failure');
  b[0] = 4; assert.equal(parseNvme(b).state, 'bad'); assert.equal(parseNvme(Buffer.alloc(5)), null);
});
test('ATA attributes', () => {
  const b = Buffer.alloc(512); [[194, 38], [9, 1000], [197, 0]].forEach(([id, v], i) => { b[2 + i * 12] = id; b.writeUInt32LE(v, 7 + i * 12); });
  assert.deepEqual([parseAta(b).temp, parseAta(b).hours, parseAta(b).state, parseAta(b, true).state], [38, 1000, 'good', 'bad']);
  b.writeUInt32LE(3, 7 + 24); assert.equal(parseAta(b).state, 'watch'); assert.equal(parseAta(Buffer.alloc(512)), null);
});
test('speeds between two readings', () => {
  const a = { at: 0, read: 0, written: 0, ops: 0, busy: 0, idle: 0 }, r = rates(a, { at: 1000, read: 1e6, written: 0, ops: 10, busy: 20, idle: 900 });
  assert.equal(r.r, 1e6); assert.equal(r.latency, 2); assert.ok(Math.abs(r.active - .1) < 1e-9);
  assert.equal(rates({ ...a, read: 5 }, { ...a, at: 10 }), null, 'a reconnected drive starts over'); assert.equal(rates(a, a), null);
});
test('versions', () => {
  assert.equal(nvidiaVersion('32.0.16.1714'), '617.14'); assert.equal(nvidiaVersion('32.0.16.714'), '607.14'); assert.equal(nvidiaVersion('27.21.14.6089'), '460.89'); assert.equal(nvidiaVersion('x'), null);
  assert.ok(newer('621.47', '617.14')); assert.ok(!newer('617.14', '617.14')); assert.ok(newer('10.0', '9.9'));
});
test('memory speed read from the part number', () => {
  assert.equal(ratedSpeed('AX4U320016G16A', 'DDR4'), 3200); assert.equal(ratedSpeed('CMK32GX4M2E3200C16', 'DDR4'), 3200); assert.equal(ratedSpeed('M378A1K43CB2', 'DDR4'), null); assert.equal(ratedSpeed('', 'DDR4'), null);
});
test('Windows inventory', () => {
  const w = windows(); assert.equal(w.board.maker, 'MSI'); assert.equal(w.cpu.name, 'AMD Ryzen 7 5700X'); assert.equal(w.memory.fixed, false); assert.equal(w.gpus[0].driver, '617.14');
  assert.equal(windows({ memory: [{ Capacity: 2 ** 33, SMBIOSMemoryType: 35 }] }).memory.fixed, true, 'soldered memory cannot grow'); assert.ok(fromWindows({}));
});
test('Mac inventory with nothing in it claims nothing', () => { const m = fromMac({}); assert.equal(m.os.protection, null); assert.ok(!ids(analyze({ hw: m })).includes('sip')); });
test('updates', () => {
  const text = '* Label: a\n\tTitle: Safari, Version: 26.6.1, Size: 1KiB\n* Label: b\n\tTitle: macOS Sonoma 14.8.11, Version: 14.8.11, Size: 1KiB\n* Label: c\n\tTitle: macOS Tahoe 26.3, Version: 26.3, Size: 1KiB';
  assert.deepEqual(parseMacUpdates(text, '14.8.10').map((u) => [u.title, u.major]), [['Safari 26.6.1', false], ['macOS Sonoma 14.8.11', false], ['macOS Tahoe 26.3', true]]);
  const answer = { IDS: [{ downloadInfo: { Version: '621.47', series: [{ products: [{ productName: 'GeForce%20RTX%204060' }] }], DetailsURL: 'https://evil.example/' } }] };
  assert.equal(parseNvidia(answer, 'NVIDIA GeForce RTX 4060').version, '621.47'); assert.equal(parseNvidia(answer, 'NVIDIA GeForce RTX 4060').url, 'https://www.nvidia.com/drivers/'); assert.equal(parseNvidia(answer, 'Quadro P400'), null); assert.equal(parseNvidia({}, 'x'), null);
});
test('the report', () => {
  const r = analyze({ disks: [disk({ temp: 85 })], hw: windows(), latest: { updates: [], gpu: { version: '621.47' } } });
  assert.equal(r.found[0].id, 'tooHot'); for (const id of ['ramSlow', 'ramSingle', 'gpuDriver']) assert.ok(ids(r).includes(id), id);
  assert.equal(r.found.find((x) => x.id === 'gpuDriver').action, 'gpu-driver:nvidia');
  assert.ok(!ids(analyze({ disks: [disk({ external: true, volumes: [{ name: 'E:', root: 'E:\\', total: 8e9, free: 0 }] })] })).includes('spaceCritical'), 'a full USB stick is no emergency');
  assert.ok(analyze({}).care.length >= 2, 'there is always something to suggest');
});
test('both languages say the same things', () => {
  assert.deepEqual(Object.keys(LANGS.en).sort(), Object.keys(LANGS.es).sort());
  for (const k in LANGS.en) assert.equal(typeof LANGS.en[k], typeof LANGS.es[k], k);
  const all = { name: 'A', used: 95, count: 2, years: 6, free: 1e9, read: 1e8, low: 5e8, temp: 90, limit: 80, kind: 'ssd', gain: 20, rated: 3200, speed: 2667, slots: 4, total: 2 ** 33, last: '2', have: '1', months: 14, card: 5, board: 3, hz: 60, max: 144, size: '1 × 1', version: '1', names: 'x', health: 70, days: 20 };
  for (const code of ['en', 'es']) { const L = language(code, false); for (const k in LANGS.en) if (k.startsWith('f_')) assert.doesNotMatch(L.finding({ id: k.slice(2), data: all }).join(' '), /undefined|NaN|null|\[object/, k); }
});
test('sections of the temperature page', () => {
  const heat = [{ id: 'gpu0', kind: 'gpu', name: 'G', temp: 50, limit: 88, load: .4 }], got = sources({ disks: [disk()], heat, load: { cpu: .2, memory: .5, gpu: null } });
  assert.deepEqual(got.map((x) => [x.section, x.temp, x.load]), [['disks', 40, undefined], ['cpu', null, .2], ['memory', null, .5], ['gpu', 50, .4]]);
  assert.equal(sources({}).length, 2, 'no graphics card is invented');
  assert.deepEqual(toggled(['gpu'], 'cpu'), ['cpu', 'gpu']); const one = ['gpu']; assert.equal(toggled(one, 'gpu'), one, 'the last one stays');
});
test('settings survive a damaged file and refuse nonsense', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cek-')), f = path.join(dir, 's.json');
  try {
    fs.writeFileSync(f, '{"lang":"es","show":[],"top":"yes","hw":{"cpu":{},"memory":{},"gpus":[]}}'); const s = new Settings(f);
    assert.deepEqual([s.all.lang, s.all.show, s.all.top, s.all.hw], ['es', SECTIONS, false, null]);
    s.save({ show: ['gpu', 'gpu'] }); assert.deepEqual(s.all.show, SECTIONS); s.save({ show: ['gpu'], top: true, hw: windows() }); const again = new Settings(f).all; assert.deepEqual([again.show, again.top, again.hw.board.maker], [['gpu'], true, 'MSI']);
    fs.writeFileSync(f, '{broken'); assert.equal(new Settings(f).all.lang, 'auto');
  } finally { fs.rmSync(dir, { recursive: true }); }
});
test('shortcuts', async () => {
  const { KEYS, written } = await import('../src/ui/keys.js'), key = (key, code, o = {}) => match({ key, code, ...o });
  assert.deepEqual([key('1', 'Digit1').arg, key('¡', 'Digit1', { altKey: true }).arg, key('!', 'Digit1', { shiftKey: true }).id, key('4', 'Numpad4').arg], ['disks', 'temperature', 'only', 'gpu']);
  assert.equal(key('W', 'KeyW').id, 'move', 'with caps lock on'); assert.equal(key('ц', 'KeyW').id, 'move', 'on another alphabet'); assert.equal(key('F1', 'F1').id, 'map');
  for (const e of [['r', 'KeyR', { ctrlKey: true }], ['r', 'KeyR', { metaKey: true }], ['®', 'KeyR', { altKey: true }], ['F4', 'F4', { altKey: true }], ['9', 'Digit9'], ['Enter', 'Enter']]) assert.equal(key(...e), null, e[0]);
  assert.equal(new Set(KEYS.map((k) => written(k, false))).size, KEYS.length, 'no key does two things');
  for (const code of ['en', 'es']) for (const k of KEYS) assert.ok(('k_' + k.id) in LANGS[code] && ('kg_' + k.group) in LANGS[code], k.id);
});
test('settings hold when the drive refuses to save them', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cektemp-')), file = path.join(dir, 'settings.json'), warn = console.warn; console.warn = () => {};
  try { const s = new Settings(file); fs.mkdirSync(path.join(file, 'x'), { recursive: true }); assert.equal(s.save({ units: 'f' }).units, 'f'); } finally { console.warn = warn; fs.rmSync(dir, { recursive: true, force: true }); }
});
test('the number pad without Num Lock is not a shortcut', () => {
  const press = (key) => match({ code: 'Numpad1', key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false });
  assert.equal(press('End'), null); assert.equal(press('1').id, 'section');
});
test('a notice says each thing once, and only when it lasts', () => {
  const now = 1e12, worn = { id: 'warm', level: 'watch', data: { name: 'D', temp: 52 } }, grew = (count) => ({ id: 'diskErrors', level: 'bad', data: { name: 'D', count } }), k = new Set([worn, grew(1), grew(2)].map(keyOf));
  assert.equal(untold([worn], {}, new Set(), now).length, 0, 'one reading is not enough');
  assert.equal(untold([worn], {}, k, now).length, 1);
  const told = tell({}, [worn, grew(1)], now);
  assert.equal(untold([{ ...worn, data: { name: 'D', temp: 55 } }, grew(1)], told, k, now + 3600e3).length, 0, 'other figures, same thing');
  assert.equal(untold([grew(2)], told, k, now + 3600e3).length, 1, 'more damage is news');
  assert.equal(untold([worn], told, k, now + 8 * 864e5).length, 1, 'a week later it is said again');
  assert.equal(untold([worn], told, k, now - 864e5).length, 1, 'a clock set back does not silence it');
  assert.deepEqual(tell(told, [], now + 40 * 864e5), {});
});
test('everything grows with a big window', () => {
  assert.deepEqual([[400, 300], [1260, 820], [1440, 900], [1920, 1080], [2560, 1440], [3440, 1440], [3840, 2160], [7680, 4320]].map(([w, h]) => scaleFor(w, h)), [1, 1, 1, 1.25, 1.65, 1.65, 2.5, 2.5]);
  assert.equal(match({ key: 'F11', code: 'F11' }).id, 'full');
});

test('a graphics card is told from graphics inside the processor', () => {
  for (const n of ['AMD Radeon RX Vega 56', 'AMD Radeon RX Vega 64', 'Radeon RX 580 Series', 'AMD Radeon VII', 'AMD Radeon RX 7600M XT', 'AMD Radeon Pro WX 3200', 'Intel(R) Arc(TM) A770 Graphics', 'Intel(R) Arc(TM) B580 Graphics', 'Intel(R) Arc(TM) Pro B50 Graphics', 'NVIDIA GeForce GTX 1050']) assert.equal(builtIn(n), false, n);
  for (const n of ['Intel(R) Arc(TM) Graphics', 'Intel(R) Arc(TM) 140V GPU (16GB)', 'Intel(R) UHD Graphics 770', 'Intel(R) Iris(R) Xe Graphics', 'Intel(R) Graphics', 'AMD Radeon(TM) Graphics', 'AMD Radeon(TM) R7 Graphics', 'AMD Radeon(TM) Vega 8 Graphics', 'AMD Radeon(TM) RX Vega 11 Graphics', 'AMD Radeon 780M Graphics', 'AMD Radeon(TM) 890M', 'Microsoft Basic Display Adapter', 'Apple M4 Pro']) assert.equal(builtIn(n), true, n);
});
test('a card read from Windows shows what its driver knows, and nothing it does not', { skip: process.platform !== 'win32' }, async () => {
  const { describe } = await import('../src/engine/gpu-win.js'), GB = 2 ** 30;
  const amd = describe({ name: 'AMD Radeon RX 7800 XT', engines: [1, 2, 3, 6], share: [.4, .1, .7, .2], own: 16 * GB, shared: 16 * GB, used: 3 * GB, usedShared: GB, temp: 61.2, rpm: 900, fanMax: 3000, power: 55, memHz: 2425e6, limit: 110 });
  assert.deepEqual(amd, { name: 'AMD Radeon RX 7800 XT', load: .7, decode: .1, encode: .7, memory: { used: 3 * GB, total: 16 * GB, shared: false }, temp: 61.2, limit: 110, rpm: 900, fan: 30, powerPart: .55, memClock: 2425 });
  const inside = describe({ name: 'Intel UHD Graphics 770', engines: [1], share: null, own: GB / 8, shared: 8 * GB, used: 0, usedShared: GB, temp: 0, rpm: 0, fanMax: 0, power: 0, memHz: 0, limit: 0 });
  assert.deepEqual(inside, { name: 'Intel UHD Graphics 770', load: null, decode: null, encode: null, memory: { used: GB, total: 8.125 * GB, shared: true }, temp: null, limit: null, rpm: null, fan: null, powerPart: null, memClock: null });
});

test('A phone that lends its camera to a Mac is not listed as part of it', () => {
  const m = fromMac({ SPCameraDataType: [{ _name: 'FaceTime HD Camera', 'spcamera_model-id': 'FaceTime HD Camera' }, { _name: 'A phone Camera', 'spcamera_model-id': 'iPhone17,5' }] });
  assert.ok(JSON.stringify(m).includes('FaceTime HD Camera')); assert.ok(!JSON.stringify(m).includes('A phone Camera'));
});

test('the names of the fans are kept, and a bad one never replaces them', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cek-')), f = path.join(dir, 's.json');
  try {
    const s = new Settings(f); s.save({ fanNames: { '/lpc/0/fan/1': 'Procesador' } });
    for (const bad of [[], { a: '' }, { a: '  ' }, { a: 'x'.repeat(31) }, { a: 3 }, null]) s.save({ fanNames: bad });
    assert.deepEqual(new Settings(f).all.fanNames, { '/lpc/0/fan/1': 'Procesador' });
    s.save({ fanNames: {} }); assert.deepEqual(new Settings(f).all.fanNames, {});
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
