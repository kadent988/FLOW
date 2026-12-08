/**
 * ALONE (stage 6): an almost white page; moving scatters flat shapes of random kinds and sizes round you,
 * flying out from the pen and settling where they land (owner 2026-12-08). The colour is random at the
 * start; a click changes it. Rules in AloneSim.ts, the shapes and faint grain in AloneInk.ts, the hold timing
 * in AloneReset.ts; this puts it together and plays "Nowhere" (PocketSongs.ts), thinning over a long session.
 * The look and the sounds are proposals unless marked.
 *
 * The world is in screen units (handling.scale 1) and the view zooms by the screen's size. Settled shapes are
 * baked into one picture per world chunk (the most recently seen are kept), so an endless drawing costs no
 * more to draw than what is on screen.
 *
 * Hold the left button (confirmed, entry 124): the pen lifts; then the view zooms out until the whole drawing
 * is one pixel in the middle, and that pixel grows into the new cursor: a tiny copy of the drawing.
 */
import type { AudioManager } from '../../core/audio/AudioManager.js';
import { LYDIAN } from '../../core/audio/PocketSongs.js';
import type { CameraSettings } from '../../core/camera/CameraSettings.js';
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MovementStyle } from '../../core/handling/Movement.js';
import { Pilot, type View } from '../../core/handling/Pilot.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import type { PlayableStage } from '../Stage.js';
import { inkShape } from '../../core/rendering/CyanTone.js';
import { currentLook, type Look } from '../../core/rendering/Style.js';
import { drawShape, makeCyanPaper, makeGrain, rnd } from './AloneInk.js';
import { centreAt, chargeAt, cursorGrow, CURSOR_SIZE, DOT_HOLD, GROW, HOLD_START, onePixel, zoomAt, zoomSeconds } from './AloneReset.js';
import { ALONE, AloneSim, hsl, layersFor, PAPER, type Bounds, type Shape } from './AloneSim.js';

/** Chunk pictures kept at once. */
const TILE_CACHE = 48;
/** F lydian over two octaves from F4: the shapes' tones sit in the song's key. */
const NOTES = [...LYDIAN, ...LYDIAN.map((n) => n + 12)].map((s) => 349.23 * Math.pow(2, s / 12));
/** At most one shape tone this often (seconds). */
const TONE_GAP = 0.19;
/** The grain changes this many times a second. */
const GRAIN_RATE = 8;
/** The drawing's whole picture for the zoom is at most this many pixels on its longer side. */
const SNAP_MAX = 4096;
/** Shapes painted into that picture per frame while a hold gathers. */
const SNAP_PER_FRAME = 1500;

const PAPER_CSS = `rgb(${PAPER.join(',')})`;
const css = (c: readonly number[]): string => `rgb(${Math.round(c[0]!)},${Math.round(c[1]!)},${Math.round(c[2]!)})`;

interface Tile {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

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

/** Scale 0, a little over, 1. */
const settle = (t: number): number => {
  const u = Math.min(1, Math.max(0, t)) - 1;
  return 1 + 2.4 * u * u * u + 1.4 * u * u;
};

let grainTiles: HTMLCanvasElement[] | null = null;

export class AloneStage implements PlayableStage {
  readonly handling: HandlingModel;
  nextStage = null;
  private readonly pilot: Pilot;
  private sim: AloneSim;
  private width: number;
  private height: number;
  private baseZoom = 1;
  private zoom = 1;
  private camX = 0;
  private camY = 0;
  private time = 0;
  /** Seconds in ALONE this session (the music thins with it; a fold does not reset it). */
  private session = 0;
  /** A left click since the last update (an event, so even a very quick click counts). */
  private released = false;
  private readonly unhookClick: () => void;
  private held = 0;
  /** A hold has been used up: nothing counts until the button is let go. */
  private spent = false;
  private chargeShown = 0;
  private lastChargeNote = -1;
  private phase: Phase = 'play';
  private phaseTime = 0;
  private zoomPlan: { seconds: number; z0: number; z1: number; fromX: number; fromY: number; toX: number; toY: number } | null = null;
  private snap: Snapshot | null = null;
  /** The cursor made of an old drawing (after a fold), and how long it has been growing. */
  private cursor: HTMLCanvasElement | null = null;
  private cursorAge = 0;
  /** A ring of the new colour opening round the pen after a click. */
  private recolourAge = 9;
  /** Shapes still flying out, not yet baked. */
  private live: Shape[] = [];
  private readonly tiles = new Map<string, Tile>();
  private tileScale = 0;
  private tileSize = 0;
  private lastTone = -1;
  private grainPatterns: CanvasPattern[] = [];
  /** The "Background" style's paper, baked for this screen size. */
  private cyanPaper: { w: number; h: number; sheet: HTMLCanvasElement } | null = null;
  /** The style the baked tiles were painted in (they are painted again when it changes). */
  private tileLook: Look = 'normal';
  private seed = Math.floor(Math.random() * 1e9);
  private pixelRatio = 1;

