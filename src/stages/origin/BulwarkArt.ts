/**
 * The Bulwark's look (owner 2026-12-14): an armoured cell. A soft wobbling membrane like every other cell,
 * with rounded scales grown into it and curved thorns. Drawing only; sizes match what the rules hit.
 */
import { blobPath } from './MireFx.js';

const TAU = Math.PI * 2;
const RIM = 'rgba(190, 225, 255, 0.85)';

/** The same wobble `blobPath` gives its outline, so scales and thorns ride the membrane. */
function swell(a: number, seed: number, t: number, wob: number): number {
  return 1 + wob * (0.5 * Math.sin(a * 3 + seed + t * 0.9) + 0.3 * Math.sin(a * 5 - seed * 1.7 + t * 1.3) + 0.2 * Math.sin(a * 8 + seed * 3.1 - t * 0.7));
}

/** A rounded scale round (x, y): its root at radius r0, its tip at r1 (either way), half-width `half` radians. */
function scale(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, half: number, r0: number, r1: number, alpha = 1): void {
  const px = (q: number, r: number) => x + Math.cos(q) * r;
  const py = (q: number, r: number) => y + Math.sin(q) * r;
  ctx.beginPath();
  ctx.moveTo(px(a - half, r0), py(a - half, r0));
  ctx.quadraticCurveTo(px(a - half, r1), py(a - half, r1), px(a, r1), py(a, r1));
  ctx.quadraticCurveTo(px(a + half, r1), py(a + half, r1), px(a + half, r0), py(a + half, r0));
  ctx.quadraticCurveTo(px(a, r0 - (r1 - r0) * 0.25), py(a, r0 - (r1 - r0) * 0.25), px(a - half, r0), py(a - half, r0));
  ctx.fillStyle = `rgba(62, 92, 134, ${0.82 * alpha})`;
  ctx.fill();
  ctx.strokeStyle = `rgba(175, 215, 255, ${0.7 * alpha})`;
  ctx.lineWidth = Math.max(1, Math.abs(r1 - r0) * 0.08);
  ctx.stroke();
}

/** A soft curved thorn growing from radius r0 to r1. */
function thorn(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, half: number, r0: number, r1: number, bend: number): void {
  const at = (q: number, r: number): [number, number] => [x + Math.cos(q) * r, y + Math.sin(q) * r];
  const mid = (r0 + r1) / 2;
  ctx.beginPath();
  ctx.moveTo(...at(a - half, r0));
  ctx.quadraticCurveTo(...at(a - half * 0.3, mid), ...at(a + bend, r1));
  ctx.quadraticCurveTo(...at(a + half * 0.5 + bend * 0.3, mid), ...at(a + half, r0));
  ctx.closePath();
  ctx.fillStyle = 'rgba(120, 160, 205, 0.7)';
  ctx.fill();
  ctx.strokeStyle = RIM;
  ctx.lineWidth = Math.max(1, Math.abs(r1 - r0) * 0.07);
  ctx.stroke();
}

/** The glow, membrane and cytoplasm every armoured cell of its kind shares. */
function membrane(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number, t: number, wob: number): void {
  const glow = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 2);
  glow.addColorStop(0, 'rgba(110, 185, 255, 0.24)');
  glow.addColorStop(1, 'rgba(110, 185, 255, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 2, 0, TAU);
  ctx.fill();
  const fill = ctx.createRadialGradient(x, y, 0, x, y, r * 1.1);
  fill.addColorStop(0, 'rgba(28, 46, 78, 0.95)');
  fill.addColorStop(1, 'rgba(80, 135, 185, 0.7)');
  blobPath(ctx, x, y, r, seed, t, wob, 36);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = RIM;
  ctx.lineWidth = Math.max(2, r * 0.035);
  ctx.stroke();
}

