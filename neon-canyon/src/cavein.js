// Cave-ins, the storms of the caves: dust pouring from the roof where rock is about to fall, the
// rocks coming down, and the heap they leave on the track. The heap is painted by the sand
// shader like everything else in a cave, so it's black rock, cracked lava or bits of circuit.
import * as THREE from 'three';
import { C, mulberry32 } from './track.js';
import { closingRing } from './storm.js';
import { inst, loft, shapeMatrix } from './world.js';
import { sprites } from './sprites.js';

const HEAPS = 16, MOST = 8;            // heaps drawn at once, and rocks in the biggest
const FALL = 0.7, HIGH = 13;           // seconds from the roof to the floor, and how high it is
const WARN = 3, FAR = 4, GRAINS = 110;  // dust falls: over rock on its way, and harmless ones by the walls
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _c = new THREE.Color();

// What comes down in each kind of cave: the dust's colour, and the burst's when it lands.
export const DUST = { rock: [0x8ea2bd, 0xa9b8cc], lava: [0xffe4b8, 0xff7a1a], circuit: [0xbdf6ff, 0x9ff8ff] };

function boulderGeo() {
  const N = 6, wob = [0.12, -0.2, 0.08, -0.1, 0.2, -0.14];
  const ring = (r, y, t) => Array.from({ length: N }, (_, k) => { const a = -(k + wob[(k + t) % N]) / N * Math.PI * 2, q = r * (1 + wob[(k * 2 + t) % N]); return [Math.cos(a) * q, y, Math.sin(a) * q]; });
  return loft([ring(0.06, 0, 0), ring(0.5, 0.26, 1), ring(0.4, 0.72, 3), [[0.05, 1, 0]]], { up: 2, level: [1], w: 0.022, t: 0.022 });
}

// The rocks of a heap, the same every time: [x, s, height, width, yaw, lean, how much sooner it lands]
function heap({ x0, x1, s }) {
  const rng = mulberry32(Math.floor(s * 7 + x0 * 131) >>> 0), w = x1 - x0, n = Math.max(3, Math.min(MOST, Math.round(w / 0.48)));
  return Array.from({ length: n }, (_, k) => {
    const size = 0.62 + rng() * 0.4, side = (k + 0.5) / n;
    return [x0 + size * 0.45 + (w - size * 0.9) * side, s + (rng() - 0.5) * 0.4, size * (0.8 + rng() * 0.4), size, rng() * 6.3, (rng() - 0.5) * 0.7, rng() * 0.16];
  });
}

export class CaveInView {
  constructor(scene, sandMat, neonMat) {
    const geo = boulderGeo(), max = (HEAPS + WARN) * MOST;
    geo.frame.attributes.aKeep.array.fill(1);   // red whatever the hue, like the spikes
    this.solid = inst(geo.solid, sandMat, max); this.frame = inst(geo.frame, neonMat, max);
    for (let i = 0; i < max; i++) { this.solid.setColorAt(i, _c.setScalar(0.07 + (i * 7 % 5) * 0.012)); this.frame.setColorAt(i, _c.setHex(C.red)); }
    this.rings = Array.from({ length: WARN }, () => closingRing(scene, 0xffd9a0));
    this.spots = Array.from({ length: WARN + FAR }, () => new THREE.Vector4());   // x, half its width, z, how strong
    this.far = [];
    this.dust = sprites((WARN + FAR) * GRAINS, /* glsl */`
      uniform vec4 uSpot[${WARN + FAR}];
      void place(out vec3 pos, out vec2 size, out vec4 col) {
        vec4 q = uSpot[int(aBase.x + 0.5)];
        float t = fract(uTime * (0.7 + aRnd.x * 0.5) + aRnd.y), puff = step(0.86, aRnd.x);
        pos = vec3(q.x + (aRnd.z * 2.0 - 1.0) * q.y + sin(uTime * 2.0 + aRnd.w * 30.0) * 0.12, ${HIGH}.0 * (1.0 - t * t), q.z + (aRnd.w * 2.0 - 1.0) * 0.5);
        size = mix(vec2(0.075, 0.13 + t * 0.7) * (0.7 + aRnd.z), vec2(1.3), puff) * step(0.001, q.w);
        col = vec4(uColor, q.w * mix(1.1, 0.13, puff) * smoothstep(0.0, 0.15, t));
      }`, { uSpot: { value: this.spots } });
    for (let i = 0; i < (WARN + FAR) * GRAINS; i++) this.dust.set(i, Math.floor(i / GRAINS), 0, 0);
    this.dust.mesh.visible = false;
    for (const m of [this.solid, this.frame, this.dust.mesh]) scene.add(m);
    this.key = '';
  }

  clear() { this.far.length = 0; }

  // A harmless trickle from the roof at (x, s).
  trickle(x, s) { this.far.push({ x, s, t: 0 }); if (this.far.length > FAR) this.far.shift(); }

  // pending: rock on its way down, [{ x0, x1, s, t, warn }]
  update(dt, track, origin, last, pending, look) {
    for (const f of this.far) f.t += dt / 1.8;
    this.far = this.far.filter(f => f.t < 1);
    this.dust.mesh.visible = pending.length + this.far.length > 0;
    this.dust.uniforms.uColor.value.setHex(DUST[look][0]);
    for (let i = 0; i < WARN; i++) {
      const w = pending[i], ring = this.rings[i];
      ring.visible = !!w;
      if (!w) { this.spots[i].w = 0; continue; }
      const k = Math.max(0, w.t / w.warn), r = (w.x1 - w.x0) / 2;
      this.spots[i].set((w.x0 + w.x1) / 2, r, -(w.s - origin), 0.7 + 0.7 * (1 - k));
      ring.position.set((w.x0 + w.x1) / 2, 0.08, -(w.s - origin));
      ring.scale.set(r * (1 + k * 1.6), 1, r * (1 + k * 1.6));
      ring.material.opacity = (1 - k) * 0.6 + 0.35;
    }
    for (let i = 0; i < FAR; i++) {
      const f = this.far[i];
      if (f) this.spots[WARN + i].set(f.x, 0.9, -(f.s - origin), 0.55 * Math.sin(f.t * Math.PI)); else this.spots[WARN + i].w = 0;
    }

    const falling = pending.filter(w => w.t < FALL + 0.16);
    const key = `${track.version}/${origin}/${last}`;
    if (key === this.key && !falling.length) return;
    this.key = falling.length ? '' : key;
    let n = 0;
    const max = this.solid.instanceMatrix.count, put = () => { if (n < max) { this.solid.setMatrixAt(n, _m); this.frame.setMatrixAt(n++, _m); } };
    for (const w of falling) for (const [x, s, h, size, yaw, lean, soon] of heap(w)) {
      const e = 1 - Math.max(0, w.t - soon) / FALL;   // 0 leaving the roof, 1 down
      if (e < 0) continue;
      const up = 1 - e * e;
      _m.compose(_p.set(x, up * HIGH - 0.08, -(s - origin)), _q.setFromEuler(_e.set(up * 5 * (lean + 0.5), yaw, lean + up * 3)), _s.set(size, h, size));
      put();
    }
    for (const row of track.rows.values()) if (row.i <= last) for (const o of row.rubble) for (const [x, s, h, size, yaw, lean] of heap(o)) { _m.copy(shapeMatrix(x, -0.08, -(s - origin), h, size, yaw, lean)); put(); }
    for (const m of [this.solid, this.frame]) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
  }
}
