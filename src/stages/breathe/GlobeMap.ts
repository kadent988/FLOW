/**
 * The planet as a flat map (equirectangular: x = longitude, y = latitude), with no DOM, so it can be
 * tested. It holds the land shape, how fertile each place is (most near water), the vegetation the
 * sunlight grows (0 to 1 per texel), and the painted colour of every texel, which any globe renderer
 * (Canvas 2D now, WebGL later if needed) wraps onto a sphere. CIVILIZATION will reuse the vegetation
 * as its map.
 *
 * Plants (owner, 2026-12-02): they grow most near water, and spread from existing plants much faster
 * than they start from nothing.
 *
 * Colours are packed as 32-bit RGBA in the byte order of ImageData on little-endian machines
 * (0xAABBGGRR), so a renderer can copy them straight into pixels.
 */
import { mulberry32 } from '../../core/painting/Random.js';
import { type Rgb } from '../../core/painting/Palette.js';

export const pack = (r: number, g: number, b: number): number =>
  ((255 << 24) | (Math.min(255, Math.max(0, b | 0)) << 16) | (Math.min(255, Math.max(0, g | 0)) << 8) | Math.min(255, Math.max(0, r | 0))) >>> 0;

/** Seeded 3D value noise in [0, 1], smooth and seamless on a sphere (sampled in 3D, not on the flat map). */
export class Noise3 {
  private perm = new Uint8Array(512);
  private vals = new Float32Array(256);
  constructor(seed: number) {
    const r = mulberry32(seed);
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [p[i], p[j]] = [p[j] as number, p[i] as number];
    }
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255] as number;
    for (let i = 0; i < 256; i++) this.vals[i] = r();
  }
  at(x: number, y: number, z: number): number {
    const P = this.perm, V = this.vals;
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fx = x - xi, fy = y - yi, fz = z - zi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const X = xi & 255, Y = yi & 255, Z = zi & 255;
    const a = P[X]! + Y, b = P[X + 1]! + Y;
    const aa = P[a]! + Z, ab = P[a + 1]! + Z, ba = P[b]! + Z, bb = P[b + 1]! + Z;
    const x1 = V[P[aa]!]! + (V[P[ba]!]! - V[P[aa]!]!) * u;
    const x2 = V[P[ab]!]! + (V[P[bb]!]! - V[P[ab]!]!) * u;
    const x3 = V[P[aa + 1]!]! + (V[P[ba + 1]!]! - V[P[aa + 1]!]!) * u;
    const x4 = V[P[ab + 1]!]! + (V[P[bb + 1]!]! - V[P[ab + 1]!]!) * u;
    const y1 = x1 + (x2 - x1) * v, y2 = x3 + (x4 - x3) * v;
    return y1 + (y2 - y1) * w;
  }
  /** Several octaves, in about [0, 1]. */
  fbm(x: number, y: number, z: number, octaves: number): number {
    let sum = 0, amp = 0.5, norm = 0, f = 1;
    for (let o = 0; o < octaves; o++) {
      sum += this.at(x * f, y * f, z * f) * amp;
      norm += amp;
      amp *= 0.5;
      f *= 2.03;
    }
    return sum / norm;
  }
}

/** Plant growth settings (all proposals; see BreatheConfig). */
export interface PlantRules {
  /** Fertility far from water (near water it is 1). */
  fertileFloor: number;
  /** Distance from the water's edge (an angle on the planet) over which fertility falls away. */
  coastRange: number;
  /** Under the sunlight: growth from nothing, and extra growth per unit of nearby plants. */
  seedFactor: number;
  spreadFactor: number;
  /** Plants creep into their neighbours on their own, this fast (per second, times fertility). */
  creepRate: number;
  /** Vegetation at or above this counts as "green" for coverage. */
  greenAt: number;
}

