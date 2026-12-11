/**
 * The tree, system 2 of 3: BRANCHES. Pure, no drawing. Owner 2026-12-09 (from the brief): a trunk that
 * develops, branches that come out of branches, natural variation and slight irregularity; branches extend
 * and thicken, and emerge at different times; everything driven by one progress value 0..1.
 *
 * How it works: the whole tree the seed WILL become is laid out once (an architecture): each limb has a curved
 * path (bending towards the light, sagging with weight, wandering a little), a full length and thickness, and a
 * birth time. A child limb is born a little after its parent's growing tip has passed the point it comes from.
 * At a progress, a limb shows the part of its path it has grown so far (its tip extends), and its wood keeps
 * thickening for the rest of the tree's life. Shapes, density and timings are proposals.
 */
import { mulberry32 } from '../../core/painting/Random.js';
import type { Vec3 } from './TreeGrowth.js';
import type { SpeciesDef } from './Species.js';

export type Shape = 'upright' | 'round' | 'spreading' | 'weeping';
export const SHAPES: readonly Shape[] = ['upright', 'round', 'spreading', 'weeping'];

/**
 * Kinds of plant (owner 2026-12-09: "add different types of plants", with pictures of a fiddle-leaf fig and a
 * dieffenbachia). The tree has four shapes; the others have one form each. Proposals.
 */
export type Plant = 'succulent' | 'fern' | 'flower' | 'tree' | 'fiddle' | 'rubber' | 'cane' | 'umbrella' | 'corn';
export const PLANTS: readonly Plant[] = ['succulent', 'fern', 'flower', 'tree', 'fiddle', 'rubber', 'cane', 'umbrella', 'corn'];

export interface TreeSettings {
  seed: number;
  plant: Plant;
  /** Branching density, 0.4..2 (1 normal). */
  density: number;
  shape: Shape;
  /** Leaf density, 0.3..2 (1 normal). */
  leafDensity: number;
}

interface ShapeParams {
  trunk: number;
  /** Branch angle from the parent (radians) and its spread. */
  angle: number;
  jitter: number;
  /** Bend towards the light, and sag at the tips (deeper limbs sag more). */
  upward: number;
  droop: number;
  /** A child's length as a share of its parent's, and how that changes along the parent (0 base .. 1 tip). */
  child: number;
  along: (u: number) => number;
  /** Where on the trunk branches start (share of its length). */
  clear: number;
  /** Laterals per unit length at density 1. */
  laterals: number;
  wobble: number;
  /** Chance a lateral is not grown (gaps in the crown), how uneven lateral lengths are, the trunk's sideways bend. */
  skip?: number;
  uneven?: number;
  trunkBend?: number;
}

const SHAPE: Record<Shape, ShapeParams> = {
  upright: { trunk: 1.05, angle: 0.55, jitter: 0.18, upward: 0.42, droop: 0.02, child: 0.5, along: (u) => 1.25 - 0.85 * u, clear: 0.22, laterals: 9, wobble: 0.1 },
  round: { trunk: 0.8, angle: 0.85, jitter: 0.22, upward: 0.2, droop: 0.06, child: 0.62, along: (u) => 0.55 + 0.75 * Math.sin(Math.PI * Math.min(1, u * 1.1)), clear: 0.3, laterals: 8, wobble: 0.13 },
  spreading: { trunk: 0.62, angle: 1.12, jitter: 0.2, upward: 0.08, droop: 0.04, child: 0.78, along: (u) => 0.7 + 0.5 * u, clear: 0.35, laterals: 7, wobble: 0.14 },
  weeping: { trunk: 1.0, angle: 0.8, jitter: 0.2, upward: 0.18, droop: 2.2, child: 0.6, along: (u) => 0.75 + 0.4 * Math.sin(Math.PI * u), clear: 0.35, laterals: 6, wobble: 0.08 },
};

interface Form extends ShapeParams {
  maxDepth: number;
  trunkRadius: number;
  trunkGrow: number;
  /** Stems from the soil (a cane plant has several), how far apart and how much they lean out. */
  roots: number;
  rootSpread: number;
  rootLean: number;
}

const TREE_FORM = { maxDepth: 4, trunkRadius: 0.075, trunkGrow: 0.6, roots: 1, rootSpread: 0, rootLean: 0 };

