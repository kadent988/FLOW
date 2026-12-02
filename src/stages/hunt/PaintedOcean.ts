/**
 * HUNT's ocean as one painting, to match the painted fish: deep teal-to-navy water washed on with a
 * wide brush, ragged patches of reflected light under the surface, a seabed of big overlapping painted
 * mounds, wide ribbons of kelp, chunky coral. The older smooth ocean stays in OceanRenderer.ts (key P).
 *
 * Expression only: nothing here changes the rules. Everything that does not move is painted once into
 * a texture (the seabed in chunks, a piece at a time as you reach it) and stamped afterwards; things are
 * placed from a hash of their position, so the place looks the same when you come back. Every function
 * multiplies the current globalAlpha, because the ending fades the ocean out.
 */
import type { Pt } from '../../core/painting/FishDesign.js';
import { GRAIN, applyGrain, blob, grit, makeTexture, paintCoral, pull, smoothPath, solid, type Texture } from '../../core/painting/Painter.js';
import { ribbon } from '../../core/painting/PaintTrail.js';
import { PAINT, desaturate, glossLight, mix, rgba, richShade, type PaintName, type Rgb } from '../../core/painting/Palette.js';
import { Rng, mixSeed, noise1 } from '../../core/painting/Random.js';
import { hash2, maxWave, sandAt, type OceanFrame } from './OceanRenderer.js';

/** Water from the surface down. */
const WATER: readonly [number, Rgb][] = [
  [0, [18, 70, 78]],
  [0.1, [15, 54, 66]],
  [0.35, [12, 38, 54]],
  [0.7, [10, 26, 42]],
  [1, [8, 18, 32]],
];
const DEEP: Rgb = [8, 18, 32];


const P = (n: PaintName): Rgb => [...PAINT[n]] as Rgb;

/** During the ending the view becomes enormous; then only flat colour is drawn. */
export function wide(o: OceanFrame): boolean {
  return o.view.x1 - o.view.x0 > 5200 * o.u;
}

function waterColour(y: number): Rgb {
  for (let i = 1; i < WATER.length; i++) {
    const [b, cb] = WATER[i] as [number, Rgb];
    const [a, ca] = WATER[i - 1] as [number, Rgb];
    if (y <= b) return mix(ca, cb, Math.max(0, (y - a) / (b - a)));
  }
  return DEEP;
}

/** Textures painted once. Sizes are in screen units; `u` decides how sharp they need to be. */
const baked = new Map<string, Texture>();
let bakedFor = 0;
function bake(key: string, u: number, make: (res: number) => Texture): Texture {
  if (Math.abs(u - bakedFor) > 1e-6) {
    baked.clear();
    chunks.clear();
    bakedFor = u;
  }
  let t = baked.get(key);
  if (!t) {
    t = make(Math.max(0.4, u * Math.min(1.5, window.devicePixelRatio || 1)));
    baked.set(key, t);
  }
  return t;
}

/** A sharpness that makes a repeating tile a whole number of pixels wide, so it repeats without a line. */
function whole(w: number, res: number): number {
  return Math.max(1, Math.round(w * res)) / w;
}

// --- Sky -----------------------------------------------------------------------------------------

const SKY_W = 1500;
const SKY_H = 760;

/** Draw a shape again one tile to the left and right, so a tile repeats without a seam. */
function wrapped(w: number, draw: (dx: number) => void): void {
  for (const dx of [-w, 0, w]) draw(dx);
}

/** The sky in two tiles: the bands (`clouds` false) and, on a clear tile, the clouds, so the sun can sit between them. */
function skyTile(u: number, clouds: boolean): Texture {
  return bake(clouds ? 'clouds' : 'sky', u, (res) => {
    const { tex, ctx } = makeTexture(SKY_W, SKY_H, whole(SKY_W, res));
    const r = new Rng(4401);
    const top = P('sky');
    const haze: Rgb = [186, 228, 240];
    const low: Rgb = [255, 222, 196];
    const bands = 12;
    if (!clouds) {
    ctx.fillStyle = rgba(top, 1);
    ctx.fillRect(0, 0, SKY_W, SKY_H);
    // Broad bands laid over each other, each with a torn upper edge.
    for (let b = 1; b <= bands; b++) {
      const y = (SKY_H * b) / (bands + 1);
      const line: Pt[] = [];
      for (let i = -3; i <= 27; i++) line.push({ x: (SKY_W * i) / 24, y: y + 34 * (hash2((i + 24) % 24, b, 151) * 2 - 1), sharp: ((i + 24) % 24) % 5 === 2 });
      ctx.fillStyle = rgba(b <= bands / 2 ? mix(top, haze, (2 * b) / bands) : mix(haze, low, (2 * b) / bands - 1), 1);
      ctx.beginPath();
      smoothPath(ctx, [...line, { x: SKY_W + 300, y: SKY_H + 300 }, { x: -300, y: SKY_H + 300 }]);
      ctx.fill();
    }
    }
    // Loose flat clouds.
    for (let i = 0; i < 13 && clouds; i++) {
      const x = r.float() * SKY_W;
      const y = SKY_H * r.range(0.12, 0.8);
      const s = r.range(50, 150);
      const c = r.pick([P('white'), P('cream'), [255, 190, 200] as Rgb]);
      wrapped(SKY_W, (dx) => {
        for (let k = 0; k < 3; k++) {
          const pts = blob(x + dx + (k - 1) * s * 0.7, y + (k % 2) * s * 0.16, s * (1 - 0.2 * k), s * 0.2, 900 + i * 5 + k, 0.7, 11);
          ctx.fillStyle = rgba(c, 0.9);
          ctx.beginPath();
          smoothPath(ctx, pts.map((p, j) => ({ ...p, sharp: j % 4 === 1 })));
          ctx.fill();
        }
      });
    }
    grit(ctx, SKY_W, SKY_H, 4402, 0.6);
    // Fade out at the top, into the plain sky above.
    const fade = ctx.createLinearGradient(0, 0, 0, 90);
    fade.addColorStop(0, 'rgba(0,0,0,1)');
    fade.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = fade;
    ctx.fillRect(0, 0, SKY_W, 90);
    ctx.globalCompositeOperation = 'source-over';
    return tex;
  });
}

