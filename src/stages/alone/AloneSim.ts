/**
 * ALONE's rules: the grid (ORIGIN_ROADMAP.md section 8, owner 2026-12-07). Moving fills the cells you cross
 * with small flat squares; squares never overlap. Speed picks the colour, direction shifts it a little;
 * crossing an old square deepens it one step. Now and then a block of your old squares comes back elsewhere,
 * pale and incomplete, a little more wrong each time ("echoes": never announced, never timed). No words, no
 * symbols, no shapes from earlier stages. Pure and seedable, no DOM; the stage draws.
 *
 * Decided by the owner: the grid, squares never overlap, no borrowed shapes, no words. Every number here is
 * a proposal. Distances are screen units (the world), times seconds; cells are counted in whole cells.
 */
import { mulberry32 } from '../../core/painting/Random.js';

export type Rgb = [number, number, number];

export const ALONE = {
  /** One grid cell, in world units (open: the cell size on screen). */
  cell: 18,
  /** The white gap round each square, each side, in world units. */
  gap: 1.5,
  /** Cells per side of a chunk: cells are kept, and the stage bakes pictures, per chunk. */
  chunk: 32,
  /** Crossing an old square deepens it, up to this many steps, each this much darker. */
  maxDepth: 6,
  deepen: 0.1,
  /** How far direction shifts the colour, in palette steps. */
  turnShift: 0.35,
  /** Seconds a new square takes to settle in (scale 0, a little over, 1). */
  live: 0.32,
  /** Distance travelled between echoes (from .. to). */
  echoGapMin: 2600,
  echoGapMax: 6200,
  /** An echo copies a block this many cells across (from .. to)... */
  echoMin: 4,
  echoMax: 9,
  /** ...to somewhere this many cells away (from .. to). */
  echoReachMin: 9,
  echoReachMax: 24,
  /** How strongly an echo shows: its colour this share of the way from the paper. */
  echoShade: 0.34,
  /** The share of an echo's cells missing, growing with each echo, up to a limit. */
  echoMissing: 0.2,
  echoMissingGrowth: 0.035,
  echoMissingMax: 0.6,
  /** The chance an echo's cell lands a cell off, growing with each echo, up to a limit. */
  echoShifted: 0.04,
  echoShiftedGrowth: 0.025,
  echoShiftedMax: 0.35,
  /** The music thins after this long in ALONE, losing a layer every `thinStep` seconds. */
  thinStart: 300,
  thinStep: 150,
} as const;

/** The paper's colour (almost pure white, very slightly warm). */
export const PAPER: Rgb = [252, 251, 247];

/** Soft, saturated-but-chalky colours, slow to fast: lilac, sky, mint, butter, coral. */
export const PALETTE: readonly Rgb[] = [
  [190, 168, 232],
  [134, 186, 240],
  [140, 216, 178],
  [246, 210, 112],
  [244, 140, 124],
];

