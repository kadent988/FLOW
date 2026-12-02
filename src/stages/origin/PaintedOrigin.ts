/**
 * TEST LOOK (proposal): ORIGIN painted in HUNT's style, leaning more on the second reference (shiny,
 * saturated blue enamel pours). The background is two baked tiles of poured paint, with the round
 * "cells" that real paint pours make; cells, enemies and food are grainy matte paint drawn live, so they
 * keep their wobble and stretch. The older look stays in CellRenderer.ts / EnemyRenderer.ts (key P).
 *
 * Expression only: nothing here changes the rules.
 */
import type { Pt } from '../../core/painting/FishDesign.js';
import { GRAIN, blob, grainTile, grit, makeTexture, smoothPath, type Texture } from '../../core/painting/Painter.js';
import { ribbon } from '../../core/painting/PaintTrail.js';
import { PAINT, desaturate, mix, rgba, type PaintName, type Rgb } from '../../core/painting/Palette.js';
import { Rng, noise1 } from '../../core/painting/Random.js';
import type { CellDrawOptions } from './CellRenderer.js';
import type { Cell, Enemy } from './OriginSim.js';

const P = (n: PaintName): Rgb => [...PAINT[n]] as Rgb;

/** Deep blue under everything. */
export const ORIGIN_BASE: Rgb = [12, 24, 78];
const ULTRA: Rgb = [34, 52, 188];
const DEEP_BLUE: Rgb = [18, 34, 120];
const PALE_BLUE: Rgb = [120, 170, 246];

/** Where the light comes from (top left): the pale side of a pour, the lighter dab on a drop of food. */
const LIGHT_X = -0.38;
const LIGHT_Y = -0.42;

// --- Background: poured enamel --------------------------------------------------------------------

/** Size of the tile being painted (units); the far layer uses a bigger tile so it repeats less visibly. */
const TILES = [2000, 1200];
let TILE = 1200;
/** Baked background tiles, one per layer, and the size they were painted for. */
const tiles: ({ key: string; tex: Texture; pattern: CanvasPattern | null } | undefined)[] = [];
/** Largest tile side in pixels; above this the tile is stretched instead (slower without a GPU). */
const MAX_TILE_PX = 2048;

/** Draw something nine times, shifted by a tile each way, so the tile repeats without seams. */
function wrap2(draw: (dx: number, dy: number) => void): void {
  for (const dx of [-TILE, 0, TILE]) for (const dy of [-TILE, 0, TILE]) draw(dx, dy);
}

function shifted(pts: Pt[], dx: number, dy: number): Pt[] {
  return pts.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy }));
}

/** A line that wanders like paint flowing across a tilted canvas. */
function flowLine(r: Rng, seed: number, steps: number, stepLen: number): Pt[] {
  let x = r.float() * TILE;
  let y = r.float() * TILE;
  let a = r.float() * Math.PI * 2;
  const out: Pt[] = [{ x, y }];
  for (let i = 0; i < steps; i++) {
    a += noise1(seed, i * 0.22) * 0.35;
    x += Math.cos(a) * stepLen;
    y += Math.sin(a) * stepLen;
    out.push({ x, y });
  }
  return out;
}

