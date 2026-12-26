// Look of the world: glitter-sand material, the cyber ocean, the synth sky, and the
// instanced meshes that draw the track.
import * as THREE from 'three';
import { FLOOR_Y0, C } from './track.js';
import { Surroundings } from './surroundings.js';
import { CAVE, CAVE_GLSL, CAVE_PAINT, DARK, LAVA_SEA, caveUniforms, circuitGeos, circuitPart, setCave } from './caves.js';
import { CaveInView } from './cavein.js';

// World-space patterns (sand texture, ocean waves, strata) all repeat every 400 m along z,
// so shifting the world origin back by 400 m (see VIEW.rebase) is invisible.
const TEX_SCALE = 0.2;           // sand texture tile = 5 m
export const SUN_DIR = new THREE.Vector3(0, 0.12, -1).normalize();
export const FOG_HEX = 0x1d0f24;

// ── Global hue ────────────────────────────────────────────────────────────────
// One shared number (in turns, 0 to 1) that turns every colour of the world round the colour
// wheel: sand, neon, sky, ocean and fog. Crystals, spikes and the ship keep their own colours.
export const HUE = { value: 0 };
// How deep in the grotto you are, 0 to 1: brightens the sea and throws its light on the rock.
export const FLOOD = { value: 0 };
export const TIME = { value: 0 };
// The drop off the track: everything below ABYSS.x fades into ABYSS_COL, fully gone by ABYSS.y.
// ABYSS.z: how much (0 over the open sea).
export const ABYSS = { value: new THREE.Vector3(-12, -50, 0) };
export const ABYSS_COL = { value: new THREE.Color() };
// The canopy, the same thing upwards: from ABOVE.x to ABOVE.y everything fades into ABOVE_COL
// (written as final colour, like the fog, so trees and sky dissolve into the same murk).
export const ABOVE = { value: new THREE.Vector3(24, 60, 0) };
export const ABOVE_COL = { value: new THREE.Vector3() };
// y: height. Goes after the fog.
export const ABOVE_GLSL = y => `#include <fog_fragment>
      if (uAbove.z > 0.0) gl_FragColor.rgb = mix(gl_FragColor.rgb, hueShift(uAboveCol), uAbove.z * smoothstep(uAbove.x, uAbove.y, ${y}));`;
