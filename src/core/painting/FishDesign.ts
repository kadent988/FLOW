/**
 * Fish designs for the painter. Pure data and geometry, no drawing, so it can be tested.
 *
 * Hybrid generation: a SPECIES is made from one seed (shape, palette, pattern); each INDIVIDUAL of
 * the species varies it slightly with its own seed, like a real school. Locking a species = keeping
 * its seed.
 *
 * Geometry is in "fish units": x runs from 0 (tail tip) to 1 (snout), y is a fraction of the length
 * with negative = the fish's back.
 */
import { PAINT, BRIGHTS, DARKS, mix, type PaintName, type Rgb } from './Palette.js';
import { Rng, mixSeed, noise1 } from './Random.js';

export type FishRole = 'player' | 'prey' | 'predator';
export type TailShape = 'fork' | 'fan' | 'lunate' | 'round';
export type PatternKind = 'none' | 'split' | 'stripes' | 'chevrons' | 'dots' | 'blotches' | 'band';

export interface Pt {
  x: number;
  y: number;
}

export interface FishDesign {
  role: FishRole;
  /** The species seed. */
  seed: number;
  /** Seed for the small, per-individual things: wobble of edges, where stripes/dots land. */
  detailSeed: number;
  /** Full body height at its deepest, as a fraction of the length. */
  depth: number;
  /** Where the body is deepest (0 tail .. 1 snout). */
  peak: number;
  /** 0 = blunt, rounded head; 1 = sharp snout. */
  snout: number;
  /** How much deeper the back is than the belly (1 = symmetric). */
  backBias: number;
  /** Tail stalk height. */
  stalk: number;
  tail: TailShape;
  /** How much of the length the tail fin takes. */
  tailLen: number;
  /** Tail fin height (half). */
  tailSpan: number;
  /** Dorsal fin: start and end along the back, height. */
  dorsal: [number, number, number];
  /** Fin under the belly near the tail (anal fin). */
  anal: [number, number, number];
  pectoral: number;
  /** How hand-made (irregular) the edges are. */
  wobble: number;
  base: Rgb;
  second: Rgb;
  accent: Rgb;
  fin: Rgb;
  pattern: PatternKind;
  patternCount: number;
  /** Size of the eye as a fraction of the length. */
  eye: number;
  /** Visible brush strokes inside the body, 0..1. */
  strokes: number;
}

const TAILS: readonly TailShape[] = ['fork', 'fan', 'lunate', 'round'];
const PATTERNS: readonly PatternKind[] = ['none', 'split', 'stripes', 'chevrons', 'dots', 'blotches', 'band'];

function paint(name: PaintName): Rgb {
  return [...PAINT[name]] as Rgb;
}

/** Make a species design from a seed. The role sets the range of shapes and colours. */
export function designSpecies(seed: number, role: FishRole): FishDesign {
  const r = new Rng(mixSeed(seed, role === 'player' ? 11 : role === 'prey' ? 22 : 33));
  const predator = role === 'predator';
  const baseName = predator ? r.pick(DARKS) : r.pick(BRIGHTS);
  let secondName = r.pick(BRIGHTS);
  while (secondName === baseName) secondName = r.pick(BRIGHTS);
  const accentName = predator ? r.pick<PaintName>(['red', 'vermilion', 'cream', 'yellow']) : r.pick(BRIGHTS);
  const finName = r.chance(0.5) ? secondName : r.pick(BRIGHTS);
  const depth = predator ? r.range(0.13, 0.2) : role === 'prey' ? r.range(0.22, 0.4) : r.range(0.2, 0.3);
  const tail: TailShape = predator ? r.pick<TailShape>(['lunate', 'fork']) : r.pick(TAILS);
  const tailLen = r.range(0.16, 0.24);
  return {
    role,
    seed,
    detailSeed: mixSeed(seed, 7),
    depth,
    peak: r.range(0.5, 0.7),
    snout: predator ? r.range(0.75, 1) : r.range(0, 0.6),
    backBias: r.range(1, 1.25),
    stalk: depth * r.range(0.22, 0.38),
    tail,
    tailLen,
    tailSpan: r.range(0.11, 0.18) * (predator ? 1.2 : 1),
    dorsal: predator
      ? [r.range(0.45, 0.55), r.range(0.6, 0.68), r.range(0.1, 0.16)]
      : [r.range(0.3, 0.45), r.range(0.55, 0.75), r.range(0.05, 0.12)],
    anal: [r.range(0.28, 0.34), r.range(0.4, 0.5), r.range(0.03, 0.08)],
    pectoral: r.range(0.06, 0.1),
    wobble: r.range(0.015, 0.045),
    base: paint(baseName),
    second: paint(secondName),
    accent: paint(accentName),
    fin: paint(finName),
    pattern: predator ? r.pick<PatternKind>(['none', 'band', 'blotches', 'split']) : r.pick(PATTERNS),
    patternCount: r.int(3, 7),
    eye: r.range(0.025, 0.04),
    strokes: r.range(0.3, 1),
  };
}

