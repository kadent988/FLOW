/**
 * ORIGIN tuning values. Distances and speeds are in "screen units" (1/1000 of the shorter screen
 * side), so the stage plays the same on different screens. Times are in seconds.
 *
 * Many of these implement design PROPOSALS or fill OPEN QUESTIONS from GAME_DESIGN.md; they are
 * first guesses to be playtested, not confirmed design. See the dev log.
 */
export interface OriginConfig {
  // --- Cell size (screen units) ---
  /** Cell radius at the start. */
  baseRadius: number;
  /** Extra radius per complexity level (number of reorganizations so far). */
  radiusPerLevel: number;
  /** Extra radius at full progress (banked / goal). */
  radiusPerProgress: number;
  /** A cell swells by this fraction as it fills up toward dividing. */
  growthSwell: number;

  // --- Nutrients ---
  nutrientRadius: number;
  /** Nutrients on screen per million square screen units (a 1.78 x 1 screen is about 1.8 million). */
  nutrientDensity: number;
  /** Extra nutrients on screen per level. */
  nutrientsPerLevel: number;
  /** Seconds between respawns while below the target count. */
  nutrientRespawn: number;
  /** Gentle random drift of nutrients (units per second). */
  nutrientDrift: number;

  // --- Division ---
  /** Nutrients a cell must absorb to divide, at level 0. */
  divisionCostBase: number;
  /** Extra nutrients needed per level. */
  divisionCostPerLevel: number;
  /** The group cannot grow past this many cells. */
  maxCells: number;

  // --- Group ---
  /** Spring strength pulling follower cells to their slot (1/s^2). */
  followSpring: number;
  /** Maximum catch-up speed of followers (units per second). */
  followCap: number;
  /** Spacing of formation slots, in cell radii. */
  slotSpacing: number;
  /** How much the formation stretches along the direction of travel at full speed (0 = none). */
  stretchGain: number;
  /** How far the formation trails behind at full speed, in cell radii. */
  backShift: number;

  // --- Hunger (extra cells only) ---
  /** Hunger gained per second, by level (last value is used for higher levels). 0 = no hunger. */
  hungerRates: number[];
  /** Hunger at which a follower starts drifting off to forage. */
  driftStart: number;
  /** A foraging cell rejoins the group once hunger falls below this. */
  rejoinBelow: number;
  /** Hunger removed by absorbing one nutrient. */
  eatRelief: number;
  forageSpeed: number;
  /** How far a hungry cell can sense nutrients (units). */
  forageSearch: number;

  // --- Reorganization ---
  /** The first reorganization is automatic once this many cells exist (teaches what it is). */
  firstFuseCells: number;
  /** The group shows its "ready" cue at this many cells. */
  readyCells: number;
  /** Fallback: fuse automatically this long after the group became ready. */
  autoFuseDelay: number;
  /** Fallback: fuse automatically after sitting at the cell cap this long. */
  capFuseDelay: number;
  fuseDuration: number;
  /** Progress needed in total to finish ORIGIN. */
  goal: number;
  /** Each fusion banks cells x (1 + this x (cells - 1)) progress, so a bigger group is worth more than the same cells fused in pieces. */
  fuseBonus: number;

  deathDuration: number;
}

export const DEFAULT_ORIGIN: Readonly<OriginConfig> = {
  baseRadius: 24,
  radiusPerLevel: 3.5,
  radiusPerProgress: 8,
  growthSwell: 0.2,

  nutrientRadius: 5,
  nutrientDensity: 8,
  nutrientsPerLevel: 2,
  nutrientRespawn: 1.0,
  nutrientDrift: 8,

  divisionCostBase: 6,
  divisionCostPerLevel: 1,
  maxCells: 16,

  followSpring: 70,
  followCap: 1800,
  slotSpacing: 1.5,
  stretchGain: 0.5,
  backShift: 1.2,

  hungerRates: [0, 1 / 70, 1 / 50, 1 / 40, 1 / 35],
  driftStart: 0.55,
  rejoinBelow: 0.25,
  eatRelief: 0.6,
  forageSpeed: 170,
  forageSearch: 420,

  firstFuseCells: 4,
  readyCells: 6,
  autoFuseDelay: 40,
  capFuseDelay: 6,
  fuseDuration: 0.9,
  goal: 45,
  fuseBonus: 0.1,

  deathDuration: 0.6,
};
