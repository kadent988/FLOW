/**
 * The procedural painter. Turns designs into hand-painted-looking images: irregular shapes smoothed
 * into curves, filled with several slightly offset translucent passes (uneven gouache edges), loose
 * brush strokes, patterns clipped inside the body, and a paper/paint grain.
 *
 * Everything is painted ONCE into an offscreen canvas ("baked") and reused every frame; nothing is
 * repainted while the game runs. Fish are then drawn bent along their spine with `drawBent`.
 */
import { bodyOutline, edgeFin, eyePosition, pectoralFin, tailOutline, verticalExtent, type FishDesign, type Pt } from './FishDesign.js';
import { BRIGHTS, CORALS, PAINT, PLANTS, desaturate, mix, rgba, type Rgb } from './Palette.js';
import { Rng, mixSeed, mulberry32, noise1 } from './Random.js';

/** A baked image: `w` x `h` in logical units, stored at `res` pixels per unit. */
export interface Texture {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  res: number;
}

function makeTexture(w: number, h: number, res: number): { tex: Texture; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * res));
  canvas.height = Math.max(1, Math.ceil(h * res));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Painter: 2D canvas not available.');
  ctx.scale(res, res);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  return { tex: { canvas, w, h, res }, ctx };
}

// ---------------------------------------------------------------------------------------------
// Grain

let grainCanvas: HTMLCanvasElement | null = null;
const grainPatterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern | null>();

/** A small tile of light and dark specks and fibres, made once. */
function grainTile(): HTMLCanvasElement {
  if (grainCanvas) return grainCanvas;
  const size = 160;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (g) {
    const img = g.createImageData(size, size);
    const r = mulberry32(1234);
    for (let i = 0; i < size * size; i++) {
      const v = r();
      const light = r() < 0.5;
      // Most pixels nearly clear; some specks stronger, like pigment grains.
      const a = v < 0.85 ? v * 28 : 30 + (v - 0.85) * 300;
      img.data[i * 4] = light ? 255 : 0;
      img.data[i * 4 + 1] = light ? 250 : 0;
      img.data[i * 4 + 2] = light ? 240 : 10;
      img.data[i * 4 + 3] = Math.min(255, a);
    }
    g.putImageData(img, 0, 0);
  }
  grainCanvas = c;
  return c;
}

/** Lay grain over what is already painted (only where there is paint). */
export function applyGrain(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number): void {
  let pat = grainPatterns.get(ctx);
  if (pat === undefined) {
    pat = ctx.createPattern(grainTile(), 'repeat');
    grainPatterns.set(ctx, pat);
  }
  if (!pat) return;
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  ctx.globalAlpha = strength;
  ctx.fillStyle = pat;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Shapes and paint passes

/** A closed (or open) path through the points, smoothed into curves through their midpoints. */
export function smoothPath(ctx: CanvasRenderingContext2D, pts: Pt[], close = true): void {
  const n = pts.length;
  if (n < 2) return;
  const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  if (close) {
    const start = mid(pts[n - 1] as Pt, pts[0] as Pt);
    ctx.moveTo(start.x, start.y);
    for (let i = 0; i < n; i++) {
      const p = pts[i] as Pt;
      const m = mid(p, pts[(i + 1) % n] as Pt);
      ctx.quadraticCurveTo(p.x, p.y, m.x, m.y);
    }
    ctx.closePath();
  } else {
    ctx.moveTo((pts[0] as Pt).x, (pts[0] as Pt).y);
    for (let i = 1; i < n - 1; i++) {
      const p = pts[i] as Pt;
      const m = mid(p, pts[i + 1] as Pt);
      ctx.quadraticCurveTo(p.x, p.y, m.x, m.y);
    }
    const last = pts[n - 1] as Pt;
    ctx.lineTo(last.x, last.y);
  }
}

/** The same outline pushed about smoothly (neighbouring points move together), like a second brush pass. */
function jitter(pts: Pt[], seed: number, amount: number): Pt[] {
  return pts.map((p, i) => ({
    x: p.x + noise1(seed, i * 0.45) * amount,
    y: p.y + noise1(seed + 17, i * 0.45) * amount,
  }));
}

/** An irregular blob (for dots, blotches, leaves). */
export function blob(cx: number, cy: number, rx: number, ry: number, seed: number, rough = 0.25, n = 9, angle = 0): Pt[] {
  const out: Pt[] = [];
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + rough * noise1(seed, i * 0.9);
    const x = Math.cos(a) * rx * k;
    const y = Math.sin(a) * ry * k;
    out.push({ x: cx + x * ca - y * sa, y: cy + x * sa + y * ca });
  }
  return out;
}

