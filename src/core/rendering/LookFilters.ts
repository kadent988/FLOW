/**
 * The post-processing "look" as PixiJS filters (step 1's shaders, log entries 51 and 52): water wobble,
 * lens colour fringe, bloom, ink/wet edges, colour grade, paper texture, eyepiece vignette and grain.
 * The numbers live in LookConfig.ts; L tunes them, V switches them off.
 */
import { BufferImageSource, Container, Filter, GlProgram, Rectangle, RenderTexture, Sprite, Texture, type WebGLRenderer } from 'pixi.js';
import { PAPER_FILE, type LookParams } from './LookConfig.js';

const VERT = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
uniform vec4 uOutputFrame;
uniform vec4 uOutputTexture;
void main() {
  vec2 p = aPosition * uOutputFrame.zw + uOutputFrame.xy;
  gl_Position = vec4(p.x * 2.0 / uOutputTexture.x - 1.0, p.y * 2.0 * uOutputTexture.z / uOutputTexture.y - uOutputTexture.z, 0.0, 1.0);
  vUv = aPosition;
}`;

/** Keep only bright parts, for bloom. */
const BRIGHT = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec4 uInputClamp;
uniform vec4 uOutputFrame;
uniform vec4 uInputSize;
out vec4 outColour;
uniform sampler2D uTexture;
uniform vec2 uTexel;
uniform float uThreshold;
/** The picture being processed, at 0..1 across the frame (Pixi's input texture can be larger than the frame). */
vec4 pic(vec2 uv) { return texture(uTexture, clamp(uv * uOutputFrame.zw * uInputSize.zw, uInputClamp.xy, uInputClamp.zw)); }

void main() {
  vec3 c = pic(vUv + uTexel * vec2(-1.0, -1.0)).rgb
         + pic(vUv + uTexel * vec2( 1.0, -1.0)).rgb
         + pic(vUv + uTexel * vec2(-1.0,  1.0)).rgb
         + pic(vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  c *= 0.25;
  float l = max(c.r, max(c.g, c.b));
  outColour = vec4(c * smoothstep(uThreshold, uThreshold + 0.3, l), 1.0);
}`;

/** One direction of a 9-tap Gaussian blur. */
const BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec4 uInputClamp;
uniform vec4 uOutputFrame;
uniform vec4 uInputSize;
out vec4 outColour;
uniform sampler2D uTexture;
uniform vec2 uStep;
/** The picture being processed, at 0..1 across the frame (Pixi's input texture can be larger than the frame). */
vec4 pic(vec2 uv) { return texture(uTexture, clamp(uv * uOutputFrame.zw * uInputSize.zw, uInputClamp.xy, uInputClamp.zw)); }

void main() {
  vec3 c = pic(vUv).rgb * 0.2270270270;
  c += pic(vUv + uStep * 1.3846153846).rgb * 0.3162162162;
  c += pic(vUv - uStep * 1.3846153846).rgb * 0.3162162162;
  c += pic(vUv + uStep * 3.2307692308).rgb * 0.0702702703;
  c += pic(vUv - uStep * 3.2307692308).rgb * 0.0702702703;
  outColour = vec4(c, 1.0);
}`;

const FINAL = `#version 300 es
precision highp float;
in vec2 vUv;
uniform vec4 uInputClamp;
uniform vec4 uOutputFrame;
uniform vec4 uInputSize;
out vec4 outColour;
uniform sampler2D uTexture;
uniform sampler2D uBloom;
uniform sampler2D uPaperTex;
uniform float uPivot;
uniform vec2 uRes;
uniform float uTime, uBoil, uPx;
uniform float uRefract, uRefractScale, uChroma, uBloomAmt, uInk, uPaper, uPaperScale, uGrain;
uniform float uVig, uVigRadius, uVigSoft;
uniform float uGrade, uGamma, uSat, uContrast, uSplit;
uniform vec3 uLift, uGain, uShadowTint, uHighTint;

