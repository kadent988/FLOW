/**
 * Painted sea creatures that are not fish-shaped: the seahorse and the life on the seabed. Same rules
 * as the fish: solid saturated colour, uneven hand-made shapes, grain, tiny black dot eyes (attackers
 * keep white and red ones), everything baked once into a texture.
 *
 * Seabed creatures face right and stand on the bottom edge of their texture, in the middle.
 */
import type { Pt } from './FishDesign.js';
import { GRAIN, applyGrain, blob, makeTexture, pull, smoothPath, solid, type Texture } from './Painter.js';
import { ribbon } from './PaintTrail.js';
import { BRIGHTS, PAINT, glossLight, mix, rgba, richShade, type PaintName, type Rgb } from './Palette.js';
import { Rng, mixSeed, noise1 } from './Random.js';

export type CritterKind = 'crab' | 'shrimp' | 'flatfish' | 'snail' | 'starfish' | 'urchin' | 'stargazer';

const INK: Rgb = [12, 10, 18];
const WHITE: Rgb = [...PAINT.white] as Rgb;
const RED: Rgb = [...PAINT.red] as Rgb;

/** A stargazer's body below its head (fraction of its width); underground unless it is leaping. */
export const STARGAZER_TAIL = 0.65;

function colour(r: Rng, names: readonly PaintName[]): Rgb {
  return [...PAINT[r.pick(names)]] as Rgb;
}

/** Share of individuals that wear their own colours instead of the species colours chosen in the painter. */
const COLOUR_VARIANT_SHARE = 0.65;

/**
 * Colours for one individual. Individual 0 (and about a third of the rest) wear the species colours
 * set in the painter; the others draw their own from the same lists, so a species shows several colour
 * variants. The species generator is always advanced, so the painter's choice never shifts, and a
 * separate generator is used so the individual's shape stays the same.
 */
function tinter(seed: number, individual: number, salt: number): (r: Rng, names: readonly PaintName[]) => Rgb {
  const v = new Rng(mixSeed(seed, individual, salt));
  const own = individual !== 0 && v.chance(COLOUR_VARIANT_SHARE);
  return (r, names) => {
    const species = colour(r, names);
    return own ? colour(v, names) : species;
  };
}

function dab(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, c: Rgb, seed: number, rough = 0.35, angle = 0): void {
  ctx.fillStyle = rgba(c, 1);
  ctx.beginPath();
  smoothPath(ctx, blob(x, y, rx, ry, seed, rough, 9, angle));
  ctx.fill();
}

/** A limb: a stroke through points, thick at the root and thin at the end. */
function limb(ctx: CanvasRenderingContext2D, pts: Pt[], root: number, tip: number, c: Rgb, seed: number): void {
  const n = pts.length - 1;
  ctx.fillStyle = rgba(c, 1);
  ctx.beginPath();
  smoothPath(ctx, ribbon(pts, (i) => (root + (tip - root) * (i / n)) * (1 + 0.35 * noise1(seed, i * 0.9))));
  ctx.fill();
}

/** Loose spots inside a shape. */
function spots(ctx: CanvasRenderingContext2D, shape: Pt[], box: { x: number; y: number; w: number; h: number }, c: Rgb, r: Rng, count: number, size: number): void {
  ctx.save();
  ctx.beginPath();
  smoothPath(ctx, shape);
  ctx.clip();
  for (let i = 0; i < count; i++) dab(ctx, box.x + r.float() * box.w, box.y + r.float() * box.h, size * r.range(0.5, 1.5), size * r.range(0.4, 1), c, r.int(0, 99999), 0.6, r.wobble());
  ctx.restore();
}

