/**
 * The curated paint box. Everything the painter makes uses these colours (with small shifts), never
 * fully random colours, so all generated art stays in one harmonious, saturated family: deep navy
 * water with bright reds, pinks, yellows, turquoise and greens, as clean and loud as fresh enamel.
 */

export type Rgb = [number, number, number];

export const PAINT = {
  navy: [14, 27, 48],
  ink: [20, 20, 26],
  red: [232, 24, 32],
  vermilion: [252, 78, 28],
  orange: [255, 140, 12],
  pink: [255, 132, 190],
  rose: [236, 34, 110],
  yellow: [255, 206, 10],
  lemon: [246, 238, 78],
  turquoise: [22, 212, 196],
  teal: [0, 124, 134],
  sky: [70, 172, 250],
  cobalt: [28, 82, 226],
  green: [12, 172, 82],
  leaf: [146, 212, 34],
  moss: [56, 110, 44],
  cream: [252, 242, 220],
  white: [250, 248, 242],
  plum: [98, 22, 92],
  slate: [44, 58, 92],
} as const satisfies Record<string, Rgb>;

export type PaintName = keyof typeof PAINT;

/** Bright colours for prey and the player's fish. */
export const BRIGHTS: readonly PaintName[] = [
  'red', 'vermilion', 'orange', 'pink', 'rose', 'yellow', 'lemon', 'turquoise', 'sky', 'cobalt', 'green', 'leaf', 'cream',
];
/** Dark, muted bodies for predators (danger reads as dark + sharp, not only as a colour). */
export const DARKS: readonly PaintName[] = ['slate', 'plum', 'ink', 'teal', 'moss'];
/** Plant colours. */
export const PLANTS: readonly PaintName[] = ['green', 'leaf', 'moss', 'teal', 'turquoise', 'lemon'];
/** Coral colours. */
export const CORALS: readonly PaintName[] = ['red', 'pink', 'rose', 'orange', 'yellow', 'vermilion'];

export function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * The painter's light and shade, a very slight colour grade: light leans warm and shade leans
 * ultramarine, never plain white or black, so mixed colours stay clean.
 */
export function glossLight(c: Rgb, t: number): Rgb {
  return mix(c, [255, 250, 226], t);
}

export function richShade(c: Rgb, t: number): Rgb {
  return mix(c, [26, 14, 92], t);
}

/** Toward grey by `t` (0 = unchanged, 1 = grey of the same brightness). */
export function desaturate(c: Rgb, t: number): Rgb {
  const g = 0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2];
  return mix(c, [g, g, g], t);
}

export function rgba(c: Rgb, a: number): string {
  return `rgba(${Math.round(clamp255(c[0]))}, ${Math.round(clamp255(c[1]))}, ${Math.round(clamp255(c[2]))}, ${a})`;
}

function clamp255(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}