/** The picture being processed, at 0..1 across the frame (Pixi's input texture can be larger than the frame). */
vec4 pic(vec2 uv) { return texture(uTexture, clamp(uv * uOutputFrame.zw * uInputSize.zw, uInputClamp.xy, uInputClamp.zw)); }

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
  vec3 col = vec3(pic(uv + ca).r, pic(uv).g, pic(uv - ca).b);

  // Ink / wet edges: pigment pools darker and richer where shapes meet (fine grain is ignored).
  vec2 e = 2.5 * uPx / uRes;
  float gx = luma(pic(uv + vec2(e.x, 0.0)).rgb) - luma(pic(uv - vec2(e.x, 0.0)).rgb);
  float gy = luma(pic(uv + vec2(0.0, e.y)).rgb) - luma(pic(uv - vec2(0.0, e.y)).rgb);
  float edge = smoothstep(0.05, 0.22, length(vec2(gx, gy)));
  vec3 pooled = mix(vec3(luma(col)), col, 1.3) * 0.72;
  col = mix(col, max(pooled, 0.0), edge * uInk);

  // Bloom.
  col += texture(uBloom, uv).rgb * uBloomAmt;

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
  float paper = texture(uPaperTex, pp).r - 0.5;
  col *= 1.0 + paper * uPaper;
  col += (1.0 - col) * max(0.0, paper) * uPaper * 0.2;

  // Eyepiece vignette.
  vec2 vd = (vUv - 0.5) * vec2(css.x / css.y, 1.0);
  float v = smoothstep(uVigRadius, uVigRadius - uVigSoft, length(vd) * 1.6);
  col *= mix(1.0 - uVig, 1.0, v);

  // Fine grain.
  col += (hash(px + fract(uTime * 7.3) * 311.0) - 0.5) * uGrain;

  outColour = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

/** The paper: a tiling 512x512 texture made once (tooth + fibres). */
function paperPixels(): Uint8Array {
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
  return data;
}

type Uniforms = Record<string, number | Float32Array>;
const f32 = (value = 0): { value: number; type: 'f32' } => ({ value, type: 'f32' });
const vec = (n: 2 | 3): { value: Float32Array; type: 'vec2<f32>' | 'vec3<f32>' } => ({ value: new Float32Array(n), type: `vec${n}<f32>` as 'vec2<f32>' | 'vec3<f32>' });

/** LookParams numbers the final shader takes as they are: uniform name -> setting. */
const PLAIN: Record<string, keyof LookParams> = {
  uPivot: 'pivot',
  uRefract: 'refract',
  uRefractScale: 'refractScale',
  uChroma: 'chroma',
  uBloomAmt: 'bloom',
  uInk: 'ink',
  uPaper: 'paper',
  uPaperScale: 'paperScale',
  uGrain: 'grain',
  uVig: 'vignette',
  uVigRadius: 'vigRadius',
  uVigSoft: 'vigSoft',
  uGrade: 'grade',
  uGamma: 'gamma',
  uSat: 'saturation',
  uContrast: 'contrast',
  uSplit: 'split',
};
const COLOURS: Record<string, 'lift' | 'gain' | 'shadowTint' | 'highTint'> = { uLift: 'lift', uGain: 'gain', uShadowTint: 'shadowTint', uHighTint: 'highTint' };

/** Shows a finished picture on screen through the filters. */
export class LookFilters {
  private readonly screen: Sprite;
  private readonly small: Sprite;
  private readonly smallScene = new Container();
  private readonly screenScene = new Container();
  private readonly bloom: RenderTexture;
  private readonly bright: Filter;
  private readonly blurs: Filter[];
  private readonly final: Filter;
  private w = 1;
  private h = 1;

