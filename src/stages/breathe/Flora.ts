/**
 * BREATHE plant generator (owner 2026-12-16: higher quality, more detailed, far more variety; in code). Builds a
 * model from a species recipe (`Species.ts`) and a seed, so each form of each species is its own plant. Near models
 * are detailed (branching wood, leaf clusters of single leaves round a soft core, leaflets on fronds, ribbed cacti,
 * petals); `LOW.on` (the middle distance) and `far` give lighter copies of the same plant in the same colours.
 *
 * Model units as before: a broadleaf tree about 0.3-0.6 high, a shrub about 0.1, a flower about 0.06 (the scatter
 * scales each kind). Living green parts carry aTint 1 (instance colour, wind sway), wood and petals 0.
 */
import * as THREE from 'three';
import { blade, blob, cone, cross3, lin, LOW, Mesher, mixc, norm3, prism, rng, shade, type RGB, type V } from './Shapes.js';
import type { Gen } from './Species.js';

type R = () => number;
const add = (a: V, b: V, k = 1): V => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const pick = <T>(a: readonly T[], r: R): T => a[Math.min(a.length - 1, Math.floor(r() * a.length))]!;
const along = (a: V, b: V, t: number): V => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** The model of one form of a species. */
export function flora(gen: Gen, seed: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(seed);
  switch (gen.t) {
    case 'broad': broad(m, gen, r, far, seed); break;
    case 'conifer': conifer(m, gen, r, far, seed); break;
    case 'palm': palm(m, gen, r, far, seed); break;
    case 'shrub': shrub(m, gen, r, far, seed); break;
    case 'cactus': cactus(m, gen, r, far, seed); break;
    case 'rosette': rosette(m, gen, r, far); break;
    case 'fronds': fronds(m, gen, r, far, seed); break;
    case 'flower': flower(m, gen, r, far, seed); break;
    case 'tuft': tuft(m, gen, r, far, seed); break;
    case 'cushion': cushion(m, gen, r, far, seed); break;
  }
  return m.geometry();
}

// --- Leaves ------------------------------------------------------------------------------------------------

/**
 * One leaf: a pointed blade from `at` along `dir` (len, width), both sides, its normals rounded from the crown's
 * middle (`round`) so the crown lights as one soft mass, darker deep inside (`inner`).
 */
function leaf(m: Mesher, at: V, dir: V, len: number, wid: number, c: RGB, round: V, inner: number): void {
  const d = norm3(dir);
  const ref: V = Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const side = norm3(cross3(d, ref));
  const tip = add(at, d, len);
  const mid = add(at, d, len * 0.45);
  const a = add(mid, side, wid), b = add(mid, side, -wid);
  // Inner shadow: the deeper in (and lower), the darker.
  const dist = Math.hypot(mid[0] - round[0], (mid[1] - round[1]) * 1.3, mid[2] - round[2]) / inner;
  const k = 0.5 + 0.5 * Math.min(1, dist) * (0.78 + 0.22 * Math.sign(mid[1] - round[1]));
  const c0 = shade(c, k * 0.85), c1 = shade(c, k * 1.12);
  m.tri(at, a, tip, c0, c1, c1, 1, round);
  m.tri(at, tip, b, c0, c1, c1, 1, round);
  m.tri(at, tip, a, shade(c0, 0.8), shade(c1, 0.8), shade(c1, 0.8), 1, round);
  m.tri(at, b, tip, shade(c0, 0.8), shade(c1, 0.8), shade(c1, 0.8), 1, round);
}

/**
 * A leaf cluster round `c`: a soft dark core with single leaves standing out of it (gaps and a ragged edge), or
 * just a lumpy blob when light (middle distance, far).
 */
function cluster(m: Mesher, c: V, s: number, colours: readonly RGB[], r: R, light: boolean, round: V, inner: number, o: { squash: number; density: number; leafLen: number; seed: number }): void {
  const base = pick(colours, r);
  if (light) {
    blob(m, c, s * 1.05, { squash: o.squash, detail: 0, seed: o.seed, colour: base, jag: 0.45, round, inner });
    return;
  }
  blob(m, c, s * 0.72, { squash: o.squash, detail: 0, seed: o.seed, colour: shade(base, 0.82), jag: 0.4, round, inner });
  const n = Math.round(20 * o.density);
  for (let i = 0; i < n; i++) {
    // Spread over the cluster's surface, more on top.
    const u = r() * 2 - 1, a = r() * Math.PI * 2, y = Math.abs(u) * 0.4 + u * 0.6;
    const ring = Math.sqrt(Math.max(0, 1 - y * y));
    const out: V = [Math.cos(a) * ring, y * o.squash, Math.sin(a) * ring];
    const at = add(c, out, s * (0.55 + 0.35 * r()));
    const dir: V = [out[0] + (r() - 0.5) * 0.9, out[1] + 0.35 + (r() - 0.5) * 0.6, out[2] + (r() - 0.5) * 0.9];
    const len = s * 0.5 * o.leafLen * (0.8 + 0.4 * r());
    const col = shade(mixc(base, pick(colours, r), 0.5), 0.9 + 0.22 * r() + 0.12 * Math.max(0, y));
    leaf(m, at, dir, len, len * 0.36, col, round, inner);
  }
}

/** Small round dots over a crown: fruit, berries, blossom. */
function dots(m: Mesher, centres: readonly V[], s: number, colours: readonly RGB[], count: number, r: R): void {
  for (let i = 0; i < count; i++) {
    const c = centres[i % centres.length]!;
    const a = r() * Math.PI * 2, y = r() * 1.4 - 0.4;
    const ring = Math.sqrt(Math.max(0, 1 - Math.min(1, y * y)));
    const col = pick(colours, r);
    blob(m, [c[0] + Math.cos(a) * ring * s, c[1] + y * s * 0.7, c[2] + Math.sin(a) * ring * s], s * 0.13, { detail: 0, seed: i * 7 + 1, colour: col, top: mixc(col, [1, 1, 1], 0.35), jag: 0.2, t: 0 });
  }
}

// --- Trees -------------------------------------------------------------------------------------------------

type Broad = Extract<Gen, { t: 'broad' }>;

