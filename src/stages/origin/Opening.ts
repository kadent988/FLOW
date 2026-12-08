/**
 * ORIGIN's opening (roadmap milestone 2; steps owner-decided 2026-12-03, numbers and cues proposals).
 * It teaches the game one thing at a time, in a fog of war that you see a little further through with
 * each step. Guide lines and a few words say what to do (owner 2026-12-07; the wording is a proposal):
 *
 *   food      one bit of food: eat it
 *   prey      one prey: absorbing it makes your first duplicate
 *   hunter    a hunter comes out of the fog; you are held still while it eats your duplicate
 *   kill      with no duplicates it stops hunting you: eat it
 *   second    a moment later a new duplicate pops out of you
 *   toxic     a toxic cell comes; you are held still while it poisons your duplicate
 *   antidote  an antidote: the duplicate breaks it open, and eating every piece is the cure
 *   carrier   a carrier like your own cell: your duplicate attaches and strips its armour; when it
 *             dies your cells take on their colour (blue)
 *   hold      the cells pulse together: hold the button to reorganize; the fog clears, the map opens
 *   done      the full game
 *
 * Until then the world is calm (nothing spawns by itself) and the camera stays still. Pure (no DOM).
 */
import { OPENING } from './OriginConfig.js';
import { mutationOfKind } from './Mutations.js';
import type { Cell, Enemy, OriginSim, SimEvent } from './OriginSim.js';

export const OPENING_STEPS = ['food', 'prey', 'first', 'hunter', 'kill', 'second', 'toxic', 'antidote', 'carrier', 'hold', 'done'] as const;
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

/** A guide line from one thing to another; `danger` marks something coming for your cells. */
export interface GuideLine {
  from: { x: number; y: number };
  to: { x: number; y: number; radius: number };
  danger: boolean;
}

/**
 * What the screen shows to help: a short heading, a line saying why (owner 2026-12-08: the old few words were
 * too to the point), lines to follow, and whether you are being held still.
 */
export interface Guide {
  words: string;
  hint: string;
  lines: GuideLine[];
  held: boolean;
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
  /** The toxic cell, and the antidote. */
  toxin: Enemy | null = null;
  cure: Enemy | null = null;
  /** Seconds in the current step. */
  private since = 0;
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

  /** Your cell is held still while a hunter or a toxic cell comes for your duplicate. */
  get held(): boolean {
    return this.placed && (this.step === 'hunter' || this.step === 'toxic');
  }

  /** The help to show right now; null when there is none. */
  guide(): Guide | null {
    if (this.step === 'done') return null;
    const sim = this.sim;
    const m = sim.main;
    const dup = this.duplicate();
    const lines: GuideLine[] = [];
    const alive = (e: Enemy | null): e is Enemy => !!e && !this.gone(e);
    const say = (words: string, hint: string): Guide => ({ words, hint, lines, held: this.held });
    const you = (to: GuideLine['to']): void => void lines.push({ from: m, to, danger: false });
    switch (this.step) {
      case 'food': {
        const n = sim.nutrients[0];
        if (n) you({ x: n.x, y: n.y, radius: (n.size ?? OPENING.foodSize) * 4 });
        return n ? say('Food', 'Drift over it to take it in') : null;
      }
      case 'prey':
        if (!alive(this.target)) return null;
        you(this.target);
        return say('A smaller cell', 'Swallow it, and a part of you splits off');
      case 'first':
        if (dup) you(dup);
        return say('Your first duplicate', 'It follows you, and eats for the group');
      case 'hunter':
        if (!alive(this.hunter)) return null;
        if (dup) lines.push({ from: this.hunter, to: dup, danger: true });
        return say('A hunter', 'It goes for your duplicates. Watch.');
      case 'kill':
        if (!alive(this.hunter)) return null;
        you(this.hunter);
        return say('Now it is alone', 'With nothing left to chase, it is yours to eat');
      case 'second':
        if (dup) you(dup);
        return this.placed ? say('Another duplicate', 'You grow back what you lose') : null;
      case 'toxic':
        if (sim.cells.some((c) => this.sick(c))) return say('Poisoned', 'Your duplicate now carries something harmful');
        if (!alive(this.toxin)) return null;
        if (dup) lines.push({ from: this.toxin, to: dup, danger: true });
        return say('A toxic cell', 'Its touch poisons your duplicates');
      case 'antidote': {
        const shards = sim.enemies.filter((e) => e.shardGroup > 0 && !e.dying);
        if (shards.length > 0) {
          for (const s of shards) you(s);
          return say('The cure', 'Take in every piece');
        }
        if (!alive(this.cure)) return say('Poisoned', 'Your duplicate now carries something harmful');
        you(this.cure);
        return say('An antidote', 'Bring your duplicate to it, and it will break it open');
      }
      case 'carrier':
        if (!alive(this.carrier)) return !this.placed && this.cured ? say('Cured', 'The poison is gone') : null;
        you(this.carrier);
        return say('A carrier', 'Your duplicate can latch on and strip its shell');
      case 'hold':
        return say('Reorganize', 'Hold left click to fuse your group into one stronger cell');
    }
  }

