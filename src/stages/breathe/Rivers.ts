import { Heap } from './Shore.js';

/**
 * BREATHE's rivers and lakes from real drainage (world plan phase 6). Pure, no drawing.
 *
 * On a latitude/longitude grid of nodes (each nudged off the grid so channels do not run in straight lines):
 * - every land node drains to its lowest way out to the sea (a priority flood, so pits fill and spill),
 * - rain gathers downstream (flow accumulation): where enough has gathered a channel forms, streams join into
 *   rivers, and a channel is wider and deeper the more it carries,
 * - a pit that the flood had to fill is a lake, its surface at the height where it spills over.
 * `riverAt` then answers, for any direction, how far it is from the nearest channel (in channel widths), the
 * water's height there, which way it runs and how steeply; `lakeAt` gives a lake's surface height. The world's
 * ground (World.groundAt) carves the channels and banks from these, so the water follows the terrain.
 */
export const RIVERS = {
  rows: 160,
  cols: 320,
  /** How much rain must gather before a channel forms (a sum over the nodes upstream, about 0.5..1.3 each). */
  minFlow: 70,
  /** Channel half-width (world units): at the source, its growth with flow, and the most. The narrowest must
   * still span two or three of the ground mesh's corners (about 0.11 apart), or the channel breaks into dashes. */
  width: 0.12,
  widthK: 0.009,
  maxWidth: 0.34,
  /** Streams begin at this share of minFlow, fading in (shallow and narrower) until minFlow. */
  source: 0.55,
  /** A spring pool's radius at a stream's source (world units, give or take a quarter). */
  pool: 0.22,
  /** Banks: how many half-widths out the ground is still shaped toward the water. */
  bank: 2.6,
  /** How far (world units) a river still moistens the land beside it. */
  moist: 1.0,
  /** A filled pit deeper than this (and lower than `lakeTop`) is a lake. */
  lakeMin: 0.035,
  lakeTop: 1.4,
};

type V3 = [number, number, number];
type Dir = readonly [number, number, number];

export interface RiverNet {
  rows: number;
  cols: number;
  R: number;
  /** Per segment: a xyz, b xyz (unit), level a, level b, half-width a, half-width b (world units), and how
   * grown the stream is at a and b (0 at its source .. 1): 12 numbers. */
  seg: Float32Array;
  /** Segments near each bucket (a coarse lat/lon grid): start offsets and the list. */
  bStart: Uint32Array;
  bList: Uint32Array;
  bRows: number;
  bCols: number;
  /** Per grid cell: its lake's surface height, or NaN. */
  lake: Float32Array;
  /** Per grid cell: the rain gathered there (for tests and tuning). */
  flow: Float32Array;
  riverCells: number;
  lakeCells: number;
  /** Spring pools, one at each stream's source. */
  pools: number;
}

export interface RiverHere {
  /** Distance from the channel's middle, in half-widths (0 middle, 1 the water's edge). */
  k: number;
  /** The water's surface height there (over sea level), the channel's half-width and depth (world units). */
  level: number;
  width: number;
  depth: number;
  /** 0 at a stream's source .. 1 once it is a full stream: it fades in shallow, never ending abruptly. */
  grown: number;
  /** Downstream, unit; and how steeply the water falls (height per world unit). */
  dir: V3;
  steep: number;
  /** The distance to the nearest channel's middle (world units), any channel. */
  dist: number;
}

const latOf = (r: number, rows: number): number => ((r + 0.5) / rows) * Math.PI - Math.PI / 2;
const lonOf = (c: number, cols: number): number => ((c + 0.5) / cols) * Math.PI * 2 - Math.PI;
const hashU = (a: number, b: number, s: number): number => {
  let h = (a * 374761393 + b * 668265263 + s * 144665) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
};
const unit = (lat: number, lon: number): V3 => [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];

