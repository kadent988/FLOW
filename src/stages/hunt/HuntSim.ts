import { ALL_ATTRIBUTES, DEFAULT_HUNT, STATS, UPGRADES, type Attribute, type HuntConfig, type PreyKind, type PreySpecies } from './HuntConfig.js';
import { Seabed, distToFish } from './HuntSeabed.js';

/**
 * HUNT's rules, with no drawing code so they can be tested. The player's fish is steered by the
 * shared handling model; this simulation moves everything else.
 *
 * Loop (Phase 3, milestone 1; the specifics are PROPOSALS): swim through an endless ocean, catch
 * small schooling prey with your mouth to fill the food needed for the next evolution step
 * (bigger fish, more fins, brighter); predators stalk you, wind up and lunge in a straight line;
 * a bite costs health (the fish's vibrancy); at zero health the fish regresses ONE step and gets a
 * recovery window in which it cannot be bitten. Health returns slowly when left alone.
 */

/** State of the player's fish head, from the shared handling model. */
export interface FishInput {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** 0 to 1. */
  speedNorm: number;
  heading: number;
  /** True while the fish is out of the water (a leap). Defaults to "above y = 0". */
  airborne?: boolean;
}

export interface Prey {
  kind: PreyKind;
  /** Food for eating it. */
  food: number;
  /** Too big to eat before this step. */
  minStep: number;
  /** Health for eating it. */
  heal: number;
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Length in pixels. */
  length: number;
  school: number;
  /** Where in the school it likes to be, relative to the school centre (pixels). */
  slotX: number;
  slotY: number;
  /** Above 0 while frightened (seconds left). */
  fear: number;
  eaten: boolean;
  /** Fade-out after being eaten, 1 to 0. */
  alpha: number;
  /** The attribute it upgrades when eaten while an upgrade is ready (default speed). */
  upgrade?: Attribute;
  /** Nippers: darts in to nip the fish. */
  hostile?: boolean;
  /** Nippers: seconds left of backing off after a nip. */
  nip?: number;
}

/** A crab walking on the seabed. */
export interface Crab {
  id: number;
  x: number;
  y: number;
  /** Width in pixels. */
  size: number;
  /** Walking speed (pixels per second, signed: negative = left). */
  vx: number;
  /** Seconds until it changes its mind (walk, pause, turn). */
  timer: number;
  fear: number;
  eaten: boolean;
  alpha: number;
}

interface School {
  id: number;
  x: number;
  y: number;
  angle: number;
  cruise: number;
  low: boolean;
}

export type PredatorState = 'patrol' | 'stalk' | 'windup' | 'lunge' | 'rest' | 'sated';

export type PredatorSpecies = 'hunter' | 'shark' | 'eel' | 'ray';

/** The ability a spike kill of each enemy gives (owner rule; which ability is which is a proposal). */
export const KILL_ABILITY: Readonly<Record<PredatorSpecies, Attribute>> = { shark: 'jaws', hunter: 'menace', eel: 'shock', ray: 'barb' };

/** Every attribute at level 0. */
export function emptyLevels(): Record<Attribute, number> {
  const out = {} as Record<Attribute, number>;
  for (const a of ALL_ATTRIBUTES) out[a] = 0;
  return out;
}

/** How each kind of enemy hunts (numbers from the config). */
interface HuntParams {
  sight: number;
  stalkSpeed: number;
  turnRate: number;
  lungeRange: number;
  windup: number;
  lungeSpeed: number;
  lungeTime: number;
  damage: number;
}

export interface Predator {
  id: number;
  species: PredatorSpecies;
  /** Sharks: seconds of chasing left before it tires. */
  stamina: number;
  x: number;
  y: number;
  heading: number;
  speed: number;
  /** Length in pixels. */
  length: number;
  state: PredatorState;
  /** Seconds left in the current state (windup, lunge, rest, sated). */
  timer: number;
  wanderAngle: number;
  /** Killed (by the spike or the barb); removed at the end of the step. */
  dead?: boolean;
  /** Spike hits taken so far, and seconds before it can be hit again. */
  wounds?: number;
  hitGap?: number;
}

export type HuntEvent =
  | { type: 'eat'; x: number; y: number; food: number; crab?: boolean }
  | { type: 'bite'; x: number; y: number; health: number }
  | { type: 'regress'; x: number; y: number; step: number }
  | { type: 'evolve'; x: number; y: number; step: number }
  | { type: 'windup'; x: number; y: number }
  | { type: 'lunge'; x: number; y: number }
  | { type: 'top' }
  | { type: 'burst'; x: number; y: number }
  | { type: 'burstReady' }
  | { type: 'unlock'; ability: 'burst' }
  | { type: 'primed'; x: number; y: number }
  | { type: 'upgrade'; x: number; y: number; attribute: Attribute; level: number; kill?: boolean }
  | { type: 'stab'; x: number; y: number; species: PredatorSpecies | 'nipper'; killed: boolean }
  | { type: 'barb'; x: number; y: number }
  | { type: 'nip'; x: number; y: number }
  | { type: 'curl'; x: number; y: number }
  | { type: 'curlReady' }
  | { type: 'block'; x: number; y: number };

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