/** Fiddle-leaf fig: one slender woody stem, a branch or two late on, big leaves all the way up. */
const FIDDLE: Form = { trunk: 0.95, angle: 0.5, jitter: 0.15, upward: 0.55, droop: 0.02, child: 0.42, along: (u) => 0.6 + 0.6 * u, clear: 0.5, laterals: 2.2, wobble: 0.07, maxDepth: 1, trunkRadius: 0.026, trunkGrow: 0.7, roots: 1, rootSpread: 0, rootLean: 0 };
/** Rubber plant: a thicker stem with a few upright branches. */
const RUBBER: Form = { trunk: 0.85, angle: 0.6, jitter: 0.18, upward: 0.5, droop: 0.03, child: 0.5, along: (u) => 0.7 + 0.5 * u, clear: 0.35, laterals: 3, wobble: 0.08, maxDepth: 1, trunkRadius: 0.032, trunkGrow: 0.65, roots: 1, rootSpread: 0, rootLean: 0 };
/** Dumb cane: a clump of green canes from the soil, no branches. */
const CANE: Form = { trunk: 0.62, angle: 0, jitter: 0, upward: 0.35, droop: 0.05, child: 0, along: () => 0, clear: 1, laterals: 0, wobble: 0.06, maxDepth: 0, trunkRadius: 0.022, trunkGrow: 0.5, roots: 5, rootSpread: 0.06, rootLean: 0.22 };

/** Umbrella plant (proposal): a slim woody stem, several branches reaching up, leaves in rings at the tips. */
const UMBRELLA: Form = { trunk: 0.9, angle: 0.55, jitter: 0.2, upward: 0.6, droop: 0.03, child: 0.55, along: (u) => 0.8 + 0.3 * u, clear: 0.3, laterals: 4, wobble: 0.1, maxDepth: 1, trunkRadius: 0.024, trunkGrow: 0.65, roots: 1, rootSpread: 0, rootLean: 0 };
/** Corn plant (proposal): two or three tall canes, no branches, long arching leaves at the top. */
const CORN: Form = { trunk: 0.8, angle: 0, jitter: 0, upward: 0.45, droop: 0.02, child: 0, along: () => 0, clear: 1, laterals: 0, wobble: 0.05, maxDepth: 0, trunkRadius: 0.026, trunkGrow: 0.55, roots: 3, rootSpread: 0.045, rootLean: 0.12 };

/** Succulent: only a stub of stem under the rosette (its leaves are the rosette system, `Rosette.ts`). */
const STUB: Form = { trunk: 0.025, angle: 0, jitter: 0, upward: 0.4, droop: 0, child: 0, along: () => 0, clear: 1, laterals: 0, wobble: 0.02, maxDepth: 0, trunkRadius: 0.011, trunkGrow: 0.5, roots: 1, rootSpread: 0, rootLean: 0 };

function formFor(s: TreeSettings, sp?: SpeciesDef): Form {
  if (s.plant === 'succulent') return STUB;
  // Fern and flowering plant: their stems are their own (SmallPlants.ts); only a speck of the shared stem.
  if (s.plant === 'fern' || s.plant === 'flower') return { ...STUB, trunk: 0.002, trunkRadius: 0.001 };
  if (s.plant === 'fiddle') return FIDDLE;
  if (s.plant === 'rubber') return RUBBER;
  if (s.plant === 'umbrella') return UMBRELLA;
  if (s.plant === 'corn') return CORN;
  if (s.plant === 'cane') return { ...CANE, roots: Math.max(2, Math.round(CANE.roots * Math.sqrt(s.density))) };
  // A tree: its shape (a new sapling starts with its species' shape; the lab's buttons change it) and its
  // species' structure on top.
  const b = sp?.branch ?? {};
  const out: Form = { ...SHAPE[s.shape], ...TREE_FORM, skip: 0.22, uneven: 0.6, trunkBend: 0.3 };
  for (const k of ['skip', 'uneven', 'laterals', 'child', 'angle', 'upward', 'droop', 'trunk', 'trunkBend'] as const) if (b[k] !== undefined) out[k] = b[k];
  return out;
}

export const BRANCHES = {
  maxDepth: 4,
  /** A cap on the limbs (a very dense setting stays cheap). */
  maxLimbs: 1100,
  /** The trunk's base radius when fully grown. */
  trunkRadius: 0.075,
  /** Path points per unit length (at least 3, at most 14). */
  pointsPerUnit: 26,
  /** Progress the trunk takes to reach its full height. */
  trunkGrow: 0.6,
  /** Wait after the parent's tip passes, before a child starts. */
  lag: [0.02, 0.07] as const,
  /** All limbs finish growing by this progress (the leaves need the rest). */
  done: 0.9,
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
}

