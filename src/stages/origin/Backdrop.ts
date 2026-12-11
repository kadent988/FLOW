/**
 * ORIGIN's background on the GPU: the same baked tiles of poured paint as the 2D look (PaintedOrigin),
 * but moved by fractions of a pixel (on the 2D canvas they moved in whole pixels, which showed as judder),
 * lit from the top left, with soft shadows between the layers and the zones' colours.
 *
 * Owner 2026-12-08 (proposals in the numbers): drifting caustic light pinned to the water, a soft pool of
 * light round the main cell (the focus), and a few seconds' crossfade when the tier's background changes.
 */
import { BufferImageSource, CanvasSource, Geometry, GlProgram, Mesh, Shader, Texture } from 'pixi.js';
import type { Rgb } from '../../core/painting/Palette.js';
import { currentLook } from '../../core/rendering/Style.js';
import { LOOK } from './LookConfig.js';
import { SCREEN_VERT } from './liquid/LiquidShaders.js';
import type { BackdropLayer } from './PaintedOrigin.js';

/** Zone strengths on a grid pinned to the world. */
export interface ZoneGrid {
  /** RGBA bytes: light, dark, toxic, unused. */
  data: Uint8Array;
  width: number;
  height: number;
  /** World rectangle the grid covers. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The "Background" style's usual inks: deep, ink, thin (a cyanotype's blues). */
export const CYAN_INKS: readonly (readonly [number, number, number])[] = [[0.03, 0.065, 0.15], [0.094, 0.227, 0.463], [0.4, 0.53, 0.72]];

/** Caustic light: how strong, its colour, its cell size (CSS px) and how fast it drifts. */
export const CAUSTICS = { amount: 0.09, colour: [0.85, 0.95, 1] as Rgb, period: 700, speed: 0.35 };
/** Tiny drifting particles in three depths (with the layers' parallax): how many per tile side, and how bright. */
export const SPECKS = { amount: 0.5 };

/** The light round the main cell: its reach (times the cell's radius, at least a share of the screen) and how much the rest dims. */
export const FOCUS = { reach: 7, minShare: 0.2, dim: 0.22, glow: 0.05 };

/**
 * The "Background" style (owner 2026-12-08: "the cyanotype only in the background, and much more subtle"):
 * the water retinted as a dark cyanotype, deep Prussian blue with a patchy density and grain, its brightness
 * kept; toxic water tea-toned brown, dark water deeper, light water paler. `amount` of it over the normal
 * look. Proposal numbers.
 */
export const CYAN_BACKGROUND = { amount: 0.6 };

/**
 * The full Cyanotype style's background (owner 2026-12-08, second pass): the water printed straight onto
 * cream paper, its brighter paint taking the blue ink so the background pictures stay readable, with only a
 * light density and grain; dark water on a slightly darker blue sheet, toxic water on a slightly green one.
 * `ink`: how dark the brightest paint prints; `gain`: how quickly paint brightness turns to ink. Proposals.
 */
export const CYAN_PRINT = { ink: 0.82, gain: 3.2, texture: 0.1 };

export interface BackdropFrame {
  layers: readonly BackdropLayer[];
  /** The previous tier's layers while it fades out (amount 1 = all old), or null. */
  fade: { layers: readonly BackdropLayer[]; amount: number } | null;
  /** The main cell in world units (null: no focus). */
  focus: { x: number; y: number; r: number } | null;
  time: number;
  veil: Rgb;
  veilAmount: number;
  /** The "Background" style's three inks (deep, ink, thin; 0..1), when not the usual blues (a boss's own, boss update 2). */
  inks?: readonly (readonly [number, number, number])[];
  /** The light's colour, when not the usual one (a boss's own light, boss update 2). */
  light?: readonly [number, number, number];
  /** null = no zones (opening, ending). */
  zones: ZoneGrid | null;
}

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uFar, uMid, uNear, uFar2, uMid2, uNear2, uZones;
uniform vec4 uAt0, uAt1, uAt2, uAt3, uAt4, uAt5; // x, y of the tile's corner, its size on screen (pixels), shadow offset
uniform vec4 uCaus, uCausCol, uFocus;
uniform float uFade, uSpecks, uTime, uCyan, uPrint;
uniform vec3 uDeep, uInk, uThin;
uniform vec3 uPrintLook;
uniform vec4 uVeil, uZoneRect, uLight, uLightZone, uDarkZone, uToxicZone;
uniform vec2 uRes;
uniform float uSat, uShadow;
in vec2 vPos;
out vec4 outColour;

vec2 at(vec4 t, vec2 p) { return (p - t.xy) / t.z; }
/** A layer over what is behind it, with a soft shadow thrown to the lower right. */
vec3 over(vec3 col, sampler2D layer, vec4 t) {
  float s = textureLod(layer, at(t, vPos - vec2(0.7, 1.0) * t.w), 4.0).a;
  col *= 1.0 - uShadow * s;
  vec4 c = texture(layer, at(t, vPos));
  return c.rgb + col * (1.0 - c.a);
}

/** Soft rippling light like sunlight through a moving surface (the well-known tileable water caustic,
 * after Dave Hoskins): p repeats every 1 (uCaus.z pixels), so the offset can be wrapped without a seam. */
float caustic(vec2 uv, float time) {
  vec2 p = mod(uv * 6.2831853, 6.2831853) - 250.0;
  vec2 i = p;
  float c = 1.0;
  float inten = 0.005;
  for (int n = 0; n < 4; n++) {
    float t = time * (1.0 - (3.5 / float(n + 1)));
    i = p + vec2(cos(t - i.x) + sin(t + i.y), sin(t - i.y) + cos(t + i.x));
    c += 1.0 / length(vec2(p.x / (sin(i.x + t) / inten), p.y / (cos(i.y + t) / inten)));
  }
  c /= 4.0;
  c = 1.17 - pow(c, 1.4);
  return pow(abs(c), 8.0);
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
/** Tiny particles riding a layer: one chance per grid cell (n cells across a tile, so they repeat with it),
 * each wobbling slowly round its spot. */
float specks(vec4 t, float n, float size, float t0) {
  vec2 local = (vPos - t.xy) / t.z * n;
  vec2 cellIdx = floor(local);
  float acc = 0.0;
  for (int dy = -1; dy <= 1; dy++) for (int dx = -1; dx <= 1; dx++) {
    vec2 id = cellIdx + vec2(float(dx), float(dy));
    vec2 key = mod(id, n);
    float h = hash(key);
    if (h > 0.45) continue;
    vec2 spot = id + vec2(hash(key + 3.1), hash(key + 7.7));
    spot += 0.35 * vec2(sin(t0 * (0.3 + h) + h * 40.0), cos(t0 * (0.25 + h) + h * 23.0));
    float d = length(local - spot) * t.z / n;
    float s = size * (0.6 + h * 1.6);
    acc += smoothstep(s, s * 0.2, d) * (0.4 + 1.3 * hash(key + 1.3));
  }
  return acc;
}

void main() {
  vec3 col = texture(uFar, at(uAt0, vPos)).rgb;
  col = over(col, uMid, uAt1);
  col = over(col, uNear, uAt2);
  if (uFade > 0.001) {
    vec3 old = texture(uFar2, at(uAt3, vPos)).rgb;
    old = over(old, uMid2, uAt4);
    old = over(old, uNear2, uAt5);
    col = mix(col, old, uFade);
  }
  col = mix(col, uVeil.rgb, uVeil.a);
  float g = dot(col, vec3(0.3, 0.59, 0.11));
  col = max(vec3(0.0), mix(vec3(g), col, uSat));

  vec2 uv = vPos / uRes;
  vec2 fromLight = (uv - vec2(0.22, -0.12)) * vec2(uRes.x / uRes.y, 1.0);
  float lit = exp(-1.1 * dot(fromLight, fromLight));

  vec3 z = texture(uZones, uv * uZoneRect.zw + uZoneRect.xy).rgb;
  col *= mix(1.0, uLightZone.a, z.r);
  col += uLightZone.rgb * z.r * (0.55 + 0.75 * lit);
  col *= mix(vec3(1.0), uDarkZone.rgb, z.g);
  g = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, uToxicZone.rgb * (g * 1.1 + 0.015), uToxicZone.a * z.b);

  col += uLight.rgb * lit * (1.0 + 0.5 * z.r) * (1.0 - 0.65 * z.g) * mix(vec3(1.0), vec3(1.1, 1.0, 0.3), z.b);
  col *= 1.0 - uLight.a * smoothstep(0.35, 1.35, length(fromLight * vec2(0.62, 1.0)));

  // The focus: the water round the main cell a touch brighter, the rest a little dimmer.
  float near = 1.0;
  if (uFocus.z > 0.0) {
    float d = length(vPos - uFocus.xy) / uFocus.z;
    near = 1.0 - smoothstep(0.35, 1.6, d);
    col *= 1.0 - uFocus.w * (1.0 - near);
    col += uCausCol.rgb * 0.05 * near * near;
  }
  // Caustics, a little stronger in light water and near you, weaker in dark water.
  // Tiny particles at three depths, nearer ones bigger and brighter.
  float px = uRes.y / 900.0;
  float sp = specks(uAt0, 40.0, 0.9 * px, uTime) * 0.35 + specks(uAt1, 24.0, 1.4 * px, uTime * 1.2) * 0.6 + specks(uAt2, 14.0, 2.2 * px, uTime * 1.4);
  col += uCausCol.rgb * uSpecks * 0.12 * sp * (0.7 + 0.3 * near);
  float c = caustic((vPos - uCaus.xy) / uCaus.z, uCaus.w);
  col += uCausCol.rgb * uCausCol.a * c * (0.6 + 0.4 * near) * (1.0 + 0.8 * z.r) * (1.0 - 0.6 * z.g);
  if (uPrint > 0.5) {
    // The full Cyanotype style: a photogram of the water on paper.
    float s = uRes.y / 1400.0;
    float dens = 0.6 * vnoise(vPos / (90.0 * s)) + 0.4 * vnoise(vPos / (26.0 * s) + 17.0);
    float gr = hash(floor(vPos) + floor(uTime * 4.0) * 17.31);
    // Dark water was darkened above; undo that here so its pictures print as clearly as elsewhere.
    float L = dot(col, vec3(0.3, 0.59, 0.11)) / mix(1.0, 0.55, z.g);
    float t = clamp((L - 0.06) * uPrintLook.y + (dens - 0.5) * uPrintLook.z + (gr - 0.5) * 0.04, 0.0, 1.0);
    vec3 paper = vec3(0.925, 0.906, 0.847) * (0.975 + 0.04 * vnoise(vPos / (140.0 * s) + 93.0));
    paper = mix(paper, vec3(0.72, 0.79, 0.9), 0.8 * z.g);
    paper = mix(paper, vec3(0.83, 0.89, 0.74), 0.8 * z.b);
    paper = min(vec3(1.0), paper * (1.0 + 0.04 * z.r));
    vec3 ink = mix(vec3(0.4, 0.53, 0.72), vec3(0.094, 0.227, 0.463), t);
    ink = mix(ink, vec3(0.07, 0.15, 0.33), 0.5 * z.g);
    ink = mix(ink, vec3(0.22, 0.34, 0.2), 0.6 * z.b);
    col = mix(paper, ink, t * uPrintLook.x);
  } else if (uCyan > 0.0) {
    // The "Background" style: a dark cyanotype of the same water, its brightness kept.
    float s = uRes.y / 1400.0;
    float dens = 0.6 * vnoise(vPos / (90.0 * s)) + 0.4 * vnoise(vPos / (26.0 * s) + 17.0);
    float gr = hash(floor(vPos) + floor(uTime * 4.0) * 17.31);
    float L = dot(col, vec3(0.3, 0.59, 0.11));
    float t = clamp(L * 2.6 + (dens - 0.5) * 0.2 + (gr - 0.5) * 0.05, 0.0, 1.0);
    vec3 deep = uDeep;
    vec3 ink = uInk;
    vec3 thin = uThin;
    vec3 cy = t < 0.5 ? mix(deep, ink, t * 2.0) : mix(ink, thin, t * 2.0 - 1.0);
    cy = mix(cy, mix(vec3(0.08, 0.06, 0.03), vec3(0.46, 0.35, 0.17), t), 0.85 * z.b);
    cy *= 1.0 - 0.4 * z.g;
    cy = mix(cy, cy * 1.15 + 0.02, z.r);
    col = mix(col, cy, uCyan);
  }
  outColour = vec4(col, 1.0);
}`;

type Uniforms = Record<string, Float32Array | number>;

export class BackdropLayerView {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly sources = new WeakMap<HTMLCanvasElement, CanvasSource>();
  private zones: BufferImageSource | null = null;
  private readonly noZones = new BufferImageSource({ resource: new Uint8Array([0, 0, 0, 255]), width: 1, height: 1, alphaMode: 'no-premultiply-alpha' });

  constructor() {
    const v4 = (): { value: Float32Array; type: 'vec4<f32>' } => ({ value: new Float32Array(4), type: 'vec4<f32>' });
    const blank = Texture.EMPTY.source;
    this.mesh = new Mesh({
      geometry: new Geometry({ attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } }, indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]) }),
      shader: new Shader({
        glProgram: GlProgram.from({ name: 'origin-backdrop', vertex: SCREEN_VERT, fragment: FRAG }),
        resources: {
          uFar: blank,
          uMid: blank,
          uNear: blank,
          uFar2: blank,
          uMid2: blank,
          uNear2: blank,
          uZones: this.noZones,
          u: {
            uAt0: v4(),
            uAt1: v4(),
            uAt2: v4(),
            uAt3: v4(),
            uAt4: v4(),
            uAt5: v4(),
            uCaus: v4(),
            uCausCol: v4(),
            uFocus: v4(),
            uFade: { value: 0, type: 'f32' },
            uSpecks: { value: 0, type: 'f32' },
            uTime: { value: 0, type: 'f32' },
            uCyan: { value: 0, type: 'f32' },
            uDeep: { value: new Float32Array(3), type: 'vec3<f32>' },
            uInk: { value: new Float32Array(3), type: 'vec3<f32>' },
            uThin: { value: new Float32Array(3), type: 'vec3<f32>' },
            uPrint: { value: 0, type: 'f32' },
            uPrintLook: { value: new Float32Array(3), type: 'vec3<f32>' },
            uVeil: v4(),
            uZoneRect: v4(),
            uLight: v4(),
            uLightZone: v4(),
            uDarkZone: v4(),
            uToxicZone: v4(),
            uRes: { value: new Float32Array(2), type: 'vec2<f32>' },
            uSat: { value: 1, type: 'f32' },
            uShadow: { value: 0, type: 'f32' },
          },
        },
      }),
    });
  }

  /** A baked tile as a repeating texture (uploaded once). */
  private tile(canvas: HTMLCanvasElement): CanvasSource {
    let s = this.sources.get(canvas);
    if (!s) {
      s = new CanvasSource({ resource: canvas, resolution: 1, autoDensity: false, scaleMode: 'linear', mipmapFilter: 'linear', addressMode: 'repeat', autoGenerateMipmaps: true });
      this.sources.set(canvas, s);
    }
    return s;
  }

  /** `view`: camera in world units, zoom in device pixels, screen centre in device pixels. */
  prepare(f: BackdropFrame, view: { camX: number; camY: number; zoom: number; cx: number; cy: number; width: number; height: number }, pixelRatio: number): void {
    const res = this.mesh.shader!.resources;
    const u = res.u.uniforms as Uniforms;
    const names = ['uFar', 'uMid', 'uNear', 'uFar2', 'uMid2', 'uNear2'] as const;
    const put = (layers: readonly BackdropLayer[], from: number): void => {
      for (const [k, l] of layers.entries()) {
        const i = from + k;
        const src = this.tile(l.canvas);
        if (res[names[i]!] !== src) res[names[i]!] = src;
        // Wrapped here, where numbers are exact: far from the start the GPU's would not be.
        const wrap = (v: number): number => v - Math.floor(v / l.size) * l.size;
        (u[`uAt${i}`] as Float32Array).set([wrap(l.x), wrap(l.y), l.size, (10 + 8 * k) * pixelRatio]);
      }
    };
    put(f.layers, 0);
    if (f.fade && f.fade.amount > 0.001) put(f.fade.layers, 3);
    u.uFade = f.fade ? f.fade.amount : 0;
    u.uSpecks = SPECKS.amount;
    u.uTime = f.time % 1000;
    u.uCyan = currentLook() === 'background' ? CYAN_BACKGROUND.amount : 0;
    const inks = f.inks ?? CYAN_INKS;
    (u.uDeep as Float32Array).set(inks[0] ?? [0, 0, 0]);
    (u.uInk as Float32Array).set(inks[1] ?? [0, 0, 0]);
    (u.uThin as Float32Array).set(inks[2] ?? [0, 0, 0]);
    u.uPrint = currentLook() === 'cyanotype' ? 1 : 0;
    (u.uPrintLook as Float32Array).set([CYAN_PRINT.ink, CYAN_PRINT.gain, CYAN_PRINT.texture]);
    // Caustics drift with the middle layer (so they sit in the water) and slowly on their own.
    const mid = f.layers[1] ?? f.layers[0];
    const P = CAUSTICS.period * pixelRatio;
    const w = (v: number): number => v - Math.floor(v / P) * P;
    (u.uCaus as Float32Array).set([mid ? w(mid.x) : 0, mid ? w(mid.y) : 0, P, (f.time * CAUSTICS.speed) % 10000]);
    (u.uCausCol as Float32Array).set([...CAUSTICS.colour, CAUSTICS.amount]);
    if (f.focus) {
      const sx = view.cx + (f.focus.x - view.camX) * view.zoom;
      const sy = view.cy + (f.focus.y - view.camY) * view.zoom;
      const r = Math.max(f.focus.r * view.zoom * FOCUS.reach, Math.min(view.width, view.height) * FOCUS.minShare);
      (u.uFocus as Float32Array).set([sx, sy, r, FOCUS.dim]);
    } else (u.uFocus as Float32Array).set([0, 0, 0, 0]);
    (u.uVeil as Float32Array).set([f.veil[0] / 255, f.veil[1] / 255, f.veil[2] / 255, f.veilAmount]);
    (u.uRes as Float32Array).set([view.width, view.height]);
    u.uSat = LOOK.saturation;
    u.uShadow = LOOK.layerShadow;
    (u.uLight as Float32Array).set([...(f.light ?? LOOK.light), LOOK.falloff]);
    (u.uLightZone as Float32Array).set([...LOOK.lightZone, LOOK.lightLift]);
    (u.uDarkZone as Float32Array).set([...LOOK.darkZone, 1]);
    (u.uToxicZone as Float32Array).set([...LOOK.toxicZone, LOOK.toxicMix]);
    const z = f.zones;
    if (!z) {
      if (res.uZones !== this.noZones) res.uZones = this.noZones;
      return;
    }
    if (!this.zones || this.zones.resource !== z.data) {
      this.zones?.destroy();
      this.zones = new BufferImageSource({ resource: z.data, width: z.width, height: z.height, scaleMode: 'linear', addressMode: 'clamp-to-edge', alphaMode: 'no-premultiply-alpha' });
    } else this.zones.update();
    if (res.uZones !== this.zones) res.uZones = this.zones;
    const left = view.camX - view.cx / view.zoom;
    const top = view.camY - view.cy / view.zoom;
    (u.uZoneRect as Float32Array).set([(left - z.x) / z.w, (top - z.y) / z.h, view.width / view.zoom / z.w, view.height / view.zoom / z.h]);
  }
}
