import * as THREE from 'three';

// Exact integer keys for the usual range, with a fallback for unusually large models.
// Three 17-bit coordinates fit in the integer precision of a JS number.
function key3(x: number, y: number, z: number) {
  if (Math.abs(x) >= 65536 || Math.abs(y) >= 65536 || Math.abs(z) >= 65536) return `${x},${y},${z}`;
  return (x * 131072 + y) * 131072 + z;
}

/**
 * The same shape with fewer faces: corners closer to each other than about `cell` metres become one, and faces that lose their
 * area go. For shadows, for silhouettes behind trees, and for whoever is so far away that nobody could see the difference.
 * Works on geometry without an index, which is what `Geo` builds.
 * Pass an empty outline to build both the coloured mesh and its indexed silhouette in one pass.
 */
export function coarse(g: THREE.BufferGeometry, cell: number, silhouette = false, outline?: THREE.BufferGeometry): THREE.BufferGeometry {
  if (g.index) { outline?.copy(g); return g.clone(); }
  const p = g.attributes.position, n = p.count, of = new Int32Array(n), heap = new Map<string | number, number>(), sum: number[] = [];
  for (let i = 0; i < n; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), key = key3(Math.round(x / cell), Math.round(y / cell), Math.round(z / cell)); let k = heap.get(key); if (k === undefined) { k = sum.length; heap.set(key, k); sum.push(0, 0, 0, 0); }
    of[i] = k; sum[k] += x; sum[k + 1] += y; sum[k + 2] += z; sum[k + 3]++;
  }
  // Two sides of a thin thing may fall into one: a face that is there already is not drawn twice.
  const keep: number[] = [], had = new Set<string | number>(); for (let i = 0; i < n; i += 3) { const a = of[i], b = of[i + 1], c = of[i + 2]; if (a === b || b === c || a === c) continue; const m = Math.min(a, b, c), id = m === a ? key3(a, b, c) : m === b ? key3(b, c, a) : key3(c, a, b); if (!had.has(id)) { had.add(id); keep.push(i, i + 1, i + 2); } }
  // A leg thinner than a cell falls into nothing: it gets smaller cells rather than its whole fine shape.
  if (!keep.length) { if (cell > 0.01) return coarse(g, cell / 2, silhouette, outline); outline?.copy(g); return g.clone(); }
  const out = new THREE.BufferGeometry();
  // The packed outline and its depth pass only read positions. Reuse each
  // cell centre across faces, preserving their order and winding exactly.
  if (silhouette || outline) {
    const shape = outline ?? out;
    const positions = new Float32Array(sum.length / 4 * 3);
    for (let i = 0, j = 0; i < sum.length; i += 4) {
      for (let k = 0; k < 3; k++) positions[j++] = sum[i + k] / sum[i + 3];
    }
    shape.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    shape.setIndex(keep.map(i => of[i] / 4));
    if (silhouette) return shape;
  }
  for (const [name, a] of Object.entries(g.attributes)) { const s = a.itemSize, from = a.array, to = new (from.constructor as new (n: number) => typeof from)(keep.length * s); keep.forEach((v, i) => { for (let q = 0; q < s; q++) to[i * s + q] = name === 'position' ? sum[of[v] + q] / sum[of[v] + 3] : from[v * s + q]; }); out.setAttribute(name, new THREE.BufferAttribute(to, s, a.normalized)); }
  return out;
}
