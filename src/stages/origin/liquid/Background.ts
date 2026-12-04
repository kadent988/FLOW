/**
 * ORIGIN's living background (visual upgrade build step 3): a flowing shader in place of the baked pour
 * tiles. Three layers of poured paint at different depths (parallax), each slowly flowing and folding
 * over itself, in the background design's blues; the zones (light, dark, toxic) tint it, read from a
 * small map the stage draws. Every number is a proposal.
 */
import { CanvasSource, Geometry, GlProgram, Mesh, Shader, Texture } from 'pixi.js';
import type { PourDesign } from '../../../core/painting/CellDesign.js';
import { SCREEN_VERT } from './LiquidShaders.js';

export interface BackgroundFrame {
  /** Camera centre (world units), screen units per world unit (CSS px), device pixels per CSS pixel. */
  camX: number;
  camY: number;
  scale: number;
  pixelRatio: number;
  /** Device pixels. */
  width: number;
  height: number;
  time: number;
  /** <1 during the ending's pull-out: the layers shrink toward the centre, far ones less. */
  shrink: number;
  pour: PourDesign;
  /** Small map of the zones round the camera (r = light, g = dark, b = toxic), covering 1.1x the screen; null = no zones. */
  zones: HTMLCanvasElement | null;
}

const FRAG = `#version 300 es
precision highp float;
uniform vec2 uRes;
uniform vec2 uCam;
uniform float uScale, uPx, uTime, uShrink, uZonesOn, uSeed;
uniform vec3 uBase, uC0, uC1, uC2, uC3, uC4, uC5, uLace;
uniform sampler2D uZones;
in vec2 vPos;
out vec4 outColour;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.55;
  for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.48; }
  return s;
}
vec3 pickOne(float k) {
  int i = int(mod(k, 6.0));
  return i == 0 ? uC0 : i == 1 ? uC1 : i == 2 ? uC2 : i == 3 ? uC3 : i == 4 ? uC4 : uC5;
}
// Colours blend into each other, so there are no hard seams inside a pour.
vec3 pick(float k) {
  float x = fract(k) * 6.0;
  float i = floor(x);
  return mix(pickOne(i), pickOne(i + 1.0), smoothstep(0.2, 0.8, fract(x)));
}

// One layer of poured paint: blobs from folded, slowly flowing noise, each blob its own colour, with
// a soft brush edge and (near layers) a thin lace of lighter paint along some edges.
vec3 layer(vec3 col, vec2 p, float size, float speed, float amount, float level, float lace, float seed) {
  vec2 q = p / size;
  float t = uTime * speed;
  vec2 flow = vec2(fbm(q * 0.7 + vec2(t, -t * 0.6) + seed), fbm(q * 0.7 + vec2(-t * 0.5, t * 0.8) + seed + 9.0));
  vec2 w = q + (flow - 0.5) * 1.6;
  float n = fbm(w + seed * 3.0);
  float edge = 0.035 + 0.02 * vnoise(q * 6.0);
  float m = smoothstep(level - edge, level + edge, n);
  // Which colour: from a coarse, warped noise, so neighbouring blobs differ.
  vec3 paint = pick(vnoise(w * 0.9 + seed * 5.0) * 1.7 + seed);
  paint *= 0.9 + 0.2 * fbm(w * 4.0);
  col = mix(col, paint, m * amount);
  if (lace > 0.0) {
    float band = 1.0 - smoothstep(0.0, edge * 0.9, abs(n - level - edge * 1.4));
    float some = smoothstep(0.55, 0.7, vnoise(q * 1.3 + seed + 40.0));
    col = mix(col, uLace, band * some * lace);
  }
  return col;
}

void main() {
  vec2 css = vPos / uPx;
  vec2 centre = uRes / uPx * 0.5;
  vec3 col = uBase;
  // Far, middle, near: [parallax, size (screen units), flow speed, cover, level, lace].
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float parallax = i == 0 ? 0.12 : i == 1 ? 0.24 : 0.4;
    float size = (i == 0 ? 900.0 : i == 1 ? 560.0 : 380.0) * uScale;
    float f = uShrink >= 1.0 ? 1.0 : pow(max(1e-3, uShrink), 0.35 + 0.2 * fi);
    vec2 p = (css - centre) / f + uCam * parallax;
    col = layer(col, p, size, 0.018 + 0.012 * fi, i == 0 ? 0.85 : i == 1 ? 0.75 : 0.6, i == 2 ? 0.62 : 0.55, i == 2 ? 0.55 : 0.0, uSeed + fi * 13.7);
  }
  // Zones: dark -> deep blue, toxic -> murky green (multiply); light -> pale glow (screen). Same as the 2D look.
  if (uZonesOn > 0.5) {
    vec2 uv = (vPos / uRes - 0.5) / 1.1 + 0.5;
    vec3 z = texture(uZones, uv).rgb;
    vec3 mul = vec3(1.0) - z.g * vec3(140.0, 125.0, 70.0) / 255.0 - z.b * vec3(120.0, 55.0, 170.0) / 255.0;
    col *= mul;
    vec3 glow = (z.r * vec3(48.0, 62.0, 60.0) + z.b * vec3(20.0, 34.0, 0.0)) / 255.0;
    col = 1.0 - (1.0 - col) * (1.0 - glow);
  }
  col *= 0.86;
  // Grain, pinned to the screen pixel.
  col *= 1.0 + (hash(floor(vPos) + 0.5) - 0.5) * 0.08;
  outColour = vec4(col, 1.0);
}`;

