/**
 * Brush stamping (ORIGIN visual upgrade, build step 4). Strokes are laid down as a row of overlapping
 * dabs of paint, each one a small baked picture of a brush mark: bristle streaks running along the
 * stroke, lighter and darker bristles, ragged dry ends. Stamps are made here in code (no image assets),
 * a few shapes each, and tinted per colour once, then cached, so stamping is a handful of image copies.
 * Every number is a proposal.
 */
import type { Rgb } from './Palette.js';
import { Rng, mixSeed } from './Random.js';

/** Stamp size in pixels (long side along the stroke). */
const STAMP_W = 64;
const STAMP_H = 32;
/** Shapes of dab (picked by seed). */
const VARIANTS = 4;
/** Most tinted stamps kept (colours are rounded, so few are needed). */
const KEEP = 160;

/** The dab's shape and bristles, white with alpha (tinted later). */
function makeMask(variant: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = STAMP_W;
  c.height = STAMP_H;
  const ctx = c.getContext('2d')!;
  const r = new Rng(mixSeed(7310, variant));
  // The body of the dab: an uneven, soft-ended lozenge.
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  const n = 20;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rx = (STAMP_W / 2 - 2) * (0.92 + 0.08 * r.float());
    const ry = (STAMP_H / 2 - 2) * (0.8 + 0.2 * r.float());
    // Squarer along the stroke, so dabs join into a continuous band.
    const cx = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 0.6);
    const x = STAMP_W / 2 + cx * rx;
    const y = STAMP_H / 2 + Math.sin(a) * ry;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.fill();
  // Dry bristle gaps: thin streaks cut out along the stroke, mostly toward the ends.
  ctx.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 9; i++) {
    const y = 2 + r.float() * (STAMP_H - 4);
    const start = r.float() < 0.5 ? 0 : STAMP_W * (0.55 + 0.4 * r.float());
    const len = STAMP_W * (0.15 + 0.35 * r.float());
    ctx.globalAlpha = 0.35 + 0.5 * r.float();
    ctx.fillRect(start, y, len, 0.8 + r.float() * 1.4);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  return c;
}

const masks: HTMLCanvasElement[] = [];
/** Bristle shading per shape: light and dark streaks, drawn over the colour. */
const streaks: HTMLCanvasElement[] = [];
const tinted = new Map<string, HTMLCanvasElement>();

function streakLayer(variant: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = STAMP_W;
  c.height = STAMP_H;
  const ctx = c.getContext('2d')!;
  const r = new Rng(mixSeed(7311, variant));
  for (let i = 0; i < 16; i++) {
    const y = r.float() * STAMP_H;
    const light = r.float() < 0.45;
    ctx.fillStyle = light ? 'rgba(255,255,255,1)' : 'rgba(0,0,0,1)';
    ctx.globalAlpha = (light ? 0.1 : 0.16) * (0.5 + r.float());
    ctx.fillRect(r.float() * STAMP_W * 0.3, y, STAMP_W * (0.5 + 0.5 * r.float()), 0.7 + r.float() * 1.6);
  }
  return c;
}

/** The dab of one shape in one colour. */
export function stamp(c: Rgb, seed: number): HTMLCanvasElement {
  const v = ((seed % VARIANTS) + VARIANTS) % VARIANTS;
  // Colours rounded to 8 levels a channel step, so a fading colour does not make endless stamps.
  const q = (x: number): number => Math.max(0, Math.min(255, Math.round(x / 8) * 8));
  const key = `${v}:${q(c[0])},${q(c[1])},${q(c[2])}`;
  let s = tinted.get(key);
  if (s) return s;
  masks[v] ??= makeMask(v);
  streaks[v] ??= streakLayer(v);
  s = document.createElement('canvas');
  s.width = STAMP_W;
  s.height = STAMP_H;
  const ctx = s.getContext('2d')!;
  ctx.drawImage(masks[v]!, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = `rgb(${q(c[0])}, ${q(c[1])}, ${q(c[2])})`;
  ctx.fillRect(0, 0, STAMP_W, STAMP_H);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.drawImage(streaks[v]!, 0, 0);
  tinted.set(key, s);
  if (tinted.size > KEEP) tinted.delete(tinted.keys().next().value as string);
  return s;
}

/** One dab at (x, y), `length` along `angle`, `width` across. */
export function dab(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number, width: number, c: Rgb, seed: number, alpha = 1): void {
  if (length <= 0.2 || width <= 0.2 || alpha <= 0.01) return;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * alpha;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.drawImage(stamp(c, seed), -length / 2, -width / 2, length, width);
  ctx.restore();
  ctx.globalAlpha = was;
}

/**
 * A stroke along a line of points: overlapping dabs, each `width(i)` wide (full width, at point i), laid
 * along the line's direction. Where the width is 0 the stroke breaks.
 */
export function stroke(ctx: CanvasRenderingContext2D, pts: readonly { x: number; y: number }[], width: (i: number) => number, c: Rgb, seed: number, alpha = 1): void {
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!;
    const a = pts[Math.max(0, i - 1)]!;
    const b = pts[Math.min(pts.length - 1, i + 1)]!;
    const w = width(i);
    if (w <= 0.2) continue;
    const step = Math.hypot(b.x - a.x, b.y - a.y) / (b === a ? 1 : i === 0 || i === pts.length - 1 ? 1 : 2);
    dab(ctx, p.x, p.y, Math.atan2(b.y - a.y, b.x - a.x), Math.max(w * 1.3, step * 1.9), w, c, seed + i, alpha);
  }
}
