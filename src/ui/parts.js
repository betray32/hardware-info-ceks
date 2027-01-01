// Everything known about each part of the computer, as cards. The hardware page, the report and the settings share it.
// A fact whose value is a function is read again while it is on screen.
import { h, icon, put } from './dom.js';
import { S, act, spinner } from './app.js';
import { BOARDS, called, newer } from '../shared/analyze.js';

export const HUES = { cpu: 'cpu', memory: 'memory', graphics: 'gpu', storage: 'disks', screens: 'sky', board: 'teal', network: 'blue', audio: 'pink', battery: 'memory', devices: 'coral', system: 'sun' };
export const ORDER = ['cpu', 'graphics', 'memory', 'storage', 'board', 'screens', 'devices', 'network', 'audio', 'battery', 'system'];
const has = ([, v]) => v != null && v !== false && v !== '';
const percent = (v) => `${Math.round(v * 100)}%`;
const base = (s) => s.toLowerCase().replace(/^nvidia |^amd /, '');

export function parts() {
  const { t, f } = S.L, w = S.hw, out = {}, m = w.memory, m0 = m.modules[0], onOff = (v) => (v == null ? null : t(v ? 'yes' : 'no'));
  const bits = (n) => (n >= 1e9 ? `${f.n(n / 1e9, n % 1e9 ? 1 : 0)} Gbps` : `${f.n(n / 1e6)} Mbps`), up = Math.max(0, Date.now() - new Date(w.os.boot)) / 3600e3;
  const heatOf = (kind, name) => () => { const x = S.heat.find((y) => y.kind === kind && (!name || !y.name || base(y.name) === base(name))); return x?.temp != null ? f.temp(x.temp) : null; };
  const time = (n) => (n == null ? null : n >= 48 ? t('days', f.n(Math.round(n / 24))) : t('hoursN', n));

  out.cpu = { name: w.cpu.name, figure: `${w.cpu.cores} ${t('cores').toLowerCase()}`, cards: [
    { icon: 'cpu', title: w.cpu.name, sub: w.cpu.family || t('cpu'), big: [t('temperature'), heatOf('cpu')], meter: () => (S.load.cpu == null ? null : [S.load.cpu, `${t('inUse')}: ${percent(S.load.cpu)}`]), facts: [[t('cores'), w.cpu.performance ? `${w.cpu.cores} (${t('coresMix', w.cpu.performance, w.cpu.efficiency)})` : w.cpu.cores], [t('threads'), w.cpu.threads], [t('baseSpeed'), w.cpu.mhz && `${f.n(w.cpu.mhz / 1000, 1)} GHz`], [t('cacheN', 2), w.cpu.cache2 && `${f.n(w.cpu.cache2 / 2 ** 20)} MB`], [t('cacheN', 3), w.cpu.cache && `${f.n(w.cpu.cache / 2 ** 20)} MB`], [t('socket'), w.cpu.socket], [t('virtual'), onOff(w.cpu.virtual)]], actions: [['act_performance', () => see('cpu')]] }] };

  out.memory = { name: `${f.memory(m.total)} ${m0?.type ?? ''}`.trim(), figure: m0?.speed ? `${f.n(m0.speed)} MHz` : m0?.maker ?? '', cards: [
    { icon: 'memory', title: f.memory(m.total), sub: t('total'), meter: () => (S.load.memory == null ? null : [S.load.memory, t('memoryNow', f.memory(m.total * S.load.memory), f.memory(m.total * (1 - S.load.memory)))]), facts: [[t('slots'), m.fixed ? t('unified') : m.slots && t('slotsUsed', m.modules.length, m.slots)], [t('maxMemory'), m.max && m.max > m.total && f.memory(m.max)], [t('channels'), !m.fixed && m.modules.length > 1 ? m.modules.length : null]], actions: [['act_performance', () => see('memory')]] },
    ...(m.fixed ? [] : m.modules).map((x, i) => ({ icon: 'memory', title: [x.maker, x.type].filter(Boolean).join(' ') || t('module', i + 1), sub: x.slot ? x.slot.toLowerCase().replace('channel', t('channel')).replace('dimm', t('slot')) : t('module', i + 1), tags: [f.memory(x.size)], facts: [[t('runsAt'), x.speed && `${f.n(x.speed)} MHz`], [t('soldFor'), x.rated && `${f.n(x.rated)} MHz`], [t('volts'), x.volts && `${f.n(x.volts, 2)} V`], [t('partNumber'), x.part]] }))] };

  if (w.gpus.length) {
    const g = w.gpus[0];
    out.graphics = { name: g.name.replace(/^NVIDIA /, ''), figure: g.vram ? f.memory(g.vram) : g.cores ? `${g.cores} ${t('cores').toLowerCase()}` : '', cards: w.gpus.map((x, i) => {
      const more = (w.cards ?? []).find((c) => base(c.name) === base(x.name)), link = (w.links ?? []).find((c) => base(c.name) === base(x.name)), state = driver(x), mine = () => S.gpus?.find((y) => base(y.name) === base(x.name)), id = mine()?.id ?? 'gpu' + i, fan = S.fans.find((y) => y.id === id + 'fan');
      return { icon: 'graphics', title: x.name, sub: t('graphics'), tags: [x.vram && f.memory(x.vram)], big: [t('temperature'), heatOf('gpu', x.name)], meter: () => { const v = mine()?.load ?? (i ? null : S.load.gpu); return v == null ? null : [v, `${t('inUse')}: ${percent(v)}`]; },
        facts: [[t('gpuCores'), (more?.cores ?? x.cores) && f.n(more?.cores ?? x.cores)], [t('memoryBus'), more?.bus && `${more.bus} bits`], [t('topSpeed'), more?.clockMax && `${f.n(more.clockMax)} MHz`], [t('powerMax'), more?.powerMax && `${f.n(Math.round(more.powerMax))} W`], [t('slotLink'), link?.board && more?.width ? `PCIe ${Math.min(link.card ?? 9, link.board)}.0 x${more.width}` : null], [t('fans'), fan && (() => { const all = S.fans.filter((z) => z.of === 'gpu' && z.id.startsWith(fan.id)).map((y) => (y.percent ? `${y.percent}%` : y.rpm ? t('rpm', f.n(y.rpm)) : t('stopped'))); return [...new Set(all)].join(' / ') || null; })], [t('driver'), x.driver ? `${x.driver}${x.driverDate ? `, ${f.date(x.driverDate)}` : ''}` : t('builtIn')], ['VBIOS', more?.vbios]],
        news: state.old ? t('driverNew', state.last) : null, actions: [['act_performance', () => see(id)], ...(state.action ? [[state.app ? 'openGpuApp' : 'openGpuWeb', state.action, state.app]] : [])] };
    }) };
  }
  const total = S.disks.reduce((n, d) => n + d.size, 0);
  if (S.disks.length) out.storage = { name: f.size(total), figure: t('drives', S.disks.length), cards: S.disks.map((d) => { const now = () => S.disks.find((x) => x.id === d.id), x = d.health; return { id: d.id, icon: d.kind, hue: d.kind === 'hdd' ? 'blue' : null, title: d.name, sub: d.volumes.map((v) => [v.name, v.label].filter(Boolean).join(' ')).join(', ') || t(d.kind), tags: [band(d), f.size(d.size)], big: [t('temperature'), () => { const y = now(); return y?.temp != null ? f.temp(y.temp) : y?.asleep ? t('asleep') : null; }], state: x?.state,
    bars: d.volumes.map((v) => [1 - v.free / v.total, `${(v.name || t('total')).replace(/:$/, '')}: ${t('free', f.size(v.free), f.size(v.total))}`]), facts: [[t('kindLabel'), `${t(d.kind)}, ${d.bus}`], [t('used'), x?.used != null && `${x.used}%`], [t('hours'), time(x?.hours)], [t('cycles'), x?.cycles != null && f.n(x.cycles)], [t('written'), x?.written != null && f.size(x.written)], [t('readLife'), x?.read != null && f.size(x.read)], [t('reallocated'), x?.reallocated != null && f.n(x.reallocated)], [t('firmware'), d.firmware], [t('limit'), f.temp(d.limit)]], actions: [['act_performance', () => see(d.id)]] }; }) };

  const site = BOARDS[w.board.maker] ?? BOARDS[w.system.maker];
  out.board = { name: [w.board.maker, w.board.model].filter(Boolean).join(' '), figure: w.bios.version, cards: [
    { icon: 'board', title: w.board.model || t('board'), sub: w.board.maker, facts: [[t('revision'), w.board.revision], [t('socket'), w.cpu.socket], [t('slots'), !m.fixed && m.slots ? t('slotsUsed', m.modules.length, m.slots) : null], [t('maxMemory'), m.max && f.memory(m.max)], [t('system'), w.platform === 'win' && w.system.model !== w.board.model && [w.system.maker, w.system.model].filter(Boolean).join(' ')], [t('sensorChip'), () => S.reader.last?.chip]] },
    { icon: 'cpu', title: t(w.platform === 'mac' ? 'firmwareMac' : 'bios'), sub: w.bios.maker, tags: [w.bios.version], facts: [[t('dated'), w.bios.date && f.date(w.bios.date)], [t('secureBoot'), onOff(w.os.secureBoot)]], actions: site && w.platform === 'win' ? [['act_board-support', 'board-support']] : [] }] };

  if (w.network.length) { const on = w.network.find((n) => n.on) ?? w.network[0]; out.network = { name: on.name, figure: on.speed ? bits(on.speed) : on.on ? t('connection') : t('notConnected'), cards: [...w.network].sort((a, b) => b.on - a.on).map((n) => ({ icon: 'network', title: n.name, sub: n.port || t('connection'), dim: !n.on, tags: [n.on ? (n.speed ? bits(n.speed) : t('yes')) : t('notConnected')], facts: [[t('driver'), n.driver], [t('dated'), n.driverDate && f.date(n.driverDate)], [t('maker'), n.driverBy]] })) }; }
  const sc = (w.screens?.some((x) => x.w) ? w.screens : S.screens).map((x) => ({ ...x, name: x.name || S.screens.find((y) => y.w === x.w && y.h === x.h)?.name || '' }));
  if (sc.length) out.screens = { name: sc.length === 1 ? sc[0].name || `${sc[0].w} × ${sc[0].h}` : t('screensN', sc.length), figure: `${Math.max(...sc.map((x) => x.hz))} Hz`, shapes: sc, cards: [...sc].sort((a, b) => (b.primary ?? 0) - (a.primary ?? 0)).map((x, i) => ({ icon: 'screens', screen: x, title: [x.maker, x.name].filter(Boolean).join(' ') || t('screenN', i + 1), sub: x.primary && sc.length > 1 ? t('mainScreen') : x.inches ? t('inches', f.n(x.inches, 1)) : t('screens'), tags: [`${x.hz} Hz`], facts: [[t('resolution'), `${x.w} × ${x.h}`], [t('size'), x.inches && t('inches', f.n(x.inches, 1))], [t('sharpness'), x.inches && `${Math.round(Math.hypot(x.w, x.h) / x.inches)} ppi`], [t('shape'), ratio(x)], [t('topRate'), x.max && `${x.max} Hz`], [t('plug'), x.plug === 'internal' ? t('builtIn') : x.plug], [t('madeIn'), x.year]], news: x.max >= x.hz * 1.2 && x.max - x.hz > 10 ? t('canGoTo', x.max) : null, actions: x.max > x.hz + 10 ? [['act_display-settings', 'display-settings']] : [] })) };
  const gear = w.devices ?? [];
  if (gear.length) out.devices = { name: t('devicesN', gear.length), figure: [...new Set(gear.map((x) => t('d_' + x.kind)))].slice(0, 3).join(', '), cards: gear.map((x) => ({ icon: x.kind, title: [x.maker, x.name].filter(Boolean).join(' ') || t('d_' + x.kind), sub: t('d_' + x.kind), tags: [x.version && `Bluetooth ${x.version}`, t('l_' + x.link)], facts: [[t('btVersion'), x.version && `Bluetooth ${x.version}`], [t('chipModel'), x.chip], [t('charge'), x.charge != null && `${x.charge}%`]], ...(x.charge != null && { meter: () => [x.charge / 100, `${t('battery')}: ${x.charge}%`] }) })) };
  if (w.audio.length) out.audio = { name: w.audio[0].name, figure: '', cards: w.audio.map((a) => ({ icon: 'audio', title: a.name, sub: t('audio'), facts: [[t('driver'), a.driver], [t('dated'), a.driverDate && f.date(a.driverDate)], [t('maker'), a.driverBy]] })) };
  if (w.battery) out.battery = { name: w.battery.health ? `${w.battery.health}%` : t('battery'), figure: w.battery.cycles != null ? `${w.battery.cycles} ${t('charges').toLowerCase()}` : '', cards: [{ icon: 'battery', title: t('battery'), sub: w.system.model, meter: () => (w.battery.health ? [w.battery.health / 100, t('capacityOf', w.battery.health)] : null), facts: [[t('charges'), w.battery.cycles]] }] };
  out.system = { name: `${w.os.name} ${w.platform === 'mac' ? w.os.version : ''}`.trim(), figure: w.platform === 'mac' ? w.os.build : w.os.version, cards: [
    { icon: 'system', title: w.os.name, sub: w.os.version, facts: [[t('build'), w.os.build], [t('osInstalled'), w.os.installed && f.date(w.os.installed)], [t('running'), up >= 48 ? t('days', Math.floor(up / 24)) : t('hoursN', Math.floor(up))], [t('secureBoot'), onOff(w.os.secureBoot)], [t('protection'), onOff(w.os.protection)]], actions: [['versionsGo', 'latest']] },
    ...(w.trouble?.length ? [{ icon: 'watch', title: t('troubleTitle'), sub: t('system'), facts: w.trouble.map((x) => [x.name, x.code]), actions: [['act_device-manager', 'device-manager']] }] : [])] };
  for (const [id, p] of Object.entries(out)) { p.id = id; p.hue = HUES[id]; }
  return out;
}
const ratio = ({ w, h: tall }) => { const [a, b] = [Math.max(w, tall), Math.min(w, tall)], r = a / b, name = [[16 / 9, '16:9'], [16 / 10, '16:10'], [21 / 9, '21:9'], [2.389, '21:9'], [32 / 9, '32:9'], [4 / 3, '4:3'], [3 / 2, '3:2'], [5 / 4, '5:4']].find(([v]) => Math.abs(v - r) < .03)?.[1]; return name ? (tall > w ? S.L.t('standing', name) : name) : null; };
/** The short word that says what kind of drive it is. Inside a computer, a drive that speaks NVMe is an M.2 stick. */
export const band = (d) => (d.external ? S.L.t('external') : d.bus === 'NVMe' ? 'M.2 NVMe' : d.bus === 'Apple Fabric' ? 'Apple SSD' : d.kind === 'ssd' ? `SSD ${d.bus}` : d.bus);
const see = (target) => { S.drive = target; S.driveChosen = true; act('performance'); };

