/**
 * The liquid's behaviour on top of the rules: sticky bridges between duplicates, enemies sliding out of
 * their parent when they divide, and the group melting together in a reorganization. Expression only:
 * it reads where the simulation put things and never moves them. Pure (no DOM), so it can be tested.
 */
import { rimProfile, type CellDesign } from '../../../core/painting/CellDesign.js';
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
  /** A body shape on top of the liquid (owner 2026-12-04, entry 106): FORM.plus (cleanser), FORM.spiky
   * (spikes); `spin` is the shape's world angle. Optional. */
  form?: number;
  /** How strongly the form shapes the rim (1 = fully, the default). */
  formMix?: number;
  /** A second form blended in (the main cell's second hyper-mutation), with its own strength and turn. */
  form2?: number;
  formMix2?: number;
  spin2?: number;
  spin?: number;
  /** Tendrils (entry 107): parts of the liquid reaching out, as [world angle, length in radii] pairs. */
  reach?: number[];
  /** Toxic: dark, mottled murk (0..1). Optional. */
  murk?: number;
  /** A big main cell's calmer rim (owner 2026-12-08): its lumps scaled by this (0..1), and this many smoothing passes. Optional. */
  calm?: number;
  smooth?: number;
  /** Filled in by LiquidMotion: where the sloshing liquid has been thrown (world direction, fraction of the radius). */
  sloshX?: number;
  sloshY?: number;
  /** Filled in by LiquidMotion: how wildly the rim churns (0..1) while a group pours in. */
  churn?: number;
  /** Filled in by LiquidMotion: 0..1 how far this cell has dissolved into liquid (its core and nucleus fade). */
  dissolve?: number;
  /** Filled in by LiquidMotion: the soft-body rim, RING samples by WORLD angle (sample i at i/RING turns), in radii. */
  ring?: Float32Array;
}

/** Points on a soft-body rim. */
export const RING = 48;
/** Cosine and sine of 1..5 times each ring point's angle (100 cells: tens of thousands of trig calls a frame saved). */
export const TRIG = (() => {
  const of = (f: (a: number) => number, k: number): Float32Array => Float32Array.from({ length: RING }, (_, i) => f(((k * i) / RING) * Math.PI * 2));
  return {
    c1: of(Math.cos, 1), s1: of(Math.sin, 1), c2: of(Math.cos, 2), s2: of(Math.sin, 2), c3: of(Math.cos, 3), s3: of(Math.sin, 3),
    c4: of(Math.cos, 4), s4: of(Math.sin, 4), c5: of(Math.cos, 5), s5: of(Math.sin, 5),
  };
})();
/** Seconds between new resting shapes of one cell. */
const REST_EVERY = 1 / 30;
/** The rim's springs take at most 1 / this long a step: one a frame from 100 frames a second up. */
const RING_HZ = 98;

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
/** One cell's sloshing liquid: last position and velocity, and the spring (offset, its velocity), in radii. */
interface Slosh {
  x: number;
  y: number;
  vx: number;
  vy: number;
  ox: number;
  oy: number;
  wx: number;
  wy: number;
  churn: number;
  /** How much of this cell the main one has drunk so far (reorganizing). */
  drunk: number;
  /** Soft-body rim: each point's reach (radii) and its speed, by world angle. */
  h: Float32Array;
  hv: Float32Array;
  /** The resting shape, its squared sum, and the time until the next one. */
  rest: Float32Array;
  rest2: number;
  restIn: number;
  /** The wandering resting shape: low waves whose sizes and phases drift. */
  seed: number;
}

const ease = (u: number): number => u * u * (3 - 2 * u);

export class LiquidMotion {
  private links = new Map<string, Link>();
  private births = new Map<string, Birth>();
  private seen = new Set<string>();
  private first = true;
  private slosh = new Map<string, Slosh>();
  /** 0 = separate cells, 1 = the group is one body of liquid. */
  melt = 0;
  /** How much bigger the main cell is drawn after drinking in the group; it settles after the fusion. */
  swell = 0;

  constructor(readonly settings: LiquidSettings) {}

