/**
 * BREATHE's finishing pass (proposal): bloom round the sun and the lit spot, a soft blur towards the top and
 * bottom of the screen (the miniature-world look of the concept art), a gentle grade and vignette. Built with
 * three's own pieces, like the plant room's PostFX3D.
 */
import * as THREE from 'three';

const VERT = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const BLUR = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uDir;
uniform float uThreshold;
varying vec2 vUv;
vec3 tap(vec2 uv) {
  vec3 c = texture2D(tSrc, uv).rgb;
  // A stray NaN or infinity (a tiny far triangle) would smear into a black block through the blur.
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
  c = min(c, vec3(40.0));
  if (uThreshold > 0.0) c *= smoothstep(uThreshold, uThreshold * 1.6, dot(c, vec3(0.2126, 0.7152, 0.0722)));
  return c;
}
void main() {
  vec3 c = tap(vUv) * 0.2270270;
  c += (tap(vUv + uDir * 1.3846154) + tap(vUv - uDir * 1.3846154)) * 0.3162162;
  c += (tap(vUv + uDir * 3.2307692) + tap(vUv - uDir * 3.2307692)) * 0.0702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const FINAL = /* glsl */ `
#include <common>
uniform sampler2D tScene;
uniform sampler2D tSoft;
uniform sampler2D tBloom;
uniform float uBloom;
uniform float uTilt;
uniform float uFocusY;
uniform float uHeat;
uniform float uCold;
uniform float uTime;
uniform vec3 uTint;
varying vec2 vUv;
float ph(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(ph(i), ph(i + vec2(1, 0)), f.x), mix(ph(i + vec2(0, 1)), ph(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // Heat shimmer (hot dry country by day): a fine rising wobble, strongest in the far band toward the horizon.
  vec2 uv = vUv;
  if (uHeat > 0.001) {
    float band = smoothstep(0.25, 0.55, vUv.y) * (1.0 - smoothstep(0.75, 0.95, vUv.y));
    uv.x += (pn(vec2(vUv.x * 40.0, vUv.y * 60.0 - uTime * 3.0)) - 0.5) * 0.004 * uHeat * band;
    uv.y += (pn(vec2(vUv.x * 30.0 + 7.0, vUv.y * 50.0 - uTime * 2.5)) - 0.5) * 0.003 * uHeat * band;
  }
  vec3 sharp = texture2D(tScene, uv).rgb;
  if (any(isnan(sharp))) sharp = vec3(0.0);
  vec3 soft = texture2D(tSoft, uv).rgb;
  // Sharp in a band round the lit spot's height on screen, softer above and below.
  float blur = smoothstep(0.18, 0.62, abs(vUv.y - uFocusY)) * uTilt;
  vec3 c = mix(sharp, soft, blur);
  c += texture2D(tBloom, vUv).rgb * uBloom;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 g = gl_FragColor.rgb;
  float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
  g = mix(vec3(l), g, 1.08);
  g += mix(vec3(-0.01, 0.0, 0.02), vec3(0.02, 0.008, -0.015), smoothstep(0.2, 0.8, l));
  vec2 d = (vUv - 0.5) * vec2(1.0, 1.15);
  g *= 1.0 - smoothstep(0.42, 1.0, length(d)) * 0.35;
  g *= uTint;
  // Heat: a warm, slightly bleached grade. Cold: a blue grade and frost creeping in from the edges.
  g = mix(g, g * vec3(1.05, 1.0, 0.9) + 0.02, uHeat * 0.5);
  g = mix(g, g * vec3(0.9, 0.97, 1.08), uCold * 0.6);
  float frost = smoothstep(0.55, 1.05, length(d) + (pn(vUv * 90.0) * 0.6 + pn(vUv * 14.0) * 0.4 - 0.5) * 0.25) * uCold;
  g = mix(g, vec3(0.88, 0.94, 1.0), frost * 0.55);
  gl_FragColor = vec4(g, 1.0);
}`;

export class Post {
  bloom = 0.6;
  /** The miniature-look blur at the top and bottom: kept light, so the landscape stays clear (world plan, phase 2). */
  tilt = 0.3;
  /** Climate effects at the view (0..1, set by the stage): heat shimmer, cold frost and tint; and the clock. */
  heat = 0;
  cold = 0;
  time = 0;
  /** The land's own air colour at the view (polish plan E), multiplied over the picture. */
  readonly tint = new THREE.Vector3(1, 1, 1);
  /** Drawn over the scene before the blur and bloom (BREATHE's clouds), given the scene with its depth. */
  overlay: ((r: THREE.WebGLRenderer, camera: THREE.Camera, main: THREE.WebGLRenderTarget) => void) | null = null;
  private readonly main: THREE.WebGLRenderTarget;
  private readonly halfA: THREE.WebGLRenderTarget;
  private readonly halfB: THREE.WebGLRenderTarget;
  private readonly qA: THREE.WebGLRenderTarget;
  private readonly qB: THREE.WebGLRenderTarget;
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly blur: THREE.ShaderMaterial;
  private readonly final: THREE.ShaderMaterial;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const opts = { type: THREE.HalfFloatType, depthBuffer: false };
    // With its depth kept (resolved from the multisampled buffer), so a pass laid over the scene can stop at it.
    this.main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
    this.halfA = new THREE.WebGLRenderTarget(1, 1, opts);
    this.halfB = new THREE.WebGLRenderTarget(1, 1, opts);
    this.qA = new THREE.WebGLRenderTarget(1, 1, opts);
    this.qB = new THREE.WebGLRenderTarget(1, 1, opts);
    this.blur = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: BLUR, uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() }, uThreshold: { value: 0 } }, depthTest: false, depthWrite: false });
    this.final = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: FINAL,
      uniforms: { tScene: { value: this.main.texture }, tSoft: { value: this.halfB.texture }, tBloom: { value: this.qA.texture }, uBloom: { value: 0 }, uTilt: { value: 0 }, uFocusY: { value: 0.5 }, uHeat: { value: 0 }, uCold: { value: 0 }, uTime: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) } },
      depthTest: false,
      depthWrite: false,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.blur);
    this.quad.frustumCulled = false;
  }

  setSize(width: number, height: number): void {
    const pr = this.renderer.getPixelRatio();
    const w = Math.max(1, Math.round(width * pr));
    const h = Math.max(1, Math.round(height * pr));
    this.main.setSize(w, h);
    this.halfA.setSize(w >> 1 || 1, h >> 1 || 1);
    this.halfB.setSize(w >> 1 || 1, h >> 1 || 1);
    this.qA.setSize(w >> 2 || 1, h >> 2 || 1);
    this.qB.setSize(w >> 2 || 1, h >> 2 || 1);
  }

  private pass(src: THREE.Texture, dst: THREE.WebGLRenderTarget, dx: number, dy: number, threshold = 0): void {
    this.quad.material = this.blur;
    this.blur.uniforms.tSrc!.value = src;
    (this.blur.uniforms.uDir!.value as THREE.Vector2).set(dx / dst.width, dy / dst.height);
    this.blur.uniforms.uThreshold!.value = threshold;
    this.renderer.setRenderTarget(dst);
    this.renderer.render(this.quad, this.cam);
  }

  /** Draw the scene finished; `focusY` is the lit spot's height on screen (0 bottom .. 1 top). */
  render(scene: THREE.Scene, camera: THREE.Camera, focusY: number): void {
    const r = this.renderer;
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    this.overlay?.(r, camera, this.main);
    this.pass(this.main.texture, this.halfA, 1.5, 0);
    this.pass(this.halfA.texture, this.halfB, 0, 1.5);
    this.pass(this.halfB.texture, this.qA, 1, 0, 0.9);
    this.pass(this.qA.texture, this.qB, 0, 2);
    this.pass(this.qB.texture, this.qA, 3, 0);
    this.pass(this.qA.texture, this.qB, 0, 3);
    this.pass(this.qB.texture, this.qA, 1.5, 0);
    const u = this.final.uniforms;
    u.uBloom!.value = this.bloom;
    u.uTilt!.value = this.tilt;
    u.uFocusY!.value = focusY;
    u.uHeat!.value = this.heat;
    u.uCold!.value = this.cold;
    u.uTime!.value = this.time;
    (u.uTint!.value as THREE.Vector3).copy(this.tint);
    this.quad.material = this.final;
    r.setRenderTarget(null);
    r.render(this.quad, this.cam);
  }

  dispose(): void {
    for (const t of [this.main, this.halfA, this.halfB, this.qA, this.qB]) t.dispose();
    this.blur.dispose();
    this.final.dispose();
  }
}
