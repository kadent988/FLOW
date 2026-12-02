import { DEFAULT_ORIGIN, type OriginConfig } from './OriginConfig.js';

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
export type SimPhase = 'playing' | 'fusing' | 'complete';

export class Cell {
  x: number;
  y: number;
  vx = 0;
  vy = 0;
  /** Progress toward dividing, 0 to 1. */
  growth = 0;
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

export interface Nutrient {
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  /** Key of the chunk that spawned it (absent for nutrients added by tests). */
  chunk?: number;
}

interface Chunk {
  cx: number;
  cy: number;
  /** Nutrients currently alive that this chunk spawned. */
  count: number;
  timer: number;
}

export type SimEvent =
  | { type: 'eat'; x: number; y: number; cellId: number }
  | { type: 'divide'; x: number; y: number }
  | { type: 'starve'; x: number; y: number }
  | { type: 'ready' }
  | { type: 'reattach'; x: number; y: number; fed: boolean }
  | { type: 'fuseStart'; auto: boolean }
  | { type: 'fuse'; x: number; y: number; count: number; value: number; level: number; banked: number; final: boolean };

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
const LOAD_RADIUS_EXTRA = 1;

function chunkKey(cx: number, cy: number): number {
  return (cx + 32768) * 65536 + (cy + 32768);
}

/** A function (not an inline comparison) so TypeScript does not narrow a state that updateHunger may change. */
function isDying(cell: Cell): boolean {
  return cell.state === 'dying';
}

export class OriginSim {
  readonly config: OriginConfig;
  cells: Cell[] = [];
  nutrients: Nutrient[] = [];
  /** Reorganizations completed so far. Drives complexity and the difficulty ramp. */
  level = 0;
  /** Total progress banked across all reorganizations (see config.fuseBonus). */
  banked = 0;
  phase: SimPhase = 'playing';
  /** True once duplicate cells have absorbed enough nutrients that the player may reorganize. */
  groupReady = false;
  /** Nutrients absorbed by duplicate (non-main) cells since the last reorganization. */
  extraEaten = 0;
  time = 0;

  private scale = 1;
  private chunkPx = 600;
  private chunks = new Map<number, Chunk>();
  private seed: number;
  private rng: () => number;
  private nextId = 0;
  private events: SimEvent[] = [];
  private fuseTime = 0;
  private firstFuseDone = false;
  private readyTime = 0;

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

  /** Visual complexity, capped at the number of designed levels. */
  get visualLevel(): number {
    return Math.min(this.level, 4);
  }

  /** Overall progress toward finishing ORIGIN, 0 to 1. */
  get progress(): number {
    return Math.min(1, this.banked / this.config.goal);
  }

  /** Nutrients the duplicates must absorb before reorganizing is possible. */
  get reorganizeNeed(): number {
    return this.config.reorganizeNeed + this.config.reorganizeNeedPerLevel * this.level;
  }

  /** How full the reorganize meter is, 0 to 1. */
  get reorganizeMeter(): number {
    return Math.min(1, this.extraEaten / this.reorganizeNeed);
  }

