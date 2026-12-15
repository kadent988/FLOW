/**
 * Pots for the plant demo (owner 2026-12-09: "the pots need to be much better, give them visual depth,
 * texture, and different materials. add variants of the same kinds of pots"; pictures: a cream pot with grey
 * brush bands and a clay foot; a pale speckled concrete egg pot). Proposals.
 *
 * Nine materials, each with variants (shape and colour). Every pot is a lathe (foot, wall, a rim with real
 * thickness, the inner wall down to the soil) with four painted maps made in one pass: colour, relief,
 * roughness / metal / glaze. Shared finish: the inner wall darkens towards the soil, the rim's edge is worn
 * a little lighter, the foot a little darker.
 */
import * as THREE from 'three';
import { bootParts } from './Boot.js';
import * as odd from './NoveltyPots.js';
import * as pic from './PicturePots.js';
import { addLayer, DIALS, repeatsRound, SETS, type LayerDials, type SetId } from './MaterialLibrary.js';
import { hash, mix, mulc, softDot, vnoise, vnoise3, wrapFbm, wrapNoise } from './TreeLook3D.js';

type RGB = readonly [number, number, number];
export type Profile = readonly (readonly [number, number])[];

/** One point of a pot's surface: colour, relief 0..1, roughness 0..1, metal 0..1, glaze 0..1. */
interface Surface {
  c: RGB;
  z: number;
  r: number;
  m?: number;
  g?: number;
}

export interface Pot3 {
  family: string;
  name: string;
  /** The outside, from the centre of the foot to the outer edge of the rim: [radius, y], the rim at y 0. */
  outer: Profile;
  /** Rim thickness, and how deep the soil sits below the rim. */
  lip: number;
  depth: number;
  bump: number;
  /** How far the hand-made silhouette strays from a perfect turn (share of the radius; 0 machine-true). */
  wobble: number;
  /** a: round the pot 0..1; h: up the outside 0 foot .. 1 rim; inside: on the inner wall. */
  surface: (a: number, h: number, inside: boolean) => Surface;
  /** How seldom it is found (none: common). */
  rarity?: 'Very rare' | 'Legendary';
  /** Extra parts added to the pot; a moving one has `userData.tick(seconds)`. */
  live?: (p: Pot3) => THREE.Object3D;
  /** A pot standing inside this one: only it holds soil (to radius r, at height soil); its lip stands at top. */
  liner?: { r: number; soil: number; top: number };
  /** A square pot: the round lathe pushed out into a square with soft corners (higher: sharper). */
  square?: number;
  /** Segments round the lathe, when the family's usual count shows steps. */
  segs?: number;
  /** The lowest point of the whole thing, where a saucer, stand or chair reaches below the pot itself. */
  floor?: number;
  /** The top of anything standing above the rim, which leaves must clear. */
  crown?: number;
  /** A thin shell with no inner wall drawn (clear glass). */
  shell?: boolean;
  /** Bends the lathe out of true (the inside wall may only move outwards, or the soil shows through). */
  warp?: (v: THREE.Vector3, footY: number) => void;
  /** Changes to the painted material, such as making it glass. */
  dress?: (mat: THREE.MeshPhysicalMaterial, mesh: THREE.Mesh) => void;
  /** How far things standing above the rim lean out past it (leaves go round them). */
  flare?: number;
  /** How far modelled parts reach at a height, where wider than the pot's own wall. */
  girth?: (y: number) => number;
  /** Painted surface only: no photographed grain laid over it. */
  bare?: boolean;
}

// --- Shapes ---------------------------------------------------------------------------------------------

const SHAPES = {
  flowerpot: [[0, -0.24], [0.13, -0.24], [0.15, -0.23], [0.18, -0.07], [0.186, -0.056], [0.21, -0.05], [0.214, -0.008], [0.208, 0]],
  longTom: [[0, -0.34], [0.11, -0.34], [0.125, -0.33], [0.16, -0.07], [0.165, -0.055], [0.185, -0.05], [0.188, -0.008], [0.183, 0]],
  pan: [[0, -0.17], [0.15, -0.17], [0.17, -0.16], [0.22, -0.05], [0.225, -0.045], [0.245, -0.04], [0.248, -0.006], [0.242, 0]],
  egg: [[0, -0.3], [0.08, -0.3], [0.13, -0.29], [0.18, -0.26], [0.215, -0.21], [0.233, -0.15], [0.236, -0.09], [0.23, -0.03], [0.224, 0]],
  cylinder: [[0, -0.27], [0.19, -0.27], [0.205, -0.265], [0.21, -0.25], [0.21, -0.01], [0.207, 0]],
  cone: [[0, -0.3], [0.12, -0.3], [0.13, -0.295], [0.235, -0.005], [0.232, 0]],
  cup: [[0, -0.32], [0.13, -0.32], [0.15, -0.315], [0.165, -0.3], [0.185, -0.25], [0.205, -0.15], [0.215, -0.05], [0.216, -0.01], [0.21, 0]],
  viridi: [[0, -0.27], [0.07, -0.27], [0.12, -0.24], [0.2, -0.15], [0.245, -0.075], [0.25, -0.02], [0.245, 0]],
  vase: [[0, -0.3], [0.09, -0.3], [0.12, -0.29], [0.19, -0.19], [0.2, -0.13], [0.165, -0.04], [0.162, -0.012], [0.17, 0]],
  bulb: [[0, -0.23], [0.12, -0.23], [0.15, -0.222], [0.2, -0.12], [0.2, -0.04], [0.206, -0.01], [0.21, 0]],
  straight: [[0, -0.3], [0.14, -0.3], [0.155, -0.29], [0.155, -0.012], [0.162, 0]],
  bowl: [[0, -0.17], [0.12, -0.17], [0.2, -0.15], [0.24, -0.065], [0.246, -0.01], [0.242, 0]],
  trough: [[0, -0.2], [0.17, -0.2], [0.2, -0.19], [0.212, -0.02], [0.22, -0.006], [0.216, 0]],
  basket: [[0, -0.22], [0.15, -0.22], [0.18, -0.21], [0.215, -0.012], [0.222, 0]],
  urn: [[0, -0.28], [0.08, -0.28], [0.11, -0.272], [0.1, -0.24], [0.17, -0.17], [0.195, -0.1], [0.17, -0.03], [0.196, 0]],
  barrel: [[0, -0.26], [0.172, -0.26], [0.18, -0.255], [0.191, -0.225], [0.2, -0.19], [0.206, -0.155], [0.208, -0.125], [0.206, -0.09], [0.201, -0.055], [0.193, -0.02], [0.19, -0.006], [0.186, 0]],
  turned: [[0, -0.16], [0.11, -0.16], [0.13, -0.156], [0.165, -0.143], [0.196, -0.122], [0.22, -0.096], [0.236, -0.067], [0.245, -0.036], [0.248, -0.012], [0.244, 0]],
  wide: [[0, -0.16], [0.12, -0.16], [0.2, -0.13], [0.245, -0.06], [0.25, -0.01], [0.246, 0]],
  // Terracotta designs (owner 2026-12-11: several distinct pots, not all ribbed). A thick rolled bead of a rim on
  // a plain taper; a soft-bellied pot that draws in under a short neck; a low, wide bonsai dish.
  rolled: [[0, -0.235], [0.12, -0.235], [0.142, -0.226], [0.176, -0.05], [0.186, -0.044], [0.206, -0.038], [0.219, -0.026], [0.222, -0.012], [0.216, -0.002], [0.208, 0]],
  bellied: [[0, -0.25], [0.1, -0.25], [0.13, -0.242], [0.178, -0.2], [0.203, -0.13], [0.204, -0.07], [0.19, -0.03], [0.186, -0.012], [0.192, 0]],
  dish: [[0, -0.115], [0.19, -0.115], [0.212, -0.108], [0.248, -0.03], [0.26, -0.012], [0.262, -0.004], [0.258, 0]],
  // A tulip that flares at the lip; a bowl on a footed stem; a tall tapered jar; a low drum with swelling sides.
  tulip: [[0, -0.29], [0.11, -0.29], [0.135, -0.282], [0.185, -0.22], [0.196, -0.15], [0.188, -0.08], [0.2, -0.03], [0.232, -0.006], [0.228, 0]],
  pedestal: [[0, -0.3], [0.125, -0.3], [0.128, -0.285], [0.075, -0.255], [0.072, -0.22], [0.15, -0.19], [0.215, -0.13], [0.232, -0.06], [0.236, -0.008], [0.23, 0]],
  // For the square pots (owner 2026-12-14): a cube, and a planter that tapers to its foot.
  cube: [[0, -0.33], [0.2, -0.33], [0.212, -0.322], [0.217, -0.3], [0.218, -0.008], [0.214, 0]],
  taperBox: [[0, -0.32], [0.14, -0.32], [0.152, -0.31], [0.214, -0.035], [0.228, -0.03], [0.23, -0.004], [0.224, 0]],
  // A squat, round-bellied urn (owner's peace lily picture).
  squatUrn: [[0, -0.27], [0.11, -0.27], [0.122, -0.262], [0.19, -0.212], [0.228, -0.14], [0.22, -0.078], [0.184, -0.038], [0.186, -0.014], [0.204, -0.006], [0.2, 0]],
  // The leg of the old boot; Boot.ts builds the rest round it.
  boot: [[0, -0.35], [0.07, -0.35], [0.09, -0.34], [0.104, -0.2], [0.11, -0.08], [0.136, 0]],
  tall: [[0, -0.42], [0.105, -0.42], [0.12, -0.41], [0.185, -0.02], [0.192, -0.008], [0.188, 0]],
  // Kaden's Pot (owner's photos, 2026-12-14): a basket as tall as it is wide, gently tapered, rounding in to its
  // foot; the band at the top lies flush with the basket.
  seagrass: [[0, -0.34], [0.1, -0.34], [0.136, -0.333], [0.158, -0.317], [0.171, -0.285], [0.18, -0.232], [0.192, -0.152], [0.2, -0.08], [0.205, -0.045], [0.208, -0.016], [0.205, 0]],
  // Evan's Pot (owner's photo, 2026-12-14): a broad bowl, widest near its rim, drawing in to a small foot.
  bowlDeep: [[0, -0.33], [0.092, -0.33], [0.097, -0.323], [0.095, -0.314], [0.122, -0.299], [0.158, -0.27], [0.19, -0.232], [0.214, -0.182], [0.228, -0.124], [0.235, -0.062], [0.236, -0.026], [0.232, 0]],
  // A round-bellied jar.
  orb: [[0, -0.31], [0.085, -0.31], [0.11, -0.302], [0.141, -0.288], [0.17, -0.268], [0.195, -0.245], [0.214, -0.22], [0.227, -0.195], [0.234, -0.168], [0.235, -0.14], [0.231, -0.112], [0.222, -0.085], [0.209, -0.06], [0.194, -0.04], [0.186, -0.024], [0.187, -0.012], [0.196, 0]],
  // From the owner's photos: a squat carved square, a flowerpot with a collar, a round smiley, a carton, the
  // small pot inside the slats, and a deep round-bottomed cylinder.
  carved: [[0, -0.32], [0.19, -0.32], [0.202, -0.31], [0.214, -0.12], [0.224, -0.012], [0.218, 0]],
  collared: [[0, -0.33], [0.15, -0.33], [0.158, -0.32], [0.22, -0.094], [0.244, -0.088], [0.25, -0.01], [0.244, 0]],
  smiley: [
    [0, -0.3] as const,
    // A round belly below the middle, drawn in more gently up to the mouth.
    ...Array.from({ length: 33 }, (_, i): readonly [number, number] => {
      const a = -1.25 + (i / 32) * 1.976;
      return [0.238 * Math.cos(a), -0.15 + (a < 0 ? 0.158 : 0.22) * Math.sin(a)];
    }),
    [0.178, 0] as const,
  ],
  carton: [[0, -0.34], [0.155, -0.34], [0.16, -0.335], [0.212, -0.008], [0.21, 0]],
  slatted: [[0, -0.3], [0.125, -0.3], [0.136, -0.292], [0.152, -0.2], [0.156, -0.008], [0.152, 0]],
  // A deep cylinder with a soft round bottom.
  goblet: [
    [0, -0.38] as const,
    ...Array.from({ length: 25 }, (_, i): readonly [number, number] => {
      const a = ((i / 24) - 1) * (Math.PI / 2);
      return [0.11 + 0.082 * Math.cos(a), -0.29 + 0.09 * Math.sin(a)];
    }),
    [0.192, -0.008] as const,
    [0.188, 0] as const,
  ],
  drum: [[0, -0.22], [0.165, -0.22], [0.19, -0.21], [0.228, -0.14], [0.232, -0.1], [0.224, -0.05], [0.205, -0.012], [0.21, 0]],
} satisfies Record<string, Profile>;