  static readonly help: string[] = ['Move: shapes trail round you', '<b>Click</b> changes the colour', '<b>Hold</b> to fold the drawing away', '<b>Esc</b> menu'];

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

  /** Start over on an empty page, with the plain pen. */
  restart(): void {
    this.newPage();
    this.cursor = null;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.baseZoom = Math.min(width, height) / 1000;
    if (this.phase === 'play') this.zoom = this.baseZoom;
  }

  private get view(): View {
    return { camX: this.camX, camY: this.camY, zoom: this.zoom, width: this.width, height: this.height };
  }

  // --- Update ----------------------------------------------------------------------------------

  update(dt: number): void {
    this.time += dt;
    this.session += dt;
    this.audio.setMusicLayers(layersFor(this.sim.count, this.session));
    if (this.phase === 'zoom') return this.stepZoom(dt);
    if (this.phase === 'dot') return this.stepDot(dt);

    // A short press is a click (a new colour); a long one gathers toward the fold.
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
    this.recolourAge += dt;

    const steer = this.pilot.target(this.view);
    this.handling.update(dt, steer.x, steer.y, steer.ride);
    const s = this.handling.state;
    if (charge > 0) {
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
      this.sim.step(dt, s);
    }
    if (clicked) {
      this.sim.recolour();
      this.recolourAge = 0;
      const base = Math.floor((this.sim.hue / 360) * 7);
      for (const [i, n] of [0, 2, 4].entries()) this.audio.playTone({ freq: NOTES[base + n]!, duration: 0.8, gain: 0.03, type: 'sine', delay: i * 0.05, echo: true });
    }
    [this.camX, this.camY] = this.pilot.follow(dt, this.view, s.x, s.y);

    // New shapes fly out; a few of them sound, faintly, pitched by their size.
    for (const shape of this.sim.fresh) {
      this.live.push(shape);
      if (this.time - this.lastTone >= TONE_GAP) {
        this.lastTone = this.time;
        const size = (shape.r - ALONE.sizeMin) / (ALONE.sizeMax - ALONE.sizeMin);
        const note = NOTES[Math.max(0, Math.min(NOTES.length - 1, Math.round((1 - size) * (NOTES.length - 1))))]!;
        this.audio.playTone({ freq: note * (1 + (Math.random() - 0.5) * 0.006), duration: 0.4, gain: 0.018, type: 'sine', echo: true });
      }
    }
    this.sim.fresh = [];

    const settled = this.live.filter((sh) => this.sim.time - sh.born >= ALONE.live);
    if (settled.length > 0) {
      this.live = this.live.filter((sh) => this.sim.time - sh.born < ALONE.live);
      for (const sh of settled) this.bakeShape(sh);
    }
  }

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
    this.audio.playTone({ freq: 1400, endFreq: 70, duration: this.zoomPlan.seconds, gain: 0.035, type: 'sine', echo: true });
    for (let i = 0; i < 6; i++) this.audio.playTone({ freq: NOTES[13 - i * 2]!, duration: 0.7, gain: 0.022, type: 'sine', delay: 0.15 + i * 0.22, echo: true });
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
    // The pixel becomes the cursor: a tiny copy of the drawing, and the page is empty again.
    if (this.snap) this.cursor = shrink(this.snap.canvas, 160);
    this.cursorAge = 0;
    this.newPage();
    this.audio.playTone({ freq: 523.25, endFreq: 698.46, duration: 0.35, gain: 0.04, type: 'sine', echo: true });
  }

