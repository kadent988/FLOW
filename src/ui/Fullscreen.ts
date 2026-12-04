/**
 * Fullscreen (owner 2026-12-04, log entry 105: "i want the game to auto full screen"). The desktop program
 * (FLOW.exe) opens fullscreen and the page asks it to leave or re-enter through the app:// protocol
 * (desktop/main.cjs). A browser only allows fullscreen after a user gesture, so it goes fullscreen on the
 * first click (and on any later click while the setting is on and the page is not fullscreen).
 */
import type { SettingsStore } from './Settings.js';

/** True inside FLOW.exe (or `npm run desktop`). */
export const isDesktop = (): boolean => window.location.protocol === 'app:';

export class Fullscreen {
  private wanted = true;

  constructor(private readonly settings: SettingsStore) {
    settings.watch((s, changed) => {
      if (changed !== null && changed !== 'fullscreen') return;
      this.wanted = s.fullscreen;
      this.apply(changed !== null);
    });
    if (!isDesktop()) {
      window.addEventListener('pointerdown', () => {
        if (this.wanted && !document.fullscreenElement) this.enterBrowser();
      }, { capture: true });
    } else {
      // F11 flips the setting (the desktop shell no longer handles it itself).
      window.addEventListener('keydown', (e) => {
        if (e.key !== 'F11') return;
        e.preventDefault();
        settings.set('fullscreen', !settings.values.fullscreen);
      });
    }
  }

  /** Close the desktop program (saving the run being logged first, see desktop/main.cjs). */
  quit(): void {
    if (isDesktop()) void fetch('/__window/quit', { method: 'POST' }).catch(() => undefined);
  }

  /** `byPlayer`: changed in the settings now (a click, so the browser allows entering fullscreen). */
  private apply(byPlayer: boolean): void {
    if (isDesktop()) {
      void fetch(`/__window/fullscreen?on=${this.wanted ? 1 : 0}`, { method: 'POST' }).catch(() => undefined);
      return;
    }
    if (!this.wanted && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else if (this.wanted && byPlayer && !document.fullscreenElement) this.enterBrowser();
  }

  private enterBrowser(): void {
    const el = document.documentElement;
    if (!el.requestFullscreen) return;
    el.requestFullscreen({ navigationUI: 'hide' })
      .then(() => {
        // Where the browser allows it (Chromium), keep Escape for the game's menu while fullscreen
        // (holding Escape still leaves fullscreen).
        const kb = (navigator as unknown as { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard;
        return kb?.lock?.(['Escape']);
      })
      .catch(() => undefined);
  }
}
