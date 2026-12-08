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
import type { Fx } from './FxBatch.js';
import { fxMesh, wakeMesh, type FxMesh } from './FxLayer.js';
import type { LiquidSettings } from './liquid/LiquidConfig.js';
import { LiquidLayer, type LiquidFrame } from './liquid/LiquidLayer.js';

/**
 * A 2D canvas shown as part of the picture. Copying a full-screen canvas to the GPU is slow, so it
 * notices whether anything was drawn on it, and an empty one is neither cleared, copied nor shown.
 */
class CanvasLayer {
  readonly sprite = new Sprite();
  private source: CanvasSource | null = null;
  private drawn = true;

  constructor(
    readonly canvas: HTMLCanvasElement,
    private readonly ctx: CanvasRenderingContext2D,
  ) {
    const c = ctx as unknown as Record<string, (...args: unknown[]) => unknown>;
    for (const name of ['fill', 'stroke', 'fillRect', 'strokeRect', 'drawImage', 'fillText', 'strokeText', 'putImageData']) {
      const plain = c[name]!;
      c[name] = (...args) => {
        this.drawn = true;
        return plain.apply(ctx, args);
      };
    }
  }

  /** Clear it if the last frame left anything, and start watching. */
  begin(): void {
    if (this.drawn) {
      this.ctx.save();
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      this.ctx.restore();
    }
    this.drawn = false;
  }

  upload(): void {
    this.sprite.visible = this.drawn;
    if (!this.drawn) return;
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
  /** The next tier's creatures (TierGhosts): a small canvas, stretched; the linear scaling is the blur. */
  private readonly ghostSprite = new Sprite();
  private ghostSource: CanvasSource | null = null;
  private readonly overLayer: CanvasLayer;
  private readonly scene = new Container();
  private readonly liquid: LiquidLayer;
  /**
   * The scene is drawn into this texture first, then shown: the liquid shaders read screen positions the
   * way a texture has them (drawn straight to the screen, their shading came out flipped upside down).
   */
  private readonly picture: RenderTexture;
  private readonly backdrop = new BackdropLayerView();
  /** Draws the stage's lists of small things (made again when a new stage brings its own). */
  private fx: { wakes: FxMesh; under: FxMesh; over: FxMesh; from: Fx } | null = null;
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
    const sourceCtx = source.getContext('2d');
    if (!sourceCtx) throw new Error('no 2D canvas');
    this.underLayer = new CanvasLayer(source, sourceCtx);
    this.overLayer = new CanvasLayer(overCanvas, ctx);
    this.liquid = new LiquidLayer(width, height);
    this.scene.addChild(this.backdrop.mesh, this.ghostSprite, this.underLayer.sprite, this.liquid.view, this.overLayer.sprite);
    // dynamic: the sprite showing it must follow when the automatic resolution or the window resizes it,
    // or the picture is shown enlarged from its top left corner (log entry 52's fix).
    this.picture = RenderTexture.create({ width, height, resolution: 1, dynamic: true, scaleMode: 'linear', antialias: false });
    this.finish = new Finish(this.picture, width, height);
  }

  /** Both canvases cleared for this frame; returns the see-through one, drawing in CSS pixels like the game's own. */
  beginOver(pixelRatio: number): CanvasRenderingContext2D {
    const c = this.over.canvas;
    if (c.width !== this.source.width || c.height !== this.source.height) {
      c.width = this.source.width;
      c.height = this.source.height;
    }
    this.underLayer.begin();
    this.overLayer.begin();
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
    // Exactly over the game's own canvas, also when the lab keeps room at the sides.
    const { left, width: wide } = this.source.style;
    if (this.canvas.style.left !== (left || '0px')) this.canvas.style.left = left || '0px';
    if (this.canvas.style.width !== (wide || '100%')) this.canvas.style.width = wide || '100%';
    if (this.renderer.width !== width || this.renderer.height !== height) {
      this.renderer.resize(width, height, 1);
      this.picture.resize(width, height, 1);
      this.liquid.resize(width, height);
      this.finish.resize(width, height);
    }
    this.underLayer.upload();
    this.liquid.view.visible = frame !== null;
    this.backdrop.mesh.visible = frame !== null;
    if (!frame) this.ghostSprite.visible = false;
    this.finish.prepare(frame !== null && frame.finish);
    if (frame) {
      this.backdrop.prepare(frame.backdrop, frame.view, frame.pixelRatio);
      this.showGhosts(frame.ghosts, width, height);
      this.overLayer.upload();
      this.liquid.prepare(this.renderer, frame, settings);
      const fx = this.fxLayers(frame.fx);
      for (const m of [fx.wakes, fx.under, fx.over]) m.prepare(frame.view);
    }
    this.again = () => {
      this.renderer.render({ container: this.scene, target: this.picture, clear: true });
      this.finish.render(this.renderer);
    };
    this.again();
  }

  /** The meshes that draw these lists, put in their places in the picture the first time. */
  private fxLayers(from: Fx): { wakes: FxMesh; under: FxMesh; over: FxMesh } {
    if (this.fx?.from === from) return this.fx;
    if (this.fx) for (const m of [this.fx.wakes, this.fx.under, this.fx.over]) m.destroy();
    const fx = { wakes: wakeMesh(from.wakes), under: fxMesh(from.under), over: fxMesh(from.over), from };
    this.scene.addChildAt(fx.wakes.mesh, this.scene.getChildIndex(this.underLayer.sprite));
    this.scene.addChildAt(fx.under.mesh, this.scene.getChildIndex(this.underLayer.sprite));
    this.scene.addChildAt(fx.over.mesh, this.scene.getChildIndex(this.overLayer.sprite));
    this.fx = fx;
    return fx;
  }

  private showGhosts(canvas: HTMLCanvasElement | null, width: number, height: number): void {
    this.ghostSprite.visible = canvas !== null;
    if (!canvas) return;
    const s = this.ghostSource;
    if (s && s.resource === canvas && s.pixelWidth === canvas.width && s.pixelHeight === canvas.height) s.update();
    else {
      const old = this.ghostSprite.texture;
      this.ghostSource = new CanvasSource({ resource: canvas, resolution: 1, autoDensity: false, scaleMode: 'linear' });
      this.ghostSprite.texture = new Texture({ source: this.ghostSource });
      if (old !== Texture.EMPTY) old.destroy(true);
    }
    this.ghostSprite.width = width;
    this.ghostSprite.height = height;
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