function broad(m: Mesher, p: Broad, r: R, far: boolean, seed: number): void {
  const light = far || LOW.on;
  const bark = lin(p.bark);
  const leaves = p.leaf.map(lin);
  const la = r() * Math.PI * 2, lean = (p.lean ?? 0.08) * (0.5 + r());
  const up = norm3([Math.cos(la) * lean, 1, Math.sin(la) * lean]);
  const foot: V = [0, -0.03, 0];
  const bare = p.bare ?? 0.35;
  const top = add(foot, up, p.h * bare);
  // Trunk in two pieces (a slight bend), flared at the foot.
  const bend = add(along(foot, top, 0.55), [(r() - 0.5) * 0.02, 0, (r() - 0.5) * 0.02]);
  prism(m, foot, bend, p.trunk, p.trunk * 0.9, light ? 4 : 7, bark, seed);
  prism(m, bend, top, p.trunk * 0.9, p.trunk * 0.75, light ? 4 : 7, bark, seed + 1);
  if (!far) prism(m, foot, add(foot, up, p.h * 0.05), p.trunk * 1.7, p.trunk, 7, shade(bark, 0.85), seed + 2);
  // Buttress and stilt roots (rainforest giants, mangroves).
  if (p.roots && !far)
    for (let i = 0; i < p.roots; i++) {
      const a = (i / p.roots) * Math.PI * 2 + r() * 0.5, d = p.trunk * (2.2 + r() * 1.5);
      prism(m, [Math.cos(a) * d, -0.03, Math.sin(a) * d], add(foot, up, p.h * (0.1 + 0.08 * r())), p.trunk * 0.35, p.trunk * 0.25, 4, shade(bark, 0.9), seed + 10 + i);
    }
  const tips: V[] = [];
  const kids = p.kids ?? 2;
  const levels = light ? Math.min(p.levels, 2) : p.levels;
  const limb = (from: V, dir: V, len: number, rad: number, depth: number, s: number): void => {
    const to = add(from, dir, len);
    prism(m, from, to, rad, rad * 0.66, light ? 3 : 5, bark, s);
    if (depth === 0) {
      tips.push(to);
      return;
    }
    const n = depth >= 2 && !light ? kids + 1 : kids;
    const turn = r() * Math.PI * 2;
    for (let k = 0; k < n; k++) {
      const a = turn + (k / n) * Math.PI * 2 + (r() - 0.5) * 0.7;
      const sp = p.spread * (0.7 + 0.6 * r());
      const rise = p.flat ? 0.12 * (1 - p.flat) + 0.05 : dir[1] * 0.7 + 0.25 + (p.up ?? 0) * 0.5;
      const d2 = norm3([dir[0] * 0.5 + Math.cos(a) * sp, rise + (r() - 0.5) * 0.15, dir[2] * 0.5 + Math.sin(a) * sp]);
      limb(to, d2, len * (0.62 + 0.18 * r()), rad * 0.62, depth - 1, s * 3 + k);
    }
  };
  limb(top, up, p.h * (1 - bare) * 0.5, p.trunk * 0.75, levels - 1, seed + 3);
  // The crown: one cluster per tip, shaded round the crown's middle.
  const mid: V = [0, 0, 0];
  for (const t of tips) for (let k = 0; k < 3; k++) mid[k]! += t[k]! / tips.length;
  const s0 = p.size * (far ? 1.25 : light ? 1.1 : 1);
  let reach = s0 * 1.3;
  for (const t of tips) reach = Math.max(reach, Math.hypot(t[0] - mid[0], t[1] - mid[1], t[2] - mid[2]) + s0);
  const round: V = [mid[0], mid[1] + s0 * 0.2, mid[2]];
  const centres: V[] = [];
  for (const [i, t] of tips.entries()) {
    const s = s0 * (0.85 + 0.3 * r());
    const c: V = [t[0], t[1] + s * 0.3 * (p.squash ?? 0.8), t[2]];
    centres.push(c);
    cluster(m, c, s, leaves, r, light, round, reach, { squash: p.squash ?? 0.8, density: p.density ?? 1, leafLen: p.leafLen ?? 1, seed: seed * 31 + i });
  }
  // Fill the gaps between tips with a few extra clusters near the middle (fuller crowns).
  if (!far && tips.length > 2)
    for (let i = 0; i < Math.ceil(tips.length / 3); i++) {
      const a = pick(tips, r), b = pick(tips, r);
      const c = along(along(a, b, 0.5), round, 0.3);
      cluster(m, c, s0 * 0.85, leaves, r, light, round, reach, { squash: p.squash ?? 0.8, density: (p.density ?? 1) * 0.7, leafLen: p.leafLen ?? 1, seed: seed * 37 + i });
    }
  if (p.dots && !light) dots(m, centres, s0, p.dots.map(lin), p.dotCount ?? 10, r);
  // Weeping curtains (willows): long strands hanging from round the crown.
  if (p.weep) {
    const n = light ? Math.ceil(p.weep / 3) : p.weep;
    const green = leaves[0]!;
    for (let i = 0; i < n; i++) {
      const c = centres[i % centres.length]!;
      const a = (i / n) * Math.PI * 2 + r() * 0.4, d = s0 * (0.5 + 0.6 * r());
      const st: V = [c[0] + Math.cos(a) * d, c[1] - s0 * 0.1, c[2] + Math.sin(a) * d];
      const len = p.h * (0.45 + 0.35 * r());
      const en: V = [st[0] * 1.05, Math.max(0.01, st[1] - len), st[2] * 1.05];
      prism(m, st, en, light ? 0.024 : 0.016, 0.006, 3, shade(green, 0.8 + 0.3 * r()), seed + i, 1);
      if (!light) for (let k = 1; k < 5; k++) leaf(m, along(st, en, k / 5), [Math.cos(a), -1.5, Math.sin(a)], 0.03, 0.009, shade(green, 0.9 + 0.2 * r()), round, reach);
    }
  }
  // Hanging vines.
  if (p.vines && !light)
    for (let i = 0; i < p.vines; i++) {
      const c = pick(centres, r);
      const st: V = [c[0] + (r() - 0.5) * s0, c[1] - s0 * 0.4, c[2] + (r() - 0.5) * s0];
      prism(m, st, [st[0], st[1] - p.h * (0.2 + 0.3 * r()), st[2]], 0.004, 0.003, 3, lin(0x4c7a2e), i, 1);
    }
}

type Conifer = Extract<Gen, { t: 'conifer' }>;

/** One drooping evergreen bough: a flat, forked fan from the trunk out and down, with needle tufts along it. */
function bough(m: Mesher, base: V, ang: number, len: number, droop: number, w: number, colour: RGB, tip: RGB, round: V, detail: boolean, r: R): void {
  const dir: V = [Math.cos(ang), 0, Math.sin(ang)], side: V = [-dir[2], 0, dir[0]];
  const p1: V = [base[0] + dir[0] * len * 0.55, base[1] - droop * 0.25, base[2] + dir[2] * len * 0.55];
  const p2: V = [base[0] + dir[0] * len, base[1] - droop, base[2] + dir[2] * len];
  const a1: V = [p1[0] + side[0] * w, p1[1] + 0.006, p1[2] + side[2] * w], b1: V = [p1[0] - side[0] * w, p1[1] + 0.006, p1[2] - side[2] * w];
  const lo = shade(colour, 0.62);
  m.tri(base, a1, p2, colour, colour, tip, 1, round);
  m.tri(base, p2, b1, colour, tip, colour, 1, round);
  m.tri(base, p2, a1, lo, lo, lo, 1);
  m.tri(base, b1, p2, lo, lo, lo, 1);
  // Needle sprays: little upturned fans along the bough, so it reads as needles, not a plate.
  if (detail)
    for (let k = 0; k < 3; k++) {
      const t = 0.35 + 0.25 * k;
      const at: V = [base[0] + dir[0] * len * t, base[1] - droop * t * t + 0.004, base[2] + dir[2] * len * t];
      for (const sg of [-1, 1]) {
        const d: V = [side[0] * sg + dir[0] * 0.5, 0.35, side[2] * sg + dir[2] * 0.5];
        leaf(m, at, d, w * 1.3 * (1 - t * 0.4), w * 0.28, shade(mixc(colour, tip, t), 0.95 + 0.15 * r()), round, len * 2);
      }
    }
}

