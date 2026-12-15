/**
 * The small plants that are not succulents (owner 2026-12-09: build fern and flowering plants, in the same
 * delicate miniature style as the succulent). Pure rules, no drawing. Every number is a proposal.
 *
 * Fern: fronds rise one after another from the centre as tight coils (fiddleheads) and unroll from the base
 * up; each leaflet (pinna) stays folded against the stem until the unrolling passes it, then opens out. A grown
 * frond arches outward; the oldest yellow and droop at the end.
 *
 * Flowering plant: a low ring of narrow leaves, then slender stems that rise one after another. Each carries a
 * nodding bud that lifts as it opens; the petals open out, stay a while, then fade, curl back and drop, leaving a
 * small seed head on a drying stem. Stems come at different times, so a grown plant has buds, open flowers and
 * spent heads together.
 *
 * Both give leaf instances (a position, the direction along the leaf, its upper face, its size and character)
 * for the shared leaf mesh, and stem paths for tubes.
 */
import { mulberry32 } from '../../core/painting/Random.js';
import type { RosetteLeaf, RosetteSettings } from './Rosette.js';
import type { FernRules, FlowerRules, SpeciesDef } from './Species.js';

export type V3 = [number, number, number];

/** One leaf, leaflet or petal as the shared leaf mesh draws it. */
export interface LeafInstance {
  pos: V3;
  /** Unit vector along the leaf (base to tip) and its upper face (perpendicular). */
  along: V3;
  up: V3;
  length: number;
  width: number;
  thickness: number;
  /** Bend towards the upper face (radians), opening (0..1), drying (0..1). */
  curl: number;
  open: number;
  dry: number;
  tint: number;
  asym: number;
  twist: number;
  phase: number;
  point: number;
  cup: number;
  wave: number;
  /** Shade at the base from leaves round it (1 a rosette leaf .. 0 open air), and from leaves above it. */
  nest: number;
  under: number;
}

/** A stem as a path, with its radius at base and tip and its colour (sRGB 0..1) at base and tip. */
export interface StemPath {
  points: V3[];
  r0: number;
  r1: number;
  c0: V3;
  c1: V3;
}

export interface Eye {
  pos: V3;
  r: number;
  /** 0 a bud's closed centre .. 1 open .. 2 a seed head. */
  stage: number;
  /** The way the flower faces (unit, along its stem's end). */
  axis: V3;
}

export interface SmallPlantView {
  leaves: LeafInstance[];
  petals: LeafInstance[];
  eyes: Eye[];
  stems: StemPath[];
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const ease = (x: number): number => 1 - (1 - clamp01(x)) ** 2;
const smooth = (x: number): number => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};
const add = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V3, b: V3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: V3): V3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
/** `up` made perpendicular to `along` (falling back to a sideways direction). */
const faceUp = (along: V3, up: V3): V3 => {
  const u = add(up, along, -dot(up, along));
  return Math.hypot(u[0], u[1], u[2]) < 1e-6 ? norm(cross(along, [0, 0, 1])) : norm(u);
};

/** A succulent's rosette leaves as leaf instances (lean from upright towards the azimuth; upper face up and in). */
export function rosetteInstances(leaves: readonly RosetteLeaf[]): LeafInstance[] {
  const total = Math.max(1, leaves.length);
  return leaves.map((l) => {
    const sa = Math.sin(l.azimuth);
    const ca = Math.cos(l.azimuth);
    const st = Math.sin(l.tilt);
    const ct = Math.cos(l.tilt);
    return {
      pos: [l.cx + l.r * ca, l.y, l.cz + l.r * sa],
      along: [st * ca, ct, st * sa],
      up: [-ct * ca, st, -ct * sa],
      length: l.length,
      width: l.width,
      thickness: l.thickness,
      curl: l.curl,
      open: l.open,
      dry: l.dry,
      tint: l.tint,
      asym: l.asym,
      twist: l.twist,
      phase: l.phase,
      point: l.point,
      cup: l.cup,
      wave: l.wave,
      nest: 1,
      under: 1 - l.rank / total,
    };
  });
}

/** How many of the main parts (fronds, flower stems) a count setting of 14..60 gives. */
export function partCount(s: RosetteSettings, lo: number, hi: number): number {
  return Math.round(lo + ((Math.max(14, Math.min(60, s.leaves)) - 14) / 46) * (hi - lo));
}