/**
 * One individual of a species: the same design, varied a little. `amount` 1 = normal variation
 * (about 5–10 % on shapes and a slight colour shift); 0 = identical to the species.
 */
export function individual(d: FishDesign, seed: number, amount = 1): FishDesign {
  const r = new Rng(mixSeed(d.seed, seed, 99));
  const v = (x: number, frac: number): number => x * (1 + r.wobble() * frac * amount);
  const shift = (c: Rgb): Rgb => {
    const toward = r.chance(0.5) ? ([255, 255, 255] as Rgb) : ([0, 0, 0] as Rgb);
    return mix(c, toward, Math.abs(r.wobble()) * 0.12 * amount);
  };
  return {
    ...d,
    detailSeed: amount === 0 ? d.detailSeed : mixSeed(d.detailSeed, seed),
    depth: v(d.depth, 0.08),
    peak: Math.min(0.75, Math.max(0.45, d.peak + r.wobble() * 0.03 * amount)),
    stalk: v(d.stalk, 0.08),
    tailSpan: v(d.tailSpan, 0.1),
    dorsal: [d.dorsal[0], d.dorsal[1], v(d.dorsal[2], 0.15)],
    anal: [d.anal[0], d.anal[1], v(d.anal[2], 0.15)],
    base: shift(d.base),
    second: shift(d.second),
    patternCount: Math.max(2, d.patternCount + (amount > 0 && r.chance(0.3) ? (r.chance(0.5) ? 1 : -1) : 0)),
  };
}

/** Half the body height at x (0 at the snout), before wobble. */
export function halfDepth(d: FishDesign, x: number): number {
  const tb = d.tailLen;
  if (x <= tb) return d.stalk / 2;
  if (x >= 1) return 0;
  const H = d.depth / 2;
  const s = d.stalk / 2;
  if (x < d.peak) {
    const t = (x - tb) / (d.peak - tb);
    return s + (H - s) * Math.pow(Math.sin((t * Math.PI) / 2), 1.2);
  }
  const t = (x - d.peak) / (1 - d.peak);
  const k = 3 - 1.7 * d.snout; // blunt head = high power (stays deep), sharp snout = tapers early
  return H * Math.sqrt(Math.max(0, 1 - Math.pow(t, k)));
}

/** The body outline (top from tail to snout, then belly back), with hand-made wobble. */
export function bodyOutline(d: FishDesign, n = 26): Pt[] {
  const top: Pt[] = [];
  const bottom: Pt[] = [];
  const tb = d.tailLen;
  for (let i = 0; i <= n; i++) {
    const x = tb + ((1 - tb) * i) / n;
    const h = halfDepth(d, x);
    const wTop = 1 + d.wobble * 4 * noise1(d.detailSeed, x * 7);
    const wBot = 1 + d.wobble * 4 * noise1(d.detailSeed + 1, x * 7);
    top.push({ x, y: -h * d.backBias * wTop });
    bottom.push({ x, y: (h / d.backBias) * 1.05 * wBot });
  }
  return [...top, ...bottom.reverse().slice(1, -1)];
}

