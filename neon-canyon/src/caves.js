// What the caves can be made of besides bare rock: a lava cave, and a tunnel of circuit board.
// The look is painted on by the sand shader, between where the cave starts and ends, so you can
// see it through the mouth on your way in. This file has the patterns, the shader code, the
// light, the circuit's parts, and what's in the air.
import * as THREE from 'three';
import { mulberry32 } from './track.js';
import { HUE, HUE_GLSL, loft } from './world.js';
import { sprites } from './sprites.js';

// Where the cave near you is and what it's made of: its start and end (world z), lava, circuit.
const NOWHERE = -1e9;
export const CAVE = { value: new THREE.Vector4(NOWHERE, NOWHERE, 0, 0) };
export function setCave(cave, origin) {
  if (!cave) CAVE.value.set(NOWHERE, NOWHERE, 0, 0);
  else CAVE.value.set(-(cave.s0 - origin), -(cave.s1 - origin), cave.look === 'lava' ? 1 : 0, cave.look === 'circuit' ? 1 : 0);
}

// A blackout. x: how dark, 0 to 1. y: how far a pulse of light has got (world z). z: how bright it is.
export const DARK = { value: new THREE.Vector3() };

// The light deep inside each. ground: lights things from below. hue: the world's hue is held at
// this in there (lava is always lava, and the original palette stands out best against it).
export const CAVE_LIGHT = {
  lava: { fog: 0x2c0e05, sky: 0x5c2c20, ground: 0xff5a1c, hemi: 0.7, lamp: 0xffb884, lampK: 0.45, hue: 0 },
  circuit: { fog: 0x04161a, sky: 0x2a5a5c, ground: 0x0c5a48, hemi: 0.6, lamp: 0xc4ffe6, lampK: 0.35 },
};

// ── Patterns, drawn once at startup ───────────────────────────────────────────

function dataTexture(data, n, aniso) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

// Tiling cracked crust. r: cracks, bright along the middle. g, b: smooth noise. a: a wide glow
// either side of the cracks.
function lavaTexture(aniso) {
  const N = 256, CELLS = 5, rng = mulberry32(31), d = new Uint8Array(N * N * 4);
  const grid = (n) => Array.from({ length: n * n }, () => rng());
  const layers = [4, 8, 16, 32].map(n => ({ n, a: grid(n), b: grid(n) }));
  const at = (g, n, u, v) => {   // smooth noise that wraps
    const x = u * n, y = v * n, xi = Math.floor(x), yi = Math.floor(y), f = t => t * t * (3 - 2 * t), fx = f(x - xi), fy = f(y - yi);
    const q = (i, j) => g[((yi + j) % n + n) % n * n + ((xi + i) % n + n) % n];
    return (q(0, 0) * (1 - fx) + q(1, 0) * fx) * (1 - fy) + (q(0, 1) * (1 - fx) + q(1, 1) * fx) * fy;
  };
  const fbm = (k, u, v) => layers.reduce((s, l, i) => s + at(l[k], l.n, u, v) * [0.5, 0.27, 0.15, 0.08][i], 0);
  const pts = Array.from({ length: CELLS * CELLS }, () => [rng(), rng()]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4, g = fbm('a', u, v), b = fbm('b', u, v);
    // the edges between cells, bent about by the noise
    const cu = (u + (g - 0.5) * 0.22) * CELLS, cv = (v + (b - 0.5) * 0.22) * CELLS, xi = Math.floor(cu), yi = Math.floor(cv);
    let f1 = 9, f2 = 9;
    for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) {
      const p = pts[((yi + j) % CELLS + CELLS) % CELLS * CELLS + ((xi + k) % CELLS + CELLS) % CELLS];
      const q = Math.hypot(xi + k + p[0] - cu, yi + j + p[1] - cv);
      if (q < f1) { f2 = f1; f1 = q; } else if (q < f2) f2 = q;
    }
    const e = f2 - f1;
    d[i] = 255 * Math.max(0, 1 - e / 0.17);
    d[i + 1] = 255 * THREE.MathUtils.clamp((g - 0.5) * 1.9 + 0.5, 0, 1);
    d[i + 2] = 255 * THREE.MathUtils.clamp((b - 0.5) * 1.9 + 0.5, 0, 1);
    d[i + 3] = 255 * Math.max(0, 1 - e / 0.55);
  }
  return dataTexture(d, N, aniso);
}

