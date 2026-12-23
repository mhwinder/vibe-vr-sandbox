// What lies off the track when it isn't the open sea: a drop to jagged spikes, a cyber forest, or
// the bottom of the cyber ocean. All of it is instanced and laid out by cells along the track, so
// the same place always looks the same and nothing is kept once it's behind you.
import * as THREE from 'three';
import { ABYSS, ABYSS_COL, HUE, TIME, inst, loft, makeNeonMaterial, shapeMatrix } from './world.js';
import { mulberry32, ROW } from './track.js';
import { sprites } from './sprites.js';

const CELL = 10, AHEAD = 24;   // metres a cell, and cells drawn ahead
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();

// bed: height of the ground down there. fade: [starts, complete, how much] of the glow it sinks into.
// lost: fall below this and the run is over.
const KINDS = {
  sea: { bed: -10, fade: [-12, -50, 0], glow: 0x000000 },
  spikes: { bed: -58, fade: [-10, -54, 1], glow: 0xa8240c, lost: -11, motes: { color: 0xff8a3a, rise: 5, size: 0.09 } },
  forest: { bed: -34, fade: [-8, -34, 1], glow: 0x053f3a, lost: -9, motes: { color: 0x9dff6a, rise: 0.35, size: 0.11 } },
  reef: { bed: -15, fade: [-10, -34, 1], glow: 0x04304a, lost: -7, motes: { color: 0x9fe8ff, rise: 2.2, size: 0.1 } },
};
export const SEA_ABOVE = 24;   // undersea, the surface is this far over the track
const CORALS = [0xff2bd6, 0xff8a1a, 0x8a5cff, 0x00f0ff, 0xff5a7a];

function ring(n, r, y, twist = 0) {
  return Array.from({ length: n }, (_, k) => { const a = -(k + twist) / n * Math.PI * 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
}
function merge(parts) {
  const out = {};
  for (const k of ['solid', 'frame']) {
    const g = out[k] = new THREE.BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['aKeep', 1]]) {
      const all = parts.map(p => p[k].attributes[name].array), a = new Float32Array(all.reduce((n, x) => n + x.length, 0));
      let o = 0;
      for (const x of all) { a.set(x, o); o += x.length; }
      g.setAttribute(name, new THREE.BufferAttribute(a, size));
    }
  }
  return out;
}
// A conifer: a trunk and three skirts of branches.
function treeGeo() {
  const skirt = (y, r, top) => loft([ring(6, r, y), ring(6, r * 0.45, y + (top - y) * 0.5, 0.5), [[0, top, 0]]], { up: 2, level: [0], w: 0.008 });
  return merge([loft([ring(4, 0.06, 0), ring(4, 0.04, 0.4), [[0, 0.5, 0]]], { up: 9, level: [], w: 0.01 }),
    skirt(0.2, 0.5, 0.58), skirt(0.42, 0.37, 0.8), skirt(0.64, 0.24, 1)]);
}
// Branching coral, all neon: each branch is a bar that splits in two or three.
function coralGeo() {
  const rng = mulberry32(5), v = [];
  const bar = (p, q, w) => {
    const o = [[w, 0], [-w * 0.5, w * 0.87], [-w * 0.5, -w * 0.87]];
    for (let k = 0; k < 3; k++) {
      const [a, b] = [o[k], o[(k + 1) % 3]], t = 0.6;
      v.push(p[0] + a[0], p[1], p[2] + a[1], p[0] + b[0], p[1], p[2] + b[1], q[0] + b[0] * t, q[1], q[2] + b[1] * t);
      v.push(p[0] + a[0], p[1], p[2] + a[1], q[0] + b[0] * t, q[1], q[2] + b[1] * t, q[0] + a[0] * t, q[1], q[2] + a[1] * t);
    }
  };
  const grow = (p, a, lean, len, w, depth) => {
    const q = [p[0] + Math.cos(a) * lean * len, p[1] + len, p[2] + Math.sin(a) * lean * len];
    bar(p, q, w);
    if (depth > 0) for (let k = 0, n = depth > 2 ? 3 : 2; k < n; k++) grow(q, a + (k - (n - 1) / 2) * 2 + (rng() - 0.5), 0.35 + rng() * 0.5, len * (0.6 + rng() * 0.25), w * 0.68, depth - 1);
  };
  grow([0, 0, 0], 0, 0, 0.3, 0.05, 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('aKeep', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3), 1));
  g.computeVertexNormals();
  return g;
}
function weedGeo() {
  const v = [], N = 7, w = y => 0.12 * (1 - y * 0.8);
  for (let k = 0; k < N; k++) {
    const a = k / N, b = (k + 1) / N;
    v.push(-w(a), a, 0, w(a), a, 0, w(b), b, 0, -w(a), a, 0, w(b), b, 0, -w(b), b, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('aKeep', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3), 1));
  g.computeVertexNormals();
  return g;
}
function fishGeo() {
  const nose = [0.5, 0, 0], tail = [-0.3, 0, 0], up = [0.05, 0.2, 0], dn = [0.05, -0.2, 0], l = [0.1, 0, 0.08], r = [0.1, 0, -0.08];
  const t = [nose, up, l, nose, l, dn, nose, r, up, nose, dn, r, tail, l, up, tail, dn, l, tail, up, r, tail, r, dn, tail, [-0.55, 0.18, 0], [-0.55, -0.18, 0], tail, [-0.55, -0.18, 0], [-0.55, 0.18, 0]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(t.flat(), 3));
  g.setAttribute('aKeep', new THREE.Float32BufferAttribute(new Float32Array(t.length), 1));
  g.computeVertexNormals();
  return g;
}

