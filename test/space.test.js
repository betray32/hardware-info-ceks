import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { join, measure } from '../src/engine/space.js';
import { categoryOf, CATEGORIES } from '../src/shared/categories.js';

const kinds = (o = {}) => CATEGORIES.map((c) => o[c] ?? 0);
test('the parts of a drive add up to the whole', () => {
  const r = join('C:\\', [{ path: 'C:\\', size: 5, files: 1, blocked: 0, kinds: kinds({ other: 5 }), big: [{ path: 'C:\\a', size: 5 }] }, { path: 'C:\\Games', size: 10, files: 1, blocked: 0, kinds: kinds({ apps: 10 }), big: [] }, { path: 'C:\\Games\\One', size: 70, files: 3, blocked: 1, kinds: kinds({ video: 70 }), big: [{ path: 'C:\\Games\\One\\x.mp4', size: 60 }] }], '\\');
  assert.equal(r.size, 85); assert.equal(r.files, 5); assert.equal(r.blocked, 1); assert.equal(r.folders.length, 1); assert.equal(r.folders[0].size, 80);
  assert.deepEqual(r.folders[0].inside, [{ name: 'One', path: 'C:\\Games\\One', size: 70 }]); assert.equal(r.big[0].path, 'C:\\Games\\One\\x.mp4'); assert.equal(r.kinds.reduce((a, b) => a + b, 0), r.size);
});
test('a look at a real folder counts every file once, however deep, and can be stopped', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cek-'));
  try {
    let n = 0; for (let a = 0; a < 6; a++) for (let b = 0; b < 5; b++) { const d = path.join(root, `a${a}`, `b${b}`, 'c', 'd'); fs.mkdirSync(d, { recursive: true }); for (const p of ['.', '..', '../..']) { fs.writeFileSync(path.join(d, p, `f${n}.mp4`), Buffer.alloc(9000)); n++; } }
    for (const spins of [true, false]) { const r = await measure(root, { spins }); assert.equal(r.files, n); assert.equal(r.folders.length, 6); assert.equal(r.kinds[categoryOf('mp4')], r.size); assert.equal(r.folders.reduce((s, x) => s + x.size, 0), r.size); }
    const stop = new AbortController(), going = measure(root, { signal: stop.signal }); stop.abort(); await assert.rejects(going, /stopped/);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
test('the speed test gives results on both kinds of drive and leaves nothing behind', async () => {
  const { speedTest } = await import('../src/engine/bench.js'), root = process.platform === 'win32' ? path.parse(os.tmpdir()).root : '/System/Volumes/Data', left = () => fs.readdirSync(os.tmpdir()).filter((n) => n.startsWith('cektemp-speed-test-')).length, before = left();
  for (const spins of [true, false]) { const r = await speedTest(root, { size: 32 * 2 ** 20, seconds: .4, spins }); assert.ok(r.read > 0 && r.write > 0 && r.random > 0); }
  assert.ok(left() <= before);
});
