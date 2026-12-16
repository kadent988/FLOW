/**
 * BREATHE world rules (owner 2026-12-15, second take: a small, stylized low-poly planet with real relief,
 * mountains, rivers, lakes and coasts; the cursor is a ray of sunlight that brings it back to life). Pure, no
 * drawing. Every number is a proposal.
 *
 * Directions are unit vectors from the planet's centre; heights are in world units above sea level (the
 * planet's radius is WORLD.radius). The ground starts dry; light makes soil green and plants grow. No resets.
 */
import { buildRivers, lakeAt, riverAt, RIVERS, type RiverNet } from './Rivers.js';
import { chooseVariant, type Place } from './Species.js';
export type Dir = readonly [number, number, number];
export type V3 = [number, number, number];

export const WORLD = {
  // (Owner 2026-12-16: bigger again; was 18, 22, 26.)
  radius: 32.5,
  /** A new planet every time (owner). `?seed=N` brings one back; tests (no window) use 11. */
  seed: typeof location === 'undefined' ? 11 : Number(new URLSearchParams(location.search).get('seed') ?? 1 + Math.floor(Math.random() * 1e6)),
  /** The sunlit spot's radius (world units) and how much of it is full light before the soft edge. */
  light: 1.7,
  core: 0.45,
  /** Plant growth and soil life per second at full light (0..1). */
  grow: 0.32,
  life: 0.9,
  /** Height where snow starts, and where bare rock starts (both shift with noise). */
  snow: 2.0,
  rock: 1.3,
};

// --- Noise ---------------------------------------------------------------------------------------------

/** A small integer hash to [0, 1). */
export function hash3(x: number, y: number, z: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + z * 1274126177 + seed * 144665) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Seeded 3D gradient noise (Perlin's improved noise), about -1..1. */
export class Noise {
  private readonly p = new Uint8Array(512);
  constructor(seed: number) {
    const a = Array.from({ length: 256 }, (_, i) => i);
    let s = seed * 9301 + 49297;
    for (let i = 255; i > 0; i--) {
      s = (s * 9301 + 49297) % 233280;
      const j = Math.floor((s / 233280) * (i + 1));
      [a[i], a[j]] = [a[j]!, a[i]!];
    }
    for (let i = 0; i < 512; i++) this.p[i] = a[i & 255]!;
  }

  at(x: number, y: number, z: number): number {
    const p = this.p;
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x);
    y -= Math.floor(y);
    z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = p[X]! + Y, AA = p[A]! + Z, AB = p[A + 1]! + Z;
    const B = p[X + 1]! + Y, BA = p[B]! + Z, BB = p[B + 1]! + Z;
    // (Gradients from a table: the same values as grad(), several times faster; the ground's build is mostly noise.)
    const g = (h: number, a: number, b: number, c: number): number => { const k = (h & 15) * 3; return GT[k]! * a + GT[k + 1]! * b + GT[k + 2]! * c; };
    const x1 = x - 1, y1 = y - 1, z1 = z - 1;
    const a0 = g(p[AA]!, x, y, z), a1 = g(p[BA]!, x1, y, z), a2 = g(p[AB]!, x, y1, z), a3 = g(p[BB]!, x1, y1, z);
    const b0 = g(p[AA + 1]!, x, y, z1), b1 = g(p[BA + 1]!, x1, y, z1), b2 = g(p[AB + 1]!, x, y1, z1), b3 = g(p[BB + 1]!, x1, y1, z1);
    const c0 = a0 + u * (a1 - a0), c1 = a2 + u * (a3 - a2), c2 = b0 + u * (b1 - b0), c3 = b2 + u * (b3 - b2);
    const d0 = c0 + v * (c1 - c0), d1 = c2 + v * (c3 - c2);
    return d0 + w * (d1 - d0);
  }

  fbm(x: number, y: number, z: number, octaves: number): number {
    let sum = 0, amp = 0.5, f = 1;
    for (let i = 0; i < octaves; i++) {
      sum += this.at(x * f, y * f, z * f) * amp;
      f *= 2.03;
      amp *= 0.5;
    }
    return sum;
  }

  /** Sharp crests (0..about 1): mountain ranges. */
  ridged(x: number, y: number, z: number, octaves: number): number {
    let sum = 0, amp = 0.5, f = 1, prev = 1;
    for (let i = 0; i < octaves; i++) {
      const n = 1 - Math.abs(this.at(x * f, y * f, z * f));
      sum += n * n * amp * prev;
      prev = n;
      f *= 2.1;
      amp *= 0.5;
    }
    return sum;
  }
}

const fade = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);
/** grad()'s gradient for each of the 16 hashes, as x, y, z coefficients (it is linear in x, y, z). */
const GT = new Float64Array(48);
function grad(h: number, x: number, y: number, z: number): number {
  const k = h & 15;
  const u = k < 8 ? x : y;
  const v = k < 4 ? y : k === 12 || k === 14 ? x : z;
  return ((k & 1) === 0 ? u : -u) + ((k & 2) === 0 ? v : -v);
}
for (let k = 0; k < 16; k++) GT.set([grad(k, 1, 0, 0), grad(k, 0, 1, 0), grad(k, 0, 0, 1)], k * 3);
export const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const N = new Noise(WORLD.seed);

// --- Terrain -------------------------------------------------------------------------------------------

/**
 * Six biomes (owner brief 2026-12-15) plus the polar ice. A place belongs to several at once (`w`, summing to
 * 1) so they blend into each other; `biome` is the strongest. They come from temperature (latitude, height),
 * rainfall (noise) and moisture (rain plus nearness to sea, lakes and rivers), never from the player's light.
 */
export type Biome = 'ice' | 'alpine' | 'temperate' | 'rainforest' | 'savanna' | 'desert' | 'wetland' | 'mediterranean' | 'coral';
export const BIOMES: readonly Biome[] = ['alpine', 'temperate', 'rainforest', 'savanna', 'desert', 'wetland', 'mediterranean', 'coral'];
export type Weights = Record<Biome, number>;

export interface Ground {
  /** Height above sea level (negative: under water). */
  h: number;
  /** 0..1: how much of this is mountain, river channel, and woodland (biome noise). */
  mountain: number;
  river: number;
  forest: number;
  /** 0..1: warmth, rainfall, soil moisture, soil fertility, and how much sun the place gets (by latitude). */
  temp: number;
  rain: number;
  moist: number;
  fert: number;
  sun: number;
  /** The strongest biome, and every biome's share here. */
  biome: Biome;
  w: Weights;
  /** The height of the water's surface that would cover this place (the sea 0, a river or lake its own): under water where h < level. */
  level: number;
  /** 0..1: how close a river is (its banks and the land just beyond): wet ground where woods gather. */
  bank: number;
  /**
   * Regional variants (terrain roadmap v2, section 4, proposal), 0..1: moorland (open heath on exposed temperate
   * uplands: heather, tors, few trees) and alpine meadow (soft green ground above the trees, between the peaks).
   */
  moor: number;
  meadow: number;
  /**
   * More regional variants (roadmap v2, section 4, proposal), 0..1: cloud forest (misty wet jungle slopes), coastal
   * marsh (salt marsh, mangrove where warm), glacial foreland (cold gravel flats and moraines by rivers), oasis
   * (water in the desert), karst (limestone towers and sinks), volcanic (shield cones and lava plains).
   */
  cloud: number;
  marsh: number;
  foreland: number;
  oasis: number;
  karst: number;
  volcanic: number;
  /** Boreal (polish plan E): the cool edge of the temperate woods, spruce, moss and needles. */
  boreal: number;
  /** The landform cell's shape here (terrain v3): dunes, mesa, canyon, alpine... */
  form: Landform;
}

const NO_VARIANT = { moor: 0, meadow: 0, cloud: 0, marsh: 0, foreland: 0, oasis: 0, karst: 0, volcanic: 0, boreal: 0 } as const;
/** Each biome's soil fertility (how fast life takes there, before plants enrich it). */
const FERTILE: Readonly<Weights> = { ice: 0, alpine: 0.35, temperate: 0.7, rainforest: 0.85, savanna: 0.45, desert: 0.2, wetland: 0.8, mediterranean: 0.5, coral: 0.6 };
const SEA: Weights = { ice: 0, alpine: 0, temperate: 1, rainforest: 0, savanna: 0, desert: 0, wetland: 0, mediterranean: 0, coral: 0 };
/** Warm shallow seas (owner brief 2026-12-15: a coral coastline) lie in the tropics; the rest is plain sea. */
const REEF: Weights = { ...SEA, temperate: 0, coral: 1 };

/** How sharply each biome's edges blend into its neighbours' (a power on its share; 2 was every biome's before). */
const EDGE: Readonly<Weights> = { ice: 2, alpine: 2.6, temperate: 2, rainforest: 2.2, savanna: 1.6, desert: 1.6, wetland: 2.2, mediterranean: 1.8, coral: 2 };

/** The biome shares from warmth, moisture and height (each a soft range, then scaled to sum to 1). */
export function biomeWeights(temp: number, moist: number, h: number): Weights {
  const cold = 1 - smooth(0.12, 0.27, temp);
  const mild = 1 - cold;
  const hot = smooth(0.45, 0.62, temp);
  const med = smooth(0.3, 0.42, temp) * (1 - smooth(0.55, 0.68, temp)) * smooth(0.2, 0.3, moist) * (1 - smooth(0.46, 0.58, moist));
  const w: Weights = {
    ice: 0,
    alpine: cold,
    desert: (1 - smooth(0.26, 0.4, moist)) * hot,
    savanna: smooth(0.26, 0.38, moist) * (1 - smooth(0.5, 0.62, moist)) * hot,
    rainforest: smooth(0.58, 0.72, moist) * smooth(0.55, 0.7, temp),
    wetland: smooth(0.68, 0.84, moist) * (1 - smooth(0.25, 0.5, h)) * mild,
    temperate: mild * (1 - hot * 0.85) * smooth(0.2, 0.36, moist) * (1 - med * 0.8) + 0.03,
    // Warm, dry-summer country (olive, cypress, lavender): the band between temperate and hot, on the drier side.
    mediterranean: med,
    // A tropical coast: warm, low and wet, within a short way of the sea (low ground).
    coral: smooth(0.5, 0.6, temp) * (1 - smooth(0.05, 0.28, h)) * smooth(0.4, 0.55, moist),
  };
  let sum = 0;
  // (Raised to a power: the strongest climate takes over sooner. Each biome's own power sets how wide its edges
  // blend, terrain roadmap v2 section 5: the dry grass-to-sand country fades broadly, the cold uplands sharply.)
  for (const b of BIOMES) sum += w[b] = w[b] ** EDGE[b];
  for (const b of BIOMES) w[b] /= sum;
  return w;
}

const strongest = (w: Weights): Biome => {
  let best: Biome = 'temperate';
  for (const b of BIOMES) if (w[b] > w[best]) best = b;
  return best;
};

/** The land's shape before any river is cut: continents, plains, hills, foothills, ranges, valleys, plateaus. */
/**
 * The poles (owner: like Antarctica): a continent of ice with a ragged coast round each pole, ringed by sea ice.
 * `cap` is 1 on either, fading out at the sea ice's outer edge; `land` is 1 on the continent.
 */
function polarAt(x: number, y: number, z: number): { cap: number; land: number; r: number; coast: number } {
  const r = Math.acos(Math.min(1, Math.abs(y)));
  const coast = 0.27 + N.fbm(x * 3.3 + 420, y * 3.3, z * 3.3, 3) * 0.24;
  return { cap: smooth(coast + 0.24, coast + 0.12, r), land: smooth(coast + 0.035, coast - 0.035, r), r, coast };
}
const capAt = (x: number, y: number, z: number): number => polarAt(x, y, z).cap;

