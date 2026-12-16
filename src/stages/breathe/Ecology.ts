/**
 * BREATHE's ecology (owner 2026-12-15 brief, priorities 1-3): life over the planet's cells (World.GRID) in three
 * layers, each 0 (none) .. 1 (all of that layer's plants for the place's climate). Pure, no drawing.
 *
 * - Layers: ground cover (grass, moss, flowers, reeds, lilies), shrubs (bushes, ferns, cacti), trees. Plants
 *   read their own layer (`sample`): each appears when it passes its own threshold and grows to full over a
 *   further `width` (small to mature), so a desert stays a desert (its plants are its own, from World.ts).
 * - Sunlight raises every layer where it falls (cover fastest, trees slowest); holding multiplies it (`power`).
 * - Seeds: a layer spreads from the most mature neighbouring cell of that layer, cover quickly, trees slowly,
 *   so the planet keeps growing alone once started. Shrubs need ground cover to take, trees need shrubs
 *   (succession). Nothing ever falls back (no death, no decay).
 * - Shade: tree canopy keeps the ground moist (faster growth) and lets ferns and moss come early under it.
 * - Biodiversity: a cell with all three layers established grows faster still.
 * - Moisture and soil: growth runs at `paceOf(moisture, fertility)`, slower in dry, poor ground but never
 *   stopped; life slowly enriches the soil.
 * - Rain (priority 4): `wet` per cell, set by the weather and drying over time, adds to the soil's moisture.
 * - Life Progress: the habitable land's share of overall life (`v`, the layers blended, each cell counted
 *   fully from `full`); peaks, snow, ice and sea are not counted. The stage's target is `target`.
 */
import { cellCentre, GRID, lightAt, smooth, WORLD, type Dir } from './World.js';

export const COVER = 0;
export const SHRUB = 1;
export const TREE = 2;
const LAYERS = 3;

export const ECO = {
  /** Life per second at full light (times 1 - life, so it eases in), and the hold's multiplier. */
  light: 0.5,
  boost: 3.5,
  /** Each layer: how strongly light raises it, and how fast its seeds spread from a mature neighbour. */
  layerLight: [1, 0.7, 0.45],
  layerSpread: [0.042, 0.026, 0.016],
  /** A cell's own growth once started. */
  self: 0.0045,
  /** How much canopy adds to moisture, and how much a full mix of layers speeds growth. */
  shade: 0.2,
  /** How much rain adds to moisture, and how many seconds the ground takes to dry (to about a third). */
  rain: 0.4,
  dry: 40,
  diversity: 0.35,
  /** How quickly life enriches the soil (fertility per second at full life, eased). */
  enrich: 0.012,
  /** Overall life: the layers' shares. A cell counts fully towards progress from `full`; the target. */
  blend: [0.5, 0.25, 0.25],
  full: 0.8,
  target: 0.88,
};

/** Restoration ripples: every `every` seconds a ring of new growth runs out from the lit place (world units, per second). */
export const WAVE = { every: 3.5, speed: 1.4, reach: 7, width: 0.55, add: 0.09 };

export class LifeField {
  /** The rings now travelling: where each started and how long ago. */
  waves: { at: Dir; age: number }[] = [];
  private nextWave = 0;
  /** Each layer's life per cell. */
  readonly layers: Float32Array[];
  /** Overall life per cell (the layers blended). */
  readonly v: Float32Array;
  private readonly next: Float32Array[];
  private readonly centre: Float32Array;
  private readonly total: number;
  /** Per cell: soil moisture and fertility (0..1). Fertility rises as life grows there. */
  readonly moist: Float32Array;
  readonly fert: Float32Array;
  /** Per cell: how wet the ground is from recent rain (0..1). */
  readonly wet: Float32Array;

  /** `weight`: each cell's habitable land (0 = sea, ice or bare peaks: never grows, never counted). */
  constructor(readonly weight: Float32Array, moist?: Float32Array, fert?: Float32Array) {
    const n = GRID.rows * GRID.cols;
    this.moist = moist ?? new Float32Array(n).fill(0.6);
    this.fert = fert ?? new Float32Array(n).fill(0.6);
    this.layers = Array.from({ length: LAYERS }, () => new Float32Array(n));
    this.next = Array.from({ length: LAYERS }, () => new Float32Array(n));
    this.v = new Float32Array(n);
    this.wet = new Float32Array(n);
    this.centre = new Float32Array(n * 3);
    for (let c = 0; c < n; c++) this.centre.set(cellCentre(c), c * 3);
    this.total = weight.reduce((a, b) => a + b, 0);
  }

