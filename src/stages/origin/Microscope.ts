/**
 * ORIGIN's very first moment (owner, 2026-12-04, log entries 108–110): a rush down a microscope through
 * layer after layer, each hiding inside a small part of the one before, all seen through thick glass that
 * never comes into focus:
 *
 *   the slide → a cell → its nucleus → a thread of beads → DNA → molecules → an atom → its burning heart →
 *   a last swirl of light → one pale cell, black inside: two seconds of black, then pop! your white cell
 *   (the first sharp thing you see), and the opening begins.
 *
 * Timing is pure (testable). The pictures are GPU passes (MicroscopeShaders.ts) on a small canvas of
 * their own, prepared in the background from the title screen on, stretched over the screen. Without WebGL 2 only a fading light is shown. All numbers are proposals.
 */
import { GLASS, INNER, SCENES, SPECKS, TINTS, VERTEX } from './MicroscopeShaders.js';

export const MICROSCOPE = {
  /** Seconds of the zoom. */
  zoom: 6, // was 9, then 7 (3.5 in 0.58.1 was too fast); owner 2026-12-09: a little quicker, and the whole thing a little shorter
  /** Seconds of black after the zoom. The last cell fills the screen with black a moment before it ends: a second in all (was two). */
  black: 0.8, // was 1.6, then 1
  /** How far out of focus everything is (share of the screen's height), and how much that hunts in and out. */
  blur: 0.017,
  hunt: 0.35,
  /** The pictures are made at most this many pixels high (they are out of focus anyway). */
  maxHeight: 720,
};

const smooth = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};

/** How far in the whole zoom goes, in e-folds: through every layer, and on until the last cell's black fills a wide screen. */
const DEPTH = INNER.reduce((d, inner) => d + Math.log(1 / inner), 0) + Math.log(4);

export class Microscope {
  t = 0;
  /** True on the frame the cell pops in (the stage plays the pop), then the intro is over. */
  popped = false;
  private readonly gpu = MicroscopeGpu.shared();
  private wasDown = true;

  constructor(private readonly seed = 7) {}

  get done(): boolean {
    return this.t >= MICROSCOPE.zoom + MICROSCOPE.black;
  }

  /** How far the zoom has gone, 0..1. */
  get progress(): number {
    return Math.min(1, this.t / MICROSCOPE.zoom);
  }

  /** How bright it still is (1 until the last moments of the zoom, 0 from its end). */
  get light(): number {
    return 1 - smooth(0.95, 1, this.progress);
  }

  update(dt: number): void {
    // The pictures are still being prepared: hold the first moment rather than skip it.
    if (this.gpu?.preparing) return;
    const was = this.done;
    this.t += dt;
    this.popped = !was && this.done;
  }

  /** The mouse button: a fresh press hurries it (not the press that started the game, still held down). */
  button(down: boolean): void {
    if (down && !this.wasDown) this.hurry();
    this.wasDown = down;
  }

  /** Straight to the dark, just before the pop. */
  hurry(): void {
    this.t = Math.max(this.t, MICROSCOPE.zoom + MICROSCOPE.black * 0.6);
  }

