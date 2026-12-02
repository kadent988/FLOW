/**
 * Fish designs for the painter. Pure data and geometry, no drawing, so it can be tested.
 *
 * Hybrid generation: a SPECIES is made from one seed (shape, palette, pattern); each INDIVIDUAL of
 * the species varies it slightly with its own seed, like a real school. Locking a species = keeping
 * its seed.
 *
 * Shapes are drawn "by hand": the back and the belly are two separate wandering lines, each tail lobe
 * and each fin is made on its own, edges carry knife slips, and nothing is mirrored or perfectly
 * smooth. The big, recognisable bumps come from the species seed, only the small ones from the
 * individual.
 *
 * Geometry is in "fish units": x runs from 0 (tail tip) to 1 (snout), y is a fraction of the length
 * with negative = the fish's back.
 */
import { PAINT, BRIGHTS, DARKS, mix, type PaintName, type Rgb } from './Palette.js';
import { Rng, mixSeed, noise1 } from './Random.js';

export type FishRole = 'player' | 'prey' | 'predator';
/** Special body plans; 'fish' is the general one. */
export type FishForm = 'fish' | 'shark' | 'eel' | 'grouper';
export type TailShape = 'fork' | 'fan' | 'lunate' | 'round' | 'rag';
export type PatternKind = 'none' | 'split' | 'stripes' | 'chevrons' | 'dots' | 'blotches' | 'band';

export interface Pt {
  x: number;
  y: number;
  /** A hard corner, as a palette knife leaves; other points are rounded over. */
  sharp?: boolean;
}

/** One fin growing out of the back (side -1) or the belly (+1). */
export interface FinShape {
  side: -1 | 1;
  /** Where it starts (nearer the tail) and ends along the body. */
  x0: number;
  x1: number;
  /** Heights along the fin from x0 to x1 (fractions of the fish length); uneven on purpose. */
  heights: number[];
  /** How far the fin's edge leans back toward the tail. */
  lean: number;
  sharp: boolean;
}

/** Half of a tail fin. The two halves are made separately, so they never match. */
export interface TailLobe {
  /** Tip position: 0 = the very end of the fish, 1 = at the tail stalk. */
  tip: number;
  /** Height of the tip above or below the middle. */
  span: number;
  /** How much the front edge bulges. */
  bulge: number;
  /** Uneven trailing edge, from the tip toward the middle. */
  ragged: number[];
}

export interface FishDesign {
  role: FishRole;
  form: FishForm;
  /** The species seed. */
  seed: number;
  /** Seed for the small, per-individual things: wobble of edges, where stripes/dots land. */
  detailSeed: number;
  /** Seed for the species' own big irregularities (the same for every individual). */
  shapeSeed: number;
  /** Full body height at its deepest, as a fraction of the length. */
  depth: number;
  /** Where the body is deepest (0 tail .. 1 snout). */
  peak: number;
  /** 0 = blunt, rounded head; 1 = sharp snout. */
  snout: number;
  /** How much deeper the back is than the belly (1 = the same). */
  backBias: number;
  /** Tail stalk height. */
  stalk: number;
  tail: TailShape;
  /** How much of the length the tail fin takes. */
  tailLen: number;
  /** Upper and lower half of the tail fin. */
  lobes: [TailLobe, TailLobe];
  /** Where the tail's trailing edge meets the middle (0 end of the fish .. 1 stalk), and how far off centre. */
  notch: [number, number];
  /** Swelling of the back and the belly line at evenly spaced places from tail to snout (1 = the plain curve). */
  back: number[];
  belly: number[];
  /** The whole fish sags or arches by this much in the middle. */
  bow: number;
  fins: FinShape[];
  pectoral: number;
  /** Angle of the side fin (radians, 0 = straight back). */
  pectoralAngle: number;
  /** Length of the mouth slit, and how far the lower jaw falls short of the upper (negative = juts out). */
  jaw: number;
  underbite: number;
  /** How wide the mouth is open: half the gap at the lips. */
  gape: number;
  /** How hand-made (irregular) the edges are. */
  wobble: number;
  base: Rgb;
  second: Rgb;
  accent: Rgb;
  fin: Rgb;
  /** Colour of a loose patch along the belly, or null for none. */
  bellyColor: Rgb | null;
  pattern: PatternKind;
  patternCount: number;
  /** Radius of the eye as a fraction of the length. */
  eye: number;
  /** How much loose paint is pulled through the body, 0..1. */
  strokes: number;
}

