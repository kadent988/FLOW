/**
 * Mouse tracking. Positions are in CSS pixels of the canvas (it fills the window, except in the lab, where
 * the panels have their own space beside it). The last known position is kept if the pointer leaves the window.
 *
 * Cursor lock (owner, 2026-12-02: "make it so that your cursor doesn't leave the window when
 * playing"): with `lockPointer` on, a click inside the game captures the mouse (the browser's pointer
 * lock). The cursor can then no longer leave the window: the game keeps its own pointer, moved by
 * the mouse and held inside the window's edges. Esc releases it (the browser shows how).
 *
 * Leash (log entry 111): a stage may keep the captured pointer within reach of the player (`leash`). It can
 * then never wander off to a far edge of the screen, so turning round answers at once.
 *
 * takeDelta (log entry 112): the captured mouse's bare movement, for the movement that has no pointer on screen.
 */
import { onOverlay } from '../../ui/Overlay.js';
export class MouseInput {
  x: number;
  y: number;
  /** True once the pointer has moved at least once. */
  hasMoved = false;
  /** Bitmask of buttons currently held (1 = left, 2 = right, 4 = middle). */
  buttons = 0;
  /** Capture the mouse on a click inside the game, so the cursor cannot leave the window. */
  lockPointer = false;
  /** Mouse sensitivity setting (log entry 105): how far the game's pointer moves per mouse movement while captured. */
  sensitivity = 1;
  private clickHandlers: Array<(button: number) => void> = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.x = window.innerWidth / 2;
    this.y = window.innerHeight / 2;
    this.cursorX = this.x;
    this.cursorY = this.y;

    window.addEventListener('pointermove', (e) => {
      if (this.locked) {
        // Locked: the mouse reports only how far it moved; keep the game's pointer inside the window.
        const dx = e.movementX * this.sensitivity;
        const dy = e.movementY * this.sensitivity;
        this.x += dx;
        this.y += dy;
        this.deltaX += dx;
        this.deltaY += dy;
        if (this.leashed) this.pullIn();
        else this.keepInside();
      } else {
        this.place(e);
      }
      this.hasMoved = true;
    });
    window.addEventListener('pointerdown', (e) => {
      if (!this.locked) this.place(e);
      this.buttons = e.buttons;
    });
    canvas.addEventListener('pointerdown', () => this.capture());
    document.addEventListener('pointerlockchange', () => {
      this.leashed = null;
      this.deltaX = this.deltaY = 0;
      if (this.locked) this.keepInside();
      else {
        // The real cursor comes back where it was captured.
        this.x = this.cursorX;
        this.y = this.cursorY;
      }
    });
    window.addEventListener('pointerup', (e) => {
      this.buttons = e.buttons;
      if (onOverlay(e)) return;
      for (const handler of this.clickHandlers) handler(e.button);
    });
    window.addEventListener('blur', () => {
      this.buttons = 0;
    });
    // Right-click will become a game button later, so suppress the browser menu on the canvas.
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  private deltaX = 0;
  private deltaY = 0;
  private cursorX = 0;
  private cursorY = 0;

  /** Follow a pointer event the menu caught before this saw it (entry 118); ignored while captured. */
  follow(e: PointerEvent): void {
    if (!this.locked) this.place(e);
  }

  private place(e: PointerEvent): void {
    this.x = this.cursorX = e.clientX - (this.canvas.offsetLeft || 0);
    this.y = this.cursorY = e.clientY - (this.canvas.offsetTop || 0);
  }

  /** How far the captured mouse moved since the last call (sensitivity counted), in pixels. */
  takeDelta(): [number, number] {
    const out: [number, number] = [this.deltaX, this.deltaY];
    this.deltaX = this.deltaY = 0;
    return out;
  }

  private leashed: { x: number; y: number; reach: number } | null = null;

  /**
   * Capture the mouse if the game wants it (call it from a click or key press). Straight after Esc the
   * browser refuses for a moment: then `again` tries once more, if still wanted.
   */
  capture(again: (() => boolean) | null = null): void {
    if (!this.lockPointer || this.locked || !this.canvas.requestPointerLock) return;
    const refused = (): void => {
      if (again) setTimeout(() => again() && this.capture(), 1400);
      // Otherwise just play unlocked; the next click captures it.
    };
    try {
      const p = this.canvas.requestPointerLock() as unknown as Promise<void> | undefined;
      p?.catch?.(refused);
    } catch {
      // not supported here
    }
  }

  /** While captured: keep the pointer within `reach` of (x, y) on screen (it may then leave the window's edges). */
  leash(x: number, y: number, reach: number): void {
    if (!this.locked) return;
    this.leashed = { x, y, reach };
    this.pullIn();
  }

  /** Let the pointer roam the whole screen again. */
  unleash(): void {
    if (!this.leashed) return;
    this.leashed = null;
    this.keepInside();
  }

  private pullIn(): void {
    const l = this.leashed;
    if (!l) return;
    const dx = this.x - l.x;
    const dy = this.y - l.y;
    const d = Math.hypot(dx, dy);
    if (d <= l.reach) return;
    this.x = l.x + (dx / d) * l.reach;
    this.y = l.y + (dy / d) * l.reach;
  }

  private keepInside(): void {
    this.x = Math.min((this.canvas.clientWidth || window.innerWidth) - 1, Math.max(0, this.x));
    this.y = Math.min((this.canvas.clientHeight || window.innerHeight) - 1, Math.max(0, this.y));
  }

  /** True while the mouse is captured by the game. */
  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  isDown(button: 0 | 1 | 2): boolean {
    return (this.buttons & (1 << button)) !== 0;
  }

  /** Called on every button release with the button number (0 = left). Returns a function that removes the handler. */
  onClick(handler: (button: number) => void): () => void {
    this.clickHandlers.push(handler);
    return () => {
      this.clickHandlers = this.clickHandlers.filter((h) => h !== handler);
    };
  }
}
