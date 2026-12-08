/** ORIGIN's liquid cells as PixiJS meshes: feeds the table (LiquidPack) to the shaders (LiquidShaders). */
import { currentLook } from '../../../core/rendering/Style.js';
import type { Fx } from '../FxBatch.js';
import { BufferImageSource, Container, Geometry, GlProgram, Mesh, RenderTexture, Shader, type WebGLRenderer } from 'pixi.js';
import type { Rgb } from '../../../core/painting/Palette.js';
import type { BackdropFrame } from '../Backdrop.js';
import type { LiquidSettings } from './LiquidConfig.js';
import { GROUP, type Bridge, type LiquidBody } from './LiquidMotion.js';
import { LiquidPack, MAX_ROWS, ROW, type View } from './LiquidPack.js';
import { CUT_FRAG, FIELD_FRAG, QUAD_VERT, SCREEN_VERT, SHADE_FRAG } from './LiquidShaders.js';

export interface LiquidFrame {
  /** The small things drawn under and over the cells. */
  fx: Fx;
  backdrop: BackdropFrame;
  /** Glow, contrast and darker edges on the finished picture (O switches it off). */
  finish: boolean;
  bodies: readonly LiquidBody[];
  bridges: readonly Bridge[];
  /** In device pixels. */
  view: View;
  /** Device pixels per CSS pixel. */
  pixelRatio: number;
  melt: number;
  /** Colour of the shade pooled round the cells. */
  shade: Rgb;
}

type LiquidMesh = Mesh<Geometry, Shader>;
const CHANNELS = [
  [1, 0, 0, 0],
  [0, 1, 0, 0],
  [0, 0, 1, 0],
  [0, 0, 0, 1],
];

/** A unit square, drawn `instanceCount` times. */
function quad(): Geometry {
  return new Geometry({ attributes: { aPosition: { buffer: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), format: 'float32x2' } }, indexBuffer: new Uint32Array([0, 1, 2, 0, 2, 3]) });
}

/** Full Cyanotype: how much of its ink a cell lays into the paper (1 = all; lower lets the print show through). Proposal. */
const INK_STRENGTH = 0.8;

export class LiquidLayer {
  /** Goes into the picture, over the background. */
  readonly view = new Container();
  private readonly pack = new LiquidPack();
  private readonly table = new BufferImageSource({ resource: this.pack.data, width: ROW, height: MAX_ROWS, format: 'rgba32float', scaleMode: 'nearest', alphaMode: 'no-premultiply-alpha' });
  private readonly fieldScene = new Container();
  private field: RenderTexture;
  private readonly fields: LiquidMesh[] = [];
  private readonly cuts: LiquidMesh[] = [];
  private readonly shades: LiquidMesh[] = [];

  constructor(width: number, height: number) {
    this.field = this.makeField(width, height);
    const program = (name: string, vertex: string, fragment: string): GlProgram => GlProgram.from({ name, vertex, fragment });
    const fieldProgram = program('liquid-field', QUAD_VERT, FIELD_FRAG);
    const cutProgram = program('liquid-cut', SCREEN_VERT, CUT_FRAG);
    const shadeProgram = program('liquid-shade', QUAD_VERT, SHADE_FRAG);
    const f32 = (value: number): { value: number; type: 'f32' } => ({ value, type: 'f32' });
    const vec2 = (): { value: Float32Array; type: 'vec2<f32>' } => ({ value: new Float32Array(2), type: 'vec2<f32>' });
    for (const group of Object.values(GROUP)) {
      const channel = { value: new Float32Array(CHANNELS[group] as number[]), type: 'vec4<f32>' as const };
      const surface = { uChannel: channel, uWorld: vec2(), uEdge: f32(1), uRag: f32(0), uPx: f32(1) };
      const field = new Mesh({ geometry: quad(), shader: new Shader({ glProgram: fieldProgram, resources: { uData: this.table, u: { uFirst: f32(0), uChannel: channel } } }) });
      const cut = new Mesh({
        geometry: quad(),
        shader: new Shader({ glProgram: cutProgram, resources: { uField: this.field.source, u: { ...surface, uInk: f32(0), uRes: vec2(), uShade: f32(0), uShadeColour: { value: new Float32Array(3), type: 'vec3<f32>' } } } }),
      });
      const shade = new Mesh({
        geometry: quad(),
        shader: new Shader({ glProgram: shadeProgram, resources: { uData: this.table, uField: this.field.source, u: { ...surface, uFirst: f32(0), uMelt: f32(0), uBrush: f32(0), uGrain: f32(0), uVolume: f32(0), uRimLight: f32(0), uInk: f32(0), uInkStrength: f32(INK_STRENGTH) } } }),
      });
      field.blendMode = 'add';
      shade.blendMode = 'add';
      this.fields.push(field);
      this.cuts.push(cut);
      this.shades.push(shade);
      this.fieldScene.addChild(field);
      this.view.addChild(cut, shade);
    }
  }

