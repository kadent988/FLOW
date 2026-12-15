/**
 * Keeping a plant out of its pot and soil (owner 2026-12-11: plants must not go into the dirt or through the
 * pot). Pure: a pot as the plant sees it, in the plant's own frame (y up from where its stem enters the soil).
 * Parts that would sink into the soil rest on it; parts that would pass through the wall are put back to
 * whichever face of it is nearer; parts that would sink through the studio floor rest on it.
 */

export type P3 = readonly [number, number, number];

export interface Bowl {
  /** Highest point of the rim, in the plant's frame. */
  rimTop: number;
  /** The soil's surface height at a point. */
  soil: (x: number, z: number) => number;
  /** Inner and outer wall radius at a height. */
  inner: (angle: number, y: number) => number;
  outer: (y: number, angle?: number) => number;
  floor: number;
}

const GAP = 0.0015;

/** A point moved to the nearest place outside the pot's wall and above the soil and floor. */
export function clearOf(b: Bowl, p: P3): [number, number, number] {
  let [x, y, z] = p as [number, number, number];
  y = Math.max(y, b.floor + GAP);
  if (y > b.rimTop + GAP) return [x, y, z];
  const rr = Math.hypot(x, z);
  const a = Math.atan2(z, x);
  const wi = b.inner(a, y);
  const wo = b.outer(y, a);
  if (rr < wi - GAP) return [x, Math.max(y, b.soil(x, z) + GAP), z];
  if (rr > wo + GAP) return [x, y, z];
  // In the wall: to its nearer face.
  const to = rr - wi < wo - rr ? wi - GAP : wo + GAP;
  const k = rr > 1e-6 ? to / rr : 1;
  x *= k;
  z *= k;
  return [x, rr - wi < wo - rr ? Math.max(y, b.soil(x, z) + GAP) : y, z];
}

/** A blade's shape, for keeping all of it clear: its upper face, half-width and tip's droop (shares of length). */
export interface BladeShape { up: P3; half: number; drop: number }

/** Is a point inside the pot's wall (its lip included)? */
export function inWall(b: Bowl, p: P3): boolean {
  if (p[1] > b.rimTop + GAP * 2 || p[1] < b.floor) return false;
  const rr = Math.hypot(p[0], p[2]);
  const a = Math.atan2(p[2], p[0]);
  return rr > b.inner(a, p[1]) - GAP && rr < b.outer(p[1], a) + GAP;
}

/** Does any of the blade (midrib and both margins, drooped as it is drawn) pass into the wall? */
export function bladeHits(b: Bowl, base: P3, d: P3, length: number, shape: BladeShape): boolean {
  // Nowhere near the rim: most leaves of a grown plant.
  if (base[1] - length * (1 + Math.abs(shape.drop)) > b.rimTop) return false;
  const k = shape.up[0] * d[0] + shape.up[1] * d[1] + shape.up[2] * d[2];
  let [ux, uy, uz] = [shape.up[0] - d[0] * k, shape.up[1] - d[1] * k, shape.up[2] - d[2] * k];
  const n = Math.hypot(ux, uy, uz) || 1;
  [ux, uy, uz] = [ux / n, uy / n, uz / n];
  const side = [d[1] * uz - d[2] * uy, d[2] * ux - d[0] * uz, d[0] * uy - d[1] * ux] as const;
  // Samples closer together than the thinnest wall is thick, so none can step over it.
  const steps = Math.max(6, Math.ceil(length / 0.01));
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const sag = shape.drop * t * t;
    const w = shape.half * Math.pow(Math.sin(Math.PI * Math.min(0.97, t)), 0.7);
    for (const e of [-w, 0, w]) {
      if (inWall(b, [base[0] + (d[0] * t - ux * sag + side[0] * e) * length, base[1] + (d[1] * t - uy * sag + side[1] * e) * length, base[2] + (d[2] * t - uz * sag + side[2] * e) * length])) return true;
    }
  }
  return false;
}

/**
 * A blade from its base along a direction: its base stays (it grows from somewhere real), and if any of it would
 * go into the soil or wall the blade turns up just enough to clear it.
 */
export function clearBlade(b: Bowl, base: P3, dir: P3, length: number, shape?: BladeShape): [number, number, number] {
  let d = dir as [number, number, number];
  for (let i = 0; i < 6; i++) {
    const tip: P3 = [base[0] + d[0] * length, base[1] + d[1] * length, base[2] + d[2] * length];
    const ok = clearOf(b, tip);
    if (Math.abs(ok[0] - tip[0]) + Math.abs(ok[1] - tip[1]) + Math.abs(ok[2] - tip[2]) < 1e-5) break;
    const want: P3 = [ok[0] - base[0], ok[1] - base[1] + length * 0.05, ok[2] - base[2]];
    const n = Math.hypot(want[0], want[1], want[2]) || 1;
    d = [want[0] / n, want[1] / n, want[2] / n];
  }
  if (!shape) return d;
  for (let i = 0; i < 30 && bladeHits(b, base, d, length, shape); i++) {
    const n = Math.hypot(d[0], d[1] + 0.14, d[2]) || 1;
    d = [d[0] / n, (d[1] + 0.14) / n, d[2] / n];
  }
  return d;
}

/** A stem's points (from its base), lifted over the lip where it would pass from inside the pot out through it. */
export function clearStem(b: Bowl, points: readonly P3[]): [number, number, number][] {
  const out: [number, number, number][] = [];
  points.forEach((p, i) => {
    let q: [number, number, number] = i < 2 ? [p[0], p[1], p[2]] : clearOf(b, p);
    const prev = out[i - 1];
    if (prev) {
      const within = (v: P3): boolean => Math.hypot(v[0], v[2]) < b.inner(Math.atan2(v[2], v[0]), v[1]) - GAP;
      if (within(prev) && !within(p) && p[1] <= b.rimTop) {
        q = [p[0], b.rimTop + GAP * 2, p[2]];
        // The piece before it climbs too, or the line between them still cuts through the wall.
        if (i > 2) prev[1] = Math.max(prev[1], b.rimTop + GAP * 2);
      }
    }
    out.push(q);
  });
  return out;
}

/** Where something comes up out of the soil, and how thick it is there. */
export interface Foot { x: number; z: number; r: number }

/** How far under the surface a buried stem ends. */
export const BURY = 0.025;

/**
 * A stem or trunk that starts at the soil is carried on below it, so its open end never shows; its foot is noted.
 * A path that starts up in the air or outside the pot is left alone.
 */
export function bury(b: Bowl, points: readonly P3[], r: number, feet: Foot[]): P3[] {
  const p = points[0];
  if (!p || !footAt(b, p, r, feet)) return [...points];
  return [[p[0], Math.min(p[1], b.soil(p[0], p[2])) - BURY, p[2]], ...points];
}

/** Note a foot if this point is at the soil, inside the pot (once per spot, the thickest kept). */
export function footAt(b: Bowl, p: P3, r: number, feet: Foot[]): boolean {
  const y = b.soil(p[0], p[2]);
  if (p[1] > y + 0.012 || Math.hypot(p[0], p[2]) >= b.inner(Math.atan2(p[2], p[0]), y)) return false;
  const near = feet.find((f) => Math.hypot(f.x - p[0], f.z - p[2]) < Math.max(f.r, r));
  if (near) near.r = Math.max(near.r, r);
  else feet.push({ x: p[0], z: p[2], r });
  return true;
}