export function paintedSky(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  const bottom = maxWave(u) + 70 * u;
  if (v.y0 >= bottom) return;
  ctx.fillStyle = rgba(P('sky'), 1);
  ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, bottom - v.y0);
  if (wide(o)) return;
  const w = SKY_W * u;
  const shift = o.camX * 0.75 + o.time * 5 * u;
  const layer = (t: Texture): void => {
    for (let i = Math.floor((v.x0 - shift) / w); i * w + shift < v.x1; i++) ctx.drawImage(t.canvas, i * w + shift, bottom - SKY_H * u, w + 1, SKY_H * u);
  };
  layer(skyTile(u, false));
  // The sun, behind the clouds (behind the clouds): a lopsided dab in rings; bigger and paler once the fish has reached the top step.
  const sun = bake('sun', u, (res) => {
    const { tex, ctx: c } = makeTexture(220, 220, res * 1.4);
    solid(c, blob(110, 110, 84, 80, 31, 0.2, 13), [255, 214, 120], 1, 220);
    solid(c, blob(106, 112, 68, 64, 32, 0.25, 12), P('yellow'), 2, 220);
    solid(c, blob(112, 106, 40, 38, 33, 0.25, 10), [255, 250, 222], 3, 220);
    applyGrain(c, 220, 220, GRAIN);
    return tex;
  });
  const sx = o.camX + (v.x1 - v.x0) * 0.25;
  const sy = Math.min(-120 * u, v.y0 + (v.y1 - v.y0) * 0.14);
  const r = (62 + 60 * o.bright) * u * (1 + 0.02 * Math.sin(o.time * 1.3));
  ctx.drawImage(sun.canvas, sx - r, sy - r, r * 2, r * 2);
  layer(skyTile(u, true));
}

// --- Water ---------------------------------------------------------------------------------------

/** Is x (pixels) on top of an eel's den? */
function onDen(o: OceanFrame, x: number): boolean {
  return (o.dens ?? []).some((d) => Math.abs(d - x) < 135 * o.u);
}

/**
 * The water's outline from the surface down to `bottom`. The surface is kept above `bottom`: a leap's
 * splash can pull it lower, and the outline then folded over and painted a dark band above the water.
 */
function waterPath(ctx: CanvasRenderingContext2D, o: OceanFrame, bottom: number): void {
  const step = Math.max(14 * o.u, (o.view.x1 - o.view.x0) / 400);
  const start = Math.floor(o.view.x0 / step) * step - step;
  const top = (x: number): number => Math.min(o.surface(x), bottom);
  ctx.beginPath();
  ctx.moveTo(start, top(start));
  for (let x = start + step; x <= o.view.x1 + step; x += step) ctx.lineTo(x, top(x));
  ctx.lineTo(o.view.x1 + step * 2, bottom);
  ctx.lineTo(start, bottom);
  ctx.closePath();
}

const WATER_W = 700;

/**
 * The body of water as a tall painted strip that repeats sideways: the colour from the surface down,
 * uneven patches of darker and paler wash, and grit. Painted at half sharpness on purpose, so the grit
 * is coarse. It starts at the lowest wave trough; above that the waves are filled with plain paint.
 */
function waterStrip(o: OceanFrame): { tex: Texture; top: number; h: number } {
  const u = o.u;
  const deep = o.depth / u;
  const top = maxWave(u) / u;
  const h = Math.ceil(deep + 720 - top);
  const tex = bake(`water:${Math.round(deep)}`, u, (res) => {
    const { tex: t, ctx } = makeTexture(WATER_W, h, whole(WATER_W, res * 0.5));
    const g = ctx.createLinearGradient(0, -top, 0, deep - top);
    for (const [at, c] of WATER) g.addColorStop(at, rgba(c, 1));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, WATER_W, h);
    const r = new Rng(7311);
    const n = Math.round(h / 22);
    for (let i = 0; i < n; i++) {
      const x = r.float() * WATER_W;
      const y = r.float() * h;
      const rx = r.range(60, 220);
      const ry = rx * r.range(0.18, 0.4);
      const dark = r.chance(0.6);
      const c = dark ? mix(waterColour((y + top) / deep), [0, 4, 10], 0.35) : mix(waterColour((y + top) / deep), [120, 150, 150], 0.12);
      const pts = blob(0, y, rx, ry, 7400 + i, 0.6, 9);
      wrapped(WATER_W, (dx) => {
        if (x + dx + rx < 0 || x + dx - rx > WATER_W) return;
        ctx.fillStyle = rgba(c, dark ? 0.35 : 0.25);
        ctx.beginPath();
        smoothPath(ctx, pts.map((p) => ({ ...p, x: p.x + x + dx })));
        ctx.fill();
      });
    }
    grit(ctx, WATER_W, h, 7312, 0.9);
    return t;
  });
  return { tex, top: top * u, h: h * u };
}

