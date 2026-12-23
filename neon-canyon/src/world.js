// Look of the world: glitter-sand material, the cyber ocean, the synth sky, and the
// instanced meshes that draw the track.
import * as THREE from 'three';

// World-space patterns (sand texture, ocean waves, strata) all repeat every 400 m along z,
// so shifting the world origin back by 400 m (see VIEW.rebase) is invisible.
const TEX_SCALE = 0.2;           // sand texture tile = 5 m
export const SUN_DIR = new THREE.Vector3(0, 0.12, -1).normalize();
export const FOG_HEX = 0x1d0f24;

// ── Global hue ────────────────────────────────────────────────────────────────
// One shared number (in turns, 0 to 1) that turns every colour of the world round the colour
// wheel: sand, neon, sky, ocean and fog. Crystals, spikes and the ship keep their own colours.
export const HUE = { value: 0 };
const HUE_GLSL = /* glsl */`
  uniform float uHue;
  vec3 hueShift(vec3 c) {
    if (uHue == 0.0) return c;
    vec4 p = mix(vec4(c.bg, -1.0, 2.0 / 3.0), vec4(c.gb, 0.0, -1.0 / 3.0), step(c.b, c.g));
    vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
    float d = q.x - min(q.w, q.y);
    float h = abs(q.z + (q.w - q.y) / (6.0 * d + 1e-6)) + uHue;
    vec3 k = clamp(abs(fract(h + vec3(1.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
    return q.x * mix(vec3(1.0), k, d / (q.x + 1e-6));
  }
`;
// The fog and clear colour, turned the same way (in sRGB, like the sky).
const _hsl = {};
export function hueFog(color, turns) {
  color.setHex(FOG_HEX).getHSL(_hsl, THREE.SRGBColorSpace);
  return color.setHSL((_hsl.h + turns) % 1, _hsl.s, _hsl.l, THREE.SRGBColorSpace);
}

// ── Black glitter sand ────────────────────────────────────────────────────────
// A noisy normal map (wind ripples + random grains + sparse tilted "glint" facets) and a
// roughness map where the glint facets are mirror-smooth, so they catch the sun and the
// neon as you move.
function makeSandTextures(renderer) {
  const N = 256, TAU = Math.PI * 2;
  const nd = new Uint8Array(N * N * 4), rd = new Uint8Array(N * N * 4);
  let seed = 12345;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const u = x / N, v = y / N, i = (y * N + x) * 4;
    const ph = TAU * (u * 10 + 0.35 * Math.sin(TAU * (v * 2 + u)) + 0.15 * Math.sin(TAU * v * 5));
    let X = -Math.cos(ph) * 0.22, Y = 0;
    let rough = 0.88 + rnd() * 0.12;
    if (rnd() < 0.06) {
      const a = rnd() * TAU, t = 0.15 + rnd() * 0.6;
      X += Math.cos(a) * t; Y += Math.sin(a) * t; rough = 0.03 + rnd() * 0.08;
    } else {
      X += (rnd() - 0.5) * 0.35; Y += (rnd() - 0.5) * 0.35;
    }
    const L = Math.hypot(X, Y, 1);
    nd[i] = (X / L * 0.5 + 0.5) * 255; nd[i + 1] = (Y / L * 0.5 + 0.5) * 255; nd[i + 2] = (1 / L * 0.5 + 0.5) * 255; nd[i + 3] = 255;
    rd[i] = rd[i + 1] = rd[i + 2] = rough * 255; rd[i + 3] = 255;
  }
  const mk = (data) => {
    const t = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    return t;
  };
  return { normal: mk(nd), rough: mk(rd) };
}