/** The tail fin, attached at the tail stalk. */
export function tailOutline(d: FishDesign): Pt[] {
  const tb = d.tailLen + 0.02; // overlaps the body a little
  const s = d.stalk / 2;
  const h = d.tailSpan;
  switch (d.tail) {
    case 'fork':
      return [{ x: tb, y: -s }, { x: 0.02, y: -h }, { x: 0, y: -h * 1.02 }, { x: tb * 0.5, y: 0 }, { x: 0, y: h * 1.02 }, { x: 0.02, y: h }, { x: tb, y: s }];
    case 'lunate':
      return [{ x: tb, y: -s }, { x: tb * 0.35, y: -h * 0.6 }, { x: 0, y: -h * 1.15 }, { x: tb * 0.6, y: 0 }, { x: 0, y: h * 1.15 }, { x: tb * 0.35, y: h * 0.6 }, { x: tb, y: s }];
    case 'fan':
      return [{ x: tb, y: -s }, { x: tb * 0.3, y: -h }, { x: 0, y: -h * 0.6 }, { x: 0, y: h * 0.6 }, { x: tb * 0.3, y: h }, { x: tb, y: s }];
    default:
      return [{ x: tb, y: -s }, { x: tb * 0.45, y: -h * 0.9 }, { x: 0.01, y: -h * 0.35 }, { x: 0.01, y: h * 0.35 }, { x: tb * 0.45, y: h * 0.9 }, { x: tb, y: s }];
  }
}

/** A fin rising from the body edge between x0 and x1 (side -1 = back, +1 = belly). */
export function edgeFin(d: FishDesign, fin: [number, number, number], side: -1 | 1): Pt[] {
  const [x0, x1, height] = fin;
  if (height <= 0) return [];
  const edge = (x: number): number => (side < 0 ? -halfDepth(d, x) * d.backBias : (halfDepth(d, x) / d.backBias) * 1.05);
  const inset = 0.7; // start slightly inside the body so the fin grows out of it
  const peakX = x0 + (x1 - x0) * (side < 0 ? 0.35 : 0.3);
  return [
    { x: x0, y: edge(x0) * inset },
    { x: peakX, y: edge(peakX) + side * height },
    { x: x0 + (x1 - x0) * 0.75, y: edge(x0 + (x1 - x0) * 0.75) + side * height * 0.55 },
    { x: x1, y: edge(x1) * inset },
  ];
}

/** The side fin behind the gills, swept back. */
export function pectoralFin(d: FishDesign): Pt[] {
  const bx = d.peak + (1 - d.peak) * 0.25;
  const by = halfDepth(d, bx) * 0.35;
  const L = d.pectoral;
  return [
    { x: bx, y: by - L * 0.15 },
    { x: bx - L * 0.6, y: by + L * 0.15 },
    { x: bx - L * 1.0, y: by + L * 0.45 },
    { x: bx - L * 0.4, y: by + L * 0.35 },
    { x: bx + L * 0.05, y: by + L * 0.12 },
  ];
}

export function eyePosition(d: FishDesign): Pt {
  const x = 1 - (1 - d.peak) * (0.38 - 0.1 * d.snout);
  return { x, y: -halfDepth(d, x) * 0.3 };
}

/** The extent of a design in fish units (for sizing the texture): top and bottom limits. */
export function verticalExtent(d: FishDesign): number {
  let m = d.tailSpan * 1.2;
  for (const p of [...bodyOutline(d), ...edgeFin(d, d.dorsal, -1), ...edgeFin(d, d.anal, 1), ...pectoralFin(d)]) m = Math.max(m, Math.abs(p.y));
  return m;
}
