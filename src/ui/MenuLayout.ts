/**
 * Where the menu's pieces sit on screen (log entry 105), pure so it can be tested. Sizes follow the game's
 * convention: one unit is 1/1000 of the shorter screen side.
 */

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface MainLayout {
  /** Pixels per unit. */
  k: number;
  /** Centre of the title. */
  titleX: number;
  titleY: number;
  /** One band per item, centred on the screen. */
  rows: Box[];
}

export interface SettingsLayout {
  k: number;
  headingY: number;
  /** One band per row (the label sits at its left, the control at its right). */
  rows: Box[];
  /** The slider track inside each row (same order as rows; the last rows may have none). */
  tracks: Box[];
}

export const unitsPer = (w: number, h: number): number => Math.max(0.35, Math.min(w, h) / 1000);

/** The title above, then the items in a column under it. */
export function mainLayout(count: number, w: number, h: number): MainLayout {
  const k = unitsPer(w, h);
  const gap = 66 * k;
  const listH = count * gap;
  const titleY = Math.max(h * 0.28, h / 2 - listH / 2 - 120 * k);
  const top = titleY + 150 * k;
  const rows: Box[] = [];
  for (let i = 0; i < count; i++) rows.push({ x: w / 2 - 170 * k, y: top + i * gap, w: 340 * k, h: gap });
  return { k, titleX: w / 2, titleY, rows };
}

/**
 * The pause pop-up (owner 2026-12-04, entry 107): a small panel in the middle of the paused game, a
 * heading at its top and the items under it.
 */
export function pauseLayout(count: number, w: number, h: number): MainLayout & { panel: Box } {
  const k = unitsPer(w, h);
  const gap = 56 * k;
  const width = 380 * k;
  const height = 96 * k + count * gap + 28 * k;
  const panel = { x: w / 2 - width / 2, y: h / 2 - height / 2, w: width, h: height };
  const titleY = panel.y + 52 * k;
  const rows: Box[] = [];
  for (let i = 0; i < count; i++) rows.push({ x: panel.x + 20 * k, y: panel.y + 96 * k + i * gap, w: width - 40 * k, h: gap });
  return { k, titleX: w / 2, titleY, rows, panel };
}

/** A heading, then rows; `sliders` of them (the first ones) have a track on their right half. */
export function settingsLayout(count: number, sliders: number, w: number, h: number): SettingsLayout {
  const k = unitsPer(w, h);
  const gap = 64 * k;
  const width = Math.min(w - 60 * k, 700 * k);
  const listH = count * gap;
  const headingY = Math.max(90 * k, h / 2 - listH / 2 - 70 * k);
  const top = headingY + 60 * k;
  const left = w / 2 - width / 2;
  const rows: Box[] = [];
  const tracks: Box[] = [];
  for (let i = 0; i < count; i++) {
    const row = { x: left, y: top + i * gap, w: width, h: gap };
    rows.push(row);
    if (i < sliders) tracks.push({ x: left + width * 0.44, y: row.y + gap / 2, w: width * 0.4, h: 0 });
  }
  return { k, headingY, rows, tracks };
}

/** Which box holds the point (-1: none). */
export function boxAt(boxes: readonly Box[], x: number, y: number): number {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i]!;
    if (x >= b.x && x <= b.x + b.w && y >= b.y && y < b.y + b.h) return i;
  }
  return -1;
}

/** How far along a track a point is (0..1). */
export function alongTrack(track: Box, x: number): number {
  return track.w <= 0 ? 0 : Math.min(1, Math.max(0, (x - track.x) / track.w));
}
