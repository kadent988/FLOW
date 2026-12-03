/**
 * Every number of ORIGIN's liquid (GPU) look. Pure data. All of it is a PROPOSAL (log entry 52), except
 * the rule for how duplicates meet: short sticky bridges, never one mass until you reorganize (owner,
 * 2026-12-03). Lengths are fractions of a cell's radius unless noted.
 */
export interface LiquidSettings {
  /** How far a cell's soft field reaches: bigger = cells reach for each other from further away. */
  soft: number;
  /** The same while the group melts together in a reorganization. */
  meltSoft: number;
  /** How much bigger the main cell looks just after drinking in a large group (0.8 = 80% bigger), before it settles. */
  swell: number;
  /** How much of each design's own wobble is kept (1 = as the painted cells, 0 = round). */
  shape: number;
  /** Sticky bridges: the gap at which two cells join, the gap at which the neck snaps, its thickness. */
  joinGap: number;
  snapGap: number;
  neck: number;
  /** Waist of a fully stretched neck (1 = as thick as its ends). */
  waist: number;
  /** Seconds the two ends of a snapped neck take to pull back in. */
  retract: number;
  /** Most bridges one cell can hold, so a packed group stays countable. */
  bridgesPerCell: number;
  /** Seconds a dividing enemy (or the boss's bud) takes to slide out of its parent. */
  birth: number;
  /** Softness of the silhouette, in screen pixels, and how ragged the brush leaves it (0 = clean). */
  edge: number;
  rag: number;
  /** Dark paint pooled round each cell, so it sits in the water instead of on top of it. */
  shade: number;
  /** Brush marks inside the paint, and its grain. */
  brush: number;
  grain: number;
}

export const DEFAULT_LIQUID: LiquidSettings = {
  soft: 0.14,
  meltSoft: 0.4,
  swell: 0.8,
  shape: 0.6,
  joinGap: 0.04,
  snapGap: 0.75,
  neck: 0.34,
  waist: 0.35,
  retract: 0.22,
  bridgesPerCell: 2,
  birth: 0.5,
  edge: 1.6,
  rag: 0.22,
  shade: 0.6,
  brush: 0.16,
  grain: 0.07,
};