/** A pour: a wide ribbon of one colour, a paler dry streak along one side, and sometimes a lace of round cells. */
function pour(ctx: CanvasRenderingContext2D, r: Rng, seed: number, c: Rgb, half: number, cellsToo: boolean): void {
  const line = flowLine(r, seed, r.int(10, 22), r.range(30, 55));
  const n = line.length - 1;
  const width = (i: number): number => half * Math.pow(Math.sin((Math.PI * (i + 0.4)) / (n + 0.8)), 0.6) * (1 + 0.4 * noise1(seed + 3, i * 0.7));
  const body = ribbon(line, width);
  // The sheen sits on the side toward the light.
  const sheenLine = line.map((p, i) => {
    const a = line[Math.max(0, i - 1)] as Pt;
    const b = line[Math.min(n, i + 1)] as Pt;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    let nx = -(b.y - a.y) / l;
    let ny = (b.x - a.x) / l;
    if (nx * LIGHT_X + ny * LIGHT_Y < 0) {
      nx = -nx;
      ny = -ny;
    }
    return { x: p.x + nx * width(i) * 0.55, y: p.y + ny * width(i) * 0.55 };
  });
  const sheen = ribbon(sheenLine, (i) => width(i) * 0.12 * (1 + 0.8 * noise1(seed + 9, i * 1.3)) * (i > 1 && i < n - 1 ? 1 : 0.2));
  const holes: { x: number; y: number; s: number; k: number }[] = [];
  if (cellsToo) {
    const count = r.int(6, 18);
    for (let k = 0; k < count; k++) {
      const p = line[r.int(1, Math.max(1, n - 1))] as Pt;
      holes.push({ x: p.x + r.wobble() * half * 0.6, y: p.y + r.wobble() * half * 0.6, s: r.range(3, 14), k });
    }
  }
  const lace = r.pick([P('white'), PALE_BLUE, P('sky'), P('navy')]);
  wrap2((dx, dy) => {
    const box = 60 * 22 + half;
    if (line[0]!.x + dx > TILE + box || line[0]!.x + dx < -box || line[0]!.y + dy > TILE + box || line[0]!.y + dy < -box) return;
    ctx.fillStyle = rgba(c, 1);
    ctx.beginPath();
    smoothPath(ctx, shifted(body, dx, dy));
    ctx.fill();
    ctx.fillStyle = rgba(mix(c, [190, 196, 200], 0.22), 0.4);
    ctx.beginPath();
    smoothPath(ctx, shifted(sheen, dx, dy));
    ctx.fill();
    for (const h of holes) {
      ctx.fillStyle = rgba(lace, 0.85);
      ctx.beginPath();
      smoothPath(ctx, blob(h.x + dx, h.y + dy, h.s * 1.35, h.s * 1.2, seed + h.k, 0.3, 8));
      ctx.fill();
      ctx.fillStyle = rgba(mix(c, P('navy'), 0.35), 1);
      ctx.beginPath();
      smoothPath(ctx, blob(h.x + dx + h.s * 0.1, h.y + dy, h.s, h.s * 0.9, seed + 50 + h.k, 0.3, 8));
      ctx.fill();
    }
  });
}

function pourTile(layer: number, res: number): Texture {
  TILE = TILES[layer] ?? 1200;
  // A whole number of pixels across, so the pattern wraps without a seam.
  const { tex, ctx } = makeTexture(TILE, TILE, Math.max(64, Math.round(TILE * res)) / TILE);
  const r = new Rng(6100 + layer * 97);
  if (layer === 0) {
    ctx.fillStyle = rgba(ORIGIN_BASE, 1);
    ctx.fillRect(0, 0, TILE, TILE);
    const colours: Rgb[] = [P('cobalt'), ULTRA, DEEP_BLUE, P('navy'), mix(P('sky'), DEEP_BLUE, 0.45), P('slate'), [24, 64, 160]];
    for (let i = 0; i < 95; i++) pour(ctx, r, 6200 + i * 13, desaturate(r.pick(colours), 0.2), r.range(30, 110), r.chance(0.3));
    // Far away: pushed back into the deep blue.
    ctx.fillStyle = rgba(ORIGIN_BASE, 0.62);
    ctx.fillRect(0, 0, TILE, TILE);
    grit(ctx, TILE, TILE, 6101, 0.9);
  } else {
    const colours: Rgb[] = [P('cobalt'), ULTRA, PALE_BLUE, P('sky'), DEEP_BLUE];
    for (let i = 0; i < 6; i++) pour(ctx, r, 6900 + i * 17, desaturate(mix(r.pick(colours), ORIGIN_BASE, 0.62), 0.2), r.range(10, 26), false);
    grit(ctx, TILE, TILE, 6102, 0.9);
  }
  return tex;
}