  reset(x: number, y: number): void {
    this.cells = [];
    this.nutrients = [];
    this.chunks = new Map();
    this.chunkPx = this.config.chunkSize * this.scale;
    this.extraEaten = 0;
    this.level = 0;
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

  /** Add a follower cell. Used for divisions, and by tests. */
  spawnExtra(x: number, y: number, vx = 0, vy = 0): Cell {
    const cell = new Cell(this.nextId++, false, x, y, this.targetRadius(0));
    cell.vx = vx;
    cell.vy = vy;
    this.givePersonality(cell);
    this.cells.push(cell);
    return cell;
  }

  /**
   * Give a follower its own way of moving so the group does not look like a rigid formation:
   * calm (stays put), shaky (fast jitter), circling (orbits the main cell, either direction) or
   * roaming (slow wide drifting). Derived from the id, so the sim's random sequence is untouched.
   */
  private givePersonality(cell: Cell): void {
    const c = this.config;
    const h = (k: number): number => {
      const v = Math.sin((cell.id + 1) * 127.1 + k * 311.7) * 43758.5453;
      return v - Math.floor(v);
    };
    const kind = Math.floor(h(1) * 4);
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
    cell.orbitSpeed = kind === 2 ? c.orbitSpeedMax * w * (0.5 + 0.5 * h(12)) * (h(13) < 0.5 ? -1 : 1) : c.orbitSpeedMax * w * 0.08 * (h(13) - 0.5);
  }

  step(dt: number, main: MainInput): void {
    if (!(dt > 0)) return;
    this.time += dt;
    const c = this.config;
    const mainCell = this.main;
    mainCell.x = main.x;
    mainCell.y = main.y;
    mainCell.vx = main.vx;
    mainCell.vy = main.vy;

    this.updateNutrients(dt);

    if (this.phase === 'complete') {
      this.updateRadii(dt);
      return;
    }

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

    const hungerRate = c.hungerRates[Math.min(this.level, c.hungerRates.length - 1)] ?? 0;

    for (const cell of [...this.cells]) {
      if (cell.state === 'dying') {
        cell.deathTime += dt;
        cell.alpha = Math.max(0, 1 - cell.deathTime / c.deathDuration);
        continue;
      }
      cell.pulse = Math.max(0, cell.pulse - dt * 3);

      if (!cell.isMain) {
        this.updateHunger(cell, hungerRate, dt);
        if (!isDying(cell)) this.moveFollower(cell, main, dt);
      }
      if (!isDying(cell)) this.eatNutrients(cell);
      if (!isDying(cell)) this.tryDivide(cell);
    }

    this.separate();
    this.cells = this.cells.filter((cell) => cell.state !== 'dying' || cell.alpha > 0);
    this.updateRadii(dt);
    this.updateReadiness(dt);
  }

  // ---------------------------------------------------------------------------------------

  /** Radius for a cell at this growth: half size right after dividing, full size when ready to divide again. */
  private targetRadius(growth: number): number {
    const c = this.config;
    const full = c.baseRadius * (1 + c.levelGrowth * this.level);
    return full * (c.minSizeFrac + (1 - c.minSizeFrac) * growth) * this.scale;
  }

  private divisionCost(): number {
    return this.config.divisionCostBase + this.config.divisionCostPerLevel * this.level;
  }

  // --- Infinite nutrient world -------------------------------------------------------------

  private chunkArea(): number {
    return (this.config.chunkSize * this.config.chunkSize) / 1_000_000;
  }

  /** Expected nutrients per chunk right now (rises with level). */
  private chunkExpected(): number {
    const c = this.config;
    const area = this.chunkArea();
    return c.nutrientDensity * area + (c.nutrientsPerLevel * this.level * area) / SCREEN_AREA_M;
  }

  private chunkRng(cx: number, cy: number): () => number {
    const h = (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(this.seed | 0, 83492791)) >>> 0;
    return mulberry32(h);
  }

  private loadChunk(cx: number, cy: number): void {
    const key = chunkKey(cx, cy);
    const chunk: Chunk = { cx, cy, count: 0, timer: 0 };
    this.chunks.set(key, chunk);
    const rng = this.chunkRng(cx, cy);
    const expected = this.chunkExpected();
    const n = Math.floor(expected) + (rng() < expected - Math.floor(expected) ? 1 : 0);
    const main = this.cells[0];
    const avoid = this.targetRadius(1) * 3;
    for (let i = 0; i < n; i++) {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 6; tries++) {
        x = (cx + rng()) * this.chunkPx;
        y = (cy + rng()) * this.chunkPx;
        if (!main || Math.hypot(x - main.x, y - main.y) > avoid) break;
      }
      this.nutrients.push({ x, y, vx: 0, vy: 0, phase: rng() * 6.28, chunk: key });
      chunk.count++;
    }
  }

  /** Keep chunks near every living cell loaded (more around the main cell), and drop far ones. */
  private updateChunks(): void {
    const need = new Set<number>();
    const keep = new Set<number>();
    for (const cell of this.cells) {
      if (cell.state === 'dying') continue;
      const r = cell.isMain ? LOAD_RADIUS_MAIN : LOAD_RADIUS_EXTRA;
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
    this.updateChunks();

    // Respawn: each loaded chunk refills slowly up to its target.
    const target = Math.round(this.chunkExpected());
    const interval = c.nutrientRespawn * (SCREEN_AREA_M / this.chunkArea());
    for (const [key, chunk] of this.chunks) {
      if (chunk.count >= target) {
        chunk.timer = 0;
        continue;
      }
      chunk.timer += dt;
      if (chunk.timer >= interval) {
        chunk.timer = 0;
        this.spawnNutrient(key, chunk);
      }
    }

    const drift = c.nutrientDrift * this.scale;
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
    }
  }

