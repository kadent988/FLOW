/**
 * Procedural designs for ORIGIN's cells, the way FishDesign.ts makes HUNT's fish: a seed decides a
 * species (colours, how it is built inside, how its liquid moves), and each individual varies a little.
 *
 * Cells are blobs of liquid, not fixed shapes. The outline is a sum of slow waves around the rim
 * whose sizes rise and fall and whose positions drift, so a cell keeps changing shape the whole time
 * it is alive and no two moments look the same. The inside lags behind the skin, so it sloshes.
 *
 * Pure: no DOM, testable in Node. Drawing lives in src/stages/origin/PaintedOrigin.ts.
 */
import type { Pt } from './FishDesign.js';
import { PAINT, desaturate, mix, type PaintName, type Rgb } from './Palette.js';
import { Rng, mixSeed, noise1 } from './Random.js';

/** 'mutant': ORIGIN's carriers and the duplicates born with their mutation (any colours, one species per mutation seed). */
export type CellRole = 'player' | 'prey' | 'hunter' | 'food' | 'mutant';

/** One wave around the rim: `freq` bulges, rolling round at `speed`, its size breathing at `breath`. */
export interface Lobe {
  freq: number;
  amp: number;
  phase: number;
  /** Radians per second the bulges travel round the rim. */
  speed: number;
  /** How quickly the bulge's size rises and falls (noise cycles per second). */
  breath: number;
}

/**
 * A pseudopod: a bulge that pushes out of the rim, slides round it and pulls back in, like an amoeba
 * reaching. It is out about half the time.
 */
export interface Pod {
  /** Where it starts (radians) and how fast it slides round the rim. */
  at: number;
  drift: number;
  /** Angular width of the bulge (radians) and how far it reaches at most (fraction of the radius). */
  width: number;
  amp: number;
  /** How quickly it pushes out and pulls back (noise cycles per second). */
  breath: number;
}

export interface Spot {
  /** Polar position inside the body (angle, fraction of the radius) and size (fraction of the radius). */
  a: number;
  d: number;
  s: number;
}

export interface CellDesign {
  role: CellRole;
  seed: number;
  /** Skin, body (inside the skin), nucleus and its heart, small granules, two kinds of parts, ribbon folds. */
  skin: Rgb;
  body: Rgb;
  nucleus: Rgb;
  heart: Rgb;
  granule: Rgb;
  partA: Rgb;
  partB: Rgb;
  fold: Rgb;
  /** Marks painted on the body, and their colour. */
  spots: Spot[];
  spotColour: Rgb;
  /** The liquid: waves around the rim, and how much the inside lags behind the skin (seconds). */
  lobes: Lobe[];
  pods: Pod[];
  slosh: number;
  /** Skin thickness (fraction of the radius) and how far the body is out of register with it. */
  skinWidth: number;
  offset: number;
  /** Nucleus size (fraction of the radius) and its own wobble. */
  nucleusSize: number;
  nucleusLobes: Lobe[];
  /** How many parts of each kind at the top level (fewer below). */
  parts: number;
  granules: number;
  /** Hunters: spikes on the rim. */
  spikes: number;
  spikeLength: number;
}

const P = (n: PaintName): Rgb => [...PAINT[n]] as Rgb;

/** Colour families per role, chosen so cells read against ORIGIN's blue pours. */
const SKINS: Record<CellRole, PaintName[]> = {
  player: ['cream', 'white', 'lemon', 'pink'],
  prey: ['pink', 'cream', 'lemon', 'orange'],
  hunter: ['ink', 'plum', 'slate'],
  food: ['yellow', 'orange', 'lemon', 'vermilion'],
  mutant: ['cream', 'white', 'lemon', 'pink', 'sky', 'orange', 'yellow', 'leaf'],
};
const BODIES: Record<CellRole, PaintName[]> = {
  player: ['turquoise', 'green', 'leaf', 'teal', 'lemon'],
  prey: ['pink', 'rose', 'orange', 'yellow', 'vermilion', 'lemon'],
  hunter: ['plum', 'ink', 'slate', 'moss', 'teal'],
  food: ['yellow', 'orange', 'lemon'],
  mutant: ['vermilion', 'orange', 'yellow', 'pink', 'rose', 'sky', 'cobalt', 'plum', 'leaf', 'green', 'lemon', 'red'],
};

