/**
 * ORIGIN's looks, cycled with P (owner, 2026-12-02: an aesthetic test). Each look is one `OriginArt`:
 *
 * - `paint`  the current painted look (PaintedOrigin.ts), unchanged.
 * - `simple` the same species in flat colour: no grain, few parts, a nearly empty background.
 * - `pop`    very patterned (PopArt.ts): vivid dye blooms on pale halos over an outlined batik ground.
 *
 * Expression only: nothing here changes the rules, and every look draws the same species from the
 * same seeds, so a mutation's colours stay the same in all of them.
 */
import { cellOutline, drift, liquidBlob, type CellDesign, type PourDesign } from '../../core/painting/CellDesign.js';
import { makeTexture, type Texture } from '../../core/painting/Painter.js';
import { PAINT, desaturate, mix, rgba, type Rgb } from '../../core/painting/Palette.js';
import { Rng, mixSeed } from '../../core/painting/Random.js';
import { disc, eye, fillShape, paintColour as P, scaled, spikes, zoomOf, type OriginArt } from './ArtKit.js';
import {
  layeredBackground,
  paintedCarrier,
  paintedCell,
  paintedEnemy,
  paintedNutrient,
  paintedOriginBackground,
  paintedTrap,
  stutter,
  type CellLike,
  type CellLook,
} from './PaintedOrigin.js';
import { popArt } from './PopArt.js';

export type { OriginArt } from './ArtKit.js';

// --- 1. The current painted look --------------------------------------------------------------------

const paintArt: OriginArt = {
  id: 'paint',
  name: 'Painted',
  background: paintedOriginBackground,
  cell: paintedCell,
  enemy: paintedEnemy,
  carrier: paintedCarrier,
  trap: paintedTrap,
  nutrient: paintedNutrient,
  effect: (c) => c,
  ground: (d) => d.base,
  air: '190,235,235',
  mark: '200,235,230',
  warn: '255,235,225',
};

// --- 2. Simplified ----------------------------------------------------------------------------------

/** Tile, parallax, size. */
const SIMPLE_LAYERS: readonly [number, number, number][] = [
  [0, 0.12, 0.9],
  [1, 0.35, 1],
];

function simpleTile(layer: number, size: number, res: number, d: PourDesign): Texture {
  const { tex, ctx } = makeTexture(size, size, res);
  const r = new Rng(mixSeed(d.seed, 7100, layer));
  if (layer === 0) {
    ctx.fillStyle = rgba(d.base, 1);
    ctx.fillRect(0, 0, size, size);
  }
  // A few big calm shapes far away, a few small dots nearer. Wrapped, so the tile has no seam.
  const count = layer === 0 ? 9 : 16;
  for (let i = 0; i < count; i++) {
    const x = r.float() * size;
    const y = r.float() * size;
    const rad = layer === 0 ? r.range(130, 330) : r.range(3, 9);
    const pts = liquidBlob(0, 0, rad, rad * r.range(0.65, 1), mixSeed(d.seed, 7200 + layer, i), 0, 0.35, 12, r.float() * 3);
    const c = layer === 0 ? mix(d.base, r.pick(d.colours), 0.3) : mix(d.base, P('sky'), 0.4);
    for (const ox of [-size, 0, size]) for (const oy of [-size, 0, size]) fillShape(ctx, pts.map((p) => ({ x: p.x + x + ox, y: p.y + y + oy })), rgba(c, 1));
  }
  return tex;
}

