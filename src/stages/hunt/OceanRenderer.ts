/**
 * Drawing of HUNT's ocean, seen from the side: sky and clouds, a moving surface (waves plus
 * ripples from whatever disturbs it), water that darkens and hazes with depth, light shafts and
 * rippling light, marine snow, shoals, jellyfish and distant rays, and a seabed of rising and falling
 * sand with caustic light, rocks, starfish, coral and kelp that bends when something swims through.
 *
 * Performance: anything that does not move (coral, rocks, clouds, glows) is drawn once into a cached
 * sprite and stamped afterwards; kelp is drawn as a couple of paths per stalk; and the busier
 * details scale with `quality`, which the stage lowers when the frame rate drops.
 *
 * Expression only: nothing here changes the rules. Things are placed from a hash of their position,
 * so the world looks the same when you come back.
 */

export interface View {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

export interface OceanFrame {
  time: number;
  /** Pixels per screen unit. */
  u: number;
  /** Deepest seabed (pixels). */
  depth: number;
  /** Seabed height at x (pixels). */
  floorAt: (x: number) => number;
  /** Water surface height at x (pixels): the waves plus any ripples. */
  surface: (x: number) => number;
  /** Sideways offset (pixels) of an anchored thing standing at x between yTop and yBottom; pushed by swimmers. */
  sway: (id: number, x: number, yTop: number, yBottom: number) => number;
  /** Things swimming nearby (sea grass leans away from them). */
  pushers: { x: number; y: number; vx: number; radius: number }[];
  /** Camera centre x (for parallax). */
  camX: number;
  view: View;
  /** 0 to 1: extra light from above (the fish has reached the top step). */
  bright: number;
  /** 0.3 to 1: detail level, lowered when the frame rate drops. */
  quality: number;
  /** Eel dens in view (x, pixels): nothing grows on top of them. */
  dens?: number[];
  /** The coral in a seabed cell (pixels), shared with the rules so creatures keep off it. */
  coralIn?: (i: number) => { x: number; size: number; k: number; kind: number; flip: boolean } | null;
  /** Width of a coral cell (pixels). */
  reefCell?: number;
}

export function hash2(ix: number, iy: number, k: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(k, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** Mix two "r,g,b" colours. */
function mix(a: string, b: string, t: number): string {
  const pa = a.split(',').map(Number);
  const pb = b.split(',').map(Number);
  return pa.map((v, i) => Math.round(v + ((pb[i] ?? 0) - v) * t)).join(',');
}

/** The long, regular waves (pixels; 0 is calm sea level, negative is a crest). Ripples are added on top by the stage. */
export function surfaceAt(x: number, time: number, u: number): number {
  return u * (-16 * Math.sin(x / (260 * u) - 0.9 * time) - 8 * Math.sin(x / (110 * u) + 1.4 * time + 1) - 3 * Math.sin(x / (45 * u) - 2.3 * time + 2));
}

/** Highest the regular waves reach (pixels above sea level). */
export function maxWave(u: number): number {
  return 27 * u;
}

/** The seabed line with small ripples on top of the big shape. */
export function sandAt(o: OceanFrame, x: number): number {
  return o.floorAt(x) - (6 * Math.sin(x / (61 * o.u) + 2) + 4 * Math.sin(x / (23 * o.u))) * o.u;
}

// --- Sprite cache ----------------------------------------------------------------------------

interface Sprite {
  canvas: HTMLCanvasElement;
  w: number;
  h: number;
  ox: number;
  oy: number;
}

const sprites = new Map<string, Sprite>();

/**
 * A cached drawing: `draw` paints it once (origin at (ox, oy) inside a w x h box, in pixels); after
 * that it is stamped with drawImage. Rendered at the device pixel ratio so it stays sharp.
 */
function sprite(key: string, w: number, h: number, ox: number, oy: number, draw: (c: CanvasRenderingContext2D) => void): Sprite {
  let s = sprites.get(key);
  if (s) return s;
  if (sprites.size > 600) sprites.clear();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.ceil(w * dpr));
  canvas.height = Math.max(1, Math.ceil(h * dpr));
  const c = canvas.getContext('2d');
  if (c) {
    c.scale(dpr, dpr);
    c.translate(ox, oy);
    draw(c);
  }
  s = { canvas, w, h, ox, oy };
  sprites.set(key, s);
  return s;
}

function stamp(ctx: CanvasRenderingContext2D, s: Sprite, x: number, y: number): void {
  ctx.drawImage(s.canvas, x - s.ox, y - s.oy, s.w, s.h);
}

/** A soft round glow of the given colour (cached), radius r, multiplied by alpha. */
export function drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgb: string, alpha: number): void {
  if (alpha <= 0.005 || r <= 0.5) return;
  const s = sprite(`glow:${rgb}`, 64, 64, 32, 32, (c) => {
    const g = c.createRadialGradient(0, 0, 0, 0, 0, 32);
    g.addColorStop(0, `rgba(${rgb}, 1)`);
    g.addColorStop(0.35, `rgba(${rgb}, 0.45)`);
    g.addColorStop(1, `rgba(${rgb}, 0)`);
    c.fillStyle = g;
    c.fillRect(-32, -32, 64, 64);
  });
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.drawImage(s.canvas, x - r, y - r, r * 2, r * 2);
  ctx.globalAlpha = prev;
}

// --- Sky -------------------------------------------------------------------------------------

export function drawSky(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const top = maxWave(o.u) + 40 * o.u;
  if (v.y0 >= top) return;
  const g = ctx.createLinearGradient(0, v.y0, 0, top);
  g.addColorStop(0, 'rgb(86, 150, 210)');
  g.addColorStop(0.7, 'rgb(186, 222, 242)');
  g.addColorStop(1, 'rgb(238, 247, 250)');
  ctx.fillStyle = g;
  ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, top - v.y0);

