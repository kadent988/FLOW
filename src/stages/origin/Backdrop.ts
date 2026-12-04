/**
 * ORIGIN's background on the GPU: the same baked tiles of poured paint as the 2D look (PaintedOrigin),
 * but moved by fractions of a pixel (on the 2D canvas they moved in whole pixels, which showed as judder),
 * lit from the top left, with soft shadows between the layers and the zones' colours.
 */
import { BufferImageSource, CanvasSource, Geometry, GlProgram, Mesh, Shader, Texture } from 'pixi.js';
import type { Rgb } from '../../core/painting/Palette.js';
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

export interface BackdropFrame {
  layers: readonly BackdropLayer[];
  veil: Rgb;
  veilAmount: number;
  /** null = no zones (opening, ending). */
  zones: ZoneGrid | null;
}

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uFar, uMid, uNear, uZones;
uniform vec4 uAt0, uAt1, uAt2; // x, y of the tile's corner, its size on screen (pixels), shadow offset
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

void main() {
  vec3 col = texture(uFar, at(uAt0, vPos)).rgb;
  col = over(col, uMid, uAt1);
  col = over(col, uNear, uAt2);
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
          uZones: this.noZones,
          u: {
            uAt0: v4(),
            uAt1: v4(),
            uAt2: v4(),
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
    const names = ['uFar', 'uMid', 'uNear'] as const;
    for (const [i, l] of f.layers.entries()) {
      const src = this.tile(l.canvas);
      if (res[names[i]!] !== src) res[names[i]!] = src;
      // Wrapped here, where numbers are exact: far from the start the GPU's would not be.
      const wrap = (v: number): number => v - Math.floor(v / l.size) * l.size;
      (u[`uAt${i}`] as Float32Array).set([wrap(l.x), wrap(l.y), l.size, (10 + 8 * i) * pixelRatio]);
    }
    (u.uVeil as Float32Array).set([f.veil[0] / 255, f.veil[1] / 255, f.veil[2] / 255, f.veilAmount]);
    (u.uRes as Float32Array).set([view.width, view.height]);
    u.uSat = LOOK.saturation;
    u.uShadow = LOOK.layerShadow;
    (u.uLight as Float32Array).set([...LOOK.light, LOOK.falloff]);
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
