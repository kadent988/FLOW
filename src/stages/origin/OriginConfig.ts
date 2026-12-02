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
  /** Nutrients come in clusters of about this many (clusterSize), spread over clusterSpread units around a centre. */
  clusterSize: number;
  clusterSpread: number;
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
  /** Largest side-to-side sway of a wobbling follower, in cell radii. */
  wobbleMax: number;
  /** Largest jump of a sporadic follower from its slot, in cell radii. */
  sporadicMax: number;
  /** How far ahead (cell radii, at full speed) a flanking follower may hold itself instead of trailing. */
  leadMax: number;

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
  /** Points needed in total to finish ORIGIN. A reorganization with d duplicates alive is worth d x d points. */
  goal: number;
  /** Size, nutrient and enemy growth stop rising after this many reorganizations (the score keeps counting). */
  sizeLevelCap: number;

  deathDuration: number;

  // --- Enemies (proposals; none of this is confirmed design) ---
  /** Enemy sizes grow this much per level (much less than the player's levelGrowth, so you outgrow them). */
  enemyLevelGrowth: number;
  /** Enemies get this much faster per level (the player is effectively faster as the camera zooms out). */
  enemySpeedPerLevel: number;
  /** Enemies appear from this level (reorganizations done) on. Level 0 is peaceful. */
  enemyStartLevel: number;
  /** Small, edible, fleeing cells. Target count is preyBase + preyPerLevel x (level - enemyStartLevel), capped. */
  preyBase: number;
  preyPerLevel: number;
  preyMax: number;
  /** Prey radius as a fraction of a full-grown cell of the current level (random in this range). */
  preySize: [number, number];
  preyWanderSpeed: number;
  preyFleeSpeed: number;
  /** Prey flee from a cell that could eat them when it is this close (units). */
  preyFleeRange: number;
  /** Larger cells that eat smaller ones. They appear from level hunterStartLevel on. */
  hunterStartLevel: number;
  /** Hunters at the first enemy level; hunterPerLevel adds one per two levels. */
  hunterBase: number;
  hunterPerLevel: number;
  hunterMax: number;
  /** Hunter radius as a fraction of a full-grown cell of the current level. */
  hunterSize: [number, number];
  hunterWanderSpeed: number;
  hunterChaseSpeed: number;
  /** Hunters notice a cell they can eat within this distance (units). */
  hunterSight: number;
  /** A hunter that has eaten this many cells divides in two (up to hunterCap hunters in total). */
  hunterDivideAfter: number;
  hunterCap: number;
  /** Enemies spawn this far from the main cell (units), just outside the screen, and are dropped beyond despawnDistance. */
  spawnDistance: number;
  despawnDistance: number;
  /** Seconds between enemy spawns while below the target count. */
  enemySpawnInterval: number;
  /** A cell must be this much bigger (radius ratio) than another to eat it. */
  eatRatio: number;
  /** Eating a prey: growth gained toward dividing, and reorganize-meter nutrients when a duplicate eats it. */
  preyGrowth: number;
  preyNutrients: number;
  /** When a hunter reaches the main cell: this fraction of unbanked progress (the reorganize meter) is lost... */
  hurtLoss: number;
  /** ...and the main cell cannot be hurt again for this long (seconds); the hunter backs off for the same time. */
  hurtGrace: number;
}

export const DEFAULT_ORIGIN: Readonly<OriginConfig> = {
  baseRadius: 18,
  levelGrowth: 0.8,
  minSizeFrac: 0.5,
  startGrowth: 0.3,
  fuseGrowth: 0.6,

  nutrientRadius: 5,
  nutrientDensity: 6,
  clusterSize: 6,
  clusterSpread: 55,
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
  orbitSpeedMax: 1.8,
  roamMax: 1.8,
  shakeMax: 0.5,
  wobbleMax: 1.6,
  sporadicMax: 2.5,
  leadMax: 2.2,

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
  autoFirstFuse: false,
  autoFuseDelay: Infinity,
  fuseDuration: 0.9,
  goal: 1000,
  sizeLevelCap: 6,

  deathDuration: 0.6,

  enemyLevelGrowth: 0.2,
  enemySpeedPerLevel: 0.3,
  enemyStartLevel: 0,
  preyBase: 10,
  preyPerLevel: 1,
  preyMax: 18,
  preySize: [0.25, 0.85],
  preyWanderSpeed: 45,
  preyFleeSpeed: 260,
  preyFleeRange: 230,
  hunterStartLevel: 0,
  hunterBase: 4,
  hunterPerLevel: 1,
  hunterMax: 9,
  hunterSize: [0.9, 3.0],
  hunterWanderSpeed: 70,
  hunterChaseSpeed: 300,
  hunterSight: 420,
  hunterDivideAfter: 3,
  hunterCap: 12,
  spawnDistance: 900,
  despawnDistance: 1900,
  enemySpawnInterval: 1.5,
  eatRatio: 1.15,
  preyGrowth: 0.5,
  preyNutrients: 4,
  hurtLoss: 0.5,
  hurtGrace: 3,
};