export const DEFAULT_PLANT_RULES: PlantRules = {
  fertileFloor: 0.08,
  coastRange: 0.065,
  seedFactor: 0.5,
  spreadFactor: 3,
  creepRate: 0.05,
  greenAt: 0.5,
};

const DEEP: Rgb[] = [[10, 30, 70], [14, 38, 84]];
const OCEAN: Rgb[] = [[22, 62, 128], [28, 74, 142]];
const SHALLOW: Rgb[] = [[36, 118, 158], [52, 150, 168]];
const SAND: Rgb = [206, 182, 128];
const LOW: Rgb[] = [[168, 136, 92], [152, 122, 84], [182, 150, 102]];
const HIGH: Rgb[] = [[124, 100, 76], [110, 92, 74], [136, 112, 84]];
const ROCK: Rgb[] = [[96, 88, 84], [118, 108, 100]];
const PEAK: Rgb = [214, 210, 204];
const ICE: Rgb = [226, 232, 236];
/** Greens from the wettest (dark, lush) to the driest (yellow-olive). */
const WET: Rgb[] = [[18, 110, 54], [12, 92, 64], [26, 128, 58]];
const MID: Rgb[] = [[60, 150, 44], [88, 160, 40], [46, 136, 70]];
const DRY: Rgb[] = [[150, 168, 60], [128, 150, 58], [170, 172, 76]];

export class GlobeMap {
  readonly width: number;
  readonly height: number;
  /** Land height above sea level (negative is sea), per texel. */
  readonly elevation: Float32Array;
  readonly land: Uint8Array;
  /** How readily plants grow, 0..1 (most near water). */
  readonly fertility: Float32Array;
  /** Vegetation 0..1 per texel. */
  readonly veg: Float32Array;
  /** The same vegetation as bytes (0..255), for uploading to the GPU; rows changed since the last upload. */
  readonly veg8: Uint8Array;
  private dirtyLo: number;
  private dirtyHi = -1;
  /** Low-frequency tone variation 0..1 (for painted patches), and distance in texels to the coast. */
  readonly tone: Float32Array;
  readonly coastDist: Float32Array;
  /** Painted colour per texel (see `pack`). */
  readonly colour: Uint32Array;
  /** The bare colour of each texel (before vegetation). */
  private bare: Uint32Array;
  /** Per texel: the vegetation level where green starts to show (patchy, so growth looks painted). */
  private showAt: Float32Array;
  /** Per texel: its green (from the wet, mid or dry list). */
  private greenOf: Uint32Array;
  /** Area of each row (a texel near the poles covers less of the planet). */
  readonly rowArea: Float32Array;
  readonly landArea: number;
  private greenArea = 0;
  /** The next row the slow creep of plants will visit. */
  private creepRow = 0;
  /** Rows with any plants (the creep skips the others). */
  private rowHasPlants: Uint8Array;

