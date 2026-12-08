/**
 * ALONE's texture: the hand-drawn grain stays, very faint, just enough that the white is not a screen white
 * (ORIGIN_ROADMAP.md section 8; the wobbly ink, handwriting and shapes went with the grid, owner 2026-12-07).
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
