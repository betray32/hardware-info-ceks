import fs from 'node:fs';
import path from 'node:path';
import { HW_MODES, SECTIONS, TEMP_MODES } from '../shared/sections.js';

const VIEWS = ['temperature', 'hardware', 'performance', 'report'];
const RULES = {   // name: [default, is this value acceptable?]
  lang: ['auto', (v) => ['auto', 'en', 'es'].includes(v)], units: ['c', (v) => ['c', 'f'].includes(v)], start: ['temperature', (v) => VIEWS.includes(v)],
  asked: [false, (v) => typeof v === 'boolean'],   // whether the question of the first run was already shown
  tray: [true, (v) => typeof v === 'boolean'], trayTold: [false, (v) => typeof v === 'boolean'],   // closing leaves it next to the clock, and says so once
  tempMode: ['dials', (v) => TEMP_MODES.includes(v)], hwMode: ['circuit', (v) => HW_MODES.includes(v)], span: [120, (v) => [60, 120, 600].includes(v)],
  scores: [{}, (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((s) => s && Number.isFinite(s.at) && Array.isArray(s.values) && s.values.every(Number.isFinite))],
  fanNames: [{}, (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length <= 64 && Object.values(v).every((n) => typeof n === 'string' && n.trim() && n.length <= 30)],   // how each fan was called
  notices: [true, (v) => typeof v === 'boolean'], told: [{}, (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every(Number.isFinite)],   // what the notices already said, and when
  alerts: [true, (v) => typeof v === 'boolean'], splash: [true, (v) => typeof v === 'boolean'], motion: [true, (v) => typeof v === 'boolean'],
  top: [false, (v) => typeof v === 'boolean'], show: [SECTIONS, (v) => Array.isArray(v) && v.length > 0 && new Set(v).size === v.length && v.every((s) => SECTIONS.includes(s))],
  speeds: [{}, (v) => v && typeof v === 'object' && !Array.isArray(v) && Object.values(v).every((s) => s && ['read', 'write', 'random', 'at'].every((k) => Number.isFinite(s[k])))],
  hw: [null, (v) => v === null || (typeof v === 'object' && [v.cpu, v.os, v.board, v.bios, v.system].every((x) => x && typeof x === 'object') && [v.memory?.modules, v.gpus, v.network, v.audio].every(Array.isArray))],   // the parts seen last time, to show them at once
};
export class Settings {
  constructor(file) {
    this.file = file; this.all = Object.fromEntries(Object.entries(RULES).map(([k, [v]]) => [k, v]));
    try { this.#take(JSON.parse(fs.readFileSync(file, 'utf8'))); } catch { /* first run, or a damaged file: start clean */ }
  }
  #take(patch) { for (const k of Object.keys(RULES)) if (patch && k in patch && RULES[k][1](patch[k])) this.all[k] = patch[k]; }
  save(patch) {
    this.#take(patch);
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      const next = this.file + '.new'; fs.writeFileSync(next, JSON.stringify(this.all)); fs.renameSync(next, this.file);   // never left half written
    } catch (e) { console.warn('Settings not saved:', e.code); }   // a full or locked drive: they still hold until the app closes
    return this.all;
  }
}
