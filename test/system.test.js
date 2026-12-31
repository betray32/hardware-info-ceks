// Runs against this computer: it reads, and writes only its own temporary files.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { registerHooks } from 'node:module';
import { busy, memory } from '../src/engine/load.js';
import { mapVolumes } from '../src/engine/mac-volumes.js';

registerHooks({ resolve: (s, c, next) => (s === 'electron' ? { url: 'data:text/javascript,export const shell = {}, app = { getAppPath: () => "." };', shortCircuit: true } : next(s, c)) });
const { target } = await import('../src/main/links.js'), { parseLine } = await import('../src/main/reader.js');

test('links are chosen by name, never by address', () => {
  const hw = { gpus: [{ vendor: 'intel' }, { vendor: 'nvidia' }], board: { maker: 'MSI' } };
  assert.match(target('gpu-driver:nvidia', { hw }), /nvidia/); assert.match(target('board-support', { hw }), /msi/);
  for (const bad of ['https://example.com', 'gpu-driver:constructor', 'gpu-driver', '']) assert.equal(target(bad, { hw }), null, bad);
});
test('lines from the sensor reader are checked', () => {
  const r = parseLine('{"cpu":61.5,"name":"R7","chip":"N","memory":[{"id":"/m/0","name":"A","temp":44},{"id":"","temp":3}],"fans":[{"id":"f","name":"Fan #1","rpm":900},{"id":"g","rpm":"9"}]}');
  assert.equal(r.cpu, 61.5); assert.equal(r.memory.length, 1); assert.equal(r.fans.length, 1);
  assert.deepEqual(parseLine('{"cpu":null,"fans":[]}').memory, [], 'the reader of an older version'); for (const bad of ['', '[]', '{"fans":1}', 'x']) assert.equal(parseLine(bad), null);
});
test('processor and memory in use', () => {
  const core = (idle, user) => [{ times: { idle, user } }];
  busy(core(0, 0)); assert.equal(busy(core(75, 25)), .25); assert.ok(memory() > 0 && memory() < 1);
});
test('Mac volumes land on their drive', () => {
  const p = { AllDisksAndPartitions: [{ DeviceIdentifier: 'disk0', Partitions: [{ DeviceIdentifier: 'disk0s2' }] }, { DeviceIdentifier: 'disk3', APFSPhysicalStores: [{ DeviceIdentifier: 'disk0s2' }], APFSVolumes: [{ VolumeName: 'Macintosh HD', MountPoint: '/' }, { VolumeName: 'Data', MountPoint: '/System/Volumes/Data' }] }, { DeviceIdentifier: 'disk4', Partitions: [{ DeviceIdentifier: 'disk4s1', VolumeName: 'USB', MountPoint: '/Volumes/USB' }] }] };
  assert.deepEqual(mapVolumes(p), { disk0: [{ name: 'Macintosh HD', root: '/System/Volumes/Data' }], disk4: [{ name: 'USB', root: '/Volumes/USB' }] });
});
test('the speed test cleans up, also after being stopped or cut short', { skip: !['win32', 'darwin'].includes(process.platform) }, async () => {
  const { speedTest } = await import('../src/engine/bench.js'), left = () => fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('cektemp-speed-test-'));
  const old = fs.mkdtempSync(path.join(os.tmpdir(), 'cektemp-speed-test-')); fs.writeFileSync(path.join(old, 'data.tmp'), 'x');
  const root = process.platform === 'win32' ? path.parse(os.tmpdir()).root : '/System/Volumes/Data', size = 16 * 2 ** 20;
  for (const spins of [false, true]) { const r = await speedTest(root, { size, seconds: .5, spins }); assert.ok(r.read > 0 && r.write > 0 && r.random > 0); } assert.deepEqual(left(), []);
  const stop = new AbortController(); await assert.rejects(speedTest(root, { size, seconds: .5, signal: stop.signal, onProgress: () => stop.abort() }), /stopped/); assert.deepEqual(left(), []);
});