  reset(): void {
    this.links.clear();
    this.births.clear();
    this.seen.clear();
    this.slosh.clear();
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
    this.stepSlosh(dt, bodies);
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
    // Reorganizing: every cell pours into the main one along a stream, whatever bridges it had.
    const main = group.find((b) => b.main);
    if (main && this.melt > 0.05) {
      for (const b of group) {
        if (b === main || b.r < 0.5) continue;
        const gap = Math.hypot(b.x - main.x, b.y - main.y) - b.r - main.r;
        const reach = main.r * 3;
        if (gap > reach) continue;
        const pull = Math.max(0, gap / reach);
        out.push({ a: b.key, b: main.key, width: b.r * s.neck * 1.5 * Math.min(1, this.melt * 2) * (1 - 0.5 * pull), pull, hold: 1 });
      }
    }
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
    const s = this.settings;
    const ms = this.slosh.get(main.key);
    if (fusing) {
      let drunk = 0;
      let others = 0;
      for (const b of bodies) {
        if (b.group !== GROUP.player || b.main) continue;
        others++;
        const dx = main.x - b.x;
        const dy = main.y - b.y;
        const dist = Math.hypot(dx, dy) || 1;
        const near = Math.max(0, 1 - dist / ((main.r + b.r) * 1.2));
        const u = ease(Math.min(1, near * 1.3));
        // Dissolving: it stops being a cell and pours in as a drop of liquid, drawn out toward the main one.
        b.dissolve = Math.max(this.melt, u);
        b.heading = Math.atan2(dy, dx);
        b.stretch = Math.max(b.stretch, this.melt * s.pour);
        const st = this.slosh.get(b.key);
        if (st && ms) {
          // What it brings throws the main cell's liquid onward (in the way it was going) and churns the rim.
          const du = Math.max(0, u - st.drunk);
          const share = (b.r * b.r) / Math.max(1, main.r * main.r);
          const rvx = (st.vx - ms.vx) / Math.max(1, main.r);
          const rvy = (st.vy - ms.vy) / Math.max(1, main.r);
          const k = du * share * s.pourPush;
          ms.wx += k * (dx / dist) * 6 + k * rvx * 0.15;
          ms.wy += k * (dy / dist) * 6 + k * rvy * 0.15;
          ms.churn += du * Math.min(1, share * 4) * 1.5;
          st.drunk = Math.max(st.drunk, u);
        }
        b.r *= 1 - u;
        drunk += u;
      }
      const full = Math.min(this.settings.swell, (others * this.settings.swell) / 12 + 0.15);
      this.swell += ((others > 0 ? (drunk / others) * full : 0) - this.swell) * (1 - Math.exp(-20 * dt));
    } else this.swell *= Math.exp(-3 * dt);
    main.r *= 1 + this.swell;
  }

