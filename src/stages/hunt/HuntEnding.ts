/**
 * The end of HUNT (a PROPOSAL; the design only says "a player-chosen moment and an outward zoom from
 * the ocean to the whole planet"): at the top evolution step, the player leaps out of the water and
 * clicks in mid-air. The fish hangs in the light at the top of its leap while the camera pulls far
 * out: the ocean's flat surface becomes the curve of a planet, and the planet is seen whole against
 * space. This file holds the timing, so it can be tested; the stage draws it.
 */

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/** Radius of the planet in screen units: big enough that the sea looks flat when you are in it. */
export const PLANET_UNITS = 60000;
const PULL_START = 0.8;
const PULL_TIME = 8;

export class HuntEnding {
  t = 0;

  /** endZoomFraction: the final zoom as a fraction of the zoom when the ending started. */
  constructor(private endZoomFraction: number) {}

  update(dt: number): void {
    this.t += dt;
  }

  /** Multiplier on the starting zoom: 1 at first, endZoomFraction when the pull-out has finished. */
  zoomFactor(): number {
    return Math.exp(Math.log(this.endZoomFraction) * smooth((this.t - PULL_START) / PULL_TIME));
  }

  /** The light gathering around the fish at the top of its leap, 0 to 1. */
  get glow(): number {
    return smooth(this.t / 0.8);
  }

  /** How much the planet (and space around it) has replaced the ocean scene, 0 to 1. */
  get planet(): number {
    return smooth((this.t - 3) / 3.5);
  }

  /** The closing text, after the planet is in view. */
  get textAlpha(): number {
    return smooth((this.t - PULL_START - PULL_TIME - 0.5) / 1.5);
  }
}
