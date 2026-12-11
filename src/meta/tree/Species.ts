/**
 * Botanical species (owner 2026-12-11: "a collection of visually distinct, recognizable botanical species",
 * each archetype with its own geometry rules, leaf shapes, growth, materials, palettes and variation; new
 * species added without rewriting the rendering and growth systems). Pure data. Every number is a proposal.
 *
 * A species is a row in this table, keyed by its sapling kind (PlantChoices). It names its archetype and
 * overrides that archetype's defaults: the branching plants' shape and leaves (TreeBranches, TreeLeaves), a
 * fern's fronds (SmallPlants FERN), a flowering plant's stems and petals (SmallPlants FLOWER), a succulent's
 * rosette (Rosette). Its colours stay in the look's palette lists (by colouring), its blade in `blade`.
 * The seed varies each plant within its species; the species keeps it recognisable.
 */
import type { SucculentForm, RosetteSettings } from './Rosette.js';
import type { Shape } from './TreeBranches.js';

export type Archetype = 'branching' | 'rosette' | 'fern' | 'flowering';

/** Leaf blades the look can draw (TreeLook3D BLADES). */
export type Blade = 'lance' | 'willow' | 'elliptic' | 'round' | 'fiddle' | 'oval' | 'variegated';

/** A branching plant's structure on top of its shape (TreeBranches ShapeParams). */
export interface BranchRules {
  /** 'scaffold': a designed tree (leader, a few main limbs, alternating side shoots) in place of the generic rules. */
  structure?: 'scaffold';
  /** The shape a new sapling starts with. */
  shape?: Shape;
  /** Chance a lateral is not grown (gaps, negative space). */
  skip?: number;
  /** How much lateral lengths vary (0 alike .. 1 very uneven). */
  uneven?: number;
  /** Laterals per unit length, branch angle, upward pull, droop, trunk length and its sideways bend. */
  laterals?: number;
  /** A lateral's length as a share of its parent's. */
  child?: number;
  angle?: number;
  upward?: number;
  droop?: number;
  trunk?: number;
  trunkBend?: number;
}

/** A branching plant's leaves (TreeLeaves LeafForm). */
export interface LeafRules {
  spacing?: number;
  size?: number;
  /** Share of each shoot, from its tip, that carries leaves (1 all along .. 0.3 only the ends). */
  outer?: number;
  tuft?: number;
  tilt?: number;
  /** How much leaves hang (0 stand out .. 1 hang down) and turn about themselves (radians). */
  droop?: number;
  roll?: number;
  /** Spread of leaf sizes (0 alike .. 1 very varied) and of widths. */
  sizeVar?: number;
  widthVar?: number;
  keepDepth?: number;
}

export interface FernRules {
  frond?: number;
  pairs?: number;
  coil?: number;
  /** Fronds at the lowest and highest count setting. */
  fronds?: readonly [number, number];
  /** Leaflet length (share of the frond), width (share of its length), tip (0 round .. 1 pointed). */
  leaflet?: number;
  width?: number;
  point?: number;
  /** Arch of a grown frond and its lean at the base (multiples of the usual). */
  arch?: number;
  lean?: number;
  /** Leaflets alternate along the stem rather than sit in pairs (0 pairs .. 1 alternate). */
  alternate?: number;
  /** Stem colour at the base and tip (sRGB 0..1). */
  stem?: readonly [readonly [number, number, number], readonly [number, number, number]];
}

export interface FlowerRules {
  height?: number;
  petal?: number;
  petals?: number;
  /** Petal width (share of its length), tip (0 round .. 1 pointed), cupping, and its lean when open (radians from the axis). */
  petalWidth?: number;
  petalPoint?: number;
  cup?: number;
  open?: number;
  /** Flower stems at the lowest and highest count setting. */
  stems?: readonly [number, number];
  /** How far a bud nods. */
  nod?: number;
  /** Low leaves: how many, their length, width (share of length) and edge wave. */
  basal?: number;
  leafLength?: number;
  leafWidth?: number;
  leafWave?: number;
}

