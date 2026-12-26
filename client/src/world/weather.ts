import * as THREE from 'three';
import type { Weather } from '../../../shared/types.ts';
import { U, rng } from './geo.ts';

// A single depth-tested draw. Wrap the drops in a volume around the camera's
// focus so that panning moves through the rain and roofs occlude it.
function rainfall() {
  const count = 3200, random = rng(817), seeds = new Float32Array(count * 6);
  for (let i = 0; i < seeds.length; i += 6) {
    for (let j = 0; j < 3; j++) seeds[i + j] = seeds[i + j + 3] = random();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(seeds, 3));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { clock: U.uTime, focus: { value: 40 }, strength: { value: 0 } },
    vertexShader: `
      uniform float clock, focus, strength;
      varying float alpha;
      void main() {
        vec3 center = cameraPosition - vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]) * focus;
        float size = max(26., focus * 1.22);
        float speed = 10. + position.x * 5.;
        float tail = float(gl_VertexID % 2);
        vec2 drift = vec2(0.13, -0.035);
        vec2 offset = fract(position.xz + (drift * clock * speed - center.xz) / size + 0.5) - 0.5;
        float h = fract(position.y - clock * speed / 21.);
        vec3 p = vec3(center.x + offset.x * size, h * 21., center.z + offset.y * size);
        p += vec3(-drift.x, 1., -drift.y) * tail * (0.28 + 0.24 * position.z);
        alpha = strength * (1. - tail * 0.73) * (1. - smoothstep(0.39, 0.5, max(abs(offset.x), abs(offset.y))))
          * smoothstep(0., 0.12, h) * (1. - smoothstep(0.82, 1., h));
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
      }`,
    fragmentShader: `
      varying float alpha;
      void main() {
        gl_FragColor = vec4(0.68, 0.81, 0.94, alpha);
        #include <colorspace_fragment>
      }`,
  });
  const drops = new THREE.LineSegments(geo, mat);
  drops.frustumCulled = false; drops.visible = false; drops.renderOrder = 4;
  return drops;
}

export class Sky {
  readonly rain = rainfall();
  onThunder: (() => void) | null = null; private next = 6;
  update(dt: number, w: Weather, distance: number, low: boolean) {
    const wet = w === 'rain' || w === 'storm';
    const to = (v: { value: number }, goal: number, rate: number) => { v.value += (goal - v.value) * (1 - Math.exp(-dt * rate)); };
    to(U.uWet, wet ? (w === 'storm' ? 0.85 : 0.58) : 0, wet ? 0.24 : 0.09);
    to(U.uGloom, w === 'sun' ? 0 : w === 'fog' ? 0.45 : w === 'rain' ? 0.5 : 0.7, 0.6);
    const u = this.rain.material.uniforms;
    u.focus.value = distance;
    to(u.strength, wet ? (w === 'storm' ? 0.31 : 0.21) : 0, 1.5);
    this.rain.visible = u.strength.value > 0.005;
    this.rain.geometry.setDrawRange(0, low ? 2800 : 6400);
    if (w === 'storm' && (this.next -= dt) <= 0) { this.next = 14 + Math.random() * 14; this.onThunder?.(); }
  }
}