export function paintedWater(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  const bottom = Math.min(o.depth + 700 * u, v.y1 + 10);
  if (bottom <= v.y0) return;
  const g = ctx.createLinearGradient(0, 0, 0, o.depth);
  for (const [at, c] of WATER) g.addColorStop(at, rgba(c, 1));
  ctx.fillStyle = g;
  if (wide(o)) {
    waterPath(ctx, o, bottom);
    ctx.fill();
    return;
  }
  // The waves in plain paint down to the lowest trough, then the painted strip below.
  const s = waterStrip(o);
  if (v.y0 < s.top + u) {
    waterPath(ctx, o, s.top + u);
    ctx.fill();
  }
  const y0 = Math.max(s.top, v.y0);
  const y1 = Math.min(s.top + s.h, bottom);
  if (y1 > y0) {
    const w = WATER_W * u;
    const k = s.tex.canvas.height / s.h;
    // Clipped to the water near the top: a leap's splash can pull the surface below the strip's top
    // edge, and the edge then showed as a dark band above the water.
    const clip = v.y0 < s.top + 200 * u;
    if (clip) {
      ctx.save();
      waterPath(ctx, o, y1 + 2);
      ctx.clip();
    }
    for (let i = Math.floor(v.x0 / w); i * w < v.x1; i++) ctx.drawImage(s.tex.canvas, 0, (y0 - s.top) * k, s.tex.canvas.width, (y1 - y0) * k, i * w, y0, w + 1, y1 - y0);
    if (clip) ctx.restore();
  }

  if (v.y0 > o.depth * 0.75) return;

  // A few broad blades of light from above: barely there at first, clear at the top step.
  const cell = 640 * u;
  for (let i = Math.floor((v.x0 - 900 * u) / cell); i <= Math.ceil(v.x1 / cell); i++) {
    if (hash2(i, 3, 141) < 0.55) continue;
    const x = (i + hash2(i, 3, 142)) * cell + Math.sin(o.time * 0.16 + i) * 50 * u;
    const bw = (60 + 130 * hash2(i, 3, 143)) * u;
    const len = o.depth * (0.3 + 0.4 * hash2(i, 3, 144));
    ctx.fillStyle = `rgba(130, 196, 190, ${(0.025 + 0.06 * o.bright) * (0.7 + 0.3 * Math.sin(o.time * 0.4 + i * 2))})`;
    ctx.beginPath();
    smoothPath(ctx, [
      { x, y: 10 * u, sharp: true },
      { x: x + bw, y: 10 * u, sharp: true },
      { x: x + bw * 1.5 + len * 0.16, y: len * 0.5 },
      { x: x + bw * 1.1 + len * 0.32, y: len, sharp: true },
      { x: x + bw * 0.5 + len * 0.2, y: len * 0.66 },
    ]);
    ctx.fill();
  }
}

// --- Reflections at the surface --------------------------------------------------------------------

const REF_W = 1400;
const REF_H = 300;

/** Ragged sideways diamonds of reflected light: crowded and pale at the top, sparse and dark below. */
function reflectionTile(u: number): Texture {
  return bake('reflect', u, (res) => {
    const { tex, ctx } = makeTexture(REF_W, REF_H, whole(REF_W, res));
    for (const layer of [0, 1]) {
    const r = new Rng(5150 + layer * 17);
    const near: Rgb[] = layer === 0 ? [[38, 150, 146], [24, 128, 130], [30, 112, 150], [58, 170, 150]] : [P('cream'), [255, 190, 206], [120, 222, 200], [86, 190, 170], [250, 226, 170]];
    const n = layer === 0 ? 120 : 78;
    for (let i = 0; i < n; i++) {
      const d = Math.pow(r.float(), layer === 0 ? 1.1 : 1.9);
      const y = 14 + d * (REF_H - 50);
      const len = r.range(30, 150) * (1 - 0.45 * d);
      const h = r.range(5, 17) * (1 - 0.55 * d);
      const x = r.float() * REF_W;
      const c = mix(desaturate(r.pick(near), 0.35), waterColour(0.06), Math.min(0.9, (layer === 0 ? 0.3 : 0.14) + 0.75 * d));
      const pts: Pt[] = [{ x: -len, y: r.wobble() * h * 0.5, sharp: true }];
      const teeth = 3 + Math.round(len / 34);
      for (let k = 1; k < teeth; k++) pts.push({ x: -len + (2 * len * (k + r.wobble() * 0.4)) / teeth, y: -h * Math.sin((Math.PI * k) / teeth) * r.range(0.35, 1.3), sharp: r.chance(0.6) });
      pts.push({ x: len, y: r.wobble() * h * 0.5, sharp: true });
      for (let k = teeth - 1; k > 0; k--) pts.push({ x: -len + (2 * len * (k + r.wobble() * 0.4)) / teeth, y: h * Math.sin((Math.PI * k) / teeth) * r.range(0.35, 1.3), sharp: r.chance(0.6) });
      wrapped(REF_W, (dx) => {
        if (x + dx + len < 0 || x + dx - len > REF_W) return;
        ctx.fillStyle = rgba(c, 1);
        ctx.beginPath();
        smoothPath(ctx, pts.map((p) => ({ ...p, x: p.x + x + dx, y: p.y + y })));
        ctx.fill();
        // A hole with the water showing through.
        if (len > 70 && i % 3 === 0) {
          ctx.globalCompositeOperation = 'destination-out';
          ctx.beginPath();
          smoothPath(ctx, blob(x + dx + len * 0.2, y, len * 0.22, h * 0.3, i, 0.6));
          ctx.fill();
          ctx.globalCompositeOperation = 'source-over';
        }
      });
    }
    }
    grit(ctx, REF_W, REF_H, 5153, 0.9);
    return tex;
  });
}

/** The reflection patches ride on the waves: the tile is drawn in strips that follow the surface. */
export function paintedReflections(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  if (v.y0 > (REF_H + 80) * u || wide(o)) return;
  ctx.save();
  {
    const t = reflectionTile(u);
    const drift = 8 * o.time;
    const strip = 80;
    const hgt = REF_H;
    const i0 = Math.floor(v.x0 / u / strip);
    const i1 = Math.ceil(v.x1 / u / strip);
    for (let i = i0; i < i1; i++) {
      const x = i * strip;
      let sx = (x + drift) % REF_W;
      if (sx < 0) sx += REF_W;
      const ya = o.surface(x * u) + 2 * u;
      const yb = o.surface((x + strip) * u) + 2 * u;
      const w = strip + 1.5;
      ctx.save();
      ctx.transform(1, (yb - ya) / (strip * u), 0, 1, x * u, ya);
      const first = Math.min(w, t.canvas.width / t.res - sx);
      ctx.drawImage(t.canvas, sx * t.res, 0, first * t.res, REF_H * t.res, 0, 0, (first + 0.6) * u, hgt * u);
      if (first < w - 0.01) ctx.drawImage(t.canvas, 0, 0, (w - first) * t.res, REF_H * t.res, first * u, 0, (w - first) * u, hgt * u);
      ctx.restore();
    }
  }
  ctx.restore();
}