/** The height of the ice: the continent rising inland from its coast to a high plateau, broken floes off it. */
function iceAt(x: number, y: number, z: number, p: { land: number; r: number; coast: number }): number {
  const inland = p.coast - p.r;
  const plateau = 0.07 + 0.5 * smooth(-0.02, 0.25, inland) + N.fbm(x * 3.5 + 430, y * 3.5, z * 3.5, 3) * 0.16
    + smooth(0.15, 0.55, N.at(x * 4.5 + 460, y * 4.5, z * 4.5)) * 0.4 * smooth(0.04, 0.16, inland);
  // Big flat floes by the coast, smaller shares of ice further out; their edges slope (no jagged pits).
  const floe = N.at(x * 9 + 440, y * 9, z * 9) + N.at(x * 21 + 450, y * 21, z * 21) * 0.2;
  const th = -0.32 + 0.6 * smooth(0.06, 0.3, -inland);
  const sea = -0.16 + 0.19 * smooth(th - 0.1, th + 0.1, floe);
  return sea + (plateau - sea) * p.land;
}

/** The axis the prevailing wind circles (the clouds' wind uses it too, Clouds.ts), unit. */
export const WIND_AXIS: Dir = (() => { const l = Math.hypot(0.25, 1, 0.12); return [0.25 / l, 1 / l, 0.12 / l]; })();
const WIND_E1: Dir = (() => { const [ax, ay] = WIND_AXIS; const x = ay, y = -ax, l = Math.hypot(x, y); return [x / l, y / l, 0]; })();
const WIND_E2: Dir = (() => { const [ax, ay, az] = WIND_AXIS, [bx, by, bz] = WIND_E1; return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx]; })();
/** Dunes in waves round the wind's axis. A whole number, so the field closes on itself (no seam). */
const DUNE_WAVES = 64;

/**
 * Wind-aligned dunes (terrain roadmap v2, section 3), 0..1: crests across the wind, each a long gentle windward
 * slope and a short steep lee face, the crest lines bent and broken by noise, taller and lower dunes, hollows
 * between. The wind circles WIND_AXIS, so its direction anywhere is the angle round that axis.
 */
export function duneAt(x: number, y: number, z: number): number {
  const phi = Math.atan2(x * WIND_E2[0] + y * WIND_E2[1] + z * WIND_E2[2], x * WIND_E1[0] + y * WIND_E1[1] + z * WIND_E1[2]);
  const t = (phi / (Math.PI * 2)) * DUNE_WAVES + N.at(x * 4 + 125, y * 4, z * 4) * 1.4 + N.at(x * 11 + 126, y * 11, z * 11) * 0.25;
  const f = t - Math.floor(t);
  const saw = f < 0.78 ? smooth(0, 0.78, f) : 1 - smooth(0.78, 1, f);
  return saw * (0.45 + 0.55 * smooth(-0.4, 0.5, N.at(x * 3 + 130, y * 3, z * 3)));
}

/** The warped coordinates (no shape follows the noise's own grid) and how far above sea the land is. */
/** Each continent's middle (unit) and angular size: spread evenly, then nudged, a different set every world. */
let LANDS: (readonly [number, number, number, number])[] | null = null;
function continents(): (readonly [number, number, number, number])[] {
  if (LANDS) return LANDS;
  const n = 6;
  return (LANDS = Array.from({ length: n }, (_, i) => {
    const r = (k: number): number => hash3(i, k, 77, WORLD.seed);
    const y = (1 - (2 * (i + 0.5)) / n) * 0.8 + (r(1) - 0.5) * 0.25, a = i * 2.399963 + (r(2) - 0.5) * 0.9 + (WORLD.seed % 628) / 100;
    const s = Math.sqrt(Math.max(0, 1 - y * y));
    return [Math.cos(a) * s, y, Math.sin(a) * s, 0.42 + r(3) * 0.28] as const;
  }));
}

function warp(x: number, y: number, z: number): { wx: number; wy: number; wz: number; land: number } {
  // A warped domain, so coasts wind rather than follow the noise grid.
  const wx = x + 0.22 * N.at(x * 2.1 + 5.2, y * 2.1, z * 2.1);
  const wy = y + 0.22 * N.at(x * 2.1, y * 2.1 + 9.7, z * 2.1);
  const wz = z + 0.22 * N.at(x * 2.1, y * 2.1, z * 2.1 + 3.1);
  // Continents (owner 2026-12-16): a few great landmasses with ocean between, their coasts broken by noise.
  const l = Math.hypot(wx, wy, wz);
  let inland = -1;
  for (const c of continents()) inland = Math.max(inland, c[3] - Math.acos(Math.max(-1, Math.min(1, (wx * c[0] + wy * c[1] + wz * c[2]) / l))));
  const land = Math.max(-0.35, Math.min(0.22, inland * 0.8)) + N.fbm(wx * 1.9, wy * 1.9, wz * 1.9, 4) * 0.45 + 0.03;
  return { wx, wy, wz, land };
}

/** A second, finer warp on top of the first, for the regions, hills and ranges. */
function warp2(wx: number, wy: number, wz: number): [number, number, number] {
  const vx = wx + 0.08 * N.at(wx * 4.3 + 610, wy * 4.3, wz * 4.3);
  const vy = wy + 0.08 * N.at(wx * 4.3, wy * 4.3 + 615, wz * 4.3);
  const vz = wz + 0.08 * N.at(wx * 4.3, wy * 4.3, wz * 4.3 + 620);
  return [vx, vy, vz];
}

/** The mountain belts: distance from a range's line, where a range could stand, and the noise that decides it. */
function beltAt(x: number, y: number, z: number, vx: number, vy: number, vz: number, land: number): { beltN: number; on: number; coverN: number } {
  const beltN = Math.abs(N.at(vx * 0.85 + 700, vy * 0.85, vz * 0.85) + N.at(vx * 2.6 + 710, vy * 2.6, vz * 2.6) * 0.08);
  const on = smooth(0.03, 0.18, land) * (1 - smooth(0.6, 0.76, Math.abs(y)));
  return { beltN, on, coverN: N.at(x * 0.8 + 720, y * 0.8, z * 0.8) };
}

let bias: number | null = null;
/** Each world gets about the same share of its land in mountain ranges (it ran from 3% to 12% by seed). */
function rangeBias(): number {
  if (bias !== null) return bias;
  const at: [number, number][] = [];
  let lands = 0;
  for (let i = 0; i < 6000; i++) {
    const y = 1 - (2 * (i + 0.5)) / 6000, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    const w = warp(x, y, z);
    if (w.land <= 0) continue;
    lands++;
    const b = beltAt(x, y, z, ...warp2(w.wx, w.wy, w.wz), w.land);
    const near = (1 - smooth(0, RANGE_W, b.beltN)) * b.on;
    if (near > RANGE_AT) at.push([near, b.coverN]);
  }
  let lo = -0.25, hi = 0.3;
  for (let k = 0; k < 12; k++) {
    const mid = (lo + hi) / 2;
    if (at.filter(([near, c]) => near * smooth(-0.16, 0.2, c + mid) > RANGE_AT).length > lands * RANGE_SHARE) hi = mid;
    else lo = mid;
  }
  return (bias = (lo + hi) / 2);
}
/** A place counts as in a range above this strength, and this much of a world's land should. */
const RANGE_AT = 0.45;
const RANGE_SHARE = 0.045;
/** A range's half-width and its foothills' reach (in belt noise; terrain roadmap v2: wider ranges, broad aprons). */
const RANGE_W = 0.34;
const REACH_W = 0.8;

/** `rough` 0..1: the hill-country province (0 calm plains), so the biomes' own relief follows the provinces too. */
function shape(x: number, y: number, z: number): { h: number; land: number; mountain: number; detail: number; cap: number; rough: number; rocky: number; volcanic: number; karst: number } {
  const { wx, wy, wz, land } = warp(x, y, z);
  const polarIce = polarAt(x, y, z);
  const cap = polarIce.cap;

  // Fine relief kept small (world plan phase 5: large forms first, little high-frequency bumpiness).
  const detail = N.fbm(x * 16, y * 16, z * 16, 2) * 0.02 + N.at(x * 45, y * 45, z * 45) * 0.004;
  // Coast type (terrain roadmap v2, section 5): rocky coasts drop steeply into deep water, sandy ones shelve out wide.
  const coastN = N.at(x * 2.2 + 960, y * 2.2, z * 2.2);
  if (land < 0) {
    let h = Math.max(-1.4, land * 2.6 * (0.6 + 1.5 * smooth(-0.25, 0.45, coastN))) + detail;
    if (cap > 0) h += (iceAt(x, y, z, polarIce) + detail * 0.3 - h) * cap;
    // (Under the ice it counts as ground, so it gets the ice's colour and climate.)
    return { h, land: cap > 0.5 ? 0.001 : land, mountain: 0, detail, cap, rough: 0, rocky: 0, volcanic: 0, karst: 0 };
  }
  const plain = smooth(0, 0.1, land) * 0.14 + land * 0.42;
  const [vx, vy, vz] = warp2(wx, wy, wz);
  // Large regions (terrain brief, foundation): broad uplands with gently sloping edges and flat-ish tops, low
  // basins, and plains between. Their edges run over a wide band of the noise, so the land rises gradually.
  const region = N.fbm(vx * 0.9 + 600, vy * 0.9, vz * 0.9, 3);
  const upland = smooth(0.06, 0.34, region) * smooth(0.02, 0.14, land);
  const basin = smooth(-0.08, -0.34, region);
  // Provinces (terrain roadmap v2, section 3): calm lowland plains here, rolling hill country there, so relief
  // gathers in regions instead of every place being a little bumpy.
  const hilly = 0.12 + 1.6 * smooth(-0.15, 0.4, N.at(x * 1.7 + 210, y * 1.7, z * 1.7));
  // (Broad rolling hills: big soft forms, the finer octave kept low.)
  const hills = ((N.fbm(vx * 3.2 + 1.3, vy * 3.2, vz * 3.2, 2) * 0.5 + 0.5) * 0.5 + (N.at(vx * 7 + 2.6, vy * 7, vz * 7) * 0.5 + 0.5) * 0.08) * hilly * smooth(0, 0.12, land) * (1 - 0.6 * basin);
  // Mountain ranges (terrain brief, mountains): long connected chains along the zero lines of a warped noise
  // (wobbled by a finer one, so a range bends and one flank is steeper), broken into separate ranges by a
  // coverage field, none in the polar ice. The belt's wide falloff gives the foothills.
  const { beltN, on, coverN } = beltAt(x, y, z, vx, vy, vz, land);
  const cover = smooth(-0.16, 0.2, coverN + rangeBias()) * on;
  const range = (1 - smooth(0, RANGE_W, beltN)) * cover;
  const reach = (1 - smooth(0, REACH_W, beltN)) * cover;
  // Within a range: ridged multifractal crests and the valleys between them, peaks rising and falling along the
  // chain, and smaller spurs branching off the main ridges.
  // Ridged crests softened by broad shoulders (a smooth dome), so faces slope instead of standing as walls.
  const dome = N.fbm(vx * 1.8 + 310, vy * 1.8, vz * 1.8, 2) * 0.5 + 0.5;
  // Main ridgelines along the massif, and the valleys between them, at a finer scale than the massif itself.
  const ridge = N.ridged(vx * 4 + 7, vy * 4, vz * 4, 2);
  // (Roadmap v2: connected crests carry a range, so the ridges outweigh the soft dome.)
  const crest = ridge * 0.75 + dome * 0.25;
  // Summits and saddles along the chain (roadmap v2: segmented crests, not an even wall).
  const peaks = 0.4 + 1.15 * smooth(-0.55, 0.5, N.at(vx * 2.6 + 730, vy * 2.6, vz * 2.6));
  const spurs = N.ridged(vx * 5 + 740, vy * 5, vz * 5, 2);
  const tall = 0.75 + 0.5 * (N.at(x * 0.9 + 330, y * 0.9, z * 0.9) * 0.5 + 0.5);
  // (Soft cap: the tallest peaks round off instead of rising as spikes.)
  const mountain = 1 - Math.exp(-1.4 * (range * range * (0.15 + 0.95 * crest) * peaks + range * spurs * spurs * 0.3));
  // Foothills: broad, rolling high country round each range, so peaks never rise straight out of a plain.
  // (A broad apron: rising slowly far out, so a range stands on its own high ground, never on a flat plain.)
  const foot = reach * reach * (3 - 2 * reach) * smooth(0.05, 0.25, land) * (N.fbm(vx * 2.2 + 33, vy * 2.2, vz * 2.2, 2) * 0.5 + 0.7) * 0.7;
  let h = plain + hills + foot + mountain * 2.5 * tall + detail;
  // Ridgelines and the valleys between them carved after the soft cap, so high massifs keep their structure.
  h += range * range * (ridge - 0.42) * 0.8 * tall;
  h += upland * 0.4 * (0.75 + 0.5 * (N.at(x * 2.4 + 630, y * 2.4, z * 2.4) * 0.5 + 0.5));
  h -= basin * Math.max(0, Math.min(0.2, h - 0.06));
  // Plateaus (roadmap v2, section 3): in some upland country a raised table with an escarpment, its rim worn back
  // unevenly, a bench part way down and a gentle apron below. Long slopes, never sheer walls.
  const tableland = smooth(0.05, 0.3, N.at(x * 1.1 + 940, y * 1.1, z * 1.1)) * smooth(0.04, 0.16, land) * (1 - range);
  if (tableland > 0) {
    const rim = region + N.fbm(vx * 7 + 950, vy * 7, vz * 7, 2) * 0.11;
    h += tableland * (smooth(0.12, 0.18, rim) * 0.4 + smooth(0.03, 0.09, rim) * 0.12);
  }
  // Rocky coasts (roadmap v2, section 5): where the land behind is high or rough, it rises steeply from the water's
  // edge (headlands, cliffs); elsewhere a low shore with a dune ridge just inland and a damp hollow behind it.
  const rocky = smooth(0.05, 0.4, coastN * 0.7 + upland * 0.45 + reach * 0.5 + (hilly - 0.7) * 0.25);
  h += rocky * smooth(0.004, 0.05, land) * 0.3;
  h += (1 - rocky) * smooth(0.006, 0.016, land) * (1 - smooth(0.02, 0.04, land)) * 0.055;
  // Finer relief, between the hills and the surface grain: more in hill country, little in the basins.
  h += N.fbm(vx * 10 + 640, vy * 10, vz * 10, 2) * 0.035 * (0.2 + 0.5 * hilly) * (1 - 0.6 * basin) * smooth(0, 0.1, land);
  // (Smooth land, owner 2026-12-15: no low ridgelines, gullies or strata steps; they read as random ridges.)
  // (Valleys are carved along the real rivers in groundAt, not along a noise of their own: roadmap v2, section 7.)
  // (No plateau steps: they made flat-topped towers with sheer sides.)
  // Volcanic provinces (terrain roadmap v2, section 4: rare, high identity): broad shield cones rising from a
  // dark lava plain, each with a flat-floored caldera at the top (water may gather there as a crater lake).
  const vn = N.at(x * 0.8 + 995, y * 0.8, z * 0.8) + N.at(x * 3 + 996, y * 3, z * 3) * 0.03;
  const volcanic = smooth(0.3, 0.4, vn) * smooth(0.05, 0.2, land) * (1 - range) * (1 - cap);
  if (volcanic > 0) {
    const cone = smooth(0.42, 0.6, vn);
    h += volcanic * (0.08 + cone * cone * 1.5 - smooth(0.575, 0.59, vn) * 0.4);
  }
  const rough = Math.min(1, (hilly - 0.12) / 1.6 + reach * 0.5);
  const bio = biomeRelief(x, y, z, h, land, mountain, rough);
  h = bio.h;
  const lf = landformHeight(x, y, z, h, land, mountain, vx, vy, vz);
  h = lf.h;
  if (cap > 0) h += (iceAt(x, y, z, polarIce) + detail * 0.3 - h) * cap;
  return { h, land, mountain, detail, cap, rough, rocky, volcanic: Math.max(volcanic, lf.volcanic), karst: lf.karst };
}

