/**
 * Numbers of ORIGIN's finished look (visual polish, log entry 96). Pure data; all PROPOSALS.
 * Colours are 0..1. `O` in game switches the finish (bloom, contrast, edge falloff) off to compare.
 */
export const LOOK = {
  /** The backdrop: how much colour the poured paint keeps, and how far each layer throws a soft shadow on the ones behind. */
  saturation: 0.92, // was 1.12; owner 2026-12-07: a less saturated background, so the game reads
  layerShadow: 0.5,
  /** Light falling in from the top left, and how much the far corner sinks into the dark. */
  light: [0.02, 0.085, 0.12] as const,
  falloff: 0.42,
  /** Light zones: clear, lit water (added), and how much they lift what is there. */
  lightZone: [0.0, 0.05, 0.062] as const,
  lightLift: 1.05,
  /** Dark zones: deep blue-violet (multiplied). */
  darkZone: [0.56, 0.5, 0.82] as const,
  /** Toxic zones: everything turns this murky green (brightness of the paint times this), by `toxicMix`. */
  toxicZone: [0.78, 1.15, 0.26] as const,
  toxicMix: 0.8,
  /** Glow round bright things only: how bright something must be, and how strong the glow is. */
  bloomFrom: 0.5,
  bloom: 0.75,
  /** The finished picture: contrast (0 = none), colour, and darker edges. */
  contrast: 0.32,
  colour: 1.1,
  vignette: 0.4,
  /** Frames between refreshes of the zone map (it is pinned to the world, so it never lags behind the camera). */
  zoneEvery: 6,
};
