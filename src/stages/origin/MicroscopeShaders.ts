/**
 * The microscope intro's pictures, made on the GPU (log entry 110). One small program per layer (a single
 * program with all of them took the graphics card four seconds to prepare):
 *   SCENES the nested layers, each in its own units (its container has radius 1, the next layer sits in the
 *          middle with radius INNER[i]); `Microscope.ts` says which layer is the outermost one still seen
 *   GLASS  the scene through thick, uneven glass: never in focus, colours split, smeared by the rush
 */

/** The size of the part at each layer's centre that holds the next one (the last layer holds nothing). */
export const INNER = [0.07, 0.3, 0.1, 0.14, 0.1, 0.16, 0.1, 0.3, 0.16] as const;

export const VERTEX = `#version 300 es
void main() { vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const COMMON = `#version 300 es
precision highp float;
out vec4 outColor;
uniform vec2 uRes;
uniform float uTime, uZoom, uSpeed, uSeed;
uniform float uFirst;      // 1: this is the outermost layer still seen (it fills the screen)
uniform float uSize;       // this layer's radius on screen (in screen heights)
uniform vec3 uTint;
const float TAU = 6.2831853;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 3.1; a *= 0.5; } return s; }
// Thin bright threads where warped noise crosses its middle.
float threads(vec2 p, float thin) { p += 1.4 * vec2(fbm(p + 4.0), fbm(p + 9.0)); return exp(-abs(noise(p * 1.7) - 0.5) * thin); }
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
float segment(vec2 p, vec2 a, vec2 b) { vec2 d = b - a; return length(p - a - d * clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0)); }

// A lit, slightly see-through ball laid over the picture.
void ball(inout vec3 col, vec2 d, float r, vec3 tint, float alpha) {
  float q = dot(d, d) / (r * r);
  col += tint * 0.10 * alpha * exp(-q * 0.55);
  if (q >= 1.0) return;
  vec3 n = vec3(d / r, sqrt(1.0 - q));
  float light = 0.5 + 0.5 * dot(n, normalize(vec3(-0.5, 0.65, 0.6)));
  float spec = pow(max(dot(n, normalize(vec3(-0.35, 0.5, 0.9))), 0.0), 40.0);
  float rim = pow(1.0 - n.z, 2.5);
  vec3 c = tint * (0.12 + 1.05 * light * light) + tint.zxy * 0.14 * (1.0 - light) + (tint * 0.6 + 0.35) * rim * 0.7 + spec * 1.1;
  col = mix(col, c, alpha * smoothstep(1.0, 0.86, q));
}
`;

/** Each layer's picture, and its skin: colour and how soft its edge is. */
const LAYERS: { name: string; skin: string; code: string }[] = [
  {
    name: 'slide',
    skin: '1.0, 1.0, 1.0, 0.05',
    code: `