// (Nothing runs off the ice caps: no rivers on the ice.)
/** Wide wet and dry regions, so each biome is big and clearly itself. */
const baseRain = (x: number, y: number, z: number): number => Math.max(0, Math.min(1, N.fbm(x * 1.25 + 80, y * 1.25, z * 1.25, 2) * 1.45 + 0.42));
const climateRain = (x: number, y: number, z: number): number => { const k = cellAt(x, y, z); return k.a.rain * k.w + k.b.rain * (1 - k.w); };

// --- Landform cells (terrain v3, phase 1, owner 2026-12-16: big biomes, each its own land, sharp edges) -------

/**
 * What shape a region's land takes. Each landform cell has one, chosen from the cell's climate; phase 2 gives each
 * its own height function. (Coast cliffs are a coast feature, not a cell.)
 */
export type Landform = 'dunes' | 'mesa' | 'canyon' | 'alpine' | 'rolling' | 'karst' | 'volcanic' | 'wetland' | 'plains' | 'folded';
interface Cell { d: V3; temp: number; rain: number; form: Landform }
/** About this many cells over the planet (a cell is about 12 world units across), and the blend band at their edges (chord distance). */
const CELL_COUNT = 40;
const CELL_EDGE = 0.035;
/** Land heights blend over a wider band than climate, so two landforms meet in a slope, not a sudden wall or jump. */
const HEIGHT_EDGE = 0.16;
let CELLS: Cell[] | null = null;
/** Warmth before height and local noise: latitude plus a broad wobble. */
const baseTemp = (x: number, y: number, z: number): number => 1 - Math.abs(y) * 0.98 + N.at(x * 1.1 + 60, y * 1.1, z * 1.1) * 0.22;

function cells(): Cell[] {
  if (CELLS) return CELLS;
  const out: Cell[] = [];
  for (let i = 0; i < CELL_COUNT; i++) {
    // A Fibonacci sphere, each point jittered (seeded), so cells are even in size but not in a pattern.
    const y0 = 1 - (2 * (i + 0.5)) / CELL_COUNT, r0 = Math.sqrt(1 - y0 * y0), a = i * 2.399963 + WORLD.seed;
    const j = 0.22;
    const d = norm([Math.cos(a) * r0 + (hash3(i, 1, 0, WORLD.seed) - 0.5) * j, y0 + (hash3(i, 2, 0, WORLD.seed) - 0.5) * j, Math.sin(a) * r0 + (hash3(i, 3, 0, WORLD.seed) - 0.5) * j]);
    const temp = baseTemp(...d), rain = baseRain(...d);
    out.push({ d, temp, rain, form: landformOf(temp, rain, hash3(i, 4, 0, WORLD.seed)) });
  }
  return (CELLS = out);
}

/** A cell's landform from its climate (and a seeded pick among the shapes that climate allows). */
export function landformOf(temp: number, rain: number, pick: number): Landform {
  if (pick > 0.94 && temp > 0.25) return 'volcanic';
  // Cold country is mountain country (the reference: snowy peaks, rocky ridges).
  if (temp < 0.2) return 'alpine';
  const w = biomeWeights(temp, Math.min(1, rain * 0.75 + 0.12), 0.3);
  switch (strongest(w)) {
    case 'alpine': return 'alpine';
    case 'desert': return pick < 0.4 ? 'dunes' : pick < 0.75 ? 'mesa' : 'canyon';
    case 'savanna': return pick < 0.7 ? 'plains' : 'mesa';
    case 'rainforest': return pick < 0.45 ? 'karst' : 'rolling';
    case 'wetland': return 'wetland';
    case 'mediterranean': return 'folded';
    default: return 'rolling';
  }
}

/** The two nearest cells to a place and how much the nearer one owns it (1 inside a cell, 0.5 on the border). */
export interface CellHere { a: Cell; b: Cell; w: number; hw: number }
let lastKey = NaN, lastY = NaN, lastZ = NaN, last: CellHere | null = null;
export function cellAt(x: number, y: number, z: number): CellHere {
  if (x === lastKey && y === lastY && z === lastZ && last) return last;
  // Borders wander (warped lookup), so cells are not straight-edged polygons.
  const px = x + 0.1 * N.at(x * 2.5 + 1500, y * 2.5, z * 2.5) + 0.035 * N.at(x * 8 + 1510, y * 8, z * 8);
  const py = y + 0.1 * N.at(x * 2.5, y * 2.5 + 1520, z * 2.5) + 0.035 * N.at(x * 8, y * 8 + 1530, z * 8);
  const pz = z + 0.1 * N.at(x * 2.5, y * 2.5, z * 2.5 + 1540) + 0.035 * N.at(x * 8, y * 8, z * 8 + 1550);
  let a = 0, b = 0, da = Infinity, db = Infinity;
  const cs = cells();
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i]!.d;
    const ex = px - c[0], ey = py - c[1], ez = pz - c[2];
    const dd = ex * ex + ey * ey + ez * ez;
    if (dd < da) { b = a; db = da; a = i; da = dd; } else if (dd < db) { b = i; db = dd; }
  }
  lastKey = x; lastY = y; lastZ = z;
  da = Math.sqrt(da); db = Math.sqrt(db);
  return (last = { a: cs[a]!, b: cs[b]!, w: 0.5 + 0.5 * smooth(0, CELL_EDGE, db - da), hw: 0.5 + 0.5 * smooth(0, HEIGHT_EDGE, db - da) });
}

/** How much a place is any of these landforms (0..1). */
export function formShare(k: CellHere, ...forms: Landform[]): number {
  return (forms.includes(k.a.form) ? k.w : 0) + (forms.includes(k.b.form) ? 1 - k.w : 0);
}
const rainAt = (x: number, y: number, z: number): number => climateRain(x, y, z) * (1 - capAt(x, y, z));

/** The planet's rivers and lakes, routed over the land's shape the first time they are needed (Rivers.ts). */
let NET: RiverNet | null = null;
export const riverNet = (): RiverNet => (NET ??= buildRivers((x, y, z) => (capAt(x, y, z) > 0.5 ? -0.1 : shape(x, y, z).h), rainAt, WORLD.radius));

