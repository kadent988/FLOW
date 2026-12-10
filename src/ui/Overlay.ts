/**
 * A full-screen page over the game (the plant room). While one is open, the game and its canvas menu leave
 * the mouse alone: they ignore its clicks and never capture the pointer (owner 2026-12-09: in the plant room
 * the mouse went away and nothing could be picked; the title menu underneath was taking the clicks).
 */
const MARK = 'data-flow-overlay';

/** Mark an element as such a page (or unmark it while it is hidden). */
export function markOverlay(el: HTMLElement, on: boolean): void {
  if (on) el.setAttribute(MARK, '');
  else el.removeAttribute(MARK);
}

/** Is a page open over the game? */
export function overlayOpen(): boolean {
  return document.querySelector(`[${MARK}]`) !== null;
}

/** Did this event happen on such a page? */
export function onOverlay(e: Event): boolean {
  const t = e.target;
  return t instanceof Element && t.closest(`[${MARK}]`) !== null;
}

/** The mouse cursor (owner, entry 118: a little white circle), drawn by the system so it never trails. */
export function circleCursor(r: number, fill: number): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="${r}" fill="#fff" fill-opacity="${fill}" stroke="#fff" stroke-width="1.6"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, default`;
}
/** The cursor, and the cursor over something that can be clicked. */
export const CURSOR = circleCursor(5, 0.15);
export const CURSOR_OVER = circleCursor(8, 0.35);
