// The instrument of a part: its temperature on an arc that ends at its limit, around a drawing of the part.
// The moving layer is a picture of its own, so the graphics card turns it and the page is not painted again.
import { h, s, put } from './dom.js';
import { tracks } from './art.js';
import { heatLevel } from '../shared/analyze.js';

const COLD = 15, SWEEP = 270, R = 140;
const point = (r, a) => [150 + r * Math.cos(a * Math.PI / 180), 150 + r * Math.sin(a * Math.PI / 180)].map((n) => n.toFixed(2)).join(' ');
const arc = (r, from, to) => `M${point(r, from)}A${r} ${r} 0 ${to - from > 180 ? 1 : 0} 1 ${point(r, to)}`;
const tone = (x) => (x > .7 ? 'var(--t1)' : x > .35 ? 'var(--t2)' : 'var(--t3)');

function drawing(kind) {
  const svg = s('svg', { viewBox: '0 0 300 300', class: 'rotor', 'aria-hidden': 'true' });
  if (kind === 'hdd') for (const t of tracks([114, 101, 88, 75], 5, 150)) svg.append(s('path', { d: t.d, style: `stroke:${tone(t.tone)}`, 'stroke-width': 6, opacity: .85 }));
  else if (kind === 'gpu') for (let i = 0; i < 9; i++) { const a = i * 40; svg.append(s('path', { d: `M${point(66, a)}Q${point(98, a + 4)} ${point(116, a + 28)}A116 116 0 0 1 ${point(116, a + 38)}Q${point(94, a + 24)} ${point(66, a + 22)}Z`, style: `fill:${tone((i * .37) % 1)};stroke:none`, opacity: .75 })); }
  else for (let i = 0; i < 16; i++) {   // chips: cells joined to the centre by traces
    const a = i * 22.5, long = i % 2 === 0, r = long ? 110 : 90, [x, y] = point(r, a).split(' ').map(Number), z = long ? 16 : 11;
    svg.append(s('path', { d: `M${point(66, a)}L${point(r - z / 2, a)}`, style: `stroke:var(${long ? '--t2' : '--t3'})`, 'stroke-width': long ? 4 : 3 }), s('rect', { class: 'cell', style: `--i:${(i * 7) % 16};fill:${tone(long ? .9 : .5)}`, x: x - z / 2, y: y - z / 2, width: z, height: z, rx: 3 }));
  }
  return svg;
}

export class Dial {
  #turn = null; #rate = -1;
  constructor(kind, big = false) {
    // The small ones move only for real work. Turning them all, all the time, costs more than everything else here.
    this.floor = big ? .002 : kind === 'hdd' || kind === 'gpu' ? .08 : kind === 'memory' ? 2 : .4;
    this.kind = kind;
    this.fill = s('path', { class: 'fill', d: arc(R, 135, 135 + SWEEP), pathLength: 100 });
    this.number = h('strong'); this.word = h('span');
    this.rotor = drawing(kind);
    this.el = h('div', { class: 'dial' + (big ? ' big' : ''), 'data-kind': kind }, this.rotor,
      s('svg', { viewBox: '0 0 300 300', class: 'gauge', 'aria-hidden': 'true' }, s('path', { class: 'rail', d: arc(R, 135, 135 + SWEEP) }), this.fill, s('path', { class: 'mark', d: `M${point(R - 9, 45)}L${point(R + 9, 45)}` })),
      h('div', { class: 'hub' }, this.number, this.word));
    if (kind === 'hdd' || kind === 'gpu') { this.#turn = this.rotor.animate({ transform: ['rotate(0deg)', 'rotate(360deg)'] }, { duration: 4000, iterations: Infinity }); this.#turn.pause(); }
  }
  /** work: 0 at rest to 1 flat out. It moves only while the part is doing something. */
  set({ temp, limit, asleep, load = null, work = 0 }, { t, f }, motion) {
    const used = temp == null && load != null, level = heatLevel(temp, limit) ?? (used ? 'used' : 'none'), part = used ? Math.max(.01, load) : temp == null ? 0 : Math.min(1, Math.max(.02, (temp - COLD) / (limit - COLD)));
    if (this.el.dataset.level !== level) this.el.dataset.level = level;
    this.fill.style.strokeDashoffset = String(100 - part * 100);
    put(this.number, used ? `${Math.round(load * 100)}%` : temp == null ? '–' : `${f.degrees(temp)}°`);
    put(this.word, used ? t('inUse') : temp == null ? t(asleep ? 'asleep' : 'noSensor') : t(level));
    const rate = !motion || work < this.floor ? 0 : Math.round((.25 + Math.sqrt(work) * 2.2) * 10) / 10;
    if (rate === this.#rate) return; this.#rate = rate;
    if (this.#turn) { if (rate) { this.#turn.updatePlaybackRate(rate); if (this.#turn.playState !== 'running') this.#turn.play(); } else this.#turn.pause(); }
    else { this.rotor.classList.toggle('busy', rate > 0); this.rotor.style.setProperty('--pace', `${(1.8 / Math.max(rate, .4)).toFixed(2)}s`); }
  }
}