// --- Materials ------------------------------------------------------------------------------------------

/** Physical cells: around the pot is about seven times its height, so dots are round when y is h * 0.15. */
const DOT_Y = 0.15;

/**
 * Fired clay: soft broad mottling and a finer warm-cool variation, faint throwing lines, fine grit (soft dots,
 * never blocky), a white mineral bloom low down, a damp darker band at the foot and a paler, worn rim.
 */
function clay(base: RGB, light: RGB, bloom: number): Pot3['surface'] {
  return (a, h, inside) => {
    const m = wrapFbm(a, h * 3, 4) * 0.7 + wrapNoise(a + 0.2, h * 10, 18) * 0.3;
    let c = mix(base, light, m);
    // Warmer and cooler patches from the firing.
    c = mix(c, mulc(c, 1.06), Math.max(0, wrapNoise(a + 0.6, h * 2, 3) - 0.5) * 1.2);
    const grit = softDot(a, h * DOT_Y, 420, 0.28, 1);
    const pale = softDot(a, h * DOT_Y, 300, 0.12, 5);
    c = mix(c, mulc(c, 0.78), grit * 0.6);
    c = mix(c, [236, 214, 190], pale * 0.35);
    const b = wrapFbm(a + 0.5, h * 9, 6) * 0.8 + wrapNoise(a + 0.1, h * 30, 20) * 0.2 + (1 - h) * 0.5 - (1.05 - bloom * 0.2);
    if (b > 0 && !inside) c = mix(c, [228, 214, 196], Math.min(0.7, b * 2) * bloom);
    if (!inside) {
      c = mulc(c, 1 - Math.max(0, 1 - h / 0.12) * 0.18);
      if (h > 0.96) c = mix(c, light, 0.25);
    }
    // Throwing lines: only a few broad, wandering swells that come and go round the pot (owner 2026-12-11: the
    // regular fine ridges looked machine-made).
    const swell = wrapNoise(a, h * 2, 2.5);
    const rings = (Math.sin(h * 34 + wrapNoise(a, h, 3) * 7) * 0.5 + 0.5) * Math.max(0, swell - 0.45) * 1.8;
    c = mulc(c, 0.99 + rings * 0.02);
    // Matte, a little rougher where the grit is, with soft dents from the potter's fingers.
    const dent = Math.max(0, wrapNoise(a + 0.7, h * 4, 7) - 0.6) * 2.5;
    return { c: inside ? mulc(c, 0.7) : mulc(c, 1 - dent * 0.04), z: 0.45 + rings * 0.05 + m * 0.18 + grit * 0.12 - pale * 0.05 - dent * 0.12, r: 0.92 + grit * 0.05 };
  };
}

/** Cast concrete: soft grey clouds, fine dark and pale speckle, tiny air pits (all soft dots). */
function concrete(base: RGB, cloud: RGB): Pot3['surface'] {
  return (a, h, inside) => {
    const big = wrapFbm(a, h * 2, 3);
    const mid = wrapFbm(a + 0.2, h * 6, 9);
    let c = mix(base, cloud, Math.max(0, big * 1.2 - 0.62) * 0.9 + Math.max(0, mid - 0.64) * 0.7);
    const darkS = softDot(a, h * DOT_Y, 520, 0.08, 2);
    const paleS = softDot(a, h * DOT_Y, 480, 0.06, 3);
    const pit = softDot(a, h * DOT_Y, 260, 0.05, 4);
    c = mix(c, mulc(c, 0.75), darkS * 0.8);
    c = mix(c, [250, 248, 242], paleS * 0.4);
    c = mix(c, mulc(c, 0.5), pit * 0.8);
    return { c: inside ? mulc(c, 0.7) : c, z: 0.55 - pit * 0.45 + (mid - 0.5) * 0.2, r: 0.95 };
  };
}

/** A glaze over clay: a colour that runs thinner at edges and pools darker low down, fine crackle, an unglazed foot. */
function glaze(top: RGB, bottom: RGB, foot: RGB, opts: { crackle?: number; speckle?: number; pattern?: (a: number, h: number) => RGB | null } = {}): Pot3['surface'] {
  return (a, h, inside) => {
    // The glaze stops in a wavy line above the bare foot, with a thicker, darker bead where it ran and stopped.
    const edge = 0.05 + (wrapNoise(a, 0.3, 9) - 0.5) * 0.05 + Math.max(0, wrapNoise(a + 0.4, 0.7, 23) - 0.7) * 0.12;
    if (!inside && h < edge) {
      const m = wrapNoise(a, h * 30, 30);
      return { c: mulc(foot, 0.9 + m * 0.15), z: 0.5 + m * 0.3, r: 0.85, g: 0 };
    }
    const bead = inside ? 0 : Math.exp(-(((h - edge) / 0.012) ** 2));
    const flow = wrapNoise(a, h * 3, 10) * 0.12;
    let c = mix(bottom, top, Math.min(1, Math.max(0, h + flow)));
    // Pooling: darker in bands where the glaze ran thick.
    const pool = Math.max(0, wrapFbm(a, h * 6, 14) - 0.62) * 1.6;
    c = mulc(c, 1 - pool * 0.25);
    const crackle = opts.crackle ? (Math.abs(vnoise(a * 260, h * 90) - 0.5) < 0.02 ? opts.crackle : 0) : 0;
    c = mulc(c, 1 - crackle);
    if (opts.speckle) c = mix(c, [92, 62, 40], softDot(a, h * DOT_Y, 460, opts.speckle * 2.5, 6) * 0.75);
    const p = opts.pattern?.(a, h);
    if (p && !inside) c = p;
    // A thinner glaze on the rim shows the clay through it.
    if (!inside && h > 0.97) c = mix(c, foot, 0.35);
    c = mulc(c, 1 - bead * 0.22);
    return { c: inside ? mulc(c, 0.72) : c, z: 0.5 + pool * 0.2 - crackle * 0.3 + bead * 0.4, r: 0.16 + pool * 0.1, g: 1 };
  };
}

/** Painted by hand, like the reference: a pale ground, horizontal bands of short brush strokes, a clay foot. */
function brushed(ground: RGB, stroke: RGB, foot: RGB): Pot3['surface'] {
  return (a, h, inside) => {
    if (!inside && h < 0.08) {
      const m = wrapNoise(a, h * 20, 24);
      return { c: mulc(foot, 0.88 + m * 0.2), z: 0.45 + m * 0.2, r: 0.85 };
    }
    // Strokes: long thin smears round the pot; denser in three bands.
    const s1 = wrapNoise(a, h * 70, 60);
    const s2 = wrapNoise(a + 0.37, h * 140, 90);
    const band = Math.max(Math.exp(-(((h - 0.32) / 0.05) ** 2)), Math.exp(-(((h - 0.55) / 0.035) ** 2)), Math.exp(-(((h - 0.78) / 0.04) ** 2)) * 0.7);
    const paint = Math.max(0, s1 - 0.45) * 1.6 * band + Math.max(0, s2 - 0.62) * 0.9;
    let c = mix(ground, stroke, Math.min(1, paint));
    c = mulc(c, 0.94 + wrapNoise(a, h * 3, 4) * 0.1);
    // Worn: a few small chips through to the clay, more near the rim, where hands touch it.
    const chip = !inside && softDot(a, h * DOT_Y, 140, 0.015 + 0.05 * Math.max(0, h - 0.8), 11) > 0.5 ? 1 : 0;
    if (chip) return { c: mulc(foot, 0.95), z: 0.15, r: 0.9 };
    return { c: inside ? mulc(c, 0.7) : c, z: 0.4 + paint * 0.35 + s2 * 0.15, r: 0.7 };
  };
}

function granite(base: RGB): Pot3['surface'] {
  return (a, h, inside) => {
    const dk = softDot(a, h * DOT_Y, 360, 0.4, 7);
    const wt = softDot(a, h * DOT_Y, 330, 0.3, 8);
    const pk = softDot(a, h * DOT_Y, 250, 0.18, 9);
    let c: RGB = mulc(base, 0.85 + wrapFbm(a, h * 3, 5) * 0.3);
    c = mix(c, [40, 40, 42], dk);
    c = mix(c, [236, 232, 226], wt);
    c = mix(c, [170, 120, 110], pk * 0.6);
    return { c: inside ? mulc(c, 0.65) : c, z: 0.5 + (wt - dk) * 0.15, r: 0.75 - wt * 0.2 + dk * 0.1 };
  };
}

function sandstone(light: RGB, dark: RGB): Pot3['surface'] {
  return (a, h, inside) => {
    const strata = Math.sin((h + wrapNoise(a, h, 3) * 0.06) * 70) * 0.5 + 0.5;
    const grain = wrapNoise(a, h * DOT_Y, 380) * 0.6 + wrapNoise(a + 0.4, h * DOT_Y, 900) * 0.4;
    const c = mulc(mix(dark, light, strata * 0.6 + wrapFbm(a, h * 3, 5) * 0.4), 0.92 + grain * 0.12);
    return { c: inside ? mulc(c, 0.65) : c, z: 0.4 + strata * 0.3 + grain * 0.2, r: 0.97 };
  };
}

/** Metal: brushed round the pot, tarnished in patches; verdigris (not metal) where it weathered. */
function metal(bright: RGB, dull: RGB, patina: RGB | null, opts: { spangle?: boolean } = {}): Pot3['surface'] {
  return (a, h, inside) => {
    const brush = wrapNoise(a, h * 260, 220) * 0.5 + wrapNoise(a, h * 40, 40) * 0.5;
    let tarnish = wrapFbm(a, h * 3, 4);
    let c = mix(bright, dull, Math.max(0, tarnish - 0.35) * 1.3);
    let r = 0.22 + brush * 0.12 + Math.max(0, tarnish - 0.4) * 0.4;
    if (opts.spangle) {
      // Galvanised: crystals of slightly different grey and shine.
      const cx = Math.floor(a * 150 + wrapNoise(a, h, 8) * 3);
      const cy = Math.floor(h * 45 + wrapNoise(a + 0.3, h, 8) * 3);
      const k = hash(cx, cy);
      c = mulc(c, 0.95 + k * 0.08);
      r = 0.3 + k * 0.14;
      tarnish = 0;
    }
    if (patina) {
      const p = wrapFbm(a + 0.4, h * 5, 6) + (1 - h) * 0.35 - 0.88;
      if (p > 0) return { c: mix(patina, mulc(patina, 1.2), wrapNoise(a, h * 9, 16)), z: 0.6 + p, r: 0.9, m: 0 };
    }
    return { c: inside ? mulc(c, 0.5) : c, z: 0.5 + brush * 0.1, r, m: inside ? 0.6 : 1 };
  };
}

/**
 * Woven (owner 2026-12-14: "fix wood and woven pots"; the plait was a flat checkerboard). Basket: upright
 * stakes with thin round weavers passing in front of one and behind the next. Coil: thick rope rows, each bound
 * with slanting stitches. Every strand has its own tone and fine fibres along it; gaps between strands are dark.
 */
function woven(light: RGB, dark: RGB, coil: boolean): Pot3['surface'] {
  return (a, h, inside) => {
    const tone = (k: number, n: number): RGB => mix(dark, light, 0.3 + hash(k, n) * 0.6);
    let c: RGB;
    let z: number;
    if (coil) {
      const row = Math.floor(h * 12);
      const fv = h * 12 - row;
      const round = Math.sqrt(Math.max(0, 1 - (fv * 2 - 1) ** 2));
      const st = a * 110 + fv * 0.9 + row * 0.5;
      const fs = st - Math.floor(st);
      const stitch = Math.sqrt(Math.max(0, 1 - (fs * 2 - 1) ** 2));
      const fibre = wrapNoise(a, h * 60, 420);
      c = mulc(tone(Math.floor(st) % 110, row), (0.35 + round * 0.65) * (0.7 + stitch * 0.3) * (0.88 + fibre * 0.22));
      z = round * 0.75 + stitch * round * 0.2 + fibre * 0.05;
    } else {
      const STAKES = 44; // even, so the over and under meet round the pot
      const row = Math.floor(h * 20);
      const fv = h * 20 - row;
      const col = Math.floor(a * STAKES);
      const fu = a * STAKES - col;
      // A weaver bulges out in front of a stake and dips behind the next.
      const front = Math.sin(Math.PI * fu) * ((col + row) % 2 === 0 ? 1 : -1);
      const round = Math.sqrt(Math.max(0, 1 - (fv * 2 - 1) ** 2));
      const weaver = round * (0.62 + front * 0.33);
      const across = (fu - 0.5) / 0.3;
      const stake = Math.abs(across) < 1 ? Math.sqrt(1 - across * across) * 0.6 : 0;
      const onTop = weaver >= stake;
      z = Math.max(weaver, stake);
      const fibre = onTop ? wrapNoise(a, h * 150, 60) : wrapNoise(a, h * 10, 500);
      c = mulc(onTop ? tone(row, 5) : tone(col, 9), (0.28 + z * 0.8) * (0.86 + fibre * 0.26));
    }
    return { c: inside ? mulc(c, 0.6) : c, z, r: 0.82 };
  };
}