/** Trace a path from `start` in the vertical plane of `out` (horizontal): `angle(t)` is the lean from upright. */
export function trace(start: V3, out: V3, length: number, segs: number, angle: (t: number) => number): { points: V3[]; dirs: V3[] } {
  const points: V3[] = [start];
  const dirs: V3[] = [];
  let p = start;
  for (let j = 1; j <= segs; j++) {
    const th = angle((j - 0.5) / segs);
    const d: V3 = [out[0] * Math.sin(th), Math.cos(th), out[2] * Math.sin(th)];
    dirs.push(d);
    p = add(p, d, length / segs);
    points.push(p);
  }
  dirs.push(dirs[dirs.length - 1]!);
  return { points, dirs };
}

/** A point and direction a share `t` (0..1) along a traced path. */
function along(path: { points: V3[]; dirs: V3[] }, t: number): { p: V3; d: V3 } {
  const n = path.points.length - 1;
  const f = Math.max(0, Math.min(n - 1e-6, t * n));
  const i = Math.floor(f);
  const k = f - i;
  const a = path.points[i]!;
  const b = path.points[i + 1]!;
  return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k], d: path.dirs[Math.min(i, path.dirs.length - 1)]! };
}

export const FERN = {
  /** Full frond length (world units), the share of progress over which fronds appear, and one frond's unrolling. */
  frond: 0.26,
  appear: 0.8,
  unroll: 0.32,
  /** Leaflet pairs per frond. */
  pairs: 13,
  /** Total turn of a fresh fiddlehead's coil (radians). */
  coil: 8.5,
};

/** A fern species' frond rules, filled in from the usual ones (Species.ts). */
const FERN_RULES: Required<FernRules> = { frond: FERN.frond, pairs: FERN.pairs, coil: FERN.coil, fronds: [5, 18], leaflet: 0.2, width: 0.34, point: 0.55, arch: 1, lean: 1, alternate: 0, stem: [[0.36, 0.3, 0.18], [0.42, 0.56, 0.28]] };
const defined = <T extends object>(o: T | undefined): Partial<T> => Object.fromEntries(Object.entries(o ?? {}).filter(([, v]) => v !== undefined)) as Partial<T>;

