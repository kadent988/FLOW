/**
 * Post-processing for the plant demo (owner 2026-12-09: subtle bloom, gentle depth of field, fine film grain,
 * careful colour grading, atmosphere where it fits; nothing glowing, sharp, harsh or exaggerated; each effect
 * adjustable and able to be turned off). Written here with three's own pieces (no new dependency). Proposals.
 *
 * The scene is drawn once into a high-range target (with depth). A half-size blurred copy gives the depth of
 * field; a quarter-size soft copy of only the brightest light gives the bloom. One final pass mixes them,
 * adds a faint haze from the window side that grows with distance, tone-maps, then grades (warmth,
 * saturation, a gentle S-curve, lifted shadows), vignettes and adds grain.
 */
import * as THREE from 'three';

export const POST = {
  /** Strength of each effect (0 = off). */
  bloom: 0.35,
  dof: 0.8,
  /** Extra softness far behind the plant (owner 2026-12-09: blur the background slightly). */
  back: 1,
  grain: 0.35,
  grade: 1,
  haze: 0.35,
  vignette: 0.6,
};
export type PostKey = keyof typeof POST;

const QUAD_VERT = /* glsl */ `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

const BLUR_FRAG = /* glsl */ `
uniform sampler2D tSrc;
uniform vec2 uDir;
uniform float uThreshold;
varying vec2 vUv;
void main() {
  // 9 taps on a gaussian (linear-sampled pairs).
  vec3 c = texture2D(tSrc, vUv).rgb * 0.2270270;
  c += texture2D(tSrc, vUv + uDir * 1.3846154).rgb * 0.3162162;
  c += texture2D(tSrc, vUv - uDir * 1.3846154).rgb * 0.3162162;
  c += texture2D(tSrc, vUv + uDir * 3.2307692).rgb * 0.0702703;
  c += texture2D(tSrc, vUv - uDir * 3.2307692).rgb * 0.0702703;
  if (uThreshold > 0.0) {
    // Only light brighter than white, with a soft knee, feeds the bloom.
    float b = max(c.r, max(c.g, c.b));
    float k = clamp(b - uThreshold * 0.6, 0.0, uThreshold * 0.8);
    k = k * k / (uThreshold * 3.2 + 1e-4);
    c *= max(k, b - uThreshold) / max(b, 1e-4);
  }
  gl_FragColor = vec4(c, 1.0);
}
`;

const FINAL_FRAG = /* glsl */ `
#include <common>
#include <packing>
uniform sampler2D tScene;
uniform sampler2D tSoft;
uniform sampler2D tBloom;
uniform sampler2D tDepth;
uniform float uNear;
uniform float uFar;
uniform float uFocus;
uniform float uBloom;
uniform float uDof;
uniform float uBack;
uniform vec2 uTexel;
uniform float uGrain;
uniform float uGrade;
uniform float uHaze;
uniform float uVignette;
uniform float uTime;
uniform vec2 uLightUv;
uniform vec3 uHazeColour;
varying vec2 vUv;
float pHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 sharp = texture2D(tScene, vUv).rgb;
  vec3 soft = texture2D(tSoft, vUv).rgb;
  float depth = texture2D(tDepth, vUv).x;
  float dist = -perspectiveDepthToViewZ(depth, uNear, uFar);
  // Depth of field: in focus around the plant, softening gently in front and behind.
  float coc = clamp(abs(dist - uFocus) / (uFocus * 0.55), 0.0, 1.0);
  coc = smoothstep(0.08, 1.0, coc) * uDof;
  vec3 c = mix(sharp, soft, coc);
  // The background, well behind the plant: a wider blur (eight taps round the soft copy).
  float back = smoothstep(uFocus * 1.08, uFocus * 1.9, dist) * uBack;
  if (back > 0.001) {
    vec3 wide = soft;
    for (int k = 0; k < 8; k++) {
      float a = float(k) * 0.7854;
      wide += texture2D(tSoft, vUv + vec2(cos(a), sin(a)) * uTexel * 5.0).rgb;
    }
    c = mix(c, wide / 9.0, back);
  }
  // Bloom: a soft halo of only the brightest light.
  c += texture2D(tBloom, vUv).rgb * uBloom * 0.6;
  // Haze: light in the air, from the window side, more with distance.
  float far = smoothstep(uFocus * 0.6, uFocus * 2.6, dist);
  float towards = pow(max(0.0, 1.0 - distance(vUv, uLightUv) * 0.75), 2.0);
  c = mix(c, uHazeColour, far * uHaze * 0.35) + uHazeColour * towards * uHaze * 0.08;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  vec3 g = gl_FragColor.rgb;
  // Grading: a touch warm in the lights and cool in the shadows, a little less saturated, a gentle S-curve,
  // shadows lifted so nothing goes black.
  float l = dot(g, vec3(0.2126, 0.7152, 0.0722));
  vec3 graded = mix(vec3(l), g, 0.9);
  graded += mix(vec3(-0.006, 0.0, 0.012), vec3(0.016, 0.006, -0.012), smoothstep(0.2, 0.8, l));
  graded = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.22);
  graded = graded * 0.96 + 0.025;
  g = mix(g, graded, uGrade);
  // Vignette, soft and off-centre with the plant.
  vec2 d = (vUv - vec2(0.57, 0.5)) * vec2(1.1, 1.25);
  g *= 1.0 - smoothstep(0.35, 1.05, length(d)) * 0.38 * uVignette;
  // Fine grain, strongest in the mid-tones, changing every frame.
  float n = pHash(vUv * 1000.0 + fract(uTime * 7.31) * 97.0) - 0.5;
  g += n * 0.05 * uGrain * (1.0 - abs(l - 0.5) * 1.2);
  gl_FragColor = vec4(g, 1.0);
}
`;

export class PostFX {
  private readonly main: THREE.WebGLRenderTarget;
  private readonly halfA: THREE.WebGLRenderTarget;
  private readonly halfB: THREE.WebGLRenderTarget;
  private readonly quarterA: THREE.WebGLRenderTarget;
  private readonly quarterB: THREE.WebGLRenderTarget;
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly blur: THREE.ShaderMaterial;
  private readonly final: THREE.ShaderMaterial;
  private w = 1;
  private h = 1;

  constructor(private readonly renderer: THREE.WebGLRenderer) {
    const opts = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
    this.halfA = new THREE.WebGLRenderTarget(1, 1, opts);
    this.halfB = new THREE.WebGLRenderTarget(1, 1, opts);
    this.quarterA = new THREE.WebGLRenderTarget(1, 1, opts);
    this.quarterB = new THREE.WebGLRenderTarget(1, 1, opts);
    this.blur = new THREE.ShaderMaterial({ vertexShader: QUAD_VERT, fragmentShader: BLUR_FRAG, uniforms: { tSrc: { value: null }, uDir: { value: new THREE.Vector2() }, uThreshold: { value: 0 } }, depthTest: false, depthWrite: false });
    this.final = new THREE.ShaderMaterial({
      vertexShader: QUAD_VERT,
      fragmentShader: FINAL_FRAG,
      uniforms: {
        tScene: { value: this.main.texture },
        tSoft: { value: this.halfB.texture },
        tBloom: { value: this.quarterA.texture },
        tDepth: { value: this.main.depthTexture },
        uNear: { value: 0.01 },
        uFar: { value: 60 },
        uFocus: { value: 1 },
        uBloom: { value: 0 },
        uDof: { value: 0 },
        uBack: { value: 0 },
        uTexel: { value: new THREE.Vector2() },
        uGrain: { value: 0 },
        uGrade: { value: 0 },
        uHaze: { value: 0 },
        uVignette: { value: 0 },
        uTime: { value: 0 },
        uLightUv: { value: new THREE.Vector2(0.1, 0.9) },
        uHazeColour: { value: new THREE.Color(0.62, 0.66, 0.66) },
      },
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
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.main.setSize(w, h);
    this.halfA.setSize(w >> 1 || 1, h >> 1 || 1);
    this.halfB.setSize(w >> 1 || 1, h >> 1 || 1);
    this.quarterA.setSize(w >> 2 || 1, h >> 2 || 1);
    this.quarterB.setSize(w >> 2 || 1, h >> 2 || 1);
  }

  private pass(src: THREE.Texture, dst: THREE.WebGLRenderTarget, dx: number, dy: number, threshold = 0): void {
    this.quad.material = this.blur;
    this.blur.uniforms.tSrc!.value = src;
    (this.blur.uniforms.uDir!.value as THREE.Vector2).set(dx / dst.width, dy / dst.height);
    this.blur.uniforms.uThreshold!.value = threshold;
    this.renderer.setRenderTarget(dst);
    this.renderer.render(this.quad, this.cam);
  }

  /** Draw the scene with the effects; `focus` is the distance kept sharp; `lightUv` where the window is on screen. */
  render(scene: THREE.Scene, camera: THREE.PerspectiveCamera, focus: number, time: number, lightUv: THREE.Vector2, hazeColour: THREE.Color): void {
    const r = this.renderer;
    r.setRenderTarget(this.main);
    r.render(scene, camera);
    // Soft copy at half size (depth of field), then the bloom from its brightest light at a quarter.
    this.pass(this.main.texture, this.halfA, 1.2, 0);
    this.pass(this.halfA.texture, this.halfB, 0, 1.2);
    if (POST.bloom > 0) {
      this.pass(this.halfB.texture, this.quarterA, 1, 0, 1.0);
      this.pass(this.quarterA.texture, this.quarterB, 0, 1.5);
      this.pass(this.quarterB.texture, this.quarterA, 2.5, 0);
      this.pass(this.quarterA.texture, this.quarterB, 0, 2.5);
      this.pass(this.quarterB.texture, this.quarterA, 1, 0);
    }
    const u = this.final.uniforms;
    u.uNear!.value = camera.near;
    u.uFar!.value = camera.far;
    u.uFocus!.value = focus;
    u.uBloom!.value = POST.bloom;
    u.uDof!.value = POST.dof;
    u.uBack!.value = POST.back;
    (u.uTexel!.value as THREE.Vector2).set(1 / this.halfB.width, 1 / this.halfB.height);
    u.uGrain!.value = POST.grain;
    u.uGrade!.value = POST.grade;
    u.uHaze!.value = POST.haze;
    u.uVignette!.value = POST.vignette;
    u.uTime!.value = time;
    (u.uLightUv!.value as THREE.Vector2).copy(lightUv);
    (u.uHazeColour!.value as THREE.Color).copy(hazeColour);
    this.quad.material = this.final;
    r.setRenderTarget(null);
    r.render(this.quad, this.cam);
  }

  dispose(): void {
    for (const t of [this.main, this.halfA, this.halfB, this.quarterA, this.quarterB]) t.dispose();
    this.blur.dispose();
    this.final.dispose();
  }
}
