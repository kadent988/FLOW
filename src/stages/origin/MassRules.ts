/**
 * Mass thresholds (owner 2026-12-08; Documents/MASS_AND_GROWTH.md §0). Pure rules, no drawing:
 * a reorganize keeps all the mass and raises the top of the main cell's range; only a reorganize that
 * passes the total mass threshold resets the scale (and changes the background, enemies, camera).
 * Masses are in shown units of the current scale. The numbers are proposals.
 */

export interface MassPlan {
  /** The main cell's starting top (its mass right after the start), and the width of its range then. */
  top0: number;
  w0: number;
  /** The duplicate range at the start: the bottom stays, the top grows with √(top / top0). */
  dMin: number;
  dMax0: number;
  /** The first threshold, as a multiple of top0, and how much higher each next one is. */
  thresholdRatio: number;
  thresholdGrowth: number;
  /** A reset lands at most this fraction of the next threshold (one threshold per reorganize). */
  thresholdCap: number;
  /** Most duplicates: base + per threshold crossed, never more than max. */
  dupCapBase: number;
  dupCapPer: number;
  dupCapMax: number;
  /** The most the main cell can ever weigh (owner 2026-12-08: about 10,000). */
  massCap?: number;
}

/** How much bigger than the start the main cell's top is, as a radius factor. */
export function growthOf(top: number, p: MassPlan): number {
  return Math.sqrt(Math.max(p.top0, top) / p.top0);
}

/** A duplicate's mass range while the main cell's top is `top`. */
export function dupRange(top: number, p: MassPlan): [number, number] {
  return [p.dMin, Math.max(p.dMin * 1.05, p.dMax0 * growthOf(top, p))];
}

/** The main cell's mass range for a top: a fixed width that grows with the duplicates, never under the smallest duplicate. */
export function mainRange(top: number, p: MassPlan): [number, number] {
  const w = Math.max(p.dMin, p.w0 * growthOf(top, p));
  return [Math.max(1, top - w), top];
}

/** The threshold of era `era` (thresholds crossed so far), in the reset scale. */
export function thresholdOf(era: number, p: MassPlan): number {
  return p.top0 * p.thresholdRatio * Math.pow(p.thresholdGrowth, era);
}

/** The most duplicates (the main cell not counted) after `era` thresholds. */
export function dupCap(era: number, p: MassPlan): number {
  return Math.min(p.dupCapMax, p.dupCapBase + p.dupCapPer * era);
}

export interface Reorganized {
  /** The main cell's mass and the top of its range afterwards (in the scale after any reset). */
  mass: number;
  top: number;
  era: number;
  /** True when this reorganize passed the threshold. */
  crossed: boolean;
  /** The mass factor of the reset (1 without one); the world's radii scale by its square root. */
  factor: number;
}

/**
 * A reorganize: the main cell's mass plus every duplicate's. Below the threshold it only raises the top.
 * Passing it resets the scale (the threshold maps to top0, overshoot carries over, capped under the next
 * threshold so one reorganize crosses one threshold at most).
 */
export function reorganize(total: number, top: number, era: number, p: MassPlan): Reorganized {
  const t = thresholdOf(era, p);
  const cap = p.massCap ?? Infinity;
  if (total < t) {
    const next = Math.min(cap, Math.max(top, total));
    return { mass: next, top: next, era, crossed: false, factor: 1 };
  }
  const factor = p.top0 / t;
  const mass = Math.min(cap, Math.max(p.top0, Math.min(total * factor, thresholdOf(era + 1, p) * p.thresholdCap)));
  return { mass, top: mass, era: era + 1, crossed: true, factor };
}
