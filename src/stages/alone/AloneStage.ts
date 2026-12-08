/**
 * ALONE (stage 6): the grid (ORIGIN_ROADMAP.md section 8, owner 2026-12-07). An almost white page; moving
 * fills the cells you cross with small flat squares, each with a hair of white round it, so the drawing
 * reads as a mosaic. Rules in AloneSim.ts, the faint grain in AloneInk.ts, the hold timing in AloneReset.ts;
 * this puts it together and plays "Nowhere" (PocketSongs.ts), thinning over a long session. The look and
 * the sounds are proposals unless the roadmap marks them decided.
 *
 * The world is in screen units (handling.scale 1) and the view zooms by the screen's size. Settled squares
 * are baked into one picture per chunk (the most recently seen are kept), so an endless drawing costs no
 * more to draw than what is on screen.
 *
 * Hold the left button (the confirmed hold-to-fold): the pen lifts and the grid opens out round you; then
 * the whole mosaic shrinks to one square, which stays as the new drawing's first cell. Pixels making pixels.
 */
import type { AudioManager } from '../../core/audio/AudioManager.js';
import { LYDIAN } from '../../core/audio/PocketSongs.js';
import type { CameraSettings } from '../../core/camera/CameraSettings.js';
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MovementStyle } from '../../core/handling/Movement.js';
import { Pilot, type View } from '../../core/handling/Pilot.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import type { PlayableStage } from '../Stage.js';
import { makeGrain, rnd } from './AloneInk.js';
import { centreAt, chargeAt, DOT_HOLD, HOLD_START, zoomAt, zoomSeconds } from './AloneReset.js';
import { ALONE, AloneSim, cellOf, chunkOf, layersFor, PAPER, PALETTE, shade, type Cell } from './AloneSim.js';

/** Chunk pictures kept at once. */
const TILE_CACHE = 48;
/** F lydian over two octaves from F4: the squares' tones sit in the song's key. */
const NOTES = [...LYDIAN, ...LYDIAN.map((n) => n + 12)].map((s) => 349.23 * Math.pow(2, s / 12));
/** At most one tone this often (seconds). */
const TONE_GAP = 0.17;
/** The grain changes this many times a second. */
const GRAIN_RATE = 8;
/** The folded drawing's picture is at most this many pixels across. */
const SNAP_MAX = 2048;
/** Cells painted into it per frame while a hold gathers. */
const SNAP_PER_FRAME = 3000;
/** A folded drawing's picture, as kept in its cell. */
const PICTURE_SIZE = 96;
/** The grid shows this many cells round the pen, fading out (more while a hold gathers). */
const GRID_REACH = 5;

const PAPER_CSS = `rgb(${PAPER.join(',')})`;
const css = (c: readonly number[]): string => `rgb(${Math.round(c[0]!)},${Math.round(c[1]!)},${Math.round(c[2]!)})`;

interface Tile {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/** The whole drawing in one square picture (for the fold), painted a little each frame while the hold gathers. */
interface Snapshot {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  /** World square it covers. */
  x0: number;
  y0: number;
  size: number;
  list: Cell[];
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
  /** Pixels (CSS) per world unit for this screen; `zoom` is the one used now (smaller during a fold). */
  private baseZoom = 1;
  private zoom = 1;
  private camX = 0;
  private camY = 0;
  private time = 0;
  /** Seconds in ALONE this session (the music thins with it; a fold does not reset it). */
  private session = 0;
  private held = 0;
  /** A hold has been used up: nothing counts until the button is let go. */
  private spent = false;
  private chargeShown = 0;
  private lastChargeNote = -1;
  private phase: Phase = 'play';
  private phaseTime = 0;
  private zoomPlan: { seconds: number; z0: number; z1: number; fromX: number; fromY: number; toX: number; toY: number } | null = null;
  private snap: Snapshot | null = null;
  /** Folded drawings, each kept in a cell, on a tint of the drawing's average colour (so the square reads). */
  private pictures: { canvas: HTMLCanvasElement; tint: string }[] = [];
  private foldTint = PAPER_CSS;
  /** Squares still settling in, not yet baked. */
  private live = new Map<number, Cell>();
  private readonly tiles = new Map<string, Tile>();
  private tileScale = 0;
  private tileSize = 0;
  private lastTone = -1;
  private grainPatterns: CanvasPattern[] = [];
  private seed = Math.floor(Math.random() * 1e9);
  private pixelRatio = 1;

