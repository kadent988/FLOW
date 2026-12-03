/**
 * ORIGIN's "pop" look (owner, 2026-12-02: very painterly, simple shapes, very patterned, vivid). Every
 * creature is one round disc of dye on a pale halo: a bloom of colour with a pattern on it (coral
 * veins, petals, stipple, rings, ticks, folded beans), more patterns as the cell evolves. The ground is
 * batik: bright strips flowing round outlined organelles, held back so the creatures stay strongest.
 *
 * The patterns are painted once into small textures and poured into the live outline, so the cells still
 * move like liquid and a busy screen stays cheap.
 */
import { cellOutline, liquidBlob, type CellDesign } from '../../core/painting/CellDesign.js';
import type { Pt } from '../../core/painting/FishDesign.js';
import { applyGrain, makeTexture, smoothPath, type Texture } from '../../core/painting/Painter.js';
import { ribbon } from '../../core/painting/PaintTrail.js';
import { mix, rgba, type PaintName, type Rgb } from '../../core/painting/Palette.js';
import { Rng, mixSeed, noise1 } from '../../core/painting/Random.js';
import { disc, eye, fillShape, paintColour as P, scaled, spikes, zoomOf, type OriginArt } from './ArtKit.js';
import { layeredBackground, paintedRing, stutter, type CellLike, type CellLook } from './PaintedOrigin.js';

const GROUND: Rgb = [255, 186, 46];
/** The pale resist line round every batik shape. */
const GUTTA: Rgb = [255, 226, 140];
const HALO = 'rgba(255, 250, 232, 0.95)';
const INK: Rgb = [44, 14, 58];

/** Stronger colour: away from grey, so it stays vivid on the bright ground. */
function vivid(c: Rgb, k = 0.3): Rgb {
  const g = (c[0] + c[1] + c[2]) / 3;
  return c.map((v) => Math.min(255, Math.max(0, g + (v - g) * (1 + k)))) as Rgb;
}

// --- Patterns (drawn in a frame where the cell's radius is 1) ------------------------------------------

type Motif = 'coral' | 'ticks' | 'stipple' | 'petals' | 'rings' | 'beans';
const MOTIFS: readonly Motif[] = ['coral', 'ticks', 'stipple', 'petals', 'rings', 'beans'];

/** A branching vein growing from (x, y): thick at the root, forking as it thins. */
function vein(ctx: CanvasRenderingContext2D, r: Rng, x: number, y: number, a: number, len: number, w: number, depth: number): void {
  const x2 = x + Math.cos(a) * len;
  const y2 = y + Math.sin(a) * len;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo((x + x2) / 2 + r.wobble() * len * 0.25, (y + y2) / 2 + r.wobble() * len * 0.25, x2, y2);
  ctx.stroke();
  if (depth <= 0) return;
  for (const side of [-1, 1]) if (r.chance(0.9)) vein(ctx, r, x2, y2, a + side * r.range(0.3, 0.85), len * r.range(0.6, 0.85), w * 0.68, depth - 1);
}

/** A bean with a pale outline and a folded line inside (a mitochondrion), centred on the origin. */
function bean(ctx: CanvasRenderingContext2D, r: Rng, len: number, half: number, outer: Rgb, inner: Rgb, line: Rgb): void {
  const bend = r.range(-0.35, 0.35) * len;
  const spine = (w: number, c: Rgb): void => {
    ctx.strokeStyle = rgba(c, 1);
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(-len / 2, 0);
    ctx.quadraticCurveTo(0, bend, len / 2, 0);
    ctx.stroke();
  };
  spine(half * 2.35, line);
  spine(half * 2, outer);
  spine(half * 1.45, inner);
  // The folds run from side to side across the curve of the bean.
  const n = Math.max(4, Math.round(len / (half * 0.42)));
  ctx.strokeStyle = rgba(line, 1);
  ctx.lineWidth = half * 0.15;
  ctx.beginPath();
  let px = -len / 2;
  let py = 0;
  ctx.moveTo(px, py);
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    const x = -len / 2 + len * u;
    const y = 2 * u * (1 - u) * bend;
    const swing = (i % 2 ? 1 : -1) * half * r.range(0.9, 1.5);
    ctx.bezierCurveTo(px + half * 0.15, py + swing, x - half * 0.15, y + swing, x, y);
    px = x;
    py = y;
  }
  ctx.stroke();
}

