/** Shared helpers for the sculpted models (the mandrake, the old boot): noise, skins of points, a fine grain. */
import * as THREE from 'three';

export type P = readonly [number, number, number];

const hash = (x: number, y: number, z: number): number => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** Smooth 3D value noise, 0..1. */
export function noise(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const s = (t: number): number => t * t * (3 - 2 * t);
  const [u, v, w] = [s(x - i), s(y - j), s(z - k)];
  const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
  const at = (a: number, b: number, c: number): number => hash(i + a, j + b, k + c);
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}

/** Folds: thin valleys (near 1) where the noise crosses its middle. */
export const crease = (x: number, y: number, z: number): number => (1 - Math.abs(noise(x, y, z) * 2 - 1)) ** 6;

/** Gathers the points and colours (sRGB 0..255) of one or more grids into a single smooth-shaded geometry. */
export class Skin {
  private pos: number[] = [];
  private col: number[] = [];
  private uv: number[] = [];
  private idx: number[] = [];
  private c = new THREE.Color();

  /** `at(i, j)` for i 0..rows and j 0..cols; with `closed` the last column is the first again (no seam). */
  grid(rows: number, cols: number, closed: boolean, at: (i: number, j: number) => { p: P; c: P }): void {
    const base = this.pos.length / 3;
    const n = closed ? cols : cols + 1;
    for (let i = 0; i <= rows; i++) {
      for (let j = 0; j < n; j++) {
        const { p, c } = at(i, j);
        this.pos.push(p[0], p[1], p[2]);
        this.c.setRGB(Math.max(0, Math.min(255, c[0])) / 255, Math.max(0, Math.min(255, c[1])) / 255, Math.max(0, Math.min(255, c[2])) / 255, THREE.SRGBColorSpace);
        this.col.push(this.c.r, this.c.g, this.c.b);
        this.uv.push((j / cols) * 8, (i / rows) * 6);
      }
    }
    for (let i = 0; i < rows; i++) {
      for (let j = 0; j < cols; j++) {
        const a = base + i * n + j;
        const b = base + i * n + ((j + 1) % n);
        this.idx.push(a, b, a + n, b, b + n, a + n);
      }
    }
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx);
    g.computeVertexNormals();
    return g;
  }
}

let hide: THREE.CanvasTexture | undefined;
/** Pebbled leather: small rounded cells with fine grooves between them (wraps). */
export function pebbles(): THREE.CanvasTexture {
  if (hide) return hide;
  const S = 256;
  const N = 14;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const [u, v] = [(x / S) * N, (y / S) * N];
      let near = 9;
      let next = 9;
      for (let j = -1; j <= 1; j++) {
        for (let i = -1; i <= 1; i++) {
          const [cu, cv] = [Math.floor(u) + i, Math.floor(v) + j];
          const d = Math.hypot(u - cu - hash((cu + N) % N, (cv + N) % N, 1), v - cv - hash((cu + N) % N, (cv + N) % N, 2));
          if (d < near) [near, next] = [d, near];
          else if (d < next) next = d;
        }
      }
      const b = 90 + Math.min(1, (next - near) * 2.4) * 120 + noise(x / 3, y / 3, 5) * 30;
      img.data.set([b, b, b, 255], (y * S + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
  hide = new THREE.CanvasTexture(c);
  hide.wrapS = hide.wrapT = THREE.RepeatWrapping;
  hide.repeat.set(3, 2);
  return hide;
}

let bump: THREE.CanvasTexture | undefined;
/** A fine pored grain, for leather and root skin. */
export function grain(): THREE.CanvasTexture {
  if (bump) return bump;
  const S = 512;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const img = g.createImageData(S, S);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const v = 120 + noise(x / 7, y / 7, 1) * 90 + noise(x / 3, y / 3, 2) * 50 - crease(x / 22, y / 22, 3) * 80;
      img.data.set([v, v, v, 255], (y * S + x) * 4);
    }
  }
  g.putImageData(img, 0, 0);
  bump = new THREE.CanvasTexture(c);
  bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
  return bump;
}

/** A lumpy, wrinkled root along a path, tapering, ruddy where `flush` says. */
export function root(out: Skin, path: readonly P[], r0: number, r1: number, flush: number, seed: number, wood: P = [166, 120, 70], red: P = [44, 54, 26]): void {
  const curve = new THREE.CatmullRomCurve3(path.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  const rows = Math.max(16, Math.round(curve.getLength() / 0.0028));
  const cols = r0 > 0.006 ? 22 : 7;
  const frames = curve.computeFrenetFrames(rows, false);
  out.grid(rows, cols, true, (i, j) => {
    const u = i / rows;
    const centre = curve.getPointAt(u);
    const a = (j / cols) * Math.PI * 2;
    const n = frames.normals[i]!;
    const b = frames.binormals[i]!;
    const d = [n.x * Math.cos(a) + b.x * Math.sin(a), n.y * Math.cos(a) + b.y * Math.sin(a), n.z * Math.cos(a) + b.z * Math.sin(a)] as const;
    let r = (r0 + (r1 - r0) * u) * (i === rows ? 0.05 : 1);
    const q = [centre.x + d[0] * r, centre.y + d[1] * r, centre.z + d[2] * r] as const;
    const lump = noise(q[0] * 90 + seed, q[1] * 90, q[2] * 90) - 0.5 + (noise(q[0] * 300, q[1] * 300, q[2] * 300 + seed) - 0.5) * 0.45;
    const ring = crease(u * rows * 0.16 + noise(a * 2, u * 20, seed) * 1.5, seed, 0.5);
    r *= 1 + lump * 0.55 - ring * 0.14;
    const t = flush * (0.4 + noise(u * 7, a, seed) * 0.8);
    // Fine lengthwise fibres, as roots have.
    const fibre = crease(a * 3.2 + noise(u * 14, a, seed) * 1.4, u * 3, seed);
    r *= 1 - fibre * 0.1;
    const shade = 1 + lump * 0.6 - ring * 0.35 - fibre * 0.25;
    return {
      p: [centre.x + d[0] * r, centre.y + d[1] * r, centre.z + d[2] * r],
      c: [(wood[0] - red[0] * t) * shade, (wood[1] - red[1] * t) * shade, (wood[2] - red[2] * t) * shade],
    };
  });
}
