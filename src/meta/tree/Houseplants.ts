/**
 * The named houseplants (owner 2026-12-14: no trees, smaller plants of specific species): Aloe vera, burro's
 * tail (Sedum morganianum), snake plant, zebra plant (Aphelandra), money tree (Pachira, a braided trunk) and
 * peace lily. Pure rules, no drawing. Every number is a proposal. Echeveria is the rosette (Rosette.ts); the
 * fern and the flowers are SmallPlants.ts.
 *
 * Fleshy leaves, petals and stems come out as a SmallPlantView; thin painted leaves as blades.
 */
import { mulberry32 } from '../../core/painting/Random.js';
import { along, extent, type Limb, type Plant } from './TreeBranches.js';
import { trace, type LeafInstance, type SmallPlantView, type StemPath, type V3 } from './SmallPlants.js';
import type { Vec3 } from './TreeGrowth.js';

/** A thin leaf with a painted surface (TreeLook3D's blades). */
export interface LeafView {
  p: Vec3;
  /** The way the blade points, and its face (unit, square to each other). */
  dir: Vec3;
  up: Vec3;
  /** Its length now. */
  size: number;
  /** 0 folded .. 1 open. */
  unfold: number;
  tint: number;
  phase: number;
  /** One half fuller (-1..1); width as a change from the blade's own. */
  asym: number;
  wide: number;
}

export interface Houseplant {
  blades: LeafView[];
  small: SmallPlantView;
}

/** The pot's rim as the plant sees it (radius and height above the soil), for what hangs over it. */
export interface Rim {
  r: number;
  y: number;
  /** A square pot's rim at an angle, as a multiple of r. */
  square?: (angle: number) => number;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const ease = (x: number): number => 1 - (1 - clamp01(x)) ** 2;
const unit = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** A direction leaning `tilt` from upright towards an azimuth, and the face that looks up and inwards. */
const lean = (az: number, tilt: number): { dir: V3; up: V3 } => ({
  dir: [Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az)],
  up: [-Math.cos(tilt) * Math.cos(az), Math.sin(tilt), -Math.cos(tilt) * Math.sin(az)],
});

const stem = (points: V3[], r0: number, r1: number, c0: V3, c1: V3 = c0): StemPath => ({ points, r0, r1, c0, c1 });

const fleshy = (pos: V3, dir: V3, up: V3, length: number, width: number, thickness: number, more: Partial<LeafInstance> = {}): LeafInstance => ({
  pos, along: dir, up, length, width, thickness, curl: 0.2, open: 1, dry: 0, tint: 0.5, asym: 0, twist: 0, phase: 0, point: 0.5, cup: 0.2, wave: 0, nest: 0.2, under: 0, ...more,
});

/** The `i`th of `n` parts: how far it has grown (0 not yet .. 1 full), appearing over the first `over` of the life. */
const grownAt = (progress: number, i: number, n: number, over = 0.7, takes = 0.3): number => clamp01((progress - (i / n) * over) / takes);

// --- Succulents -----------------------------------------------------------------------------------------

/** Long, thick, pointed leaves from the soil, the young ones upright in the middle, the old ones leaning out. */
function aloe(seed: number, progress: number, out: Houseplant): void {
  const n = 17;
  for (let i = 0; i < n; i++) {
    const g = grownAt(progress, i, n);
    if (g <= 0) break;
    const r = mulberry32(seed * 419 + i * 37);
    const age = 1 - i / n;
    const az = i * GOLDEN + (r() - 0.5) * 0.4;
    const { dir, up } = lean(az, (0.12 + 0.95 * age + (r() - 0.5) * 0.15) * (0.4 + 0.6 * g));
    const L = (0.15 + 0.17 * age + r() * 0.05) * (0.15 + 0.85 * ease(g));
    out.small.leaves.push(fleshy([Math.cos(az) * 0.014 * age, 0, Math.sin(az) * 0.014 * age], dir, up, L, L * 0.17, L * 0.06, {
      // Upright young leaves; the older ones bow out and curve back up.
      curl: 0.2 + age * 0.45, point: 1, cup: 0.75, tint: r(), asym: (r() - 0.5) * 0.6, twist: (r() - 0.5) * 0.35, phase: r() * 6.3, under: age * 0.3,
    }));
  }
}

