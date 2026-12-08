/**
 * What marks the antidote (owner 2026-12-07: still an actual cell, just a little more like an antidote):
 * it is drawn as a cell, tinted pale mint, with this small medical cross on it. The look is a proposal.
 * Drawn on the 2D canvas over the cell in both looks, in world pixels.
 */
export const ANTIDOTE_TINT: [number, number, number] = [205, 255, 228];

export function antidoteCross(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number): void {
  if (alpha <= 0.01 || r <= 0) return;
  const s = r * 0.4;
  const t = s * 0.34;
  const plus = (): void => {
    ctx.beginPath();
    ctx.moveTo(x - t, y - s);
    for (const [px, py] of [[t, -s], [t, -t], [s, -t], [s, t], [t, t], [t, s], [-t, s], [-t, t], [-s, t], [-s, -t], [-t, -t]] as const) ctx.lineTo(x + px, y + py);
    ctx.closePath();
  };
  ctx.save();
  ctx.globalAlpha = alpha * 0.92;
  ctx.lineJoin = 'round';
  plus();
  ctx.strokeStyle = 'rgba(20, 105, 70, 0.9)';
  ctx.lineWidth = r * 0.12;
  ctx.stroke();
  ctx.fillStyle = '#f4fff9';
  ctx.fill();
  ctx.restore();
}
