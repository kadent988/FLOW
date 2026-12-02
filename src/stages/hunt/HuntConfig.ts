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
  /** Too big to swallow before this evolution step. */
  minStep?: number;
  /** Health from eating one, instead of the usual eatHeal. */
  heal?: number;
  /** Cruising speed relative to the other schools. */
  cruise?: number;
  /** Stays near the seabed. */
  low?: boolean;
  /** Small but hostile: it darts in to nip the fish, then backs off. It can still be eaten. */
  hostile?: boolean;
  /** The attribute upgraded when this is the first thing eaten once an upgrade is ready. */
  upgrade: Attribute;
}

/**
 * What the fish can gain. Owner-confirmed (2026-12-02): eating gives upgrade points; once there are
 * enough, the NEXT thing eaten decides the upgrade:
 * - schooling prey: speed, and the left-click burst (learned with the first speed upgrade);
 * - crab: the right-click curl, which blocks attacks;
 * - nipper: the nose spike, which kills anything it rams;
 * - seahorse: vitality, a passive heal;
 * - shrimp, grouper, flatfish: plain percentage boosts (swift, tough, growth).
 * Killing a predator, shark, eel or stingray with the spike gives that enemy's own ability (jaws,
 * menace, shock, barb). Which boost and which ability each one is, and all the numbers, are proposals.
 */
export type Attribute = 'speed' | 'curl' | 'stab' | 'vitality' | 'swift' | 'tough' | 'growth' | 'jaws' | 'menace' | 'shock' | 'barb';
/** Bought with points (the next thing eaten picks one). */
export const UPGRADES: readonly Attribute[] = ['speed', 'curl', 'stab', 'vitality', 'swift', 'tough', 'growth'];
/** Plain percentage boosts (more levels, no ability). */
export const STATS: readonly Attribute[] = ['swift', 'tough', 'growth'];
/** Earned by killing an enemy with the spike. */
export const KILL_ABILITIES: readonly Attribute[] = ['jaws', 'menace', 'shock', 'barb'];
export const ALL_ATTRIBUTES: readonly Attribute[] = [...UPGRADES, ...KILL_ABILITIES];

export type PreyKind = 'sardine' | 'striped' | 'tang' | 'grouper' | 'seahorse' | 'nipper';