function motif(ctx: CanvasRenderingContext2D, r: Rng, m: Motif, main: Rgb, second: Rgb): void {
  ctx.strokeStyle = rgba(main, 1);
  ctx.fillStyle = rgba(main, 1);
  if (m === 'coral') {
    const n = r.int(6, 9);
    for (let i = 0; i < n; i++) {
      const a = ((i + r.wobble() * 0.25) / n) * Math.PI * 2;
      vein(ctx, r, Math.cos(a) * 1.05, Math.sin(a) * 1.05, a + Math.PI + r.wobble() * 0.3, 0.22, 0.085, 2);
    }
  } else if (m === 'ticks') {
    const n = r.int(26, 40);
    ctx.lineWidth = 0.05;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const from = 0.8 - 0.1 * r.float();
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * from, Math.sin(a) * from);
      ctx.lineTo(Math.cos(a) * 1.5, Math.sin(a) * 1.5);
      ctx.stroke();
    }
  } else if (m === 'stipple') {
    const drifts = r.int(1, 1e6);
    for (let i = 0; i < 130; i++) {
      const a = r.float() * Math.PI * 2;
      const q = 0.35 + 0.65 * Math.sqrt(r.float());
      // Dots gather in drifts, not evenly.
      if (noise1(drifts, a * 2.2 + q * 3) < -0.05) continue;
      disc(ctx, Math.cos(a) * q, Math.sin(a) * q, r.range(0.018, 0.05), rgba(r.chance(0.75) ? main : second, 1));
    }
  } else if (m === 'petals') {
    const n = r.int(7, 12);
    for (let i = 0; i < n; i++) {
      ctx.save();
      ctx.rotate((i / n) * Math.PI * 2);
      ctx.beginPath();
      ctx.ellipse(0.52, 0, 0.3, (1.15 / n) * r.range(0.8, 1.1), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  } else if (m === 'rings') {
    for (const [i, q] of [0.46, 0.6, 0.74, 0.88].entries()) {
      ctx.strokeStyle = rgba(i % 2 ? second : main, 1);
      ctx.lineWidth = 0.035 + 0.02 * r.float();
      const pts: Pt[] = [];
      for (let k = 0; k < 24; k++) {
        const a = (k / 24) * Math.PI * 2;
        const rr = q + (k % 2 ? 0.025 : -0.025);
        pts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr });
      }
      ctx.beginPath();
      smoothPath(ctx, pts);
      ctx.stroke();
    }
  } else {
    const n = r.int(4, 5);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r.wobble() * 0.2;
      ctx.save();
      ctx.translate(Math.cos(a) * 0.65, Math.sin(a) * 0.65);
      ctx.rotate(a + Math.PI / 2);
      bean(ctx, r, 0.36, 0.12, main, second, P('cream'));
      ctx.restore();
    }
  }
}

// --- Dye textures ----------------------------------------------------------------------------------------

/** The painted inside reaches this many radii from the centre, so a bulging rim never runs out of paint. */
const EXTENT = 1.7;
/** Texture sizes in pixels; the nearest one is used, so small cells do not shimmer. */
const SIZES = [32, 64, 128, 256, 512, 1024];
const KEEP = 220;
interface Dye {
  pattern: CanvasPattern | null;
  size: number;
}
const dyes = new Map<string, Dye>();