  static readonly help: string[] = ['Move: you fill the grid', '<b>Hold</b> to fold the drawing away', '<b>Esc</b> menu'];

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
    const mid = ALONE.cell / 2;
    this.handling = new HandlingModel(mid, mid, params, movement);
    this.handling.scale = 1;
    this.pilot = new Pilot(input, this.handling, camera);
    this.sim = new AloneSim(this.seed);
    this.camX = this.camY = mid;
    this.resize(width, height);
    audio.playMusic('alone');
    audio.setSong('alone');
    audio.setMusicLayers(0);
  }

  dispose(): void {}

  /** Start over on an empty page. */
  restart(): void {
    this.newPage(null);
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

    if (this.input.isDown(0)) {
      if (!this.spent) this.held += dt;
    } else {
      this.held = 0;
      this.spent = false;
    }
    const charge = chargeAt(this.held);
    this.chargeShown += (charge - this.chargeShown) * (1 - Math.exp(-(charge > this.chargeShown ? 30 : 8) * dt));

    const steer = this.pilot.target(this.view);
    this.handling.update(dt, steer.x, steer.y, steer.ride);
    const s = this.handling.state;
    if (charge > 0) {
      // The pen lifts while the hold gathers; the drawing is painted into one picture meanwhile.
      this.sim.lift(s.x, s.y);
      this.bakeSnapshot(SNAP_PER_FRAME);
      const note = Math.floor(charge * 9);
      if (note !== this.lastChargeNote) {
        this.lastChargeNote = note;
        this.audio.playTone({ freq: NOTES[Math.min(NOTES.length - 1, note + 3)]!, duration: 0.3, gain: 0.03, type: 'sine', echo: true });
      }
      if (charge >= 1) this.startZoom();
    } else {
      if (this.held < HOLD_START) this.snap = null;
      this.lastChargeNote = -1;
      this.sim.step(dt, s);
    }
    [this.camX, this.camY] = this.pilot.follow(dt, this.view, s.x, s.y);

    // New squares pop in; a few of them sound, faintly, pitched by their colour band.
    for (const c of this.sim.fresh) {
      this.live.set(c.id, c);
      this.clearCell(c);
      if (this.time - this.lastTone >= TONE_GAP) {
        this.lastTone = this.time;
        const band = Math.round(Math.min(1, s.speedNorm) * (PALETTE.length - 1));
        const note = NOTES[(band * 2 + (c.i + c.j) % 3) % NOTES.length]!;
        this.audio.playTone({ freq: note * (1 + (Math.random() - 0.5) * 0.006), duration: 0.4, gain: 0.02, type: 'sine', echo: true });
      }
    }
    this.sim.fresh = [];
    // Deepened squares are repainted where they are; echoes pop in too, silently (never announced).
    for (const c of this.sim.changed) if (!this.live.has(c.id)) this.bakeCell(c);
    this.sim.changed = [];
    for (const c of this.sim.echoed) this.live.set(c.id, c);
    this.sim.echoed = [];

    for (const c of this.live.values()) {
      if (this.sim.time - c.born >= ALONE.live) {
        this.live.delete(c.id);
        this.bakeCell(c);
      }
    }
  }

  /** The hold has gathered: shrink the drawing to one square (or, with nothing drawn, just let go). */
  private startZoom(): void {
    this.held = 0;
    this.spent = true;
    if (!this.sim.bounds || this.sim.count === 0) {
      this.audio.playTone({ freq: 220, endFreq: 196, duration: 0.6, gain: 0.04, type: 'sine', echo: true });
      return;
    }
    this.bakeSnapshot(Infinity);
    const snap = this.snap!;
    this.foldTint = tintOf(this.sim.all());
    const z0 = this.zoom;
    // At the end the whole picture is one square the size of a cell's square.
    const z1 = Math.min(z0 * 0.5, ((ALONE.cell - 2 * ALONE.gap) * this.baseZoom) / snap.size);
    this.zoomPlan = { seconds: zoomSeconds(z0 / z1), z0, z1, fromX: this.camX, fromY: this.camY, toX: snap.x0 + snap.size / 2, toY: snap.y0 + snap.size / 2 };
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
    // The square stays: the new drawing's first cell, under the pen.
    this.newPage(this.snap ? { canvas: shrink(this.snap.canvas, PICTURE_SIZE), tint: this.foldTint } : null);
    this.audio.playTone({ freq: 523.25, endFreq: 698.46, duration: 0.35, gain: 0.04, type: 'sine', echo: true });
  }

