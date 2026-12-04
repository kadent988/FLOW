/**
 * ORIGIN's opening, "the haze" (roadmap milestone 2; the steps are owner-decided, the numbers and cues
 * proposals). It teaches the game without text, one thing at a time, each step lifting the haze:
 *
 *   food      one bit of food: eat it
 *   prey      one prey: absorbing it makes your first duplicate
 *   hold      the two cells pulse together: hold the button to reorganize
 *   enemy     one weak enemy: kill (eat) it
 *   kin       a white cell like your own: absorbing it turns your cells blue, the haze clears, the map opens
 *   done      the full game
 *
 * While it runs the world is calm (nothing spawns by itself) and the camera stays still. Pure (no DOM):
 * it reads the sim's events and places things in the sim.
 */
import { OPENING } from './OriginConfig.js';
import type { Enemy, OriginSim, SimEvent } from './OriginSim.js';

export const OPENING_STEPS = ['food', 'prey', 'first', 'hold', 'enemy', 'kin', 'done'] as const;
export type OpeningStep = (typeof OPENING_STEPS)[number];

/** What the camera shows, in world pixels. */
export interface OpeningView {
  x: number;
  y: number;
  halfW: number;
  halfH: number;
}

export class Opening {
  step: OpeningStep = 'food';
  /** 1 = thick haze, 0 = clear. */
  haze = OPENING.haze[0] as number;
  /** 1 = the player's cells are blank white, 0 = the usual colours. */
  white = 1;
  /** The white look-alike cell (step 'kin'). */
  kin: Enemy | null = null;
  /** 0..1, peaks when the two cells pulse together (step 'hold'). */
  cue = 0;
  private wait = OPENING.pause;
  private placed = false;
  private target: Enemy | null = null;
  private cueTime = 0;
  /** The view where the opening started: the camera stays here. */
  readonly anchor: { x: number; y: number };

  constructor(private readonly sim: OriginSim) {
    sim.calm = true;
    this.anchor = { x: sim.main.x, y: sim.main.y };
  }

  get running(): boolean {
    return this.step !== 'done';
  }

  /** Has the opening finished teaching (the map is open)? The colours and haze may still be settling. */
  get open(): boolean {
    return this.step === 'done';
  }

  /** Skip straight to the full game. */
  skip(): void {
    this.finish();
    this.haze = 0;
    this.white = 0;
  }

  update(dt: number, events: readonly SimEvent[], view: OpeningView): void {
    const sim = this.sim;
    const index = OPENING_STEPS.indexOf(this.step);
    const level = this.step === 'done' ? 0 : (OPENING.haze[index] ?? 0);
    this.haze += (level - this.haze) * (1 - Math.exp(-OPENING.hazeRate * dt));
    if (this.step === 'done') {
      this.white = Math.max(0, this.white - dt / OPENING.colourIn);
      return;
    }
    this.keepOnScreen(view);
    const ate = (kind: 'eat' | 'eatEnemy'): boolean => events.some((e) => e.type === kind);

    if (!this.placed) {
      this.wait -= dt;
      if (this.wait > 0) return;
      this.place(view);
      this.placed = true;
    }
    switch (this.step) {
      case 'food':
        if (ate('eat') || sim.nutrients.length === 0) this.next();
        break;
      case 'prey':
        if (this.gone(this.target)) {
          // Absorbing the prey fills the cell: it divides, and that is the first duplicate.
          // (Unless it already did by itself: exactly one duplicate either way.)
          if (sim.duplicateCount === 0) sim.main.growth = 1;
          this.next();
        }
        break;
      case 'first':
        if (sim.duplicateCount > 0) this.next();
        break;
      case 'hold': {
        if (events.some((e) => e.type === 'fuse')) {
          this.cue = 0;
          this.next();
          break;
        }
        // Keep the group ready and together; the cells pulse in sync, inviting a hold.
        if (sim.duplicateCount === 0) sim.main.growth = 1;
        sim.extraEaten = Math.max(sim.extraEaten, sim.reorganizeNeed);
        this.cueTime += dt;
        if (this.cueTime >= OPENING.cuePeriod) {
          this.cueTime = 0;
          for (const c of sim.cells) if (c.state !== 'dying') c.pulse = Math.max(c.pulse, 0.8);
        }
        this.cue = Math.pow(1 - this.cueTime / OPENING.cuePeriod, 3);
        break;
      }
      case 'enemy':
        if (this.gone(this.target)) this.next();
        break;
      case 'kin':
        if (this.gone(this.kin)) this.finish();
        break;
    }
  }

  private next(): void {
    this.step = OPENING_STEPS[OPENING_STEPS.indexOf(this.step) + 1] ?? 'done';
    this.placed = this.step === 'first' || this.step === 'hold';
    this.wait = OPENING.pause;
    this.target = null;
    if (this.step === 'hold') this.cueTime = OPENING.cuePeriod; // pulse at once
  }

  private finish(): void {
    this.step = 'done';
    this.sim.calm = false;
    this.target = null;
    this.cue = 0;
  }

  private gone(e: Enemy | null): boolean {
    return !e || e.dying || !this.sim.enemies.includes(e);
  }

  /** Put the step's thing on screen, some way from the player, inside the view. */
  private place(view: OpeningView): void {
    const sim = this.sim;
    const m = sim.main;
    const half = Math.min(view.halfW, view.halfH);
    // A different side each step (a fixed spread, so it never lands on the last thing).
    const a = OPENING_STEPS.indexOf(this.step) * 2.4 + 0.7;
    const d = half * OPENING.appearAt;
    const x = this.clampX(m.x + Math.cos(a) * d, view);
    const y = this.clampY(m.y + Math.sin(a) * d, view);
    const units = m.radius / sim.scale;
    if (this.step === 'food') {
      sim.nutrients.push({ x, y, vx: 0, vy: 0, phase: 0, size: OPENING.foodSize });
    } else if (this.step === 'prey') {
      this.target = sim.spawnEnemy('prey', x, y, units * OPENING.preySize);
      this.target.speedMul *= OPENING.slow;
    } else if (this.step === 'enemy') {
      this.target = sim.spawnEnemy('hunter', x, y, units * OPENING.enemySize, false);
      this.target.speedMul *= OPENING.slow;
    } else if (this.step === 'kin') {
      // Like the player's cell: drifts slowly and does not run.
      this.kin = sim.spawnEnemy('prey', x, y, units * OPENING.kinSize);
      this.kin.speedMul *= 0.08;
    }
  }

  private clampX(x: number, v: OpeningView): number {
    const k = v.halfW * OPENING.keepInside;
    return Math.max(v.x - k, Math.min(v.x + k, x));
  }

  private clampY(y: number, v: OpeningView): number {
    const k = v.halfH * OPENING.keepInside;
    return Math.max(v.y - k, Math.min(v.y + k, y));
  }

  /** While the camera is still, nothing may leave the screen. */
  private keepOnScreen(view: OpeningView): void {
    for (const e of this.sim.enemies) {
      e.x = this.clampX(e.x, view);
      e.y = this.clampY(e.y, view);
    }
  }
}
