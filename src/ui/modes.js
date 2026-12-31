// The ways a page can be drawn. The choice is kept for next time.
import { h, icon } from './dom.js';
import { S, change, hintFor, render, save } from './app.js';
import { HW_MODES, TEMP_MODES } from '../shared/sections.js';

const LISTS = { tempMode: TEMP_MODES, hwMode: HW_MODES };
async function choose(kind, mode, focus = false) {
  if (S.settings[kind] === mode) return;
  await save({ [kind]: mode }); await change('fade', render); if (focus) document.querySelector(`.modes [data-mode=${mode}]`)?.focus();
}
export const nextMode = (kind) => { const list = LISTS[kind]; return choose(kind, list[(list.indexOf(S.settings[kind]) + 1) % list.length]); };
export function picker(kind) {
  const { t } = S.L, list = LISTS[kind], now = S.settings[kind], el = h('div', { class: 'modes', role: 'radiogroup', 'aria-label': t('viewAs') }, list.map((m) => h('button', { role: 'radio', 'data-mode': m, 'aria-checked': String(m === now), 'aria-label': t('m_' + m), title: `${t('m_' + m)} (X)`, tabindex: m === now ? 0 : -1, onclick: () => choose(kind, m, true) }, icon('m_' + m), h('span', { text: t('m_' + m) }))), hintFor('mode'));
  el.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); choose(kind, list[(list.indexOf(now) + d + list.length) % list.length], true); } });
  return el;
}
