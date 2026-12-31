// The optional reader of processor temperature and fans (native/CekTempSensors.cs). The app starts its task and listens.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { app } from 'electron';

const PIPE = '\\\\.\\pipe\\cektemp-sensors', system32 = (f) => path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', f);
const folder = () => (app.isPackaged ? path.join(process.resourcesPath, 'sensors') : path.join(app.getAppPath(), 'native', 'dist'));
const copy = () => path.join(process.env.ProgramFiles ?? 'C:\\Program Files', 'CekTemp Sensors', 'CekTempSensors.exe');
const run = (file, args) => new Promise((done) => execFile(file, args, { windowsHide: true }, (e) => done(e ? (typeof e.code === 'number' ? e.code : 1) : 0)));

/** Checks one line from the reader; what it says is shown, so it must be what is expected. */
export function parseLine(line) {
  const num = (v, max) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= max ? v : null), text = (v) => (typeof v === 'string' ? v.slice(0, 80) : '');
  try {
    const j = JSON.parse(line); if (!j || !Array.isArray(j.fans)) return null;
    return { cpu: num(j.cpu, 130) || null, name: text(j.name), chip: text(j.chip), memory: (Array.isArray(j.memory) ? j.memory : []).slice(0, 16).map((m) => ({ id: text(m?.id), name: text(m?.name), temp: num(m?.temp, 130) })).filter((m) => m.id && m.temp), fans: j.fans.slice(0, 16).map((f) => ({ id: text(f?.id), name: text(f?.name), rpm: num(f?.rpm, 30000) })).filter((f) => f.id && f.rpm != null) };
  } catch { return null; }
}

export class Reader {
  #socket = null; #timer = null; #tries = 0; #on = false;
  last = null;
  constructor(heard = () => {}) { this.heard = heard; }
  get available() { return process.platform === 'win32' && fs.existsSync(path.join(folder(), 'CekTempSensors.exe')); }
  get enabled() { return process.platform === 'win32' && fs.existsSync(copy()); }
  start() { if (this.enabled && !this.#on) { this.#on = true; this.#tries = 0; this.#connect(); } }
  stop() { this.#on = false; clearTimeout(this.#timer); this.#socket?.destroy(); this.#socket = null; this.last = null; }
  #connect() {
    if (!this.#on) return;
    let rest = ''; const s = this.#socket = net.connect(PIPE);
    s.setEncoding('utf8');
    s.on('data', (d) => { rest += d; const lines = rest.split('\n'); rest = lines.pop().slice(0, 1e5); const r = lines.length && parseLine(lines.at(-1)); if (r) { this.last = { ...r, at: Date.now() }; this.#tries = 0; this.heard(r); } });
    s.on('error', () => {});
    s.on('close', async () => {
      if (this.#socket !== s || !this.#on) return;
      this.last = null;
      if (this.#tries++ % 5 === 0) await run(system32('schtasks.exe'), ['/Run', '/TN', 'CekTemp sensors']);
      if (this.#on) this.#timer = setTimeout(() => this.#connect(), Math.min(1000 * this.#tries, 30000));
    });
  }
  /** 'ok', 'no' when the permission was not given, or 'failed' with the step that did. */
  async change(on) {
    this.stop();
    const code = await run(path.join(folder(), 'CekTempSensors.exe'), [on ? 'enable' : 'disable']);
    this.start();
    return { result: code === 0 ? 'ok' : code === 3 ? 'no' : 'failed', code };
  }
}