export interface Cell {
  id: number;
  i: number;
  j: number;
  /** The colour as laid (before deepening). */
  colour: Rgb;
  /** Times crossed again, 0..maxDepth. */
  depth: number;
  /** A pale, incomplete copy of old squares. Crossing it makes it yours. */
  echo: boolean;
  /** A folded drawing shrunk into this cell (the stage keeps the picture under this number). */
  picture?: number;
  /** Sim time it was made (or last changed into a square of yours). */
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

/** Cells drawn so far, in cell indices (inclusive). */
export interface Bounds {
  i0: number;
  j0: number;
  i1: number;
  j1: number;
}

export const cellOf = (v: number): number => Math.floor(v / ALONE.cell);
export const cellKey = (i: number, j: number): string => `${i},${j}`;
export const chunkOf = (i: number): number => Math.floor(i / ALONE.chunk);
export const chunkKey = (ci: number, cj: number): string => `${ci},${cj}`;

const mix = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The colour for moving at `speedNorm` (0..1) toward `heading`: speed picks the band, direction shifts it. */
export function colourFor(speedNorm: number, heading: number): Rgb {
  const n = PALETTE.length - 1;
  const f = Math.max(0, Math.min(n, Math.max(0, Math.min(1, speedNorm)) * n + ALONE.turnShift * Math.sin(heading)));
  const i = Math.min(n - 1, Math.floor(f));
  return mix(PALETTE[i]!, PALETTE[i + 1]!, f - i);
}

/** A cell's colour as drawn: deepened by crossings, or pale if it is an echo. */
export function shade(c: Cell): Rgb {
  if (c.echo) return mix(PAPER, c.colour, ALONE.echoShade);
  const k = 1 - ALONE.deepen * c.depth;
  return [c.colour[0] * k, c.colour[1] * k, c.colour[2] * k];
}

/**
 * How many of the song's layers play: almost nothing at first, more as the drawing grows, then, over a long
 * session (`seconds` in ALONE), thinning again until nearly silent (roadmap: keep "Nowhere", thinning).
 */
export function layersFor(count: number, seconds = 0): number {
  const steps = [40, 150, 400, 900, 1800];
  let n = 0;
  for (const s of steps) if (count >= s) n++;
  const thin = seconds <= ALONE.thinStart ? 5 : 5 - Math.floor((seconds - ALONE.thinStart) / ALONE.thinStep);
  return Math.max(0, Math.min(n, thin));
}

export class AloneSim {
  time = 0;
  /** Total distance travelled. */
  travelled = 0;
  /** Every cell filled, by key. Nothing is removed: the trace is permanent. */
  readonly cells = new Map<string, Cell>();
  /** The same cells, by chunk, for drawing. */
  readonly chunks = new Map<string, Cell[]>();
  /** Squares of yours (echoes not counted). */
  count = 0;
  /** Echoes made so far. */
  echoes = 0;
  /** Cells new or turned from echo to yours since the stage last emptied this (it pops them in). */
  fresh: Cell[] = [];
  /** Cells deepened since the stage last emptied this (it repaints them). */
  changed: Cell[] = [];
  /** Echo cells made since the stage last emptied this. */
  echoed: Cell[] = [];
  bounds: Bounds | null = null;
  /** The cell under you. */
  ci = NaN;
  cj = NaN;
  private nextEchoAt: number;
  /** Your most recent squares, where echoes are taken from. */
  private recent: Cell[] = [];
  private lastX = NaN;
  private lastY = NaN;
  private nextId = 1;
  private rng: () => number;

  constructor(seed = 1) {
    this.rng = mulberry32(seed);
    this.nextEchoAt = ALONE.echoGapMin + this.rng() * (ALONE.echoGapMax - ALONE.echoGapMin);
  }

  /** One step: every cell crossed since the last step is entered in order, even after a long frame. */
  step(dt: number, m: Mover): void {
    this.time += dt;
    if (Number.isNaN(this.lastX)) {
      this.lastX = m.x;
      this.lastY = m.y;
      this.enter(cellOf(m.x), cellOf(m.y), m);
      return;
    }
    const dx = m.x - this.lastX;
    const dy = m.y - this.lastY;
    const d = Math.hypot(dx, dy);
    const n = Math.ceil(d / (ALONE.cell * 0.25));
    for (let s = 1; s <= n; s++) {
      const t = s / n;
      const i = cellOf(this.lastX + dx * t);
      const j = cellOf(this.lastY + dy * t);
      if (i !== this.ci || j !== this.cj) this.enter(i, j, m);
    }
    this.travelled += d;
    this.lastX = m.x;
    this.lastY = m.y;
    if (this.travelled >= this.nextEchoAt) {
      this.echo();
      this.nextEchoAt = this.travelled + ALONE.echoGapMin + this.rng() * (ALONE.echoGapMax - ALONE.echoGapMin);
    }
  }

  /** The pen is lifted off the paper (while a hold gathers): it moves to (x, y) and fills nothing. */
  lift(x: number, y: number): void {
    this.lastX = x;
    this.lastY = y;
    this.ci = cellOf(x);
    this.cj = cellOf(y);
  }

  /** A folded drawing as one square of yours at cell (i, j): the new pen's first cell. */
  plant(i: number, j: number, picture: number): Cell {
    const c = this.put({ i, j, colour: [...PAPER] as Rgb, depth: 0, echo: false, picture });
    this.count++;
    this.ci = i;
    this.cj = j;
    return c;
  }