// The air: x haze, y undersea, z lightning flash, w storm clouds, each 0 to 1.
export const AIR = { value: new THREE.Vector4() };
export const HUE_GLSL = /* glsl */`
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
const _hsl = {}, _a = new THREE.Color(), _b = new THREE.Color(), REEF_HEX = 0x07304a, FLASH_HEX = 0x6a5c9a, WOOD_HEX = 0x0c2420;
// The fog's colour before the hue: purple dusk, or deep blue undersea, lit up by lightning.
// Mixed as plain sRGB numbers, like the sky shader does, so the two match at the horizon.
export const HORIZON = { value: new THREE.Vector3() };
const raw = (c, hex) => c.setHex(hex, THREE.LinearSRGBColorSpace);
// air.wood: how much forest mist, 0 to 1. air.cave, air.k: the light of a lava or circuit cave, and
// how deep in it you are. air.dark: how blacked out.
export function hueFog(color, turns, air) {
  raw(_a, FOG_HEX).lerp(raw(_b, WOOD_HEX), air.wood).lerp(raw(_b, REEF_HEX), AIR.value.y).lerp(raw(_b, FLASH_HEX), AIR.value.z * 0.45);
  if (air.cave) _a.lerp(raw(_b, air.cave.fog), air.k);
  _a.multiplyScalar(1 - 0.88 * (air.dark || 0));
  HORIZON.value.set(_a.r, _a.g, _a.b);
  color.setRGB(_a.r, _a.g, _a.b, THREE.SRGBColorSpace).getHSL(_hsl, THREE.SRGBColorSpace);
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

// bark: the same, but furrowed up and down for tree trunks (which stand on their own y axis).
export function makeSandMaterials(renderer) {
  const tex = makeSandTextures(renderer), cave = caveUniforms(renderer);
  return { sand: sandMaterial(tex, cave, false), bark: sandMaterial(tex, cave, true) };
}
function sandMaterial(tex, cave, bark) {
  const m = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 1, metalness: 0.15,
    normalMap: tex.normal, normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: tex.rough,
  });
  // Instanced boxes get stretched, so texture by world position instead of UVs
  // (planar per face), and band the vertical faces into windswept strata.
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTexScale = { value: TEX_SCALE };
    sh.uniforms.uHue = HUE; sh.uniforms.uFlood = FLOOD; sh.uniforms.uTime = TIME;
    sh.uniforms.uAbyss = ABYSS; sh.uniforms.uAbyssCol = ABYSS_COL;
    sh.uniforms.uAbove = ABOVE; sh.uniforms.uAboveCol = ABOVE_COL;
    Object.assign(sh.uniforms, cave);
    sh.vertexShader = 'uniform float uTexScale;\nvarying vec3 vTpW;\nvarying vec3 vTpN;\nvarying vec3 vTpO;\n' +
      sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 tpP = vec4(position, 1.0);
      #ifdef USE_INSTANCING
        tpP = instanceMatrix * tpP;
      #endif
      tpP = modelMatrix * tpP;
      vTpW = tpP.xyz; vTpN = normal; vTpO = position;
      vec3 tpA = abs(normal);
      // walls: ripples run horizontally, like wind-cut strata
      vec2 tpUv = (tpA.y > 0.5 ? tpP.xz : (tpA.x > 0.5 ? vec2(tpP.y * 2.0, tpP.z) : vec2(tpP.y * 2.0, tpP.x))) * uTexScale;
      #ifdef USE_NORMALMAP
        vNormalMapUv = tpUv;
      #endif
      #ifdef USE_ROUGHNESSMAP
        vRoughnessMapUv = tpUv;
      #endif`);
    sh.fragmentShader = 'varying vec3 vTpW;\nvarying vec3 vTpN;\nvarying vec3 vTpO;\nuniform float uFlood;\nuniform float uTime;\nuniform vec3 uAbyss;\nuniform vec3 uAbyssCol;\nuniform vec3 uAbove;\nuniform vec3 uAboveCol;\nuniform sampler2D uCircuitTex;\n' + HUE_GLSL + CAVE_GLSL +
      sh.fragmentShader.replace('#include <opaque_fragment>', `
      if (uFlood > 0.0) {
        // water light: a net of bright ripples (it repeats every 400 m, like everything else)
        vec2 q = vec2(vTpW.x * 0.55 + vTpW.y * 0.6, vTpW.z * 0.62832);
        q += vec2(sin(q.y * 1.5 + uTime * 0.9), sin(q.x * 1.7 - uTime * 0.7)) * 0.7;
        float net = 1.0 - abs(sin(q.x + uTime * 0.4) * 0.5 + sin(q.y - uTime * 0.5) * 0.5);
        float lit = pow(net, 9.0) * 0.5 + 0.06;
        // on everything but the track's floor; fading as it climbs
        lit *= (1.0 - 0.88 * step(0.5, vTpN.y) * step(abs(vTpW.y), 0.3)) * (1.0 - 0.5 * smoothstep(0.0, 14.0, vTpW.y));
        outgoingLight += vec3(0.03, 0.24, 0.58) * lit * uFlood * cvPower * (1.0 - cvIn * (uCave.z + 0.7 * uCave.w));
        cvLava += vec3(0.5, 0.11, 0.01) * lit * uFlood * cvPower * cvIn * uCave.z;
      }
      outgoingLight += cvGlow;
      outgoingLight = mix(outgoingLight, uAbyssCol, uAbyss.z * smoothstep(uAbyss.x, uAbyss.y, vTpW.y));
      #include <opaque_fragment>
      gl_FragColor.rgb = hueShift(gl_FragColor.rgb) + cvLava;`)
      .replace('#include <fog_fragment>', ABOVE_GLSL('vTpW.y') + '\n      gl_FragColor.rgb += hueShift(cvPulse);')
      // circuit board is flat and a bit shiny
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n      roughnessFactor = mix(roughnessFactor, 0.55, cvBoard);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n      normal = normalize(mix(normal, nonPerturbedNormal, 0.9 * cvBoard));')
      .replace('#include <color_fragment>', `#include <color_fragment>
      float tpVert = 1.0 - abs(vTpN.y);
      float tpStrata = 0.72 + 0.28 * sin(vTpW.y * 2.7 + sin(vTpW.x * 0.45 + vTpW.z * 0.31416) * 1.6) + 0.12 * sin(vTpW.y * 9.0);
      ${bark ? `// deep furrows, wandering a little as they climb
      float tpA = atan(vTpO.z, vTpO.x), tpF = abs(sin(tpA * 13.0 + sin(vTpW.y * 0.31 + tpA * 3.0) * 0.9));
      diffuseColor.rgb *= 0.22 + 1.1 * tpF * (0.75 + 0.25 * sin(vTpW.y * 1.7 + tpA * 9.0));` : 'diffuseColor.rgb *= mix(1.0, tpStrata, tpVert);'}
      ${CAVE_PAINT}`);
  };
  m.customProgramCacheKey = () => 'neon-canyon-sand' + bark;
  return m;
}

