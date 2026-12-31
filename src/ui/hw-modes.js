// Four ways to look at the same computer: its circuit, its board in three dimensions, a pie, and a small solar system.
import { h, s, icon, put } from './dom.js';
import { S, motion } from './app.js';
import { shares } from './parts.js';
import { slice } from './temp-modes.js';

const radios = (cls, ...kids) => h('div', { class: cls, role: 'radiogroup', 'aria-label': S.L.t('hardware') }, kids);

// ---------- circuit ----------
/** Where each part goes, around the processor. */
const MAP = [['memory', 1, 1], ['graphics', 2, 1], ['screens', 3, 1], ['storage', 1, 2], ['cpu', 2, 2], ['board', 3, 2], ['network', 1, 3], ['devices', 2, 3], ['system', 3, 3], ['audio', 1, 4], ['battery', 3, 4]];
export function circuit({ all, items, node, pick }) {
  const { t } = S.L, wires = s('svg', { class: 'wires', 'aria-hidden': 'true' }), map = radios('map', wires);
  for (const [id, col, row] of MAP) if (all[id]) map.append(Object.assign(node(id, 'node ' + id, h('span', { class: 'what' }, icon(id), t(id)), h('b', { text: all[id].name, title: all[id].name }), h('span', { class: 'figure', text: all[id].figure || '\u00a0' })), { style: `grid-area:${row}/${col}` }));
  /** Traces with the bends of a circuit board, from the processor to each part. */
  function wire() {
    const box = map.getBoundingClientRect(); if (!box.width) return;
    wires.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
    const mid = (id) => { const r = items.get(id).getBoundingClientRect(); return { x: r.x - box.x + r.width / 2, y: r.y - box.y + r.height / 2, w: r.width / 2, h: r.height / 2 }; }, c = mid('cpu'), lines = [];
    for (const id of items.keys()) {
      if (id === 'cpu') continue; const n = mid(id), dx = Math.sign(Math.round(n.x - c.x)), dy = Math.sign(Math.round(n.y - c.y)), far = Math.abs(n.y - c.y) > box.height * .4;
      for (const o of [-7, 7]) {
        let d;
        if (!dx) d = `M${c.x + o} ${c.y + dy * c.h}V${n.y - dy * n.h}`; else if (!dy) d = `M${c.x + dx * c.w} ${c.y + o}H${n.x - dx * n.w}`;
        else {   // out of the side of the processor, along the gap between columns, and into the side of the part
          const x0 = c.x + dx * c.w, x1 = n.x - dx * n.w, y0 = c.y + dy * (Math.min(c.h - 12, 38) + o * dy * -1) - (far ? dy * 14 : 0), y1 = n.y + o, lane = (x0 + x1) / 2 - dx * dy * o + (far ? dx * -4 : 0), k = Math.max(4, Math.min(12, Math.abs(x1 - x0) / 2 - 9));
          d = `M${x0} ${y0}H${lane - dx * k}L${lane} ${y0 + dy * k}V${y1 - dy * k}L${lane + dx * k} ${y1}H${x1}`;
        }
        const on = id === S.part || S.part === 'cpu' ? ' on' : '', hue = all[id].hue; lines.push(s('path', { d, class: 'wire' + on, 'data-to': id, 'data-hue': hue }), s('path', { d, class: 'spark' + on, pathLength: 1, 'data-to': id, 'data-hue': hue }));
      }
    }
    wires.replaceChildren(...lines);
  }
  const size = new ResizeObserver(wire); size.observe(map);
  return { el: map, pick(id) { for (const l of wires.children) l.classList.toggle('on', l.dataset.to === id || id === 'cpu'); }, destroy: () => size.disconnect(), move(dx, dy) {
    const [, c, r] = MAP.find(([id]) => id === S.part); for (let n = 1; n < 4; n++) { const next = MAP.find(([id, x, y]) => all[id] && x === c + dx * n && y === r + dy * n); if (next) return pick(next[0]); }
  } };
}