function conifer(m: Mesher, p: Conifer, r: R, far: boolean, seed: number): void {
  const light = far || LOW.on;
  const green = lin(p.green), bark = lin(p.bark), tipC = p.tip ? lin(p.tip) : shade(green, 1.35);
  const h = p.h * (0.9 + 0.2 * r());
  if (p.shape === 'umbrella') {
    // A tall bare trunk splitting into a few limbs under a wide flat canopy.
    const fork: V = [(r() - 0.5) * 0.06, h * 0.68, (r() - 0.5) * 0.06];
    prism(m, [0, -0.03, 0], fork, 0.03, 0.022, light ? 4 : 6, bark, seed);
    const round: V = [fork[0], h * 0.7, fork[2]];
    const n = light ? 4 : 7;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.4, d = p.reach * (0.4 + 0.5 * r());
      const tip: V = [fork[0] + Math.cos(a) * d, h * (0.82 + 0.1 * r()), fork[2] + Math.sin(a) * d];
      prism(m, fork, tip, 0.012, 0.007, 3, bark, seed + i);
      if (light) blob(m, tip, p.reach * 0.5, { squash: 0.35, detail: 0, seed: seed + i, colour: green, jag: 0.4, round, inner: p.reach * 1.4 });
      else for (let b = 0; b < p.boughs; b++) bough(m, [tip[0], tip[1] + 0.01, tip[2]], (b / p.boughs) * Math.PI * 2 + r(), p.reach * (0.4 + 0.2 * r()), 0.02, p.reach * 0.15, shade(green, 0.85 + 0.3 * r()), tipC, round, true, r);
    }
    return;
  }
  if (p.shape === 'column') {
    prism(m, [0, -0.03, 0], [0, h * 0.15, 0], 0.02, 0.016, 4, bark, seed);
    const n = light ? 2 : 5;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      cone(m, [0, h * (0.06 + 0.64 * k), 0], p.reach * (1 - k * 0.55) * (0.9 + 0.2 * r()), h * (light ? 0.55 : 0.36), light ? 5 : 7, seed * 20 + i, shade(green, 0.82 + 0.25 * k), tipC);
    }
    if (!light) {
      const round: V = [0, h * 0.45, 0];
      for (let i = 0; i < 26; i++) {
        const y = 0.12 + 0.75 * r(), a = r() * Math.PI * 2, rad = p.reach * (1 - y * 0.6) * 0.95;
        const at: V = [Math.cos(a) * rad, h * y, Math.sin(a) * rad];
        leaf(m, at, [Math.cos(a), 0.9, Math.sin(a)], p.reach * 0.5, p.reach * 0.14, shade(mixc(green, tipC, r() * 0.5), 0.95 + 0.15 * r()), round, h * 0.5);
      }
    }
    return;
  }
  // Cone, spire, larch and krummholz: a trunk with tiers of boughs, narrower towards the top.
  const krumm = p.shape === 'krumm';
  const wind: V = krumm ? [Math.cos(seed), 0, Math.sin(seed)] : [0, 0, 0];
  const trunkTop: V = [wind[0] * h * 0.4, h * 0.92, wind[2] * h * 0.4];
  if (far) {
    prism(m, [0, -0.03, 0], [0, h * 0.3, 0], 0.024, 0.016, 3, bark, seed);
    const n = p.shape === 'spire' ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const k = i / n;
      cone(m, [trunkTop[0] * k, h * (0.15 + 0.62 * k), trunkTop[2] * k], p.reach * (1 - k * 0.6) * (krumm ? 1.4 : 1) + 0.02, h * (0.5 - k * 0.15) / (n / 2), 5, seed * 10 + i, shade(green, 0.85 + 0.2 * k), tipC);
    }
    return;
  }
  prism(m, [0, -0.03, 0], trunkTop, 0.026 * (h / 0.7), 0.006, light ? 4 : 6, bark, seed);
  prism(m, [0, -0.03, 0], [0, h * 0.07, 0], 0.045 * (h / 0.7), 0.026 * (h / 0.7), 6, shade(bark, 0.85), seed + 99);
  const tiers = light ? Math.max(3, Math.round(p.tiers * 0.6)) : p.tiers;
  const boughs = light ? Math.max(4, p.boughs - 2) : p.boughs;
  const sparse = p.shape === 'larch';
  for (let i = 0; i < tiers; i++) {
    const k = i / Math.max(1, tiers - 1);
    const y = h * (0.16 + 0.74 * k);
    const len = p.reach * (1 - k * 0.78) * (krumm ? 1.3 : 1) + 0.02;
    const off = r() * 6.28;
    const g = shade(green, 0.82 + 0.28 * k);
    const c: V = [trunkTop[0] * k, y, trunkTop[2] * k];
    const round: V = [c[0], y - len * 0.7, c[2]];
    for (let b = 0; b < boughs; b++) {
      let ang = off + (b / boughs) * Math.PI * 2 + (r() - 0.5) * 0.4;
      // Wind-bent krummholz: boughs swept to the lee side.
      if (krumm) ang = Math.atan2(wind[2] + Math.sin(ang) * 0.8, wind[0] + Math.cos(ang) * 0.8);
      bough(m, c, ang, len * (0.85 + 0.3 * r()), p.droop * len, len * (sparse ? 0.22 : 0.34), g, tipC, round, !light, r);
    }
    if (!sparse) cone(m, [c[0], y - 0.01, c[2]], len * 0.45, h * 0.16, 5, seed * 10 + i, shade(g, 0.9), shade(green, 1.2), round);
  }
  cone(m, [trunkTop[0], h * 0.88, trunkTop[2]], 0.025, h * 0.14, 4, seed + 5, shade(green, 1.1), tipC);
}

type Palm = Extract<Gen, { t: 'palm' }>;