/** A cell's inside, painted once per design, level and size on screen: a dye bloom, its patterns, its nucleus. */
function dye(ctx: CanvasRenderingContext2D, d: CellDesign, level: number, px: number, nucleus: boolean): Dye {
  const want = px * EXTENT * 2;
  const size = SIZES.find((s) => s >= want * 0.85) ?? 1024;
  // Individuals share their species' seed but not its shade, so the colour is part of the key.
  const key = `${d.seed}:${d.role}:${d.body.map(Math.round).join()}:${level}:${nucleus}:${size}`;
  const have = dyes.get(key);
  if (have) {
    dyes.delete(key); // the most recently used goes last
    dyes.set(key, have);
    return have;
  }
  const { tex, ctx: g } = makeTexture(size, size, 1);
  const unit = size / (2 * EXTENT);
  g.setTransform(unit, 0, 0, unit, size / 2, size / 2);
  const r = new Rng(mixSeed(d.seed, 8100));
  const hunter = d.role === 'hunter';
  const body = vivid(d.body);
  const heart = vivid(d.heart);
  // The bloom: dye dropped in the middle, spreading outward and paling.
  const bloom = g.createRadialGradient(0, 0, 0, 0, 0, 1.1);
  bloom.addColorStop(0, rgba(hunter ? body : heart, 1));
  bloom.addColorStop(0.28, rgba(hunter ? body : mix(heart, body, 0.45), 1));
  bloom.addColorStop(0.6, rgba(body, 1));
  bloom.addColorStop(1, rgba(hunter ? body : mix(body, P('cream'), size <= 64 ? 0.1 : 0.4), 1));
  g.fillStyle = bloom;
  g.fillRect(-EXTENT, -EXTENT, 2 * EXTENT, 2 * EXTENT);
  // Feathered rays where the dye crept along the wet paper.
  for (let i = 0; i < 46; i++) {
    const a = ((i + r.float()) / 46) * Math.PI * 2;
    const to = r.range(0.75, 1.15);
    const half = r.range(0.04, 0.12);
    g.fillStyle = rgba(r.chance(0.6) ? body : heart, hunter ? 0.15 : r.range(0.15, 0.45));
    g.beginPath();
    g.moveTo(Math.cos(a - half) * 0.25, Math.sin(a - half) * 0.25);
    g.lineTo(Math.cos(a) * to, Math.sin(a) * to);
    g.lineTo(Math.cos(a + half) * 0.25, Math.sin(a + half) * 0.25);
    g.fill();
  }
  // Watercolour: overlapping translucent washes, each with a darker edge where the pigment dried.
  if (size >= 128) {
    for (let i = 0; i < 16; i++) {
      const a = r.float() * Math.PI * 2;
      const q = r.float() * 0.95;
      const rad = r.range(0.14, 0.42);
      const c = r.chance(0.5) ? heart : r.chance(0.5) ? body : vivid(d.partB);
      const wash = liquidBlob(Math.cos(a) * q, Math.sin(a) * q, rad, rad * r.range(0.6, 1), mixSeed(d.seed, 8300, i), 0, 0.5, 11);
      fillShape(g, wash, rgba(c, 0.16));
      g.strokeStyle = rgba(mix(c, INK, 0.35), hunter ? 0.1 : 0.22);
      g.lineWidth = 0.018;
      g.beginPath();
      smoothPath(g, wash);
      g.stroke();
    }
  }
  // Toxic versions (their rim has the extra ragged wave) are always veined in ink, whatever the species.
  const toxic = d.lobes.some((l) => l.freq === 7);
  if (toxic) motif(g, r, 'coral', INK, INK);
  else if (hunter) motif(g, r, 'coral', P('rose'), P('orange'));
  else {
    const order = [...MOTIFS].sort((a, b) => mixSeed(d.seed, MOTIFS.indexOf(a), 3) - mixSeed(d.seed, MOTIFS.indexOf(b), 3));
    const tones: [Rgb, Rgb][] = [
      [vivid(d.fold), vivid(d.partA)],
      [vivid(d.partA), vivid(d.partB)],
      [vivid(d.nucleus), vivid(d.spotColour)],
    ];
    // More patterns as the cell evolves.
    const count = level >= 3 ? 3 : level >= 1 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const [a, b] = tones[i] as [Rgb, Rgb];
      motif(g, r, order[i] as Motif, a, b);
    }
  }
  if (nucleus) {
    disc(g, 0, 0, d.nucleusSize + 0.05, rgba(P('cream'), 1));
    disc(g, 0, 0, d.nucleusSize, rgba(vivid(d.nucleus), 1));
    disc(g, 0.04, -0.03, d.nucleusSize * 0.5, rgba(heart, 1));
  }
  if (size >= 128) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    applyGrain(g, size, size, 0.45);
  }
  const made = { pattern: ctx.createPattern(tex.canvas, 'no-repeat'), size };
  dyes.set(key, made);
  if (dyes.size > KEEP) dyes.delete(dyes.keys().next().value as string);
  return made;
}

// --- Creatures -------------------------------------------------------------------------------------------

