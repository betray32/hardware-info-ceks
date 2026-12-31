// A line chart over time, in vectors. It is drawn once per reading; between readings the browser slides the lines
// while the grid stays still.
import { h, s, put } from './dom.js';

/** A round top whose quarters are round too, so the labels of the axis are exact. */
const nice = (max) => { const p = 10 ** Math.floor(Math.log10(max)); return [1, 2, 4, 6, 8, 10].map((n) => n * p).find((n) => n >= max) ?? max; };
let ids = 0;

export class Chart {
  #points = []; #slide = null; #hover = null; #box = { w: 0, h: 0 };
  /** series: [{ key, name, color }]; format writes a value; range fixes the scale or null; line is a limit to mark. */
  constructor({ series, seconds, step, format, range = null, line = null, min = 1, label, thin = false }) {
    this.thin = thin; Object.assign(this, { series, seconds, step, format, range, line, min });
    const id = 'c' + ++ids, sharp = { 'shape-rendering': 'crispEdges' };
    this.rules = [0, 1, 2, 3, 4].map(() => s('line', { class: 'rule', x1: 0, x2: '100%', ...sharp })); this.top = s('line', { class: 'top', x1: 0, x2: '100%', ...sharp });
    this.shapes = series.map((x, i) => ({ area: s('path', { fill: `url(#${id}${i})` }), line: s('path', { class: 'line', style: `stroke:var(${x.color})` }) }));
    const shade = series.map((x, i) => s('linearGradient', { id: id + i, x1: 0, x2: 0, y1: 0, y2: 1 }, s('stop', { offset: 0, style: `stop-color:var(${x.color});stop-opacity:.32` }), s('stop', { offset: 1, style: `stop-color:var(${x.color});stop-opacity:.02` })));
    this.moving = s('svg', { class: 'moving' + (thin ? ' thin' : ''), 'aria-hidden': 'true' }, s('defs', {}, shade), this.shapes.map((x) => [x.area, x.line]));
    this.axis = h('div', { class: 'axis' }); this.cross = h('i', { class: 'cross', hidden: true }); this.tip = h('div', { class: 'chart-tip', hidden: true }); this.wait = h('p', { class: 'wait', hidden: true });
    this.mark = h('span', { class: 'limit-tag', hidden: true });
    this.plot = h('div', { class: 'plot', role: 'img', 'aria-label': label, tabindex: 0 }, s('svg', { class: 'grid', 'aria-hidden': 'true' }, this.rules), this.moving, s('svg', { class: 'grid', 'aria-hidden': 'true' }, this.top), this.wait, this.cross, this.mark);
    this.el = h('div', { class: 'chart' }, this.axis, this.plot, this.tip);
    this.plot.addEventListener('pointermove', (e) => this.#point(e.clientX - this.plot.getBoundingClientRect().x)); this.plot.addEventListener('pointerleave', () => this.#leave());
    this.plot.addEventListener('keydown', (e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); this.#point((this.#hover ?? this.#box.w) + (e.key === 'ArrowLeft' ? -1 : 1) * Math.max(6, this.#box.w / this.seconds * this.step)); });
    this.plot.addEventListener('blur', () => this.#leave());
    this.watch = new ResizeObserver(() => { const w = this.plot.clientWidth, t = this.plot.clientHeight; if (w && (w !== this.#box.w || t !== this.#box.h)) { this.#box = { w, h: t }; this.draw(); } });
    this.watch.observe(this.plot);
  }
  /** With many lines, one stands out and only it is filled. */
  strong(key) { this.series.forEach((x, i) => { const on = x.key === key; this.shapes[i].line.classList.toggle('strong', on); this.shapes[i].area.style.display = on || !this.thin ? '' : 'none'; if (on) this.moving.append(this.shapes[i].area, this.shapes[i].line); }); }
  destroy() { this.watch.disconnect(); this.#slide?.cancel(); }
  set(points, slide = false) { this.#points = points; this.draw(slide); }
  draw(slide = false) {
    const { w, h: height } = this.#box; if (!w) return;
    const pts = this.#points; this.end = pts.at(-1)?.at ?? Date.now();
    const from = this.end - (this.seconds + this.step * 2) * 1000, seen = pts.filter((p) => p.at >= from);
    let lo = 0, hi = this.min;
    if (this.range) [lo, hi] = this.range(seen); else { for (const p of seen) for (const x of this.series) if (p[x.key] > hi) hi = p[x.key]; hi = nice(hi); }
    // The slide ends on a whole pixel of the screen, so the lines come to rest sharp.
    const dpr = devicePixelRatio, step = Math.max(1, Math.round(w / this.seconds * this.step * dpr)) / dpr, wide = w + step;
    this.moving.setAttribute('width', wide); this.moving.setAttribute('height', height);
    const x = (at) => w - (this.end - at) / 1000 / this.seconds * w + (slide ? step : 0), y = (v) => height - 2 - (v - lo) / (hi - lo) * (height - 4);
    this.rules.forEach((r, i) => { const at = Math.round(y(lo + (hi - lo) * i / 4)) - .5; r.setAttribute('y1', at); r.setAttribute('y2', at); });
    this.series.forEach((one, i) => {
      const runs = []; let run = null, last = null;
      for (const p of seen) { if (p[one.key] == null || (last && p.at - last.at > 15000)) run = null; if (p[one.key] != null) { if (!run) runs.push(run = []); run.push(`${x(p.at).toFixed(1)} ${y(p[one.key]).toFixed(1)}`); } last = p; }
      this.shapes[i].line.setAttribute('d', runs.map((r) => (r.length > 1 ? 'M' + r.join('L') : `M${r[0]}h.01`)).join(''));
      this.shapes[i].area.setAttribute('d', runs.filter((r) => r.length > 1).map((r) => `M${r[0].split(' ')[0]} ${height}L${r.join('L')}L${r.at(-1).split(' ')[0]} ${height}Z`).join(''));
    });
    const limit = this.line != null && this.line >= lo && this.line <= hi; this.top.style.display = limit ? '' : 'none'; this.mark.hidden = !limit;
    if (limit) { const at = Math.round(y(this.line)); this.top.setAttribute('y1', at); this.top.setAttribute('y2', at); this.mark.style.top = `${at}px`; put(this.mark, this.limitText); }
    this.wait.hidden = !this.waitText || (seen.length > 1 && this.end - seen[0].at > 45000); put(this.wait, this.waitText ?? '');
    const marks = [4, 3, 2, 1, 0].map((i) => this.format(lo + (hi - lo) * i / 4)); if (this.axis.dataset.now !== marks.join()) { this.axis.dataset.now = marks.join(); this.axis.replaceChildren(...marks.map((m) => h('span', { text: m }))); }
    this.#slide?.cancel(); this.#slide = slide ? this.moving.animate({ transform: ['translateX(0)', `translateX(${-step}px)`] }, { duration: this.step * 1000, fill: 'forwards', easing: this.step < 5 ? 'linear' : `steps(${Math.max(1, Math.round(step * dpr))})` }) : null;
    if (this.#hover != null) this.#point(this.#hover);
  }
  #point(x) {
    const { w } = this.#box; if (!w) return; x = Math.min(w, Math.max(0, x)); const at = this.end - (w - x) / w * this.seconds * 1000;
    let best = null; for (const p of this.#points) if (!best || Math.abs(p.at - at) < Math.abs(best.at - at)) best = p;
    if (!best || Math.abs(best.at - at) > 15000) return this.#leave();
    this.#hover = x; this.cross.hidden = this.tip.hidden = false; this.cross.style.transform = `translateX(${Math.round(x)}px)`;
    this.tip.replaceChildren(h('b', { text: this.ago(Math.round((this.end - best.at) / 1000)) }), ...this.series.map((one) => h('span', {}, h('i', { style: `background:var(${one.color})` }), `${one.name} `, h('strong', { text: best[one.key] == null ? '–' : this.format(best[one.key], true) }))));
    this.tip.style.left = `${Math.round(this.plot.offsetLeft + x)}px`; this.tip.style.translate = x > w / 2 ? 'calc(-100% - 12px) 0' : '12px 0';
  }
  #leave() { this.#hover = null; this.cross.hidden = this.tip.hidden = true; }
}
