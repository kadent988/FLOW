/**
 * BREATHE's low-poly models (owner 2026-12-15: stylized game assets, not the plant room's plants): pines, firs,
 * round broadleaf trees (green and autumn), blossom trees, birches, palms, acacias, bushes (some flowering or
 * fruiting), grass and dry grass, reeds, flowers, ferns, rocks, mossy boulders and clouds. All built
 * here from a few shapes made irregular (jittered icosahedra, tapered prisms, ragged cones, bent blades), each
 * kind in a few variants, flat shaded with baked vertex colours (darker underneath, lighter on top).
 *
 * Every vertex carries `aTint`: 1 for living green parts, which take the instance's colour (dry to green as it
 * grows) and sway in the wind, 0 for wood, stone and petals. Sizes are world units (the planet is 10 round).
 */
import * as THREE from 'three';
import { addCloudShade, type CloudField } from './Clouds.js';
import { hash3, type Kind } from './World.js';

type V = [number, number, number];
type RGB = [number, number, number];

/** Variants of each kind. */
export const VARIANTS: Readonly<Record<Kind, number>> = { willow: 2, baobab: 2, jungle: 6, cactus: 3, succulent: 3, broadleaf: 3, waterfall: 2, moss: 2, lily: 2, pine: 3, fir: 3, oak: 5, birch: 2, blossom: 3, palm: 2, acacia: 2, bush: 6, grass: 2, drygrass: 2, reeds: 2, flower: 6, fern: 2, rock: 4, boulder: 3, cypress: 2, lavender: 2, coral: 4 };

export interface Model {
  kind: Kind;
  variant: number;
  near: THREE.BufferGeometry;
  /** A lighter mesh for distance (null: the kind is not drawn past `nearDist`). */
  far: THREE.BufferGeometry | null;
  /** The near mesh with simpler leaf clumps and petals, for the middle distance (null: no lighter than near). */
  mid: THREE.BufferGeometry | null;
  nearDist: number;
  farDist: number;
  shadow: boolean;
}

const lin = (hex: number): RGB => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A seeded random stream. */
function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Collects flat-shaded triangles with colours and a tint flag. */
class Mesher {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  readonly tint: number[] = [];

  tri(a: V, b: V, c: V, ca: RGB, cb: RGB = ca, cc: RGB = ca, t = 0): void {
    // A zero-size face (a flattened or pointed shape) has no normal: flat shading would light it as NaN.
    const e = cross3([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    if (Math.hypot(e[0], e[1], e[2]) < 1e-9) return;
    this.pos.push(...a, ...b, ...c);
    this.col.push(...ca, ...cb, ...cc);
    this.tint.push(t, t, t);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.tint, 1));
    g.computeVertexNormals();
    g.computeBoundingSphere();
    return g;
  }
}

const icoCache = new Map<number, Float32Array>();
const ico = (detail: number): Float32Array => {
  let p = icoCache.get(detail);
  if (!p) {
    p = new THREE.IcosahedronGeometry(1, detail).attributes.position!.array as Float32Array;
    icoCache.set(detail, p);
  }
  return p;
};

/**
 * A lumpy blob: an icosahedron with each corner pushed in or out (the same corner always by the same amount, so
 * faces still meet), squashed, shaded dark underneath and light on top. `flat`: cut off below (a cloud's base).
 */
/** While building the middle-distance copies: every blob at the lowest detail (shortcut: one flag, not a parameter through every model). */
let LOW = false;
function blob(m: Mesher, c: V, r: number, o: { squash?: number; detail?: number; seed: number; colour: RGB; top?: RGB; jag?: number; t?: number; flat?: number }): void {
  const p = ico(LOW ? 0 : o.detail ?? 1);
  const jag = o.jag ?? 0.3;
  const sq = o.squash ?? 1;
  const top = o.top ?? shade(o.colour, 1.3);
  const vert = (i: number): { v: V; c: RGB } => {
    const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
    const k = 1 + jag * (hash3(Math.round(x * 1000), Math.round(y * 1000), Math.round(z * 1000), o.seed) - 0.5);
    let yy = y * k * sq;
    if (o.flat !== undefined) yy = Math.max(yy, -o.flat);
    const light = Math.max(0, Math.min(1, y * 0.5 + 0.5));
    return { v: [c[0] + x * k * r, c[1] + yy * r, c[2] + z * k * r], c: mixc(shade(o.colour, 0.62), top, light) };
  };
  for (let i = 0; i < p.length; i += 9) {
    const a = vert(i), b = vert(i + 3), d = vert(i + 6);
    m.tri(a.v, b.v, d.v, a.c, b.c, d.c, o.t ?? 1);
  }
}