/** A seahorse, upright, facing right, centred in its texture. `height` is in logical units. */
export function paintSeahorse(seed: number, individual = 0, height = 180, res = 1.5): Texture {
  const r = new Rng(mixSeed(seed, 1201));
  const q = new Rng(mixSeed(seed, individual, 1202));
  const tint = tinter(seed, individual, 1203);
  const base = tint(r, ['yellow', 'orange', 'vermilion', 'pink', 'turquoise', 'lemon', 'rose']);
  const second = tint(r, BRIGHTS);
  const fin = tint(r, BRIGHTS);
  const belly = r.range(0.085, 0.13) * (1 + q.wobble() * 0.1);
  const neck = r.range(0.035, 0.05);
  const snout = r.range(0.13, 0.2);
  const bands = r.int(6, 10);
  const H = height;
  const W = H * 0.62;
  const { tex, ctx } = makeTexture(W, H, res);
  const at = (x: number, y: number): Pt => ({ x: W * 0.42 + x * H, y: y * H });

  // The body from the back of the head down to a curled tail.
  const line: Pt[] = [];
  const half: number[] = [];
  const N = 30;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    if (t < 0.6) {
      const k = t / 0.6;
      line.push(at(0.07 * Math.sin(k * Math.PI * 1.25) - 0.02 * k, 0.17 + 0.46 * k));
      half.push(H * (neck + (belly - neck) * Math.pow(Math.sin(Math.min(1, k * 1.15) * Math.PI), 0.9) * (k < 0.87 ? 1 : 0.85)));
    } else {
      // Curl forward.
      const k = (t - 0.6) / 0.4;
      const a = Math.PI * (1.02 - 1.9 * k);
      const rad = 0.115 * (1 - 0.62 * k);
      line.push(at(0.07 + rad * Math.cos(a), 0.7 + 0.08 * Math.min(1, k * 2) + rad * Math.sin(a)));
      half.push(H * Math.max(0.008, 0.042 * (1 - 0.85 * k)));
    }
  }
  const body = ribbon(line, (i) => (half[i] as number) * (1 + 0.16 * noise1(seed + individual, i * 0.8)));
  // Fin on the back, drawn first.
  const back = line[8] as Pt;
  solid(ctx, [at(-0.02, 0.3), { x: back.x - H * 0.18, y: back.y - H * 0.05, sharp: true }, { x: back.x - H * 0.145, y: back.y + H * 0.02 }, { x: back.x - H * 0.17, y: back.y + H * 0.07, sharp: true }, at(0.0, 0.46)], fin, seed + 2, H * 0.6);
  solid(ctx, body, base, seed + 3 + individual, H * 0.6);
  // Bands across the body, loose and uneven.
  ctx.save();
  ctx.beginPath();
  smoothPath(ctx, body);
  ctx.clip();
  for (let i = 0; i < bands; i++) {
    const k = Math.min(N - 2, Math.round(2 + (i / bands) * (N - 6) + q.wobble()));
    const a = line[k] as Pt;
    const b = line[k + 1] as Pt;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / l;
    const ny = (b.x - a.x) / l;
    const w = half[k] as number;
    pull(ctx, [-1.1, -0.4, 0.3, 1.1].map((s) => ({ x: a.x + nx * w * s + q.wobble() * 2, y: a.y + ny * w * s + s * s * H * 0.008 })), H * q.range(0.006, 0.013), i % 3 === 0 ? second : richShade(base, 0.4), seed + 20 + i, 0.9);
  }
  ctx.restore();
  // Head, snout and crown.
  const head = at(0.02, 0.13);
  solid(ctx, [at(-0.055, 0.15), at(-0.05, 0.07), { ...at(-0.045, 0.0), sharp: true }, at(-0.01, 0.05), { ...at(0.012, 0.012), sharp: true }, at(0.04, 0.07), at(0.07, 0.115), { ...at(0.07 + snout, 0.145), sharp: true }, { ...at(0.068 + snout, 0.185), sharp: true }, at(0.08, 0.178), at(0.02, 0.215), at(-0.04, 0.2)], base, seed + 4 + individual, H * 0.6);
  dab(ctx, head.x + H * 0.055 + H * snout * 0.75, head.y + H * 0.033, H * 0.03, H * 0.013, second, seed + 6);
  dab(ctx, head.x - H * 0.015, head.y + H * 0.055, H * 0.03, H * 0.014, glossLight(base, 0.5), seed + 7, 0.5);
  dab(ctx, head.x + H * 0.018, head.y - H * 0.012, H * 0.0105, H * 0.0105, INK, seed + 8, 0.25);
  applyGrain(ctx, W, H, GRAIN);
  return tex;
}

