/**
 * The succulent (owner 2026-12-09, brief: small, delicate, stylised botanical plants like Viridi; begin with one
 * fully developed miniature succulent; growth by leaves unfolding and extending, not scaling up. Second brief the
 * same day: thinner, more delicate, asymmetric leaves; less symmetrical silhouettes with negative space; distinct
 * growth patterns). Pure rules, no drawing. Every number is a proposal.
 *
 * Three forms (proposals):
 * - Rosette (like an echeveria): leaves one at a time at the golden angle; a new one is a short, cupped bud
 *   standing in the heart, and as later leaves push in behind it, it lengthens with its opening, widens, uncurls
 *   and leans out, until the oldest lie almost flat round the rim.
 * - Star (like a graptoveria): fewer, narrow, pointed leaves, straighter and more open, with gaps between them.
 * - Tower (like a crassula): pairs of leaves, each pair turned a quarter from the last, up a stem that lengthens
 *   and bends a little as it grows; the lowest pairs dry and droop.
 * Leaves born when the plant was bigger grow bigger. No two leaves match: length, width, lean, turn, tip shape,
 * cupping and edge are each varied a little, and the whole plant is slightly lopsided.
 */
import { mulberry32 } from '../../core/painting/Random.js';

export type SucculentForm = 'rosette' | 'star' | 'tower' | 'moon';
export const SUCCULENT_FORMS: readonly SucculentForm[] = ['rosette', 'star', 'tower', 'moon'];

export interface RosetteSettings {
  form: SucculentForm;
  /** Leaves at full growth (14..60). */
  leaves: number;
  /** How far the mature leaves lean out (0.5 closed and cupped .. 1.5 flat and open). */
  openness: number;
  /** Leaf length (0.6..1.5) and fleshiness (0.6..1.6), as multiples of the usual. */
  length: number;
  plumpness: number;
  /** How red the tips and edges blush (0..1). */
  blush: number;
}

export const ROSETTE_DEFAULTS: RosetteSettings = { form: 'rosette', leaves: 30, openness: 1, length: 1, plumpness: 1, blush: 0.6 };

/** Each form's shape (proposals). */
interface FormShape {
  /** Full leaf length, width and thickness (share of length), how pointed (0 round .. 1 sharp). */
  length: number;
  width: number;
  thick: number;
  point: number;
  /** Lean: of a bud, most at openness 1; bend: of a bud, of a mature leaf. */
  budTilt: number;
  openTilt: number;
  budCurl: number;
  openCurl: number;
  /** Turn between leaves, and how much it wanders. */
  turn: number;
  wander: number;
  /** Stem: height gained per leaf, radius; how many of the oldest dry. */
  step: number;
  stemRadius: number;
  dryShare: number;
  /** Cupping across a leaf. */
  cup: number;
}

export const FORM_SHAPES: Record<SucculentForm, FormShape> = {
  rosette: { length: 0.17, width: 0.4, thick: 0.1, point: 0.3, budTilt: 0.12, openTilt: 1.45, budCurl: 1.5, openCurl: 0.32, turn: Math.PI * (3 - Math.sqrt(5)), wander: 0.2, step: 0.0011, stemRadius: 0, dryShare: 0.1, cup: 0.35 },
  star: { length: 0.2, width: 0.22, thick: 0.08, point: 0.95, budTilt: 0.1, openTilt: 1.3, budCurl: 0.9, openCurl: 0.12, turn: Math.PI * (3 - Math.sqrt(5)), wander: 0.3, step: 0.0013, stemRadius: 0, dryShare: 0.12, cup: 0.55 },
  // Moonstones (a Pachyphytum): short, fat, rounded leaves held close, spreading a little as they age.
  moon: { length: 0.15, width: 0.78, thick: 0.6, point: 0, budTilt: 0.35, openTilt: 1.15, budCurl: 0.3, openCurl: 0, turn: Math.PI * (3 - Math.sqrt(5)), wander: 0.25, step: 0.0014, stemRadius: 0, dryShare: 0, cup: 0 },
  tower: { length: 0.075, width: 0.55, thick: 0.13, point: 0.55, budTilt: 0.15, openTilt: 1.05, budCurl: 0.9, openCurl: 0.2, turn: Math.PI / 2, wander: 0.12, step: 0.0085, stemRadius: 0.0065, dryShare: 0.22, cup: 0.2 },
};

export const ROSETTE = {
  /** Progress over which all leaves appear; the rest is the last leaves maturing. */
  appear: 0.84,
  /** Progress a leaf takes from bud to fully open. */
  mature: 0.34,
};

