/**
 * The background at each scale tier (owner 2026-12-07, second pass): the same out-of-focus, layered pours
 * as the start, with only the shapes in it changing. Tier 0 is the simplest, the most condensed space: the
 * run's own pours. With every tier, larger and larger organisms emerge in the background, painted soft in
 * the pour's own colours (proposal: 1 cells, 2 colonies, 3 ciliates, 4 worms, 5 water fleas, 6 a larval
 * fish), and a few of the next size class's creatures sit in the middle layer. Colours are kept low in
 * saturation so the game in front stays clear. Dust motes for every tier are added here too.
 */
import { liquidBlob, type PourDesign } from '../../core/painting/CellDesign.js';
import type { Pt } from '../../core/painting/FishDesign.js';
import { blob, smoothPath } from '../../core/painting/Painter.js';
import { desaturate, mix, rgba, type Rgb } from '../../core/painting/Palette.js';
import { Rng, mixSeed } from '../../core/painting/Random.js';

/** Paints one creature (the stage's own enemy look) at (x, y) with radius r; `i` picks which. */
export type CreaturePainter = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number, i: number, heading: number) => void;

/** A tier's background: the run's own pour, plus which tier it is and the next size's creatures. */
export interface TierPour extends PourDesign {
  theme: number;
  creatures: CreaturePainter | null;
}

/** How grey the background's colours are made (0 = as designed, 1 = grey): low, so the game reads (owner). */
export const BACKGROUND_DESAT = 0.45;

/** A tier's background: the run's own pours with a new seed, so the pattern is new too. */
export function tierBackdrop(pour: PourDesign, tier: number, creatures: CreaturePainter | null): TierPour {
  return { ...pour, seed: mixSeed(pour.seed, 7100 + tier), theme: tier, creatures };
}

export function isTierPour(d: PourDesign): d is TierPour {
  return typeof (d as TierPour).theme === 'number';
}

type Kind = 'cell' | 'colony' | 'ciliate' | 'worm' | 'flea' | 'larva';

/** Per tier: what emerges far behind (big, very soft) and nearer (smaller), and how big (tile units). */
const TIERS: Record<number, { far: Kind; farSize: [number, number]; farCount: number; mid: Kind; midSize: [number, number]; midCount: number }> = {
  1: { far: 'cell', farSize: [150, 230], farCount: 4, mid: 'cell', midSize: [45, 80], midCount: 5 },
  2: { far: 'colony', farSize: [110, 160], farCount: 3, mid: 'cell', midSize: [60, 100], midCount: 4 },
  3: { far: 'ciliate', farSize: [260, 360], farCount: 3, mid: 'colony', midSize: [50, 70], midCount: 3 },
  4: { far: 'worm', farSize: [360, 480], farCount: 2, mid: 'ciliate', midSize: [110, 160], midCount: 3 },
  5: { far: 'flea', farSize: [420, 560], farCount: 2, mid: 'worm', midSize: [170, 230], midCount: 2 },
  6: { far: 'larva', farSize: [600, 760], farCount: 1, mid: 'flea', midSize: [170, 230], midCount: 3 },
};

/**
 * Paint a tier's extras into tile `layer` (0 far, 1 middle, 2 near) after its pours: the tier's organisms
 * (far and middle), the next size's creatures (middle), and dust (all tiers, all layers).
 */
export function paintTierExtras(ctx: CanvasRenderingContext2D, layer: number, T: number, d: PourDesign): void {
  const r = new Rng(mixSeed(d.seed, 7300, layer));
  if (isBossPour(d)) {
    paintBossExtras(ctx, layer, T, d);
    dust(ctx, T, r, d, layer);
    return;
  }
  const tier = isTierPour(d) ? d.theme : 0;
  const plan = TIERS[tier];
  if (plan && layer === 0) organisms(ctx, T, r, d, plan.far, plan.farSize, plan.farCount, 0.55);
  if (plan && layer === 1) organisms(ctx, T, r, d, plan.mid, plan.midSize, plan.midCount, 0.4);
  if (layer === 1 && isTierPour(d) && d.creatures) creatures(ctx, T, r, d, d.creatures);
  dust(ctx, T, r, d, layer);
}

// --- Organisms ------------------------------------------------------------------------------------