function vary(c: Rgb, r: Rng, amount: number): Rgb {
  const toward = r.chance(0.5) ? PAINT.white : PAINT.ink;
  let out = mix(c, [...toward] as Rgb, Math.abs(r.wobble()) * amount);
  if (r.chance(0.3)) out = mix(out, [...PAINT[r.pick(BRIGHTS)]] as Rgb, 0.06);
  return out;
}

interface FillOpts {
  passes?: number;
  alpha?: number;
  /** How far each pass is pushed, in the same units as the points. */
  spread?: number;
  /** Colour variation between passes. */
  shift?: number;
}

/** Fill a shape with several translucent, slightly offset passes: uneven, layered edges. */
export function layeredFill(ctx: CanvasRenderingContext2D, pts: Pt[], color: Rgb, seed: number, o: FillOpts = {}): void {
  const passes = o.passes ?? 4;
  const r = new Rng(seed);
  for (let k = 0; k < passes; k++) {
    const p = k === 0 ? pts : jitter(pts, seed + k * 31, o.spread ?? 2);
    ctx.fillStyle = rgba(vary(color, r, o.shift ?? 0.12), (o.alpha ?? 0.5) * (k === 0 ? 1.2 : 1));
    ctx.beginPath();
    smoothPath(ctx, p);
    ctx.fill();
  }
}

/** Loose brush strokes inside the current clip, mostly along `angle`. */
function strokes(ctx: CanvasRenderingContext2D, box: { x: number; y: number; w: number; h: number }, color: Rgb, seed: number, count: number, width: number, angle = 0): void {
  const r = new Rng(seed);
  for (let i = 0; i < count; i++) {
    const x = box.x + r.float() * box.w;
    const y = box.y + r.float() * box.h;
    const len = box.w * r.range(0.08, 0.3);
    const a = angle + r.wobble() * 0.3;
    const bend = r.wobble() * len * 0.15;
    ctx.strokeStyle = rgba(vary(color, r, 0.35), r.range(0.08, 0.22));
    ctx.lineWidth = width * r.range(0.5, 1.4);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 - Math.sin(a) * bend, y + Math.sin(a) * len * 0.5 + Math.cos(a) * bend, x + Math.cos(a) * len, y + Math.sin(a) * len);
    ctx.stroke();
  }
}