export interface RosetteLeaf {
  /** 0 the oldest (outermost or lowest). */
  rank: number;
  azimuth: number;
  tilt: number;
  /** Current length, width and thickness (world units). */
  length: number;
  width: number;
  thickness: number;
  /** Total bend (radians) along the leaf, upward. */
  curl: number;
  /** Where it joins the stem: height, distance out from the stem's centre line, and the stem's offset there. */
  y: number;
  r: number;
  cx: number;
  cz: number;
  /** 0 bud .. 1 fully open; 0 fresh .. 1 dry. */
  open: number;
  dry: number;
  /** Per-leaf variety: shade, sideways bend (-1..1), twist (radians), a phase for movement. */
  tint: number;
  asym: number;
  twist: number;
  phase: number;
  /** Tip shape (0 round .. 1 sharp), cupping across, edge wave. */
  point: number;
  cup: number;
  wave: number;
}

export interface SucculentStem {
  /** Height of the stem's top, its radius, and its bend (the offset at height y is bend * y^2). */
  height: number;
  radius: number;
  bendX: number;
  bendZ: number;
}

const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const ease = (x: number): number => 1 - (1 - clamp01(x)) ** 2;
const smooth = (x: number): number => {
  const c = clamp01(x);
  return c * c * (3 - 2 * c);
};

/** When leaf `rank` (of `n`) appears at the centre. */
export function leafBirth(rank: number, n: number): number {
  return (rank / n) * ROSETTE.appear;
}

/** The stem under the leaves at a progress: it lengthens with every leaf and bends a little (by the seed). */
export function succulentStem(s: RosetteSettings, seed: number, progress: number): SucculentStem {
  const f = FORM_SHAPES[s.form] ?? FORM_SHAPES.rosette;
  const n = Math.max(4, Math.round(s.leaves));
  const r = mulberry32(seed * 31 + 5);
  const born = Math.min(n, Math.floor((progress / ROSETTE.appear) * n + 1e-9));
  const height = (s.form === 'tower' ? Math.floor(Math.max(0, born - 1) / 2) : born) * f.step * (0.6 + 0.4 * s.length);
  const a = r() * Math.PI * 2;
  const bend = s.form === 'tower' ? 1.2 + r() * 1.6 : 0.4;
  return { height, radius: f.stemRadius * (0.5 + 0.5 * smooth(progress * 1.5)), bendX: Math.cos(a) * bend, bendZ: Math.sin(a) * bend };
}

/** The plant at a progress (0..1): every leaf that has appeared, oldest first. */
export function rosetteAt(s: RosetteSettings, seed: number, progress: number): RosetteLeaf[] {
  const f = FORM_SHAPES[s.form] ?? FORM_SHAPES.rosette;
  const tower = s.form === 'tower';
  const n = Math.max(4, Math.round(s.leaves));
  const stem = succulentStem(s, seed, 1);
  // The whole plant is a little lopsided: one side's leaves lean further than the other's.
  const whole = mulberry32(seed * 53 + 11);
  const lopAz = whole() * Math.PI * 2;
  const lop = 0.06 + whole() * 0.08;
  const dryCount = Math.max(1, Math.round(n * f.dryShare));
  const out: RosetteLeaf[] = [];
  for (let i = 0; i < n; i++) {
    const birth = leafBirth(i, n);
    if (progress <= birth) break;
    const r = mulberry32(seed * 977 + i * 131 + 7);
    const age = clamp01((progress - birth) / ROSETTE.mature);
    // Lengthens as it opens (a small bud at the heart), widens a little behind; uncurls and leans out.
    const grow = smooth(age * 0.95) * 0.7 + ease(age) * 0.3;
    const widen = ease(age * 0.95);
    const open = smooth(age * 1.1);
    // Size: later leaves bigger; each leaf a little longer or shorter, wider or narrower.
    const order = tower ? Math.floor(i / 2) / Math.max(1, n / 2) : i / n;
    // Now and then a leaf stays small and keeps closer to upright (squeezed by its neighbours; owner 2026-12-11).
    const shy = r() < 0.12 ? 1 : 0;
    const full = f.length * s.length * (0.45 + 0.55 * smooth(order / 0.55)) * (0.82 + r() * 0.36) * (1 - shy * 0.22);
    const length = full * (0.14 + 0.86 * grow);
    const width = full * f.width * (0.35 + 0.65 * widen) * (0.85 + r() * 0.3);
    const thickness = full * f.thick * s.plumpness * (0.7 + 0.3 * widen) * (0.85 + r() * 0.3);
    // Turn: the golden angle (or quarter turns in pairs for the tower), wandering a little.
    const azimuth = tower ? Math.floor(i / 2) * f.turn + (i % 2) * Math.PI + (r() - 0.5) * f.wander : i * f.turn + (r() - 0.5) * f.wander;
    // Lean: the oldest furthest (not for the tower, whose pairs all lean alike); lopsided; varied.
    const outer = tower ? 1 : 1 - order * 0.55;
    const lopsided = 1 + lop * Math.cos(azimuth - lopAz);
    const tiltMax = Math.min(1.58, f.openTilt * s.openness * outer * lopsided + (r() - 0.5) * 0.2);
    // Long outer leaves sag a little under their own weight.
    const tilt = f.budTilt + (tiltMax * (1 - shy * 0.2) - f.budTilt) * open + (tower ? 0 : 0.08 * open * smooth(full / (f.length * s.length)) * (1 - order));
    const curl = (f.budCurl + (f.openCurl - f.budCurl) * open) * (0.75 + r() * 0.5);
    // The oldest dry at the end of the plant's life (the tower's lowest pairs, sooner): they sag, shrink, brown.
    let dry = 0;
    if (i < dryCount) dry = clamp01((progress - (tower ? 0.7 : 0.88) - (i / dryCount) * 0.08) / 0.12);
    const y = tower ? Math.floor(i / 2) * f.step * (0.6 + 0.4 * s.length) : i * f.step * (0.6 + 0.4 * s.length);
    out.push({
      rank: i,
      azimuth,
      tilt: tilt + dry * (tower ? 0.35 : 0.12),
      length: length * (1 - dry * 0.15),
      width: width * (1 - dry * 0.2),
      thickness: thickness * (1 - dry * 0.6),
      curl: curl * (1 - dry * 0.7),
      y,
      r: tower ? stem.radius * 0.8 : 0.004 * (1 - i / n),
      cx: tower ? stem.bendX * y * y : 0,
      cz: tower ? stem.bendZ * y * y : 0,
      open,
      dry,
      tint: r(),
      asym: (r() - 0.5) * 2,
      twist: (r() - 0.5) * 0.45,
      phase: r() * Math.PI * 2,
      point: clamp01(f.point + (r() - 0.5) * 0.3),
      cup: f.cup * (0.6 + r() * 0.8) * (0.6 + 0.4 * (1 - open)),
      wave: r() * r(),
    });
  }
  return out;
}

