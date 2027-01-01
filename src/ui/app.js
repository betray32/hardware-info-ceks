import { h, icon, put, still } from './dom.js';
import { art, mark } from './art.js';
import { language, resolve } from './i18n.js';
import { temperatureView, watch } from './view-temperature.js';
import { performanceView } from './view-performance.js';
import { hardwareView } from './view-hardware.js';
import { reportView, review } from './view-report.js';
import { settingsDialog, settingsKey, settingsPage } from './settings.js';
import { nextMode } from './modes.js';
import { draw, noticed } from './notice.js';
import { welcome } from './welcome.js';
import { KEYS, match, written } from './keys.js';
import { LIMITS, SECTIONS, sources, toggled } from '../shared/sections.js';
import { speedKey } from '../shared/analyze.js';

const $ = (id) => document.getElementById(id);
const VIEWS = { temperature: temperatureView, hardware: hardwareView, performance: performanceView, report: reportView };
const KEEP = 3600e3;   // an hour of readings

/** Everything the views share. */
export const S = {
  settings: null, L: null, view: 'temperature', mac: false, full: false, screens: [], reader: { available: false, enabled: false },
  disks: [], heat: [], load: {}, fans: [], fanless: false, sampled: false, stopped: false, history: new Map(), selected: null, drive: null,
  hw: null, hwState: 'idle', latest: null, latestState: 'idle', report: null, speed: null, queue: [], space: new Map(), looking: null, spaceError: null, live: null, apps: {}, part: 'cpu',
};
let port = null, current = null, goal = null;   // goal: the page being gone to, which a quick second press starts from
export const motion = () => S.settings.motion && !matchMedia('(prefers-reduced-motion: reduce)').matches;
export const send = (m) => port?.postMessage(m);
export const chipName = (x) => x.name || S.hw?.cpu.name || S.L.t('chip');
/** Everything the temperature page can watch, and what is turned on in it. */
export const watched = () => sources(S);
export const partName = (x) => (x.kind === 'cpu' ? chipName(x) : x.name || (x.kind === 'memory' && S.hw ? `${S.L.f.memory(S.hw.memory.total)} ${S.hw.memory.modules[0]?.type ?? ''}`.trim() : S.L.t(x.kind)));
/** Keeps the window over the others. */
export async function pin(on) { await save({ top: on }); pinned(); toast(S.L.t(S.settings.top ? 'pinOn' : 'pinOff')); }
function pinned() { const b = $('pin'), { t } = S.L; b.setAttribute('aria-pressed', String(S.settings.top)); b.title = `${t('top')} (T)`; b.setAttribute('aria-label', t('top')); }

/** The button says what it will do: fill the screen, or go back. */
function filled() { const b = $('full'), text = S.L.t(S.full ? 'fullOff' : 'k_full'); b.replaceChildren(icon(S.full ? 'leave' : 'full'), hintFor('full')); b.title = `${text} (${S.full ? 'Esc' : 'F'})`; b.setAttribute('aria-label', text); document.documentElement.classList.toggle('full', S.full); }

let saves = 0;
export async function save(patch) {
  const mine = ++saves; S.settings = { ...S.settings, ...patch }; const all = await host.call('save', patch); if (mine === saves) S.settings = all;   // an older answer never undoes a newer choice
  S.L = language(resolve(S.settings.lang, S.system), S.settings.units === 'f'); document.documentElement.classList.toggle('still', !motion());
}
let toastTimer;
export function toast(text) { const e = $('toast'); e.hidePopover(); e.showPopover();   // over the settings too
  put(e, text); e.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => e.classList.remove('on'), 4000); }
export const spinner = (size = 20) => { const e = h('span', { class: 'spinner', 'aria-hidden': 'true', style: `--s:${size}px` }); e.append(h('i'), h('i'), h('i')); return e; };

