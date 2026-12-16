import * as THREE from 'three';
import { Weather, type Front } from './Sky.js';
import { WIND_AXIS, WORLD } from './World.js';

/**
 * BREATHE's clouds (owner's cloud overhaul, 2026-12-15): one procedural density field in a shell above the planet,
 * used twice so the two always agree:
 * - `CloudPass` raymarches it at half resolution after the scene is drawn and lays the result over it.
 * - `addCloudShade` patches the land, plant and water materials: the sun's light is dimmed by the same density,
 *   looked up along the real sun direction through the layer, so each shadow sits under (and moves with) its cloud.
 * The field drifts with a slowly turning wind (a rotation of the noise, never regenerated), and the weather's fronts
 * raise its coverage, darken it and speed the wind. Lit by the world sun and moon, never by the divine light.
 */
export const CLOUDS = {
  /** The layer, over sea level (world units; the planet's radius is 18, the camera flies up to about 5.3). */
  base: 6.2,
  top: 8.8,
  /** Fair-weather coverage (0 none .. 1 overcast); fronts raise it locally. */
  cover: 0.34,
  /** Wind: the axis the field turns round, and how fast (radians a second; 0.0035 is about 0.08 units a second). */
  windAxis: [...WIND_AXIS] as [number, number, number],
  windSpeed: 0.0035,
  /** How much storms speed the wind, and how far the wind turns toward the fronts' own drift. */
  stormWind: 1.5,
  frontSteer: 0.35,
  /** How opaque the clouds get, and how dark their shadows are at most. */
  density: 2.4,
  shadow: 0.59,
  /** Raymarch steps (at half resolution) and the longest stretch of cloud a ray looks through. */
  steps: 30,
  reach: 30,
};

/** The fronts the shader knows about (the weather keeps 7). */
export const MAX_FRONTS = 8;

/** Uniforms shared by the cloud pass and every shadowed material (one object: change it once, all follow). */
export interface CloudField {
  uTime: { value: number };
  uWind: { value: THREE.Matrix3 };
  uCBase: { value: number };
  uCTop: { value: number };
  uCover: { value: number };
  uCSun: { value: THREE.Vector3 };
  uCShadow: { value: number };
  /** Each front: its centre (xyz) and the cosine of its radius (w). */
  uFront: { value: THREE.Vector4[] };
  /** Each front: its cloud (x, already raised for rain), its darkness (y) and the cosine of its inner radius (z). */
  uFrontK: { value: THREE.Vector4[] };
}

export function cloudField(R: number, time: { value: number }): CloudField {
  return {
    uTime: time,
    uWind: { value: new THREE.Matrix3() },
    uCBase: { value: R + CLOUDS.base },
    uCTop: { value: R + CLOUDS.top },
    uCover: { value: CLOUDS.cover },
    uCSun: { value: new THREE.Vector3(0, 1, 0) },
    uCShadow: { value: CLOUDS.shadow },
    uFront: { value: Array.from({ length: MAX_FRONTS }, () => new THREE.Vector4(0, 1, 0, 2)) },
    uFrontK: { value: Array.from({ length: MAX_FRONTS }, () => new THREE.Vector4()) },
  };
}

/** What a front adds to the clouds: its cloud amount and darkness at its middle, as the weather judges them. */
export function frontCloud(f: Front): { cloud: number; dark: number } {
  const k = Weather.reach(f, f.dir);
  if (f.kind === 'fog') return { cloud: k * 0.2, dark: 0 };
  if (f.kind === 'cloudy') return { cloud: k, dark: 0 };
  return { cloud: Math.min(1, k * 1.3), dark: k * (f.kind === 'storm' ? 0.7 : 0.45) };
}

