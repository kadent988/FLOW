/**
 * The owner-tuned movement of 2026-12-01 ("classic", before log entry 111), kept as a choice in the lab since
 * entry 112: steers toward the pointer with a hard limit on acceleration, and drag.
 */
import { smoothstep, wrapAngle, type Body, type HandlingParams, type Motion } from './Params.js';

export const CLASSIC_PARAMS: Readonly<HandlingParams> = {
  maxSpeed: 1060,
  acceleration: 10000,
  arriveRadius: 75,
  drag: 0.8,
  turnRate: 32,
  precision: 0.6,
  heavyRange: 500,
};

const MAX_SUBSTEP = 1 / 120;
/** Below this fraction of top speed, direction changes are not limited. */
const FREE_TURN_SPEED = 0.05;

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


export class ClassicMotion implements Motion {
  private hasTarget = false;
  private prevTargetX = 0;
  private prevTargetY = 0;
  /** Smoothed pointer speed in pixels per second. */
  private pointerSpeed = 0;

  reset(): void {
    this.hasTarget = false;
    this.pointerSpeed = 0;
  }

  update(dt: number, body: Body, targetX: number, targetY: number): void {
    this.updateWeight(dt, body, targetX, targetY);
    const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
    for (let i = 0; i < steps; i++) this.step(dt / steps, body, targetX, targetY);
  }

  private updateWeight(dt: number, { state: s, params: p, scale }: Body, tx: number, ty: number): void {
    if (!this.hasTarget) {
      this.prevTargetX = tx;
      this.prevTargetY = ty;
      this.hasTarget = true;
    }
    const rawSpeed = Math.hypot(tx - this.prevTargetX, ty - this.prevTargetY) / dt;
    this.prevTargetX = tx;
    this.prevTargetY = ty;
    this.pointerSpeed += (rawSpeed - this.pointerSpeed) * (1 - Math.exp(-POINTER_SPEED_SMOOTH_RATE * dt));

    const range = Math.max(1, p.heavyRange * scale);
    const distance = Math.hypot(tx - s.x, ty - s.y);
    const effort = Math.max(distance / range, this.pointerSpeed / (range * HEAVY_SPEED_PER_RANGE));
    const target = smoothstep(effort);

    // Instant attack (a big flick is heavy immediately), slow release (a landing stays heavy).
    if (target >= s.weight) s.weight = target;
    else s.weight += (target - s.weight) * (1 - Math.exp(-WEIGHT_RELEASE_RATE * dt));
  }

  private step(h: number, { state: s, params: p, scale }: Body, tx: number, ty: number): void {
    const maxV = p.maxSpeed * scale;
    const arrive = Math.max(1, p.arriveRadius * scale);

    // How much of the "light" (pinpoint) feel applies right now, 0 to 1.
    const light = Math.min(1, Math.max(0, p.precision)) * (1 - s.weight);
    // Cap the response rate so the integration stays stable.
    const gain = Math.min((maxV / arrive) * (1 + LIGHT_GAIN_BOOST * light), 0.5 / h);
    const maxA = p.acceleration * scale * (1 + LIGHT_ACCEL_BOOST * light);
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
}