const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** A direction tilted `tilt` from `d`, turned `turn` round it. */
export function tiltFrom(d: Vec3, tilt: number, turn: number): Vec3 {
  const ref: Vec3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = unit(cross(d, ref));
  const v = cross(d, u);
  const side = add(mul(u, Math.cos(turn)), mul(v, Math.sin(turn)));
  return unit(add(mul(d, Math.cos(tilt)), mul(side, Math.sin(tilt))));
}

/** The growing tip's share of the full length at a share of the grow time (fast, then easing in). */
export function extent(x: number): number {
  const c = Math.max(0, Math.min(1, x));
  return 1 - (1 - c) * (1 - c);
}

/** The inverse of `extent`: when (as a share of the grow time) the tip reaches a share of the length. */
export function reachTime(u: number): number {
  return 1 - Math.sqrt(1 - Math.max(0, Math.min(1, u)));
}

/** Distance from a point to a segment. */
function toSegment(q: Vec3, a: Vec3, b: Vec3): number {
  const ab: Vec3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const aq: Vec3 = [q[0] - a[0], q[1] - a[1], q[2] - a[2]];
  const t = Math.max(0, Math.min(1, (aq[0] * ab[0] + aq[1] * ab[1] + aq[2] * ab[2]) / Math.max(1e-12, ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2])));
  return Math.hypot(aq[0] - ab[0] * t, aq[1] - ab[1] * t, aq[2] - ab[2] * t);
}

/**
 * The wood grown so far, bucketed in space, so a new branch never passes through it (owner 2026-12-11: branches
 * crossed and went into the trunk). Structural wood (depth 0..2) keeps a margin; twigs may brush, not cross.
 */
export class Clearance {
  private readonly cells = new Map<string, { a: Vec3; b: Vec3; r0: number; r1: number; id: number; twig: boolean }[]>();
  constructor(private readonly size = 0.04) {}
  private key(q: Vec3): string {
    return `${Math.floor(q[0] / this.size)},${Math.floor(q[1] / this.size)},${Math.floor(q[2] / this.size)}`;
  }
  add(l: Limb): void {
    const n = l.path.length - 1;
    for (let i = 0; i < n; i++) {
      const a = l.path[i]!;
      const b = l.path[i + 1]!;
      const seg = { a, b, r0: l.radius * (1 - (i / n) * 0.8), r1: l.radius * (1 - ((i + 1) / n) * 0.8), id: l.id, twig: l.depth > 2 };
      const keys = new Set([this.key(a), this.key(b), this.key([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])]);
      for (const k of keys) {
        const list = this.cells.get(k);
        if (list) list.push(seg);
        else this.cells.set(k, [seg]);
      }
    }
  }
  /** Does this path (a new limb of `radius` from `parent`) run into grown wood, away from its own base? */
  blocked(path: Vec3[], radius: number, parent: Limb): boolean {
    const base = path[0]!;
    // Near its base a branch is inside its parent by design; check it once it has left the parent behind.
    const leave = parent.radius * 2.2 + radius * 2 + 0.006;
    for (let i = 1; i < path.length; i++) {
      const q = path[i]!;
      const from = Math.hypot(q[0] - base[0], q[1] - base[1], q[2] - base[2]);
      if (from < leave) continue;
      const cx = Math.floor(q[0] / this.size);
      const cy = Math.floor(q[1] / this.size);
      const cz = Math.floor(q[2] / this.size);
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) {
          for (let dz = -1; dz <= 1; dz++) {
            for (const g of this.cells.get(`${cx + dx},${cy + dy},${cz + dz}`) ?? []) {
              // The parent only counts well past the join (a shallow branch runs alongside it for a while).
              if (g.id === parent.id && from < parent.radius * 6 + 0.01) continue;
              // Clear of structural wood by a margin; twigs only must not pass through each other.
              const need = g.twig ? Math.max(g.r0, g.r1) + radius : (Math.max(g.r0, g.r1) + radius) * 1.15 + 0.003;
              if (toSegment(q, g.a, g.b) < need) return true;
            }
          }
        }
      }
    }
    return false;
  }
}

