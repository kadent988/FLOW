/**
 * BREATHE water rules (owner 2026-12-15: "actual waves that come in to the shore, tide, flowing rivers"). Pure,
 * no drawing. Over the ground's own mesh (corner directions, triangles, heights above sea level):
 * - dist: how far each corner is from the still-water shoreline (world units; negative on land just above it),
 * - away: the unit direction pointing away from the nearest shore (waves run the other way, towards it),
 * - reach: how far each wet corner is from open water (more than OPEN from any shore); lakes never reach it.
 */
export const OPEN = 1.0;
export const NO_REACH = 99;

export interface ShoreField {
  dist: Float32Array;
  away: Float32Array;
  reach: Float32Array;
}

/** Min-heap of (key, id) pairs for the two searches below. */
export class Heap {
  private k: number[] = [];
  private v: number[] = [];
  get size(): number {
    return this.k.length;
  }
  push(key: number, id: number): void {
    const k = this.k, v = this.v;
    let i = k.length;
    k.push(key);
    v.push(id);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p]! <= key) break;
      k[i] = k[p]!;
      v[i] = v[p]!;
      i = p;
    }
    k[i] = key;
    v[i] = id;
  }
  /** Removes the smallest; returns its id (its key is in `top` before the call). */
  pop(): number {
    const k = this.k, v = this.v;
    const out = v[0]!;
    const lk = k.pop()!, lv = v.pop()!;
    const n = k.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && k[c + 1]! < k[c]!) c++;
        if (k[c]! >= lk) break;
        k[i] = k[c]!;
        v[i] = v[c]!;
        i = c;
      }
      k[i] = lk;
      v[i] = lv;
    }
    return out;
  }
  get top(): number {
    return this.k[0]!;
  }
}

/** Each corner's neighbours (compressed rows), from the triangles. */
export function neighbours(n: number, index: ArrayLike<number>): { start: Uint32Array; list: Uint32Array } {
  const count = new Uint32Array(n + 1);
  for (let t = 0; t < index.length; t++) count[index[t]! + 1]! += 2;
  for (let i = 0; i < n; i++) count[i + 1]! += count[i]!;
  const list = new Uint32Array(count[n]!);
  const fill = count.slice(0, n);
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]!, b = index[t + 1]!, c = index[t + 2]!;
    list[fill[a]!++] = b;
    list[fill[a]!++] = c;
    list[fill[b]!++] = a;
    list[fill[b]!++] = c;
    list[fill[c]!++] = a;
    list[fill[c]!++] = b;
  }
  return { start: count, list };
}

/**
 * The shore field over a mesh: `pos` are the corners at sea level (radius times direction), `hs` their heights.
 * Distances carry the nearest shore point along (not summed edge lengths), so the wave fronts come out round.
 */
export function shoreField(pos: ArrayLike<number>, hs: ArrayLike<number>, index: ArrayLike<number>): ShoreField {
  const n = hs.length;
  const { start, list } = neighbours(n, index);
  const dist = new Float32Array(n).fill(Infinity);
  const near = new Float32Array(n * 3);
  const heap = new Heap();
  const len = (i: number, x: number, y: number, z: number): number => Math.hypot(pos[i * 3]! - x, pos[i * 3 + 1]! - y, pos[i * 3 + 2]! - z);
  // Seeds: where each wet-dry edge crosses sea level.
  for (let i = 0; i < n; i++) {
    if (hs[i]! >= 0) continue;
    for (let e = start[i]!; e < start[i + 1]!; e++) {
      const j = list[e]!;
      if (hs[j]! < 0) continue;
      const f = -hs[i]! / (hs[j]! - hs[i]!);
      const x = pos[i * 3]! + (pos[j * 3]! - pos[i * 3]!) * f, y = pos[i * 3 + 1]! + (pos[j * 3 + 1]! - pos[i * 3 + 1]!) * f, z = pos[i * 3 + 2]! + (pos[j * 3 + 2]! - pos[i * 3 + 2]!) * f;
      const dd = len(i, x, y, z);
      if (dd < dist[i]!) {
        dist[i] = dd;
        near.set([x, y, z], i * 3);
      }
    }
    if (dist[i]! < Infinity) heap.push(dist[i]!, i);
  }
  while (heap.size) {
    const key = heap.top;
    const i = heap.pop();
    if (key > dist[i]! + 1e-6) continue;
    const x = near[i * 3]!, y = near[i * 3 + 1]!, z = near[i * 3 + 2]!;
    for (let e = start[i]!; e < start[i + 1]!; e++) {
      const j = list[e]!;
      if (hs[j]! >= 0) continue;
      const dd = len(j, x, y, z);
      if (dd < dist[j]! - 1e-6) {
        dist[j] = dd;
        near.set([x, y, z], j * 3);
        heap.push(dd, j);
      }
    }
  }
  // Away from the shore: from the nearest shore point to the corner, flattened onto the ground.
  const away = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    if (dist[i] === Infinity) continue;
    const px = pos[i * 3]!, py = pos[i * 3 + 1]!, pz = pos[i * 3 + 2]!;
    const l = Math.hypot(px, py, pz);
    const ux = px / l, uy = py / l, uz = pz / l;
    let ax = px - near[i * 3]!, ay = py - near[i * 3 + 1]!, az = pz - near[i * 3 + 2]!;
    const d = ax * ux + ay * uy + az * uz;
    ax -= ux * d;
    ay -= uy * d;
    az -= uz * d;
    const al = Math.hypot(ax, ay, az);
    if (al > 1e-6) away.set([ax / al, ay / al, az / al], i * 3);
  }
  // Land corners: a little below zero (by height), facing the way their wet neighbours do, so the field runs on smoothly up the beach.
  for (let i = 0; i < n; i++) {
    if (hs[i]! < 0) continue;
    let best = -1;
    for (let e = start[i]!; e < start[i + 1]!; e++) {
      const j = list[e]!;
      if (hs[j]! < 0 && (best < 0 || dist[j]! < dist[best]!)) best = j;
    }
    if (best >= 0) {
      const f = hs[i]! / (hs[i]! - hs[best]!);
      dist[i] = -len(i, pos[best * 3]!, pos[best * 3 + 1]!, pos[best * 3 + 2]!) * f;
      away.set(away.subarray(best * 3, best * 3 + 3), i * 3);
    } else dist[i] = -0.3;
  }
  for (let i = 0; i < n; i++) if (dist[i] === Infinity) dist[i] = 0;
  // Reach: from open water outward along wet corners (and onto the land corners next to them).
  const reach = new Float32Array(n).fill(NO_REACH);
  for (let i = 0; i < n; i++) {
    if (hs[i]! < 0 && dist[i]! > OPEN) {
      reach[i] = 0;
      heap.push(0, i);
    }
  }
  while (heap.size) {
    const key = heap.top;
    const i = heap.pop();
    if (key > reach[i]! + 1e-6) continue;
    if (hs[i]! >= 0) continue;
    for (let e = start[i]!; e < start[i + 1]!; e++) {
      const j = list[e]!;
      const dd = key + len(j, pos[i * 3]!, pos[i * 3 + 1]!, pos[i * 3 + 2]!);
      // A margin, or two corners at one place (zero-length edges) improve each other forever through float rounding.
      if (dd < reach[j]! - 1e-6) {
        reach[j] = dd;
        heap.push(dd, j);
      }
    }
  }
  return { dist, away, reach };
}
