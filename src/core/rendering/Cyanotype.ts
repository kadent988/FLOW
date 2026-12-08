/**
 * Cyanotype mode (owner 2026-12-08: "completely redo the visuals to have a cyanotype style, similar to the
 * main menu cover"). The finished frame of ORIGIN or ALONE is printed again, on the GPU, the way the covers
 * are printed (src/ui/titles/CyanCovers.ts): Prussian-blue ink on cream paper, laid through a patchy density
 * field with grain and pinholes, warm colours as a second rust ink, and a brushed, uneven edge of ink round
 * the sheet. Pure screen effect: no stage changes, so the rules and the input are untouched.
 *
 * `dark` scenes (ORIGIN's dark water) are printed as a photogram: dark is bare paper and light things take the
 * ink. Light scenes (ALONE's white page) the other way: the page is paper and the shapes take the ink.
 * Owner 2026-12-08, second pass: the mutations keep their colours (saturated, bright colours print in a muted
 * version of their own hue, mostly in ORIGIN, a hint in ALONE), the water is a lighter wash so the creatures
 * stand out, dark zones print as a heavy ink wash and toxic zones on tea-toned paper in brown ink, and the
 * border is a thin line.
 * Every number here is a proposal.
 */

/** How much of a saturated colour survives the print (ORIGIN, ALONE). */
export const KEEP_COLOUR = { origin: 0.85, alone: 0.3 };

/** The zone grid and where it sits on screen (Backdrop's zoneShot). */
export interface PrintZones {
  grid: { data: Uint8Array; width: number; height: number } | null;
  rect: readonly [number, number, number, number];
}

const VERT = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D uSrc;
uniform vec2 uRes;
uniform float uTime, uDark, uKeep, uHasZones;
uniform sampler2D uZones;
uniform vec4 uZoneRect;
out vec4 outColour;

