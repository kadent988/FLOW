/**
 * ORIGIN painted in HUNT's procedural-painter style (owner: matte and grainy, not glossy). Everything is
 * made from seeds (CellSeeds.ts, designed in ?stage=cells): the background is three baked tiles of
 * poured blue paint with the round "cells" real pours make; cells, enemies and food are blobs of liquid
 * paint drawn live, whose outlines keep morphing (CellDesign.ts). The older look stays in
 * CellRenderer.ts / EnemyRenderer.ts (key P).
 *
 * Expression only: nothing here changes the rules.
 */
import { cellOutline, drift, liquidBlob, rimAt, type CellDesign, type PourDesign } from '../../core/painting/CellDesign.js';
import type { Pt } from '../../core/painting/FishDesign.js';
import { GRAIN, blob, grainTile, grit, makeTexture, smoothPath, type Texture } from '../../core/painting/Painter.js';
import { ribbon } from '../../core/painting/PaintTrail.js';
import { PAINT, desaturate, mix, rgba, type PaintName, type Rgb } from '../../core/painting/Palette.js';
import { Rng, mixSeed, noise1 } from '../../core/painting/Random.js';

const P = (n: PaintName): Rgb => [...PAINT[n]] as Rgb;

/** What the drawing needs to know about a player cell (OriginSim's Cell has all of these). */
export interface CellLike {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  hunger: number;
  isMain: boolean;
}

/** What the drawing needs to know about an enemy (OriginSim's Enemy has all of these). */
export interface EnemyLike {
  id: number;
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  pulse: number;
}

export interface CellLook {
  /** Complexity level, 0 to 4: how many kinds of parts are shown inside. */
  level: number;
  time: number;
  /** Pixels per screen unit. */
  scale: number;
  heading: number;
  /** 0..1 */
  stretch: number;
  /** 0..1 shared "ready to reorganize" pulse, or 0. */
  readyPulse: number;
}

/** Where the light comes from (top left): the pale side of a pour, the lighter dab on a drop of food. */
const LIGHT_X = -0.38;
const LIGHT_Y = -0.42;

// --- Background: poured paint ----------------------------------------------------------------------

/** Size of the tile being painted (units); the far layer uses a bigger tile so it repeats less visibly. */
const TILES = [2000, 1600, 1200];
let TILE = 1200;
/**
 * Baked background tiles per layer, keyed by the pixel size they were painted for. A few sizes are
 * kept, so when the automatic resolution steps down and back up the tiles are not repainted (a
 * repaint took 40–70 ms and showed as a lag spike).
 */
