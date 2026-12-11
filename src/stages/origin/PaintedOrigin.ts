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
import { BACKGROUND_DESAT, isBossPour, isTierPour, paintTierExtras } from './TierBackdrop.js';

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

/**
 * Microscope optics (0.7): depth of field by layer (owner 2026-12-04): the far background is very out of
 * focus, the middle less, the front of the background a little; the game itself stays sharp.
 * Blur in tile pixels (shown 1:1 on screen). Baked once with the tile, so it costs nothing per frame.
 * Proposals. O switches the optics off and on.
 */
// Owner 2026-12-04: far very out of focus, the front of the background only a little (was 1.8, 0.8, 0).
const LAYER_BLUR = [8, 4, 1.5]; // was [6, 3, 1.2]; owner 2026-12-07: more out of focus, so the game reads
let optics = true;
export function setOptics(on: boolean): void {
  optics = on;
}
export function opticsOn(): boolean {
  return optics;
}

/** Blur a repeating tile without a seam: blur a 3 x 3 copy and keep the middle. */
function blurTile(canvas: HTMLCanvasElement, px: number): void {
  if (px <= 0) return;
  const w = canvas.width;
  const h = canvas.height;
  const big = document.createElement('canvas');
  big.width = w * 3;
  big.height = h * 3;
  const b = big.getContext('2d');
  const c = canvas.getContext('2d');
  if (!b || !c) return;
  // Lay the copies out first, then blur the whole 3 x 3 at once while drawing it back (a filter on each
  // copy alone faded every copy's edges: a dark seam where the tile repeats).
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) b.drawImage(canvas, i * w, j * h);
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, w, h);
  c.filter = `blur(${px}px)`;
  c.drawImage(big, -w, -h);
  c.restore();
}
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
  // The starting water (the run's own pours, before any tier) is emptier (owner 2026-12-08); it fills in as you grow.
  const thin = isTierPour(d) || isBossPour(d) ? 1 : START_THIN;
  if (layer === 0) {
    ctx.fillStyle = rgba(d.base, 1);
    ctx.fillRect(0, 0, TILE, TILE);
    for (let i = 0; i < Math.round(d.count * thin); i++) pour(ctx, r, mixSeed(d.seed, 6200, i), desaturate(r.pick(d.colours), BACKGROUND_DESAT), r.range(d.width[0], d.width[1]), r.chance(d.laceChance), d.lace);
    // Far away: pushed back into the deep base colour.
    ctx.fillStyle = rgba(d.base, 0.62);
    ctx.fillRect(0, 0, TILE, TILE);
    paintTierExtras(ctx, 0, TILE, d);
    grit(ctx, TILE, TILE, mixSeed(d.seed, 1), 0.9);
  } else if (layer === 1) {
    // Middle distance: fat liquid blobs (drawn wrapped so the tile repeats without a seam), half pushed back.
    // Only the lighter colours of the family, so the blobs never read as dark holes.
    const light = d.colours.filter((q) => q[0] + q[1] + q[2] > 220);
    const pick = light.length > 0 ? light : d.colours;
    ctx.globalAlpha = 0.6;
    for (let i = 0; i < (isBossPour(d) ? 0 : Math.round(13 * thin)); i++) { // a boss paints its own middle layer
      const c = desaturate(mix(r.pick(pick), d.base, 0.3), BACKGROUND_DESAT);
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
    paintTierExtras(ctx, 1, TILE, d);
    grit(ctx, TILE, TILE, mixSeed(d.seed, 3), 0.9);
  } else {
    for (let i = 0; i < Math.round(6 * thin); i++) pour(ctx, r, mixSeed(d.seed, 6900, i), desaturate(mix(r.pick(d.nearColours), d.base, 0.62), BACKGROUND_DESAT), r.range(10, 26), false, d.lace);
    paintTierExtras(ctx, 2, TILE, d);
    grit(ctx, TILE, TILE, mixSeed(d.seed, 2), 0.9);
  }
  return tex;
}

/** How much of the background the starting water keeps (proposal). */
const START_THIN = 0.5;

