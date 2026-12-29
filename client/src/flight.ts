/** Exact integral of velocity approaching a constant target over one frame. */
export class FlightAxis {
  velocity = 0;
  step(target: number, dt: number) {
    const response = -Math.expm1(-dt / 0.28);
    const change = (target - this.velocity) * response;
    this.velocity += change;
    return target * dt - change * 0.28;
  }
}

/** Critically damped mouse tracking. Keep yaw unwrapped through full turns. */
export class LookAxis {
  target: number;
  rate = 0;
  constructor(angle: number) { this.target = angle; }
  step(angle: number, dt: number) {
    const offset = angle - this.target, decay = Math.exp(-12 * dt);
    const travel = (this.rate + 12 * offset) * dt;
    this.rate = (this.rate - 12 * travel) * decay;
    return this.target + (offset + travel) * decay;
  }
}