  private newPage(picture: { canvas: HTMLCanvasElement; tint: string } | null): void {
    this.seed = (this.seed * 7 + 13) % 1e9;
    this.sim = new AloneSim(this.seed);
    this.pictures = [];
    const mid = ALONE.cell / 2;
    if (picture) {
      this.pictures.push(picture);
      this.sim.plant(0, 0, 0);
    }
    this.handling.reset(mid, mid);
    this.pilot.reset();
    this.camX = this.camY = mid;
    this.zoom = this.baseZoom;
    this.live.clear();
    this.tiles.clear();
    this.snap = null;
    this.zoomPlan = null;
    this.phase = 'play';
    this.held = 0;
    this.spent = true;
    this.chargeShown = 0;
  }

  /** Paint the next `count` cells into the drawing's square picture (starting it if needed). */
  private bakeSnapshot(count: number): void {
    const b = this.sim.bounds;
    if (!b) return;
    if (!this.snap) {
      const c = ALONE.cell;
      const w = (b.i1 - b.i0 + 1) * c;
      const h = (b.j1 - b.j0 + 1) * c;
      const size = Math.max(w, h) + 2 * c;
      const x0 = b.i0 * c - (size - w) / 2;
      const y0 = b.j0 * c - (size - h) / 2;
      const px = Math.max(8, Math.min(SNAP_MAX, Math.ceil(size * this.baseZoom * this.pixelRatio)));
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = px;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = PAPER_CSS;
      ctx.fillRect(0, 0, px, px);
      const k = px / size;
      ctx.setTransform(k, 0, 0, k, -x0 * k, -y0 * k);
      this.snap = { canvas, ctx, x0, y0, size, list: this.sim.all(), next: 0 };
    }
    const snap = this.snap;
    const end = Math.min(snap.list.length, snap.next + count);
    for (; snap.next < end; snap.next++) this.paintCell(snap.ctx, snap.list[snap.next]!, 1, false);
  }