/** Background layers: tile index, parallax, size. Far, middle, near. */
const LAYERS: readonly [number, number, number][] = [
  [0, 0.12, 0.75],
  [1, 0.24, 0.95],
  [2, 0.4, 1.3],
];
/**
 * Owner 2026-12-04 (back to the original pours after the shader backgrounds): the layers drift slowly,
 * each its own way (screen units per second), so the background is alive at no cost; and a veil of the
 * base colour calms it so it stays behind the game. Proposals.
 */
const DRIFT: readonly [number, number][] = [
  [4, -2.5],
  [-6, 3.5],
  [9, 5],
];
const CALM = 0.3;
/** With the microscope optics on, the background is pushed further down so the cells and food stand out (owner 2026-12-04: more pop). */
const CALM_OPTICS = 0.48; // owner 2026-12-04: liked the darker look; a little more now the scope's dark edge is gone

/** One layer of the background: a repeating tile, where its corner is and how big it is on screen (device pixels). */
export interface BackdropLayer {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  size: number;
}

/** The veil laid over the background, so it stays behind the game. */
export function backdropVeil(d: PourDesign): { colour: Rgb; amount: number } {
  // Darker rather than greyer: a grey-blue wash made the whole picture look hazy (owner 2026-12-04).
  return { colour: mix(d.base, [0, 0, 0], 0.5), amount: optics ? CALM_OPTICS : CALM };
}

/**
 * The background's three tiles of pours, far to near, each with its own parallax, painting them when needed.
 * `px` = device pixels per CSS pixel. `shrink` (1 = normal) makes the layers recede toward the screen
 * centre, nearer ones faster: used by the ending's pull-out, so the whole world falls away behind the fish.
 */