/** The background in screen space: a far pour tile and a sparse near one, each with its own parallax. */
export function paintedOriginBackground(ctx: CanvasRenderingContext2D, w: number, h: number, camX: number, camY: number, scale: number): void {
  // Device pixels per CSS pixel right now (screen density times the automatic resolution).
  const px = Math.abs(ctx.getTransform().a) || 1;
  for (const [layer, parallax, size] of [
    [0, 0.12, 0.75],
    [1, 0.4, 1.3],
  ] as [number, number, number][]) {
    const units = (TILES[layer] ?? 1200) * size;
    // Painted at exactly the size it is shown, so the pattern is copied, not stretched.
    const side = Math.max(64, Math.min(MAX_TILE_PX, Math.round(units * scale * px)));
    const key = `${side}`;
    let t = tiles[layer];
    if (!t || t.key !== key) {
      const tex = pourTile(layer, side / (TILES[layer] ?? 1200));
      t = { key, tex, pattern: ctx.createPattern(tex.canvas, 'repeat') };
      tiles[layer] = t;
    }
    if (!t.pattern) continue;
    // A repeating pattern wraps cleanly at the tile edges (no seams); shifts are whole device pixels.
    // Drawn in raw device pixels with whole-pixel shifts, so it is a straight copy at any resolution.
    const k = side < MAX_TILE_PX ? 1 : (units * scale * px) / t.tex.canvas.width;
    t.pattern.setTransform(new DOMMatrix([k, 0, 0, k, Math.round(-camX * parallax * px), Math.round(-camY * parallax * px)]));
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = t.pattern;
    ctx.fillRect(0, 0, Math.ceil(w * px), Math.ceil(h * px));
    ctx.restore();
  }
}

// --- Grain ----------------------------------------------------------------------------------------

let grainPattern: CanvasPattern | null = null;
let grainFor: CanvasRenderingContext2D | null = null;

/**
 * The painter's grain laid over a shape drawn live, the way HUNT's baked fish have it. The grain is
 * pinned to the shape (it moves with it, it does not swim) and drawn one grain pixel per screen pixel.
 */
function grainOver(ctx: CanvasRenderingContext2D, pts: Pt[], x: number, y: number, size: number, strength = GRAIN): void {
  if (grainFor !== ctx) {
    grainPattern = ctx.createPattern(grainTile(), 'repeat');
    grainFor = ctx;
  }
  if (!grainPattern) return;
  const m = ctx.getTransform();
  // Too small on screen for grain to show.
  if (size * Math.hypot(m.a, m.b) < 7) return;
  const a = Math.hypot(m.a, m.b) || 1;
  // One grain pixel per screen pixel, its corner on a whole screen pixel (a plain copy, no resampling).
  const tx = (Math.round(m.a * x + m.c * y + m.e) - m.e) / a;
  const ty = (Math.round(m.b * x + m.d * y + m.f) - m.f) / a;
  grainPattern.setTransform(new DOMMatrix([1 / a, 0, 0, 1 / a, tx, ty]));
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * strength;
  ctx.fillStyle = grainPattern;
  ctx.beginPath();
  smoothPath(ctx, pts);
  ctx.fill();
  ctx.globalAlpha = was;
}

// --- Cells ---------------------------------------------------------------------------------------

const POINTS = 22;
const MEMBRANE: Rgb = P('cream');
const BODY: Rgb = P('turquoise');

