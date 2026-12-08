/**
 * ORIGIN's opening (roadmap milestone 2; steps owner-decided 2026-12-03, numbers and cues proposals).
 * It teaches the game without text, one thing at a time, in a fog of war that you see a little further
 * through with each step:
 *
 *   food      one bit of food: eat it
 *   prey      one prey: absorbing it makes your first duplicate
 *   hunter    a hunter comes out of the fog and eats your duplicate
 *   kill      with no duplicates it stops hunting you: eat it
 *   second    a moment later a new duplicate pops out of you
 *   carrier   a carrier like your own cell: your duplicate attaches and strips its armour; when it
 *             dies your cells take on their colour (blue)
 *   hold      the cells pulse together: hold the button to reorganize; the fog clears, the map opens
 *   done      the full game
 *
 * Until then the world is calm (nothing spawns by itself) and the camera stays still. Pure (no DOM).
 */
import { OPENING } from './OriginConfig.js';
import type { Enemy, OriginSim, SimEvent } from './OriginSim.js';

export const OPENING_STEPS = ['food', 'prey', 'first', 'hunter', 'kill', 'second', 'carrier', 'hold', 'done'] as const;
export type OpeningStep = (typeof OPENING_STEPS)[number];
/** Moments the stage marks with sound and paint. */
export type OpeningCue = 'step' | 'pop' | 'blue' | 'open' | 'pulse';

/** What the camera shows, in world pixels. */
export interface OpeningView {
  x: number;
  y: number;
  halfW: number;
  halfH: number;
}

export class Opening {
  step: OpeningStep = 'food';
  /** Fog strength: 1 while teaching, falls to 0 once the map opens. */
  fog = 1;
  /** 1 = the player's cells are blank white, 0 = their usual colours. */
  white = 1;
  /** The carrier (drawn white like your cell). */
  carrier: Enemy | null = null;
  /** The hunter. */
  hunter: Enemy | null = null;
  /** Moments since the stage last looked. */
  cues: OpeningCue[] = [];
  private wait = OPENING.pause;
  private placed = false;
  private target: Enemy | null = null;
  private cueTime = 0;
  private colouring = false;
  /** Where the camera stays while the opening runs. */
  readonly anchor: { x: number; y: number };

  constructor(private readonly sim: OriginSim) {
    sim.calm = true;
    this.anchor = { x: sim.main.x, y: sim.main.y };
  }

  get running(): boolean {
    return this.step !== 'done';
  }

  /** How far you see (fraction of the shorter half-screen); grows with each step, eased. */
  sight = OPENING.sight as number;

  /** Where the sight is heading: wider each step, the whole screen at the end. */
  get sightGoal(): number {
    return this.step === 'done' ? 4 : OPENING.sight + OPENING.sightGrow * OPENING_STEPS.indexOf(this.step);
  }

  /** Skip straight to the full game. */
  skip(): void {
    this.finish();
    this.fog = 0;
    this.white = 0;
    this.sight = 4;
    this.cues = [];
  }