/** A tapered prism from a to b (a trunk or branch), slightly irregular round its sides. */
function prism(m: Mesher, a: V, b: V, r0: number, r1: number, sides: number, colour: RGB, seed: number, t = 0): void {
  const d: V = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const len = Math.hypot(...d) || 1;
  const u: V = [d[0] / len, d[1] / len, d[2] / len];
  const ref: V = Math.abs(u[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const n = norm3(cross3(u, ref));
  const bi = cross3(u, n);
  const ring = (p: V, r: number, k: number): V => {
    const ang = (k / sides) * Math.PI * 2 + seed;
    const j = 1 + 0.18 * (hash3(k, seed * 7, 3) - 0.5);
    return [p[0] + (n[0] * Math.cos(ang) + bi[0] * Math.sin(ang)) * r * j, p[1] + (n[1] * Math.cos(ang) + bi[1] * Math.sin(ang)) * r * j, p[2] + (n[2] * Math.cos(ang) + bi[2] * Math.sin(ang)) * r * j];
  };
  for (let k = 0; k < sides; k++) {
    const a0 = ring(a, r0, k), a1 = ring(a, r0, k + 1), b0 = ring(b, r1, k), b1 = ring(b, r1, k + 1);
    const lo = shade(colour, 0.75), hi = colour;
    m.tri(a0, a1, b1, lo, lo, hi, t);
    m.tri(a0, b1, b0, lo, hi, hi, t);
  }
}

/** A ragged cone (a pine's tier): a jittered, drooping ring of points and a tip, with an underside. */
function cone(m: Mesher, base: V, r: number, h: number, sides: number, seed: number, colour: RGB, tip: RGB): void {
  const ring: V[] = [];
  for (let k = 0; k < sides; k++) {
    const a = (k / sides) * Math.PI * 2 + seed * 0.7 + (hash3(k, seed, 1) - 0.5) * 0.5;
    const rr = r * (0.82 + 0.36 * hash3(k, seed, 2));
    ring.push([base[0] + Math.cos(a) * rr, base[1] - h * (0.08 + 0.1 * hash3(k, seed, 4)), base[2] + Math.sin(a) * rr]);
  }
  const apex: V = [base[0] + (hash3(seed, 1, 1) - 0.5) * r * 0.15, base[1] + h, base[2] + (hash3(seed, 2, 2) - 0.5) * r * 0.15];
  const under: V = [base[0], base[1] + h * 0.12, base[2]];
  const low = shade(colour, 0.7);
  for (let k = 0; k < sides; k++) {
    const p = ring[k]!, q = ring[(k + 1) % sides]!;
    m.tri(p, q, apex, colour, colour, tip, 1);
    m.tri(q, p, under, low, low, shade(colour, 0.45), 1);
  }
}

/** A bent blade (grass, a leaf): base half-width w, length l along `up` leaning towards `lean`. */
function blade(m: Mesher, base: V, lean: V, l: number, w: number, colour: RGB, tip: RGB, segs: number): void {
  const side = norm3(cross3([0, 1, 0], lean[0] === 0 && lean[2] === 0 ? [1, 0, 0] : lean));
  let prevL: V | null = null, prevR: V | null = null;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const bend = t * t;
    const c: V = [base[0] + lean[0] * bend * l, base[1] + t * l * (1 - 0.3 * bend), base[2] + lean[2] * bend * l];
    const ww = w * (1 - t);
    const L: V = [c[0] - side[0] * ww, c[1], c[2] - side[2] * ww];
    const R: V = [c[0] + side[0] * ww, c[1], c[2] + side[2] * ww];
    if (prevL && prevR) {
      const c0 = mixc(colour, tip, (i - 1) / segs), c1 = mixc(colour, tip, t);
      // Both faces, so a blade shows from either side.
      m.tri(prevL, prevR, R, c0, c0, c1, 1);
      m.tri(prevL, R, prevR, c0, c1, c0, 1);
      if (i < segs || ww > 1e-5) {
        m.tri(prevL, R, L, c0, c1, c1, 1);
        m.tri(prevL, L, R, c0, c1, c1, 1);
      }
    }
    prevL = L;
    prevR = R;
  }
}

/** A limb splitting into smaller limbs (a real branching trunk); the tips, where leaves grow, are collected. */
function limbs(m: Mesher, from: V, dir: V, len: number, rad: number, depth: number, r: () => number, colour: RGB, far: boolean, spread: number, tips: V[], seed: number): void {
  const to: V = [from[0] + dir[0] * len, from[1] + dir[1] * len, from[2] + dir[2] * len];
  prism(m, from, to, rad, rad * 0.68, far ? 3 : 5, colour, seed);
  if (depth === 0) {
    tips.push(to);
    return;
  }
  const kids = depth >= 2 && !far ? 3 : 2;
  const turn = r() * Math.PI * 2;
  for (let k = 0; k < kids; k++) {
    const a = turn + (k / kids) * Math.PI * 2 + (r() - 0.5) * 0.6, s = spread * (0.75 + 0.5 * r());
    const d2 = norm3([dir[0] + Math.cos(a) * s, dir[1] * 0.75 + 0.28 + (r() - 0.5) * 0.2, dir[2] + Math.sin(a) * s]);
    limbs(m, to, d2, len * (0.6 + 0.2 * r()), rad * 0.62, depth - 1, r, colour, far, spread, tips, seed * 3 + k);
  }
}

/** A ragged leaf crown round limb tips: several lumpy clusters each (colours varying), not one smooth ball. */
function crown(m: Mesher, tips: V[], r: () => number, green: RGB, size: number, far: boolean, seed: number, top?: RGB, squash = 0.8): void {
  for (const [i, t] of tips.entries()) {
    const c = shade(green, 0.88 + 0.24 * r());
    blob(m, [t[0], t[1] + size * 0.3, t[2]], size * (0.9 + 0.3 * r()) * (far ? 1.15 : 1), { squash, detail: far ? 0 : 1, seed: seed * 31 + i, colour: c, top: top ? shade(top, 0.9 + 0.2 * r()) : undefined, jag: 0.45 });
    if (far) continue;
    for (let k = 0; k < 2; k++) {
      const a = r() * Math.PI * 2;
      blob(m, [t[0] + Math.cos(a) * size * 0.8, t[1] + size * (0.1 + 0.5 * r()), t[2] + Math.sin(a) * size * 0.8], size * (0.45 + 0.2 * r()), { squash, detail: 0, seed: seed * 53 + i * 3 + k, colour: shade(green, 0.85 + 0.3 * r()), top: top ? shade(top, 0.9 + 0.2 * r()) : undefined, jag: 0.55 });
    }
  }
}

/** One drooping evergreen bough: a flat, forked fan from the trunk out and down. */
function bough(m: Mesher, base: V, ang: number, len: number, droop: number, w: number, colour: RGB, tip: RGB): void {
  const dir: V = [Math.cos(ang), 0, Math.sin(ang)], side: V = [-dir[2], 0, dir[0]];
  const p1: V = [base[0] + dir[0] * len * 0.55, base[1] - droop * 0.25, base[2] + dir[2] * len * 0.55];
  const p2: V = [base[0] + dir[0] * len, base[1] - droop, base[2] + dir[2] * len];
  const a1: V = [p1[0] + side[0] * w, p1[1] + 0.006, p1[2] + side[2] * w], b1: V = [p1[0] - side[0] * w, p1[1] + 0.006, p1[2] - side[2] * w];
  const lo = shade(colour, 0.62);
  m.tri(base, a1, p2, colour, colour, tip, 1);
  m.tri(base, p2, b1, colour, tip, colour, 1);
  m.tri(base, p2, a1, lo, lo, lo, 1);
  m.tri(base, b1, p2, lo, lo, lo, 1);
}

/** A conifer: a trunk with tiers of drooping boughs round a small cone core, narrower towards the top. */
function conifer(m: Mesher, r: () => number, h: number, tiers: number, boughs: number, reach: number, droop: number, green: RGB, v: number): void {
  for (let i = 0; i < tiers; i++) {
    const k = i / (tiers - 1);
    const y = h * (0.16 + 0.74 * k);
    const len = reach * (1 - k * 0.78) + 0.02;
    const off = r() * 6.28;
    const g = shade(green, 0.85 + 0.25 * k);
    for (let b = 0; b < boughs; b++) bough(m, [0, y, 0], off + (b / boughs) * Math.PI * 2 + (r() - 0.5) * 0.4, len * (0.85 + 0.3 * r()), droop * len, len * 0.34, g, shade(green, 1.35));
    cone(m, [0, y - 0.01, 0], len * 0.45, h * 0.16, 5, v * 10 + i, shade(g, 0.9), shade(green, 1.2));
  }
  cone(m, [0, h * 0.88, 0], 0.025, h * 0.14, 4, v + 5, shade(green, 1.1), shade(green, 1.4));
}

// --- Kinds ---------------------------------------------------------------------------------------------

const PINE_GREENS = [0x2f5d3a, 0x3a6b3c, 0x2c5548].map(lin);
const FIR_GREENS = [0x24493f, 0x2d5446, 0x355a3a].map(lin);
/** Broadleaf crowns: three greens, then an autumn orange and a golden yellow. */
const LEAF_GREENS = [0x5f8f3e, 0x6f9b45, 0x4d7f3a, 0xc8732e, 0xd4a83a].map(lin);
const BLOSSOM = [0xf0a8c4, 0xf6d0de, 0xd98ad8].map(lin);
const BARK = lin(0x6b4a36);
const DARK_BARK = lin(0x4f382a);
const BIRCH_BARK = lin(0xd8d2c4);
const PALM_BARK = lin(0x8d6e4e);
const FLOWERS = [0xa77bd6, 0xf2c94c, 0xf4f1ea, 0xe97aa3, 0xe0523f, 0x5f86d8].map(lin);
const STONE = [0x8c8580, 0x9a948a, 0x7d7873, 0xa0907c].map(lin);

function pine(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(100 + v);
  const h = 0.55 + 0.15 * v;
  const green = PINE_GREENS[v % 3]!;
  if (far) {
    prism(m, [0, -0.03, 0], [0, h * 0.35, 0], 0.025, 0.018, 3, BARK, v);
    for (let i = 0; i < 2; i++) {
      const k = i / 2;
      cone(m, [0, h * (0.18 + 0.62 * k), 0], 0.17 * (1 - k * 0.62) * (0.9 + 0.2 * r()), h * (0.42 - k * 0.12), 5, v * 10 + i, shade(green, 0.9 + 0.15 * k), shade(green, 1.35));
    }
    return m.geometry();
  }
  prism(m, [0, -0.03, 0], [0, h * 0.92, 0], 0.026, 0.006, 5, BARK, v);
  conifer(m, r, h, 5 + (v % 3), 7, 0.2 + 0.03 * v, 0.3, green, v);
  return m.geometry();
}

/** A tall, narrow spruce: many short tiers stacked close, dark blue-green. */
function fir(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(150 + v);
  const h = 0.75 + 0.12 * v;
  const green = FIR_GREENS[v % 3]!;
  if (far) {
    prism(m, [0, -0.03, 0], [0, h * 0.2, 0], 0.02, 0.015, 3, DARK_BARK, v);
    for (let i = 0; i < 3; i++) cone(m, [0, h * (0.1 + 0.72 * (i / 3)), 0], 0.11 * (1 - (i / 3) * 0.75) * (0.9 + 0.2 * r()) + 0.02, h * (0.26 - (i / 3) * 0.05), 5, v * 17 + i, shade(green, 0.85 + 0.2 * (i / 3)), shade(green, 1.4));
    return m.geometry();
  }
  prism(m, [0, -0.03, 0], [0, h * 0.92, 0], 0.02, 0.005, 4, DARK_BARK, v);
  conifer(m, r, h, 8, 5, 0.12, 0.45, green, v);
  return m.geometry();
}

/** Round broadleaf trees: a trunk forking into branches, each ending in a cluster of lumpy leaf blobs. */
function oak(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(200 + v);
  const h = 0.3 + 0.03 * v;
  const tips: V[] = [];
  limbs(m, [0, -0.03, 0], norm3([(r() - 0.5) * 0.3, 1, (r() - 0.5) * 0.3]), h * 0.55, 0.034, far ? 1 : 2, r, v === 2 ? DARK_BARK : BARK, far, 0.75, tips, v + 1);
  const green = LEAF_GREENS[v % LEAF_GREENS.length]!;
  // Crowns of their own shapes: round, broad and low, tall and narrow.
  crown(m, tips, r, green, far ? 0.1 : 0.085, far, v, undefined, [0.8, 0.62, 1.05, 0.7, 0.92][v % 5]!);
  return m.geometry();
}

/** A flowering tree: the oak's shape, smaller, its crown pink or white blossom. */
function blossom(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(250 + v);
  const tips: V[] = [];
  limbs(m, [0, -0.03, 0], norm3([(r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4]), 0.15, 0.026, far ? 1 : 2, r, DARK_BARK, far, 0.8, tips, v + 2);
  const pink = BLOSSOM[v % BLOSSOM.length]!;
  crown(m, tips, r, pink, far ? 0.085 : 0.07, far, v + 4, mixc(pink, [1, 1, 1], 0.5), 0.75);
  return m.geometry();
}

/** Tall narrow trees with pale bark and small, high, airy crowns. */
function birch(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(300 + v);
  const h = 0.55 + 0.1 * v;
  const tips: V[] = [];
  limbs(m, [0, -0.03, 0], norm3([(r() - 0.5) * 0.12, 1, (r() - 0.5) * 0.12]), h * 0.62, 0.018, far ? 1 : 2, r, BIRCH_BARK, far, 0.32, tips, v + 3);
  const green = mixc(LEAF_GREENS[1]!, lin(0xa8b84a), 0.35 + 0.3 * v);
  crown(m, tips, r, green, far ? 0.07 : 0.058, far, v + 6, undefined, 1.25);
  return m.geometry();
}

/** A palm: a curving ringed trunk, a crown of long drooping fronds, a few coconuts. */
function palm(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(350 + v);
  const h = 0.7 + 0.1 * v;
  const lean = 0.18 + r() * 0.12;
  const segs = far ? 2 : 5;
  let prev: V = [0, -0.03, 0];
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const p: V = [lean * t * t, h * t, 0];
    prism(m, prev, p, 0.024 - 0.008 * t, 0.022 - 0.008 * t, far ? 3 : 5, i % 2 ? PALM_BARK : shade(PALM_BARK, 0.85), i);
    prev = p;
  }
  const green = mixc(LEAF_GREENS[1]!, lin(0x7cae4a), 0.3 * v);
  const fronds = far ? 5 : 8;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + r() * 0.3;
    const dir: V = [Math.cos(a), 0, Math.sin(a)];
    const side: V = [-dir[2], 0, dir[0]];
    const len = 0.3 + r() * 0.08;
    const n = far ? 3 : 6;
    let p: V = prev;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const q: V = [prev[0] + dir[0] * len * t, prev[1] + 0.08 * Math.sin(Math.PI * t * 0.9) - 0.12 * t * t, prev[2] + dir[2] * len * t];
      const w = 0.05 * Math.sin(Math.PI * Math.min(1, t * 1.1));
      const c = mixc(green, shade(green, 1.35), t);
      const mid: V = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.01, (p[2] + q[2]) / 2];
      // Wound to face up (seen from above).
      m.tri(p, [mid[0] + side[0] * w, mid[1], mid[2] + side[2] * w], q, c, shade(c, 1.1), c, 1);
      m.tri(p, q, [mid[0] - side[0] * w, mid[1], mid[2] - side[2] * w], c, c, shade(c, 1.1), 1);
      p = q;
    }
  }
  if (!far) for (let i = 0; i < 3; i++) blob(m, [prev[0] + Math.cos(i * 2.1) * 0.03, prev[1] - 0.03, prev[2] + Math.sin(i * 2.1) * 0.03], 0.018, { detail: 0, seed: i, colour: lin(0x6a4a2a), jag: 0.2, t: 0 });
  return m.geometry();
}

