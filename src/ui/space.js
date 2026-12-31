// What fills a drive: its kinds of file, its heaviest folders and its heaviest files. The idea and the reader come from CekSize+.
import { h, s, icon, put } from './dom.js';
import { S, motion, send, spinner, startSpace, toast } from './app.js';
const { host } = window;
import { CATEGORIES } from '../shared/categories.js';
import { slice } from './temp-modes.js';

const picked = new Map();   // drive -> the volume on screen
export function spacePanel(get) {
  const { t, f } = S.L, el = h('section', { class: 'panel fills' }); let seen = null, shown = null;
  const reveal = (p) => async () => { if (!await host.call('reveal', p).catch(() => false)) toast(t('openFail')); };
  function draw() {
    const d = get(), volumes = d.volumes.filter((v) => v.root); if (!volumes.length) { el.hidden = true; return; } el.hidden = false;
    const v = volumes.find((x) => x.root === picked.get(d.id)) ?? volumes[0], mine = S.looking?.id === d.id && S.looking.root === v.root ? S.looking : null, r = S.space.get(v.root), used = Math.max(1, v.total - v.free);
    if (mine && seen && el.contains(seen.el)) { put(seen.text, t('soFar', f.size(mine.seen), f.size(used))); seen.fill.style.transform = `scaleX(${Math.min(1, mine.seen / used)})`; return; }
    seen = null; const head = h('header', {}, h('h2', { text: t('fills') }), volumes.length > 1 ? h('div', { class: 'choice', role: 'radiogroup', 'aria-label': t('fills') }, volumes.map((x) => h('button', { role: 'radio', 'aria-checked': String(x === v), text: x.name, onclick: () => { picked.set(d.id, x.root); draw(); } }))) : null, h('span', { class: 'gap' }),
      h('button', { class: 'plain outlined small', text: t(S.apps?.ceksize ? 'inCekSize' : 'getCekSize'), onclick: async () => { if (!await host.call('ceksize', v.root).catch(() => false)) toast(t('openFail')); } }));
    if (mine) {
      seen = { text: h('strong'), fill: h('i') }; seen.el = h('div', { class: 'running' }, spinner(48), h('div', {}, h('span', { text: t('looking') }), seen.text), h('div', { class: 'meter' }, seen.fill));
      el.replaceChildren(head, seen.el, h('button', { class: 'plain outlined', text: t('stop'), onclick: () => send({ type: 'space-stop' }) })); return draw();
    }
    const start = h('button', { class: r ? 'plain outlined small' : 'primary', disabled: !!S.looking, text: t(r ? 'lookAgain' : 'look'), onclick: () => { startSpace(d, v.root); draw(); } });
    if (!r) return el.replaceChildren(...[head, S.spaceError === v.root && h('p', { class: 'problem', role: 'alert' }, icon('watch'), t('lookFailed')), h('p', { class: 'quiet', text: t(d.kind === 'hdd' ? 'lookAboutSlow' : 'lookAbout') }), h('div', { class: 'buttons' }, start, S.looking && h('p', { class: 'quiet', text: t('waitLook') }))].filter(Boolean));
    const kinds = r.kinds.map((n, i) => ({ id: CATEGORIES[i], n })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n), total = r.size || 1, ring = s('svg', { viewBox: '0 0 400 400', 'aria-hidden': 'true' }), top = r.folders[0]?.size || 1; let at = -Math.PI / 2;
    for (const k of kinds) { const to = at + k.n / total * 2 * Math.PI; if (to - at > .012) ring.append(s('path', { d: slice(122, 190, at + .008, Math.max(at + .01, to - .008)), class: 'kind-' + k.id }, s('title', { text: `${t('k_' + k.id)}: ${f.size(k.n)}` }))); at = to; }
    const strip = (x) => h('div', { class: 'strip-of', style: `width:${Math.max(1, x.size / top * 100)}%` }, x.kinds.map((n, i) => ({ n, i })).filter((k) => k.n / x.size > .004).sort((a, b) => b.n - a.n).map((k) => h('i', { class: 'kind-' + CATEGORIES[k.i], style: `flex:${k.n / x.size}`, title: `${t('k_' + CATEGORIES[k.i])}: ${f.size(k.n)}` })));
    const line = (x) => h('li', {}, h('button', { title: `${t('showIt')}: ${x.path}`, onclick: reveal(x.path) }, h('b', { text: x.name }), h('strong', { text: f.size(x.size) })));
    el.replaceChildren(head, h('div', { class: 'fills-body' },
      h('div', { class: 'fills-ring' }, h('div', { class: 'ring-box' }, ring, h('div', {}, h('strong', { text: f.size(r.size) }), h('span', { text: t('filesN', f.n(r.files)) }))), h('ul', { class: 'kinds' }, kinds.map((k) => h('li', {}, h('i', { class: 'kind-' + k.id }), h('span', { text: t('k_' + k.id) }), h('strong', { text: f.size(k.n) }))))),
      h('div', { class: 'fills-folders' }, h('h3', { text: t('heavyFolders') }), r.folders.slice(0, 8).map((x) => h('details', { name: 'folders', open: shown === x.path, ontoggle: (e) => { if (e.target.open) shown = x.path; } }, h('summary', {}, h('b', { text: x.name }), h('strong', { text: f.size(x.size) }), strip(x)), h('ul', { class: 'inside-list' }, [...x.inside, ...(x.inside.length ? [] : [x])].map(line))))),
      h('div', { class: 'fills-files' }, h('h3', { text: t('heavyFiles') }), h('ul', { class: 'inside-list' }, r.big.slice(0, 8).map((x) => line({ ...x, name: x.path.split(/[\\/]/).at(-1) }))))),
      h('div', { class: 'buttons' }, start, h('p', { class: 'quiet', text: [t('seenAt', f.when(r.at)), r.blocked ? t('blockedN', r.blocked) : ''].filter(Boolean).join(' ') })));
    if (motion() && !r.seen) { r.seen = true; ring.animate({ transform: ['rotate(-60deg) scale(.8)', 'none'], opacity: [0, 1] }, { duration: 620, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
  }
  draw(); return { el, draw };
}
