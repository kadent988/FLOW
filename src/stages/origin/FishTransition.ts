/**
 * The end of ORIGIN (phase 2F, a PROPOSAL from the design notes): after the final reorganization the
 * last cell divides rapidly, the small cells flow together into a fish while the camera pulls out
 * and the cell world shrinks away. Nothing carries over into HUNT.
 *
 * The animation is drawn in screen space around the cell's position. This file holds the timing and
 * the shapes, so they can be tested; the stage supplies the camera zoom and calls draw().
 */

export interface FishDot {
  x: number;
  y: number;
  /** Radius in pixels. */
  size: number;
  alpha: number;
  eye: boolean;
}

const BURST = 1.3; // seconds for the cells to burst out of the final cell
const FLOW_START = 0.8;
const FLOW_TIME = 4.5; // how long each cell takes to reach its place in the fish
const PULL_START = 0.6;
const PULL_TIME = 9.5; // the camera pull-out
/** Time at which the fish is fully formed and the closing text starts to appear. */
export const FISH_DONE = FLOW_START + FLOW_TIME + 1.6;
const END_ZOOM = 0.08; // the camera ends at this fraction of the zoom it started with

const smooth = (t: number): number => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};

/**
 * Cell positions that make up a fish facing right, in units of its half-length, centred on (0, 0).
 * A rounded body that narrows to a tail stalk, a forked tail fin and a dorsal fin; cells are packed
 * in staggered rows so it looks organic rather than like a grid.
 */
export function fishPoints(): { x: number; y: number }[] {
  const pts: { x: number; y: number }[] = [];
  const step = 0.1;
  let row = 0;
  for (let gy = -0.62; gy <= 0.62; gy += step * 0.87, row++) {
    for (let gx = -1.5 + (row % 2) * step * 0.5; gx <= 1.0; gx += step) {
      let inside = false;
      if (gx >= -0.8) {
        // Body: tallest near the middle, a rounded nose at the front, narrowing toward the tail.
        const u = (gx + 0.8) / 1.8; // 0 at the tail stalk, 1 at the nose
        const half = 0.43 * Math.pow(Math.sin(Math.min(1, u * 1.04) * Math.PI * 0.92 + 0.05), 0.75) * (0.55 + 0.45 * u);
        inside = Math.abs(gy) < half;
        // Dorsal fin: a small triangle sticking up from the back.
        if (!inside && gx > -0.15 && gx < 0.35 && gy < 0 && -gy < half + 0.2 * (1 - Math.abs(gx - 0.1) / 0.25)) inside = true;
      } else {
        // Tail: a stalk, then a fin that widens and is forked at the end.
        const v = (-0.8 - gx) / 0.7; // 0 at the stalk, 1 at the tip
        const half = 0.07 + 0.5 * v;
        const notch = v > 0.6 ? 0.55 * ((v - 0.6) / 0.4) : 0;
        inside = Math.abs(gy) < Math.min(0.58, half) && Math.abs(gy) >= notch * 0.6;
      }
      if (inside) pts.push({ x: gx, y: gy });
    }
  }
  // Centre it, so the fish sits in the middle of the screen.
  const minX = Math.min(...pts.map((q) => q.x));
  const maxX = Math.max(...pts.map((q) => q.x));
  const shift = (minX + maxX) / 2;
  return pts.map((q) => ({ x: q.x - shift, y: q.y }));
}