/** A weeping willow by the water: a short leaning trunk, a broad crown and long green curtains hanging to the ground. */
function willow(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(700 + v);
  const h = 0.36 + 0.05 * v;
  const top: V = [0.03, h, 0.02];
  prism(m, [0, -0.03, 0], top, 0.03, 0.02, far ? 3 : 5, BARK, v);
  const green = mixc(lin(0x86a548), lin(0x6f9a3e), 0.6 * v);
  blob(m, [top[0], h + 0.05, top[2]], 0.2, { squash: 0.6, detail: far ? 0 : 1, seed: v * 41, colour: green, jag: 0.35 });
  // The curtains: long hanging strands round the crown, longest at the outside.
  const n = far ? 8 : 22;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.3, d = 0.13 + r() * 0.08;
    const p: V = [top[0] + Math.cos(a) * d, h + 0.02 + r() * 0.04, top[2] + Math.sin(a) * d];
    const len = 0.16 + r() * 0.14;
    prism(m, p, [p[0] * 1.08, p[1] - len, p[2] * 1.08], far ? 0.03 : 0.022, 0.008, 3, shade(green, 0.85 + 0.25 * r()), v * 7 + i, 1);
  }
  return m.geometry();
}

/** A baobab: a huge bottle-shaped trunk, stubby branches at the top and a small, sparse crown. */
function baobab(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(720 + v);
  const h = 0.38 + 0.04 * v;
  const bark = lin(0x9a8574);
  prism(m, [0, -0.03, 0], [0, h * 0.55, 0], 0.075, 0.06, far ? 5 : 8, bark, v);
  prism(m, [0, h * 0.55, 0], [0, h, 0], 0.06, 0.035, far ? 4 : 7, bark, v + 1);
  const green = mixc(lin(0x6d8a3e), lin(0x8a9a48), 0.5 * v);
  const n = far ? 3 : 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r();
    const tip: V = [Math.cos(a) * 0.12, h + 0.06 + r() * 0.04, Math.sin(a) * 0.12];
    prism(m, [0, h - 0.01, 0], tip, 0.016, 0.008, 3, bark, v + i + 2);
    blob(m, [tip[0], tip[1] + 0.02, tip[2]], 0.05 + r() * 0.025, { squash: 0.5, detail: 0, seed: v * 17 + i, colour: green, jag: 0.4 });
  }
  return m.geometry();
}

