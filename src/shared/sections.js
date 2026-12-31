// What the temperature page can show, and in which section each thing goes.
export const SECTIONS = ['disks', 'cpu', 'memory', 'gpu'];
/** The ways each page can be drawn. The first one is where it starts. */
export const TEMP_MODES = ['dials', 'bars', 'pie', 'case', 'heat'], HW_MODES = ['circuit', 'board', 'pie', 'orbit'];
/** How much larger everything is drawn on a big window: 1 up to a laptop, 1.25 on 1080p, 1.65 on 1440p, 2.5 on 4K. */
export const scaleFor = (w, h) => Math.min(2.5, Math.max(1, Math.round(Math.min(w / 1440, h / 860) * 20) / 20));

/** Where the processor and the memory modules on Windows start to be too hot. */
export const LIMITS = { cpu: 95, memory: 85 };

/** Everything that can be watched. A part without a thermometer is still listed, with how much of it is in use. */
export function sources({ disks = [], heat = [], load = {}, hw = null }) {
  const group = (kind, spare) => { const found = heat.filter((x) => x.kind === kind); return found.length ? found : spare ? [{ id: kind, kind, name: '', temp: null, limit: 100, ...spare }] : []; };
  return [
    ...disks.map((d) => ({ ...d, section: 'disks' })),
    ...group('cpu', {}).map((x) => ({ ...x, section: 'cpu', load: load.cpu ?? null })),
    ...group('memory', {}).map((x) => ({ ...x, section: 'memory', load: load.memory ?? null })),
    ...group('gpu', load.gpu != null || hw?.gpus.length ? { name: hw?.gpus[0]?.name ?? '' } : null).map((x) => ({ ...x, section: 'gpu', load: x.load ?? load.gpu ?? null })),
  ];
}
/** Turns a section on or off. The last one stays: an empty page helps nobody. */
export function toggled(show, section) {
  const next = SECTIONS.filter((s) => (s === section ? !show.includes(s) : show.includes(s)));
  return next.length ? next : show;
}