/** Smooth value noise in [0, 1] along one axis, from a seed (no state). */
function noise1(x: number, seed: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const h = (n: number): number => {
    const v = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const u = f * f * (3 - 2 * f);
  return h(i) + (h(i + 1) - h(i)) * u;
}

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class HuntSim {
  readonly config: HuntConfig;
  /** Evolution step, 0 up to config.stepFood.length (the top). */
  step = 0;
  /** Food eaten toward the next step. */
  food = 0;
  /** 1 = vivid and healthy, 0 = about to regress. */
  health = 1;
  /** Seconds left of the recovery window after a regression (cannot be bitten). */
  recovery = 0;
  /** Seconds since the last bite (health only returns after a while). */
  sinceBite = 99;
  prey: Prey[] = [];
  predators: Predator[] = [];
  crabs: Crab[] = [];
  /** Eels in their dens and the small life on the seabed. */
  readonly seabed: Seabed;
  time = 0;
  /** Half the screen diagonal and half its width, in screen units; spawning happens beyond the screen. */
  viewHalfDiag = 1000;
  viewHalfW = 900;
  /** Camera zoom set by the stage (below 1 = zoomed out); spawning stays just beyond what is visible. */
  viewZoom = 1;

  /** Burst push (pixels per second) added on top of the handling, and seconds until the next burst. */
  burstVx = 0;
  burstVy = 0;
  burstCooldown = 0;

  /** Upgrade points (food eaten) not yet spent, and the level of each attribute (0 to upgradeMax). */
  upgradePoints = 0;
  levels: Record<Attribute, number> = emptyLevels();
  /** Seconds left curled up (right click; blocks every attack), and until the curl can be used again. */
  curling = 0;
  curlCooldown = 0;

  /** Current fish position (the head), copied from the input each step. */
  fishX = 0;
  fishY = 0;
  fishHeading = 0;

  private scale = 1;
  private rng: () => number;
  private nextId = 1;
  private schools: School[] = [];
  private events: HuntEvent[] = [];
  private topAnnounced = false;
  private seabedFresh = true;

  constructor(seed = 1, config: Partial<HuntConfig> = {}) {
    this.config = { ...DEFAULT_HUNT, ...config };
    this.rng = mulberry32(seed);
    const sim = this;
    this.seabed = new Seabed({
      config: this.config,
      get scale() {
        return sim.scale;
      },
      floorAt: (x) => sim.floorAt(x),
      rng: () => sim.rng(),
      newId: () => sim.nextId++,
      offscreenX: () => sim.ringPoint().x,
      hurt: (amount) => sim.hurt(amount),
      eat: (food, x, y, kind) => sim.gainFood(food, x, y, false, undefined, kind === 'shrimp' ? 'swift' : kind === 'flatfish' ? 'growth' : undefined),
      tell: (type, x, y) => sim.events.push({ type, x, y }),
    });
  }

  /** Number of evolution steps above the first (the top step). */
  get topStep(): number {
    return this.config.stepFood.length;
  }

  /** Food needed for the next step (Infinity at the top). */
  get foodNeeded(): number {
    return this.config.stepFood[this.step] ?? Infinity;
  }

  /** Depth of the seabed in pixels (the surface is y = 0). */
  get depth(): number {
    return this.config.depth * this.scale;
  }

  /** The band of water that prey and predators stay in (pixels). */
  get bandTop(): number {
    return this.config.surfaceMargin * this.scale;
  }

  /** The deepest the water gets anywhere (pixels, minus the margin). */
  get bandBottom(): number {
    return (this.config.depth - this.config.bottomMargin) * this.scale;
  }

  /**
   * Height of the seabed at x (pixels; larger = deeper). It rises and falls in long ridges and
   * shorter mounds, so the ocean is deeper in some places than others. The same everywhere for
   * everyone (it does not depend on the seed), so drawing and rules agree.
   */
  floorAt(x: number): number {
    const c = this.config;
    const u = x / this.scale;
    const relief = 0.62 * noise1(u / 1700, 1) + 0.28 * noise1(u / 520, 2) + 0.1 * noise1(u / 140, 3);
    return (c.depth - c.seabedRelief * relief) * this.scale;
  }

  /** The lowest point (pixels) prey and predators may go at x. */
  bottomAt(x: number): number {
    return this.floorAt(x) - this.config.bottomMargin * this.scale;
  }

  /** Where a new game starts (pixels). */
  get startY(): number {
    return this.config.depth * this.config.startDepth * this.scale;
  }

  /** Fish length in pixels at the current step. */
  get fishLength(): number {
    return this.config.fishLength * (1 + this.config.lengthPerStep * this.step) * this.scale;
  }

  /** Upgrades bought with points so far (kill abilities do not count). */
  get upgradeCount(): number {
    let n = 0;
    for (const a of UPGRADES) n += this.levels[a];
    return n;
  }

  /** Highest level of an attribute. */
  maxLevel(a: Attribute): number {
    return STATS.includes(a) ? this.config.statMax : this.config.upgradeMax;
  }

  /** Points the next upgrade costs. */
  get upgradeCost(): number {
    return this.config.upgradeCost + this.config.upgradeCostGrowth * this.upgradeCount;
  }

  /** True when enough points are saved: the next thing eaten picks the upgrade. */
  get primed(): boolean {
    return UPGRADES.some((a) => this.levels[a] < this.maxLevel(a)) && this.upgradePoints >= this.upgradeCost;
  }

  /** Extra push from the speed upgrade, as a fraction of the swimming speed (the stage adds it on top of the handling). */
  get speedBoost(): number {
    return this.config.speedPerLevel * this.levels.speed + this.config.swiftPerLevel * this.levels.swift;
  }

  /** True while curled up (blocks every attack). */
  get curled(): boolean {
    return this.curling > 0;
  }

  /** The curl is known and recharged. */
  get curlReady(): boolean {
    return this.levels.curl > 0 && this.curling <= 0 && this.curlCooldown <= 0;
  }

  /**
   * Right mouse button (crab ability): the fish curls up for a moment and every bite, jab, sting and
   * nip glances off. Returns whether it started.
   */
  requestCurl(): boolean {
    const c = this.config;
    if (!this.curlReady) return false;
    const lv = this.levels.curl;
    this.curling = c.curlTime + c.curlTimePerLevel * (lv - 1);
    this.curlCooldown = Math.max(1, c.curlCooldown - c.curlCooldownPerLevel * (lv - 1));
    this.events.push({ type: 'curl', x: this.fishX, y: this.fishY });
    return true;
  }

  /** Speed (0–1 of top speed) the spike needs to kill. */
  get stabSpeedNeeded(): number {
    const c = this.config;
    return Math.max(0.1, c.stabSpeed - c.stabSpeedPerLevel * (this.levels.stab - 1));
  }

  /** How far the spike reaches in front of the head (pixels); the drawing uses the same length. */
  get spikeLength(): number {
    return this.levels.stab > 0 ? this.fishLength * (0.1 + 0.07 * this.levels.stab) : 0;
  }

  /** True when the fish knows the burst and it has recharged. */
  get burstReady(): boolean {
    return this.hasBurst && this.burstCooldown <= 0;
  }

  /** Whether the fish has learned the burst at all (with its first speed upgrade, from schooling prey). */
  get hasBurst(): boolean {
    return this.levels.speed >= 1;
  }

  /**
   * Left mouse button: a burst of speed along the fish's heading, pushed ON TOP of normal swimming
   * (owner-approved: abilities may push the fish beyond the shared handling, which itself stays
   * unchanged). It fades over a fraction of a second, then needs to recharge. Returns whether it started.
   */
  requestBurst(heading: number): boolean {
    const c = this.config;
    if (!this.burstReady) return false;
    const above = this.levels.speed - 1;
    const speed = c.burstSpeed * this.scale * (1 + c.burstPerStep * above);
    this.burstVx = Math.cos(heading) * speed;
    this.burstVy = Math.sin(heading) * speed;
    const span = Math.max(1, c.upgradeMax - 1);
    this.burstCooldown = c.burstCooldown + (c.burstCooldownMin - c.burstCooldown) * Math.min(1, above / span);
    this.events.push({ type: 'burst', x: this.fishX, y: this.fishY });
    return true;
  }

  resize(width: number, height: number, scale: number): void {
    this.scale = scale;
    this.viewHalfDiag = Math.hypot(width, height) / 2 / Math.max(1e-6, scale);
    this.viewHalfW = width / 2 / Math.max(1e-6, scale);
  }

  reset(x: number, y: number): void {
    this.step = 0;
    this.food = 0;
    this.health = 1;
    this.recovery = 0;
    this.sinceBite = 99;
    this.prey = [];
    this.predators = [];
    this.crabs = [];
    this.seabed.clear();
    this.schools = [];
    this.events = [];
    this.time = 0;
    this.topAnnounced = false;
    this.seabedFresh = true;
    this.burstVx = 0;
    this.burstVy = 0;
    this.burstCooldown = 0;
    this.upgradePoints = 0;
    this.levels = emptyLevels();
    this.curling = 0;
    this.curlCooldown = 0;
    this.fishX = x;
    this.fishY = y;
  }

  /** True when the fish is above the surface (leaping): nothing can bite or be eaten. */
  get airborne(): boolean {
    return this.fishY < 0;
  }

  drainEvents(): HuntEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Horizontal distance from the fish (pixels) beyond which nothing is on screen; spawning happens there. */
  spawnRadius(): number {
    return (this.config.spawnFactor * this.viewHalfW * this.scale) / Math.max(0.2, this.viewZoom);
  }

  update(dt: number, fish: FishInput): void {
    if (!(dt > 0)) return;
    this.time += dt;
    this.fishX = fish.x;
    this.fishY = fish.y;
    this.fishHeading = fish.heading;

    this.recovery = Math.max(0, this.recovery - dt);
    this.sinceBite += dt;
    const fade = Math.exp(-this.config.burstFade * dt);
    this.burstVx *= fade;
    this.burstVy *= fade;
    if (this.burstCooldown > 0) {
      this.burstCooldown = Math.max(0, this.burstCooldown - dt);
      if (this.burstCooldown === 0 && this.hasBurst) this.events.push({ type: 'burstReady' });
    }
    const c0 = this.config;
    if (this.curling > 0) this.curling = Math.max(0, this.curling - dt);
    else if (this.curlCooldown > 0) {
      this.curlCooldown = Math.max(0, this.curlCooldown - dt);
      if (this.curlCooldown === 0 && this.levels.curl > 0) this.events.push({ type: 'curlReady' });
    }
    if (this.sinceBite > c0.regenDelay) this.health = Math.min(1, this.health + c0.regenRate * (1 + c0.vitalityPerLevel * this.levels.vitality) * dt);
    // Vitality (seahorse): a steady heal that never waits.
    if (this.levels.vitality > 0) this.health = Math.min(1, this.health + c0.vitalityHeal * this.levels.vitality * dt);

    this.populate();
    this.updateSchools(dt);
    this.updatePrey(dt, fish);
    this.updatePredators(dt, fish);
    this.updateCrabs(dt, fish);
    const airborne = this.isAirborne(fish);
    const far = (this.config.despawnFactor * this.viewHalfW * this.scale) / Math.max(0.2, this.viewZoom);
    this.seabed.update(dt, { x: fish.x, y: fish.y, vx: fish.vx, vy: fish.vy, heading: fish.heading, length: this.fishLength, vulnerable: !airborne && this.recovery <= 0, airborne }, far * 0.95, this.seabedFresh, this.crabs);
    this.seabedFresh = false;
    this.eatPrey(fish);
  }

  // --- Spawning ------------------------------------------------------------------------------

  private predatorTarget(): number {
    const c = this.config;
    return Math.min(c.predatorMax, Math.floor(c.predatorBase + c.predatorPerStep * this.step));
  }

  private eelTarget(): number {
    const c = this.config;
    return this.step < c.swimEelFromStep ? 0 : c.swimEelMax;
  }

  private rayTarget(): number {
    const c = this.config;
    return this.step < c.rayFromStep ? 0 : c.rayMax;
  }

  private sharkTarget(): number {
    const c = this.config;
    return this.step < c.sharkFromStep ? 0 : Math.min(c.sharkMax, 1 + Math.floor((this.step - c.sharkFromStep) / 2));
  }

  private ringPoint(): { x: number; y: number } {
    // Seen from the side: beyond the left or right edge of the screen, at any depth in the water.
    const inner = this.spawnRadius();
    const side = this.rng() < 0.5 ? -1 : 1;
    const x = this.fishX + side * inner * (1 + 0.5 * this.rng());
    return { x, y: this.bandTop + (this.bottomAt(x) - this.bandTop) * this.rng() };
  }

  /** Keep prey schools and predators around the player; drop those left far behind. */
  private populate(): void {
    const c = this.config;
    const far = (c.despawnFactor * this.viewHalfW * this.scale) / Math.max(0.2, this.viewZoom);
    const near = (o: { x: number; y: number }): boolean => Math.abs(o.x - this.fishX) < far;
    this.prey = this.prey.filter((p) => (p.eaten ? p.alpha > 0 : near(p)));
    this.predators = this.predators.filter(near);
    this.crabs = this.crabs.filter((k) => (k.eaten ? k.alpha > 0 : near(k)));
    this.schools = this.schools.filter((s) => this.prey.some((p) => p.school === s.id && !p.eaten));

    let alive = this.prey.filter((p) => !p.eaten).length;
    // At the very start, fill the area around the fish (but not right on top of it); afterwards
    // only spawn beyond the screen, so nothing pops in where the player can see.
    const first = this.time <= 1e-9 || this.prey.length === 0;
    let guard = 0;
    while (alive < c.preyCount && guard++ < 40) alive += this.spawnSchool(first && this.schools.length < 3);
    guard = 0;
    const count = (s: PredatorSpecies): number => this.predators.filter((q) => q.species === s).length;
    while (count('hunter') < this.predatorTarget() && guard++ < 10) this.spawnPredator();
    guard = 0;
    while (count('shark') < this.sharkTarget() && guard++ < 10) this.spawnPredator(undefined, undefined, 'shark');
    guard = 0;
    while (count('eel') < this.eelTarget() && guard++ < 10) this.spawnPredator(undefined, undefined, 'eel');
    guard = 0;
    while (count('ray') < this.rayTarget() && guard++ < 10) this.spawnPredator(undefined, undefined, 'ray');
    guard = 0;
    while (this.crabs.filter((k) => !k.eaten).length < c.crabCount && guard++ < 20) {
      // Only where there is room on the ground (otherwise tried again next frame).
      const want = first ? this.fishX + (this.rng() * 2 - 1) * this.spawnRadius() * 1.4 : this.ringPoint().x;
      const at = this.seabed.freeX(want, Seabed.crabHalf(c.fishLength * this.scale * c.crabSize[1]), this.crabs);
      if (at === null) break;
      this.spawnCrab(first, at);
    }
  }

  private pickSpecies(): PreySpecies {
    const list = this.config.species;
    const total = list.reduce((t, s) => t + s.weight, 0);
    let r = this.rng() * total;
    for (const s of list) {
      r -= s.weight;
      if (r <= 0) return s;
    }
    return list[list.length - 1] as PreySpecies;
  }

  /** Add a crab on the seabed: anywhere around the fish at the start, otherwise beyond the screen. */
  spawnCrab(anywhere = false, x?: number): Crab {
    const c = this.config;
    let at = x;
    if (at === undefined) {
      if (anywhere) {
        const span = this.spawnRadius() * 1.4;
        at = this.fishX + (this.rng() * 2 - 1) * span;
      } else at = this.ringPoint().x;
    }
    const [lo, hi] = c.crabSize;
    const size = c.fishLength * this.scale * (lo + (hi - lo) * this.rng());
    at = this.seabed.freeX(at, Seabed.crabHalf(size), this.crabs) ?? at; // squeezed in if there is no room: pushed aside
    const crab: Crab = { id: this.nextId++, x: at, y: this.floorAt(at) - size * 0.3, size, vx: 0, timer: this.rng() * 2, fear: 0, eaten: false, alpha: 1 };
    this.crabs.push(crab);
    return crab;
  }

  private updateCrabs(dt: number, fish: FishInput): void {
    const c = this.config;
    for (const k of this.crabs) {
      if (k.eaten) {
        k.alpha = Math.max(0, k.alpha - dt * 4);
        continue;
      }
      k.timer -= dt;
      const dx = k.x - fish.x;
      if (Math.hypot(dx, k.y - fish.y) < c.crabFleeRange * this.scale) k.fear = 1;
      k.fear = Math.max(0, k.fear - dt * 0.7);
      if (k.fear > 0) {
        k.vx = Math.sign(dx || 1) * c.crabFleeSpeed * this.scale;
      } else if (k.timer <= 0) {
        // Wander: walk a bit one way or the other, or stop for a moment.
        const r = this.rng();
        k.vx = r < 0.35 ? 0 : (r < 0.67 ? -1 : 1) * c.crabSpeed * this.scale * (0.6 + 0.8 * this.rng());
        k.timer = 0.8 + 2.5 * this.rng();
      }
      k.x += k.vx * dt;
      k.y = this.floorAt(k.x) - k.size * 0.3;
    }
  }

  /** Spawn one school; returns how many prey it made. */
  spawnSchool(nearby = false, species?: PreySpecies): number {
    const c = this.config;
    const sp = species ?? this.pickSpecies();
    const at = nearby
      ? (() => {
          const a = this.rng() * Math.PI * 2;
          const r = (250 + 250 * this.rng()) * this.scale;
          const x = this.fishX + Math.cos(a) * r;
          return { x, y: this.clampBand(x, this.fishY + Math.sin(a) * r) };
        })()
      : this.ringPoint();
    if (sp.low && !nearby) at.y = this.bottomAt(at.x) - 350 * this.scale * this.rng();
    const school: School = { id: this.nextId++, x: at.x, y: at.y, angle: this.rng() * Math.PI * 2, cruise: sp.cruise ?? 1, low: !!sp.low };
    this.schools.push(school);
    const [lo, hi] = sp.school;
    const n = lo + Math.floor(this.rng() * (hi - lo + 1));
    const [l0, l1] = sp.length;
    const base = c.fishLength * (1 + c.preyGrowthPerStep * this.step) * this.scale;
    const length = base * (l0 + (l1 - l0) * this.rng());
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const r = c.schoolRadius * this.scale * Math.sqrt(this.rng());
      this.prey.push({
        kind: sp.kind,
        food: sp.food,
        minStep: sp.minStep ?? 0,
        heal: sp.heal ?? c.eatHeal,
        id: this.nextId++,
        x: at.x + Math.cos(a) * r,
        y: at.y + Math.sin(a) * r,
        vx: 0,
        vy: 0,
        length: length * (0.85 + 0.3 * this.rng()),
        school: school.id,
        slotX: Math.cos(a) * r,
        slotY: Math.sin(a) * r,
        fear: 0,
        eaten: false,
        alpha: 1,
        upgrade: sp.upgrade,
        hostile: !!sp.hostile,
        nip: 0,
      });
    }
    return n;
  }

  /** Add a predator (beyond the screen unless a position is given). */
  spawnPredator(x?: number, y?: number, species: PredatorSpecies = 'hunter'): Predator {
    const c = this.config;
    const at = x !== undefined && y !== undefined ? { x, y } : this.ringPoint();
    // Rays live near the seabed.
    if (species === 'ray' && (x === undefined || y === undefined)) at.y = this.bottomAt(at.x) - c.rayHeight * this.scale * this.rng() * 0.8;
    const [lo, hi] = species === 'shark' ? c.sharkSize : species === 'eel' ? c.swimEelSize : species === 'ray' ? c.raySize : c.predatorSize;
    const p: Predator = {
      id: this.nextId++,
      species,
      stamina: c.sharkStamina,
      x: at.x,
      y: at.y,
      heading: this.rng() * Math.PI * 2,
      speed: 0,
      length: this.fishLength * (lo + (hi - lo) * this.rng()),
      state: 'patrol',
      timer: 0,
      wanderAngle: this.rng() * Math.PI * 2,
    };
    this.predators.push(p);
    return p;
  }

  private clampBand(x: number, y: number): number {
    return Math.max(this.bandTop, Math.min(this.bottomAt(x), y));
  }

  // --- Prey ------------------------------------------------------------------------------------

  private updateSchools(dt: number): void {
    for (const s of this.schools) {
      const sp = this.config.schoolSpeed * this.scale * s.cruise;
      s.angle += (this.rng() - 0.5) * 2 * 0.8 * Math.sqrt(dt);
      // The school's centre follows its members a little, so a scattered school regroups where its fish are.
      const members = this.prey.filter((p) => p.school === s.id && !p.eaten);
      if (members.length > 0) {
        let mx = 0;
        let my = 0;
        for (const p of members) {
          mx += p.x - p.slotX;
          my += p.y - p.slotY;
        }
        mx /= members.length;
        my /= members.length;
        const pull = 1 - Math.exp(-0.8 * dt);
        s.x += (mx - s.x) * pull;
        s.y += (my - s.y) * pull;
      }
      // Keep the school in the water: turn back toward level swimming near the surface or the seabed.
      const room = this.config.schoolRadius * this.scale * 1.5;
      const top = s.low ? Math.max(this.bandTop, this.bottomAt(s.x) - 500 * this.scale) : this.bandTop;
      if ((s.y < top + room && Math.sin(s.angle) < 0) || (s.y > this.bottomAt(s.x) - room && Math.sin(s.angle) > 0)) s.angle = -s.angle;
      s.x += Math.cos(s.angle) * sp * dt;
      s.y = this.clampBand(s.x, s.y + Math.sin(s.angle) * sp * dt);
    }
  }

  private updatePrey(dt: number, fish: FishInput): void {
    const c = this.config;
    const fleeBase = c.preyFleeSpeed * this.scale;
    const fleeMul = new Map(c.species.map((s) => [s.kind, s.flee]));
    const fleeRange = c.preyFleeRange * this.scale;
    const schools = new Map(this.schools.map((s) => [s.id, s]));
    for (const p of this.prey) {
      if (p.eaten) {
        p.alpha = Math.max(0, p.alpha - dt * 4);
        continue;
      }
      const dx = p.x - fish.x;
      const dy = p.y - fish.y;
      const d = Math.hypot(dx, dy);
      if (p.hostile) {
        p.nip = Math.max(0, (p.nip ?? 0) - dt);
        const vulnerable = this.recovery <= 0 && !this.isAirborne(fish);
        if (p.nip <= 0 && vulnerable && d < c.nipperSight * this.scale) {
          // Darts at the fish's body (a little behind the head), nips once, then backs off.
          const L = this.fishLength;
          const bx = fish.x - Math.cos(fish.heading) * L * 0.3;
          const by = fish.y - Math.sin(fish.heading) * L * 0.3;
          const a = Math.atan2(by - p.y, bx - p.x) + Math.sin(this.time * 5 + p.id) * 0.25;
          const sp = c.nipperSpeed * this.scale;
          const blend = 1 - Math.exp(-7 * dt);
          p.vx += (Math.cos(a) * sp - p.vx) * blend;
          p.vy += (Math.sin(a) * sp - p.vy) * blend;
          p.x += p.vx * dt;
          p.y = this.clampBand(p.x, p.y + p.vy * dt);
          if (distToFish(fish, L, p.x, p.y) < L * 0.14 + p.length * 0.25) {
            p.nip = c.nipperRest;
            p.fear = c.nipperRest;
            this.events.push({ type: 'nip', x: p.x, y: p.y });
            this.hurt(c.nipperDamage);
            if (this.levels.barb > 0 && !this.curled) {
              // The barb stings it to death.
              p.eaten = true;
              this.events.push({ type: 'barb', x: p.x, y: p.y });
            }
          }
          continue;
        }
        if (p.nip > 0) p.fear = Math.max(p.fear, 0.3);
      } else if (d < fleeRange) p.fear = 0.8 + 0.6 * this.rng();
      // Predators frighten prey too.
      for (const q of this.predators) {
        if (Math.hypot(p.x - q.x, p.y - q.y) < fleeRange * 0.8) p.fear = Math.max(p.fear, 0.6);
      }
      p.fear = Math.max(0, p.fear - dt);
      let wantX: number;
      let wantY: number;
      if (p.fear > 0 && d < fleeRange * 2) {
        // Dart away from the fish, with a sideways jink so they scatter rather than run in a line.
        const a = Math.atan2(dy, dx) + Math.sin(this.time * 7 + p.id) * 0.7;
        const flee = fleeBase * (fleeMul.get(p.kind) ?? 1);
        wantX = Math.cos(a) * flee;
        wantY = Math.sin(a) * flee;
      } else {
        const s = schools.get(p.school);
        if (!s) continue;
        const tx = s.x + p.slotX - p.x;
        const ty = s.y + p.slotY - p.y;
        const cruise = c.schoolSpeed * this.scale * s.cruise;
        wantX = Math.cos(s.angle) * cruise + tx * 2.2;
        wantY = Math.sin(s.angle) * cruise + ty * 2.2;
      }
      const blend = 1 - Math.exp(-6 * dt);
      p.vx += (wantX - p.vx) * blend;
      p.vy += (wantY - p.vy) * blend;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      const bottom = this.bottomAt(p.x);
      if (p.y < this.bandTop || p.y > bottom) {
        p.y = this.clampBand(p.x, p.y);
        p.vy *= -0.4;
      }
    }
  }

  /** The mouth is just in front of the head. */
  private mouth(fish: FishInput): { x: number; y: number } {
    const reach = this.config.mouthReach * this.fishLength * (1 + this.config.jawsPerLevel * this.levels.jaws);
    return { x: fish.x + Math.cos(fish.heading) * reach, y: fish.y + Math.sin(fish.heading) * reach };
  }

  private isAirborne(fish: FishInput): boolean {
    return fish.airborne ?? fish.y < 0;
  }

  private eatPrey(fish: FishInput): void {
    if (this.isAirborne(fish)) return; // leaping out of the water
    const m = this.mouth(fish);
    const bite = this.fishLength * 0.16 * (1 + this.config.jawsPerLevel * this.levels.jaws);
    for (const p of this.prey) {
      if (p.eaten || this.step < p.minStep) continue;
      if (Math.hypot(p.x - m.x, p.y - m.y) > bite + p.length * 0.3) continue;
      p.eaten = true;
      this.gainFood(p.food, p.x, p.y, false, p.heal, p.upgrade ?? 'speed');
    }
    for (const k of this.crabs) {
      if (k.eaten) continue;
      if (Math.hypot(k.x - m.x, k.y - m.y) > bite + k.size * 0.4) continue;
      k.eaten = true;
      this.gainFood(this.config.crabFood, k.x, k.y, true, undefined, 'curl');
    }
  }

  /**
   * Eating gives food toward the next step (and a little health); enough food evolves the fish. It also
   * gives upgrade points; if an upgrade was already ready, what was just eaten (`source`) decides which
   * attribute it goes to (an attribute at its maximum leaves the upgrade waiting).
   */
  private gainFood(amount: number, x: number, y: number, crab: boolean, heal = this.config.eatHeal, source?: Attribute): void {
    const c = this.config;
    this.health = Math.min(1, this.health + heal * (1 + c.vitalityPerLevel * this.levels.vitality));
    this.events.push({ type: 'eat', x, y, food: amount, crab });
    if (source && this.primed && this.levels[source] < this.maxLevel(source)) {
      this.upgradePoints -= this.upgradeCost;
      this.levels[source]++;
      this.events.push({ type: 'upgrade', x: this.fishX, y: this.fishY, attribute: source, level: this.levels[source] });
      if (source === 'speed' && this.levels.speed === 1) this.events.push({ type: 'unlock', ability: 'burst' });
    }
    const wasPrimed = this.primed;
    this.upgradePoints += amount;
    if (!wasPrimed && this.primed) this.events.push({ type: 'primed', x: this.fishX, y: this.fishY });
    // Growth (flatfish): more food toward evolving.
    amount *= 1 + c.growthPerLevel * this.levels.growth;
    if (this.step >= this.topStep) return;
    this.food += amount;
    if (this.food < this.foodNeeded) return;
    this.food -= this.foodNeeded;
    this.step++;
    this.events.push({ type: 'evolve', x: this.fishX, y: this.fishY, step: this.step });
    if (this.step >= this.topStep) {
      this.food = 0;
      if (!this.topAnnounced) this.events.push({ type: 'top' });
      this.topAnnounced = true;
    }
  }

  // --- Predators ---------------------------------------------------------------------------

  /** How this kind of enemy hunts (the menace ability makes them all notice the fish later). */
  huntParams(species: PredatorSpecies): HuntParams {
    const c = this.config;
    const blind = Math.max(0.4, 1 - c.menacePerLevel * this.levels.menace);
    switch (species) {
      case 'shark':
        return { sight: c.sharkSight * blind, stalkSpeed: c.sharkSpeed, turnRate: c.sharkTurnRate, lungeRange: c.lungeRange, windup: c.lungeWindup, lungeSpeed: c.lungeSpeed, lungeTime: c.lungeTime, damage: c.sharkDamage };
      case 'eel':
        return { sight: c.swimEelSight * blind, stalkSpeed: c.swimEelSpeed, turnRate: c.swimEelTurnRate, lungeRange: c.swimEelLungeRange, windup: c.swimEelWindup, lungeSpeed: c.swimEelLungeSpeed, lungeTime: c.swimEelLungeTime, damage: c.swimEelDamage };
      case 'ray':
        return { sight: c.raySight * blind, stalkSpeed: c.raySpeed, turnRate: c.rayTurnRate, lungeRange: c.rayLungeRange, windup: c.rayWindup, lungeSpeed: c.rayLungeSpeed, lungeTime: c.rayLungeTime, damage: c.rayDamage };
      default:
        return { sight: c.predatorSight * blind, stalkSpeed: c.predatorStalkSpeed, turnRate: c.predatorTurnRate, lungeRange: c.lungeRange, windup: c.lungeWindup, lungeSpeed: c.lungeSpeed, lungeTime: c.lungeTime, damage: c.biteDamage };
    }
  }

  private updatePredators(dt: number, fish: FishInput): void {
    const c = this.config;
    const sc = this.scale;
    for (const q of this.predators) {
      if (q.dead) continue;
      if (q.hitGap) q.hitGap = Math.max(0, q.hitGap - dt);
      const hp = this.huntParams(q.species);
      const dx = fish.x - q.x;
      const dy = fish.y - q.y;
      const dist = Math.hypot(dx, dy);
      const toFish = Math.atan2(dy, dx);
      q.timer = Math.max(0, q.timer - dt);
      let wantHeading = q.heading;
      let wantSpeed = c.predatorPatrolSpeed * sc;
      const shark = q.species === 'shark';
      let turnRate = hp.turnRate;
      const sight = hp.sight * sc;

      switch (q.state) {
        case 'patrol':
          q.wanderAngle += (this.rng() - 0.5) * 2 * 0.9 * Math.sqrt(dt);
          // Patrol mostly level, the way big fish cruise.
          q.wanderAngle = Math.atan2(Math.sin(q.wanderAngle) * 0.5, Math.cos(q.wanderAngle));
          wantHeading = q.wanderAngle;
          // Eels snake along; rays glide back down toward the seabed.
          if (q.species === 'eel') wantHeading += Math.sin(this.time * 2.6 + q.id) * 0.7;
          if (q.species === 'ray' && q.y < this.bottomAt(q.x) - c.rayHeight * sc) wantHeading = Math.atan2(0.5, Math.cos(q.wanderAngle) >= 0 ? 1 : -1);
          if (shark) q.stamina = Math.min(c.sharkStamina, q.stamina + dt * 3);
          if (dist < sight && this.recovery <= 0) q.state = 'stalk';
          break;
        case 'stalk':
          wantHeading = toFish + (q.species === 'eel' ? Math.sin(this.time * 4 + q.id) * 0.35 : 0);
          wantSpeed = hp.stalkSpeed * sc;
          if (shark) q.stamina -= dt;
          if (shark && q.stamina <= 0) {
            // Worn out: it turns away and leaves you alone for a while.
            q.state = 'sated';
            q.timer = c.sharkTired;
            q.stamina = c.sharkStamina;
          } else if (dist > sight * 1.4 || this.recovery > 0) q.state = 'patrol';
          else if (dist < hp.lungeRange * sc + q.length * 0.3 && Math.abs(wrapAngle(toFish - q.heading)) < 0.6) {
            q.state = 'windup';
            q.timer = hp.windup;
            this.events.push({ type: 'windup', x: q.x, y: q.y });
          }
          break;
        case 'windup':
          // Draws back slightly and aims; the aim locks when the lunge starts.
          wantHeading = toFish;
          wantSpeed = 0;
          turnRate *= 1.5;
          if (q.timer <= 0) {
            q.state = 'lunge';
            q.timer = hp.lungeTime;
            // Aim where the fish will be in a moment, then commit to a straight line.
            const lead = 0.18;
            q.heading = Math.atan2(fish.y + fish.vy * lead - q.y, fish.x + fish.vx * lead - q.x);
            q.speed = hp.lungeSpeed * sc;
            this.events.push({ type: 'lunge', x: q.x, y: q.y });
          }
          break;
        case 'lunge':
          wantSpeed = hp.lungeSpeed * sc;
          turnRate = 0; // straight line: this is what makes a well-timed swerve work
          if (q.timer <= 0) {
            q.state = 'rest';
            q.timer = c.predatorRest;
          }
          break;
        case 'rest':
          wantSpeed = c.predatorPatrolSpeed * sc * 0.5;
          if (q.timer <= 0) q.state = 'patrol';
          break;
        case 'sated':
          // Swims away from the fish for a while.
          wantHeading = toFish + Math.PI;
          if (q.timer <= 0) q.state = 'patrol';
          break;
      }

      const diff = wrapAngle(wantHeading - q.heading);
      const maxTurn = turnRate * dt;
      q.heading = wrapAngle(q.heading + Math.max(-maxTurn, Math.min(maxTurn, diff)));
      const accel = q.state === 'lunge' ? 1 : 1 - Math.exp(-2.5 * dt);
      q.speed += (wantSpeed - q.speed) * accel;
      q.x += Math.cos(q.heading) * q.speed * dt;
      q.y += Math.sin(q.heading) * q.speed * dt;
      // Predators cannot leave the water: at the surface or the seabed they level out.
      if (q.y < this.bandTop || q.y > this.bottomAt(q.x)) {
        q.y = this.clampBand(q.x, q.y);
        q.heading = Math.atan2(0, Math.cos(q.heading) || 1);
        q.wanderAngle = q.heading;
      }

      this.checkStab(q, fish);
      if (!q.dead) this.checkBarb(q, fish);
      if (!q.dead) this.checkBite(q, fish, hp.damage);
    }
    this.predators = this.predators.filter((q) => !q.dead);
    this.keepPredatorsApart();
  }

  /** Predators do not swim through each other: overlapping bodies are eased apart (a lunge is never pushed). */
  private keepPredatorsApart(): void {
    const list = this.predators;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        const a = list[i] as Predator;
        const b = list[j] as Predator;
        const dx = b.x - a.x;
        const dy = (b.y - a.y) * 1.8; // bodies are long and low
        const d = Math.hypot(dx, dy) || 1;
        const need = (a.length + b.length) * 0.42;
        if (d >= need) continue;
        const push = (need - d) * 0.5;
        const sa = a.state === 'lunge' ? 0 : b.state === 'lunge' ? 1 : 0.5;
        a.x -= (dx / d) * push * 2 * sa;
        a.y -= ((dy / d) * push * 2 * sa) / 1.8;
        b.x += (dx / d) * push * 2 * (1 - sa);
        b.y += ((dy / d) * push * 2 * (1 - sa)) / 1.8;
        for (const q of [a, b]) q.y = this.clampBand(q.x, q.y);
      }
    }
  }

  /** Distance from a point to an enemy's body (pixels). Rays are a broad disc; the others a line from the head back. */
  private bodyDist(q: Predator, x: number, y: number): number {
    if (q.species === 'ray') return Math.max(0, Math.hypot(x - q.x, (y - q.y) * 1.6) - q.length * 0.32);
    const back = q.species === 'eel' ? 0.85 : 0.6;
    const tail = { x: q.x - Math.cos(q.heading) * q.length * back, y: q.y - Math.sin(q.heading) * q.length * back };
    const dx = tail.x - q.x;
    const dy = tail.y - q.y;
    const t = Math.max(0, Math.min(1, ((x - q.x) * dx + (y - q.y) * dy) / (dx * dx + dy * dy || 1)));
    const half = q.length * (q.species === 'eel' ? 0.027 : q.species === 'shark' ? 0.09 : 0.08);
    return Math.max(0, Math.hypot(x - (q.x + dx * t), y - (q.y + dy * t)) - half);
  }

  /** An enemy dies: it is eaten (food), and a spike kill teaches its ability. */
  private kill(q: Predator, bySpike: boolean): void {
    const c = this.config;
    q.dead = true;
    this.gainFood(c.stabKillFood, q.x, q.y, false);
    if (!bySpike) return;
    const a = KILL_ABILITY[q.species];
    if (this.levels[a] < this.maxLevel(a)) {
      this.levels[a]++;
      this.events.push({ type: 'upgrade', x: this.fishX, y: this.fishY, attribute: a, level: this.levels[a], kill: true });
    }
  }

  /**
   * Spike (nipper upgrade): ramming any hostile fish with the spike, fast enough, wounds it, in any state
   * (a lunge too, if the spike lands first). Each kind takes a set number of hits (owner: predator 3,
   * shark 5). Wounded, most enemies flee for a moment; a shark turns and strikes straight back, so it is
   * hard to kill without the curl or the burst to get out of the way.
   */
  private checkStab(q: Predator, fish: FishInput): void {
    if (this.levels.stab <= 0 || this.isAirborne(fish)) return;
    if (fish.speedNorm < this.stabSpeedNeeded) return;
    const L = this.fishLength;
    const reach = this.spikeLength;
    // Anywhere along the spike, from the nose to its tip.
    let hit = false;
    let hx = fish.x;
    let hy = fish.y;
    for (const f of [1, 0.6, 0.25]) {
      const x = fish.x + Math.cos(fish.heading) * reach * f;
      const y = fish.y + Math.sin(fish.heading) * reach * f;
      if (this.bodyDist(q, x, y) < L * 0.05) {
        hit = true;
        hx = x;
        hy = y;
        break;
      }
    }
    if (!hit || (q.hitGap ?? 0) > 0) return;
    const c = this.config;
    q.wounds = (q.wounds ?? 0) + 1;
    q.hitGap = c.stabHitGap;
    const killed = q.wounds >= c.stabHits[q.species];
    this.events.push({ type: 'stab', x: hx, y: hy, species: q.species, killed });
    if (killed) {
      this.kill(q, true);
      return;
    }
    if (q.species === 'shark') {
      // It whips round at once and bites back.
      q.heading = Math.atan2(fish.y - q.y, fish.x - q.x);
      q.state = 'windup';
      q.timer = c.sharkCounterWindup;
      q.speed = 0;
    } else {
      q.state = 'sated';
      q.timer = c.stabFlee;
      q.speed *= 0.3;
    }
  }

  /** Barb (stingray kill): anything whose jaws reach the back half of the fish is stung to death. */
  private checkBarb(q: Predator, fish: FishInput): void {
    if (this.levels.barb <= 0 || q.state === 'sated' || this.isAirborne(fish) || this.recovery > 0) return;
    const L = this.fishLength;
    const back = { x: fish.x - Math.cos(fish.heading) * L * 0.45, y: fish.y - Math.sin(fish.heading) * L * 0.45, heading: fish.heading };
    // distToFish measures along 0.35 of the given length behind the point: 0.45L to about 1L.
    if (distToFish(back, L * 1.6, q.x, q.y) > L * 0.1 + q.length * 0.05) return;
    this.events.push({ type: 'barb', x: q.x, y: q.y });
    this.kill(q, false);
  }

  /** The predator's jaws (its head point) catching any part of the front half of the fish. */
  private checkBite(q: Predator, fish: FishInput, damage: number): void {
    if (q.state === 'sated' || this.recovery > 0 || this.isAirborne(fish)) return;
    const c = this.config;
    const L = this.fishLength;
    const reach = q.species === 'ray' ? q.length * 0.3 : q.length * 0.08;
    if (distToFish(fish, L, q.x, q.y) > L * 0.14 + reach) return;
    q.state = 'sated';
    q.timer = c.predatorSated;
    q.speed *= 0.3;
    if (this.curled) {
      // The curl blocks it; it glances off.
      this.events.push({ type: 'block', x: q.x, y: q.y });
      return;
    }
    // Shock (eel kill): the biter is stunned and flees, and the bite is weaker.
    const shock = this.levels.shock;
    if (shock > 0) {
      q.timer = Math.max(q.timer, c.shockStun);
      q.speed = 0;
    }
    this.hurt(damage * Math.max(0, 1 - c.shockPerLevel * shock));
  }

  /** Anything that bites or pricks the fish comes through here. Out of health: lose one step. */
  private hurt(amount: number): void {
    if (this.recovery > 0) return;
    if (this.curled) {
      this.events.push({ type: 'block', x: this.fishX, y: this.fishY });
      return;
    }
    // Tough (grouper): a share off every hit.
    this.health -= amount * Math.max(0, 1 - this.config.toughPerLevel * this.levels.tough);
    this.sinceBite = 0;
    if (this.health > 0) this.events.push({ type: 'bite', x: this.fishX, y: this.fishY, health: this.health });
    else this.regress();
  }

  /** Lose ONE evolution step (never more), then a recovery window. */
  private regress(): void {
    const c = this.config;
    if (this.step > 0) {
      this.step--;
      this.food = Math.floor((this.config.stepFood[this.step] ?? 0) * c.regressKeep);
      this.topAnnounced = false;
    } else {
      this.food = 0;
    }
    this.health = 1;
    this.recovery = c.recoveryTime;
    // Every predator backs off.
    for (const q of this.predators) {
      if (q.state === 'stalk' || q.state === 'windup' || q.state === 'lunge') {
        q.state = 'rest';
        q.timer = c.recoveryTime * 0.6;
      }
    }
    this.seabed.calm(c.recoveryTime * 0.6);
    this.events.push({ type: 'regress', x: this.fishX, y: this.fishY, step: this.step });
  }
}