/** Where its driver stands, and who can bring the new one: the maker's own app when it is here. */
export function driver(g) {
  const L = S.latest, app = S.apps?.[g.vendor] ?? null, known = g.vendor === 'nvidia' ? L?.gpu : null;
  return { old: !!known && newer(known.version, g.driver), fresh: !!known && !newer(known.version, g.driver), last: known?.version, date: known?.date, app, action: g.driver && ['nvidia', 'amd', 'intel'].includes(g.vendor) ? 'gpu-driver:' + g.vendor : null };
}

/** The cards of a part, and a way to refresh the figures that move. */
export function cardsOf(part, { quiet = false } = {}) {
  const { t } = S.L, live = [], el = h('div', { class: 'cards', 'data-hue': part.hue });
  part.cards.forEach((c, i) => {
    const watch = (fn, node, box = node) => { const go = () => { const v = fn(); box.hidden = v == null || v === ''; if (!box.hidden) put(node, String(v)); }; live.push(go); go(); };
    const big = c.big && h('strong', { class: 'card-big', title: c.big[0] }), state = c.state && c.state !== 'unknown' ? h('span', { class: 'state ' + c.state }, icon(c.state), t(c.state)) : null;
    const facts = h('dl', { class: 'lines' }, c.facts.filter(has).map(([k, v]) => { const dd = h('dd'), row = h('div', {}, h('dt', { text: k }), dd); if (typeof v === 'function') watch(v, dd, row); else dd.textContent = String(v); return row; }));
    const card = h('article', { class: 'card' + (c.dim ? ' off' : ''), 'data-hue': c.hue ?? part.hue, style: `--i:${i}` }, h('header', {}, c.screen ? shape(c.screen) : h('span', { class: 'badge' }, icon(c.icon)), h('div', { class: 'who' }, h('b', { text: c.title, title: c.title }), h('span', { text: c.sub, title: c.sub })), big),
      h('div', { class: 'tags' }, (c.tags ?? []).filter(Boolean).map((x) => h('span', { class: 'tag' + (/^M\.2/.test(x) ? ' m2' : ''), text: x })), state));
    if (big) watch(c.big[1], big);
    if (c.meter) { const bar = h('i'), text = h('small'), box = h('div', { class: 'gauge-line' }, h('div', { class: 'meter' }, bar), text), go = () => { const v = c.meter(); box.hidden = !v; if (v) { bar.style.transform = `scaleX(${v[0]})`; put(text, v[1]); } }; live.push(go); go(); card.append(box); }
    for (const [part, text] of c.bars ?? []) card.append(h('div', { class: 'gauge-line' }, h('div', { class: 'meter' }, h('i', { class: part > .95 ? 'full' : null, style: `transform:scaleX(${part})` })), h('small', { text })));
    card.append(facts); if (c.news && !quiet) card.append(h('p', { class: 'news' }, icon('watch'), c.news));
    if (!quiet && c.actions?.length) card.append(h('div', { class: 'buttons' }, c.actions.map(([key, what, arg], n) => h('button', { class: c.news && n === c.actions.length - 1 ? 'primary' : 'plain outlined small', text: arg ? t(key, arg) : t(key), onclick: () => (typeof what === 'function' ? what() : act(what)) }))));
    el.append(card);
  });
  return { el, update: () => { for (const go of live) go(); } };
}
/** A drawing of a screen with its own proportions. */
function shape({ w, h: tall }) { const k = 38 / Math.max(w, tall); return h('span', { class: 'badge screen' }, h('i', { style: `width:${Math.round(w * k)}px;height:${Math.round(tall * k)}px` })); }

