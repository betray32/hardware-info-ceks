import { h, s, icon, put, still } from './dom.js';
import { Dial } from './dial.js';
import { Chart } from './chart.js';
import { S, change, hintFor, motion, partName, render, save, spinner, toast, watched } from './app.js';
import { heatLevel } from '../shared/analyze.js';
import { SECTIONS, toggled } from '../shared/sections.js';
import { tableButton } from './table.js';
import { picker } from './modes.js';
import { bars, heat, inside, pie } from './temp-modes.js';

const heatOf = (x) => (x.temp == null ? -999 : x.temp - x.limit);
/** How hard each part is working, from 0 to 1, to give the drawings their pace. */
const work = (x) => (x.section !== 'disks' ? x.load ?? 0 : x.perf ? Math.max(Math.min(1, (x.perf.r + x.perf.w) / (x.kind === 'hdd' ? 2e8 : 2e9)), (x.perf.active ?? 0) * .5) : 0);

export function temperatureView() {
  const { t, f } = S.L, shown = S.settings.show, all = () => watched().filter((x) => shown.includes(x.section));
  const list = all();
  if (!list.length) return { el: h('div', { class: 'temperature' }, sections(), h('div', { class: 'empty' }, icon('hdd'), h('p', { text: t('noDisks') }))) };
  if (!list.some((x) => x.id === S.selected)) S.selected = [...list].sort((a, b) => heatOf(b) - heatOf(a))[0].id;
  const now = () => all().find((x) => x.id === S.selected) ?? all()[0], title = partName;
  /** What its chart draws: degrees, or how much is in use when it has no thermometer. */
  const usage = (x) => x.temp == null && x.load != null, past = (x) => S.history.get((usage(x) ? 'u' : 't') + x.id) ?? [];
  const place = (x) => (x.volumes ? x.volumes.map((v) => [v.name, v.label].filter(Boolean).join(' ')).join(', ') || t(x.kind) : t('s_' + x.section));

  const note = (x) => (x.temp == null ? t(x.section === 'disks' ? (x.asleep ? 'asleepNote' : 'noSensorNote') : x.section === 'gpu' ? 'noHeatGpu' : S.reader.available && !S.reader.enabled ? 'noHeatYet' : x.section === 'memory' ? 'noHeatMemory' : 'noHeatHere') : t(x.limitKnown ? 'limitKnown' : 'limitUsual', f.temp(x.limit)));
  /** A name that fits under a small drawing. */
  const short = (x) => (x.section !== 'disks' ? t('s_' + x.section) : x.volumes?.map((v) => v.name).filter(Boolean).join(' ') || t(x.kind));
  const fans = fanPanel(), mode = S.settings.tempMode, c = { all, now, usage, past, place, title, note, short, fans, pick(id) { if (id === S.selected) return; S.selected = id; view.build(); view.update(false); } };
  const view = { dials, bars, pie, case: inside, heat }[mode](c); view.build();
  const top = sections(); top.append(h('span', { class: 'gap' }), picker('tempMode'));
  return { el: h('div', { class: 'temperature as-' + mode }, top, view.el, fans.el ?? ''), update(live) { view.update(live); fans.update(); }, move: view.move, destroy() { view.destroy(); } };
}
/** One large instrument with its history, and the rest around it. */
function dials(c) {
  const { all, now, usage, past, place, title, note } = c, { t, f } = S.L, list = all(), share = (v) => `${Math.round(v)}%`;
  let hero = null, chart = null, mode = false;
  const stage = h('div', { class: 'stage' }), name = h('h1'), use = h('p', { class: 'limit', hidden: true }), where = h('p', { class: 'where' }), limit = h('p', { class: 'limit' }), extremes = h('dl', { class: 'extremes' });
  const history = h('section', { class: 'panel history' });
  const small = new Map(), strip = h('div', { class: 'strip' + (list.length === 1 ? ' one' : list.length > 6 ? ' many' : ''), style: `--n:${Math.ceil(list.length / 2)}`, role: 'radiogroup', 'aria-label': t('temperature') });
  for (const x of list) {
    const dial = new Dial(x.kind), b = h('button', { class: 'source', role: 'radio', onclick: () => c.pick(x.id) }, dial.el, h('b'), h('span', { text: title(x), title: title(x) }));
    small.set(x.id, { dial, b, place: b.children[1] }); strip.append(b);
  }
  strip.addEventListener('keydown', (e) => { const ids = [...small.keys()], i = ids.indexOf(S.selected), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); c.pick(ids[(i + d + ids.length) % ids.length]); small.get(S.selected).b.focus(); } });

  /** One dial to a side, or to the row above or below. */
  function move(dx, dy) {
    const all = [...small.values()].map((x) => x.b), i = [...small.keys()].indexOf(S.selected), top = all[0].offsetTop, wide = Math.max(1, all.filter((b) => b.offsetTop === top).length), to = i + dx + dy * wide;
    if (all[to]) { c.pick([...small.keys()][to]); all[to].scrollIntoView({ block: 'nearest' }); }
  }
  function build() {
    const x = now(); hero = new Dial(x.kind, true); still(stage); stage.replaceChildren(hero.el);
    if (motion()) hero.el.animate({ opacity: [.2, 1] }, { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    chart?.destroy(); const used = usage(x); mode = used;
    chart = new Chart({
      series: [{ key: 'v', name: t(used ? 'inUse' : 'temperature'), color: '--read' }], seconds: 600, step: 5, line: used ? null : x.limit, label: `${t(used ? 'inUse' : 'temperature')}, ${title(x)}`, format: used ? share : (v) => f.temp(v),
      /* Four even steps of 5, 10 or 20 degrees that hold the readings, and the limit when it is near. */
      range: used ? () => [0, 100] : (pts) => { const v = pts.map((p) => p.v), top = Math.max(...v, 40), low = Math.min(...v, 40), need = Math.max(top + 4, x.limit - top < 30 ? x.limit + 2 : 0), base = Math.floor((low - 3) / 10) * 10, step = [5, 10, 20, 40].find((n) => base + n * 4 >= need) ?? 50; return [base, base + step * 4]; },
    });
    chart.limitText = `${t('limit')} ${f.temp(x.limit)}`; chart.waitText = t('collecting'); chart.ago = (s) => t('ago', s);
    history.replaceChildren(h('header', {}, h('h2', { text: used ? `${t('inUse')}, ${t('last', 10).toLowerCase()}` : t('last', 10) }), h('span', { class: 'gap' }), tableButton(() => ({ title: title(x), head: [t('time'), t(used ? 'inUse' : 'temperature')], rows: past(x).map((p) => [f.clock(p.at), used ? share(p.v) : f.temp(p.v)]) }))), chart.el);
    for (const [id, { b }] of small) { b.setAttribute('aria-checked', String(id === x.id)); b.tabIndex = id === x.id ? 0 : -1; }
  }
  function update(live) {
    const x = now(); if (usage(x) !== mode) build();   // its thermometer came or went
    const level = heatLevel(x.temp, x.limit), points = past(x), say = mode ? share : f.temp;
    put(name, title(x)); put(where, place(x)); put(limit, note(x));
    const more = x.temp != null && x.load != null; use.hidden = !more; if (more) put(use, t('usedNow', share(x.load * 100)));
    stage.dataset.level = level ?? 'none'; hero.set({ ...x, work: work(x) }, S.L, motion());
    const v = points.map((p) => p.v), key = v.length ? `${Math.min(...v)} ${Math.max(...v)}` : '';
    if (extremes.dataset.key !== key) { extremes.dataset.key = key; extremes.replaceChildren(...(v.length ? [[t('lowest'), Math.min(...v)], [t('highest'), Math.max(...v)]].map(([k, n]) => h('div', {}, h('dt', { text: k }), h('dd', { text: say(n) }))) : [])); }
    const last = points.at(-1)?.at; if (chart.lastAt !== last || !live) { chart.set(points, live && motion()); chart.lastAt = last; }
    for (const y of all()) { const e = small.get(y.id); if (e) { e.dial.set({ ...y, work: work(y) }, S.L, motion()); put(e.place, place(y)); } }
  }
  return { el: [h('section', { class: 'hero' }, stage, h('div', { class: 'words' }, name, where, limit, use, extremes)), h('div', { class: 'side' }, history, strip)], build, update, move, destroy: () => chart?.destroy() };
}

/** Changes what is watched. The focus stays where it was when a button asked for it. */
export async function watch(show, focus = null) {
  if (show.join() === S.settings.show.join()) return void (show.length === 1 && toast(S.L.t('lastSection')));
  await save({ show }); await change('fade', render); if (focus) document.querySelector(`[data-section=${focus}]`)?.focus();
}
/** The buttons that choose what to watch. Any mix works, and it is kept for next time. */
function sections() {
  const { t } = S.L, NAMES = { disks: 'storage', cpu: 'cpu', memory: 'memory', gpu: 'gpu' };
  return h('div', { class: 'sections', role: 'group', 'aria-label': t('watching') }, SECTIONS.map((x) => { const on = S.settings.show.includes(x);
    return h('button', { 'data-section': x, 'aria-pressed': String(on), title: on && S.settings.show.length === 1 ? t('lastSection') : null, onclick: () => watch(toggled(S.settings.show, x), x) }, icon(NAMES[x]), t('s_' + x), hintFor('section', x)); }),
    S.settings.show.length < SECTIONS.length ? h('button', { class: 'everything', 'data-section': 'all', text: t('s_all'), onclick: () => watch(SECTIONS, SECTIONS[0]) }) : null);
}

const fanUsual = (x) => (x.of === 'gpu' ? S.L.t('fanGpu', x.count, x.at) : x.name?.replace(/^Fan #/, S.L.t('fan') + ' ') || S.L.t('fan'));
/** What its speed means: why it rests, how hard it works, or where it is plugged in. */
function fanNote(x, stopped) {
  const { t } = S.L;
  if (x.of === 'case') return stopped ? t('fanHalt') : t('fanPlug', /#(\d+)$/.exec(x.name ?? '')?.[1]);
  if (!stopped) return x.percent == null ? '' : t('fanPower', x.percent);
  const card = x.of === 'gpu' && S.heat.find((y) => y.kind === 'gpu' && x.id.startsWith(y.id + 'fan')); return t(card && card.temp < 65 ? 'fanCool' : 'fanOff');
}
/** How a fan is called: the name it was given here, or what the part says. */
export const fanName = (x) => S.settings.fanNames[x.id] ?? fanUsual(x);
/** The name of a fan, which becomes a field when pressed. Left empty, it goes back to the usual one. */
let draft = null;   // what is being typed, in case the page is drawn again meanwhile
function fanLabel(x) {
  const { t } = S.L, box = h('div', { class: 'fan-name' });
  const show = (focus) => { const name = fanName(x), b = h('button', { class: 'plain', title: t('fanRename', name), 'aria-label': t('fanRename', name), onclick: () => edit(false) }, h('span', { text: name }), icon('edit')); box.replaceChildren(b); if (focus) b.focus(); };
  function edit(again) {
    const field = h('input', { type: 'text', maxlength: 30, spellcheck: 'false', 'aria-label': t('fanNamed'), placeholder: fanUsual(x) }); let done = false;
    field.value = draft?.id === x.id ? draft.text : S.settings.fanNames[x.id] ?? ''; draft = { id: x.id, text: field.value };
    field.addEventListener('input', () => { draft = { id: x.id, text: field.value }; });
    const end = (keep, focus) => {
      if (done || !field.isConnected) return; done = true; draft = null; const name = field.value.replace(/\s+/g, ' ').trim(), { [x.id]: was, ...rest } = S.settings.fanNames;
      if (keep && name !== (was ?? '')) save({ fanNames: name ? { ...rest, [x.id]: name } : rest });
      show(focus);
    };
    field.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.isComposing) return; if (e.key === 'Enter') end(true, true); else if (e.key === 'Escape') { e.preventDefault(); end(false, true); } });   // letters are not shortcuts here
    field.addEventListener('blur', () => end(true)); box.replaceChildren(field); if (again) requestAnimationFrame(() => { if (field.isConnected) field.focus(); }); else { field.focus(); field.select(); }
  }
  if (draft?.id === x.id) edit(true); else show(); return box;
}
function fanPanel() {
  const { t } = S.L, show = S.settings.show, chips = show.includes('cpu') || show.includes('memory'), mine = S.fans.filter((x) => (x.of === 'gpu' ? show.includes('gpu') : show.includes('cpu')));
  const rows = new Map(), more = new Map(), join = (id, what) => { if (!more.has(id)) more.set(id, []); more.get(id).push(what); };
  const turning = () => { const e = fanPicture(), spin = e.animate({ transform: ['rotate(0)', 'rotate(360deg)'] }, { duration: 1600, iterations: Infinity }); spin.pause(); return [e, spin]; };
  const blade = (id) => { const [e, spin] = turning(); join(id, { spin }); return e; }, text = (id) => { const value = h('span'); join(id, { value }); return value; };
  const update = () => {
    for (const x of S.fans) for (const r of [rows.get(x.id), ...(more.get(x.id) ?? [])]) {
      if (!r) continue; const still = x.rpm != null ? x.rpm < 1 : !x.percent; if (r.value) put(r.value, still ? t('stopped') : x.rpm != null ? t('rpm', S.L.f.n(Math.round(x.rpm))) : `${x.percent}%`);
      if (r.note) {
        put(r.note, fanNote(x, still)); const past = [...(S.history.get('f' + x.id) ?? []).map((p) => p.v), x.rpm ?? x.percent ?? 0], low = Math.min(...past), high = Math.max(...past), last = past.slice(-120), step = 120 / Math.max(1, last.length - 1);
        r.line.setAttribute('points', last.length > 1 && high > 0 ? last.map((v, i) => `${(i * step).toFixed(1)},${(15 - v / high * 13).toFixed(1)}`).join(' ') : '0,15 120,15');
        put(r.range, x.rpm != null && high > 0 && high - low >= 1 ? t('fanRange', S.L.f.n(Math.round(low)), S.L.f.n(Math.round(high))) : '');
      }
      if (!r.spin) continue; if (still || !motion()) r.spin.pause(); else { r.spin.updatePlaybackRate(x.rpm != null ? Math.min(4, .4 + x.rpm / 700) : .4 + x.percent / 28); r.spin.play(); }
    }
  };
  if (!mine.length && !chips) return { el: null, update, blade, text };
  const el = h('section', { class: 'panel fans' }, h('h2', { text: t('fans') }));
  const row = h('div', { class: 'fan-row' });
  for (const x of mine) {
    const [blades, spin] = turning(), note = h('small'), line = s('polyline'), range = h('small', { class: 'fan-range', title: t('fanRangeNote') });
    const value = h('strong'), e = h('div', { class: 'fan', 'data-hue': x.of === 'gpu' ? 'gpu' : 'cpu' }, h('div', { class: 'hoop' }, blades), h('div', {}, fanLabel(x), value, note, h('div', { class: 'fan-past' }, s('svg', { viewBox: '0 0 120 17', 'aria-hidden': 'true' }, line), range)));
    rows.set(x.id, { spin, value, note, line, range }); row.append(e);
  }
  if (mine.length) el.append(row);
  const cpu = S.reader.last?.cpu || S.reader.last?.fans.length;
  if (chips && S.reader.available && !S.reader.enabled) el.append(sensorsOffer());
  else if (chips && S.reader.enabled && S.reader.last && !cpu) el.append(h('p', { class: 'quiet', text: t('sensorsEmpty') }));
  else if (!mine.length) el.append(h('p', { class: 'quiet', text: t(S.fanless ? 'noFan' : 'noFans') }));
  return { el, update, blade, text };
}
function sensorsOffer() {
  const { t } = S.L, b = h('button', { class: 'plain outlined', text: t('sensorsOn'), onclick: () => switchSensors(true, b) });
  return h('div', { class: 'offer' }, icon('cpu'), h('div', {}, h('b', { text: t('sensorsTitle') }), h('p', { text: t('sensorsText') })), b);
}
export function fanPicture() { const blades = icon('fan'); blades.replaceChildren(); blades.setAttribute('class', 'blades'); blades.innerHTML = '<g fill="currentColor"><path d="M12 12C9 9 9 4 12.500 2.500 16 3.500 15 8 12 12z"/><path d="M12 12c3-3 8-3 9.500.500C20.500 16 16 15 12 12z"/><path d="M12 12c3 3 3 8-.500 9.500C8 20.500 9 16 12 12z"/><path d="M12 12c-3 3-8 3-9.500-.500C3.500 8 8 9 12 12z"/></g>'; return blades; }
export async function switchSensors(on, button) {
  const { t } = S.L; button.disabled = true; button.replaceChildren(spinner(16), t('sensorsWait'));
  const r = await host.call('reader-change', on).catch(() => ({ result: 'failed', enabled: S.reader.enabled }));
  S.reader.enabled = r.enabled; S.reader.last = null; toast(t(r.result === 'ok' ? (on ? 'sensorsReady' : 'sensorsGone') : r.result === 'no' ? 'sensorsNo' : 'sensorsFail', r.code)); render(); return r;
}
