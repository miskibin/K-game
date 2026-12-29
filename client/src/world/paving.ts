import * as THREE from 'three';
import { CFG } from '../../../shared/config.ts';
import type { P } from '../../../shared/types.ts';
import { Geo, U, duskify, rng } from './geo.ts';
import { standY } from './terrain.ts';

/** One square of a road, by its middle. */
export type Square = P & { paved: boolean };
const G = CFG.siege.cell, HALF = G / 2;

// ---------- the two surfaces ----------
/** Both textures cover eight metres, two squares each way, and wrap without a seam. Red, green and blue are the colour, alpha is grain for ragged edges. */
const SPAN = 8, SIZE = 512;
let cobbles: THREE.DataTexture | null = null, dirt: THREE.DataTexture | null = null, middles: THREE.DataTexture | null = null;
const ease = (x: number) => x * x * (3 - 2 * x), step = (a: number, b: number, x: number) => ease(Math.min(1, Math.max(0, (x - a) / (b - a))));
function grains(seed: number) {
  const roll = rng(seed), v = Float32Array.from({ length: 65536 }, () => roll()), at = (i: number, j: number) => v[(i & 255) + (j & 255) * 256];
  const noise = (x: number, y: number, period: number) => {
    x *= period; y *= period; const i = Math.floor(x), j = Math.floor(y), u = ease(x - i), w = ease(y - j), i1 = (i + 1) % period, j1 = (j + 1) % period, i0 = i % period, j0 = j % period;
    return (at(i0, j0) * (1 - u) + at(i1, j0) * u) * (1 - w) + (at(i0, j1) * (1 - u) + at(i1, j1) * u) * w;
  };
  return { at, noise };
}
/** Turns heights and colours into a painted surface, lit softly from the north west. */
function paint(height: Float32Array, color: Float32Array, grain: Float32Array, relief: number) {
  const out = new Uint8Array(SIZE * SIZE * 4), h = (i: number, j: number) => height[((j + SIZE) % SIZE) * SIZE + ((i + SIZE) % SIZE)];
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const k = j * SIZE + i, light = 1 + Math.max(-0.42, Math.min(0.34, (h(i + 1, j) - h(i - 1, j) + h(i, j + 1) - h(i, j - 1)) * relief));
    for (let c = 0; c < 3; c++) out[k * 4 + c] = Math.max(0, Math.min(255, color[k * 3 + c] * light)); out[k * 4 + 3] = grain[k] * 255;
  }
  const t = new THREE.DataTexture(out, SIZE, SIZE); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
