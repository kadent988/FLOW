
/** The three boss types (ORIGIN 0.9, owner 2026-12-04). */
export type BossType = 'toxic' | 'shielded' | 'shadow';
/** The bosses' names (owner asked Claude to name them, 2026-12-04): the toxic one, the brute with the shield, the shadow one. */
export const BOSS_NAMES: Record<BossType, string> = { toxic: 'the Mire', shielded: 'the Bulwark', shadow: 'the Umbra' };
/**
 * ORIGIN tuning values. Distances and speeds are in "screen units" (1/1000 of the shorter screen
 * side), so the stage plays the same on different screens. Times are in seconds.
 *
 * Many of these implement design PROPOSALS or fill OPEN QUESTIONS from the design docs; they are
 * first guesses to be playtested, not confirmed design. See the dev log.
 */
import { DEFAULT_RANGES, type MutationRanges } from './Mutations.js';
import type { ZoneMix } from './World.js';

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
  /** Chance that a chunk has just one or two lone nutrients instead of a cluster. */
  sparseChunkChance: number;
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
  /** How much of your own velocity followers take along (0 = they lag far behind at speed, 1 = glued to you). */
  followCarry: number;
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
  /** Hunger gains this much faster while a cell is wandering (so it dies sooner). */
  wanderHungerMul: number;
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
  /** Owner 2026-12-07: a reorganize needs a mutation to write. */
  fuseNeedsMutation: boolean;
  /** Mass thresholds (owner 2026-12-08, MASS_AND_GROWTH.md §0): reorganizing keeps all the mass; only passing the threshold resets the scale. Needs tiers. */
  thresholds: boolean;
  /** The first threshold (times your starting top), how much higher each next one is, and where a reset may land (fraction of the next). Proposals. */
  thresholdRatio: number;
  thresholdGrowth: number;
  thresholdCap: number;
  /** The most the main cell can weigh (owner 2026-12-08: about 10,000). */
  massCap: number;
  /**
   * Growing big (owner 2026-12-08, proposals): the group's spacing grows only as growth^formationGrow (the
   * main cell's radius factor this era), so a big cell keeps its duplicates close; and it swims at
   * 1 / (1 + bigSlow (growth - 1)), never under bigSlowMin of its speed.
   */
  formationGrow: number;
  bigSlow: number;
  bigSlowMin: number;
  /** Most duplicates: this many at the start, more per threshold, never over the max (owner: start 50, at most 200-300). */
  dupCapBase: number;
  dupCapPer: number;
  dupCapMax: number;
  /** Fallback: reorganize automatically this long after it became possible, so no one is stuck with a huge starving group. */
  autoFuseDelay: number;
  /**
   * Controls (ORIGIN roadmap milestone 1, ORIGIN 0.2). Owner-decided: holding left click reorganizes, a
   * short click gathers wandering duplicates, hunters ignore small groups, idle duplicates forage.
   * The numbers are proposals.
   */
  /** Seconds the button must be held to reorganize (after holdDelay), and how long a press must last before holding shows at all, so a click never stirs the group. */
  holdTime: number;
  holdDelay: number;
  /** How far a hold charges when the group is not ready yet (0..1): the group draws in a little, then relaxes. */
  holdTease: number;
  /** How much the group draws in toward the main cell at full charge (0.45 = 45% closer). */
  holdDrawIn: number;
  /** Seconds before another gather click works (only spent when it called someone back). */
  gatherCooldown: number;
  /** A left click draws the group in a little (owner 2026-12-08): how much closer (fraction), and for how long (s). Proposals. */
  huddleSqueeze: number;
  huddleTime: number;
  /** Hunters ignore the group while it has fewer duplicates than this (the main cell does not count). Owner-decided: 1 (2026-12-03; was 3), so hunters only hunt you while you have duplicates. */
  hunterIgnoreBelow: number;

  // Zones and currents (ORIGIN roadmap milestone 3; the three kinds are owner-decided, every number a proposal).
  /** Zones on (light, dark, toxic regions that change what spawns). */
  zonesOn: boolean;
  /** Roughly how wide a zone is (screen units), and how wide the soft border between zones is (fraction). */
  zoneSize: number;
  zoneBorder: number;
  /** How common each kind of zone is. */
  zoneOdds: ZoneMix;
  /** Multipliers per zone: food (nutrients per chunk), prey and hunters (around the player), carriers, toxic cells and traps. */
  zoneFood: ZoneMix;
  zonePrey: ZoneMix;
  zoneHunters: ZoneMix;
  zoneCarriers: ZoneMix;
  zoneToxic: ZoneMix;
  /** Owner 2026-12-04 (entry 104): hunger rate per zone (light zones are safe), hunter size per zone
   * (toxic zones have smaller enemies), and how fast a healthy duplicate catches toxin from a toxic
   * zone's water (per second, times the zone's weight). */
  zoneHunger: ZoneMix;
  zoneHunterSize: ZoneMix;
  toxicWaterInfect: number;
  /** Big prey (the main cell cannot eat them) are surrounded like carriers: health per size squared. */
  bigPreyHpPerSize: number;
  /** How much a surrounded big prey is slowed (its speed is multiplied by this). */
  bigPreyHeld: number;
  /** Multiplier on antidoteChance per zone (where the carrier appears). */
  zoneAntidote: ZoneMix;
  /** Points tried when placing an enemy; the one whose zone suits it best wins. */
  zoneSpawnTries: number;
  /** Currents on (slow streams that push everything along). */
  currentsOn: boolean;
  /** Top speed of a current (screen units/s), how wide a stream is (noise units), how far apart streams wind (screen units), share of lines with a stream. */
  currentSpeed: number;
  currentWidth: number;
  currentScale: number;
  currentShare: number;
  /** How much of a current's speed reaches the main cell (0..1), and enemies, food and wandering duplicates. */
  currentPushMain: number;
  currentPushOthers: number;
  /** Duplicates in formation are pushed harder (they are small), and a strong current may sweep one loose to wander (chance per second at full strength). */
  currentPushFollow: number;
  currentSweepRate: number;

  // Named mutations (ORIGIN 0.5, roadmap milestone 4; behaviours owner-approved, numbers proposals).
  /** Glow: prey within this range (screen units) drift toward a glowing duplicate at up to this speed. */
  lureRange: number;
  lureSpeed: number;
  /** Magnet: food within this range is pulled toward a magnet duplicate at up to this speed. */
  magnetRange: number;
  magnetSpeed: number;
  /** Spores: seconds until a spore hatches a new duplicate (if no enemy touches it first). */
  sporeHatch: number;
  /** Frenzy: how far it spots something to attack (screen units), how big a thing it can eat (its radius over the target's), bites on bigger things (shrink factor, seconds between bites), and seconds it stays calm after a gather click. */
  frenzyRange: number;
  /** Frenzy: how fast it rushes at its target (screen units/s). */
  frenzySpeed: number;
  /** Movement by mutation (owner 2026-12-04, entry 106): frenzy duplicates twitch at random (kicks a
   * second, units/s each); bloat duplicates are heavy (spring and idle sway multipliers, drag a second). */
  frenzyTwitchRate: number;
  frenzyTwitch: number;
  bloatSpring: number;
  bloatSway: number;
  bloatDrag: number;
  frenzyEatRatio: number;
  frenzyBite: number;
  frenzyBiteEvery: number;
  frenzyCalm: number;
  /** Parasites: size, hunger multiplier and seconds to live when they have no host, and seconds between breeding. */
  parasiteSize: number;
  parasiteAloneHunger: number;
  parasiteAloneLife: number;
  parasiteBreed: number;
  /** Tendrils: how far a tendril cell's threads reach (screen units), and hunger removed per linked duplicate (capped). */
  tendrilLink: number;
  tendrilHungerPer: number;
  tendrilHungerMax: number;
  /** DNA (owner 2026-12-03): how many mutations reorganizing can write into the cell (healthy and toxic alike). */
  dnaMax: number;
  /** Hybrid Predator: range of a dash (screen units, from the main cell), most dashing at once, hunger fed to all per kill. */
  predatorRange: number;
  predatorMax: number;
  predatorFeed: number;
  /** Hybrid Lantern swarm: lure range multiplier. */
  lanternLure: number;
  /** Hybrid Bloom: spores per dying duplicate, their life (s), lure range and speed (screen units), kills each. */
  bloomSpores: number;
  bloomLife: number;
  bloomLure: number;
  bloomLureSpeed: number;
  bloomKills: number;
  /** Hybrid Symbiote: seconds between budding/breeding, hunger factor per symbiote on a host (stacks), lowest factor, most symbiotes (share of duplicates). */
  symbioteBreed: number;
  symbioteHunger: number;
  symbioteFloor: number;
  symbioteShare: number;
  /** Toxic drawbacks scale with how much of the group is infected: base + share x this (0.5..1.5 by default). */
  toxicScaleBase: number;
  toxicScaleShare: number;
  /** The main cell counts as still below this speed (screen units/s), after this many seconds. */
  idleSpeed: number;
  idleDelay: number;
  /** Idle duplicates fetch food within this distance of the main cell, at this speed (screen units). */
  idleForageRange: number;
  idleForageSpeed: number;
  fuseDuration: number;
  /** Points needed in total to finish ORIGIN. A reorganization with d duplicates alive is worth d x d points. */
  goal: number;
  /** Size, nutrient and enemy growth stop rising after this many reorganizations (the score keeps counting). */
  sizeLevelCap: number;
  /**
   * Mass and endless growth (ORIGIN roadmap, owner 2026-12-03; built in 0.7). Mass is a cell's area. A
   * reorganize makes a main cell holding the mass of every cell fused; you keep your size and the rest of
   * the world shrinks around you by the same factor (everything is relative, so the handling never
   * changes and nothing caps how often you can grow). A division splits mass in two (`minSizeFrac` is
   * then sqrt 1/2). Off = the old sizes by level (older tests).
   */
  massGrowth: boolean;
  /**
   * Scale tiers (owner, ORIGIN roadmap 0.22): every reorganize is one tier (up to sizeLevelCap). Cells
   * grow (levelGrowth), the camera pulls out a little (zoomExponent), and one bigger size class of food
   * and enemies joins the world. Replaces the world shrinking around you (massGrowth keeps its mass rules).
   */
  tiers: boolean;
  /**
   * Spawn mass ranges (owner 2026-12-07), with tiers on: everything that spawns draws its mass from a range,
   * the same relative to you all game (screen units squared; the main cell keeps its size on screen as the
   * world rescales, so a range in screen units stays the same relative to you). Draws lean to the small end.
   */
  spawnMass: { food: [number, number]; prey: [number, number]; hunter: [number, number]; carrier: [number, number]; giant: [number, number]; toxic: [number, number]; trap: [number, number] };
  /** With tiers on: the player's cells' size (radius factor); 0.855 makes the main cell about 150 mass at the start, duplicates in proportion (owner). */
  cellSize: number;
  /**
   * Owner 2026-12-07 (later): the ranges grow against you every reorganize, each kind at its own rate: a
   * range at tier t is the base range x tierGrowth[kind]^t (food 1.1, prey 1.2, enemies 1.3). Each spawn
   * takes the previous tier's range with olderRangeShare, so two sizes spawn at every tier after the first.
   * Food below the older range withers.
   */
  tierGrowth: Record<'food' | 'prey' | 'hunter' | 'carrier' | 'giant' | 'toxic' | 'trap', number>;
  olderRangeShare: number;
  /** With tiers on: carrier and giant health in attacker-seconds per unit of mass. */
  carrierHpPerMass: number;
  giantHpPerMass: number;
  /**
   * Outgrown things (proposals): enemies smaller than `outgrownBelow` (x baseRadius) drift together within
   * `clumpRange` (screen units) at `clumpPull` units/s and merge into one clump of their summed mass
   * (a harmless prey); below `fadeBelow` they fade away. Food smaller than `foodFadeBelow` (size) goes.
   */
  outgrownBelow: number;
  fadeBelow: number;
  clumpRange: number;
  clumpPull: number;
  foodFadeBelow: number;

  deathDuration: number;

  // --- Enemies (proposals; none of this is confirmed design) ---
  /** Spread of hunter speeds: each hunter is this much slower to this much faster than the base (random). */
  hunterSpeedRange: [number, number];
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
  /** Chance that a spawned hunter is a giant, and a giant's radius as a fraction of the base size. */
  giantChance: number;
  giantSize: [number, number];
  /**
   * Giants (owner 2026-12-07: big enemies are their own type, worn down like carriers): health
   * giantHpPerSize x (size / its stage's base)^2 attacker-seconds; it shrinks to giantShrink of its size
   * as it is worn down.
   */
  giantHpPerSize: number;
  giantShrink: number;
  /**
   * Time limit on big enemies (owner 2026-12-07: giants and prey too big to eat). It starts when your
   * duplicates first touch one; if it still lives after siegeTime seconds it throws them off (for
   * siegeRepel s they cannot return), withers siegeWithers of them, grows siegeGrow times and heals fully.
   */
  siegeTime: number;
  siegeWithers: number;
  siegeGrow: number;
  siegeRepel: number;
  /** Chance that a spawn is a clump of several enemies together, the most in a clump, and how far apart they start (units). */
  clumpChance: number;
  /**
   * Owner 2026-12-08: spread things out so each is a choice. A spawn tries this many spots and takes the one
   * farthest from other things (hunters, giants, carriers, toxic cells, traps; prey also keep off prey).
   */
  spreadTries: number;
  /** A lone hunter sometimes guards a food patch: the chance, the food round it, and how far it strays (units). */
  guardChance: number;
  guardFood: number;
  guardLeash: number;
  clumpMax: number;
  clumpSpread: number;
  /** An enemy that divides while a player cell is within about one screen shoots its new half toward it at this speed (units per second). */
  divideShootSpeed: number;
  /** The chance that such a division shoots at all (otherwise the new half pops out at random like any other). */
  divideShootChance: number;
  /** How strongly the camera zooms out as the cell grows (1 = cell stays the same size on screen, 0 = no zoom). Nutrients grow with it. */
  zoomExponent: number;
  /** The camera's base closeness: above 1 is closer (everything bigger on screen). Owner: very slightly closer. */
  cameraCloser: number;
  /** Only enemies within this many spawn distances of the main cell count toward the target, so the area around you stays populated as you travel. */
  enemyActiveRange: number;
  /** Every enemy divides by itself this often (random in this range of seconds), if its kind is below its cap. */
  enemyDivideInterval: [number, number];
  /** How many times a line of enemies can divide: a spawned enemy is generation 0, both halves of a division go one up, and generation enemyMaxGenerations no longer divides (2: one spawn makes at most 4). */
  enemyMaxGenerations: number;
  preyCap: number;
  /** Hunter radius as a fraction of a full-grown cell of the current level. */
  hunterSize: [number, number];
  hunterWanderSpeed: number;
  hunterChaseSpeed: number;
  /** Hunters notice a cell they can eat within this distance (units). */
  hunterSight: number;
  /** A hunter that has eaten this many cells divides in two (up to hunterCap hunters in total). */
  hunterDivideAfter: number;
  /** Duplicates are drawn and sized at this fraction of a cell (owner: smaller than you, so you stand out). */
  duplicateScale: number;
  /** A hyper-mutation duplicate's mass range as a multiple of a plain duplicate's (owner 2026-12-08: hypers bigger; 1.8 is a proposal). */
  hyperMassScale: number;
  /**
   * Antidote carriers (owner, round 5): this share of carriers. Killing one bursts it into
   * antidoteShards hostile small cells (antidoteShardSize x the main cell) that chase your cells;
   * eating them all cures every toxic duplicate and removes one copy of a permanent toxic gene.
   */
  antidoteChance: number;
  antidoteShards: number;
  antidoteShardSize: number;
  antidoteShardSpeed: number;
  /**
   * The boss (owner, round 5): appears once bossPoints are banked. Very large (bossSize x the base
   * enemy size), hunts the main cell at bossSpeed and kills everything it touches. Once it reaches you
   * it orbits at the screen's edge and runs its phases (bossAttackTime and on).
   */
  bossPoints: number;
  bossSize: number;
  bossSpeed: number;
  bossHp: number;
  /**
   * Orbit (owner, round 7): once it is on screen it has found you, and it circles at the screen's edge
   * (bossOrbitEdge x the shorter half side; 1 = its centre on the edge) at bossOrbitSpeed. It is
   * steered toward its place on that circle (gain bossFollowGain a second, turning at bossFollowAccel
   * a second), never faster than bossFollowBase + bossFollowMatch x your speed: slow when you are slow,
   * faster when you are fast, always a little behind. It loses you beyond bossLoseAt x the orbit.
   */
  bossOrbitEdge: number;
  bossOrbitSpeed: number;
  bossFollowGain: number;
  bossFollowAccel: number;
  bossFollowBase: number;
  /** Share of your velocity it copies directly (under 1: it lags, the gap grows with your speed). */
  bossFollowCarry: number;
  bossFollowMatch: number;
  bossLoseAt: number;
  /** Stomping (owner): the hunting boss lurches bossStompRate times a second; its speed dips to bossStompLow between lurches. */
  bossStompRate: number;
  bossStompLow: number;
  /** Minion size range with tiers off, as a fraction of your size (random each); with tiers on minions use the hunters' mass range (owner 2026-12-10). */
  bossMinionSize: [number, number];
  /** With tiers: a minion's mass range (you start about 150), even spread, grown by the hunters' tierGrowth (owner 2026-12-10: wider). */
  bossMinionMass: [number, number];
  /**
   * Swarming minions (owner, round 9): duplicates within minionSwarmRange of a minion surround it and
   * wear it down together (carrierDamage each a second). A minion's health is minionHpPerSize x
   * (its radius / yours)^2; it wears down the duplicates touching it at minionHarm a second.
   */
  minionSwarmRange: number;
  minionHpPerSize: number;
  minionHarm: number;
  bossMinionSpeed: number;
  /**
   * The boss as an event (ORIGIN 0.9, owner 2026-12-04): each run's boss is one of three types that
   * behave differently, all beaten the same way (boss update: kill the minions it splits off itself). Which
   * one is random from bossTypes. Numbers are proposals.
   */
  bossTypes: BossType[];
  /**
   * Per type: size x bossSize and speed x all its movement speeds. Boss update (owner 2026-12-10: the
   * bosses the same difficulty): all 1 now; they were toxic 1.3 / 0.4 (big and slow), shadow 0.8.
   */
  bossTypeSize: Record<BossType, number>;
  /**
   * The boss fight as a stage (owner 2026-12-04): beat the boss within bossTimeLimit s (per type) or
   * you lose: your mutations (DNA, hybrids, every duplicate's healthy mutation), the meter, and you shrink
   * (one level; the world grows back by the last growth step). The group too if bossFailLoseGroup. While
   * the boss is out only food spawns (owner).
   */
  bossTimeLimit: Record<BossType, number>;
  bossFailLoseGroup: boolean;
  /**
   * When the boss comes (owner 2026-12-04): after bossAfter s of play or once the DNA is full (dnaMax),
   * whichever is first; after a loss, the same again from then. It brings bossGift of your own
   * duplicates (born from your DNA, as the main cell births them).
   */
  bossAfter: number;
  /**
   * Bosses (ORIGIN roadmap milestone 5, owner 2026-12-07: the same every time, not by your size): the boss
   * comes when you reach tier bossTier (every reorganize is a tier, so it is always the same reorganize;
   * the final hybrid forms there too). After a loss you drop a tier, so it comes back when you reorganize
   * up to bossTier again. Owner 2026-12-07 (later): the same size relative to you every time: with tiers
   * on its radius is bossRelSize x the main cell's (x its type's size), not bossSize x a size class.
   */
  bossTier: number;
  bossRelSize: number;
  bossGift: number;
  /** How much of your own velocity the brute carries once it has found you (1 = you cannot escape it). */
  bruteCarry: number;
  bossTypeSpeed: Record<BossType, number>;
  /** The Bulwark's shield (up through its attack phases) reaches shieldReach x its radius and kills on touch, as its body does. */
  shieldReach: number;
  /**
   * Shadow boss: the level goes dark (you see shadowSight x half the shorter screen side round your
   * cells). It keeps out of sight (shadowHide x the screen's half diagonal) and lunges at shadowDartSpeed
   * units/s.
   */
  shadowSight: number;
  /** Against the Umbra, any glow among your cells lets you see this many times as far. */
  glowSight: number;
  shadowHide: number;
  shadowDartSpeed: number;
  /**
   * Boss update (owner 2026-12-10): every boss repeats an attack phase (bossAttackTime s, its first attack
   * after bossAttackDelay s) and a minion phase. In a minion phase it splits off its waves of minions;
   * each takes 1 / (a phase's minions x bossCycles) of its health, so with no regains it is beaten
   * after bossCycles minion phases. It shrinks with its health, to bossShrinkTo of its size at none.
   * Kill every minion and it attacks again; lose every duplicate and the live minions rejoin it (their
   * health with them). Each minion phase tops your group up to bossGift. Numbers are proposals.
   */
  bossAttackTime: number;
  bossAttackDelay: number;
  bossCycles: number;
  bossShrinkTo: number;
  /**
   * The bosses' attacks, sizes in main-cell radii. The Mire: every sprayEvery s it spits sprayCount globs
   * up that land sprayFall s later (radius spraySize), one on you and the rest within spraySpread of you,
   * and burn sprayLinger s. The Bulwark: a shockwave every waveEvery s (waveSpeed units/s, waveWidth thick)
   * with a gap waveGap wide near you. The Umbra: a lunge every lungeEvery s, its mark following you for
   * lungeWarn s, then locked (at most lungeMax s more); while it attacks it lurks in the dark on screen, at lungeLurk x
   * the screen's shorter half side, and dashes that far past the mark.
   */
  /**
   * Boss update 2 (owner 2026-12-10). Intros: the Mire and the Bulwark start bossIntroFrom x the screen's half
   * diagonal away (the Umbra at its hiding distance, behind you); the fight and its clock start once it has
   * reached you (at most bossIntroMax s). The Mire stomps in introStomp x faster; the Bulwark hunts you at
   * huntSpeed (plus your own speed); the Umbra creeps in at sneakSpeed x bossFollowBase (plus your speed).
   * Each boss has two attacks, switched every attackSwitch s: the Mire's torrent (torrentCount globs in a
   * line torrentSpan main radii long, landing torrentStep s apart, every torrentEvery s); the Bulwark's charge
   * (marked like a lunge, then chargeSpeed units/s, every chargeEvery s); the Umbra's snares (snareCount
   * dark rings of snareSize radii that close in snareTime s, every snareEvery s). The camera zooms to
   * bossZoom x while a boss lives. Proposals.
   */
  bossIntroFrom: number;
  bossIntroMax: number;
  introStomp: number;
  huntSpeed: number;
  /** The Bulwark starts its hunt this many screen half diagonals away (farther than bossIntroFrom). */
  huntFrom: number;
  sneakSpeed: number;
  attackSwitch: number;
  /**
   * Boss update 3, the Mire (owner 2026-12-10): its intro boils the water for mireIntro s, then it surfaces
   * mireSeat x the screen's shorter half side from you, where it sits (drifting mireDrift units/s, turning
   * mireTurn rad/s round you). Each attack phase it rings you in toxin from ringAt x the shorter half side
   * out (ringBand thick, as a share): touch it and every duplicate turns toxic and withers ringWither s
   * later. Sprays come from above in clumps of clumpSize splash zones within mireClump main radii; its
   * bubbles (bubbleCount, bubbleSize radii, bubbleSpeed units/s, harmless for bubbleForm s) cross the
   * screen every bubbleEvery s. Each split adds a clump, a splash per clump, two bubbles, and makes attacks
   * come mireHarder x as often. Proposals.
   */
  mireIntro: number;
  /** The last mireForm s of its intro: it builds itself out of toxin at its seat. */
  mireForm: number;
  /** Your speed past the ring's rim, as a share (the sludge; the stage also makes you slower to respond). */
  sludgeSpeed: number;
  /** Every this many minions, the Mire also spits out a spitter. */
  mireSpitEvery: number;
  /** The Mire throws sprayThrow globs (3 more per split) about its ring; each leaves a spill for spillTime s. */
  sprayThrow: number;
  /** The most bodies a split Mire can have. */
  mireMaxBodies: number;
  /**
   * The Mire's minion phase (owner 2026-12-10): waves, each `count` minions sized from `size` (a share of
   * the minion mass range), small first and bigger after. The next comes when the last is dead or
   * mireWaveGap s on; minions in a wave come mireBudEvery s apart.
   */
  mireWaves: { count: number; size: [number, number]; giant?: boolean }[];
  /**
   * The Umbra (owner 2026-12-10): a fog intro of umbraIntro s, flitting round you every umbraShift s at
   * umbraShiftSpeed; lunges warn only umbraWarn s and go at umbraDartSpeed, every umbraLungeEvery s, or as
   * a flurry of flurryCount, flurryGap s apart. Its minions have umbraMinionHp x the health and
   * umbraMinionSpeed x the speed, in waves (umbraWaves; size above 1 is past the top of the mass range);
   * its giants blow up after giantFuse s (giantHp health) and kill what is within giantBlast of their radius.
   */
  umbraIntro: number;
  /** Where it lurks: umbraOff x half the screen's diagonal from you (off screen); in a minion phase umbraEdge x that. */
  umbraOff: number;
  /**
   * The Bulwark (owner 2026-12-14). Hunting: it wanders at wanderSpeed, gathering bulwarkHeal health a second up to
   * bulwarkHealMax, then comes at huntSpeed. Attack phase: three guard giants (guardSize x your radius,
   * guardRing x half the shorter side out, guardHp attacker-seconds) that each slam you every guardTime s
   * (counted only while you attack it), knocking you at guardKnock and withering guardWithers; each dies into guardFood
   * nutrients; with no duplicates left you get bossGift more after guardRegift s. Waste beams: beamCount every
   * beamEvery s, beamWarn s warning, beamFire s firing (beamWidth x your radius), a beamTrail s trail.
   */
  wanderSpeed: number;
  /** In its attack phase a solid wall rings you, bulwarkRing x half the shorter side out. */
  bulwarkRing: number;
  bulwarkHeal: number;
  bulwarkHealMax: number;
  guardSize: number;
  guardRing: number;
  guardHp: number;
  guardTime: number;
  guardKnock: number;
  guardWithers: number;
  guardNutrients: number;
  guardRegift: number;
  beamEvery: number;
  beamCount: number;
  beamWarn: number;
  beamFire: number;
  beamTrail: number;
  beamWidth: number;
  /** The most duplicates one volley of beams can kill. */
  beamKills: number;
  /** The speed the bubble throws you back at (dies off smoothly). */
  bubbleBounce: number;
  /** Its lunges lead you by umbraLead x your motion over the dash, along a straight line. */
  umbraLead: number;
  umbraEdge: number;
  umbraShift: number;
  umbraShiftSpeed: number;
  /**
   * Stalking in its intro it wanders along the screen edge at umbraCircle rad/s, slipping in and out of frame
   * (umbraSwoop rad/s) at up to umbraStalkSpeed, and spends the last umbraLeave s going right out of it.
   */
  umbraStalkSpeed: number;
  umbraCircle: number;
  umbraSwoop: number;
  umbraLeave: number;
  umbraWarn: number;
  umbraDartSpeed: number;
  umbraLungeEvery: number;
  flurryCount: number;
  flurryGap: number;
  umbraMinionHp: number;
  umbraMinionSpeed: number;
  umbraWaves: { count: number; size: [number, number]; giant?: boolean }[];
  giantFuse: number;
  giantHp: number;
  giantBlast: number;
  mireWaveGap: number;
  mireBudEvery: number;
  spillTime: [number, number];
  /** How deep into an enemy you cannot eat you can go: its core, as a share of its radius (nothing passes through). */
  coreBlock: number;
  mireSeat: number;
  mireDrift: number;
  mireTurn: number;
  ringAt: number;
  ringBand: number;
  ringWither: number;
  clumpSize: number;
  mireClump: number;
  bubbleEvery: number;
  bubbleCount: number;
  bubbleSize: number;
  bubbleSpeed: number;
  bubbleForm: number;
  mireHarder: number;
  snareEvery: number;
  snareCount: number;
  snareSize: number;
  snareTime: number;
  bossZoom: number;
  sprayEvery: number;
  sprayCount: number;
  sprayFall: number;
  spraySize: number;
  spraySpread: number;
  sprayLinger: number;
  waveEvery: number;
  waveSpeed: number;
  waveWidth: number;
  waveGap: number;
  lungeEvery: number;
  lungeWarn: number;
  lungeMax: number;
  lungeLurk: number;
  /**
   * Two kinds of hunter (owner, 2026-12-02), same look: chasers are small, chase, and divide very
   * rarely; breeders are large and very slow but divide much more often. breederChance of hunters are
   * breeders. Size, speed and divide-interval multipliers; chasers divide after chaserDivideAfter meals.
   */
  breederChance: number;
  breederSizeMul: number;
  breederSpeedMul: number;
  breederDivideMul: number;
  chaserSizeMul: number;
  chaserDivideMul: number;
  chaserDivideAfter: number;
  hunterCap: number;
  /**
   * After a reorganization the camera zooms out, so the same number of enemies is spread over a
   * bigger area and the screen empties. Enemy targets are multiplied by (area shown / level-0 area)
   * to this power: 1 keeps the same density on screen, 0 keeps the old fixed counts. Hunters get
   * more than prey (owner, 2026-12-02: "add more enemies after organizing"; numbers are proposals).
   */
  hunterAreaExponent: number;
  preyAreaExponent: number;
  /** Enemies spawn this far from the main cell (units), just outside the screen, and are dropped beyond despawnDistance. */
  spawnDistance: number;
  despawnDistance: number;
  /** Seconds between enemy spawns while below the target count. */
  enemySpawnInterval: number;
  /** A cell must be this much bigger (radius ratio) than another to eat it. */
  eatRatio: number;
  /** Eating a prey: growth gained toward dividing, and reorganize-meter nutrients when a duplicate eats it. */
  /**
   * What eating an enemy is worth, in nutrient units, per base radius of its size (so bigger ones are worth more):
   * prey are the most valuable things in the world; hunters are worth less.
   */
  /** Growth from eating (owner, roadmap 0.21): a meal's mass in standard nutrients, times this. How much a big meal swells the eater (pulse, at most mealSwellMax). */
  mealMassScale: number;
  mealSwellMax: number;
  /** What a kill adds to the reorganize meter (prey and hunters), per base radius of the enemy. */
  preyValue: number;
  hunterValue: number;
  /** When a hunter reaches the main cell: this fraction of unbanked progress (the reorganize meter) is lost... */
  hurtLoss: number;
  /** ...and the main cell cannot be hurt again for this long (seconds); the hunter backs off for the same time. */
  hurtGrace: number;
  /** Hard cap on any enemy's own speed (units/s, before its division kick). Owner: lower enemy top speed. */
  enemyMaxSpeed: number;
  /**
   * Traps lure duplicates within trapLure units of their edge: the closer, the more a following
   * duplicate leans toward the trap (up to trapLean of the way) and the likelier it breaks off and
   * wanders into it (up to trapLureRate times a second at the edge).
   */
  trapLure: number;
  trapLean: number;
  trapLureRate: number;

  // --- Mutations (owner, 2026-12-02: the rules are confirmed; every number here is a PROPOSAL) ---
  /** Carriers, toxic cells and traps appear from this level (and only once enemies are on, enemyStartLevel). */
  mutationStartLevel: number;
  /** Carriers appear only while the group has at least this many duplicates (big enough to fight one). */
  carrierMinGroup: number;
  /** Carriers kept around the player (a density, no timer; they refill as you travel): carrierBase + carrierPerLevel per level after the start, at most carrierMax. */
  carrierBase: number;
  carrierPerLevel: number;
  carrierMax: number;
  /** Carrier radius range, times the largest enemy size stage's base radius (clearly larger than a normal enemy). */
  carrierSize: [number, number];
  /** Carrier wander speed (units/s): slow. */
  carrierSpeed: number;
  /**
   * Carrier health in "attacker-seconds" (each duplicate touching it takes carrierDamage a second off),
   * from its size (owner): carrierHpPerSize x (radius / its stage's base radius)^2.
   */
  carrierHpPerSize: number;
  /**
   * Feeding on a carrier (owner, 2026-12-02): when the main cell comes within carrierEngage units of a
   * carrier's edge, the duplicates surround it and feed. Moving away from it faster than
   * carrierFleeSpeed (units/s), or further than carrierLeash units, calls them back.
   */
  carrierEngage: number;
  carrierFleeSpeed: number;
  carrierLeash: number;
  /** Hunger relieved per second for each duplicate feeding, and meter gained per hp when it dies. */
  carrierFeed: number;
  carrierMeterPerHp: number;
  carrierDamage: number;
  /** How fast a carrier wears down a duplicate touching it (fraction of the cell a second; 1 = dead). Wear heals at carrierHarmHeal a second. */
  carrierHarm: number;
  carrierHarmHeal: number;
  /** Share of the main cell's births each written DNA leaf accounts for (owner: 25%), and each hyper-mutation (owner: 50%). The rest are plain. */
  leafBirthShare: number;
  hyperBirthShare: number;
  /** Toxic cells wanted around the player (scaled by the area shown like prey), and their size range (times the stage base radius). */
  toxicBase: number;
  toxicPerLevel: number;
  toxicMax: number;
  toxicSize: [number, number];
  /** Toxic cells drift toward a duplicate within toxicSight units, slowly (toxicSpeed). */
  toxicSight: number;
  toxicSpeed: number;
  /** Spitters (gameplay update 2, proposals): toxic cells that keep their distance and shoot toxin. They arrive from this reorganize on, spitterBase + one more per spitterEvery reorganizes, at most spitterMax. */
  spitterTier: number;
  spitterEvery: number;
  spitterMax: number;
  /** Range (units) they shoot from, seconds between shots, glob speed (units/s), life (s) and size (units). */
  spitRange: number;
  spitCooldown: number;
  spitSpeed: number;
  spitLife: number;
  spitSize: number;
  /** Hyper levels (gameplay update 2): kills by duplicates carrying a hyper-mutation needed for its level 1, 2 and 3. Lancet's reach (times its radius). */
  hyperLevelKills: [number, number, number];
  lanceReach: number;
  /** Coral: armour charge rate (times a shell's). Happy Frenzy: enemies up to this many times its size. Ravager: every Nth birth withers. */
  reefRate: number;
  pickyRatio: number;
  ravageEvery: number;
  /** The spit is a thick spray (owner 2026-12-09: not bullets): for `spitSprayTime` seconds it pours `spitSprayRate` drops a second in a cone of +-spitSpread radians; each drop is `spitDrop` of the glob size, slows in the water and lasts `spitSprayLife` seconds. */
  spitSprayTime: number;
  spitSprayRate: number;
  spitSpread: number;
  spitDrop: number;
  spitSprayLife: number;
  /** Mimics (gameplay update 2, proposal): a hunter disguised as food. It first appears at this reorganize, and then one more every `mimicEvery`, to `mimicMax`. */
  mimicTier: number;
  mimicEvery: number;
  mimicMax: number;
  /** Distance (screen units) at which a hidden mimic springs on a cell it can eat; seconds a mimic stays exposed after Glow's light last reached it. */
  mimicSpring: number;
  mimicLit: number;
  /** Thieves (gameplay update 2, proposal): a small prey-like cell that grabs a healthy duplicate and drags it away from the main cell. First at this reorganize, one more per `thiefEvery`, to `thiefMax`. */
  thiefTier: number;
  thiefEvery: number;
  thiefMax: number;
  /** How far (screen units) it notices a duplicate, its speed, and seconds it can carry one before the duplicate is lost. */
  thiefSight: number;
  thiefSpeed: number;
  thiefHold: number;
  /** Traps (still toxic patches) wanted around the player, and their radius range (units, times the largest size stage). */
  trapBase: number;
  trapPerLevel: number;
  trapMax: number;
  trapRadius: [number, number];
  /** Seconds an infected duplicate lives before the toxin kills it. */
  toxicLifetime: number;

  /**
   * Reorganizing fixes the group's mutations as permanent buffs for every later duplicate, at this
   * fraction of the mutant's own strength. Genes do not stack (owner): one copy or many, once or
   * again, the same buff.
   */
  fixedStrength: number;
  /** Toxin spreading between duplicates: chance per second while a toxic one touches a healthy one (times 1 + contagion). */
  spreadRate: number;
  /** "Touching" for spreading: centres closer than this many times the two radii added. */
  spreadRange: number;
  /** Ranges (units) of slowing enemies, curing toxic duplicates and being drawn to threats. */
  slowRange: number;
  cleanseRange: number;
  attractRange: number;
  /** Seconds a freeze lasts. */
  freezeTime: number;
  /** Duplicates' sizes vary by up to this fraction either way (owner: a little more variety). */
  duplicateSizeVariety: number;
  /** Seconds a duplicate that resisted an infection cannot be infected again. */
  resistTime: number;
  /** Ranges the random mutations' bonuses and debuffs are drawn from (see Mutations.ts). */
  mutationRanges: MutationRanges;
  /** A hunter that eats a spiked duplicate shrinks to this fraction of its size and backs off. */
  spikedShrink: number;
  /** Floors and caps so toxic genes never end the stage: hunger, speed and growth multipliers, starving point. */
  maxHungerMul: number;
  minSpeedMul: number;
  minAppetiteMul: number;
  minStarveAt: number;
  // --- Final hybrids and hyper-mutations (entry 116; all proposals) ---
  /** Entry 117 (owner): the main cell grows on screen with each reorganize, by this much per level (mass growth). */
  mainGrowPerLevel: number;
  /** Entry 117: the most the main cell grows that way (times its normal size). */
  mainGrowMax: number;
  /** Entry 117 (owner): the Leviathan is much larger on screen; times sqrt(mass). */
  leviathanScale: number;
  /** Entry 117 (owner): no reorganizing once the final hybrid has formed. */
  noFuseAfterFinal: boolean;
  /** The final hybrid calls the boss at once, with tiers on or off (owner 2026-12-14). */
  bossOnFinal: boolean;
  /** Leviathan: most mass it can hold (1 = a normal main cell; size grows with the square root). */
  leviathanMassMax: number;
  /** Leviathan: mass a bite takes (scaled by the biter's size). */
  leviathanBite: number;
  /** Leviathan: mass lost per second on its own. */
  leviathanDrain: number;
  /** Leviathan: mass gained per point of food value eaten. */
  leviathanEat: number;
  /** Leviathan right click: seconds the wide mouth stays open. */
  engulfTime: number;
  /** Leviathan: seconds between engulfs. */
  engulfCooldown: number;
  /** Leviathan: how fast the open mouth draws things in (units/s). */
  engulfPull: number;
  /** Spear right click: furthest the wedge lunges (units). */
  spearReach: number;
  /** Spear: seconds the lunge lasts before the wedge flows back. */
  spearTime: number;
  /** Spear: seconds between lunges. */
  spearCooldown: number;
  /** Garden: how far from the planted spot duplicates count as planted (units). */
  gardenRange: number;
  /** Garden: hunger removed per second while planted. */
  gardenFeed: number;
  /** Garden: cure progress per second for infected duplicates while planted. */
  gardenCure: number;
  /** Mirror: how fast the mirror point follows you (per second). */
  mirrorFollow: number;
  /** Mirror: furthest the mirror point trails behind you (units). */
  mirrorMaxLag: number;
  /** Mirror: seconds between swaps. */
  mirrorCooldown: number;
  /** Pandemic right click: how far a burst infects enemies (units). */
  outbreakRange: number;
  /** Pandemic: seconds until an infected enemy dies and becomes your duplicate. */
  outbreakTime: number;
  /** Infected (gameplay update, proposals): chance per second an infected enemy passes it to one touching it (doubled while an Outbreak lives), and the gap that counts as touching. */
  infectSpread: number;
  infectGap: number;
  /** Pandemic: seconds between outbreaks. */
  outbreakCooldown: number;
  /** Blight: hunger removed per second while riding. */
  blightFeed: number;
  /** Blight: extra hunger per second without a mount. */
  blightStarve: number;
  /** Blight: how far a duplicate looks for an enemy to ride (units). */
  blightReach: number;
  /** Blight: how fast ridden enemies are steered toward you (units/s). */
  blightSteer: number;
  /** Blight: seconds between harvests. */
  harvestCooldown: number;
  /** Hyper-mutation auras (sanctuary, reef, mend, rabid): range (units). */
  hyperAura: number;
  /** Fortress: how near a hunter must come before it walls up (units). */
  wallSense: number;
  /** Fortress: seconds a wall lasts. */
  wallTime: number;
  /** Fortress: seconds between walls. */
  wallCooldown: number;
  /** Angler: seconds a decoy lasts. */
  decoyTime: number;
  /** Angler: seconds between decoys. */
  decoyCooldown: number;
  /** Harpoon and Happy Parasite: how far they reach for an enemy to cling to (units). */
  towReach: number;
  /** Harpoon: share of its size a clung-to enemy loses per second. Happy Parasite: the same (latchDrain), and how much it feeds the group per second (latchFeed). */
  clingShrink: number;
  latchDrain: number;
  latchFeed: number;
  /** An enemy drained below this radius (units) dies (Harpoon, Happy Parasite, Clam). */
  clingKillBelow: number;
  /** Bloodletter: seconds an enemy bleeds. */
  bleedTime: number;
  /** Bloodletter: share of its size a bleeding enemy loses per second, and hunger the group loses per second per bleeding enemy. */
  bleedRate: number;
  bleedFeed: number;
  /** Burr: spiked spores it bursts into when it dies. */
  burrSpores: number;
  /** Pearl: how far hunters are drawn to it (units). */
  pearlLure: number;
  /** Coral: how far strays are called home (units). */
  reefReach: number;
  /** Clam: seconds a hunter is held. */
  clampTime: number;
  /** Clam: seconds between clamps; share of its size a held hunter loses per second, and group feeding per second. */
  clampCooldown: number;
  clampDrain: number;
  clampFeed: number;
  /** Cocoon and Seedbed: how near an enemy sets them off (units), spores per launch, launch speed (units/s), seconds a spore lasts, seconds between launches, lure range (units). */
  baitSense: number;
  baitCount: number;
  baitSpeed: number;
  baitTime: number;
  baitCooldown: number;
  baitLure: number;
  /** Hive: hunger moved from its host to it per second. Rabid: average seconds between attacks. */
  hiveDrain: number;
  rabidCooldown: number;
  /** Mender (owner 2026-12-05): how fast hunger evens out between nearby duplicates (share per second, 0..1). */
  mendRate: number;
  /** Halo (owner 2026-12-05): how fast it draws a toxic enemy in (units/s). */
  haloPull: number;
  /** Antibody (owner 2026-12-08): toxic enemies within repelRange x strength of it are pushed away at up to repelSpeed (units). Proposals. */
  repelRange: number;
  repelSpeed: number;
  /** Mantle: toxic enemies cannot come nearer than this to its edge (units). Proposal. */
  mantleRange: number;
  /** Antibody pairs (gameplay update part two; all proposals). Vaccine: seconds of immunity it gives, and between uses. */
  vaccineTime: number;
  vaccineCooldown: number;
  /** Serum: seconds between cures. */
  serumCooldown: number;
  /** Beacon: reach (units), pull speed (units/s), and how far beyond itself (away from you) it gathers them (units). */
  beaconRange: number;
  beaconPull: number;
  beaconOffset: number;
  /** Phage: drain rate on a toxic enemy it touches (fraction of size per second) and food it gives the group. */
  phageDrain: number;
  phageFeed: number;
  /** Inoculum: seconds between puffs, and how much of a toxic enemy's size a puff strips. */
  inoculumCooldown: number;
  inoculumShrink: number;
  /** Enemy states (gameplay update; numbers are proposals). Gathered: an enemy with this many others within this gap of its rim, and how fast it then moves. */
  gatherGap: number;
  gatherCount: number;
  gatheredSlow: number;
  /** Exposed: seconds it lasts after Harpoon or Clam lets go, and how much more drains and Quils take from it. */
  exposedTime: number;
  exposedDamage: number;
  /** Support-pair abilities (owner 2026-12-08: small abilities; every number a proposal). */
  /** Lumen: how dark the shadow boss can make the level while one lives (1 = fully). */
  lumenDark: number;
  /** Siren: seconds between whirlpools, how far it looks for enemies, how long a whirlpool lasts, its reach and pull. */
  sirenCooldown: number;
  sirenSense: number;
  whirlTime: number;
  whirlRange: number;
  whirlPull: number;
  /** Firefly: seconds between lure spores and how many it launches. */
  fireflyCooldown: number;
  fireflyCount: number;
  /** Wisp: how far its lights reach, how fast they drain a bleeding enemy, and the food they give. */
  wispRange: number;
  wispDrain: number;
  wispFeed: number;
  /** Weaver: seconds an enemy crossing the net is held, and before the net can hold it again. */
  netHold: number;
  netCooldown: number;
  /** Strangler: drain on held enemies near it, food, and the short hold on what it touches (with its cooldown). */
  strangleDrain: number;
  strangleFeed: number;
  strangleHold: number;
  strangleCooldown: number;
  /** Mycelium: spores that sprout where a linked duplicate falls. */
  sproutSpores: number;
  /** Lamprey: drain and food while riding a bleeding enemy. */
  rideDrain: number;
  rideFeed: number;
  /** Tick: how far a tick jumps from a kill to the next enemy. */
  tickJump: number;
  /** Puffball: seconds between clouds, how far it looks, how close enemies must be to count as a clump (and how many), the burst reach and the size it strips. */
  puffCooldown: number;
  puffSense: number;
  puffClumpRange: number;
  puffClump: number;
  puffBurst: number;
  puffShrink: number;
  /** Quils (owner 2026-12-05): how far it shoots, in its own radii. */
  quillRange: number;
  /** Quils: seconds between shots. */
  quillCooldown: number;
  /** Quils: how much of a hit enemy's size a shot strips (fraction). */
  quillShrink: number;
  /** Quils: a hit enemy under this much of the shooter's radius dies outright. */
  quillKillBelow: number;
}