/** Burro's tail: rope-like stems that spill over the rim, packed with plump teardrop leaves. */
function sedum(seed: number, progress: number, out: Houseplant, rim: Rim): void {
  const n = 18;
  const segs = 36;
  for (let i = 0; i < n; i++) {
    const g = grownAt(progress, i, n, 0.5, 0.5);
    if (g <= 0) break;
    const r = mulberry32(seed * 523 + i * 41);
    const az = i * GOLDEN + (r() - 0.5) * 0.5;
    const R = rim.r * (rim.square?.(az) ?? 1) + 0.012 + r() * 0.022;
    const h = rim.y + 0.014 + r() * 0.03;
    const reach = R * 1.2;
    const L = (reach + 0.1 + r() * 0.24) * (0.15 + 0.85 * ease(g));
    // Up out of the soil, over the rim, then straight down under its own weight.
    const points: V3[] = [];
    for (let k = 0; k <= segs; k++) {
      const d = (k / segs) * L;
      const f = Math.min(1, d / reach);
      const drop = Math.max(0, d - reach);
      const out2 = 0.02 + (R - 0.02) * f + 0.012 * (1 - Math.exp(-drop * 30));
      const y = 0.004 + (h - 0.004) * Math.sin((f * Math.PI) / 2) - (drop * drop) / (drop + 0.03);
      points.push([Math.cos(az) * out2, y, Math.sin(az) * out2]);
    }
    out.small.stems.push(stem(points, 0.0028, 0.0014, [0.46, 0.56, 0.42]));
    const count = Math.floor(L / 0.0065);
    for (let k = 1; k <= count; k++) {
      const t = k / count;
      const f = Math.min(segs - 1e-6, t * segs);
      const j = Math.floor(f);
      const a = points[j]!;
      const b = points[j + 1]!;
      const d = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
      // Round the stem in the golden angle: two square directions across it.
      const s1 = unit([-Math.sin(az), 0, Math.cos(az)]);
      const s2 = unit([d[1] * s1[2] - d[2] * s1[1], d[2] * s1[0] - d[0] * s1[2], d[0] * s1[1] - d[1] * s1[0]]);
      const c = Math.cos(k * GOLDEN);
      const sn = Math.sin(k * GOLDEN);
      const side: V3 = [s1[0] * c + s2[0] * sn, s1[1] * c + s2[1] * sn, s1[2] * c + s2[2] * sn];
      const dir = unit([d[0] * 0.75 + side[0], d[1] * 0.75 + side[1], d[2] * 0.75 + side[2]]);
      const len = (0.02 + r() * 0.008) * (t > 0.85 ? 1.35 - t : 0.5 + 0.5 * Math.min(1, g * 2));
      const p: V3 = [a[0] + (b[0] - a[0]) * (f - j), a[1] + (b[1] - a[1]) * (f - j), a[2] + (b[2] - a[2]) * (f - j)];
      out.small.leaves.push(fleshy(p, dir, side, len, len * 0.46, len * 0.34, { curl: 0.55, point: 0.7, tint: r(), phase: r() * 6.3, nest: 0.3 }));
    }
  }
}

// --- Foliage plants ---------------------------------------------------------------------------------------

/** Snake plant: a clump of stiff, upright sword leaves. */
function snake(seed: number, progress: number, out: Houseplant): void {
  const n = 13;
  for (let i = 0; i < n; i++) {
    const g = grownAt(progress, i, n);
    if (g <= 0) break;
    const r = mulberry32(seed * 631 + i * 43);
    const az = i * GOLDEN + (r() - 0.5) * 0.6;
    const off = 0.012 + (i / n) * 0.05 * r() + 0.012 * r();
    const { dir, up } = lean(az, 0.04 + r() * 0.26);
    // Faces turned a little, each its own way.
    const turn = (r() - 0.5) * 1.6;
    const side: V3 = [dir[1] * up[2] - dir[2] * up[1], dir[2] * up[0] - dir[0] * up[2], dir[0] * up[1] - dir[1] * up[0]];
    const face = unit([up[0] * Math.cos(turn) + side[0] * Math.sin(turn), up[1] * Math.cos(turn) + side[1] * Math.sin(turn), up[2] * Math.cos(turn) + side[2] * Math.sin(turn)]);
    const full = 0.2 + r() * 0.24;
    out.blades.push({ p: [Math.cos(az) * off, -0.004, Math.sin(az) * off], dir, up: face, size: full * (0.15 + 0.85 * ease(g)), unfold: 0.55 + 0.45 * g, tint: r(), phase: r() * 6.3, asym: (r() - 0.5) * 0.8, wide: (r() - 0.5) * 0.35 });
  }
}

/** Zebra plant: a short stem with crossed pairs of broad striped leaves, and a yellow spike when grown. */
function zebra(seed: number, progress: number, out: Houseplant): void {
  const r = mulberry32(seed * 743 + 1);
  const H = 0.24 * (0.2 + 0.8 * ease(progress / 0.8));
  const top: V3 = [(r() - 0.5) * 0.02, H, (r() - 0.5) * 0.02];
  out.small.stems.push(stem([[0, -0.005, 0], [top[0] * 0.3, H * 0.5, top[2] * 0.3], top], 0.008, 0.004, [0.32, 0.28, 0.2], [0.3, 0.42, 0.24]));
  const nodes = 6;
  const turn = r() * Math.PI;
  for (let i = 0; i < nodes; i++) {
    const g = grownAt(progress, i, nodes, 0.65, 0.3);
    if (g <= 0) break;
    const u = 0.08 + (i / nodes) * 0.9;
    const p: V3 = [top[0] * u * u, H * u, top[2] * u * u];
    for (const k of [0, 1]) {
      const az = turn + i * (Math.PI / 2) + k * Math.PI + (r() - 0.5) * 0.35;
      const { dir, up } = lean(az, 1.05 + 0.5 * (1 - i / nodes) * g + (r() - 0.5) * 0.25);
      const full = (0.23 - i * 0.015) * (0.85 + r() * 0.3);
      out.blades.push({ p, dir, up, size: full * (0.2 + 0.8 * ease(g)), unfold: g, tint: r(), phase: r() * 6.3, asym: (r() - 0.5), wide: (r() - 0.5) * 0.25 });
    }
  }
  // The spike: overlapping yellow bracts in four rows.
  const bloom = clamp01((progress - 0.75) / 0.2);
  for (let i = 0; bloom > 0 && i < 20; i++) {
    const rank = Math.floor(i / 4);
    const { dir, up } = lean(i * (Math.PI / 2) + rank * 0.25, 0.6 - rank * 0.09);
    const len = (0.034 - rank * 0.003) * bloom;
    out.small.petals.push(fleshy([top[0], H + 0.004 + rank * 0.012 * bloom, top[2]], dir, up, len, len * 0.55, len * 0.05, { curl: 0.8, point: 0.8, cup: 0.7, tint: r() }));
  }
}

