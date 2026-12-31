import { h, s, icon } from './dom.js';
import { S, act, loadHardware, loadLatest, motion, spinner } from './app.js';
import { BOARDS, newer } from '../shared/analyze.js';

const ago = (iso) => { const m = Math.max(0, Date.now() - new Date(iso)) / 3600e3; return m; };
/** The parts as [id, name, short figure, facts, versions]. */
function parts() {
  const { t, f } = S.L, w = S.hw, L = S.latest, state = S.latestState, out = {};
  const bits = (n) => (n >= 1e9 ? `${f.n(n / 1e9, n % 1e9 ? 1 : 0)} Gbps` : `${f.n(n / 1e6)} Mbps`), up = ago(w.os.boot);
  const unknown = state === 'loading' ? 'loading' : state === 'failed' ? 'failed' : 'idle';
  out.cpu = { name: w.cpu.name, figure: `${w.cpu.cores} ${t('cores').toLowerCase()}`, facts: [[t('cores'), w.cpu.performance ? `${w.cpu.cores} (${t('coresMix', w.cpu.performance, w.cpu.efficiency)})` : w.cpu.cores], [t('threads'), w.cpu.threads], [t('baseSpeed'), w.cpu.mhz && `${f.n(w.cpu.mhz / 1000, 1)} GHz`], [t('cache'), w.cpu.cache && `${f.n(w.cpu.cache / 2 ** 20)} MB`], [t('socket'), w.cpu.socket]] };
  const m = w.memory, m0 = m.modules[0];
  out.memory = { name: `${f.memory(m.total)} ${m0?.type ?? ''}`.trim(), figure: m0?.speed ? `${f.n(m0.speed)} MHz` : m0?.maker ?? '', facts: [[t('total'), f.memory(m.total)], [t('slots'), m.fixed ? t('unified') : m.slots && t('slotsUsed', m.modules.length, m.slots)], [t('maxMemory'), m.max && m.max > m.total && f.memory(m.max)], [t('runsAt'), m0?.speed && `${f.n(m0.speed)} MHz`], [t('soldFor'), m0?.rated && `${f.n(m0.rated)} MHz`], ...m.modules.map((x, i) => [m.modules.length > 1 ? t('module', i + 1) : t('maker'), [x.maker, x.part].filter(Boolean).join(' ')])] };
  const g = w.gpus[0];
  if (g) out.graphics = { name: g.name.replace(/^NVIDIA /, ''), figure: g.vram ? f.memory(g.vram) : g.cores ? `${g.cores} ${t('cores').toLowerCase()}` : '', facts: w.gpus.flatMap((x) => [...(w.gpus.length > 1 ? [[t('model'), x.name]] : []), [t('vram'), x.vram && f.memory(x.vram)], [t('gpuCores'), x.cores]]), versions: w.gpus.map((x) => (x.driver
    ? { what: w.gpus.length > 1 ? `${t('driver')}, ${x.name}` : t('driver'), have: x.driver, date: x.driverDate, ...(x.vendor !== 'nvidia' ? { note: t('noSource'), action: x.vendor && 'gpu-driver:' + x.vendor } : L?.gpu ? { last: L.gpu.version, lastDate: L.gpu.date, state: newer(L.gpu.version, x.driver) ? 'old' : 'fresh', action: x.vendor && 'gpu-driver:' + x.vendor } : { state: state === 'ready' ? (L?.gpuFailed ? 'failed' : null) : unknown, note: state === 'ready' && !L?.gpuFailed ? t('noSource') : null, action: x.vendor && 'gpu-driver:' + x.vendor }) }
    : { what: t('driver'), have: t('builtIn') })) };
  const total = S.disks.reduce((n, d) => n + d.size, 0);
  out.storage = { name: f.size(total), figure: t('drives', S.disks.length), facts: S.disks.map((d) => [d.name, `${f.size(d.size)}, ${t(d.kind)}`]), versions: S.disks.map((d) => ({ what: d.name, have: d.firmware || '–' })), go: 'performance' };
  out.board = { name: [w.board.maker, w.board.model].filter(Boolean).join(' '), figure: w.bios.version, facts: [[t('maker'), w.board.maker], [t('model'), w.board.model], [t('revision'), w.board.revision], [t('system'), w.platform === 'win' && w.system.model !== w.board.model && [w.system.maker, w.system.model].filter(Boolean).join(' ')]], versions: [{ what: t(w.platform === 'mac' ? 'firmwareMac' : 'bios'), have: w.bios.version, date: w.bios.date, ...(w.platform === 'mac' ? {} : { note: t('noSource'), action: (BOARDS[w.board.maker] ?? BOARDS[w.system.maker]) && 'board-support' }) }] };
  const on = w.network.find((n) => n.on) ?? w.network[0];
  if (on) out.network = { name: on.name, figure: on.speed ? bits(on.speed) : on.on ? t('connection') : t('notConnected'), facts: w.network.flatMap((n) => [[n.port || t('connection'), n.on ? (n.speed ? bits(n.speed) : t('yes')) : t('notConnected')]]), versions: w.network.filter((n, i, a) => n.driver && a.findIndex((x) => x.driver === n.driver) === i).map((n) => ({ what: n.name, have: n.driver, date: n.driverDate })) };
  const sc = S.screens, main = sc[0];
  if (sc.length) out.screens = { name: sc.length === 1 ? main.name || `${main.w} × ${main.h}` : t('screensN', sc.length), figure: `${Math.max(...sc.map((x) => x.hz))} Hz`, facts: sc.map((x, i) => [x.name || `${t('screens')} ${i + 1}`, `${x.w} × ${x.h}, ${x.hz} Hz`]) };
  if (w.battery) out.battery = { name: w.battery.health ? `${w.battery.health}%` : t('battery'), figure: w.battery.cycles != null ? `${w.battery.cycles} ${t('charges').toLowerCase()}` : '', facts: [[t('capacity'), w.battery.health && t('capacityOf', w.battery.health)], [t('charges'), w.battery.cycles]] };
  else if (w.audio.length) out.audio = { name: w.audio[0].name, figure: '', facts: w.audio.map((a, i) => [String(i + 1), a.name]), versions: w.audio.filter((a) => a.driver).map((a) => ({ what: a.name, have: a.driver, date: a.driverDate })) };
  const waiting = L?.updates, bit = waiting?.filter((u) => !u.driver).length ?? 0;
  out.system = { name: `${w.os.name} ${w.platform === 'mac' ? w.os.version : ''}`.trim(), figure: w.platform === 'mac' ? w.os.build : w.os.version, facts: [[t('build'), w.os.build], [t('osInstalled'), w.os.installed && f.date(w.os.installed)], [t('running'), up >= 48 ? t('days', Math.floor(up / 24)) : t('hoursN', Math.floor(up))], [t('secureBoot'), w.os.secureBoot == null ? null : t(w.os.secureBoot ? 'yes' : 'no')], [t('protection'), w.os.protection == null ? null : t(w.os.protection ? 'yes' : 'no')]],
    versions: [{ what: w.os.name, have: w.os.version || w.os.build, action: 'system-update', ...(waiting ? { state: bit ? 'old' : 'fresh', last: bit ? t('pendingN', bit) : t('nothingPending'), list: waiting.map((u) => u.model || u.title) } : { state: state === 'ready' ? 'failed' : unknown }) }] };
  return out;
}
/** Where each part goes on the map, around the processor. */
const MAP = [['memory', 1, 1], ['graphics', 2, 1], ['screens', 3, 1], ['storage', 1, 2], ['cpu', 2, 2], ['board', 3, 2], ['network', 1, 3], ['audio', 2, 3], ['battery', 2, 3], ['system', 3, 3]];