  /** One step: light at `sun` (times `power`: 1 normally, ECO.boost held), then seeds spreading. */
  step(dt: number, sun: Dir | null, power = 1): void {
    const { rows, cols } = GRID;
    const w = this.weight;
    const [cv, sh, tr] = this.layers as [Float32Array, Float32Array, Float32Array];
    for (const q of this.waves) q.age += dt;
    this.waves = this.waves.filter((q) => q.age * WAVE.speed < WAVE.reach);
    this.nextWave -= dt;
    if (sun && this.nextWave <= 0) {
      this.nextWave = WAVE.every;
      this.waves.push({ at: [sun[0], sun[1], sun[2]], age: 0 });
    }
    const nearest = Math.cos((WAVE.reach + 1) / WORLD.radius);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (w[i]! <= 0) {
          for (let l = 0; l < LAYERS; l++) this.next[l]![i] = this.layers[l]![i]!;
          continue;
        }
        const k = sun ? lightAt(sun, [this.centre[i * 3]!, this.centre[i * 3 + 1]!, this.centre[i * 3 + 2]!]) : 0;
        const cover = cv[i]!, shrub = sh[i]!, tree = tr[i]!;
        const moist = Math.min(1, this.moist[i]! + ECO.shade * tree + ECO.rain * this.wet[i]!);
        this.wet[i]! *= Math.exp(-dt / ECO.dry);
        const mix = (cover > 0.3 ? 1 : 0) + (shrub > 0.3 ? 1 : 0) + (tree > 0.3 ? 1 : 0);
        const pace = paceOf(moist, this.fert[i]!) * (1 + (ECO.diversity * mix) / 3);
        const left = c === 0 ? i + cols - 1 : i - 1, right = c === cols - 1 ? i - cols + 1 : i + 1;
        for (let l = 0; l < LAYERS; l++) {
          const L = this.layers[l]!;
          const now = L[i]!;
          if (now >= 1) {
            this.next[l]![i] = now;
            continue;
          }
          // Seeds come only from neighbours whose plants have matured.
          let nb = Math.max(L[left]!, L[right]!);
          if (r > 0) nb = Math.max(nb, L[i - cols]!);
          if (r < rows - 1) nb = Math.max(nb, L[i + cols]!);
          let rate = ECO.layerSpread[l]! * seeds(nb) + ECO.self * now + ECO.light * ECO.layerLight[l]! * k * power;
          // A passing ring wakes the ground cover (flowers and grass lead, the rest follows).
          if (l === COVER)
            for (const q of this.waves) {
              const dot = q.at[0] * this.centre[i * 3]! + q.at[1] * this.centre[i * 3 + 1]! + q.at[2] * this.centre[i * 3 + 2]!;
              if (dot <= nearest) continue;
              const off = (Math.acos(Math.min(1, dot)) * WORLD.radius - q.age * WAVE.speed) / WAVE.width;
              rate += WAVE.add * Math.exp(-off * off) * (1 - (q.age * WAVE.speed) / WAVE.reach);
            }
          // Succession: shrubs take once there is ground cover, trees once there are shrubs.
          if (l === SHRUB) rate *= 0.25 + 0.75 * smooth(0.1, 0.5, cover);
          else if (l === TREE) rate *= 0.15 + 0.85 * smooth(0.1, 0.5, shrub);
          this.next[l]![i] = Math.min(1, now + rate * pace * (1 - now) * dt);
        }
        this.fert[i]! += ECO.enrich * this.v[i]! * (1 - this.fert[i]!) * dt;
      }
    }
    for (let l = 0; l < LAYERS; l++) this.layers[l]!.set(this.next[l]!);
    this.blend();
  }

  /** A monolith's bloom: every habitable cell within `radius` (world units) of `at` grows at once, fullest near it. */
  bloom(at: Dir, radius: number, reach: number): void {
    const near = Math.cos(radius / WORLD.radius);
    for (let i = 0; i < this.v.length; i++) {
      const dot = at[0] * this.centre[i * 3]! + at[1] * this.centre[i * 3 + 1]! + at[2] * this.centre[i * 3 + 2]!;
      if (this.weight[i]! <= 0 || dot < near) continue;
      const k = 1 - 0.5 * smooth(0.6, 1, (Math.acos(Math.min(1, dot)) * WORLD.radius) / reach);
      for (const L of this.layers) if (L[i]! < k) L[i] = k;
    }
    this.blend();
  }

  /** Rain on a cell: the ground there is at least this wet. */
  water(cell: number, rain: number): void {
    if (rain > this.wet[cell]!) this.wet[cell] = rain;
  }

  /** Every habitable cell's layers set to `x` (for tests and checks). */
  fill(x: number): void {
    for (let i = 0; i < this.v.length; i++) if (this.weight[i]! > 0) for (const L of this.layers) L[i] = x;
    this.blend();
  }

  private blend(): void {
    const [a, b, c] = ECO.blend as [number, number, number];
    const [cv, sh, tr] = this.layers as [Float32Array, Float32Array, Float32Array];
    for (let i = 0; i < this.v.length; i++) this.v[i] = a * cv[i]! + b * sh[i]! + c * tr[i]!;
  }

  /** Life Progress, 0..1. */
  progress(): number {
    if (this.total <= 0) return 0;
    let s = 0;
    for (let i = 0; i < this.v.length; i++) if (this.weight[i]! > 0) s += this.weight[i]! * Math.min(1, this.v[i]! / ECO.full);
    return s / this.total;
  }

  /** A layer's life at a place (overall life without `layer`), smoothly between cell centres (from `gridPos`). */
  sample(fr: number, fc: number, layer = -1): number {
    const { rows, cols } = GRID;
    const r0 = Math.max(0, Math.min(rows - 1, Math.floor(fr)));
    const r1 = Math.min(rows - 1, r0 + 1);
    const tr = Math.max(0, Math.min(1, fr - r0));
    const cf = Math.floor(fc);
    const tc = fc - cf;
    const c0 = ((cf % cols) + cols) % cols;
    const c1 = (c0 + 1) % cols;
    const v = layer < 0 ? this.v : this.layers[layer]!;
    const a = v[r0 * cols + c0]! + (v[r0 * cols + c1]! - v[r0 * cols + c0]!) * tc;
    const b = v[r1 * cols + c0]! + (v[r1 * cols + c1]! - v[r1 * cols + c0]!) * tc;
    return a + (b - a) * tr;
  }

  /** The lowest and highest of a layer over a cell and its eight neighbours (to skip sampling where it is all one). */
  range(cell: number, layer: number): [number, number] {
    const { rows, cols } = GRID;
    const L = this.layers[layer]!;
    const r = Math.floor(cell / cols), c = cell % cols;
    let lo = 1, hi = 0;
    for (let dr = -1; dr <= 1; dr++) {
      const rr = r + dr;
      if (rr < 0 || rr >= rows) continue;
      for (let dc = -1; dc <= 1; dc++) {
        const x = L[rr * cols + ((c + dc + cols) % cols)]!;
        if (x < lo) lo = x;
        if (x > hi) hi = x;
      }
    }
    return [lo, hi];
  }
}

