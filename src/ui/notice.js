// The app is made to stay open, so it keeps looking. When something new turns up, a small card says what it is.
import { h, icon } from './dom.js';
import { S, badge, go, loadHardware, motion, render, save } from './app.js';
import { findings } from './view-report.js';
import { keyOf, tell, untold } from '../shared/notices.js';

const FIRST = 60e3, GAP = 5 * 60e3, STAY = 20e3, HARDWARE = 6 * 3600e3;
const box = document.getElementById('notice');
let opened = Date.now(), last = 0, read = Date.now(), before = new Set(), shown = null, timer = null;

/** Remembers that these were seen, here or in the report. */
export function seen(found) {
  const fresh = found.filter((x) => !(keyOf(x) in S.settings.told)); if (fresh.length) save({ told: tell(S.settings.told, fresh, Date.now()) });
}
/** Looks again at everything known. Runs every half a minute and costs almost nothing. */
export function look(now = Date.now()) {
  if (!S.sampled || S.stopped || S.hwState === 'loading' || S.hwState === 'refreshing' || S.speed?.busy) return;   // a speed test heats the drive on purpose
  if (now - read > HARDWARE) { read = now; loadHardware(true); }
  const result = findings(), keys = new Set(result.found.map(keyOf)), was = before; before = keys;
  if (S.view !== 'report' && S.report) { S.report = { at: now, result }; badge(); }
  if (!S.settings.notices || document.hidden || now - opened < FIRST || document.querySelector('dialog[open]') || !document.getElementById('splash').hidden) return;
  const news = untold(result.found, S.settings.told, was, now); if (!news.length || (now - last < GAP && news[0].level !== 'bad')) return;
  if (shown && (shown.x.level === 'bad' || news[0].level !== 'bad')) return;   // only something serious takes the place of another
  if (S.view === 'report') S.report = { at: now, result };
  timer?.cancel(); timer = null; last = now; shown = { x: news[0], more: news.length - 1 }; save({ told: tell(S.settings.told, [news[0]], now) }); draw(); arrive();
}
/** Writes the card, also again when the language or the units change. */
export function draw() {
  if (!shown) return;
  const { t } = S.L, { x, more } = shown, [title, text] = S.L.finding(x);
  box.className = x.level; box.hidden = false;
  box.replaceChildren(h('span', { class: 'badge' }, icon(x.part)),
    h('div', {}, h('span', { class: 'state ' + x.level }, icon(x.level), t('lv_' + x.level)), h('h2', { text: title }), h('p', { text }),
      h('footer', {}, h('button', { class: 'plain outlined', text: t('noticeSee'), onclick: see }), more ? h('small', { text: t('noticeMore', more) }) : null)),
    h('button', { class: 'icon', 'aria-label': t('close'), title: t('close'), onclick: leave }, icon('close')), h('i', { class: 'left', 'aria-hidden': 'true' }));
  if (timer) { const at = timer.currentTime, state = timer.playState; timer.cancel(); count(); timer.currentTime = at; if (state === 'paused') timer.pause(); }
}
/** It waits for as long as nobody is looking, and while the pointer or the keyboard is on it. */
function count() {
  timer = box.querySelector('.left').animate({ transform: ['scaleX(1)', 'scaleX(0)'] }, { duration: STAY, fill: 'forwards' }); const mine = timer;
  mine.onfinish = () => { if (mine === timer) leave(); }; wait();
}
const wait = () => { if (!timer) return; if (document.hasFocus() && !box.matches(':hover') && !box.contains(document.activeElement)) timer.play(); else timer.pause(); };
function arrive() {
  count();
  if (motion()) box.animate({ opacity: [0, 1], transform: ['translateY(24px) scale(.96)', 'none'] }, { duration: 420, easing: 'cubic-bezier(.2,1.2,.4,1)' });
}
export const noticed = () => !!shown;
export function leave() {
  if (!shown) return; shown = null; timer?.cancel(); timer = null;
  const end = () => { if (!shown) { box.hidden = true; box.replaceChildren(); } };
  if (motion()) box.animate({ opacity: [1, 0], transform: ['none', 'translateY(12px)'] }, { duration: 160, easing: 'ease-in' }).finished.then(end, end); else end();
}
async function see() {
  if (!shown) return;   // a second click while it leaves
  const key = keyOf(shown.x); leave(); S.report = { at: Date.now(), result: findings() };
  if (S.view === 'report') render(); else await go('report');   // already there: the list still lacks what is new
  const card = [...document.querySelectorAll('.finding')].find((c) => c.dataset.key === key);
  if (card) { card.classList.add('here'); card.scrollIntoView({ block: 'nearest' }); }
}
for (const e of ['pointerenter', 'pointerleave', 'focusin']) box.addEventListener(e, () => wait());
box.addEventListener('focusout', () => setTimeout(wait)); window.addEventListener('focus', wait); window.addEventListener('blur', wait);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && shown && !document.querySelector('dialog[open]')) { e.preventDefault(); leave(); } });   // that press is used up: it does not leave full screen too
setInterval(look, 30e3);
