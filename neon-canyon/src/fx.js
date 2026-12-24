// Effects: sparks and shards, blowing sand, screen flashes, VR text panels, and the ship.
import * as THREE from 'three';

// ── Sparks / shards / splash ──────────────────────────────────────────────────
export class Particles {
  constructor(scene, n = 800) {
    this.n = n;
    this.pos = new Float32Array(n * 3).fill(-9999);
    this.col = new Float32Array(n * 3);
    this.base = new Float32Array(n * 3);
    this.vel = new Float32Array(n * 3);
    this.life = new Float32Array(n);
    this.life0 = new Float32Array(n).fill(1);
    this.grav = new Float32Array(n);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({
      size: 0.14, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.k = 0;
    this.live = 0;
  }

  // Burst at (x,y,z) render coords. vel adds a shared drift (e.g. your forward motion).
  burst(n, x, y, z, hex, speed, { up = 0, life = 1, grav = 9, drift = null, spread = 1 } = {}) {
    const c = new THREE.Color(hex);
    for (let i = 0; i < n; i++) {
      const k = this.k++ % this.n, j = k * 3;
      this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z;
      const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1), sp = speed * (0.3 + Math.random() * 0.7);
      this.vel[j] = Math.sin(b) * Math.cos(a) * sp * spread + (drift ? drift.x : 0);
      this.vel[j + 1] = Math.abs(Math.cos(b)) * sp * 0.8 + up;
      this.vel[j + 2] = Math.sin(b) * Math.sin(a) * sp * spread + (drift ? drift.z : 0);
      this.base[j] = c.r; this.base[j + 1] = c.g; this.base[j + 2] = c.b;
      this.life[k] = this.life0[k] = life * (0.5 + Math.random() * 0.5);
      this.grav[k] = grav;
    }
    this.live = Math.max(this.live, life + 0.1);
  }

  shiftZ(dz) { for (let i = 0; i < this.n; i++) if (this.life[i] > 0) this.pos[i * 3 + 2] += dz; }

  update(dt) {
    if (this.live <= 0) return;
    this.live -= dt;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      const j = i * 3;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[j + 1] = -9999; this.col[j] = this.col[j + 1] = this.col[j + 2] = 0; continue; }
      this.vel[j + 1] -= this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const f = Math.min(1, this.life[i] / this.life0[i] * 2);
      this.col[j] = this.base[j] * f; this.col[j + 1] = this.base[j + 1] * f; this.col[j + 2] = this.base[j + 2] * f;
    }
    this.geo.attributes.position.needsUpdate = true;
    this.geo.attributes.color.needsUpdate = true;
  }
}

// ── Windblown sand streaks around the player ─────────────────────────────────
export class Wind {
  constructor(scene, n = 320) {
    this.n = n;
    this.p = new Float32Array(n * 3);
    this.buf = new Float32Array(n * 6);
    for (let i = 0; i < n; i++) this.reset(i, true);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.buf, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    this.lines = new THREE.LineSegments(g, new THREE.LineBasicMaterial({
      color: 0x9a90b0, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    this.lines.frustumCulled = false;
    scene.add(this.lines);
  }
  reset(i, any) {
    const j = i * 3;
    this.p[j] = (Math.random() - 0.5) * 50;
    this.p[j + 1] = Math.random() < 0.55 ? Math.random() * 0.7 : Math.random() * 9;
    this.p[j + 2] = any ? -Math.random() * 100 + 8 : -60 - Math.random() * 40;
  }
  // Positions are relative to the player (x, z) but absolute in y.
  update(dt, speed, t, px, pz) {
    const wx = 9 + 7 * Math.sin(t * 0.31) * Math.sin(t * 0.11 + 2);
    const vx = wx, vz = speed + 2;
    const len = 0.03 + Math.min(0.03, speed * 0.0008);
    for (let i = 0; i < this.n; i++) {
      const j = i * 3;
      this.p[j] += vx * dt; this.p[j + 2] += vz * dt;
      if (this.p[j + 2] > 8 || this.p[j] > 26) {
        this.reset(i, false);
        if (this.p[j] > 26) this.p[j] -= 50;
      }
      const b = i * 6;
      this.buf[b] = this.p[j]; this.buf[b + 1] = this.p[j + 1]; this.buf[b + 2] = this.p[j + 2];
      this.buf[b + 3] = this.p[j] - vx * len; this.buf[b + 4] = this.p[j + 1]; this.buf[b + 5] = this.p[j + 2] - vz * len;
    }
    this.lines.position.set(px, 0, pz);
    this.geo.attributes.position.needsUpdate = true;
  }
}

// ── A colour flash round your head (works the same in VR and on desktop) ─────
export class Flash {
  constructor(camera) {
    this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.BackSide, depthTest: false, depthWrite: false, toneMapped: false });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 8), this.mat);
    this.mesh.renderOrder = 1000; this.mesh.frustumCulled = false; this.mesh.visible = false;
    camera.add(this.mesh);
    this.a = 0;
  }
  hit(hex, a) { this.mat.color.setHex(hex); this.a = Math.max(this.a, a); }
  update(dt) {
    this.a = Math.max(0, this.a - dt * 2.2);
    this.mat.opacity = this.a;
    this.mesh.visible = this.a > 0.01;
  }
}