/** Peace lily: arching glossy leaves on long stalks, and white hoods round cream spikes above them. */
function lily(seed: number, progress: number, out: Houseplant): void {
  peace(seed, progress, out, { leaves: 22, flowers: 4, broad: 0, hood: 0.1, tall: 0.34 });
}

/** The peace lily with one broad hood over fuller leaves. */
function japanlily(seed: number, progress: number, out: Houseplant): void {
  peace(seed, progress, out, { leaves: 24, flowers: 1, broad: 0.22, hood: 0.15, tall: 0.25 });
}

function peace(seed: number, progress: number, out: Houseplant, k0: { leaves: number; flowers: number; broad: number; hood: number; tall: number }): void {
  const n = k0.leaves;
  for (let i = 0; i < n; i++) {
    const g = grownAt(progress, i, n);
    if (g <= 0) break;
    const r = mulberry32(seed * 859 + i * 47);
    const az = i * GOLDEN + (r() - 0.5) * 0.4;
    const age = 1 - i / n;
    const reach = 0.3 + 0.55 * age + (r() - 0.5) * 0.2;
    const path = trace([Math.cos(az) * 0.008, -0.004, Math.sin(az) * 0.008], [Math.cos(az), 0, Math.sin(az)], (0.09 + r() * 0.12) * (0.25 + 0.75 * ease(g)), 10, (t) => reach * (0.3 + t));
    out.small.stems.push(stem(path.points, 0.0024, 0.0014, [0.26, 0.4, 0.2], [0.3, 0.48, 0.24]));
    const { dir, up } = lean(az, Math.min(1.9, reach * 1.3 + 0.35));
    out.blades.push({ p: path.points[path.points.length - 1]!, dir, up, size: (0.17 + r() * 0.08) * (0.25 + 0.75 * ease(g)), unfold: g, tint: r(), phase: r() * 6.3, asym: (r() - 0.5) * 1.4, wide: (r() - 0.5) * 0.25 + k0.broad });
  }
  const flowers = k0.flowers;
  for (let k = 0; k < flowers; k++) {
    const g = clamp01((progress - 0.5 - k * 0.09) / 0.18);
    if (g <= 0) break;
    const r = mulberry32(seed * 911 + k * 53);
    const az = k * GOLDEN * 1.7 + r();
    const out2: V3 = [Math.cos(az), 0, Math.sin(az)];
    const path = trace([out2[0] * 0.006, 0, out2[2] * 0.006], out2, (k0.tall + k * 0.03 + r() * 0.05) * (0.4 + 0.6 * ease(g)), 14, (t) => (0.12 + r() * 0.01) * (0.5 + t));
    out.small.stems.push(stem(path.points, 0.0028, 0.0018, [0.3, 0.46, 0.22]));
    const tip = path.points[path.points.length - 1]!;
    // The hood stands behind the spike, leaning with its stalk.
    const { dir, up } = lean(az, 0.3);
    const len = k0.hood * (0.3 + 0.7 * g);
    out.small.petals.push(fleshy(tip, dir, up, len, len * (0.2 + 0.42 * g), len * 0.03, { curl: 0.55, point: 0.85, cup: 1.1 - 0.5 * g, tint: r(), nest: 0 }));
    const face: V3 = [-out2[0], 0, -out2[2]];
    const at = (h: number, f: number): V3 => [tip[0] + face[0] * f, tip[1] + h, tip[2] + face[2] * f];
    out.small.stems.push(stem([at(0.006, 0.004), at(0.022, 0.007), at(0.04 * (0.4 + 0.6 * g), 0.008)], 0.0042, 0.0026, [0.92, 0.88, 0.66]));
  }
}

/**
 * Aglaonema (from the owner's plant): a clump of short canes green to the foot. Each new leaf comes up from
 * the middle rolled into a spear, unfurls, and is pushed outwards and down by the ones after it, so the old
 * leaves arch low round a young upright heart.
 */
