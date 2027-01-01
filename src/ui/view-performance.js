import { h, icon, put } from './dom.js';
import { Chart } from './chart.js';
import { S, chipName, motion, save, send, spinner, startSpeed, stopSpeed } from './app.js';
import { heatLevel, speedKey, usualSpeed } from '../shared/analyze.js';
import { band } from './parts.js';
import { donut } from './temp-modes.js';
import { tableButton } from './table.js';
import { spacePanel } from './space.js';

const TEST = 512 * 1024 * 1024, base = (s) => (s ?? '').toLowerCase().replace(/^nvidia |^amd /, '');
/** The graphics cards: the ones that answer with live figures, and the ones that are only known by name. */
export function cards() {
  const live = S.live?.gpus?.length ? S.live.gpus : S.gpus ?? [], named = S.hw?.gpus ?? [];
  if (S.mac) return named.slice(0, 1).map((g) => ({ id: 'gpu0', name: g.name }));
  return [...live.map((x) => ({ id: x.id, name: x.name })), ...named.filter((g) => !live.some((x) => base(x.name) === base(g.name))).map((g, i) => ({ id: 'gpu' + (live.length + i), name: g.name }))];
}
/** What can be opened on this page, by group. */
const groups = () => {
  const ssd = S.disks.filter((d) => d.kind === 'ssd'), hdd = S.disks.filter((d) => d.kind !== 'ssd');
  return [['g_chips', [...cards().map((x) => ({ ...x, kind: 'gpu', hue: 'gpu', label: S.L.t('s_gpu') })), { id: 'cpu', kind: 'cpu', hue: 'cpu', label: S.L.t('s_cpu'), name: chipName({}) }, { id: 'memory', kind: 'memory', hue: 'memory', label: S.L.t('s_memory'), name: S.hw ? `${S.L.f.memory(S.hw.memory.total)} ${S.hw.memory.modules[0]?.type ?? ''}`.trim() : S.L.t('memory') }]],
    ['g_ssd', ssd.map((d) => ({ id: d.id, kind: 'ssd', hue: 'disks', name: d.name, disk: d }))], ['g_hdd', hdd.map((d) => ({ id: d.id, kind: 'hdd', hue: 'blue', name: d.name, disk: d }))], ['g_all', S.disks.length > 1 ? [{ id: 'compare', kind: 'compare', hue: 'sun', label: S.L.t('compare'), name: S.L.t('drives', S.disks.length) }] : []]].filter(([, list]) => list.length);
};