  cell(i: number, j: number): Cell | undefined {
    return this.cells.get(cellKey(i, j));
  }

  /** Every cell in chunk (ci, cj). */
  chunkCells(ci: number, cj: number): readonly Cell[] {
    return this.chunks.get(chunkKey(ci, cj)) ?? [];
  }

  /** Every cell, oldest first. */
  all(): Cell[] {
    return [...this.cells.values()].sort((a, b) => a.id - b.id);
  }

  private enter(i: number, j: number, m: Mover): void {
    this.ci = i;
    this.cj = j;
    const old = this.cell(i, j);
    if (!old) {
      const c = this.put({ i, j, colour: colourFor(m.speedNorm, m.heading), depth: 0, echo: false });
      this.count++;
      this.fresh.push(c);
      this.remember(c);
    } else if (old.echo) {
      // An echo you cross becomes yours.
      old.echo = false;
      old.colour = colourFor(m.speedNorm, m.heading);
      old.born = this.time;
      this.count++;
      this.fresh.push(old);
      this.remember(old);
    } else if (old.depth < ALONE.maxDepth && old.picture === undefined) {
      old.depth++;
      this.changed.push(old);
    }
  }

  private remember(c: Cell): void {
    this.recent.push(c);
    if (this.recent.length > 600) this.recent.splice(0, this.recent.length - 600);
  }

  /** A block of your old squares comes back elsewhere, pale, some cells missing, a cell or two shifted. */
  private echo(): void {
    if (this.recent.length < 8) return;
    const r = this.rng;
    const from = this.recent[Math.floor(r() * this.recent.length)]!;
    const side = ALONE.echoMin + Math.floor(r() * (ALONE.echoMax - ALONE.echoMin + 1));
    const i0 = from.i - Math.floor(side / 2);
    const j0 = from.j - Math.floor(side / 2);
    const block: Cell[] = [];
    for (let j = j0; j < j0 + side; j++) {
      for (let i = i0; i < i0 + side; i++) {
        const c = this.cell(i, j);
        if (c && !c.echo && c.picture === undefined) block.push(c);
      }
    }
    if (block.length < 3) return;
    const a = r() * Math.PI * 2;
    const reach = ALONE.echoReachMin + r() * (ALONE.echoReachMax - ALONE.echoReachMin);
    const di = Math.round(Math.cos(a) * reach);
    const dj = Math.round(Math.sin(a) * reach);
    const n = this.echoes;
    const missing = Math.min(ALONE.echoMissingMax, ALONE.echoMissing + ALONE.echoMissingGrowth * n);
    const shifted = Math.min(ALONE.echoShiftedMax, ALONE.echoShifted + ALONE.echoShiftedGrowth * n);
    let made = 0;
    for (const c of block) {
      if (r() < missing) continue;
      let i = c.i + di;
      let j = c.j + dj;
      if (r() < shifted) {
        if (r() < 0.5) i += r() < 0.5 ? -1 : 1;
        else j += r() < 0.5 ? -1 : 1;
      }
      if (this.cell(i, j)) continue; // squares never overlap
      const e = this.put({ i, j, colour: shade(c), depth: 0, echo: true });
      this.echoed.push(e);
      made++;
    }
    if (made > 0) this.echoes++;
  }

  private put(c: Omit<Cell, 'id' | 'born'>): Cell {
    const cell: Cell = { ...c, id: this.nextId++, born: this.time };
    this.cells.set(cellKey(cell.i, cell.j), cell);
    const key = chunkKey(chunkOf(cell.i), chunkOf(cell.j));
    let list = this.chunks.get(key);
    if (!list) this.chunks.set(key, (list = []));
    list.push(cell);
    const b = this.bounds;
    if (!b) this.bounds = { i0: cell.i, j0: cell.j, i1: cell.i, j1: cell.j };
    else {
      b.i0 = Math.min(b.i0, cell.i);
      b.j0 = Math.min(b.j0, cell.j);
      b.i1 = Math.max(b.i1, cell.i);
      b.j1 = Math.max(b.j1, cell.j);
    }
    return cell;
  }
}
