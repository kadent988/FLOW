/**
 * The shared FLOW handling model. Every stage uses this unchanged; stages differ only in how
 * they express the result (forms, trails, sound) and in their own mechanics.
 *
 * Model (reworked 2026-12-04, log entry 111, at the owner's request: less clunky, smooth, adaptive). The
 * flow is a point that steers toward the mouse, and nothing in it has a hard corner:
 *  - The speed it wants grows with the distance to the pointer and bends gently into `maxSpeed`.
 *  - It takes on that speed through two soft stages, so both speed and acceleration are always smooth.
 *  - It leads a little with the pointer's own motion, so it keeps up instead of trailing behind.
 *  - Fast motion swings round in an arc (`turnRate`); a reversal brakes straight through.
 *
 * Weight makes it adaptive: small, slow mouse movements are near pinpoint, big or fast ones are heavier.
 * `weight` (0 = light, 1 = heavy) eases in and out with how far the pointer is and how fast it moves.
 * The core parameters describe the HEAVY feel; `precision` says how much tighter the light feel is and
 * `heavyRange` how big a movement must be to count as fully heavy. The response time always stays a fixed
 * share of the approach time, so at any weight and any slider setting it lands without ringing.
 *
 * Parameters are in "screen units": 1 unit is 1/1000 of the shorter screen side, multiplied by
 * `scale`, so the handling feels the same on a laptop and a large monitor.
 *
 * The update is sub-stepped so the result barely depends on frame rate.
 */

export interface HandlingParams {
  /** Top speed, in screen units per second. */
  maxSpeed: number;
  /** Heavy-movement acceleration (a soft limit), in screen units per second squared. Lower = more momentum. */
  acceleration: number;
  /** Heavy-movement ease distance (screen units): how early the flow starts slowing near the pointer. */
  arriveRadius: number;
  /** Heavy-movement speed loss per second (not scaled by screen size). */
  drag: number;
  /** Heavy-movement limit on how fast the direction of travel can rotate, in radians per second (a soft limit). */
  turnRate: number;
  /** 0 to 1. How much tighter small movements are than heavy ones. 0 = no difference. */
  precision: number;
  /** Screen units. Pointer distance at which a movement counts as fully heavy. */
  heavyRange: number;
}

export const DEFAULT_HANDLING: Readonly<HandlingParams> = {
  // Entry 111 (proposals; top speed, precision and heavy range are still the owner's own from 2026-12-01).
  maxSpeed: 1060,
  acceleration: 18000,
  arriveRadius: 90,
  drag: 0,
  turnRate: 32,
  precision: 0.6,
  heavyRange: 500,
};

export interface ParamMeta {
  key: keyof HandlingParams;
  label: string;
  min: number;
  max: number;
  step: number;
  hint: string;
}

/** Ranges and descriptions used by the tuning panel and to validate saved values. */
export const HANDLING_PARAM_META: readonly ParamMeta[] = [
  { key: 'maxSpeed', label: 'Max speed', min: 300, max: 3000, step: 10, hint: 'Top speed' },
  { key: 'acceleration', label: 'Acceleration (heavy)', min: 500, max: 60000, step: 500, hint: 'Big movements. Lower = heavier, more momentum' },
  { key: 'arriveRadius', label: 'Ease distance (heavy)', min: 40, max: 800, step: 5, hint: 'Big movements. How early it slows near the pointer' },
  { key: 'drag', label: 'Drag (heavy)', min: 0, max: 4, step: 0.05, hint: 'Big movements. Speed loss over time' },
  { key: 'turnRate', label: 'Turn rate (heavy)', min: 1, max: 40, step: 0.5, hint: 'Big movements. Lower = wider arcs' },
  { key: 'precision', label: 'Precision', min: 0, max: 1, step: 0.05, hint: 'How tight small movements are. 0 = same as heavy, 1 = pinpoint' },
  { key: 'heavyRange', label: 'Heavy range', min: 100, max: 1200, step: 10, hint: 'How big or fast a movement must be to feel fully heavy' },
];