export function makeSandMaterial(renderer) {
  const tex = makeSandTextures(renderer);
  const m = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1, metalness: 0.15,
    normalMap: tex.normal, normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: tex.rough,
  });
  // Instanced boxes get stretched, so texture by world position instead of UVs
  // (planar per face), and band the vertical faces into windswept strata.
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTexScale = { value: TEX_SCALE };
    sh.uniforms.uHue = HUE;
    sh.vertexShader = 'uniform float uTexScale;\nvarying vec3 vTpW;\nvarying vec3 vTpN;\n' +
      sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 tpP = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        tpP = instanceMatrix * tpP;
      #endif
      tpP = modelMatrix * tpP;
      vTpW = tpP.xyz; vTpN = normal;
      vec3 tpA = abs(normal);
      // walls: ripples run horizontally, like wind-cut strata
      vec2 tpUv = (tpA.y > 0.5 ? tpP.xz : (tpA.x > 0.5 ? vec2(tpP.y * 2.0, tpP.z) : vec2(tpP.y * 2.0, tpP.x))) * uTexScale;
      #ifdef USE_NORMALMAP
        vNormalMapUv = tpUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = tpUv;
      #endif`);
    sh.fragmentShader = 'varying vec3 vTpW;\nvarying vec3 vTpN;\n' + HUE_GLSL +
      sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n      gl_FragColor.rgb = hueShift(gl_FragColor.rgb);').replace('#include <color_fragment>', `#include <color_fragment>
      float tpVert = 1.0 - abs(vTpN.y);
      float tpStrata = 0.72 + 0.28 * sin(vTpW.y * 2.7 + sin(vTpW.x * 0.45 + vTpW.z * 0.31416) * 1.6) + 0.12 * sin(vTpW.y * 9.0);
      diffuseColor.rgb *= mix(1.0, tpStrata, tpVert);`);
  };
  m.customProgramCacheKey = () => 'neon-canyon-sand';
  return m;
}

// ── Synth sky ─────────────────────────────────────────────────────────────────
// Colours here are written straight out (sRGB), the same space three.js mixes fog in,
// so the horizon matches the fog exactly.
export function makeSkyMaterial(fog) {
  return new THREE.ShaderMaterial({
    uniforms: { uHue: HUE, uTime: { value: 0 }, uHorizon: { value: new THREE.Vector3(((fog >> 16) & 255) / 255, ((fog >> 8) & 255) / 255, (fog & 255) / 255) }, uSun: { value: SUN_DIR } },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: HUE_GLSL + /* glsl */`
      uniform float uTime; uniform vec3 uHorizon; uniform vec3 uSun;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, vec3(0.0, 0.0, 0.012), smoothstep(0.0, 0.5, h));
        col = mix(col, uHorizon * 0.6, smoothstep(0.0, -0.2, h));
        col += vec3(0.45, 0.1, 0.32) * exp(-abs(h) * 16.0) * 0.35;
        // the striped synth sun, low on the horizon dead ahead
        float ang = acos(clamp(dot(d, uSun), -1.0, 1.0));
        float R = 0.21;
        float v = clamp((d.y - (uSun.y - R)) / (2.0 * R), 0.0, 1.0);
        vec3 sc = mix(vec3(1.0, 0.08, 0.5), vec3(1.0, 0.86, 0.25), v);
        float band = fract(v * 11.0 + uTime * 0.25);
        float cut = step(smoothstep(0.6, 0.0, v) * 0.75, band);
        float disc = smoothstep(R, R - 0.004, ang);
        col = mix(col, sc * 1.25, disc * cut);
        col += vec3(1.0, 0.25, 0.55) * 0.28 * exp(-ang * 4.0) * (1.0 - disc * cut);
        // stars
        if (h > 0.04) {
          float s = hash(floor(d * 260.0));
          col += vec3(step(0.9965, s)) * 0.9 * smoothstep(0.04, 0.35, h) * (0.6 + 0.4 * sin(uTime * 3.0 + s * 90.0));
        }
        gl_FragColor = vec4(hueShift(col), 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
}

