import { h, icon } from './dom.js';
import { S, loadDevices, loadHardware, motion, spinner } from './app.js';
import { ORDER, cardsOf, driver, parts } from './parts.js';
import { picker } from './modes.js';
import { board, circuit, orbit, pie } from './hw-modes.js';

export function hardwareView() {
  const { t } = S.L;
  if (!S.hw) {
    if (S.hwState !== 'failed') { loadHardware(); return { el: h('div', { class: 'empty', role: 'status' }, spinner(64), h('p', { text: t('hwReading') })) }; }
    return { el: h('div', { class: 'empty' }, icon('bad'), h('p', { text: t('hwFail') }), h('button', { class: 'primary', text: t('retry'), onclick: () => { S.hwState = 'loading'; loadHardware(true); document.querySelector('#view .empty')?.replaceChildren(spinner(64), h('p', { text: t('hwReading') })); } })) };
  }
  loadDevices(); let looked = Date.now();
  const all = parts(), ids = ORDER.filter((id) => all[id]), items = new Map(), mode = S.settings.hwMode; if (!all[S.part]) S.part = 'cpu';
  /** The button of a part, which every drawing puts where it wants. */
  const node = (id, kind, ...inside) => {
    const p = all[id], b = h('button', { class: kind, role: 'radio', 'data-part': id, 'data-hue': p.hue, 'aria-checked': String(id === S.part), tabindex: id === S.part ? 0 : -1, 'aria-label': `${t(id)}: ${p.name}`, onclick: () => pick(id) }, inside);
    if (id === 'graphics' && S.hw.gpus.some((g) => driver(g).old)) b.append(h('i', { class: 'fresh', title: t('updateReady') }));
    items.set(id, b); return b;
  };
  const c = { all, ids, items, node, pick: (id) => pick(id) }, view = { circuit, board, pie, orbit }[mode](c);
  const detail = h('aside', { class: 'detail-side', 'aria-live': 'polite' }); let cards = null;
  function show() { const p = all[S.part]; cards = cardsOf(p); detail.replaceChildren(h('header', { 'data-hue': p.hue }, icon(S.part), h('div', {}, h('h1', { text: p.name }), h('p', { text: [t(S.part), p.cards.length > 1 ? t('cardsN', p.cards.length) : ''].filter(Boolean).join(', ') }))), cards.el); }
  function pick(id) {
    if (id === S.part) return; S.part = id;
    for (const [n, b] of items) { b.setAttribute('aria-checked', String(n === id)); b.tabIndex = n === id ? 0 : -1; }
    view.pick?.(id); show(); document.getElementById('view').scrollTop = 0; if (motion()) detail.querySelector('.cards').classList.add('deal');
  }
  function step(d) { pick(ids[(ids.indexOf(S.part) + d + ids.length) % ids.length]); return S.part; }
  const move = (dx, dy) => { if (view.move) view.move(dx, dy); else step(dx || dy); items.get(S.part)?.scrollIntoView({ block: 'nearest' }); };
  view.el.addEventListener('keydown', (e) => { const d = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; if (!d) return; e.preventDefault(); move(...d); items.get(S.part)?.focus(); });
  show();
  return { el: h('div', { class: 'hardware as-' + mode }, h('div', { class: 'sections' }, h('h2', { class: 'page-name', text: [S.hw.system.maker, S.hw.system.model].filter(Boolean).join(' ') || t('hardware') }), h('span', { class: 'gap' }), picker('hwMode')), h('div', { class: 'stage-side' }, view.el), detail), move, update() { cards?.update(); view.update?.(); if (Date.now() - looked > 5000) { looked = Date.now(); loadDevices(); } }, destroy: () => view.destroy?.() };
}
