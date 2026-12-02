/**
 * Mouse tracking. Positions are in CSS pixels, which match the canvas coordinate space because
 * the canvas fills the window. The last known position is kept if the pointer leaves the window.
 */
export class MouseInput {
  x: number;
  y: number;
  /** True once the pointer has moved at least once. */
  hasMoved = false;
  /** Bitmask of buttons currently held (1 = left, 2 = right, 4 = middle). */
  buttons = 0;
  private clickHandlers: Array<(button: number) => void> = [];

  constructor(canvas: HTMLCanvasElement) {
    this.x = window.innerWidth / 2;
    this.y = window.innerHeight / 2;

    window.addEventListener('pointermove', (e) => {
      this.x = e.clientX;
      this.y = e.clientY;
      this.hasMoved = true;
    });
    window.addEventListener('pointerdown', (e) => {
      this.x = e.clientX;
      this.y = e.clientY;
      this.buttons = e.buttons;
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
