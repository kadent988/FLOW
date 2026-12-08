/**
 * Cyanotype colours by kind (owner 2026-12-08, second pass; third pass: two-tone watercolour pigments, each kind
 * a pale wash (body) and a deeper pool (skin), after the owner's ink-blot references): in the full Cyanotype style things are drawn in
 * print colours chosen by what they are, so each stays recognizable: your cells red, prey blue ink, food black
 * ink, hunters (and giants) dark umber with an amber eye, toxic things moss green, carriers violet with their
 * mutation's colour in their marks (so the mutation still shows, and a carrier is never mistaken for yours). Your duplicates that carry a mutation stay red with the mutation's
 * colour in their marks. Replaces 0.44.0's reprint of the whole screen. All colours are proposals.
 */
import type { CellDesign } from '../painting/CellDesign.js';
import { mix, type Rgb } from '../painting/Palette.js';

export const PAPER: Rgb = [236, 231, 216];
export const INK: Rgb = [24, 58, 118];
export const DEEP_INK: Rgb = [14, 34, 78];

/** The colours one kind is printed in. */
interface Inks {
  skin: Rgb;
  body: Rgb;
  nucleus: Rgb;
  heart: Rgb;
  granule: Rgb;
  partA: Rgb;
  partB: Rgb;
  fold: Rgb;
  spotColour: Rgb;
}

const RED: Inks = {
  skin: [206, 40, 52],
  body: [236, 140, 72],
  nucleus: [120, 16, 30],
  heart: [250, 214, 196],
  granule: [190, 50, 50],
  partA: [214, 70, 60],
  partB: [170, 30, 40],
  fold: [240, 160, 110],
  spotColour: [120, 16, 30],
};
const BLUE: Inks = {
  skin: [28, 62, 176],
  body: [96, 164, 220],
  nucleus: [16, 26, 96],
  heart: [214, 224, 238],
  granule: [50, 90, 180],
  partA: [60, 110, 200],
  partB: [30, 60, 150],
  fold: [140, 190, 230],
  spotColour: [16, 26, 96],
};
const BLACK: Inks = {
  skin: [30, 30, 52],
  body: [120, 122, 140],
  nucleus: [10, 10, 24],
  heart: [150, 150, 158],
  granule: [50, 52, 70],
  partA: [60, 62, 80],
  partB: [30, 32, 48],
  fold: [150, 150, 165],
  spotColour: [10, 10, 24],
};
const UMBER: Inks = {
  skin: [92, 40, 20],
  body: [184, 132, 84],
  nucleus: [36, 18, 10],
  heart: [236, 150, 58],
  granule: [110, 60, 34],
  partA: [130, 74, 44],
  partB: [80, 40, 22],
  fold: [200, 156, 110],
  spotColour: [36, 18, 10],
};
const VIOLET: Inks = {
  skin: [96, 40, 150],
  body: [186, 156, 222],
  nucleus: [48, 16, 84],
  heart: [226, 214, 240],
  granule: [120, 80, 170],
  partA: [140, 100, 190],
  partB: [80, 40, 130],
  fold: [200, 180, 230],
  spotColour: [48, 16, 84],
};
const MOSS: Inks = {
  skin: [78, 112, 26],
  body: [168, 204, 120],
  nucleus: [40, 60, 14],
  heart: [222, 232, 168],
  granule: [100, 140, 50],
  partA: [120, 160, 60],
  partB: [70, 100, 30],
  fold: [190, 220, 150],
  spotColour: [40, 60, 14],
};

/** What a design is drawn for. */
export type ToneSide = 'player' | 'prey' | 'hunter' | 'food' | 'carrier' | 'mine' | 'toxic';

const KEYS = ['skin', 'body', 'nucleus', 'heart', 'granule', 'partA', 'partB', 'fold', 'spotColour'] as const;

/** A colour printed: a little toward the ink, a little flatter. */
export function printed(c: Rgb, keep = 0.75): Rgb {
  const l = (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
  return mix(mix(PAPER, INK, Math.min(1, (1 - l) * 1.1)), c, keep);
}

/** `d` in its cyanotype colours. */
export function toneDesign(d: CellDesign, side: ToneSide): CellDesign {
  const out: CellDesign = { ...d };
  const inks = side === 'carrier' ? VIOLET : side === 'player' || side === 'mine' ? RED : side === 'prey' ? BLUE : side === 'food' ? BLACK : side === 'hunter' ? UMBER : MOSS;
  for (const k of KEYS) out[k] = [...inks[k]] as Rgb;
  if (side === 'mine' || side === 'carrier') {
    // A duplicate carrying a mutation, or a carrier: its own ink, with the mutation's own colour in its marks and parts.
    out.spotColour = printed(d.spotColour, 0.85);
    out.partA = printed(d.partA, 0.85);
    out.granule = printed(d.granule, 0.85);
    out.nucleus = mix(inks.nucleus, printed(d.nucleus, 0.85), 0.6);
  }
  return out;
}

/** A shape's colour in ALONE's cyanotype: Prussian blue by lightness, with a hint of its own hue. */
export function inkShape(c: Rgb): Rgb {
  const l = (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
  const ink = l < 0.5 ? mix(DEEP_INK, INK, l * 2) : mix(INK, [120, 152, 198], (l - 0.5) * 2);
  return mix(ink, c, 0.3);
}