  private newPage(): void {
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
    for (; snap.next < end; snap.next++) paint(snap.ctx, snap.list[snap.next]!, 1, 1);
  }

  // --- Drawing ---------------------------------------------------------------------------------

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const dpr = ctx.getTransform().a || 1;
    this.pixelRatio = dpr;
    const W = Math.round(width * dpr);
    const H = Math.round(height * dpr);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const look = currentLook();
    if (look !== this.tileLook) {
      this.tileLook = look;
      this.tiles.clear();
    }
    if (look !== 'normal') {
      if (!this.cyanPaper || this.cyanPaper.w !== W || this.cyanPaper.h !== H) this.cyanPaper = { w: W, h: H, sheet: makeCyanPaper(W, H) };
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.cyanPaper.sheet, 0, 0, W, H);
    } else {
      ctx.fillStyle = PAPER_CSS;
      ctx.fillRect(0, 0, W, H);
    }
    if (this.phase === 'play') this.drawWorld(ctx, width, height, dpr);
    else this.drawFolding(ctx, width, height, dpr);
    this.drawGrain(ctx, W, H, dpr);
    if (look === 'cyanotype') {
      // A thin, slightly uneven ink edge round the sheet, like the covers'.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.strokeStyle = 'rgba(24, 58, 118, 0.8)';
      ctx.lineWidth = Math.max(1.5, 2.2 * dpr);
      ctx.strokeRect(ctx.lineWidth / 2, ctx.lineWidth / 2, W - ctx.lineWidth, H - ctx.lineWidth);
    }
    ctx.restore();
  }

  private drawWorld(ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number): void {
    const size = Math.max(16, Math.round(ALONE.chunk * this.zoom * dpr));
    if (size !== this.tileSize) {
      this.tileSize = size;
      this.tileScale = size / ALONE.chunk;
      this.tiles.clear();
    }
    const k = this.tileScale;
    // While a hold gathers, everything trembles a little, more as it builds.
    const beat = Math.floor(this.time * GRAIN_RATE);
    const shake = this.chargeShown * 3 * dpr;
    const ox = Math.round((width * dpr) / 2 - this.camX * k + (rnd(beat, 1) - 0.5) * shake);
    const oy = Math.round((height * dpr) / 2 - this.camY * k + (rnd(beat, 2) - 0.5) * shake);
    for (let cy = Math.floor(-oy / size); cy <= Math.floor((height * dpr - oy) / size); cy++) {
      for (let cx = Math.floor(-ox / size); cx <= Math.floor((width * dpr - ox) / size); cx++) {
        const tile = this.tile(cx, cy);
        if (tile) ctx.drawImage(tile.canvas, ox + cx * size, oy + cy * size);
      }
    }
    ctx.setTransform(k, 0, 0, k, ox, oy);
    for (const sh of this.live) {
      const t = (this.sim.time - sh.born) / ALONE.live;
      const fly = 1 - Math.pow(1 - Math.min(1, t * 1.4), 3);
      paint(ctx, sh, settle(t * 1.3), 1, sh.fromX + (sh.x - sh.fromX) * fly, sh.fromY + (sh.y - sh.fromY) * fly);
    }
    this.drawPen(ctx);
  }

  /** You: a plain ring (unchanged), or, after a fold, your old drawing; a ring of the new colour after a click. */
  private drawPen(ctx: CanvasRenderingContext2D): void {
    const s = this.handling.state;
    if (this.recolourAge < 0.7) {
      const u = this.recolourAge / 0.7;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 14 + 60 * (1 - Math.pow(1 - u, 3)), 0, Math.PI * 2);
      ctx.lineWidth = 3 * (1 - u) + 0.5;
      ctx.strokeStyle = css(hsl(this.sim.hue, 70, 62));
      ctx.globalAlpha = 1 - u;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (this.cursor) {
      const px = this.cursorAge < GROW ? cursorGrow(this.cursorAge, this.pixelRatio) : CURSOR_SIZE;
      const units = px / this.zoom;
      const c = this.cursor;
      const f = units / Math.max(c.width, c.height);
      ctx.drawImage(c, s.x - (c.width * f) / 2, s.y - (c.height * f) / 2, c.width * f, c.height * f);
      return;
    }
    // A small dot of the current colour inside the ring shows what you are laying.
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3, 0, Math.PI * 2);
    ctx.fillStyle = css(hsl(this.sim.hue, 70, 62));
    ctx.fill();
    ctx.beginPath();
    ctx.arc(s.x, s.y, 9 + 4 * s.speedNorm, 0, Math.PI * 2);
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = `rgba(60,60,66,${(0.7 + 0.3 * this.chargeShown).toFixed(3)})`;
    ctx.stroke();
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
    if (this.phase === 'dot') {
      // A thin ring opens round the pixel as it lands.
      const u = Math.min(1, this.phaseTime / DOT_HOLD);
      ctx.beginPath();
      ctx.arc((width * dpr) / 2, (height * dpr) / 2, (4 + 40 * u) * dpr, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(50,50,58,${(0.5 * (1 - u)).toFixed(3)})`;
      ctx.lineWidth = 1.2 * dpr;
      ctx.stroke();
    }
  }

  private drawGrain(ctx: CanvasRenderingContext2D, W: number, H: number, dpr: number): void {
    if (!grainTiles) grainTiles = [makeGrain(3), makeGrain(5), makeGrain(8)];
    if (this.grainPatterns.length === 0) this.grainPatterns = grainTiles.map((t) => ctx.createPattern(t, 'repeat')!).filter(Boolean);
    const beat = Math.floor(this.time * GRAIN_RATE);
    const pat = this.grainPatterns[beat % this.grainPatterns.length];
    if (!pat) return;
    pat.setTransform(new DOMMatrix([dpr, 0, 0, dpr, Math.floor(rnd(beat, 7) * 256), Math.floor(rnd(beat, 8) * 256)]));
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = 0.14;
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
      this.tiles.delete(key);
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
    tctx.setTransform(this.tileScale, 0, 0, this.tileScale, -cx * this.tileSize, -cy * this.tileSize);
    for (const sh of shapes) paint(tctx, sh, 1, 1);
    const tile = { canvas, ctx: tctx };
    this.tiles.set(key, tile);
    while (this.tiles.size > TILE_CACHE) this.tiles.delete(this.tiles.keys().next().value!);
    return tile;
  }

  /** A shape that has settled is painted into every kept tile it reaches (tiles not kept bake it later). */
  private bakeShape(sh: Shape): void {
    if (this.tileSize === 0) return;
    const reach = sh.r * 1.6 + 2;
    const c = ALONE.chunk;
    for (let cy = Math.floor((sh.y - reach) / c); cy <= Math.floor((sh.y + reach) / c); cy++) {
      for (let cx = Math.floor((sh.x - reach) / c); cx <= Math.floor((sh.x + reach) / c); cx++) {
        const tile = this.tiles.get(`${cx},${cy}`);
        if (tile) paint(tile.ctx, sh, 1, 1);
      }
    }
  }
}

/** One shape at `grow` of its size (at (x, y), its resting place by default). */
function paint(ctx: CanvasRenderingContext2D, sh: Shape, grow: number, _alpha: number, x = sh.x, y = sh.y): void {
  if (grow <= 0.01) return;
  // The full Cyanotype style (owner 2026-12-08): shapes in Prussian-blue ink with a hint of their own colour.
  drawShape(ctx, sh.kind, x, y, sh.r * grow, sh.angle, css(currentLook() === 'cyanotype' ? inkShape(sh.colour) : sh.colour));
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