/** The fern at a progress (0..1), in its species' form. */
export function fernAt(s: RosetteSettings, seed: number, progress: number, sp?: SpeciesDef): SmallPlantView {
  const R: Required<FernRules> = { ...FERN_RULES, ...defined(sp?.fern) };
  const n = partCount(s, R.fronds[0], R.fronds[1]);
  const leaves: LeafInstance[] = [];
  const stems: StemPath[] = [];
  for (let i = 0; i < n; i++) {
    const birth = (i / n) * FERN.appear;
    if (progress <= birth) break;
    const r = mulberry32(seed * 613 + i * 97 + 3);
    const age = clamp01((progress - birth) / FERN.unroll);
    const u = smooth(age);
    const order = i / n;
    const full = R.frond * s.length * (0.5 + 0.5 * smooth(order / 0.5)) * (0.85 + r() * 0.3);
    const L = full * (0.2 + 0.8 * ease(age * 1.1));
    const az = i * GOLDEN + (r() - 0.5) * 0.5;
    const out: V3 = [Math.cos(az), 0, Math.sin(az)];
    const side: V3 = [-Math.sin(az), 0, Math.cos(az)];
    // The oldest two yellow and droop at the end.
    const dry = i < 2 ? clamp01((progress - 0.9 - i * 0.03) / 0.1) : 0;
    // Lean at the base: a young frond stands up; a grown one leans out (the oldest furthest).
    const lean = 0.05 + (0.12 + 0.4 * s.openness * (1 - order * 0.5) + (r() - 0.5) * 0.15) * R.lean * smooth(age * 1.3);
    const arch = (0.55 + r() * 0.45) * s.openness * R.arch * u + dry * 1.0;
    const coilTotal = R.coil * Math.pow(1 - u, 0.6);
    const angle = (t: number): number => {
      // Outward arch along the frond; the part not yet unrolled curls in on itself, tighter towards the tip.
      let th = lean + arch * t;
      if (t > u && u < 0.999) {
        const x = (t - u) / (1 - u);
        th -= coilTotal * x * x;
      }
      return th;
    };
    const path = trace(scale(out, 0.006), out, L, 28, angle);
    // A frond is never flat in its plane: it sweeps a little to one side, more towards the tip (owner 2026-12-11).
    const sway = (r() - 0.5) * 0.35 * u;
    path.points = path.points.map((q, j, all) => {
      const t = j / Math.max(1, all.length - 1);
      return add(q, side, sway * L * t * t);
    });
    path.dirs = path.points.map((q, j, all) => norm(add(all[Math.min(all.length - 1, j + 1)]!, all[Math.max(0, j + (j === all.length - 1 ? -1 : 0))]!, -1)));
    // One side of each frond a little fuller than the other.
    const fuller = (r() - 0.5) * 0.24;
    stems.push({ points: path.points, r0: 0.0016 * (full / FERN.frond) * (0.6 + 0.4 * u), r1: 0.0005, c0: [...R.stem[0]], c1: dry > 0 ? [0.55, 0.5, 0.28] : [...R.stem[1]] });
    // Leaflets: pairs (or alternating) along the frond, largest a third of the way up; each opens once the
    // unrolling passes it.
    for (let k = 0; k < R.pairs; k++) {
      for (const sd of [-1, 1]) {
        const t = Math.min(0.97, 0.16 + (0.8 * (k + 0.5 + (r() - 0.5) * 0.35)) / R.pairs + sd * 0.012 + (sd > 0 ? (R.alternate * 0.4) / R.pairs : 0));
        const open = smooth((u - t * 0.92) / 0.16);
        const profile = Math.pow(Math.sin((Math.PI * (t - 0.08)) / 0.96), 0.7) * (1 - 0.3 * t);
        const rr = r();
        const pl = L * R.leaflet * profile * (0.35 + 0.65 * open) * (0.88 + rr * 0.24) * (1 + sd * fuller);
        if (pl < 0.002) continue;
        const at = along(path, t);
        const T = at.d;
        // Out to the side and a little forward; folded along the stem until open.
        // Low leaflets stand square to the stem; higher ones sweep towards the tip.
        const fwd = 0.25 + 0.5 * t + (r() - 0.5) * 0.12 + (1 - open) * 0.9;
        const dir = norm(add(scale(side, sd * Math.cos(fwd)), T, Math.sin(fwd)));
        // The frond's upper face, tipped a little so the pair forms a shallow V.
        let face = cross(T, side);
        if (face[1] < 0) face = scale(face, -1);
        face = faceUp(dir, add(face, side, -sd * 0.25));
        leaves.push({
          pos: at.p,
          along: dir,
          up: face,
          length: pl,
          width: pl * R.width * (0.8 + 0.4 * s.plumpness),
          thickness: pl * 0.03,
          curl: 0.12 + (1 - open) * 1.6,
          open,
          dry,
          tint: r(),
          asym: (r() - 0.5) * 0.6,
          twist: (r() - 0.5) * 0.3,
          phase: r() * Math.PI * 2,
          point: R.point,
          cup: 0.12,
          wave: 0.6,
          nest: 0.12,
          under: (1 - order) * 0.25,
        });
      }
    }
  }
  return { leaves, petals: [], eyes: [], stems };
}

export const FLOWER = {
  /** Low leaves round the base, and when they appear. */
  basal: 7,
  basalAppear: 0.35,
  /** Flower stems appear between these progresses. */
  stemsFrom: 0.12,
  stemsTo: 0.8,
  /** A flower's life (share of progress after its stem appears): stem and bud; opening; open; fading; dropped. */
  grown: 0.16,
  opened: 0.26,
  fades: 0.55,
  dropped: 0.7,
  /** Stem height and petal length (world units). */
  height: 0.15,
  petal: 0.03,
};

/** A flowering species' rules, filled in from the usual ones (Species.ts); petals 0: from the plumpness setting. */
const FLOWER_RULES: Required<FlowerRules> = { whorls: 1, stemLeaves: true, height: FLOWER.height, petal: FLOWER.petal, petals: 0, petalWidth: 0.72, petalPoint: 0.05, cup: 0.5, open: 0.95, stems: [3, 10], nod: 2, basal: FLOWER.basal, leafLength: 0.085, leafWidth: 0.19, leafWave: 0.75 };

/** A flower stem's choice of where to go: how tall, which way, how far it leans. */
interface Aim { height: number; az: number; lean: number }

/**
 * Where each flower stem goes (owner 2026-12-14: flowers grew into each other). Stems are placed one after
 * another; each takes the first of a set of tries whose grown head and stem keep clear of those already there.
 * Worked out for the grown plant, so nothing moves as it grows.
 */