  // The sun, larger and brighter once the fish has reached the top step.
  const sx = o.camX + (v.x1 - v.x0) * 0.25;
  const sy = Math.min(-110 * o.u, v.y0 + (v.y1 - v.y0) * 0.12);
  drawGlow(ctx, sx, sy, (200 + 140 * o.bright) * o.u, '255,246,214', 0.8 + 0.2 * o.bright);
  ctx.fillStyle = 'rgba(255, 253, 240, 0.95)';
  ctx.beginPath();
  ctx.arc(sx, sy, 22 * o.u, 0, Math.PI * 2);
  ctx.fill();

  // Soft clouds drifting by (slower than the camera, so they feel far away). Each is a cached sprite.
  const p = 0.3;
  const shift = o.camX * (1 - p) + o.time * 8 * o.u;
  const cell = 700 * o.u;
  for (let i = Math.floor((v.x0 - shift) / cell) - 1; i <= Math.ceil((v.x1 - shift) / cell) + 1; i++) {
    if (hash2(i, 11, 1) < 0.4) continue;
    const cx = (i + hash2(i, 11, 2)) * cell + shift;
    const cy = -(180 + 260 * hash2(i, 11, 3)) * o.u;
    const w = (120 + 160 * hash2(i, 11, 4)) * o.u;
    if (cy + w * 0.3 < v.y0) continue;
    const cs = sprite(`cloud:${i}:${o.u.toFixed(3)}`, w * 1.7, w * 0.8, w * 0.85, w * 0.45, (c) => {
      for (let k = 0; k < 6; k++) {
        const bx = (k - 2.5) * w * 0.24;
        const by = -Math.sin((k / 5) * Math.PI) * w * 0.15;
        const rx = w * (0.2 + 0.08 * hash2(i, k, 5));
        const ry = w * (0.12 + 0.05 * hash2(i, k, 6));
        const cg = c.createRadialGradient(bx, by - ry * 0.3, 0, bx, by, rx);
        cg.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
        cg.addColorStop(1, 'rgba(240, 246, 252, 0)');
        c.fillStyle = cg;
        c.beginPath();
        c.ellipse(bx, by, rx, ry * 1.4, 0, 0, Math.PI * 2);
        c.fill();
      }
    });
    stamp(ctx, cs, cx, cy);
  }
}

// --- Water -----------------------------------------------------------------------------------

function wavePath(ctx: CanvasRenderingContext2D, o: OceanFrame, x0: number, x1: number, step: number): void {
  const start = Math.floor(x0 / step) * step - step;
  ctx.moveTo(start, o.surface(start));
  for (let x = start + step; x <= x1 + step; x += step) ctx.lineTo(x, o.surface(x));
}