/** Colours far enough apart to read as two paints (sum of channel differences). */
function apart(a: Rgb, b: Rgb): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
}

/** Pick a colour from `names` that differs from every colour in `from` (tries a few times). */
function pickApart(r: Rng, names: PaintName[], from: Rgb[]): Rgb {
  let c = P(r.pick(names));
  for (let k = 0; k < 8 && from.some((f) => apart(c, f) < 110); k++) c = P(r.pick(names));
  return c;
}

function lobes(r: Rng, count: number, total: number): Lobe[] {
  // Mostly broad waves (2-3 bulges): a blob of liquid, not a gear.
  const freqs = [2, 2, 2, 3, 3, 4];
  const out: Lobe[] = [];
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const w = r.range(0.4, 1);
    sum += w;
    out.push({
      // One slow wave of a single bulge makes the mass drip to one side now and then.
      freq: i === 0 ? r.pick([1, 2]) : (r.pick(freqs.slice(1)) as number),
      amp: w,
      phase: r.float() * Math.PI * 2,
      speed: r.range(0.15, 0.9) * (r.chance(0.5) ? 1 : -1),
      breath: r.range(0.12, 0.45),
    });
  }
  for (const l of out) l.amp = (l.amp / sum) * total * (l.freq >= 5 ? 0.45 : 1);
  return out;
}

function pods(r: Rng, count: number, reach: number): Pod[] {
  const out: Pod[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      at: r.float() * Math.PI * 2,
      drift: r.range(0.1, 0.5) * (r.chance(0.5) ? 1 : -1),
      width: r.range(0.35, 0.75),
      amp: reach * r.range(0.6, 1),
      breath: r.range(0.1, 0.3),
    });
  }
  return out;
}

/** A species of cell from a seed. */
export function designCell(seed: number, role: CellRole): CellDesign {
  const r = new Rng(mixSeed(seed, 5501, role.length));
  const skin = P(r.pick(SKINS[role]));
  // Each layer must differ from the one under it, or the cell reads as one flat blob.
  const body = pickApart(r, BODIES[role], [skin]);
  const brights: PaintName[] = ['orange', 'vermilion', 'yellow', 'lemon', 'pink', 'rose', 'sky', 'cream', 'leaf'];
  const spotCount = role === 'food' ? 0 : r.int(0, role === 'player' ? 3 : 5);
  const spots: Spot[] = [];
  for (let i = 0; i < spotCount; i++) spots.push({ a: r.float() * Math.PI * 2, d: r.range(0.35, 0.7), s: r.range(0.06, 0.16) });
  // How much the rim swells and pinches (owner: way more blobby).
  const liquid = role === 'food' ? r.range(0.4, 0.55) : role === 'hunter' ? r.range(0.4, 0.55) : r.range(0.55, 0.75);
  const nucleus = pickApart(r, role === 'hunter' ? ['ink', 'navy', 'plum'] : ['plum', 'cobalt', 'slate', 'rose', 'navy'], role === 'hunter' ? [] : [body]);
  return {
    role,
    seed,
    skin,
    body,
    nucleus,
    // Prey show their heart straight on the body (a yolk); the player's sits in the nucleus.
    heart: pickApart(r, role === 'hunter' ? ['vermilion', 'red', 'orange'] : ['pink', 'cobalt', 'sky', 'yellow', 'rose', 'vermilion', 'cream'], role === 'prey' ? [body, skin] : [nucleus]),
    granule: P(r.pick(['lemon', 'cream', 'yellow', 'white'])),
    partA: P(r.pick(role === 'hunter' ? ['vermilion', 'red', 'rose'] : brights)),
    partB: P(r.pick(['sky', 'cream', 'lemon', 'pink', 'leaf'])),
    fold: P(r.pick(['cobalt', 'plum', 'rose', 'teal', 'navy'])),
    spots,
    spotColour: P(r.pick(role === 'hunter' ? ['vermilion', 'rose', 'orange'] : brights)),
    lobes: lobes(r, r.int(3, 5), liquid),
    pods: pods(r, role === 'food' ? r.int(0, 1) : role === 'hunter' ? r.int(0, 2) : r.int(1, 3), role === 'food' ? 0.3 : 0.5),
    slosh: r.range(0.15, 0.45),
    skinWidth: role === 'hunter' ? r.range(0.1, 0.16) : r.range(0.14, 0.28),
    offset: r.range(0.02, 0.07),
    nucleusSize: role === 'food' ? 0 : r.range(0.24, 0.36),
    nucleusLobes: lobes(r, 3, r.range(0.12, 0.22)),
    parts: role === 'food' ? 0 : r.int(3, 7),
    granules: role === 'food' ? 0 : r.int(3, 8),
    spikes: role === 'hunter' ? r.int(7, 16) : 0,
    spikeLength: role === 'hunter' ? r.range(0.18, 0.4) : 0,
  };
}

