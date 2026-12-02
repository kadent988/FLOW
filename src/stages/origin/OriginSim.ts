import { DEFAULT_ORIGIN, type OriginConfig } from './OriginConfig.js';

/**
 * ORIGIN's rules, with no drawing code so they can be tested. The main cell is steered by the
 * shared handling model; this simulation moves everything else.
 *
 * Loop: cells absorb nutrients -> a full cell divides -> extra cells follow the main cell in a
 * formation, get hungry, drift off to forage, may starve -> the player clicks to reorganize,
 * fusing the group into one larger, more complex cell and banking progress.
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
}

export type SimEvent =
  | { type: 'eat'; x: number; y: number; cellId: number }
  | { type: 'divide'; x: number; y: number }
  | { type: 'starve'; x: number; y: number }
  | { type: 'ready' }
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
  /** True while the group is large enough that reorganizing is invited. */
  groupReady = false;
  time = 0;

  private width: number;
  private height: number;
  private scale = 1;
  private rng: () => number;
  private nextId = 0;
  private events: SimEvent[] = [];
  private nutrientTimer = 0;
  private fuseTime = 0;
  private firstFuseDone = false;
  private readyTime = 0;
  private capTime = 0;
  private spawnedFirstNutrients = false;

  constructor(width: number, height: number, seed = 1, config: Partial<OriginConfig> = {}) {
    this.config = { ...DEFAULT_ORIGIN, ...config };
    this.width = width;
    this.height = height;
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

  reset(x: number, y: number): void {
    this.cells = [];
    this.nutrients = [];
    this.level = 0;
    this.banked = 0;
    this.phase = 'playing';
    this.groupReady = false;
    this.time = 0;
    this.events = [];
    this.nutrientTimer = 0;
    this.fuseTime = 0;
    this.firstFuseDone = false;
    this.readyTime = 0;
    this.capTime = 0;
    this.spawnedFirstNutrients = false;
    this.nextId = 0;
    this.cells.push(new Cell(this.nextId++, true, x, y, this.targetRadius(0)));
  }

  /** Set the screen size and pixels-per-screen-unit scale. */
  resize(width: number, height: number, scale: number): void {
    this.width = width;
    this.height = height;
    this.scale = scale;
  }

  /** Events since the last call (eaten, divided, starved, ready, fused). */
  drainEvents(): SimEvent[] {
    const out = this.events;
    this.events = [];
    return out;
  }

  /** Player click: start reorganizing, if there is a group to fuse. Returns whether it started. */
  requestFuse(): boolean {
    if (this.phase !== 'playing' || this.aliveCount < 2) return false;
    this.startFuse(false);
    return true;
  }

  /** Add a follower cell. Used for divisions, and by tests. */
  spawnExtra(x: number, y: number, vx = 0, vy = 0): Cell {
    const cell = new Cell(this.nextId++, false, x, y, this.targetRadius(0) * 0.6);
    cell.vx = vx;
    cell.vy = vy;
    this.cells.push(cell);
    return cell;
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
    this.clampToScreen();
    this.cells = this.cells.filter((cell) => cell.state !== 'dying' || cell.alpha > 0);
    this.updateRadii(dt);
    this.updateReadiness(dt);
  }

  // ---------------------------------------------------------------------------------------

  private targetRadius(growth: number): number {
    const c = this.config;
    const base = c.baseRadius + c.radiusPerLevel * this.level + c.radiusPerProgress * this.progress;
    return base * this.scale * (1 + c.growthSwell * growth);
  }

  private divisionCost(): number {
    return this.config.divisionCostBase + this.config.divisionCostPerLevel * this.level;
  }

  private nutrientTarget(): number {
    const c = this.config;
    const areaUnits = (this.width * this.height) / (this.scale * this.scale) / 1_000_000;
    return Math.round(c.nutrientDensity * areaUnits + c.nutrientsPerLevel * this.level);
  }

  private updateNutrients(dt: number): void {
    const c = this.config;
    const target = this.nutrientTarget();

    if (!this.spawnedFirstNutrients) {
      this.spawnedFirstNutrients = true;
      for (let i = 0; i < target; i++) this.spawnNutrient();
    }

    this.nutrientTimer += dt;
    while (this.nutrientTimer >= c.nutrientRespawn) {
      this.nutrientTimer -= c.nutrientRespawn;
      if (this.nutrients.length < target) this.spawnNutrient();
    }

    const drift = c.nutrientDrift * this.scale;
    const margin = 20 * this.scale;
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
      if (n.x < margin || n.x > this.width - margin) n.vx = -n.vx;
      if (n.y < margin || n.y > this.height - margin) n.vy = -n.vy;
      n.x = Math.min(this.width - margin, Math.max(margin, n.x));
      n.y = Math.min(this.height - margin, Math.max(margin, n.y));
    }
  }

  private spawnNutrient(): void {
    const margin = 30 * this.scale;
    const avoid = this.targetRadius(0) * 3;
    const mainCell = this.main;
    let x = 0;
    let y = 0;
    for (let tries = 0; tries < 6; tries++) {
      x = margin + this.rng() * (this.width - 2 * margin);
      y = margin + this.rng() * (this.height - 2 * margin);
      if (!mainCell || Math.hypot(x - mainCell.x, y - mainCell.y) > avoid) break;
    }
    this.nutrients.push({ x, y, vx: 0, vy: 0, phase: this.rng() * 6.28 });
  }

  private updateHunger(cell: Cell, rate: number, dt: number): void {
    const c = this.config;
    cell.hunger = Math.min(1, cell.hunger + rate * dt);
    if (cell.hunger >= 1) {
      cell.state = 'dying';
      cell.deathTime = 0;
      this.events.push({ type: 'starve', x: cell.x, y: cell.y });
      return;
    }
    if (cell.state === 'follow' && cell.hunger >= c.driftStart) cell.state = 'forage';
    else if (cell.state === 'forage' && cell.hunger <= c.rejoinBelow) cell.state = 'follow';
  }

  private slotPosition(cell: Cell, main: MainInput): { x: number; y: number } {
    const c = this.config;
    const mainCell = this.main;
    const r = mainCell.radius;
    const i = cell.slot;
    const angle = i * GOLDEN_ANGLE;
    const dist = r * c.slotSpacing * (0.9 + 0.75 * Math.sqrt(i + 1));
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
    return { x: main.x + ox, y: main.y + oy };
  }

  private moveFollower(cell: Cell, main: MainInput, dt: number): void {
    const c = this.config;
    if (cell.state === 'follow') {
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
      // Foraging: head for the nearest nutrient in range, otherwise wander away from the group.
      const speed = c.forageSpeed * this.scale;
      let tx = 0;
      let ty = 0;
      let best = c.forageSearch * this.scale;
      let found = false;
      for (const n of this.nutrients) {
        const d = Math.hypot(n.x - cell.x, n.y - cell.y);
        if (d < best) {
          best = d;
          tx = n.x - cell.x;
          ty = n.y - cell.y;
          found = true;
        }
      }
      let wantX: number;
      let wantY: number;
      if (found) {
        wantX = (tx / best) * speed;
        wantY = (ty / best) * speed;
      } else {
        const ax = cell.x - this.main.x;
        const ay = cell.y - this.main.y;
        const al = Math.hypot(ax, ay) || 1;
        wantX = (ax / al) * speed * 0.5;
        wantY = (ay / al) * speed * 0.5;
      }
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
    this.spawnExtra(cell.x, cell.y, Math.cos(angle) * kick, Math.sin(angle) * kick);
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

  private clampToScreen(): void {
    for (const cell of this.cells) {
      if (cell.isMain) continue;
      const r = cell.radius;
      if (cell.x < r) {
        cell.x = r;
        cell.vx = Math.abs(cell.vx);
      } else if (cell.x > this.width - r) {
        cell.x = this.width - r;
        cell.vx = -Math.abs(cell.vx);
      }
      if (cell.y < r) {
        cell.y = r;
        cell.vy = Math.abs(cell.vy);
      } else if (cell.y > this.height - r) {
        cell.y = this.height - r;
        cell.vy = -Math.abs(cell.vy);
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
    const alive = this.aliveCount;

    const ready = alive >= c.readyCells;
    if (ready && !this.groupReady) this.events.push({ type: 'ready' });
    this.groupReady = ready;
    this.readyTime = ready ? this.readyTime + dt : 0;
    this.capTime = alive >= c.maxCells ? this.capTime + dt : 0;

    // First reorganization is automatic so the player sees what it looks like.
    if (!this.firstFuseDone && this.level === 0 && alive >= c.firstFuseCells) {
      this.startFuse(true);
      return;
    }
    // Slow fallback so no one gets stuck with a huge, starving group.
    if (this.readyTime >= c.autoFuseDelay || this.capTime >= c.capFuseDelay) this.startFuse(true);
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
    const value = Math.round(count * (1 + this.config.fuseBonus * (count - 1)));
    this.banked += value;
    this.level += 1;
    const mainCell = this.main;
    this.cells = [mainCell];
    mainCell.growth = 0;
    mainCell.pulse = 1;
    this.groupReady = false;
    this.readyTime = 0;
    this.capTime = 0;
    const final = this.banked >= this.config.goal;
    this.phase = final ? 'complete' : 'playing';
    this.events.push({ type: 'fuse', x: mainCell.x, y: mainCell.y, count, value, level: this.level, banked: this.banked, final });
  }
}
