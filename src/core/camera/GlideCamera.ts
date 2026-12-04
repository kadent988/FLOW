/**
 * The camera of the new movement (log entry 112, proposals): it glides along with you, always, like a weight on
 * a soft spring that also feels how fast you go. You stay near the middle, it looks a little way ahead, and it
 * has no edge where it starts or stops. Pure.
 */
export const GLIDE = {
  /** How stiff the spring is (per second). */
  pull: 5.5,
  /** How much of your own speed it takes along at once. */
  along: 0.88,
  /** Looks this many seconds ahead of you. */
  ahead: 0.1,
  /** Seconds over which your speed is measured. */
  measure: 0.08,
};

export class GlideCamera {
  vx = 0;
  vy = 0;
  private lastX = NaN;
  private lastY = NaN;
  /** Your smoothed speed. */
  private sx = 0;
  private sy = 0;

  reset(): void {
    this.vx = this.vy = this.sx = this.sy = 0;
    this.lastX = this.lastY = NaN;
  }

  /** Follow (x, y) from (camX, camY); returns the new camera position. `fastest`: anything quicker is a jump, not a movement. */
  step(dt: number, camX: number, camY: number, x: number, y: number, fastest = Infinity): [number, number] {
    if (!(dt > 0)) return [camX, camY];
    let mx = (x - this.lastX) / dt;
    let my = (y - this.lastY) / dt;
    if (!(Math.hypot(mx, my) < fastest)) {
      mx = this.sx;
      my = this.sy;
    }
    this.lastX = x;
    this.lastY = y;
    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / steps;
    const measure = 1 - Math.exp(-h / GLIDE.measure);
    const w = GLIDE.pull;
    for (let i = 1; i <= steps; i++) {
      this.sx += (mx - this.sx) * measure;
      this.sy += (my - this.sy) * measure;
      // Where you are part-way through this frame, and a little ahead.
      const back = dt - i * h;
      const tx = x - mx * back + this.sx * GLIDE.ahead;
      const ty = y - my * back + this.sy * GLIDE.ahead;
      this.vx += (w * w * (tx - camX) + 2 * w * (this.sx * GLIDE.along - this.vx)) * h;
      this.vy += (w * w * (ty - camY) + 2 * w * (this.sy * GLIDE.along - this.vy)) * h;
      camX += this.vx * h;
      camY += this.vy * h;
    }
    return [camX, camY];
  }
}
