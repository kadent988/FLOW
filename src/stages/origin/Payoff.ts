/**
 * ORIGIN 0.6 (roadmap milestone 5): the reorganize payoff and kill feedback. Pure maths (no DOM), so
 * it is testable; OriginStage draws and plays it.
 *
 * Owner-decided: the reorganize effect grows more prominent the more duplicates are fused (a big fusion
 * looks and feels huge, matching the duplicates² score); a killed enemy or carrier bursts and your cells
 * visibly soak up what is left. Every number here is a proposal.
 */

/** How strong a fusion of this many duplicates is, 0..1: gentle for a few, everything at about 40. */
export function fusePower(duplicates: number, full = 40): number {
  if (duplicates <= 0) return 0;
  // Square root: early gains are clearly felt, and the top end still keeps growing.
  return Math.min(1, Math.sqrt(duplicates / full));
}

export interface FuseFx {
  power: number;
  /** Screen flash (0..1), camera shake (0..1) and zoom kick. */
  flash: number;
  shake: number;
  kick: number;
  /** Waves of light: how many, how far the outermost reaches (screen units), seconds between them. */
  waves: number;
  reach: number;
  waveGap: number;
  /** A soft light at the centre: radius (screen units) and how long it lasts (s). */
  glow: number;
  glowTime: number;
  /** Paint drops flung out. */
  drops: number;
  /** The chord: notes (Hz, rising), each note's length (s) and loudness. */
  notes: number[];
  noteLength: number;
  gain: number;
}

const SCALE = [262, 330, 392, 523, 659, 784, 1047];

/** Everything a fusion of this many duplicates shows and plays. */
export function fuseFx(duplicates: number): FuseFx {
  const p = fusePower(duplicates);
  const notes = Math.max(2, Math.round(2 + 5 * p));
  // Bigger fusions start lower (a deeper root) and climb higher.
  const root = p > 0.6 ? 131 : p > 0.3 ? 196 : 262;
  return {
    power: p,
    flash: 0.25 + 0.75 * p,
    shake: 0.15 + 0.85 * p,
    kick: 0.02 + 0.1 * p,
    waves: 1 + Math.round(4 * p),
    reach: 160 + 900 * p,
    waveGap: 0.12,
    glow: 60 + 420 * p,
    glowTime: 0.6 + 1.4 * p,
    drops: Math.round(8 + 60 * p),
    notes: [root, ...SCALE.slice(SCALE.length - notes + 1)],
    noteLength: 0.7 + 1.8 * p,
    gain: 0.06 + 0.06 * p,
  };
}

/** A bit of a killed enemy, flying to one of your cells to be soaked up. */
export interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  /** Size in pixels. */
  size: number;
}

/** Seconds a mote spends bursting outward before it turns home. */
export const MOTE_BURST = 0.18;
/** Seconds by which every mote has arrived, wherever its cell went. */
export const MOTE_MAX = 1.2;

/**
 * Move a mote one step: a short outward burst (drag), then it homes in on (tx, ty), faster the
 * longer it flies, so it always lands. Returns true when it has arrived (within `reach` pixels).
 */
export function stepMote(m: Mote, tx: number, ty: number, reach: number, dt: number, scale: number): boolean {
  m.age += dt;
  const dx = tx - m.x;
  const dy = ty - m.y;
  const d = Math.hypot(dx, dy);
  if (d <= reach || m.age >= MOTE_MAX) return true;
  if (m.age < MOTE_BURST) {
    const drag = Math.exp(-6 * dt);
    m.vx *= drag;
    m.vy *= drag;
  } else {
    // Steer toward the cell; the pull grows with time so even a fleeing target is caught.
    const k = (m.age - MOTE_BURST) / (MOTE_MAX - MOTE_BURST);
    const speed = (500 + 2600 * k * k) * scale;
    const blend = 1 - Math.exp(-(10 + 30 * k) * dt);
    m.vx += ((dx / d) * speed - m.vx) * blend;
    m.vy += ((dy / d) * speed - m.vy) * blend;
  }
  const stepX = m.vx * dt;
  const stepY = m.vy * dt;
  // Never overshoot the cell on the way in.
  if (m.age >= MOTE_BURST && Math.hypot(stepX, stepY) >= d) return true;
  m.x += stepX;
  m.y += stepY;
  return false;
}