export interface SpeciesDef {
  key: string;
  archetype: Archetype;
  /** The leaf blade (branching plants) and leaf length per unit of leaf size. */
  blade?: Blade;
  leafLength?: number;
  branch?: BranchRules;
  leaves?: LeafRules;
  fern?: FernRules;
  flower?: FlowerRules;
  /** A succulent's form and rosette (what a new sapling starts with). */
  form?: SucculentForm;
  rosette?: Partial<Omit<RosetteSettings, 'form'>>;
}

const DARK_STEM = [[0.14, 0.1, 0.08], [0.2, 0.16, 0.12]] as const;

export const SPECIES: readonly SpeciesDef[] = [
  // Branching: each tree its own silhouette.
  { key: 'tree-0', archetype: 'branching', blade: 'willow', leafLength: 2.7, branch: { shape: 'weeping', skip: 0.2, uneven: 0.7, trunkBend: 0.35 }, leaves: { spacing: 0.024, size: 0.05, outer: 0.9, droop: 0.75, roll: 0.5, tuft: 3, sizeVar: 0.5 } },
  { key: 'tree-1', archetype: 'branching', blade: 'elliptic', leafLength: 1.7, branch: { shape: 'upright', skip: 0.2, uneven: 0.7, laterals: 9, angle: 0.8, child: 0.62, trunkBend: 0.25 }, leaves: { spacing: 0.03, size: 0.046, outer: 0.75, droop: 0.25, roll: 0.6, sizeVar: 0.7 } },
  { key: 'tree-2', archetype: 'branching', blade: 'elliptic', leafLength: 1.9, branch: { structure: 'scaffold', shape: 'round', skip: 0.3, uneven: 0.75, laterals: 6.5, trunkBend: 0.3 }, leaves: { spacing: 0.026, size: 0.047, outer: 0.8, droop: 0.35, roll: 0.5, sizeVar: 0.75 } },
  { key: 'tree-3', archetype: 'branching', blade: 'round', leafLength: 1.25, branch: { shape: 'spreading', skip: 0.25, uneven: 0.9, laterals: 9, child: 0.64, trunk: 0.5, trunkBend: 0.6, droop: 0.02 }, leaves: { spacing: 0.019, size: 0.038, outer: 0.7, tuft: 8, droop: 0.05, roll: 0.4, tilt: 1.1, sizeVar: 0.5 } },
  { key: 'tree-4', archetype: 'branching', blade: 'lance', leafLength: 1.9, branch: { shape: 'round', skip: 0.3, uneven: 0.85, laterals: 7, trunkBend: 0.45 }, leaves: { spacing: 0.03, size: 0.05, outer: 0.75, droop: 0.4, roll: 0.7, sizeVar: 0.8 } },
  { key: 'tree-5', archetype: 'branching', blade: 'elliptic', leafLength: 1.5, branch: { shape: 'spreading', skip: 0.22, uneven: 0.8, laterals: 8.5, child: 0.68, trunkBend: 0.4 }, leaves: { spacing: 0.024, size: 0.042, outer: 0.7, tuft: 6, droop: 0.2, roll: 0.5, sizeVar: 0.6 } },

  // Rosettes: form and proportions per succulent.
  { key: 'succulent-0', archetype: 'rosette', form: 'rosette', rosette: { leaves: 34, openness: 0.85, length: 0.95, plumpness: 1.35, blush: 0.7 } },
  { key: 'succulent-1', archetype: 'rosette', form: 'rosette', rosette: { leaves: 46, openness: 1.2, length: 1.05, plumpness: 0.9, blush: 0.55 } },
  { key: 'succulent-2', archetype: 'rosette', form: 'star', rosette: { leaves: 24, openness: 1.05, length: 1.15, plumpness: 1.1, blush: 0.7 } },
  { key: 'succulent-3', archetype: 'rosette', form: 'rosette', rosette: { leaves: 56, openness: 0.62, length: 0.85, plumpness: 0.75, blush: 0.35 } },
  { key: 'succulent-4', archetype: 'rosette', form: 'tower', rosette: { leaves: 30, openness: 1, length: 1, plumpness: 1.3, blush: 0.8 } },
  { key: 'succulent-5', archetype: 'rosette', form: 'star', rosette: { leaves: 30, openness: 1.3, length: 1.35, plumpness: 0.85, blush: 0.9 } },

  // Ferns: maidenhair fans on black wire, a cascading Boston sword fern, a stiff upright silver fern, a low shield fern.
  { key: 'fern-0', archetype: 'fern', fern: { frond: 0.34, pairs: 15, fronds: [8, 20], leaflet: 0.1, width: 1.1, point: 0.02, arch: 2.1, lean: 1.5, alternate: 1, stem: DARK_STEM } },
  { key: 'fern-1', archetype: 'fern', fern: { frond: 0.46, pairs: 24, fronds: [8, 22], leaflet: 0.2, width: 0.24, point: 0.75, arch: 1.35, lean: 1.2, alternate: 0.3 } },
  { key: 'fern-2', archetype: 'fern', fern: { frond: 0.36, pairs: 14, fronds: [6, 14], leaflet: 0.2, width: 0.42, point: 0.6, arch: 0.45, lean: 0.85, alternate: 0 } },
  { key: 'fern-3', archetype: 'fern', fern: { frond: 0.28, pairs: 11, fronds: [7, 16], leaflet: 0.24, width: 0.5, point: 0.45, arch: 0.85, lean: 1.3, alternate: 0.15 } },

  // Flowering: tall airy cosmos, broad-petalled anemone, cupped nodding poppy, low violet, glossy buttercup bowls.
  { key: 'flower-0', archetype: 'flowering', flower: { height: 0.284, petal: 0.043, petals: 8, petalWidth: 0.42, petalPoint: 0.1, cup: 0.12, open: 1.45, stems: [3, 8], nod: 1.2, basal: 6, leafLength: 0.117, leafWidth: 0.07, leafWave: 0.2 } },
  { key: 'flower-1', archetype: 'flowering', flower: { height: 0.189, petal: 0.039, petals: 6, petalWidth: 0.85, petalPoint: 0.02, cup: 0.4, open: 1.15, stems: [3, 9], nod: 1.6, basal: 7, leafLength: 0.091, leafWidth: 0.3, leafWave: 0.8 } },
  { key: 'flower-2', archetype: 'flowering', flower: { height: 0.243, petal: 0.047, petals: 4, petalWidth: 1.05, petalPoint: 0, cup: 0.95, open: 0.72, stems: [3, 7], nod: 2.6, basal: 6, leafLength: 0.104, leafWidth: 0.26, leafWave: 1 } },
  { key: 'flower-3', archetype: 'flowering', flower: { height: 0.101, petal: 0.029, petals: 5, petalWidth: 0.8, petalPoint: 0.05, cup: 0.35, open: 1.25, stems: [4, 11], nod: 2.2, basal: 11, leafLength: 0.065, leafWidth: 0.62, leafWave: 0.25 } },
  { key: 'flower-4', archetype: 'flowering', flower: { height: 0.162, petal: 0.034, petals: 5, petalWidth: 0.95, petalPoint: 0, cup: 0.8, open: 0.85, stems: [3, 10], nod: 1.4, basal: 7, leafLength: 0.078, leafWidth: 0.42, leafWave: 0.9 } },
];

/** The species a plant is drawn as: its plant and colouring (a player's sapling kind is exactly these). */
export const speciesFor = (s: { settings: { plant: string }; colouring: number }): SpeciesDef => speciesOf(`${s.settings.plant}-${s.colouring}`);

/** A species by sapling kind; a kind without its own row gets its archetype's defaults. */
export function speciesOf(kind: string): SpeciesDef {
  const hit = SPECIES.find((s) => s.key === kind);
  if (hit) return hit;
  const plant = kind.split('-')[0];
  const archetype: Archetype = plant === 'succulent' ? 'rosette' : plant === 'fern' ? 'fern' : plant === 'flower' ? 'flowering' : 'branching';
  return { key: kind, archetype };
}
