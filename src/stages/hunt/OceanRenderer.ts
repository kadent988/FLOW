/**
 * Drawing of HUNT's ocean, seen from the side: sky and clouds, a moving wavy surface, water that
 * darkens with depth, light shafts and rippling light near the surface, drifting marine snow,
 * jellyfish and distant rays, and a seabed of rising and falling sand with caustic light, rocks,
 * starfish, coral and kelp.
 *
 * Expression only: nothing here changes how anything moves. Everything is either animated from
 * the time or placed from a hash of its position, so the world looks the same when you return.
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
  /** Camera centre x (for parallax). */
  camX: number;
  view: View;
  /** 0 to 1: extra light from above (the fish has reached the top step). */
  bright: number;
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

/** Height of the water surface at x (pixels; 0 is calm sea level, negative is a crest). */
export function surfaceAt(x: number, time: number, u: number): number {
  return u * (-16 * Math.sin(x / (260 * u) - 0.9 * time) - 8 * Math.sin(x / (110 * u) + 1.4 * time + 1) - 3 * Math.sin(x / (45 * u) - 2.3 * time + 2));
}

/** Highest a wave can reach (pixels above sea level). */
export function maxWave(u: number): number {
  return 27 * u;
}

/** The seabed line with small ripples on top of the big shape. */
export function sandAt(o: OceanFrame, x: number): number {
  return o.floorAt(x) - (6 * Math.sin(x / (61 * o.u) + 2) + 4 * Math.sin(x / (23 * o.u))) * o.u;
}

// --- Sky -------------------------------------------------------------------------------------