// A tiling circuit board: chips, and traces that run from their pins (or from nowhere much) in
// straight lines and 45 degree bends to a round pad.
// r: traces. g: pads (1) and chip bodies (0.35). b: how far along its trace. a: a number per trace.
function circuitTexture(aniso) {
  const N = 1024, G = 64, S = N / G, rng = mulberry32(77);
  const layer = () => {
    const c = document.createElement('canvas'); c.width = c.height = N;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#000'; g.fillRect(0, 0, N, N); g.lineCap = g.lineJoin = 'round';
    return g;
  };
  const wires = layer(), pads = layer(), along = layer(), ids = layer();
  const used = new Uint8Array(G * G), cell = (x, y) => ((y % G) + G) % G * G + ((x % G) + G) % G;
  // everything is drawn again a tile over, so it carries on across the seams
  const tiled = (g, draw) => { for (const ox of [-N, 0, N]) for (const oy of [-N, 0, N]) { g.save(); g.translate(ox, oy); draw(g); g.restore(); } };
  const grey = v => { const c = Math.round(255 * Math.max(0, Math.min(1, v))); return `rgb(${c},${c},${c})`; };
  const DIR = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
  const pad = (x, y, r = 5.4) => tiled(pads, g => {
    g.strokeStyle = '#fff'; g.lineWidth = 3.4; g.beginPath(); g.arc((x + 0.5) * S, (y + 0.5) * S, r, 0, 7); g.stroke();
  });

  // a trace from (x, y) heading in direction k; a bus of several takes the same turns side by side
  const trace = (starts, k, max) => {
    const paths = starts.map(p => [p]), id = rng();
    let run = 2 + Math.floor(rng() * 6);
    for (let n = 0; n < max; n++) {
      if (run-- <= 0) { k = (k + (rng() < 0.5 ? 1 : 7)) % 8; run = 2 + Math.floor(rng() * 9); }
      const next = paths.map(p => { const [x, y] = p[p.length - 1]; return [x + DIR[k][0], y + DIR[k][1]]; });
      if (next.some(([x, y]) => used[cell(x, y)])) break;
      next.forEach((q, i) => { used[cell(...q)] = 1; paths[i].push(q); });
    }
    paths.forEach((p, i) => {
      if (p.length < 3) return;
      const pt = ([x, y]) => [(x + 0.5) * S, (y + 0.5) * S];
      tiled(wires, g => { g.strokeStyle = '#fff'; g.lineWidth = 3.6; g.beginPath(); p.forEach((q, n) => g[n ? 'lineTo' : 'moveTo'](...pt(q))); g.stroke(); });
      tiled(ids, g => { g.strokeStyle = grey((id + i * 0.13) % 1); g.lineWidth = 12; g.beginPath(); p.forEach((q, n) => g[n ? 'lineTo' : 'moveTo'](...pt(q))); g.stroke(); });
      for (let n = 0; n + 1 < p.length; n++) {
        const [a, b] = [pt(p[n]), pt(p[n + 1])];
        tiled(along, g => {
          const f = g.createLinearGradient(...a, ...b); f.addColorStop(0, grey(n / 40)); f.addColorStop(1, grey((n + 1) / 40));
          g.strokeStyle = f; g.lineWidth = 12; g.lineCap = 'butt'; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
        });
      }
      pad(...p[p.length - 1]);
    });
  };

  for (const [cx, cy, w, h] of [[6, 7, 9, 9], [33, 4, 12, 6], [50, 24, 7, 12], [14, 34, 13, 7], [34, 44, 10, 10], [54, 52, 6, 7], [5, 54, 7, 5]]) {
    for (let y = -1; y <= h; y++) for (let x = -1; x <= w; x++) used[cell(cx + x, cy + y)] = 1;
    tiled(pads, g => {
      g.fillStyle = grey(0.35); g.fillRect(cx * S, cy * S, w * S, h * S);
      g.strokeStyle = '#fff'; g.lineWidth = 2; g.strokeRect(cx * S + 7, cy * S + 7, w * S - 14, h * S - 14);
      g.beginPath(); g.arc(cx * S + 18, cy * S + 18, 4, 0, 7); g.stroke();
      g.fillStyle = '#fff';
      for (let x = 0; x < w; x++) for (const y of [cy - 0.55, cy + h - 0.05]) g.fillRect((cx + x + 0.3) * S, y * S, S * 0.4, S * 0.6);
      for (let y = 0; y < h; y++) for (const x of [cx - 0.55, cx + w - 0.05]) g.fillRect(x * S, (cy + y + 0.3) * S, S * 0.6, S * 0.4);
    });
    // a bus out of each side, taking half its pins
    const bus = (n, f, k) => { const m = Math.max(2, Math.floor(n * 0.6)), o = Math.floor((n - m) * rng()); trace(Array.from({ length: m }, (_, i) => f(o + i)), k, 26); };
    bus(w, i => [cx + i, cy - 1], 6); bus(w, i => [cx + i, cy + h], 2);
    bus(h, i => [cx - 1, cy + i], 4); bus(h, i => [cx + w, cy + i], 0);
  }
  for (let n = 0; n < 420; n++) {
    const x = Math.floor(rng() * G), y = Math.floor(rng() * G), k = Math.floor(rng() * 4) * 2;
    if (used[cell(x, y)]) continue;
    used[cell(x, y)] = 1;
    if (rng() < 0.6) pad(x, y);
    trace([[x, y]], k, 6 + Math.floor(rng() * 24));
  }
  const px = [wires, pads, along, ids].map(g => g.getImageData(0, 0, N, N).data), d = new Uint8Array(N * N * 4);
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 4; k++) d[i + k] = px[k][i];
  return dataTexture(d, N, aniso);
}

