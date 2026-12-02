/**
 * Drawing for HUNT's fish, seen from the side. A fish is a chain of joints that follows its head,
 * so the body bends through turns; a wave is added on top for swimming. Each joint may only bend
 * so far from the one in front, so the fish can curl but never folds in on itself.
 *
 * Expression only: nothing here changes how anything moves. `update` has no drawing in it, so it can
 * be tested.
 */

export interface Point {
  x: number;
  y: number;
}

export interface FishLook {
  /** Body colour "r,g,b", belly colour "r,g,b" and outline colour "r,g,b". */
  body: string;
  belly: string;
  edge: string;
  /** 0 to 1: alpha of the whole fish. */
  alpha: number;
  /** Half the body's height at its deepest point, as a fraction of its length. */
  width: number;
  /** Fin sizes as fractions of the length; 0 = none. */
  dorsal: number;
  pectoral: number;
  tail: number;
  /** 0 to 1: torn, jagged fins (low health). */
  fray: number;
  /** Rows of spots along the flank (evolution); 0 = none. */
  spots: number;
  /** "r,g,b" of the spots and how much they glow, 0 to 1. */
  spotRgb: string;
  glow: number;
  /** Eye colour "r,g,b" and size as a fraction of the length. */
  eye: string;
  eyeSize: number;
  /** Pointed snout (sharks) instead of a rounded head. */
  pointed?: boolean;
}

export const JOINTS = 12;
/** The most one joint may bend away from the one in front (radians). 11 joints x this is the tightest curl. */
export const MAX_BEND = 0.32;

