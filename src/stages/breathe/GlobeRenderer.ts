/**
 * Globe renderers. The stage only talks to the `GlobeRenderer` interface, so a WebGL renderer can be
 * added later and compared side by side (owner, 2026-12-02: "leave room for the other options").
 *
 * `CanvasGlobeRenderer` (plain Canvas 2D, no library): every frame, each pixel of the globe looks up
 * its texel on the flat planet map, is lit by the sunlight, and the finished disc is drawn to the
 * screen in one image. It is painted at up to `maxPixels` across and stretched above that.
 */
import type { GlobeMap } from './GlobeMap.js';
import { fastAtan2, type GlobeView, type ViewPoint } from './GlobeView.js';

export interface GlobeLight {
  /** The sunlight's position in view space (unit vector); lights the planet around it. */
  sun: ViewPoint;
  /** Light on the far side, 0..1. */
  ambient: number;
}

export interface GlobeRenderer {
  readonly name: string;
  /** Draw the globe centred at (cx, cy) with the given radius in CSS pixels. */
  draw(ctx: CanvasRenderingContext2D, map: GlobeMap, view: GlobeView, light: GlobeLight, cx: number, cy: number, radius: number): void;
  /** Milliseconds the last draw took (for comparing renderers). */
  readonly lastMs: number;
}

const ASIN_STEPS = 4096;

export class CanvasGlobeRenderer implements GlobeRenderer {
  readonly name = 'canvas2d';
  lastMs = 0;
  private size = 0;
  private canvas: HTMLCanvasElement | null = null;
  private image: ImageData | null = null;
  private out: Uint32Array | null = null;
  /** Pixels inside the disc, and per pixel: view normal, edge alpha, roundness shading. */
  private idx = new Int32Array(0);
  private nx = new Float32Array(0);
  private ny = new Float32Array(0);
  private nz = new Float32Array(0);
  private alpha = new Uint8Array(0);
  private limb = new Float32Array(0);
  /** Map row (times width) for a view-space height, so no asin per pixel. */
  private rowOf = new Int32Array(ASIN_STEPS + 1);
  private rowMapWidth = 0;

  constructor(private maxPixels: number) {}

  private build(size: number): void {
    this.size = size;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    if (!g) throw new Error('Canvas 2D is not available.');
    this.canvas = c;
    this.image = g.createImageData(size, size);
    this.out = new Uint32Array(this.image.data.buffer);
    const r = size / 2;
    const list: number[] = [];
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = (x + 0.5 - r) / r, dy = (r - y - 0.5) / r;
        if (dx * dx + dy * dy < (1 + 1.5 / r) ** 2) list.push(y * size + x);
      }
    }
    const n = list.length;
    this.idx = Int32Array.from(list);
    this.nx = new Float32Array(n);
    this.ny = new Float32Array(n);
    this.nz = new Float32Array(n);
    this.alpha = new Uint8Array(n);
    this.limb = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      const i = list[k]!;
      const x = i % size, y = Math.floor(i / size);
      let dx = (x + 0.5 - r) / r, dy = (r - y - 0.5) / r;
      const d = Math.hypot(dx, dy);
      // Anti-aliased rim: fade over the last pixel and a half.
      this.alpha[k] = Math.round(255 * Math.min(1, Math.max(0, ((1 - d) * r) / 1.5 + 0.5)));
      if (d > 0.9999) {
        dx /= d / 0.9999;
        dy /= d / 0.9999;
      }
      const z = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
      this.nx[k] = dx;
      this.ny[k] = dy;
      this.nz[k] = z;
      this.limb[k] = 0.72 + 0.28 * Math.sqrt(z);
    }
    this.out.fill(0);
  }

  private buildRows(map: GlobeMap): void {
    this.rowMapWidth = map.width;
    for (let t = 0; t <= ASIN_STEPS; t++) {
      const lat = Math.asin((t / ASIN_STEPS) * 2 - 1);
      const row = Math.min(map.height - 1, Math.max(0, Math.floor(((Math.PI / 2 - lat) / Math.PI) * map.height)));
      this.rowOf[t] = row * map.width;
    }
  }

  draw(ctx: CanvasRenderingContext2D, map: GlobeMap, view: GlobeView, light: GlobeLight, cx: number, cy: number, radius: number): void {
    const t0 = performance.now();
    const devicePx = ctx.getTransform().a || 1;
    const size = Math.max(32, Math.min(this.maxPixels, Math.round(radius * 2 * devicePx)));
    if (size !== this.size) this.build(size);
    if (this.rowMapWidth !== map.width) this.buildRows(map);
    const out = this.out!, colour = map.colour, rowOf = this.rowOf;
    const { idx, nx, ny, nz, alpha, limb } = this;
    const W = map.width, mask = W - 1;
    const sP = Math.sin(view.centreLat), cP = Math.cos(view.centreLat);
    const lonScale = W / (Math.PI * 2);
    // Texel column offset of the view centre; a large whole number keeps the sum positive before masking.
    const lonBase = (view.centreLon + Math.PI) * lonScale + W * 64;
    const sx = light.sun.x, sy = light.sun.y, sz = light.sun.z;
    const amb = light.ambient, dif = 1 - amb;
    const n = idx.length;
    for (let k = 0; k < n; k++) {
      const x = nx[k]!, y = ny[k]!, z = nz[k]!;
      const wy = y * cP + z * sP;
      const wz = z * cP - y * sP;
      const row = rowOf[((wy + 1) * 0.5 * ASIN_STEPS + 0.5) | 0]!;
      const col = ((fastAtan2(x, wz) * lonScale + lonBase) | 0) & mask;
      const c = colour[row + col]!;
      // Sunlight: lit around the sun, dim beyond; a warm glow close to it.
      let d = x * sx + y * sy + z * sz;
      if (d < 0) d = 0;
      const d2 = d * d, d8 = d2 * d2 * d2 * d2;
      const b = (amb + dif * d) * limb[k]!;
      const warm = d8 * 70;
      let r = (c & 255) * b * (1 + 0.25 * d8) + warm;
      let g = ((c >> 8) & 255) * b * (1 + 0.12 * d8) + warm * 0.75;
      let bl = ((c >> 16) & 255) * b + warm * 0.35;
      if (r > 255) r = 255;
      if (g > 255) g = 255;
      if (bl > 255) bl = 255;
      out[idx[k]!] = ((alpha[k]! << 24) | (bl << 16) | (g << 8) | r) >>> 0;
    }
    const g2 = this.canvas!.getContext('2d')!;
    g2.putImageData(this.image!, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.canvas!, cx - radius, cy - radius, radius * 2, radius * 2);
    ctx.restore();
    this.lastMs = performance.now() - t0;
  }
}
