/**
 * BREATHE vegetation species (owner 2026-12-16: a big model pass, more plant and tree types, per biome; plant
 * generator in code). Pure data: each species is a role (`kind`: how big it grows, which life layer, where the
 * scatter puts it), where it grows (`where`: weight per biome or ground variant), how many seeded forms it comes in,
 * and a recipe (`gen`) that `Flora.ts` builds the model from. The scatter picks a species of the chosen kind by the
 * ground's biome weights, so each land has its own plants. Colours are sRGB hex.
 */
import type { Kind } from './World.js';

export type Place = 'temperate' | 'boreal' | 'alpine' | 'mediterranean' | 'savanna' | 'desert' | 'rainforest' | 'wetland' | 'volcanic' | 'oasis' | 'marsh' | 'moor' | 'meadow';
export type Where = Partial<Record<Place, number>>;

export type Gen =
  /** A branching broadleaf tree: trunk forks `levels` times; leaf clusters at the tips. */
  | { t: 'broad'; h: number; trunk: number; lean?: number; bare?: number; levels: number; kids?: number; spread: number; up?: number; leaf: number[]; size: number; squash?: number; density?: number; leafLen?: number; bark: number; dots?: number[]; dotCount?: number; weep?: number; roots?: number; vines?: number; flat?: number }
  /** A conifer: tiers of drooping boughs. Shapes: cone, spire (narrow, many tiers), column, umbrella (stone pine), krumm (low, wind-bent), larch (sparse, soft). */
  | { t: 'conifer'; shape: 'cone' | 'spire' | 'column' | 'umbrella' | 'krumm' | 'larch'; h: number; reach: number; tiers: number; boughs: number; droop: number; green: number; bark: number; tip?: number }
  /** A palm (feather fronds), fan palm, or a trunk with leaf rosettes (yucca, dragon tree). */
  | { t: 'palm'; style: 'feather' | 'fan' | 'tuft'; h: number; lean: number; fronds: number; len: number; green: number; bark: number; fruit?: number; heads?: number }
  /** A shrub: stems into leafy clumps. Shapes: round, upright, mat, dead (bare twigs), spiky, heath. */
  | { t: 'shrub'; shape: 'round' | 'upright' | 'mat' | 'dead' | 'spiky' | 'heath'; size: number; green: number; green2?: number; dots?: number; dotCount?: number }
  | { t: 'cactus'; shape: 'saguaro' | 'barrel' | 'pads' | 'organ' | 'cholla'; h: number; green: number; flower?: number }
  /** Rosettes of thick leaves (agave, aloe, echeveria), on a stem if `stem`, a flower spike if `spike`. */
  | { t: 'rosette'; layers: number; per: number; len: number; wid: number; lift: number; green: number; tip: number; spike?: number; stem?: number }
  /** Big leaves on stalks: fern fronds, broad tropical leaves, banana, horsetail. */
  | { t: 'fronds'; style: 'fern' | 'broad' | 'banana' | 'horsetail' | 'cycad'; n: number; len: number; wid: number; green: number; tip: number; bract?: number }
  | { t: 'flower'; style: 'daisy' | 'cup' | 'spike' | 'bell' | 'umbel' | 'star' | 'big'; petal: number; centre?: number; n: number; h: number }
  /** Grassy tufts: grass, dry grass, tussock, reed, cattail, papyrus, pampas. */
  | { t: 'tuft'; style: 'grass' | 'tussock' | 'reed' | 'cattail' | 'papyrus' | 'pampas'; base: number; tip: number; h: number; n: number; head?: number }
  /** Low cover: moss cushions, lichen, mushrooms, heather and lavender mounds. */
  | { t: 'cushion'; style: 'moss' | 'lichen' | 'mushroom' | 'heather' | 'lavender'; colour: number; accent: number };

export interface Species {
  kind: Kind;
  name: string;
  where: Where;
  forms: number;
  gen: Gen;
}

const BARK = 0x6b4a36, DARK = 0x4f382a, GREY = 0x8a8278, PALE = 0xd8d2c4;

