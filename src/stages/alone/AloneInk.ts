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