/** Draw `fn` at (x, y) and at its copies across the tile's edges, so the tile repeats without a seam. */
function wrapped(T: number, x: number, y: number, reach: number, fn: (x: number, y: number) => void): void {
  for (const ox of [-T, 0, T]) {
    for (const oy of [-T, 0, T]) {
      const px = x + ox;
      const py = y + oy;
      if (px + reach < 0 || px - reach > T || py + reach < 0 || py - reach > T) continue;
      fn(px, py);
    }
  }
}

function fill(ctx: CanvasRenderingContext2D, pts: Pt[], c: Rgb, a: number): void {
  ctx.fillStyle = rgba(c, a);
  ctx.beginPath();
  smoothPath(ctx, pts);
  ctx.fill();
}

const LIGHT_X = -0.38;
const LIGHT_Y = -0.42;
const PALE: Rgb = [200, 206, 212];

/** The colours of one organism, from the pour, pushed toward its base and greyed. */
function tones(r: Rng, d: PourDesign, push: number): { body: Rgb; shade: Rgb; pale: Rgb; dark: Rgb } {
  const light = d.colours.filter((q) => q[0] + q[1] + q[2] > 200);
  const body = desaturate(mix(r.pick(light.length > 0 ? light : d.colours), d.base, push), BACKGROUND_DESAT);
  return { body, shade: mix(body, d.base, 0.4), pale: desaturate(mix(body, PALE, 0.3), BACKGROUND_DESAT), dark: mix(body, d.base, 0.65) };
}

/**
 * One soft body in the pour style: a shadow edge, the body, a darker fold, a pale patch toward the light.
 * Returns its outline (local to x, y).
 */
function softBody(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, angle: number, seed: number, t: ReturnType<typeof tones>, rough = 0.3): Pt[] {
  const pts = liquidBlob(0, 0, rx, ry, seed, 0, rough, 12, angle);
  const at = (q: Pt[], s = 1): Pt[] => q.map((p) => ({ x: x + p.x * s, y: y + p.y * s }));
  fill(ctx, at(pts.map((p) => ({ x: p.x * 1.05, y: p.y * 1.05 + rx * 0.05 }))), t.shade, 1);
  fill(ctx, at(pts), t.body, 1);
  ctx.save();
  ctx.beginPath();
  smoothPath(ctx, at(pts));
  ctx.clip();
  fill(ctx, at(liquidBlob(-rx * 0.3 * LIGHT_X, -ry * 0.3 * LIGHT_Y, rx * 0.5, ry * 0.3, seed + 1, 0, 0.5, 10, angle)), mix(t.body, t.shade, 0.6), 0.7);
  fill(ctx, at(liquidBlob(rx * 0.3 * LIGHT_X, ry * 0.3 * LIGHT_Y, rx * 0.5, ry * 0.32, seed + 2, 0, 0.5, 10, angle)), t.pale, 0.45);
  ctx.restore();
  return pts;
}

function nucleus(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, seed: number, t: ReturnType<typeof tones>): void {
  fill(ctx, blob(x, y, s, s * 0.85, seed, 0.25, 9), t.dark, 0.85);
  fill(ctx, blob(x + s * 0.25 * LIGHT_X, y + s * 0.25 * LIGHT_Y, s * 0.4, s * 0.3, seed + 1, 0.3, 7), t.pale, 0.35);
}

/** Short hairs around an outline (cilia, legs), in the shade colour. */
function hairs(ctx: CanvasRenderingContext2D, x: number, y: number, pts: Pt[], len: number, t: ReturnType<typeof tones>, every = 1): void {
  ctx.strokeStyle = rgba(t.pale, 0.35);
  ctx.lineWidth = Math.max(1.5, len * 0.18);
  ctx.lineCap = 'round';
  for (let i = 0; i < pts.length; i += every) {
    const p = pts[i] as Pt;
    const l = Math.hypot(p.x, p.y) || 1;
    ctx.beginPath();
    ctx.moveTo(x + p.x, y + p.y);
    ctx.lineTo(x + p.x + (p.x / l) * len, y + p.y + (p.y / l) * len);
    ctx.stroke();
  }
}

