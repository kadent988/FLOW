/**
 * The three movements (log entry 112): the game plays the new one; the lab can switch to either of the older
 * ones to compare. A style is more than the steering: its camera and how closely the group flows along too.
 */
import { CLASSIC_PARAMS, ClassicMotion } from './ClassicMotion.js';
import { FLOW_META, FLOW_PARAMS, FlowMotion } from './FlowMotion.js';
import type { HandlingParams, Motion, ParamMeta } from './Params.js';
import { SMOOTH_PARAMS, SmoothMotion, WEIGHTED_META } from './SmoothMotion.js';

export const MOVEMENT_STYLES = ['classic', 'smooth', 'flow'] as const;
export type MovementStyle = (typeof MOVEMENT_STYLES)[number];
export const DEFAULT_MOVEMENT: MovementStyle = 'flow';

export interface Movement {
  /** Its name in the lab. */
  label: string;
  about: string;
  params: Readonly<HandlingParams>;
  meta: readonly ParamMeta[];
  make: () => Motion;
  /** The camera it was made with. */
  camera: 'box' | 'edge' | 'glide';
  /** How much of your own speed duplicates in formation take along. */
  groupCarry: number;
  /** While the mouse is captured the pointer stays this close to you on screen (screen units; 0 = free). */
  leash: number;
}

export const MOVEMENTS: Record<MovementStyle, Movement> = {
  classic: {
    label: 'Old',
    about: 'Before the first movement update: the pointer is a spot on the screen, and the camera starts and stops at the edge.',
    params: CLASSIC_PARAMS,
    meta: WEIGHTED_META,
    make: () => new ClassicMotion(),
    camera: 'box',
    groupCarry: 0,
    leash: 0,
  },
  smooth: {
    label: 'Previous',
    about: 'The first movement update: the same idea with softer speed changes, a softer camera and the pointer kept nearby.',
    params: SMOOTH_PARAMS,
    meta: WEIGHTED_META,
    make: () => new SmoothMotion(),
    camera: 'edge',
    groupCarry: 0.55,
    leash: 340,
  },
  flow: {
    label: 'New',
    about: 'Made from scratch: small hand movements are exact steps, a flick throws you onward, and a held push cruises. Pull back to brake. The camera glides with you.',
    params: FLOW_PARAMS,
    meta: FLOW_META,
    make: () => new FlowMotion(),
    camera: 'glide',
    groupCarry: 0.75,
    leash: 0,
  },
};

const KEY = 'flow.movement';

/** The movement picked in the lab (it counts in the whole game until another is picked). */
export function loadMovement(): MovementStyle {
  try {
    const saved = localStorage.getItem(KEY) as MovementStyle | null;
    if (saved && MOVEMENT_STYLES.includes(saved)) return saved;
  } catch {
    // Storage unavailable.
  }
  return DEFAULT_MOVEMENT;
}

export function saveMovement(style: MovementStyle): void {
  try {
    localStorage.setItem(KEY, style);
  } catch {
    // Not critical.
  }
}

/** A style's numbers with this browser's slider changes on top (bad entries ignored). */
export function loadParams(style: MovementStyle): HandlingParams {
  const { params, meta } = MOVEMENTS[style];
  const out: HandlingParams = { ...params };
  try {
    const saved = JSON.parse(localStorage.getItem(`flow.handling.${style}`) ?? '{}') as Partial<Record<keyof HandlingParams, unknown>>;
    for (const m of meta) {
      const v = saved[m.key];
      if (typeof v === 'number' && v >= m.min && v <= m.max) out[m.key] = v;
    }
  } catch {
    // Storage unavailable or corrupt: the defaults.
  }
  return out;
}

export function saveParams(style: MovementStyle, params: HandlingParams): void {
  try {
    localStorage.setItem(`flow.handling.${style}`, JSON.stringify(params));
  } catch {
    // Not critical.
  }
}
