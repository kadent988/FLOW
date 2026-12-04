/**
 * Puts ORIGIN on screen with PixiJS (WebGL). A frame is, from back to front:
 *   the background (GPU, Backdrop)  ->  the game's 2D canvas (food, threads)  ->  liquid cells (GPU)  ->
 *   a second, see-through 2D canvas (rings, drops, electrons, text)  ->  the finish (glow, contrast: Finish).
 * The game's own canvas stays in the page, invisible, so mouse input is unchanged. Without WebGL 2 the
 * game simply shows its 2D canvas with the painted cells.
 */
import { CanvasSource, Container, RenderTexture, Sprite, Texture, WebGLRenderer } from 'pixi.js';
import { BackdropLayerView } from './Backdrop.js';
import { Finish } from './Finish.js';
import type { LiquidSettings } from './liquid/LiquidConfig.js';
import { LiquidLayer, type LiquidFrame } from './liquid/LiquidLayer.js';

/** A 2D canvas shown as part of the picture, uploaded again every frame. */
class CanvasLayer {
  readonly sprite = new Sprite();
  private source: CanvasSource | null = null;

  constructor(readonly canvas: HTMLCanvasElement) {}

  upload(): void {
    if (this.source && this.source.pixelWidth === this.canvas.width && this.source.pixelHeight === this.canvas.height) {
      this.source.update();
      return;
    }
    // The canvas changed size (window, automatic resolution): a new texture, or Pixi would resize the canvas back.
    const old = this.sprite.texture;
    this.source = new CanvasSource({ resource: this.canvas, resolution: 1, autoDensity: false, scaleMode: 'nearest' });
    this.sprite.texture = new Texture({ source: this.source });
    if (old !== Texture.EMPTY) old.destroy(true);
  }
}

export class OriginView {
  readonly canvas: HTMLCanvasElement;
  /** Drawn over the cells; cleared by `beginOver`. */
  private readonly over: CanvasRenderingContext2D;
  private readonly underLayer: CanvasLayer;
  private readonly overLayer: CanvasLayer;
  private readonly scene = new Container();
  private readonly liquid: LiquidLayer;
  /**
   * The scene is drawn into this texture first, then shown: the liquid shaders read screen positions the
   * way a texture has them (drawn straight to the screen, their shading came out flipped upside down).
   */
  private readonly picture: RenderTexture;
  private readonly backdrop = new BackdropLayerView();
  private readonly finish: Finish;
  private active = false;
  /** Draws the last frame again (for `snapshot`). */
  private again: (() => void) | null = null;

  static async create(source: HTMLCanvasElement): Promise<OriginView | null> {
    const canvas = document.createElement('canvas');
    try {
      const renderer = new WebGLRenderer();
      await renderer.init({ canvas, width: source.width, height: source.height, resolution: 1, autoDensity: false, antialias: false, background: '#05070d', preferWebGLVersion: 2, powerPreference: 'high-performance' });
      const gl = renderer.gl;
      if (!(gl instanceof WebGL2RenderingContext) || !gl.getExtension('EXT_color_buffer_float')) throw new Error('WebGL 2 with float buffers is needed');
      return new OriginView(source, canvas, renderer);
    } catch (err) {
      console.warn('GPU drawing unavailable, using the painted 2D look:', err);
      return null;
    }
  }

  private constructor(
    private readonly source: HTMLCanvasElement,
    canvas: HTMLCanvasElement,
    readonly renderer: WebGLRenderer,
  ) {
    this.canvas = canvas;
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none;';
    source.after(canvas);
    const { width, height } = source;
    const overCanvas = document.createElement('canvas');
    const ctx = overCanvas.getContext('2d');
    if (!ctx) throw new Error('no 2D canvas');
    this.over = ctx;
    this.underLayer = new CanvasLayer(source);
    this.overLayer = new CanvasLayer(overCanvas);
    this.liquid = new LiquidLayer(width, height);
    this.scene.addChild(this.backdrop.mesh, this.underLayer.sprite, this.liquid.view, this.overLayer.sprite);
    // dynamic: the sprite showing it must follow when the automatic resolution or the window resizes it,
    // or the picture is shown enlarged from its top left corner (log entry 52's fix).
    this.picture = RenderTexture.create({ width, height, resolution: 1, dynamic: true, scaleMode: 'linear', antialias: false });
    this.finish = new Finish(this.picture, width, height);
  }

  /** The see-through canvas for this frame, cleared, drawing in CSS pixels like the game's own. */
  beginOver(pixelRatio: number): CanvasRenderingContext2D {
    const c = this.over.canvas;
    if (c.width !== this.source.width || c.height !== this.source.height) {
      c.width = this.source.width;
      c.height = this.source.height;
    }
    this.over.setTransform(1, 0, 0, 1, 0, 0);
    this.over.clearRect(0, 0, c.width, c.height);
    this.over.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    return this.over;
  }

  /** Show the GPU picture (true) or the plain 2D canvas (false). */
  setActive(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    this.canvas.style.display = on ? 'block' : 'none';
    this.source.style.opacity = on ? '0' : '1';
  }

  get isActive(): boolean {
    return this.active;
  }

  /** Draw a frame. `frame` null = only the 2D canvas (the painted look). */
  show(frame: LiquidFrame | null, settings: LiquidSettings): void {
    const { width, height } = this.source;
    if (this.renderer.width !== width || this.renderer.height !== height) {
      this.renderer.resize(width, height, 1);
      this.picture.resize(width, height, 1);
      this.liquid.resize(width, height);
      this.finish.resize(width, height);
    }
    this.underLayer.upload();
    this.overLayer.sprite.visible = this.liquid.view.visible = frame !== null;
    this.backdrop.mesh.visible = frame !== null;
    this.finish.prepare(frame !== null && frame.finish);
    if (frame) {
      this.backdrop.prepare(frame.backdrop, frame.view, frame.pixelRatio);
      this.overLayer.upload();
      this.liquid.prepare(this.renderer, frame, settings);
    }
    this.again = () => {
      this.renderer.render({ container: this.scene, target: this.picture, clear: true });
      this.finish.render(this.renderer);
    };
    this.again();
  }

  /** The picture on screen now, as a 2D canvas (for cross-fading between stages). */
  snapshot(): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = this.canvas.width;
    c.height = this.canvas.height;
    // Drawn again first: the browser may already have thrown the shown frame away.
    this.again?.();
    c.getContext('2d')?.drawImage(this.canvas, 0, 0);
    return c;
  }
}