function organism(ctx: CanvasRenderingContext2D, kind: Kind, x: number, y: number, s: number, angle: number, seed: number, r: Rng, d: PourDesign, push: number): void {
  const t = tones(r, d, push);
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const along = (u: number, v: number): Pt => ({ x: x + ca * u - sa * v, y: y + sa * u + ca * v });
  switch (kind) {
    case 'cell': {
      softBody(ctx, x, y, s, s * 0.9, angle, seed, t);
      nucleus(ctx, x + s * 0.15, y - s * 0.05, s * 0.3, seed + 5, t);
      for (let k = 0; k < 6; k++) fill(ctx, blob(x + Math.cos(k * 1.7 + seed) * s * 0.55, y + Math.sin(k * 1.7 + seed) * s * 0.5, s * 0.07, s * 0.06, seed + 10 + k, 0.3, 6), t.pale, 0.35);
      break;
    }
    case 'colony': {
      // A few cells pressed together in a clump.
      const n = 5;
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + angle;
        const q = k === 0 ? 0 : 1;
        const p = { x: x + Math.cos(a) * s * 1.1 * q, y: y + Math.sin(a) * s * 1.1 * q };
        softBody(ctx, p.x, p.y, s * 0.75, s * 0.7, a, seed + k * 13, t);
        nucleus(ctx, p.x, p.y, s * 0.2, seed + k * 13 + 5, t);
      }
      break;
    }
    case 'ciliate': {
      // A slipper: long, with a groove and hairs all round.
      const pts = softBody(ctx, x, y, s, s * 0.42, angle, seed, t, 0.18);
      hairs(ctx, x, y, pts, s * 0.07, t);
      const g1 = along(-s * 0.2, -s * 0.05);
      fill(ctx, blob(g1.x, g1.y, s * 0.35, s * 0.08, seed + 3, 0.2, 8, angle + 0.3), t.dark, 0.6);
      const n = along(s * 0.25, s * 0.05);
      nucleus(ctx, n.x, n.y, s * 0.16, seed + 5, t);
      break;
    }
    case 'worm': {
      // A segmented body, thick to thin, curving.
      const segs = 9;
      for (let k = segs - 1; k >= 0; k--) {
        const u = (k / (segs - 1) - 0.5) * s * 2.2;
        const v = Math.sin(k * 0.7 + seed) * s * 0.18;
        const p = along(u, v);
        const w = s * 0.32 * (1 - 0.6 * (k / (segs - 1)));
        softBody(ctx, p.x, p.y, w, w * 0.85, angle, seed + k * 7, t, 0.15);
      }
      const head = along(-s * 1.1, Math.sin(seed) * s * 0.18);
      // A crown of hairs at the head.
      ctx.strokeStyle = rgba(t.pale, 0.35);
      ctx.lineWidth = s * 0.02;
      for (let k = 0; k < 9; k++) {
        const a = angle + Math.PI + (k / 8 - 0.5) * 2.2;
        ctx.beginPath();
        ctx.moveTo(head.x + Math.cos(a) * s * 0.28, head.y + Math.sin(a) * s * 0.28);
        ctx.lineTo(head.x + Math.cos(a) * s * 0.45, head.y + Math.sin(a) * s * 0.45);
        ctx.stroke();
      }
      break;
    }
    case 'flea': {
      // A clear shell, a dark eye, two branched swimming arms, a tail spine.
      ctx.strokeStyle = rgba(t.shade, 0.8);
      ctx.lineCap = 'round';
      ctx.lineWidth = s * 0.06;
      for (const side of [-1, 1]) {
        const root = along(-s * 0.55, side * s * 0.2);
        const mid = along(-s * 0.9, side * s * 0.95);
        ctx.beginPath();
        ctx.moveTo(root.x, root.y);
        ctx.lineTo(mid.x, mid.y);
        ctx.stroke();
        for (const fork of [-0.35, 0.35]) {
          const tip = along(-s * 0.5 + fork * s, side * s * 1.35);
          ctx.beginPath();
          ctx.moveTo(mid.x, mid.y);
          ctx.lineTo(tip.x, tip.y);
          ctx.stroke();
        }
      }
      const spine = along(s * 1.5, s * 0.15);
      const back = along(s * 0.8, 0);
      ctx.beginPath();
      ctx.moveTo(back.x, back.y);
      ctx.lineTo(spine.x, spine.y);
      ctx.stroke();
      const shell = softBody(ctx, x, y, s * 0.9, s * 0.65, angle, seed, t, 0.12);
      hairs(ctx, x, y, shell, s * 0.05, t, 3);
      const eye = along(-s * 0.6, -s * 0.05);
      fill(ctx, blob(eye.x, eye.y, s * 0.13, s * 0.13, seed + 4, 0.1, 8), t.dark, 0.95);
      const gut = along(0, s * 0.1);
      fill(ctx, blob(gut.x, gut.y, s * 0.5, s * 0.1, seed + 6, 0.3, 8, angle), t.dark, 0.45);
      break;
    }
    case 'larva': {
      // A young fish: a long see-through body with a fin fringe, a big eye and a yolk.
      const pts: Pt[] = [];
      for (let k = 0; k <= 24; k++) {
        const u = k / 24;
        const w = s * (0.32 * Math.sin(Math.PI * Math.pow(u, 0.55)) + 0.04);
        pts.push(along(-s + u * s * 2.6, -w));
      }
      for (let k = 24; k >= 0; k--) {
        const u = k / 24;
        const w = s * (0.32 * Math.sin(Math.PI * Math.pow(u, 0.55)) + 0.04);
        pts.push(along(-s + u * s * 2.6, w * 0.9));
      }
      // The fin fringe, a paler halo round the back half.
      fill(ctx, pts.map((p) => ({ x: x + (p.x - x) * 1.12, y: y + (p.y - y) * 1.25 })), t.shade, 0.5);
      fill(ctx, pts, t.body, 0.9);
      const yolk = along(-s * 0.35, s * 0.12);
      fill(ctx, blob(yolk.x, yolk.y, s * 0.28, s * 0.2, seed + 2, 0.15, 10, angle), t.pale, 0.55);
      const eye = along(-s * 0.72, -s * 0.04);
      fill(ctx, blob(eye.x, eye.y, s * 0.15, s * 0.15, seed + 3, 0.08, 10), t.dark, 1);
      fill(ctx, blob(eye.x - s * 0.04, eye.y - s * 0.05, s * 0.045, s * 0.04, seed + 4, 0.1, 6), PALE, 0.4);
      break;
    }
  }
}

