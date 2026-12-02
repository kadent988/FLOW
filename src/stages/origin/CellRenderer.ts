import type { Cell } from './OriginSim.js';

const POINTS = 26;

export interface CellDrawOptions {
  /** Complexity level, 0 to 4: how many kinds of internal structure to show. */
  level: number;
  /** Seconds, for animation. */
  time: number;
  /** Pixels per screen unit. */
  scale: number;
  /** Direction the cell is stretched along (radians) and how much (0 to 1). */
  heading: number;
  stretch: number;
  /** 0 to 1 shared "ready to reorganize" pulse, or 0 for none. */
  readyPulse: number;
}

/** Draws a cell: wobbling membrane, nucleus, and more internal structure at higher levels. */
export function drawCell(ctx: CanvasRenderingContext2D, cell: Cell, o: CellDrawOptions): void {
  const hunger = cell.isMain ? 0 : cell.hunger;
  // Hungry cells dim, shrink a little, and shake slightly. Not colour alone.
  const dim = 1 - 0.5 * hunger;
  const alpha = cell.alpha * dim;
  if (alpha <= 0.01) return;

  const r = cell.radius * (1 - 0.12 * hunger) * (1 + 0.06 * o.readyPulse);
  const wobbleSpeed = 1 + 2.5 * hunger * hunger;
  const t = o.time * wobbleSpeed + cell.id * 1.7;
  const stretch = 1 + 0.5 * o.stretch;
  const squeeze = 1 / Math.sqrt(stretch);
  const cos = Math.cos(o.heading);
  const sin = Math.sin(o.heading);

  ctx.save();
  ctx.globalAlpha = alpha;

  // Soft glow so the cells read against the dark water.
  const glow = ctx.createRadialGradient(cell.x, cell.y, r * 0.6, cell.x, cell.y, r * 2.2);
  glow.addColorStop(0, cell.isMain ? 'rgba(140, 255, 225, 0.22)' : 'rgba(120, 220, 205, 0.14)');
  glow.addColorStop(1, 'rgba(120, 220, 205, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(cell.x, cell.y, r * 2.2, 0, Math.PI * 2);
  ctx.fill();

  // Membrane.
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < POINTS; i++) {
    const a = (i / POINTS) * Math.PI * 2;
    const wobble = 1 + 0.05 * Math.sin(t * 2.1 + a * 3) + 0.03 * Math.sin(t * 3.3 - a * 5);
    const lx = Math.cos(a) * r * wobble * stretch;
    const ly = Math.sin(a) * r * wobble * squeeze;
    pts.push({ x: cell.x + lx * cos - ly * sin, y: cell.y + lx * sin + ly * cos });
  }
  ctx.beginPath();
  for (let i = 0; i < POINTS; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % POINTS];
    const prev = pts[(i + POINTS - 1) % POINTS];
    if (!p || !q || !prev) continue;
    if (i === 0) ctx.moveTo((prev.x + p.x) / 2, (prev.y + p.y) / 2);
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  ctx.closePath();
  const fill = ctx.createRadialGradient(cell.x, cell.y, 0, cell.x, cell.y, r * 1.1);
  fill.addColorStop(0, 'rgba(70, 170, 175, 0.38)');
  fill.addColorStop(1, 'rgba(60, 150, 170, 0.18)');
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = cell.isMain ? 'rgba(200, 255, 240, 0.95)' : 'rgba(165, 240, 225, 0.8)';
  ctx.lineWidth = (cell.isMain ? 2.6 : 2) * o.scale;
  ctx.stroke();

  drawInside(ctx, cell, r, o, t, cos, sin);
  ctx.restore();
}

