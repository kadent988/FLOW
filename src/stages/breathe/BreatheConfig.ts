/**
 * All tuning numbers for BREATHE (globe technical spike, 2026-12-02). Every number here is a
 * PROPOSAL; none has been tuned by the owner yet. Angles are radians, times seconds.
 */
export interface BreatheConfig {
  /** Planet map size in texels (width must be a power of two; height = width / 2). */
  mapWidth: number;
  /** Share of the planet's surface that is land. */
  landShare: number;
  /** Seed for the planet's shape. */
  planetSeed: number;
  /** Globe radius as a share of the shorter screen side. */
  globeRadius: number;
  /** Largest size (device pixels across) the globe is painted at each frame; above it, it is stretched. */
  maxGlobePixels: number;
  /** Radius of the sunlight's growing patch (angle on the planet). */
  sunRadius: number;
  /** Growth per second at the centre of the sunlight (vegetation runs 0 to 1). */
  growRate: number;
  /** Vegetation at or above this counts as "green" for coverage. */
  greenAt: number;
  /** How far north or south the sunlight can go, and how far the view tilts to follow it. */
  maxLatitude: number;
  maxTilt: number;
  /** How quickly the globe turns to keep the sunlight near the middle (per second). */
  followRate: number;
  /** Light on the side away from the sunlight (0 dark to 1 fully lit). */
  ambient: number;
}

export const DEFAULT_BREATHE_CONFIG: BreatheConfig = {
  mapWidth: 1024,
  landShare: 0.36,
  planetSeed: 7123,
  globeRadius: 0.4,
  maxGlobePixels: 640,
  sunRadius: 0.15,
  growRate: 0.9,
  greenAt: 0.5,
  maxLatitude: 1.2,
  maxTilt: 0.85,
  followRate: 1.6,
  ambient: 0.3,
};
