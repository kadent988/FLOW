/**
 * Hold the left button to skip the intro (owner 2026-12-05, log entry 118). While the intro plays (the
 * microscope and the opening), holding the left button shows a small prompt in the bottom-right corner
 * after a moment; its ring fills while the button stays down, and when it is full the intro is skipped.
 * Timing is a proposal. The timer is pure; `draw` only paints.
 */
export const INTRO_SKIP = {
  /** Seconds held before the prompt shows (a click or a short hold never shows it). */
  wait: 0.35,
  /** Further seconds held to fill the ring and skip. */
  fill: 1.8,
  /** Seconds to fade in and out. */
  fade: 0.25,
};

export class IntroSkip {
  private held = 0;
  private shown = 0;
  private time = 0;

  /** How full the ring is (0..1). */
  get progress(): number {
    return Math.min(1, Math.max(0, (this.held - INTRO_SKIP.wait) / INTRO_SKIP.fill));
  }

  /** One frame. `active`: the intro is playing; `down`: the left button is down. Returns true once, when the hold completes. */
  update(dt: number, active: boolean, down: boolean): boolean {
    this.time += dt;
    this.held = active && down ? this.held + dt : 0;
    const want = active && this.held > INTRO_SKIP.wait;
    this.shown = Math.min(1, Math.max(0, this.shown + (want ? dt : -dt) / INTRO_SKIP.fade));
    if (active && this.held >= INTRO_SKIP.wait + INTRO_SKIP.fill) {
      this.held = 0;
      return true;
    }
    return false;
  }

  /** In the bottom-right corner; `u` is the size of a screen unit. */
  draw(ctx: CanvasRenderingContext2D, width: number, height: number, u: number): void {
    if (this.shown <= 0.001) return;
    const a = this.shown * this.shown * (3 - 2 * this.shown);
    const r = 15 * u;
    const x = width - 46 * u;
    const y = height - 46 * u;
    const p = this.progress;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.lineCap = 'round';
    // The track and the filling ring.
    ctx.lineWidth = Math.max(1, 2 * u);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = Math.max(1.5, 2.6 * u);
    ctx.beginPath();
    ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
    ctx.stroke();
    // A tiny mouse with its left button down, in the middle.
    const m = r * 0.42;
    ctx.lineWidth = Math.max(1, 1.2 * u);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.beginPath();
    ctx.roundRect(x - m * 0.7, y - m, m * 1.4, m * 2, m * 0.7);
    ctx.stroke();
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.55 + 0.35 * Math.sin(this.time * 6)).toFixed(3)})`;
    ctx.beginPath();
    ctx.roundRect(x - m * 0.7, y - m, m * 0.7, m * 0.9, [m * 0.7, 0, 0, 0]);
    ctx.fill();
    // The word, quiet, to the left of the ring.
    ctx.font = `300 ${Math.round(13 * u + 3)}px "Segoe UI Light", "Segoe UI", system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    (ctx as unknown as { letterSpacing: string }).letterSpacing = `${(3 * u).toFixed(1)}px`;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.fillText('HOLD TO SKIP', x - r - 14 * u, y + 1);
    ctx.restore();
  }
}