// ---------- drawing the page ----------
function bar() {
  const { t } = S.L;
  $('tabs').replaceChildren(...Object.keys(VIEWS).map((v) => h('button', { role: 'tab', id: 'tab-' + v, 'aria-controls': 'view', 'aria-selected': String(v === S.view), tabindex: v === S.view ? 0 : -1, title: `${t(v)} (${written(KEYS.find((k) => k.id === 'page' && k.arg === v), S.mac)})`, onclick: () => go(v) }, icon(v), h('span', { text: t(v) }), hintFor('page', v))));
  $('pin').replaceChildren(icon('pin'), hintFor('top')); pinned(); filled(); $('gear').replaceChildren(icon('gear'), hintFor('settings')); $('gear').title = `${t('settings')} (G)`; $('gear').setAttribute('aria-label', t('settings'));
  document.documentElement.lang = S.L.code; badge();
}
/** How many things to improve, next to the report's name. */
export function badge() {
  const n = S.report?.result.found.filter((x) => x.level !== 'tip').length ?? 0, tab = $('tab-report'); tab?.querySelector('.count')?.remove();
  if (n && tab) tab.append(h('span', { class: 'count', text: String(n) }));
}
export function render() {
  const main = $('view'); current?.destroy?.(); still(main); draw(); bar(); main.setAttribute('aria-labelledby', 'tab-' + S.view); main.dataset.view = S.view;
  current = null;
  if (S.stopped) return main.replaceChildren(h('div', { class: 'empty' }, icon('bad'), h('p', { text: S.L.t('engineGone') }), h('button', { class: 'primary', text: S.L.t('restart'), onclick: () => host.call('restart-engine') })));
  if (!S.sampled && S.view !== 'hardware') return main.replaceChildren(h('div', { class: 'empty', role: 'status' }, spinner(64), h('p', { text: S.L.t('waking') })));
  current = VIEWS[S.view](); main.replaceChildren(current.el); current.update?.(false);
}
/** Draws the page again while a picture of the old one leaves. */
export function change(kind, fn) {
  if (!motion() || !document.startViewTransition || document.hidden) { fn(); return Promise.resolve(); }
  const root = document.documentElement; root.dataset.change = kind;
  const move = document.startViewTransition(fn);
  move.ready.catch(() => {});   // a newer change may take over before this one shows
  return move.finished.catch(() => {}).then(() => { if (root.dataset.change === kind) delete root.dataset.change; });
}
export function go(view, focus = false) {
  goal ??= S.view; if (view === goal) return Promise.resolve();
  const names = Object.keys(VIEWS), back = names.indexOf(view) < names.indexOf(goal); goal = view;
  return change(back ? 'back' : 'next', () => { S.view = view; render(); if (focus) $('tab-' + view).focus(); });
}
/** The new language comes in behind a line of light. */
export async function setLanguage(lang) {
  await save({ lang });
  const edge = $('edge'); if (motion() && !document.hidden) edge.animate({ transform: ['translateX(-20vw)', 'translateX(110vw)'], opacity: [1, 1] }, { duration: 850, easing: 'cubic-bezier(.5,0,.3,1)' });
  return change('language', () => { render(); if ($('dialog').open) settingsDialog(true); });
}

// ---------- shortcuts ----------
/** The key of something, shown over it while Alt is held down. */
export const hintFor = (id, arg) => h('kbd', { class: 'hint', 'aria-hidden': 'true', text: written(KEYS.find((k) => k.id === id && k.arg === arg), S.mac) });
const DO = {
  section: (s) => temperature(() => watch(toggled(S.settings.show, s))), only: (s) => temperature(() => watch([s])), all: () => temperature(() => watch(SECTIONS)),
  page: (v) => go(v), before: () => step(-1), after: () => step(1),
  move: ([x, y]) => current?.move?.(x, y),
  analyze: async () => { await go('report'); current?.run?.(); }, speed: async () => { await go('performance'); current?.test?.(); }, versions: () => { settingsDialog(false, 'versions'); if (S.latestState !== 'loading') loadLatest(); },
  mode: () => { const kind = { temperature: 'tempMode', hardware: 'hwMode' }[S.view]; if (kind) nextMode(kind); },
  units: async () => { await save({ units: S.settings.units === 'c' ? 'f' : 'c' }); await change('fade', render); }, language: () => setLanguage(S.L.code === 'es' ? 'en' : 'es'),
  top: () => pin(!S.settings.top), small: () => host.call('small'), full: () => host.call('full'), settings: () => settingsDialog(), map: () => settingsDialog(false, 'keys'),
};
const step = (n) => { const v = Object.keys(VIEWS); return go(v[(v.indexOf(goal ?? S.view) + n + v.length) % v.length]); };
const temperature = async (fn) => { await go('temperature'); return fn(); };
export const press = (k) => DO[k.id](k.arg);
const held = (on) => document.documentElement.classList.toggle('keys', on);
window.addEventListener('keydown', (e) => {
  if (!S.settings || e.defaultPrevented) return;
  if ($('dialog').open) return settingsKey(e);
  held(e.key === 'Alt');
  if (e.key === 'Escape' && S.full && !noticed()) return void host.call('full', false);
  const k = match(e); if (!k || (e.repeat && !k.repeat)) return;
  e.preventDefault(); press(k);
});
window.addEventListener('keyup', (e) => { if (e.key === 'Alt') { held(false); e.preventDefault(); } }); window.addEventListener('blur', () => held(false));

