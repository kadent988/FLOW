/**
 * ALONE (stage 6): a white void; moving leaves a permanent trail of colourful abstract shapes. No music, no
 * goals. Rules in AloneSim.ts; this draws them and plays the faint tones. The look and sounds are proposals.
 *
 * The world is in screen units (handling.scale 1) and the view zooms by the screen's size. Settled shapes are
 * baked into one picture per world chunk (kept for the chunks seen lately, re-baked from the shapes on return),
 * so an endless trail costs no more to draw than what is on screen.
 */
import type { AudioManager } from '../../core/audio/AudioManager.js';
import type { CameraSettings } from '../../core/camera/CameraSettings.js';
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MovementStyle } from '../../core/handling/Movement.js';
import { Pilot, type View } from '../../core/handling/Pilot.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import type { PlayableStage } from '../Stage.js';
import { ALONE, AloneSim, kindFor, SHAPE_KINDS, type Shape, type ShapeKind } from './AloneSim.js';

const BACKGROUND = '#f3f2ee';
/** Chunk pictures kept at once (each about a screen-quarter of pixels). */
const TILE_CACHE = 48;
/** Minor pentatonic, two octaves, from A3: the tones the shapes make. */
const NOTES = [0, 3, 5, 7, 10, 12, 15, 17, 19, 22].map((s) => 220 * Math.pow(2, s / 12));
/** At most one shape tone this often (seconds). */
const TONE_GAP = 0.17;

interface Tile {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

const rgba = (c: readonly number[], a: number): string => `rgba(${Math.round(c[0]!)},${Math.round(c[1]!)},${Math.round(c[2]!)},${a.toFixed(3)})`;

/** Overshoots a little, then settles (0..1 in, about 0..1 out). */
const easeOutBack = (t: number): number => {
  const u = Math.min(1, Math.max(0, t)) - 1;
  return 1 + 2.2 * u * u * u + 1.2 * u * u;
};

/** One shape at its place, `k` its size share (animating in). World units. */
function drawShape(ctx: CanvasRenderingContext2D, s: Shape, x: number, y: number, k: number): void {
  const r = s.r * k;
  if (r <= 0.05) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(s.angle);
  ctx.fillStyle = rgba(s.colour, s.alpha);
  ctx.beginPath();
  outline(ctx, s.kind, r);
  if (s.kind === 'ring') {
    ctx.strokeStyle = rgba(s.colour, s.alpha);
    ctx.lineWidth = Math.max(2.2, r * 0.05);
    ctx.stroke();
  } else ctx.fill();
  ctx.restore();
}

/** A shape's outline, centred, pointing along +x. */
function outline(ctx: CanvasRenderingContext2D, kind: ShapeKind, r: number): void {
  switch (kind) {
    case 'circle':
    case 'ring':
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      break;
    case 'square':
      ctx.rect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
      break;
    case 'triangle':
      ctx.moveTo(r * 1.15, 0);
      ctx.lineTo(-r * 0.6, r);
      ctx.lineTo(-r * 0.6, -r);
      ctx.closePath();
      break;
    case 'bar':
      ctx.rect(-r * 1.2, -r * 0.4, r * 2.4, r * 0.8);
      break;
  }
}

export class AloneStage implements PlayableStage {
  readonly handling: HandlingModel;
  nextStage = null;
  private readonly pilot: Pilot;
  private sim: AloneSim;
  private width: number;
  private height: number;
  /** Pixels (CSS) per world unit. */
  private zoom = 1;
  private camX = 0;
  private camY = 0;
  private time = 0;
  /** A left click since the last update (an event, so even a very quick click counts). */
  private clicked = false;
  private readonly unhookClick: () => void;
  /** Shapes still animating in, not yet baked. */
  private live: Shape[] = [];
  private readonly tiles = new Map<string, Tile>();
  /** Device pixels per world unit the tiles were baked at (they are re-baked when it changes). */
  private tileScale = 0;
  private tileSize = 0;
  private lastTone = -1;
  /** The pen's look: the kind it lays now, and a soft turn toward the heading. */
  private penKind: ShapeKind = 'circle';
  private penAngle = 0;

  static readonly help: string[] = ['Move: the trail leaves shapes', '<b>Click</b> scatters shapes · <b>linger</b> grows a ring', '<b>Esc</b> menu'];