// ---------- board in three dimensions ----------
/** A box standing on the board: left, top, width, depth and height, in pixels of a board 640 wide. */
const box = (cls, x, y, w, d, tall, ...top) => h('span', { class: 'box ' + cls, 'aria-hidden': 'true', style: `--x:${x}px;--y:${y}px;--w:${w}px;--d:${d}px;--t:${tall}px` }, h('i', { class: 'f top' }, top), h('i', { class: 'f front' }), h('i', { class: 'f back' }), h('i', { class: 'f left' }), h('i', { class: 'f right' }));
export function board({ all, ids, node, items }) {
  const { t } = S.L, w = S.hw, label = (id) => h('span', { class: 'sign' }, icon(id), h('b', { text: t(id) })), solid = (id, ...boxes) => node(id, 'solid ' + id, ...boxes);
  const sticks = w.memory.fixed ? [box('chip', 396, 128, 54, 54, 12), box('chip', 396, 196, 54, 54, 12)] : [...Array(Math.min(4, Math.max(2, w.memory.slots || w.memory.modules.length)))].map((_, i, a) => { const used = a.length > w.memory.modules.length && a.length === 4 && w.memory.modules.length === 2 ? i % 2 === 1 : i < w.memory.modules.length; return box(used ? 'ram' : 'slot', 396 + i * 26, 92, 13, 196, used ? 58 : 7); });
  const inside = S.disks.filter((d) => d.bus === 'NVMe' || d.bus === 'Apple Fabric'), rest = S.disks.filter((d) => !inside.includes(d)).slice(0, 6), gear = w.devices ?? [], shown = all.screens?.shapes ?? [];
  const where = { graphics: () => solid('graphics', box('slot', 96, 398, 330, 12, 6), box('video', 70, 352, 390, 34, 116, h('u'), h('u'), h('u'))), memory: () => solid('memory', ...sticks), cpu: () => solid('cpu', box('socket', 196, 108, 144, 144, 8), box('cooler', 214, 126, 108, 108, 62, h('u', { class: 'swirl' }))),
    storage: () => solid('storage', ...inside.map((_, i) => box('m2', 206, 300 + i * 26, 128, 20, 6)), ...rest.map((d, i) => box(d.kind === 'hdd' ? 'hdd' : 'ssd', 690 + Math.floor(i / 3) * 118, 330 + (i % 3) * 104, 104, 92, d.kind === 'hdd' ? 34 : 12))),
    network: () => solid('network', box('port', 6, 236, 56, 44, 40), box('chip', 88, 268, 34, 34, 8)), audio: () => solid('audio', box('chip', 40, 566, 30, 30, 8), ...[0, 1, 2].map((i) => box('jack', 6, 300 + i * 22, 42, 16, 20))), battery: () => solid('battery', box('cell', 60, 660, 520, 60, 14)),
    board: () => solid('board', box('chipset', 472, 470, 78, 78, 16), box('coin', 508, 372, 40, 40, 8), ...[0, 1, 2].map((i) => box('caps', 150 + i * 16, 60, 11, 11, 22)), box('vrm', 196, 44, 144, 30, 30)), system: () => solid('system', box('chip big', 330, 560, 60, 44, 10)),
    screens: () => solid('screens', ...shown.slice(0, 5).map((x, i, a) => { const k = 178 / Math.max(...a.map((y) => Math.max(y.w, y.h))), wide = Math.round(x.w * k), left = 60 + a.slice(0, i).reduce((n, y) => n + y.w * k + 14, 0); return box('monitor', Math.round(left), -120, wide, 12, Math.round(x.h * k)); })), devices: () => solid('devices', ...gear.slice(0, 6).map((x, i) => box('gadget ' + x.kind, 20 + i * 100, 690 + (all.battery ? 60 : 0), x.kind === 'keyboard' ? 90 : 56, x.kind === 'keyboard' ? 40 : 52, x.kind === 'microphone' ? 60 : 16, icon(x.kind)))) };
  const plane = h('div', { class: 'plane' }, h('div', { class: 'pcb', 'aria-hidden': 'true' }), ids.filter((id) => where[id]).map((id) => where[id]())), scene = radios('scene', plane), signs = h('div', { class: 'signs' });
  const el = h('div', { class: 'board3d' }, scene, signs, h('p', { class: 'quiet hint-line', text: t('boardHint') }));
  // The same names again as flat labels, so they can always be read and reached.
  const tags = new Map(ids.map((id) => [id, h('button', { class: 'chip-tag', tabindex: -1, 'data-hue': all[id].hue, 'aria-hidden': 'true', onclick: () => items.get(id).click() }, icon(id), h('span', { text: t(id) }))])); signs.append(...tags.values());
  let [rx, rz] = board.view ?? [54, -32], from = null, moved = false, zoom = 1;
  const turn = () => { plane.style.transform = `translate(-50%, -50%) scale3d(${zoom}, ${zoom}, ${zoom}) rotateX(${rx}deg) rotateZ(${rz}deg)`; board.view = [rx, rz]; };
  scene.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY, rx, rz]; moved = false; });
  scene.addEventListener('pointermove', (e) => { if (!from) return; const dx = e.clientX - from[0], dy = e.clientY - from[1]; if (!moved && Math.hypot(dx, dy) < 5) return; if (!moved) { moved = true; scene.setPointerCapture(e.pointerId); scene.classList.add('held'); } rz = from[3] - dx * .35; rx = Math.min(80, Math.max(12, from[2] - dy * .3)); turn(); });
  for (const n of ['pointerup', 'pointercancel']) scene.addEventListener(n, () => { from = null; scene.classList.remove('held'); });
  scene.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  scene.addEventListener('dblclick', () => { [rx, rz] = [54, -32]; turn(); });
  const size = new ResizeObserver(() => { zoom = Math.max(.3, Math.min(1.25, scene.clientWidth / 1130, scene.clientHeight / 760)); turn(); }); size.observe(scene);
  const mark = (id) => { for (const [n, b] of tags) b.classList.toggle('on', n === id); }; mark(S.part); if (motion()) plane.classList.add('arrive');
  return { el, pick: mark, destroy: () => size.disconnect() };
}

