/**
 * Small physics helpers for HUNT's surroundings. No drawing and no DOM, so they can be tested.
 *
 * - SurfaceWater: a strip of water columns along the surface that carry ripples. Anything moving
 *   near the surface pushes the columns; ripples spread sideways and die down. The strip follows
 *   the camera, so the world stays endless.
 * - SwayField: springs for things anchored in place (kelp, jellyfish) that are pushed aside by
 *   passing bodies and swing back.
 */

export class SurfaceWater {
  private h: Float32Array;
  private v: Float32Array;
  /** World column index of the first column in the arrays. */
  private base = 0;
  private started = false;

  /**
   * @param spacing distance between columns (pixels)
   * @param count number of columns kept (they cover count x spacing around the camera)
   * @param maxHeight ripples are clamped to this height (pixels)
   */
  constructor(
    readonly spacing: number,
    readonly count = 420,
    private maxHeight = 60,
  ) {
    this.h = new Float32Array(count);
    this.v = new Float32Array(count);
  }

  /** Keep the strip centred on x, shifting the stored columns when the camera moves. */
  follow(x: number): void {
    const want = Math.floor(x / this.spacing) - Math.floor(this.count / 2);
    if (!this.started) {
      this.base = want;
      this.started = true;
      return;
    }
    const shift = want - this.base;
    if (shift === 0) return;
    if (Math.abs(shift) >= this.count) {
      this.h.fill(0);
      this.v.fill(0);
    } else if (shift > 0) {
      this.h.copyWithin(0, shift);
      this.v.copyWithin(0, shift);
      this.h.fill(0, this.count - shift);
      this.v.fill(0, this.count - shift);
    } else {
      this.h.copyWithin(-shift, 0, this.count + shift);
      this.v.copyWithin(-shift, 0, this.count + shift);
      this.h.fill(0, 0, -shift);
      this.v.fill(0, 0, -shift);
    }
    this.base = want;
  }

  /** Ripple height at x (pixels; negative = raised), smoothly between columns. 0 outside the strip. */
  heightAt(x: number): number {
    const f = x / this.spacing - this.base;
    const i = Math.floor(f);
    if (i < 0 || i >= this.count - 1) return 0;
    const t = f - i;
    return (this.h[i] as number) * (1 - t) + (this.h[i + 1] as number) * t;
  }

  /** Push the water at x: `speed` (pixels per second, positive = down) spread over `radius` pixels. */
  disturb(x: number, speed: number, radius: number): void {
    const r = Math.max(this.spacing, radius);
    const i0 = Math.floor((x - r) / this.spacing) - this.base;
    const i1 = Math.ceil((x + r) / this.spacing) - this.base;
    for (let i = Math.max(1, i0); i <= Math.min(this.count - 2, i1); i++) {
      const d = Math.abs((i + this.base) * this.spacing - x) / r;
      if (d >= 1) continue;
      const w = 0.5 + 0.5 * Math.cos(d * Math.PI);
      this.v[i] = (this.v[i] as number) + speed * w;
    }
  }

  /** Advance the ripples. They travel sideways at about 50 columns per second and fade out. */
  step(dt: number): void {
    const tension = 2500;
    const restore = 6;
    const damping = 1.8;
    const steps = Math.max(1, Math.ceil(dt * 120));
    const h = dt / steps;
    const n = this.count;
    for (let s = 0; s < steps; s++) {
      for (let i = 1; i < n - 1; i++) {
        const hi = this.h[i] as number;
        const a = tension * ((this.h[i - 1] as number) + (this.h[i + 1] as number) - 2 * hi) - restore * hi - damping * (this.v[i] as number);
        this.v[i] = (this.v[i] as number) + a * h;
      }
      for (let i = 1; i < n - 1; i++) {
        let hi = (this.h[i] as number) + (this.v[i] as number) * h;
        if (hi > this.maxHeight) hi = this.maxHeight;
        else if (hi < -this.maxHeight) hi = -this.maxHeight;
        this.h[i] = hi;
      }
    }
  }

  /** Largest ripple height right now (pixels); for tests and effects. */
  get energy(): number {
    let m = 0;
    for (let i = 0; i < this.count; i++) m = Math.max(m, Math.abs(this.h[i] as number));
    return m;
  }
}

export interface Pusher {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

interface Spring {
  off: number;
  vel: number;
  seen: number;
}

/**
 * Springs for anchored things (kelp stalks, jellyfish) that bodies push aside. Each spring is a
 * sideways offset (pixels) that swings back to rest. Springs not used for a while are forgotten.
 */
export class SwayField {
  private springs = new Map<number, Spring>();
  private time = 0;

  constructor(
    private stiffness = 9,
    private damping = 3.2,
    private maxOffset = 120,
  ) {}

  /** Current offset of a spring (0 if it has never been pushed). */
  offset(id: number): number {
    return this.springs.get(id)?.off ?? 0;
  }

  /**
   * Update one anchored thing standing at x between yTop and yBottom (pixels), pushed by the bodies.
   * A body pushes it along with its own sideways speed, and shoves it aside when right on top of it.
   */
  apply(id: number, x: number, yTop: number, yBottom: number, bodies: Pusher[], dt: number): number {
    let s = this.springs.get(id);
    let force = 0;
    for (const b of bodies) {
      if (b.y < yTop - b.radius || b.y > yBottom + b.radius) continue;
      const dx = b.x - (x + (s?.off ?? 0));
      const reach = b.radius * 2.2;
      if (Math.abs(dx) > reach) continue;
      const near = 1 - Math.abs(dx) / reach;
      force += b.vx * near * 2.5 - Math.sign(dx || 1) * near * near * 400 * (b.radius / 20);
    }
    if (!s) {
      if (force === 0) return 0;
      s = { off: 0, vel: 0, seen: this.time };
      this.springs.set(id, s);
    }
    s.seen = this.time;
    const acc = force - this.stiffness * s.off - this.damping * s.vel;
    s.vel += acc * dt;
    s.off += s.vel * dt;
    if (s.off > this.maxOffset) {
      s.off = this.maxOffset;
      s.vel = Math.min(0, s.vel);
    } else if (s.off < -this.maxOffset) {
      s.off = -this.maxOffset;
      s.vel = Math.max(0, s.vel);
    }
    return s.off;
  }

  /** Call once per frame: forgets springs that have come to rest and were not looked at for a while. */
  tick(dt: number): void {
    this.time += dt;
    for (const [id, s] of this.springs) {
      if (this.time - s.seen > 4 && Math.abs(s.off) < 0.5 && Math.abs(s.vel) < 0.5) this.springs.delete(id);
    }
  }

  get size(): number {
    return this.springs.size;
  }
}
