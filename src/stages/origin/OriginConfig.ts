/**
 * ORIGIN tuning values. Distances and speeds are in "screen units" (1/1000 of the shorter screen
 * side), so the stage plays the same on different screens. Times are in seconds.
 *
 * Many of these implement design PROPOSALS or fill OPEN QUESTIONS from GAME_DESIGN.md; they are
 * first guesses to be playtested, not confirmed design. See the dev log.
 */
export interface OriginConfig {
  // --- Cell size (screen units) ---
  /** Radius of a fully grown level-0 cell. */
  baseRadius: number;
  /** A fully grown cell is this much bigger per level (reorganization): radius x (1 + levelGrowth x level). */
  levelGrowth: number;
  /** Size of a cell that just divided, as a fraction of its full size (0.5 = half). It grows back to 1 as it eats. */
  minSizeFrac: number;
  /** Growth the main cell has at the very start (0 = freshly divided size, 1 = full). */
  startGrowth: number;
  /** Growth the main cell has just after reorganizing. Above startGrowth's level-0 size, so the new cell is clearly larger. */
  fuseGrowth: number;

  // --- Nutrients ---
  nutrientRadius: number;
  /** Nutrients per million square screen units (a 1.78 x 1 screen is about 1.8 million). */
  nutrientDensity: number;
  /** Extra nutrients per screen-sized area, per level. */
  nutrientsPerLevel: number;
  /** Seconds between respawns across a screen-sized area, while below the target count. */
  nutrientRespawn: number;
  /** The infinite world is generated in square chunks of this many screen units. */
  chunkSize: number;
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
  /** Overall strength of the random-looking movement of followers (0 = rigid formation, 1 = as designed). */
  wanderStrength: number;
  /** Fastest circling of a follower around the main cell (radians per second). */
  orbitSpeedMax: number;
  /** Largest slow roaming offset of a follower from its slot, in cell radii. */
  roamMax: number;
  /** Largest fast shake of a follower, in cell radii. */
  shakeMax: number;

  // --- Hunger (extra cells only) ---
  /** Hunger gained per second, by level (last value is used for higher levels). 0 = no hunger. */
  hungerRates: number[];
  /** Hunger at which a follower starts wandering off. */
  driftStart: number;
  /** A wandering cell rejoins the group once hunger falls below this (it ate). */
  rejoinBelow: number;
  /** Hunger removed by absorbing one nutrient. */
  eatRelief: number;
  /** Wandering speed (units per second). Hungry cells do not seek food; they wander at random. */
  forageSpeed: number;
  /** How wiggly the random wander is (radians per sqrt-second). */
  wanderTurn: number;
  /** A cell must have wandered this long before it can reattach by being near the main cell. */
  minWander: number;
  /** A wandering cell this close to the main cell (units, or 4 main radii if larger) reattaches. */
  reattachRadius: number;
  /** After rejoining, a cell will not wander off again for this long. */
  reattachGrace: number;

  // --- Reorganization ---
  /** Reorganizing is only possible once duplicate (non-main) cells have absorbed this many nutrients since the last one, at level 0. */
  reorganizeNeed: number;
  /** Extra nutrients needed per level. */
  reorganizeNeedPerLevel: number;
  /** The first reorganization happens automatically when it becomes possible (teaches what it is). */
  autoFirstFuse: boolean;
  /** Fallback: reorganize automatically this long after it became possible, so no one is stuck with a huge starving group. */
  autoFuseDelay: number;
  fuseDuration: number;
  /** Progress needed in total to finish ORIGIN. */
  goal: number;
  /** Each reorganization banks (nutrients absorbed by duplicates) x (1 + this x (cells - 1)). A bigger group at the moment of reorganizing is worth more. */
  fuseBonus: number;

  deathDuration: number;
}

export const DEFAULT_ORIGIN: Readonly<OriginConfig> = {
  baseRadius: 18,
  levelGrowth: 0.35,
  minSizeFrac: 0.5,
  startGrowth: 0.3,
  fuseGrowth: 0.6,

  nutrientRadius: 5,
  nutrientDensity: 8,
  nutrientsPerLevel: 2,
  nutrientRespawn: 1.0,
  chunkSize: 600,
  nutrientDrift: 8,

  divisionCostBase: 6,
  divisionCostPerLevel: 1,
  maxCells: 16,

  followSpring: 70,
  followCap: 1800,
  slotSpacing: 2.5,
  stretchGain: 0.5,
  backShift: 1.2,
  wanderStrength: 1,
  orbitSpeedMax: 1.1,
  roamMax: 1.8,
  shakeMax: 0.5,

  hungerRates: [0, 1 / 70, 1 / 50, 1 / 40, 1 / 35],
  driftStart: 0.55,
  rejoinBelow: 0.25,
  eatRelief: 0.6,
  forageSpeed: 120,
  wanderTurn: 2.5,
  minWander: 2.5,
  reattachRadius: 110,
  reattachGrace: 6,

  reorganizeNeed: 25,
  reorganizeNeedPerLevel: 5,
  autoFirstFuse: true,
  autoFuseDelay: 45,
  fuseDuration: 0.9,
  goal: 400,
  fuseBonus: 0.1,

  deathDuration: 0.6,
};
