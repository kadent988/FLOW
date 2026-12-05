/**
 * ALONE's rules (GAME_DESIGN.md, stage 6): a white void where moving leaves a trail of simple, colourful
 * abstract shapes. Nothing else: no enemies, goals, score or timer. Pure and seedable, no DOM; the stage draws.
 *
 * Proposals (not owner-decided): how movement picks a shape (slow = circles, steady = squares, sharp turns =
 * triangles, fast = bars), colour drifting with distance, lingering growing a ring, a click scattering shapes.
 * Owner, 2026-12-05 (entry 124): letters, numbers and symbols too; which phrases, and when, are proposals.
 * Every number here is a proposal. Distances are screen units, times seconds.
 */
import { mulberry32 } from '../../core/painting/Random.js';

export type Rgb = [number, number, number];
export type ShapeKind = 'circle' | 'square' | 'triangle' | 'bar' | 'ring' | 'glyph';
export const SHAPE_KINDS: readonly ShapeKind[] = ['circle', 'square', 'triangle', 'bar', 'ring', 'glyph'];

export const ALONE = {
  /** World chunk size: shapes are kept per chunk, and the stage bakes each chunk into one picture. */
  chunk: 480,
  /** Distance between shapes, slow to fast. */
  spacingSlow: 22,
  spacingFast: 40,
  /** Shape radius, slow to fast. */
  sizeSlow: 7,
  sizeFast: 28,
  /** Below this share of top speed you lay circles; above `fast` bars. */
  slow: 0.16,
  fast: 0.62,
  /** Turning faster than this (rad/s) lays triangles. */
  sharpTurn: 3,
  /** Distance travelled per colour of the palette (colours blend into each other). */
  colourLength: 1600,
  /** Slower than this (units/s) counts as lingering. */
  stillSpeed: 60,
  /** Lingering this long starts a ring growing where you are. */
  bloomDelay: 0.7,
  bloomRate: 55,
  bloomMax: 170,
  /** A ring smaller than this when you move on is not kept. */
  bloomMin: 24,
  /** A click scatters this many shapes this far around you. */
  burstCount: 8,
  burstReach: 70,
  /** Seconds a new shape animates in before it settles into the world. */
  live: 0.9,
  /** The trail writes a phrase every so often: the gap in distance between phrases (from .. to). */
  phraseGapMin: 1800,
  phraseGapMax: 4200,
  /** Letters are this much bigger than the shapes they replace, and this far apart (their own size times). */
  letterScale: 1.35,
  letterSpacing: 1.7,
  /** Share of ordinary shapes that come out as a stray number or symbol instead. */
  strayGlyph: 0.03,
  /** Share of a click's shapes that are symbols. */
  burstGlyph: 0.5,
} as const;

/** What the trail writes now and then: lonely, a little funny. */
export const PHRASES: readonly string[] = [
  'hello?', 'is anyone there', 'nothing', 'alone', 'still here', 'where am i', 'just me', 'echo echo echo',
  'far away', 'hum hum hum', '1 2 3 4', '????', '...', 'a b c', 'so quiet', 'keep going', 'no one', 'zero',
  'time?', 'more nothing', 'hi', 'wait', 'la la la', '9 8 7 6 5', 'up?', 'down?', 'forever', '∞',
];
/** Stray marks: numbers and symbols. */
export const SYMBOLS: readonly string[] = [
  '★', '♪', '?', '!', '✶', '♥', '∞', '@', '&', '#', '%', '~', '*', '+', '×', '÷', '=', '0', '1', '3', '7', '9', '☾', '✿', '♫', '§', '¿',
];

/** The soft colours of the title's ALONE column: rose, sky, sun, mint, lilac. */
export const PALETTE: readonly Rgb[] = [
  [240, 120, 130],
  [120, 170, 240],
  [250, 200, 90],
  [130, 210, 160],
  [190, 140, 230],
];

