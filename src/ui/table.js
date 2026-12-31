import { h, icon } from './dom.js';
import { S } from './app.js';
/** Every chart can also be read as a table. */
export function tableButton(data) {
  return h('button', { class: 'plain small', text: S.L.t('table'), onclick: () => {
    const d = document.getElementById('dialog'), { title, head, rows } = data();
    d.className = 'table'; d.replaceChildren(h('header', {}, h('h2', { text: title }), h('button', { class: 'icon', 'aria-label': S.L.t('close'), onclick: () => d.close() }, icon('close'))),
      h('div', { class: 'scroll', tabindex: 0 }, h('table', {}, h('thead', {}, h('tr', {}, head.map((x) => h('th', { scope: 'col', text: x })))), h('tbody', {}, rows.slice(-240).reverse().map((r) => h('tr', {}, r.map((x) => h('td', { text: x }))))))));
    d.showModal();
  } });
}
