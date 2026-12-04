/** Draws FxBatch's shapes and wakes with PixiJS: one instanced draw each, every shape worked out in the shader. */
import { Buffer, BufferUsage, Geometry, GlProgram, Mesh, Shader } from 'pixi.js';
import { FX, FX_STRIDE, WAKE_STRIDE, type FxBatch, type WakeBatch } from './FxBatch.js';
import type { View } from './liquid/LiquidPack.js';

const VERT = `#version 300 es
in vec2 aPosition;
in vec4 aBox, aShape, aColour;
uniform mat3 uProjectionMatrix;
uniform vec3 uView; // screen centre, zoom
out vec2 vUv;       // -1..1 over the shape's own box (a little more: room for a smooth edge)
flat out vec2 vHalf;  // half the box, in pixels
flat out vec3 vShape; // kind, p0, p1
flat out vec4 vColour;
void main() {
  float along = max(length(aBox.zw), 1e-5);
  vec2 dir = aBox.zw / along;
  vec2 size = vec2(along, aShape.x) * uView.z;
  vec2 uv = (aPosition * 2.0 - 1.0) * (1.0 + 1.5 / max(size, vec2(0.05)));
  vec2 p = uv * size;
  vec2 at = uView.xy + aBox.xy * uView.z + dir * p.x + vec2(-dir.y, dir.x) * p.y;
  vUv = uv;
  vHalf = size;
  vShape = aShape.yzw;
  vColour = aColour;
  gl_Position = vec4((uProjectionMatrix * vec3(at, 1.0)).xy, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
flat in vec2 vHalf;
flat in vec3 vShape;
flat in vec4 vColour;
out vec4 outColour;
const float TAU = 6.2831853;

/** 1 inside, 0 outside, smooth over a pixel; d = pixels outside the edge. */
float cover(float d) { return clamp(0.5 - d, 0.0, 1.0); }
vec4 over(vec4 under, vec3 c, float a) { return vec4(c * a, a) + under * (1.0 - a); }

void main() {
  int kind = int(vShape.x + 0.5);
  float p0 = vShape.y, p1 = vShape.z;
  vec2 px = vUv * vHalf;
  vec3 c = vColour.rgb;
  float a = 0.0;
  if (kind == ${FX.soft}) {
    float m = max(0.0, 1.0 - dot(vUv, vUv));
    a = m * sqrt(m) * vColour.a;
  } else if (kind == ${FX.disc}) {
    float r = vHalf.x / p0, l = length(px);
    // Never smaller than a pixel: fainter instead, so it does not flicker as it moves.
    float R = max(r, 0.75);
    a = cover(l - R) * (r * r) / (R * R);
    if (p1 > 0.0) {
      float h = max(0.0, 1.0 - length(vUv));
      a = max(a, p1 * h * h * 1.3);
      c = mix(c, vec3(1.0), 0.35);
    }
    a *= vColour.a;
  } else if (kind == ${FX.streak}) {
    float u = clamp(vUv.x * 0.5 + 0.5, 0.0, 1.0);
    float u4 = u * u * u * u, u8 = u4 * u4;
    float w = max(0.04, 0.95 * pow(u, 0.7) * sqrt(max(0.0, 1.0 - u8 * u4)));
    float v = vUv.y / w;
    a = u * sqrt(u) * max(0.0, 1.0 - v * v) * vColour.a;
  } else if (kind == ${FX.drop}) {
    float r = vHalf.y, head = vHalf.x - r;
    if (px.x > head) a = cover(length(px - vec2(head, 0.0)) - r);
    else {
      float u = clamp((px.x + vHalf.x) / max(head + vHalf.x, 1e-3), 0.0, 1.0);
      a = cover(abs(px.y) - r * u * sqrt(u)) * step(-vHalf.x, px.x);
    }
    a *= vColour.a;
  } else if (kind == ${FX.ring}) {
    float width = fract(p0) * vHalf.x, radius = floor(p0) * 0.001 * vHalf.x;
    float seed = floor(p1), t = fract(p1);
    float ang = atan(px.y, px.x);
    float n = 0.3 * sin(3.0 * ang + seed) + 0.32 * sin(5.0 * ang + seed * 2.1) + 0.25 * sin(8.0 * ang - seed * 1.3);
    float rr = radius * (1.0 + 0.03 * sin(2.0 * ang + seed * 0.7) + 0.02 * sin(5.0 * ang - seed));
    float thin = pow(max(1e-4, 1.0 - t), 1.3);
    float w = 0.8 * (width * thin * (0.66 + 0.6 * n) - width * 0.3 * t);
    a = cover(abs(length(px) - rr) - w) * smoothstep(0.0, 0.6, w) * vColour.a;
  } else if (kind == ${FX.food}) {
    vec2 q = vUv * 1.4;
    float s = vHalf.x / 1.4;
    float ang = atan(q.y, q.x);
    float w = 1.0 + 0.07 * sin(3.0 * ang + p1) + 0.05 * sin(5.0 * ang - p1 * 1.3) + 0.03 * sin(2.0 * ang + p1 * 0.6);
    vec3 body = vec3(floor(p0 / 65536.0), floor(mod(p0, 65536.0) / 256.0), mod(p0, 256.0)) / 255.0;
    vec2 light = vec2(-0.38, -0.42);
    vec4 o = vec4(0.0);
    o = over(o, vec3(0.04, 0.07, 0.2), 0.45 * cover((length(q - vec2(0.08, 0.12)) - 1.14 * w) * s));
    o = over(o, c, cover((length(q) - w) * s));
    o = over(o, mix(c, body, 0.5), 0.85 * cover((length(q - light * 0.3) - 0.66 * w) * s));
    vec2 h = q - light * 0.65;
    h = vec2(h.x * 0.76 - h.y * 0.64, h.x * 0.64 + h.y * 0.76);
    o = over(o, mix(body, vec3(1.0), 0.35), 0.9 * cover((length(h / vec2(0.24, 0.36)) - 1.0) * 0.28 * s));
    outColour = o * vColour.a;
    return;
  } else if (kind == ${FX.line}) {
    float r = max(vHalf.y, 0.6);
    a = cover(length(vec2(max(abs(px.x) - (vHalf.x - vHalf.y), 0.0), px.y)) - r) * vColour.a * min(1.0, vHalf.y / r);
  } else if (kind == ${FX.thread}) {
    // vHalf.y = 2.4 sizes: room for the wave and the beads.
    float size = vHalf.y / 2.4;
    float u = clamp(vUv.x * 0.5 + 0.5, 0.0, 1.0);
    float gap = size * (3.5 + 5.0 * (1.0 - p0));
    float along = px.x + vHalf.x;
    float at = (floor(along / gap) + 0.5) * gap;
    float f = at / (2.0 * vHalf.x);
    float wave = sin(f * 9.0 + p1) * size * 1.5 * sin(clamp(f, 0.0, 1.0) * 3.14159);
    float r = size * 0.5 * (0.7 + 0.7 * p0);
    float R = max(r, 0.75);
    a = cover(length(vec2(along - at, px.y - wave)) - R) * (r * r) / (R * R) * vColour.a * step(0.0, u * (1.0 - u));
  } else if (kind == ${FX.circle}) {
    float width = p0 * vHalf.x;
    float turn = fract(atan(px.y, px.x) / TAU + 1.0);
    a = cover(abs(length(px) - (vHalf.x - width * 0.5)) - max(width * 0.5, 0.5)) * vColour.a * (p1 >= 1.0 ? 1.0 : step(turn, p1));
  } else if (kind == ${FX.spike}) {
    float u = clamp(vUv.x * 0.5 + 0.5, 0.0, 1.0);
    a = cover(abs(px.y) - vHalf.y * (1.0 - u)) * step(abs(vUv.x), 1.0) * vColour.a;
  } else if (kind == ${FX.bubble}) {
    float r = vHalf.x / p0, l = length(px);
    vec4 o = vec4(c, 1.0) * 0.55 * cover(l - r);
    o = over(o, mix(c, vec3(0.04, 0.08, 0.16), 0.45), 0.85 * cover(abs(l - r) - max(0.4, r * 0.11)));
    o = over(o, vec3(1.0), 0.7 * cover(length(px + vec2(r * 0.35)) - r * 0.28));
    outColour = o;
    return;
  } else if (kind == ${FX.blob}) {
    vec2 q = vUv * 1.25;
    float ang = atan(q.y, q.x);
    float w = 1.0 + 0.09 * sin(2.0 * ang + p0) + 0.07 * sin(3.0 * ang - p0 * 1.3) + 0.04 * sin(5.0 * ang + p0 * 0.7);
    a = cover((length(q) - w) * vHalf.x / 1.25) * vColour.a;
    // Grain, pinned to the shape.
    vec2 g = floor(px / max(1.0, vHalf.x / 90.0));
    c *= 0.8 + 0.4 * fract(sin(dot(g, vec2(12.9898, 78.233))) * 43758.5453);
  }
  if (a <= 0.0) discard;
  outColour = vec4(c * a, a);
}`;