/** The ground at a unit direction: the land's shape, with river channels and lakes from real drainage. */
export function groundAt(x: number, y: number, z: number): Ground {
  const s = shape(x, y, z);
  if (s.land < 0) {
    const tropic = Math.abs(y) < 0.42;
    // A river reaching the sea keeps its channel open to it (no sand bar where the coast sits a hair above sea
    // level, as at about a quarter of mouths before), and its water runs on into the shallows, fading with depth.
    let h = s.h, river = 0;
    if (h > -0.6 && s.cap <= 0.5) {
      const rn = riverAt(riverNet(), [x, y, z]);
      // Delta front (terrain roadmap v2, section 5): a big river's silt shoals the sea round its mouth.
      const dw = rn ? deltaAt(rn) : 0;
      if (dw > 0) h = Math.max(h, Math.min(h + 0.3, -0.04 - 0.35 * (1 - dw)));
      if (rn && rn.k < RIVERS.bank && h > -0.15) {
        river = (1 - smooth(0.7, 1.6, rn.k)) * smooth(0, 0.4, rn.grown) * smooth(-0.15, -0.02, h);
        // (Below low tide, 0.028 down, so the mouth never dries into a bar.)
        if (rn.k < 1.25) h = Math.min(h, -0.035 - 0.015 * (1 - (rn.k / 1.25) ** 2));
      }
    }
    return { h, mountain: 0, river, forest: 0, temp: 0.5, rain: 0.5, moist: 1, fert: 0, sun: 0.5, biome: tropic ? 'coral' : 'temperate', w: tropic ? REEF : SEA, level: 0, bank: 0, ...NO_VARIANT, form: cellAt(x, y, z).a.form };
  }
  const { land, mountain } = s;
  let h = s.h;
  // (Rivers end at the ice caps' edge, as at the sea: the ice takes them in.)
  // Rivers (world plan phase 6): the channel's bed deepest at its middle, banks rising from just above the water
  // to the land; the water's own height (not sea level) wherever the channel or its banks are.
  const net = riverNet();
  const d: Dir = [x, y, z];
  const rn = s.cap > 0.5 ? null : riverAt(net, d);
  let river = 0, zone = 0, level = 0, near = 0, carved = 0, braid = 0;
  if (rn && rn.level >= 0) {
    // Valleys (terrain roadmap v2, sections 3 and 7): the land falls toward every river from well beside it, so
    // valleys and rivers share one field. Narrow V-shapes where the river runs steep (upstream), wide flat floors
    // where it runs gently, and broad U-shaped troughs with bowl-like heads (cirques) in cold mountains.
    const flat = 1 - smooth(0.03, 0.25, rn.steep);
    const glacial = smooth(0.2, 0.5, mountain) * Math.min(1, smooth(0.38, 0.62, Math.abs(y)) + smooth(1.1, 2, h));
    const open = Math.max(flat, glacial);
    const V = Math.min(0.98, (0.42 + 2 * rn.width) * (0.7 + 0.3 * flat + 0.35 * glacial) * (1 + glacial * (1 - rn.grown) * 0.5));
    const u = rn.dist / V;
    if (u < 1) {
      const c = (1 - u) * (1 - u) * (1 - open) + (1 - smooth(0.3, 1, u)) * open;
      const base = rn.level + 0.03;
      if (h > base) {
        carved = Math.min(0.9, (h - base) * 0.72 * c * (0.4 + 0.6 * smooth(0, 0.6, rn.grown)));
        h -= carved;
      }
    }
  }
  // Deltas (roadmap v2, section 5): round a big river's mouth the land lies in low wet flats, cut by side channels
  // (distributaries) of open water, before the river meets the sea.
  const dw = rn ? deltaAt(rn) : 0;
  if (dw > 0) {
    if (h > 0.03) h += (0.03 - h) * dw * 0.9;
    const creek = Math.abs(N.at(x * 15 + 860, y * 15, z * 15) + N.at(x * 40 + 865, y * 40, z * 40) * 0.2);
    if (dw > 0.45 && creek < 0.035) h = Math.min(h, -0.04);
  }
  // Braided reaches (world generation plan, step 2): where a grown river runs gently, some stretches spread wide
  // and shallow, split by sand bars and small islands into winding channels.
  if (rn && rn.level > 0.02) {
    braid = (1 - smooth(0.03, 0.2, rn.steep)) * smooth(0.15, 0.24, rn.width) * rn.grown * smooth(-0.1, 0.12, N.at(x * 7 + 610, y * 7, z * 7));
    rn.k /= 1 + 1.1 * braid;
    rn.depth *= 1 - 0.45 * braid;
  }
  if (rn) {
    near = (1 - smooth(0.15, RIVERS.moist, rn.dist)) * smooth(0.06, 0.2, rn.width);
    if (rn.k < RIVERS.bank) {
      river = (1 - smooth(0.7, 1.6, rn.k)) * smooth(0, 0.4, rn.grown);
      zone = 1 - smooth(1, RIVERS.bank, rn.k);
      // The wet band reaches 1.25 half-widths; the banks rise from there. A fading source is barely wet.
      const q = rn.k / 1.25;
      const target = q < 1 ? rn.level + 0.004 - (rn.depth + 0.004) * (1 - q * q) : rn.level + 0.012 + (q - 1) * (q - 1) * 0.15;
      h = Math.min(h, target);
      // At sea level (a mouth) the bed stays below low tide, as on the sea side, so it never dries into a bar.
      if (q < 1 && rn.level < 0.01) h = Math.min(h, -0.035 - 0.015 * (1 - q * q));
      // Beyond the wet band the bank never dips under the water (inland): a low bank rises to just above it,
      // fading back to the land by the banks' reach, so no flat sheet of water spreads beside a river.
      if (q >= 1 && rn.level > 0.02) {
        const floor = rn.level + 0.015;
        if (h < floor) h += (floor - h) * (1 - smooth(1, RIVERS.bank / 1.25, q));
      }
      // Water stands only in the channel and just beside it (a low bank floods a little, never far).
      if (rn.k < 1.6) level = rn.level;
      // (The main thread down the middle stays open water.)
      if (braid > 0.25 && rn.k > 0.22 && rn.k < 1.2) {
        const bar = N.at(x * 42 + 620, y * 42, z * 42) + N.at(x * 90 + 630, y * 90, z * 90) * 0.3;
        if (bar > 0.08) h = Math.max(h, rn.level + Math.min(0.035, (bar - 0.08) * 0.15) * smooth(0.25, 0.5, braid));
      }
    }
  }
  // Lakes: their surface where a pit spills over; the basin is the land's own.
  const L = lakeAt(net, d);
  const lake = Number.isNaN(L) ? 0 : 1;
  if (lake) level = Math.max(level, L);
  // Lake shores wander (bays and points, not a smooth bowl's ring) and the middle runs deeper than the edges.
  if (lake && h < L + 0.08) {
    h += N.at(x * 38 + 90, y * 38, z * 38) * 0.04 * (1 - smooth(0.02, 0.1, L - h));
    if (h < L) h = L - (L - h) * 1.5 - 0.05 * smooth(0.01, 0.08, L - h) * (N.at(x * 12 + 95, y * 12, z * 12) * 0.5 + 0.6);
  }

  const forest = N.fbm(x * 3.1 + 40, y * 3.1, z * 3.1, 3) * 0.5 + 0.5;
  // Moisture falls off with distance from the sea and from rivers and lakes, and a little with height.
  const water = Math.max(1 - smooth(0, 0.14, land), near * 0.9, lake * 0.8, smooth(0.12, 0.6, carved) * 0.85);
  const { temp, rain, moist } = climate(x, y, z, h, water, dw);
  const sun = 0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - Math.abs(y)));
  if (temp < 0.02 || s.cap > 0.5) return { h, mountain, river, forest, temp, rain, moist, fert: 0, sun, biome: 'ice', w: { ...SEA, temperate: 0, alpine: 1 }, level, bank: near, ...NO_VARIANT, form: cellAt(x, y, z).a.form };
  const w = biomeWeights(temp, moist, h);
  // Wetlands (roadmap v2: branching channels and pools along them, not random pits): winding creeks of open
  // water, ponds where creeks meet the low ground, low hummocks between. (Fading in with the wetland's share.)
  const marsh = smooth(0.35, 0.6, w.wetland);
  if (marsh > 0 && zone === 0 && h < 0.3) {
    const creek = Math.abs(N.at(x * 13 + 5, y * 13, z * 13) + N.at(x * 37 + 6, y * 37, z * 37) * 0.25);
    const pond = smooth(0.25, 0.4, N.at(x * 9 + 7, y * 9, z * 9));
    if (creek < (0.04 + pond * 0.08) * marsh) h = Math.min(h, -0.05);
    else h += (N.at(x * 40 + 8, y * 40, z * 40) * 0.5 + 0.5) * 0.025 * smooth(0.04, 0.12, creek) * marsh;
  }
  // Coastal marsh: low, wet, sheltered (not rocky) shores flatten into tidal flats cut by creeks.
  const marshW = (1 - smooth(0, 0.035, land)) * (1 - s.rocky) * smooth(0.52, 0.72, moist) * (1 - smooth(0.1, 0.2, h)) * (1 - zone);
  if (marshW > 0) {
    if (h > 0.025) h += (0.025 - h) * marshW * 0.8;
    const tide = Math.abs(N.at(x * 18 + 870, y * 18, z * 18) + N.at(x * 45 + 871, y * 45, z * 45) * 0.2);
    if (marshW > 0.5 && tide < 0.03) h = Math.min(h, -0.04);
  }
  // Glacial foreland: cold lowland by rivers and lakes below the ranges: moraine humps and gravel pools.
  const foreland = smooth(0.28, 0.14, temp) * smooth(0.02, 0.06, temp) * (1 - smooth(0.2, 0.45, mountain)) * Math.min(1, near * 2.5 + lake) * (1 - smooth(0.6, 1, h));
  if (foreland > 0 && zone === 0) {
    const hum = N.at(x * 24 + 880, y * 24, z * 24);
    h += foreland * smooth(0, 0.5, hum) * 0.06;
    if (foreland > 0.5 && hum < -0.42) h = Math.min(h, level > 0 ? level - 0.02 : -0.04);
  }
  // Oasis: water in the hot dry country (a river or lake), a green ring round it.
  const oasis = smooth(0.45, 0.6, temp) * (1 - smooth(0.25, 0.42, rain)) * Math.min(1, near * 1.3 + lake);
  // Cloud forest: the humid jungle's higher slopes, in the clouds.
  const cloud = Math.min(1, w.rainforest * 1.4) * smooth(0.25, 0.65, h) * smooth(0.45, 0.65, moist);
  let fert = 0;
  for (const b of BIOMES) fert += w[b] * FERTILE[b];
  // Moor: high, open temperate country off the ranges, drier on the tops. Meadow: alpine ground high up but below
  // the snow, off the steepest peaks (bowls and valley floors between them).
  const moor = w.temperate * smooth(0.7, 1.05, h) * (1 - smooth(0.2, 0.5, mountain)) * (1 - near);
  const meadow = w.alpine * smooth(0.8, 1.2, h) * (1 - smooth(snowLine(temp) - 0.3, snowLine(temp), h)) * (1 - smooth(0.55, 0.85, mountain));
  return { h, mountain, river, forest, temp, rain, moist, fert, sun, biome: strongest(w), w, level, bank: near, moor, meadow, cloud, marsh: marshW, foreland, oasis, karst: s.karst, volcanic: s.volcanic, boreal: Math.min(1, w.temperate * 1.3) * smooth(0.37, 0.27, temp), form: cellAt(x, y, z).a.form };
}

/**
 * Warmth and moisture at a place (shared by the land's shape and its ground): latitude, height and noise for warmth,
 * rain and nearness to water (`water` 0..1, `delta` 0..1) for moisture. Fine noise makes biome edges wander, a broad
 * slow wobble bends them in coherent sweeps (terrain roadmap v2, section 5).
 */
function climate(x: number, y: number, z: number, h: number, water: number, delta = 0): { temp: number; rain: number; moist: number } {
  const edge = N.at(x * 9 + 70, y * 9, z * 9);
  const sweep = N.at(x * 2.6 + 75, y * 2.6, z * 2.6);
  // (Terrain v3: the climate is the landform cell's, so a biome fills its cell; a little of the local latitude and
  // noise is kept so a cell is not one flat colour.)
  const k = cellAt(x, y, z);
  const cellTemp = k.a.temp * k.w + k.b.temp * (1 - k.w);
  const temp = cellTemp * 0.9 + baseTemp(x, y, z) * 0.1 - Math.max(0, h) * (0.07 + 0.1 * formShare(k, 'alpine')) + edge * 0.015 + sweep * 0.015;
  const rain = k.a.rain * k.w + k.b.rain * (1 - k.w);
  const moist = Math.max(0, Math.min(1, rain * 0.75 + water * 0.4 - Math.max(0, h - 0.5) * 0.15 + edge * 0.03 - sweep * 0.02 + delta * 0.4));
  return { temp, rain, moist };
}

/**
 * Each biome shapes its own land (owner brief 2026-12-15): long dunes in deserts, flat open plains in savanna, flat
 * marsh, rolling jungle hills, harsher mountains. Part of the land's shape, before rivers and lakes are found, so the
 * water settles into the final land (before, a desert table raised after the lakes stood as a cliff ring round them).
 * Climate here knows only the sea, not rivers; fades out toward the ice and at the shore.
 */
