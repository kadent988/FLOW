/**
 * ORIGIN's very first moment (owner, 2026-12-04, log entry 108): looking down a microscope. The eyepiece's
 * small bright circle swells to fill the screen while the view zooms in on a drop of water, hunting for
 * focus; the deeper it goes the darker it gets, until everything is black. Then, pop: your white cell is
 * there and the opening begins. Timing is pure (testable); `draw` paints it in screen space, opaque.
 * Every timing, colour and shape is a proposal.
 */
import { mulberry32 } from '../../core/painting/Random.js';

export const MICROSCOPE = {
  /** Seconds zooming in (the light fades out over the second half). */
  zoom: 5.5,
  /** Seconds of full black before the pop. */
  black: 1,
};

interface Speck {
  x: number;
  y: number;
  r: number;
  kind: number;
  turn: number;
}

export class Microscope {
  t = 0;
  /** True on the frame the cell pops in (the stage plays the pop), then the intro is over. */
  popped = false;
  private readonly specks: Speck[] = [];

  constructor(seed = 7) {
    const rng = mulberry32(seed);
    // A drop of pond water: cells, a few long diatoms and debris, spread round the middle.
    for (let i = 0; i < 90; i++) {
      const a = rng() * Math.PI * 2;
      const d = Math.pow(rng(), 0.7) * 1.2;
      this.specks.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.008 + rng() * rng() * 0.05, kind: Math.floor(rng() * 3), turn: rng() * Math.PI });
    }
  }

  get done(): boolean {
    return this.t >= MICROSCOPE.zoom + MICROSCOPE.black;
  }

  /** How far the zoom has gone, 0..1. */
  get progress(): number {
    return Math.min(1, this.t / MICROSCOPE.zoom);
  }

  /** How bright the light is (1 at first, 0 well before the zoom ends). */
  get light(): number {
    const p = this.progress;
    return p < 0.55 ? 1 : Math.max(0, 1 - (p - 0.55) / 0.4);
  }

  update(dt: number): void {
    const was = this.done;
    this.t += dt;
    this.popped = !was && this.done;
  }

  /** A click hurries it: straight to the dark, just before the pop. */
  hurry(): void {
    this.t = Math.max(this.t, MICROSCOPE.zoom + MICROSCOPE.black * 0.4);
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const p = this.progress;
    const e = p * p * (3 - 2 * p);
    const light = this.light;
    const cx = w / 2;
    const cy = h / 2;
    const short = Math.min(w, h);
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    if (light > 0.001) {
      // The eyepiece: a small bright circle that grows until it is wider than the screen.
      const R = short * (0.26 + 1.4 * Math.pow(e, 1.4));
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.clip();
      const field = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      const L = (k: number): string => `rgba(${Math.round(236 * k)}, ${Math.round(232 * k)}, ${Math.round(212 * k)}, 1)`;
      field.addColorStop(0, L(light));
      field.addColorStop(0.75, L(light * 0.85));
      field.addColorStop(1, L(light * 0.25));
      ctx.fillStyle = field;
      ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
      // The specimen, magnified more and more; the focus hunts while it zooms.
      const mag = short * 0.5 * Math.exp(e * 3.6);
      const blur = 0.5 + 5 * Math.abs(Math.sin(p * Math.PI * 2.5)) * (1 - p);
      ctx.filter = `blur(${blur.toFixed(1)}px)`;
      const drift = this.t * 0.01;
      for (const s of this.specks) {
        const x = cx + (s.x + drift) * mag;
        const y = cy + s.y * mag;
        const r = s.r * mag;
        if (x + r < cx - R || x - r > cx + R || y + r < cy - R || y - r > cy + R) continue;
        const a = 0.55 * light;
        ctx.strokeStyle = `rgba(70, 85, 60, ${a.toFixed(3)})`;
        ctx.fillStyle = `rgba(150, 175, 120, ${(a * 0.35).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, r * 0.12);
        ctx.beginPath();
        if (s.kind === 1) ctx.ellipse(x, y, r * 2.2, r * 0.45, s.turn, 0, Math.PI * 2);
        else ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (s.kind === 0) {
          ctx.fillStyle = `rgba(60, 70, 45, ${(a * 0.6).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(x + r * 0.2, y - r * 0.15, r * 0.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.filter = 'none';
      ctx.restore();
      // The dark rim of the eyepiece.
      const rim = ctx.createRadialGradient(cx, cy, R * 0.82, cx, cy, R * 1.02);
      rim.addColorStop(0, 'rgba(0, 0, 0, 0)');
      rim.addColorStop(1, 'rgba(0, 0, 0, 1)');
      ctx.fillStyle = rim;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }
}