interface PopBody {
  x: number;
  y: number;
  r: number;
  heading: number;
  stretch: number;
  t: number;
  level: number;
  nucleus: boolean;
  /** Thickness of the ink line round it (fraction of the radius). */
  line: number;
  shiver?: number;
  /** 0..1 washed out to grey (hungry, worn down). */
  grey?: number;
  /** Drawn between the halo and the body (spikes). */
  under?: (rim: Pt[]) => void;
}

/** A disc of dye: pale halo, inked skin, and its pattern poured into the live outline. */
function popBody(ctx: CanvasRenderingContext2D, d: CellDesign, b: PopBody): void {
  const z = zoomOf(ctx);
  const px = b.r * z;
  const n = Math.max(10, Math.min(28, Math.round(px)));
  // Rounder than the painted cells, so the pattern inside reads as one whole disc.
  const rim = cellOutline(d, d.lobes, { x: b.x, y: b.y, r: b.r, heading: b.heading, stretch: b.stretch, t: b.t, points: n, shiver: b.shiver ?? 0 }).map((p) => {
    const l = Math.hypot(p.x - b.x, p.y - b.y) || 1;
    const k = 0.42 + (0.58 * b.r) / l;
    return { x: b.x + (p.x - b.x) * k, y: b.y + (p.y - b.y) * k };
  });
  fillShape(ctx, scaled(rim, b.x, b.y, 1 + Math.min(0.16, 9 / px) + 2 / Math.max(6, px)), HALO);
  b.under?.(rim);
  fillShape(ctx, rim, rgba(vivid(d.skin), 1));
  ctx.strokeStyle = rgba(INK, 1);
  ctx.lineWidth = Math.max(1 / z, Math.min(b.r * b.line, 6 / z));
  ctx.beginPath();
  smoothPath(ctx, rim);
  ctx.stroke();
  const inside = scaled(rim, b.x, b.y, 1 - Math.min(d.skinWidth * 0.7, 14 / px));
  const { pattern, size } = dye(ctx, d, b.level, px, b.nucleus);
  if (pattern) {
    const s = (2 * EXTENT * b.r) / size;
    const sx = 1 + 0.3 * b.stretch;
    const heading = (b.heading * 180) / Math.PI;
    // The pattern turns slowly, and is drawn out along the motion at speed.
    pattern.setTransform(
      new DOMMatrix()
        .translate(b.x, b.y)
        .rotate(heading)
        .scale(s * sx, s / Math.sqrt(sx))
        .rotate(((b.t * 6) % 360) - heading)
        .translate(-size / 2, -size / 2),
    );
    fillShape(ctx, inside, pattern);
  } else fillShape(ctx, inside, rgba(d.body, 1));
  if (b.grey && b.grey > 0.02) fillShape(ctx, rim, rgba([196, 186, 168], 0.75 * b.grey));
}

function popCell(ctx: CanvasRenderingContext2D, cell: CellLike, o: CellLook, d: CellDesign): void {
  const hunger = cell.isMain ? 0 : cell.hunger;
  const alpha = cell.alpha * (1 - 0.35 * hunger);
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  popBody(ctx, d, {
    x: cell.x,
    y: cell.y,
    r: cell.radius * (1 - 0.12 * hunger) * (1 + 0.06 * o.readyPulse),
    heading: o.heading,
    stretch: o.stretch,
    t: o.time * (1 + 1.5 * hunger * hunger) + cell.id * 7.3,
    level: Math.min(4, Math.max(0, Math.round(o.level))),
    nucleus: true,
    line: cell.isMain ? 0.1 : 0.06,
    shiver: 0.03 * hunger,
    grey: hunger,
  });
  ctx.restore();
}

// --- Ground ----------------------------------------------------------------------------------------------

