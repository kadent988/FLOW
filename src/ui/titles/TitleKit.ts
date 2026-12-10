/**
 * The title screen designs (menu redo, owner 2026-12-07): what every design gets and the shared tools
 * (light, grain, vignette, the wordmark, the gear and quit marks). Each design is its own file and draws
 * the whole title screen; Menu keeps the clicks, the settings page and the launch.
 */
import type { Box } from '../MenuLayout.js';
import type { StageCard } from '../Menu.js';

export type Rgb = [number, number, number];

/** What a design draws from, once per frame. */
export interface TitleState {
  ctx: CanvasRenderingContext2D;
  w: number;
  h: number;
  /** Pixels per unit (1/1000 of the shorter side). */
  k: number;
  time: number;
  dt: number;
  /** The cursor, and its lean from the centre (-1..1, eased). */
  mx: number;
  my: number;
  leanX: number;
  leanY: number;
  stages: readonly StageCard[];
  /** How awake a target is (0..1, eased) and its click flash, by id: stage0..5, gear, quit, version. */
  hover: (id: string) => number;
  flash: (id: string) => number;
  /** The stage under the cursor (-1: none), and the last one that was (it stays chosen). */
  hovered: number;
  focus: number;
  version: string;
  hasQuit: boolean;
  /** The plant room's mark shows. */
  hasPlant: boolean;
  /** A picked stage opening (t 0..1), or null. */
  launch: { i: number; t: number } | null;
  /** Settings is open over the title: keep quiet. */
  quiet: boolean;
}

export interface TitleLayout {
  stages: Box[];
  gear: Box;
  quit: Box;
  /** The plant room (owner 2026-12-09: a little plant icon in the main menu). */
  plant: Box;
  version: Box;
}

export interface TitleDesign {
  /** Short name, shown in the look picker. */
  name: string;
  layout(w: number, h: number, k: number, hasQuit: boolean): TitleLayout;
  draw(s: TitleState): void;
}

/** Each stage's colour: background deep, accent bright (from the stage pictures). */
export const STAGE_COLOURS: readonly { deep: Rgb; accent: Rgb; glow: Rgb }[] = [
  { deep: [3, 22, 30], accent: [80, 215, 200], glow: [150, 240, 230] },
  { deep: [6, 24, 48], accent: [235, 150, 70], glow: [180, 225, 255] },
  { deep: [26, 20, 40], accent: [230, 160, 110], glow: [255, 220, 150] },
  { deep: [18, 12, 20], accent: [255, 190, 110], glow: [255, 225, 170] },
  { deep: [10, 6, 30], accent: [170, 180, 255], glow: [220, 210, 255] },
  { deep: [30, 30, 34], accent: [240, 240, 255], glow: [255, 255, 255] },
];

export const FONT_THIN = '"Segoe UI Light", "Segoe UI", system-ui, sans-serif';
export const FONT_WIDE = '"Bahnschrift", "Segoe UI", system-ui, sans-serif';
export const FONT_SERIF = '"Georgia", "Cambria", "Times New Roman", serif';