/** Pack the fronts into the field (cheap: a handful of numbers a frame). */
export function packFronts(field: CloudField, fronts: readonly Front[]): void {
  for (let i = 0; i < MAX_FRONTS; i++) {
    const f = fronts[i];
    const a = field.uFront.value[i]!, b = field.uFrontK.value[i]!;
    if (!f) {
      a.set(0, 1, 0, 2);
      b.set(0, 0, 1, 0);
      continue;
    }
    const { cloud, dark } = frontCloud(f);
    a.set(f.dir[0], f.dir[1], f.dir[2], Math.cos(f.radius));
    b.set(cloud, dark, Math.cos(f.radius * 0.45), 0);
  }
}

/**
 * The wind: the field's turn so far (a quaternion, so the axis can change without a jump). It turns about
 * CLOUDS.windAxis, leaning toward the fronts' own drift, faster in storms. Writes the field's uWind (world to the
 * field's frame).
 */
export class Wind {
  readonly turn = new THREE.Quaternion();
  readonly axis = new THREE.Vector3(...CLOUDS.windAxis).normalize();
  private readonly step = new THREE.Quaternion();
  private readonly m4 = new THREE.Matrix4();
  speed = CLOUDS.windSpeed;

  update(dt: number, fronts: readonly Front[], storm: number, field: CloudField): void {
    const want = new THREE.Vector3(...CLOUDS.windAxis).normalize();
    const lean = new THREE.Vector3();
    for (const f of fronts) lean.addScaledVector(new THREE.Vector3(...f.axis), frontCloud(f).cloud);
    if (lean.lengthSq() > 1e-6) want.lerp(lean.normalize(), CLOUDS.frontSteer).normalize();
    this.axis.lerp(want, Math.min(1, dt * 0.05)).normalize();
    const target = CLOUDS.windSpeed * (1 + CLOUDS.stormWind * storm);
    this.speed += (target - this.speed) * Math.min(1, dt * 0.2);
    this.turn.premultiply(this.step.setFromAxisAngle(this.axis, this.speed * dt)).normalize();
    // The field's frame turns with the wind: a point is looked up where it was before the turn.
    field.uWind.value.setFromMatrix4(this.m4.makeRotationFromQuaternion(this.turn).transpose());
  }
}

