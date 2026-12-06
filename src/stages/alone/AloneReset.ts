/**
 * ALONE's hold-to-reset (owner, 2026-12-05, entry 124): hold the left button and a little effect gathers
 * round you; keep holding and the view zooms out and out until everything you drew is one pixel in the
 * middle, and that pixel becomes your new cursor. Pure timing (no DOM). Every time here is a proposal.
 */

/** Held at least this long, a press is a hold (shorter is a click). */
export const HOLD_START = 0.3;
/** Then the effect gathers for this long; let go before it ends and nothing happens. */
export const CHARGE = 1.1;
/** At the end of the zoom, the drawing waits as one pixel this long. */
export const DOT_HOLD = 0.7;
/** Then it grows into the cursor over this long. */
export const GROW = 0.9;
/** The cursor made of your old drawing is this big on screen (CSS pixels, its longer side). */
export const CURSOR_SIZE = 26;

/** Seconds the zoom takes to shrink the view by `factor` (bigger drawings take a little longer). */
export function zoomSeconds(factor: number): number {
  return 2.4 + 0.45 * Math.log10(Math.max(1, factor));
}

const smooth = (t: number): number => {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
};

/**
 * The zoom at time `t` of `seconds`, from z0 to z1: even in log space (each moment shrinks by the same
 * share), eased in and out, so a drawing of any size shrinks at a steady, readable pace.
 */
export function zoomAt(t: number, seconds: number, z0: number, z1: number): number {
  const k = smooth(t / seconds);
  return Math.exp(Math.log(z0) + (Math.log(z1) - Math.log(z0)) * k);
}

/** How far the camera has moved to the drawing's middle (it gets there in the first half of the zoom). */
export function centreAt(t: number, seconds: number): number {
  return smooth((t / seconds) * 2);
}

/** The zoom (pixels per unit) that makes a drawing `size` units across exactly one device pixel. */
export function onePixel(size: number, pixelRatio: number): number {
  return 1 / (Math.max(1e-6, size) * pixelRatio);
}

/** The new cursor's size (CSS pixels) `t` seconds into its growth: from one pixel, overshooting a little. */
export function cursorGrow(t: number, pixelRatio: number): number {
  const u = Math.min(1, Math.max(0, t / GROW));
  const back = 1 + 2.4 * Math.pow(u - 1, 3) + 1.4 * Math.pow(u - 1, 2);
  return 1 / pixelRatio + (CURSOR_SIZE - 1 / pixelRatio) * back;
}

/** The effect's strength 0..1 while charging (`held` seconds held in all). */
export function chargeAt(held: number): number {
  return Math.min(1, Math.max(0, (held - HOLD_START) / CHARGE));
}
