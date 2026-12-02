/**
 * Globe renderers. The stage only talks to the `GlobeRenderer` interface, so a WebGL renderer can be
 * added later and compared side by side (owner, 2026-12-02: "leave room for the other options").
 *
 * `CanvasGlobeRenderer` (plain Canvas 2D, no library): the globe is much bigger than the screen, so
 * only the part on screen is painted. Every frame, each pixel of a reduced-size copy of the screen
 * looks up its texel on the flat planet map, adds fine painted detail, is lit by the sunlight, and
 * the finished image is stretched over the screen.
 */
import type { GlobeMap } from './GlobeMap.js';
import type { GlobeView, ViewPoint } from './GlobeView.js';

export interface GlobeLight {
  /** The sunlight's position in view space (unit vector); lights the planet around it. */
  sun: ViewPoint;
  /** Light on the far side, 0..1. */
  ambient: number;
}

export interface GlobeRenderer {
  readonly name: string;
  /** Draw the globe centred at (cx, cy) with the given radius, over a screen of w by h (CSS pixels). */
  draw(ctx: CanvasRenderingContext2D, map: GlobeMap, view: GlobeView, light: GlobeLight, cx: number, cy: number, radius: number, w: number, h: number): void;
  /** Milliseconds the last draw took (for comparing renderers). */
  readonly lastMs: number;
  /** Pixels painted per frame (after the reduction), for comparing renderers. */
  readonly pixels: number;
}

const ASIN_STEPS = 16384;
/** Fine detail: this many detail pixels per map texel. */
const DETAIL_PER_TEXEL = 4;
const DETAIL = 256;

export class CanvasGlobeRenderer implements GlobeRenderer {
  readonly name = 'canvas2d';
  lastMs = 0;
  pixels = 0;
  private key = '';
  private canvas: HTMLCanvasElement | null = null;
  private image: ImageData | null = null;
  /** Pixels as signed 32-bit numbers: whole-number maths stays fast (unsigned values above 2^31 do not). */
  private out: Int32Array | null = null;
  private colourView: Int32Array | null = null;
  private colourOf: Uint32Array | null = null;
  /** Buffer pixels on the globe, and per pixel: view normal, edge alpha, roundness shading. */
  private idx = new Int32Array(0);
  private nx = new Float32Array(0);
  private ny = new Float32Array(0);
  private nz = new Float32Array(0);
  private alpha = new Uint8Array(0);
  private limb = new Float32Array(0);
  /** Map row (times width), and the detail row, for a view-space height: no asin per pixel. */
  private rowOf = new Int32Array(ASIN_STEPS + 1);
  private detailRowOf = new Int32Array(ASIN_STEPS + 1);
  private rowMapWidth = 0;
  /** Painted grain and brush texture laid over the map (brightness x 256). */
  private detail = makeDetail();
  private bufW = 0;
  private bufH = 0;

  /** pixelBudget: most pixels painted per frame; the copy of the screen is reduced to fit. */
  constructor(private pixelBudget: number) {}