/** The player's cells as grainy paint: a cream skin, turquoise body, painted parts inside. */
export function paintedCell(ctx: CanvasRenderingContext2D, cell: Cell, o: CellDrawOptions): void {
  const hunger = cell.isMain ? 0 : cell.hunger;
  const alpha = cell.alpha * (1 - 0.45 * hunger);
  if (alpha <= 0.01) return;
  const r = cell.radius * (1 - 0.12 * hunger) * (1 + 0.06 * o.readyPulse);
  const t = o.time * (1 + 2.5 * hunger * hunger) + cell.id * 1.7;
  const stretch = 1 + 0.5 * o.stretch;
  const squeeze = 1 / Math.sqrt(stretch);
  const cos = Math.cos(o.heading);
  const sin = Math.sin(o.heading);
  const place = (lx: number, ly: number): Pt => {
    const px = lx * stretch;
    const py = ly * squeeze;
    return { x: cell.x + px * cos - py * sin, y: cell.y + px * sin + py * cos };
  };
  // A hungry cell's paint goes grey and thin.
  const tone = (c: Rgb): Rgb => desaturate(c, 0.75 * hunger);

  ctx.save();
  ctx.globalAlpha = alpha;
  const outline = (k: number, seed: number): Pt[] => {
    const pts: Pt[] = [];
    for (let i = 0; i < POINTS; i++) {
      const a = (i / POINTS) * Math.PI * 2;
      const w = k * (1 + 0.05 * Math.sin(t * 2.1 + a * 3) + 0.03 * Math.sin(t * 3.3 - a * 5) + 0.035 * noise1(cell.id * 7 + seed, i * 0.8));
      pts.push(place(Math.cos(a) * r * w, Math.sin(a) * r * w));
    }
    return pts;
  };
  // A dark rim under the skin, so the cell reads on any part of the pour.
  ctx.fillStyle = rgba(P('navy'), 0.55);
  ctx.beginPath();
  smoothPath(ctx, outline(1.1, 1));
  ctx.fill();
  const skin = outline(1, 2);
  ctx.fillStyle = rgba(tone(cell.isMain ? MEMBRANE : mix(MEMBRANE, BODY, 0.2)), 1);
  ctx.beginPath();
  smoothPath(ctx, skin);
  ctx.fill();
  // The body, not quite in register with the skin.
  const off = place(r * 0.04, -r * 0.03);
  ctx.save();
  ctx.translate(off.x - cell.x, off.y - cell.y);
  ctx.fillStyle = rgba(tone(cell.isMain ? BODY : mix(BODY, P('teal'), 0.25)), 1);
  ctx.beginPath();
  smoothPath(ctx, outline(0.8, 3));
  ctx.fill();
  ctx.restore();

  insides(ctx, cell, r, o, t, place, tone);
  grainOver(ctx, skin, cell.x, cell.y, r, GRAIN * (1 + hunger));
  ctx.restore();
}

function insides(ctx: CanvasRenderingContext2D, cell: Cell, r: number, o: CellDrawOptions, t: number, place: (x: number, y: number) => Pt, tone: (c: Rgb) => Rgb): void {
  const level = Math.min(4, Math.max(0, o.level));
  const id = cell.id;
  const cosH = Math.cos(o.heading);
  const sinH = Math.sin(o.heading);
  const lag = (cell.vx * cosH + cell.vy * sinH) * 0.012;

  if (level >= 4) {
    // Cilia: short pulled strokes of cream around the skin.
    ctx.fillStyle = rgba(tone(MEMBRANE), 0.9);
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2;
      const sway = Math.sin(t * 3 + i) * 0.2;
      const a0 = place(Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98);
      const a1 = place(Math.cos(a + sway) * r * 1.28, Math.sin(a + sway) * r * 1.28);
      ctx.beginPath();
      smoothPath(ctx, ribbon([a0, { x: (a0.x + a1.x) / 2, y: (a0.y + a1.y) / 2 }, a1], (k) => r * 0.035 * [1, 0.7, 0.15][k]!));
      ctx.fill();
    }
  }
  if (level >= 3) {
    // Folds: two ribbons of cobalt paint curling around the nucleus.
    ctx.fillStyle = rgba(tone(P('cobalt')), 0.9);
    for (let k = 0; k < 2; k++) {
      const line: Pt[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI * 1.3 + k * Math.PI + t * 0.15;
        const d = r * (0.5 + 0.06 * Math.sin(i * 1.3 + t * 1.5));
        line.push(place(Math.cos(a) * d, Math.sin(a) * d));
      }
      ctx.beginPath();
      smoothPath(ctx, ribbon(line, (i) => r * 0.05 * Math.sin((Math.PI * (i + 0.5)) / 11) * (1 + 0.4 * noise1(id + k, i))));
      ctx.fill();
    }
  }
  if (level >= 2) {
    for (let k = 0; k < 2; k++) {
      const a = k * 3.1 + t * 0.12 + id;
      const p = place(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
      ctx.fillStyle = rgba(tone(PALE_BLUE), 1);
      ctx.beginPath();
      smoothPath(ctx, blob(p.x, p.y, r * 0.17, r * 0.15, id * 5 + k, 0.25, 8));
      ctx.fill();
    }
  }
  if (level >= 1) {
    const count = 2 + level;
    for (let k = 0; k < count; k++) {
      const a = k * 2.1 + t * (0.22 + k * 0.03) + id * 0.5;
      const d = r * (0.42 + (0.2 * ((k * 3) % 4)) / 4);
      const p = place(Math.cos(a) * d, Math.sin(a) * d);
      ctx.fillStyle = rgba(tone(P('orange')), 1);
      ctx.beginPath();
      smoothPath(ctx, blob(p.x, p.y, r * 0.14, r * 0.07, id * 11 + k, 0.25, 8, a + 1));
      ctx.fill();
      ctx.fillStyle = rgba(tone(P('vermilion')), 1);
      ctx.beginPath();
      smoothPath(ctx, blob(p.x, p.y, r * 0.08, r * 0.022, id * 11 + k + 5, 0.3, 6, a + 1));
      ctx.fill();
    }
  }
  ctx.fillStyle = rgba(tone(P('lemon')), 1);
  for (let k = 0; k < 4; k++) {
    const a = k * 1.9 + t * 0.3 + id;
    const d = r * (0.55 + (0.2 * ((k * 7) % 5)) / 5);
    const p = place(Math.cos(a) * d, Math.sin(a) * d);
    ctx.beginPath();
    smoothPath(ctx, blob(p.x, p.y, r * 0.06 + 0.8 * o.scale, r * 0.05 + 0.8 * o.scale, id + k * 3, 0.3, 6));
    ctx.fill();
  }
  // The nucleus: a dab of plum with a cobalt heart, lagging behind motion.
  const n = place(-lag * 0.4, 0);
  const nr = r * (0.3 + 0.03 * level);
  ctx.fillStyle = rgba(tone(P('plum')), 1);
  ctx.beginPath();
  smoothPath(ctx, blob(n.x, n.y, nr, nr * 0.92, id * 3 + 1, 0.18, 9, t * 0.1));
  ctx.fill();
  ctx.fillStyle = rgba(tone(level >= 4 ? P('pink') : P('cobalt')), 1);
  ctx.beginPath();
  smoothPath(ctx, blob(n.x + nr * 0.12, n.y + nr * 0.08, nr * 0.5, nr * 0.45, id * 3 + 2, 0.25, 8));
  ctx.fill();
}