export interface Shape {
  id: number;
  kind: ShapeKind;
  /** The character of a glyph. */
  char?: string;
  /** Where it rests. */
  x: number;
  y: number;
  /** Where it starts when it animates in (a click's shapes fly out from you). */
  fromX: number;
  fromY: number;
  r: number;
  angle: number;
  colour: Rgb;
  alpha: number;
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

/** A ring growing while you linger. */
export interface Bloom {
  x: number;
  y: number;
  r: number;
}

export interface Bounds {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Which shape the way you move lays down. */
export function kindFor(speedNorm: number, turn: number): ShapeKind {
  if (speedNorm < ALONE.slow) return 'circle';
  if (Math.abs(turn) > ALONE.sharpTurn) return 'triangle';
  if (speedNorm > ALONE.fast) return 'bar';
  return 'square';
}

/** The trail's colour after travelling `d`: the palette in a loop, each colour blending into the next. */
export function colourAt(d: number): Rgb {
  const n = PALETTE.length;
  const f = (((d / ALONE.colourLength) % n) + n) % n;
  const i = Math.floor(f);
  const t = f - i;
  const a = PALETTE[i]!;
  const b = PALETTE[(i + 1) % n]!;
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** How many of the song's layers play for a drawing of `count` shapes: almost nothing at first, all of it later. */
export function layersFor(count: number): number {
  const steps = [40, 150, 400, 900, 1800];
  let n = 0;
  for (const s of steps) if (count >= s) n++;
  return n;
}

export const chunkOf = (v: number): number => Math.floor(v / ALONE.chunk);
export const chunkKey = (cx: number, cy: number): string => `${cx},${cy}`;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * Math.max(0, Math.min(1, t));

export class AloneSim {
  time = 0;
  /** Total distance travelled. */
  travelled = 0;
  /** Every shape ever made, by chunk. Nothing is ever removed: the trace is permanent. */
  readonly chunks = new Map<string, Shape[]>();
  count = 0;
  /** Shapes made since the stage last emptied this (it animates them and plays their sounds). */
  fresh: Shape[] = [];
  /** A ring kept when you moved on from lingering, since the stage last emptied this. */
  bloomsKept: Shape[] = [];
  bloom: Bloom | null = null;
  /** Everything drawn so far fits in here (null before the first shape). */
  bounds: Bounds | null = null;
  /** The phrase being written along the path, and the next letter. */
  phrase: { text: string; at: number } | null = null;
  private nextPhraseAt: number;
  private still = 0;
  private sinceDrop = 0;
  private lastX = NaN;
  private lastY = NaN;
  private nextId = 1;
  private rng: () => number;

  constructor(seed = 1) {
    this.rng = mulberry32(seed);
    this.nextPhraseAt = 600 + this.rng() * 900;
  }

  /** One step. `burst`: the player clicked. */
  step(dt: number, m: Mover, burst = false): void {
    this.time += dt;
    if (Number.isNaN(this.lastX)) {
      this.lastX = m.x;
      this.lastY = m.y;
    }
    const dx = m.x - this.lastX;
    const dy = m.y - this.lastY;
    const d = Math.hypot(dx, dy);
    // Shapes fall evenly along the path, even when a long frame moved you far.
    let from = 0;
    for (;;) {
      const spacing = this.spacing(m);
      if (this.sinceDrop + (d - from) < spacing) break;
      from += spacing - this.sinceDrop;
      this.sinceDrop = 0;
      const t = d > 0 ? from / d : 1;
      this.drop(m, this.lastX + dx * t, this.lastY + dy * t, this.travelled + from);
    }
    this.sinceDrop += d - from;
    this.travelled += d;
    this.lastX = m.x;
    this.lastY = m.y;

    // Lingering grows a ring; moving on keeps it if it grew enough.
    if (m.speed < ALONE.stillSpeed) {
      this.still += dt;
      if (this.still > ALONE.bloomDelay) {
        this.bloom ??= { x: m.x, y: m.y, r: 0 };
        this.bloom.r = Math.min(ALONE.bloomMax, this.bloom.r + ALONE.bloomRate * dt);
      }
    } else {
      if (this.bloom && this.bloom.r >= ALONE.bloomMin) {
        const ring = this.add({ kind: 'ring', x: this.bloom.x, y: this.bloom.y, fromX: this.bloom.x, fromY: this.bloom.y, r: this.bloom.r, angle: this.rng() * Math.PI * 2, colour: colourAt(this.travelled), alpha: 0.85 });
        this.bloomsKept.push(ring);
      }
      this.bloom = null;
      this.still = 0;
    }

    if (burst) this.scatter(m);
  }

  /** The pen is lifted off the paper (while a hold gathers): it moves to (x, y) and lays nothing, not even a ring. */
  lift(x: number, y: number): void {
    this.lastX = x;
    this.lastY = y;
    this.still = 0;
    this.bloom = null;
  }

  /** Every shape in the chunks touching the rectangle (x0, y0)-(x1, y1), oldest first. */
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

  /** Every shape that can reach into chunk (cx, cy): its own and its neighbours' (no shape is wider than a chunk). */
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

  /** The distance to the next shape: letters keep their own, wider spacing. */
  private spacing(m: Mover): number {
    const base = lerp(ALONE.spacingSlow, ALONE.spacingFast, m.speedNorm);
    if (!this.phrase) return base;
    const size = lerp(ALONE.sizeSlow, ALONE.sizeFast, m.speedNorm) * ALONE.letterScale;
    return Math.max(base, size * ALONE.letterSpacing);
  }

  private drop(m: Mover, x: number, y: number, at: number): void {
    const size = lerp(ALONE.sizeSlow, ALONE.sizeFast, m.speedNorm);
    // A phrase starts once you have come far enough, if you are moving at all.
    if (!this.phrase && at >= this.nextPhraseAt && m.speedNorm >= ALONE.slow) {
      this.phrase = { text: PHRASES[Math.floor(this.rng() * PHRASES.length)]!, at: 0 };
    }
    if (this.phrase) {
      const ch = this.phrase.text[this.phrase.at++]!;
      if (this.phrase.at >= this.phrase.text.length) {
        this.phrase = null;
        this.nextPhraseAt = at + ALONE.phraseGapMin + this.rng() * (ALONE.phraseGapMax - ALONE.phraseGapMin);
      }
      if (ch === ' ') return; // a gap between words
      const r = Math.max(10, size * ALONE.letterScale) * (0.92 + 0.16 * this.rng());
      this.add({ kind: 'glyph', char: ch, x, y, fromX: x, fromY: y, r, angle: m.heading + (this.rng() - 0.5) * 0.35, colour: colourAt(at), alpha: 0.95 });
      return;
    }
    if (this.rng() < ALONE.strayGlyph) {
      const r = Math.max(10, size * 1.2) * (0.85 + 0.3 * this.rng());
      this.add({ kind: 'glyph', char: SYMBOLS[Math.floor(this.rng() * SYMBOLS.length)]!, x, y, fromX: x, fromY: y, r, angle: (this.rng() - 0.5) * 0.8, colour: colourAt(at), alpha: 0.95 });
      return;
    }
    const kind = kindFor(m.speedNorm, m.turn);
    const r = size * (0.85 + 0.3 * this.rng());
    const twist = kind === 'square' ? (this.rng() - 0.5) * 0.6 : kind === 'circle' ? this.rng() * Math.PI * 2 : (this.rng() - 0.5) * 0.12;
    this.add({ kind, x, y, fromX: x, fromY: y, r, angle: m.heading + twist, colour: colourAt(at), alpha: 0.78 + 0.17 * this.rng() });
  }

  /** A click: a handful of shapes and symbols fly out around you and settle in a loose ring. */
  private scatter(m: Mover): void {
    const kind = kindFor(m.speedNorm, m.turn);
    const n = ALONE.burstCount;
    const turn = this.rng() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2 + (this.rng() - 0.5) * 0.3;
      const reach = ALONE.burstReach * (0.7 + 0.4 * this.rng());
      const r = lerp(ALONE.sizeSlow, ALONE.sizeFast, 0.5) * (0.85 + 0.3 * this.rng());
      const x = m.x + Math.cos(a) * reach;
      const y = m.y + Math.sin(a) * reach;
      const colour = colourAt(this.travelled + i * 90);
      if (this.rng() < ALONE.burstGlyph) {
        this.add({ kind: 'glyph', char: SYMBOLS[Math.floor(this.rng() * SYMBOLS.length)]!, x, y, fromX: m.x, fromY: m.y, r: r * 1.3, angle: (this.rng() - 0.5) * 0.7, colour, alpha: 0.95 });
      } else {
        this.add({ kind, x, y, fromX: m.x, fromY: m.y, r, angle: a, colour, alpha: 0.85 });
      }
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
