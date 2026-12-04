/**
 * The movement of log entry 111 ("smooth"), kept as a choice in the lab since entry 112. The speed it wants grows
 * with the distance to the pointer and bends gently into the top speed; it takes that speed on through two
 * soft stages and leads a little with the pointer. Weight: small, slow mouse movements are near pinpoint.
 */
import { smoothstep, type Body, type HandlingParams, type Motion, type ParamMeta } from './Params.js';

export const SMOOTH_PARAMS: Readonly<HandlingParams> = {
  maxSpeed: 1060,
  acceleration: 18000,
  arriveRadius: 90,
  drag: 0,
  turnRate: 32,
  precision: 0.6,
  heavyRange: 500,
};

/** Also the classic movement's sliders. */
export const WEIGHTED_META: readonly ParamMeta[] = [
  { key: 'maxSpeed', label: 'Max speed', min: 300, max: 3000, step: 10, hint: 'Top speed' },
  { key: 'acceleration', label: 'Acceleration (heavy)', min: 500, max: 60000, step: 500, hint: 'Big movements. Lower = heavier, more momentum' },
  { key: 'arriveRadius', label: 'Ease distance (heavy)', min: 40, max: 800, step: 5, hint: 'Big movements. How early it slows near the pointer' },
  { key: 'drag', label: 'Drag (heavy)', min: 0, max: 4, step: 0.05, hint: 'Big movements. Speed loss over time' },
  { key: 'turnRate', label: 'Turn rate (heavy)', min: 1, max: 40, step: 0.5, hint: 'Big movements. Lower = wider arcs' },
  { key: 'precision', label: 'Precision', min: 0, max: 1, step: 0.05, hint: 'How tight small movements are. 0 = same as heavy, 1 = pinpoint' },
  { key: 'heavyRange', label: 'Heavy range', min: 100, max: 1200, step: 10, hint: 'How big or fast a movement must be to feel fully heavy' },
];

const MAX_SUBSTEP = 1 / 240;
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

export class SmoothMotion implements Motion {
  private hasTarget = false;
  private prevTargetX = 0;
  private prevTargetY = 0;
  /** Smoothed pointer velocity in pixels per second. */
  private pointerVx = 0;
  private pointerVy = 0;
  /** The first soft stage: the velocity on its way to the wanted one. */
  private midVx = 0;
  private midVy = 0;

  reset(): void {
    this.hasTarget = false;
    this.pointerVx = this.pointerVy = this.midVx = this.midVy = 0;
  }

  update(dt: number, body: Body, targetX: number, targetY: number): void {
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
      this.step(h, body, fromX + (targetX - fromX) * k, fromY + (targetY - fromY) * k, rawVx, rawVy);
    }
  }

  private step(h: number, { state: s, params: p, scale }: Body, tx: number, ty: number, rawVx: number, rawVy: number): void {
    const maxV = Math.max(1e-6, p.maxSpeed * scale);
    const arrive = Math.max(1, p.arriveRadius) * scale;
    const ease = (rate: number): number => 1 - Math.exp(-rate * h);

    const follow = ease(POINTER_SMOOTH_RATE);
    this.pointerVx += (rawVx - this.pointerVx) * follow;
    this.pointerVy += (rawVy - this.pointerVy) * follow;

    // Weight: how big or fast this movement is.
    const dx = tx - s.x;
    const dy = ty - s.y;
    const dist = Math.hypot(dx, dy);
    const range = Math.max(1, p.heavyRange) * scale;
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
    const push = Math.hypot(ax, ay) / Math.max(1e-6, p.acceleration * scale * (1 + light) * h);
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
}
