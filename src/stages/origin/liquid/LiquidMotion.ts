/**
 * The liquid's behaviour on top of the rules: sticky bridges between duplicates, enemies sliding out of
 * their parent when they divide, and the group melting together in a reorganization. Expression only:
 * it reads where the simulation put things and never moves them. Pure (no DOM), so it can be tested.
 */
import type { CellDesign } from '../../../core/painting/CellDesign.js';
import type { LiquidSettings } from './LiquidConfig.js';

/** Bodies of one group flow into each other; different groups never do. */
export const GROUP = { prey: 0, hunter: 1, player: 2, boss: 3 } as const;
export type Group = (typeof GROUP)[keyof typeof GROUP];

/** One cell to draw, in world coordinates (pixels at zoom 1). */
export interface LiquidBody {
  /** Unique across player cells and enemies. */
  key: string;
  id: number;
  group: Group;
  x: number;
  y: number;
  r: number;
  heading: number;
  /** 0..1 */
  stretch: number;
  /** The design's own time (hungry cells run faster). */
  t: number;
  design: CellDesign;
  /** 0..1 washed out (hungry, worn down). */
  grey: number;
  shiver: number;
  level: number;
  /** Hunters: spikes and an eye. */
  hunter: boolean;
  main: boolean;
  /** Just divided (sim pulse 0..1). */
  pulse: number;
  /** Toxic: dark, mottled murk (0..1). Optional. */
  murk?: number;
}

export interface Bridge {
  a: string;
  b: string;
  /** Neck radius in world pixels, and how drawn out it is (0 = touching, 1 = about to snap). */
  width: number;
  pull: number;
  /** 1 = whole; after snapping the two ends retract as this falls to 0. */
  hold: number;
}

/**
 * The field of one body at distance `d` outside its rim (negative inside), with softness `k`. Fields of
 * a group are added up; the surface is where the sum is 1, so one body alone keeps its exact outline.
 */
export function fieldAt(d: number, k: number): number {
  return Math.exp(-Math.max(-9, Math.min(12, d / k)));
}

/** The widest gap two equal bodies of softness `k` still close by themselves (without a bridge). */
export function selfBridgeGap(k: number): number {
  return 2 * k * Math.LN2;
}

/** Neck radius for a gap: thins smoothly as it is drawn out, and is 0 at the snapping point. */
export function neckWidth(gap: number, minR: number, s: LiquidSettings): number {
  const pull = Math.max(0, Math.min(1, gap / (s.snapGap * minR)));
  return minR * s.neck * Math.pow(1 - pull, 0.6);
}

interface Link {
  a: string;
  b: string;
  snapped: number;
  width: number;
  pull: number;
}
interface Birth {
  parent: string;
  age: number;
}

const ease = (u: number): number => u * u * (3 - 2 * u);

export class LiquidMotion {
  private links = new Map<string, Link>();
  private births = new Map<string, Birth>();
  private seen = new Set<string>();
  private first = true;
  /** 0 = separate cells, 1 = the group is one body of liquid. */
  melt = 0;
  /** How much bigger the main cell is drawn after drinking in the group; it settles after the fusion. */
  swell = 0;

  constructor(readonly settings: LiquidSettings) {}

  reset(): void {
    this.links.clear();
    this.births.clear();
    this.seen.clear();
    this.first = true;
    this.melt = 0;
    this.swell = 0;
  }

