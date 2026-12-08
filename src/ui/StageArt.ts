/**
 * The title screen's six stage pictures (owner 2026-12-05, log entry 118; repainted 2026-12-07, entry 133:
 * "change the actual art"). Each is a small living scene drawn each frame: layered light, depth and
 * motion. `c` is how much colour shows (0 = grey, 1 = full); every colour goes through `tone`, so a
 * column wakes from grey to colour as the cursor reaches it. The pictures are proposals.
 */
import type { Box } from './MenuLayout.js';

type Rgb = [number, number, number];
type Ctx = CanvasRenderingContext2D;

/** A colour at colour amount c: grey (its own brightness, dimmed) at 0, itself at 1. */
function tone(rgb: Rgb, c: number, a = 1): string {
  const l = (0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2]) * 0.62;
  const m = (i: number): number => Math.round(l + (rgb[i]! - l) * c);
  return `rgba(${m(0)},${m(1)},${m(2)},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
}

/** A seeded number in 0..1 (the same each frame). */
const hash = (n: number): number => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/** A soft round light. */
function glow(ctx: Ctx, x: number, y: number, r: number, rgb: Rgb, c: number, a: number): void {
  if (r <= 0 || a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, tone(rgb, c, a));
  g.addColorStop(0.35, tone(rgb, c, a * 0.4));
  g.addColorStop(1, tone(rgb, c, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A vertical gradient over the whole box. */
function sky(ctx: Ctx, b: Box, c: number, stops: [number, Rgb][]): void {
  const g = ctx.createLinearGradient(0, b.y, 0, b.y + b.h);
  for (const [at, col] of stops) g.addColorStop(at, tone(col, c));
  ctx.fillStyle = g;
  ctx.fillRect(b.x, b.y, b.w, b.h);
}

/** A wobbling soft outline. */
function blob(ctx: Ctx, x: number, y: number, r: number, t: number, seed: number, wob = 0.07, n = 40): void {
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = r * (1 + wob * Math.sin(a * 3 + t * 1.3 + seed) + wob * 0.6 * Math.sin(a * 5 - t * 1.7 + seed * 2));
    if (i === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath();
}

/** Slanted shafts of light from the top. */
function rays(ctx: Ctx, b: Box, c: number, t: number, rgb: Rgb, count: number, a: number, reach = 0.85, seed = 0): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let r = 0; r < count; r++) {
    const u = (r + 0.5) / count;
    const x = b.x + b.w * (u - 0.1) + Math.sin(t * 0.21 + r * 1.9 + seed) * b.w * 0.06;
    const wTop = b.w * (0.02 + 0.04 * hash(r + seed));
    const wBot = wTop * 4;
    const len = b.h * reach * (0.7 + 0.3 * hash(r + 5 + seed));
    const pulse = 0.55 + 0.45 * Math.sin(t * (0.4 + 0.3 * hash(r + seed)) + r * 2.3);
    const g = ctx.createLinearGradient(0, b.y, 0, b.y + len);
    g.addColorStop(0, tone(rgb, c, a * pulse));
    g.addColorStop(1, tone(rgb, c, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - wTop, b.y);
    ctx.lineTo(x + wTop, b.y);
    ctx.lineTo(x + wBot + b.w * 0.12, b.y + len);
    ctx.lineTo(x - wBot + b.w * 0.12, b.y + len);
    ctx.fill();
  }
  ctx.restore();
}

/** Specks drifting up (dy < 0) or down, with depth: near ones bigger and softer. */
function drift(ctx: Ctx, b: Box, c: number, t: number, rgb: Rgb, count: number, a: number, speed: number, seed: number, size = 1): void {
  for (let m = 0; m < count; m++) {
    const d = 0.3 + 0.7 * hash(m + seed);
    const x = b.x + ((hash(m + seed + 1) * b.w + Math.sin(t * 0.4 + m) * 6) % b.w + b.w) % b.w;
    const y = b.y + ((((hash(m + seed + 2) + t * speed * d) % 1) + 1) % 1) * b.h;
    const r = (0.6 + 2 * d * d) * size;
    ctx.fillStyle = tone(rgb, c, a * d * (0.6 + 0.4 * Math.sin(t * 1.3 + m)));
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/** Draw stage `i`'s picture filling `b`. `t` seconds, `c` colour 0..1. */
export function drawStageArt(ctx: Ctx, i: number, b: Box, t: number, c: number): void {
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

// --- ORIGIN ----------------------------------------------------------------------------------------

/** ORIGIN: sunlit shallow water, caustics rippling, and one great translucent cell with its daughters. */
function origin(ctx: Ctx, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  sky(ctx, b, c, [[0, [18, 92, 102]], [0.35, [6, 48, 62]], [1, [1, 10, 20]]]);
  // Caustics: a net of bright wavering lines near the surface.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineWidth = 1.2;
  for (let l = 0; l < 9; l++) {
    ctx.beginPath();
    for (let x = 0; x <= b.w + 8; x += 8) {
      const y = b.y + b.h * (0.04 + l * 0.035) + Math.sin(x * 0.045 + t * 0.9 + l * 1.7) * 7 + Math.sin(x * 0.11 - t * 1.3 + l) * 3;
      if (x === 0) ctx.moveTo(b.x + x, y);
      else ctx.lineTo(b.x + x, y);
    }
    ctx.strokeStyle = tone([150, 255, 235], c, 0.13 * (1 - l / 9));
    ctx.stroke();
  }
  ctx.restore();
  rays(ctx, b, c, t, [140, 255, 230], 5, 0.1, 0.9, 3);
  // Far, out-of-focus cells in the haze.
  for (let n = 0; n < 6; n++) {
    const x = b.x + b.w * hash(n + 11) + Math.sin(t * 0.1 + n) * 10;
    const y = b.y + b.h * (0.2 + 0.7 * hash(n + 12));
    glow(ctx, x, y, s * (0.06 + 0.08 * hash(n + 13)), [60, 200, 190], c, 0.18);
  }
  drift(ctx, b, c, t, [170, 255, 240], 40, 0.55, -0.012, 40);
  // The daughter cells, orbiting slowly.
  const R = s * 0.2;
  for (let d = 0; d < 4; d++) {
    const a = t * 0.22 + d * 1.57 + 0.4;
    const dr = s * (0.36 + 0.04 * Math.sin(t * 0.7 + d));
    const x = cx + Math.cos(a) * dr * 0.85;
    const y = cy + Math.sin(a) * dr;
    const r = R * (0.32 + 0.06 * hash(d));
    cellBody(ctx, x, y, r, t, d + 3, c, 0.85);
  }
  // The great cell.
  glow(ctx, cx, cy, s * 0.7, [60, 230, 210], c, 0.3);
  cellBody(ctx, cx, cy, R, t, 1, c, 1);
  // Organelles drifting inside.
  ctx.save();
  blob(ctx, cx, cy, R * 0.92, t, 1, 0.06, 48);
  ctx.clip();
  for (let o = 0; o < 7; o++) {
    const a = t * 0.15 * (o % 2 ? 1 : -1) + o * 0.9;
    const d = R * (0.45 + 0.3 * hash(o + 70));
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a + 1.2);
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 0.13, R * 0.055, 0, 0, Math.PI * 2);
    ctx.fillStyle = tone([255, 170, 110], c, 0.55);
    ctx.fill();
    ctx.strokeStyle = tone([255, 220, 180], c, 0.4);
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }
  for (let g = 0; g < 26; g++) {
    const a = hash(g + 90) * Math.PI * 2 + t * 0.05;
    const d = R * 0.85 * Math.sqrt(hash(g + 91));
    ctx.fillStyle = tone([210, 255, 245], c, 0.45);
    ctx.fillRect(cx + Math.cos(a) * d, cy + Math.sin(a) * d, 1.4, 1.4);
  }
  ctx.restore();
  // Nucleus and nucleolus.
  const nx = cx + R * 0.12 + Math.sin(t * 0.4) * R * 0.04;
  const ny = cy - R * 0.05;
  blob(ctx, nx, ny, R * 0.36, t * 1.2, 7, 0.08);
  const ng = ctx.createRadialGradient(nx - R * 0.1, ny - R * 0.12, 0, nx, ny, R * 0.38);
  ng.addColorStop(0, tone([160, 120, 230], c, 0.95));
  ng.addColorStop(1, tone([70, 40, 140], c, 0.9));
  ctx.fillStyle = ng;
  ctx.fill();
  ctx.strokeStyle = tone([220, 200, 255], c, 0.6);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  glow(ctx, nx + R * 0.05, ny + R * 0.04, R * 0.18, [255, 200, 255], c, 0.6);
}

/** A translucent cell: tinted body, a bright rim on the lit side, a soft shadow rim on the other. */
function cellBody(ctx: Ctx, x: number, y: number, r: number, t: number, seed: number, c: number, a: number): void {
  blob(ctx, x, y, r, t, seed, 0.06, 48);
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r * 1.05);
  g.addColorStop(0, tone([200, 255, 245], c, 0.55 * a));
  g.addColorStop(0.55, tone([70, 210, 195], c, 0.35 * a));
  g.addColorStop(0.9, tone([40, 170, 165], c, 0.55 * a));
  g.addColorStop(1, tone([170, 255, 240], c, 0.8 * a));
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.strokeStyle = tone([210, 255, 250], c, 0.75 * a);
  ctx.stroke();
  // Specular highlight.
  ctx.beginPath();
  ctx.ellipse(x - r * 0.38, y - r * 0.45, r * 0.22, r * 0.1, -0.6, 0, Math.PI * 2);
  ctx.fillStyle = tone([255, 255, 255], c, 0.35 * a);
  ctx.fill();
}

// --- HUNT ------------------------------------------------------------------------------------------

/** HUNT: the open sea under a bright surface; a shoal turning together, a predator gliding past, kelp below. */
function hunt(ctx: Ctx, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  sky(ctx, b, c, [[0, [60, 170, 210]], [0.12, [20, 100, 160]], [0.5, [8, 44, 90]], [1, [2, 10, 26]]]);
  // The surface: a bright rippling band seen from below.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let l = 0; l < 3; l++) {
    ctx.beginPath();
    for (let x = 0; x <= b.w + 6; x += 6) {
      const y = b.y + b.h * 0.035 + l * 5 + Math.sin(x * 0.06 + t * 1.4 + l) * 3;
      if (x === 0) ctx.moveTo(b.x + x, y);
      else ctx.lineTo(b.x + x, y);
    }
    ctx.strokeStyle = tone([210, 245, 255], c, 0.35 - l * 0.1);
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
  rays(ctx, b, c, t, [190, 235, 255], 7, 0.13, 0.95, 11);
  drift(ctx, b, c, t, [200, 230, 255], 34, 0.4, 0.006, 300, 0.8);
  // The sea floor: a soft lighter bed of sand far below.
  const floor = ctx.createLinearGradient(0, b.y + b.h * 0.82, 0, b.y + b.h);
  floor.addColorStop(0, tone([20, 60, 80], c, 0));
  floor.addColorStop(1, tone([40, 90, 100], c, 0.55));
  ctx.fillStyle = floor;
  ctx.fillRect(b.x, b.y + b.h * 0.82, b.w, b.h * 0.18);
  // Kelp swaying at the foot.
  for (let k = 0; k < 9; k++) {
    const x0 = b.x + b.w * (k / 8) + (hash(k + 5) - 0.5) * 30;
    const height = b.h * (0.2 + 0.25 * hash(k + 6));
    const thick = 5 + 5 * hash(k + 7);
    ctx.beginPath();
    ctx.moveTo(x0 - 4, b.y + b.h);
    const steps = 12;
    for (let j = 0; j <= steps; j++) {
      const u = j / steps;
      const sway = Math.sin(t * 0.8 + k + u * 3) * 14 * u;
      ctx.lineTo(x0 + sway - thick * (1 - u * 0.7), b.y + b.h - height * u);
    }
    for (let j = steps; j >= 0; j--) {
      const u = j / steps;
      const sway = Math.sin(t * 0.8 + k + u * 3) * 14 * u;
      ctx.lineTo(x0 + sway + thick * (1 - u * 0.7) + 1, b.y + b.h - height * u);
    }
    const kg = ctx.createLinearGradient(0, b.y + b.h - height, 0, b.y + b.h);
    kg.addColorStop(0, tone([60, 130, 90], c, 0.75));
    kg.addColorStop(1, tone([8, 30, 30], c, 0.95));
    ctx.fillStyle = kg;
    ctx.fill();
  }
  // The shoal: many small fish turning around a moving centre.
  const sx = cx + Math.sin(t * 0.23) * b.w * 0.2;
  const sy = cy - s * 0.15 + Math.cos(t * 0.31) * s * 0.15;
  for (let f = 0; f < 34; f++) {
    const a = t * 0.6 + f * 0.37;
    const rad = s * (0.1 + 0.22 * hash(f + 200));
    const x = sx + Math.cos(a) * rad * 1.4;
    const y = sy + Math.sin(a * 1.1 + f) * rad * 0.6;
    const dir = Math.atan2(Math.cos(a * 1.1 + f) * 0.6 * 1.1, -Math.sin(a) * 1.4);
    fish(ctx, x, y, s * (0.03 + 0.012 * hash(f + 210)), dir, t * 6 + f, tone([200, 225, 240], c, 0.75));
  }
  // The predator, big and close, passing slowly.
  const px = b.x + ((t * 0.035) % 1.6 - 0.3) * b.w * 1.6;
  const py = cy + s * 0.35 + Math.sin(t * 0.5) * s * 0.05;
  ctx.save();
  ctx.shadowColor = tone([0, 0, 0], c, 0.6);
  ctx.shadowBlur = 20;
  fish(ctx, px, py, s * 0.32, 0.05 * Math.sin(t * 0.5), t * 2.4, tone([235, 150, 70], c, 0.97), tone([255, 210, 150], c, 0.9));
  ctx.restore();
}

/** A fish: tapered body, tail beating, a fin, an eye. `belly` lights its underside. */
function fish(ctx: Ctx, x: number, y: number, L: number, dir: number, beat: number, body: string, belly?: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(dir);
  if (Math.abs(((dir % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI) < Math.PI / 2) ctx.scale(1, -1);
  const tail = Math.sin(beat) * L * 0.14;
  ctx.beginPath();
  ctx.moveTo(L * 0.6, 0);
  ctx.bezierCurveTo(L * 0.4, -L * 0.3, -L * 0.2, -L * 0.24, -L * 0.42, -L * 0.03 + tail * 0.3);
  ctx.lineTo(-L * 0.72, -L * 0.26 + tail);
  ctx.quadraticCurveTo(-L * 0.6, tail * 0.5, -L * 0.72, L * 0.24 + tail);
  ctx.lineTo(-L * 0.42, L * 0.03 + tail * 0.3);
  ctx.bezierCurveTo(-L * 0.2, L * 0.22, L * 0.4, L * 0.26, L * 0.6, 0);
  ctx.fillStyle = body;
  ctx.fill();
  if (belly) {
    ctx.save();
    ctx.clip();
    ctx.fillStyle = belly;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(-L, L * 0.05, L * 2, L);
    ctx.restore();
    // Dorsal fin and eye.
    ctx.beginPath();
    ctx.moveTo(L * 0.15, -L * 0.2);
    ctx.quadraticCurveTo(-L * 0.05, -L * 0.48, -L * 0.18, -L * 0.2);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.fillStyle = 'rgba(10,10,20,0.9)';
    ctx.beginPath();
    ctx.arc(L * 0.38, -L * 0.05, L * 0.035, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// --- BREATHE ---------------------------------------------------------------------------------------

/** BREATHE: dawn over the first shore; mist on the hills, the sun on the water, a creature crawling out. */
function breathe(ctx: Ctx, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  sky(ctx, b, c, [[0, [22, 26, 70]], [0.35, [120, 70, 110]], [0.55, [240, 150, 110]], [0.62, [255, 205, 140]], [1, [30, 40, 60]]]);
  const horizon = b.y + b.h * 0.62;
  const sunY = horizon - b.h * 0.15 + Math.sin(t * 0.05) * 4;
  // The sun, with a wide bloom.
  glow(ctx, cx, sunY, s * 1.2, [255, 180, 120], c, 0.35);
  glow(ctx, cx, sunY, s * 0.35, [255, 235, 190], c, 0.8);
  ctx.fillStyle = tone([255, 245, 220], c, 1);
  ctx.beginPath();
  ctx.arc(cx, sunY, s * 0.07, 0, Math.PI * 2);
  ctx.fill();
  // Thin clouds catching the light.
  for (let k = 0; k < 5; k++) {
    const y = b.y + b.h * (0.18 + 0.07 * k);
    const x = b.x + ((hash(k + 20) * b.w + t * (4 + k * 2)) % (b.w * 1.6)) - b.w * 0.3;
    ctx.beginPath();
    ctx.ellipse(x, y, b.w * (0.3 + 0.2 * hash(k)), 3 + 3 * hash(k + 1), 0, 0, Math.PI * 2);
    ctx.fillStyle = tone([255, 190, 170], c, 0.22);
    ctx.fill();
  }
  // Hills, far to near, each darker and clearer (air between them).
  const hills: [number, Rgb, number][] = [[0.0, [150, 100, 120], 0.06], [0.03, [90, 60, 90], 0.08], [0.06, [40, 34, 56], 0.1]];
  for (const [k, [lift, col, amp]] of hills.entries()) {
    ctx.beginPath();
    ctx.moveTo(b.x, horizon);
    for (let x = 0; x <= b.w + 8; x += 8) {
      const u = x / b.w;
      const y = horizon - b.h * (lift + amp * (0.5 + 0.5 * Math.sin(u * 4 + k * 2.1)) * (0.6 + 0.4 * Math.sin(u * 11 + k)));
      ctx.lineTo(b.x + x, y);
    }
    ctx.lineTo(b.x + b.w, horizon);
    ctx.closePath();
    ctx.fillStyle = tone(col, c, 1);
    ctx.fill();
  }
  // Mist along the hills.
  const mist = ctx.createLinearGradient(0, horizon - b.h * 0.06, 0, horizon);
  mist.addColorStop(0, tone([255, 200, 170], c, 0));
  mist.addColorStop(1, tone([255, 200, 170], c, 0.35));
  ctx.fillStyle = mist;
  ctx.fillRect(b.x, horizon - b.h * 0.06, b.w, b.h * 0.06);
  // The sea, with the sun's path glittering on it.
  const sea = ctx.createLinearGradient(0, horizon, 0, b.y + b.h);
  sea.addColorStop(0, tone([200, 140, 120], c));
  sea.addColorStop(0.3, tone([60, 70, 100], c));
  sea.addColorStop(1, tone([12, 20, 40], c));
  ctx.fillStyle = sea;
  ctx.fillRect(b.x, horizon, b.w, b.h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let g = 0; g < 60; g++) {
    const u = hash(g + 400);
    const y = horizon + 3 + u * u * b.h * 0.35;
    const spread = 6 + u * b.w * 0.25;
    const x = cx + (hash(g + 401) - 0.5) * spread * 2;
    const tw = Math.max(0, Math.sin(t * 3 + g * 1.7));
    ctx.fillStyle = tone([255, 230, 180], c, 0.8 * tw * (1 - u));
    ctx.fillRect(x, y, 2 + 6 * (1 - u), 1.2);
  }
  ctx.restore();
  // The near shore: a dark wedge with first plants, and the creature leaving the water.
  const shoreY = b.y + b.h * 0.8;
  ctx.beginPath();
  ctx.moveTo(b.x, shoreY - b.h * 0.02);
  ctx.quadraticCurveTo(b.x + b.w * 0.5, shoreY - b.h * 0.05, b.x + b.w, shoreY + b.h * 0.02);
  ctx.lineTo(b.x + b.w, b.y + b.h);
  ctx.lineTo(b.x, b.y + b.h);
  ctx.fillStyle = tone([14, 16, 24], c, 1);
  ctx.fill();
  for (let p = 0; p < 6; p++) {
    const x = b.x + b.w * (0.08 + 0.16 * p) + hash(p + 500) * 10;
    const y = shoreY - b.h * 0.02 + p * 1.5;
    fern(ctx, x, y, s * (0.12 + 0.08 * hash(p + 501)), t + p, c);
  }
  const crawl = (t * 0.02) % 1;
  const ax = b.x + b.w * (0.3 + 0.25 * crawl);
  const ay = shoreY - b.h * 0.035;
  ctx.save();
  ctx.translate(ax, ay);
  const L = s * 0.09;
  ctx.fillStyle = tone([8, 10, 14], c, 1);
  ctx.beginPath();
  ctx.ellipse(0, 0, L, L * 0.28, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-L * 0.9, 0);
  ctx.quadraticCurveTo(-L * 1.6, L * 0.1, -L * 2, -L * 0.05);
  ctx.lineTo(-L * 0.9, L * 0.15);
  ctx.fill();
  const step = Math.sin(t * 4) * L * 0.15;
  ctx.fillRect(L * 0.4 + step, 0, L * 0.12, L * 0.4);
  ctx.fillRect(-L * 0.5 - step, 0, L * 0.12, L * 0.4);
  ctx.restore();
  drift(ctx, b, c, t, [255, 230, 190], 22, 0.45, -0.008, 600, 0.8);
}

/** A curling fern frond. */
function fern(ctx: Ctx, x: number, y: number, h: number, t: number, c: number): void {
  ctx.strokeStyle = tone([20, 34, 26], c, 1);
  ctx.lineWidth = 1.4;
  const sway = Math.sin(t * 0.7) * 0.08;
  ctx.beginPath();
  let px = x;
  let py = y;
  ctx.moveTo(px, py);
  for (let j = 1; j <= 10; j++) {
    const a = -Math.PI / 2 + sway + j * 0.09;
    px += Math.cos(a) * h * 0.1;
    py += Math.sin(a) * h * 0.1;
    ctx.lineTo(px, py);
    const leaf = h * 0.18 * (1 - j / 11);
    ctx.moveTo(px, py);
    ctx.lineTo(px - leaf, py + leaf * 0.3);
    ctx.moveTo(px, py);
    ctx.lineTo(px + leaf, py + leaf * 0.2);
    ctx.moveTo(px, py);
  }
  ctx.stroke();
}

// --- CIVILIZATION ----------------------------------------------------------------------------------

/** CIVILIZATION: dusk over a city by a river; towers and lit windows, searchlights, a rocket on its tower. */
function civilization(ctx: Ctx, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  sky(ctx, b, c, [[0, [6, 8, 26]], [0.45, [40, 30, 70]], [0.62, [190, 90, 70]], [0.7, [255, 160, 90]], [1, [14, 10, 18]]]);
  for (let m = 0; m < 50; m++) {
    const tw = 0.5 + 0.5 * Math.sin(t * (1 + hash(m)) + m);
    ctx.fillStyle = tone([230, 230, 255], c, (0.15 + 0.6 * hash(m + 60)) * tw * 0.8);
    ctx.fillRect(b.x + hash(m + 70) * b.w, b.y + hash(m + 80) * b.h * 0.42, 1.2, 1.2);
  }
  // The moon.
  const mx = b.x + b.w * 0.72;
  const my = b.y + b.h * 0.14;
  glow(ctx, mx, my, s * 0.25, [200, 210, 255], c, 0.25);
  ctx.fillStyle = tone([235, 235, 250], c, 0.95);
  ctx.beginPath();
  ctx.arc(mx, my, s * 0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = tone([10, 10, 28], c, 0.9);
  ctx.beginPath();
  ctx.arc(mx + s * 0.018, my - s * 0.01, s * 0.036, 0, Math.PI * 2);
  ctx.fill();
  const ground = b.y + b.h * 0.7;
  // Searchlights sweeping.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let l = 0; l < 2; l++) {
    const bx = b.x + b.w * (0.25 + 0.5 * l);
    const a = -Math.PI / 2 + Math.sin(t * 0.35 + l * 2) * 0.45;
    const len = b.h * 0.6;
    const g = ctx.createLinearGradient(bx, ground, bx + Math.cos(a) * len, ground + Math.sin(a) * len);
    g.addColorStop(0, tone([255, 230, 190], c, 0.18));
    g.addColorStop(1, tone([255, 230, 190], c, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(bx, ground);
    ctx.lineTo(bx + Math.cos(a - 0.05) * len, ground + Math.sin(a - 0.05) * len);
    ctx.lineTo(bx + Math.cos(a + 0.05) * len, ground + Math.sin(a + 0.05) * len);
    ctx.fill();
  }
  ctx.restore();
  // Skylines, far (hazy) to near (dark, lit windows).
  const layers: [Rgb, number, number, number][] = [[[70, 50, 80], 0.2, 0.06, 1], [[30, 24, 44], 0.28, 0.035, 2], [[10, 9, 16], 0.38, 0.022, 3]];
  for (const [col, tall, width, seed] of layers) {
    let x = b.x - 10;
    let n = 0;
    while (x < b.x + b.w + 10) {
      const bw = b.h * width * (0.7 + 0.8 * hash(n + seed * 50));
      const bh = b.h * tall * (0.25 + 0.75 * hash(n + seed * 50 + 1)) * (seed === 3 ? 0.7 : 1);
      const top = ground - bh;
      ctx.fillStyle = tone(col, c, 1);
      ctx.fillRect(x, top, bw + 1, bh + 1);
      if (seed === 3 && hash(n + 7) > 0.55) {
        // A spire.
        ctx.fillRect(x + bw / 2 - 1, top - bh * 0.2, 2, bh * 0.2);
      }
      if (seed >= 2) {
        // Lit windows.
        for (let wy = top + 4; wy < ground - 3; wy += 5) {
          for (let wx = x + 2; wx < x + bw - 2; wx += 4) {
            const h = hash(wx * 0.13 + wy * 0.71 + seed);
            if (h < (seed === 3 ? 0.62 : 0.8)) continue;
            const on = Math.sin(t * 0.3 + h * 50) > -0.6 ? 1 : 0.2;
            ctx.fillStyle = tone(h > 0.92 ? [180, 220, 255] : [255, 200, 120], c, (seed === 3 ? 0.85 : 0.45) * on);
            ctx.fillRect(wx, wy, 1.6, 2);
          }
        }
      }
      x += bw + 2;
      n++;
    }
  }
  // The rocket on its tower, a beacon blinking, a breath of steam.
  const rx = b.x + b.w * 0.78;
  const ry = ground;
  const rh = s * 0.32;
  ctx.strokeStyle = tone([40, 36, 50], c, 1);
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let j = 0; j <= 8; j++) {
    ctx.moveTo(rx + s * 0.04, ry - (rh * j) / 8);
    ctx.lineTo(rx + s * 0.07, ry - (rh * (j + 1)) / 8);
  }
  ctx.moveTo(rx + s * 0.04, ry);
  ctx.lineTo(rx + s * 0.04, ry - rh * 1.05);
  ctx.moveTo(rx + s * 0.07, ry);
  ctx.lineTo(rx + s * 0.07, ry - rh * 1.05);
  ctx.stroke();
  const rg = ctx.createLinearGradient(rx - s * 0.03, 0, rx + s * 0.03, 0);
  rg.addColorStop(0, tone([140, 140, 160], c));
  rg.addColorStop(0.4, tone([245, 245, 250], c));
  rg.addColorStop(1, tone([120, 120, 140], c));
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(rx, ry - rh);
  ctx.quadraticCurveTo(rx + s * 0.03, ry - rh * 0.75, rx + s * 0.025, ry - rh * 0.05);
  ctx.lineTo(rx - s * 0.025, ry - rh * 0.05);
  ctx.quadraticCurveTo(rx - s * 0.03, ry - rh * 0.75, rx, ry - rh);
  ctx.fill();
  const blink = Math.sin(t * 3) > 0.7 ? 1 : 0.15;
  glow(ctx, rx + s * 0.07, ry - rh * 1.06, s * 0.05, [255, 70, 60], c, 0.8 * blink);
  for (let p = 0; p < 6; p++) {
    const u = ((t * 0.15 + p / 6) % 1);
    glow(ctx, rx - s * 0.02 + u * s * 0.15, ry - u * s * 0.12, s * (0.03 + 0.06 * u), [220, 210, 220], c, 0.25 * (1 - u));
  }
  // The river, mirroring the lights.
  const river = ctx.createLinearGradient(0, ground, 0, b.y + b.h);
  river.addColorStop(0, tone([50, 30, 50], c));
  river.addColorStop(0.4, tone([14, 16, 34], c));
  river.addColorStop(1, tone([4, 5, 12], c));
  ctx.fillStyle = river;
  ctx.fillRect(b.x, ground, b.w, b.h);
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let r = 0; r < 90; r++) {
    const x = b.x + hash(r + 800) * b.w;
    const y = ground + 2 + hash(r + 801) * hash(r + 804) * b.h * 0.28;
    const wv = Math.sin(t * 2 + r) * 3;
    const fade = 1 - (y - ground) / (b.h * 0.3);
    ctx.fillStyle = tone(hash(r + 802) > 0.8 ? [180, 220, 255] : [255, 190, 110], c, 0.6 * fade * (0.6 + 0.4 * Math.sin(t * 3 + r)));
    ctx.fillRect(x + wv, y, 3 + 10 * hash(r + 803), 1.2);
  }
  ctx.restore();
}

// --- EXPANSION -------------------------------------------------------------------------------------

/** EXPANSION: deep space; nebulae, a dense field of stars, a ringed world below, a probe climbing away. */
function expansion(ctx: Ctx, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  sky(ctx, b, c, [[0, [6, 4, 20]], [1, [2, 2, 8]]]);
  // Nebulae: big soft clouds of colour, added together, slowly turning.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const clouds: [number, number, number, Rgb][] = [[0.3, 0.25, 0.6, [120, 40, 160]], [0.75, 0.38, 0.5, [40, 90, 200]], [0.45, 0.5, 0.45, [200, 60, 140]], [0.6, 0.15, 0.35, [60, 180, 200]]];
  for (const [k, [ux, uy, ur, col]] of clouds.entries()) {
    const x = b.x + b.w * ux + Math.sin(t * 0.03 + k) * 12;
    const y = b.y + b.h * uy + Math.cos(t * 0.025 + k) * 10;
    glow(ctx, x, y, b.h * ur * 0.55, col, c, 0.28);
  }
  // A dusty band (a galaxy's arm) across the picture.
  ctx.translate(cx, b.y + b.h * 0.33);
  ctx.rotate(-0.5);
  const band = ctx.createLinearGradient(0, -b.h * 0.06, 0, b.h * 0.06);
  band.addColorStop(0, tone([200, 180, 255], c, 0));
  band.addColorStop(0.5, tone([220, 200, 255], c, 0.12));
  band.addColorStop(1, tone([200, 180, 255], c, 0));
  ctx.fillStyle = band;
  ctx.fillRect(-b.h, -b.h * 0.06, b.h * 2, b.h * 0.12);
  ctx.restore();
  // Stars, some with cross flares.
  for (let m = 0; m < 120; m++) {
    const tw = 0.6 + 0.4 * Math.sin(t * (0.8 + hash(m)) + m);
    const x = b.x + hash(m + 100) * b.w;
    const y = b.y + hash(m + 110) * b.h * 0.8;
    const big = hash(m + 120);
    const col: Rgb = big > 0.85 ? [255, 220, 200] : big > 0.6 ? [200, 220, 255] : [240, 240, 255];
    ctx.fillStyle = tone(col, c, (0.25 + 0.7 * hash(m + 90)) * tw);
    const r = big > 0.97 ? 1.8 : big > 0.8 ? 1.2 : 0.8;
    ctx.fillRect(x - r / 2, y - r / 2, r, r);
    if (big > 0.97) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = tone(col, c, 0.5 * tw);
      ctx.fillRect(x - 8, y - 0.4, 16, 0.8);
      ctx.fillRect(x - 0.4, y - 8, 0.8, 16);
      ctx.restore();
      glow(ctx, x, y, 10, col, c, 0.4 * tw);
    }
  }
  // The world below: a great curve with an atmosphere and its night side.
  const R = b.w * 1.3 + s;
  const py = b.y + b.h * 0.8 + R;
  const pg = ctx.createRadialGradient(cx - R * 0.2, py - R, R * 0.2, cx, py, R);
  pg.addColorStop(0, tone([90, 140, 200], c));
  pg.addColorStop(0.6, tone([30, 50, 100], c));
  pg.addColorStop(1, tone([6, 10, 24], c));
  ctx.fillStyle = pg;
  ctx.beginPath();
  ctx.arc(cx, py, R, 0, Math.PI * 2);
  ctx.fill();
  // Cloud bands on its face.
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, py, R, 0, Math.PI * 2);
  ctx.clip();
  for (let k = 0; k < 14; k++) {
    const x = b.x + b.w * hash(k + 9) + Math.sin(t * 0.02 + k) * 20;
    const y = py - R + b.h * (0.01 + 0.18 * hash(k + 10));
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(4, 1);
    glow(ctx, 0, 0, b.w * (0.05 + 0.06 * hash(k + 11)), [230, 240, 255], c, 0.16);
    ctx.restore();
  }
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.arc(cx, py, R + 3, Math.PI * 1.1, Math.PI * 1.9);
  ctx.strokeStyle = tone([120, 200, 255], c, 0.55);
  ctx.lineWidth = 3;
  ctx.shadowColor = tone([120, 200, 255], c, 0.9);
  ctx.shadowBlur = 18;
  ctx.stroke();
  ctx.restore();
  // The probe, climbing on a long bright trail.
  const u = (t * 0.04) % 1;
  const sx = cx - b.w * 0.25 + u * b.w * 0.5;
  const sy = b.y + b.h * 0.78 - u * b.h * 0.6;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const trail = ctx.createLinearGradient(sx, sy, sx - b.w * 0.25, sy + b.h * 0.3);
  trail.addColorStop(0, tone([255, 230, 180], c, 0.7));
  trail.addColorStop(1, tone([255, 230, 180], c, 0));
  ctx.strokeStyle = trail;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.lineTo(sx - b.w * 0.25, sy + b.h * 0.3);
  ctx.stroke();
  ctx.restore();
  glow(ctx, sx, sy, s * 0.1, [255, 220, 160], c, 0.8);
  ctx.fillStyle = tone([255, 252, 240], c, 1);
  ctx.beginPath();
  ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
  ctx.fill();
}

// --- ALONE -----------------------------------------------------------------------------------------

/** ALONE: white paper, a pen line looping slowly down the page, soft coloured shapes left where it turned. */
function alone(ctx: Ctx, b: Box, cx: number, cy: number, s: number, t: number, c: number): void {
  const paper = ctx.createRadialGradient(cx, cy, 0, cx, cy, b.h * 0.8);
  paper.addColorStop(0, tone([246, 244, 238], c));
  paper.addColorStop(1, tone([212, 208, 198], c));
  ctx.fillStyle = paper;
  ctx.fillRect(b.x, b.y, b.w, b.h);
  // Paper fibre: faint specks.
  for (let m = 0; m < 70; m++) {
    ctx.fillStyle = tone([120, 110, 100], c, 0.05 + 0.06 * hash(m + 900));
    ctx.fillRect(b.x + hash(m + 901) * b.w, b.y + hash(m + 902) * b.h, 1, 1 + 2 * hash(m + 903));
  }
  // The pen's path: a long loop, drawn on as time passes, then fading from its start.
  const path = (u: number): [number, number] => [cx + Math.sin(u * 9.4 + 0.5) * b.w * 0.3 + Math.sin(u * 23) * b.w * 0.04, b.y + b.h * (0.12 + 0.76 * u) + Math.cos(u * 9.4) * b.h * 0.04];
  const head = ((t * 0.035) % 1.25);
  const cols: Rgb[] = [[235, 110, 120], [100, 160, 235], [245, 190, 70], [110, 200, 150], [180, 130, 225]];
  // Shapes left along it, soft-edged like ink in wet paper (two offset passes).
  for (let n = 0; n < 11; n++) {
    const u = (n + 0.5) / 11;
    if (u > head) continue;
    const [x, y] = path(u);
    const age = Math.min(1, (head - u) * 4);
    const r = s * (0.05 + 0.05 * hash(n + 5)) * (0.4 + 0.6 * age);
    const col = cols[n % cols.length]!;
    for (let pass = 0; pass < 2; pass++) {
      ctx.save();
      ctx.translate(x + pass * 2, y + pass * 1.5);
      ctx.rotate(hash(n + 30) * 6 + t * 0.05);
      ctx.fillStyle = tone(col, c, pass ? 0.35 : 0.5);
      ctx.beginPath();
      const kind = n % 3;
      if (kind === 0) ctx.rect(-r, -r, r * 2, r * 2);
      else if (kind === 1) {
        ctx.moveTo(0, -r * 1.2);
        ctx.lineTo(r * 1.05, r * 0.7);
        ctx.lineTo(-r * 1.05, r * 0.7);
        ctx.closePath();
      } else ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  // The line itself, ink, a little rough.
  ctx.strokeStyle = tone([30, 28, 26], c, 0.85);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const end = Math.min(1, head);
  ctx.beginPath();
  for (let j = 0; j <= 160; j++) {
    const u = (j / 160) * end;
    const [x, y] = path(u);
    const jx = (hash(j + 950) - 0.5) * 0.8;
    if (j === 0) ctx.moveTo(x + jx, y);
    else ctx.lineTo(x + jx, y);
  }
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // The nib.
  if (head < 1) {
    const [x, y] = path(end);
    ctx.fillStyle = tone([20, 18, 16], c, 1);
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // A soft shadow at the edges, like a page under a lamp.
  const v = ctx.createRadialGradient(cx, cy, b.h * 0.2, cx, cy, b.h * 0.75);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, tone([60, 50, 40], c, 0.22));
  ctx.fillStyle = v;
  ctx.fillRect(b.x, b.y, b.w, b.h);
}