function palm(m: Mesher, p: Palm, r: R, far: boolean, seed: number): void {
  const light = far || LOW.on;
  const green = lin(p.green), bark = lin(p.bark);
  const h = p.h * (0.88 + 0.24 * r());
  const la = r() * Math.PI * 2, lean = p.lean * (0.6 + 0.8 * r());
  if (p.style === 'tuft') {
    // Joshua tree, dragon tree: a trunk forking into arms, each ending in a spiky leaf head.
    const fork: V = [0, h * 0.5, 0];
    prism(m, [0, -0.03, 0], fork, 0.03, 0.026, light ? 4 : 6, bark, seed);
    const heads = light ? Math.ceil((p.heads ?? 4) / 2) : p.heads ?? 4;
    for (let i = 0; i < heads; i++) {
      const a = (i / heads) * Math.PI * 2 + r() * 0.6, d = h * (0.2 + 0.3 * r());
      const mid: V = [Math.cos(a) * d * 0.5, h * (0.66 + 0.1 * r()), Math.sin(a) * d * 0.5];
      const tip: V = [Math.cos(a) * d, h * (0.8 + 0.2 * r()), Math.sin(a) * d];
      prism(m, fork, mid, 0.018, 0.015, 4, bark, seed + i);
      prism(m, mid, tip, 0.015, 0.012, 4, bark, seed + i + 9);
      const n = light ? 6 : p.fronds;
      for (let k = 0; k < n; k++) {
        const u = r() * 2 - 1, b = r() * Math.PI * 2, ring = Math.sqrt(1 - u * u);
        const dir: V = [Math.cos(b) * ring, Math.abs(u) * 0.8 + 0.3, Math.sin(b) * ring];
        blade(m, tip, [dir[0] * 0.3, 0, dir[2] * 0.3], p.len * (0.8 + 0.4 * r()), 0.006, shade(green, 0.85 + 0.25 * r()), shade(green, 1.3), 1);
      }
    }
    return;
  }
  // The trunk: ringed segments curving with the lean.
  const segs = light ? 3 : 7;
  let prev: V = [0, -0.03, 0];
  for (let i = 1; i <= segs; i++) {
    const t = i / segs;
    const q: V = [Math.cos(la) * lean * t * t * h, h * t, Math.sin(la) * lean * t * t * h];
    const rr = p.style === 'fan' ? 0.03 : 0.024;
    prism(m, prev, q, rr * (1 - 0.3 * t) * (i === 1 ? 1.3 : 1), rr * (1 - 0.3 * t), light ? 4 : 6, i % 2 ? bark : shade(bark, 0.82), seed + i);
    prev = q;
  }
  const crown = prev;
  const round: V = [crown[0], crown[1] - 0.02, crown[2]];
  const n = light ? Math.ceil(p.fronds * 0.6) : p.fronds;
  for (let f = 0; f < n; f++) {
    const a = (f / n) * Math.PI * 2 + r() * 0.35;
    const dir: V = [Math.cos(a), 0, Math.sin(a)], side: V = [-dir[2], 0, dir[0]];
    const len = p.len * (0.85 + 0.3 * r());
    const lift = 0.1 + 0.25 * r();
    const c = shade(green, 0.85 + 0.3 * r());
    if (p.style === 'fan') {
      // A stalk, then a pleated fan.
      const end = add(crown, [dir[0] * len * 1.4, lift * len * 2, dir[2] * len * 1.4]);
      prism(m, crown, end, 0.004, 0.003, 3, shade(bark, 1.1), f, 1);
      const spokes = light ? 5 : 11;
      for (let k = 0; k < spokes; k++) {
        const t0 = (k / spokes - 0.5) * 2.2, t1 = ((k + 1) / spokes - 0.5) * 2.2;
        const e0 = add(end, [Math.cos(a + t0) * len, len * 0.5 + (k % 2) * 0.01, Math.sin(a + t0) * len]);
        const e1 = add(end, [Math.cos(a + t1) * len, len * 0.5 + ((k + 1) % 2) * 0.01, Math.sin(a + t1) * len]);
        const cc = shade(c, k % 2 ? 1.05 : 0.9);
        m.tri(end, e0, e1, shade(cc, 0.8), cc, cc, 1, round);
        m.tri(end, e1, e0, shade(cc, 0.6), shade(cc, 0.7), shade(cc, 0.7), 1);
      }
      continue;
    }
    // Feather fronds: an arching midrib with drooping leaflets down both sides.
    const segsF = light ? 3 : 7;
    let q0: V = crown;
    for (let i = 1; i <= segsF; i++) {
      const t = i / segsF;
      const q: V = [crown[0] + dir[0] * len * t, crown[1] + len * lift * Math.sin(Math.PI * t * 0.8) - len * 0.5 * t * t, crown[2] + dir[2] * len * t];
      const w = len * 0.2 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.05));
      const cc = mixc(c, shade(green, 1.3), t);
      if (light) {
        const mid = along(q0, q, 0.5);
        m.tri(q0, [mid[0] + side[0] * w, mid[1] - 0.01, mid[2] + side[2] * w], q, cc, cc, cc, 1, round);
        m.tri(q0, q, [mid[0] - side[0] * w, mid[1] - 0.01, mid[2] - side[2] * w], cc, cc, cc, 1, round);
      } else
        for (const sg of [-1, 1]) for (const tt of [0.25, 0.75]) {
          const at = along(q0, q, tt);
          leaf(m, at, [side[0] * sg + dir[0] * 0.6, -0.55, side[2] * sg + dir[2] * 0.6], w * 1.2, w * 0.22, shade(cc, 0.95 + 0.1 * r()), round, len);
        }
      q0 = q;
    }
  }
  if (p.fruit && !light)
    for (let i = 0; i < 4; i++) blob(m, [crown[0] + Math.cos(i * 1.7) * 0.025, crown[1] - 0.03, crown[2] + Math.sin(i * 1.7) * 0.025], 0.016, { detail: 0, seed: i, colour: lin(p.fruit), jag: 0.2, t: 0 });
}

// --- Shrubs, cacti, rosettes ------------------------------------------------------------------------------

type Shrub = Extract<Gen, { t: 'shrub' }>;

function shrub(m: Mesher, p: Shrub, r: R, far: boolean, seed: number): void {
  const light = far || LOW.on;
  const green = lin(p.green), green2 = lin(p.green2 ?? p.green);
  const wood = lin(0x5a4030);
  const S = p.size;
  if (p.shape === 'dead') {
    // Bare grey twigs branching from the ground.
    const twig = (from: V, dir: V, len: number, rad: number, depth: number): void => {
      const to = add(from, dir, len);
      prism(m, from, to, rad, rad * 0.6, 3, shade(green, 0.9 + 0.2 * r()), depth * 13 + seed);
      if (depth === 0 || (light && depth < 2)) return;
      for (let k = 0; k < 2; k++) {
        const a = r() * Math.PI * 2;
        twig(to, norm3([dir[0] + Math.cos(a) * 0.7, dir[1] * 0.6 + 0.3, dir[2] + Math.sin(a) * 0.7]), len * 0.65, rad * 0.6, depth - 1);
      }
    };
    const stems = light ? 3 : 5;
    for (let i = 0; i < stems; i++) {
      const a = (i / stems) * Math.PI * 2 + r();
      twig([0, -0.01, 0], norm3([Math.cos(a) * 0.6, 1, Math.sin(a) * 0.6]), 0.05 * S, 0.005, 3);
    }
    return;
  }
  const up = p.shape === 'upright' ? 1.9 : p.shape === 'mat' ? 0.5 : 1;
  const out = p.shape === 'upright' ? 0.7 : p.shape === 'mat' ? 1.7 : 1;
  const round: V = [0, 0.03 * up * S, 0];
  const n = light ? 3 : 7;
  const centres: V[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r();
    const d = (i === 0 ? 0 : 0.04 + r() * 0.035) * S;
    const c: V = [Math.cos(a) * d * out, (0.04 + r() * 0.035) * up * S, Math.sin(a) * d * out];
    centres.push(c);
    if (!light) prism(m, [Math.cos(a) * d * 0.2, -0.01, Math.sin(a) * d * 0.2], c, 0.006 * S, 0.003 * S, 3, wood, i + seed);
    const s = ((far ? 0.075 : 0.045) + r() * 0.022) * S;
    if (p.shape === 'spiky' && !light) {
      // Needle bundles: many thin blades bursting from the clump.
      blob(m, c, s * 0.6, { detail: 0, seed: seed + i, colour: shade(green, 0.7), jag: 0.4, round, inner: 0.12 * S });
      for (let k = 0; k < 16; k++) {
        const b = r() * Math.PI * 2, u = r();
        blade(m, add(c, [0, -s * 0.3, 0]), [Math.cos(b) * (0.6 + u), 0, Math.sin(b) * (0.6 + u)], s * (1.1 + 0.5 * r()), 0.0028 * S, shade(mixc(green, green2, r()), 0.85 + 0.3 * r()), shade(green2, 1.25), 1);
      }
    } else cluster(m, c, s, [green, green2, shade(green, 1.1)], r, light, round, 0.12 * S * up, { squash: 0.85, density: 0.55, leafLen: 0.9, seed: seed * 13 + i });
  }
  if (p.dots && !light) dots(m, centres, 0.055 * S, [lin(p.dots)], p.dotCount ?? 10, r);
}