/** The waterline: a band of thick pale paint of uneven width, broken here and there. */
export function paintedSurfaceLine(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  if (v.y0 > 100 * u || v.y1 < -100 * u) return;
  const step = Math.max(13 * u, (v.x1 - v.x0) / 300);
  const start = Math.floor(v.x0 / step) - 1;
  const end = Math.ceil(v.x1 / step) + 1;
  for (const [c, base, off, seed] of [
    [[126, 214, 200] as Rgb, 5.5, 5, 11],
    [P('cream'), 4.2, 0, 12],
  ] as [Rgb, number, number, number][]) {
    const line: Pt[] = [];
    const half: number[] = [];
    for (let i = start; i <= end; i++) {
      const x = i * step;
      const n = noise1(seed, i * 0.31) + 0.5 * noise1(seed + 5, i * 0.9 + o.time * 0.5);
      const crest = Math.max(0, -o.surface(x) / maxWave(u));
      line.push({ x, y: o.surface(x) + off * u });
      half.push(Math.max(0.3, base * (0.75 + 0.8 * n + 0.6 * crest)) * u);
    }
    ctx.fillStyle = rgba(c, 1);
    ctx.beginPath();
    smoothPath(ctx, ribbon(line, (i) => half[i] as number));
    ctx.fill();
  }
}

// --- Far away --------------------------------------------------------------------------------------

/** Two ranges of torn ridges and some far weed, only a little lighter than the water. */
export function paintedFar(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  if (v.y1 < o.depth - 1300 * u) return;
  const step = Math.max(46 * u, (v.x1 - v.x0) / 300);
  for (const [p, c, lift, seed] of [
    [0.35, [17, 48, 66] as Rgb, 430, 1],
    [0.6, [18, 40, 62] as Rgb, 230, 2],
  ] as [number, Rgb, number, number][]) {
    const shift = o.camX * (1 - p);
    const ridge = (x: number): number => {
      const wx = (x - shift) / p;
      return o.floorAt(wx * 0.8 + 5000 * u * p) - lift * u * (0.6 + 0.4 * Math.sin(wx / (900 * u))) - 26 * u * noise1(seed, wx / (70 * u));
    };
    if (p === 0.6 && !wide(o)) {
      // Far ribbons of weed standing on the near ridge.
      const cell = 210 * u;
      for (let i = Math.floor((v.x0 - shift) / cell) - 1; i <= Math.ceil((v.x1 - shift) / cell) + 1; i++) {
        if (hash2(i, 1, 171) < 0.45) continue;
        const bx = (i + hash2(i, 1, 172)) * cell + shift;
        weed(ctx, o, bx, ridge(bx) + 20 * u, (300 + 600 * hash2(i, 1, 173)) * u, 11 * u, i, [16, 58, 72], 1, 0, 8);
      }
    }
    ctx.fillStyle = rgba(c, 1);
    ctx.beginPath();
    const start = (Math.floor((v.x0 - shift) / step) - 1) * step + shift;
    ctx.moveTo(start, v.y1 + 10);
    for (let x = start; x <= v.x1 + step * 2; x += step) ctx.lineTo(x, ridge(x));
    ctx.lineTo(v.x1 + step * 2, v.y1 + 10);
    ctx.closePath();
    ctx.fill();
  }
}

// --- The seabed --------------------------------------------------------------------------------------

const CHUNK = 720;
const KEEP = 14;
/** Colours of the mounds, from the reference: cream, pinks, yellow, teal and cobalt. */
const MOUNDS: readonly PaintName[] = ['cream', 'pink', 'rose', 'yellow', 'teal', 'cobalt', 'turquoise', 'vermilion', 'plum', 'cream', 'pink', 'cobalt'];
const chunks = new Map<number, { tex: Texture; top: number; used: number }>();
let tick = 0;

