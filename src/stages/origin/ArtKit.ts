/** What a look of ORIGIN must be able to draw (see OriginArt.ts), and small drawing helpers the looks share. */
import type { CellDesign, PourDesign } from '../../core/painting/CellDesign.js';
import type { Pt } from '../../core/painting/FishDesign.js';
import { smoothPath } from '../../core/painting/Painter.js';
import { PAINT, rgba, type PaintName, type Rgb } from '../../core/painting/Palette.js';
import type { CellLike, CellLook, EnemyLike } from './PaintedOrigin.js';

export type CarrierLike = EnemyLike & { hp: number; maxHp: number; attackers: number; antidote?: boolean };

export interface OriginArt {
  id: string;
  name: string;
  background(ctx: CanvasRenderingContext2D, w: number, h: number, camX: number, camY: number, scale: number, d: PourDesign, shrink: number): void;
  cell(ctx: CanvasRenderingContext2D, cell: CellLike, o: CellLook, d: CellDesign): void;
  enemy(ctx: CanvasRenderingContext2D, e: EnemyLike, time: number, scale: number, d: CellDesign): void;
  carrier(ctx: CanvasRenderingContext2D, e: CarrierLike, time: number, scale: number, d: CellDesign): void;
  trap(ctx: CanvasRenderingContext2D, trap: { id: number; x: number; y: number; radius: number }, time: number): void;
  nutrient(ctx: CanvasRenderingContext2D, n: { x: number; y: number; phase: number }, r: number, time: number, id: number, d: CellDesign): void;
  /** Colour of an effect (rings, drops) so it reads on this look's ground. */
  effect(c: Rgb): Rgb;
  /** The ground colour wakes and threads are mixed toward. */
  ground(d: PourDesign): Rgb;
  /** "r,g,b" of the drifting specks, of text on the ground, and of the collision warning's arc. */
  air: string;
  mark: string;
  warn: string;
}

export const paintColour = (n: PaintName): Rgb => [...PAINT[n]] as Rgb;

export function fillShape(ctx: CanvasRenderingContext2D, pts: Pt[], style: string | CanvasPattern): void {
  ctx.fillStyle = style;
  ctx.beginPath();
  smoothPath(ctx, pts);
  ctx.fill();
}

export function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, style: string | CanvasGradient): void {
  ctx.fillStyle = style;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

/** Outline points moved toward or away from a centre. */
export function scaled(pts: Pt[], x: number, y: number, k: number): Pt[] {
  return pts.map((p) => ({ x: x + (p.x - x) * k, y: y + (p.y - y) * k }));
}

/** How many pixels on screen one world pixel covers. */
export function zoomOf(ctx: CanvasRenderingContext2D): number {
  const m = ctx.getTransform();
  return Math.hypot(m.a, m.b) || 1;
}

/** Spikes round an outline: the hunters' danger sign in every look. */
export function spikes(ctx: CanvasRenderingContext2D, rim: Pt[], x: number, y: number, r: number, length: number, width: number, t: number, pulse: number, style: string): void {
  ctx.fillStyle = style;
  ctx.beginPath();
  for (const [i, p] of rim.entries()) {
    const l = Math.hypot(p.x - x, p.y - y) || 1;
    const ux = (p.x - x) / l;
    const uy = (p.y - y) / l;
    const len = r * length * (1 + 0.25 * Math.sin(t * 2 + i) + 0.3 * pulse);
    const w = r * width;
    ctx.moveTo(p.x - uy * w - ux * w, p.y + ux * w - uy * w);
    ctx.lineTo(p.x + ux * len, p.y + uy * len);
    ctx.lineTo(p.x + uy * w - ux * w, p.y - ux * w - uy * w);
    ctx.closePath();
  }
  ctx.fill();
}

/** The hunters' eye, looking where they go. */
export function eye(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, heading: number): void {
  const ex = x + Math.cos(heading) * r * 0.4;
  const ey = y + Math.sin(heading) * r * 0.4;
  disc(ctx, ex, ey, r * 0.24, rgba(paintColour('white'), 1));
  disc(ctx, ex + Math.cos(heading) * r * 0.07, ey + Math.sin(heading) * r * 0.07, r * 0.12, rgba(paintColour('red'), 1));
}