export function performanceView() {
  const { t, f } = S.L, all = groups(), every = all.flatMap(([, l]) => l), rows = new Map(), detail = h('div', { class: 'detail' });
  if (!every.some((x) => x.id === S.drive)) S.drive = S.disks[0]?.id ?? every[0].id;
  const list = h('div', { class: 'drives', role: 'radiogroup', 'aria-label': t('performance') });
  for (const [name, items] of all) {
    list.append(h('h2', { class: 'group', text: t(name) }));
    for (const x of items) {
      const speed = h('strong'), level = h('i'), where = h('b');
      const b = h('button', { role: 'radio', 'data-id': x.id, 'data-hue': x.hue, class: x.kind, onclick: () => pick(x.id) }, icon(x.kind), h('div', { class: 'who' }, where, h('span', { text: x.name, title: x.name })), speed, x.disk && band(x.disk) ? h('span', { class: 'tag' + (x.disk.bus === 'NVMe' && !x.disk.external ? ' m2' : ''), text: band(x.disk) }) : null, h('div', { class: 'pulse' }, level));
      rows.set(x.id, { b, speed, level, where, x }); list.append(b);
    }
  }
  list.addEventListener('keydown', (e) => { const ids = [...rows.keys()], i = ids.indexOf(S.drive), d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); pick(ids[(i + d + ids.length) % ids.length]); rows.get(S.drive).b.focus(); } });
  let page = null;
  function pick(id) { if (id === S.drive) return; S.drive = id; S.driveChosen = true; build(); update(false); document.getElementById('view').scrollTop = 0; if (motion()) detail.animate({ opacity: [.2, 1], transform: ['translateX(10px)', 'none'] }, { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  function build() {
    page?.destroy(); const x = rows.get(S.drive).x; detail.dataset.hue = x.hue;
    page = x.disk ? drivePage(x.id) : x.kind === 'gpu' ? gpuPage(x) : x.kind === 'cpu' ? cpuPage(x) : x.kind === 'memory' ? memoryPage(x) : comparePage(pick);
    detail.replaceChildren(...page.el); for (const [id, { b }] of rows) { b.setAttribute('aria-checked', String(id === S.drive)); b.tabIndex = id === S.drive ? 0 : -1; }
  }
  function update(slide) {
    for (const [id, r] of rows) {
      const d = S.disks.find((y) => y.id === id); let part = 0;
      if (d) { const sum = d.perf ? d.perf.r + d.perf.w : 0; put(r.where, d.volumes.map((v) => [v.name, v.label].filter(Boolean).join(' ')).join(', ') || t(d.kind)); put(r.speed, d.asleep ? t('asleep') : sum < 1000 ? t('idle') : f.speed(sum)); part = sum < 1000 ? 0 : Math.max(.02, Math.min(1, Math.sqrt(sum / (d.kind === 'hdd' ? 2.5e8 : 3e9)))); }
      else { put(r.where, r.x.label); const v = r.x.kind === 'cpu' ? cpuNow() : r.x.kind === 'memory' ? S.live?.memory ?? S.load.memory : r.x.kind === 'gpu' ? gpuNow(id)?.load ?? S.gpus?.find((g) => g.id === id)?.load ?? (S.live ? null : S.load.gpu) : null; put(r.speed, v == null ? '' : `${Math.round(v * 100)}%`); part = v ?? 0; }
      r.level.style.transform = `scaleX(${part})`;
    }
    page.update(slide);
  }
  const move = (dx, dy) => { const ids = [...rows.keys()], to = ids[ids.indexOf(S.drive) + (dy || dx)]; if (to) { pick(to); rows.get(to).b.scrollIntoView({ block: 'nearest' }); } };
  send({ type: 'watch', on: true }); build();
  return { el: h('div', { class: 'performance' }, list, detail), update, speed: () => page.speed?.(), space: () => page.space?.(), move, test: () => detail.querySelector('.bench button:not(:disabled)')?.click(), destroy() { page.destroy(); send({ type: 'watch', on: false }); } };
}
const cpuNow = () => (S.live?.cores?.length ? S.live.cores.reduce((a, b) => a + b, 0) / S.live.cores.length : S.load.cpu);
const gpuNow = (id) => S.live?.gpus?.find((x) => x.id === id);

// ---------- pieces every page shares ----------
/** A chart whose time can be chosen: one, two or ten minutes. */
function flow({ series, past, label, format, range = null, min = 1, heads, table }) {
  const { t } = S.L, holder = h('div', { class: 'chart-holder' }), spans = h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t('span') }); let chart = null;
  const make = () => { chart?.destroy(); chart = new Chart({ series, seconds: S.settings.span, step: 1, min, range, format, label }); chart.ago = (s) => t('ago', s); holder.replaceChildren(chart.el); chart.set(past()); spans.replaceChildren(...[60, 120, 600].map((n) => h('button', { role: 'radio', 'aria-checked': String(n === S.settings.span), text: `${n / 60} min`, title: t('minutes', n / 60), onclick: async () => { if (n === S.settings.span) return; await save({ span: n }); make(); } }))); };
  make(); return { el: h('section', { class: 'panel flow' }, h('header', {}, heads, h('span', { class: 'gap' }), spans, tableButton(table)), holder), set: (slide) => chart.set(past(), slide && motion() && S.pace === 1000), destroy: () => chart.destroy() };
}
const now = (cls, label, color) => { const v = h('strong'); return { v, el: h('div', { class: 'now ' + cls }, h('i', { style: `background:var(${color})` }), h('span', { text: label }), v) }; };
/** Named figures that are only shown when there is something to say. */
function figures(list) {
  const cells = list.map(([label, fn]) => { const v = h('strong'); return { v, fn, el: h('div', {}, h('dt', { text: label }), h('dd', {}, v)) }; });
  return { el: h('dl', { class: 'figures' }, cells.map((c) => c.el)), update() { for (const c of cells) { const v = c.fn(); c.el.hidden = v == null; if (v != null) put(c.v, v); } } };
}
/** A test that runs in the app itself: starts, shows how it goes and keeps the last result and the best one. */
function bench({ key, title, about, run, view, picture = null }) {
  const { t, f } = S.L, el = h('section', { class: 'panel bench' }); let busy = null, problem = null;
  const show = () => {
    const last = S.settings.scores[key], head = h('header', {}, h('h2', { text: title }));
    if (busy) return el.replaceChildren(head, ...(busy.canvas ? [busy.canvas] : []), h('div', { class: 'running' }, busy.canvas ? null : spinner(56), h('div', {}, busy.phase, busy.value), h('div', { class: 'meter' }, busy.fill)), h('button', { class: 'plain outlined', text: t('stop'), onclick: () => { busy.stop(); busy = null; show(); } }));
    el.replaceChildren(head, ...[problem && h('p', { class: 'problem', role: 'alert' }, icon('watch'), t(problem)), last ? h('div', { class: 'results' }, view(last.values)) : null, h('p', { class: 'quiet', text: last ? t('tested', f.when(last.at)) : about }), h('button', { class: last ? 'plain outlined' : 'primary', text: t(last ? 'speedAgain' : 'testStart'), onclick: start })].filter(Boolean));
  };
  async function start() {
    problem = null; let stopped = false; const mine = busy = { phase: h('span', { text: t('preparing') }), value: h('strong'), fill: h('i'), canvas: picture?.(), work: [], stop() { stopped = true; for (const w of this.work) w.terminate(); } }; show();
    const go = (data, move = [], said = null) => new Promise((done, fail) => { const w = new Worker('/crunch.js'); mine.work.push(w); w.onerror = () => fail(new Error('worker')); w.onmessage = ({ data: m }) => { if (m.error) { w.terminate(); fail(new Error(m.error)); } else if (m.result != null) { w.terminate(); done(m.result); } else said?.(m); }; w.postMessage(data, move); });
    const say = (phase, value, part) => { if (phase) put(mine.phase, phase); if (value != null) put(mine.value, value); if (part != null) mine.fill.style.transform = `scaleX(${part})`; };
    try { const values = await run({ go, say, canvas: mine.canvas, best: S.settings.scores[key]?.values }); if (stopped) return; busy = null; await save({ scores: { ...S.settings.scores, [key]: { at: Date.now(), values } } }); }
    catch { if (stopped) return; mine.stop(); busy = null; problem = 'testFailed'; }
    if (el.isConnected) show();
  }
  show(); return { el, destroy: () => { busy?.stop(); busy = null; } };
}
const bar = (name, text, part, color) => h('div', { class: 'result' }, h('span', { text: name }), h('strong', { text }), part == null ? null : h('div', { class: 'meter' }, h('i', { style: `width:${Math.min(100, part * 100)}%;${color ? `background:var(${color})` : ''}` })));
/** Prefers the readings of every second; until there are some, the ones kept every five. */
const history = (id, slow) => { const a = S.history.get('l' + id) ?? [], b = S.history.get('u' + slow) ?? [], from = a[0]?.at ?? Infinity; return b.length ? [...b.filter((p) => p.at < from - 1000), ...a] : a; };
const share = (v) => `${Math.round(v)}%`;

