/**
 * The opening's on-screen help (owner 2026-12-07: clear, then subtler and with fewer words): a faint
 * dashed line with a small arrow from you to what to do next, a few words, and small brackets round your
 * cell while you are held still. Something coming for your cells gets a red line and a "!" (never colour
 * alone). The look and wording are proposals; what to show comes from `Opening.guide()`.
 */
import type { Guide, GuideLine } from './Opening.js';

const FONT = '"Segoe UI", system-ui, sans-serif';
const SAFE = 'rgba(190, 255, 235, 0.95)';
const DANGER = 'rgba(255, 130, 110, 0.97)';

export interface GuideView {
  width: number;
  height: number;
  camX: number;
  camY: number;
  zoom: number;
}

export class OpeningGuide {
  private time = 0;
  private shown = 0;
  private words = '';

  update(dt: number, guide: Guide | null): void {
    this.time += dt;
    // New words fade in afresh, so the change is noticed.
    if (guide && guide.words !== this.words) {
      // A count ticking down is not new words.
      if (guide.words.replace(/d/g, '') !== this.words.replace(/d/g, '')) this.shown = 0;
      this.words = guide.words;
    }
    this.shown = Math.min(1, Math.max(0, this.shown + (guide ? dt : -dt) / 0.35));
  }

  draw(ctx: CanvasRenderingContext2D, guide: Guide | null, v: GuideView, me: { x: number; y: number; radius: number }, u: number): void {
    const sx = (x: number): number => v.width / 2 + (x - v.camX) * v.zoom;
    const sy = (y: number): number => v.height / 2 + (y - v.camY) * v.zoom;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (guide) {
      for (const l of guide.lines) this.line(ctx, l, sx, sy, v.zoom, me, u);
      if (guide.held) this.brackets(ctx, sx(me.x), sy(me.y), me.radius * v.zoom, u);
    }
    if (this.shown > 0.01 && this.words) {
      const size = Math.round(12 * u + 8);
      ctx.globalAlpha = this.shown * 0.9;
      ctx.font = `300 ${size}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      // At the top, or at the bottom when your cell or a marked thing is up there (and the bottom is freer).
      const marked = [me.y, ...(guide?.lines.map((l) => l.to.y) ?? [])].map(sy);
      const low = marked.some((y) => y < v.height * 0.24) && !marked.some((y) => y > v.height * 0.76);
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 8;
      ctx.fillStyle = '#e8f4fa';
      ctx.fillText(this.words, v.width / 2, low ? v.height * 0.88 : v.height * 0.12);
    }
    ctx.restore();
  }

  /** A faint dashed line with a small arrow head, stopping short of the target. */
  private line(ctx: CanvasRenderingContext2D, l: GuideLine, sx: (x: number) => number, sy: (y: number) => number, zoom: number, me: { radius: number }, u: number): void {
    const ax = sx(l.from.x);
    const ay = sy(l.from.y);
    const bx = sx(l.to.x);
    const by = sy(l.to.y);
    const d = Math.hypot(bx - ax, by - ay);
    const ux = (bx - ax) / (d || 1);
    const uy = (by - ay) / (d || 1);
    const start = (l.danger ? 0 : me.radius * zoom) + 10 * u;
    const end = d - l.to.radius * zoom - 9 * u;
    ctx.save();
    ctx.globalAlpha = 0.38;
    ctx.strokeStyle = l.danger ? DANGER : SAFE;
    ctx.fillStyle = l.danger ? DANGER : SAFE;
    ctx.lineWidth = 1.2 * u + 0.4;
    if (end - start > 14 * u) {
      ctx.setLineDash([4 * u, 8 * u]);
      ctx.lineDashOffset = -this.time * 22 * u;
      ctx.beginPath();
      ctx.moveTo(ax + ux * start, ay + uy * start);
      ctx.lineTo(ax + ux * end, ay + uy * end);
      ctx.stroke();
      ctx.setLineDash([]);
      const k = 6 * u + 1;
      const tx = ax + ux * (end + 2 * u);
      const ty = ay + uy * (end + 2 * u);
      ctx.beginPath();
      ctx.moveTo(tx - ux * k - uy * k * 0.7, ty - uy * k + ux * k * 0.7);
      ctx.lineTo(tx, ty);
      ctx.lineTo(tx - ux * k + uy * k * 0.7, ty - uy * k - ux * k * 0.7);
      ctx.stroke();
    }
    // A threat also gets a small "!", so it never rests on colour alone.
    if (l.danger) {
      ctx.globalAlpha = 0.75;
      ctx.font = `600 ${Math.round(12 * u + 5)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('!', bx, by - l.to.radius * zoom - 5 * u);
    }
    ctx.restore();
  }

  /** Four small brackets round your cell: it cannot move. */
  private brackets(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, u: number): void {
    const s = r + 9 * u;
    const k = s * 0.35;
    ctx.save();
    ctx.strokeStyle = 'rgba(240, 250, 255, 0.4)';
    ctx.lineWidth = 1.4 * u + 0.4;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      ctx.beginPath();
      ctx.moveTo(x + i * s, y + j * (s - k));
      ctx.lineTo(x + i * s, y + j * s);
      ctx.lineTo(x + i * (s - k), y + j * s);
      ctx.stroke();
    }
    ctx.restore();
  }
}
