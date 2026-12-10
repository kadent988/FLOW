/**
 * The tree, system 1 of 3: GROWTH. Pure. Owner 2026-12-09: the tree grows slowly over many runs; one progress
 * value (0..1) drives everything the tree shows. Numbers are proposals.
 *
 * How it works: every run adds growth points (more for finishing, more for a boss); the points give the
 * progress on a long, slowing curve (quick to show at first, about 200 runs to finish). The branch and leaf
 * systems read only the progress.
 */

export type Vec3 = readonly [number, number, number];

export interface RunOutcome {
  /** Reached the end of the stage (rather than dying or quitting). */
  finished: boolean;
  /** Beat the stage's boss. */
  boss: boolean;
  /** New discoveries made in the run. */
  finds: number;
}

export const GROWTH = {
  perRun: 1,
  perFinish: 0.5,
  perBoss: 1,
  /** Points for a fully grown tree (about 200 runs at a mixed pace). */
  full: 300,
  /** The curve: below 1 grows fast early and slows (0.55: 10 runs about 20%, 100 runs about 70%). */
  curve: 0.55,
};

export function pointsFor(o: RunOutcome): number {
  return GROWTH.perRun + (o.finished ? GROWTH.perFinish : 0) + (o.boss ? GROWTH.perBoss : 0);
}

/** Progress 0 (a seed) .. 1 (fully grown) from growth points. */
export function maturity(points: number): number {
  return Math.min(1, Math.pow(Math.max(0, points) / GROWTH.full, GROWTH.curve));
}

/** The growth points that give a progress (the inverse of `maturity`). */
export function pointsForProgress(progress: number): number {
  return GROWTH.full * Math.pow(Math.max(0, Math.min(1, progress)), 1 / GROWTH.curve);
}
