// Four ways to look at the same computer: its circuit, its board in three dimensions, a pie, and a small solar system.
import { builtIn } from '../shared/graphics.js';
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
/** A box standing on the board: left, top, width, depth and height, in pixels of a board 640 wide. What is on each face is optional. */
const box = (cls, x, y, w, d, tall, on = {}) => h('span', { class: 'box ' + cls, 'aria-hidden': 'true', style: `--x:${x}px;--y:${y}px;--w:${w}px;--d:${d}px;--t:${tall}px` }, h('i', { class: 'under' }), ['top', 'front', 'back', 'left', 'right'].map((k) => h('i', { class: 'f ' + k }, on[k])));
/** The name of a chip as it is printed on it: one word under another, without what does not fit. */
const printed = (name) => name.replace(/\((R|TM|C)\)/gi, '').replace(/^(NVIDIA|AMD|Intel) /, '').replace(/ (Laptop GPU|with .*|CPU.*|@.*|\d+-Core.*|Processor)$/i, '').split(/\s+/).slice(-3);
/** A fan as it is made: a frame, curved blades and its hub. */
const fan = (blades = 9) => s('svg', { viewBox: '-50 -50 100 100', class: 'rotor' }, s('circle', { r: 48, class: 'rim' }), s('g', { class: 'spin' }, Array.from({ length: blades }, (_, i) => s('path', { d: 'M9 -7C22 -26 34 -31 43 -20C38 -8 24 2 10 6Z', transform: `rotate(${i / blades * 360})` }))), s('circle', { r: 13, class: 'hub' }), s('circle', { r: 5, class: 'cap' }));
/** The copper of the board: traces that leave the processor in bundles, holes, and the drawing printed on top. */
function copper(name, bays, cards, stick) {
  const lines = [], add = (d, cls = 'trace') => lines.push(s('path', { d, class: cls }));
  for (let i = 0; i < 15; i++) { const o = i * 6; add(`M340 ${122 + o * 1.1}h${18 + (i % 3) * 3}l8 -6h${28 - (i % 3) * 3}`); if (i < 13) add(`M${212 + o * 1.3} 252v${26 + i * 2}l-${20 + i} ${20 + i}v${64 - i * 3}`); if (i < 10) add(`M${330 - o} 252v${52 + i * 5}l${70 + o} ${70 + o * .6}v${70 - o * .4}`); if (i < 9) add(`M196 ${130 + o * 1.4}h-${36 + i * 4}l-14 -14h-${40 - i * 2}`); if (i < 12) add(`M${478 + o} 548v${18 + (i % 4) * 5}`); if (i < 8) add(`M550 ${476 + o * 1.2}h${26 + (i % 2) * 6}l12 -12h30`); }
  for (let i = 0; i < 90; i++) { const x = 24 + (i * 97) % 596, y = 22 + (i * 173) % 566; lines.push(s('circle', { cx: x, cy: y, r: 1.6, class: 'via' })); }
  for (const [x, y] of [[22, 22], [618, 22], [22, 588], [618, 588], [22, 330], [618, 330]]) lines.push(s('circle', { cx: x, cy: y, r: 10, class: 'hole' }));
  for (const [x, y, w, d] of [[186, 98, 164, 164], ...(bays ? [[386, 82, bays * 25 + 8, 216]] : []), ...(cards ? [[90, 392, 342, 24], [90, 476, 342, 24]] : []), ...(stick ? [[198, 306, 146, 34]] : []), [464, 462, 94, 94]]) lines.push(s('rect', { x, y, width: w, height: d, rx: 3, class: 'print' }));
  const say = (x, y, text, size = 9) => s('text', { x, y, 'font-size': size, class: 'silk' }, text);
  return s('svg', { viewBox: '0 0 640 610', class: 'copper' }, lines, say(92, cards ? 452 : 552, name, 22), bays ? say(388, 306, 'DIMM') : null, cards ? [say(90, 386, 'PCIEX16_1'), say(90, 470, 'PCIEX16_2'), say(560, 352, 'ATX_PWR')] : null, stick ? say(198, 302, 'M2_1') : null, say(186, 92, S.hw.cpu.socket || 'CPU'), cards ? say(566, 520, 'SATA') : null);
}
export function board({ all, ids, node, items }) {
  const { t } = S.L, w = S.hw, solid = (id, ...boxes) => node(id, 'solid ' + id, ...boxes), many = (n, make) => Array.from({ length: n }, (_, i) => make(i));
  const inside = S.disks.filter((d) => d.bus === 'NVMe' || d.bus === 'Apple Fabric'), rest = S.disks.filter((d) => !inside.includes(d)).slice(0, 6), gear = (w.devices ?? []).length, screens = all.screens?.shapes.length ?? 0;
  const bays = w.memory.fixed ? 0 : Math.min(4, Math.max(2, w.memory.slots || w.memory.modules.length)), full = (i) => (bays === 4 && w.memory.modules.length === 2 ? i % 2 === 1 : i < w.memory.modules.length), sticker = (...text) => h('span', { class: 'sticker' }, text.map((x) => h('b', { text: x })));
  // A desktop has slots and a big power plug. A laptop or a Mac has its parts soldered, so its board is drawn without them.
  const desk = !w.laptop && !w.memory.fixed, own = w.gpus.filter((g) => !builtIn(g.name)), slotted = desk && own.length > 0, short = (g) => g.name.replace(/^(NVIDIA|AMD|Intel(\(R\))?) /, '').replace(/\((R|TM)\)/g, ''), sealed = inside.length > 0 && inside.every((d) => d.bus === 'Apple Fabric'), joined = desk ? [] : w.gpus.filter((g) => builtIn(g.name)), fans = Math.min(3, Math.max(2, S.fans.find((x) => x.of === 'gpu')?.count ?? 2));
  const where = {
    cpu: () => solid('cpu', box('plate', 196, 108, 144, 144, 5), ...(desk ? [box('sink', 212, 124, 112, 112, 44), box('blower', 209, 121, 118, 118, 24, { top: fan(9) })] : [box('chip big', 206, 126, joined.length ? 78 : 124, 108, 9, { top: sticker(...printed(w.cpu.name)) })])),
    memory: () => solid('memory', ...(w.memory.fixed ? [box('chip', 396, 128, 54, 54, 7), box('chip', 396, 196, 54, 54, 7)] : many(bays, (i) => [box('slot', 394 + i * 25, 88, 15, 204, 8), full(i) ? box('ram', 398 + i * 25, 94, 7, 192, 62, { left: sticker(w.memory.modules[i % w.memory.modules.length]?.type || 'DDR'), right: sticker(w.memory.modules[i % w.memory.modules.length]?.type || 'DDR') }) : null]).flat())),
    graphics: () => solid('graphics', ...(slotted ? own.slice(0, 2).flatMap((g, i) => { const y = i * 84, back = i ? 24 : 40; return [box('slot', 96, 398 + y, 330, 13, 9), box('back', 62, 356 + y + 40 - back, 384, 4, 124), box('shroud of-' + g.vendor, 62, 360 + y + 40 - back, 384, back, 124, { front: h('span', { class: 'face' }, many(fans, () => fan(11))), top: h('span', { class: 'glow-name', text: short(g) }) }), box('bracket', 56, 352 + y + 40 - back, 5, back + 12, 138)]; }) : [joined.length ? box('chip big die', 288, 126, 46, 108, 9, { top: sticker('GPU') }) : null, ...w.gpus.filter((g) => !joined.includes(g)).slice(0, 2).map((g, i) => box('chip big of-' + g.vendor, 120 + i * 130, 396, 96, 96, 9, { top: sticker(...printed(g.name)) }))])),
    storage: () => solid('storage', ...sealed ? many(2, (i) => box('chip', 206 + i * 66, 306, 54, 44, 7, { top: sticker('SSD') })) : many(Math.min(inside.length, 4), (i) => box('m2', i < 2 ? 206 : 440, (i < 2 ? 312 : 318) + (i % 2) * 34, 130, 22, 5, { top: sticker('M.2 NVMe') })), ...rest.map((d, i) => box(d.kind === 'hdd' ? 'hdd' : 'ssd', 700 + Math.floor(i / 3) * 130, 252 + (i % 3) * 118, 116, 98, d.kind === 'hdd' ? 26 : 9, { top: [sticker(d.volumes[0]?.name || '', S.L.f.size(d.size)), h('i', { class: 'disc' })] }))),
    board: () => solid('board', box('chipset', 472, 470, 78, 78, 12, { top: sticker(w.board.maker.split(' ')[0].slice(0, 8) || 'PCH') }), box('vrm', 150, 100, 34, 158, 32), box('vrm', 192, 42, 152, 38, 32), ...(desk ? [box('power', 584, 356, 24, 118, 20), box('power', 96, 26, 52, 24, 20)] : []), ...many(7, (i) => box('cap', 356 + (i % 2) * 14, 92 + i * 24, 10, 10, 15)), ...many(4, (i) => box('cap', 360 + i * 16, 60, 10, 10, 15)), ...(desk || rest.length ? many(4, (i) => box('sata', 592, 494 + i * 23, 34, 17, 14)) : []), sealed ? null : box('coin', 500, 392, 44, 44, 5, { top: sticker('CR2032') }), desk && own.length < 2 ? box('slot', 96, 482, 330, 13, 9) : null),
    system: () => solid('system', box('chip', 436, 556, 40, 30, 6, { top: sticker(sealed ? 'ROM' : 'BIOS') })),
    network: () => solid('network', box('cover', 16, 230, 44, 52, 52), box('port', -6, 236, 66, 42, 38, { left: h('u', { class: 'rj' }) }), box('chip', 92, 282, 34, 34, 5)),
    audio: () => solid('audio', box('port', -6, 288, 48, 74, 38, { left: h('span', { class: 'jacks' }, many(6, () => h('u'))) }), box('chip', 40, 560, 28, 28, 5)),
    devices: () => solid('devices', box('cover', 16, 84, 44, 142, 52), ...many(Math.min(3, Math.max(1, Math.ceil(gear / 2))), (i) => box('port usb', -6, 92 + i * 46, 56, 38, 38, { left: h('span', { class: 'usb-in' }, h('u'), h('u')) }))),
    screens: () => solid('screens', ...(slotted ? many(Math.min(4, Math.max(1, screens)), (i) => box('plug', 44, 366, 14, 24, 14)) : [box('port', -6, 372, 52, 34, 26, { left: h('u', { class: 'rj' }) })])),
    battery: () => solid('battery', box('cell', 60, 640, 520, 70, 14, { top: sticker('Li-ion') })) };
  // Each drive outside the board has its cable to the board.
  const cables = s('svg', { viewBox: '0 0 1000 610', class: 'cables', 'aria-hidden': 'true' }, rest.map((d, i) => { const x = 700 + Math.floor(i / 3) * 130, y = 252 + (i % 3) * 118 + (i > 2 ? 14 : 62), from = 502 + (i % 4) * 23, d1 = `M626 ${from}C${668 + i * 6} ${from} ${650 + i * 5} ${y} ${i > 2 ? 690 : x} ${y}${i > 2 ? `H${x}` : ''}`; return [s('path', { d: d1, class: 'cable-of' }), s('path', { d: d1, class: 'cable-light' })]; }).flat()), floor = h('div', { class: 'floor', 'aria-hidden': 'true' });
  const plane = h('div', { class: 'plane' }, floor, h('div', { class: 'pcb', 'aria-hidden': 'true' }, copper(w.board.model.replace(/ \(.*/, '').slice(0, 22) || w.system.model, bays, desk, !sealed)), cables, ids.filter((id) => where[id]).map((id) => where[id]())), scene = radios('scene', plane), signs = h('div', { class: 'signs' });
  plane.querySelectorAll('.plug').forEach((p, i) => p.style.setProperty('--lift', `${10 + i * 26}px`)); if (S.fans.some((x) => x.of !== 'gpu' && x.rpm > 0)) plane.classList.add('cpu-turns'); if (S.fans.some((x) => x.of === 'gpu' && (x.rpm || x.percent))) plane.classList.add('gpu-turns');
  const el = h('div', { class: 'board3d' }, scene, signs, h('p', { class: 'quiet hint-line', text: t('boardHint') }));
  // The same names again as flat labels, so they can always be read and reached.
  const tags = new Map(ids.map((id) => [id, h('button', { class: 'chip-tag', tabindex: -1, 'data-hue': all[id].hue, 'aria-hidden': 'true', onclick: () => (id === S.part ? look(id) : items.get(id).click()) }, icon(id), h('span', { text: t(id) }), h('b'))])); signs.append(...tags.values());
  const whole = h('button', { class: 'plain outlined small whole', text: t('wholeBoard'), hidden: true, onclick: () => home() }); el.append(whole);
  const HOME = [52, 34], SIDES = { devices: [58, -46], network: [58, -46], audio: [58, -40], screens: [60, -52], memory: [56, 58], graphics: [62, 22], cpu: [48, 40], storage: [46, 26] };
  let [rx, rz] = board.view ?? HOME, from = null, moved = false, zoom = 1, close = 1, at = [0, 0];
  const turn = () => { const k = zoom * close; plane.style.transform = `translate(-50%, -50%) scale3d(${k}, ${k}, ${k}) rotateX(${rx}deg) rotateZ(${rz}deg) translate3d(${-at[0]}px, ${-at[1]}px, 0)`; board.view = [rx, rz]; whole.hidden = close === 1 && rx === HOME[0] && rz === HOME[1]; };
  const home = () => { close = 1; at = [0, 0]; [rx, rz] = HOME; turn(); };
  /** Takes the camera to a part, from the side where it is best seen. */
  function look(id) {
    const boxes = [...items.get(id).querySelectorAll('.box')].map((b) => ['--x', '--y', '--w', '--d'].map((k) => parseFloat(b.style.getPropertyValue(k)))); if (!boxes.length) return home();
    const x0 = Math.min(...boxes.map((b) => b[0])), x1 = Math.max(...boxes.map((b) => b[0] + b[2])), y0 = Math.min(...boxes.map((b) => b[1])), y1 = Math.max(...boxes.map((b) => b[1] + b[3])), wide = Math.max(x1 - x0, y1 - y0);
    close = Math.min(1.9, Math.max(1.12, 740 / (wide + 170))); at = [((x0 + x1) / 2 - 415) * .9, ((y0 + y1) / 2 - 305) * .9]; [rx, rz] = SIDES[id] ?? HOME; turn();
  }
  scene.addEventListener('pointerdown', (e) => { from = [e.clientX, e.clientY, rx, rz]; moved = false; });
  scene.addEventListener('pointermove', (e) => { if (!from) return; if (!e.buttons) { from = null; return; }   // let go outside the window
    const dx = e.clientX - from[0], dy = e.clientY - from[1]; if (!moved && Math.hypot(dx, dy) < 5) return; if (!moved) { moved = true; scene.setPointerCapture(e.pointerId); scene.classList.add('held'); } rz = from[3] - dx * .35; rx = Math.min(80, Math.max(12, from[2] - dy * .3)); turn(); });
  for (const n of ['pointerup', 'pointercancel']) scene.addEventListener(n, () => { from = null; scene.classList.remove('held'); });
  scene.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  scene.addEventListener('dblclick', home);
  // It comes in turning, already in its place.
  if (motion()) { const end = rz; zoom = .62; rz -= 38; turn(); rz = end; board.view = [rx, rz]; } else turn();
  const size = new ResizeObserver(() => { zoom = Math.max(.3, Math.min(1.7, scene.clientWidth / 1100, scene.clientHeight / 690)); turn(); }); size.observe(scene);
  const mark = (id) => { for (const [n, b] of tags) b.classList.toggle('on', n === id); }; mark(S.part); if (motion()) scene.classList.add('arrive');
  /** What is happening right now, on the label of each part. */
  const update = () => { const f = S.L.f, hot = (list) => { const v = list.map((x) => x.temp).filter((x) => x != null); return v.length ? `${f.degrees(Math.max(...v))}°` : ''; }, say = { cpu: hot(S.heat.filter((x) => x.kind === 'cpu')) || (S.load.cpu != null ? `${Math.round(S.load.cpu * 100)}%` : ''), graphics: hot(S.heat.filter((x) => x.kind === 'gpu')), storage: hot(S.disks), memory: S.load.memory != null ? `${Math.round(S.load.memory * 100)}%` : '' }; for (const [id, b] of tags) put(b.lastChild, say[id] ?? ''); };
  update();
  return { el, pick(id) { mark(id); look(id); }, update, destroy: () => size.disconnect() };
}

// ---------- pie ----------
export function pie({ all, ids, node, items }) {
  const { t } = S.L, n = ids.length, ring = s('svg', { viewBox: '0 0 400 400', class: 'hw-ring', 'aria-hidden': 'true' }), arcs = new Map(), inner = s('g'), buttons = [];
  ids.forEach((id, i) => {
    const a = -Math.PI / 2 + i / n * 2 * Math.PI + .02, b = -Math.PI / 2 + (i + 1) / n * 2 * Math.PI - .02, m = (a + b) / 2, p = s('path', { d: slice(142, 194, a, b), class: 'arc-of', 'data-hue': all[id].hue, onclick: () => items.get(id).click() }); p.style.setProperty('--dx', `${Math.cos(m) * 6}px`); p.style.setProperty('--dy', `${Math.sin(m) * 6}px`); arcs.set(id, p); ring.append(p);
    buttons.push(Object.assign(node(id, 'on-ring', icon(id), h('span', { text: t(id === 'storage' ? 's_disks' : id) })), { style: `left:${50 + Math.cos(m) * 42}%;top:${50 + Math.sin(m) * 42}%`, title: t(id) }));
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
