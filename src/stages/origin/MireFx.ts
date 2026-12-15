/**
 * The Mire's look (boss polish, 2026-12-10): its toxic ring, thrown globs, spills, bubbles and the droplets
 * they throw off. Drawing only, in screen pixels (the caller converts from the world); no rules here.
 * All colours and timings are proposals.
 */
import type { Rgb } from '../../core/painting/Palette.js';

const TAU = Math.PI * 2;

/** A cheap repeatable 0..1 from a number. */
export function hash01(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** A soft, wobbling, organic closed outline (smoothed through mid-points), ready to fill or stroke. */
export function blobPath(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number, t: number, wob = 0.12, n = 24): void {
  const px: number[] = [];
  const py: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const k = 1 + wob * (0.5 * Math.sin(a * 3 + seed + t * 0.9) + 0.3 * Math.sin(a * 5 - seed * 1.7 + t * 1.3) + 0.2 * Math.sin(a * 8 + seed * 3.1 - t * 0.7));
    px.push(x + Math.cos(a) * r * k);
    py.push(y + Math.sin(a) * r * k);
  }
  ctx.beginPath();
  ctx.moveTo((px[n - 1]! + px[0]!) / 2, (py[n - 1]! + py[0]!) / 2);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    ctx.quadraticCurveTo(px[i]!, py[i]!, (px[i]! + px[j]!) / 2, (py[i]! + py[j]!) / 2);
  }
  ctx.closePath();
}