const TAILS: readonly TailShape[] = ['fork', 'fan', 'lunate', 'round', 'rag'];
const PATTERNS: readonly PatternKind[] = ['none', 'split', 'stripes', 'chevrons', 'dots', 'blotches', 'band'];

function paint(name: PaintName): Rgb {
  return [...PAINT[name]] as Rgb;
}

/** Make a species design from a seed. The role sets the range of shapes and colours. */
export function designSpecies(seed: number, role: FishRole, form: FishForm = 'fish'): FishDesign {
  const r = new Rng(mixSeed(seed, role === 'player' ? 11 : role === 'prey' ? 22 : 33));
  const predator = role === 'predator';
  const baseName = predator ? r.pick(DARKS) : r.pick(BRIGHTS);
  let secondName = r.pick(BRIGHTS);
  while (secondName === baseName) secondName = r.pick(BRIGHTS);
  const accentName = predator ? r.pick<PaintName>(['red', 'vermilion', 'cream', 'yellow']) : r.pick(BRIGHTS);
  const finName = r.chance(0.5) ? secondName : r.pick(BRIGHTS);
  const pattern = predator ? r.pick<PatternKind>(['none', 'band', 'blotches', 'split']) : r.pick(PATTERNS);
  const patternCount = r.int(3, 7);
  const strokes = r.range(0.3, 1);

  // Shapes come from their own generator, so changing them never changes a seed's colours.
  const shapeSeed = mixSeed(seed, 401, role === 'player' ? 1 : role === 'prey' ? 2 : 3);
  const q = new Rng(shapeSeed);
  const depth = predator ? q.range(0.12, 0.2) : role === 'prey' ? (q.chance(0.35) ? q.range(0.1, 0.2) : q.range(0.22, 0.48)) : q.range(0.18, 0.3);
  const tail: TailShape = predator ? q.pick<TailShape>(['lunate', 'fork']) : q.pick(TAILS);
  const tailLen = q.range(0.13, 0.26);
  const span = q.range(0.09, 0.16) * (predator ? 1.3 : 0.8 + depth);
  const design: FishDesign = {
    role,
    form: 'fish',
    seed,
    detailSeed: mixSeed(seed, 7),
    shapeSeed,
    depth,
    peak: q.range(0.42, 0.74),
    snout: predator ? q.range(0.78, 1) : q.range(0, 0.6),
    backBias: q.range(0.85, 1.3),
    stalk: depth * q.range(0.16, 0.42),
    tail,
    tailLen,
    lobes: [makeLobe(q, tail, span), makeLobe(q, tail, span)],
    notch: [tail === 'fork' ? q.range(0.4, 0.65) : tail === 'lunate' ? q.range(0.55, 0.75) : q.range(0, 0.18), q.wobble() * span * 0.4],
    back: swelling(q, predator ? 0.14 : 0.26),
    belly: swelling(q, predator ? 0.14 : 0.3),
    bow: q.wobble() * 0.05,
    fins: makeFins(q, role, tailLen),
    pectoral: q.range(0.05, 0.12),
    pectoralAngle: q.range(-1.1, 0.1),
    jaw: predator ? q.range(0.12, 0.17) : q.range(0.02, 0.05),
    underbite: predator ? q.range(0.01, 0.04) : q.range(-0.012, 0.02),
    gape: predator ? 0.012 : q.range(0.004, 0.009),
    wobble: q.range(0.02, 0.05),
    base: paint(baseName),
    second: paint(secondName),
    accent: paint(accentName),
    fin: paint(finName),
    bellyColor: predator ? (q.chance(0.5) ? paint('cream') : null) : q.chance(0.6) ? paint(q.pick(BRIGHTS)) : null,
    pattern,
    patternCount,
    // Tiny dots, as in the reference painting. Predators keep a readable white-and-red eye.
    eye: predator ? q.range(0.02, 0.026) : q.range(0.0085, 0.0125),
    strokes,
  };
  return form === 'fish' ? design : reform(design, form, new Rng(mixSeed(shapeSeed, form.length, form.charCodeAt(0))));
}

