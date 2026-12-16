/**
 * BREATHE model building blocks: a triangle collector (Mesher) and the shapes every plant and stone is made of
 * (lumpy blobs, tapered prisms, ragged cones, bent blades), plus colour helpers and a seeded random stream.
 */
import * as THREE from 'three';
import { hash3 } from './World.js';

export type V = [number, number, number];
export type RGB = [number, number, number];



export const lin = (hex: number): RGB => {
  const c = new THREE.Color(hex);
  return [c.r, c.g, c.b];
};
export const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
export const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/** A seeded random stream. */
export function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Collects flat-shaded triangles with colours and a tint flag. */
export class Mesher {
  readonly pos: number[] = [];
  readonly col: number[] = [];
  readonly tint: number[] = [];
  /** Normals per corner; faces built without `round` take their own face normal (faceted). */
  readonly nrm: number[] = [];
  /** 1 on leaves (soft wrap light and glow with the sun behind, lifeMaterial), 0 elsewhere. */
  readonly leaf: number[] = [];
  /** 1 on stone: its top takes the instance colour (moss, snow, sand, ash), lifeMaterial. */
  readonly stone: number[] = [];

  /**
   * One face. `round`: the centre of the leaf mass it belongs to; its corners then take normals pointing out from
   * that centre (polish plan A1: a crown shades as one soft volume, not many glinting facets).
   */
  tri(a: V, b: V, c: V, ca: RGB, cb: RGB = ca, cc: RGB = ca, t = 0, round?: V, stone = false): void {
    // A zero-size face (a flattened or pointed shape) has no normal: it would light as NaN.
    const e = cross3([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]);
    const el = Math.hypot(e[0], e[1], e[2]);
    if (el < 1e-9) return;
    this.pos.push(...a, ...b, ...c);
    this.col.push(...ca, ...cb, ...cc);
    this.tint.push(t, t, t);
    const f: V = [e[0] / el, e[1] / el, e[2] / el];
    for (const p of [a, b, c]) {
      if (!round) this.nrm.push(...f);
      else {
        const o = norm3([p[0] - round[0], p[1] - round[1], p[2] - round[2]]);
        // Stone keeps more of its facets than leaves (soft, still cut).
        const k = stone ? 0.5 : 0.85;
        this.nrm.push(...norm3([o[0] * k + f[0] * (1 - k), o[1] * k + f[1] * (1 - k), o[2] * k + f[2] * (1 - k)]));
      }
      this.leaf.push(round && !stone ? 1 : 0);
      this.stone.push(stone ? 1 : 0);
    }
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.tint, 1));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute('aLeaf', new THREE.Float32BufferAttribute(this.leaf, 1));
    g.setAttribute('aStone', new THREE.Float32BufferAttribute(this.stone, 1));
    g.computeBoundingSphere();
    return g;
  }
}

export const icoCache = new Map<number, Float32Array>();
export const ico = (detail: number): Float32Array => {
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
export const LOW = { on: false };
export function blob(m: Mesher, c: V, r: number, o: { squash?: number; detail?: number; seed: number; colour: RGB; top?: RGB; jag?: number; t?: number; flat?: number; round?: V; inner?: number; stone?: boolean; sx?: number; sz?: number; cut?: boolean }): void {
  const p = ico(LOW.on ? 0 : o.detail ?? 1);
  const jag = o.jag ?? 0.3;
  const sq = o.squash ?? 1;
  const top = o.top ?? shade(o.colour, 1.3);
  const vert = (i: number): { v: V; c: RGB } => {
    const x = p[i]!, y = p[i + 1]!, z = p[i + 2]!;
    const k = 1 + jag * (hash3(Math.round(x * 1000), Math.round(y * 1000), Math.round(z * 1000), o.seed) - 0.5);
    let yy = y * k * sq;
    if (o.flat !== undefined) yy = Math.max(yy, -o.flat);
    const light = Math.max(0, Math.min(1, y * 0.5 + 0.5));
    const v: V = [c[0] + x * k * r * (o.sx ?? 1), c[1] + yy * r, c[2] + z * k * r * (o.sz ?? 1)];
    let col = mixc(shade(o.colour, o.stone ? 0.45 : 0.62), top, light);
    // Stone: faint layers (strata) across it.
    if (o.stone) col = shade(col, 0.9 + 0.1 * Math.sin(yy * r * 140 + o.seed));
    // Inner shadow (polish plan A3): leaves deep inside and under the whole crown darker.
    if (o.round && o.inner) {
      const d = Math.hypot(v[0] - o.round[0], (v[1] - o.round[1]) * 1.3, v[2] - o.round[2]) / o.inner;
      col = shade(col, 0.55 + 0.45 * Math.min(1, d) * (0.75 + 0.25 * Math.sign(v[1] - o.round[1])));
    }
    return { v, c: col };
  };
  for (let i = 0; i < p.length; i += 9) {
    const a = vert(i), b = vert(i + 3), d = vert(i + 6);
    m.tri(a.v, b.v, d.v, a.c, b.c, d.c, o.t ?? 1, o.stone ? (o.cut ? undefined : c) : o.round, o.stone);
  }
}

/** A tapered prism from a to b (a trunk or branch), slightly irregular round its sides. */
export function prism(m: Mesher, a: V, b: V, r0: number, r1: number, sides: number, colour: RGB, seed: number, t = 0): void {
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
export function cone(m: Mesher, base: V, r: number, h: number, sides: number, seed: number, colour: RGB, tip: RGB, round?: V): void {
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
    m.tri(p, q, apex, colour, colour, tip, 1, round ?? [base[0], base[1] - r * 0.7, base[2]]);
    m.tri(q, p, under, low, low, shade(colour, 0.45), 1);
  }
}

/** A bent blade (grass, a leaf): base half-width w, length l along `up` leaning towards `lean`. */
export function blade(m: Mesher, base: V, lean: V, l: number, w: number, colour: RGB, tip: RGB, segs: number): void {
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


export function cross3(a: V, b: V): V {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}
export function norm3(a: V): V {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}
