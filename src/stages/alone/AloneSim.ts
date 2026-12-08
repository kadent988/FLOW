/**
 * ALONE's rules (owner 2026-12-08: no grid, no echoes; "more shapes, sort of randomly trailed around the
 * cursor, random sizes, random shapes"; colour random at the start and changed by clicking). Moving scatters
 * flat shapes round you; they fly out from the pen and settle where they land. Nothing else: no goals, score
 * or timer. Pure and seedable, no DOM; the stage draws.
 *
 * Decided by the owner: shapes trailed round the cursor, random sizes and kinds, a random colour at the start,
 * clicking changes it. Every number here is a proposal. Distances are screen units, times seconds.
 */
import { mulberry32 } from '../../core/painting/Random.js';

export type Rgb = [number, number, number];
export type ShapeKind = 'circle' | 'square' | 'triangle' | 'diamond' | 'star' | 'ring' | 'bar' | 'hexagon' | 'half';
export const SHAPE_KINDS: readonly ShapeKind[] = ['circle', 'square', 'triangle', 'diamond', 'star', 'ring', 'bar', 'hexagon', 'half'];

export const ALONE = {
  /** World chunk size: shapes are kept per chunk, and the stage bakes each chunk into one picture. */
  chunk: 480,
  /** Distance travelled between drops. */
  spacing: 16,
  /** Shapes per drop, slow to fast. */
  perDropSlow: 1,
  perDropFast: 3,
  /** How far round the pen a shape lands: up to this, plus more the faster you go. */
  reach: 46,
  reachFast: 40,
  /** Shape size (radius) range; small ones are commoner. */
  sizeMin: 3,
  sizeMax: 30,
  /** How far each shape's colour strays from the current one: hue (degrees), saturation and lightness (%). */
  hueJitter: 16,
  satMin: 52,
  satMax: 80,
  lightMin: 54,
  lightMax: 74,
  /** A click's new colour is at least this far round the colour wheel from the last (degrees). */
  hueStepMin: 70,
  /** Seconds a new shape flies out and settles. */
  live: 0.45,
  /** The music thins after this long in ALONE, losing a layer every `thinStep` seconds. */
  thinStart: 300,
  thinStep: 150,
} as const;

/** The paper (almost white, very slightly warm). */
export const PAPER: Rgb = [252, 251, 247];

export interface Shape {
  id: number;
  kind: ShapeKind;
  /** Where it rests. */
  x: number;
  y: number;
  /** Where it flies out from (the pen when it was made). */
  fromX: number;
  fromY: number;
  r: number;
  angle: number;
  colour: Rgb;
  /** Sim time it was made. */
  born: number;
}

/** What the sim reads of the shared handling each step. */
export interface Mover {
  x: number;
  y: number;
  speed: number;
  speedNorm: number;
  heading: number;
  turn: number;
}

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** HSL (degrees, %, %) to RGB 0..255. */
export function hsl(h: number, s: number, l: number): Rgb {
  const hh = (((h % 360) + 360) % 360) / 360;
  const ss = s / 100;
  const ll = l / 100;
  const q = ll < 0.5 ? ll * (1 + ss) : ll + ss - ll * ss;
  const p = 2 * ll - q;
  const ch = (t: number): number => {
    const u = ((t % 1) + 1) % 1;
    if (u < 1 / 6) return p + (q - p) * 6 * u;
    if (u < 1 / 2) return q;
    if (u < 2 / 3) return p + (q - p) * (2 / 3 - u) * 6;
    return p;
  };
  return [Math.round(ch(hh + 1 / 3) * 255), Math.round(ch(hh) * 255), Math.round(ch(hh - 1 / 3) * 255)];
}

/**
 * How many of the song's layers play: almost nothing at first, more as the drawing grows, then, over a long
 * session (`seconds` in ALONE), thinning again until nearly silent.
 */
export function layersFor(count: number, seconds = 0): number {
  const steps = [60, 250, 700, 1500, 3000];
  let n = 0;
  for (const s of steps) if (count >= s) n++;
  const thin = seconds <= ALONE.thinStart ? 5 : 5 - Math.floor((seconds - ALONE.thinStart) / ALONE.thinStep);
  return Math.max(0, Math.min(n, thin));
}

export const chunkOf = (v: number): number => Math.floor(v / ALONE.chunk);
export const chunkKey = (cx: number, cy: number): string => `${cx},${cy}`;

export class AloneSim {
  time = 0;
  travelled = 0;
  /** The current colour's hue (degrees): random at the start, changed by a click. */
  hue: number;
  /** Every shape ever made, by chunk. Nothing is removed: the trace is permanent. */
  readonly chunks = new Map<string, Shape[]>();
  count = 0;
  /** Shapes made since the stage last emptied this (it animates them and plays their sounds). */
  fresh: Shape[] = [];
  bounds: Bounds | null = null;
  private sinceDrop = 0;
  private lastX = NaN;
  private lastY = NaN;
  private nextId = 1;
  private rng: () => number;

