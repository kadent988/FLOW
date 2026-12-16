/**
 * BREATHE world rules (owner 2026-12-15, second take: a small, stylized low-poly planet with real relief,
 * mountains, rivers, lakes and coasts; the cursor is a ray of sunlight that brings it back to life). Pure, no
 * drawing. Every number is a proposal.
 *
 * Directions are unit vectors from the planet's centre; heights are in world units above sea level (the
 * planet's radius is WORLD.radius). The ground starts dry; light makes soil green and plants grow. No resets.
 */
import { buildRivers, lakeAt, riverAt, RIVERS, type RiverNet } from './Rivers.js';
export type Dir = readonly [number, number, number];
export type V3 = [number, number, number];

export const WORLD = {
  radius: 18,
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
    return lerp(w,
      lerp(v, lerp(u, grad(p[AA]!, x, y, z), grad(p[BA]!, x - 1, y, z)), lerp(u, grad(p[AB]!, x, y - 1, z), grad(p[BB]!, x - 1, y - 1, z))),
      lerp(v, lerp(u, grad(p[AA + 1]!, x, y, z - 1), grad(p[BA + 1]!, x - 1, y, z - 1)), lerp(u, grad(p[AB + 1]!, x, y - 1, z - 1), grad(p[BB + 1]!, x - 1, y - 1, z - 1))));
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
const lerp = (t: number, a: number, b: number): number => a + t * (b - a);
function grad(h: number, x: number, y: number, z: number): number {
  const k = h & 15;
  const u = k < 8 ? x : y;
  const v = k < 4 ? y : k === 12 || k === 14 ? x : z;
  return ((k & 1) === 0 ? u : -u) + ((k & 2) === 0 ? v : -v);
}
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
}

/** Each biome's soil fertility (how fast life takes there, before plants enrich it). */
const FERTILE: Readonly<Weights> = { ice: 0, alpine: 0.35, temperate: 0.7, rainforest: 0.85, savanna: 0.45, desert: 0.2, wetland: 0.8, mediterranean: 0.5, coral: 0.6 };
const SEA: Weights = { ice: 0, alpine: 0, temperate: 1, rainforest: 0, savanna: 0, desert: 0, wetland: 0, mediterranean: 0, coral: 0 };
/** Warm shallow seas (owner brief 2026-12-15: a coral coastline) lie in the tropics; the rest is plain sea. */
const REEF: Weights = { ...SEA, temperate: 0, coral: 1 };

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
  // (Squared: the strongest climate takes over sooner, with a narrower blend between.)
  for (const b of BIOMES) sum += w[b] *= w[b];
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
  const coast = 0.4 + N.fbm(x * 3.3 + 420, y * 3.3, z * 3.3, 3) * 0.24;
  return { cap: smooth(coast + 0.34, coast + 0.18, r), land: smooth(coast + 0.035, coast - 0.035, r), r, coast };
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

