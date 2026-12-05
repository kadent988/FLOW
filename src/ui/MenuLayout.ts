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

/**
 * A heading, then rows; `sliders` of them (the first ones) have a track on their right half. With a
 * region (x0, rw) the rows sit in that part of the screen (the side menu's content area, entry 118).
 */
export function settingsLayout(count: number, sliders: number, w: number, h: number, x0 = 0, rw = w): SettingsLayout {
  const k = unitsPer(w, h);
  const gap = 64 * k;
  const width = Math.min(rw - 60 * k, 700 * k);
  const listH = count * gap;
  const headingY = Math.max(90 * k, h / 2 - listH / 2 - 70 * k);
  const top = headingY + 60 * k;
  const left = x0 + rw / 2 - width / 2;
  const rows: Box[] = [];
  const tracks: Box[] = [];
  for (let i = 0; i < count; i++) {
    const row = { x: left, y: top + i * gap, w: width, h: gap };
    rows.push(row);
    if (i < sliders) tracks.push({ x: left + width * 0.44, y: row.y + gap / 2, w: width * 0.4, h: 0 });
  }
  return { k, headingY, rows, tracks };
}

/**
 * The title screen (owner 2026-12-05, entry 118): six equal columns, one per stage, left to right; the
 * settings gear in the bottom-left corner, a quit mark beside it, FLOW across the top.
 */
export function titleLayout(w: number, h: number): { k: number; columns: Box[]; gear: Box; quit: Box; titleY: number } {
  const k = unitsPer(w, h);
  const columns: Box[] = [];
  for (let i = 0; i < 6; i++) columns.push({ x: (w * i) / 6, y: 0, w: w / 6, h });
  const s = 44 * k;
  return { k, columns, gear: { x: 22 * k, y: h - 22 * k - s, w: s, h: s }, quit: { x: 22 * k + s + 8 * k, y: h - 22 * k - s, w: s, h: s }, titleY: 70 * k };
}

/**
 * The pause menu at the side (owner 2026-12-05, entry 118): a column at the left edge holding the items;
 * the rest of the screen (content) shows the paused game, or the settings or the lineage.
 */
export function sideLayout(count: number, w: number, h: number): { k: number; panel: Box; rows: Box[]; content: Box; titleY: number } {
  const k = unitsPer(w, h);
  const pw = Math.min(w * 0.4, Math.max(250 * k, w * 0.22));
  const gap = 54 * k;
  const top = Math.max(150 * k, h / 2 - (count * gap) / 2);
  const rows: Box[] = [];
  for (let i = 0; i < count; i++) rows.push({ x: 0, y: top + i * gap, w: pw, h: gap });
  return { k, panel: { x: 0, y: 0, w: pw, h }, rows, content: { x: pw, y: 0, w: w - pw, h }, titleY: top - 70 * k };
}

/** The lineage page in a region: the list of generations on its left, the chosen one's genes on its right. */
export function lineageLayout(count: number, w: number, h: number, region: Box): { k: number; headingY: number; rows: Box[]; detail: Box } {
  const k = unitsPer(w, h);
  const pad = 40 * k;
  const listW = Math.min(300 * k, region.w * 0.38);
  const headingY = 90 * k;
  const top = headingY + 90 * k;
  const gap = 46 * k;
  const fit = Math.max(1, Math.floor((h - top - 50 * k) / gap));
  const rows: Box[] = [];
  for (let i = 0; i < Math.min(count, fit); i++) rows.push({ x: region.x + pad, y: top + i * gap, w: listW, h: gap });
  const dx = region.x + pad + listW + pad;
  return { k, headingY, rows, detail: { x: dx, y: top, w: Math.max(100 * k, region.x + region.w - dx - pad), h: h - top - 40 * k } };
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
