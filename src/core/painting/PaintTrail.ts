/**
 * Ribbons of poured paint, and the short paint trail a swimming fish leaves behind it.
 *
 * Like poured enamel, a trail does not fade to transparent: it stays solid, thins unevenly, and
 * pulls apart into strands and drops until nothing is left. The thick and thin places are fixed in
 * the water, not to the fish. Geometry is pure (no DOM), so it can be tested.
 */
import type { Pt } from './FishDesign.js';
import { noise1 } from './Random.js';
import { glossLight, rgba, type Rgb } from './Palette.js';

/** The outline of a brush stroke along `line`, `half(i)` thick to each side at point i. */
export function ribbon(line: Pt[], half: (i: number) => number): Pt[] {
  const left: Pt[] = [];
  const right: Pt[] = [];
  const n = line.length;
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)] as Pt;
    const b = line[Math.min(n - 1, i + 1)] as Pt;
    const p = line[i] as Pt;
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const nx = -(b.y - a.y) / l;
    const ny = (b.x - a.x) / l;
    const w = half(i);
    left.push({ x: p.x + nx * w, y: p.y + ny * w });
    right.push({ x: p.x - nx * w, y: p.y - ny * w });
  }
  return [...left, ...right.reverse()];
}

interface Dab {
  x: number;
  y: number;
  age: number;
  /** Which point of the stroke this is; anchors the thick and thin places in the water. */
  at: number;
  /** Half thickness when fresh. */
  size: number;
}

export interface TrailPiece {
  /** Middle line of a connected piece, oldest first, with the half thickness at each point. */
  line: Pt[];
  half: number[];
  /** Which point of the stroke each one is, and how far gone it is (0 fresh .. 1). */
  at: number[];
  gone: number[];
}

export class PaintTrail {
  private dabs: Dab[] = [];
  /** Points laid down so far. */
  private laid = 0;
  private lastX = NaN;
  private lastY = NaN;

  /**
   * @param seed decides where this fish's trail is thick or thin
   * @param life seconds until the paint is gone
   * @param reach the longest it gets, in steps of `spacing` (also bounds the drawing cost)
   */
  constructor(
    private seed: number,
    readonly life = 0.8,
    readonly reach = 18,
  ) {}

  clear(): void {
    this.dabs = [];
    this.lastX = NaN;
  }

  get length(): number {
    return this.dabs.length;
  }

  /**
   * Move the brush (the fish's tail) to x, y. `thickness` is the half width of fresh paint, 0 to lift
   * the brush. `spacing` is the distance between points.
   */
  update(x: number, y: number, thickness: number, spacing: number, dt: number): void {
    for (const d of this.dabs) d.age += dt;
    let gone = 0;
    while (gone < this.dabs.length && (this.dabs[gone] as Dab).age >= this.life) gone++;
    if (gone > 0) this.dabs.splice(0, gone);

    if (Number.isNaN(this.lastX)) {
      this.lastX = x;
      this.lastY = y;
    }
    const step = Math.hypot(x - this.lastX, y - this.lastY);
    if (step < spacing) return;
    if (step > spacing * 25) {
      // A jump (restart, stage change) is not a stroke.
      this.dabs = [];
      this.lastX = x;
      this.lastY = y;
    }
    // Evenly spaced points however fast the fish is, so thick and thin places look the same.
    const n = step > spacing * 25 ? 1 : Math.floor(step / spacing);
    const dx = step > spacing * 25 ? 0 : ((x - this.lastX) / step) * spacing;
    const dy = step > spacing * 25 ? 0 : ((y - this.lastY) / step) * spacing;
    for (let i = 0; i < n; i++) {
      this.lastX += dx;
      this.lastY += dy;
      this.laid++;
      this.dabs.push({ x: this.lastX, y: this.lastY, age: 0, at: this.laid, size: Math.max(0, thickness) });
    }
    if (this.dabs.length > this.reach) this.dabs.splice(0, this.dabs.length - this.reach);
  }