// ── Text panels for VR ────────────────────────────────────────────────────────
export class Panel {
  constructor(w, h, mw, mh) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = w; this.canvas.height = h;
    this.g = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(mw, mh), new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, depthTest: false, depthWrite: false, toneMapped: false }));
    this.mesh.renderOrder = 999;
    this.mesh.frustumCulled = false;
    this.key = '';
  }
  // Redraws only when the text changes.
  lines(lines, opt = {}) {
    const key = lines.join('\n');
    if (key === this.key) return;
    this.key = key;
    const g = this.g, w = this.canvas.width, h = this.canvas.height;
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(8, 4, 14, 0.72)';
    g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 20); g.fill();
    g.strokeStyle = 'rgba(255, 43, 214, 0.8)'; g.lineWidth = 4; g.stroke();
    let y = opt.top ?? 70;
    for (const ln of lines) {
      const big = ln.startsWith('# ');
      g.font = `${big ? 'bold ' + (opt.big || 64) : (opt.size || 34)}px ui-monospace, Menlo, Consolas, monospace`;
      g.fillStyle = big ? '#00f0ff' : '#f4e8ff';
      g.textAlign = 'center';
      g.fillText(big ? ln.slice(2) : ln, w / 2, y, w - 60);   // squeezed to fit if it's too long
      y += big ? (opt.big || 64) * 1.35 : (opt.lh || 48);
    }
    this.tex.needsUpdate = true;
  }
}

// ── The VR dashboard: score, stats, and the vibe and boost gauges ─────────────
// It measures its text and widens to fit, so a long run's numbers never run off the edge.
const DASH_H = 288, DASH_MIN = 1024, DASH_PAD = 48;
const MONO = 'ui-monospace, Menlo, Consolas, monospace';
export class Dash {
  constructor(mw) {           // mw: width in metres when it's at its narrowest
    this.unit = mw / DASH_MIN;
    this.canvas = document.createElement('canvas');
    this.g = this.canvas.getContext('2d');
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    this.mesh.renderOrder = 999;   // it's within reach, so it does depth-test: your hands pass in front
    this.mesh.frustumCulled = false;
    this.key = '';
    this.wait = 0;
    this.setWidth(DASH_MIN);
  }

  setWidth(w) {
    if (this.canvas.width === w) return;
    this.canvas.width = w; this.canvas.height = DASH_H;
    // a texture can't change size once it's on the GPU, so make a new one
    this.tex?.dispose();
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.generateMipmaps = false; this.tex.minFilter = THREE.LinearFilter;
    this.mesh.material.map = this.tex;
    this.mesh.scale.set(w * this.unit, DASH_H * this.unit, 1);
  }

