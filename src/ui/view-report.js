import { h, s, icon, put } from './dom.js';
import { S, act, badge, chipName, loadHardware, loadLatest, motion, spinner, toast } from './app.js';
import { PARTS, analyze } from '../shared/analyze.js';
import { keyOf } from '../shared/notices.js';
import { seen } from './notice.js';

const point = (r, a) => `${(150 + r * Math.cos(a)).toFixed(2)} ${(150 + r * Math.sin(a)).toFixed(2)}`;
const wedge = (i, n, r0, r1) => { const gap = .045, a = -Math.PI / 2 + (i / n) * 2 * Math.PI + gap / 2, b = -Math.PI / 2 + ((i + 1) / n) * 2 * Math.PI - gap / 2; return `M${point(r1, a)}A${r1} ${r1} 0 0 1 ${point(r1, b)}L${point(r0, b)}A${r0} ${r0} 0 0 0 ${point(r0, a)}Z`; };
const middle = (i, n, r) => { const a = -Math.PI / 2 + ((i + .5) / n) * 2 * Math.PI; return [150 + r * Math.cos(a), 150 + r * Math.sin(a)]; };
const pause = (ms) => new Promise((r) => setTimeout(r, motion() ? ms : 0));
let running = false, online = false;

/** Goes over what is known now. The app does it by itself when it opens; the button reads everything again. */
export const findings = () => analyze({ disks: S.disks, heat: S.heat.map((x) => ({ ...x, name: chipName(x) })), hw: S.hw, latest: S.latest, speeds: S.settings.speeds, systemRoot: S.mac ? '/System/Volumes/Data' : 'C:\\' });
export function review() { S.report = { at: Date.now(), result: findings() }; badge(); }