/** A saved plant's settings, cleaned: anything missing or out of range becomes the default. */
export function cleanRosette(raw: unknown): RosetteSettings {
  const o = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const num = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
  const d = ROSETTE_DEFAULTS;
  return {
    form: SUCCULENT_FORMS.includes(o.form as SucculentForm) ? (o.form as SucculentForm) : d.form,
    leaves: Math.round(num(o.leaves, 14, 60, d.leaves)),
    openness: num(o.openness, 0.5, 1.5, d.openness),
    length: num(o.length, 0.6, 1.5, d.length),
    plumpness: num(o.plumpness, 0.6, 1.6, d.plumpness),
    blush: num(o.blush, 0, 1, d.blush),
  };
}

// --- Motion (proposal): settling after growth and leaning towards the light --------------------------------

/** A leaf's shown lean and bend, and how fast they are moving: they spring towards the rules' values. */
export interface LeafMotion {
  tilt: number;
  curl: number;
  vTilt: number;
  vCurl: number;
}

export const MOTION = {
  /** Spring stiffness and damping: a soft settle with a small overshoot (about one wobble, under a second). */
  stiffness: 34,
  damping: 7.5,
  /** Seconds the whole plant takes to lean most of the way towards the light after it moves. */
  lightTime: 14,
  /** Largest lean towards the light (radians). */
  lightLean: 0.09,
};

/** One step of a leaf's spring towards where the rules put it (a new leaf starts where it is). */
export function settle(m: LeafMotion | undefined, target: RosetteLeaf, dt: number): LeafMotion {
  if (!m) return { tilt: target.tilt, curl: target.curl, vTilt: 0, vCurl: 0 };
  const h = Math.min(dt, 1 / 30);
  const steps = Math.max(1, Math.ceil(dt / h));
  let { tilt, curl, vTilt, vCurl } = m;
  for (let i = 0; i < steps; i++) {
    const s = dt / steps;
    vTilt += ((target.tilt - tilt) * MOTION.stiffness - vTilt * MOTION.damping) * s;
    vCurl += ((target.curl - curl) * MOTION.stiffness - vCurl * MOTION.damping) * s;
    tilt += vTilt * s;
    curl += vCurl * s;
  }
  return { tilt, curl, vTilt, vCurl };
}

/** The plant's lean (a vector in its own ground plane) eased towards the light's direction, over `lightTime`. */
export function leanTowards(lean: readonly [number, number], lightX: number, lightZ: number, dt: number): [number, number] {
  const l = Math.hypot(lightX, lightZ) || 1;
  const tx = (lightX / l) * MOTION.lightLean;
  const tz = (lightZ / l) * MOTION.lightLean;
  const k = 1 - Math.exp((-dt * 2.3) / MOTION.lightTime);
  return [lean[0] + (tx - lean[0]) * k, lean[1] + (tz - lean[1]) * k];
}
