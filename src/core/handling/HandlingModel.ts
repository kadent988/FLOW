/**
 * The shared FLOW handling model. Every stage uses this unchanged; stages differ only in how
 * they express the result (forms, trails, sound) and in their own mechanics.
 *
 * Model: the flow is a point mass that steers toward the mouse.
 *  - It wants to move toward the pointer at a speed that eases down as it gets close (arriveRadius).
 *  - It can only change its velocity by `acceleration`, which gives momentum.
 *  - Fast motion cannot turn on a dime: heading changes are limited by `turnRate`.
 *  - `drag` bleeds off speed.
 *
 * Weight: small, slow mouse movements are near pinpoint; big or fast movements are heavier.
 * `weight` (0 = light, 1 = heavy) rises instantly with how far the pointer is from the flow and
 * how fast the pointer is moving, and relaxes back slowly, so a big movement stays heavy through
 * its landing. The five core parameters describe the HEAVY feel. `precision` says how much
 * tighter the light feel is (quicker response, more acceleration, no drag), and `heavyRange` says
 * how big a movement must be to count as fully heavy.
 *
 * Parameters are in "screen units": 1 unit is 1/1000 of the shorter screen side, multiplied by
 * `scale`, so the handling feels the same on a laptop and a large monitor.
 *
 * The update is sub-stepped so the result barely depends on frame rate.
 */

export interface HandlingParams {
  /** Top speed, in screen units per second. */
  maxSpeed: number;
  /** Heavy-movement acceleration limit, in screen units per second squared. Lower = more momentum. */
  acceleration: number;
  /** Heavy-movement ease distance (screen units): how early the flow starts slowing near the pointer. */
  arriveRadius: number;
  /** Heavy-movement speed loss per second (not scaled by screen size). */
  drag: number;
  /** Heavy-movement limit on how fast the direction of travel can rotate, in radians per second. */
  turnRate: number;
  /** 0 to 1. How much tighter small movements are than heavy ones. 0 = no difference. */
  precision: number;
  /** Screen units. Pointer distance at which a movement counts as fully heavy. */
  heavyRange: number;
}

