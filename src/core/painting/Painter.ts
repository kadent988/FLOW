/**
 * The procedural painter. Turns designs into hand-painted-looking images: irregular shapes smoothed
 * into curves (with a few hard knife corners), filled with solid, saturated colour, with pulled
 * ribbons of paint, dry-brush streaks, patterns inside the body and visible pigment grain. Nothing here
 * shines: only the paint trails (PaintTrail.ts) are wet. Worn paint (low health) is greyer and flaking.
 *
 * Everything is painted ONCE into an offscreen canvas ("baked") and reused every frame; nothing is
 * repainted while the game runs. Fish are then drawn bent along their spine with `drawBent`.
 */
import { bodyOutline, edgeFin, edgeY, eyePosition, pectoralFin, tailOutline, teeth, verticalExtent, type FishDesign, type Pt } from './FishDesign.js';
import { BRIGHTS, CORALS, PAINT, PLANTS, desaturate, glossLight, mix, rgba, richShade, type Rgb } from './Palette.js';
import { ribbon } from './PaintTrail.js';
import { Rng, mixSeed, mulberry32, noise1 } from './Random.js';

/** A baked image: `w` x `h` in logical units, stored at `res` pixels per unit. */
export interface Texture {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  res: number;
}

export function makeTexture(w: number, h: number, res: number): { tex: Texture; ctx: CanvasRenderingContext2D } {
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
export function grainTile(): HTMLCanvasElement {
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

/** A closed (or open) path through the points, smoothed into curves through their midpoints; `sharp` points stay corners. */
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
      if (p.sharp) {
        ctx.lineTo(p.x, p.y);
        ctx.lineTo(m.x, m.y);
      } else ctx.quadraticCurveTo(p.x, p.y, m.x, m.y);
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
    ...p,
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

/** Grain on healthy paint (worn paint has more). */
export const GRAIN = 0.6;

/**
 * Matte grit for a baked texture: the usual grain at full strength, then loose specks of dark and pale
 * pigment a unit or two across, only where there is paint. Done once when a texture is painted.
 */
export function grit(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, amount = 1): void {
  applyGrain(ctx, w, h, Math.min(1, GRAIN * 1.6 * amount));
  const r = new Rng(seed);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const n = Math.round(((w * h) / 260) * amount);
  for (let i = 0; i < n; i++) {
    const dark = r.chance(0.7);
    ctx.fillStyle = dark ? `rgba(0, 4, 10, ${r.range(0.12, 0.35)})` : `rgba(230, 225, 205, ${r.range(0.04, 0.1)})`;
    const s = r.range(0.7, 2.2);
    ctx.fillRect(r.float() * w, r.float() * h, s, s * r.range(0.5, 1.4));
  }
  ctx.restore();
}

/** Solid paint: one opaque pass and a second one not quite in register. */
export function solid(ctx: CanvasRenderingContext2D, pts: Pt[], color: Rgb, seed: number, unit: number): void {
  const r = new Rng(seed);
  ctx.fillStyle = rgba(color, 1);
  ctx.beginPath();
  smoothPath(ctx, pts);
  ctx.fill();
  ctx.fillStyle = rgba(vary(color, r, 0.06), 0.8);
  ctx.beginPath();
  smoothPath(ctx, jitter(pts, seed + 31, unit * 0.006));
  ctx.fill();
}

/** A pulled ribbon of paint, thick in the middle and wandering in width. */
export function pull(ctx: CanvasRenderingContext2D, line: Pt[], half: number, color: Rgb, seed: number, alpha = 1): void {
  const n = line.length - 1;
  ctx.fillStyle = rgba(color, alpha);
  ctx.beginPath();
  smoothPath(ctx, ribbon(line, (i) => half * Math.pow(Math.sin((Math.PI * (i + 0.35)) / (n + 0.7)), 0.7) * (1 + 0.45 * noise1(seed, i * 0.9))));
  ctx.fill();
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

  const body = toPx(bodyOutline(d));
  const tail = toPx(tailOutline(d));
  const edgeFins = d.fins.map((f) => toPx(edgeFin(d, f)));
  const pect = toPx(pectoralFin(d));
  /** Healthy paint is solid; worn paint is thin passes. */
  const lay = (pts: Pt[], col: Rgb, sd: number): void => {
    if (pts.length < 3) return;
    if (worn) layeredFill(ctx, pts, col, sd, { passes: 3, alpha: 0.5, spread });
    else solid(ctx, pts, col, sd, W);
  };

  // Fins behind the body.
  const finCol = c(d.fin);
  for (const [i, fin] of [tail, ...edgeFins].entries()) {
    if (fin.length < 3) continue;
    lay(fin, finCol, seed + 100 + i);
    ctx.save();
    ctx.beginPath();
    smoothPath(ctx, fin);
    ctx.clip();
    const r = new Rng(seed + 150 + i);
    const root = fin[0] as Pt;
    const far = fin[Math.floor(fin.length / 2)] as Pt;
    // A few pulled strokes fanning out, some of them skipping.
    for (let k = 0; k < (i === 0 ? 4 : 3); k++) {
      const end = { x: far.x + r.wobble() * W * 0.1, y: far.y + r.wobble() * W * 0.1 };
      const from = { x: root.x + (end.x - root.x) * r.range(0.1, 0.35), y: root.y + (end.y - root.y) * r.range(0.1, 0.35) };
      const bend = { x: (from.x + end.x) / 2 + r.wobble() * W * 0.015, y: (from.y + end.y) / 2 + r.wobble() * W * 0.015 };
      pull(ctx, [from, bend, end], W * r.range(0.002, 0.006), k % 2 ? glossLight(finCol, 0.4) : richShade(finCol, 0.35), seed + 170 + i * 5 + k, 0.55);
    }
    if (!worn && (full || layers >= 4)) {
      // Bright tips on the fins.
      ctx.fillStyle = rgba(c(d.accent), 0.9);
      ctx.beginPath();
      smoothPath(ctx, blob(far.x, far.y, W * 0.035, W * 0.022, seed + 160 + i, 0.5));
      ctx.fill();
    }
    ctx.restore();
  }

  // Body.
  lay(body, c(d.base), seed + 1);

  // Everything else on the body is clipped to it.
  ctx.save();
  ctx.beginPath();
  smoothPath(ctx, body);
  ctx.clip();
  const box = { x: d.tailLen * W, y: H / 2 - d.depth * W * 0.7, w: (1 - d.tailLen) * W, h: d.depth * W * 1.4 };
  /** A point inside the body: along 0..1 from tail to snout, across 0 (back) .. 1 (belly). */
  const inside = (along: number, across: number): Pt => {
    const x = d.tailLen + (1 - d.tailLen) * along;
    const top = edgeY(d, x, -1);
    return P({ x, y: top + (edgeY(d, x, 1) - top) * across });
  };
  const stripe = (from: number, to: number, across: number, sd: number, wander = 0.12): Pt[] =>
    Array.from({ length: 7 }, (_, i) => inside(from + ((to - from) * i) / 6, across + wander * noise1(sd, i * 0.4)));

  // The belly: a loose patch of its own colour with a torn upper edge.
  if (full && d.bellyColor) {
    const top = Array.from({ length: 15 }, (_, i) => ({ ...inside(i / 14, 0.66 + 0.14 * noise1(d.shapeSeed + 9, i * 0.5) + 0.1 * noise1(seed + 11, i * 1.7)), sharp: i % 4 === 2 }));
    ctx.fillStyle = rgba(c(d.bellyColor), worn ? 0.6 : 0.97);
    ctx.beginPath();
    smoothPath(ctx, [...top, { x: W * 1.05, y: H }, { x: 0, y: H }]);
    ctx.fill();
  }
  // Paint pulled along the body: rich along the back, light toward the belly.
  const pulls = new Rng(seed + 2);
  for (let i = 0; i < 2 + Math.round(3 * d.strokes); i++) {
    const back = i % 2 === 0;
    const from = pulls.range(0, 0.45);
    pull(ctx, stripe(from, from + pulls.range(0.25, 0.5), back ? pulls.range(0.08, 0.3) : pulls.range(0.6, 0.85), seed + 12 + i), d.depth * W * pulls.range(0.03, 0.09), back ? richShade(c(d.base), 0.28) : glossLight(c(d.base), 0.4), seed + 13 + i, worn ? 0.3 : 0.5);
  }

  const pattern = full ? d.pattern : layers >= 2 ? (d.pattern === 'none' ? 'dots' : d.pattern) : 'none';
  if (!full && layers >= 1 && pattern !== 'split') paintPattern(ctx, d, 'split', W, H, c, seed + 20, worn);
  if (pattern !== 'none') paintPattern(ctx, d, pattern, W, H, c, seed + 21, worn);
  if (!full && layers >= 3) {
    // Accent marks: small bright dabs flicked over the body.
    const r = new Rng(seed + 30);
    for (let i = 0; i < 9; i++) {
      const q = inside(r.range(0.12, 0.8), r.range(0.15, 0.8));
      const col = c(d.accent);
      ctx.fillStyle = rgba(col, worn ? 0.6 : 1);
      ctx.beginPath();
      smoothPath(ctx, blob(q.x, q.y, W * r.range(0.007, 0.02), W * r.range(0.005, 0.011), seed + 31 + i, 0.7, 7, r.wobble()));
      ctx.fill();
    }
  }

  // Dry brush: thin, skipping streaks along the body where the bristles ran out of paint.
  const dry = new Rng(seed + 45);
  for (let i = 0; i < 26; i++) {
    const from = dry.range(0, 0.85);
    const across = dry.range(0.05, 0.95);
    const line = stripe(from, Math.min(1, from + dry.range(0.06, 0.22)), across, seed + 46 + i, 0.04);
    pull(ctx, line, W * dry.range(0.0012, 0.0035), across < 0.5 === dry.chance(0.75) ? [24, 16, 60] : [255, 250, 230], seed + 49 + i, dry.range(0.1, 0.26));
  }
  ctx.restore();

  if (!full && layers >= 4 && !worn) {
    // A bright rim along the back.
    ctx.save();
    ctx.beginPath();
    smoothPath(ctx, body);
    ctx.clip();
    ctx.strokeStyle = rgba(d.accent, 0.95);
    ctx.lineWidth = W * 0.017;
    ctx.setLineDash([W * 0.21, W * 0.025, W * 0.12, W * 0.04]);
    ctx.beginPath();
    smoothPath(ctx, body.slice(0, Math.floor(body.length / 2) - 2), false);
    ctx.stroke();
    ctx.restore();
  }
  if (worn) dryEdge(ctx, body, c(d.base), W * 0.006, seed + 5);

  if (d.form === 'shark') {
    // Gill slits.
    for (let i = 0; i < 4; i++) {
      const at = 0.66 + i * 0.026;
      pull(ctx, [0.3, 0.42, 0.54, 0.64].map((k) => { const g = inside(at, k); return { x: g.x - Math.abs(k - 0.47) * W * 0.03, y: g.y }; }), W * 0.0026, richShade(c(d.base), 0.75), seed + 200 + i, 0.9);
    }
  }

  // Teeth, for fish that have a real mouth: pale, so an open mouth shows against any water.
  for (const t of teeth(d)) {
    ctx.fillStyle = rgba(worn ? PAINT_CREAM : PAINT_WHITE, 1);
    ctx.beginPath();
    smoothPath(ctx, toPx(t));
    ctx.fill();
  }

  // Side fin over the body.
  lay(pect, c(mix(d.fin, d.base, 0.15)), seed + 6);

  // Eye. Predators: white with a red pupil. Everyone else: a tiny black dot.
  const e = P(eyePosition(d));
  const er = d.eye * W;
  const dab = (rx: number, ry: number, col: Rgb, sd: number, x = e.x, y = e.y): void => {
    ctx.fillStyle = rgba(col, 1);
    ctx.beginPath();
    smoothPath(ctx, blob(x, y, rx, ry, sd, 0.3, 8));
    ctx.fill();
  };
  if (d.role === 'predator') {
    dab(er * 1.25, er * 1.1, worn ? PAINT_CREAM : PAINT_WHITE, seed + 7);
    dab(er * 0.68, er * 0.72, [...PAINT.red] as Rgb, seed + 9, e.x + er * 0.2);
  } else {
    // On dark paint the dot sits on a touch of lighter paint so it can still be seen.
    const lum = (0.3 * d.base[0] + 0.59 * d.base[1] + 0.11 * d.base[2]) / 255;
    if (lum < 0.45) dab(er * 2.1, er * 1.8, glossLight(c(d.base), 0.45), seed + 7);
    dab(er * 1.1, er, [12, 10, 18], seed + 9);
  }

  if (worn) {
    flake(ctx, W, H, [body, tail, ...edgeFins], seed + 50);
    applyGrain(ctx, W, H, 0.9);
  } else applyGrain(ctx, W, H, GRAIN);
  return tex;
}

const PAINT_WHITE: Rgb = [...PAINT.white] as Rgb;
const PAINT_CREAM: Rgb = [...PAINT.cream] as Rgb;

/** The colour areas inside the body. Solid paint with torn, uneven edges; worn paint is thinner. */
function paintPattern(ctx: CanvasRenderingContext2D, d: FishDesign, kind: string, W: number, H: number, c: (x: Rgb) => Rgb, seed: number, worn: boolean): void {
  const r = new Rng(seed);
  const x0 = d.tailLen * W;
  const x1 = W;
  const mid = (x: number): number => H / 2 + ((edgeY(d, x / W, -1) + edgeY(d, x / W, 1)) / 2) * W;
  const col = c(d.second);
  const alpha = worn ? 0.55 : 0.98;
  const fill = (pts: Pt[], color: Rgb): void => {
    ctx.fillStyle = rgba(color, alpha);
    ctx.beginPath();
    smoothPath(ctx, pts);
    ctx.fill();
  };
  switch (kind) {
    case 'split': {
      // The back painted in the second colour down to a torn line.
      const n = 16;
      const pts: Pt[] = [];
      for (let i = 0; i <= n; i++) {
        const x = x0 - W * 0.05 + ((x1 - x0 + W * 0.1) * i) / n;
        const tear = 0.2 * noise1(seed, i * 0.45) + 0.1 * noise1(seed + 3, i * 1.6);
        pts.push({ x, y: mid(Math.min(x, W)) + d.depth * W * (-0.04 + tear), sharp: r.chance(0.25) });
      }
      pts.push({ x: x1 + W * 0.05, y: 0 }, { x: x0 - W * 0.05, y: 0 });
      fill(pts, col);
      break;
    }
    case 'stripes':
    case 'chevrons': {
      const n = d.patternCount;
      for (let i = 0; i < n; i++) {
        const cx = x0 + (x1 - x0) * (0.1 + (0.72 * (i + 0.5)) / n) + r.wobble() * W * 0.02;
        const reach = d.depth * W * 0.8;
        // Some stripes stop short, as if the brush was lifted.
        const from = -reach * r.range(0.6, 1);
        const to = reach * (r.chance(0.3) ? r.range(0, 0.4) : 1);
        const lean = r.wobble() * W * 0.05;
        const line: Pt[] = [];
        for (let k = 0; k <= 9; k++) {
          const t = k / 9;
          const v = kind === 'chevrons' ? (Math.abs(t - 0.5) * 0.09 - 0.02) * W : 0;
          // Chevrons wriggle; stripes wander.
          const wob = noise1(seed + i, k * (kind === 'chevrons' ? 1.3 : 0.6)) * W * (kind === 'chevrons' ? 0.014 : 0.012);
          line.push({ x: cx + lean * (t - 0.5) - v + wob, y: mid(Math.max(x0, Math.min(W * 0.97, cx))) + from + (to - from) * t });
        }
        const w = W * r.range(0.005, kind === 'chevrons' ? 0.013 : 0.024);
        fill(ribbon(line, (k) => w * (1 + 0.6 * noise1(seed + 40 + i, k * 0.8))), kind === 'stripes' && r.chance(0.4) ? c(d.accent) : col);
      }
      break;
    }
    case 'dots': {
      const n = d.patternCount * 3;
      for (let i = 0; i < n; i++) {
        const x = x0 + (x1 - x0) * r.range(0.05, 0.82);
        const s = W * (r.chance(0.2) ? r.range(0.025, 0.045) : r.range(0.006, 0.02));
        fill(blob(x, mid(x) + r.wobble() * d.depth * W * 0.42, s * r.range(0.9, 1.6), s * r.range(0.6, 1), seed + 30 + i, 0.6, 8, r.wobble()), r.chance(0.7) ? col : c(d.accent));
      }
      break;
    }
    case 'blotches': {
      const n = Math.max(2, Math.round(d.patternCount / 1.6));
      for (let i = 0; i < n; i++) {
        const x = x0 + (x1 - x0) * r.range(0.08, 0.8);
        const s = W * r.range(0.035, 0.1);
        const pts = blob(x, mid(x) + r.wobble() * d.depth * W * 0.4, s * r.range(1.1, 2), s * r.range(0.5, 1), seed + 70 + i, 0.75, 12, r.wobble() * 0.6);
        fill(pts.map((q) => (r.chance(0.25) ? { ...q, sharp: true } : q)), i === 0 ? c(d.accent) : col);
      }
      break;
    }
    case 'band': {
      const thick = d.depth * W * r.range(0.07, 0.16);
      const line: Pt[] = [];
      for (let k = 0; k <= 12; k++) {
        const x = x0 - W * 0.02 + ((x1 - x0) * k) / 12;
        line.push({ x, y: mid(Math.max(x0, x)) + d.depth * W * (-0.05 + 0.13 * noise1(seed, k * 0.5)) });
      }
      fill(ribbon(line, (k) => thick * (1 + 0.65 * noise1(seed + 5, k * 0.7))), col);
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
 * each slice is placed along its segment. Slices overlap a little so no seams show. `thick` makes
 * the fish deeper (or thinner) without changing its length.
 */
export function drawBent(ctx: CanvasRenderingContext2D, tex: Texture, spine: Spine, alpha = 1, subdivide = 3, thick = 1): void {
  if (spine.pts.length < 2 || alpha <= 0.01) return;
  // Slices are kept at least about 16 device pixels long: small or distant fish use fewer of them.
  const m = ctx.getTransform();
  const px = Math.hypot(m.a, m.b) || 1;
  const { pts, cum } = resample(subdivide > 1 ? smoothSpine(spine.pts, subdivide) : spine.pts, 16 / px);
  const n = pts.length;
  const total = cum[n - 1] as number;
  if (n < 2 || total <= 0) return;
  const k = total / tex.w; // world units per texture unit
  const res = tex.res;
  // Where the spine turns sharply, slices overlap more so the outside of the bend does not open up.
  const dir = (j: number): number => {
    const a = pts[Math.max(0, Math.min(n - 2, j))] as Pt;
    const b = pts[Math.max(0, Math.min(n - 2, j)) + 1] as Pt;
    return Math.atan2(a.y - b.y, a.x - b.x);
  };
  const turn = (j: number): number => {
    const t = Math.abs(dir(j) - dir(j - 1)) % (Math.PI * 2);
    return Math.min(0.5, t > Math.PI ? Math.PI * 2 - t : t);
  };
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
    const sx0 = Math.max(0, xb - Math.max(2, turn(j + 1) * tex.h * 0.28));
    const sx1 = Math.min(tex.w, xa + Math.max(2, turn(j) * tex.h * 0.28));
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(Math.atan2(a.y - b.y, a.x - b.x));
    ctx.scale(seg / sw, spine.facing * k * thick);
    ctx.drawImage(tex.canvas, sx0 * res, 0, (sx1 - sx0) * res, tex.h * res, sx0 - xb, -tex.h / 2, sx1 - sx0, tex.h);
    ctx.restore();
  }
  ctx.restore();
}

/** Points along a line no closer than `minStep` (except the ends), with their distance along it. */
function resample(pts: Pt[], minStep: number): { pts: Pt[]; cum: number[] } {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push((cum[i - 1] as number) + Math.hypot((pts[i] as Pt).x - (pts[i - 1] as Pt).x, (pts[i] as Pt).y - (pts[i - 1] as Pt).y));
  const total = cum[cum.length - 1] as number;
  const want = Math.max(2, Math.min(pts.length, Math.floor(total / minStep) + 1));
  if (want >= pts.length) return { pts, cum };
  const out: Pt[] = [pts[0] as Pt];
  const outCum = [0];
  let j = 1;
  for (let k = 1; k < want - 1; k++) {
    const d = (total * k) / (want - 1);
    while (j < pts.length - 1 && (cum[j] as number) < d) j++;
    const a = pts[j - 1] as Pt;
    const b = pts[j] as Pt;
    const t = ((d - (cum[j - 1] as number)) / ((cum[j] as number) - (cum[j - 1] as number) || 1));
    out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    outCum.push(d);
  }
  out.push(pts[pts.length - 1] as Pt);
  outCum.push(total);
  return { pts: out, cum: outCum };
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
    solid(ctx, blob(lx, ly, len * 0.55, len * r.range(0.16, 0.28), seed + 40 + i, 0.4, 11, ang), i % 2 ? col2 : col, seed + 60 + i, W);
  }
  solid(ctx, [...left, ...right.reverse()], richShade(col, 0.15), seed + 1, W);
  applyGrain(ctx, W, height, GRAIN);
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
      ctx.strokeStyle = rgba(k === 0 ? col : vary(col, r, 0.06), k === 0 ? 1 : 0.6);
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
    layeredFill(ctx, blob(t.x, t.y, size * 0.035, size * 0.035, seed + i, 0.25, 7), col, seed + 100 + i, { passes: 2, alpha: 1, spread: 1, shift: 0.05 });
    if (r.chance(0.6)) layeredFill(ctx, blob(t.x, t.y, size * 0.015, size * 0.015, seed + 300 + i, 0.3, 6), spot, seed + 200 + i, { passes: 2, alpha: 1, spread: 0.5, shift: 0.05 });
  }
  applyGrain(ctx, size, size, GRAIN);
  return tex;
}

/** A painted navy ground: large loose washes of slightly different blues, streaks and grain. */
export function paintBackdrop(w: number, h: number, seed: number): Texture {
  const { tex, ctx } = makeTexture(w, h, 1);
  const r = new Rng(seed);
  const navy: Rgb = [...PAINT.navy] as Rgb;
  ctx.fillStyle = rgba(navy, 1);
  ctx.fillRect(0, 0, w, h);
  const tints: Rgb[] = [[...PAINT.teal] as Rgb, [...PAINT.cobalt] as Rgb, [...PAINT.ink] as Rgb, [...PAINT.cobalt] as Rgb];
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
  applyGrain(ctx, w, h, 0.05);
  return tex;
}