  // gauges: [{ label, v: 0..1, color, note, parts }]; parts divides the bar into that many.
  // Redraws at most 15 times a second.
  draw(dt, score, stats, gauges) {
    this.wait -= dt;
    const key = [score, stats, ...gauges.map(b => `${b.label}${b.v.toFixed(2)}${b.color}${b.note}`)].join('|');
    if (key === this.key || this.wait > 0) return;
    this.key = key; this.wait = 1 / 15;
    const g = this.g;
    const big = `bold 76px ${MONO}`, small = `42px ${MONO}`;
    g.font = big; const w1 = g.measureText(score).width;
    g.font = small; const w2 = g.measureText(stats).width;
    // in steps, so it doesn't jitter as digits change
    this.setWidth(Math.max(DASH_MIN, Math.ceil((Math.max(w1, w2) + DASH_PAD * 2) / 128) * 128));
    const w = this.canvas.width, h = DASH_H;
    g.clearRect(0, 0, w, h);
    g.fillStyle = 'rgba(8, 4, 14, 0.72)';
    g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 20); g.fill();
    g.strokeStyle = 'rgba(255, 43, 214, 0.8)'; g.lineWidth = 4; g.stroke();
    g.textAlign = 'center';
    g.font = big; g.fillStyle = '#00f0ff'; g.fillText(score, w / 2, 86);
    g.font = small; g.fillStyle = '#f4e8ff'; g.fillText(stats, w / 2, 144);
    const gap = 36, bw = (w - DASH_PAD * 2 - gap * (gauges.length - 1)) / gauges.length;
    g.font = `bold 34px ${MONO}`;
    gauges.forEach((b, i) => {
      const x = DASH_PAD + i * (bw + gap), y = 212;
      g.fillStyle = b.color;
      g.textAlign = 'left'; g.fillText(b.label, x, y - 14);
      g.textAlign = 'right'; g.fillText(b.note, x + bw, y - 14);
      g.fillStyle = 'rgba(255, 255, 255, 0.12)'; g.fillRect(x, y, bw, 36);
      g.fillStyle = b.color; g.fillRect(x, y, bw * Math.max(0, Math.min(1, b.v)), 36);
      g.strokeStyle = b.color; g.lineWidth = 3; g.strokeRect(x, y, bw, 36);
      for (let k = 1; k < (b.parts || 1); k++) {
        const px = x + bw * k / b.parts;
        g.fillStyle = '#08040e'; g.fillRect(px - 4, y, 8, 36);
        g.fillStyle = b.color; g.fillRect(px - 1, y, 2, 36);
      }
    });
    this.tex.needsUpdate = true;
  }
}

// ── The ship: a black wedge with neon edges ──────────────────────────────────
export function makeShip() {
  const g = new THREE.Group();
  const N = [0, 0.26, -1.3], L = [-0.72, 0.2, 0.55], R = [0.72, 0.2, 0.55], T = [0, 0.5, 0.4], B = [0, 0.06, 0.4];
  const tris = [N, L, T, N, T, R, N, B, L, N, R, B, L, B, T, R, T, B];
  const hull = new THREE.BufferGeometry();
  hull.setAttribute('position', new THREE.Float32BufferAttribute(tris.flat(), 3));
  hull.computeVertexNormals();
  g.add(new THREE.Mesh(hull, new THREE.MeshStandardMaterial({ color: 0x0a0a10, metalness: 0.8, roughness: 0.25, side: THREE.DoubleSide, flatShading: true })));
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(hull), new THREE.LineBasicMaterial({ color: 0x00f0ff, toneMapped: false }));
  g.add(edges);
  const eng = new THREE.MeshBasicMaterial({ color: 0xff2bd6, toneMapped: false });
  const flames = [];
  for (const x of [-0.3, 0.3]) {
    const e = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.05), eng);
    e.position.set(x, 0.27, 0.52);
    g.add(e);
    flames.push(e);
  }
  // a soft glow pool under the hull
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(0,240,255,0.8)'); gr.addColorStop(1, 'rgba(0,240,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  const pool = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({
    map: new THREE.CanvasTexture(c), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  pool.position.y = 0.02;
  g.userData.pool = pool;
  // green edges and a long flame while boosting
  g.userData.setBoost = (on) => {
    edges.material.color.setHex(on ? 0x4dff5a : 0x00f0ff);
    eng.color.setHex(on ? 0x4dff5a : 0xff2bd6);
    pool.material.color.setHex(on ? 0x80ff60 : 0xffffff);
    for (const e of flames) { e.scale.z = on ? 26 : 1; e.position.z = on ? 1.15 : 0.52; }
  };
  return g;
}

// Neon rings on your hands in VR, for punching crystals.
export function makeGlove(hex) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: hex, toneMapped: false });
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 24), m));
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.025), m);
  g.add(core);
  return g;
}
