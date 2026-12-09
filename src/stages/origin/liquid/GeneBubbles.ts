/**
 * The DNA bubbles inside the main cell (owner 2026-12-04): each gene is a small bubble floating in the
 * liquid outer layer, with physics. The liquid throws them about when the cell changes speed, they drift
 * and swirl, bump into each other, and bounce off the solid core and the rim, so they never leave the
 * cell, whatever shape its soft-body rim is in. Pure (no DOM), so it can be tested. Numbers are proposals.
 *
 * Positions are in the cell's radii, world axes, without the stretch (the shape the soft-body ring
 * describes); `place` turns one into a world position with the stretch the shaders draw.
 */
import { RING } from './LiquidMotion.js';

export interface Bubble {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Radius, in the cell's radii. */
  size: number;
}

export interface BubbleSettings {
  /** How hard a change of the cell's speed throws the bubbles (as the liquid). */
  kick: number;
  /** How fast the liquid slows them (per second). */
  drag: number;
  /** Gentle swirl round the core (radians per second) and random drift. */
  swirl: number;
  drift: number;
  /** How much speed a bounce keeps. */
  bounce: number;
  /** The core's radius, and how much of the rim's reach a bubble may use (room for the skin and the drop shape). */
  core: number;
  rimUse: number;
}

export const DEFAULT_BUBBLES: BubbleSettings = { kick: 0.08, drag: 1.6, swirl: 0.25, drift: 0.35, bounce: 0.55, core: 0.52, rimUse: 0.86 };

export class GeneBubbles {
  bubbles: Bubble[] = [];
  private lastVx = 0;
  private lastVy = 0;
  private lastX = NaN;
  private lastY = NaN;
  private seed = 1;

  constructor(readonly settings: BubbleSettings = DEFAULT_BUBBLES) {}

  private rand(): number {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  /** Keep one bubble per gene, with these sizes; new ones appear in the liquid, at a free angle. */
  setSizes(sizes: readonly number[]): void {
    while (this.bubbles.length > sizes.length) this.bubbles.pop();
    const mid = (this.settings.core + this.settings.rimUse) / 2;
    while (this.bubbles.length < sizes.length) {
      const a = this.rand() * Math.PI * 2;
      this.bubbles.push({ x: Math.cos(a) * mid, y: Math.sin(a) * mid, vx: 0, vy: 0, size: 0 });
    }
    sizes.forEach((s, i) => ((this.bubbles[i] as Bubble).size = s));
  }

  /** How far the rim reaches in world direction `a` (radii), from the soft-body ring if there is one. */
  private rim(ring: Float32Array | undefined, a: number): number {
    if (!ring) return 1;
    let u = (a / (Math.PI * 2)) * RING;
    u = ((u % RING) + RING) % RING;
    const j = Math.floor(u);
    const f = u - j;
    return (ring[j] as number) * (1 - f) + (ring[(j + 1) % RING] as number) * f;
  }

  /** One step: the cell is at (x, y) with radius r (world) and its soft-body ring. */
  step(dt: number, x: number, y: number, r: number, ring?: Float32Array): void {
    const s = this.settings;
    if (dt <= 0 || r <= 0) return;
    let ax = 0;
    let ay = 0;
    if (!Number.isNaN(this.lastX)) {
      const vx = (x - this.lastX) / dt;
      const vy = (y - this.lastY) / dt;
      // A jump (respawn) is not movement.
      if (Math.hypot(x - this.lastX, y - this.lastY) < r * 4 + 60) {
        ax = (vx - this.lastVx) / r;
        ay = (vy - this.lastVy) / r;
      }
      this.lastVx = vx;
      this.lastVy = vy;
    }
    this.lastX = x;
    this.lastY = y;
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n;
    for (let k = 0; k < n; k++) {
      for (const b of this.bubbles) {
        // The liquid keeps going when the cell changes speed, and carries the bubble with it.
        if (k === 0) {
          b.vx -= ax * s.kick;
          b.vy -= ay * s.kick;
        }
        const d = Math.hypot(b.x, b.y) || 1e-6;
        b.vx += (-b.y / d) * s.swirl * d * h * 2 + (this.rand() - 0.5) * s.drift * h * 6;
        b.vy += (b.x / d) * s.swirl * d * h * 2 + (this.rand() - 0.5) * s.drift * h * 6;
        const slow = Math.exp(-s.drag * h);
        b.vx *= slow;
        b.vy *= slow;
        b.x += b.vx * h;
        b.y += b.vy * h;
      }
      // Bubbles bump into each other.
      for (let i = 0; i < this.bubbles.length; i++) {
        for (let j = i + 1; j < this.bubbles.length; j++) {
          const p = this.bubbles[i] as Bubble;
          const q = this.bubbles[j] as Bubble;
          const dx = q.x - p.x;
          const dy = q.y - p.y;
          const d = Math.hypot(dx, dy) || 1e-6;
          const min = p.size + q.size;
          if (d >= min) continue;
          const push = (min - d) / 2;
          p.x -= (dx / d) * push;
          p.y -= (dy / d) * push;
          q.x += (dx / d) * push;
          q.y += (dy / d) * push;
          const rel = (q.vx - p.vx) * (dx / d) + (q.vy - p.vy) * (dy / d);
          if (rel < 0) {
            p.vx += (dx / d) * rel * 0.5 * (1 + s.bounce);
            p.vy += (dy / d) * rel * 0.5 * (1 + s.bounce);
            q.vx -= (dx / d) * rel * 0.5 * (1 + s.bounce);
            q.vy -= (dy / d) * rel * 0.5 * (1 + s.bounce);
          }
        }
      }
      // The walls: the solid core inside, the rim outside. A bubble that reaches one bounces off it.
      for (const b of this.bubbles) {
        const d = Math.hypot(b.x, b.y) || 1e-6;
        const ux = b.x / d;
        const uy = b.y / d;
        // Where the rim is squeezed in the layer can be thinner than a bubble: the rim wins (a bubble never
        // leaves the cell) and the bubble presses into the soft edge of the core instead.
        const outer = Math.max(0.05, this.rim(ring, Math.atan2(b.y, b.x)) * s.rimUse - b.size);
        const inner = Math.min(s.core + b.size, outer);
        const out = b.vx * ux + b.vy * uy;
        if (d > outer) {
          b.x = ux * outer;
          b.y = uy * outer;
          if (out > 0) {
            b.vx -= ux * out * (1 + s.bounce);
            b.vy -= uy * out * (1 + s.bounce);
          }
        } else if (d < inner) {
          b.x = ux * inner;
          b.y = uy * inner;
          if (out < 0) {
            b.vx -= ux * out * (1 + s.bounce);
            b.vy -= uy * out * (1 + s.bounce);
          }
        }
      }
    }
  }

  /** A bubble's world position, with the stretch along the heading that the shaders draw (`stretch` as packed: 1 + 0.12 * body stretch). */
  static place(b: Bubble, x: number, y: number, r: number, heading: number, stretch: number): { x: number; y: number } {
    const c = Math.cos(heading);
    const s = Math.sin(heading);
    const lx = (b.x * c + b.y * s) * stretch;
    const ly = (-b.x * s + b.y * c) / Math.sqrt(stretch);
    return { x: x + (lx * c - ly * s) * r, y: y + (lx * s + ly * c) * r };
  }
}
