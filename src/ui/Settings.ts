/**
 * Player settings (menu revamp, log entry 105; the list and ranges are proposals): volumes, resolution,
 * fullscreen and mouse speed. The rules here are pure (no DOM) so they can be tested; `SettingsStore`
 * keeps them in the browser's storage and tells listeners when one changes, so the game applies it live.
 */

export interface Settings {
  /** 0..1, every sound. */
  master: number;
  /** 0..1, the music. */
  music: number;
  /** 0..1, the sound effects. */
  sounds: number;
  /** 0.5..1: share of the screen's own resolution the game draws at (lower = faster on a slow PC). */
  resolution: number;
  /** Fill the screen (the desktop window, or the browser's fullscreen after the first click). */
  fullscreen: boolean;
  /** Mouse sensitivity, 0.2..3: how far the game's pointer moves per mouse movement while the mouse is captured. */
  mouseSpeed: number;
  /** Show a frames-per-second counter in a screen corner. */
  showFps: boolean;
  /** Cyanotype mode (owner 2026-12-08): ORIGIN and ALONE printed in blue ink on paper, like the menu covers. */
  cyanotype: boolean;
}

export type SettingKey = keyof Settings;
export type BooleanSettingKey = 'fullscreen' | 'showFps' | 'cyanotype';
export type NumberSettingKey = Exclude<SettingKey, BooleanSettingKey>;

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  master: 1,
  music: 1,
  sounds: 1,
  resolution: 1,
  fullscreen: true,
  mouseSpeed: 1,
  showFps: false,
  cyanotype: false,
};

/** Range and step of each number setting. */
export const SETTING_RANGES: Readonly<Record<NumberSettingKey, { min: number; max: number; step: number }>> = {
  master: { min: 0, max: 1, step: 0.05 },
  music: { min: 0, max: 1, step: 0.05 },
  sounds: { min: 0, max: 1, step: 0.05 },
  resolution: { min: 0.5, max: 1, step: 0.05 },
  mouseSpeed: { min: 0.2, max: 3, step: 0.05 },
};

/** A number setting held inside its range and snapped to its step (rounded clean, no 0.30000000000000004). */
export function clampSetting(key: NumberSettingKey, value: number): number {
  const r = SETTING_RANGES[key];
  if (!Number.isFinite(value)) return DEFAULT_SETTINGS[key];
  const snapped = r.min + Math.round((value - r.min) / r.step) * r.step;
  return Math.round(Math.min(r.max, Math.max(r.min, snapped)) * 1000) / 1000;
}

/** The value a slider shows at `t` (0 = left end, 1 = right end of its track). */
export function settingAt(key: NumberSettingKey, t: number): number {
  const r = SETTING_RANGES[key];
  return clampSetting(key, r.min + Math.min(1, Math.max(0, t)) * (r.max - r.min));
}

/** Where a value sits along its slider (0..1). */
export function settingPosition(key: NumberSettingKey, value: number): number {
  const r = SETTING_RANGES[key];
  return (clampSetting(key, value) - r.min) / (r.max - r.min);
}

/** How a setting reads on screen. */
export function formatSetting(key: SettingKey, value: number | boolean): string {
  if (key === 'fullscreen' || key === 'showFps' || key === 'cyanotype') return value ? 'On' : 'Off';
  const v = value as number;
  if (key === 'mouseSpeed') return `${v.toFixed(2)}×`;
  return `${Math.round(v * 100)}%`;
}

/** Saved text to settings: anything missing, broken or out of range falls back to its default. */
export function parseSettings(text: string | null | undefined): Settings {
  const out: Settings = { ...DEFAULT_SETTINGS };
  if (!text) return out;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return out;
  }
  if (!raw || typeof raw !== 'object') return out;
  const r = raw as Record<string, unknown>;
  for (const key of Object.keys(SETTING_RANGES) as NumberSettingKey[]) {
    if (typeof r[key] === 'number') out[key] = clampSetting(key, r[key]);
  }
  if (typeof r.fullscreen === 'boolean') out.fullscreen = r.fullscreen;
  if (typeof r.showFps === 'boolean') out.showFps = r.showFps;
  if (typeof r.cyanotype === 'boolean') out.cyanotype = r.cyanotype;
  return out;
}

/** Where the settings are kept between visits. */
export const SETTINGS_KEY = 'flow.settings';

/** Somewhere to keep text (the browser's localStorage, or a stand-in in tests). */
export interface TextStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** The settings, kept in storage; listeners hear every change. */
export class SettingsStore {
  private current: Settings;
  private listeners: Array<(s: Readonly<Settings>, changed: SettingKey | null) => void> = [];

  constructor(private readonly storage: TextStorage | null = browserStorage()) {
    let text: string | null = null;
    try {
      text = storage?.getItem(SETTINGS_KEY) ?? null;
    } catch {
      // storage unavailable: defaults
    }
    this.current = parseSettings(text);
  }

  get values(): Readonly<Settings> {
    return this.current;
  }

  /** Change one setting (numbers are clamped and snapped), save, and tell the listeners if it changed. */
  set<K extends SettingKey>(key: K, value: Settings[K]): void {
    const next = key === 'fullscreen' || key === 'showFps' || key === 'cyanotype' ? Boolean(value) : clampSetting(key as NumberSettingKey, value as number);
    if (this.current[key] === next) return;
    this.current = { ...this.current, [key]: next };
    try {
      this.storage?.setItem(SETTINGS_KEY, JSON.stringify(this.current));
    } catch {
      // storage unavailable: the change lasts for this visit only
    }
    for (const l of this.listeners) l(this.current, key);
  }

  /** Call `listener` now (changed = null) and after every change. */
  watch(listener: (s: Readonly<Settings>, changed: SettingKey | null) => void): void {
    this.listeners.push(listener);
    listener(this.current, null);
  }
}

function browserStorage(): TextStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
