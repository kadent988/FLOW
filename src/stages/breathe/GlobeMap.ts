/**
 * The planet as a flat map (equirectangular: x = longitude, y = latitude), with no DOM, so it can be
 * tested. It holds the land shape, the vegetation the sunlight grows (0 to 1 per texel), and the
 * painted colour of every texel, which any globe renderer (Canvas 2D now, WebGL later if needed) wraps
 * onto a sphere. CIVILIZATION will reuse the vegetation as its map.
 *
 * Colours are packed as 32-bit RGBA in the byte order of ImageData on little-endian machines
 * (0xAABBGGRR), so a renderer can copy them straight into pixels.
 */
import { mulberry32 } from '../../core/painting/Random.js';
import { PAINT, type Rgb } from '../../core/painting/Palette.js';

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
  private v(x: number, y: number, z: number): number {
    const P = this.perm;
    return this.vals[P[(P[(P[x & 255] as number) + (y & 255)] as number) + (z & 255)] as number] as number;
  }
  at(x: number, y: number, z: number): number {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const fx = x - xi, fy = y - yi, fz = z - zi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz);
    const l = (a: number, b: number, t: number): number => a + (b - a) * t;
    return l(
      l(l(this.v(xi, yi, zi), this.v(xi + 1, yi, zi), u), l(this.v(xi, yi + 1, zi), this.v(xi + 1, yi + 1, zi), u), v),
      l(l(this.v(xi, yi, zi + 1), this.v(xi + 1, yi, zi + 1), u), l(this.v(xi, yi + 1, zi + 1), this.v(xi + 1, yi + 1, zi + 1), u), v),
      w,
    );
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

const OCEAN_DEEP: Rgb = [12, 34, 78];
const OCEAN: Rgb = [24, 70, 140];
const SHALLOW: Rgb = [40, 130, 160];
const BARE: Rgb[] = [
  [150, 120, 84],
  [128, 104, 76],
  [170, 142, 100],
  [112, 96, 82],
];
const ICE: Rgb = [226, 232, 236];
const GREENS: Rgb[] = [PAINT.moss as Rgb, PAINT.green as Rgb, PAINT.leaf as Rgb, PAINT.teal as Rgb, [30, 140, 60]];

export class GlobeMap {
  readonly width: number;
  readonly height: number;
  /** Land height above sea level (negative is sea), per texel. */
  readonly height01: Float32Array;
  readonly land: Uint8Array;
  /** Vegetation 0..1 per texel. */
  readonly veg: Float32Array;
  /** Painted colour per texel (see `pack`). */
  readonly colour: Uint32Array;
  /** The bare colour of each texel (before vegetation). */
  private bare: Uint32Array;
  /** Per texel: the vegetation level where green starts to show (patchy, so growth looks painted). */
  private showAt: Float32Array;
  /** Per texel: which green it grows. */
  private greenOf: Uint8Array;
  /** Area of each row (a texel near the poles covers less of the planet). */
  readonly rowArea: Float32Array;
  readonly landArea: number;
  private greenArea = 0;

