import { DEFAULT_ORIGIN, type BossType, type OriginConfig } from './OriginConfig.js';
import { HYPER_LEVELS, levelFor, levelMuls } from './HyperLevels.js';
import { byZone, currentAt, zoneAt, type WorldSettings, type ZoneMix } from './World.js';
import { dupCap, dupRange, growthOf, mainRange, reorganize, thresholdOf, type MassPlan } from './MassRules.js';
import { addEffects, ALL_KINDS, applyLeaf, complexOf, birthPool, birthShares, canWriteLeaf, capEffects, EFFECT_LIMITS, emptyTree, finalPowers, isMainKind, KIND_EFFECTS, kindOf, kindSeed, mainOf, MAIN_KINDS, makeMutation, mutationOfKind, noEffects, passiveEffects, pickLeaf, DNA_LEAVES, rollBirth, treeStep, type BirthShare, type DNATree, type Effects, type FinalKind, type HybridKind, type HyperAbility, type Mutation, type MutationKind, type MutationStat } from './Mutations.js';

/**
 * ORIGIN's rules, with no drawing code so they can be tested. The main cell is steered by the
 * shared handling model; this simulation moves everything else.
 *
 * The world is infinite: nutrients are generated per chunk from a seed, and chunks near any cell
 * are kept loaded.
 *
 * Loop: cells absorb nutrients -> a full cell divides into two half-size cells -> extra cells follow
 * the main cell in a formation, get hungry, wander off at random (they do not seek food), may
 * starve, may rejoin by eating or by being reached -> once the extras have absorbed enough
 * nutrients, the player can click to reorganize, fusing the group into one larger, more complex
 * cell and banking progress.
 */

export type CellState = 'follow' | 'forage' | 'dying';

/**
 * Mutations (owner, 2026-12-02): procedural (Mutations.ts). Healthy ones come only from carriers,
 * toxic ones only from traps and toxic cells. A duplicate carries at most one; reorganizing fixes
 * the ones the group carried into the cell for good, as weaker buffs for every later duplicate.
 */
export function isToxic(m: Mutation | null | undefined): boolean {
  return !!m && m.toxic;
}

/**
 * Mass (the dev view, entry 120): every round body's mass is its radius squared (its area), the same
 * measure `fuse` already sums when a reorganize fuses the group. Pure, so it is the same number in the
 * sim and the inspector.
 */
export const massOf = (radius: number): number => radius * radius;

/** A mutation fixed into the cell by reorganizing (count: duplicates carrying it fused in all; for information only, genes do not stack). */
export interface FixedGene {
  mutation: Mutation;
  count: number;
}

/** A still patch of toxin. Duplicates that touch it are infected; the main cell is not affected. */
export interface Trap {
  id: number;
  x: number;
  y: number;
  /** Radius in screen units, and in pixels. */
  units: number;
  radius: number;
  phase: number;
  /** Shadow boss bait: a trap that looks like food (the stage draws it as food). */
  bait?: boolean;
}
export type SimPhase = 'playing' | 'fusing' | 'complete';

export class Cell {
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  /** Progress toward dividing, 0 to 1. */
  growth = 0;
  /** Mass eaten beyond its maximum, in full-duplicate masses, still to be shed as duplicates (ORIGIN roadmap 0.21; see massRange). */
  fed = 0;
  /** 0 = fed, 1 = starved. Always 0 for the main cell. */
  hunger = 0;
  state: CellState = 'follow';
  radius: number;
  /** Fade used while dying. */
  alpha = 1;
  /** Brief swell after eating or dividing, decays to 0. */
  pulse = 0;
  deathTime = 0;
  /** Where this cell was when a fusion began. */
  fuseFromX = 0;
  fuseFromY = 0;
  /** Slot index in the formation (followers only). */
  slot = 0;
  /** Wandering direction and time spent wandering (cells in the 'forage' state). */
  wanderAngle = 0;
  wanderTime = 0;
  /** While above 0 the cell will not start wandering. */
  graceTime = 0;
  /** Personality of a follower's movement (fixed per cell, derived from its id so it needs no randomness). */
  orbitSpeed = 0;
  orbitAngle = 0;
  roamAmp = 0;
  roamFreqX = 0;
  roamFreqY = 0;
  roamPhaseX = 0;
  roamPhaseY = 0;
  shakeAmp = 0;
  shakeFreq = 0;
  shakePhase = 0;
  distMul = 1;
  /** Wobblers sway side to side across the direction of travel. */
  wobbleAmp = 0;
  wobbleFreq = 3;
  wobblePhase = 0;
  /** Laggards follow their slot with a softer spring (below 1), so they swing and lag behind. */
  springMul = 1;
  /** How much of the group's trailing-behind-when-fast this cell does (1 = fully, 0 = holds its place). */
  trailMul = 1;
  /** Pushes a flanker ahead of the main cell when moving (cell radii at full speed). */
  lead = 0;
  /** Sporadic cells jump to a new offset every `sporadicPeriod` seconds. */
  sporadicAmp = 0;
  sporadicPeriod = 1;
  sporadicPhase = 0;
  /** The mutation this duplicate carries, if any (never on the main cell). */
  mutation: Mutation | null = null;
  /** Seed of the healthy mutation it looks like (kept when infected, so it shows a toxic version of that look). */
  lookSeed: number | null = null;
  /** Seconds an infected (toxic) duplicate has left to live; 0 when not infected. */
  toxicLife = 0;
  /** Wear from attacking a carrier, 0 to 1 (1 = killed). */
  harm = 0;
  /** Size of this duplicate relative to the others (owner: some variety). */
  sizeMul = 1;
  /** Cached mutation effects (OriginSim.effects). */
  fx: Effects | null = null;
  fxVer = -1;
  fxMutation: Mutation | null = null;
  fxGenes: unknown = null;
  /** Extra life: charges up to 1 while the cell has the bonus; at 1 the next death is survived. */
  lifeCharge = 0;
  /** Seconds it cannot be infected again after resisting an infection. */
  resistTime = 0;
  /** The healthy mutation it had before being infected (a saved life or a cure brings it back). */
  before: Mutation | null = null;
  /** Cure progress from nearby cleansers, 0 to 1 (toxic duplicates only). */
  cure = 0;
  /** Seconds left frozen in place (toxic freeze debuff). */
  frozen = 0;
  /** Wandering because a trap lured it or a current swept it away (being fed does not bring it back; the main cell coming close or a gather click can). */
  lured = false;
  /** Wandering off because it is hungry (owner 2026-12-08: only these show a line back to the main cell). */
  hungry = false;
  /** Frenzy: what it is attacking, seconds until its next bite, seconds it stays calm after being called back. */
  target: Enemy | null = null;
  biteTime = 0;
  calmTime = 0;
  /** Parasite: the healthy duplicate it clings to, and seconds toward breeding. */
  host: Cell | null = null;
  /** Thief: the enemy dragging this duplicate away. */
  stolenBy: Enemy | null = null;
  breedTime = 0;
  /** Hybrid Predator: dashing out at a kill (comes back as soon as the target is gone). */
  dash = false;
  /** Hybrid Symbiote: a tiny helper clinging to `host` (makes it less hungry). */
  symbiote = false;
  /** A hybrid duplicate (Predator, Lantern swarm, Berserker, Bloom): only it acts on that hybrid. */
  hybrid: HybridKind | null = null;
  /** Blight: the enemy it rides. */
  ride: Enemy | null = null;
  /** Seconds until it withers, once the Mire's toxic ring has doomed it (cures do not stop it); -1 = none. */
  doom = -1;
  /** Hyper-mutations: seconds until its ability can act again, seconds left as a wall (Fortress), what it clings to or holds (Harpoon, Happy Parasite, Clam). */
  abilityTime = 0;
  walled = 0;
  towing: Enemy | null = null;

  constructor(
    readonly id: number,
    readonly isMain: boolean,
    x: number,
    y: number,
    radius: number,
  ) {
    this.x = x;
    this.y = y;
    this.radius = radius;
  }
}

/**
 * Enemy kinds. A giant (owner 2026-12-07) is a big enemy that works like a carrier: it drifts, never hunts,
 * and your duplicates surround it and wear it down until it withers; it holds no mutation.
 */
/** Boss update 2 (owner 2026-12-10): each boss's two attacks, switched every attackSwitch s. */
export type BossAttack = 'spray' | 'bubbles' | 'wave' | 'beam' | 'lunge' | 'flurry';

/**
 * A boss attack on screen to dodge (boss update, owner 2026-12-10; world units, t = age in s): the Mire's
 * toxin glob thrown from (fromX, fromY) to land on (x, y) with radius r; the Bulwark's shockwave from (x, y)
 * with its gap at angle `gap`; a lunge or charge mark (x, y), its direction (dx, dy) once it has locked. A
 * spray with `fall` lands after that many s instead (t starts below 0 for one that waits its turn); a dark
 * one is the Umbra's snare (no glob, it closes from the dark).
 */
export type BossHazard =
  | { kind: 'spray'; x: number; y: number; fromX: number; fromY: number; r: number; t: number; fall?: number; dark?: boolean; linger?: number }
  | { kind: 'wave'; x: number; y: number; gap: number; t: number }
  /** The Bulwark's waste beam: from (x, y) at angle a, len long; warns, fires, then fades as a waste trail. */
  | { kind: 'beam'; volley: { kills: number }; x: number; y: number; a: number; len: number; t: number }
  | { kind: 'lunge'; x: number; y: number; dx: number; dy: number; t: number }
  /** The Mire's toxic bubble drifting across the screen (harmless while it forms). */
  | { kind: 'bubble'; x: number; y: number; vx: number; vy: number; r: number; t: number; life: number };

export type EnemyKind = 'prey' | 'hunter' | 'carrier' | 'giant' | 'toxic' | 'boss';

/** Carriers and giants: the big ones your duplicates surround and wear down. */
export function isSiege<T extends { kind: EnemyKind }>(e: T): e is T & { kind: 'carrier' | 'giant' } {
  return e.kind === 'carrier' || e.kind === 'giant';
}

/** A cell that is not part of the player's group. Prey are small and flee; hunters are large and eat smaller cells. */
export class Enemy {
  vx = 0;
  vy = 0;
  radius: number;
  alpha = 1;
  dying = false;
  deathTime = 0;
  pulse = 0;
  /** Cells eaten since it last divided (hunters). */
  eaten = 0;
  wanderAngle = 0;
  /** While above 0 a hunter backs off instead of chasing (after hurting the main cell). */
  backoff = 0;
  /** A short-lived extra velocity, used when a new half is shot out of a dividing enemy. */
  kickX = 0;
  kickY = 0;
  /** Which size stage it spawned at (0 = smallest; higher every second reorganization). */
  stage = 0;
  /** This enemy's own speed relative to others of its kind (hunters vary a lot). */
  speedMul = 1;
  /** Hunters: a breeder (large, very slow, divides often) rather than a chaser (small, chases, rarely divides). */
  breeder = false;
  /** The size this enemy settles at; it is smaller for a while after dividing. */
  home: number;
  /** Seconds until it divides by itself. */
  divideTimer = 15;
  /** Divisions in its line so far (see enemyMaxGenerations). */
  generation = 0;
  /** Carriers: the healthy mutation they hold, and their health (attacker-seconds). */
  mutation: Mutation | null = null;
  hp = 0;
  maxHp = 0;
  /** Carriers: duplicates touching it right now. */
  attackers = 0;
  /** Big enemies: seconds since your duplicates first set on it (0 = no fight), and seconds it keeps them off. */
  fight = 0;
  repel = 0;
  /** An antidote carrier (bursts into hostile shards when killed). */
  antidote = false;
  /** A hunter guarding a food patch keeps near this spot (owner 2026-12-08: spread out, every encounter a choice). */
  post: { x: number; y: number } | null = null;
  /** An antidote shard's speed, times the usual (the opening's are slow). */
  pace = 1;
  /** Shards of an antidote carrier share a group number (0 = not a shard). */
  shardGroup = 0;
  /** A minion budded by the boss: chases and hurts the main cell. */
  minion = false;
  /** The boss: it has found the player and circles them. */
  orbiting = false;
  /** A toxic boss's minion: it infects the duplicates it touches. */
  venom = false;
  /** Seconds held fast (Clam), bleeding (Bloodletter), until it dies of your plague (Pandemic); duplicates riding it (Blight). */
  held = 0;
  bleed = 0;
  /** Weaver: seconds before the net can hold it again. Tick: a tick has already jumped from its death. */
  netCool = 0;
  ticked = false;
  /** Enemy states (gameplay update, proposals): Gathered = in a clump with others (slower); Exposed = shell cracked open by Harpoon or Clam, seconds left (takes more damage). */
  gathered = false;
  exposed = 0;
  plagued = 0;
  riders = 0;
  /** The Umbra's giant minion: seconds until it blows up (-1 = not a giant). A Bulwark guard: until it slams you. */
  fuse = -1;
  /** One of the Bulwark's guard giants: it stands still, and the Bulwark's attack phase lasts until all are dead. */
  guard = false;
  /** Spitter: a toxic cell that shoots toxin from range (the rest of its rules are a toxic cell's). */
  spits = false;
  spitTimer = 0;
  /** Spitter: the direction it faces (toward its target), for the stage. */
  aim = 0;
  /** Spitter: seconds of spray still pouring, and drops owed (fractions carry over). */
  spraying = 0;
  sprayOwed = 0;
  /** Mimic: the size of the food it passes as (a real piece of food, pushed out behind it when it springs). */
  baitSize = 1;
  /** Mimic: a hunter disguised as food until it springs; `lit` = seconds Glow's light keeps it exposed (and harmless). */
  mimic = false;
  sprung = false;
  lit = 0;
  /** Thief: marks it, and the duplicate it is carrying off (with seconds left before that duplicate is lost). */
  thief = false;
  loot: Cell | null = null;
  holdTime = 0;
  constructor(
    readonly id: number,
    public kind: EnemyKind,
    public x: number,
    public y: number,
    /** Radius in screen units (multiplied by the screen scale to get pixels). */
    public units: number,
    scale: number,
  ) {
    this.radius = units * scale;
    this.home = units;
  }
}

export interface Nutrient {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  /** Size multiplier (1 = normal). Newly spawned nutrients are larger every second reorganization. */
  size?: number;
  /** Flung by a mimic bursting out from under it: a velocity that fades (owner 2026-12-09). */
  fling?: { vx: number; vy: number };
  /** Key of the chunk that spawned it (absent for nutrients added by tests). */
  chunk?: number;
}

interface Chunk {
  cx: number;
  cy: number;
  /** Nutrients currently alive that this chunk spawned. */
  count: number;
  timer: number;
  /** Cluster centres and the nutrient count the chunk refills up to. */
  centers: { x: number; y: number; spread: number }[];
  target: number;
}

export type SimEvent =
  | { type: 'eat'; x: number; y: number; cellId: number; value: number }
  | { type: 'divide'; x: number; y: number }
  | { type: 'starve'; x: number; y: number }
  | { type: 'eatEnemy'; x: number; y: number; value: number }
  | { type: 'cellEaten'; x: number; y: number }
  | { type: 'hurt'; x: number; y: number }
  | { type: 'enemyDivide'; x: number; y: number }
  | { type: 'ready' }
  | { type: 'reattach'; x: number; y: number; fed: boolean }
  | { type: 'infect'; x: number; y: number; seed: number; lookSeed: number | null }
  | { type: 'engage'; x: number; y: number }
  | { type: 'saved'; x: number; y: number }
  | { type: 'resist'; x: number; y: number }
  | { type: 'cured'; x: number; y: number }
  | { type: 'eroded'; x: number; y: number }
  | { type: 'purified'; x: number; y: number }
  | { type: 'antidoteBurst'; x: number; y: number }
  | { type: 'antidote'; x: number; y: number; cured: number }
  | { type: 'bossSpawn'; x: number; y: number }
  | { type: 'minion'; x: number; y: number }
  | { type: 'stomp'; x: number; y: number; near: number }
  /** The Bulwark's guard giants: they appear, and one whose time runs out slams you away. */
  | { type: 'guardSpawn'; x: number; y: number }
  | { type: 'guardSlam'; x: number; y: number }
  | { type: 'bossDefeated'; x: number; y: number }
  /** The boss fight's time ran out: you lost the meter, the group and a level; the boss withdraws. */
  | { type: 'bossFailed'; x: number; y: number; level: number }
  /** The boss has reached you: its phases start. */
  | { type: 'bossFound'; x: number; y: number }
  /** Boss update: a new phase, an attack let go, a toxin glob landing, and minions flowing back into it (n of them). */
  | { type: 'bossPhase'; phase: 'attack' | 'minions'; x: number; y: number }
  | { type: 'bossAttack'; kind: BossAttack; x: number; y: number }
  | { type: 'bossSplash'; x: number; y: number; dark?: boolean; harmless?: boolean }
  | { type: 'bossRegain'; x: number; y: number; n: number }
  /** The Mire: you touched its toxic ring (every duplicate is doomed), it split in two, a bubble burst. */
  | { type: 'ringTouch'; x: number; y: number }
  | { type: 'bossSplit'; x: number; y: number }
  /** The Mire splits off its next, bigger wave of minions. */
  | { type: 'minionWave'; x: number; y: number; wave: number }
  /** The Umbra flits to a new place round you in the dark; one of its giants blows up. */
  | { type: 'umbraShift'; x: number; y: number }
  | { type: 'giantBlast'; x: number; y: number; r: number }
  /** The Mire starts building itself out of the toxin (its intro). */
  | { type: 'mireForm'; x: number; y: number }
  | { type: 'bubblePop'; x: number; y: number; r: number }
  /** The Umbra's lunge leaves the dark. */
  | { type: 'bossDart'; x: number; y: number }
  | { type: 'freeze'; x: number; y: number }
  | { type: 'disengage'; x: number; y: number }
  | { type: 'wither'; x: number; y: number }
  | { type: 'carrierKilled'; x: number; y: number; seed: number; kind: string }
  | { type: 'giantKilled'; x: number; y: number }
  | { type: 'repel'; x: number; y: number; radius: number }
  /** A duplicate died, and what killed it (for the run log; changes nothing in play). */
  | { type: 'lost'; cause: LossCause }
  | { type: 'toxicPopped'; x: number; y: number }
  | { type: 'spit'; x: number; y: number }
  | { type: 'globHit'; x: number; y: number }
  | { type: 'mimicSpring'; x: number; y: number }
  | { type: 'hyperLevel'; ability: HyperAbility; level: number; pair: string; x: number; y: number }
  | { type: 'steal'; x: number; y: number }
  | { type: 'rescue'; x: number; y: number }
  | { type: 'fuseStart'; auto: boolean }
  | { type: 'gather'; x: number; y: number; count: number }
  | { type: 'thorns'; x: number; y: number }
  | { type: 'leech'; x: number; y: number; fed: number }
  | { type: 'spore'; x: number; y: number }
  | { type: 'hatch'; x: number; y: number }
  | { type: 'bloom'; x: number; y: number }
  | { type: 'bloomKill'; x: number; y: number }
  | { type: 'dash'; x: number; y: number }
  | { type: 'symbiote'; x: number; y: number }
  | { type: 'rescale'; x: number; y: number; f: number }
  | { type: 'ability'; final: FinalKind; x: number; y: number }
  | { type: 'teleport'; x: number; y: number; fromX: number; fromY: number }
  | { type: 'hyper'; ability: HyperAbility; x: number; y: number; tx?: number; ty?: number; r?: number }
  | { type: 'fuse'; x: number; y: number; count: number; value: number; level: number; banked: number; final: boolean; genes: Mutation[]; hybrids: string[]; finalHybrid?: string | null; crossed?: boolean };

/** What a duplicate died of: a hunter, prey big enough to eat it, its toxin, the boss (its body, minions, arena or a lost fight), hunger, a carrier, or anything else. */
export type LossCause = 'hunter' | 'prey' | 'toxic' | 'boss' | 'hunger' | 'carrier' | 'giant' | 'other';

/** State of the main cell, from the shared handling model. */
export interface MainInput {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 0 to 1. */
  speedNorm: number;
  heading: number;
}

/** Small seedable random number generator so tests are repeatable. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GOLDEN_ANGLE = 2.399963;
/** Area of a typical screen in millions of square screen units. */
const SCREEN_AREA_M = 1.8;
/** Chunks loaded around the main cell, and around every other cell. */
const LOAD_RADIUS_MAIN = 2;
const MAX_LOAD_RADIUS = 14;
/** Seconds after a reorganize before anything divides or clumps (proposal). */
const SETTLE_AFTER_FUSE = 5;
const LOAD_RADIUS_EXTRA = 1;

function chunkKey(cx: number, cy: number): number {
  return (cx + 32768) * 65536 + (cy + 32768);
}

/** A function (not an inline comparison) so TypeScript does not narrow a state that updateHunger may change. */
function isDying(cell: Cell): boolean {
  return cell.state === 'dying';
}

/** Deterministic pseudo-random number in [0, 1) from two integers (no state, so it never disturbs the sim's rng). */
function hash2(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7 + 1.234) * 43758.5453;
  return v - Math.floor(v);
}

export class OriginSim {
  readonly config: OriginConfig;
  cells: Cell[] = [];
  nutrients: Nutrient[] = [];
  enemies: Enemy[] = [];
  /** Seconds the main cell cannot be hurt again (after a hunter reached it). */
  mainGrace = 0;
  /** Camera zoom (1 = normal, smaller = zoomed out). Set by the stage; keeps spawning and loading just outside what is visible. */
  viewZoom = 1;
  /** Where the camera looks, and the zoom it is easing toward (set by the stage), so nothing spawns where it can be seen, now or once the camera has pulled out. */
  viewX = NaN;
  viewY = NaN;
  viewTargetZoom = NaN;
  /** Half the screen diagonal in screen units (set by resize); spawning and loading are sized from it so nothing pops in on screen. */
  viewHalfDiag = 1000;
  /** Half the screen's width and height in screen units (the boss circles at the screen's edge). */
  viewHalfW = 700;
  viewHalfH = 700;
  /** Reorganizations completed so far. Drives complexity and the difficulty ramp. */
  level = 0;
  /** Mass thresholds crossed (owner 2026-12-08): what the background, enemies and caps follow. */
  era = 0;
  /** The top of the main cell's mass range (shown units; 0 = the starting top). */
  mainTop = 0;
  private plan: MassPlan | null = null;
  /** Total points banked across all reorganizations (duplicates squared each time). */
  banked = 0;
  phase: SimPhase = 'playing';
  /** True once duplicate cells have absorbed enough nutrients that the player may reorganize. */
  groupReady = false;
  /** Nutrients absorbed by duplicate (non-main) cells since the last reorganization. */
  extraEaten = 0;
  time = 0;
  /**
   * The cell's DNA (owner 2026-12-03): every mutation (healthy or toxic) a reorganized group carried,
   * up to `dnaMax` slots. The main cell births them; full recipes make hybrids. No permanent buffs.
   */
  genes: FixedGene[] = [];
  /**
   * The mutation tree (entry 115, owner 2026-12-04): four leaves, two complexes, one final hybrid.
   * `genes` lists the leaves by kind (with counts) for the looks and the lab.
   */
  dna: DNATree = emptyTree();
  /** The final hybrid's effects on the main cell and on every duplicate, and the leaves' passive (kept by refreshDNA). */
  power = finalPowers(null);
  passive: Effects = noEffects();
  /** The final hybrid now acting (kept in step by refreshDNA), and its state (entry 116). */
  activeFinal: FinalKind | null = null;
  private abilityDown = false;
  private abilityWas = false;
  aimX = 0;
  aimY = 0;
  abilityCooldown = 0;
  lunge: { x: number; y: number; t: number } | null = null;
  bastionClosed = false;
  plant: { x: number; y: number } | null = null;
  mirrorPivot: { x: number; y: number } | null = null;
  private mirrorFlip = false;
  leviathan: { mass: number } | null = null;
  engulf = 0;
  /** Angler decoys and Burr burrs in the world. */
  decoys: { x: number; y: number; t: number }[] = [];
  burrs: { x: number; y: number; t: number; r: number }[] = [];
  /** Cocoon and Seedbed spores launched to lure enemies: eaten, they kill the enemy (poison) or make it yours (convert). */
  baits: { x: number; y: number; vx: number; vy: number; t: number; convert: boolean; lure?: boolean }[] = [];
  /** Siren whirlpools (gameplay update, proposal). */
  whirls: { x: number; y: number; t: number }[] = [];
  /** This step's Weaver nets and Wisp lights, for drawing. */
  nets: { x1: number; y1: number; x2: number; y2: number }[] = [];
  wisps: { x1: number; y1: number; x2: number; y2: number }[] = [];
  /** Pearls hunters are drawn to this step. */
  private pearls: Cell[] = [];
  /** Ravager: flips each birth of the main cell; every other one withers. */
  private ravageCount = 0;
  /** The widest Pearl lure this step (a levelled Pearl draws from further). */
  private pearlReach = 0;
  /** What the main cell may birth: the DNA's mutations (kept in step with `genes` by refreshDNA). */
  unlocked: Mutation[] = [];
  /** How often the main cell births each of them (kept in step with `unlocked` by refreshDNA). */
  births: BirthShare[] = [];
  /** Hybrids the DNA makes now; each acts on every duplicate. */
  hybrids: HybridKind[] = [];
  /** Hybrid Bloom: infected spores left by dying duplicates. */
  blooms: { x: number; y: number; t: number; kills: number }[] = [];
  /** Hybrid Symbiote: symbiotes per host this step, and seconds toward the first bud. */
  symbioteLoad = new Map<Cell, number>();
  private symbioteTime = 0;
  /** Glowing duplicates (lure strength = range multiplier), from the last step; prey in range are entranced. */
  private glows: { x: number; y: number; v: number }[] = [];
  /** The boss, once it has appeared (it appears only once a run). */
  boss: Enemy | null = null;
  bossSpawned = false;
  /** Seconds left to beat the boss (0 when no fight is on), and the fight's full length. */
  bossClock = 0;
  bossLimit = 0;
  /** Seconds of play (not counting the calm opening), and when the (next) boss comes. */
  playTime = 0;
  bossDueTime = 0;
  /** The boss has been beaten (owner 2026-12-07: that ends ORIGIN, at the next reorganize, the player's moment). */
  bossBeaten = false;
  /** Out of time against the boss: like beating it, the next reorganize ends the run (owner 2026-12-14). */
  bossLost = false;
  /** The boss has reached you (its phases run from then on). */
  bossFound = false;
  /** Boss update (owner 2026-12-10): the phase every boss repeats, and seconds into it. */
  bossPhase: 'intro' | 'attack' | 'minions' = 'attack';
  bossPhaseTime = 0;
  /** The boss's health: 1 whole, 0 all split off into minions. */
  bossHp = 1;
  /** Minions split off in this minion phase, and whether you had duplicates when it began. */
  private phaseBudded = 0;
  /** The Mire's minion waves this phase: how many are out, and when the last one started. */
  private waveIdx = 0;
  private waveAt = 0;
  /** The Umbra: where round you it lurks (angle), when it next flits, and lunges left in a flurry. */
  private umbraAngle = 0;
  private shiftAt = 0;
  private flurryLeft = 0;
  private phaseHadGroup = false;
  /** Seconds to the next attack in an attack phase. */
  private attackTimer = 0;
  /** The attacks on screen to dodge (world units). */
  bossHazards: BossHazard[] = [];
  /** The Mire's other bodies once it has split (it splits each time you survive a minion phase), and how many times it has. */
  bossParts: Enemy[] = [];
  mireSplits = 0;
  /** The Mire's toxic ring in an attack phase (world: centre, outer and inner radius, age), and whether you touched this one. */
  mireRing: { x: number; y: number; r: number; inner: number; t: number } | null = null;
  private ringTouched = false;
  /** The Bulwark's wall, up through each attack phase: nothing of yours gets out, and it stays in. */
  arena: { x: number; y: number; r: number } | null = null;
  /** The Mire has surfaced and is building itself (its intro), at its seat. */
  private mireUp = false;
  /** How deep in the Mire's sludge you are (0..1, eased): past its ring's rim you are slow and heavy (owner). */
  sludge = 0;
  /** Where the Mire's bodies sit round you (angle, turning slowly). */
  private mireAngle = 0;
  /** Each reorganize's world shrink factor, so a lost level can grow the world back by the last one. */
  private growthSteps: number[] = [];
  private bossBase = 0;
  private stompPhase = 0;
  /** The most health the Bulwark reached while hunting you (1 for the others); the bar shows a share of it. */
  private bossMax = 1;
  /** A guard giant's slam, still carrying the main cell away (world units a second). */
  knockX = 0;
  knockY = 0;
  private guardRegiftAt = 0;
  /** ORIGIN 0.9: which of the three bosses this run has (null until it appears). */
  bossType: BossType | null = null;
  /**
   * The boss this run will face, chosen when the run starts (owner 2026-12-04: each boss has its own song,
   * which plays from the start). From its own random stream, so the rest of the run's randomness is unchanged.
   */
  nextBoss: BossType = 'toxic';
  /** Which of the boss's songs this run plays (music update, owner 2026-12-09), rolled with the boss. */
  songVariant = 0;
  private runs = 0;
  /** Shadow boss: how dark the level is (0..1, eased), for the stage. */
  darkness = 0;
  /** Toxin globs in flight from spitters. */
  /** Kills made by duplicates carrying each hyper-mutation (its level comes from these). */
  hyperKills = new Map<HyperAbility, number>();
  private levelConfigs = new Map<string, OriginConfig>();
  globs: { x: number; y: number; vx: number; vy: number; life: number; s?: number; k?: number }[] = [];
  private nextShardGroup = 1;
  private shardsLeft = new Map<number, number>();
  /** Bumped whenever mutation effects may have changed (and every step). */
  /** Bumped whenever genes change, so cached effects are worked out again. */
  fxVersion = 0;
  /** The carrier the duplicates are surrounding and feeding on, if any. */
  engaged: Enemy | null = null;
  /**
   * Calm (the opening, roadmap milestone 2): the world spawns nothing by itself (no nutrients, enemies,
   * carriers, toxic cells, traps or boss) and enemies do not divide on their own. The opening places
   * what it needs by hand.
   */
  calm = false;
  /** The opening's reorganize (owner 2026-12-07): set by the opening while it waits for it; that reorganize writes no DNA. */
  introFuse = false;
  /** Left button held (set by the stage each frame). Holding charges a reorganize. */
  holding = false;
  /** Reorganize charge, 0..1: the group draws in as it rises; at 1 (and ready) the group fuses. */
  charge = 0;
  /** A hold that has fused must be released before the next one counts. */
  private holdSpent = false;
  /** Seconds the button has been held. */
  private heldFor = 0;
  /** Seconds until a gather click works again. */
  gatherCooldown = 0;
  /** A left click's huddle (owner 2026-12-08): seconds left, and how drawn in the group is now (0..1). */
  huddleTime = 0;
  huddle = 0;
  /** Seconds the main cell has been (nearly) still. */
  idleTime = 0;
  /** Idle foraging this frame: which nutrient each duplicate is fetching. */
  private fetching = new Map<Cell, Nutrient>();
  /** The screen as it was at the reorganize (world units): food is not placed inside it as the grid reloads. */
  private keepClear: { x: number; y: number; r: number } | null = null;
  /** Seconds left after a reorganize in which nothing divides or clumps, so you see the world as it is. */
  private settling = 0;
  traps: Trap[] = [];
  /** Spores left by dead spore duplicates (ORIGIN 0.5): each hatches a new duplicate unless an enemy touches it. */
  spores: { x: number; y: number; t: number; m?: Mutation }[] = [];
  /** The mutation lab: one current everywhere (pixels per second), on top of the map's own. */
  forcedCurrent: { vx: number; vy: number } | null = null;
  /** How hard toxic drawbacks hit right now: grows with the share of the group infected. */
  toxicScale = 1;
  /** Duplicates linked by tendrils this step (they ignore temptation), and parasites per host. */
  tethered = new Set<Cell>();
  parasiteLoad = new Map<Cell, number>();

  /** Pixels per screen unit. */
  scale = 1;
  private chunkPx = 600;
  private chunks = new Map<number, Chunk>();
  private seed: number;
  private rng: () => number;
  private nextId = 0;
  private events: SimEvent[] = [];
  private fuseTime = 0;
  private firstFuseDone = false;
  private readyTime = 0;
  /** How long (s) the group has been ready to reorganize. */
  get readyFor(): number {
    return this.readyTime;
  }
  private enemyTimer = 0;
  private startClusterDone = false;

  private followerCount = 0;
  private slowers: { x: number; y: number; v: number }[] = [];

  /** width and height only place the main cell at the start; the world has no edges. */
  constructor(width: number, height: number, seed = 1, config: Partial<OriginConfig> = {}) {
    this.config = { ...DEFAULT_ORIGIN, ...config };
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.reset(width / 2, height / 2);
  }

  get main(): Cell {
    return this.cells[0] as Cell;
  }

  /** Cells that are alive (not dying), including the main cell. */
  get aliveCount(): number {
    let n = 0;
    for (const c of this.cells) if (c.state !== 'dying') n++;
    return n;
  }

  /** Current size of the main cell in screen units, ignoring momentary swelling. */
  get mainUnits(): number {
    const c = this.config;
    return c.baseRadius * (1 + c.levelGrowth * this.sizeTier) * (this.minFrac + (1 - this.minFrac) * this.main.growth);
  }

  /** A nutrient's radius, in the same (scaled) units as every cell and enemy's `radius` (the dev view, entry 120). */
  nutrientRadius(n: Nutrient): number {
    return this.config.nutrientRadius * (n.size ?? 1) * this.scale;
  }

  /** Entry 117 (owner): how much bigger the main cell looks after its reorganizations (mass growth only). */
  get mainScale(): number {
    const c = this.config;
    if (this.thresholdsOn) return 1; // the main cell's size is its mass (owner 2026-12-08)
    return c.massGrowth ? Math.min(c.mainGrowMax, 1 + c.mainGrowPerLevel * this.level) : 1;
  }

  /** Reorganizations that still change size, nutrient supply and enemies (capped by config.sizeLevelCap). */
  get tier(): number {
    return Math.min(this.thresholdsOn ? this.era : this.level, this.config.sizeLevelCap);
  }

  /** Mass thresholds on (owner 2026-12-08): needs tiers. */
  get thresholdsOn(): boolean {
    return this.tiersOn && this.config.thresholds;
  }

  /** Steps up in scale so far: thresholds crossed (mass thresholds) or reorganizations (before). */
  get stepsUp(): number {
    return this.thresholdsOn ? this.era : this.level;
  }

  /** The mass plan, from the starting sizes (shown units): the main cell's and a duplicate's ranges at the start. */
  get massPlan(): MassPlan {
    if (this.plan) return this.plan;
    const c = this.config;
    const unit = (isMain: boolean, growth: number): number => (this.targetRadius(growth) / this.scale) * (isMain ? 1 : c.duplicateScale);
    const top0 = unit(true, 1) ** 2;
    this.plan = {
      top0,
      w0: top0 - unit(true, 0) ** 2,
      dMin: unit(false, 0) ** 2,
      dMax0: unit(false, 1) ** 2,
      thresholdRatio: c.thresholdRatio,
      thresholdGrowth: c.thresholdGrowth,
      thresholdCap: c.thresholdCap,
      dupCapBase: c.dupCapBase,
      dupCapPer: c.dupCapPer,
      dupCapMax: c.dupCapMax,
      massCap: c.massCap,
    };
    return this.plan;
  }

  /** Most cells (the main cell counted): with mass thresholds it grows with every threshold. */
  get cellCap(): number {
    return this.thresholdsOn ? 1 + dupCap(this.era, this.massPlan) : this.config.maxCells;
  }

  /** The threshold now (shown units), or Infinity without mass thresholds. */
  get threshold(): number {
    return this.thresholdsOn ? thresholdOf(this.era, this.massPlan) : Infinity;
  }

  /** The mass a reorganize now would give (every living cell's), and whether it would pass the threshold. */
  get groupMass(): number {
    let m = 0;
    for (const cell of this.cells) if (cell.state !== 'dying') m += this.cellMass(cell);
    return m;
  }

  get reorganizeCrosses(): boolean {
    return !this.thresholdsOn || this.groupMass >= this.threshold;
  }

  /** Scale tiers (roadmap 0.22): on with mass growth unless switched off (the older relative rescale). */
  get tiersOn(): boolean {
    return this.config.massGrowth && this.config.tiers;
  }

  /** The level that sets sizes: always 0 with mass growth (sizes are relative; the world shrinks instead). */
  get sizeTier(): number {
    return this.config.massGrowth ? 0 : this.tier;
  }

  /** Main cell size after dividing (fraction of full radius): half the mass with mass growth. */
  private get minFrac(): number {
    return this.config.massGrowth ? Math.SQRT1_2 : this.config.minSizeFrac;
  }

  /** Visual complexity, capped at the number of designed levels. */
  get visualLevel(): number {
    return Math.min(this.stepsUp, 4);
  }

  /** Overall progress toward finishing ORIGIN, 0 to 1. */
  get progress(): number {
    return Math.min(1, this.banked / this.config.goal);
  }

  /** Nutrients the duplicates must absorb before reorganizing is possible. */
  get reorganizeNeed(): number {
    // Per reorganize, not per threshold: the pacing of cycles stays as before (proposal 2026-12-08).
    return this.config.reorganizeNeed + this.config.reorganizeNeedPerLevel * Math.min(this.level, this.config.sizeLevelCap);
  }

  /** How full the reorganize meter is, 0 to 1. */
  get reorganizeMeter(): number {
    return Math.min(1, this.extraEaten / this.reorganizeNeed);
  }

  reset(x: number, y: number): void {
    this.cells = [];
    this.nutrients = [];
    this.enemies = [];
    this.traps = [];
    this.spores = [];
    this.decoys = [];
    this.burrs = [];
    this.baits = [];
    this.whirls = [];
    this.dna = emptyTree();
    this.refreshDNA();
    this.hybrids = [];
    this.blooms = [];
    this.symbioteTime = 0;
    this.boss = null;
    this.bossSpawned = false;
    this.bossClock = 0;
    this.bossLimit = 0;
    this.playTime = 0;
    this.bossDueTime = this.config.bossAfter;
    this.bossBeaten = false;
    this.bossLost = false;
    this.bossHazards = [];
    this.growthSteps = [];
    this.bossType = null;
    this.runs++;
    {
      const types = this.config.bossTypes.length > 0 ? this.config.bossTypes : (['toxic'] as BossType[]);
      const roll = mulberry32(((this.seed | 0) ^ Math.imul(this.runs, 0x9e3779b1)) >>> 0);
      const pick = roll();
      this.nextBoss = types[Math.floor(pick * types.length)] as BossType;
      this.songVariant = Math.floor(roll() * 3);
    }
    this.darkness = 0;
    this.globs = [];
    this.hyperKills.clear();
    this.shardsLeft.clear();
    this.engaged = null;
    this.holding = false;
    this.charge = 0;
    this.holdSpent = false;
    this.gatherCooldown = 0;
    this.idleTime = 0;
    this.fetching.clear();
    this.keepClear = null;
    this.settling = 0;
    this.mainGrace = 0;
    this.enemyTimer = 0;
    this.startClusterDone = false;
    this.chunks = new Map();
    this.chunkPx = this.config.chunkSize * this.scale;
    this.extraEaten = 0;
    this.level = 0;
    this.era = 0;
    this.plan = null;
    this.mainTop = 0;
    this.banked = 0;
    this.phase = 'playing';
    this.groupReady = false;
    this.time = 0;
    this.events = [];
    this.fuseTime = 0;
    this.firstFuseDone = false;
    this.readyTime = 0;
    this.nextId = 0;
    const main = new Cell(this.nextId++, true, x, y, 0);
    main.growth = this.config.startGrowth;
    main.radius = this.targetRadius(main.growth);
    this.cells.push(main);
  }

