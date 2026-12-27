import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { Reach } from '../client/src/world/reach.ts';

test('the light skips whatever throws its shadow past the picture, and nothing whose shadow is seen', () => {
  const eye = new THREE.PerspectiveCamera(30, 16 / 9, 3, 1500); eye.position.set(0, 80, 60); eye.lookAt(0, 1, 0); eye.updateMatrixWorld();
  const way = new THREE.Vector3(165, -160, -93).normalize(), reach = new Reach(), view = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse));
  reach.aim(eye, way, 0);
  let kept = 0, left = 0;
  for (let x = -150; x <= 150; x += 10) for (let z = -150; z <= 150; z += 10) for (const y of [1, 6, 14]) {
    const ball = new THREE.Sphere(new THREE.Vector3(x, y, z), 2), shown = reach.shown(ball); if (shown) kept++; else left++;
    // Walk with the light: if any point of the way down lies in the picture, the caster has to be drawn.
    for (let t = 0; t < 30; t += 0.5) { const p = ball.center.clone().addScaledVector(way, t); if (p.y < -5) break; if (view.containsPoint(p)) { assert.ok(shown, `${x},${y},${z}`); break; } }
  }
  assert.ok(left > kept, `${left} left out, ${kept} drawn`);
});
