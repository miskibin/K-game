import * as THREE from 'three';
import { BRIDGES, H, MAP, MOUNDS, OPEN, W, alp, bank, biomeAt, crag, mound, shelf } from '../../../shared/map.ts';
import { boundScenery } from './bounds.ts';
import { Geo, duskify, rng } from './geo.ts';
import { groundTexture } from './ground.ts';
import { treeModels } from './nature.ts';
import { cliffShader, rockFace, strata } from './strata.ts';
import { cliffTone, height } from './terrain.ts';

/** Kinds of blocks a cliff is built of: long, square and small ones, and boulders that rolled down. */
export const BLOCKS = 6;
const WIDE = [9.6, 6.6, 3.4, 7.8];
/** One block of a ledge. Its front looks along +z, its top lies at 0 and the ground of the land grows over it. The colour only says how light a face is. */
export function blockGeo(kind: number): THREE.BufferGeometry {
  const g = new Geo(700 + kind), r = rng(41 + kind * 7);
  if (kind >= 4) { g.lump(1, '#ffffff', 0, 0.35, 0, 0.24, 1, 0.78, 0.16); if (kind === 5) g.lump(0.55, '#ffffff', 1.05, 0.12, 0.4, 0.26, 1, 0.75, 0.16); return g.ground(0.72, 0.8).build(); }
  const w = WIDE[kind] / 2, d = [3.6, 3.8, 2.8, 3.4][kind] / 2, h = 4.6, n = [5, 4, 3, 4][kind];
  // Ends that lie back make a row of blocks look worn and round.
  // The outline: straight at the back, where it stands in the hill, and broken in front.
  const rim: [number, number][] = [[-w * 0.9, -d]]; rim.push([-w, -d * (0.1 + r() * 0.3)]); for (let i = 0; i <= n; i++) { const t = (i / n) * 2 - 1; rim.push([t * w * 0.86 + (r() - 0.5) * 0.9, d * (1.02 - t * t * 0.34 + (r() - 0.5) * 0.34)]); } rim.push([w, -d * (0.1 + r() * 0.3)], [w * 0.9, -d]);
  const N = rim.length, tone = rim.map(() => 0.86 + r() * 0.26), at = (y: number, k: number, wob: number) => rim.map(([x, z]) => [x * k + (r() - 0.5) * wob, y + (r() - 0.5) * wob * 0.7, z * (z > 0 ? k : 1) + (z > 0 ? (r() - 0.5) * wob : 0)]);
  // Two beds with a crack between them, a chipped edge, and the top.
  const cut = -1.35 - r() * 0.9, rows = [at(-h, 1.08, 0.2), at(cut - 0.14, 1.03, 0.24), at(cut, 0.97, 0.1), at(cut + 0.12, 0.99, 0.2), at(-0.42, 0.96, 0.24), at(0, 0.84, 0.16)];
  for (let l = 1; l < rows.length; l++) for (let i = 0; i < N; i++) { const j = (i + 1) % N; g.quad(rows[l - 1][j], rows[l - 1][i], rows[l][i], rows[l][j], '#ffffff', tone[(i + (l > 2 ? 3 : 0)) % N] * [0, 0.86, 0.66, 0.74, 1, 1.2][l]); }
  const top = rows[rows.length - 1], mid = [0, 0.05, 0]; for (let i = 0; i < N; i++) g.tri(top[(i + 1) % N], top[i], mid, '#ffffff', 1);
  return g.build();
}
/** The rock of the cliffs, with whatever covers the ground lying on top. */
export function blockMat() {
  const mat = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })), base = mat.onBeforeCompile, tone = cliffTone(), land = MAP;
  mat.onBeforeCompile = (s, q) => {
    base.call(mat, s, q); s.uniforms.uStrata = strata; s.uniforms.uRock = rockFace; s.uniforms.uGround = groundTexture; s.uniforms.uCliff = { value: tone };
    s.fragmentShader = s.fragmentShader.replace('void main() {', `uniform sampler2D uGround; uniform vec4 uPaint; uniform vec3 uCliff; float cover;\n${cliffShader(land)}\nvoid main() {`)
      .replace('#include <color_fragment>', `vec3 up = inverseTransformDirection(normalize(vNormal), viewMatrix); if (up.y < -0.2) up = -up;
        vec3 soil = texture2D(uGround, (vW.xz + uPaint.zw) / uPaint.xy).rgb; float ice = smoothstep(0.15, 0.65, soil.b); vec4 rock = rockOf(vW, up, uCliff, ice);
        // Snow lies thick. Turf holds in patches and in the cracks between them, so a ledge is never one flat plate of paint.
        float patches = texture2D(uRock, vW.xz * 0.055).a, blades = texture2D(uRock, vW.xz * 0.31).a, turf = smoothstep(0.46, 0.60, patches + (blades - 0.5) * 0.45 + (0.5 - rock.w) * 0.8);
        cover = smoothstep(0.72, 0.90, up.y + (rock.w - 0.5) * 0.5) * mix(turf * 0.86, 1.0, ice) * step(0.02, soil.g); soil = mix(mix(vec3(dot(soil, vec3(0.3, 0.6, 0.1))), soil, 0.72) * (0.58 + blades * 0.5), soil, ice);
        diffuseColor.rgb = mix(rock.rgb * vColor.rgb * 1.12, soil * 1.04, cover);`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = chipped(normal, -vViewPosition, 0.9 * (1.0 - cover));');
  };
  mat.customProgramCacheKey = () => 'crags-' + land; return mat;
}
/** Blocks along every ledge, boulders below and a few small trees that found a hold. They only dress a slope nobody can climb. */
export function buildCrags(): THREE.Group {
  const group = new THREE.Group(); group.matrixAutoUpdate = false; if (!OPEN || !MOUNDS.length) return group;
  const r = rng(271), STEP = 1.1, o = new THREE.Object3D(), taken = new Map<string, { x: number; y: number; z: number; w: number }[]>(), put = new Map<string, THREE.Matrix4[]>();
  const add = (kind: number | string, x: number, z: number) => { o.updateMatrix(); const key = `${kind},${Math.floor(x / 90)},${Math.floor(z / 90)}`; if (!put.has(key)) put.set(key, []); put.get(key)!.push(o.matrix.clone()); };
  const free = (x: number, y: number, z: number, w: number) => { const i = Math.floor(x / 6), j = Math.floor(z / 6); for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) if (taken.get(`${a},${b}`)?.some((q) => Math.abs(q.y - y) < 1.5 && Math.hypot(q.x - x, q.z - z) < (q.w + w) * 0.5)) return false; const key = `${i},${j}`; if (!taken.has(key)) taken.set(key, []); taken.get(key)!.push({ x, y, z, w }); return true; };
  for (let z0 = -H / 2; z0 < H / 2; z0 += STEP) for (let x0 = -W / 2; x0 < W / 2; x0 += STEP) {
    const p = { x: x0 + (r() - 0.5) * 0.8, z: z0 + (r() - 0.5) * 0.8 }, luck = r(), m = mound(p); if (m < 0.15 || alp(p) > 0.1 || bank(p) < 0.5 || BRIDGES.some((b) => Math.hypot(b.x - p.x, b.z - p.z) < b.len / 2 + 2)) continue;
    const e = 1.1, gx = mound({ x: p.x + e, z: p.z }) - mound({ x: p.x - e, z: p.z }), gz = mound({ x: p.x, z: p.z + e }) - mound({ x: p.x, z: p.z - e }), g = Math.hypot(gx, gz), steep = crag(p); if (g < 0.2) continue; const much = shelf(p);
    const ux = gx / g, uz = gz / g, turn = Math.atan2(-ux, -uz), here = height(p.x, p.z);
    if (steep) {
      const above = height(p.x + ux * 1.3, p.z + uz * 1.3), below = height(p.x - ux * 1.3, p.z - uz * 1.3);
      if (much > 0.45 && above - below > 1.4) {
        const kind = Math.floor(luck * 4), s = 0.62 + r() * 0.62, y = above + 0.05 + (r() - 0.5) * 0.5; if (!free(p.x, y, p.z, WIDE[kind] * s)) continue;
        o.position.set(p.x + ux * 0.35, y, p.z + uz * 0.35); o.rotation.set((r() - 0.5) * 0.12, turn + (r() - 0.5) * 0.5, (r() - 0.5) * 0.12); o.scale.set(s, 0.75 + r() * 0.45, 0.75 + r() * 0.5); add(kind, p.x, p.z); continue;
      }
      // Room on a ledge.
      if (above - below < (much > 0.45 ? 1.2 : 3) && luck > (much > 0.45 ? 0.45 : 0.93)) { const tree = luck > 0.80, s = tree ? 0.28 + r() * 0.2 : 0.35 + r() * 0.4; if (!free(p.x, here, p.z, tree ? 3 : 1.6)) continue; o.position.set(p.x, here - 0.08, p.z); o.rotation.set(0, r() * 6.28, 0); o.scale.setScalar(s); const b = biomeAt(p); if (!tree) add(4, p.x, p.z); else if (b !== 'desert' && MAP !== 'wells') add(`t${b === 'snow' ? 13 : 2}`, p.x, p.z); }
    } else if (m < 1.2 && luck > (much > 0.3 ? 0.75 : 0.97) && g > 0.7 && g < 1.7) { const s = 0.35 + r() * r() * 1.1; if (!free(p.x, here, p.z, s * 3)) continue; o.position.set(p.x, here - s * 0.16, p.z); o.rotation.set(0, r() * 6.28, 0); o.scale.setScalar(s); add(4 + Math.floor(r() * 2), p.x, p.z); }
  }
  if (MAP === 'eagles') {
    // Trail cairns on the skyline. Batch them with the talus and firs of the same chunk.
    for (const k of [-1, 1]) for (const [a,b] of [[-53,24],[-60,-20]]) {
      const x=a*k, z=b*k;
      let y=height(x,z)-.32;
      for(let i=0; i<(b>0?5:3); i++){
        const w=1.36-.21*i;
        o.position.set(x+.17*Math.sin(i),y,z);
        o.rotation.set(0,i*1.72,0);
        o.scale.set(w,.54*w,w*.84);
        add(4,x,z);
        y+=w*.55;
      }
    }
  }
  const stone = blockMat(), leaf = duskify(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { sway: 0.014 }), shapes = Array.from({ length: BLOCKS }, (_, k) => blockGeo(k));
  for (const [key, list] of put) { const kind = key.split(',')[0], tree = kind[0] === 't', mesh = new THREE.InstancedMesh(tree ? treeModels(true)[+kind.slice(1)] : shapes[+kind], tree ? leaf : stone, list.length); list.forEach((q, i) => mesh.setMatrixAt(i, q)); mesh.castShadow = mesh.receiveShadow = true; boundScenery(mesh); group.add(mesh); }
  return group;
}
