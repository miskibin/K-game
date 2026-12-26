import * as THREE from 'three';

/**
 * Stationary scenery in world coordinates. A sphere around a whole batch can reach
 * well into the camera or shadow frustum even when every instance is outside.
 * Keep the original batch and instance indices (felling, stumps, construction).
 */
export function boundScenery(mesh: THREE.InstancedMesh, alternate?: THREE.BufferGeometry | null, wind = 0) {
  mesh.matrixAutoUpdate = false;
  mesh.computeBoundingSphere();
  const bounds = new THREE.Box3(), local = new THREE.Box3(), matrix = new THREE.Matrix4();
  for (const g of [mesh.geometry, alternate]) {
    if (!g) continue;
    if (!g.boundingBox) g.computeBoundingBox();
    local.union(g.boundingBox!);
  }
  local.expandByScalar(wind);
  // A tree can tip in any direction around the origin of its trunk.
  const radius = local.max.clone().max(local.min.clone().negate()).length();
  // A sparse grove can straddle the view without a single tree inside it.
  const trees: THREE.Sphere[] = [];
  const box = new THREE.Box3();
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    if (alternate) {
      const r = radius * matrix.getMaxScaleOnAxis();
      trees.push(new THREE.Sphere(new THREE.Vector3().setFromMatrixPosition(matrix), r));
      box.min.setFromMatrixPosition(matrix).addScalar(-r);
      box.max.setFromMatrixPosition(matrix).addScalar(r);
    } else box.copy(local).applyMatrix4(matrix);
    bounds.union(box);
  }
  mesh.intersectsFrustum = (frustum) => {
    if (!frustum.intersectsBox(bounds)) return false;
    if (!trees.length) return true;
    for (const tree of trees) if (frustum.intersectsSphere(tree)) return true;
    return false;
  };
}
