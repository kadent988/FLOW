/** Owns the canvas: keeps it sharp on high-DPI screens and exposes CSS-pixel dimensions. */
export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  /** Width in CSS pixels. */
  width = 0;
  /** Height in CSS pixels. */
  height = 0;
  private onResizeCallbacks: Array<(w: number, h: number) => void> = [];
  /** Device pixels per CSS pixel: always the screen's own (owner 2026-12-04: 100% resolution), at most 2 on very sharp screens. */
  pixelRatio = 1;
  /**
   * Resolution setting (log entry 105): the share of the screen's own resolution the game draws at,
   * 0.5..1 (lower is faster on a slow PC; the picture is stretched to fill the window).
   */
  private scale = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
    this.ctx = ctx;
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  get resolutionScale(): number {
    return this.scale;
  }

  set resolutionScale(s: number) {
    const next = Math.min(1, Math.max(0.25, s));
    if (next === this.scale) return;
    this.scale = next;
    this.resize();
  }

  private left = 0;
  private right = 0;

  /** Keep this much of the window free at the sides (the lab's panels); the game uses the rest. */
  setSides(left: number, right: number): void {
    if (left === this.left && right === this.right) return;
    this.left = left;
    this.right = right;
    this.resize();
  }

  onResize(callback: (w: number, h: number) => void): void {
    this.onResizeCallbacks.push(callback);
  }

  resize(): void {
    const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1)) * this.scale;
    this.pixelRatio = dpr;
    this.width = Math.max(1, window.innerWidth - this.left - this.right);
    this.height = Math.max(1, window.innerHeight);
    // index.html makes the canvas fill the window; with room kept at the sides it is placed between them.
    const free = this.left + this.right > 0;
    this.canvas.style.left = free ? `${this.left}px` : '';
    this.canvas.style.width = free ? `${this.width}px` : '';
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    // Draw in CSS pixels; the transform handles the device pixel ratio.
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const cb of this.onResizeCallbacks) cb(this.width, this.height);
  }
}