function drawInside(ctx: CanvasRenderingContext2D, cell: Cell, r: number, o: CellDrawOptions, t: number, cos: number, sin: number): void {
  const level = Math.min(4, Math.max(0, o.level));
  const s = o.scale;
  // Positions inside the cell are in the stretched frame so the contents deform with the membrane.
  const stretch = 1 + 0.5 * o.stretch;
  const squeeze = 1 / Math.sqrt(stretch);
  const place = (lx: number, ly: number): { x: number; y: number } => {
    const px = lx * stretch;
    const py = ly * squeeze;
    return { x: cell.x + px * cos - py * sin, y: cell.y + px * sin + py * cos };
  };
  const lag = (cell.vx * cos + cell.vy * sin) * 0.012;

  // Level 4: fine hairs (cilia) around the membrane.
  if (level >= 4) {
    ctx.strokeStyle = 'rgba(190, 250, 235, 0.55)';
    ctx.lineWidth = 1.2 * s;
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const sway = Math.sin(t * 3 + i) * 0.18;
      const a0 = place(Math.cos(a) * r, Math.sin(a) * r);
      const a1 = place(Math.cos(a + sway) * r * 1.22, Math.sin(a + sway) * r * 1.22);
      ctx.beginPath();
      ctx.moveTo(a0.x, a0.y);
      ctx.lineTo(a1.x, a1.y);
      ctx.stroke();
    }
  }

  // Level 3+: ribbon-like folds (endoplasmic reticulum) around the nucleus.
  if (level >= 3) {
    ctx.strokeStyle = 'rgba(150, 230, 255, 0.5)';
    ctx.lineWidth = 1.5 * s;
    for (let k = 0; k < 2; k++) {
      ctx.beginPath();
      for (let i = 0; i <= 16; i++) {
        const a = (i / 16) * Math.PI * 1.4 + k * Math.PI + t * 0.15;
        const d = r * (0.5 + 0.06 * Math.sin(i * 1.3 + t * 1.5));
        const p = place(Math.cos(a) * d, Math.sin(a) * d);
        if (i === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      }
      ctx.stroke();
    }
  }

  // Level 2+: pale vacuoles.
  if (level >= 2) {
    for (let k = 0; k < 2; k++) {
      const a = k * 3.1 + t * 0.12 + cell.id;
      const p = place(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
      ctx.beginPath();
      ctx.arc(p.x, p.y, r * 0.16, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(200, 245, 255, 0.28)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(220, 250, 255, 0.6)';
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
    }
  }

  // Level 1+: mitochondria (small ovals) orbiting slowly.
  if (level >= 1) {
    const count = 2 + level;
    for (let k = 0; k < count; k++) {
      const a = k * 2.1 + t * (0.22 + k * 0.03) + cell.id * 0.5;
      const d = r * (0.42 + 0.2 * ((k * 3) % 4) / 4);
      const p = place(Math.cos(a) * d, Math.sin(a) * d);
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(a + 1);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.13, r * 0.07, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 190, 120, 0.6)';
      ctx.fill();
      ctx.restore();
    }
  }

  // Always: a few granules and the nucleus, which lags behind motion.
  ctx.fillStyle = 'rgba(160, 255, 225, 0.55)';
  for (let k = 0; k < 4; k++) {
    const a = k * 1.9 + t * 0.3 + cell.id;
    const d = r * (0.55 + 0.2 * ((k * 7) % 5) / 5);
    const p = place(Math.cos(a) * d, Math.sin(a) * d);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.4 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  const nucleus = place(-lag * 0.4, 0);
  const nr = r * (0.3 + 0.03 * level);
  ctx.beginPath();
  ctx.arc(nucleus.x, nucleus.y, nr, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(40, 110, 150, 0.65)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(170, 245, 235, 0.65)';
  ctx.lineWidth = 1.5 * s;
  ctx.stroke();
  if (level >= 4) {
    ctx.beginPath();
    ctx.arc(nucleus.x + nr * 0.15, nucleus.y - nr * 0.1, nr * 0.35, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(190, 240, 255, 0.55)';
    ctx.fill();
  }
}