/** A savanna acacia: a short trunk splitting into spreading limbs under a wide, flat crown. */
function acacia(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(380 + v);
  const h = 0.32;
  const fork: V = [0, h * 0.45, 0];
  prism(m, [0, -0.03, 0], fork, 0.026, 0.02, far ? 3 : 5, DARK_BARK, v);
  const green = mixc(lin(0x6f8a3a), lin(0x93a046), 0.5 * v);
  const limbs = 3;
  for (let i = 0; i < limbs; i++) {
    const a = (i / limbs) * Math.PI * 2 + r();
    const tip: V = [Math.cos(a) * 0.16, h, Math.sin(a) * 0.16];
    prism(m, fork, tip, 0.016, 0.009, far ? 3 : 4, DARK_BARK, v + i);
    blob(m, [tip[0], h + 0.04, tip[2]], 0.16, { squash: 0.28, detail: far ? 0 : 1, seed: v * 23 + i, colour: green, jag: 0.35 });
  }
  if (!far) blob(m, [0, h + 0.07, 0], 0.17, { squash: 0.25, detail: 1, seed: v * 29, colour: shade(green, 1.08), jag: 0.3 });
  return m.geometry();
}

/** A rainforest giant: a tall straight trunk on spreading roots, a broad layered canopy, vines hanging down. */
function jungle(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(450 + v);
  const h = [0.66, 0.82, 0.56][v % 3]! + 0.05 * Math.floor(v / 3);
  prism(m, [0, -0.03, 0], [0, h, 0], 0.034, 0.02, far ? 3 : 6, DARK_BARK, v);
  if (!far) for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r();
    prism(m, [Math.cos(a) * 0.07, -0.03, Math.sin(a) * 0.07], [0, 0.12, 0], 0.012, 0.006, 3, DARK_BARK, v + i);
  }
  const green = mixc(lin(0x2f6f2c), lin(0x3f7f2a), 0.2 * v);
  // Three silhouettes (world plan phase 7): a flat umbrella, a tall emergent with its crown in two tiers, a
  // rounded dome.
  const shape = v % 3;
  const n = far ? 3 : 6;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r();
    const d = i === 0 ? 0 : (shape === 2 ? 0.07 : 0.1) + r() * 0.05;
    const y = shape === 1 && i % 2 === 1 ? h * 0.72 : shape === 2 ? h - 0.04 + (i === 0 ? 0.08 : r() * 0.06) : h + 0.02 + r() * 0.05;
    const rad = (i === 0 ? 0.17 : 0.12) * (shape === 1 && i % 2 === 1 ? 0.75 : 1) * (far ? 1.25 : 1);
    blob(m, [Math.cos(a) * d, y, Math.sin(a) * d], rad, { squash: shape === 2 ? 0.85 : 0.5, detail: far ? 0 : 1, seed: v * 37 + i, colour: green, jag: 0.4 });
  }
  if (!far) for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2, d = 0.08 + r() * 0.08;
    const top: V = [Math.cos(a) * d, h - 0.02, Math.sin(a) * d];
    prism(m, top, [top[0], h - 0.12 - r() * 0.12, top[2]], 0.004, 0.003, 3, lin(0x4c7a2e), i, 1);
  }
  return m.geometry();
}

