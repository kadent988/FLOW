/**
 * Pots for the plant demo (owner 2026-12-09: "the pots need to be much better, give them visual depth,
 * texture, and different materials. add variants of the same kinds of pots"; pictures: a cream pot with grey
 * brush bands and a clay foot; a pale speckled concrete egg pot). Proposals.
 *
 * Eight materials, each with variants (shape and colour). Every pot is a lathe (foot, wall, a rim with real
 * thickness, the inner wall down to the soil) with four painted maps made in one pass: colour, relief,
 * roughness / metal / glaze. Shared finish: the inner wall darkens towards the soil, the rim's edge is worn
 * a little lighter, the foot a little darker.
 */
import * as THREE from 'three';
import { addLayer, DIALS, repeatsRound, SETS, type LayerDials, type SetId } from './MaterialLibrary.js';
import { hash, mix, mulc, softDot, vnoise, vnoise3, wrapFbm, wrapNoise } from './TreeLook3D.js';

type RGB = readonly [number, number, number];
type Profile = readonly (readonly [number, number])[];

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

/** Hand-made families stray a little from true; metal, wood and weave are made true. */
/** How far a family's surface relief really stands out of the wall (geometry, not only shading): weave and staves. */
const RELIEF: Record<string, number> = { Woven: 0.004, Wood: 0.0016, Stone: 0.001, Terracotta: 0.0005, Concrete: 0.0005, Painted: 0.0003 };
const WOBBLE: Record<string, number> = { Terracotta: 0.012, Concrete: 0.005, Glazed: 0.008, Painted: 0.009, Stone: 0.006 };

const pot = (family: string, name: string, outer: Profile, surface: Pot3['surface'], o: { lip?: number; depth?: number; bump?: number; wobble?: number } = {}): Pot3 => ({
  family, name, outer, surface, lip: o.lip ?? 0.02, depth: o.depth ?? 0.035, bump: o.bump ?? 1.2, wobble: o.wobble ?? WOBBLE[family] ?? 0,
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
  for (let k = 0; k <= 6; k++) {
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
    const layer = LAYERS[p.family];
    const k = POTS3.indexOf(p);
    if (layer) addLayer(mat, { a: layer.set, dials: layer.dials, coords: 'uv', repeat: potRepeat(p), offset: { value: new THREE.Vector2((k * 0.618) % 1, (k * 0.377) % 1) } });
  }
  potMaterials.set(p, mat);
  // Whole repeats round the pot, the same world scale up it (the lathe's v runs over the whole profile).
  const tile = (LAYERS[p.family]?.dials ?? DIALS.terracotta).tile.value;
  potRepeat(p).value.set(repeatsRound(Math.PI * 2 * rimR, tile), total / tile);
  return finishPot(p, pts, mat, soilY, inner(soilY, inR), footY, rimR, outsideEnd, inner, inR);
}

/** The hand-made stray from true at a point (a: round the pot 0..1, y: height): a radius multiplier. */
function wobbleAt(p: Pot3, a: number, y: number): number {
  if (p.wobble <= 0) return 1;
  const seed = POTS3.indexOf(p) * 1.37;
  const n = wrapNoise(a + seed, y * 4 + seed, 2.2) - 0.5 + 0.25 * Math.cos(a * Math.PI * 4 + seed + y * 6);
  return 1 + n * p.wobble;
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
export interface PotBuilt { mesh: THREE.Mesh; soilY: number; soilR: number; footY: number; rimR: number; wall: (angle: number, y: number) => number }

function finishPot(p: Pot3, pts: THREE.Vector2[], mat: THREE.Material, soilY: number, inR: number, footY: number, rimR: number, outsideEnd: number, inner: (y: number, r: number) => number, topR: number): PotBuilt {
  // Woven pots get more segments round, so the weave can stand out of the wall.
  const segs = p.family === 'Woven' ? 264 : 144;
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
  const mesh = new THREE.Mesh(geo, mat);
  // Both sides of the wall block the light (by default only back faces do, so a closed pot looked hollow to
  // the light and the soil's crumbs cast shadows out through it).
  mat.shadowSide = THREE.DoubleSide;
  mesh.castShadow = mesh.receiveShadow = true;
  // As built in potMesh: the inner wall narrows 1.5% from the rim down to below the soil.
  const taper = (y: number): number => 1 - 0.015 * Math.max(0, Math.min(1, (y + 0.004) / (soilY - 0.012 + 0.004)));
  const wall = (angle: number, y: number): number => inner(y, topR * taper(y)) * wobbleAt(p, angle / (Math.PI * 2) + 0.5, y);
  return { mesh, soilY, soilR: inR * 0.985, footY, rimR, wall };
}
