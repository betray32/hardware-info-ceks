// Asked once in the life of the app: whether to add the reader of the processor, the memory and the case fans.
import { h, icon } from './dom.js';
import { S, save } from './app.js';
import { fanPicture, switchSensors } from './view-temperature.js';

/** Runs with every reading until it has been asked, so it waits for the opening and for any other dialog. */
export function welcome() {
  const d = document.getElementById('dialog'), { t } = S.L;
  if (S.settings.asked || !S.reader.available) return;
  if (S.reader.enabled) return void save({ asked: true });   // already on: turning it off later is an answer too
  if (d.open || document.hidden || !document.getElementById('splash').hidden) return;
  save({ asked: true });
  const later = h('button', { class: 'plain outlined', text: t('welcomeLater'), onclick: () => d.close() });
  const yes = h('button', { class: 'primary', text: t('sensorsOn'), onclick: async () => { later.disabled = true; await switchSensors(true, yes); d.close(); } });
  const title = h('h2', { id: 'welcome-title', tabindex: -1, text: t('welcomeTitle') });
  d.className = 'welcome'; delete d.dataset.page;
  d.replaceChildren(h('ul', {}, [[icon('cpu'), 'chip'], [icon('memory'), 's_memory'], [fanPicture(), 'fans']].map(([pic, name]) => h('li', {}, pic, h('span', { text: t(name) })))),
    title, h('p', { text: t('welcomeText') }), h('p', { class: 'quiet', text: t('welcomeNote') }), h('div', { class: 'answers' }, yes, later));
  d.setAttribute('aria-labelledby', 'welcome-title'); d.addEventListener('close', () => d.removeAttribute('aria-labelledby'), { once: true });
  d.showModal(); title.focus();
}
