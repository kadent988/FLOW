/**
 * ALONE (stage 6): a white void; moving leaves a permanent trail of shapes, letters and symbols. Rules in
 * AloneSim.ts, the hand-drawn look in AloneInk.ts, the hold-to-reset timing in AloneReset.ts; this puts it
 * together, plays its song ("Nowhere", PocketSongs.ts) and the faint tones. Look and sounds are proposals.
 *
 * The world is in screen units (handling.scale 1) and the view zooms by the screen's size. Settled shapes are
 * baked into one picture per world chunk (the most recently seen are kept, the rest re-baked from the shapes
 * when seen again), so an endless trail costs no more to draw than what is on screen.
 *
 * Hold the left button (owner, entry 124): the pen lifts and ink gathers round it; then the view zooms out
 * until the whole drawing is one pixel in the middle, and that pixel grows into the new cursor: a tiny copy of
 * the drawing. The void starts empty again. A short click still scatters shapes.
 */
import type { AudioManager } from '../../core/audio/AudioManager.js';
import { LYDIAN } from '../../core/audio/PocketSongs.js';
import type { CameraSettings } from '../../core/camera/CameraSettings.js';
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MovementStyle } from '../../core/handling/Movement.js';
import { Pilot, type View } from '../../core/handling/Pilot.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import type { PlayableStage } from '../Stage.js';
import { drawShape, HAND_FONT, inkLine, inkPoints, makeGrain, makePaper, rnd, trace } from './AloneInk.js';
import { centreAt, chargeAt, cursorGrow, CURSOR_SIZE, DOT_HOLD, GROW, HOLD_START, onePixel, zoomAt, zoomSeconds } from './AloneReset.js';
import { ALONE, AloneSim, kindFor, layersFor, SHAPE_KINDS, type Bounds, type Shape, type ShapeKind } from './AloneSim.js';

/** Chunk pictures kept at once. */
const TILE_CACHE = 48;
/** F lydian over two octaves from F4: the shapes' tones sit in the song's key. */
const NOTES = [...LYDIAN, ...LYDIAN.map((n) => n + 12)].map((s) => 349.23 * Math.pow(2, s / 12));
/** At most one shape tone this often (seconds). */
const TONE_GAP = 0.17;
/** Hand-drawn animation runs "on twos": the wobble is redrawn this many times a second. */
const BOIL_RATE = 8;
/** The drawing's whole picture for the zoom is at most this many pixels on its longer side. */
const SNAP_MAX = 4096;
/** Shapes painted into that picture per frame while a hold gathers. */
const SNAP_PER_FRAME = 1200;

interface Tile {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/** The whole drawing in one picture (for the zoom), painted a little each frame while the hold gathers. */
interface Snapshot {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** Pixels per world unit. */
  scale: number;
  bounds: Bounds;
  list: Shape[];
  next: number;
}

type Phase = 'play' | 'zoom' | 'dot';

/** Overshoots a little, then settles (0..1 in, about 0..1 out). */
const easeOutBack = (t: number): number => {
  const u = Math.min(1, Math.max(0, t)) - 1;
  return 1 + 2.2 * u * u * u + 1.2 * u * u;
};

let grainTiles: HTMLCanvasElement[] | null = null;

export class AloneStage implements PlayableStage {
  readonly handling: HandlingModel;
  nextStage = null;
  private readonly pilot: Pilot;
  private sim: AloneSim;
  private width: number;
  private height: number;
  /** Pixels (CSS) per world unit for this screen; `zoom` is the one used now (smaller during a reset). */
  private baseZoom = 1;
  private zoom = 1;
  private camX = 0;
  private camY = 0;
  private time = 0;
  /** A left click since the last update (an event, so even a very quick click counts). */
  private released = false;
  private readonly unhookClick: () => void;
  /** Seconds the left button has been held. */
  private held = 0;
  /** A hold has been used up: nothing counts until the button is let go. */
  private spent = false;
  /** The hold's effect as shown (eases back when let go early). */
  private chargeShown = 0;
  private lastChargeNote = -1;
  private phase: Phase = 'play';
  private phaseTime = 0;
  private zoomPlan: { seconds: number; z0: number; z1: number; fromX: number; fromY: number; toX: number; toY: number } | null = null;
  private snap: Snapshot | null = null;
  /** The cursor made of an old drawing (after a reset), and how long it has been growing. */
  private cursor: HTMLCanvasElement | null = null;
  private cursorAge = 0;
  /** Shapes still animating in, not yet baked. */
  private live: Shape[] = [];
  private readonly tiles = new Map<string, Tile>();
  private tileScale = 0;
  private tileSize = 0;
  private lastTone = -1;
  private penKind: ShapeKind = 'circle';
  private penAngle = 0;
  private paper: HTMLCanvasElement | null = null;
  private grainPatterns: CanvasPattern[] = [];
  private seed = Math.floor(Math.random() * 1e9);

