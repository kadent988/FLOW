/**
 * Kinds of plant, their settings, and the one woody part left: the money tree's trunks. Pure, no drawing.
 * (Owner 2026-12-14: the trees went, smaller plants of named species came in.) A limb is a path with a birth
 * time; at a progress it shows the part it has grown, thickening for the rest of the plant's life.
 */
import type { Vec3 } from './TreeGrowth.js';
import { ficusWood, moneyTrunks } from './Houseplants.js';

export type Plant = 'succulent' | 'aloe' | 'sedum' | 'snake' | 'zebra' | 'money' | 'lily' | 'aglaonema' | 'ficus' | 'japanlily' | 'sprout' | 'mandrake' | 'snapjaw' | 'fern' | 'flower';
export const PLANTS: readonly Plant[] = ['succulent', 'aloe', 'sedum', 'snake', 'zebra', 'money', 'lily', 'aglaonema', 'ficus', 'japanlily', 'sprout', 'mandrake', 'snapjaw', 'fern', 'flower'];

export interface TreeSettings {
  seed: number;
  plant: Plant;
}

export const BRANCHES = {
  /** A fresh shoot's radius as a share of its full radius; it thickens to 1 by the end. */
  youngGirth: 0.07,
  tipRadius: 0.0022,
};

export interface Limb {
  id: number;
  parent: number;
  depth: number;
  /** Where on the parent it comes from (0 base .. 1 tip). */
  attach: number;
  /** Progress when it starts, and how long it takes to reach full length. */
  birth: number;
  grow: number;
  length: number;
  /** Full base radius at the end of growth. */
  radius: number;
  /** The full path from its base to its tip (equal arc steps). */
  path: Vec3[];
  /** How far the foot swells (a money tree's bottle-shaped trunk): a multiple of its radius, with knobbly nodes. */
  bulb?: number;
  /** The share of the path where the trunk has become a green shoot (one piece of wood with no join). */
  shoot?: number;
  /** A swollen root's own shape: its thickness, as shares of the radius, from the foot to the tip. */
  profile?: readonly number[];
}

/** The wood the settings will grow (the money tree's trunks, the bonsai's roots and boughs). */
export function buildArchitecture(s: TreeSettings): Limb[] {
  return s.plant === 'money' ? moneyTrunks(s.seed) : s.plant === 'ficus' ? ficusWood(s.seed) : [];
}

/** The growing tip's share of the full length at a share of the grow time (fast, then easing in). */
export function extent(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return 1 - (1 - c) * (1 - c);
}

/** A limb as it is at a progress: the grown part of its path, with a radius at each point. */
export interface LimbView {
  limb: Limb;
  points: Vec3[];
  radii: number[];
  /** Share of the full length grown (0..1). */
  grown: number;
}

/** How thick a limb's base is at a progress (it thickens from birth until the tree is grown). */
export function baseRadius(l: Limb, progress: number): number {
  const age = Math.max(0, Math.min(1, (progress - l.birth) / Math.max(1e-6, 1 - l.birth)));
  return l.radius * (BRANCHES.youngGirth + (1 - BRANCHES.youngGirth) * Math.pow(age, 0.9));
}

/** Every limb that has started, at a progress. */
export function limbsAt(limbs: readonly Limb[], progress: number): LimbView[] {
  const out: LimbView[] = [];
  // Where each limb's children leave it (share of its length) and their share of its section: the pipe model,
  // a limb narrows after each branch it gives off (owner 2026-12-11: more convincing tapering).
  const gives = new Map<number, { at: number; area: number }[]>();
  for (const c of limbs) {
    if (c.parent < 0 || progress <= c.birth) continue;
    const parent = limbs[c.parent];
    if (!parent) continue;
    const pr = parent.radius * (1 - c.attach * 0.8);
    const list = gives.get(parent.id) ?? [];
    list.push({ at: c.attach, area: Math.min(0.6, (c.radius / Math.max(1e-6, pr)) ** 2) });
    gives.set(parent.id, list);
  }
  for (const l of limbs) {
    if (progress <= l.birth) continue;
    const grown = extent((progress - l.birth) / l.grow);
    const full = l.path;
    const f = grown * (full.length - 1);
    const n = Math.floor(f);
    const points = full.slice(0, n + 1);
    if (n < full.length - 1 && f > n) {
      const a = full[n]!;
      const b = full[n + 1]!;
      const k = f - n;
      points.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]);
    }
    if (points.length < 2) continue;
    const r0 = baseRadius(l, progress);
    const tip = Math.min(r0, BRANCHES.tipRadius);
    // Tapering: gently along the limb, a step after each child (smoothed), and to the growing tip, always thin.
    const kids = gives.get(l.id) ?? [];
    const last = full.length - 1;
    const end = (points.length - 1) / last;
    const radii = points.map((_, i) => {
      const x = Math.min(i, last) / last;
      const swell = l.bulb === undefined ? 1 : 1 + l.bulb * Math.min(1, progress / 0.85) * Math.max(0, Math.sin(Math.PI * Math.min(1, (x + 0.1) / 0.55))) + 0.16 * Math.max(0, Math.sin(x * 46 + l.id * 2)) ** 10;
      if (l.profile) {
        const at = x * (l.profile.length - 1);
        const j = Math.min(l.profile.length - 2, Math.floor(at));
        return r0 * (l.profile[j]! + (l.profile[j + 1]! - l.profile[j]!) * (at - j));
      }
      let area = 1;
      for (const k of kids) area -= k.area * 0.55 * Math.min(1, Math.max(0, (x - k.at) / 0.06 + 0.5));
      const body = Math.pow(1 - 0.72 * x, 1.1) * Math.sqrt(Math.max(0.3, area));
      const toTip = Math.min(1, Math.max(0, (end - x) / 0.18));
      return (tip + (r0 - tip) * body * (grown < 1 ? toTip : Math.max(toTip, 0.35) * (1 - x * 0.2))) * swell;
    });
    out.push({ limb: l, points, radii, grown });
  }
  return out;
}

const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** The point and direction a share of the way along a limb's full path. */
export function along(l: Limb, u: number): { p: Vec3; d: Vec3 } {
  const path = l.path;
  const f = Math.max(0, Math.min(1, u)) * (path.length - 1);
  const i = Math.min(path.length - 2, Math.floor(f));
  const k = f - i;
  const a = path[i]!;
  const b = path[i + 1]!;
  return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], d: unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]) };
}
