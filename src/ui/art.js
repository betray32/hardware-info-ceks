// The picture of CekTemp+: a disk drawn as a circuit, with a thermometer where the arm of the drive would be.
// It is made of plain text, so the splash, the icon and the README banner all come from here.
const random = (seed) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const at = (r, a) => [512 + r * Math.cos(a), 512 + r * Math.sin(a)];
const p = ([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`;
const deg = Math.PI / 180, ARM = 42 * deg;

/** Traces that leave the disk, bend and end in a square, like the branches of CekSize+. */
function traces() {
  const next = random(7), out = [], n = 34;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 2 * Math.PI, off = Math.abs(((a - ARM + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
    if (off < .27) continue;   // room for the thermometer
    const tall = i % 3 === 0, r1 = 326 + next() * 26, side = .06 + next() * .03, r2 = r1 + 34, r3 = tall ? 430 + next() * 22 : 388 + next() * 26;
    const end = at(r3, a + side), s = tall ? 30 + next() * 10 : 17 + next() * 7;
    out.push({ d: `M${p(at(304, a))}L${p(at(r1, a))}L${p(at(r2, a + side))}L${p(end)}`, end, s, w: tall ? 9 : 6, delay: .35 + off * .22, bright: tall });
  }
  return out;
}
/** Broken rings: the tracks of the disk. */
export function tracks(radii, seed = 3, cx = 512) {
  const next = random(seed), out = [];
  radii.forEach((r, k) => {
    let a = next() * 6, left = 2 * Math.PI; const gap = 16 / r;
    while (left > .25) {
      const span = Math.min(left - gap, .35 + next() * 1.7); if (span < .08) break;
      const from = [cx + r * Math.cos(a), cx + r * Math.sin(a)], to = [cx + r * Math.cos(a + span), cx + r * Math.sin(a + span)];
      out.push({ d: `M${p(from)}A${r} ${r} 0 ${span > Math.PI ? 1 : 0} 1 ${p(to)}`, ring: k, tone: next() }); a += span + gap; left -= span + gap;
    }
  });
  return out;
}

/** still: no animation, for the icon. bare: without the background. */
export function art({ still = false, bare = false, id = 'a' } = {}) {
  const T = traces(), R = tracks([288, 250, 212, 176]);
  const line = (t, w, c, extra = '') => `<path class="${id}l" style="--d:${t.delay}s" pathLength="1" d="${t.d}" stroke="${c}" stroke-width="${w}"${extra}/>`;
  const box = (t, grow, fill) => `<rect class="${id}n" style="--d:${(t.delay + .5).toFixed(2)}s" x="${(t.end[0] - t.s / 2 - grow).toFixed(1)}" y="${(t.end[1] - t.s / 2 - grow).toFixed(1)}" width="${(t.s + grow * 2).toFixed(1)}" height="${(t.s + grow * 2).toFixed(1)}" rx="${4 + grow / 2}" fill="${fill}"/>`;
  const tone = (x) => (x > .7 ? '#12e6ff' : x > .35 ? '#0a9bff' : '#0a5cf5');
  const ring = (t, w, o = 1) => `<path class="${id}r" style="--d:${(.05 + t.ring * .1).toFixed(2)}s" pathLength="1" d="${t.d}" stroke="${tone(t.tone)}" stroke-width="${w}" opacity="${o}"/>`;
  const style = still ? '' : `<style>
.${id}l,.${id}r{stroke-dasharray:1 2;animation:${id}t .8s var(--d) cubic-bezier(.3,0,.2,1) both}.${id}r{animation-duration:1s}@keyframes ${id}t{from{stroke-dashoffset:1.02}to{stroke-dashoffset:0}}
.${id}n{transform-box:fill-box;transform-origin:center;animation:${id}n .35s var(--d) cubic-bezier(.3,1.6,.5,1) both}@keyframes ${id}n{from{transform:scale(0);opacity:0}}
.${id}g{animation:${id}g .9s .7s ease-out both}@keyframes ${id}g{from{opacity:0}}
.${id}h{transform-origin:512px 512px;animation:${id}h .6s cubic-bezier(.3,1.5,.5,1) both}@keyframes ${id}h{from{transform:scale(0)}}
.${id}a{transform-origin:868px 833px;animation:${id}a .8s .45s cubic-bezier(.3,1.25,.4,1) both}@keyframes ${id}a{from{transform:rotate(38deg);opacity:0}}
.${id}m{transform-box:fill-box;transform-origin:right;animation:${id}m .9s 1s cubic-bezier(.3,0,.1,1) both}@keyframes ${id}m{from{transform:scaleX(0)}}
@media (prefers-reduced-motion:reduce){.${id}l,.${id}r,.${id}n,.${id}g,.${id}h,.${id}a,.${id}m{animation:none}}</style>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" fill="none" stroke-linecap="round" stroke-linejoin="round">${style}
<defs><linearGradient id="${id}e" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12e6ff"/><stop offset=".45" stop-color="#0a9bff"/><stop offset="1" stop-color="#0a49f0"/></linearGradient>
<linearGradient id="${id}q" x1="0" x2="1"><stop offset="0" stop-color="#eaffff"/><stop offset=".25" stop-color="#12e6ff"/><stop offset="1" stop-color="#0a62ff"/></linearGradient>
<filter id="${id}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="16"/></filter></defs>
${bare ? '' : '<rect width="1024" height="1024" rx="200" fill="#01002e"/>'}
<g class="${id}g" filter="url(#${id}b)" opacity=".6">${R.map((t) => `<path d="${t.d}" stroke="${tone(t.tone)}" stroke-width="20"/>`).join('')}${T.map((t) => `<path d="${t.d}" stroke="#0a7bff" stroke-width="${t.w}"/>`).join('')}</g>
${T.map((t) => line(t, t.w, t.bright ? '#12d4ff' : '#0a86ff')).join('')}${T.map((t) => box(t, 0, t.bright ? '#2ff0ff' : '#1aa6ff')).join('')}
${R.map((t) => ring(t, 18)).join('')}
<g class="${id}h"><circle cx="512" cy="512" r="126" fill="url(#${id}e)" stroke="#a8fbff" stroke-width="10"/><circle cx="512" cy="512" r="40" fill="#01002e" stroke="#a8fbff" stroke-width="8"/></g>
<g class="${id}a"><g transform="rotate(42 868 833)"><path d="M452 803H816A72 72 0 1 1 816 863H452A30 30 0 0 1 452 803Z" fill="#01002e" stroke="#01002e" stroke-width="44"/><path d="M452 803H816A72 72 0 1 1 816 863H452A30 30 0 0 1 452 803Z" fill="#04104f" stroke="#a8fbff" stroke-width="12"/>
<rect class="${id}m" x="492" y="820" width="376" height="26" rx="13" fill="url(#${id}q)"/><circle cx="881" cy="833" r="50" fill="url(#${id}e)"/><path d="M560 803v-26M630 803v-18M700 803v-26M770 803v-18" stroke="#a8fbff" stroke-width="9"/></g></g></svg>`;
}

/** The same picture for small sizes: fewer and thicker strokes, so it stays sharp at 16 pixels. */
export function mark(id = 'k') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" fill="none" stroke-linecap="round" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#12e6ff"/><stop offset="1" stop-color="#0a5cf5"/></linearGradient></defs>
<rect width="32" height="32" rx="7" fill="#050a4a"/><path d="M23.700 17.500A10.500 10.500 0 1 0 14 24.500" stroke="url(#${id})" stroke-width="2.800"/><circle cx="13.500" cy="14" r="4.700" fill="url(#${id})"/><path d="M14.500 15L25 25.500" stroke="#050a4a" stroke-width="7.500"/><path d="M15 15.500L25 25.500" stroke="#e4fdff" stroke-width="3"/><circle cx="25" cy="25.500" r="4" fill="#e4fdff"/><circle cx="25" cy="25.500" r="1.900" fill="#0a7bff"/></svg>`;
}