// ---------- pie ----------
export function pie({ all, ids, node, items }) {
  const { t } = S.L, n = ids.length, ring = s('svg', { viewBox: '0 0 400 400', class: 'hw-ring', 'aria-hidden': 'true' }), arcs = new Map(), inner = s('g'), buttons = [];
  ids.forEach((id, i) => {
    const a = -Math.PI / 2 + i / n * 2 * Math.PI + .02, b = -Math.PI / 2 + (i + 1) / n * 2 * Math.PI - .02, m = (a + b) / 2, p = s('path', { d: slice(142, 194, a, b), class: 'arc-of', 'data-hue': all[id].hue, onclick: () => items.get(id).click() }); p.style.setProperty('--dx', `${Math.cos(m) * 6}px`); p.style.setProperty('--dy', `${Math.sin(m) * 6}px`); arcs.set(id, p); ring.append(p);
    buttons.push(Object.assign(node(id, 'on-ring', icon(id), h('span', { text: t(id) })), { style: `left:${50 + Math.cos(m) * 42}%;top:${50 + Math.sin(m) * 42}%`, title: t(id) }));
  });
  ring.append(inner); const big = h('strong'), small = h('span'), what = h('b'), list = h('ul', { class: 'pie-keys' }), el = h('div', { class: 'hw-pie' }, radios('hw-wheel', ring, buttons, h('div', { class: 'hw-core' }, what, big, small)), list);
  let key = ''; const draw = (fresh) => {
    const x = shares(S.part), p = all[S.part], next = JSON.stringify([S.part, x]); if (next === key) return; key = next;
    put(what, t(S.part)); put(big, x?.center ?? p.figure ?? ''); put(small, x?.title ?? ''); big.classList.toggle('long', (x?.center ?? p.figure ?? '').length > 7); el.dataset.hue = p.hue; const total = x?.slices.reduce((k, y) => k + y.v, 0) || 1; let at = -Math.PI / 2, gap = (x?.slices.length ?? 0) > 1 ? .025 : 0;
    inner.replaceChildren(...(x?.slices ?? []).map((y, i) => { const to = at + y.v / total * 2 * Math.PI, path = s('path', { d: slice(100, 132, at + gap / 2, Math.max(at + gap / 2 + .01, to - gap / 2)), class: 'share' + (y.rest ? ' rest' : ''), style: `--k:${i}` }); at = to; return path; }));
    list.replaceChildren(...(x?.slices ?? []).map((y, i) => h('li', { class: y.rest ? 'rest' : '', style: `--k:${i}` }, h('i'), h('span', { text: y.name, title: y.name }), h('strong', { text: y.text })))); if (fresh && motion()) inner.animate({ opacity: [0, 1] }, { duration: 260 });
  };
  const mark = (id) => { for (const [k, p] of arcs) p.classList.toggle('on', k === id); }; mark(S.part); draw(false);
  return { el, pick(id) { mark(id); draw(true); }, update: () => draw(false) };
}