/** One painted hill: a lopsided dome with bands inside it, and spots or holes. Coordinates in units. */
function mound(ctx: CanvasRenderingContext2D, i: number, row: number, sand: (x: number) => number): void {
  const r = new Rng(mixSeed(i + 100000, row, 4242));
  const cell = 230;
  const cx = (i + 0.5 + 0.5 * r.wobble()) * cell + (row % 2) * cell * 0.5;
  const rx = r.range(140, 260) * (1 + row * 0.1);
  const ry = r.range(90, 190) * (1 + row * 0.12);
  const top = sand(cx) - 34 + row * 125 + r.wobble() * 26;
  const dim = Math.min(0.93, 0.56 + row * 0.14);
  const shade = (n: PaintName): Rgb => mix(desaturate(P(n), 0.5), DEEP, dim);
  const seed = r.int(0, 1e6);
  const dome = (k: number, dx = 0, sd = 0): Pt[] => {
    const out: Pt[] = [];
    for (let j = 0; j <= 13; j++) {
      const a = Math.PI * (1 + j / 13);
      const n = 1 + 0.12 * noise1(seed + sd, j * 0.8);
      out.push({ x: cx + dx + Math.cos(a) * rx * k * n, y: top + ry + Math.sin(a) * ry * k * n, sharp: j % 5 === 3 && sd % 2 === 0 });
    }
    out.push({ x: cx + dx + rx * k * 0.95, y: top + ry * 2 + 130, sharp: true }, { x: cx + dx - rx * k * 0.95, y: top + ry * 2 + 130, sharp: true });
    return out;
  };
  const base = r.pick(MOUNDS);
  solid(ctx, dome(1), shade(base), seed, 200);
  // Bands following the hill, like layers of poured paint.
  const bands = r.int(2, 4);
  let k = 1;
  for (let b = 0; b < bands; b++) {
    k -= r.range(0.1, 0.24);
    if (k < 0.25) break;
    let c = r.pick(MOUNDS);
    if (c === base && b === 0) c = 'cream';
    ctx.fillStyle = rgba(shade(c), 1);
    ctx.beginPath();
    smoothPath(ctx, dome(k, r.wobble() * rx * 0.12, 3 + b));
    ctx.fill();
  }
  ctx.save();
  ctx.beginPath();
  smoothPath(ctx, dome(1));
  ctx.clip();
  // Spots and holes.
  const dots = shade(r.pick(['cream', 'yellow', 'pink', 'turquoise', 'vermilion']));
  const hole = mix(P('ink'), DEEP, 0.5);
  const n = r.int(4, 13);
  for (let j = 0; j < n; j++) {
    const a = r.range(Math.PI * 1.08, Math.PI * 1.92);
    const q = r.range(0.25, 0.92);
    const s = r.range(4, 17);
    ctx.fillStyle = rgba(j % 4 === 0 ? hole : dots, 1);
    ctx.beginPath();
    smoothPath(ctx, blob(cx + Math.cos(a) * rx * q, top + ry + Math.sin(a) * ry * q, s * r.range(1, 1.7), s * r.range(0.5, 0.9), seed + j, 0.5, 8, r.wobble() * 0.5));
    ctx.fill();
  }
  // Dry streaks along the slope.
  for (let j = 0; j < 7; j++) {
    const q = r.range(0.4, 0.97);
    const a0 = r.range(1.05, 1.7);
    const a1 = a0 + r.range(0.08, 0.25);
    pull(ctx, [0, 0.33, 0.66, 1].map((t) => ({ x: cx + Math.cos(Math.PI * (a0 + (a1 - a0) * t)) * rx * q, y: top + ry + Math.sin(Math.PI * (a0 + (a1 - a0) * t)) * ry * q })), r.range(1, 3.4), j % 2 ? [255, 246, 226] : [20, 12, 60], seed + 60 + j, r.range(0.15, 0.4));
  }
  ctx.restore();
}

function paintChunk(o: OceanFrame, index: number): { tex: Texture; top: number; used: number } {
  const u = o.u;
  const sand = (x: number): number => sandAt(o, x * u) / u;
  const x0 = index * CHUNK;
  let hi = Infinity;
  for (let x = x0; x <= x0 + CHUNK; x += 20) hi = Math.min(hi, sand(x));
  const top = Math.floor(hi) - 12;
  const h = o.depth / u + 340 - top;
  const { tex, ctx } = makeTexture(CHUNK, h, Math.max(0.4, u * Math.min(1.25, window.devicePixelRatio || 1)));
  ctx.save();
  ctx.translate(-x0, -top);
  ctx.beginPath();
  ctx.moveTo(x0 - 20, top + h);
  for (let x = x0 - 20; x <= x0 + CHUNK + 20; x += 8) ctx.lineTo(x, sand(x));
  ctx.lineTo(x0 + CHUNK + 20, top + h);
  ctx.closePath();
  ctx.fillStyle = rgba(mix(P('plum'), DEEP, 0.6), 1);
  ctx.fill();
  ctx.save();
  ctx.clip();
  const rows = Math.ceil((o.depth / u + 340 - top) / 125) + 1;
  for (let row = 0; row < rows; row++) {
    if (row > 6) break;
    for (let i = Math.floor((x0 - 700) / 230); i <= Math.ceil((x0 + CHUNK + 500) / 230); i++) mound(ctx, i, row, sand);
  }
  // A broken crust of pale paint along the very top, so the ground reads clearly against the water.
  const i0 = Math.floor(x0 / 14) - 2;
  const i1 = Math.ceil((x0 + CHUNK) / 14) + 2;
  const line: Pt[] = [];
  for (let i = i0; i <= i1; i++) line.push({ x: i * 14, y: sand(i * 14) + 2 });
  ctx.fillStyle = rgba(mix(desaturate(P('cream'), 0.3), DEEP, 0.5), 1);
  ctx.beginPath();
  smoothPath(ctx, ribbon(line, (i) => Math.max(0.2, 4.5 + 8 * noise1(88, (i + i0) * 0.21))));
  ctx.fill();
  ctx.restore();
  ctx.restore();
  grit(ctx, CHUNK, h, 9100 + Math.round(x0));
  return { tex, top, used: tick };
}

export function paintedSeabed(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  if (v.y1 < o.depth - 900 * u) return;
  if (wide(o)) {
    const step = (v.x1 - v.x0) / 300;
    ctx.fillStyle = rgba(mix(P('pink'), DEEP, 0.6), 1);
    ctx.beginPath();
    ctx.moveTo(v.x0, v.y1 + 10);
    for (let x = v.x0; x <= v.x1 + step; x += step) ctx.lineTo(x, sandAt(o, x));
    ctx.lineTo(v.x1 + step, v.y1 + 10);
    ctx.fill();
    return;
  }
  bake('anchor', u, () => makeTexture(1, 1, 1).tex); // clears the chunks when the screen size changes
  tick++;
  const i0 = Math.floor(v.x0 / u / CHUNK);
  const i1 = Math.floor(v.x1 / u / CHUNK);
  const get = (i: number): { tex: Texture; top: number; used: number } => {
    let c = chunks.get(i);
    if (!c) {
      c = paintChunk(o, i);
      chunks.set(i, c);
    }
    c.used = tick;
    return c;
  };
  // Below the painted part.
  const floor = o.depth + 338 * u;
  if (v.y1 > floor) {
    ctx.fillStyle = rgba(DEEP, 1);
    ctx.fillRect(v.x0, floor, v.x1 - v.x0, v.y1 - floor + 10);
  }
  for (let i = i0; i <= i1; i++) {
    const c = get(i);
    ctx.drawImage(c.tex.canvas, i * CHUNK * u, c.top * u, c.tex.w * u + 0.7, c.tex.h * u);
  }
  // Paint one neighbour ahead of time, so reaching it does not stall a frame.
  for (const i of [i0 - 1, i1 + 1]) {
    if (!chunks.has(i)) {
      get(i);
      break;
    }
  }
  if (chunks.size > KEEP) {
    let oldest = 0;
    let when = Infinity;
    for (const [i, c] of chunks) {
      if (c.used < when) {
        when = c.used;
        oldest = i;
      }
    }
    chunks.delete(oldest);
  }
}

