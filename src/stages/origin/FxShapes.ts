/** The bigger things made of several GPU shapes: traps and a carrier's armour (the same designs as PaintedOrigin's). */
import { drift, type CellDesign } from '../../core/painting/CellDesign.js';
import { PAINT, mix, type Rgb } from '../../core/painting/Palette.js';
import type { FxBatch } from './FxBatch.js';
import { currentLook } from '../../core/rendering/Style.js';
import { SICK, carrierHealth, carrierRadius, stutter, type CarrierLike } from './PaintedOrigin.js';

const NAVY = PAINT.navy as Rgb;
const PLATE = mix(PAINT.slate as Rgb, PAINT.ink as Rgb, 0.35);
const RIVET = mix(PAINT.slate as Rgb, PAINT.white as Rgb, 0.35);
const ANTIDOTE: Rgb = [190, 238, 214];

/** A still, murky puddle of toxin with a stuttering ripple and slow bubbles. */
export function fxTrap(fx: FxBatch, trap: { id: number; x: number; y: number; radius: number }, time: number): void {
  const { x, y, radius: r, id } = trap;
  const t = time * 0.4 + id * 2.1;
  fx.blob(x, y, r * 1.08, t, NAVY, 0.35);
  fx.blob(x, y, r * 0.97, t + 1, SICK.skin, 0.75);
  fx.blob(x, y, r * 0.76, t * 1.3 + 2, SICK.body, 0.7);
  for (let k = 0; k < 5; k++) {
    const q = drift(id, 300 + k, t * 0.6, 0.2, 0.7);
    fx.blob(x + Math.cos(q.a) * q.d * r * 0.75, y + Math.sin(q.a) * q.d * r * 0.75, r * 0.105, t + k * 1.7, SICK.blotch, 0.85);
  }
  const s = stutter(id, time);
  if (s > 0.05) fx.ring(x, y, r * (0.55 + 0.4 * s), Math.max(1, r * 0.04), 0.3 + 0.5 * (1 - s), SICK.glint, id + 9);
  for (let k = 0; k < 3; k++) {
    const u = time * 0.35 + k / 3 + id * 0.17;
    const q = drift(id, 400 + k, Math.floor(u), 0.1, 0.6);
    fx.disc(x + Math.cos(q.a) * q.d * r, y + Math.sin(q.a) * q.d * r, r * 0.07 * Math.sin((u % 1) * Math.PI), SICK.glint, 0.6);
  }
}

/** The armour plates behind a carrier's body; they break away as its health drops, and it shudders while fed on. */
export function fxCarrierShell(fx: FxBatch, e: CarrierLike, time: number, d: CellDesign): void {
  const r = carrierRadius(e);
  const turn = (time * 0.3 + e.id * 1.7) * 0.15 + (e.attackers > 0 ? 0.035 * Math.sin(time * 28) : 0);
  const plates = 10;
  const left = Math.ceil(plates * carrierHealth(e));
  // Full Cyanotype: the plates are printed in the carrier's own ink, not dark armour.
  const ink = currentLook() === 'cyanotype';
  const c = e.antidote ? ANTIDOTE : ink ? mix(d.skin, [244, 239, 228], 0.25) : mix(PLATE, d.skin, 0.15);
  for (let i = 0; i < left; i++) {
    const a = (i / plates) * Math.PI * 2 + turn;
    fx.arc(e.x, e.y, r * 1.025, r * 0.35, a, 0.84 / plates, c, e.alpha);
    const mid = a + ((Math.PI * 2) / plates) * 0.42;
    if (!ink) fx.disc(e.x + Math.cos(mid) * r * 1.1, e.y + Math.sin(mid) * r * 1.1, r * 0.052, RIVET, 0.8 * e.alpha);
  }
}
