/**
 * The curated paint box. Everything the painter makes uses these colours (with small shifts), never
 * fully random colours, so all generated art stays in one harmonious, saturated family: deep navy
 * water with bright reds, pinks, yellows, turquoise and greens.
 */

export type Rgb = [number, number, number];

export const PAINT = {
  navy: [14, 27, 48],
  ink: [20, 20, 26],
  red: [226, 48, 40],
  vermilion: [240, 92, 44],
  orange: [244, 140, 40],
  pink: [242, 138, 178],
  rose: [222, 72, 120],
  yellow: [246, 210, 46],
  lemon: [236, 232, 110],
  turquoise: [58, 204, 196],
  teal: [26, 128, 132],
  sky: [104, 178, 232],
  cobalt: [40, 84, 200],
  green: [62, 170, 88],
  leaf: [148, 200, 70],
  moss: [70, 112, 60],
  cream: [244, 236, 220],
  white: [250, 248, 242],
  plum: [92, 40, 86],
  slate: [56, 66, 84],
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
