import type { AudioManager } from '../../core/audio/AudioManager.js';
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import type { PlayableStage } from '../Stage.js';
import { drawCell } from './CellRenderer.js';
import { OriginSim, type Cell, type SimEvent } from './OriginSim.js';

interface Ring {
  x: number;
  y: number;
  age: number;
  duration: number;
  from: number;
  to: number;
  alpha: number;
  width: number;
  /** "r,g,b" */
  rgb: string;
}

interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  duration: number;
  size: number;
}

/** Cheap deterministic hash to [0, 1) for placing background specks on an endless grid. */
function hash2(ix: number, iy: number, k: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(k, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * ORIGIN prototype (roadmap Phase 2, milestone 1: sections 2A-2D).
 * The world is endless: the camera follows the main cell, and the pointer steers toward a point in
 * the world. Everything below is drawn in world coordinates unless noted.
 * Keys: M pointer marker, G debug text, R restart.
 */
/** Camera follow (proposals): a gentle constant drift, plus a pull that grows toward the edge. */
const CAMERA_BASE_RATE = 0.8; // per second, when the cell is near the centre
const CAMERA_EDGE_RATE = 14; // extra per second at offset = CAMERA_EDGE_REACH
const CAMERA_EDGE_REACH = 0.7; // fraction of half the shorter screen side that counts as "at the edge"

export type CameraMode = 'locked' | 'edge' | 'drift';
export const CAMERA_MODES: { value: CameraMode; label: string }[] = [
  { value: 'edge', label: 'Still until near the edge' },
  { value: 'locked', label: 'Locked on cell' },
  { value: 'drift', label: 'Always drifting, stronger at edge' },
];

/** Camera options, editable from the tuning panel and saved in the browser (proposals). */
export interface CameraSettings {
  mode: CameraMode;
  /** 'edge' mode: how close to the screen edge (fraction of half-screen) before the camera moves. */
  edgeZone: number;
  /** How quickly the camera catches up (per second). Low = loose and lagging, high = tight. */
  catchUp: number;
  /** Steering target stays fixed in the world while the camera scrolls; it only updates when the mouse moves. */
  steeringIgnoresCamera: boolean;
}
export const DEFAULT_CAMERA: CameraSettings = { mode: 'edge', edgeZone: 0.45, catchUp: 8, steeringIgnoresCamera: false };
const CAMERA_STORAGE_KEY = 'flow.camera.v2';

export function loadCameraSettings(): CameraSettings {
  const out = { ...DEFAULT_CAMERA };
  try {
    const saved = JSON.parse(localStorage.getItem(CAMERA_STORAGE_KEY) ?? '{}') as Partial<CameraSettings>;
    if (CAMERA_MODES.some((m) => m.value === saved.mode)) out.mode = saved.mode as CameraMode;
    if (typeof saved.edgeZone === 'number' && saved.edgeZone >= 0.05 && saved.edgeZone <= 0.8) out.edgeZone = saved.edgeZone;
    if (typeof saved.catchUp === 'number' && saved.catchUp >= 0.5 && saved.catchUp <= 20) out.catchUp = saved.catchUp;
    if (typeof saved.steeringIgnoresCamera === 'boolean') out.steeringIgnoresCamera = saved.steeringIgnoresCamera;
  } catch {
    // Storage unavailable or corrupt: use the defaults.
  }
  return out;
}

export function saveCameraSettings(settings: CameraSettings): void {
  try {
    localStorage.setItem(CAMERA_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Not critical.
  }
}

export class OriginStage implements PlayableStage {
  /** How the camera follows the main cell (edited from the tuning panel). */
  readonly camera: CameraSettings = loadCameraSettings();
  private lastPointerX = NaN;
  private lastPointerY = NaN;
  private steerX = 0;
  private steerY = 0;
  readonly handling: HandlingModel;
  readonly sim: OriginSim;
  static readonly help: string[] = ['Click to reorganize once the group is ready (the ring around your cell fills as the duplicates eat)', '<b>R</b> restart · <b>G</b> debug text · <b>M</b> pointer marker', '<b>H</b> hide this panel · add <b>?stage=sandbox</b> to the address for the handling test bed'];

  private rings: Ring[] = [];
  private specks: Speck[] = [];
  /** Camera centre in world coordinates. */
  private camX = 0;
  private camY = 0;
  private flash = 0;
  private time = 0;
  private showMarker = true;
  private showDebug = false;
  private width: number;
  private height: number;
  private lastEatSound = -1;

  constructor(
    private input: MouseInput,
    private audio: AudioManager,
    width: number,
    height: number,
    params: HandlingParams,
  ) {
    this.width = width;
    this.height = height;
    // The world starts at (0, 0) and has no edges.
    this.handling = new HandlingModel(0, 0, params);
    this.handling.reset(0, 0);
    this.sim = new OriginSim(0, 0, Math.floor(Math.random() * 1e9));
    this.resize(width, height);
    this.sim.reset(0, 0);

    input.onClick((button) => {
      if (button === 0) this.sim.requestFuse();
    });
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const scale = Math.min(width, height) / 1000;
    this.handling.scale = scale;
    this.sim.resize(width, height, scale);
  }

  update(dt: number): void {
    this.time += dt;
    const scale = this.handling.scale;
    // The pointer is a screen position; steer toward the world point under it.
    // Normally the target is the world point under the pointer. With steeringIgnoresCamera it is
    // only re-read when the mouse moves, so camera scrolling alone never changes the steering.
    const pointerMoved = this.input.x !== this.lastPointerX || this.input.y !== this.lastPointerY;
    if (pointerMoved || !this.camera.steeringIgnoresCamera) {
      this.steerX = this.camX + this.input.x - this.width / 2;
      this.steerY = this.camY + this.input.y - this.height / 2;
      this.lastPointerX = this.input.x;
      this.lastPointerY = this.input.y;
    }
    this.handling.update(dt, this.steerX, this.steerY);

    const s = this.handling.state;
    this.sim.step(dt, { x: s.x, y: s.y, vx: s.vx, vy: s.vy, speedNorm: s.speedNorm, heading: s.heading });
    for (const event of this.sim.drainEvents()) this.onEvent(event, scale);

    for (const ring of this.rings) ring.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.duration);
    for (const p of this.specks) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-2 * dt);
      p.vy *= Math.exp(-2 * dt);
    }
    this.specks = this.specks.filter((p) => p.age < p.duration);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    // The camera always drifts gently toward the main cell, and pulls harder the nearer the cell
    // is to the screen edge (follow rate grows with the square of the offset), so it never lets
    // the cell leave the screen.
    const dx = s.x - this.camX;
    const dy = s.y - this.camY;
    if (this.camera.mode === 'locked') {
      // Cell always centred: the pointer is purely relative to the cell, so the camera never
      // changes where the cell is steering.
      this.camX = s.x;
      this.camY = s.y;
    } else if (this.camera.mode === 'edge') {
      // Completely still until the cell is within edgeZone of the screen edge.
      const hx = (this.width / 2) * (1 - this.camera.edgeZone);
      const hy = (this.height / 2) * (1 - this.camera.edgeZone);
      const targetX = Math.abs(dx) > hx ? s.x - Math.sign(dx) * hx : this.camX;
      const targetY = Math.abs(dy) > hy ? s.y - Math.sign(dy) * hy : this.camY;
      const follow = 1 - Math.exp(-this.camera.catchUp * dt);
      this.camX += (targetX - this.camX) * follow;
      this.camY += (targetY - this.camY) * follow;
    } else {
      const half = Math.min(this.width, this.height) / 2;
      const n = Math.min(1.5, Math.hypot(dx, dy) / (half * CAMERA_EDGE_REACH));
      const rate = CAMERA_BASE_RATE + CAMERA_EDGE_RATE * n * n;
      const follow = 1 - Math.exp(-rate * dt);
      this.camX += dx * follow;
      this.camY += dy * follow;
    }
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const scale = this.handling.scale;
    this.drawBackground(ctx, width, height);
    ctx.save();
    ctx.translate(Math.round(width / 2 - this.camX), Math.round(height / 2 - this.camY));
    this.drawNutrients(ctx, scale);
    this.drawTethers(ctx);

    const readyPulse = this.sim.groupReady ? 0.5 + 0.5 * Math.sin(this.time * 4) : 0;
    const maxSpeed = this.handling.params.maxSpeed * scale;
    const order = [...this.sim.cells].sort((a, b) => Number(a.isMain) - Number(b.isMain));
    for (const cell of order) {
      const hs = this.handling.state;
      const heading = cell.isMain ? hs.heading : Math.atan2(cell.vy, cell.vx);
      const stretch = cell.isMain ? Math.min(1, hs.speedNorm) * 0.6 : Math.min(1, Math.hypot(cell.vx, cell.vy) / (maxSpeed * 0.8));
      drawCell(ctx, cell, { level: this.sim.visualLevel, time: this.time, scale, heading, stretch, readyPulse });
    }

    this.drawEffects(ctx);
    this.drawReadyRing(ctx, scale);
    ctx.restore();

    if (this.showMarker) {
      ctx.strokeStyle = 'rgba(220, 245, 240, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.input.x, this.input.y, 7 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }

    if (this.flash > 0) {
      ctx.fillStyle = `rgba(220, 255, 245, ${0.35 * this.flash})`;
      ctx.fillRect(0, 0, width, height);
    }

    if (this.sim.phase === 'complete') this.drawComplete(ctx, width, height, scale);
    if (this.showDebug) this.drawDebug(ctx, height);
  }

  // ---------------------------------------------------------------------------------------

  /** Is a world point inside (or near) the visible area? Used so off-screen events stay silent. */
  private visible(x: number, y: number, margin = 0): boolean {
    return Math.abs(x - this.camX) < this.width / 2 + margin && Math.abs(y - this.camY) < this.height / 2 + margin;
  }

  private onEvent(event: SimEvent, scale: number): void {
    const a = this.audio;
    switch (event.type) {
      case 'eat': {
        if (!this.visible(event.x, event.y)) break;
        this.addRing(event.x, event.y, 0.35, 4 * scale, 16 * scale, 0.7, 1.5 * scale, '255,235,150');
        if (this.time - this.lastEatSound > 0.06) {
          this.lastEatSound = this.time;
          a.playTone({ freq: 640 + Math.random() * 120, endFreq: 900, duration: 0.08, gain: 0.07 });
        }
        break;
      }
      case 'divide': {
        if (!this.visible(event.x, event.y)) break;
        this.addRing(event.x, event.y, 0.6, 10 * scale, 70 * scale, 0.8, 2.5 * scale, '170,255,235');
        a.playTone({ freq: 300, endFreq: 480, duration: 0.2, gain: 0.2 });
        break;
      }
      case 'starve': {
        if (!this.visible(event.x, event.y, 200)) break;
        for (let i = 0; i < 10; i++) {
          const ang = Math.random() * Math.PI * 2;
          const sp = (30 + Math.random() * 80) * scale;
          this.specks.push({ x: event.x, y: event.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, age: 0, duration: 0.9, size: (1.5 + Math.random() * 2) * scale });
        }
        a.playTone({ freq: 200, endFreq: 80, duration: 0.5, gain: 0.14, type: 'triangle' });
        break;
      }
      case 'reattach': {
        this.addRing(event.x, event.y, 0.5, 6 * scale, 40 * scale, 0.7, 2 * scale, '170,255,235');
        if (this.visible(event.x, event.y)) a.playTone({ freq: 520, endFreq: 780, duration: 0.15, gain: 0.1 });
        break;
      }
      case 'ready': {
        a.playTone({ freq: 880, duration: 0.14, gain: 0.08 });
        a.playTone({ freq: 1320, duration: 0.18, gain: 0.06, delay: 0.1 });
        break;
      }
      case 'fuseStart': {
        const m = this.sim.main;
        this.addRing(m.x, m.y, this.sim.config.fuseDuration, 320 * scale, 10 * scale, 0.5, 3 * scale, '190,255,240');
        a.playTone({ freq: 150, endFreq: 420, duration: this.sim.config.fuseDuration, gain: 0.2 });
        break;
      }
      case 'fuse': {
        this.flash = 1;
        this.addRing(event.x, event.y, 1.1, 20 * scale, 380 * scale, 0.9, 4 * scale, '220,255,245');
        this.addRing(event.x, event.y, 1.6, 10 * scale, 260 * scale, 0.5, 2 * scale, '255,235,170');
        for (const [i, f] of [523, 659, 784, 1047].entries()) a.playTone({ freq: f, duration: event.final ? 2.2 : 1.0, gain: 0.1, delay: i * 0.05 });
        break;
      }
    }
  }

  private addRing(x: number, y: number, duration: number, from: number, to: number, alpha: number, width: number, rgb: string): void {
    this.rings.push({ x, y, age: 0, duration, from, to, alpha, width, rgb });
  }

  private onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key.toLowerCase()) {
      case 'r': {
        const s = this.handling.state;
        this.sim.reset(s.x, s.y);
        this.resize(this.width, this.height);
        this.camX = s.x;
        this.camY = s.y;
        this.rings = [];
        this.specks = [];
        this.flash = 0;
        break;
      }
      case 'g':
        this.showDebug = !this.showDebug;
        break;
      case 'm':
        this.showMarker = !this.showMarker;
        break;
    }
  }

  // --- Drawing ---------------------------------------------------------------------------

  /** Screen-space background: a gradient plus out-of-focus specks on two parallax layers, generated endlessly from a grid. */
  private drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    g.addColorStop(0, '#0b2230');
    g.addColorStop(1, '#040a12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const scale = this.handling.scale;
    const layers = [
      { parallax: 0.25, tile: 420, size: 34, alpha: 0.05, k: 1 },
      { parallax: 0.55, tile: 300, size: 18, alpha: 0.06, k: 2 },
    ];
    for (const layer of layers) {
      const tile = layer.tile * scale;
      const ox = this.camX * layer.parallax - w / 2;
      const oy = this.camY * layer.parallax - h / 2;
      const x0 = Math.floor(ox / tile) - 1;
      const y0 = Math.floor(oy / tile) - 1;
      const nx = Math.ceil(w / tile) + 3;
      const ny = Math.ceil(h / tile) + 3;
      for (let ix = x0; ix < x0 + nx; ix++) {
        for (let iy = y0; iy < y0 + ny; iy++) {
          if (hash2(ix, iy, layer.k) < 0.35) continue;
          const px = (ix + hash2(ix, iy, layer.k + 10)) * tile - ox;
          const py = (iy + hash2(ix, iy, layer.k + 20)) * tile - oy;
          const r = (layer.size * (0.3 + hash2(ix, iy, layer.k + 30))) * scale;
          const phase = hash2(ix, iy, layer.k + 40) * 6.28;
          const a = layer.alpha * (0.6 + 0.4 * Math.sin(this.time * 0.5 + phase));
          ctx.fillStyle = `rgba(140, 220, 220, ${a})`;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  private drawNutrients(ctx: CanvasRenderingContext2D, scale: number): void {
    const r = this.sim.config.nutrientRadius * scale;
    const margin = r * 5;
    for (const n of this.sim.nutrients) {
      if (!this.visible(n.x, n.y, margin)) continue;
      const pulse = 1 + 0.2 * Math.sin(n.phase * 3);
      const halo = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, r * 4);
      halo.addColorStop(0, 'rgba(255, 235, 150, 0.45)');
      halo.addColorStop(1, 'rgba(255, 235, 150, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 245, 190, 0.95)';
      ctx.beginPath();
      ctx.arc(n.x, n.y, r * pulse, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** A thin line from the main cell to each foraging cell; it thins and fades as hunger grows. */
  private drawTethers(ctx: CanvasRenderingContext2D): void {
    const m = this.sim.main;
    const scale = this.handling.scale;
    for (const cell of this.sim.cells) {
      if (cell.isMain || cell.state !== 'forage') continue;
      const strength = 1 - cell.hunger;
      ctx.strokeStyle = `rgba(170, 245, 230, ${0.1 + 0.4 * strength})`;
      ctx.lineWidth = Math.max(0.5, 2.5 * strength) * scale;
      ctx.setLineDash([6 * scale, 8 * scale]);
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(cell.x, cell.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawEffects(ctx: CanvasRenderingContext2D): void {
    for (const ring of this.rings) {
      const t = ring.age / ring.duration;
      const e = 1 - (1 - t) * (1 - t);
      const radius = ring.from + (ring.to - ring.from) * e;
      ctx.strokeStyle = `rgba(${ring.rgb}, ${ring.alpha * (1 - t)})`;
      ctx.lineWidth = ring.width * (1 - 0.5 * t);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, Math.max(0.5, radius), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of this.specks) {
      const t = p.age / p.duration;
      ctx.fillStyle = `rgba(170, 240, 225, ${0.7 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** A thin ring around the main cell that fills as the duplicates absorb nutrients, and pulses when reorganizing is possible. */
  private drawReadyRing(ctx: CanvasRenderingContext2D, scale: number): void {
    const sim = this.sim;
    if (sim.phase !== 'playing' || sim.aliveCount < 2) return;
    const meter = sim.reorganizeMeter;
    if (meter <= 0) return;
    const m = sim.main;
    const r = m.radius * 1.9 + 4 * scale;
    const pulse = sim.groupReady ? 0.5 + 0.5 * Math.sin(this.time * 4) : 0;
    ctx.lineCap = 'round';
    ctx.lineWidth = (2 + 1.5 * pulse) * scale;
    ctx.strokeStyle = `rgba(200, 255, 240, ${0.18 + 0.2 * meter + 0.4 * pulse})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, r, -Math.PI / 2, -Math.PI / 2 + meter * Math.PI * 2);
    ctx.stroke();
    ctx.lineCap = 'butt';
  }

  private drawComplete(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number): void {
    const m: Cell = this.sim.main;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 1.5);
    ctx.save();
    ctx.translate(Math.round(w / 2 - this.camX), Math.round(h / 2 - this.camY));
    const g = ctx.createRadialGradient(m.x, m.y, m.radius, m.x, m.y, m.radius * (4 + 2 * pulse));
    g.addColorStop(0, 'rgba(200, 255, 240, 0.35)');
    g.addColorStop(1, 'rgba(200, 255, 240, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius * 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = 'rgba(220, 245, 240, 0.55)';
    ctx.font = `${Math.round(14 * Math.max(0.8, scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ORIGIN prototype complete (the cell-to-fish transition is not built yet). Press R to play again.', w / 2, h - 28);
  }

  private drawDebug(ctx: CanvasRenderingContext2D, h: number): void {
    const sim = this.sim;
    const extras = sim.cells.filter((c) => !c.isMain && c.state !== 'dying');
    const lines = [
      `level ${sim.level} · cells ${sim.aliveCount}/${sim.config.maxCells} · banked ${sim.banked}/${sim.config.goal} · meter ${sim.extraEaten}/${sim.reorganizeNeed} · ${sim.phase}${sim.groupReady ? ' · READY' : ''}`,
      `world (${Math.round(sim.main.x)}, ${Math.round(sim.main.y)}) · nutrients loaded ${sim.nutrients.length} · weight ${this.handling.state.weight.toFixed(2)}`,
      `hunger: ${extras.map((c) => `${c.hunger.toFixed(2)}${c.state === 'forage' ? 'w' : ''}`).join(' ') || '-'}`,
    ];
    ctx.fillStyle = 'rgba(220, 245, 240, 0.7)';
    ctx.font = '12px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'left';
    lines.forEach((line, i) => ctx.fillText(line, 14, h - 56 + i * 16));
  }
}
