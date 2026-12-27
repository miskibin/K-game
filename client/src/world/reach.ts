import * as THREE from 'three';

/** Nothing that throws a shadow on dry land stands lower than this. */
const FLOOR = -5;

/**
 * The box of light covers much more land than the picture. This one also leaves out whatever throws its shadow past the picture:
 * a ball around the caster is dragged along the light down to the ground, and the whole of that way has to miss the view.
 */
export class Reach extends THREE.Frustum {
  private view = new THREE.Frustum(); private way = new THREE.Vector3(); private margin = 0; private ball = new THREE.Sphere(); private m = new THREE.Matrix4();
  /** `way` is where the light goes; `margin` leaves room for the view to move until shadows are drawn again. */
  aim(camera: THREE.Camera, way: THREE.Vector3, margin: number) {
    this.view.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.way.copy(way).normalize(); this.margin = margin;
  }
  /** Can the shadow of this ball be seen? */
  shown(ball: THREE.Sphere) {
    const { center: c, radius } = ball, r = radius + this.margin, long = this.way.y < -0.01 ? Math.max(0, (c.y + radius - FLOOR) / -this.way.y) : 1e4;
    for (const { normal: n, constant } of this.view.planes) {
      const near = n.x * c.x + n.y * c.y + n.z * c.z + constant;
      if (near < -r && near + long * (n.x * this.way.x + n.y * this.way.y + n.z * this.way.z) < -r) return false;
    }
    return true;
  }
  override intersectsSphere(ball: THREE.Sphere) { return super.intersectsSphere(ball) && this.shown(ball); }
  override intersectsBox(box: THREE.Box3) { return super.intersectsBox(box) && this.shown(box.getBoundingSphere(this.ball)); }
}
