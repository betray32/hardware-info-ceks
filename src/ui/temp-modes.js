// Four more ways to look at the same temperatures. Each one gets the readings from the page and only draws them.
import { h, s, icon, put } from './dom.js';
import { S, motion } from './app.js';
import { Chart } from './chart.js';
import { fanName } from './view-temperature.js';
import { heatLevel } from '../shared/analyze.js';

const COLD = 15;
/** How far along the way from cold to its limit something is, from 0 to 1. Without a thermometer, how much is in use. */
export const share = (x) => (x.temp == null ? x.load ?? 0 : Math.min(1, Math.max(.02, (x.temp - COLD) / (x.limit - COLD))));
const STOPS = [[0, [20, 180, 255]], [.4, [29, 235, 200]], [.62, [140, 240, 110]], [.78, [255, 209, 90]], [.9, [255, 146, 74]], [1, [255, 77, 109]]];
/** Blue when cold, green, yellow, and red at the limit. */
export function heatColor(p) {
  const i = Math.max(1, STOPS.findIndex(([at]) => at >= p)), [a, x] = STOPS[i - 1], [b, y] = STOPS[i], k = Math.min(1, Math.max(0, (p - a) / (b - a)));
  return `rgb(${x.map((v, n) => Math.round(v + (y[n] - v) * k)).join(' ')})`;
}
const reading = (x, f) => (x.temp != null ? `${f.degrees(x.temp)}°` : x.load != null ? `${Math.round(x.load * 100)}%` : '–');
const group = (c, items, props) => {   // a set of things of which one is chosen, also with the arrows
  const el = h('div', { role: 'radiogroup', 'aria-label': S.L.t('temperature'), ...props }, [...items.values()]);
  el.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); step(c, items, d); items.get(S.selected)?.focus(); });
  return el;
};
const step = (c, items, d) => { const ids = [...items.keys()], n = ids.indexOf(S.selected) + d; c.pick(ids[(n + ids.length) % ids.length]); };
const mark = (items) => { for (const [id, b] of items) { const on = id === S.selected; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; } };

/** What is chosen, in words and numbers. */
function chosen(c, line = false) {
  const chart = line ? new Chart({ series: [{ key: 'v', name: S.L.t('temperature'), color: '--hue' }], seconds: 600, step: 5, format: (v) => (c.now().temp == null ? `${Math.round(v)}%` : S.L.f.temp(v)), label: S.L.t('last', 10), range: (pts) => { const v = pts.map((p) => p.v), top = Math.max(...v, 30), low = Math.floor((Math.min(...v, top - 10) - 3) / 10) * 10, one = [5, 10, 20].find((n) => low + n * 4 >= top + 2) ?? 25; return [low, low + one * 4]; } }) : null, side = h('div', { class: 'side-line' }, h('h2', { text: S.L.t('last', 10) }), chart?.el); if (chart) { chart.waitText = S.L.t('collecting'); chart.ago = (n) => S.L.t('ago', n); } let seen = '';
  const { t, f } = S.L, name = h('h1'), where = h('p', { class: 'where' }), big = h('strong', { class: 'huge' }), state = h('span', { class: 'state' }), limit = h('p', { class: 'limit' }), low = h('dd'), high = h('dd'), use = h('dd'), used = h('div', {}, h('dt', { text: t('inUse') }), use);
  return { el: h('section', { class: 'panel chosen' }, h('div', { class: 'big-read' }, big, state), h('div', { class: 'words' }, name, where, limit), h('dl', { class: 'extremes' }, h('div', {}, h('dt', { text: t('lowest') }), low), h('div', {}, h('dt', { text: t('highest') }), high), used), chart ? side : null), destroy: () => chart?.destroy(), update() {
    if (chart) { const y = c.now(), pts = c.past(y), next = `${y.id} ${pts.at(-1)?.at}`; if (next !== seen) { seen = next; side.dataset.hue = y.section; chart.set(pts, false); } }
    const x = c.now(), v = c.past(x).map((p) => p.v), level = heatLevel(x.temp, x.limit), say = x.temp == null ? (n) => `${Math.round(n)}%` : f.temp;
    put(name, c.title(x)); put(where, c.place(x)); put(big, reading(x, f)); put(state, x.temp == null ? t(x.load != null ? 'inUse' : x.asleep ? 'asleep' : 'noSensor') : t(level)); state.className = `state ${{ normal: 'good', warm: 'watch', hot: 'bad' }[level] ?? ''}`;
    put(limit, c.note(x)); put(low, v.length ? say(Math.min(...v)) : '–'); put(high, v.length ? say(Math.max(...v)) : '–'); used.hidden = x.temp == null || x.load == null; if (!used.hidden) put(use, `${Math.round(x.load * 100)}%`);
  } };
}