const rgb = (c: readonly number[]): Float32Array => new Float32Array([(c[0] ?? 0) / 255, (c[1] ?? 0) / 255, (c[2] ?? 0) / 255]);

export class BackgroundLayer {
  readonly view: Mesh<Geometry, Shader>;
  private zoneSource: CanvasSource | null = null;
  private zoneCanvas: HTMLCanvasElement | null = null;
  private readonly blank = Texture.WHITE.source;
  private readonly shader: Shader;

  constructor() {
    const f32 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });
    const v3 = (): { value: Float32Array; type: 'vec3<f32>' } => ({ value: new Float32Array(3), type: 'vec3<f32>' });
    const u = {
      uRes: { value: new Float32Array(2), type: 'vec2<f32>' },
      uCam: { value: new Float32Array(2), type: 'vec2<f32>' },
      uScale: f32(1),
      uPx: f32(1),
      uTime: f32(0),
      uShrink: f32(1),
      uZonesOn: f32(0),
      uSeed: f32(0),
      uBase: v3(),
      uC0: v3(),
      uC1: v3(),
      uC2: v3(),
      uC3: v3(),
      uC4: v3(),
      uC5: v3(),
      uLace: v3(),
    };
    this.shader = new Shader({ glProgram: GlProgram.from({ name: 'origin-background', vertex: SCREEN_VERT, fragment: FRAG }), resources: { uZones: this.blank, u } });
    const geometry = new Geometry({ attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } }, indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]) });
    this.view = new Mesh({ geometry, shader: this.shader });
  }

  update(f: BackgroundFrame): void {
    const u = this.shader.resources.u.uniforms as Record<string, number | Float32Array>;
    (u.uRes as Float32Array).set([f.width, f.height]);
    // Kept small so float precision holds far from the start (the pattern repeats only every 100k units).
    (u.uCam as Float32Array).set([f.camX % 100000, f.camY % 100000]);
    u.uScale = f.scale;
    u.uPx = f.pixelRatio;
    u.uTime = f.time % 10000;
    u.uShrink = f.shrink;
    u.uSeed = (f.pour.seed % 1000) * 0.137;
    (u.uBase as Float32Array).set(rgb(f.pour.base));
    const cs = f.pour.colours;
    for (let i = 0; i < 6; i++) (u[`uC${i}`] as Float32Array).set(rgb(cs[i % cs.length] ?? f.pour.base));
    (u.uLace as Float32Array).set(rgb(f.pour.lace[0] ?? [255, 255, 255]));
    u.uZonesOn = f.zones ? 1 : 0;
    if (f.zones) {
      if (this.zoneCanvas !== f.zones || !this.zoneSource || this.zoneSource.pixelWidth !== f.zones.width || this.zoneSource.pixelHeight !== f.zones.height) {
        this.zoneSource?.destroy();
        this.zoneCanvas = f.zones;
        this.zoneSource = new CanvasSource({ resource: f.zones, resolution: 1, autoDensity: false, scaleMode: 'linear' });
        this.shader.resources.uZones = this.zoneSource;
      } else this.zoneSource.update();
    }
  }
}
