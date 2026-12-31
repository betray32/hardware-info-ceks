import { h, icon, put } from './dom.js';
import { Dial } from './dial.js';
import { Chart } from './chart.js';
import { S, motion, chipName, render, spinner, toast } from './app.js';
import { heatLevel } from '../shared/analyze.js';
import { tableButton } from './table.js';

const heatOf = (x) => (x.temp == null ? -999 : x.temp - x.limit);
/** How hard each part is working, from 0 to 1, to give the drawings their pace. */
const work = (x) => (x.kind === 'gpu' ? (S.fans.find((f) => f.id === x.id + 'fan')?.percent ?? 0) / 100 : x.kind === 'cpu' ? .3 : x.perf ? Math.max(Math.min(1, (x.perf.r + x.perf.w) / (x.kind === 'hdd' ? 2e8 : 2e9)), (x.perf.active ?? 0) * .5) : 0);

export function temperatureView() {
  const { t, f } = S.L, all = () => [...S.disks, ...S.heat];
  const list = all();
  if (!list.length) return { el: h('div', { class: 'empty' }, icon('hdd'), h('p', { text: t('noDisks') })) };
  if (!list.some((x) => x.id === S.selected)) S.selected = [...list].sort((a, b) => heatOf(b) - heatOf(a))[0].id;
  const now = () => all().find((x) => x.id === S.selected) ?? all()[0], title = (x) => (x.kind === 'gpu' || x.kind === 'cpu' ? chipName(x) : x.name);
  const place = (x) => (x.volumes ? x.volumes.map((v) => [v.name, v.label].filter(Boolean).join(' ')).join(', ') || t(x.kind) : t(x.kind === 'gpu' ? 'graphics' : 'processor'));

  let hero = null, chart = null;
  const stage = h('div', { class: 'stage' }), name = h('h1'), where = h('p', { class: 'where' }), limit = h('p', { class: 'limit' }), extremes = h('dl', { class: 'extremes' });
  const history = h('section', { class: 'panel history' });
  const small = new Map(), strip = h('div', { class: 'strip', role: 'radiogroup', 'aria-label': t('temperature') });
  for (const x of list) {
    const dial = new Dial(x.kind), b = h('button', { class: 'source', role: 'radio', onclick: () => pick(x.id) }, dial.el, h('b'), h('span', { text: title(x), title: title(x) }));
    small.set(x.id, { dial, b, place: b.children[1] }); strip.append(b);
  }
  strip.addEventListener('keydown', (e) => { const ids = [...small.keys()], i = ids.indexOf(S.selected), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); pick(ids[(i + d + ids.length) % ids.length]); small.get(S.selected).b.focus(); } });

  function pick(id) { if (id === S.selected) return; S.selected = id; build(); update(false); }
  function build() {
    const x = now(); hero = new Dial(x.kind, true); stage.replaceChildren(hero.el);
    if (motion()) hero.el.animate({ opacity: [.2, 1] }, { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    chart?.destroy();
    chart = new Chart({
      series: [{ key: 'v', name: t('temperature'), color: '--read' }], seconds: 600, step: 5, line: x.limit, label: `${t('temperature')}, ${title(x)}`, format: (v) => f.temp(v),
      /* Four even steps of 5, 10 or 20 degrees that hold the readings, and the limit when it is near. */
      range: (pts) => { const v = pts.map((p) => p.v), top = Math.max(...v, 40), low = Math.min(...v, 40), need = Math.max(top + 4, x.limit - top < 30 ? x.limit + 2 : 0), base = Math.floor((low - 3) / 10) * 10, step = [5, 10, 20, 40].find((n) => base + n * 4 >= need) ?? 50; return [base, base + step * 4]; },
    });
    chart.limitText = `${t('limit')} ${f.temp(x.limit)}`; chart.waitText = t('collecting'); chart.ago = (s) => t('ago', s);
    history.replaceChildren(h('header', {}, h('h2', { text: t('last', 10) }), h('span', { class: 'gap' }), tableButton(() => ({ title: title(x), head: [t('time'), t('temperature')], rows: (S.history.get('t' + x.id) ?? []).map((p) => [f.clock(p.at), f.temp(p.v)]) }))), chart.el);
    for (const [id, { b }] of small) { b.setAttribute('aria-checked', String(id === x.id)); b.tabIndex = id === x.id ? 0 : -1; }
  }
  function update(live) {
    const x = now(), level = heatLevel(x.temp, x.limit), points = S.history.get('t' + x.id) ?? [];
    put(name, title(x)); put(where, place(x)); put(limit, x.temp == null ? t(x.asleep ? 'asleepNote' : 'noSensorNote') : t(x.limitKnown ? 'limitKnown' : 'limitUsual', f.temp(x.limit)));
    stage.dataset.level = level ?? 'none'; hero.set({ ...x, work: work(x) }, S.L, motion());
    const v = points.map((p) => p.v), key = v.length ? `${Math.min(...v)} ${Math.max(...v)}` : '';
    if (extremes.dataset.key !== key) { extremes.dataset.key = key; extremes.replaceChildren(...(v.length ? [[t('lowest'), Math.min(...v)], [t('highest'), Math.max(...v)]].map(([k, n]) => h('div', {}, h('dt', { text: k }), h('dd', { text: f.temp(n) }))) : [])); }
    const last = points.at(-1)?.at; if (chart.lastAt !== last || !live) { chart.set(points, live && motion()); chart.lastAt = last; }
    for (const y of all()) { const e = small.get(y.id); if (e) { e.dial.set({ ...y, work: work(y) }, S.L, motion()); put(e.place, place(y)); } }
    fans.update();
  }
  const fans = fanPanel();
  build();
  return { el: h('div', { class: 'temperature' }, h('section', { class: 'hero' }, stage, h('div', { class: 'words' }, name, where, limit, extremes)), h('div', { class: 'side' }, history, strip), fans.el), update, destroy: () => chart.destroy() };
}

function fanPanel() {
  const { t } = S.L, rows = new Map(), el = h('section', { class: 'panel fans' }, h('h2', { text: t('fans') }));
  const row = h('div', { class: 'fan-row' });
  for (const x of S.fans) {
    const blades = icon('fan'); blades.replaceChildren(); blades.setAttribute('class', 'blades'); blades.innerHTML = '<g fill="currentColor"><path d="M12 12C9 9 9 4 12.500 2.500 16 3.500 15 8 12 12z"/><path d="M12 12c3-3 8-3 9.500.500C20.500 16 16 15 12 12z"/><path d="M12 12c3 3 3 8-.500 9.500C8 20.500 9 16 12 12z"/><path d="M12 12c-3 3-8 3-9.500-.500C3.500 8 8 9 12 12z"/></g>';
    const spin = blades.animate({ transform: ['rotate(0)', 'rotate(360deg)'] }, { duration: 1600, iterations: Infinity }); spin.pause();
    const value = h('strong'), e = h('div', { class: 'fan' }, blades, h('div', {}, value, h('span', { text: x.of === 'gpu' ? t('fanGpu', x.count) : x.name || t('fan') })));
    rows.set(x.id, { spin, value }); row.append(e);
  }
  if (S.fans.length) el.append(row);
  const cpu = S.reader.last?.cpu || S.reader.last?.fans.length;
  if (S.reader.available && !S.reader.enabled) el.append(sensorsOffer());
  else if (S.reader.enabled && S.reader.last && !cpu) el.append(h('p', { class: 'quiet', text: t('sensorsEmpty') }));
  else if (!S.fans.length) el.append(h('p', { class: 'quiet', text: t(S.fanless ? 'noFan' : 'noFans') }));
  return { el, update() {
    for (const x of S.fans) {
      const r = rows.get(x.id); if (!r) continue;
      const still = x.rpm != null ? x.rpm < 1 : !x.percent; put(r.value, still ? t('stopped') : x.rpm != null ? t('rpm', S.L.f.n(Math.round(x.rpm))) : `${x.percent}%`);
      if (still || !motion()) r.spin.pause(); else { r.spin.updatePlaybackRate(x.rpm != null ? Math.min(4, .4 + x.rpm / 700) : .4 + x.percent / 28); r.spin.play(); }
    }
  } };
}
function sensorsOffer() {
  const { t } = S.L, b = h('button', { class: 'plain outlined', text: t('sensorsOn'), onclick: () => switchSensors(true, b) });
  return h('div', { class: 'offer' }, icon('cpu'), h('div', {}, h('b', { text: t('sensorsTitle') }), h('p', { text: t('sensorsText') })), b);
}
export async function switchSensors(on, button) {
  const { t } = S.L; button.disabled = true; button.replaceChildren(spinner(16), t('sensorsWait'));
  const r = await host.call('reader-change', on).catch(() => ({ result: 'failed', enabled: S.reader.enabled }));
  S.reader.enabled = r.enabled; S.reader.last = null; toast(t(r.result === 'ok' ? (on ? 'sensorsReady' : 'sensorsGone') : r.result === 'no' ? 'sensorsNo' : 'sensorsFail')); render(); return r;
}
