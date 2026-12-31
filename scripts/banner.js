// Draws docs/banner.svg, the animated picture at the top of the README. It carries its own font and needs no script.
import fs from 'node:fs';
import path from 'node:path';
import { art, tracks } from '../src/ui/art.js';

const root = path.join(import.meta.dirname, '..');
const font = fs.readFileSync(path.join(root, 'node_modules/@fontsource-variable/mona-sans/files/mona-sans-latin-wdth-normal.woff2')).toString('base64');
const xy = (r, a) => `${(r * Math.cos(a * Math.PI / 180)).toFixed(1)} ${(r * Math.sin(a * Math.PI / 180)).toFixed(1)}`;
const arc = (r) => `M${xy(r, 135)}A${r} ${r} 0 1 1 ${xy(r, 45)}`;
const tone = (x) => (x > .7 ? '#12e6ff' : x > .35 ? '#0a9bff' : '#0a5cf5');
const ROTORS = {
  disk: tracks([47, 41, 35], 5, 0).map((t) => `<path d="${t.d}" stroke="${tone(t.tone)}" stroke-width="3"/>`).join(''),
  chip: Array.from({ length: 16 }, (_, i) => { const long = i % 2 === 0, r = long ? 46 : 39, s = long ? 7 : 5, [x, y] = xy(r, i * 22.5).split(' ').map(Number); return `<path d="M${xy(28, i * 22.5)}L${xy(r - s / 2, i * 22.5)}" stroke="${long ? '#0a9bff' : '#0a5cf5'}" stroke-width="1.700"/><rect class="cell" style="animation-delay:-${(i * 7) % 16 * .13}s" x="${x - s / 2}" y="${y - s / 2}" width="${s}" height="${s}" rx="1.300" fill="${tone(long ? .9 : .5)}"/>`; }).join(''),
  fan: Array.from({ length: 9 }, (_, i) => { const a = i * 40; return `<path d="M${xy(27, a)}Q${xy(40, a + 4)} ${xy(48, a + 28)}A48 48 0 0 1 ${xy(48, a + 38)}Q${xy(39, a + 24)} ${xy(27, a + 22)}Z" fill="${tone((i * .37) % 1)}" opacity=".8"/>`; }).join(''),
};
const DIALS = [['Drives', '38°', .51, 'disk', 'turn'], ['CPU', '61°', .57, 'chip', ''], ['RAM', '46%', .46, 'chip', ''], ['GPU', '53°', .52, 'fan', 'fast']];
const dial = ([name, value, part, rotor, move], i) => `<g transform="translate(${590 + i * 168} 318)"><g class="in" style="animation-delay:${1.1 + i * .16}s"><g class="${move}">${ROTORS[rotor]}</g><path d="${arc(59)}" stroke="#1a2270" stroke-width="5"/><path class="fill" style="--to:${100 - part * 100};animation-delay:${1.4 + i * .16}s" pathLength="100" d="${arc(59)}" stroke="#14dcff" stroke-width="5"/><path d="M${xy(54, 45)}L${xy(64, 45)}" stroke="#ff6b7d" stroke-width="2.500"/><circle r="25" fill="#04062a"/><text y="6.500" class="v">${value}</text><text y="82" class="n">${name}</text></g></g>`;

fs.mkdirSync(path.join(root, 'docs'), { recursive: true });
fs.writeFileSync(path.join(root, 'docs', 'banner.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 440" role="img" aria-label="CekTemp+. Know how your hardware is doing." fill="none" stroke-linecap="round">
<defs><radialGradient id="g" cx=".2" cy=".45" r=".8"><stop offset="0" stop-color="#0a1f7a"/><stop offset="1" stop-color="#04062a"/></radialGradient><clipPath id="c"><rect width="1280" height="440" rx="20"/></clipPath></defs>
<style>@font-face{font-family:Mona;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:200 900;font-stretch:75% 125%}
text{font-family:Mona,system-ui,sans-serif;fill:#e9efff}.t{font-size:98px;font-weight:780;font-stretch:122%;letter-spacing:-.02em}.s{font-size:26px;font-weight:480;fill:#a9b5ea}.v{font-size:19px;font-weight:760;text-anchor:middle}.n{font-size:16px;font-weight:580;text-anchor:middle;fill:#a9b5ea}
.in{animation:in .7s cubic-bezier(.2,.8,.2,1) both}@keyframes in{from{opacity:0;transform:translateY(14px)}}
.fill{stroke-dasharray:100 200;stroke-dashoffset:var(--to);animation:fill 1.4s cubic-bezier(.2,.8,.2,1) both}@keyframes fill{from{stroke-dashoffset:100}}
.turn{animation:turn 9s linear infinite}.fast{animation:turn 3.500s linear infinite}@keyframes turn{to{transform:rotate(360deg)}}
.cell{animation:cell 2.100s ease-in-out infinite}@keyframes cell{50%{opacity:.25}}
.wave{transform-origin:236px 220px;animation:wave 4.500s cubic-bezier(.2,.6,.4,1) infinite}@keyframes wave{from{transform:scale(.8);opacity:.6}to{transform:scale(3.200);opacity:0}}
@media (prefers-reduced-motion:reduce){*{animation:none!important}.wave{opacity:0}}</style>
<g clip-path="url(#c)"><rect width="1280" height="440" fill="url(#g)"/>
${[0, 1.5, 3].map((d) => `<circle class="wave" style="animation-delay:${d}s" cx="236" cy="220" r="150" stroke="#14b4ff" stroke-width="1"/>`).join('')}
<svg x="36" y="20" width="400" height="400">${art({ bare: true, id: 'b' }).replace(/^<svg/, '<svg width="400" height="400"')}</svg>
<g class="in" style="animation-delay:.7s"><text class="t" x="522" y="146">CekTemp+</text></g><g class="in" style="animation-delay:.9s"><text class="s" x="527" y="194">Know how your hardware is doing.</text></g>
${DIALS.map(dial).join('\n')}</g></svg>
`);