/** Batik: organelles with pale outlines, and strips that flow round them. Everything wraps, so it tiles. */
function batikTile(size: number, res: number, seed: number): Texture {
  const { tex, ctx } = makeTexture(size, size, res);
  const r = new Rng(mixSeed(seed, 8800));
  ctx.fillStyle = rgba(GROUND, 1);
  ctx.fillRect(0, 0, size, size);
  // The ground is a wet wash: deeper and paler pools of the same gold running into each other.
  for (let i = 0; i < 60; i++) {
    const x = r.float() * size;
    const y = r.float() * size;
    const rad = r.range(90, 340);
    const c = r.pick([[255, 150, 20], [255, 212, 70], [250, 128, 40], [255, 224, 120]] as Rgb[]);
    const a = r.range(0.2, 0.5);
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        g.addColorStop(0, rgba(c, a));
        g.addColorStop(0.7, rgba(c, a * 0.7));
        g.addColorStop(1, rgba(c, 0));
        disc(ctx, x + ox, y + oy, rad, g);
      }
    }
  }
  // Everything leans toward the ground colour: the creatures must stay the strongest thing on screen.
  const back = (c: Rgb, k = 0.42): Rgb => mix(vivid(c), GROUND, k);
  const wrapped = (x: number, y: number, reach: number, draw: () => void): void => {
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        if (x + ox + reach < 0 || x + ox - reach > size || y + oy + reach < 0 || y + oy - reach > size) continue;
        ctx.save();
        ctx.translate(x + ox, y + oy);
        draw();
        ctx.restore();
      }
    }
  };
  /** The shortest way round the tile. */
  const near = (v: number): number => v - size * Math.round(v / size);

  // Organelles first, spaced apart.
  const things: { x: number; y: number; r: number }[] = [];
  const place = (rad: number): { x: number; y: number; r: number } | null => {
    for (let k = 0; k < 60; k++) {
      const p = { x: r.float() * size, y: r.float() * size, r: rad };
      if (things.every((q) => Math.hypot(near(q.x - p.x), near(q.y - p.y)) > q.r + p.r + 34)) {
        things.push(p);
        return p;
      }
    }
    return null;
  };
  for (let i = 0; i < 3; i++) {
    // A great blue nucleus, stippled, with ripples and a dark eye.
    const p = place(r.range(170, 240));
    if (!p) continue;
    const s = mixSeed(seed, 8900, i);
    const shape = liquidBlob(0, 0, p.r, p.r * 0.95, s, 0, 0.08, 14);
    wrapped(p.x, p.y, p.r * 1.2, () => {
      const q = new Rng(s);
      fillShape(ctx, scaled(shape, 0, 0, 1.035), rgba(GUTTA, 1));
      fillShape(ctx, shape, rgba([96, 176, 236], 1));
      // Loose brush marks inside, following the round.
      for (let k = 0; k < 60; k++) {
        const a = q.float() * Math.PI * 2;
        const dd = q.range(0.25, 0.86) * p.r;
        const c: Rgb = q.pick([[60, 130, 225], [150, 214, 246], [110, 120, 225], [70, 190, 215]] as Rgb[]);
        ctx.strokeStyle = rgba(c, 0.3);
        ctx.lineWidth = q.range(6, 20);
        ctx.beginPath();
        ctx.arc(0, 0, dd, a, a + q.range(0.2, 0.8));
        ctx.stroke();
      }
      ctx.lineWidth = 5;
      ctx.strokeStyle = rgba(back(P('cobalt'), 0.3), 0.2);
      for (let k = 1; k <= 5; k++) {
        ctx.beginPath();
        smoothPath(ctx, scaled(shape, 0, 0, k * 0.17));
        ctx.stroke();
      }
      for (let k = 0; k < 260; k++) {
        const a = q.float() * Math.PI * 2;
        const dd = Math.sqrt(q.float()) * 0.92;
        if (dd < 0.86 && noise1(s, a * 1.8 + dd * 4) < 0.05) continue;
        disc(ctx, Math.cos(a) * dd * p.r, Math.sin(a) * dd * p.r * 0.95, q.range(2, 6), rgba([40, 80, 205], 0.75));
      }
      disc(ctx, p.r * 0.1, p.r * 0.1, p.r * 0.2 + 4, rgba(GUTTA, 1));
      disc(ctx, p.r * 0.1, p.r * 0.1, p.r * 0.2, rgba(back(P('cobalt'), 0.25), 1));
    });
  }
  for (let i = 0; i < 17; i++) {
    const p = place(r.range(52, 84));
    if (!p) continue;
    const turn = r.float() * Math.PI;
    const s = mixSeed(seed, 9000, i);
    const colours: [Rgb, Rgb] = i % 2 ? [[168, 74, 196], [236, 84, 150]] : [[238, 92, 150], [150, 50, 140]];
    wrapped(p.x, p.y, p.r * 1.6, () => {
      ctx.rotate(turn);
      bean(ctx, new Rng(s), p.r * 1.45, p.r * 0.36, colours[0], colours[1], GUTTA);
    });
  }
  for (let i = 0; i < 26; i++) {
    const p = place(r.range(9, 38));
    if (!p) continue;
    const c = back(r.pick([P('lemon'), P('yellow'), P('vermilion'), [170, 50, 50] as Rgb]), 0.25);
    wrapped(p.x, p.y, p.r + 8, () => {
      disc(ctx, 0, 0, p.r + 3, rgba(GUTTA, 1));
      disc(ctx, 0, 0, p.r, rgba(c, 1));
    });
  }

  // Strips: lines traced along a smooth field that bends round the organelles, never touching.
  const step = 5;
  const cells = Math.ceil(size / step);
  const taken = new Uint8Array(cells * cells);
  const index = (cx: number, cy: number): number => (((cy % cells) + cells) % cells) * cells + (((cx % cells) + cells) % cells);
  const mark = (x: number, y: number, rad: number): void => {
    const k = Math.ceil(rad / step);
    const cx = Math.floor(x / step);
    const cy = Math.floor(y / step);
    for (let i = -k; i <= k; i++) for (let j = -k; j <= k; j++) if ((i * i + j * j) * step * step <= rad * rad) taken[index(cx + i, cy + j)] = 1;
  };
  const free = (x: number, y: number): boolean => taken[index(Math.floor(x / step), Math.floor(y / step))] === 0;
  const half = 8;
  for (const t of things) mark(t.x, t.y, t.r + half + 7);
  const w = (Math.PI * 2) / size;
  const p1 = r.float() * 6;
  const p2 = r.float() * 6;
  const angle = (x: number, y: number): number => {
    // Whole waves across the tile, so the field wraps too.
    const a = 1.1 * Math.sin(w * x + p1) + 1.1 * Math.cos(w * 2 * y + p2) + 0.5 * Math.sin(w * (2 * x + y));
    let ux = Math.cos(a);
    let uy = Math.sin(a);
    for (const t of things) {
      const dx = near(x - t.x);
      const dy = near(y - t.y);
      const dist = Math.hypot(dx, dy) || 1;
      const pull = Math.max(0, 1 - Math.max(0, dist - t.r) / (t.r * 0.9 + 40));
      if (pull <= 0) continue;
      // Along the organelle's edge, whichever way is closer to the flow.
      const side = -dy * ux + dx * uy >= 0 ? 1 : -1;
      ux += ((-dy / dist) * side - ux) * pull;
      uy += ((dx / dist) * side - uy) * pull;
    }
    return Math.atan2(uy, ux);
  };
  const strips: Rgb[] = [back(P('leaf'), 0.3), back([110, 170, 30], 0.3), back(P('orange'), 0.2), back(P('leaf'), 0.3)];
  for (let i = 0; i < 2600; i++) {
    let x = r.float() * size;
    let y = r.float() * size;
    if (!free(x, y)) continue;
    const line: Pt[] = [{ x, y }];
    const steps = r.int(10, 60);
    let last = angle(x, y);
    for (let k = 0; k < steps; k++) {
      const a = angle(x, y);
      // Where the field breaks the stroke ends, instead of kinking.
      if (Math.cos(a - last) < 0.9) break;
      last = a;
      x += Math.cos(a) * 8;
      y += Math.sin(a) * 8;
      if (!free(x, y)) break;
      line.push({ x, y });
    }
    if (line.length < 4) {
      mark(x, y, half); // too short to be a stroke: leave a gap of bare ground
      continue;
    }
    for (const p of line) mark(p.x, p.y, half * 2 + 7);
    const c = r.pick(strips);
    const s = mixSeed(seed, 9200, i);
    const o = line[0] as Pt;
    wrapped(o.x, o.y, line.length * 8 + 20, () => {
      // One loaded brush stroke: swelling and thinning, pointed at the end, with bristle streaks.
      const q = new Rng(s);
      const pts = line.map((p) => ({ x: p.x - o.x, y: p.y - o.y }));
      const last = pts.length - 1;
      const fat = q.range(0.8, 1.2);
      const width = (i: number): number => half * fat * Math.min(1, 0.35 + i * 0.3) * Math.min(1, 0.2 + (last - i) * 0.16) * (1 + 0.28 * noise1(s, i * 0.35));
      fillShape(ctx, ribbon(pts, (i) => width(i) + 2.6), rgba(GUTTA, 1));
      fillShape(ctx, ribbon(pts, width), rgba(c, 1));
      for (let k = 0; k < 5; k++) {
        const side = q.range(-0.7, 0.7);
        const from = q.int(0, Math.floor(last * 0.5));
        const to = q.int(Math.ceil(last * 0.5), last);
        ctx.strokeStyle = rgba(k % 2 ? mix(c, P('lemon'), 0.55) : mix(c, [20, 90, 40], 0.45), 0.5);
        ctx.lineWidth = q.range(0.8, 2.4);
        ctx.beginPath();
        for (let i = from; i <= to; i++) {
          const p = pts[i] as Pt;
          const n = pts[Math.min(last, i + 1)] as Pt;
          const m = pts[Math.max(0, i - 1)] as Pt;
          const l = Math.hypot(n.x - m.x, n.y - m.y) || 1;
          const off = side * width(i);
          ctx.lineTo(p.x - ((n.y - m.y) / l) * off, p.y + ((n.x - m.x) / l) * off);
        }
        ctx.stroke();
      }
    });
  }
  applyGrain(ctx, size, size, 0.5);
  return tex;
}

