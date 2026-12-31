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
