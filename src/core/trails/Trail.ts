/**
 * Reusable trail system.
 *
 *  - 'fade'    : a ribbon that tapers and fades over `lifetime` seconds (a wake, a comet tail).
 *  - 'persist' : marks are painted permanently onto an offscreen layer (BREATHE's vegetation,
 *                CIVILIZATION's cities, EXPANSION's constellation, ALONE's shapes will build on this).
 *  - 'off'     : no trail.
 *
 * Callers push the flow's position each frame; the trail handles spacing and drawing.
 */
export type TrailMode = 'fade' | 'persist' | 'off';

interface TrailPoint {
  x: number;
  y: number;
  width: number;
  rgb: string;
  age: number;
}

export class Trail {
  mode: TrailMode = 'fade';
  /** Seconds a fading point lives. */
  lifetime = 1.4;
  /** Minimum distance between recorded points, in pixels. */
  minSpacing = 3;
  /** Opacity of persistent marks (0 to 1). */
  persistentAlpha = 0.45;

  private points: TrailPoint[] = [];
  private last: { x: number; y: number } | null = null;
  private ink: HTMLCanvasElement;
  private inkCtx: CanvasRenderingContext2D;
  private width = 1;
  private height = 1;

  constructor(width: number, height: number) {
    this.ink = document.createElement('canvas');
    const ctx = this.ink.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available for the trail layer.');
    this.inkCtx = ctx;
    this.resize(width, height);
  }

  setMode(mode: TrailMode): void {
    if (mode === this.mode) return;
    this.mode = mode;
    this.points = [];
    this.last = null;
  }

  /** Record the flow's position. `rgb` is a "r,g,b" string. */
  push(x: number, y: number, width: number, rgb: string): void {
    if (this.mode === 'off') return;
    const last = this.last;
    if (last && Math.hypot(x - last.x, y - last.y) < this.minSpacing) return;

    if (this.mode === 'fade') {
      this.points.push({ x, y, width, rgb, age: 0 });
    } else if (last) {
      const ctx = this.inkCtx;
      // Painted opaque so overlapping segments do not bead; opacity is applied when composited.
      ctx.strokeStyle = `rgb(${rgb})`;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(last.x, last.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    this.last = { x, y };
  }

  update(dt: number): void {
    if (this.mode !== 'fade') return;
    for (const p of this.points) p.age += dt;
    let drop = 0;
    while (drop < this.points.length && (this.points[drop]?.age ?? 0) > this.lifetime) drop++;
    if (drop > 0) this.points.splice(0, drop);
  }

  render(ctx: CanvasRenderingContext2D): void {
    if (this.mode === 'persist') {
      ctx.save();
      ctx.globalAlpha = this.persistentAlpha;
      ctx.drawImage(this.ink, 0, 0, this.width, this.height);
      ctx.restore();
      return;
    }
    if (this.mode !== 'fade') return;

    // Butt caps: round caps on translucent segments overlap and look like beads.
    ctx.lineCap = 'butt';
    for (let i = 1; i < this.points.length; i++) {
      const a = this.points[i];
      const b = this.points[i - 1];
      if (!a || !b) continue;
      const life = Math.max(0, 1 - a.age / this.lifetime);
      ctx.strokeStyle = `rgba(${a.rgb},${0.6 * life * life})`;
      ctx.lineWidth = a.width * (0.25 + 0.75 * life);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(a.x, a.y);
      ctx.stroke();
    }
  }

  /** Erase everything, including the permanent layer. */
  clear(): void {
    this.points = [];
    this.last = null;
    this.inkCtx.save();
    this.inkCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.inkCtx.clearRect(0, 0, this.ink.width, this.ink.height);
    this.inkCtx.restore();
  }

  /** Resize the permanent layer. Existing marks keep their pixel positions. */
  resize(width: number, height: number): void {
    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const old = document.createElement('canvas');
    old.width = this.ink.width;
    old.height = this.ink.height;
    if (old.width > 0 && old.height > 0) old.getContext('2d')?.drawImage(this.ink, 0, 0);

    this.width = width;
    this.height = height;
    this.ink.width = Math.round(width * dpr);
    this.ink.height = Math.round(height * dpr);
    this.inkCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (old.width > 0 && old.height > 0) {
      this.inkCtx.save();
      this.inkCtx.setTransform(1, 0, 0, 1, 0, 0);
      this.inkCtx.drawImage(old, 0, 0);
      this.inkCtx.restore();
    }
  }
}