/** What forms, trails and sound read. Positions are in CSS pixels. */
export interface HandlingState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Speed in pixels per second. */
  speed: number;
  /** Speed as a fraction of top speed (0 to about 1). */
  speedNorm: number;
  /** Smoothed direction of travel in radians. Holds its last value while nearly stopped. */
  heading: number;
  /** Smoothed signed turning speed in radians per second (positive = clockwise on screen). */
  turn: number;
  /** Most recent steering acceleration in pixels per second squared. Useful for stretch/squash. */
  ax: number;
  ay: number;
  /** 0 = light (small, slow pointer movement), 1 = heavy (big or fast movement). */
  weight: number;
}

const MAX_SUBSTEP = 1 / 240;
/** Below this fraction of top speed the heading holds still. */
const HEADING_SPEED = 0.03;
const HEADING_FOLLOW_RATE = 16;
const TURN_SMOOTH_RATE = 10;

/** How fast weight rises with a big movement and relaxes after it, per second. */
const WEIGHT_ATTACK_RATE = 40;
const WEIGHT_RELEASE_RATE = 5;
/** How quickly the measured pointer velocity follows the raw one, per second. */
const POINTER_SMOOTH_RATE = 28;
/** A pointer moving this many heavy-ranges per second counts as fully heavy. */
const HEAVY_SPEED_PER_RANGE = 4;
/** At full precision and zero weight everything is (1 + this) times quicker. */
const LIGHT_BOOST = 3;
/** How much of the pointer's own motion the flow takes along. */
const LEAD = 0.25;
/** The response takes this share of the approach time, light or heavy; much more would swing past the pointer. */
const LAG_SHARE = 0.24;
/** How late the wanted speed bends into the top speed (higher = later and tighter). */
const BEND = 6;

function wrapAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

export class HandlingModel {
  params: HandlingParams;
  /** Pixels per screen unit. Set to min(width, height) / 1000. */
  scale = 1;
  readonly state: HandlingState;

  private hasTarget = false;
  private prevTargetX = 0;
  private prevTargetY = 0;
  /** Smoothed pointer velocity in pixels per second. */
  private pointerVx = 0;
  private pointerVy = 0;
  /** The first soft stage: the velocity on its way to the wanted one. */
  private midVx = 0;
  private midVy = 0;

  constructor(x = 0, y = 0, params: Partial<HandlingParams> = {}) {
    this.params = { ...DEFAULT_HANDLING, ...params };
    this.state = { x, y, vx: 0, vy: 0, speed: 0, speedNorm: 0, heading: 0, turn: 0, ax: 0, ay: 0, weight: 0 };
  }

  reset(x: number, y: number): void {
    const s = this.state;
    s.x = x;
    s.y = y;
    s.vx = s.vy = s.speed = s.speedNorm = s.turn = s.ax = s.ay = s.weight = 0;
    this.hasTarget = false;
    this.pointerVx = this.pointerVy = this.midVx = this.midVy = 0;
  }

  /** Advance by dt seconds toward the pointer at (targetX, targetY). */
  update(dt: number, targetX: number, targetY: number): void {
    if (!(dt > 0)) return;
    if (!this.hasTarget) {
      this.prevTargetX = targetX;
      this.prevTargetY = targetY;
      this.hasTarget = true;
    }
    const fromX = this.prevTargetX;
    const fromY = this.prevTargetY;
    const rawVx = (targetX - fromX) / dt;
    const rawVy = (targetY - fromY) / dt;
    this.prevTargetX = targetX;
    this.prevTargetY = targetY;
    const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
    const h = dt / steps;
    for (let i = 1; i <= steps; i++) {
      // The pointer moves through the frame rather than jumping at its start.
      const k = i / steps;
      this.step(h, fromX + (targetX - fromX) * k, fromY + (targetY - fromY) * k, rawVx, rawVy);
    }
    this.updateDerived(dt);
  }