const vec3 PAPER = vec3(236.0, 231.0, 216.0) / 255.0;
const vec3 INK = vec3(24.0, 58.0, 118.0) / 255.0;
const vec3 INK_THIN = vec3(92.0, 128.0, 178.0) / 255.0;
const vec3 RUST = vec3(164.0, 66.0, 40.0) / 255.0;
const vec3 TEA_PAPER = vec3(214.0, 192.0, 146.0) / 255.0;
const vec3 TEA_INK = vec3(78.0, 54.0, 30.0) / 255.0;
const vec3 DEEP_INK = vec3(14.0, 34.0, 78.0) / 255.0;

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  vec2 px = gl_FragCoord.xy;
  vec2 uv = px / uRes;
  vec3 c = texture(uSrc, vec2(uv.x, 1.0 - uv.y)).rgb;
  // Patchiness on the covers' three scales (cells of 90, 26 and 7 cover pixels on a 1400-high sheet).
  float s = uRes.y / 1400.0;
  float dens = 0.5 + 0.6 * (vnoise(px / (90.0 * s)) - 0.5) + 0.45 * (vnoise(px / (26.0 * s) + 17.0) - 0.5) + 0.3 * (vnoise(px / (7.0 * s) + 41.0) - 0.5);
  float stain = vnoise(px / (140.0 * s) + 93.0);
  // Grain boils slowly, a few times a second, like the hand-drawn stages.
  float grain = hash(floor(px) + floor(uTime * 4.0) * 17.31);

  float lum = dot(c, vec3(0.3, 0.59, 0.11));
  float hi = max(c.r, max(c.g, c.b));
  float lo = min(c.r, min(c.g, c.b));
  float sat = hi > 0.001 ? (hi - lo) / hi : 0.0;
  // How much ink the picture asks for here.
  // Zones under this pixel (r light, g dark, b toxic); none outside ORIGIN.
  vec3 z = uHasZones > 0.5 ? texture(uZones, vec2(uv.x, 1.0 - uv.y) * uZoneRect.zw + uZoneRect.xy).rgb : vec3(0.0);
  // ORIGIN: the water a light wash, anything brighter than it (creatures, food) firmly inked.
  float want = uDark > 0.5 ? smoothstep(0.1, 0.42, lum) : clamp((0.95 - lum) * 2.4 + sat * 0.7, 0.0, 1.0);
  want *= 1.0 - 0.4 * z.r;
  want = mix(want, 0.5 + 0.5 * want, 0.9 * z.g);
  want = mix(want, 0.3 + 0.7 * want, 0.7 * z.b);
  // Colour kept: saturated, bright things (the mutations) print in a muted version of their own hue.
  float keep = uKeep * smoothstep(0.3, 0.6, sat) * smoothstep(0.3, 0.55, hi);
  // Warm, saturated colours (food, coral, orange) print in rust instead.
  float rust = smoothstep(0.35, 0.6, sat) * clamp((c.r - c.b) * 2.2 - 0.5, 0.0, 1.0) * step(c.g * 0.85, c.r) * smoothstep(0.15, 0.35, hi);
  rust *= 1.0 - keep;
  want *= 1.0 - rust;

  // A brushed border of ink round the sheet, ragged along its length.
  vec2 e = min(uv, 1.0 - uv) * vec2(uRes.x / uRes.y, 1.0);
  float edge = min(e.x, e.y);
  float along = e.x < e.y ? px.y : px.x;
  float band = 0.0035 + 0.004 * vnoise(vec2(along / (60.0 * s), 3.0)) + 0.002 * vnoise(vec2(along / (9.0 * s), 9.0));
  want = max(want, smoothstep(band, band * 0.5, edge) * 0.8);

  // Paper: faintly stained and grainy.
  vec3 paper = mix(PAPER, TEA_PAPER, 0.85 * z.b) * (1.0 + 0.03 * z.r);
  vec3 col = min(vec3(1.0), paper * (0.955 + 0.06 * stain + (grain - 0.5) * 0.05));
  if (want > 0.003) {
    float k = want * (0.5 + 1.1 * (dens - 0.5) + 0.5 + (grain - 0.5) * 0.35);
    if (grain < 0.025 * want) k *= 0.3; // pinholes
    k = clamp(k, 0.0, 1.0);
    vec3 ink = mix(INK_THIN, INK, min(1.0, k * 1.25));
    ink = mix(ink, DEEP_INK, 0.6 * z.g);
    ink = mix(ink, TEA_INK, 0.9 * z.b);
    col = mix(col, ink, k);
  }
  if (rust > 0.003) {
    float k = clamp(rust * (0.6 + 0.8 * (dens - 0.5) + 0.35 + (grain - 0.5) * 0.3), 0.0, 1.0);
    col = mix(col, RUST, k);
  }
  if (keep > 0.003) {
    vec3 hue = c / max(hi, 0.001);
    vec3 pc = mix(vec3(dot(hue, vec3(0.3, 0.59, 0.11))), hue, 0.8) * (0.68 + 0.3 * hi);
    pc *= 0.9 + 0.2 * (dens - 0.5) + (grain - 0.5) * 0.08;
    col = mix(col, pc, keep);
  }
  outColour = vec4(col, 1.0);
}`;

export class CyanotypePrint {
  readonly canvas: HTMLCanvasElement;
  private readonly gl: WebGL2RenderingContext;
  private readonly prog: WebGLProgram;
  private readonly tex: WebGLTexture;
  private readonly uRes: WebGLUniformLocation | null;
  private readonly uTime: WebGLUniformLocation | null;
  private readonly uDark: WebGLUniformLocation | null;
  private readonly uKeep: WebGLUniformLocation | null;
  private readonly uHasZones: WebGLUniformLocation | null;
  private readonly uZoneRect: WebGLUniformLocation | null;
  private readonly zoneTex: WebGLTexture;
  private shown = false;

  /** null when WebGL 2 is not available (the mode then does nothing). */
  static create(after: HTMLElement): CyanotypePrint | null {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { alpha: false, antialias: false, premultipliedAlpha: false });
    if (!gl) return null;
    try {
      return new CyanotypePrint(canvas, gl, after);
    } catch {
      return null;
    }
  }

  private constructor(canvas: HTMLCanvasElement, gl: WebGL2RenderingContext, after: HTMLElement) {
    this.canvas = canvas;
    this.gl = gl;
    canvas.style.cssText = 'position:fixed;display:none;pointer-events:none;';
    after.parentElement?.appendChild(canvas);
    const shader = (type: number, src: string): WebGLShader => {
      const s = gl.createShader(type)!;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? 'cyanotype shader');
      return s;
    };
    const prog = gl.createProgram()!;
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) ?? 'cyanotype program');
    this.prog = prog;
    gl.useProgram(prog);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'aPos');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    this.tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.uRes = gl.getUniformLocation(prog, 'uRes');
    this.uTime = gl.getUniformLocation(prog, 'uTime');
    this.uDark = gl.getUniformLocation(prog, 'uDark');
    this.uKeep = gl.getUniformLocation(prog, 'uKeep');
    this.uHasZones = gl.getUniformLocation(prog, 'uHasZones');
    this.uZoneRect = gl.getUniformLocation(prog, 'uZoneRect');
    gl.uniform1i(gl.getUniformLocation(prog, 'uSrc'), 0);
    gl.uniform1i(gl.getUniformLocation(prog, 'uZones'), 1);
    this.zoneTex = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.zoneTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 255]));
    gl.activeTexture(gl.TEXTURE0);
  }

  /** Print `source` (the canvas the player sees now) over it. `dark`: a dark scene (printed as a photogram). */
  print(source: HTMLCanvasElement, dark: boolean, time: number, zones: PrintZones | null = null): void {
    const gl = this.gl;
    const c = this.canvas;
    if (c.width !== source.width || c.height !== source.height) {
      c.width = source.width;
      c.height = source.height;
    }
    // Sit exactly over the game's own canvas (the lab's panels can make it smaller than the window).
    const r = source.getBoundingClientRect();
    const st = c.style;
    const want = `${r.left}px|${r.top}px|${r.width}px|${r.height}px`;
    if (st.getPropertyValue('--at') !== want) {
      st.left = `${r.left}px`;
      st.top = `${r.top}px`;
      st.width = `${r.width}px`;
      st.height = `${r.height}px`;
      st.setProperty('--at', want);
    }
    gl.viewport(0, 0, c.width, c.height);
    gl.useProgram(this.prog);
    const grid = zones?.grid ?? null;
    if (grid) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.zoneTex);
      // The grid is small; it is sent again each frame because the stage rewrites it in place.
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, grid.width, grid.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, grid.data);
      gl.activeTexture(gl.TEXTURE0);
      gl.uniform4f(this.uZoneRect, zones!.rect[0], zones!.rect[1], zones!.rect[2], zones!.rect[3]);
    }
    gl.uniform1f(this.uHasZones, grid ? 1 : 0);
    gl.uniform1f(this.uKeep, dark ? KEEP_COLOUR.origin : KEEP_COLOUR.alone);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.uniform2f(this.uRes, c.width, c.height);
    gl.uniform1f(this.uTime, time % 1000);
    gl.uniform1f(this.uDark, dark ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    this.show(true);
  }

  show(on: boolean): void {
    if (on === this.shown) return;
    this.shown = on;
    this.canvas.style.display = on ? 'block' : 'none';
  }
}