function aglaonema(seed: number, progress: number, out: Houseplant): void {
  const canes = 5;
  const leaves = 9;
  for (let s = 0; s < canes; s++) {
    const c = mulberry32(seed * 1301 + s * 61);
    const az0 = s * GOLDEN + c() * 0.5;
    const off = s === 0 ? 0 : 0.03 + c() * 0.03;
    const H = (0.22 + c() * 0.16) * (0.15 + 0.85 * ease(progress / 0.85));
    // A cane that rises out of the soil and leans a little further out as it climbs: one smooth curve.
    const cane = (u: number): V3 => {
      const out2 = off + H * 0.22 * u * u + Math.sin(u * Math.PI) * 0.008;
      return [Math.cos(az0) * out2, -0.006 + (H + 0.006) * u, Math.sin(az0) * out2];
    };
    // The later canes come up later.
    const from = s * 0.07;
    if (progress <= from) break;
    out.small.stems.push(stem(Array.from({ length: 17 }, (_, k) => cane(k / 16)), 0.011 * (0.35 + 0.65 * ease(progress)), 0.0058, [0.34, 0.49, 0.22], [0.34, 0.49, 0.22]));
    for (let i = 0; i < leaves; i++) {
      const born = from + (i / leaves) * (0.82 - from);
      if (progress <= born) break;
      const r = mulberry32(seed * 1409 + s * 101 + i * 23);
      const open = clamp01((progress - born) / 0.16);
      const old = clamp01((progress - born) / 0.5) * (1 - (i / leaves) * 0.6);
      const u = 0.18 + 0.82 * (i / (leaves - 1));
      const at = cane(u);
      const before = cane(Math.max(0, u - 0.06));
      const az = az0 + i * GOLDEN + (r() - 0.5) * 0.5;
      const tilt = 0.1 + old * 0.55 + (r() - 0.5) * 0.14;
      // Each stalk leaves the cane the way the cane is going, then bows out: no corner where they meet.
      const stalk = bend(before, unit([at[0] - before[0], at[1] - before[1], at[2] - before[2]]), az, (0.12 + r() * 0.12 + old * 0.03) * (0.3 + 0.7 * ease(open)), 22, (t) => tilt * (0.45 + t * 0.85));
      // The same green as the cane where it leaves it, so the stalk grows out of the cane without a line (it lightens later).
      out.small.stems.push(stem(stalk, 0.0062, 0.0022, [0.34, 0.49, 0.22], [0.42, 0.56, 0.27]));
      const { dir, up } = lean(az, 0.12 + (0.5 + old * 1.4 + (r() - 0.5) * 0.4 - 0.12) * ease(open));
      const size = (0.22 + r() * 0.09) * (0.3 + 0.7 * ease(open)) * (0.6 + 0.4 * ease(progress / 0.7));
      out.blades.push({ p: stalk[stalk.length - 1]!, dir, up, size, unfold: open, tint: clamp01(1 - old * 0.6 + (r() - 0.5) * 0.3), phase: r() * 6.3, asym: (r() - 0.5) * 1.2, wide: -0.45 * (1 - ease(open)) + (r() - 0.5) * 0.2 });
    }
  }
}

// --- Ginseng ficus bonsai ---------------------------------------------------------------------------------

/**
 * The wood of the owner's bonsai, a ginseng ficus: one swollen root standing on the soil and narrowing to a neck,
 * two or three fat side roots that lean into it, then boughs that spread from its head. The first three limbs are
 * the side roots, the fourth the main body.
 */
export function ficusWood(seed: number): Limb[] {
  const r = mulberry32(seed * 1511 + 7);
  const start = r() * Math.PI * 2;
  const limb = (id: number, path: readonly V3[], radius: number, birth: number, grow: number, shape: { profile?: number[]; shoot?: number }): Limb => {
    const { path: points, at } = even(path, shape.profile ? 80 : 40);
    return { id, parent: -1, depth: 0, attach: 0, birth, grow, length: at[at.length - 1]!, radius, path: points, bulb: 0, ...shape };
  };
  /** A smooth curve through a few points (Catmull-Rom), so a root bends without corners. */
  const smooth = (p: V3[]): V3[] => {
    const out: V3[] = [p[0]!];
    for (let i = 0; i < p.length - 1; i++) {
      const [a, b, c, e] = [p[Math.max(0, i - 1)]!, p[i]!, p[i + 1]!, p[Math.min(p.length - 1, i + 2)]!];
      for (let k = 1; k <= 8; k++) {
        const t = k / 8;
        const f = (j: 0 | 1 | 2): number => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - e[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + e[j]) * t * t * t);
        out.push([f(0), f(1), f(2)]);
      }
    }
    return out;
  };
  const side = (i: number): V3 => [Math.cos(start + i), 0, Math.sin(start + i)];
  const at = (dir: V3, off: number, y: number): V3 => [dir[0] * off, y, dir[2] * off];
  const roots = [0, 1, 2].map((i) => {
    // Set unevenly round the body: two big, one smaller tucked behind.
    const turn = [0, 2.5, 4.4][i]! + (r() - 0.5) * 0.3;
    const small = i === 2 ? 0.7 : 1;
    const foot = side(turn);
    const top = side(turn + 0.7);
    const path = smooth([at(foot, 0.11 * small, -0.012), at(foot, 0.112 * small, 0.05), at(side(turn + 0.35), 0.082, 0.12 * small + 0.01), at(top, 0.034, 0.19 * small + 0.01)]);
    return limb(i, path, (0.05 - i * 0.003) * small, 0, 0.3, { profile: [0.7, 0.95, 1.12, 1.1, 0.9, 0.66, 0.48, 0.3, 0.12] });
  });
  const lean = side(1.3);
  const head = at(lean, 0.012, 0.33);
  const body = limb(3, smooth([[0, -0.012, 0], at(lean, -0.012, 0.08), at(lean, 0.012, 0.17), at(lean, -0.008, 0.25), head]), 0.068, 0, 0.35, { profile: [0.82, 1.05, 1.16, 1.14, 0.96, 0.68, 0.48, 0.4, 0.37, 0.32] });
  const boughs = [0, 1, 2, 3, 4, 5].map((i) => {
    const a = start + i * GOLDEN + (r() - 0.5) * 0.5;
    const reach = i === 5 ? 0.04 : 0.15 + r() * 0.08;
    const rise = i === 5 ? 0.24 : 0.07 + r() * 0.13;
    const end: V3 = [head[0] + Math.cos(a) * reach, head[1] + rise, head[2] + Math.sin(a) * reach];
    const mid: V3 = [head[0] + Math.cos(a) * reach * 0.55, head[1] + rise * 0.3, head[2] + Math.sin(a) * reach * 0.55];
    return limb(4 + i, [[head[0], head[1] - 0.035, head[2]], mid, end], 0.0125, 0.08 + i * 0.05, 0.4, { shoot: 0.7 });
  });
  return [...roots, body, ...boughs];
}

