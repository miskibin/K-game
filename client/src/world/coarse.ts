import * as THREE from 'three';

/**
 * The same shape with fewer faces: corners closer to each other than about `cell` metres become one, and faces that lose their
 * area go. For shadows, for silhouettes behind trees, and for whoever is so far away that nobody could see the difference.
 * Works on geometry without an index, which is what `Geo` builds.
 */
export function coarse(g: THREE.BufferGeometry, cell: number): THREE.BufferGeometry {
  if (g.index) return g.clone(); const p = g.attributes.position, n = p.count, of = new Int32Array(n), heap = new Map<string, number>(), sum: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = `${Math.round(x / cell)},${Math.round(y / cell)},${Math.round(z / cell)}`; let k = heap.get(key); if (k === undefined) { k = sum.length; heap.set(key, k); sum.push(0, 0, 0, 0); }
    of[i] = k; sum[k] += x; sum[k + 1] += y; sum[k + 2] += z; sum[k + 3]++;
  }
  // Two sides of a thin thing may fall into one: a face that is there already is not drawn twice.
  const keep: number[] = [], had = new Set<string>(); for (let i = 0; i < n; i += 3) { const a = of[i], b = of[i + 1], c = of[i + 2]; if (a === b || b === c || a === c) continue; const m = Math.min(a, b, c), id = m === a ? `${a},${b},${c}` : m === b ? `${b},${c},${a}` : `${c},${a},${b}`; if (!had.has(id)) { had.add(id); keep.push(i, i + 1, i + 2); } }
  const out = new THREE.BufferGeometry(); if (!keep.length) return g.clone();
  for (const [name, a] of Object.entries(g.attributes)) { const s = a.itemSize, from = a.array, to = new (from.constructor as new (n: number) => typeof from)(keep.length * s); keep.forEach((v, i) => { for (let q = 0; q < s; q++) to[i * s + q] = name === 'position' ? sum[of[v] + q] / sum[of[v] + 3] : from[v * s + q]; }); out.setAttribute(name, new THREE.BufferAttribute(to, s, a.normalized)); }
  return out;
}
