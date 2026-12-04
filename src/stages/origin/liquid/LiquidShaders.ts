/**
 * The shaders of ORIGIN's liquid cells (WebGL 2). Three steps, all reading the table made by LiquidPack:
 *
 * 1. FIELD  every body and bridge adds its soft field into a buffer, one colour channel per group.
 *           The surface is where a group's sum is 1: alone, a cell keeps its exact outline; two that
 *           meet grow a smooth neck.
 * 2. CUT    per group, over the whole screen: clears what is under its surface and pools shade round it.
 * 3. SHADE  every body paints itself, weighted by its share of the field at that pixel. The shares add
 *           up to exactly 1, so cells blend where they join and each keeps its own colours and nucleus.
 */
import { MARK_AT, RIM, RIM_AT } from './LiquidPack.js';

/** One square per row of the table, big enough for its field. */
export const QUAD_VERT = `#version 300 es
in vec2 aPosition;
uniform mat3 uProjectionMatrix;
uniform sampler2D uData;
uniform float uFirst;
out vec2 vPos;
flat out int vRow;
void main() {
  vRow = int(uFirst + 0.5) + gl_InstanceID;
  vec4 a = texelFetch(uData, ivec2(0, vRow), 0);
  float extent = texelFetch(uData, ivec2(2, vRow), 0).y;
  vPos = a.xy + (aPosition * 2.0 - 1.0) * extent;
  gl_Position = vec4((uProjectionMatrix * vec3(vPos, 1.0)).xy, 0.0, 1.0);
}`;

/** Covers the screen. */
export const SCREEN_VERT = `#version 300 es
in vec2 aPosition;
uniform mat3 uProjectionMatrix;
uniform vec2 uRes;
out vec2 vPos;
void main() {
  vPos = aPosition * uRes;
  gl_Position = vec4((uProjectionMatrix * vec3(vPos, 1.0)).xy, 0.0, 1.0);
}`;

const COMMON = `
const float TAU = 6.2831853;
vec4 row(int texel) { return texelFetch(uData, ivec2(texel, vRow), 0); }

float rimSample(int i) {
  i = (i % ${RIM} + ${RIM}) % ${RIM};
  return row(${RIM_AT} + i / 4)[i % 4];
}
/** How far the rim reaches at an angle (x), and how steeply that changes (y): a smooth curve through the samples. */
vec2 rimAt(float a) {
  float f = a / TAU * ${RIM}.0;
  float fl = floor(f);
  float u = f - fl;
  int i = int(fl);
  float p0 = rimSample(i - 1), p1 = rimSample(i), p2 = rimSample(i + 1), p3 = rimSample(i + 2);
  float c1 = 0.5 * (p2 - p0), c2 = p0 - 2.5 * p1 + 2.0 * p2 - 0.5 * p3, c3 = 0.5 * (p3 - p0) + 1.5 * (p1 - p2);
  return vec2(((c3 * u + c2) * u + c1) * u + p1, ((3.0 * c3 * u + 2.0 * c2) * u + c1) * ${RIM}.0 / TAU);
}

/** Position in the body's own round frame (radius 1, x forward). */
vec2 local(vec2 p) {
  vec4 a = row(0);
  vec4 b = row(1);
  vec2 q = (p - a.xy) / a.z;
  return vec2(dot(q, b.xy) / b.z, dot(q, vec2(-b.y, b.x)) * sqrt(b.z));
}

/** Signed distance to this body's (or bridge's) rim, in pixels: negative inside. */
float rimDistance(vec2 p) {
  vec4 a = row(0);
  if (a.w > 0.5) {
    // A bridge: a neck with a waist; after snapping, two ends drawing back into their cells.
    vec4 e = row(1);
    vec2 ab = e.zw - e.xy;
    float h = clamp(dot(p - e.xy, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
    float hold = row(3).w;
    float end = 2.0 * min(h, 1.0 - h);
    float mid = 1.0 - (2.0 * h - 1.0) * (2.0 * h - 1.0);
    float width = a.z * mix(1.0, row(2).w, mid);
    if (hold < 0.999) width *= smoothstep(hold * 0.9, hold * 0.9 - 0.35, end);
    return length(p - e.xy - ab * h) - width;
  }
  vec2 q = local(p);
  float l = length(q);
  float ang = atan(q.y, q.x);
  vec2 rim = rimAt(ang);
  vec4 sp = row(8);
  if (sp.x > 0.5) {
    // Thorns: drawn out of the skin, thick at the root.
    float c = 0.5 + 0.5 * cos(ang * floor(sp.x + 0.5));
    float th = pow(c, 9.0) * sp.y;
    float dth = -9.0 * pow(c, 8.0) * 0.5 * sin(ang * floor(sp.x + 0.5)) * floor(sp.x + 0.5) * sp.y;
    rim += vec2(th, dth);
  }
  float slope = rim.y / max(l, 0.35);
  return (l - rim.x) * a.z / sqrt(1.0 + slope * slope) / sqrt(row(1).z);
}

float weight(vec2 p) {
  return exp(-clamp(rimDistance(p) / row(2).x, -9.0, 12.0));
}`;

