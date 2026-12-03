/**
 * Settings for the post-processing "look" (PostFX): every effect, its strength, and a few presets
 * to compare. Pure data, no browser code, so it can be tested.
 *
 * Everything here is a PROPOSAL from the visual spike (log entry 51); the owner tunes it with the
 * L panel and picks a direction.
 */

export type Rgb3 = [number, number, number];

/**
 * A real scanned paper texture to use instead of the generated one (512x512, greyscale), e.g.
 * 'assets/textures/paper.png'. null = use the generated paper.
 */
export const PAPER_FILE: string | null = null;

export interface LookParams {
  /** Water wobble: how far the picture is pushed, in screen pixels, and how large the ripples are. */
  refract: number;
  refractScale: number;
  /** Colour fringe toward the edge of the view, like a cheap microscope lens. */
  chroma: number;
  /** Soft glow around bright things; `threshold` = how bright something must be to glow. */
  bloom: number;
  threshold: number;
  /** Pigment pooling where colours meet (watercolour wet edges / ink lines). */
  ink: number;
  /** Paper texture over the frame and its size in pixels; `boilFps` = how often it shifts (hand-drawn boil). */
  paper: number;
  paperScale: number;
  boilFps: number;
  /** Fine moving grain. */
  grain: number;
  /** Eyepiece vignette: darkness at the rim, where it starts (0 centre .. ~1 corner) and how soft it is. */
  vignette: number;
  vigRadius: number;
  vigSoft: number;
  /** Colour grade: how much of it is applied (0 = none), lift (shadows), gain (highlights), gamma, saturation, contrast, split toning. */
  grade: number;
  lift: Rgb3;
  gain: Rgb3;
  gamma: number;
  saturation: number;
  contrast: number;
  /** The brightness contrast turns around (low for dark scenes, so contrast does not darken them). */
  pivot: number;
  shadowTint: Rgb3;
  highTint: Rgb3;
  split: number;
}

export const EFFECTS = ['refract', 'chroma', 'bloom', 'ink', 'grade', 'paper', 'vignette', 'grain'] as const;
export type EffectName = (typeof EFFECTS)[number];
export type LookToggles = Record<EffectName, boolean>;

export const EFFECT_LABELS: Record<EffectName, string> = {
  refract: 'Water wobble',
  chroma: 'Lens colour fringe',
  bloom: 'Bloom (glow)',
  ink: 'Ink / wet edges',
  grade: 'Colour grade',
  paper: 'Paper texture',
  vignette: 'Eyepiece vignette',
  grain: 'Film grain',
};

/** The slider for each effect: which number it moves and its range. */
export const EFFECT_SLIDERS: Record<EffectName, { key: keyof LookParams; min: number; max: number; step: number }> = {
  refract: { key: 'refract', min: 0, max: 8, step: 0.1 },
  chroma: { key: 'chroma', min: 0, max: 0.05, step: 0.001 },
  bloom: { key: 'bloom', min: 0, max: 1.5, step: 0.01 },
  ink: { key: 'ink', min: 0, max: 1, step: 0.01 },
  grade: { key: 'grade', min: 0, max: 1, step: 0.01 },
  paper: { key: 'paper', min: 0, max: 0.6, step: 0.01 },
  vignette: { key: 'vignette', min: 0, max: 1, step: 0.01 },
  grain: { key: 'grain', min: 0, max: 0.12, step: 0.002 },
};

export type PresetName = 'ink-wash' | 'specimen' | 'deep-gloss';

export const PRESET_LABELS: Record<PresetName, string> = {
  'ink-wash': 'Ink & wash',
  specimen: 'Lit specimen',
  'deep-gloss': 'Deep gloss',
};

/**
 * Three directions to compare:
 * - Ink & wash: watercolour and ink under a microscope; soft, papery, wet edges, cool shade.
 * - Lit specimen: a warm, back-lit slide; amber light, teal shade, strong eyepiece.
 * - Deep gloss: saturated, shiny and poppy; strong glow, little paper.
 */
export const PRESETS: Record<PresetName, LookParams> = {
  'ink-wash': {
    refract: 2.2,
    refractScale: 2.2,
    chroma: 0.008,
    bloom: 0.35,
    threshold: 0.62,
    ink: 0.55,
    paper: 0.22,
    paperScale: 1.6,
    boilFps: 6,
    grain: 0.03,
    vignette: 0.4,
    vigRadius: 1.3,
    vigSoft: 0.6,
    grade: 1,
    lift: [0.02, 0.03, 0.06],
    gain: [1.12, 1.08, 1.04],
    gamma: 1.1,
    saturation: 1.05,
    pivot: 0.2,
    contrast: 1.04,
    shadowTint: [0.86, 0.92, 1.12],
    highTint: [1.06, 1.02, 0.94],
    split: 0.6,
  },
  specimen: {
    refract: 1.6,
    refractScale: 1.8,
    chroma: 0.012,
    bloom: 0.55,
    threshold: 0.55,
    ink: 0.3,
    paper: 0.16,
    paperScale: 2.0,
    boilFps: 4,
    grain: 0.035,
    vignette: 0.6,
    vigRadius: 1.15,
    vigSoft: 0.6,
    grade: 1,
    lift: [0.0, 0.04, 0.05],
    gain: [1.22, 1.1, 0.98],
    gamma: 1.12,
    saturation: 1.12,
    pivot: 0.2,
    contrast: 1.08,
    shadowTint: [0.8, 1.02, 1.05],
    highTint: [1.12, 1.0, 0.82],
    split: 0.7,
  },
  'deep-gloss': {
    refract: 1.2,
    refractScale: 1.6,
    chroma: 0.005,
    bloom: 0.8,
    threshold: 0.45,
    ink: 0.4,
    paper: 0.1,
    paperScale: 2.8,
    boilFps: 6,
    grain: 0.02,
    vignette: 0.45,
    vigRadius: 1.35,
    vigSoft: 0.7,
    grade: 1,
    lift: [0.0, 0.0, 0.03],
    gain: [1.12, 1.12, 1.15],
    gamma: 1.08,
    saturation: 1.35,
    pivot: 0.2,
    contrast: 1.14,
    shadowTint: [0.82, 0.88, 1.18],
    highTint: [1.05, 1.03, 0.96],
    split: 0.5,
  },
};

export const DEFAULT_PRESET: PresetName = 'ink-wash';

export function allOn(): LookToggles {
  return { refract: true, chroma: true, bloom: true, ink: true, grade: true, paper: true, vignette: true, grain: true };
}

/** The numbers the shader actually gets: a switched-off effect has strength 0. */
export function effectiveParams(p: LookParams, on: LookToggles): LookParams {
  return {
    ...p,
    refract: on.refract ? p.refract : 0,
    chroma: on.chroma ? p.chroma : 0,
    bloom: on.bloom ? p.bloom : 0,
    ink: on.ink ? p.ink : 0,
    grade: on.grade ? p.grade : 0,
    paper: on.paper ? p.paper : 0,
    vignette: on.vignette ? p.vignette : 0,
    grain: on.grain ? p.grain : 0,
  };
}

/** Copy of a preset (so tuning never changes the preset itself). */
export function presetCopy(name: PresetName): LookParams {
  const p = PRESETS[name];
  return { ...p, lift: [...p.lift], gain: [...p.gain], shadowTint: [...p.shadowTint], highTint: [...p.highTint] };
}