export function hardwareView() {
  const { t, f } = S.L;
  if (!S.hw) {
    if (S.hwState !== 'failed') { loadHardware(); return { el: h('div', { class: 'empty', role: 'status' }, spinner(64), h('p', { text: t('hwReading') })) }; }
    return { el: h('div', { class: 'empty' }, icon('bad'), h('p', { text: t('hwFail') }), h('button', { class: 'primary', text: t('retry'), onclick: () => { S.hwState = 'loading'; loadHardware(true); document.querySelector('#view .empty')?.replaceChildren(spinner(64), h('p', { text: t('hwReading') })); } })) };
  }
  const all = parts(), wires = s('svg', { class: 'wires', 'aria-hidden': 'true' }), nodes = new Map();
  if (!all[S.part]) S.part = 'cpu';
  const map = h('div', { class: 'map', role: 'radiogroup', 'aria-label': t('hardware') }, wires);
  for (const [id, col, row] of MAP) {
    const p = all[id]; if (!p) continue;
    const b = h('button', { class: 'node ' + id, role: 'radio', 'aria-checked': String(id === S.part), tabindex: id === S.part ? 0 : -1, style: `grid-area:${row}/${col}`, onclick: () => pick(id) }, h('span', { class: 'what' }, icon(id), t(id)), h('b', { text: p.name, title: p.name }), h('span', { class: 'figure', text: p.figure || ' ' }));
    if ((p.versions ?? []).some((v) => v.state === 'old')) b.append(h('i', { class: 'fresh', title: t('updateReady') }));
    nodes.set(id, b); map.append(b);
  }
  function move(dx, dy) { const [, c, r] = MAP.find(([id]) => id === S.part), next = MAP.find(([id, x, y]) => nodes.has(id) && x === c + dx && y === r + dy); if (next) { pick(next[0]); nodes.get(next[0]).scrollIntoView({ block: 'nearest' }); } return next; }
  map.addEventListener('keydown', (e) => {
    const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; if (!d) return; e.preventDefault();
    const next = move(...d); if (next) nodes.get(next[0]).focus();
  });
  /** Traces with the bends of a circuit board, from the processor to each part. */
  function wire() {
    const box = map.getBoundingClientRect(); if (!box.width) return;
    wires.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const mid = (id) => { const r = nodes.get(id).getBoundingClientRect(); return { x: r.x - box.x + r.width / 2, y: r.y - box.y + r.height / 2, w: r.width / 2, h: r.height / 2 }; };
    const c = mid('cpu'), lines = [];
    for (const id of nodes.keys()) {
      if (id === 'cpu') continue; const n = mid(id), dx = Math.sign(Math.round(n.x - c.x)), dy = Math.sign(Math.round(n.y - c.y));
      for (const o of [-7, 7]) {
        let d;
        if (!dx) d = `M${c.x + o} ${c.y + dy * c.h}V${n.y - dy * n.h}`; else if (!dy) d = `M${c.x + dx * c.w} ${c.y + o}H${n.x - dx * n.w}`;
        else {   // out of the side of the processor, along the gap between columns, and into the side of the part
          const x0 = c.x + dx * c.w, x1 = n.x - dx * n.w, y0 = c.y + dy * (Math.min(c.h - 12, 38) + o * dy * -1), y1 = n.y + o, lane = (x0 + x1) / 2 - dx * dy * o, k = Math.max(4, Math.min(12, Math.abs(x1 - x0) / 2 - 9));
          d = `M${x0} ${y0}H${lane - dx * k}L${lane} ${y0 + dy * k}V${y1 - dy * k}L${lane + dx * k} ${y1}H${x1}`;
        }
        lines.push(s('path', { d, class: id === S.part || S.part === 'cpu' ? 'on' : null, 'data-to': id }), s('path', { d, class: 'spark' + (id === S.part || S.part === 'cpu' ? ' on' : ''), pathLength: 1, 'data-to': id }));
      }
    }
    wires.replaceChildren(...lines);
  }
  const size = new ResizeObserver(wire); size.observe(map);
  const detail = h('aside', { class: 'panel part', 'aria-live': 'polite' });
  function pick(id) {
    S.part = id;
    for (const [n, b] of nodes) { b.setAttribute('aria-checked', String(n === id)); b.tabIndex = n === id ? 0 : -1; }
    for (const l of wires.children) l.classList.toggle('on', l.dataset.to === id || id === 'cpu');
    show(); if (motion()) detail.animate({ opacity: [.3, 1], transform: ['translateX(12px)', 'none'] }, { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  function version(v) {
    const mark = { old: ['watch', 'updateReady'], fresh: ['good', 'upToDate'] }[v.state];
    return h('div', { class: 'version' }, h('b', { text: v.what }), h('dl', {}, h('div', {}, h('dt', { text: t('installed') }), h('dd', {}, v.have, v.date ? h('small', { text: f.date(v.date) }) : null)),
      v.last ? h('div', {}, h('dt', { text: t('newest') }), h('dd', {}, v.last, v.lastDate ? h('small', { text: f.date(v.lastDate) }) : null)) : null),
    mark ? h('p', { class: 'state ' + mark[0] }, icon(mark[0]), t(mark[1])) : v.state === 'loading' ? h('p', { class: 'state' }, spinner(16), t('checking')) : v.state === 'failed' ? h('p', { class: 'quiet', text: t('noAnswer') }) : v.state === 'idle' ? h('p', { class: 'quiet', text: t('notAsked') }) : v.note ? h('p', { class: 'quiet', text: v.note }) : null,
    v.list?.length ? h('ul', {}, v.list.map((x) => h('li', { text: x }))) : null,
    v.action && (v.state === 'old' || v.note) ? h('button', { class: v.state === 'old' ? 'primary' : 'plain outlined', text: t(v.action === 'system-update' ? 'act_system-update' : v.state === 'old' ? 'act_gpu-driver' : 'open'), onclick: () => act(v.action) }) : null);
  }
  function show() {
    const p = all[S.part];
    detail.replaceChildren(h('header', {}, icon(S.part), h('div', {}, h('h1', { text: p.name }), h('p', { text: t(S.part) }))),
      h('dl', { class: 'lines' }, p.facts.filter(([, v]) => v != null && v !== false && v !== '').map(([k, v]) => h('div', {}, h('dt', { text: k }), h('dd', { text: String(v) })))),
      ...(p.versions?.length ? [h('h2', { text: t('versions') }), ...p.versions.map(version)] : []), p.go ? h('button', { class: 'plain outlined', text: t('act_' + p.go), onclick: () => act(p.go) }) : '');
  }
  show();
  const busy = S.latestState === 'loading', check = h('button', { class: 'primary', disabled: busy, onclick: () => { loadLatest(); check.disabled = true; check.replaceChildren(spinner(16), t('checking')); for (const id of ['graphics', 'system']) if (S.part === id) { Object.assign(all, parts()); show(); } } }, busy ? [spinner(16), t('checking')] : t('checkLatest'));
  const foot = h('footer', {}, check, h('span', { class: 'quiet', text: S.latest ? `${t('checkedAt', f.when(S.latest.at))}. ${t('privacy')}` : t('privacy') }));
  return { el: h('div', { class: 'hardware' }, h('div', { class: 'board-side' }, map, foot), detail), move, check: () => check.click(), destroy: () => size.disconnect() };
}