/** Small glossy leaves packed on short twigs into one broad, rounded crown, the youngest at the tips and paler. */
function ficus(seed: number, progress: number, out: Houseplant): void {
  const wood = ficusWood(seed);
  const spread = 0.3 + 0.7 * ease(progress / 0.9);
  // The neck carries the first leaves, then each bough its own share.
  wood.slice(3).forEach((bough, b) => {
    if (progress <= bough.birth) return;
    const reached = extent((progress - bough.birth) / bough.grow);
    const twigs = b === 0 ? 12 : 17;
    for (let i = 0; i < twigs; i++) {
      const born = b === 0 ? 0.005 + i * 0.02 : bough.birth + 0.02 + (i / twigs) * 0.5;
      if (progress <= born) continue;
      const r = mulberry32(seed * 1607 + b * 131 + i * 29);
      const open = clamp01((progress - born) / 0.12);
      // The body carries leaves only at its head.
      const from = along(bough, Math.min(reached, b === 0 ? 0.86 + 0.14 * ((i + 1) / twigs) : 0.3 + 0.7 * ((i + 1) / twigs))).p;
      // Twigs reach out every way but down, further near the bough's end.
      const az = i * GOLDEN + b + (r() - 0.5);
      const climb = -0.15 + r() * 1.15;
      const L = (0.045 + r() * 0.09) * spread * (0.4 + 0.6 * open);
      const points = bend([from[0], from[1], from[2]], unit([from[0], 0.3, from[2]]), az, L, 6, () => Math.PI / 2 - climb);
      out.small.stems.push(stem(points, 0.0032, 0.0012, [0.4, 0.32, 0.2], [0.34, 0.46, 0.2]));
      const leaves = 8;
      for (let k = 0; k < leaves; k++) {
        const f = k / (leaves - 1);
        const p = points[Math.min(points.length - 1, Math.round((0.2 + 0.8 * f) * (points.length - 1)))]!;
        const a = az + k * GOLDEN;
        // Leaves lie out flat to the light; the newest, at the tip, stand up.
        const young = k >= leaves - 2;
        const { dir, up } = lean(a, young ? 0.35 + r() * 0.5 : 1.05 + r() * 0.6);
        const fresh = young && r() < 0.35;
        out.blades.push({ p, dir, up, size: (young ? 0.068 : 0.09 + r() * 0.03) * (0.35 + 0.65 * open), unfold: open, tint: fresh ? 0.85 + r() * 0.15 : clamp01(0.3 + f * 0.2 + (r() - 0.5) * 0.4), phase: r() * 6.3, asym: (r() - 0.5) * 0.6, wide: (r() - 0.5) * 0.25 });
      }
    }
  });
}

// --- The sprout -------------------------------------------------------------------------------------------

