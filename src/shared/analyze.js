// Looks at everything that was read and says what is worth doing, the most useful first.
// Each finding says what was measured. When all is well there are still a few care tips, marked as such.
export const PARTS = ['storage', 'heat', 'memory', 'graphics', 'processor', 'board', 'network', 'system'];
/** Where each maker publishes its drivers and its BIOS. */
export const BOARDS = { MSI: 'https://www.msi.com/support', ASUS: 'https://www.asus.com/support/', Gigabyte: 'https://www.gigabyte.com/Support', ASRock: 'https://www.asrock.com/support/index.asp', Dell: 'https://www.dell.com/support/home', HP: 'https://support.hp.com/drivers', Lenovo: 'https://pcsupport.lenovo.com/', Acer: 'https://www.acer.com/support/drivers-and-manuals', Apple: 'https://support.apple.com/' };
export const GPUS = { nvidia: 'https://www.nvidia.com/drivers/', amd: 'https://www.amd.com/en/support/download/drivers.html', intel: 'https://www.intel.com/content/www/us/en/download-center/home.html' };
const DAY = 864e5, GB = 2 ** 30;
const ORDER = { bad: 0, watch: 1, tip: 2 };

/** Two drives can be the same model, so their volumes tell them apart. */
export const called = (d) => { const v = (d.volumes ?? []).map((x) => x.name).join(' '); return v ? `${d.name} (${v})` : d.name; };
/** Names a result. The mark on hard drives leaves out the results of the first test, which read them far too slowly. */
export const speedKey = (d) => `${d.name} ${d.volumes?.[0]?.root ?? d.id}${d.kind === 'hdd' ? ' in order' : ''}`;

/** normal, warm (within 10 degrees of the limit) or hot. */
export const heatLevel = (temp, limit) => (temp == null ? null : temp >= limit ? 'hot' : temp >= limit - 10 ? 'warm' : 'normal');
/** What a drive of its kind usually reads in sequence, in bytes per second. Below half of the lower figure something is off. */
export const usualSpeed = (d) => (d.kind === 'hdd' ? [100e6, 280e6] : d.bus === 'NVMe' || d.bus === 'Apple Fabric' ? [1500e6, 7000e6] : d.bus === 'SATA' ? [400e6, 560e6] : null);
export const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0); return false; };