// ── Cyber ocean ───────────────────────────────────────────────────────────────
const K = (Math.PI * 2 / 400).toFixed(8);
export function makeOceanMaterial() {
  return new THREE.ShaderMaterial({
    // (merge copies its values, so the shared hue goes in after it)
    uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uSun: { value: SUN_DIR } }]), uHue: HUE },
    fog: true,
    vertexShader: /* glsl */`
      uniform float uTime;
      varying vec3 vW; varying float vH; varying vec3 vN;
      #include <fog_pars_vertex>
      const float K = ${K};
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vec2 p = wp.xz;
        vec2 k1 = vec2(30.0, 8.0) * K, k2 = vec2(-14.0, 22.0) * K, k3 = vec2(52.0, -37.0) * K;
        float a1 = 0.7, a2 = 0.45, a3 = 0.2;
        float p1 = dot(k1, p) + uTime * 1.1, p2 = dot(k2, p) + uTime * 1.6, p3 = dot(k3, p) + uTime * 2.4;
        float h = a1 * sin(p1) + a2 * sin(p2) + a3 * sin(p3);
        vec2 g = a1 * cos(p1) * k1 + a2 * cos(p2) * k2 + a3 * cos(p3) * k3;
        wp.y += h; vH = h; vN = normalize(vec3(-g.x, 1.0, -g.y)); vW = wp.xyz;
        vec4 mvPosition = viewMatrix * wp;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: HUE_GLSL + /* glsl */`
      uniform float uTime; uniform vec3 uSun;
      varying vec3 vW; varying float vH; varying vec3 vN;
      #include <fog_pars_fragment>
      const float K = ${K};
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vN);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 col = vec3(0.0, 0.02, 0.05) + vec3(0.0, 0.1, 0.16) * smoothstep(-0.8, 1.2, vH);
        vec2 gp = vW.xz / 4.0;
        vec2 fw = max(fwidth(gp), vec2(1e-4));
        vec2 gd = abs(fract(gp - 0.5) - 0.5) / fw;
        float line = 1.0 - min(min(gd.x, gd.y), 1.0);
        line *= exp(-length(cameraPosition.xz - vW.xz) * 0.012);
        float pulse = 0.5 + 0.5 * sin(vW.z * K * 20.0 + uTime * 3.0);
        vec3 lc = mix(vec3(0.0, 0.85, 1.0), vec3(1.0, 0.15, 0.8), pulse);
        col += lc * line * (0.55 + 0.6 * smoothstep(0.0, 1.0, vH));
        vec3 R = reflect(-V, N);
        col += vec3(1.0, 0.45, 0.35) * pow(max(dot(R, uSun), 0.0), 60.0) * 1.4;
        col += vec3(0.3, 0.08, 0.35) * fres * 0.6;
        gl_FragColor = vec4(hueShift(col), 1.0);
        #include <fog_fragment>
      }`,
  });
}

// ── The track, drawn with a handful of instanced meshes ──────────────────────
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();

// Neon lines turn with the world's hue, except the ones marked `keep` (spike lines stay red).
function makeNeonMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHue = HUE;
    sh.vertexShader = 'attribute float aKeep;\nvarying float vKeep;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n      vKeep = aKeep;');
    sh.fragmentShader = 'varying float vKeep;\n' + HUE_GLSL +
      sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n      if (vKeep < 0.5) diffuseColor.rgb = hueShift(diffuseColor.rgb);');
  };
  m.customProgramCacheKey = () => 'neon-canyon-neon';
  return m;
}

function inst(geo, mat, max) {
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.frustumCulled = false;
  m.setColorAt(0, _c.set(0xffffff));
  m.count = 0;
  return m;
}

export class TrackView {
  constructor(scene, renderer) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    this.sand = inst(box, makeSandMaterial(renderer), 3200);
    this.neon = inst(box.clone(), makeNeonMaterial(), 4500);
    this.keep = new THREE.InstancedBufferAttribute(new Float32Array(4500), 1);
    this.neon.geometry.setAttribute('aKeep', this.keep);
    const spikeGeo = new THREE.ConeGeometry(0.42, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    this.spikes = inst(spikeGeo, new THREE.MeshStandardMaterial({ color: 0x0b0b0e, metalness: 0.9, roughness: 0.22, emissive: 0xff1f4b, emissiveIntensity: 0.55, flatShading: true }), 2000);
    this.gems = inst(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 500);
    this.glow = inst(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 500);
    this.glow.renderOrder = 5;
    for (const m of [this.sand, this.neon, this.spikes, this.gems, this.glow]) scene.add(m);
    this.version = -1;
    this.origin = -1;
  }

  box(mesh, k, b, origin) {
    _p.set((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, -((b.s0 + b.s1) / 2 - origin));
    _s.set(b.x1 - b.x0, b.y1 - b.y0, b.s1 - b.s0);
    _q.identity();
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(k, _m);
    mesh.setColorAt(k, _c.setHex(b.c));
  }

  // Rewrites the static instances when rows are added/removed or the origin moves.
  rebuild(track, origin) {
    if (track.version === this.version && origin === this.origin) return;
    this.version = track.version; this.origin = origin;
    let ns = 0, nn = 0, np = 0;
    const S = this.sand, Nn = this.neon, P = this.spikes;
    for (const row of track.rows.values()) {
      for (const b of row.sand) if (ns < S.instanceMatrix.count) this.box(S, ns++, b, origin);
      for (const b of row.neon) if (nn < Nn.instanceMatrix.count) { this.keep.array[nn] = b.keep ? 1 : 0; this.box(Nn, nn++, b, origin); }
      for (const sp of row.spikes) {
        if (np >= P.instanceMatrix.count) break;
        _p.set(sp.x, 0, -(sp.s - origin)); _s.setScalar(sp.size); _q.identity();
        _m.compose(_p, _q, _s); P.setMatrixAt(np, _m); P.setColorAt(np++, _c.set(0xffffff));
      }
    }
    this.keep.needsUpdate = true;
    for (const [m, n] of [[S, ns], [Nn, nn], [P, np]]) {
      m.count = n; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  // Crystals spin and bob, so they're rewritten every frame (there are only a few dozen).
  updateGems(track, origin, t) {
    let n = 0;
    const G = this.gems, W = this.glow, max = G.instanceMatrix.count;
    for (const row of track.rows.values()) for (const c of row.crystals) {
      if (!c.alive || n >= max) continue;
      _p.set(c.x, c.y + Math.sin(t * 3 + c.ph) * 0.12, -(c.s - origin));
      _q.setFromEuler(_e.set(0, t * 2.2 + c.ph, 0.3));
      // boost crystals are tall green spindles, so they read by shape as well as colour
      if (c.kind === 'boost') _s.set(1, 2.1, 1); else _s.setScalar(1.3);
      _m.compose(_p, _q, _s);
      G.setMatrixAt(n, _m); W.setMatrixAt(n, _m);
      _c.setHex(c.c); G.setColorAt(n, _c); W.setColorAt(n, _c);
      n++;
    }
    for (const m of [G, W]) {
      m.count = n; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }
}
