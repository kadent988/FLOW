/**
 * ALONE's look: very faint grain, so the white is not a screen white, and the flat shapes.
 * (Owner 2026-12-07/08: no wobbly ink, no words or symbols, no grid.)
 */

/** A steady pseudo-random number in 0..1 for (seed, i). */
export function rnd(seed: number, i: number): number {
  const v = Math.sin(seed * 12.9898 + i * 78.233 + 0.517) * 43758.5453;
  return v - Math.floor(v);
}

/** A tile of film grain: mostly paper white, with dark specks and a few clumps. Multiplied over everything. */
export function makeGrain(seed: number, size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const rand = (i: number): number => rnd(seed, i);
  for (let i = 0; i < size * size; i++) {
    const n = rand(i);
    const v = 255 - Math.pow(n, 3.2) * 120 - (n > 0.995 ? 60 : 0);
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v - 3;
    img.data[i * 4 + 2] = v - 8;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = `rgba(90, 78, 66, ${(0.15 + 0.25 * rand(size * size + i)).toFixed(3)})`;
    ctx.beginPath();
    ctx.arc(rand(size * size + 100 + i) * size, rand(size * size + 200 + i) * size, 0.6 + rand(size * size + 300 + i) * 1.1, 0, Math.PI * 2);
    ctx.fill();
  }
  return c;
}

/**
 * The "Background" style's sheet (owner 2026-12-08): cream cyanotype paper, faintly stained, with soft patches
 * of pale blue ink and a fine grain, baked once at a quarter of the screen's size and drawn stretched.
 * Proposal numbers.
 */
export function makeCyanPaper(width: number, height: number, seed = 11): HTMLCanvasElement {
  const w = Math.max(8, Math.round(width / 4));
  const h = Math.max(8, Math.round(height / 4));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  const cell = (x: number, y: number, n: number): number => rnd(seed + n, ((y & 1023) << 10) | (x & 1023));
  const noise = (x: number, y: number, size: number, n: number): number => {
    const fx = x / size;
    const fy = y / size;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    let tx = fx - ix;
    let ty = fy - iy;
    tx = tx * tx * (3 - 2 * tx);
    ty = ty * ty * (3 - 2 * ty);
    const a = cell(ix, iy, n) + (cell(ix + 1, iy, n) - cell(ix, iy, n)) * tx;
    const b = cell(ix, iy + 1, n) + (cell(ix + 1, iy + 1, n) - cell(ix, iy + 1, n)) * tx;
    return a + (b - a) * ty;
  };
  const s = h / 350;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ink = Math.max(0, 0.85 * noise(x, y, 70 * s, 1) + 0.15 * noise(x, y, 18 * s, 2) - 0.5) * 0.3;
      const stain = noise(x, y, 40 * s, 3);
      const g = (rnd(seed + 9, y * w + x) - 0.5) * 6;
      const i = (y * w + x) * 4;
      img.data[i] = 236 - 6 * stain + (24 - 236) * ink + g;
      img.data[i + 1] = 231 - 7 * stain + (58 - 231) * ink + g;
      img.data[i + 2] = 216 - 10 * stain + (118 - 216) * ink + g;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Draws one flat, crisp shape of kind `kind`, radius r, at (x, y) turned by `angle`, in `fill`. */
export function drawShape(ctx: CanvasRenderingContext2D, kind: string, x: number, y: number, r: number, angle: number, fill: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.fillStyle = fill;
  ctx.strokeStyle = fill;
  ctx.beginPath();
  const poly = (n: number, rr: number, inner = 0): void => {
    const pts = inner > 0 ? n * 2 : n;
    for (let i = 0; i < pts; i++) {
      const a = (i / pts) * Math.PI * 2 - Math.PI / 2;
      const d = inner > 0 && i % 2 ? rr * inner : rr;
      if (i === 0) ctx.moveTo(Math.cos(a) * d, Math.sin(a) * d);
      else ctx.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    }
    ctx.closePath();
  };
  switch (kind) {
    case 'square':
      ctx.rect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
      break;
    case 'triangle':
      poly(3, r * 1.1);
      break;
    case 'diamond':
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(r * 0.72, 0);
      ctx.lineTo(0, r * 1.15);
      ctx.lineTo(-r * 0.72, 0);
      ctx.closePath();
      break;
    case 'star':
      poly(5, r * 1.15, 0.45);
      break;
    case 'hexagon':
      poly(6, r);
      break;
    case 'bar':
      ctx.rect(-r * 1.3, -r * 0.32, r * 2.6, r * 0.64);
      break;
    case 'half':
      ctx.arc(0, r * 0.25, r, Math.PI, 0);
      ctx.closePath();
      break;
    case 'ring':
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.lineWidth = Math.max(1, r * 0.32);
      ctx.stroke();
      ctx.restore();
      return;
    default:
      ctx.arc(0, 0, r, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.restore();
}