function biomeRelief(x: number, y: number, z: number, h: number, land: number, mountain: number, rough: number): { h: number; karst: number } {
  const { temp, moist } = climate(x, y, z, h, 1 - smooth(0, 0.14, land));
  const w = biomeWeights(temp, moist, h);
  const rolling = 0.25 + 0.75 * rough;
  const lift = smooth(0.02, 0.12, h) * smooth(0.02, 0.1, temp);
  // (Terrain v3: dunes, mesas, canyons, karst and folded hills are landforms now, see landform().)
  if (lift > 0) {
    // Character (terrain brief, biome geography): a slow field so two places of one biome are not alike, e.g.
    // a dune sea here, stony mesa country there; rougher or calmer hills.
    const vary = N.at(x * 1.3 + 800, y * 1.3, z * 1.3);
    h -= lift * w.savanna * Math.max(0, h - 0.12) * 0.35;
    h += (0.07 - h) * lift * w.wetland * 0.55 * (1 - mountain);
    // Tropical: rounded hills, with winding valleys and low river basins between them.
    h += lift * w.rainforest * (N.fbm(x * 6 + 150, y * 6, z * 6, 2) * 0.5 + 0.5) * 0.18 * (1 + vary * 0.5) * rolling;
    const vale = 1 - smooth(0, 0.14, Math.abs(N.at(x * 5 + 810, y * 5, z * 5)));
    h -= lift * w.rainforest * vale * vale * Math.max(0, h - 0.1) * 0.5;
    // Biome identity (world plan phase 9). Temperate: rolling hill country.
    h += lift * w.temperate * (N.fbm(x * 4.6 + 160, y * 4.6, z * 4.6, 2) * 0.5 + 0.5) * 0.15 * (1 + vary * 0.5) * (1 - mountain) * rolling;
    // Savanna: broad plains broken by the odd rocky knoll.
    const knoll = smooth(0.42, 0.62, N.at(x * 13 + 820, y * 13, z * 13));
    h += lift * w.savanna * knoll * knoll * 0.22;
    h += w.alpine * mountain * 0.35;
    // Alpine country off the peaks: high, rough plateaus rather than lowland.
    h += lift * w.alpine * (1 - mountain) * (0.12 + (N.fbm(x * 5.5 + 830, y * 5.5, z * 5.5, 3) * 0.5 + 0.5) * 0.16 * rolling);
  }
  return { h, karst: 0 };
}

// --- Landform heights (terrain v3, phase 2, owner 2026-12-16: cliffs, sharp rock, real dunes, distinct shapes) ---

/** Sharp steps: t (0..1) rises in n flat treads, each riser `sharp` of a step wide (talus-free; 0.1 is near vertical). */
export function steps(t: number, n: number, sharp: number): number {
  const u = Math.max(0, Math.min(1, t)) * n;
  const i = Math.min(n - 1, Math.floor(u));
  return (i + smooth(1 - sharp, 1, u - i)) / n;
}

/** Crested dunes (0..1): a long straight windward rise and a short steep lee face, with no rounding at the crest. */
function sharpDune(x: number, y: number, z: number, waves: number, seed: number): number {
  const phi = Math.atan2(x * WIND_E2[0] + y * WIND_E2[1] + z * WIND_E2[2], x * WIND_E1[0] + y * WIND_E1[1] + z * WIND_E1[2]);
  const t = (phi / (Math.PI * 2)) * waves + N.at(x * 4 + seed, y * 4, z * 4) * 1.4 + N.at(x * 11 + seed, y * 11, z * 11) * 0.2;
  const f = t - Math.floor(t);
  return f < 0.8 ? f / 0.8 : 1 - smooth(0.8, 0.93, f);
}

/**
 * One landform's height at a place, from the land's height `h` so far (continents, ranges). Ranges cross every
 * landform (`mountain` keeps them); the rest of the land is reshaped. Pure.
 */
function formHeight(form: Landform, cell: Cell, x: number, y: number, z: number, h: number, mountain: number, vx: number, vy: number, vz: number): { h: number; karst: number; volcanic: number } {
  const free = 1 - mountain;
  const flat = (level: number, k: number): number => h + (level - h) * k * free;
  switch (form) {
    case 'dunes': {
      // A dune sea: long transverse crests, giant draa under them, flat pans where the sand thins.
      const sand = 0.45 + 0.55 * smooth(-0.35, 0.1, N.at(x * 3 + 2100, y * 3, z * 3));
      const d = sharpDune(x, y, z, 64, 125) * (0.55 + 0.45 * smooth(-0.4, 0.5, N.at(x * 3 + 130, y * 3, z * 3)));
      const draa = sharpDune(x, y, z, 18, 2110);
      return { h: flat(0.12 + h * 0.2, 1) + (d * 0.42 + draa * 0.3) * sand * free, karst: 0, volcanic: 0 };
    }
    case 'mesa': {
      // Flat-topped mesas and buttes, each rising in sheer steps over a short talus skirt, on a flat desert floor.
      const tn = N.fbm(vx * 3.2 + 2000, vy * 3.2, vz * 3.2, 3) + N.at(x * 14 + 2010, y * 14, z * 14) * 0.03;
      const cap = N.at(x * 20 + 2020, y * 20, z * 20) * 0.015;
      // Stubby pedestal rocks standing alone on the floor between the mesas.
      const stump = smooth(0.44, 0.49, N.at(x * 15 + 2030, y * 15, z * 15)) * 0.26 * (1 - smooth(-0.12, -0.04, tn));
      const m = smooth(-0.05, 0.03, tn) * 0.12 + smooth(0.03, 0.042, tn) * 0.55
        + smooth(0.13, 0.175, tn) * 0.07 + smooth(0.175, 0.185, tn) * 0.45 + smooth(0.3, 0.31, tn) * 0.35;
      return { h: flat(0.1 + h * 0.2, 1) + (m + stump + cap * smooth(0.03, 0.05, tn)) * (1 - mountain * 0.7), karst: 0, volcanic: 0 };
    }
    case 'canyon': {
      // A high plateau cut by winding gorges with stepped walls and flat floors (rivers find them), side gorges off them.
      const g = Math.abs(N.at(vx * 4 + 2200, vy * 4, vz * 4) + N.at(vx * 9 + 2210, vy * 9, vz * 9) * 0.3);
      const g2 = Math.abs(N.at(vx * 8 + 2220, vy * 8, vz * 8) + N.at(vx * 18 + 2230, vy * 18, vz * 18) * 0.2);
      const plateau = 1.15 + h * 0.25 + N.fbm(x * 6 + 2240, y * 6, z * 6, 2) * 0.08;
      const main = steps((1 - g / 0.2) * 1.25, 3, 0.22);
      const side = steps((1 - g2 / 0.1) * 1.2, 2, 0.25) * smooth(-0.1, 0.2, N.at(x * 3 + 2250, y * 3, z * 3));
      const deep = Math.max(main * 1.05, side * 0.6);
      return { h: h + (plateau - deep - h) * free, karst: 0, volcanic: 0 };
    }
    case 'alpine': {
      // Knife-edged ridges and horns over U-shaped valleys: a ridged field with no soft shoulders, in massifs.
      // (Owner 2026-12-16: fewer peaks, no skinny spikes: massifs with lowland between, three octaves, a soft cap.)
      const massif = smooth(-0.05, 0.45, N.fbm(x * 1.6 + 2300, y * 1.6, z * 1.6, 2));
      const r = N.ridged(vx * 3 + 2310, vy * 3, vz * 3, 3);
      const peak = 4 * (1 - Math.exp(-1.4 * r ** 1.6));
      // (The sharp step along the highest crests reads as a wind-packed snow lip.)
      return { h: h + 0.25 + massif * (peak + smooth(0.25, 0.55, r) * 0.3 + smooth(0.6, 0.64, r) * 0.1), karst: 0, volcanic: 0 };
    }
    case 'rolling': {
      // Broad soft hills and vales (the one land that stays smooth).
      const hills = N.fbm(vx * 3.6 + 2400, vy * 3.6, vz * 3.6, 3) * 0.5 + 0.5;
      return { h: h + hills * hills * 0.55 * free, karst: 0, volcanic: 0 };
    }
    case 'karst': {
      // Steep round limestone towers over a low wet floor, sinkholes between.
      const t = N.at(x * 6 + 2500, y * 6, z * 6) + N.at(x * 15 + 2510, y * 15, z * 15) * 0.1;
      const tower = smooth(0.2, 0.25, t) * Math.min(1.2, 0.7 + (t - 0.2) * 2.5);
      const sink = smooth(-0.42, -0.5, t) * 0.15;
      return { h: flat(0.12 + h * 0.15, 1) + (tower - sink) * free, karst: smooth(0.15, 0.22, t), volcanic: 0 };
    }
    case 'volcanic': {
      // One great cone at the cell's middle, a sharp-rimmed caldera on top, lava benches down its flanks.
      const a = Math.acos(Math.max(-1, Math.min(1, x * cell.d[0] + y * cell.d[1] + z * cell.d[2])));
      const u = Math.max(0, 1 - a / 0.26);
      // (A broad cone with a wide crater, not a needle.)
      const flank = smooth(0, 1, u) ** 1.3 * 3 + steps(u, 4, 0.3) * 0.12;
      const crater = smooth(0.8, 0.86, u) * 0.75;
      return { h: flat(0.1 + h * 0.3, 0.8) + flank - crater, karst: 0, volcanic: smooth(0.05, 0.3, u) };
    }
    case 'wetland':
      return { h: flat(0.06, 0.7), karst: 0, volcanic: 0 };
    case 'plains': {
      // Wide flat grassland broken by kopjes: small steep rocky knolls.
      const k = N.at(x * 9 + 2600, y * 9, z * 9);
      return { h: flat(0.12 + h * 0.3, 0.6) + smooth(0.4, 0.47, k) * Math.min(0.4, 0.22 + (k - 0.4) * 1.5) * free, karst: 0, volcanic: 0 };
    }
    case 'folded': {
      // Folded hills: long parallel ridges side by side, steep-sided.
      const r = N.ridged(x * 7 + 840, y * 2.8, z * 7, 2);
      return { h: h + r * r * 0.7 * free, karst: 0, volcanic: 0 };
    }
  }
}

/** Rough landforms meet the sea in cliffs; gentle ones shelve into it. */
const STEEP_COAST: ReadonlySet<Landform> = new Set<Landform>(['mesa', 'canyon', 'alpine', 'karst', 'volcanic']);

/** The landforms' height at a place: the nearer cell's, blended with the next over the narrow edge band. */
function landformHeight(x: number, y: number, z: number, h: number, land: number, mountain: number, vx: number, vy: number, vz: number): { h: number; karst: number; volcanic: number } {
  const k = cellAt(x, y, z);
  const one = (c: Cell): { h: number; karst: number; volcanic: number } => {
    const f = formHeight(c.form, c, x, y, z, h, mountain, vx, vy, vz);
    const coast = STEEP_COAST.has(c.form) ? smooth(0, 0.02, land) : smooth(0, 0.07, land);
    return { h: h + (f.h - h) * coast, karst: f.karst * coast, volcanic: f.volcanic * coast };
  };
  const a = one(k.a), w = k.hw;
  if (w > 0.999 || k.a.form === k.b.form) return a;
  const b = one(k.b);
  return { h: a.h * w + b.h * (1 - w), karst: a.karst * w + b.karst * (1 - w), volcanic: a.volcanic * w + b.volcanic * (1 - w) };
}

/** How much a place is a river delta, 0..1: near a wide river where it runs at about sea level. */
export function deltaAt(rn: { dist: number; width: number; level: number }): number {
  return (1 - smooth(0.25, 0.95, rn.dist)) * smooth(0.16, 0.26, rn.width) * (1 - smooth(0.03, 0.1, rn.level));
}

/** Which way a river's water runs at a place: downstream along the nearest channel, unit; null away from rivers. */
export function flowAt(d: Dir): V3 | null {
  const rn = riverAt(riverNet(), d);
  // (A spring pool has no current.)
  return rn && rn.k < RIVERS.bank && (rn.dir[0] || rn.dir[1] || rn.dir[2]) ? rn.dir : null;
}

/** How steeply a river falls at a place (height per world unit; rapids where it is steep), 0 away from rivers. */
export function rapidsAt(d: Dir): number {
  const rn = riverAt(riverNet(), d);
  return rn && rn.k < RIVERS.bank ? rn.steep : 0;
}

export type Surface = 'deep' | 'shallow' | 'sand' | 'soil' | 'rock' | 'snow';

/** Where snow starts at a place: lower where it is cold, higher where it is warm (world plan phase 8). */
export function snowLine(temp: number): number {
  return WORLD.snow + Math.max(-0.3, Math.min(0.8, (temp - 0.45) * 2.0));
}

/** What the ground is made of from its height and steepness (0 flat .. 1 vertical). */
export function surfaceOf(h: number, slope: number, mountain: number, jitter = 0, snow = WORLD.snow): Surface {
  if (h < -0.35) return 'deep';
  if (h < 0) return 'shallow';
  if (h < 0.07 + jitter * 0.04) return 'sand';
  if (h > snow + jitter * 0.3 && slope < 0.55) return 'snow';
  if (slope > 0.42 || (mountain > 0.35 && h > WORLD.rock + jitter * 0.4)) return 'rock';
  return 'soil';
}