export const DEFAULT_HANDLING: Readonly<HandlingParams> = {
  // Owner-tuned (ORIGIN playtest, 2026-12-01; replaces the Phase 1 round 3 values). The first five are the heavy-movement feel.
  maxSpeed: 1060,
  acceleration: 10000,
  arriveRadius: 75,
  drag: 0.8,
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
  { key: 'acceleration', label: 'Acceleration (heavy)', min: 500, max: 30000, step: 100, hint: 'Big movements. Lower = heavier, more momentum' },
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

const MAX_SUBSTEP = 1 / 120;
/** Below this fraction of top speed, direction changes are not limited. */
const FREE_TURN_SPEED = 0.05;
const HEADING_FOLLOW_RATE = 14;
const TURN_SMOOTH_RATE = 10;

/** How fast weight relaxes after the movement is over, per second (about 0.33 s to settle). */
const WEIGHT_RELEASE_RATE = 3;
/** How quickly the measured pointer speed follows the raw value, per second. */
const POINTER_SPEED_SMOOTH_RATE = 15;
/** A pointer moving this many heavy-ranges per second counts as fully heavy. */
const HEAVY_SPEED_PER_RANGE = 4;
/** At full precision and zero weight: response is (1 + this) times quicker. */
const LIGHT_GAIN_BOOST = 3;
/** At full precision and zero weight: acceleration is (1 + this) times higher. */
const LIGHT_ACCEL_BOOST = 1.5;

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
  /** Smoothed pointer speed in pixels per second. */
  private pointerSpeed = 0;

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
    this.pointerSpeed = 0;
  }

  /** Advance by dt seconds toward the pointer at (targetX, targetY). */
  update(dt: number, targetX: number, targetY: number): void {
    if (!(dt > 0)) return;
    this.updateWeight(dt, targetX, targetY);
    const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) this.step(h, targetX, targetY);
    this.updateDerived(dt);
  }

  private updateWeight(dt: number, tx: number, ty: number): void {
    const s = this.state;
    if (!this.hasTarget) {
      this.prevTargetX = tx;
      this.prevTargetY = ty;
      this.hasTarget = true;
    }
    const rawSpeed = Math.hypot(tx - this.prevTargetX, ty - this.prevTargetY) / dt;
    this.prevTargetX = tx;
    this.prevTargetY = ty;
    this.pointerSpeed += (rawSpeed - this.pointerSpeed) * (1 - Math.exp(-POINTER_SPEED_SMOOTH_RATE * dt));

    const range = Math.max(1, this.params.heavyRange * this.scale);
    const distance = Math.hypot(tx - s.x, ty - s.y);
    const effort = Math.max(distance / range, this.pointerSpeed / (range * HEAVY_SPEED_PER_RANGE));
    const target = smoothstep(effort);

    // Instant attack (a big flick is heavy immediately), slow release (a landing stays heavy).
    if (target >= s.weight) s.weight = target;
    else s.weight += (target - s.weight) * (1 - Math.exp(-WEIGHT_RELEASE_RATE * dt));
  }

  private step(h: number, tx: number, ty: number): void {
    const s = this.state;
    const p = this.params;
    const maxV = p.maxSpeed * this.scale;
    const arrive = Math.max(1, p.arriveRadius * this.scale);

    // How much of the "light" (pinpoint) feel applies right now, 0 to 1.
    const light = Math.min(1, Math.max(0, p.precision)) * (1 - s.weight);
    // Cap the response rate so the integration stays stable.
    const gain = Math.min((maxV / arrive) * (1 + LIGHT_GAIN_BOOST * light), 0.5 / h);
    const maxA = p.acceleration * this.scale * (1 + LIGHT_ACCEL_BOOST * light);
    const drag = p.drag * (1 - light);
    const turnRate = p.turnRate * (1 + light);

    // Desired velocity: toward the pointer, easing down as it gets close.
    const dx = tx - s.x;
    const dy = ty - s.y;
    const dist = Math.hypot(dx, dy);
    let wantX = 0;
    let wantY = 0;
    if (dist > 1e-6) {
      const speed = Math.min(maxV, gain * dist);
      wantX = (dx / dist) * speed;
      wantY = (dy / dist) * speed;
    }

    // Steer toward it, limited by acceleration (this is the momentum).
    let sx = wantX - s.vx;
    let sy = wantY - s.vy;
    const mag = Math.hypot(sx, sy);
    const limit = maxA * h;
    if (mag > limit) {
      const k = limit / mag;
      sx *= k;
      sy *= k;
    }
    const oldVx = s.vx;
    const oldVy = s.vy;
    let nvx = oldVx + sx;
    let nvy = oldVy + sy;

    // Limit how fast the direction of travel can rotate, once moving at any real speed.
    const oldSpeed = Math.hypot(oldVx, oldVy);
    const newSpeed = Math.hypot(nvx, nvy);
    const free = FREE_TURN_SPEED * maxV;
    if (oldSpeed > free && newSpeed > free) {
      const oldAngle = Math.atan2(oldVy, oldVx);
      const diff = wrapAngle(Math.atan2(nvy, nvx) - oldAngle);
      const maxTurn = turnRate * h;
      if (Math.abs(diff) > maxTurn) {
        const angle = oldAngle + Math.sign(diff) * maxTurn;
        nvx = Math.cos(angle) * newSpeed;
        nvy = Math.sin(angle) * newSpeed;
      }
    }

    // Drag, then a hard cap at top speed.
    const keep = Math.exp(-drag * h);
    nvx *= keep;
    nvy *= keep;
    const sp = Math.hypot(nvx, nvy);
    if (sp > maxV) {
      nvx *= maxV / sp;
      nvy *= maxV / sp;
    }

    s.ax = sx / h;
    s.ay = sy / h;
    s.vx = nvx;
    s.vy = nvy;
    s.x += nvx * h;
    s.y += nvy * h;
  }

  private updateDerived(dt: number): void {
    const s = this.state;
    const maxV = this.params.maxSpeed * this.scale;
    s.speed = Math.hypot(s.vx, s.vy);
    s.speedNorm = maxV > 0 ? s.speed / maxV : 0;

    const previousHeading = s.heading;
    if (s.speedNorm > FREE_TURN_SPEED * 0.6) {
      const target = Math.atan2(s.vy, s.vx);
      s.heading = wrapAngle(previousHeading + wrapAngle(target - previousHeading) * (1 - Math.exp(-HEADING_FOLLOW_RATE * dt)));
    }
    const rawTurn = wrapAngle(s.heading - previousHeading) / dt;
    s.turn += (rawTurn - s.turn) * (1 - Math.exp(-TURN_SMOOTH_RATE * dt));
  }
}