/** A broken, darker line along an edge, like where gouache dries thicker. */
function dryEdge(ctx: CanvasRenderingContext2D, pts: Pt[], color: Rgb, width: number, seed: number, alpha = 0.3): void {
  const r = new Rng(seed);
  ctx.save();
  ctx.setLineDash([width * r.range(6, 14), width * r.range(2, 6), width * r.range(3, 9), width * r.range(4, 10)]);
  ctx.lineDashOffset = r.range(0, 50);
  ctx.strokeStyle = rgba(mix(color, [...PAINT.ink] as Rgb, 0.4), alpha);
  ctx.lineWidth = width;
  ctx.beginPath();
  smoothPath(ctx, pts);
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Fish

export interface FishPaintOptions {
  /** Texture length in logical units (pixels before `res`). */
  width?: number;
  res?: number;
  /**
   * Evolution layers for the player's fish (0 = plain body; each step adds paint: a second colour,
   * the pattern, accent marks, a bright rim). Undefined = the full species design.
   */
  layers?: number;
  /** Worn paint (low health): greyer, thinner and flaking. */
  worn?: boolean;
}

/** Paint a fish, nose to the right, centred vertically. Fish units: x 0..1 -> 0..width. */
export function paintFish(design: FishDesign, opts: FishPaintOptions = {}): Texture {
  const d = design;
  const W = opts.width ?? 240;
  const ext = verticalExtent(d) + 0.04;
  const H = Math.ceil(W * ext * 2);
  const { tex, ctx } = makeTexture(W, H, opts.res ?? 2);
  const P = (p: Pt): Pt => ({ x: p.x * W, y: H / 2 + p.y * W });
  const toPx = (pts: Pt[]): Pt[] => pts.map(P);
  const worn = !!opts.worn;
  const full = opts.layers === undefined;
  const layers = opts.layers ?? 4;
  const c = (col: Rgb): Rgb => (worn ? mix(desaturate(col, 0.65), [...PAINT.slate] as Rgb, 0.2) : col);
  const seed = d.detailSeed;
  const spread = W * 0.008;
  const passes = worn ? 3 : 4;

  const body = toPx(bodyOutline(d));
  const tail = toPx(tailOutline(d));
  const dorsal = toPx(edgeFin(d, d.dorsal, -1));
  const anal = toPx(edgeFin(d, d.anal, 1));
  const pect = toPx(pectoralFin(d));

  // Fins behind the body: translucent so they read as fins.
  const finCol = c(d.fin);
  for (const [i, fin] of [tail, dorsal, anal].entries()) {
    if (fin.length < 3) continue;
    layeredFill(ctx, fin, finCol, seed + 100 + i, { passes, alpha: 0.42, spread });
    // Fin rays: a few loose strokes fanning out.
    ctx.save();
    ctx.beginPath();
    smoothPath(ctx, fin);
    ctx.clip();
    const r = new Rng(seed + 150 + i);
    const root = fin[0] as Pt;
    const far = fin[Math.floor(fin.length / 2)] as Pt;
    for (let k = 0; k < 6; k++) {
      ctx.strokeStyle = rgba(mix(finCol, [...PAINT.ink] as Rgb, 0.3), 0.15);
      ctx.lineWidth = W * 0.005;
      ctx.beginPath();
      ctx.moveTo(root.x + (far.x - root.x) * 0.1, root.y + (far.y - root.y) * 0.1);
      ctx.lineTo(far.x + r.wobble() * W * 0.08, far.y + r.wobble() * W * 0.08);
      ctx.stroke();
    }
    if (!worn && (full || layers >= 4)) {
      // Bright tips on the fins.
      ctx.fillStyle = rgba(c(d.accent), 0.35);
      ctx.beginPath();
      smoothPath(ctx, blob(far.x, far.y, W * 0.04, W * 0.03, seed + 160 + i, 0.4));
      ctx.fill();
    }
    ctx.restore();
  }

  // Body.
  layeredFill(ctx, body, c(d.base), seed + 1, { passes, alpha: 0.55, spread });

  // Everything else on the body is clipped to it.
  ctx.save();
  ctx.beginPath();
  smoothPath(ctx, body);
  ctx.clip();
  const box = { x: d.tailLen * W, y: H / 2 - d.depth * W * 0.7, w: (1 - d.tailLen) * W, h: d.depth * W * 1.4 };

  // A lighter belly and a darker back, painted loosely (not a gradient).
  strokes(ctx, { x: box.x, y: H / 2 + d.depth * W * 0.15, w: box.w, h: d.depth * W * 0.3 }, mix(c(d.base), [...PAINT.cream] as Rgb, 0.45), seed + 2, 10, W * 0.03);
  strokes(ctx, { x: box.x, y: H / 2 - d.depth * W * 0.55, w: box.w, h: d.depth * W * 0.25 }, mix(c(d.base), [...PAINT.ink] as Rgb, 0.3), seed + 3, 8, W * 0.03);

  const pattern = full ? d.pattern : layers >= 2 ? (d.pattern === 'none' ? 'dots' : d.pattern) : 'none';
  if (!full && layers >= 1 && pattern !== 'split') paintPattern(ctx, d, 'split', W, H, c, seed + 20, true);
  if (pattern !== 'none') paintPattern(ctx, d, pattern, W, H, c, seed + 21, false);
  if (!full && layers >= 3) {
    // Accent marks: small bright dots and dashes scattered over the body.
    const r = new Rng(seed + 30);
    for (let i = 0; i < 9; i++) {
      const x = box.x + box.w * r.range(0.15, 0.85);
      const y = H / 2 + r.wobble() * d.depth * W * 0.35;
      layeredFill(ctx, blob(x, y, W * r.range(0.008, 0.016), W * r.range(0.006, 0.012), seed + 31 + i, 0.4, 7), c(d.accent), seed + 40 + i, { passes: 2, alpha: 0.6, spread: W * 0.002 });
    }
  }
  strokes(ctx, box, c(d.base), seed + 4, Math.round(14 * d.strokes), W * 0.018);
  ctx.restore();

  if (!full && layers >= 4 && !worn) {
    // A bright rim along the back.
    ctx.save();
    ctx.beginPath();
    smoothPath(ctx, body);
    ctx.clip();
    ctx.strokeStyle = rgba(d.accent, 0.5);
    ctx.lineWidth = W * 0.014;
    ctx.beginPath();
    smoothPath(ctx, body.slice(0, Math.floor(body.length / 2)), false);
    ctx.stroke();
    ctx.restore();
  }
  dryEdge(ctx, body, c(d.base), W * 0.006, seed + 5);

  // Side fin over the body.
  layeredFill(ctx, pect, c(mix(d.fin, d.base, 0.3)), seed + 6, { passes: 3, alpha: 0.4, spread: spread * 0.6 });

  // Eye: a small dark dot with a light, broken ring.
  const e = P(eyePosition(d));
  const er = d.eye * W;
  layeredFill(ctx, blob(e.x, e.y, er * 1.25, er * 1.2, seed + 7, 0.2, 8), worn ? [...PAINT.cream] as Rgb : [...PAINT.white] as Rgb, seed + 8, { passes: 2, alpha: 0.75, spread: er * 0.1 });
  layeredFill(ctx, blob(e.x + er * 0.15, e.y, er * 0.7, er * 0.7, seed + 9, 0.15, 7), d.role === 'predator' ? [...PAINT.red] as Rgb : [...PAINT.ink] as Rgb, seed + 10, { passes: 2, alpha: 0.9, spread: er * 0.05 });

  if (worn) flake(ctx, W, H, [body, tail, dorsal, anal], seed + 50);
  applyGrain(ctx, W, H, worn ? 0.9 : 0.6);
  return tex;
}

function paintPattern(
  ctx: CanvasRenderingContext2D,
  d: FishDesign,
  kind: string,
  W: number,
  H: number,
  c: (x: Rgb) => Rgb,
  seed: number,
  quiet: boolean,
): void {
  const r = new Rng(seed);
  const x0 = d.tailLen * W;
  const x1 = W;
  const top = H / 2 - d.depth * W * 0.75;
  const bottom = H / 2 + d.depth * W * 0.75;
  const col = c(d.second);
  const alpha = quiet ? 0.45 : 0.6;
  switch (kind) {
    case 'split': {
      // The back painted in the second colour down to a wavy line.
      const pts: Pt[] = [];
      const n = 10;
      for (let i = 0; i <= n; i++) {
        const x = x0 - W * 0.05 + ((x1 - x0 + W * 0.1) * i) / n;
        pts.push({ x, y: H / 2 + d.depth * W * (-0.05 + 0.12 * noise1(seed, i * 0.7)) });
      }
      pts.push({ x: x1 + W * 0.05, y: top - W * 0.1 }, { x: x0 - W * 0.05, y: top - W * 0.1 });
      layeredFill(ctx, pts, col, seed + 1, { passes: 3, alpha, spread: W * 0.006 });
      break;
    }
    case 'stripes':
    case 'chevrons': {
      const n = d.patternCount;
      for (let i = 0; i < n; i++) {
        const cx = x0 + (x1 - x0) * (0.12 + (0.7 * (i + 0.5)) / n) + r.wobble() * W * 0.012;
        const bw = W * r.range(0.018, 0.035);
        const lean = r.wobble() * W * 0.02;
        const left: Pt[] = [];
        const right: Pt[] = [];
        for (let k = 0; k <= 6; k++) {
          const t = k / 6;
          const y = top + (bottom - top) * t;
          const v = kind === 'chevrons' ? Math.abs(t - 0.5) * W * 0.06 : 0;
          const wob = noise1(seed + i, k * 0.8) * W * 0.008;
          left.push({ x: cx + lean * t - v + wob - bw / 2, y });
          right.push({ x: cx + lean * t - v + wob + bw / 2, y });
        }
        layeredFill(ctx, [...left, ...right.reverse()], i % 2 && kind === 'stripes' ? c(d.accent) : col, seed + 10 + i, { passes: 3, alpha, spread: W * 0.004 });
      }
      break;
    }
    case 'dots': {
      const n = d.patternCount * 3;
      for (let i = 0; i < n; i++) {
        const x = x0 + (x1 - x0) * r.range(0.05, 0.85);
        const y = H / 2 + r.wobble() * d.depth * W * 0.4;
        const s = W * r.range(0.012, 0.026);
        layeredFill(ctx, blob(x, y, s, s * r.range(0.8, 1.1), seed + 30 + i, 0.3, 8), r.chance(0.7) ? col : c(d.accent), seed + 60 + i, { passes: 2, alpha: alpha + 0.1, spread: s * 0.12 });
      }
      break;
    }
    case 'blotches': {
      const n = Math.max(2, Math.round(d.patternCount / 2));
      for (let i = 0; i < n; i++) {
        const x = x0 + (x1 - x0) * r.range(0.1, 0.8);
        const y = H / 2 + r.wobble() * d.depth * W * 0.3;
        const s = W * r.range(0.05, 0.1);
        layeredFill(ctx, blob(x, y, s * 1.3, s, seed + 70 + i, 0.45, 10, r.wobble()), i === 0 ? c(d.accent) : col, seed + 80 + i, { passes: 3, alpha, spread: s * 0.08 });
      }
      break;
    }
    case 'band': {
      const top2: Pt[] = [];
      const bot2: Pt[] = [];
      const thick = d.depth * W * 0.14;
      for (let k = 0; k <= 10; k++) {
        const x = x0 - W * 0.02 + ((x1 - x0) * k) / 10;
        const y = H / 2 - d.depth * W * 0.05 + noise1(seed, k * 0.6) * thick * 0.6;
        top2.push({ x, y: y - thick });
        bot2.push({ x, y: y + thick });
      }
      layeredFill(ctx, [...top2, ...bot2.reverse()], col, seed + 90, { passes: 3, alpha, spread: W * 0.005 });
      break;
    }
  }
}

/** Worn paint: chips and flakes taken out of the paint, more along the edges and fins. */
function flake(ctx: CanvasRenderingContext2D, W: number, H: number, shapes: Pt[][], seed: number): void {
  const r = new Rng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  for (const shape of shapes) {
    for (let i = 0; i < shape.length; i++) {
      if (!r.chance(0.45)) continue;
      const p = shape[i] as Pt;
      const s = W * r.range(0.006, 0.02);
      ctx.fillStyle = `rgba(0,0,0,${r.range(0.5, 1)})`;
      ctx.beginPath();
      smoothPath(ctx, blob(p.x + r.wobble() * s, p.y + r.wobble() * s, s, s * 0.7, seed + i * 7, 0.5, 7, r.float() * 6));
      ctx.fill();
    }
  }
  for (let i = 0; i < 40; i++) {
    const s = W * r.range(0.003, 0.009);
    ctx.fillStyle = `rgba(0,0,0,${r.range(0.3, 0.8)})`;
    ctx.beginPath();
    smoothPath(ctx, blob(r.float() * W, H / 2 + r.wobble() * H * 0.25, s, s, seed + 500 + i, 0.5, 6));
    ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------------------------------------
// Drawing a baked fish bent along a spine

export interface Spine {
  /** Points from the head (snout) to the tail tip, in world units. */
  pts: Pt[];
  /** +1 = back on top when swimming right; -1 when facing left (keeps the back up). */
  facing: number;
}

/**
 * Draw a baked fish so it follows a bent spine. The texture is cut into one slice per spine segment;
 * each slice is placed along its segment. Slices overlap a little so no seams show.
 */
export function drawBent(ctx: CanvasRenderingContext2D, tex: Texture, spine: Spine, alpha = 1, subdivide = 3): void {
  const pts = subdivide > 1 ? smoothSpine(spine.pts, subdivide) : spine.pts;
  const n = pts.length;
  if (n < 2 || alpha <= 0.01) return;
  const cum = [0];
  for (let i = 1; i < n; i++) {
    const a = pts[i - 1] as Pt;
    const b = pts[i] as Pt;
    cum.push((cum[i - 1] as number) + Math.hypot(a.x - b.x, a.y - b.y));
  }
  const total = cum[n - 1] as number;
  if (total <= 0) return;
  const k = total / tex.w; // world units per texture unit
  const res = tex.res;
  const overlap = 2;
  ctx.save();
  ctx.globalAlpha *= alpha;
  for (let j = 0; j < n - 1; j++) {
    const a = pts[j] as Pt; // nearer the head
    const b = pts[j + 1] as Pt;
    const seg = (cum[j + 1] as number) - (cum[j] as number);
    if (seg <= 1e-6) continue;
    const xa = tex.w * (1 - (cum[j] as number) / total);
    const xb = tex.w * (1 - (cum[j + 1] as number) / total);
    const sw = xa - xb;
    const sx0 = Math.max(0, xb - overlap);
    const sx1 = Math.min(tex.w, xa + overlap);
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(a.y - b.y, a.x - b.x));
    ctx.scale(seg / sw, spine.facing * k);
    ctx.drawImage(tex.canvas, sx0 * res, 0, (sx1 - sx0) * res, tex.h * res, sx0 - xb, -tex.h / 2, sx1 - sx0, tex.h);
    ctx.restore();
  }
  ctx.restore();
}

/** Catmull-Rom points between the spine joints, so slices turn in small steps (no gaps on curves). */
function smoothSpine(pts: Pt[], k: number): Pt[] {
  const n = pts.length;
  if (n < 3) return pts;
  const out: Pt[] = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)] as Pt;
    const p1 = pts[i] as Pt;
    const p2 = pts[i + 1] as Pt;
    const p3 = pts[Math.min(n - 1, i + 2)] as Pt;
    for (let j = 0; j < k; j++) {
      const t = j / k;
      const t2 = t * t;
      const t3 = t2 * t;
      out.push({
        x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
        y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
      });
    }
  }
  out.push(pts[n - 1] as Pt);
  return out;
}