// ---------- graphics card ----------
let drawer = null;
/** The card that this window draws with, which is the only one that the test can measure. Null when there is no doubt. */
function tested() {
  const all = cards(); if (all.length < 2) return null;
  if (drawer == null) try { const gl = new OffscreenCanvas(1, 1).getContext('webgl2', { powerPreference: 'high-performance' }), e = gl.getExtension('WEBGL_debug_renderer_info'); drawer = gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER).replace(/\((R|TM)\)/g, '').toLowerCase(); gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { drawer = ''; }
  return all.find((c) => drawer.includes(base(c.name))) ?? all[0];
}
function gpuPage(x) {
  const { t, f } = S.L, facts = (S.hw?.cards ?? []).find((c) => base(c.name) === base(x.name)), read = () => gpuNow(x.id), has = !!read() || S.mac, load = now('', t('inUse'), '--h-gpu'), mem = now('', t('vram'), '--h-memory'), past = () => history(x.id, x.id);
  const chart = has || S.live == null ? flow({ series: [{ key: 'v', name: t('inUse'), color: '--h-gpu' }, { key: 'm', name: t('vram'), color: '--h-memory' }], past, range: () => [0, 100], format: share, label: `${t('inUse')}, ${x.name}`, heads: [load.el, mem.el], table: () => ({ title: x.name, head: [t('time'), t('inUse'), t('vram')], rows: past().map((p) => [f.clock(p.at), share(p.v), p.m == null ? '–' : share(p.m)]) }) }) : null;
  const mhz = (v) => (v == null ? null : `${f.n(v)} MHz`), rows = figures([[t('temperature'), () => (read()?.temp ? f.temp(read().temp) : null)], [t('powerNow'), () => (read()?.power != null ? `${f.n(Math.round(read().power))} W` : read()?.powerPart != null ? t('ofLimit', share(read().powerPart * 100)) : null)], [t('coreSpeed'), () => mhz(read()?.clock)], [t('memorySpeed'), () => mhz(read()?.memClock)], [t('fans'), () => { const g = read(); return g?.fan == null && g?.rpm == null ? null : g.fan ? `${g.fan}%` : g.rpm ? t('rpm', f.n(g.rpm)) : t('stopped'); }], [t('slotNow'), () => (read()?.gen ? `PCIe ${read().gen}.0 x${read().width}` : null)], [t('render'), () => (read()?.render == null ? null : share(read().render * 100))], [t('tiler'), () => (read()?.tiler == null ? null : share(read().tiler * 100))]]);
  const rings = { load: donut('gpu', t('inUse')), memory: donut('memory', t('vram')), power: donut('sun', t('powerNow')), video: donut('sky', t('videoNow')) }, say = h('p', { class: 'quiet' });
  const points = (v) => f.n(Math.round(v / 1e8));
  const test = bench({ key: 'gpu', title: t('gpuTest'), about: t('gpuTestAbout'), picture: () => h('canvas', { width: 1280, height: 720, class: 'show' }), async run({ go, say: tell, canvas, best }) { tell(t('drawing')); const off = canvas.transferControlToOffscreen(), v = await go({ kind: 'pictures', canvas: off, ms: 7000 }, [off], (m) => tell(null, points(m.now), m.part)); return [v, Math.max(v, best?.[1] ?? 0)]; }, view: ([v, best]) => [h('div', { class: 'score' }, h('strong', { text: points(v) }), h('span', { text: t('points') })), bar(t('versusBest'), `${Math.round(v / best * 100)}%`, v / best, '--h-gpu')] });
  const by = tested(), other = by && by.id !== x.id ? h('section', { class: 'panel bench' }, h('header', {}, h('h2', { text: t('gpuTest') })), h('p', { class: 'quiet', text: t('gpuTestOther', by.name) })) : null;
  return { el: [h('header', { class: 'page-head' }, h('h1', { text: x.name || t('graphics') }), facts?.cores ? h('span', { class: 'tag', text: `${f.n(facts.cores)} ${t('cores').toLowerCase()}` }) : null, facts?.bus ? h('span', { class: 'tag', text: `${facts.bus} bits` }) : null), chart ? h('div', { class: 'stack' }, chart.el, rows.el) : h('p', { class: 'panel quiet', text: t('gpuQuiet') }), h('div', { class: 'pair' }, h('section', { class: 'panel gauges' }, h('header', {}, h('h2', { text: t('rightNow') })), h('div', { class: 'donuts' }, Object.values(rings).map((r) => r.el)), say), other ?? test.el)], update(slide) {
    const g = read(), use = g?.load ?? (S.mac ? S.load.gpu : null), m = g?.memory, video = Math.max(g?.encode ?? 0, g?.decode ?? 0); put(load.v, use == null ? '–' : share(use * 100)); put(mem.v, m ? `${f.n(m.used / 2 ** 30, 1)} GB` : '–'); chart?.set(slide); rows.update();
    rings.load.el.hidden = use == null; rings.load.set(use ?? 0); rings.memory.el.hidden = !m; if (m) rings.memory.set(m.used / m.total, `${f.n(m.used / 2 ** 30, 1)} GB`); const watts = g?.power != null && g.powerMax; rings.power.el.hidden = !watts && g?.powerPart == null; if (watts) rings.power.set(g.power / g.powerMax, `${Math.round(g.power)} W`); else if (g?.powerPart != null) rings.power.set(Math.min(1, g.powerPart), share(g.powerPart * 100)); rings.video.el.hidden = g?.encode == null && g?.decode == null; rings.video.set(video);
    put(say, g?.why == null ? '' : t(g.why & 0x68 ? 'whyHeat' : g.why & 0x84 ? 'whyPower' : g.why & 1 || (use ?? 0) < .1 ? 'whyRest' : 'whyFree'));
  }, destroy() { chart?.destroy(); test.destroy(); } };
}