/** The density field in GLSL (shared). Needs uTime declared before it. */
export const CLOUD_GLSL = /* glsl */ `
uniform mat3 uWind;
uniform float uCBase, uCTop, uCover, uCShadow;
uniform vec3 uCSun;
uniform vec4 uFront[${MAX_FRONTS}];
uniform vec4 uFrontK[${MAX_FRONTS}];
float clHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float clNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(clHash(i), clHash(i + vec3(1, 0, 0)), f.x), mix(clHash(i + vec3(0, 1, 0)), clHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(clHash(i + vec3(0, 0, 1)), clHash(i + vec3(1, 0, 1)), f.x), mix(clHash(i + vec3(0, 1, 1)), clHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
// The weather over a direction: coverage (fair weather or the fronts', the most of them) and darkness.
vec2 clWeather(vec3 d) {
  vec2 w = vec2(uCover, 0.0);
  for (int i = 0; i < ${MAX_FRONTS}; i++) {
    float k = smoothstep(uFront[i].w, uFrontK[i].z, dot(d, uFront[i].xyz));
    w = max(w, uFrontK[i].xy * k);
  }
  return w;
}
// Density (0..1) at a world point. detail: 0 = large and medium shapes (shadows, light), 1 = with the fine erosion.
float clDensity(vec3 p, float cover, float detail) {
  float r = length(p);
  float h = (r - uCBase) / (uCTop - uCBase);
  if (h <= 0.0 || h >= 1.0) return 0.0;
  vec3 q = uWind * p;
  // Large formations (groups and gaps), then the ragged shapes along their edges, slowly changing.
  float lo = clNoise(q * 0.15) * 0.62 + clNoise(q * 0.31 + 7.1) * 0.38;
  float mid = clNoise(q * 0.78 + vec3(0.0, uTime * 0.006, 0.0));
  // Regions of their own (world plan phase 11): here small scattered puffs, there bigger, fuller banks, so
  // the sky is never one size of cloud everywhere.
  float kind = clNoise(q * 0.07 + 3.3);
  float n = lo * mix(0.56, 0.8, kind) + mid * mix(0.44, 0.2, kind);
  // Coverage sets the threshold: sparse puffs at low cover, broad sheets when overcast.
  float thr = mix(0.66, 0.36, cover) + (0.5 - kind) * 0.08 * (1.0 - cover);
  // Flat-ish bases, rounded tops: higher up a cloud needs to be denser to be there.
  float d = n - thr - h * h * mix(0.2, 0.08, cover);
  d *= smoothstep(0.0, 0.14, h);
  if (d <= 0.0) return 0.0;
  if (detail > 0.0) d -= (clNoise(q * 2.4 - vec3(uTime * 0.01)) - 0.35) * 0.06 * (1.0 - smoothstep(0.0, 0.12, d));
  return clamp(d * 5.0, 0.0, 1.0);
}
// How much sunlight reaches a point under the clouds (1 clear .. 1 - uCShadow under thick cloud): the same field,
// looked up along the sun's direction through the layer.
float clShadow(vec3 p) {
  vec3 s = uCSun;
  float up = dot(normalize(p), s);
  if (up < -0.05) return 1.0;
  float b = dot(p, s), c0 = dot(p, p);
  float t0 = -b + sqrt(max(0.0, b * b - (c0 - uCBase * uCBase)));
  float t1 = -b + sqrt(max(0.0, b * b - (c0 - uCTop * uCTop)));
  vec2 w = clWeather(normalize(p + s * t0));
  float sum = 0.0;
  for (int i = 0; i < 3; i++) sum += clDensity(p + s * mix(t0, t1, (float(i) + 0.5) / 3.0), w.x, 0.0);
  float block = 1.0 - exp(-sum * (t1 - t0) / 3.0 * 1.4);
  return 1.0 - block * uCShadow * (1.0 + w.y * 0.5) * smoothstep(-0.05, 0.15, up);
}
`;

/**
 * Wind over the land (world generation plan, step 1): gusts roll along the wind across the ground, stronger on high
 * ground. For an instanced plant at `ip`: how hard it blows now (0..1.4), and the push in the plant's own space.
 */
export const GUST_GLSL = /* glsl */ `
float gustAt(vec3 ip) {
  vec3 wd = normalize(cross(vec3(${WIND_AXIS.join(', ')}), normalize(ip)) + vec3(1e-4));
  float wave = sin(dot(ip, wd) * 1.1 - uTime * 2.0 + sin(dot(ip, vec3(0.7, 0.3, 0.9))) * 2.0);
  return smoothstep(0.0, 1.0, wave) * (0.5 + 0.9 * smoothstep(0.1, 1.5, length(ip) - ${WORLD.radius.toFixed(1)}));
}
vec2 gustPush(vec3 ip, mat3 im) {
  vec3 wd = normalize(cross(vec3(${WIND_AXIS.join(', ')}), normalize(ip)) + vec3(1e-4));
  return normalize(wd * im).xz * gustAt(ip);
}
`;

/** Patch a standard material's shader (in its onBeforeCompile) so the sun's light is dimmed under the clouds. */
export function addCloudShade(s: THREE.WebGLProgramParametersWithUniforms, f: CloudField): void {
  Object.assign(s.uniforms, f);
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCloudP;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nvCloudP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvCloudP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
  const lights = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= clShadow( vCloudP );');
  s.fragmentShader = s.fragmentShader
    // Just before main, after every other patch's declarations (the water's own uTime among them).
    .replace('void main() {', (s.fragmentShader.includes('uniform float uTime;') ? '' : 'uniform float uTime;\n') + 'varying vec3 vCloudP;\n' + CLOUD_GLSL + 'void main() {')
    .replace('#include <lights_fragment_begin>', lights);
}