// 0. The slide: lamplight and pond cells at several depths.
vec3 slide(vec2 p) {
  float r = length(p);
  vec3 col = mix(vec3(1.15, 0.80, 0.36), vec3(0.04, 0.30, 0.36), smoothstep(0.0, 0.72, r + 0.25 * (fbm(p * 3.0) - 0.5)));
  col *= 0.75 + 0.5 * fbm(p * 7.0 + uTime * 0.05);
  for (int k = 0; k < 3; k++) {
    float g = 3.4 + 2.3 * float(k);
    vec2 q = p * g + float(k) * 17.3 + uSeed + 0.12 * uTime * vec2(0.4, -0.3) * float(k - 1);
    vec2 id = floor(q);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 c = id + vec2(x, y); vec2 h = hash2(c + float(k) * 7.0);
      vec2 d = q - c - 0.2 - 0.6 * h;
      vec2 at = (c + 0.2 + 0.6 * h - float(k) * 17.3 - uSeed) / g;
      if (h.x < 0.32 || length(at) < 0.13) continue;
      float a = atan(d.y, d.x), R = (0.2 + 0.24 * h.y) * (1.0 + 0.09 * sin(a * 3.0 + h.x * 20.0 + uTime) + 0.05 * sin(a * 5.0 - uTime * 1.3));
      float e = length(d) / R;
      vec3 tint = mix(vec3(0.20, 0.62, 0.34), vec3(0.72, 0.60, 0.16), step(0.75, h.y));
      tint = mix(tint, vec3(0.12, 0.45, 0.60), step(0.8, h.x));
      col = mix(col, col * (tint * 0.9 + 0.35), 0.8 * smoothstep(1.0, 0.9, e));
      col = mix(col, tint * 0.22, 0.75 * exp(-pow((e - 0.95) * 9.0, 2.0)));
      col += vec3(1.0, 0.95, 0.7) * 0.4 * exp(-pow((e - 1.12) * 10.0, 2.0));
      ball(col, d - R * 0.25 * (h - 0.5), R * 0.34, tint * 0.75, 0.85);
    }
  }
  return col;
}`,
  },
  {
    name: 'cell',
    skin: '0.45, 1.0, 0.75, 0.05',
    code: `
// 1. Inside the cell: streaming cytoplasm, folds, mitochondria, droplets.
vec3 cell(vec2 p) {
  float r = length(p), a = atan(p.y, p.x);
  float f = fbm(p * 5.0 + vec2(0.0, uTime * 0.25));
  vec3 col = mix(vec3(0.20, 0.72, 0.62), vec3(0.01, 0.12, 0.17), smoothstep(0.15, 1.0, r + 0.5 * (f - 0.5)));
  col += vec3(0.25, 0.8, 0.6) * 0.5 * threads(p * 4.0 + uTime * 0.05, 26.0) * smoothstep(1.0, 0.5, r);
  float folds = pow(0.5 + 0.5 * sin(r * 70.0 + 7.0 * fbm(p * 4.0 + 2.0) + 2.0 * sin(a * 5.0)), 5.0);
  col += vec3(0.45, 0.95, 0.80) * 0.5 * folds * smoothstep(0.28, 0.34, r) * smoothstep(0.58, 0.46, r);
  for (int i = 0; i < 26; i++) {
    vec2 h = hash2(vec2(float(i), 3.0 + uSeed));
    float t = h.x * TAU + uTime * 0.12 * (h.y - 0.3), d = 0.42 + 0.5 * fract(h.y * 7.7);
    ball(col, p - d * vec2(cos(t), sin(t)), 0.012 + 0.032 * h.y, mix(vec3(0.5, 0.95, 0.85), vec3(0.95, 0.85, 0.4), step(0.7, h.x)), 0.75);
  }
  for (int i = 0; i < 10; i++) {
    vec2 h = hash2(vec2(float(i), 11.0 + uSeed));
    float t = (float(i) + 0.6 * h.x) / 10.0 * TAU + 0.05 * uTime;
    vec2 q = rot(h.y * TAU + 0.2 * sin(uTime + h.x * 9.0)) * (p - (0.60 + 0.24 * h.y) * vec2(cos(t), sin(t)));
    float len = 0.06 + 0.05 * h.x, w = 0.042;
    q.y += 0.25 * q.x * q.x / len;
    vec2 d = vec2(q.x - clamp(q.x, -len, len), q.y);
    vec3 tint = vec3(1.0, 0.42, 0.22) * (0.65 + 0.6 * pow(0.5 + 0.5 * sin(q.x * 190.0 + 5.0 * sin(q.y * 60.0)), 2.0));
    ball(col, d, w, tint, 0.95);
  }
  return col + vec3(0.5, 0.35, 1.0) * 0.5 * exp(-pow(max(r - 0.3, 0.0) * 12.0, 1.0));
}`,
  },
  {
    name: 'nucleus',
    skin: '0.75, 0.55, 1.0, 0.05',
    code: `