/** A single seedling: one pale stem in a soft S, two round first leaves at its tip and a curled tendril. */
function sprout(seed: number, progress: number, out: Houseplant): void {
  if (progress <= 0) return;
  const r = mulberry32(seed * 1709 + 3);
  const az = r() * Math.PI * 2;
  const g = ease(progress);
  const H = 0.04 + 0.27 * g;
  const at = (u: number): V3 => {
    const sway = Math.sin(u * Math.PI * 1.7) * 0.035 * u + u * u * 0.03;
    return [Math.cos(az) * sway, -0.006 + H * u, Math.sin(az) * sway];
  };
  out.small.stems.push(stem(Array.from({ length: 33 }, (_, k) => at(k / 32)), 0.0035 + 0.0035 * g, 0.0022, [0.36, 0.52, 0.2], [0.62, 0.78, 0.3]));
  const pair = (u: number, size: number, turn: number, tilt: number): void => {
    for (const side of [0, 1]) {
      const { dir, up } = lean(az + turn + side * Math.PI, tilt + side * 0.2);
      out.blades.push({ p: at(u), dir, up, size: size * (side ? 0.75 : 1), unfold: clamp01(progress * 3), tint: 0.7 + r() * 0.3, phase: r() * 6.3, asym: 0, wide: 0.1 });
    }
  };
  pair(1, 0.05 + 0.075 * g, 0.3, 1.05);
  if (progress > 0.35) pair(0.62, 0.065 * ease((progress - 0.35) / 0.4), 1.8, 1.2);
  // The tendril: a loose coil off the tip.
  const curl = clamp01((progress - 0.2) / 0.5);
  if (curl > 0) {
    const tip = at(1);
    const points: V3[] = Array.from({ length: 40 }, (_, k) => {
      const t = (k / 39) * curl;
      const a = t * Math.PI * 2.6;
      const rad = 0.022 * (1 - t * 0.6);
      const x = Math.sin(a) * rad;
      return [tip[0] + Math.cos(az) * x, tip[1] + t * 0.04 + (1 - Math.cos(a)) * rad, tip[2] + Math.sin(az) * x];
    });
    out.small.stems.push(stem(points, 0.0018, 0.0007, [0.66, 0.8, 0.4]));
  }
}

// --- The mandrake -----------------------------------------------------------------------------------------

/** The way its face looks: towards the room's first view of the pot. */
export const MANDRAKE_FACING = 0.5;
/** Its size at a progress: a small root that swells. */
export const mandrakeGrown = (progress: number): number => 0.35 + 0.65 * ease(progress / 0.6);

/** The gnarled roots that rise from its head (at full size), which its leaf stalks grow from. */
export function mandrakeCrown(seed: number): V3[][] {
  const r = mulberry32(seed * 1831 + 5);
  return [0, 1, 2].map((i) => {
    const a = i * 2.1 + r() * 0.6;
    const p = (off: number, y: number, swing = 0): V3 => [Math.cos(a + swing) * off, y, Math.sin(a + swing) * off];
    return [p(0.024, 0.226), p(0.05, 0.262, 0.3), p(0.046, 0.3 + r() * 0.012, 0.9), p(0.022 + r() * 0.012, 0.332 + i * 0.008, 1.3)];
  });
}

/** Our own mandrake, from the old folklore: here its broad ragged leaves (the root itself is Mandrake.ts). */
function mandrake(seed: number, progress: number, out: Houseplant): void {
  const crown = mandrakeCrown(seed);
  const s = mandrakeGrown(progress);
  // Broad ragged leaves off the crown roots, the young ones upright, the old ones drooping.
  const leaves = 11;
  for (let i = 0; i < leaves; i++) {
    const open = grownAt(progress, i, leaves, 0.6, 0.3);
    if (open <= 0) break;
    const r = mulberry32(seed * 1847 + i * 29);
    const age = 1 - i / leaves;
    const top = crown[i % 3]![3]!;
    const az = Math.atan2(top[2], top[0]) + (r() - 0.5) * 2.4 + Math.floor(i / 3) * 0.7;
    const stalk = bend([top[0] * s, top[1] * s - 0.004, top[2] * s], [0, 1, 0], az, (0.035 + age * 0.06 + r() * 0.025) * (0.3 + 0.7 * ease(open)), 14, (t) => (0.15 + age * 0.85) * (0.5 + t));
    out.small.stems.push(stem(stalk, 0.0066, 0.0028, [0.32, 0.42, 0.16]));
    const { dir, up } = lean(az, 0.3 + age * 1.65 * ease(open));
    out.blades.push({ p: stalk[stalk.length - 1]!, dir, up, size: (0.17 + r() * 0.08 + age * 0.03) * (0.25 + 0.75 * ease(open)), unfold: open, tint: clamp01(1 - age * 0.7 + (r() - 0.5) * 0.3), phase: r() * 6.3, asym: (r() - 0.5) * 1.2, wide: (r() - 0.5) * 0.25 });
  }
}

// --- Snapjaw ----------------------------------------------------------------------------------------------

/** How large the Snapjaw's heads are at a progress. */
export const snapjawGrown = (progress: number): number => 0.2 + 0.8 * ease(progress / 0.85);

/** Our own man-eater: here its ruff of dark ragged leaves (the jaws and stalks are Snapjaw.ts). */
function snapjaw(seed: number, progress: number, out: Houseplant): void {
  const n = 16;
  for (let i = 0; i < n; i++) {
    const g = grownAt(progress, i, n, 0.6, 0.3);
    if (g <= 0) break;
    const r = mulberry32(seed * 1901 + i * 31);
    const age = 1 - i / n;
    const az = i * GOLDEN + (r() - 0.5) * 0.5;
    const stalk = bend([Math.cos(az) * 0.015, -0.004, Math.sin(az) * 0.015], [0, 1, 0], az, (0.04 + r() * 0.07 + (1 - age) * 0.05) * (0.3 + 0.7 * ease(g)), 12, (t) => (0.2 + age * 0.9) * (0.5 + t));
    out.small.stems.push(stem(stalk, 0.0062, 0.0028, [0.2, 0.34, 0.14]));
    const { dir, up } = lean(az, 0.35 + age * 1.1);
    out.blades.push({ p: stalk[stalk.length - 1]!, dir, up, size: (0.16 + r() * 0.08) * (0.25 + 0.75 * ease(g)), unfold: g, tint: r() * 0.6, phase: r() * 6.3, asym: (r() - 0.5), wide: -0.35 + (r() - 0.5) * 0.2 });
  }
}