/** Turn a general design into one of the special body plans, still varied by its seed. */
function reform(d: FishDesign, form: FishForm, q: Rng): FishDesign {
  const heights = (n: number, h: number): number[] => Array.from({ length: n }, () => h * q.range(0.55, 1.15));
  switch (form) {
    case 'shark': {
      const depth = q.range(0.17, 0.21);
      const x0 = q.range(0.5, 0.55);
      return {
        ...d,
        form,
        depth,
        peak: q.range(0.54, 0.62),
        snout: q.range(0.62, 0.78),
        backBias: q.range(1.15, 1.35),
        stalk: depth * q.range(0.16, 0.2),
        tail: 'lunate',
        tailLen: q.range(0.18, 0.21),
        // The upper half of the tail is much longer than the lower.
        lobes: [
          { tip: 0, span: q.range(0.19, 0.23), bulge: 0.1, ragged: [q.range(-0.02, 0.08), q.range(0.0, 0.06)] },
          { tip: q.range(0.3, 0.42), span: q.range(0.085, 0.11), bulge: 0.1, ragged: [0.02] },
        ],
        notch: [q.range(0.55, 0.65), 0.01],
        back: swelling(q, 0.07),
        belly: swelling(q, 0.07),
        bow: q.wobble() * 0.012,
        fins: [
          { side: -1, x0, x1: x0 + q.range(0.13, 0.16), heights: [q.range(0.14, 0.17), q.range(0.04, 0.06)], lean: 0.035, sharp: true },
          { side: -1, x0: 0.27, x1: 0.32, heights: [q.range(0.025, 0.035)], lean: 0.03, sharp: true },
          { side: 1, x0: 0.33, x1: 0.4, heights: [q.range(0.04, 0.055)], lean: 0.04, sharp: true },
        ],
        pectoral: q.range(0.17, 0.2),
        pectoralAngle: q.range(-0.95, -0.7),
        jaw: q.range(0.115, 0.135),
        underbite: q.range(0.035, 0.05),
        gape: 0.006,
        wobble: 0.012,
        base: paint(q.pick<PaintName>(['slate', 'cobalt', 'teal', 'plum'])),
        fin: paint(q.pick<PaintName>(['slate', 'cobalt', 'teal', 'plum'])),
        bellyColor: paint('cream'),
        pattern: q.pick<PatternKind>(['none', 'stripes', 'dots']),
        patternCount: q.int(3, 5),
        eye: 0.0125,
      };
    }
    case 'eel': {
      const depth = q.range(0.055, 0.07);
      return {
        ...d,
        form,
        depth,
        peak: q.range(0.78, 0.84),
        snout: q.range(0.4, 0.6),
        backBias: 1.1,
        stalk: depth * 0.45,
        tail: 'round',
        tailLen: 0.05,
        lobes: [{ tip: 0.2, span: 0.016, bulge: 0.2, ragged: [0.02] }, { tip: 0.1, span: 0.012, bulge: 0.2, ragged: [0.02] }],
        notch: [0.02, 0],
        back: swelling(q, 0.1),
        belly: swelling(q, 0.1),
        bow: 0,
        // One ragged ribbon of a fin along the whole back.
        fins: [
          { side: -1, x0: 0.06, x1: 0.8, heights: heights(16, 0.02), lean: 0.02, sharp: true },
          { side: 1, x0: 0.06, x1: 0.5, heights: heights(9, 0.012), lean: 0.02, sharp: false },
        ],
        pectoral: 0.022,
        pectoralAngle: -0.4,
        jaw: q.range(0.07, 0.08),
        underbite: q.range(0.004, 0.01),
        gape: 0.004,
        wobble: 0.03,
        base: paint(q.pick<PaintName>(['moss', 'plum', 'teal', 'ink', 'green'])),
        bellyColor: null,
        pattern: q.pick<PatternKind>(['dots', 'chevrons', 'blotches']),
        patternCount: q.int(8, 12),
        eye: 0.0075,
      };
    }
    default: {
      const tail = q.pick<TailShape>(['round', 'fan']);
      return {
        ...d,
        form,
        depth: q.range(0.36, 0.44),
        peak: q.range(0.58, 0.66),
        snout: q.range(0.1, 0.3),
        backBias: q.range(0.95, 1.15),
        stalk: q.range(0.11, 0.14),
        tail,
        tailLen: q.range(0.16, 0.19),
        lobes: [makeLobe(q, tail, 0.12), makeLobe(q, tail, 0.12)],
        notch: [q.range(0, 0.06), 0],
        bow: -q.range(0, 0.02),
        // A long spiny crest, then a soft lobe; a heavy jaw that juts out below.
        fins: [
          { side: -1, x0: 0.44, x1: 0.8, heights: heights(q.int(6, 8), 0.065), lean: 0.02, sharp: true },
          { side: -1, x0: 0.28, x1: 0.45, heights: heights(2, 0.08), lean: 0.03, sharp: false },
          { side: 1, x0: 0.29, x1: 0.42, heights: heights(2, 0.075), lean: 0.03, sharp: false },
        ],
        pectoral: q.range(0.13, 0.16),
        pectoralAngle: q.range(-0.5, -0.1),
        jaw: 0.075,
        underbite: -q.range(0.012, 0.025),
        gape: 0.01,
        base: paint(q.pick<PaintName>(['moss', 'vermilion', 'green', 'cobalt', 'rose', 'orange'])),
        pattern: q.pick<PatternKind>(['chevrons', 'blotches', 'dots']),
        patternCount: q.int(5, 8),
        eye: 0.011,
      };
    }
  }
}