type Cactus = Extract<Gen, { t: 'cactus' }>;

/** A ribbed column from a to b (cactus stem), domed at the top. */
function ribbed(m: Mesher, a: V, b: V, r0: number, r1: number, ribs: number, colour: RGB, dome: boolean): void {
  const segs = 3;
  const ringAt = (t: number, rad: number): V[] => {
    const c = along(a, b, t);
    const out: V[] = [];
    for (let k = 0; k < ribs * 2; k++) {
      const ang = (k / (ribs * 2)) * Math.PI * 2;
      const rr = rad * (k % 2 ? 0.82 : 1);
      out.push([c[0] + Math.cos(ang) * rr, c[1], c[2] + Math.sin(ang) * rr]);
    }
    return out;
  };
  let prev = ringAt(0, r0);
  for (let s = 1; s <= segs; s++) {
    const t = s / segs;
    const ring = ringAt(t, r0 + (r1 - r0) * t);
    for (let k = 0; k < prev.length; k++) {
      const k2 = (k + 1) % prev.length;
      const c0 = shade(colour, k % 2 ? 0.8 : 1), c1 = shade(colour, k2 % 2 ? 0.8 : 1);
      m.tri(prev[k]!, prev[k2]!, ring[k2]!, c0, c1, shade(c1, 1.05), 1);
      m.tri(prev[k]!, ring[k2]!, ring[k]!, c0, shade(c1, 1.05), shade(c0, 1.05), 1);
    }
    prev = ring;
  }
  if (dome) {
    const apex = add(b, norm3([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), r1 * 0.8);
    for (let k = 0; k < prev.length; k++) m.tri(prev[k]!, prev[(k + 1) % prev.length]!, apex, colour, colour, shade(colour, 1.2), 1);
  }
}

function cactus(m: Mesher, p: Cactus, r: R, far: boolean, seed: number): void {
  const light = far || LOW.on;
  const green = lin(p.green);
  const ribs = light ? 4 : 8;
  const h = p.h * (0.85 + 0.3 * r());
  const flowerAt = (c: V): void => {
    if (p.flower && !light) blob(m, c, 0.01, { detail: 0, seed: seed + 3, colour: lin(p.flower), jag: 0.3, t: 0 });
  };
  if (p.shape === 'saguaro' || p.shape === 'organ') {
    const stems = p.shape === 'organ' ? (light ? 3 : 5 + Math.floor(r() * 3)) : 1;
    for (let s = 0; s < stems; s++) {
      const a = r() * Math.PI * 2, d = s === 0 ? 0 : 0.02 + 0.02 * r();
      const hh = h * (s === 0 ? 1 : 0.6 + 0.4 * r());
      const base: V = [Math.cos(a) * d, -0.02, Math.sin(a) * d];
      const top: V = [base[0] * 1.6, hh, base[2] * 1.6];
      ribbed(m, base, top, 0.024, 0.02, ribs, shade(green, 0.9 + 0.2 * r()), true);
      flowerAt([top[0], top[1] + 0.02, top[2]]);
    }
    if (p.shape === 'saguaro') {
      const arms = 1 + Math.floor(r() * 3);
      for (let i = 0; i < arms; i++) {
        const a = r() * Math.PI * 2, y = h * (0.35 + 0.3 * r());
        const out: V = [Math.cos(a) * 0.055, y + 0.01, Math.sin(a) * 0.055];
        ribbed(m, [0, y, 0], out, 0.014, 0.013, ribs, green, false);
        const up: V = [out[0], y + h * (0.25 + 0.2 * r()), out[2]];
        ribbed(m, out, up, 0.014, 0.013, ribs, green, true);
        flowerAt([up[0], up[1] + 0.015, up[2]]);
      }
    }
    return;
  }
  if (p.shape === 'barrel') {
    const n = r() < 0.4 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const c: V = [i * 0.05, -0.02, i * 0.02];
      const s = 0.04 * (i ? 0.7 : 1);
      ribbed(m, c, [c[0], c[1] + s * 1.2, c[2]], s, s * 0.9, light ? 5 : 11, green, true);
      flowerAt([c[0], c[1] + s * 2, c[2]]);
    }
    return;
  }
  if (p.shape === 'pads') {
    // Prickly pear: flat oval pads growing from the edges of the pads below.
    const pad = (c: V, s: number, ang: number, depth: number): void => {
      blob(m, c, s, { squash: 1.25, sx: 0.85, sz: 0.28, detail: light ? 0 : 1, seed: seed + depth * 7, colour: shade(green, 0.9 + 0.2 * r()), jag: 0.08 });
      if (depth === 0) {
        flowerAt([c[0], c[1] + s * 1.2, c[2]]);
        return;
      }
      const kids = light ? 1 : 2;
      for (let k = 0; k < kids; k++) {
        const a = ang + (k ? 0.9 : -0.9) + (r() - 0.5) * 0.5;
        pad([c[0] + Math.cos(a) * s * 0.7, c[1] + s * 1.6, c[2] + Math.sin(a) * s * 0.3], s * 0.85, a, depth - 1);
      }
    };
    pad([0, 0.02, 0], 0.03, Math.PI / 2, 2);
    return;
  }
  // Cholla: jointed pale branches.
  const joint = (from: V, dir: V, depth: number): void => {
    const to = add(from, dir, 0.04);
    ribbed(m, from, to, 0.01, 0.009, light ? 4 : 6, shade(green, 0.9 + 0.2 * r()), depth === 0);
    if (depth === 0) return;
    for (let k = 0; k < 2; k++) {
      const a = r() * Math.PI * 2;
      joint(to, norm3([dir[0] + Math.cos(a) * 0.8, 0.8, dir[2] + Math.sin(a) * 0.8]), depth - 1);
    }
  };
  joint([0, -0.02, 0], [0, 1, 0], light ? 1 : 2);
}

type Rosette = Extract<Gen, { t: 'rosette' }>;