// --- Money tree -------------------------------------------------------------------------------------------

/** How high the braid stands before it is tied. */
const BRAID = 0.37;

/** A path that leaves along `from` and bends over towards an azimuth and an angle from upright, with no kink. */
function bend(start: Vec3, from: Vec3, az: number, length: number, segs: number, angle: (t: number) => number): V3[] {
  const points: V3[] = [[start[0], start[1], start[2]]];
  for (let k = 1; k <= segs; k++) {
    const t = k / segs;
    const a = angle(t);
    const x = clamp01(t * 2);
    const w = x * x * (3 - 2 * x);
    const d = unit([from[0] * (1 - w) + Math.sin(a) * Math.cos(az) * w, from[1] * (1 - w) + Math.cos(a) * w, from[2] * (1 - w) + Math.sin(a) * Math.sin(az) * w]);
    const p = points[k - 1]!;
    points.push([p[0] + (d[0] * length) / segs, p[1] + (d[1] * length) / segs, p[2] + (d[2] * length) / segs]);
  }
  return points;
}

/** A path's points spaced evenly along it (growth and `along` count in equal steps). */
function even(path: readonly V3[], segs: number): { path: V3[]; at: number[] } {
  const at = [0];
  for (let i = 1; i < path.length; i++) at.push(at[i - 1]! + Math.hypot(path[i]![0] - path[i - 1]![0], path[i]![1] - path[i - 1]![1], path[i]![2] - path[i - 1]![2]));
  const total = at[at.length - 1]!;
  const out: V3[] = [];
  for (let k = 0, i = 1; k <= segs; k++) {
    const s = (k / segs) * total;
    while (i < path.length - 1 && at[i]! < s) i++;
    const f = (s - at[i - 1]!) / Math.max(1e-9, at[i]! - at[i - 1]!);
    const a = path[i - 1]!;
    const b = path[i]!;
    out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]);
  }
  return { path: out, at };
}

/**
 * Five young trunks loosely plaited, close together, as in the owner's: three with swollen bottle-shaped feet, two
 * thin. Four of them run on above the braid into the green shoots, each one piece of wood.
 */
export function moneyTrunks(seed: number): Limb[] {
  const r = mulberry32(seed * 977 + 3);
  const turns = 0.75 + r() * 0.25;
  const start = r() * Math.PI * 2;
  return [0, 1, 2, 3, 4].map((i): Limb => {
    const thick = i % 2 === 0;
    const H = BRAID * (0.96 + r() * 0.14);
    const braid: V3[] = [];
    for (let k = 0; k <= 36; k++) {
      const u = k / 36;
      const a = start + (i * Math.PI * 2) / 5 + u * turns * Math.PI * 2;
      // Clustered at the soil, drawn together and passing in and out of each other, parting a little above the tie.
      const off = 0.033 - 0.017 * ease(u * 1.8) + 0.006 * Math.sin(u * Math.PI * 7 + i * 2.5) * Math.min(1, u * 4) + Math.max(0, u - 0.9) * 0.1;
      braid.push([Math.cos(a) * off, u * H, Math.sin(a) * off]);
    }
    let whole = braid;
    if (i < 4) {
      const end = braid[braid.length - 1]!;
      const prev = braid[braid.length - 2]!;
      const az = start + (i / 4) * Math.PI * 2 + r() * 0.8;
      const tilt = 0.45 + r() * 0.65;
      whole = [...braid, ...bend(end, unit([end[0] - prev[0], end[1] - prev[1], end[2] - prev[2]]), az, 0.18 + r() * 0.2, 14, (t) => tilt * (1.25 - t * 0.5)).slice(1)];
    }
    const { path, at } = even(whole, 64);
    const length = at[at.length - 1]!;
    return { id: i, parent: -1, depth: 0, attach: 0, birth: 0, grow: 0.6, length, radius: thick ? 0.0145 : 0.0085, path, bulb: thick ? 0.8 : 0.1, shoot: at[36]! / length };
  });
}

/** When a growing tip that reaches full height at 0.6 gets to a share of the way up its stem. */
const reachedAt = (u: number): number => 0.6 * (1 - Math.sqrt(Math.max(0, 1 - u * 0.98)));

/**
 * Grows as a braided money tree does: thin green seedling stems that lengthen and are plaited from the foot up,
 * browning and swelling at the base with age. Each leaf opens at the growing tip, small, pale and held up, then
 * spreads, darkens and hangs on a lengthening stalk. The seedling's low leaves drop, leaving the braid bare; the
 * canopy fills out from the green shoots. A couple of dry sticks are left from old cuts once it is grown.
 */
