import * as THREE from 'three';
import { groundAt } from './World.js';

/**
 * BREATHE ground level of detail (owner 2026-12-16: "try the LOD update"; terrain v3 plan, phase 5 plan B, a
 * simpler form, proposal). The planet's ground stays one coarse mesh; round the view a fine patch replaces it: the
 * coarse triangles there, each split into `split`² smaller ones whose corners take the land's real height, so cliffs
 * and ridges are sharp up close. Everything else a corner carries (colour, life, rock, sand, snow) is blended from the
 * coarse triangle's corners, so the patch looks the same as the ground it replaces, only finer. The patch's own outer
 * edges stay straight (the coarse edges exactly), so it meets the coarse ground with no cracks; the coarse ground is
 * hidden (discarded in its shader) inside the patch. It is rebuilt a little at a time as the view moves.
 */
export const PATCH = {
  /** World units round the view's middle that are fine; how many pieces each coarse edge splits into. */
  reach: 9,
  split: 3,
  /** Rebuild once the view's middle has moved this far (world units); milliseconds of building per frame. */
  move: 1.6,
  budget: 5,
};

export interface DetailSource {
  dirs: Float32Array;
  pos: Float32Array;
  normal: Float32Array;
  /** The coarse ground's attributes besides position and normal (colour, aMat, ...), shared with it. */
  attrs: Record<string, THREE.BufferAttribute>;
  chunks: readonly { dir: THREE.Vector3; ang: number; index: ArrayLike<number> }[];
  /** World radius, and the coarse mesh's edge length (world units). */
  R: number;
  edge: number;
}

/** Shader uniforms that hide the coarse ground inside the patch (shared by the ground's material and its shadow). */
export interface PatchUniforms {
  uPatchC: { value: THREE.Vector3 };
  uPatchCos: { value: number };
}

interface Built {
  geo: THREE.BufferGeometry;
  parent: Uint32Array;
  weight: Float32Array;
  centre: THREE.Vector3;
}

export class GroundDetail {
  readonly mesh: THREE.Mesh;
  /** For the coarse ground: hide it inside the patch. (2: hide nothing.) */
  readonly hide: PatchUniforms = { uPatchC: { value: new THREE.Vector3(0, 1, 0) }, uPatchCos: { value: 2 } };
  private centre: THREE.Vector3 | null = null;
  private job: Generator<void, Built> | null = null;
  private parent: Uint32Array = new Uint32Array(0);
  private weight: Float32Array = new Float32Array(0);
  private next = 0;

  constructor(private readonly src: DetailSource, material: THREE.Material) {
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.visible = false;
    this.mesh.frustumCulled = false;
  }

  /** Each frame: start or continue a rebuild round `mid` (unit direction), refresh a share of the patch's colours. `on` false (orbit): coarse only. */
  update(mid: THREE.Vector3, on: boolean): void {
    if (!on) {
      this.mesh.visible = false;
      this.hide.uPatchCos.value = 2;
      this.centre = null;
      this.job = null;
      return;
    }
    if (!this.job && (!this.centre || this.centre.angleTo(mid) * this.src.R > PATCH.move)) this.job = this.build(mid.clone());
    if (this.job) {
      const t0 = performance.now();
      let r = this.job.next();
      while (!r.done && performance.now() - t0 < PATCH.budget) r = this.job.next();
      if (r.done) {
        this.job = null;
        this.swap(r.value);
      }
    }
    this.refresh(20000);
  }

  private swap(b: Built): void {
    this.mesh.geometry.dispose();
    this.mesh.geometry = b.geo;
    this.parent = b.parent;
    this.weight = b.weight;
    this.next = 0;
    this.centre = b.centre;
    this.mesh.visible = true;
    // Hide the coarse ground well inside the patch (every coarse triangle reaching in there is part of the patch).
    this.hide.uPatchC.value.copy(b.centre);
    this.hide.uPatchCos.value = Math.cos((PATCH.reach - this.src.edge * 1.6) / this.src.R);
    this.refresh(Infinity);
  }

  /** Copy the coarse ground's changing colours (life, snow) onto the patch, `count` corners at a time. */
  private refresh(count: number): void {
    const n = this.weight.length / 3;
    if (n === 0) return;
    const end = Math.min(n, this.next + count);
    for (const name of ['color', 'aSurf']) {
      const from = this.src.attrs[name]!, to = this.mesh.geometry.getAttribute(name) as THREE.BufferAttribute;
      const s = from.itemSize, a = from.array as Float32Array, o = to.array as Float32Array;
      for (let v = this.next; v < end; v++)
        for (let k = 0; k < s; k++) {
          let x = 0;
          for (let j = 0; j < 3; j++) x += a[this.parent[v * 3 + j]! * s + k]! * this.weight[v * 3 + j]!;
          o[v * s + k] = x;
        }
      to.clearUpdateRanges();
      to.addUpdateRange(this.next * s, (end - this.next) * s);
      to.needsUpdate = true;
    }
    this.next = end >= n ? 0 : end;
  }

