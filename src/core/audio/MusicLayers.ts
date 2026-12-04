/**
 * ORIGIN 0.8, music driven by group size (owner-decided: the number of duplicates changes the music, in
 * stages). Pure rules, no audio, so they can be tested. The thresholds and timings are proposals.
 *
 * Layer 0 is the drone alone (no duplicates). Each threshold reached adds one layer: 1 duplicate the
 * wandering notes, 5 a low pulse, 15 a shimmer, 30 a warm pad, 50 a bell melody.
 */

/** Duplicates needed for layers 1..5. */
export const LAYER_AT: readonly number[] = [1, 5, 15, 30, 50];
export const MAX_LAYERS = LAYER_AT.length;

/** How many layers this many duplicates earns (0..MAX_LAYERS). */
export function layersFor(duplicates: number): number {
  let n = 0;
  for (const at of LAYER_AT) if (duplicates >= at) n++;
  return n;
}

/**
 * Smooths the layer count so the music does not flicker as cells die, wander off and rejoin: a layer
 * comes in at once, but goes only once the group has stayed below it for `holdDown` seconds, and then
 * one layer at a time.
 */
export class LayerGate {
  value: number;
  private below = 0;

  constructor(
    start = 0,
    readonly holdDown = 3,
  ) {
    this.value = start;
  }

  step(target: number, dt: number): number {
    if (target >= this.value) {
      this.value = target;
      this.below = 0;
      return this.value;
    }
    this.below += dt;
    if (this.below >= this.holdDown) {
      this.value--;
      // The next layer down waits its own (shorter) while, so a big loss thins the music gradually.
      this.below = this.holdDown * 0.5;
    }
    return this.value;
  }
}
