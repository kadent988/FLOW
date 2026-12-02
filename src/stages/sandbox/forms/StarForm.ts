import type { Form } from '../../../core/expression/Form.js';
import type { HandlingState } from '../../../core/handling/HandlingModel.js';

const RAYS = 6;

/** Placeholder star: a flaring core with slowly turning rays and a corona that streams behind. */
export class StarForm implements Form {
  readonly name = 'Star';
  readonly trailRgb = '255,200,110';
  private time = 0;

  trailWidth(scale: number): number {
    return 9 * scale;
  }

  reset(): void {
    // No internal state tied to position.
  }

  update(_state: HandlingState, dt: number): void {
    this.time += dt;
  }

  draw(ctx: CanvasRenderingContext2D, state: HandlingState, scale: number): void {
    const t = this.time;
    const speed = Math.min(1, state.speedNorm);
    const r = 13 * scale * (1 + 0.08 * Math.sin(t * 3) + 0.25 * speed);

    // Corona.
    const halo = ctx.createRadialGradient(state.x, state.y, 0, state.x, state.y, r * 6);
    halo.addColorStop(0, 'rgba(255, 225, 150, 0.55)');
    halo.addColorStop(0.4, 'rgba(255, 170, 80, 0.14)');
    halo.addColorStop(1, 'rgba(255, 140, 60, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(state.x, state.y, r * 6, 0, Math.PI * 2);
    ctx.fill();

    // Streaming flare behind the direction of travel.
    if (speed > 0.05) {
      const back = state.heading + Math.PI;
      const len = r * (2 + 9 * speed);
      const tipX = state.x + Math.cos(back) * len;
      const tipY = state.y + Math.sin(back) * len;
      const flare = ctx.createLinearGradient(state.x, state.y, tipX, tipY);
      flare.addColorStop(0, 'rgba(255, 215, 140, 0.55)');
      flare.addColorStop(1, 'rgba(255, 160, 80, 0)');
      ctx.fillStyle = flare;
      ctx.beginPath();
      ctx.moveTo(state.x + Math.cos(back + Math.PI / 2) * r * 0.9, state.y + Math.sin(back + Math.PI / 2) * r * 0.9);
      ctx.lineTo(tipX, tipY);
      ctx.lineTo(state.x + Math.cos(back - Math.PI / 2) * r * 0.9, state.y + Math.sin(back - Math.PI / 2) * r * 0.9);
      ctx.closePath();
      ctx.fill();
    }

    // Rays.
    ctx.strokeStyle = 'rgba(255, 235, 180, 0.75)';
    ctx.lineWidth = 2 * scale;
    ctx.lineCap = 'round';
    for (let i = 0; i < RAYS; i++) {
      const a = t * 0.4 + (i / RAYS) * Math.PI * 2;
      const len = r * (2.1 + 0.6 * Math.sin(t * 2 + i) + 1.2 * speed);
      ctx.beginPath();
      ctx.moveTo(state.x + Math.cos(a) * r * 0.8, state.y + Math.sin(a) * r * 0.8);
      ctx.lineTo(state.x + Math.cos(a) * len, state.y + Math.sin(a) * len);
      ctx.stroke();
    }

    // Core.
    const core = ctx.createRadialGradient(state.x, state.y, 0, state.x, state.y, r);
    core.addColorStop(0, '#fffbe8');
    core.addColorStop(0.6, '#ffd88a');
    core.addColorStop(1, '#ffb050');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(state.x, state.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}