/** A short, straight, gently wagging spine for small fish drawn without a FishBody. */
export function simpleSpine(x: number, y: number, heading: number, length: number, wag: number): Spine {
  const pts: Pt[] = [];
  const cx = Math.cos(heading);
  const cy = Math.sin(heading);
  const N = 5;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1);
    const along = length * (0.5 - t);
    const side = wag * length * t * t;
    pts.push({ x: x + cx * along - cy * side, y: y + cy * along + cx * side });
  }
  return { pts, facing: cx < 0 ? -1 : 1 };
}

// ---------------------------------------------------------------------------------------------
// Plants, coral and the painted ground

/** A tall, strange seaweed with oversized leaves. Base at the bottom centre of the texture. */
export function paintKelp(seed: number, height = 360): Texture {
  const W = height * 0.45;
  const { tex, ctx } = makeTexture(W, height, 1.5);
  const r = new Rng(mixSeed(seed, 5));
  const col: Rgb = [...PAINT[r.pick(PLANTS)]] as Rgb;
  const col2: Rgb = [...PAINT[r.pick(PLANTS)]] as Rgb;
  const centre = (t: number): Pt => ({ x: W / 2 + noise1(seed, t * 2.2) * W * 0.22 * t, y: height * (1 - t) });
  const thick = W * r.range(0.04, 0.08);
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let k = 0; k <= 12; k++) {
    const t = k / 12;
    const p = centre(t);
    const w = thick * (1 - 0.6 * t) * (1 + 0.3 * noise1(seed + 3, t * 5));
    left.push({ x: p.x - w, y: p.y });
    right.push({ x: p.x + w, y: p.y });
  }
  left.push({ x: centre(1).x, y: 0 });
  // Leaves first (behind the stalk), large and botanical.
  const leaves = r.int(3, 6);
  for (let i = 0; i < leaves; i++) {
    const t = r.range(0.25, 0.95);
    const p = centre(t);
    const side = i % 2 ? 1 : -1;
    const len = W * r.range(0.22, 0.42);
    const ang = side > 0 ? r.range(-1.0, -0.3) : Math.PI + r.range(0.3, 1.0);
    const lx = p.x + Math.cos(ang) * len * 0.55;
    const ly = p.y + Math.sin(ang) * len * 0.55;
    layeredFill(ctx, blob(lx, ly, len * 0.55, len * r.range(0.16, 0.28), seed + 40 + i, 0.3, 10, ang), i % 2 ? col2 : col, seed + 60 + i, { passes: 3, alpha: 0.45, spread: W * 0.01 });
  }
  layeredFill(ctx, [...left, ...right.reverse()], mix(col, [...PAINT.ink] as Rgb, 0.15), seed + 1, { passes: 3, alpha: 0.55, spread: W * 0.008 });
  applyGrain(ctx, W, height, 0.6);
  return tex;
}

