/**
 * The tree, system 3 of 3: LEAVES. Pure, no drawing. Owner 2026-12-09: buds develop into leaves that unfold
 * and grow; leaves even on a sapling; leaf density adjustable. Numbers are proposals.
 *
 * How it works, unlike the limbs: leaves live at NODES spaced along every limb. A node forms when the limb's
 * growing tip passes it; it shows as a closed bud, then the leaf unfolds and grows to full size. Leaves on the
 * main wood (trunk and first limbs) age and fall, so a grown tree keeps its foliage out on the young shoots;
 * the outer shoots keep theirs. Every growing tip carries a small cluster of young leaves round its bud, so
 * even a seedling is in leaf, and each finished twig ends in a tuft. Each leaf is seeded by its limb and node.
 * Discoveries hang catkins on the outer shoots.
 */
import { mulberry32 } from '../../core/painting/Random.js';
import { along, extent, reachTime, tiltFrom, type Limb, type Plant, type TreeSettings } from './TreeBranches.js';
import type { Vec3 } from './TreeGrowth.js';
import type { SpeciesDef } from './Species.js';

export interface LeafForm {
  /** One node per this much limb length at leaf density 1. */
  spacing: number;
  /** Progress spent as a closed bud, then unfolding. */
  bud: number;
  unfold: number;
  /** Leaves on limbs shallower than this age and fall this long after they open. */
  keepDepth: number;
  life: number;
  fall: number;
  size: number;
  tuft: number;
  /** How far a leaf stands out from its stem (radians), and the spread. */
  tilt: number;
  tiltSpread: number;
  /** Where along a stem the leaves start (share of its length): trunk, branches. */
  startTrunk: number;
  startBranch: number;
  maxCatkins: number;
  /** Share of each kept shoot, from its tip, that carries leaves (1 all along). */
  outer?: number;
  /** How much leaves hang under their weight (0..1), turn about themselves (radians), vary in size and width. */
  droop?: number;
  roll?: number;
  sizeVar?: number;
  widthVar?: number;
}

/** The tree's leaves (also the default): gathered towards the shoot tips, so the branches show between them. */
export const LEAVES: LeafForm = { spacing: 0.045, bud: 0.015, unfold: 0.04, keepDepth: 2, life: 0.28, fall: 0.05, size: 0.066, tuft: 5, tilt: 0.85, tiltSpread: 0.5, startTrunk: 0.08, startBranch: 0.12, maxCatkins: 60, outer: 0.5, droop: 0.3, roll: 0.5, sizeVar: 0.7, widthVar: 0.35 };

/** A tree seedling's two seed leaves (proposal): broad and round, gone once the true leaves have taken over. */
export const SEED_LEAVES = { size: 0.5, wide: 0.9, gone: 0.32, fade: 0.08 };

/** Each plant's leaves. Big-leaved plants have few, large leaves that last; the oldest low ones still drop. */
export const LEAF_FORMS: Record<Plant, LeafForm> = {
  // A succulent's leaves are its rosette (Rosette.ts), not leaves along stems.
  succulent: { ...LEAVES, maxCatkins: 0 },
  fern: { ...LEAVES, maxCatkins: 0 },
  flower: { ...LEAVES, maxCatkins: 0 },
  tree: LEAVES,
  fiddle: { spacing: 0.062, bud: 0.02, unfold: 0.06, keepDepth: 1, life: 0.75, fall: 0.06, size: 0.19, tuft: 2, tilt: 0.6, tiltSpread: 0.45, startTrunk: 0.25, startBranch: 0.25, maxCatkins: 0 },
  rubber: { spacing: 0.048, bud: 0.02, unfold: 0.06, keepDepth: 1, life: 0.75, fall: 0.06, size: 0.16, tuft: 2, tilt: 0.75, tiltSpread: 0.4, startTrunk: 0.22, startBranch: 0.2, maxCatkins: 0 },
  // Umbrella plant: small leaves in tufts of several (proposal).
  umbrella: { spacing: 0.04, bud: 0.02, unfold: 0.05, keepDepth: 1, life: 0.65, fall: 0.06, size: 0.1, tuft: 6, tilt: 1.1, tiltSpread: 0.5, startTrunk: 0.45, startBranch: 0.4, maxCatkins: 0 },
  // Corn plant: long strap leaves only near the tops of the canes (proposal).
  corn: { spacing: 0.035, bud: 0.02, unfold: 0.05, keepDepth: 1, life: 0.55, fall: 0.06, size: 0.2, tuft: 4, tilt: 0.9, tiltSpread: 0.5, startTrunk: 0.6, startBranch: 0.6, maxCatkins: 0 },
  cane: { spacing: 0.05, bud: 0.02, unfold: 0.05, keepDepth: 1, life: 0.6, fall: 0.06, size: 0.15, tuft: 3, tilt: 0.55, tiltSpread: 0.45, startTrunk: 0.35, startBranch: 0.35, maxCatkins: 0 },
};