export const SPECIES: readonly Species[] = [
  // --- Broadleaf trees (oak role) ---
  { kind: 'oak', name: 'oak', where: { temperate: 1, meadow: 0.6 }, forms: 3, gen: { t: 'broad', h: 0.32, trunk: 0.036, levels: 3, spread: 0.85, leaf: [0x5f8f3e, 0x4d7f3a, 0x6f9b45], size: 0.075, squash: 0.8, bark: BARK } },
  { kind: 'oak', name: 'maple', where: { temperate: 0.8, boreal: 0.2 }, forms: 3, gen: { t: 'broad', h: 0.36, trunk: 0.03, levels: 3, spread: 0.7, up: 0.2, leaf: [0x6a9a3a, 0x7aa84a, 0x5c8c34], size: 0.07, squash: 0.95, bark: GREY } },
  { kind: 'oak', name: 'red maple', where: { temperate: 0.18, boreal: 0.1 }, forms: 2, gen: { t: 'broad', h: 0.36, trunk: 0.03, levels: 3, spread: 0.7, up: 0.2, leaf: [0xc8432e, 0xd8642a, 0xb8302a], size: 0.07, squash: 0.95, bark: GREY } },
  { kind: 'oak', name: 'beech', where: { temperate: 0.7 }, forms: 3, gen: { t: 'broad', h: 0.4, trunk: 0.03, bare: 0.4, levels: 3, spread: 0.6, up: 0.3, leaf: [0x6f9e3c, 0x82ad48, 0x5f8f36], size: 0.068, squash: 1.0, bark: 0x9a948a } },
  { kind: 'oak', name: 'golden beech', where: { temperate: 0.15 }, forms: 2, gen: { t: 'broad', h: 0.4, trunk: 0.03, bare: 0.4, levels: 3, spread: 0.6, up: 0.3, leaf: [0xd4a83a, 0xe0b848, 0xc08a2e], size: 0.068, squash: 1.0, bark: 0x9a948a } },
  { kind: 'oak', name: 'linden', where: { temperate: 0.6, meadow: 0.4 }, forms: 2, gen: { t: 'broad', h: 0.42, trunk: 0.028, bare: 0.3, levels: 3, spread: 0.45, up: 0.5, leaf: [0x7aa84a, 0x8ab454, 0x6a9a40], size: 0.064, squash: 1.25, bark: BARK } },
  { kind: 'oak', name: 'chestnut', where: { temperate: 0.5, mediterranean: 0.3 }, forms: 2, gen: { t: 'broad', h: 0.36, trunk: 0.04, levels: 3, spread: 0.95, leaf: [0x4f7f2e, 0x5f8f36, 0x44722a], size: 0.08, squash: 0.75, bark: DARK, dots: [0xf2eee0], dotCount: 14 } },
  { kind: 'oak', name: 'olive', where: { mediterranean: 1 }, forms: 3, gen: { t: 'broad', h: 0.22, trunk: 0.034, lean: 0.25, levels: 3, spread: 1.1, leaf: [0x8a9a6a, 0x9aa878, 0x7a8c60], size: 0.06, squash: 0.7, density: 1.3, leafLen: 0.7, bark: 0x7d7468, dots: [0x3a3040], dotCount: 10 } },
  { kind: 'oak', name: 'cork oak', where: { mediterranean: 0.6 }, forms: 2, gen: { t: 'broad', h: 0.28, trunk: 0.04, levels: 3, spread: 1.0, leaf: [0x4f6f3a, 0x5a7a40, 0x46663a], size: 0.07, squash: 0.65, bark: 0x9a6a48 } },
  { kind: 'oak', name: 'carob', where: { mediterranean: 0.4, savanna: 0.15 }, forms: 2, gen: { t: 'broad', h: 0.24, trunk: 0.036, levels: 2, kids: 3, spread: 1.2, leaf: [0x3f6a34, 0x4a7638], size: 0.085, squash: 0.6, bark: DARK } },
  { kind: 'oak', name: 'marula', where: { savanna: 0.5 }, forms: 2, gen: { t: 'broad', h: 0.3, trunk: 0.03, bare: 0.45, levels: 2, kids: 3, spread: 1.1, leaf: [0x6f8a3a, 0x7a9a44], size: 0.075, squash: 0.55, bark: GREY, dots: [0xe0c040], dotCount: 8 } },
  { kind: 'oak', name: 'rowan', where: { boreal: 0.5, alpine: 0.3, moor: 0.4 }, forms: 2, gen: { t: 'broad', h: 0.3, trunk: 0.022, levels: 3, spread: 0.55, up: 0.3, leaf: [0x6a9a40, 0x5c8c3a], size: 0.055, squash: 1.0, density: 0.9, bark: GREY, dots: [0xd8302a], dotCount: 18 } },
  // --- Pale slender trees (birch role) ---
  { kind: 'birch', name: 'silver birch', where: { temperate: 0.6, boreal: 1 }, forms: 3, gen: { t: 'broad', h: 0.6, trunk: 0.018, bare: 0.3, levels: 3, spread: 0.32, up: 0.4, leaf: [0x8aa84a, 0x9ab454, 0x7a9a40], size: 0.05, squash: 1.2, density: 0.8, bark: PALE } },
  { kind: 'birch', name: 'aspen', where: { boreal: 0.8, alpine: 0.3 }, forms: 3, gen: { t: 'broad', h: 0.62, trunk: 0.017, bare: 0.45, levels: 2, kids: 3, spread: 0.28, up: 0.6, leaf: [0xd8c040, 0xc8b438, 0xa8b048], size: 0.05, squash: 1.3, bark: 0xc8c8b8 } },
  { kind: 'birch', name: 'alder', where: { wetland: 0.8, temperate: 0.3, marsh: 0.6 }, forms: 2, gen: { t: 'broad', h: 0.5, trunk: 0.02, bare: 0.2, levels: 3, spread: 0.35, up: 0.4, leaf: [0x3f6f34, 0x4a7a3a], size: 0.055, squash: 1.4, bark: 0x5a5048 } },
  { kind: 'birch', name: 'poplar', where: { temperate: 0.5, mediterranean: 0.3, oasis: 0.6 }, forms: 2, gen: { t: 'broad', h: 0.72, trunk: 0.02, bare: 0.15, levels: 3, spread: 0.16, up: 0.85, leaf: [0x6f9a3e, 0x7aa848], size: 0.05, squash: 1.9, bark: GREY } },
  { kind: 'birch', name: 'eucalyptus', where: { savanna: 0.4, mediterranean: 0.3 }, forms: 2, gen: { t: 'broad', h: 0.66, trunk: 0.022, bare: 0.5, lean: 0.12, levels: 3, spread: 0.45, up: 0.3, leaf: [0x7a9a88, 0x8aa894], size: 0.055, squash: 0.9, density: 0.8, leafLen: 1.3, bark: 0xd8cfc0 } },
  // --- Flowering trees (blossom role) ---
  { kind: 'blossom', name: 'cherry', where: { temperate: 1, meadow: 0.6 }, forms: 3, gen: { t: 'broad', h: 0.2, trunk: 0.026, levels: 3, spread: 0.85, leaf: [0xf0a8c4, 0xf6d0de, 0xe898b8], size: 0.06, squash: 0.75, bark: DARK } },
  { kind: 'blossom', name: 'apple', where: { temperate: 0.6, meadow: 0.8 }, forms: 2, gen: { t: 'broad', h: 0.2, trunk: 0.028, lean: 0.15, levels: 3, spread: 0.95, leaf: [0x6a9a40, 0x7aa84a], size: 0.062, squash: 0.75, bark: BARK, dots: [0xd8302a, 0xe8c040], dotCount: 16 } },
  { kind: 'blossom', name: 'magnolia', where: { temperate: 0.4 }, forms: 2, gen: { t: 'broad', h: 0.22, trunk: 0.024, levels: 2, kids: 3, spread: 0.7, up: 0.3, leaf: [0xf6eef0, 0xe8b8d0], size: 0.055, squash: 0.9, density: 0.7, leafLen: 1.4, bark: GREY } },
  { kind: 'blossom', name: 'jacaranda', where: { savanna: 0.6, mediterranean: 0.5 }, forms: 2, gen: { t: 'broad', h: 0.28, trunk: 0.026, bare: 0.3, levels: 3, spread: 1.0, leaf: [0x9a7ad8, 0x8a68c8, 0xb08ce0], size: 0.07, squash: 0.6, bark: DARK } },
  { kind: 'blossom', name: 'flame tree', where: { rainforest: 0.5, savanna: 0.4 }, forms: 2, gen: { t: 'broad', h: 0.26, trunk: 0.03, bare: 0.4, levels: 3, spread: 1.15, leaf: [0xe0502a, 0xe8702a, 0x6a9a3a], size: 0.075, squash: 0.5, bark: GREY } },
  { kind: 'blossom', name: 'almond', where: { mediterranean: 0.7 }, forms: 2, gen: { t: 'broad', h: 0.18, trunk: 0.024, lean: 0.2, levels: 3, spread: 0.9, leaf: [0xf8eef0, 0xf0d8e0], size: 0.055, squash: 0.8, bark: DARK } },
  // --- Pines ---
  { kind: 'pine', name: 'scots pine', where: { temperate: 0.6, boreal: 0.8 }, forms: 3, gen: { t: 'conifer', shape: 'cone', h: 0.7, reach: 0.22, tiers: 6, boughs: 7, droop: 0.3, green: 0x2f5d3a, bark: 0x8a5a3a } },
  { kind: 'pine', name: 'stone pine', where: { mediterranean: 1 }, forms: 3, gen: { t: 'conifer', shape: 'umbrella', h: 0.62, reach: 0.26, tiers: 3, boughs: 9, droop: 0.1, green: 0x3a6a3a, bark: 0x7a5a40 } },
  { kind: 'pine', name: 'mountain pine', where: { alpine: 1 }, forms: 3, gen: { t: 'conifer', shape: 'cone', h: 0.5, reach: 0.18, tiers: 5, boughs: 6, droop: 0.2, green: 0x2c5548, bark: DARK } },
  { kind: 'pine', name: 'krummholz', where: { alpine: 0.7, moor: 0.4 }, forms: 3, gen: { t: 'conifer', shape: 'krumm', h: 0.28, reach: 0.2, tiers: 4, boughs: 6, droop: 0.15, green: 0x2a5040, bark: DARK } },
  { kind: 'pine', name: 'lodgepole', where: { boreal: 0.6, alpine: 0.4 }, forms: 2, gen: { t: 'conifer', shape: 'spire', h: 0.85, reach: 0.12, tiers: 6, boughs: 6, droop: 0.25, green: 0x3a6b3c, bark: 0x7a5a40 } },
  { kind: 'pine', name: 'aleppo pine', where: { mediterranean: 0.5, volcanic: 0.3 }, forms: 2, gen: { t: 'conifer', shape: 'cone', h: 0.55, reach: 0.24, tiers: 4, boughs: 7, droop: 0.15, green: 0x4a7a44, bark: 0x7a5a40 } },
  // --- Firs and spruces ---
  { kind: 'fir', name: 'spruce', where: { boreal: 1, temperate: 0.3, alpine: 0.5 }, forms: 3, gen: { t: 'conifer', shape: 'spire', h: 0.8, reach: 0.13, tiers: 9, boughs: 5, droop: 0.45, green: 0x24493f, bark: DARK } },
  { kind: 'fir', name: 'fir', where: { boreal: 0.8, alpine: 0.6 }, forms: 3, gen: { t: 'conifer', shape: 'cone', h: 0.75, reach: 0.15, tiers: 8, boughs: 6, droop: 0.3, green: 0x2d5446, bark: DARK } },
  { kind: 'fir', name: 'larch', where: { boreal: 0.4, alpine: 0.5 }, forms: 2, gen: { t: 'conifer', shape: 'larch', h: 0.72, reach: 0.15, tiers: 7, boughs: 5, droop: 0.2, green: 0xc8a83a, bark: 0x7a5a40, tip: 0xe0c050 } },
  { kind: 'fir', name: 'hemlock', where: { boreal: 0.5, temperate: 0.3, wetland: 0.2 }, forms: 2, gen: { t: 'conifer', shape: 'cone', h: 0.78, reach: 0.17, tiers: 8, boughs: 7, droop: 0.6, green: 0x2a5a3a, bark: DARK } },
  { kind: 'fir', name: 'blue spruce', where: { alpine: 0.5, boreal: 0.3 }, forms: 2, gen: { t: 'conifer', shape: 'cone', h: 0.7, reach: 0.15, tiers: 8, boughs: 6, droop: 0.35, green: 0x4a6a6a, bark: DARK, tip: 0x8aa8a8 } },
  // --- Columnar evergreens (cypress role) ---
  { kind: 'cypress', name: 'italian cypress', where: { mediterranean: 1 }, forms: 3, gen: { t: 'conifer', shape: 'column', h: 1.1, reach: 0.085, tiers: 5, boughs: 6, droop: 0.2, green: 0x2f5a3c, bark: BARK } },
  { kind: 'cypress', name: 'juniper', where: { alpine: 0.6, mediterranean: 0.4, moor: 0.5, desert: 0.15 }, forms: 3, gen: { t: 'conifer', shape: 'column', h: 0.6, reach: 0.11, tiers: 4, boughs: 6, droop: 0.15, green: 0x4a6a50, bark: 0x7a5a40, tip: 0x7a9a9a } },
  { kind: 'cypress', name: 'thuja', where: { temperate: 0.4, boreal: 0.3 }, forms: 2, gen: { t: 'conifer', shape: 'column', h: 0.8, reach: 0.1, tiers: 5, boughs: 6, droop: 0.25, green: 0x3a6a3a, bark: BARK } },
  // --- Palms ---
  { kind: 'palm', name: 'coconut palm', where: { rainforest: 0.6, savanna: 0.3 }, forms: 3, gen: { t: 'palm', style: 'feather', h: 0.75, lean: 0.25, fronds: 9, len: 0.32, green: 0x5f9a3e, bark: 0x8d6e4e, fruit: 0x6a4a2a } },
  { kind: 'palm', name: 'date palm', where: { oasis: 1, desert: 0.8 }, forms: 3, gen: { t: 'palm', style: 'feather', h: 0.8, lean: 0.06, fronds: 12, len: 0.28, green: 0x6f8a58, bark: 0x9a7a52, fruit: 0xc88a2a } },
  { kind: 'palm', name: 'fan palm', where: { mediterranean: 0.4, desert: 0.3, savanna: 0.3 }, forms: 2, gen: { t: 'palm', style: 'fan', h: 0.6, lean: 0.05, fronds: 10, len: 0.13, green: 0x6a9a58, bark: 0x8a7258 } },
  { kind: 'palm', name: 'joshua tree', where: { desert: 0.6 }, forms: 3, gen: { t: 'palm', style: 'tuft', h: 0.4, lean: 0.1, fronds: 14, len: 0.06, green: 0x7a9a5a, bark: 0x8a7a68, heads: 5 } },
  { kind: 'palm', name: 'dragon tree', where: { desert: 0.25, volcanic: 0.5, mediterranean: 0.15 }, forms: 2, gen: { t: 'palm', style: 'tuft', h: 0.34, lean: 0, fronds: 18, len: 0.07, green: 0x5a8a4a, bark: 0xa89a88, heads: 9 } },
  // --- Savanna flat-tops (acacia role) ---
  { kind: 'acacia', name: 'umbrella thorn', where: { savanna: 1 }, forms: 3, gen: { t: 'broad', h: 0.3, trunk: 0.026, bare: 0.4, lean: 0.1, levels: 2, kids: 3, spread: 1.4, leaf: [0x6f8a3a, 0x7d9442, 0x62803a], size: 0.13, squash: 0.28, density: 0.8, leafLen: 0.6, bark: DARK, flat: 1 } },
  { kind: 'acacia', name: 'fever tree', where: { savanna: 0.5, wetland: 0.3 }, forms: 2, gen: { t: 'broad', h: 0.4, trunk: 0.022, bare: 0.35, levels: 3, spread: 0.9, up: 0.2, leaf: [0x8aa040, 0x9aae48], size: 0.08, squash: 0.45, density: 0.7, leafLen: 0.6, bark: 0xc8c050, flat: 0.6 } },
  { kind: 'acacia', name: 'mesquite', where: { desert: 0.5, savanna: 0.3 }, forms: 2, gen: { t: 'broad', h: 0.2, trunk: 0.024, lean: 0.3, levels: 3, spread: 1.2, leaf: [0x7a9050, 0x86985a], size: 0.06, squash: 0.5, density: 0.7, leafLen: 0.6, bark: DARK } },
  // --- Bottle trees (baobab role) ---
  { kind: 'baobab', name: 'baobab', where: { savanna: 1 }, forms: 3, gen: { t: 'broad', h: 0.4, trunk: 0.075, bare: 0.75, levels: 2, kids: 3, spread: 1.0, up: 0.4, leaf: [0x6d8a3e, 0x8a9a48], size: 0.045, squash: 0.6, density: 0.6, bark: 0x9a8574 } },
  { kind: 'baobab', name: 'bottle tree', where: { savanna: 0.4, desert: 0.3 }, forms: 2, gen: { t: 'broad', h: 0.3, trunk: 0.06, bare: 0.7, levels: 2, kids: 3, spread: 0.7, up: 0.5, leaf: [0x7a9a4a, 0x8aa854], size: 0.05, squash: 0.9, bark: 0x8a9a6a } },
  // --- Rainforest trees (jungle role) ---
  { kind: 'jungle', name: 'kapok', where: { rainforest: 1 }, forms: 3, gen: { t: 'broad', h: 0.82, trunk: 0.032, bare: 0.78, levels: 2, kids: 4, spread: 1.4, leaf: [0x2f6f2c, 0x3f7f2a, 0x2a6030], size: 0.12, squash: 0.45, bark: GREY, roots: 5, vines: 6 } },
  { kind: 'jungle', name: 'canopy tree', where: { rainforest: 1 }, forms: 3, gen: { t: 'broad', h: 0.62, trunk: 0.03, bare: 0.6, levels: 3, spread: 0.9, leaf: [0x2c6a2e, 0x387a30, 0x245a2a], size: 0.1, squash: 0.7, bark: DARK, roots: 4, vines: 9 } },
  { kind: 'jungle', name: 'strangler fig', where: { rainforest: 0.6 }, forms: 2, gen: { t: 'broad', h: 0.55, trunk: 0.045, bare: 0.5, levels: 3, spread: 1.0, leaf: [0x2f6a34, 0x3a7a38], size: 0.11, squash: 0.65, bark: 0x7a7060, roots: 8, vines: 12 } },
  { kind: 'jungle', name: 'tree fern', where: { rainforest: 0.6, wetland: 0.2, volcanic: 0.5 }, forms: 3, gen: { t: 'palm', style: 'feather', h: 0.34, lean: 0.05, fronds: 11, len: 0.2, green: 0x3f8a3a, bark: 0x4a3a2a } },
  { kind: 'jungle', name: 'bamboo', where: { rainforest: 0.5, wetland: 0.2 }, forms: 2, gen: { t: 'tuft', style: 'papyrus', base: 0x7aa040, tip: 0x9ac050, h: 0.75, n: 11 } },
  // --- Water's-edge trees (willow role) ---
  { kind: 'willow', name: 'weeping willow', where: { temperate: 1, wetland: 0.8, marsh: 0.6 }, forms: 3, gen: { t: 'broad', h: 0.34, trunk: 0.034, bare: 0.5, lean: 0.15, levels: 2, kids: 4, spread: 0.9, up: 0.3, leaf: [0x86a548, 0x6f9a3e], size: 0.08, squash: 0.7, density: 0.6, bark: BARK, weep: 26 } },
  { kind: 'willow', name: 'swamp cypress', where: { wetland: 1, marsh: 1 }, forms: 2, gen: { t: 'conifer', shape: 'cone', h: 0.62, reach: 0.17, tiers: 6, boughs: 6, droop: 0.4, green: 0x6a8a48, bark: 0x7a5a3a } },
  { kind: 'willow', name: 'mangrove', where: { rainforest: 0.5, wetland: 0.4, marsh: 0.3 }, forms: 2, gen: { t: 'broad', h: 0.22, trunk: 0.022, bare: 0.4, levels: 3, spread: 1.0, leaf: [0x3a6a32, 0x46763a], size: 0.07, squash: 0.65, bark: 0x6a5a48, roots: 9 } },
  // --- Shrubs ---
  { kind: 'bush', name: 'hazel', where: { temperate: 1, meadow: 0.5 }, forms: 3, gen: { t: 'shrub', shape: 'round', size: 1, green: 0x5f8f3e, green2: 0x4d7f3a } },
  { kind: 'bush', name: 'holly', where: { temperate: 0.5 }, forms: 2, gen: { t: 'shrub', shape: 'upright', size: 1, green: 0x2f5a33, dots: 0xc8322c, dotCount: 14 } },
  { kind: 'bush', name: 'rhododendron', where: { temperate: 0.4, alpine: 0.4, rainforest: 0.2 }, forms: 2, gen: { t: 'shrub', shape: 'round', size: 1.1, green: 0x2f5a33, dots: 0xd06aa8, dotCount: 22 } },
  { kind: 'bush', name: 'elder', where: { temperate: 0.5, meadow: 0.5 }, forms: 2, gen: { t: 'shrub', shape: 'upright', size: 1, green: 0x6a9a40, dots: 0xf2eee0, dotCount: 12 } },
  { kind: 'bush', name: 'blueberry', where: { boreal: 1, moor: 0.6 }, forms: 2, gen: { t: 'shrub', shape: 'mat', size: 0.8, green: 0x4a7a3a, dots: 0x3a4a8a, dotCount: 16 } },
  { kind: 'bush', name: 'dwarf willow', where: { alpine: 1, boreal: 0.4 }, forms: 2, gen: { t: 'shrub', shape: 'mat', size: 0.7, green: 0x6a8a58, green2: 0x7a9a64 } },
  { kind: 'bush', name: 'rosemary', where: { mediterranean: 1 }, forms: 2, gen: { t: 'shrub', shape: 'spiky', size: 0.9, green: 0x5a7a58, dots: 0x8aa0d8, dotCount: 10 } },
  { kind: 'bush', name: 'oleander', where: { mediterranean: 0.6, oasis: 0.6 }, forms: 2, gen: { t: 'shrub', shape: 'upright', size: 1.1, green: 0x4a7a40, dots: 0xf08ab0, dotCount: 18 } },
  { kind: 'bush', name: 'sagebrush', where: { desert: 1, savanna: 0.3 }, forms: 3, gen: { t: 'shrub', shape: 'round', size: 0.8, green: 0x8a9a7a, green2: 0x9aa888 } },
  { kind: 'bush', name: 'dead shrub', where: { desert: 0.8 }, forms: 3, gen: { t: 'shrub', shape: 'dead', size: 0.9, green: 0x8a6a4a } },
  { kind: 'bush', name: 'thornbush', where: { savanna: 1, desert: 0.2 }, forms: 3, gen: { t: 'shrub', shape: 'spiky', size: 1, green: 0x6f8a3a, green2: 0x8a9a48 } },
  { kind: 'bush', name: 'hibiscus', where: { rainforest: 0.8, oasis: 0.3 }, forms: 2, gen: { t: 'shrub', shape: 'round', size: 1.1, green: 0x2f6f2c, dots: 0xe0302a, dotCount: 12 } },
  { kind: 'bush', name: 'gorse', where: { moor: 1, temperate: 0.2, alpine: 0.2 }, forms: 2, gen: { t: 'shrub', shape: 'spiky', size: 0.9, green: 0x3f5a34, dots: 0xf0c830, dotCount: 30 } },
  { kind: 'bush', name: 'myrtle', where: { wetland: 0.8, marsh: 0.6 }, forms: 2, gen: { t: 'shrub', shape: 'round', size: 0.9, green: 0x4a7040, green2: 0x5a8048 } },
  { kind: 'bush', name: 'fern bush', where: { volcanic: 1 }, forms: 2, gen: { t: 'shrub', shape: 'round', size: 0.9, green: 0x4f8a3c, green2: 0x3f7a40 } },
  // --- Cacti ---
  { kind: 'cactus', name: 'saguaro', where: { desert: 1 }, forms: 3, gen: { t: 'cactus', shape: 'saguaro', h: 0.22, green: 0x4f7f45, flower: 0xf2eee0 } },
  { kind: 'cactus', name: 'barrel', where: { desert: 0.8 }, forms: 2, gen: { t: 'cactus', shape: 'barrel', h: 0.06, green: 0x5a8a4a, flower: 0xe8b030 } },
  { kind: 'cactus', name: 'prickly pear', where: { desert: 0.7, mediterranean: 0.3 }, forms: 3, gen: { t: 'cactus', shape: 'pads', h: 0.1, green: 0x6f9a4e, flower: 0xe8c040 } },
  { kind: 'cactus', name: 'organ pipe', where: { desert: 0.6 }, forms: 2, gen: { t: 'cactus', shape: 'organ', h: 0.18, green: 0x5a8a50, flower: 0xe0608a } },
  { kind: 'cactus', name: 'cholla', where: { desert: 0.5 }, forms: 2, gen: { t: 'cactus', shape: 'cholla', h: 0.12, green: 0x9aa868 } },
  // --- Succulents ---
  { kind: 'succulent', name: 'agave', where: { desert: 1, mediterranean: 0.4 }, forms: 2, gen: { t: 'rosette', layers: 3, per: 9, len: 0.1, wid: 0.012, lift: 0.4, green: 0x6f9a80, tip: 0xa8c8b0 } },
  { kind: 'succulent', name: 'echeveria', where: { desert: 0.6, alpine: 0.2 }, forms: 2, gen: { t: 'rosette', layers: 4, per: 8, len: 0.04, wid: 0.02, lift: 0.3, green: 0x8fb89a, tip: 0xd89aa8 } },
  { kind: 'succulent', name: 'aloe', where: { desert: 0.6, savanna: 0.5 }, forms: 2, gen: { t: 'rosette', layers: 3, per: 8, len: 0.085, wid: 0.016, lift: 0.8, green: 0x5f9a4f, tip: 0xa8c870, spike: 0xe86a2a } },
  { kind: 'succulent', name: 'yucca', where: { desert: 0.6, mediterranean: 0.3 }, forms: 2, gen: { t: 'rosette', layers: 4, per: 10, len: 0.07, wid: 0.007, lift: 0.7, green: 0x6a8a58, tip: 0x9ab078, spike: 0xf2eee0, stem: 0.06 } },
  { kind: 'succulent', name: 'house leek', where: { alpine: 0.7, volcanic: 0.4 }, forms: 2, gen: { t: 'rosette', layers: 3, per: 9, len: 0.03, wid: 0.012, lift: 0.4, green: 0x7a9a68, tip: 0xb85a5a } },
  // --- Broad understory leaves ---
  { kind: 'broadleaf', name: 'banana', where: { rainforest: 1, oasis: 0.3 }, forms: 2, gen: { t: 'fronds', style: 'banana', n: 6, len: 0.22, wid: 0.05, green: 0x3f8f3a, tip: 0x7fc060 } },
  { kind: 'broadleaf', name: 'elephant ear', where: { rainforest: 1, wetland: 0.4 }, forms: 2, gen: { t: 'fronds', style: 'broad', n: 6, len: 0.13, wid: 0.06, green: 0x2f7f35, tip: 0x6fb050 } },
  { kind: 'broadleaf', name: 'heliconia', where: { rainforest: 0.7 }, forms: 2, gen: { t: 'fronds', style: 'broad', n: 5, len: 0.15, wid: 0.035, green: 0x2f7f35, tip: 0x6fb050, bract: 0xd4302a } },
  { kind: 'broadleaf', name: 'monstera', where: { rainforest: 0.8 }, forms: 2, gen: { t: 'fronds', style: 'broad', n: 7, len: 0.12, wid: 0.055, green: 0x24602c, tip: 0x3f8a3a } },
  { kind: 'broadleaf', name: 'cycad', where: { rainforest: 0.4, savanna: 0.3, volcanic: 0.4 }, forms: 2, gen: { t: 'fronds', style: 'cycad', n: 10, len: 0.13, wid: 0.03, green: 0x3a6a30, tip: 0x6a9a48 } },
  // --- Ferns and horsetails ---
  { kind: 'fern', name: 'bracken', where: { temperate: 1, boreal: 0.6, moor: 0.6 }, forms: 2, gen: { t: 'fronds', style: 'fern', n: 9, len: 0.14, wid: 0.034, green: 0x4f8a3c, tip: 0x9cc25a } },
  { kind: 'fern', name: 'sword fern', where: { rainforest: 1, wetland: 0.5, volcanic: 0.8 }, forms: 2, gen: { t: 'fronds', style: 'fern', n: 12, len: 0.16, wid: 0.022, green: 0x2f6f35, tip: 0x6fae4a } },
  { kind: 'fern', name: 'lady fern', where: { boreal: 1, temperate: 0.4 }, forms: 2, gen: { t: 'fronds', style: 'fern', n: 8, len: 0.12, wid: 0.04, green: 0x5f9a40, tip: 0xa8cc60 } },
  { kind: 'fern', name: 'horsetail', where: { wetland: 0.8, marsh: 0.8, boreal: 0.3 }, forms: 2, gen: { t: 'fronds', style: 'horsetail', n: 9, len: 0.12, wid: 0.01, green: 0x5a8a3a, tip: 0x8ab050 } },
  // --- Flowers (picked in patches) ---
  { kind: 'flower', name: 'daisy', where: { temperate: 1, meadow: 1 }, forms: 2, gen: { t: 'flower', style: 'daisy', petal: 0xf4f1ea, centre: 0xe8b830, n: 5, h: 0.06 } },
  { kind: 'flower', name: 'poppy', where: { temperate: 0.6, meadow: 1, mediterranean: 0.6 }, forms: 2, gen: { t: 'flower', style: 'cup', petal: 0xe0402f, centre: 0x2a2020, n: 4, h: 0.08 } },
  { kind: 'flower', name: 'lupin', where: { temperate: 0.5, meadow: 0.8, alpine: 0.4 }, forms: 2, gen: { t: 'flower', style: 'spike', petal: 0x8a6ad0, n: 4, h: 0.1 } },
  { kind: 'flower', name: 'bluebell', where: { temperate: 0.7, boreal: 0.4 }, forms: 2, gen: { t: 'flower', style: 'bell', petal: 0x5f6ad8, n: 6, h: 0.06 } },
  { kind: 'flower', name: 'foxglove', where: { temperate: 0.4, moor: 0.5 }, forms: 2, gen: { t: 'flower', style: 'bell', petal: 0xd06aa8, n: 3, h: 0.11 } },
  { kind: 'flower', name: 'buttercup', where: { temperate: 0.6, meadow: 0.9, wetland: 0.3 }, forms: 2, gen: { t: 'flower', style: 'cup', petal: 0xf2c94c, centre: 0xe0a830, n: 6, h: 0.05 } },
  { kind: 'flower', name: 'yarrow', where: { meadow: 0.6, temperate: 0.3, alpine: 0.3 }, forms: 2, gen: { t: 'flower', style: 'umbel', petal: 0xf2eee0, n: 4, h: 0.07 } },
  { kind: 'flower', name: 'gentian', where: { alpine: 1 }, forms: 2, gen: { t: 'flower', style: 'cup', petal: 0x3a5ad0, centre: 0xf2eee0, n: 5, h: 0.035 } },
  { kind: 'flower', name: 'edelweiss', where: { alpine: 0.8 }, forms: 2, gen: { t: 'flower', style: 'star', petal: 0xe8ece0, centre: 0xd8c860, n: 5, h: 0.035 } },
  { kind: 'flower', name: 'fireweed', where: { boreal: 1, volcanic: 0.6 }, forms: 2, gen: { t: 'flower', style: 'spike', petal: 0xd04a9a, n: 4, h: 0.12 } },
  { kind: 'flower', name: 'cloudberry', where: { boreal: 0.6, moor: 0.6 }, forms: 2, gen: { t: 'flower', style: 'star', petal: 0xf4f1ea, centre: 0xe89a30, n: 5, h: 0.035 } },
  { kind: 'flower', name: 'sunflower', where: { savanna: 0.5, meadow: 0.3 }, forms: 2, gen: { t: 'flower', style: 'big', petal: 0xf2c030, centre: 0x4a3020, n: 3, h: 0.13 } },
  { kind: 'flower', name: 'desert marigold', where: { desert: 1, savanna: 0.4 }, forms: 2, gen: { t: 'flower', style: 'daisy', petal: 0xf0c020, centre: 0xd89a20, n: 4, h: 0.045 } },
  { kind: 'flower', name: 'orchid', where: { rainforest: 1 }, forms: 2, gen: { t: 'flower', style: 'star', petal: 0xd878d8, centre: 0xf2eee0, n: 3, h: 0.08 } },
  { kind: 'flower', name: 'bird of paradise', where: { rainforest: 0.6, savanna: 0.2 }, forms: 2, gen: { t: 'flower', style: 'big', petal: 0xf08a20, centre: 0x3a5ad0, n: 3, h: 0.1 } },
  { kind: 'flower', name: 'iris', where: { wetland: 1, marsh: 0.8 }, forms: 2, gen: { t: 'flower', style: 'cup', petal: 0x7a5ad0, centre: 0xf2c94c, n: 4, h: 0.09 } },
  { kind: 'flower', name: 'marsh marigold', where: { wetland: 0.8, marsh: 1 }, forms: 2, gen: { t: 'flower', style: 'cup', petal: 0xf2c030, centre: 0xe0a020, n: 6, h: 0.045 } },
  { kind: 'flower', name: 'cistus', where: { mediterranean: 1 }, forms: 2, gen: { t: 'flower', style: 'cup', petal: 0xf0a8c8, centre: 0xf2c94c, n: 5, h: 0.05 } },
  // --- Grasses ---
  { kind: 'grass', name: 'meadow grass', where: { temperate: 1, meadow: 1, wetland: 0.5 }, forms: 2, gen: { t: 'tuft', style: 'grass', base: 0x5b8a3a, tip: 0xa9c860, h: 0.07, n: 11 } },
  { kind: 'grass', name: 'tussock', where: { alpine: 1, moor: 1, boreal: 0.4 }, forms: 2, gen: { t: 'tuft', style: 'tussock', base: 0x6a7a48, tip: 0xb8b878, h: 0.07, n: 22 } },
  { kind: 'grass', name: 'woodland grass', where: { boreal: 0.8, temperate: 0.3, rainforest: 0.6 }, forms: 2, gen: { t: 'tuft', style: 'grass', base: 0x3f7a3a, tip: 0x7aac50, h: 0.06, n: 9 } },
  { kind: 'drygrass', name: 'dry grass', where: { savanna: 1, mediterranean: 0.8, desert: 0.5 }, forms: 2, gen: { t: 'tuft', style: 'grass', base: 0x9c8a4a, tip: 0xe0c878, h: 0.1, n: 13 } },
  { kind: 'drygrass', name: 'pampas', where: { savanna: 0.5, mediterranean: 0.2 }, forms: 2, gen: { t: 'tuft', style: 'pampas', base: 0x8a8a4a, tip: 0xc8b878, h: 0.13, n: 14, head: 0xd8cca8 } },
  { kind: 'drygrass', name: 'spinifex', where: { desert: 1, savanna: 0.3 }, forms: 2, gen: { t: 'tuft', style: 'tussock', base: 0x9a9a5a, tip: 0xd8c880, h: 0.06, n: 24 } },
  // --- Water's edge ---
  { kind: 'reeds', name: 'cattail', where: { wetland: 1, temperate: 0.6, marsh: 1 }, forms: 2, gen: { t: 'tuft', style: 'cattail', base: 0x4f7a3a, tip: 0x9fbf63, h: 0.12, n: 9, head: 0x6b4428 } },
  { kind: 'reeds', name: 'common reed', where: { wetland: 0.6, boreal: 0.6, temperate: 0.4 }, forms: 2, gen: { t: 'tuft', style: 'reed', base: 0x5a7a3a, tip: 0xb8b070, h: 0.14, n: 12, head: 0xa88a68 } },
  { kind: 'reeds', name: 'papyrus', where: { rainforest: 1, savanna: 0.6, oasis: 1 }, forms: 2, gen: { t: 'tuft', style: 'papyrus', base: 0x4f8a3a, tip: 0x8fc050, h: 0.16, n: 9 } },
  // --- Low cover ---
  { kind: 'moss', name: 'moss', where: { temperate: 1, boreal: 1, wetland: 1, rainforest: 1, volcanic: 1 }, forms: 2, gen: { t: 'cushion', style: 'moss', colour: 0x4f7a3c, accent: 0xb8c860 } },
  { kind: 'moss', name: 'lichen', where: { alpine: 1, boreal: 0.6, moor: 0.6 }, forms: 2, gen: { t: 'cushion', style: 'lichen', colour: 0xa8b088, accent: 0xd8d0a0 } },
  { kind: 'moss', name: 'mushrooms', where: { boreal: 0.6, temperate: 0.4, rainforest: 0.3 }, forms: 3, gen: { t: 'cushion', style: 'mushroom', colour: 0xc8402a, accent: 0xf2eee0 } },
  { kind: 'lavender', name: 'lavender', where: { mediterranean: 1 }, forms: 2, gen: { t: 'cushion', style: 'lavender', colour: 0x7f9a68, accent: 0x8a62c4 } },
  { kind: 'lavender', name: 'heather', where: { moor: 1, boreal: 0.6, alpine: 0.5, temperate: 0.2 }, forms: 2, gen: { t: 'cushion', style: 'heather', colour: 0x5a6a48, accent: 0xb86aa8 } },
  { kind: 'lavender', name: 'thyme', where: { mediterranean: 0.6, alpine: 0.4 }, forms: 2, gen: { t: 'cushion', style: 'heather', colour: 0x6a7a58, accent: 0xc8a8d8 } },
];