/** A flat cell: skin, body, nucleus; one plain dot more for each level. */
function simpleCell(ctx: CanvasRenderingContext2D, cell: CellLike, o: CellLook, d: CellDesign): void {
  const hunger = cell.isMain ? 0 : cell.hunger;
  const alpha = cell.alpha * (1 - 0.45 * hunger);
  if (alpha <= 0.01) return;
  const r = cell.radius * (1 - 0.12 * hunger) * (1 + 0.06 * o.readyPulse);
  const t = o.time * (1 + 1.5 * hunger * hunger) + cell.id * 7.3;
  const tone = (c: Rgb): string => rgba(desaturate(c, 0.75 * hunger), 1);
  const n = Math.max(8, Math.min(20, Math.round(r * zoomOf(ctx) * 0.8)));
  ctx.save();
  ctx.globalAlpha = alpha;
  const skin = cellOutline(d, d.lobes, { x: cell.x, y: cell.y, r, heading: o.heading, stretch: o.stretch, t, points: n, shiver: 0.03 * hunger });
  fillShape(ctx, skin, tone(d.skin));
  fillShape(ctx, scaled(skin, cell.x, cell.y, 1 - d.skinWidth), tone(d.body));
  for (const s of d.spots.slice(0, 3)) disc(ctx, cell.x + Math.cos(s.a + t * 0.1) * s.d * r * 0.75, cell.y + Math.sin(s.a + t * 0.1) * s.d * r * 0.75, s.s * r, tone(d.spotColour));
  disc(ctx, cell.x, cell.y, r * d.nucleusSize, tone(d.nucleus));
  for (let k = 0; k < Math.min(4, o.level); k++) {
    const q = drift(d.seed, 60 + k, t, 0.48, 0.55);
    disc(ctx, cell.x + Math.cos(q.a) * q.d * r, cell.y + Math.sin(q.a) * q.d * r, r * 0.09, tone(d.partA));
  }
  ctx.restore();
}

const simpleArt: OriginArt = {
  id: 'simple',
  name: 'Simplified',
  background: (ctx, w, h, camX, camY, scale, d, shrink) =>
    layeredBackground(ctx, w, h, camX, camY, scale, `simple:${d.seed}`, SIMPLE_LAYERS, (layer, size, res) => simpleTile(layer, size, res, d), shrink),
  cell: simpleCell,
  enemy(ctx, e, time, scale, d) {
    if (e.alpha <= 0.01) return;
    const r = e.radius * (1 + 0.1 * e.pulse);
    const heading = Math.atan2(e.vy, e.vx);
    const stretch = Math.min(0.6, Math.hypot(e.vx, e.vy) / (300 * scale));
    const t = time + e.id * 5.1;
    const at = { x: e.x, y: e.y, r, heading, stretch, t };
    const hunter = e.kind === 'hunter';
    ctx.save();
    ctx.globalAlpha = e.alpha;
    // The hunters' rim is warm, or their dark bodies would sink into the dark ground.
    const rim = rgba(hunter ? [...PAINT.rose] as Rgb : d.skin, 1);
    if (hunter) spikes(ctx, cellOutline(d, d.lobes, { ...at, points: d.spikes }), e.x, e.y, r, d.spikeLength, 0.16, t, e.pulse, rim);
    const skin = cellOutline(d, d.lobes, { ...at, points: Math.max(8, Math.min(18, Math.round(r * zoomOf(ctx) * 0.8))) });
    fillShape(ctx, skin, rim);
    fillShape(ctx, scaled(skin, e.x, e.y, hunter ? 0.87 : 1 - d.skinWidth), rgba(d.body, 1));
    if (hunter) eye(ctx, e.x, e.y, r, heading);
    else disc(ctx, e.x, e.y, r * 0.3, rgba(d.heart, 1));
    ctx.restore();
  },
  carrier: (ctx, e, time, scale, d) => paintedCarrier(ctx, e, time, scale, d, simpleCell),
  trap(ctx, trap, time) {
    const pool = liquidBlob(trap.x, trap.y, trap.radius, trap.radius * 0.92, trap.id + 1, time * 0.4, 0.35, 14);
    fillShape(ctx, pool, rgba(mix(P('moss'), P('ink'), 0.5), 0.85));
    fillShape(ctx, scaled(pool, trap.x, trap.y, 0.75 + 0.1 * stutter(trap.id, time)), rgba(P('moss'), 0.8));
    for (let k = 0; k < 3; k++) {
      const q = drift(trap.id, 300 + k, time * 0.3, 0.25, 0.5);
      disc(ctx, trap.x + Math.cos(q.a) * q.d * trap.radius, trap.y + Math.sin(q.a) * q.d * trap.radius, trap.radius * 0.11, rgba(P('ink'), 0.8));
    }
  },
  nutrient: (ctx, n, r, _time, _id, d) => disc(ctx, n.x, n.y, r * 1.4 * (1 + 0.1 * Math.sin(n.phase * 3)), rgba(d.skin, 1)),
  effect: (c) => c,
  ground: (d) => d.base,
  air: '190,235,235',
  mark: '200,235,230',
  warn: '255,235,225',
};

/** In the order P cycles through them; the first is the game's look. */
export const ORIGIN_ARTS: readonly OriginArt[] = [paintArt, simpleArt, popArt];
