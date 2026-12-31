// Draws build/icon.png, build/icon.ico and the icon inside the app from src/ui/art.js. Run with: npm run icon
import { app, BrowserWindow } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { art, mark } from '../src/ui/art.js';
const root = path.join(import.meta.dirname, '..');
app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 1024, height: 1024, show: false, frame: false, transparent: true, webPreferences: { offscreen: true } });
  const shot = async (margin) => { await win.loadURL('data:text/html;base64,' + Buffer.from(`<body style="margin:0;overflow:hidden"><div style="padding:${margin}px">${art({ still: true }).replace('<svg', `<svg style="display:block" width="${1024 - margin * 2}"`)}</div>`).toString('base64')); await new Promise((r) => setTimeout(r, 600)); return win.webContents.capturePage(); };
  const full = await shot(0), mac = await shot(100);   // macOS leaves air around its icons
  fs.writeFileSync(path.join(root, 'build/icon.png'), full.toPNG()); fs.writeFileSync(path.join(root, 'build/icon-mac.png'), mac.toPNG());
  fs.writeFileSync(path.join(root, 'src/ui/assets/icon.png'), full.resize({ width: 256, height: 256, quality: 'best' }).toPNG());
  // Small sizes are drawn from the simple version at their exact size, not shrunk.
  const small = async (s) => { await win.loadURL('data:text/html;base64,' + Buffer.from(`<body style="margin:0;overflow:hidden">${mark().replace('<svg', `<svg style="display:block" width="${s}"`)}`).toString('base64')); await new Promise((r) => setTimeout(r, 250)); return (await win.webContents.capturePage({ x: 0, y: 0, width: s, height: s })).toPNG(); };
  const sizes = []; for (const s of [16, 20, 24, 32, 40, 48, 64]) sizes.push([s, await small(s)]);
  for (const s of [128, 256]) sizes.push([s, full.resize({ width: s, height: s, quality: 'best' }).toPNG()]);
  const head = Buffer.alloc(6 + sizes.length * 16); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4); let at = head.length;
  sizes.forEach(([s, png], i) => { const o = 6 + i * 16; head[o] = head[o + 1] = s % 256; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(png.length, o + 8); head.writeUInt32LE(at, o + 12); at += png.length; });
  fs.writeFileSync(path.join(root, 'build/icon.ico'), Buffer.concat([head, ...sizes.map((x) => x[1])])); app.quit();
});
