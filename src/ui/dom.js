const NS = 'http://www.w3.org/2000/svg';
function fill(e, props, kids) {
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat(3)) if (kid != null && kid !== false) e.append(kid);
  return e;
}
export const h = (tag, props, ...kids) => fill(document.createElement(tag), props, kids);
export const s = (tag, props, ...kids) => fill(document.createElementNS(NS, tag), props, kids);
/** Changes a text only when it is different, so nothing is painted for free. */
export const put = (e, text) => { if (e && e.textContent !== text) e.textContent = text; };
const PATHS = {
  m_dials: 'M12 4a8 8 0 1 0 8 8M12 12l5-5M12 4v2', m_bars: 'M4 20V10h4v10M10 20V4h4v16M16 20v-7h4v7', m_pie: 'M11 4a8 8 0 1 0 9 9h-9zM15 3a7 7 0 0 1 6 6h-6z', m_case: 'M6 3h12v18H6zM9 7h6M9 10h6M12 16.500m-1.500 0a1.500 1.500 0 1 0 3 0 1.500 1.500 0 1 0-3 0', m_heat: 'M4 5h4v4H4zM10 5h4v4h-4zM16 5h4v4h-4zM4 15h4v4H4zM10 15h4v4h-4zM16 15h4v4h-4zM4 12h16',
  m_circuit: 'M9 9h6v6H9zM12 9V4M12 15v5M9 12H4M15 12h5M4 4h3M17 20h3', m_board: 'M12 3l9 5-9 5-9-5zM3 8v4l9 5 9-5V8M12 13v4', m_orbit: 'M12 12m-2.500 0a2.500 2.500 0 1 0 5 0 2.500 2.500 0 1 0-5 0M3.500 16.500c1 2 6-.5 10.500-4s7-7 6.500-8.500-6 .5-10.500 4-7.500 6.500-6.500 8.500z',
  edit: 'M4 20l1-4L16.500 4.500l3 3L8 19zM14 7l3 3',
  devices: 'M7 8h10a4.500 4.500 0 0 1 4 6l-.8 2.500a2 2 0 0 1-3.500.5L15 15H9l-1.700 2a2 2 0 0 1-3.500-.5L3 14a4.500 4.500 0 0 1 4-6zM8 10.500v3M6.500 12h3M15.500 11h.01M17 13h.01', gamepad: 'M7 8h10a4.500 4.500 0 0 1 4 6l-.8 2.500a2 2 0 0 1-3.500.5L15 15H9l-1.700 2a2 2 0 0 1-3.500-.5L3 14a4.500 4.500 0 0 1 4-6zM8 10.500v3M6.500 12h3M15.500 11h.01M17 13h.01', keyboard: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M8 14h8', mouse: 'M12 3a5 5 0 0 1 5 5v8a5 5 0 0 1-10 0V8a5 5 0 0 1 5-5zM12 7v3', headset: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v5H4zM17 14h3v5h-3z', microphone: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM6 11a6 6 0 0 0 12 0M12 17v4M9 21h6', camera: 'M4 7h11v10H4zM15 11l5-3v8l-5-3', phone: 'M8 3h8v18H8zM11 18h2', printer: 'M7 8V3h10v5M5 8h14v8H5zM7 14h10v7H7z', drive: 'M8 3h8v5H8zM6 8h12v13H6z', radio: 'M8 8l8 8-4 4V4l4 4-8 8', other: 'M9 3v5M15 3v5M7 8h10v4a5 5 0 0 1-10 0zM12 17v4', tray: 'M4 13l2-8h12l2 8v6H4zM4 13h5l1 2h4l1-2h5', versions: 'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5', folder: 'M3 6h6l2 2h10v11H3z', compare: 'M5 20V9M10 20V4M15 20v-8M20 20V7',
  full: 'M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5', leave: 'M9 4v5H4M20 9h-5V4M15 20v-5h5M4 15h5v5',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7.500 7.500 0 0 1-2.500 1.500L14.300 21h-4l-.4-2.100a7.500 7.500 0 0 1-2.500-1.500l-1.900.7-2-3.400 1.600-1.200a7.500 7.500 0 0 1 0-3L3.500 9.300l2-3.400 1.900.7a7.500 7.500 0 0 1 2.500-1.500L10.300 3h4l.3 2.100a7.500 7.500 0 0 1 2.500 1.500l1.900-.7 2 3.400-1.600 1.200a7.500 7.500 0 0 1 0 3z',
  look: 'M12 3a9 9 0 1 0 0 18c1.500 0 2-1 1.500-2.200-.6-1.600.3-2.800 2-2.800H18a3 3 0 0 0 3-3c0-5.500-4-10-9-10zM7.500 12h.01M9.500 7.500h.01M14.500 7.500h.01', keys: 'M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M8 14h8',
  pin: 'M9 3h6l-.8 6.500 3.300 3.500v2H6.500v-2L9.800 9.500zM12 15v6',
  temperature: 'M14 14.500V5a2 2 0 1 0-4 0v9.500a4 4 0 1 0 4 0zM12 9v8', performance: 'M4 18a9 9 0 1 1 16 0M12 15l4-6', hardware: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4', report: 'M6 3h9l4 4v14H6zM9 13l2 2 4-4',
  hdd: 'M5 3h14v18H5zM12 6a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 11l4 6', ssd: 'M4 6h16v12H4zM8 9v6M12 9v6M16 9v6', gpu: 'M3 6v14M3 8h18v9H3zM9.500 12.500m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 12.500m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0', graphics: 'M3 6v14M3 8h18v9H3zM9.500 12.500m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0M16 12.500m-2 0a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  cpu: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4', processor: 'M7 7h10v10H7zM10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4', memory: 'M3 8h18v7H3zM6 15v3M10 15v3M14 15v3M18 15v3M7 10.500v2M12 10.500v2M17 10.500v2', storage: 'M4 6h16v5H4zM4 13h16v5H4zM7 8.500h.01M7 15.500h.01', board: 'M4 4h16v16H4zM8 8h4v4H8zM15 8v5M8 16h8', network: 'M12 18.500h.01M8.500 15a5 5 0 0 1 7 0M5.500 12a9 9 0 0 1 13 0M2.500 9a13 13 0 0 1 19 0', audio: 'M4 10v4h4l5 4V6L8 10zM16.500 9a4 4 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11', battery: 'M3 8h15v8H3zM21 11v2M6 11v2M9 11v2M12 11v2', screens: 'M3 5h18v11H3zM9 20h6M12 16v4', system: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM12 12l8-4.500M12 12v9M12 12L4 7.500', heat: 'M14 14.500V5a2 2 0 1 0-4 0v9.500a4 4 0 1 0 4 0zM12 9v8',
  good: 'M5 12.500l4.500 4.500L19 7.500', watch: 'M12 4l9 16H3zM12 10v4M12 17h.01', bad: 'M8 3h8l5 5v8l-5 5H8l-5-5V8zM12 8v5M12 16h.01', tip: 'M9 18h6M10 21h4M8 14a6 6 0 1 1 8 0c-.7.700-1 1.300-1 2H9c0-.7-.3-1.300-1-2z', unknown: 'M5 12h14', care: 'M12 20s-8-4.500-8-10.500A4.500 4.500 0 0 1 12 7a4.500 4.500 0 0 1 8 2.500C20 15.500 12 20 12 20z', close: 'M6 6l12 12M18 6L6 18',
};
export const icon = (name) => s('svg', { class: 'i', viewBox: '0 0 24 24', 'aria-hidden': 'true' }, s('path', { d: PATHS[name] ?? PATHS.unknown }));
/** Ends what moves inside something that is about to go. An endless animation would keep it in memory for ever. */
export const still = (el) => { for (const a of el.getAnimations({ subtree: true })) a.cancel(); };