  // --- Drawing ---------------------------------------------------------------------------------

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const dpr = ctx.getTransform().a || 1;
    this.pixelRatio = dpr;
    const W = Math.round(width * dpr);
    const H = Math.round(height * dpr);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PAPER_CSS;
    ctx.fillRect(0, 0, W, H);
    if (this.phase === 'play') this.drawWorld(ctx, width, height, dpr);
    else this.drawFolding(ctx, width, height, dpr);
    this.drawGrain(ctx, W, H, dpr);
    ctx.restore();
  }

  /** The grid near you, the mosaic, the squares still settling, and the pen's cell. */
  private drawWorld(ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number): void {
    const world = ALONE.chunk * ALONE.cell;
    const size = Math.max(16, Math.round(world * this.zoom * dpr));
    if (size !== this.tileSize) {
      this.tileSize = size;
      this.tileScale = size / world;
      this.tiles.clear();
    }
    const k = this.tileScale;
    // While a hold gathers, everything trembles a little, more as it builds.
    const beat = Math.floor(this.time * GRAIN_RATE);
    const shake = this.chargeShown * 2.5 * dpr;
    const jx = Math.round((rnd(beat, 1) - 0.5) * shake);
    const jy = Math.round((rnd(beat, 2) - 0.5) * shake);
    const ox = Math.round((width * dpr) / 2 - this.camX * k) + jx;
    const oy = Math.round((height * dpr) / 2 - this.camY * k) + jy;
    this.drawGrid(ctx, ox, oy, k, dpr);
    for (let cy = Math.floor(-oy / size); cy <= Math.floor((height * dpr - oy) / size); cy++) {
      for (let cx = Math.floor(-ox / size); cx <= Math.floor((width * dpr - ox) / size); cx++) {
        const tile = this.tile(cx, cy);
        if (tile) ctx.drawImage(tile.canvas, ox + cx * size, oy + cy * size);
      }
    }
    ctx.setTransform(k, 0, 0, k, ox, oy);
    for (const c of this.live.values()) this.paintCell(ctx, c, settle((this.sim.time - c.born) / ALONE.live), false);
    this.drawPen(ctx, k);
  }

  /** Hairlines a shade off the white, only near the pen, fading out a few cells away. */
  private drawGrid(ctx: CanvasRenderingContext2D, ox: number, oy: number, k: number, dpr: number): void {
    const s = this.handling.state;
    const c = ALONE.cell;
    const reach = GRID_REACH + 6 * this.chargeShown;
    const pi = s.x / c;
    const pj = s.y / c;
    const line = Math.max(1, Math.round(dpr));
    const at = (v: number, o: number): number => Math.round(o + v * c * k);
    for (let i = Math.floor(pi - reach); i <= Math.ceil(pi + reach); i++) {
      for (let j = Math.floor(pj - reach); j <= Math.ceil(pj + reach); j++) {
        // The left and top edges of cell (i, j), each faded by its distance from the pen.
        const dv = Math.hypot(i - pi, j + 0.5 - pj) / reach;
        const dh = Math.hypot(i + 0.5 - pi, j - pj) / reach;
        const x = at(i, ox);
        const y = at(j, oy);
        if (dv < 1) {
          ctx.fillStyle = `rgba(120,112,100,${(0.2 * (1 - dv) * (1 - dv) * (1 + this.chargeShown)).toFixed(3)})`;
          ctx.fillRect(x, y, line, at(j + 1, oy) - y);
        }
        if (dh < 1) {
          ctx.fillStyle = `rgba(120,112,100,${(0.2 * (1 - dh) * (1 - dh) * (1 + this.chargeShown)).toFixed(3)})`;
          ctx.fillRect(x, y, at(i + 1, ox) - x, line);
        }
      }
    }
  }

  /** The pen: the cursor's plain ring, and a thin outline round the cell under it. */
  private drawPen(ctx: CanvasRenderingContext2D, k: number): void {
    const s = this.handling.state;
    const c = ALONE.cell;
    const i = cellOf(s.x);
    const j = cellOf(s.y);
    ctx.lineWidth = (1 + this.chargeShown) / k;
    ctx.strokeStyle = 'rgba(50,50,58,0.75)';
    ctx.strokeRect(i * c + 0.5 / k, j * c + 0.5 / k, c - 1 / k, c - 1 / k);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 9 + 4 * s.speedNorm, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = 'rgba(60,60,66,0.55)';
    ctx.stroke();
  }

  /** The fold: the whole drawing as one picture shrinking to a single square in the middle. */
  private drawFolding(ctx: CanvasRenderingContext2D, width: number, height: number, dpr: number): void {
    const snap = this.snap;
    const k = this.zoom * dpr;
    const ox = (width * dpr) / 2 - this.camX * k;
    const oy = (height * dpr) / 2 - this.camY * k;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (!snap) return;
    const x = ox + snap.x0 * k;
    const y = oy + snap.y0 * k;
    const w = snap.size * k;
    // As it gets small it becomes a square: tinted with its average colour, a hairline edge firming up round it.
    const small = Math.max(0, Math.min(1, 1 - Math.log10(Math.max(1, w / (60 * dpr)))));
    if (small > 0) {
      ctx.globalAlpha = small;
      ctx.fillStyle = this.foldTint;
      ctx.fillRect(x, y, w, w);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'multiply';
    }
    ctx.drawImage(snap.canvas, x, y, w, w);
    ctx.globalCompositeOperation = 'source-over';
    // Early on the picture is softer than the screen: the sharp chunk pictures still kept go over it.
    const sharp = Math.min(1, Math.max(0, (k * snap.size) / snap.canvas.width - 1));
    if (sharp > 0 && this.tileScale > 0) {
      ctx.globalAlpha = sharp;
      const t = ALONE.chunk * ALONE.cell * k;
      for (const [key, tile] of this.tiles) {
        const [cx, cy] = key.split(',').map(Number) as [number, number];
        ctx.drawImage(tile.canvas, ox + cx * t, oy + cy * t, t, t);
      }
      ctx.globalAlpha = 1;
    }
    if (small > 0) {
      ctx.strokeStyle = `rgba(50,50,58,${(0.6 * small).toFixed(3)})`;
      ctx.lineWidth = Math.max(1, dpr * 0.8);
      ctx.strokeRect(x, y, w, w);
    }
  }

  /** Paints cell c at `grow` of its size (it settles in from 0): a flat square inside its white gap. */
  private paintCell(ctx: CanvasRenderingContext2D, cell: Cell, grow: number, clear: boolean): void {
    const c = ALONE.cell;
    const g = ALONE.gap;
    const side = (c - 2 * g) * grow;
    const x = cell.i * c + c / 2 - side / 2;
    const y = cell.j * c + c / 2 - side / 2;
    if (clear) ctx.clearRect(cell.i * c, cell.j * c, c, c);
    if (side <= 0) return;
    const pic = cell.picture !== undefined ? this.pictures[cell.picture] : undefined;
    if (pic) {
      ctx.fillStyle = pic.tint;
      ctx.fillRect(x, y, side, side);
      ctx.imageSmoothingQuality = 'high';
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(pic.canvas, x, y, side, side);
      ctx.globalCompositeOperation = 'source-over';
      return;
    }
    ctx.fillStyle = css(shade(cell));
    ctx.fillRect(x, y, side, side);
  }

  /** Paints a cell into its kept chunk picture (pictures not kept paint it when next seen). */
  private bakeCell(cell: Cell): void {
    const tile = this.tiles.get(`${chunkOf(cell.i)},${chunkOf(cell.j)}`);
    if (tile) this.paintCell(tile.ctx, cell, 1, true);
  }

  /** Empties a cell in its chunk picture (an echo turning into a square of yours pops in afresh). */
  private clearCell(cell: Cell): void {
    const tile = this.tiles.get(`${chunkOf(cell.i)},${chunkOf(cell.j)}`);
    if (tile) tile.ctx.clearRect(cell.i * ALONE.cell, cell.j * ALONE.cell, ALONE.cell, ALONE.cell);
  }

  /** Film grain over everything, very faint, a new tile and offset a few times a second. */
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

  /** Chunk (cx, cy)'s picture, painted from its cells when first needed; null if nothing is there. */
  private tile(cx: number, cy: number): Tile | null {
    const key = `${cx},${cy}`;
    const kept = this.tiles.get(key);
    if (kept) {
      this.tiles.delete(key); // most recently used last
      this.tiles.set(key, kept);
      return kept;
    }
    const cells = this.sim.chunkCells(cx, cy);
    if (cells.length === 0) return null;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = this.tileSize;
    const tctx = canvas.getContext('2d');
    if (!tctx) return null;
    const world = ALONE.chunk * ALONE.cell;
    tctx.setTransform(this.tileScale, 0, 0, this.tileScale, -cx * world * this.tileScale, -cy * world * this.tileScale);
    for (const c of cells) if (!this.live.has(c.id)) this.paintCell(tctx, c, 1, false);
    const tile = { canvas, ctx: tctx };
    this.tiles.set(key, tile);
    while (this.tiles.size > TILE_CACHE) this.tiles.delete(this.tiles.keys().next().value!);
    return tile;
  }
}

/** The average colour of a drawing's squares, halfway from the paper (echoes not counted). */
function tintOf(cells: readonly Cell[]): string {
  const sum = [0, 0, 0];
  let n = 0;
  for (const c of cells) {
    if (c.echo) continue;
    const s = shade(c);
    for (let i = 0; i < 3; i++) sum[i]! += s[i]!;
    n++;
  }
  if (n === 0) return PAPER_CSS;
  return css(PAPER.map((p, i) => p + (sum[i]! / n - p) * 0.6));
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