  /**
   * The paint as it is now: one piece when fresh, more and smaller ones as it pulls apart. Each
   * `strand` number has its own thick and thin places and wanders its own way.
   */
  pieces(strand = 0): TrailPiece[] {
    const out: TrailPiece[] = [];
    let cur: TrailPiece | null = null;
    const n = this.dabs.length;
    const head = n > 0 ? (this.dabs[n - 1] as Dab).at : 0;
    for (let i = 0; i < n; i++) {
      const d = this.dabs[i] as Dab;
      // Gone when it is old or when the fish has swum far enough from it, whichever comes first.
      const a = Math.min(1, Math.max(d.age / this.life, (head - d.at) / this.reach));
      // Old paint gathers: thick places hold on and round off while thin ones break.
      const lump = 0.7 * noise1(this.seed + strand * 13, d.at * 0.42) + 0.45 * noise1(this.seed + strand * 13 + 5, d.at * 1.1);
      const w = d.size * ((1 - a * a) * (1 + (0.55 + 1.2 * a) * lump) - 0.3 * a);
      if (w <= d.size * 0.06 || d.size <= 0) {
        cur = null;
        continue;
      }
      if (!cur) {
        cur = { line: [], half: [], at: [], gone: [] };
        out.push(cur);
      }
      cur.line.push({ x: d.x, y: d.y });
      cur.half.push(w);
      cur.at.push(d.at);
      cur.gone.push(a);
    }
    // Where a piece has broken off, its end pulls itself into a drop.
    for (const p of out) {
      if (p.half.length > 1) p.half[0] = Math.max(p.half[0] as number, 0.8 * Math.max(...p.half.slice(0, 3)));
    }
    return out;
  }

  /**
   * Draw one strand as glossy paint. `shift` moves it to one side of the fish's path; strands other
   * than the first wander away from and across the path, so colours part and meet.
   */
  draw(ctx: CanvasRenderingContext2D, color: Rgb, opts: { strand?: number; shift?: number; scale?: number; gloss?: boolean } = {}): void {
    const strand = opts.strand ?? 0;
    const shift = opts.shift ?? 0;
    const k = opts.scale ?? 1;
    const pieces = this.pieces(strand);
    if (pieces.length === 0) return;
    const lines = pieces.map((p) =>
      shift === 0 ? p.line : offsetLine(p.line, (i) => shift * (0.7 + 1.2 * (p.gone[i] ?? 0) + 1.4 * noise1(this.seed + strand * 29, (p.at[i] ?? 0) * 0.3))),
    );
    ctx.save();
    ctx.fillStyle = rgba(color, 1);
    ctx.beginPath();
    pieces.forEach((p, i) => tracePiece(ctx, lines[i] as Pt[], p.half, k));
    ctx.fill();
    if (opts.gloss) {
      // A thin wet highlight along the upper side of the thicker paint.
      ctx.fillStyle = rgba(glossLight(color, 0.75), 0.8);
      ctx.beginPath();
      pieces.forEach((p, j) => {
        const line = (lines[j] as Pt[]).map((q, i) => ({ x: q.x, y: q.y - (p.half[i] as number) * k * 0.4 }));
        // Only on the thicker lumps, so it glints in places instead of running the whole length.
        const top = Math.max(...p.half);
        const lumps = p.half.map((w) => (w > top * 0.62 ? w : 0));
        if (line.length > 2) tracePiece(ctx, line.slice(1, -1), lumps.slice(1, -1), k * 0.17);
      });
      ctx.fill();
    }
    ctx.restore();
  }
}

/** The line moved sideways by `shift(i)`: ribbon() lists its left side first. */
function offsetLine(line: Pt[], shift: (i: number) => number): Pt[] {
  return line.length < 2 ? line.map((p) => ({ x: p.x, y: p.y + shift(0) })) : ribbon(line, shift).slice(0, line.length);
}

/** Add one piece to the path: a drop for a single point, otherwise a ribbon with round ends. */
function tracePiece(ctx: CanvasRenderingContext2D, line: Pt[], half: number[], k: number): void {
  const n = line.length;
  if (n === 0) return;
  const first = line[0] as Pt;
  const last = line[n - 1] as Pt;
  const w0 = (half[0] as number) * k;
  const w1 = (half[n - 1] as number) * k;
  const dot = (p: Pt, w: number): void => {
    ctx.moveTo(p.x + w, p.y);
    ctx.arc(p.x, p.y, w, 0, Math.PI * 2, true); // same direction as the ribbon, so they join instead of cutting a hole
  };
  dot(first, w0);
  if (n === 1) return;
  dot(last, w1);
  const edge = ribbon(line, (i) => (half[i] as number) * k);
  const m = edge.length;
  ctx.moveTo((edge[0] as Pt).x, (edge[0] as Pt).y);
  for (let i = 1; i < m; i++) {
    const p = edge[i] as Pt;
    if (i === n - 1 || i === n || i === m - 1) {
      ctx.lineTo(p.x, p.y);
      continue;
    }
    const q = edge[i + 1] as Pt;
    ctx.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2);
  }
  ctx.closePath();
}