// ---------- orbit ----------
const PATHS = [['memory', 'graphics', 'storage', 'board'], ['screens', 'devices', 'network', 'audio', 'battery', 'system']];
export function orbit({ all, node }) {
  const { t } = S.L, space = h('div', { class: 'space' }), moves = [], el = h('div', { class: 'orbit' }, h('div', { class: 'stars', 'aria-hidden': 'true' }), radios('sky', space));
  PATHS.forEach((path, k) => {
    const on = path.filter((id) => all[id]); space.append(h('i', { class: 'path', 'aria-hidden': 'true', style: `--r:var(--r${k + 1})` }));
    on.forEach((id, i) => {
      const start = (i / on.length * 360 + k * 28 + 20) % 360, moons = Math.min(6, all[id].cards.length - 1), planet = node(id, 'planet', h('span', { class: 'globe', style: `--s:${46 + Math.min(4, moons) * 5}px` }, icon(id)), h('span', { class: 'moons', 'aria-hidden': 'true' }, Array.from({ length: moons }, (_, m) => h('i', { style: `--a:${m / moons * 360}deg` }))), h('span', { class: 'planet-name' }, h('b', { text: t(id) }), h('span', { text: all[id].name })));
      const stand = h('div', { class: 'stand' }, planet), arm = h('div', { class: 'arm', style: `--r:var(--r${k + 1})` }, stand); space.append(arm); moves.push([arm, stand, start, k]);
    });
  });
  space.append(h('div', { class: 'sun-stand' }, node('cpu', 'planet sun', h('span', { class: 'globe' }, icon('cpu')), h('span', { class: 'planet-name' }, h('b', { text: all.cpu.name }), h('span', { text: all.cpu.figure })))));
  // Each arm turns and what it holds turns back, so the names stay level. The graphics card does it all.
  const runs = moves.flatMap(([arm, stand, start, k]) => { const time = { duration: [150e3, 260e3][k], iterations: Infinity }, a = arm.animate({ transform: [`rotateZ(${start}deg) translateX(var(--r))`, `rotateZ(${start + 360}deg) translateX(var(--r))`] }, time), b = stand.animate({ transform: [`rotateZ(${-start}deg) rotateX(calc(var(--tilt) * -1))`, `rotateZ(${-start - 360}deg) rotateX(calc(var(--tilt) * -1))`] }, time); return [a, b]; });
  const go = (on) => { for (const a of runs) if (on && motion()) a.play(); else a.pause(); }; go(true);
  space.addEventListener('pointerover', (e) => { if (e.target.closest('.planet')) go(false); }); space.addEventListener('pointerout', (e) => { if (!e.relatedTarget?.closest?.('.planet')) go(true); }); space.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) go(false); }); space.addEventListener('focusout', () => go(true));
  return { el, destroy: () => { for (const a of runs) a.cancel(); } };
}
