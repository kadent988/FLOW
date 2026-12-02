/** The six stages of FLOW, in play order. Each stage gets its own music slot. */
export const STAGE_ORDER = ['origin', 'hunt', 'breathe', 'civilization', 'expansion', 'alone'] as const;

export type StageId = (typeof STAGE_ORDER)[number];

import type { HandlingModel } from '../core/handling/HandlingModel.js';

/** Minimal contract every stage (and the Phase 0 boot scene) implements. */
export interface Stage {
  /** Advance the simulation. dt is in seconds. */
  update(dt: number): void;
  /** Draw one frame. Coordinates are CSS pixels. */
  render(ctx: CanvasRenderingContext2D, width: number, height: number): void;
  /** Called when the canvas size changes. */
  resize?(width: number, height: number): void;
}

/** A stage the player steers with the shared handling model. */
export interface PlayableStage extends Stage {
  readonly handling: HandlingModel;
  resize(width: number, height: number): void;
  /** Set by the stage when the game should move on to another stage (checked every frame). */
  nextStage?: StageId | null;
  /** Remove event listeners before the stage is replaced. */
  dispose?(): void;
}