// --- Plants and coral ----------------------------------------------------------------------------------

/** One ribbon of weed, wide and wavering, narrowing to a tip. */
function weed(ctx: CanvasRenderingContext2D, o: OceanFrame, x: number, y: number, height: number, half: number, id: number, c: Rgb, alpha: number, push: number, segs: number): void {
  const u = o.u;
  const phase = hash2(id, 9, 4) * 6.28;
  const line: Pt[] = [];
  for (let j = 0; j <= segs; j++) {
    const f = j / segs;
    const wave = Math.sin(o.time * 0.55 + phase + f * 3.1) * 66 * u * f * f + Math.sin(o.time * 1.3 + phase * 2 + f * 8) * 20 * u * f;
    line.push({ x: x + wave + noise1(id, f * 4.5) * height * 0.11 * f + push * Math.pow(f, 1.5), y: y - height * f + Math.abs(push) * 0.15 * f * f });
  }
  ctx.fillStyle = rgba(c, alpha);
  ctx.beginPath();
  smoothPath(ctx, ribbon(line, (j) => {
    const f = j / segs;
    return half * (0.5 + 0.8 * Math.sin(Math.PI * Math.min(1, f * 0.9 + 0.1))) * (1 + 0.45 * noise1(id + 7, j * 0.9)) * (f > 0.97 ? 0.12 : 1);
  }));
  ctx.fill();
  if (alpha >= 1) return;
  // A rib of lighter paint wandering up the middle, and grain.
  ctx.fillStyle = rgba(mix(c, [190, 196, 170], 0.18), 0.35);
  ctx.beginPath();
  smoothPath(ctx, ribbon(line.slice(0, segs), (j) => half * 0.13 * (1 + 0.9 * noise1(id + 8, j * 1.2))));
  ctx.fill();
}

const KELP: Rgb[] = [[22, 150, 90], [70, 168, 60], [14, 122, 104], [132, 186, 48], [30, 104, 66]].map((c) => mix(desaturate(c as Rgb, 0.35), DEEP, 0.48));

export function paintedKelp(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  if (wide(o)) return;
  const v = o.view;
  const u = o.u;
  const cell = 190 * u;
  for (let i = Math.floor(v.x0 / cell) - 1; i <= Math.ceil(v.x1 / cell) + 1; i++) {
    if (hash2(i, 1, 181) < 0.5) continue;
    const x = (i + hash2(i, 1, 182)) * cell;
    const y = sandAt(o, x) + 14 * u;
    const height = (420 + 820 * hash2(i, 1, 183)) * u;
    if (y - height * 1.05 > v.y1 || y < v.y0) continue;
    const push = o.sway(i, x, y - height, y);
    const n = 2 + Math.floor(hash2(i, 1, 184) * 2);
    for (let k = 0; k < n; k++) {
      const c = KELP[Math.floor(hash2(i, k, 185) * KELP.length)] as Rgb;
      weed(ctx, o, x + (k - (n - 1) / 2) * 24 * u, y, height * (1 - 0.24 * k * hash2(i, k, 186)), (10 + 10 * hash2(i, k, 187)) * u, i * 5 + k, c, 0.84, push, 12);
    }
  }
}

/** Coral with thick round fingers, holes and spots. Base at the bottom centre. */
function fingerCoral(seed: number, res: number): Texture {
  const S = 220;
  const { tex, ctx } = makeTexture(S, S, res);
  const r = new Rng(mixSeed(seed, 611));
  const c = P(r.pick(['red', 'red', 'vermilion', 'rose', 'orange', 'pink']));
  const mark = P(r.pick(['cream', 'yellow', 'pink', 'plum']));
  const fingers = r.int(4, 6);
  for (let i = 0; i < fingers; i++) {
    const f = fingers > 1 ? i / (fingers - 1) - 0.5 : 0;
    const len = S * r.range(0.45, 0.86) * (1 - Math.abs(f) * 0.6);
    const line: Pt[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      line.push({ x: S / 2 + f * S * (0.22 + 0.62 * Math.pow(t, 0.8)) + noise1(seed + i, t * 4) * S * 0.07 * t, y: S - len * t });
    }
    const w = S * r.range(0.045, 0.07);
    const shape = ribbon(line, (k) => w * (1 + 0.35 * noise1(seed + 30 + i, k * 0.9) + (k > 6 ? 0.25 : 0)));
    solid(ctx, shape, i % 2 ? richShade(c, 0.14) : c, seed + i, S);
    const tip = line[8] as Pt;
    ctx.fillStyle = rgba(i % 2 ? richShade(c, 0.14) : c, 1);
    ctx.beginPath();
    smoothPath(ctx, blob(tip.x, tip.y, w * 1.3, w * 1.2, seed + 60 + i, 0.25));
    ctx.fill();
    for (let k = 2; k <= 8; k++) {
      if (r.chance(0.35)) continue;
      const p = line[k] as Pt;
      ctx.fillStyle = rgba(k % 4 === 0 ? richShade(c, 0.7) : mark, 1);
      ctx.beginPath();
      smoothPath(ctx, blob(p.x + r.wobble() * w * 0.7, p.y + r.wobble() * 6, r.range(2.5, 6.5), r.range(2, 4.5), seed + 80 + i * 9 + k, 0.5, 7));
      ctx.fill();
    }
  }
  applyGrain(ctx, S, S, GRAIN);
  return tex;
}