function flowerAims(s: RosetteSettings, seed: number, R: Required<FlowerRules>, n: number): Aim[] {
  const head = R.petal * s.length * 1.15;
  const placed: V3[][] = [];
  const aims: Aim[] = [];
  for (let k = 0; k < n; k++) {
    const r = mulberry32(seed * 877 + k * 113 + 9);
    let best: { aim: Aim; path: V3[]; score: number } | undefined;
    for (let t = 0; t < 400 && !(best && best.score >= 0); t++) {
      // The longer it looks, the further out it may reach.
      const height = R.height * s.length * (0.6 + r() * (0.75 + t * 0.002));
      const az = k * GOLDEN * 1.3 + r() * 0.6 + (t ? (r() - 0.5) * 5 : 0);
      const lean = (0.12 + r() * (0.4 + Math.min(0.55, t * 0.004))) * s.openness;
      const path = trace([Math.cos(az) * 0.008, 0, Math.sin(az) * 0.008], [Math.cos(az), 0, Math.sin(az)], height, 24, (u) => lean * (1 - 0.6 * u)).points;
      const tip = path[path.length - 1]!;
      let score = Infinity;
      for (const other of placed) {
        const top = other[other.length - 1]!;
        score = Math.min(score, Math.hypot(tip[0] - top[0], tip[1] - top[1], tip[2] - top[2]) - head * 2);
        // Neither stem runs through the other's head.
        for (const q of path) score = Math.min(score, Math.hypot(q[0] - top[0], q[1] - top[1], q[2] - top[2]) - head);
        for (const q of other) score = Math.min(score, Math.hypot(q[0] - tip[0], q[1] - tip[1], q[2] - tip[2]) - head);
      }
      if (!best || score > best.score) best = { aim: { height, az, lean }, path, score };
    }
    placed.push(best!.path);
    aims.push(best!.aim);
  }
  return aims;
}