  private build(w: number, h: number, cx: number, cy: number, radius: number, devicePx: number): void {
    // When the automatic resolution is lowered (slow frames), the globe gets fewer pixels too.
    const full = Math.min(2, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
    const lowered = Math.min(1, devicePx / full);
    const scale = Math.min(devicePx, Math.sqrt(this.pixelBudget / Math.max(1, w * h)) * lowered);
    const bw = Math.max(16, Math.round(w * scale));
    const bh = Math.max(16, Math.round(h * scale));
    this.bufW = bw;
    this.bufH = bh;
    const c = document.createElement('canvas');
    c.width = bw;
    c.height = bh;
    const g = c.getContext('2d');
    if (!g) throw new Error('Canvas 2D is not available.');
    this.canvas = c;
    this.image = g.createImageData(bw, bh);
    this.out = new Int32Array(this.image.data.buffer);
    this.out.fill(0);
    const sx = w / bw, sy = h / bh;
    const rPx = radius / sx; // radius in buffer pixels (for the anti-aliased rim)
    const list: number[] = [];
    const nxs: number[] = [], nys: number[] = [], nzs: number[] = [], al: number[] = [], lm: number[] = [];
    for (let y = 0; y < bh; y++) {
      for (let x = 0; x < bw; x++) {
        let dx = ((x + 0.5) * sx - cx) / radius;
        let dy = (cy - (y + 0.5) * sy) / radius;
        const d = Math.hypot(dx, dy);
        if (d > 1 + 1.5 / rPx) continue;
        list.push(y * bw + x);
        al.push(Math.round(255 * Math.min(1, Math.max(0, (1 - d) * rPx / 1.5 + 0.5))));
        if (d > 0.9999) {
          dx /= d / 0.9999;
          dy /= d / 0.9999;
        }
        const z = Math.sqrt(Math.max(0, 1 - dx * dx - dy * dy));
        nxs.push(dx);
        nys.push(dy);
        nzs.push(z);
        lm.push(0.72 + 0.28 * Math.sqrt(z));
      }
    }
    this.idx = Int32Array.from(list);
    this.nx = Float32Array.from(nxs);
    this.ny = Float32Array.from(nys);
    this.nz = Float32Array.from(nzs);
    this.alpha = Uint8Array.from(al);
    this.limb = Float32Array.from(lm);
    this.pixels = list.length;
  }

  private buildRows(map: GlobeMap): void {
    this.rowMapWidth = map.width;
    for (let t = 0; t <= ASIN_STEPS; t++) {
      const lat = Math.asin((t / ASIN_STEPS) * 2 - 1);
      const rowF = ((Math.PI / 2 - lat) / Math.PI) * map.height;
      const row = Math.min(map.height - 1, Math.max(0, Math.floor(rowF)));
      this.rowOf[t] = row * map.width;
      this.detailRowOf[t] = (Math.floor(rowF * DETAIL_PER_TEXEL) & (DETAIL - 1)) * DETAIL;
    }
  }

  draw(ctx: CanvasRenderingContext2D, map: GlobeMap, view: GlobeView, light: GlobeLight, cx: number, cy: number, radius: number, w: number, h: number): void {
    const t0 = performance.now();
    const devicePx = ctx.getTransform().a || 1;
    const key = `${w}x${h}:${cx},${cy}:${radius}:${devicePx}`;
    if (key !== this.key) {
      this.key = key;
      this.build(w, h, cx, cy, radius, devicePx);
    }
    if (this.rowMapWidth !== map.width) this.buildRows(map);
    if (this.colourOf !== map.colour) {
      this.colourOf = map.colour;
      this.colourView = new Int32Array(map.colour.buffer, map.colour.byteOffset, map.colour.length);
    }
    const out = this.out!, colour = this.colourView!, rowOf = this.rowOf, dRowOf = this.detailRowOf, detail = this.detail;
    const { idx, nx, ny, nz, alpha, limb } = this;
    const W = map.width, mask = W - 1, dMask = DETAIL - 1;
    const sP = Math.sin(view.centreLat), cP = Math.cos(view.centreLat);
    const lonScale = W / (Math.PI * 2);
    // Texel column of the view centre; a large whole number keeps the sum positive before masking.
    const lonBase = (view.centreLon + Math.PI) * lonScale + W * 64;
    const sx = light.sun.x, sy = light.sun.y, sz = light.sun.z;
    const amb = light.ambient, dif = 1 - amb;
    const n = idx.length;
    for (let k = 0; k < n; k++) {
      const x = nx[k]!, y = ny[k]!, z = nz[k]!;
      const wy = y * cP + z * sP;
      const wz = z * cP - y * sP;
      const t = ((wy + 1) * 0.5 * ASIN_STEPS + 0.5) | 0;
      // atan2(x, wz), inlined (the same fast polynomial as fastAtan2 in GlobeView).
      const ax = x < 0 ? -x : x, az = wz < 0 ? -wz : wz;
      const big = ax > az ? ax : az;
      const a = big > 0 ? (ax > az ? az : ax) / big : 0;
      const q = a * a;
      let ang = ((-0.0464964749 * q + 0.15931422) * q - 0.327622764) * q * a + a;
      if (ax > az) ang = 1.5707963267948966 - ang;
      if (wz < 0) ang = 3.141592653589793 - ang;
      if (x < 0) ang = -ang;
      const colF = ang * lonScale + lonBase;
      const c = colour[rowOf[t]! + ((colF | 0) & mask)]!;
      const grain = detail[dRowOf[t]! + (((colF * DETAIL_PER_TEXEL) | 0) & dMask)]!;
      // Sunlight: lit around the sun, dim beyond; a warm glow close to it.
      let d = x * sx + y * sy + z * sz;
      if (d < 0) d = 0;
      const d2 = d * d, d8 = d2 * d2 * d2 * d2;
      const b = (amb + dif * d) * limb[k]! * grain * (1 / 256);
      const warm = d8 * 60;
      let r = ((c & 255) * b * (1 + 0.22 * d8) + warm) | 0;
      let g = (((c >> 8) & 255) * b * (1 + 0.1 * d8) + warm * 0.75) | 0;
      let bl = (((c >> 16) & 255) * b + warm * 0.3) | 0;
      if (r > 255) r = 255;
      if (g > 255) g = 255;
      if (bl > 255) bl = 255;
      out[idx[k]!] = (alpha[k]! << 24) | (bl << 16) | (g << 8) | r;
    }
    const g2 = this.canvas!.getContext('2d')!;
    g2.putImageData(this.image!, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.canvas!, 0, 0, w, h);
    ctx.restore();
    this.lastMs = performance.now() - t0;
  }
}

/** A tile of painted detail: soft brush blotches plus fine grain, as brightness x 256 (about 0.8 to 1.15). */
function makeDetail(): Uint16Array {
  const out = new Uint16Array(DETAIL * DETAIL);
  let s = 12345;
  const rnd = (): number => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
  // Value noise on a coarse grid that wraps, for brush blotches.
  const G = 16;
  const grid = Array.from({ length: G * G }, rnd);
  const at = (x: number, y: number): number => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const fx = x - xi, fy = y - yi;
    const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
    const g = (a: number, b: number): number => grid[((b + G) % G) * G + ((a + G) % G)]!;
    return (g(xi, yi) * (1 - u) + g(xi + 1, yi) * u) * (1 - v) + (g(xi, yi + 1) * (1 - u) + g(xi + 1, yi + 1) * u) * v;
  };
  for (let y = 0; y < DETAIL; y++) {
    for (let x = 0; x < DETAIL; x++) {
      const blot = at((x / DETAIL) * G, (y / DETAIL) * G) * 0.6 + at((x / DETAIL) * G * 2 + 3, (y / DETAIL) * G * 2 + 7) * 0.4;
      // Brush strokes run sideways a little (stretched in x).
      const stroke = at((x / DETAIL) * G * 0.5 + 1, (y / DETAIL) * G * 3);
      const v = 0.86 + 0.16 * blot + 0.08 * stroke + (rnd() - 0.5) * 0.12;
      out[y * DETAIL + x] = Math.round(v * 256);
    }
  }
  return out;
}