/** A branching coral with spotted tips. Base at the bottom centre of the texture. */
export function paintCoral(seed: number, size = 240): Texture {
  const { tex, ctx } = makeTexture(size, size, 1.5);
  const r = new Rng(mixSeed(seed, 9));
  const col: Rgb = [...PAINT[r.pick(CORALS)]] as Rgb;
  const spot: Rgb = [...PAINT[r.pick(CORALS)]] as Rgb;
  const tips: Pt[] = [];
  const branch = (x: number, y: number, len: number, ang: number, w: number, depth: number): void => {
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    const mx = (x + ex) / 2 + r.wobble() * len * 0.15;
    const my = (y + ey) / 2;
    for (let k = 0; k < 3; k++) {
      ctx.strokeStyle = rgba(vary(col, r, 0.12), 0.45);
      ctx.lineWidth = w * r.range(0.85, 1.1);
      ctx.beginPath();
      ctx.moveTo(x + r.wobble() * w * 0.1, y);
      ctx.quadraticCurveTo(mx + r.wobble() * w * 0.15, my, ex + r.wobble() * w * 0.1, ey);
      ctx.stroke();
    }
    if (depth <= 0) {
      tips.push({ x: ex, y: ey });
      return;
    }
    const kids = r.int(2, 3);
    for (let i = 0; i < kids; i++) branch(ex, ey, len * r.range(0.6, 0.8), ang + (i - (kids - 1) / 2) * r.range(0.4, 0.7), w * 0.72, depth - 1);
  };
  branch(size / 2, size, size * 0.3, -Math.PI / 2 + r.wobble() * 0.2, size * 0.09, 3);
  // Rounded, blobby tips with spots.
  for (const [i, t] of tips.entries()) {
    layeredFill(ctx, blob(t.x, t.y, size * 0.035, size * 0.035, seed + i, 0.25, 7), col, seed + 100 + i, { passes: 2, alpha: 0.6, spread: 1 });
    if (r.chance(0.6)) layeredFill(ctx, blob(t.x, t.y, size * 0.015, size * 0.015, seed + 300 + i, 0.3, 6), spot, seed + 200 + i, { passes: 2, alpha: 0.6, spread: 0.5 });
  }
  applyGrain(ctx, size, size, 0.6);
  return tex;
}

