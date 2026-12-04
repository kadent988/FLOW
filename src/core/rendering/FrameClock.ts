/**
 * Even time steps for the game loop. The browser reports frames that were shown evenly with slightly
 * uneven times (a millisecond or two either way); moving the world by those makes motion shiver. Ordinary
 * jitter is averaged out, and what was rounded off is paid back over the next frames, so game time never
 * drifts from real time. A real hitch passes straight through. Pure, so it can be tested.
 */
export class FrameClock {
  private average = 0;
  /** Real time not yet given to the game. */
  private owed = 0;

  constructor(private readonly max = 0.1) {}

  /** After a pause: forget it. */
  reset(): void {
    this.average = 0;
    this.owed = 0;
  }

  /** Real seconds since the last frame -> seconds to move the game by. */
  step(raw: number): number {
    const real = Math.min(this.max, Math.max(0, raw));
    if (this.average === 0) this.average = real;
    this.owed += real;
    const ordinary = Math.abs(real - this.average) < this.average * 0.4;
    this.average += (real - this.average) * (ordinary ? 0.08 : 0.3);
    const dt = ordinary ? Math.max(0, this.average + (this.owed - this.average) * 0.12) : this.owed;
    this.owed -= dt;
    return dt;
  }
}
