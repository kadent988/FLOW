import type { Form } from '../../../core/expression/Form.js';
import type { HandlingState } from '../../../core/handling/HandlingModel.js';

const POINTS = 28;
const ORGANELLES = 6;

/** Placeholder cell: a wobbling membrane that stretches with speed, with a lagging nucleus. */
export class CellForm implements Form {
  readonly name = 'Cell';
  readonly trailRgb = '130,235,215';
  private time = 0;
  private nucleusX = 0;
  private nucleusY = 0;

  trailWidth(scale: number): number {
    return 14 * scale;
  }

  reset(): void {
    this.nucleusX = 0;
    this.nucleusY = 0;
  }

  update(state: HandlingState, dt: number): void {
    this.time += dt;
    const follow = 1 - Math.exp(-7 * dt);
    this.nucleusX += (-state.vx * 0.03 - this.nucleusX) * follow;
    this.nucleusY += (-state.vy * 0.03 - this.nucleusY) * follow;
  }

  draw(ctx: CanvasRenderingContext2D, state: HandlingState, scale: number): void {
    const t = this.time;
    const r = 36 * scale;
    const stretch = 1 + 0.55 * Math.min(1, state.speedNorm);
    const squeeze = 1 / Math.sqrt(stretch);
    const cos = Math.cos(state.heading);
    const sin = Math.sin(state.heading);

    const pts: Array<{ x: number; y: number }> = [];
    for (let i = 0; i < POINTS; i++) {
      const a = (i / POINTS) * Math.PI * 2;
      const wobble = 1 + 0.045 * Math.sin(t * 2.1 + a * 3) + 0.03 * Math.sin(t * 3.3 - a * 5);
      const lx = Math.cos(a) * r * wobble * stretch;
      const ly = Math.sin(a) * r * wobble * squeeze;
      pts.push({ x: state.x + lx * cos - ly * sin, y: state.y + lx * sin + ly * cos });
    }

    // Smooth closed membrane through the midpoints of neighbouring points.
    ctx.beginPath();
    for (let i = 0; i < POINTS; i++) {
      const p = pts[i];
      const q = pts[(i + 1) % POINTS];
      if (!p || !q) continue;
      const mx = (p.x + q.x) / 2;
      const my = (p.y + q.y) / 2;
      if (i === 0) {
        const prev = pts[POINTS - 1];
        if (prev) ctx.moveTo((prev.x + p.x) / 2, (prev.y + p.y) / 2);
      }
      ctx.quadraticCurveTo(p.x, p.y, mx, my);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(90, 200, 190, 0.2)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(170, 255, 235, 0.9)';
    ctx.lineWidth = 2.5 * scale;
    ctx.stroke();

    // Organelles drifting inside.
    ctx.fillStyle = 'rgba(150, 255, 220, 0.5)';
    for (let k = 0; k < ORGANELLES; k++) {
      const a = k * 1.9 + t * (0.25 + k * 0.07);
      const d = r * (0.3 + 0.35 * ((k * 37) % 10) / 10);
      ctx.beginPath();
      ctx.arc(state.x + Math.cos(a) * d * 0.9, state.y + Math.sin(a) * d * 0.9, 3.2 * scale, 0, Math.PI * 2);
      ctx.fill();
    }

    // Nucleus lags behind the motion, which sells the inertia.
    const nx = state.x + this.nucleusX;
    const ny = state.y + this.nucleusY;
    ctx.beginPath();
    ctx.arc(nx, ny, r * 0.32, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(40, 120, 150, 0.6)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(170, 255, 235, 0.6)';
    ctx.lineWidth = 1.5 * scale;
    ctx.stroke();
  }
}