// ---------- processor ----------
function cpuPage(x) {
  const { t, f } = S.L, w = S.hw?.cpu, load = now('', t('inUse'), '--h-cpu'), past = () => history('cpu', S.heat.find((y) => y.kind === 'cpu')?.id ?? 'cpu'), chart = flow({ series: [{ key: 'v', name: t('inUse'), color: '--h-cpu' }], past, range: () => [0, 100], format: share, label: `${t('inUse')}, ${x.name}`, heads: [load.el], table: () => ({ title: x.name, head: [t('time'), t('inUse')], rows: past().map((p) => [f.clock(p.at), share(p.v)]) }) });
  const grid = h('div', { class: 'cores' }); let cells = [];
  const temp = () => S.heat.find((y) => y.kind === 'cpu')?.temp, rows = figures([[t('temperature'), () => (temp() == null ? null : f.temp(temp()))], [t('cores'), () => (w ? String(w.cores) : null)], [t('threads'), () => (w?.threads ? String(w.threads) : null)], [t('busiest'), () => (S.live?.cores?.length ? share(Math.max(...S.live.cores) * 100) : null)], [t('resting'), () => (S.live?.cores?.length ? String(S.live.cores.filter((v) => v < .05).length) : null)]]);
  const n = navigator.hardwareConcurrency || 4, pts = (v) => f.n(Math.round(v * 10));
  const test = bench({ key: 'cpu', title: t('cpuTest'), about: t('cpuTestAbout'), async run({ go, say }) { say(t('oneThread'), '', .05); const one = await go({ kind: 'numbers', ms: 3000 }); say(t('allThreads', n), pts(one), .5); const all = await Promise.all(Array.from({ length: n }, () => go({ kind: 'numbers', ms: 3000 }))); say(null, null, 1); return [one, all.reduce((a, b) => a + b, 0)]; }, view: ([one, all]) => [h('div', { class: 'score' }, h('strong', { text: pts(all) }), h('span', { text: t('points') })), bar(t('oneThread'), pts(one), one / all, '--h-sun'), bar(t('allThreads', n), pts(all), 1, '--h-cpu'), h('p', { class: 'quiet', text: t('timesFaster', f.n(all / one, 1)) })] });
  return { el: [h('header', { class: 'page-head' }, h('h1', { text: x.name })), h('div', { class: 'stack' }, chart.el, rows.el), h('div', { class: 'pair' }, h('section', { class: 'panel' }, h('header', {}, h('h2', { text: t('eachThread') })), grid), test.el)], update(slide) {
    const v = cpuNow(), cores = S.live?.cores ?? []; put(load.v, v == null ? '–' : share(v * 100)); chart.set(slide); rows.update();
    if (cells.length !== cores.length) { cells = cores.map(() => ({ fill: h('i'), v: h('b') })); grid.style.setProperty('--n', cores.length > 12 ? 8 : cores.length > 6 ? 6 : 4); grid.replaceChildren(...cells.map((c, i) => h('div', { class: 'core-cell', title: t('threadN', i + 1) }, c.fill, c.v))); }
    cores.forEach((p, i) => { cells[i].fill.style.transform = `scaleY(${p})`; put(cells[i].v, share(p * 100)); });
  }, destroy() { chart.destroy(); test.destroy(); } };
}