/** How much a neighbour seeds: nothing while young, fully once mature. */
const seeds = (x: number): number => smooth(0.35, 0.85, x);

/** A place's fractional row and column on the grid of cell centres (for `LifeField.sample`). */
export function gridPos(d: Dir): [number, number] {
  const lat = Math.asin(Math.max(-1, Math.min(1, d[1])));
  const lon = Math.atan2(d[2], d[0]);
  return [((lat + Math.PI / 2) / Math.PI) * GRID.rows - 0.5, ((lon + Math.PI) / (Math.PI * 2)) * GRID.cols - 0.5];
}

/** Which layer a kind of plant belongs to (stones: none, -1). */
export function layerOf(kind: string): number {
  switch (kind) {
    case 'rock':
    case 'boulder':
    case 'crag':
    case 'waterfall':
      return -1;
    case 'grass':
    case 'drygrass':
    case 'moss':
    case 'reeds':
    case 'lily':
    case 'flower':
    case 'lavender':
    case 'coral':
      return COVER;
    case 'bush':
    case 'fern':
    case 'cactus':
    case 'succulent':
    case 'broadleaf':
      return SHRUB;
    default:
      return TREE;
  }
}

/** Ferns and moss: they come earlier in the shade of trees (their threshold falls with the canopy). */
export const SHADE_LOVING: ReadonlySet<string> = new Set(['fern', 'moss']);
export const SHADE_HEAD_START = 0.35;

/**
 * When a plant appears in its layer and how much more it needs to be full grown (its growth stages). `pick`
 * (0..1) spreads each kind over its range; flowers' picks come in patches, so they bloom in clusters.
 */
export function sproutOf(kind: string, pick: number): [threshold: number, width: number] {
  const r = (lo: number, hi: number, w: number): [number, number] => [lo + (hi - lo) * pick, w];
  switch (kind) {
    case 'rock':
    case 'boulder':
    case 'crag':
    case 'waterfall':
      return [-1, 1];
    case 'grass':
    case 'drygrass':
    case 'moss':
      return r(0.02, 0.45, 0.14);
    case 'reeds':
    case 'lily':
      return r(0.05, 0.55, 0.16);
    // (Flowers lead the way: they open first where life arrives.)
    case 'flower':
      return r(0.02, 0.3, 0.15);
    case 'fern':
      return r(0.15, 0.7, 0.2);
    case 'bush':
    case 'cactus':
    case 'succulent':
    case 'broadleaf':
      return r(0.05, 0.7, 0.22);
    default:
      return r(0.05, 0.68, 0.3);
  }
}

/** A plant's growth (0..1) from its layer's life at its place. */
export const growthAt = (life: number, threshold: number, width: number): number => Math.max(0, Math.min(1, (life - threshold) / width));

/** How fast life takes (0.45..1.15): wetter and richer ground faster, but even dry, poor ground gets there. */
export const paceOf = (moist: number, fert: number): number => 0.45 + 0.7 * (0.5 * moist + 0.5 * fert);
