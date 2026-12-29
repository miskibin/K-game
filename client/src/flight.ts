type Pose = { x: number; y: number; z: number; yaw: number; pitch: number };
type Ground = (x: number, z: number) => number;

/** Exact integral of velocity approaching a constant target over one frame. */
class FlightAxis {
  velocity = 0;
  step(target: number, dt: number, tau: number) {
    const change = (target - this.velocity) * -Math.expm1(-dt / tau);
    this.velocity += change;
    return target * dt - change * tau;
  }
}

/** Critically damped mouse tracking. Keep yaw unwrapped through full turns. */
class LookAxis {
  target = 0;
  rate = 0;
  step(angle: number, dt: number, frequency: number) {
    const offset = angle - this.target, decay = Math.exp(-frequency * dt);
    const travel = (this.rate + frequency * offset) * dt;
    this.rate = (this.rate - frequency * travel) * decay;
    return this.target + (offset + travel) * decay;
  }
}

/** Start climbing before a ledge reaches the camera. Never pull the camera
 * down on the far side. The final clearance check also covers sharp turns. */
function clearance(p: Pose, y: number, dx: number, dz: number, framesAhead: number, ground: Ground) {
  let floor = 2.2 + Math.max(0, ground(p.x, p.z));
  const distance = Math.hypot(dx, dz);
  if (distance < 1e-6) return floor;
  const ahead = Math.min(framesAhead, 24 / distance);
  for (let i = 1; i <= 12; i++) {
    const frames = ahead * i / 12;
    const rise = 2.2 + ground(p.x + dx * frames, p.z + dz * frames) - y;
    if (rise <= 0) continue;
    // Spend the remaining climb along a smoothstep, easing in and out.
    const t = frames / (ahead + 1), prev = (frames + 1) / (ahead + 1);
    const remaining = t * t * (3 - 2 * t) / (prev * prev * (3 - 2 * prev));
    floor = Math.max(floor, y + rise * (1 - remaining));
  }
  return floor;
}

export class Flight {
  cinematic = false;
  private x = new FlightAxis(); private y = new FlightAxis(); private z = new FlightAxis();
  private yaw = new LookAxis(); private pitch = new LookAxis();
  reset(p: Pose) {
    this.x.velocity = this.y.velocity = this.z.velocity = this.yaw.rate = this.pitch.rate = 0;
    this.yaw.target = p.yaw; this.pitch.target = p.pitch;
  }
  turn(dx: number, dy: number) {
    this.yaw.target -= dx * 0.003;
    this.pitch.target = Math.max(-1.5, Math.min(1.2, this.pitch.target - dy * 0.003));
  }
  move(p: Pose, dt: number, ahead: number, side: number, up: number, speed: number, X: number, Z: number, ground: Ground) {
    if (dt <= 0) return;
    const tau = this.cinematic ? 0.28 : 0.055, frequency = this.cinematic ? 12 : 72;
    const x0 = p.x, y0 = p.y, z0 = p.z;
    // A zoomed-out gameplay camera can start beyond the usual flight bounds.
    X = Math.max(X, Math.abs(x0)); Z = Math.max(Z, Math.abs(z0));
    // Sample the changing heading along a turn, even on a slow frame.
    const count = Math.ceil(dt * 120), h = dt / count;
    for (let i = 0; i < count; i++) {
      const yaw = p.yaw, pitch = p.pitch;
      p.yaw = this.yaw.step(yaw, h, frequency);
      p.pitch = this.pitch.step(pitch, h, frequency);
      if (p.pitch < -1.5 || p.pitch > 1.2) {
        p.pitch = Math.max(-1.5, Math.min(1.2, p.pitch));
        this.pitch.rate = 0;
      }
      const s = Math.sin((yaw + p.yaw) / 2), c = Math.cos((yaw + p.yaw) / 2);
      const tilt = (pitch + p.pitch) / 2, flat = Math.cos(tilt);
      p.x += this.x.step((side * c - ahead * s * flat) * speed, h, tau);
      p.z += this.z.step((-side * s - ahead * c * flat) * speed, h, tau);
      p.y += this.y.step((up + ahead * Math.sin(tilt)) * speed, h, tau);
    }
    if (Math.abs(p.x) > X) { p.x = Math.sign(p.x) * X; this.x.velocity = 0; }
    if (Math.abs(p.z) > Z) { p.z = Math.sign(p.z) * Z; this.z.velocity = 0; }
    const lookAhead = ahead || side ? 0.45 : tau;
    const floor = clearance(p, y0, p.x - x0, p.z - z0, lookAhead / dt, ground);
    if (p.y < floor) { p.y = floor; this.y.velocity = Math.max(0, this.y.velocity); }
    if (p.y > 320) { p.y = 320; this.y.velocity = 0; }
  }
}