  constructor(width: number, private landShare: number, seed: number, private greenAt = 0.5) {
    this.width = width;
    this.height = width / 2;
    const W = this.width, H = this.height, N = W * H;
    this.height01 = new Float32Array(N);
    this.land = new Uint8Array(N);
    this.veg = new Float32Array(N);
    this.colour = new Uint32Array(N);
    this.bare = new Uint32Array(N);
    this.showAt = new Float32Array(N);
    this.greenOf = new Uint8Array(N);
    this.rowArea = new Float32Array(H);
    const shape = new Noise3(seed);
    const detail = new Noise3(seed + 1);
    const raw = new Float32Array(N);
    const patch = new Float32Array(N);
    for (let y = 0; y < H; y++) {
      const lat = Math.PI / 2 - ((y + 0.5) / H) * Math.PI;
      this.rowArea[y] = Math.cos(lat);
      const cy = Math.sin(lat), cl = Math.cos(lat);
      for (let x = 0; x < W; x++) {
        const lon = ((x + 0.5) / W) * Math.PI * 2 - Math.PI;
        const px = cl * Math.sin(lon), pz = cl * Math.cos(lon);
        const i = y * W + x;
        // Big continents plus a ragged coast.
        raw[i] = shape.fbm(px * 1.6 + 5, cy * 1.6 + 5, pz * 1.6 + 5, 5) * 0.8 + detail.fbm(px * 6 + 9, cy * 6 + 9, pz * 6 + 9, 3) * 0.2;
        patch[i] = detail.fbm(px * 9 + 2, cy * 9 + 2, pz * 9 + 2, 3);
      }
    }
    // Sea level so that about landShare of the planet's area is land.
    const sorted = Array.from(raw.filter((_, i) => i % 7 === 0)).sort((a, b) => a - b);
    const sea = sorted[Math.floor(sorted.length * (1 - this.landShare))] ?? 0.5;
    const grain = mulberry32(seed + 2);
    let landArea = 0;
    for (let y = 0; y < H; y++) {
      const polar = Math.abs(0.5 - (y + 0.5) / H) * 2; // 0 at the equator, 1 at the poles
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        const h = raw[i]! - sea;
        this.height01[i] = h;
        const isLand = h > 0;
        this.land[i] = isLand ? 1 : 0;
        if (isLand) landArea += this.rowArea[y]!;
        const g = (grain() - 0.5) * 14;
        // Painted in a few flat tones (like the other stages), not a smooth gradient.
        const p = patch[i]!;
        let c: Rgb;
        if (polar > 0.86 + p * 0.08) c = ICE;
        else if (isLand) {
          const tone = Math.min(BARE.length - 1, Math.floor((p * 0.9 + h * 3) * BARE.length) % BARE.length);
          c = BARE[tone]!;
        } else {
          const d = -h;
          c = d < 0.015 ? SHALLOW : d < 0.08 + (p - 0.5) * 0.05 ? OCEAN : OCEAN_DEEP;
        }
        const col = pack(c[0] + g, c[1] + g, c[2] + g);
        this.bare[i] = col;
        this.colour[i] = col;
        // Green shows first in patches, then fills in.
        this.showAt[i] = 0.05 + 0.55 * Math.min(1, Math.max(0, (p - 0.3) * 2.2)) + grain() * 0.08;
        this.greenOf[i] = Math.floor(Math.min(0.999, Math.max(0, (p - 0.25) * 1.6 + (grain() - 0.5) * 0.3)) * GREENS.length);
      }
    }
    this.landArea = landArea;
  }

  /** Share of the land that is green (0..1). */
  get coverage(): number {
    return this.landArea > 0 ? this.greenArea / this.landArea : 0;
  }

  /** Texel row and column for a latitude and longitude (radians). */
  texel(lat: number, lon: number): { x: number; y: number } {
    const W = this.width, H = this.height;
    const x = (((Math.floor(((lon + Math.PI) / (Math.PI * 2)) * W) % W) + W) % W);
    const y = Math.min(H - 1, Math.max(0, Math.floor(((Math.PI / 2 - lat) / Math.PI) * H)));
    return { x, y };
  }

  /**
   * Sunlight over the planet at (lat, lon) for dt seconds: vegetation grows on land inside `radius`
   * (an angle), fastest at the centre. Crosses the date line seamlessly.
   */
  grow(lat: number, lon: number, radius: number, rate: number, dt: number): void {
    const W = this.width, H = this.height;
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
        const x = (centre.x + dx + W) % W;
        const i = y * W + x;
        if (!this.land[i]) continue;
        const texLon = ((x + 0.5) / W) * Math.PI * 2 - Math.PI;
        let dLon = texLon - lon;
        dLon -= Math.round(dLon / (Math.PI * 2)) * Math.PI * 2;
        const d2 = (dLat * dLat + dLon * cos * (dLon * cos)) / (radius * radius);
        if (d2 >= 1) continue;
        const f = (1 - d2) * (1 - d2);
        const before = this.veg[i]!;
        if (before >= 1) continue;
        const after = Math.min(1, before + rate * dt * f);
        this.veg[i] = after;
        if (before < this.greenAt && after >= this.greenAt) this.greenArea += this.rowArea[y]!;
        this.recolour(i);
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
    const g = GREENS[this.greenOf[i]!]!;
    const lush = Math.min(1, Math.max(0, (v - at - 0.2) / 0.5));
    const b = this.bare[i]!;
    const br = b & 255, bg = (b >> 8) & 255, bb = (b >> 16) & 255;
    const gr = g[0] * (1 - 0.35 * lush), gg = g[1] * (1 - 0.25 * lush), gb = g[2] * (1 - 0.3 * lush);
    this.colour[i] = pack(br + (gr - br) * t, bg + (gg - bg) * t, bb + (gb - bb) * t);
  }
}
