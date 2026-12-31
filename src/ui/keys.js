// Every shortcut of the app, in one list. The map in Settings is drawn from it, so it always tells the truth.
// Plain keys act on what is on screen; Alt (Option on a Mac) and a number goes to a page.
export const GROUPS = ['see', 'pages', 'move', 'do', 'window'];
export const KEYS = [
  ...['disks', 'cpu', 'memory', 'gpu'].map((s, i) => ({ id: 'section', arg: s, cap: String(i + 1), group: 'see' })),
  { id: 'all', cap: '0', group: 'see' }, { id: 'mode', cap: 'X', group: 'see' },
  ...['disks', 'cpu', 'memory', 'gpu'].map((s, i) => ({ id: 'only', arg: s, cap: String(i + 1), shift: true, group: 'see' })),
  ...['temperature', 'hardware', 'performance', 'report'].map((v, i) => ({ id: 'page', arg: v, cap: String(i + 1), alt: true, group: 'pages' })),
  { id: 'before', cap: 'Q', group: 'pages' }, { id: 'after', cap: 'E', group: 'pages' },
  { id: 'move', arg: [0, -1], cap: 'W', group: 'move', repeat: true }, { id: 'move', arg: [-1, 0], cap: 'A', group: 'move', repeat: true }, { id: 'move', arg: [0, 1], cap: 'S', group: 'move', repeat: true }, { id: 'move', arg: [1, 0], cap: 'D', group: 'move', repeat: true },
  { id: 'analyze', cap: 'R', group: 'do' }, { id: 'speed', cap: 'P', group: 'do' }, { id: 'versions', cap: 'V', group: 'do' },
  { id: 'units', cap: 'U', group: 'do' }, { id: 'language', cap: 'L', group: 'do' },
  { id: 'top', cap: 'T', group: 'window' }, { id: 'small', cap: 'M', group: 'window' }, { id: 'full', cap: 'F', group: 'window' }, { id: 'full', cap: 'F11', group: 'window', again: true },
  { id: 'settings', cap: 'G', group: 'window' }, { id: 'map', cap: 'H', group: 'window' }, { id: 'map', cap: 'F1', group: 'window', again: true },
];

/** The name of the key that was pressed, as it is written on the keyboard. */
export function cap(e) {
  const digit = /^(Digit|Numpad)(\d)$/.exec(e.code ?? '');   // Option and a number writes a symbol on a Mac
  if (digit) return digit[1] === 'Digit' || /^\d$/.test(e.key ?? '') ? digit[2] : null;   // without Num Lock the pad is arrows, Home and End
  if (/^F\d+$/.test(e.key ?? '')) return e.key;
  if (/^[a-z]$/i.test(e.key ?? '')) return e.key.toUpperCase();
  return /^Key([A-Z])$/.exec(e.code ?? '')?.[1] ?? null;   // other alphabets, and Option with a letter
}
/** The shortcut for a key press, or null. */
export function match(e) {
  if (e.ctrlKey || e.metaKey) return null;
  const c = cap(e); if (!c) return null;
  if (/\d/.test(c) && c.length === 1) return KEYS.find((k) => k.cap === c && !!k.alt === !!e.altKey && !!k.shift === !!e.shiftKey) ?? null;
  if (e.altKey || e.shiftKey) return null;
  return KEYS.find((k) => k.cap === c && !k.alt && !k.shift) ?? null;
}
/** How it is written: Alt+1, or ⌥1 on a Mac. */
export const written = (k, mac) => (k.alt ? (mac ? '⌥' : 'Alt+') : k.shift ? (mac ? '⇧' : 'Shift+') : '') + k.cap;