export const FIELD_FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uData;
uniform vec4 uChannel;
in vec2 vPos;
flat in int vRow;
out vec4 outColour;
${COMMON}
void main() {
  // A bridge never adds more than a thin film of its own depth, or it would swell the cells it joins.
  float w = weight(vPos);
  if (row(0).w > 0.5) w = min(w, 8.0);
  outColour = uChannel * w;
}`;

/** The surface of a group, worked out the same way by both passes below so they meet exactly. */
const SURFACE = `
float field(ivec2 at) {
  ivec2 size = textureSize(uField, 0);
  return dot(texelFetch(uField, clamp(at, ivec2(0), size - 1), 0), uChannel);
}
float depthAt(ivec2 at) { return log(max(field(at), 1e-5)); }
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
/** 0 outside .. 1 inside, with a soft, slightly ragged brush edge. */
float coverAt(ivec2 at, vec2 world) {
  float f = depthAt(at);
  vec2 g = 0.5 * vec2(depthAt(at + ivec2(1, 0)) - depthAt(at - ivec2(1, 0)), depthAt(at + ivec2(0, 1)) - depthAt(at - ivec2(0, 1)));
  float px = f / max(length(g), 1e-3);
  px += (vnoise(world * 0.45) - 0.5) * uRag * 3.0;
  return smoothstep(-uEdge, uEdge, px);
}`;

export const CUT_FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uField;
uniform vec4 uChannel;
uniform vec2 uWorld;
uniform float uEdge, uRag, uShade, uPx;
uniform vec3 uShadeColour;
in vec2 vPos;
out vec4 outColour;
${SURFACE}
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  float f = field(at);
  if (f < 0.012) discard;
  float cover = coverAt(at, (vPos + uWorld) / uPx);
  float shade = uShade * smoothstep(0.012, 1.0, f) * (1.0 - cover);
  outColour = vec4(uShadeColour * shade, cover + shade);
}`;

export const SHADE_FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uData;
uniform sampler2D uField;
uniform sampler2D uBack;
uniform vec4 uChannel;
uniform vec2 uWorld;
uniform float uEdge, uRag, uPx, uMelt, uBrush, uGrain, uGloss, uRimDark, uLens;
in vec2 vPos;
flat in int vRow;
out vec4 outColour;
${COMMON}
${SURFACE}

/**
 * The wet surface (0.7 step 2): each cell is a low dome of liquid. Light from the upper left gives a
 * soft shading and a sharp highlight; the rim darkens; near the rim the membrane bends the background
 * seen through it.
 */
vec3 surface(vec3 col, vec2 q, float ang, float l, float r) {
  vec4 b = row(1);
  float lr = clamp(l / max(rimAt(ang).x, 0.2), 0.0, 1.0);
  float nz = sqrt(max(0.0, 1.0 - lr * lr));
  vec3 n = normalize(vec3((l > 1e-4 ? q / l : vec2(0.0)) * lr * 1.1, nz + 0.1));
  // The light in the body's own frame (it turns with the heading).
  vec2 ls = normalize(vec2(-0.55, -0.7));
  vec3 L = normalize(vec3(dot(ls, b.xy), dot(ls, vec2(-b.y, b.x)), 0.75));
  float diffuse = max(dot(n, L), 0.0);
  col *= 0.86 + 0.24 * diffuse;
  col *= 1.0 - uRimDark * smoothstep(0.62, 1.0, lr);
  // The background through the membrane, bent outward near the rim.
  vec2 ns = vec2(n.x * b.x - n.y * b.y, n.x * b.y + n.y * b.x);
  vec2 size = vec2(textureSize(uBack, 0));
  vec3 back = texture(uBack, clamp((vPos - ns * r * uLens) / size, vec2(0.0), vec2(1.0))).rgb;
  col = mix(col, back * mix(vec3(1.0), col * 1.6, 0.5), 0.5 * smoothstep(0.55, 0.97, lr) * step(0.01, uLens));
  vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
  float nh = max(dot(n, H), 0.0);
  float spec = 0.9 * pow(nh, 160.0) + 0.35 * pow(nh, 28.0) + 0.1 * pow(nh, 5.0);
  return col + vec3(1.0, 0.98, 0.94) * spec * uGloss * smoothstep(2.5, 6.0, r / uPx);
}