/** Seven swellings from tail to snout; one is pushed further to give a hump, a dip or a paunch. */
function swelling(q: Rng, amount: number): number[] {
  const out = Array.from({ length: 7 }, () => 1 + q.wobble() * amount);
  const k = q.int(1, 5);
  out[k] = (out[k] as number) + (q.chance(0.65) ? 1 : -0.7) * amount * q.range(0.4, 1);
  out[0] = 1;
  return out;
}

const TIP_RANGE: Record<TailShape, [number, number]> = { fork: [0, 0.15], lunate: [0, 0.12], fan: [0.1, 0.45], round: [0.3, 0.6], rag: [0.02, 0.35] };

function makeLobe(q: Rng, kind: TailShape, span: number): TailLobe {
  const rough = kind === 'rag' ? 0.3 : kind === 'fan' ? 0.16 : 0.08;
  const [a, b] = TIP_RANGE[kind];
  return {
    tip: q.range(a, b),
    span: span * q.range(0.7, 1.3),
    bulge: q.range(-0.15, 0.3),
    ragged: Array.from({ length: q.int(1, 3) }, () => q.wobble() * rough),
  };
}

function makeFins(q: Rng, role: FishRole, tailLen: number): FinShape[] {
  const heights = (n: number, h: number): number[] => Array.from({ length: n }, () => h * q.range(0.45, 1.15));
  const fins: FinShape[] = [];
  if (role === 'predator') {
    // One tall blade: the silhouette that says danger. No prey ever has it.
    const x0 = q.range(0.44, 0.54);
    fins.push({ side: -1, x0, x1: x0 + q.range(0.12, 0.17), heights: [q.range(0.13, 0.18), q.range(0.05, 0.08)], lean: q.range(0.03, 0.06), sharp: true });
    fins.push({ side: -1, x0: tailLen + 0.06, x1: tailLen + 0.12, heights: [q.range(0.02, 0.04)], lean: 0.02, sharp: true });
  } else {
    const style = q.int(0, 4);
    // 0: a long uneven sail; 1: a small flag; 2: two separate dabs; 3: a ragged crest; 4: a bare back.
    if (style === 0) fins.push({ side: -1, x0: q.range(0.3, 0.42), x1: q.range(0.65, 0.82), heights: heights(q.int(3, 6), q.range(0.04, 0.09)), lean: q.range(0, 0.04), sharp: false });
    else if (style === 1) fins.push({ side: -1, x0: q.range(0.42, 0.55), x1: q.range(0.6, 0.7), heights: [q.range(0.06, 0.1), q.range(0.02, 0.05)], lean: q.range(0.02, 0.06), sharp: q.chance(0.5) });
    else if (style === 2) {
      fins.push({ side: -1, x0: q.range(0.28, 0.36), x1: q.range(0.42, 0.48), heights: heights(2, 0.05), lean: 0.03, sharp: false });
      fins.push({ side: -1, x0: q.range(0.54, 0.6), x1: q.range(0.68, 0.78), heights: heights(q.int(2, 3), 0.07), lean: 0.03, sharp: q.chance(0.5) });
    } else if (style === 3) fins.push({ side: -1, x0: q.range(0.35, 0.45), x1: q.range(0.7, 0.8), heights: heights(q.int(4, 7), 0.05), lean: 0.01, sharp: true });
  }
  const below = role === 'predator' ? 1 : q.int(0, 2);
  for (let i = 0; i < below; i++) {
    const x0 = i === 0 ? q.range(0.27, 0.38) : q.range(0.52, 0.62);
    fins.push({ side: 1, x0, x1: x0 + q.range(0.06, 0.16), heights: heights(q.int(1, 3), q.range(0.03, 0.07)), lean: q.range(0.01, 0.05), sharp: q.chance(0.4) });
  }
  return fins;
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
    return mix(c, toward, Math.abs(r.wobble()) * 0.08 * amount);
  };
  const lobe = (l: TailLobe): TailLobe => ({ ...l, span: v(l.span, 0.12), ragged: l.ragged.map((x) => v(x, 0.5)) });
  return {
    ...d,
    detailSeed: amount === 0 ? d.detailSeed : mixSeed(d.detailSeed, seed),
    depth: v(d.depth, 0.08),
    peak: Math.min(0.76, Math.max(0.4, d.peak + r.wobble() * 0.03 * amount)),
    stalk: v(d.stalk, 0.08),
    lobes: [lobe(d.lobes[0]), lobe(d.lobes[1])],
    back: d.back.map((x) => v(x, 0.05)),
    belly: d.belly.map((x) => v(x, 0.05)),
    bow: d.bow + r.wobble() * 0.012 * amount,
    fins: d.fins.map((f) => ({ ...f, heights: f.heights.map((h) => v(h, 0.2)) })),
    base: shift(d.base),
    second: shift(d.second),
    patternCount: Math.max(2, d.patternCount + (amount > 0 && r.chance(0.3) ? (r.chance(0.5) ? 1 : -1) : 0)),
  };
}

