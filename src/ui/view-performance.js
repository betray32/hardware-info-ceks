import { h, icon, put } from './dom.js';
import { Chart } from './chart.js';
import { S, motion, send, spinner } from './app.js';
import { speedKey, usualSpeed } from '../shared/analyze.js';
import { tableButton } from './table.js';

const TEST = 512 * 1024 * 1024;
export function performanceView() {
  const { t, f } = S.L;
  if (!S.disks.length) return { el: h('div', { class: 'empty' }, icon('hdd'), h('p', { text: t('noDisks') })) };
  const now = () => S.disks.find((d) => d.id === S.drive) ?? S.disks[0];
  const rows = new Map(), list = h('div', { class: 'drives', role: 'radiogroup', 'aria-label': t('storage') }), detail = h('div', { class: 'detail' });
  for (const d of S.disks) {
    const speed = h('strong'), level = h('i'), where = h('b');
    const b = h('button', { role: 'radio', onclick: () => pick(d.id) }, icon(d.kind), h('div', { class: 'who' }, where, h('span', { text: d.name, title: d.name })), speed, h('div', { class: 'pulse' }, level));
    rows.set(d.id, { b, speed, level, where }); list.append(b);
  }
  list.addEventListener('keydown', (e) => { const ids = [...rows.keys()], i = ids.indexOf(S.drive), d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); pick(ids[(i + d + ids.length) % ids.length]); rows.get(S.drive).b.focus(); } });
  let chart = null, live = {}, bench = null, facts = null, key = '';
  function pick(id) { if (id === S.drive) return; S.drive = id; S.driveChosen = true; build(); update(false); if (motion()) detail.animate({ opacity: [.2, 1], transform: ['translateX(10px)', 'none'] }, { duration: 240, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  function build() {
    const d = now(); chart?.destroy();
    chart = new Chart({ series: [{ key: 'r', name: t('reading'), color: '--read' }, { key: 'w', name: t('writing'), color: '--write' }], seconds: 120, step: 1, min: 1e6, format: (v) => f.speed(v), label: `${t('speedNow')}, ${d.name}` });
    chart.ago = (s) => t('ago', s);
    live = Object.fromEntries(['r', 'w', 'active', 'latency', 'iops', 'queue'].map((k) => [k, h('strong')]));
    const figure = (k, label) => h('div', {}, h('dt', { text: label }), h('dd', {}, live[k]));
    bench = h('section', { class: 'panel bench' }); facts = h('section', { class: 'panel facts' }); key = '';
    detail.replaceChildren(
      h('section', { class: 'panel flow' }, h('header', {}, h('div', { class: 'now read' }, h('i'), h('span', { text: t('reading') }), live.r), h('div', { class: 'now write' }, h('i'), h('span', { text: t('writing') }), live.w), h('span', { class: 'gap' }),
        tableButton(() => ({ title: d.name, head: [t('time'), t('reading'), t('writing')], rows: (S.history.get('p' + d.id) ?? []).map((p) => [f.clock(p.at), f.speed(p.r), f.speed(p.w)]) }))), chart.el,
      h('dl', { class: 'figures' }, S.mac ? null : figure('active', t('active')), figure('latency', t('latency')), figure('iops', t('iops')), figure('queue', t('queue')))),
      h('div', { class: 'pair' }, bench, facts));
    for (const [id, { b }] of rows) { b.setAttribute('aria-checked', String(id === d.id)); b.tabIndex = id === d.id ? 0 : -1; }
    speed();
  }
  function update(slide) {
    for (const d of S.disks) {
      const r = rows.get(d.id); if (!r) continue; const sum = d.perf ? d.perf.r + d.perf.w : 0;
      put(r.where, d.volumes.map((v) => [v.name, v.label].filter(Boolean).join(' ')).join(', ') || t(d.kind)); put(r.speed, d.asleep ? t('asleep') : sum < 1000 ? t('idle') : f.speed(sum));
      r.level.style.transform = `scaleX(${sum < 1000 ? 0 : Math.max(.02, Math.min(1, Math.sqrt(sum / (d.kind === 'hdd' ? 2.5e8 : 3e9))))})`;
    }
    const d = now(), p = d.perf;
    put(live.r, f.speed(p?.r ?? 0)); put(live.w, f.speed(p?.w ?? 0)); put(live.active, p?.active == null ? '–' : `${f.n(p.active * 100, p.active < .1 && p.active > .0005 ? 1 : 0)}%`);
    put(live.latency, p?.latency == null ? '–' : p.latency < 1 ? `${f.n(p.latency * 1000)} µs` : `${f.n(p.latency, p.latency < 10 ? 1 : 0)} ms`); put(live.iops, f.n(Math.round(p?.iops ?? 0))); put(live.queue, f.n(p?.queue ?? 0, 2));
    chart.set(S.history.get('p' + d.id) ?? [], slide && motion() && S.pace === 1000);
    const next = JSON.stringify([d.health, d.volumes, d.temp]); if (next !== key) { key = next; drawFacts(d); if (!bench.childElementCount || bench.dataset.root !== (d.volumes[0]?.root ?? '')) speed(); }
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
  let drawn = null;
  const move = (dx, dy) => { const ids = [...rows.keys()], to = ids[ids.indexOf(S.drive) + (dy || dx)]; if (to) { pick(to); rows.get(to).b.scrollIntoView({ block: 'nearest' }); } };
  const test = () => bench.querySelector('button:not(:disabled)')?.click();   // starts it, or stops the one that is running
  function speed() {
    const d = now(), root = d.volumes[0]?.root ?? '', mine = S.speed?.id === d.id ? S.speed : null, last = S.settings.speeds[speedKey(d)], usual = usualSpeed(d);
    bench.dataset.root = root;
    if (mine?.busy && drawn && bench.contains(drawn.el)) {   // only the numbers change while it runs
      put(drawn.phase, t('phase_' + mine.phase)); put(drawn.speed, mine.phase === 'random' ? `${f.n(Math.round((mine.speed ?? 0) / 4096))} IOPS` : f.speed(mine.speed ?? 0)); drawn.fill.style.transform = `scaleX(${mine.part ?? 0})`; return;
    }
    drawn = null; const head = h('header', {}, h('h2', { text: t('speedTest') }));
    if (mine?.busy) {
      drawn = { phase: h('span', { text: t('phase_' + (mine.phase ?? 'write')) }), speed: h('strong', { text: f.speed(0) }), fill: h('i') };
      drawn.el = h('div', { class: 'running' }, spinner(56), h('div', {}, drawn.phase, drawn.speed), h('div', { class: 'meter' }, drawn.fill));
      return bench.replaceChildren(head, drawn.el, h('button', { class: 'plain outlined', text: t('stop'), onclick: () => send({ type: 'stop' }) }));
    }
    const start = () => { S.speed = { id: d.id, key: speedKey(d), busy: true, phase: 'write' }; send({ type: 'speed', id: d.id, root }); speed(); };
    const top = last ? Math.max(last.read, last.write, usual?.[0] ?? 0) : 1;
    const bar = (name, v, color) => h('div', { class: 'result' }, h('span', { text: name }), h('strong', { text: f.speed(v) }), h('div', { class: 'meter' }, h('i', { style: `width:${v / top * 100}%;background:var(${color})` })));
    bench.replaceChildren(head, ...[
      mine?.error && h('p', { class: 'problem', role: 'alert' }, icon('watch'), t('err_' + mine.error)),
      last ? h('div', { class: 'results' }, bar(t('seqRead'), last.read, '--read'), bar(t('seqWrite'), last.write, '--write'), h('div', { class: 'result' }, h('span', { text: t('randRead') }), h('strong', { text: `${f.n(Math.round(last.random))} IOPS` }))) : h('p', { class: 'quiet', text: t('speedAbout', `${TEST / 2 ** 20} MB`) }),
      last && h('p', { class: 'quiet', text: [t('tested', f.when(last.at)), usual && t('usual', f.speed(usual[0]), f.speed(usual[1]))].filter(Boolean).join(' ') }),
      root ? h('button', { class: last ? 'plain outlined' : 'primary', disabled: !!S.speed?.busy, text: t(last ? 'speedAgain' : 'speedStart'), onclick: start }) : h('p', { class: 'quiet', text: t('noVolume') }),
    ].filter(Boolean));
  }
  build();
  return { el: h('div', { class: 'performance' }, list, detail), update, speed, move, test, destroy: () => chart.destroy() };
}
