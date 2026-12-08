/**
 * The stage covers on the title screen (owner 2026-12-07: simplified cyanotype prints, painted in code in
 * CyanCovers.ts; the earlier print sheet is kept in Documents/design/covers/). Until a cover is painted,
 * `drawCover` returns false and the title falls back to the drawn stage art.
 *
 * Pointed at, a cover shows a "funky" depth of field (owner 2026-12-07; the look is a proposal): a tilted
 * focal plane through the rust ink, blur growing away from it with a slight colour split at the far ends,
 * and the rust itself always sharp.
 */
import { CYAN_H, CYAN_W, paintCyanCover, type CyanPrint } from './CyanCovers.js';

type Cut = { colour: HTMLCanvasElement; plain: HTMLCanvasElement; grey: HTMLCanvasElement; w: number; h: number; focus: number };

const cuts: (Cut | null)[] = [];
/** Covers are made one a frame, so the title never stalls: set while a cover was painted in this frame's task. */
let paintedThisFrame = false;

/** Depth of field (proposals): blur near and far, in cover pixels; the sharp band's half-width and tilt. */
export const DOF = { near: 1.6, far: 5, band: 0.1, soft: 0.3, tilt: 0.22, split: 3 };

function layer(src: CanvasImageSource, filter: string): { c: HTMLCanvasElement; x: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = CYAN_W;
  c.height = CYAN_H;
  const x = c.getContext('2d')!; // on the GPU: blur filters are slow on a willReadFrequently canvas
  x.filter = filter;
  x.drawImage(src, 0, 0);
  x.filter = 'none';
  return { c, x };
}

/** Keeps only a band of the layer around the tilted focal line (half-width `half`, feathered by `soft`). */
function band(x: CanvasRenderingContext2D, fx: number, fy: number, tilt: number, half: number, soft: number): void {
  const nx = Math.sin(tilt) * CYAN_H;
  const ny = Math.cos(tilt) * CYAN_H;
  const g = x.createLinearGradient(fx - nx, fy - ny, fx + nx, fy + ny);
  const clamp = (t: number): number => Math.max(0, Math.min(1, t));
  g.addColorStop(clamp(0.5 - half - soft), 'rgba(0,0,0,0)');
  g.addColorStop(clamp(0.5 - half), 'rgba(0,0,0,1)');
  g.addColorStop(clamp(0.5 + half), 'rgba(0,0,0,1)');
  g.addColorStop(clamp(0.5 + half + soft), 'rgba(0,0,0,0)');
  x.globalCompositeOperation = 'destination-in';
  x.fillStyle = g;
  x.fillRect(0, 0, CYAN_W, CYAN_H);
  x.globalCompositeOperation = 'source-over';
}

function focused(p: CyanPrint, i: number): HTMLCanvasElement {
  const fx = p.focusX * CYAN_W;
  const fy = p.focusY * CYAN_H;
  const tilt = (i % 2 ? -1 : 1) * DOF.tilt;
  // Far: the most blur, its red and blue drawn slightly apart.
  const far = layer(p.print, `blur(${DOF.far}px)`);
  const img = far.x.getImageData(0, 0, CYAN_W, CYAN_H);
  const d = img.data;
  const src = new Uint8ClampedArray(d);
  const k = DOF.split;
  for (let y = 0; y < CYAN_H; y++) {
    for (let xx = 0; xx < CYAN_W; xx++) {
      const q = (y * CYAN_W + xx) * 4;
      d[q] = src[(y * CYAN_W + Math.min(CYAN_W - 1, xx + k)) * 4]!;
      d[q + 2] = src[(y * CYAN_W + Math.max(0, xx - k)) * 4 + 2]!;
    }
  }
  far.x.putImageData(img, 0, 0);
  // Near: a little blur, in a wide band; sharp in a narrow one.
  const near = layer(p.print, `blur(${DOF.near}px)`);
  band(near.x, fx, fy, tilt, DOF.band + DOF.soft * 0.6, DOF.soft);
  const sharp = layer(p.print, 'none');
  band(sharp.x, fx, fy, tilt, DOF.band, DOF.soft * 0.5);
  // The rust always sharp (owner 2026-12-07: no blur over the red objects), with a soft edge.
  const red = layer(p.accent, 'blur(2px)');
  for (let n = 0; n < 2; n++) red.x.drawImage(red.c, 0, 0);
  red.x.globalCompositeOperation = 'source-in';
  red.x.drawImage(p.print, 0, 0);
  far.x.drawImage(near.c, 0, 0);
  far.x.drawImage(sharp.c, 0, 0);
  far.x.drawImage(red.c, 0, 0);
  return far.c;
}

/** Each cover made once, focused and in grey (a filter every frame would cost more). */
function cut(i: number): Cut | null {
  if (cuts[i] !== undefined) return cuts[i]!;
  // (The old guard used the clock, which moved on while a cover painted, so all six were painted in the first frame.)
  if (paintedThisFrame) return null;
  paintedThisFrame = true;
  queueMicrotask(() => (paintedThisFrame = false));
  const p = paintCyanCover(i);
  cuts[i] = { colour: focused(p, i), plain: p.print, grey: layer(p.print, 'grayscale(1) brightness(0.75) contrast(1.1)').c, w: CYAN_W, h: CYAN_H, focus: 0.5 };
  return cuts[i]!;
}

/**
 * Draws stage i's cover filling the box (cropped, never stretched): grey, then in plain colour by `lit`
 * (a playable stage at rest), then focused (the depth of field) by `wake` (pointed at). `view` is the visible column, so the crop keeps the focal point inside it. `fillW` is the
 * widest the column ever gets: the scale is fixed by it and the height, so opening a column reveals more of
 * its cover instead of zooming in (owner 2026-12-07).
 */
export function drawCover(ctx: CanvasRenderingContext2D, i: number, box: { x: number; y: number; w: number; h: number }, view: { x: number; w: number }, wake: number, fillW = box.w, lit = 0): boolean {
  const c = cut(i);
  if (!c) return false;
  const s = Math.max(fillW / c.w, box.h / c.h);
  const w = c.w * s;
  const h = c.h * s;
  // Put the focal point at the middle of the visible column, without leaving a gap at either side of the box.
  const want = view.x + view.w / 2 - c.focus * w;
  const x = Math.min(box.x, Math.max(box.x + box.w - w, want));
  const y = box.y + (box.h - h) / 2;
  ctx.save();
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(c.grey, x, y, w, h);
  if (lit > 0.005) {
    ctx.globalAlpha = Math.min(1, lit);
    ctx.drawImage(c.plain, x, y, w, h);
  }
  if (wake > 0.005) {
    ctx.globalAlpha = Math.min(1, wake);
    ctx.drawImage(c.colour, x, y, w, h);
  }
  ctx.restore();
  return true;
}