/** Steepness at a direction (from the height a little way off in two directions). */
export function slopeAt(d: Dir, h = groundAt(d[0], d[1], d[2]).h): number {
  const e = 0.003;
  const [t, b] = frame(d);
  const ht = groundAt(...norm([d[0] + t[0] * e, d[1] + t[1] * e, d[2] + t[2] * e])).h;
  const hb = groundAt(...norm([d[0] + b[0] * e, d[1] + b[1] * e, d[2] + b[2] * e])).h;
  const run = e * WORLD.radius;
  const g = Math.hypot((ht - h) / run, (hb - h) / run);
  return 1 - 1 / Math.sqrt(1 + g * g);
}

// --- Life ----------------------------------------------------------------------------------------------

export type Kind = 'willow' | 'baobab' | 'pine' | 'fir' | 'oak' | 'birch' | 'blossom' | 'palm' | 'acacia' | 'jungle' | 'bush' | 'cactus' | 'succulent' | 'broadleaf' | 'waterfall' | 'grass' | 'drygrass' | 'reeds' | 'moss' | 'lily' | 'flower' | 'fern' | 'rock' | 'boulder' | 'crag' | 'cypress' | 'lavender' | 'coral';
export const KINDS: readonly Kind[] = ['willow', 'baobab', 'pine', 'fir', 'oak', 'birch', 'blossom', 'palm', 'acacia', 'jungle', 'bush', 'cactus', 'succulent', 'broadleaf', 'waterfall', 'grass', 'drygrass', 'reeds', 'moss', 'lily', 'flower', 'fern', 'rock', 'boulder', 'crag', 'cypress', 'lavender', 'coral'];
/** Kinds that grow from light (stones are there from the start). */
export const GROWS = (k: Kind): boolean => k !== 'rock' && k !== 'boulder' && k !== 'crag';
export const TREES: readonly Kind[] = ['willow', 'baobab', 'pine', 'fir', 'oak', 'birch', 'blossom', 'palm', 'acacia', 'jungle'];
/** Closest spacing within a kind's class (world units; 0 = no check). */
const SPACING: Readonly<Record<Kind, number>> = { willow: 0.16, baobab: 0.32, pine: 0.1, fir: 0.09, oak: 0.13, birch: 0.09, blossom: 0.13, palm: 0.15, acacia: 0.24, jungle: 0.2, bush: 0.07, cactus: 0.1, succulent: 0.07, broadleaf: 0.08, waterfall: 0.35, moss: 0, lily: 0.05, grass: 0, drygrass: 0, reeds: 0.04, flower: 0, fern: 0.05, rock: 0.07, boulder: 0.4, crag: 0.55, cypress: 0.08, lavender: 0.03, coral: 0.04 };
/** Size range of each kind (times its model). */
const SIZE: Readonly<Record<Kind, readonly [number, number]>> = { willow: [0.4, 0.62], baobab: [0.42, 0.62], pine: [0.34, 0.62], fir: [0.34, 0.62], oak: [0.34, 0.56], birch: [0.34, 0.56], blossom: [0.34, 0.52], palm: [0.42, 0.66], acacia: [0.4, 0.62], jungle: [0.45, 0.7], bush: [0.42, 0.8], cactus: [0.5, 1], succulent: [0.6, 1.2], broadleaf: [0.7, 1.3], waterfall: [1.7, 2.4], moss: [0.6, 1.2], lily: [0.6, 1.1], grass: [0.8, 1.5], drygrass: [0.8, 1.5], reeds: [0.6, 1.1], flower: [0.6, 1], fern: [0.5, 0.9], rock: [0.5, 1.4], boulder: [0.7, 1.25], crag: [0.8, 1.4], cypress: [0.28, 0.5], lavender: [0.7, 1.2], coral: [0.22, 0.45] };

/** How much a spot is each land a species can belong to (temperate without its boreal edge). */
export function placeOf(g: Ground): Record<Place, number> {
  const w = g.w;
  return { temperate: w.temperate * (1 - g.boreal), boreal: g.boreal, alpine: w.alpine, mediterranean: w.mediterranean, savanna: w.savanna, desert: w.desert, rainforest: w.rainforest, wetland: w.wetland, volcanic: g.volcanic, oasis: g.oasis, marsh: g.marsh, moor: g.moor, meadow: g.meadow };
}

export interface Spot {
  kind: Kind;
  variant: number;
  dir: V3;
  /** Ground height there. */
  h: number;
  size: number;
  yaw: number;
  /** Its own proportions (world plan phase 7): height and width (times its size), a lean (shear, x and z) and a
   * colour shift (-1 cool and deep .. 1 warm and light; neighbours share most of it). */
  tall: number;
  wide: number;
  /** Width the other way (times its size): crowns are lopsided, not round. */
  deep: number;
  lean: readonly [number, number];
  tone: number;
}

type Chances = [Kind, number][];
/** Stones are not placed (owner 2026-12-16); kept as a set so they are easy to bring back. */
const NO_STONES: ReadonlySet<Kind> = new Set<Kind>(['rock', 'boulder', 'crag']);

/** Beside a river or lake, or in marsh or wetland. */
const byWater = (g: Ground): boolean => g.bank > 0.25 || g.level > 0.001 || g.marsh > 0.3 || g.w.wetland > 0.4;

/** Each biome's plants on open soil (`tree`: how wooded the place is, `woods` 0..1, `high` 0..1 up the hills). */
function soilLife(b: Biome, tree: number, woods: number, high: number, g: Ground): Chances {
  // (Reeds only by fresh water or marsh, not on a dry sea beach: polish plan E.)
  const wetFoot: Chances = g.h < 0.12 && byWater(g) ? [['reeds', 0.12]] : [];
  switch (b) {
    case 'alpine':
      if (g.meadow > 0.2) return [['fir', tree * 0.2 * (1 - g.meadow)], ['grass', 0.3], ['flower', 0.08 + 0.22 * g.meadow], ['moss', 0.06], ['rock', 0.05], ['boulder', 0.012]];
      return [['fir', g.h < WORLD.snow ? tree * 0.55 : 0], ['pine', tree * 0.15], ['bush', 0.05], ['grass', 0.25], ['moss', 0.12], ['flower', 0.05], ['rock', 0.08], ['boulder', 0.012]];
    case 'rainforest':
      return [...wetFoot, ['jungle', 0.3 + tree * 0.2], ['palm', 0.05], ['blossom', 0.03], ['broadleaf', 0.26], ['bush', 0.14], ['fern', 0.22], ['flower', 0.1], ['grass', 0.06], ['moss', 0.05]];
    case 'savanna':
      return [['baobab', 0.022 + tree * 0.02], ['acacia', 0.05 + tree * 0.1], ['bush', 0.03], ['drygrass', 0.75], ['flower', 0.02], ['rock', 0.015], ['boulder', 0.004]];
    case 'desert':
      return [['cactus', 0.08], ['succulent', 0.06], ['drygrass', 0.012], ['rock', 0.09], ['boulder', 0.016]];
    case 'wetland':
      return [['reeds', 0.32], ['moss', 0.18], ['fern', 0.14], ['grass', 0.2], ['birch', tree * 0.15], ['willow', 0.02 + tree * 0.1], ['bush', 0.07], ['flower', 0.06]];
    case 'mediterranean':
      return [['cypress', 0.06 + tree * 0.14], ['oak', tree * 0.06], ['bush', 0.14], ['lavender', 0.24], ['flower', 0.05], ['drygrass', 0.16], ['rock', 0.1], ['boulder', 0.018]];
    case 'coral':
      return [...wetFoot, ['palm', 0.05 + tree * 0.1], ['bush', 0.07], ['broadleaf', 0.05], ['grass', 0.14], ['flower', 0.08], ['succulent', 0.02], ['rock', 0.07], ['boulder', 0.012]];
    default:
      // Moorland: heather (lavender), grass and tors, trees only in its sheltered folds.
      if (g.moor > 0.3) return [['pine', tree * 0.25 * (1 - g.moor)], ['birch', tree * 0.1 * (1 - g.moor)], ['lavender', 0.2 * g.moor], ['grass', 0.3], ['bush', 0.05], ['moss', 0.05], ['rock', 0.04 * g.moor], ['boulder', 0.008 * g.moor]];
      return [...wetFoot, ['pine', tree * (0.05 + 0.6 * high)], ['oak', tree * (1 - high) * 0.65], ['birch', tree * (1 - high) * 0.25], ['blossom', tree * (1 - high) * 0.08], ['bush', 0.06 + 0.12 * woods], ['fern', 0.12 * woods], ['grass', 0.36 * (1 - woods * 0.6)], ['flower', 0.24 * (1 - woods)], ['rock', 0.02], ['boulder', 0.003]];
  }
}

/** Sun-lovers do better where the sun is strong; ferns and moss in shade (woods, far from the equator). */
const SUN_LOVERS: ReadonlySet<Kind> = new Set<Kind>(['baobab', 'grass', 'drygrass', 'flower', 'acacia', 'palm', 'cactus', 'succulent', 'blossom', 'lavender', 'cypress']);
const SHADE_LOVERS: ReadonlySet<Kind> = new Set<Kind>(['fern', 'moss', 'broadleaf']);