/** The whole tree the settings will grow into. */
export function buildArchitecture(s: TreeSettings, sp?: SpeciesDef): Limb[] {
  const p = formFor(s, sp);
  const rnd = mulberry32(s.seed);
  const limbs: Limb[] = [];
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));

  const pathFrom = (start: Vec3, dir: Vec3, length: number, depth: number, upward = p.upward, emerge?: Vec3): Vec3[] => {
    const n = Math.max(3, Math.min(14, Math.round(length * BRANCHES.pointsPerUnit)));
    const step = length / n;
    const pts: Vec3[] = [start];
    // A shoot leaves along its parent and turns out to its own direction over its first stretch (owner
    // 2026-12-11: smaller branches should emerge from larger ones, not stick out of them).
    let d = emerge ? unit(add(mul(dir, 0.55), mul(emerge, 0.45))) : dir;
    // Each limb also bows gently one way along its length.
    const bowA = rnd() * Math.PI * 2;
    const bowSide = unit(cross(dir, Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    const bowUp = cross(dir, bowSide);
    const bow = add(mul(bowSide, Math.cos(bowA)), mul(bowUp, Math.sin(bowA)));
    const bowK = depth > 0 ? 0.03 + rnd() * 0.05 : 0;
    let at = start;
    // A stem from the soil sways gently one way, then back (a young trunk is never a ruler line).
    const bendA = rnd() * Math.PI * 2;
    const bend: Vec3 = depth === 0 ? [Math.cos(bendA) * (p.trunkBend ?? 0), 0, Math.sin(bendA) * (p.trunkBend ?? 0)] : [0, 0, 0];
    for (let i = 0; i < n; i++) {
      const u = i / n;
      if (depth === 0) d = unit(add(d, mul(bend, Math.cos(u * Math.PI * 1.6) * 0.09)));
      // Towards the light, sagging with weight further out, and a little wander.
      const sag = p.droop * (depth >= 2 ? 1 : depth * 0.6) * u * 1.4;
      const wander: Vec3 = [(rnd() - 0.5) * p.wobble * 2, (rnd() - 0.5) * p.wobble, (rnd() - 0.5) * p.wobble * 2];
      if (emerge && u < 0.35) d = unit(add(d, mul(dir, 0.35)));
      d = unit(add(add(add(d, [0, (upward * (1 - u * 0.5) - sag) * 0.35, 0]), wander), mul(bow, bowK * Math.sin(u * Math.PI))));
      at = add(at, mul(d, step));
      pts.push(at);
    }
    return pts;
  };

  const tangentAt = (path: Vec3[], u: number): { p: Vec3; d: Vec3 } => {
    const f = u * (path.length - 1);
    const i = Math.min(path.length - 2, Math.floor(f));
    const k = f - i;
    const a = path[i]!;
    const b = path[i + 1]!;
    return { p: add(a, mul([b[0] - a[0], b[1] - a[1], b[2] - a[2]], k)), d: unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]) };
  };

  const room = new Clearance();
  const keep = (l: Limb): void => {
    limbs.push(l);
    room.add(l);
  };
  /** A path for a new limb that keeps clear of grown wood: as aimed, else turned a little either way, else none. */
  const clearPath = (parent: Limb, radius: number, dir: Vec3, trace: (d: Vec3) => Vec3[]): Vec3[] | null => {
    for (const turnBy of [0, 0.45, -0.45, 0.9, -0.9]) {
      const c = Math.cos(turnBy);
      const sn = Math.sin(turnBy);
      const d: Vec3 = [dir[0] * c - dir[2] * sn, dir[1], dir[0] * sn + dir[2] * c];
      const path = trace(d);
      if (!room.blocked(path, radius, parent)) return path;
    }
    return null;
  };

  // A designed structure (owner 2026-12-11: trees must stop looking assembled): a trunk that carries on as
  // the leader, a few main limbs from one short stretch of it, then side shoots on their outer, upper sides.
  const scaffold = (): void => {
    const lightA = rnd() * Math.PI * 2;
    // The crown is lopsided: limbs on the side towards the light grow longer.
    const vigour = (d: Vec3): number => 1 + 0.32 * (d[0] * Math.cos(lightA) + d[2] * Math.sin(lightA));
    const outwards = (d: Vec3, tilt: number, az: number): Vec3 => unit(add(mul(d, Math.cos(tilt)), mul([Math.cos(az), 0, Math.sin(az)], Math.sin(tilt))));
    const pipe = (parent: Limb, attach: number, length: number): number => {
      const parentR = parent.radius * (1 - attach * 0.8);
      // Main limbs off the trunk nearly match what the trunk carries on with (no sudden step at the fork).
      const cap = parent.depth === 0 ? 0.76 : 0.66;
      return Math.max(BRANCHES.tipRadius * 1.5, Math.min(parentR * cap, parentR * 1.0 * Math.sqrt(length / parent.length)));
    };
    const push = (parent: Limb, attach: number, dir: Vec3, length: number, up: number): void => {
      const { p: base, d: pd } = tangentAt(parent.path, attach);
      const radius = pipe(parent, attach, length);
      const path = clearPath(parent, radius, dir, (d) => pathFrom(base, d, length, parent.depth + 1, up, pd));
      if (!path) return;
      const birth = parent.birth + parent.grow * reachTime(attach) + BRANCHES.lag[0] + rnd() * (BRANCHES.lag[1] - BRANCHES.lag[0]);
      keep({ id: limbs.length, parent: parent.id, depth: parent.depth + 1, attach, birth, grow: 0.12 + 0.3 * Math.sqrt(length / T), length, radius, path });
    };
    const T = p.trunk * (0.92 + rnd() * 0.16);
    keep({ id: 0, parent: -1, depth: 0, attach: 0, birth: 0, grow: p.trunkGrow, length: T, radius: p.trunkRadius, path: pathFrom([0, 0, 0], outwards([0, 1, 0], 0.05 + rnd() * 0.07, lightA), T, 0) });
    const trunk = limbs[0]!;
    // Main limbs: three or four, unevenly spaced up the fork and round the trunk, the upper ones steeper.
    const mains = 3 + (rnd() < 0.55 ? 1 : 0);
    let at = 0.38 + rnd() * 0.08;
    let az = lightA + (rnd() - 0.5) * 1.4;
    for (let i = 0; i < mains; i++) {
      const { d } = tangentAt(trunk.path, at);
      const dir = outwards(d, 1.05 - i * 0.1 + (rnd() - 0.5) * 0.3, az);
      push(trunk, at, dir, T * 0.78 * vigour(dir) * (0.78 + rnd() * 0.4) * (1 - i * 0.1), p.upward * 0.35);
      at += 0.05 + rnd() * 0.11;
      az += ((Math.PI * 2) / mains) * (0.65 + rnd() * 0.7);
    }
    const crown = at;
    // Side shoots, then twigs: alternating left and right at uneven gaps, turned up and away from the trunk;
    // shorter towards each tip. The twigs carry the leaf clusters.
    for (let q = 0; q < limbs.length && limbs.length < BRANCHES.maxLimbs; q++) {
      const parent = limbs[q]!;
      if (parent.depth >= 3) continue;
      const gap = [0.11, 0.13, 0.2][parent.depth]! / Math.max(0.4, s.density);
      const share = [0.42, 0.52, 0.42][parent.depth]!;
      let a = (parent.depth === 0 ? crown : parent.depth === 1 ? 0.28 : 0.3) + rnd() * 0.08;
      let side = rnd() < 0.5 ? -1 : 1;
      while (a < 0.96 && limbs.length < BRANCHES.maxLimbs) {
        const { p: base, d } = tangentAt(parent.path, a);
        const across = Math.hypot(d[0], d[2]) > 0.25 ? unit(cross(d, [0, 1, 0])) : unit([-base[2] || 1, 0, base[0]]);
        const away = Math.hypot(base[0], base[2]) > 1e-3 ? unit([base[0], 0, base[2]]) : ([Math.cos(lightA), 0, Math.sin(lightA)] as Vec3);
        const t = 0.55 + rnd() * 0.5;
        const dir = unit(add(add(mul(d, Math.cos(t)), mul(across, side * Math.sin(t))), add([0, 0.35 + rnd() * 0.3, 0], mul(away, 0.35))));
        const length = parent.length * share * (1.15 - 0.65 * a) * (0.55 + rnd() * 0.75) * vigour(dir);
        if (length >= 0.022) push(parent, a, dir, length, p.upward);
        if (rnd() < 0.8) side = -side;
        a += gap * (0.55 + rnd() * 0.95);
      }
    }
  };

  if (s.plant === 'tree' && sp?.branch?.structure === 'scaffold') scaffold();
  else {
    // The stems from the soil: a tree or fig has one, with a slight lean; a cane clump several, leaning out,
    // the later ones shorter and starting later.
    const trunkLen = p.trunk * (0.92 + rnd() * 0.16);
    for (let r = 0; r < p.roots; r++) {
      const around = r * GOLDEN * 2 + rnd() * 0.6;
      const off = r === 0 ? 0 : p.rootSpread * (0.5 + rnd() * 0.5);
      const base: Vec3 = [Math.cos(around) * off, 0, Math.sin(around) * off];
      const lean = tiltFrom([0, 1, 0], r === 0 ? rnd() * 0.12 : p.rootLean * (0.5 + rnd() * 0.8), around);
      const length = r === 0 ? trunkLen : trunkLen * (0.5 + rnd() * 0.45);
      const radius = p.trunkRadius * (r === 0 ? 1 : 0.8 + rnd() * 0.2);
      keep({ id: limbs.length, parent: -1, depth: 0, attach: 0, birth: r * 0.13 + rnd() * 0.05 * Math.min(1, r), grow: p.trunkGrow * Math.sqrt(length / trunkLen), length, radius, path: pathFrom(base, lean, length, 0) });
    }

    // Children, breadth first (so a cap keeps the tree balanced).
    let turn = rnd() * Math.PI * 2;
    for (let q = 0; q < limbs.length; q++) {
      const parent = limbs[q]!;
      if (parent.depth >= p.maxDepth) continue;
      // Fewer laterals further out, so the outer crown stays open (twigs, not a thicket).
      const per = p.laterals * s.density * ([1, 1.1, 0.85, 0.7, 0.6][parent.depth] ?? 0.6);
      const least = parent.depth === 0 && s.plant === 'tree' ? 3 : 0;
      const count = Math.max(least, Math.round(parent.length * per * (0.85 + rnd() * 0.3)));
      const from = parent.depth === 0 ? p.clear : 0.12;
      for (let i = 0; i < count && limbs.length < BRANCHES.maxLimbs; i++) {
        const attach = from + (0.97 - from) * ((i + 0.3 + rnd() * 0.5) / count);
        turn += GOLDEN + (rnd() - 0.5) * 0.5;
        // Gaps: some buds never break (never the trunk's first three, so a young tree still branches).
        if (rnd() < (p.skip ?? 0) && !(parent.depth === 0 && i < 3)) continue;
        // Uneven: lengths vary, and now and then one limb outgrows its neighbours.
        const uneven = p.uneven ?? 0;
        const vary = 1 + (rnd() - 0.5) * uneven * 0.9 + (rnd() < uneven * 0.15 ? 0.35 : 0);
        const { p: base, d } = tangentAt(parent.path, attach);
        const angle = p.angle + (rnd() - 0.5) * 2 * p.jitter;
        const dir = tiltFrom(d, angle, turn);
        const length = parent.length * p.child * p.along(attach) * (0.72 + rnd() * 0.5) * vary * (parent.depth === 0 ? 1 : 0.92);
        if (length < 0.03) continue;
        // Thickness follows the limb's share of its parent (a pipe-model feel), never as thick as the parent there.
        const parentR = parent.radius * (1 - attach * 0.8);
        const radius = Math.max(BRANCHES.tipRadius * 1.5, Math.min(parentR * 0.75, parentR * 0.95 * Math.sqrt(length / parent.length)));
        const birth = parent.birth + parent.grow * reachTime(attach) + BRANCHES.lag[0] + rnd() * (BRANCHES.lag[1] - BRANCHES.lag[0]);
        const grow = 0.12 + 0.3 * Math.sqrt(length / trunkLen);
        const path = clearPath(parent, radius, dir, (d2) => pathFrom(base, d2, length, parent.depth + 1, p.upward, d));
        if (path) keep({ id: limbs.length, parent: parent.id, depth: parent.depth + 1, attach, birth, grow, length, radius, path });
      }
    }
  }
  // Fit the timeline: everything finishes growing by BRANCHES.done.
  const end = Math.max(...limbs.map((l) => l.birth + l.grow));
  const k = BRANCHES.done / end;
  for (const l of limbs) {
    l.birth *= k;
    l.grow *= k;
  }
  return limbs;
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
      let area = 1;
      for (const k of kids) area -= k.area * 0.55 * Math.min(1, Math.max(0, (x - k.at) / 0.06 + 0.5));
      const body = Math.pow(1 - 0.72 * x, 1.1) * Math.sqrt(Math.max(0.3, area));
      const toTip = Math.min(1, Math.max(0, (end - x) / 0.18));
      return tip + (r0 - tip) * body * (grown < 1 ? toTip : Math.max(toTip, 0.35) * (1 - x * 0.2));
    });
    out.push({ limb: l, points, radii, grown });
  }
  return out;
}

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