/** What a part is made of, in amounts that can be compared. */
export function shares(id) {
  const { t, f } = S.L, w = S.hw, use = (v, all) => (v == null ? null : { slices: [{ name: t('inUse'), v, text: all ? f.memory(all * v) : percent(v) }, { name: t('freeNow'), v: 1 - v, text: all ? f.memory(all * (1 - v)) : percent(1 - v), rest: true }], center: percent(v), title: t('inUse') });
  if (id === 'cpu') return use(S.load.cpu); if (id === 'memory') return use(S.load.memory, w.memory.total); if (id === 'graphics') return use(S.heat.find((x) => x.kind === 'gpu')?.load ?? S.load.gpu);
  if (id === 'storage') { const v = S.disks.map((d) => ({ name: d.volumes.map((x) => x.name).join(' ') || d.name, v: d.size, text: f.size(d.size) })); return { slices: v, center: f.size(v.reduce((n, x) => n + x.v, 0)), title: t('shareSize') }; }
  if (id === 'screens') { const list = w.screens?.some((x) => x.w) ? w.screens : S.screens, v = list.map((x, i) => ({ name: x.name || t('screenN', i + 1), v: x.w * x.h, text: `${f.n(x.w * x.h / 1e6, 1)} MP` })); return { slices: v, center: `${f.n(v.reduce((n, x) => n + x.v, 0) / 1e6, 1)} MP`, title: t('sharePixels') }; }
  if (id === 'devices') { const n = new Map(); for (const x of w.devices ?? []) n.set(x.kind, (n.get(x.kind) ?? 0) + 1); return { slices: [...n].map(([k, v]) => ({ name: t('d_' + k), v, text: String(v) })), center: String(w.devices?.length ?? 0), title: t('devices') }; }
  if (id === 'network') return { slices: w.network.map((x) => ({ name: x.name, v: 1, text: t(x.on ? 'yes' : 'notConnected'), rest: !x.on })), center: `${w.network.filter((x) => x.on).length}/${w.network.length}`, title: t('connection') };
  if (id === 'battery') return w.battery.health ? { slices: [{ name: t('capacity'), v: w.battery.health, text: `${w.battery.health}%` }, { name: t('lost'), v: 100 - w.battery.health, text: `${100 - w.battery.health}%`, rest: true }], center: `${w.battery.health}%`, title: t('capacity') } : null;
  return null;
}

