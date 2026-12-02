import type { Form } from '../../../core/expression/Form.js';
import type { HandlingState } from '../../../core/handling/HandlingModel.js';

const JOINTS = 10;

interface Joint {
  x: number;
  y: number;
}

/** Placeholder fish: a chain of joints that follows the head, so the body bends with turns. */
export class FishForm implements Form {
  readonly name = 'Fish';
  readonly trailRgb = '120,185,255';
  private spine: Joint[] = Array.from({ length: JOINTS }, () => ({ x: 0, y: 0 }));
  private phase = 0;

  trailWidth(scale: number): number {
    return 10 * scale;
  }

  reset(state: HandlingState): void {
    for (const j of this.spine) {
      j.x = state.x;
      j.y = state.y;
    }
  }

  update(state: HandlingState, dt: number, scale: number): void {
    const seg = 11 * scale;
    const head = this.spine[0];
    if (!head) return;
    head.x = state.x;
    head.y = state.y;
    for (let i = 1; i < JOINTS; i++) {
      const prev = this.spine[i - 1];
      const cur = this.spine[i];
      if (!prev || !cur) continue;
      let dx = prev.x - cur.x;
      let dy = prev.y - cur.y;
      let d = Math.hypot(dx, dy);
      if (d < 1e-6) {
        // Fully stacked (just after a reset): trail behind the heading.
        dx = -Math.cos(state.heading);
        dy = -Math.sin(state.heading);
        d = 1;
      }
      if (d > seg) {
        cur.x = prev.x - (dx / d) * seg;
        cur.y = prev.y - (dy / d) * seg;
      }
    }
    this.phase += dt * (3 + 9 * Math.min(1, state.speedNorm));
  }

  draw(ctx: CanvasRenderingContext2D, state: HandlingState, scale: number): void {
    const amp = (1.5 + 10 * Math.min(1, state.speedNorm)) * scale;
    const maxWidth = 15 * scale;

    // Joint positions with a swimming wiggle applied sideways.
    const pts: Joint[] = [];
    const norms: Joint[] = [];
    for (let i = 0; i < JOINTS; i++) {
      const cur = this.spine[i];
      const ahead = this.spine[Math.max(0, i - 1)];
      const behind = this.spine[Math.min(JOINTS - 1, i + 1)];
      if (!cur || !ahead || !behind) continue;
      let tx = ahead.x - behind.x;
      let ty = ahead.y - behind.y;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      const nx = -ty;
      const ny = tx;
      const u = i / (JOINTS - 1);
      const wiggle = Math.sin(this.phase - i * 0.7) * amp * Math.pow(u, 1.3);
      pts.push({ x: cur.x + nx * wiggle, y: cur.y + ny * wiggle });
      norms.push({ x: nx, y: ny });
    }

    const left: Joint[] = [];
    const right: Joint[] = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const n = norms[i];
      if (!p || !n) continue;
      const u = i / (JOINTS - 1);
      const w = maxWidth * Math.sin(Math.PI * (0.08 + 0.92 * Math.pow(u, 0.8)));
      left.push({ x: p.x + n.x * w, y: p.y + n.y * w });
      right.push({ x: p.x - n.x * w, y: p.y - n.y * w });
    }
    const tail = pts[pts.length - 1];
    const beforeTail = pts[pts.length - 2];
    const headPt = pts[0];
    const headNorm = norms[0];
    if (!tail || !beforeTail || !headPt || !headNorm) return;

    // Tail fin continues the line of the last two joints.
    let fx = tail.x - beforeTail.x;
    let fy = tail.y - beforeTail.y;
    const fl = Math.hypot(fx, fy) || 1;
    fx /= fl;
    fy /= fl;
    const finLen = 16 * scale;
    const finW = 14 * scale * (0.75 + 0.25 * Math.sin(this.phase * 1.3));

    ctx.beginPath();
    left.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.lineTo(tail.x + fx * finLen - fy * finW, tail.y + fy * finLen + fx * finW);
    ctx.lineTo(tail.x + fx * finLen + fy * finW, tail.y + fy * finLen - fx * finW);
    for (let i = right.length - 1; i >= 0; i--) {
      const p = right[i];
      if (p) ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(110, 190, 255, 0.92)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(220, 245, 255, 0.9)';
    ctx.lineWidth = 2 * scale;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Eye, on the side the body is currently curving toward.
    ctx.beginPath();
    ctx.arc(headPt.x + headNorm.x * 6 * scale + Math.cos(state.heading) * 3 * scale, headPt.y + headNorm.y * 6 * scale + Math.sin(state.heading) * 3 * scale, 2.6 * scale, 0, Math.PI * 2);
    ctx.fillStyle = '#04101c';
    ctx.fill();
  }
}