function reach(kind: Kind, s: number): number {
  return kind === 'cell' ? s * 1.2 : kind === 'colony' ? s * 2.2 : kind === 'larva' ? s * 2 : kind === 'worm' ? s * 1.4 : s * 1.8;
}

function organisms(ctx: CanvasRenderingContext2D, T: number, r: Rng, d: PourDesign, kind: Kind, size: [number, number], count: number, push: number): void {
  for (let i = 0; i < count; i++) {
    const x = r.float() * T;
    const y = r.float() * T;
    const s = r.range(size[0], size[1]);
    const angle = r.float() * Math.PI * 2;
    const seed = mixSeed(d.seed, 7400, i);
    const shapeSeed = r.int(0, 1 << 20);
    wrapped(T, x, y, reach(kind, s), (px, py) => organism(ctx, kind, px, py, s, angle, seed, new Rng(shapeSeed), d, push));
  }
}

/**
 * The next size class, drawn into the picture (owner): a few of its creatures, at rest, greyed and sunk
 * into the water colour so they sit behind the game rather than read as live enemies.
 */
function creatures(ctx: CanvasRenderingContext2D, T: number, r: Rng, d: PourDesign, paint: CreaturePainter): void {
  const n = r.int(2, 4);
  const res = Math.abs(ctx.getTransform().a) || 1;
  for (let i = 0; i < n; i++) {
    const x = r.float() * T;
    const y = r.float() * T;
    const rad = r.range(60, 110);
    const heading = r.float() * Math.PI * 2;
    // Painted on its own canvas first, so the wash touches only the creature.
    const side = rad * 4;
    const own = document.createElement('canvas');
    own.width = own.height = Math.max(8, Math.ceil(side * res));
    const oc = own.getContext('2d');
    if (!oc) continue;
    oc.scale(res, res);
    paint(oc, side / 2, side / 2, rad, i, heading);
    oc.globalCompositeOperation = 'source-atop';
    oc.fillStyle = rgba(desaturate(d.base, BACKGROUND_DESAT), 0.55);
    oc.fillRect(0, 0, side, side);
    wrapped(T, x, y, side / 2, (px, py) => {
      ctx.save();
      ctx.globalAlpha = 0.6;
      ctx.filter = `saturate(${Math.round((1 - BACKGROUND_DESAT) * 100)}%)`;
      ctx.drawImage(own, px - side / 2, py - side / 2, side, side);
      ctx.restore();
    });
  }
}

// --- Dust ------------------------------------------------------------------------------------------

/**
 * Dust motes and particles in the water (owner): fine dust far back, specks in the middle, and in front
 * soft motes plus a few large out-of-focus discs. Pale, so they read as light catching in the water.
 */