// ---------- what the engine says ----------
function remember(id, at, values) {
  let list = S.history.get(id); if (!list) S.history.set(id, list = []);
  list.push({ at, ...values });
  if (list.length > 200 && at - list[0].at > KEEP + 60e3) S.history.set(id, list.filter((p) => at - p.at <= KEEP));
}
/** A few lines for the menu next to the clock. */
function status() { if (S.settings.tray) host.call('status', watched().filter((x) => x.temp != null).sort((a, b) => b.temp - a.temp).slice(0, 8).map((x) => `${x.volumes?.map((v) => v.name).join(' ') || partName(x)}   ${S.L.f.temp(x.temp)}`)).catch(() => {}); }
let lastTemps = 0, readings = 0;
async function sample(m) {
  if (!S.settings) return;   // the window is still opening
  if (S.reader.enabled) {
    const r = await host.call('reader').catch(() => null);
    S.reader.last = r;
    if (r) { if (r.cpu) m.heat = [...m.heat, { id: 'cpu', name: r.name, kind: 'cpu', temp: r.cpu, limit: LIMITS.cpu, limitKnown: false }]; m.heat = [...m.heat, ...r.memory.map((x) => ({ ...x, kind: 'memory', limit: LIMITS.memory, limitKnown: false }))]; m.fans = [...m.fans, ...r.fans.map((f) => ({ id: f.id, of: 'case', name: f.name, rpm: f.rpm, percent: null, count: 1 }))]; }
  }
  const first = !S.sampled, sources = m.disks.map((d) => d.id).join() !== S.disks.map((d) => d.id).join() || m.heat.length !== S.heat.length || m.fans.length !== S.fans.length;
  if (m.live) { if (m.live.cores) remember('lcpu', m.at, { v: m.live.cores.reduce((a, b) => a + b, 0) / m.live.cores.length * 100 }); if (m.live.memory != null) remember('lmemory', m.at, { v: m.live.memory * 100 }); for (const g of m.live.gpus) if (g.load != null) remember('l' + g.id, m.at, { v: g.load * 100, m: g.memory ? g.memory.used / g.memory.total * 100 : null }); }
  Object.assign(S, { live: m.live, disks: m.disks, heat: m.heat, load: m.load, fans: m.fans, fanless: m.fanless, gpus: m.gpus ?? [], sampled: true, pace: m.pace });
  for (const d of m.disks) if (d.perf) remember('p' + d.id, m.at, { r: d.perf.r, w: d.perf.w });
  if (m.at - lastTemps > 4500) { lastTemps = m.at; for (const x of watched()) { if (x.temp != null) remember('t' + x.id, m.at, { v: x.temp }); if (x.load != null) remember('u' + x.id, m.at, { v: x.load * 100 }); } for (const x of m.fans) remember('f' + x.id, m.at, { v: x.rpm ?? x.percent ?? 0 }); status(); }
  // Until one is chosen, performance opens on the drive the system runs from.
  const main = m.disks.find((d) => d.volumes.some((v) => v.root === 'C:\\' || v.root === '/System/Volumes/Data')), was = S.drive;
  if ((!m.disks.some((d) => d.id === S.drive) && !/^(cpu|memory|compare|gpu\d+)$/.test(S.drive ?? '')) || (!S.driveChosen && main)) S.drive = (main ?? m.disks[0])?.id ?? null;
  readings++; found();
  if (!S.report && S.hw && S.hwState === 'ready' && readings > 2 && S.view !== 'report') review();
  if (first) { splashDone(); render(); loadHardware(); } else if ((sources && (S.view === 'temperature' || S.view === 'performance')) || (was !== S.drive && S.view === 'performance')) render(); else current?.update?.(true);
  welcome();
}
window.addEventListener('message', (e) => {
  if (e.data !== 'engine-port' || !e.ports[0]) return;
  port?.close(); port = e.ports[0]; S.stopped = false; S.speed = S.speed?.busy ? null : S.speed; S.queue = []; S.looking = null;
  if (S.view === 'performance' && S.sampled) send({ type: 'watch', on: true });
  port.onmessage = ({ data }) => { if (data.type === 'sample') sample(data); if (data.type === 'speed') speed(data); if (data.type === 'space') space(data); };
  pace(); if (S.sampled) render();
});
host.on('engine-exit', () => { S.stopped = true; S.speed = null; if (S.settings) { render(); splashDone(); } });
/** What was chosen in the menu next to the clock. */
host.on('do', async ({ id, arg }) => {
  if (!S.settings || !Object.hasOwn(DO, id)) return; const d = $('dialog');
  if (d.open && (id === 'page' || id === 'analyze') && d.className !== 'welcome') d.close();   // what was asked for is behind it
  await DO[id](arg); if (id === 'top' && d.open && d.className === 'settings') settingsDialog(true);
});
host.on('full', (on) => { S.full = on; if (S.settings) filled(); });
host.on('screens', (list) => { S.screens = list; if (S.view === 'hardware' && S.settings) render(); });
let away = false;
const pace = () => send({ type: 'pace', slow: away || document.hidden });
host.on('seen', (seen) => { away = !seen; pace(); if (seen) current?.update?.(false); });
document.addEventListener('visibilitychange', () => { pace(); if (!document.hidden) current?.update?.(false); });

