import type { HandlingState } from '../handling/HandlingModel.js';

/**
 * Expression layer: how a stage's visible self reacts to the flow's motion. A form only reads
 * the handling state; it never changes how the flow moves.
 */
export interface Form {
  readonly name: string;
  /** Trail colour as a "r,g,b" string. */
  readonly trailRgb: string;
  /** Trail stroke width in pixels. */
  trailWidth(scale: number): number;
  /** Reset internal state (e.g. a fish spine) to sit at the flow's position. */
  reset(state: HandlingState): void;
  update(state: HandlingState, dt: number, scale: number): void;
  draw(ctx: CanvasRenderingContext2D, state: HandlingState, scale: number): void;
}
