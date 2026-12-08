/**
 * The next tier's creatures drifting by far behind, blurred, in the background (roadmap milestone 4,
 * proposal): once you reach that tier you have seen them before. Screen space, CSS pixels.
 * Drawn small on their own canvas and scaled up, which is the blur (cheap on the GPU and on the 2D canvas).
 */
import { mixSeed } from '../../core/painting/Random.js';

/** Proposals, tune by eye. */
export const GHOSTS = {
  count: 3,
  /** The canvas is this many times smaller than the screen: the softness of the blur. */
  blur: 5,
  /** How see-through they are at most. */
  alpha: 0.5,
  /** Extra blur on the small canvas, its pixels (hides the paint grain, which turns blocky when scaled up). */
  soften: 1.4,
  /** Farther away than the world: they move this much with the camera. */
  parallax: 0.3,
  /** Drawn this much smaller than they will be up close. */
  depth: 0.8,
  /** Their own slow drift, CSS px per second. */
  speed: [10, 26] as [number, number],
  /** Seconds to fade in or out. */
  fade: 1.5,
};

export interface Ghost {
  id: number;
  kind: 'prey' | 'hunter';
  x: number;
  y: number;
  vx: number;
  vy: number;
}

export class TierGhosts {
  ghosts: Ghost[] = [];
  /** 0 to 1: they fade in when shown, out when not (or while the size class changes). */
  fade = 0;
  private stage = -1;
  private seed = 1;
  private canvas: HTMLCanvasElement | null = null;

  private rand(): number {
    this.seed = mixSeed(this.seed, 7919);
    return (this.seed >>> 0) / 4294967296;
  }

  private place(g: Ghost, w: number, h: number, edge: boolean, margin: number): void {
    const a = this.rand() * Math.PI * 2;
    const s = GHOSTS.speed[0] + this.rand() * (GHOSTS.speed[1] - GHOSTS.speed[0]);
    g.vx = Math.cos(a) * s;
    g.vy = Math.sin(a) * s;
    if (!edge) {
      g.x = this.rand() * w;
      g.y = this.rand() * h;
      return;
    }
    // Come in from the side it is heading away from.
    if (Math.abs(g.vx) > Math.abs(g.vy)) {
      g.x = g.vx > 0 ? -margin : w + margin;
      g.y = this.rand() * h;
    } else {
      g.y = g.vy > 0 ? -margin : h + margin;
      g.x = this.rand() * w;
    }
  }

  /**
   * `stage` = the size class they show (null: none to show); `moveX/Y` = how far the camera moved, CSS px.
   * `margin` = how far off screen they wrap (about their radius).
   */
  update(dt: number, w: number, h: number, moveX: number, moveY: number, stage: number | null, margin: number): void {
    const target = stage === null || stage !== this.stage ? 0 : 1;
    this.fade += Math.sign(target - this.fade) * Math.min(Math.abs(target - this.fade), dt / GHOSTS.fade);
    if (stage !== null && stage !== this.stage && this.fade <= 0) {
      // A new size class: new creatures, scattered over the screen, then faded in.
      this.stage = stage;
      this.seed = mixSeed(9100, stage);
      this.ghosts = Array.from({ length: GHOSTS.count }, (_, i) => {
        const g: Ghost = { id: 900000 + stage * 10 + i, kind: i % 2 === 0 ? 'prey' : 'hunter', x: 0, y: 0, vx: 0, vy: 0 };
        this.place(g, w, h, false, margin);
        return g;
      });
    }
    for (const g of this.ghosts) {
      g.x += g.vx * dt - moveX * GHOSTS.parallax;
      g.y += g.vy * dt - moveY * GHOSTS.parallax;
      if (g.x < -margin * 2 || g.x > w + margin * 2 || g.y < -margin * 2 || g.y > h + margin * 2) this.place(g, w, h, true, margin);
    }
  }

  /**
   * Paint them on their small canvas (`paint` draws one creature at the given position and radius, in that
   * canvas's pixels) and return it to be shown stretched over the whole screen; null when nothing shows.
   */
  draw(w: number, h: number, radius: number, paint: (ctx: CanvasRenderingContext2D, g: Ghost, x: number, y: number, r: number, alpha: number) => void, sink: string): HTMLCanvasElement | null {
    if (this.fade <= 0.01 || this.ghosts.length === 0 || typeof document === 'undefined') return null;
    const cw = Math.max(8, Math.ceil(w / GHOSTS.blur));
    const ch = Math.max(8, Math.ceil(h / GHOSTS.blur));
    const c = (this.canvas ??= document.createElement('canvas'));
    if (c.width !== cw || c.height !== ch) {
      c.width = cw;
      c.height = ch;
    }
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, cw, ch);
    const k = 1 / GHOSTS.blur;
    ctx.filter = `blur(${GHOSTS.soften}px)`;
    for (const g of this.ghosts) paint(ctx, g, g.x * k, g.y * k, radius * GHOSTS.depth * k, GHOSTS.alpha * this.fade);
    // Sink them into the water's colour, so they read as far away rather than faded.
    ctx.filter = 'none';
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = sink;
    ctx.fillRect(0, 0, cw, ch);
    ctx.globalCompositeOperation = 'source-over';
    return c;
  }
}