// ---------- memory ----------
function memoryPage(x) {
  const { t, f } = S.L, m = S.hw?.memory, total = m?.total ?? 0, used = () => S.live?.memory ?? S.load.memory ?? 0, load = now('', t('inUse'), '--h-memory'), free = now('', t('freeNow'), '--free'), past = () => history('memory', S.heat.find((y) => y.kind === 'memory')?.id ?? 'memory');
  const chart = flow({ series: [{ key: 'v', name: t('inUse'), color: '--h-memory' }], past, range: () => [0, 100], format: share, label: `${t('inUse')}, ${t('memory')}`, heads: [load.el, free.el], table: () => ({ title: t('memory'), head: [t('time'), t('inUse')], rows: past().map((p) => [f.clock(p.at), share(p.v)]) }) }), ring = donut('memory', t('inUse')), m0 = m?.modules[0];
  const speed = (v) => f.speed(v), test = bench({ key: 'memory', title: t('memoryTest'), about: t('memoryTestAbout'), async run({ go, say, best }) { say(t('copying'), '', .4); const v = await go({ kind: 'copies', ms: 3000 }); say(null, speed(v), 1); return [v, Math.max(v, best?.[1] ?? 0)]; }, view: ([v, best]) => [h('div', { class: 'score' }, h('strong', { text: speed(v) }), h('span', { text: t('copySpeed') })), bar(t('versusBest'), `${Math.round(v / best * 100)}%`, v / best, '--h-memory')] });
  const rows = figures([[t('total'), () => (total ? f.memory(total) : null)], [t('runsAt'), () => (m0?.speed ? `${f.n(m0.speed)} MHz` : null)], [t('slots'), () => (m && !m.fixed && m.slots ? t('slotsUsed', m.modules.length, m.slots) : null)], [t('kindLabel'), () => m0?.type || null]]);
  return { el: [h('header', { class: 'page-head' }, h('h1', { text: x.name })), h('div', { class: 'stack' }, chart.el, rows.el), h('div', { class: 'pair' }, h('section', { class: 'panel gauges' }, h('header', {}, h('h2', { text: t('rightNow') })), h('div', { class: 'donuts one' }, ring.el), h('p', { class: 'quiet', text: t('memoryNote') })), test.el)], update(slide) { const v = used(); put(load.v, total ? f.memory(total * v) : share(v * 100)); put(free.v, total ? f.memory(total * (1 - v)) : share((1 - v) * 100)); ring.set(v); chart.set(slide); rows.update(); }, destroy() { chart.destroy(); test.destroy(); } };
}

