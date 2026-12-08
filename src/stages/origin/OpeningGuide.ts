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

/** The least time a pop-up stays up, and its fade (seconds; owner 2026-12-08: slower, proposals). */
const MIN_SHOW = 3.5;
const FADE = 0.6;

export class OpeningGuide {
  private time = 0;
  private shown = 0;
  private words = '';
  private hint = '';
  /** Seconds the current words have been up. */
  private age = 0;

  update(dt: number, guide: Guide | null): void {
    this.time += dt;
    this.age += dt;
    // Owner 2026-12-08: some pop-ups went by too quickly. Words stay at least MIN_SHOW seconds once
    // shown, even if the step is already done, before they give way or fade.
    const fresh = this.words !== '' && this.age < MIN_SHOW;
    const isNew = !!guide && guide.words !== this.words && guide.words.replace(/d/g, '') !== this.words.replace(/d/g, '');
    if (guide && guide.words !== this.words && !(isNew && fresh)) {
      // New words fade in afresh, so the change is noticed (a count ticking down is not new words).
      if (isNew) {
        this.shown = 0;
        this.age = 0;
      }
      this.words = guide.words;
      this.hint = guide.hint;
    }
    const showing = !!guide || fresh;
    this.shown = Math.min(1, Math.max(0, this.shown + (showing ? dt : -dt) / FADE));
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
      // At the top, or at the bottom when your cell or a marked thing is up there (and the bottom is freer).
      const marked = [me.y, ...(guide?.lines.map((l) => l.to.y) ?? [])].map(sy);
      const low = marked.some((y) => y < v.height * 0.24) && !marked.some((y) => y > v.height * 0.76);
      this.caption(ctx, v.width / 2, low ? v.height * 0.84 : v.height * 0.11, u);
    }
    ctx.restore();
  }

  /**
   * The words (owner 2026-12-08: "too to the point and it just doesn't look good"): a spaced-out heading over
   * a thin rule and a quieter line saying why, on a soft dark wash, rising a little as they fade in.
   */
  private caption(ctx: CanvasRenderingContext2D, x: number, y: number, u: number): void {
    const a = this.shown * this.shown * (3 - 2 * this.shown);
    const head = Math.round(9 * u + 7);
    const body = Math.round(11 * u + 8);
    y += (1 - a) * 8 * u;
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `300 ${body}px ${FONT}`;
    const wide = Math.max(ctx.measureText(this.hint).width, 160 * u);
    const wash = ctx.createRadialGradient(x, y, 0, x, y, wide * 0.75);
    wash.addColorStop(0, 'rgba(2, 8, 12, 0.55)');
    wash.addColorStop(1, 'rgba(2, 8, 12, 0)');
    ctx.globalAlpha = a;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, 0.32);
    ctx.translate(-x, -y);
    ctx.fillStyle = wash;
    ctx.fillRect(x - wide, y - wide, wide * 2, wide * 2);
    ctx.restore();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
    ctx.shadowBlur = 10;
    ctx.font = `400 ${head}px ${FONT}`;
    ctx.letterSpacing = `${(0.32 * head).toFixed(1)}px`;
    ctx.fillStyle = 'rgba(200, 250, 235, 0.92)';
    const title = this.words.toUpperCase();
    ctx.fillText(title, x + 0.16 * head, y - body * 0.85);
    ctx.letterSpacing = '0px';
    ctx.shadowBlur = 0;
    const rw = Math.min(wide * 0.45, 120 * u) * a;
    const rule = ctx.createLinearGradient(x - rw, 0, x + rw, 0);
    rule.addColorStop(0, 'rgba(200, 250, 235, 0)');
    rule.addColorStop(0.5, 'rgba(200, 250, 235, 0.55)');
    rule.addColorStop(1, 'rgba(200, 250, 235, 0)');
    ctx.fillStyle = rule;
    ctx.fillRect(x - rw, y - body * 0.1, rw * 2, Math.max(1, 0.8 * u));
    if (this.hint) {
      ctx.shadowBlur = 8;
      ctx.font = `300 ${body}px ${FONT}`;
      ctx.fillStyle = 'rgba(232, 244, 250, 0.85)';
      ctx.fillText(this.hint, x, y + body * 0.75);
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
