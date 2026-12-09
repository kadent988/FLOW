/**
 * Simple shapes drawn through one small interface, so the same drawing code runs on the GPU (FxBatch:
 * hundreds of shapes in a single draw) and on a 2D canvas (the painted looks). World coordinates.
 */
import { rgba, type Rgb } from '../../core/painting/Palette.js';

export interface Pen {
  /** A soft round glow (or shadow), strongest in the middle. */
  soft(x: number, y: number, r: number, c: Rgb, a: number): void;
  disc(x: number, y: number, r: number, c: Rgb, a: number): void;
  /** A straight stroke with round ends. */
  line(x0: number, y0: number, x1: number, y1: number, width: number, c: Rgb, a: number): void;
  /** A circle's outline; `part` < 1 draws only that share of it, clockwise from the right. */
  circle(x: number, y: number, r: number, width: number, c: Rgb, a: number, part?: number): void;
  /** A thorn: `width` wide at (x0, y0), a point at (x1, y1). */
  spike(x0: number, y0: number, x1: number, y1: number, width: number, c: Rgb, a: number): void;
}

/** A gently bent stroke, as a few straight ones. */
export function curve(pen: Pen, x0: number, y0: number, mx: number, my: number, x1: number, y1: number, width: number, c: Rgb, a: number): void {
  let px = x0;
  let py = y0;
  for (let i = 1; i <= 4; i++) {
    const t = i / 4;
    const u = 1 - t;
    const x = u * u * x0 + 2 * u * t * mx + t * t * x1;
    const y = u * u * y0 + 2 * u * t * my + t * t * y1;
    pen.line(px, py, x, y, width, c, a);
    px = x;
    py = y;
  }
}

export class CanvasPen implements Pen {
  constructor(private readonly ctx: CanvasRenderingContext2D) {}

  soft(x: number, y: number, r: number, c: Rgb, a: number): void {
    const g = this.ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rgba(c, a));
    g.addColorStop(0.5, rgba(c, a * 0.55));
    g.addColorStop(1, rgba(c, 0));
    this.ctx.fillStyle = g;
    this.ctx.beginPath();
    this.ctx.arc(x, y, r, 0, Math.PI * 2);
    this.ctx.fill();
  }

  disc(x: number, y: number, r: number, c: Rgb, a: number): void {
    this.ctx.fillStyle = rgba(c, a);
    this.ctx.beginPath();
    this.ctx.arc(x, y, r, 0, Math.PI * 2);
    this.ctx.fill();
  }

  line(x0: number, y0: number, x1: number, y1: number, width: number, c: Rgb, a: number): void {
    this.ctx.strokeStyle = rgba(c, a);
    this.ctx.lineWidth = width;
    this.ctx.lineCap = 'round';
    this.ctx.beginPath();
    this.ctx.moveTo(x0, y0);
    this.ctx.lineTo(x1, y1);
    this.ctx.stroke();
  }

  circle(x: number, y: number, r: number, width: number, c: Rgb, a: number, part = 1): void {
    this.ctx.strokeStyle = rgba(c, a);
    this.ctx.lineWidth = width;
    this.ctx.beginPath();
    this.ctx.arc(x, y, r, 0, Math.PI * 2 * part);
    this.ctx.stroke();
  }

  spike(x0: number, y0: number, x1: number, y1: number, width: number, c: Rgb, a: number): void {
    const l = Math.hypot(x1 - x0, y1 - y0) || 1;
    const nx = (-(y1 - y0) / l) * width * 0.5;
    const ny = ((x1 - x0) / l) * width * 0.5;
    this.ctx.fillStyle = rgba(c, a);
    this.ctx.beginPath();
    this.ctx.moveTo(x0 + nx, y0 + ny);
    this.ctx.lineTo(x1, y1);
    this.ctx.lineTo(x0 - nx, y0 - ny);
    this.ctx.fill();
  }
}

/**
 * A pen that keeps what it draws inside a body (owner 2026-12-08: a duplicate's innards stay inside the
 * cell). `limit(a)` is how far from (x, y) the inside reaches at world angle `a`. Points beyond it are
 * pulled in; discs and circles that would cross it are shrunk toward the centre until they fit.
 */
export class InsidePen implements Pen {
  constructor(private readonly pen: Pen, private readonly x: number, private readonly y: number, private readonly limit: (a: number) => number) {}

  private pull(px: number, py: number, pad = 0): [number, number] {
    const dx = px - this.x;
    const dy = py - this.y;
    const d = Math.hypot(dx, dy);
    if (d < 1e-6) return [px, py];
    const l = Math.max(0, this.limit(Math.atan2(dy, dx)) - pad);
    if (d <= l) return [px, py];
    return [this.x + (dx * l) / d, this.y + (dy * l) / d];
  }

  /** A round shape at (px, py) of radius r, scaled toward the centre until every edge point fits. */
  private fit(px: number, py: number, r: number): [number, number, number] {
    let worst = 1;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      const qx = px + Math.cos(a) * r - this.x;
      const qy = py + Math.sin(a) * r - this.y;
      const d = Math.hypot(qx, qy);
      if (d > 1e-6) worst = Math.max(worst, d / Math.max(1e-6, this.limit(Math.atan2(qy, qx))));
    }
    if (worst <= 1) return [px, py, r];
    return [this.x + (px - this.x) / worst, this.y + (py - this.y) / worst, r / worst];
  }

  soft(x: number, y: number, r: number, c: Rgb, a: number): void {
    const [fx, fy, fr] = this.fit(x, y, r);
    this.pen.soft(fx, fy, fr, c, a);
  }
  disc(x: number, y: number, r: number, c: Rgb, a: number): void {
    const [fx, fy, fr] = this.fit(x, y, r);
    this.pen.disc(fx, fy, fr, c, a);
  }
  line(x0: number, y0: number, x1: number, y1: number, width: number, c: Rgb, a: number): void {
    const [ax, ay] = this.pull(x0, y0, width / 2);
    const [bx, by] = this.pull(x1, y1, width / 2);
    this.pen.line(ax, ay, bx, by, width, c, a);
  }
  circle(x: number, y: number, r: number, width: number, c: Rgb, a: number, part?: number): void {
    const [fx, fy, fr] = this.fit(x, y, r + width / 2);
    this.pen.circle(fx, fy, Math.max(0.5, fr - width / 2), width, c, a, part);
  }
  spike(x0: number, y0: number, x1: number, y1: number, width: number, c: Rgb, a: number): void {
    const [ax, ay] = this.pull(x0, y0, width / 2);
    const [bx, by] = this.pull(x1, y1);
    this.pen.spike(ax, ay, bx, by, width, c, a);
  }
}