function dust(ctx: CanvasRenderingContext2D, T: number, r: Rng, d: PourDesign, layer: number): void {
  const pale = desaturate(mix(d.base, PALE, 0.7), 0.5);
  const dot = (x: number, y: number, s: number, a: number): void => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, rgba(pale, a));
    g.addColorStop(0.5, rgba(pale, a * 0.5));
    g.addColorStop(1, rgba(pale, 0));
    ctx.fillStyle = g;
    ctx.fillRect(x - s, y - s, s * 2, s * 2);
  };
  // Fewer at the start (owner 2026-12-08: emptier starting water); more with every tier.
  const tier = isTierPour(d) ? d.theme : 0;
  const count = Math.round(([300, 200, 170][layer] ?? 0) * Math.min(1, 0.4 + 0.2 * tier));
  const size: [number, number] = layer === 0 ? [1.5, 4] : layer === 1 ? [2, 6] : [3, 9];
  for (let i = 0; i < count; i++) {
    const x = r.float() * T;
    const y = r.float() * T;
    const s = r.range(size[0], size[1]);
    const a = r.range(0.15, layer === 2 ? 0.6 : 0.35);
    wrapped(T, x, y, s, (px, py) => dot(px, py, s, a));
  }
  if (layer !== 2) return;
  // A few big out-of-focus discs, each with a faint rim, like dust right in front of the lens.
  for (let i = 0; i < 9; i++) {
    const x = r.float() * T;
    const y = r.float() * T;
    const s = r.range(14, 34);
    wrapped(T, x, y, s, (px, py) => {
      ctx.fillStyle = rgba(pale, 0.05);
      ctx.beginPath();
      ctx.arc(px, py, s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(pale, 0.08);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    });
  }
}

// --- Boss backgrounds (boss update, owner 2026-12-10: completely new art for each boss) -------------

/** The three bosses, as the background knows them (the same names as OriginConfig's BossType). */
export type BossArt = 'toxic' | 'shielded' | 'shadow';

/** A boss's own background: its own colours and its own painted world, no tier organisms. */
export interface BossPour extends PourDesign {
  boss: BossArt;
}

export function isBossPour(d: PourDesign): d is BossPour {
  return typeof (d as BossPour).boss === 'string';
}

/**
 * The Mire: a swamp of murky olive and sick yellow-green, rotting bubble clusters far back and sludge
 * clumps nearer. The Bulwark: cold steel and slate, huge armour plates far back and crystal shards
 * nearer. The Umbra: near-black violet, long tendrils far back and a few faint eyes in the dark.
 * Colours are proposals.
 */
export function bossBackdrop(boss: BossArt, seed: number): BossPour {
  const s = mixSeed(seed, 7700, boss === 'toxic' ? 1 : boss === 'shielded' ? 2 : 3);
  if (boss === 'toxic') {
    const colours: Rgb[] = [[70, 92, 24], [96, 110, 30], [52, 66, 22], [120, 132, 40], [74, 60, 26], [40, 58, 20]];
    return { seed: s, boss, base: [18, 24, 8], colours, nearColours: [[110, 140, 40], [150, 170, 60], [80, 96, 30]], lace: [[170, 200, 70], [60, 48, 20]], count: 90, width: [26, 110], laceChance: 0.5 };
  }
  if (boss === 'shielded') {
    const colours: Rgb[] = [[60, 76, 100], [84, 100, 124], [40, 52, 74], [110, 124, 146], [50, 64, 90], [70, 84, 104]];
    return { seed: s, boss, base: [12, 16, 28], colours, nearColours: [[130, 150, 176], [96, 112, 140], [160, 176, 200]], lace: [[190, 205, 225], [40, 50, 70]], count: 70, width: [30, 120], laceChance: 0.2 };
  }
  const colours: Rgb[] = [[40, 24, 64], [28, 18, 48], [60, 34, 84], [22, 14, 36], [46, 30, 70]];
  return { seed: s, boss, base: [6, 4, 12], colours, nearColours: [[70, 44, 100], [50, 30, 76], [90, 60, 120]], lace: [[120, 90, 160], [10, 6, 20]], count: 60, width: [30, 140], laceChance: 0.15 };
}