// 2. The nucleus: tangled threads at several depths, in violet light.
vec3 nucleus(vec2 p) {
  float r = length(p);
  vec3 col = mix(vec3(0.34, 0.12, 0.62), vec3(0.05, 0.01, 0.16), smoothstep(0.0, 1.0, r));
  col += vec3(0.5, 0.15, 0.7) * 0.5 * pow(fbm(p * 4.0 - uTime * 0.1), 2.0);
  col += vec3(0.35, 0.22, 0.95) * 0.55 * threads(p * 2.2 + 5.0 + uTime * 0.04, 16.0);
  float near = threads(p * 3.3 - 2.0 - uTime * 0.05, 34.0);
  col += vec3(1.0, 0.42, 0.85) * near * (0.55 + 0.45 * sin(90.0 * fbm(p * 3.0)));
  ball(col, p - vec2(0.50, 0.34), 0.20, vec3(0.50, 0.14, 0.52), 0.8);
  return col + vec3(1.0, 0.65, 0.35) * 0.9 * exp(-r * 8.0);
}`,
  },
  {
    name: 'beads',
    skin: '1.0, 0.65, 0.40, 0.30',
    code: `
// 3. One thread close up: beads of wound DNA spiralling toward us.
vec3 beads(vec2 p) {
  float r = length(p);
  vec3 col = mix(vec3(0.50, 0.14, 0.20), vec3(0.07, 0.01, 0.10), smoothstep(0.0, 1.0, r));
  col += vec3(0.9, 0.35, 0.25) * 0.35 * threads(p * 3.0 + uTime * 0.06, 18.0);
  for (int i = 0; i < 26; i++) {
    float k = float(i) / 25.0;
    float t = k * TAU * 2.6 + uTime * 0.35, d = mix(1.15, 0.2, k);
    vec2 c = d * vec2(cos(t), sin(t));
    float size = mix(0.17, 0.05, k);
    vec2 q = rot(t) * (p - c);
    float wound = 0.75 + 0.45 * pow(0.5 + 0.5 * sin(q.y / size * 9.0 + 2.5 * q.x / size), 2.0);
    ball(col, p - c, size, mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.30, 0.45), 0.5 + 0.5 * sin(float(i) * 1.7)) * wound, mix(0.8, 1.0, k));
  }
  return col + vec3(0.35, 0.9, 1.0) * 0.8 * exp(-r * 7.0);
}`,
  },
  {
    name: 'dna',
    skin: '0.62, 0.50, 1.0, 0.35',
    code: `
// 4. DNA: a turning double helix, two more far behind it.
void helix(inout vec3 col, vec2 p, float s, float turn, float alpha) {
  p /= s;
  float step_ = 0.13, i0 = floor(p.x / step_ + 0.5);
  for (int pass = 0; pass < 3; pass++) for (int j = -2; j <= 2; j++) {
    float i = i0 + float(j), x = i * step_, t = i * 0.42 + turn;
    float y = 0.36 * sin(t), z = cos(t);
    if (pass == 1) {
      float d = segment(p, vec2(x, -y), vec2(x, y));
      float b = mod(i, 4.0), side = step(0.0, p.y * y);
      vec3 u = b < 1.0 ? vec3(1.0, 0.25, 0.40) : b < 2.0 ? vec3(1.0, 0.75, 0.20) : b < 3.0 ? vec3(0.20, 0.95, 0.55) : vec3(0.55, 0.40, 1.0);
      vec3 tint = mix(u, u.yzx, side);
      col = mix(col, tint * (0.4 + 0.9 * smoothstep(0.03, 0.0, d)), alpha * 0.9 * smoothstep(0.032, 0.02, d));
      col += tint * 0.10 * alpha * exp(-d * 22.0);
    } else {
      float sgn = (pass == 0) == (z > 0.0) ? -1.0 : 1.0;
      float depth = pass == 0 ? -abs(z) : abs(z);
      ball(col, p - vec2(x, sgn * y), 0.088 + 0.03 * depth, vec3(0.16, 0.62, 1.0) * (0.75 + 0.35 * depth), alpha);
    }
  }
}
vec3 dna(vec2 p) {
  float r = length(p);
  vec3 col = mix(vec3(0.04, 0.24, 0.46), vec3(0.0, 0.02, 0.10), smoothstep(0.0, 1.0, r));
  col += vec3(0.1, 0.45, 0.7) * 0.6 * pow(fbm(p * 3.0 + uTime * 0.1), 2.5);
  helix(col, rot(1.0) * (p - vec2(0.45, 0.42)), 0.55, uTime * 0.8, 0.35);
  helix(col, rot(-1.2) * (p + vec2(0.55, 0.35)), 0.7, 2.0 - uTime * 0.7, 0.45);
  helix(col, rot(0.45) * p, 1.0, uTime * 1.1, 1.0);
  return col + vec3(0.5, 1.0, 0.8) * 0.8 * exp(-r * 8.0);
}`,
  },
  {
    name: 'molecule',
    skin: '0.40, 1.0, 0.80, 0.30',
    code: `