export const DEFAULT_ORIGIN: Readonly<OriginConfig> = {
  baseRadius: 18,
  levelGrowth: 0.55, // was 0.8; owner: grow less on reorganizing (2026-12-02)
  minSizeFrac: 0.5,
  startGrowth: 0.3,
  fuseGrowth: 0, // was 0.6; owner 2026-12-07: the fused mass is your new minimum

  nutrientRadius: 5,
  nutrientDensity: 2.6, // was 4.3; owner 2026-12-08: less food, in fewer, bigger patches (proposal)
  clusterSize: 9, // was 6
  sparseChunkChance: 0.55, // was 0.35
  clusterSpread: 55,
  nutrientsPerLevel: 1.5, // was 2
  nutrientRespawn: 1.0,
  chunkSize: 600,
  nutrientDrift: 8,

  divisionCostBase: 5, // was 6; owner 2026-12-04 (entry 99): a little easier to duplicate yourself
  divisionCostPerLevel: 2.5, // was 3; same
  maxCells: 101, // includes the main cell: 100 duplicates at most (owner 2026-12-04; was 51, before that 21)

  followSpring: 70,
  followCarry: 0.55, // entries 111–112 (proposal): the group flows with you instead of dragging behind (each movement style sets its own)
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

  hungerRates: [0, 1 / 56, 1 / 40, 1 / 32, 1 / 28],
  wanderHungerMul: 1.6,
  driftStart: 0.4,
  rejoinBelow: 0.25,
  eatRelief: 0.6,
  forageSpeed: 120,
  wanderTurn: 2.5,
  minWander: 2.5,
  reattachRadius: 110,
  reattachGrace: 6,

  reorganizeNeed: 25,
  reorganizeNeedPerLevel: 15,
  autoFirstFuse: false,
  fuseNeedsMutation: false, // owner 2026-12-08: you can reorganize without mutations again (was true)
  thresholds: true,
  thresholdRatio: 10, // first threshold: 10x the starting top (owner 2026-12-08: much higher than 3.33)
  thresholdGrowth: 1.15,
  thresholdCap: 0.5,
  massCap: 10000,
  formationGrow: 0.35,
  bigSlow: 0.12,
  bigSlowMin: 0.75, // after a crossing, at most half the next threshold, so the next reorganize cannot cross straight away (proposal 2026-12-08)
  dupCapBase: 50,
  dupCapPer: 25,
  dupCapMax: 250,
  autoFuseDelay: Infinity,
  holdTime: 0.6,
  holdDelay: 0.15,
  holdTease: 0, // (was 0.25: a half-drawn group that cannot fuse looked like a glitch; owner 2026-12-03)
  holdDrawIn: 0.92,
  gatherCooldown: 4,
  huddleSqueeze: 0.35,
  huddleTime: 1.6,
  hunterIgnoreBelow: 1, // hunters only hunt you while you have duplicates (owner 2026-12-03; was 3)

  // Zones and currents (milestone 3): all numbers are proposals.
  zonesOn: true,
  zoneSize: 4000,
  zoneBorder: 0.18,
  zoneOdds: { light: 0.3, dark: 0.45, toxic: 0.25 },
  // Owner 2026-12-04, second logged playtest (log entry 100; rules decided, numbers proposals):
  // light = abundant food and prey, very few enemies, few carriers but more of them antidotes;
  // dark = slightly fewer enemies (hunters most), more carriers, lots of prey;
  // toxic = the most carriers, slightly fewer enemies than dark, no food, very little prey, no antidotes.
  // Were food 1.65/0.375/0.75, prey 0.075/1.2/0.6, hunters 0.09/1.125/0.975, carriers 0.075/0.45/1.2, antidotes 20% everywhere.
  zoneFood: { light: 2.2, dark: 0.375, toxic: 0 },
  // Entry 104 (owner): toxic zones easy to grow in: lots of prey (was 0.15) and lots of smaller hunters (was 0.7).
  zonePrey: { light: 1.4, dark: 1.6, toxic: 1.8 },
  zoneHunters: { light: 0.06, dark: 0.85, toxic: 0.95 },
  zoneHunger: { light: 0.15, dark: 1, toxic: 1 },
  zoneHunterSize: { light: 1, dark: 1, toxic: 0.55 },
  toxicWaterInfect: 0, // was 0.07; owner 2026-12-07: being in a toxic zone does not spread toxicity by itself
  bigPreyHpPerSize: 1.2,
  bigPreyHeld: 0.2,
  zoneCarriers: { light: 0.35, dark: 0.8, toxic: 1.5 },
  zoneToxic: { light: 0, dark: 0.1125, toxic: 1.5 },
  zoneAntidote: { light: 3.5, dark: 1, toxic: 0 }, // x antidoteChance 0.2: 70% / 20% / none
  zoneSpawnTries: 3,
  currentsOn: true,
  currentSpeed: 320, // was 150; owner 2026-12-03: currents should be more powerful
  currentWidth: 0.09,
  currentScale: 1800,
  currentShare: 0.55,
  currentPushMain: 1,
  currentPushOthers: 1,
  currentPushFollow: 1.4, // owner: currents should definitely push your duplicates away
  currentSweepRate: 0.5,

  lureRange: 340,
  lureSpeed: 120,
  magnetRange: 320,
  magnetSpeed: 170,
  sporeHatch: 5,
  frenzyRange: 900,
  frenzySpeed: 480,
  frenzyTwitchRate: 5,
  frenzyTwitch: 260,
  bloatSpring: 0.35,
  bloatSway: 0.2,
  bloatDrag: 2.5,
  frenzyEatRatio: 0.7,
  frenzyBite: 0.85,
  frenzyBiteEvery: 0.8,
  frenzyCalm: 6,
  parasiteSize: 0.45,
  parasiteAloneHunger: 5,
  parasiteAloneLife: 10,
  parasiteBreed: 18,
  tendrilLink: 140,
  tendrilHungerPer: 0.06,
  tendrilHungerMax: 0.6,
  dnaMax: 6,
  predatorRange: 500,
  predatorMax: 3,
  predatorFeed: 0.2,
  lanternLure: 2.5,
  bloomSpores: 3,
  bloomLife: 20,
  bloomLure: 300,
  bloomLureSpeed: 140,
  bloomKills: 2,
  symbioteBreed: 18,
  symbioteHunger: 0.7,
  symbioteFloor: 0.3,
  symbioteShare: 0.5,
  toxicScaleBase: 0.5,
  toxicScaleShare: 1,
  idleSpeed: 40,
  idleDelay: 0.6,
  idleForageRange: 320,
  idleForageSpeed: 260,
  fuseDuration: 0.35, // (was 0.9; the hold now draws the group in first, about 1.1 s in all; owner 2026-12-03)
  goal: Infinity, // owner 2026-12-03: no points ending any more (the boss is the stage's climax); tests may set one
  sizeLevelCap: 6,
  massGrowth: true,
  tiers: true,
  // Owner 2026-12-07: food 15-25, prey 20-50, hunters 50-200, carriers 400-600. Giants and toxic cells: proposals.
  spawnMass: { food: [15, 25], prey: [20, 50], hunter: [50, 200], carrier: [400, 600], giant: [450, 900], toxic: [30, 70], trap: [250, 500] }, // trap: proposal, about 1.3 to 1.9 times your starting size
  cellSize: 0.855,
  tierGrowth: { food: 1.1, prey: 1.2, hunter: 1.3, carrier: 1.3, giant: 1.3, toxic: 1.3, trap: 1.1 }, // owner: food 1.1x, prey 1.2x, enemies 1.3x per tier (carriers, giants, toxic counted as enemies: proposal)
  olderRangeShare: 0.5, // proposal
  carrierHpPerMass: 0.024, // proposal: a 500 carrier takes 12 attacker-seconds, about as before
  giantHpPerMass: 0.02, // proposal
  // Owner 2026-12-04: only things far smaller than you clump (was 0.3 and 0.08), so you meet and eat
  // the things you outgrew for longer and feel bigger.
  outgrownBelow: 0.12,
  fadeBelow: 0.035,
  clumpRange: 260,
  clumpPull: 70,
  foodFadeBelow: 0.3,

  deathDuration: 0.6,

  hunterSpeedRange: [0.7, 1.25], // was [0.7, 1.4]; owner: lower enemy top speed
  enemyLevelGrowth: 0,
  enemySpeedPerLevel: 0.1, // was 0.15; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  enemyStartLevel: 0,
  preyBase: 18, // was 34; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  preyPerLevel: 1,
  preyMax: 60, // was 120; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  preySize: [0.25, 0.85],
  preyWanderSpeed: 35, // was 45; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  preyFleeSpeed: 170, // was 230; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  preyFleeRange: 230,
  hunterStartLevel: 0,
  hunterBase: 6, // was 12; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  hunterPerLevel: 1, // was 2; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  hunterMax: 25, // was 50; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  hunterSize: [0.9, 1.8], // was [0.9, 2.5]; owner 2026-12-07: big enemies are giants now (proposal: hunters up to 1.8)
  giantChance: 0.12, // was 0.04; proposal: giants replace the big hunters, so a few more of them
  giantSize: [2.4, 5], // was [3.5, 6]; proposal
  giantHpPerSize: 1.6, // proposal: a little less than a carrier (2.1)
  giantShrink: 0.45, // proposal
  siegeTime: 5, // proposal
  siegeWithers: 2, // owner: "a couple"
  siegeGrow: 1.12, // proposal: "slightly"
  siegeRepel: 2.5, // proposal
  clumpChance: 0.3, // was 0.45
  spreadTries: 7,
  guardChance: 0.35,
  guardFood: 9,
  guardLeash: 140,
  clumpMax: 5,
  clumpSpread: 70,
  enemyActiveRange: 2.2,
  enemyDivideInterval: [10, 20], // was [6.5, 13.5]; owner 2026-12-04: divide less often
  enemyMaxGenerations: 2, // owner 2026-12-04: a maximum of enemy divisions (number a proposal)
  preyCap: 300,
  divideShootSpeed: 900,
  divideShootChance: 0.1, // owner 2026-12-04 (playtest, entry 99): "90% of the time just a normal duplication"; was always
  zoomExponent: 0.8,
  cameraCloser: 1.12,
  hunterWanderSpeed: 55, // was 70; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  hunterChaseSpeed: 230, // was 310; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  hunterSight: 360, // was 420; owner 2026-12-04 (entry 99): slightly less range
  hunterDivideAfter: 2, // breeders
  duplicateScale: 0.75,
  hyperMassScale: 1.8, // owner 2026-12-08: slightly bigger again (was 1.5)
  antidoteChance: 0.2,
  antidoteShards: 5,
  antidoteShardSize: 0.8,
  antidoteShardSpeed: 300,
  bossPoints: 5000,
  bossSize: 16, // was 11; owner: even bigger
  bossSpeed: 170, // was 230; owner: somewhat slow
  bossHp: 100,
  bossOrbitEdge: 1,
  bossOrbitSpeed: 120, // was 70 (did not complete circles); a full circle in about 25 s on a 1600x900 screen
  bossFollowGain: 1.4,
  bossFollowAccel: 2.2,
  bossFollowBase: 90,
  bossFollowCarry: 0.85,
  bossFollowMatch: 1.15,
  bossLoseAt: 3.2,
  bossStompRate: 0.8,
  bossStompLow: 0.15,
  bossMinionMass: [50, 350], // owner 2026-12-10
  bossMinionSize: [0.7, 1.6], // owner: different sizes, larger in general (below ~0.87 you can eat them)
  bossMinionSpeed: 330,
  minionSwarmRange: 320,
  minionHpPerSize: 2.5,
  minionHarm: 0.3,
  bossTypes: ['toxic', 'shielded', 'shadow'],
  bossTypeSize: { toxic: 2.4, shielded: 1, shadow: 0.8 }, // the Umbra a little smaller (owner) // owner: 2.4 (was 1.8, then 3) // boss update 3: the Mire very large (owner); was the same for all
  bossTimeLimit: { toxic: 180, shielded: 180, shadow: 180 }, // boss update: the same for all, longer for the phases (was 150 / 120 / 120)
  bossFailLoseGroup: false,
  bossAfter: 1800, // used only with tiers off
  bossTier: 99, // never by tier: the final hybrid calls the boss (owner 2026-12-14, bossOnFinal); was 6
  bossRelSize: 8, // proposal: 8x your radius
  bossGift: 5,
  bruteCarry: 1,
  bossTypeSpeed: { toxic: 1, shielded: 1, shadow: 1 }, // boss update: the same for all (the Mire was 0.4, its minions too)
  shieldReach: 2,
  shadowSight: 0.42,
  glowSight: 2.4,
  shadowHide: 1.25,
  shadowDartSpeed: 1400, // owner: you cannot outrun it (top speed 1060)
  bossAttackTime: 20, // owner: longer phases (was 12)
  bossAttackDelay: 1.2,
  bossCycles: 3,
  bossShrinkTo: 0.35,
  bossIntroFrom: 1.9,
  bossIntroMax: 14,
  introStomp: 1.8,
  huntSpeed: 650,
  huntFrom: 1.5,
  sneakSpeed: 0.7,
  attackSwitch: 10, // was 6
  mireIntro: 12, // owner: 10-15 s
  mireForm: 6,
  sludgeSpeed: 0.4,
  mireSpitEvery: 3,
  sprayThrow: 3, // throws per volley (1 more per split), each a clump of clumpSize small splashes
  mireMaxBodies: 4, // owner
  mireWaves: [
    { count: 8, size: [0, 0.25] },
    { count: 5, size: [0.25, 0.6] },
    { count: 3, size: [0.6, 1] },
  ], // proposal: a swarm of small ones, then fewer, bigger ones
  mireWaveGap: 12,
  umbraIntro: 13,
  umbraOff: 1.12,
  wanderSpeed: 90,
  bulwarkRing: 4.2, // proposal
  bulwarkHeal: 0.012,
  bulwarkHealMax: 1.5,
  guardSize: 4.5,
  guardRing: 0.85,
  guardHp: 22,
  guardTime: 16,
  guardKnock: 900,
  guardWithers: 3,
  guardNutrients: 32,
  guardRegift: 3,
  beamEvery: 1.8,
  beamCount: 5,
  beamWarn: 0.8,
  beamFire: 0.25,
  beamTrail: 1.4,
  beamWidth: 1.3,
  beamKills: 2, // owner
  bubbleBounce: 900, // proposal
  umbraLead: 0.35,
  umbraEdge: 0.82,
  umbraShift: 1.1,
  umbraShiftSpeed: 1200, // was 1800 (owner: slower)
  umbraStalkSpeed: 900,
  umbraCircle: 0.55,
  umbraSwoop: 1.2,
  umbraLeave: 2.5,
  umbraWarn: 0.75, // owner: quick (was 0.35, then a little more warning; the others warn 0.9 s)
  umbraDartSpeed: 1600, // was 2200 (owner: slower, easier to avoid)
  umbraLungeEvery: 1.8,
  flurryCount: 3,
  flurryGap: 0.8,
  umbraMinionHp: 1.6,
  umbraMinionSpeed: 1.2,
  umbraWaves: [
    { count: 6, size: [0, 0.3] },
    { count: 4, size: [0.3, 0.7] },
    { count: 3, size: [5, 6], giant: true }, // owner: a final wave of three giants (about 3.5x your size)
  ],
  giantFuse: 15,
  giantHp: 16,
  giantBlast: 2.6,
  mireBudEvery: 0.15,
  spillTime: [15, 20], // owner
  coreBlock: 0.7,
  mireSeat: 0.62,
  mireDrift: 40,
  mireTurn: 0.05,
  ringAt: 2.64, // owner: the inside 3x wider than at first (0.88); round the Mire
  ringBand: 0.35,
  ringWither: 5, // owner: 5 seconds
  clumpSize: 5,
  mireClump: 4.5,
  bubbleEvery: 2.2, // owner: quicker attacks (all about 0.7x)
  bubbleCount: 3, // owner: fewer, quicker (was 5 at 160)
  bubbleSize: 3,
  bubbleSpeed: 300,
  bubbleForm: 0.6,
  mireHarder: 0.8,
  snareEvery: 1.5,
  snareCount: 4,
  snareSize: 2.2,
  snareTime: 1.1,
  bossZoom: 0.62, // was 0.72 (owner: out a little more)
  sprayEvery: 1.25,
  sprayCount: 3,
  sprayFall: 1.3,
  spraySize: 3.6, // was 2.4 (owner: a little bigger; the camera is further out now)
  spraySpread: 9,
  sprayLinger: 0.8,
  waveEvery: 4,
  waveSpeed: 380,
  waveWidth: 1.4,
  waveGap: 40,
  lungeEvery: 1.8,
  lungeWarn: 0.9,
  lungeMax: 2.2, // the slower Umbra dash still crosses the whole screen
  lungeLurk: 0.8,
  breederChance: 0.35,
  breederSizeMul: 1.25, // was 1.6; owner 2026-12-07: big enemies are giants, so a breeder stays hunter-sized (proposal)
  breederSpeedMul: 0.4,
  breederDivideMul: 0.4,
  chaserSizeMul: 0.75,
  chaserDivideMul: 4,
  chaserDivideAfter: 5,
  hunterCap: 140,
  hunterAreaExponent: 0.85,
  preyAreaExponent: 0.55,
  spawnDistance: 900,
  despawnDistance: 1900,
  enemySpawnInterval: 0.6,
  eatRatio: 1.15,
  mealMassScale: 1,
  mealSwellMax: 1.5,
  preyValue: 14,
  hunterValue: 6,
  hurtLoss: 0.5,
  hurtGrace: 3,
  enemyMaxSpeed: 320, // was 420; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  trapLure: 200,
  trapLean: 0.25,
  trapLureRate: 1.2,

  // Mutations (proposals; see the interface above).
  mutationStartLevel: 0, // owner 2026-12-02: everything appears immediately (was 1)
  carrierMinGroup: 0, // owner: immediately (was 4)
  carrierBase: 2, // was 3; owner 2026-12-08: spread out
  carrierPerLevel: 0.75, // was 0.5
  carrierMax: 4, // was 6
  carrierSize: [1.8, 3.4],
  carrierSpeed: 22,
  carrierHpPerSize: 2.1,
  carrierEngage: 140,
  carrierFleeSpeed: 380,
  carrierLeash: 650,
  carrierFeed: 0.08,
  carrierMeterPerHp: 1,
  carrierDamage: 1,
  carrierHarm: 0.18,
  carrierHarmHeal: 0.05,
  leafBirthShare: 0.25,
  hyperBirthShare: 0.5,
  toxicBase: 2, // was 3
  toxicPerLevel: 1,
  toxicMax: 5, // was 8; owner 2026-12-08 gameplay update: fewer, slower enemies (proposal)
  toxicSize: [0.5, 0.9],
  toxicSight: 320,
  toxicSpeed: 55,
  spitterTier: 2,
  spitterEvery: 2,
  spitterMax: 2,
  spitRange: 380,
  spitCooldown: 3.5,
  spitSpeed: 520, // was 240; the spray's drops slow in the water
  spitLife: 2.4,
  spitSize: 9,
  hyperLevelKills: [40, 120, 300],
  lanceReach: 1.15,
  reefRate: 1,
  pickyRatio: 1,
  ravageEvery: 2,
  spitSprayTime: 0.55,
  spitSprayRate: 75,
  spitSpread: 0.2,
  spitDrop: 0.45,
  spitSprayLife: 1.5,
  mimicTier: 1,
  mimicEvery: 2,
  mimicMax: 3,
  mimicSpring: 90,
  mimicLit: 0.6,
  thiefTier: 3,
  thiefEvery: 3,
  thiefMax: 2,
  thiefSight: 300,
  thiefSpeed: 230,
  thiefHold: 7,
  trapBase: 1, // was 2
  trapPerLevel: 1,
  trapMax: 5, // was 9
  trapRadius: [55, 110],
  toxicLifetime: 45,
  fixedStrength: 0.35,
  spreadRate: 0.08, // was 0.12; owner: toxin spreads slightly slower
  spreadRange: 1.4,
  slowRange: 220,
  cleanseRange: 200,
  attractRange: 280,
  freezeTime: 2.5,
  duplicateSizeVariety: 0.2,
  resistTime: 3,
  mutationRanges: DEFAULT_RANGES,
  spikedShrink: 0.65,
  maxHungerMul: 2.5,
  minSpeedMul: 0.5,
  minAppetiteMul: 0.5,
  minStarveAt: 0.6,
  // Final hybrids and hyper-mutations (entry 116; proposals).
  mainGrowPerLevel: 0.04, // was 0.2; owner 2026-12-07: only a very slight zoom-in per reorganize
  mainGrowMax: 2.6,
  leviathanScale: 3.5,
  noFuseAfterFinal: true,
  bossOnFinal: true,
  leviathanMassMax: 5,
  leviathanBite: 0.12,
  leviathanDrain: 0.012,
  leviathanEat: 0.015,
  engulfTime: 1.2,
  engulfCooldown: 5,
  engulfPull: 900,
  spearReach: 700,
  spearTime: 0.9,
  spearCooldown: 3.5,
  gardenRange: 420,
  gardenFeed: 0.05,
  gardenCure: 0.12,
  mirrorFollow: 0.6,
  mirrorMaxLag: 600,
  mirrorCooldown: 1.5,
  outbreakRange: 220,
  outbreakTime: 5,
  infectSpread: 0.6,
  infectGap: 15,
  outbreakCooldown: 8,
  blightFeed: 0.04,
  blightStarve: 0.01,
  blightReach: 420,
  blightSteer: 70,
  harvestCooldown: 6,
  hyperAura: 260,
  wallSense: 260,
  wallTime: 3,
  wallCooldown: 9,
  decoyTime: 5,
  decoyCooldown: 10,
  towReach: 380,
  clingShrink: 0.25,
  latchDrain: 0.12,
  latchFeed: 0.03,
  clingKillBelow: 3,
  bleedTime: 5,
  bleedRate: 0.06,
  bleedFeed: 0.02,
  burrSpores: 3,
  pearlLure: 320,
  reefReach: 500,
  clampTime: 2.5,
  clampCooldown: 6,
  clampDrain: 0.15,
  clampFeed: 0.04,
  baitSense: 300,
  baitCount: 3,
  baitSpeed: 220,
  baitTime: 8,
  baitCooldown: 9,
  baitLure: 260,
  hiveDrain: 0.02,
  rabidCooldown: 14,
  mendRate: 0.6,
  haloPull: 90,
  repelRange: 120,
  repelSpeed: 120,
  mantleRange: 140,
  vaccineTime: 6,
  vaccineCooldown: 10,
  serumCooldown: 12,
  beaconRange: 260,
  beaconPull: 70,
  beaconOffset: 160,
  phageDrain: 0.35,
  phageFeed: 0.4,
  inoculumCooldown: 8,
  inoculumShrink: 0.5,
  gatherGap: 40,
  gatherCount: 2,
  gatheredSlow: 0.7,
  exposedTime: 4,
  exposedDamage: 2,
  lumenDark: 0.45,
  sirenCooldown: 9,
  sirenSense: 320,
  whirlTime: 3,
  whirlRange: 200,
  whirlPull: 70,
  fireflyCooldown: 10,
  fireflyCount: 2,
  wispRange: 300,
  wispDrain: 0.12,
  wispFeed: 0.2,
  netHold: 1.5,
  netCooldown: 4,
  strangleDrain: 0.25,
  strangleFeed: 0.3,
  strangleHold: 1,
  strangleCooldown: 5,
  sproutSpores: 2,
  rideDrain: 0.2,
  rideFeed: 0.3,
  tickJump: 280,
  puffCooldown: 8,
  puffSense: 300,
  puffClumpRange: 110,
  puffClump: 3,
  puffBurst: 130,
  puffShrink: 0.4,
  quillRange: 10, // owner 2026-12-08: longer reach (was 6; 10 is a proposal)
  quillCooldown: 0.6,
  quillShrink: 0.4,
  quillKillBelow: 0.6,
};