/**
 * The toxic version of any cell design (owner: a toxic version of the cell's own model): the same
 * make and liquid, but its paints turn murky moss-green and grey, it gets dark blotches, and its rim
 * goes ragged. Infected duplicates and toxic cells are drawn with this.
 */
export function toxicCell(d: CellDesign): CellDesign {
  const moss = P('moss');
  const ink = P('ink');
  const sick = (c: Rgb, k = 0.5): Rgb => desaturate(mix(c, moss, k), 0.45);
  const r = new Rng(mixSeed(d.seed, 911));
  const blotches: Spot[] = d.spots.map((s) => ({ ...s, s: s.s * 1.3 }));
  for (let i = blotches.length; i < 5; i++) blotches.push({ a: r.float() * Math.PI * 2, d: r.range(0.3, 0.7), s: r.range(0.08, 0.16) });
  return {
    ...d,
    skin: sick(mix(d.skin, ink, 0.2), 0.55),
    body: sick(d.body, 0.55),
    nucleus: mix(sick(d.nucleus, 0.3), ink, 0.35),
    heart: mix(P('lemon'), moss, 0.55),
    granule: sick(d.granule, 0.6),
    partA: sick(d.partA, 0.5),
    partB: sick(d.partB, 0.5),
    fold: sick(d.fold, 0.5),
    spots: blotches,
    spotColour: mix(ink, P('plum'), 0.35),
    // A ragged rim: an extra fine wave on top of its own.
    lobes: [...d.lobes, { freq: 7, amp: 0.05, phase: r.float() * 6.28, speed: 1.6, breath: 1.1 }],
  };
}

/** The gameplay update 2 enemies (owner 2026-12-09: each its own look, in the painted-liquid style). Built on an existing individual's make. */
export type CreatureKind = 'spitter' | 'mimic' | 'thief';
export function creatureCell(d: CellDesign, kind: CreatureKind): CellDesign {
  const r = new Rng(mixSeed(d.seed, kind === 'spitter' ? 301 : kind === 'mimic' ? 302 : 303));
  const spots = (n: number, lo: number, hi: number): Spot[] => Array.from({ length: n }, () => ({ a: r.float() * Math.PI * 2, d: r.range(0.25, 0.75), s: r.range(lo, hi) }));
  if (kind === 'spitter') {
    // A toxic cell (d is one) with a swollen, bright venom sac and a sharper, acid tint to its body.
    return {
      ...d, body: mix(d.body, P('leaf'), 0.3), nucleus: mix(P('lemon'), P('leaf'), 0.45), heart: mix(P('white'), P('lemon'), 0.4),
      granule: mix(d.granule, P('lemon'), 0.4), skin: mix(d.skin, P('plum'), 0.25), nucleusSize: 0.4, spikes: 0,
      lobes: [...d.lobes, { freq: 5, amp: 0.04, phase: r.float() * 6.28, speed: 2.2, breath: 1.6 }],
    };
  }
  if (kind === 'mimic') {
    // Black and yellow (owner 2026-12-09): food's yellow under a tar-black skin, with big black blotches.
    return {
      ...d, skin: P('ink'), body: P('yellow'), nucleus: P('ink'), heart: P('yellow'),
      granule: P('ink'), partA: P('ink'), partB: P('yellow'), fold: mix(P('yellow'), P('ink'), 0.6),
      spots: spots(10, 0.14, 0.24), spotColour: P('ink'), skinWidth: Math.max(d.skinWidth, 0.2), nucleusSize: 0.3, spikes: 0,
    };
  }
  // Thief: black, with a faint sheen and two pale eyes for a heart.
  return {
    ...d, skin: mix(P('ink'), P('red'), 0.35), body: P('ink'), nucleus: mix(P('ink'), P('red'), 0.3), heart: P('red'),
    granule: P('red'), partA: P('red'), partB: P('vermilion'), fold: mix(P('ink'), P('red'), 0.5),
    spots: spots(4, 0.06, 0.1), spotColour: P('red'), skinWidth: Math.max(d.skinWidth, 0.14), nucleusSize: 0.26, spikes: 0,
  };
}