  constructor(width: number, landShare: number, seed: number, readonly rules: PlantRules = DEFAULT_PLANT_RULES) {
    this.width = width;
    this.height = width / 2;
    const W = this.width, H = this.height, N = W * H;
    this.elevation = new Float32Array(N);
    this.land = new Uint8Array(N);
    this.fertility = new Float32Array(N);
    this.veg = new Float32Array(N);
    this.veg8 = new Uint8Array(N);
    this.dirtyLo = H;
    this.tone = new Float32Array(N);
    this.coastDist = new Float32Array(N);
    this.colour = new Uint32Array(N);
    this.bare = new Uint32Array(N);
    this.showAt = new Float32Array(N);
    this.greenOf = new Uint32Array(N);
    this.rowArea = new Float32Array(H);
    this.rowHasPlants = new Uint8Array(H);
    const shape = new Noise3(seed);
    const coast = new Noise3(seed + 1);
    const tone = new Noise3(seed + 3);
    const raw = new Float32Array(N);
    const patch = new Float32Array(N);
    for (let y = 0; y < H; y++) {
      const lat = Math.PI / 2 - ((y + 0.5) / H) * Math.PI;
      this.rowArea[y] = Math.cos(lat);
      const py = Math.sin(lat), cl = Math.cos(lat);
      for (let x = 0; x < W; x++) {
        const lon = ((x + 0.5) / W) * Math.PI * 2 - Math.PI;
        const px = cl * Math.sin(lon), pz = cl * Math.cos(lon);
        const i = y * W + x;
        // Big continents, a ragged coast with bays and islands, and fine crinkles.
        raw[i] =
          shape.fbm(px * 1.5 + 5, py * 1.5 + 5, pz * 1.5 + 5, 4) * 0.7 +
          coast.fbm(px * 6 + 9, py * 6 + 9, pz * 6 + 9, 4) * 0.25 +
          coast.at(px * 40 + 1, py * 40 + 1, pz * 40 + 1) * 0.05;
        patch[i] = tone.fbm(px * 14 + 2, py * 14 + 2, pz * 14 + 2, 3);
      }
    }
    // Sea level so that about landShare of the planet's area is land.
    const sample: number[] = [];
    for (let i = 0; i < N; i += 13) sample.push(raw[i]!);
    sample.sort((a, b) => a - b);
    const sea = sample[Math.floor(sample.length * (1 - landShare))] ?? 0.5;
    for (let i = 0; i < N; i++) {
      const h = raw[i]! - sea;
      this.elevation[i] = h;
      this.land[i] = h > 0 ? 1 : 0;
    }
    // Distance (in texels) from each land texel to water, and from each sea texel to land.
    const toWater = distanceTo(this.land, W, H, 0);
    const toLand = distanceTo(this.land, W, H, 1);
    const grain = mulberry32(seed + 2);
    let landArea = 0;
    const R = this.rules;
    const texPerRad = H / Math.PI;
    for (let y = 0; y < H; y++) {
      const polar = Math.abs(0.5 - (y + 0.5) / H) * 2; // 0 at the equator, 1 at the poles
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const h = this.elevation[i]!;
        const p = patch[i]!;
        this.tone[i] = p;
        this.coastDist[i] = this.land[i] ? toWater[i]! : toLand[i]!;
        const pick = (list: Rgb[]): Rgb => list[Math.min(list.length - 1, Math.floor(((p * 3.7 + grain() * 0.15) % 1) * list.length))]!;
        const g = (grain() - 0.5) * 12;
        let c: Rgb;
        const icy = polar > 0.84 + (p - 0.5) * 0.12;
        if (this.land[i]) {
          landArea += this.rowArea[y]!;
          const dW = toWater[i]!;
          // Wet near water, dry far from it and high up; frozen near the poles.
          const wet = R.fertileFloor + (1 - R.fertileFloor) * Math.exp(-dW / (R.coastRange * texPerRad));
          const mountain = Math.min(1, Math.max(0, (h - 0.1) / 0.06));
          const cold = Math.min(1, Math.max(0, (polar - 0.66) / 0.18));
          this.fertility[i] = icy ? 0 : Math.min(1, wet * (0.75 + 0.5 * p)) * (1 - 0.85 * mountain) * (1 - cold);
          if (icy) c = ICE;
          else if (dW <= 1.5 && h < 0.02) c = SAND;
          else if (h > 0.15) c = PEAK;
          else if (h > 0.11) c = pick(ROCK);
          else if (h > 0.07) c = pick(HIGH);
          else c = pick(LOW);
        } else {
          const dL = toLand[i]!;
          if (icy) c = ICE;
          else if (dL <= 2 || h > -0.012 - 0.01 * p) c = pick(SHALLOW);
          else if (dL <= 6 || h > -0.055 + 0.02 * p) c = pick(OCEAN);
          else c = pick(DEEP);
        }
        const col = pack(c[0] + g, c[1] + g, c[2] + g);
        this.bare[i] = col;
        this.colour[i] = col;
        // Green shows first in patches, then fills in.
        this.showAt[i] = 0.05 + 0.45 * Math.min(1, Math.max(0, (p - 0.3) * 2)) + grain() * 0.1;
        const f = this.fertility[i]!;
        const list = f > 0.6 ? WET : f > 0.3 ? MID : DRY;
        const gc = list[Math.floor(grain() * list.length)]!;
        this.greenOf[i] = pack(gc[0], gc[1], gc[2]);
      }
    }
    this.landArea = landArea;
  }

  /** Rows whose vegetation changed since the last call (inclusive), or null; then starts afresh. */
  takeDirtyRows(): [number, number] | null {
    if (this.dirtyHi < this.dirtyLo) return null;
    const r: [number, number] = [this.dirtyLo, this.dirtyHi];
    this.dirtyLo = this.height;
    this.dirtyHi = -1;
    return r;
  }

  /** Share of the land that is green (0..1). */
  get coverage(): number {
    return this.landArea > 0 ? this.greenArea / this.landArea : 0;
  }

  /** Texel row and column for a latitude and longitude (radians). */
  texel(lat: number, lon: number): { x: number; y: number } {
    const W = this.width, H = this.height;
    const x = ((Math.floor(((lon + Math.PI) / (Math.PI * 2)) * W) % W) + W) % W;
    const y = Math.min(H - 1, Math.max(0, Math.floor(((Math.PI / 2 - lat) / Math.PI) * H)));
    return { x, y };
  }

  /** Average vegetation of the four neighbours (the map wraps east to west). */
  private neighbours(x: number, y: number): number {
    const W = this.width, H = this.height, v = this.veg;
    const row = y * W;
    const up = y > 0 ? row - W : row;
    const down = y < H - 1 ? row + W : row;
    return (v[row + ((x + 1) & (W - 1))]! + v[row + ((x - 1) & (W - 1))]! + v[up + x]! + v[down + x]!) * 0.25;
  }

  private setVeg(i: number, y: number, after: number): void {
    const before = this.veg[i]!;
    this.veg[i] = after;
    if (before < this.rules.greenAt && after >= this.rules.greenAt) this.greenArea += this.rowArea[y]!;
    if (after > 0) this.rowHasPlants[y] = 1;
    this.veg8[i] = Math.round(after * 255);
    if (y < this.dirtyLo) this.dirtyLo = y;
    if (y > this.dirtyHi) this.dirtyHi = y;
    this.recolour(i);
  }

  /**
   * Sunlight over the planet at (lat, lon) for dt seconds: vegetation grows on land inside `radius`
   * (an angle), fastest at the centre, on fertile ground, and next to existing plants. Crosses the
   * date line seamlessly.
   */
  grow(lat: number, lon: number, radius: number, rate: number, dt: number): void {
    const W = this.width, H = this.height;
    const R = this.rules;
    const texPerRad = H / Math.PI;
    const centre = this.texel(lat, lon);
    const rows = Math.ceil(radius * texPerRad) + 1;
    for (let y = Math.max(0, centre.y - rows); y <= Math.min(H - 1, centre.y + rows); y++) {
      const rowLat = Math.PI / 2 - ((y + 0.5) / H) * Math.PI;
      const dLat = rowLat - lat;
      if (Math.abs(dLat) > radius) continue;
      const cos = Math.max(0.04, Math.cos(rowLat));
      const cols = Math.min(W / 2, Math.ceil((radius / cos) * texPerRad) + 1);
      for (let dx = -cols; dx <= cols; dx++) {
        const x = (centre.x + dx + W) & (W - 1);
        const i = y * W + x;
        if (!this.land[i]) continue;
        const before = this.veg[i]!;
        if (before >= 1) continue;
        const texLon = ((x + 0.5) / W) * Math.PI * 2 - Math.PI;
        let dLon = texLon - lon;
        dLon -= Math.round(dLon / (Math.PI * 2)) * Math.PI * 2;
        const d2 = (dLat * dLat + dLon * cos * (dLon * cos)) / (radius * radius);
        if (d2 >= 1) continue;
        const f = (1 - d2) * (1 - d2);
        const boost = R.seedFactor + R.spreadFactor * this.neighbours(x, y);
        const add = rate * dt * f * this.fertility[i]! * boost;
        if (add > 0) this.setVeg(i, y, Math.min(1, before + add));
      }
    }
  }

  /**
   * Plants creep into their neighbours by themselves, slowly, most on fertile ground. A few rows are
   * visited each call so the cost stays small; `dt` is the time since the last call.
   */
  creep(dt: number, rowsPerCall: number): void {
    const W = this.width, H = this.height, R = this.rules;
    const span = (dt * H) / Math.max(1, rowsPerCall); // each row is visited about every H/rowsPerCall calls
    for (let k = 0; k < rowsPerCall; k++) {
      const y = this.creepRow;
      this.creepRow = (this.creepRow + 1) % H;
      const near = this.rowHasPlants[y] || (y > 0 && this.rowHasPlants[y - 1]) || (y < H - 1 && this.rowHasPlants[y + 1]);
      if (!near) continue;
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!this.land[i]) continue;
        const v = this.veg[i]!;
        if (v >= 1) continue;
        const n = this.neighbours(x, y);
        if (n <= v || n < 0.15) continue;
        const add = R.creepRate * span * this.fertility[i]! * n;
        if (add > 1e-4) this.setVeg(i, y, Math.min(1, v + add));
      }
    }
  }

  private recolour(i: number): void {
    const v = this.veg[i]!;
    const at = this.showAt[i]!;
    if (v <= at) {
      this.colour[i] = this.bare[i]!;
      return;
    }
    // Sparse growth is a lighter green over the bare ground; dense growth deepens.
    const t = Math.min(1, (v - at) / 0.25);
    const lush = Math.min(1, Math.max(0, (v - at - 0.2) / 0.5));
    const b = this.bare[i]!, g = this.greenOf[i]!;
    const br = b & 255, bg = (b >> 8) & 255, bb = (b >> 16) & 255;
    const gr = (g & 255) * (1 - 0.35 * lush), gg = ((g >> 8) & 255) * (1 - 0.2 * lush), gb = ((g >> 16) & 255) * (1 - 0.25 * lush);
    this.colour[i] = pack(br + (gr - br) * t, bg + (gg - bg) * t, bb + (gb - bb) * t);
  }
}