/** The body of water below the waves, darkening with depth, with light from above. */
export function drawWater(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  const bottom = Math.min(o.depth + 600 * u, v.y1 + 10);
  if (bottom <= v.y0) return;
  const g = ctx.createLinearGradient(0, 0, 0, o.depth);
  g.addColorStop(0, 'rgb(58, 160, 186)');
  g.addColorStop(0.1, 'rgb(34, 120, 158)');
  g.addColorStop(0.32, 'rgb(20, 88, 132)');
  g.addColorStop(0.65, 'rgb(11, 56, 96)');
  g.addColorStop(1, 'rgb(6, 28, 56)');
  ctx.fillStyle = g;
  ctx.beginPath();
  wavePath(ctx, o, v.x0, v.x1, 16 * u);
  ctx.lineTo(v.x1 + 16 * u, bottom);
  ctx.lineTo(v.x0 - 32 * u, bottom);
  ctx.closePath();
  ctx.fill();

  // Soft, slowly drifting patches of brighter and darker water far away, so open water has depth.
  {
    const p = 0.25;
    const shift = o.camX * (1 - p);
    const cell = 900 * u;
    for (let i = Math.floor((v.x0 - shift) / cell) - 1; i <= Math.ceil((v.x1 - shift) / cell) + 1; i++) {
      for (let j = 0; j < 4; j++) {
        if (hash2(i, j, 51) < 0.45) continue;
        const x = (i + hash2(i, j, 52)) * cell + shift + Math.sin(o.time * 0.05 + i + j) * 120 * u;
        const y = (j + hash2(i, j, 53)) * o.depth * 0.25;
        const r = (350 + 400 * hash2(i, j, 54)) * u;
        if (x + r < v.x0 || x - r > v.x1 || y + r < v.y0 || y - r > v.y1) continue;
        const light = hash2(i, j, 55) < 0.6;
        drawGlow(ctx, x, y, r, light ? '110,190,225' : '2,14,32', light ? 0.12 * (1 - y / o.depth) : 0.25);
      }
    }
  }

  if (v.y0 > o.depth * 0.9) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Light shafts slanting down from the surface, gently swaying; brighter at the top step.
  const strength = 0.085 + 0.06 * o.bright;
  const cell = 200 * u;
  const reach = o.depth * 0.95;
  const skip = 0.4 + 0.3 * (1 - o.quality);
  const i0 = Math.floor((v.x0 - reach * 0.4) / cell) - 1;
  const i1 = Math.ceil(v.x1 / cell) + 1;
  for (let i = i0; i <= i1; i++) {
    if (hash2(i, 3, 41) < skip) continue;
    const x = (i + hash2(i, 3, 42)) * cell + Math.sin(o.time * 0.22 + i) * 40 * u;
    const w = (40 + 110 * hash2(i, 3, 43)) * u * (0.8 + 0.2 * Math.sin(o.time * 0.5 + i * 3));
    const len = reach * (0.45 + 0.55 * hash2(i, 3, 44));
    if (x + w * 2.4 + len * 0.3 < v.x0 || x - w > v.x1) continue;
    const slant = len * 0.3;
    const a = strength * (0.55 + 0.45 * Math.sin(o.time * 0.45 + i * 2.3));
    const lg = ctx.createLinearGradient(0, 0, 0, len);
    lg.addColorStop(0, `rgba(170, 230, 255, ${a})`);
    lg.addColorStop(0.5, `rgba(130, 205, 245, ${a * 0.7})`);
    lg.addColorStop(0.8, `rgba(110, 190, 235, ${a * 0.35})`);
    lg.addColorStop(1, 'rgba(110, 190, 235, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(x, o.surface(x));
    ctx.lineTo(x + w, o.surface(x + w));
    ctx.lineTo(x + w * 2.4 + slant, len);
    ctx.lineTo(x + slant - w * 0.4, len);
    ctx.closePath();
    ctx.fill();
  }

  // Rippling light just under the surface (sunlight focused by the waves), as drifting broken lines.
  if (v.y0 < 500 * u) {
    const step = 18 * u;
    const lines = Math.round(9 * o.quality);
    for (let k = 0; k < lines; k++) {
      const depthK = (26 + k * 46) * u;
      const a = 0.085 * (1 - k / 9) * (1 + 0.6 * o.bright);
      ctx.strokeStyle = `rgba(200, 245, 255, ${a})`;
      ctx.lineWidth = (2.2 - k * 0.15) * u;
      ctx.setLineDash([(50 + 30 * hash2(k, 0, 9)) * u, (35 + 40 * hash2(k, 1, 9)) * u]);
      ctx.lineDashOffset = o.time * (20 + 10 * k) * u * (k % 2 === 0 ? 1 : -1);
      ctx.beginPath();
      const start = Math.floor(v.x0 / step) * step - step;
      for (let x = start; x <= v.x1 + step; x += step) {
        const y = depthK + o.surface(x) * 0.6 + Math.sin(x / (38 * u) + o.time * 1.7 + k * 1.3) * 7 * u + Math.sin(x / (17 * u) - o.time * 2.3 + k) * 3 * u;
        if (x === start) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.restore();

  // A pale band under the surface: the underside of the waves reflecting the sky.
  if (v.y0 < 120 * u) {
    const band = 80 * u;
    const bg = ctx.createLinearGradient(0, -maxWave(u), 0, band);
    bg.addColorStop(0, 'rgba(230, 250, 255, 0.5)');
    bg.addColorStop(0.35, 'rgba(200, 240, 255, 0.16)');
    bg.addColorStop(1, 'rgba(200, 240, 255, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    wavePath(ctx, o, v.x0, v.x1, 16 * u);
    ctx.lineTo(v.x1 + 16 * u, band);
    ctx.lineTo(v.x0 - 32 * u, band);
    ctx.closePath();
    ctx.fill();
  }
}

/** The waterline: a bright edge with foam on the crests, glints of sunlight, and a glare under the sun. */
export function drawSurfaceLine(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  if (v.y0 > 100 * u || v.y1 < -100 * u) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(220, 248, 255, 0.35)';
  ctx.lineWidth = 7 * u;
  ctx.beginPath();
  wavePath(ctx, o, v.x0, v.x1, 10 * u);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(245, 253, 255, 0.95)';
  ctx.lineWidth = 2.2 * u;
  ctx.stroke();
  const sx = o.camX + (v.x1 - v.x0) * 0.25;
  drawGlow(ctx, sx, o.surface(sx) + 6 * u, 160 * u, '255,250,225', 0.35 + 0.2 * o.bright);
  const step = 9 * u;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  for (let x = Math.floor(v.x0 / step) * step; x <= v.x1; x += step) {
    const y = o.surface(x);
    const crest = -y / maxWave(u); // about 1 at the top of a wave (more where ripples pile up)
    if (crest > 0.6) {
      ctx.globalAlpha = Math.min(1, (crest - 0.6) / 0.4);
      ctx.beginPath();
      ctx.ellipse(x, y + 1.5 * u, 6 * u, 2.2 * u, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const i = Math.round(x / step);
    if (crest > 0.25 && Math.sin(o.time * 6 + hash2(i, 0, 7) * 40) > 0.93) {
      ctx.globalAlpha = 1;
      ctx.fillRect(x - 1.5 * u, y - 2.5 * u, 3 * u, 3 * u);
    }
  }
  ctx.restore();
}

// --- Far background --------------------------------------------------------------------------

/** Distant ridges and reef, distant kelp and the occasional ray gliding by, all in slower parallax. */
export function drawFar(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  {
    const p = 0.35;
    const shift = o.camX * (1 - p);
    const cell = 2600 * u;
    ctx.fillStyle = 'rgba(10, 45, 75, 0.45)';
    ctx.strokeStyle = 'rgba(10, 45, 75, 0.4)';
    ctx.lineWidth = 2 * u;
    for (let i = Math.floor((v.x0 - shift) / cell) - 1; i <= Math.ceil((v.x1 - shift) / cell) + 1; i++) {
      if (hash2(i, 21, 1) < 0.45) continue;
      const dir = hash2(i, 21, 2) < 0.5 ? -1 : 1;
      const travel = ((o.time * 22 * u + hash2(i, 21, 3) * cell) % cell) * dir;
      const x = i * cell + shift + (dir > 0 ? travel : cell + travel);
      const y = o.depth * (0.3 + 0.35 * hash2(i, 21, 4)) + Math.sin(o.time * 0.3 + i) * 40 * u;
      if (y < v.y0 - 200 * u || y > v.y1 + 200 * u || x < v.x0 - 300 * u || x > v.x1 + 300 * u) continue;
      const span = (140 + 120 * hash2(i, 21, 5)) * u;
      const flap = Math.sin(o.time * 1.2 + i) * 0.25;
      ctx.beginPath();
      ctx.moveTo(x + dir * span * 0.45, y);
      ctx.quadraticCurveTo(x, y - span * (0.35 + flap), x - dir * span * 0.3, y - span * (0.05 + flap * 0.6));
      ctx.quadraticCurveTo(x - dir * span * 0.15, y, x - dir * span * 0.3, y + span * (0.05 - flap * 0.6));
      ctx.quadraticCurveTo(x, y + span * (0.35 - flap), x + dir * span * 0.45, y);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - dir * span * 0.25, y);
      ctx.lineTo(x - dir * span * 0.8, y + Math.sin(o.time * 2 + i) * 6 * u);
      ctx.stroke();
    }
  }
  if (v.y1 < o.depth - 1200 * u) return;
  for (const [p, col, lift] of [
    [0.35, 'rgba(12, 56, 88, 0.9)', 420],
    [0.6, 'rgba(8, 40, 66, 0.95)', 220],
  ] as [number, string, number][]) {
    const shift = o.camX * (1 - p);
    const step = 40 * u;
    ctx.fillStyle = col;
    ctx.beginPath();
    const start = Math.floor(v.x0 / step) * step - step;
    ctx.moveTo(start, v.y1 + 10);
    for (let x = start; x <= v.x1 + step; x += step) {
      const wx = (x - shift) / p;
      ctx.lineTo(x, o.floorAt(wx * 0.8 + 5000 * u * p) - lift * u * (0.6 + 0.4 * Math.sin(wx / (900 * u))));
    }
    ctx.lineTo(v.x1 + step, v.y1 + 10);
    ctx.closePath();
    ctx.fill();
    if (p === 0.6) drawKelp(ctx, o, p, 0.5, lift);
  }
}

/** Haze that thickens with depth, drawn over the scenery but under the fish, so distance reads as blue. */
export function drawFog(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const top = Math.max(v.y0, o.depth * 0.25);
  if (top >= v.y1) return;
  const g = ctx.createLinearGradient(0, o.depth * 0.25, 0, o.depth);
  g.addColorStop(0, 'rgba(10, 50, 85, 0)');
  g.addColorStop(1, 'rgba(6, 30, 58, 0.26)');
  ctx.fillStyle = g;
  ctx.fillRect(v.x0, top, v.x1 - v.x0, v.y1 - top);
}

// --- Seabed ----------------------------------------------------------------------------------

export function drawSeabed(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  const minFloor = o.depth - 800 * u;
  if (v.y1 < minFloor) return;
  const step = 16 * u;
  const start = Math.floor(v.x0 / step) * step - step;
  ctx.beginPath();
  ctx.moveTo(start, v.y1 + 10);
  for (let x = start; x <= v.x1 + step; x += step) ctx.lineTo(x, sandAt(o, x));
  ctx.lineTo(v.x1 + step, v.y1 + 10);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, minFloor, 0, o.depth + 300 * u);
  g.addColorStop(0, 'rgb(176, 160, 116)');
  g.addColorStop(0.5, 'rgb(122, 108, 80)');
  g.addColorStop(1, 'rgb(40, 36, 30)');
  ctx.fillStyle = g;
  ctx.fill();
  // Grainy sand: a small speckle texture repeated over the sand (made once).
  const grain = sandPattern(ctx);
  if (grain) {
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = grain;
    ctx.fill();
    ctx.restore();
  }
  // A lighter crest along the top of the sand.
  ctx.strokeStyle = 'rgba(205, 190, 145, 0.55)';
  ctx.lineWidth = 3 * u;
  ctx.beginPath();
  for (let x = start; x <= v.x1 + step; x += step) {
    if (x === start) ctx.moveTo(x, sandAt(o, x) + 1.5 * u);
    else ctx.lineTo(x, sandAt(o, x) + 1.5 * u);
  }
  ctx.stroke();

  // Caustics: moving nets of light lying on the sand.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const cstep = 12 * u;
  const lines = Math.max(2, Math.round(6 * o.quality));
  for (let k = 0; k < lines; k++) {
    ctx.strokeStyle = `rgba(160, 230, 220, ${0.085 - k * 0.011})`;
    ctx.lineWidth = (2 - k * 0.2) * u;
    ctx.beginPath();
    const cs = Math.floor(v.x0 / cstep) * cstep - cstep;
    for (let x = cs; x <= v.x1 + cstep; x += cstep) {
      const y = sandAt(o, x) + (5 + k * 15) * u + Math.sin(x / (34 * u) + o.time * 1.4 + k * 1.7) * 6 * u + Math.sin(x / (13 * u) - o.time * 2.1 + k) * 2.5 * u;
      if (x === cs) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Rocks (cached sprites) with weed that waves; shells and starfish.
  const cell = 90 * u;
  for (let i = Math.floor(v.x0 / cell) - 1; i <= Math.ceil(v.x1 / cell) + 1; i++) {
    const r = hash2(i, 5, 61);
    if (r >= 0.42) continue;
    const x = (i + hash2(i, 5, 62)) * cell;
    const y = sandAt(o, x);
    if (r < 0.25) {
      const s = (12 + 26 * hash2(i, 5, 63)) * u;
      const rs = sprite(`rock:${i}:${u.toFixed(3)}`, s * 2.4, s * 1.3, s * 1.2, s * 0.9, (c) => {
        const rg = c.createLinearGradient(0, -s * 0.7, 0, s * 0.3);
        rg.addColorStop(0, 'rgb(112, 114, 110)');
        rg.addColorStop(1, 'rgb(42, 44, 48)');
        c.fillStyle = rg;
        c.beginPath();
        c.moveTo(-s, s * 0.3);
        for (let k = 0; k <= 8; k++) {
          const a = Math.PI + (k / 8) * Math.PI;
          const rr = s * (0.85 + 0.25 * hash2(i, k, 67));
          c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr * 0.65);
        }
        c.lineTo(s, s * 0.3);
        c.closePath();
        c.fill();
        c.fillStyle = 'rgba(80, 130, 70, 0.5)';
        c.beginPath();
        c.ellipse(0, -s * 0.5, s * 0.55, s * 0.14, 0, 0, Math.PI * 2);
        c.fill();
      });
      stamp(ctx, rs, x, y);
      ctx.strokeStyle = 'rgba(70, 135, 75, 0.85)';
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const bx = x + (k - 1) * s * 0.4;
        const sway = Math.sin(o.time * 1.5 + i + k) * 5 * u;
        ctx.moveTo(bx, y - s * 0.55);
        ctx.quadraticCurveTo(bx + sway * 0.5, y - s * 0.55 - 12 * u, bx + sway, y - s * 0.55 - 22 * u);
      }
      ctx.stroke();
    } else if (r < 0.32) {
      const s = (8 + 6 * hash2(i, 5, 64)) * u;
      ctx.fillStyle = hash2(i, 5, 65) < 0.5 ? 'rgba(230, 120, 80, 0.95)' : 'rgba(210, 90, 140, 0.95)';
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const a = -Math.PI / 2 + (k / 10) * Math.PI * 2;
        const rr = k % 2 === 0 ? s : s * 0.42;
        const px = x + Math.cos(a) * rr;
        const py = y - s * 0.3 + Math.sin(a) * rr * 0.55;
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
    } else {
      const s = (5 + 4 * hash2(i, 5, 66)) * u;
      ctx.fillStyle = 'rgba(235, 220, 200, 0.9)';
      ctx.beginPath();
      ctx.ellipse(x, y - s * 0.2, s, s * 0.6, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
  }
}

let grainPattern: CanvasPattern | null | undefined;
function sandPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (grainPattern !== undefined) return grainPattern;
  const c = document.createElement('canvas');
  c.width = c.height = 96;
  const g = c.getContext('2d');
  if (!g) return (grainPattern = null);
  for (let i = 0; i < 520; i++) {
    const light = hash2(i, 7, 1) < 0.5;
    g.fillStyle = light ? 'rgba(235, 220, 180, 0.35)' : 'rgba(40, 34, 24, 0.35)';
    const s = 0.6 + 1.8 * hash2(i, 7, 2);
    g.fillRect(hash2(i, 7, 3) * 96, hash2(i, 7, 4) * 96, s, s);
  }
  grainPattern = ctx.createPattern(c, 'repeat');
  return grainPattern;
}

/** Short sea grass in tufts along the sand, leaning in the current and bending away from swimmers. */
export function drawSeaGrass(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  if (v.y1 < o.depth - 900 * u) return;
  const cell = 34 * u;
  ctx.lineCap = 'round';
  for (const [shade, k] of [
    ['64,120,64', 91],
    ['96,150,70', 92],
  ] as [string, number][]) {
    ctx.strokeStyle = `rgba(${shade}, 0.9)`;
    ctx.lineWidth = 2.2 * u;
    ctx.beginPath();
    for (let i = Math.floor(v.x0 / cell) - 1; i <= Math.ceil(v.x1 / cell) + 1; i++) {
      // Meadows: grass grows in some stretches and not others.
      if (hash2(i, 3, k) > 0.25 + 0.6 * (Math.sin(i * 0.05 + k) * 0.5 + 0.5)) continue;
      const x = (i + hash2(i, 4, k)) * cell;
      const y = sandAt(o, x) + 2 * u;
      if (y < v.y0 || y - 60 * u > v.y1) continue;
      let lean = Math.sin(o.time * 1.1 + x * 0.004) * 6 * u;
      for (const b of o.pushers) {
        const dx = x - b.x;
        const dy = y - b.y;
        const reach = b.radius * 2.5 + 30 * u;
        if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
        lean += Math.sign(dx || 1) * (1 - Math.abs(dx) / reach) * (1 - Math.abs(dy) / reach) * 26 * u + b.vx * 0.02;
      }
      const blades = 3 + Math.floor(hash2(i, 5, k) * 3);
      for (let j = 0; j < blades; j++) {
        const bx = x + (j - blades / 2) * 3 * u;
        const h = (18 + 26 * hash2(i, j, k + 10)) * u;
        ctx.moveTo(bx, y);
        ctx.quadraticCurveTo(bx + lean * 0.3, y - h * 0.6, bx + lean + (j - blades / 2) * 2 * u, y - h);
      }
    }
    ctx.stroke();
  }
}

/**
 * Kelp stalks rising from the seabed, swaying in the current and bending away from anything that
 * swims through them. `parallax` < 1 draws a distant, dimmer layer (not pushed) standing on a ridge.
 */
export function drawKelp(ctx: CanvasRenderingContext2D, o: OceanFrame, parallax: number, alpha: number, lift = 0): void {
  const v = o.view;
  const u = o.u;
  const shift = o.camX * (1 - parallax);
  const far = parallax < 1;
  const cell = (far ? 130 : 100) * u;
  const i0 = Math.floor((v.x0 - shift) / cell) - 1;
  const i1 = Math.ceil((v.x1 - shift) / cell) + 1;
  const k = far ? 71 : 72;
  const segs = far ? 9 : 14;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let i = i0; i <= i1; i++) {
    if (hash2(i, 1, k) < (far ? 0.5 : 0.66)) continue;
    const baseX = (i + hash2(i, 1, k + 1)) * cell + shift;
    const height = (500 + 900 * hash2(i, 1, k + 2)) * u;
    let baseY: number;
    if (far) {
      const wx = (baseX - shift) / parallax;
      baseY = o.floorAt(wx * 0.8 + 5000 * u * parallax) - lift * u * (0.6 + 0.4 * Math.sin(wx / (900 * u))) + 10 * u;
    } else baseY = sandAt(o, baseX) + 4 * u;
    if (baseY - height > v.y1 || baseY < v.y0) continue;
    // Pushed by swimmers (near layer only); the push bends the upper part most.
    const push = far ? 0 : o.sway(i, baseX, baseY - height, baseY);
    const seed = hash2(i, 1, k + 3) * 6.28;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let j = 0; j <= segs; j++) {
      const f = j / segs;
      const sway = Math.sin(o.time * 0.6 + seed + f * 2.4) * 46 * u * f * f + Math.sin(o.time * 1.6 + seed + f * 5) * 6 * u * f;
      xs.push(baseX + sway + push * Math.pow(f, 1.5));
      ys.push(baseY - height * f + Math.abs(push) * 0.15 * f * f);
    }
    const col = far ? '12,52,58' : mix('46,104,50', '120,140,50', hash2(i, 1, k + 4));
    ctx.strokeStyle = `rgba(${col}, ${alpha})`;
    ctx.lineWidth = (far ? 5 : 9) * u;
    ctx.beginPath();
    ctx.moveTo(xs[0] as number, ys[0] as number);
    for (let j = 1; j <= segs; j++) ctx.lineTo(xs[j] as number, ys[j] as number);
    ctx.stroke();
    if (!far) {
      ctx.strokeStyle = `rgba(${mix(col, '190,235,140', 0.4)}, ${alpha * 0.5})`;
      ctx.lineWidth = 2 * u;
      ctx.stroke();
    }
    // All the blades of a stalk in one path, alternating sides, trailing with the current.
    const len = (far ? 18 : 40) * u;
    ctx.fillStyle = `rgba(${col}, ${alpha * 0.88})`;
    ctx.beginPath();
    for (let j = 2; j < segs; j++) {
      const px = xs[j] as number;
      const py = ys[j] as number;
      const side = j % 2 === 0 ? 1 : -1;
      const a = side * (1.0 + Math.sin(o.time * 0.8 + seed + j * 0.6) * 0.35) + push * 0.004;
      const dx = Math.sin(a);
      const dy = -Math.cos(a);
      const nx = -dy * len * 0.3;
      const ny = dx * len * 0.3;
      ctx.moveTo(px, py);
      ctx.quadraticCurveTo(px + dx * len * 0.5 + nx, py + dy * len * 0.5 + ny, px + dx * len, py + dy * len);
      ctx.quadraticCurveTo(px + dx * len * 0.5 - nx, py + dy * len * 0.5 - ny, px, py);
    }
    ctx.fill();
    if (!far) {
      ctx.fillStyle = `rgba(${mix(col, '190,235,140', 0.35)}, ${alpha * 0.85})`;
      ctx.beginPath();
      ctx.arc(xs[segs - 1] as number, ys[segs - 1] as number, 4 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// --- Coral -----------------------------------------------------------------------------------

const CORAL = ['236,108,140', '246,150,80', '176,110,215', '236,204,96', '110,205,190', '240,90,90'];

/** Coral on the seabed, bunched into reefs. Each piece is drawn once into a sprite and swayed slightly when stamped. */
export function drawCoral(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  if (v.y1 < o.depth - 1000 * u) return;
  const cell = 70 * u;
  for (let i = Math.floor(v.x0 / cell) - 2; i <= Math.ceil(v.x1 / cell) + 2; i++) {
    const reef = Math.sin(i * 0.13) * 0.5 + 0.5;
    if (hash2(i, 2, 81) > 0.25 + 0.6 * reef) continue;
    const x = (i + hash2(i, 2, 82)) * cell;
    const y = sandAt(o, x) + 3 * u;
    if (y < v.y0 - 200 * u) continue;
    const col = CORAL[Math.floor(hash2(i, 2, 83) * CORAL.length)] ?? '236,108,140';
    const size = (36 + 70 * hash2(i, 2, 84)) * u;
    // Kinds, weighted: branching 30 %, fan 14 %, brain 16 %, tubes 20 %, anemone 20 %.
    const kr = hash2(i, 2, 85);
    const kind = kr < 0.3 ? 0 : kr < 0.44 ? 1 : kr < 0.6 ? 2 : kr < 0.8 ? 3 : 4;
    if (kind === 4) {
      ctx.save();
      ctx.translate(x, y);
      anemone(ctx, o, size * 0.6, col, i);
      ctx.restore();
      continue;
    }
    const s = sprite(`coral:${i}:${u.toFixed(3)}`, size * 2.2, size * 1.6, size * 1.1, size * 1.45, (c) => {
      if (kind === 0) branchCoral(c, size, col, i);
      else if (kind === 1) fanCoral(c, size, col);
      else if (kind === 2) brainCoral(c, size * 0.45, col);
      else tubes(c, size, col, i);
    });
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(o.time * 0.7 + i) * 0.035);
    stamp(ctx, s, 0, 0);
    ctx.restore();
  }
}

function branchCoral(ctx: CanvasRenderingContext2D, size: number, col: string, seed: number): void {
  ctx.strokeStyle = `rgba(${col}, 0.97)`;
  ctx.lineCap = 'round';
  const tip = mix(col, '255,255,255', 0.4);
  const branch = (len: number, angle: number, depth: number, k: number): void => {
    ctx.lineWidth = Math.max(1, len * 0.18);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, -len);
    ctx.stroke();
    ctx.translate(0, -len);
    if (depth > 0) {
      for (const [j, a] of [-0.5, 0.42].entries()) {
        ctx.save();
        branch(len * (0.66 + 0.16 * hash2(seed, k, j + 90)), a, depth - 1, k * 2 + j + 1);
        ctx.restore();
      }
    } else {
      ctx.fillStyle = `rgba(${tip}, 0.97)`;
      ctx.beginPath();
      ctx.arc(0, 0, len * 0.22, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  branch(size * 0.38, 0, 3, 1);
}

function fanCoral(ctx: CanvasRenderingContext2D, size: number, col: string): void {
  const r = size * 0.55;
  const g = ctx.createRadialGradient(0, -r * 0.2, 0, 0, -r * 0.5, r);
  g.addColorStop(0, `rgba(${col}, 0.25)`);
  g.addColorStop(1, `rgba(${col}, 0.65)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, -r, r, r, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(r * 0.08, 0);
  ctx.lineTo(-r * 0.08, 0);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = `rgba(${col}, 0.95)`;
  ctx.lineWidth = Math.max(1, size * 0.022);
  for (let k = 0; k <= 10; k++) {
    const a = Math.PI + (k / 10) * Math.PI;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(Math.cos(a) * r * 0.4, -r * 0.6, Math.cos(a) * r, -r + Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.lineWidth = Math.max(0.6, size * 0.01);
  for (let ring = 1; ring <= 3; ring++) {
    ctx.beginPath();
    ctx.ellipse(0, -r * (0.25 * ring), r * 0.3 * ring, r * 0.3 * ring, 0, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
  }
}

function brainCoral(ctx: CanvasRenderingContext2D, r: number, col: string): void {
  const g = ctx.createRadialGradient(-r * 0.3, -r, r * 0.1, 0, -r * 0.6, r);
  g.addColorStop(0, `rgba(${mix(col, '255,255,255', 0.35)}, 0.97)`);
  g.addColorStop(1, `rgba(${mix(col, '0,0,0', 0.25)}, 0.97)`);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, -r * 0.6, r, r * 0.75, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(${mix(col, '0,0,0', 0.4)}, 0.6)`;
  ctx.lineWidth = Math.max(1, r * 0.06);
  for (let k = -2; k <= 2; k++) {
    ctx.beginPath();
    for (let j = 0; j <= 20; j++) {
      const sx = -1 + j / 10;
      const x = sx * r * 0.85 * Math.sqrt(Math.max(0, 1 - (k / 3) ** 2));
      const y = -r * 0.6 + (k / 3) * r * 0.6 + Math.sin(sx * 9 + k) * r * 0.06;
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function tubes(ctx: CanvasRenderingContext2D, size: number, col: string, seed: number): void {
  for (let k = 0; k < 4; k++) {
    const h = size * (0.45 + 0.5 * hash2(seed, k, 31));
    const x = (k - 1.5) * size * 0.16;
    const w = size * 0.08;
    ctx.save();
    ctx.rotate((k - 1.5) * 0.08);
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    g.addColorStop(0, `rgba(${mix(col, '0,0,0', 0.25)}, 0.97)`);
    g.addColorStop(0.4, `rgba(${mix(col, '255,255,255', 0.2)}, 0.97)`);
    g.addColorStop(1, `rgba(${mix(col, '0,0,0', 0.35)}, 0.97)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - w, -h, w * 2, h);
    ctx.fillStyle = `rgba(${mix(col, '0,0,0', 0.55)}, 0.95)`;
    ctx.beginPath();
    ctx.ellipse(x, -h, w, w * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function anemone(ctx: CanvasRenderingContext2D, o: OceanFrame, size: number, col: string, seed: number): void {
  ctx.strokeStyle = `rgba(${col}, 0.92)`;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, size * 0.08);
  ctx.beginPath();
  for (let k = 0; k < 11; k++) {
    const a = -Math.PI / 2 + (k / 10 - 0.5) * 1.9;
    const sway = Math.sin(o.time * 1.3 + seed + k * 0.7) * size * 0.16;
    ctx.moveTo(0, -size * 0.2);
    ctx.quadraticCurveTo(Math.cos(a) * size * 0.5 + sway, -size * 0.2 + Math.sin(a) * size * 0.5, Math.cos(a) * size + sway * 1.5, -size * 0.2 + Math.sin(a) * size);
  }
  ctx.stroke();
  ctx.fillStyle = `rgba(${mix(col, '0,0,0', 0.3)}, 0.95)`;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.1, size * 0.26, size * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
}

// --- Drifting life ---------------------------------------------------------------------------

/** Jellyfish drifting and pulsing in the mid-water; harmless scenery that softly glows and is nudged by swimmers. */
export function drawJellyfish(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  const cell = 650 * u;
  ctx.save();
  for (let i = Math.floor(v.x0 / cell) - 1; i <= Math.ceil(v.x1 / cell) + 1; i++) {
    if (hash2(i, 31, 1) < 0.5) continue;
    const r = (16 + 20 * hash2(i, 31, 4)) * u;
    const baseX = (i + 0.2 + 0.6 * hash2(i, 31, 2)) * cell + Math.sin(o.time * 0.12 + i) * 90 * u;
    const y = (350 + (o.depth / u - 1400) * hash2(i, 31, 3)) * u + Math.sin(o.time * 0.35 + i * 2) * 70 * u;
    if (baseX < v.x0 - r * 6 || baseX > v.x1 + r * 6 || y < v.y0 - r * 8 || y > v.y1 + r * 3) continue;
    const x = baseX + o.sway(100000 + i, baseX, y - r, y + r * 3);
    const col = ['255,150,210', '170,160,255', '140,220,255'][Math.floor(hash2(i, 31, 5) * 3)] ?? '255,150,210';
    const pulse = Math.sin(o.time * 2.2 + i * 1.7);
    const bw = r * (1 + 0.12 * pulse);
    const bh = r * (0.8 - 0.1 * pulse);
    ctx.globalCompositeOperation = 'lighter';
    drawGlow(ctx, x, y, r * 3.2, col, 0.4);
    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = `rgba(${col}, 0.45)`;
    ctx.lineWidth = 1.4 * u;
    ctx.beginPath();
    for (let k = 0; k < 6; k++) {
      const tx = x + (k - 2.5) * bw * 0.3;
      const len = r * (2.5 + 1.5 * hash2(i, k, 6));
      ctx.moveTo(tx, y + bh * 0.2);
      for (let j = 1; j <= 6; j++) {
        const f = j / 6;
        // The tentacles lag behind when the bell is pushed.
        ctx.lineTo(tx + Math.sin(o.time * 2 + k + f * 4) * 7 * u * f - (x - baseX) * 0.6 * f, y + bh * 0.2 + len * f);
      }
    }
    ctx.stroke();
    const bg = ctx.createRadialGradient(x, y - bh * 0.4, 0, x, y, bw);
    bg.addColorStop(0, 'rgba(255, 255, 255, 0.6)');
    bg.addColorStop(1, `rgba(${col}, 0.45)`);
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.ellipse(x, y, bw, bh, 0, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(x, y + bh * 0.35, x - bw, y);
    ctx.fill();
  }
  ctx.restore();
}

/** Distant shoals: balls of tiny dark fish swirling far away (parallax), so the open water is never empty. */
export function drawShoals(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  if (o.quality < 0.55) return;
  const v = o.view;
  const u = o.u;
  const p = 0.5;
  const shift = o.camX * (1 - p);
  const cell = 1100 * u;
  ctx.strokeStyle = 'rgba(12, 40, 64, 0.5)';
  ctx.lineWidth = 2.2 * u;
  ctx.lineCap = 'round';
  for (let i = Math.floor((v.x0 - shift) / cell) - 1; i <= Math.ceil((v.x1 - shift) / cell) + 1; i++) {
    if (hash2(i, 41, 1) < 0.45) continue;
    const cx = (i + 0.5) * cell + shift + Math.sin(o.time * 0.08 + i) * 200 * u;
    const cy = (300 + (o.depth / u - 1200) * hash2(i, 41, 2)) * u + Math.sin(o.time * 0.15 + i * 3) * 80 * u;
    const r = (90 + 90 * hash2(i, 41, 3)) * u;
    if (cx < v.x0 - r * 2 || cx > v.x1 + r * 2 || cy < v.y0 - r * 2 || cy > v.y1 + r * 2) continue;
    const spin = (hash2(i, 41, 4) < 0.5 ? -1 : 1) * 0.5;
    ctx.beginPath();
    for (let k = 0; k < 45; k++) {
      const a = hash2(i, k, 5) * Math.PI * 2 + o.time * spin * (0.6 + 0.8 * hash2(i, k, 6));
      const rr = r * Math.sqrt(hash2(i, k, 7));
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr * 0.6;
      const dx = -Math.sin(a) * spin * 7 * u;
      const dy = Math.cos(a) * spin * 4 * u;
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(x + dx, y + dy);
    }
    ctx.stroke();
  }
}

/** Marine snow: tiny pale specks slowly sinking, in up to three depths of parallax. */
export function drawSnow(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  const layers: [number, number, number, number, number][] = [
    [1, 190, 2.4, 0.35, 3],
    [0.8, 150, 1.8, 0.3, 2],
    [0.55, 120, 1.2, 0.25, 1],
  ];
  const count = o.quality > 0.8 ? 3 : o.quality > 0.5 ? 2 : 1;
  for (const [p, cellU, size, alpha, k] of layers.slice(0, count)) {
    const cell = cellU * u;
    const shift = o.camX * (1 - p);
    const fall = (o.time * 14 * u * p) % cell;
    const i0 = Math.floor((v.x0 - shift) / cell) - 1;
    const i1 = Math.ceil((v.x1 - shift) / cell) + 1;
    const j0 = Math.floor((Math.max(v.y0, 0) - fall) / cell) - 1;
    const j1 = Math.ceil((v.y1 - fall) / cell) + 1;
    ctx.fillStyle = `rgba(215, 235, 240, ${alpha})`;
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        if (hash2(i, j, k) < 0.55) continue;
        const x = (i + hash2(i, j, k + 10)) * cell + shift + Math.sin(o.time * 0.5 + i + j) * 6 * u;
        const y = (j + hash2(i, j, k + 20)) * cell + fall;
        if (y < 40 * u) continue;
        const s = size * u * (0.6 + 0.8 * hash2(i, j, k + 30));
        ctx.fillRect(x, y, s, s);
      }
    }
  }
}

/** Darkened corners, so the eye goes to the middle of the screen. Screen space. */
export function drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number, depthDark: number): void {
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.45, w / 2, h / 2, Math.hypot(w, h) * 0.6);
  g.addColorStop(0, 'rgba(0, 8, 20, 0)');
  g.addColorStop(1, `rgba(0, 8, 20, ${0.25 + 0.25 * depthDark})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}