/** One individual of a species: the same make, slightly shifted colours, its own moment in the liquid. */
export function cellIndividual(d: CellDesign, seed: number): CellDesign {
  const r = new Rng(mixSeed(d.seed, seed, 77));
  const shade = (c: Rgb): Rgb => mix(c, r.chance(0.5) ? P('white') : P('ink'), Math.abs(r.wobble()) * 0.12);
  return {
    ...d,
    skin: shade(d.skin),
    body: shade(d.body),
    spotColour: shade(d.spotColour),
    spots: d.spots.map((s) => ({ a: s.a + r.wobble() * 0.6, d: s.d, s: s.s * r.range(0.8, 1.2) })),
    lobes: d.lobes.map((l) => ({ ...l, phase: r.float() * Math.PI * 2, amp: l.amp * r.range(0.8, 1.2), speed: l.speed * r.range(0.8, 1.25) })),
    pods: d.pods.map((p) => ({ ...p, at: r.float() * Math.PI * 2, amp: p.amp * r.range(0.8, 1.2) })),
    nucleusLobes: d.nucleusLobes.map((l) => ({ ...l, phase: r.float() * Math.PI * 2 })),
    spikes: d.spikes > 0 ? Math.max(5, d.spikes + r.int(-2, 2)) : 0,
  };
}

/**
 * How far the rim reaches at angle `a` (local, relative to the cell's heading) at time `t`, as a
 * fraction of the radius. Each wave's size rises and falls on its own, so the shape never settles.
 */
export function rimAt(lobesIn: readonly Lobe[], seed: number, a: number, t: number, podsIn: readonly Pod[] = []): number {
  return rimFrom(lobeState(lobesIn, seed, t), lobesIn, a, podState(podsIn, seed, t));
}

/** Each pod's centre angle, reach right now and width (it is out only while its noise is high). */
function podState(podsIn: readonly Pod[], seed: number, t: number): Float64Array {
  const out = new Float64Array(podsIn.length * 3);
  for (let i = 0; i < podsIn.length; i++) {
    const p = podsIn[i] as Pod;
    out[i * 3] = p.at + p.drift * t + noise1(mixSeed(seed, i, 71), t * 0.15) * 1.2;
    out[i * 3 + 1] = p.amp * Math.min(1, Math.max(0, noise1(mixSeed(seed, i, 73), t * p.breath) * 1.6 - 0.15));
    out[i * 3 + 2] = p.width;
  }
  return out;
}

/** Each wave's size and offset at time t: they do not depend on the angle, so an outline works them out once. */
function lobeState(lobesIn: readonly Lobe[], seed: number, t: number): Float64Array {
  const out = new Float64Array(lobesIn.length * 2);
  for (let i = 0; i < lobesIn.length; i++) {
    const l = lobesIn[i] as Lobe;
    out[i * 2] = l.amp * (0.45 + 0.55 * (0.5 + 0.5 * noise1(mixSeed(seed, i, 31), t * l.breath)));
    out[i * 2 + 1] = l.phase + l.speed * t + noise1(mixSeed(seed, i, 47), t * l.breath * 0.7) * 1.5;
  }
  return out;
}

