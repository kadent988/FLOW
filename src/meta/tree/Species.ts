/**
 * Named species (owner 2026-12-11 and 2026-12-14). Pure data; every number is a proposal. A row is keyed by its
 * plant kind (PlantChoices) and overrides the defaults of a fern's fronds (SmallPlants FERN), a flower's stems
 * and petals (SmallPlants FLOWER) or the rosette (Rosette). The houseplants' forms are in Houseplants.ts.
 */
import type { RosetteSettings } from './Rosette.js';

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
  /** Petals in each ring, and how many rings (a zinnia has several). */
  petals?: number;
  whorls?: number;
  /** Petal width (share of its length), tip (0 round .. 1 pointed), cupping, and its lean when open (radians from the axis). */
  petalWidth?: number;
  petalPoint?: number;
  cup?: number;
  open?: number;
  /** Flower stems at the lowest and highest count setting. */
  stems?: readonly [number, number];
  /** Small leaves up the flower stems. */
  stemLeaves?: boolean;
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
  fern?: FernRules;
  flower?: FlowerRules;
  rosette?: Partial<RosetteSettings>;
}

const DARK_STEM = [[0.14, 0.1, 0.08], [0.2, 0.16, 0.12]] as const;

// Cosmos: tall and airy, eight flat petals, thread-like leaves. Zinnia: a dense, layered head on a stiff stem.
// Tulip: one upright cup of six petals to a stem, broad strap leaves from the soil.
const COSMOS: FlowerRules = { height: 0.33, petal: 0.055, petals: 8, petalWidth: 0.5, petalPoint: 0.1, cup: 0.14, open: 1.45, stems: [5, 10], nod: 1.2, basal: 15, leafLength: 0.17, leafWidth: 0.045, leafWave: 0.3 };
const ZINNIA: FlowerRules = { height: 0.27, petal: 0.052, petals: 13, whorls: 3, petalWidth: 0.42, petalPoint: 0.15, cup: 0.25, open: 1.5, stems: [4, 8], nod: 0.5, basal: 12, leafLength: 0.13, leafWidth: 0.45, leafWave: 0.3 };
const TULIP: FlowerRules = { height: 0.28, petal: 0.076, petals: 6, petalWidth: 0.8, petalPoint: 0.3, cup: 1.15, open: 0.36, stems: [4, 7], stemLeaves: false, nod: 0.15, basal: 8, leafLength: 0.27, leafWidth: 0.27, leafWave: 0.35 };

/** The flowers in the order of their colourings (PlantChoices, FLOWER_PALETTES): 3 cosmos, 4 zinnias, 5 tulips. */
const FLOWERS = [COSMOS, COSMOS, COSMOS, ZINNIA, ZINNIA, ZINNIA, ZINNIA, TULIP, TULIP, TULIP, TULIP, TULIP];

export const SPECIES: readonly SpeciesDef[] = [
  // Echeveria serrana: a tight rosette of broad leaves with red edges.
  { key: 'succulent-0', rosette: { leaves: 48, openness: 1, length: 1.3, plumpness: 1.2, blush: 0.85 } },

  // Moonstones (the owner's photo, made healthier): a few big, fat, rounded leaves.
  { key: 'succulent-1', rosette: { form: 'moon', leaves: 20, openness: 1.1, length: 1.5, plumpness: 1.6, blush: 0.12 } },
  // The echeveria hybrids: a mix of the rosette, star and tower forms (as in the first plant room).
  { key: 'succulent-2', rosette: { form: 'rosette' } },
  { key: 'succulent-3', rosette: { form: 'rosette' } },
  { key: 'succulent-4', rosette: { form: 'star' } },
  { key: 'succulent-5', rosette: { form: 'rosette' } },
  { key: 'succulent-6', rosette: { form: 'tower' } },
  { key: 'succulent-7', rosette: { form: 'star' } },

  // Ferns: maidenhair fans on black wire, a cascading Boston sword fern, a stiff upright silver fern, a low shield fern.
  { key: 'fern-0', fern: { frond: 0.34, pairs: 15, fronds: [8, 20], leaflet: 0.1, width: 1.1, point: 0.02, arch: 2.1, lean: 1.5, alternate: 1, stem: DARK_STEM } },
  { key: 'fern-1', fern: { frond: 0.46, pairs: 24, fronds: [8, 22], leaflet: 0.2, width: 0.24, point: 0.75, arch: 1.35, lean: 1.2, alternate: 0.3 } },
  { key: 'fern-2', fern: { frond: 0.36, pairs: 14, fronds: [6, 14], leaflet: 0.2, width: 0.42, point: 0.6, arch: 0.45, lean: 0.85, alternate: 0 } },
  { key: 'fern-3', fern: { frond: 0.28, pairs: 11, fronds: [7, 16], leaflet: 0.24, width: 0.5, point: 0.45, arch: 0.85, lean: 1.3, alternate: 0.15 } },

  ...FLOWERS.map((flower, i): SpeciesDef => ({ key: `flower-${i}`, flower })),
];

/** The species a plant is drawn as: its plant and colouring (a player's plant kind is exactly these). */
export const speciesFor = (s: { settings: { plant: string }; colouring: number }): SpeciesDef => speciesOf(`${s.settings.plant}-${s.colouring}`);

/** A species by kind; a kind without its own row gets the defaults. */
export const speciesOf = (kind: string): SpeciesDef => SPECIES.find((s) => s.key === kind) ?? { key: kind };