/** Everything with a version, for the settings. */
export function versions() {
  const { t } = S.L, w = S.hw, L = S.latest, asked = S.latestState; if (!w) return [];
  const wait = asked === 'loading' ? 'loading' : asked === 'failed' ? 'failed' : 'idle', waiting = L?.updates, count = waiting?.filter((u) => !u.driver).length ?? 0;
  return [
    { icon: 'system', what: `${w.os.name}`, have: w.os.version || w.os.build, action: 'system-update', ...(waiting ? { state: waiting.length ? 'old' : 'fresh', last: count ? t('pendingN', count) : waiting.length ? t('driversWaiting', waiting.length) : t('nothingPending'), list: waiting.map((u) => u.model || u.title) } : { state: asked === 'ready' ? 'failed' : wait }) },
    ...w.gpus.map((g) => { const d = driver(g); return { icon: 'graphics', what: g.name, have: g.driver ?? t('builtIn'), date: g.driverDate, action: d.action, app: d.app, last: d.last, lastDate: d.date, state: d.old ? 'old' : d.fresh ? 'fresh' : g.vendor === 'nvidia' ? (asked === 'ready' ? (L?.gpuFailed ? 'failed' : null) : wait) : null, note: g.driver && g.vendor !== 'nvidia' ? t('noSource') : null }; }),
    { icon: 'board', what: `${t(w.platform === 'mac' ? 'firmwareMac' : 'bios')}, ${w.board.model}`, have: w.bios.version, date: w.bios.date, ...(w.platform === 'mac' ? {} : { note: t('noSource'), action: (BOARDS[w.board.maker] ?? BOARDS[w.system.maker]) && 'board-support' }) },
    ...[...w.network, ...w.audio].filter((x, i, a) => x.driver && a.findIndex((y) => y.name === x.name && y.driver === x.driver) === i).map((x) => ({ icon: w.audio.includes(x) ? 'audio' : 'network', what: x.name, have: x.driver, date: x.driverDate })),
    ...S.disks.filter((d) => d.firmware).map((d) => ({ icon: d.kind, what: called(d), have: d.firmware })),
  ];
}
export function versionsPage(loadLatest) {
  const { t, f } = S.L, busy = S.latestState === 'loading';
  const one = (v) => { const mark = { old: ['watch', 'updateReady'], fresh: ['good', 'upToDate'] }[v.state], act_ = v.action && (v.state === 'old' || v.note);
    return h('li', { class: 'version' }, h('span', { class: 'badge' }, icon(v.icon)), h('div', { class: 'who' }, h('b', { text: v.what, title: v.what }), h('span', { text: [v.have, v.date && f.date(v.date)].filter(Boolean).join(', ') }), v.last && v.state === 'old' ? h('span', { class: 'last', text: `${t('newest')}: ${[v.last, v.lastDate && f.date(v.lastDate)].filter(Boolean).join(', ')}` }) : null, v.list?.length ? h('ul', {}, v.list.map((x) => h('li', { text: x }))) : null, v.state === 'failed' ? h('span', { text: t('noAnswer') }) : null),
      mark ? h('span', { class: 'state ' + mark[0] }, icon(mark[0]), t(mark[1])) : v.state === 'loading' ? spinner(18) : null, act_ ? h('button', { class: v.state === 'old' ? 'primary' : 'plain outlined small', text: v.app ? t('openGpuApp', v.app) : t(v.action === 'system-update' ? 'act_system-update' : 'open'), onclick: () => act(v.action) }) : null); };
  const list = versions();
  return [h('div', { class: 'versions-top' }, h('div', {}, h('b', { text: S.latest ? t('checkedAt', f.when(S.latest.at)) : t('notAsked') }), h('small', { text: t('versionsText') })), h('button', { class: 'primary', disabled: busy, onclick: () => loadLatest() }, busy ? [spinner(16), t('checking')] : t('checkLatest'))), list.length ? h('ul', { class: 'versions' }, list.map(one)) : h('p', { class: 'quiet', text: t('hwReading') })];
}