  update(dt: number, events: readonly SimEvent[], view: OpeningView): void {
    const sim = this.sim;
    if (this.colouring) this.white = Math.max(0, this.white - dt / OPENING.colourIn);
    this.sight += (this.sightGoal - this.sight) * (1 - Math.exp(-OPENING.sightRate * dt));
    if (this.step === 'done') {
      // The circle opens to the whole screen, then the last of the fog goes.
      if (this.sight > 2.6) this.fog = Math.max(0, this.fog - dt / OPENING.fogFade);
      return;
    }
    this.keepOnScreen(view);
    if (!this.placed) {
      this.wait -= dt;
      if (this.wait > 0) return;
      this.place(view);
      this.placed = true;
    }
    switch (this.step) {
      case 'food':
        if (events.some((e) => e.type === 'eat') || sim.nutrients.length === 0) this.next();
        break;
      case 'prey':
        if (this.gone(this.target)) {
          // Absorbing the prey fills the cell: it divides, and that is the first duplicate.
          if (sim.duplicateCount === 0) sim.main.growth = 1;
          this.next();
        }
        break;
      case 'first':
        if (sim.duplicateCount > 0) this.next();
        break;
      case 'hunter':
        // Small enough for the hunter to eat; the hunter stays small enough for you to eat.
        // Literal mass (0.22): the duplicate is set to its smallest mass rather than drawn smaller.
        for (const c of sim.cells) if (!c.isMain) sim.setMass(c, sim.massRange(null)[0]);
        // It goes for the duplicate, not you, and is kept just outside your cell.
        if (this.hunter && !this.hunter.dying) {
          const h = this.hunter;
          const m = sim.main;
          const d = Math.hypot(h.x - m.x, h.y - m.y) || 1e-6;
          const keep = m.radius * 1.1 + h.radius * 0.2;
          if (d < keep) {
            h.x = m.x + ((h.x - m.x) / d) * keep;
            h.y = m.y + ((h.y - m.y) / d) * keep;
          }
        }
        if (sim.duplicateCount === 0) {
          // It has taken your duplicate: it shrinks, small enough for you to eat now.
          // Relative to your smallest size (just after dividing), so you can always eat it (roadmap 0.21: small prey grow you less).
          if (this.hunter) this.hunter.units = this.hunter.home = Math.min(this.hunter.home, ((sim.targetRadius(0) * sim.mainScale) / sim.scale) * OPENING.hunterShrink);
          this.next();
        } else if (this.gone(this.hunter)) this.jumpTo('carrier');
        break;
      case 'kill':
        if (this.gone(this.hunter)) this.next();
        break;
      case 'second':
        if (sim.duplicateCount > 0) this.next();
        break;
      case 'carrier':
        // The carrier wears down whoever feeds on it; here it must not take your only duplicate.
        for (const c of sim.cells) c.harm = 0;
        if (events.some((e) => e.type === 'carrierKilled') || this.gone(this.carrier)) {
          // The duplicate it gives you is a normal one (owner): no mutation, your own blue.
          for (const c of sim.cells) {
            c.mutation = null;
            c.lookSeed = null;
          }
          sim.fxVersion++;
          this.colouring = true;
          this.cues.push('blue');
          this.next();
        }
        break;
      case 'hold': {
        if (events.some((e) => e.type === 'fuse')) {
          this.cues.push('open');
          this.finish();
          break;
        }
        if (sim.duplicateCount === 0) sim.main.growth = 1;
        sim.extraEaten = Math.max(sim.extraEaten, sim.reorganizeNeed);
        sim.introFuse = true; // the opening's reorganize writes no DNA (owner 2026-12-07)
        this.cueTime += dt;
        if (this.cueTime >= OPENING.cuePeriod) {
          this.cueTime = 0;
          this.cues.push('pulse');
          for (const c of sim.cells) if (c.state !== 'dying') c.pulse = Math.max(c.pulse, 0.8);
        }
        break;
      }
    }
  }

  private next(): void {
    this.jumpTo(OPENING_STEPS[OPENING_STEPS.indexOf(this.step) + 1] ?? 'done');
  }

  private jumpTo(step: OpeningStep): void {
    this.step = step;
    this.wait = step === 'second' ? OPENING.popDelay : OPENING.pause;
    this.placed = step === 'first' || step === 'kill';
    this.target = null;
    this.cueTime = OPENING.cuePeriod; // the hold cue pulses at once
    this.cues.push('step');
  }

  private finish(): void {
    this.step = 'done';
    this.sim.calm = false;
    this.target = null;
    this.colouring = true;
  }

  private gone(e: Enemy | null): boolean {
    return !e || e.dying || !this.sim.enemies.includes(e);
  }

  /** Put the step's thing out in the fog, some way from the player, inside the view. */
  private place(view: OpeningView): void {
    const sim = this.sim;
    const m = sim.main;
    if (this.step === 'second') {
      // The new duplicate pops out of you.
      sim.main.growth = 1;
      this.cues.push('pop');
      return;
    }
    if (this.step === 'hold') return;
    const half = Math.min(view.halfW, view.halfH);
    // A different side each step (a fixed spread), pointing into the screen rather than off it.
    let a = OPENING_STEPS.indexOf(this.step) * 2.4 + 0.7;
    const towardCentre = Math.atan2(view.y - m.y, view.x - m.x);
    if (Math.hypot(view.x - m.x, view.y - m.y) > half * 0.4) a = towardCentre + Math.sin(a) * 0.9;
    const d = half * OPENING.appearAt;
    const x = this.clampX(m.x + Math.cos(a) * d, view);
    const y = this.clampY(m.y + Math.sin(a) * d, view);
    const units = m.radius / sim.scale;
    if (this.step === 'food') {
      sim.nutrients.push({ x, y, vx: 0, vy: 0, phase: 0, size: OPENING.foodSize });
    } else if (this.step === 'prey') {
      this.target = sim.spawnEnemy('prey', x, y, units * OPENING.preySize);
      this.target.speedMul *= OPENING.slow;
    } else if (this.step === 'hunter') {
      this.hunter = sim.spawnEnemy('hunter', x, y, units * OPENING.hunterSize, false);
      this.hunter.speedMul *= OPENING.slow;
    } else if (this.step === 'carrier') {
      this.carrier = sim.spawnCarrier(x, y, units * OPENING.carrierSize, 0, sim.healthyMainSeed()); // a healthy main, never plague (entry 116)
      this.carrier.hp = this.carrier.maxHp = sim.config.carrierDamage * OPENING.carrierSeconds;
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
