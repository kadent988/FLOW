/** Owns the canvas: keeps it sharp on high-DPI screens and exposes CSS-pixel dimensions. */
export class Renderer {
  readonly ctx: CanvasRenderingContext2D;
  /** Width in CSS pixels. */
  width = 0;
  /** Height in CSS pixels. */
  height = 0;
  private onResizeCallbacks: Array<(w: number, h: number) => void> = [];
  /** Resolution multiplier (1 = full sharpness). Lowered automatically when the frame rate drops. */
  private scale = 1;
  /** Device pixels per CSS pixel actually used for the canvas. */
  pixelRatio = 1;

  constructor(readonly canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is not available in this browser.');
    this.ctx = ctx;
    window.addEventListener('resize', () => this.resize());
    this.resize();
  }

  onResize(callback: (w: number, h: number) => void): void {
    this.onResizeCallbacks.push(callback);
  }

  /** Device pixels per CSS pixel for a screen and a resolution scale (very sharp screens are capped at 2). */
  static ratioFor(devicePixelRatio: number, scale: number): number {
    return Math.max(0.5, Math.min(2, Math.max(1, devicePixelRatio)) * scale);
  }

  get resolutionScale(): number {
    return this.scale;
  }

  /** Change the resolution scale; the canvas keeps its size on screen. */
  setResolutionScale(scale: number): void {
    if (Math.abs(scale - this.scale) < 1e-3) return;
    this.scale = scale;
    const dpr = Renderer.ratioFor(window.devicePixelRatio || 1, scale);
    this.pixelRatio = dpr;
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  resize(): void {
    const dpr = Renderer.ratioFor(window.devicePixelRatio || 1, this.scale);
    this.pixelRatio = dpr;
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.canvas.width = Math.round(this.width * dpr);
    this.canvas.height = Math.round(this.height * dpr);
    // Draw in CSS pixels; the transform handles the device pixel ratio.
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const cb of this.onResizeCallbacks) cb(this.width, this.height);
  }
}