/**
 * Distance in texels from every texel to the nearest texel where `mask` equals `target` (0 where it
 * already does). Two chamfer passes, run twice so distances also cross the east-west seam.
 */
export function distanceTo(mask: Uint8Array, W: number, H: number, target: number): Float32Array {
  const d = new Float32Array(W * H);
  const BIG = 1e6;
  for (let i = 0; i < d.length; i++) d[i] = mask[i] === target ? 0 : BIG;
  const D = Math.SQRT2;
  const wrap = (x: number): number => (x + W) % W;
  for (let round = 0; round < 2; round++) {
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        let v = d[i]!;
        v = Math.min(v, d[y * W + wrap(x - 1)]! + 1);
        if (y > 0) {
          const r = (y - 1) * W;
          v = Math.min(v, d[r + x]! + 1, d[r + wrap(x - 1)]! + D, d[r + wrap(x + 1)]! + D);
        }
        d[i] = v;
      }
    }
    for (let y = H - 1; y >= 0; y--) {
      for (let x = W - 1; x >= 0; x--) {
        const i = y * W + x;
        let v = d[i]!;
        v = Math.min(v, d[y * W + wrap(x + 1)]! + 1);
        if (y < H - 1) {
          const r = (y + 1) * W;
          v = Math.min(v, d[r + x]! + 1, d[r + wrap(x - 1)]! + D, d[r + wrap(x + 1)]! + D);
        }
        d[i] = v;
      }
    }
  }
  return d;
}