const WAKE_VERT = `#version 300 es
in vec2 aPosition;
in vec4 aEnds, aAcross, aColour;
in float aEndAlpha;
uniform mat3 uProjectionMatrix;
uniform vec3 uView;
out float vSide;
out vec4 vColour;
void main() {
  float s = aPosition.y * 2.0 - 1.0;
  vec2 p = mix(aEnds.xy, aEnds.zw, aPosition.x) + mix(aAcross.xy, aAcross.zw, aPosition.x) * s;
  vSide = s;
  vColour = vec4(aColour.rgb, mix(aColour.a, aEndAlpha, aPosition.x));
  gl_Position = vec4((uProjectionMatrix * vec3(uView.xy + p * uView.z, 1.0)).xy, 0.0, 1.0);
}`;
const WAKE_FRAG = `#version 300 es
precision highp float;
in float vSide;
in vec4 vColour;
out vec4 outColour;
void main() {
  // A faint wide ribbon with a stronger one inside it.
  float s = abs(vSide);
  float a = vColour.a * (smoothstep(1.0, 0.75, s) + smoothstep(0.6, 0.3, s) * (1.0 - vColour.a));
  outColour = vec4(vColour.rgb * a, a);
}`;

type Layout = readonly [name: string, format: 'float32' | 'float32x4', offset: number][];