export type LeafKind = 'bud' | 'leaf' | 'catkin';

export interface LeafView {
  /** Where it joins the stem. */
  p: Vec3;
  /** The way the blade points (unit). */
  dir: Vec3;
  /** The blade's face (unit, square to dir), turned towards the sky. */
  up: Vec3;
  /** Full-grown size times how grown it is. */
  size: number;
  /** 0 a closed bud .. 1 fully open. */
  unfold: number;
  /** 0..1, picks a shade within the leaf colour. */
  tint: number;
  /** 0 fresh .. 1 about to drop (yellowing). */
  age: number;
  phase: number;
  kind: LeafKind;
  /** One half fuller and the tip swept to that side (-1..1); width as a change from the blade's own (0 as drawn). */
  asym?: number;
  wide?: number;
}

const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

/** The blade's face: square to its direction, as near to straight up as it can be, turned `roll` about it. */
function faceUp(dir: Vec3, roll = 0): Vec3 {
  const side = cross(dir, [0, 1, 0]);
  if (Math.hypot(...side) < 1e-4) return [1, 0, 0];
  const up = unit(cross(side, dir));
  if (roll === 0) return up;
  const sd = cross(dir, up);
  return unit([up[0] * Math.cos(roll) + sd[0] * Math.sin(roll), up[1] * Math.cos(roll) + sd[1] * Math.sin(roll), up[2] * Math.cos(roll) + sd[2] * Math.sin(roll)]);
}

/** A leaf's direction bent down by its weight (more for bigger hanging leaves). */
const hang = (dir: Vec3, k: number): Vec3 => unit([dir[0], dir[1] - k, dir[2]]);

/** A plant's leaf form with its species' leaf rules on top. */
export function leafFormFor(plant: Plant, sp?: SpeciesDef): LeafForm {
  const base = LEAF_FORMS[plant] ?? LEAVES;
  const rules = plant === 'tree' ? sp?.leaves : undefined;
  return rules ? { ...base, ...(Object.fromEntries(Object.entries(rules).filter(([, v]) => v !== undefined)) as Partial<LeafForm>) } : base;
}