/**
 * Grain from the tree's own rings (owner 2026-12-14: the regular stripes looked printed): the surface cuts through
 * rings round a pith `d` metres away, so arches, close lines and end grain come by themselves. Along the wood (w)
 * everything is long and slow; fine pores run with it.
 */
function grain(d: number, u: number, v: number, w: number, spacing: number): { late: number; pore: number; patch: number } {
  const warp = (vnoise3(u * 18, v * 18, w * 5) - 0.5) * 0.02 + (vnoise3(u * 70 + 9, v * 70, w * 9) - 0.5) * 0.003;
  const ring = (d + warp) / spacing;
  const f = ring - Math.floor(ring);
  // Pale early wood darkening slowly to a thin late line, then a soft step back; no two rings as strong.
  const late = f * f * f * (1 - Math.max(0, f - 0.88) / 0.12) * (0.45 + hash(Math.floor(ring), 4) * 0.55);
  const pore = Math.max(0, vnoise3(u * 620, v * 620, w * 34) - 0.62) * 2.2;
  return { late, pore, patch: vnoise3(u * 12 + 4, v * 12, w * 3) };
}

/** Wood: a barrel of separate planks held by two iron hoops, or a bowl turned from one block. */
function wood(light: RGB, dark: RGB, staves: boolean): Pot3['surface'] {
  return (a, h, inside) => {
    if (staves) {
      const hoop = Math.min(Math.abs(h - 0.17), Math.abs(h - 0.83)) / 0.035;
      if (!inside && hoop < 1) {
        const rust = wrapFbm(a, h * 12, 14);
        const k = Math.max(0, rust - 0.5) * 2;
        // Rounded over at its edges; a rivet every eighth of the way round.
        const du = (((a * 8) % 1) - 0.5) / 8 / 0.0045;
        const rivet = Math.max(0, 1 - du * du - (hoop / 0.45) ** 2);
        const edge = Math.min(1, (1 - hoop) / 0.25);
        return { c: mulc(mix([104, 102, 100], [124, 78, 50], Math.min(1, k)), 0.6 + edge * 0.4), z: 0.72 + edge * 0.12 + Math.sqrt(rivet) * 0.16, r: 0.5 + k * 0.35, m: 0.75 * (1 - Math.min(1, k)) };
      }
      const s = a * 18;
      const id = Math.floor(s);
      const f = s - id;
      const own = hash(id, 3);
      // A flat-sawn plank: its rings' pith behind it, a little to one side and tilted along its length.
      const x = (f - 0.5) * 0.07 + (hash(id, 5) - 0.5) * 0.06;
      const w = h * 0.26 + id * 3.1;
      const back = 0.03 + hash(id, 7) * 0.03 + (h - 0.5) * (hash(id, 8) - 0.5) * 0.05;
      const g = grain(Math.hypot(x, back), x + id, back, w, 0.0055);
      // Planks rounded at their edges, a narrow dark gap between.
      const gap = Math.min(1, Math.min(f, 1 - f) / 0.045);
      let c = mix(light, dark, Math.min(1, g.late * 0.75 + g.patch * 0.3 + own * 0.25));
      c = mulc(c, (1 - g.pore * 0.22) * (0.88 + own * 0.16) * (0.25 + 0.75 * Math.sqrt(gap)));
      // Iron stains the oak just under each hoop.
      if (!inside) c = mulc(c, 1 - 0.3 * Math.exp(-(hoop - 1) * 1.6));
      return { c: inside ? mulc(c, 0.6) : c, z: 0.2 + 0.4 * Math.sqrt(gap) - g.late * 0.05 - g.pore * 0.08, r: 0.72 + g.pore * 0.1 };
    }
    const t = a * Math.PI * 2;
    const R = 0.12 + 0.125 * Math.min(1, Math.sqrt(Math.max(0, h)));
    const x = Math.cos(t) * R;
    const y = h * 0.16;
    const g = grain(Math.hypot(x + 0.05, y + 0.12), x, y, Math.sin(t) * R, 0.009);
    let c = mix(light, dark, Math.min(1, g.late * 0.8 + g.patch * 0.45));
    c = mulc(c, 1 - g.pore * 0.2);
    return { c: inside ? mulc(c, 0.6) : c, z: 0.5 - g.late * 0.06 - g.pore * 0.08, r: 0.5 + g.pore * 0.15 };
  };
}

// --- The pots -----------------------------------------------------------------------------------------

const crossBand = (a: number, h: number): RGB | null => {
  if (Math.abs(h - 0.6) < 0.008 || Math.abs(h - 0.84) < 0.008) return [150, 150, 118];
  if (h > 0.62 && h < 0.82) {
    const cell = a * 26;
    const dx = (cell - Math.floor(cell) - 0.5) * 2;
    const dy = (h - 0.72) / 0.1;
    if ((Math.abs(dx) < 0.2 && Math.abs(dy) < 0.62) || (Math.abs(dy) < 0.24 && Math.abs(dx) < 0.62)) return [84, 92, 72];
  }
  return null;
};
const cobaltWave = (a: number, h: number): RGB | null => {
  const t = a * Math.PI * 2;
  const bleed = (wrapNoise(a, h * 9, 22) - 0.5) * 0.02;
  const wave = Math.abs(h - 0.5 - Math.sin(t * 8) * 0.06 + bleed) < 0.045;
  const bands = (h > 0.12 && h < 0.17) || (h > 0.84 && h < 0.9);
  const dots = h > 0.66 && h < 0.75 && Math.abs(((a * 24) % 1) - 0.5) < 0.2;
  return wave || bands || dots ? mix([30, 58, 136], [58, 92, 170], wrapNoise(a, h * 6, 12)) : null;
};
const inkDrip = (a: number, h: number): RGB | null => (h > 0.74 - wrapNoise(a, 0.3, 8) * 0.3 ? mix([92, 54, 34], [146, 90, 52], wrapNoise(a, h * 10, 14)) : null);

/** Terrazzo: a pale cast ground set with chips of stone and glass, ground smooth. */
function terrazzo(ground: RGB, chips: readonly RGB[]): Pot3['surface'] {
  return (a, h, inside) => {
    let c: RGB = mulc(ground, 0.94 + wrapFbm(a, h * 4, 6) * 0.12);
    let z = 0.5;
    chips.forEach((chip, i) => {
      // Ragged chips: the dot's place is pushed about by noise, so no two are round.
      const k = softDot(a + (wrapNoise(a, h * 9, 70) - 0.5) * 0.004, h * DOT_Y + (wrapNoise(a + 0.5, h * 9, 90) - 0.5) * 0.003, 46 + i * 23, 0.3, 31 + i);
      if (k > 0.3) {
        c = mulc(chip, 0.85 + wrapNoise(a, h * 40, 200) * 0.3);
        z = 0.54;
      }
    });
    return { c: inside ? mulc(c, 0.7) : c, z, r: 0.45 };
  };
}

/** Marble: a pale or dark body crossed by wandering veins, polished. */
function marble(body: RGB, vein: RGB): Pot3['surface'] {
  return (a, h, inside) => {
    const warp = wrapFbm(a, h * 4, 3) * 5 + wrapFbm(a + 0.3, h * 9, 9) * 1.5;
    const big = Math.pow(1 - Math.abs(Math.sin(a * Math.PI * 4 + h * 3 + warp * 2)), 9);
    const fine = Math.pow(1 - Math.abs(Math.sin(a * Math.PI * 10 - h * 7 + warp * 3.4)), 16) * 0.6;
    let c = mix(body, mulc(body, 0.86), wrapFbm(a + 0.7, h * 3, 5));
    c = mix(c, vein, Math.min(1, big * (0.4 + wrapNoise(a, h * 5, 7)) + fine));
    return { c: inside ? mulc(c, 0.7) : c, z: 0.5, r: 0.14, g: 0.6 };
  };
}

/** Sgraffito: a dark slip over red clay, scratched through into a band of leaves between two lines. */
function sgraffito(slip: RGB, body: RGB): Pot3['surface'] {
  return (a, h, inside) => {
    const wob = (wrapNoise(a, h * 9, 24) - 0.5) * 0.012;
    const cell = a * 14;
    const u = (cell - Math.floor(cell) - 0.5) * 2;
    const v = (h - 0.55 + wob) / 0.2;
    const tilt = (Math.floor(cell) % 2 === 0 ? 1 : -1) * 0.55;
    const x = u - v * tilt;
    const y = v + u * tilt;
    const leaf = Math.abs(x) < 0.5 * (1 - y * y) && Math.abs(y) < 1 && Math.abs(x) > 0.035;
    const lines = Math.abs(h + wob - 0.27) < 0.012 || Math.abs(h + wob - 0.83) < 0.012;
    const cut = !inside && (leaf || lines || h < 0.09);
    const grit = softDot(a, h * DOT_Y, 380, 0.25, 12);
    const c = mulc(cut ? body : slip, 0.9 + wrapFbm(a, h * 5, 8) * 0.2 - grit * 0.12);
    return { c: inside ? mulc(body, 0.55) : c, z: (cut ? 0.3 : 0.62) + grit * 0.08, r: cut ? 0.93 : 0.6 };
  };
}

/** Stoneware thrown in bands of different slips, speckled. */
function stripes(colours: readonly RGB[]): Pot3['surface'] {
  return (a, h, inside) => {
    const at = h * colours.length + (wrapNoise(a, h * 3, 5) - 0.5) * 0.35;
    const i = Math.max(0, Math.min(colours.length - 1, Math.floor(at)));
    const f = at - Math.floor(at);
    let c = mulc(colours[i]!, 0.94 + wrapFbm(a, h * 6, 10) * 0.12);
    c = mix(c, [74, 52, 38], softDot(a, h * DOT_Y, 420, 0.14, 13) * 0.8);
    return { c: inside ? mulc(c, 0.7) : c, z: 0.45 + Math.min(0.12, f * 0.3), r: 0.55 };
  };
}

/** A reactive glaze: a dark body breaking into rust at the lip, with drifting oil spots. */
function tenmoku(deep: RGB, rust: RGB, spot: RGB): Pot3['surface'] {
  return (a, h, inside) => {
    const run = wrapNoise(a, h * 2, 26) * 0.7 + wrapNoise(a + 0.2, h * 5, 60) * 0.3;
    let c = mix(deep, rust, Math.max(0, Math.min(1, (h - 0.72 + (run - 0.5) * 0.7) * 3.2)));
    c = mix(c, spot, softDot(a, h * DOT_Y, 210, 0.16, 14) * Math.max(0, 1 - h) * 0.9);
    c = mix(c, spot, Math.max(0, run - 0.68) * 1.6);
    if (!inside && h < 0.09 + (run - 0.5) * 0.08) return { c: [150, 110, 84], z: 0.5, r: 0.85 };
    return { c: inside ? mulc(c, 0.7) : c, z: 0.5 + (run - 0.5) * 0.15, r: 0.12, g: 1 };
  };
}

/** Mosaic: small glazed tiles in shades of one colour, pale grout between. */
function mosaic(shades: readonly RGB[], grout: RGB, pattern?: (u: number, v: number) => number, cols = 46, rows = 11, bond = 0.5): Pot3['surface'] {
  return (a, h, inside) => {
    const row = Math.floor(h * rows);
    const across = a * cols + (row % 2) * bond;
    const col = Math.floor(across) % cols;
    const fu = across - Math.floor(across);
    const fv = h * rows - row;
    const edge = Math.min(Math.min(fu, 1 - fu) / 0.09, Math.min(fv, 1 - fv) / 0.09);
    if (edge < 1 && !inside) return { c: mulc(grout, 0.9 + wrapNoise(a, h * 40, 90) * 0.2), z: 0.2, r: 0.95 };
    // A pattern picks each whole tile's shade by where its middle sits; without one the shades are scattered.
    const k = pattern ? pattern((col + 0.5 - (row % 2) * bond) / cols, (row + 0.5) / rows) : Math.floor(hash(col, row) * shades.length);
    const c = mulc(shades[k]!, 0.88 + hash(row, col) * 0.2);
    return { c: inside ? mulc(c, 0.6) : c, z: 0.55 + Math.min(1, edge * 0.4) * 0.1, r: 0.18, g: 0.9 };
  };
}