class Instanced {
  readonly mesh: Mesh<Geometry, Shader>;
  private readonly buffer: Buffer;

  constructor(name: string, vertex: string, fragment: string, private readonly source: { data: Float32Array; count: number }, private readonly stride: number, layout: Layout) {
    this.buffer = new Buffer({ data: source.data as Float32Array<ArrayBuffer>, usage: BufferUsage.VERTEX | BufferUsage.COPY_DST });
    const geometry = new Geometry({
      attributes: {
        aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' },
        ...Object.fromEntries(layout.map(([n, format, offset]) => [n, { buffer: this.buffer, format, stride: stride * 4, offset: offset * 4, instance: true }])),
      },
      indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]),
    });
    this.mesh = new Mesh({ geometry, shader: new Shader({ glProgram: GlProgram.from({ name, vertex, fragment }), resources: { u: { uView: { value: new Float32Array(3), type: 'vec3<f32>' } } } }) });
  }

  destroy(): void {
    const geometry = this.mesh.geometry;
    this.mesh.destroy();
    geometry.destroy(true);
  }

  prepare(v: View): void {
    const n = this.source.count;
    this.mesh.visible = n > 0;
    if (n === 0) return;
    this.buffer.update(n * this.stride * 4);
    this.mesh.geometry.instanceCount = n;
    ((this.mesh.shader!.resources.u.uniforms as Record<string, Float32Array>).uView as Float32Array).set([v.cx, v.cy, v.zoom]);
  }
}

export const fxMesh = (batch: FxBatch): Instanced => new Instanced('origin-fx', VERT, FRAG, batch, FX_STRIDE, [['aBox', 'float32x4', 0], ['aShape', 'float32x4', 4], ['aColour', 'float32x4', 8]]);
export const wakeMesh = (batch: WakeBatch): Instanced => new Instanced('origin-wakes', WAKE_VERT, WAKE_FRAG, batch, WAKE_STRIDE, [['aEnds', 'float32x4', 0], ['aAcross', 'float32x4', 4], ['aColour', 'float32x4', 8], ['aEndAlpha', 'float32', 12]]);
export type FxMesh = Instanced;
