/**
 * Post-processing on the GPU (visual spike, log entry 51). The game still draws with Canvas 2D,
 * unchanged; every frame that finished picture is uploaded to WebGL and run through shaders:
 * water wobble, lens colour fringe, bloom, ink/wet edges, colour grade, paper texture, eyepiece
 * vignette and grain. The 2D canvas stays in the page (invisible) so mouse input is unchanged.
 *
 * No dependency: plain WebGL 1. The shaders are ordinary GLSL, so they can move into PixiJS filters
 * later (step 2) without being rewritten.
 */
import { PAPER_FILE, type LookParams } from './LookConfig.js';

const VERT = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

/** Downsample (4 taps) and keep only bright parts, for bloom. */
const BRIGHT = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
void main() {
  vec3 c = texture2D(uTex, vUv + uTexel * vec2(-1.0, -1.0)).rgb
         + texture2D(uTex, vUv + uTexel * vec2( 1.0, -1.0)).rgb
         + texture2D(uTex, vUv + uTexel * vec2(-1.0,  1.0)).rgb
         + texture2D(uTex, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + 0.3, l), 1.0);
}`;

/** One direction of a 9-tap Gaussian blur. */
const BLUR = `
precision mediump float;
varying vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uStep;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb * 0.2270270270;
  c += texture2D(uTex, vUv + uStep * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(uTex, vUv - uStep * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(uTex, vUv + uStep * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(uTex, vUv - uStep * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const FINAL = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uPaperTex;
uniform float uPivot;
uniform vec2 uRes;
uniform float uTime, uBoil, uPx;
uniform float uRefract, uRefractScale, uChroma, uBloomAmt, uInk, uPaper, uPaperScale, uGrain;
uniform float uVig, uVigRadius, uVigSoft;
uniform float uGrade, uGamma, uSat, uContrast, uSplit;
uniform vec3 uLift, uGain, uShadowTint, uHighTint;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int k = 0; k < 5; k++) {
    v += a * vnoise(p);
    p = p * 2.03 + 17.1;
    a *= 0.5;
  }
  return v;
}
float fbm3(vec2 p) {
  return 0.5 * vnoise(p) + 0.25 * vnoise(p * 2.03 + 17.1) + 0.125 * vnoise(p * 4.1 + 31.7);
}
float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }

void main() {
  // Pixel position in CSS pixels (so sizes look the same on sharp screens).
  vec2 px = vUv * uRes / uPx;
  vec2 css = uRes / uPx;

  // Water wobble: the whole picture drifts slightly, like looking through water.
  vec2 q = px / css.y * uRefractScale;
  vec2 off = (vec2(fbm3(q + vec2(uTime * 0.07, uTime * 0.05)), fbm3(q + vec2(5.2 - uTime * 0.06, 1.3 + uTime * 0.04))) - 0.4375) * 1.14;
  vec2 uv = vUv + off * 2.0 * uRefract / css;

  // Lens colour fringe, stronger toward the rim.
  vec2 d = uv - 0.5;
  vec2 ca = d * uChroma * dot(d, d) * 4.0;
  vec3 col = vec3(texture2D(uScene, uv + ca).r, texture2D(uScene, uv).g, texture2D(uScene, uv - ca).b);

  // Ink / wet edges: pigment pools darker and richer where shapes meet (fine grain is ignored).
  vec2 e = 2.5 * uPx / uRes;
  float gx = luma(texture2D(uScene, uv + vec2(e.x, 0.0)).rgb) - luma(texture2D(uScene, uv - vec2(e.x, 0.0)).rgb);
  float gy = luma(texture2D(uScene, uv + vec2(0.0, e.y)).rgb) - luma(texture2D(uScene, uv - vec2(0.0, e.y)).rgb);
  float edge = smoothstep(0.05, 0.22, length(vec2(gx, gy)));
  vec3 pooled = mix(vec3(luma(col)), col, 1.3) * 0.72;
  col = mix(col, max(pooled, 0.0), edge * uInk);

  // Bloom.
  col += texture2D(uBloom, uv).rgb * uBloomAmt;

  // Colour grade (mixed in by uGrade).
  vec3 g = max(col, 0.0);
  g = g * uGain + uLift * (1.0 - g);
  g = pow(max(g, 0.0), vec3(1.0 / uGamma));
  float l = luma(g);
  g = mix(vec3(l), g, uSat);
  g = (g - uPivot) * uContrast + uPivot;
  float hi = smoothstep(0.25, 0.85, l);
  g = mix(g * mix(vec3(1.0), uShadowTint, uSplit), g * mix(vec3(1.0), uHighTint, uSplit), hi);
  col = mix(col, g, uGrade);

  // Paper: tooth and fibres, shifting a few times a second like a hand-drawn boil.
  vec2 pp = px / (256.0 * uPaperScale) + vec2(uBoil * 0.137, uBoil * 0.071);
  float paper = texture2D(uPaperTex, pp).r - 0.5;
  col *= 1.0 + paper * uPaper;
  col += (1.0 - col) * max(0.0, paper) * uPaper * 0.2;

  // Eyepiece vignette.
  vec2 vd = (vUv - 0.5) * vec2(css.x / css.y, 1.0);
  float v = smoothstep(uVigRadius, uVigRadius - uVigSoft, length(vd) * 1.6);
  col *= mix(1.0 - uVig, 1.0, v);

  // Fine grain.
  col += (hash(px + fract(uTime * 7.3) * 311.0) - 0.5) * uGrain;

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

interface Target {
  fb: WebGLFramebuffer;
  tex: WebGLTexture;
  w: number;
  h: number;
}

export class PostFX {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private scene: WebGLTexture;
  private quad: WebGLBuffer;
  private bright: WebGLProgram;
  private blur: WebGLProgram;
  private final: WebGLProgram;
  private targets: Target[] = [];
  private uniforms = new Map<WebGLProgram, Map<string, WebGLUniformLocation | null>>();
  private active = false;
  private paperTex: WebGLTexture;
  /** True once a real paper scan from assets/textures/paper.png is in use. */
  paperFromFile = false;
  /** Time spent uploading and drawing the last frame, in ms (only measured when asked). */
  lastMs = 0;
  measure = false;

  /** Returns null when WebGL is not available (the game then simply shows the old look). */
  static create(source: HTMLCanvasElement): PostFX | null {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: false });
    if (!gl) return null;
    try {
      return new PostFX(source, canvas, gl);
    } catch (err) {
      console.warn('PostFX unavailable:', err);
      return null;
    }
  }

  private constructor(
    private source: HTMLCanvasElement,
    canvas: HTMLCanvasElement,
    gl: WebGLRenderingContext,
  ) {
    this.canvas = canvas;
    this.gl = gl;
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:none;pointer-events:none;';
    source.after(canvas);
    this.bright = this.program(BRIGHT);
    this.blur = this.program(BLUR);
    this.final = this.program(FINAL);
    const quad = gl.createBuffer();
    if (!quad) throw new Error('no buffer');
    this.quad = quad;
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.scene = this.texture();
    this.paperTex = this.makePaper();
  }

  /**
   * The paper: a tiling 512x512 texture made once (tooth + fibres). A real scanned paper can replace
   * it later: set PAPER_FILE in LookConfig.ts to its path (512x512, greyscale)
   * and it is used instead.
   */
  private makePaper(): WebGLTexture {
    const gl = this.gl;
    const N = 512;
    const data = new Uint8Array(N * N * 4);
    const rnd = (x: number, y: number, s: number): number => {
      let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2147483647)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    // Tiling value noise with `cells` cells across.
    const noise = (x: number, y: number, cells: number, s: number): number => {
      const fx = (x / N) * cells;
      const fy = (y / N) * cells;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const tx = fx - ix;
      const ty = fy - iy;
      const ux = tx * tx * (3 - 2 * tx);
      const uy = ty * ty * (3 - 2 * ty);
      const w = (a: number): number => ((a % cells) + cells) % cells;
      const a = rnd(w(ix), w(iy), s);
      const b = rnd(w(ix + 1), w(iy), s);
      const c = rnd(w(ix), w(iy + 1), s);
      const d = rnd(w(ix + 1), w(iy + 1), s);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const tooth = 0.5 * noise(x, y, 16, 1) + 0.3 * noise(x, y, 48, 2) + 0.2 * noise(x, y, 128, 3);
        // Fibres: long in one direction, thin in the other.
        const fibre = noise(x, y * 0.12 + x * 0.02, 96, 4);
        const v = 0.5 + (tooth - 0.5) * 0.95 + (fibre - 0.5) * 0.18;
        const i = (y * N + x) * 4;
        data[i] = data[i + 1] = data[i + 2] = Math.max(0, Math.min(255, Math.round(v * 255)));
        data[i + 3] = 255;
      }
    }
    const tex = this.texture();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    if (!PAPER_FILE) return tex;
    const img = new Image();
    img.onload = () => {
      if (img.width !== 512 || img.height !== 512) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      this.paperFromFile = true;
    };
    img.src = PAPER_FILE;
    return tex;
  }

  /** Show the processed picture (true) or the plain 2D canvas (false). */
  setActive(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    this.canvas.style.display = on ? 'block' : 'none';
    this.source.style.opacity = on ? '0' : '1';
  }

  get isActive(): boolean {
    return this.active;
  }

  /** Process the current contents of the 2D canvas. `pixelRatio` = device pixels per CSS pixel. */
  render(time: number, p: LookParams, boilFps: number, pixelRatio: number): void {
    const gl = this.gl;
    const t0 = this.measure ? performance.now() : 0;
    const W = this.source.width;
    const H = this.source.height;
    if (this.canvas.width !== W || this.canvas.height !== H) {
      this.canvas.width = W;
      this.canvas.height = H;
    }
    this.ensureTargets(W, H);
    // Upload the finished 2D frame.
    gl.bindTexture(gl.TEXTURE_2D, this.scene);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.source);

    const [a, b] = this.targets as [Target, Target];
    // Bloom: bright parts at a quarter size, blurred twice in each direction.
    if (p.bloom > 0) {
      this.pass(this.bright, a, this.scene, (u) => {
        gl.uniform2f(u('uTexel'), 1 / W, 1 / H);
        gl.uniform1f(u('uThreshold'), p.threshold);
      });
      for (const radius of [1, 2]) {
        this.pass(this.blur, b, a.tex, (u) => gl.uniform2f(u('uStep'), radius / a.w, 0));
        this.pass(this.blur, a, b.tex, (u) => gl.uniform2f(u('uStep'), 0, radius / a.h));
      }
    }
    // Final picture to the screen.
    this.pass(this.final, null, this.scene, (u) => {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, a.tex);
      gl.uniform1i(u('uBloom'), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.paperTex);
      gl.uniform1i(u('uPaperTex'), 2);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform1f(u('uPivot'), p.pivot);
      gl.uniform2f(u('uRes'), W, H);
      gl.uniform1f(u('uPx'), pixelRatio);
      gl.uniform1f(u('uTime'), time);
      gl.uniform1f(u('uBoil'), boilFps > 0 ? Math.floor(time * boilFps) % 64 : 0);
      gl.uniform1f(u('uRefract'), p.refract);
      gl.uniform1f(u('uRefractScale'), p.refractScale);
      gl.uniform1f(u('uChroma'), p.chroma);
      gl.uniform1f(u('uBloomAmt'), p.bloom);
      gl.uniform1f(u('uInk'), p.ink);
      gl.uniform1f(u('uPaper'), p.paper);
      gl.uniform1f(u('uPaperScale'), p.paperScale);
      gl.uniform1f(u('uGrain'), p.grain);
      gl.uniform1f(u('uVig'), p.vignette);
      gl.uniform1f(u('uVigRadius'), p.vigRadius);
      gl.uniform1f(u('uVigSoft'), p.vigSoft);
      gl.uniform1f(u('uGrade'), p.grade);
      gl.uniform1f(u('uGamma'), p.gamma);
      gl.uniform1f(u('uSat'), p.saturation);
      gl.uniform1f(u('uContrast'), p.contrast);
      gl.uniform1f(u('uSplit'), p.split);
      gl.uniform3fv(u('uLift'), p.lift);
      gl.uniform3fv(u('uGain'), p.gain);
      gl.uniform3fv(u('uShadowTint'), p.shadowTint);
      gl.uniform3fv(u('uHighTint'), p.highTint);
    });
    if (this.measure) {
      gl.finish();
      this.lastMs = performance.now() - t0;
    }
  }

  private pass(prog: WebGLProgram, target: Target | null, input: WebGLTexture, set: (u: (name: string) => WebGLUniformLocation | null) => void): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.fb : null);
    gl.viewport(0, 0, target ? target.w : this.canvas.width, target ? target.h : this.canvas.height);
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const loc = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, input);
    const u = (name: string): WebGLUniformLocation | null => this.uniform(prog, name);
    gl.uniform1i(u(prog === this.final ? 'uScene' : 'uTex'), 0);
    set(u);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  private uniform(prog: WebGLProgram, name: string): WebGLUniformLocation | null {
    let m = this.uniforms.get(prog);
    if (!m) {
      m = new Map();
      this.uniforms.set(prog, m);
    }
    if (!m.has(name)) m.set(name, this.gl.getUniformLocation(prog, name));
    return m.get(name) ?? null;
  }

  private ensureTargets(W: number, H: number): void {
    const w = Math.max(1, Math.round(W / 4));
    const h = Math.max(1, Math.round(H / 4));
    if (this.targets.length && this.targets[0]?.w === w && this.targets[0]?.h === h) return;
    const gl = this.gl;
    for (const t of this.targets) {
      gl.deleteFramebuffer(t.fb);
      gl.deleteTexture(t.tex);
    }
    this.targets = [0, 1].map(() => {
      const tex = this.texture();
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const fb = gl.createFramebuffer();
      if (!fb) throw new Error('no framebuffer');
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      // Clear so a frame with bloom switched off adds nothing.
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { fb, tex, w, h };
    });
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private texture(): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('no texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  }

  private program(frag: string): WebGLProgram {
    const gl = this.gl;
    const compile = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type);
      if (!s) throw new Error('no shader');
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(`Shader: ${gl.getShaderInfoLog(s)}`);
      return s;
    };
    const p = gl.createProgram();
    if (!p) throw new Error('no program');
    gl.attachShader(p, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, frag));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Program: ${gl.getProgramInfoLog(p)}`);
    return p;
  }
}