/** Desert plants: a tall cactus with arms, a cluster of flat pads, or a round barrel with a flower. */
function cactus(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(470 + v);
  const green = lin(v === 1 ? 0x6f9a4e : 0x4f7f45);
  if (v === 0) {
    const h = 0.2;
    prism(m, [0, -0.02, 0], [0, h, 0], 0.024, 0.02, far ? 4 : 7, green, v, 1);
    blob(m, [0, h, 0], 0.02, { detail: 0, seed: 3, colour: green, jag: 0.1 });
    for (const sgn of far ? [1] : [1, -1]) {
      const y = 0.07 + r() * 0.05;
      const out: V = [0.055 * sgn, y, 0];
      prism(m, [0, y, 0], out, 0.012, 0.012, 5, green, 2, 1);
      prism(m, out, [out[0], y + 0.06, 0], 0.013, 0.011, 5, green, 3, 1);
    }
  } else if (v === 1) {
    for (let i = 0; i < (far ? 2 : 5); i++) {
      const a = r() * Math.PI * 2, d = i === 0 ? 0 : 0.03;
      blob(m, [Math.cos(a) * d, 0.035 + i * 0.012, Math.sin(a) * d], 0.03, { squash: 1.2, detail: 0, seed: i + 9, colour: green, jag: 0.15, flat: 0.3 });
    }
  } else {
    blob(m, [0, 0.02, 0], 0.045, { squash: 0.85, detail: far ? 0 : 1, seed: 21, colour: green, top: shade(green, 1.2), jag: 0.12 });
    if (!far) blob(m, [0, 0.062, 0], 0.012, { detail: 0, seed: 5, colour: lin(0xe0608a), jag: 0.2, t: 0 });
  }
  return m.geometry();
}

/** Succulent rosettes: a spiky agave, a plump pink-tipped echeveria, an upright aloe with a flower spike. */
function succulent(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(480 + v);
  const green = lin(v === 0 ? 0x6f9a80 : v === 1 ? 0x8fb89a : 0x5f9a4f);
  const tip = lin(v === 0 ? 0xa8c8b0 : v === 1 ? 0xd89aa8 : 0xa8c870);
  const layers = far ? 1 : v === 1 ? 4 : 3;
  const per = v === 1 ? 7 : 8;
  const len = v === 0 ? 0.095 : v === 1 ? 0.04 : 0.085;
  const wid = v === 0 ? 0.012 : v === 1 ? 0.02 : 0.016;
  for (let L = 0; L < layers; L++) {
    const k = L / Math.max(1, layers - 1);
    const lift = (v === 2 ? 0.7 : 0.15) + (v === 2 ? 0.5 : 1.0) * k;
    const n = per - L;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + L * 0.7 + (r() - 0.5) * 0.3;
      const l = len * (1 - 0.35 * k) * (0.9 + 0.2 * r());
      const dir: V = [Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift)];
      const side: V = [-Math.sin(a), 0, Math.cos(a)];
      const b: V = [0, 0.004 + L * 0.006, 0];
      const mid: V = [dir[0] * l * 0.5, b[1] + dir[1] * l * 0.5 + 0.008, dir[2] * l * 0.5];
      const end: V = [dir[0] * l, b[1] + dir[1] * l, dir[2] * l];
      const w = wid * (1 - 0.3 * k);
      const bl: V = [side[0] * w * 0.5, b[1], side[2] * w * 0.5], br: V = [-side[0] * w * 0.5, b[1], -side[2] * w * 0.5];
      const ml: V = [mid[0] + side[0] * w, mid[1], mid[2] + side[2] * w], mr: V = [mid[0] - side[0] * w, mid[1], mid[2] - side[2] * w];
      const lo = shade(green, 0.72 + 0.2 * k), hi = mixc(green, tip, 0.35);
      m.tri(bl, br, mr, lo, lo, hi, 1);
      m.tri(bl, mr, ml, lo, hi, hi, 1);
      m.tri(ml, mr, end, hi, hi, tip, 1);
      m.tri(bl, mr, br, shade(lo, 0.6), shade(hi, 0.6), shade(lo, 0.6), 1);
      m.tri(bl, ml, mr, shade(lo, 0.6), shade(hi, 0.6), shade(hi, 0.6), 1);
      m.tri(ml, end, mr, shade(hi, 0.6), shade(tip, 0.6), shade(hi, 0.6), 1);
    }
  }
  if (v === 2 && !far) {
    prism(m, [0, 0.02, 0], [0.01, 0.15, 0], 0.003, 0.002, 3, lin(0x7a8a4a), 3, 1);
    for (let k = 0; k < 4; k++) blob(m, [0.01, 0.11 + k * 0.014, 0], 0.009, { detail: 0, seed: k, colour: lin(0xe86a2a), top: lin(0xf6b04a), jag: 0.3, t: 0 });
  }
  return m.geometry();
}

