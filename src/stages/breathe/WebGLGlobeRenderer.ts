/**
 * The globe drawn with WebGL (built into the browser; no library). Owner, 2026-12-02: the Canvas 2D
 * globe's quality was too low, "try the other method".
 *
 * Every screen pixel is worked out on the graphics card at full resolution: which point of the planet
 * it shows, and what is there. The planet map only supplies coarse data (height, fertility, a tone,
 * distance to the coast, and the vegetation the sunlight has grown); the shader adds the fine detail
 * itself from noise on the sphere: crisp, ragged coastlines, painted ground, waves, grass, and
 * individual tree crowns with shadows, so it stays sharp however close the view is.
 *
 * It draws on its own hidden canvas, which is then copied onto the game's canvas.
 */
import type { GlobeMap } from './GlobeMap.js';
import type { GlobeLight, GlobeRenderer } from './GlobeRenderer.js';
import { wrapAngle, type GlobeView } from './GlobeView.js';

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAGMENT = `
precision highp float;
uniform vec2 uCentre;      // globe centre, device pixels, origin bottom-left
uniform float uRadius;     // device pixels
uniform vec2 uPitch;       // sin, cos of the view's latitude
uniform float uLon;        // the view's longitude
uniform vec3 uSun;         // sunlight in view space
uniform float uAmbient;
uniform float uPx;         // device pixels per CSS pixel (for the grain size)
uniform sampler2D uData;   // r: height, g: fertility, b: tone, a: distance to coast
uniform sampler2D uVeg;    // vegetation 0..1
const float PI = 3.14159265;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float vn(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm2(vec3 p) { return vn(p) * 0.65 + vn(p * 2.03 + 7.1) * 0.35; }
vec3 hash3(vec3 p) { return vec3(hash(p), hash(p + 17.3), hash(p + 41.9)); }
float fbm3(vec3 p) { return vn(p) * 0.53 + vn(p * 2.03 + 3.3) * 0.29 + vn(p * 4.1 + 9.7) * 0.18; }

// Trees: one possible tree per cell of a grid on the sphere, kept if the place is dense enough.
// Crowns are lumpy, lit from one side (L, along the ground) and cast a shadow to the other side.
// Returns (crown 0..1, light on the crown -1..1, shadow 0..1, colour variety 0..1).
vec4 trees(vec3 P, float density, vec3 L) {
  vec3 g = floor(P);
  vec3 f = fract(P);
  vec3 o = step(0.5, f) - 1.0;
  float best = 9.0, lit = 0.0, bestH = 0.0, shadow = 0.0;
  for (int i = 0; i < 8; i++) {
    vec3 c = g + o + vec3(mod(float(i), 2.0), mod(floor(float(i) / 2.0), 2.0), floor(float(i) / 4.0));
    float h = hash(c + 0.5);
    if (h > density) continue;
    vec3 centre = c + 0.2 + 0.6 * hash3(c);
    float r = 0.34 + 0.2 * hash(c + 9.1);
    vec3 off = (P - centre) / r;
    float dist = length(off) + (vn(P * 3.1 + c) - 0.5) * 0.35;
    shadow = max(shadow, 1.0 - smoothstep(0.75, 1.15, length(off + L * 0.45)));
    if (dist < best) { best = dist; lit = dot(off, L); bestH = h; }
  }
  float crown = 1.0 - smoothstep(0.86, 1.0, best);
  return vec4(crown, clamp(lit, -1.0, 1.0), shadow, fract(bestH * 7.31));
}


void main() {
  vec2 q = (gl_FragCoord.xy - uCentre) / uRadius;
  float r2 = dot(q, q);
  if (r2 > 1.0) { gl_FragColor = vec4(0.0); return; }
  float edge = uRadius * (1.0 - sqrt(r2));
  float z = sqrt(1.0 - r2);
  vec3 n = vec3(q, z);
  float wy = n.y * uPitch.y + n.z * uPitch.x;
  float wz = n.z * uPitch.y - n.y * uPitch.x;
  float lat = asin(clamp(wy, -1.0, 1.0));
  float lon = uLon + atan(n.x, wz);
  vec2 uv = vec2(fract((lon + PI) / (2.0 * PI)), (PI * 0.5 - lat) / PI);
  float cl = cos(lat);
  vec3 p = vec3(cl * sin(lon), wy, cl * cos(lon));

  vec4 d = texture2D(uData, uv);
  float e = (d.r - 0.5) * 0.5;
  float fert = d.g;
  float tone = d.b;
  float veg = texture2D(uVeg, uv).r;

  float big = fbm3(p * 40.0);
  float mid = fbm3(p * 130.0);
  float fine = vn(p * 420.0);
  // Ragged coast: the map's height plus small wobbles.
  float hh = e + (big - 0.5) * 0.012 + (mid - 0.5) * 0.006 + (fine - 0.5) * 0.002;
  float landA = smoothstep(-0.0008, 0.0008, hh);

  // Sea: shallow shelves, open ocean, deep water, with brushed ripples.
  float depth = -hh + (big - 0.5) * 0.02;
  vec3 sea = mix(vec3(0.15, 0.5, 0.62), vec3(0.08, 0.23, 0.48), smoothstep(0.004, 0.016, depth));
  sea = mix(sea, vec3(0.035, 0.1, 0.25), smoothstep(0.035, 0.08, depth));
  sea *= 0.93 + 0.12 * vn(p * vec3(260.0, 520.0, 260.0)) + 0.05 * (tone - 0.5);
  sea = mix(sea, vec3(0.80, 0.86, 0.85), 0.25 * smoothstep(0.0, -0.0015, -depth - 0.0005) * (1.0 - landA)); // foam at the shore

  // Bare land in painted tones by height.
  float t = hh * 5.0 + (tone - 0.5) * 0.7 + (mid - 0.5) * 0.6;
  float tq = floor(t * 5.0) / 5.0;
  vec3 low = mix(vec3(0.68, 0.55, 0.37), vec3(0.60, 0.48, 0.33), fract(tq * 3.7));
  vec3 high = mix(vec3(0.49, 0.39, 0.30), vec3(0.43, 0.36, 0.29), fract(tq * 2.3));
  vec3 ground = mix(low, high, smoothstep(0.064, 0.07, hh + (big - 0.5) * 0.03));
  ground = mix(ground, vec3(0.41, 0.38, 0.36), smoothstep(0.1, 0.12, hh + (mid - 0.5) * 0.02));
  ground = mix(ground, vec3(0.85, 0.83, 0.80), smoothstep(0.14, 0.15, hh + (mid - 0.5) * 0.03));
  ground = mix(vec3(0.82, 0.73, 0.52), ground, smoothstep(0.002, 0.006, hh + (fine - 0.5) * 0.003)); // sand
  ground *= 0.92 + 0.14 * mid;

  // Vegetation: grass wherever there is any; round tree crowns, more of them the denser it is;
  // colours by wetness (lush dark greens by water, yellow-olive where dry).
  float v = veg + (fbm3(p * 90.0) - 0.5) * 0.28;
  float grass = smoothstep(0.1, 0.24, v);
  vec3 wet = vec3(0.05, 0.36, 0.17), midG = vec3(0.25, 0.55, 0.15), dry = vec3(0.6, 0.64, 0.24);
  vec3 grassC = mix(dry, midG, smoothstep(0.12, 0.45, fert));
  grassC = mix(grassC, mix(midG, wet, 0.6), smoothstep(0.55, 0.9, fert));
  grassC *= 0.86 + 0.22 * vn(p * 300.0) + 0.1 * (mid - 0.5);
  float density = smoothstep(0.15, 0.6, v) * (0.45 + 0.55 * fert);
  // A painter's light from the upper left, laid along the ground at this point.
  vec3 L0 = normalize(vec3(-0.6, 0.7, 0.4));
  vec3 L = normalize(L0 - p * dot(L0, p) + 1e-4);
  vec4 tA = trees(p * 85.0, density, L);
  vec4 tB = trees(p * 150.0 + 3.7, density * 0.8, L);
  // The bigger trees stand over the smaller ones.
  vec4 tr = tA.x > 0.5 ? tA : tB;
  float tree = max(tA.x, tB.x) * grass;
  float treeShadow = max(tA.z, tB.z) * grass;
  vec3 crownC = mix(vec3(0.06, 0.34, 0.16), vec3(0.2, 0.42, 0.1), tr.w);
  crownC = mix(crownC, vec3(0.32, 0.46, 0.12), (1.0 - fert) * 0.5);
  vec3 treeC = crownC * (0.72 + 0.45 * (0.5 + 0.5 * tr.y));
  treeC = mix(treeC, treeC * vec3(1.35, 1.3, 1.1) + vec3(0.03, 0.05, 0.0), smoothstep(-0.2, 0.8, tr.y) * 0.6);
  grassC = mix(grassC, grassC * 0.8, smoothstep(0.4, 0.9, v) * fert);
  vec3 landC = mix(ground, grassC, grass);
  landC *= 1.0 - 0.38 * treeShadow;
  landC = mix(landC, treeC, tree);

  // Ice near the poles.
  float polar = abs(lat) / (PI * 0.5);
  float ice = smoothstep(0.84, 0.86, polar + (big - 0.5) * 0.12);
  vec3 col = mix(sea, landC, landA);
  col = mix(col, vec3(0.88, 0.91, 0.93) * (0.94 + 0.08 * mid), ice);

  // Sunlight: lit around the light, dim beyond, a warm glow near it; rounder at the rim.
  float dd = max(dot(n, uSun), 0.0);
  float d2 = dd * dd;
  float d8 = d2 * d2 * d2 * d2;
  col *= (uAmbient + (1.0 - uAmbient) * dd) * (0.72 + 0.28 * sqrt(z));
  col = col * (1.0 + vec3(0.22, 0.1, 0.0) * d8) + vec3(0.24, 0.18, 0.07) * d8;
  // Haze of air at the rim, and a fine film grain like the other stages.
  col = mix(col, vec3(0.55, 0.75, 1.0) * (0.4 + 0.6 * dd), 0.25 * pow(1.0 - z, 3.0));
  col *= 0.97 + 0.06 * hash(vec3(floor(gl_FragCoord.xy / max(1.0, uPx)), 3.0));
  float a = clamp(edge / 1.5 + 0.5, 0.0, 1.0);
  gl_FragColor = vec4(col * a, a);
}
`;