  constructor(
    private readonly input: MouseInput,
    private readonly audio: AudioManager,
    width: number,
    height: number,
    params: HandlingParams,
    camera: CameraSettings,
    movement?: MovementStyle,
  ) {
    this.width = width;
    this.height = height;
    this.handling = new HandlingModel(0, 0, params, movement);
    this.handling.scale = 1;
    this.pilot = new Pilot(input, this.handling, camera);
    this.sim = new AloneSim(Math.floor(Math.random() * 1e9));
    this.resize(width, height);
    this.unhookClick = input.onClick((button) => {
      if (button === 0) this.clicked = true;
    });
    audio.playMusic('alone');
    audio.setQuiet(true);
  }

  dispose(): void {
    this.unhookClick();
    this.audio.setQuiet(false);
  }

  /** Start over in an empty void. */
  restart(): void {
    this.sim = new AloneSim(Math.floor(Math.random() * 1e9));
    this.handling.reset(0, 0);
    this.pilot.reset();
    this.camX = this.camY = 0;
    this.live = [];
    this.tiles.clear();
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.zoom = Math.min(width, height) / 1000;
  }

  private get view(): View {
    return { camX: this.camX, camY: this.camY, zoom: this.zoom, width: this.width, height: this.height };
  }

  update(dt: number): void {
    this.time += dt;
    this.audio.setQuiet(true); // the title screen may have woken the music
    const clicked = this.clicked;
    this.clicked = false;

    const steer = this.pilot.target(this.view);
    this.handling.update(dt, steer.x, steer.y, steer.ride);
    const s = this.handling.state;
    this.sim.step(dt, s, clicked);
    [this.camX, this.camY] = this.pilot.follow(dt, this.view, s.x, s.y);

    this.penKind = kindFor(s.speedNorm, s.turn);
    this.penAngle = s.heading;

    // New shapes animate in; a few of them sound, faintly, with an echo that stays too long.
    for (const shape of this.sim.fresh) {
      this.live.push(shape);
      if (this.time - this.lastTone >= TONE_GAP && shape.kind !== 'ring') {
        this.lastTone = this.time;
        const lane = Math.floor((this.sim.travelled / ALONE.colourLength) % 5);
        const note = NOTES[(SHAPE_KINDS.indexOf(shape.kind) * 2 + lane) % NOTES.length]!;
        this.audio.playTone({ freq: note * (1 + (Math.random() - 0.5) * 0.006), duration: 0.55, gain: 0.035, type: 'sine', echo: true });
      }
    }
    this.sim.fresh = [];
    for (let i = 0; i < this.sim.bloomsKept.length; i++) this.audio.playTone({ freq: 110, endFreq: 104, duration: 1.8, gain: 0.07, type: 'sine', echo: true });
    this.sim.bloomsKept = [];
    if (clicked) {
      for (const [i, n] of [0, 2, 4].entries()) this.audio.playTone({ freq: NOTES[n]! * 2, duration: 0.9, gain: 0.04, type: 'sine', delay: i * 0.05, echo: true });
    }

    // Shapes that have settled go into their chunks' pictures (if those are kept now).
    const settled = this.live.filter((sh) => this.sim.time - sh.born >= ALONE.live);
    if (settled.length > 0) {
      this.live = this.live.filter((sh) => this.sim.time - sh.born < ALONE.live);
      for (const sh of settled) this.bakeShape(sh);
    }
  }

  // --- Drawing ---------------------------------------------------------------------------------

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const dpr = ctx.getTransform().a || 1;
    ctx.fillStyle = BACKGROUND;
    ctx.fillRect(0, 0, width, height);

