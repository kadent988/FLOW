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
    if (hold < 0.999) {
      // Where it has drawn back there is nothing at all (a width of 0 still left a dark hairline).
      float s = smoothstep(hold * 0.9, hold * 0.9 - 0.35, end);
      width = width * s - (1.0 - s) * 6.0 * row(2).x;
    }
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
  // (Only near the rim: deep inside, the steep flanks of the thorns cut dark cracks through the body.)
  float slope = rim.y / max(l, 0.35) * smoothstep(0.35, 0.85, l / max(rim.x, 0.1));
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
uniform float uEdge, uRag, uShade, uPx, uInk;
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
  // The full Cyanotype style: the shade becomes ink bleeding into the paper round the cell, in feathered fibres.
  if (uInk > 0.5) {
    vec2 w = (vPos + uWorld) / uPx;
    float fib = vnoise(w * 0.22) * 0.55 + vnoise(w * vec2(0.9, 0.3) + 11.0) * 0.45;
    shade = uShade * pow(smoothstep(0.012, 1.0, f), 1.6) * (1.0 - cover) * smoothstep(0.25, 0.75, fib) * 1.6;
  }
  // In ink the cell does not cover the print: the shade pass lays it into the paper (multiply); only the bleed goes here.
  if (uInk > 0.5) { outColour = vec4(uShadeColour * shade, shade); return; }
  outColour = vec4(uShadeColour * shade, cover + shade);
}`;

export const SHADE_FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform sampler2D uData;
uniform sampler2D uField;
uniform vec4 uChannel;
uniform vec2 uWorld;
uniform float uEdge, uRag, uPx, uMelt, uBrush, uGrain, uVolume, uRimLight, uInk, uInkStrength;
in vec2 vPos;
flat in int vRow;
out vec4 outColour;
${COMMON}
${SURFACE}

vec3 bodyColour(vec2 p, float d, float f) {
  vec4 a = row(0);
  vec4 look = row(2);
  vec4 skin = row(3);
  vec4 body = row(4);
  float r = a.z;
  float soft = 0.7 * uPx / r; // under a pixel of softness, in radii (crisp; was 1.2)
  vec2 q = local(p);
  float l = length(q);
  float ang = atan(q.y, q.x);
  float seed = body.w;
  // The solid core (owner 2026-12-04): measured without the stretch, so it stays round and firm.
  vec2 hb = row(1).xy;
  vec2 c0 = (p - a.xy) / r;
  vec2 qc = vec2(dot(c0, hb), dot(c0, vec2(-hb.y, hb.x)));
  float core = row(10).z;
  float blur = min(0.02, 1.2 * uPx / r); // edges inside stay brush-soft, but never blurry on giants
  // Slow swirls inside the paint bend every edge a little.
  vec2 warp = vec2(vnoise(q * 2.6 + seed), vnoise(q * 2.6 + seed + 31.0)) - 0.5;
  vec2 w = qc; // inside the core nothing is warped

  // Skin, thicker on one side; while melting, it follows the shared surface instead of each cell's own.
  // (Measured from the round rim, so a hunter's thorns stay all skin and its body stays whole.)
  float depth = mix(row(8).x > 0.5 ? rimAt(ang).x - l : -d / r, f * look.x / r, uMelt);
  float band = skin.w * (1.0 + 0.5 * warp.x * 2.0);
  // The liquid outer layer is the body colour (owner 2026-12-04: the outside is the blue liquid), optionally tinted, and
  // the thin skin blends into it, so the edge is a continuation of the cell, not a pale border.
  vec4 outer = row(11);
  float outerMix = fract(outer.w) > 0.0 ? fract(outer.w) : 0.0;
  float skinMix = floor(outer.w) / 10.0;
  vec3 liquid = mix(body.rgb, outer.rgb, outerMix * (0.85 + 0.3 * warp.y));
  vec3 skinCol = mix(skin.rgb, liquid * 0.92, skinMix);
  vec3 col = mix(skinCol, liquid, smoothstep(band - soft - blur, band + soft + blur, depth));
  // The liquid outer layer: particles drifting round between the core and the rim.
  int drifters = int(row(10).w + 0.5);
  for (int i = 0; i < 6; i++) {
    if (i >= drifters) break;
    float fi = float(i);
    float dir = mod(fi, 2.0) < 0.5 ? 1.0 : -1.0;
    float da = seed * 0.37 + fi * 2.1 + dir * row(1).w * (0.25 + 0.06 * fi);
    float dd = core + (1.0 - core) * (0.35 + 0.3 * sin(row(1).w * 0.4 + fi * 1.7)) * rimAt(da).x;
    float e = length(q - vec2(cos(da), sin(da)) * dd) - 0.045;
    col = mix(col, mix(skin.rgb, body.rgb, 0.5) * 1.15, 0.7 * smoothstep(soft + 0.015, -soft - 0.015, e));
  }
  // The core: a firm round body, a shade denser than the liquid round it.
  float lc = length(qc);
  float coreEdge = core * (1.0 + 0.03 * sin(atan(qc.y, qc.x) * 2.0 + seed));
  float inCore = smoothstep(coreEdge + soft + 0.02, coreEdge - soft - 0.02, lc);
  col = mix(col, mix(body.rgb, row(5).rgb, 0.22) * 0.92, inCore);

  // Folds curling round the nucleus (complex cells).
  vec4 fold = row(7);
  if (fold.w > 0.5) {
    float ring = abs(length(w) - core * 0.8 - 0.05 * sin(atan(w.y, w.x) * 3.0 + seed));
    float part = smoothstep(0.1, 0.35, sin(atan(w.y, w.x) * 2.0 + seed + row(1).w * 0.15));
    col = mix(col, fold.rgb, smoothstep(0.045 + soft, 0.045 - soft, ring) * part * 0.9);
  }
  // Marks floating inside.
  int marks = int(row(10).x + 0.5);
  for (int i = 0; i < marks; i++) {
    vec4 m = row(${MARK_AT} + i * 2);
    vec4 mc = row(${MARK_AT} + 1 + i * 2);
    // A negative length marks a spot in the liquid layer: it moves with the warped, sloshing paint.
    vec2 o = (m.w < 0.0 ? q + warp * 0.16 : w) - m.xy;
    vec2 axis = vec2(cos(mc.w), sin(mc.w));
    float e = length(vec2(dot(o, axis) / abs(m.w), dot(o, vec2(-axis.y, axis.x)))) - m.z * 0.8;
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
  col *= 1.0 + streak * uBrush * 2.0 * smoothstep(3.0, 14.0, r / uPx) * (1.0 - inCore);
  // Toxic murk: dark, mottled, slowly churning.
  float murk = row(10).y;
  if (murk > 0.0) {
    float m = vnoise(q * 4.0 + seed + row(1).w * 0.3) * 0.6 + vnoise(q * 9.0 - seed) * 0.4;
    col = mix(col, col * vec3(0.45, 0.5, 0.3), murk * smoothstep(0.35, 0.75, m));
  }
  // A little more colour and contrast, so the cells pop off the background (owner 2026-12-04: less hazy).
  // Volume (visual polish): matte light from the top left. The body turns away from it toward the lower
  // right, where a little light comes back through the jelly; the lit edge catches a soft crescent.
  vec2 toLight = vec2(-0.62, -0.78);
  float lit = dot(c0 / max(1.0, length(c0)), toLight); // (a stretched cell reaches past 1)
  float bulge = smoothstep(0.0, 0.75, depth); // 0 at the rim .. 1 deep inside
  col *= 1.0 + uVolume * (0.55 * lit - 0.3 * (1.0 - bulge) * (1.0 - smoothstep(-0.2, 0.6, lit)));
  float small = smoothstep(3.0, 10.0, r / uPx);
  float crescent = smoothstep(0.3, 0.04, depth) * smoothstep(0.1, 0.85, lit);
  col += uRimLight * small * crescent * (0.5 * liquid + vec3(0.1, 0.16, 0.2));
  float through = smoothstep(0.34, 0.1, depth) * smoothstep(0.03, 0.1, depth) * smoothstep(0.15, 0.9, -lit);
  col += uRimLight * 0.4 * small * through * liquid;
  float g = dot(col, vec3(0.3, 0.59, 0.11));
  col = clamp(mix(vec3(g), col, 1.15) * 1.04 - 0.02, 0.0, 1.0);
  g = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(g) * 0.85 + 0.05, 0.75 * look.z);
  return col;
}

/**
 * The full Cyanotype style's cells (owner 2026-12-08, with watercolour ink blots as the reference: "totally redo
 * the look of all models, they should look more like ink blobs"). Each cell is a blot of wet ink dried on paper:
 * a pale, patchy wash of one pigment (body), a hard darker tide line where the ink dried at the rim, a deeper pool
 * of a second pigment (skin) blooming out with a feathered, cauliflower edge, often a dried water line across the
 * blot with a fringe bleeding from it, the nucleus as the densest bloom, granulation, and paper showing through.
 * Pigments are layered like real ink (each multiplies the light the paper gives back). Numbers are proposals.
 */
const vec3 INK_PAPER = vec3(0.95, 0.935, 0.895);
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.07 + 13.1;
    a *= 0.5;
  }
  return s / 0.9375;
}
/** Ink laid with strength k: 1 = all of it, 0 = bare. */
vec3 lay(vec3 under, vec3 pigment, float k) { return under * mix(vec3(1.0), pigment, clamp(k, 0.0, 1.0)); }

vec3 inkBody(vec2 p, float d, vec2 world) {
  vec4 a = row(0);
  float r = a.z;
  float seed = row(4).w;
  // Measured against the rim, so the blot's parts are in proportion to the cell however its rim sits.
  vec2 q0 = local(p);
  vec2 q = q0 / max(rimAt(atan(q0.y, q0.x)).x, 0.3);
  float inward = clamp(-d / r, 0.0, 1.0); // 0 at the rim .. 1 deep inside
  vec3 wash = row(4).rgb;
  vec3 pool = row(3).rgb;
  float s1 = fract(seed * 0.618 + 0.13), s2 = fract(seed * 0.382 + 0.71), s3 = fract(seed * 0.271 + 0.37);
  // The wash: patchy, lighter in places where the water pushed the pigment away.
  float patchy = fbm(q * 1.7 + seed);
  float conc = 0.42 + 0.5 * patchy;
  vec3 col = lay(INK_PAPER, wash, conc);
  // The pool: a bloom of the deeper pigment, off centre, with a ragged, feathered edge.
  vec2 pc = vec2(s1 - 0.5, s2 - 0.5) * 0.55;
  vec2 dq = q - pc;
  float ang = atan(dq.y, dq.x);
  float fringe = (fbm(q * 7.0 + seed * 3.0) - 0.5) * 0.32 + (vnoise(vec2(ang * 6.0 + seed, length(dq) * 14.0)) - 0.5) * 0.22;
  float pr = 0.55 + 0.25 * s3;
  float poolA = smoothstep(pr + fringe + 0.05, pr + fringe - 0.18, length(dq));
  col = lay(col, pool, poolA * (0.7 + 0.35 * fbm(q * 3.0 - seed)));
  // A dried water line across the blot (most cells), darker on the line, a fringe bleeding off one side.
  if (s2 > 0.3) {
    float ly = (s3 - 0.5) * 0.9;
    float wave = q.y - ly - 0.07 * sin(q.x * 5.0 + seed) - 0.08 * (fbm(q * 5.0 + seed) - 0.5);
    float line = smoothstep(0.045, 0.0, abs(wave));
    float bleed = smoothstep(0.0, -0.06, wave) * smoothstep(-0.32, -0.04, wave) * smoothstep(0.35, 0.7, vnoise(vec2(q.x * 26.0 + seed, wave * 9.0)));
    col = lay(col, pool, line * 0.55 + bleed * 0.35);
  }
  // The tide line: where the blot dried, a thin hard edge of its own pigment.
  float tide = smoothstep(0.075, 0.0, inward) * (0.75 + 0.25 * vnoise(q * 18.0 + seed));
  col = lay(col, mix(wash, pool, 0.5), tide * 0.5);
  // Marks (mutations, spots) as small blooms of their own colour.
  int marks = int(row(10).x + 0.5);
  for (int i = 0; i < marks; i++) {
    vec4 m = row(${MARK_AT} + i * 2);
    vec4 mc = row(${MARK_AT} + 1 + i * 2);
    vec2 o = q0 - m.xy;
    float fr = (vnoise(o * 30.0 + float(i) * 7.0) - 0.5) * 0.04;
    col = lay(col, mc.rgb, 0.85 * smoothstep(m.z * 0.9 + fr + 0.02, m.z * 0.5, length(o)));
  }
  // The nucleus: the densest bloom, feathered.
  vec4 nucleus = row(5);
  if (nucleus.w > 0.0) {
    vec2 no = q0 - row(9).xy;
    float fr = (fbm(no * 12.0 + seed) - 0.5) * nucleus.w * 0.9;
    float nA = smoothstep(nucleus.w * 1.25 + fr, nucleus.w * 0.55, length(no));
    col = lay(col, nucleus.rgb, nA * 0.95);
  }
  // A hunter's eye: a dark hard dot, looking where it goes.
  if (row(8).z > 0.5) col = lay(col, vec3(0.08, 0.05, 0.05), smoothstep(0.15, 0.1, length(q0 - vec2(0.42, 0.0))));
  // Toxic murk: blotches of the pool pigment.
  float murk = row(10).y;
  if (murk > 0.0) col = lay(col, pool, murk * smoothstep(0.45, 0.7, fbm(q * 3.5 + seed + row(1).w * 0.2)));
  // Granulation: pigment settled in the paper's grain.
  col *= 0.94 + 0.1 * vnoise(world * 0.8) + 0.04 * (hash(floor(world)) - 0.5);
  // Worn down (giants, the shadow boss): the ink fades toward grey.
  float g = dot(col, vec3(0.3, 0.59, 0.11));
  col = mix(col, vec3(g) * 0.9 + 0.08, 0.75 * row(2).z);
  return col;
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
    if (uInk > 0.5) col = lay(INK_PAPER, col, 0.55 + 0.3 * fbm(world * 0.05));
    float g = dot(col, vec3(0.3, 0.59, 0.11));
    col = mix(col, vec3(g), 0.75 * row(2).z);
  } else {
    if (uInk > 0.5) col = inkBody(vPos, d, world);
    else col = bodyColour(vPos, d, log(max(total, 1e-5)));
  }
  col *= 1.0 + (hash(floor(vPos / uPx) + 0.5) - 0.5) * uGrain * 2.0;
  // Ink: printed into the paper below (the shade mesh blends by multiply): what the blot lets through of the paper,
  // softened by uInkStrength so the print's texture and zone tint carry on through the cells.
  if (uInk > 0.5) {
    // The outer edge soaks into the paper, so the blot fades out rather than ending on a cut line.
    float soak = mix(0.45, 1.0, smoothstep(0.0, 0.22, clamp(-d / row(0).z, 0.0, 1.0)));
    float a = cover * min(1.0, w / total) * (row(0).w > 0.5 ? 0.85 : soak);
    vec3 through = mix(vec3(1.0), clamp(col / INK_PAPER, 0.0, 1.0), uInkStrength);
    outColour = vec4(through * a, a);
    return;
  }
  // Alpha stays 0: the cut pass has already claimed this pixel.
  outColour = vec4(col * cover * min(1.0, w / total), 0.0);
}`;
