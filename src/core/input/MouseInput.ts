/**
 * Mouse tracking. Positions are in CSS pixels, which match the canvas coordinate space because
 * the canvas fills the window. The last known position is kept if the pointer leaves the window.
 *
 * Cursor lock (owner, 2026-12-02: "make it so that your cursor doesn't leave the window when
 * playing"): with `lockPointer` on, a click inside the game captures the mouse (the browser's pointer
 * lock). The cursor can then no longer leave the window: the game keeps its own pointer, moved by
 * the mouse and held inside the window's edges. Esc releases it (the browser shows how).
 */
export class MouseInput {
  x: number;
  y: number;
  /** True once the pointer has moved at least once. */
  hasMoved = false;
  /** Bitmask of buttons currently held (1 = left, 2 = right, 4 = middle). */
  buttons = 0;
  /** Capture the mouse on a click inside the game, so the cursor cannot leave the window. */
  lockPointer = false;
  /** Mouse speed setting (log entry 105): how far the game's pointer moves per mouse movement while captured. */
  sensitivity = 1;
  private clickHandlers: Array<(button: number) => void> = [];

  constructor(private canvas: HTMLCanvasElement) {
    this.x = window.innerWidth / 2;
    this.y = window.innerHeight / 2;

    window.addEventListener('pointermove', (e) => {
      if (this.locked) {
        // Locked: the mouse reports only how far it moved; keep the game's pointer inside the window.
        this.x = Math.min(window.innerWidth - 1, Math.max(0, this.x + e.movementX * this.sensitivity));
        this.y = Math.min(window.innerHeight - 1, Math.max(0, this.y + e.movementY * this.sensitivity));
      } else {
        this.x = e.clientX;
        this.y = e.clientY;
      }
      this.hasMoved = true;
    });
    window.addEventListener('pointerdown', (e) => {
      if (!this.locked) {
        this.x = e.clientX;
        this.y = e.clientY;
      }
      this.buttons = e.buttons;
    });
    canvas.addEventListener('pointerdown', () => {
      if (!this.lockPointer || this.locked || !canvas.requestPointerLock) return;
      try {
        const p = canvas.requestPointerLock() as unknown as Promise<void> | undefined;
        p?.catch?.(() => {}); // refused (for example straight after Esc): just play unlocked
      } catch {
        // not supported here
      }
    });
    window.addEventListener('pointerup', (e) => {
      this.buttons = e.buttons;
      for (const handler of this.clickHandlers) handler(e.button);
    });
    window.addEventListener('blur', () => {
      this.buttons = 0;
    });
    // Right-click will become a game button later, so suppress the browser menu on the canvas.
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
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