// 5. Molecules: atoms held in a glowing lattice, sheet behind sheet.
void lattice(inout vec3 col, vec2 p, float g, float alpha, float hole) {
  mat2 toGrid = mat2(1.0, 0.0, 0.57735, 1.1547);
  vec2 q = p * g, id = floor(vec2(q.x - 0.57735 * q.y, 1.1547 * q.y) + 0.5);
  for (int pass = 0; pass < 2; pass++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 c = id + vec2(x, y);
    vec2 at = vec2(c.x + 0.5 * c.y, 0.866 * c.y);
    float h = hash(c + 40.0 + uSeed);
    vec2 w = 0.07 * vec2(sin(uTime * 3.0 + h * 40.0), cos(uTime * 2.6 + h * 70.0));
    if (pass == 0) {
      for (int k = 0; k < 3; k++) {
        vec2 n = k == 0 ? vec2(1.0, 0.0) : k == 1 ? vec2(0.5, 0.866) : vec2(-0.5, 0.866);
        if (hash(c * 3.0 + float(k) * 5.0) < 0.35) continue;
        float d = segment(q, at, at + n);
        col += vec3(0.25, 0.95, 0.75) * alpha * (0.45 * smoothstep(0.07, 0.03, d) + 0.16 * exp(-d * 9.0));
      }
    } else if (hole < 0.5 || dot(c, c) > 0.1) {
      vec3 tint = h < 0.4 ? vec3(0.10, 0.75, 0.62) : h < 0.7 ? vec3(0.95, 0.35, 0.50) : vec3(1.0, 0.70, 0.22);
      ball(col, q - at - w, 0.22 + 0.13 * h, tint, alpha);
    }
  }
}
vec3 molecule(vec2 p) {
  float r = length(p);
  vec3 col = mix(vec3(0.02, 0.26, 0.28), vec3(0.0, 0.03, 0.08), smoothstep(0.0, 1.0, r));
  col += vec3(0.1, 0.5, 0.45) * 0.6 * pow(fbm(p * 3.0 - uTime * 0.12), 2.5);
  lattice(col, rot(0.5) * p + 0.21, 4.6, 0.28, 0.0);
  lattice(col, p, 2.3, 1.0, 1.0);
  return col + vec3(0.4, 0.6, 1.0) * 0.9 * exp(-r * 6.0);
}`,
  },
  {
    name: 'atom',
    skin: '0.40, 0.55, 1.0, 0.40',
    code: `