const MOTES = 240, BOX = 80;

export class Surroundings {
  constructor(scene, sandMat, neonMat, rock) {
    const pair = (g, n) => [inst(g.solid, sandMat, n), inst(g.frame, neonMat, n)];
    const dome = loft([ring(7, 0.5, 0), ring(7, 0.46, 0.4, 0.5), ring(7, 0.27, 0.8), [[0, 1, 0]]], { up: 1, level: [1], w: 0.02 });
    const weeds = makeNeonMaterial(true); weeds.side = THREE.DoubleSide;
    const coralMat = makeNeonMaterial(); coralMat.side = THREE.DoubleSide;
    this.sets = {
      rock: pair(rock, 900), tree: pair(treeGeo(), 520), dome: pair(dome, 260),
      coral: [inst(coralGeo(), coralMat, 420)], weed: [inst(weedGeo(), weeds, 420)],
    };
    this.fish = inst(fishGeo(), neonMat, 84);
    this.jelly = inst(dome.frame, neonMat, 12);
    this.ground = inst(new THREE.BoxGeometry(1, 1, 1), sandMat, 1);
    this.ground.count = 1; this.ground.setColorAt(0, _c.setScalar(0.05));
    this.meshes = [...Object.values(this.sets).flat(), this.fish, this.jelly, this.ground];
    for (const m of this.meshes) { m.visible = false; scene.add(m); }
    // embers, fireflies or bubbles, in a box that wraps round you
    this.motes = sprites(MOTES, /* glsl */`
      uniform vec3 uOff; uniform float uRise; uniform float uSize;
      void place(out vec3 pos, out vec2 size, out vec4 col) {
        vec3 p = aBase;
        p.y += uTime * uRise * (0.5 + aRnd.x);
        p.x += sin(uTime * (0.4 + aRnd.y) + aRnd.z * 6.3) * 1.2;
        p.x = mod(p.x - uOff.x, ${BOX}.0) - ${BOX / 2}.0;
        p.y = mod(p.y, 34.0) - 16.0;
        p.z = -mod(p.z - uOff.z, ${BOX}.0);
        pos = p + vec3(uOff.x, 0.0, uOff.y);
        size = vec2(uSize * (0.6 + aRnd.w));
        float a = (0.55 + 0.45 * sin(uTime * (2.0 + aRnd.y * 3.0) + aRnd.x * 40.0)) * smoothstep(0.0, 6.0, -p.z);
        col = vec4(uColor, a);
      }`, { uOff: { value: new THREE.Vector3() }, uRise: { value: 0 }, uSize: { value: 0.1 }, uColor: { value: new THREE.Color() }, uHue: HUE });
    for (let i = 0; i < MOTES; i++) this.motes.set(i, Math.random() * BOX, Math.random() * 34, Math.random() * BOX);
    this.motes.mesh.visible = false;
    scene.add(this.motes.mesh);
    this.cx = new Map();
    this.kind = 'sea'; this.bed = KINDS.sea.bed; this.key = '';
  }

