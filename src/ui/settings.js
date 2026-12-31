import { h, icon } from './dom.js';
import { versionsPage } from './parts.js';
import { S, change, loadHardware, loadLatest, motion, pin, press, render, save, setLanguage } from './app.js';
import { switchSensors } from './view-temperature.js';
import { GROUPS, KEYS, cap, written } from './keys.js';

const PAGES = ['look', 'watch', 'versions', 'keys', 'info'], PICS = { versions: 'versions', look: 'look', watch: 'temperature', keys: 'keys', info: 'tip' };
const ROWS = ['1234567890', 'QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
/** Shortcuts that go together take one line of the list. */
const RANGES = { section: 'k_sectionAny', only: 'k_onlyAny', page: 'k_pageAny', move: 'k_moveAny' };
let page = 'look';
export const settingsPage = () => page;

export function settingsDialog(again = false, to = null) {
  const d = document.getElementById('dialog'), { t } = S.L, x = S.settings; if (to) page = to;
  const choose = (key, options, done) => h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t({ lang: 'language', units: 'units', start: 'startView' }[key]) }, options.map(([v, text]) => h('button', { role: 'radio', 'aria-checked': String(x[key] === v), 'data-key': key + v, text, onclick: async () => { if (S.settings[key] === v) return; await done(v); d.querySelector(`[data-key="${key + v}"]`)?.focus(); } })));
  const toggle = (key, done) => { const b = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(x[key]), 'aria-label': t(key), onclick: async () => { await (key === 'top' ? pin(!S.settings.top) : save({ [key]: !S.settings[key] })); b.setAttribute('aria-checked', String(S.settings[key])); done?.(); } }, h('i')); return b; };
  const row = (name, control, note) => h('div', { class: 'row' }, h('div', {}, h('b', { text: t(name) }), note ? h('small', { text: note }) : null), control);
  const sensors = S.reader.available ? h('button', { class: S.reader.enabled ? 'plain outlined' : 'primary', text: t(S.reader.enabled ? 'sensorsOff' : 'sensorsOn'), onclick: (e) => switchSensors(!S.reader.enabled, e.currentTarget).then(() => { if (d.open) settingsDialog(true); }) }) : null;
  const pages = {
    look: () => [
      row('language', choose('lang', [['auto', t('auto')], ['es', 'Español'], ['en', 'English']], setLanguage)),
      row('units', choose('units', [['c', '°C'], ['f', '°F']], async (units) => { await save({ units }); await change('fade', () => { render(); settingsDialog(true); }); })),
      row('startView', choose('start', ['temperature', 'hardware', 'performance', 'report'].map((v) => [v, t(v)]), async (start) => { await save({ start }); settingsDialog(true); })),
      row('splash', toggle('splash')), row('motion', toggle('motion', render))],
    versions: () => versionsPage(loadLatest),
    watch: () => [row('tray', toggle('tray'), t('trayText')), row('top', toggle('top'), t('topText')), row('notices', toggle('notices'), t('noticesText')), row('alerts', toggle('alerts'), t('alertsText')), ...(sensors ? [row('extra', sensors, t('sensorsText'))] : [])],
    keys: keyMap,
    info: () => [h('div', { class: 'about' }, h('div', { class: 'logo' }, document.querySelector('#mark svg').cloneNode(true)), h('h3', { text: 'CekTemp+' }), h('p', { text: t('version', S.version) }), h('p', { class: 'quiet', text: t('aboutText') }), h('p', { class: 'quiet', text: t('credits') }), h('button', { class: 'plain outlined', text: t('code'), onclick: () => host.call('open', 'code') }))],
  };
  const body = h('div', { class: 'settings-page', role: 'tabpanel', id: 'settings-page', 'aria-labelledby': 'set-' + page }, pages[page]());
  const show = (p, focus) => { page = p; settingsDialog(true); if (motion()) d.querySelector('.settings-page').animate({ opacity: [0, 1], transform: ['translateX(10px)', 'none'] }, { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }); if (focus) d.querySelector('#set-' + p).focus(); };
  const nav = h('nav', { role: 'tablist', 'aria-label': t('settings') }, PAGES.map((p) => h('button', { role: 'tab', id: 'set-' + p, 'aria-controls': 'settings-page', 'aria-selected': String(p === page), tabindex: p === page ? 0 : -1, onclick: () => show(p, true) }, icon(PICS[p]), h('span', { text: t('set_' + p) }))));
  nav.addEventListener('keydown', (e) => { const i = PAGES.indexOf(page), n = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (n) { e.preventDefault(); show(PAGES[(i + n + PAGES.length) % PAGES.length], true); } });
  d.className = 'settings'; d.dataset.page = page;
  d.replaceChildren(h('header', {}, h('h2', { text: t('settings') }), h('button', { class: 'icon', 'aria-label': t('close'), onclick: () => d.close() }, icon('close'))), h('div', { class: 'settings-body' }, nav, body));
  if (page === 'versions' && !S.hw) loadHardware().then(() => { if (d.open && page === 'versions') settingsDialog(true); });
  if (!d.open) { d.showModal(); d.querySelector('#set-' + page).focus(); }
}