let tex = null;
export function caveUniforms(renderer) {
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  tex ??= { uLavaTex: { value: lavaTexture(aniso) }, uCircuitTex: { value: circuitTexture(aniso) } };
  return { uCave: CAVE, uDark: DARK, ...tex };
}

// ── Shader code ───────────────────────────────────────────────────────────────

export const CAVE_GLSL = /* glsl */`
  uniform vec4 uCave; uniform vec3 uDark; uniform sampler2D uLavaTex;
  // t: 0 is cold rock, 0.5 glows orange, 1 is almost white
  vec3 lavaCol(float t) {
    return mix(vec3(0.42, 0.02, 0.0), vec3(1.0, 0.27, 0.02), smoothstep(0.1, 0.55, t)) * min(1.0, t * 1.7) + vec3(0.35, 0.4, 0.12) * smoothstep(0.6, 1.0, t);
  }
  float inCave(float z) { return smoothstep(-1.0, 4.0, uCave.x - z) * smoothstep(-1.0, 4.0, z - uCave.y); }
  // the pulse: a sharp front, and a glow dying away behind it
  float pulseAt(float z) { float d = z - uDark.y; return uDark.z * smoothstep(-0.5, 1.5, d) * exp(-max(0.0, d) * 0.045); }
  // how much of the cave's own light is on at z
  float powerAt(float z, float least) { return 1.0 - uDark.x * (1.0 - max(least, pulseAt(z))); }
`;