  /** The zoom in e-folds at progress p: a moment on the slide, then a rush in lunges, one per layer. */
  zoomAt(p: number): number {
    const k = p < 0.16 ? (p * p) / 0.32 : p - 0.08;
    const even = k / 0.92;
    const lunge = (INNER.length * 2 * Math.PI) * even;
    return (even - (0.45 * Math.sin(lunge)) / (INNER.length * 2 * Math.PI)) * DEPTH;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    // The intro is printed in every look (owner 2026-12-08); around it and after it, black.
    const print = true; // owner 2026-12-08: the intro is printed in every look
    ctx.fillStyle = '#000'; // the intro ends in black (owner 2026-12-08)
    ctx.fillRect(0, 0, w, h);
    if (this.t >= MICROSCOPE.zoom) return;
    const p = this.progress;
    if (!this.gpu) {
      const r = Math.hypot(w, h) * (0.15 + p);
      const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, r);
      g.addColorStop(0, print ? `rgba(24, 58, 118, ${(0.7 * (1 - p)).toFixed(3)})` : `rgba(150, 215, 215, ${(0.7 * (1 - p)).toFixed(3)})`);
      g.addColorStop(1, print ? 'rgba(24, 58, 118, 0)' : 'rgba(10, 30, 60, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      return;
    }
    if (this.gpu.preparing) return;
    const zoom = this.zoomAt(p);
    const corner = Math.hypot(w, h) / 2 / h;
    // The outermost layer still seen: skip every one whose next layer already covers the screen.
    let first = 0;
    let size = Math.exp(zoom);
    while (first < INNER.length && size * INNER[first]! * 0.6 > corner) size *= INNER[first++]!;
    const second = size * (INNER[first] ?? 0);
    const sizes = [size, second, second * (INNER[first + 1] ?? 0)];
    const step = 0.01;
    const rate = (this.zoomAt(Math.min(1, p + step)) - this.zoomAt(Math.max(0, p - step))) / (2 * step * DEPTH);
    const image = this.gpu.draw(w, h, {
      time: this.t,
      seed: this.seed % 97,
      zoom,
      first,
      sizes,
      speed: Math.min(1.4, rate),
      light: this.light * smooth(0, 0.05, p),
      eye: 0.5 + 3 * smooth(0.06, 0.24, p),
      blur: MICROSCOPE.blur * (1 + MICROSCOPE.hunt * Math.sin(this.t * 2.1) + 1.6 * (1 - smooth(0, 0.1, p))),
    });
    ctx.imageSmoothingQuality = 'high';
    // Owner 2026-12-09: black and white, not every colour. It starts blue and the blue darkens into black.
    const k = smooth(0.1, 1, p);
    ctx.save();
    ctx.filter = 'grayscale(1)';
    ctx.drawImage(image, 0, 0, w, h);
    ctx.restore();
    const fade = 1 - 0.92 * k;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = `rgb(${Math.round(110 * fade)}, ${Math.round(170 * fade)}, ${Math.round(255 * fade)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

interface Frame {
  time: number;
  seed: number;
  zoom: number;
  first: number;
  sizes: number[];
  speed: number;
  light: number;
  eye: number;
  blur: number;
}

/**
 * Gets the intro ready while the title screen is up (owner 2026-12-09: choosing ORIGIN must go straight into the
 * intro, not hitch while shaders build): builds the shaders, then draws one throwaway frame of every layer at the
 * screen's size so the first real frame costs nothing.
 */
export function warmMicroscope(width: number, height: number): void {
  const gpu = MicroscopeGpu.shared();
  if (!gpu) return;
  const wait = setInterval(() => {
    if (gpu.preparing) return;
    clearInterval(wait);
    for (let first = 0; first < INNER.length; first++) {
      gpu.draw(width, height, { time: 0, seed: 0, zoom: 0, first, sizes: [1, 0.3, 0.1], speed: 0, light: 1, eye: 0.5, blur: MICROSCOPE.blur });
    }
  }, 60);
}

/** The passes, on a WebGL canvas of their own (one for the whole session). */
class MicroscopeGpu {
  private static one: MicroscopeGpu | null = null;
  private readonly scenes: WebGLProgram[];
  private readonly specks: WebGLProgram;
  private readonly glass: WebGLProgram;
  private readonly texture: WebGLTexture;
  private readonly target: WebGLFramebuffer;
  private readonly parallel: { COMPLETION_STATUS_KHR: number } | null;
  private readonly half: boolean;
  private ready = false;

  static shared(): MicroscopeGpu | null {
    if (typeof document === 'undefined') return null; // the tests
    if (!this.one || this.one.gl.isContextLost()) this.one = this.create();
    return this.one;
  }

  private static create(): MicroscopeGpu | null {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false, powerPreference: 'high-performance' });
    if (!gl) return null;
    try {
      return new MicroscopeGpu(canvas, gl);
    } catch (err) {
      console.warn('The microscope intro cannot be drawn:', err);
      return null;
    }
  }

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly gl: WebGL2RenderingContext,
  ) {
    this.half = !!gl.getExtension('EXT_color_buffer_float');
    this.parallel = gl.getExtension('KHR_parallel_shader_compile') as { COMPLETION_STATUS_KHR: number } | null;
    this.scenes = SCENES.map((text) => this.program(text));
    this.specks = this.program(SPECKS);
    this.glass = this.program(GLASS);
    this.texture = gl.createTexture()!;
    this.target = gl.createFramebuffer()!;
    gl.bindVertexArray(gl.createVertexArray());
  }

  private program(fragment: string): WebGLProgram {
    const gl = this.gl;
    const program = gl.createProgram()!;
    for (const [type, text] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, fragment]] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    return program;
  }

  /** Shaders are built in the background where the browser can; true until they are. */
  get preparing(): boolean {
    if (this.ready || this.gl.isContextLost()) return false;
    const { gl, parallel } = this;
    const programs = [...this.scenes, this.specks, this.glass];
    // Ask about every one: asking is also what moves each along.
    if (parallel && programs.filter((p) => !gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)).length > 0) return true;
    for (const p of programs) {
      if (gl.getProgramParameter(p, gl.LINK_STATUS)) continue;
      const why = (gl.getAttachedShaders(p) ?? []).map((s) => gl.getShaderInfoLog(s)).join('\n');
      console.error('Microscope shader:', gl.getProgramInfoLog(p), why);
    }
    this.ready = true;
    return false;
  }

  private resize(w: number, h: number): void {
    const { gl, canvas } = this;
    const k = Math.min(1, MICROSCOPE.maxHeight / h);
    const width = Math.max(1, Math.round(w * k));
    const height = Math.max(1, Math.round(h * k));
    if (canvas.width === width && canvas.height === height && gl.getParameter(gl.TEXTURE_BINDING_2D)) return;
    canvas.width = width;
    canvas.height = height;
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.half ? gl.RGBA16F : gl.RGBA8, width, height, 0, gl.RGBA, this.half ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.texture, 0);
  }

  draw(w: number, h: number, f: Frame): HTMLCanvasElement {
    const { gl, canvas } = this;
    this.resize(w, h);
    gl.viewport(0, 0, canvas.width, canvas.height);
    const pass = (program: WebGLProgram, values: Record<string, number | number[]>): void => {
      gl.useProgram(program);
      for (const [name, v] of Object.entries({ uRes: [canvas.width, canvas.height], uTime: f.time, uSpeed: f.speed, ...values })) {
        const at = gl.getUniformLocation(program, name);
        if (typeof v === 'number') gl.uniform1f(at, v);
        else if (v.length === 2) gl.uniform2fv(at, v);
        else gl.uniform3fv(at, v);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    // The layers from the outside in, then the specks over them.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    f.sizes.forEach((size, k) => {
      const program = this.scenes[f.first + k];
      if (program && size > 0.002) pass(program, { uSize: size, uFirst: k === 0 ? 1 : 0, uSeed: f.seed });
    });
    const last = this.scenes.length - 1;
    pass(this.specks, { uZoom: f.zoom, uTint: TINTS[Math.min(last, f.first + 1)]!, uSize: f.sizes[last - f.first] ?? 0 });
    gl.disable(gl.BLEND);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    pass(this.glass, { uLight: f.light, uEye: f.eye, uBlur: f.blur, uPrint: 1 });
    return canvas;
  }
}