function rosette(m: Mesher, p: Rosette, r: R, far: boolean): void {
  const light = far || LOW.on;
  const green = lin(p.green), tip = lin(p.tip);
  const y0 = p.stem ?? 0;
  if (p.stem) {
    prism(m, [0, -0.01, 0], [0, y0, 0], 0.012, 0.01, 5, lin(0x8a7a62), 2);
    // A skirt of dead leaves under the head.
    if (!light) for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      blade(m, [0, y0 - 0.005, 0], [Math.cos(a) * 1.4, 0, Math.sin(a) * 1.4], p.len * 0.7, 0.004, lin(0x9a8a6a), lin(0xb8a888), 1);
    }
  }
  const layers = light ? 1 : p.layers;
  for (let L = 0; L < layers; L++) {
    const k = L / Math.max(1, layers - 1);
    const lift = p.lift + 0.9 * k;
    const n = p.per - L;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + L * 0.7 + (r() - 0.5) * 0.3;
      const l = p.len * (1 - 0.35 * k) * (0.9 + 0.2 * r());
      const dir: V = [Math.cos(a) * Math.cos(lift), Math.sin(lift), Math.sin(a) * Math.cos(lift)];
      const side: V = [-Math.sin(a), 0, Math.cos(a)];
      const b: V = [0, y0 + 0.004 + L * 0.006, 0];
      const mid: V = [dir[0] * l * 0.5, b[1] + dir[1] * l * 0.5 + 0.008, dir[2] * l * 0.5];
      const end: V = [dir[0] * l, b[1] + dir[1] * l, dir[2] * l];
      const w = p.wid * (1 - 0.3 * k);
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
  if (p.spike && !light) {
    const top: V = [0.01, y0 + p.len * 1.8, 0];
    prism(m, [0, y0 + 0.01, 0], top, 0.003, 0.002, 3, lin(0x7a8a4a), 3, 1);
    for (let k = 0; k < 6; k++) blob(m, [top[0], top[1] - 0.05 + k * 0.01, top[2]], 0.008, { detail: 0, seed: k, colour: lin(p.spike), top: mixc(lin(p.spike), [1, 1, 1], 0.4), jag: 0.3, t: 0 });
  }
}

// --- Fronds, flowers, tufts, cushions --------------------------------------------------------------------

type Fronds = Extract<Gen, { t: 'fronds' }>;

function fronds(m: Mesher, p: Fronds, r: R, far: boolean, seed: number): void {
  const light = far || LOW.on;
  const green = lin(p.green), tip = lin(p.tip);
  if (p.style === 'horsetail') {
    // Upright jointed stalks with whorls of thin needles.
    for (let i = 0; i < p.n; i++) {
      const a = r() * Math.PI * 2, d = r() * 0.03;
      const base: V = [Math.cos(a) * d, -0.01, Math.sin(a) * d];
      const top: V = [base[0] * 1.5, p.len * (0.7 + 0.5 * r()), base[2] * 1.5];
      prism(m, base, top, 0.0025, 0.0015, 3, green, i, 1);
      if (!light) for (let k = 1; k < 6; k++) {
        const at = along(base, top, k / 6);
        for (let j = 0; j < 5; j++) {
          const b = (j / 5) * Math.PI * 2 + k;
          blade(m, at, [Math.cos(b), 0, Math.sin(b)], 0.02 * (1 - k / 7), 0.0015, green, tip, 1);
        }
      }
    }
    return;
  }
  if (p.style === 'fern' || p.style === 'cycad') {
    if (p.style === 'cycad') ribbed(m, [0, -0.02, 0], [0, 0.04, 0], 0.025, 0.022, 6, lin(0x6a5a40), false);
    const y0 = p.style === 'cycad' ? 0.04 : 0;
    const n = light ? Math.ceil(p.n * 0.6) : p.n;
    for (let f = 0; f < n; f++) {
      const a = (f / n) * Math.PI * 2 + r() * 0.5;
      const dir: V = [Math.cos(a), 0, Math.sin(a)];
      const side: V = [-dir[2], 0, dir[0]];
      const len = p.len * (0.75 + 0.5 * r());
      const lift = (p.style === 'cycad' ? 0.1 : 0.05) + 0.07 * r();
      const segs = light ? 4 : 8;
      const pts: V[] = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        pts.push([dir[0] * len * t, y0 + lift * Math.sin(Math.PI * 0.75 * t) - 0.03 * t * t, dir[2] * len * t]);
      }
      for (let i = 0; i < segs; i++) {
        const q0 = pts[i]!, q1 = pts[i + 1]!;
        const w = p.wid * Math.sin(Math.PI * Math.min(1, ((i + 1) / (segs + 1)) * 1.15 + 0.1));
        const c = shade(mixc(green, tip, i / segs), 0.9 + 0.2 * r());
        for (const s of [-1, 1]) {
          // Each leaflet its own little pointed leaf, angled forward.
          const out: V = [(q0[0] + q1[0]) / 2 + side[0] * w * s + dir[0] * w * 0.3, (q0[1] + q1[1]) / 2 - 0.006, (q0[2] + q1[2]) / 2 + side[2] * w * s + dir[2] * w * 0.3];
          m.tri(q0, s > 0 ? out : q1, s > 0 ? q1 : out, c, c, shade(c, 1.15), 1);
          m.tri(q0, s > 0 ? q1 : out, s > 0 ? out : q1, shade(c, 0.7), shade(c, 0.7), shade(c, 0.8), 1);
        }
      }
    }
    return;
  }
  // Broad tropical leaves on stalks (banana: on a short soft trunk, the leaves standing up and torn).
  const banana = p.style === 'banana';
  const y0 = banana ? p.len * 0.6 : 0;
  if (banana) prism(m, [0, -0.01, 0], [0, y0, 0], 0.016, 0.012, 6, lin(0x6a8a3a), seed, 0);
  const n = light ? Math.ceil(p.n * 0.7) : p.n;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (r() - 0.5) * 0.5;
    const e = 0.75 - 0.45 * r();
    const l = p.len * (0.8 + 0.4 * r());
    const dir: V = [Math.cos(a), 0, Math.sin(a)], side: V = [-dir[2], 0, dir[0]];
    const s: V = [dir[0] * l * 0.35, y0 + l * (banana ? 0.8 : 0.5) * Math.sin(e + 0.4), dir[2] * l * 0.35];
    if (!light) prism(m, [0, y0 - 0.01, 0], s, 0.004, 0.003, 3, lin(0x4a7a30), i, 1);
    const at = (t: number, drop: number): V => [s[0] + dir[0] * l * 0.7 * t, s[1] + l * 0.12 * Math.sin(Math.PI * t * 0.8) - drop * t * t, s[2] + dir[2] * l * 0.7 * t];
    const drop = l * (0.25 + 0.2 * r());
    const steps = light ? [0, 0.5, 1] : [0, 0.15, 0.32, 0.5, 0.68, 0.85, 1];
    const width = (t: number): number => Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)) * (banana && !light && Math.floor(t * 7) % 2 ? 0.8 : 1);
    const edge = (t: number, sg: number): V => {
      const q = at(t, drop);
      return [q[0] + side[0] * p.wid * width(t) * sg, q[1] - (light ? 0 : 0.004 * width(t)), q[2] + side[2] * p.wid * width(t) * sg];
    };
    for (let q = 0; q < steps.length - 1; q++) {
      const t0 = steps[q]!, t1 = steps[q + 1]!;
      const c0 = mixc(green, tip, t0), c1 = mixc(green, tip, t1);
      const m0 = at(t0, drop), m1 = at(t1, drop);
      // Two halves meeting at the midrib (a fold), each side a little darker underneath.
      for (const sg of [-1, 1]) {
        const e0 = edge(t0, sg), e1 = edge(t1, sg);
        const lit = sg > 0 ? 1 : 0.88;
        if (sg > 0) {
          m.tri(m0, e0, e1, shade(c0, lit), shade(c0, lit), shade(c1, lit), 1);
          m.tri(m0, e1, m1, shade(c0, lit), shade(c1, lit), shade(c1, lit), 1);
          m.tri(m0, e1, e0, shade(c0, 0.6), shade(c1, 0.6), shade(c0, 0.6), 1);
          m.tri(m0, m1, e1, shade(c0, 0.6), shade(c1, 0.6), shade(c1, 0.6), 1);
        } else {
          m.tri(m0, e1, e0, shade(c0, lit), shade(c1, lit), shade(c0, lit), 1);
          m.tri(m0, m1, e1, shade(c0, lit), shade(c1, lit), shade(c1, lit), 1);
          m.tri(m0, e0, e1, shade(c0, 0.6), shade(c0, 0.6), shade(c1, 0.6), 1);
          m.tri(m0, e1, m1, shade(c0, 0.6), shade(c1, 0.6), shade(c1, 0.6), 1);
        }
      }
    }
  }
  if (p.bract && !light) for (let k = 0; k < 4; k++) blob(m, [0.01 * k, 0.1 + k * 0.022, (k % 2) * 0.01], 0.014, { squash: 0.6, sx: 1.4, detail: 0, seed: k + 3, colour: lin(p.bract), top: mixc(lin(p.bract), lin(0xf2c94c), 0.5), jag: 0.3, t: 0 });
}