/** Four waves round the pot: deep water below, then bands of foam and blue rolling over it. */
const waves = (u: number, v: number): number => {
  const w = v + Math.sin(u * Math.PI * 8) * 0.13;
  return w < 0.3 ? 0 : w < 0.45 ? 2 : w < 0.66 ? 1 : w < 0.82 ? 2 : 3;
};

/** Six diamonds, each ringed twice, between dark borders; set square in a fine grid so their edges step evenly. */
const diamonds = (u: number, v: number): number => {
  if (v < 0.07 || v > 0.93) return 2;
  const d = Math.abs(((u * 6) % 1) - 0.5) * 2 + Math.abs(v - 0.5) * 2.3;
  return d < 0.34 ? 2 : d < 0.66 ? 3 : d < 0.98 ? 1 : 0;
};

/**
 * Kaden's Pot (the owner's photos): heathered seagrass in small coiled rows of slanting strands that turn about row
 * by row (a fine herringbone), a dark V stitch, a braided olive-green band round the rim; a black liner inside.
 */
function kadens(): Pot3['surface'] {
  const fibres: RGB[] = [[242, 220, 172], [228, 200, 146], [206, 172, 118], [174, 134, 84], [146, 110, 70]];
  const greens: RGB[] = [[98, 102, 58], [84, 90, 50], [114, 114, 68]];
  const thread: RGB = [40, 34, 24];
  return (a, level, inside) => {
    if (inside) return { c: [24, 24, 26], z: 0.5, r: 0.35 };
    // Made by hand: the coils sag and ride up round the pot, so the band's edge and the stitches do too.
    const h = level + (wrapNoise(a, level * 2, 5) - 0.5) * 0.045 + (wrapNoise(a + 0.3, level * 9, 17) - 0.5) * 0.009;
    const band = h > 0.785;
    const rows = band ? (h - 0.785) * 37 : h * 34;
    const row = Math.floor(rows);
    // A little wander, so no row is ruled straight.
    const fv = rows - row;
    const round = Math.sqrt(Math.max(0, 1 - (fv * 2 - 1) ** 2));
    const lean = (row % 2 === 0 ? 1 : -1) * (band ? 1.3 : 1.15);
    const count = band ? 150 : 116;
    // Stitches of uneven length, bunched here and stretched there.
    const st = a * count + fv * lean * (0.85 + wrapNoise(a, h * 8, 12) * 0.35) + wrapNoise(a, h * 6, 40) * 0.8;
    const k = Math.floor(st);
    const fs = st - k;
    const strand = Math.sqrt(Math.max(0, 1 - (fs * 2 - 1) ** 2));
    const fuzz = wrapNoise(a, h * 120, 700);
    const tint = hash(((k % count) + count) % count, row);
    let c = band ? greens[Math.floor(tint * greens.length)]! : fibres[Math.floor(tint * tint * fibres.length)]!;
    // Patches where the grass took the dye or the light differently, and the odd pale stray fibre.
    c = mulc(c, (0.7 + round * 0.34) * (0.76 + strand * 0.26) * (0.8 + fuzz * 0.42) * (0.84 + wrapFbm(a + 0.6, h * 3, 7) * 0.34));
    if (softDot(a, h * 0.5, 210, 0.1, 71) > 0.35) c = mix(c, band ? [150, 150, 104] : [250, 236, 198], 0.6);
    let z = round * 0.5 + strand * round * 0.4 + fuzz * 0.14;
    // The stitched seam: dark V's just under the band.
    const zig = Math.abs(((a * 54 + wrapNoise(a, 0.3, 13) * 0.7) % 1) - 0.5) * 2;
    if (Math.abs(h - (0.748 + zig * (0.026 + wrapNoise(a, 0.7, 21) * 0.028))) < 0.0055) {
      c = mulc(thread, 0.85 + fuzz * 0.4);
      z = 0.95;
    }
    return { c, z, r: 0.9 };
  };
}

let linerMat: THREE.MeshPhysicalMaterial | undefined;
let hairMat: THREE.MeshStandardMaterial | undefined;
/** Kaden's Pot's details: the black plastic pot's rim inside, the black button on the band, loose fibres. */
function kadensTrim(p: Pot3): THREE.Object3D {
  linerMat ??= new THREE.MeshPhysicalMaterial({ color: 0x0b0b0d, roughness: 0.28, clearcoat: 0.6 });
  const g = new THREE.Group();
  const lip = new THREE.Mesh(new THREE.TorusGeometry(0.177, 0.0055, 10, 96), linerMat);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = -0.004;
  const button = new THREE.Mesh(new THREE.SphereGeometry(0.006, 14, 10), linerMat);
  // Round the pot as the lathe turns it, out to where its own uneven wall is.
  const wallAt = (turn: number, y: number): number => outerRadiusAt(p.outer, y) * wobbleAt(p, Math.atan2(Math.cos(turn), Math.sin(turn)) / (Math.PI * 2) + 0.5, y);
  const r0 = wallAt(-0.7, -0.045) + 0.001;
  button.position.set(Math.sin(-0.7) * r0, -0.045, Math.cos(-0.7) * r0);
  hairMat ??= new THREE.MeshStandardMaterial({ color: 0xc9ab72, roughness: 1 });
  const hairs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.00035, 0.00012, 1, 3), hairMat, 160);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const out = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < hairs.count; i++) {
    const turn = hash(i, 101) * Math.PI * 2;
    const y = p.outer[0]![1] * (0.03 + hash(i, 103) * 0.72);
    const len = 0.005 + hash(i, 107) ** 3 * 0.016;
    const r = wallAt(turn, y) + len * 0.25;
    out.set(Math.sin(turn) + (hash(i, 109) - 0.5) * 1.6, (hash(i, 113) - 0.6) * 1.6, Math.cos(turn) + (hash(i, 127) - 0.5) * 1.6).normalize();
    m.compose(new THREE.Vector3(Math.sin(turn) * r, y, Math.cos(turn) * r), q.setFromUnitVectors(up, out), new THREE.Vector3(1, len, 1));
    hairs.setMatrixAt(i, m);
  }
  g.add(lip, button, hairs);
  return g;
}

/** Evan's Pot: dark navy gloss glaze over fine, even turned rings; the bare grey lip. */
function evans(): Pot3['surface'] {
  return (a, h, inside) => {
    if (inside) return { c: [26, 32, 54], z: 0.5, r: 0.25, g: 0.7 };
    if (h > 0.972) return { c: [150, 144, 126], z: 0.5, r: 0.45, g: 0.4 };
    // The rings crowd a little towards the foot.
    const ring = 0.5 + 0.5 * Math.sin(Math.pow(h, 0.85) * 25 * Math.PI * 2);
    const c = mulc([17, 28, 66], 0.92 + wrapFbm(a, h * 3, 3) * 0.16 + ring * 0.16);
    return { c, z: 0.38 + ring * 0.24, r: 0.07, g: 1 };
  };
}

let plasticMat: THREE.MeshPhysicalMaterial | undefined;
let saucerMat: THREE.MeshPhysicalMaterial | undefined;
/** Evan's Pot stands in a white three-cornered saucer, and holds its plant in the black nursery pot it came in. */
function evansTrim(p: Pot3): THREE.Object3D {
  plasticMat ??= new THREE.MeshPhysicalMaterial({ color: 0x0c0c0e, roughness: 0.42, clearcoat: 0.3, side: THREE.DoubleSide });
  saucerMat ??= new THREE.MeshPhysicalMaterial({ color: 0xe6e3da, roughness: 0.18, clearcoat: 0.8 });
  const g = new THREE.Group();
  const lathe = (pts: [number, number][], mat: THREE.Material): THREE.Mesh => {
    const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 120), mat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // Its wall with two moulded ribs, and a flat lip, standing free in the hollow pot.
  lathe([[0.158, -0.19], [0.183, -0.03], [0.186, 0.002], [0.19, 0.004], [0.188, 0.012], [0.19, 0.024], [0.196, 0.027], [0.197, 0.034], [0.186, 0.034], [0.181, -0.03], [0.156, -0.19]], plasticMat);
  lathe([[0.2, -p.depth - 0.002], [0.1, -p.depth - 0.002]], plasticMat);
  const foot = p.outer[0]![1];
  const saucer = lathe([[0, 0.0005], [0.165, 0.0005], [0.19, 0.008], [0.204, 0.03], [0.197, 0.031], [0.178, 0.01], [0.155, 0.0045], [0, 0.0045]].map(([r, y]) => [r!, foot + y!] as [number, number]), saucerMat);
  // Pushed out into three soft corners, one towards you.
  const pos = saucer.geometry.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const k = 1 + 0.14 * Math.cos(3 * Math.atan2(pos.getX(i), pos.getZ(i)));
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k);
  }
  saucer.geometry.computeVertexNormals();
  return g;
}

// --- The legendary pots: they move and give off their own light -----------------------------------------

const GLOW = { uT: { value: 0 } };