/** Everything that has a thermometer on one chart, with the chosen one standing out. */
function together(c) {
  const list = c.all().filter((x) => x.temp != null), { t, f } = S.L; if (!list.length) return { el: '', update() {}, destroy() {} };
  const chart = new Chart({ series: list.map((x) => ({ key: x.id, name: c.short(x), color: '--h-' + x.section })), seconds: 600, step: 5, format: (v) => f.temp(v), label: t('last', 10), thin: true,
    range: (pts) => { const v = pts.flatMap((p) => list.map((x) => p[x.id]).filter((n) => n != null)), top = Math.max(...v, 40), low = Math.floor((Math.min(...v, 40) - 3) / 10) * 10, one = [5, 10, 20, 40].find((n) => low + n * 4 >= top + 3) ?? 50; return [low, low + one * 4]; } });
  chart.waitText = t('collecting'); chart.ago = (n) => t('ago', n);
  const merged = () => { const at = new Map(); for (const x of list) for (const p of S.history.get('t' + x.id) ?? []) { if (!at.has(p.at)) at.set(p.at, { at: p.at }); at.get(p.at)[x.id] = p.v; } return [...at.values()].sort((a, b) => a.at - b.at); };
  let last = null;
  return { el: h('section', { class: 'panel history' }, h('header', {}, h('h2', { text: t('allTogether') }), h('ul', { class: 'keys-of' }, [...new Set(list.map((x) => x.section))].map((x) => h('li', { 'data-hue': x }, h('i'), t('s_' + x))))), chart.el),
    mark: () => chart.strong(S.selected), update(live) { const now = merged(), end = now.at(-1)?.at; if (end !== last || !live) { chart.set(now, live && motion()); last = end; } }, destroy: () => chart.destroy() };
}

// ---------- columns ----------
export function bars(c) {
  const items = new Map(), parts = new Map(), { f } = S.L;
  for (const x of c.all()) {
    const value = h('strong'), fill = h('i', { class: 'fill' }), name = h('b'), tube = h('div', { class: 'tube' }, h('div', { class: 'cells' }, fill), x.temp == null ? null : h('span', { class: 'top-mark', title: S.L.t('limit') }));
    items.set(x.id, h('button', { class: 'column', role: 'radio', 'data-hue': x.section, onclick: () => c.pick(x.id) }, value, tube, icon(x.kind), name, h('span', { text: c.title(x), title: c.title(x) }))); parts.set(x.id, { value, fill, name });
  }
  const line = together(c), info = chosen(c);
  return { el: [group(c, items, { class: 'panel columns', style: `--n:${items.size}` }), info.el, line.el], build() { mark(items); line.mark?.(); }, update(live) {
    for (const x of c.all()) { const p = parts.get(x.id); if (!p) continue; put(p.value, reading(x, f)); put(p.name, c.short(x)); p.fill.style.clipPath = `inset(${(100 - share(x) * 100).toFixed(1)}% 0 0 0)`; items.get(x.id).dataset.level = heatLevel(x.temp, x.limit) ?? 'used'; }
    info.update(); line.update(live);
  }, move: (dx, dy) => step(c, items, dx || dy), destroy: () => line.destroy() };
}