  /**
   * The liquid's inertia: each cell's outer layer is a damped spring thrown by every change of the
   * cell's velocity, so it lags when the cell sets off and surges forward when it stops, then sways
   * back and forth until it settles.
   */
  private stepSlosh(dt: number, bodies: LiquidBody[]): void {
    const s = this.settings;
    const om = 2 * Math.PI * s.sloshHz;
    const now = new Set<string>();
    for (const b of bodies) {
      now.add(b.key);
      let st = this.slosh.get(b.key);
      if (!st) {
        st = { x: b.x, y: b.y, vx: 0, vy: 0, ox: 0, oy: 0, wx: 0, wy: 0, churn: 0, drunk: 0, h: new Float32Array(RING).fill(-1), hv: new Float32Array(RING), rest: new Float32Array(RING), rest2: RING, restIn: 0, seed: (b.id * 2654435761) % 1000 };
        this.slosh.set(b.key, st);
      }
      if (dt > 0 && b.r > 0) {
        const dx = b.x - st.x;
        const dy = b.y - st.y;
        // A jump (respawn, wrap) is not movement.
        const jumped = Math.hypot(dx, dy) > b.r * 4 + 60;
        const vx = jumped ? 0 : dx / dt;
        const vy = jumped ? 0 : dy / dt;
        const ax = jumped ? 0 : vx - st.vx;
        const ay = jumped ? 0 : vy - st.vy;
        if (!jumped) {
          // The liquid keeps going when the cell changes speed: thrown against the change.
          st.wx -= (ax / b.r) * s.inertia;
          st.wy -= (ay / b.r) * s.inertia;
        }
        this.stepRing(st, b, dt, ax / b.r, ay / b.r);
        st.vx = vx;
        st.vy = vy;
        // The spring, in small steps so a long frame stays stable.
        const n = Math.max(1, Math.ceil(dt / (1 / 120)));
        const h = dt / n;
        for (let i = 0; i < n; i++) {
          st.wx += (-om * om * st.ox - 2 * s.sloshDamp * om * st.wx) * h;
          st.wy += (-om * om * st.oy - 2 * s.sloshDamp * om * st.wy) * h;
          st.ox += st.wx * h;
          st.oy += st.wy * h;
        }
        const o = Math.hypot(st.ox, st.oy);
        if (o > s.sloshMax) {
          // Against the wall of its reach: it stops there and loses most of its swing.
          st.ox *= s.sloshMax / o;
          st.oy *= s.sloshMax / o;
          const out = (st.wx * st.ox + st.wy * st.oy) / s.sloshMax;
          if (out > 0) {
            st.wx -= (out * st.ox) / s.sloshMax;
            st.wy -= (out * st.oy) / s.sloshMax;
          }
        }
        st.churn *= Math.exp(-dt / 0.9);
      }
      st.x = b.x;
      st.y = b.y;
      b.sloshX = st.ox;
      b.sloshY = st.oy;
      b.churn = Math.min(1, st.churn);
    }
    for (const k of this.slosh.keys()) if (!now.has(k)) this.slosh.delete(k);
    this.collide(bodies);
    for (const b of bodies) {
      const st = this.slosh.get(b.key);
      if (st && st.h[0]! >= 0) b.ring = st.h;
    }
  }

  private profile = new Float32Array(RING);

  /**
   * The soft-body rim: every point is a spring toward a resting shape that keeps wandering, pulled level
   * by its neighbours (so a push runs round as a wave), thrown by changes of speed, and the ring keeps its
   * area. `kx, ky` = this frame's change of velocity, in radii per second.
   */
  private stepRing(st: Slosh, b: LiquidBody, dt: number, kx: number, ky: number): void {
    const s = this.settings;
    const h = st.h;
    const hv = st.hv;
    const rest = st.rest;
    // The resting shape wanders slowly, so it is worked out about 30 times a second, not every frame
    // (each cell at its own moment: 100 cells were a quarter of the frame).
    st.restIn -= dt;
    if (st.restIn <= 0) {
      st.restIn = h[0]! < 0 ? REST_EVERY * ((b.id * 0.618) % 1) : REST_EVERY;
      this.restingShape(st, b);
    }
    if (h[0]! < 0) {
      h.set(rest);
      return;
    }
    // A change of speed throws the liquid against it: the side it is thrown toward reaches out.
    if (kx !== 0 || ky !== 0) {
      const { c1, s1 } = TRIG;
      const tx = kx * s.ringKick;
      const ty = ky * s.ringKick;
      for (let i = 0; i < RING; i++) hv[i] = hv[i]! - (tx * c1[i]! + ty * s1[i]!);
    }
    const n = Math.max(1, Math.ceil(dt * RING_HZ));
    const step = dt / n;
    const stiff = s.ringStiff * step;
    const tension = s.ringTension * step;
    const keep = 1 - s.ringDamp * step;
    const floor = s.ringFloor;
    for (let k = 0; k < n; k++) {
      const first = h[0]!;
      let left = h[RING - 1]!;
      let at = first;
      let area = 0;
      for (let i = 0; i < RING; i++) {
        const right = i + 1 < RING ? h[i + 1]! : first;
        const v = hv[i]! * keep + stiff * (rest[i]! - at) + tension * (left + right - 2 * at);
        hv[i] = v;
        let to = at + v * step;
        if (to < floor) to = floor;
        h[i] = to;
        area += to * to;
        left = at;
        at = right;
      }
      // Liquid does not appear or vanish: keep the area of the resting shape.
      const fix = Math.sqrt(st.rest2 / Math.max(1e-6, area));
      for (let i = 0; i < RING; i++) {
        const to = h[i]! * fix;
        h[i] = to < floor ? floor : to;
      }
    }
  }