// For the sand shader, once it knows its colour. Works out cvGlow (light that turns with the
// world's hue) and cvLava (light that doesn't), and repaints diffuseColor.
// The track's floor stays dark and plain, so what's on it reads as well as it does anywhere.
export const CAVE_PAINT = /* glsl */`
  float cvIn = 0.0, cvBoard = 0.0, cvPower = 1.0; vec3 cvGlow = vec3(0.0), cvLava = vec3(0.0), cvPulse = vec3(0.0);
  if (uCave.z + uCave.w > 0.0) {
    cvIn = inCave(vTpW.z);
    float along = uCave.x - vTpW.z, y = vTpW.y;
    vec3 n = abs(cross(dFdx(vTpW), dFdy(vTpW)));
    bool wall = n.x > n.y && n.x > n.z;
    vec2 uv = wall ? vec2(along, y) : n.y > n.z ? vec2(vTpW.x, along) : vec2(vTpW.x, y);
    float up = step(0.99, vTpN.y);
    float ground = up * step(abs(y), 0.15);                    // the track's floor
    float kerb = up * step(0.2, y) * step(y, 0.45);            // the strip along the foot of each wall
    if (uCave.z > 0.0) {
      vec4 a = texture2D(uLavaTex, uv * 0.06), b = texture2D(uLavaTex, uv * 0.19 + 0.31);
      float low = 1.0 - smoothstep(-1.0, 11.0, y);             // hotter near the ground
      float live = smoothstep(0.42, 0.68, a.b + low * 0.28);   // not every crack glows
      float beat = 0.72 + 0.28 * sin(uTime * 0.8 + a.g * 15.0 + along * 0.06);
      float t = (a.r * a.r * (0.3 + 0.55 * low) + b.r * b.r * b.r * 0.32 * low) * live * beat;
      vec3 lit = lavaCol(t) + vec3(0.5, 0.07, 0.0) * a.a * a.a * live * beat * 0.1 * (0.3 + low);
      vec4 f = texture2D(uLavaTex, up > 0.5 ? vec2(vTpW.x * 0.12, along * 0.05 - uTime * 0.035) : vec2(along * 0.16, y * 0.035 + uTime * 0.11));
      // falls of lava down the walls
      if (wall) {
        float id = floor(along / 15.0) + (vTpW.x > cameraPosition.x ? 71.0 : 0.0);
        vec3 h = fract(sin(vec3(id, id + 7.3, id + 3.1) * 12.9898) * 43758.5453);
        if (h.x < 0.42) {
          float d = abs(along - (floor(along / 15.0) + 0.25 + 0.5 * h.y) * 15.0 + (f.g - 0.5) * 1.1) / (0.45 + 0.8 * h.z);
          lit = mix(lit, lavaCol(0.16 + 0.42 * f.b + 0.34 * f.a * f.a) * 0.85, smoothstep(1.0, 0.72, d));
          lit += vec3(0.55, 0.1, 0.01) * exp(-max(0.0, d - 0.8) * 1.3) * 0.2;
        }
      }
      lit += vec3(0.62, 0.13, 0.015) * exp(-max(0.0, y) * 0.6) * 0.14;   // lit by the channel at its foot
      lit = mix(lit, lavaCol(0.2 + 0.6 * f.g + 0.2 * f.r - 0.25 * b.a), kerb);
      cvLava = mix(lit, vec3(0.5, 0.05, 0.0) * a.r * a.r * live * 0.05, ground) * cvIn;
      diffuseColor.rgb *= mix(vec3(1.0), vec3(0.62, 0.5, 0.48), cvIn);
    } else {
      cvBoard = cvIn * (1.0 - 0.85 * ground);
      vec4 c = texture2D(uCircuitTex, uv / 9.0);
      float body = smoothstep(0.1, 0.3, c.g) * (1.0 - smoothstep(0.42, 0.6, c.g)), gold = smoothstep(0.5, 0.9, c.g);
      // pulses run along the traces
      float run = fract(c.b * 1.6 - uTime * (0.22 + 0.4 * c.a) + c.a * 9.0);
      float pulse = smoothstep(0.72, 0.96, run) * smoothstep(1.0, 0.97, run);
      vec3 board = mix(vec3(0.008, 0.036, 0.03), vec3(0.012, 0.013, 0.016), body) + vec3(0.0, 0.05, 0.035) * c.r + vec3(0.3, 0.17, 0.04) * gold;
      diffuseColor.rgb = mix(diffuseColor.rgb, board, cvBoard);
      cvGlow = c.r * (vec3(0.0, 0.42, 0.27) * 0.42 + vec3(0.16, 1.0, 0.68) * pulse * 1.5) + vec3(0.9, 0.5, 0.12) * gold * 0.2;
      // the kerb is a data bus, with everything rushing past you
      float lane = floor(vTpW.x * 5.0), wire = smoothstep(0.5, 0.3, abs(fract(vTpW.x * 5.0) - 0.5) * 2.0);
      float bit = step(0.62, fract(sin(floor(along * 0.45 + uTime * (3.0 + 2.0 * fract(lane * 0.37))) * 7.13 + lane * 3.7) * 437.585));
      cvGlow = mix(cvGlow, wire * (vec3(0.0, 0.3, 0.2) * 0.5 + vec3(0.1, 0.9, 0.62) * bit), kerb);
      cvGlow *= mix(1.0, 0.1, ground) * cvIn;
    }
  }
  if (uDark.x > 0.0) {
    cvPower = powerAt(vTpW.z, 0.06);
    cvGlow *= cvPower; cvLava *= cvPower;
    // the pulse lights bare rock too, and goes on over the fog, so you see the cave's shape a long way off
    vec3 tint = uCave.z > 0.0 ? vec3(1.0, 0.36, 0.06) : uCave.w > 0.0 ? vec3(0.1, 1.0, 0.62) : vec3(0.12, 0.72, 1.0);
    float level = step(0.99, vTpN.y) * step(abs(vTpW.y), 0.3);
    float front = exp(-abs(vTpW.z - uDark.y - 1.0) * 0.9) * uDark.z;
    cvPulse = tint * uDark.x * inCave(vTpW.z) * mix(1.0, 0.35, level) * (pulseAt(vTpW.z) * (0.09 + 0.3 * tpVert * tpStrata * tpStrata) + front * 0.85);
  }`;

