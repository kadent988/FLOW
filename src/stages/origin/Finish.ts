/**
 * The last step of ORIGIN's picture: a tight glow round bright things (cells, food, effects; the
 * background is too dark to glow, so nothing goes hazy), contrast and colour, darker edges, and a
 * trace of dither so the dark gradients do not band.
 */
import { Geometry, GlProgram, Mesh, RenderTexture, Shader, type TextureSource, type WebGLRenderer } from 'pixi.js';
import { currentLook } from '../../core/rendering/Style.js';
import { LOOK } from './LookConfig.js';
import { SCREEN_VERT } from './liquid/LiquidShaders.js';

const HEAD = `#version 300 es
precision highp float;
in vec2 vPos;
out vec4 outColour;
uniform vec2 uRes;
`;
/** Quarter size, keeping only what is bright. */
const BRIGHT = `${HEAD}
uniform sampler2D uPicture;
uniform float uFrom;
void main() {
  vec2 uv = vPos / uRes, t = 1.0 / uRes;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 4; i++) {
    vec3 c = texture(uPicture, uv + (vec2(i & 1, i >> 1) - 0.5) * 0.5 * t).rgb;
    float m = max(c.r, max(c.g, c.b));
    float keep = smoothstep(uFrom, uFrom + 0.35, m);
    sum += c * keep;
  }
  outColour = vec4(sum * 0.25, 1.0);
}`;
/** A wide soft blur, one direction at a time: a tight core and a wider skirt. */
const BLUR = `${HEAD}
uniform sampler2D uPicture;
uniform vec2 uDir;
void main() {
  vec2 uv = vPos / uRes;
  vec3 sum = vec3(0.0);
  float total = 0.0;
  for (int i = -7; i <= 7; i++) {
    float x = float(i);
    float w = exp(-x * x / 6.0) + 0.35 * exp(-x * x / 28.0);
    sum += texture(uPicture, uv + uDir * x).rgb * w;
    total += w;
  }
  outColour = vec4(sum / total, 1.0);
}`;
const FINISH = `${HEAD}
uniform sampler2D uPicture, uGlow;
uniform float uBloom, uContrast, uColour, uVignette, uSeed;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
void main() {
  vec2 uv = vPos / uRes;
  vec3 c = texture(uPicture, uv).rgb;
  c = 1.0 - (1.0 - c) * (1.0 - clamp(texture(uGlow, uv).rgb * uBloom, 0.0, 1.0));
  // A soft S: darks deeper, lights brighter, pivoting low because the picture is dark.
  vec3 s = c * c * (3.0 - 2.0 * c);
  c = mix(c, mix(c, s, 1.0 - 0.35 * (1.0 - c)), uContrast);
  float g = dot(c, vec3(0.3, 0.59, 0.11));
  c = mix(vec3(g), c, uColour);
  vec2 q = uv - 0.5;
  c *= 1.0 - uVignette * smoothstep(0.12, 0.62, dot(q, q) * 1.25);
  c += (hash(vPos + uSeed) + hash(vPos + uSeed + 17.0) - 1.0) / 255.0;
  outColour = vec4(c, 1.0);
}`;

type Uniforms = Record<string, Float32Array | number>;
type Pass = Mesh<Geometry, Shader>;

function pass(name: string, fragment: string, textures: Record<string, TextureSource>, uniforms: string[]): Pass {
  const u: Record<string, { value: Float32Array | number; type: 'vec2<f32>' | 'f32' }> = { uRes: { value: new Float32Array(2), type: 'vec2<f32>' } };
  for (const n of uniforms) u[n] = n === 'uDir' ? { value: new Float32Array(2), type: 'vec2<f32>' } : { value: 0, type: 'f32' };
  return new Mesh({
    geometry: new Geometry({ attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } }, indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]) }),
    shader: new Shader({ glProgram: GlProgram.from({ name, vertex: SCREEN_VERT, fragment }), resources: { ...textures, u } }),
  });
}
const uniformsOf = (m: Pass): Uniforms => m.shader!.resources.u.uniforms as Uniforms;

export class Finish {
  private readonly a: RenderTexture;
  private readonly b: RenderTexture;
  private readonly bright: Pass;
  private readonly blurX: Pass;
  private readonly blurY: Pass;
  private readonly final: Pass;
  private on = true;

  constructor(picture: RenderTexture, width: number, height: number) {
    const make = (): RenderTexture => RenderTexture.create({ width: 4, height: 4, resolution: 1, scaleMode: 'linear', antialias: false });
    this.a = make();
    this.b = make();
    this.bright = pass('origin-bright', BRIGHT, { uPicture: picture.source }, ['uFrom']);
    this.blurX = pass('origin-blur', BLUR, { uPicture: this.a.source }, ['uDir']);
    this.blurY = pass('origin-blur', BLUR, { uPicture: this.b.source }, ['uDir']);
    this.final = pass('origin-finish', FINISH, { uPicture: picture.source, uGlow: this.a.source }, ['uBloom', 'uContrast', 'uColour', 'uVignette', 'uSeed']);
    this.resize(width, height);
  }

  resize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width / 4));
    const h = Math.max(1, Math.round(height / 4));
    this.a.resize(w, h, 1);
    this.b.resize(w, h, 1);
    for (const m of [this.bright, this.blurX, this.blurY]) (uniformsOf(m).uRes as Float32Array).set([w, h]);
    (uniformsOf(this.blurX).uDir as Float32Array).set([1 / w, 0]);
    (uniformsOf(this.blurY).uDir as Float32Array).set([0, 1 / h]);
    (uniformsOf(this.final).uRes as Float32Array).set([width, height]);
  }

  /** `on` false = the bare picture (O). */
  prepare(on: boolean): void {
    this.on = on;
    uniformsOf(this.bright).uFrom = LOOK.bloomFrom;
    const u = uniformsOf(this.final);
    // On the cyanotype's paper the glow would wash everything white, and the dark-picture contrast curve is wrong.
    const print = currentLook() === 'cyanotype';
    u.uBloom = on && !print ? LOOK.bloom : 0;
    u.uContrast = on && !print ? LOOK.contrast : 0;
    u.uColour = on ? LOOK.colour : 1;
    u.uVignette = on ? LOOK.vignette * (print ? 0.4 : 1) : 0;
    u.uSeed = Math.random() * 100;
  }

  /** From the finished scene to the screen. */
  render(renderer: WebGLRenderer): void {
    if (this.on) {
      renderer.render({ container: this.bright, target: this.a, clear: true });
      renderer.render({ container: this.blurX, target: this.b, clear: true });
      renderer.render({ container: this.blurY, target: this.a, clear: true });
    }
    renderer.render({ container: this.final, clear: true });
  }
}