function rimFrom(state: Float64Array, lobesIn: readonly Lobe[], a: number, pods?: Float64Array): number {
  let v = 1;
  for (let i = 0; i < lobesIn.length; i++) v += (state[i * 2] as number) * Math.sin((lobesIn[i] as Lobe).freq * a + (state[i * 2 + 1] as number));
  if (pods) {
    for (let i = 0; i < pods.length; i += 3) {
      const reach = pods[i + 1] as number;
      if (reach <= 0) continue;
      // Shortest angle to the pod's centre, then a rounded bump.
      let da = (a - (pods[i] as number)) % (Math.PI * 2);
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      const x = da / (pods[i + 2] as number);
      v += reach * Math.exp(-x * x);
    }
  }
  // Deep pinches flatten out softly instead of cutting into the middle.
  if (v < 0.6) v = 0.6 - (0.6 - v) * 0.35;
  return Math.max(0.42, v);
}

/** How far the rim reaches all the way round at time `t` (fractions of the radius), into `out` (evenly spaced angles). */
export function rimProfile(d: CellDesign, t: number, out: Float32Array): void {
  const state = lobeState(d.lobes, d.seed, t);
  const podsNow = d.pods.length > 0 ? podState(d.pods, d.seed, t) : undefined;
  for (let i = 0; i < out.length; i++) out[i] = rimFrom(state, d.lobes, (i / out.length) * Math.PI * 2, podsNow);
}

export interface OutlineOptions {
  x: number;
  y: number;
  /** Radius in pixels. */
  r: number;
  heading: number;
  /** 0..1: how much the cell is drawn out along its heading by speed. */
  stretch: number;
  /** Extra scale (1 = the skin; smaller for the body inside it). */
  k?: number;
  /** Time; the body uses a slightly earlier time than the skin, so it lags. */
  t: number;
  points?: number;
  /** Extra liquid wobble (hungry cells shiver). */
  shiver?: number;
}

/** The outline of a cell at a moment, in pixels: closed, smooth-able by the painter's smoothPath. */
export function cellOutline(d: CellDesign, lobesIn: readonly Lobe[], o: OutlineOptions): Pt[] {
  const n = o.points ?? 22;
  const stretch = 1 + 0.5 * o.stretch;
  const squeeze = 1 / Math.sqrt(stretch);
  const cos = Math.cos(o.heading);
  const sin = Math.sin(o.heading);
  const k = o.k ?? 1;
  const out: Pt[] = [];
  const state = lobeState(lobesIn, d.seed, o.t);
  // Pods belong to the cell's own rim, not to the nucleus (which passes its own lobes).
  const podsNow = lobesIn === d.lobes && d.pods.length > 0 ? podState(d.pods, d.seed, o.t) : undefined;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    let w = k * rimFrom(state, lobesIn, a, podsNow);
    if (o.shiver) w += o.shiver * Math.sin(o.t * 13 + a * 5);
    // Moving: the back swells a little and the front narrows, like a drop being pulled along.
    w *= 1 - 0.12 * o.stretch * Math.cos(a);
    const lx = Math.cos(a) * o.r * w * stretch;
    const ly = Math.sin(a) * o.r * w * squeeze;
    out.push({ x: o.x + lx * cos - ly * sin, y: o.y + lx * sin + ly * cos });
  }
  return out;
}

/** A small liquid blob (a part inside a cell, a drop of food): an irregular oval whose edge keeps moving. */
export function liquidBlob(cx: number, cy: number, rx: number, ry: number, seed: number, t: number, rough = 0.25, n = 8, angle = 0): Pt[] {
  const out: Pt[] = [];
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + rough * noise1(seed, i * 0.9 + t * 0.6);
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    out.push({ x: cx + x * ca - y * sa, y: cy + x * sa + y * ca });
  }
  return out;
}