const VERT = 'varying vec2 vUv;\nvoid main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const MARCH = /* glsl */ `
#include <packing>
uniform float uTime;
${CLOUD_GLSL}
uniform sampler2D tDepth;
uniform mat4 uInvProj, uCamWorld;
uniform vec3 uCamPos, uMoon, uHaze;
uniform float uNear, uFar, uDensity, uReach, uGloom;
varying vec2 vUv;
vec2 clSphere(vec3 ro, vec3 rd, float r) {
  float b = dot(ro, rd), c = dot(ro, ro) - r * r, h = b * b - c;
  if (h < 0.0) return vec2(-1.0);
  h = sqrt(h);
  return vec2(-b - h, -b + h);
}
void main() {
  vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
  vec3 dv = normalize(v.xyz / v.w);
  vec3 rd = normalize((uCamWorld * vec4(dv, 0.0)).xyz), ro = uCamPos;
  // Where the scene in this pixel is (the clouds stop there): far for the sky.
  float z = texture2D(tDepth, vUv).x;
  float sceneT = z < 1.0 ? perspectiveDepthToViewZ(z, uNear, uFar) / dv.z : 1e9;
  vec2 top = clSphere(ro, rd, uCTop);
  if (top.y <= 0.0) { gl_FragColor = vec4(0.0); return; }
  float t0 = max(top.x, 0.0), t1 = top.y;
  vec2 bot = clSphere(ro, rd, uCBase);
  if (bot.y > 0.0) {
    if (length(ro) < uCBase) t0 = max(t0, bot.y);
    else if (bot.x > 0.0) t1 = min(t1, bot.x);
  }
  t1 = min(min(t1, sceneT), t0 + uReach);
  if (t1 <= t0) { gl_FragColor = vec4(0.0); return; }
  float dt = (t1 - t0) / float(${CLOUDS.steps});
  // A different start in each pixel hides the steps (the half-resolution upscale smooths the grain).
  float jit = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float T = 1.0, tSum = 0.0, aSum = 0.0;
  vec3 col = vec3(0.0);
  float mu = dot(rd, uCSun);
  // Forward scattering: a bright edge and glow when looking toward the sun through cloud.
  float g = 0.55, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / 12.566;
  float phase = 0.6 + hg * 5.0;
  for (int i = 0; i < ${CLOUDS.steps}; i++) {
    float t = t0 + (float(i) + jit) * dt;
    vec3 p = ro + rd * t;
    vec3 n = normalize(p);
    vec2 w = clWeather(n);
    float d = clDensity(p, w.x, 1.0);
    if (d > 0.002) {
      // Light through the cloud toward the sun: dark undersides and shaded interiors.
      float toward = clDensity(p + uCSun * 0.45, w.x, 0.0) + clDensity(p + uCSun * 1.3, w.x, 0.0) * 0.8;
      float sunT = exp(-toward * 1.5);
      float powder = 1.0 - exp(-d * 6.0);
      float h = clamp((length(p) - uCBase) / (uCTop - uCBase), 0.0, 1.0);
      // This cloud's own hour: the sun's height over it.
      float elev = dot(n, uCSun) + 0.05;
      float day = smoothstep(-0.12, 0.12, elev);
      float gold = day * (1.0 - smoothstep(0.12, 0.5, elev));
      float dusk = smoothstep(-0.3, -0.08, elev) * (1.0 - smoothstep(-0.02, 0.1, elev));
      vec3 sunCol = mix(vec3(1.0, 0.97, 0.92), vec3(1.0, 0.55, 0.34), gold);
      vec3 amb = mix(vec3(0.08, 0.1, 0.17), vec3(0.55, 0.64, 0.8), day);
      amb = mix(amb, vec3(0.48, 0.36, 0.6), dusk * 0.8);
      amb = mix(amb, vec3(0.78, 0.52, 0.58), gold * 0.4);
      vec3 L = sunCol * sunT * mix(0.55, 1.0, powder) * phase * day * 1.05 + amb * (0.45 + 0.55 * h);
      L += vec3(0.22, 0.27, 0.4) * (0.4 + 0.6 * smoothstep(-0.2, 0.6, dot(n, uMoon))) * (1.0 - day) * 0.45 * mix(0.6, 1.0, h);
      L *= (1.0 - w.y * 0.65) * (1.0 - uGloom);
      float a = 1.0 - exp(-d * dt * uDensity);
      col += T * a * L;
      tSum += T * a * t;
      aSum += T * a;
      T *= 1.0 - a;
      if (T < 0.03) break;
    }
  }
  float alpha = 1.0 - T;
  if (alpha < 0.002) { gl_FragColor = vec4(0.0); return; }
  // Far clouds melt into the haze, and the farthest fade away (no wall of white at the horizon).
  float tm = tSum / max(aSum, 1e-4);
  float far = 1.0 - exp(-tm / 38.0);
  col = mix(col, uHaze * alpha, far * 0.7);
  float fade = 1.0 - smoothstep(45.0, 75.0, tm);
  gl_FragColor = vec4(col, alpha) * fade;
}`;

const COMPOSE = /* glsl */ `
uniform sampler2D tCloud;
varying vec2 vUv;
void main() { gl_FragColor = texture2D(tCloud, vUv); }`;

/** Draws the clouds at half resolution and lays them over the finished scene (premultiplied alpha). */
export class CloudPass {
  private readonly target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly march: THREE.ShaderMaterial;
  private readonly compose: THREE.ShaderMaterial;
  private readonly quad: THREE.Mesh;
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  /** The colour far clouds fade into (the haze). */
  readonly haze = new THREE.Color();
  /** 0..1: the weather where you are greys the whole sky's clouds a little (under rain the far clouds read grey too). */
  gloom = 0;

  constructor(field: CloudField, moon: THREE.Vector3) {
    this.march = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: MARCH,
      uniforms: {
        ...field,
        tDepth: { value: null },
        uInvProj: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() },
        uMoon: { value: moon },
        uHaze: { value: this.haze },
        uNear: { value: 0.1 },
        uFar: { value: 1000 },
        uDensity: { value: CLOUDS.density },
        uReach: { value: CLOUDS.reach },
        uGloom: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    this.compose = new THREE.ShaderMaterial({
      vertexShader: VERT,
      fragmentShader: COMPOSE,
      uniforms: { tCloud: { value: this.target.texture } },
      depthTest: false,
      depthWrite: false,
      transparent: true,
      blending: THREE.CustomBlending,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.march);
    this.quad.frustumCulled = false;
  }

  setSize(w: number, h: number): void {
    this.target.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1));
  }

  /** March the clouds for this camera (the scene's depth stops them) and lay them over `onto`. */
  draw(r: THREE.WebGLRenderer, camera: THREE.PerspectiveCamera, depth: THREE.Texture, onto: THREE.WebGLRenderTarget): void {
    const u = this.march.uniforms;
    u.tDepth!.value = depth;
    (u.uInvProj!.value as THREE.Matrix4).copy(camera.projectionMatrixInverse);
    (u.uCamWorld!.value as THREE.Matrix4).copy(camera.matrixWorld);
    (u.uCamPos!.value as THREE.Vector3).setFromMatrixPosition(camera.matrixWorld);
    u.uGloom!.value = this.gloom;
    u.uNear!.value = camera.near;
    u.uFar!.value = camera.far;
    this.quad.material = this.march;
    r.setRenderTarget(this.target);
    r.render(this.quad, this.cam);
    this.quad.material = this.compose;
    r.setRenderTarget(onto);
    const auto = r.autoClear;
    r.autoClear = false;
    r.render(this.quad, this.cam);
    r.autoClear = auto;
  }

  dispose(): void {
    this.target.dispose();
    this.march.dispose();
    this.compose.dispose();
  }
}