/** A fan of painted leaves around a stem: half plant, half coral. */
function fanCoral(seed: number, res: number): Texture {
  const S = 220;
  const { tex, ctx } = makeTexture(S, S, res);
  const r = new Rng(mixSeed(seed, 733));
  const c = P(r.pick(['yellow', 'turquoise', 'pink', 'rose', 'cobalt', 'orange']));
  const c2 = P(r.pick(['cream', 'vermilion', 'plum', 'teal', 'lemon']));
  const n = r.int(7, 10);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) / n - 0.5) * 2.5 + r.wobble() * 0.1;
    const len = S * r.range(0.5, 0.8);
    const line = [0, 0.3, 0.6, 0.85, 1].map((t) => ({ x: S / 2 + Math.cos(a + 0.12 * t) * len * t * 0.62, y: S + Math.sin(a) * len * t }));
    solid(ctx, ribbon(line, (k) => S * 0.04 * ([0.3, 0.8, 1.2, 1.3, 0.5][k] ?? 1) * (1 + 0.3 * noise1(seed + i, k))), i % 3 === 1 ? c2 : c, seed + i, S);
    pull(ctx, line, S * 0.007, i % 3 === 1 ? c : richShade(c, 0.45), seed + 40 + i, 0.9);
  }
  applyGrain(ctx, S, S, GRAIN);
  return tex;
}

/** Darken a baked texture toward the deep water, so it sits behind the creatures. */
function pushBack(t: Texture, amount: number): Texture {
  const c = t.canvas.getContext('2d');
  if (!c) return t;
  c.save();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = rgba(DEEP, amount);
  c.fillRect(0, 0, t.canvas.width, t.canvas.height);
  grit(c, t.canvas.width, t.canvas.height, 77, 0.6);
  c.restore();
  return t;
}

export function paintedCoral(ctx: CanvasRenderingContext2D, o: OceanFrame, seed: number): void {
  const v = o.view;
  const u = o.u;
  if (v.y1 < o.depth - 1000 * u || wide(o)) return;
  if (!o.coralIn || !o.reefCell) return;
  const cell = o.reefCell;
  for (let i = Math.floor(v.x0 / cell) - 2; i <= Math.ceil(v.x1 / cell) + 2; i++) {
    const spot = o.coralIn(i);
    if (!spot) continue;
    const x = spot.x;
    const y = sandAt(o, x) + 9 * u;
    if (y < v.y0 - 250 * u) continue;
    const { k, kind } = spot;
    const t = bake(`coral:${seed}:${kind < 0.5 ? 'f' : kind < 0.75 ? 'l' : 'b'}${k}`, u, (res) => pushBack(kind < 0.5 ? fingerCoral(seed + k, res) : kind < 0.75 ? fanCoral(seed + k, res) : paintCoral(seed + k, 220), 0.4));
    const s = spot.size;
    ctx.save();
    ctx.translate(x, y);
    ctx.transform(spot.flip ? -1 : 1, 0, Math.sin(o.time * 0.6 + i) * 0.03, 1, 0, 0);
    ctx.drawImage(t.canvas, -s / 2, -s, s, s);
    ctx.restore();
  }
}

/** Tufts of grass as pointed strokes, leaning away from anything that swims past. */
export function paintedGrass(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  if (v.y1 < o.depth - 900 * u || wide(o)) return;
  const cell = 62 * u;
  for (const [c, k] of [
    [mix(desaturate([20, 128, 96], 0.3), DEEP, 0.42), 201],
    [mix(desaturate([146, 190, 50], 0.3), DEEP, 0.5), 202],
    [mix(desaturate([226, 110, 150], 0.3), DEEP, 0.5), 203],
  ] as [Rgb, number][]) {
    ctx.fillStyle = rgba(c, 1);
    ctx.beginPath();
    for (let i = Math.floor(v.x0 / cell) - 1; i <= Math.ceil(v.x1 / cell) + 1; i++) {
      if (hash2(i, 3, k) > (k === 203 ? 0.1 : 0.12 + 0.5 * (Math.sin(i * 0.09 + k) * 0.5 + 0.5))) continue;
      const x = (i + hash2(i, 4, k)) * cell;
      const y = sandAt(o, x) + 5 * u;
      if (onDen(o, x)) continue;
      if (y < v.y0 || y - 80 * u > v.y1) continue;
      let lean = Math.sin(o.time * 1.1 + x * 0.004) * 8 * u;
      for (const b of o.pushers) {
        const dx = x - b.x;
        const dy = y - b.y;
        const reach = b.radius * 2.5 + 30 * u;
        if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
        lean += Math.sign(dx || 1) * (1 - Math.abs(dx) / reach) * (1 - Math.abs(dy) / reach) * 30 * u + b.vx * 0.02;
      }
      const blades = 3 + Math.floor(hash2(i, 5, k) * 3);
      for (let j = 0; j < blades; j++) {
        const bx = x + (j - (blades - 1) / 2) * 6 * u;
        const h = (26 + 44 * hash2(i, j, k + 10)) * u;
        const w = (2 + 2.4 * hash2(i, j, k + 20)) * u;
        const tip = bx + lean + (j - (blades - 1) / 2) * 9 * u;
        ctx.moveTo(bx - w, y);
        ctx.quadraticCurveTo(bx - w * 1.3 + lean * 0.2, y - h * 0.5, tip, y - h);
        ctx.quadraticCurveTo(bx + w * 1.5 + lean * 0.35, y - h * 0.45, bx + w, y);
      }
    }
    ctx.fill();
  }
}

// --- Drifting life ----------------------------------------------------------------------------------------

const JELLY: PaintName[] = ['pink', 'cream', 'turquoise', 'lemon', 'rose'];