export class WebGLGlobeRenderer implements GlobeRenderer {
  readonly name = 'webgl';
  lastMs = 0;
  pixels = 0;
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private program: WebGLProgram;
  private dataTex: WebGLTexture | null = null;
  private vegTex: WebGLTexture | null = null;
  private mapOf: GlobeMap | null = null;
  private u: Record<string, WebGLUniformLocation | null> = {};

  /** Returns null when WebGL is not available (the stage then uses the Canvas 2D renderer). */
  static create(): WebGLGlobeRenderer | null {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false });
      if (!gl) return null;
      return new WebGLGlobeRenderer(canvas, gl);
    } catch (err) {
      // Shown in the console so a shader mistake is not silently hidden by the Canvas 2D fallback.
      console.warn("WebGL globe unavailable, using Canvas 2D:", err);
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGLRenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    const compile = (type: number, src: string): WebGLShader => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error('Globe shader: ' + gl.getShaderInfoLog(sh));
      return sh;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error('Globe shader link: ' + gl.getProgramInfoLog(prog));
    this.program = prog;
    gl.useProgram(prog);
    // One triangle that covers the whole screen.
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    for (const name of ['uCentre', 'uRadius', 'uPitch', 'uLon', 'uSun', 'uAmbient', 'uPx', 'uData', 'uVeg']) {
      this.u[name] = gl.getUniformLocation(prog, name);
    }
    gl.uniform1i(this.u.uData!, 0);
    gl.uniform1i(this.u.uVeg!, 1);
  }

  private texture(unit: number): WebGLTexture {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); // east-west wraps round the planet
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /** Upload the planet's fixed data and its vegetation (once per map). */
  private upload(map: GlobeMap): void {
    const gl = this.gl;
    const W = map.width, H = map.height, N = W * H;
    const data = new Uint8Array(N * 4);
    for (let i = 0; i < N; i++) {
      data[i * 4] = Math.round(Math.min(1, Math.max(0, map.elevation[i]! * 2 + 0.5)) * 255);
      data[i * 4 + 1] = Math.round(map.fertility[i]! * 255);
      data[i * 4 + 2] = Math.round(map.tone[i]! * 255);
      data[i * 4 + 3] = Math.min(255, Math.round(map.coastDist[i]! * 4));
    }
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    this.dataTex = this.texture(0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, W, H, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    this.vegTex = this.texture(1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, W, H, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, map.veg8);
    map.takeDirtyRows();
    this.mapOf = map;
  }

  draw(ctx: CanvasRenderingContext2D, map: GlobeMap, view: GlobeView, light: GlobeLight, cx: number, cy: number, radius: number, w: number, h: number): void {
    const t0 = performance.now();
    const gl = this.gl;
    if (this.mapOf !== map) this.upload(map);
    // New growth: re-upload only the rows that changed.
    const rows = map.takeDirtyRows();
    if (rows) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.vegTex);
      const [lo, hi] = rows;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, lo, map.width, hi - lo + 1, gl.LUMINANCE, gl.UNSIGNED_BYTE, map.veg8.subarray(lo * map.width, (hi + 1) * map.width));
    }
    const px = ctx.getTransform().a || 1; // device pixels per CSS pixel (lower when the automatic resolution drops)
    const bw = Math.max(1, Math.round(w * px)), bh = Math.max(1, Math.round(h * px));
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
    }
    this.pixels = bw * bh;
    gl.viewport(0, 0, bw, bh);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(this.u.uCentre!, cx * px, (h - cy) * px);
    gl.uniform1f(this.u.uRadius!, radius * px);
    gl.uniform2f(this.u.uPitch!, Math.sin(view.centreLat), Math.cos(view.centreLat));
    gl.uniform1f(this.u.uLon!, wrapAngle(view.centreLon));
    gl.uniform3f(this.u.uSun!, light.sun.x, light.sun.y, light.sun.z);
    gl.uniform1f(this.u.uAmbient!, light.ambient);
    gl.uniform1f(this.u.uPx!, px);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    ctx.drawImage(this.canvas, 0, 0, w, h);
    this.lastMs = performance.now() - t0;
  }
}
