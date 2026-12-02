/**
 * Seeded randomness for the procedural painter. The same seed always gives the same numbers, so a
 * locked species looks the same on every playthrough and every computer.
 */

/** Small, fast seeded generator (mulberry32). Returns numbers in [0, 1). */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Mix several numbers into one 32-bit seed (for "species seed + individual number", etc.). */
export function mixSeed(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const p of parts) {
    h ^= Math.floor(p) >>> 0;
    h = Math.imul(h, 0x01000193) >>> 0;
    h ^= h >>> 13;
  }
  return h >>> 0;
}

/** A seeded generator with a few helpers. */
export class Rng {
  private next: () => number;
  constructor(seed: number) {
    this.next = mulberry32(seed);
  }
  /** [0, 1) */
  float(): number {
    return this.next();
  }
  range(a: number, b: number): number {
    return a + (b - a) * this.next();
  }
  int(a: number, b: number): number {
    return Math.floor(this.range(a, b + 1));
  }
  pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.next() * items.length) % items.length] as T;
  }
  /** Roughly bell-shaped in [-1, 1]. */
  wobble(): number {
    return (this.next() + this.next() + this.next()) / 1.5 - 1;
  }
  chance(p: number): boolean {
    return this.next() < p;
  }
}

/** Smooth 1D value noise in about [-1, 1], seeded. Used for wavy, hand-made edges. */
export function noise1(seed: number, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = hashUnit(seed, i) * 2 - 1;
  const b = hashUnit(seed, i + 1) * 2 - 1;
  const t = f * f * (3 - 2 * f);
  return a + (b - a) * t;
}

/** Hash two integers to [0, 1). */
export function hashUnit(seed: number, i: number): number {
  return mixSeed(seed, i, 0x9e37) / 4294967296;
}
