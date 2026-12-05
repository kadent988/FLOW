/**
 * ALONE's hand-drawn look (owner, 2026-12-05, entry 124: drawn and grainy, like the white void of
 * SpongeBob's "SB-129", not clean and modern). Every shape is a wobbly double ink line around a flat
 * cartoon colour with a cel shadow, slightly off register like a printed cel; letters are handwritten;
 * the paper is warm, mottled and grainy, and the grain boils. All of it is a proposal.
 */
import type { Shape, ShapeKind } from './AloneSim.js';

type Pt = [number, number];

/** Dark brown-black ink. */
export const INK = 'rgba(40, 31, 29, 0.92)';
export const PAPER = '#f3efe4';
/** A handwritten face first (Windows has Ink Free), symbols from whatever has them. */
export const HAND_FONT = '"Ink Free", "Segoe Print", "Comic Sans MS", "Chalkboard SE", "Segoe UI Symbol", "Noto Sans Symbols", cursive';

/** A steady pseudo-random number in 0..1 for (seed, i). */
export function rnd(seed: number, i: number): number {
  const v = Math.sin(seed * 12.9898 + i * 78.233 + 0.517) * 43758.5453;
  return v - Math.floor(v);
}

const rgb = (c: readonly number[], a = 1): string => `rgba(${Math.round(c[0]!)},${Math.round(c[1]!)},${Math.round(c[2]!)},${a.toFixed(3)})`;
/** The shadow side of a colour: darker and a little cooler. */
const shade = (c: readonly number[]): number[] => [c[0]! * 0.66, c[1]! * 0.68, c[2]! * 0.8];

/** Corners joined by edges cut into `parts`, each point nudged a little: a line drawn by hand. */
function wobblyPolygon(corners: Pt[], r: number, seed: number, parts: number): Pt[] {
  const out: Pt[] = [];
  const n = corners.length;
  for (let c = 0; c < n; c++) {
    const [ax, ay] = corners[c]!;
    const [bx, by] = corners[(c + 1) % n]!;
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const nx = -(by - ay) / len;
    const ny = (bx - ax) / len;
    for (let p = 0; p < parts; p++) {
      const t = p / parts;
      const j = p === 0 ? 0 : (rnd(seed, c * 13 + p) - 0.5) * r * 0.06;
      out.push([ax + (bx - ax) * t + nx * j, ay + (by - ay) * t + ny * j]);
    }
  }
  return out;
}

/** The outline of a shape `r` big, pointing along +x. `seed` changes the wobble (a new seed = the line redrawn). */
export function inkPoints(kind: ShapeKind, r: number, seed: number): Pt[] {
  const jit = (i: number): number => (rnd(seed, 100 + i) - 0.5) * r * 0.13;
  switch (kind) {
    case 'circle':
    case 'ring':
    case 'glyph': {
      const n = Math.max(14, Math.min(48, Math.round(12 + r * 0.5)));
      const p1 = rnd(seed, 1) * 6.283;
      const p2 = rnd(seed, 2) * 6.283;
      const egg = 1 + (rnd(seed, 3) - 0.5) * 0.12;
      const pts: Pt[] = [];
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2;
        const rr = r * (1 + 0.035 * Math.sin(2 * a + p1) + 0.02 * Math.sin(5 * a + p2));
        pts.push([Math.cos(a) * rr * egg, Math.sin(a) * rr / egg]);
      }
      return pts;
    }
    case 'square': {
      const h = r * 0.85;
      return wobblyPolygon([[-h + jit(0), -h + jit(1)], [h + jit(2), -h + jit(3)], [h + jit(4), h + jit(5)], [-h + jit(6), h + jit(7)]], r, seed, 3);
    }
    case 'triangle':
      return wobblyPolygon([[r * 1.15 + jit(0), jit(1)], [-r * 0.6 + jit(2), r + jit(3)], [-r * 0.6 + jit(4), -r + jit(5)]], r, seed, 3);
    case 'bar':
      return wobblyPolygon([[-r * 1.2 + jit(0), -r * 0.4], [r * 1.2 + jit(1), -r * 0.4 + jit(2) * 0.3], [r * 1.2 + jit(3), r * 0.4], [-r * 1.2 + jit(4), r * 0.4 + jit(5) * 0.3]], r, seed, 4);
  }
}