  private makeField(width: number, height: number): RenderTexture {
    return RenderTexture.create({ width, height, resolution: 1, format: 'rgba16float', scaleMode: 'nearest', antialias: false });
  }

  resize(width: number, height: number): void {
    this.field.resize(width, height, 1);
  }

  /** Update the table and draw the field; `view` is then ready to be drawn. */
  prepare(renderer: WebGLRenderer, f: LiquidFrame, s: LiquidSettings): void {
    const { pack } = this;
    pack.pack(f.bodies, f.bridges, f.view, s, f.melt);
    if (pack.rows > 0) this.table.update(0, pack.rows * ROW);
    // Noise is pinned to the world, so the paint does not swim when the camera moves.
    const worldX = (f.view.camX * f.view.zoom - f.view.cx) % 65536;
    const worldY = (f.view.camY * f.view.zoom - f.view.cy) % 65536;
    const ink = currentLook() === 'cyanotype';
    for (const g of Object.values(GROUP)) {
      const n = pack.count[g] as number;
      // Ink is laid into the print by multiply, so cells and background read as one picture.
      (this.shades[g] as LiquidMesh).blendMode = ink ? 'multiply' : 'add';
      for (const m of [this.fields[g], this.cuts[g], this.shades[g]] as LiquidMesh[]) {
        m.visible = n > 0;
        const u = m.shader?.resources.u.uniforms as Record<string, number | Float32Array>;
        if ('uFirst' in u) {
          u.uFirst = pack.first[g] as number;
          m.geometry.instanceCount = n;
        }
        if ('uWorld' in u) {
          (u.uWorld as Float32Array).set([worldX, worldY]);
          // The full Cyanotype style: a softer, more ragged edge, like ink soaking in (proposal numbers).
          u.uEdge = s.edge * f.pixelRatio;
          u.uRag = (ink ? Math.max(s.rag * 2, 0.9) : s.rag) * f.pixelRatio;
          u.uInk = ink ? 1 : 0;
          u.uPx = f.pixelRatio;
        }
        if ('uRes' in u) {
          (u.uRes as Float32Array).set([f.view.width, f.view.height]);
          u.uShade = ink ? 0.09 : s.shade;
          (u.uShadeColour as Float32Array).set(ink ? (g === GROUP.player ? [0.62, 0.16, 0.12] : [0.09, 0.2, 0.42]) : f.shade.map((c) => c / 255));
        }
        if ('uMelt' in u) {
          u.uMelt = g === GROUP.player ? f.melt : 0;
          u.uBrush = ink ? 0 : s.brush;
          u.uGrain = ink ? Math.max(s.grain, 0.06) : s.grain;
          u.uVolume = ink ? 0 : s.volume;
          u.uRimLight = ink ? 0 : s.rimLight;
        }
      }
    }
    renderer.render({ container: this.fieldScene, target: this.field, clear: true, clearColor: [0, 0, 0, 0] });
  }
}
