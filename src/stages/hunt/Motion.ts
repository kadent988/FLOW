/**
 * Small pure helpers for how HUNT's fish moves when the player is not steering it: idle swimming
 * when the mouse is left alone, and the arc of a leap out of the water. They only produce a steering
 * target or follow simple physics; the shared handling model itself is never changed.
 */

export type IdleKind = 'circle' | 'sway' | 'float';
export const IDLE_KINDS: readonly IdleKind[] = ['circle', 'sway', 'float'];

/**
 * Where the fish steers to while idle, `t` seconds into an idle spell that began at (ax, ay).
 * `dir` is +1 or -1 (which way it circles or which way it sways first); `unit` is pixels per screen unit.
 * Every pattern starts exactly at the anchor, so the fish does not jump when idling begins.
 */
export function idleTarget(kind: IdleKind, ax: number, ay: number, t: number, dir: number, unit: number): { x: number; y: number } {
  switch (kind) {
    case 'circle': {
      // Lazy loops: a flattened circle beside the anchor.
      const r = 110 * unit;
      const a = 0.9 * t * dir;
      return { x: ax + (Math.cos(a) - 1) * r * dir, y: ay + Math.sin(a) * r * 0.6 };
    }
    case 'sway': {
      // Drifting slowly from side to side.
      return { x: ax + Math.sin(0.55 * t) * 150 * unit * dir, y: ay + Math.sin(1.1 * t) * 12 * unit };
    }
    case 'float':
    default: {
      // Hanging in the water, barely moving.
      return { x: ax + Math.sin(0.3 * t) * 25 * unit * dir, y: ay + Math.sin(0.7 * t) * 18 * unit };
    }
  }
}

/** One step of a leap through the air: gravity only. Mutates and returns the body. */
export function ballistic<T extends { x: number; y: number; vx: number; vy: number }>(b: T, dt: number, gravity: number): T {
  b.vy += gravity * dt;
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  return b;
}

/**
 * After a leap the fish goes back under properly: until it has dived for a moment and reached some
 * depth, it steers for a point below the surface ahead of it even if the mouse is held above the
 * water. Without this it would leap again the instant it landed and skip along the top for ever.
 */
export function isDiving(since: number, depthBelow: number, unit: number): boolean {
  if (since < 0.45) return true;
  return since < 1.6 && depthBelow < 190 * unit;
}

/** Where a diving fish steers: ahead and down, unless the player already points deeper than that. */
export function diveTarget(tx: number, ty: number, x: number, surfaceY: number, dir: number, unit: number): { x: number; y: number } {
  const y = surfaceY + 330 * unit;
  return ty >= y ? { x: tx, y: ty } : { x: x + dir * 170 * unit, y };
}

/** The upward speed a leap starts with: the fish's own speed, but always at least a little hop. */
export function leapSpeed(vy: number, minHop: number): number {
  return Math.min(vy, -minHop);
}
