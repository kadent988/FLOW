/**
 * HUNT tuning values. Distances and speeds are in "screen units" (1/1000 of the shorter screen
 * side) like ORIGIN; times are in seconds.
 *
 * Everything here is a first PROPOSAL for the HUNT prototype (Phase 3, milestone 1), to be
 * playtested. Confirmed design: hunt prey to evolve, avoid predators, regression one step at a
 * time with a recovery window, health shown as the fish's vibrancy (no HUD).
 */
/** A kind of small schooling fish the player can eat. */
export interface PreySpecies {
  kind: PreyKind;
  /** How often this kind is picked for a new school, relative to the others. */
  weight: number;
  /** Length as a fraction of the player's step-0 length (min, max). */
  length: [number, number];
  /** School size (min, max). */
  school: [number, number];
  /** Food for eating one. */
  food: number;
  /** Multiplies the flee speed (bigger, rarer fish are a little quicker). */
  flee: number;
}

export type PreyKind = 'sardine' | 'striped' | 'tang';

export interface HuntConfig {
  // --- The player's fish ---
  /** Length of the fish (head to tail tip) at the first evolution step. */
  fishLength: number;
  /** Each evolution step makes the fish this much longer: length x (1 + this x step). */
  lengthPerStep: number;
  /** Food needed to evolve from step i to step i + 1. Its length is the number of evolutions (the last step is the top). */
  stepFood: number[];
  /** The mouth reaches this far in front of the head, as a fraction of the fish length. */
  mouthReach: number;

  // --- Burst ability (left mouse button) ---
  /** The burst is learned at this evolution step (and lost again if the fish regresses below it). */
  burstUnlockStep: number;
  /** Extra speed of a burst, pushed on top of normal swimming along the fish's heading (units per second)... */
  burstSpeed: number;
  /** ...which fades at this rate (per second)... */
  burstFade: number;
  /** ...and each step above the unlock step makes it this much stronger. */
  burstPerStep: number;
  /** Seconds before the next burst at the unlock step, and the shortest it gets at the top step. */
  burstCooldown: number;
  burstCooldownMin: number;

  // --- Health (shown as vibrancy) and regression ---
  /** Health lost per predator bite (health runs from 1 down to 0). */
  biteDamage: number;
  /** Health returns on its own after this long without being bitten... */
  regenDelay: number;
  /** ...at this rate per second. */
  regenRate: number;
  /** Health restored by eating one prey. */
  eatHeal: number;
  /** After a regression the fish cannot be bitten again for this long (the recovery window). */
  recoveryTime: number;
  /** After a regression the progress toward the next step keeps this fraction. */
  regressKeep: number;

  // --- Prey (small schooling fish) ---
  /** Prey kept around the player. */
  preyCount: number;
  /** Size of a school (min, max). */
  schoolSize: [number, number];
  /** Prey length as a fraction of the player's length at step 0 (min, max). They grow a little with the player. */
  preyLength: [number, number];
  preyGrowthPerStep: number;
  /** Cruising speed of a school, and how fast a frightened prey darts (units per second). */
  schoolSpeed: number;
  preyFleeSpeed: number;
  /** Prey flee from the player when it comes this close (units). */
  preyFleeRange: number;
  /** How far a school's members spread around its centre (units). */
  schoolRadius: number;
  /** Food from one prey (used when a species does not say). */
  preyFood: number;
  /** The kinds of schooling fish, and how often each appears. */
  species: PreySpecies[];

  // --- Crabs (on the seabed) ---
  /** Crabs kept around the player. */
  crabCount: number;
  /** Crab width as a fraction of the player's step-0 length (min, max). */
  crabSize: [number, number];
  crabSpeed: number;
  /** Crabs scuttle away (sideways, along the seabed) when the fish comes this close. */
  crabFleeRange: number;
  crabFleeSpeed: number;
  crabFood: number;

