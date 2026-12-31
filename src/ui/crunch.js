// The tests that keep a part busy for a few seconds. They run in workers, so the window never stops answering.
let stop = false;
const pause = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });

/** Whole numbers and decimals, as programs mix them. Answers millions of rounds per second. */
function numbers(ms) {
  let x = 123456789, y = 1.000001, rounds = 0; const from = performance.now(); let now = from;
  while (now - from < ms) { for (let i = 0; i < 200000; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; y = Math.sqrt(y * y + (x & 1023) * 1e-6) * .9999999 + 1e-7; } rounds += .2; now = performance.now(); }
  return y > 0 ? rounds / (now - from) * 1000 : 0;
}
/** Copies blocks too large for the cache. Answers bytes per second. */
function copies(ms) {
  const size = 96 * 2 ** 20, a = new Uint8Array(size).fill(7), b = new Uint8Array(size); b.set(a); let bytes = 0; const from = performance.now(); let now = from, turn = false;
  while (now - from < ms) { (turn ? a : b).set(turn ? b : a); turn = !turn; bytes += size; now = performance.now(); }
  return bytes / (now - from) * 1000;
}
const DRAW = `#version 300 es
precision highp float; uniform vec2 size; uniform float time; uniform int depth; out vec4 color;
void main() {
  vec2 p = (gl_FragCoord.xy * 2. - size) / size.y, c = vec2(-.745 + .02 * sin(time * .21), .186 + .02 * cos(time * .17)), z = p * (1.35 - .25 * sin(time * .3)); float glow = 0., near = 9.;
  for (int i = 0; i < depth; i++) { z = vec2(z.x * z.x - z.y * z.y, 2. * z.x * z.y) + c; float d = dot(z, z); if (i < 220) { near = min(near, abs(d - .35)); glow += exp(-6. * d) * .012; } if (d > 1e4) z = p * .31; }
  vec3 blue = vec3(.02, .28, 1.), cyan = vec3(.08, .92, 1.), lime = vec3(.83, .95, .34), violet = vec3(.6, .3, 1.);
  float line = exp(-near * 34.); color = vec4(mix(vec3(.015, .023, .16), blue, clamp(glow, 0., 1.)) + cyan * line * .75 + lime * exp(-near * 190.) * .5 + violet * exp(-abs(length(p) - .9) * 5.) * .22, 1.);
}`;
/** Draws the same picture over and over, as heavy as the card can take without stalling. Answers steps per second. */
async function pictures(canvas, ms) {
  const gl = canvas.getContext('webgl2', { powerPreference: 'high-performance', antialias: false, alpha: false }); if (!gl) throw new Error('none');
  const make = (type, text) => { const x = gl.createShader(type); gl.shaderSource(x, text); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error('shader'); return x; }, prog = gl.createProgram();
  gl.attachShader(prog, make(gl.VERTEX_SHADER, '#version 300 es\nvoid main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2. - 1., 0., 1.); }')); gl.attachShader(prog, make(gl.FRAGMENT_SHADER, DRAW)); gl.linkProgram(prog); gl.useProgram(prog);
  const u = (n) => gl.getUniformLocation(prog, n), dot = new Uint8Array(4); gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(u('size'), canvas.width, canvas.height);
  let depth = 60, steps = 0, spent = 0, told = 0; const from = performance.now(), deep = u('depth'), time = u('time');
  const one = () => { const t = performance.now(); gl.uniform1i(deep, depth); gl.uniform1f(time, (t - from) / 1000); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); return performance.now() - t; };
  for (let i = 0; i < 14; i++) { const took = one(); if (took < 9) depth = Math.min(40000, Math.round(depth * Math.min(2.5, 13 / Math.max(took, 1)))); await pause(); }   // finds how much fits in one frame
  const begin = performance.now();
  while (!stop && performance.now() - begin < ms) {
    if (gl.isContextLost()) throw new Error('lost'); const took = one(); steps += canvas.width * canvas.height * depth; spent += took; if (took > 40) depth = Math.max(40, Math.round(depth * .7));
    const now = performance.now(); if (now - told > 120) { told = now; postMessage({ part: Math.min(1, (now - begin) / ms), now: steps / spent * 1000 }); } await pause();
  }
  return steps / spent * 1000;
}
onmessage = async ({ data }) => {
  if (data === 'stop') { stop = true; return; }
  try { postMessage({ result: data.kind === 'numbers' ? numbers(data.ms) : data.kind === 'copies' ? copies(data.ms) : await pictures(data.canvas, data.ms) }); } catch (e) { postMessage({ error: String(e.message) }); }
};