  // Falling below this ends the run (the open sea's level is main.js's business).
  get lost() { return KINDS[this.kind].lost ?? null; }

  set(kind, seed) {
    this.seed = seed;
    if (kind === this.kind) return;
    this.kind = kind;
    const k = KINDS[kind];
    this.bed = k.bed;
    ABYSS.value.set(...k.fade);
    ABYSS_COL.value.setHex(k.glow);
    if (k.motes) {
      const u = this.motes.uniforms;
      u.uColor.value.setHex(k.motes.color); u.uRise.value = k.motes.rise; u.uSize.value = k.motes.size;
    }
  }

  // Where the track is at s, kept a while because rows go as you pass them.
  centre(track, i) {
    const cell = Math.floor(i * CELL / ROW), row = track.rows.get(cell);
    if (row) this.cx.set(i, { x: row.cx, open: row.open, cave: row.cave, half: (row.eR - row.eL) / 2 });
    return this.cx.get(i);
  }

  update(track, s, origin, x, z) {
    const on = this.kind !== 'sea', u = this.motes.uniforms;
    this.motes.mesh.visible = this.fish.visible = this.jelly.visible = false;
    if (on) {
      this.motes.mesh.visible = true;
      u.uOff.value.set(x, z + 4, s % BOX);
      if (this.kind === 'reef') this.swim(s, origin);
    }
    const first = Math.floor(s / CELL) - 1, key = `${this.kind}/${this.seed}/${first}/${origin}`;
    if (key === this.key) return;
    this.key = key;
    for (const m of this.meshes) if (m !== this.fish && m !== this.jelly) m.visible = false;
    if (!on) return;
    for (const k of this.cx.keys()) if (k < first - 2 || k > first + 80) this.cx.delete(k);
    this.n = {}; this.lit = {}; this.origin = origin;
    for (let i = first; i <= first + AHEAD; i++) {
      const c = this.centre(track, i);
      if (c && !c.cave) this[this.kind](i, c, mulberry32(this.seed ^ Math.imul(i + 7, 0x9e3779b1)));
    }
    for (const [name, set] of Object.entries(this.sets)) {
      set[0].count = this.n[name] || 0;
      if (set[1]) set[1].count = this.lit[name] || 0;
      for (const m of set) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
    }
    this.ground.visible = true;
    this.ground.setMatrixAt(0, _m.compose(_p.set(0, this.bed - 0.5, -(first * CELL + 260 - origin)), _q.identity(), _s.set(900, 1, 620)));
    this.ground.instanceMatrix.needsUpdate = true;
  }

  put(name, x, s, y, h, w, rock, neon, yaw = 0, lean = 0) {
    const set = this.sets[name], k = this.n[name] || 0;
    if (k >= set[0].instanceMatrix.count) return;
    this.n[name] = k + 1;
    shapeMatrixInto(x, y, -(s - this.origin), h, w, yaw, lean);
    set[0].setMatrixAt(k, _m); set[0].setColorAt(k, _c.setHex(rock));
    if (!set[1] || neon === null) return;
    const l = this.lit[name] || 0;
    this.lit[name] = l + 1;
    set[1].setMatrixAt(l, _m); set[1].setColorAt(l, _c.setHex(neon));
  }

  // A spot for something this wide: near the middle more often than far out. Tall things (tops above
  // the track) keep clear of it and of the causeway's side strips; between walls only the drop shows.
  spot(c, r, w, tall) {
    const side = r() < 0.5 ? -1 : 1;
    if (!c.open) return tall ? null : c.x + side * r() * (c.half + 2);
    const near = tall ? c.half + 13 + w / 2 : 0;
    return c.x + side * (near + Math.pow(r(), 1.5) * 105);
  }

  spikes(i, c, r) {
    for (let k = 0; k < (c.open ? 34 : 9); k++) {
      const tall = r() < 0.07, h = tall ? 56 + r() * 30 : 20 + r() * 33, w = 4 + h * (0.1 + r() * 0.1);
      const x = this.spot(c, r, w, tall);
      if (x === null) continue;
      this.put('rock', x, (i + r()) * CELL, this.bed, h, w, 0x1c1a20, r() < 0.5 ? (r() < 0.5 ? 0xff8a1a : 0xff2bd6) : null, r() * 6, (r() - 0.5) * 0.24);
    }
  }