  constructor(picture: RenderTexture) {
    this.bloom = RenderTexture.create({ width: 1, height: 1, resolution: 1, scaleMode: 'linear', antialias: false });
    const paper = new BufferImageSource({ resource: paperPixels(), width: 512, height: 512, format: 'rgba8unorm', scaleMode: 'linear', addressMode: 'repeat', alphaMode: 'no-premultiply-alpha' });
    this.bright = new Filter({ glProgram: GlProgram.from({ name: 'look-bright', vertex: VERT, fragment: BRIGHT }), resources: { look: { uTexel: vec(2), uThreshold: f32() } } });
    this.blurs = [0, 1, 2, 3].map(() => new Filter({ glProgram: GlProgram.from({ name: 'look-blur', vertex: VERT, fragment: BLUR }), resources: { look: { uStep: vec(2) } } }));
    const uniforms: Record<string, ReturnType<typeof f32> | ReturnType<typeof vec>> = { uRes: vec(2), uTime: f32(), uBoil: f32(), uPx: f32(1) };
    for (const u of Object.keys(PLAIN)) uniforms[u] = f32();
    for (const u of Object.keys(COLOURS)) uniforms[u] = vec(3);
    this.final = new Filter({
      glProgram: GlProgram.from({ name: 'look-final', vertex: VERT, fragment: FINAL }),
      resources: { uBloom: this.bloom.source, uPaperTex: paper, look: uniforms },
    });
    this.small = new Sprite(picture);
    this.screen = new Sprite(picture);
    this.smallScene.addChild(this.small);
    this.screenScene.addChild(this.screen);
    if (PAPER_FILE) {
      const img = new Image();
      img.onload = () => {
        if (img.width === 512 && img.height === 512) this.final.resources.uPaperTex = Object.assign(Texture.from(img).source, { addressMode: 'repeat' });
      };
      img.src = PAPER_FILE;
    }
  }

  resize(width: number, height: number): void {
    this.w = width;
    this.h = height;
    const sw = Math.max(1, Math.round(width / 4));
    const sh = Math.max(1, Math.round(height / 4));
    this.bloom.resize(sw, sh, 1);
    this.small.setSize(sw, sh);
    this.screen.setSize(width, height);
    this.smallScene.filterArea = new Rectangle(0, 0, sw, sh);
    this.screenScene.filterArea = new Rectangle(0, 0, width, height);
  }

  /** Draw the picture to the screen: through the filters, or plain when `p` is null. */
  show(renderer: WebGLRenderer, p: LookParams | null, time: number, boilFps: number, pixelRatio: number): void {
    if (!p) {
      this.screenScene.filters = null;
      renderer.render({ container: this.screenScene, clear: true });
      return;
    }
    const u = (f: Filter): Uniforms => f.resources.look.uniforms as Uniforms;
    const sw = this.bloom.width;
    const sh = this.bloom.height;
    if (p.bloom > 0) {
      (u(this.bright).uTexel as Float32Array).set([0.5 / sw, 0.5 / sh]);
      u(this.bright).uThreshold = p.threshold;
      for (const [i, f] of this.blurs.entries()) {
        const radius = i < 2 ? 1 : 2;
        (u(f).uStep as Float32Array).set(i % 2 ? [0, radius / sh] : [radius / sw, 0]);
      }
      this.smallScene.filters = [this.bright, ...this.blurs];
      renderer.render({ container: this.smallScene, target: this.bloom, clear: true });
    }
    const f = u(this.final);
    (f.uRes as Float32Array).set([this.w, this.h]);
    f.uPx = pixelRatio;
    f.uTime = time;
    f.uBoil = boilFps > 0 ? Math.floor(time * boilFps) % 64 : 0;
    for (const [name, key] of Object.entries(PLAIN)) f[name] = p[key] as number;
    for (const [name, key] of Object.entries(COLOURS)) (f[name] as Float32Array).set(p[key]);
    this.screenScene.filters = [this.final];
    renderer.render({ container: this.screenScene, clear: true });
  }
}