/** The flowering plant at a progress (0..1), in its species' form. */
export function flowerAt(s: RosetteSettings, seed: number, progress: number, sp?: SpeciesDef): SmallPlantView {
  const R: Required<FlowerRules> = { ...FLOWER_RULES, ...defined(sp?.flower) };
  const leaves: LeafInstance[] = [];
  const petals: LeafInstance[] = [];
  const eyes: Eye[] = [];
  const stems: StemPath[] = [];
  // Low leaves: a loose ring of leaves arching out (narrow and wavy, or broad and round, by species).
  const basal: RosetteLeaf[] = [];
  for (let i = 0; i < R.basal; i++) {
    const birth = (i / R.basal) * FLOWER.basalAppear;
    if (progress <= birth) break;
    const r = mulberry32(seed * 331 + i * 59 + 1);
    const age = clamp01((progress - birth) / 0.3);
    const open = smooth(age * 1.1);
    const full = R.leafLength * s.length * (0.75 + r() * 0.5);
    basal.push({
      rank: i,
      azimuth: i * GOLDEN + (r() - 0.5) * 0.4,
      tilt: 0.2 + (0.95 + (r() - 0.5) * 0.3) * s.openness * open,
      length: full * (0.2 + 0.8 * ease(age)),
      width: full * R.leafWidth * (0.5 + 0.5 * open),
      thickness: full * 0.035,
      curl: 0.9 - 0.5 * open,
      y: 0.002,
      r: 0.004,
      cx: 0,
      cz: 0,
      open,
      dry: 0,
      tint: r(),
      asym: (r() - 0.5) * 2,
      twist: (r() - 0.5) * 0.5,
      phase: r() * Math.PI * 2,
      point: R.leafWidth > 0.45 ? 0.15 : 0.6,
      cup: 0.3,
      wave: R.leafWave * (0.6 + r() * 0.4),
    });
  }
  for (const l of rosetteInstances(basal)) leaves.push({ ...l, nest: 0.5, under: l.under * 0.5 });
  // Flower stems.
  const n = partCount(s, R.stems[0], R.stems[1]);
  const petalsPer = R.petals || Math.max(4, Math.min(9, Math.round(4 + s.plumpness * 2.5)));
  const aims = flowerAims(s, seed, R, n);
  for (let k = 0; k < n; k++) {
    const birth = FLOWER.stemsFrom + (k / n) * (FLOWER.stemsTo - FLOWER.stemsFrom);
    if (progress <= birth) break;
    const r = mulberry32(seed * 877 + k * 113 + 9);
    const life = progress - birth;
    const g = ease(life / FLOWER.grown);
    const open = smooth((life - FLOWER.grown * 0.7) / (FLOWER.opened - FLOWER.grown * 0.7));
    const fade = smooth((life - FLOWER.fades) / (FLOWER.dropped - FLOWER.fades));
    const aim = aims[k]!;
    const H = aim.height * (0.15 + 0.85 * g);
    const az = aim.az;
    const out: V3 = [Math.cos(az), 0, Math.sin(az)];
    const lean = aim.lean;
    // A bud nods on its stem; the head lifts as it opens; a spent head droops again.
    const nod = (1 - open) * R.nod * g * 0.8 + fade * 0.6;
    const angle = (t: number): number => lean * (1 - 0.6 * t) + nod * smooth((t - 0.8) / 0.2);
    const path = trace(scale(out, 0.008), out, H, 24, angle);
    const dryStem = fade * 0.8;
    stems.push({
      points: path.points,
      r0: 0.0017,
      r1: 0.0011,
      c0: [0.3 + dryStem * 0.2, 0.4, 0.2],
      c1: [0.42 + dryStem * 0.2, 0.56 - dryStem * 0.1, 0.3],
    });
    // One or two small leaves on the stem.
    for (const [t, sd] of R.stemLeaves ? ([[0.32, 1], [0.55, -1]] as const) : []) {
      if (t > 0.45 && r() < 0.4) continue;
      const at = along(path, t);
      const sideways: V3 = [-out[2] * sd, 0, out[0] * sd];
      const dir = norm(add(add(sideways, at.d, 0.9), [0, 0.2, 0]));
      const ll = 0.035 * s.length * g * (0.8 + r() * 0.4);
      if (ll < 0.003) continue;
      leaves.push({ pos: at.p, along: dir, up: faceUp(dir, [0, 1, 0]), length: ll, width: ll * 0.3, thickness: ll * 0.03, curl: 0.5, open: g, dry: 0, tint: r(), asym: (r() - 0.5), twist: 0, phase: r() * 6.3, point: 0.7, cup: 0.3, wave: 0.3, nest: 0.1, under: 0 });
    }
    // The head.
    const tip = path.points[path.points.length - 1]!;
    const A = norm(path.dirs[path.dirs.length - 1]!);
    const pl = R.petal * s.length * (0.9 + r() * 0.2) * (0.35 + 0.65 * ease(life / FLOWER.opened));
    const eyeR = pl * (0.16 + 0.08 * open + 0.1 * fade);
    if (fade < 0.97) {
      const ref = Math.abs(A[1]) > 0.9 ? ([1, 0, 0] as V3) : ([0, 1, 0] as V3);
      const e1 = norm(cross(A, ref));
      const e2 = cross(A, e1);
      const spin = r() * Math.PI * 2;
      const total = petalsPer * R.whorls;
      for (let j = 0; j < total; j++) {
        // Inner rings are shorter, more upright and turned between the outer ring's petals.
        const ring = Math.floor(j / petalsPer);
        const rr = r();
        // Petals drop one by one as the flower fades.
        if (fade > 0.35 + (j / total) * 0.6) continue;
        const a = spin + ((j + ring * 0.5) / petalsPer) * Math.PI * 2 + (rr - 0.5) * 0.25;
        const out2 = add(scale(e1, Math.cos(a)), e2, Math.sin(a));
        // Lean from the flower's axis: a closed bud, open, then curling back as it fades. Every other petal sits
        // a touch higher and more upright, so they overlap like a real corolla.
        const tau = 0.18 + R.open * open * (1 - ring * 0.28) + fade * 0.8 + (rr - 0.5) * 0.12 - (j % 2) * 0.17 * open;
        const dir = norm(add(scale(A, Math.cos(tau)), out2, Math.sin(tau)));
        petals.push({
          // From the rim of the centre, just under it (the centre sits in the petals, not below them).
          pos: add(add(tip, A, 0.0015 + (j % 2) * 0.0008 + ring * 0.0022), out2, eyeR * 0.75),
          along: dir,
          up: faceUp(dir, A),
          length: pl * (0.92 + rr * 0.16) * (1 - ring * 0.22),
          width: pl * Math.min(R.petalWidth, 5.2 / petalsPer) * (0.9 + r() * 0.2),
          thickness: pl * 0.03,
          // Cupped flowers keep their petals curved up into a bowl.
          curl: 1.4 * (1 - open) + (0.2 + R.cup * 0.7) * open - fade * 0.25,
          open,
          dry: fade,
          tint: r(),
          asym: (r() - 0.5) * 0.8,
          twist: (r() - 0.5) * 0.3,
          phase: r() * 6.3,
          point: R.petalPoint,
          cup: R.cup,
          wave: 0.35,
          nest: 0.25,
          under: 0,
        });
      }
    }
    eyes.push({ pos: add(tip, A, 0.002), r: eyeR, stage: fade > 0.5 ? 2 : open, axis: A });
  }
  return { leaves, petals, eyes, stems };
}