/**
 * The same fish about to strike: mouth wide open and fins raised. Danger has to read from the
 * silhouette alone, so this changes the outline and none of the colours.
 */
export function striking(d: FishDesign): FishDesign {
  return { ...d, gape: Math.min(0.07, d.jaw * 0.55), fins: d.fins.map((f) => ({ ...f, heights: f.heights.map((h) => h * (f.side < 0 ? 1.35 : 1.2)) })) };
}

/** Half the body height at x (0 at the snout), before any bumps. */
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
  const k = 2.4 - 1.1 * d.snout; // blunt head = high power (stays deep), sharp snout = tapers early
  return H * Math.sqrt(Math.max(0, 1 - Math.pow(t, k)));
}

/** Smoothly read a list of evenly spaced values at u (0..1). */
function swell(list: number[], u: number): number {
  const f = Math.max(0, Math.min(1, u)) * (list.length - 1);
  const i = Math.min(list.length - 2, Math.floor(f));
  const t = f - i;
  const k = t * t * (3 - 2 * t);
  return (list[i] as number) * (1 - k) + (list[i + 1] as number) * k;
}

/** Height of the back (side -1) or belly (+1) line at x. The two are never mirror images. */
export function edgeY(d: FishDesign, x: number, side: -1 | 1): number {
  const u = Math.max(0, Math.min(1, (x - d.tailLen) / (1 - d.tailLen)));
  const own = swell(side < 0 ? d.back : d.belly, u) * (side < 0 ? d.backBias : 1 / d.backBias);
  // Big bumps belong to the species, small ones to the individual, the finest to the knife.
  const bumps = 1 + d.wobble * (2.2 * noise1(d.shapeSeed + side, u * 5) + 1.5 * noise1(d.detailSeed + side, u * 11) + 0.9 * noise1(d.detailSeed + 5 + side, u * 27));
  const middle = d.bow * Math.sin(Math.PI * u);
  // The jaws swing open around the corner of the mouth.
  const jaw = Math.max(0, (x - (1 - d.jaw)) / d.jaw);
  return middle + side * (halfDepth(d, x) * own * bumps + d.gape * jaw);
}