function money(seed: number, progress: number, out: Houseplant): void {
  const trunks = moneyTrunks(seed);
  const reached = extent(progress / trunks[0]!.grow);
  /** A hand of leaflets at a height on a trunk, `open` 0 (a bud) .. 1, `old` 0 fresh .. 1 long grown. */
  const hand = (trunk: Limb, u: number, az: number, open: number, old: number, scale: number, r: () => number): void => {
    const from = along(trunk, Math.min(reached, u));
    const tilt = 0.25 + old * 0.55 + (r() - 0.5) * 0.1;
    const stalk = bend(from.p, from.d, az, (0.09 + r() * 0.1 + old * 0.05) * scale * (0.15 + 0.85 * ease(open)), 10, (t) => tilt + t * (0.2 + old * 0.7) * open);
    out.small.stems.push(stem(stalk, 0.0027 * (0.6 + 0.4 * scale), 0.0012, [0.41, 0.54, 0.25], [0.42, 0.55, 0.22]));
    const tip = stalk[stalk.length - 1]!;
    const leaflets = 5 + Math.floor(r() * 2.4);
    const spin = r() * Math.PI * 2;
    const size = (0.15 + r() * 0.05) * scale * (0.12 + 0.88 * ease(open));
    const grownTint = 0.45 - old * 0.4 + (r() - 0.5) * 0.25;
    for (let k = 0; k < leaflets; k++) {
      const turn = spin + (k / leaflets) * Math.PI * 2;
      // Held up together while young; spreading, then hanging below level.
      const { dir, up } = lean(turn, 0.35 + (1.35 + old * 0.45 + (r() - 0.5) * 0.35 - 0.35) * ease(open));
      // The middle leaflets of a hand are the longest.
      const len = size * (k === 0 ? 1.15 : k === 1 || k === leaflets - 1 ? 1 : 0.76 + r() * 0.1);
      out.blades.push({ p: tip, dir, up, size: len, unfold: open, tint: clamp01(1 + (grownTint - 1) * ease(open) + (r() - 0.5) * 0.1), phase: r() * 6.3, asym: r() - 0.5, wide: (r() - 0.5) * 0.25 });
    }
  };
  trunks.forEach((trunk, s) => {
    const braid = trunk.shoot ?? 1;
    const end = along(trunk, 1).d;
    const az = Math.atan2(end[2], end[0]);
    // The seedling's own leaves up the young stem: small, and shed as the stem turns to wood.
    [0.07, 0.22, 0.4, 0.6].forEach((f, i) => {
      const u = f * braid;
      const born = reachedAt(u);
      if (progress <= born || progress > born + 0.34) return;
      const r = mulberry32(seed * 1201 + s * 101 + i * 17);
      hand(trunk, u, s * 1.26 + i * GOLDEN, clamp01((progress - born) / 0.1), clamp01((progress - born) / 0.34), 0.55, r);
    });
    if (trunk.shoot === undefined) return;
    // The canopy, one hand after another from the bottom of each shoot to its tip.
    const hands = 5;
    for (let i = 0; i < hands; i++) {
      const u = braid + (1 - braid) * (0.2 + 0.8 * (i / (hands - 1)));
      const born = Math.max(reachedAt(u), 0.14 + (i + s / 4) * 0.13);
      if (progress <= born) break;
      const r = mulberry32(seed * 1013 + s * 101 + i * 19);
      hand(trunk, u, az + i * GOLDEN + (r() - 0.5) * 0.7, clamp01((progress - born) / 0.2), clamp01((progress - born) / 0.45), 1, r);
    }
  });
  // Two dry sticks left from old cuts, once it has been pruned.
  for (const i of [0, 1]) {
    const g = ease((progress - 0.65) / 0.2);
    if (g <= 0) break;
    const r = mulberry32(seed * 1103 + i);
    const trunk = trunks[i * 2 + 1]!;
    const from = along(trunk, trunk.shoot! * 0.94).p;
    const az = r() * Math.PI * 2;
    const stick = trace([from[0], from[1], from[2]], [Math.cos(az), 0, Math.sin(az)], (0.07 + r() * 0.07) * g, 6, (t) => 0.25 + Math.sin(t * 9 + i) * 0.12 + t * 0.2);
    out.small.stems.push(stem(stick.points, 0.0045, 0.0022, [0.55, 0.45, 0.3], [0.7, 0.62, 0.45]));
  }
}

const GROW: Partial<Record<Plant, (seed: number, progress: number, out: Houseplant, rim: Rim) => void>> = { aloe, sedum, snake, zebra, money, lily, aglaonema, ficus, japanlily, sprout, mandrake, snapjaw };

/** A houseplant at a progress (empty for the plants drawn by the rosette, fern and flower rules). */
export function houseplantAt(plant: Plant, seed: number, progress: number, rim: Rim = { r: 0.14, y: 0.03 }): Houseplant {
  const out: Houseplant = { blades: [], small: { leaves: [], petals: [], eyes: [], stems: [] } };
  GROW[plant]?.(seed, progress, out, rim);
  return out;
}