/**
 * A seabed creature. `pose` 0 is its usual look; 1 is the other step of a walk (crab, shrimp), or the
 * open mouth of a stargazer. Texture width is `width` logical units; the creature fills about 80 % of it.
 */
export function paintCritter(kind: CritterKind, seed: number, individual = 0, pose = 0, width = 100, res = 1.5): Texture {
  const r = new Rng(mixSeed(seed, 1300 + kind.length * 7 + kind.charCodeAt(1)));
  const q = new Rng(mixSeed(seed, individual, 1301));
  const tint = tinter(seed, individual, 1302);
  const W = width;
  const H = kind === 'urchin' ? W * 0.72 : kind === 'stargazer' ? W * (0.75 + STARGAZER_TAIL) : kind === 'flatfish' ? W * 0.4 : W * 0.7;
  const { tex, ctx } = makeTexture(W, H, res);
  const cx = W / 2;
  const sd = mixSeed(seed, individual);
  const foot = kind === 'stargazer' ? H - W * STARGAZER_TAIL : H;
  const P = (x: number, y: number): Pt => ({ x: cx + x * W, y: foot - y * W });
  switch (kind) {
    case 'crab': {
      const base = tint(r, ['red', 'vermilion', 'orange', 'rose']);
      const mark = tint(r, ['cream', 'yellow', 'cobalt', 'pink']);
      const step = pose ? 1 : -1;
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const k = (i % 2 === 0 ? 1 : -1) * step * 0.02;
          limb(ctx, [P(side * (0.12 + i * 0.05), 0.18), P(side * (0.25 + i * 0.05), 0.24 + k - i * 0.03), P(side * (0.3 + i * 0.06 + k), 0.005)], W * 0.02, W * 0.006, richShade(base, 0.25), sd + i + side);
        }
        // Claws: one bigger than the other.
        const big = (side > 0) === (seed % 2 === 0) ? 1.35 : 0.9;
        limb(ctx, [P(side * 0.18, 0.24), P(side * 0.3, 0.32), P(side * 0.33, 0.42)], W * 0.022, W * 0.017, base, sd + 10 + side);
        solid(ctx, [P(side * 0.27, 0.4), P(side * (0.28 - 0.03 * big), 0.5), { ...P(side * 0.31, 0.42 + 0.17 * big), sharp: true }, P(side * 0.325, 0.49), { ...P(side * (0.36 + 0.02 * big), 0.42 + 0.14 * big), sharp: true }, P(side * (0.37 + 0.02 * big), 0.45), P(side * 0.34, 0.39)], base, sd + 12 + side, W);
        limb(ctx, [P(side * 0.06, 0.3), P(side * 0.075, 0.41)], W * 0.011, W * 0.01, base, sd + 16);
        dab(ctx, P(side * 0.076, 0.42).x, P(0, 0.42).y, W * 0.019, W * 0.018, INK, sd + 18, 0.25);
      }
      const shell = [P(-0.25, 0.2), P(-0.21, 0.31), P(-0.09, 0.355), P(0.07, 0.34), P(0.2, 0.32), P(0.26, 0.21), P(0.17, 0.115), P(-0.02, 0.09), P(-0.18, 0.12)].map((p) => ({ x: p.x + q.wobble() * 2, y: p.y + q.wobble() * 2 }));
      solid(ctx, shell, base, sd + 20, W);
      spots(ctx, shell, { x: cx - W * 0.2, y: H - W * 0.33, w: W * 0.4, h: W * 0.16 }, mark, q, 7, W * 0.022);
      break;
    }
    case 'shrimp': {
      const base = tint(r, ['pink', 'vermilion', 'orange', 'rose', 'lemon']);
      const mark = tint(r, ['red', 'cream', 'cobalt', 'rose']);
      const spine: Pt[] = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        // pose 1 = curled for the flick.
        const a = Math.PI * (0.12 + (pose ? 1.15 : 0.82) * t);
        spine.push(P(0.06 + 0.23 * Math.cos(a), 0.14 + 0.2 * Math.sin(a)));
      }
      const tail = spine[10] as Pt;
      for (const k of [-1, 0, 1]) limb(ctx, [tail, { x: tail.x - W * 0.05 - k * W * 0.02, y: tail.y + W * (0.05 + 0.02 * k) }, { x: tail.x - W * (0.11 - 0.03 * k), y: tail.y + W * (0.05 + 0.04 * k) }], W * 0.014, W * 0.018, mark, sd + k);
      for (let i = 2; i < 9; i++) {
        const p = spine[i] as Pt;
        limb(ctx, [p, { x: p.x + W * 0.005, y: p.y + W * 0.08 }, { x: p.x + W * 0.03, y: Math.min(H - 1, p.y + W * 0.13) }], W * 0.009, W * 0.004, richShade(base, 0.2), sd + 5 + i);
      }
      for (const k of [0, 1]) limb(ctx, [P(0.28, 0.2), P(0.4, 0.34 + k * 0.1), P(0.3 - k * 0.16, 0.52 + k * 0.06)], W * 0.007, W * 0.002, mark, sd + 30 + k);
      const body = ribbon(spine, (i) => W * (0.058 - 0.0036 * i) * (1 + 0.15 * noise1(sd, i)));
      solid(ctx, body, base, sd + 20, W);
      ctx.save();
      ctx.beginPath();
      smoothPath(ctx, body);
      ctx.clip();
      for (let i = 2; i < 10; i++) {
        const p = spine[i] as Pt;
        const c = P(0.06, 0.14);
        pull(ctx, [0.6, 0.85, 1.1, 1.4].map((s) => ({ x: c.x + (p.x - c.x) * s, y: c.y + (p.y - c.y) * s })), W * 0.008, i % 2 ? mark : richShade(base, 0.3), sd + 40 + i, 0.9);
      }
      ctx.restore();
      solid(ctx, [P(0.21, 0.14), P(0.22, 0.23), P(0.29, 0.26), { ...P(0.4, 0.25), sharp: true }, P(0.33, 0.19), P(0.3, 0.14)], base, sd + 22, W);
      dab(ctx, P(0.3, 0).x, P(0, 0.222).y, W * 0.014, W * 0.014, INK, sd + 24, 0.25);
      break;
    }
    case 'snail': {
      const shellC = tint(r, ['yellow', 'cobalt', 'rose', 'turquoise', 'orange', 'cream']);
      let swirl = tint(r, BRIGHTS);
      if (swirl[0] === shellC[0] && swirl[1] === shellC[1]) swirl = [...PAINT.plum] as Rgb;
      const foot = tint(r, ['pink', 'lemon', 'cream', 'leaf']);
      solid(ctx, [P(-0.38, 0.01), P(-0.2, 0.09), P(0.1, 0.11), P(0.24, 0.17), P(0.29, 0.28), P(0.36, 0.29), P(0.4, 0.2), P(0.37, 0.07), P(0.3, 0.005), P(0, 0.0)], foot, sd, W);
      for (const k of [0, 1]) {
        limb(ctx, [P(0.33 + k * 0.03, 0.27), P(0.35 + k * 0.05, 0.37), P(0.36 + k * 0.08, 0.42 - k * 0.03)], W * 0.01, W * 0.007, foot, sd + k);
        dab(ctx, P(0.362 + k * 0.08, 0).x, P(0, 0.43 - k * 0.03).y, W * 0.012, W * 0.012, INK, sd + 4 + k, 0.25);
      }
      const shell = blob(P(-0.04, 0).x, P(0, 0.3).y, W * 0.25, W * 0.225, sd + 7, 0.16, 12);
      solid(ctx, shell, shellC, sd + 8, W);
      const spiral: Pt[] = [];
      for (let i = 0; i <= 26; i++) {
        const a = i * 0.46 + 0.6;
        const rad = W * 0.215 * (1 - i / 29);
        spiral.push({ x: P(-0.04, 0).x + Math.cos(a) * rad + noise1(sd, i) * 1.5, y: P(0, 0.3).y + Math.sin(a) * rad * 0.9 });
      }
      pull(ctx, spiral, W * 0.026, swirl, sd + 9);
      break;
    }
    case 'starfish': {
      const base = tint(r, ['red', 'orange', 'rose', 'cobalt', 'yellow', 'vermilion']);
      const mark = tint(r, ['cream', 'lemon', 'pink', 'turquoise']);
      const pts: Pt[] = [];
      const arms = r.chance(0.8) ? 5 : 6;
      for (let i = 0; i < arms * 2; i++) {
        const a = -Math.PI / 2 + (i / (arms * 2)) * Math.PI * 2 + q.wobble() * 0.12;
        const rad = i % 2 === 0 ? 0.36 * q.range(0.75, 1.1) : 0.13 * q.range(0.8, 1.2);
        const p = P(Math.cos(a) * rad, 0.26 - Math.sin(a) * rad * 0.68);
        // Rounded arm ends: two points each.
        if (i % 2 === 0) pts.push({ x: p.x + Math.sin(a) * W * 0.035, y: p.y - Math.cos(a) * W * 0.03 }, { x: p.x + Math.cos(a) * W * 0.04, y: p.y + Math.sin(a) * W * 0.03 }, { x: p.x - Math.sin(a) * W * 0.035, y: p.y + Math.cos(a) * W * 0.03 });
        else pts.push(p);
      }
      solid(ctx, pts, base, sd, W);
      spots(ctx, pts, { x: cx - W * 0.34, y: H - W * 0.5, w: W * 0.68, h: W * 0.5 }, mark, q, 20, W * 0.018);
      break;
    }
    case 'urchin': {
      // Danger by outline: nothing else on the bottom is all points.
      const base = tint(r, ['ink', 'plum', 'cobalt']);
      const n = 27;
      for (let i = 0; i < n; i++) {
        const a = Math.PI * (1.04 + (0.92 * i) / (n - 1)) + q.wobble() * 0.1;
        const l = 0.45 * q.range(0.7, 1.08);
        const o = P(0, 0.16);
        limb(ctx, [o, { x: o.x + Math.cos(a) * W * l * 0.55, y: o.y + Math.sin(a) * W * l * 0.6 }, { x: o.x + Math.cos(a) * W * l, y: o.y + Math.sin(a) * W * l * 1.08 }], W * 0.018, W * 0.003, i % 4 === 0 ? [...PAINT.rose] as Rgb : mix(base, WHITE, i % 2 ? 0.12 : 0.3), sd + i);
      }
      const body = blob(cx, H - W * 0.17, W * 0.2, W * 0.17, sd + 50, 0.18, 11);
      solid(ctx, body, base, sd + 51, W);
      spots(ctx, body, { x: cx - W * 0.17, y: H - W * 0.3, w: W * 0.34, h: W * 0.24 }, [...PAINT.rose] as Rgb, q, 9, W * 0.014);
      break;
    }
    case 'flatfish': {
      const base = tint(r, ['cream', 'orange', 'moss', 'lemon', 'teal']);
      const mark = tint(r, ['vermilion', 'cobalt', 'green', 'rose', 'turquoise']);
      const n = 16;
      const top = Array.from({ length: n }, (_, i) => P(-0.3 + (0.68 * i) / (n - 1), 0.05 + 0.2 * Math.pow(Math.sin((Math.PI * (i + 0.7)) / (n + 0.6)), 0.75) * (1 + 0.2 * noise1(sd, i * 0.9))));
      const fringe = top.map((p, i) => ({ x: p.x, y: p.y - W * (0.02 + 0.02 * hashy(sd, i)), sharp: i % 2 === 0 }));
      solid(ctx, [...fringe, P(0.39, 0.02), P(-0.3, 0.0)], mark, sd + 1, W);
      solid(ctx, [P(-0.27, 0.07), { ...P(-0.43, 0.16), sharp: true }, P(-0.4, 0.07), { ...P(-0.44, 0.0), sharp: true }, P(-0.28, 0.02)], mark, sd + 2, W);
      const body = [...top, P(0.4, 0.04), P(0.2, 0.0), P(-0.3, 0.0)];
      solid(ctx, body, base, sd + 3, W);
      spots(ctx, body, { x: cx - W * 0.28, y: H - W * 0.25, w: W * 0.55, h: W * 0.22 }, mark, q, 12, W * 0.024);
      // Both eyes on the one side it shows.
      dab(ctx, P(0.28, 0).x, P(0, 0.185).y, W * 0.026, W * 0.02, glossLight(base, 0.6), sd + 5);
      dab(ctx, P(0.215, 0).x, P(0, 0.215).y, W * 0.026, W * 0.02, glossLight(base, 0.6), sd + 6);
      dab(ctx, P(0.284, 0).x, P(0, 0.188).y, W * 0.011, W * 0.011, INK, sd + 7, 0.2);
      dab(ctx, P(0.219, 0).x, P(0, 0.218).y, W * 0.011, W * 0.011, INK, sd + 8, 0.2);
      break;
    }
    case 'stargazer': {
      // A wide upturned face. Buried, only the eyes and the teeth show.
      const base = tint(r, ['plum', 'moss', 'slate', 'teal']);
      const mark = tint(r, ['cream', 'vermilion', 'yellow']);
      const open = pose ? 1 : 0.15;
      const body = [P(-0.38, 0), P(-0.41, 0.2), P(-0.35, 0.4), { ...P(-0.27, 0.5 + 0.1 * open), sharp: true }, P(-0.16, 0.45 - 0.17 * open), P(0.02, 0.43 - 0.22 * open), P(0.18, 0.45 - 0.17 * open), { ...P(0.28, 0.51 + 0.1 * open), sharp: true }, P(0.36, 0.38), P(0.4, 0.18), P(0.35, -0.04), P(0.2, -0.3), P(0.09, -0.5), { ...P(0.15, -0.63), sharp: true }, P(0, -0.57), { ...P(-0.16, -0.62), sharp: true }, P(-0.09, -0.48), P(-0.22, -0.28)];
      if (pose) {
        // The inside of the mouth, behind the jaw.
        solid(ctx, [P(-0.27, 0.58), P(0, 0.63), P(0.28, 0.58), P(0.2, 0.25), P(-0.2, 0.25)], [120, 14, 40], sd + 1, W);
      }
      solid(ctx, body, base, sd + 2, W);
      spots(ctx, body, { x: cx - W * 0.36, y: foot - W * 0.36, w: W * 0.72, h: W * 0.5 }, mark, q, 12, W * 0.026);
      for (let i = 0; i < 9; i++) {
        const t = (i + 0.5) / 9;
        const x = -0.23 + 0.47 * t;
        const y = 0.445 - Math.sin(t * Math.PI) * 0.24 * open + 0.03 * open;
        const l = (0.05 + 0.07 * open) * q.range(0.7, 1.2);
        ctx.fillStyle = rgba(WHITE, 1);
        ctx.beginPath();
        smoothPath(ctx, [{ ...P(x - 0.022, y), sharp: true }, { ...P(x + 0.004, y + l), sharp: true }, { ...P(x + 0.022, y), sharp: true }]);
        ctx.fill();
      }
      for (const side of [-1, 1]) {
        const e = P(side * 0.28, 0.47 + 0.02 * open);
        dab(ctx, e.x, e.y, W * 0.052, W * 0.05, WHITE, sd + 30 + side, 0.2);
        dab(ctx, e.x + W * 0.006, e.y - W * 0.008, W * 0.025, W * 0.026, RED, sd + 33 + side, 0.2);
      }
      break;
    }
  }
  applyGrain(ctx, W, H, GRAIN);
  return tex;
}