/** A painted navy ground: large loose washes of slightly different blues, streaks and grain. */
export function paintBackdrop(w: number, h: number, seed: number): Texture {
  const { tex, ctx } = makeTexture(w, h, 1);
  const r = new Rng(seed);
  const navy: Rgb = [...PAINT.navy] as Rgb;
  ctx.fillStyle = rgba(navy, 1);
  ctx.fillRect(0, 0, w, h);
  const tints: Rgb[] = [[...PAINT.teal] as Rgb, [...PAINT.cobalt] as Rgb, [...PAINT.ink] as Rgb, [...PAINT.slate] as Rgb];
  for (let i = 0; i < 46; i++) {
    const s = Math.max(w, h) * r.range(0.08, 0.3);
    layeredFill(ctx, blob(r.float() * w, r.float() * h, s * r.range(1, 2), s * r.range(0.4, 0.8), seed + i, 0.4, 10, r.wobble() * 0.3), mix(navy, r.pick(tints), r.range(0.1, 0.35)), seed + 100 + i, {
      passes: 2,
      alpha: 0.18,
      spread: s * 0.05,
    });
  }
  ctx.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const y = r.float() * h;
    const x = r.float() * w;
    const len = w * r.range(0.1, 0.4);
    ctx.strokeStyle = rgba(mix(navy, r.pick(tints), 0.5), r.range(0.03, 0.08));
    ctx.lineWidth = r.range(6, 22);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len / 2, y + r.wobble() * 20, x + len, y + r.wobble() * 10);
    ctx.stroke();
  }
  applyGrain(ctx, w, h, 0.22);
  return tex;
}
