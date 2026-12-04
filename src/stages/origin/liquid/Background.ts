/**
 * ORIGIN's living background (visual upgrade build step 3): a shader in place of the baked pour tiles.
 * Microscopic (owner 2026-12-04): layers of out-of-focus living tissue (cells with membranes, nuclei and
 * granules, slowly shifting), winding fibres, drifting specks and soft discs of light, under the circle
 * of a microscope's field. Each zone has its own look (light: clear teal tissue and bright specks; dark:
 * deep, big shadowy cells and tangled fibres; toxic: murky green, crowded cells and bubbles), blended at
 * the borders from a small map the stage draws. Every number is a proposal.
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
vec2 hash2(vec2 p) { return vec2(hash(p), hash(p + 17.31)); }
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

/** Living cells packed together: nearest distance, second nearest, the cell's id. Centres wander slowly. */
vec3 voronoi(vec2 p, float t) {
  vec2 i = floor(p), f = fract(p);
  float d1 = 8.0, d2 = 8.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    vec2 g = vec2(x, y);
    vec2 h = hash2(i + g);
    vec2 o = 0.5 + 0.38 * sin(t * (0.35 + 0.3 * h) + 6.2831 * h);
    float d = length(g + o - f);
    if (d < d1) { d2 = d1; d1 = d; id = hash(i + g + 3.7); } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2, id);
}

// The look of each zone (owner 2026-12-04: microscopic, and every zone its own): background, the colour
// inside tissue cells, their membranes, and the light of drifting specks.
struct Look { vec3 base; vec3 tissue; vec3 wall; vec3 glow; float cell; float walls; float fibres; float specks; float bubbles; };

Look mixLook(vec4 w) {
  // w: neutral (the design's own blues), light, dark, toxic.
  Look n = Look(uBase, mix(uBase, uC0, 0.55), mix(uC3, uLace, 0.5), uLace, 1.0, 0.7, 0.5, 0.7, 0.0);
  // Light: open, clear water; translucent teal tissue with pale glassy walls and bright specks.
  Look l = Look(vec3(0.04, 0.13, 0.21), vec3(0.1, 0.3, 0.4), vec3(0.62, 0.9, 0.92), vec3(0.95, 0.97, 0.85), 1.0, 0.85, 0.3, 1.0, 0.0);
  // Dark: deep, dense, big shadowy cells, tangled violet fibres, few lights.
  Look d = Look(vec3(0.02, 0.03, 0.1), vec3(0.08, 0.09, 0.26), vec3(0.34, 0.27, 0.66), vec3(0.55, 0.5, 0.95), 1.6, 0.45, 1.0, 0.3, 0.0);
  // Toxic: murky green, small crowded irregular cells, sickly yellow walls, bubbles.
  Look t = Look(vec3(0.05, 0.1, 0.05), vec3(0.18, 0.28, 0.09), vec3(0.68, 0.76, 0.22), vec3(0.8, 0.88, 0.32), 0.65, 0.75, 0.4, 0.5, 1.0);
  Look o;
  o.base = n.base * w.x + l.base * w.y + d.base * w.z + t.base * w.w;
  o.tissue = n.tissue * w.x + l.tissue * w.y + d.tissue * w.z + t.tissue * w.w;
  o.wall = n.wall * w.x + l.wall * w.y + d.wall * w.z + t.wall * w.w;
  o.glow = n.glow * w.x + l.glow * w.y + d.glow * w.z + t.glow * w.w;
  o.cell = n.cell * w.x + l.cell * w.y + d.cell * w.z + t.cell * w.w;
  o.walls = n.walls * w.x + l.walls * w.y + d.walls * w.z + t.walls * w.w;
  o.fibres = n.fibres * w.x + l.fibres * w.y + d.fibres * w.z + t.fibres * w.w;
  o.specks = n.specks * w.x + l.specks * w.y + d.specks * w.z + t.specks * w.w;
  o.bubbles = n.bubbles * w.x + l.bubbles * w.y + d.bubbles * w.z + t.bubbles * w.w;
  return o;
}