export function paintedJellyfish(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  if (wide(o)) return;
  const v = o.view;
  const u = o.u;
  const cell = 700 * u;
  for (let i = Math.floor(v.x0 / cell) - 1; i <= Math.ceil(v.x1 / cell) + 1; i++) {
    if (hash2(i, 31, 1) < 0.45) continue;
    const r = (22 + 26 * hash2(i, 31, 4)) * u;
    const baseX = (i + 0.2 + 0.6 * hash2(i, 31, 2)) * cell + Math.sin(o.time * 0.12 + i) * 90 * u;
    const y = (380 + (o.depth / u - 1500) * hash2(i, 31, 3)) * u + Math.sin(o.time * 0.35 + i * 2) * 70 * u;
    if (baseX < v.x0 - r * 6 || baseX > v.x1 + r * 6 || y < v.y0 - r * 8 || y > v.y1 + r * 3) continue;
    const x = baseX + o.sway(100000 + i, baseX, y - r, y + r * 3);
    const kind = Math.floor(hash2(i, 31, 5) * JELLY.length);
    const c = P(JELLY[kind] as PaintName);
    const c2 = P(JELLY[(kind + 2) % JELLY.length] as PaintName);
    const pulse = Math.sin(o.time * 2.2 + i * 1.7);
    for (let k = 0; k < 5; k++) {
      const len = r * (2.2 + 1.8 * hash2(i, k, 6));
      const tx = x + (k - 2) * r * 0.36;
      const line: Pt[] = [];
      for (let j = 0; j <= 6; j++) {
        const f = j / 6;
        line.push({ x: tx + Math.sin(o.time * 1.8 + k + f * 4) * 9 * u * f - (x - baseX) * 0.6 * f, y: y + len * f });
      }
      ctx.fillStyle = rgba(k % 2 ? c2 : mix(c, waterColour(0.4), 0.3), 0.9);
      ctx.beginPath();
      smoothPath(ctx, ribbon(line, (j) => r * 0.08 * (1.5 - j * 0.2) * (1 + 0.5 * noise1(i * 9 + k, j))));
      ctx.fill();
    }
    const bell = bake(`jelly:${kind}`, u, (res) => {
      const { tex, ctx: g } = makeTexture(120, 90, res * 1.2);
      const q = new Rng(300 + kind);
      const shape: Pt[] = [{ x: 8, y: 70 }, { x: 10, y: 38 }, { x: 34, y: 10 }, { x: 66, y: 6 }, { x: 100, y: 24 }, { x: 112, y: 66 }, { x: 98, y: 84, sharp: true }, { x: 84, y: 70 }, { x: 70, y: 86, sharp: true }, { x: 56, y: 71 }, { x: 40, y: 85, sharp: true }, { x: 26, y: 70 }, { x: 14, y: 80, sharp: true }];
      solid(g, shape, c, 5 + kind, 120);
      g.save();
      g.beginPath();
      smoothPath(g, shape);
      g.clip();
      pull(g, [{ x: 8, y: 62 }, { x: 36, y: 54 }, { x: 64, y: 58 }, { x: 110, y: 54 }], 6, c2, 9 + kind);
      for (let d = 0; d < 9; d++) {
        g.fillStyle = rgba(c2, 1);
        g.beginPath();
        smoothPath(g, blob(q.range(24, 96), q.range(16, 46), q.range(2, 6), q.range(2, 5), d, 0.5, 7));
        g.fill();
      }
      g.restore();
      applyGrain(g, 120, 90, GRAIN);
      return tex;
    });
    const bw = r * 2.1 * (1 + 0.1 * pulse);
    const bh = r * 1.6 * (1 - 0.1 * pulse);
    ctx.drawImage(bell.canvas, x - bw / 2, y - bh * 0.8, bw, bh);
  }
}


// --- Dens ----------------------------------------------------------------------------------------------------

/** An eel's hiding spot: a ring of painted rocks around a black hole. `front` is the lip in front of the eel. */
export function drawDen(ctx: CanvasRenderingContext2D, o: OceanFrame, id: number, x: number, front: boolean): void {
  const u = o.u;
  const v = Math.abs(id) % 4;
  const W = 250;
  const H = 130;
  const t = bake(`den:${v}:${front ? 1 : 0}`, u, (res) => {
    const { tex, ctx: g } = makeTexture(W, H, res);
    const r = new Rng(mixSeed(v, 5521));
    const tones: PaintName[] = ['slate', 'plum', 'teal', 'slate'];
    const rock = (cx: number, cy: number, rx: number, ry: number, k: number): void => {
      const c = mix(P(tones[(k + v) % 4] as PaintName), DEEP, 0.15);
      const pts = blob(cx, cy, rx, ry, v * 50 + k + (front ? 20 : 0), 0.35, 9).map((p, j) => ({ ...p, sharp: j % 3 === 0 }));
      solid(g, pts, c, v * 70 + k, W);
      for (let d = 0; d < 3; d++) {
        g.fillStyle = rgba(P(r.pick(['cream', 'pink', 'turquoise', 'yellow'])), 1);
        g.beginPath();
        smoothPath(g, blob(cx + r.wobble() * rx * 0.6, cy + r.wobble() * ry * 0.6, r.range(2, 7), r.range(2, 4), d + k * 4, 0.6, 7));
        g.fill();
      }
    };
    if (!front) {
      rock(52, 92, 42, 34, 1);
      rock(198, 90, 42, 38, 2);
      rock(125, 84, 58, 32, 3);
      g.fillStyle = rgba([5, 6, 18], 1);
      g.beginPath();
      smoothPath(g, blob(125, 98, 52, 29, v + 3, 0.2, 11));
      g.fill();
    } else {
      rock(92, 122, 32, 17, 4);
      rock(152, 123, 34, 15, 5);
      rock(40, 116, 30, 22, 6);
      rock(208, 117, 32, 20, 7);
    }
    applyGrain(g, W, H, GRAIN);
    return tex;
  });
  ctx.drawImage(t.canvas, x - (W / 2) * u, sandAt(o, x) - (H - 20) * u, W * u, H * u);
}