const rgba = (c: Rgb, a: number): string => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${Math.max(0, Math.min(1, a))})`;

/** The ring's palette: lit sludge at the rim, deep sludge further out, the drowned world past it. */
const LIT: Rgb = [128, 172, 34];
const MID: Rgb = [78, 114, 18];
const DEEP: Rgb = [40, 60, 9];
const DROWNED: Rgb = [20, 31, 5];
const GLOW: Rgb = [196, 244, 96];

/** Is a point (with a margin) on the screen? */
const onScreen = (x: number, y: number, m: number, w: number, h: number): boolean => x > -m && y > -m && x < w + m && y < h + m;

/**
 * The toxic ring round the Mire (screen pixels): the drowned world past it, a band of churning sludge
 * oozing tongues in over its rim, a living membrane at the rim that glows brighter as you near it, and a
 * faint green haze just inside, so you see it coming.
 */
export function drawToxicRing(ctx: CanvasRenderingContext2D, x: number, y: number, inner: number, outer: number, t: number, on: number, near: number, scale: number, w: number, h: number): void {
  ctx.save();
  // The drowned world.
  ctx.fillStyle = rgba(DROWNED, 0.9 * on);
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.arc(x, y, outer, 0, TAU, true);
  ctx.fill('evenodd');
  // The band, deepening outward.
  const band = ctx.createRadialGradient(x, y, inner, x, y, outer);
  band.addColorStop(0, rgba(LIT, 0.72 * on));
  band.addColorStop(0.1, rgba(MID, 0.84 * on));
  band.addColorStop(0.55, rgba(DEEP, 0.9 * on));
  band.addColorStop(1, rgba(DROWNED, 0.9 * on));
  ctx.fillStyle = band;
  ctx.beginPath();
  ctx.arc(x, y, outer, 0, TAU);
  ctx.arc(x, y, inner, 0, TAU, true);
  ctx.fill();
  // A green haze just inside the rim: a warning that brightens as you near it.
  const haze = ctx.createRadialGradient(x, y, inner * 0.88, x, y, inner);
  haze.addColorStop(0, rgba(GLOW, 0));
  haze.addColorStop(1, rgba(GLOW, (0.1 + 0.18 * near) * on));
  ctx.fillStyle = haze;
  ctx.beginPath();
  ctx.arc(x, y, inner, 0, TAU);
  ctx.arc(x, y, inner * 0.88, 0, TAU, true);
  ctx.fill();

  // Churning sludge: mottled lumps in rows round the band, slowly oozing round, light and dark.
  for (let row = 0; row < 4; row++) {
    const rr = inner + (outer - inner) * (0.08 + 0.24 * row) + (row === 0 ? 0 : 0);
    const n = Math.min(500, Math.ceil((TAU * rr) / (64 * scale)));
    const turn = t * 0.012 * (row % 2 ? 1 : -1) + row * 0.37;
    for (let i = 0; i < n; i++) {
      const hsh = hash01(i * 13.7 + row * 101);
      const a = (i / n) * TAU + turn + hsh * 0.03;
      const d = rr + (hsh - 0.5) * 40 * scale;
      const px = x + Math.cos(a) * d;
      const py = y + Math.sin(a) * d;
      const r = (22 + 20 * hsh) * scale;
      if (!onScreen(px, py, r * 1.5, w, h)) continue;
      const light = hsh > 0.55;
      ctx.fillStyle = light ? rgba(LIT, (0.16 - 0.03 * row) * on) : rgba(DROWNED, 0.22 * on);
      blobPath(ctx, px, py, r, hsh * 40, t * 0.6, 0.22, 14);
      ctx.fill();
    }
  }
  // Bubbles rising through the band and popping.
  const nb = Math.min(600, Math.ceil((TAU * inner) / (36 * scale)));
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  for (let i = 0; i < nb; i++) {
    const hsh = hash01(i * 7.3 + 5);
    const a = (i / nb) * TAU + hsh * 0.02;
    const d = inner + (outer - inner) * (0.04 + 0.9 * hash01(i * 3.1 + 9) ** 1.6);
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    if (!onScreen(px, py, 30 * scale, w, h)) continue;
    const p = (t * (0.25 + 0.35 * hsh) + hsh * 7) % 1;
    if (p < 0.82) {
      const r = (2 + 9 * p * (0.5 + hsh)) * scale;
      ctx.strokeStyle = rgba(GLOW, 0.55 * on * (0.4 + p));
      ctx.fillStyle = rgba(LIT, 0.25 * on);
      ctx.beginPath();
      ctx.arc(px, py, r, 0, TAU);
      ctx.fill();
      ctx.stroke();
    } else {
      // The pop: a quick ring.
      const q = (p - 0.82) / 0.18;
      ctx.strokeStyle = rgba(GLOW, 0.5 * (1 - q) * on);
      ctx.beginPath();
      ctx.arc(px, py, (6 + 16 * q) * (0.5 + hsh) * scale, 0, TAU);
      ctx.stroke();
    }
  }
  // Sludge oozing in over the rim: tongues that reach and draw back.
  const nt = Math.min(500, Math.ceil((TAU * inner) / (46 * scale)));
  ctx.lineCap = 'round';
  for (let i = 0; i < nt; i++) {
    const hsh = hash01(i * 5.9 + 2);
    const a = (i / nt) * TAU + hsh * 0.04;
    const ex = x + Math.cos(a) * inner;
    const ey = y + Math.sin(a) * inner;
    if (!onScreen(ex, ey, 60 * scale, w, h)) continue;
    const reach = (8 + 30 * hsh) * scale * (0.55 + 0.45 * Math.sin(t * (0.5 + hsh) + hsh * 20));
    const tx = x + Math.cos(a) * (inner - reach);
    const ty = y + Math.sin(a) * (inner - reach);
    ctx.strokeStyle = rgba(MID, 0.9 * on);
    ctx.lineWidth = (5 + 7 * hsh) * scale;
    ctx.beginPath();
    ctx.moveTo(ex + Math.cos(a) * 6 * scale, ey + Math.sin(a) * 6 * scale);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.fillStyle = rgba(LIT, 0.9 * on);
    ctx.beginPath();
    ctx.arc(tx, ty, (3 + 4 * hsh) * scale, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba([230, 255, 170], 0.5 * on);
    ctx.beginPath();
    ctx.arc(tx - 1.2 * scale, ty - 1.2 * scale, (1 + 1.2 * hsh) * scale, 0, TAU);
    ctx.fill();
  }
  // The rim: a living membrane, only the part on screen.
  const rim = new Path2D();
  const segs = Math.min(2400, Math.max(360, Math.ceil((TAU * inner) / (6 * scale))));
  let pen = false;
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * TAU;
    const rr = inner * (1 + 0.0035 * Math.sin(a * 23 + t * 0.9) + 0.0025 * Math.sin(a * 41 - t * 1.4));
    const px = x + Math.cos(a) * rr;
    const py = y + Math.sin(a) * rr;
    if (!onScreen(px, py, 40 * scale, w, h)) {
      pen = false;
      continue;
    }
    if (pen) rim.lineTo(px, py);
    else rim.moveTo(px, py);
    pen = true;
  }
  const throb = 0.5 + 0.5 * Math.sin(t * 2.6);
  ctx.lineCap = 'butt';
  ctx.strokeStyle = rgba(GLOW, (0.09 + 0.16 * near + 0.05 * throb) * on);
  ctx.lineWidth = (18 + 10 * near) * scale;
  ctx.stroke(rim);
  ctx.strokeStyle = rgba([14, 22, 3], 0.55 * on);
  ctx.lineWidth = 7 * scale;
  ctx.stroke(rim);
  ctx.strokeStyle = rgba([222, 255, 140], (0.6 + 0.15 * throb + 0.25 * near) * on);
  ctx.lineWidth = Math.max(1.5, 2.6 * scale);
  ctx.stroke(rim);
  // A shimmer running round it.
  ctx.setLineDash([26 * scale, 90 * scale]);
  ctx.lineDashOffset = -t * 60 * scale;
  ctx.strokeStyle = `rgba(255, 255, 235, ${0.35 * on})`;
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  ctx.stroke(rim);
  ctx.setLineDash([]);
  ctx.restore();
}

/** The dark, soaked ground under one of the Mire's bodies, so it sits in its own swamp. */
export function drawMireStain(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, seed: number): void {
  const g = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 1.9);
  g.addColorStop(0, rgba(DEEP, 0.55));
  g.addColorStop(0.6, rgba(DEEP, 0.3));
  g.addColorStop(1, rgba(DEEP, 0));
  ctx.fillStyle = g;
  blobPath(ctx, x, y, r * 1.9, seed, t * 0.4, 0.1, 32);
  ctx.fill();
  // Ooze rings spreading out from it.
  for (let k = 0; k < 2; k++) {
    const p = (t * 0.18 + k * 0.5) % 1;
    ctx.strokeStyle = rgba(GLOW, 0.16 * (1 - p));
    ctx.lineWidth = Math.max(1, r * 0.03 * (1 - p));
    blobPath(ctx, x, y, r * (1.05 + 0.9 * p), seed + k, t * 0.4, 0.08, 32);
    ctx.stroke();
  }
}

/**
 * Where a thrown glob will land (ground): its shadow gathering and sharpening as it comes down, and a thin
 * target mark turning. `u` is how far it has fallen (0..1).
 */
export function drawGlobShadow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, u: number, seed: number, t: number, scale: number): void {
  ctx.fillStyle = `rgba(10, 16, 2, ${0.08 + 0.32 * u * u})`;
  blobPath(ctx, x, y, r * (1.5 - 0.55 * u), seed, t, 0.1, 16);
  ctx.fill();
  ctx.strokeStyle = rgba(GLOW, 0.12 + 0.4 * u);
  ctx.lineWidth = Math.max(1, 1.3 * scale);
  const rr = r * (1.25 - 0.25 * u);
  const spin = t * 1.5 + seed;
  for (let k = 0; k < 3; k++) {
    const a = spin + (k / 3) * TAU;
    ctx.beginPath();
    ctx.arc(x, y, rr, a, a + 1.3);
    ctx.stroke();
  }
}

/** A glob of toxin in the air: glossy, wobbling, lit from the top left, with a hard specular glint. */
export function drawGlob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number, t: number, scale: number): void {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.35, r * 0.08, x, y, r * 1.1);
  g.addColorStop(0, 'rgba(232, 255, 160, 0.97)');
  g.addColorStop(0.45, 'rgba(152, 208, 52, 0.96)');
  g.addColorStop(1, 'rgba(62, 98, 12, 0.96)');
  ctx.fillStyle = g;
  blobPath(ctx, x, y, r, seed, t * 5, 0.13, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(30, 48, 6, 0.8)';
  ctx.lineWidth = Math.max(1, 1.4 * scale);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.36, y - r * 0.4, r * 0.22, r * 0.13, -0.6, 0, TAU);
  ctx.fill();
}

/**
 * A spill of toxin on the ground (`age` s old, `life` s in all): it splats out wide, settles, bubbles and
 * glistens, then dries darker and shrinks away. Overlapping spills read as one puddle.
 */
export function drawSpill(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number, t: number, age: number, life: number, scale: number): void {
  const s = Math.min(1, age / 0.35);
  const grow = 1 + 0.25 * Math.sin(Math.PI * s) * (1 - s) - 0.0; // a quick overshoot as it splats out
  const dry = Math.max(0, Math.min(1, (life - age) / 2.5));
  const rr = r * (0.3 + 0.7 * s) * grow * (0.7 + 0.3 * dry);
  const a = dry * Math.min(1, age / 0.08);
  if (a <= 0.01) return;
  // The soaked edge.
  ctx.fillStyle = rgba([30, 46, 6], 0.5 * a);
  blobPath(ctx, x, y, rr * 1.14, seed, t * 0.25, 0.2, 18);
  ctx.fill();
  // The pool.
  const g = ctx.createRadialGradient(x - rr * 0.25, y - rr * 0.25, rr * 0.08, x, y, rr);
  g.addColorStop(0, rgba(mixRgb([196, 240, 98], [96, 120, 30], 1 - dry), 0.8 * a));
  g.addColorStop(0.55, rgba(mixRgb([128, 180, 36], [70, 92, 20], 1 - dry), 0.75 * a));
  g.addColorStop(1, rgba([82, 122, 18], 0.8 * a));
  ctx.fillStyle = g;
  blobPath(ctx, x, y, rr, seed, t * 0.25, 0.17, 18);
  ctx.fill();
  // A glistening edge highlight.
  ctx.strokeStyle = `rgba(240, 255, 200, ${0.4 * a * dry})`;
  ctx.lineWidth = Math.max(1, 1.8 * scale);
  ctx.beginPath();
  ctx.arc(x - rr * 0.18, y - rr * 0.18, rr * 0.58, Math.PI * 1.05, Math.PI * 1.45);
  ctx.stroke();
  // It bubbles while fresh.
  ctx.lineWidth = Math.max(1, 1.1 * scale);
  for (let i = 0; i < 2; i++) {
    const p = (t * (0.6 + 0.3 * i) + hash01(seed + i)) % 1;
    const ang = seed * 3 + i * 2.4;
    ctx.strokeStyle = `rgba(225, 252, 150, ${0.65 * (1 - p) * a * dry})`;
    ctx.beginPath();
    ctx.arc(x + Math.cos(ang) * rr * 0.45, y + Math.sin(ang) * rr * 0.45, rr * (0.06 + 0.12 * p), 0, TAU);
    ctx.stroke();
  }
}

/**
 * A toxic bubble: a thin, oily skin with a rainbow sheen and a glint, murky toxin swirling inside, a fizz
 * of tiny bubbles trailing behind. Pale and wobbly while it forms (`live` 0), bright once it hurts (1).
 */
export function drawToxicBubble(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number, t: number, live: number, dirX: number, dirY: number, scale: number): void {
  // The fizz behind it.
  ctx.lineWidth = Math.max(1, scale);
  for (let k = 1; k <= 6; k++) {
    const d = r * (0.95 + k * 0.38);
    const side = Math.sin(t * 6 + k * 1.7 + seed) * r * 0.25;
    const bx = x - dirX * d - dirY * side;
    const by = y - dirY * d + dirX * side;
    ctx.strokeStyle = rgba(GLOW, 0.5 * (1 - k / 7));
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(1, r * 0.09 * (1 - k / 8)), 0, TAU);
    ctx.stroke();
  }
  const wob = 0.03 + 0.05 * (1 - live);
  const g = ctx.createRadialGradient(x, y, r * 0.15, x, y, r);
  g.addColorStop(0, 'rgba(150, 210, 60, 0.04)');
  g.addColorStop(0.72, `rgba(130, 190, 45, ${0.1 + 0.12 * live})`);
  g.addColorStop(1, `rgba(190, 242, 96, ${0.3 + 0.25 * live})`);
  ctx.fillStyle = g;
  blobPath(ctx, x, y, r, seed, t * 2.2, wob, 36);
  ctx.fill();
  // Toxin swirling inside.
  ctx.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    const rot = t * (1.1 + 0.45 * k) * (k % 2 ? -1 : 1) + seed + k * 2;
    ctx.strokeStyle = `rgba(165, 222, 62, ${(0.18 + 0.22 * live) * (1 - k * 0.2)})`;
    ctx.lineWidth = Math.max(1.5, r * (0.08 - 0.015 * k));
    ctx.beginPath();
    ctx.arc(x, y, r * (0.32 + 0.18 * k), rot, rot + 1.4 + 0.4 * k);
    ctx.stroke();
  }
  // The skin.
  ctx.strokeStyle = `rgba(214, 252, 132, ${0.35 + 0.5 * live})`;
  ctx.lineWidth = Math.max(1.5, 2.2 * scale);
  blobPath(ctx, x, y, r, seed, t * 2.2, wob, 36);
  ctx.stroke();
  // A thin-film sheen.
  ctx.lineWidth = Math.max(1.5, r * 0.05);
  ctx.strokeStyle = 'rgba(255, 168, 236, 0.32)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.9, Math.PI * 0.08 + Math.sin(t) * 0.1, Math.PI * 0.62);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(140, 240, 255, 0.3)';
  ctx.beginPath();
  ctx.arc(x, y, r * 0.85, Math.PI * 0.15, Math.PI * 0.7 + Math.sin(t * 1.3) * 0.1);
  ctx.stroke();
  // The glint.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.beginPath();
  ctx.ellipse(x - r * 0.4, y - r * 0.42, r * 0.17, r * 0.08, -0.65, 0, TAU);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x - r * 0.18, y - r * 0.58, r * 0.04, 0, TAU);
  ctx.fill();
}

const mixRgb = (a: Rgb, b: Rgb, k: number): Rgb => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];

/** A droplet flung from a splash or a burst bubble (world units): it flies up and out, and falls back. */
interface Drop {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  g: number;
  r: number;
  rgb: Rgb;
}

/** Flung droplets, in the world. */
export class Droplets {
  private drops: Drop[] = [];

  /** `n` droplets from (x, y), flung about `size` (world units) out. */
  splash(x: number, y: number, size: number, n: number, rgb: Rgb): void {
    for (let i = 0; i < n && this.drops.length < 600; i++) {
      const a = Math.random() * TAU;
      const sp = size * (1.6 + 2.6 * Math.random());
      const vz = size * (3 + 4 * Math.random());
      this.drops.push({ x, y, z: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, vz, g: size * 22, r: size * (0.06 + 0.1 * Math.random()), rgb });
    }
  }

  step(dt: number): void {
    if (this.drops.length === 0) return;
    for (const d of this.drops) {
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      d.vz -= d.g * dt;
    }
    this.drops = this.drops.filter((d) => d.z > 0 || d.vz > 0);
  }

  clear(): void {
    this.drops = [];
  }

  /** Draw them (world to screen through `sx`, `sy`; `v` screen pixels per world unit). Height lifts them up the screen. */
  draw(ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number, v: number): void {
    for (const d of this.drops) {
      const x = sx(d.x);
      const y = sy(d.y);
      const r = Math.max(1, d.r * v);
      ctx.fillStyle = 'rgba(10, 16, 2, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.8, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rgba(d.rgb, 0.9);
      ctx.beginPath();
      ctx.arc(x, y - d.z * v, r, 0, TAU);
      ctx.fill();
    }
  }
}

/**
 * The Mire itself (owner 2026-12-14): a sick, oozing cell. Lumpy membrane, drip tails, swelling boils,
 * sludge churning inside and a cluster of three nuclei. `r` is its body radius; `health` 0..1 opens sores.
 */
export function drawMireBody(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, heading: number, t: number, pulse: number, health: number, seed: number): void {
  const R = r * (1 + 0.08 * pulse);
  const at = (a: number, d: number): [number, number] => [x + Math.cos(a) * R * d, y + Math.sin(a) * R * d];
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const glow = ctx.createRadialGradient(x, y, R * 0.6, x, y, R * 2.1);
  glow.addColorStop(0, rgba(GLOW, 0.26));
  glow.addColorStop(1, rgba(GLOW, 0));
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, R * 2.1, 0, TAU);
  ctx.fill();
  // Drip tails dragging behind: thick at the root, ending in a heavy drop.
  for (let i = 0; i < 6; i++) {
    const a = heading + Math.PI + (i - 2.5) * 0.42;
    const sway = 0.22 * Math.sin(t * 1.7 + i * 1.9 + seed);
    const long = 1.38 + 0.22 * hash01(i + seed) + 0.08 * Math.sin(t * 2.3 + i);
    ctx.strokeStyle = rgba(MID, 0.85);
    for (const [from, to, wide] of [[0.7, 1.1, 0.24], [1.05, long, 0.12]] as const) {
      ctx.lineWidth = R * wide;
      ctx.beginPath();
      ctx.moveTo(...at(a, from));
      ctx.quadraticCurveTo(...at(a + sway * 0.5, (from + to) / 2), ...at(a + sway * (to / long), to));
      ctx.stroke();
    }
    blobPath(ctx, ...at(a + sway, long), R * 0.11, i + seed, t * 2, 0.2, 10);
    ctx.fillStyle = rgba(LIT, 0.9);
    ctx.fill();
  }
  // Membrane.
  const fill = ctx.createRadialGradient(x, y, 0, x, y, R * 1.15);
  fill.addColorStop(0, rgba(DEEP, 0.96));
  fill.addColorStop(1, rgba(LIT, 0.82));
  blobPath(ctx, x, y, R, seed, t * 1.3, 0.17, 40);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = rgba(GLOW, 0.9);
  ctx.lineWidth = Math.max(2, R * 0.04);
  ctx.stroke();
  // Sludge churning inside.
  ctx.fillStyle = rgba(DROWNED, 0.55);
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + t * (i % 2 ? 0.22 : -0.16);
    blobPath(ctx, ...at(a, 0.42), R * (0.24 + 0.05 * (i % 3)), i * 3 + seed, t, 0.3, 14);
    ctx.fill();
  }
  // Bubbles of gas rising through it.
  ctx.strokeStyle = rgba(GLOW, 0.6);
  ctx.lineWidth = Math.max(1, R * 0.014);
  for (let i = 0; i < 9; i++) {
    const p = (t * (0.12 + 0.1 * hash01(i + 3)) + hash01(i + seed)) % 1;
    ctx.globalAlpha = Math.sin(Math.PI * p);
    ctx.beginPath();
    ctx.arc(...at(i * 2.399 + seed, 0.2 + 0.65 * p), R * (0.025 + 0.04 * p), 0, TAU);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // Boils on the skin: each swells, then bursts into a ring and starts again.
  for (let i = 0; i < 9; i++) {
    const p = (t * (0.18 + 0.12 * hash01(i * 7 + 1)) + hash01(i * 3 + seed)) % 1;
    const [bx, by] = at((i / 9) * TAU + seed + 0.2 * Math.sin(t * 0.5 + i), 0.93);
    if (p > 0.88) {
      ctx.strokeStyle = rgba(GLOW, (1 - p) / 0.12);
      ctx.lineWidth = Math.max(1, R * 0.02);
      ctx.beginPath();
      ctx.arc(bx, by, R * (0.14 + (p - 0.88) * 1.3), 0, TAU);
      ctx.stroke();
      continue;
    }
    const br = R * (0.05 + 0.12 * p);
    blobPath(ctx, bx, by, br, i + seed, t * 2, 0.1, 10);
    ctx.fillStyle = rgba(LIT, 0.95);
    ctx.fill();
    ctx.strokeStyle = rgba(GLOW, 0.8);
    ctx.lineWidth = Math.max(1, R * 0.018);
    ctx.stroke();
    ctx.fillStyle = rgba([232, 255, 170], 0.85);
    ctx.beginPath();
    ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.25, 0, TAU);
    ctx.fill();
  }
  // Open sores: more the more it is hurt.
  const sores = Math.round((1 - health) * 7);
  for (let i = 0; i < sores; i++) {
    blobPath(ctx, ...at(i * 2.399 + 1, 0.62), R * 0.1, i * 5, t * 0.6, 0.45, 12);
    ctx.fillStyle = rgba(DROWNED, 0.95);
    ctx.fill();
    ctx.strokeStyle = rgba([232, 255, 170], 0.9);
    ctx.lineWidth = Math.max(1, R * 0.022);
    ctx.stroke();
  }
  // Three nuclei bunched toward where it heads, each pulsing to its own beat.
  for (const [off, dist, size] of [[0, 0.26, 0.27], [2.3, 0.34, 0.16], [-2.1, 0.38, 0.12]] as const) {
    const [nx, ny] = at(heading + off, dist);
    const beat = 1 + 0.08 * Math.sin(t * 2.6 + off * 3) + 0.12 * pulse;
    blobPath(ctx, nx, ny, R * size * beat, off + seed, t * 1.5, 0.12, 16);
    ctx.fillStyle = rgba(DROWNED, 0.96);
    ctx.fill();
    ctx.strokeStyle = rgba(GLOW, 0.85);
    ctx.lineWidth = Math.max(1, R * 0.022);
    ctx.stroke();
    const g = ctx.createRadialGradient(nx, ny, 0, nx, ny, R * size * 0.85);
    g.addColorStop(0, rgba([250, 255, 210], 1));
    g.addColorStop(0.45, rgba(GLOW, 0.9));
    g.addColorStop(1, rgba(MID, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(nx, ny, R * size * 0.85, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba(DROWNED, 0.95);
    ctx.beginPath();
    ctx.ellipse(nx, ny, R * size * 0.14, R * size * 0.5, heading, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}