// 6. An atom: clouds of electrons, a few of them streaking round.
vec3 atom(vec2 p) {
  float r = length(p), a = atan(p.y, p.x);
  vec3 col = mix(vec3(0.03, 0.05, 0.24), vec3(0.0, 0.0, 0.04), smoothstep(0.0, 1.0, r));
  float mist = 0.45 + 1.1 * fbm(p * 6.0 + uTime * 0.3);
  col += vec3(0.25, 0.30, 1.0) * 1.3 * mist * pow(abs(cos(a * 1.5 + uTime * 0.3)), 3.0) * exp(-pow((r - 0.52) * 4.6, 2.0));
  col += vec3(0.75, 0.20, 1.0) * 0.9 * mist * pow(abs(sin(a * 1.0 - uTime * 0.4)), 4.0) * exp(-pow((r - 0.30) * 7.0, 2.0));
  for (int k = 0; k < 4; k++) {
    vec2 q = rot(float(k) * 0.785 + 0.12 * uTime) * p; q.y /= 0.36;
    float R = 0.55 + 0.1 * float(k), e = length(q), t = atan(q.y, q.x);
    float behind = fract((uTime * (3.4 + float(k)) * (mod(float(k), 2.0) < 0.5 ? 1.0 : -1.0) - t) / TAU + float(k) * 0.31);
    if (mod(float(k), 2.0) > 0.5) behind = 1.0 - behind;
    float line = exp(-abs(e - R) * 42.0 );
    col += vec3(0.30, 0.75, 1.0) * line * (0.16 + 1.5 * exp(-behind * 5.0));
    col += vec3(0.8, 0.95, 1.0) * 2.2 * line * exp(-behind * 60.0);
  }
  return col + vec3(1.0, 0.45, 0.15) * (1.2 * exp(-r * 8.0) + 0.5 * exp(-r * 3.5));
}`,
  },
  {
    name: 'heart',
    skin: '1.0, 0.55, 0.25, 0.25',
    code: `
// 7. The atom's heart: packed, burning balls.
vec3 heart(vec2 p) {
  float r = length(p);
  float fire = fbm(p * 5.0 + vec2(uTime * 0.5, -uTime * 0.3));
  vec3 col = mix(vec3(1.0, 0.38, 0.10), vec3(0.18, 0.01, 0.05), smoothstep(0.1, 1.0, r + 0.4 * (fire - 0.5)));
  for (int ring = 0; ring < 2; ring++) for (int i = 0; i < 9; i++) {
    float t = (float(i) + 0.5 * float(ring)) / 9.0 * TAU + uTime * (ring == 0 ? 0.12 : -0.2);
    float d = (ring == 0 ? 0.92 : 0.58) + 0.03 * sin(uTime * 5.0 + float(i) * 2.0);
    vec2 q = p - d * vec2(cos(t), sin(t));
    float size = ring == 0 ? 0.30 : 0.21;
    vec3 tint = mod(float(i + ring), 2.0) < 0.5 ? vec3(1.0, 0.26, 0.14) : vec3(0.22, 0.36, 1.0);
    ball(col, q, size, tint * (0.65 + 0.8 * fbm(q * 9.0 + float(i) + uTime * 0.6)), 0.96);
  }
  return col * smoothstep(0.1, 0.45, r);
}`,
  },
  {
    name: 'deep',
    skin: '0.30, 0.40, 0.90, 0.35',
    code: `
// 8. Nothing but a last swirl of light, falling toward one cell.
vec3 deep(vec2 p) {
  float r = length(p);
  vec2 q = rot(1.6 * log(r + 0.04) + uTime * 0.25) * p;
  vec3 col = vec3(0.012, 0.014, 0.05);
  col += mix(vec3(0.10, 0.20, 0.55), vec3(0.45, 0.12, 0.45), noise(q * 2.0)) * 1.1 * pow(fbm(q * 3.2), 2.2) * smoothstep(0.1, 0.5, r);
  col += vec3(0.5, 0.75, 1.0) * 0.28 * threads(q * 2.0, 30.0) * smoothstep(0.12, 0.6, r);
  return col + vec3(0.55, 0.80, 1.0) * 0.5 * exp(-max(r - 0.16, 0.0) * 16.0);
}`,
  },
  {
    name: 'last',
    skin: '0.80, 0.95, 1.0, 0.04',
    code: `