  /** Where the rim would settle now: some of the design's own outline, plus slow waves that never repeat. */
  private restingShape(st: Slosh, b: LiquidBody): void {
    const s = this.settings;
    rimProfile(b.design, b.t, this.profile);
    const T = b.t * s.wanderRate;
    const sd = st.seed;
    const G = TRIG;
    // The three waves are sin(k a + phase): with the phases fixed for this frame, sin(ka + p) =
    // sin(ka) cos(p) + cos(ka) sin(p), so the angles come from tables.
    const p2 = sd + 1.3 * Math.sin(T * 0.7 + sd);
    const p3 = -sd * 1.7 + 1.1 * Math.sin(T * 0.41 + sd * 3);
    const p5 = sd * 0.3 + T * 0.9;
    const a2 = 0.5 + 0.5 * Math.sin(T * 0.53 + sd * 2);
    const a3 = (0.5 + 0.5 * Math.sin(T * 0.37 + sd)) * 0.7;
    const cp2 = Math.cos(p2) * a2, sp2 = Math.sin(p2) * a2;
    const cp3 = Math.cos(p3) * a3, sp3 = Math.sin(p3) * a3;
    const cp5 = Math.cos(p5) * 0.25, sp5 = Math.sin(p5) * 0.25;
    const turn = b.heading / (Math.PI * 2);
    let rest2 = 0;
    for (let i = 0; i < RING; i++) {
      // The design is drawn along the heading; look it up in the body's own frame.
      let la = i / RING - turn;
      la -= Math.floor(la);
      const p = this.profile[Math.floor(la * RING) % RING]!;
      const wv = G.s2[i]! * cp2 + G.c2[i]! * sp2 + (G.s3[i]! * cp3 + G.c3[i]! * sp3) + (G.s5[i]! * cp5 + G.c5[i]! * sp5);
      const t = 1 + (p - 1) * s.shape * s.ringDesign + wv * s.wander * 0.5;
      st.rest[i] = t;
      rest2 += t * t;
    }
    st.rest2 = rest2;
  }

  /**
   * Cells of different kinds (and your cells with enemies) are soft bodies that cannot pass through each
   * other: each rim point that would reach into the other flattens against it, and the ring's area
   * pushes the liquid out sideways.
   */
  private collide(bodies: LiquidBody[]): void {
    const s = this.settings;
    const press = (a: LiquidBody, st: Slosh, b: LiquidBody): void => {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const D = Math.hypot(dx, dy);
      const R = b.r * 0.92;
      if (D < 1e-6 || D > a.r * 1.6 + R) return;
      let squashed = 0;
      const G = TRIG;
      for (let i = 0; i < RING; i++) {
        const ux = G.c1[i]!;
        const uy = G.s1[i]!;
        const proj = ux * dx + uy * dy;
        if (proj <= 0) continue;
        const perp2 = D * D - proj * proj;
        if (perp2 >= R * R) continue;
        const enter = (proj - Math.sqrt(R * R - perp2)) / a.r;
        if (st.h[i]! > enter) {
          const was = st.h[i]!;
          st.h[i] = Math.max(s.ringFloor, enter);
          squashed += was - st.h[i]!;
          if (st.hv[i]! > 0) st.hv[i] = 0;
        }
      }
      if (squashed <= 0) return;
      // The squeezed liquid goes somewhere: the far side bulges.
      const spread = squashed / RING;
      for (let i = 0; i < RING; i++) {
        const away = -(G.c1[i]! * dx + G.s1[i]! * dy) / D;
        st.hv[i] = st.hv[i]! + spread * 40 * (0.6 + Math.max(0, away));
      }
    };
    const players = bodies.filter((b) => b.group === GROUP.player && b.r > 0.5);
    const others = bodies.filter((b) => b.group !== GROUP.player && b.r > 0.5);
    for (const a of players) {
      const sa = this.slosh.get(a.key);
      for (const b of others) {
        const sb = this.slosh.get(b.key);
        if (Math.abs(a.x - b.x) > (a.r + b.r) * 1.6 || Math.abs(a.y - b.y) > (a.r + b.r) * 1.6) continue;
        if (sa && sa.h[0]! >= 0) press(a, sa, b);
        if (sb && sb.h[0]! >= 0) press(b, sb, a);
      }
    }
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