/** Rainforest understory: a fan of big arching leaves on stalks (banana-like, elephant-ear, or with a red bract). */
function broadleaf(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(520 + v);
  const green = lin(v === 1 ? 0x3f8f3a : 0x2f7f35), tip = lin(v === 1 ? 0x7fc060 : 0x6fb050);
  const n = far ? 4 : 6;
  const reach = v === 0 ? 0.17 : v === 1 ? 0.12 : 0.14;
  const wid = v === 1 ? 0.05 : 0.035;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const e = 0.75 - 0.45 * r();
    const l = reach * (0.8 + 0.4 * r());
    const dir: V = [Math.cos(a), 0, Math.sin(a)], side: V = [-dir[2], 0, dir[0]];
    // Stalk up and out, then the blade arching over and down.
    const s: V = [dir[0] * l * 0.35, l * 0.5 * Math.sin(e + 0.4), dir[2] * l * 0.35];
    if (!far) prism(m, [0, -0.01, 0], s, 0.004, 0.003, 3, lin(0x4a7a30), i, 1);
    const at = (t: number, drop: number): V => [s[0] + dir[0] * l * 0.7 * t, s[1] + l * 0.12 * Math.sin(Math.PI * t * 0.8) - drop * t * t, s[2] + dir[2] * l * 0.7 * t];
    const drop = l * (0.25 + 0.2 * r());
    const rings: [V, number][] = [[at(0, drop), 0], [at(0.25, drop), 0.7], [at(0.55, drop), 1], [at(0.8, drop), 0.65], [at(1, drop), 0]];
    const edge = (p: V, k: number, sgn: number): V => [p[0] + side[0] * wid * k * sgn, p[1], p[2] + side[2] * wid * k * sgn];
    for (let q = 0; q < rings.length - 1; q++) {
      const [p0, k0] = rings[q]!, [p1, k1] = rings[q + 1]!;
      const c0 = mixc(green, tip, q / 4), c1 = mixc(green, tip, (q + 1) / 4);
      const a0 = edge(p0, k0, 1), b0 = edge(p0, k0, -1), a1 = edge(p1, k1, 1), b1 = edge(p1, k1, -1);
      m.tri(a0, b0, b1, c0, c0, c1, 1);
      m.tri(a0, b1, a1, c0, c1, c1, 1);
      m.tri(a0, b1, b0, shade(c0, 0.6), shade(c1, 0.6), shade(c0, 0.6), 1);
      m.tri(a0, a1, b1, shade(c0, 0.6), shade(c1, 0.6), shade(c1, 0.6), 1);
    }
  }
  if (v === 2 && !far) for (let k = 0; k < 3; k++) blob(m, [0.01 * k, 0.1 + k * 0.025, 0], 0.016, { squash: 0.7, detail: 0, seed: k + 3, colour: lin(0xd4302a), top: lin(0xf2703a), jag: 0.3, t: 0 });
  return m.geometry();
}

/** Moss: low soft cushions over the ground, yellow-green on top. */
/** A cypress: a tall dark spindle of stacked ragged cones (Mediterranean). */
function cypress(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(800 + v);
  const h = 1.0 + 0.2 * v;
  const green = lin(v ? 0x3f6a45 : 0x2f5a3c);
  prism(m, [0, -0.03, 0], [0, h * 0.15, 0], 0.02, 0.016, 4, BARK, v);
  const n = far ? 2 : 4;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    cone(m, [0, h * (0.08 + 0.7 * k * 0.9), 0], 0.085 * (1 - k * 0.65) * (0.9 + 0.2 * r()), h * (far ? 0.55 : 0.34), far ? 5 : 6, v * 20 + i, shade(green, 0.85 + 0.2 * k), shade(green, 1.35));
  }
  return m.geometry();
}

/** Lavender: a low grey-green mound with many thin purple spikes (Mediterranean). */
function lavender(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(820 + v);
  const stem = lin(0x78905c), bloom = lin(v ? 0xc79ad8 : 0x8a62c4);
  blob(m, [0, 0.01, 0], 0.035, { squash: 0.55, detail: 0, seed: v, colour: lin(0x7f9a68), top: lin(0xa3bd88), jag: 0.2, t: 1 });
  const n = far ? 5 : 12;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = 0.005 + r() * 0.03, hgt = 0.07 + r() * 0.05;
    const base: V = [Math.cos(a) * d, 0.01, Math.sin(a) * d];
    const top: V = [Math.cos(a) * (d + 0.012), hgt, Math.sin(a) * (d + 0.012)];
    prism(m, base, [top[0], top[1] - 0.03, top[2]], 0.002, 0.0015, 3, stem, i, 1);
    prism(m, [top[0], top[1] - 0.03, top[2]], top, 0.006, 0.002, far ? 3 : 4, shade(bloom, 0.8 + 0.4 * r()), i, 0);
  }
  return m.geometry();
}

/** Coral on a warm sea's floor: branching fingers or a rounded brain, in reef colours. */
function coral(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(840 + v);
  const c = lin([0xe8798c, 0xf0a04a, 0xa66ac8, 0xf2d060][v % 4]!);
  if (v % 2 === 1) {
    blob(m, [0, 0.015, 0], 0.05, { squash: 0.55, detail: far ? 0 : 1, seed: v, colour: shade(c, 0.8), top: shade(c, 1.15), jag: 0.15, t: 0 });
    return m.geometry();
  }
  const n = far ? 4 : 7;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, lean = 0.25 + 0.4 * r(), hgt = 0.05 + 0.06 * r();
    const base: V = [Math.cos(a) * 0.01, -0.005, Math.sin(a) * 0.01];
    const top: V = [Math.cos(a) * lean * hgt * 1.6, hgt, Math.sin(a) * lean * hgt * 1.6];
    prism(m, base, top, 0.011, 0.006, 4, shade(c, 0.85 + 0.2 * r()), i, 0);
    blob(m, top, 0.01, { squash: 1, detail: 0, seed: i, colour: shade(c, 1.15), jag: 0.1, t: 0 });
  }
  return m.geometry();
}

function moss(v: number): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(490 + v);
  const c = lin(v ? 0x5f8a3a : 0x4f7a3c);
  for (let i = 0; i < 7; i++) {
    const a = r() * Math.PI * 2, d = r() * 0.055;
    blob(m, [Math.cos(a) * d, -0.004, Math.sin(a) * d], 0.02 + r() * 0.025, { squash: 0.3, detail: 0, seed: v * 11 + i, colour: shade(c, 0.85 + 0.3 * r()), top: mixc(c, lin(0xb8c860), 0.35 + 0.3 * r()), jag: 0.4 });
  }
  return m.geometry();
}

/** Lily pads floating on wetland pools, notched discs; the second kind with a pink flower. */
function lily(v: number): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(495 + v);
  const c = lin(0x4f8a3a);
  for (let i = 0; i < 3; i++) {
    const a = r() * Math.PI * 2, d = i === 0 ? 0 : 0.04 + r() * 0.02;
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    const rad = 0.022 + r() * 0.012;
    const seg = 9;
    const notch = r() * Math.PI * 2;
    for (let k = 0; k < seg; k++) {
      const a0 = notch + 0.35 + (k / seg) * (Math.PI * 2 - 0.35), a1 = notch + 0.35 + ((k + 1) / seg) * (Math.PI * 2 - 0.35);
      m.tri([cx, 0, cz], [cx + Math.cos(a1) * rad, 0, cz + Math.sin(a1) * rad], [cx + Math.cos(a0) * rad, 0, cz + Math.sin(a0) * rad], shade(c, 1.15), c, c, 1);
    }
  }
  if (v === 1) blob(m, [0, 0.008, 0], 0.012, { squash: 0.7, detail: 0, seed: 7, colour: lin(0xf0a0c0), top: lin(0xfff0f4), jag: 0.3, t: 0 });
  return m.geometry();
}