function shape(x: number, y: number, z: number): { h: number; land: number; mountain: number; detail: number; cap: number } {
  // A warped domain, so coasts wind rather than follow the noise grid.
  const wx = x + 0.22 * N.at(x * 2.1 + 5.2, y * 2.1, z * 2.1);
  const wy = y + 0.22 * N.at(x * 2.1, y * 2.1 + 9.7, z * 2.1);
  const wz = z + 0.22 * N.at(x * 2.1, y * 2.1, z * 2.1 + 3.1);
  const polarIce = polarAt(x, y, z);
  const cap = polarIce.cap;
  const land = N.fbm(wx * 1.05, wy * 1.05, wz * 1.05, 4) + 0.02;
  // Fine relief kept small (world plan phase 5: large forms first, little high-frequency bumpiness).
  const detail = N.fbm(x * 16, y * 16, z * 16, 2) * 0.02 + N.at(x * 45, y * 45, z * 45) * 0.004;
  if (land < 0) {
    let h = Math.max(-1.4, land * 2.6) + detail;
    if (cap > 0) h += (iceAt(x, y, z, polarIce) + detail * 0.3 - h) * cap;
    // (Under the ice it counts as ground, so it gets the ice's colour and climate.)
    return { h, land: cap > 0.5 ? 0.001 : land, mountain: 0, detail, cap };
  }
  const plain = smooth(0, 0.1, land) * 0.14 + land * 0.42;
  // A second, finer warp on top of the first, for the regions and hills: no shape follows the noise's own grid.
  const vx = wx + 0.08 * N.at(wx * 4.3 + 610, wy * 4.3, wz * 4.3);
  const vy = wy + 0.08 * N.at(wx * 4.3, wy * 4.3 + 615, wz * 4.3);
  const vz = wz + 0.08 * N.at(wx * 4.3, wy * 4.3, wz * 4.3 + 620);
  // Large regions (terrain brief, foundation): broad uplands with gently sloping edges and flat-ish tops, low
  // basins, and plains between. Their edges run over a wide band of the noise, so the land rises gradually.
  const region = N.fbm(vx * 0.9 + 600, vy * 0.9, vz * 0.9, 3);
  const upland = smooth(0.06, 0.34, region) * smooth(0.02, 0.14, land);
  const basin = smooth(-0.08, -0.34, region);
  // Regions differ (world plan phase 8): flat plains here, rolling hill country there, low ridgelines between.
  const hilly = 0.6 + 1.0 * smooth(-0.3, 0.35, N.at(x * 1.7 + 210, y * 1.7, z * 1.7));
  // (Broad rolling hills: big soft forms, the finer octave kept low.)
  const hills = ((N.fbm(vx * 3.2 + 1.3, vy * 3.2, vz * 3.2, 2) * 0.5 + 0.5) * 0.5 + (N.at(vx * 7 + 2.6, vy * 7, vz * 7) * 0.5 + 0.5) * 0.08) * hilly * smooth(0, 0.12, land) * (1 - 0.6 * basin);
  // Mountain ranges (terrain brief, mountains): long connected chains along the zero lines of a warped noise
  // (wobbled by a finer one, so a range bends and one flank is steeper), broken into separate ranges by a
  // coverage field, none in the polar ice. The belt's wide falloff gives the foothills.
  const polar = 1 - smooth(0.6, 0.76, Math.abs(y));
  const beltN = Math.abs(N.at(vx * 0.85 + 700, vy * 0.85, vz * 0.85) + N.at(vx * 2.6 + 710, vy * 2.6, vz * 2.6) * 0.08);
  const cover = smooth(-0.16, 0.2, N.at(x * 0.8 + 720, y * 0.8, z * 0.8)) * smooth(0.03, 0.18, land) * polar;
  const range = (1 - smooth(0, 0.3, beltN)) * cover;
  const reach = (1 - smooth(0, 0.55, beltN)) * cover;
  // Within a range: ridged multifractal crests and the valleys between them, peaks rising and falling along the
  // chain, and smaller spurs branching off the main ridges.
  // Ridged crests softened by broad shoulders (a smooth dome), so faces slope instead of standing as walls.
  const dome = N.fbm(vx * 1.8 + 310, vy * 1.8, vz * 1.8, 2) * 0.5 + 0.5;
  // Main ridgelines along the massif, and the valleys between them, at a finer scale than the massif itself.
  const ridge = N.ridged(vx * 3.4 + 7, vy * 3.4, vz * 3.4, 2);
  const crest = ridge * 0.6 + dome * 0.4;
  const peaks = 0.55 + 0.9 * (N.at(vx * 2.6 + 730, vy * 2.6, vz * 2.6) * 0.5 + 0.5);
  const spurs = N.ridged(vx * 5 + 740, vy * 5, vz * 5, 2);
  const tall = 0.75 + 0.5 * (N.at(x * 0.9 + 330, y * 0.9, z * 0.9) * 0.5 + 0.5);
  // (Soft cap: the tallest peaks round off instead of rising as spikes.)
  const mountain = 1 - Math.exp(-1.4 * (range * range * (0.15 + 0.95 * crest) * peaks + range * spurs * spurs * 0.16));
  // Foothills: broad, rolling high country round each range, so peaks never rise straight out of a plain.
  const foot = reach * smooth(0.05, 0.25, land) * (N.fbm(vx * 2.2 + 33, vy * 2.2, vz * 2.2, 2) * 0.5 + 0.7) * 0.5;
  let h = plain + hills + foot + mountain * 2.1 * tall + detail;
  // Ridgelines and the valleys between them carved after the soft cap, so high massifs keep their structure.
  h += range * range * (ridge - 0.4) * 0.55 * tall;
  h += upland * 0.4 * (0.75 + 0.5 * (N.at(x * 2.4 + 630, y * 2.4, z * 2.4) * 0.5 + 0.5));
  h -= basin * Math.max(0, Math.min(0.2, h - 0.06));
  // Finer relief, between the hills and the surface grain: more in hill country, little in the basins.
  h += N.fbm(vx * 10 + 640, vy * 10, vz * 10, 2) * 0.035 * (0.5 + 0.5 * hilly) * (1 - 0.6 * basin) * smooth(0, 0.1, land);
  // (Smooth land, owner 2026-12-15: no low ridgelines, gullies or strata steps; they read as random ridges.)
  // Erosion-inspired shaping (owner 2026-12-15): drainage valleys cut into the high ground (deepest where it is
  // highest), broad and gentle.
  const drain = 1 - smooth(0.02, 0.25, Math.abs(N.at(wx * 3.4 + 55, wy * 3.4, wz * 3.4)));
  h -= drain * Math.max(0, h) * 0.2 * smooth(0.12, 0.5, h);
  // (No plateau steps: they made flat-topped towers with sheer sides.)
  if (cap > 0) h += (iceAt(x, y, z, polarIce) + detail * 0.3 - h) * cap;
  return { h, land, mountain, detail, cap };
}