  /** The antidote step ran to its cure. */
  private cured = false;

  private duplicate(): Cell | undefined {
    return this.sim.cells.find((c) => !c.isMain && c.state !== 'dying');
  }

  private sick(c: Cell): boolean {
    return !c.isMain && c.state !== 'dying' && !!c.mutation?.toxic;
  }

  /** How far you see (fraction of the shorter half-screen); grows with each step, eased. */
  sight = OPENING.sight as number;

  /** Where the sight is heading: wider each step, the whole screen at the end. */
  get sightGoal(): number {
    return this.step === 'done' ? 4 : OPENING.sight + OPENING.sightGrow * OPENING_STEPS.indexOf(this.step);
  }

  /** Skip straight to the full game. */
  skip(): void {
    if (this.sim.cells.some((c) => this.sick(c))) this.sim.applyAntidote(this.sim.main.x, this.sim.main.y);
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
    this.since += dt;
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
        } else if (this.gone(this.hunter)) this.jumpTo('toxic');
        break;
      case 'kill':
        if (this.gone(this.hunter)) this.next();
        break;
      case 'second':
        if (sim.duplicateCount > 0) this.next();
        break;
      case 'toxic':
        this.stepToxic(dt);
        break;
      case 'antidote':
        this.stepAntidote(events);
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

  /** The toxic cell heads for your duplicate (never your own cell, which would just pop it). */
  private stepToxic(dt: number): void {
    const sim = this.sim;
    const m = sim.main;
    const dup = this.duplicate();
    if (!dup) {
      sim.main.growth = 1;
      return;
    }
    const sick = sim.cells.find((c) => this.sick(c));
    if (sick) {
      // Hold on the poisoned duplicate long enough to see it.
      if (this.since >= OPENING.poisonedFor) this.next();
      else sick.toxicLife = sim.config.toxicLifetime;
      return;
    }
    const t = this.toxin;
    if (!t || this.gone(t)) {
      this.placed = false;
      return;
    }
    const d = Math.hypot(dup.x - t.x, dup.y - t.y) || 1e-6;
    const step = Math.min(d, OPENING.toxinSpeed * sim.scale * dt);
    t.x += ((dup.x - t.x) / d) * step;
    t.y += ((dup.y - t.y) / d) * step;
    const out = Math.hypot(t.x - m.x, t.y - m.y) || 1e-6;
    const keep = t.radius + m.radius * 0.8 + 2;
    if (out < keep) {
      t.x = m.x + ((t.x - m.x) / out) * keep;
      t.y = m.y + ((t.y - m.y) / out) * keep;
    }
    // It touched (or took too long): the duplicate is poisoned, with the plainest toxin.
    if (d <= t.radius + dup.radius || this.since >= OPENING.toxinLimit) {
      sim.poison(dup, mutationOfKind('plague'));
      t.dying = true;
      t.deathTime = 0;
      this.since = 0;
    }
  }

  /** The antidote is broken open by your duplicate; its pieces are small and slow here. */
  private stepAntidote(events: readonly SimEvent[]): void {
    const sim = this.sim;
    // The lesson cannot be failed: the poisoned duplicate neither wastes away nor wears out.
    for (const c of sim.cells) {
      c.harm = 0;
      c.frozen = 0;
      if (this.sick(c)) c.toxicLife = sim.config.toxicLifetime;
    }
    const dup = this.duplicate();
    if (!dup) sim.main.growth = 1;
    const small = ((sim.targetRadius(0) * sim.mainScale) / sim.scale) * OPENING.shardSize;
    for (const e of sim.enemies) {
      if (e.shardGroup <= 0 || e.dying) continue;
      e.units = e.home = Math.min(e.home, small);
      e.pace = OPENING.shardPace;
    }
    if (events.some((e) => e.type === 'antidote')) {
      this.cured = true;
      this.next();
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
    this.since = 0;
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
    } else if (this.step === 'toxic') {
      this.toxin = sim.spawnEnemy('toxic', x, y, units * OPENING.toxinSize);
      this.since = 0;
    } else if (this.step === 'antidote') {
      this.cure = sim.spawnCarrier(x, y, units * OPENING.cureSize, 0);
      this.cure.antidote = true;
      this.cure.hp = this.cure.maxHp = sim.config.carrierDamage * OPENING.carrierSeconds;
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
