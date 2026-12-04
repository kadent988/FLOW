/**
 * The shared FLOW handling model. Every stage uses this unchanged; stages differ only in how they express the
 * result (forms, trails, sound) and in their own mechanics.
 *
 * The model is a body (`state`) moved by one of the movement styles of Movement.ts. The game plays 'smooth'
 * (SmoothMotion.ts); the lab can switch to 'classic' (old) and 'flow' (experimental).
 *
 * Numbers are in "screen units": 1 unit is 1/1000 of the shorter screen side, multiplied by `scale`, so it
 * feels the same on a laptop and a large monitor. Updates are sub-stepped, so frame rate barely matters.
 */
import { FlowMotion } from './FlowMotion.js';
import { DEFAULT_MOVEMENT, MOVEMENTS, type MovementStyle } from './Movement.js';
import { wrapAngle, type HandlingParams, type HandlingState, type Motion } from './Params.js';

export type { HandlingParams, HandlingState, ParamMeta } from './Params.js';
export const DEFAULT_HANDLING: Readonly<HandlingParams> = MOVEMENTS[DEFAULT_MOVEMENT].params;

/** Below this fraction of top speed the heading holds still. */
const HEADING_SPEED = 0.03;
const HEADING_FOLLOW_RATE = 16;
const TURN_SMOOTH_RATE = 10;

export class HandlingModel {
  params: HandlingParams;
  /** Pixels per screen unit. Set to min(width, height) / 1000. */
  scale = 1;
  readonly state: HandlingState;
  private motion: Motion;
  private kind: MovementStyle;

  constructor(x = 0, y = 0, params: Partial<HandlingParams> = {}, style: MovementStyle = DEFAULT_MOVEMENT) {
    this.kind = style;
    this.motion = MOVEMENTS[style].make();
    this.params = { ...MOVEMENTS[style].params, ...params };
    this.state = { x, y, vx: 0, vy: 0, speed: 0, speedNorm: 0, heading: 0, turn: 0, ax: 0, ay: 0, weight: 0 };
  }

  get style(): MovementStyle {
    return this.kind;
  }

  /** Change the way of moving, in place (the lab). */
  setStyle(style: MovementStyle, params: Partial<HandlingParams> = {}): void {
    this.kind = style;
    this.motion = MOVEMENTS[style].make();
    this.params = { ...MOVEMENTS[style].params, ...params };
  }

  reset(x: number, y: number): void {
    const s = this.state;
    s.x = x;
    s.y = y;
    s.vx = s.vy = s.speed = s.speedNorm = s.turn = s.ax = s.ay = s.weight = 0;
    this.motion.reset();
  }

  /** Does the captured mouse move an aim around the body (true), or a point on the screen? */
  get rides(): boolean {
    return this.motion instanceof FlowMotion;
  }

  /** Where the aim is (only where `rides`). */
  get aim(): { x: number; y: number } {
    return { x: this.state.x + (this.motion.offsetX ?? 0), y: this.state.y + (this.motion.offsetY ?? 0) };
  }

  /** The captured mouse moved by (dx, dy) world pixels: move the aim and return it, for `update` with `ride`. */
  moveAim(dx: number, dy: number): { x: number; y: number } {
    if (this.motion instanceof FlowMotion) this.motion.move(dx, dy, this);
    return this.aim;
  }

  /** Advance by dt seconds toward the pointer at (targetX, targetY). `ride`: it is the aim from `moveAim`. */
  update(dt: number, targetX: number, targetY: number, ride = false): void {
    if (!(dt > 0)) return;
    this.motion.update(dt, this, targetX, targetY, ride);
    this.updateDerived(dt);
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