const STONES = [[150, 150, 152], [160, 157, 152], [168, 162, 152], [142, 145, 151], [156, 150, 143], [165, 163, 162]];
/** Round-shouldered setts of uneven size, with earth and a little moss in the joints. */
function makeCobbles() {
  const { at, noise } = grains(411), N = 14, height = new Float32Array(SIZE * SIZE), color = new Float32Array(SIZE * SIZE * 3), grain = new Float32Array(SIZE * SIZE), middle = new Uint8Array(SIZE * SIZE * 4);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const x = i / SIZE, y = j / SIZE, u = x * N + (noise(x, y, 40) - 0.5) * 0.22, v = y * N + (noise(y, x, 40) - 0.5) * 0.22; let first = 9, second = 9, id = 0, mx = 0, my = 0;
    for (let b = Math.floor(v) - 2; b <= Math.floor(v) + 2; b++) for (let a = Math.floor(u) - 2; a <= Math.floor(u) + 2; a++) {
      const c = ((a % N) + N) % N, r = ((b % N) + N) % N, dx = a + 0.5 + (at(c, r) - 0.5) * 0.62 - u, dy = b + 0.5 + (at(c + 40, r) - 0.5) * 0.62 - v, d = Math.hypot(dx, dy);
      if (d < first) { second = first; first = d; id = c + r * N; mx = dx; my = dy; } else if (d < second) second = d;
    }
    const k = j * SIZE + i, gap = second - first, stone = step(0.05, 0.17, gap), dome = step(0.03, 0.5, gap), fine = noise(x, y, 128), spots = noise(y, x, 64), tone = STONES[Math.floor(at(id & 255, 90 + (id >> 8)) * STONES.length) % STONES.length], shade = 0.92 + at(id & 255, 120) * 0.15;
    middle.set([128 + mx * 80, 128 + my * 80, at(id & 255, 180) * 255, 255], k * 4);
    const moss = step(0.52, 0.72, noise(x, y, 6)), joint = [112 - 22 * moss, 104 + 10 * moss, 80 - 18 * moss];
    height[k] = dome * 1.0 + stone * 0.25 + fine * 0.09 + at(id & 255, 150) * stone * 0.12; grain[k] = noise(x, y, 24) * 0.55 + spots * 0.45;
    for (let c = 0; c < 3; c++) color[k * 3 + c] = joint[c] * (0.8 + fine * 0.4) * (1 - stone) + tone[c] * shade * (0.9 + fine * 0.13 + spots * 0.09) * (0.8 + 0.2 * dome) * stone;
  }
  // Which way and how far the middle of the stone lies, and a number of its own: a paving ends with whole stones.
  middles = new THREE.DataTexture(middle, SIZE, SIZE); middles.wrapS = middles.wrapT = THREE.RepeatWrapping; middles.needsUpdate = true;
  return paint(height, color, grain, 0.85);
}
/** Trodden earth: sandy where feet have worn it, darker in the damp places, with small stones pressed in. */
function makeDirt() {
  const { at, noise } = grains(733), N = 26, height = new Float32Array(SIZE * SIZE), color = new Float32Array(SIZE * SIZE * 3), grain = new Float32Array(SIZE * SIZE);
  for (let j = 0; j < SIZE; j++) for (let i = 0; i < SIZE; i++) {
    const x = i / SIZE, y = j / SIZE, k = j * SIZE + i, broad = noise(x, y, 5) * 0.6 + noise(y, x, 11) * 0.4, mid = noise(x, y, 32), fine = noise(y, x, 128);
    // Every third place holds a pebble.
    const u = x * N, v = y * N; let pebble = 0, tint = 0; for (let b = Math.floor(v) - 1; b <= Math.floor(v) + 1; b++) for (let a = Math.floor(u) - 1; a <= Math.floor(u) + 1; a++) {
      const c = ((a % N) + N) % N, r = ((b % N) + N) % N; if (at(c, r + 60) > 0.3) continue; const size = 0.12 + at(c + 30, r) * 0.17, d = Math.hypot(a + 0.2 + at(c, r) * 0.6 - u, (b + 0.2 + at(c, r + 30) * 0.6 - v) * 1.25), q = step(size, size * 0.55, d); if (q > pebble) { pebble = q; tint = at(c + 60, r); }
    }
    const wet = step(0.42, 0.7, broad), base = [172 - 30 * wet, 142 - 29 * wet, 104 - 23 * wet], stone = [170 + tint * 34, 158 + tint * 30, 136 + tint * 28];
    height[k] = mid * 0.32 + fine * 0.2 + pebble * 0.7; grain[k] = noise(x, y, 20) * 0.5 + mid * 0.3 + fine * 0.2;
    for (let c = 0; c < 3; c++) color[k * 3 + c] = (base[c] * (1 - pebble) + stone[c] * pebble) * (0.86 + mid * 0.16 + fine * 0.13);
  }
  return paint(height, color, grain, 1.05);
}

