/**
 * Mouse buttons as keybinds (owner 2026-12-14). A bound button is passed on as a key press named `mouse1`
 * (middle), `mouse2` (right), `mouse3` or `mouse4` (the side buttons), so everything that listens for a key
 * hears it. The left button plays the game and is never a keybind. Make this before the other listeners:
 * a bound button then does nothing else.
 */
import { KEY_SETTINGS, mouseKey, type SettingsStore } from './Settings.js';
import { overlayOpen } from './Overlay.js';

export function mouseKeys(settings: SettingsStore, binding: () => boolean): void {
  const taken = (e: MouseEvent): string | null => {
    const key = mouseKey(e.button);
    // A page over the game (the plant room) has its own clicks.
    if (!key || overlayOpen()) return null;
    return binding() || KEY_SETTINGS.some((k) => settings.values[k] === key) ? key : null;
  };
  window.addEventListener('pointerdown', (e) => {
    if (taken(e)) e.stopImmediatePropagation();
  }, { capture: true });
  // mousedown, not pointerdown: it also comes while another button is held.
  window.addEventListener('mousedown', (e) => {
    const key = taken(e);
    if (!key) return;
    e.preventDefault(); // no autoscroll
    e.stopImmediatePropagation();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey }));
  }, { capture: true });
  // The side buttons never turn the page back.
  window.addEventListener('mouseup', (e) => {
    if (e.button > 2) e.preventDefault();
  }, { capture: true });
}