type Flower = Extract<Gen, { t: 'flower' }>;

function flower(m: Mesher, p: Flower, r: R, far: boolean, seed: number): void {
  const light = far || LOW.on;
  const petal = lin(p.petal), centre = lin(p.centre ?? 0xe8b830);
  const stem = lin(0x5d8a3c);
  const n = light ? Math.ceil(p.n * 0.6) : p.n;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = 0.01 + r() * 0.035;
    const hgt = p.h * (0.75 + 0.5 * r());
    const top: V = [Math.cos(a) * d * 1.4, hgt, Math.sin(a) * d * 1.4];
    const pc = shade(petal, 0.9 + 0.2 * r());
    prism(m, [Math.cos(a) * d, -0.005, Math.sin(a) * d], top, 0.0025, 0.002, 3, stem, i, 1);
    // Leaves at the foot.
    if (!light) blade(m, [Math.cos(a) * d, -0.005, Math.sin(a) * d], [Math.cos(a + 1) * 0.6, 0, Math.sin(a + 1) * 0.6], 0.035, 0.007, stem, lin(0x86b050), 2);
    switch (p.style) {
      case 'daisy':
      case 'star':
      case 'big': {
        const pr = p.style === 'big' ? 0.03 : p.style === 'star' ? 0.013 : 0.018;
        const np = light ? 5 : p.style === 'star' ? 5 : p.style === 'big' ? 14 : 10;
        const cup = p.style === 'star' ? 0.004 : 0.006;
        for (let k = 0; k < np; k++) {
          const p0 = (k / np) * Math.PI * 2, w = (Math.PI / np) * (p.style === 'star' ? 0.9 : 0.55);
          const tipA: V = [top[0] + Math.cos(p0) * pr, top[1] + cup, top[2] + Math.sin(p0) * pr];
          const sa: V = [top[0] + Math.cos(p0 - w) * pr * 0.45, top[1] + cup * 0.5, top[2] + Math.sin(p0 - w) * pr * 0.45];
          const sb: V = [top[0] + Math.cos(p0 + w) * pr * 0.45, top[1] + cup * 0.5, top[2] + Math.sin(p0 + w) * pr * 0.45];
          m.tri(top, sa, tipA, shade(pc, 0.85), pc, shade(pc, 1.12), 0);
          m.tri(top, tipA, sb, shade(pc, 0.85), shade(pc, 1.12), pc, 0);
          m.tri(top, tipA, sa, shade(pc, 0.6), shade(pc, 0.7), shade(pc, 0.6), 0);
          m.tri(top, sb, tipA, shade(pc, 0.6), shade(pc, 0.6), shade(pc, 0.7), 0);
        }
        blob(m, [top[0], top[1] + 0.003, top[2]], pr * (p.style === 'big' ? 0.45 : 0.3), { squash: 0.6, detail: 0, seed: i, colour: centre, jag: 0.1, t: 0 });
        break;
      }
      case 'cup': {
        const rim: V[] = [];
        const np = light ? 4 : 6;
        for (let k = 0; k < np; k++) rim.push([top[0] + Math.cos((k / np) * 6.283) * 0.014, top[1] + 0.02, top[2] + Math.sin((k / np) * 6.283) * 0.014]);
        for (let k = 0; k < np; k++) {
          const q = rim[k]!, q2 = rim[(k + 1) % np]!;
          const tipP: V = [(q[0] + q2[0]) / 2 + (((q[0] + q2[0]) / 2 - top[0]) * 0.3), top[1] + 0.026, (q[2] + q2[2]) / 2 + (((q[2] + q2[2]) / 2 - top[2]) * 0.3)];
          m.tri(top, q, q2, shade(pc, 0.75), pc, pc, 0);
          m.tri(q, tipP, q2, pc, shade(pc, 1.15), pc, 0);
          m.tri(top, q2, q, shade(pc, 0.55), shade(pc, 0.7), shade(pc, 0.7), 0);
        }
        if (p.centre && !light) blob(m, [top[0], top[1] + 0.008, top[2]], 0.005, { detail: 0, seed: i, colour: centre, jag: 0, t: 0 });
        break;
      }
      case 'spike':
        for (let k = 0; k < (light ? 4 : 8); k++) blob(m, [top[0], top[1] - 0.045 + k * 0.008, top[2]], 0.009 - k * 0.0008, { detail: 0, seed: i * 7 + k, colour: shade(pc, 0.8 + 0.06 * k), jag: 0.3, t: 0 });
        break;
      case 'bell': {
        // Bells hanging along an arching tip.
        for (let k = 0; k < (light ? 2 : 5); k++) {
          const at: V = [top[0] + Math.cos(a) * k * 0.006, top[1] - k * 0.007, top[2] + Math.sin(a) * k * 0.006];
          cone(m, [at[0], at[1] - 0.012, at[2]], 0.007, 0.012, 5, seed + k, shade(pc, 0.8), pc);
        }
        break;
      }
      case 'umbel':
        for (let k = 0; k < (light ? 4 : 12); k++) {
          const b = r() * Math.PI * 2, rr = r() * 0.016;
          blob(m, [top[0] + Math.cos(b) * rr, top[1] + 0.003 - rr * 0.2, top[2] + Math.sin(b) * rr], 0.0045, { detail: 0, seed: k, colour: pc, jag: 0.2, t: 0 });
        }
        break;
    }
  }
}

type Tuft = Extract<Gen, { t: 'tuft' }>;

