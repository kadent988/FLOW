/**
 * Ambient "air" particles and cell wakes for ORIGIN. Pure data and maths (drawing takes a context
 * but nothing here touches the DOM), so the movement rules can be tested.
 *
 * Air particles drift gently in world space around the camera. Anything moving through them
 * pushes them aside and drags them along, so a fast cell leaves a visible streaky wake. Particles
 * that leave the view are recycled at the opposite side, so the field is endless.
 */

export interface Body {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
}

export interface ViewRect {
  cx: number;
  cy: number;
  halfW: number;
  halfH: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  /** 0..1: how recently it was disturbed. Disturbed particles show brighter streaks. */
  energy: number;
}

/** Small seedable random number generator so the field is repeatable in tests. */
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

export class AirField {
  particles: Particle[] = [];
  private rng: () => number;
  private time = 0;

  constructor(
    private count = 260,
    seed = 7,
  ) {
    this.rng = mulberry32(seed);
  }

  /** Move particles, let bodies push them, and keep the field filling the (margin-extended) view. */
  update(dt: number, view: ViewRect, bodies: Body[], scale: number): void {
    this.time += dt;
    const margin = 120 * scale;
    const minX = view.cx - view.halfW - margin;
    const maxX = view.cx + view.halfW + margin;
    const minY = view.cy - view.halfH - margin;
    const maxY = view.cy + view.halfH + margin;

    // Top up to the target count, and spread new particles over the whole area at first.
    while (this.particles.length < this.count) this.particles.push(this.spawn(minX, maxX, minY, maxY, scale));

    const drag = Math.exp(-1.3 * dt);
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i] as Particle;
      // Gentle ambient drift: slowly changing, different for each particle.
      const t = this.time * 0.35 + p.phase;
      p.vx += Math.cos(t) * 6 * scale * dt;
      p.vy += Math.sin(t * 1.3) * 6 * scale * dt;

      for (const b of bodies) {
        const dx = p.x - b.x;
        const dy = p.y - b.y;
        const reach = b.radius * 2.4 + 10 * scale;
        const d2 = dx * dx + dy * dy;
        if (d2 >= reach * reach) continue;
        const d = Math.sqrt(d2) || 1e-6;
        const k = 1 - d / reach; // 1 at the body, 0 at the edge of its influence
        const speed = Math.hypot(b.vx, b.vy);
        // Drag the air along with the body, and shove it aside (more when the body is faster).
        const along = Math.min(1, k * 2.5) * 6 * dt;
        p.vx += (b.vx - p.vx) * along;
        p.vy += (b.vy - p.vy) * along;
        const shove = k * k * (60 * scale + speed * 0.5) * dt * 6;
        p.vx += (dx / d) * shove;
        p.vy += (dy / d) * shove;
        p.energy = Math.min(1, p.energy + k * (0.3 + Math.min(1, speed / (900 * scale))) * dt * 8);
      }

      p.vx *= drag;
      p.vy *= drag;
      p.energy = Math.max(0, p.energy - dt * 0.9);
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      // Recycle particles that left the view at a random spot on the other side.
      if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) this.particles[i] = this.respawnEdge(view, margin, scale);
    }
  }

  private spawn(minX: number, maxX: number, minY: number, maxY: number, scale: number): Particle {
    return {
      x: minX + this.rng() * (maxX - minX),
      y: minY + this.rng() * (maxY - minY),
      vx: 0,
      vy: 0,
      size: (0.8 + this.rng() * 1.6) * scale,
      phase: this.rng() * Math.PI * 2,
      energy: 0,
    };
  }

  /** A fresh particle somewhere in the margin ring just outside the visible area (so it never pops in on screen). */
  private respawnEdge(view: ViewRect, margin: number, scale: number): Particle {
    const p = this.spawn(0, 0, 0, 0, scale);
    const w = view.halfW + margin;
    const h = view.halfH + margin;
    for (let tries = 0; tries < 12; tries++) {
      p.x = view.cx + (this.rng() * 2 - 1) * w;
      p.y = view.cy + (this.rng() * 2 - 1) * h;
      if (Math.abs(p.x - view.cx) > view.halfW || Math.abs(p.y - view.cy) > view.halfH) break;
    }
    return p;
  }

  /** Draw faint motes; disturbed ones stretch into streaks along their motion (`streak` draws one, given its head and its length). */
  draw(ctx: CanvasRenderingContext2D, scale: number, streak?: (x: number, y: number, dx: number, dy: number, width: number, alpha: number) => void): void {
    for (const p of this.particles) {
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > 25 * scale) {
        if (streak) {
          const k = Math.min(0.16, (p.size * 2.5) / speed); // short, even at full speed (owner 2026-12-08)
          streak(p.x, p.y, p.vx * k, p.vy * k, p.size * (1.5 + p.energy), 0.12 + 0.3 * p.energy);
          continue;
        }
        ctx.lineCap = 'round';
        ctx.strokeStyle = `rgba(190, 235, 235, ${0.12 + 0.5 * p.energy})`;
        ctx.lineWidth = p.size * (0.8 + 0.6 * p.energy);
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        const k = Math.min(0.07, (p.size * 2.5) / speed);
        ctx.lineTo(p.x - p.vx * k, p.y - p.vy * k);
        ctx.stroke();
        ctx.lineCap = 'butt';
      } else {
        ctx.fillStyle = `rgba(190, 235, 235, ${0.12 + 0.4 * p.energy})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

/** Soft fading ribbons behind moving cells. */
export class WakeTrails {
  private trails = new Map<number, { x: number; y: number }[]>();
  constructor(private maxPoints = 22) {}

  /** Record where each cell is now; forget cells that are gone. */
  update(cells: { id: number; x: number; y: number }[]): void {
    const alive = new Set<number>();
    for (const c of cells) {
      alive.add(c.id);
      let pts = this.trails.get(c.id);
      if (!pts) {
        pts = [];
        this.trails.set(c.id, pts);
      }
      const last = pts[pts.length - 1];
      if (!last || Math.hypot(c.x - last.x, c.y - last.y) > 3) pts.push({ x: c.x, y: c.y });
      // Even a still cell lets its tail shrink.
      else if (pts.length > 1) pts.shift();
      while (pts.length > this.maxPoints) pts.shift();
    }
    for (const id of [...this.trails.keys()]) if (!alive.has(id)) this.trails.delete(id);
  }

  /** The world shrank by f about (cx, cy) (mass growth): shrink the trails with it. */
  rescale(f: number, cx: number, cy: number): void {
    for (const pts of this.trails.values()) {
      for (const p of pts) {
        p.x = cx + (p.x - cx) * f;
        p.y = cy + (p.y - cy) * f;
      }
    }
  }

  /** The recorded points behind one cell, oldest first. */
  points(id: number): readonly { x: number; y: number }[] {
    return this.trails.get(id) ?? [];
  }

  draw(ctx: CanvasRenderingContext2D, cells: { id: number; radius: number; isMain: boolean }[], scale: number): void {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const c of cells) {
      const pts = this.trails.get(c.id);
      if (!pts || pts.length < 3) continue;
      const strength = c.isMain ? 0.22 : 0.1;
      for (let i = 1; i < pts.length; i++) {
        const t = i / (pts.length - 1); // 0 = oldest, 1 = newest
        const a = pts[i - 1] as { x: number; y: number };
        const b = pts[i] as { x: number; y: number };
        ctx.strokeStyle = `rgba(190, 240, 235, ${strength * t * t})`;
        ctx.lineWidth = Math.max(0.5 * scale, c.radius * 1.3 * t);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
    }
    ctx.lineCap = 'butt';
  }
}