// ── Synth sky ─────────────────────────────────────────────────────────────────
// Colours here are written straight out (sRGB), the same space three.js mixes fog in,
// so the horizon matches the fog exactly.
// live: takes the weather and the undersea light. (The copy used for reflections doesn't.)
export function makeSkyMaterial(fog, live = false) {
  return new THREE.ShaderMaterial({
    uniforms: { uHue: HUE, uTime: { value: 0 }, uAir: live ? AIR : { value: new THREE.Vector4() }, uHorizon: live ? HORIZON : { value: new THREE.Vector3(((fog >> 16) & 255) / 255, ((fog >> 8) & 255) / 255, (fog & 255) / 255) }, uSun: { value: SUN_DIR }, uAbove: live ? ABOVE : { value: new THREE.Vector3() }, uAboveCol: ABOVE_COL },
    vertexShader: /* glsl */`
      varying vec3 vDir;
      void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: HUE_GLSL + /* glsl */`
      uniform float uTime; uniform vec3 uHorizon; uniform vec3 uSun; uniform vec4 uAir; uniform vec3 uAbove; uniform vec3 uAboveCol;
      varying vec3 vDir;
      float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = mix(uHorizon, vec3(0.0, 0.0, 0.012), smoothstep(0.0, 0.5, h));
        col = mix(col, uHorizon * 0.6, smoothstep(0.0, -0.2, h));
        col += vec3(0.45, 0.1, 0.32) * exp(-abs(h) * 16.0) * 0.35;
        // the striped synth sun, low on the horizon dead ahead
        // undersea, the sun wavers through the water
        d.xy += uAir.y * 0.02 * vec2(sin(d.y * 40.0 + uTime * 1.3), sin(d.x * 30.0 + uTime));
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
        if (uAir.w > 0.0) {   // rolling storm clouds, lit from inside by each flash
          vec2 q = vec2(d.x, d.y * 3.0) * 5.0 + vec2(uTime * 0.06, 0.0);
          float c = 0.0, a = 0.5;
          for (int i = 0; i < 4; i++) {
            q += vec2(sin(q.y * 1.7 + float(i) * 2.1), sin(q.x * 1.3 + uTime * 0.05)) * 0.6;
            c += a * (0.5 + 0.5 * sin(q.x) * sin(q.y + 1.0)); a *= 0.5; q *= 2.1;
          }
          c = smoothstep(0.3, 0.75, c + 0.25 * smoothstep(0.1, 0.5, h)) * smoothstep(0.03, 0.22, h);
          col = mix(col, uHorizon * (0.25 + 0.5 * (1.0 - c)) + vec3(0.4, 0.36, 0.62) * uAir.z * c, uAir.w * c * 0.9);
        }
        // lightning lights the clouds; haze and water swallow the sky
        col += vec3(0.28, 0.24, 0.42) * uAir.z * smoothstep(0.0, 0.3, h) * smoothstep(1.0, 0.3, h);
        vec3 murk = uHorizon;
        if (uAir.x > 0.0) {   // a little static in the haze
          float n = hash(floor(d * 140.0) + floor(uTime * 14.0));
          murk += (n - 0.5) * 0.05 * uAir.x * smoothstep(0.05, 0.25, h);
        }
        col = mix(col, uAboveCol, uAbove.z * smoothstep(0.1, 0.5, h));   // the canopy closes over the sky
        col = mix(col, murk, max(uAir.x * mix(1.0, 0.8, smoothstep(0.1, 0.6, h)), uAir.y * 0.86));
        gl_FragColor = vec4(hueShift(col), 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
}

// ── Cyber ocean ───────────────────────────────────────────────────────────────
const K = (Math.PI * 2 / 400).toFixed(8);
// clip: only draw it inside the cave (when the cave has a sea of its own, and there's none outside).
export function makeOceanMaterial(renderer) {
  return new THREE.ShaderMaterial({
    // (merge copies its values, so the shared hue goes in after it)
    uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, uSun: { value: SUN_DIR } }]), uHue: HUE, uFlood: FLOOD, uClip: { value: 0 }, uCave: CAVE, uDark: DARK, uLavaTex: caveUniforms(renderer).uLavaTex },
    fog: true, side: THREE.DoubleSide,   // seen from below, undersea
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
    fragmentShader: HUE_GLSL + CAVE_GLSL + /* glsl */`
      uniform float uTime; uniform float uFlood; uniform float uClip; uniform vec3 uSun;
      varying vec3 vW; varying float vH; varying vec3 vN;
      #include <fog_pars_fragment>
      const float K = ${K};
      void main() {
        if (uClip > 0.5 && (vW.z > uCave.x - 1.0 || vW.z < uCave.y + 1.0)) discard;
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vN);
        if (dot(N, V) < 0.0) N = -N;
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
        vec3 col = vec3(0.0, 0.02, 0.05) + vec3(0.0, 0.1, 0.16) * smoothstep(-0.8, 1.2, vH);
        vec2 gp = vW.xz / 4.0;
        vec2 fw = max(fwidth(gp), vec2(1e-4));
        vec2 gd = abs(fract(gp - 0.5) - 0.5) / fw;
        float line = 1.0 - min(min(gd.x, gd.y), 1.0);
        line *= exp(-length(cameraPosition.xz - vW.xz) * 0.012);
        float pulse = 0.5 + 0.5 * sin(vW.z * K * 20.0 + uTime * 3.0);
        vec3 lc = mix(vec3(0.0, 0.85, 1.0), vec3(1.0, 0.15, 0.8), pulse);
        col += lc * line * (0.55 + 0.6 * smoothstep(0.0, 1.0, vH)) * (1.0 + uFlood);
        col += vec3(0.0, 0.2, 0.28) * uFlood * (0.6 + 0.6 * smoothstep(-1.0, 1.0, vH));
        vec3 R = reflect(-V, N);
        col += vec3(1.0, 0.45, 0.35) * pow(max(dot(R, uSun), 0.0), 60.0) * 1.4;
        col += vec3(0.3, 0.08, 0.35) * fres * 0.6;
        gl_FragColor = vec4(hueShift(col), 1.0);
        ${LAVA_SEA}
        #include <fog_fragment>
      }`,
  });
}