  forest(i, c, r) {
    for (let k = 0; k < (c.open ? 19 : 6); k++) {
      const tall = r() < 0.3, h = tall ? 34 + r() * 20 : 14 + r() * 13, w = h * (0.3 + r() * 0.12);
      const x = this.spot(c, r, w, tall);
      if (x === null) continue;
      this.put('tree', x, (i + r()) * CELL, this.bed, h, w, 0x0a1512, r() < 0.62 ? (r() < 0.75 ? 0x20ffb0 : 0x00d8ff) : null, r() * 6, (r() - 0.5) * 0.06);
    }
  }

  reef(i, c, r) {
    const n = c.open ? 1 : 0.45;
    for (let k = 0; k < 13 * n; k++) {
      const h = 3.5 + r() * 6, x = this.spot(c, r, h, false), col = CORALS[Math.floor(r() * CORALS.length)];
      this.put('coral', x, (i + r()) * CELL, this.bed, h, h * (0.8 + r() * 0.5), col, null, r() * 6);
    }
    for (let k = 0; k < 7 * n; k++) {
      const w = 3 + r() * 8, x = this.spot(c, r, w, false);
      this.put('dome', x, (i + r()) * CELL, this.bed - 0.5, w * (0.4 + r() * 0.3), w, 0x2a2438, r() < 0.6 ? CORALS[Math.floor(r() * CORALS.length)] : null, r() * 6);
    }
    for (let k = 0; k < 12 * n; k++) {
      const tall = r() < 0.4, h = tall ? 17 + r() * 15 : 6 + r() * 6, x = this.spot(c, r, 4, tall);
      if (x !== null) this.put('weed', x, (i + r()) * CELL, this.bed, h, 3 + r() * 3, r() < 0.7 ? 0x12c890 : 0x7ad84a, null, r() * 6);
    }
    if (c.open && r() < 0.5) {   // a few rock stacks, some reaching up past the track
      const h = 12 + r() * 26, w = 8 + r() * 8, x = this.spot(c, r, w, true);
      this.put('rock', x, (i + r()) * CELL, this.bed, h, w, 0x241f30, null, r() * 6);
    }
  }

  // Schools of fish crossing over and beside the track, and jellyfish, a fixed few that keep pace
  // by reappearing ahead.
  swim(s, origin) {
    const t = TIME.value, F = this.fish, J = this.jelly;
    const ahead = (home, len) => s + ((home - s) % len + len) % len - 12;   // wraps from behind you to `len` ahead
    for (let k = 0; k < F.instanceMatrix.count; k++) {
      const school = Math.floor(k / 14), a = k * 2.399, dir = school % 2 ? 1 : -1;
      const cx = dir * (((t * (3 + school * 0.5) + school * 37) % 130) - 65), cy = 6 + (school * 5) % 11;
      const px = cx + Math.cos(a) * (1.5 + k % 5), py = cy + Math.sin(a * 1.7) * 1.6 + Math.sin(t * 2 + k) * 0.2;
      const ps = ahead(school * 41 + Math.sin(a) * 3.5, 230);
      _e.set(0, (dir > 0 ? 0 : Math.PI) + Math.sin(t * 6 + k) * 0.25, 0);
      F.setMatrixAt(k, _m.compose(_p.set(px, py, -(ps - origin)), _q.setFromEuler(_e), _s.setScalar(1.1)));
      F.setColorAt(k, _c.setHex([0xff8a1a, 0x00f0ff, 0xffd23a][school % 3]));
    }
    F.count = F.instanceMatrix.count;
    for (let k = 0; k < J.instanceMatrix.count; k++) {
      const beat = Math.sin(t * 1.6 + k * 1.3), x = (k % 2 ? 1 : -1) * (19 + (k * 17) % 34);
      J.setMatrixAt(k, _m.compose(_p.set(x, 3 + (k * 5) % 13 + beat * 0.8, -(ahead(k * 21, 240) - origin)), _q.identity(), _s.set(2.6 - beat * 0.35, 2 + beat * 0.4, 2.6 - beat * 0.35)));
      J.setColorAt(k, _c.setHex(k % 3 ? 0xff7ae0 : 0x8a5cff));
    }
    J.count = J.instanceMatrix.count;
    for (const m of [F, J]) { m.visible = true; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }
  }
}

function shapeMatrixInto(...a) { _m.copy(shapeMatrix(...a)); }