// ---------- all the drives side by side ----------
function comparePage(pick) {
  const { t, f } = S.L, box = h('div', { class: 'versus' }), rows = new Map(), head = h('div', { class: 'buttons' });
  const draw = () => {
    rows.clear(); const speeds = S.disks.map((d) => S.settings.speeds[speedKey(d)]), top = Math.max(1, ...speeds.flatMap((s) => (s ? [s.read, s.write] : []))), busy = S.speed?.busy;
    head.replaceChildren(busy ? h('button', { class: 'plain outlined', text: t('stop'), onclick: stopSpeed }) : h('button', { class: 'primary', text: t('testAll'), onclick: () => { S.queue = S.disks.filter((d) => d.volumes[0]?.root && !d.external).map((d) => d.id); startSpeed(S.disks.find((d) => d.id === S.queue.shift())); draw(); } }), h('p', { class: 'quiet', text: busy ? t('testingNow', S.disks.find((d) => d.id === S.speed.id)?.name ?? '') : t('testAllAbout', S.disks.filter((d) => d.volumes[0]?.root && !d.external).length) }));
    box.replaceChildren(...S.disks.map((d, i) => { const s = speeds[i], live = h('strong'), temp = h('strong'), run = S.speed?.busy && S.speed.id === d.id; rows.set(d.id, { live, temp }); return h('article', { class: 'card', 'data-hue': d.kind === 'hdd' ? 'blue' : 'disks' }, h('header', {}, h('span', { class: 'badge' }, run ? spinner(24) : icon(d.kind)), h('div', { class: 'who' }, h('b', { text: d.volumes.map((v) => [v.name, v.label].filter(Boolean).join(' ')).join(', ') || d.name }), h('span', { text: d.name })), h('button', { class: 'plain outlined small', text: t('open_'), 'aria-label': `${t('open_')}: ${d.name}`, onclick: () => pick(d.id) })), h('div', { class: 'tags' }, h('span', { class: 'tag' + (d.bus === 'NVMe' && !d.external ? ' m2' : ''), text: band(d) }), h('span', { class: 'tag', text: f.size(d.size) })),
      s ? h('div', { class: 'results' }, bar(t('seqRead'), f.speed(s.read), s.read / top, '--read'), bar(t('seqWrite'), f.speed(s.write), s.write / top, '--write'), bar(t('randRead'), `${f.n(Math.round(s.random))} IOPS`)) : h('p', { class: 'quiet', text: t('notTested') }), h('dl', { class: 'figures' }, h('div', {}, h('dt', { text: t('speedNow') }), h('dd', {}, live)), h('div', {}, h('dt', { text: t('temperature') }), h('dd', {}, temp)))); }));
  };
  draw();
  return { el: [h('header', { class: 'page-head' }, h('h1', { text: t('compare') })), h('section', { class: 'panel bench wide' }, head), box], speed: draw, update() { for (const d of S.disks) { const r = rows.get(d.id); if (!r) continue; put(r.live, d.asleep ? t('asleep') : f.speed(d.perf ? d.perf.r + d.perf.w : 0)); put(r.temp, d.temp == null ? '–' : f.temp(d.temp)); r.temp.dataset.level = heatLevel(d.temp, d.limit) ?? ''; } }, destroy() {} };
}