let surface: THREE.MeshLambertMaterial | null = null, kerbs: THREE.MeshLambertMaterial | null = null;
/** The road blends into the grass at its open sides. Two ruts run on through straight squares and fade where roads meet. */
function material() {
  if (surface) return surface; cobbles ??= makeCobbles(); dirt ??= makeDirt();
  const m = duskify(new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }), { road: true }), base = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => {
    base.call(m, s, r); s.uniforms.uCobble = { value: cobbles }; s.uniforms.uDirt = { value: dirt }; s.uniforms.uMiddle = { value: middles }; s.uniforms.uWet = U.uWet;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aSpot; attribute vec4 aOpen; attribute vec4 aSeam; varying vec3 vSpot; varying vec4 vOpen; varying vec4 vSeam;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = aSpot; vOpen = aOpen; vSeam = aSeam;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D uCobble, uDirt, uMiddle; ${/uniform float uWet/.test(s.fragmentShader) ? '' : 'uniform float uWet;'} varying vec3 vSpot; varying vec4 vOpen; varying vec4 vSeam;
      // Metres to the end of the road from a place in the square. The middle of the road reaches farther than its sides.
      float toEnd(vec2 p, vec4 ends) { vec2 bow = 0.22 * p.yx * p.yx; vec4 d = vec4(${HALF.toFixed(1)} - p.x - bow.x, ${HALF.toFixed(1)} + p.x - bow.x, ${HALF.toFixed(1)} - p.y - bow.y, ${HALF.toFixed(1)} + p.y - bow.y) + (1.0 - ends) * 9.0; return min(min(d.x, d.y), min(d.z, d.w)); }
      float toSeam(vec2 p) { vec4 d = vec4(${HALF.toFixed(1)} - p.x, ${HALF.toFixed(1)} + p.x, ${HALF.toFixed(1)} - p.y, ${HALF.toFixed(1)} + p.y) + (1.0 - vSeam) * 9.0; return min(min(d.x, d.y), min(d.z, d.w)); }`).replace('#include <color_fragment>', `
      vec2 tuv = vW.xz / ${SPAN.toFixed(1)}; vec4 earth = texture2D(uDirt, tuv), stones = texture2D(uCobble, tuv);
      // Metres to the grass, with rounded outer corners. Sides that go on as a road do not count.
      float R = 0.9; vec2 side = vec2(vSpot.x > 0.0 ? vOpen.x : vOpen.y, vSpot.z > 0.0 ? vOpen.z : vOpen.w), room = mix(vec2(9.0), ${HALF.toFixed(1)} - abs(vSpot.xz), side);
      float inside = room.x < R && room.y < R ? R - length(R - room) : min(room.x, room.y);
      // How much this place belongs to a way along x and along z.
      vec2 arm = vec2(1.0 - (vSpot.x > 0.0 ? vOpen.x : vOpen.y), 1.0 - (vSpot.z > 0.0 ? vOpen.z : vOpen.w)), through = vec2((1.0 - vOpen.x) * (1.0 - vOpen.y) * vOpen.z * vOpen.w, (1.0 - vOpen.z) * (1.0 - vOpen.w) * vOpen.x * vOpen.y);
      vec2 along = max(through, arm * smoothstep(0.7, 2.0, abs(vSpot.xz)));
      vec2 off = abs(abs(vSpot.zx) - 0.82) + (earth.a - 0.5) * 0.35, rut = (1.0 - smoothstep(0.12, 0.42, off)) * along; float worn = max(rut.x, rut.y);
      // The side across from the only neighbour is an end, a lonely square ends all round.
      float count = dot(vOpen, vec4(1.0)); vec4 ends = count > 3.5 ? vec4(1.0) : count > 2.5 ? vOpen * (1.0 - vOpen.yxwz) : vec4(0.0);
      float drift = texture2D(uDirt, tuv * 1.9 + 0.37).a * 0.5 + texture2D(uDirt, tuv * 0.55 + 0.11).a * 0.5, end = toEnd(vSpot.xz, ends) + (drift - 0.5) * 2.6 - 0.25;
      vec3 mid = texture2D(uMiddle, tuv).rgb; vec2 spot = vSpot.xz + (mid.rg * 255.0 - 128.0) / 80.0 * ${(SPAN / 14).toFixed(4)};
      // Towards an end whole stones are missing. A road of earth only comes up to the paving: every stone that has its middle on the paved side lies there whole.
      float kept = vSpot.y > 0.5 ? step((count > 3.5 ? 0.35 : 0.55) + mid.b * (count > 3.5 ? 0.9 : 1.9), toEnd(spot, ends)) * step(0.0, toSeam(spot)) : 1.0 - step(0.0, toSeam(spot));
      float ragged = min(inside + (earth.a - 0.5) * 0.62, end);
      vec3 soil = earth.rgb * (1.0 - 0.40 * worn) * mix(0.80, 1.0, smoothstep(0.15, 0.75, ragged));
      vec3 sett = stones.rgb * (1.0 + 0.07 * worn) * mix(0.66, 1.0, smoothstep(0.28, 0.72, inside));
      // Earth creeps over the ends of the paving.
      float bare = smoothstep(0.10, 0.34, inside + (stones.a - 0.5) * 0.3);
      diffuseColor.rgb = mix(soil, mix(earth.rgb * 0.62, sett, bare), kept) * mix(1.0, 0.70, uWet);
      diffuseColor.a = mix(smoothstep(0.02, 0.40, ragged), smoothstep(0.02, 0.16, inside + (stones.a - 0.5) * 0.34), kept);`);
  };
  m.customProgramCacheKey = () => `${key}road`; return (surface = m);
}

/** The whole network as one surface that follows the ground, and stones along the sides of the paving. `all` has the squares under houses too: a road leads up to a door and does not end before it. */
export function roadMesh(cells: readonly Square[], flat = false, all: readonly Square[] = cells): THREE.Group {
  const has = new Map(all.map((q) => [`${q.x},${q.z}`, q])), on = (x: number, z: number) => has.has(`${x},${z}`), y = (x: number, z: number) => (flat ? 0 : standY(x, z)), N = 6;
  const pos: number[] = [], normal: number[] = [], spot: number[] = [], open: number[] = [], seam: number[] = [], index: number[] = [], stone = new Geo(95), out = new THREE.Group();
  for (const q of cells) {
    const sides = [on(q.x + G, q.z), on(q.x - G, q.z), on(q.x, q.z + G), on(q.x, q.z - G)].map((v) => (v ? 0 : 1)), first = pos.length / 3, count = sides[0] + sides[1] + sides[2] + sides[3],
      seams = [[G, 0], [-G, 0], [0, G], [0, -G]].map(([i, j]) => ((has.get(`${q.x + i},${q.z + j}`)?.paved ?? q.paved) === q.paved ? 0 : 1));
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const lx = (i / N - 0.5) * G, lz = (j / N - 0.5) * G, x = q.x + lx, z = q.z + lz, nx = y(x - 0.4, z) - y(x + 0.4, z), nz = y(x, z - 0.4) - y(x, z + 0.4), l = Math.hypot(nx, 0.8, nz);
      pos.push(x, y(x, z) + 0.07, z); normal.push(nx / l, 0.8 / l, nz / l); spot.push(lx, q.paved ? 1 : 0, lz); open.push(...sides); seam.push(...seams);
      if (i < N && j < N) { const a = first + j * (N + 1) + i, b = a + N + 1; index.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    if (!q.paved) continue;
    const roll = rng(Math.abs(Math.round(q.x * 31 + q.z * 17)) + 5);
    if (count === 4) continue;
    sides.forEach((free, k) => {
      // A road that just ends stays open at its end.
      if (!free || (count === 3 && !sides[k ^ 1])) return;
      const [ox, oz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][k], n = 6, from = -HALF + (sides[k < 2 ? 3 : 1] ? 0.32 : 0), to = HALF - (sides[k < 2 ? 2 : 0] ? 0.32 : 0);
      for (let i = 0; i < n; i++) {
        const long = (to - from) / n, u = from + (i + 0.5) * long, x = q.x + ox * (HALF - 0.17) + (ox ? 0 : u), z = q.z + oz * (HALF - 0.17) + (oz ? 0 : u), high = 0.24 + roll() * 0.05, tone = ['#9d9b98', '#a8a39a', '#949699', '#a29c92', '#8f9196'][Math.floor(roll() * 5)];
        // The kerb gives out before the paving does.
        const loose = ox ? [2, 3] : [0, 1]; if (loose.some((e) => count === 3 && sides[e] && !sides[e ^ 1] && HALF - (e & 1 ? -u : u) < 1.3 + roll() * 1.2)) continue;
        // Here and there the grass has swallowed one.
        if (roll() < 0.2) continue;
        stone.box(ox ? 0.27 + roll() * 0.05 : long - 0.05, high, ox ? long - 0.05 : 0.27 + roll() * 0.05, tone, x, y(x, z) - 0.02 + roll() * 0.035, z, [(roll() - 0.5) * 0.05, (roll() - 0.5) * 0.16, (roll() - 0.5) * 0.05], 0.09);
      }
    });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); g.setAttribute('aSpot', new THREE.Float32BufferAttribute(spot, 3)); g.setAttribute('aOpen', new THREE.Float32BufferAttribute(open, 4)); g.setAttribute('aSeam', new THREE.Float32BufferAttribute(seam, 4)); g.setIndex(index);
  const top = new THREE.Mesh(g, material()); top.receiveShadow = true; top.renderOrder = -1; out.add(top);
  if (stone.tris) { const m = new THREE.Mesh(stone.build(), (kerbs ??= duskify(new THREE.MeshLambertMaterial({ vertexColors: true })))); m.receiveShadow = m.castShadow = true; out.add(m); }
  return out;
}
export function dropRoads(g: THREE.Group) { for (const m of g.children as THREE.Mesh[]) m.geometry.dispose(); }