  constructor(seed = 1) {
    this.rng = mulberry32(seed);
    this.hue = this.rng() * 360;
  }

  /** One step: shapes are dropped evenly along the path, even when a long frame moved you far. */
  step(dt: number, m: Mover): void {
    this.time += dt;
    if (Number.isNaN(this.lastX)) {
      this.lastX = m.x;
      this.lastY = m.y;
    }
    const dx = m.x - this.lastX;
    const dy = m.y - this.lastY;
    const d = Math.hypot(dx, dy);
    let from = 0;
    while (this.sinceDrop + (d - from) >= ALONE.spacing) {
      from += ALONE.spacing - this.sinceDrop;
      this.sinceDrop = 0;
      const t = d > 0 ? from / d : 1;
      this.drop(m, this.lastX + dx * t, this.lastY + dy * t);
    }
    this.sinceDrop += d - from;
    this.travelled += d;
    this.lastX = m.x;
    this.lastY = m.y;
  }

  /** A click: a new colour, well round the wheel from the last. */
  recolour(): number {
    const step = ALONE.hueStepMin + this.rng() * (360 - 2 * ALONE.hueStepMin);
    this.hue = (this.hue + step) % 360;
    return this.hue;
  }

  /** The pen is lifted off the paper (while a hold gathers): it moves to (x, y) and lays nothing. */
  lift(x: number, y: number): void {
    this.lastX = x;
    this.lastY = y;
  }

  /** Every shape in the chunks touching the rectangle, oldest first. */
  shapesNear(x0: number, y0: number, x1: number, y1: number): Shape[] {
    const out: Shape[] = [];
    for (let cy = chunkOf(y0); cy <= chunkOf(y1); cy++) {
      for (let cx = chunkOf(x0); cx <= chunkOf(x1); cx++) {
        const list = this.chunks.get(chunkKey(cx, cy));
        if (list) out.push(...list);
      }
    }
    return out.sort((a, b) => a.id - b.id);
  }

  /** Every shape that can reach into chunk (cx, cy): its own and its neighbours' (none is wider than a chunk). */
  shapesForChunk(cx: number, cy: number): Shape[] {
    const c = ALONE.chunk;
    return this.shapesNear((cx - 1) * c, (cy - 1) * c, (cx + 2) * c - 1, (cy + 2) * c - 1);
  }

  /** Every shape, oldest first. */
  all(): Shape[] {
    const out: Shape[] = [];
    for (const list of this.chunks.values()) out.push(...list);
    return out.sort((a, b) => a.id - b.id);
  }

  /** The colour of one new shape: the current hue, strayed a little. */
  colour(): Rgb {
    const r = this.rng;
    return hsl(this.hue + (r() * 2 - 1) * ALONE.hueJitter, ALONE.satMin + r() * (ALONE.satMax - ALONE.satMin), ALONE.lightMin + r() * (ALONE.lightMax - ALONE.lightMin));
  }

  private drop(m: Mover, x: number, y: number): void {
    const r = this.rng;
    const fast = Math.max(0, Math.min(1, m.speedNorm));
    const n = Math.round(ALONE.perDropSlow + (ALONE.perDropFast - ALONE.perDropSlow) * fast * r());
    for (let k = 0; k < n; k++) {
      const a = r() * Math.PI * 2;
      const reach = (ALONE.reach + ALONE.reachFast * fast) * Math.sqrt(r());
      const size = ALONE.sizeMin + (ALONE.sizeMax - ALONE.sizeMin) * r() * r();
      this.add({ kind: SHAPE_KINDS[Math.floor(r() * SHAPE_KINDS.length)]!, x: x + Math.cos(a) * reach, y: y + Math.sin(a) * reach, fromX: x, fromY: y, r: size, angle: r() * Math.PI * 2, colour: this.colour() });
    }
  }

  private add(s: Omit<Shape, 'id' | 'born'>): Shape {
    const shape: Shape = { ...s, id: this.nextId++, born: this.time };
    const key = chunkKey(chunkOf(shape.x), chunkOf(shape.y));
    let list = this.chunks.get(key);
    if (!list) this.chunks.set(key, (list = []));
    list.push(shape);
    this.fresh.push(shape);
    this.count++;
    const reach = shape.r * 1.5;
    const b = this.bounds;
    if (!b) this.bounds = { x0: shape.x - reach, y0: shape.y - reach, x1: shape.x + reach, y1: shape.y + reach };
    else {
      b.x0 = Math.min(b.x0, shape.x - reach);
      b.y0 = Math.min(b.y0, shape.y - reach);
      b.x1 = Math.max(b.x1, shape.x + reach);
      b.y1 = Math.max(b.y1, shape.y + reach);
    }
    return shape;
  }
}