import type { BottomKind } from './HuntSeabed.js';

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

  // --- Burst ability (left mouse button; learned with the first speed upgrade) ---
  /** Extra speed of a burst, pushed on top of normal swimming along the fish's heading (units per second)... */
  burstSpeed: number;
  /** ...which fades at this rate (per second)... */
  burstFade: number;
  /** ...and each speed level above the first makes it this much stronger. */
  burstPerStep: number;
  /** Seconds before the next burst at speed level 1, and the shortest it gets at the top speed level. */
  burstCooldown: number;
  burstCooldownMin: number;

  // --- Attribute upgrades (numbers are proposals) ---
  /** Points (= food eaten) for the first upgrade, and how much more each further upgrade costs. */
  upgradeCost: number;
  upgradeCostGrowth: number;
  /** Most levels for an ability (speed, curl, stab, vitality and the kill abilities) and for a plain boost. */
  upgradeMax: number;
  statMax: number;
  /** Speed: an extra push along the swimming direction, this fraction of the swimming speed per level (on top of the handling, which is unchanged). */
  speedPerLevel: number;
  /** Curl (right click): seconds curled up (blocking every attack) at level 1, plus this per level... */
  curlTime: number;
  curlTimePerLevel: number;
  /** ...and seconds before it can be used again, minus this per level. */
  curlCooldown: number;
  curlCooldownPerLevel: number;
  /** Vitality: health healed per second per level, always (even right after a bite), and faster normal recovery. */
  vitalityHeal: number;
  vitalityPerLevel: number;
  /** Swift (shrimp): extra push per level, like speed. Tough (grouper): less damage per level. Growth (flatfish): more food per level. */
  swiftPerLevel: number;
  toughPerLevel: number;
  growthPerLevel: number;
  /** Stab: ramming anything hostile with the spike above this speed (0–1 of top speed) kills it; each level lowers the speed needed. */
  stabSpeed: number;
  stabSpeedPerLevel: number;
  /** Food for a kill. */
  stabKillFood: number;
  /** Spike hits each enemy takes before it dies (owner: predator 3, shark 5; eel and ray are proposals). */
  stabHits: { hunter: number; shark: number; eel: number; ray: number };
  /** After a hit that does not kill: most enemies flee this long; a shark turns and strikes back after this short wind-up. */
  stabFlee: number;
  sharkCounterWindup: number;
  /** An enemy cannot be hit again this soon (one ram counts once). */
  stabHitGap: number;
  /** Jaws (shark kill): the mouth reaches this much further per level. */
  jawsPerLevel: number;
  /** Menace (predator kill): hunters see the fish this much later per level. */
  menacePerLevel: number;
  /** Shock (eel kill): anything that bites is stunned and flees this long, and bites do this much less per level. */
  shockStun: number;
  shockPerLevel: number;

  // --- Nippers: small hostile fish ---
  nipperSight: number;
  nipperSpeed: number;
  nipperDamage: number;
  /** After a nip it backs off for this long. */
  nipperRest: number;

  // --- Swimming eel (long, thin, sinuous; coils and strikes) ---
  swimEelFromStep: number;
  swimEelMax: number;
  /** Length as a multiple of the player's current length (min, max). */
  swimEelSize: [number, number];
  swimEelSight: number;
  swimEelSpeed: number;
  swimEelTurnRate: number;
  swimEelLungeRange: number;
  swimEelWindup: number;
  swimEelLungeSpeed: number;
  swimEelLungeTime: number;
  swimEelDamage: number;

  // --- Stingray (glides near the seabed; swoops and stings) ---
  rayFromStep: number;
  rayMax: number;
  raySize: [number, number];
  raySight: number;
  raySpeed: number;
  rayTurnRate: number;
  rayLungeRange: number;
  rayWindup: number;
  rayLungeSpeed: number;
  rayLungeTime: number;
  rayDamage: number;
  /** Rays keep within this far above the seabed (units). */
  rayHeight: number;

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

  // --- Sharks (owner: predators that hunt) ---
  /** Sharks appear from this step on: one, and one more every two steps, at most sharkMax. */
  sharkFromStep: number;
  sharkMax: number;
  /** Length as a multiple of the player's. */
  sharkSize: [number, number];
  /** They notice you from far away and follow at this speed (you can outswim them, not ignore them)... */
  sharkSight: number;
  sharkSpeed: number;
  sharkTurnRate: number;
  /** ...for this long before they tire and give up for a while. */
  sharkStamina: number;
  sharkTired: number;
  sharkDamage: number;

  // --- Eels (owner: predators that jab from hiding spots) ---
  /** One possible den in every stretch of seabed this long (units), used with this chance. */
  eelDenSpacing: number;
  eelDenChance: number;
  /** How far the head normally sticks out, and how far a jab reaches (units). */
  eelPeek: number;
  eelReach: number;
  eelWindup: number;
  eelJabSpeed: number;
  eelRest: number;
  eelDamage: number;

  // --- Small life on the seabed ---
  bottomCounts: Record<BottomKind, number>;
  /** Width as a fraction of the player's step-0 length (min, max). */
  bottomSize: Record<BottomKind, [number, number]>;
  shrimpFlickRange: number;
  shrimpFood: number;
  flatfishWakeRange: number;
  flatfishFood: number;
  urchinDamage: number;
  /** A buried stargazer trembles for this long, then snaps straight up this far at this speed. */
  stargazerWindup: number;
  stargazerReach: number;
  stargazerSpeed: number;
  stargazerRest: number;
  stargazerDamage: number;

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
  stepFood: [150, 250, 350, 450],
  mouthReach: 0.12,

  burstSpeed: 1100,
  burstFade: 5,
  burstPerStep: 0.25,
  burstCooldown: 2.4,
  burstCooldownMin: 1.3,

  upgradeCost: 30,
  upgradeCostGrowth: 15,
  upgradeMax: 3,
  statMax: 5,
  speedPerLevel: 0.1,
  curlTime: 0.7,
  curlTimePerLevel: 0.25,
  curlCooldown: 5,
  curlCooldownPerLevel: 0.8,
  vitalityHeal: 0.025,
  vitalityPerLevel: 0.6,
  swiftPerLevel: 0.04,
  toughPerLevel: 0.08,
  growthPerLevel: 0.1,
  stabSpeed: 0.3,
  stabSpeedPerLevel: 0.07,
  stabKillFood: 12,
  stabHits: { hunter: 3, shark: 5, eel: 2, ray: 2 },
  stabFlee: 2.5,
  sharkCounterWindup: 0.15,
  stabHitGap: 0.6,
  jawsPerLevel: 0.35,
  menacePerLevel: 0.2,
  shockStun: 4,
  shockPerLevel: 0.25,

  swimEelFromStep: 1,
  swimEelMax: 1,
  swimEelSize: [2.4, 3.0],
  swimEelSight: 480,
  swimEelSpeed: 230,
  swimEelTurnRate: 3.2,
  swimEelLungeRange: 210,
  swimEelWindup: 0.35,
  swimEelLungeSpeed: 1500,
  swimEelLungeTime: 0.3,
  swimEelDamage: 0.3,

  rayFromStep: 0,
  rayMax: 1,
  raySize: [1.3, 1.7],
  raySight: 420,
  raySpeed: 190,
  rayTurnRate: 1.6,
  rayLungeRange: 170,
  rayWindup: 0.5,
  rayLungeSpeed: 900,
  rayLungeTime: 0.45,
  rayDamage: 0.35,
  rayHeight: 380,

  nipperSight: 380,
  nipperSpeed: 330,
  nipperDamage: 0.06,
  nipperRest: 1.8,

  biteDamage: 0.4,
  regenDelay: 3,
  regenRate: 0.06,
  eatHeal: 0.05,
  recoveryTime: 4,
  regressKeep: 0.25,

  preyCount: 90,
  schoolSize: [6, 14],
  preyLength: [0.18, 0.3],
  preyGrowthPerStep: 0.15,
  schoolSpeed: 90,
  preyFleeSpeed: 520,
  preyFleeRange: 240,
  schoolRadius: 70,
  preyFood: 1,
  species: [
    { kind: 'sardine', weight: 5, length: [0.22, 0.29], school: [10, 18], food: 1, flee: 1, upgrade: 'speed' },
    { kind: 'striped', weight: 3, length: [0.34, 0.44], school: [4, 8], food: 2, flee: 1.1, upgrade: 'speed' },
    { kind: 'tang', weight: 2, length: [0.3, 0.38], school: [3, 6], food: 2, flee: 1.15, upgrade: 'speed' },
    { kind: 'nipper', weight: 1.5, length: [0.4, 0.5], school: [2, 4], food: 3, flee: 1.2, hostile: true, upgrade: 'stab' },
    { kind: 'grouper', weight: 1, length: [0.95, 1.15], school: [1, 1], food: 6, flee: 0.72, minStep: 2, cruise: 0.5, low: true, upgrade: 'tough' },
    { kind: 'seahorse', weight: 1, length: [0.42, 0.52], school: [1, 2], food: 3, flee: 0.3, heal: 0.3, cruise: 0.15, low: true, upgrade: 'vitality' },
  ],

  crabCount: 12,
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

  sharkFromStep: 2,
  sharkMax: 2,
  sharkSize: [2.5, 3.1],
  sharkSight: 1100,
  sharkSpeed: 470,
  sharkTurnRate: 1.7,
  sharkStamina: 9,
  sharkTired: 5,
  sharkDamage: 0.5,

  eelDenSpacing: 1300,
  eelDenChance: 0.65,
  eelPeek: 75,
  eelReach: 330,
  eelWindup: 0.4,
  eelJabSpeed: 1900,
  eelRest: 2.2,
  eelDamage: 0.3,

  bottomCounts: { shrimp: 12, flatfish: 6, snail: 6, starfish: 6, urchin: 8, stargazer: 4 },
  bottomSize: { shrimp: [0.3, 0.4], flatfish: [0.75, 0.95], snail: [0.36, 0.5], starfish: [0.36, 0.55], urchin: [0.42, 0.66], stargazer: [0.9, 1.15] },
  shrimpFlickRange: 170,
  shrimpFood: 1,
  flatfishWakeRange: 140,
  flatfishFood: 3,
  urchinDamage: 0.15,
  stargazerWindup: 0.5,
  stargazerReach: 190,
  stargazerSpeed: 900,
  stargazerRest: 4,
  stargazerDamage: 0.3,

  depth: 3000,
  seabedRelief: 700,
  surfaceMargin: 60,
  bottomMargin: 70,
  startDepth: 0.42,
  spawnFactor: 1.6,
  despawnFactor: 3.2,
};