// --- Wakes -----------------------------------------------------------------------------------------

/** Behind a moving cell: a short tapering ribbon of poured paint that thins away (it does not fade). */
export function paintedWake(ctx: CanvasRenderingContext2D, pts: readonly { x: number; y: number }[], radius: number, isMain: boolean, id: number): void {
  if (pts.length < 3) return;
  const n = pts.length - 1;
  const half = (i: number): number => radius * (isMain ? 0.42 : 0.3) * Math.pow(i / n, 1.6) * (1 + 0.35 * noise1(id * 13, i * 0.6));
  ctx.fillStyle = rgba(isMain ? mix(BODY, ORIGIN_BASE, 0.25) : mix(BODY, ORIGIN_BASE, 0.45), 0.9);
  ctx.beginPath();
  smoothPath(ctx, ribbon(pts as Pt[], half));
  ctx.fill();
}

// --- Enemies ---------------------------------------------------------------------------------------

/**
 * Prey: soft pink blobs with a yellow yolk. Hunters: dark spiky paint with a hot streak inside and a
 * white eye with a red pupil, like HUNT's predators (danger reads from the spikes and the eye, not colour).
 */
export function paintedEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number, scale: number): void {
  if (e.alpha <= 0.01) return;
  const r = e.radius * (1 + 0.1 * e.pulse);
  const heading = Math.atan2(e.vy, e.vx);
  const t = time * (e.kind === 'hunter' ? 1.6 : 2.4) + e.id * 1.3;
  ctx.save();
  ctx.globalAlpha = e.alpha;
  if (e.kind === 'prey') {
    const pts: Pt[] = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const w = 1 + 0.08 * Math.sin(t * 2 + a * 3) + 0.06 * noise1(e.id, i);
      pts.push({ x: e.x + Math.cos(a) * r * w, y: e.y + Math.sin(a) * r * w });
    }
    ctx.fillStyle = rgba(P('navy'), 0.45);
    ctx.beginPath();
    smoothPath(ctx, pts.map((p) => ({ x: e.x + (p.x - e.x) * 1.12, y: e.y + (p.y - e.y) * 1.12 })));
    ctx.fill();
    ctx.fillStyle = rgba(P('pink'), 1);
    ctx.beginPath();
    smoothPath(ctx, pts);
    ctx.fill();
    ctx.fillStyle = rgba(P('yellow'), 1);
    ctx.beginPath();
    smoothPath(ctx, blob(e.x + r * 0.05, e.y + r * 0.04, r * 0.34, r * 0.3, e.id, 0.25, 7));
    ctx.fill();
    grainOver(ctx, pts, e.x, e.y, r);
  } else {
    const pulse = 0.5 + 0.5 * Math.sin(t);
    const spikes = 12;
    const pts: Pt[] = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2 + heading * 0.2 + time * 0.15;
      const long = i % 2 === 0;
      const len = long ? r * (1.22 + 0.08 * Math.sin(t * 1.5 + i) + 0.08 * noise1(e.id, i)) : r * 0.9;
      pts.push({ x: e.x + Math.cos(a) * len, y: e.y + Math.sin(a) * len, sharp: long });
    }
    ctx.fillStyle = rgba(P('ink'), 1);
    ctx.beginPath();
    smoothPath(ctx, pts);
    ctx.fill();
    ctx.fillStyle = rgba(P('plum'), 1);
    ctx.beginPath();
    smoothPath(ctx, blob(e.x, e.y, r * 0.82, r * 0.78, e.id + 3, 0.2, 10));
    ctx.fill();
    // A hot streak inside that glows up as it pulses.
    ctx.fillStyle = rgba(mix(P('vermilion'), P('plum'), 0.6 - 0.6 * pulse), 1);
    ctx.beginPath();
    smoothPath(ctx, blob(e.x - r * 0.1, e.y + r * 0.15, r * 0.5, r * 0.2, e.id + 4, 0.35, 9, heading + 0.4));
    ctx.fill();
    // The eye looks where it is going.
    const ex = e.x + Math.cos(heading) * r * 0.42;
    const ey = e.y + Math.sin(heading) * r * 0.42;
    ctx.fillStyle = rgba(P('white'), 1);
    ctx.beginPath();
    smoothPath(ctx, blob(ex, ey, r * 0.22, r * 0.2, e.id + 5, 0.15, 8));
    ctx.fill();
    ctx.fillStyle = rgba(P('red'), 1);
    ctx.beginPath();
    ctx.arc(ex + Math.cos(heading) * r * 0.06, ey + Math.sin(heading) * r * 0.06, Math.max(1.2 * scale, r * 0.09), 0, Math.PI * 2);
    ctx.fill();
    grainOver(ctx, pts, e.x, e.y, r);
  }
  ctx.restore();
}