// ── The track, drawn with a handful of instanced meshes ──────────────────────
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color(), _e = new THREE.Euler();

// Neon lines turn with the world's hue, except the ones marked `keep` (spike lines stay red).
// sway: for weeds, which bend more the higher up they go.
export function makeNeonMaterial(sway = false) {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uHue = HUE; sh.uniforms.uTime = TIME; sh.uniforms.uAbove = ABOVE; sh.uniforms.uAboveCol = ABOVE_COL;
    sh.vertexShader = 'uniform float uTime;\nattribute float aKeep;\nvarying float vKeep;\nvarying float vTall;\n' +
      sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\n      vTall = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).y;').replace('#include <begin_vertex>', '#include <begin_vertex>\n      vKeep = aKeep;' +
        (sway ? '\n      transformed.x += sin(uTime * 0.9 + instanceMatrix[3].z * 0.31416 + position.y * 4.0) * position.y * position.y * 0.9;' : ''));
    sh.fragmentShader = 'varying float vKeep;\nvarying float vTall;\nuniform vec3 uAbove;\nuniform vec3 uAboveCol;\n' + HUE_GLSL +
      sh.fragmentShader.replace('#include <fog_fragment>', ABOVE_GLSL('vTall')).replace('#include <color_fragment>', '#include <color_fragment>\n      if (vKeep < 0.5) diffuseColor.rgb = hueShift(diffuseColor.rgb);');
  };
  m.customProgramCacheKey = () => 'neon-canyon-neon' + sway;
  return m;
}

