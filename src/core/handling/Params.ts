/** What every movement style shares: its numbers, what forms and sound read, and the small maths. */

/** The seven numbers of a movement. Each style reads them its own way (see its sliders' labels). */
export interface HandlingParams {
  /** Top speed, in screen units per second. */
  maxSpeed: number;
  acceleration: number;
  arriveRadius: number;
  drag: number;
  turnRate: number;
  precision: number;
  heavyRange: number;
}

export interface ParamMeta {
  key: keyof HandlingParams;
  label: string;
  min: number;
  max: number;
  step: number;
  hint: string;
}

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
  /** 0 = light (small, slow movement), 1 = heavy (big or fast movement). */
  weight: number;
}

export interface Body {
  state: HandlingState;
  params: HandlingParams;
  /** Pixels per screen unit. */
  scale: number;
}

/** One way of moving: takes the body toward a pointer. */
export interface Motion {
  reset(): void;
  /** `ride`: the pointer is the captured mouse's own, so a style may carry it along. */
  update(dt: number, body: Body, targetX: number, targetY: number, ride: boolean): void;
  /** Where the pointer is now, measured from the body (styles that carry it along). */
  offsetX?: number;
  offsetY?: number;
}

export function wrapAngle(a: number): number {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}