function bush(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(400 + v);
  const green = v === 5 ? mixc(lin(0x8a9a4a), lin(0x5f7a3a), 0.4) : mixc(LEAF_GREENS[v % 3]!, lin(0x2f5a33), 0.3);
  const n = far ? 3 : 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r();
    const d = i === 0 ? 0 : 0.04 + r() * 0.035;
    // Variant 4 an upright shrub, 5 a low spreading mat.
    const up = v === 4 ? 1.9 : v === 5 ? 0.55 : 1, out = v === 4 ? 0.7 : v === 5 ? 1.6 : 1;
    const c: V = [Math.cos(a) * d * out, (0.04 + r() * 0.035) * up, Math.sin(a) * d * out];
    // Bare stems into each clump, so the shrub has structure and gaps.
    if (!far) prism(m, [Math.cos(a) * d * 0.2, -0.01, Math.sin(a) * d * 0.2], c, 0.006, 0.003, 3, DARK_BARK, i);
    blob(m, c, (far ? 0.075 : 0.045) + r() * 0.025, { squash: 0.8, detail: far ? 0 : 1, seed: v * 13 + i, colour: shade(green, 0.85 + 0.3 * r()), jag: 0.5 });
  }
  // Variants 2 and 3 flower or fruit: little purple or red dots over the leaves.
  if ((v === 2 || v === 3) && !far)
    for (let i = 0; i < 12; i++) {
      const a = r() * Math.PI * 2;
      const d = r() * 0.09;
      const c = v === 2 ? FLOWERS[0]! : lin(0xc8322c);
      blob(m, [Math.cos(a) * d, 0.07 + r() * 0.05, Math.sin(a) * d], 0.013, { detail: 0, seed: i, colour: c, top: mixc(c, [1, 1, 1], 0.4), jag: 0.2, t: 0 });
    }
  return m.geometry();
}

function grass(v: number, dry = false, far = false): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(500 + v + (dry ? 20 : 0));
  const base = lin(dry ? 0x9c8a4a : v ? 0x5b8a3a : 0x6e9a44);
  const tip = lin(dry ? 0xe0c878 : v ? 0xb5cf6a : 0xa9c860);
  // The far copy (mid distance, small on screen) has fewer blades and no seed heads.
  const n = far ? 7 : dry ? 13 : 11;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 0.035;
    // Short, medium and tall blades, leaning different ways, some seed stalks standing above.
    const tall = i % 4 === 0 ? 1.5 : 0.8 + 0.5 * r();
    blade(m, [Math.cos(a) * d, -0.005, Math.sin(a) * d], [Math.cos(a) * (0.25 + 0.3 * r()), 0, Math.sin(a) * (0.25 + 0.3 * r())], ((dry ? 0.085 : 0.055) + r() * 0.04) * tall, 0.0055, shade(base, 0.9 + 0.2 * r()), tip, 2);
    if (i % 5 === 0 && !dry && !far) blob(m, [Math.cos(a) * d * 1.3, 0.1 * tall, Math.sin(a) * d * 1.3], 0.006, { detail: 0, seed: i, colour: lin(0xc9b86a), jag: 0.2, t: 1 });
  }
  return m.geometry();
}

/** Reeds at the water's edge: tall straight blades, a few with brown cattail heads. */
function reeds(v: number): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(550 + v);
  const base = lin(0x4f7a3a), tip = lin(0x9fbf63);
  for (let i = 0; i < 9; i++) {
    const a = r() * Math.PI * 2;
    const d = r() * 0.035;
    const foot: V = [Math.cos(a) * d, -0.01, Math.sin(a) * d];
    const l = 0.09 + r() * 0.05;
    blade(m, foot, [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], l, 0.005, base, tip, 3);
    if (i % 3 === 0) {
      const top: V = [foot[0] + Math.cos(a) * 0.01, l * 0.95, foot[2] + Math.sin(a) * 0.01];
      prism(m, [top[0], top[1] - 0.035, top[2]], top, 0.007, 0.006, 4, lin(0x6b4428), i);
    }
  }
  return m.geometry();
}

function flower(v: number, far = false): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(600 + v);
  const petal = FLOWERS[v % FLOWERS.length]!;
  const stem = lin(0x5d8a3c);
  // Three shapes: a daisy (many thin petals), a cup (tulip), a spike (lavender); the colour follows the variant.
  const shape = v % 3;
  for (let i = 0; i < (far ? 3 : 5); i++) {
    const a = r() * Math.PI * 2;
    const d = 0.012 + r() * 0.035;
    const hgt = (shape === 2 ? 0.08 : 0.06) + r() * 0.05;
    const top: V = [Math.cos(a) * d * 1.4, hgt, Math.sin(a) * d * 1.4];
    prism(m, [Math.cos(a) * d, -0.005, Math.sin(a) * d], top, 0.0025, 0.002, 3, stem, i, 1);
    if (shape === 0) {
      const pr = 0.02, n = LOW ? 5 : 8;
      for (let k = 0; k < n; k++) {
        const p0 = (k / n) * Math.PI * 2, p1 = ((k + 0.7) / n) * Math.PI * 2;
        const tipA: V = [top[0] + Math.cos(p0) * pr, top[1] + 0.006, top[2] + Math.sin(p0) * pr];
        const tipB: V = [top[0] + Math.cos(p1) * pr * 0.5, top[1] + 0.003, top[2] + Math.sin(p1) * pr * 0.5];
        m.tri(top, tipA, tipB, shade(petal, 0.85), shade(petal, 1.15), petal, 0);
        m.tri(top, tipB, tipA, shade(petal, 0.7), petal, shade(petal, 0.9), 0);
      }
      blob(m, [top[0], top[1] + 0.004, top[2]], 0.006, { detail: 0, seed: i, colour: lin(0xe8b830), jag: 0, t: 0 });
    } else if (shape === 1) {
      const rim: V[] = [];
      for (let k = 0; k < 5; k++) rim.push([top[0] + Math.cos((k / 5) * 6.283) * 0.013, top[1] + 0.022, top[2] + Math.sin((k / 5) * 6.283) * 0.013]);
      for (let k = 0; k < 5; k++) {
        m.tri(top, rim[k]!, rim[(k + 1) % 5]!, shade(petal, 0.8), petal, shade(petal, 1.1), 0);
        m.tri(top, rim[(k + 1) % 5]!, rim[k]!, shade(petal, 0.6), shade(petal, 0.8), petal, 0);
      }
    } else {
      for (let k = 0; k < 5; k++) blob(m, [top[0], top[1] - 0.03 + k * 0.012, top[2]], 0.009 - k * 0.001, { detail: 0, seed: i * 7 + k, colour: shade(petal, 0.85 + 0.06 * k), jag: 0.3, t: 0 });
    }
    blade(m, [Math.cos(a) * d, -0.005, Math.sin(a) * d], [Math.cos(a + 1) * 0.6, 0, Math.sin(a + 1) * 0.6], 0.04, 0.008, stem, lin(0x86b050), 2);
  }
  return m.geometry();
}