// (Nothing runs off the ice caps: no rivers on the ice.)
/** Wide wet and dry regions, so each biome is big and clearly itself. */
const climateRain = (x: number, y: number, z: number): number => Math.max(0, Math.min(1, N.fbm(x * 1.25 + 80, y * 1.25, z * 1.25, 2) * 1.45 + 0.42));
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
    if (h > -0.15 && s.cap <= 0.5) {
      const rn = riverAt(riverNet(), [x, y, z]);
      if (rn && rn.k < RIVERS.bank) {
        river = (1 - smooth(0.7, 1.6, rn.k)) * smooth(0, 0.4, rn.grown) * smooth(-0.15, -0.02, h);
        // (Below low tide, 0.028 down, so the mouth never dries into a bar.)
        if (rn.k < 1.25) h = Math.min(h, -0.035 - 0.015 * (1 - (rn.k / 1.25) ** 2));
      }
    }
    return { h, mountain: 0, river, forest: 0, temp: 0.5, rain: 0.5, moist: 1, fert: 0, sun: 0.5, biome: tropic ? 'coral' : 'temperate', w: tropic ? REEF : SEA, level: 0, bank: 0 };
  }
  const { land, mountain } = s;
  let h = s.h;
  // (Rivers end at the ice caps' edge, as at the sea: the ice takes them in.)
  // Rivers (world plan phase 6): the channel's bed deepest at its middle, banks rising from just above the water
  // to the land; the water's own height (not sea level) wherever the channel or its banks are.
  const net = riverNet();
  const d: Dir = [x, y, z];
  const rn = s.cap > 0.5 ? null : riverAt(net, d);
  let river = 0, zone = 0, level = 0, near = 0;
  if (rn) {
    near = (1 - smooth(0.15, RIVERS.moist, rn.dist)) * smooth(0.06, 0.2, rn.width);
    if (rn.k < RIVERS.bank) {
      river = (1 - smooth(0.7, 1.6, rn.k)) * smooth(0, 0.4, rn.grown);
      zone = 1 - smooth(1, RIVERS.bank, rn.k);
      // The wet band reaches 1.25 half-widths; the banks rise from there. A fading source is barely wet.
      const q = rn.k / 1.25;
      const target = q < 1 ? rn.level + 0.004 - (rn.depth + 0.004) * (1 - q * q) : rn.level + 0.012 + (q - 1) * (q - 1) * 0.15;
      h = Math.min(h, target);
      // Beyond the wet band the bank never dips under the water (inland): a low bank rises to just above it,
      // fading back to the land by the banks' reach, so no flat sheet of water spreads beside a river.
      if (q >= 1 && rn.level > 0.02) {
        const floor = rn.level + 0.015;
        if (h < floor) h += (floor - h) * (1 - smooth(1, RIVERS.bank / 1.25, q));
      }
      // Water stands only in the channel and just beside it (a low bank floods a little, never far).
      if (rn.k < 1.6) level = rn.level;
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
  // Climate: a little fine noise on warmth and moisture so the biomes' edges wander instead of running straight.
  const edge = N.at(x * 9 + 70, y * 9, z * 9);
  const temp = 1 - Math.abs(y) * 1.1 - Math.max(0, h) * 0.17 + N.at(x * 1.1 + 60, y * 1.1, z * 1.1) * 0.22 + edge * 0.025;
  const rain = climateRain(x, y, z);
  // Moisture falls off with distance from the sea and from rivers and lakes, and a little with height.
  const water = Math.max(1 - smooth(0, 0.14, land), near * 0.9, lake * 0.8);
  const moist = Math.max(0, Math.min(1, rain * 0.75 + water * 0.55 - Math.max(0, h - 0.5) * 0.15 + edge * 0.05));
  const sun = 0.35 + 0.65 * Math.sqrt(Math.max(0, 1 - Math.abs(y)));
  if (temp < 0.02 || s.cap > 0.5) return { h, mountain, river, forest, temp, rain, moist, fert: 0, sun, biome: 'ice', w: { ...SEA, temperate: 0, alpine: 1 }, level, bank: near };
  const w = biomeWeights(temp, moist, h);
  // Each biome shapes its own land (owner brief 2026-12-15): long dunes in deserts, flat open plains in savanna,
  // flat marsh, rolling jungle hills, harsher mountains. Rivers and the sea (low ground) are left alone.
  // (Not in river channels, on their banks or in lakes: the water must stay level.)
  const lift = smooth(0.02, 0.12, h) * (1 - Math.max(zone, lake * smooth(-0.05, 0.05, level - h)));
  if (lift > 0) {
    // Character (terrain brief, biome geography): a slow field so two places of one biome are not alike, e.g.
    // a dune sea here, stony mesa country there; rougher or calmer hills.
    const vary = N.at(x * 1.3 + 800, y * 1.3, z * 1.3);
    const dune = 1 - Math.abs(N.at(x * 9 + 120, y * 9 + 3, z * 9));
    h += lift * w.desert * (dune * dune * 0.085 - 0.02) * (1 + vary * 0.6);
    h -= lift * w.savanna * Math.max(0, h - 0.12) * 0.35;
    h += (0.07 - h) * lift * w.wetland * 0.55 * (1 - mountain);
    // Tropical: rounded hills, with winding valleys and low river basins between them.
    h += lift * w.rainforest * (N.fbm(x * 6 + 150, y * 6, z * 6, 2) * 0.5 + 0.5) * 0.16 * (1 + vary * 0.5);
    const vale = 1 - smooth(0, 0.14, Math.abs(N.at(x * 5 + 810, y * 5, z * 5)));
    h -= lift * w.rainforest * vale * vale * Math.max(0, h - 0.1) * 0.5;
    // Biome identity (world plan phase 9). Temperate: rolling hill country.
    h += lift * w.temperate * (N.fbm(x * 4.6 + 160, y * 4.6, z * 4.6, 2) * 0.5 + 0.5) * 0.14 * (1 + vary * 0.5) * (1 - mountain);
    // Savanna: broad plains broken by the odd rocky knoll.
    const knoll = smooth(0.42, 0.62, N.at(x * 13 + 820, y * 13, z * 13));
    h += lift * w.savanna * knoll * knoll * 0.22;
    // Dry lands: soft-sided tablelands (mesas in the desert, low tables in savanna and the mediterranean hills),
    // their sides long slopes, never sheer walls.
    const dry = w.desert + w.savanna * 0.55 + w.mediterranean * 0.45;
    if (dry > 0.05) {
      const table = smooth(0.0, 0.55, N.at(x * 2.2 + 170, y * 2.2, z * 2.2)) * (1 - mountain);
      const top = 0.42 + N.at(x * 1.5 + 175, y * 1.5, z * 1.5) * 0.12 + Math.max(0, h) * 0.3;
      if (top > h) h += (top - h) * table * dry * lift;
      // Desert canyons: winding dry gorges cut down into the land, soft-shouldered.
      // (Short, shallow, soft stretches only: whole zero lines closed into rings round the mesas.)
      const gorge = (1 - smooth(0, 0.11, Math.abs(N.at(x * 2.4 + 180, y * 2.4, z * 2.4)))) * smooth(0.2, 0.45, N.at(x * 3.5 + 190, y * 3.5, z * 3.5));
      h -= gorge * gorge * w.desert * lift * Math.max(0, h - 0.08) * 0.4;
    }
    h += w.alpine * mountain * 0.35;
    // Alpine country off the peaks: high, rough plateaus rather than lowland.
    h += lift * w.alpine * (1 - mountain) * (0.12 + (N.fbm(x * 5.5 + 830, y * 5.5, z * 5.5, 3) * 0.5 + 0.5) * 0.16);
  }
  // Wetland pools: shallow water in the marshy lowlands.
  if (w.wetland > 0.45 && zone === 0 && N.at(x * 34 + 5, y * 34, z * 34) > 0.18 && h < 0.3) h = Math.min(h, -0.05);
  let fert = 0;
  for (const b of BIOMES) fert += w[b] * FERTILE[b];
  return { h, mountain, river, forest, temp, rain, moist, fert, sun, biome: strongest(w), w, level, bank: near };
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

export type Kind = 'willow' | 'baobab' | 'pine' | 'fir' | 'oak' | 'birch' | 'blossom' | 'palm' | 'acacia' | 'jungle' | 'bush' | 'cactus' | 'succulent' | 'broadleaf' | 'waterfall' | 'grass' | 'drygrass' | 'reeds' | 'moss' | 'lily' | 'flower' | 'fern' | 'rock' | 'boulder' | 'cypress' | 'lavender' | 'coral';
export const KINDS: readonly Kind[] = ['willow', 'baobab', 'pine', 'fir', 'oak', 'birch', 'blossom', 'palm', 'acacia', 'jungle', 'bush', 'cactus', 'succulent', 'broadleaf', 'waterfall', 'grass', 'drygrass', 'reeds', 'moss', 'lily', 'flower', 'fern', 'rock', 'boulder', 'cypress', 'lavender', 'coral'];
/** Kinds that grow from light (stones are there from the start). */
export const GROWS = (k: Kind): boolean => k !== 'rock' && k !== 'boulder';
export const TREES: readonly Kind[] = ['willow', 'baobab', 'pine', 'fir', 'oak', 'birch', 'blossom', 'palm', 'acacia', 'jungle'];
/** Closest spacing within a kind's class (world units; 0 = no check). */
const SPACING: Readonly<Record<Kind, number>> = { willow: 0.16, baobab: 0.32, pine: 0.1, fir: 0.09, oak: 0.13, birch: 0.09, blossom: 0.13, palm: 0.15, acacia: 0.24, jungle: 0.2, bush: 0.07, cactus: 0.1, succulent: 0.07, broadleaf: 0.08, waterfall: 0.35, moss: 0, lily: 0.05, grass: 0, drygrass: 0, reeds: 0.04, flower: 0, fern: 0.05, rock: 0.07, boulder: 0.4, cypress: 0.08, lavender: 0.03, coral: 0.04 };
/** Size range of each kind (times its model). */
const SIZE: Readonly<Record<Kind, readonly [number, number]>> = { willow: [0.4, 0.62], baobab: [0.42, 0.62], pine: [0.34, 0.62], fir: [0.34, 0.62], oak: [0.34, 0.56], birch: [0.34, 0.56], blossom: [0.34, 0.52], palm: [0.42, 0.66], acacia: [0.4, 0.62], jungle: [0.45, 0.7], bush: [0.42, 0.8], cactus: [0.5, 1], succulent: [0.6, 1.2], broadleaf: [0.7, 1.3], waterfall: [1.7, 2.4], moss: [0.6, 1.2], lily: [0.6, 1.1], grass: [0.6, 1.1], drygrass: [0.6, 1.1], reeds: [0.6, 1.1], flower: [0.6, 1], fern: [0.5, 0.9], rock: [0.5, 1.4], boulder: [0.7, 1.25], cypress: [0.28, 0.5], lavender: [0.7, 1.2], coral: [0.22, 0.45] };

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

/** Each biome's plants on open soil (`tree`: how wooded the place is, `woods` 0..1, `high` 0..1 up the hills). */
function soilLife(b: Biome, tree: number, woods: number, high: number, g: Ground): Chances {
  const wetFoot: Chances = g.h < 0.12 ? [['reeds', 0.12]] : [];
  switch (b) {
    case 'alpine':
      return [['fir', g.h < WORLD.snow ? tree * 0.55 : 0], ['pine', tree * 0.15], ['bush', 0.05], ['grass', 0.25], ['moss', 0.12], ['flower', 0.05], ['rock', 0.08], ['boulder', 0.012]];
    case 'rainforest':
      return [...wetFoot, ['jungle', 0.3 + tree * 0.2], ['palm', 0.05], ['blossom', 0.03], ['broadleaf', 0.26], ['bush', 0.14], ['fern', 0.22], ['flower', 0.1], ['grass', 0.06], ['moss', 0.05]];
    case 'savanna':
      return [['baobab', 0.016 + tree * 0.02], ['acacia', 0.035 + tree * 0.08], ['bush', 0.06], ['succulent', 0.012], ['drygrass', 0.5], ['grass', 0.1], ['flower', 0.03], ['rock', 0.02], ['boulder', 0.004]];
    case 'desert':
      return [['cactus', 0.05], ['succulent', 0.045], ['drygrass', 0.08], ['bush', 0.015], ['rock', 0.09], ['boulder', 0.016]];
    case 'wetland':
      return [['reeds', 0.32], ['moss', 0.18], ['fern', 0.14], ['grass', 0.2], ['birch', tree * 0.15], ['willow', 0.02 + tree * 0.1], ['bush', 0.07], ['flower', 0.06]];
    case 'mediterranean':
      return [['cypress', 0.02 + tree * 0.05], ['pine', tree * 0.05], ['oak', tree * 0.1], ['bush', 0.12], ['lavender', 0.16], ['flower', 0.1], ['drygrass', 0.2], ['grass', 0.08], ['rock', 0.1], ['boulder', 0.018]];
    case 'coral':
      return [...wetFoot, ['palm', 0.05 + tree * 0.1], ['bush', 0.07], ['broadleaf', 0.05], ['grass', 0.14], ['flower', 0.08], ['succulent', 0.02], ['rock', 0.07], ['boulder', 0.012]];
    default:
      return [...wetFoot, ['pine', tree * (0.2 + 0.6 * high)], ['oak', tree * (1 - high) * 0.45], ['birch', tree * (1 - high) * 0.25], ['blossom', tree * (1 - high) * 0.08], ['bush', 0.06 + 0.12 * woods], ['fern', 0.12 * woods], ['grass', 0.36 * (1 - woods * 0.6)], ['flower', 0.24 * (1 - woods)], ['rock', 0.02], ['boulder', 0.003]];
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
    add([['grass', 0.08], ['reeds', g.h < 0.04 ? 0.2 : 0], ['rock', 0.03]], Math.max(0, 1 - dry - g.w.rainforest - g.w.coral));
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
  return [...sum];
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
    let fall = g.h > 0.6 && (g.mountain > 0.15 || g.h > 1.0) && rand() < 0.025 ? waterfallSite(d, g.h) : null;
    // Only where the water can really be traced down a cliff to the water below.
    if (fall !== null && fallCourse(d) === null) fall = null;
    if (fall !== null && hash.near(d, 2.6 / WORLD.radius, (id) => out[id]!.dir, (id) => out[id]!.kind === 'waterfall') === false) {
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
    // Stones gather in outcrops (at the foot of slopes, along river banks, in patches), not sprinkled evenly.
    if (kind === 'rock' || kind === 'boulder') {
      if (rand() > 0.15 + 0.85 * crop) continue;
    } else if (!kind && crop > 0.55 && rand() < 0.12 * crop) kind = crop > 0.85 && rand() < 0.2 + 0.3 * smooth(0.05, 0.3, g.mountain) ? 'boulder' : 'rock';
    // Woods gather (world plan phase 7): trees in groves with meadows between, fewer on steep slopes, and lining
    // the rivers (an oasis's palms in the desert). A tree that falls in a clearing becomes the meadow's grass.
    const wood = grove(d);
    if (kind && TREES.includes(kind)) {
      const keep = (0.15 + 0.95 * wood) * (1 - 0.7 * smooth(0.3, 0.55, slope)) + 0.6 * g.bank;
      if (rand() > keep) kind = s === 'soil' ? meadowOf(g, rand()) : null;
    } else if (!kind && g.bank > 0.25 && g.h >= 0 && rand() < 0.22 * g.bank) kind = bankTree(g, rand());
    if (!kind) continue;
    const gap = SPACING[kind] / WORLD.radius;
    const cls = classOf(kind);
    if (gap > 0 && hash.near(d, gap, (id) => out[id]!.dir, (id) => SPACING[out[id]!.kind] > 0 && classOf(out[id]!.kind) === cls)) continue;
    const [lo, hi] = SIZE[kind];
    // Neighbouring flowers share a colour (patches); other kinds vary freely.
    const n = variants[kind];
    // Oaks are mostly green; autumn ones (the last two variants) come one in seven.
    const variant = kind === 'oak' ? (vr < 0.86 ? Math.floor((vr / 0.86) * (n - 2)) : n - 1 - Math.floor(((vr - 0.86) / 0.14) * 2)) : kind === 'flower' ? Math.min(n - 1, Math.floor((N.at(d[0] * 14 + 3, d[1] * 14, d[2] * 14) * 0.6 + 0.5) * n)) : Math.floor(vr * n);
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

/** Groves and clearings: 0 open meadow .. 1 the heart of a wood (a noise field finer than the biomes' woods). */
export function grove(d: Dir): number {
  // (A finer octave frays the woods' edges, so no forest has a smooth outline.)
  return smooth(-0.2, 0.3, N.at(d[0] * 16 + 500, d[1] * 16, d[2] * 16) + N.at(d[0] * 48 + 510, d[1] * 48, d[2] * 48) * 0.3);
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