export function drawSky(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const top = maxWave(o.u);
  if (v.y0 >= top) return;
  const g = ctx.createLinearGradient(0, v.y0, 0, top);
  g.addColorStop(0, 'rgb(96, 160, 215)');
  g.addColorStop(0.75, 'rgb(190, 225, 242)');
  g.addColorStop(1, 'rgb(235, 245, 248)');
  ctx.fillStyle = g;
  ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, top - v.y0);

  // The sun, larger and brighter once the fish has reached the top step.
  const sx = o.camX + (v.x1 - v.x0) * 0.25;
  const sy = Math.min(-90 * o.u, v.y0 + (v.y1 - v.y0) * 0.12);
  const r = (170 + 110 * o.bright) * o.u;
  const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
  sg.addColorStop(0, `rgba(255, 252, 230, ${0.75 + 0.2 * o.bright})`);
  sg.addColorStop(0.2, `rgba(255, 240, 205, ${0.35 + 0.2 * o.bright})`);
  sg.addColorStop(1, 'rgba(255, 240, 200, 0)');
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();

  // Soft clouds drifting by (slower than the camera, so they feel far away).
  const p = 0.3;
  const shift = o.camX * (1 - p) + o.time * 8 * o.u;
  const cell = 700 * o.u;
  for (let i = Math.floor((v.x0 - shift) / cell) - 1; i <= Math.ceil((v.x1 - shift) / cell) + 1; i++) {
    if (hash2(i, 11, 1) < 0.4) continue;
    const cx = (i + hash2(i, 11, 2)) * cell + shift;
    const cy = -(160 + 260 * hash2(i, 11, 3)) * o.u;
    if (cy < v.y0 - 100 * o.u) continue;
    const w = (120 + 160 * hash2(i, 11, 4)) * o.u;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (let k = 0; k < 5; k++) {
      const bx = cx + (k - 2) * w * 0.28;
      const by = cy - Math.sin((k / 4) * Math.PI) * w * 0.16;
      ctx.beginPath();
      ctx.ellipse(bx, by, w * (0.22 + 0.08 * hash2(i, k, 5)), w * (0.12 + 0.05 * hash2(i, k, 6)), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// --- Water -----------------------------------------------------------------------------------

function wavePath(ctx: CanvasRenderingContext2D, o: OceanFrame, x0: number, x1: number, step: number): void {
  const start = Math.floor(x0 / step) * step - step;
  ctx.moveTo(start, surfaceAt(start, o.time, o.u));
  for (let x = start + step; x <= x1 + step; x += step) ctx.lineTo(x, surfaceAt(x, o.time, o.u));
}

/** The body of water below the waves, darkening with depth, with light from above. */
export function drawWater(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  const bottom = Math.min(o.depth + 600 * u, v.y1 + 10);
  if (bottom <= v.y0) return;
  const g = ctx.createLinearGradient(0, 0, 0, o.depth);
  g.addColorStop(0, 'rgb(52, 150, 178)');
  g.addColorStop(0.12, 'rgb(30, 112, 150)');
  g.addColorStop(0.35, 'rgb(14, 70, 112)');
  g.addColorStop(0.7, 'rgb(7, 38, 72)');
  g.addColorStop(1, 'rgb(3, 16, 36)');
  ctx.fillStyle = g;
  ctx.beginPath();
  wavePath(ctx, o, v.x0, v.x1, 16 * u);
  ctx.lineTo(v.x1 + 16 * u, bottom);
  ctx.lineTo(v.x0 - 32 * u, bottom);
  ctx.closePath();
  ctx.fill();

  if (v.y0 > o.depth * 0.8) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Light shafts slanting down from the surface, gently swaying; brighter at the top step.
  const strength = 0.09 + 0.06 * o.bright;
  const cell = 200 * u;
  const reach = o.depth * 0.95;
  const i0 = Math.floor((v.x0 - reach * 0.4) / cell) - 1;
  const i1 = Math.ceil(v.x1 / cell) + 1;
  for (let i = i0; i <= i1; i++) {
    if (hash2(i, 3, 41) < 0.4) continue;
    const x = (i + hash2(i, 3, 42)) * cell + Math.sin(o.time * 0.22 + i) * 40 * u;
    const w = (40 + 110 * hash2(i, 3, 43)) * u * (0.8 + 0.2 * Math.sin(o.time * 0.5 + i * 3));
    const len = reach * (0.45 + 0.55 * hash2(i, 3, 44));
    const slant = len * 0.3;
    const a = strength * (0.55 + 0.45 * Math.sin(o.time * 0.45 + i * 2.3));
    const lg = ctx.createLinearGradient(0, 0, 0, len);
    lg.addColorStop(0, `rgba(170, 230, 255, ${a})`);
    lg.addColorStop(0.5, `rgba(130, 205, 245, ${a * 0.7})`);
    lg.addColorStop(0.8, `rgba(110, 190, 235, ${a * 0.35})`);
    lg.addColorStop(1, 'rgba(120, 200, 240, 0)');
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.moveTo(x, surfaceAt(x, o.time, u));
    ctx.lineTo(x + w, surfaceAt(x + w, o.time, u));
    ctx.lineTo(x + w * 2.4 + slant, len);
    ctx.lineTo(x + slant - w * 0.4, len);
    ctx.closePath();
    ctx.fill();
  }

  // Rippling light just under the surface (sunlight focused by the waves).
  if (v.y0 < 500 * u) {
    const step = 18 * u;
    for (let k = 0; k < 9; k++) {
      const depthK = (26 + k * 46) * u;
      const a = 0.08 * (1 - k / 9) * (1 + 0.6 * o.bright);
      ctx.strokeStyle = `rgba(200, 245, 255, ${a})`;
      ctx.lineWidth = (2.2 - k * 0.15) * u;
      // Broken lines, drifting, so they read as shifting light rather than stripes.
      ctx.setLineDash([(50 + 30 * hash2(k, 0, 9)) * u, (35 + 40 * hash2(k, 1, 9)) * u]);
      ctx.lineDashOffset = o.time * (20 + 10 * k) * u * (k % 2 === 0 ? 1 : -1);
      ctx.beginPath();
      const start = Math.floor(v.x0 / step) * step - step;
      for (let x = start; x <= v.x1 + step; x += step) {
        const y = depthK + surfaceAt(x, o.time, u) * 0.6 + Math.sin(x / (38 * u) + o.time * 1.7 + k * 1.3) * 7 * u + Math.sin(x / (17 * u) - o.time * 2.3 + k) * 3 * u;
        if (x === start) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  ctx.restore();

  // A pale band under the surface: the underside of the waves reflecting the light.
  const band = 70 * u;
  const bg = ctx.createLinearGradient(0, -maxWave(u), 0, band);
  bg.addColorStop(0, 'rgba(225, 250, 255, 0.45)');
  bg.addColorStop(1, 'rgba(225, 250, 255, 0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  wavePath(ctx, o, v.x0, v.x1, 16 * u);
  ctx.lineTo(v.x1 + 16 * u, band);
  ctx.lineTo(v.x0 - 32 * u, band);
  ctx.closePath();
  ctx.fill();
}

/** The waterline: a bright edge with foam and glints of sunlight on the crests. */
export function drawSurfaceLine(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  if (v.y0 > 80 * u || v.y1 < -80 * u) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(240, 253, 255, 0.9)';
  ctx.lineWidth = 2.5 * u;
  ctx.beginPath();
  wavePath(ctx, o, v.x0, v.x1, 10 * u);
  ctx.stroke();
  // Foam where the surface is high (crests), and sparkles.
  const step = 9 * u;
  for (let x = Math.floor(v.x0 / step) * step; x <= v.x1; x += step) {
    const y = surfaceAt(x, o.time, u);
    const crest = -y / maxWave(u); // 1 at the very top of a wave
    if (crest > 0.55) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.55 * (crest - 0.55) / 0.45})`;
      ctx.beginPath();
      ctx.ellipse(x, y + 1.5 * u, 6 * u, 2.2 * u, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    const i = Math.round(x / step);
    const twinkle = Math.sin(o.time * 6 + hash2(i, 0, 7) * 40);
    if (crest > 0.3 && twinkle > 0.93) {
      ctx.fillStyle = 'rgba(255, 255, 240, 0.95)';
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
  // Rays gliding through the mid-water far away.
  {
    const p = 0.35;
    const shift = o.camX * (1 - p);
    const cell = 2600 * u;
    for (let i = Math.floor((v.x0 - shift) / cell) - 1; i <= Math.ceil((v.x1 - shift) / cell) + 1; i++) {
      if (hash2(i, 21, 1) < 0.45) continue;
      const dir = hash2(i, 21, 2) < 0.5 ? -1 : 1;
      const travel = ((o.time * 22 * u + hash2(i, 21, 3) * cell) % cell) * dir;
      const x = i * cell + shift + (dir > 0 ? travel : cell + travel);
      const y = o.depth * (0.3 + 0.35 * hash2(i, 21, 4)) + Math.sin(o.time * 0.3 + i) * 40 * u;
      if (y < v.y0 - 200 * u || y > v.y1 + 200 * u) continue;
      const span = (140 + 120 * hash2(i, 21, 5)) * u;
      const flap = Math.sin(o.time * 1.2 + i) * 0.25;
      ctx.fillStyle = 'rgba(10, 45, 75, 0.45)';
      ctx.beginPath();
      ctx.moveTo(x + dir * span * 0.45, y);
      ctx.quadraticCurveTo(x, y - span * (0.35 + flap), x - dir * span * 0.3, y - span * (0.05 + flap * 0.6));
      ctx.quadraticCurveTo(x - dir * span * 0.15, y, x - dir * span * 0.3, y + span * (0.05 - flap * 0.6));
      ctx.quadraticCurveTo(x, y + span * (0.35 - flap), x + dir * span * 0.45, y);
      ctx.fill();
      ctx.strokeStyle = 'rgba(10, 45, 75, 0.4)';
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.moveTo(x - dir * span * 0.25, y);
      ctx.lineTo(x - dir * span * 0.8, y + Math.sin(o.time * 2 + i) * 6 * u);
      ctx.stroke();
    }
  }
  if (v.y1 < o.depth - 1100 * u) return;
  // Two layers of distant ridges: the further one is bluer.
  for (const [p, col, lift] of [
    [0.35, 'rgba(10, 52, 82, 0.9)', 420],
    [0.6, 'rgba(7, 38, 62, 0.95)', 220],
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

// --- Seabed ----------------------------------------------------------------------------------

export function drawSeabed(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  const minFloor = o.depth - 800 * u;
  if (v.y1 < minFloor) return;
  const step = 16 * u;
  const start = Math.floor(v.x0 / step) * step - step;
  const sand = (): void => {
    ctx.beginPath();
    ctx.moveTo(start, v.y1 + 10);
    for (let x = start; x <= v.x1 + step; x += step) ctx.lineTo(x, sandAt(o, x));
    ctx.lineTo(v.x1 + step, v.y1 + 10);
    ctx.closePath();
  };
  const g = ctx.createLinearGradient(0, minFloor, 0, o.depth + 300 * u);
  g.addColorStop(0, 'rgb(150, 136, 98)');
  g.addColorStop(0.5, 'rgb(104, 94, 70)');
  g.addColorStop(1, 'rgb(40, 36, 30)');
  ctx.fillStyle = g;
  sand();
  ctx.fill();

  ctx.save();
  sand();
  ctx.clip();
  // Depth shading: sand far below is dimmer and bluer.
  const shade = ctx.createLinearGradient(0, minFloor, 0, o.depth);
  shade.addColorStop(0, 'rgba(10, 40, 70, 0.15)');
  shade.addColorStop(1, 'rgba(5, 20, 40, 0.5)');
  ctx.fillStyle = shade;
  ctx.fillRect(v.x0, minFloor, v.x1 - v.x0, v.y1 - minFloor + 10);
  // Caustics: moving nets of light on the sand.
  ctx.globalCompositeOperation = 'lighter';
  const cstep = 10 * u;
  for (let k = 0; k < 6; k++) {
    ctx.strokeStyle = `rgba(160, 230, 220, ${0.09 - k * 0.012})`;
    ctx.lineWidth = (2 - k * 0.2) * u;
    ctx.beginPath();
    const cs = Math.floor(v.x0 / cstep) * cstep - cstep;
    for (let x = cs; x <= v.x1 + cstep; x += cstep) {
      const y = sandAt(o, x) + (6 + k * 15) * u + Math.sin(x / (34 * u) + o.time * 1.4 + k * 1.7) * 6 * u + Math.sin(x / (13 * u) - o.time * 2.1 + k) * 2.5 * u;
      if (x === cs) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Rocks, shells and starfish.
  const cell = 90 * u;
  for (let i = Math.floor(v.x0 / cell) - 1; i <= Math.ceil(v.x1 / cell) + 1; i++) {
    const r = hash2(i, 5, 61);
    const x = (i + hash2(i, 5, 62)) * cell;
    const y = sandAt(o, x);
    if (r < 0.25) {
      const s = (12 + 26 * hash2(i, 5, 63)) * u;
      const rg = ctx.createLinearGradient(0, y - s, 0, y + s * 0.3);
      rg.addColorStop(0, 'rgb(98, 100, 98)');
      rg.addColorStop(1, 'rgb(45, 46, 48)');
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.ellipse(x, y, s, s * 0.65, 0, Math.PI, Math.PI * 2);
      ctx.lineTo(x + s, y + s * 0.3);
      ctx.lineTo(x - s, y + s * 0.3);
      ctx.closePath();
      ctx.fill();
      // A little seaweed on top.
      ctx.strokeStyle = 'rgba(60, 120, 70, 0.8)';
      ctx.lineWidth = 2 * u;
      for (let k = 0; k < 3; k++) {
        const bx = x + (k - 1) * s * 0.4;
        const sway = Math.sin(o.time * 1.5 + i + k) * 5 * u;
        ctx.beginPath();
        ctx.moveTo(bx, y - s * 0.55);
        ctx.quadraticCurveTo(bx + sway * 0.5, y - s * 0.55 - 12 * u, bx + sway, y - s * 0.55 - 22 * u);
        ctx.stroke();
      }
    } else if (r < 0.32) {
      // Starfish.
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
    } else if (r < 0.42) {
      // Shell.
      const s = (5 + 4 * hash2(i, 5, 66)) * u;
      ctx.fillStyle = 'rgba(235, 220, 200, 0.9)';
      ctx.beginPath();
      ctx.ellipse(x, y - s * 0.2, s, s * 0.6, 0, Math.PI, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** Kelp stalks rising from the seabed, swaying. `parallax` < 1 draws a distant, dimmer layer standing on a ridge `lift` units up. */
export function drawKelp(ctx: CanvasRenderingContext2D, o: OceanFrame, parallax: number, alpha: number, lift = 0): void {
  const v = o.view;
  const u = o.u;
  const shift = o.camX * (1 - parallax);
  const far = parallax < 1;
  const cell = (far ? 130 : 100) * u;
  const i0 = Math.floor((v.x0 - shift) / cell) - 1;
  const i1 = Math.ceil((v.x1 - shift) / cell) + 1;
  const k = far ? 71 : 72;
  for (let i = i0; i <= i1; i++) {
    const chance = hash2(i, 1, k);
    if (chance < (far ? 0.5 : 0.62)) continue;
    const baseX = (i + hash2(i, 1, k + 1)) * cell + shift;
    const height = (500 + 900 * hash2(i, 1, k + 2)) * u;
    let baseY: number;
    if (far) {
      const wx = (baseX - shift) / parallax;
      baseY = o.floorAt(wx * 0.8 + 5000 * u * parallax) - lift * u * (0.6 + 0.4 * Math.sin(wx / (900 * u))) + 10 * u;
    } else baseY = sandAt(o, baseX) + 4 * u;
    if (baseY - height > v.y1 || baseY < v.y0) continue;
    const segs = 14;
    const seed = hash2(i, 1, k + 3) * 6.28;
    const pts: { x: number; y: number }[] = [];
    for (let j = 0; j <= segs; j++) {
      const f = j / segs;
      const sway = Math.sin(o.time * 0.6 + seed + f * 2.4) * 46 * u * f * f + Math.sin(o.time * 1.6 + seed + f * 5) * 6 * u * f;
      pts.push({ x: baseX + sway, y: baseY - height * f });
    }
    const col = far ? '12,52,58' : mix('34,110,62', '86,140,52', hash2(i, 1, k + 4));
    const light = far ? col : mix(col, '170,220,120', 0.35);
    ctx.strokeStyle = `rgba(${col}, ${alpha})`;
    ctx.lineWidth = (far ? 5 : 7) * u;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    pts.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.stroke();
    if (!far) {
      // A lighter line down one side, as if lit from above.
      ctx.strokeStyle = `rgba(${light}, ${alpha * 0.6})`;
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      pts.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x - 2 * u, p.y) : ctx.lineTo(p.x - 2 * u, p.y)));
      ctx.stroke();
    }
    // Long leaves, alternating sides, trailing with the current.
    for (let j = 2; j < segs; j += 1) {
      const p = pts[j] as { x: number; y: number };
      const side = j % 2 === 0 ? 1 : -1;
      const lean = Math.sin(o.time * 0.8 + seed + j * 0.6) * 0.35;
      const len = (far ? 14 : 22) * u;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(side * (1.0 + lean));
      ctx.fillStyle = `rgba(${j % 3 === 0 ? light : col}, ${alpha * 0.85})`;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.35, -len * 0.5, 0, -len);
      ctx.quadraticCurveTo(-len * 0.35, -len * 0.5, 0, 0);
      ctx.fill();
      ctx.restore();
    }
    // Gas bladders near the top.
    if (!far) {
      const top = pts[segs - 1] as { x: number; y: number };
      ctx.fillStyle = `rgba(${light}, ${alpha * 0.8})`;
      ctx.beginPath();
      ctx.arc(top.x, top.y, 4 * u, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// --- Coral -----------------------------------------------------------------------------------

const CORAL = ['236,108,140', '246,150,80', '176,110,215', '236,204,96', '110,205,190', '240,90,90'];

/** Coral on the seabed: branching coral, sea fans, round brain coral, tube sponges and anemones. Bunched into reefs. */
export function drawCoral(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  if (v.y1 < o.depth - 1000 * u) return;
  const cell = 70 * u;
  for (let i = Math.floor(v.x0 / cell) - 2; i <= Math.ceil(v.x1 / cell) + 2; i++) {
    // Reefs: coral is common in some stretches and rare in others.
    const reef = Math.sin(i * 0.13) * 0.5 + 0.5;
    if (hash2(i, 2, 81) > 0.25 + 0.6 * reef) continue;
    const x = (i + hash2(i, 2, 82)) * cell;
    const y = sandAt(o, x) + 3 * u;
    if (y < v.y0 - 200 * u) continue;
    const col = CORAL[Math.floor(hash2(i, 2, 83) * CORAL.length)] ?? '236,108,140';
    const size = (36 + 70 * hash2(i, 2, 84)) * u;
    const kind = Math.floor(hash2(i, 2, 85) * 5);
    ctx.save();
    ctx.translate(x, y);
    if (kind === 0) branchCoral(ctx, o, size, col, i);
    else if (kind === 1) fanCoral(ctx, o, size, col, i);
    else if (kind === 2) brainCoral(ctx, size * 0.45, col);
    else if (kind === 3) tubes(ctx, o, size, col, i);
    else anemone(ctx, o, size * 0.6, col, i);
    ctx.restore();
  }
}

function branchCoral(ctx: CanvasRenderingContext2D, o: OceanFrame, size: number, col: string, seed: number): void {
  ctx.strokeStyle = `rgba(${col}, 0.95)`;
  ctx.lineCap = 'round';
  const tip = mix(col, '255,255,255', 0.35);
  const branch = (len: number, angle: number, depth: number, k: number): void => {
    ctx.lineWidth = Math.max(1, len * 0.18);
    const sway = Math.sin(o.time * 0.8 + seed + k) * 0.04;
    ctx.rotate(angle + sway);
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
      ctx.fillStyle = `rgba(${tip}, 0.95)`;
      ctx.beginPath();
      ctx.arc(0, 0, len * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  branch(size * 0.38, 0, 3, 1);
}

function fanCoral(ctx: CanvasRenderingContext2D, o: OceanFrame, size: number, col: string, seed: number): void {
  ctx.rotate(Math.sin(o.time * 0.6 + seed) * 0.06);
  const r = size * 0.55;
  const g = ctx.createRadialGradient(0, -r * 0.2, 0, 0, -r * 0.5, r);
  g.addColorStop(0, `rgba(${col}, 0.25)`);
  g.addColorStop(1, `rgba(${col}, 0.6)`);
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
}

function brainCoral(ctx: CanvasRenderingContext2D, r: number, col: string): void {
  const g = ctx.createRadialGradient(-r * 0.3, -r, r * 0.1, 0, -r * 0.6, r);
  g.addColorStop(0, `rgba(${mix(col, '255,255,255', 0.3)}, 0.95)`);
  g.addColorStop(1, `rgba(${mix(col, '0,0,0', 0.25)}, 0.95)`);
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

function tubes(ctx: CanvasRenderingContext2D, o: OceanFrame, size: number, col: string, seed: number): void {
  for (let k = 0; k < 4; k++) {
    const h = size * (0.45 + 0.5 * hash2(seed, k, 31));
    const x = (k - 1.5) * size * 0.16;
    const w = size * 0.08;
    const lean = Math.sin(o.time * 0.7 + seed + k) * 0.03;
    ctx.save();
    ctx.rotate(lean + (k - 1.5) * 0.08);
    ctx.fillStyle = `rgba(${mix(col, '0,0,0', 0.15 * (k % 2))}, 0.95)`;
    ctx.fillRect(x - w, -h, w * 2, h);
    ctx.fillStyle = `rgba(${mix(col, '0,0,0', 0.5)}, 0.9)`;
    ctx.beginPath();
    ctx.ellipse(x, -h, w, w * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function anemone(ctx: CanvasRenderingContext2D, o: OceanFrame, size: number, col: string, seed: number): void {
  ctx.strokeStyle = `rgba(${col}, 0.9)`;
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, size * 0.08);
  for (let k = 0; k < 11; k++) {
    const a = -Math.PI / 2 + (k / 10 - 0.5) * 1.9;
    const sway = Math.sin(o.time * 1.3 + seed + k * 0.7) * size * 0.16;
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.2);
    ctx.quadraticCurveTo(Math.cos(a) * size * 0.5 + sway, -size * 0.2 + Math.sin(a) * size * 0.5, Math.cos(a) * size + sway * 1.5, -size * 0.2 + Math.sin(a) * size);
    ctx.stroke();
  }
  ctx.fillStyle = `rgba(${mix(col, '0,0,0', 0.3)}, 0.95)`;
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.1, size * 0.26, size * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();
}

// --- Drifting life ---------------------------------------------------------------------------

/** Jellyfish drifting and pulsing in the mid-water; harmless scenery, softly glowing. */
export function drawJellyfish(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  const cell = 650 * u;
  ctx.save();
  for (let i = Math.floor(v.x0 / cell) - 1; i <= Math.ceil(v.x1 / cell) + 1; i++) {
    if (hash2(i, 31, 1) < 0.5) continue;
    const x = (i + 0.2 + 0.6 * hash2(i, 31, 2)) * cell + Math.sin(o.time * 0.12 + i) * 90 * u;
    const y = (350 + (o.depth / u - 1400) * hash2(i, 31, 3)) * u + Math.sin(o.time * 0.35 + i * 2) * 70 * u;
    const r = (16 + 20 * hash2(i, 31, 4)) * u;
    if (x < v.x0 - r * 6 || x > v.x1 + r * 6 || y < v.y0 - r * 8 || y > v.y1 + r * 3) continue;
    const col = ['255,150,210', '170,160,255', '140,220,255'][Math.floor(hash2(i, 31, 5) * 3)] ?? '255,150,210';
    const pulse = Math.sin(o.time * 2.2 + i * 1.7);
    const bw = r * (1 + 0.12 * pulse);
    const bh = r * (0.8 - 0.1 * pulse);
    // Glow.
    ctx.globalCompositeOperation = 'lighter';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
    g.addColorStop(0, `rgba(${col}, 0.18)`);
    g.addColorStop(1, `rgba(${col}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r * 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    // Tentacles trailing below.
    ctx.strokeStyle = `rgba(${col}, 0.45)`;
    ctx.lineWidth = 1.4 * u;
    for (let k = 0; k < 6; k++) {
      const tx = x + (k - 2.5) * bw * 0.3;
      const len = r * (2.5 + 1.5 * hash2(i, k, 6));
      ctx.beginPath();
      ctx.moveTo(tx, y + bh * 0.2);
      for (let j = 1; j <= 6; j++) {
        const f = j / 6;
        ctx.lineTo(tx + Math.sin(o.time * 2 + k + f * 4) * 7 * u * f, y + bh * 0.2 + len * f);
      }
      ctx.stroke();
    }
    // Bell.
    const bg = ctx.createRadialGradient(x, y - bh * 0.4, 0, x, y, bw);
    bg.addColorStop(0, `rgba(255, 255, 255, 0.55)`);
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
  const v = o.view;
  const u = o.u;
  const p = 0.5;
  const shift = o.camX * (1 - p);
  const cell = 1100 * u;
  for (let i = Math.floor((v.x0 - shift) / cell) - 1; i <= Math.ceil((v.x1 - shift) / cell) + 1; i++) {
    if (hash2(i, 41, 1) < 0.45) continue;
    const cx = (i + 0.5) * cell + shift + Math.sin(o.time * 0.08 + i) * 200 * u;
    const cy = (300 + (o.depth / u - 1200) * hash2(i, 41, 2)) * u + Math.sin(o.time * 0.15 + i * 3) * 80 * u;
    const r = (90 + 90 * hash2(i, 41, 3)) * u;
    if (cx < v.x0 - r * 2 || cx > v.x1 + r * 2 || cy < v.y0 - r * 2 || cy > v.y1 + r * 2) continue;
    const n = 45;
    const spin = (hash2(i, 41, 4) < 0.5 ? -1 : 1) * 0.5;
    ctx.strokeStyle = 'rgba(12, 40, 64, 0.5)';
    ctx.lineWidth = 2.2 * u;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let k = 0; k < n; k++) {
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

/** Marine snow: tiny pale specks slowly sinking, in three depths of parallax. */
export function drawSnow(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
  const v = o.view;
  const u = o.u;
  for (const [p, cellU, size, alpha, k] of [
    [0.55, 120, 1.2, 0.25, 1],
    [0.8, 150, 1.8, 0.3, 2],
    [1, 190, 2.4, 0.35, 3],
  ] as [number, number, number, number, number][]) {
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
        if (y < 30 * u) continue;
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