/** A fern: arching fronds with leaflets in a zigzag down each side. */
function fern(v: number): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(700 + v);
  const green = lin(v ? 0x4f8a3c : 0x3f7a40);
  const tip = lin(v ? 0x9cc25a : 0x7fb053);
  const fronds = 9;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + r() * 0.5;
    const dir: V = [Math.cos(a), 0, Math.sin(a)];
    const side: V = [-dir[2], 0, dir[0]];
    const len = 0.1 + r() * 0.07;
    const lift = 0.05 + 0.07 * r();
    const segs = 7;
    const pts: V[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      pts.push([dir[0] * len * t, lift * Math.sin(Math.PI * 0.75 * t) - 0.03 * t * t, dir[2] * len * t]);
    }
    for (let i = 0; i < segs; i++) {
      const p = pts[i]!, q = pts[i + 1]!;
      // Leaflets are widest a third of the way along and taper to the tip.
      const w = 0.034 * Math.sin(Math.PI * Math.min(1, (i + 1) / (segs + 1) * 1.15 + 0.1));
      const c = mixc(green, tip, i / segs);
      for (const s of [-1, 1]) {
        const out: V = [(p[0] + q[0]) / 2 + side[0] * w * s, (p[1] + q[1]) / 2 - 0.008, (p[2] + q[2]) / 2 + side[2] * w * s];
        m.tri(p, s > 0 ? out : q, s > 0 ? q : out, c, c, shade(c, 1.15), 1);
        m.tri(p, s > 0 ? q : out, s > 0 ? out : q, shade(c, 0.7), shade(c, 0.7), shade(c, 0.8), 1);
      }
    }
  }
  return m.geometry();
}

function rock(v: number, big: boolean, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(800 + v + (big ? 50 : 0));
  const stone = STONE[v % STONE.length]!;
  const n = big ? 2 + (v % 2) : 1 + (v === 3 ? 2 : 0);
  for (let i = 0; i < n; i++) {
    const s = (big ? 0.22 : 0.05) * (i ? 0.55 : 1);
    const a = i * 2.2;
    // Sunk well into the ground (no underside showing on a slope), smoother, flatter faces.
    blob(m, [Math.cos(a) * s * 1.1 * Math.min(1, i), s * (big ? -0.12 : 0.05), Math.sin(a) * s * 0.9 * Math.min(1, i)], s, { squash: 0.55 + r() * 0.25, detail: big && !far ? 1 : 0, seed: v * 19 + i + (big ? 99 : 0), colour: stone, top: shade(stone, 1.2), jag: 0.32, t: 0 });
  }
  // (No moss cap: sunk among the stones it read as a green crater.)
  return m.geometry();
}


export function buildModels(): Model[] {
  const out: Model[] = [];
  const add = (kind: Kind, make: (v: number, far: boolean) => THREE.BufferGeometry, nearDist: number, farDist: number, shadow: boolean, hasFar = true): void => {
    for (let v = 0; v < VARIANTS[kind]; v++) {
      const near = make(v, false);
      LOW = true;
      let mid: THREE.BufferGeometry | null = make(v, false);
      LOW = false;
      // Only worth a bucket of its own if clearly lighter.
      if (mid.attributes.position!.count > near.attributes.position!.count * 0.8) mid = null;
      out.push({ kind, variant: v, near, mid, far: hasFar ? make(v, true) : null, nearDist, farDist, shadow });
    }
  };
  // Distances from the camera, which hovers about 10 units over the ground.
  add('pine', pine, 13, 38, true);
  add('fir', fir, 13, 38, true);
  add('oak', oak, 13, 38, true);
  add('blossom', blossom, 13, 36, true);
  add('birch', birch, 13, 36, true);
  add('palm', palm, 13, 36, true);
  add('acacia', acacia, 13, 38, true);
  add('willow', willow, 13, 38, true);
  add('baobab', baobab, 13, 38, true);
  add('jungle', jungle, 13, 38, true);
  add('bush', bush, 13.5, 36, false);
  add('cactus', cactus, 13.5, 36, true);
  add('succulent', succulent, 13.5, 32, false);
  add('broadleaf', broadleaf, 13.5, 32, false);
add('moss', (v) => moss(v), 13, 13, false, false);
  add('lily', (v) => lily(v), 13, 13, false, false);
  // Small things: full detail up close, a lighter copy a little further, then they shrink away.
  add('grass', (v, far) => grass(v, false, far), 8.5, 13, false);
  add('drygrass', (v, far) => grass(v, true, far), 8.5, 13, false);
  add('reeds', (v) => reeds(v), 14, 14, false, false);
  add('flower', (v, far) => flower(v, far), 8.5, 13, false);
  add('fern', (v) => fern(v), 13.5, 13.5, false, false);
  add('rock', (v, far) => rock(v, false, far), 12, 32, true);
  add('boulder', (v, far) => rock(v, true, far), 15, 40, true);
  add('cypress', cypress, 13, 36, true);
  add('lavender', lavender, 8.5, 13, false);
  add('coral', coral, 10, 10, false, false);
  return out;
}

/**
 * The one material every plant and rock uses: flat shading, vertex colours; only parts with aTint take the
 * instance's colour, and they sway gently (stronger higher up).
 */
export function lifeMaterial(time: { value: number }, shade?: CloudField, glow = 0): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.88, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTint;\nuniform float uTime;')
      .replace('#include <color_vertex>', 'vColor = vec4(1.0);\nvColor.rgb *= color.rgb;\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aTint);\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec3 ip = instanceMatrix[3].xyz;\nfloat sway = max(0.0, position.y) * aTint;\ntransformed.x += sin(uTime * 1.7 + ip.x * 3.1 + ip.y * 1.3) * 0.045 * sway;\ntransformed.z += cos(uTime * 1.3 + ip.z * 2.7) * 0.035 * sway;\n#endif');
    // A faint glow in the part's own colour (coral): added to the light it receives, so it shows even in shade.
    if (glow > 0) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * ' + glow.toFixed(3) + ';');
    if (shade) addCloudShade(s, shade);
  };
  return mat;
}

function cross3(a: V, b: V): V {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
function norm3(a: V): V {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