vec3 bodyColour(vec2 p, float d, float f) {
  vec4 a = row(0);
  vec4 look = row(2);
  vec4 skin = row(3);
  vec4 body = row(4);
  float r = a.z;
  float soft = 1.2 * uPx / r; // one brush-soft pixel, in radii
  vec2 q = local(p);
  float l = length(q);
  float ang = atan(q.y, q.x);
  float seed = body.w;
  float blur = min(0.03, 2.5 * uPx / r); // edges inside stay brush-soft, but never blurry on giants
  // Slow swirls inside the paint bend every edge a little.
  vec2 warp = vec2(vnoise(q * 2.6 + seed), vnoise(q * 2.6 + seed + 31.0)) - 0.5;
  vec2 w = q + warp * 0.16;

  // Skin, thicker on one side; while melting, it follows the shared surface instead of each cell's own.
  // (Measured from the round rim, so a hunter's thorns stay all skin and its body stays whole.)
  float depth = mix(row(8).x > 0.5 ? rimAt(ang).x - l : -d / r, f * look.x / r, uMelt);
  float band = skin.w * (1.0 + 0.5 * warp.x * 2.0);
  vec3 col = mix(skin.rgb, body.rgb, smoothstep(band - soft - blur, band + soft + blur, depth));

  // Folds curling round the nucleus (complex cells).
  vec4 fold = row(7);
  if (fold.w > 0.5) {
    float ring = abs(length(w) - 0.52 - 0.06 * sin(ang * 3.0 + seed));
    float part = smoothstep(0.1, 0.35, sin(ang * 2.0 + seed + row(1).w * 0.15));
    col = mix(col, fold.rgb, smoothstep(0.045 + soft, 0.045 - soft, ring) * part * 0.9);
  }
  // Marks floating inside.
  int marks = int(row(10).x + 0.5);
  for (int i = 0; i < marks; i++) {
    vec4 m = row(${MARK_AT} + i * 2);
    vec4 mc = row(${MARK_AT} + 1 + i * 2);
    vec2 o = w - m.xy;
    vec2 axis = vec2(cos(mc.w), sin(mc.w));
    float e = length(vec2(dot(o, axis) / m.w, dot(o, vec2(-axis.y, axis.x)))) - m.z * 0.8;
    col = mix(col, mc.rgb, smoothstep(soft + 0.012, -soft - 0.012, e));
  }
  // Nucleus and its heart (or a yolk).
  vec4 nucleus = row(5);
  vec4 heart = row(6);
  vec2 no = w - row(9).xy;
  float nl = length(no) * (1.0 + 0.12 * sin(atan(no.y, no.x) * 3.0 + row(1).w * 0.5 + seed));
  if (nucleus.w > 0.0) {
    col = mix(col, nucleus.rgb, smoothstep(nucleus.w + soft, nucleus.w - soft - 0.02, nl));
    col = mix(col, heart.rgb, smoothstep(nucleus.w * 0.5 + soft, nucleus.w * 0.5 - soft - 0.02, length(no - vec2(0.04, 0.03))));
  }
  if (heart.w > 0.0) col = mix(col, heart.rgb, smoothstep(heart.w + soft, heart.w - soft - 0.02, nl));
  // The eye of a hunter, looking where it goes.
  if (row(8).z > 0.5) {
    float el = length(q - vec2(0.4, 0.0));
    col = mix(col, vec3(0.97, 0.95, 0.9), smoothstep(0.22 + soft, 0.22 - soft, el));
    col = mix(col, vec3(0.9, 0.09, 0.12), smoothstep(0.1 + soft, 0.1 - soft, length(q - vec2(0.46, 0.0))));
  }
  // Brush marks: long streaks of slightly lighter and darker paint, dragged round the body.
  // (Two copies cross-faded round the circle, so there is no seam where the angle wraps.)
  float turn = ang / TAU + 0.5;
  float along = l * 9.0 + warp.x * 2.0;
  float drag = mix(vnoise(vec2(turn * 10.0 + seed, along)), vnoise(vec2((turn - 1.0) * 10.0 + seed, along)), turn);
  float streak = drag * 0.6 + vnoise(q * 7.0 + seed) * 0.4 - 0.5;
  col *= 1.0 + streak * uBrush * 2.0 * smoothstep(3.0, 14.0, r / uPx);
  float g = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(g) * 0.85 + 0.05, 0.75 * look.z);
  return surface(col, q, ang, l, r);
}

void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  float total = field(at);
  if (total < 0.02) discard;
  vec2 world = (vPos + uWorld) / uPx;
  float cover = coverAt(at, world);
  if (cover <= 0.0) discard;
  float d = rimDistance(vPos);
  float w = exp(-clamp(d / row(2).x, -9.0, 12.0));
  vec3 col;
  if (row(0).w > 0.5) {
    w = min(w, 8.0);
    vec4 e = row(1);
    vec2 ab = e.zw - e.xy;
    float h = clamp(dot(vPos - e.xy, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
    col = mix(row(3).rgb, row(4).rgb, smoothstep(0.2, 0.8, h));
    float g = dot(col, vec3(0.3, 0.59, 0.11));
    col = mix(col, vec3(g), 0.75 * row(2).z);
  } else col = bodyColour(vPos, d, log(max(total, 1e-5)));
  col *= 1.0 + (hash(floor(vPos / uPx) + 0.5) - 0.5) * uGrain * 2.0;
  // Alpha stays 0: the cut pass has already claimed this pixel.
  outColour = vec4(col * cover * min(1.0, w / total), 0.0);
}`;