    // Tiles are baked at a whole number of device pixels per chunk, so neighbours meet without seams.
    const size = Math.max(16, Math.round(ALONE.chunk * this.zoom * dpr));
    if (size !== this.tileSize) {
      this.tileSize = size;
      this.tileScale = size / ALONE.chunk;
      this.tiles.clear();
    }
    const k = this.tileScale;
    const ox = Math.round((width * dpr) / 2 - this.camX * k);
    const oy = Math.round((height * dpr) / 2 - this.camY * k);
    const x0 = Math.floor(-ox / size);
    const x1 = Math.floor((width * dpr - ox) / size);
    const y0 = Math.floor(-oy / size);
    const y1 = Math.floor((height * dpr - oy) / size);

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const tile = this.tile(cx, cy);
        if (tile) ctx.drawImage(tile.canvas, ox + cx * size, oy + cy * size);
      }
    }
    // The world, in units, lined up with the tiles.
    ctx.setTransform(k, 0, 0, k, ox, oy);
    const bloom = this.sim.bloom;
    if (bloom && bloom.r > 0.5) {
      const breathe = 0.5 + 0.5 * Math.sin(this.time * 2.2);
      ctx.strokeStyle = `rgba(120, 120, 128, ${(0.18 + 0.12 * breathe).toFixed(3)})`;
      ctx.lineWidth = Math.max(1.5, bloom.r * 0.04);
      ctx.beginPath();
      ctx.arc(bloom.x, bloom.y, bloom.r, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const sh of this.live) {
      const t = (this.sim.time - sh.born) / ALONE.live;
      const fly = 1 - Math.pow(1 - Math.min(1, t * 1.6), 3);
      drawShape(ctx, sh, sh.fromX + (sh.x - sh.fromX) * fly, sh.fromY + (sh.y - sh.fromY) * fly, easeOutBack(t * 1.8));
    }
    this.drawPen(ctx);
    ctx.restore();

    this.drawVignette(ctx, width, height);
  }

  /** You: a thin grey outline of the shape you are laying, turning with you. */
  private drawPen(ctx: CanvasRenderingContext2D): void {
    const s = this.handling.state;
    const r = 9 + 5 * s.speedNorm + 0.8 * Math.sin(this.time * 3);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(this.penAngle);
    ctx.beginPath();
    outline(ctx, this.penKind === 'ring' ? 'circle' : this.penKind, r);
    ctx.strokeStyle = 'rgba(60, 60, 66, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  /** A faint grey at the edges that breathes very slowly: the void is not quite empty. */
  private drawVignette(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const a = 0.16 + 0.06 * Math.sin(this.time * 0.27);
    const r = Math.hypot(width, height) / 2;
    const g = ctx.createRadialGradient(width / 2, height / 2, r * 0.45, width / 2, height / 2, r);
    g.addColorStop(0, 'rgba(150, 150, 146, 0)');
    g.addColorStop(1, `rgba(150, 150, 146, ${a.toFixed(3)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  /** Chunk (cx, cy)'s picture, baked from its shapes when first needed; null if nothing is there. */
  private tile(cx: number, cy: number): Tile | null {
    const key = `${cx},${cy}`;
    const kept = this.tiles.get(key);
    if (kept) {
      this.tiles.delete(key); // most recently used last
      this.tiles.set(key, kept);
      return kept;
    }
    const born = this.sim.time - ALONE.live;
    const shapes = this.sim.shapesForChunk(cx, cy).filter((sh) => sh.born <= born);
    if (shapes.length === 0) return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = this.tileSize;
    const tctx = canvas.getContext('2d');
    if (!tctx) return null;
    const tile = { canvas, ctx: tctx };
    tctx.setTransform(this.tileScale, 0, 0, this.tileScale, -cx * this.tileSize, -cy * this.tileSize);
    for (const sh of shapes) drawShape(tctx, sh, sh.x, sh.y, 1);
    this.tiles.set(key, tile);
    while (this.tiles.size > TILE_CACHE) this.tiles.delete(this.tiles.keys().next().value!);
    return tile;
  }

  /** A shape that has settled is painted into every kept tile it reaches (tiles not kept bake it later). */
  private bakeShape(sh: Shape): void {
    if (this.tileSize === 0) return;
    const reach = sh.r * 1.5 + 4;
    const c = ALONE.chunk;
    for (let cy = Math.floor((sh.y - reach) / c); cy <= Math.floor((sh.y + reach) / c); cy++) {
      for (let cx = Math.floor((sh.x - reach) / c); cx <= Math.floor((sh.x + reach) / c); cx++) {
        const tile = this.tiles.get(`${cx},${cy}`);
        if (tile) drawShape(tile.ctx, sh, sh.x, sh.y, 1);
      }
    }
  }
}