/** Build the network from the land's height (before any channel is cut) and the rain (0..1) at a direction. */
export function buildRivers(height: (x: number, y: number, z: number) => number, rain: (x: number, y: number, z: number) => number, R: number, cfg = RIVERS): RiverNet {
  const { rows, cols } = cfg;
  const n = rows * cols;
  const node = new Float32Array(n * 3);
  const h0 = new Float32Array(n);
  const wet = new Float32Array(n);
  for (let r = 0; r < rows; r++) {
    const dLat = Math.PI / rows;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      // Nudged up to a third of a cell, the same way every time.
      const lat = latOf(r, rows) + (hashU(r, c, 1) - 0.5) * dLat * 0.66;
      const lon = lonOf(c, cols) + (hashU(r, c, 2) - 0.5) * ((Math.PI * 2) / cols) * 0.66;
      const d = unit(lat, lon);
      node.set(d, i * 3);
      h0[i] = height(d[0], d[1], d[2]);
      wet[i] = h0[i]! < 0 ? 0 : (0.3 + rain(d[0], d[1], d[2])) * Math.cos(latOf(r, rows));
    }
  }
  const nb = (i: number, f: (j: number) => void): void => {
    const r = Math.floor(i / cols), c = i % cols;
    for (let dr = -1; dr <= 1; dr++) {
      const r2 = r + dr;
      if (r2 < 0 || r2 >= rows) continue;
      for (let dc = -1; dc <= 1; dc++) {
        if (dr === 0 && dc === 0) continue;
        f(r2 * cols + (((c + dc) % cols) + cols) % cols);
      }
    }
  };
  // Priority flood from the sea: each node's way down, and the height water must reach to leave it.
  const filled = new Float32Array(n);
  const to = new Int32Array(n).fill(-1);
  const done = new Uint8Array(n);
  const order: number[] = [];
  const heap = new Heap();
  for (let i = 0; i < n; i++)
    if (h0[i]! < 0) {
      filled[i] = h0[i]!;
      done[i] = 1;
      heap.push(h0[i]!, i);
    }
  while (heap.size > 0) {
    const level = heap.top;
    const i = heap.pop();
    order.push(i);
    nb(i, (j) => {
      if (done[j]) return;
      done[j] = 1;
      filled[j] = Math.max(h0[j]!, level + 1e-4);
      to[j] = i;
      heap.push(filled[j]!, j);
    });
  }
  // Rain gathers downstream: from the highest (last flooded) to the sea.
  const flow = Float32Array.from(wet);
  for (let o = order.length - 1; o >= 0; o--) {
    const i = order[o]!;
    if (to[i]! >= 0) flow[to[i]!]! += flow[i]!;
  }
  const lake = new Float32Array(n).fill(NaN);
  let lakeCells = 0;
  for (let i = 0; i < n; i++)
    if (h0[i]! >= 0 && filled[i]! - h0[i]! > cfg.lakeMin && filled[i]! < cfg.lakeTop) {
      lake[i] = filled[i]!;
      lakeCells++;
    }
  const grown = (f: number): number => Math.max(0, Math.min(1, (f - cfg.minFlow * cfg.source) / (cfg.minFlow * (1 - cfg.source))));
  const half = (f: number): number => Math.min(cfg.maxWidth, cfg.width * (0.7 + 0.3 * grown(f)) + cfg.widthK * Math.sqrt(Math.max(0, f - cfg.minFlow)));
  const level = (i: number): number => Math.max(0, filled[i]!);
  const segs: number[] = [];
  let riverCells = 0, pools = 0;
  for (let i = 0; i < n; i++) {
    const j = to[i]!;
    if (j < 0 || h0[i]! < 0 || flow[i]! < cfg.minFlow * cfg.source) continue;
    // Channels between lakes are drawn by the lake; a lake's outlet starts a channel again.
    if (!Number.isNaN(lake[i]!) && !Number.isNaN(lake[j]!)) continue;
    if (Number.isNaN(lake[i]!) && flow[i]! >= cfg.minFlow) riverCells++;
    // Widths vary a little from bend to bend; a tributary keeps its own width up to where it joins (the main
    // river is wider there anyway), instead of flaring into a funnel.
    const vary = (k: number): number => 0.85 + 0.3 * hashU(k, 5, 11);
    const w = half(flow[i]!) * vary(i);
    segs.push(node[i * 3]!, node[i * 3 + 1]!, node[i * 3 + 2]!, node[j * 3]!, node[j * 3 + 1]!, node[j * 3 + 2]!, level(i), level(j), w, h0[j]! < 0 ? w * 1.4 : Math.min(half(flow[j]!) * vary(j), w * 1.25), grown(flow[i]!), h0[j]! < 0 ? 1 : grown(flow[j]!));
  }
  // Every stream rises from a spring pool (a little basin, a tarn in the mountains), never out of nothing: a
  // pool is a segment of no length, as wide as the pool, full grown (so a round, deep-enough bowl).
  const fed = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (to[i]! >= 0 && h0[i]! >= 0 && flow[i]! >= cfg.minFlow * cfg.source) fed[to[i]!] = 1;
  for (let i = 0; i < n; i++) {
    if (fed[i] || h0[i]! < 0 || flow[i]! < cfg.minFlow * cfg.source || to[i]! < 0 || !Number.isNaN(lake[i]!)) continue;
    const p = hashU(i, 7, 3);
    const rad = cfg.pool * (0.75 + 0.5 * p);
    segs.push(node[i * 3]!, node[i * 3 + 1]!, node[i * 3 + 2]!, node[i * 3]!, node[i * 3 + 1]!, node[i * 3 + 2]!, level(i), level(i), rad, rad, 1, 1);
    pools++;
  }
  const seg = Float32Array.from(segs);
  // Buckets: each segment listed in every bucket its reach could touch.
  const bRows = 80, bCols = 160;
  const lists: number[][] = Array.from({ length: bRows * bCols }, () => []);
  const m = seg.length / 12;
  for (let s = 0; s < m; s++) {
    const o = s * 12;
    const reach = (Math.max(Math.max(seg[o + 8]!, seg[o + 9]!) * cfg.bank, cfg.moist) + 0.05) / R;
    let la0 = Infinity, la1 = -Infinity, lo0 = Infinity, lo1 = -Infinity;
    for (const p of [0, 3]) {
      const la = Math.asin(Math.max(-1, Math.min(1, seg[o + p + 1]!))), lo = Math.atan2(seg[o + p + 2]!, seg[o + p]!);
      la0 = Math.min(la0, la);
      la1 = Math.max(la1, la);
      lo0 = Math.min(lo0, lo);
      lo1 = Math.max(lo1, lo);
    }
    // A segment across the date line: take the short way round.
    if (lo1 - lo0 > Math.PI) [lo0, lo1] = [lo1, lo0 + Math.PI * 2];
    const cosl = Math.max(0.05, Math.min(Math.cos(la0 - reach), Math.cos(la1 + reach)));
    const r0 = Math.max(0, Math.floor(((la0 - reach + Math.PI / 2) / Math.PI) * bRows));
    const r1 = Math.min(bRows - 1, Math.floor(((la1 + reach + Math.PI / 2) / Math.PI) * bRows));
    const span = reach / cosl;
    const c0 = Math.floor(((lo0 - span + Math.PI) / (Math.PI * 2)) * bCols);
    const c1 = Math.floor(((lo1 + span + Math.PI) / (Math.PI * 2)) * bCols);
    for (let r = r0; r <= r1; r++)
      for (let c = c0; c <= Math.min(c1, c0 + bCols - 1); c++) lists[r * bCols + (((c % bCols) + bCols) % bCols)]!.push(s);
  }
  const bStart = new Uint32Array(lists.length + 1);
  for (let b = 0; b < lists.length; b++) bStart[b + 1] = bStart[b]! + lists[b]!.length;
  const bList = new Uint32Array(bStart[lists.length]!);
  for (let b = 0; b < lists.length; b++) bList.set(lists[b]!, bStart[b]!);
  return { rows, cols, R, seg, bStart, bList, bRows, bCols, lake, flow, riverCells, lakeCells, pools };
}

