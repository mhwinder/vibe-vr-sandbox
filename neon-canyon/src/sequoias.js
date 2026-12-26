// The cyber forest's trees: giant sequoia trunks, the limbs up where they meet, the leaves that
// close over the track, and the ferns down in the mist.
import * as THREE from 'three';
import { mulberry32 } from './track.js';
import { ABOVE, ABOVE_COL, ABOVE_GLSL, AIR, HUE, HUE_GLSL, SUN_DIR, TIME, loft } from './world.js';

// One unit tall on a one-unit base, like the other shapes: roots flaring into a fluted trunk that
// hardly narrows until it's out of sight.
export function trunkGeo() {
  const N = 14, ring = (r, y, flute) => Array.from({ length: N }, (_, k) => {
    const a = -k / N * Math.PI * 2, q = r * (1 + (k % 2 ? -flute : flute) + 0.05 * Math.sin(k * 2.3));
    return [Math.cos(a) * q, y, Math.sin(a) * q];
  });
  return loft([ring(0.86, 0, 0.2), ring(0.62, 0.045, 0.14), ring(0.5, 0.12, 0.08), ring(0.44, 0.4, 0.05), ring(0.36, 0.78, 0.04), [[0, 1, 0]]],
    { up: 4, level: [], w: 0.006 });
}

function geometry(v, uv) {
  const g = new THREE.BufferGeometry(), n = v.length / 3;
  g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv || new Float32Array(n * 2), 2));
  g.setAttribute('aKeep', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  g.computeVertexNormals();
  return g;
}

// A gnarled limb reaching out along +x, a unit long, splitting as it goes.
export function limbGeo() {
  const v = [];
  const run = (pts, r0, r1) => {
    for (let k = 0; k + 1 < pts.length; k++) {
      const [p, q] = [pts[k], pts[k + 1]], rp = r0 + (r1 - r0) * k / (pts.length - 1), rq = r0 + (r1 - r0) * (k + 1) / (pts.length - 1);
      const d = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1, nx = -(q[2] - p[2]) / d, nz = (q[0] - p[0]) / d;   // across it, level
      const at = (c, r, j) => { const a = j / 5 * Math.PI * 2; return [c[0] + nx * Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + nz * Math.cos(a) * r]; };
      for (let j = 0; j < 5; j++) { const a = at(p, rp, j), b = at(p, rp, j + 1), c = at(q, rq, j + 1), e = at(q, rq, j); v.push(...a, ...c, ...b, ...a, ...e, ...c); }
    }
  };
  run([[0, -0.06, 0], [0.22, 0.0, 0.02], [0.48, 0.1, -0.03], [0.76, 0.12, 0.03], [1, 0.2, 0.0]], 0.052, 0.008);
  run([[0.22, 0.0, 0.02], [0.42, 0.14, 0.2], [0.62, 0.17, 0.36]], 0.03, 0.006);
  run([[0.48, 0.1, -0.03], [0.66, 0.08, -0.2], [0.86, 0.17, -0.32]], 0.026, 0.006);
  run([[0.6, 0.11, 0.0], [0.72, 0.28, 0.06], [0.84, 0.36, 0.16]], 0.018, 0.005);
  return geometry(v);
}

// A spray of leaves: a few sheets of them, tilted every way so there's no angle it vanishes from.
export function sprayGeo() {
  const v = [], uv = [], m = new THREE.Matrix4(), e = new THREE.Euler(), p = new THREE.Vector3();
  for (const [x, y, z, rx, ry, rz, s] of [[0, 0, 0, 0.35, 0, 0.1, 1], [0.1, 0.12, -0.1, -0.5, 1.1, 0.15, 0.9], [-0.12, -0.08, 0.12, 1.15, 0.5, 0, 0.8], [0.05, 0.04, 0.05, 1.3, -0.9, 0.2, 0.75]]) {
    m.makeRotationFromEuler(e.set(rx, ry, rz));
    for (const [a, b] of [[-1, -1], [1, 1], [1, -1], [-1, -1], [-1, 1], [1, 1]]) {
      p.set(a * 0.5 * s, 0, b * 0.5 * s).applyMatrix4(m);
      v.push(p.x + x, p.y + y, p.z + z); uv.push(a / 2 + 0.5, b / 2 + 0.5);
    }
  }
  return geometry(v, uv);
}

// A fern: fronds arching out and over.
export function fernGeo() {
  const v = [], N = 9;
  for (let k = 0; k < N; k++) {
    const a = k / N * Math.PI * 2 + (k % 2) * 0.2, c = Math.cos(a), s = Math.sin(a), len = 0.75 + (k % 3) * 0.16;
    const spine = [[0, 0, 0.05], [0.28, 0.62, 0.13], [0.62, 0.86, 0.1], [0.95, 0.7, 0]].map(([d, y, w]) => [d * len, y * len, w]);
    for (let j = 0; j < 3; j++) {
      const [d0, y0, w0] = spine[j], [d1, y1, w1] = spine[j + 1], q = (d, y, w) => [c * d - s * w, y, s * d + c * w];
      v.push(...q(d0, y0, -w0), ...q(d0, y0, w0), ...q(d1, y1, w1), ...q(d0, y0, -w0), ...q(d1, y1, w1), ...q(d1, y1, -w1));
    }
  }
  return geometry(v);
}