export function inst(geo, mat, max) {
  const m = new THREE.InstancedMesh(geo, mat, max);
  m.frustumCulled = false;
  m.setColorAt(0, _c.set(0xffffff));
  m.count = 0;
  return m;
}

// Where a shape stands. A negative height hangs down from y.
export function shapeMatrix(x, y, z, h, w, yaw, lean, d = w) {
  _e.set(h < 0 ? Math.PI : 0, yaw, lean);
  return _m.compose(_p.set(x, y, z), _q.setFromEuler(_e), _s.set(w, Math.abs(h), d));
}

// ── Obelisks and rock spikes ──────────────────────────────────────────────────
// Each is one unit tall on a one-unit base, stretched per instance: a flat-shaded solid, and a
// frame of thin neon bars along its edges that takes the same matrix.
// spine: { up: bars up every nth corner, level: rings to go round, w: half a bar's width as a share
// of the shape's, t: the same for the height of level bars }
export function loft(rings, spine) {
  const tris = [], bars = [], n = rings[0].length;
  const W = spine.w;   // half a bar's width, as a share of the shape's width
  const quad = (a, b, c, d, out) => out.push(...a, ...b, ...c, ...a, ...c, ...d);
  const bar = (p, q) => {
    const flat = Math.abs(p[1] - q[1]) < 1e-6;
    let o;
    if (flat) {   // level bars: the height gets stretched a lot, so keep them very thin
      const dx = q[0] - p[0], dz = q[2] - p[2], l = Math.hypot(dx, dz), nx = -dz / l * W, nz = dx / l * W, t = spine.t ?? 0.004;
      o = [[nx, t, nz], [-nx, t, -nz], [-nx, -t, -nz], [nx, -t, nz]];
    } else o = [[W, 0, W], [W, 0, -W], [-W, 0, -W], [-W, 0, W]];
    const at = (v, k) => [v[0] + o[k][0], v[1] + o[k][1], v[2] + o[k][2]];
    for (let k = 0; k < 4; k++) quad(at(p, k), at(p, (k + 1) % 4), at(q, (k + 1) % 4), at(q, k), bars);
  };
  for (let r = 0; r + 1 < rings.length; r++) for (let k = 0; k < n; k++) {
    const A = rings[r], B = rings[r + 1], j = (k + 1) % n;
    if (r + 2 === rings.length) tris.push(...A[j], ...B[0], ...A[k]);   // the last ring is the tip
    else quad(A[j], B[j], B[k], A[k], tris);
    if (k % spine.up === 0) bar(A[k], B[k % B.length]);
    if (spine.level.includes(r)) bar(A[k], A[j]);
  }
  const geo = v => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2));
    g.setAttribute('aKeep', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3), 1));
    return g;
  };
  return { solid: geo(tris), frame: geo(bars) };
}

function obeliskGeo() {
  const sq = (r, y) => [[-r, y, -r], [-r, y, r], [r, y, r], [r, y, -r]];
  return loft([sq(0.5, 0), sq(0.31, 0.88), [[0, 1, 0]]], { up: 1, level: [0, 1], w: 0.028 });
}

export function rockGeo(w = 0.018) {
  const N = 6, wob = [0.1, -0.16, 0.12, -0.08, 0.17, -0.1];
  const ring = (r, y, tw) => Array.from({ length: N }, (_, k) => {
    const a = -(k + wob[(k + tw) % N]) / N * Math.PI * 2, q = r * (1 + wob[(k * 2 + tw) % N]);
    return [Math.cos(a) * q, y, Math.sin(a) * q];
  });
  return loft([ring(0.5, 0, 0), ring(0.33, 0.3, 1), ring(0.17, 0.66, 3), [[0.02, 1, 0]]], { up: 2, level: [], w });
}

