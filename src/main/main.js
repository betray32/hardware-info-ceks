import { Tray, nativeImage, shell, app, BrowserWindow, dialog, ipcMain, Menu, MessageChannelMain, nativeTheme, Notification, powerMonitor, protocol, screen, utilityProcess } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { Settings } from './settings.js';
import { Reader } from './reader.js';
import { LIMITS, scaleFor } from '../shared/sections.js';
import * as links from './links.js';
import { language, resolve } from '../ui/i18n.js';

const here = import.meta.dirname, mac = process.platform === 'darwin';
const UI = path.join(here, '..', 'ui'), SHARED = path.join(here, '..', 'shared');
const FONTS = path.join(here, '..', '..', 'node_modules', '@fontsource-variable', 'mona-sans', 'files');
const HOME = 'cektemp://app/index.html', GROUND = '#04062a';

if (process.env.CEKTEMP_PROFILE) app.setPath('userData', process.env.CEKTEMP_PROFILE);
protocol.registerSchemesAsPrivileged([{ scheme: 'cektemp', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.setAppUserModelId('com.betray32.cektemp');

let leaving = Promise.resolve(), size = [1260, 820];
let win = null, engine = null, settings = null, latest = null, hw = null;
const reader = new Reader((r) => watchReader(r)), warned = new Map();
const words = () => language(resolve(settings.all.lang, app.getLocale()), settings.all.units === 'f');

// ---------- the process that reads the sensors ----------
/** Lets it finish what it has open: a speed test in progress removes its file. */
function stopEngine() {
  const old = engine; engine = null; if (!old) return Promise.resolve();
  return new Promise((done) => { const force = setTimeout(() => { old.kill(); done(); }, 3000); old.once('exit', () => { clearTimeout(force); done(); }); old.postMessage({ ask: 'quit' }); });
}
function startEngine() {
  stopEngine();
  const mine = engine = utilityProcess.fork(path.join(here, '..', 'engine', 'process.js'), [], { serviceName: 'CekTemp sensors' });
  const { port1, port2 } = new MessageChannelMain();
  mine.postMessage(null, [port1]);
  win.webContents.postMessage('engine-port', null, [port2]);
  const waiting = mine.waiting = new Map();
  mine.on('message', (m) => { if (m.hot) alertHot(m.hot); if (m.reply) waiting.get(m.reply.id)?.(m.reply); });
  mine.on('exit', () => {
    for (const done of [...waiting.values()]) done({ error: true });
    if (engine === mine) { engine = null; if (win && !win.isDestroyed()) win.webContents.send('engine-exit'); }
  });
}
let asked = 0, saved = null;
/** Asks the engine for something slow, so this process never waits for it. */
const ask = (what, data) => new Promise((done) => {
  if (!engine) return done(null);
  const id = ++asked, { waiting } = engine; waiting.set(id, (r) => { waiting.delete(id); done(r.error ? null : r.value); });
  engine.postMessage({ ask: what, id, data });
});
function alertHot({ name, temp, limit }) {
  if (!settings.all.alerts || !Notification.isSupported()) return;
  const { t, f } = words(), n = new Notification({ title: t('hotTitle', name || t('chip')), body: t('hotBody', f.temp(temp), f.temp(limit)) });
  n.on('click', () => reveal()); n.show();
}

/** The same rule the engine uses: two hot readings in a row, and again only after it cools down. */
function watchReader(r) {
  for (const x of [...(r.cpu ? [{ id: 'cpu', name: r.name, temp: r.cpu, limit: LIMITS.cpu }] : []), ...r.memory.map((m) => ({ ...m, limit: LIMITS.memory }))]) {
    const s = warned.get(x.id) ?? { hot: 0, told: false }; warned.set(x.id, s);
    s.hot = x.temp >= x.limit ? s.hot + 1 : 0;
    if (s.hot >= 2 && !s.told) { s.told = true; alertHot(x); }
    if (x.temp < x.limit - 5) s.told = false;
  }
}

// ---------- next to the clock ----------
let tray = null, quitting = false, lines = [];
const reveal = () => { if (quitting) return; if (!win) return createWindow(); if (win.isMinimized()) win.restore(); win.show(); win.focus(); win.webContents.send('seen', true); };
const tell = (id, arg, show = true) => { if (show) reveal(); win?.webContents.send('do', { id, arg }); };
function trayMenu() {
  const { t } = words(), all = settings.all;
  return Menu.buildFromTemplate([
    ...lines.map((label) => ({ label, enabled: false })), ...(lines.length ? [{ type: 'separator' }] : []),
    { label: t('trayOpen'), click: reveal }, { label: t('kg_pages'), submenu: ['temperature', 'hardware', 'performance', 'report'].map((v) => ({ label: t(v), click: () => tell('page', v) })) },
    { label: t('k_analyze'), click: () => tell('analyze') }, { type: 'separator' },
    { label: t('top'), type: 'checkbox', checked: all.top, click: () => tell('top', undefined, false) }, { label: t('k_small'), click: () => { reveal(); calls.small(); } }, { label: t('settings'), click: () => tell('settings') }, { type: 'separator' },
    { label: t('trayQuit'), click: () => app.quit() },
  ]);
}
/** Shows or removes the icon, as chosen in the settings. */
function syncTray() {
  if (!settings.all.tray) { tray?.destroy(); tray = null; return; }
  if (tray) return;
  try {
    const picture = nativeImage.createFromPath(path.join(UI, 'assets', mac ? 'trayTemplate.png' : 'tray.png'));
    tray = new Tray(picture); tray.setToolTip('CekTemp+');
    const menu = () => tray?.popUpContextMenu(trayMenu());
    tray.on('right-click', menu); tray.on('click', mac ? menu : reveal);
  } catch (e) { tray = null; console.warn('No tray:', e.message); }
}
/** Closing the window keeps the app at work, unless the settings say otherwise. */
function hide() {
  const away = () => { win?.hide(); win?.webContents.send('seen', false); };   // a Mac does not tell the page, which then reads less often
  if (win.isFullScreen()) { win.once('leave-full-screen', away); win.setFullScreen(false); } else away();
  if (settings.all.trayTold || !Notification.isSupported()) return;
  settings.save({ trayTold: true }); const { t } = words(), n = new Notification({ title: t('trayTitle'), body: t(mac ? 'trayBodyMac' : 'trayBody') }); n.on('click', reveal); n.show();
}

// ---------- window ----------
function createWindow() {
  win = new BrowserWindow({
    width: 1260, height: 820, minWidth: 400, minHeight: 300, alwaysOnTop: settings.all.top, show: false, backgroundColor: GROUND, icon: path.join(UI, 'assets', 'icon.png'),
    titleBarStyle: mac ? 'hiddenInset' : 'hidden', ...(!mac && { titleBarOverlay: { color: GROUND, symbolColor: '#e9efff', height: 52 } }), ...(mac && { trafficLightPosition: { x: 18, y: 19 } }),
    webPreferences: { preload: path.join(here, 'preload.cjs'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  const wc = win.webContents;
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  wc.on('will-navigate', (e) => { if (e.url !== HOME) e.preventDefault(); });
  wc.on('did-finish-load', startEngine);
  wc.on('render-process-gone', (_, d) => { if (d.reason !== 'clean-exit' && win && !win.isDestroyed()) win.reload(); });
  let settle; win.on('resize', () => { clearTimeout(settle); settle = setTimeout(fit, 60); });
  for (const e of ['enter-full-screen', 'leave-full-screen']) win.on(e, () => { fit(); wc.send('full', win.isFullScreen()); });
  wc.on('dom-ready', () => fit(true));
  win.once('ready-to-show', () => win.show());
  win.on('close', (e) => { if (quitting || !tray) return; e.preventDefault(); hide(); });
  win.on('session-end', () => { quitting = true; });
  win.on('closed', () => { win = null; leaving = stopEngine(); reader.stop(); });
  win.loadURL(HOME);
}
/** Everything grows with the window. It is all drawn again at the new size, so it stays sharp. */
let scale = 0;
function fit(again = false) {
  if (!win || win.isDestroyed() || win.isMinimized()) return;
  const [w, h] = win.getContentSize(), next = scaleFor(w, h); if (next === scale && !again) return;
  scale = next; win.webContents.setZoomFactor(next);
  if (mac) win.setWindowButtonPosition({ x: 18, y: Math.round(26 * next - 7) }); else win.setTitleBarOverlay({ height: Math.round(52 * next) });
}
const screens = () => screen.getAllDisplays().map((d) => ({ name: d.label, w: Math.round(d.size.width * d.scaleFactor), h: Math.round(d.size.height * d.scaleFactor), hz: Math.round(d.displayFrequency), internal: d.internal }));

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
async function serve(request) {
  const url = new URL(request.url), p = decodeURIComponent(url.pathname);
  const [base, rel] = p.startsWith('/shared/') ? [SHARED, p.slice(8)] : p.startsWith('/fonts/') ? [FONTS, p.slice(7)] : [UI, p.slice(1)];
  const file = path.join(base, rel), r = path.relative(base, file);
  if (url.host !== 'app' || !r || r.startsWith('..') || path.isAbsolute(r)) return new Response('', { status: 403 });
  try { return new Response(await fs.promises.readFile(file), { headers: { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' } }); } catch { return new Response('', { status: 404 }); }
}

// ---------- what the window can ask for ----------
/** The foot of each page on paper. */
const FOOT = '<div style="font: 12px Helvetica, Arial, sans-serif; color: #6a73a3; width: 100%; padding: 0 .5in; display: flex; justify-content: space-between"><span>CekTemp+</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>';
const calls = {
  start: () => ({ full: win?.isFullScreen() ?? false,  settings: settings.all, system: app.getLocale(), mac, version: app.getVersion(), screens: screens(), apps: links.apps(), reader: { available: reader.available, enabled: reader.enabled } }),
  save: (patch) => { const { hw: _, ...rest } = patch ?? {}; const all = settings.save(rest); if ('top' in rest) win?.setAlwaysOnTop(all.top); if ('tray' in rest) syncTray(); return all; },
  status: (list) => { lines = (Array.isArray(list) ? list : []).slice(0, 8).map((x) => String(x).slice(0, 80)); tray?.setToolTip(['CekTemp+', ...lines.slice(0, 3)].join('\n').slice(0, 120)); },
  hardware: async () => { const found = await ask('hardware'); if (found) { hw = found; settings.save({ hw }); } return found; },
  devices: async () => { const list = await ask('devices'); if (list && hw) hw = { ...hw, devices: list }; return list; },
  latest: async () => { const known = hw ?? settings.all.hw; if (!known) return null; latest = await ask('latest', known); return latest; },
  open: (name) => links.open(String(name), { hw: hw ?? settings.all.hw, latest }),
  reader: () => (reader.last && Date.now() - reader.last.at < 8000 ? reader.last : null),
  'reader-change': async (on) => ({ ...await reader.change(on === true), enabled: reader.enabled }),
  'restart-engine': () => { if (!engine && win) startEngine(); },
  /** A small window for a corner, and back to the size it had. */
  small: () => {
    const full = win.isFullScreen(), filled = full || win.isMaximized(), now = win.getNormalBounds(), small = !filled && now.width <= 720; if (now.width > 720) size = [now.width, now.height];
    const [width, height] = small ? size : [420, 460], area = screen.getDisplayMatching(now).workArea;   // the right edge stays where it is
    const place = () => win?.setBounds({ x: Math.max(area.x, Math.min(now.x + now.width, area.x + area.width) - width), y: Math.max(area.y, Math.min(now.y, area.y + area.height - height)), width, height }, true);
    if (full) { win.once('leave-full-screen', () => setTimeout(place, 50)); win.setFullScreen(false); } else { if (filled) win.unmaximize(); place(); }   // a Mac takes a moment to leave the full screen
  },
  full: (on) => win.setFullScreen(typeof on === 'boolean' ? on : !win.isFullScreen()),
  /** Shows a file where it is. It never opens it, and never reaches another computer. */
  reveal: (file) => { const p = String(file ?? ''); if (!path.isAbsolute(p) || /^[\\/]{2}/.test(p) || !fs.existsSync(p)) return false; shell.showItemInFolder(path.normalize(p)); return true; },
  ceksize: (root) => links.ceksize(String(root ?? '')),
  /** Only the report that was just saved can be opened: the window never says a path. */
  'open-saved': async (what) => { if (!saved || !fs.existsSync(saved)) return false; if (what === 'folder') { shell.showItemInFolder(saved); return true; } return !(await shell.openPath(saved)); },
  pdf: async (name) => {
    const { canceled, filePath } = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('documents'), `${String(name).replace(/[^\p{L}\p{N} +-]/gu, '')}.pdf`), filters: [{ name: 'PDF', extensions: ['pdf'] }] });
    if (canceled || !filePath) return false;
    const own = /\.pdf$/i.test(filePath), file = own ? filePath : `${filePath}.pdf`;
    win.webContents.setZoomFactor(1);   // paper has a size of its own
    try { await fs.promises.writeFile(file, await win.webContents.printToPDF({ printBackground: true, generateTaggedPDF: true, generateDocumentOutline: true, pageSize: 'A4', margins: { top: .5, bottom: .65, left: .5, right: .5 }, displayHeaderFooter: true, headerTemplate: '<i></i>', footerTemplate: FOOT }), { flag: own ? 'w' : 'wx' }); saved = file; return { name: path.basename(file), folder: path.basename(path.dirname(file)) }; } finally { fit(true); }
  },
};
for (const [name, fn] of Object.entries(calls)) ipcMain.handle(name, (e, arg) => { if (e.senderFrame?.url !== HOME) throw new Error('denied'); return fn(arg); });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (app.isReady()) reveal(); }); app.on('activate', () => { if (app.isReady()) reveal(); });
  app.on('before-quit', () => { quitting = true; });
  app.on('window-all-closed', () => leaving.then(() => app.quit()));
  let ready = false; app.on('will-quit', (e) => { if (ready) return; e.preventDefault(); leaving.then(() => setTimeout(() => { ready = true; app.quit(); }, 20)); });   // asked again in the same breath, Electron ignores it
  app.whenReady().then(() => {
    settings = new Settings(path.join(app.getPath('userData'), 'settings.json'));
    nativeTheme.themeSource = 'dark';
    Menu.setApplicationMenu(mac ? Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { label: words().t('viewMenu'), submenu: [{ role: 'togglefullscreen' }] }, { role: 'windowMenu' }]) : null);
    protocol.handle('cektemp', serve);
    syncTray(); createWindow(); reader.start();
    for (const e of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(e, () => win?.webContents.send('screens', screens()));
    powerMonitor.on('resume', () => engine?.postMessage({ ask: 'awake' }));
  });
}