export function analyze({ disks = [], heat = [], fans = [], hw = null, latest = null, speeds = {}, now = Date.now(), systemRoot = null }) {
  const found = [], add = (level, part, id, weight, data = {}, action = null) => found.push({ level, part, id, weight, data, action });
  const age = (date) => (date ? (now - new Date(date)) / DAY : null);

  for (const d of disks) {
    const h = d.health, name = called(d);
    if (h?.state === 'bad') add('bad', 'storage', 'diskFailing', 100, { name });
    else if (h?.state === 'watch') add('bad', 'storage', h.used >= 90 ? 'diskWorn' : 'diskErrors', 90, { name, used: h.used, count: (h.reallocated ?? 0) + (h.pending ?? 0) + (h.uncorrectable ?? 0) + (h.mediaErrors ?? 0) });
    else if (d.kind === 'hdd' && h?.hours > 43800) add('watch', 'storage', 'diskOld', 45, { name, years: Math.floor(h.hours / 8766) });
    if (h?.crc > 100) add('watch', 'storage', 'diskCable', 50, { name, count: h.crc });
    for (const v of d.volumes ?? []) {
      if (d.external) break;   // a full stick or backup drive is just being used
      const free = v.free / v.total;
      if (free < .05 && v.free < 50 * GB) add('bad', 'storage', 'spaceCritical', 80, { name: v.name, free: v.free });
      else if (free < .12 && v.free < 200 * GB) add('watch', 'storage', 'spaceLow', 55, { name: v.name, free: v.free });
      if (systemRoot && v.root === systemRoot && d.kind === 'hdd') add('watch', 'storage', 'systemOnHdd', 85, { name });
    }
    const usual = usualSpeed(d), s = speeds[speedKey(d)];
    if (usual && s && s.read < usual[0] * .5) add('watch', 'storage', 'diskSlow', 50, { name, read: s.read, low: usual[0] }, 'performance');
  }
  for (const s of [...disks.map((d) => ({ name: called(d), temp: d.temp, limit: d.limit, kind: d.kind })), ...heat]) {
    const level = heatLevel(s.temp, s.limit), data = { name: s.name, temp: s.temp, limit: s.limit, kind: s.kind };
    if (level === 'hot') add('bad', 'heat', 'tooHot', 95, data, 'temperature');
    // Processors and graphics cards are made to run near their limit under load; drives are not.
    else if (level === 'warm' && s.kind !== 'cpu' && s.kind !== 'gpu') add('watch', 'heat', 'warm', 60, data, 'temperature');
  }
  if (hw) {
    const m = hw.memory, slow = m.modules.filter((x) => x.rated && x.speed && x.rated - x.speed > 100);
    if (slow.length) add('watch', 'memory', 'ramSlow', 75, { speed: slow[0].speed, rated: slow[0].rated, gain: Math.round((slow[0].rated / slow[0].speed - 1) * 100) });
    if (!m.fixed && m.modules.length === 1 && m.slots >= 2) add('watch', 'memory', 'ramSingle', 58, { slots: m.slots });
    if (m.total && m.total < 7.5 * GB) add('watch', 'memory', m.fixed ? 'ramLittleFixed' : 'ramLittle', 62, { total: m.total });
    else if (m.total && m.total < 15 * GB && !m.fixed) add('tip', 'memory', 'ramLittle', 35, { total: m.total });

    for (const g of hw.gpus) {
      const last = g.vendor === 'nvidia' ? latest?.gpu : null, old = age(g.driverDate);
      if (last && newer(last.version, g.driver)) add('watch', 'graphics', 'gpuDriver', 48, { name: g.name, have: g.driver, last: last.version }, 'gpu-driver:nvidia');
      else if (!last && old > 365) add('tip', 'graphics', 'gpuDriverOld', 34, { name: g.name, months: Math.floor(old / 30) }, g.vendor in GPUS ? 'gpu-driver:' + g.vendor : null);
    }
    for (const l of hw.links ?? []) if (l.card && l.board && l.card > l.board) add('tip', 'graphics', 'pcie', 12, { name: l.name, card: l.card, board: l.board });
    for (const s of hw.screens ?? []) if (s.max >= s.hz * 1.2 && s.max - s.hz > 10) add('watch', 'graphics', 'screenHz', 65, { hz: s.hz, max: s.max, size: `${s.w} × ${s.h}` }, 'display-settings');

    const bios = age(hw.bios?.date);
    if (bios > 1095) add('tip', 'board', 'biosOld', 30, { version: hw.bios.version, years: Math.floor(bios / 365) }, BOARDS[hw.board?.maker] ?? BOARDS[hw.system?.maker] ? 'board-support' : null);
    if (hw.trouble?.length) add('bad', 'board', 'deviceTrouble', 70, { names: hw.trouble.map((t) => t.name).join(', '), count: hw.trouble.length }, 'device-manager');
    for (const n of hw.network) if (n.on && n.speed && n.speed <= 1e8 && /gbe|gigabit|2\.5g|5g|10g/i.test(n.name)) add('watch', 'network', 'netSlow', 57, { name: n.name });
    if (hw.battery?.health && hw.battery.health < 80) add('watch', 'system', 'battery', 52, { health: hw.battery.health });
    if (hw.os.secureBoot === false) add('tip', 'system', 'secureBoot', 28);
    if (hw.os.protection === false) add('watch', 'system', 'sip', 54);
    const up = age(hw.os.boot); if (up > 14) add('tip', 'system', 'restart', 25, { days: Math.floor(up) });
  }
  const pending = (latest?.updates ?? []), drivers = pending.filter((u) => u.driver), others = pending.filter((u) => !u.driver && !u.major);
  if (others.length) add('watch', 'system', 'updates', 56, { count: others.length, names: others.map((u) => u.title).join(', ') }, 'system-update');
  if (drivers.length) add('tip', 'board', 'driverUpdates', 32, { count: drivers.length, names: drivers.map((u) => u.model || u.title).join(', ') }, 'system-update');
  for (const u of pending.filter((x) => x.major)) add('tip', 'system', 'newSystem', 26, { name: u.title }, 'system-update');

  found.sort((a, b) => ORDER[a.level] - ORDER[b.level] || b.weight - a.weight);
  const known = { storage: disks.length > 0, heat: disks.some((d) => d.temp != null) || heat.length > 0, memory: !!hw, graphics: !!hw?.gpus.length, processor: !!hw, board: !!hw, network: !!hw?.network.length, system: !!hw };
  const parts = Object.fromEntries(PARTS.map((p) => [p, !known[p] ? 'unknown' : found.find((f) => f.part === p)?.level ?? 'good']));
  return { found, parts, care: care({ disks, hw, fans, latest, speeds }) };
}

/** Good habits that apply to this computer. Always at least two. */
function care({ disks, hw, latest, speeds }) {
  const out = [];
  if (!latest) out.push({ id: 'careLatest', action: 'latest' });
  if (disks.length && !Object.keys(speeds).length) out.push({ id: 'careSpeed', action: 'performance' });
  out.push({ id: 'careBackup' });
  if (disks.some((d) => d.kind === 'hdd')) out.push({ id: 'careHdd' });
  if (hw?.laptop) out.push({ id: 'careBattery' });
  else out.push({ id: 'careDust' });
  if (disks.some((d) => d.kind === 'ssd')) out.push({ id: 'careSsd' });
  return out.slice(0, 5);
}