/** Small seedable random number generator so the shape of the ending is repeatable. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Seed {
  angle: number;
  dist: number;
  delay: number;
  swirl: number;
  size: number;
}

export class FishTransition {
  readonly points: { x: number; y: number }[];
  /** Seconds since the final reorganization finished. */
  t = 0;
  private seeds: Seed[];
  private eyeIndex: number;

  constructor(seed = 3) {
    const rng = mulberry32(seed);
    // A little jitter so the cells do not sit on a grid.
    this.points = fishPoints().map((q) => ({ x: q.x + (rng() - 0.5) * 0.05, y: q.y + (rng() - 0.5) * 0.05 }));
    this.seeds = this.points.map(() => ({
      angle: rng() * Math.PI * 2,
      dist: 0.25 + 0.75 * Math.sqrt(rng()),
      delay: rng() * 1.5,
      swirl: (rng() < 0.5 ? -1 : 1) * (0.6 + rng()),
      size: rng(),
    }));
    // The eye is the point nearest the head, slightly above the middle.
    let best = 0;
    let bestD = Infinity;
    this.points.forEach((p, i) => {
      const d = Math.hypot(p.x - 0.4, p.y + 0.08);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    this.eyeIndex = best;
  }

  update(dt: number): void {
    this.t += dt;
  }

  /** Multiplier on the camera zoom at the start of the ending: 1 at first, END_ZOOM when the pull-out is done. */
  zoomFactor(): number {
    return Math.exp(Math.log(END_ZOOM) * smooth((this.t - PULL_START) / PULL_TIME));
  }

  /** Half-length of the fish on screen, in pixels. It grows as the camera pulls out. */
  fishHalfLength(width: number): number {
    return width * (0.04 + 0.2 * smooth((this.t - 1) / PULL_TIME));
  }

  /** How visible the closing text is, 0 to 1. */
  get textAlpha(): number {
    return smooth((this.t - FISH_DONE - 0.5) / 1.5);
  }

  /** 0 to 1: how much the old world is dimmed so the fish stands out. */
  get dim(): number {
    return 0.55 * smooth((this.t - 1.5) / 6);
  }

  /** The cells' positions on screen right now, around the screen point (cx, cy). */
  dots(cx: number, cy: number, width: number, height: number, cellRadius: number): FishDot[] {
    const t = this.t;
    const L = this.fishHalfLength(width);
    const burstScale = Math.min(width, height) * 0.14;
    const out: FishDot[] = [];
    for (let i = 0; i < this.points.length; i++) {
      const p = this.points[i] as { x: number; y: number };
      const sd = this.seeds[i] as Seed;
      // Burst: cells spread out from the final cell, drifting around it a little.
      const spread = cellRadius * (1 + 3 * smooth(t / BURST)) + sd.dist * burstScale * smooth(t / (BURST + 0.4));
      const ang = sd.angle + sd.swirl * 0.5 * Math.min(t, 3);
      const bx = cx + Math.cos(ang) * spread;
      const by = cy + Math.sin(ang) * spread;
      // The fish: the same shape, swaying its tail like swimming.
      const sway = Math.sin(t * 3.2 + p.x * 4.5) * 0.045 * L * (0.25 + 0.75 * Math.max(0, 1 - (p.x + 1.25) / 2.25) * (p.x < 0 ? 1.4 : 0.3));
      const tx = cx + p.x * L;
      const ty = cy + p.y * L + sway;
      const u = smooth((t - FLOW_START - sd.delay) / FLOW_TIME);
      // While travelling, cells curve around instead of moving in a straight line.
      const curve = Math.sin(Math.PI * u) * sd.swirl * 0.18 * L;
      out.push({
        x: bx + (tx - bx) * u + curve * Math.cos(sd.angle + Math.PI / 2),
        y: by + (ty - by) * u + curve * Math.sin(sd.angle + Math.PI / 2),
        size: (2.2 + 2.4 * sd.size) * (0.7 + 0.3 * u) * (0.75 + 0.25 * Math.min(1, L / (width * 0.2))),
        alpha: Math.min(1, t / 0.3) * (0.55 + 0.4 * u),
        eye: i === this.eyeIndex,
      });
    }
    return out;
  }

  draw(ctx: CanvasRenderingContext2D, cx: number, cy: number, width: number, height: number, cellRadius: number): void {
    ctx.save();
    if (this.dim > 0) {
      ctx.fillStyle = `rgba(4, 10, 18, ${this.dim})`;
      ctx.fillRect(0, 0, width, height);
    }
    for (const d of this.dots(cx, cy, width, height, cellRadius)) {
      const glow = ctx.createRadialGradient(d.x, d.y, 0, d.x, d.y, d.size * 3);
      glow.addColorStop(0, `rgba(150, 245, 225, ${0.3 * d.alpha})`);
      glow.addColorStop(1, 'rgba(150, 245, 225, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size * 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = d.eye ? `rgba(255, 255, 255, ${d.alpha})` : `rgba(70, 175, 180, ${0.45 * d.alpha})`;
      ctx.strokeStyle = `rgba(200, 255, 240, ${0.85 * d.alpha})`;
      ctx.lineWidth = Math.max(1, d.size * 0.35);
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.eye ? d.size * 1.2 : d.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}