  /** Set the pixels-per-screen-unit scale. Before the world has started, this also fixes the chunk size. */
  resize(_width: number, _height: number, scale: number): void {
    this.scale = scale;
    this.viewHalfDiag = Math.hypot(_width, _height) / 2 / Math.max(1e-6, scale);
    this.viewHalfW = _width / 2 / Math.max(1e-6, scale);
    this.viewHalfH = _height / 2 / Math.max(1e-6, scale);
    if (this.chunks.size === 0) this.chunkPx = this.config.chunkSize * scale;
    if (this.time === 0) this.main.radius = this.targetRadius(this.main.growth);
  }

  /** Events since the last call (eaten, divided, starved, ready, fused). */
  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Player click: start reorganizing, if the duplicates have absorbed enough. Returns whether it started. */
  requestFuse(): boolean {
    if (this.phase !== 'playing' || !this.groupReady) return false;
    this.startFuse(false);
    return true;
  }

  /**
   * A short click: every wandering duplicate turns back to the main cell (lured ones too). Returns how
   * many were called back; the cooldown only starts when someone was.
   */
  gather(): number {
    if (this.phase === 'playing') this.huddleTime = this.config.huddleTime; // every press huddles, cooldown or not
    if (this.phase !== 'playing' || this.gatherCooldown > 0) return 0;
    let n = 0;
    for (const cell of this.cells) {
      if (cell.isMain || cell.state !== 'forage') continue;
      this.rejoin(cell, false);
      n++;
    }
    if (n > 0) {
      this.gatherCooldown = this.config.gatherCooldown;
      this.events.push({ type: 'gather', x: this.main.x, y: this.main.y, count: n });
    }
    return n;
  }

  /** Living duplicates (the main cell not counted). */
  get duplicateCount(): number {
    let n = 0;
    for (const cell of this.cells) if (!cell.isMain && cell.state !== 'dying') n++;
    return n;
  }

  /** Hunters leave a group this small alone (owner, roadmap 1.1). Boss minions are not hunters here. */
  private ignoredBy(e: Enemy): boolean {
    if (this.leviathan) return false; // the Leviathan is swarmed (owner)
    return e.kind === 'hunter' && !e.minion && e.shardGroup === 0 && this.duplicateCount < this.config.hunterIgnoreBelow;
  }

  /** The mutation lab and tests: give a duplicate a mutation directly (toxic ones infect it, null makes it plain). */
  setMutation(cell: Cell, m: Mutation | null): void {
    if (cell.isMain) return;
    this.fxVersion++;
    if (m && m.toxic) {
      cell.before = isToxic(cell.mutation) ? cell.before : cell.mutation;
      cell.toxicLife = this.config.toxicLifetime;
      cell.cure = 0;
    } else {
      cell.lookSeed = m ? m.seed : null;
      cell.before = null;
      cell.toxicLife = 0;
    }
    cell.mutation = m;
    cell.pulse = 1.2;
  }

  /** Add a follower cell. Used for divisions, and by tests. */
  spawnExtra(x: number, y: number, vx = 0, vy = 0): Cell {
    const cell = new Cell(this.nextId++, false, x, y, this.targetRadius(0));
    cell.vx = vx;
    cell.vy = vy;
    // Sizes vary a little from duplicate to duplicate (from the id, so the random sequence is untouched).
    cell.sizeMul = 1 + (hash2(cell.id, 991) * 2 - 1) * this.config.duplicateSizeVariety;
    this.givePersonality(cell);
    this.cells.push(cell);
    return cell;
  }