export function leavesAt(limbs: readonly Limb[], s: TreeSettings, progress: number, finds = 0, sp?: SpeciesDef): LeafView[] {
  const out: LeafView[] = [];
  if (s.plant === 'succulent' || s.plant === 'fern' || s.plant === 'flower') return out;
  const GOLDEN = Math.PI * (3 - Math.sqrt(5));
  const catkinSpots: { p: Vec3; d: Vec3; key: number }[] = [];
  const F = leafFormFor(s.plant, sp);
  const spacing = F.spacing / Math.max(0.2, s.leafDensity);
  const sizeVar = F.sizeVar ?? 0.5;
  const widthVar = F.widthVar ?? 0;
  const roll = F.roll ?? 0;
  const droop = F.droop ?? 0;
  // A tree seedling's seed leaves, low on the stem, until the true leaves take over.
  const first = limbs[0];
  if (s.plant === 'tree' && first && progress > first.birth && progress < SEED_LEAVES.gone + SEED_LEAVES.fade) {
    const { p, d } = along(first, 0.035);
    const r = mulberry32(s.seed * 3 + 1);
    const a0 = r() * Math.PI;
    const old = Math.max(0, (progress - SEED_LEAVES.gone) / SEED_LEAVES.fade);
    const open = Math.min(1, progress / 0.04);
    for (const k of [0, 1]) {
      const dir = hang(tiltFrom(d, 1.15 - 0.5 * (1 - open), a0 + k * Math.PI), 0.15 + old * 0.5);
      out.push({ p, dir, up: faceUp(dir), size: F.size * SEED_LEAVES.size * (0.5 + 0.5 * open) * (1 - old * 0.3), unfold: open, tint: 0.8, age: old, phase: k * 3, kind: 'leaf', asym: (r() - 0.5) * 0.3, wide: SEED_LEAVES.wide });
    }
  }
  for (const l of limbs) {
    if (progress <= l.birth) continue;
    const t = (progress - l.birth) / l.grow;
    const grown = extent(t);
    const keep = l.depth >= F.keepDepth;
    const nodes = Math.max(1, Math.floor(l.length / spacing));
    // Kept shoots carry leaves only on their outer part (so the inner branches show); old wood drops its own.
    const start = l.depth === 0 ? F.startTrunk : Math.max(F.startBranch, keep ? 1 - (F.outer ?? 1) : 0);
    for (let n = 0; n < nodes; n++) {
      const u = start + (1 - start) * ((n + 0.5) / nodes) * 0.94;
      if (u > grown) break;
      const r = mulberry32(s.seed * 7919 + l.id * 613 + n * 31);
      const formed = l.birth + l.grow * reachTime(u);
      const since = progress - formed;
      let unfold = Math.max(0, Math.min(1, (since - F.bud) / F.unfold));
      // Sizes vary; leaves near a shoot's tip are a little smaller (younger).
      let size = F.size * (1 + (r() - 0.5) * sizeVar) * (1.08 - 0.2 * u) * (0.3 + 0.7 * unfold);
      let age = 0;
      if (!keep) {
        // Older wood drops its leaves: they yellow, shrink and go.
        const old = (since - F.life * (0.75 + r() * 0.5)) / F.fall;
        if (old >= 1) continue;
        if (old > 0) {
          age = old;
          size *= 1 - old * 0.6;
        }
      }
      const { p, d } = along(l, u);
      const opened = tiltFrom(d, F.tilt + r() * F.tiltSpread, (l.id * 2.7 + n) * GOLDEN + (r() - 0.5) * 0.6);
      const dir = hang(opened, droop * unfold * (0.5 + r() * 0.7) + age * 0.4);
      const kind: LeafKind = unfold <= 0 ? 'bud' : 'leaf';
      if (kind === 'bud') size = F.size * 0.28;
      out.push({ p, dir, up: faceUp(dir, (r() - 0.5) * 2 * roll), size, unfold, tint: r(), age, phase: r() * Math.PI * 2, kind, asym: (r() - 0.5) * 2, wide: (r() - 0.5) * widthVar });
      if (keep && unfold >= 1) catkinSpots.push({ p, d: dir, key: r() });
    }
    // The tip: young leaves round the growing bud, then a tuft when the limb is done (kept on the outer shoots).
    if (grown < 1 || keep || l.depth === 0) {
      const { p, d } = along(l, grown);
      const r = mulberry32(s.seed * 104729 + l.id * 17);
      const growing = grown < 1;
      // A growing tip: three young leaves in a spiral, each younger, smaller and more folded than the last,
      // round the bud. A finished shoot: a tuft, its count varied.
      const n = growing ? 3 : Math.max(2, F.tuft + Math.round((r() - 0.5) * 2.4));
      for (let k = 0; k < n; k++) {
        const youth = growing ? k / n : 0;
        const tilt = growing ? 0.75 - youth * 0.55 + r() * 0.2 : 0.55 + r() * 0.45;
        const open = growing ? Math.min(1, (0.3 + t * 1.5) * (1 - youth * 0.7)) : 1;
        const dir = hang(tiltFrom(d, tilt, k * GOLDEN * 1.2 + r()), growing ? 0 : droop * 0.6 * (0.5 + r() * 0.7));
        const size = F.size * (growing ? 0.62 - youth * 0.38 : (0.8 + r() * 0.35) * (1 - (k / n) * 0.25)) * (0.4 + 0.6 * open);
        out.push({ p, dir, up: faceUp(dir, (r() - 0.5) * 2 * roll), size, unfold: open, tint: 0.85 + r() * 0.15, age: 0, phase: r() * Math.PI * 2, kind: 'leaf', asym: (r() - 0.5) * 2, wide: (r() - 0.5) * widthVar });
      }
      if (growing) out.push({ p, dir: d, up: faceUp(d), size: F.size * 0.3, unfold: 0, tint: 1, age: 0, phase: 0, kind: 'bud' });
    }
  }
  // Catkins: one per discovery, on the outer shoots, in a fixed order so each find keeps its place.
  const count = Math.min(F.maxCatkins, Math.max(0, Math.floor(finds)));
  catkinSpots.sort((a, b) => a.key - b.key);
  for (let i = 0; i < Math.min(count, catkinSpots.length); i++) {
    const c = catkinSpots[i]!;
    const dir = unit([c.d[0] * 0.4, -1, c.d[2] * 0.4]);
    out.push({ p: c.p, dir, up: faceUp(dir), size: F.size * 0.9, unfold: 1, tint: c.key, age: 0, phase: c.key * 6, kind: 'catkin' });
  }
  return out;
}
