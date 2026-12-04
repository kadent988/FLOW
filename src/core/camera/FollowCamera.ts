/**
 * The "still until near the edge" camera, made smooth (owner 2026-12-04, log entry 111). Near the middle
 * it rests; further out it is drawn along more and more, in every direction alike (an ellipse, not a box),
 * and it has a little mass of its own, so it never starts, stops or turns with a jolt. Pure.
 */
export const FOLLOW = {
  /** Where it starts to be drawn along and where it follows at full rate (1 = the edge zone's border). */
  from: 0.3,
  full: 1.2,
  /** Seconds the camera's own speed takes to settle. */
  mass: 0.05,
};

export class FollowCamera {
  vx = 0;
  vy = 0;

  reset(): void {
    this.vx = this.vy = 0;
  }

  /**
   * Follow (x, y) from (camX, camY); returns the new camera position. `halfW`/`halfH`: half the view in
   * world pixels. `edgeZone`: the outer share of it that counts as the edge. `rate`: catch-up per second.
   */
  step(dt: number, camX: number, camY: number, x: number, y: number, halfW: number, halfH: number, edgeZone: number, rate: number): [number, number] {
    const hx = Math.max(1, halfW * (1 - edgeZone));
    const hy = Math.max(1, halfH * (1 - edgeZone));
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    const settle = 1 - Math.exp(-h / FOLLOW.mass);
    for (let i = 0; i < steps; i++) {
      const dx = x - camX;
      const dy = y - camY;
      const u = Math.min(1, Math.max(0, (Math.hypot(dx / hx, dy / hy) - FOLLOW.from) / (FOLLOW.full - FOLLOW.from)));
      const pull = rate * u * u * (3 - 2 * u);
      this.vx += (dx * pull - this.vx) * settle;
      this.vy += (dy * pull - this.vy) * settle;
      camX += this.vx * h;
      camY += this.vy * h;
    }
    return [camX, camY];
  }
}
