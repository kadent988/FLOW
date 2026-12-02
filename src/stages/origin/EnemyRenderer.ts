import type { Enemy } from './OriginSim.js';

/**
 * Draws enemy cells. They must read as different from the player's teal cells without relying on
 * colour alone: prey are small, soft and pale with one bright core; hunters are large, dark and
 * spiked, and pulse slowly.
 */
export function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number, scale: number): void {
  if (e.alpha <= 0.01) return;
  const r = e.radius * (1 + 0.1 * e.pulse);
  const heading = Math.atan2(e.vy, e.vx);
  const t = time * (e.kind === 'hunter' ? 1.6 : 2.4) + e.id * 1.3;

  ctx.save();
  ctx.globalAlpha = e.alpha;

  if (e.kind === 'prey') {
    const glow = ctx.createRadialGradient(e.x, e.y, r * 0.4, e.x, e.y, r * 2);
    glow.addColorStop(0, 'rgba(255, 215, 140, 0.22)');
    glow.addColorStop(1, 'rgba(255, 215, 140, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r * 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const w = 1 + 0.07 * Math.sin(t * 2 + a * 3);
      const x = e.x + Math.cos(a) * r * w;
      const y = e.y + Math.sin(a) * r * w;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 220, 160, 0.3)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 232, 190, 0.85)';
    ctx.lineWidth = 1.8 * scale;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 245, 215, 0.9)';
    ctx.beginPath();
    ctx.arc(e.x, e.y, r * 0.25, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const pulse = 0.5 + 0.5 * Math.sin(t);
    const glow = ctx.createRadialGradient(e.x, e.y, r * 0.5, e.x, e.y, r * 2.6);
    glow.addColorStop(0, `rgba(255, 90, 70, ${0.18 + 0.1 * pulse})`);
    glow.addColorStop(1, 'rgba(255, 90, 70, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r * 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Spiked outline: alternating long and short points.
    const spikes = 14;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 + heading * 0.2 + time * 0.15;
      const len = i % 2 === 0 ? r * (1.18 + 0.06 * Math.sin(t * 1.5 + i)) : r * 0.92;
      const x = e.x + Math.cos(a) * len;
      const y = e.y + Math.sin(a) * len;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    const fill = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r * 1.2);
    fill.addColorStop(0, 'rgba(120, 30, 40, 0.65)');
    fill.addColorStop(1, 'rgba(70, 15, 30, 0.45)');
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 120, 100, 0.9)';
    ctx.lineWidth = 2.2 * scale;
    ctx.stroke();

    // Core that brightens as the hunter pulses.
    ctx.fillStyle = `rgba(255, 150, 120, ${0.35 + 0.35 * pulse})`;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r * 0.32, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}