// ---------- pie ----------
const at = (r, a) => `${(200 + r * Math.cos(a)).toFixed(2)} ${(200 + r * Math.sin(a)).toFixed(2)}`;
export const slice = (r0, r1, a, b) => (b - a >= 6.28 ? `M${at(r1, a)}A${r1} ${r1} 0 1 1 ${at(r1, a + Math.PI)}A${r1} ${r1} 0 1 1 ${at(r1, a)}Z${r0 ? `M${at(r0, a)}A${r0} ${r0} 0 1 0 ${at(r0, a + Math.PI)}A${r0} ${r0} 0 1 0 ${at(r0, a)}Z` : ''}` : `M${at(r0, a)}L${at(r1, a)}A${r1} ${r1} 0 ${b - a > Math.PI ? 1 : 0} 1 ${at(r1, b)}L${at(r0, b)}${r0 ? `A${r0} ${r0} 0 ${b - a > Math.PI ? 1 : 0} 0 ${at(r0, a)}` : ''}Z`);
/** A ring that is full as far as something is in use. */
export function donut(hue, label) {
  const arc = s('circle', { class: 'arc', cx: 50, cy: 50, r: 40, pathLength: 100 }), text = h('strong'), under = h('span', { text: label });
  return { el: h('div', { class: 'donut', 'data-hue': hue }, h('div', { class: 'ring-box' }, s('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }, s('circle', { class: 'track', cx: 50, cy: 50, r: 40 }), arc), text), under), set(part, say) { arc.style.strokeDashoffset = String(100 - Math.min(1, Math.max(0, part)) * 100); put(text, say ?? `${Math.round(part * 100)}%`); }, name: (x) => put(under, x) };
}
export function pie(c) {
  const list = c.all(), n = list.length, items = new Map(), shapes = new Map(), { t, f } = S.L, wide = 2 * Math.PI / n, gap = n > 1 ? .035 : 0;
  const svg = s('svg', { viewBox: '-26 -26 452 452', class: 'polar', role: 'radiogroup', 'aria-label': t('temperature') }, [60, 110, 160].map((r) => s('circle', { class: 'guide', cx: 200, cy: 200, r })), s('circle', { class: 'edge-line', cx: 200, cy: 200, r: 200 }));
  list.forEach((x, i) => {
    const a = -Math.PI / 2 + i * wide + gap / 2, b = a + wide - gap, m = (a + b) / 2, shape = s('path', { class: 'petal' }), back = s('path', { class: 'petal-back', d: slice(46, 196, a, b) }), value = s('text', { 'text-anchor': 'middle' }), pic = icon(x.kind);
    pic.setAttribute('width', 22); pic.setAttribute('height', 22);
    const g = s('g', { class: 'petal-of', role: 'radio', 'data-hue': x.section, onclick: () => c.pick(x.id) }, back, shape, pic, value, s('title', { text: `${c.short(x)}, ${c.title(x)}` })); items.set(x.id, g); shapes.set(x.id, { shape, value, pic, a, b, m, g }); svg.append(g);
  });
  svg.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); step(c, items, d); items.get(S.selected).focus(); } });
  const center = h('div', { class: 'pie-core' }), num = h('strong'), what = h('span'); center.append(num, what);
  const rings = new Map(list.filter((x) => x.section !== 'disks' && x.load != null).map((x) => [x.id, donut(x.section, t('s_' + x.section))])), info = chosen(c);
  const rows = new Map(list.map((x) => { const v = h('strong'), bar = h('i'), b = h('button', { 'data-hue': x.section, onclick: () => c.pick(x.id) }, h('i', { class: 'dot' }), h('span', { text: c.short(x), title: c.title(x) }), h('div', { class: 'meter' }, bar), v); return [x.id, { b, v, bar }]; }));
  return { el: [h('section', { class: 'panel pie-box' }, h('div', { class: 'pie-wrap' }, svg, center), h('p', { class: 'quiet', text: t('pieNote') })), info.el, h('section', { class: 'panel shares' }, rings.size ? [h('h2', { text: t('inUse') }), h('div', { class: 'donuts' }, [...rings.values()].map((r) => r.el))] : null, h('div', { class: 'rows' }, [...rows.values()].map((r) => r.b)))],
    build() { mark(items); for (const [id, r] of rows) r.b.setAttribute('aria-pressed', String(id === S.selected)); if (items.has(S.selected)) svg.append(items.get(S.selected)); }, update() {
      for (const x of c.all()) {
        const p = shapes.get(x.id); if (!p) continue; const r = 46 + share(x) * 150; p.shape.setAttribute('d', slice(46, r, p.a, p.b)); p.g.dataset.level = heatLevel(x.temp, x.limit) ?? 'used'; put(p.value, reading(x, f));
        const place = Math.max(84, r - 27), px = n === 1 ? 200 : 200 + place * Math.cos(p.m), py = n === 1 ? 330 : 200 + place * Math.sin(p.m), edge = r > 160 ? 214 : 176; p.value.setAttribute('x', px); p.value.setAttribute('y', py + 7); p.pic.setAttribute('x', 200 + edge * Math.cos(p.m) - 11); p.pic.setAttribute('y', 200 + edge * Math.sin(p.m) - 11);
        rings.get(x.id)?.set(x.load ?? 0); const q = rows.get(x.id); put(q.v, reading(x, f)); q.bar.style.transform = `scaleX(${share(x)})`;
      }
      const x = c.now(); put(num, reading(x, f)); put(what, c.short(x)); info.update();
    }, move: (dx, dy) => step(c, items, dx || dy), destroy() {} };
}