type Tile = { tex: Texture; pattern: CanvasPattern | null };
const tiles: Map<string, Tile>[] = [];
const KEEP_SIZES = 4;
/** Tile sizes waiting to be painted between frames. */
const pending = new Set<string>();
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
function pour(ctx: CanvasRenderingContext2D, r: Rng, seed: number, c: Rgb, half: number, cellsToo: boolean, laces: Rgb[]): void {
  const line = flowLine(r, seed, r.int(10, 22), r.range(30, 55));
  const n = line.length - 1;
  const width = (i: number): number => half * Math.pow(Math.sin((Math.PI * (i + 0.4)) / (n + 0.8)), 0.6) * (1 + 0.4 * noise1(seed + 3, i * 0.7));
  const body = ribbon(line, width);
  // The pale streak sits on the side toward the light.
  const paleLine = line.map((p, i) => {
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
  const pale = ribbon(paleLine, (i) => width(i) * 0.12 * (1 + 0.8 * noise1(seed + 9, i * 1.3)) * (i > 1 && i < n - 1 ? 1 : 0.2));
  const holes: { x: number; y: number; s: number; k: number }[] = [];
  if (cellsToo) {
    const count = r.int(6, 18);
    for (let k = 0; k < count; k++) {
      const p = line[r.int(1, Math.max(1, n - 1))] as Pt;
      holes.push({ x: p.x + r.wobble() * half * 0.6, y: p.y + r.wobble() * half * 0.6, s: r.range(3, 14), k });
    }
  }
  const lace = r.pick(laces);
  wrap2((dx, dy) => {
    const box = 60 * 22 + half;
    const p0 = line[0] as Pt;
    if (p0.x + dx > TILE + box || p0.x + dx < -box || p0.y + dy > TILE + box || p0.y + dy < -box) return;
    ctx.fillStyle = rgba(c, 1);
    ctx.beginPath();
    smoothPath(ctx, shifted(body, dx, dy));
    ctx.fill();
    ctx.fillStyle = rgba(mix(c, [190, 196, 200], 0.22), 0.4);
    ctx.beginPath();
    smoothPath(ctx, shifted(pale, dx, dy));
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

function pourTile(layer: number, res: number, d: PourDesign): Texture {
  TILE = TILES[layer] ?? 1200;
  // A whole number of pixels across, so the pattern wraps without a seam.
  const { tex, ctx } = makeTexture(TILE, TILE, Math.max(64, Math.round(TILE * res)) / TILE);
  const r = new Rng(mixSeed(d.seed, 6100, layer));
  if (layer === 0) {
    ctx.fillStyle = rgba(d.base, 1);
    ctx.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < d.count; i++) pour(ctx, r, mixSeed(d.seed, 6200, i), desaturate(r.pick(d.colours), 0.2), r.range(d.width[0], d.width[1]), r.chance(d.laceChance), d.lace);
    // Far away: pushed back into the deep base colour.
    ctx.fillStyle = rgba(d.base, 0.62);
    ctx.fillRect(0, 0, TILE, TILE);
    grit(ctx, TILE, TILE, mixSeed(d.seed, 1), 0.9);
  } else if (layer === 1) {
    // Middle distance: fat liquid blobs (drawn wrapped so the tile repeats without a seam), half pushed back.
    // Only the lighter colours of the family, so the blobs never read as dark holes.
    const light = d.colours.filter((q) => q[0] + q[1] + q[2] > 220);
    const pick = light.length > 0 ? light : d.colours;
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < 13; i++) {
      const c = desaturate(mix(r.pick(pick), d.base, 0.3), 0.2);
      const cx = r.float() * TILE;
      const cy = r.float() * TILE;
      const rx = r.range(70, 190);
      const ry = rx * r.range(0.6, 1);
      const pts = liquidBlob(0, 0, rx, ry, mixSeed(d.seed, 6600, i), 0, 0.45, 12, r.float() * Math.PI);
      const shade = mix(c, d.base, 0.35);
      // Detail like the far layer: a pale patch toward the light, a darker fold, and (on about half)
      // a lace of round holes rimmed in a pale colour.
      const palePts = liquidBlob(rx * 0.28 * LIGHT_X, ry * 0.28 * LIGHT_Y, rx * 0.5, ry * 0.32, mixSeed(d.seed, 6650, i), 0, 0.5, 10, r.float() * Math.PI);
      const foldPts = liquidBlob(-rx * 0.3 * LIGHT_X, -ry * 0.3 * LIGHT_Y, rx * 0.42, ry * 0.25, mixSeed(d.seed, 6660, i), 0, 0.5, 10, r.float() * Math.PI);
      const holes: { x: number; y: number; s: number }[] = [];
      if (r.chance(0.55)) {
        const count = r.int(5, 12);
        for (let k = 0; k < count; k++) {
          const a = r.float() * Math.PI * 2;
          const q = Math.sqrt(r.float()) * 0.7;
          holes.push({ x: Math.cos(a) * rx * q, y: Math.sin(a) * ry * q, s: r.range(4, 13) });
        }
      }
      const lace = r.pick(d.lace);
      for (const ox of [-TILE, 0, TILE]) {
        for (const oy of [-TILE, 0, TILE]) {
          const x = cx + ox;
          const y = cy + oy;
          if (x + rx * 1.6 < 0 || x - rx * 1.6 > TILE || y + rx * 1.6 < 0 || y - rx * 1.6 > TILE) continue;
          ctx.save();
          ctx.translate(x, y);
          ctx.fillStyle = rgba(shade, 1);
          ctx.beginPath();
          smoothPath(ctx, pts.map((q) => ({ x: q.x * 1.06, y: q.y * 1.06 + rx * 0.05 })));
          ctx.fill();
          ctx.fillStyle = rgba(c, 1);
          ctx.beginPath();
          smoothPath(ctx, pts);
          ctx.fill();
          ctx.save();
          ctx.clip();
          ctx.fillStyle = rgba(mix(c, d.base, 0.3), 0.7);
          ctx.beginPath();
          smoothPath(ctx, foldPts);
          ctx.fill();
          ctx.fillStyle = rgba(mix(c, [200, 206, 212], 0.25), 0.45);
          ctx.beginPath();
          smoothPath(ctx, palePts);
          ctx.fill();
          for (const [k, h] of holes.entries()) {
            ctx.fillStyle = rgba(lace, 0.8);
            ctx.beginPath();
            smoothPath(ctx, blob(h.x, h.y, h.s * 1.35, h.s * 1.2, mixSeed(d.seed, 6670 + i, k), 0.3, 8));
            ctx.fill();
            ctx.fillStyle = rgba(mix(c, P('navy'), 0.35), 1);
            ctx.beginPath();
            smoothPath(ctx, blob(h.x + h.s * 0.1, h.y, h.s, h.s * 0.9, mixSeed(d.seed, 6680 + i, k), 0.3, 8));
            ctx.fill();
          }
          ctx.restore();
          ctx.restore();
        }
      }
    }
    ctx.globalAlpha = 1;
    grit(ctx, TILE, TILE, mixSeed(d.seed, 3), 0.9);
  } else {
    for (let i = 0; i < 6; i++) pour(ctx, r, mixSeed(d.seed, 6900, i), desaturate(mix(r.pick(d.nearColours), d.base, 0.62), 0.2), r.range(10, 26), false, d.lace);
    grit(ctx, TILE, TILE, mixSeed(d.seed, 2), 0.9);
  }
  return tex;
}

/** Background layers: tile index, parallax, size. Far, middle, near. */
const LAYERS: readonly [number, number, number][] = [
  [0, 0.12, 0.75],
  [1, 0.24, 0.95],
  [2, 0.4, 1.3],
];

/**
 * The background in screen space: three tiles of pours, far to near, each with its own parallax.
 * `shrink` (1 = normal) makes the layers recede toward the screen centre, nearer ones faster: used by
 * the ending's pull-out, so the whole world falls away behind the fish.
 */
export function paintedOriginBackground(ctx: CanvasRenderingContext2D, w: number, h: number, camX: number, camY: number, scale: number, d: PourDesign, shrink = 1): void {
  // Device pixels per CSS pixel right now (screen density times the automatic resolution).
  const px = Math.abs(ctx.getTransform().a) || 1;
  for (const [layer, parallax, size] of LAYERS) {
    const units = (TILES[layer] ?? 1200) * size;
    // Painted at exactly the size it is shown, so the pattern is copied, not stretched.
    const side = Math.max(64, Math.min(MAX_TILE_PX, Math.round(units * scale * px)));
    const key = `${side}:${d.seed}`;
    const kept = (tiles[layer] ??= new Map());
    let t = kept.get(key);
    if (t) {
      // Most recently used goes to the back.
      kept.delete(key);
      kept.set(key, t);
    } else {
      const bake = (): Tile => {
        const tex = pourTile(layer, side / (TILES[layer] ?? 1200), d);
        const made = { tex, pattern: ctx.createPattern(tex.canvas, 'repeat') };
        kept.set(key, made);
        if (kept.size > KEEP_SIZES) kept.delete(kept.keys().next().value as string);
        return made;
      };
      // A new size (the automatic resolution changed): painting it takes tens of milliseconds, which
      // showed as a hitch. Keep drawing the last tile, stretched, and paint the new one between frames.
      const old = [...kept.values()].pop();
      if (old && old.tex.canvas.width > 0) {
        t = old;
        if (!pending.has(key + layer)) {
          pending.add(key + layer);
          setTimeout(() => {
            pending.delete(key + layer);
            if (!kept.has(key)) bake();
          }, 30 + layer * 40);
        }
      } else t = bake();
    }
    if (!t.pattern) continue;
    // Drawn in raw device pixels with whole-pixel shifts, so it is a straight copy at any resolution
    // (stretched only above the largest tile, or while a new size is being painted).
    const k = side < MAX_TILE_PX && t.tex.canvas.width === side ? 1 : (units * scale * px) / t.tex.canvas.width;
    const f = shrink >= 1 ? 1 : Math.pow(Math.max(1e-3, shrink), 0.35 + 0.2 * layer);
    const tx = Math.round(-camX * parallax * px);
    const ty = Math.round(-camY * parallax * px);
    t.pattern.setTransform(new DOMMatrix([k * f, 0, 0, k * f, f * tx + (w * px * (1 - f)) / 2, f * ty + (h * px * (1 - f)) / 2]));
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

function fill(ctx: CanvasRenderingContext2D, pts: Pt[], c: Rgb, alpha = 1): void {
  ctx.fillStyle = rgba(c, alpha);
  ctx.beginPath();
  smoothPath(ctx, pts);
  ctx.fill();
}

// --- The liquid body shared by every cell ----------------------------------------------------------

interface Body {
  skin: Pt[];
  /** Places a point given in the cell's own frame (stretched along the heading, x forward). */
  place: (lx: number, ly: number) => Pt;
}

/**
 * Paint a blob of liquid: a dark rim so it reads on the pours, the skin, and the body inside it lagging
 * a moment behind (so it sloshes) and a little out of register. Returns the skin outline.
 */
function liquid(ctx: CanvasRenderingContext2D, d: CellDesign, x: number, y: number, r: number, heading: number, stretch: number, t: number, tone: (c: Rgb) => Rgb, shiver = 0): Body {
  const base = { x, y, r, heading, stretch, shiver };
  // Fewer points when it is small on screen (a few pixels across needs no 22-point outline).
  const m = ctx.getTransform();
  const n = Math.max(8, Math.min(22, Math.round(r * Math.hypot(m.a, m.b) * 0.9)));
  fill(ctx, cellOutline(d, d.lobes, { ...base, k: 1.1, t: t - 0.05, points: n }), P('navy'), 0.55);
  const skin = cellOutline(d, d.lobes, { ...base, t, points: n });
  fill(ctx, skin, tone(d.skin));
  const off = d.offset * r;
  const inner = cellOutline(d, d.lobes, { ...base, x: x + off * 0.8, y: y - off * 0.6, k: 1 - d.skinWidth, t: t - d.slosh, points: n });
  fill(ctx, inner, tone(d.body));
  const sx = 1 + 0.5 * stretch;
  const sq = 1 / Math.sqrt(sx);
  const cos = Math.cos(heading);
  const sin = Math.sin(heading);
  const place = (lx: number, ly: number): Pt => ({ x: x + lx * sx * cos - ly * sq * sin, y: y + lx * sx * sin + ly * sq * cos });
  return { skin, place };
}

/** Marks on the body, drifting slowly with the liquid. */
function spots(ctx: CanvasRenderingContext2D, d: CellDesign, b: Body, r: number, t: number, tone: (c: Rgb) => Rgb): void {
  for (const [i, s] of d.spots.entries()) {
    const a = s.a + noise1(mixSeed(d.seed, i, 13), t * 0.15) * 0.7;
    const reach = s.d * r * (1 - d.skinWidth) * rimAt(d.lobes, d.seed, a, t - d.slosh, d.pods);
    const p = b.place(Math.cos(a) * reach, Math.sin(a) * reach);
    fill(ctx, liquidBlob(p.x, p.y, s.s * r, s.s * r * 0.8, mixSeed(d.seed, i, 14), t, 0.3, 7, a), tone(d.spotColour));
  }
}

// --- Player cells --------------------------------------------------------------------------------

/** One of the player's cells, from its design: liquid skin and body, parts inside by level, grain. */
export function paintedCell(ctx: CanvasRenderingContext2D, cell: CellLike, o: CellLook, d: CellDesign): void {
  const hunger = cell.isMain ? 0 : cell.hunger;
  const alpha = cell.alpha * (1 - 0.45 * hunger);
  if (alpha <= 0.01) return;
  const r = cell.radius * (1 - 0.12 * hunger) * (1 + 0.06 * o.readyPulse);
  // Hungry cells' liquid runs faster and shivers; their paint goes grey.
  const t = o.time * (1 + 1.5 * hunger * hunger) + cell.id * 7.3;
  const tone = (c: Rgb): Rgb => desaturate(cell.isMain ? c : mix(c, d.body, 0.08), 0.75 * hunger);
  ctx.save();
  ctx.globalAlpha = alpha;
  const b = liquid(ctx, d, cell.x, cell.y, r, o.heading, o.stretch, t, tone, 0.03 * hunger);
  spots(ctx, d, b, r, t, tone);
  insides(ctx, d, cell, r, o, t, b, tone);
  grainOver(ctx, b.skin, cell.x, cell.y, r, GRAIN * (1 + hunger));
  ctx.restore();
}

function insides(ctx: CanvasRenderingContext2D, d: CellDesign, cell: CellLike, r: number, o: CellLook, t: number, b: Body, tone: (c: Rgb) => Rgb): void {
  const level = Math.min(4, Math.max(0, o.level));
  const inner = r * (1 - d.skinWidth);
  const seed = mixSeed(d.seed, cell.id);
  const lag = (cell.vx * Math.cos(o.heading) + cell.vy * Math.sin(o.heading)) * 0.012;
  // How far the body reaches at an angle right now: parts follow the liquid so they never poke out of a pinch.
  const rim = (a: number): number => rimAt(d.lobes, d.seed, a, t - d.slosh, d.pods);

  if (level >= 4) {
    // Cilia: fine, soft hairs waving round the rim (thin and curved, so they never read as a hunter's spikes).
    const n = 22;
    for (let i = 0; i < n; i++) {
      const p0 = b.skin[Math.floor((i / n) * b.skin.length)] as Pt;
      const dx = p0.x - cell.x;
      const dy = p0.y - cell.y;
      const l = Math.hypot(dx, dy) || 1;
      const sway = Math.sin(t * 3 + i) * 0.35;
      const ux = (dx / l) * Math.cos(sway) - (dy / l) * Math.sin(sway);
      const uy = (dx / l) * Math.sin(sway) + (dy / l) * Math.cos(sway);
      const len = r * 0.2;
      const bend = Math.sin(t * 4 + i * 1.3) * len * 0.35;
      const line = [p0, { x: p0.x + ux * len * 0.5 - uy * bend, y: p0.y + uy * len * 0.5 + ux * bend }, { x: p0.x + ux * len, y: p0.y + uy * len }];
      fill(ctx, ribbon(line, (k) => r * 0.016 * ([1, 0.8, 0.3][k] ?? 0.3)), tone(mix(d.skin, d.body, 0.3)), 0.6);
    }
  }
  if (level >= 3) {
    // Folds: two ribbons curling round the nucleus, their curl changing with the liquid.
    for (let k = 0; k < 2; k++) {
      const line: Pt[] = [];
      for (let i = 0; i <= 10; i++) {
        const a = (i / 10) * Math.PI * 1.3 + k * Math.PI + t * 0.15;
        const dd = inner * rim(a) * (0.6 + 0.08 * noise1(seed + k, i * 0.5 + t * 0.4));
        line.push(b.place(Math.cos(a) * dd, Math.sin(a) * dd));
      }
      fill(ctx, ribbon(line, (i) => r * 0.05 * Math.sin((Math.PI * (i + 0.5)) / 11) * (1 + 0.4 * noise1(seed + k, i + t * 0.3))), tone(d.fold), 0.9);
    }
  }
  const parts = Math.round((d.parts * level) / 4);
  if (level >= 2) {
    for (let k = 0; k < Math.max(1, Math.floor(parts / 2)); k++) {
      const q = drift(seed, 40 + k, t, 0.35, 0.65);
      const p = b.place(Math.cos(q.a) * q.d * inner * rim(q.a), Math.sin(q.a) * q.d * inner * rim(q.a));
      fill(ctx, liquidBlob(p.x, p.y, r * 0.17, r * 0.15, mixSeed(seed, 41, k), t, 0.3, 8), tone(d.partB));
    }
  }
  if (level >= 1) {
    for (let k = 0; k < Math.max(2, parts); k++) {
      const q = drift(seed, 60 + k, t, 0.35, 0.75);
      const p = b.place(Math.cos(q.a) * q.d * inner * rim(q.a), Math.sin(q.a) * q.d * inner * rim(q.a));
      fill(ctx, liquidBlob(p.x, p.y, r * 0.14, r * 0.07, mixSeed(seed, 61, k), t, 0.3, 8, q.a + 1), tone(d.partA));
      fill(ctx, liquidBlob(p.x, p.y, r * 0.08, r * 0.022, mixSeed(seed, 62, k), t, 0.3, 6, q.a + 1), tone(mix(d.partA, P('ink'), 0.35)));
    }
  }
  for (let k = 0; k < d.granules; k++) {
    const q = drift(seed, 80 + k, t * 1.3, 0.45, 0.85);
    const p = b.place(Math.cos(q.a) * q.d * inner * rim(q.a), Math.sin(q.a) * q.d * inner * rim(q.a));
    fill(ctx, blob(p.x, p.y, r * 0.055 + 0.7 * o.scale, r * 0.045 + 0.7 * o.scale, seed + k * 3, 0.3, 6), tone(d.granule));
  }
  // The nucleus: its own small blob of liquid, lagging behind motion.
  const n = b.place(-lag * 0.4 + noise1(seed, t * 0.2) * r * 0.06, noise1(seed + 1, t * 0.2) * r * 0.06);
  const nr = r * (d.nucleusSize + 0.025 * level);
  fill(ctx, cellOutline(d, d.nucleusLobes, { x: n.x, y: n.y, r: nr, heading: o.heading, stretch: 0, t: t * 0.8, points: 12 }), tone(d.nucleus));
  fill(ctx, liquidBlob(n.x + nr * 0.12, n.y + nr * 0.08, nr * 0.5, nr * 0.45, seed + 2, t, 0.3, 8), tone(level >= 4 ? d.spotColour : d.heart));
}

// --- Wakes -----------------------------------------------------------------------------------------

/** Behind a moving cell: a short tapering ribbon of poured paint that thins away (it does not fade). */
export function paintedWake(ctx: CanvasRenderingContext2D, pts: readonly { x: number; y: number }[], radius: number, isMain: boolean, id: number, d: CellDesign, base: Rgb): void {
  if (pts.length < 3) return;
  const n = pts.length - 1;
  const half = (i: number): number => radius * (isMain ? 0.42 : 0.3) * Math.pow(i / n, 1.6) * (1 + 0.35 * noise1(id * 13, i * 0.6));
  fill(ctx, ribbon(pts as Pt[], half), mix(d.body, base, isMain ? 0.3 : 0.5), 0.9);
}

// --- Enemies ---------------------------------------------------------------------------------------

/**
 * Prey and hunters are liquid blobs too, from their own designs. Hunters carry spikes on the rim and a
 * white eye with a red pupil looking where they go, like HUNT's predators (danger reads from the spikes
 * and the eye, not colour). The hot streak inside a hunter glows as it pulses.
 */
export function paintedEnemy(ctx: CanvasRenderingContext2D, e: EnemyLike, time: number, scale: number, d: CellDesign): void {
  if (e.alpha <= 0.01) return;
  const r = e.radius * (1 + 0.1 * e.pulse);
  const heading = Math.atan2(e.vy, e.vx);
  const speed = Math.hypot(e.vx, e.vy);
  const stretch = Math.min(0.6, speed / (300 * scale));
  const t = time * (e.kind === 'hunter' ? 0.9 : 1.2) + e.id * 5.1;
  const same = (c: Rgb): Rgb => c;
  ctx.save();
  ctx.globalAlpha = e.alpha;
  if (e.kind === 'hunter') {
    // Spikes first, so the skin covers their roots.
    const rim = cellOutline(d, d.lobes, { x: e.x, y: e.y, r, heading, stretch, t, points: d.spikes });
    ctx.fillStyle = rgba(P('ink'), 1);
    for (const [i, p] of rim.entries()) {
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const l = Math.hypot(dx, dy) || 1;
      const len = r * d.spikeLength * (1 + 0.25 * Math.sin(t * 2 + i) + 0.3 * e.pulse);
      const w = r * 0.16;
      ctx.beginPath();
      ctx.moveTo(p.x - (dy / l) * w, p.y + (dx / l) * w);
      ctx.lineTo(p.x + (dx / l) * (len + r * 0.05), p.y + (dy / l) * (len + r * 0.05));
      ctx.lineTo(p.x + (dy / l) * w, p.y - (dx / l) * w);
      ctx.closePath();
      ctx.fill();
    }
  }
  const b = liquid(ctx, d, e.x, e.y, r, heading, stretch, t, same);
  spots(ctx, d, b, r, t, same);
  if (e.kind === 'prey') {
    // A yolk: the nucleus, drifting.
    const n = b.place(noise1(e.id, t * 0.3) * r * 0.12, noise1(e.id + 1, t * 0.3) * r * 0.12);
    fill(ctx, liquidBlob(n.x, n.y, r * 0.34 * (d.nucleusSize / 0.3), r * 0.3 * (d.nucleusSize / 0.3), e.id, t, 0.3, 7), d.heart);
  } else {
    const pulse = 0.5 + 0.5 * Math.sin(t * 1.8);
    fill(ctx, liquidBlob(e.x - r * 0.1, e.y + r * 0.15, r * 0.5, r * 0.2, e.id + 4, t, 0.35, 9, heading + 0.4), mix(d.heart, d.body, 0.6 - 0.6 * pulse));
    // The eye looks where it is going.
    const ex = e.x + Math.cos(heading) * r * 0.42;
    const ey = e.y + Math.sin(heading) * r * 0.42;
    fill(ctx, blob(ex, ey, r * 0.22, r * 0.2, e.id + 5, 0.15, 8), P('white'));
    ctx.fillStyle = rgba(P('red'), 1);
    ctx.beginPath();
    ctx.arc(ex + Math.cos(heading) * r * 0.06, ey + Math.sin(heading) * r * 0.06, Math.max(1.2 * scale, r * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }
  grainOver(ctx, b.skin, e.x, e.y, r);
  ctx.restore();
}

// --- Food ------------------------------------------------------------------------------------------

/** A nutrient: a small drop of liquid paint on a dark rim, gently swelling and changing shape. */
export function paintedNutrient(ctx: CanvasRenderingContext2D, n: { x: number; y: number; phase: number }, r: number, time: number, id: number, d: CellDesign): void {
  const s = r * 1.5 * (1 + 0.12 * Math.sin(n.phase * 3));
  const t = time + id * 3.7;
  fill(ctx, liquidBlob(n.x, n.y, s * 1.3, s * 1.25, id, t, 0.2, 7), P('navy'), 0.6);
  fill(ctx, cellOutline(d, d.lobes, { x: n.x, y: n.y, r: s, heading: 0, stretch: 0, t, points: 10 }), d.skin);
  fill(ctx, liquidBlob(n.x + s * LIGHT_X * 0.45, n.y + s * LIGHT_Y * 0.45, s * 0.42, s * 0.3, id + 2, t, 0.35, 6, -0.7), d.body, 0.9);
}

// --- Effects ---------------------------------------------------------------------------------------

/**
 * A ring of paint (eating, dividing, fusing, being hurt): an uneven stroke round a circle that thins
 * and breaks up as it spreads, instead of fading. `t` 0 fresh .. 1 gone.
 */
export function paintedRing(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, width: number, t: number, c: Rgb, seed: number): void {
  if (t >= 1 || radius <= 0) return;
  const m = ctx.getTransform();
  const n = Math.max(12, Math.min(56, Math.round(radius * Math.hypot(m.a, m.b) * 0.35)));
  const line: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = radius * (1 + 0.05 * noise1(seed, i * 0.7));
    line.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr });
  }
  const thin = Math.pow(1 - t, 1.3);
  // Where the noise is low the stroke runs out: the ring breaks into arcs as it thins.
  fill(ctx, ribbon(line, (i) => Math.max(0, width * thin * (0.55 + 0.9 * noise1(seed + 5, (i % n) * 0.45)) - width * 0.35 * t)), c);
}

/** A flying drop of paint, drawn out along its motion like a splash. */
export function paintedDrop(ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number, size: number, c: Rgb, seed: number, time: number): void {
  if (size <= 0) return;
  const speed = Math.hypot(vx, vy);
  const pull = Math.min(2.2, speed / (size * 18 + 1e-6));
  fill(ctx, liquidBlob(x - vx * 0.012, y - vy * 0.012, size * (1 + pull), size, seed, time, 0.25, 7, Math.atan2(vy, vx)), c);
}

/** An electron of the reorganize meter: a small dab of paint on a dark rim. */
export function paintedElectron(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, c: Rgb, alpha: number, seed: number): void {
  if (alpha <= 0.01) return;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * alpha;
  fill(ctx, blob(x, y, size * 1.45, size * 1.35, seed, 0.25, 7), P('navy'), 0.6);
  fill(ctx, blob(x, y, size, size * 0.9, seed + 1, 0.3, 7), c);
  ctx.globalAlpha = was;
}

/** The thread to a foraging cell: dabs of paint along the line, thinning and spacing out as it gets hungry. */
export function paintedTether(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, strength: number, size: number, c: Rgb, seed: number, time: number): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  const gap = size * (5 + 6 * (1 - strength));
  const n = Math.min(80, Math.floor(len / gap));
  const nx = -(y1 - y0) / (len || 1);
  const ny = (x1 - x0) / (len || 1);
  for (let i = 1; i < n; i++) {
    const f = i / n;
    const wave = Math.sin(f * 9 + time * 2 + seed) * size * 1.5;
    const s = size * (0.5 + strength) * (0.7 + 0.3 * noise1(seed, i));
    fill(ctx, blob(x0 + (x1 - x0) * f + nx * wave, y0 + (y1 - y0) * f + ny * wave, s, s * 0.8, seed + i, 0.3, 6), c, 0.35 + 0.5 * strength);
  }
}

/** One cell of the ending as a small blob of paint; `eye` is the fish's tiny black dot eye (as in HUNT). */
export function paintedEndingCell(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number, eye: boolean, d: CellDesign, seed: number, time: number): void {
  if (alpha <= 0.01) return;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * Math.min(1, alpha);
  fill(ctx, liquidBlob(x, y, size * 1.25, size * 1.15, seed, time, 0.3, 7), d.skin);
  fill(ctx, liquidBlob(x + size * 0.1, y - size * 0.08, size * 0.85, size * 0.75, seed + 1, time, 0.3, 7), d.body);
  if (eye) {
    ctx.fillStyle = rgba(P('ink'), 1);
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1, size * 0.45), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = was;
}

// --- Mutations (expression only; rules in OriginSim) ------------------------------------------------
// Proposals: carriers look armoured and slow, coloured and marked by the gene they hold; toxic cells,
// traps and infected duplicates share one "sick" look (murky colour, stuttering pulse, ragged skin);
// mutated duplicates and the reorganized cell show their genes as marks (shape first, colour second).

/** The genes as drawing knows them (same names as OriginSim's). */
export type GeneName = 'swift' | 'hardy' | 'spiked' | 'sticky' | 'sluggish' | 'ravenous' | 'restless' | 'frail';
const TOXIC_NAMES: readonly string[] = ['sluggish', 'ravenous', 'restless', 'frail'];

/** Colour of each healthy gene's mark (shapes differ too, so colour is never the only cue). */
export function geneColour(g: GeneName): Rgb {
  switch (g) {
    case 'swift':
      return P('sky');
    case 'hardy':
      return P('yellow');
    case 'spiked':
      return P('cream');
    case 'sticky':
      return P('pink');
    default:
      return SICK.body;
  }
}

/** The shared sick palette. */
const SICK = {
  body: mix(P('moss'), P('slate'), 0.35),
  skin: mix(P('moss'), P('ink'), 0.45),
  blotch: mix(P('ink'), P('plum'), 0.35),
  glint: mix(P('lemon'), P('moss'), 0.55),
};

/** A pulse that stutters: it holds, then jumps, like a failing heartbeat (0..1). */
function stutter(seed: number, time: number): number {
  const step = Math.floor(time * 5 + seed * 0.37);
  const v = noise1(seed, step * 0.9);
  return Math.max(0, v) * (step % 3 === 0 ? 1 : 0.35);
}

/** Murky blotches inside a sick body. */
function blotches(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number, t: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const q = drift(seed, 300 + k, t * 0.6, 0.2, 0.7);
    const px = x + Math.cos(q.a) * q.d * r;
    const py = y + Math.sin(q.a) * q.d * r;
    fill(ctx, liquidBlob(px, py, r * 0.16, r * 0.12, mixSeed(seed, 301, k), t, 0.45, 7), SICK.blotch, 0.85);
  }
}

/** A toxic cell: a ragged, murky blob whose pulse stutters. */
export function paintedToxic(ctx: CanvasRenderingContext2D, e: EnemyLike & { kind: string }, time: number): void {
  if (e.alpha <= 0.01) return;
  const t = time + e.id * 3.3;
  const r = e.radius * (1 + 0.12 * stutter(e.id, time) + 0.1 * e.pulse);
  ctx.save();
  ctx.globalAlpha = e.alpha;
  fill(ctx, liquidBlob(e.x, e.y, r * 1.12, r * 1.08, e.id, t, 0.5, 11), P('navy'), 0.5);
  fill(ctx, liquidBlob(e.x, e.y, r, r * 0.94, e.id + 1, t * 1.4, 0.55, 11), SICK.skin);
  const body = liquidBlob(e.x + r * 0.05, e.y - r * 0.04, r * 0.78, r * 0.72, e.id + 2, t * 1.2, 0.5, 10);
  fill(ctx, body, SICK.body);
  blotches(ctx, e.x, e.y, r * 0.7, e.id, t, 3);
  fill(ctx, liquidBlob(e.x + r * LIGHT_X * 0.4, e.y + r * LIGHT_Y * 0.4, r * 0.2, r * 0.13, e.id + 3, t, 0.4, 6, -0.7), SICK.glint, 0.7);
  grainOver(ctx, body, e.x, e.y, r, GRAIN * 1.6);
  ctx.restore();
}

/** A trap: a still, murky puddle of toxin with a stuttering ripple and slow bubbles. */
export function paintedTrap(ctx: CanvasRenderingContext2D, trap: { id: number; x: number; y: number; radius: number }, time: number): void {
  const r = trap.radius;
  const t = time * 0.4 + trap.id * 2.1;
  fill(ctx, liquidBlob(trap.x, trap.y, r * 1.08, r * 1.02, trap.id, t, 0.35, 14), P('navy'), 0.35);
  const pool = liquidBlob(trap.x, trap.y, r, r * 0.92, trap.id + 1, t, 0.35, 14);
  fill(ctx, pool, SICK.skin, 0.75);
  fill(ctx, liquidBlob(trap.x, trap.y, r * 0.8, r * 0.72, trap.id + 2, t * 1.3, 0.4, 12), SICK.body, 0.7);
  blotches(ctx, trap.x, trap.y, r * 0.75, trap.id, t, 5);
  // Ripple that jumps instead of flowing.
  const s = stutter(trap.id, time);
  if (s > 0.05) paintedRing(ctx, trap.x, trap.y, r * (0.55 + 0.4 * s), Math.max(1, r * 0.04), 0.3 + 0.5 * (1 - s), SICK.glint, trap.id + 9);
  for (let k = 0; k < 3; k++) {
    const life = (time * 0.35 + k / 3 + trap.id * 0.17) % 1;
    const q = drift(trap.id, 400 + k, Math.floor(time * 0.35 + k / 3 + trap.id * 0.17), 0.1, 0.6);
    const size = r * 0.07 * Math.sin(life * Math.PI);
    fill(ctx, blob(trap.x + Math.cos(q.a) * q.d * r, trap.y + Math.sin(q.a) * q.d * r, size, size * 0.9, trap.id + k, 0.2, 6), SICK.glint, 0.6);
  }
  grainOver(ctx, pool, trap.x, trap.y, r, GRAIN * 1.4);
}

/**
 * A carrier: a large, slow cell under a shell of armour plates, its body the colour of the healthy
 * gene it holds, with that gene's mark in the middle. Plates break off as duplicates wear it down.
 */
export function paintedCarrier(ctx: CanvasRenderingContext2D, e: EnemyLike & { gene: string | null; hp: number; maxHp: number; attackers: number }, time: number, scale: number): void {
  if (e.alpha <= 0.01) return;
  const gene = (e.gene ?? 'swift') as GeneName;
  const col = geneColour(gene);
  const r = e.radius * (1 + 0.05 * e.pulse + 0.015 * Math.sin(time * 0.8 + e.id));
  const t = time * 0.3 + e.id * 1.7;
  const health = e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 1;
  ctx.save();
  ctx.globalAlpha = e.alpha;
  fill(ctx, liquidBlob(e.x, e.y, r * 1.12, r * 1.1, e.id, t, 0.12, 14), P('navy'), 0.6);
  // The body inside the shell.
  const body = liquidBlob(e.x, e.y, r * 0.92, r * 0.9, e.id + 1, t, 0.12, 14);
  fill(ctx, body, mix(col, P('slate'), 0.45));
  fill(ctx, liquidBlob(e.x - r * 0.08, e.y - r * 0.1, r * 0.62, r * 0.58, e.id + 2, t, 0.15, 12), mix(col, P('cream'), 0.15));
  // Armour plates round the rim; the number left shows its health.
  const plates = 9;
  const left = Math.ceil(plates * health);
  const shake = e.attackers > 0 ? 0.04 * Math.sin(time * 30) : 0;
  for (let i = 0; i < plates; i++) {
    if (i >= left) continue;
    const a0 = (i / plates) * Math.PI * 2 + t * 0.2 + shake;
    const a1 = a0 + (Math.PI * 2) / plates * 0.92;
    const pts: Pt[] = [];
    for (let k = 0; k <= 4; k++) {
      const a = a0 + ((a1 - a0) * k) / 4;
      pts.push({ x: e.x + Math.cos(a) * r * 1.02, y: e.y + Math.sin(a) * r * 1.02 });
    }
    for (let k = 4; k >= 0; k--) {
      const a = a0 + ((a1 - a0) * k) / 4;
      pts.push({ x: e.x + Math.cos(a) * r * 0.78, y: e.y + Math.sin(a) * r * 0.78 });
    }
    fill(ctx, pts, mix(P('slate'), P('ink'), 0.35));
    const mid = (a0 + a1) / 2;
    fill(ctx, blob(e.x + Math.cos(mid) * r * 0.9, e.y + Math.sin(mid) * r * 0.9, r * 0.07, r * 0.05, e.id + i, 0.2, 6, mid), mix(P('slate'), P('white'), 0.35), 0.8);
  }
  // The gene it holds, as a mark in the middle (the same mark mutated duplicates carry).
  geneMark(ctx, gene, e.x, e.y, r * 0.42, time, e.id, scale, 0, mix(col, P('ink'), 0.6));
  grainOver(ctx, body, e.x, e.y, r, GRAIN * 1.2);
  ctx.restore();
}

/** A gene's mark, drawn round a circle of radius r: swift a tail, hardy a band, spiked spines, sticky suckers. */
function geneMark(ctx: CanvasRenderingContext2D, g: GeneName, x: number, y: number, r: number, time: number, seed: number, scale: number, heading = 0, colour?: Rgb): void {
  const col = colour ?? geneColour(g);
  const w = Math.max(1.2 * scale, r * 0.12);
  switch (g) {
    case 'swift': {
      // A whipping tail behind.
      const line: Pt[] = [];
      for (let i = 0; i <= 8; i++) {
        const f = i / 8;
        const back = heading + Math.PI;
        const wave = Math.sin(time * 9 - f * 5 + seed) * r * 0.35 * f;
        line.push({ x: x + Math.cos(back) * r * (0.9 + 1.1 * f) - Math.sin(back) * wave, y: y + Math.sin(back) * r * (0.9 + 1.1 * f) + Math.cos(back) * wave });
      }
      fill(ctx, ribbon(line, (i) => w * 1.1 * (1 - i / 9)), col);
      break;
    }
    case 'hardy': {
      paintedRing(ctx, x, y, r * 0.95, w * 1.4, 0, col, seed + 21);
      break;
    }
    case 'spiked': {
      const n = 8;
      ctx.fillStyle = rgba(col, 1);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + seed;
        const l = r * 0.38;
        const ux = Math.cos(a);
        const uy = Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(x + ux * r * 0.85 - uy * w * 0.8, y + uy * r * 0.85 + ux * w * 0.8);
        ctx.lineTo(x + ux * (r + l), y + uy * (r + l));
        ctx.lineTo(x + ux * r * 0.85 + uy * w * 0.8, y + uy * r * 0.85 - ux * w * 0.8);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'sticky': {
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + seed + Math.sin(time * 1.5 + i) * 0.15;
        fill(ctx, blob(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92, w * 1.2, w, seed + i, 0.25, 6), col);
        fill(ctx, blob(x + Math.cos(a) * r * 0.92, y + Math.sin(a) * r * 0.92, w * 0.5, w * 0.45, seed + i + 9, 0.25, 6), mix(col, P('plum'), 0.5));
      }
      break;
    }
    default: {
      blotches(ctx, x, y, r, seed, time, 2);
    }
  }
}

/**
 * Marks on one of the player's cells: its own gene (duplicates) and the genes fixed by reorganizing.
 * `sick` (0..1) is how far an infected duplicate's toxin has gone; it turns the cell murky and its
 * pulse stutters. Drawn over paintedCell.
 */
export function paintedGenes(ctx: CanvasRenderingContext2D, cell: CellLike, genes: readonly GeneName[], sick: number, time: number, scale: number, heading: number): void {
  if (cell.alpha <= 0.01) return;
  const r = cell.radius;
  ctx.save();
  ctx.globalAlpha = cell.alpha;
  for (const [i, g] of genes.entries()) {
    if (TOXIC_NAMES.includes(g)) continue;
    // Several fixed genes: each mark sits a little further out, so they do not cover each other.
    geneMark(ctx, g, cell.x, cell.y, r * (1 + 0.12 * i), time, cell.id + i * 7, scale, heading);
  }
  const toxicFixed = genes.filter((g) => TOXIC_NAMES.includes(g)).length;
  if (toxicFixed > 0) blotches(ctx, cell.x, cell.y, r * 0.75, cell.id + 50, time, Math.min(4, toxicFixed + 1));
  if (sick > 0) {
    const s = stutter(cell.id, time);
    const rr = r * (1.02 + 0.1 * s);
    fill(ctx, liquidBlob(cell.x, cell.y, rr, rr * 0.95, cell.id + 70, time * 1.6, 0.5, 11), SICK.skin, 0.35 + 0.35 * sick);
    blotches(ctx, cell.x, cell.y, r * 0.7, cell.id + 71, time, 2 + Math.round(2 * sick));
  }
  ctx.restore();
}