/** What could grow at a place: kinds and their chances (the rest stays bare), blended over its biomes. */
export function chances(s: Surface, g: Ground): Chances {
  if (g.biome === 'ice') return [];
  if (s === 'deep') return [];
  // A reef: coral and stones on the warm sea's shallow floor.
  if (s === 'shallow' && g.w.coral > 0.5) return g.h > -0.3 ? [['coral', g.h < -0.07 ? 0.3 : 0], ['rock', 0.03]] : [];
  if (s === 'shallow') return g.w.wetland > 0.3 && g.h > -0.15 ? [['lily', 0.3 * g.w.wetland], ['reeds', g.h > -0.06 ? 0.15 : 0]] : [];
  // (Bare rock faces are not sprinkled with stones: they gather in outcrops and scree, by the outcrop gate.)
  // (Owner: shrubs up the high mountains too, thinning toward the snow.)
  const below = 1 - smooth(snowLine(g.temp) - 0.4, snowLine(g.temp), g.h);
  if (s === 'rock') return [['rock', 0.09], ['boulder', 0.012], [g.w.alpine > 0.5 ? 'fir' : 'pine', g.h < WORLD.snow ? 0.05 : 0], ['bush', 0.1 * below * (1 - g.w.desert)], ['grass', 0.04], ['moss', 0.04 * g.moist], ['cactus', 0.03 * g.w.desert], ['succulent', 0.03 * g.w.desert + 0.03 * below]];
  if (s === 'snow') return [];
  const sum = new Map<Kind, number>();
  const add = (list: Chances, k: number): void => {
    for (const [kind, p] of list) sum.set(kind, (sum.get(kind) ?? 0) + p * k);
  };
  if (s === 'sand') {
    const dry = g.w.desert + g.w.savanna;
    add([['drygrass', 0.1], ['cactus', 0.03], ['succulent', 0.03], ['rock', 0.02]], dry);
    add([['palm', 0.06], ['grass', 0.05]], g.w.rainforest);
    add([['palm', 0.08], ['grass', 0.06], ['bush', 0.03], ['rock', 0.04]], g.w.coral);
    add([['grass', 0.08], ['reeds', g.h < 0.04 && byWater(g) ? 0.2 : 0], ['rock', 0.03]], Math.max(0, 1 - dry - g.w.rainforest - g.w.coral));
    return [...sum];
  }
  const woods = smooth(0.5, 0.62, g.forest);
  const tree = 0.08 + 0.5 * woods;
  const high = smooth(0.5, 1.2, g.h);
  for (const b of BIOMES) if (g.w[b] > 0.02) add(soilLife(b, tree, woods, high, g), g.w[b]);
  for (const [k, p] of sum) {
    if (SUN_LOVERS.has(k)) sum.set(k, p * (0.7 + 0.6 * g.sun));
    else if (SHADE_LOVERS.has(k)) sum.set(k, p * (1.3 - 0.6 * g.sun) * (0.7 + 0.6 * woods));
  }
  // Ecotones (terrain roadmap v2, section 5): where two biomes meet, the edge has its own look.
  const e = ecotone(g);
  for (const [k, p] of sum) {
    let m = 1;
    // Forest to grassland: trees only in scattered groves, scrub between.
    if (TREES.includes(k)) m *= 1 - e.edgeFG * (1 - e.grove);
    if (k === 'bush') m *= 1 + e.edgeFG * 0.8;
    // Savanna to desert: shrubs and grass gather along the dry washes, bare between.
    if (k === 'bush' || k === 'drygrass' || k === 'acacia' || k === 'succulent') m *= 1 - e.edgeSD + e.edgeSD * (0.35 + 1.8 * e.wash);
    // Rainforest to dry country: lush in the wet valleys, thin on the dry ridges.
    if (k === 'jungle' || k === 'broadleaf' || k === 'fern' || k === 'palm') m *= 1 - e.edgeRD + e.edgeRD * (0.25 + 0.95 * e.valley);
    if (m !== 1) sum.set(k, p * m);
  }
  // Regional variants (roadmap v2, section 4): each its own plant mix, fading in over the usual one.
  const warm = smooth(0.45, 0.6, g.temp);
  const mixes: [number, Chances][] = [
    [g.boreal, [['fir', 0.08 + tree * 0.6], ['pine', tree * 0.3], ['birch', tree * 0.12], ['moss', 0.2], ['fern', 0.08], ['grass', 0.1], ['rock', 0.05], ['boulder', 0.008]]],
    [g.cloud, [['jungle', 0.35], ['broadleaf', 0.3], ['fern', 0.4], ['moss', 0.3], ['flower', 0.06]]],
    // (Mangrove stand-in: drooping willows over the warm flats; salt marsh is reeds and grass.)
    [g.marsh, [['reeds', 0.3], ['grass', 0.2], ['willow', 0.12 * warm], ['jungle', 0.05 * warm], ['flower', 0.03 * (1 - warm)]]],
    [g.foreland, [['moss', 0.2], ['grass', 0.12], ['rock', 0.1], ['boulder', 0.03], ['bush', 0.03], ['fir', 0.02]]],
    [g.oasis, [['palm', 0.28], ['grass', 0.3], ['bush', 0.08], ['reeds', 0.12], ['flower', 0.06]]],
    [g.karst, [['jungle', 0.12], ['broadleaf', 0.12], ['bush', 0.1], ['fern', 0.1], ['rock', 0.06], ['grass', 0.15]]],
    [g.volcanic, [['fern', 0.12], ['moss', 0.12], ['grass', 0.12], ['bush', 0.05], ['rock', 0.08], ['boulder', 0.02]]],
  ];
  for (const [v, list] of mixes) {
    if (v <= 0.05) continue;
    for (const [k, p] of sum) sum.set(k, p * (1 - v * 0.75));
    add(list, v);
  }
  return [...sum];
}

/**
 * The edge zones between biome pairs (terrain roadmap v2, section 5), each 0..1 (1 where the two are even), and
 * where in them life gathers: `grove` (clumps of wood), `wash` (winding dry stream lines), `valley` (wet low ground).
 */
export function ecotone(g: Ground): { edgeFG: number; edgeSD: number; edgeRD: number; grove: number; wash: number; valley: number } {
  const pair = (a: number, b: number): number => Math.sqrt(Math.min(1, 2 * Math.min(a, b) / Math.max(0.2, a + b)));
  return {
    edgeFG: pair(g.w.temperate, g.w.savanna + g.w.mediterranean),
    edgeSD: pair(g.w.savanna, g.w.desert),
    edgeRD: pair(g.w.rainforest, g.w.savanna + g.w.mediterranean + g.w.desert),
    grove: smooth(0.56, 0.68, g.forest),
    // (The woodland noise crossing its middle traces long winding lines.)
    wash: 1 - smooth(0.015, 0.07, Math.abs(g.forest - 0.5)),
    valley: Math.max(g.bank, 1 - smooth(0.15, 0.55, g.h)),
  };
}

/** The planet's grid of cells (latitude rows, longitude columns): plants are made and drawn cell by cell. */
export const GRID = { rows: 64, cols: 128 };

export function cellOf(d: Dir): number {
  const lat = Math.asin(Math.max(-1, Math.min(1, d[1])));
  const lon = Math.atan2(d[2], d[0]);
  const row = Math.min(GRID.rows - 1, Math.floor(((lat + Math.PI / 2) / Math.PI) * GRID.rows));
  const c = Math.min(GRID.cols - 1, Math.floor(((lon + Math.PI) / (Math.PI * 2)) * GRID.cols));
  return row * GRID.cols + c;
}

/** A cell's centre direction. */
export function cellCentre(cell: number): V3 {
  const lat = ((Math.floor(cell / GRID.cols) + 0.5) / GRID.rows) * Math.PI - Math.PI / 2;
  const lon = (((cell % GRID.cols) + 0.5) / GRID.cols) * Math.PI * 2 - Math.PI;
  return [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
}

/**
 * The plants and stones of one cell (always the same for the same cell): random places at `perArea` tries per
 * square unit of ground, each kept or not by the chances of its ground; trees, bushes and stones keep their
 * distance from their own class within the cell.
 */
export function scatterCell(cell: number, perArea: number, variants: Readonly<Record<Kind, number>>): Spot[] {
  const rand = seeded(cell * 7919 + WORLD.seed);
  const row = Math.floor(cell / GRID.cols);
  const col = cell % GRID.cols;
  const lat0 = (row / GRID.rows) * Math.PI - Math.PI / 2;
  const lat1 = ((row + 1) / GRID.rows) * Math.PI - Math.PI / 2;
  const lon0 = (col / GRID.cols) * Math.PI * 2 - Math.PI;
  const dLon = (Math.PI * 2) / GRID.cols;
  const area = WORLD.radius * WORLD.radius * dLon * (Math.sin(lat1) - Math.sin(lat0));
  const tries = Math.round(area * perArea);
  const out: Spot[] = [];
  const hash = new SphereHash(0.05 * (10 / WORLD.radius));
  for (let i = 0; i < tries; i++) {
    const z = Math.sin(lat0) + rand() * (Math.sin(lat1) - Math.sin(lat0));
    const a = lon0 + rand() * dLon;
    const r = Math.sqrt(Math.max(0, 1 - z * z));
    const d: V3 = [Math.cos(a) * r, z, Math.sin(a) * r];
    const g = groundAt(d[0], d[1], d[2]);
    const pick0 = rand(), size = rand(), yaw = rand(), vr = rand();
    if (g.h < (g.w.coral > 0.5 ? -0.3 : -0.15)) continue;
    // Nothing grows in rivers and lakes above sea level.
    if (g.level > 0.02 && g.h < g.level) continue;
    // Waterfalls only in the mountains or off high ground (owner: far fewer, only big elevation changes).
    let fall = g.h > 0.6 && (g.mountain > 0.15 || g.h > 1.0) && rand() < 0.006 ? waterfallSite(d, g.h) : null;
    // Only where the water can really be traced down a cliff to the water below.
    if (fall !== null && fallCourse(d) === null) fall = null;
    if (fall !== null && hash.near(d, 4 / WORLD.radius, (id) => out[id]!.dir, (id) => out[id]!.kind === 'waterfall') === false) {
      out.push({ kind: 'waterfall', variant: Math.floor(vr * variants.waterfall), dir: d, h: g.h, size: 1.7 + 0.7 * size, yaw: fall, tall: 1, wide: 1, deep: 1, lean: [0, 0], tone: 0 });
      hash.add(d, out.length - 1);
      continue;
    }
    const slope = slopeAt(d, g.h);
    const s = surfaceOf(g.h, slope, g.mountain, hash3(Math.floor(d[0] * 700), Math.floor(d[1] * 700), Math.floor(d[2] * 700)) - 0.5, snowLine(g.temp));
    const crop = g.h >= 0 ? outcrop(d, slope, g) : 0;
    let pick = pick0;
    let kind: Kind | null = null;
    for (const [k, p] of chances(s, g)) {
      if (pick < p) {
        kind = k;
        break;
      }
      pick -= p;
    }
    // Crags (polish plan H): rock outcrops standing out of steep ground, so mountains and cliffs look carved.
    if (g.h > 0.05 && s !== 'snow' && g.biome !== 'ice' && rand() < 0.25 * smooth(0.5, 0.8, slope)) kind = 'crag';
    // Stones gather in outcrops (at the foot of slopes, along river banks, in patches), not sprinkled evenly.
    if (kind === 'rock' || kind === 'boulder') {
      if (rand() > 0.15 + 0.85 * crop) continue;
    } else if (!kind && crop > 0.55 && rand() < 0.12 * crop) kind = crop > 0.85 && rand() < 0.2 + 0.3 * smooth(0.05, 0.3, g.mountain) ? 'boulder' : 'rock';
    // Woods gather (world plan phase 7): trees in groves with meadows between, fewer on steep slopes, and lining
    // the rivers (an oasis's palms in the desert). A tree that falls in a clearing becomes the meadow's grass.
    const wood = grove(d);
    if (kind && TREES.includes(kind)) {
      // (Few lone trees in the clearings, thinner on steep faces and on exposed high ground.)
      const keep = (0.04 + 1.06 * wood) * (1 - 0.7 * smooth(0.3, 0.55, slope)) * (1 - 0.6 * smooth(0.7, 1.3, g.h)) + 0.6 * g.bank;
      if (rand() > keep) kind = s === 'soil' ? meadowOf(g, rand()) : null;
    } else if (!kind && g.bank > 0.25 && g.h >= 0 && rand() < 0.22 * g.bank) kind = bankTree(g, rand());
    if (!kind) continue;
    // (No loose stones, boulders or crags: owner 2026-12-16, too big, too many and ugly. Their models stay in Models.ts.)
    if (NO_STONES.has(kind)) continue;
    // Grass, flowers and lowland shrubs lie in drifts with bare ground between, thinner under the woods, fuller by the water.
    if ((CARPET.has(kind) || (kind === 'bush' && s !== 'rock')) && hash3(Math.floor(d[0] * 5e4), Math.floor(d[1] * 5e4), Math.floor(d[2] * 5e4), 21) > 0.18 + 0.95 * drift(d) * (1 - 0.6 * wood) + 0.4 * g.bank) continue;
    const gap = SPACING[kind] / WORLD.radius;
    const cls = classOf(kind);
    if (gap > 0 && hash.near(d, gap, (id) => out[id]!.dir, (id) => SPACING[out[id]!.kind] > 0 && classOf(out[id]!.kind) === cls)) continue;
    const [lo, hi] = SIZE[kind];
    const n = variants[kind];
    // A species of this kind that grows in this land (Species.ts); neighbouring flowers share one (patches).
    const patch = Math.min(0.999, Math.max(0, N.at(d[0] * 14 + 3, d[1] * 14, d[2] * 14) * 0.6 + 0.5));
    const sp = chooseVariant(kind, placeOf(g), kind === 'flower' ? patch : vr, kind === 'flower' ? vr : hash3(Math.round(d[0] * 1e5), Math.round(d[1] * 1e5), Math.round(d[2] * 1e5), 17));
    const variant = sp >= 0 ? Math.min(n - 1, sp) : Math.floor(vr * n);
    // Stones are bigger in the heart of an outcrop, smaller at its edge.
    const big = kind === 'rock' || kind === 'boulder' ? 0.7 + 0.6 * crop : 1;
    const form = formOf(kind, d, wood);
    // Desert and savanna stones are warm sandstone.
    if (kind === 'rock' || kind === 'boulder') form.tone = Math.min(1, form.tone + 1.2 * (g.w.desert + 0.5 * g.w.savanna + 0.3 * g.w.mediterranean));
    out.push({ kind, variant: Math.max(0, variant), dir: d, h: g.h, size: (lo + (hi - lo) * size) * big, yaw: yaw * Math.PI * 2, ...form });
    if (gap > 0) hash.add(d, out.length - 1);
  }
  return out;
}

const CARPET: ReadonlySet<Kind> = new Set<Kind>(['grass', 'drygrass', 'flower']);

/** Where the meadow plants drift together: 0 bare .. 1 thick (patches a little smaller than the groves). */
function drift(d: Dir): number {
  return smooth(-0.1, 0.25, N.at(d[0] * 20 + 520, d[1] * 20, d[2] * 20));
}

/** Groves and clearings: 0 open meadow .. 1 the heart of a wood (a noise field finer than the biomes' woods). */
export function grove(d: Dir): number {
  // (A finer octave frays the woods' edges, so no forest has a smooth outline.)
  // (Broad enough to read as woods and clearings from the camera: about two units across.)
  return smooth(-0.12, 0.2, N.at(d[0] * 9 + 500, d[1] * 9, d[2] * 9) + N.at(d[0] * 30 + 510, d[1] * 30, d[2] * 30) * 0.25);
}

/** What grows in a clearing instead of a tree. */
function meadowOf(g: Ground, r: number): Kind {
  if (g.w.desert + g.w.savanna + g.w.mediterranean > 0.5) return 'drygrass';
  if (g.w.rainforest > 0.5) return r < 0.5 ? 'fern' : 'broadleaf';
  return r < 0.3 ? 'flower' : 'grass';
}

/** The tree that lines a river in each biome. */
function bankTree(g: Ground, r: number): Kind | null {
  if (g.biome === 'ice') return null;
  if (r < 0.35) return 'bush';
  // (Temperate and wetland rivers: weeping willows as often as birches.)
  if ((g.biome === 'temperate' || g.biome === 'wetland') && r < 0.68) return 'willow';
  const k: Record<Biome, Kind> = { ice: 'fir', alpine: 'fir', temperate: 'birch', rainforest: 'jungle', savanna: 'acacia', desert: 'palm', wetland: 'birch', mediterranean: 'cypress', coral: 'palm' };
  return k[g.biome];
}

/**
 * A plant's own proportions and colour (world plan phase 7), so no two trees of a model look alike: trees taller in
 * the heart of a wood than at its edge, some leaning; colours drifting by region (warmer or cooler woods).
 */
export function formOf(kind: Kind, d: Dir, wood: number): Pick<Spot, 'tall' | 'wide' | 'deep' | 'lean' | 'tone'> {
  const a = hash3(Math.floor(d[0] * 9e4), Math.floor(d[1] * 9e4), Math.floor(d[2] * 9e4), 11), b = hash3(Math.floor(d[0] * 9e4), Math.floor(d[1] * 9e4), Math.floor(d[2] * 9e4), 12);
  const tone = Math.max(-1, Math.min(1, N.at(d[0] * 7 + 300, d[1] * 7, d[2] * 7) * 2.2 + (a - 0.5) * 0.6));
  // Stones: flat slabs to tall blocks, tipped a little, and greyer or warmer by region.
  // (Upright, never tipped: a tipped stone shows its underside.)
  if (kind === 'rock' || kind === 'boulder') return { tall: 0.6 + 0.35 * a, wide: 0.85 + 0.4 * b, deep: 0.85 + 0.4 * a, lean: [0, 0], tone: tone * 0.6 };
  if (kind === 'waterfall' || kind === 'flower' || kind === 'coral') return { tall: 1, wide: 1, deep: 1, lean: [0, 0], tone: 0 };
  if (!TREES.includes(kind) && kind !== 'cypress') return { tall: 0.85 + 0.3 * a, wide: 0.85 + 0.3 * b, deep: 0.85 + 0.3 * a, lean: [0, 0], tone };
  const lean = b < 0.25 ? (b - 0.125) * 0.5 : 0;
  return { tall: (0.82 + 0.34 * a) * (0.9 + 0.2 * wood), wide: 0.85 + 0.3 * b, deep: 0.8 + 0.4 * ((a * 7.3) % 1), lean: [lean, (a - 0.5) * 0.06], tone };
}

/**
 * How much a place is a rocky outcrop (0..1, world plan phase 5): patches from a noise field, more at the foot of
 * slopes and cliffs (moderately steep ground) and along river banks, so stones gather where the land explains them.
 */
export function outcrop(d: Dir, slope: number, g: Ground): number {
  const patch = smooth(0.12, 0.42, N.at(d[0] * 11 + 200, d[1] * 11, d[2] * 11));
  const foot = smooth(0.12, 0.3, slope) * (1 - smooth(0.45, 0.7, slope));
  const bank = g.river > 0.05 && g.river < 0.9 ? smooth(0.05, 0.4, g.river) * 0.8 : 0;
  // (Terrain brief, geology.) Patches form on rough ground (slopes, mountain flanks and their foothills), seldom
  // on flat grassland.
  const rough = Math.max(smooth(0.05, 0.18, slope), smooth(0.02, 0.2, g.mountain));
  return Math.min(1, patch * (0.25 + 0.6 * rough) + foot * 0.6 + bank);
}

/**
 * A waterfall site: on a cliff face above water (a river, lake or the sea a little way off and clearly lower).
 * Returns the yaw that points the fall's +x downhill, or null. Cliffs only; level ground never has one.
 */
function waterfallSite(d: Dir, h: number): number | null {
  if (slopeAt(d, h) < 0.4) return null;
  const [t, b] = frame(d);
  let low = h, best = -1, lowLevel = 0, lowWet = false;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2, e = 0.04;
    const n = norm([d[0] + (t[0] * Math.cos(a) + b[0] * Math.sin(a)) * e, d[1] + (t[1] * Math.cos(a) + b[1] * Math.sin(a)) * e, d[2] + (t[2] * Math.cos(a) + b[2] * Math.sin(a)) * e]);
    const g = groundAt(n[0], n[1], n[2]);
    if (g.h < low) {
      low = g.h;
      best = a;
      lowLevel = g.level;
      lowWet = g.h <= g.level;
    }
  }
  // Clearly above water below: the sea, a river or a lake (at its own height).
  if (best < 0 || !lowWet || h - lowLevel < 0.6) return null;
  // The instance's +x is the frame's first tangent turned by its yaw about up; ours is the first tangent of the demo's own frame.
  const up = d;
  const ref: V3 = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const t0 = norm(cross(up, ref));
  const v: V3 = [t[0] * Math.cos(best) + b[0] * Math.sin(best), t[1] * Math.cos(best) + b[1] * Math.sin(best), t[2] * Math.cos(best) + b[2] * Math.sin(best)];
  const side = cross(up, t0);
  return Math.atan2(v[0] * side[0] + v[1] * side[1] + v[2] * side[2], v[0] * t0[0] + v[1] * t0[1] + v[2] * t0[2]);
}