// ---------- one drive ----------
function drivePage(id) {
  const { t, f } = S.L, get = () => S.disks.find((d) => d.id === id) ?? S.disks[0], d0 = get(), read = now('read', t('reading'), '--read'), write = now('write', t('writing'), '--write'), past = () => S.history.get('p' + id) ?? [];
  const chart = flow({ series: [{ key: 'r', name: t('reading'), color: '--read' }, { key: 'w', name: t('writing'), color: '--write' }], past, min: 1e6, format: (v) => f.speed(v), label: `${t('speedNow')}, ${d0.name}`, heads: [read.el, write.el], table: () => ({ title: d0.name, head: [t('time'), t('reading'), t('writing')], rows: past().map((p) => [f.clock(p.at), f.speed(p.r), f.speed(p.w)]) }) });
  const perf = () => get().perf, rows = figures([[t('active'), () => (S.mac ? null : perf()?.active == null ? '–' : `${f.n(perf().active * 100, perf().active < .1 && perf().active > .0005 ? 1 : 0)}%`)], [t('latency'), () => { const p = perf(); return p?.latency == null ? '–' : p.latency < 1 ? `${f.n(p.latency * 1000)} µs` : `${f.n(p.latency, p.latency < 10 ? 1 : 0)} ms`; }], [t('iops'), () => f.n(Math.round(perf()?.iops ?? 0))], [t('queue'), () => f.n(perf()?.queue ?? 0, 2)], [t('temperature'), () => (get().temp == null ? null : f.temp(get().temp))]]);
  const test = h('section', { class: 'panel bench' }), facts = h('section', { class: 'panel facts' }); let key = '', drawn = null;
  function update(slide) {
    const d = get(), p = d.perf; put(read.v, f.speed(p?.r ?? 0)); put(write.v, f.speed(p?.w ?? 0)); rows.update(); chart.set(slide);
    const next = JSON.stringify([d.health, d.volumes, d.temp]); if (next !== key) { key = next; drawFacts(d); if (!test.childElementCount || test.dataset.root !== (d.volumes[0]?.root ?? '')) speed(); }
  }
  function drawFacts(d) {
    const x = d.health, state = x?.state ?? 'unknown', line = (k, v) => (v == null ? null : h('div', {}, h('dt', { text: k }), h('dd', { text: v })));
    const time = (n) => (n == null ? null : n >= 48 ? t('days', f.n(Math.round(n / 24))) : t('hoursN', n));
    facts.replaceChildren(h('header', {}, h('h2', { text: t('health') }), h('span', { class: 'gap' }), h('span', { class: 'state ' + state }, icon(state), t(state))),
      ...d.volumes.map((v) => h('div', { class: 'volume' }, h('b', { text: [v.name, v.label].filter(Boolean).join(' ') }), h('span', { text: t('free', f.size(v.free), f.size(v.total)) }), h('div', { class: 'meter' }, h('i', { class: v.free / v.total < .05 ? 'full' : null, style: `width:${(1 - v.free / v.total) * 100}%` })))),
      d.volumes.length ? '' : h('p', { class: 'quiet', text: t('noSpace') }),
      h('dl', { class: 'lines' }, line(t('kindLabel'), `${t(d.kind)}, ${d.bus}`), line(t('total'), f.size(d.size)), line(t('used'), x?.used == null ? null : `${x.used}%`), line(t('hours'), time(x?.hours)), line(t('cycles'), x?.cycles == null ? null : f.n(x.cycles)), line(t('written'), x?.written == null ? null : f.size(x.written)), line(t('readLife'), x?.read == null ? null : f.size(x.read)),
        line(t('reallocated'), x?.reallocated == null ? null : f.n(x.reallocated)), line(t('pending'), x?.pending == null ? null : f.n(x.pending)), line(t('mediaErrors'), x?.mediaErrors == null ? null : f.n(x.mediaErrors)), line(t('unsafe'), x?.unsafe == null ? null : f.n(x.unsafe))));
  }
  function speed() {
    const d = get(), root = d.volumes[0]?.root ?? '', mine = S.speed?.id === d.id ? S.speed : null, last = S.settings.speeds[speedKey(d)], usual = usualSpeed(d);
    test.dataset.root = root;
    if (mine?.busy && drawn && test.contains(drawn.el)) {   // only the numbers change while it runs
      put(drawn.phase, t('phase_' + mine.phase)); put(drawn.speed, mine.phase === 'random' ? `${f.n(Math.round((mine.speed ?? 0) / 4096))} IOPS` : f.speed(mine.speed ?? 0)); drawn.fill.style.transform = `scaleX(${mine.part ?? 0})`; return;
    }
    drawn = null; const head = h('header', {}, h('h2', { text: t('speedTest') }));
    if (mine?.busy) {
      drawn = { phase: h('span', { text: t('phase_' + (mine.phase ?? 'write')) }), speed: h('strong', { text: f.speed(0) }), fill: h('i') };
      drawn.el = h('div', { class: 'running' }, spinner(56), h('div', {}, drawn.phase, drawn.speed), h('div', { class: 'meter' }, drawn.fill));
      return test.replaceChildren(head, drawn.el, h('button', { class: 'plain outlined', text: t('stop'), onclick: stopSpeed }));
    }
    const top = last ? Math.max(last.read, last.write, usual?.[0] ?? 0) : 1;
    test.replaceChildren(head, ...[
      mine?.error && h('p', { class: 'problem', role: 'alert' }, icon('watch'), t('err_' + mine.error)),
      last ? h('div', { class: 'results' }, bar(t('seqRead'), f.speed(last.read), last.read / top, '--read'), bar(t('seqWrite'), f.speed(last.write), last.write / top, '--write'), bar(t('randRead'), `${f.n(Math.round(last.random))} IOPS`)) : h('p', { class: 'quiet', text: t('speedAbout', `${TEST / 2 ** 20} MB`) }),
      last && h('p', { class: 'quiet', text: [t('tested', f.when(last.at)), usual && t('usual', f.speed(usual[0]), f.speed(usual[1]))].filter(Boolean).join(' ') }),
      root ? h('button', { class: last ? 'plain outlined' : 'primary', disabled: !!S.speed?.busy, text: t(last ? 'speedAgain' : 'speedStart'), onclick: () => { S.queue = []; startSpeed(d); speed(); } }) : h('p', { class: 'quiet', text: t('noVolume') }),
    ].filter(Boolean));
  }
  speed();
  const fills = spacePanel(get);
  return { el: [h('header', { class: 'page-head' }, h('h1', { text: d0.name }), band(d0) ? h('span', { class: 'tag' + (d0.bus === 'NVMe' && !d0.external ? ' m2' : ''), text: band(d0) }) : null, h('span', { class: 'tag', text: f.size(d0.size) })), h('div', { class: 'stack' }, chart.el, rows.el), h('div', { class: 'pair' }, test, facts), fills.el], update, speed, space: fills.draw, destroy: () => chart.destroy() };
}