/** Nearer: a few drops of dye out of focus, sparse and see-through. */
function dropsTile(size: number, res: number, seed: number): Texture {
  const { tex, ctx } = makeTexture(size, size, res);
  const r = new Rng(mixSeed(seed, 9300));
  const colours: PaintName[] = ['rose', 'vermilion', 'rose', 'lemon'];
  for (let i = 0; i < 15; i++) {
    const x = r.float() * size;
    const y = r.float() * size;
    const rad = r.range(26, 70);
    const c = vivid(P(r.pick(colours)));
    for (const ox of [-size, 0, size]) {
      for (const oy of [-size, 0, size]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        g.addColorStop(0, rgba(mix(c, INK, 0.45), 0.5));
        g.addColorStop(0.2, rgba(c, 0.38));
        g.addColorStop(0.55, rgba(c, 0.32));
        g.addColorStop(0.68, rgba(P('cream'), 0.4));
        g.addColorStop(1, rgba(P('cream'), 0));
        disc(ctx, x + ox, y + oy, rad, g);
      }
    }
  }
  return tex;
}

/** Tile, parallax, size. */
const LAYERS: readonly [number, number, number][] = [
  [0, 0.16, 0.8],
  [1, 0.42, 1.1],
];

// --- The look --------------------------------------------------------------------------------------------