  private step(h: number, tx: number, ty: number, rawVx: number, rawVy: number): void {
    const s = this.state;
    const p = this.params;
    const maxV = Math.max(1e-6, p.maxSpeed * this.scale);
    const arrive = Math.max(1, p.arriveRadius) * this.scale;
    const ease = (rate: number): number => 1 - Math.exp(-rate * h);

    const follow = ease(POINTER_SMOOTH_RATE);
    this.pointerVx += (rawVx - this.pointerVx) * follow;
    this.pointerVy += (rawVy - this.pointerVy) * follow;

    // Weight: how big or fast this movement is.
    const dx = tx - s.x;
    const dy = ty - s.y;
    const dist = Math.hypot(dx, dy);
    const range = Math.max(1, p.heavyRange) * this.scale;
    const pointerSpeed = Math.hypot(this.pointerVx, this.pointerVy);
    const effort = smoothstep(Math.max(dist / range, pointerSpeed / (range * HEAVY_SPEED_PER_RANGE)));
    s.weight += (effort - s.weight) * ease(effort > s.weight ? WEIGHT_ATTACK_RATE : WEIGHT_RELEASE_RATE);

    // How much of the "light" (pinpoint) feel applies right now, 0 to 1.
    const light = Math.min(1, Math.max(0, p.precision)) * (1 - s.weight);
    const quick = 1 + LIGHT_BOOST * light;
    const gain = (maxV / arrive) * quick;
    const lag = LAG_SHARE / gain;

    // The wanted velocity: toward the pointer, plus some of the pointer's own, bending into the top speed.
    const lead = Math.min(1, maxV / Math.max(pointerSpeed, 1e-6)) * LEAD;
    let wantX = dx * gain + this.pointerVx * lead;
    let wantY = dy * gain + this.pointerVy * lead;
    const over = Math.hypot(wantX, wantY) / maxV;
    const bend = (1 + over ** BEND) ** (-1 / BEND);
    wantX *= bend;
    wantY *= bend;

    // Two equal soft stages on the way there.
    const settle = ease(2 / lag);
    this.midVx += (wantX - this.midVx) * settle;
    this.midVy += (wantY - this.midVy) * settle;
    let ax = (this.midVx - s.vx) * settle;
    let ay = (this.midVy - s.vy) * settle;

    // At speed the sideways part of a change comes slower: the path swings round in an arc.
    const speed = Math.hypot(s.vx, s.vy);
    if (speed > 1e-6) {
      const ux = s.vx / speed;
      const uy = s.vy / speed;
      const side = ay * ux - ax * uy;
      const most = p.turnRate * (1 + light) * h * Math.max(speed, 0.25 * maxV);
      const soft = side / Math.sqrt(1 + (side / most) * (side / most));
      ax += uy * (side - soft);
      ay -= ux * (side - soft);
    }
    // A soft ceiling on the whole push: a flick surges instead of snapping.
    const push = Math.hypot(ax, ay) / Math.max(1e-6, p.acceleration * this.scale * (1 + light) * h);
    const soften = 1 / Math.sqrt(1 + push * push);
    ax *= soften;
    ay *= soften;
    const keep = Math.exp(-p.drag * (1 - light) * h);
    let vx = (s.vx + ax) * keep;
    let vy = (s.vy + ay) * keep;
    const sp = Math.hypot(vx, vy);
    if (sp > maxV) {
      vx *= maxV / sp;
      vy *= maxV / sp;
    }
    s.ax = (vx - s.vx) / h;
    s.ay = (vy - s.vy) / h;
    s.vx = vx;
    s.vy = vy;
    s.x += vx * h;
    s.y += vy * h;
  }

  private updateDerived(dt: number): void {
    const s = this.state;
    const maxV = this.params.maxSpeed * this.scale;
    s.speed = Math.hypot(s.vx, s.vy);
    s.speedNorm = maxV > 0 ? s.speed / maxV : 0;

    const previousHeading = s.heading;
    if (s.speedNorm > HEADING_SPEED) {
      const target = Math.atan2(s.vy, s.vx);
      s.heading = wrapAngle(previousHeading + wrapAngle(target - previousHeading) * (1 - Math.exp(-HEADING_FOLLOW_RATE * dt)));
    }
    const rawTurn = wrapAngle(s.heading - previousHeading) / dt;
    s.turn += (rawTurn - s.turn) * (1 - Math.exp(-TURN_SMOOTH_RATE * dt));
  }
}