// Leaves on twigs. r: how light each leaf is. g: the few that glow. a: leaf or not.
function leafTexture(aniso) {
  const N = 512, rng = mulberry32(12), c = document.createElement('canvas'); c.width = c.height = N;
  const g = c.getContext('2d');
  const leaf = (x, y, a, len, shade, glow) => {
    g.save(); g.translate(x, y); g.rotate(a);
    g.fillStyle = `rgb(${Math.round(shade * 255)},${glow ? 255 : 0},0)`;
    g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(len * 0.45, -len * 0.3, len, 0); g.quadraticCurveTo(len * 0.45, len * 0.3, 0, 0); g.fill();
    g.restore();
  };
  const twig = (x, y, a, n, depth) => {
    for (let k = 0; k < n; k++) {
      const x1 = x + Math.cos(a) * 15, y1 = y + Math.sin(a) * 15;
      g.strokeStyle = 'rgb(60,0,0)'; g.lineWidth = 5 - depth * 1.5; g.beginPath(); g.moveTo(x, y); g.lineTo(x1, y1); g.stroke();
      [x, y] = [x1, y1]; a += (rng() - 0.5) * 0.35;
      if (Math.hypot(x - N / 2, y - N / 2) > N * 0.41) break;
      if (depth < 2 && k > 1 && rng() < 0.42) twig(x, y, a + (rng() < 0.5 ? -1 : 1) * (0.6 + rng() * 0.5), Math.floor((n - k) * 0.75), depth + 1);
      for (const s of [-1, 1]) leaf(x, y, a + s * (0.7 + rng() * 0.5), 22 + rng() * 16, 0.35 + rng() * 0.65, rng() < 0.035);
    }
    leaf(x, y, a, 34, 0.9, false);
  };
  for (let k = 0; k < 7; k++) twig(N / 2, N / 2, k / 7 * Math.PI * 2 + rng() * 0.5, 15, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace; t.anisotropy = aniso;
  return t;
}

// Leaves are unlit and cheap, because there are layers and layers of them: dark from below, with
// the low sun coming through the ones between you and it.
export function makeLeafMaterial(renderer) {
  return new THREE.ShaderMaterial({
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: TIME, uHue: HUE, uAir: AIR, uAbove: ABOVE, uAboveCol: ABOVE_COL, uSun: { value: SUN_DIR },
      uMap: { value: leafTexture(Math.min(4, renderer.capabilities.getMaxAnisotropy())) } },
    fog: true, side: THREE.DoubleSide,
    vertexShader: /* glsl */`
      uniform float uTime;
      varying vec2 vUv; varying vec3 vCol; varying vec3 vRay; varying float vY;
      #include <fog_pars_vertex>
      void main() {
        vec4 p = instanceMatrix * vec4(position, 1.0);
        p.y += sin(uTime * 0.8 + p.x * 0.3 + position.z * 3.0) * 0.18;
        vec4 wp = modelMatrix * p;
        vUv = uv; vCol = instanceColor; vRay = wp.xyz - cameraPosition; vY = wp.y;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: HUE_GLSL + /* glsl */`
      uniform sampler2D uMap; uniform vec3 uSun; uniform vec4 uAir; uniform vec3 uAbove; uniform vec3 uAboveCol;
      varying vec2 vUv; varying vec3 vCol; varying vec3 vRay; varying float vY;
      #include <fog_pars_fragment>
      void main() {
        vec4 t = texture2D(uMap, vUv);
        // smaller copies of the picture average the leaves away, so make up for it
        vec2 dx = dFdx(vUv) * 512.0, dy = dFdy(vUv) * 512.0;
        float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        if (t.a * (1.0 + lod * 0.3) < 0.5) discard;
        float shade = min(1.0, t.r / max(t.a, 0.05)), glow = min(1.0, t.g / max(t.a, 0.05));
        float through = pow(max(0.0, dot(normalize(vRay), uSun)), 6.0);
        vec3 col = vCol * (0.25 + 0.75 * shade);
        col += (vec3(0.42, 0.46, 0.08) * through + vec3(0.3, 0.28, 0.42) * uAir.z) * shade * 0.8;
        col += vec3(0.05, 0.75, 0.5) * glow * 0.8;
        gl_FragColor = vec4(hueShift(col), 1.0);
        ${ABOVE_GLSL('vY')}
      }`,
  });
}