/** The channel nearest at a direction (unit) in its own widths, or null if none is within RIVERS.moist. */
export function riverAt(net: RiverNet, d: Dir): RiverHere | null {
  const lat = Math.asin(Math.max(-1, Math.min(1, d[1]))), lon = Math.atan2(d[2], d[0]);
  const br = Math.min(net.bRows - 1, Math.max(0, Math.floor(((lat + Math.PI / 2) / Math.PI) * net.bRows)));
  const bc = Math.min(net.bCols - 1, Math.max(0, Math.floor(((lon + Math.PI) / (Math.PI * 2)) * net.bCols)));
  const b = br * net.bCols + bc;
  const s = net.seg, R = net.R;
  let best: RiverHere | null = null;
  let near = Infinity;
  for (let e = net.bStart[b]!; e < net.bStart[b + 1]!; e++) {
    const o = net.bList[e]! * 12;
    const ax = s[o]!, ay = s[o + 1]!, az = s[o + 2]!;
    const vx = s[o + 3]! - ax, vy = s[o + 4]! - ay, vz = s[o + 5]! - az;
    const len2 = vx * vx + vy * vy + vz * vz;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((d[0] - ax) * vx + (d[1] - ay) * vy + (d[2] - az) * vz) / len2)) : 0;
    const dist = Math.hypot(d[0] - ax - vx * t, d[1] - ay - vy * t, d[2] - az - vz * t) * R;
    const w = s[o + 8]! + (s[o + 9]! - s[o + 8]!) * t;
    const k = dist / w;
    near = Math.min(near, dist);
    if (best && k >= best.k) continue;
    const len = Math.sqrt(len2);
    const la = s[o + 6]!, lb = s[o + 7]!;
    const gr = s[o + 10]! + (s[o + 11]! - s[o + 10]!) * t;
    best = {
      k,
      level: la + (lb - la) * t,
      width: w,
      depth: (0.04 + 0.35 * w) * gr,
      grown: gr,
      dir: len > 0 ? [vx / len, vy / len, vz / len] : [0, 0, 0],
      steep: len > 0 ? Math.max(0, la - lb) / (len * R) : 0,
      dist,
    };
  }
  if (best) best.dist = near;
  return best && near <= RIVERS.moist ? best : null;
}

/** The surface height of a lake at a direction (its own cell or a neighbour's: shores reach a little out), or NaN. */
export function lakeAt(net: RiverNet, d: Dir): number {
  const lat = Math.asin(Math.max(-1, Math.min(1, d[1]))), lon = Math.atan2(d[2], d[0]);
  const r = Math.min(net.rows - 1, Math.max(0, Math.floor(((lat + Math.PI / 2) / Math.PI) * net.rows)));
  const c = Math.floor(((lon + Math.PI) / (Math.PI * 2)) * net.cols);
  let best = NaN;
  for (let dr = -1; dr <= 1; dr++) {
    const r2 = r + dr;
    if (r2 < 0 || r2 >= net.rows) continue;
    for (let dc = -1; dc <= 1; dc++) {
      const L = net.lake[r2 * net.cols + ((((c + dc) % net.cols) + net.cols) % net.cols)]!;
      if (!Number.isNaN(L) && !(L <= best)) best = L;
    }
  }
  return best;
}
