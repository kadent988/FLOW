/**
 * ORIGIN's world map (roadmap milestone 3; owner-decided: three kinds of zone and currents; the layout
 * and every number are proposals). Pure (no DOM), seeded, in screen units.
 *
 * Zones: the endless map is cut into large regions around jittered points on a grid (a Voronoi map).
 * Each region is light, dark or toxic, picked from the seed; borders are soft (weights blend over
 * `zoneBorder`). The region you start in is always light.
 *
 * Currents: slow streams that wind along the zero-lines of a smooth noise. A stream flows along its
 * line (always the same way along one line), strongest in the middle, fading at its banks. Some lines
 * have no stream, so currents come and go across the map.
 */
export type ZoneKind = 'light' | 'dark' | 'toxic';
export const ZONE_KINDS: readonly ZoneKind[] = ['light', 'dark', 'toxic'];

/** How much of each kind of zone is at a point (the three add up to 1). */
export interface ZoneMix {
  light: number;
  dark: number;
  toxic: number;
}

export interface WorldSettings {
  /** Grid spacing of zone centres (screen units): roughly how wide a zone is. */
  zoneSize: number;
  /** How wide the soft border between zones is (fraction of zoneSize). */
  zoneBorder: number;
  /** Odds of each kind of zone (they need not add up to 1). */
  zoneOdds: ZoneMix;
  /** Currents: top speed (screen units/s), width of a stream (in noise units), how far apart streams wind (screen units), and the share of lines that carry one. */
  currentSpeed: number;
  currentWidth: number;
  currentScale: number;
  currentShare: number;
}

function hash(seed: number, x: number, y: number, k: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2246822519) + Math.imul(k, 3266489917)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** The kind of zone of one grid cell. The cell holding the start (0, 0) is always light. */
export function zoneKindOf(seed: number, gx: number, gy: number, odds: ZoneMix): ZoneKind {
  if (gx === 0 && gy === 0) return 'light';
  const total = odds.light + odds.dark + odds.toxic;
  let r = hash(seed, gx, gy, 1) * total;
  for (const k of ZONE_KINDS) {
    r -= odds[k];
    if (r < 0) return k;
  }
  return 'dark';
}

/** The centre of a grid cell's zone (jittered, but the start cell's centre is the start). */
function centre(seed: number, gx: number, gy: number, size: number): { x: number; y: number } {
  if (gx === 0 && gy === 0) return { x: 0, y: 0 };
  return { x: (gx + 0.15 + 0.7 * hash(seed, gx, gy, 2) - 0.5) * size, y: (gy + 0.15 + 0.7 * hash(seed, gx, gy, 3) - 0.5) * size };
}

/** How much of each kind of zone is at (x, y), in screen units. */
export function zoneAt(x: number, y: number, seed: number, s: WorldSettings): ZoneMix {
  const gx = Math.round(x / s.zoneSize);
  const gy = Math.round(y / s.zoneSize);
  const near: { d: number; k: ZoneKind }[] = [];
  let best = Infinity;
  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const c = centre(seed, gx + i, gy + j, s.zoneSize);
      const d = Math.hypot(x - c.x, y - c.y);
      best = Math.min(best, d);
      near.push({ d, k: zoneKindOf(seed, gx + i, gy + j, s.zoneOdds) });
    }
  }
  // Soft borders: every centre counts, by how much further it is than the nearest.
  const band = s.zoneBorder * s.zoneSize;
  const mix: ZoneMix = { light: 0, dark: 0, toxic: 0 };
  let sum = 0;
  for (const n of near) {
    const w = Math.exp(-Math.min(30, ((n.d - best) / band) * 4));
    mix[n.k] += w;
    sum += w;
  }
  mix.light /= sum;
  mix.dark /= sum;
  mix.toxic /= sum;
  return mix;
}

/** Blend a per-zone value by a mix. */
export function byZone(mix: ZoneMix, values: ZoneMix): number {
  return mix.light * values.light + mix.dark * values.dark + mix.toxic * values.toxic;
}

/** Smooth value noise, about -1..1. */
function vnoise(seed: number, x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash(seed, ix, iy, 7);
  const b = hash(seed, ix + 1, iy, 7);
  const c = hash(seed, ix, iy + 1, 7);
  const d = hash(seed, ix + 1, iy + 1, 7);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 2 - 1;
}

function lineNoise(seed: number, x: number, y: number): number {
  return vnoise(seed, x, y) * 0.7 + vnoise(seed + 17, x * 2.1 + 5.3, y * 2.1 - 1.7) * 0.3;
}

/** The current at (x, y), in screen units per second. */
export function currentAt(x: number, y: number, seed: number, s: WorldSettings): { vx: number; vy: number; strength: number } {
  const px = x / s.currentScale;
  const py = y / s.currentScale;
  const n = lineNoise(seed, px, py);
  const strength = Math.max(0, 1 - Math.abs(n) / s.currentWidth);
  if (strength <= 0) return { vx: 0, vy: 0, strength: 0 };
  // Only some lines carry a stream: a second, slower noise switches them on and off.
  const on = vnoise(seed + 101, px * 0.35, py * 0.35) * 0.5 + 0.5;
  const gate = Math.min(1, Math.max(0, (on - (1 - s.currentShare)) * 6));
  if (gate <= 0) return { vx: 0, vy: 0, strength: 0 };
  // Flow along the line: the gradient turned a quarter.
  const e = 0.01;
  const gx = lineNoise(seed, px + e, py) - lineNoise(seed, px - e, py);
  const gy = lineNoise(seed, px, py + e) - lineNoise(seed, px, py - e);
  const g = Math.hypot(gx, gy) || 1e-9;
  const k = strength * strength * (3 - 2 * strength) * gate;
  const sp = s.currentSpeed * k;
  return { vx: (-gy / g) * sp, vy: (gx / g) * sp, strength: k };
}