// For the ocean: molten rock between the cave's mouths. col is final (sRGB) by now.
export const LAVA_SEA = /* glsl */`
  if (uCave.z > 0.0) {
    vec2 p = vec2(vW.x, uCave.x - vW.z);
    vec2 bend = texture2D(uLavaTex, p * 0.017 + uTime * 0.004).gb - 0.5;
    vec4 a = texture2D(uLavaTex, p * 0.05 + bend * 0.45 + vec2(uTime * 0.006, 0.0)), b = texture2D(uLavaTex, p * 0.16 - bend * 0.6 - vec2(0.0, uTime * 0.012));
    float t = 0.16 + 0.5 * a.a * a.a + 0.4 * a.r + 0.22 * b.r * b.r + 0.3 * smoothstep(0.5, 0.85, a.g) + 0.1 * vH;
    vec3 molten = pow(lavaCol(t * (0.9 + 0.1 * sin(uTime * 0.9 + a.g * 12.0))), vec3(0.6));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, molten * powerAt(vW.z, 0.3), inCave(vW.z));
  }`;

// ── The circuit's parts ───────────────────────────────────────────────────────
// They stand in for the cave's rocks, one for one, so nothing about the track changes.

function parts(list) {
  const geos = list.map(o => o.toNonIndexed()), g = new THREE.BufferGeometry();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) g.setAttribute(name, new THREE.Float32BufferAttribute(geos.flatMap(p => [...p.attributes[name].array]), size));
  g.setAttribute('aKeep', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  return g;
}