/** The species of each kind, in table order (a model's variant = its species' place here times its forms + form). */
export const SPECIES_OF: Readonly<Partial<Record<Kind, readonly Species[]>>> = (() => {
  const o: Partial<Record<Kind, Species[]>> = {};
  for (const s of SPECIES) (o[s.kind] ??= []).push(s);
  return o;
})();

/** First variant index of each species within its kind, and the kind's total. */
export function variantBase(kind: Kind): number[] {
  const list = SPECIES_OF[kind] ?? [];
  const out: number[] = [];
  let n = 0;
  for (const s of list) {
    out.push(n);
    n += s.forms;
  }
  out.push(n);
  return out;
}

/**
 * Picks a species of `kind` for a place with these weights, and one of its forms: `pick` and `form` are 0..1
 * draws. Returns the variant index, or -1 when the kind has no species (old fixed models).
 */
export function chooseVariant(kind: Kind, at: Readonly<Record<Place, number>>, pick: number, form: number): number {
  const list = SPECIES_OF[kind];
  if (!list) return -1;
  const score = list.map((s) => {
    let v = 0;
    for (const k in s.where) v += s.where[k as Place]! * at[k as Place];
    return v;
  });
  let total = score.reduce((a, b) => a + b, 0);
  // Nowhere it belongs (a kind placed by an edge rule): any of its species.
  if (total < 1e-4) {
    score.fill(1);
    total = score.length;
  }
  let x = pick * total, i = 0;
  while (i < list.length - 1 && x >= score[i]!) x -= score[i++]!;
  const base = variantBase(kind);
  return base[i]! + Math.min(list[i]!.forms - 1, Math.floor(form * list[i]!.forms));
}