/**
 * The opening (ORIGIN roadmap milestone 2, revised by the owner 2026-12-03: fog of war, a hunter that
 * takes your first duplicate, a real carrier). The steps are owner-decided; every number here is a
 * proposal. Distances are fractions of the shorter half-screen unless noted, times seconds.
 */
export const OPENING = {
  /** Fog of war: how far you see round your cell at the start, how much further with each step, and round a duplicate (fraction of your sight). */
  sight: 0.28,
  sightGrow: 0.13,
  /** How fast the sight eases to its new size (per second). At the end it opens to the whole screen. */
  sightRate: 2.2,
  dupSight: 0.45,
  /** Seconds the fog takes to fade once the opening is over, and the white cells to take their colour. */
  fogFade: 2.4, // slower (was 1.8)
  colourIn: 1.6,
  /** How far from your cell each new thing appears (out in the fog), and how far inside the screen edge things are kept. */
  appearAt: 0.62,
  keepInside: 0.88,
  /** Sizes relative to your cell: the food (nutrient size), prey, hunter, carrier. */
  foodSize: 1.6,
  preySize: 0.55,
  hunterSize: 0.95, // too big for you to eat, too small to hurt you, until it has taken your duplicate
  hunterShrink: 0.7, // was 0.8 (roadmap 0.21); then it shrinks to this (times your smallest size), and you can eat it
  carrierSize: 1.5,
  /** Your duplicate's size while the hunter is out (so the hunter can eat it, and you can eat the hunter). */
  dupSize: 0.85,
  /** Prey and hunter speed here (their normal speed times this). */
  slow: 0.6,
  /** After you eat the hunter, this long before the new duplicate pops out. */
  popDelay: 1.6, // owner 2026-12-08: the tutorial a little slower (was 1.1)
  /** Seconds one duplicate takes to strip the carrier's armour. */
  carrierSeconds: 2, // (was 4; owner 2026-12-03: a little quicker)
  /** The toxic lesson (proposals): the toxic cell's size and speed (units/s), the longest it takes to arrive, and how long you watch the poisoned duplicate. */
  toxinSize: 1.2,
  toxinSpeed: 110,
  toxinLimit: 6,
  poisonedFor: 2.8, // slower (was 1.8)
  /** The antidote (times your size), its pieces (times your smallest size) and their pace. */
  cureSize: 1.8,
  shardSize: 0.7,
  shardPace: 0.3,
  /** Seconds between the synced pulses that invite the hold. */
  cuePeriod: 1.1,
  /** A step waits this long after the last before its thing appears. */
  pause: 1.5, // slower (was 0.8)
};
