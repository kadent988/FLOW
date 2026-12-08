/**
 * The chosen look (owner 2026-12-08), shared with the stages: 'normal', 'background' (a subtle cyanotype
 * print only in the background) or 'cyanotype' (the whole picture printed). main.ts sets it from Settings.
 */
export type Look = 'normal' | 'background' | 'cyanotype';

let look: Look = 'normal';

export function setLook(next: Look): void {
  look = next;
}

export function currentLook(): Look {
  return look;
}