/** Tests one drive. With several in line, the next one starts when this one ends. */
export function startSpeed(d) { if (!d) return; S.speed = { id: d.id, key: speedKey(d), busy: true, phase: 'write' }; send({ type: 'speed', id: d.id, root: d.volumes[0]?.root ?? '' }); }
/** What fills each volume, kept while the app is open and never written down. */
export function startSpace(d, root) { S.looking = { id: d.id, root, seen: 0 }; send({ type: 'space', id: d.id, root }); }
function space(m) {
  if (m.seen != null && S.looking) S.looking.seen = m.seen; if (m.result) S.space.set(m.root, { ...m.result, at: Date.now() });
  if (m.result || m.error) { S.looking = null; S.spaceError = m.error === 'failed' ? m.root : null; } current?.space?.();
}
export function stopSpeed() { S.queue = []; send({ type: 'stop' }); }
function next() { let d; while (S.queue.length && !d) { const id = S.queue.shift(); d = S.disks.find((x) => x.id === id && x.volumes[0]?.root); } startSpeed(d); }
function speed(m) {
  const drive = S.disks.find((d) => d.id === m.id);
  if (m.result) { save({ speeds: { ...S.settings.speeds, [S.speed.key]: m.result } }).then(() => { S.speed = null; next(); current?.speed?.(); }); return; }
  S.speed = m.error ? { id: m.id, error: m.error } : { ...S.speed, id: m.id, busy: true, ...m.progress };
  if (!drive) S.speed = null;
  if (m.error) { if (m.error === 'stopped') S.queue = []; else next(); }
  current?.speed?.();
}

// ---------- slow questions, asked once ----------
let hardwareTask = null;
export function loadHardware(again = false) {
  if (hardwareTask) return hardwareTask;
  if (S.hwState === 'ready' && !again) return Promise.resolve(S.hw);
  S.hwState = S.hw ? 'refreshing' : 'loading';
  return hardwareTask = host.call('hardware').catch(() => null).then((hw) => {
    hardwareTask = null; const changed = JSON.stringify(hw) !== JSON.stringify(S.hw);
    if (hw) S.hw = hw; found(); S.hwState = S.hw ? 'ready' : 'failed';
    if (S.view === 'hardware' && (changed || !hw)) render();
    return S.hw;
  });
}
/** What is plugged in changes while the app is open, and asking again costs next to nothing. */
export async function loadDevices() {
  if (S.mac || !S.hw) return; const list = await host.call('devices').catch(() => null);
  if (list && S.hw && JSON.stringify(list) !== JSON.stringify(S.hw.devices)) { S.hw = { ...S.hw, devices: list }; if (S.view === 'hardware') render(); }
}
let latestTask = null;
const redraw = () => { if ($('dialog').open && settingsPage() === 'versions') settingsDialog(true); };
export function loadLatest() {
  S.latestState = 'loading'; redraw();
  return latestTask ??= host.call('latest').catch(() => null).then((l) => { latestTask = null; S.latest = l; S.latestState = l && (l.updates || l.gpu) ? 'ready' : 'failed'; if (S.report && l) review(); if (S.view === 'hardware') render(); redraw(); return l; });
}
export async function act(action) {
  if (action === 'performance' || action === 'temperature') return go(action);
  if (action === 'latest') { settingsDialog(false, 'versions'); return void loadLatest(); }
  await host.call('open', action);
}

