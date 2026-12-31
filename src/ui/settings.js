import { h, icon } from './dom.js';
import { S, change, pin, render, save, setLanguage } from './app.js';
import { switchSensors } from './view-temperature.js';

export function settingsDialog(again = false) {
  const d = document.getElementById('dialog'), { t } = S.L, x = S.settings;
  const choose = (key, options, done) => h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t({ lang: 'language', units: 'units', start: 'startView' }[key]) }, options.map(([v, text]) => h('button', { role: 'radio', 'aria-checked': String(x[key] === v), 'data-key': key + v, text, onclick: async () => { if (S.settings[key] === v) return; await done(v); d.querySelector(`[data-key="${key + v}"]`)?.focus(); } })));
  const toggle = (key, done) => { const b = h('button', { class: 'switch', role: 'switch', 'aria-checked': String(x[key]), 'aria-label': t(key), onclick: async () => { await (key === 'top' ? pin(!S.settings.top) : save({ [key]: !S.settings[key] })); b.setAttribute('aria-checked', String(S.settings[key])); done?.(); } }, h('i')); return b; };
  const row = (name, control, note) => h('div', { class: 'row' }, h('div', {}, h('b', { text: t(name) }), note ? h('small', { text: note }) : null), control);
  const sensors = S.reader.available ? h('button', { class: S.reader.enabled ? 'plain outlined' : 'primary', text: t(S.reader.enabled ? 'sensorsOff' : 'sensorsOn'), onclick: (e) => switchSensors(!S.reader.enabled, e.currentTarget).then(() => settingsDialog(true)) }) : null;
  d.className = 'settings';
  d.replaceChildren(h('header', {}, h('h2', { text: t('settings') }), h('button', { class: 'icon', 'aria-label': t('close'), onclick: () => d.close() }, icon('close'))),
    row('language', choose('lang', [['auto', t('auto')], ['es', 'Español'], ['en', 'English']], setLanguage)),
    row('units', choose('units', [['c', '°C'], ['f', '°F']], async (units) => { await save({ units }); await change('fade', () => { render(); settingsDialog(true); }); })),
    row('startView', choose('start', ['temperature', 'performance', 'hardware', 'report'].map((v) => [v, t(v)]), async (start) => { await save({ start }); settingsDialog(true); })),
    row('top', toggle('top'), t('topText')), row('alerts', toggle('alerts')), row('splash', toggle('splash')), row('motion', toggle('motion', render)),
    ...(sensors ? [row('extra', sensors, t('sensorsText'))] : []),
    h('footer', {}, h('span', { text: `CekTemp+ ${t('version', S.version)}` }), h('button', { class: 'plain small', text: t('code'), onclick: () => host.call('open', 'code') }), h('p', { text: t('credits') })));
  if (!again || !d.open) d.showModal();
}