export function backdropLayers(w: number, h: number, px: number, camX: number, camY: number, scale: number, d: PourDesign, shrink = 1, time = 0): BackdropLayer[] {
  // Tiles are painted once, for full resolution, and scaled when the automatic resolution steps down:
  // painting a new size took 40-70 ms each time, which showed as lag spikes while it settled.
  const full = typeof window === 'undefined' ? px : Math.max(px, Math.min(2, window.devicePixelRatio || 1));
  return LAYERS.map(([layer, parallax, size]) => {
    const units = (TILES[layer] ?? 1200) * size;
    // Painted at exactly the size it is shown, so the pattern is copied, not stretched.
    const side = Math.max(64, Math.min(MAX_TILE_PX, Math.round(units * scale * full)));
    const key = `${side}:${d.seed}:${optics ? 1 : 0}`;
    const kept = (tiles[layer] ??= new Map());
    let t = kept.get(key);
    if (t) {
      // Most recently used goes to the back.
      kept.delete(key);
      kept.set(key, t);
    } else {
      const bake = (): Tile => {
        const tex = pourTile(layer, side / (TILES[layer] ?? 1200), d);
        if (optics) blurTile(tex.canvas, LAYER_BLUR[layer] ?? 0);
        const made: Tile = { tex, pattern: null };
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
    // Below 1 the layers recede (the ending); above 1 they are drawn bigger (mass growth, while the zoom lags). Nearer layers change more.
    const f = shrink === 1 ? 1 : Math.pow(Math.max(1e-3, shrink), 0.35 + 0.2 * layer);
    const [dx, dy] = DRIFT[layer] ?? [0, 0];
    const tx = (-camX * parallax + time * dx * scale) * px;
    const ty = (-camY * parallax + time * dy * scale) * px;
    return { canvas: t.tex.canvas, x: f * tx + (w * px * (1 - f)) / 2, y: f * ty + (h * px * (1 - f)) / 2, size: units * scale * px * f };
  });
}

/** The background on a 2D canvas (the painted look, the cell designer, no WebGL). */
export function paintedOriginBackground(ctx: CanvasRenderingContext2D, w: number, h: number, camX: number, camY: number, scale: number, d: PourDesign, shrink = 1, time = 0): void {
  // Device pixels per CSS pixel right now (screen density times the automatic resolution).
  const px = Math.abs(ctx.getTransform().a) || 1;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (const [i, l] of backdropLayers(w, h, px, camX, camY, scale, d, shrink, time).entries()) {
    const tile = [...(tiles[i]?.values() ?? [])].find((t) => t.tex.canvas === l.canvas);
    const pattern = tile ? (tile.pattern ??= ctx.createPattern(l.canvas, 'repeat')) : null;
    if (!pattern) continue;
    // Whole-pixel shifts, so it is a straight copy (stretched only above the largest tile, or while a new size is being painted).
    const k = Math.abs(l.size - l.canvas.width) < 0.5 ? 1 : l.size / l.canvas.width;
    pattern.setTransform(new DOMMatrix([k, 0, 0, k, Math.round(l.x), Math.round(l.y)]));
    ctx.fillStyle = pattern;
    ctx.fillRect(0, 0, Math.ceil(w * px), Math.ceil(h * px));
  }
  const veil = backdropVeil(d);
  ctx.fillStyle = rgba(veil.colour, veil.amount);
  ctx.fillRect(0, 0, Math.ceil(w * px), Math.ceil(h * px));
  ctx.restore();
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
  const sx = 1 + 0.15 * stretch; // gentler at speed (owner 2026-12-08)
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

/** Behind a moving cell: a short tapering ribbon of its own paint, thinning into the water. */
export function paintedWake(ctx: CanvasRenderingContext2D, pts: readonly { x: number; y: number }[], radius: number, isMain: boolean, id: number, d: CellDesign, base: Rgb): void {
  if (pts.length < 3) return;
  const n = pts.length - 1;
  const a = pts[0]!;
  const b = pts[n]!;
  if (Math.hypot(b.x - a.x, b.y - a.y) < radius * 0.4) return;
  const c = mix(d.body, base, 0.25);
  const g = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
  g.addColorStop(0, rgba(c, 0));
  g.addColorStop(1, rgba(c, isMain ? 0.34 : 0.26));
  ctx.fillStyle = g;
  // Two soft ribbons, one inside the other (visual polish: stamped bristles broke into dots at this size).
  for (const wide of [0.78, 0.36]) {
    ctx.beginPath();
    smoothPath(ctx, ribbon(pts as Pt[], (i) => radius * wide * Math.pow(i / n, 1.3) * (1 + 0.2 * noise1(id * 13, i * 0.5))));
    ctx.fill();
  }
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
  fill(ctx, liquidBlob(n.x + s * 0.08, n.y + s * 0.12, s * 1.16, s * 1.12, id, t, 0.2, 7), P('navy'), 0.45);
  fill(ctx, cellOutline(d, d.lobes, { x: n.x, y: n.y, r: s, heading: 0, stretch: 0, t, points: 10 }), d.skin);
  // Matte light from the top left: a paler body set toward it, so the far side reads as shade, and one soft dab.
  fill(ctx, liquidBlob(n.x + s * LIGHT_X * 0.3, n.y + s * LIGHT_Y * 0.3, s * 0.68, s * 0.64, id + 1, t, 0.25, 8), mix(d.skin, d.body, 0.5), 0.85);
  fill(ctx, liquidBlob(n.x + s * LIGHT_X * 0.65, n.y + s * LIGHT_Y * 0.65, s * 0.36, s * 0.24, id + 2, t, 0.35, 6, -0.7), mix(d.body, [255, 255, 255], 0.35), 0.9);
}

// --- Effects ---------------------------------------------------------------------------------------

/**
 * A ring of paint (eating, dividing, fusing, being hurt): an uneven stroke round a circle that thins
 * and breaks up as it spreads, instead of fading. `t` 0 fresh .. 1 gone.
 */
export function paintedRing(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, width: number, t: number, c: Rgb, seed: number): void {
  if (t >= 1 || radius <= 0) return;
  const m = ctx.getTransform();
  const n = Math.max(24, Math.min(96, Math.round(radius * Math.hypot(m.a, m.b) * 0.6)));
  const line: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2;
    const rr = radius * (1 + 0.05 * noise1(seed, i * 0.7));
    line.push({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr });
  }
  const thin = Math.pow(1 - t, 1.3);
  // Where the noise is low the stroke runs out: the ring breaks into arcs as it thins. One smooth shape
  // (visual polish: stamped bristles looked scratchy when the stroke got thin); the finish gives it its glow.
  const half = (i: number): number => Math.max(0, width * thin * (0.6 + 0.8 * noise1(seed + 5, (i % n) * 0.45)) - width * 0.3 * t);
  ctx.fillStyle = rgba(c, 0.95 - 0.35 * t);
  ctx.beginPath();
  for (const p of ribbon(line, (k) => half(k) * 0.8)) ctx.lineTo(p.x, p.y);
  ctx.fill();
}

/** A flying drop of paint, drawn out along its motion like a splash. */
export function paintedDrop(ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number, size: number, c: Rgb, seed: number, time: number): void {
  if (size <= 0) return;
  const speed = Math.hypot(vx, vy);
  const pull = Math.min(2.2, speed / (size * 18 + 1e-6));
  // A teardrop: round in front, drawn out to a tail along its flight, which wobbles a little.
  const a = Math.atan2(vy, vx) + 0.08 * Math.sin(time * 9 + seed);
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  const tail = size * (1 + 1.5 * pull);
  ctx.fillStyle = rgba(c, 1);
  ctx.beginPath();
  ctx.arc(x, y, size, a - Math.PI / 2, a + Math.PI / 2);
  ctx.quadraticCurveTo(x - sin * size * 0.8 - cos * tail * 0.4, y + cos * size * 0.8 - sin * tail * 0.4, x - cos * tail, y - sin * tail);
  ctx.quadraticCurveTo(x + sin * size * 0.8 - cos * tail * 0.4, y - cos * size * 0.8 - sin * tail * 0.4, x + sin * size, y - cos * size);
  ctx.fill();
}

/** An electron of the reorganize meter: a small dab of paint on a dark rim. */
/** Electrons are baked once per colour and shape (100 duplicates: hundreds a frame), then stamped. */
const electronSprites = new Map<string, HTMLCanvasElement>();
const ELECTRON_PX = 12;
const ELECTRON_SHAPES = 4;

export function paintedElectron(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, c0: Rgb, alpha: number, seed: number): void {
  if (alpha <= 0.01 || size <= 0) return;
  const q = (v: number): number => Math.max(0, Math.min(255, Math.round(v / 12) * 12));
  const shape = ((seed % ELECTRON_SHAPES) + ELECTRON_SHAPES) % ELECTRON_SHAPES;
  const key = `${q(c0[0])},${q(c0[1])},${q(c0[2])}:${shape}`;
  let sprite = electronSprites.get(key);
  if (!sprite) {
    // A bright round bead in a soft halo of its own light (visual polish: hard specks read as noise).
    const half = Math.ceil(ELECTRON_PX * 3.2);
    sprite = document.createElement('canvas');
    sprite.width = sprite.height = half * 2;
    const g = sprite.getContext('2d')!;
    const c: Rgb = [q(c0[0]), q(c0[1]), q(c0[2])];
    const halo = g.createRadialGradient(half, half, ELECTRON_PX * 0.6, half, half, half);
    halo.addColorStop(0, rgba(c, 0.4));
    halo.addColorStop(0.4, rgba(c, 0.12));
    halo.addColorStop(1, rgba(c, 0));
    g.fillStyle = halo;
    g.fillRect(0, 0, half * 2, half * 2);
    fill(g, blob(half, half, ELECTRON_PX, ELECTRON_PX * 0.92, shape + 1, 0.12, 8), mix(c, [255, 255, 255], 0.35));
    electronSprites.set(key, sprite);
    if (electronSprites.size > 200) electronSprites.delete(electronSprites.keys().next().value as string);
  }
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * alpha;
  const k = size / ELECTRON_PX;
  const w = sprite.width * k;
  ctx.drawImage(sprite, x - w / 2, y - w / 2, w, w);
  ctx.globalAlpha = was;
}

/** The thread to a foraging cell: round beads along a gently waving line, thinning and spacing out as it gets hungry. */
export function paintedTether(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, strength: number, size: number, c: Rgb, seed: number, time: number): void {
  const len = Math.hypot(x1 - x0, y1 - y0);
  if (len < size) return;
  const nx = -(y1 - y0) / len;
  const ny = (x1 - x0) / len;
  const steps = Math.max(4, Math.min(24, Math.round(len / (size * 10))));
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const wave = Math.sin(f * 9 + time * 2 + seed) * size * 1.5 * Math.sin(f * Math.PI);
    ctx.lineTo(x0 + (x1 - x0) * f + nx * wave, y0 + (y1 - y0) * f + ny * wave);
  }
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.strokeStyle = rgba(c, 0.3 + 0.5 * strength);
  ctx.lineWidth = size * (0.7 + 0.7 * strength);
  ctx.setLineDash([0, size * (3.5 + 5 * (1 - strength))]);
  ctx.stroke();
  ctx.restore();
}

/** A soft streak, thin at the tail and bright at the head: currents and disturbed water. Baked once, stamped turned and stretched. */
let streakSprite: HTMLCanvasElement | null = null;
export function paintedStreak(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, width: number, alpha: number): void {
  if (!streakSprite) {
    streakSprite = document.createElement('canvas');
    streakSprite.width = 128;
    streakSprite.height = 16;
    const g = streakSprite.getContext('2d')!;
    const image = g.createImageData(128, 16);
    for (let j = 0; j < 16; j++) {
      for (let i = 0; i < 128; i++) {
        const u = (i + 0.5) / 128; // 0 tail .. 1 head
        const v = Math.abs((j + 0.5) / 8 - 1);
        const half = Math.max(0.02, 0.95 * Math.pow(u, 0.7) * Math.sqrt(Math.max(0, 1 - Math.pow(u, 14))));
        const a = Math.pow(u, 1.5) * Math.max(0, 1 - (v / half) ** 2);
        const k = (j * 128 + i) * 4;
        image.data.set([186, 232, 245, Math.round(255 * a)], k);
      }
    }
    g.putImageData(image, 0, 0);
  }
  const len = Math.hypot(dx, dy);
  if (len <= 0 || alpha <= 0.01) return;
  const was = ctx.globalAlpha;
  ctx.globalAlpha = was * alpha;
  ctx.save();
  // (x, y) is the head; (dx, dy) points from the tail to it.
  ctx.transform(dx / len, dy / len, -dy / len, dx / len, x, y);
  ctx.drawImage(streakSprite, -len, -width / 2, len, width);
  ctx.restore();
  ctx.globalAlpha = was;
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
// Owner, 2026-12-02: mutations are procedural cell species (CellDesign's 'mutant' role, one per
// mutation seed). A carrier is a large cell of its species inside a shell of armour plates; the
// duplicates born with its mutation are individuals of the same species; infected cells are the
// toxic version (CellDesign.toxicCell) of whatever they looked like. Traps are toxic puddles.

/** The shared sick palette (traps). */
export const SICK = {
  body: mix(P('moss'), P('slate'), 0.35),
  skin: mix(P('moss'), P('ink'), 0.45),
  blotch: mix(P('ink'), P('plum'), 0.35),
  glint: mix(P('lemon'), P('moss'), 0.55),
};

/** A pulse that stutters: it holds, then jumps, like a failing heartbeat (0..1). Used for everything toxic. */
export function stutter(seed: number, time: number): number {
  const step = Math.floor(time * 5 + seed * 0.37);
  const v = noise1(seed, step * 0.9);
  return Math.max(0, v) * (step % 3 === 0 ? 1 : 0.35);
}

/** Murky blotches. */
function blotches(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, seed: number, t: number, n: number): void {
  for (let k = 0; k < n; k++) {
    const q = drift(seed, 300 + k, t * 0.6, 0.2, 0.7);
    const px = x + Math.cos(q.a) * q.d * r;
    const py = y + Math.sin(q.a) * q.d * r;
    fill(ctx, liquidBlob(px, py, r * 0.16, r * 0.12, mixSeed(seed, 301, k), t, 0.45, 7), SICK.blotch, 0.85);
  }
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
 * A carrier: a large cell of its mutation's species (its own procedural design, complex inside) in a
 * shell of slate armour plates. Plates break away as its health drops; it shudders while being fed on.
 */
export function paintedCarrier(ctx: CanvasRenderingContext2D, e: CarrierLike, time: number, scale: number, d: CellDesign): void {
  if (e.alpha <= 0.01) return;
  carrierShell(ctx, e, time, d);
  const health = carrierHealth(e);
  // The body: its species' own cell, fully complex inside, slow.
  const look: CellLook = { level: 3, time: time * 0.6, scale, heading: Math.atan2(e.vy, e.vx), stretch: 0, readyPulse: 0 };
  // Worn down, it fades toward grey (hunger is how painted cells pale).
  paintedCell(ctx, { id: e.id, x: e.x, y: e.y, vx: e.vx, vy: e.vy, radius: carrierRadius(e), alpha: e.alpha, hunger: 0.9 * (1 - health), isMain: false }, look, d);
}

export type CarrierLike = EnemyLike & { hp: number; maxHp: number; attackers: number; antidote?: boolean };

export function carrierHealth(e: CarrierLike): number {
  return e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 1;
}

/** Its health shows (owner): it shrinks to 65% as it is worn down. */
export function carrierRadius(e: CarrierLike): number {
  return e.radius * (0.65 + 0.35 * carrierHealth(e)) * (1 + 0.05 * e.pulse);
}

/** The armour plates behind a carrier's body (also under the GPU look's liquid body). */
export function carrierShell(ctx: CanvasRenderingContext2D, e: CarrierLike, time: number, d: CellDesign): void {
  const health = carrierHealth(e);
  const r = carrierRadius(e);
  const t = time * 0.3 + e.id * 1.7;
  const shake = e.attackers > 0 ? 0.035 * Math.sin(time * 28) : 0;
  ctx.save();
  ctx.globalAlpha = e.alpha;
  // The shell behind the body: plates from just inside the rim to a little beyond it.
  const plates = 10;
  const left = Math.ceil(plates * health);
  for (let i = 0; i < left; i++) {
    const a0 = (i / plates) * Math.PI * 2 + t * 0.15 + shake;
    const a1 = a0 + ((Math.PI * 2) / plates) * 0.9;
    const pts: Pt[] = [];
    for (let k = 0; k <= 4; k++) {
      const a = a0 + ((a1 - a0) * k) / 4;
      pts.push({ x: e.x + Math.cos(a) * r * 1.2, y: e.y + Math.sin(a) * r * 1.2 });
    }
    for (let k = 4; k >= 0; k--) {
      const a = a0 + ((a1 - a0) * k) / 4;
      pts.push({ x: e.x + Math.cos(a) * r * 0.85, y: e.y + Math.sin(a) * r * 0.85 });
    }
    fill(ctx, pts, e.antidote ? [190, 238, 214] : mix(mix(P('slate'), P('ink'), 0.35), d.skin, 0.15));
    const mid = (a0 + a1) / 2;
    fill(ctx, blob(e.x + Math.cos(mid) * r * 1.1, e.y + Math.sin(mid) * r * 1.1, r * 0.06, r * 0.045, e.id + i, 0.2, 6, mid), mix(P('slate'), P('white'), 0.35), 0.8);
  }
  ctx.restore();
}

/**
 * The genes fixed into the main cell: a small dab of each mutation's colour circling just inside the
 * rim (bigger with more stacks; toxic ones murky and stuttering).
 */
export function paintedFixedGenes(ctx: CanvasRenderingContext2D, cell: CellLike, genes: readonly { colour: Rgb; toxic: boolean; stacks: number }[], time: number): void {
  if (cell.alpha <= 0.01 || genes.length === 0) return;
  const r = cell.radius;
  ctx.save();
  ctx.globalAlpha = cell.alpha;
  for (const [i, g] of genes.entries()) {
    const a = (i / genes.length) * Math.PI * 2 + time * 0.4;
    const s = r * (0.09 + 0.03 * g.stacks) * (g.toxic ? 1 + 0.3 * stutter(cell.id + i, time) : 1);
    const x = cell.x + Math.cos(a) * r * 0.72;
    const y = cell.y + Math.sin(a) * r * 0.72;
    fill(ctx, blob(x, y, s * 1.35, s * 1.25, cell.id + i * 5, 0.25, 7), P('navy'), 0.6);
    fill(ctx, blob(x, y, s, s * 0.9, cell.id + i * 5 + 1, g.toxic ? 0.45 : 0.25, 7), g.toxic ? mix(g.colour, P('moss'), 0.6) : g.colour);
  }
  ctx.restore();
}
