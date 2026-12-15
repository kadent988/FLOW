/**
 * The Umbra's body (owner 2026-12-14): a cell made of shadow. Black smoke and trailing wisps, a ragged
 * membrane and a maw that opens as it marks you. It never glows and is very hard to see; glow only lets you
 * make out a little more. Drawing only; its eyes are OriginStage's.
 */
import { blobPath } from './MireFx.js';

const TAU = Math.PI * 2;

/**
 * `r` is its body radius (screen pixels), `face` the way it looks, `show` (0..1) how far it is out of the
 * dark, `marking` (0..1) how close it is to lunging, `dart` whether it is lunging now, `lit` whether you
 * have glow (its edges can just be made out).
 */
export function drawUmbraBody(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, face: number, t: number, seed: number, show: number, marking: number, dart: boolean, lit: boolean): void {
  if (show <= 0.01) return;
  const at = (a: number, d: number): [number, number] => [x + Math.cos(a) * r * d, y + Math.sin(a) * r * d];
  ctx.save();
  ctx.globalAlpha = Math.min(1, show);
  ctx.lineJoin = 'round';
  const edge = `rgba(105, 95, 135, ${lit ? 0.11 : 0})`;
  // Black smoke round it.
  const smoke = ctx.createRadialGradient(x, y, r * 0.4, x, y, r * 2.2);
  smoke.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
  smoke.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = smoke;
  ctx.beginPath();
  ctx.arc(x, y, r * 2.2, 0, TAU);
  ctx.fill();
  // Wisps trailing behind, stretched out as it lunges.
  ctx.fillStyle = 'rgba(0, 0, 2, 0.9)';
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(1, r * 0.018);
  for (let i = 0; i < 9; i++) {
    const a = face + Math.PI + (i - 4) * 0.34;
    const long = (1.7 + 0.5 * Math.sin(i * 2.6 + seed)) * (dart ? 1.45 : 1);
    const sway = 0.3 * Math.sin(t * 2.1 + i * 1.3);
    ctx.beginPath();
    ctx.moveTo(...at(a - 0.22, 0.75));
    ctx.quadraticCurveTo(...at(a - 0.05 + sway, long * 0.7), ...at(a - sway * 0.6, long));
    ctx.quadraticCurveTo(...at(a + 0.08 + sway, long * 0.65), ...at(a + 0.22, 0.75));
    ctx.fill();
    ctx.stroke();
  }
  // The ragged membrane.
  const fill = ctx.createRadialGradient(x, y, 0, x, y, r * 1.1);
  fill.addColorStop(0, 'rgba(0, 0, 0, 0.98)');
  fill.addColorStop(1, 'rgba(3, 2, 8, 0.92)');
  blobPath(ctx, x, y, r, seed, t * 1.8, 0.2, 36);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = edge;
  ctx.lineWidth = Math.max(1.5, r * 0.035);
  ctx.stroke();
  // Darkness turning inside it.
  ctx.strokeStyle = `rgba(105, 95, 135, ${lit ? 0.05 : 0})`;
  ctx.lineWidth = Math.max(1, r * 0.03);
  ctx.lineCap = 'round';
  for (let i = 0; i < 4; i++) {
    const a = t * (0.4 + 0.1 * i) * (i % 2 ? 1 : -1) + i * 1.6;
    ctx.beginPath();
    ctx.arc(x, y, r * (0.3 + 0.15 * i), a, a + 1.7);
    ctx.stroke();
  }
  // The maw: a toothed slit that gapes as it marks you.
  const open = dart ? 1 : marking;
  const jaw = (side: number): void => {
    ctx.beginPath();
    for (let i = 0; i <= 10; i++) {
      const a = face + (i / 10 - 0.5) * 1.9;
      const gape = Math.sin((i / 10) * Math.PI) * (0.05 + 0.28 * open);
      const tooth = i % 2 ? 0.09 * open : 0;
      ctx.lineTo(...at(a, 0.78 + side * (gape - tooth)));
    }
    ctx.stroke();
  };
  ctx.strokeStyle = `rgba(150, 120, 160, ${(lit ? 0.3 : 0.16) * open})`;
  ctx.lineWidth = Math.max(1, r * 0.022);
  jaw(1);
  jaw(-1);
  ctx.restore();
}