/** Soft round points that twinkle (`aPhase`), of a size and colour each. */
const sparkMaterial = (body: string): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: GLOW,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uT; attribute float aPhase; attribute float aSize; attribute vec3 aColour; varying vec3 vC; varying float vA;
      void main() { vec3 p = position; float a = 1.0; ${body}
        vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = aSize * 16.0 / -mv.z; vC = aColour; vA = a; }`,
    fragmentShader: `varying vec3 vC; varying float vA;
      void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vC * vA * (exp(-d * d * 5.0) + 0.25 * max(0.0, 1.0 - d)), 1.0); }`,
  });

function sparks(n: number, mat: THREE.ShaderMaterial, at: (i: number) => { p: [number, number, number]; size: number; colour: RGB }): THREE.Points {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const size = new Float32Array(n);
  const phase = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const s = at(i);
    pos.set(s.p, i * 3);
    col.set([s.colour[0] / 255, s.colour[1] / 255, s.colour[2] / 255], i * 3);
    size[i] = s.size;
    phase[i] = hash(i, 91);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aColour', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSize', new THREE.BufferAttribute(size, 1));
  g.setAttribute('aPhase', new THREE.BufferAttribute(phase, 1));
  const points = new THREE.Points(g, mat);
  points.frustumCulled = false;
  return points;
}

let universeMats: { star: THREE.ShaderMaterial; ring: THREE.MeshStandardMaterial; moon: THREE.MeshStandardMaterial } | undefined;
/** Little Universe: stars twinkle on the glaze, a gold ring of dust turns about the pot and a small moon goes round. */
function universe(p: Pot3): THREE.Object3D {
  universeMats ??= {
    star: sparkMaterial('a = 0.25 + 0.75 * pow(0.5 + 0.5 * sin(uT * (0.8 + aPhase * 1.8) + aPhase * 40.0), 3.0);'),
    ring: new THREE.MeshStandardMaterial({ color: 0xd9b25c, metalness: 1, roughness: 0.25, emissive: 0x5a3f10 }),
    moon: new THREE.MeshStandardMaterial({ color: 0xd8dbe6, roughness: 0.9, emissive: 0x3a4466 }),
  };
  const m = universeMats;
  const root = new THREE.Group();
  const foot = p.outer[0]![1];
  root.add(sparks(150, m.star, (i) => {
    const y = foot * (0.08 + hash(i, 3) * 0.84);
    const r = outerRadiusAt(p.outer, y) + 0.003;
    const a = hash(i, 7) * Math.PI * 2;
    return { p: [Math.cos(a) * r, y, Math.sin(a) * r], size: 0.5 + hash(i, 11) ** 4 * 2.2, colour: hash(i, 13) > 0.8 ? [255, 214, 150] : [190, 216, 255] };
  }));
  const orbit = new THREE.Group();
  orbit.position.y = foot * 0.5;
  orbit.rotation.set(0.3, 0, 0.14);
  const spin = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.292, 0.0028, 8, 160), m.ring);
  ring.rotation.x = Math.PI / 2;
  spin.add(sparks(240, m.star, (i) => {
    const a = hash(i, 17) * Math.PI * 2;
    const r = 0.264 + hash(i, 19) * 0.06;
    return { p: [Math.cos(a) * r, (hash(i, 23) - 0.5) * 0.008, Math.sin(a) * r], size: 0.35 + hash(i, 29) * 0.5, colour: [255, 206, 122] };
  }));
  const moon = new THREE.Mesh(new THREE.SphereGeometry(0.02, 24, 16), m.moon);
  orbit.add(ring, spin, moon);
  root.add(orbit);
  root.userData.tick = (t: number): void => {
    GLOW.uT.value = t;
    spin.rotation.y = t * 0.22;
    moon.position.set(Math.cos(t * 0.5) * 0.345, 0, Math.sin(t * 0.5) * 0.345);
  };
  return root;
}

let currentMats: { veins: THREE.ShaderMaterial; mote: THREE.ShaderMaterial } | undefined;
/** Living Current: veins of light flow up the dark stone in pulses, and motes rise from the rim. */
function livingCurrent(p: Pot3): THREE.Object3D {
  currentMats ??= {
    veins: new THREE.ShaderMaterial({
      uniforms: GLOW,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // Whole multiples of the angle, so the veins meet round the pot.
      fragmentShader: `uniform float uT; varying vec3 vP;
        void main() {
          float a = atan(vP.z, vP.x); float h = vP.y * 3.4;
          float v1 = abs(sin(a * 4.0 + sin(h * 6.0 + a * 3.0) * 1.7 + h * 2.0));
          float v2 = abs(sin(a * 7.0 - sin(h * 9.0 - a * 2.0) * 2.2 - h * 4.0));
          float line = pow(1.0 - v1, 9.0) + 0.55 * pow(1.0 - v2, 14.0);
          float pulse = 0.22 + 0.9 * pow(0.5 + 0.5 * sin(h * 7.0 - uT * 2.0 + a), 5.0);
          vec3 c = mix(vec3(0.05, 0.85, 0.75), vec3(1.0, 0.78, 0.3), clamp(h + 1.0, 0.0, 1.0));
          gl_FragColor = vec4(c * line * pulse * smoothstep(0.0, 0.06, -vP.y) * 1.5, 1.0);
        }`,
    }),
    mote: sparkMaterial('float f = fract(aPhase + uT * (0.05 + aPhase * 0.05)); p.y += f * 0.34; p.x += sin(uT * 0.9 + aPhase * 30.0) * 0.018 * f; p.z += cos(uT * 0.7 + aPhase * 50.0) * 0.018 * f; a = sin(f * 3.14159);'),
  };
  const m = currentMats;
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.LatheGeometry(p.outer.slice(1).map(([r, y]) => new THREE.Vector2(r + 0.0015, y)), 144), m.veins));
  const rim = p.outer[p.outer.length - 1]![0];
  root.add(sparks(46, m.mote, (i) => {
    const a = hash(i, 31) * Math.PI * 2;
    const r = rim * (0.92 + hash(i, 37) * 0.2);
    return { p: [Math.cos(a) * r, -0.03, Math.sin(a) * r], size: 0.6 + hash(i, 41) * 1.2, colour: hash(i, 43) > 0.5 ? [90, 240, 210] : [255, 206, 110] };
  }));
  root.userData.tick = (t: number): void => {
    GLOW.uT.value = t;
  };
  return root;
}

let emberMats: { cracks: THREE.ShaderMaterial; ember: THREE.ShaderMaterial } | undefined;
/** Ember Heart: molten cracks that breathe under black basalt, embers rising off them. */
function emberHeart(p: Pot3): THREE.Object3D {
  emberMats ??= {
    cracks: new THREE.ShaderMaterial({
      uniforms: GLOW,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // Cracks are where neighbouring cells of a 3D grid of points are equally near, so they meet all round.
      fragmentShader: `uniform float uT; varying vec3 vP;
        vec3 h3(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
        void main() {
          vec3 q = vP * 15.0 + 0.35 * sin(vP.yzx * 41.0); vec3 i = floor(q); vec3 f = fract(q);
          float a = 8.0, b = 8.0;
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
            vec3 g = vec3(float(x), float(y), float(z)); float d = length(g + h3(i + g) - f);
            if (d < a) { b = a; a = d; } else if (d < b) b = d;
          }
          float line = pow(1.0 - smoothstep(0.0, 0.14, b - a), 2.0);
          float beat = 0.55 + 0.45 * pow(0.5 + 0.5 * sin(uT * 1.5 + vP.y * 9.0), 3.0);
          float low = clamp(-vP.y * 3.6, 0.0, 1.0);
          vec3 c = mix(vec3(0.9, 0.12, 0.02), vec3(1.0, 0.62, 0.12), low);
          gl_FragColor = vec4(c * (line * 1.7 + 0.07 * low) * beat * smoothstep(0.0, 0.04, -vP.y), 1.0);
        }`,
    }),
    ember: sparkMaterial('float f = fract(aPhase + uT * (0.09 + aPhase * 0.08)); p.y += f * 0.36; p.x += sin(uT * 1.3 + aPhase * 40.0) * 0.022 * f; p.z += cos(uT * 1.1 + aPhase * 60.0) * 0.022 * f; a = sin(f * 3.14159) * (0.6 + 0.4 * sin(uT * 9.0 + aPhase * 90.0));'),
  };
  const m = emberMats;
  const root = new THREE.Group();
  root.add(new THREE.Mesh(new THREE.LatheGeometry(p.outer.slice(1).map(([r, y]) => new THREE.Vector2(r + 0.0015, y)), 144), m.cracks));
  root.add(sparks(70, m.ember, (i) => {
    const y = p.outer[0]![1] * (0.1 + hash(i, 47) * 0.8);
    const r = outerRadiusAt(p.outer, y) + 0.012;
    const a = hash(i, 53) * Math.PI * 2;
    return { p: [Math.cos(a) * r, y, Math.sin(a) * r], size: 0.5 + hash(i, 59) * 1.1, colour: hash(i, 61) > 0.6 ? [255, 190, 70] : [255, 100, 30] };
  }));
  root.userData.tick = (t: number): void => {
    GLOW.uT.value = t;
  };
  return root;
}

/** Ember Heart's body: charred basalt, pitted. */
function basalt(): Pot3['surface'] {
  return (a, h, inside) => {
    const m = wrapFbm(a, h * 5, 9);
    const pit = softDot(a, h * DOT_Y, 240, 0.12, 67);
    const c = mulc([34, 27, 26], 0.6 + m * 0.85 - pit * 0.3);
    return { c: inside ? mulc(c, 0.7) : c, z: 0.3 + m * 0.6 - pit * 0.3, r: 0.8 };
  };
}

/** Little Universe's glaze: deep night, faint clouds of violet and teal, dust of silver stars. */
function nightSky(): Pot3['surface'] {
  return (a, h, inside) => {
    const cloud = Math.max(0, wrapFbm(a, h * 2.5, 4) - 0.42) * 2.4;
    const other = Math.max(0, wrapFbm(a + 0.37, h * 3.5, 6) - 0.5) * 2.6;
    let c = mix([10, 12, 32], [88, 44, 128], Math.min(1, cloud));
    c = mix(c, [24, 108, 132], Math.min(1, other) * 0.8);
    const star = softDot(a, h * DOT_Y, 380, 0.09, 61);
    if (star > 0.1 && !inside) return { c: mix(c, [232, 236, 255], star), z: 0.55, r: 0.2, m: 0.6, g: 1 };
    return { c: inside ? mulc(c, 0.6) : c, z: 0.5, r: 0.1, g: 1 };
  };
}

/** Living Current's body: black river stone, faintly mottled. */
function blackStone(): Pot3['surface'] {
  return (a, h, inside) => {
    const m = wrapFbm(a, h * 4, 8);
    const c = mulc([22, 25, 28], 0.7 + m * 0.7);
    return { c: inside ? mulc(c, 0.7) : c, z: 0.45 + m * 0.15, r: 0.3, g: 0.5 };
  };
}

/** Kintsugi: a glazed pot broken and mended with gold along the cracks. */
function kintsugi(body: RGB): Pot3['surface'] {
  return (a, h, inside) => {
    const jag = (wrapNoise(a, h * 14, 18) - 0.5) * 0.035;
    const crack = Math.min(
      Math.abs(a - 0.1 - (h - 0.5) * 0.16 + jag),
      Math.abs(a - 0.93 + (h - 0.5) * 0.1 - jag),
      Math.abs(a - 0.62 + (h - 0.5) * 0.22 + jag),
      h > 0.45 ? 1 : Math.abs(a - 0.86 + h * 0.2 + jag),
      a > 0.18 && a < 0.62 ? Math.abs(h - 0.48 - Math.sin(a * 17) * 0.09 + jag * 2) / 6 : 1,
    );
    if (crack < 0.008 && !inside) return { c: [255, 208, 110], z: 0.75, r: 0.38, m: 0.85 };
    const c = mulc(body, 0.93 + wrapFbm(a, h * 4, 7) * 0.14 - softDot(a, h * DOT_Y, 400, 0.06, 15) * 0.3);
    return { c: inside ? mulc(c, 0.7) : c, z: 0.5, r: 0.16, g: 1 };
  };
}

/** Fluted: upright rounded ribs standing out of the wall, under a single glaze that thins on their crests. */
function fluted(glazed: RGB, crest: RGB): Pot3['surface'] {
  return (a, h, inside) => {
    const rib = h < 0.07 || h > 0.9 ? 0.5 : Math.abs(Math.sin(a * Math.PI * 36));
    const c = mix(mulc(glazed, 0.88 + wrapFbm(a, h * 4, 6) * 0.2), crest, Math.max(0, rib - 0.8) * 3);
    return { c: inside ? mulc(c, 0.7) : c, z: 0.15 + rib * 0.8, r: 0.22, g: 0.8 };
  };
}

/** Hand-beaten metal: overlapping hammer dimples that catch the light one by one. */
function hammered(bright: RGB, dull: RGB): Pot3['surface'] {
  return (a, h, inside) => {
    const row = Math.floor(h * 13);
    const across = a * 44 + (row % 2) * 0.5;
    const d = Math.hypot((across - Math.floor(across) - 0.5) * 1.3, h * 13 - row - 0.5);
    const c = mix(bright, dull, Math.min(1, Math.max(0, d - 0.35) * 1.4 + Math.max(0, wrapFbm(a, h * 3, 4) - 0.5)));
    return { c: inside ? mulc(c, 0.5) : c, z: 0.3 + Math.min(0.6, d) * 0.6, r: 0.24 + Math.max(0, d - 0.5) * 0.3, m: inside ? 0.6 : 1 };
  };
}

/** Hand-made families stray a little from true; metal, wood and weave are made true. */
/** How far a family's surface relief really stands out of the wall (geometry, not only shading): weave and staves. */
const RELIEF: Record<string, number> = { Studio: 0.0075, Fluted: 0.007, Woven: 0.004, Wood: 0.0016, Stone: 0.001, Terracotta: 0.0005, Concrete: 0.0005, Painted: 0.0003 };
const WOBBLE: Record<string, number> = { Terracotta: 0.012, Concrete: 0.005, Glazed: 0.008, Painted: 0.009, Stone: 0.006 };

const pot = (family: string, name: string, outer: Profile, surface: Pot3['surface'], o: { lip?: number; depth?: number; bump?: number; wobble?: number; rarity?: Pot3['rarity']; live?: Pot3['live']; liner?: Pot3['liner']; bare?: boolean; square?: number; floor?: number; crown?: number; warp?: Pot3['warp']; dress?: Pot3['dress']; shell?: boolean; flare?: number; girth?: (y: number) => number; segs?: number } = {}): Pot3 => ({
  family, name, outer, surface, lip: o.lip ?? 0.02, depth: o.depth ?? 0.035, bump: o.bump ?? 1.2, wobble: o.wobble ?? WOBBLE[family] ?? 0, rarity: o.rarity, live: o.live, liner: o.liner, bare: o.bare, square: o.square, floor: o.floor, crown: o.crown, warp: o.warp, dress: o.dress, shell: o.shell, flare: o.flare, girth: o.girth, segs: o.segs,
});

export const POTS3: readonly Pot3[] = [
  pot('Terracotta', 'Classic', SHAPES.flowerpot, clay([160, 90, 62], [210, 140, 104], 1), { bump: 0.8 }),
  pot('Terracotta', 'Long tom', SHAPES.longTom, clay([148, 80, 56], [200, 124, 88], 0.6), { bump: 1 }),
  pot('Terracotta', 'Pale pan', SHAPES.pan, clay([196, 136, 98], [234, 184, 140], 0.8), { bump: 1 }),
  pot('Concrete', 'Egg', SHAPES.egg, concrete([226, 220, 208], [168, 164, 156]), { lip: 0.022, bump: 1.6 }),
  pot('Concrete', 'Charcoal', SHAPES.cylinder, concrete([96, 98, 100], [62, 64, 66]), { lip: 0.028, bump: 1.6 }),
  pot('Concrete', 'Sand cone', SHAPES.cone, concrete([206, 188, 160], [164, 146, 120]), { lip: 0.024, bump: 1.6 }),
  pot('Glazed', 'Cream crosses', SHAPES.viridi, glaze([240, 234, 206], [222, 214, 182], [196, 150, 112], { pattern: crossBand, speckle: 0.004 }), { lip: 0.025, depth: 0.04, bump: 0.8 }),
  pot('Glazed', 'Celadon', SHAPES.vase, glaze([196, 228, 210], [98, 152, 138], [190, 160, 130], { crackle: 0.14 }), { lip: 0.014, bump: 0.6 }),
  pot('Glazed', 'Cobalt', SHAPES.bulb, glaze([240, 242, 242], [226, 230, 232], [200, 176, 150], { pattern: cobaltWave }), { lip: 0.015, bump: 0.4 }),
  pot('Glazed', 'Ink drip', SHAPES.straight, glaze([38, 40, 46], [24, 26, 30], [170, 120, 90], { pattern: inkDrip }), { lip: 0.015, bump: 0.4 }),
  pot('Glazed', 'Oatmeal', SHAPES.cup, glaze([228, 216, 190], [196, 178, 148], [176, 120, 86], { speckle: 0.025 }), { lip: 0.018, bump: 0.6 }),
  pot('Painted', 'Cream and grey', SHAPES.cup, brushed([232, 226, 210], [138, 136, 128], [150, 88, 70]), { lip: 0.018, bump: 1.5 }),
  pot('Painted', 'Sage and clay', SHAPES.egg, brushed([200, 210, 186], [120, 140, 112], [170, 100, 70]), { lip: 0.02, bump: 1.5 }),
  pot('Stone', 'Granite', SHAPES.trough, granite([150, 146, 142]), { lip: 0.03, depth: 0.03, bump: 1 }),
  pot('Stone', 'Sandstone', SHAPES.bowl, sandstone([226, 196, 152], [176, 132, 92]), { lip: 0.026, depth: 0.03, bump: 1.6 }),
  pot('Metal', 'Brass', SHAPES.urn, metal([226, 186, 104], [120, 90, 50], null), { lip: 0.012, bump: 0.3 }),
  pot('Metal', 'Copper', SHAPES.bulb, metal([226, 136, 96], [110, 62, 44], null), { lip: 0.012, bump: 0.5 }),
  pot('Metal', 'Zinc', SHAPES.cylinder, metal([196, 200, 204], [130, 134, 138], null, { spangle: true }), { lip: 0.01, bump: 0.3 }),
  pot('Woven', 'Basket', SHAPES.basket, woven([206, 168, 112], [142, 106, 64], false), { lip: 0.02, depth: 0.03, bump: 2.4 }),
  pot('Woven', 'Seagrass coil', SHAPES.bowl, woven([182, 170, 120], [112, 100, 64], true), { lip: 0.024, depth: 0.03, bump: 2.4 }),
  pot('Wood', 'Oak barrel', SHAPES.barrel, wood([196, 150, 100], [118, 80, 50], true), { lip: 0.018, bump: 1.4 }),
  pot('Wood', 'Teak bowl', SHAPES.turned, wood([176, 112, 66], [104, 60, 34], false), { lip: 0.02, depth: 0.03, bump: 0.8 }),
  // Ten more (owner 2026-12-10). Added at the end so saved pot numbers keep pointing at the same pot.
  pot('Terracotta', 'Rose clay', SHAPES.bowl, clay([176, 104, 88], [222, 156, 136], 0.7), { lip: 0.022, depth: 0.03, bump: 1 }),
  pot('Terracotta', 'Dark fired', SHAPES.straight, clay([112, 62, 46], [156, 96, 70], 0.3), { lip: 0.018, bump: 1 }),
  pot('Concrete', 'Moss trough', SHAPES.trough, concrete([170, 174, 158], [124, 132, 112]), { lip: 0.03, depth: 0.03, bump: 1.6 }),
  pot('Glazed', 'Ochre', SHAPES.egg, glaze([214, 168, 76], [176, 124, 48], [184, 150, 118], { crackle: 0.1 }), { lip: 0.018, bump: 0.6 }),
  pot('Glazed', 'Midnight', SHAPES.wide, glaze([44, 58, 96], [26, 34, 62], [176, 140, 110], { speckle: 0.012 }), { lip: 0.016, depth: 0.03, bump: 0.5 }),
  pot('Glazed', 'Blush', SHAPES.cup, glaze([236, 196, 188], [214, 164, 156], [196, 150, 124], { speckle: 0.006 }), { lip: 0.016, bump: 0.6 }),
  pot('Painted', 'Clay and white', SHAPES.bulb, brushed([240, 236, 228], [184, 110, 80], [164, 96, 70]), { lip: 0.018, bump: 1.5 }),
  pot('Stone', 'Slate', SHAPES.cylinder, granite([84, 88, 94]), { lip: 0.028, bump: 1 }),
  pot('Metal', 'Verdigris', SHAPES.vase, metal([196, 150, 110], [96, 70, 52], [96, 156, 136]), { lip: 0.012, bump: 0.5 }),
  pot('Woven', 'Rattan', SHAPES.longTom, woven([150, 104, 62], [90, 58, 32], false), { lip: 0.02, depth: 0.03, bump: 2.4 }),
  // Three more terracotta designs (2026-12-11), at the end so saved pot numbers keep their pots.
  pot('Terracotta', 'Rolled rim', SHAPES.rolled, clay([168, 98, 70], [216, 150, 112], 0.8), { lip: 0.026, bump: 0.8 }),
  pot('Terracotta', 'Bellied', SHAPES.bellied, clay([152, 92, 68], [204, 142, 108], 0.5), { lip: 0.016, bump: 0.8 }),
  pot('Terracotta', 'Bonsai dish', SHAPES.dish, clay([138, 84, 64], [184, 126, 96], 0.4), { lip: 0.014, depth: 0.024, bump: 0.8 }),
  // Ten more (owner 2026-12-14), at the end so saved pot numbers keep their pots. Designs are proposals.
  pot('Concrete', 'Terrazzo', SHAPES.drum, terrazzo([226, 220, 210], [[176, 92, 70], [58, 74, 80], [214, 164, 90], [120, 140, 118]]), { lip: 0.022, bump: 0.3 }),
  pot('Stone', 'White marble', SHAPES.pedestal, marble([234, 232, 228], [112, 114, 122]), { lip: 0.02, depth: 0.03, bump: 0.2 }),
  pot('Stone', 'Black marble', SHAPES.tall, marble([34, 34, 38], [206, 196, 170]), { lip: 0.02, bump: 0.2 }),
  pot('Terracotta', 'Sgraffito', SHAPES.bellied, sgraffito([52, 40, 36], [180, 104, 72]), { lip: 0.018, bump: 1.6 }),
  pot('Painted', 'Banded stoneware', SHAPES.tulip, stripes([[74, 56, 46], [186, 150, 112], [230, 220, 196], [122, 146, 150], [230, 220, 196]]), { lip: 0.016, bump: 0.6 }),
  pot('Glazed', 'Tenmoku', SHAPES.tulip, tenmoku([22, 18, 18], [156, 82, 36], [112, 136, 170]), { lip: 0.016, bump: 0.5 }),
  pot('Glazed', 'Mosaic', SHAPES.drum, mosaic([[38, 108, 128], [66, 148, 156], [28, 70, 108], [128, 184, 172]], [216, 208, 190]), { lip: 0.022, bump: 1.6, wobble: 0 }),
  pot('Glazed', 'Kintsugi', SHAPES.viridi, kintsugi([44, 52, 66]), { lip: 0.022, depth: 0.04, bump: 0.8 }),
  pot('Fluted', 'Jade flutes', SHAPES.pedestal, fluted([70, 132, 112], [178, 214, 190]), { lip: 0.018, depth: 0.03, bump: 1 }),
  pot('Metal', 'Hammered bronze', SHAPES.drum, hammered([198, 146, 92], [92, 64, 44]), { lip: 0.012, bump: 1.2 }),
  // Kaden's Pot and two more mosaics (owner 2026-12-14), at the end like the rest.
  pot('Woven', "Kaden's Pot", SHAPES.seagrass, kadens(), { lip: 0.024, depth: 0.04, bump: 2.6, wobble: 0.042, rarity: 'Very rare', live: kadensTrim }),
  pot('Glazed', 'Wave mosaic', SHAPES.cup, mosaic([[10, 40, 104], [0, 112, 176], [246, 244, 232], [70, 188, 196]], [172, 164, 148], waves), { lip: 0.022, bump: 1.6, wobble: 0 }),
  pot('Glazed', 'Diamond mosaic', SHAPES.straight, mosaic([[150, 52, 28], [248, 236, 206], [14, 30, 46], [238, 168, 36]], [110, 100, 90], diamonds, 72, 16, 0), { lip: 0.022, bump: 1.6, wobble: 0 }),
  // The two legendary pots (owner 2026-12-14): very rare, and alive with their own light. Designs are proposals.
  pot('Legendary', 'Little Universe', SHAPES.orb, nightSky(), { lip: 0.018, depth: 0.035, bump: 0.3, wobble: 0, rarity: 'Legendary', live: universe }),
  pot('Legendary', 'Living Current', SHAPES.tulip, blackStone(), { lip: 0.016, bump: 0.8, wobble: 0, rarity: 'Legendary', live: livingCurrent }),
  // Evan's Pot (owner 2026-12-14). Very rare like Kaden's (a proposal).
  pot('Glazed', "Evan's Pot", SHAPES.bowlDeep, evans(), { lip: 0.016, depth: 0.19, bump: 1.4, wobble: 0, rarity: 'Very rare', live: evansTrim, liner: { r: 0.181, soil: -0.008, top: 0.034 }, bare: true }),
  pot('Terracotta', 'Squat urn', SHAPES.squatUrn, clay([196, 120, 76], [232, 168, 122], 0.35), { lip: 0.018, bump: 0.6, wobble: 0 }),
  pot('Oddity', 'Old boot', SHAPES.boot, bootLeather(), { lip: 0.022, depth: 0.04, bump: 1.6, wobble: 0, rarity: 'Very rare', live: (p) => bootParts(p.outer[0]![1]) }),
  // Square pots (owner 2026-12-14).
  pot('Concrete', 'Cube', SHAPES.cube, concrete([196, 192, 184], [142, 140, 134]), { lip: 0.026, bump: 1.6, wobble: 0, square: 10 }),
  pot('Terracotta', 'Square planter', SHAPES.taperBox, clay([168, 98, 70], [216, 150, 112], 0.6), { lip: 0.024, bump: 0.8, wobble: 0, square: 7 }),
  pot('Glazed', 'White square', SHAPES.cube, glaze([238, 236, 230], [224, 222, 214], [190, 160, 130], { speckle: 0.004 }), { lip: 0.018, bump: 0.5, wobble: 0, square: 7 }),
  pot('Glazed', 'Navy square', SHAPES.taperBox, glaze([36, 52, 92], [20, 28, 54], [176, 140, 110], { speckle: 0.01 }), { lip: 0.018, bump: 0.5, wobble: 0, square: 6 }),
  pot('Wood', 'Planter box', SHAPES.cube, wood([184, 132, 84], [108, 72, 44], false), { lip: 0.024, bump: 1.4, wobble: 0, square: 12 }),
  // A third legendary pot (owner kept it, 2026-12-14).
  pot('Legendary', 'Ember Heart', SHAPES.drum, basalt(), { lip: 0.02, depth: 0.035, bump: 1.6, wobble: 0, rarity: 'Legendary', live: emberHeart, bare: true }),
  // A robot, and six from the owner's photos (2026-12-14). Their rarity is not decided.
  pot('Oddity', 'Tin robot', SHAPES.cylinder, metal([170, 186, 198], [112, 124, 136], null), { lip: 0.016, bump: 0.6, wobble: 0, live: odd.robot }),
  pot('Studio', 'Carved lilac', SHAPES.carved, odd.driftwood(), { lip: 0.034, depth: 0.05, bump: 1.9, wobble: 0, square: 5, bare: true, warp: handBuilt }),
  pot('Glazed', 'Rainbow mosaic', SHAPES.collared, odd.rainbowTiles(), { lip: 0.022, bump: 2, wobble: 0, bare: true }),
  pot('Oddity', 'Smiley rocker', SHAPES.smiley, odd.cream(), { lip: 0.016, bump: 0.15, wobble: 0, bare: true, floor: -0.51, live: odd.smileyRocker, girth: (y) => odd.wallAt(SHAPES.smiley, y) }),
  pot('Oddity', 'Takeout box', SHAPES.carton, odd.cardboard(), { lip: 0.007, depth: 0.03, bump: 0.4, wobble: 0, square: 22, bare: true, crown: 0.072, flare: 0.026, live: odd.takeout }),
  pot('Fluted', 'Split slats', SHAPES.slatted, odd.olivePrint(), { lip: 0.014, bump: 0.5, wobble: 0, bare: true, live: odd.splitRibs, girth: odd.slatReach }),
  pot('Metal', 'Brass on a stand', SHAPES.goblet, odd.brushedBrass(), { lip: 0.008, depth: 0.03, bump: 0.2, wobble: 0, floor: -0.66, live: odd.brassStand }),
  // The owner's picture and list (2026-12-14). Names are proposals; rarity is not decided.
  pot('Stone', 'Mossy hollow', pic.PICTURE_SHAPES.rock, pic.mossStone(), { lip: 0.055, bump: 1.4, wobble: 0, bare: true, warp: pic.weathered, girth: (y) => odd.wallAt(pic.PICTURE_SHAPES.rock, y) * 1.14 }),
  pot('Studio', 'Stacked rings', pic.PICTURE_SHAPES.rings, pic.speckled([222, 204, 176]), { lip: 0.024, bump: 0.8, wobble: 0, bare: true, girth: (y) => odd.wallAt(pic.PICTURE_SHAPES.rings, y) }),
  pot('Studio', 'Wonky ruffle', pic.PICTURE_SHAPES.ruffle, pic.speckled([230, 214, 188], 0.6), { lip: 0.02, bump: 0.9, wobble: 0, bare: true, warp: pic.ruffled, crown: 0.09, flare: 0.06 }),
  pot('Glass', 'Glass bubble', pic.PICTURE_SHAPES.bubble, pic.glassSkin(), { lip: 0.008, depth: 0.243, bump: 0, wobble: 0, bare: true, shell: true, dress: pic.glassy, live: pic.terrarium, girth: (y) => odd.wallAt(pic.PICTURE_SHAPES.bubble, y) }),
  pot('Metal', 'Old tin', pic.PICTURE_SHAPES.tin, pic.oldTin(), { lip: 0.007, depth: 0.03, bump: 0.9, wobble: 0, warp: pic.leaning, live: pic.tinRibs }),
  pot('Oddity', 'Stone cat', pic.PICTURE_SHAPES.cat, pic.speckled([216, 204, 180], 0.7), { lip: 0.018, bump: 1.4, wobble: 0, floor: -0.34, warp: pic.eared, crown: 0.085, flare: 0.01, live: pic.catParts, girth: (y) => odd.wallAt(pic.PICTURE_SHAPES.cat, y) }),
  pot('Stone', 'Crater', pic.PICTURE_SHAPES.crag, pic.crag(), { lip: 0.05, bump: 0.7, wobble: 0, bare: true, segs: 480, warp: pic.craggy, crown: 0.012, flare: 0.04, girth: (y) => odd.wallAt(pic.PICTURE_SHAPES.crag, y) * 1.3 }),
  pot('Glazed', 'Rose hourglass', pic.PICTURE_SHAPES.hourglass, pic.rose(), { lip: 0.02, depth: 0.035, bump: 0.3, wobble: 0.006, bare: true }),
  pot('Concrete', 'Concrete column', pic.PICTURE_SHAPES.column, pic.aggregate(), { lip: 0.028, depth: 0.04, bump: 2, wobble: 0, square: 14, bare: true, warp: pic.slotted }),
  pot('Oddity', 'Garden wellie', pic.PICTURE_SHAPES.wellie, pic.rubber(), { lip: 0.012, depth: 0.04, bump: 0.6, wobble: 0, bare: true, warp: pic.booted, live: pic.bootLoop, girth: (y) => Math.max(odd.wallAt(pic.PICTURE_SHAPES.wellie, y), pic.bootReach(y)?.[0] ?? 0) }),
];

export const POT_FAMILIES: readonly string[] = [...new Set(POTS3.map((p) => p.family))];

// --- Building one -------------------------------------------------------------------------------------

/** The pot: a lathe from the foot round the rim and down the inside to the soil, with its painted maps. */
export function potMesh(p: Pot3): PotBuilt {
  const rim = p.outer[p.outer.length - 1]!;
  const rimR = rim[0];
  const inR = rimR - p.lip;
  const soilY = -p.depth;
  // The inner wall keeps a wall's thickness inside the outside everywhere (a pot that narrows below its rim,
  // like the urn, had its inner wall and soil poking out through the neck).
  const inner = (y: number, r: number): number => Math.min(r, outerRadiusAt(p.outer, y) - p.lip * 0.8);
  // Over the rim: a rounded top with real thickness, then down the inner wall to below the soil.
  // A foot ring under a flat-bottomed pot: the base is recessed, the pot stands on a narrow ring.
  const flat = p.outer[0]![0] === 0 && p.outer[1]![1] === p.outer[0]![1];
  const fy = p.outer[0]![1];
  const fr = p.outer[1]![0];
  const under: [number, number][] = flat
    ? [[0, fy + 0.006], [fr * 0.74, fy + 0.006], [fr * 0.8, fy + 0.0015], [fr * 0.86, fy], ...p.outer.slice(1).map(([r, y]) => [r, y] as [number, number])]
    : p.outer.map(([r, y]) => [r, y] as [number, number]);
  const raw: [number, number][] = [
    ...under,
    // A rounded rim (a soft half-round, not a flat cap), its crest a little nearer the outside.
    ...[0.2, 0.4, 0.6, 0.8].map((t): [number, number] => [rimR - p.lip * t, Math.sin(Math.PI * Math.pow(t, 0.85)) * Math.min(0.008, p.lip * 0.32)]),
  ];
  const wallBottom = soilY - 0.012;
  for (let k = 0; k <= (p.shell ? -1 : 6); k++) {
    const y = -0.004 + (wallBottom + 0.004) * (k / 6);
    raw.push([inner(y, inR * (1 - 0.015 * (k / 6))), y]);
  }
  const lens = [0];
  for (let i = 1; i < raw.length; i++) lens.push(lens[i - 1]! + Math.hypot(raw[i]![0] - raw[i - 1]![0], raw[i]![1] - raw[i - 1]![1]));
  const total = lens[lens.length - 1]!;
  const outsideEnd = lens[under.length - 1]! / total;
  const N = p.family === 'Woven' ? 240 : 120; // enough rings to round every woven row
  const pts: THREE.Vector2[] = [];
  for (let k = 0; k <= N; k++) {
    const s = (k / N) * total;
    let i = 1;
    while (i < lens.length - 1 && lens[i]! < s) i++;
    const f = (s - lens[i - 1]!) / Math.max(1e-6, lens[i]! - lens[i - 1]!);
    pts.push(new THREE.Vector2(raw[i - 1]![0] + (raw[i]![0] - raw[i - 1]![0]) * f, raw[i - 1]![1] + (raw[i]![1] - raw[i - 1]![1]) * f));
  }
  const footY = p.outer[0]![1];

  const cached = potMaterials.get(p);
  const mat = cached ?? paintPot(p, pts, N, outsideEnd, footY);
  if (!cached) {
    // The photographed surface under the painted one, each family with its own set and settings (metal, weave
    // and wood keep their own; a glaze takes only a faint trace, for depth and small flaws).
    const layer = p.bare ? undefined : LAYERS[p.family];
    const k = POTS3.indexOf(p);
    if (layer) addLayer(mat, { a: layer.set, dials: layer.dials, coords: 'uv', repeat: potRepeat(p), offset: { value: new THREE.Vector2((k * 0.618) % 1, (k * 0.377) % 1) } });
  }
  potMaterials.set(p, mat);
  // Whole repeats round the pot, the same world scale up it (the lathe's v runs over the whole profile).
  const tile = (LAYERS[p.family]?.dials ?? DIALS.terracotta).tile.value;
  potRepeat(p).value.set(repeatsRound(Math.PI * 2 * rimR, tile), total / tile);
  const built = finishPot(p, pts, mat, soilY, inner(soilY, inR), footY, rimR, outsideEnd, inner, inR);
  p.dress?.(built.mesh.material as THREE.MeshPhysicalMaterial, built.mesh);
  if (p.live) built.mesh.add(p.live(p));
  return { ...built, footY: p.floor ?? built.footY, top: p.crown ?? built.top };
}

/** The hand-made stray from true at a point (a: round the pot 0..1, y: height): a radius multiplier. */
function wobbleAt(p: Pot3, a: number, y: number): number {
  if (p.wobble <= 0) return 1;
  const seed = POTS3.indexOf(p) * 1.37;
  const n = wrapNoise(a + seed, y * 4 + seed, 2.2) - 0.5 + 0.25 * Math.cos(a * Math.PI * 4 + seed + y * 6);
  return 1 + n * p.wobble;
}

/** The boot's leg: worn brown leather, creased at the ankle, two stitched seams. */
function bootLeather(): Pot3['surface'] {
  return (a, h, inside) => {
    if (inside) return { c: [44, 30, 22], z: 0.5, r: 0.9 };
    const grain = wrapNoise(a, h * 9, 70);
    const fold = h < 0.55 ? Math.sin(h * 90 + wrapNoise(a, h * 3, 6) * 9) * Math.max(0, 1 - Math.abs(h - 0.34) / 0.2) : 0;
    const scuff = Math.max(0, wrapFbm(a, h * 3, 6) - 0.56) * 2.4;
    let c = mulc([68, 46, 32], 0.82 + wrapFbm(a + 0.3, h * 2, 4) * 0.36 + grain * 0.14 + fold * 0.16);
    c = mix(c, [150, 120, 92], Math.min(0.6, scuff));
    const seam = Math.min(Math.abs(h - 0.86), Math.abs(h - 0.12));
    if (seam < 0.012) c = (a * 150) % 1 < 0.6 && seam < 0.005 ? [170, 140, 100] : mulc(c, 0.6);
    return { c, z: 0.4 + grain * 0.12 + fold * 0.3 - (seam < 0.012 ? 0.15 : 0), r: 0.55 + scuff * 0.2 };
  };
}

/**
 * A slab-built pot is never true: the walls swell and dent, the rim rises and dips, one corner of the foot sits
 * higher. Outside and inside move together.
 */
function handBuilt(v: THREE.Vector3, footY: number): void {
  const angle = Math.atan2(v.z, v.x);
  const turn = angle / (Math.PI * 2) + 0.5;
  const up = Math.max(0, Math.min(1, (v.y - footY) / -footY));
  const swell = (wrapNoise(turn, up * 2.2, 5) - 0.5) * 0.06 + (wrapNoise(turn + 0.3, up * 1.4, 17) - 0.5) * 0.006;
  const k = 1 + swell * Math.min(1, up * 4 + 0.35);
  const wave = (wrapNoise(turn, 0.3, 9) - 0.5) * 0.018 + (wrapNoise(turn + 0.5, 0.8, 14) - 0.5) * 0.003;
  // A notch torn out of the foot under the maker's mark.
  const lift = Math.sqrt(Math.max(0, 1 - ((angle - 0.45) / 0.3) ** 2)) * 0.024 * Math.max(0, 1 - up * 9);
  v.set(v.x * k, v.y + wave * up ** 4 + lift, v.z * k);
}

/** Every vertex through the pot's warp; normals are remade so what it shapes catches the light. */
function warpLathe(geo: THREE.BufferGeometry, rows: number, segs: number, footY: number, warp: NonNullable<Pot3['warp']>): void {
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (Math.hypot(v.x, v.z) < 0.05) continue;
    warp(v, footY);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  // The lathe's first and last columns are the same points: give them one normal, or a seam shows.
  const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
  for (let j = 0; j < rows; j++) {
    const [a, b] = [j, segs * rows + j];
    const n = new THREE.Vector3(nor.getX(a) + nor.getX(b), nor.getY(a) + nor.getY(b), nor.getZ(a) + nor.getZ(b)).normalize();
    nor.setXYZ(a, n.x, n.y, n.z);
    nor.setXYZ(b, n.x, n.y, n.z);
  }
}

/** A square pot's sides sit a little inside the round profile, its corners a little outside. */
const SQUARE_SIDE = 0.9;
/** How it is turned in the room, so two faces show. */
const SQUARE_TURN = 0.4;

/** A square pot's radius at an angle (radians, as atan2(z, x)) as a multiple of the round profile's. */
export function squareAt(p: Pot3, angle: number): number {
  const n = p.square;
  if (!n) return 1;
  return SQUARE_SIDE / (Math.abs(Math.cos(angle - SQUARE_TURN)) ** n + Math.abs(Math.sin(angle - SQUARE_TURN)) ** n) ** (1 / n);
}

/** The outside's radius at a height (the profile runs from the foot up to the rim). */
export function outerRadiusAt(outer: Profile, y: number): number {
  let best = outer[outer.length - 1]![0];
  for (let i = 1; i < outer.length; i++) {
    const [r0, y0] = outer[i - 1]!;
    const [r1, y1] = outer[i]!;
    if ((y >= y0 && y <= y1) || (y >= y1 && y <= y0)) {
      const t = Math.abs(y1 - y0) < 1e-9 ? 0 : (y - y0) / (y1 - y0);
      // Where the profile crosses this height more than once (a rim that rolls), the narrowest counts.
      best = Math.min(best, r0 + (r1 - r0) * t);
    }
  }
  return best;
}

const LAYERS: Record<string, { set: SetId; dials: LayerDials }> = {
  Terracotta: { set: SETS.terracotta, dials: DIALS.terracotta },
  Concrete: { set: SETS.concreteFine, dials: DIALS.concrete },
  Stone: { set: SETS.stone, dials: DIALS.stone },
  Painted: { set: SETS.ceramic, dials: DIALS.ceramic },
  Glazed: { set: SETS.ceramic, dials: DIALS.glaze },
  Studio: { set: SETS.ceramic, dials: DIALS.ceramic },
  Fluted: { set: SETS.ceramic, dials: DIALS.glaze },
};
const repeats = new Map<Pot3, { value: THREE.Vector2 }>();
function potRepeat(p: Pot3): { value: THREE.Vector2 } {
  let r = repeats.get(p);
  if (!r) repeats.set(p, (r = { value: new THREE.Vector2(1, 1) }));
  return r;
}

/** Painted once per pot (1536 x 768, soft dots, so it stays smooth up close) and kept. */
const potMaterials = new Map<Pot3, THREE.MeshPhysicalMaterial>();

function paintPot(p: Pot3, pts: THREE.Vector2[], N: number, outsideEnd: number, footY: number): THREE.MeshPhysicalMaterial {
  // Paint the four maps in one pass (rows follow the lathe's v).
  const W = 1536;
  const H = 768;
  const canvases = [0, 1, 2].map(() => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d')!;
    return { c, g, img: g.createImageData(W, H) };
  });
  const [colour, relief, orm] = canvases as [typeof canvases[0], typeof canvases[0], typeof canvases[0]];
  for (let y = 0; y < H; y++) {
    const v = 1 - (y + 0.5) / H;
    // Height of this row, between profile points (rounding to the nearest point banded the texture into steps).
    const kf = Math.max(0, Math.min(N, v * N));
    const k0 = Math.min(N - 1, Math.floor(kf));
    const py = pts[k0]!.y + (pts[k0 + 1]!.y - pts[k0]!.y) * (kf - k0);
    const inside = v > outsideEnd + 0.004;
    const onRimTop = v > outsideEnd - 0.01 && !inside;
    const hh = Math.max(0, Math.min(1, (py - footY) / -footY));
    // How far down the inner wall (0 at the rim, 1 at the soil).
    const down = inside ? Math.max(0, Math.min(1, -py / (p.depth + 0.012))) : 0;
    for (let x = 0; x < W; x++) {
      const a = x / W;
      // Over the rim and down the inside the height keeps counting on (a fixed row smeared into stripes).
      const s = p.surface(a, onRimTop || inside ? 1 + (v - outsideEnd) * 2.5 : hh, inside);
      let c = s.c;
      if (inside) c = mulc(c, 1 - down * 0.6);
      else if (onRimTop) c = mulc(c, 1.08);
      else c = mulc(c, 0.9 + Math.min(1, hh * 4) * 0.1);
      const i = (y * W + x) * 4;
      colour.img.data[i] = Math.max(0, Math.min(255, c[0]));
      colour.img.data[i + 1] = Math.max(0, Math.min(255, c[1]));
      colour.img.data[i + 2] = Math.max(0, Math.min(255, c[2]));
      colour.img.data[i + 3] = 255;
      const z = Math.max(0, Math.min(255, s.z * 255));
      relief.img.data[i] = relief.img.data[i + 1] = relief.img.data[i + 2] = z;
      relief.img.data[i + 3] = 255;
      // R glaze (clearcoat), G roughness, B metal.
      orm.img.data[i] = (s.g ?? 0) * 255;
      orm.img.data[i + 1] = Math.max(0, Math.min(255, s.r * 255));
      orm.img.data[i + 2] = (s.m ?? 0) * 255;
      orm.img.data[i + 3] = 255;
    }
  }
  const tex = (o: typeof colour, srgb: boolean): THREE.CanvasTexture => {
    o.g.putImageData(o.img, 0, 0);
    const t = new THREE.CanvasTexture(o.c);
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  // The relief as a normal map: it blends smoothly between texels when seen up close (a bump map's slopes
  // are flat steps per texel, which looked pixelated near the camera).
  {
    const hgt = relief.img.data;
    const nrm = new Uint8ClampedArray(hgt.length);
    const k = 5 * p.bump;
    for (let y = 0; y < H; y++) {
      const yu = Math.max(0, y - 1);
      const yd = Math.min(H - 1, y + 1);
      for (let x = 0; x < W; x++) {
        const xl = (x - 1 + W) % W;
        const xr = (x + 1) % W;
        const dx = (hgt[(y * W + xr) * 4]! - hgt[(y * W + xl) * 4]!) / 510;
        const dy = (hgt[(yu * W + x) * 4]! - hgt[(yd * W + x) * 4]!) / 510;
        let nx = -dx * k;
        let ny = -dy * k;
        let nz = 1;
        const l = Math.hypot(nx, ny, nz);
        nx /= l;
        ny /= l;
        nz /= l;
        const i = (y * W + x) * 4;
        nrm[i] = (nx * 0.5 + 0.5) * 255;
        nrm[i + 1] = (ny * 0.5 + 0.5) * 255;
        nrm[i + 2] = (nz * 0.5 + 0.5) * 255;
        nrm[i + 3] = 255;
      }
    }
    relief.img.data.set(nrm);
  }
  const ormTex = tex(orm, false);
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex(colour, true),
    normalMap: tex(relief, false),
    roughness: 1,
    roughnessMap: ormTex,
    metalness: 1,
    metalnessMap: ormTex,
    clearcoat: 1,
    clearcoatMap: ormTex,
    clearcoatRoughness: 0.1,
  });
  return mat;
}

/** A built pot; `wall` is the inner wall's radius at an angle (radians, as atan2(z, x)) and height, wobble included. */
export interface PotBuilt { top: number; mesh: THREE.Mesh; soilY: number; soilR: number; footY: number; rimR: number; wall: (angle: number, y: number) => number }

function finishPot(p: Pot3, pts: THREE.Vector2[], mat: THREE.Material, soilY: number, inR: number, footY: number, rimR: number, outsideEnd: number, inner: (y: number, r: number) => number, topR: number): PotBuilt {
  // Woven pots get more segments round, so the weave can stand out of the wall.
  const segs = p.segs ?? (p.family === 'Studio' ? 480 : p.family === 'Woven' ? 264 : p.family === 'Fluted' ? 288 : 144);
  const geo = new THREE.LatheGeometry(pts, segs);
  const relief = RELIEF[p.family] ?? 0;
  if (relief > 0) {
    // Real relief on the outside: the surface's own height pushes the wall out (weave, staves, grain), fading out
    // at the foot and below the rim so the silhouette's edges stay clean. Normals stay the lathe's; the normal
    // map shades the detail.
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const v = uv.getY(i);
      if (v > outsideEnd - 0.012) continue;
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const rr = Math.hypot(x, z);
      if (rr < 1e-4) continue;
      const h = Math.max(0, Math.min(1, (pos.getY(i) - footY) / -footY));
      const fade = Math.min(1, h / 0.05) * Math.min(1, (outsideEnd - 0.012 - v) / 0.02);
      const k = 1 + ((p.surface(uv.getX(i), h, false).z - 0.5) * relief * fade) / rr;
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
  }
  if (p.square) {
    const n = p.square;
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    const nor = geo.getAttribute('normal') as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      // The lathe's own turn at this vertex (its points on the axis have no angle of their own).
      const angle = Math.atan2(z, x);
      const k = squareAt(p, angle);
      // The normal of the pushed-out wall: the square's own outward direction, keeping the profile's slope.
      const nx = nor.getX(i);
      const nz = nor.getZ(i);
      const flat = Math.hypot(nx, nz);
      if (flat > 1e-4) {
        const out = Math.sign(nx * Math.cos(angle) + nz * Math.sin(angle)) || 1;
        const c = Math.cos(angle - SQUARE_TURN);
        const s = Math.sin(angle - SQUARE_TURN);
        const unitR = (Math.abs(c) ** n + Math.abs(s) ** n) ** (1 / n);
        const gc = (Math.sign(c) * Math.abs(c) ** (n - 1)) / unitR ** (n - 1);
        const gs = (Math.sign(s) * Math.abs(s) ** (n - 1)) / unitR ** (n - 1);
        const gx = gc * Math.cos(SQUARE_TURN) - gs * Math.sin(SQUARE_TURN);
        const gz = gc * Math.sin(SQUARE_TURN) + gs * Math.cos(SQUARE_TURN);
        v.set(gx * flat * out, nor.getY(i) * SQUARE_SIDE, gz * flat * out).normalize();
        nor.setXYZ(i, v.x, v.y, v.z);
      }
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
  }
  if (p.wobble > 0) {
    // Hand-made: the wall strays a little from true, slowly round the pot and up it (a soft oval, a lean, a
    // swell), the same for the outside and inside so the wall keeps its thickness. Normals stay the lathe's
    // (the change is far too small to light differently, and recomputing them would show the seam).
    const pos = geo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const k = wobbleAt(p, Math.atan2(z, x) / (Math.PI * 2) + 0.5, pos.getY(i));
      pos.setX(i, x * k);
      pos.setZ(i, z * k);
    }
  }
  if (p.warp) warpLathe(geo, pts.length, segs, footY, p.warp);
  const mesh = new THREE.Mesh(geo, mat);
  // Both sides of the wall block the light (by default only back faces do, so a closed pot looked hollow to
  // the light and the soil's crumbs cast shadows out through it).
  mat.shadowSide = THREE.DoubleSide;
  mesh.castShadow = mesh.receiveShadow = true;
  // As built in potMesh: the inner wall narrows 1.5% from the rim down to below the soil.
  const taper = (y: number): number => 1 - 0.015 * Math.max(0, Math.min(1, (y + 0.004) / (soilY - 0.012 + 0.004)));
  const bent = new THREE.Vector3();
  const wall = (angle: number, y: number): number => {
    const at = (h: number): number => inner(h, topR * taper(h)) * wobbleAt(p, angle / (Math.PI * 2) + 0.5, h) * squareAt(p, angle);
    if (!p.warp) return at(y);
    // Where the warp takes the wall, the soil follows. A warp may lift the wall too, so look for the height that
    // ends up here (or the soil takes a wider, higher part's radius and shows through).
    let from = y;
    for (let i = 0; ; i++) {
      const r = at(from);
      p.warp(bent.set(Math.cos(angle) * r, from, Math.sin(angle) * r), footY);
      if (i === 6) return Math.hypot(bent.x, bent.z);
      from += (y - bent.y) * 0.7;
    }
  };
  const l = p.liner;
  if (l) return { mesh, soilY: l.soil, soilR: l.r, footY, rimR, wall: () => l.r, top: l.top };
  return { mesh, soilY, soilR: inR * 0.985, footY, rimR, wall, top: 0.009 };
}
