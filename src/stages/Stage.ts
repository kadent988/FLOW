/** The six stages of FLOW, in play order. Each stage gets its own music slot. */
export const STAGE_ORDER = ['origin', 'hunt', 'breathe', 'civilization', 'expansion', 'alone'] as const;

export type StageId = (typeof STAGE_ORDER)[number];

/** Minimal contract every stage (and the Phase 0 boot scene) implements. */
export interface Stage {
  /** Advance the simulation. dt is in seconds. */
  update(dt: number): void;
  /** Draw one frame. Coordinates are CSS pixels. */
  render(ctx: CanvasRenderingContext2D, width: number, height: number): void;
  /** Called when the canvas size changes. */
  resize?(width: number, height: number): void;
}