  private spawnNutrient(key: number, chunk: Chunk): void {
    const avoid = this.targetRadius(1) * 3;
    const mainCell = this.main;
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 6; tries++) {
      x = (chunk.cx + this.rng()) * this.chunkPx;
      y = (chunk.cy + this.rng()) * this.chunkPx;
      if (!mainCell || Math.hypot(x - mainCell.x, y - mainCell.y) > avoid) break;
    }
    this.nutrients.push({ x, y, vx: 0, vy: 0, phase: this.rng() * 6.28, chunk: key });
    chunk.count++;
  }

  private updateHunger(cell: Cell, rate: number, dt: number): void {
    const c = this.config;
    cell.hunger = Math.min(1, cell.hunger + rate * dt);
    cell.graceTime = Math.max(0, cell.graceTime - dt);
    if (cell.hunger >= 1) {
      cell.state = 'dying';
      cell.deathTime = 0;
      this.events.push({ type: 'starve', x: cell.x, y: cell.y });
      return;
    }
    if (cell.state === 'follow') {
      if (cell.hunger >= c.driftStart && cell.graceTime <= 0) this.startWandering(cell);
    } else if (cell.state === 'forage') {
      cell.wanderTime += dt;
      const m = this.main;
      const reach = Math.max(c.reattachRadius * this.scale, m.radius * 4);
      if (cell.hunger <= c.rejoinBelow) this.rejoin(cell, true);
      else if (cell.wanderTime >= c.minWander && Math.hypot(cell.x - m.x, cell.y - m.y) <= reach) this.rejoin(cell, false);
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
    cell.graceTime = this.config.reattachGrace;
    cell.wanderTime = 0;
    cell.pulse = 1;
    this.events.push({ type: 'reattach', x: cell.x, y: cell.y, fed });
  }

  private slotPosition(cell: Cell, main: MainInput): { x: number; y: number } {
    const c = this.config;
    const mainCell = this.main;
    const r = mainCell.radius;
    const i = cell.slot;
    const angle = i * GOLDEN_ANGLE + cell.orbitAngle;
    const dist = r * c.slotSpacing * (0.9 + 0.75 * Math.sqrt(i + 1)) * cell.distMul;
    let ox = Math.cos(angle) * dist;
    let oy = Math.sin(angle) * dist;

    // Stretch along the direction of travel and trail behind when moving fast.
    const ux = Math.cos(main.heading);
    const uy = Math.sin(main.heading);
    const s = Math.min(1, main.speedNorm);
    const along = ox * ux + oy * uy;
    const perpX = ox - along * ux;
    const perpY = oy - along * uy;
    const stretched = along * (1 + c.stretchGain * s) - c.backShift * r * s;
    ox = perpX + ux * stretched;
    oy = perpY + uy * stretched;
    // Personal wandering: slow roaming plus a fast shake.
    const t = this.time;
    ox += r * (cell.roamAmp * Math.sin(t * cell.roamFreqX + cell.roamPhaseX) + cell.shakeAmp * Math.sin(t * cell.shakeFreq + cell.shakePhase));
    oy += r * (cell.roamAmp * Math.sin(t * cell.roamFreqY + cell.roamPhaseY) + cell.shakeAmp * Math.cos(t * cell.shakeFreq * 1.13 + cell.shakePhase));
    return { x: main.x + ox, y: main.y + oy };
  }

  private moveFollower(cell: Cell, main: MainInput, dt: number): void {
    const c = this.config;
    if (cell.state === 'follow') {
      cell.orbitAngle += cell.orbitSpeed * dt;
      const slot = this.slotPosition(cell, main);
      const k = c.followSpring;
      const damping = 2 * Math.sqrt(k);
      cell.vx += (k * (slot.x - cell.x) - damping * cell.vx) * dt;
      cell.vy += (k * (slot.y - cell.y) - damping * cell.vy) * dt;
      const cap = c.followCap * this.scale;
      const sp = Math.hypot(cell.vx, cell.vy);
      if (sp > cap) {
        cell.vx *= cap / sp;
        cell.vy *= cap / sp;
      }
    } else {
      // Wandering: a random walk. The cell does not seek food; it may bump into some.
      const speed = c.forageSpeed * this.scale;
      cell.wanderAngle += (this.rng() - 0.5) * 2 * c.wanderTurn * Math.sqrt(dt);
      const wantX = Math.cos(cell.wanderAngle) * speed;
      const wantY = Math.sin(cell.wanderAngle) * speed;
      const blend = 1 - Math.exp(-6 * dt);
      cell.vx += (wantX - cell.vx) * blend;
      cell.vy += (wantY - cell.vy) * blend;
    }
    cell.x += cell.vx * dt;
    cell.y += cell.vy * dt;
  }

  private eatNutrients(cell: Cell): void {
    const c = this.config;
    const reach = cell.radius + c.nutrientRadius * this.scale;
    const cost = this.divisionCost();
    for (let i = this.nutrients.length - 1; i >= 0; i--) {
      const n = this.nutrients[i];
      if (!n) continue;
      if (Math.hypot(n.x - cell.x, n.y - cell.y) <= reach) {
        this.nutrients.splice(i, 1);
        if (n.chunk !== undefined) {
          const chunk = this.chunks.get(n.chunk);
          if (chunk) chunk.count = Math.max(0, chunk.count - 1);
        }
        if (!cell.isMain) this.extraEaten++;
        cell.growth = Math.min(1, cell.growth + 1 / cost);
        cell.pulse = 1;
        if (!cell.isMain) cell.hunger = Math.max(0, cell.hunger - c.eatRelief);
        this.events.push({ type: 'eat', x: n.x, y: n.y, cellId: cell.id });
      }
    }
  }

  private tryDivide(cell: Cell): void {
    if (cell.growth < 1 - 1e-9 || this.aliveCount >= this.config.maxCells) return;
    cell.growth = 0;
    cell.pulse = 1;
    const angle = this.rng() * Math.PI * 2;
    const kick = 350 * this.scale;
    // Both cells end up half size: the parent shrinks (growth 0) and the daughter starts at the parent's current size, then shrinks too.
    const daughter = this.spawnExtra(cell.x, cell.y, Math.cos(angle) * kick, Math.sin(angle) * kick);
    daughter.radius = cell.radius;
    this.events.push({ type: 'divide', x: cell.x, y: cell.y });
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
      const target = this.targetRadius(cell.growth) * (1 + 0.12 * cell.pulse);
      cell.radius += (target - cell.radius) * ease;
    }
  }