// A layer of out-of-focus tissue: cells with soft insides, membranes and faint nuclei. \`blur\` softens it (far = blurrier).
vec3 tissue(vec3 col, vec2 p, float size, float blur, float amount, Look k, float seed) {
  vec2 q = p / (size * k.cell);
  q += (vec2(fbm(q * 0.6 + seed + uTime * 0.03), fbm(q * 0.6 + seed + 9.0 - uTime * 0.025)) - 0.5) * 0.7;
  vec3 v = voronoi(q + seed, uTime + seed);
  float edge = v.y - v.x;
  float inside = smoothstep(0.0, 0.6, edge);
  vec3 body = k.tissue * (0.7 + 0.5 * v.z) * (0.75 + 0.35 * inside);
  col = mix(col, body, amount * (0.55 + 0.45 * inside));
  float wall = 1.0 - smoothstep(0.0, 0.05 + blur, edge);
  col = mix(col, k.wall, wall * k.walls * amount * 0.5);
  // A faint nucleus in some cells.
  float nr = 0.09 + 0.08 * v.z;
  float nucleus = smoothstep(nr + blur, nr - blur * 0.5, v.x) * step(0.45, v.z);
  col = mix(col, k.tissue * 0.45 + k.wall * 0.15, nucleus * amount * 0.6);
  // Granules inside the cytoplasm.
  float gran = smoothstep(0.78, 0.92, vnoise(q * 9.0 + seed)) * inside;
  col = mix(col, k.wall, gran * amount * 0.18);
  return col;
}

// Floating specks and soft discs of light (out of focus), drifting slowly. In toxic water some are bubbles.
vec3 specks(vec3 col, vec2 p, float size, float big, Look k, float seed) {
  vec2 q = p / size + vec2(uTime * 0.02, -uTime * 0.015) * (1.0 + big);
  vec2 i = floor(q), f = fract(q);
  vec2 h = hash2(i + seed);
  if (hash(i + seed + 5.0) > (big > 0.5 ? 0.35 : 0.6) * k.specks) return col;
  float r = big > 0.5 ? 0.14 + 0.14 * h.y : 0.03 + 0.04 * h.x;
  float soft = big > 0.5 ? 0.07 : 0.015;
  // Kept inside its own grid square, so a disc is never cut off at the square's edge.
  float room = r + soft * 1.6 + 0.04;
  vec2 c = mix(vec2(room), vec2(1.0 - room), h) + 0.04 * vec2(sin(uTime * 0.4 + h.x * 6.0), cos(uTime * 0.33 + h.y * 6.0));
  float d = length(f - c);
  float disc = smoothstep(r + soft, r - soft, d);
  float ring = smoothstep(soft * 1.5, 0.0, abs(d - r));
  float bubble = k.bubbles * step(0.5, h.x);
  float a = big > 0.5 ? 0.12 : 0.5;
  col = mix(col, k.glow, (disc * (1.0 - bubble) * a + ring * (big > 0.5 ? 0.12 : 0.0)) * (0.6 + 0.4 * sin(uTime * 0.7 + h.y * 9.0)));
  col = mix(col, k.wall, ring * bubble * 0.55);
  return col;
}

void main() {
  vec2 css = vPos / uPx;
  vec2 centre = uRes / uPx * 0.5;
  vec2 uv = vPos / uRes;
  vec3 z = uZonesOn > 0.5 ? texture(uZones, (uv - 0.5) / 1.1 + 0.5).rgb : vec3(0.0);
  float zs = z.r + z.g + z.b;
  vec4 w = zs > 0.001 ? vec4(0.0, z / zs) : vec4(1.0, 0.0, 0.0, 0.0);
  Look k = mixLook(w);
  vec3 col = k.base;
  // Depth layers: [parallax], each further away shrinks less during the ending's pull-out.
  #define AT(par, i) ((css - centre) / (uShrink >= 1.0 ? 1.0 : pow(max(1e-3, uShrink), 0.35 + 0.15 * float(i))) + uCam * par)
  col = tissue(col, AT(0.1, 0), 300.0 * uScale, 0.12, 0.7, k, uSeed);
  // Fibres: long thin strands winding between the cells.
  vec2 fq = AT(0.18, 1) / (420.0 * uScale);
  float strand = abs(fbm(fq + vec2(uTime * 0.02, 0.0) + uSeed) - 0.5);
  col = mix(col, k.wall * 0.8, (1.0 - smoothstep(0.004, 0.02, strand)) * k.fibres * 0.35);
  col = tissue(col, AT(0.26, 2), 170.0 * uScale, 0.04, 0.42, k, uSeed + 7.3);
  col = specks(col, AT(0.4, 3), 70.0 * uScale, 0.0, k, uSeed);
  col = specks(col, AT(0.6, 4), 260.0 * uScale, 1.0, k, uSeed + 3.0);
  // The microscope's field of view: a little brighter in the middle, darker toward the edges.
  float vig = length((uv - 0.5) * vec2(uRes.x / uRes.y, 1.0));
  col *= 0.95 - 0.45 * vig * vig;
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