// --- Food ------------------------------------------------------------------------------------------

/** Each nutrient keeps its own shape while it drifts. */
const seeds = new WeakMap<object, number>();
let nextSeed = 1;

/** A nutrient: a matte drop of yellow on a dark rim, gently swelling. */
export function paintedNutrient(ctx: CanvasRenderingContext2D, n: { x: number; y: number; phase: number }, r: number): void {
  let seed = seeds.get(n);
  if (seed === undefined) {
    seed = nextSeed++;
    seeds.set(n, seed);
  }
  const { x, y, phase } = n;
  const pulse = 1 + 0.15 * Math.sin(phase * 3);
  const s = r * 1.5 * pulse;
  ctx.fillStyle = rgba(P('navy'), 0.6);
  ctx.beginPath();
  smoothPath(ctx, blob(x, y, s * 1.3, s * 1.25, seed, 0.2, 7));
  ctx.fill();
  ctx.fillStyle = rgba(seed % 3 === 0 ? P('orange') : P('yellow'), 1);
  ctx.beginPath();
  smoothPath(ctx, blob(x, y, s, s * 0.92, seed + 1, 0.22, 7));
  ctx.fill();
  ctx.fillStyle = rgba(P('lemon'), 0.9);
  ctx.beginPath();
  smoothPath(ctx, blob(x + s * LIGHT_X * 0.45, y + s * LIGHT_Y * 0.45, s * 0.42, s * 0.3, seed + 2, 0.35, 6, -0.7));
  ctx.fill();
}

