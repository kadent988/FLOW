/**
 * Keeps the frame rate up by lowering the canvas resolution when frames are being dropped, and raising
 * it again when there is room. Pure (no DOM), so it can be tested.
 *
 * It watches the time between frames in short windows. The screen's refresh interval is taken as the
 * shortest typical frame seen (between 240 Hz and 60 Hz). If the middle frame time of a window is
 * clearly longer than that, frames are being dropped: one step down. After several smooth windows it
 * tries one step up; a level that turned out too slow is not tried again for a while.
 */
export const RESOLUTION_STEPS: readonly number[] = [1, 0.85, 0.72, 0.6, 0.5];
/** Frames a second that count as smooth whatever the screen's refresh rate (a proposal). */
export const SMOOTH_FPS = 70;

export class ResolutionGovernor {
  level = 0;
  private samples: number[] = [];
  private windowTime = 0;
  private smooth = 0;
  private skip = 1;
  private bestInterval = 1 / 60;
  /** Time until each level may be tried again. */
  private blocked: number[] = RESOLUTION_STEPS.map(() => 0);
  private lastUp = -1;

  constructor(private windowSeconds = 1.2) {}

  get scale(): number {
    return RESOLUTION_STEPS[this.level] as number;
  }

  /** Forget the measurements (after a stage change, a resize or a pause). */
  reset(): void {
    this.samples = [];
    this.windowTime = 0;
    this.smooth = 0;
    this.skip = 1;
  }

  /** Feed one frame's interval (seconds). Returns the new scale when it changes, otherwise null. */
  frame(dt: number): number | null {
    for (let i = 0; i < this.blocked.length; i++) this.blocked[i] = Math.max(0, (this.blocked[i] as number) - dt);
    if (dt <= 0 || dt > 0.5) return null;
    this.samples.push(dt);
    this.windowTime += dt;
    if (this.windowTime < this.windowSeconds) return null;
    const sorted = this.samples.sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1] as number;
    const fast = sorted[Math.floor(sorted.length * 0.1)] as number;
    this.samples = [];
    this.windowTime = 0;
    if (this.skip > 0) {
      this.skip--;
      return null;
    }
    // The refresh interval: the quickest the screen has shown frames, between 240 Hz and 60 Hz.
    this.bestInterval = Math.max(1 / 240, Math.min(1 / 60, Math.min(this.bestInterval * 1.02, fast)));
    // On a fast screen (120 Hz and up) a game running at 70+ frames a second is smooth enough: keep the
    // resolution rather than blur the picture chasing every refresh (owner 2026-12-04: 80 fps at 50%).
    const dropping = median > Math.max(this.bestInterval * 1.3, 1 / SMOOTH_FPS);
    if (dropping) {
      this.smooth = 0;
      if (this.level === this.lastUp) this.blocked[this.level] = 30;
      this.lastUp = -1;
      if (this.level < RESOLUTION_STEPS.length - 1) return this.change(this.level + 1);
      return null;
    }
    this.lastUp = -1;
    this.smooth++;
    if (this.smooth >= 5 && this.level > 0 && (this.blocked[this.level - 1] as number) <= 0) {
      const next = this.change(this.level - 1);
      this.lastUp = this.level;
      return next;
    }
    return null;
  }

  private change(level: number): number {
    this.level = level;
    this.smooth = 0;
    this.skip = 1;
    return this.scale;
  }
}
