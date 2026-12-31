import fs from 'node:fs';
import path from 'node:path';

const VIEWS = ['temperature', 'performance', 'hardware', 'report'];
const RULES = {   // name: [default, is this value acceptable?]
  lang: ['auto', (v) => ['auto', 'en', 'es'].includes(v)], units: ['c', (v) => ['c', 'f'].includes(v)], start: ['temperature', (v) => VIEWS.includes(v)],
  alerts: [true, (v) => typeof v === 'boolean'], splash: [true, (v) => typeof v === 'boolean'], motion: [true, (v) => typeof v === 'boolean'],
  speeds: [{}, (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((s) => s && ['read', 'write', 'random', 'at'].every((k) => Number.isFinite(s[k])))],
  hw: [null, (v) => v === null || (typeof v === 'object' && v.cpu && v.memory && Array.isArray(v.gpus))],   // the parts seen last time, to show them at once
};
export class Settings {
  constructor(file) {
    this.file = file; this.all = Object.fromEntries(Object.entries(RULES).map(([k, [v]]) => [k, v]));
    try { this.#take(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { /* first run, or a damaged file: start clean */ }
  }
  #take(patch) { for (const k of Object.keys(RULES)) if (patch && k in patch && RULES[k][1](patch[k])) this.all[k] = patch[k]; }
  save(patch) {
    this.#take(patch);
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const next = this.file + '.new'; fs.writeFileSync(next, JSON.stringify(this.all)); fs.renameSync(next, this.file);   // never left half written
    return this.all;
  }
}