/** A keyboard where the keys that do something are lit. Point at one, or press it, to see what it does. */
function keyMap() {
  const { t } = S.L, mod = { alt: S.mac ? '⌥' : 'Alt', shift: S.mac ? '⇧' : 'Shift' }, of = (c) => KEYS.filter((k) => k.cap === c);
  const name = (k) => t('k_' + k.id, k.id === 'section' || k.id === 'only' ? t('s_' + k.arg) : k.id === 'page' ? t(k.arg) : k.arg);
  const caps = new Map(), say = h('div', { class: 'key-say', role: 'status' }), hint = () => say.replaceChildren(h('span', { class: 'quiet', text: t('keysHint').replace('Alt', mod.alt) }));
  const tell = (c) => {
    for (const [n, b] of caps) b.classList.toggle('lit', n === c);
    const mine = of(c); if (!mine.length) return hint();
    say.replaceChildren(...mine.map((k) => h('span', {}, h('kbd', { text: written(k, S.mac) }), name(k))));
  };
  const key = (c, wide) => { const k = of(c)[0], b = h(k ? 'button' : 'span', { class: 'key' + (wide ? ' wide' : ''), 'data-group': k?.group, text: c, ...(k && { 'aria-label': `${c}: ${of(c).map(name).join(', ')}`, onclick: () => use(k), onpointerenter: () => tell(c), onfocus: () => tell(c) }) }); if (k) caps.set(c, b); return b; };
  const use = (k) => { document.getElementById('dialog').close(); press(k); };
  const plain = (c) => h('span', { class: 'key wide mod', text: c });
  const board = h('div', { class: 'keyboard', onpointerleave: () => tell(null) },
    ...ROWS.map((r, i) => h('div', { style: `--in:${i}` }, i === 0 ? key('F1') : i === 3 ? [plain(mod.alt), plain(mod.shift)] : null, [...r].map((c) => key(c)))));
  const lists = h('div', { class: 'key-lists' }, GROUPS.map((g) => h('section', { 'data-group': g }, h('h3', {}, h('i'), t('kg_' + g)), h('ul', {}, KEYS.filter((k) => k.group === g && !k.again && (!RANGES[k.id] || k.cap === '1' || k.cap === 'W')).map((k) => h('li', {}, h('kbd', { text: k.id === 'move' ? 'W A S D' : RANGES[k.id] ? `${written(k, S.mac)}–4` : written(k, S.mac) }), h('span', { text: RANGES[k.id] ? t(RANGES[k.id]) : name(k) })))))));
  hint(); keyMap.press = (c) => { const b = caps.get(c); if (!b) return false; tell(c); if (motion()) b.animate({ transform: ['translateY(3px) scale(.96)', 'none'] }, { duration: 220, easing: 'cubic-bezier(.3,1.6,.5,1)' }); return true; };
  return [board, say, lists];
}
/** While the settings are open the keys only light up on the map: nothing changes behind them. */
export function settingsKey(e) {
  if (page !== 'keys' || e.ctrlKey || e.metaKey) return; const c = cap(e); if (c && keyMap.press?.(c)) e.preventDefault();
}