function mouthCorner(d: FishDesign): Pt {
  const x = 1 - d.jaw;
  return { x, y: edgeY(d, x, -1) * 0.45 + edgeY(d, x, 1) * 0.55, sharp: true };
}

/** Where each jaw ends. */
function lip(d: FishDesign, side: -1 | 1): Pt {
  const x = Math.min(1, side < 0 ? 1 + d.underbite : 1 - d.underbite);
  return { x, y: edgeY(d, x, side), sharp: true };
}

/** The body outline: along the back to the snout, into the mouth and out again, and back along the belly. */
export function bodyOutline(d: FishDesign, n = 34): Pt[] {
  const r = new Rng(mixSeed(d.detailSeed, 61));
  const line = (side: -1 | 1): Pt[] => {
    const end = lip(d, side).x - 0.006;
    const out: Pt[] = [];
    for (let i = 0; i < n; i++) {
      // Uneven spacing: strokes of different lengths.
      const t = Math.min(1, Math.max(0, (i + (i > 0 ? r.wobble() * 0.35 : 0)) / (n - 1)));
      const x = d.tailLen + (end - d.tailLen) * t;
      // Now and then the knife slips and leaves a small corner.
      const slip = i > 2 && i < n - 5 && r.chance(0.09);
      out.push(slip ? { x, y: edgeY(d, x, side) + side * d.depth * r.range(-0.05, 0.035), sharp: true } : { x, y: edgeY(d, x, side) });
    }
    return out;
  };
  return [...line(-1), lip(d, -1), mouthCorner(d), lip(d, 1), ...line(1).reverse()];
}

/** Teeth along both jaws: uneven points. Only for fish with a real mouth. */
export function teeth(d: FishDesign): Pt[][] {
  if (d.role !== 'predator') return [];
  const r = new Rng(mixSeed(d.shapeSeed, 71));
  const out: Pt[][] = [];
  const c = mouthCorner(d);
  for (const side of [-1, 1] as const) {
    const l = lip(d, side);
    const at = (k: number): Pt => ({ x: c.x + (l.x - c.x) * k, y: c.y + (l.y - c.y) * k });
    for (let i = 0; i < 5; i++) {
      const t = (i + r.range(0.8, 1.3)) / 6.3;
      const w = r.range(0.05, 0.085);
      const a = at(t - w);
      const b = at(Math.min(1, t + w));
      const len = Math.min(0.022, 0.003 + d.gape * r.range(0.25, 0.5)) * Math.min(1, d.jaw / 0.11);
      out.push([{ ...a, sharp: true }, { x: (a.x + b.x) / 2 - 0.003, y: (a.y + b.y) / 2 - side * len, sharp: true }, { ...b, sharp: true }]);
    }
  }
  return out;
}