/** A smooth closed path through the points (curves through their midpoints, so corners come out soft). */
export function trace(ctx: CanvasRenderingContext2D, pts: readonly Pt[], scale = 1): void {
  const n = pts.length;
  const mid = (i: number): Pt => {
    const a = pts[i % n]!;
    const b = pts[(i + 1) % n]!;
    return [((a[0] + b[0]) / 2) * scale, ((a[1] + b[1]) / 2) * scale];
  };
  ctx.beginPath();
  const m0 = mid(n - 1);
  ctx.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    const m = mid(i);
    ctx.quadraticCurveTo(p[0] * scale, p[1] * scale, m[0], m[1]);
  }
  ctx.closePath();
}

/**
 * One shape at (x, y), `k` its size share (animating in), `boil` the drawing's frame: a live shape is
 * redrawn with a new wobble every few frames, like hand-drawn animation; a settled one keeps boil 0.
 * World units.
 */
export function drawShape(ctx: CanvasRenderingContext2D, s: Shape, x: number, y: number, k: number, boil = 0): void {
  const r = s.r * k;
  if (r <= 0.3) return;
  const seed = s.id * 1.618 + boil * 7.31;
  const line = Math.min(4.2, Math.max(1.4, r * 0.11));
  ctx.save();
  ctx.translate(x, y);
  if (s.kind === 'glyph') {
    drawGlyph(ctx, s, r, seed, line);
    ctx.restore();
    return;
  }
  ctx.rotate(s.angle);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const pts = inkPoints(s.kind, r, seed);
  // Light from the top left of the screen, whatever way the shape turns.
  const lx = -Math.cos(s.angle) * 0.7 - Math.sin(s.angle) * 0.7;
  const ly = Math.sin(s.angle) * 0.7 - Math.cos(s.angle) * 0.7;

  if (s.kind === 'ring') {
    const band = Math.max(3, r * 0.08);
    trace(ctx, pts);
    ctx.strokeStyle = rgb(s.colour, s.alpha);
    ctx.lineWidth = band;
    ctx.stroke();
    ctx.lineWidth = Math.max(1.2, line * 0.6);
    ctx.strokeStyle = INK;
    trace(ctx, pts, 1 + band / 2 / r);
    ctx.stroke();
    trace(ctx, inkPoints('ring', r, seed + 0.5), 1 - band / 2 / r);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // The colour, a little off register from its line, with a cel shadow on the far side from the light.
  const ox = (rnd(s.id, 9) - 0.5) * r * 0.16;
  const oy = (rnd(s.id, 10) - 0.5) * r * 0.16;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.globalAlpha = s.alpha;
  trace(ctx, pts);
  ctx.fillStyle = rgb(shade(s.colour));
  ctx.fill();
  ctx.clip();
  ctx.save();
  ctx.translate(lx * r * 0.3, ly * r * 0.3);
  trace(ctx, pts);
  ctx.fillStyle = rgb(s.colour);
  ctx.fill();
  ctx.restore();
  // A few crayon strokes across the colour.
  if (r > 6) {
    ctx.strokeStyle = rgb(shade(s.colour), 0.35);
    ctx.lineWidth = Math.max(0.8, r * 0.05);
    const strokes = 3 + Math.floor(rnd(s.id, 11) * 3);
    for (let i = 0; i < strokes; i++) {
      const u = (i + 0.5) / strokes - 0.5;
      ctx.beginPath();
      ctx.moveTo(-r * 1.4, u * r * 2.4 - r * 0.6);
      ctx.lineTo(r * 1.4, u * r * 2.4 + r * 0.6 + (rnd(seed, 20 + i) - 0.5) * r * 0.3);
      ctx.stroke();
    }
  }
  // A cartoon shine.
  if (r > 7 && s.kind !== 'bar') {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
    ctx.lineWidth = Math.max(1, r * 0.1);
    const a0 = Math.atan2(ly, lx);
    ctx.beginPath();
    ctx.arc(lx * r * 0.3, ly * r * 0.3, r * 0.42, a0 - 0.5, a0 + 0.3);
    ctx.stroke();
  }
  ctx.restore();

  // The ink: a firm line and a fainter second pass, as if sketched twice.
  trace(ctx, pts);
  ctx.strokeStyle = INK;
  ctx.lineWidth = line;
  ctx.stroke();
  trace(ctx, inkPoints(s.kind, r, seed + 0.37));
  ctx.globalAlpha = 0.35;
  ctx.lineWidth = line * 0.55;
  ctx.stroke();
  ctx.restore();
}

/** A letter, number or symbol: colour with a drop of shadow, then the handwritten ink line over it. */
function drawGlyph(ctx: CanvasRenderingContext2D, s: Shape, r: number, seed: number, line: number): void {
  const ch = s.char ?? '?';
  ctx.rotate(s.angle + (rnd(seed, 4) - 0.5) * 0.06);
  ctx.font = `${Math.round(r * 2.1 * 10) / 10}px ${HAND_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const ox = (rnd(s.id, 9) - 0.5) * r * 0.12;
  const oy = (rnd(s.id, 10) - 0.5) * r * 0.12;
  ctx.globalAlpha = s.alpha;
  ctx.fillStyle = rgb(shade(s.colour));
  ctx.fillText(ch, ox + r * 0.09, oy + r * 0.1);
  ctx.fillStyle = rgb(s.colour);
  ctx.fillText(ch, ox, oy);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = INK;
  ctx.lineWidth = Math.max(1, line * 0.6);
  ctx.strokeText(ch, (rnd(seed, 5) - 0.5) * r * 0.04, (rnd(seed, 6) - 0.5) * r * 0.04);
}

/** A hand-drawn ink stroke from (x0, y0) to (x1, y1), bowing a little. */
export function inkLine(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, width: number, seed: number, alpha = 0.9): void {
  const bow = (rnd(seed, 1) - 0.5) * Math.hypot(x1 - x0, y1 - y0) * 0.18;
  const mx = (x0 + x1) / 2 - ((y1 - y0) / (Math.hypot(x1 - x0, y1 - y0) || 1)) * bow;
  const my = (y0 + y1) / 2 + ((x1 - x0) / (Math.hypot(x1 - x0, y1 - y0) || 1)) * bow;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.quadraticCurveTo(mx, my, x1, y1);
  ctx.strokeStyle = `rgba(40, 31, 29, ${alpha.toFixed(3)})`;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

/** The paper, made once per screen size: warm, softly mottled, a few fibres, darker toward the edges. */
export function makePaper(width: number, height: number, seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(width));
  c.height = Math.max(1, Math.round(height));
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = PAPER;
  ctx.fillRect(0, 0, c.width, c.height);
  const big = Math.max(c.width, c.height);
  for (let i = 0; i < 46; i++) {
    const x = rnd(seed, i * 3) * c.width;
    const y = rnd(seed, i * 3 + 1) * c.height;
    const r = big * (0.06 + 0.22 * rnd(seed, i * 3 + 2));
    const light = i % 3 === 0;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, light ? 'rgba(255, 253, 246, 0.35)' : 'rgba(214, 204, 184, 0.12)');
    g.addColorStop(1, light ? 'rgba(255, 253, 246, 0)' : 'rgba(214, 204, 184, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 260; i++) {
    const x = rnd(seed + 5, i * 4) * c.width;
    const y = rnd(seed + 5, i * 4 + 1) * c.height;
    const a = rnd(seed + 5, i * 4 + 2) * Math.PI;
    const len = big * (0.004 + 0.012 * rnd(seed + 5, i * 4 + 3));
    ctx.strokeStyle = `rgba(120, 104, 86, ${(0.04 + 0.05 * rnd(seed + 6, i)).toFixed(3)})`;
    ctx.lineWidth = 0.6 + rnd(seed + 7, i);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a + 0.4) * len * 0.5, y + Math.sin(a + 0.4) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
  const v = ctx.createRadialGradient(c.width / 2, c.height / 2, big * 0.3, c.width / 2, c.height / 2, big * 0.75);
  v.addColorStop(0, 'rgba(150, 132, 108, 0)');
  v.addColorStop(1, 'rgba(150, 132, 108, 0.26)');
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, c.width, c.height);
  return c;
}

/** A tile of film grain: mostly paper white, with dark specks and a few clumps. Multiplied over everything. */
export function makeGrain(seed: number, size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rand = (i: number): number => rnd(seed, i);
  for (let i = 0; i < size * size; i++) {
    const n = rand(i);
    const v = 255 - Math.pow(n, 3.2) * 120 - (n > 0.995 ? 60 : 0);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v - 3;
    img.data[i * 4 + 2] = v - 8;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(90, 78, 66, ${(0.15 + 0.25 * rand(size * size + i)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(rand(size * size + 100 + i) * size, rand(size * size + 200 + i) * size, 0.6 + rand(size * size + 300 + i) * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}