/** A boss background's own painting in tile `layer` (0 far, 1 middle, 2 near), after its pours. */
function paintBossExtras(ctx: CanvasRenderingContext2D, layer: number, T: number, d: BossPour): void {
  const r = new Rng(mixSeed(d.seed, 7800, layer));
  if (d.boss === 'toxic') {
    if (layer === 0) for (let i = 0; i < 10; i++) bubbleCluster(ctx, T, r, d, r.range(90, 180), 0.8);
    if (layer === 1) {
      for (let i = 0; i < 12; i++) sludge(ctx, T, r, d, r.range(50, 110));
      for (let i = 0; i < 8; i++) bubbleCluster(ctx, T, r, d, r.range(30, 60), 0.7);
    }
    if (layer === 2) for (let i = 0; i < 14; i++) bubbleCluster(ctx, T, r, d, r.range(12, 26), 0.35);
  } else if (d.boss === 'shielded') {
    if (layer === 0) plates(ctx, T, r, d);
    if (layer === 1) for (let i = 0; i < 16; i++) shard(ctx, T, r, d, r.range(50, 130));
    if (layer === 2) for (let i = 0; i < 18; i++) shard(ctx, T, r, d, r.range(10, 22));
  } else {
    if (layer === 0) for (let i = 0; i < 9; i++) tendril(ctx, T, r, d, r.range(300, 700), r.range(18, 40));
    if (layer === 1) {
      for (let i = 0; i < 10; i++) tendril(ctx, T, r, d, r.range(200, 420), r.range(10, 22));
      for (let i = 0; i < 4; i++) eyes(ctx, T, r, d, r.range(8, 14));
    }
  }
}

