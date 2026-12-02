/**
 * All tuning numbers for BREATHE (globe technical spike, 2026-12-02). Every number here is a
 * PROPOSAL; none has been tuned by the owner yet. Angles are radians, times seconds.
 */
import { DEFAULT_PLANT_RULES, type PlantRules } from './GlobeMap.js';

export interface BreatheConfig {
  /** Planet map size in texels (width must be a power of two; height = width / 2). */
  mapWidth: number;
  /** Share of the planet's surface that is land. */
  landShare: number;
  /** Seed for the planet's shape. */
  planetSeed: number;
  /** Globe radius as a share of the shorter screen side (above 0.5 the globe is bigger than the screen). */
  globeRadius: number;
  /** Canvas 2D renderer only: most pixels the globe is painted at per frame (stretched over the screen). */
  pixelBudget: number;
  /** Radius of the sunlight (angle on the planet). */
  sunRadius: number;
  /** Growth per second at the centre of the sunlight (times fertility and nearby plants). */
  growRate: number;
  plants: PlantRules;
  /** Map rows the slow creep of plants visits per frame. */
  creepRowsPerFrame: number;
  /** How far north or south the sunlight can go, and how far the view tilts to follow it. */
  maxLatitude: number;
  maxTilt: number;
  /**
   * The globe only turns when the sunlight comes this close to the screen's edge: the free zone is
   * this share of the half-width and half-height around the middle (owner: "only move it when the
   * sunlight is nearing the edge").
   */
  freeZone: number;
  /** How firmly the globe turns once the sunlight is outside the free zone (per second). */
  edgeFollowRate: number;
  /** Light on the side away from the sunlight (0 dark to 1 fully lit). */
  ambient: number;
}

export const DEFAULT_BREATHE_CONFIG: BreatheConfig = {
  mapWidth: 2048,
  landShare: 0.38,
  planetSeed: 7123,
  globeRadius: 1.1,
  pixelBudget: 300_000,
  sunRadius: 0.075,
  growRate: 1.6,
  plants: { ...DEFAULT_PLANT_RULES },
  creepRowsPerFrame: 8,
  maxLatitude: 1.2,
  maxTilt: 1.0,
  freeZone: 0.62,
  edgeFollowRate: 7,
  ambient: 0.32,
};