  static readonly help: string[] = ['Move: the trail leaves shapes and words', '<b>Click</b> scatters · <b>linger</b> grows a ring', '<b>Hold</b> to fold the drawing away', '<b>Esc</b> menu'];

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
    this.sim = new AloneSim(this.seed);
    this.resize(width, height);
    this.unhookClick = input.onClick((button) => {
      if (button === 0) this.released = true;
    });
    audio.playMusic('alone');
    audio.setSong('alone');
    audio.setMusicLayers(0);
  }

  dispose(): void {
    this.unhookClick();
  }

  /** Start over in an empty void, with the plain pen. */
  restart(): void {
    this.newVoid();
    this.cursor = null;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.baseZoom = Math.min(width, height) / 1000;
    if (this.phase === 'play') this.zoom = this.baseZoom;
    this.paper = null;
  }

  private get view(): View {
    return { camX: this.camX, camY: this.camY, zoom: this.zoom, width: this.width, height: this.height };
  }

  private get boil(): number {
    return Math.floor(this.time * BOIL_RATE);
  }

  // --- Update ----------------------------------------------------------------------------------

  update(dt: number): void {
    this.time += dt;
    this.audio.setMusicLayers(layersFor(this.sim.count));
    if (this.phase === 'zoom') return this.stepZoom(dt);
    if (this.phase === 'dot') return this.stepDot(dt);

    // A short press is a click; a long one gathers toward the reset (let go early and nothing happens).
    const down = this.input.isDown(0);
    const released = this.released;
    this.released = false;
    let clicked = false;
    if (down) {
      if (!this.spent) this.held += dt;
    } else {
      if (released && this.held < HOLD_START && !this.spent) clicked = true;
      this.held = 0;
      this.spent = false;
    }
    const charge = chargeAt(this.held);
    this.chargeShown += (charge - this.chargeShown) * (1 - Math.exp(-(charge > this.chargeShown ? 30 : 8) * dt));
    this.cursorAge += dt;

    const steer = this.pilot.target(this.view);
    this.handling.update(dt, steer.x, steer.y, steer.ride);
    const s = this.handling.state;
    if (charge > 0) {
      // The pen lifts off the paper while the hold gathers; the drawing is painted into one picture meanwhile.
      this.sim.lift(s.x, s.y);
      this.bakeSnapshot(SNAP_PER_FRAME);
      const note = Math.floor(charge * 9);
      if (note !== this.lastChargeNote) {
        this.lastChargeNote = note;
        this.audio.playTone({ freq: NOTES[Math.min(NOTES.length - 1, note + 3)]!, duration: 0.3, gain: 0.03, type: 'sine', echo: true });
      }
      if (charge >= 1) this.startZoom();
    } else {
      this.snap = null;
      this.lastChargeNote = -1;
      this.sim.step(dt, s, clicked);
    }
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
        this.audio.playTone({ freq: note * (1 + (Math.random() - 0.5) * 0.006), duration: shape.kind === 'glyph' ? 0.25 : 0.5, gain: 0.022, type: 'sine', echo: true });
      }
    }
    this.sim.fresh = [];
    for (let i = 0; i < this.sim.bloomsKept.length; i++) this.audio.playTone({ freq: 87.3, endFreq: 84, duration: 1.8, gain: 0.06, type: 'sine', echo: true });
    this.sim.bloomsKept = [];
    if (clicked) {
      for (const [i, n] of [0, 2, 4].entries()) this.audio.playTone({ freq: NOTES[n + 7]!, duration: 0.9, gain: 0.035, type: 'sine', delay: i * 0.05, echo: true });
    }

    // Shapes that have settled go into their chunks' pictures (if those are kept now).
    const settled = this.live.filter((sh) => this.sim.time - sh.born >= ALONE.live);
    if (settled.length > 0) {
      this.live = this.live.filter((sh) => this.sim.time - sh.born < ALONE.live);
      for (const sh of settled) this.bakeShape(sh);
    }
  }

  /** The hold has gathered: zoom out until the drawing is one pixel (or, with nothing drawn, just let go). */
  private startZoom(): void {
    this.held = 0;
    this.spent = true;
    const b = this.sim.bounds;
    if (!b || this.sim.count === 0) {
      this.audio.playTone({ freq: 220, endFreq: 196, duration: 0.6, gain: 0.04, type: 'sine', echo: true });
      return;
    }
    this.bakeSnapshot(Infinity);
    const size = Math.max(b.x1 - b.x0, b.y1 - b.y0);
    const z0 = this.zoom;
    const z1 = Math.min(z0 * 0.5, onePixel(size, this.pixelRatio));
    this.zoomPlan = { seconds: zoomSeconds(z0 / z1), z0, z1, fromX: this.camX, fromY: this.camY, toX: (b.x0 + b.x1) / 2, toY: (b.y0 + b.y1) / 2 };
    this.phase = 'zoom';
    this.phaseTime = 0;
    this.chargeShown = 0;
    this.audio.playTone({ freq: 1400, endFreq: 70, duration: this.zoomPlan.seconds, gain: 0.04, type: 'sine', echo: true });
    for (let i = 0; i < 6; i++) this.audio.playTone({ freq: NOTES[13 - i * 2]!, duration: 0.7, gain: 0.025, type: 'sine', delay: 0.15 + i * 0.22, echo: true });
  }

  private stepZoom(dt: number): void {
    const p = this.zoomPlan!;
    this.phaseTime += dt;
    this.zoom = zoomAt(this.phaseTime, p.seconds, p.z0, p.z1);
    const c = centreAt(this.phaseTime, p.seconds);
    this.camX = p.fromX + (p.toX - p.fromX) * c;
    this.camY = p.fromY + (p.toY - p.fromY) * c;
    if (this.phaseTime >= p.seconds) {
      this.phase = 'dot';
      this.phaseTime = 0;
      this.audio.playTone({ freq: 1760, duration: 0.5, gain: 0.03, type: 'sine', echo: true });
    }
  }

  private stepDot(dt: number): void {
    this.phaseTime += dt;
    if (this.phaseTime < DOT_HOLD) return;
    // The pixel becomes the cursor: a tiny copy of the drawing, and the void is empty again.
    if (this.snap) this.cursor = shrink(this.snap.canvas, 160);
    this.cursorAge = 0;
    this.newVoid();
    this.audio.playTone({ freq: 523.25, endFreq: 698.46, duration: 0.35, gain: 0.04, type: 'sine', echo: true });
  }

  private newVoid(): void {
    this.seed = (this.seed * 7 + 13) % 1e9;
    this.sim = new AloneSim(this.seed);
    this.handling.reset(0, 0);
    this.pilot.reset();
    this.camX = this.camY = 0;
    this.zoom = this.baseZoom;
    this.live = [];
    this.tiles.clear();
    this.snap = null;
    this.zoomPlan = null;
    this.phase = 'play';
    this.held = 0;
    this.spent = true;
    this.chargeShown = 0;
  }

  private pixelRatio = 1;

  /** Paint the next `count` shapes into the drawing's whole picture (starting it if needed). */
  private bakeSnapshot(count: number): void {
    const b = this.sim.bounds;
    if (!b) return;
    if (!this.snap) {
      const w = b.x1 - b.x0;
      const h = b.y1 - b.y0;
      const scale = Math.min(this.baseZoom * this.pixelRatio, SNAP_MAX / Math.max(w, h, 1));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.ceil(w * scale));
      canvas.height = Math.max(1, Math.ceil(h * scale));
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(scale, 0, 0, scale, -b.x0 * scale, -b.y0 * scale);
      this.snap = { canvas, ctx, scale, bounds: { ...b }, list: this.sim.all(), next: 0 };
    }
    const snap = this.snap;
    const end = Math.min(snap.list.length, snap.next + count);
    for (; snap.next < end; snap.next++) {
      const sh = snap.list[snap.next]!;
      drawShape(snap.ctx, sh, sh.x, sh.y, 1);
    }
  }

  // --- Drawing ---------------------------------------------------------------------------------

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const dpr = ctx.getTransform().a || 1;
    this.pixelRatio = dpr;
    const W = Math.round(width * dpr);
    const H = Math.round(height * dpr);
    if (!this.paper || this.paper.width !== W || this.paper.height !== H) this.paper = makePaper(W, H, 11);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.paper, 0, 0);

    if (this.phase === 'play') this.drawWorld(ctx, width, height, dpr);
    else this.drawFolding(ctx, width, height, dpr);

    this.drawGrain(ctx, W, H, dpr);
    ctx.restore();
  }

  /** The drawing at its normal size, the shapes still arriving, the hold's effect and you. */
  private drawWorld(ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number): void {
    const size = Math.max(16, Math.round(ALONE.chunk * this.zoom * dpr));
    if (size !== this.tileSize) {
      this.tileSize = size;
      this.tileScale = size / ALONE.chunk;
      this.tiles.clear();
    }
    const k = this.tileScale;
    const ox = Math.round((width * dpr) / 2 - this.camX * k);
    const oy = Math.round((height * dpr) / 2 - this.camY * k);
    // While a hold gathers, everything trembles a little, more as it builds.
    const shake = this.chargeShown * 3 * dpr;
    const jx = Math.round((rnd(this.boil, 1) - 0.5) * shake);
    const jy = Math.round((rnd(this.boil, 2) - 0.5) * shake);
    for (let cy = Math.floor(-oy / size); cy <= Math.floor((height * dpr - oy) / size); cy++) {
      for (let cx = Math.floor(-ox / size); cx <= Math.floor((width * dpr - ox) / size); cx++) {
        const tile = this.tile(cx, cy);
        if (tile) ctx.drawImage(tile.canvas, ox + cx * size + jx, oy + cy * size + jy);
      }
    }
    ctx.setTransform(k, 0, 0, k, ox + jx, oy + jy);
    const bloom = this.sim.bloom;
    if (bloom && bloom.r > 0.5) {
      // A pencil circle, redrawn on twos.
      trace(ctx, inkPoints('circle', bloom.r, this.boil * 3.1));
      ctx.strokeStyle = 'rgba(60, 50, 45, 0.28)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }
    for (const sh of this.live) {
      const t = (this.sim.time - sh.born) / ALONE.live;
      const fly = 1 - Math.pow(1 - Math.min(1, t * 1.6), 3);
      drawShape(ctx, sh, sh.fromX + (sh.x - sh.fromX) * fly, sh.fromY + (sh.y - sh.fromY) * fly, easeOutBack(t * 1.8), t < 0.8 ? this.boil : 0);
    }
    ctx.setTransform(k, 0, 0, k, ox, oy);
    if (this.chargeShown > 0.01) this.drawGather(ctx);
    this.drawPen(ctx);
  }

  /** The hold's effect: ink ticks and little stars closing in round you, the edges of the paper darkening. */
  private drawGather(ctx: CanvasRenderingContext2D): void {
    const s = this.handling.state;
    const c = this.chargeShown;
    const R = 160 - 125 * c * c;
    const spin = this.time * 1.6;
    for (let i = 0; i < 14; i++) {
      const a = spin + (i / 14) * Math.PI * 2;
      const r0 = R * (0.92 + 0.12 * rnd(this.boil, i));
      const len = 22 * (1 - c * 0.5);
      inkLine(ctx, s.x + Math.cos(a) * r0, s.y + Math.sin(a) * r0, s.x + Math.cos(a) * (r0 + len), s.y + Math.sin(a) * (r0 + len), 2.2, this.boil * 31 + i, Math.min(0.9, c * 3));
    }
    ctx.save();
    ctx.font = `${Math.round(14 + 6 * c)}px ${HAND_FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = `rgba(40, 31, 29, ${Math.min(0.85, c * 2).toFixed(3)})`;
    for (let i = 0; i < 5; i++) {
      const a = -spin * 1.3 + (i / 5) * Math.PI * 2;
      ctx.fillText(['✶', '*', '·', '✶', '+'][i]!, s.x + Math.cos(a) * R * 0.62, s.y + Math.sin(a) * R * 0.62);
    }
    ctx.restore();
  }

  /** The zoom out and the pixel: the whole drawing as one picture, shrinking into the middle. */
  private drawFolding(ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number): void {
    const snap = this.snap;
    const k = this.zoom * dpr;
    const ox = (width * dpr) / 2 - this.camX * k;
    const oy = (height * dpr) / 2 - this.camY * k;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (snap) {
      const b = snap.bounds;
      const w = (snap.canvas.width / snap.scale) * k;
      const h = (snap.canvas.height / snap.scale) * k;
      ctx.drawImage(snap.canvas, ox + b.x0 * k, oy + b.y0 * k, Math.max(w, 0.5), Math.max(h, 0.5));
      // Early on the picture is softer than the screen: the sharp chunk pictures still kept go over it.
      const sharp = Math.min(1, Math.max(0, k / snap.scale - 1));
      if (sharp > 0 && this.tileScale > 0) {
        ctx.globalAlpha = sharp;
        const t = ALONE.chunk * k;
        for (const [key, tile] of this.tiles) {
          const [cx, cy] = key.split(',').map(Number) as [number, number];
          ctx.drawImage(tile.canvas, ox + cx * ALONE.chunk * k, oy + cy * ALONE.chunk * k, t, t);
        }
        ctx.globalAlpha = 1;
      }
    }
    const p = this.zoomPlan;
    const cx = (width * dpr) / 2;
    const cy = (height * dpr) / 2;
    if (this.phase === 'zoom' && p) {
      // Cartoon speed lines rushing in from the edges.
      const u = this.phaseTime / p.seconds;
      const a = Math.sin(Math.PI * Math.min(1, u * 1.2)) * 0.8;
      const diag = Math.hypot(width, height) * dpr * 0.5;
      for (let i = 0; i < 30; i++) {
        const ang = (i / 30) * Math.PI * 2 + rnd(this.boil, i) * 0.15;
        const r0 = diag * (0.55 + 0.25 * rnd(this.boil, i + 40));
        const r1 = r0 + diag * (0.12 + 0.2 * rnd(this.boil, i + 80));
        inkLine(ctx, cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0, cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1, (1.5 + 2 * rnd(i, 3)) * dpr, this.boil * 17 + i, a);
      }
    } else if (this.phase === 'dot') {
      // A small ink ring opens round the pixel as it lands.
      const u = Math.min(1, this.phaseTime / DOT_HOLD);
      ctx.save();
      ctx.translate(cx, cy);
      trace(ctx, inkPoints('circle', (4 + 40 * u) * dpr, this.boil * 1.7));
      ctx.strokeStyle = `rgba(40, 31, 29, ${(0.6 * (1 - u)).toFixed(3)})`;
      ctx.lineWidth = 1.5 * dpr;
      ctx.stroke();
      ctx.restore();
    }
  }

  /** You: the thin grey outline of the shape you are laying (unchanged), or, after a reset, your old drawing. */
  private drawPen(ctx: CanvasRenderingContext2D): void {
    const s = this.handling.state;
    if (this.cursor) {
      const px = this.cursorAge < GROW ? cursorGrow(this.cursorAge, this.pixelRatio) : CURSOR_SIZE;
      const units = px / this.zoom;
      const c = this.cursor;
      const f = units / Math.max(c.width, c.height);
      ctx.drawImage(c, s.x - (c.width * f) / 2, s.y - (c.height * f) / 2, c.width * f, c.height * f);
      return;
    }
    const r = 9 + 5 * s.speedNorm + 0.8 * Math.sin(this.time * 3);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(this.penAngle);
    ctx.beginPath();
    plainOutline(ctx, this.penKind === 'ring' || this.penKind === 'glyph' ? 'circle' : this.penKind, r);
    ctx.strokeStyle = 'rgba(60, 60, 66, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  /** Film grain over everything, a new tile and offset on every drawn frame of the boil. */
  private drawGrain(ctx: CanvasRenderingContext2D, W: number, H: number, dpr: number): void {
    if (!grainTiles) grainTiles = [makeGrain(3), makeGrain(5), makeGrain(8)];
    if (this.grainPatterns.length === 0) this.grainPatterns = grainTiles.map((t) => ctx.createPattern(t, 'repeat')!).filter(Boolean);
    const pat = this.grainPatterns[this.boil % this.grainPatterns.length];
    if (!pat) return;
    pat.setTransform(new DOMMatrix([dpr, 0, 0, dpr, Math.floor(rnd(this.boil, 7) * 256), Math.floor(rnd(this.boil, 8) * 256)]));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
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
    const reach = sh.r * 1.6 + 4;
    const c = ALONE.chunk;
    for (let cy = Math.floor((sh.y - reach) / c); cy <= Math.floor((sh.y + reach) / c); cy++) {
      for (let cx = Math.floor((sh.x - reach) / c); cx <= Math.floor((sh.x + reach) / c); cx++) {
        const tile = this.tiles.get(`${cx},${cy}`);
        if (tile) drawShape(tile.ctx, sh, sh.x, sh.y, 1);
      }
    }
  }
}

/** The pen's clean outline (the cursor keeps its first look). */
function plainOutline(ctx: CanvasRenderingContext2D, kind: ShapeKind, r: number): void {
  switch (kind) {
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
    default:
      ctx.arc(0, 0, r, 0, Math.PI * 2);
  }
}

/** A small, clean copy of a big picture (halving step by step, so it stays smooth rather than speckled). */
function shrink(src: HTMLCanvasElement, max: number): HTMLCanvasElement {
  let cur: HTMLCanvasElement = src;
  while (Math.max(cur.width, cur.height) > max * 2) {
    const next = document.createElement('canvas');
    next.width = Math.max(1, Math.round(cur.width / 2));
    next.height = Math.max(1, Math.round(cur.height / 2));
    const c = next.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(cur, 0, 0, next.width, next.height);
    cur = next;
  }
  const f = Math.min(1, max / Math.max(cur.width, cur.height));
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(cur.width * f));
  out.height = Math.max(1, Math.round(cur.height * f));
  const c = out.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.drawImage(cur, 0, 0, out.width, out.height);
  return out;
}