function hashy(seed: number, i: number): number {
  return mixSeed(seed, i, 77) / 4294967296;
}

/** Where a painted ray's body centre sits in its texture (fractions of width and height). */
export const RAY_CENTRE = { x: 0.44, y: 0.42 };

/**
 * A stingray, facing right, seen from a little above (so the wide flat disc reads): a diamond disc
 * with wing tips above and below, a pale underside showing at the lower edge, spots, raised eyes and
 * a long whip tail with a barb. Hostile, so it is painted in dark, dull colours with a pale barb.
 */
export function paintRay(seed: number, individual = 0, width = 300, res = 1.5): Texture {
  const r = new Rng(mixSeed(seed, 1401));
  const q = new Rng(mixSeed(seed, individual, 1402));
  const W = width;
  const H = W * 0.58;
  const { tex, ctx } = makeTexture(W, H, res);
  const base = mix(colour(r, ['slate', 'plum', 'navy', 'moss']), colour(r, ['slate', 'teal']), 0.35);
  const back = mix(base, [255, 255, 255] as Rgb, 0.12 + q.float() * 0.08);
  const belly = mix(colour(r, ['cream', 'white']), base, 0.25);
  const spot = mix(colour(r, ['turquoise', 'cream', 'lemon', 'sky']), base, 0.35);
  const cx = W * RAY_CENTRE.x;
  const cy = H * RAY_CENTRE.y;
  const disc = (dy: number): Pt[] => [
    { x: cx + W * 0.22, y: cy + dy },
    { x: cx + W * 0.11, y: cy - H * 0.2 + dy },
    { x: cx - W * 0.03, y: cy - H * 0.38 + dy, sharp: true },
    { x: cx - W * 0.14, y: cy - H * 0.12 + dy },
    { x: cx - W * 0.2, y: cy + dy },
    { x: cx - W * 0.14, y: cy + H * 0.15 + dy },
    { x: cx - W * 0.03, y: cy + H * 0.42 + dy, sharp: true },
    { x: cx + W * 0.11, y: cy + H * 0.22 + dy },
  ];
  // Tail: a long thin whip with a barb partway down.
  const tail: Pt[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    tail.push({ x: cx - W * 0.18 - t * (cx - W * 0.2), y: cy + H * 0.04 * t + Math.sin(t * 3 + q.float()) * H * 0.02 });
  }
  pull(ctx, tail, W * 0.012, mix(base, [0, 0, 0] as Rgb, 0.2), mixSeed(seed, 3));
  const bx = cx - W * 0.33;
  const by = cy + H * 0.025;
  ctx.fillStyle = rgba(WHITE, 0.9);
  ctx.beginPath();
  ctx.moveTo(bx + W * 0.05, by - H * 0.012);
  ctx.lineTo(bx - W * 0.05, by + H * 0.035);
  ctx.lineTo(bx + W * 0.05, by + H * 0.02);
  ctx.closePath();
  ctx.fill();
  solid(ctx, disc(H * 0.04), belly, mixSeed(seed, 5), W);
  const top = disc(0);
  solid(ctx, top, back, mixSeed(seed, 6), W);
  spots(ctx, top, { x: cx - W * 0.2, y: cy - H * 0.38, w: W * 0.42, h: H * 0.8 }, spot, q, 10 + q.int(0, 8), W * 0.016);
  // A darker ridge down the middle of the back.
  pull(ctx, [{ x: cx + W * 0.16, y: cy - H * 0.01 }, { x: cx, y: cy - H * 0.02 }, { x: cx - W * 0.18, y: cy }], W * 0.02, mix(base, [0, 0, 0] as Rgb, 0.3), mixSeed(seed, 7), 0.7);
  // Raised eyes.
  for (const ey of [-0.07, 0.05]) {
    dab(ctx, cx + W * 0.11, cy + H * ey, W * 0.02, W * 0.016, mix(back, [255, 255, 255] as Rgb, 0.25), mixSeed(seed, 8, ey * 100));
    dab(ctx, cx + W * 0.115, cy + H * ey, W * 0.009, W * 0.009, INK, mixSeed(seed, 9, ey * 100), 0.2);
  }
  applyGrain(ctx, W, H, GRAIN);
  return tex;
}