// ── The cliff at each end of the cave ─────────────────────────────────────────
// Crags and slabs round a mouth, plus fangs hanging over it. It isn't part of the track rows, so
// it can loom from far beyond them: it rises over the horizon as you come up on it.
const MOUTH_W = 9.5, MOUTH_H = 13.5;
export class Cliff {
  constructor(scene, sandMat, neonMat, rock) {
    let seed = 9;
    const r = (a, b) => { seed = (seed * 16807) % 2147483647; return a + (b - a) * seed / 2147483647; };
    const g = this.group = new THREE.Group();
    const slabs = [], crags = [], frames = [];
    // slabs: the solid mass, 8 m proud of the mouth and 20 m deep
    for (let x = -260; x < 260; x += 13) {
      const c = Math.max(0, 1 - Math.abs(x) / 280);
      const x0 = x + r(-1, 0), x1 = x + 14, h = 24 + 34 * c * r(0.7, 1);
      if (x1 < -MOUTH_W || x0 > MOUTH_W) slabs.push([x0, x1, -60, h, r(-20, 0), r(2, 8)]);
    }
    slabs.push([-26, -MOUTH_W, -60, 52, -20, 3], [MOUTH_W, 26, -60, 46, -20, 3.5]);
    slabs.push([-15, 2, MOUTH_H, 50, -20, 5], [1, 15, MOUTH_H + 0.8, 56, -20, 3]);
    // crags: great rock spikes leaning on the front, bigger towards the edges
    for (let k = 0; k < 46; k++) {
      const x = (k % 2 ? 1 : -1) * (34 + Math.pow(r(0, 1), 1.4) * 218), w = r(16, 34);
      crags.push([x, -55, r(-6, 4), r(45, 110) * (1 - Math.abs(x) / 600) + 41, w * 1.4, r(0, 6)]);
    }
    // the peaks over the mouth, standing on the slabs
    for (let k = 0; k < 12; k++) crags.push([-44 + k * 8 + r(-3, 3), 22, r(-12, -4), r(55, 95) * (1 - Math.abs(k - 5.5) * 0.07), r(24, 34), r(0, 6)]);
    const flank = crags.length;
    crags.push([-19, -14, 3, 62, 15, 1], [20, -14, 2, 74, 16, 4]);
    // fangs over the mouth
    for (let k = 0; k < 9; k++) {
      const x = -8.5 + k * 2.1, len = 3 + 4.5 * Math.abs(x) / 9 + r(-0.8, 0.8);
      const f = [x, MOUTH_H + 2, r(4, 6), -(len + 2), r(2, 3.2), r(0, 6)];
      crags.push(f); frames.push(f);
    }
    frames.push(crags[flank], crags[flank + 1]);
    const box = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), sandMat, slabs.length);
    slabs.forEach((b, i) => {
      _p.set((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2); _s.set(b[1] - b[0], b[3] - b[2], b[5] - b[4]);
      box.setMatrixAt(i, _m.compose(_p, _q.identity(), _s)); box.setColorAt(i, _c.setScalar(r(0.03, 0.06)));
    });
    const spikes = (geo, mat, list, col) => {
      const m = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((b, i) => { m.setMatrixAt(i, shapeMatrix(b[0], b[1], b[2], b[3], b[4], b[5], 0)); m.setColorAt(i, col()); });
      return m;
    };
    this.parts = [box, spikes(rock.solid, sandMat, crags, () => _c.setScalar(r(0.03, 0.09))),
      spikes(rock.frame, neonMat, frames, () => _c.setHex(0xff2bd6))];
    for (const m of this.parts) { m.frustumCulled = false; g.add(m); }
    g.visible = false;
    scene.add(g);
    // Closes the cave off where the track hasn't been drawn yet, in the fog's own colour
    // ahead and in black behind you.
    const plug = () => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(32, 34), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, side: THREE.DoubleSide }));
      m.visible = false; m.frustumCulled = false; scene.add(m);
      return m;
    };
    this.plugs = [plug(), plug()];
  }

  // Returns how deep in the dark you are, 0 to 1.
  update(track, s, origin, first, last, fog) {
    const cave = track.caves.find(c => c.s1 + 320 > s);
    const [ahead, behind] = this.plugs;
    ahead.visible = behind.visible = this.group.visible = false;
    this.flooded = !!cave?.flooded;
    this.look = cave?.look || 'rock';
    // near: the inside of the cave can be seen
    this.near = !!cave && cave.s0 - s < 260 && s < cave.s1 + 8;
    this.cave = cave;
    setCave(this.near ? cave : null, origin);
    if (!cave) return 0;
    const smooth = THREE.MathUtils.smoothstep;
    // the way in, until you're well inside; then the way out
    const out = s > cave.s0 + 60 && cave.x1 !== null;
    const at = out ? cave.s1 - 20 : cave.s0, x = out ? cave.x1 : cave.x0;
    if (at - s < CLIFF_FAR) {
      const k = out ? 1 : 1 - smooth(cave.s0 - s, CLIFF_FULL, CLIFF_FAR);
      this.group.visible = k > 0.01 && (!out || s > cave.s1 - 30);   // the back wall can't be seen from inside
      this.group.scale.set(1, Math.max(0.01, k), out ? -1 : 1);
      this.group.position.set(x, -14 * (1 - k), -(at - origin) - (out ? 20 : 0));
    }
    const put = (m, row, dark) => {
      m.visible = true;
      m.position.set(row.cx, 3, -(row.s - origin));
      if (dark) m.material.color.setScalar(0.002); else m.material.color.copy(fog);
    };
    const L = track.rows.get(last), F = track.rows.get(first);
    if (L && L.cave) put(ahead, { cx: L.cx, s: L.s1 - 0.1 });
    else if (cave.s0 > s && L && cave.s0 >= L.s1 && this.group.visible) put(ahead, { cx: cave.x0, s: cave.s0 + 1 });
    if (F && F.cave && s > cave.s0 + 14) put(behind, { cx: F.cx, s: F.s0 + 0.1 }, true);
    else if (out && s > cave.s1) put(behind, { cx: cave.x1, s: cave.s1 - 8 }, true);   // looking back at the way out
    return smooth(s, cave.s0 - 10, cave.s0 + 50) * (1 - smooth(s, cave.s1 - 200, cave.s1 - 10));
  }
}
const CLIFF_FAR = 580, CLIFF_FULL = 330;   // metres off when it starts to rise, and when it's all up

