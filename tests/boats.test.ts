import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Box3, InstancedMesh, Matrix4, Vector3 } from 'three';
import { sunkenCity } from '../client/src/world/sunken.ts';
import { bank, useMap } from '../shared/map.ts';

test('both boats swing clear of the ruins, floating lights and outer duck runs', () => {
  useMap('bells');
  const city = sunkenCity(), lights = city.root.children.find(child => child instanceof InstancedMesh);
  assert.ok(lights instanceof InstancedMesh);
  const boats = ['lateen','skiff'].map(name => city.root.getObjectByName(name)!);
  const bounds = new Box3(), light = new Vector3(), pose = new Matrix4();
  for (let t = 0; t <= 72; t += .5) {
    city.update(t, .5);
    city.root.updateMatrixWorld(true);
    for (const boat of boats) {
      bounds.setFromObject(boat, true);
      // The cloister ends to the west or north of these limits, including fallen masonry.
      assert.ok(bounds.min.z > 18 || bounds.min.x > 17);
      assert.ok(bounds.min.y < -1.25 && bounds.max.y > -1.25);
      for (const x of [bounds.min.x,bounds.max.x]) for (const z of [bounds.min.z,bounds.max.z]) {
        assert.ok(Math.hypot(x,z) < 38 && bank({x,z}) < -2);
      }
      for (let i=0; i<lights.count; i++) {
        lights.getMatrixAt(i,pose);
        light.setFromMatrixPosition(pose).applyMatrix4(lights.matrixWorld);
        assert.ok(bounds.distanceToPoint(light) > 1);
      }
    }
  }
});
