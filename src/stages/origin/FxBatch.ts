/**
 * Everything small in ORIGIN (food, shadows, electrons, drops, rings, streaks, mutation parts, wakes) as
 * lists of numbers the GPU draws in one go (FxLayer). On the 2D canvas these hundreds of little paths, and
 * copying two full-screen canvases to the GPU every frame, were the biggest cost of a busy frame.
 * Pure data (no DOM), so it can be tested. World coordinates; stored relative to the camera, so they stay
 * exact far from the start.
 */
import type { Rgb } from '../../core/painting/Palette.js';
import type { Pen } from './Pen.js';

/** What a shape is; FxLayer's shader draws each. */
export const FX = { soft: 0, disc: 1, streak: 2, drop: 3, ring: 4, food: 5, line: 6, thread: 7, circle: 8, spike: 9, bubble: 10, blob: 11 } as const;

/** Numbers per shape: x, y, half-length (x, y) | half-width, kind, p0, p1 | r, g, b, alpha. */
export const FX_STRIDE = 12;
export const FX_MAX = 8192;
/** Numbers per piece of a wake: two points | two half-widths (as vectors across) | r, g, b, alpha at the first | alpha at the second. */
export const WAKE_STRIDE = 15; // + how dry the ink is at each end (Cyanotype trail, owner 2026-12-08)
export const WAKE_MAX = 4096;

const pack = (c: Rgb): number => Math.round(c[0]) * 65536 + Math.round(c[1]) * 256 + Math.round(c[2]);

export class FxBatch implements Pen {
  readonly data = new Float32Array(FX_MAX * FX_STRIDE);
  count = 0;
  private camX = 0;
  private camY = 0;

  begin(camX: number, camY: number): void {
    this.count = 0;
    this.camX = camX;
    this.camY = camY;
  }

  /** A shape in the box centred on (x, y), reaching (dx, dy) along and `half` across. */
  private put(kind: number, x: number, y: number, dx: number, dy: number, half: number, p0: number, p1: number, c: Rgb, a: number): void {
    if (this.count >= FX_MAX || a <= 0.004) return;
    const d = this.data;
    const i = this.count++ * FX_STRIDE;
    d[i] = x - this.camX;
    d[i + 1] = y - this.camY;
    d[i + 2] = dx;
    d[i + 3] = dy;
    d[i + 4] = half;
    d[i + 5] = kind;
    d[i + 6] = p0;
    d[i + 7] = p1;
    d[i + 8] = c[0] / 255;
    d[i + 9] = c[1] / 255;
    d[i + 10] = c[2] / 255;
    d[i + 11] = a;
  }

  soft(x: number, y: number, r: number, c: Rgb, a: number): void {
    this.put(FX.soft, x, y, r, 0, r, 0, 0, c, a);
  }

  disc(x: number, y: number, r: number, c: Rgb, a: number): void {
    this.put(FX.disc, x, y, r, 0, r, 1, 0, c, a);
  }

  /** A bright bead in a halo of its own light (electrons). */
  bead(x: number, y: number, r: number, c: Rgb, a: number): void {
    this.put(FX.disc, x, y, r * 3.2, 0, r * 3.2, 3.2, 0.4, c, a);
  }

  /** A see-through bubble with a darker rim and a small highlight (the DNA). */
  bubble(x: number, y: number, r: number, c: Rgb): void {
    this.put(FX.bubble, x, y, r * 1.12, 0, r * 1.12, 1.12, 0, c, 1);
  }

  line(x0: number, y0: number, x1: number, y1: number, width: number, c: Rgb, a: number): void {
    const l = Math.hypot(x1 - x0, y1 - y0);
    const k = l > 1e-6 ? (l / 2 + width / 2) / l : 0;
    this.put(FX.line, (x0 + x1) / 2, (y0 + y1) / 2, l > 1e-6 ? (x1 - x0) * k : width / 2, (y1 - y0) * k, width / 2, 0, 0, c, a);
  }

  circle(x: number, y: number, r: number, width: number, c: Rgb, a: number, part = 1): void {
    const R = r + width / 2;
    this.put(FX.circle, x, y, R, 0, R, width / R, part, c, a);
  }

  /** Part of a circle's outline, starting at angle `from` (the armour plates of a carrier). */
  arc(x: number, y: number, r: number, width: number, from: number, part: number, c: Rgb, a: number): void {
    const R = r + width / 2;
    this.put(FX.circle, x, y, Math.cos(from) * R, Math.sin(from) * R, R, width / R, part, c, a);
  }

  /** A flat, grainy, slowly wobbling blob of paint (traps). */
  blob(x: number, y: number, r: number, phase: number, c: Rgb, a: number): void {
    this.put(FX.blob, x, y, r * 1.25, 0, r * 1.25, phase % 628.3185, 0, c, a);
  }

  spike(x0: number, y0: number, x1: number, y1: number, width: number, c: Rgb, a: number): void {
    this.put(FX.spike, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, width / 2, 0, 0, c, a);
  }

  /** Thin at the tail, bright at the head (x, y); (dx, dy) reaches from the tail to the head. */
  streak(x: number, y: number, dx: number, dy: number, width: number, a: number): void {
    if (dx * dx + dy * dy < 1e-6) return;
    this.put(FX.streak, x - dx / 2, y - dy / 2, dx / 2, dy / 2, width / 2, 0, 0, [186, 232, 245], a);
  }