const FOOD: readonly Rgb[] = [
  [236, 20, 120],
  [30, 90, 230],
  [240, 50, 30],
];

export const popArt: OriginArt = {
  id: 'pop',
  name: 'Pop dye and batik',
  background: (ctx, w, h, camX, camY, scale, d, shrink) =>
    layeredBackground(ctx, w, h, camX, camY, scale, `pop:${d.seed}`, LAYERS, (layer, size, res) => (layer === 0 ? batikTile(size, res, d.seed) : dropsTile(size, res, d.seed)), shrink),
  cell: popCell,
  enemy(ctx, e, time, scale, d) {
    if (e.alpha <= 0.01) return;
    const hunter = e.kind === 'hunter';
    const r = e.radius * (1 + 0.1 * e.pulse);
    const heading = Math.atan2(e.vy, e.vx);
    const t = time + e.id * 5.1;
    const under = (rim: Pt[]): void => {
      const every = Math.max(1, Math.round(rim.length / d.spikes));
      spikes(ctx, rim.filter((_, i) => i % every === 0), e.x, e.y, r, d.spikeLength + 0.12, 0.17, t, e.pulse, rgba(INK, 1));
    };
    ctx.save();
    ctx.globalAlpha = e.alpha;
    popBody(ctx, d, {
      x: e.x,
      y: e.y,
      r,
      heading,
      stretch: Math.min(0.6, Math.hypot(e.vx, e.vy) / (300 * scale)),
      t,
      level: 0,
      nucleus: !hunter,
      line: hunter ? 0.12 : 0.05,
      ...(hunter ? { under } : {}),
    });
    if (hunter) eye(ctx, e.x, e.y, r, heading);
    ctx.restore();
  },
  carrier(ctx, e, time, scale, d) {
    if (e.alpha <= 0.01) return;
    const health = e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 1;
    const r = e.radius * (0.65 + 0.35 * health) * (1 + 0.05 * e.pulse);
    const turn = time * 0.05 + e.id + (e.attackers > 0 ? 0.035 * Math.sin(time * 28) : 0);
    // Armour: a ring of bold inked beads in two colours; they drop off as it is worn down.
    const beads = 16;
    const size = r * 0.2;
    const at: Pt[] = [];
    for (let i = 0; i < Math.ceil(beads * health); i++) {
      const a = (i / beads) * Math.PI * 2 + turn;
      at.push({ x: e.x + Math.cos(a) * r * 1.22, y: e.y + Math.sin(a) * r * 1.22 });
    }
    ctx.save();
    ctx.globalAlpha = e.alpha;
    for (const p of at) disc(ctx, p.x, p.y, size * 1.3, HALO);
    for (const [i, p] of at.entries()) {
      disc(ctx, p.x, p.y, size, rgba(INK, 1));
      disc(ctx, p.x, p.y, size * 0.72, rgba(e.antidote ? P(i % 2 ? 'white' : 'yellow') : vivid(i % 2 ? d.fold : d.partA), 1));
    }
    ctx.restore();
    const look: CellLook = { level: 4, time: time * 0.6, scale, heading: Math.atan2(e.vy, e.vx), stretch: 0, readyPulse: 0 };
    popCell(ctx, { id: e.id, x: e.x, y: e.y, vx: e.vx, vy: e.vy, radius: r, alpha: e.alpha, hunger: 0.9 * (1 - health), isMain: false }, look, d);
  },
  trap(ctx, trap, time) {
    const r = trap.radius;
    const s = stutter(trap.id, time);
    const pool = liquidBlob(trap.x, trap.y, r, r * 0.94, trap.id + 1, time * 0.4, 0.3, 16);
    fillShape(ctx, scaled(pool, trap.x, trap.y, 1.07), rgba(INK, 0.9));
    fillShape(ctx, pool, rgba([150, 160, 30], 1));
    fillShape(ctx, scaled(pool, trap.x, trap.y, 0.72 + 0.08 * s), rgba([86, 104, 20], 1));
    // Ink veins creeping in from the edge (seeded by the trap, so they hold still).
    const q = new Rng(mixSeed(trap.id, 9500));
    ctx.save();
    ctx.translate(trap.x, trap.y);
    ctx.scale(r, r);
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(INK, 1);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + q.wobble() * 0.2;
      vein(ctx, q, Math.cos(a) * 0.9, Math.sin(a) * 0.9, a + Math.PI, 0.22, 0.075, 2);
    }
    ctx.restore();
    if (s > 0.05) paintedRing(ctx, trap.x, trap.y, r * (0.55 + 0.4 * s), Math.max(1, r * 0.05), 0.3 + 0.5 * (1 - s), P('lemon'), trap.id + 9);
  },
  nutrient(ctx, n, r, time, id) {
    const s = r * 1.5 * (1 + 0.12 * Math.sin(n.phase * 3));
    const drop = liquidBlob(n.x, n.y, s, s * 0.94, id, time, 0.18, 8);
    fillShape(ctx, scaled(drop, n.x, n.y, 1.5), HALO);
    fillShape(ctx, drop, rgba(FOOD[id % FOOD.length] as Rgb, 1));
    disc(ctx, n.x, n.y, s * 0.42, rgba(INK, 1));
  },
  // Pale effects would vanish on the bright ground: the same hue as a strong dye.
  effect(c) {
    const low = Math.min(c[0], c[1], c[2]) * 0.92;
    const top = Math.max(c[0], c[1], c[2]) - low;
    return c.map((v) => ((v - low) / Math.max(1, top)) * 190) as Rgb;
  },
  ground: () => GROUND,
  air: '255,250,232',
  mark: '44,14,58',
  warn: '44,14,58',
};
