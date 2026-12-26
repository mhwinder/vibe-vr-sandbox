// Soft glowing billboards, sized in metres so they look the same in VR and on a screen. Each kind
// brings a GLSL `place()` that turns its particle's base and random numbers into a position, a
// size and a colour, so everything moves on the GPU. They're round, unless it also brings a GLSL
// `shape()` (1 inside, 0 outside; place() can set vPick to choose between a few).
import * as THREE from 'three';
import { TIME } from './world.js';

export function sprites(max, place, uniforms, shape = null) {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const base = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3);
  const rnd = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).map(() => Math.random()), 4);
  g.setAttribute('aBase', base); g.setAttribute('aRnd', rnd);
  g.instanceCount = max;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: TIME, uColor: { value: new THREE.Color(0xffffff) }, ...uniforms },
    vertexShader: /* glsl */`
      uniform float uTime; uniform vec3 uColor;
      attribute vec3 aBase; attribute vec4 aRnd;
      varying vec2 vUv; varying vec4 vCol; varying float vPick;
      ${place}
      void main() {
        vPick = 0.0;
        vec3 pos; vec2 size; vec4 col;
        place(pos, size, col);
        vec4 mv = viewMatrix * vec4(pos, 1.0);
        mv.xy += position.xy * size;
        vUv = position.xy; vCol = col;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */`
      varying vec2 vUv; varying vec4 vCol; varying float vPick;
      ${shape || ''}
      void main() {
        ${shape ? 'gl_FragColor = vec4(vCol.rgb, vCol.a * shape(vUv));' : `float d = max(0.0, 1.0 - length(vUv));
        gl_FragColor = vec4(vCol.rgb * (0.7 + d), vCol.a * d * d * 1.6);`}
        #include <colorspace_fragment>
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(g, mat);
  mesh.frustumCulled = false; mesh.renderOrder = 6;
  return { mesh, uniforms: mat.uniforms, set(i, x, y, z) { base.setXYZ(i, x, y, z); base.needsUpdate = true; }, setRnd(i, ...r) { rnd.setXYZW(i, ...r); rnd.needsUpdate = true; }, count(n) { g.instanceCount = n; mesh.visible = n > 0; } };
}