  private updateReadiness(dt: number): void {
    const c = this.config;
    const ready = this.aliveCount >= 2 && this.extraEaten >= this.reorganizeNeed;
    if (ready && !this.groupReady) this.events.push({ type: 'ready' });
    this.groupReady = ready;
    this.readyTime = ready ? this.readyTime + dt : 0;
    if (!ready) return;

    // The first reorganization is automatic so the player sees what it looks like.
    if (c.autoFirstFuse && !this.firstFuseDone && this.level === 0) {
      this.startFuse(true);
      return;
    }
    // Slow fallback so no one gets stuck with a huge, starving group.
    if (this.readyTime >= c.autoFuseDelay) this.startFuse(true);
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
    const value = Math.round(this.extraEaten * (1 + this.config.fuseBonus * (count - 1)));
    this.banked += value;
    this.level += 1;
    this.extraEaten = 0;
    const mainCell = this.main;
    this.cells = [mainCell];
    // The reorganized cell is a bigger, more complex cell (see targetRadius), already well grown.
    mainCell.growth = this.config.fuseGrowth;
    mainCell.pulse = 1.6;
    this.groupReady = false;
    this.readyTime = 0;
    const final = this.banked >= this.config.goal;
    this.phase = final ? 'complete' : 'playing';
    this.events.push({ type: 'fuse', x: mainCell.x, y: mainCell.y, count, value, level: this.level, banked: this.banked, final });
  }
}