export interface FallCourse {
  /** Points from the stream's start, over the lip, down to the water: unit direction and height of the water there. */
  dirs: V3[];
  hs: number[];
  /** Index of the lip (points before it are the stream on top). */
  lip: number;
  /** Downhill, along the ground at the lip. */
  down: V3;
}

/**
 * A waterfall's course at a site (null if it is no site): a short stream on the top running to the lip, then the
 * water arcing out and falling, kept just off the cliff, until it meets the water below.
 */
export function fallCourse(d: Dir): FallCourse | null {
  const h0 = groundAt(d[0], d[1], d[2]).h;
  if (waterfallSite(d, h0) === null) return null;
  const [t, b] = frame(d);
  // The steepest way down, finer than the site check.
  let down: V3 = t, low = Infinity;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const v: V3 = [t[0] * Math.cos(a) + b[0] * Math.sin(a), t[1] * Math.cos(a) + b[1] * Math.sin(a), t[2] * Math.cos(a) + b[2] * Math.sin(a)];
    const p = norm([d[0] + v[0] * 0.02, d[1] + v[1] * 0.02, d[2] + v[2] * 0.02]);
    const hh = groundAt(p[0], p[1], p[2]).h;
    if (hh < low) {
      low = hh;
      down = v;
    }
  }
  const at = (s: number): V3 => norm([d[0] + down[0] * s, d[1] + down[1] * s, d[2] + down[2] * s]);
  const dirs: V3[] = [], hs: number[] = [];
  // The stream: 0.4 units up the top, on the ground.
  for (let k = 6; k > 0; k--) {
    const p = at((-k / 6) * (0.4 / WORLD.radius));
    dirs.push(p);
    hs.push(Math.max(groundAt(p[0], p[1], p[2]).h, h0 - 0.02) + 0.012);
  }
  const lip = dirs.length;
  // The fall: thrown out a little, then dropping; never inside the cliff.
  const step = 0.025 / WORLD.radius;
  let landed = false;
  for (let k = 0; k < 120; k++) {
    const s = k * step, x = s * WORLD.radius;
    const p = at(s);
    const gp = groundAt(p[0], p[1], p[2]), g = gp.h;
    let y = Math.max(h0 + 0.012 - 9 * x * x, g + 0.06);
    if (g <= gp.level && y <= gp.level + 0.005) {
      dirs.push(p);
      hs.push(Math.min(gp.level + 0.005, hs[hs.length - 1]!));
      landed = true;
      break;
    }
    y = Math.min(y, hs[hs.length - 1]!);
    dirs.push(p);
    hs.push(y);
  }
  // Landed in water clearly below (a river or lake up high can be close under the lip: no fall then).
  if (!landed || hs[lip]! - hs[hs.length - 1]! < 0.55) return null;
  // A real fall drops steeply: a long ribbon sliding down a slope is a stream, not a waterfall.
  const drop = hs[lip]! - hs[hs.length - 1]!, run = (hs.length - 1 - lip) * step * WORLD.radius;
  if (run > drop * 1.1 + 0.1) return null;
  return { dirs, hs, lip, down };
}

const classOf = (k: Kind): string => (TREES.includes(k) ? 'tree' : k === 'rock' || k === 'boulder' ? 'stone' : k);

function seeded(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Light (0..1) at a direction from the sunlit spot's direction: full in the core, soft to nothing at the edge. */
export function lightAt(sun: Dir, p: Dir): number {
  const d = sun[0] * p[0] + sun[1] * p[1] + sun[2] * p[2];
  const dist = Math.acos(Math.min(1, Math.max(-1, d))) * WORLD.radius;
  if (dist >= WORLD.light) return 0;
  const core = WORLD.light * WORLD.core;
  if (dist <= core) return 1;
  return 1 - smooth(core, WORLD.light, dist);
}

/** Growth (or soil life) after dt seconds at a light, at a rate: only up, never past 1. */
export const grow = (g: number, light: number, dt: number, rate = WORLD.grow): number => Math.min(1, g + Math.max(0, light) * rate * dt);

// --- Helpers -------------------------------------------------------------------------------------------

export function norm(a: Dir): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
export const cross = (a: Dir, b: Dir): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/** Two unit tangents at a direction (square to it and each other). */
export function frame(d: Dir): [V3, V3] {
  const t = norm(cross(Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], d));
  return [t, cross(d, t)];
}

/** A grid over the unit sphere's bounding cube, so neighbours are found without checking every point. */
export class SphereHash {
  private readonly cells = new Map<number, number[]>();
  constructor(private readonly cell: number) {}

  private key(x: number, y: number, z: number): number {
    const n = Math.ceil(2 / this.cell) + 3;
    const q = (v: number): number => Math.floor((v + 1) / this.cell) + 1;
    return (q(x) * n + q(y)) * n + q(z);
  }

  add(p: Dir, id: number): void {
    const k = this.key(p[0], p[1], p[2]);
    const list = this.cells.get(k);
    if (list) list.push(id);
    else this.cells.set(k, [id]);
  }

  /** Is any stored point (that `counts`) closer than `min` (chord length, at most the cell size) to p? */
  near(p: Dir, min: number, at: (id: number) => Dir, counts: (id: number) => boolean = () => true): boolean {
    const c = this.cell;
    for (let dx = -1; dx <= 1; dx++)
      for (let dy = -1; dy <= 1; dy++)
        for (let dz = -1; dz <= 1; dz++) {
          const list = this.cells.get(this.key(p[0] + dx * c, p[1] + dy * c, p[2] + dz * c));
          if (!list) continue;
          for (const id of list) {
            const q = at(id);
            if ((q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2 < min * min && counts(id)) return true;
          }
        }
    return false;
  }
}