  /**
   * Give a follower its own way of moving so the group does not look like a rigid formation:
   * calm (trails normally), shaky (fast jitter), circling (orbits the main cell, either direction),
   * roaming (slow wide drifting), sporadic (darts to a new spot every second or so) or flanking (holds
   * its place or leads the main cell while moving instead of trailing). Derived from the id, so the sim's random sequence is untouched.
   */
  private givePersonality(cell: Cell): void {
    const c = this.config;
    const h = (k: number): number => {
      const v = Math.sin((cell.id + 1) * 127.1 + k * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const kind = Math.floor(h(1) * 8); // 0 calm, 1 shaky, 2 circling, 3 roaming, 4 sporadic, 5 flanker, 6 wobbler, 7 laggard
    const w = c.wanderStrength;
    cell.roamPhaseX = h(2) * Math.PI * 2;
    cell.roamPhaseY = h(3) * Math.PI * 2;
    cell.roamFreqX = 0.4 + h(4) * 0.5;
    cell.roamFreqY = 0.4 + h(5) * 0.5;
    cell.shakePhase = h(6) * Math.PI * 2;
    cell.shakeFreq = 9 + h(7) * 5;
    cell.orbitAngle = h(8) * Math.PI * 2;
    cell.distMul = 1 + (h(9) - 0.4) * 0.5 * w;
    // Every cell has a little of each; its kind makes one of them stand out.
    cell.roamAmp = c.roamMax * w * (kind === 3 ? 0.6 + 0.4 * h(10) : 0.12);
    cell.shakeAmp = c.shakeMax * w * (kind === 1 ? 0.6 + 0.4 * h(11) : 0.06);
    // Calm cells trail like a normal group; the others partly or fully keep their place while moving.
    // Circlers keep circling at speed (they hardly trail); laggards trail more than a calm cell.
    const trail = kind === 0 ? 1 : kind === 5 ? 0.05 : kind === 2 ? 0.1 : kind === 7 ? 1.5 : 0.3 + 0.5 * h(14);
    cell.trailMul = 1 - (1 - trail) * Math.min(1, w);
    cell.wobbleAmp = c.wobbleMax * w * (kind === 6 ? 0.6 + 0.4 * h(20) : 0.04);
    cell.wobbleFreq = 2 + 2.5 * h(21);
    cell.wobblePhase = h(22) * Math.PI * 2;
    cell.springMul = kind === 7 ? 1 - Math.min(1, w) * (0.35 + 0.35 * h(23)) : 1;
    cell.lead = kind === 5 ? c.leadMax * w * (h(15) < 0.5 ? 0.2 : 0.4 + 0.6 * h(16)) : 0;
    cell.sporadicAmp = kind === 4 ? c.sporadicMax * w * (0.6 + 0.4 * h(17)) : 0;
    cell.sporadicPeriod = 0.5 + 1.1 * h(18);
    cell.sporadicPhase = h(19) * 10;
    cell.orbitSpeed = kind === 2 ? c.orbitSpeedMax * w * (0.5 + 0.5 * h(12)) * (h(13) < 0.5 ? -1 : 1) : c.orbitSpeedMax * w * 0.08 * (h(13) - 0.5);
  }

  step(dt: number, main: MainInput): void {
    this.fxVersion++;
    if (!(dt > 0)) return;
    this.time += dt;
    if (!this.calm) this.playTime += dt;
    const c = this.config;
    const mainCell = this.main;
    mainCell.x = main.x;
    mainCell.y = main.y;
    mainCell.vx = main.vx;
    mainCell.vy = main.vy;

    this.updateNutrients(dt);
    this.stepEnemies(dt, this.phase === 'playing');
    if (this.config.massGrowth) this.stepClumps(dt);
    this.settling = Math.max(0, this.settling - dt);
    if (this.tiersOn && this.stepsUp > 0 && this.settling <= 0) {
      this.stepFoodClumps(dt);
      // Owner 2026-12-07: carriers are too small after you reorganize. One left small withers once the view
      // has pulled back (it no longer counts, so a full-sized one comes off screen in its place).
      for (const e of this.enemies) if (this.smallCarrier(e)) e.dying = true;
    }
    this.applyCurrents(dt);

    if (this.phase === 'complete') {
      this.updateRadii(dt);
      return;
    }

    this.gatherCooldown = Math.max(0, this.gatherCooldown - dt);
    this.huddleTime = Math.max(0, this.huddleTime - dt);
    this.huddle += ((this.huddleTime > 0 ? 1 : 0) - this.huddle) * Math.min(1, dt * 4);
    this.stepCharge(dt);
    if (this.phase === 'fusing') {
      this.stepFusing(dt);
      this.updateRadii(dt);
      return;
    }

    // Followers: formation slots.
    const followers = this.cells.filter((cell) => !cell.isMain && cell.state !== 'dying');
    followers.sort((a, b) => a.id - b.id);
    let followerIndex = 0;
    for (const cell of followers) cell.slot = followerIndex++;
    this.followerCount = followerIndex;
    this.updateEngagement(main);
    this.idleTime = Math.hypot(main.vx, main.vy) < c.idleSpeed * this.scale ? this.idleTime + dt : 0;
    this.planFetching(followers);

    const hungerRate = (c.hungerRates[Math.min(this.level, c.hungerRates.length - 1)] ?? 0) * this.zoneMul(this.main.x, this.main.y, c.zoneHunger);
    this.toxicWater(followers, dt);
    const infected = followers.filter((x) => isToxic(x.mutation)).length;
    const toxicScale = c.toxicScaleBase + (followers.length > 0 ? infected / followers.length : 0) * c.toxicScaleShare;
    if (toxicScale !== this.toxicScale) this.fxVersion++; // cached effects scale with it
    this.toxicScale = toxicScale;
    this.updateTethers(followers);
    this.stepParasites(followers, dt);
    this.stepSymbiotes(followers, dt);
    this.stepPredator(followers);

    for (const cell of [...this.cells]) {
      if (cell.state === 'dying') {
        cell.deathTime += dt;
        cell.alpha = Math.max(0, 1 - cell.deathTime / c.deathDuration);
        continue;
      }
      cell.pulse = Math.max(0, cell.pulse - dt * 3);

      if (!cell.isMain) {
        cell.harm = Math.max(0, cell.harm - c.carrierHarmHeal * dt);
        cell.resistTime = Math.max(0, cell.resistTime - dt);
        const fx = this.effects(cell);
        if (fx.extraLife > 0) cell.lifeCharge = Math.min(1, cell.lifeCharge + fx.extraLife * dt);
        cell.frozen = Math.max(0, cell.frozen - dt);
        cell.calmTime = Math.max(0, cell.calmTime - dt);
        cell.biteTime = Math.max(0, cell.biteTime - dt);
        if (fx.frenzy > 0) this.frenzyLook(cell);
        if (fx.freeze > 0 && cell.frozen <= 0 && this.rng() < fx.freeze * dt) {
          cell.frozen = c.freezeTime;
          this.events.push({ type: 'freeze', x: cell.x, y: cell.y });
        }
        if (isToxic(cell.mutation)) {
          // The toxin kills an infected duplicate over time (slower for one that takes less damage).
          cell.toxicLife -= dt * (1 - Math.min(0.8, Math.max(0, fx.armour)));
          if (cell.toxicLife <= 0) {
            if (this.useExtraLife(cell)) {
              // A spare life cures it: it is its old self again.
              cell.mutation = cell.before;
              cell.toxicLife = 0;
              cell.before = null;
            } else {
              this.kill(cell, 'wither', 'toxic');
              continue;
            }
          }
        }
        this.updateHunger(cell, hungerRate, dt);
        if (!isDying(cell)) this.moveFollower(cell, main, dt);
      }
      if (!isDying(cell)) this.eatNutrients(cell);
      if (!isDying(cell)) this.tryDivide(cell);
    }

    this.stepFinal(dt, followers.filter((x) => x.state !== 'dying'));
    this.stepHypers(dt, followers.filter((x) => x.state !== 'dying'), hungerRate);
    this.trapContacts();
    this.stepThieves(dt);
    this.stepGlobs(dt);
    this.applyAttractors(dt);
    this.stepSpores(dt);
    this.stepBlooms(dt);
    this.spreadToxin(dt);
    this.erodeGenes(dt);
    this.purifyGenes(dt);
    this.cleanseToxin(dt);
    this.separate();
    this.cells = this.cells.filter((cell) => cell.state !== 'dying' || cell.alpha > 0);
    this.updateRadii(dt);
    this.updateReadiness(dt);
  }

  // ---------------------------------------------------------------------------------------

  /** Radius for a cell at this growth: half size right after dividing, full size when ready to divide again. */
  targetRadius(growth: number): number {
    const c = this.config;
    const full = c.baseRadius * (1 + c.levelGrowth * this.sizeTier) * (this.tiersOn ? c.cellSize : 1);
    return full * (this.minFrac + (1 - this.minFrac) * growth) * this.scale;
  }

  private divisionCost(): number {
    return this.config.divisionCostBase + this.config.divisionCostPerLevel * this.tier;
  }

  // --- Infinite nutrient world -------------------------------------------------------------

  /** Highest size stage available: it goes up by one every second reorganization. */
  get maxStage(): number {
    return this.tiersOn ? this.tier : Math.floor(this.sizeTier / 2); // tiers: one new size class per reorganize
  }

  /** Size multiplier of a stage: the same factor the camera zooms out by at that point, so things stay about as large on screen. */
  stageSize(stage: number): number {
    const c = this.config;
    return Math.pow(1 + c.levelGrowth * 2 * stage, c.zoomExponent);
  }

  /**
   * Size of a newly spawned nutrient: any stage from the smallest up to the current maximum, so
   * small nutrients keep spawning as you grow and larger ones join them. `r` is a random number in [0, 1).
   * (Proposal.)
   */
  nutrientSize(r: number = this.rng()): number {
    if (this.tiersOn) {
      // Owner 2026-12-07: food has a range that grows each tier; after the first tier, half comes from the previous tier's range.
      const share = this.tier > 0 ? this.config.olderRangeShare : 0;
      const older = r < share;
      const u = older ? r / share : (r - share) / (1 - share);
      const [lo, hi] = this.spawnRange('food', older ? this.tier - 1 : this.tier);
      return Math.sqrt((lo + (hi - lo) * u) * this.mainScale ** 2) / this.config.nutrientRadius;
    }
    return this.stageSize(Math.min(this.maxStage, Math.floor(r * (this.maxStage + 1))));
  }

  /** The largest nutrient size that can spawn right now. */
  nutrientMaxSize(): number {
    if (this.tiersOn) return Math.sqrt(this.spawnRange('food')[1] * this.mainScale ** 2) / this.config.nutrientRadius;
    return this.stageSize(this.maxStage);
  }

  /**
   * The mass of a meal of this radius (screen units): its area, radius squared (owner, roadmap 0.21).
   */
  mealValue(units: number): number {
    return units * units * this.config.mealMassScale;
  }

  /**
   * The cell that ate gains the meal's mass (owner: the duplicate that ate). Over its maximum it sheds
   * duplicates out of that mass (tryDivide); a big meal makes it swell visibly (proposal).
   */
  private feed(cell: Cell, mass: number, share = 1): void {
    // Owner 2026-12-07: eating adds the meal's mass to yours, exactly (appetite effects aside).
    const gain = mass * this.appetiteMul(cell) * share;
    const [min, max] = this.massRange(cell);
    this.setMass(cell, this.cellMass(cell) + gain);
    cell.pulse = Math.max(cell.pulse, 1 + Math.min(this.config.mealSwellMax, gain / (max - min)));
  }



  /** What a nutrient of this size is worth to the reorganize meter, in nutrient units: bigger ones give clearly more. */
  nutrientValue(size: number): number {
    return Math.max(1, Math.round(Math.pow(size, 1.5)));
  }

  /** Distance from the main cell (pixels) within which something could be on screen: the camera may sit up to half a screen off the cell. */
  private viewRadius(): number {
    return (1.6 * this.viewHalfDiag * this.scale) / Math.max(0.2, this.viewZoom);
  }

  private chunkArea(): number {
    return (this.config.chunkSize * this.config.chunkSize) / 1_000_000;
  }

  /** Expected nutrients per chunk right now (rises with level). */
  private chunkExpected(): number {
    const c = this.config;
    const area = this.chunkArea();
    return c.nutrientDensity * area + (c.nutrientsPerLevel * this.tier * area) / SCREEN_AREA_M;
  }

  private chunkRng(cx: number, cy: number): () => number {
    const h = (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(this.seed | 0, 83492791)) >>> 0;
    return mulberry32(h);
  }

  private loadChunk(cx: number, cy: number): void {
    const key = chunkKey(cx, cy);
    const chunk: Chunk = { cx, cy, count: 0, timer: 0, centers: [], target: 0 };
    this.chunks.set(key, chunk);
    const rng = this.chunkRng(cx, cy);
    const c = this.config;
    const main = this.cells[0];
    const avoid = this.targetRadius(1) * 3;
    const foodMul = this.zoneMul((cx + 0.5) * this.chunkPx, (cy + 0.5) * this.chunkPx, c.zoneFood);
    const isStartChunk = !!main && !this.startClusterDone && this.chunkExpected() > 0 && Math.floor(main.x / this.chunkPx) === cx && Math.floor(main.y / this.chunkPx) === cy;
    // Some chunks hold just one or two lone nutrients instead of a cluster.
    // Lone nutrients follow the zone too (none in toxic zones, owner 2026-12-04).
    if (!isStartChunk && this.chunkExpected() > 0 && rng() < c.sparseChunkChance * Math.min(1, foodMul)) {
      const count = 1 + Math.floor(rng() * 2);
      for (let i = 0; i < count; i++) {
        this.placeFood((cx + rng()) * this.chunkPx, (cy + rng()) * this.chunkPx, rng, key, chunk);
      }
      chunk.target = count;
      chunk.centers = [{ x: (cx + 0.5) * this.chunkPx, y: (cy + 0.5) * this.chunkPx, spread: this.chunkPx * 0.45 }];
      return;
    }
    // Nutrients come in clusters: the expected number per chunk is the same as before, but gathered.
    const clusters = (this.chunkExpected() * foodMul) / c.clusterSize;
    let n = Math.floor(clusters) + (rng() < clusters - Math.floor(clusters) ? 1 : 0);
    const spread = c.clusterSpread * this.scale;
    const centers: { x: number; y: number; spread: number }[] = [];
    for (let i = 0; i < n; i++) {
      centers.push({ x: (cx + 0.1 + 0.8 * rng()) * this.chunkPx, y: (cy + 0.1 + 0.8 * rng()) * this.chunkPx, spread });
    }
    // The very first screen always has a cluster close by, so a new game never starts in an empty sea.
    if (main && !this.startClusterDone && this.chunkExpected() > 0 && Math.floor(main.x / this.chunkPx) === cx && Math.floor(main.y / this.chunkPx) === cy) {
      const a = rng() * Math.PI * 2;
      centers.push({ x: main.x + Math.cos(a) * 260 * this.scale, y: main.y + Math.sin(a) * 260 * this.scale, spread });
      n++;
      this.startClusterDone = true;
    }
    for (const center of centers) {
      const size = Math.max(2, Math.round(c.clusterSize * (0.6 + 0.8 * rng())));
      for (let i = 0; i < size; i++) {
        const a = rng() * Math.PI * 2;
        const d = center.spread * Math.sqrt(rng());
        let x = center.x + Math.cos(a) * d;
        let y = center.y + Math.sin(a) * d;
        if (main && Math.hypot(x - main.x, y - main.y) <= avoid) {
          x = center.x + Math.cos(a + Math.PI) * d;
          y = center.y + Math.sin(a + Math.PI) * d;
        }
        this.placeFood(x, y, rng, key, chunk);
      }
      chunk.target += size;
    }
    chunk.centers = centers;
  }

  private placeFood(x: number, y: number, rng: () => number, key: number, chunk: Chunk): void {
    const phase = rng() * 6.28;
    const size = this.nutrientSize(rng());
    const k = this.keepClear;
    if (k && Math.hypot(x - k.x, y - k.y) < k.r) return;
    this.nutrients.push({ x, y, vx: 0, vy: 0, phase, chunk: key, size });
    chunk.count++;
  }

  /** The smallest mass a kind spawns at right now (the older of the two tiers' ranges). */
  private smallestSpawn(kind: keyof OriginConfig['spawnMass']): number {
    return this.spawnRange(kind, Math.max(0, this.tier - 1))[0] * this.mainScale ** 2;
  }

  /**
   * Owner 2026-12-07: food too small for the new sizes gathers into clumps. A small piece drifts to the
   * nearest other small one and they become one of their summed mass, until it is as big as food spawns.
   */
  private stepFoodClumps(dt: number, instant = false): void {
    const c = this.config;
    const least = (Math.sqrt(this.smallestSpawn('food')) / c.nutrientRadius) * 0.98;
    const small = this.nutrients.filter((n) => (n.size ?? 1) < least);
    if (small.length < 2) return;
    const range = c.clumpRange * this.scale;
    const pull = c.clumpPull * this.scale * dt;
    const gone = new Set<Nutrient>();
    for (const a of small) {
      if (gone.has(a)) continue;
      let best: Nutrient | null = null;
      let bestD = range;
      for (const b of small) {
        if (b === a || gone.has(b)) continue;
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
      if (!best) continue;
      if (bestD <= this.nutrientRadius(a) + this.nutrientRadius(best) + pull) {
        if (instant) {
          // Between the two, weighted by mass, so a clump sits where its pieces were.
          const wa = (a.size ?? 1) ** 2;
          const wb = (best.size ?? 1) ** 2;
          a.x = (a.x * wa + best.x * wb) / (wa + wb);
          a.y = (a.y * wa + best.y * wb) / (wa + wb);
        }
        a.size = Math.hypot(a.size ?? 1, best.size ?? 1);
        delete a.chunk;
        gone.add(best);
        continue;
      }
      a.x += ((best.x - a.x) / bestD) * pull;
      a.y += ((best.y - a.y) / bestD) * pull;
    }
    if (gone.size === 0) return;
    this.nutrients = this.nutrients.filter((n) => !gone.has(n));
    for (const [cell, n] of this.fetching) if (gone.has(n)) this.fetching.delete(cell);
  }

  /** Keep chunks near every living cell loaded (more around the main cell), and drop far ones. */
  private updateChunks(): void {
    const need = new Set<number>();
    const keep = new Set<number>();
    for (const cell of this.cells) {
      if (cell.state === 'dying') continue;
      // Zoomed out, more of the world is visible, so load further around the main cell.
      // Load everything that can be on screen (the camera may sit up to about half a screen off the main cell).
      const r = cell.isMain ? Math.min(MAX_LOAD_RADIUS, Math.max(LOAD_RADIUS_MAIN, Math.ceil((1.6 * this.viewHalfDiag) / Math.max(0.2, this.viewZoom) / this.config.chunkSize) + 1)) : LOAD_RADIUS_EXTRA;
      const cx = Math.floor(cell.x / this.chunkPx);
      const cy = Math.floor(cell.y / this.chunkPx);
      for (let dx = -(r + 1); dx <= r + 1; dx++) {
        for (let dy = -(r + 1); dy <= r + 1; dy++) {
          const key = chunkKey(cx + dx, cy + dy);
          keep.add(key);
          if (Math.abs(dx) <= r && Math.abs(dy) <= r) need.add(key);
        }
      }
    }
    for (const key of need) {
      if (this.chunks.has(key)) continue;
      const cx = Math.floor(key / 65536) - 32768;
      const cy = (key % 65536) - 32768;
      this.loadChunk(cx, cy);
    }
    this.keepClear = null;
    let dropped = false;
    for (const key of this.chunks.keys()) {
      if (!keep.has(key)) {
        this.chunks.delete(key);
        dropped = true;
      }
    }
    if (dropped) this.nutrients = this.nutrients.filter((n) => n.chunk === undefined || this.chunks.has(n.chunk));
  }

  private updateNutrients(dt: number): void {
    const c = this.config;
    if (this.calm) {
      this.moveNutrients(dt);
      return;
    }
    this.updateChunks();

    // Respawn: loaded chunks refill slowly up to their target, but never where the player can see
    // them (nothing appears on screen; nutrients only come in at the start and in the chunks that
    // load beyond the edge as you travel).
    const interval = c.nutrientRespawn * (SCREEN_AREA_M / this.chunkArea());
    const m = this.main;
    const visibleR = this.viewRadius();
    for (const [key, chunk] of this.chunks) {
      if (chunk.count >= chunk.target || chunk.centers.length === 0) {
        chunk.timer = 0;
        continue;
      }
      const x0 = chunk.cx * this.chunkPx;
      const y0 = chunk.cy * this.chunkPx;
      const gapX = Math.max(x0 - m.x, 0, m.x - (x0 + this.chunkPx));
      const gapY = Math.max(y0 - m.y, 0, m.y - (y0 + this.chunkPx));
      if (Math.hypot(gapX, gapY) < visibleR) {
        chunk.timer = 0;
        continue;
      }
      chunk.timer += dt;
      if (chunk.timer >= interval) {
        chunk.timer = 0;
        this.spawnNutrient(key, chunk);
      }
    }
    this.moveNutrients(dt);
  }

  /** Nutrients drift a little. */
  private moveNutrients(dt: number): void {
    const drift = this.config.nutrientDrift * this.scale;
    for (const n of this.nutrients) {
      n.phase += dt;
      n.vx += (this.rng() - 0.5) * drift * 8 * dt;
      n.vy += (this.rng() - 0.5) * drift * 8 * dt;
      const sp = Math.hypot(n.vx, n.vy);
      if (sp > drift) {
        n.vx *= drift / sp;
        n.vy *= drift / sp;
      }
      n.x += n.vx * dt;
      n.y += n.vy * dt;
      if (n.fling) {
        n.x += n.fling.vx * dt;
        n.y += n.fling.vy * dt;
        const k = Math.exp(-3 * dt);
        n.fling.vx *= k;
        n.fling.vy *= k;
        if (Math.hypot(n.fling.vx, n.fling.vy) < 5 * this.scale) delete n.fling;
      }
    }
  }

  private spawnNutrient(key: number, chunk: Chunk): void {
    const avoid = this.targetRadius(1) * 3;
    const mainCell = this.main;
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 6; tries++) {
      // Regrow inside one of the chunk's clusters.
      const center = chunk.centers[Math.floor(this.rng() * chunk.centers.length)] as { x: number; y: number; spread: number };
      const a = this.rng() * Math.PI * 2;
      const d = center.spread * Math.sqrt(this.rng());
      x = center.x + Math.cos(a) * d;
      y = center.y + Math.sin(a) * d;
      if (!mainCell || Math.hypot(x - mainCell.x, y - mainCell.y) > avoid) break;
    }
    this.nutrients.push({ x, y, vx: 0, vy: 0, phase: this.rng() * 6.28, chunk: key, size: this.nutrientSize() });
    chunk.count++;
  }

  private updateHunger(cell: Cell, rate: number, dt: number): void {
    const c = this.config;
    cell.hunger = Math.min(1, cell.hunger + rate * this.hungerMul(cell) * (cell.state === 'forage' ? c.wanderHungerMul : 1) * dt);
    cell.graceTime = Math.max(0, cell.graceTime - dt);
    if (cell.hunger >= this.starveAt(cell) && this.useExtraLife(cell)) cell.hunger = c.driftStart;
    if (cell.hunger >= this.starveAt(cell)) {
      cell.state = 'dying';
      cell.deathTime = 0;
      this.events.push({ type: 'starve', x: cell.x, y: cell.y });
      this.onDeath(cell, 'hunger');
      return;
    }
    if (cell.state === 'follow') {
      if (cell.hunger >= this.driftStartFor(cell) && cell.graceTime <= 0) {
        this.startWandering(cell);
        cell.hungry = true;
      }
    } else if (cell.state === 'forage') {
      cell.wanderTime += dt;
      if (cell.dash && !(cell.target && !cell.target.dying)) {
        this.rejoin(cell, false);
        return;
      }
      const m = this.main;
      const reach = Math.max(c.reattachRadius * this.scale, m.radius * 4) * (1 + Math.max(0, this.effects(cell).reach, this.power.main.reach));
      if (cell.hunger <= c.rejoinBelow && !cell.lured) this.rejoin(cell, true);
      else if (cell.wanderTime >= c.minWander && !(cell.target && !cell.target.dying) && Math.hypot(cell.x - m.x, cell.y - m.y) <= reach) this.rejoin(cell, false);
    }
  }

  private startWandering(cell: Cell): void {
    const m = this.main;
    cell.state = 'forage';
    cell.wanderTime = 0;
    cell.wanderAngle = Math.atan2(cell.y - m.y, cell.x - m.x) + (this.rng() - 0.5) * 1.6;
  }

  private rejoin(cell: Cell, fed: boolean): void {
    cell.state = 'follow';
    cell.lured = false;
    cell.hungry = false;
    cell.target = null;
    cell.dash = false;
    cell.calmTime = this.config.frenzyCalm;
    cell.graceTime = this.config.reattachGrace;
    cell.wanderTime = 0;
    cell.pulse = 1;
    this.events.push({ type: 'reattach', x: cell.x, y: cell.y, fed });
  }

  private slotPosition(cell: Cell, main: MainInput): { x: number; y: number } {
    const c = this.config;
    const mainCell = this.main;
    const r = mainCell.radius;
    // Owner 2026-12-08: the bigger you are, the closer your duplicates keep. Spacing is measured in u, which
    // grows much slower than the main cell (u = r at the start), and starts at the main cell's rim.
    const g = this.mainGrowth;
    const u = (r / g) * Math.pow(g, c.formationGrow);
    const i = cell.slot;
    const angle = i * GOLDEN_ANGLE + cell.orbitAngle;
    const dist = (r + u * (c.slotSpacing * (0.9 + 0.75 * Math.sqrt(i + 1)) - 1)) * cell.distMul;
    let ox = Math.cos(angle) * dist;
    let oy = Math.sin(angle) * dist;

    // Stretch along the direction of travel and trail behind when moving fast.
    const ux = Math.cos(main.heading);
    const uy = Math.sin(main.heading);
    const sFull = Math.min(1, main.speedNorm);
    const s = sFull * cell.trailMul;
    const along = ox * ux + oy * uy;
    const perpX = ox - along * ux;
    const perpY = oy - along * uy;
    const stretched = along * (1 + c.stretchGain * s) - c.backShift * u * s + cell.lead * u * sFull;
    ox = perpX + ux * stretched;
    oy = perpY + uy * stretched;
    // Personal wandering: slow roaming plus a fast shake.
    const t = this.time;
    ox += u * (cell.roamAmp * Math.sin(t * cell.roamFreqX + cell.roamPhaseX) + cell.shakeAmp * Math.sin(t * cell.shakeFreq + cell.shakePhase));
    oy += u * (cell.roamAmp * Math.sin(t * cell.roamFreqY + cell.roamPhaseY) + cell.shakeAmp * Math.cos(t * cell.shakeFreq * 1.13 + cell.shakePhase));
    // Wobble: sway across the direction of travel, more when moving.
    if (cell.wobbleAmp > 0) {
      const sway = cell.wobbleAmp * u * Math.sin(t * cell.wobbleFreq + cell.wobblePhase) * (0.4 + 0.6 * sFull);
      ox += -uy * sway;
      oy += ux * sway;
    }
    // Sporadic: hop to a new spot every so often (the follow spring makes it a quick dart).
    if (cell.sporadicAmp > 0) {
      const epoch = Math.floor(t / cell.sporadicPeriod + cell.sporadicPhase);
      const a = hash2(cell.id, epoch) * Math.PI * 2;
      const d = cell.sporadicAmp * (0.3 + 0.7 * hash2(cell.id + 77, epoch));
      ox += Math.cos(a) * d * u;
      oy += Math.sin(a) * d * u;
    }
    // Holding to reorganize draws the group in.
    // Slow at first, then everyone hurries in (so holding visibly gathers pace).
    // A left click huddles them a little closer for a moment (owner 2026-12-08).
    const pull = (1 - c.holdDrawIn * this.charge * this.charge * (3 - 2 * this.charge)) * (1 - c.huddleSqueeze * this.huddle);
    return { x: main.x + ox * pull, y: main.y + oy * pull };
  }

  /** Where an idle duplicate goes to fetch its food, if it is fetching. */
  private fetchSlot(cell: Cell): { x: number; y: number } | null {
    const n = this.fetching.get(cell);
    return n ? { x: n.x, y: n.y } : null;
  }

  private moveFollower(cell: Cell, main: MainInput, dt: number): void {
    const c = this.config;
    if (cell.frozen > 0) {
      // Frozen in place: it does not move at all for a moment.
      cell.vx = 0;
      cell.vy = 0;
      return;
    }
    const kind = cell.mutation?.kind;
    if (cell.state === 'follow') {
      cell.orbitAngle += cell.orbitSpeed * dt * (kind === 'bloat' ? c.bloatSway : 1);
      const e = this.engaged;
      let withMain = false;
      // Feeding: spread evenly round the carrier's rim instead of following the main cell.
      const host = cell.mutation?.kind === 'parasite' || cell.symbiote ? cell.host : null;
      const fin = host ? null : this.finalSlot(cell, main);
      const slot = host
        ? { x: host.x + Math.cos(cell.orbitAngle) * host.radius * 1.25, y: host.y + Math.sin(cell.orbitAngle) * host.radius * 1.25 }
        : fin && (this.lunge || !e)
        ? ((withMain = fin.carry), { x: fin.x, y: fin.y })
        : e
        ? (() => {
            const a = (cell.slot / Math.max(1, this.followerCount)) * Math.PI * 2 + this.time * 0.25;
            const r = e.radius + cell.radius * 0.45;
            return { x: e.x + Math.cos(a) * r, y: e.y + Math.sin(a) * r };
          })()
        : this.swarmSlot(cell) ?? this.fetchSlot(cell) ?? ((withMain = true), this.slotPosition(cell, main));
      // A trap close by draws the duplicate's place toward it, more the closer it gets (owner, 2026-12-02).
      const lure = this.trapLure(cell);
      if (lure) {
        slot.x += (lure.x - slot.x) * lure.w * c.trapLean;
        slot.y += (lure.y - slot.y) * lure.w * c.trapLean;
        // Too close for too long and it breaks off and wanders toward the trap.
        if (cell.graceTime <= 0 && this.rng() < lure.w * c.trapLureRate * dt) {
          this.startWandering(cell);
          cell.lured = true;
          cell.wanderAngle = Math.atan2(lure.y - cell.y, lure.x - cell.x);
        }
      }
      // Toxic attraction: its place is pulled toward the nearest trap, toxic cell or enemy.
      const pull = this.tethered.has(cell) ? 0 : this.effects(cell).attraction;
      if (pull > 0) {
        const t = this.nearestThreat(cell);
        if (t) {
          slot.x += (t.x - slot.x) * pull;
          slot.y += (t.y - slot.y) * pull;
        }
      }
      const gs = this.speedMul(cell);
      const k = c.followSpring * cell.springMul * gs * gs * (kind === 'bloat' ? c.bloatSpring : 1);
      const damping = 2 * Math.sqrt(k) * (cell.springMul < 1 ? 0.55 : 1) * (kind === 'bloat' ? 1.6 : 1); // laggards are loosely damped, so they swing
      // In formation they move with you, so the group flows along; laggards and bloated ones less.
      const carry = withMain ? c.followCarry * Math.min(1, cell.springMul) * (kind === 'bloat' ? c.bloatSpring : 1) : 0;
      cell.vx += (k * (slot.x - cell.x) - damping * (cell.vx - carry * main.vx)) * dt;
      cell.vy += (k * (slot.y - cell.y) - damping * (cell.vy - carry * main.vy)) * dt;
      const cap = ((this.fetching.has(cell) ? c.idleForageSpeed : c.followCap) * gs * (this.lunge ? 3 : 1) * this.scale) / Math.max(0.2, this.viewZoom);
      const sp = Math.hypot(cell.vx, cell.vy);
      if (sp > cap) {
        cell.vx *= cap / sp;
        cell.vy *= cap / sp;
      }
    } else {
      // Wandering: a random walk. The cell does not seek food; it may bump into some.
      const speed = (c.forageSpeed * this.speedMul(cell) * this.scale) / Math.max(0.2, this.viewZoom);
      cell.wanderAngle += (this.rng() - 0.5) * 2 * c.wanderTurn * Math.sqrt(dt);
      const lure = this.trapLure(cell);
      if (lure) {
        // Wandering cells turn toward a nearby trap.
        const to = Math.atan2(lure.y - cell.y, lure.x - cell.x);
        const diff = Math.atan2(Math.sin(to - cell.wanderAngle), Math.cos(to - cell.wanderAngle));
        cell.wanderAngle += diff * Math.min(1, (0.5 + lure.w) * 6 * dt);
      }
      const t = cell.target;
      if (t && !t.dying) cell.wanderAngle = Math.atan2(t.y - cell.y, t.x - cell.x);
      const chase = t && !t.dying ? (c.frenzySpeed * this.speedMul(cell) * this.scale) / Math.max(0.2, this.viewZoom) : speed;
      const wantX = Math.cos(cell.wanderAngle) * chase;
      const wantY = Math.sin(cell.wanderAngle) * chase;
      const blend = 1 - Math.exp(-6 * dt);
      cell.vx += (wantX - cell.vx) * blend;
      cell.vy += (wantY - cell.vy) * blend;
    }
    if (kind === 'frenzy' && this.rng() < c.frenzyTwitchRate * dt) {
      // Frenzy (entry 106): sporadic, jerky twitches.
      const a = this.rng() * Math.PI * 2;
      const kick = (c.frenzyTwitch * (0.5 + this.rng()) * this.scale) / Math.max(0.2, this.viewZoom);
      cell.vx += Math.cos(a) * kick;
      cell.vy += Math.sin(a) * kick;
    } else if (kind === 'bloat') {
      // Bloat (entry 106): heavy, dragging.
      const drag = Math.exp(-c.bloatDrag * dt);
      cell.vx *= drag;
      cell.vy *= drag;
    }
    cell.x += cell.vx * dt;
    cell.y += cell.vy * dt;
  }

  private eatNutrients(cell: Cell): void {
    const c = this.config;
    for (let i = this.nutrients.length - 1; i >= 0; i--) {
      const n = this.nutrients[i];
      if (!n) continue;
      const reach = cell.radius + c.nutrientRadius * (n.size ?? 1) * this.scale;
      if (Math.hypot(n.x - cell.x, n.y - cell.y) <= reach) {
        this.nutrients.splice(i, 1);
        if (n.chunk !== undefined) {
          const chunk = this.chunks.get(n.chunk);
          if (chunk) chunk.count = Math.max(0, chunk.count - 1);
        }
        const value = this.nutrientValue(n.size ?? 1);
        if (!cell.isMain) this.extraEaten += this.meterGain(value);
        else if (this.leviathan) this.leviathan.mass = Math.min(this.config.leviathanMassMax, this.leviathan.mass + value * this.config.leviathanEat * 0.3);
        this.feed(cell, this.mealValue(c.nutrientRadius * (n.size ?? 1)));
        if (!cell.isMain) {
          const relief = Math.min(1, c.eatRelief * (1 + 0.1 * (value - 1)));
          cell.hunger = Math.max(0, cell.hunger - relief);
        }
        this.events.push({ type: 'eat', x: n.x, y: n.y, cellId: cell.id, value });
      }
    }
  }

  // ---------------------------------------------------------------------------------------
  // Enemies (proposals). Bigger cells eat smaller ones. Level 0 has none; prey appear first, then hunters.

  /** Reference enemy size (screen units) at a size stage. Higher stages start spawning every second reorganization, alongside the smaller ones. */
  /**
   * A spawn's size (screen units) from its mass range (owner 2026-12-07), leaning to the small end by `lean`
   * (1 = even; higher = more small ones). Scaled with the main cell's slight growth, so it stays relative.
   */
  spawnUnits(kind: keyof OriginConfig['spawnMass'], lean = 1.6, from = 0, to = 1): number {
    const t = this.tier > 0 && this.rng() < this.config.olderRangeShare ? this.tier - 1 : this.tier;
    const [lo, hi] = this.spawnRange(kind, t);
    const u = from + (to - from) * Math.pow(this.rng(), lean);
    return Math.sqrt((lo + (hi - lo) * u) * this.mainScale ** 2);
  }

  /**
   * A kind's mass range at a tier (owner 2026-12-07): it grows against you every reorganize, by its kind's
   * tierGrowth each tier. Tier 0 is the base range.
   */
  spawnRange(kind: keyof OriginConfig['spawnMass'], tier = this.tier): [number, number] {
    const c = this.config;
    const [lo, hi] = c.spawnMass[kind];
    const g = Math.pow(c.tierGrowth[kind], Math.max(0, Math.min(tier, c.sizeLevelCap)));
    return [lo * g, hi * g];
  }

  /** Mass as the dev view shows it: with tiers, in the frame where you are about 150 (screen units squared). */
  shownMass(cell: Cell): number {
    return this.tiersOn ? this.cellMass(cell) : this.trueMass(cell);
  }

  shownMassOfRadius(px: number): number {
    return this.tiersOn ? (px / this.scale) ** 2 : this.trueMassOfRadius(px);
  }

  enemyBaseUnits(stage: number): number {
    return this.config.baseRadius * (1 + this.config.enemyLevelGrowth * this.sizeTier) * this.stageSize(stage);
  }

  /** Bigger enemies are slower; higher levels are faster. */
  /** Gathered (gameplay update, proposal): an enemy with enough others close round it is in a clump. */
  private markGathered(): void {
    const c = this.config;
    const gap = c.gatherGap * this.scale;
    const live = this.enemies.filter((e) => !e.dying && e.kind !== 'boss' && !isSiege(e));
    for (const e of this.enemies) e.gathered = false;
    for (const e of live) {
      let n = 0;
      for (const o of live) if (o !== e && Math.hypot(o.x - e.x, o.y - e.y) <= e.radius + o.radius + gap) n++;
      e.gathered = n >= c.gatherCount;
    }
  }

  private enemySpeedFactor(e: Enemy): number {
    // Bigger than the stage's own base size = slower; stage 3 things are not slower just for being on a larger scale.
    const ratio = e.units / (this.config.baseRadius * this.stageSize(e.stage));
    return Math.min(1.25, Math.max(0.55, 1.3 - 0.3 * ratio)) * (1 + this.config.enemySpeedPerLevel * this.tier);
  }

  /** How much more area the camera shows now than at level 0 (it zooms out as the cell grows). */
  get areaShown(): number {
    const c = this.config;
    const zoomOut = Math.pow(1 + c.levelGrowth * this.sizeTier, c.zoomExponent);
    return zoomOut * zoomOut;
  }

  /** Enemies wanted around the player right now: more with each level, and more again to fill the bigger view. */
  enemyTargets(): { prey: number; hunters: number } {
    const c = this.config;
    if (this.tier < c.enemyStartLevel) return { prey: 0, hunters: 0 };
    const area = this.areaShown;
    // The zone you are in sets how crowded it is (milestone 3).
    const m = this.main;
    const preyMul = m ? this.zoneMul(m.x, m.y, c.zonePrey) : 1;
    const hunterMul = m ? this.zoneMul(m.x, m.y, c.zoneHunters) : 1;
    const prey = Math.min(c.preyMax, (c.preyBase + c.preyPerLevel * (this.tier - c.enemyStartLevel)) * Math.pow(area, c.preyAreaExponent) * preyMul);
    const hunters = this.tier < c.hunterStartLevel ? 0 : Math.min(c.hunterMax, (c.hunterBase + c.hunterPerLevel * (this.tier - c.hunterStartLevel) * 0.5) * Math.pow(area, c.hunterAreaExponent) * hunterMul);
    return { prey: Math.floor(prey), hunters: Math.floor(hunters) };
  }

  /** Add an enemy. Used when spawning, dividing, and by tests. */
  spawnEnemy(kind: EnemyKind, x: number, y: number, units: number, breeder?: boolean): Enemy {
    const c = this.config;
    // A new hunter rolls its kind and is sized for it; a divided half keeps its parent's kind and size.
    const rolled = kind === 'hunter' && breeder === undefined;
    const isBreeder = kind === 'hunter' && (breeder ?? this.rng() < c.breederChance);
    if (rolled) units *= isBreeder ? c.breederSizeMul : c.chaserSizeMul;
    const e = new Enemy(this.nextId++, kind, x, y, units, this.scale);
    e.breeder = isBreeder;
    e.wanderAngle = this.rng() * Math.PI * 2;
    e.divideTimer = this.divideTime(e);
    if (kind === 'hunter') {
      const [lo, hi] = c.hunterSpeedRange;
      e.speedMul = (lo + (hi - lo) * this.rng()) * (isBreeder ? c.breederSpeedMul : 1);
    }
    this.enemies.push(e);
    return e;
  }

  /** Carriers and toxic cells never divide; their timer is just kept away from zero (no randomness used). */
  private nextDivideTimeFixed(): number {
    return 1e9;
  }

  /** An enemy's next divide time: breeders much sooner, chasers much later. */
  private divideTime(e: Enemy): number {
    const c = this.config;
    return this.nextDivideTime() * (e.kind !== 'hunter' ? 1 : e.breeder ? c.breederDivideMul : c.chaserDivideMul);
  }

  private nextDivideTime(): number {
    const [lo, hi] = this.config.enemyDivideInterval;
    return lo + (hi - lo) * this.rng();
  }

  private stepEnemies(dt: number, interact: boolean): void {
    const c = this.config;
    const m = this.main;
    this.mainGrace = Math.max(0, this.mainGrace - dt);
    this.knockX *= Math.exp(-4 * dt);
    this.knockY *= Math.exp(-4 * dt);

    // Spawn up to the target counts, just outside the screen, and drop those left far behind.
    // Enemies left far behind are dropped, a little beyond the area that is kept populated.
    const despawnR = Math.max(c.despawnDistance * this.scale, this.spawnRadius() * c.enemyActiveRange * 1.25);
    this.enemies = this.enemies.filter((e) => (e.dying ? e.alpha > 0 : e.kind === 'boss' || e.guard || Math.hypot(e.x - m.x, e.y - m.y) < despawnR));
    if (interact && !this.calm) {
      // Only enemies near the player count, so wherever you travel the area around you fills up again.
      const target = this.enemyTargets();
      const activeR = this.spawnRadius() * c.enemyActiveRange;
      const near = this.enemies.filter((e) => !e.dying && !this.outgrown(e) && Math.hypot(e.x - m.x, e.y - m.y) < activeR);
      let prey = near.filter((e) => e.kind === 'prey' && !e.thief).length;
      let hunters = near.filter((e) => e.kind === 'hunter' && !e.mimic).length;
      const total = target.prey + target.hunters;
      this.enemyTimer = Math.max(0, this.enemyTimer - dt);
      if (!this.bossFight && this.enemyTimer <= 0 && (prey < target.prey || hunters < target.hunters)) {
        // The emptier the area, the faster it refills: several groups at once when it is nearly empty
        // (for example after a long trip at top speed).
        const fullness = (prey + hunters + 1) / (total + 1);
        const bursts = fullness < 0.5 ? 12 : fullness < 0.9 ? 8 : 2;
        for (let i = 0; i < bursts && (prey < target.prey || hunters < target.hunters); i++) {
          const kind: EnemyKind = hunters < target.hunters && (prey >= target.prey || this.rng() < 0.4) ? 'hunter' : 'prey';
          const made = this.spawnGroup(kind, kind === 'prey' ? target.prey - prey : target.hunters - hunters);
          if (kind === 'prey') prey += made;
          else hunters += made;
        }
        this.enemyTimer = c.enemySpawnInterval * Math.min(1, Math.max(0.1, fullness * fullness));
      }
      if (!this.bossFight) this.spawnMutationThings(dt, near);
      this.updateBoss(dt);
    }
    for (const cell of this.cells) if (!cell.isMain && cell.state !== 'dying') this.keepOut(cell, cell);

    const players = this.cells.filter((p) => p.state !== 'dying');
    this.slowers = [];
    for (const p of players) {
      if (p.isMain) continue;
      const v = this.effects(p).slow;
      if (v > 0) this.slowers.push({ x: p.x, y: p.y, v });
    }
    const activeRange = this.spawnRadius() * c.enemyActiveRange;
    this.markGathered();
    for (const e of [...this.enemies]) {
      if (e.dying) {
        e.deathTime += dt;
        e.alpha = Math.max(0, 1 - e.deathTime / c.deathDuration);
        e.radius *= 1 - 0.8 * dt;
        continue;
      }
      e.pulse = Math.max(0, e.pulse - dt * 3);
      e.backoff = Math.max(0, e.backoff - dt);
      e.exposed = Math.max(0, e.exposed - dt);
      e.units += (e.home - e.units) * (1 - Math.exp(-0.15 * dt));
      e.radius += (e.units * this.scale - e.radius) * (1 - Math.exp(-8 * dt));
      this.moveEnemy(e, players, dt);
      if (interact) {
        if (e.repel > 0) this.keepOff(e, players, dt);
        else this.enemyContacts(e, players, dt);
        if (!e.dying && !e.guard && e.fight > 0) {
          e.fight += dt;
          if (e.fight >= c.siegeTime) this.holdOut(e, players);
        }
        // Enemies also divide on their own, fairly often, while they are near the player (carriers and toxic cells never do).
        e.divideTimer -= dt;
        if (this.calm || this.bossFight || isSiege(e) || e.kind === 'toxic' || e.kind === 'boss' || e.minion || e.shardGroup > 0) e.divideTimer = this.nextDivideTimeFixed();
        else if (!e.dying && this.settling <= 0 && e.divideTimer <= 0 && Math.hypot(e.x - m.x, e.y - m.y) < activeRange) this.divideEnemy(e);
        else if (e.divideTimer <= 0) e.divideTimer = this.divideTime(e);
      }
    }
  }

  /** How far from the main cell enemies appear: just beyond the corners of the screen, whatever the zoom. */
  private spawnRadius(): number {
    return Math.max(this.config.spawnDistance, (1.15 * this.viewHalfDiag) / this.spawnZoom) * this.scale;
  }

  /** The most zoomed-out view coming up: the current zoom, or the one the camera is pulling back to. */
  private get spawnZoom(): number {
    const t = Number.isFinite(this.viewTargetZoom) ? this.viewTargetZoom : this.viewZoom;
    return Math.max(0.2, Math.min(this.viewZoom, t));
  }

  /**
   * Owner 2026-12-04: nothing spawns on your screen. A point inside the view (a circle round the camera
   * centre, padded by pad) is moved straight out past its edge.
   */
  private offScreen(p: { x: number; y: number }, pad: number): { x: number; y: number } {
    const cx = Number.isFinite(this.viewX) ? this.viewX : this.main.x;
    const cy = Number.isFinite(this.viewY) ? this.viewY : this.main.y;
    const r = (1.05 * this.viewHalfDiag * this.scale) / this.spawnZoom + pad;
    const dx = p.x - cx;
    const dy = p.y - cy;
    const d = Math.hypot(dx, dy);
    if (d >= r) return p;
    const a = d > 1e-6 ? Math.atan2(dy, dx) : this.rng() * Math.PI * 2;
    return { x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r };
  }

  /**
   * Spawn one enemy, a giant, or a clump of enemies together, somewhere in the ring between the
   * edge of the screen and the edge of the populated area, preferably in the direction the player
   * is heading, so there are enemies waiting before you get there. Returns how many it made.
   */
  private spawnGroup(kind: EnemyKind, deficit: number): number {
    const c = this.config;
    const m = this.main;
    // Any size stage up to the current maximum, so small enemies keep coming as bigger ones join them.
    const stage = Math.min(this.maxStage, Math.floor(this.rng() * (this.maxStage + 1)));
    const base = this.enemyBaseUnits(stage);
    // Prefer the way the player is heading, so travelling far keeps meeting new enemies.
    const speed = Math.hypot(m.vx, m.vy);
    const heading = Math.atan2(m.vy, m.vx);
    const ahead = speed > 150 * this.scale && this.rng() < 0.6;
    const pick = () => {
      const a = ahead ? heading + (this.rng() - 0.5) * 1.8 : this.rng() * Math.PI * 2;
      // Anywhere in the ring (uniform by area), not just right at its inner edge.
      const inner = this.spawnRadius();
      const outer = inner * c.enemyActiveRange * 0.95;
      const dist = Math.sqrt(inner * inner + (outer * outer - inner * inner) * this.rng());
      return { x: m.x + Math.cos(a) * dist, y: m.y + Math.sin(a) * dist };
    };
    const at = this.roomy(() => this.zonedPoint(pick, kind === 'prey' ? c.zonePrey : c.zoneHunters), kind === 'prey', kind === 'prey' ? c.zonePrey : c.zoneHunters);
    const cx = at.x;
    const cy = at.y;

    if (kind === 'hunter' && this.rng() < c.giantChance) {
      const [lo, hi] = c.giantSize;
      // Giants always use the largest size stage, so they stay giant on screen however far the camera has zoomed out.
      if (this.tiersOn) this.spawnGiant(cx, cy, this.spawnUnits('giant', 1));
      else this.spawnGiant(cx, cy, this.enemyBaseUnits(this.maxStage) * (lo + (hi - lo) * this.rng()), this.maxStage);
      return 1;
    }
    const [lo, hi] = kind === 'prey' ? c.preySize : c.hunterSize;
    // Biased toward the small end, so there are many small cells and a few big ones.
    // Owner 2026-12-07 (tiers): prey 20-50, hunters 50-200, relative to you; breeders from the top half, chasers the bottom.
    const breeder = kind === 'hunter' && this.tiersOn ? this.rng() < c.breederChance : undefined;
    const units = this.tiersOn
      ? kind === 'prey' ? this.spawnUnits('prey') : this.spawnUnits('hunter', 1.6 / this.zoneMul(cx, cy, c.zoneHunterSize), breeder ? 0.5 : 0, breeder ? 1 : 0.5)
      : base * (lo + (hi - lo) * Math.pow(this.rng(), 1.6)) * (kind === 'hunter' ? this.zoneMul(cx, cy, c.zoneHunterSize) : 1);
    let n = 1;
    if (this.rng() < c.clumpChance) n = 2 + Math.floor(this.rng() * Math.max(1, c.clumpMax - 1));
    if (kind === 'hunter') n = Math.min(n, 3);
    n = Math.max(1, Math.min(n, deficit + 2));
    for (let i = 0; i < n; i++) {
      const ang = this.rng() * Math.PI * 2;
      const d = c.clumpSpread * this.scale * Math.sqrt(this.rng());
      const member = this.spawnEnemy(kind, cx + Math.cos(ang) * d, cy + Math.sin(ang) * d, this.tiersOn ? units : units * (0.85 + 0.3 * this.rng()), breeder);
      member.stage = this.tiersOn ? 0 : stage;
      // A lone hunter sometimes sits in a patch of food: worth it, if you can deal with it.
      if (kind === 'hunter' && n === 1 && this.rng() < c.guardChance * Math.min(1, this.zoneMul(cx, cy, c.zoneFood))) this.guardPatch(member);
    }
    return n;
  }

  private moveEnemy(e: Enemy, players: Cell[], dt: number): void {
    const c = this.config;
    if (e.guard) {
      e.vx = e.vy = e.kickX = e.kickY = 0;
      return;
    }
    if (e.kind === 'boss') {
      this.moveBoss(e, dt);
      return;
    }
    if (e.held > 0) {
      // Clam: held fast.
      e.held -= dt;
      e.vx = 0;
      e.vy = 0;
      return;
    }
    const sc = this.scale * this.enemySpeedFactor(e) * e.speedMul * (e.gathered ? c.gatheredSlow : 1);
    const wanderSpeed = (e.kind === 'prey' ? c.preyWanderSpeed : c.hunterWanderSpeed) * sc;
    e.wanderAngle += (this.rng() - 0.5) * 2 * 1.5 * Math.sqrt(dt);
    if (e.post && Math.hypot(e.post.x - e.x, e.post.y - e.y) > c.guardLeash * this.scale) e.wanderAngle = Math.atan2(e.post.y - e.y, e.post.x - e.x);
    let wantX = Math.cos(e.wanderAngle) * wanderSpeed;
    let wantY = Math.sin(e.wanderAngle) * wanderSpeed;

    const glow = e.kind === 'prey' && !e.thief ? this.glowFor(e) : null;
    const lurking = e.mimic && !e.sprung && e.kind === 'hunter';
    const lure = !lurking && (this.baits.length > 0 || this.pearls.length > 0) ? this.lureFor(e) : null;
    if (lurking) {
      // Mimic: sits still like a piece of food. Glow's light exposes it and keeps it from springing; otherwise it
      // springs on the nearest cell it can eat that comes close, and from then on it is a hunter.
      e.lit = this.glowFor(e) ? c.mimicLit : Math.max(0, e.lit - dt);
      wantX = 0;
      wantY = 0;
      if (e.lit <= 0 && !this.ignoredBy(e)) {
        const reach = c.mimicSpring * this.scale + e.radius;
        for (const p of players) {
          if (e.radius < p.radius * c.eatRatio || Math.hypot(p.x - e.x, p.y - e.y) - p.radius > reach) continue;
          e.sprung = true;
          e.pulse = 1;
          this.burstFood(e, p);
          this.events.push({ type: 'mimicSpring', x: e.x, y: e.y });
          break;
        }
      }
    } else if (lure) {
      // Cocoon and Seedbed spores, and Pearls (owner 2026-12-07): it goes for the lure instead.
      const a = Math.atan2(lure.y - e.y, lure.x - e.x);
      const sp = (e.kind === 'hunter' ? c.hunterChaseSpeed : c.lureSpeed) * sc;
      wantX = Math.cos(a) * sp;
      wantY = Math.sin(a) * sp;
    } else if (glow) {
      // Glow (reworked 2026-12-03): entranced prey stop fleeing and swim into the light, slowing as they arrive.
      const dx = glow.x - e.x;
      const dy = glow.y - e.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const s = c.lureSpeed * this.scale * Math.min(1, d / (40 * this.scale));
      wantX = (dx / d) * s;
      wantY = (dy / d) * s;
    } else if (e.thief) {
      // Thief: goes for the nearest duplicate it can steal; once it has one it runs from the main cell.
      const sp = c.thiefSpeed * sc;
      let a = e.wanderAngle;
      let s = wanderSpeed;
      if (e.loot) {
        a = Math.atan2(e.y - this.main.y, e.x - this.main.x);
        s = sp;
      } else {
        let best: Cell | undefined;
        let bestD = c.thiefSight * this.scale;
        for (const p of players) {
          if (!this.stealable(p)) continue;
          const d = Math.hypot(p.x - e.x, p.y - e.y);
          if (d < bestD) {
            bestD = d;
            best = p;
          }
        }
        if (best) {
          a = Math.atan2(best.y - e.y, best.x - e.x);
          s = sp;
        }
      }
      wantX = Math.cos(a) * s;
      wantY = Math.sin(a) * s;
    } else if (e.kind === 'prey') {
      // Flee from the nearest cell that could eat it.
      let best: Cell | undefined;
      let bestD = c.preyFleeRange * this.scale;
      for (const p of players) {
        if (p.radius < e.radius * c.eatRatio) continue;
        const d = Math.hypot(p.x - e.x, p.y - e.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) {
        const a = Math.atan2(e.y - best.y, e.x - best.x);
        wantX = Math.cos(a) * c.preyFleeSpeed * sc;
        wantY = Math.sin(a) * c.preyFleeSpeed * sc;
      }
      if (e === this.engaged && e.attackers > 0) {
        // Surrounded: it can barely move.
        wantX *= c.bigPreyHeld;
        wantY *= c.bigPreyHeld;
        e.vx *= c.bigPreyHeld;
        e.vy *= c.bigPreyHeld;
      }
    } else if (isSiege(e)) {
      // Carriers and giants drift slowly and never hunt.
      const s = c.carrierSpeed * this.scale;
      wantX = Math.cos(e.wanderAngle) * s;
      wantY = Math.sin(e.wanderAngle) * s;
    } else if (e.kind === 'toxic') {
      // Toxic cells drift toward a healthy duplicate they can see (proposal); otherwise they wander slowly.
      const s = c.toxicSpeed * this.scale;
      let best: Cell | undefined;
      let bestD = c.toxicSight * this.scale;
      for (const p of players) {
        if (p.isMain || isToxic(p.mutation)) continue;
        const d = Math.hypot(p.x - e.x, p.y - e.y);
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      const a = best ? Math.atan2(best.y - e.y, best.x - e.x) : e.wanderAngle;
      let sp = best ? s : s * 0.6;
      let dir = a;
      if (e.spits && best) {
        e.aim = a;
        // A spitter keeps its distance and shoots; it backs away from what comes close.
        const range = c.spitRange * this.scale;
        if (bestD < range * 0.55) dir = a + Math.PI;
        else if (bestD < range * 0.9) sp = 0;
        e.spitTimer -= dt;
        if (bestD <= range && e.spitTimer <= 0 && e.held <= 0) {
          e.spitTimer = c.spitCooldown * (0.8 + 0.4 * this.rng());
          // A thick spray: it pours for a moment (below), each drop infecting the first healthy duplicate it touches.
          e.spraying = c.spitSprayTime;
          e.sprayOwed = 1;
          e.pulse = 1;
          this.events.push({ type: 'spit', x: e.x, y: e.y });
        }
      }
      if (e.spits && e.spraying > 0) {
        e.spraying -= dt;
        e.sprayOwed += c.spitSprayRate * dt;
        const gs = c.spitSpeed * this.scale;
        for (; e.sprayOwed >= 1; e.sprayOwed--) {
          const da = e.aim + (this.rng() + this.rng() - 1) * c.spitSpread;
          const v = gs * (0.65 + 0.5 * this.rng());
          this.globs.push({ x: e.x + Math.cos(da) * e.radius * 1.2, y: e.y + Math.sin(da) * e.radius * 1.2, vx: Math.cos(da) * v, vy: Math.sin(da) * v, life: c.spitSprayLife * (0.7 + 0.3 * this.rng()), s: c.spitDrop * (0.6 + 0.8 * this.rng()), k: this.rng() });
        }
        sp *= 0.3; // it braces while it sprays
      }
      wantX = Math.cos(dir) * sp;
      wantY = Math.sin(dir) * sp;
    } else if (e.kind === 'hunter' && !e.minion && this.decoys.length > 0 && this.decoyFor(e)) {
      // Angler: hunters chase the glowing decoy instead.
      const d = this.decoyFor(e) as { x: number; y: number };
      const a = Math.atan2(d.y - e.y, d.x - e.x);
      wantX = Math.cos(a) * c.hunterChaseSpeed * sc;
      wantY = Math.sin(a) * c.hunterChaseSpeed * sc;
    } else if (e.backoff > 0) {
      // Backing off after a bite: head away from the main cell.
      const a = Math.atan2(e.y - this.main.y, e.x - this.main.x);
      wantX = Math.cos(a) * c.hunterWanderSpeed * 1.5 * sc;
      wantY = Math.sin(a) * c.hunterWanderSpeed * 1.5 * sc;
    } else if (e.minion || e.shardGroup > 0) {
      // Boss minions go for the main cell; antidote shards for the nearest of your cells, whatever its size.
      let target: Cell = this.main;
      if (e.shardGroup > 0) {
        let bestD = Infinity;
        for (const p of players) {
          const d = Math.hypot(p.x - e.x, p.y - e.y);
          if (d < bestD) {
            bestD = d;
            target = p;
          }
        }
      }
      const a = Math.atan2(target.y - e.y, target.x - e.x);
      const s = (e.minion ? c.bossMinionSpeed : c.antidoteShardSpeed * e.pace) * this.scale;
      wantX = Math.cos(a) * s;
      wantY = Math.sin(a) * s;
    } else {
      // Chase the nearest cell it can eat, if one is in sight (a small group is left alone).
      let best: Cell | undefined;
      let bestD = c.hunterSight * this.scale;
      for (const p of this.ignoredBy(e) ? [] : players) {
        if (e.radius < p.radius * c.eatRatio && !(p.isMain && this.leviathan)) continue;
        if (p.hybrid === 'lantern') continue; // Lantern swarm: hunters never see these duplicates
        // Camouflaged duplicates are only noticed from close by.
        const d = Math.hypot(p.x - e.x, p.y - e.y) / (p.isMain ? 1 : Math.max(0.2, 1 - this.effects(p).camo));
        if (d < bestD) {
          bestD = d;
          best = p;
        }
      }
      if (best) {
        const a = Math.atan2(best.y - e.y, best.x - e.x);
        wantX = Math.cos(a) * c.hunterChaseSpeed * sc;
        wantY = Math.sin(a) * c.hunterChaseSpeed * sc;
        e.wanderAngle = a;
      }
    }
    // Duplicates with the slow bonus hold back enemies near them.
    const slowed = this.slowers.length > 0 ? 1 - this.slowAt(e.x, e.y, this.slowers) : 1;
    wantX *= slowed;
    wantY *= slowed;
    const blend = 1 - Math.exp(-4 * dt);
    e.vx += (wantX - e.vx) * blend;
    e.vy += (wantY - e.vy) * blend;
    const top = c.enemyMaxSpeed * this.scale * slowed;
    const sp = Math.hypot(e.vx, e.vy);
    if (sp > top) {
      e.vx *= top / sp;
      e.vy *= top / sp;
    }
    e.x += (e.vx + e.kickX) * dt;
    e.y += (e.vy + e.kickY) * dt;
    const kickDecay = Math.exp(-2.2 * dt);
    e.kickX *= kickDecay;
    e.kickY *= kickDecay;
  }

  /** Bigger eats smaller when they touch. A hunter reaching the main cell costs unbanked progress instead of ending the run. */
  private enemyContacts(e: Enemy, players: Cell[], dt: number): void {
    const c = this.config;
    if (isSiege(e)) {
      this.carrierContacts(e, players, dt);
      return;
    }
    if (e.thief && !e.loot && !e.dying) this.thiefGrab(e);
    if (e.mimic && e.sprung && !e.dying) this.plowFood(e, dt);
    if (e.kind === 'prey' && e === this.engaged) {
      this.bigPreyContacts(e, players, dt);
      return;
    }
    if (e.kind === 'toxic') {
      this.toxicContacts(e, players);
      return;
    }
    if (e.kind === 'boss') {
      this.bossContacts(e, players);
      return;
    }
    if (e.minion) this.minionSwarm(e, players, dt);
    if (e.dying) return;
    // Minions and shards hurt the main cell on touch, whatever their size (unless it can eat them).
    if ((e.minion || e.shardGroup > 0) && this.mainGrace <= 0) {
      const mm = this.main;
      if (mm.radius < e.radius * this.eatRatioFor(mm) && Math.hypot(mm.x - e.x, mm.y - e.y) <= mm.radius + e.radius) {
        this.mainGrace = c.hurtGrace;
        this.hurtMain(e);
        e.backoff = c.hurtGrace;
        e.pulse = 1;
        this.events.push({ type: 'hurt', x: mm.x, y: mm.y });
      }
    }
    for (const p of players) {
      if (e.dying) return;
      if (p.stolenBy === e) continue; // a duplicate being dragged off does not eat its thief
      if (p.ride === e) continue; // Blight: a mount never eats its rider, nor the rider its mount
      if (this.bastionClosed && !p.isMain && e.kind !== 'prey') continue; // the closed Bastion is a shell
      if (p.state === 'dying') continue;
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      const mouth = p.isMain && this.engulf > 0 ? 1.7 : 1;
      if (p.radius >= e.radius * (mouth > 1 ? 1 : this.eatRatioFor(p)) && d <= p.radius * mouth) {
        // The player's cell eats the enemy.
        e.dying = true;
        e.deathTime = 0;
        p.pulse = 1;
        this.creditKill(p);
        // Worth more the bigger it is, and prey are worth much more than hunters.
        const value = Math.max(1, Math.round(((e.kind === 'prey' ? c.preyValue : c.hunterValue) * e.units) / c.baseRadius));
        if (p.isMain && this.leviathan) this.leviathan.mass = Math.min(c.leviathanMassMax, this.leviathan.mass + value * c.leviathanEat);
        if (p.mutation?.ability === 'purge') {
          // Purger: each kill cures the nearest infected duplicate.
          let sick: Cell | null = null;
          for (const o of players) if (isToxic(o.mutation) && o.state !== 'dying' && (!sick || Math.hypot(o.x - p.x, o.y - p.y) < Math.hypot(sick.x - p.x, sick.y - p.y))) sick = o;
          if (sick) this.cure(sick);
        }
        this.feed(p, this.mealValue(e.units));
        if (!p.isMain) {
          this.extraEaten += this.meterGain(value);
          const relief = Math.min(1, c.eatRelief * (1 + 0.1 * (value - 1)));
          p.hunger = Math.max(0, p.hunger - relief);
          // Leech: its kills feed every duplicate (Predator: so does every dash kill).
          const leech = Math.max(this.effects(p).leech, p.dash && p.hybrid === 'predator' ? c.predatorFeed : 0);
          if (leech > 0 && (e.kind === 'prey' || e.kind === 'hunter')) {
            let fed = 0;
            for (const o of this.cells) {
              if (o.isMain || isDying(o)) continue;
              o.hunger = Math.max(0, o.hunger - leech);
              fed++;
            }
            this.events.push({ type: 'leech', x: p.x, y: p.y, fed });
          }
        }
        this.events.push({ type: 'eatEnemy', x: e.x, y: e.y, value });
        if (e.shardGroup > 0) this.shardDown(e.shardGroup, e.x, e.y);
      } else if (p.isMain && this.leviathan && e.kind === 'hunter' && e.backoff <= 0 && d <= p.radius + e.radius * 0.5) {
        // Leviathan (owner): everything swarms it to bite, and each bite takes mass.
        if (!this.leviathanBite(e)) {
          if (this.mainGrace > 0) continue;
          this.mainGrace = c.hurtGrace;
          this.hurtMain(null);
          e.backoff = c.hurtGrace;
          this.events.push({ type: 'hurt', x: p.x, y: p.y });
        }
      } else if (!p.isMain && p.biteTime <= 0 && d <= e.radius + p.radius && this.effects(p).frenzy > 0) {
        // Frenzy: too big to eat, so it bites: the enemy shrinks and backs off.
        p.biteTime = c.frenzyBiteEvery;
        e.home *= c.frenzyBite;
        e.units *= c.frenzyBite;
        e.backoff = Math.max(e.backoff, c.frenzyBiteEvery + 0.2); // reeling until the next bite: it cannot eat the biter
        e.pulse = 1;
        this.events.push({ type: 'thorns', x: p.x, y: p.y });
      } else if (e.kind !== 'prey' && !(e.mimic && !e.sprung) && e.radius >= p.radius * c.eatRatio && d <= e.radius && !this.ignoredBy(e) &&!(e.backoff > 0 && !p.isMain && this.effects(p).frenzy > 0)) {
        if (p.isMain) {
          if (this.mainGrace > 0) continue;
          if (this.power.main.thorns > 0 && this.rng() < Math.min(0.9, this.power.main.thorns)) {
            // The final hybrid's spikes: the bite on the main cell fails and the hunter recoils.
            const a = Math.atan2(e.y - p.y, e.x - p.x);
            e.x = p.x + Math.cos(a) * (e.radius + p.radius * 1.2);
            e.y = p.y + Math.sin(a) * (e.radius + p.radius * 1.2);
            e.backoff = c.hurtGrace;
            e.pulse = 1;
            this.mainGrace = 0.5;
            this.events.push({ type: 'thorns', x: p.x, y: p.y });
            continue;
          }
          this.mainGrace = c.hurtGrace;
          this.hurtMain(e);
          e.backoff = c.hurtGrace;
          e.pulse = 1;
          this.events.push({ type: 'hurt', x: p.x, y: p.y });
        } else if (p.mutation?.ability === 'hoard' || (e.backoff <= 0 && this.effects(p).thorns > 0 && this.rng() < this.effects(p).thorns)) {
          // Spikes (or a Pearl, every time): the bite fails, the hunter is pricked and recoils.
          const a = Math.atan2(e.y - p.y, e.x - p.x);
          e.x = p.x + Math.cos(a) * (e.radius + p.radius * 1.2);
          e.y = p.y + Math.sin(a) * (e.radius + p.radius * 1.2);
          e.vx = Math.cos(a) * 300 * this.scale;
          e.vy = Math.sin(a) * 300 * this.scale;
          e.backoff = c.hurtGrace;
          e.pulse = 1;
          this.events.push({ type: 'thorns', x: p.x, y: p.y });
        } else if (this.useExtraLife(p)) {
          // A spare life: it slips out and the hunter backs off.
          const a = Math.atan2(p.y - e.y, p.x - e.x);
          p.x = e.x + Math.cos(a) * (e.radius + p.radius * 1.1);
          p.y = e.y + Math.sin(a) * (e.radius + p.radius * 1.1);
          p.vx += Math.cos(a) * 400 * this.scale;
          p.vy += Math.sin(a) * 400 * this.scale;
          e.backoff = c.hurtGrace;
        } else {
          p.state = 'dying';
          p.deathTime = 0;
          e.pulse = 1;
          e.eaten++;
          this.events.push({ type: 'cellEaten', x: p.x, y: p.y });
          this.onDeath(p, e.minion ? 'boss' : e.kind === 'hunter' ? 'hunter' : 'other');
          if (this.effects(p).spikes > 0) {
            // Spikes hurt whatever eats them: it shrinks and backs off instead of dividing.
            e.home *= c.spikedShrink;
            e.units *= c.spikedShrink;
            e.backoff = c.hurtGrace;
            continue;
          }
          if (e.kind === 'hunter' && !e.mimic && e.eaten >= (e.breeder ? c.hunterDivideAfter : c.chaserDivideAfter)) this.divideEnemy(e);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------------------
  // Mutations (owner rules, 2026-12-02; numbers are proposals in OriginConfig).

  /** Make a mutation from a seed with this stage's ranges. */
  mutationFor(seed: number, toxic: boolean): Mutation {
    // Every mutation of a kind uses that kind's seed, so they all look the same (ORIGIN 0.5).
    return makeMutation(kindSeed(kindOf(seed, toxic)), toxic);
  }

  /** Strength of a fixed mutation: always the same, however many copies were fused (genes do not stack). */
  fixedFactor(_g?: FixedGene): number {
    return this.config.fixedStrength;
  }

  /** Make a duplicate a hybrid duplicate (births, the lab). */
  giveHybrid(cell: Cell, k: HybridKind | null): void {
    if (cell.isMain) return;
    cell.hybrid = k;
    cell.pulse = 1.2;
    this.fxVersion++;
  }

  /** Does any of your cells carry glow (the mutation, a hyper made with it, or a Lantern swarm)? */
  get hasGlow(): boolean {
    return this.cells.some((c) => c.state !== 'dying' && (c.mutation?.kind === 'glow' || !!c.mutation?.pair?.includes('glow') || c.hybrid === 'lantern'));
  }

  hasHybrid(k: HybridKind): boolean {
    return this.hybrids.includes(k);
  }

  /** After the DNA changes: what the main cell births, and which hybrids are active. */
  refreshDNA(): void {
    const genes: FixedGene[] = [];
    for (const k of this.dna.leaves) {
      const g = genes.find((x) => x.mutation.kind === k);
      if (g) g.count++;
      else genes.push({ mutation: mutationOfKind(k), count: 1 });
    }
    this.genes = genes;
    this.births = birthShares(this.dna, this.config.leafBirthShare, this.config.hyperBirthShare);
    this.unlocked = birthPool(this.dna);
    this.power = finalPowers(this.dna.final);
    this.passive = passiveEffects(this.dna.leaves);
    this.fxVersion++;
    const main = mainOf(this.dna.leaves);
    if (main && main !== this.chosenMain) this.witherOtherMains(main);
    if (main === 'plague' && this.chosenMain && this.chosenMain !== 'plague') this.plagueTakeover();
    this.chosenMain = main;
    const fin = this.dna.final?.kind ?? null;
    if (fin !== this.activeFinal) this.startFinal(fin);
  }

  /**
   * Owner 2026-12-08: when plague takes over the DNA, the group follows: every duplicate with a
   * hyper-mutation becomes Outbreak, every other mutated duplicate becomes plague.
   */
  private plagueTakeover(): void {
    const plague = mutationOfKind('plague');
    const outbreak = complexOf('plague', 'plague');
    for (const cell of this.cells) {
      if (cell.isMain || isDying(cell) || !cell.mutation) continue;
      if (cell.mutation.kind === 'plague' && (!cell.mutation.pair || cell.mutation.ability === 'outbreak')) continue;
      this.mutate(cell, cell.mutation.pair ? outbreak : plague);
    }
  }

  /** The run's main, as last seen by refreshDNA. */
  private chosenMain: MutationKind | null = null;

  /** Write a leaf into the DNA (the lab, tests). False when all four leaves are full (plague excepted: see `applyLeaf`). */
  addToDNA(m: Mutation): boolean {
    const ok = applyLeaf(this.dna, m.kind);
    if (ok) this.refreshDNA();
    return ok;
  }

  /** Bond what waits to bond, as a reorganize would (the lab, tests). */
  bondDNA(leaf: MutationKind | null = null): ReturnType<typeof treeStep> {
    const out = treeStep(this.dna, leaf);
    this.refreshDNA();
    return out;
  }

  /** Empty the DNA (the mutation lab). */
  clearDNA(): void {
    this.dna = emptyTree();
    this.refreshDNA();
  }

  /** How much of the meter a hit on the main cell takes (the final hybrid's shell softens it). */
  private mainHurtLoss(): number {
    return this.config.hurtLoss * (1 - Math.min(0.8, Math.max(0, this.power.main.armour)));
  }

  /** The meter gained when a duplicate eats (the final hybrid's parasite raises it). */
  private meterGain(v: number): number {
    return this.power.main.appetite > 0 ? Math.round(v * (1 + this.power.main.appetite)) : v;
  }

  /** The nearest trap, toxic cell or hunter within attractRange of a cell (for the attraction debuff). */
  private nearestThreat(cell: Cell): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestD = this.config.attractRange * this.scale;
    for (const t of this.traps) {
      const d = Math.hypot(t.x - cell.x, t.y - cell.y) - t.radius;
      if (d < bestD) {
        bestD = d;
        best = t;
      }
    }
    for (const e of this.enemies) {
      if (e.dying || (e.kind !== 'toxic' && e.kind !== 'hunter')) continue;
      const d = Math.hypot(e.x - cell.x, e.y - cell.y) - e.radius;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  /** Infected duplicates slowly pass their toxin to healthy ones touching them (owner, round 3). */
  private spreadToxin(dt: number): void {
    const c = this.config;
    const live = this.cells.filter((x) => !x.isMain && x.state !== 'dying');
    const sick = live.filter((x) => isToxic(x.mutation));
    if (sick.length === 0) return;
    for (const s of sick) {
      if (s.mutation?.kind === 'parasite') continue; // parasites do not spread toxicity (owner)
      const rate = c.spreadRate * (1 + this.effects(s).contagion);
      for (const h of live) {
        if (isToxic(h.mutation) || h === s) continue;
        if (Math.hypot(h.x - s.x, h.y - s.y) > (h.radius + s.radius) * c.spreadRange) continue;
        if (this.rng() < rate * dt) this.infect(h, s.mutation);
      }
    }
  }

  /**
   * Growth bonus for a newborn: fixed genes' growth (weaker) plus the parent's own (a mutant parent),
   * capped like every effect.
   */
  growthFor(parent: Cell | null): number {
    let g = 0;
    if (parent && !parent.isMain && parent.mutation && !parent.mutation.toxic) g += parent.mutation.effects.growth ?? 0;
    const [lo, hi] = EFFECT_LIMITS.growth;
    return Math.min(hi, Math.max(lo, g));
  }

  // --- Antidote carriers (owner, round 5) ---------------------------------------------------------

  /** A killed antidote carrier bursts into hostile shards; eating them all is the cure. */
  private burstAntidote(e: Enemy): void {
    const c = this.config;
    const g = this.nextShardGroup++;
    const units = (this.main.radius / this.scale) * c.antidoteShardSize;
    for (let i = 0; i < c.antidoteShards; i++) {
      const a = (i / c.antidoteShards) * Math.PI * 2 + this.rng() * 0.5;
      const s = this.spawnEnemy('hunter', e.x + Math.cos(a) * e.radius * 0.5, e.y + Math.sin(a) * e.radius * 0.5, units, false);
      s.shardGroup = g;
      s.kickX = Math.cos(a) * 400 * this.scale;
      s.kickY = Math.sin(a) * 400 * this.scale;
    }
    this.shardsLeft.set(g, c.antidoteShards);
    this.events.push({ type: 'antidoteBurst', x: e.x, y: e.y });
  }

  private shardDown(g: number, x: number, y: number): void {
    const left = (this.shardsLeft.get(g) ?? 1) - 1;
    if (left > 0) {
      this.shardsLeft.set(g, left);
      return;
    }
    this.shardsLeft.delete(g);
    this.applyAntidote(x, y);
  }

  /** The cure: every toxic duplicate back to what it was, and one fused copy of a toxic gene removed. */
  applyAntidote(x: number, y: number): void {
    let cured = 0;
    for (const s of this.cells) {
      if (s.isMain || s.state === 'dying' || !isToxic(s.mutation)) continue;
      s.mutation = s.before;
      s.before = null;
      s.toxicLife = 0;
      s.cure = 0;
      s.pulse = 1.2;
      s.resistTime = this.config.resistTime;
      cured++;
    }
    // DNA is a choice now (toxic entries make hybrids), so the antidote cures duplicates only.
    this.fxVersion++;
    this.events.push({ type: 'antidote', x, y, cured });
  }

  /** A place on the rim of the nearest boss minion within swarm range, if any (duplicates surround it). */
  private swarmSlot(cell: Cell): { x: number; y: number } | null {
    const range = this.config.minionSwarmRange * this.scale;
    let best: Enemy | null = null;
    let bestD = range;
    for (const e of this.enemies) {
      if (!e.minion || e.dying) continue;
      const d = Math.hypot(e.x - cell.x, e.y - cell.y) - e.radius;
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!best) return null;
    const a = (cell.slot / Math.max(1, this.followerCount)) * Math.PI * 2 * 3 + this.time * 0.4;
    const r = best.radius + cell.radius * 0.45;
    return { x: best.x + Math.cos(a) * r, y: best.y + Math.sin(a) * r };
  }

  /** Duplicates touching a minion wear it down together; it wears them down (and still eats small ones). */
  private minionSwarm(e: Enemy, players: Cell[], dt: number): void {
    const c = this.config;
    let n = 0;
    for (const p of players) {
      if (p.isMain || p.state === 'dying') continue;
      if (Math.hypot(p.x - e.x, p.y - e.y) > e.radius + p.radius * 0.95) continue;
      n++;
      if (e.venom && !isToxic(p.mutation)) this.infect(p);
      p.harm += c.minionHarm * Math.max(0.2, 1 - Math.max(0, this.effects(p).armour)) * dt;
      if (p.harm >= 1 && this.useExtraLife(p)) p.harm = 0;
      if (p.harm >= 1) this.kill(p, 'cellEaten', 'boss');
    }
    e.attackers = n;
    if (n === 0) return;
    e.hp -= n * c.carrierDamage * dt;
    e.pulse = Math.max(e.pulse, 0.3);
    if (e.hp > 0) return;
    e.dying = true;
    e.deathTime = 0;
    this.events.push({ type: 'eatEnemy', x: e.x, y: e.y, value: 1 });
  }

  // --- The boss (owner, round 5; boss update, owner 2026-12-10) -------------------------------------
  //
  // Every boss repeats the same two phases: an attack phase (its own attack on screen, to dodge), then a
  // minion phase (it splits minions off itself, each costing it a share of its health). Kill every minion
  // and it attacks again; lose every duplicate first and its live minions flow back into it, healing it.
  // With no health left and no minions out, it is beaten.

  /** Spawn the boss now (the B key, the lab and tests). */
  skipToBoss(type?: BossType): void {
    if (!this.bossSpawned) this.spawnBoss(type);
  }

  /** Testing (lab buttons, B key): remove the boss, its minions and attacks, and bring this type in. */
  swapBoss(type: BossType): void {
    this.enemies = this.enemies.filter((e) => e.kind !== 'boss' && !e.minion && !e.guard);
    this.bossHazards = [];
    this.clearMire();
    this.boss = null;
    this.bossSpawned = false;
    this.skipToBoss(type);
  }

  /** The boss fight is on: the boss is alive and its clock is running. */
  get bossFight(): boolean {
    return !!this.boss && !this.boss.dying && this.bossClock > 0;
  }

  /** The Bulwark's defensive bubble (owner): round it all the time, pushing your cells off. */
  get shieldUp(): boolean {
    return this.bossType === 'shielded' && !!this.boss && !this.boss.dying;
  }

  /** The Bulwark's guard giants still alive. */
  private get guards(): Enemy[] {
    return this.enemies.filter((e) => e.guard && !e.dying);
  }

  /**
   * Out of time (owner: you lose your mutations and shrink): the DNA, hybrids and mutations go, the meter
   * empties, you drop a level and the world grows back by your last growth step. The boss and its minions
   * withdraw into the dark; it comes back after bossAfter s more (tiers off), or when the final hybrid forms again.
   */
  private failBoss(b: Enemy): void {
    const c = this.config;
    const m = this.main;
    for (const x of this.bossBodies) {
      x.dying = true;
      x.deathTime = 0;
    }
    this.bossClock = 0;
    this.bossHazards = [];
    this.clearMire();
    for (const e of this.enemies) {
      if (!(e.minion || e.guard) || e.dying) continue;
      e.dying = true;
      e.deathTime = 0;
    }
    this.extraEaten = 0;
    // Owner: you lose your mutations. The DNA, the hybrids and every healthy mutation a duplicate carries.
    this.dna = emptyTree();
    this.refreshDNA();
    this.hybrids = [];
    for (const cell of this.cells) {
      if (cell.isMain || cell.state === 'dying') continue;
      cell.hybrid = null;
      cell.doom = -1;
      // Every mutation goes, toxic infections too (owner).
      if (cell.mutation) this.setMutation(cell, null);
      cell.before = null;
      if (c.bossFailLoseGroup) this.kill(cell, 'wither', 'boss');
    }
    this.fxVersion++;
    this.level = Math.max(0, this.level - 1);
    const f = this.growthSteps.pop();
    if (f !== undefined && f > 0 && f < 1) {
      this.rescaleWorld(1 / f, m.x, m.y);
      this.events.push({ type: 'rescale', x: m.x, y: m.y, f: 1 / f });
    }
    this.bossSpawned = false;
    this.boss = null;
    this.bossDueTime = this.playTime + c.bossAfter;
    this.bossLost = true;
    this.events.push({ type: 'bossFailed', x: b.x, y: b.y, level: this.level });
  }

  /** Whether the boss should come now: the final hybrid formed, or the boss tier (tiers on) or bossAfter s (off). */
  get bossDue(): boolean {
    const c = this.config;
    if (c.bossOnFinal && this.dna.final !== null) return true;
    return this.tiersOn ? this.tier >= c.bossTier : this.playTime >= this.bossDueTime;
  }

  /** The boss's size class: fixed at the boss tier with tiers on, so it is the same every run. */
  private get bossStage(): number {
    return this.tiersOn ? Math.min(this.config.bossTier, this.config.sizeLevelCap) : this.maxStage;
  }

  /** How much health the boss has left, 0..1 (for its health bar); 0 with no boss. */
  get bossHealth(): number {
    return this.boss && !this.boss.dying ? this.bossHp / this.bossMax : 0;
  }

  /** The boss this run faces: the one here, or the one that will come. */
  get upcomingBoss(): BossType {
    return this.bossType ?? this.nextBoss;
  }

  /** This run's boss type's value from a per-type table (1 with no boss type yet). */
  private typeOf(table: Record<BossType, number>): number {
    return this.bossType ? (table[this.bossType] ?? 1) : 1;
  }

  /** One share of the boss's health: what one minion takes out of it. */
  private get minionShare(): number {
    const c = this.config;
    return 1 / Math.max(1, this.phaseWave * c.bossCycles);
  }

  /** How many minions one minion phase splits off: its waves together. */
  get phaseWave(): number {
    return this.typeWaves.reduce((a, w) => a + w.count, 0);
  }

  /** The boss's minion waves (the Bulwark's are the Mire's: owner, small first and ramping up). */
  private get typeWaves(): OriginConfig['mireWaves'] {
    const c = this.config;
    return this.bossType === 'shadow' ? c.umbraWaves : c.mireWaves;
  }

  /** ORIGIN 0.9: one of the three types, random unless given. */
  private spawnBoss(type?: BossType): void {
    const c = this.config;
    const types = c.bossTypes.length > 0 ? c.bossTypes : (['toxic'] as BossType[]);
    const rolled = types[Math.floor(this.rng() * types.length)] as BossType; // still drawn, so later randomness stays the same
    this.bossType = type ?? (types.includes(this.nextBoss) ? this.nextBoss : rolled);
    this.bossPhase = 'intro';
    this.bossPhaseTime = 0;
    this.bossHp = 1;
    this.bossMax = 1;
    this.knockX = this.knockY = 0;
    this.phaseBudded = 0;
    this.waveIdx = 0;
    this.waveAt = 0;
    this.phaseHadGroup = false;
    this.attackTimer = c.bossAttackDelay;
    this.bossHazards = [];
    this.clearMire();
    const m = this.main;
    // Its intro (boss update 2): the Mire and the Bulwark come from well off screen; the Umbra creeps up
    // from behind you, out of the dark.
    const heading = Math.hypot(m.vx, m.vy) > 1 ? Math.atan2(m.vy, m.vx) : this.rng() * Math.PI * 2;
    const a = this.bossType === 'shadow' ? heading + Math.PI + (this.rng() - 0.5) * 0.6 : this.rng() * Math.PI * 2;
    // The Mire waits far off, under the boiling water, and surfaces at the end of its intro (boss update 3).
    const out = this.viewDiag() * (this.bossType === 'shadow' ? c.shadowHide : this.bossType === 'shielded' ? c.huntFrom : 6);
    const p = { x: m.x + Math.cos(a) * out, y: m.y + Math.sin(a) * out };
    // With tiers the boss is the same size relative to you every run (owner); otherwise sized from the size class.
    const typeSize = c.bossTypeSize[this.bossType] ?? 1;
    this.bossBase = this.tiersOn ? (this.main.radius / this.scale) * c.bossRelSize * typeSize : this.enemyBaseUnits(this.bossStage) * this.config.bossSize * typeSize;
    const b = this.spawnEnemy('boss', p.x, p.y, this.bossBase);
    b.stage = this.bossStage;
    b.hp = b.maxHp = this.config.bossHp;
    this.bossFound = false;
    this.boss = b;
    this.bossSpawned = true;
    this.bossLimit = this.bossClock = c.bossTimeLimit[this.bossType] ?? 120;
    // Owner: it brings you bossGift of your own duplicates (born as the main cell births them, from your DNA).
    this.giftDuplicates(c.bossGift);
    this.events.push({ type: 'bossSpawn', x: b.x, y: b.y });
  }

  /** `n` duplicates born round the main cell, from your DNA (a Leviathan has none). */
  private giftDuplicates(n: number): void {
    const m = this.main;
    for (let i = 0; i < (this.leviathan ? 0 : n) && this.cells.length < this.cellCap; i++) {
      const a = (i / Math.max(1, n)) * Math.PI * 2;
      const d = this.spawnExtra(m.x + Math.cos(a) * m.radius * 3, m.y + Math.sin(a) * m.radius * 3);
      this.bornOfMain(d);
    }
  }

  /**
   * A duplicate the main cell births (owner, ORIGIN roadmap 0.19): each written leaf is a quarter of
   * births, a hyper-mutation half, the rest plain; one weighted roll per birth. A toxic entry is born
   * infected (owner 2026-12-03).
   */
  private bornOfMain(daughter: Cell): void {
    if (this.births.length === 0) return;
    const m = rollBirth(this.births, this.rng());
    if (!m) return;
    if (!m.toxic) this.mutate(daughter, m);
    else this.setMutation(daughter, m);
  }

  /** Half the screen's diagonal, in world pixels at the camera's zoom. */
  private viewDiag(): number {
    return (Math.hypot(this.viewHalfW, this.viewHalfH) * this.scale) / Math.max(0.2, this.viewZoom);
  }

  private updateBoss(dt: number): void {
    const c = this.config;
    if (!this.bossSpawned && !this.bossBeaten && !this.bossLost && this.bossDue) this.spawnBoss();
    this.stepDoom(dt);
    const b = this.boss;
    // The shadow boss darkens the level while it lives (eased in and out).
    // Lumen (gameplay update, proposal): its light keeps the level from going fully dark.
    const lumen = this.cells.some((x) => x.mutation?.ability === 'lumen' && !isDying(x));
    const dark = b && !b.dying && this.bossType === 'shadow' ? (lumen ? c.lumenDark : 1) : 0;
    this.darkness += (dark - this.darkness) * (1 - Math.exp(-dt / 1.2));
    if (!b || b.dying) {
      this.bossHazards = [];
      return;
    }
    this.stepHazards(b, dt);
    // Its intro: the fight (and its clock) starts once it has reached you.
    if (this.bossPhase === 'intro') {
      this.bossPhaseTime += dt;
      // The Mire: the water boils, then it builds itself out of the toxin at its seat beside you (owner).
      if (this.bossType === 'toxic') {
        if (!this.mireUp && this.bossPhaseTime >= c.mireIntro - c.mireForm) {
          this.mireUp = true;
          this.surfaceMire(b);
          this.events.push({ type: 'mireForm', x: b.x, y: b.y });
        }
        if (this.mireUp) {
          const k = this.mireBuild;
          b.units = Math.max(0.03, k * k * (3 - 2 * k)) * b.home;
        }
      }
      // The Umbra flits round you in the fog for umbraIntro s, unseen but for its eyes, before it fights.
      const close = this.bossType === 'shadow' ? this.bossPhaseTime >= c.umbraIntro : this.bossType === 'toxic' ? this.bossPhaseTime >= c.mireIntro : b.orbiting;
      if (this.bossType === 'shielded' && !close) {
        // Hunting you (owner): the longer you keep away, the more health it gathers, up to bulwarkHealMax.
        this.bossHp = Math.min(c.bulwarkHealMax, this.bossHp + c.bulwarkHeal * dt);
        this.bossMax = this.bossHp;
        this.sizeBoss(b);
      }
      if (close || (this.bossType !== 'shielded' && this.bossPhaseTime > c.bossIntroMax)) {
        if (this.bossType === 'toxic' && !this.mireUp) this.surfaceMire(b);
        if (this.bossType === 'toxic') b.units = b.home;
        b.orbiting = true;
        this.bossFound = true;
        this.events.push({ type: 'bossFound', x: b.x, y: b.y });
        this.setBossPhase(b, 'attack');
      }
      return;
    }
    // The fight is a stage with a time limit (owner): run out of time and you lose.
    this.bossClock = Math.max(0, this.bossClock - dt);
    if (this.bossClock <= 0) {
      this.failBoss(b);
      return;
    }
    this.bossPhaseTime += dt;
    this.stepRing(dt);
    const R = this.mireRing;
    const deep = R && Math.hypot(this.main.x - R.x, this.main.y - R.y) > R.inner ? 1 : 0;
    this.sludge += (deep - this.sludge) * (1 - Math.exp(-dt / 0.4));
    if (this.bossPhase === 'attack') {
      this.stepAttack(b, dt);
      if (this.bossType === 'shielded') {
        this.stepGuards(dt);
        if (this.guards.length === 0) this.setBossPhase(b, 'minions');
      } else if (this.bossPhaseTime >= c.bossAttackTime) this.setBossPhase(b, 'minions');
      return;
    }
    this.stepGiants(dt);
    this.budWaves(b, this.typeWaves);
    if (this.phaseHadGroup && this.duplicateCount === 0) {
      this.regather(b);
      return;
    }
    const out = this.phaseBudded >= this.phaseWave || this.bossHp <= 1e-6;
    if (!out || this.enemies.some((e) => e.minion && !e.dying)) return;
    if (this.bossHp <= 1e-6) this.defeatBoss(b);
    else {
      // Its minion phase is over: the Mire splits itself in two, and its attacks get harder (owner).
      if (this.bossType === 'toxic') this.splitMire();
      this.setBossPhase(b, 'attack');
    }
  }

  /**
   * The Mire's minion phase (owner): it splits off a burst of small minions first, then bigger and bigger
   * waves. The next wave comes once the last is all dead, or mireWaveGap s after it began; each wave pours
   * out quickly (mireBudEvery s apart), its sizes from its own share of the minion mass range.
   */
  private budWaves(b: Enemy, waves: OriginConfig['mireWaves']): void {
    const c = this.config;
    const w = waves[this.waveIdx];
    if (!w) return;
    const start = waves.slice(0, this.waveIdx).reduce((a, x) => a + x.count, 0);
    if (this.phaseBudded === start) {
      // Not begun: the first at once, the rest once the last wave is dead or mireWaveGap s after it began.
      const cleared = !this.enemies.some((e) => e.minion && !e.dying);
      if (this.waveIdx > 0 && !cleared && this.bossPhaseTime - this.waveAt < c.mireWaveGap) return;
      this.waveAt = this.bossPhaseTime;
      if (this.waveIdx > 0) this.events.push({ type: 'minionWave', x: b.x, y: b.y, wave: this.waveIdx });
    }
    const want = Math.min(w.count, Math.floor((this.bossPhaseTime - this.waveAt) / c.mireBudEvery) + 1);
    while (this.phaseBudded - start < want && this.bossHp > 1e-6) {
      const bodies = this.bossBodies;
      const x = this.bud(bodies[this.phaseBudded % bodies.length] ?? b, w.size);
      if (w.giant) {
        // The Umbra's last wave (owner): giants that blow up unless you kill them first.
        x.fuse = c.giantFuse;
        x.hp = x.maxHp = c.giantHp;
        x.speedMul *= 0.7;
      }
    }
    if (this.phaseBudded - start >= w.count) this.waveIdx++;
  }

  /** The Umbra's giants: when a fuse runs out it blows up, killing your duplicates near it and hurting you. */
  private stepGiants(dt: number): void {
    const c = this.config;
    for (const e of this.enemies) {
      if (e.fuse < 0 || e.dying) continue;
      e.fuse -= dt;
      if (e.fuse > 0) continue;
      e.fuse = -1;
      e.dying = true;
      e.deathTime = 0;
      const r = e.radius * c.giantBlast;
      for (const p of this.cells) if (p.state !== 'dying' && Math.hypot(p.x - e.x, p.y - e.y) < r + p.radius * 0.5) this.hazardHit(p);
      this.events.push({ type: 'giantBlast', x: e.x, y: e.y, r });
    }
  }

  /** The Bulwark's three guard giants (owner): they appear round you and stand still until you kill them. */
  private spawnGuards(): void {
    const c = this.config;
    const m = this.main;
    const half = (Math.min(this.viewHalfW, this.viewHalfH) * this.scale) / Math.max(0.2, this.viewZoom);
    const turn = this.rng() * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const a = turn + (i / 3) * Math.PI * 2;
      const e = this.spawnGiant(m.x + Math.cos(a) * half * c.guardRing, m.y + Math.sin(a) * half * c.guardRing, (m.radius / this.scale) * c.guardSize);
      e.guard = true;
      e.hp = e.maxHp = c.guardHp;
      e.fuse = c.guardTime;
      this.events.push({ type: 'guardSpawn', x: e.x, y: e.y });
    }
    this.giftDuplicates(c.bossGift - this.duplicateCount);
    this.guardRegiftAt = 0;
  }

  /** A guard left too long slams you away and withers some duplicates, then starts counting again. */
  private stepGuards(dt: number): void {
    const c = this.config;
    const m = this.main;
    for (const e of this.guards) {
      if (e.attackers === 0) {
        e.fuse = c.guardTime; // it only counts down while you attack it
        continue;
      }
      e.fuse -= dt;
      if (e.fuse > 0) continue;
      e.fuse = c.guardTime;
      const d = Math.hypot(m.x - e.x, m.y - e.y) || 1e-6;
      this.knockX = ((m.x - e.x) / d) * c.guardKnock * this.scale;
      this.knockY = ((m.y - e.y) / d) * c.guardKnock * this.scale;
      const near = this.cells.filter((p) => !p.isMain && p.state !== 'dying').sort((p, q) => Math.hypot(p.x - e.x, p.y - e.y) - Math.hypot(q.x - e.x, q.y - e.y));
      for (const p of near.slice(0, c.guardWithers)) this.kill(p, 'wither', 'boss');
      e.pulse = 1.5;
      this.events.push({ type: 'guardSlam', x: e.x, y: e.y });
    }
    // With no duplicates left nothing could wear the guards down: a new few after a moment.
    if (this.duplicateCount > 0) this.guardRegiftAt = 0;
    else if (this.guardRegiftAt === 0) this.guardRegiftAt = this.bossPhaseTime + c.guardRegift;
    else if (this.bossPhaseTime >= this.guardRegiftAt) {
      this.giftDuplicates(c.bossGift);
      this.guardRegiftAt = 0;
    }
  }

  /** The boss and, once the Mire has split, its other bodies (the living ones). */
  get bossBodies(): Enemy[] {
    const b = this.boss;
    return b && !b.dying ? [b, ...this.bossParts.filter((x) => !x.dying)] : [];
  }

  private clearMire(): void {
    for (const x of this.bossParts) {
      x.dying = true;
      x.deathTime = 0;
    }
    this.bossParts = [];
    this.mireSplits = 0;
    this.mireRing = null;
    this.ringTouched = false;
    this.arena = null;
    this.mireUp = false;
    this.sludge = 0;
  }

  /** The main cell's speed in the Mire's sludge, as a share of its usual (1 outside it). */
  get sludgeSpeed(): number {
    return 1 - (1 - this.config.sludgeSpeed) * this.sludge;
  }

  /** How far the Mire has built itself (0..1); 1 outside its intro. */
  get mireBuild(): number {
    if (this.bossType !== 'toxic' || this.bossPhase !== 'intro') return 1;
    if (!this.mireUp) return 0;
    const c = this.config;
    return Math.max(0, Math.min(1, (this.bossPhaseTime - (c.mireIntro - c.mireForm)) / c.mireForm));
  }

  /** The Mire rises out of the boiling water on your screen, off to one side of you (owner). */
  private surfaceMire(b: Enemy): void {
    const m = this.main;
    this.mireAngle = this.rng() * Math.PI * 2;
    const R = this.mireSeat;
    b.x = m.x + Math.cos(this.mireAngle) * R;
    b.y = m.y + Math.sin(this.mireAngle) * R;
    b.vx = m.vx;
    b.vy = m.vy;
  }

  /** How far from you the Mire's bodies sit (mireSeat x the screen's shorter half side). */
  private get mireSeat(): number {
    // Never so close that its huge body is on you.
    const b = this.boss;
    const at = (Math.min(this.viewHalfW, this.viewHalfH) * this.scale * this.config.mireSeat) / Math.max(0.2, this.viewZoom);
    return Math.max(at, b ? b.home * this.scale * 1.25 + this.main.radius * 4 : 0);
  }

  /** Every body of the Mire splits in two (each half the mass); the halves push apart. */
  private splitMire(): void {
    this.mireSplits++;
    // At most mireMaxBodies (owner: 4); its attacks still get harder each time.
    for (const b of this.bossBodies) {
      if (this.bossBodies.length >= this.config.mireMaxBodies) break;
      const x = this.spawnEnemy('boss', b.x, b.y, b.units);
      x.stage = b.stage;
      x.orbiting = true;
      x.hp = x.maxHp = b.maxHp;
      // The new half buds off right next to it (owner); then they settle together in the ring's centre.
      const a = this.rng() * Math.PI * 2;
      x.x = b.x + Math.cos(a) * b.radius * 1.4;
      x.y = b.y + Math.sin(a) * b.radius * 1.4;
      this.bossParts.push(x);
    }
    for (const b of this.bossBodies) this.sizeBoss(b);
    const b = this.boss as Enemy;
    this.events.push({ type: 'bossSplit', x: b.x, y: b.y });
  }

  /**
   * The Mire's toxic ring (owner): made at the start of each attack phase round where you are, just past
   * the screen's edge, gone in its minion phase. Swim into it and every duplicate turns toxic and withers
   * ringWither s later.
   */
  private stepRing(dt: number): void {
    const R = this.mireRing;
    if (!R) return;
    R.t += dt;
    const m = this.main;
    if (this.ringTouched || Math.hypot(m.x - R.x, m.y - R.y) < R.inner) return;
    this.ringTouched = true;
    for (const cell of this.cells) {
      if (cell.isMain || cell.state === 'dying') continue;
      if (!isToxic(cell.mutation)) this.setMutation(cell, this.mutationFor(Math.floor(this.rng() * 2 ** 31), true));
      if (cell.doom < 0) cell.doom = this.config.ringWither;
    }
    this.fxVersion++;
    this.events.push({ type: 'ringTouch', x: m.x, y: m.y });
  }

  /** Doomed duplicates wither when their time is up, whatever cures them (even after the fight). */
  private stepDoom(dt: number): void {
    for (const cell of this.cells) {
      if (cell.isMain || cell.state === 'dying' || cell.doom < 0) continue;
      cell.doom -= dt;
      if (cell.doom <= 0) this.kill(cell, 'wither', 'boss');
    }
  }

  /** Into the next phase. A minion phase tops your group back up to bossGift (proposal), so it can be fought. */
  private setBossPhase(b: Enemy, phase: 'attack' | 'minions'): void {
    const c = this.config;
    this.bossPhase = phase;
    this.bossPhaseTime = 0;
    this.phaseBudded = 0;
    this.waveIdx = 0;
    this.waveAt = 0;
    this.flurryLeft = 0;
    this.attackTimer = c.bossAttackDelay;
    if (phase === 'attack' && this.bossType === 'toxic') {
      // Round the Mire itself (it stays put): an arena you can swim about in, sludge past its rim.
      const r = (Math.min(this.viewHalfW, this.viewHalfH) * this.scale * c.ringAt) / Math.max(0.2, this.viewZoom);
      this.mireRing ??= { x: b.x, y: b.y, r: r * (1 + c.ringBand), inner: r, t: 0 }; // made once, kept all fight
      this.ringTouched = false;
    }
    this.arena = null;
    if (phase === 'attack' && this.bossType === 'shielded') {
      // Only the boss's own are in the arena (owner: hunters from before the fight kept turning up).
      this.enemies = this.enemies.filter((e) => e.kind === 'prey' || e.kind === 'boss' || e.minion);
      const r = (Math.min(this.viewHalfW, this.viewHalfH) * this.scale * c.bulwarkRing) / Math.max(0.2, this.viewZoom);
      this.arena = { x: this.main.x, y: this.main.y, r };
      this.spawnGuards();
    }
    if (phase === 'minions') {
      // The ring stays the whole fight (owner).
      // The attack is over: nothing in the air kills the new duplicates; the Mire's spills stay on the ground (owner).
      this.bossHazards = this.bossHazards.filter((h) => h.kind === 'spray' && h.linger !== undefined && h.t >= (h.fall ?? c.sprayFall));
      this.giftDuplicates(c.bossGift - this.duplicateCount);
      this.phaseHadGroup = this.duplicateCount > 0;
    }
    b.pulse = 1;
    this.events.push({ type: 'bossPhase', phase, x: b.x, y: b.y });
  }

  /** You lost every duplicate in a minion phase (owner): its live minions flow back into it, and their health with them. */
  private regather(b: Enemy): void {
    let n = 0;
    for (const e of this.enemies) {
      if (!e.minion || e.dying) continue;
      e.dying = true;
      e.deathTime = 0;
      this.bossHp = Math.min(1, this.bossHp + this.minionShare);
      n++;
    }
    this.sizeBoss(b);
    this.events.push({ type: 'bossRegain', x: b.x, y: b.y, n });
    if (this.bossType === 'toxic') this.splitMire(); // every time a minion phase ends (owner)
    this.setBossPhase(b, 'attack');
  }

  /** No health left and no minions: it is beaten (owner 2026-12-07: that ends ORIGIN, on the player's moment). */
  private defeatBoss(b: Enemy): void {
    b.dying = true;
    b.deathTime = 0;
    this.bossClock = 0;
    this.bossHazards = [];
    this.clearMire();
    this.main.pulse = 1.6;
    // The group is ready at once, and the next reorganize (whenever they hold) is the last one.
    this.bossBeaten = true;
    this.extraEaten = Math.max(this.extraEaten, this.reorganizeNeed);
    this.events.push({ type: 'bossDefeated', x: b.x, y: b.y });
  }

  /** Its size follows its health, down to bossShrinkTo of its full size. */
  private sizeBoss(b: Enemy): void {
    const k = this.config.bossShrinkTo;
    // A split Mire's bodies share its mass.
    const n = Math.max(1, this.bossBodies.length);
    for (const x of this.bossBodies) {
      x.home = (this.bossBase * (k + (1 - k) * this.bossHp)) / Math.sqrt(n);
      x.units = Math.min(x.units, x.home);
    }
    if (!this.bossBodies.includes(b)) {
      b.home = this.bossBase * (k + (1 - k) * this.bossHp);
      b.units = Math.min(b.units, b.home);
    }
  }

  /**
   * The boss splits a minion off itself (owner): it loses one share of its health and shrinks. Minions are
   * sized like any hunter, from the hunters' mass range (owner), so they are never too big or too small.
   */
  private bud(b: Enemy, size: readonly [number, number] = [0, 1]): Enemy {
    const c = this.config;
    const m = this.main;
    this.phaseBudded++;
    this.bossHp = Math.max(0, this.bossHp - this.minionShare);
    this.sizeBoss(b);
    const out = Math.atan2(m.y - b.y, m.x - b.x) + (this.rng() - 0.5) * 1.6;
    const [lo, hi] = c.bossMinionSize;
    // A wide mass range (owner): some small enough to eat, some well over your size; grows with the tiers like a hunter's.
    const g = Math.pow(c.tierGrowth.hunter, Math.max(0, Math.min(this.tier, c.sizeLevelCap)));
    const [mlo, mhi] = c.bossMinionMass;
    const u = size[0] + (size[1] - size[0]) * this.rng(); // which part of the range (the Mire's waves grow through it)
    const units = this.tiersOn ? Math.sqrt((mlo + (mhi - mlo) * u) * g * this.mainScale ** 2) : (m.radius / this.scale) * (lo + (hi - lo) * Math.pow(u, 0.8));
    const x = this.spawnEnemy('hunter', b.x + Math.cos(out) * b.radius, b.y + Math.sin(out) * b.radius, units, false);
    x.minion = true;
    x.venom = this.bossType === 'toxic'; // the Mire's minions are toxic (owner)
    x.hp = x.maxHp = c.minionHpPerSize * Math.pow(x.radius / Math.max(1e-6, m.radius), 2);
    if (this.bossType === 'shadow') {
      // The Umbra's minions are stronger (owner): tougher and quicker.
      x.hp = x.maxHp = x.hp * c.umbraMinionHp;
      x.speedMul *= c.umbraMinionSpeed;
    }
    x.kickX = Math.cos(out) * 300 * this.scale;
    x.kickY = Math.sin(out) * 300 * this.scale;
    b.pulse = 1;
    this.events.push({ type: 'minion', x: x.x, y: x.y });
    // The Mire also spits out spitters (owner): every mireSpitEvery-th minion brings one; they cost it nothing.
    if (this.bossType === 'toxic' && this.phaseBudded % c.mireSpitEvery === 0) {
      const sp = this.spawnEnemy('toxic', b.x + Math.cos(out + 0.6) * b.radius, b.y + Math.sin(out + 0.6) * b.radius, this.tiersOn ? this.spawnUnits('toxic', 1) : units * 0.6);
      sp.stage = b.stage;
      sp.spits = true;
      sp.spitTimer = c.spitCooldown;
      sp.kickX = Math.cos(out + 0.6) * 300 * this.scale;
      sp.kickY = Math.sin(out + 0.6) * 300 * this.scale;
      this.events.push({ type: 'spit', x: sp.x, y: sp.y });
    }
    return x;
  }

  /**
   * An attack phase: each boss's own attack, every so often (owner 2026-12-10). Sizes are in main-cell
   * radii, so they read the same at every scale.
   */
  private stepAttack(b: Enemy, dt: number): void {
    const c = this.config;
    const m = this.main;
    this.attackTimer -= dt;
    if (this.attackTimer > 0) return;
    const kind = this.bossAttack;
    const toYou = Math.atan2(m.y - b.y, m.x - b.x);
    const hard = this.bossType === 'toxic' ? this.mireSplits : 0; // each split makes its attacks harder (owner)
    if (kind === 'spray') {
      // It throws a scatter of toxin about its ring (owner), not at you; each leaves a spill that lasts.
      this.attackTimer = c.sprayEvery * Math.pow(c.mireHarder, hard);
      const R = this.mireRing;
      const cx = R ? R.x : b.x;
      const cy = R ? R.y : b.y;
      const reach = R ? R.inner : this.mireSeat * 3;
      const bodies = this.bossBodies;
      for (let i = 0; i < c.sprayThrow + hard; i++) {
        let x = cx;
        let y = cy;
        for (let tries = 0; tries < 8; tries++) {
          const q = reach * Math.sqrt(this.rng());
          const qa = this.rng() * Math.PI * 2;
          x = cx + Math.cos(qa) * q;
          y = cy + Math.sin(qa) * q;
          if (!bodies.some((o) => Math.hypot(o.x - x, o.y - y) < o.radius * 1.2)) break;
        }
        const from = bodies[i % Math.max(1, bodies.length)] ?? b;
        const [lo, hi] = c.spillTime;
        // Each throw lands as a clump of smaller splashes (owner).
        const t0 = -0.4 * this.rng();
        for (let k = 0; k < c.clumpSize; k++) {
          const q = k === 0 ? 0 : c.mireClump * m.radius * Math.sqrt(this.rng());
          const qa = this.rng() * Math.PI * 2;
          const px = x + Math.cos(qa) * q;
          const py = y + Math.sin(qa) * q;
          this.bossHazards.push({ kind: 'spray', x: px, y: py, fromX: from.x, fromY: from.y, r: c.spraySize * 0.55 * m.radius * (0.7 + 0.6 * this.rng()), t: t0 - 0.15 * this.rng(), fall: c.sprayFall * 1.3, linger: lo + (hi - lo) * this.rng() });
        }
      }
    } else if (kind === 'bubbles') {
      // Toxic bubbles drifting across the screen from one side (owner): anything inside one is hurt.
      this.attackTimer = c.bubbleEvery * Math.pow(c.mireHarder, hard);
      const side = this.rng() * Math.PI * 2;
      const half = (Math.min(this.viewHalfW, this.viewHalfH) * this.scale) / Math.max(0.2, this.viewZoom);
      const from = half * 1.25;
      const sp = c.bubbleSpeed * this.scale * (1 + 0.25 * hard);
      const n = c.bubbleCount + 2 * hard;
      for (let i = 0; i < n; i++) {
        const along = (i / Math.max(1, n - 1) - 0.5) * half * 2.2 + (this.rng() - 0.5) * half * 0.2;
        const x = m.x + Math.cos(side) * from - Math.sin(side) * along;
        const y = m.y + Math.sin(side) * from + Math.cos(side) * along;
        const dir = side + Math.PI + (this.rng() - 0.5) * 0.3;
        const r = c.bubbleSize * m.radius * (0.75 + 0.5 * this.rng());
        this.bossHazards.push({ kind: 'bubble', x, y, vx: Math.cos(dir) * sp + m.vx, vy: Math.sin(dir) * sp + m.vy, r, t: -this.rng() * 0.6, life: (from * 2.1) / sp });
      }
    } else if (kind === 'wave') {
      // The Bulwark stamps out a shockwave with one gap, near you but rarely on you: get to the gap.
      this.attackTimer = c.waveEvery;
      const d = Math.max(1, Math.hypot(m.x - b.x, m.y - b.y));
      const off = (this.rng() - 0.5) * 1.2 * c.waveGap * m.radius;
      this.bossHazards.push({ kind: 'wave', x: b.x, y: b.y, gap: toYou + off / d, t: 0 });
      this.events.push({ type: 'stomp', x: b.x, y: b.y, near: 1 });
    } else if (kind === 'beam') {
      // Waste beams (owner): a volley at random angles within the half circle that faces you, not aimed at you.
      this.attackTimer = c.beamEvery;
      const len = this.viewDiag() * 1.4;
      const volley = { kills: 0 };
      for (let i = 0; i < c.beamCount; i++) this.bossHazards.push({ kind: 'beam', volley, x: b.x, y: b.y, a: toYou + (this.rng() - 0.5) * Math.PI, len, t: -0.2 * this.rng() });
    } else if (kind === 'flurry') {
      // The Umbra's flurry (owner: stealthy, quick lunges): flurryCount lunges, flitting between each.
      if (this.bossHazards.some((h) => h.kind === 'lunge')) return;
      if (Math.hypot(b.x - m.x, b.y - m.y) > this.umbraLurk * 1.25) return;
      if (this.flurryLeft <= 0) this.flurryLeft = c.flurryCount;
      this.flurryLeft--;
      this.attackTimer = this.flurryLeft > 0 ? c.flurryGap : c.umbraLungeEvery * 1.6;
      this.bossHazards.push({ kind: 'lunge', x: m.x, y: m.y, dx: 0, dy: 0, t: 0 });
    } else {
      // A lunge (the Umbra, out of the dark): it marks you, locks, and goes through where you were, once it lurks.
      if (this.bossHazards.some((h) => h.kind === 'lunge')) return;
      if (kind === 'lunge' && Math.hypot(b.x - m.x, b.y - m.y) > this.umbraLurk * 1.25) return;
      this.attackTimer = c.umbraLungeEvery;
      this.bossHazards.push({ kind: 'lunge', x: m.x, y: m.y, dx: 0, dy: 0, t: 0 });
    }
    b.pulse = 1;
    this.events.push({ type: 'bossAttack', kind, x: b.x, y: b.y });
  }

  /** Which of its two attacks the boss is using now: they switch every attackSwitch s of an attack phase. */
  get bossAttack(): BossAttack {
    const two: Record<BossType, [BossAttack, BossAttack]> = { toxic: ['spray', 'bubbles'], shielded: ['beam', 'wave'], shadow: ['lunge', 'flurry'] };
    const pair = two[this.bossType ?? 'toxic'];
    return pair[Math.floor(this.bossPhaseTime / this.config.attackSwitch) % 2] as BossAttack;
  }

  /**
   * A locked lunge or charge: straight along its line at `speed`, until `past` beyond the mark, where it
   * stops dead. True while it is dashing.
   */
  private dash(b: Enemy, speed: number, past: number, dt: number): boolean {
    const lunge = this.bossHazards.find((h) => h.kind === 'lunge');
    if (!lunge || (lunge.dx === 0 && lunge.dy === 0)) return false;
    b.vx = lunge.dx * speed;
    b.vy = lunge.dy * speed;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if ((b.x - lunge.x) * lunge.dx + (b.y - lunge.y) * lunge.dy > past) {
      this.bossHazards = this.bossHazards.filter((h) => h !== lunge);
      b.vx = this.main.vx;
      b.vy = this.main.vy;
    }
    return true;
  }

  /** The attacks on screen age, and hit the cells they catch. */
  private stepHazards(b: Enemy, dt: number): void {
    if (this.bossHazards.length === 0) return;
    const c = this.config;
    const m = this.main;
    const live = this.cells.filter((p) => p.state !== 'dying');
    const reach = this.viewDiag() * 2.5;
    this.bossHazards = this.bossHazards.filter((h) => {
      h.t += dt;
      if (h.kind === 'spray') {
        const fall = h.fall ?? c.sprayFall;
        if (h.t < fall) return true;
        if (h.t - dt < fall) this.events.push({ type: 'bossSplash', x: h.x, y: h.y, dark: h.dark });
        for (const p of live) if (Math.hypot(p.x - h.x, p.y - h.y) < h.r + p.radius * 0.5) this.hazardHit(p);
        return h.t < fall + (h.dark ? c.sprayLinger * 0.4 : (h.linger ?? c.sprayLinger));
      }
      if (h.kind === 'bubble') {
        if (h.t < 0) return true;
        // It drifts and wobbles; once formed it hurts anything inside it.
        h.x += h.vx * dt;
        h.y += h.vy * dt + Math.sin(h.t * 2.3 + h.r) * h.r * 0.4 * dt;
        if (h.t > c.bubbleForm) {
          for (const p of live) if (Math.hypot(p.x - h.x, p.y - h.y) < h.r + p.radius * 0.3) this.hazardHit(p);
          for (const e of this.enemies) {
            if (e.dying || e.kind === 'boss' || e.minion || Math.hypot(e.x - h.x, e.y - h.y) > h.r) continue;
            e.dying = true;
            e.deathTime = 0;
          }
        }
        if (h.t < h.life) return true;
        this.events.push({ type: 'bubblePop', x: h.x, y: h.y, r: h.r });
        return false;
      }
      if (h.kind === 'wave') {
        const r = this.waveRadius(h);
        const half = c.waveWidth * m.radius * 0.5;
        for (const p of live) {
          const d = Math.hypot(p.x - h.x, p.y - h.y);
          if (Math.abs(d - r) > half + p.radius * 0.5) continue;
          const off = Math.atan2(p.y - h.y, p.x - h.x) - h.gap;
          if (Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) * d < c.waveGap * m.radius * 0.5) continue; // through the gap
          this.hazardHit(p);
        }
        return r < reach;
      }
      if (h.kind === 'beam') {
        if (h.t >= c.beamWarn && h.t < c.beamWarn + c.beamFire) {
          const ux = Math.cos(h.a);
          const uy = Math.sin(h.a);
          for (const p of live) {
            const along = Math.max(0, Math.min(h.len, (p.x - h.x) * ux + (p.y - h.y) * uy));
            if (Math.hypot(p.x - h.x - ux * along, p.y - h.y - uy * along) < c.beamWidth * m.radius * 0.5 + p.radius * 0.5) {
              if (!p.isMain) {
                if (p.state === 'dying' || h.volley.kills >= c.beamKills) continue;
                h.volley.kills++;
              }
              this.hazardHit(p);
            }
          }
        }
        return h.t < c.beamWarn + c.beamFire + c.beamTrail;
      }
      // The lunge's mark follows you while it warns, then locks: it lunges along that line (the Umbra's
      // warning is short: owner, quick reactions).
      if (h.t < this.lungeWarn) {
        h.x = m.x;
        h.y = m.y;
        return true;
      }
      if (h.dx === 0 && h.dy === 0) {
        if (this.bossType === 'shadow') {
          // The Umbra aims where you are going, not where you are (owner: harder to sidestep).
          const lead = (Math.hypot(m.x - b.x, m.y - b.y) / (c.umbraDartSpeed * this.scale)) * c.umbraLead;
          h.x = m.x + m.vx * lead;
          h.y = m.y + m.vy * lead;
        }
        const d = Math.max(1e-6, Math.hypot(h.x - b.x, h.y - b.y));
        h.dx = (h.x - b.x) / d;
        h.dy = (h.y - b.y) / d;
        this.events.push({ type: 'bossDart', x: b.x, y: b.y });
      }
      return h.t < this.lungeWarn + c.lungeMax;
    });
  }

  /** A shockwave's radius now (world units). */
  waveRadius(h: { t: number }): number {
    return h.t * this.config.waveSpeed * this.scale;
  }

  /** A boss attack or body catches one of your cells: the main cell is hurt, a duplicate dies (the same for every boss). */
  private hazardHit(p: Cell): void {
    if (p.isMain) {
      if (this.mainGrace > 0) return;
      this.mainGrace = this.config.hurtGrace;
      this.hurtMain(null);
      this.events.push({ type: 'hurt', x: p.x, y: p.y });
      return;
    }
    if (this.useExtraLife(p)) return;
    this.kill(p, 'cellEaten', 'boss');
  }

  /** Hunts the main cell; once there, circles it at the screen's edge, and you cannot escape it (owner). */
  private moveBoss(b: Enemy, dt: number): void {
    if (this.bossType === 'shadow' && this.moveShadow(b, dt)) return;
    if (this.bossType === 'toxic') {
      this.moveMire(b, dt);
      return;
    }
    const c = this.config;
    const m = this.main;
    const dx = m.x - b.x;
    const dy = m.y - b.y;
    const d = Math.max(1e-6, Math.hypot(dx, dy));
    // The screen in world pixels (the camera's zoom), and the circle at its edge.
    const z = Math.max(0.2, this.viewZoom);
    const halfW = (this.viewHalfW * this.scale) / z;
    const halfH = (this.viewHalfH * this.scale) / z;
    const orbitR = Math.min(halfW, halfH) * c.bossOrbitEdge;
    // It finds you as soon as any of it is on your screen (owner).
    const onScreen = Math.abs(dx) - b.radius < halfW && Math.abs(dy) - b.radius < halfH;
    if (!b.orbiting && onScreen) b.orbiting = true;
    let wantX: number;
    let wantY: number;
    if (b.orbiting) {
      // Its place on the circle runs slowly round you, starting from where it is now, and breathes a
      // little in and out, so it never sits still on the screen.
      const t = this.time;
      const radius = orbitR * (1 + 0.07 * Math.sin(t * 0.37 + b.id) + 0.04 * Math.sin(t * 0.91));
      const ux = (b.x - m.x) / d;
      const uy = (b.y - m.y) / d;
      const k = this.typeOf(c.bossTypeSpeed);
      const around = c.bossOrbitSpeed * k * this.scale * (0.85 + 0.15 * Math.sin(t * 0.23));
      const radial = (radius - d) * c.bossFollowGain;
      const yourSpeed = Math.hypot(m.vx, m.vy);
      const top = (c.bossFollowBase * this.scale + c.bossFollowMatch * yourSpeed) * Math.max(1, k);
      wantX = -uy * around + ux * radial + m.vx * c.bruteCarry;
      wantY = ux * around + uy * radial + m.vy * c.bruteCarry;
      const w = Math.hypot(wantX, wantY);
      if (w > top) {
        wantX *= top / w;
        wantY *= top / w;
      }
    } else if (this.bossType === 'shielded') {
      // Its intro (owner): it wanders slowly after you with echoing stomps; once it has gathered all the
      // health it can, it comes for you fast, and you cannot outrun it.
      const hungry = this.bossHp >= c.bulwarkHealMax;
      const before = this.stompPhase;
      this.stompPhase += c.bossStompRate * (hungry ? 2.5 : 1) * dt;
      if (Math.floor(this.stompPhase) !== Math.floor(before)) {
        this.events.push({ type: 'stomp', x: b.x, y: b.y, near: Math.max(0.2, 1 - d / (orbitR * c.bossIntroFrom * 1.6)) });
        b.pulse = 1;
      }
      const sp = (hungry ? c.huntSpeed : c.wanderSpeed) * this.scale;
      const sway = hungry ? 0 : 0.5 * Math.sin(this.time * 0.4);
      const heading = Math.atan2(dy, dx) + sway;
      wantX = Math.cos(heading) * sp + (hungry ? m.vx : 0);
      wantY = Math.sin(heading) * sp + (hungry ? m.vy : 0);
    } else {
      // The Mire's intro (owner): loud and chaotic. Fast heavy stomps that shake the screen, each one
      // throwing harmless splashes of sludge about round you.
      const before = this.stompPhase;
      this.stompPhase += c.bossStompRate * c.introStomp * dt;
      if (Math.floor(this.stompPhase) !== Math.floor(before)) {
        this.events.push({ type: 'stomp', x: b.x, y: b.y, near: Math.max(0.5, 1 - d / (orbitR * c.bossIntroFrom * 1.6)) });
        for (let i = 0; i < 3; i++) {
          const a = this.rng() * Math.PI * 2;
          const r = orbitR * (0.2 + 0.7 * this.rng());
          this.events.push({ type: 'bossSplash', x: m.x + Math.cos(a) * r, y: m.y + Math.sin(a) * r, harmless: true });
        }
        b.pulse = 1;
      }
      const f = this.stompPhase % 1;
      const lurch = c.bossStompLow + (1 - c.bossStompLow) * Math.pow(Math.sin(Math.PI * Math.min(1, f * 1.6)), 2) * 1.6;
      const k = this.typeOf(c.bossTypeSpeed) * c.introStomp;
      wantX = (dx / d) * c.bossSpeed * k * this.scale * lurch + m.vx;
      wantY = (dy / d) * c.bossSpeed * k * this.scale * lurch + m.vy;
    }
    const blend = 1 - Math.exp(-(b.orbiting ? c.bossFollowAccel : 3) * dt);
    b.vx += (wantX - b.vx) * blend;
    b.vy += (wantY - b.vy) * blend;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    this.keepInArena(b, b.radius);
  }

  /**
   * The Mire (owner): very large and it hardly moves. Under the water in its intro; then each body sits at
   * its seat round you (spread evenly once it has split), drifting there slowly and carried along with you.
   */
  private moveMire(b: Enemy, dt: number): void {
    const c = this.config;
    const m = this.main;
    if (this.bossPhase === 'intro' && !this.mireUp) {
      b.vx = b.vy = 0;
      return;
    }
    if (this.bossPhase !== 'intro') {
      // Once it has built itself it stays in its ring's centre (owner): you can swim up to it. Split, its
      // bodies sit side by side round the centre.
      const R = this.mireRing;
      if (R) {
        const bodies = this.bossBodies;
        const n = bodies.length;
        const i = Math.max(0, bodies.indexOf(b));
        const spread = n > 1 ? (b.radius * 1.05) / Math.sin(Math.PI / n) : 0;
        const a = (i / Math.max(1, n)) * Math.PI * 2;
        const dx = R.x + Math.cos(a) * spread - b.x;
        const dy = R.y + Math.sin(a) * spread - b.y;
        const d = Math.hypot(dx, dy);
        const sp = Math.min(c.mireDrift * 3 * this.scale, d * 1.5);
        if (d > 1e-6) {
          b.vx += ((dx / d) * sp - b.vx) * (1 - Math.exp(-2 * dt));
          b.vy += ((dy / d) * sp - b.vy) * (1 - Math.exp(-2 * dt));
        }
      }
      const k = Math.exp(-2 * dt);
      b.vx *= R ? 1 : k;
      b.vy *= R ? 1 : k;
      b.x += (b.vx + b.kickX) * dt;
      b.y += (b.vy + b.kickY) * dt;
      b.kickX *= Math.exp(-3 * dt);
      b.kickY *= Math.exp(-3 * dt);
      return;
    }
    this.mireAngle += c.mireTurn * dt;
    const bodies = this.bossBodies;
    const i = Math.max(0, bodies.indexOf(b));
    const a = this.mireAngle + (i / Math.max(1, bodies.length)) * Math.PI * 2;
    const tx = m.x + Math.cos(a) * this.mireSeat;
    const ty = m.y + Math.sin(a) * this.mireSeat;
    const dx = tx - b.x;
    const dy = ty - b.y;
    const d = Math.max(1e-6, Math.hypot(dx, dy));
    const sp = Math.min(c.mireDrift * this.scale, d * 1.5);
    const blend = 1 - Math.exp(-2 * dt);
    b.vx += ((dx / d) * sp + m.vx - b.vx) * blend;
    b.vy += ((dy / d) * sp + m.vy - b.vy) * blend;
    b.x += (b.vx + b.kickX) * dt;
    b.y += (b.vy + b.kickY) * dt;
    b.kickX *= Math.exp(-3 * dt);
    b.kickY *= Math.exp(-3 * dt);
  }

  /**
   * The shadow boss: it circles you in the dark (closer in an attack phase, out of sight otherwise). To
   * lunge it holds still while its mark follows you, then dashes straight along the locked line and on,
   * back into the dark. Returns false to use the usual movement (only while it is still coming in).
   */
  private moveShadow(b: Enemy, dt: number): boolean {
    const c = this.config;
    const m = this.main;
    // A lunge: straight through, then it is gone again, flitting off somewhere else at once.
    if (this.dash(b, c.umbraDartSpeed * this.scale, this.umbraLurk, dt)) {
      this.shiftAt = Math.min(this.shiftAt, 0.05);
      return true;
    }
    if (!b.orbiting) this.umbraAngle = Math.atan2(b.y - m.y, b.x - m.x);
    b.orbiting = true;
    // It flits round you in the fog (owner): every so often it moves to a new place. In its intro it never
    // stops: it wanders along the screen's edge, slipping in and out of frame, and leaves it before the fight.
    const stalking = this.bossPhase === 'intro';
    const winding = this.bossHazards.some((h) => h.kind === 'lunge');
    this.shiftAt -= dt;
    if (stalking) this.umbraAngle += c.umbraCircle * dt;
    else if (this.shiftAt <= 0 && !winding) {
      this.umbraAngle += (0.3 + 0.6 * this.rng()) * (this.rng() < 0.5 ? -1 : 1);
      this.shiftAt = c.umbraShift * (0.6 + 0.8 * this.rng());
      this.events.push({ type: 'umbraShift', x: b.x, y: b.y });
    }
    const cos = Math.cos(this.umbraAngle);
    const sin = Math.sin(this.umbraAngle);
    // In its minion phase it follows at the very edge of the screen, in the dark (owner).
    let lurk = this.umbraLurk * (this.bossPhase === 'minions' ? c.umbraEdge : 1);
    if (stalking) {
      // How far out, x the screen's edge: always close to it, a little in, a little out; then right out to end it.
      const swing = 1 + 0.22 * Math.cos(this.bossPhaseTime * c.umbraSwoop);
      const leave = Math.max(0, Math.min(1, (this.bossPhaseTime - (c.umbraIntro - c.umbraLeave)) / c.umbraLeave));
      const half = ((swing + (2 - swing) * Math.min(1, leave * 2)) * this.scale) / Math.max(0.2, this.viewZoom);
      lurk = Math.min((this.viewHalfW * half) / Math.max(1e-6, Math.abs(cos)), (this.viewHalfH * half) / Math.max(1e-6, Math.abs(sin)));
    }
    const tx = m.x + cos * lurk;
    const ty = m.y + sin * lurk;
    const dx = tx - b.x;
    const dy = ty - b.y;
    const dd = Math.max(1e-6, Math.hypot(dx, dy));
    // Fast, with all of your speed too: you cannot outrun it.
    const want = Math.min((stalking ? c.umbraStalkSpeed : c.umbraShiftSpeed) * this.scale, dd * 6);
    const blend = 1 - Math.exp(-8 * dt);
    b.vx += ((dx / dd) * want + m.vx - b.vx) * blend;
    b.vy += ((dy / dd) * want + m.vy - b.vy) * blend;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    return true;
  }

  /** How long a lunge (or charge) warns before it locks. */
  get lungeWarn(): number {
    return this.bossType === 'shadow' ? this.config.umbraWarn : this.config.lungeWarn;
  }

  /** While it attacks the Umbra lurks on the screen, in the dark (lungeLurk x the shorter half side), so its eyes show. */
  get umbraLurk(): number {
    // Just off the screen (owner): it lunges across it and off again.
    return this.viewDiag() * this.config.umbraOff;
  }

  /** The boss's body kills what it touches. */
  private bossContacts(b: Enemy, players: Cell[]): void {
    const c = this.config;
    if (this.bossPhase === 'intro' && this.bossType !== 'shielded') return; // the Mire still building itself; the Umbra only stalking
    for (const o of this.enemies) {
      if (o === b || o.dying || o.minion || o.guard || o.kind === 'boss') continue; // a split Mire's halves do not eat each other
      if (Math.hypot(o.x - b.x, o.y - b.y) > b.radius + o.radius * 0.5) continue;
      o.dying = true;
      o.deathTime = 0;
      if (o.shardGroup > 0) this.shardsLeft.delete(o.shardGroup);
    }
    for (const p of players) {
      if (p.state === 'dying' || Math.hypot(p.x - b.x, p.y - b.y) > b.radius + p.radius * 0.5) continue;
      this.hazardHit(p);
    }
  }

  /** Remove one leaf (toxic or healthy) that has not bonded yet. False when there is none. */
  private dropLeaf(toxic: boolean): boolean {
    const free: number[] = [];
    for (const [i, k] of this.dna.leaves.entries()) if (!this.dna.complexes[i >> 1] && mutationOfKind(k).toxic === toxic) free.push(i);
    if (free.length === 0) return false;
    this.dna.leaves.splice(free[Math.floor(this.rng() * free.length)] as number, 1);
    this.refreshDNA();
    return true;
  }

  /** Healthy mutant duplicates with purify now and then remove one fused copy of a toxic permanent debuff. */
  private purifyGenes(dt: number): void {
    for (const s of this.cells) {
      if (s.isMain || s.state === 'dying' || !s.mutation || s.mutation.toxic) continue;
      const v = s.mutation.effects.purify ?? 0;
      if (v <= 0 || this.rng() >= Math.min(EFFECT_LIMITS.purify[1], v) * dt) continue;
      if (!this.dropLeaf(true)) return;
      this.events.push({ type: 'purified', x: s.x, y: s.y });
    }
  }

  /** Infected duplicates with erosion now and then wear away one fused copy of a healthy permanent buff. */
  private erodeGenes(dt: number): void {
    for (const s of this.cells) {
      if (s.isMain || s.state === 'dying' || !isToxic(s.mutation)) continue;
      const v = (s.mutation as Mutation).effects.erosion ?? 0;
      if (v <= 0 || this.rng() >= Math.min(EFFECT_LIMITS.erosion[1], v) * dt) continue;
      if (!this.dropLeaf(false)) return;
      this.events.push({ type: 'eroded', x: s.x, y: s.y });
    }
  }

  /** Cleansers cure infected duplicates near them, slowly, back to what they were. */
  private cleanseToxin(dt: number): void {
    const c = this.config;
    const live = this.cells.filter((x) => !x.isMain && x.state !== 'dying');
    const healers = [this.main, ...live].filter((x) => !isToxic(x.mutation)).map((x) => ({ x, v: this.effects(x).cleanse })).filter((h) => h.v > 0);
    if (healers.length === 0) return;
    const range = c.cleanseRange * this.scale;
    for (const s of live) {
      if (!isToxic(s.mutation)) continue;
      let rate = 0;
      for (const h of healers) if (Math.hypot(h.x.x - s.x, h.x.y - s.y) <= range) rate += h.v;
      if (rate <= 0) continue;
      s.cure += Math.min(0.2, rate) * dt;
      if (s.cure >= 1) {
        s.mutation = s.before;
        this.fxVersion++;
        s.before = null;
        s.toxicLife = 0;
        s.cure = 0;
        s.pulse = 1.2;
        s.resistTime = c.resistTime;
        this.events.push({ type: 'cured', x: s.x, y: s.y });
      }
    }
  }

  /** How much enemies at (x, y) are slowed by nearby duplicates with the slow bonus (0..cap). */
  private slowAt(x: number, y: number, slowers: { x: number; y: number; v: number }[]): number {
    let v = 0;
    const range = this.config.slowRange * this.scale;
    for (const s of slowers) if (s.v > v && Math.hypot(s.x - x, s.y - y) <= range) v = s.v;
    return v;
  }

  /** Spend a duplicate's spare life, if it has one ready. */
  private useExtraLife(cell: Cell): boolean {
    if (cell.isMain || cell.lifeCharge < 1) return false;
    cell.lifeCharge = 0;
    cell.pulse = 1.4;
    this.events.push({ type: 'saved', x: cell.x, y: cell.y });
    return true;
  }

  /**
   * Total effect of every mutation acting on a cell: the fixed ones (weaker, for every duplicate)
   * plus its own (full strength, only on that duplicate). The main cell is never affected.
   */
  effects(cell: Cell): Effects {
    // Cached per step (asked for per enemy x duplicate pair); any change to mutations or genes bumps fxVersion.
    if (cell.fxVer === this.fxVersion && cell.fx && cell.fxMutation === cell.mutation && cell.fxGenes === this.genes) return cell.fx;
    const e = noEffects();
    cell.fx = e;
    cell.fxVer = this.fxVersion;
    cell.fxMutation = cell.mutation;
    cell.fxGenes = this.genes;
    if (cell.isMain) {
      // Entry 115: the final hybrid acts on the main cell.
      for (const k of Object.keys(e) as MutationStat[]) e[k] = this.power.main[k];
      return capEffects(e);
    }
    const c0 = this.config;
    // Entry 115: every duplicate has the leaves' weak passive and the final hybrid's group part, plus its own mutation.
    for (const k of Object.keys(e) as MutationStat[]) e[k] = this.passive[k] + this.power.group[k];
    if (cell.mutation) addEffects(e, cell.mutation, cell.mutation.toxic ? this.toxicScale : 1);
    if (cell.hybrid === 'berserker' && !(e.frenzy > 0)) {
      e.frenzy = 1;
      e.speed += KIND_EFFECTS.frenzy.speed ?? 0;
    }
    if (cell.hybrid === 'lantern') e.lure = Math.max(e.lure, c0.lanternLure);
    return capEffects(e);
  }

  /** Hunger speed (toxic genes can raise it only so far). */
  hungerMul(cell: Cell): number {
    const c = this.config;
    const fx = this.effects(cell);
    if (fx.frenzy > 0) return 0; // frenzy: never hungry (owner)
    let m = Math.min(c.maxHungerMul, Math.max(0.25, 1 + fx.hunger));
    if (cell.symbiote) return 0; // symbiotes live off their host
    const sym = this.symbioteLoad.get(cell) ?? 0;
    if (sym > 0) m *= Math.max(c.symbioteFloor, c.symbioteHunger ** sym);
    // A parasite with no host starves fast.
    if (fx.parasite > 0 && !cell.host) m *= c.parasiteAloneHunger;
    // Each parasite clinging to a duplicate makes it hungrier (stacks).
    const load = this.parasiteLoad.get(cell) ?? 0;
    if (load > 0) m *= 1 + load * (KIND_EFFECTS.parasite.parasite ?? 0.5);
    // Tendrils: the more duplicates linked, the less hungry each linked one is.
    if (this.tethered.has(cell)) m *= 1 - Math.min(c.tendrilHungerMax, c.tendrilHungerPer * (this.tethered.size - 1));
    return m;
  }

  /** Swimming speed. */
  speedMul(cell: Cell): number {
    return Math.max(this.config.minSpeedMul, 1 + this.effects(cell).speed);
  }

  /** Growth from what it eats. */
  appetiteMul(cell: Cell): number {
    if (cell.isMain) return 1; // the final hybrid's appetite fills the meter (meterGain), not the main cell
    return Math.max(this.config.minAppetiteMul, 1 + this.effects(cell).appetite);
  }

  /** Hunger at which a duplicate starts to wander. */
  driftStartFor(cell: Cell): number {
    const c = this.config;
    return Math.min(0.95, Math.max(c.rejoinBelow + 0.05, c.driftStart + this.effects(cell).drift));
  }

  /** Hunger at which a duplicate starves (frailty lowers it). */
  starveAt(cell: Cell): number {
    return Math.max(this.config.minStarveAt, 1 - this.effects(cell).frailty);
  }

  /** How much bigger than an enemy a cell must be to eat it: spikes let it take on enemies closer to its size. */
  /**
   * Nothing swims through an enemy it cannot eat (owner 2026-12-10): it is pushed out of its core (coreBlock
   * of its radius, so touching it still counts), and loses the speed it had into it. The stage uses this for
   * the main cell; the step for duplicates.
   */
  keepOut(p: { x: number; y: number; vx: number; vy: number }, cell: Cell = this.main): void {
    const core = this.config.coreBlock;
    for (const e of this.enemies) {
      if (e.dying || e.kind === 'prey' || cell.radius >= e.radius * this.eatRatioFor(cell)) continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy);
      const min = e.radius * core;
      if (d >= min) continue;
      const nx = d > 1e-6 ? dx / d : 1;
      const ny = d > 1e-6 ? dy / d : 0;
      p.x = e.x + nx * min;
      p.y = e.y + ny * min;
      const into = p.vx * nx + p.vy * ny;
      if (into < 0) {
        p.vx -= into * nx;
        p.vy -= into * ny;
      }
    }
    const b = this.boss;
    if (b && this.shieldUp) {
      const min = b.radius * this.config.shieldReach + cell.radius * 0.5;
      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d < min) {
        const nx = d > 1e-6 ? dx / d : 1;
        const ny = d > 1e-6 ? dy / d : 0;
        p.x = b.x + nx * min;
        p.y = b.y + ny * min;
        const into = p.vx * nx + p.vy * ny;
        if (into < 0) {
          // It bounces you off: the main cell is thrown back and eases out of it, a duplicate just rebounds.
          const k = cell.isMain ? 1 : 1.6;
          p.vx -= into * nx * k;
          p.vy -= into * ny * k;
        }
        if (cell.isMain) {
          this.knockX = nx * this.config.bubbleBounce * this.scale;
          this.knockY = ny * this.config.bubbleBounce * this.scale;
        }
      }
    }
    this.keepInArena(p, cell.radius); // last: the bubble never pushes you through the wall
  }

  private keepInArena(p: { x: number; y: number; vx: number; vy: number }, radius: number): void {
    const a = this.arena;
    if (!a) return;
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    const d = Math.hypot(dx, dy);
    const max = Math.max(0, a.r - radius);
    if (d <= max || d < 1e-6) return;
    const nx = dx / d;
    const ny = dy / d;
    p.x = a.x + nx * max;
    p.y = a.y + ny * max;
    const out = p.vx * nx + p.vy * ny;
    if (out > 0) {
      p.vx -= out * nx;
      p.vy -= out * ny;
    }
  }

  eatRatioFor(cell: Cell): number {
    const c = this.config;
    if (cell.isMain) {
      // The final hybrid (entry 115): its spikes and frenzy let the main cell eat nearer its size, or bigger.
      const fx = this.effects(cell);
      return Math.max(c.frenzyEatRatio, c.eatRatio - Math.max(0, fx.spikes) - Math.min(1, fx.frenzy) * (c.eatRatio - c.frenzyEatRatio));
    }
    if (this.effects(cell).frenzy > 0) return c.frenzyEatRatio;
    return Math.max(1, this.config.eatRatio - Math.max(0, this.effects(cell).spikes));
  }

  /** Infect a duplicate with a new random toxic mutation (traps, toxic cells), or with `toxin` (spread from a toxic duplicate). */
  /** The opening's toxic lesson: poison this duplicate, whatever it would normally resist. */
  poison(cell: Cell, toxin: Mutation): void {
    cell.resistTime = 0;
    this.infect(cell, toxin);
  }

  private infect(cell: Cell, toxin?: Mutation | null): void {
    this.fxVersion++;
    if (cell.isMain || cell.state === 'dying' || isToxic(cell.mutation) || cell.resistTime > 0 || cell.symbiote) return;
    if (this.hasHybrid('purifier')) {
      // Purifier: no duplicate can be infected.
      cell.resistTime = this.config.resistTime;
      this.events.push({ type: 'resist', x: cell.x, y: cell.y });
      return;
    }
    if (this.near('filter', cell.x, cell.y, this.config.hyperAura * this.scale)) { // (near() widens it for a levelled Filter)
      // Filter (gameplay update part two, proposal): duplicates near it cannot be infected.
      cell.resistTime = this.config.resistTime;
      this.events.push({ type: 'resist', x: cell.x, y: cell.y });
      return;
    }
    const immunity = Math.min(1, Math.max(0, this.effects(cell).immunity));
    if (immunity > 0 && this.rng() < immunity) {
      cell.resistTime = this.config.resistTime;
      cell.pulse = 1;
      this.events.push({ type: 'resist', x: cell.x, y: cell.y });
      return;
    }
    const m = toxin && toxin.toxic ? toxin : this.mutationFor(Math.floor(this.rng() * 2 ** 31), true);
    cell.cure = 0;
    cell.before = cell.mutation;
    cell.mutation = m;
    cell.lured = false;
    cell.toxicLife = this.config.toxicLifetime;
    cell.pulse = 1;
    this.events.push({ type: 'infect', x: cell.x, y: cell.y, seed: m.seed, lookSeed: cell.lookSeed });
  }

  /** Give a duplicate a healthy mutation: it now looks like (and acts like) that mutation. */
  private mutate(cell: Cell, m: Mutation): void {
    this.fxVersion++;
    cell.mutation = m;
    cell.lookSeed = m.seed;
  }

  /**
   * Feeding on a carrier: once the main cell comes near one, the duplicates surround it; moving away
   * fast (or far) calls them back.
   */
  private updateEngagement(main: MainInput): void {
    const c = this.config;
    const m = this.main;
    let e = this.engaged;
    if (e && (e.dying || e.repel > 0 || !this.enemies.includes(e))) e = null;
    if (e) {
      const d = Math.hypot(m.x - e.x, m.y - e.y) || 1e-6;
      const away = ((m.x - e.x) * main.vx + (m.y - e.y) * main.vy) / d;
      const gap = d - e.radius;
      if (gap > c.carrierLeash * this.scale || (gap > c.carrierEngage * this.scale && away > c.carrierFleeSpeed * this.scale)) {
        this.events.push({ type: 'disengage', x: e.x, y: e.y });
        e = null;
      }
    } else if (this.followerCount > 0) {
      let best = c.carrierEngage * this.scale;
      for (const o of this.enemies) {
        if ((!isSiege(o) && !this.isBigPrey(o)) || o.dying || o.repel > 0) continue;
        const gap = Math.hypot(m.x - o.x, m.y - o.y) - o.radius;
        if (gap < best) {
          best = gap;
          e = o;
        }
      }
      if (e && e.kind === 'prey' && e.maxHp <= 0) {
        const size = e.units / (c.baseRadius * this.stageSize(e.stage));
        e.hp = e.maxHp = c.bigPreyHpPerSize * size * size;
      }
      if (e) this.events.push({ type: 'engage', x: e.x, y: e.y });
    }
    this.engaged = e;
  }

  /** Prey the main cell cannot eat (owner, entry 104): the duplicates surround and wear it down instead. */
  private isBigPrey(e: Enemy): boolean {
    return e.kind === 'prey' && e.shardGroup <= 0 && !e.minion && e.radius * this.eatRatioFor(this.main) > this.main.radius;
  }

  /**
   * A toxic zone's water (owner, entry 104): it should be almost impossible to go in and stay clean. Each
   * healthy duplicate catches a toxin at toxicWaterInfect a second times how toxic the water is there.
   */
  private toxicWater(followers: Cell[], dt: number): void {
    const c = this.config;
    if (c.toxicWaterInfect <= 0 || !c.zonesOn) return;
    for (const cell of followers) {
      if (isToxic(cell.mutation) || isDying(cell)) continue;
      if (this.near('dawn', cell.x, cell.y, c.hyperAura * this.scale, followers)) continue; // Halo
      const mix = this.zoneAt(cell.x, cell.y);
      if (!mix || mix.toxic <= 0.05) continue;
      if (this.rng() < c.toxicWaterInfect * mix.toxic * dt) this.infect(cell);
    }
  }

  private kill(cell: Cell, type: 'wither' | 'cellEaten', cause: LossCause): void {
    cell.state = 'dying';
    cell.deathTime = 0;
    this.events.push({ type, x: cell.x, y: cell.y });
    this.onDeath(cell, cause);
  }

  // --- Final hybrids and hyper-mutation abilities (entry 116; owner's list, details proposals) ---------

  /** The right mouse button (or the lab's E key), and where it points in the world. Called every frame by the stage. */
  setAbility(down: boolean, x: number, y: number): void {
    this.abilityDown = down;
    this.aimX = x;
    this.aimY = y;
  }

  /** The final hybrid's kind, if the DNA has one. */
  get finalKind(): FinalKind | null {
    return this.dna.final?.kind ?? null;
  }

  /** Seconds until the right-click ability can be used again (0 = ready). */
  get abilityReady(): boolean {
    return this.finalKind !== null && this.abilityCooldown <= 0;
  }

  /** A carrier of a healthy main (the opening's carrier must not be plague). */
  healthyMainSeed(): number {
    const k = (['spikes', 'shell', 'cleanser'] as const)[Math.floor(this.rng() * 3)] as MutationKind;
    return kindSeed(k);
  }

  /** What a new carrier may hold (owner, round 4): only mains until you have one; then your main, supports, and plague. */
  carrierPool(): MutationKind[] {
    const main = mainOf(this.dna.leaves);
    if (!main) return [...MAIN_KINDS];
    const supports: MutationKind[] = ['glow', 'tendrils', 'leech', 'spores', 'antibody'];
    if (main === 'plague') return ['plague', 'plague', ...supports];
    return [main, main, ...supports, 'plague'];
  }

  /** Once a main is chosen, carriers of the other mains wither (owner); plague stays catchable. */
  private witherOtherMains(main: MutationKind): void {
    for (const e of this.enemies) {
      if (e.kind !== 'carrier' || e.dying || e.antidote || !e.mutation) continue;
      const k = e.mutation.kind;
      if (!isMainKind(k) || k === main || (k === 'plague' && main !== 'plague')) continue;
      e.dying = true;
      e.deathTime = 0;
      this.events.push({ type: 'wither', x: e.x, y: e.y });
    }
  }

  /** Clear everything the final hybrid keeps (a new final, a cleared DNA). */
  private resetFinalState(): void {
    this.abilityCooldown = 0;
    this.lunge = null;
    this.bastionClosed = false;
    this.plant = null;
    this.mirrorPivot = null;
    this.mirrorFlip = false;
    this.leviathan = null;
    this.engulf = 0;
    for (const cell of this.cells) cell.ride = null;
  }

  /** The final hybrid just formed (or changed): set up its state. */
  private startFinal(kind: FinalKind | null): void {
    this.resetFinalState();
    this.activeFinal = kind;
    const m = this.main;
    if (kind === 'mirror') this.mirrorPivot = { x: m.x, y: m.y };
    if (kind === 'leviathan') {
      // Owner: no more duplicating; one massive blob. Every duplicate fuses into you now.
      let n = 0;
      for (const cell of this.cells) {
        if (cell.isMain || cell.state === 'dying') continue;
        cell.state = 'dying';
        cell.deathTime = 0;
        n++;
      }
      this.leviathan = { mass: Math.min(this.config.leviathanMassMax, 2 + 0.06 * n) };
      this.events.push({ type: 'ability', final: 'leviathan', x: m.x, y: m.y });
    }
  }

  /** Lose mass to a bite (Leviathan); false when there is no mass left to lose, so the hit costs the meter. */
  private leviathanBite(e: Enemy): boolean {
    const L = this.leviathan;
    if (!L || L.mass <= 1) return false;
    const c = this.config;
    if (this.power.main.thorns > 0 && this.rng() < this.power.main.thorns) {
      e.backoff = c.hurtGrace;
      e.pulse = 1;
      this.events.push({ type: 'thorns', x: e.x, y: e.y });
      return true;
    }
    const loss = c.leviathanBite * (this.dna.final?.main === 'shell' ? 0.5 : 1) * Math.max(0.4, e.radius / Math.max(1, this.main.radius) * 2);
    L.mass = Math.max(1, L.mass - loss);
    e.backoff = 1.5;
    e.pulse = 1;
    this.events.push({ type: 'hurt', x: this.main.x, y: this.main.y });
    return true;
  }

  /** A hit on the main cell: the Leviathan loses mass, anyone else part of the meter. */
  private hurtMain(e: Enemy | null): void {
    if (e && this.leviathanBite(e)) return;
    this.extraEaten = Math.floor(this.extraEaten * (1 - this.mainHurtLoss()));
  }

  /** Where a duplicate goes under the final hybrid's formation, or null for the usual place. */
  private finalSlot(cell: Cell, main: MainInput): { x: number; y: number; carry: boolean } | null {
    const kind = this.activeFinal;
    if (!kind) return null;
    const r = this.main.radius;
    const n = Math.max(1, this.followerCount);
    const i = cell.slot;
    if (this.lunge) {
      const a = i * GOLDEN_ANGLE;
      const d = r * 0.6 * Math.sqrt(i + 1);
      return { x: this.lunge.x + Math.cos(a) * d, y: this.lunge.y + Math.sin(a) * d, carry: false };
    }
    if (kind === 'spear') {
      // A wedge ahead of you: rows of 1, 2, 3 ... pointing where you go.
      const k = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2);
      const j = i - (k * (k + 1)) / 2;
      const gap = r * 1.05;
      const tip = r * (2.2 + 0.35 * Math.sqrt(n));
      const along = tip - k * gap * 0.9;
      const across = (j - k / 2) * gap;
      const ux = Math.cos(main.heading);
      const uy = Math.sin(main.heading);
      return { x: main.x + ux * along - uy * across, y: main.y + uy * along + ux * across, carry: true };
    }
    if (kind === 'bastion') {
      const ring = this.bastionRadius();
      const a = (i / n) * Math.PI * 2 + this.time * (this.bastionClosed ? 0.1 : 0.35);
      return { x: main.x + Math.cos(a) * ring, y: main.y + Math.sin(a) * ring, carry: true };
    }
    if (kind === 'garden' && this.plant) {
      const a = i * GOLDEN_ANGLE + this.time * 0.08;
      const d = r * 0.9 * Math.sqrt(i + 1);
      return { x: this.plant.x + Math.cos(a) * d, y: this.plant.y + Math.sin(a) * d, carry: false };
    }
    if (kind === 'mirror' && this.mirrorPivot && (i % 2 === 1) !== this.mirrorFlip) {
      // Half the group is your mirror image across a point that trails behind you.
      const p = this.slotPosition(cell, main);
      return { x: 2 * this.mirrorPivot.x - p.x, y: 2 * this.mirrorPivot.y - p.y, carry: false };
    }
    if (kind === 'blight' && cell.ride && !cell.ride.dying) {
      const e = cell.ride;
      const a = cell.orbitAngle;
      return { x: e.x + Math.cos(a) * e.radius * 0.9, y: e.y + Math.sin(a) * e.radius * 0.9, carry: false };
    }
    return null;
  }

  /** The Bastion's ring: open around you, or closed tight. */
  bastionRadius(): number {
    const r = this.main.radius;
    const n = Math.max(1, this.followerCount);
    return this.bastionClosed ? Math.max(r * 1.5, (n * r * 0.75) / (Math.PI * 2)) : Math.max(r * 2.6, (n * r * 1.1) / (Math.PI * 2));
  }

  /** The final hybrid's ability and its steady behaviour, every step. */
  private stepFinal(dt: number, followers: Cell[]): void {
    const c = this.config;
    const kind = this.activeFinal;
    const down = this.abilityDown && this.phase === 'playing';
    const press = down && !this.abilityWas;
    this.abilityWas = down;
    this.abilityCooldown = Math.max(0, this.abilityCooldown - dt);
    if (!kind) return;
    const m = this.main;
    const s = this.scale;
    const ready = press && this.abilityCooldown <= 0;
    const fire = (cool: number): void => {
      this.abilityCooldown = cool;
      this.events.push({ type: 'ability', final: kind, x: this.aimX, y: this.aimY });
    };
    switch (kind) {
      case 'spear': {
        if (ready && followers.length > 0) {
          // Lunge: aim at least a fair way out, toward the pointer.
          const dx = this.aimX - m.x;
          const dy = this.aimY - m.y;
          const d = Math.hypot(dx, dy) || 1;
          const reach = Math.max(d, c.spearReach * s * 0.5);
          this.lunge = { x: m.x + (dx / d) * Math.min(reach, c.spearReach * s), y: m.y + (dy / d) * Math.min(reach, c.spearReach * s), t: c.spearTime };
          fire(c.spearCooldown);
        }
        if (this.lunge && (this.lunge.t -= dt) <= 0) this.lunge = null;
        break;
      }
      case 'bastion': {
        const closed = down && followers.length > 0;
        if (closed && !this.bastionClosed) this.events.push({ type: 'ability', final: kind, x: m.x, y: m.y });
        this.bastionClosed = closed;
        if (closed) {
          // Nothing gets through: hunters, minions and shards are pushed out of the ring.
          const ring = this.bastionRadius() + m.radius * 0.6;
          for (const e of this.enemies) {
            if (e.dying || isSiege(e) || e.kind === 'boss' || e.kind === 'prey') continue;
            const dx = e.x - m.x;
            const dy = e.y - m.y;
            const d = Math.hypot(dx, dy) || 1e-6;
            if (d < ring + e.radius) {
              e.x = m.x + (dx / d) * (ring + e.radius);
              e.y = m.y + (dy / d) * (ring + e.radius);
              e.backoff = Math.max(e.backoff, 0.8);
            }
          }
          this.mainGrace = Math.max(this.mainGrace, 0.1);
        }
        break;
      }
      case 'garden': {
        if (ready) {
          this.plant = this.plant ? null : { x: this.aimX, y: this.aimY };
          fire(0.6);
        }
        const P = this.plant;
        if (P) {
          // Planted: they feed and heal where they are.
          for (const cell of followers) {
            if (Math.hypot(cell.x - P.x, cell.y - P.y) > c.gardenRange * s) continue;
            cell.hunger = Math.max(0, cell.hunger - c.gardenFeed * dt);
            if (isToxic(cell.mutation)) {
              cell.cure += c.gardenCure * dt;
              if (cell.cure >= 1) this.cure(cell);
            }
          }
        }
        break;
      }
      case 'leviathan': {
        const L = this.leviathan;
        if (!L) break;
        if (ready) {
          this.engulf = c.engulfTime;
          fire(c.engulfCooldown);
        }
        // No duplicates (owner): anything born or gained fuses into the body as mass.
        for (const cell of followers) {
          cell.state = 'dying';
          cell.deathTime = 0;
          L.mass = Math.min(c.leviathanMassMax, L.mass + 0.1);
        }
        L.mass = Math.max(1, L.mass - c.leviathanDrain * (this.dna.final?.main === 'cleanser' ? 0.5 : 1) * dt);
        if (this.engulf > 0) {
          this.engulf -= dt;
          // A wide mouth: everything near is drawn in.
          const reach = m.radius * 3;
          for (const e of this.enemies) {
            if (e.dying || e.kind === 'boss' || isSiege(e)) continue;
            const dx = m.x - e.x;
            const dy = m.y - e.y;
            const d = Math.hypot(dx, dy) || 1e-6;
            if (d > reach) continue;
            const pull = c.engulfPull * s * dt;
            e.x += (dx / d) * Math.min(d, pull);
            e.y += (dy / d) * Math.min(d, pull);
          }
        }
        break;
      }
      case 'mirror': {
        const P = this.mirrorPivot ?? (this.mirrorPivot = { x: m.x, y: m.y });
        const k = 1 - Math.exp(-c.mirrorFollow * dt);
        P.x += (m.x - P.x) * k;
        P.y += (m.y - P.y) * k;
        const lag = Math.hypot(m.x - P.x, m.y - P.y);
        const max = c.mirrorMaxLag * s;
        if (lag > max) {
          P.x = m.x + ((P.x - m.x) * max) / lag;
          P.y = m.y + ((P.y - m.y) * max) / lag;
        }
        if (ready) {
          // Swap: you jump to your mirror image, and the two halves trade places.
          const to = { x: 2 * P.x - m.x, y: 2 * P.y - m.y };
          this.mirrorFlip = !this.mirrorFlip;
          this.events.push({ type: 'teleport', x: to.x, y: to.y, fromX: m.x, fromY: m.y });
          fire(c.mirrorCooldown);
        }
        break;
      }
      case 'pandemic': {
        if (ready) {
          // Outbreak: every plague duplicate bursts; enemies near a burst catch it.
          const range = c.outbreakRange * s;
          let burst = 0;
          for (const cell of followers) {
            if (cell.mutation?.kind !== 'plague') continue;
            for (const e of this.enemies) {
              if (e.dying || e.kind === 'boss' || isSiege(e) || e.plagued > 0) continue;
              if (Math.hypot(e.x - cell.x, e.y - cell.y) <= range + e.radius) e.plagued = c.outbreakTime;
            }
            this.kill(cell, 'wither', 'other');
            burst++;
          }
          if (burst > 0) fire(c.outbreakCooldown);
        }
        break;
      }
      case 'blight': {
        // Riders: each duplicate latches onto a nearby enemy and steers it toward you.
        for (const e of this.enemies) e.riders = 0;
        for (const cell of followers) if (cell.ride && !cell.ride.dying) cell.ride.riders++;
        for (const cell of followers) {
          if (cell.ride && cell.ride.dying) cell.ride = null;
          if (cell.ride) {
            cell.hunger = Math.max(0, cell.hunger - c.blightFeed * dt);
            continue;
          }
          cell.hunger = Math.min(1, cell.hunger + c.blightStarve * dt);
          if (cell.state !== 'follow') continue;
          let best: Enemy | null = null;
          let bestD = c.blightReach * s;
          for (const e of this.enemies) {
            if (e.dying || (e.kind !== 'prey' && e.kind !== 'hunter') || e.riders >= 2 || e.minion) continue;
            const d = Math.hypot(e.x - cell.x, e.y - cell.y);
            if (d < bestD) {
              bestD = d;
              best = e;
            }
          }
          if (best) {
            cell.ride = best;
            best.riders++;
          }
        }
        for (const e of this.enemies) {
          if (e.riders <= 0 || e.dying) continue;
          const dx = m.x - e.x;
          const dy = m.y - e.y;
          const d = Math.hypot(dx, dy) || 1e-6;
          if (d < m.radius * 4) continue;
          e.x += (dx / d) * c.blightSteer * s * dt;
          e.y += (dy / d) * c.blightSteer * s * dt;
          e.vx *= Math.exp(-2 * dt);
          e.vy *= Math.exp(-2 * dt);
        }
        if (ready) {
          // Harvest: every ridden enemy bursts into new duplicates and feeds the meter.
          let n = 0;
          for (const e of this.enemies) {
            if (e.riders <= 0 || e.dying) continue;
            e.dying = true;
            e.deathTime = 0;
            n++;
            this.extraEaten += this.meterGain(Math.max(1, Math.round((c.hunterValue * e.units) / c.baseRadius)));
            if (this.aliveCount < this.cellCap) {
              const born = this.spawnExtra(e.x, e.y);
              born.pulse = 1.4;
            }
            this.events.push({ type: 'eatEnemy', x: e.x, y: e.y, value: 1 });
          }
          for (const cell of followers) cell.ride = null;
          if (n > 0) fire(c.harvestCooldown);
        }
        break;
      }
    }
    // Infected enemies are stepped in stepInfected (gameplay update: Infected is a state).
  }

  /** An infected duplicate is cured (back to what it was before). */
  private cure(cell: Cell): void {
    cell.mutation = cell.before;
    this.fxVersion++;
    cell.before = null;
    cell.toxicLife = 0;
    cell.cure = 0;
    cell.pulse = 1.2;
    this.events.push({ type: 'cured', x: cell.x, y: cell.y });
  }

  /** Hyper-mutation duplicates near a point with this ability. */
  private near(ability: HyperAbility, x: number, y: number, range: number, list: Cell[] = this.cells): Cell | null {
    for (const h of list) {
      if (h.isMain || h.state === 'dying' || h.mutation?.ability !== ability) continue;
      const reach = ability === 'filter' || ability === 'dawn' ? range * (this.hyperConfig(h).hyperAura / this.config.hyperAura) : range; // a levelled aura reaches further
      if (Math.hypot(h.x - x, h.y - y) <= reach) return h;
    }
    return null;
  }

  /** Every hyper-mutation ability that acts each step (entry 116; proposals). */
  private stepHypers(dt: number, followers: Cell[], hungerRate: number): void {
    const c = this.config;
    const s = this.scale;
    const auraR = c.hyperAura * s;
    const hypers = followers.filter((x) => x.mutation?.ability && x.state !== 'dying');
    this.pearls = [];
    this.pearlReach = this.config.pearlLure;
    this.nets = [];
    this.wisps = [];
    this.stepWhirls(dt);
    this.stepInfected(dt, hypers);
    if (hypers.length === 0 && this.decoys.length === 0 && this.burrs.length === 0 && this.baits.length === 0) return;
    for (const h of hypers) {
      const c = this.hyperConfig(h); // its level's boosts
      const auraR = c.hyperAura * s;
      h.abilityTime = Math.max(0, h.abilityTime - dt);
      h.walled = Math.max(0, h.walled - dt);
      const ab = h.mutation?.ability;
      switch (ab) {
        case 'quills': {
          // Quils (owner 2026-12-05): automatic while any enemy is near; shrinks what it hits, kills it
          // outright once small enough.
          if (h.abilityTime <= 0) {
            let target: Enemy | null = null;
            let bestD = c.quillRange * h.radius;
            for (const e of this.enemies) {
              if (e.dying || (e.kind !== 'prey' && e.kind !== 'hunter') || e.minion) continue;
              // Held enemies come first (gameplay update: Held is a state Quils punishes).
              const d = Math.hypot(e.x - h.x, e.y - h.y) * (e.held > 0 || e.exposed > 0 ? 0.5 : 1);
              if (d < bestD) {
                bestD = d;
                target = e;
              }
            }
            if (target) {
              const k = 1 - c.quillShrink * (target.held > 0 ? 2 : 1) * (target.exposed > 0 ? c.exposedDamage : 1);
              target.units *= k;
              target.home *= k;
              target.radius *= k;
              if (target.radius < h.radius * c.quillKillBelow) {
                target.dying = true;
                target.deathTime = 0;
                this.creditKill(h);
              }
              h.abilityTime = c.quillCooldown;
              this.events.push({ type: 'hyper', ability: 'quills', x: h.x, y: h.y, tx: target.x, ty: target.y, r: h.radius });
            }
          }
          break;
        }
        case 'wall': {
          if (h.walled <= 0 && h.abilityTime <= 0) {
            const threat = this.enemies.some((e) => !e.dying && (e.kind === 'hunter' || e.minion) && Math.hypot(e.x - h.x, e.y - h.y) < c.wallSense * s);
            if (threat) {
              h.walled = c.wallTime;
              h.frozen = c.wallTime;
              h.abilityTime = c.wallCooldown;
              this.events.push({ type: 'hyper', ability: 'wall', x: h.x, y: h.y });
            }
          }
          if (h.walled > 0) {
            const R = h.radius * 2.6;
            for (const e of this.enemies) {
              if (e.dying || (e.kind !== 'hunter' && !e.minion)) continue;
              const dx = e.x - h.x;
              const dy = e.y - h.y;
              const d = Math.hypot(dx, dy) || 1e-6;
              if (d < R + e.radius) {
                e.x = h.x + (dx / d) * (R + e.radius);
                e.y = h.y + (dy / d) * (R + e.radius);
              }
            }
          }
          break;
        }
        case 'sanctuary':
          for (const o of followers) if (isToxic(o.mutation) && Math.hypot(o.x - h.x, o.y - h.y) <= auraR) o.toxicLife += dt; // its life does not run down
          break;
        case 'dawn':
          // Halo (owner 2026-12-05): draws toxic enemies in, then converts what it catches into a duplicate.
          for (const e of this.enemies) {
            if (e.dying || e.kind !== 'toxic') continue;
            const dx = h.x - e.x;
            const dy = h.y - e.y;
            const d = Math.hypot(dx, dy);
            if (d >= auraR) continue;
            if (d <= e.radius + h.radius) {
              e.dying = true;
              e.deathTime = 0;
              if (this.aliveCount < this.cellCap) this.spawnExtra(e.x, e.y).pulse = 1.4;
              this.events.push({ type: 'hyper', ability: 'dawn', x: e.x, y: e.y });
            } else {
              const step = Math.min(d, c.haloPull * s * dt);
              e.x += (dx / d) * step;
              e.y += (dy / d) * step;
            }
          }
          break;
        case 'lance':
          // Lancet (owner 2026-12-08): a toxic enemy (or a toxic minion) it touches dies at once.
          for (const e of this.enemies) {
            if (e.dying || (e.kind !== 'toxic' && !e.venom)) continue;
            if (Math.hypot(e.x - h.x, e.y - h.y) <= e.radius + h.radius * c.lanceReach) {
              e.dying = true;
              e.deathTime = 0;
              this.creditKill(h);
              this.events.push({ type: 'hyper', ability: 'lance', x: e.x, y: e.y });
            }
          }
          break;
        case 'vaccine': {
          // Vaccine (part two, proposal): a toxic enemy near it makes the duplicates around it immune for a while.
          if (h.abilityTime > 0) break;
          if (!this.enemies.some((e) => !e.dying && (e.kind === 'toxic' || e.venom) && Math.hypot(e.x - h.x, e.y - h.y) <= auraR)) break;
          for (const o of followers) if (Math.hypot(o.x - h.x, o.y - h.y) <= auraR && !isToxic(o.mutation)) o.resistTime = Math.max(o.resistTime, c.vaccineTime);
          h.abilityTime = c.vaccineCooldown;
          this.events.push({ type: 'hyper', ability: 'vaccine', x: h.x, y: h.y });
          break;
        }
        case 'serum': {
          // Serum (part two, proposal): every so often the group shrugs off one infection.
          if (h.abilityTime > 0) break;
          const sick = followers.find((o) => isToxic(o.mutation) && o.state !== 'dying');
          if (!sick) break;
          this.cure(sick);
          h.abilityTime = c.serumCooldown;
          this.events.push({ type: 'hyper', ability: 'serum', x: sick.x, y: sick.y });
          break;
        }
        case 'beacon': {
          // Beacon (part two, proposal): toxic enemies near it are drawn to one spot beyond it, away from you.
          const m = this.main;
          const ax = h.x - m.x;
          const ay = h.y - m.y;
          const ad = Math.hypot(ax, ay) || 1;
          const px = h.x + (ax / ad) * c.beaconOffset * s;
          const py = h.y + (ay / ad) * c.beaconOffset * s;
          for (const e of this.enemies) {
            if (e.dying || (e.kind !== 'toxic' && !e.venom)) continue;
            if (Math.hypot(e.x - h.x, e.y - h.y) > c.beaconRange * s) continue;
            const dx = px - e.x;
            const dy = py - e.y;
            const d = Math.hypot(dx, dy);
            if (d < e.radius) continue;
            const step = Math.min(d - e.radius, c.beaconPull * s * dt);
            e.x += (dx / d) * step;
            e.y += (dy / d) * step;
          }
          break;
        }
        case 'phage':
          // Phage (part two, proposal): drains toxic enemies it touches to death, feeding the group.
          for (const e of this.enemies) {
            if (e.dying || (e.kind !== 'toxic' && !e.venom)) continue;
            if (Math.hypot(e.x - h.x, e.y - h.y) <= e.radius + h.radius * 1.2) this.drainEnemy(e, c.phageDrain, c.phageFeed, dt);
          }
          break;
        case 'inoculum': {
          // Inoculum (part two, proposal): a spore puff cures an infected duplicate near it and withers a toxic enemy.
          if (h.abilityTime > 0) break;
          const sick = followers.find((o) => isToxic(o.mutation) && o.state !== 'dying' && Math.hypot(o.x - h.x, o.y - h.y) <= auraR);
          let foe: Enemy | null = null;
          for (const e of this.enemies) {
            if (e.dying || (e.kind !== 'toxic' && !e.venom)) continue;
            if (Math.hypot(e.x - h.x, e.y - h.y) <= auraR) {
              foe = e;
              break;
            }
          }
          if (!sick && !foe) break;
          if (sick) this.cure(sick);
          if (foe) {
            const k = 1 - c.inoculumShrink;
            foe.units *= k;
            foe.home *= k;
            foe.radius *= k;
            if (foe.radius < c.clingKillBelow * s) {
              foe.dying = true;
              foe.deathTime = 0;
            }
          }
          h.abilityTime = c.inoculumCooldown;
          this.events.push({ type: 'hyper', ability: 'inoculum', x: h.x, y: h.y });
          break;
        }
        // Support pairs (owner 2026-12-08: small abilities; each one a proposal).
        case 'whirl': {
          // Siren: a slow whirlpool among nearby enemies drags them into a clump.
          if (h.abilityTime > 0) break;
          const near = this.enemies.filter((e) => !e.dying && e.kind !== 'boss' && !isSiege(e) && Math.hypot(e.x - h.x, e.y - h.y) <= c.sirenSense * s);
          if (near.length < 2) break;
          let x = 0;
          let y = 0;
          for (const e of near) {
            x += e.x / near.length;
            y += e.y / near.length;
          }
          this.whirls.push({ x, y, t: c.whirlTime });
          h.abilityTime = c.sirenCooldown;
          this.events.push({ type: 'hyper', ability: 'whirl', x, y });
          break;
        }
        case 'lure':
          // Firefly: glowing spores that lure enemies to where they land (eaten, they are just gone).
          if (h.abilityTime <= 0 && this.enemies.some((e) => !e.dying && e.kind === 'hunter' && !e.minion && Math.hypot(e.x - h.x, e.y - h.y) < c.baitSense * s)) {
            const m = this.main;
            const away = Math.atan2(h.y - m.y, h.x - m.x);
            for (let i = 0; i < c.fireflyCount; i++) {
              const a = away + (this.rng() - 0.5) * 1.6;
              const v = c.baitSpeed * s * (0.7 + 0.3 * this.rng());
              this.baits.push({ x: h.x, y: h.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: c.baitTime, convert: false, lure: true });
            }
            h.abilityTime = c.fireflyCooldown;
            this.events.push({ type: 'hyper', ability: 'lure', x: h.x, y: h.y });
          }
          break;
        case 'wisp':
          // Wisp: its lights find bleeding enemies in reach and drain them.
          for (const e of this.enemies) {
            if (e.dying || e.bleed <= 0 || Math.hypot(e.x - h.x, e.y - h.y) > c.wispRange * s) continue;
            this.drainEnemy(e, c.wispDrain, c.wispFeed, dt);
            this.wisps.push({ x1: h.x, y1: h.y, x2: e.x, y2: e.y });
          }
          break;
        case 'net':
          // Weaver: a net from it to each duplicate linked to it; an enemy crossing a strand is held.
          for (const o of followers) {
            if (o === h || !this.tethered.has(o) || Math.hypot(o.x - h.x, o.y - h.y) > auraR) continue;
            this.nets.push({ x1: h.x, y1: h.y, x2: o.x, y2: o.y });
            for (const e of this.enemies) {
              if (e.dying || e.kind === 'boss' || isSiege(e) || e.held > 0 || e.netCool > 0) continue;
              if (segDist(e.x, e.y, h.x, h.y, o.x, o.y) > e.radius) continue;
              e.held = c.netHold;
              e.netCool = c.netHold + c.netCooldown;
              this.events.push({ type: 'hyper', ability: 'net', x: e.x, y: e.y });
            }
          }
          break;
        case 'strangle':
          // Strangler: held enemies near it are drained; what it touches is held for a moment.
          for (const e of this.enemies) {
            if (e.dying || e.kind === 'boss' || isSiege(e)) continue;
            const d = Math.hypot(e.x - h.x, e.y - h.y);
            if (e.held > 0 && d <= auraR) this.drainEnemy(e, c.strangleDrain, c.strangleFeed, dt);
            else if (h.abilityTime <= 0 && d <= e.radius + h.radius * 1.2) {
              e.held = c.strangleHold;
              h.abilityTime = c.strangleCooldown;
              this.events.push({ type: 'hyper', ability: 'strangle', x: e.x, y: e.y });
            }
          }
          break;
        case 'ride':
          // Lamprey: rides a bleeding enemy, draining it.
          this.cling(h, c.rideDrain, c.rideFeed, dt, false, (e) => e.bleed > 0);
          break;
        case 'tick':
          // Tick: each enemy that dies near it sends a tick to the nearest other enemy, which bleeds.
          for (const e of this.enemies) {
            if (!e.dying || e.ticked || Math.hypot(e.x - h.x, e.y - h.y) > auraR) continue;
            e.ticked = true;
            let next: Enemy | null = null;
            let bestD = c.tickJump * s;
            for (const o of this.enemies) {
              if (o === e || o.dying || o.kind === 'boss' || isSiege(o)) continue;
              const d = Math.hypot(o.x - e.x, o.y - e.y);
              if (d < bestD) {
                bestD = d;
                next = o;
              }
            }
            if (!next) continue;
            next.bleed = c.bleedTime;
            this.events.push({ type: 'hyper', ability: 'quills', x: e.x, y: e.y, tx: next.x, ty: next.y, r: next.radius });
          }
          break;
        case 'puff': {
          // Puffball: a spore cloud bursts on a clump of enemies near it.
          if (h.abilityTime > 0) break;
          const near = this.enemies.filter((e) => !e.dying && e.kind !== 'boss' && !isSiege(e) && Math.hypot(e.x - h.x, e.y - h.y) <= c.puffSense * s);
          const core = near.find((e) => e.gathered || near.filter((o) => Math.hypot(o.x - e.x, o.y - e.y) <= c.puffClumpRange * s).length >= c.puffClump);
          if (!core) break;
          const k = 1 - c.puffShrink;
          for (const e of near) {
            if (Math.hypot(e.x - core.x, e.y - core.y) > c.puffBurst * s) continue;
            e.units *= k;
            e.home *= k;
            e.radius *= k;
            if (e.radius < c.clingKillBelow * s) {
              e.dying = true;
              e.deathTime = 0;
            }
          }
          h.abilityTime = c.puffCooldown;
          this.events.push({ type: 'hyper', ability: 'puff', x: core.x, y: core.y });
          break;
        }
        case 'decoy':
          if (h.abilityTime <= 0 && this.enemies.some((e) => !e.dying && e.kind === 'hunter' && Math.hypot(e.x - h.x, e.y - h.y) < c.hunterSight * s)) {
            this.decoys.push({ x: h.x, y: h.y, t: c.decoyTime });
            h.abilityTime = c.decoyCooldown;
            this.events.push({ type: 'hyper', ability: 'decoy', x: h.x, y: h.y });
          }
          break;
        case 'cling':
          // Harpoon (owner 2026-12-07): clings to an enemy and lowers its size.
          this.cling(h, c.clingShrink, 0, dt, true);
          break;
        case 'latch':
          // Happy Parasite (owner 2026-12-07): latches onto enemies instead of the group, draining them.
          this.cling(h, c.latchDrain, c.latchFeed, dt);
          break;
        case 'bleed':
          for (const e of this.enemies) {
            if (e.dying || e.kind === 'boss' || isSiege(e)) continue;
            if (Math.hypot(e.x - h.x, e.y - h.y) <= e.radius + h.radius * 1.1) e.bleed = c.bleedTime;
          }
          break;
        case 'hoard':
          // Pearl (owner 2026-12-07): hunters are drawn to it instead of the others, and bounce off.
          this.pearls.push(h);
          this.pearlReach = Math.max(this.pearlReach, c.pearlLure);
          break;
        case 'reef':
          // Coral (owner 2026-12-07): duplicates near it share its armour (a shell's spare life, charging).
          for (const o of followers) {
            if (o === h || Math.hypot(o.x - h.x, o.y - h.y) > auraR) continue;
            o.lifeCharge = Math.min(1, o.lifeCharge + (KIND_EFFECTS.shell.extraLife ?? 0) * c.reefRate * dt);
          }
          break;
        case 'clamp': {
          // Clam (owner 2026-12-07): clamps a hunter that touches it and feeds on it while it is held.
          const held = h.towing;
          if (held && !held.dying && held.held > 0) {
            this.drainEnemy(held, c.clampDrain, c.clampFeed, dt);
            break;
          }
          h.towing = null;
          if (h.abilityTime > 0) break;
          for (const e of this.enemies) {
            if (e.dying || e.kind !== 'hunter' || e.held > 0) continue;
            if (Math.hypot(e.x - h.x, e.y - h.y) <= e.radius + h.radius * 1.2) {
              e.held = c.clampTime;
              e.exposed = c.clampTime + c.exposedTime;
              h.towing = e;
              h.abilityTime = c.clampCooldown;
              this.events.push({ type: 'hyper', ability: 'clamp', x: h.x, y: h.y });
              break;
            }
          }
          break;
        }
        case 'baitPoison':
        case 'baitConvert':
          // Cocoon and Seedbed (owner 2026-12-07): launch spores that lure enemies; eaten, they kill it or make it yours.
          if (h.abilityTime <= 0 && this.enemies.some((e) => !e.dying && (e.kind === 'prey' || e.kind === 'hunter') && !e.minion && Math.hypot(e.x - h.x, e.y - h.y) < c.baitSense * s)) {
            for (let i = 0; i < c.baitCount; i++) {
              const a = this.rng() * Math.PI * 2;
              const v = c.baitSpeed * s * (0.6 + 0.4 * this.rng());
              this.baits.push({ x: h.x, y: h.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: c.baitTime, convert: ab === 'baitConvert' });
            }
            h.abilityTime = c.baitCooldown;
            this.events.push({ type: 'hyper', ability: ab, x: h.x, y: h.y });
          }
          break;
        case 'rabid':
          // Rabid (owner 2026-12-07): now and then it attacks a duplicate with a healthy mutation.
          if (h.abilityTime <= 0) {
            h.abilityTime = c.rabidCooldown * (0.7 + 0.6 * this.rng());
            const victim = followers.find((o) => o !== h && o.mutation && !o.mutation.toxic && Math.hypot(o.x - h.x, o.y - h.y) <= auraR);
            if (victim && !this.useExtraLife(victim)) {
              victim.state = 'dying';
              victim.deathTime = 0;
              this.creditKill(h);
              this.events.push({ type: 'hyper', ability: 'rabid', x: victim.x, y: victim.y });
              this.onDeath(victim, 'toxic');
            }
          }
          break;
        case 'ravage': {
          // Ravager (owner 2026-12-07): attaches to the main cell (the birth withering is in divide).
          const m = this.main;
          const a = (h.id * 2.399) % (Math.PI * 2);
          h.x = m.x + Math.cos(a) * (m.radius + h.radius * 0.6);
          h.y = m.y + Math.sin(a) * (m.radius + h.radius * 0.6);
          h.vx = m.vx;
          h.vy = m.vy;
          break;
        }
        case 'mend': {
          // Mender (owner 2026-12-05): nearby duplicates share what they've eaten, hunger evening out between them.
          const near = followers.filter((o) => Math.hypot(o.x - h.x, o.y - h.y) <= auraR);
          if (near.length > 1) {
            const avg = near.reduce((a, o) => a + o.hunger, 0) / near.length;
            const rate = 1 - Math.exp(-c.mendRate * dt);
            for (const o of near) o.hunger += (avg - o.hunger) * rate;
          }
          break;
        }
      }
    }
    // Decoys: hunters chase them while they last (moveEnemy).
    for (const d of this.decoys) d.t -= dt;
    this.decoys = this.decoys.filter((d) => d.t > 0);
    // Burrs kill small enemies that touch them.
    for (const b of this.burrs) {
      b.t -= dt;
      for (const e of this.enemies) {
        if (e.dying || (e.kind !== 'prey' && e.kind !== 'hunter') || e.minion) continue;
        if (e.radius < b.r * 2.2 && Math.hypot(e.x - b.x, e.y - b.y) <= e.radius + b.r * 0.6) {
          e.dying = true;
          e.deathTime = 0;
          b.t = 0;
          this.events.push({ type: 'thorns', x: e.x, y: e.y });
          break;
        }
      }
    }
    this.burrs = this.burrs.filter((b) => b.t > 0);
    // Bleeding enemies shrink, and the bleeding feeds the group (Bloodletter, owner 2026-12-07).
    let bleeding = 0;
    for (const e of this.enemies) {
      if (e.bleed <= 0 || e.dying) continue;
      e.bleed -= dt;
      const k = 1 - c.bleedRate * dt;
      e.units *= k;
      e.home *= k;
      bleeding++;
    }
    if (bleeding > 0) this.feedGroup(c.bleedFeed * bleeding * dt);
    this.stepBaits(dt);
  }

  /**
   * Infected (gameplay update, owner 2026-12-08: plague builds only, from Outbreak and Pandemic).
   * Outbreak duplicates infect what they touch; an infected enemy passes it to enemies touching it
   * (twice as fast while an Outbreak lives) and, when its time runs out, dies and comes back as your
   * plague duplicate (as Pandemic's always did).
   */
  private stepInfected(dt: number, hypers: Cell[]): void {
    const c = this.config;
    const s = this.scale;
    const outbreaks = hypers.filter((h) => h.mutation?.ability === 'outbreak');
    const oc = outbreaks.length > 0 ? this.hyperConfig(outbreaks[0]!) : c; // the first Outbreak's level sets the spread
    const open = (e: Enemy) => !e.dying && e.plagued <= 0 && e.kind !== 'boss' && !isSiege(e);
    for (const h of outbreaks) {
      for (const e of this.enemies) {
        if (!open(e) || Math.hypot(e.x - h.x, e.y - h.y) > e.radius + h.radius * 1.1) continue;
        e.plagued = c.outbreakTime;
        this.events.push({ type: 'hyper', ability: 'outbreak', x: e.x, y: e.y });
      }
    }
    const sick = this.enemies.filter((e) => !e.dying && e.plagued > 0);
    if (sick.length === 0) return;
    const chance = oc.infectSpread * (outbreaks.length > 0 ? 2 : 1) * dt;
    for (const e of sick) {
      for (const o of this.enemies) {
        if (o === e || !open(o) || Math.hypot(o.x - e.x, o.y - e.y) > e.radius + o.radius + oc.infectGap * s) continue;
        if (this.rng() < chance) o.plagued = c.outbreakTime;
      }
    }
    for (const e of sick) {
      e.plagued -= dt;
      if (e.plagued > 0) continue;
      e.dying = true;
      e.deathTime = 0;
      if (this.aliveCount < this.cellCap) {
        const born = this.spawnExtra(e.x, e.y);
        this.setMutation(born, mutationOfKind('plague'));
        born.pulse = 1.4;
      }
      this.events.push({ type: 'hatch', x: e.x, y: e.y });
    }
  }

  /** Siren whirlpools pull the enemies in reach toward their centre; the Weaver net's cooldown runs down. */
  private stepWhirls(dt: number): void {
    const c = this.config;
    const s = this.scale;
    for (const e of this.enemies) if (e.netCool > 0) e.netCool -= dt;
    if (this.whirls.length === 0) return;
    for (const w of this.whirls) {
      w.t -= dt;
      for (const e of this.enemies) {
        if (e.dying || e.kind === 'boss' || isSiege(e)) continue;
        const dx = w.x - e.x;
        const dy = w.y - e.y;
        const d = Math.hypot(dx, dy);
        if (d > c.whirlRange * s || d < e.radius * 0.5) continue;
        // A swirl: mostly inward, a little round.
        const step = Math.min(d, c.whirlPull * s * dt);
        e.x += ((dx * 0.85 - dy * 0.5) / d) * step;
        e.y += ((dy * 0.85 + dx * 0.5) / d) * step;
      }
    }
    this.whirls = this.whirls.filter((w) => w.t > 0);
  }

  /** Lower every duplicate's hunger by this much. */
  private feedGroup(amount: number): void {
    for (const o of this.cells) if (!o.isMain && !isDying(o)) o.hunger = Math.max(0, o.hunger - amount);
  }

  /** An enemy being fed on loses a share of its size each second; the group is fed. Killed once small enough. */
  private drainEnemy(e: Enemy, rate: number, feed: number, dt: number): void {
    // Exposed (gameplay update): a cracked shell gives way faster.
    const k = 1 - rate * (e.exposed > 0 ? this.config.exposedDamage : 1) * dt;
    e.units *= k;
    e.home *= k;
    e.radius *= k;
    if (feed > 0) this.feedGroup(feed * dt);
    if (e.radius < this.config.clingKillBelow * this.scale) {
      e.dying = true;
      e.deathTime = 0;
    }
  }

  /** Harpoon and Happy Parasite: chase the nearest prey or hunter in reach, then cling to its rim and drain it. */
  private cling(h: Cell, rate: number, feed: number, dt: number, hold = false, pick?: (e: Enemy) => boolean): void {
    const c = this.config;
    let t = h.towing;
    if (!t || t.dying || (pick && !pick(t)) || Math.hypot(t.x - h.x, t.y - h.y) > c.towReach * this.scale) {
      t = null;
      let bestD = c.towReach * this.scale;
      for (const e of this.enemies) {
        if (e.dying || (e.kind !== 'prey' && e.kind !== 'hunter') || e.minion || (pick && !pick(e))) continue;
        const d = Math.hypot(e.x - h.x, e.y - h.y);
        if (d < bestD) {
          bestD = d;
          t = e;
        }
      }
      h.towing = t;
    }
    if (!t) {
      if (h.target && h.lured) this.rejoin(h, false);
      return;
    }
    const d = Math.hypot(t.x - h.x, t.y - h.y) || 1e-6;
    if (d > t.radius + h.radius * 1.2) {
      // Not touching yet: head for it.
      if (h.state === 'follow') this.startWandering(h);
      h.lured = true;
      h.target = t;
      return;
    }
    // Clinging: stays on its rim and drains it.
    h.x = t.x + ((h.x - t.x) / d) * (t.radius + h.radius * 0.8);
    h.y = t.y + ((h.y - t.y) / d) * (t.radius + h.radius * 0.8);
    h.vx = t.vx;
    h.vy = t.vy;
    // Harpoon (gameplay update): what it clings to is Held, stuck in place, while it clings.
    if (hold) {
      t.held = Math.max(t.held, 0.2);
      t.exposed = c.exposedTime; // Harpoon cracks its shell (Exposed)
    }
    this.drainEnemy(t, rate, feed, dt);
  }

  /** Cocoon and Seedbed spores: they glide out and slow, lure enemies (see lureFor), and act when one eats them. */
  private stepBaits(dt: number): void {
    if (this.baits.length === 0) return;
    const c = this.config;
    const slow = Math.exp(-2 * dt);
    for (const b of this.baits) {
      b.t -= dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= slow;
      b.vy *= slow;
      for (const e of this.enemies) {
        if (e.dying || (e.kind !== 'prey' && e.kind !== 'hunter') || e.minion) continue;
        if (Math.hypot(e.x - b.x, e.y - b.y) > e.radius) continue;
        if (b.lure) {
          // Firefly: only a lure; eaten, it is gone.
          b.t = 0;
          break;
        }
        e.dying = true;
        e.deathTime = 0;
        b.t = 0;
        if (b.convert && this.aliveCount < this.cellCap) {
          this.spawnExtra(e.x, e.y).pulse = 1.4;
          this.events.push({ type: 'hatch', x: e.x, y: e.y });
        } else this.events.push({ type: 'thorns', x: e.x, y: e.y });
        break;
      }
    }
    this.baits = this.baits.filter((b) => b.t > 0);
  }

  /** What draws this enemy instead of its usual target: a Cocoon or Seedbed spore (prey and hunters), or a Pearl (hunters). */
  private lureFor(e: Enemy): { x: number; y: number } | null {
    if (e.minion || (e.kind !== 'prey' && e.kind !== 'hunter')) return null;
    const c = this.config;
    let best: { x: number; y: number } | null = null;
    let bestD = c.baitLure * this.scale;
    for (const b of this.baits) {
      const d = Math.hypot(b.x - e.x, b.y - e.y);
      if (d < bestD) {
        bestD = d;
        best = b;
      }
    }
    if (best || e.kind !== 'hunter') return best;
    bestD = Math.max(c.pearlLure, this.pearlReach) * this.scale;
    for (const p of this.pearls) {
      const d = Math.hypot(p.x - e.x, p.y - e.y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** A hunter's nearest decoy in sight (Angler), if any. */
  private decoyFor(e: Enemy): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestD = this.config.hunterSight * this.scale;
    for (const d of this.decoys) {
      const dd = Math.hypot(d.x - e.x, d.y - e.y);
      if (dd < bestD) {
        bestD = dd;
        best = d;
      }
    }
    return best;
  }

  /** A hyper-mutation duplicate died: a Burr bursts into spiked spores that hatch as spikes duplicates (owner 2026-12-07). */
  private hyperDeath(cell: Cell): void {
    if (cell.mutation?.ability !== 'burrs') return;
    const c = this.hyperConfig(cell);
    const spikes = mutationOfKind('spikes');
    const n = Math.round(c.burrSpores);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + this.rng();
      const x = cell.x + Math.cos(a) * cell.radius * 1.6;
      const y = cell.y + Math.sin(a) * cell.radius * 1.6;
      this.spores.push({ x, y, t: 0, m: spikes });
      this.burrs.push({ x, y, t: c.sporeHatch, r: cell.radius * 0.7 });
    }
    this.events.push({ type: 'spore', x: cell.x, y: cell.y });
  }

  // --- Named mutation behaviours (ORIGIN 0.5) ----------------------------------------------

  /** A duplicate just died: a spore duplicate leaves a spore. */
  private onDeath(cell: Cell, cause: LossCause): void {
    if (cell.isMain) return;
    this.events.push({ type: 'lost', cause });
    if (cell.hybrid === 'bloom') {
      // Bloom: it bursts into infected spores.
      const n = this.config.bloomSpores;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + this.rng();
        const r = cell.radius * 1.4;
        this.blooms.push({ x: cell.x + Math.cos(a) * r, y: cell.y + Math.sin(a) * r, t: 0, kills: 0 });
      }
      this.events.push({ type: 'bloom', x: cell.x, y: cell.y });
    }
    this.hyperDeath(cell);
    // Mycelium (gameplay update, proposal): a linked duplicate that falls near one sprouts spores.
    const auraR = this.config.hyperAura * this.scale;
    if (this.tethered.has(cell) && this.cells.some((x) => x !== cell && x.mutation?.ability === 'sprout' && !isDying(x) && Math.hypot(x.x - cell.x, x.y - cell.y) <= auraR)) {
      const n = this.config.sproutSpores;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + this.rng();
        this.spores.push({ x: cell.x + Math.cos(a) * cell.radius, y: cell.y + Math.sin(a) * cell.radius, t: 0 });
      }
      this.events.push({ type: 'hyper', ability: 'sprout', x: cell.x, y: cell.y });
    }
    const spore = this.effects(cell).spore;
    if (spore <= 0 || (spore < 1 && this.rng() >= spore)) return; // a weak passive is a chance (entry 116)
    this.spores.push({ x: cell.x, y: cell.y, t: 0 });
    this.events.push({ type: 'spore', x: cell.x, y: cell.y });
  }

  /** Spores hatch into a new duplicate after a while; an enemy touching one destroys it. */
  private stepSpores(dt: number): void {
    if (this.spores.length === 0) return;
    const c = this.config;
    const keep: typeof this.spores = [];
    for (const s of this.spores) {
      s.t += dt;
      const hit = this.enemies.some((e) => !e.dying && !isSiege(e) && Math.hypot(e.x - s.x, e.y - s.y) < e.radius + 6 * this.scale);
      if (hit) continue;
      if (s.t >= c.sporeHatch) {
        if (this.aliveCount < this.cellCap) {
          const cell = this.spawnExtra(s.x, s.y);
          if (s.m) this.mutate(cell, s.m);
          cell.pulse = 1.4;
          this.events.push({ type: 'hatch', x: s.x, y: s.y });
        }
        continue;
      }
      keep.push(s);
    }
    this.spores = keep;
  }

  /** Glow draws prey toward it; magnet pulls food toward it. */
  private applyAttractors(dt: number): void {
    const c = this.config;
    const glows: { x: number; y: number; v: number }[] = [];
    const magnets: { x: number; y: number; v: number }[] = [];
    for (const cell of this.cells) {
      if (isDying(cell)) continue; // the main cell too: the final hybrid's glow
      const fx = this.effects(cell);
      if (fx.lure > 0) glows.push({ x: cell.x, y: cell.y, v: fx.lure });
      if (fx.magnet > 0) magnets.push({ x: cell.x, y: cell.y, v: fx.magnet });
      if (fx.repel > 0) this.repelToxic(cell, c.repelRange * fx.repel * this.scale, c.repelSpeed * this.scale * dt);
      if (cell.mutation?.ability === 'mantle') this.repelToxic(cell, this.hyperConfig(cell).mantleRange * this.scale, Infinity);
    }
    const pull = (things: { x: number; y: number }[], from: typeof glows, range: number, speed: number): void => {
      if (from.length === 0) return;
      for (const t of things) {
        let best: (typeof glows)[number] | null = null;
        let bestD = range;
        for (const g of from) {
          const d = Math.hypot(g.x - t.x, g.y - t.y);
          if (d < bestD) {
            bestD = d;
            best = g;
          }
        }
        if (!best || bestD < 1) continue;
        const step = Math.min(bestD, speed * best.v * (1 - (bestD / range) * 0.5) * dt);
        t.x += ((best.x - t.x) / bestD) * step;
        t.y += ((best.y - t.y) / bestD) * step;
      }
    };
    this.glows = glows; // prey steer toward these (moveEnemy)
    pull(this.nutrients, magnets, c.magnetRange * this.scale, c.magnetSpeed * this.scale);
  }

  /**
   * Antibody (owner 2026-12-08): toxic enemies (and the toxic boss's minions) within `range` of the cell's edge
   * are pushed out, `step` units this frame at most, harder the closer they are. Mantle passes an endless step:
   * a barrier they cannot cross.
   */
  private repelToxic(cell: Cell, range: number, step: number): void {
    for (const e of this.enemies) {
      if (e.dying || (e.kind !== 'toxic' && !e.venom)) continue;
      const dx = e.x - cell.x;
      const dy = e.y - cell.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const edge = cell.radius + e.radius + range;
      if (d >= edge) continue;
      const push = Math.min(edge - d, step === Infinity ? Infinity : step * (1 - (d - cell.radius - e.radius) / range));
      if (push <= 0) continue;
      e.x += (dx / d) * push;
      e.y += (dy / d) * push;
    }
  }

  /** A duplicate a thief can take: healthy, not linked by Tendrils, not already stolen or riding. */
  private stealable(p: Cell): boolean {
    return !p.isMain && !isDying(p) && !isToxic(p.mutation) && !p.stolenBy && !p.ride && !this.tethered.has(p);
  }

  /** A mimic coming out from under its food: the food (a real piece) is left behind it, on the far side from its prey. */
  private burstFood(e: Enemy, prey: Cell): void {
    const a = Math.atan2(e.y - prey.y, e.x - prey.x);
    const n = { x: e.x, y: e.y, vx: 0, vy: 0, phase: this.rng() * 6, size: e.baitSize };
    const gap = e.radius + this.nutrientRadius(n) * 1.1;
    n.x = e.x + Math.cos(a) * gap;
    n.y = e.y + Math.sin(a) * gap;
    // Kicked hard backwards as it scrambles out.
    const kick = 650 * this.scale;
    (n as Nutrient).fling = { vx: Math.cos(a) * kick, vy: Math.sin(a) * kick };
    this.nutrients.push(n);
  }

  /** A mimic on the move shoves the food it meets to its far side, so it leaves the food behind it. */
  private plowFood(e: Enemy, dt: number): void {
    const sp = Math.hypot(e.vx, e.vy);
    const bx = sp > 1 ? -e.vx / sp : 0;
    const by = sp > 1 ? -e.vy / sp : 0;
    for (const n of this.nutrients) {
      const dx = n.x - e.x;
      const dy = n.y - e.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const edge = e.radius + this.nutrientRadius(n);
      if (d >= edge) continue;
      // Out of its body, and a little toward its back.
      let ux = dx / d + bx * 0.9;
      let uy = dy / d + by * 0.9;
      const l = Math.hypot(ux, uy) || 1;
      ux /= l;
      uy /= l;
      const step = Math.min(edge - d + 1, 420 * this.scale * dt);
      n.x += ux * step;
      n.y += uy * step;
    }
  }

  /** A thief that has reached a duplicate takes it. Checked with the enemy's contacts, before a duplicate could eat the thief. */
  private thiefGrab(e: Enemy): void {
    for (const p of this.cells) {
      if (!this.stealable(p) || Math.hypot(p.x - e.x, p.y - e.y) > p.radius + e.radius * 1.5) continue;
      e.loot = p;
      p.stolenBy = e;
      e.holdTime = this.config.thiefHold;
      e.pulse = 1;
      this.events.push({ type: 'steal', x: p.x, y: p.y });
      return;
    }
  }

  /** Thieves (gameplay update 2): grab a duplicate on touch and drag it off; it is lost if not freed in time. Killing the thief or linking the duplicate with Tendrils frees it. */
  private stepThieves(dt: number): void {
    const c = this.config;
    const m = this.main;
    for (const p of this.cells) {
      const th = p.stolenBy;
      if (!th) continue;
      const free = (): void => {
        p.stolenBy = null;
        th.loot = null;
      };
      if (isDying(p) || isToxic(p.mutation)) { free(); continue; }
      if (th.dying) {
        free();
        this.events.push({ type: 'rescue', x: p.x, y: p.y });
        continue;
      }
      if (this.tethered.has(p)) {
        // Tendrils: the link holds it, and the thief lets go.
        free();
        th.backoff = 1;
        this.events.push({ type: 'rescue', x: p.x, y: p.y });
        continue;
      }
      th.holdTime -= dt;
      if (th.holdTime <= 0 || !this.enemies.includes(th)) {
        free();
        this.kill(p, 'wither', 'other');
        continue;
      }
      // Dragged along behind the thief, on the side of the main cell.
      const dx = m.x - th.x;
      const dy = m.y - th.y;
      const d = Math.hypot(dx, dy) || 1;
      const gap = p.radius + th.radius * 1.05;
      p.x = th.x + (dx / d) * gap;
      p.y = th.y + (dy / d) * gap;
      p.vx = 0;
      p.vy = 0;
    }
  }

  /** A hyper-mutation's level, 0 to 3 (from the kills its carriers have made). */
  hyperLevel(ability: HyperAbility | undefined): number {
    return ability ? levelFor(this.hyperKills.get(ability) ?? 0, this.config.hyperLevelKills) : 0;
  }

  /** The config as this hyper-mutation duplicate sees it: its level's boosts applied (live over the real config). */
  hyperConfig(cell: Cell): OriginConfig {
    const ab = cell.mutation?.ability;
    const level = this.hyperLevel(ab);
    if (!ab || level === 0) return this.config;
    const key = `${ab}:${level}`;
    let cfg = this.levelConfigs.get(key);
    if (!cfg) {
      cfg = Object.create(this.config) as OriginConfig;
      for (const [k, m] of Object.entries(levelMuls(ab, level))) {
        const name = k as keyof OriginConfig;
        Object.defineProperty(cfg, name, { get: () => (this.config[name] as number) * (m as number) });
      }
      this.levelConfigs.set(key, cfg);
    }
    return cfg;
  }

  /** A kill by a duplicate counts toward its hyper-mutation's level. */
  private creditKill(p: Cell): void {
    const ab = p.mutation?.ability;
    if (!ab || p.isMain || !(ab in HYPER_LEVELS)) return;
    const before = this.hyperLevel(ab);
    this.hyperKills.set(ab, (this.hyperKills.get(ab) ?? 0) + 1);
    const after = this.hyperLevel(ab);
    if (after > before) {
      p.pulse = 1.4;
      this.events.push({ type: 'hyperLevel', ability: ab, level: after, pair: (p.mutation?.pair ?? []).join('+'), x: p.x, y: p.y });
    }
  }

  /** A mimic still passing as food: not sprung and not lit by Glow. The stage draws it as a food bit. */
  mimicHidden(e: Enemy): boolean {
    return e.mimic && !e.sprung && e.lit <= 0 && e.kind === 'hunter' && !e.dying;
  }

  /** The glowing duplicate whose light reaches this prey (nearest), if any. */
  private glowFor(e: Enemy): { x: number; y: number } | null {
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (const g of this.glows) {
      const d = Math.hypot(g.x - e.x, g.y - e.y);
      if (d < this.config.lureRange * g.v * this.scale && d < bestD) {
        bestD = d;
        best = g;
      }
    }
    return best;
  }

  /** Frenzy (owner 2026-12-03): when calm and not linked by tendrils, it leaves to attack the closest thing in range. */
  private frenzyLook(cell: Cell): void {
    const t = cell.target;
    if (t && !t.dying) return;
    cell.target = null;
    if (cell.calmTime > 0 || this.charge > 0 || this.tethered.has(cell) || cell.host) return;
    let best: Enemy | null = null;
    let bestD = this.config.frenzyRange * this.scale;
    for (const e of this.enemies) {
      if (e.dying || e.kind === 'boss') continue;
      if (cell.mutation?.ability === 'picky' && e.radius >= cell.radius * this.hyperConfig(cell).pickyRatio) continue; // Happy Frenzy: only smaller enemies
      const d = Math.hypot(e.x - cell.x, e.y - cell.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    if (!best) return;
    if (cell.state === 'follow') this.startWandering(cell);
    cell.lured = true; // being fed does not bring it back; a click does
    cell.target = best;
  }

  /** Tendrils (owner 2026-12-03): every duplicate within reach of a tendril cell is linked to it. */
  private updateTethers(followers: Cell[]): void {
    this.tethered.clear();
    const reach = this.config.tendrilLink * this.scale;
    if (this.hasHybrid('purifier')) {
      // Purifier: every duplicate close to another is linked.
      const near = followers.filter((x) => x.state === 'follow');
      for (const a of near) {
        if (near.some((b) => b !== a && Math.hypot(b.x - a.x, b.y - a.y) <= reach)) this.tethered.add(a);
      }
      return;
    }
    const links = followers.filter((x) => x.state === 'follow' && this.effects(x).tendril > 0);
    if (links.length === 0) return;
    for (const cell of followers) {
      if (cell.state !== 'follow') continue;
      if (links.some((t) => t === cell || Math.hypot(t.x - cell.x, t.y - cell.y) <= reach)) this.tethered.add(cell);
    }
  }

  /**
   * Hybrid Predator: killable enemies in range draw the nearest free duplicates out (a few at a time);
   * each kills and comes straight back, and every kill feeds all duplicates.
   */
  private stepPredator(followers: Cell[]): void {
    if (this.charge > 0) return;
    const c = this.config;
    const dashing = followers.filter((x) => x.dash);
    if (dashing.length >= c.predatorMax) return;
    const taken = new Set(followers.map((x) => x.target).filter((t) => t));
    const free = followers.filter((x) => x.hybrid === 'predator' && x.state === 'follow' && !x.target);
    if (free.length === 0) return;
    const m = this.main;
    const range = c.predatorRange * this.scale;
    let slots = c.predatorMax - dashing.length;
    for (const e of this.enemies) {
      if (slots <= 0 || free.length === 0) return;
      if (e.dying || taken.has(e) || (e.kind !== 'prey' && e.kind !== 'hunter') || e.shardGroup > 0) continue;
      if (Math.hypot(e.x - m.x, e.y - m.y) > range) continue;
      let best = -1;
      let bestD = Infinity;
      free.forEach((p, i) => {
        if (p.radius < e.radius * this.eatRatioFor(p)) return; // only what it can kill
        const d = Math.hypot(p.x - e.x, p.y - e.y);
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      });
      if (best < 0) continue;
      const p = free.splice(best, 1)[0] as Cell;
      this.startWandering(p);
      p.lured = true;
      p.dash = true;
      p.target = e;
      slots--;
      this.events.push({ type: 'dash', x: p.x, y: p.y });
    }
  }

  /**
   * Hybrid Bloom: infected spores from dying duplicates lure nearby enemies in and kill those that
   * touch them; each kill hatches a new duplicate. A spore lasts bloomLife seconds or bloomKills kills.
   */
  private stepBlooms(dt: number): void {
    if (this.blooms.length === 0) return;
    const c = this.config;
    const range = c.bloomLure * this.scale;
    const keep: typeof this.blooms = [];
    for (const b of this.blooms) {
      b.t += dt;
      for (const e of this.enemies) {
        if (e.dying || e.kind === 'boss' || isSiege(e) || e.shardGroup > 0) continue;
        const d = Math.hypot(b.x - e.x, b.y - e.y);
        if (d <= e.radius + 6 * this.scale) {
          e.dying = true;
          e.deathTime = 0;
          b.kills++;
          this.events.push({ type: 'bloomKill', x: e.x, y: e.y });
          if (this.aliveCount < this.cellCap) {
            const cell = this.spawnExtra(e.x, e.y);
            cell.pulse = 1.4;
            this.events.push({ type: 'hatch', x: e.x, y: e.y });
          }
          if (b.kills >= c.bloomKills) break;
        } else if (d < range) {
          const step = Math.min(d, c.bloomLureSpeed * this.scale * dt);
          e.x += ((b.x - e.x) / d) * step;
          e.y += ((b.y - e.y) / d) * step;
        }
      }
      if (b.t < c.bloomLife && b.kills < c.bloomKills) keep.push(b);
    }
    this.blooms = keep;
  }

  /**
   * Hybrid Symbiote (a parasite, but a buff): one buds onto a duplicate, then each breeds now and then
   * (a new one picks its own host), up to a share of the group. Each on a host makes it less hungry (stacks).
   */
  private stepSymbiotes(followers: Cell[], dt: number): void {
    const c = this.config;
    this.symbioteLoad.clear();
    const syms = followers.filter((x) => x.symbiote);
    const hosts = followers.filter((x) => !x.symbiote && x.mutation?.kind !== 'parasite');
    const pick = (): Cell | null => (hosts.length > 0 ? (hosts[Math.floor(this.rng() * hosts.length)] as Cell) : null);
    const cap = Math.max(1, Math.floor(hosts.length * c.symbioteShare));
    let count = syms.length;
    const bud = (x: number, y: number): void => {
      const host = pick();
      if (!host || count >= cap || this.aliveCount >= this.cellCap) return;
      const child = this.spawnExtra(x, y);
      child.symbiote = true;
      child.host = host;
      child.pulse = 1.2;
      count++;
      this.events.push({ type: 'symbiote', x, y });
    };
    if (syms.length === 0) {
      if (!this.hasHybrid('symbiote') || hosts.length === 0) return;
      this.symbioteTime += dt;
      if (this.symbioteTime >= c.symbioteBreed) {
        this.symbioteTime = 0;
        const h = pick() as Cell;
        bud(h.x, h.y);
      }
      return;
    }
    for (const sy of syms) {
      if (sy.host && (isDying(sy.host) || sy.host.symbiote)) sy.host = null;
      if (!sy.host) sy.host = pick();
      if (!sy.host) continue;
      if (sy.state === 'forage') {
        sy.state = 'follow';
        sy.lured = false;
      }
      this.symbioteLoad.set(sy.host, (this.symbioteLoad.get(sy.host) ?? 0) + 1);
      sy.breedTime += dt;
      if (sy.breedTime >= c.symbioteBreed) {
        sy.breedTime = 0;
        bud(sy.x, sy.y);
      }
    }
  }

  /**
   * Parasites (owner 2026-12-03): tiny; each clings to a healthy duplicate and makes it hungrier
   * (stacking). With no healthy duplicate they wander off, starve fast and die quickly. Now and then
   * one breeds a new parasite, which picks its own host. They do not spread toxicity.
   */
  private stepParasites(followers: Cell[], dt: number): void {
    const c = this.config;
    this.parasiteLoad.clear();
    const parasites = followers.filter((x) => x.mutation?.kind === 'parasite' && x.mutation.toxic); // Happy Parasite latches onto enemies instead
    if (parasites.length === 0) return;
    const healthy = followers.filter((x) => !isToxic(x.mutation) && !x.symbiote);
    const pick = (): Cell | null => (healthy.length > 0 ? (healthy[Math.floor(this.rng() * healthy.length)] as Cell) : null);
    for (const p of parasites) {
      if (p.host && (isDying(p.host) || isToxic(p.host.mutation))) p.host = null;
      if (!p.host) p.host = pick();
      if (p.host) {
        if (p.state === 'forage') {
          p.state = 'follow';
          p.lured = false;
        }
        this.parasiteLoad.set(p.host, (this.parasiteLoad.get(p.host) ?? 0) + 1);
        if (p.mutation?.ability === 'drain') {
          // Hive (owner 2026-12-07): slowly drains its host.
          const drain = this.hyperConfig(p).hiveDrain;
          p.host.hunger = Math.min(1, p.host.hunger + drain * dt);
          p.hunger = Math.max(0, p.hunger - drain * dt);
        }
        p.breedTime += dt;
        if (p.breedTime >= c.parasiteBreed && this.aliveCount < this.cellCap) {
          p.breedTime = 0;
          const child = this.spawnExtra(p.x, p.y);
          this.setMutation(child, p.mutation);
          child.host = pick();
        }
      } else {
        if (p.state === 'follow') {
          this.startWandering(p);
          p.lured = true;
        }
        p.toxicLife = Math.min(p.toxicLife, c.parasiteAloneLife);
      }
    }
  }

  /**
   * Big prey (owner, entry 104): surrounded like a carrier. Duplicates touching it wear it down together
   * and it wears them down (too few and they wither first); when it dies they eat it.
   */
  private bigPreyContacts(e: Enemy, players: Cell[], dt: number): void {
    const c = this.config;
    let n = 0;
    const touching: Cell[] = [];
    for (const p of players) {
      if (p.isMain || p.state === 'dying') continue;
      if (Math.hypot(p.x - e.x, p.y - e.y) > e.radius + p.radius * 0.95) continue;
      n++;
      touching.push(p);
      p.harm += c.carrierHarm * Math.max(0.2, 1 - Math.max(0, this.effects(p).armour)) * dt;
      if (p.harm >= 1 && this.useExtraLife(p)) p.harm = 0;
      if (p.harm >= 1) this.kill(p, 'cellEaten', 'prey');
    }
    e.attackers = n;
    if (n === 0) return;
    if (e.fight <= 0) e.fight = dt;
    e.hp -= n * c.carrierDamage * dt;
    e.pulse = Math.max(e.pulse, 0.35);
    if (e.hp > 0) return;
    e.dying = true;
    e.deathTime = 0;
    const value = Math.max(1, Math.round((c.preyValue * e.units) / c.baseRadius));
    this.extraEaten += value;
    const alive = touching.filter((p) => p.state !== 'dying');
    for (const p of alive) {
      p.hunger = 0;
      this.feed(p, this.mealValue(e.units), 1 / Math.max(1, alive.length));
    }
    this.events.push({ type: 'eatEnemy', x: e.x, y: e.y, value });
  }

  /**
   * Duplicates touching a carrier wear it down, together: the more attack at once, the faster it
   * dies. It wears down each of them in turn. The main cell only pushes it. Killing it wins its
   * healthy gene: the duplicates still on it take the gene at once, and later duplicates may be born with it.
   */
  private carrierContacts(e: Enemy, players: Cell[], dt: number): void {
    const c = this.config;
    let n = 0;
    const touching: Cell[] = [];
    for (const p of players) {
      if (p.state === 'dying') continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const rim = e.radius + p.radius * 0.6;
      if (p.isMain) {
        if (d < rim) {
          e.x -= (dx / d) * (rim - d);
          e.y -= (dy / d) * (rim - d);
        }
        continue;
      }
      if (d > e.radius + p.radius * 0.95) continue;
      n++;
      touching.push(p);
      // Duplicates press against the armour instead of sinking into it.
      if (d < rim) {
        p.x += (dx / d) * (rim - d);
        p.y += (dy / d) * (rim - d);
      }
      p.harm += c.carrierHarm * Math.max(0.2, 1 - Math.max(0, this.effects(p).armour)) * dt;
      p.hunger = Math.max(0, p.hunger - c.carrierFeed * dt); // feeding on it
      if (p.harm >= 1 && this.useExtraLife(p)) p.harm = 0;
      if (p.harm >= 1) this.kill(p, 'cellEaten', e.kind === 'giant' ? 'giant' : 'carrier');
    }
    e.attackers = n;
    if (n === 0) return;
    const before = e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 1;
    e.hp -= n * c.carrierDamage * dt;
    e.pulse = Math.max(e.pulse, 0.35);
    if (e.kind === 'giant') {
      if (e.fight <= 0) e.fight = dt;
      // It shrinks as it is worn down (owner), to giantShrink of its size when it withers.
      const after = e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 0;
      const k = c.giantShrink;
      const f = (k + (1 - k) * after) / (k + (1 - k) * before);
      e.units *= f;
      e.home *= f;
    }
    if (e.hp > 0) return;
    e.dying = true;
    e.deathTime = 0;
    if (e.kind === 'giant') {
      for (const p of touching) p.pulse = 1;
      this.extraEaten += Math.round(e.maxHp * c.carrierMeterPerHp);
      if (e.guard) {
        // Each guard spills a bunch of nutrients (owner).
        for (let i = 0; i < c.guardNutrients; i++) {
          const a = this.rng() * Math.PI * 2;
          const sp = (150 + 300 * this.rng()) * this.scale;
          this.nutrients.push({ x: e.x, y: e.y, vx: 0, vy: 0, phase: a, size: this.nutrientSize(), fling: { vx: Math.cos(a) * sp, vy: Math.sin(a) * sp } });
        }
      }
      this.events.push({ type: 'giantKilled', x: e.x, y: e.y });
      return;
    }
    if (e.antidote) {
      this.burstAntidote(e);
      return;
    }
    const mutation = e.mutation ?? this.mutationFor(e.id * 7919 + 1, false);
    // Owner (round 4): killing it gives one mutant duplicate. Only that duplicate (and its daughters)
    // pass the mutation on; the main cell can birth it only after a reorganize fuses a carrier of it.
    if (this.aliveCount < this.cellCap) {
      const born = this.spawnExtra(e.x, e.y);
      born.sizeMul *= 1 + this.growthFor(null);
      if (mutation.toxic) this.setMutation(born, mutation);
      else this.mutate(born, mutation);
      born.pulse = 1.4;
    }
    for (const p of touching) p.pulse = 1;
    this.extraEaten += Math.round(e.maxHp * c.carrierMeterPerHp);
    this.events.push({ type: 'carrierKilled', x: e.x, y: e.y, seed: mutation.seed, kind: mutation.kind });
  }

  /** A toxic cell infects the first healthy duplicate it touches and is used up; the main cell simply pops it. */
  /** Globs fly straight; the first healthy duplicate one touches is infected (immunity and filters still count). The main cell shrugs them off. */
  private stepGlobs(dt: number): void {
    if (this.globs.length === 0) return;
    const live = this.globs.filter((g) => {
      const gr = this.config.spitSize * this.scale * (g.s ?? 1);
      g.life -= dt;
      // Spray drops slow in the water.
      if (g.s !== undefined) {
        const drag = Math.exp(-1.6 * dt);
        g.vx *= drag;
        g.vy *= drag;
      }
      g.x += g.vx * dt;
      g.y += g.vy * dt;
      if (g.life <= 0) return false;
      for (const p of this.cells) {
        if (p.state === 'dying' || isToxic(p.mutation)) continue;
        if (Math.hypot(p.x - g.x, p.y - g.y) > p.radius + gr * 0.5) continue;
        if (!p.isMain) this.infect(p);
        this.events.push({ type: 'globHit', x: g.x, y: g.y });
        return false;
      }
      return true;
    });
    this.globs = live;
  }

  private toxicContacts(e: Enemy, players: Cell[]): void {
    for (const p of players) {
      if (e.dying) return;
      if (p.state === 'dying') continue;
      if (Math.hypot(p.x - e.x, p.y - e.y) > e.radius + p.radius * 0.8) continue;
      if (this.near('dawn', p.x, p.y, this.config.hyperAura * this.scale, players)) continue; // Halo converts it instead
      if (p.isMain) {
        e.dying = true;
        e.deathTime = 0;
        this.events.push({ type: 'toxicPopped', x: e.x, y: e.y });
      } else if (!isToxic(p.mutation)) {
        this.infect(p);
        e.dying = true;
        e.deathTime = 0;
      }
    }
  }

  /**
   * Duplicates that touch a trap are infected. Traps stay where they are. A shadow boss's bait is not
   * a trap: it is fake food that vanishes when touched, leaving the duplicate out there, wandering.
   */
  private trapContacts(): void {
    if (this.traps.length === 0) return;
    for (const cell of this.cells) {
      if (cell.isMain || cell.state === 'dying' || isToxic(cell.mutation)) continue;
      for (const t of this.traps) {
        if (Math.hypot(cell.x - t.x, cell.y - t.y) <= t.radius + cell.radius * 0.3) {
          if (t.bait) {
            this.traps = this.traps.filter((x) => x !== t);
            if (cell.state !== 'forage') this.startWandering(cell);
            cell.lured = true; // it stays out there until gathered or the main cell comes close
          } else this.infect(cell);
          break;
        }
      }
    }
  }

  /**
   * The nearest trap pulling on a healthy duplicate, and how hard (0..1): nothing beyond trapLure
   * units from its edge, 1 at the edge. Infected cells are not pulled.
   */
  trapLure(cell: Cell): { x: number; y: number; w: number } | null {
    if (cell.isMain || isToxic(cell.mutation) || this.traps.length === 0 || this.tethered.has(cell)) return null;
    const c = this.config;
    const range = c.trapLure * this.scale;
    let best: { x: number; y: number; w: number } | null = null;
    for (const t of this.traps) {
      const gap = Math.hypot(cell.x - t.x, cell.y - t.y) - t.radius;
      if (gap >= range) continue;
      const fx = this.effects(cell);
      const w = Math.min(1, 1 - Math.max(0, gap) / range) * (1 - Math.min(0.9, Math.max(0, fx.immunity))) * (1 - fx.tendril);
      if (!best || w > best.w) best = { x: t.x, y: t.y, w };
    }
    return best;
  }

  /**
   * Add a carrier holding a new random healthy mutation (or the one made from `seed`). Its health
   * comes from its size. Used when spawning, and by tests.
   */
  spawnCarrier(x: number, y: number, units: number, stage = 0, seed?: number): Enemy {
    const e = this.spawnEnemy('carrier', x, y, units);
    e.stage = stage;
    // A kind's own seed gives that kind; no seed picks from what may spawn now (owner, round 4).
    const own = seed === undefined ? undefined : ALL_KINDS.find((k) => kindSeed(k) === seed);
    const pool = this.carrierPool();
    e.mutation = own ? mutationOfKind(own) : seed !== undefined ? this.mutationFor(seed, false) : mutationOfKind(pool[Math.floor(this.rng() * pool.length)] as MutationKind);
    const size = units / (this.config.baseRadius * this.stageSize(stage));
    e.hp = e.maxHp = this.tiersOn ? this.config.carrierHpPerMass * units * units : this.config.carrierHpPerSize * size * size;
    return e;
  }

  /** A big enemy outlasted its time limit: it throws your duplicates off, withers a couple, swells and heals. */
  private holdOut(e: Enemy, players: Cell[]): void {
    const c = this.config;
    const near = players
      .filter((p) => !p.isMain && p.state !== 'dying' && Math.hypot(p.x - e.x, p.y - e.y) <= e.radius + p.radius * 2)
      .sort((a, b) => b.harm - a.harm);
    for (const p of near.slice(0, c.siegeWithers)) this.kill(p, 'wither', e.kind === 'giant' ? 'giant' : 'prey');
    // Undo what the damage shrank off a giant, then grow it.
    const k = c.giantShrink;
    const worn = e.kind === 'giant' && e.maxHp > 0 ? k + (1 - k) * Math.max(0, e.hp / e.maxHp) : 1;
    const grow = c.siegeGrow / worn;
    e.units *= grow;
    e.home *= grow;
    e.maxHp *= c.siegeGrow * c.siegeGrow;
    e.hp = e.maxHp;
    e.fight = 0;
    e.attackers = 0;
    e.repel = c.siegeRepel;
    e.pulse = 1.5;
    if (this.engaged === e) this.engaged = null;
    this.events.push({ type: 'repel', x: e.x, y: e.y, radius: e.radius });
  }

  /** While it keeps them off, your duplicates are shoved out to a distance round it. */
  private keepOff(e: Enemy, players: Cell[], dt: number): void {
    e.repel = Math.max(0, e.repel - dt);
    for (const p of players) {
      if (p.isMain || p.state === 'dying') continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      const edge = e.radius * 1.8 + p.radius;
      if (d >= edge) continue;
      const step = (edge - d) * (1 - Math.exp(-9 * dt));
      p.x += (dx / d) * step;
      p.y += (dy / d) * step;
    }
  }

  /**
   * Add a giant (owner 2026-12-07): a big enemy that is worn down like a carrier and shrinks as it is. Its
   * health comes from its size, like a carrier's. Used when spawning, and by tests.
   */
  spawnGiant(x: number, y: number, units: number, stage = 0): Enemy {
    const e = this.spawnEnemy('giant', x, y, units);
    e.stage = stage;
    const size = units / (this.config.baseRadius * this.stageSize(stage));
    e.hp = e.maxHp = this.tiersOn ? this.config.giantHpPerMass * units * units : this.config.giantHpPerSize * size * size;
    return e;
  }

  /** Add a trap. Used when spawning, and by tests. */
  spawnTrap(x: number, y: number, units: number): Trap {
    const t: Trap = { id: this.nextId++, x, y, units, radius: units * this.scale, phase: this.rng() * 6.28 };
    this.traps.push(t);
    return t;
  }

  // ---- Zones and currents (milestone 3) ----

  private get world(): WorldSettings {
    return this.config;
  }

  /** The mix of zones at a point (pixels), or null while zones are off. */
  zoneAt(x: number, y: number): ZoneMix | null {
    if (!this.config.zonesOn) return null;
    return zoneAt(x / this.scale, y / this.scale, this.seed, this.world);
  }

  /** A per-zone multiplier at a point (1 while zones are off). */
  zoneMul(x: number, y: number, values: ZoneMix): number {
    const mix = this.zoneAt(x, y);
    return mix ? byZone(mix, values) : 1;
  }

  /** The current at a point, in pixels per second (none while currents are off or the world is calm). */
  currentAt(x: number, y: number): { vx: number; vy: number; strength: number } {
    if (this.forcedCurrent && !this.calm) return { ...this.forcedCurrent, strength: 1 };
    if (!this.config.currentsOn || this.calm) return { vx: 0, vy: 0, strength: 0 };
    const cur = currentAt(x / this.scale, y / this.scale, this.seed, this.world);
    return { vx: cur.vx * this.scale, vy: cur.vy * this.scale, strength: cur.strength };
  }

  /** Try a few spawn points and pick one, favouring the zones where this kind of thing lives. */
  private zonedPoint(pick: () => { x: number; y: number }, values: ZoneMix): { x: number; y: number } {
    return this.offScreen(this.zonedPick(pick, values), (this.config.clumpSpread + 40) * this.scale);
  }

  private zonedPick(pick: () => { x: number; y: number }, values: ZoneMix): { x: number; y: number } {
    const c = this.config;
    if (!c.zonesOn || c.zoneSpawnTries <= 1) return pick();
    const options = Array.from({ length: c.zoneSpawnTries }, () => {
      const p = pick();
      return { p, w: 0.05 + this.zoneMul(p.x, p.y, values) };
    });
    let r = this.rng() * options.reduce((a, o) => a + o.w, 0);
    for (const o of options) {
      r -= o.w;
      if (r <= 0) return o.p;
    }
    return options[options.length - 1]!.p;
  }

  /** Currents carry food, enemies (not the boss) and wandering duplicates along. The stage moves the main cell. */
  private applyCurrents(dt: number): void {
    const c = this.config;
    if ((!c.currentsOn && !this.forcedCurrent) || this.calm || c.currentPushOthers <= 0) return;
    const k = c.currentPushOthers * dt;
    for (const n of this.nutrients) {
      const cur = this.currentAt(n.x, n.y);
      n.x += cur.vx * k;
      n.y += cur.vy * k;
    }
    for (const e of this.enemies) {
      if (e.dying || e.kind === 'boss') continue;
      const cur = this.currentAt(e.x, e.y);
      e.x += cur.vx * k;
      e.y += cur.vy * k;
    }
    // Duplicates (owner 2026-12-03): pushed out of formation, and a strong current may sweep one away
    // to wander (a click gathers them back). Not while a hold is pulling the group in.
    const pulling = this.charge > 0 || (this.holding && this.groupReady) || this.phase !== 'playing';
    for (const cell of this.cells) {
      if (cell.isMain || cell.state === 'dying') continue;
      const cur = this.currentAt(cell.x, cell.y);
      if (cur.strength <= 0) continue;
      // Flagella and tendrils hold against the current.
      const fx = this.effects(cell);
      const hold = 1 - Math.max(fx.anchor, fx.tendril, this.tethered.has(cell) ? 0.8 : 0);
      const push = (cell.state === 'follow' ? (pulling ? 0.3 : c.currentPushFollow) : 1) * hold;
      cell.x += cur.vx * k * push;
      cell.y += cur.vy * k * push;
      if (cell.state === 'follow' && !pulling && cell.graceTime <= 0 && this.rng() < cur.strength * c.currentSweepRate * hold * dt) {
        this.startWandering(cell);
        cell.lured = true; // being fed does not bring it back; a click or coming close does
        cell.wanderAngle = Math.atan2(cur.vy, cur.vx);
        this.fetching.delete(cell);
      }
    }
  }

  /** A random point in the ring just beyond the screen where enemies spawn. */
/**
   * Of spreadTries spots from `pick`, the one farthest from what is already out there (owner 2026-12-08:
   * spread things out so each is a choice). Prey keep off prey too; everything keeps off the bigger things.
   */
  private roomy(pick: () => { x: number; y: number }, prey: boolean, zone: ZoneMix): { x: number; y: number } {
    const tries = this.config.spreadTries;
    if (tries <= 1) return pick();
    const others: { x: number; y: number; r: number }[] = [];
    for (const e of this.enemies) if (!e.dying && (prey || e.kind !== 'prey')) others.push({ x: e.x, y: e.y, r: e.radius });
    for (const t of this.traps) others.push({ x: t.x, y: t.y, r: t.radius });
    if (others.length === 0) return pick();
    let best = pick();
    let bestGap = -Infinity;
    for (let i = 0; i < tries; i++) {
      const p = i === 0 ? best : pick();
      let gap = Infinity;
      for (const o of others) gap = Math.min(gap, Math.hypot(p.x - o.x, p.y - o.y) - o.r);
      // Room counts for less where this kind does not belong (zones still decide where things gather).
      if (this.config.zonesOn) gap = Math.max(0, gap) * (0.05 + this.zoneMul(p.x, p.y, zone));
      if (gap > bestGap) {
        bestGap = gap;
        best = p;
      }
    }
    return best;
  }

  /** Food scattered round a hunter, which then keeps to it. */
  private guardPatch(e: Enemy): void {
    const c = this.config;
    e.post = { x: e.x, y: e.y };
    const key = chunkKey(Math.floor(e.x / this.chunkPx), Math.floor(e.y / this.chunkPx));
    const chunk = this.chunks.get(key);
    if (!chunk) return;
    // As much food as the water there holds (none in toxic water).
    const n = Math.round(c.guardFood * Math.min(1, this.zoneMul(e.x, e.y, c.zoneFood)));
    const spread = (c.clusterSpread * 1.3 + e.radius / this.scale) * this.scale;
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const d = e.radius + spread * Math.sqrt(this.rng());
      this.placeFood(e.x + Math.cos(a) * d, e.y + Math.sin(a) * d, this.rng, key, chunk);
    }
  }

  private ringPoint(): { x: number; y: number } {
    const m = this.main;
    const inner = this.spawnRadius();
    const outer = inner * this.config.enemyActiveRange * 0.95;
    const a = this.rng() * Math.PI * 2;
    const dist = Math.sqrt(inner * inner + (outer * outer - inner * inner) * this.rng());
    return { x: m.x + Math.cos(a) * dist, y: m.y + Math.sin(a) * dist };
  }

  /** Carriers (once the group is big enough), toxic cells and traps, from mutationStartLevel. */
  private spawnMutationThings(dt: number, near: Enemy[]): void {
    const c = this.config;
    const m = this.main;
    const despawnR = Math.max(c.despawnDistance * this.scale, this.spawnRadius() * c.enemyActiveRange * 1.25);
    this.traps = this.traps.filter((t) => Math.hypot(t.x - m.x, t.y - m.y) < despawnR);
    for (const t of this.traps) t.radius = t.units * this.scale;
    if (this.tier < c.enemyStartLevel || this.tier < c.mutationStartLevel) return;
    const since = this.tier - c.mutationStartLevel;
    const area = Math.pow(this.areaShown, c.preyAreaExponent);

    const duplicates = this.aliveCount - 1;
    const carrierTarget = duplicates >= c.carrierMinGroup ? Math.round(Math.min(c.carrierMax, Math.floor(c.carrierBase + c.carrierPerLevel * since)) * this.zoneMul(m.x, m.y, c.zoneCarriers)) : 0;
    const toxicMul = this.zoneMul(m.x, m.y, c.zoneToxic);
    const carriers = near.filter((e) => e.kind === 'carrier' && !this.smallCarrier(e)).length;
    // No timer (owner): the area around you is kept at the target, so travelling finds new ones.
    for (let i = carriers; i < carrierTarget; i++) {
      const p = this.roomy(() => this.zonedPoint(() => this.ringPoint(), c.zoneCarriers), false, c.zoneCarriers);
      const [lo, hi] = c.carrierSize;
      const car = this.tiersOn ? this.spawnCarrier(p.x, p.y, this.spawnUnits('carrier', 1)) : this.spawnCarrier(p.x, p.y, this.enemyBaseUnits(this.maxStage) * (lo + (hi - lo) * this.rng()), this.maxStage);
      car.antidote = this.rng() < c.antidoteChance * this.zoneMul(p.x, p.y, c.zoneAntidote) && (this.zoneAt(p.x, p.y)?.toxic ?? 0) < 0.5; // never in toxic water
    }

    const toxicTarget = Math.floor(Math.min(c.toxicMax, (c.toxicBase + c.toxicPerLevel * since) * area * toxicMul));
    let toxic = near.filter((e) => e.kind === 'toxic').length;
    for (let i = 0; i < 3 && toxic < toxicTarget; i++, toxic++) {
      const p = this.roomy(() => this.zonedPoint(() => this.ringPoint(), c.zoneToxic), false, c.zoneToxic);
      const stage = Math.min(this.maxStage, Math.floor(this.rng() * (this.maxStage + 1)));
      const [lo, hi] = c.toxicSize;
      const e = this.spawnEnemy('toxic', p.x, p.y, this.tiersOn ? this.spawnUnits('toxic', 1) : this.enemyBaseUnits(stage) * (lo + (hi - lo) * this.rng()));
      e.stage = this.tiersOn ? 0 : stage;
    }

    // Spitters arrive in a later reorganize, a few at most, and are toxic cells in every other rule.
    if (this.tier >= c.spitterTier) {
      const spitTarget = Math.min(c.spitterMax, 1 + Math.floor((this.tier - c.spitterTier) / Math.max(1, c.spitterEvery)));
      let spitters = near.filter((e) => e.kind === 'toxic' && e.spits && !e.dying).length;
      if (spitters < spitTarget && toxicMul > 0.2) {
        const p = this.roomy(() => this.zonedPoint(() => this.ringPoint(), c.zoneToxic), false, c.zoneToxic);
        const [lo, hi] = c.toxicSize;
        const e = this.spawnEnemy('toxic', p.x, p.y, this.tiersOn ? this.spawnUnits('toxic', 1) : this.enemyBaseUnits(this.maxStage) * (lo + (hi - lo) * this.rng()));
        e.stage = this.tiersOn ? 0 : this.maxStage;
        e.spits = true;
        e.spitTimer = c.spitCooldown;
        spitters++;
      }
    }

    // Thieves: small cells that steal duplicates. The area keeps a few without a catch.
    if (this.tier >= c.thiefTier) {
      const thiefTarget = Math.min(c.thiefMax, 1 + Math.floor((this.tier - c.thiefTier) / Math.max(1, c.thiefEvery)));
      const free = near.filter((e) => e.thief && !e.loot && !e.dying).length;
      if (free < thiefTarget) {
        const p = this.roomy(() => this.zonedPoint(() => this.ringPoint(), c.zonePrey), false, c.zonePrey);
        const units = this.tiersOn ? this.spawnUnits('prey', 1.6, 0.2, 0.8) : this.enemyBaseUnits(this.maxStage) * c.preySize[1];
        const e = this.spawnEnemy('prey', p.x, p.y, units * 1.25); // a bit bigger (owner 2026-12-09)
        e.stage = this.tiersOn ? 0 : this.maxStage;
        e.thief = true;
        e.divideTimer = this.nextDivideTimeFixed();
      }
    }

    // Mimics: hunters that look like food until they spring (Glow shows them). The area keeps a few unsprung ones.
    if (this.tier >= c.mimicTier) {
      const mimicTarget = Math.min(c.mimicMax, 1 + Math.floor((this.tier - c.mimicTier) / Math.max(1, c.mimicEvery)));
      const hidden = near.filter((e) => e.mimic && !e.sprung && !e.dying).length;
      if (hidden < mimicTarget) {
        const p = this.roomy(() => this.zonedPoint(() => this.ringPoint(), c.zoneHunters), false, c.zoneHunters);
        // Small for a hunter (owner 2026-12-09: it was too big): just big enough to eat a duplicate.
        const units = this.tiersOn ? this.spawnUnits('hunter', 3, 0, 0.12) * 0.62 : this.enemyBaseUnits(this.maxStage) * c.hunterSize[0] * 0.62;
        const e = this.spawnEnemy('hunter', p.x, p.y, units, false);
        e.baitSize = this.nutrientSize();
        e.stage = this.tiersOn ? 0 : this.maxStage;
        e.mimic = true;
        e.divideTimer = this.nextDivideTimeFixed();
      }
    }

    const activeR = this.spawnRadius() * c.enemyActiveRange;
    const trapTarget = Math.floor(Math.min(c.trapMax, (c.trapBase + c.trapPerLevel * since) * area * toxicMul));
    const traps = this.traps.filter((t) => Math.hypot(t.x - m.x, t.y - m.y) < activeR).length;
    if (traps < trapTarget) {
      const p = this.roomy(() => this.zonedPoint(() => this.ringPoint(), c.zoneToxic), false, c.zoneToxic);
      const [lo, hi] = c.trapRadius;
      this.spawnTrap(p.x, p.y, this.tiersOn ? this.spawnUnits('trap', 1) : (lo + (hi - lo) * this.rng()) * this.stageSize(this.maxStage));
    }
  }

  /** A carrier smaller than carriers now spawn (shrunk by a reorganize). */
  private smallCarrier(e: Enemy): boolean {
    return this.tiersOn && this.stepsUp > 0 && e.kind === 'carrier' && !e.dying && e.home ** 2 < this.smallestSpawn('carrier') * 0.95;
  }

  /** An enemy splits in two. Both are a bit smaller for a while, then grow back to their home size. */
  private divideEnemy(e: Enemy): void {
    e.eaten = 0;
    e.divideTimer = this.divideTime(e);
    if (e.generation >= this.config.enemyMaxGenerations) return;
    const same = this.enemies.filter((o) => !o.dying && o.kind === e.kind).length;
    if (same >= (e.kind === 'hunter' ? this.config.hunterCap : this.config.preyCap)) return;
    // If a player cell is nearby, the new half of a HUNTER is shot out toward it; otherwise it just pops out at random.
    let a = this.rng() * Math.PI * 2;
    let shoot = false;
    let nearest: Cell | undefined;
    let nearestD = this.spawnRadius() * 0.9;
    for (const p of this.cells) {
      if (p.state === 'dying') continue;
      const dist = Math.hypot(p.x - e.x, p.y - e.y);
      if (dist < nearestD) {
        nearestD = dist;
        nearest = p;
      }
    }
    // Owner 2026-12-04: most divisions are ordinary; only now and then is the new half shot at you.
    if (nearest && e.kind === 'hunter' && this.rng() < this.config.divideShootChance) {
      a = Math.atan2(nearest.y - e.y, nearest.x - e.x) + (this.rng() - 0.5) * 0.5;
      shoot = true;
    }
    const small = e.home * 0.75;
    e.units = Math.min(e.units, small);
    const d = this.spawnEnemy(e.kind, e.x + Math.cos(a) * e.radius, e.y + Math.sin(a) * e.radius, small, e.breeder);
    if (shoot) {
      const speed = this.config.divideShootSpeed * this.scale * (1 + this.config.enemySpeedPerLevel * this.tier);
      d.kickX = Math.cos(a) * speed;
      d.kickY = Math.sin(a) * speed;
    }
    e.generation++;
    d.generation = e.generation;
    d.home = e.home;
    d.stage = e.stage;
    d.speedMul = Math.min(1.8, Math.max(e.breeder ? 0.15 : 0.55, e.speedMul * (0.9 + 0.2 * this.rng())));
    d.radius = e.radius;
    d.pulse = 1;
    e.pulse = 1;
    this.events.push({ type: 'enemyDivide', x: e.x, y: e.y });
  }

  private tryDivide(cell: Cell): void {
    if (cell.growth < 1 - 1e-9) return;
    if (cell.isMain && this.leviathan) {
      // Leviathan (owner): it never divides; what would have been a duplicate becomes mass.
      cell.growth = 0;
      cell.fed = 0;
      this.leviathan.mass = Math.min(this.config.leviathanMassMax, this.leviathan.mass + 0.15);
      cell.pulse = 1;
      return;
    }
    // Shedding (owner, roadmap 0.21): while the cell is at or over its maximum mass, roll a duplicate's mass
    // between the duplicate minimum and what keeps the parent at its own minimum, and take it out of the
    // parent. Usually one split near half; a big meal sheds several.
    const [min, max] = this.massRange(cell);
    const [dMin, dMax] = this.massRange(null);
    let M = this.cellMass(cell);
    const parts: number[] = [];
    while (M >= max - 1e-9 && this.aliveCount + parts.length < this.cellCap) {
      const hi = Math.min(dMax, M - min); // >= dMin always: max - min >= dMin for every range
      const part = hi <= dMin ? dMin : dMin + this.rng() * (hi - dMin);
      parts.push(part);
      M -= part;
    }
    if (parts.length === 0) return;
    this.setMass(cell, Math.min(M, max));
    cell.pulse = Math.max(cell.pulse, 1); // keep a big meal's swell
    const angle0 = this.rng() * Math.PI * 2;
    parts.forEach((part, i) => this.birth(cell, angle0 + (i * Math.PI * 2) / parts.length, part, i === 0));
    if (cell.mutation?.ability === 'outbreak') {
      // Outbreak: its daughters are born ready to divide again.
      for (const d of this.cells) if (d.state !== 'dying' && d.mutation === cell.mutation && d.growth <= 0.05 && d !== cell) d.growth = 0.6;
    }
    this.events.push({ type: 'divide', x: cell.x, y: cell.y });
  }

  /** A cell's radius in screen units at this growth, without swelling: its mass is this squared (owner: mass is how big it looks). */
  private unitRadius(isMain: boolean, growth: number, hyper = false): number {
    return (this.targetRadius(growth) / this.scale) * (isMain ? this.mainScale : this.config.duplicateScale * (hyper ? this.hyperSize : 1));
  }

  /** How many times its starting radius the main cell's top is this era (1 without mass thresholds). */
  get mainGrowth(): number {
    return this.thresholdsOn ? growthOf(this.top, this.massPlan) : 1;
  }

  /** The main cell's speed factor: a big cell swims a little slower (owner 2026-12-08). */
  get bigSlowdown(): number {
    const c = this.config;
    return Math.max(c.bigSlowMin, 1 / (1 + c.bigSlow * (this.mainGrowth - 1)));
  }

  /** The top of the main cell's range (shown units). */
  get top(): number {
    return this.mainTop || this.massPlan.top0;
  }

  /** A hyper-mutation duplicate's size factor (radius): its mass range is hyperMassScale times a plain one's. */
  private get hyperSize(): number {
    return Math.sqrt(this.config.hyperMassScale);
  }

  /** Whether a cell is a hyper-mutation duplicate (it is bigger, owner 2026-12-08). */
  private isHyperCell(cell: Cell | null): boolean {
    return !!cell && !cell.isMain && !!cell.mutation?.pair;
  }

  /** A cell's mass range [min, max] (screen units squared): a duplicate's (null) or the main cell's. Max is always twice min, so a cell over its max can always shed. */
  massRange(cell: Cell | null): [number, number] {
    if (this.thresholdsOn) {
      // Mass thresholds (owner 2026-12-08): the main cell's range ends at its top; duplicates grow with it.
      if (cell?.isMain) return mainRange(this.top, this.massPlan);
      const [lo, hi] = dupRange(this.top, this.massPlan);
      const k = this.isHyperCell(cell) ? this.config.hyperMassScale : 1;
      return [lo * k, hi * k];
    }
    const main = cell?.isMain ?? false;
    const hyper = this.isHyperCell(cell);
    return [this.unitRadius(main, 0, hyper) ** 2, this.unitRadius(main, 1, hyper) ** 2];
  }

  /** A cell's mass: its size (screen units squared, no swelling), plus anything over its maximum not yet shed. */
  cellMass(cell: Cell): number {
    if (this.thresholdsOn) {
      const [lo, hi] = this.massRange(cell);
      return lo + (hi - lo) * Math.min(1, Math.max(0, cell.growth)) + cell.fed;
    }
    return this.unitRadius(cell.isMain, Math.min(1, Math.max(0, cell.growth)), this.isHyperCell(cell)) ** 2 + cell.fed;
  }

  /** Set a cell's mass: its size shows it up to the maximum; more waits in `fed` to be shed. */
  setMass(cell: Cell, mass: number): void {
    const [min, max] = this.massRange(cell);
    if (this.thresholdsOn) {
      // Growth is how far through its range a cell's mass is.
      cell.fed = Math.max(0, mass - max);
      cell.growth = max > min ? Math.min(1, Math.max(0, (mass - min) / (max - min))) : 1;
      return;
    }
    if (mass >= max) {
      cell.growth = 1;
      cell.fed = mass - max;
      return;
    }
    cell.fed = 0;
    const r = Math.sqrt(Math.max(min, mass) / max);
    cell.growth = Math.min(1, Math.max(0, (r - this.minFrac) / (1 - this.minFrac)));
  }

  /** How much the world has been scaled by reorganizing (the product of every rescale). */
  get worldScale(): number {
    let w = 1;
    for (const f of this.growthSteps) w *= f;
    return w;
  }

  /** True mass, the same however often the world rescaled: what the dev view shows (owner 2026-12-07). */
  trueMass(cell: Cell): number {
    return this.cellMass(cell) / this.worldScale ** 2;
  }

  /** True mass of anything round, from its radius in pixels. */
  trueMassOfRadius(px: number): number {
    return (px / this.scale / this.worldScale) ** 2;
  }

  /**
   * What a duplicate's daughter carries (owner 2026-12-08: births keep the DNA's shares, e.g. two hypers
   * 50/50). A parent carrying something the main cell births rolls the daughter from the main cell's
   * shares (normalized), so one fast divider (Outbreak) cannot take the whole group; anything else
   * (a carrier's gift, a Happy mutation) passes on as before. Proposal: daughters used to copy the parent.
   */
  private daughterMutation(parent: Mutation): Mutation {
    const key = (m: Mutation): string => (m.pair ? `${m.pair[0]}+${m.pair[1]}` : m.kind);
    const k = key(parent);
    if (!this.births.some((b) => key(b.mutation) === k)) return parent;
    const total = this.births.reduce((sum, b) => sum + b.share, 0);
    if (total <= 0) return parent;
    return rollBirth(this.births, this.rng() * total) ?? parent;
  }

  /** One duplicate shed out of `cell`, with `mass` (duplicate range), and what it inherits. `first`: the division's own extras (plague) come once. */
  /**
   * The lab (owner 2026-12-08): a duplicate born out of the main cell as in a real division (it pops out, its
   * mass rolled in its own range, so a hyper-mutation comes out bigger), without costing the main cell mass.
   * `m` undefined: what the DNA's birth shares give; null: plain; else that mutation.
   */
  labBirth(m?: Mutation | null): Cell | null {
    if (this.aliveCount >= this.cellCap) return null;
    const main = this.main;
    const n = this.cells.length;
    this.birth(main, this.rng() * Math.PI * 2, this.massRange(null)[0], false);
    const d = this.cells[n];
    if (!d) return null;
    if (m === null) {
      d.mutation = null;
      d.lookSeed = null;
      this.fxVersion++;
    } else if (m) {
      this.setMutation(d, m);
      d.lookSeed = m.seed;
      if (m.toxic) d.toxicLife = 1e6; // the lab keeps a toxic kind alive to watch it
    }
    const [lo, hi] = this.massRange(d);
    const mass = lo + this.rng() * (hi - lo);
    this.setMass(d, mass);
    d.radius = Math.sqrt(mass) * this.scale;
    main.pulse = Math.max(main.pulse, 1);
    this.events.push({ type: 'divide', x: main.x, y: main.y });
    return d;
  }

  private birth(cell: Cell, angle: number, mass: number, first: boolean): void {
    const kick = 350 * this.scale;
    const daughter = this.spawnExtra(cell.x, cell.y, Math.cos(angle) * kick, Math.sin(angle) * kick);
    this.setMass(daughter, mass);
    daughter.radius = Math.sqrt(mass) * this.scale; // out at its own size
    // A healthy gene passes to the daughter; toxin does not (infection only comes from traps and toxic cells).
    // Only the main cell births mutants from mutations fused by reorganizing (owner, round 4).
    const plague = first ? Math.round(this.effects(cell).plague) : 0;
    if (!cell.isMain && cell.mutation && Math.round(this.effects(cell).plague) > 0) {
      // Plague (owner): divides into three instead of one, all carrying it (infected unless a complex tamed it).
      const give = (d: Cell): void => {
        const m = this.daughterMutation(cell.mutation!);
        if (m.toxic) this.setMutation(d, m);
        else this.mutate(d, m);
      };
      give(daughter);
      for (let i = 0; i < plague && this.aliveCount < this.cellCap; i++) {
        const a = angle + ((i + 1) * Math.PI * 2) / (plague + 1);
        const extra = this.spawnExtra(cell.x, cell.y, Math.cos(a) * kick, Math.sin(a) * kick);
        extra.radius = daughter.radius;
        give(extra);
      }
    } else if (cell.mutation && !isToxic(cell.mutation)) this.mutate(daughter, this.daughterMutation(cell.mutation));
    else if (cell.isMain) {
      this.bornOfMain(daughter);
      const rav = this.cells.find((o) => o.mutation?.ability === 'ravage' && !isDying(o));
      if (rav) {
        // Ravager (owner 2026-12-07): every other duplicate you birth withers (levels stretch that to every 3rd, 4th, 5th).
        const every = Math.max(1, Math.round(this.hyperConfig(rav).ravageEvery));
        if (this.ravageCount++ % every === 0) {
          this.creditKill(rav);
          daughter.state = 'dying';
          daughter.deathTime = 0;
          this.onDeath(daughter, 'toxic');
        }
      }
      // The final hybrid's plague: the main cell births extra duplicates.
      for (let i = 0; i < plague && this.aliveCount < this.cellCap; i++) {
        const a = angle + ((i + 1) * Math.PI * 2) / (plague + 1);
        const extra = this.spawnExtra(cell.x, cell.y, Math.cos(a) * kick, Math.sin(a) * kick);
        extra.radius = daughter.radius;
        this.bornOfMain(extra);
      }
    }
    if (!cell.isMain && cell.hybrid) daughter.hybrid = cell.hybrid; // a hybrid's line passes it on
  }


  /** Soft collisions. The main cell is steered by the player, so only followers get pushed. */
  private separate(): void {
    const list = this.cells.filter((cell) => cell.state !== 'dying');
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i] as Cell;
        const b = list[j] as Cell;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = (a.radius + b.radius) * 0.85;
        if (dist >= min) continue;
        const nx = dist > 1e-6 ? dx / dist : 1;
        const ny = dist > 1e-6 ? dy / dist : 0;
        const push = (min - dist) * 0.5;
        if (a.isMain) {
          b.x += nx * push * 2;
          b.y += ny * push * 2;
        } else if (b.isMain) {
          a.x -= nx * push * 2;
          a.y -= ny * push * 2;
        } else {
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }
  }

  private updateRadii(dt: number): void {
    const ease = 1 - Math.exp(-8 * dt);
    for (const cell of this.cells) {
      if (cell.state === 'dying') {
        cell.radius *= 1 - 0.8 * dt;
        continue;
      }
      const tiny = cell.mutation?.kind === 'parasite' || cell.mutation?.ability === 'ravage' || cell.symbiote ? this.config.parasiteSize : 1;
      const levi = cell.isMain ? this.mainScale * (this.leviathan ? this.config.leviathanScale * Math.sqrt(this.leviathan.mass) : 1) : 1;
      const target = this.thresholdsOn
        ? Math.sqrt(Math.max(1e-9, this.cellMass(cell) - cell.fed)) * this.scale * (1 + 0.12 * cell.pulse) * (cell.isMain ? (this.leviathan ? this.config.leviathanScale * Math.sqrt(this.leviathan.mass) : 1) : tiny) // size is mass (owner 2026-12-08)
        : this.targetRadius(cell.growth) * (1 + 0.12 * cell.pulse) * (cell.isMain ? levi : this.config.duplicateScale * tiny * (this.isHyperCell(cell) ? this.hyperSize : 1)); // size is mass: no per-cell size variety
      cell.radius += (target - cell.radius) * ease;
    }
  }

  /**
   * The leaf your duplicates would write: pickLeaf's choice, or, when its repeat rule picks none, the most
   * common kind the tree can still take (so carrying a usable mutation always counts).
   */
  leafToWrite(): MutationKind | null {
    const tally = new Map<MutationKind, number>();
    for (const cell of this.cells) {
      if (cell.isMain || cell.state === 'dying' || !cell.mutation) continue;
      for (const k of cell.mutation.pair ?? [cell.mutation.kind]) tally.set(k, (tally.get(k) ?? 0) + 1);
    }
    const best = pickLeaf(this.dna.leaves, tally);
    if (best) return best;
    return [...tally].filter(([k]) => canWriteLeaf(this.dna.leaves, k)).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  }

  /**
   * Owner 2026-12-07: you cannot reorganize until you have a mutation (there are no dull leaves). Not asked
   * of the opening's reorganize, or once all four leaves are written (only bonds are left).
   */
  get mutationReady(): boolean {
    return !this.config.fuseNeedsMutation || this.introFuse || this.dna.leaves.length >= DNA_LEAVES || this.leafToWrite() !== null;
  }

  private updateReadiness(dt: number): void {
    const c = this.config;
    const ready = this.bossBeaten || this.bossLost || (this.aliveCount >= 2 && this.extraEaten >= this.reorganizeNeed && this.mutationReady && !(c.noFuseAfterFinal && this.dna.final));
    if (ready && !this.groupReady) this.events.push({ type: 'ready' });
    this.groupReady = ready;
    this.readyTime = ready ? this.readyTime + dt : 0;
    if (!ready) return;

    // The first reorganization is automatic so the player sees what it looks like.
    if (c.autoFirstFuse && !this.firstFuseDone && this.level === 0) {
      this.startFuse(true);
      return;
    }
    // Slow fallback so no one gets stuck with a huge, starving group. Not after the boss: that reorganize
    // ends ORIGIN, and the end is the player's moment.
    if (!this.bossBeaten && !this.bossLost && this.readyTime >= c.autoFuseDelay) this.startFuse(true);
  }

  /** Holding the button charges a reorganize; letting go relaxes it. */
  private stepCharge(dt: number): void {
    const c = this.config;
    if (!this.holding) this.holdSpent = false;
    this.heldFor = this.holding ? this.heldFor + dt : 0;
    if (this.phase !== 'playing' || !this.holding || this.holdSpent || this.heldFor < c.holdDelay) {
      this.charge = Math.max(0, this.charge - dt * 3);
      return;
    }
    const cap = this.groupReady ? 1 : this.duplicateCount > 0 && !(c.noFuseAfterFinal && this.dna.final) ? c.holdTease : 0;
    this.charge = this.charge > cap ? Math.max(cap, this.charge - dt * 3) : Math.min(cap, this.charge + dt / c.holdTime);
    if (this.groupReady && this.charge >= 1) {
      this.holdSpent = true;
      this.charge = 0;
      this.startFuse(false);
    }
  }

  /**
   * Idle foraging: while the main cell is still, each following duplicate fetches the nearest free bit of
   * food close by, then comes back (owner, roadmap 1.0).
   */
  private planFetching(followers: Cell[]): void {
    const c = this.config;
    this.fetching.clear();
    if (this.idleTime < c.idleDelay || this.charge > 0) return;
    const m = this.main;
    const range = c.idleForageRange * this.scale;
    // Flagella fetch from further away.
    const reachOf = (cell: Cell): number => range * (1 + Math.max(0, this.effects(cell).fetch));
    const farthest = Math.max(range, ...followers.map(reachOf));
    const near = this.nutrients.filter((n) => Math.hypot(n.x - m.x, n.y - m.y) <= farthest);
    const taken = new Set<Nutrient>();
    for (const cell of followers) {
      if (cell.state !== 'follow' || cell.frozen > 0) continue;
      let best: Nutrient | null = null;
      let bestD = Infinity;
      const reach = reachOf(cell);
      for (const n of near) {
        if (taken.has(n) || Math.hypot(n.x - m.x, n.y - m.y) > reach) continue;
        const d = Math.hypot(n.x - cell.x, n.y - cell.y);
        if (d < bestD) {
          bestD = d;
          best = n;
        }
      }
      if (!best) continue;
      taken.add(best);
      this.fetching.set(cell, best);
    }
  }

  /**
   * Is this enemy one you have outgrown (mass growth): a speck that drifts and clumps? With tiers: prey,
   * hunters and giants smaller than their kind now spawns (owner 2026-12-07); carriers keep their mutation.
   */
  outgrown(e: Enemy): boolean {
    if (!this.config.massGrowth || e.dying) return false;
    if (e.minion || e.shardGroup > 0) return false;
    if (this.tiersOn) {
      if (e.kind !== 'prey' && e.kind !== 'hunter' && e.kind !== 'giant') return false;
      return this.stepsUp > 0 && e.home ** 2 < this.smallestSpawn(e.kind) * 0.95;
    }
    if (e.kind !== 'prey' && e.kind !== 'hunter') return false;
    return e.home < this.config.outgrownBelow * this.config.baseRadius;
  }

  /**
   * Shrink the world by f about (cx, cy) (mass growth, after a reorganize): positions, sizes of enemies,
   * traps, food, spores and blooms. Speeds are kept (they are relative). Food and enemies that become
   * too small fade; the food grid starts afresh at normal sizes.
   */
  rescaleWorld(f: number, cx: number, cy: number): void {
    const c = this.config;
    const at = (p: { x: number; y: number }): void => {
      p.x = cx + (p.x - cx) * f;
      p.y = cy + (p.y - cy) * f;
    };
    for (const e of this.enemies) {
      at(e);
      e.units *= f;
      e.home *= f;
      e.radius *= f;
      // With tiers nothing shrinks away: it grows into the new sizes (regrowAfterFuse).
      if (!this.tiersOn && e.kind !== 'boss' && !e.dying && e.home < c.fadeBelow * c.baseRadius) e.dying = true;
    }
    this.bossBase *= f;
    for (const h of this.bossHazards) {
      h.x = cx + (h.x - cx) * f;
      h.y = cy + (h.y - cy) * f;
      if (h.kind === 'spray') {
        h.fromX = cx + (h.fromX - cx) * f;
        h.fromY = cy + (h.fromY - cy) * f;
        h.r *= f;
      }
      if (h.kind === 'bubble') h.r *= f;
    }
    if (this.arena) {
      at(this.arena);
      this.arena.r *= f;
    }
    const R = this.mireRing;
    if (R) {
      R.x = cx + (R.x - cx) * f;
      R.y = cy + (R.y - cy) * f;
      R.r *= f;
      R.inner *= f;
    }
    for (const t of this.traps) {
      at(t);
      t.units *= f;
      t.radius *= f;
    }
    this.nutrients = this.nutrients.filter((n) => {
      n.size = (n.size ?? 1) * f;
      at(n);
      delete n.chunk;
      return this.tiersOn || n.size >= c.foodFadeBelow;
    });
    // Owner 2026-12-07: nothing appears on screen at a reorganize. This is the screen as it looks right now,
    // in the shrunk world; the reloading food grid leaves it alone.
    const view = { x: Number.isFinite(this.viewX) ? this.viewX : cx, y: Number.isFinite(this.viewY) ? this.viewY : cy };
    at(view);
    this.keepClear = { x: view.x, y: view.y, r: ((1.05 * this.viewHalfDiag * this.scale) / Math.max(0.2, this.viewZoom)) * f };
    this.chunks.clear();
    this.fetching.clear();
    for (const s of this.spores) at(s);
    for (const b of this.blooms) at(b);
  }

  /** Outgrown enemies drift toward each other and merge into one clump of their summed mass. */
  private stepClumps(dt: number, instant = false): void {
    const c = this.config;
    if (this.settling > 0) return;
    const small = this.enemies.filter((e) => this.outgrown(e));
    if (small.length === 0) return;
    const range = c.clumpRange * this.scale;
    const pull = c.clumpPull * this.scale * dt;
    for (const a of small) {
      if (a.dying) continue;
      let best: Enemy | null = null;
      let bestD = range;
      for (const b of small) {
        if (b === a || b.dying) continue;
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
      if (!best) continue;
      if (bestD <= a.radius + best.radius) {
        // Merge: the clump keeps the mass of both and becomes harmless prey.
        const keep = a.units >= best.units ? a : best;
        const gone = keep === a ? best : a;
        keep.units = Math.hypot(keep.units, gone.units);
        keep.home = Math.hypot(keep.home, gone.home);
        if (keep.kind === 'hunter' || keep.kind === 'giant') keep.kind = 'prey';
        gone.dying = true;
        gone.alpha = 0;
        if (!instant) keep.pulse = 1;
        continue;
      }
      const step = Math.min(pull, bestD / 2);
      a.x += ((best.x - a.x) / bestD) * step;
      a.y += ((best.y - a.y) / bestD) * step;
    }
  }

  /**
   * Owner 2026-12-08: on a reorganize, outgrown food and enemies are already clumped when the view comes back,
   * instead of drifting together on screen. Runs the clump steps with an endless pull until nothing merges.
   */
  private clumpNow(): void {
    const settling = this.settling;
    this.settling = 0;
    for (let i = 0; i < 40; i++) {
      const before = this.nutrients.length + this.enemies.filter((e) => !e.dying).length;
      this.stepFoodClumps(1e6, true);
      if (this.config.massGrowth) this.stepClumps(1e6, true);
      if (this.nutrients.length + this.enemies.filter((e) => !e.dying).length === before) break;
    }
    this.settling = settling;
  }

  private startFuse(auto: boolean): void {
    this.phase = 'fusing';
    this.fuseTime = 0;
    this.firstFuseDone = true;
    for (const cell of this.cells) {
      cell.fuseFromX = cell.x;
      cell.fuseFromY = cell.y;
    }
    this.events.push({ type: 'fuseStart', auto });
  }

  private stepFusing(dt: number): void {
    const c = this.config;
    this.fuseTime += dt;
    const t = Math.min(1, this.fuseTime / c.fuseDuration);
    const e = t * t * (3 - 2 * t);
    const mainCell = this.main;
    for (const cell of this.cells) {
      if (cell.isMain) continue;
      if (cell.state === 'dying') {
        cell.deathTime += dt;
        cell.alpha = Math.max(0, 1 - cell.deathTime / c.deathDuration);
        continue;
      }
      cell.x = cell.fuseFromX + (mainCell.x - cell.fuseFromX) * e;
      cell.y = cell.fuseFromY + (mainCell.y - cell.fuseFromY) * e;
    }
    if (t >= 1) this.finishFuse();
  }

  private finishFuse(): void {
    const count = this.aliveCount;
    // Points are the number of duplicates squared: 1 duplicate = 1, 2 = 4, 3 = 9, 4 = 16, ...
    const duplicates = count - 1;
    const value = duplicates * duplicates;
    this.banked += value;
    this.level += 1;
    this.extraEaten = 0;
    const mainCell = this.main;
    // The mutation tree (entry 115): what waited bonds, then the kind most of the fused group carried
    // (healthy or toxic; a complex duplicate counts for both its kinds) is written as a new leaf.
    const leaf = this.leafToWrite();
    // The opening's reorganize writes no DNA (owner 2026-12-07).
    const intro = this.introFuse;
    const step = intro ? { leaf: null, complexes: [], final: null } : this.bondDNA(leaf);
    this.introFuse = false;
    const written: Mutation[] = step.leaf ? [mutationOfKind(step.leaf)] : [];
    const newHybrids = [...step.complexes.map((m) => m.name ?? m.kind), ...(step.final ? [step.final.name] : [])];
    this.engaged = null;
    // Mass adds up (owner 2026-12-07): the new main cell holds the summed mass of every cell fused, as its
    // new minimum; more duplicates fused, more mass.
    let mass = 0;
    for (const cell of this.cells) if (cell.state !== 'dying') mass += this.cellMass(cell);
    this.cells = [mainCell];
    mainCell.growth = this.config.fuseGrowth;
    mainCell.fed = 0;
    let crossed = true;
    if (this.thresholdsOn && intro) {
      // The opening's practice reorganize (owner 2026-12-08): the run starts at the same size as the lab,
      // the starting size, not the tutorial group's summed mass.
      this.mainTop = 0;
      const [lo, hi] = this.massRange(mainCell);
      const start = lo + (hi - lo) * this.config.startGrowth;
      this.setMass(mainCell, start);
      mainCell.radius = Math.sqrt(start) * this.scale;
      crossed = false;
    } else if (this.thresholdsOn) {
      // Mass thresholds (owner 2026-12-08): you keep all the mass as your new top; only passing the
      // threshold resets the scale (one threshold per reorganize at most).
      const r = reorganize(mass, this.top, this.era, this.massPlan);
      crossed = r.crossed;
      this.era = r.era;
      this.mainTop = r.top;
      if (r.crossed) {
        const f = Math.sqrt(r.factor);
        this.rescaleWorld(f, mainCell.x, mainCell.y);
        this.growthSteps.push(f);
        this.events.push({ type: 'rescale', x: mainCell.x, y: mainCell.y, f });
      }
      this.setMass(mainCell, r.mass);
      // At its top, but not over: it sheds only once a meal takes it over (else the gain would split off at once).
      if (mainCell.growth >= 1) { mainCell.growth = 1 - 1e-6; mainCell.fed = 0; }
      mainCell.radius = Math.sqrt(r.mass) * this.scale;
    } else if (this.config.massGrowth) {
      // You keep your size on screen and in the rules; the world shrinks around you instead, by how much
      // bigger the fused mass is than the cell you become. Nothing grows without bound.
      // The camera keeps you the same size on screen (the world rescales by f), then the slight mainScale
      // growth makes you look a little bigger. f > 1 (a lone cell) grows the world back a touch.
      const now = this.targetRadius(mainCell.growth) * this.mainScale;
      const f = now / this.scale / Math.sqrt(Math.max(1e-9, mass));
      if (Math.abs(f - 1) > 0.001) {
        this.rescaleWorld(f, mainCell.x, mainCell.y);
        this.growthSteps.push(f);
        this.events.push({ type: 'rescale', x: mainCell.x, y: mainCell.y, f });
      }
      mainCell.radius = now;
    }
    mainCell.pulse = 1.6;
    this.groupReady = false;
    this.readyTime = 0;
    if (this.tiersOn && crossed) {
      this.clumpNow();
      this.settling = SETTLE_AFTER_FUSE;
    }
    const final = this.banked >= this.config.goal || this.bossBeaten || this.bossLost;
    this.phase = final ? 'complete' : 'playing';
    this.events.push({ type: 'fuse', x: mainCell.x, y: mainCell.y, count, value, level: this.level, banked: this.banked, final, genes: written, hybrids: newHybrids, finalHybrid: step.final?.name ?? null, crossed });
  }
}

/** Distance from (px, py) to the segment (ax, ay)-(bx, by). */
function segDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const vx = bx - ax;
  const vy = by - ay;
  const len = vx * vx + vy * vy;
  const k = len > 0 ? Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / len)) : 0;
  return Math.hypot(px - (ax + vx * k), py - (ay + vy * k));
}