  /** A flying drop: round in front, drawn out behind along its flight. */
  drop(x: number, y: number, vx: number, vy: number, size: number, c: Rgb): void {
    if (size <= 0) return;
    const speed = Math.hypot(vx, vy);
    const tail = size * (1 + 1.5 * Math.min(2.2, speed / (size * 18 + 1e-6)));
    const ux = speed > 1e-6 ? vx / speed : 1;
    const uy = speed > 1e-6 ? vy / speed : 0;
    const half = (tail + size) / 2;
    const back = half - size;
    this.put(FX.drop, x - ux * back, y - uy * back, ux * half, uy * half, size, 0, 0, c, 1);
  }

  /** A ring of paint that thins and breaks into arcs: `t` 0 fresh .. 1 gone. */
  ring(x: number, y: number, radius: number, width: number, t: number, c: Rgb, seed: number): void {
    if (t >= 1 || radius <= 0) return;
    const R = radius * 1.05 + width * 1.2;
    this.put(FX.ring, x, y, R, 0, R, Math.min(0.999, width / R) + Math.round((radius / R) * 1000), (((seed % 997) + 997) % 997) + Math.min(0.999, Math.max(0, t)), c, 0.95 - 0.35 * t);
  }

  food(x: number, y: number, r: number, skin: Rgb, body: Rgb, phase: number): void {
    const R = r * 1.4;
    this.put(FX.food, x, y, R, 0, R, pack(body), phase % 1000, skin, 1);
  }

  /** The thread to a wandering cell: beads along a waving line, thinning and spacing out as it gets hungry. */
  thread(x0: number, y0: number, x1: number, y1: number, strength: number, size: number, c: Rgb, phase: number): void {
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (l < size) return;
    this.put(FX.thread, (x0 + x1) / 2, (y0 + y1) / 2, (x1 - x0) / 2, (y1 - y0) / 2, size * 2.4, strength, phase % 628.3185, c, 0.3 + 0.5 * strength);
  }
}

/** The tapering ribbons behind moving cells. */
export class WakeBatch {
  readonly data = new Float32Array(WAKE_MAX * WAKE_STRIDE);
  count = 0;

  begin(): void {
    this.count = 0;
  }

  /** Points oldest first; nothing for a cell that has hardly moved. */
  add(pts: readonly { x: number; y: number }[], radius: number, alpha: number, c: Rgb, camX: number, camY: number): void {
    const n = pts.length - 1;
    if (n < 2) return;
    const a = pts[0]!;
    const b = pts[n]!;
    if (Math.hypot(b.x - a.x, b.y - a.y) < radius * 0.4) return;
    const d = this.data;
    // Across the path at one point, as long as the ribbon is wide there; pieces share it, so they join exactly.
    let nx = 0;
    let ny = 0;
    const across = (i: number): void => {
      const p = pts[Math.max(0, i - 1)]!;
      const q = pts[Math.min(n, i + 1)]!;
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const w = radius * 0.78 * Math.pow(i / n, 1.3);
      nx = (-(q.y - p.y) / l) * w;
      ny = ((q.x - p.x) / l) * w;
    };
    across(0);
    for (let i = 0; i < n; i++) {
      if (this.count >= WAKE_MAX) return;
      const k = this.count++ * WAKE_STRIDE;
      const p = pts[i]!;
      const q = pts[i + 1]!;
      d[k] = p.x - camX;
      d[k + 1] = p.y - camY;
      d[k + 2] = q.x - camX;
      d[k + 3] = q.y - camY;
      d[k + 4] = nx;
      d[k + 5] = ny;
      across(i + 1);
      d[k + 6] = nx;
      d[k + 7] = ny;
      d[k + 8] = c[0] / 255;
      d[k + 9] = c[1] / 255;
      d[k + 10] = c[2] / 255;
      d[k + 11] = (alpha * i) / n;
      d[k + 12] = (alpha * (i + 1)) / n;
      d[k + 13] = 0;
      d[k + 14] = 0;
    }
  }

  /**
   * A leaking ink line (full Cyanotype style, owner 2026-12-08: liquid ink, not dots): points oldest
   * first, each with its own half-width and strength, so it swells into pools and thins and dries out.
   */
  addInk(pts: readonly { x: number; y: number; w: number; a: number; dry: number }[], c: Rgb, camX: number, camY: number): void {
    const n = pts.length - 1;
    if (n < 1) return;
    const d = this.data;
    let nx = 0;
    let ny = 0;
    const across = (i: number): void => {
      const p = pts[Math.max(0, i - 1)]!;
      const q = pts[Math.min(n, i + 1)]!;
      const l = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const w = pts[i]!.w;
      nx = (-(q.y - p.y) / l) * w;
      ny = ((q.x - p.x) / l) * w;
    };
    across(0);
    for (let i = 0; i < n; i++) {
      if (this.count >= WAKE_MAX) return;
      const k = this.count++ * WAKE_STRIDE;
      const p = pts[i]!;
      const q = pts[i + 1]!;
      d[k] = p.x - camX;
      d[k + 1] = p.y - camY;
      d[k + 2] = q.x - camX;
      d[k + 3] = q.y - camY;
      d[k + 4] = nx;
      d[k + 5] = ny;
      across(i + 1);
      d[k + 6] = nx;
      d[k + 7] = ny;
      d[k + 8] = c[0] / 255;
      d[k + 9] = c[1] / 255;
      d[k + 10] = c[2] / 255;
      d[k + 11] = p.a;
      d[k + 12] = q.a;
      d[k + 13] = p.dry;
      d[k + 14] = q.dry;
    }
  }
}

/** All of a frame's small things: under the cells, over them, and the wakes. */
export class Fx {
  readonly under = new FxBatch();
  readonly over = new FxBatch();
  readonly wakes = new WakeBatch();

  begin(camX: number, camY: number): void {
    this.under.begin(camX, camY);
    this.over.begin(camX, camY);
    this.wakes.begin();
  }
}