// ---------- inside the case ----------
/** Where each thing sits, in hundredths of the drawing: left, top, width, height. */
const TOWER = { cpu: [17, 13, 17, 25], memory: [37, 9, 11, 33], gpu: [8, 50, 50, 17], nvme: [17, 42, 25, 5.5], bay: [69, 10, 23, 78] }, SLIM = { cpu: [36, 20, 22, 26], gpu: [36, 48, 22, 18], memory: [60, 20, 11, 46], nvme: [10, 24, 20, 13], bay: [10, 44, 20, 40] };
export function inside(c) {
  const slim = S.mac || S.hw?.laptop || S.hw?.memory.fixed, spot = slim ? SLIM : TOWER, { f } = S.L, items = new Map(), parts = new Map(), list = c.all();
  const count = {}, fits = (x) => (x.section !== 'disks' ? x.section : x.bus === 'NVMe' || x.bus === 'Apple Fabric' ? 'nvme' : 'bay'), of = (k) => list.filter((x) => fits(x) === k).length;
  const box = h('div', { class: 'tower' + (slim ? ' slim' : ''), role: 'radiogroup', 'aria-label': S.L.t('temperature') }, h('div', { class: 'plate', 'aria-hidden': 'true' }), slim ? null : h('div', { class: 'supply', 'aria-hidden': 'true' }), h('div', { class: 'air', 'aria-hidden': 'true' }, Array.from({ length: 9 }, (_, i) => h('i', { style: `--i:${i}` }))));
  for (const x of list) {
    const k = fits(x), i = count[k] = (count[k] ?? -1) + 1, n = of(k); let [l, tp, w, ht] = spot[k];
    if (k === 'bay') { const each = Math.min(19, ht / n); tp += i * each; ht = each - 2; } else if (k === 'nvme') { tp += slim ? i * (ht + 2) : 0; if (!slim && i) { l += 28 * i; w = 20; } } else if (n > 1) { ht = ht / n - 1; tp += i * (ht + 1); }
    const value = h('strong'), name = h('span', { class: 'tag-name' }), deco = k === 'memory' ? h('div', { class: 'sticks', 'aria-hidden': 'true' }, Array.from({ length: Math.min(4, S.hw?.memory.modules.length || 2) }, () => h('i'))) : k === 'gpu' ? h('div', { class: 'gpu-fans', 'aria-hidden': 'true' }) : k === 'cpu' ? h('div', { class: 'fins', 'aria-hidden': 'true' }) : k === 'bay' ? h('div', { class: 'platter', 'aria-hidden': 'true' }) : null;
    const b = h('button', { class: 'inner ' + k + (x.kind === 'hdd' ? ' hdd' : ''), role: 'radio', title: c.title(x), style: `left:${l}%;top:${tp}%;width:${w}%;height:${ht}%`, onclick: () => c.pick(x.id) }, deco, h('div', { class: 'tag' }, value, name)); items.set(x.id, b); parts.set(x.id, { value, name }); box.append(b);
  }
  box.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); step(c, items, d); items.get(S.selected)?.focus(); } });
  const card = box.querySelector('.gpu-fans'), gpuFan = S.fans.find((x) => x.of === 'gpu'); if (card && gpuFan) for (let i = 0; i < Math.min(3, Math.max(1, gpuFan.count)); i++) card.append(c.fans.blade(i && gpuFan.at ? gpuFan.id + i : gpuFan.id));
  S.fans.filter((x) => x.of !== 'gpu').slice(0, 4).forEach((x, i) => box.append(h('div', { class: 'case-fan', title: fanName(x), style: slim ? `left:${76 + i * 11}%;top:22%` : `left:${[51, 51, 2, 58.5][i]}%;top:${[10, 30, 14, 20][i]}%` }, c.fans.blade(x.id), c.fans.text(x.id))));
  const info = chosen(c, true), air = box.querySelector('.air');
  return { el: [h('section', { class: 'panel tower-box' }, box, h('div', { class: 'scale' }, h('span', { text: S.L.t('cold') }), h('i'), h('span', { text: S.L.t('limit') }))), info.el], build() { mark(items); }, update() {
    for (const x of c.all()) { const p = parts.get(x.id), b = items.get(x.id); if (!p) continue; put(p.value, reading(x, f)); put(p.name, c.short(x)); b.style.setProperty('--heat', x.temp == null ? '#6f7fd0' : heatColor(share(x))); }
    const turning = S.fans.some((x) => (x.rpm ?? x.percent) > 0); air.classList.toggle('on', turning && motion()); info.update();
  }, move: (dx, dy) => step(c, items, dx || dy), destroy: () => info.destroy() };
}

