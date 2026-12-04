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
  /** Volume: how strongly light from the top left models the body, and the soft light caught on its edge. */
  volume: number;
  rimLight: number;
  grain: number;
  /** Slosh (0.7): waves running round every rim, stronger when the cell moves fast; and how much a moving cell stretches into a drop. */
  slosh: number;
  drop: number;
  /**
   * Solid core, liquid outside (owner 2026-12-04): the core holding the nucleus and marks is a rigid
   * round body of this radius (fraction of the cell's), and only the outer layer wobbles and sloshes.
   */
  core: number;
  /** How much the liquid outer layer is tinted toward the spot colour (0 = the body colour itself: the player's blue), and how much the thin skin blends into it, so there is no pale border. */
  outer: number;
  skinBlend: number;
  /** Small particles drifting round in the liquid outer layer: how many (up to 6). */
  drifters: number;
  /** Toxic cells: how murky (dark mottling, 0..1). */
  murk: number;
  /**
   * Sloshing (owner 2026-12-04: a physics thing; stop suddenly and the liquid surges forward). The outer
   * layer is a damped spring that lags behind every change of velocity: how strongly a change in speed
   * throws it (per radius), how fast it swings back and forth (Hz), how quickly it settles (damping
   * ratio, 0..1), and the furthest it can be thrown (fraction of the radius).
   */
  inertia: number;
  sloshHz: number;
  sloshDamp: number;
  sloshMax: number;
  /**
   * Reorganizing (owner 2026-12-04: all the liquid conglomerates, nothing keeps its form): incoming cells
   * dissolve (nucleus and core fade) and pour toward the main cell as stretched drops along streams; what
   * they bring throws the main cell's liquid (`pourPush`) and churns its rim (`churn`, how wild).
   */
  pour: number;
  pourPush: number;
  churn: number;
  /**
   * Soft-body rim (owner 2026-12-04: it should feel real; it bumps into things and never snaps back to
   * the same form). Each cell's rim is a ring of springs: how hard each point is pulled to its resting
   * shape, how strongly neighbours pull each other level (waves run round), how fast motion dies, how
   * hard changes of speed throw the points, how much of the design's own outline the resting shape keeps,
   * how far the resting shape wanders (fraction of the radius) and how fast (per second). Area is kept,
   * so a dent on one side bulges the other. Cells of different kinds flatten against each other.
   */
  ringStiff: number;
  ringTension: number;
  ringDamp: number;
  ringKick: number;
  ringDesign: number;
  wander: number;
  wanderRate: number;
  /** The soft core no dent can push past (fraction of the radius). */
  ringFloor: number;
}

export const DEFAULT_LIQUID: LiquidSettings = {
  // 0.7 (owner: the liquidness was too subtle): softer fields, wobblier rims, longer and thicker necks.
  soft: 0.22,
  meltSoft: 0.5,
  swell: 0.8,
  shape: 0.9,
  joinGap: 0.3,
  snapGap: 1.3,
  neck: 0.44,
  waist: 0.3,
  retract: 0.35,
  bridgesPerCell: 3,
  birth: 0.5,
  // Crisper (owner 2026-12-04: everything felt a bit hazy, out of focus): was 1.6 and 0.22.
  edge: 0.9,
  rag: 0.12,
  shade: 0.6,
  volume: 0.75,
  rimLight: 0.8,
  brush: 0.16,
  grain: 0.07,
  slosh: 0.09,
  drop: 0.26,
  core: 0.52,
  outer: 0,
  skinBlend: 0.8,
  drifters: 5,
  murk: 0.55,
  inertia: 0.07,
  sloshHz: 1.5,
  sloshDamp: 0.22,
  sloshMax: 0.4,
  pour: 0.9,
  pourPush: 1.6,
  churn: 0.2,
  ringStiff: 28,
  ringTension: 260,
  ringDamp: 5,
  ringKick: 0.05,
  ringDesign: 0.45,
  wander: 0.16,
  wanderRate: 0.35,
  ringFloor: 0.62,
};