function wrap(a: number): number {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export class FishBody {
  spine: Point[] = [];
  private phase = 0;
  /** +1 when the fish faces right, -1 when it faces left (decides which side is its back). */
  private facing = 1;

  /** `maxBend`: how far each joint may bend (radians); big fish are stiffer. */
  constructor(x: number, y: number, heading: number, length: number, private maxBend = MAX_BEND) {
    this.reset(x, y, heading, length);
  }

  reset(x: number, y: number, heading: number, length: number): void {
    const seg = length / (JOINTS - 1);
    this.spine = Array.from({ length: JOINTS }, (_, i) => ({ x: x - Math.cos(heading) * seg * i, y: y - Math.sin(heading) * seg * i }));
    this.facing = Math.cos(heading) >= 0 ? 1 : -1;
  }

  /** Follow the head; `beat` is how fast the tail beats (higher when swimming fast). */
  update(x: number, y: number, heading: number, length: number, beat: number, dt: number): void {
    const seg = length / (JOINTS - 1);
    const head = this.spine[0] as Point;
    head.x = x;
    head.y = y;
    // Direction from each joint toward the one in front. The first follows the swimming heading.
    let ref = heading;
    for (let i = 1; i < JOINTS; i++) {
      const prev = this.spine[i - 1] as Point;
      const cur = this.spine[i] as Point;
      let dir = Math.atan2(prev.y - cur.y, prev.x - cur.x);
      if (Math.hypot(prev.x - cur.x, prev.y - cur.y) < 1e-6) dir = ref;
      // Limit the bend so the body cannot fold back on itself.
      const bend = wrap(dir - ref);
      if (bend > this.maxBend) dir = ref + this.maxBend;
      else if (bend < -this.maxBend) dir = ref - this.maxBend;
      cur.x = prev.x - Math.cos(dir) * seg;
      cur.y = prev.y - Math.sin(dir) * seg;
      ref = dir;
    }
    this.phase += dt * beat;
    // Which way the fish faces, with a little hysteresis so it does not flicker when swimming straight up or down.
    const body = Math.atan2(head.y - (this.spine[JOINTS - 1] as Point).y, head.x - (this.spine[JOINTS - 1] as Point).x);
    const c = Math.cos(body);
    if (c > 0.25) this.facing = 1;
    else if (c < -0.25) this.facing = -1;
  }

  /** Tail tip, for effects. */
  get tail(): Point {
    return this.spine[JOINTS - 1] as Point;
  }

  /** +1 facing right, -1 facing left. */
  get facingSign(): number {
    return this.facing;
  }

  /**
   * The swimming spine (with the tail wave), head first, extended past the last joint so a painted
   * texture whose tail fin takes `tailFrac` of its length fits: the body maps onto the joints and the
   * tail fin onto the extension.
   */
  swimSpine(length: number, swim: number, tailFrac: number): { pts: Point[]; facing: number } {
    const amp = length * (0.012 + 0.06 * Math.min(1, swim));
    const pts: Point[] = [];
    for (let i = 0; i < JOINTS; i++) {
      const cur = this.spine[i] as Point;
      const ahead = this.spine[Math.max(0, i - 1)] as Point;
      const behind = this.spine[Math.min(JOINTS - 1, i + 1)] as Point;
      let tx = ahead.x - behind.x;
      let ty = ahead.y - behind.y;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      const u = i / (JOINTS - 1);
      const wave = Math.sin(this.phase - i * 0.65) * amp * Math.pow(u, 1.4);
      pts.push({ x: cur.x - ty * wave * 0.6, y: cur.y + tx * wave * 0.6 });
    }
    const last = pts[JOINTS - 1] as Point;
    const prev = pts[JOINTS - 2] as Point;
    const dl = Math.hypot(last.x - prev.x, last.y - prev.y) || 1;
    const ext = (length * tailFrac) / Math.max(0.05, 1 - tailFrac);
    // The tail fin beats a little further than the last joint.
    const beat = Math.sin(this.phase - JOINTS * 0.65) * amp * 0.8;
    const dx = (last.x - prev.x) / dl;
    const dy = (last.y - prev.y) / dl;
    pts.push({ x: last.x + dx * ext - dy * beat, y: last.y + dy * ext + dx * beat });
    return { pts, facing: this.facing };
  }

  draw(ctx: CanvasRenderingContext2D, length: number, swim: number, look: FishLook, scale: number, time: number): void {
    if (look.alpha <= 0.01) return;
    const amp = length * (0.012 + 0.06 * Math.min(1, swim));
    const pts: Point[] = [];
    const ups: Point[] = []; // the side of the body that is its back (world-up when swimming level)
    for (let i = 0; i < JOINTS; i++) {
      const cur = this.spine[i] as Point;
      const ahead = this.spine[Math.max(0, i - 1)] as Point;
      const behind = this.spine[Math.min(JOINTS - 1, i + 1)] as Point;
      let tx = ahead.x - behind.x;
      let ty = ahead.y - behind.y;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      const u = i / (JOINTS - 1);
      const wave = Math.sin(this.phase - i * 0.65) * amp * Math.pow(u, 1.4);
      // Seen from the side the tail beats up and down only a little: most of the wave shows as a sway.
      pts.push({ x: cur.x - ty * wave * 0.6, y: cur.y + tx * wave * 0.6 });
      // Normal pointing to the fish's back: (ty, -tx) when facing right, flipped when facing left.
      ups.push({ x: ty * this.facing, y: -tx * this.facing });
    }

    ctx.save();
    ctx.globalAlpha = look.alpha;
    ctx.lineJoin = 'round';
    const lw = Math.max(0.8, length * 0.012);
    const depth = (i: number): number => {
      const u = i / (JOINTS - 1);
      return length * look.width * Math.sin(Math.PI * (0.12 + 0.88 * Math.pow(u, 0.7))) * (1 - 0.6 * u);
    };

    // Tail fin: a vertical fork continuing the line of the last joints.
    const tail = pts[JOINTS - 1] as Point;
    const before = pts[JOINTS - 2] as Point;
    let fx = tail.x - before.x;
    let fy = tail.y - before.y;
    const fl = Math.hypot(fx, fy) || 1;
    fx /= fl;
    fy /= fl;
    const tLen = length * look.tail;
    const tW = length * look.tail * 0.8 * (0.85 + 0.15 * Math.sin(this.phase));
    const tu = ups[JOINTS - 1] as Point;
    this.fin(
      ctx,
      tail,
      { x: tail.x + fx * tLen + tu.x * tW, y: tail.y + fy * tLen + tu.y * tW },
      { x: tail.x + fx * tLen - tu.x * tW, y: tail.y + fy * tLen - tu.y * tW },
      look,
      lw,
      time,
      { x: tail.x + fx * tLen * 0.5, y: tail.y + fy * tLen * 0.5 },
    );

    // Dorsal fin on the back, around the middle.
    if (look.dorsal > 0) {
      const a = 4;
      const b = 7;
      const pa = pts[a] as Point;
      const pb = pts[b] as Point;
      const ua = ups[a] as Point;
      const ub = ups[b] as Point;
      const baseA = { x: pa.x + ua.x * depth(a) * 0.9, y: pa.y + ua.y * depth(a) * 0.9 };
      const baseB = { x: pb.x + ub.x * depth(b) * 0.9, y: pb.y + ub.y * depth(b) * 0.9 };
      const m = 5;
      const pm = pts[m + 1] as Point;
      const um = ups[m] as Point;
      const tip = { x: pm.x + um.x * (depth(m) + length * look.dorsal), y: pm.y + um.y * (depth(m) + length * look.dorsal) };
      this.fin(ctx, baseA, tip, baseB, look, lw, time);
    }
    // A small fin underneath, behind the middle.
    {
      const k = 7;
      const p = pts[k] as Point;
      const u = ups[k] as Point;
      const base = { x: p.x - u.x * depth(k) * 0.9, y: p.y - u.y * depth(k) * 0.9 };
      const back = pts[k + 1] as Point;
      const tip = { x: back.x - u.x * (depth(k) + length * look.dorsal * 0.45), y: back.y - u.y * (depth(k) + length * look.dorsal * 0.45) };
      const end = { x: back.x - u.x * depth(k + 1) * 0.9, y: back.y - u.y * depth(k + 1) * 0.9 };
      if (look.dorsal > 0) this.fin(ctx, base, tip, end, look, lw, time);
    }

    // Body.
    const top: Point[] = [];
    const bottom: Point[] = [];
    for (let i = 0; i < JOINTS; i++) {
      const p = pts[i] as Point;
      const u = ups[i] as Point;
      const d = depth(i);
      top.push({ x: p.x + u.x * d, y: p.y + u.y * d });
      bottom.push({ x: p.x - u.x * d * 0.9, y: p.y - u.y * d * 0.9 });
    }
    const headPt = pts[0] as Point;
    const second = pts[1] as Point;
    const hd = Math.hypot(headPt.x - second.x, headPt.y - second.y) || 1;
    const hx = (headPt.x - second.x) / hd;
    const hy = (headPt.y - second.y) / hd;
    const snout = length * (look.pointed ? 0.12 : 0.05);
    const nose = { x: headPt.x + hx * snout, y: headPt.y + hy * snout };
    const outline = (): void => {
      ctx.beginPath();
      ctx.moveTo(nose.x, nose.y);
      for (const p of top) ctx.lineTo(p.x, p.y);
      for (let i = bottom.length - 1; i >= 0; i--) ctx.lineTo((bottom[i] as Point).x, (bottom[i] as Point).y);
      ctx.closePath();
    };
    // Shaded across the body: a darker back, the body colour, a pale belly (lit from above).
    const mid = 4;
    const pm = pts[mid] as Point;
    const um = ups[mid] as Point;
    const dm = depth(mid);
    const shade = ctx.createLinearGradient(pm.x + um.x * dm, pm.y + um.y * dm, pm.x - um.x * dm, pm.y - um.y * dm);
    shade.addColorStop(0, `rgba(${mixRgb(look.body, '0,0,0', 0.35)}, 0.97)`);
    shade.addColorStop(0.4, `rgba(${look.body}, 0.97)`);
    shade.addColorStop(0.78, `rgba(${look.belly}, 0.97)`);
    shade.addColorStop(1, `rgba(${mixRgb(look.belly, '255,255,255', 0.25)}, 0.97)`);
    outline();
    ctx.fillStyle = shade;
    ctx.fill();
    // Lateral line.
    ctx.strokeStyle = `rgba(${mixRgb(look.body, '0,0,0', 0.4)}, 0.35)`;
    ctx.lineWidth = lw * 0.6;
    ctx.beginPath();
    for (let i = 2; i < JOINTS - 1; i++) {
      const p = pts[i] as Point;
      const u = ups[i] as Point;
      const off = depth(i) * 0.12;
      if (i === 2) ctx.moveTo(p.x + u.x * off, p.y + u.y * off);
      else ctx.lineTo(p.x + u.x * off, p.y + u.y * off);
    }
    ctx.stroke();
    // Shine: a highlight along the back, and a glint that travels down the body like light on scales.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.22 * (1 - look.fray * 0.7)})`;
    ctx.lineWidth = Math.max(1, length * 0.018);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 1; i < JOINTS - 3; i++) {
      const p = pts[i] as Point;
      const u = ups[i] as Point;
      const off = depth(i) * 0.6;
      if (i === 1) ctx.moveTo(p.x + u.x * off, p.y + u.y * off);
      else ctx.lineTo(p.x + u.x * off, p.y + u.y * off);
    }
    ctx.stroke();
    const glint = Math.floor(((time * 1.5) % 1.6) * JOINTS);
    if (glint >= 1 && glint < JOINTS - 2) {
      const p = pts[glint] as Point;
      const q = pts[glint + 1] as Point;
      ctx.strokeStyle = `rgba(200, 255, 250, ${0.28 * (1 - look.fray)})`;
      ctx.lineWidth = depth(glint) * 1.2;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(q.x, q.y);
      ctx.stroke();
    }
    ctx.restore();
    outline();
    ctx.strokeStyle = `rgba(${look.edge}, 0.6)`;
    ctx.lineWidth = lw;
    ctx.stroke();

    // Side (pectoral) fin, just behind the gills, sweeping back and down.
    if (look.pectoral > 0) {
      const k = 2;
      const p = pts[k] as Point;
      const u = ups[k] as Point;
      const back = pts[k + 2] as Point;
      const bx = back.x - p.x;
      const by = back.y - p.y;
      const bl = Math.hypot(bx, by) || 1;
      const base = { x: p.x - u.x * depth(k) * 0.25, y: p.y - u.y * depth(k) * 0.25 };
      const flap = 0.7 + 0.3 * Math.sin(this.phase * 0.6);
      const len = length * look.pectoral;
      const tip = { x: base.x + (bx / bl) * len - u.x * len * 0.5 * flap, y: base.y + (by / bl) * len - u.y * len * 0.5 * flap };
      const end = { x: base.x + (bx / bl) * len * 0.6, y: base.y + (by / bl) * len * 0.6 };
      this.fin(ctx, base, tip, end, look, lw, time);
    }

    // Spots along the flank (evolution), glowing at the top step.
    if (look.spots > 0) {
      for (let row = 0; row < look.spots; row++) {
        for (let i = 2 + (row % 2); i < JOINTS - 2; i += 2) {
          const p = pts[i] as Point;
          const u = ups[i] as Point;
          const off = depth(i) * (0.45 - row * 0.4);
          const r = length * 0.018 * (1 - 0.3 * (i / JOINTS));
          const sx = p.x + u.x * off;
          const sy = p.y + u.y * off;
          if (look.glow > 0) {
            const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 4);
            g.addColorStop(0, `rgba(${look.spotRgb}, ${0.5 * look.glow * (0.7 + 0.3 * Math.sin(time * 3 + i))})`);
            g.addColorStop(1, `rgba(${look.spotRgb}, 0)`);
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(sx, sy, r * 4, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.fillStyle = `rgba(${look.spotRgb}, 0.85)`;
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Gill line and eye.
    const g0 = pts[2] as Point;
    const gu = ups[2] as Point;
    ctx.strokeStyle = `rgba(${look.edge}, 0.45)`;
    ctx.lineWidth = lw * 0.7;
    ctx.beginPath();
    ctx.moveTo(g0.x + gu.x * depth(2) * 0.7, g0.y + gu.y * depth(2) * 0.7);
    ctx.quadraticCurveTo(g0.x + hx * length * 0.03, g0.y + hy * length * 0.03, g0.x - gu.x * depth(2) * 0.7, g0.y - gu.y * depth(2) * 0.7);
    ctx.stroke();
    const ep = { x: (headPt.x + second.x) / 2, y: (headPt.y + second.y) / 2 };
    const eu = ups[0] as Point;
    const er = Math.max(1.2 * scale, length * look.eyeSize);
    const ex = ep.x + eu.x * depth(1) * 0.35 + hx * length * 0.02;
    const ey = ep.y + eu.y * depth(1) * 0.35 + hy * length * 0.02;
    ctx.fillStyle = 'rgba(245, 248, 250, 0.95)';
    ctx.beginPath();
    ctx.arc(ex, ey, er * 1.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(${look.eye}, 1)`;
    ctx.beginPath();
    ctx.arc(ex + hx * er * 0.25, ey + hy * er * 0.25, er * 0.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.beginPath();
    ctx.arc(ex + hx * er * 0.45 + eu.x * er * 0.35, ey + hy * er * 0.45 + eu.y * er * 0.35, er * 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** A fin from `base` through two tips; frayed fins get a jagged trailing edge. */
  private fin(ctx: CanvasRenderingContext2D, base: Point, a: Point, b: Point, look: FishLook, lw: number, time: number, notch?: Point): void {
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(a.x, a.y);
    const steps = 6;
    const mid = notch ?? { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const edge: Point[] = [a];
    for (let k = 1; k <= steps; k++) {
      const t = k / steps;
      const from = t <= 0.5 ? a : mid;
      const to = t <= 0.5 ? mid : b;
      const tt = t <= 0.5 ? t * 2 : (t - 0.5) * 2;
      let x = from.x + (to.x - from.x) * tt;
      let y = from.y + (to.y - from.y) * tt;
      if (look.fray > 0 && k < steps) {
        const pull = look.fray * 0.35 * (k % 2 === 0 ? 1 : 0.4) * (0.8 + 0.2 * Math.sin(time * 9 + k));
        x += (base.x - x) * pull;
        y += (base.y - y) * pull;
      }
      ctx.lineTo(x, y);
      edge.push({ x, y });
    }
    ctx.closePath();
    // Translucent: lighter toward the edge.
    const fg = ctx.createLinearGradient(base.x, base.y, mid.x, mid.y);
    fg.addColorStop(0, `rgba(${look.body}, ${0.75 * (1 - 0.4 * look.fray)})`);
    fg.addColorStop(1, `rgba(${mixRgb(look.body, '255,255,255', 0.3)}, ${0.35 * (1 - 0.4 * look.fray)})`);
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.strokeStyle = `rgba(${look.edge}, 0.7)`;
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
    // Fin rays.
    ctx.strokeStyle = `rgba(${mixRgb(look.body, '0,0,0', 0.3)}, 0.35)`;
    ctx.lineWidth = lw * 0.4;
    ctx.beginPath();
    for (let k = 1; k < edge.length - 1; k++) {
      const e = edge[k] as Point;
      ctx.moveTo(base.x, base.y);
      ctx.lineTo(base.x + (e.x - base.x) * 0.92, base.y + (e.y - base.y) * 0.92);
    }
    ctx.stroke();
  }
}

/** Mix two "r,g,b" colours. */
export function mixRgb(a: string, b: string, t: number): string {
  const pa = a.split(',').map(Number);
  const pb = b.split(',').map(Number);
  return pa.map((v, i) => Math.round(v + ((pb[i] ?? 0) - v) * t)).join(',');
}