export function reportView() {
  const { t, f } = S.L, el = h('div', { class: 'report' });
  /** Eight pieces, one per part of the computer, each with the colour of what was found there. */
  function ring(states) {
    const svg = s('svg', { viewBox: '0 0 300 300', class: 'ring', role: 'img', 'aria-label': PARTS.map((p) => `${t(p)}: ${t('lv_' + (states[p] ?? 'unknown'))}`).join(', ') });
    PARTS.forEach((p, i) => { const [x, y] = middle(i, PARTS.length, 114), g = s('g', { class: 'wedge ' + (states[p] ?? 'idle'), 'data-part': p }, s('path', { d: wedge(i, PARTS.length, 84, 144) })), pic = icon(p); pic.setAttribute('x', x - 13); pic.setAttribute('y', y - 13); pic.setAttribute('width', 26); pic.setAttribute('height', 26); g.append(pic, s('title', { text: t(p) })); svg.append(g); });
    return svg;
  }
  async function run() {
    if (running) return; running = true;
    const wheel = ring({}), what = h('p', { role: 'status', text: t('analyzing') });
    el.replaceChildren(h('div', { class: 'scan' }, h('div', { class: 'wheel' }, wheel, h('div', { class: 'sweep' }), h('div', { class: 'core' }, spinner(72))), h('h1', { text: t('analyzing') }), what));
    const light = async (p) => { put(what, t(p)); wheel.querySelector(`[data-part=${p}]`)?.classList.replace('idle', 'read'); await pause(130); };
    try {
      await light('storage'); await light('heat');
      await loadHardware(true);
      for (const p of PARTS.slice(2, -1)) await light(p);
      if (online) { put(what, t('checking')); await loadLatest(); }
      await light('system'); await pause(200);
      review();
    } finally { running = false; }
    if (el.isConnected) { show(true); el.querySelector('h1')?.focus(); } else if (S.view === 'report') document.querySelector('#view .report')?.dispatchEvent(new Event('ready'));
  }
  el.addEventListener('ready', () => show(false));
  const lookOnline = () => { const box = h('input', { type: 'checkbox', checked: online }); box.checked = online; box.addEventListener('change', () => { online = box.checked; }); return h('label', { class: 'check' }, box, h('span', {}, h('b', { text: t('lookNewest') }), h('small', { text: t('privacy') }))); };
  function idle() {
    el.replaceChildren(h('div', { class: 'scan' }, h('div', { class: 'wheel' }, ring({}), h('div', { class: 'core' }, icon('report'))), h('h1', { text: t('reportIdle') }), h('p', { text: t('reportIdleText') }), h('button', { class: 'primary large', text: t('analyze'), onclick: run }), lookOnline()));
  }
  function card(x, i) {
    const [title, text] = S.L.finding(x);
    return h('li', { class: 'finding ' + x.level, 'data-part': x.part, 'data-key': keyOf(x), style: `--i:${i}` }, h('span', { class: 'badge' }, icon(x.part)), h('div', {}, h('span', { class: 'state ' + x.level }, icon(x.level), t('lv_' + x.level)), h('h2', { text: title }), h('p', { text })), x.action ? h('button', { class: 'plain outlined', text: t('act_' + x.action.split(':')[0]), onclick: () => act(x.action) }) : null);
  }
  function show(fresh) {
    const { found, parts, care } = S.report.result, bad = found.filter((x) => x.level === 'bad').length, watch = found.filter((x) => x.level === 'watch').length;
    seen(found);
    const head = bad ? t('headBad', bad) : watch ? t('headWatch', watch) : found.length ? t('headTip') : t('headGood');
    const wheel = ring(parts), list = h('ol', { class: 'findings' }, found.map(card));
    wheel.addEventListener('pointerover', (e) => { const p = e.target.closest('[data-part]')?.dataset.part, any = found.some((x) => x.part === p); for (const li of list.children) li.classList.toggle('dim', any && li.dataset.part !== p); });
    wheel.addEventListener('pointerleave', () => { for (const li of list.children) li.classList.remove('dim'); });
    el.classList.toggle('enter', fresh && motion());
    el.replaceChildren(
      h('aside', { class: 'summary' }, h('div', { class: 'wheel' }, wheel, h('div', { class: 'core' }, h('strong', { text: String(found.length || '') }), found.length ? h('span', { text: t('foundN', found.length) }) : icon('good'))),
        h('h1', { text: head, tabindex: -1 }), h('p', { class: 'quiet', text: t('reportSub', f.when(S.report.at)) }),
        h('ul', { class: 'legend' }, ['bad', 'watch', 'tip', 'good', 'unknown'].filter((l) => Object.values(parts).includes(l)).map((l) => h('li', { class: 'state ' + l }, icon(l), t('lv_' + l)))),
        h('div', { class: 'buttons' }, h('button', { class: 'primary', text: t('again'), onclick: run }), h('button', { class: 'plain outlined', text: t('save'), onclick: async () => { await host.call('pdf', `CekTemp+ ${new Date().toLocaleDateString('sv-SE')}`).catch(() => null).then((ok) => { if (ok !== false) toast(t(ok ? 'saved' : 'saveFail')); }); } })), lookOnline()),
      h('div', { class: 'body' }, list, h('section', { class: 'care' }, h('h2', { text: t('care') }), h('ul', {}, care.map((c) => { const [title, text] = S.L.t(c.id); return h('li', {}, icon('care'), h('div', {}, h('b', { text: title }), h('p', { text })), c.action ? h('button', { class: 'plain outlined', text: t('act_' + c.action), onclick: () => act(c.action) }) : null); })))));
  }
  if (running) el.replaceChildren(h('div', { class: 'scan' }, spinner(72), h('h1', { text: t('analyzing') }))); else if (S.report) show(false); else idle();
  /** Goes through what was found, one card at a time. */
  let at = -1;
  function move(dx, dy) {
    const cards = [...el.querySelectorAll('.finding, .care li')]; if (!cards.length) return; at = Math.min(cards.length - 1, Math.max(0, at + (dy || dx)));
    cards.forEach((c, i) => c.classList.toggle('here', i === at)); cards[at].scrollIntoView({ block: 'nearest', behavior: motion() ? 'smooth' : 'auto' });
  }
  return { el, move, run };
}