  /** Build a patch round `c`, a slice at a time (each `yield` a pause). */
  private *build(c: THREE.Vector3): Generator<void, Built> {
    const { dirs, pos, normal, attrs, chunks, R } = this.src;
    const n = dirs.length / 3;
    const a = PATCH.reach / R, cosA = Math.cos(a);
    const near = (v: number): boolean => dirs[v * 3]! * c.x + dirs[v * 3 + 1]! * c.y + dirs[v * 3 + 2]! * c.z >= cosA;
    // The coarse triangles with any corner inside the reach.
    const tris: number[] = [];
    for (const ch of chunks) {
      if (ch.dir.dot(c) < Math.cos(Math.min(Math.PI, a + ch.ang + 0.02))) continue;
      const idx = ch.index;
      for (let t = 0; t < idx.length; t += 3) if (near(idx[t]!) || near(idx[t + 1]!) || near(idx[t + 2]!)) tris.push(idx[t]!, idx[t + 1]!, idx[t + 2]!);
    }
    yield;
    // Edges used by one patch triangle only are its outer edges: they stay straight, as the coarse ground's are.
    const edgeKey = (p: number, q: number): number => (p < q ? p * n + q : q * n + p);
    const uses = new Map<number, number>();
    for (let t = 0; t < tris.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const k = edgeKey(tris[t + e]!, tris[t + ((e + 1) % 3)]!);
        uses.set(k, (uses.get(k) ?? 0) + 1);
      }
    yield;
    const K = PATCH.split;
    const ids = new Map<number, number>();
    const P: number[] = [], par: number[] = [], wt: number[] = [], rim: number[] = [], index: number[] = [];
    const grid: number[] = new Array((K + 1) * (K + 1)).fill(0);
    let made = 0;
    for (let t = 0; t < tris.length; t += 3) {
      const v0 = tris[t]!, v1 = tris[t + 1]!, v2 = tris[t + 2]!;
      for (let i = 0; i <= K; i++)
        for (let j = 0; j <= K - i; j++) {
          // Weights of v0, v1, v2 at this point.
          const w1 = i / K, w2 = j / K, w0 = 1 - w1 - w2;
          const on = [w0 > 1e-6, w1 > 1e-6, w2 > 1e-6];
          const count = Number(on[0]) + Number(on[1]) + Number(on[2]);
          let key = -1;
          let straight = false;
          if (count === 1) {
            key = on[0] ? v0 : on[1] ? v1 : v2;
            straight = true;
          } else if (count === 2) {
            // A point on an edge: shared with the triangle across it.
            const [p, q, wq] = !on[0] ? [v1, v2, w2] : !on[1] ? [v0, v2, w2] : [v0, v1, w1];
            const lo = Math.min(p, q), hi = Math.max(p, q), steps = Math.round((hi === q ? wq : 1 - wq) * K);
            key = n + (lo * n + hi) * (K + 1) + steps;
            straight = uses.get(edgeKey(p, q)) === 1;
          }
          let id = key >= 0 ? ids.get(key) : undefined;
          if (id === undefined) {
            id = P.length / 3;
            if (key >= 0) ids.set(key, id);
            par.push(v0, v1, v2);
            wt.push(w0, w1, w2);
            if (straight) {
              for (let k = 0; k < 3; k++) P.push(pos[v0 * 3 + k]! * w0 + pos[v1 * 3 + k]! * w1 + pos[v2 * 3 + k]! * w2);
              if (count === 2) rim.push(id);
            } else {
              let x = dirs[v0 * 3]! * w0 + dirs[v1 * 3]! * w1 + dirs[v2 * 3]! * w2;
              let y = dirs[v0 * 3 + 1]! * w0 + dirs[v1 * 3 + 1]! * w1 + dirs[v2 * 3 + 1]! * w2;
              let z = dirs[v0 * 3 + 2]! * w0 + dirs[v1 * 3 + 2]! * w1 + dirs[v2 * 3 + 2]! * w2;
              const l = Math.hypot(x, y, z);
              x /= l; y /= l; z /= l;
              const r = R + groundAt(x, y, z).h;
              P.push(x * r, y * r, z * r);
              if (++made % 400 === 0) yield;
            }
          }
          grid[i * (K + 1) + j] = id;
        }
      // The small triangles, wound as the coarse one.
      for (let i = 0; i < K; i++)
        for (let j = 0; j < K - i; j++) {
          const g = (ii: number, jj: number): number => grid[ii * (K + 1) + jj]!;
          index.push(g(i, j), g(i + 1, j), g(i, j + 1));
          if (i + j < K - 1) index.push(g(i + 1, j), g(i + 1, j + 1), g(i, j + 1));
        }
    }
    yield;
    const nv = P.length / 3;
    const parent = Uint32Array.from(par), weight = Float32Array.from(wt);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3));
    geo.setIndex(new THREE.BufferAttribute(nv > 65535 ? Uint32Array.from(index) : Uint16Array.from(index), 1));
    // Every other attribute blended from the coarse corners.
    for (const [name, attr] of Object.entries(attrs)) {
      const s = attr.itemSize, from = attr.array as ArrayLike<number>, to = new Float32Array(nv * s);
      for (let v = 0; v < nv; v++)
        for (let k = 0; k < s; k++) to[v * s + k] = from[parent[v * 3]! * s + k]! * weight[v * 3]! + from[parent[v * 3 + 1]! * s + k]! * weight[v * 3 + 1]! + from[parent[v * 3 + 2]! * s + k]! * weight[v * 3 + 2]!;
      const b = new THREE.BufferAttribute(to, s);
      if (name === 'color' || name === 'aSurf') b.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, b);
    }
    yield;
    geo.computeVertexNormals();
    // On the patch's rim the coarse ground's own normals, so the two shade alike where they meet.
    const nor = geo.getAttribute('normal') as THREE.BufferAttribute, na = nor.array as Float32Array;
    for (const v of rim) {
      let x = 0, y = 0, z = 0;
      for (let j = 0; j < 3; j++) {
        const p = parent[v * 3 + j]!, w = weight[v * 3 + j]!;
        x += normal[p * 3]! * w; y += normal[p * 3 + 1]! * w; z += normal[p * 3 + 2]! * w;
      }
      const l = Math.hypot(x, y, z) || 1;
      na[v * 3] = x / l; na[v * 3 + 1] = y / l; na[v * 3 + 2] = z / l;
    }
    geo.computeBoundingSphere();
    return { geo, parent, weight, centre: c };
  }
}
