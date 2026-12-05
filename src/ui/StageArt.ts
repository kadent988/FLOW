/**
 * The title screen's six stage columns (owner 2026-12-05, log entry 118): one small, quiet picture per
 * stage, drawn with a few shapes each frame. `c` is how much colour shows (0 = greyed out, 1 = full);
 * every colour goes through `tone`, so a column wakes from grey to colour as the cursor reaches it.
 * The pictures are proposals.
 */
import type { Box } from './MenuLayout.js';

type Rgb = [number, number, number];

/** A colour at colour amount c: grey (its own brightness, dimmed) at 0, itself at 1. */
function tone(rgb: Rgb, c: number, a = 1): string {
  const l = (0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2]) * 0.62;
  const m = (i: number): number => Math.round(l + (rgb[i]! - l) * c);
  return `rgba(${m(0)},${m(1)},${m(2)},${a.toFixed(3)})`;
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: Rgb, c: number, a: number): void {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, tone(rgb, c, a));
  g.addColorStop(1, tone(rgb, c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, seed: number, wob = 0.07): void {
  ctx.beginPath();
  for (let i = 0; i <= 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const rr = r * (1 + wob * Math.sin(a * 3 + t * 1.3 + seed) + wob * 0.6 * Math.sin(a * 5 - t * 1.7 + seed * 2));
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** A seeded number in 0..1 (the same each frame). */
const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Draw stage `i`'s picture filling `b`. `t` seconds, `c` colour 0..1, */
export function drawStageArt(ctx: CanvasRenderingContext2D, i: number, b: Box, t: number, c: number): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(b.x, b.y, b.w, b.h);
  ctx.clip();
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h * 0.46;
  const s = Math.min(b.w, b.h * 0.6);
  [origin, hunt, breathe, civilization, expansion, alone][i]?.(ctx, b, cx, cy, s, t, c);
  ctx.restore();
}

/** ORIGIN: deep teal water, one soft cell with its nucleus, a few duplicates circling, motes rising. */
function origin(ctx: CanvasRenderingContext2D, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  const bg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  bg.addColorStop(0, tone([4, 30, 40], c));
  bg.addColorStop(1, tone([2, 10, 22], c));
  ctx.fillStyle = bg;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  for (let m = 0; m < 26; m++) {
    const x = b.x + hash(m) * b.w;
    const y = b.y + (((hash(m + 50) - t * 0.012 * (0.5 + hash(m + 9))) % 1) + 1) % 1 * b.h;
    ctx.fillStyle = tone([150, 240, 230], c, 0.25 + 0.25 * hash(m + 3));
    ctx.fillRect(x, y, 1.6, 1.6);
  }
  glow(ctx, cx, cy, s * 0.55, [60, 220, 205], c, 0.28);
  const r = s * 0.17;
  for (let d = 0; d < 5; d++) {
    const a = t * 0.35 + d * 1.26;
    const dr = s * (0.29 + 0.03 * Math.sin(t * 0.8 + d));
    blob(ctx, cx + Math.cos(a) * dr, cy + Math.sin(a) * dr * 0.9, r * 0.38, t, d + 3, 0.1);
    ctx.fillStyle = tone([80, 215, 200], c, 0.75);
    ctx.fill();
  }
  blob(ctx, cx, cy, r, t, 1);
  ctx.fillStyle = tone([110, 235, 220], c, 0.9);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = tone([210, 255, 250], c, 0.7);
  ctx.stroke();
  blob(ctx, cx + r * 0.15, cy - r * 0.1, r * 0.38, t * 1.4, 7, 0.12);
  ctx.fillStyle = tone([20, 90, 100], c, 0.85);
  ctx.fill();
}

/** HUNT: ocean blues, light falling from above, one fish weaving slowly. */
function hunt(ctx: CanvasRenderingContext2D, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  const bg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  bg.addColorStop(0, tone([30, 90, 140], c));
  bg.addColorStop(0.5, tone([10, 45, 85], c));
  bg.addColorStop(1, tone([3, 14, 32], c));
  ctx.fillStyle = bg;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  for (let r = 0; r < 4; r++) {
    const x = b.x + b.w * (0.15 + 0.25 * r) + Math.sin(t * 0.3 + r) * b.w * 0.05;
    const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h * 0.7);
    g.addColorStop(0, tone([180, 225, 255], c, 0.12));
    g.addColorStop(1, tone([180, 225, 255], c, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - b.w * 0.03, b.y);
    ctx.lineTo(x + b.w * 0.03, b.y);
    ctx.lineTo(x + b.w * 0.12, b.y + b.h * 0.7);
    ctx.lineTo(x - b.w * 0.02, b.y + b.h * 0.7);
    ctx.fill();
  }
  const fx = cx + Math.sin(t * 0.45) * b.w * 0.18;
  const fy = cy + Math.sin(t * 0.9) * s * 0.12;
  const dir = Math.cos(t * 0.45) >= 0 ? 1 : -1;
  const L = s * 0.32;
  ctx.save();
  ctx.translate(fx, fy);
  ctx.scale(dir, 1);
  ctx.rotate(Math.cos(t * 0.9) * 0.15);
  const tail = Math.sin(t * 5) * L * 0.12;
  ctx.beginPath();
  ctx.moveTo(L * 0.55, 0);
  ctx.quadraticCurveTo(L * 0.1, -L * 0.32, -L * 0.35, -L * 0.04);
  ctx.lineTo(-L * 0.62, -L * 0.22 + tail);
  ctx.lineTo(-L * 0.55, tail * 0.3);
  ctx.lineTo(-L * 0.62, L * 0.22 + tail);
  ctx.lineTo(-L * 0.35, L * 0.04);
  ctx.quadraticCurveTo(L * 0.1, L * 0.3, L * 0.55, 0);
  ctx.fillStyle = tone([235, 150, 70], c, 0.95);
  ctx.fill();
  ctx.fillStyle = tone([20, 20, 30], c, 0.9);
  ctx.beginPath();
  ctx.arc(L * 0.33, -L * 0.06, L * 0.035, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  for (let m = 0; m < 10; m++) {
    const x = b.x + hash(m + 20) * b.w;
    const y = b.y + b.h - ((t * 0.04 * (0.5 + hash(m)) + hash(m + 7)) % 1) * b.h;
    ctx.strokeStyle = tone([200, 235, 255], c, 0.35);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, 1.5 + 2 * hash(m + 1), 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** BREATHE: a warm sky and the curve of a planet turning green where the sun has passed. */
function breathe(ctx: CanvasRenderingContext2D, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  const bg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  bg.addColorStop(0, tone([20, 30, 60], c));
  bg.addColorStop(0.6, tone([90, 70, 90], c));
  bg.addColorStop(1, tone([230, 160, 110], c));
  ctx.fillStyle = bg;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  const sunY = cy - s * 0.2;
  glow(ctx, cx, sunY, s * 0.5, [255, 220, 150], c, 0.5);
  ctx.fillStyle = tone([255, 236, 190], c, 0.95);
  ctx.beginPath();
  ctx.arc(cx, sunY, s * 0.06, 0, Math.PI * 2);
  ctx.fill();
  const R = b.w * 1.1;
  const py = b.y + b.h * 0.78 + R;
  ctx.fillStyle = tone([40, 70, 110], c);
  ctx.beginPath();
  ctx.arc(cx, py, R, 0, Math.PI * 2);
  ctx.fill();
  // Green spreads over the land and fades again, slowly.
  for (let p = 0; p < 9; p++) {
    const a = -Math.PI / 2 + (hash(p) - 0.5) * 0.7 + t * 0.02;
    const grow = 0.5 + 0.5 * Math.sin(t * 0.4 + p * 1.7);
    ctx.fillStyle = tone([90, 190, 90], c, 0.85);
    blob(ctx, cx + Math.cos(a) * R, py + Math.sin(a) * R + s * 0.04, s * (0.03 + 0.05 * grow) * (0.7 + hash(p + 4)), t, p, 0.18);
    ctx.fill();
  }
  ctx.strokeStyle = tone([255, 230, 180], c, 0.4);
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, py, R, Math.PI * 1.2, Math.PI * 1.8);
  ctx.stroke();
}

/** CIVILIZATION: night over a horizon of warm lights joined by roads, one small rocket waiting. */
function civilization(ctx: CanvasRenderingContext2D, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  const bg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  bg.addColorStop(0, tone([8, 10, 28], c));
  bg.addColorStop(1, tone([40, 25, 40], c));
  ctx.fillStyle = bg;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  const horizon = b.y + b.h * 0.62;
  ctx.fillStyle = tone([14, 14, 22], c);
  ctx.fillRect(b.x, horizon, b.w, b.h - (horizon - b.y));
  const towns: [number, number][] = [];
  for (let n = 0; n < 7; n++) towns.push([b.x + b.w * (0.08 + 0.84 * hash(n + 30)), horizon + (b.h * 0.3) * hash(n + 40)]);
  towns.sort((p, q) => p[0] - q[0]); // roads run along the land, left to right
  ctx.strokeStyle = tone([255, 190, 110], c, 0.3);
  ctx.lineWidth = 1;
  for (let n = 1; n < towns.length; n++) {
    ctx.beginPath();
    ctx.moveTo(towns[n - 1]![0], towns[n - 1]![1]);
    ctx.lineTo(towns[n]![0], towns[n]![1]);
    ctx.stroke();
  }
  for (const [n, [x, y]] of towns.entries()) {
    const flick = 0.75 + 0.25 * Math.sin(t * 2 + n * 3);
    glow(ctx, x, y, s * (0.05 + 0.05 * hash(n)), [255, 180, 90], c, 0.6 * flick);
    ctx.fillStyle = tone([255, 225, 170], c, 0.9);
    ctx.fillRect(x - 1, y - 1, 2.4, 2.4);
  }
  const rx = cx + b.w * 0.18;
  const ry = horizon - s * 0.02;
  ctx.fillStyle = tone([220, 225, 235], c, 0.9);
  ctx.beginPath();
  ctx.moveTo(rx, ry - s * 0.16);
  ctx.quadraticCurveTo(rx + s * 0.025, ry - s * 0.1, rx + s * 0.022, ry);
  ctx.lineTo(rx - s * 0.022, ry);
  ctx.quadraticCurveTo(rx - s * 0.025, ry - s * 0.1, rx, ry - s * 0.16);
  ctx.fill();
  const blink = Math.sin(t * 3) > 0.6 ? 1 : 0.2;
  ctx.fillStyle = tone([255, 80, 70], c, blink);
  ctx.fillRect(rx - 1, ry - s * 0.17, 2, 2);
  for (let m = 0; m < 20; m++) {
    ctx.fillStyle = tone([230, 230, 255], c, 0.2 + 0.4 * hash(m + 60));
    ctx.fillRect(b.x + hash(m + 70) * b.w, b.y + hash(m + 80) * b.h * 0.5, 1.2, 1.2);
  }
}

/** EXPANSION: deep violet space, stars joined into a constellation, one bright star travelling. */
function expansion(ctx: CanvasRenderingContext2D, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, b.h * 0.8);
  bg.addColorStop(0, tone([45, 20, 80], c));
  bg.addColorStop(1, tone([4, 3, 14], c));
  ctx.fillStyle = bg;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  for (let m = 0; m < 40; m++) {
    const tw = 0.5 + 0.5 * Math.sin(t * (0.8 + hash(m)) + m);
    ctx.fillStyle = tone([220, 210, 255], c, (0.15 + 0.5 * hash(m + 90)) * tw);
    ctx.fillRect(b.x + hash(m + 100) * b.w, b.y + hash(m + 110) * b.h, 1.3, 1.3);
  }
  const pts: [number, number][] = [[-0.3, -0.25], [-0.1, -0.05], [0.18, -0.15], [0.3, 0.12], [0.05, 0.25], [-0.22, 0.18]];
  const P = pts.map(([x, y]) => [cx + x * b.w * 0.9, cy + y * s * 1.1] as [number, number]);
  ctx.strokeStyle = tone([170, 180, 255], c, 0.35);
  ctx.lineWidth = 1;
  ctx.beginPath();
  P.forEach(([x, y], n) => (n === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.stroke();
  for (const [n, [x, y]] of P.entries()) {
    glow(ctx, x, y, s * 0.06, [190, 200, 255], c, 0.5 + 0.2 * Math.sin(t + n));
    ctx.fillStyle = tone([240, 240, 255], c, 0.95);
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  const seg = (t * 0.25) % P.length;
  const a = P[Math.floor(seg)]!;
  const z = P[(Math.floor(seg) + 1) % P.length]!;
  const f = seg - Math.floor(seg);
  const sx = a[0] + (z[0] - a[0]) * f;
  const sy = a[1] + (z[1] - a[1]) * f;
  glow(ctx, sx, sy, s * 0.14, [255, 230, 170], c, 0.7);
  ctx.fillStyle = tone([255, 250, 230], c);
  ctx.beginPath();
  ctx.arc(sx, sy, 3, 0, Math.PI * 2);
  ctx.fill();
}

/** ALONE: a white void, a trail of soft coloured shapes drifting through it. */
function alone(ctx: CanvasRenderingContext2D, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  const bg = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  bg.addColorStop(0, tone([236, 236, 232], c));
  bg.addColorStop(1, tone([214, 214, 210], c));
  ctx.fillStyle = bg;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  const cols: Rgb[] = [[240, 120, 130], [120, 170, 240], [250, 200, 90], [130, 210, 160], [190, 140, 230]];
  for (let n = 0; n < 14; n++) {
    const u = n / 14;
    const x = cx + Math.sin(t * 0.3 + u * 5) * b.w * 0.3;
    const y = cy + (u - 0.5) * s * 1.3 + Math.cos(t * 0.25 + u * 4) * s * 0.08;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(t * 0.2 + n);
    ctx.fillStyle = tone(cols[n % cols.length]!, c, 0.25 + 0.5 * (1 - u));
    const r = s * (0.025 + 0.03 * hash(n + 5));
    if (n % 3 === 0) ctx.fillRect(-r, -r, r * 2, r * 2);
    else if (n % 3 === 1) {
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.2);
      ctx.lineTo(r, r * 0.8);
      ctx.lineTo(-r, r * 0.8);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