// 9. That cell: pale light caught in its skin, black inside.
vec3 last(vec2 p) {
  float r = length(p), a = atan(p.y, p.x);
  float skin = pow(smoothstep(0.35, 1.0, r), 3.0);
  vec3 col = mix(vec3(0.20, 0.45, 0.62), vec3(0.75, 0.92, 1.0), skin) * skin * (0.75 + 0.35 * sin(a + 2.2));
  return col * (0.8 + 0.4 * fbm(p * 4.0 + uTime * 0.2));
}`,
  },
];

export const TINTS = LAYERS.map((l) => l.skin.split(',').slice(0, 3).map(Number));

/** One layer laid over the ones outside it (premultiplied: what it adds, and how much it covers). */
export const SCENES = LAYERS.map(
  ({ name, skin, code }, i) => `${COMMON}${code}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec2 q = rot(${(i * 0.8).toFixed(2)} + ${i % 2 ? '-0.06' : '0.06'} * uTime) * p / uSize;
${
  i === 0
    ? '  outColor = vec4(max(slide(q), 0.0), 1.0);'
    : `  float a = atan(q.y, q.x);
  float r = length(q) * (1.0 + 0.025 * sin(a * 3.0 + uTime * 1.7 + ${i}.0) + 0.015 * sin(a * 5.0 - uTime * 2.1));
  vec4 skin = vec4(${skin});
  float shown = smoothstep(0.004, 0.03, uSize);
  float cover = uFirst > 0.5 ? 1.0 : smoothstep(1.0, 1.0 - skin.w, r) * shown;
  // Its light on what is round it.
  vec3 col = skin.rgb * skin.rgb * 0.42 * shown * exp(-max(r - 1.0, 0.0) * 7.0) * (1.0 - cover);
  if (cover > 0.0) {
    // Seen through a round skin: the picture bends toward the edge.
    vec3 inside = ${name}(q * (1.0 + 0.22 * pow(min(r, 1.2), 6.0)));
    inside += skin.rgb * 0.8 * exp(-pow((r - 0.96) / (0.03 + 0.4 * skin.w), 2.0)) * smoothstep(0.5, 0.1, skin.w + 0.05);
    col += max(inside, 0.0) * cover;
  }
  outColor = vec4(col, cover);`
}
}`,
);

/** Specks at many depths rushing past, catching the light (added on top). uSize: the last cell's radius, whose black stays empty. */
export const SPECKS = `${COMMON}
void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  vec3 col = vec3(0.0);
  for (int k = 0; k < 6; k++) {
    float f = fract(uZoom * 0.42 + float(k) / 6.0), id = floor(uZoom * 0.42 + float(k) / 6.0) * 6.0 + float(k);
    float s = exp(mix(-1.6, 2.3, f));
    vec2 q = rot(id * 2.4) * p / s * 5.0 + id * 13.7, c = floor(q), h = hash2(c);
    if (h.x < 0.62) continue;
    float d = length(fract(q) - 0.3 - 0.4 * h.yx), R = 0.03 + 0.07 * h.y;
    col += uTint * (0.25 + 0.6 * uSpeed) * smoothstep(R, R * 0.5, d) * sin(f * 3.14159);
  }
  outColor = vec4(col * (uSize > 0.0 ? smoothstep(0.9, 1.3, length(p) / uSize) : 1.0), 0.0);
}`;

export const GLASS = `#version 300 es
precision highp float;
out vec4 outColor;
uniform sampler2D uScene;
uniform vec2 uRes;
uniform float uTime, uSpeed, uLight, uEye, uBlur, uPrint;

float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// The glass's uneven thickness.
float thick(vec2 p) { return noise(p * 2.1 + 3.0 + uTime * 0.10) + 0.22 * noise(p * 4.6 + 8.0 - uTime * 0.08); }

