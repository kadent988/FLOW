/**
 * The movement made from scratch in log entry 112 (owner: "do a full movement revamp, from scratch"). All
 * numbers are proposals.
 *
 * The mouse no longer moves a point on the screen. It moves an aim that lives in the water around you, so the
 * camera can never change where you are steering:
 *  - Close by, the aim stays where you put it: a small movement of the hand is a small, exact step.
 *  - Further out it is carried along with you: a flick throws you onward, further the harder you flick, and
 *    an aim held at full reach is a steady cruise until the hand brings it back.
 *  - Pulling back counts for more, so braking and turning round answer at once; and when you glide past the
 *    aim it comes with you, so you slide to a stop instead of springing back.
 * The body takes speed on softly, turns faster than it speeds up (it carves and keeps its speed) and brakes
 * shortest of all.
 */
import { smoothstep, type Body, type HandlingParams, type Motion, type ParamMeta } from './Params.js';

export const FLOW_PARAMS: Readonly<HandlingParams> = {
  maxSpeed: 1060,
  acceleration: 15000,
  arriveRadius: 130,
  drag: 0.4,
  turnRate: 22,
  precision: 0.6,
  heavyRange: 320,
};

export const FLOW_META: readonly ParamMeta[] = [
  { key: 'maxSpeed', label: 'Top speed', min: 300, max: 3000, step: 10, hint: 'Speed with the aim at full reach' },
  { key: 'acceleration', label: 'Push', min: 3000, max: 60000, step: 500, hint: 'How hard it speeds up. Lower = heavier' },
  { key: 'turnRate', label: 'Carving', min: 4, max: 60, step: 1, hint: 'How quickly it swings round. Lower = wider arcs' },
  { key: 'drag', label: 'Glide', min: 0, max: 1, step: 0.05, hint: 'How far it slides when you stop. 0 = stops dead' },
  { key: 'precision', label: 'Precision', min: 0, max: 1, step: 0.05, hint: 'How tightly small movements follow the hand' },
  { key: 'arriveRadius', label: 'Exact zone', min: 20, max: 300, step: 5, hint: 'Within this distance the aim stays where you put it; beyond it, it is carried along' },
  { key: 'heavyRange', label: 'Reach', min: 120, max: 700, step: 10, hint: 'How far out the aim can go: how much hand movement from rest to top speed' },
];

const MAX_SUBSTEP = 1 / 240;
/** The very first softening, in seconds: hides the mouse's and the screen's steps. */
const SOFTEN = 0.012;
/** Seconds to brake with no glide, and what full glide adds. */
const BRAKE = 0.03;
const GLIDE = 0.07;
/** Share of top speed reached by the steep first part of the speed curve. */
const KNEE = 0.58;
/** The aim comes along when the body is this much faster than it asks for (screen units per second). */
const SLIP = 120;
/** How much more pulling back counts, with the aim fully carried along. */
const PULL_BACK = 0.6;

export class FlowMotion implements Motion {
  offsetX = 0;
  offsetY = 0;
  private midVx = 0;
  private midVy = 0;
  private lastX = NaN;
  private lastY = NaN;

  reset(): void {
    this.offsetX = this.offsetY = this.midVx = this.midVy = 0;
    this.lastX = this.lastY = NaN;
  }

  /** 0 = the aim stays where it is, 1 = it travels with the body. `d` in screen units. */
  static carry(d: number, p: HandlingParams): number {
    const full = p.heavyRange * 0.8;
    const from = Math.min(p.arriveRadius, full * 0.9);
    return smoothstep((d - from) / (full - from));
  }

  /** The speed asked for with the aim `d` screen units away. */
  static wanted(d: number, p: HandlingParams): number {
    const knee = KNEE * p.maxSpeed;
    const gain = (6 + 7 * p.precision) * (p.maxSpeed / 1060);
    return Math.min(p.maxSpeed, knee * (1 - Math.exp((-d * gain) / knee)) + (p.maxSpeed - knee) * (d / p.heavyRange));
  }

