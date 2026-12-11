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
  outer: (y: number) => number;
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
  const wo = b.outer(y);
  if (rr < wi - GAP) return [x, Math.max(y, b.soil(x, z) + GAP), z];
  if (rr > wo + GAP) return [x, y, z];
  // In the wall: to its nearer face.
  const to = rr - wi < wo - rr ? wi - GAP : wo + GAP;
  const k = rr > 1e-6 ? to / rr : 1;
  x *= k;
  z *= k;
  return [x, rr - wi < wo - rr ? Math.max(y, b.soil(x, z) + GAP) : y, z];
}

/**
 * A blade from its base along a direction: its base stays (it grows from somewhere real), and if its tip would
 * go into the soil or wall the blade turns up just enough to clear it.
 */
export function clearBlade(b: Bowl, base: P3, dir: P3, length: number): [number, number, number] {
  let d = dir as [number, number, number];
  for (let i = 0; i < 6; i++) {
    const tip: P3 = [base[0] + d[0] * length, base[1] + d[1] * length, base[2] + d[2] * length];
    const ok = clearOf(b, tip);
    if (Math.abs(ok[0] - tip[0]) + Math.abs(ok[1] - tip[1]) + Math.abs(ok[2] - tip[2]) < 1e-5) return d;
    const want: P3 = [ok[0] - base[0], ok[1] - base[1] + length * 0.05, ok[2] - base[2]];
    const n = Math.hypot(want[0], want[1], want[2]) || 1;
    d = [want[0] / n, want[1] / n, want[2] / n];
  }
  return d;
}
