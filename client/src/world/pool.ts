import * as THREE from 'three';
import { MAP } from '../../../shared/map.ts';
import { duskify } from './geo.ts';

/** Still water of a pond: the muddy bed shows at the rim, the middle is deep, and slow ripples take the light of the sky. */
export function pool(puddle = false) {
  const mat = duskify(new THREE.MeshLambertMaterial(puddle ? { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } : { vertexColors: true })), base = mat.onBeforeCompile, key = mat.customProgramCacheKey();
  const peat = MAP === 'fen' || MAP === 'mire', shallow = peat ? 'vec3(0.105, 0.105, 0.040)' : 'vec3(0.080, 0.235, 0.190)', deep = peat ? 'vec3(0.034, 0.047, 0.028)' : 'vec3(0.024, 0.118, 0.135)';
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r);
    s.vertexShader = `varying vec2 vPool; ${puddle ? 'attribute vec2 aPool;' : ''}\n` + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vPool = ${puddle ? 'aPool' : 'position.xz / vec2(1.0, 0.86)'};`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', `varying vec2 vPool;
      float ph(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), f.x), f.y); }
void main() {`).replace('#include <color_fragment>', `#include <color_fragment>
      vec2 pq = vW.xz * 0.95 + vec2(uTime * 0.05, -uTime * 0.035); float warp = pn(pq * 0.7), rise = pn(pq * vec2(1.1, 1.9) + warp * 1.7);
      float lean = clamp((pn(pq * vec2(1.1, 1.9) + warp * 1.7 + vec2(0.05, 0.24)) - rise) * 3.4, -1.0, 1.0);
      float out1 = length(vPool) + (pn(vW.xz * 1.1) - 0.5) * 0.24, mud = pn(vW.xz * 3.1) * 0.6 + pn(vW.xz * 7.0) * 0.4;
      vec3 still = mix(${deep}, ${shallow}, smoothstep(0.30, 0.82, out1));
      still = mix(still, mix(vec3(0.115, 0.095, 0.048), vec3(0.21, 0.175, 0.10), mud), smoothstep(0.70, 0.98, out1) * 0.85);
      still *= 1.0 + lean * 0.32; still += vec3(0.105, 0.150, 0.145) * smoothstep(0.25, 0.9, lean) * (1.0 - smoothstep(0.6, 0.95, out1));
      diffuseColor.rgb = still * 1.35;
      ${puddle ? 'float edge = length(vPool) + (pn(vW.xz * 1.6) - 0.5) * 0.42 + (pn(vW.xz * 5.0) - 0.5) * 0.14; diffuseColor.rgb = mix(still, vec3(0.105, 0.080, 0.046) * (0.8 + 0.5 * mud), smoothstep(0.50, 0.60, edge)); diffuseColor.a = 1.0 - smoothstep(0.58, 0.88, edge);' : ''}`);
  };
  mat.customProgramCacheKey = () => `${key}p${MAP}${puddle}`; return mat;
}

/** Shallow puddles that lie on the ground and fade into it, all in one mesh. */
export function puddleMesh(list: { x: number; z: number; r: number }[], height: (x: number, z: number) => number) {
  const pos: number[] = [], unit: number[] = [], N = 14, rings = [0, 0.55, 1];
  for (const q of list) {
    const at = (i: number, k: number) => { const a = (i / N) * Math.PI * 2, R = q.r * 1.35, x = q.x + Math.cos(a) * k * R, z = q.z + Math.sin(a) * k * R; pos.push(x, height(x, z) + 0.05, z); unit.push(Math.cos(a) * k, Math.sin(a) * k); };
    for (let i = 0; i < N; i++) for (let j = 1; j < rings.length; j++) { const a = rings[j - 1], b = rings[j]; at(i, a); at(i + 1, b); at(i, b); if (a) { at(i, a); at(i + 1, a); at(i + 1, b); } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aPool', new THREE.Float32BufferAttribute(unit, 2)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, pool(true)); m.receiveShadow = true; m.renderOrder = 1; return m;
}