/** The tail fin, attached at the tail stalk: two different lobes and a ragged trailing edge. */
export function tailOutline(d: FishDesign): Pt[] {
  const root = d.tailLen + 0.035; // overlaps the body a little
  const hard = d.tail === 'fork' || d.tail === 'lunate' || d.tail === 'rag';
  const notch: Pt = { x: root * d.notch[0], y: d.notch[1], sharp: hard };
  const lobe = (l: TailLobe, side: -1 | 1): Pt[] => {
    const tip: Pt = { x: root * l.tip, y: side * l.span, sharp: hard };
    const pts: Pt[] = [{ x: root, y: edgeY(d, root, side) * 0.85 }, { x: root * 0.55 + tip.x * 0.45, y: side * l.span * (0.4 + l.bulge) }, tip];
    l.ragged.forEach((k, i) => {
      const t = (i + 1) / (l.ragged.length + 1);
      const x = tip.x + (notch.x - tip.x) * t + k * root;
      pts.push({ x: Math.max(0, Math.min(root * 0.85, x)), y: tip.y + (notch.y - tip.y) * t, sharp: d.tail === 'rag' });
    });
    return pts;
  };
  return [...lobe(d.lobes[0], -1), notch, ...lobe(d.lobes[1], 1).reverse()];
}

/** A fin rising from the back or belly line, with uneven heights. */
export function edgeFin(d: FishDesign, f: FinShape): Pt[] {
  const inside = (x: number): number => edgeY(d, x, f.side) - f.side * d.depth * 0.12; // grows out of the body
  const n = f.heights.length;
  const pts: Pt[] = [{ x: f.x0, y: inside(f.x0) }];
  f.heights.forEach((h, i) => {
    const x = f.x0 + ((f.x1 - f.x0) * (i + 0.5)) / n;
    pts.push({ x: Math.max(0, x - f.lean * (h / 0.08)), y: edgeY(d, x, f.side) + f.side * h, sharp: f.sharp });
    // The edge dips between the rays.
    if (f.sharp && i < n - 1) {
      const xm = f.x0 + ((f.x1 - f.x0) * (i + 1)) / n;
      pts.push({ x: xm, y: edgeY(d, xm, f.side) + f.side * Math.min(h, f.heights[i + 1] as number) * 0.5 });
    }
  });
  pts.push({ x: f.x1, y: inside(f.x1) });
  return pts;
}

/** The side fin behind the gills: one loose dab, swept back. */
export function pectoralFin(d: FishDesign): Pt[] {
  const bx = d.peak + (1 - d.peak) * 0.2;
  const by = edgeY(d, bx, 1) * 0.35;
  const c = Math.cos(d.pectoralAngle);
  const s = Math.sin(d.pectoralAngle);
  const r = new Rng(mixSeed(d.shapeSeed, 81));
  const dab: [number, number][] = [[0.08, -0.12], [-0.5, -0.2], [-1, 0.02], [-0.8, 0.22], [-0.35, 0.24], [0.04, 0.12]];
  return dab.map(([dx, dy]) => {
    const x = dx * d.pectoral * r.range(0.85, 1.15);
    const y = dy * d.pectoral * r.range(0.7, 1.4);
    return { x: bx + x * c - y * s, y: by + x * s + y * c };
  });
}

export function eyePosition(d: FishDesign): Pt {
  const x = d.role === 'predator' ? 1 - d.jaw - 0.02 : 0.98 - (1 - d.peak) * (0.3 - 0.1 * d.snout);
  const up = edgeY(d, x, -1);
  return { x, y: up + (edgeY(d, x, 1) - up) * 0.36 };
}

/** The furthest any part reaches above or below the middle line (for sizing the texture). */
export function verticalExtent(d: FishDesign): number {
  let m = 0;
  for (const p of [...bodyOutline(d), ...tailOutline(d), ...d.fins.flatMap((f) => edgeFin(d, f)), ...pectoralFin(d)]) m = Math.max(m, Math.abs(p.y));
  return m;
}