void main() {
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;
  float r = length(p), e = 0.02, h = thick(p);
  vec2 slope = vec2(thick(p + vec2(e, 0.0)) - h, thick(p + vec2(0.0, e)) - h) / e;
  vec2 q = p + slope * 0.011;
  q *= 1.0 - 0.05 * r * r;
  vec2 aspect = vec2(uRes.y / uRes.x, 1.0);
  float blur = uBlur * (1.0 + 1.5 * r * r + 0.6 * (h - 0.6));
  float turn = hash(gl_FragCoord.xy) * 6.2831853;
  vec3 sum = vec3(0.0), weight = vec3(0.0);
  // A round lens opening, smeared outward by the rush; each colour bends a little differently.
  for (int i = 0; i < 48; i++) {
    float k = sqrt((float(i) + 0.5) / 48.0), a = float(i) * 2.3999632 + turn * 0.05;
    vec2 o = k * blur * vec2(cos(a), sin(a));
    float smear = (fract(float(i) * 0.5698403 + turn * 0.012) - 0.5) * 0.10 * uSpeed;
    vec2 s = (q + o) * (1.0 + smear);
    float split = 0.006 + 0.018 * r;
    float lod = log2(max(1.0, (blur + 0.05 * uSpeed * r) * uRes.y / 4.0));
    vec3 c = vec3(textureLod(uScene, s * (1.0 + split) * aspect + 0.5, lod).r, textureLod(uScene, s * aspect + 0.5, lod).g, textureLod(uScene, s * (1.0 - split) * aspect + 0.5, lod).b);
    // Bright points open into discs.
    vec3 w = vec3(0.25 + pow(max(c.r, max(c.g, c.b)), 2.0) * (0.8 + 1.4 * k));
    sum += c * w; weight += w;
  }
  vec3 col = sum / weight;
  // A breath of haze, and the room's light lying on the glass.
  vec3 haze = textureLod(uScene, q * aspect * 0.8 + 0.5, 6.0).rgb;
  col = mix(col, haze, 0.08) + haze * 0.10;
  float sheen = pow(max(0.0, dot(normalize(vec3(-slope * 0.45, 1.0)), normalize(vec3(-0.40, 0.48, 0.78)))), 26.0);
  col += (haze * 0.8 + 0.015) * sheen * 0.35;
  // Soft shoulder, darker corners, the eyepiece at the start, and into the dark at the end.
  col = max(mix(vec3(dot(col, vec3(0.3, 0.59, 0.11))), col, 1.3), 0.0);
  col = 1.0 - exp(-col * 1.4);
  col *= 1.0 - 0.55 * smoothstep(0.35, 1.05, r);
  float open = smoothstep(uEye, uEye * 0.80, r + 0.02 * (h - 0.6));
  if (uPrint < 0.5) col *= open * uLight;
  if (uPrint > 0.5) {
    // The Cyanotype look (owner 2026-12-08): the rush printed as a photogram, light as Prussian-blue ink on
    // paper, the dark left as paper. Same inks as the water's print.
    float L = dot(col, vec3(0.3, 0.59, 0.11));
    float grain = hash(gl_FragCoord.xy + floor(uTime * 4.0) * 17.31) - 0.5;
    float dens = noise(gl_FragCoord.xy / (uRes.y * 0.06) + 17.0) - 0.5;
    float t = clamp(L * 1.7 + dens * 0.12 + grain * 0.05, 0.0, 1.0);
    vec3 paper = vec3(0.925, 0.906, 0.847) * (0.975 + 0.04 * noise(gl_FragCoord.xy / (uRes.y * 0.1) + 93.0));
    vec3 ink = mix(vec3(0.4, 0.53, 0.72), vec3(0.094, 0.227, 0.463), t);
    // Printed while you look; the eyepiece around it and the end fade into black (owner 2026-12-08).
    outColor = vec4(mix(paper, ink, t) * open * uLight, 1.0);
    return;
  }
  outColor = vec4(col + (hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5) / 160.0 * uLight, 1.0);
}`;