export function circuitGeos() {
  const round = (n, r, y) => Array.from({ length: n }, (_, k) => { const a = -k / n * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const sq = (r, y) => [[-r, y, -r], [-r, y, r], [r, y, r], [r, y, -r]];
  // (pins are flat strips: there are hundreds of chips)
  const pins = [];
  for (let k = 0; k < 6; k++) for (const y of [-0.04, 1.04]) for (const x of [-0.5, 0.5]) pins.push([x, y, (k - 2.5) / 6.4, 0.07, 0.06]);
  return {
    // a capacitor: a can with bright bands. The obstacles on the track are these
    can: loft([round(10, 0.44, 0), round(10, 0.44, 0.94), round(10, 0.36, 1), [[0, 1, 0]]], { up: 5, level: [0, 1], w: 0.025, t: 0.012 }),
    // a chip, flat on a wall: x is how far it stands out, z runs along the wall
    chip: { solid: parts([new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)]), frame: parts(pins.map(([x, y, z, h, w]) => new THREE.PlaneGeometry(w, h).rotateY(Math.sign(x) * Math.PI / 2).translate(x, y, z))) },
    // a stick or pin hanging from the roof
    stick: loft([sq(0.5, 0), sq(0.5, 1), [[0, 1, 0]]], { up: 1, level: [1], w: 0.05, t: 0.008 }),
  };
}

// Which part a rock turns into, and its size: [set, x, s, y, h, w, depth, neon].
const PINS = 0xffc24a, DIM = 0x00a878;
export function circuitPart(o) {
  switch (o.part) {
    case 'foot': return ['chip', o.edge + o.side * 0.86, o.s, 1.2 + (o.h % 1) * 6.2, 1 + o.w * 0.25, 0.7, o.w * 0.75, PINS];
    case 'drape': return ['stick', o.x, o.s, o.y, o.h * 0.85, 0.3, o.w * 0.62, o.n ?? DIM];
    case 'lump': return ['stick', o.x, o.s, o.y, o.h * 0.6, o.w * 0.5, o.w * 0.36, null];
    case 'tip': return ['stick', o.x, o.s, o.y, o.h, 0.22 + o.w * 0.08, 0.22 + o.w * 0.08, o.n];
    default: return ['can', o.x, o.s, o.y, o.h, o.w, o.w, o.n];
  }
}

// ── In the air: cinders, or ones and zeros ────────────────────────────────────
// Both fill a box that wraps round you, and only show inside the cave.
const CINDERS = 900, BITS = 720;
const DEEP = 84, WIDE = 26, TALL = 14, STRING = 8;
const WRAP = /* glsl */`
  uniform vec3 uOff; uniform vec4 uCave;
  vec3 wrap(vec3 p) { return vec3(mod(p.x - uOff.x, ${WIDE}.0) - ${WIDE / 2}.0 + uOff.x, mod(p.y, ${TALL}.0) - 1.5, -mod(p.z - uOff.z, ${DEEP}.0) + uOff.y); }
  float shown(float z) { return step(z, uCave.x) * step(uCave.y, z) * smoothstep(0.5, 7.0, uOff.y - z) * smoothstep(${DEEP}.0, ${DEEP - 24}.0, uOff.y - z); }
`;

export class CaveAir {
  constructor(scene) {
    this.off = { value: new THREE.Vector3() };
    const u = () => ({ uOff: this.off, uCave: CAVE });
    this.cinders = sprites(CINDERS, WRAP + /* glsl */`
      void place(out vec3 pos, out vec2 size, out vec4 col) {
        vec3 p = aBase;
        float fast = 0.8 + aRnd.x * 2.4;
        p.y += uTime * fast;
        p.x += sin(uTime * (0.5 + aRnd.y) + aRnd.z * 6.3) * 0.9 + sin(uTime * 2.3 + aRnd.w * 20.0) * 0.18;
        p.z += sin(uTime * (0.4 + aRnd.w) + aRnd.x * 6.3) * 0.8;
        pos = wrap(p);
        float cool = clamp(pos.y / 11.0 + (aRnd.w - 0.5) * 0.5, 0.0, 1.0);   // they cool as they climb
        size = vec2(0.06 + 0.13 * aRnd.w * aRnd.w) * vec2(1.0, 1.0 + fast * 0.22);
        col = vec4(mix(vec3(1.0, 0.72, 0.28), vec3(1.0, 0.16, 0.02), cool), (1.2 + 0.7 * sin(uTime * (5.0 + aRnd.y * 9.0) + aRnd.x * 40.0)) * (1.4 - cool * 0.8) * shown(pos.z));
      }`, u());
    this.bits = sprites(BITS, HUE_GLSL + WRAP + /* glsl */`
      void place(out vec3 pos, out vec2 size, out vec4 col) {
        // strings of digits falling like rain (aRnd.w: the place in the string, 0 is the lowest), and loners drifting
        vec3 p = aBase;
        float lone = step(aRnd.w, -0.5), k = max(0.0, aRnd.w);
        p.y += k * 0.58 - uTime * mix(1.0 + aRnd.x * 2.2, 0.25, lone);
        p.x += lone * sin(uTime * 0.6 + aRnd.z * 6.3) * 0.8;
        pos = wrap(p);
        size = vec2(0.17, 0.24) * mix(1.0, 0.7 + aRnd.x * 0.8, lone);
        vPick = step(0.5, fract(sin(floor(uTime * (0.6 + 2.5 * aRnd.y) + k * 3.1) * 3.7 + aRnd.z * 91.0 + k * 17.0) * 437.585));
        vec3 c = mix(vec3(0.2, 1.0, 0.66), vec3(0.85, 1.0, 0.95), step(k, 0.5) * (1.0 - lone));
        col = vec4(hueShift(c), (1.0 - k / ${STRING}.0 * 0.75) * shown(pos.z));
      }`, { ...u(), uHue: HUE }, /* glsl */`
      float shape(vec2 p) {
        p.y *= 1.1;
        float zero = abs(length(vec2(p.x * 1.6, p.y)) - 0.74);
        float one = min(max(abs(p.x) - 0.02, abs(p.y) - 0.82), max(abs(p.x) - 0.36, abs(p.y + 0.82)));   // stem and foot
        one = min(one, max(abs(p.x + 0.16 + (0.62 - p.y) * 0.55 ) - 0.06, abs(p.y - 0.62) - 0.2));      // flag
        return smoothstep(0.2, 0.08, mix(zero, one, vPick));
      }`);
    const rng = mulberry32(3);
    for (let i = 0; i < CINDERS; i++) this.cinders.set(i, rng() * WIDE, rng() * TALL, rng() * DEEP);
    let b = [], q = [];
    for (let i = 0; i < BITS; i++) {
      const lone = i >= BITS * 0.8, k = i % STRING;
      if (k === 0 || lone) { b = [rng() * WIDE, rng() * TALL, rng() * DEEP]; q = [rng(), rng(), rng()]; }
      this.bits.set(i, ...b); this.bits.setRnd(i, ...q, lone ? -1 : k);
    }
    for (const s of [this.cinders, this.bits]) { s.mesh.visible = false; scene.add(s.mesh); }
  }

  update(look, near, s, x, z) {
    this.cinders.mesh.visible = near && look === 'lava';
    this.bits.mesh.visible = near && look === 'circuit';
    // (z runs from a little behind you; the pattern is tied to the track, so rebasing doesn't show)
    this.off.value.set(x, z + 6, s % DEEP);
  }
}