export const rgba = (c: Rgb, a: number): string => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
export const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const smooth = (x: number): number => {
  const c = Math.max(0, Math.min(1, x));
  return c * c * (3 - 2 * c);
};
export const ease = (v: number, to: number, rate: number, dt: number): number => v + (to - v) * (1 - Math.exp(-rate * dt));
export const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Canvas letter spacing (Chromium); harmless where missing. */
export function spacing(ctx: CanvasRenderingContext2D, px: number): void {
  (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px.toFixed(1)}px`;
}

/** A soft round light. */
export function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: Rgb, a: number): void {
  if (r <= 0 || a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(c, a));
  g.addColorStop(0.4, rgba(c, a * 0.35));
  g.addColorStop(1, rgba(c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** Darker toward the edges. */
export function vignette(ctx: CanvasRenderingContext2D, w: number, h: number, a = 0.7, inner = 0.35): void {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * inner, w / 2, h / 2, Math.hypot(w, h) * 0.55);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, `rgba(0,0,0,${a})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

let grainCanvas: HTMLCanvasElement | null = null;
/** Film grain, shifting each frame. */
export function grain(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, a = 0.05): void {
  if (!grainCanvas) {
    grainCanvas = document.createElement('canvas');
    grainCanvas.width = grainCanvas.height = 256;
    const g = grainCanvas.getContext('2d')!;
    const img = g.createImageData(256, 256);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  }
  const p = ctx.createPattern(grainCanvas, 'repeat');
  if (!p) return;
  const f = Math.floor(time * 24);
  p.setTransform(new DOMMatrix([1, 0, 0, 1, hash(f) * 256, hash(f + 7) * 256]));
  ctx.save();
  ctx.globalAlpha = a;
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = p;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

/** Motes drifting up through the picture (seeded, endless). */
export function motes(ctx: CanvasRenderingContext2D, w: number, h: number, time: number, k: number, c: Rgb, count = 60, a = 0.5, px = 0, py = 0): void {
  for (let i = 0; i < count; i++) {
    const depth = 0.3 + hash(i * 3.1) * 0.7;
    const speed = (8 + 22 * depth) * k;
    const x = ((hash(i) * w + Math.sin(time * 0.3 + i) * 20 * k + px * 30 * depth * k) % w + w) % w;
    const y = (((hash(i + 0.5) * h - time * speed + py * 20 * depth * k) % h) + h) % h;
    const r = (0.6 + 1.6 * depth) * k + 0.4;
    const tw = 0.5 + 0.5 * Math.sin(time * (0.8 + hash(i + 9)) + i);
    ctx.fillStyle = rgba(c, a * depth * tw);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** A wobbling soft cell outline path. */
export function blobPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, seed: number, wob = 0.06, n = 48): void {
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + wob * Math.sin(a * 3 + t * 1.1 + seed) + wob * 0.6 * Math.sin(a * 5 - t * 1.6 + seed * 2));
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

export interface WordmarkLook {
  size: number;
  weight?: number;
  font?: string;
  track?: number;
  colour?: Rgb;
  alpha?: number;
  /** A band of light that sweeps across now and then. */
  sweep?: boolean;
  glowColour?: Rgb;
  glowBlur?: number;
  align?: CanvasTextAlign;
}

/** FLOW. Letter spacing is balanced so the word sits centred. */
export function wordmark(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, time: number, o: WordmarkLook): void {
  const track = o.track ?? o.size * 0.5;
  const colour = o.colour ?? [255, 255, 255];
  ctx.save();
  ctx.font = `${o.weight ?? 200} ${Math.round(o.size)}px ${o.font ?? FONT_THIN}`;
  ctx.textAlign = o.align ?? 'center';
  ctx.textBaseline = 'middle';
  spacing(ctx, track);
  const tx = (o.align ?? 'center') === 'center' ? x + track / 2 : x;
  if (o.glowColour) {
    ctx.shadowColor = rgba(o.glowColour, 0.6 * (o.alpha ?? 1));
    ctx.shadowBlur = o.glowBlur ?? o.size * 0.5;
  }
  ctx.fillStyle = rgba(colour, o.alpha ?? 1);
  ctx.fillText(text, tx, y);
  ctx.shadowBlur = 0;
  if (o.sweep) {
    // The sweep: the word again, through a moving bright gradient.
    const width = ctx.measureText(text).width;
    const left = (o.align ?? 'center') === 'center' ? x - width / 2 : x;
    const p = ((time * 0.12) % 1.6) - 0.3;
    const sx = left + width * p;
    const g = ctx.createLinearGradient(sx - o.size, y - o.size, sx + o.size, y + o.size);
    g.addColorStop(0, 'rgba(255,255,255,0)');
    g.addColorStop(0.5, `rgba(255,255,255,${(0.55 * (o.alpha ?? 1)).toFixed(3)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = g;
    ctx.fillText(text, tx, y);
  }
  ctx.restore();
}

/** The settings gear. */
export function gear(ctx: CanvasRenderingContext2D, b: Box, k: number, time: number, hv: number, c: Rgb = [255, 255, 255]): void {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const r = 11 * k + 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(time * 0.15 + hv * 0.8);
  ctx.strokeStyle = rgba(c, 0.4 + 0.55 * hv);
  ctx.lineWidth = Math.max(1, 1.5 * k);
  ctx.beginPath();
  for (let i = 0; i <= 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    const rr = r * (Math.cos(a * 8) > 0.35 ? 1 : 0.78);
    if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/** The plant room's mark: a sprout in a small pot, its leaves lifting a little when hovered. */
export function plantMark(ctx: CanvasRenderingContext2D, b: Box, k: number, time: number, hv: number, c: Rgb = [255, 255, 255]): void {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const u = 9 * k + 2;
  const sway = Math.sin(time * 0.8) * 0.05;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = rgba(c, 0.4 + 0.55 * hv);
  ctx.lineWidth = Math.max(1, 1.5 * k);
  ctx.lineCap = ctx.lineJoin = 'round';
  // The pot: a small tapered cup.
  ctx.beginPath();
  ctx.moveTo(-u * 0.62, u * 0.35);
  ctx.lineTo(-u * 0.45, u * 1.1);
  ctx.lineTo(u * 0.45, u * 1.1);
  ctx.lineTo(u * 0.62, u * 0.35);
  ctx.closePath();
  ctx.stroke();
  // The stem and two leaves.
  ctx.rotate(sway);
  ctx.beginPath();
  ctx.moveTo(0, u * 0.35);
  ctx.quadraticCurveTo(u * 0.05, -u * 0.2, 0, -u * 0.55);
  ctx.stroke();
  const lift = hv * 0.25;
  for (const sd of [-1, 1]) {
    ctx.save();
    ctx.translate(0, -u * 0.25 + (sd > 0 ? -u * 0.25 : 0));
    ctx.rotate(sd * (0.9 - lift));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(-u * 0.28, -u * 0.38, 0, -u * 0.8);
    ctx.quadraticCurveTo(u * 0.28, -u * 0.38, 0, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/** The quit mark (a power symbol). */
export function quitMark(ctx: CanvasRenderingContext2D, b: Box, k: number, hv: number, c: Rgb = [255, 255, 255]): void {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const r = 9 * k + 2;
  ctx.save();
  ctx.strokeStyle = rgba(c, 0.3 + 0.6 * hv);
  ctx.lineWidth = Math.max(1, 1.5 * k);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2 + 0.6, -Math.PI / 2 - 0.6 + Math.PI * 2);
  ctx.moveTo(cx, cy - r * 1.15);
  ctx.lineTo(cx, cy - r * 0.2);
  ctx.stroke();
  ctx.restore();
}

/** Small spaced text. */
export function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, c: Rgb, a: number, o: { align?: CanvasTextAlign; track?: number; weight?: number; font?: string; base?: CanvasTextBaseline } = {}): number {
  ctx.save();
  ctx.font = `${o.weight ?? 300} ${Math.round(size)}px ${o.font ?? FONT_THIN}`;
  ctx.textAlign = o.align ?? 'left';
  ctx.textBaseline = o.base ?? 'middle';
  const track = o.track ?? size * 0.3;
  spacing(ctx, track);
  const ax = (o.align ?? 'left') === 'center' ? x + track / 2 : x;
  ctx.fillStyle = rgba(c, a);
  ctx.fillText(text, ax, y);
  const width = ctx.measureText(text).width;
  ctx.restore();
  return width;
}

/** The common corner pieces: gear and quit bottom-left, version bottom-right. */
export function cornerLayout(w: number, h: number, k: number, hasQuit = true): { gear: Box; quit: Box; plant: Box; version: Box } {
  const s = 44 * k;
  return {
    gear: { x: 26 * k, y: h - 26 * k - s, w: s, h: s },
    quit: { x: 26 * k + s + 10 * k, y: h - 26 * k - s, w: s, h: s },
    plant: { x: 26 * k + (s + 10 * k) * (hasQuit ? 2 : 1), y: h - 26 * k - s, w: s, h: s },
    version: { x: w - 150 * k, y: h - 60 * k, w: 130 * k, h: 44 * k },
  };
}

/** Draw the corner pieces. */
export function corners(s: TitleState, lay: TitleLayout, c: Rgb = [255, 255, 255], versionAt?: { x: number; y: number; align: CanvasTextAlign }): void {
  const { ctx, k, time } = s;
  if (s.quiet) return;
  gear(ctx, lay.gear, k, time, s.hover('gear'), c);
  if (s.hasQuit) quitMark(ctx, lay.quit, k, s.hover('quit'), c);
  if (s.hasPlant) plantMark(ctx, lay.plant, k, time, s.hover('plant'), c);
  if (s.version) {
    const at = versionAt ?? { x: lay.version.x + lay.version.w - 4 * k, y: lay.version.y + lay.version.h / 2, align: 'right' as CanvasTextAlign };
    label(ctx, s.version, at.x, at.y, 12 * k + 3, c, 0.3 + 0.6 * s.hover('version'), { align: at.align, track: 2 * k });
  }
}

/** Whether a stage can be played. */
export const isOpen = (s: TitleState, i: number): boolean => s.stages[i]?.open ?? false;
export const stageName = (s: TitleState, i: number): string => (s.stages[i]?.name ?? '').toUpperCase();