  /** The hand moved by (dx, dy) pixels: move the aim. */
  move(dx: number, dy: number, { params: p, scale }: Body): void {
    const d = Math.hypot(this.offsetX, this.offsetY);
    if (d > 1e-6) {
      const ux = this.offsetX / d;
      const uy = this.offsetY / d;
      const back = -(dx * ux + dy * uy);
      if (back > 0) {
        const more = 1 + PULL_BACK * FlowMotion.carry(d / scale, p);
        const used = Math.min(back * more, d);
        const extra = used - used / more;
        dx -= ux * extra;
        dy -= uy * extra;
      }
    }
    this.offsetX += dx;
    this.offsetY += dy;
    this.hold(p.heavyRange * scale);
  }

  private hold(reach: number): void {
    const d = Math.hypot(this.offsetX, this.offsetY);
    if (d <= reach) return;
    this.offsetX *= reach / d;
    this.offsetY *= reach / d;
  }

  update(dt: number, { state: s, params: p, scale }: Body, targetX: number, targetY: number, ride: boolean): void {
    // Where the pointer comes from: it moves through the frame rather than jumping at its start.
    let px = ride || Number.isNaN(this.lastX) ? targetX : this.lastX;
    let py = ride || Number.isNaN(this.lastY) ? targetY : this.lastY;
    const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
    const h = dt / steps;
    const mx = (targetX - px) / steps;
    const my = (targetY - py) / steps;
    const top = Math.max(1e-6, p.maxSpeed * scale);
    const ease = (seconds: number): number => 1 - Math.exp(-h / seconds);
    const soften = ease(SOFTEN);
    const push = p.maxSpeed / Math.max(1, p.acceleration);
    for (let i = 0; i < steps; i++) {
      px += mx;
      py += my;
      const ox = px - s.x;
      const oy = py - s.y;
      const far = Math.hypot(ox, oy);
      const want = (FlowMotion.wanted(far / scale, p) * scale) / Math.max(far, 1e-6);
      this.midVx += (ox * want - this.midVx) * soften;
      this.midVy += (oy * want - this.midVy) * soften;

      const speed = Math.hypot(s.vx, s.vy);
      const dvx = this.midVx - s.vx;
      const dvy = this.midVy - s.vy;
      const asked = Math.hypot(this.midVx, this.midVy);
      // Small movements answer quicker; big ones gather way.
      const big = smoothstep(Math.max(speed, asked) / (0.8 * top));
      const gather = push * (1 - 0.6 * p.precision * (1 - big));
      let ax: number;
      let ay: number;
      if (speed > 1e-6) {
        const ux = s.vx / speed;
        const uy = s.vy / speed;
        const along = dvx * ux + dvy * uy;
        const brake = Math.min(gather, BRAKE) + (ride ? GLIDE * p.drag * big : 0);
        const a = along * ease(along < 0 ? brake : gather);
        const swing = smoothstep((speed / top) * 4);
        const b = ease(gather + (1 / Math.max(1, p.turnRate) - gather) * swing);
        ax = ux * a + (dvx - ux * along) * b;
        ay = uy * a + (dvy - uy * along) * b;
      } else {
        ax = dvx * ease(gather);
        ay = dvy * ease(gather);
      }
      s.vx += ax;
      s.vy += ay;
      const now = Math.hypot(s.vx, s.vy);
      if (now > top) {
        s.vx *= top / now;
        s.vy *= top / now;
      }
      s.ax = ax / h;
      s.ay = ay / h;
      s.x += s.vx * h;
      s.y += s.vy * h;
      if (ride && now > 1e-6) {
        const carry = FlowMotion.carry(far / scale, p);
        // Faster than the aim asks for (braking, or past it): the aim slides along instead of pulling back.
        const ux = s.vx / now;
        const uy = s.vy / now;
        const slip = Math.max(0, now - Math.max(0, (ox * ux + oy * uy) * want) - SLIP * scale);
        const along = carry * now + (1 - carry) * slip;
        px += ux * along * h;
        py += uy * along * h;
      }
    }
    // Steered by something else (a dive, idling, a free cursor), the hand's own aim waits unchanged.
    this.lastX = ride ? NaN : px;
    this.lastY = ride ? NaN : py;
    if (ride) {
      this.offsetX = px - s.x;
      this.offsetY = py - s.y;
      this.hold(p.heavyRange * scale);
    }
    const effort = smoothstep(Math.hypot(px - s.x, py - s.y) / (p.heavyRange * scale));
    s.weight += (effort - s.weight) * (1 - Math.exp(-(effort > s.weight ? 40 : 8) * dt));
  }
}