/** Where a part drifts inside the cell at time t: polar (angle, fraction of the radius), never out of the body. */
export function drift(seed: number, i: number, t: number, near: number, far: number): { a: number; d: number } {
  const s = mixSeed(seed, i, 909);
  const a = hashAngle(s) + t * (0.12 + 0.1 * ((s >>> 8) % 5) / 5) * (s % 2 ? 1 : -1) + noise1(s, t * 0.2) * 0.8;
  const d = near + (far - near) * (0.5 + 0.5 * noise1(s + 1, t * 0.25));
  return { a, d };
}

function hashAngle(s: number): number {
  return ((s >>> 0) / 4294967296) * Math.PI * 2;
}

/** Seeds for the background pours: colour family and how they are poured. */
export interface PourDesign {
  seed: number;
  base: Rgb;
  colours: Rgb[];
  nearColours: Rgb[];
  lace: Rgb[];
  count: number;
  width: [number, number];
  laceChance: number;
}

/** The background's design: always blues (the second reference), but which blues and how they pour varies. */
export function designPour(seed: number): PourDesign {
  const r = new Rng(mixSeed(seed, 6100));
  const families: { base: Rgb; colours: Rgb[] }[] = [
    { base: [12, 24, 78], colours: [P('cobalt'), [34, 52, 188], [18, 34, 120], P('navy'), [24, 64, 160], P('slate')] },
    { base: [10, 30, 64], colours: [[22, 86, 160], [14, 60, 120], P('teal'), P('navy'), [40, 110, 180], P('slate')] },
    { base: [20, 20, 70], colours: [[60, 50, 170], [34, 40, 140], P('cobalt'), [70, 40, 120], P('navy'), P('slate')] },
    { base: [8, 22, 58], colours: [P('cobalt'), [30, 70, 190], P('navy'), [60, 120, 210], [20, 44, 110]] },
  ];
  const f = r.pick(families);
  return {
    seed,
    base: f.base,
    colours: f.colours,
    nearColours: [...f.colours.slice(0, 3), P('sky'), [120, 170, 246]],
    lace: r.pick([[P('white'), [120, 170, 246] as Rgb, P('navy')], [P('sky'), P('navy')], [P('cream'), P('slate')]]),
    count: r.int(70, 110),
    width: [r.range(22, 36), r.range(80, 130)],
    laceChance: r.range(0.15, 0.45),
  };
}

/** A blank cell (ORIGIN's opening): the same make, all in pale whites, no marks. */
export function blankCell(d: CellDesign): CellDesign {
  const white = P('white');
  const pale = (c: Rgb, k: number): Rgb => desaturate(mix(c, white, k), 0.9);
  return {
    ...d,
    skin: pale(d.skin, 0.85),
    body: pale(d.body, 0.9),
    nucleus: pale(d.nucleus, 0.6),
    heart: pale(d.heart, 0.75),
    granule: pale(d.granule, 0.8),
    partA: pale(d.partA, 0.85),
    partB: pale(d.partB, 0.85),
    fold: pale(d.fold, 0.85),
    spots: [],
    spotColour: pale(d.spotColour, 0.9),
  };
}

/** Colours part way from `a` to `b` (0 = a, 1 = b); the shape is b's. */
export function mixDesign(a: CellDesign, b: CellDesign, t: number): CellDesign {
  if (t >= 1) return b;
  const m = (x: Rgb, y: Rgb): Rgb => mix(x, y, t);
  return {
    ...b,
    skin: m(a.skin, b.skin),
    body: m(a.body, b.body),
    nucleus: m(a.nucleus, b.nucleus),
    heart: m(a.heart, b.heart),
    granule: m(a.granule, b.granule),
    partA: m(a.partA, b.partA),
    partB: m(a.partB, b.partB),
    fold: m(a.fold, b.fold),
    spots: t < 0.5 ? a.spots : b.spots,
    spotColour: m(a.spotColour, b.spotColour),
  };
}