function tuft(m: Mesher, p: Tuft, r: R, far: boolean, seed: number): void {
  const light = far || LOW.on;
  const base = lin(p.base), tip = lin(p.tip);
  const n = light ? Math.ceil(p.n * 0.6) : p.n;
  if (p.style === 'papyrus' && p.h > 0.4) {
    // Bamboo: tall jointed canes with sprays of narrow leaves up top.
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2, d = r() * 0.06;
      const b: V = [Math.cos(a) * d, -0.02, Math.sin(a) * d];
      const top: V = [b[0] * 1.6 + (r() - 0.5) * 0.04, p.h * (0.7 + 0.4 * r()), b[2] * 1.6 + (r() - 0.5) * 0.04];
      const joints = light ? 2 : 5;
      for (let k = 0; k < joints; k++) prism(m, along(b, top, k / joints), along(b, top, (k + 1) / joints), 0.008, 0.007, light ? 3 : 5, shade(base, k % 2 ? 0.9 : 1), seed + i * 9 + k);
      if (!light) for (let k = 0; k < 7; k++) {
        const at = along(b, top, 0.55 + 0.45 * r());
        const c = r() * Math.PI * 2;
        leaf(m, at, [Math.cos(c), -0.3, Math.sin(c)], 0.06, 0.008, shade(tip, 0.85 + 0.25 * r()), [top[0], top[1] * 0.7, top[2]], p.h);
      }
    }
    return;
  }
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2;
    const tussock = p.style === 'tussock';
    const d = r() * (tussock ? 0.02 : 0.035);
    const tall = i % 4 === 0 ? 1.4 : 0.75 + 0.5 * r();
    const foot: V = [Math.cos(a) * d, -0.005, Math.sin(a) * d];
    const out = tussock ? 0.45 + 0.4 * r() : p.style === 'reed' || p.style === 'cattail' || p.style === 'papyrus' ? 0.1 : 0.25 + 0.3 * r();
    const l = p.h * tall * (0.75 + 0.5 * r());
    blade(m, foot, [Math.cos(a) * out, 0, Math.sin(a) * out], l, tussock ? 0.003 : 0.0055, shade(base, 0.9 + 0.2 * r()), tip, light ? 2 : 3);
    if (light) continue;
    if (p.style === 'cattail' && i % 3 === 0) {
      const top: V = [foot[0] + Math.cos(a) * 0.01, l * 0.95, foot[2] + Math.sin(a) * 0.01];
      prism(m, [top[0], top[1] - 0.035, top[2]], top, 0.007, 0.006, 5, lin(p.head ?? 0x6b4428), i);
    } else if (p.style === 'reed' && i % 3 === 0) {
      blob(m, [foot[0] + Math.cos(a) * 0.012, l * 0.98, foot[2] + Math.sin(a) * 0.012], 0.012, { squash: 1.6, sx: 0.6, sz: 0.6, detail: 0, seed: i, colour: lin(p.head ?? 0xa88a68), jag: 0.4, t: 1 });
    } else if (p.style === 'pampas' && i % 3 === 0) {
      blob(m, [foot[0] + Math.cos(a) * 0.015, l * 1.05, foot[2] + Math.sin(a) * 0.015], 0.011, { squash: 2.8, sx: 0.45, sz: 0.45, detail: 0, seed: i, colour: lin(p.head ?? 0xf0e8d0), jag: 0.35, t: 1 });
    } else if (p.style === 'papyrus' && i % 2 === 0) {
      const top: V = [foot[0] + Math.cos(a) * 0.01, l, foot[2] + Math.sin(a) * 0.01];
      for (let k = 0; k < 10; k++) {
        const b = (k / 10) * Math.PI * 2;
        blade(m, top, [Math.cos(b) * 1.5, 0, Math.sin(b) * 1.5], 0.035, 0.0025, tip, shade(tip, 1.2), 1);
      }
    } else if (p.style === 'grass' && i % 5 === 0) {
      blob(m, [foot[0] + Math.cos(a) * d * 0.3, l * 0.9, foot[2] + Math.sin(a) * d * 0.3], 0.006, { detail: 0, seed: i, colour: lin(0xc9b86a), jag: 0.2, t: 1 });
    }
  }
}

type Cushion = Extract<Gen, { t: 'cushion' }>;

function cushion(m: Mesher, p: Cushion, r: R, far: boolean, seed: number): void {
  const light = far || LOW.on;
  const c = lin(p.colour), acc = lin(p.accent);
  switch (p.style) {
    case 'moss':
    case 'lichen': {
      const flat = p.style === 'lichen' ? 0.15 : 0.3;
      for (let i = 0; i < (light ? 4 : 9); i++) {
        const a = r() * Math.PI * 2, d = r() * 0.055;
        blob(m, [Math.cos(a) * d, -0.004, Math.sin(a) * d], 0.018 + r() * 0.025, { squash: flat, detail: 0, seed: seed * 11 + i, colour: shade(c, 0.85 + 0.3 * r()), top: mixc(c, acc, 0.35 + 0.4 * r()), jag: 0.45 });
      }
      break;
    }
    case 'mushroom': {
      // Forms: red with white spots, brown, pale.
      const form = seed % 3;
      const cap = form === 0 ? c : form === 1 ? lin(0x8a5a3a) : lin(0xe8dcc0);
      const n = light ? 2 : 3 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r() * 0.8, d = i === 0 ? 0 : 0.028 + r() * 0.03;
        const h = 0.03 + r() * 0.03;
        const b: V = [Math.cos(a) * d, -0.004, Math.sin(a) * d];
        prism(m, b, [b[0], h, b[2]], 0.0045, 0.0035, 5, acc, i, 0);
        const s = 0.008 + h * 0.3;
        blob(m, [b[0], h, b[2]], s, { squash: 0.45, flat: 0.15, detail: light ? 0 : 1, seed: seed + i, colour: shade(cap, 0.8), top: cap, jag: 0.1, t: 0 });
        if (form === 0 && !light) for (let k = 0; k < 5; k++) {
          const q = (k / 5) * Math.PI * 2 + i;
          blob(m, [b[0] + Math.cos(q) * s * 0.55, h + s * 0.32, b[2] + Math.sin(q) * s * 0.55], s * 0.14, { detail: 0, seed: k, colour: acc, jag: 0, t: 0 });
        }
      }
      break;
    }
    case 'heather':
    case 'lavender': {
      const lav = p.style === 'lavender';
      blob(m, [0, 0.01, 0], 0.035, { squash: 0.55, detail: 0, seed, colour: c, top: shade(c, 1.3), jag: 0.25, t: 1 });
      const n = light ? 6 : lav ? 14 : 26;
      for (let i = 0; i < n; i++) {
        const a = r() * Math.PI * 2, d = 0.005 + r() * 0.03, hgt = (lav ? 0.07 : 0.04) + r() * (lav ? 0.05 : 0.02);
        const base: V = [Math.cos(a) * d, 0.01, Math.sin(a) * d];
        const top: V = [Math.cos(a) * (d + 0.012), hgt, Math.sin(a) * (d + 0.012)];
        const bloomLen = lav ? 0.03 : hgt * 0.5;
        prism(m, base, [top[0], top[1] - bloomLen, top[2]], 0.002, 0.0015, 3, shade(c, 1.1), i, 1);
        prism(m, [top[0], top[1] - bloomLen, top[2]], top, lav ? 0.006 : 0.005, 0.002, light ? 3 : 4, shade(acc, 0.8 + 0.4 * r()), i, 0);
      }
      break;
    }
  }
}