// ---------- opening ----------
let splashEnd = 0, splashMax = 0;
const CHECKS = [['storage', () => S.sampled && S.L.t('drives', S.disks.length)], ['heat', () => { const v = [...S.disks, ...S.heat].map((x) => x.temp).filter((x) => x != null); return v.length ? S.L.t('upTo', S.L.f.temp(Math.max(...v))) : null; }], ['processor', () => S.hw?.cpu.name], ['memory', () => S.hw && S.L.f.memory(S.hw.memory.total)], ['graphics', () => S.hw?.gpus[0]?.name.replace(/^NVIDIA /, '')]];
let lit = 0, lighting = null;
/** The opening shows what is really being found, one part after another. */
function found() {
  const row = $('splash').querySelector('.checks'); if (!row || lighting) return;
  const next = row.children[lit], text = next && CHECKS[lit][1]();
  if (!next) return splashDone();
  if (!text) return;
  put(next.querySelector('b'), text); next.classList.add('on'); lit++; row.style.setProperty('--part', lit / CHECKS.length);
  lighting = setTimeout(() => { lighting = null; found(); }, 230);
}
function splash() {
  const e = $('splash'); if (!S.settings.splash || !motion()) return;
  e.innerHTML = `<div class="waves"><i></i><i></i><i></i></div>${art({ bare: true, id: 's' })}`;
  e.append(h('strong', { text: 'CekTemp+' }), h('p', { text: S.L.t('looking') }), h('ul', { class: 'checks' }, CHECKS.map(([id]) => h('li', {}, icon(id), h('span', { text: S.L.t(id) }), h('b', { text: '\u00a0' })))));
  e.hidden = false; splashEnd = performance.now() + 2300; splashMax = performance.now() + 4200; setTimeout(splashDone, 4250);
  const skip = () => { splashEnd = splashMax = 0; if (S.sampled || S.stopped) splashDone(); }; e.addEventListener('click', skip); window.addEventListener('keydown', skip, { once: true });
}
let leaving = false;
function splashDone() {
  const e = $('splash'), wait = splashEnd - performance.now(); if (e.hidden || leaving || (!S.sampled && !S.stopped)) return;
  if (!S.stopped && lit < CHECKS.length && performance.now() < splashMax) return;
  if (wait > 0) return void setTimeout(splashDone, wait);
  leaving = true; e.animate({ opacity: [1, 0], transform: ['scale(1)', 'scale(1.12)'] }, { duration: 380, easing: 'ease-in', fill: 'forwards' }).finished.then(() => { e.hidden = true; e.replaceChildren(); });
}

const boot = await host.call('start');
Object.assign(S, { system: boot.system, mac: boot.mac, full: boot.full, version: boot.version, screens: boot.screens, reader: boot.reader, apps: boot.apps, settings: boot.settings, hw: boot.settings.hw, view: boot.settings.start });
if (S.hw) S.hwState = 'refreshing';
S.L = language(resolve(S.settings.lang, S.system), S.settings.units === 'f');
document.documentElement.classList.toggle('mac', S.mac); document.documentElement.classList.toggle('still', !motion());
$('mark').innerHTML = mark();
$('gear').addEventListener('click', () => settingsDialog()); $('full').addEventListener('click', () => host.call('full')); $('pin').addEventListener('click', () => pin(!S.settings.top));
$('dialog').addEventListener('click', (e) => { if (e.target === $('dialog')) $('dialog').close(); });
$('tabs').addEventListener('keydown', (e) => { const n = Object.keys(VIEWS), i = n.indexOf(S.view), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: n.length - 1 }[e.key]; if (to != null) { e.preventDefault(); go(n[(to + n.length) % n.length], true); } });
window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === ',') { e.preventDefault(); if (!$('dialog').open) settingsDialog(); } });
splash(); if (!S.sampled) render();
