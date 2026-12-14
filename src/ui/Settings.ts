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
  /**
   * The look (owner 2026-12-08): normal; the cyanotype print only in the background, subtly; or the whole
   * picture printed as a cyanotype, like the menu covers (ORIGIN and ALONE).
   */
  style: VisualStyle;
  /** Keybinds (owner 2026-12-11): the key that opens the pause menu (Escape always does too) and the music key, as KeyboardEvent.key in lower case, or a mouse button (mouseKey). */
  pauseKey: string;
  musicKey: string;
  /** The lab's pause key (frees the mouse for its panels). */
  labPauseKey: string;
}

export type KeySettingKey = 'pauseKey' | 'musicKey' | 'labPauseKey';
export const KEY_SETTINGS: readonly KeySettingKey[] = ['pauseKey', 'musicKey', 'labPauseKey'];
export const isKeySetting = (k: string): k is KeySettingKey => (KEY_SETTINGS as readonly string[]).includes(k);

/** A mouse button as a keybind (owner 2026-12-14); none for the left button, which plays the game. */
export const mouseKey = (button: number): string | null => (button >= 1 && button <= 4 ? `mouse${button}` : null);

/** The name a key shows on screen. */
export function keyName(key: string): string {
  const names: Record<string, string> = { escape: 'Esc', ' ': 'Space', arrowup: 'Up', arrowdown: 'Down', arrowleft: 'Left', arrowright: 'Right', mouse1: 'Middle click', mouse2: 'Right click', mouse3: 'Mouse 4', mouse4: 'Mouse 5' };
  return names[key] ?? (key.length === 1 ? key.toUpperCase() : key[0]!.toUpperCase() + key.slice(1));
}

/** Whether a key press is the bound key (no Ctrl, Alt or Meta held). */
export function isKey(e: { key: string; ctrlKey: boolean; altKey: boolean; metaKey: boolean }, bound: string): boolean {
  return !e.ctrlKey && !e.altKey && !e.metaKey && e.key.toLowerCase() === bound;
}

const validKey = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= 20;

export type VisualStyle = 'normal' | 'background' | 'cyanotype';
export const STYLE_OPTIONS: readonly VisualStyle[] = ['normal', 'background', 'cyanotype'];
export const STYLE_NAMES: Record<VisualStyle, string> = { normal: 'Normal', background: 'Background', cyanotype: 'Cyanotype' };

/** The next style along (a click on the row cycles through them). */
export function nextStyle(s: VisualStyle): VisualStyle {
  return STYLE_OPTIONS[(STYLE_OPTIONS.indexOf(s) + 1) % STYLE_OPTIONS.length]!;
}

export type SettingKey = keyof Settings;
export type BooleanSettingKey = 'fullscreen' | 'showFps';
export type NumberSettingKey = Exclude<SettingKey, BooleanSettingKey | 'style' | KeySettingKey>;

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  master: 1,
  music: 1,
  sounds: 1,
  resolution: 1,
  fullscreen: true,
  mouseSpeed: 1,
  showFps: false,
  style: 'background', // owner 2026-12-08: Background is the default look
  pauseKey: 'escape',
  musicKey: 'm',
  labPauseKey: '-',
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
export function formatSetting(key: SettingKey, value: number | boolean | string): string {
  if (key === 'style') return STYLE_NAMES[value as VisualStyle] ?? STYLE_NAMES.normal;
  if (isKeySetting(key)) return keyName(value as string);
  if (key === 'fullscreen' || key === 'showFps') return value ? 'On' : 'Off';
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
  for (const k of KEY_SETTINGS) if (validKey(r[k])) out[k] = (r[k] as string).toLowerCase();
  if (typeof r.style === 'string' && (STYLE_OPTIONS as readonly string[]).includes(r.style)) out.style = r.style as VisualStyle;
  else if (r.cyanotype === true) out.style = 'cyanotype'; // saved by 0.44.0's on/off switch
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
    const next = isKeySetting(key) ? (validKey(value) ? value.toLowerCase() : DEFAULT_SETTINGS[key]) : key === 'style' ? ((STYLE_OPTIONS as readonly unknown[]).includes(value) ? value : 'normal') : key === 'fullscreen' || key === 'showFps' ? Boolean(value) : clampSetting(key as NumberSettingKey, value as number);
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
