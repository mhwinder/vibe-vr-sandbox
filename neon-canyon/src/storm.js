// Lightning: bolts, the glow that warns of one, and the neon fire it leaves on the track.
import * as THREE from 'three';
import { inst } from './world.js';
import { sprites } from './sprites.js';

const SEGS = 12, PER = 26, BOLTS = 5, FIRES = 16, FLAMES = 70;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);

// A warning on the floor: a ring that closes in on the spot (whoever uses it sets its size).
export function closingRing(scene, color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  m.frustumCulled = false; m.visible = false; scene.add(m);
  return m;
}

export class StormView {
  constructor(scene) {
    // each bolt is a chain of bars: a thin white core in a fat, faint sheath
    const bar = new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1, true);
    this.core = inst(bar, new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: false }), BOLTS * PER);
    this.sheath = inst(bar, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }), BOLTS * PER);
    this.sheath.renderOrder = 7;
    this.bolts = [];
    this.rings = Array.from({ length: 3 }, () => closingRing(scene, 0xc8f4ff));
    // with each warning, a flickering thread down from the sky, so you can see it from far off
    this.beams = this.rings.map(() => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 1, 6, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
      m.frustumCulled = false; m.visible = false; scene.add(m);
      return m;
    });
    // aBase.y carries nothing: flames all start on the floor
    this.fire = sprites(FIRES * FLAMES, /* glsl */`
      void place(out vec3 pos, out vec2 size, out vec4 col) {
        float t = fract(uTime * (0.9 + aRnd.x * 1.1) + aRnd.y);
        float blue = step(0.9, aRnd.z);
        pos = aBase + vec3(sin(uTime * 7.0 + aRnd.w * 30.0) * 0.1 * t, t * (0.75 + aRnd.w * 0.5) * (1.0 + blue * 0.5), (aRnd.z - 0.5) * 0.3 * (1.0 - t));
        size = vec2(0.26, 0.42) * (1.0 - t * 0.8) * (1.0 - blue * 0.7);
        vec3 c = mix(vec3(1.0, 0.8, 0.35), vec3(1.0, 0.2, 0.05), smoothstep(0.0, 0.45, t));
        c = mix(c, vec3(0.9, 0.02, 0.2), smoothstep(0.45, 1.0, t));
        col = vec4(mix(c, vec3(0.5, 0.95, 1.0), blue), (1.0 - t * t) * 1.1);
      }`, {});
    this.fire.count(0);
    for (const m of [this.core, this.sheath, this.fire.mesh]) scene.add(m);
    this.key = '';
  }

  clear() { this.bolts.length = 0; }

  // A bolt from the sky to (x, y, s). It re-forks every few frames while it lasts.
  strike(x, y, s, top, big) { this.bolts.push({ x, y, s, top, big, t: 0, life: big ? 0.5 : 0.35, next: 0, segs: [] }); if (this.bolts.length > BOLTS) this.bolts.shift(); }

  fork(b) {
    const segs = b.segs = [], wide = (b.top - b.y) * 0.07;
    let p = [b.x + (Math.random() - 0.5) * wide * 5, b.top, (Math.random() - 0.5) * wide * 3];
    const from = p.slice();
    for (let k = 1; k <= SEGS; k++) {
      const f = k / SEGS, j = k === SEGS ? 0 : wide * (1 - f * 0.6);
      const q = [from[0] + (b.x - from[0]) * f + (Math.random() - 0.5) * j * 2, b.top + (b.y - b.top) * f, from[2] * (1 - f) + (Math.random() - 0.5) * j * 2];
      segs.push([p, q, 1]);
      if (k > 2 && k < SEGS - 1 && Math.random() < 0.45) {   // a side branch
        let a = q, dx = (Math.random() - 0.5) * wide * 4;
        for (let n = 0; n < 2; n++) { const e = [a[0] + dx * (0.6 + Math.random() * 0.6), a[1] - (b.top - b.y) * 0.06, a[2] + (Math.random() - 0.5) * wide]; segs.push([a, e, 0.45 - n * 0.2]); a = e; }
      }
      p = q;
    }
    segs.length = Math.min(segs.length, PER);
  }

  // pending: strikes on their way, [{ x0, x1, s, t, warn }]
  update(dt, track, origin, last, pending) {
    let n = 0;
    for (const b of this.bolts) {
      b.t += dt; b.next -= dt;
      if (b.next <= 0) { this.fork(b); b.next = 0.06; }
      const fade = Math.max(0, 1 - (b.t / b.life) ** 2) * (0.75 + 0.25 * Math.sin(b.t * 90));
      for (const [p, q, w] of b.segs) {
        _d.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
        const len = _d.length(), r = w * (b.big ? 0.34 : 0.5) * fade;
        _q.setFromUnitVectors(UP, _d.divideScalar(len));
        _p.set((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2 - (b.s - origin));
        this.core.setMatrixAt(n, _m.compose(_p, _q, _s.set(r, len * 1.02, r)));
        this.sheath.setMatrixAt(n, _m.compose(_p, _q, _s.set(r * 4.5, len * 1.02, r * 4.5)));
        this.sheath.setColorAt(n++, _c.setHex(b.big ? 0x66d8ff : 0x8a5cff));
      }
    }
    this.bolts = this.bolts.filter(b => b.t < b.life);
    for (const m of [this.core, this.sheath]) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
    this.sheath.instanceColor.needsUpdate = true;

    this.rings.forEach((m, i) => {
      const w = pending[i], beam = this.beams[i];
      m.visible = beam.visible = !!w;
      if (!w) return;
      const k = Math.max(0, w.t / w.warn), r = (w.x1 - w.x0) / 2;
      m.position.set((w.x0 + w.x1) / 2, 0.08, -(w.s - origin));
      m.scale.set(r * (1 + k * 1.6), 1, r * (1 + k * 1.6));
      beam.position.set((w.x0 + w.x1) / 2, 0, -(w.s - origin));
      beam.scale.set(0.5 * (1.2 - k), 60, 0.5 * (1.2 - k));
      beam.material.opacity = (0.12 + 0.35 * (1 - k)) * (0.55 + 0.45 * Math.sin(w.t * 70));
      m.material.opacity = (1 - k) * (0.6 + 0.4 * Math.sin(w.t * 50));
    });

    const key = `${track.version}/${origin}/${last}`;
    if (key === this.key) return;
    this.key = key;
    let f = 0;
    for (const row of track.rows.values()) {
      if (row.i > last) continue;
      for (const o of row.fires) {
        if (f >= FIRES) break;
        for (let k = 0; k < FLAMES; k++) this.fire.set(f * FLAMES + k, o.x0 + 0.1 + (o.x1 - o.x0 - 0.2) * ((k * 0.618034) % 1), 0.02, -(o.s - origin));
        f++;
      }
    }
    this.fire.count(f * FLAMES);
  }
}