/** The nucleus: a soft dark blob with a light inside. */
function nucleus(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number, t: number, light: string): void {
  blobPath(ctx, x, y, r, seed + 2, t * 1.4, 0.1, 18);
  ctx.fillStyle = 'rgba(12, 22, 42, 0.95)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(150, 210, 255, 0.7)';
  ctx.lineWidth = Math.max(1, r * 0.08);
  ctx.stroke();
  const g = ctx.createRadialGradient(x, y, 0, x, y, r * 0.85);
  g.addColorStop(0, '#f2feff');
  g.addColorStop(0.4, light);
  g.addColorStop(1, 'rgba(30, 80, 140, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r * 0.85, 0, TAU);
  ctx.fill();
}

/** The boss itself. `r` is its body radius; `pulse` kicks on a stomp; `health` 0..1 cracks it. */
export function drawBulwarkBody(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, heading: number, t: number, pulse: number, health: number): void {
  const R = r * (1 + 0.07 * pulse);
  const wob = 0.09;
  ctx.save();
  ctx.lineJoin = 'round';
  // Thorns: long toward where it goes, short behind.
  for (let i = 0; i < 11; i++) {
    const a = heading + (i / 11) * TAU;
    const front = (1 + Math.cos(a - heading)) / 2;
    const root = R * swell(a, 4, t, wob);
    thorn(ctx, x, y, a, 0.15, root * 0.88, root * (1.08 + 0.38 * front * front), 0.09 * Math.sin(t * 1.6 + i));
  }
  membrane(ctx, x, y, R, 4, t, wob);
  // Two rows of scales grown into the membrane, outer first so the inner overlaps it.
  for (const [n, r0, r1, spin] of [[15, 0.7, 0.98, 0.07], [11, 0.5, 0.78, -0.1]] as const) {
    for (let i = 0; i < n; i++) {
      const a = t * spin + (i / n) * TAU;
      const s = R * swell(a, 4, t, wob);
      scale(ctx, x, y, a, (TAU / n) * 0.56, s * r0, s * r1);
    }
  }
  // Vesicles drifting inside.
  ctx.fillStyle = 'rgba(170, 225, 255, 0.3)';
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 - t * 0.25;
    blobPath(ctx, x + Math.cos(a) * R * 0.43, y + Math.sin(a) * R * 0.43, R * (0.055 + 0.015 * (i % 3)), i, t * 2, 0.2, 10);
    ctx.fill();
  }
  const beat = 0.5 + 0.5 * Math.sin(t * 2.2);
  nucleus(ctx, x, y, R * 0.37, 1, t, `rgba(110, 225, 255, ${0.6 + 0.4 * Math.max(beat, pulse)})`);
  // Cracks of light: more the more it is hurt.
  ctx.strokeStyle = 'rgba(140, 235, 255, 0.9)';
  ctx.lineWidth = r * 0.022;
  ctx.lineCap = 'round';
  const cracks = Math.round((1 - health) * 9);
  for (let i = 0; i < cracks; i++) {
    const a = i * 2.399;
    const at = (q: number, d: number): [number, number] => [x + Math.cos(q) * R * d, y + Math.sin(q) * R * d];
    ctx.beginPath();
    ctx.moveTo(...at(a, 0.4));
    ctx.quadraticCurveTo(...at(a + 0.25, 0.55), ...at(a, 0.68));
    ctx.quadraticCurveTo(...at(a - 0.2, 0.8), ...at(a + 0.05, 0.94));
    ctx.stroke();
  }
  // The slit it watches you through.
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.fillStyle = '#06101c';
  ctx.beginPath();
  ctx.ellipse(r * 0.08, 0, r * 0.055, r * 0.19, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

/** Its bubble: an outer membrane with faint scales, lighting where you press. */
export function drawBulwarkBubble(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, t: number, near: number, toward: number): void {
  const wob = 0.025;
  ctx.save();
  const g = ctx.createRadialGradient(x, y, R * 0.65, x, y, R);
  g.addColorStop(0, 'rgba(110, 190, 255, 0)');
  g.addColorStop(1, `rgba(140, 210, 255, ${0.2 + 0.18 * near})`);
  blobPath(ctx, x, y, R, 9, t, wob, 40);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = `rgba(215, 242, 255, ${0.65 + 0.3 * near})`;
  ctx.lineWidth = Math.max(2, R * 0.016);
  ctx.stroke();
  const n = 26;
  for (let i = 0; i < n; i++) {
    const a = t * 0.08 + (i / n) * TAU;
    const lit = near * Math.max(0, Math.cos(a - toward) - 0.6) / 0.4;
    const s = R * swell(a, 9, t, wob);
    scale(ctx, x, y, a, (TAU / n) * 0.52, s * 0.99, s * 0.89, 0.22 + 0.7 * lit);
  }
  blobPath(ctx, x, y, R * 0.87, 13, -t, wob, 40);
  ctx.strokeStyle = 'rgba(160, 215, 255, 0.25)';
  ctx.lineWidth = Math.max(1, R * 0.006);
  ctx.stroke();
  ctx.restore();
}

/** The arena wall: a thick scaled membrane with thorns reaching in. Only what is on screen is drawn. */
export function drawBulwarkWall(ctx: CanvasRenderingContext2D, x: number, y: number, R: number, t: number, sees: (x: number, y: number, r: number) => boolean): void {
  const n = 220;
  const step = TAU / n;
  const thick = R * 0.017;
  const seen: number[] = [];
  for (let i = 0; i < n; i++) if (sees(x + Math.cos(i * step) * R, y + Math.sin(i * step) * R, R * step * 3)) seen.push(i);
  if (seen.length === 0) return;
  const edge = (i: number) => R + thick * 0.15 * Math.sin(i * 1.3 + t * 1.6);
  const arcs = (r: number) => {
    ctx.beginPath();
    for (const i of seen) {
      ctx.moveTo(x + Math.cos(i * step) * r, y + Math.sin(i * step) * r);
      ctx.arc(x, y, r, i * step, (i + 1) * step);
    }
  };
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(45, 80, 125, 0.6)';
  ctx.lineWidth = thick * 2.4;
  arcs(R + thick * 1.2);
  ctx.stroke();
  for (const i of seen) if (i % 3 === 0) thorn(ctx, x, y, i * step, step * 0.5, R + thick * 0.5, R - thick * 1.1, step * 0.4 * Math.sin(t * 1.4 + i));
  // Two overlapping rows of scales, tips inward.
  for (const [off, from, to] of [[0.5, 2.5, 1], [0, 1.6, 0.15]] as const) {
    for (const i of seen) scale(ctx, x, y, (i + off) * step, step * 0.56, R + thick * from, R + thick * to, 0.75);
  }
  // The living rim you come up against.
  ctx.strokeStyle = `rgba(190, 230, 255, ${0.75 + 0.15 * Math.sin(t * 2)})`;
  ctx.lineWidth = Math.max(2, thick * 0.16);
  ctx.beginPath();
  for (const i of seen) {
    ctx.moveTo(x + Math.cos(i * step) * edge(i), y + Math.sin(i * step) * edge(i));
    ctx.quadraticCurveTo(x + Math.cos((i + 0.5) * step) * (R - thick * 0.2), y + Math.sin((i + 0.5) * step) * (R - thick * 0.2), x + Math.cos((i + 1) * step) * edge(i + 1), y + Math.sin((i + 1) * step) * edge(i + 1));
  }
  ctx.stroke();
  ctx.restore();
}

/** The shockwave: a ripple of membrane and scales `width` thick, open for `gap` radians each side of `at`. */
export function drawBulwarkWave(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, width: number, at: number, gap: number, fade: number): void {
  const span = TAU - 2 * gap;
  if (fade <= 0 || span <= 0) return;
  const start = at + gap;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(110, 180, 245, 0.3)';
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, start, start + span);
  ctx.stroke();
  const n = Math.max(1, Math.min(160, Math.round((r * span) / (width * 0.75))));
  for (let i = 0; i < n; i++) scale(ctx, x, y, start + ((i + 0.5) / n) * span, (span / n) * 0.55, r - width * 0.35, r + width * 0.4);
  // The leading membrane, rippling.
  ctx.strokeStyle = 'rgba(240, 250, 255, 0.95)';
  ctx.lineWidth = Math.max(2, width * 0.1);
  ctx.beginPath();
  const m = n * 4;
  for (let i = 0; i <= m; i++) {
    const a = start + (i / m) * span;
    const q = r + width * (0.5 + 0.08 * Math.sin((i / m) * n * TAU * 0.5));
    ctx.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  ctx.stroke();
  // A soft bead at both sides of the way through.
  for (const a of [at + gap, at - gap]) {
    blobPath(ctx, x + Math.cos(a) * r, y + Math.sin(a) * r, width * 0.65, a, r * 0.02, 0.18, 14);
    ctx.fillStyle = 'rgba(220, 242, 255, 0.95)';
    ctx.fill();
  }
  ctx.restore();
}

/** A guard giant: its smaller kin, scales falling away as it is worn (`health` 0..1). */
export function drawBulwarkGuard(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, seed: number, health: number, urgent: number): void {
  const wob = 0.1;
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = 0; i < 6; i++) {
    const a = t * 0.15 + seed + (i / 6) * TAU;
    const root = r * swell(a, seed, t, wob);
    thorn(ctx, x, y, a, 0.18, root * 0.85, root * (1.2 + 0.1 * urgent), 0.12 * Math.sin(t * 2 + i));
  }
  membrane(ctx, x, y, r, seed, t, wob);
  const left = Math.ceil(health * 10);
  for (let i = 0; i < left; i++) {
    const a = seed + (i / 10) * TAU;
    const s = r * swell(a, seed, t, wob);
    scale(ctx, x, y, a, (TAU / 10) * 0.56, s * 0.64, s * 0.97);
  }
  nucleus(ctx, x, y, r * 0.48, seed, t, urgent > 0 ? `rgba(255, 190, 110, ${0.7 + 0.3 * urgent})` : 'rgba(110, 225, 255, 0.85)');
  ctx.restore();
}