  /**
   * Advance one frame. Moves newborn enemies' drawn position (in place, in `bodies`) and returns the
   * bridges to draw. `fusing` = a reorganization is under way, `fuseSeconds` how long it takes.
   */
  step(dt: number, bodies: LiquidBody[], fusing: boolean, fuseSeconds: number): Bridge[] {
    const s = this.settings;
    // Melting is complete a little before the sim swaps the group for one cell, so the swap is unseen.
    this.melt = fusing ? Math.min(1, this.melt + dt / (fuseSeconds * 0.6)) : Math.max(0, this.melt - dt / 0.5);
    const byKey = new Map(bodies.map((b) => [b.key, b]));
    this.stepBirths(dt, bodies, byKey);
    this.absorb(dt, bodies, fusing);

    const group = bodies.filter((b) => b.group === GROUP.player);
    const count = new Map<string, number>();
    const add = (k: string): void => void count.set(k, (count.get(k) ?? 0) + 1);
    for (const [key, l] of this.links) {
      const a = byKey.get(l.a);
      const b = byKey.get(l.b);
      if (!a || !b) {
        this.links.delete(key);
        continue;
      }
      const minR = Math.min(a.r, b.r);
      const gap = Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
      if (l.snapped > 0 || gap > s.snapGap * minR) {
        l.snapped += dt;
        if (l.snapped > s.retract) this.links.delete(key);
        continue;
      }
      add(l.a);
      add(l.b);
      l.pull = Math.max(0, Math.min(1, gap / (s.snapGap * minR)));
      // Necks swell into place instead of appearing.
      l.width += (neckWidth(gap, minR, s) - l.width) * (1 - Math.exp(-14 * dt));
    }
    // Cells that touch join, nearest pairs first, up to a few bridges each.
    const touching: { key: string; a: LiquidBody; b: LiquidBody; gap: number }[] = [];
    for (let i = 0; i < group.length; i++) {
      for (let j = i + 1; j < group.length; j++) {
        const a = group[i] as LiquidBody;
        const b = group[j] as LiquidBody;
        const reach = a.r + b.r + s.joinGap * Math.min(a.r, b.r);
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        if (dx * dx + dy * dy > reach * reach) continue;
        const key = a.key < b.key ? `${a.key}|${b.key}` : `${b.key}|${a.key}`;
        if (!this.links.has(key)) touching.push({ key, a, b, gap: Math.hypot(dx, dy) - a.r - b.r });
      }
    }
    touching.sort((p, q) => p.gap - q.gap);
    for (const t of touching) {
      if ((count.get(t.a.key) ?? 0) >= s.bridgesPerCell || (count.get(t.b.key) ?? 0) >= s.bridgesPerCell) continue;
      add(t.a.key);
      add(t.b.key);
      this.links.set(t.key, { a: t.a.key, b: t.b.key, snapped: 0, width: 0, pull: 0 });
    }
    const out: Bridge[] = [];
    for (const l of this.links.values()) if (l.width > 0) out.push({ a: l.a, b: l.b, width: l.width, pull: l.pull, hold: 1 - l.snapped / s.retract });
    // A dividing enemy is held to its parent by a neck until it has slid out.
    for (const [key, b] of this.births) {
      const child = byKey.get(key);
      const parent = byKey.get(b.parent);
      if (!child || !parent) continue;
      // Still deep inside: no neck to see yet.
      if (Math.hypot(child.x - parent.x, child.y - parent.y) < parent.r - child.r * 0.5) continue;
      const u = b.age / s.birth;
      const w = Math.min(child.r, parent.r) * s.neck * 1.6 * (1 - u);
      if (w > 0) out.push({ a: key, b: b.parent, width: w, pull: u, hold: 1 });
    }
    return out;
  }

  /**
   * Reorganizing: cells that reach the main one drain into it and it swells, so when the rules swap the
   * group for one cell, that cell is already there, its nucleus whole and its size carried on.
   */
  private absorb(dt: number, bodies: LiquidBody[], fusing: boolean): void {
    const main = bodies.find((b) => b.group === GROUP.player && b.main);
    if (!main) return;
    if (fusing) {
      let drunk = 0;
      let others = 0;
      for (const b of bodies) {
        if (b.group !== GROUP.player || b.main) continue;
        others++;
        const near = Math.max(0, 1 - Math.hypot(b.x - main.x, b.y - main.y) / ((main.r + b.r) * 1.2));
        const u = ease(Math.min(1, near * 1.3));
        b.r *= 1 - u;
        drunk += u;
      }
      const full = Math.min(this.settings.swell, (others * this.settings.swell) / 12 + 0.15);
      this.swell += ((others > 0 ? (drunk / others) * full : 0) - this.swell) * (1 - Math.exp(-20 * dt));
    } else this.swell *= Math.exp(-3 * dt);
    main.r *= 1 + this.swell;
  }

  /** Spot enemies that just split off another, and start them inside it. */
  private stepBirths(dt: number, bodies: LiquidBody[], byKey: Map<string, LiquidBody>): void {
    const s = this.settings;
    const now = new Set<string>();
    for (const b of bodies) {
      now.add(b.key);
      // Player cells are born at their parent's exact position by the rules, so they need no help.
      if (this.first || this.seen.has(b.key) || b.group === GROUP.player) continue;
      let parent: LiquidBody | null = null;
      let best = Infinity;
      for (const p of bodies) {
        if (p === b || p.group !== b.group || !this.seen.has(p.key)) continue;
        // Both halves pulse when they divide; the boss buds without one.
        if (b.group !== GROUP.boss && (b.pulse < 0.6 || p.pulse < 0.6)) continue;
        const d = Math.hypot(p.x - b.x, p.y - b.y);
        if (d < (p.r + b.r) * 1.15 && d < best) {
          best = d;
          parent = p;
        }
      }
      if (parent) this.births.set(b.key, { parent: parent.key, age: 0 });
    }
    this.seen = now;
    this.first = false;
    for (const [key, birth] of this.births) {
      birth.age += dt;
      const child = byKey.get(key);
      const parent = byKey.get(birth.parent);
      if (birth.age >= s.birth || !child || !parent) {
        this.births.delete(key);
        continue;
      }
      const u = ease(birth.age / s.birth);
      child.x = parent.x + (child.x - parent.x) * u;
      child.y = parent.y + (child.y - parent.y) * u;
    }
  }
}