  // --- Predators ---
  /** Predators kept around the player: base + perStep x step, at most max. */
  predatorBase: number;
  predatorPerStep: number;
  predatorMax: number;
  /** Predator length as a multiple of the player's current length (min, max). */
  predatorSize: [number, number];
  predatorPatrolSpeed: number;
  predatorStalkSpeed: number;
  /** A predator notices the player within this distance (units). */
  predatorSight: number;
  /** How fast a predator can turn (radians per second); slow turning is what makes dodging possible. */
  predatorTurnRate: number;
  /** A stalking predator lunges when this close (units)... */
  lungeRange: number;
  /** ...after a short visible wind-up (seconds)... */
  lungeWindup: number;
  /** ...in a straight line at this speed for this long... */
  lungeSpeed: number;
  lungeTime: number;
  /** ...then rests (slow) for this long. */
  predatorRest: number;
  /** After biting, a predator loses interest for this long. */
  predatorSated: number;

  // --- World (seen from the side) ---
  /** Greatest depth of the ocean: the surface is at y = 0 and the deepest seabed at this depth (units). */
  depth: number;
  /** How much the seabed rises and falls (units): ridges and reefs come up to this far above the deepest point. */
  seabedRelief: number;
  /** Prey and predators keep this far below the surface and above the seabed (units). */
  surfaceMargin: number;
  bottomMargin: number;
  /** Where the fish starts, as a fraction of the depth. */
  startDepth: number;
  /** Things appear beyond the left or right edge of the screen (this times half the screen width, which allows for the camera sitting off the fish) and are dropped beyond despawnFactor times it. */
  spawnFactor: number;
  despawnFactor: number;
}

export const DEFAULT_HUNT: Readonly<HuntConfig> = {
  fishLength: 90,
  lengthPerStep: 0.25,
  stepFood: [10, 14, 18, 24],
  mouthReach: 0.12,

  burstUnlockStep: 1,
  burstSpeed: 1100,
  burstFade: 5,
  burstPerStep: 0.15,
  burstCooldown: 2.4,
  burstCooldownMin: 1.3,

  biteDamage: 0.4,
  regenDelay: 3,
  regenRate: 0.06,
  eatHeal: 0.05,
  recoveryTime: 4,
  regressKeep: 0.25,

  preyCount: 70,
  schoolSize: [6, 14],
  preyLength: [0.18, 0.3],
  preyGrowthPerStep: 0.15,
  schoolSpeed: 90,
  preyFleeSpeed: 520,
  preyFleeRange: 240,
  schoolRadius: 70,
  preyFood: 1,
  species: [
    { kind: 'sardine', weight: 5, length: [0.16, 0.22], school: [10, 18], food: 1, flee: 1 },
    { kind: 'striped', weight: 3, length: [0.26, 0.34], school: [4, 8], food: 2, flee: 1.1 },
    { kind: 'tang', weight: 2, length: [0.22, 0.28], school: [3, 6], food: 2, flee: 1.15 },
  ],

  crabCount: 8,
  crabSize: [0.38, 0.55],
  crabSpeed: 40,
  crabFleeRange: 220,
  crabFleeSpeed: 170,
  crabFood: 3,

  predatorBase: 1,
  predatorPerStep: 0.75,
  predatorMax: 4,
  predatorSize: [1.7, 2.4],
  predatorPatrolSpeed: 110,
  predatorStalkSpeed: 240,
  predatorSight: 650,
  predatorTurnRate: 2.2,
  lungeRange: 300,
  lungeWindup: 0.45,
  lungeSpeed: 1350,
  lungeTime: 0.5,
  predatorRest: 1.8,
  predatorSated: 5,

  depth: 3000,
  seabedRelief: 700,
  surfaceMargin: 60,
  bottomMargin: 70,
  startDepth: 0.42,
  spawnFactor: 1.6,
  despawnFactor: 3.2,
};