// ---------- map of the last minutes ----------
export function heat(c) {
  const { t, f } = S.L, items = new Map(), rows = new Map(), COLS = 60; let every = heat.every ?? 10, last = 0;
  const tip = h('p', { class: 'quiet heat-tip', role: 'status', text: t('heatHint') }), info = chosen(c, true);
  const grid = h('div', { class: 'heat-rows', style: `--n:${c.all().length}`, role: 'radiogroup', 'aria-label': t('temperature') });
  for (const x of c.all()) {
    const value = h('strong'), name = h('b'), cells = h('div', { class: 'heat-cells' }, Array.from({ length: COLS }, (_, i) => h('i', { 'data-i': i }))), b = h('button', { class: 'heat-row', role: 'radio', 'data-hue': x.section, onclick: () => c.pick(x.id) }, icon(x.kind), h('span', { class: 'who' }, name, h('span', { text: c.title(x), title: c.title(x) })), cells, value);
    cells.addEventListener('pointerover', (e) => { const i = e.target.dataset?.i, v = i != null && rows.get(x.id).data[i]; if (v != null && v !== false) put(tip, `${c.short(x)}: ${x.temp == null ? `${Math.round(v)}%` : f.temp(v)}, ${t('ago', (COLS - 1 - i) * every)}`); });
    items.set(x.id, b); rows.set(x.id, { value, name, cells, data: [] }); grid.append(b);
  }
  grid.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); step(c, items, d); items.get(S.selected).focus(); } });
  const axis = h('div', { class: 'heat-axis' }), spans = h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t('span') });
  const draw = () => {
    spans.replaceChildren(...[[10, t('minutes', 10)], [60, t('hoursN', 1)]].map(([n, text]) => h('button', { role: 'radio', 'aria-checked': String(n === every), text, onclick: () => { every = heat.every = n; draw(); paint(); } })));
    axis.replaceChildren(...[1, .75, .5, .25, 0].map((p) => h('span', { text: p ? t('ago', Math.round(p * COLS * every)) : t('now') })));
  };
  const paint = () => {
    const end = Math.floor(Date.now() / 1000 / every);
    for (const x of c.all()) {
      const r = rows.get(x.id); if (!r) continue; const sum = Array(COLS).fill(0), n = Array(COLS).fill(0);
      for (const p of c.past(x)) { const i = COLS - 1 - (end - Math.floor(p.at / 1000 / every)); if (i >= 0 && i < COLS) { sum[i] += p.v; n[i]++; } }
      r.data = sum.map((v, i) => (n[i] ? v / n[i] : null));
      r.data.forEach((v, i) => { const color = v == null ? '' : x.temp == null ? `color-mix(in srgb, var(--hue) ${Math.round(12 + v * .8)}%, #0a0e40)` : heatColor(share({ ...x, temp: v })), cell = r.cells.children[i]; if (cell.dataset.c !== color) { cell.dataset.c = color; cell.style.background = color; } });
    }
  };
  draw();
  return { el: [h('section', { class: 'panel heat-box' }, h('header', {}, h('h2', { text: t('m_heat') }), h('span', { class: 'gap' }), spans), grid, axis, h('footer', {}, tip, h('div', { class: 'scale' }, h('span', { text: t('cold') }), h('i'), h('span', { text: t('limit') })))), info.el], build() { mark(items); }, update(live) {
    for (const x of c.all()) { const r = rows.get(x.id); if (r) { put(r.value, reading(x, f)); put(r.name, c.short(x)); } }
    if (!live || Date.now() - last > 4000) { last = Date.now(); paint(); } info.update();
  }, move: (dx, dy) => step(c, items, dy || dx), destroy: () => info.destroy() };
}