// In a lava cave the rocks' lines glow like embers. (Obstacles keep their magenta.)
const EMBER = { [C.purple]: 0xff5a1a, [C.cyanDim]: 0xff9a2a, [C.magenta]: 0xff3420 };

export class TrackView {
  constructor(scene, renderer) {
    const box = new THREE.BoxGeometry(1, 1, 1);
    const { sand: sandMat, bark } = makeSandMaterials(renderer), neonMat = makeNeonMaterial(), rock = rockGeo(), ob = obeliskGeo();
    this.sand = inst(box, sandMat, 3200);
    this.neon = inst(box.clone(), neonMat, 4500);
    this.shapes = {
      obelisk: [inst(ob.solid, sandMat, 700), inst(ob.frame, neonMat, 700)],
      cone: [inst(rock.solid, sandMat, 1500), inst(rock.frame, neonMat, 1500)],
    };
    const circuit = circuitGeos();
    for (const [k, max] of [['can', 420], ['chip', 420], ['stick', 900]]) this.shapes[k] = [inst(circuit[k].solid, sandMat, max), inst(circuit[k].frame, neonMat, max)];
    this.cliff = new Cliff(scene, sandMat, neonMat, rock);
    this.caveIn = new CaveInView(scene, sandMat, neonMat);
    this.around = new Surroundings(scene, renderer, { sand: sandMat, neon: neonMat, bark }, rockGeo(0.009));   // thinner lines: they're huge
    this.keep = new THREE.InstancedBufferAttribute(new Float32Array(4500), 1);
    this.neon.geometry.setAttribute('aKeep', this.keep);
    const spikeGeo = new THREE.ConeGeometry(0.42, 1, 4, 1).rotateY(Math.PI / 4).translate(0, 0.5, 0);
    this.spikes = inst(spikeGeo, new THREE.MeshStandardMaterial({ color: 0x0b0b0e, metalness: 0.9, roughness: 0.22, emissive: 0xff1f4b, emissiveIntensity: 0.55, flatShading: true }), 2000);
    this.gems = inst(new THREE.OctahedronGeometry(0.3), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), 500);
    this.glow = inst(new THREE.OctahedronGeometry(0.55), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), 500);
    this.glow.renderOrder = 5;
    for (const m of [this.sand, this.neon, this.spikes, this.gems, this.glow, ...Object.values(this.shapes).flat()]) scene.add(m);
    this.version = -1;
    this.origin = -1;
  }

  box(mesh, k, b, origin) {
    const y0 = b.y0 === FLOOR_Y0 ? this.bed : b.y0;   // whatever stands on the sea floor reaches the bottom, however deep
    _p.set((b.x0 + b.x1) / 2, (y0 + b.y1) / 2, -((b.s0 + b.s1) / 2 - origin));
    _s.set(b.x1 - b.x0, b.y1 - y0, b.s1 - b.s0);
    _q.identity();
    _m.compose(_p, _q, _s);
    mesh.setMatrixAt(k, _m);
    mesh.setColorAt(k, _c.setHex(b.c));
  }

  // Rewrites the static instances when rows are added/removed or the origin moves.
  // The track is built further ahead than this draws it (last: the furthest row to draw), so a
  // cave's cliff can be put in place while it's still far off.
  rebuild(track, origin, last) {
    const { bed, kind } = this.around;
    if (track.version === this.version && origin === this.origin && last === this.last && bed === this.bed) return;
    this.bed = bed;
    this.version = track.version; this.origin = origin; this.last = last;
    const zero = () => Object.fromEntries(Object.keys(this.shapes).map(k => [k, 0]));
    const count = zero(), lit = zero();   // plain rocks have no frame
    let ns = 0, nn = 0, np = 0;
    const S = this.sand, Nn = this.neon, P = this.spikes;
    for (const row of track.rows.values()) {
      if (row.i > last) continue;
      for (const o of row.shapes) {
        if (o.sea && kind !== 'sea') continue;
        let { kind: set, n } = o;
        if (set === 'cone' && row.look === 'circuit') {
          const [part, x, s, y, h, w, depth, neon] = circuitPart(o);
          set = part; n = neon;
          shapeMatrix(x, y, -(s - origin), h, w, 0, 0, depth);
        } else shapeMatrix(o.x, o.y, -(o.s - origin), o.h, o.w, o.yaw, o.lean);
        if (o.part && row.look === 'lava') n = EMBER[n] ?? n;
        const [solid, frame] = this.shapes[set], k = count[set];
        if (k >= solid.instanceMatrix.count) continue;
        count[set]++;
        solid.setMatrixAt(k, _m); solid.setColorAt(k, _c.setHex(o.c));
        if (n === null) continue;
        frame.setMatrixAt(lit[set], _m); frame.setColorAt(lit[set]++, _c.setHex(n));
      }
      for (const b of row.sand) if (ns < S.instanceMatrix.count) this.box(S, ns++, b, origin);
      for (const b of row.neon) if (nn < Nn.instanceMatrix.count) { this.keep.array[nn] = b.keep ? 1 : 0; this.box(Nn, nn++, b, origin); }
      for (const sp of row.spikes) {
        if (np >= P.instanceMatrix.count) break;
        _p.set(sp.x, 0, -(sp.s - origin)); _s.setScalar(sp.size); _q.identity();
        _m.compose(_p, _q, _s); P.setMatrixAt(np, _m); P.setColorAt(np++, _c.set(0xffffff));
      }
    }
    this.keep.needsUpdate = true;
    for (const [m, n] of [[S, ns], [Nn, nn], [P, np],
      ...Object.keys(count).flatMap(k => [[this.shapes[k][0], count[k]], [this.shapes[k][1], lit[k]]])]) {
      m.count = n; m.instanceMatrix.needsUpdate = true;
      if (m.instanceColor) m.instanceColor.needsUpdate = true;
    }
  }

  // Crystals spin and bob, so they're rewritten every frame (there are only a few dozen).
  updateGems(track, origin, t) {
    let n = 0;
    const G = this.gems, W = this.glow, max = G.instanceMatrix.count;
    for (const row of track.rows.values()) for (const c of row.crystals) {
      if (!c.alive || n >= max || row.i > this.last) continue;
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