/** The Mire: a cluster of rotting bubbles, each a dark ring with a pale glint. */
function bubbleCluster(ctx: CanvasRenderingContext2D, T: number, r: Rng, d: PourDesign, s: number, a: number): void {
  const x = r.float() * T;
  const y = r.float() * T;
  const t = tones(r, d, 0.35);
  const n = r.int(4, 9);
  const parts = Array.from({ length: n }, () => ({ dx: r.range(-1.2, 1.2) * s, dy: r.range(-1, 1) * s, k: r.range(0.3, 0.8) }));
  wrapped(T, x, y, s * 2.2, (px, py) => {
    for (const p of parts) {
      const rr = s * p.k;
      ctx.fillStyle = rgba(t.dark, a * 0.6);
      ctx.beginPath();
      ctx.arc(px + p.dx, py + p.dy, rr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(t.body, a);
      ctx.lineWidth = Math.max(1.5, rr * 0.12);
      ctx.stroke();
      ctx.fillStyle = rgba(t.pale, a * 0.7);
      ctx.beginPath();
      ctx.arc(px + p.dx + rr * 0.35 * LIGHT_X * 1.4, py + p.dy + rr * 0.35 * LIGHT_Y * 1.4, rr * 0.18, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

/** The Mire: a clump of sludge with spores in it. */
function sludge(ctx: CanvasRenderingContext2D, T: number, r: Rng, d: PourDesign, s: number): void {
  const x = r.float() * T;
  const y = r.float() * T;
  const seed = r.int(0, 1 << 20);
  const angle = r.float() * Math.PI * 2;
  const t = tones(r, d, 0.3);
  const spores = Array.from({ length: 8 }, () => ({ a: r.float() * Math.PI * 2, q: Math.sqrt(r.float()) * 0.7, k: r.range(0.05, 0.12) }));
  wrapped(T, x, y, s * 1.4, (px, py) => {
    softBody(ctx, px, py, s * 1.3, s * 0.8, angle, seed, t, 0.55);
    for (const p of spores) fill(ctx, blob(px + Math.cos(p.a) * s * p.q, py + Math.sin(p.a) * s * p.q * 0.6, s * p.k, s * p.k, seed + 9, 0.2, 6), t.dark, 0.7);
  });
}

/** The Bulwark: huge armour plates across the far layer, a loose grid of soft hexagons. */
function plates(ctx: CanvasRenderingContext2D, T: number, r: Rng, d: PourDesign): void {
  // A whole number of plates across the tile, so the grid wraps without a seam.
  const n = 5;
  const w = T / n;
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      if (r.chance(0.25)) continue;
      const t = tones(r, d, 0.5);
      const cx = (i + 0.5 + (j % 2) * 0.5) * w;
      const cy = (j + 0.5) * w;
      const s = w * r.range(0.36, 0.46);
      const pts: Pt[] = [];
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
        pts.push({ x: Math.cos(a) * s * r.range(0.92, 1.05), y: Math.sin(a) * s * r.range(0.92, 1.05) });
      }
      wrapped(T, cx, cy, s * 1.2, (px, py) => {
        const at = (q: Pt[], k = 1, dy = 0): Pt[] => q.map((p) => ({ x: px + p.x * k, y: py + p.y * k + dy }));
        fill(ctx, at(pts, 1.04, s * 0.06), t.dark, 0.7);
        fill(ctx, at(pts), t.body, 0.75);
        fill(ctx, at(pts, 0.6), t.shade, 0.5);
        ctx.strokeStyle = rgba(t.pale, 0.25);
        ctx.lineWidth = Math.max(2, s * 0.03);
        ctx.beginPath();
        smoothPath(ctx, at(pts, 0.92));
        ctx.stroke();
      });
    }
  }
}

/** The Bulwark: a crystal shard, a long four-sided spike with a pale lit face. */
function shard(ctx: CanvasRenderingContext2D, T: number, r: Rng, d: PourDesign, s: number): void {
  const x = r.float() * T;
  const y = r.float() * T;
  const angle = r.float() * Math.PI * 2;
  const t = tones(r, d, 0.25);
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  const at = (px: number, py: number, u: number, v: number): Pt => ({ x: px + ca * u - sa * v, y: py + sa * u + ca * v });
  wrapped(T, x, y, s * 1.6, (px, py) => {
    const tip = at(px, py, s * 1.5, 0);
    const back = at(px, py, -s * 0.6, 0);
    const left = at(px, py, 0, -s * 0.32);
    const right = at(px, py, 0, s * 0.32);
    for (const [face, c, a] of [[[back, left, tip], t.body, 0.8], [[back, right, tip], t.shade, 0.8], [[left, tip, at(px, py, s * 0.4, -s * 0.05)], t.pale, 0.5]] as [Pt[], Rgb, number][]) {
      ctx.fillStyle = rgba(c, a);
      ctx.beginPath();
      ctx.moveTo((face[0] as Pt).x, (face[0] as Pt).y);
      for (const p of face.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.closePath();
      ctx.fill();
    }
  });
}

/** The Umbra: a long tendril curling through the dark, thick at the root, fading to nothing. */
function tendril(ctx: CanvasRenderingContext2D, T: number, r: Rng, d: PourDesign, len: number, width: number): void {
  const x = r.float() * T;
  const y = r.float() * T;
  const angle = r.float() * Math.PI * 2;
  const curl = r.range(-2.2, 2.2);
  const t = tones(r, d, 0.2);
  const steps = 28;
  wrapped(T, x, y, len, (px, py) => {
    let a = angle;
    let cx = px;
    let cy = py;
    ctx.lineCap = 'round';
    for (let k = 0; k < steps; k++) {
      const u = k / steps;
      a += (curl / steps) * (1 + u);
      const nx = cx + Math.cos(a) * (len / steps);
      const ny = cy + Math.sin(a) * (len / steps);
      ctx.strokeStyle = rgba(mix(t.body, t.pale, 0.2 * (1 - u)), 0.6 * (1 - u));
      ctx.lineWidth = Math.max(1, width * (1 - u * 0.9));
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      cx = nx;
      cy = ny;
    }
  });
}

/** The Umbra: a pair of faint pale eyes far off in the dark. */
function eyes(ctx: CanvasRenderingContext2D, T: number, r: Rng, d: PourDesign, s: number): void {
  const x = r.float() * T;
  const y = r.float() * T;
  const tilt = r.range(-0.3, 0.3);
  const pale = desaturate(mix(d.base, PALE, 0.75), 0.4);
  wrapped(T, x, y, s * 4, (px, py) => {
    for (const side of [-1, 1]) {
      const ex = px + Math.cos(tilt) * side * s * 1.8;
      const ey = py + Math.sin(tilt) * side * s * 1.8;
      const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, s * 2.4);
      g.addColorStop(0, rgba(pale, 0.18));
      g.addColorStop(1, rgba(pale, 0));
      ctx.fillStyle = g;
      ctx.fillRect(ex - s * 2.4, ey - s * 2.4, s * 4.8, s * 4.8);
      ctx.fillStyle = rgba(pale, 0.55);
      ctx.beginPath();
      ctx.ellipse(ex, ey, s, s * 0.4, tilt, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}
