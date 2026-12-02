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

interface Bokeh {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
}

/**
 * ORIGIN prototype (roadmap Phase 2, milestone 1: sections 2A-2D).
 * Keys: M pointer marker, G debug text, R restart.
 */
export class OriginStage implements PlayableStage {
  readonly handling: HandlingModel;
  readonly sim: OriginSim;
  static readonly help: string[] = ['Click to reorganize the group', '<b>R</b> restart · <b>G</b> debug text · <b>M</b> pointer marker', '<b>H</b> hide this panel · add <b>?stage=sandbox</b> to the address for the handling test bed'];

  private rings: Ring[] = [];
  private specks: Speck[] = [];
  private bokeh: Bokeh[] = [];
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
    this.handling = new HandlingModel(width / 2, height / 2, params);
    this.handling.reset(width / 2, height / 2);
    this.sim = new OriginSim(width, height, Math.floor(Math.random() * 1e9));
    this.resize(width, height);
    this.sim.reset(width / 2, height / 2);

    for (let i = 0; i < 46; i++) {
      this.bokeh.push({ x: Math.random(), y: Math.random(), r: 4 + Math.random() * 26, vx: (Math.random() - 0.5) * 0.004, vy: (Math.random() - 0.5) * 0.004, phase: Math.random() * 6.28 });
    }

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
    this.handling.update(dt, this.input.x, this.input.y);
    this.keepMainOnScreen();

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
    for (const b of this.bokeh) {
      b.x = (b.x + b.vx * dt + 1) % 1;
      b.y = (b.y + b.vy * dt + 1) % 1;
    }
  }

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const scale = this.handling.scale;
    this.drawBackground(ctx, width, height);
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

  private keepMainOnScreen(): void {
    const s = this.handling.state;
    const r = this.sim.main.radius;
    if (s.x < r) {
      s.x = r;
      s.vx = Math.max(0, s.vx);
    } else if (s.x > this.width - r) {
      s.x = this.width - r;
      s.vx = Math.min(0, s.vx);
    }
    if (s.y < r) {
      s.y = r;
      s.vy = Math.max(0, s.vy);
    } else if (s.y > this.height - r) {
      s.y = this.height - r;
      s.vy = Math.min(0, s.vy);
    }
  }

  private onEvent(event: SimEvent, scale: number): void {
    const a = this.audio;
    switch (event.type) {
      case 'eat': {
        this.addRing(event.x, event.y, 0.35, 4 * scale, 16 * scale, 0.7, 1.5 * scale, '255,235,150');
        if (this.time - this.lastEatSound > 0.06) {
          this.lastEatSound = this.time;
          a.playTone({ freq: 640 + Math.random() * 120, endFreq: 900, duration: 0.08, gain: 0.07 });
        }
        break;
      }
      case 'divide': {
        this.addRing(event.x, event.y, 0.6, 10 * scale, 70 * scale, 0.8, 2.5 * scale, '170,255,235');
        a.playTone({ freq: 300, endFreq: 480, duration: 0.2, gain: 0.2 });
        break;
      }
      case 'starve': {
        for (let i = 0; i < 10; i++) {
          const ang = Math.random() * Math.PI * 2;
          const sp = (30 + Math.random() * 80) * scale;
          this.specks.push({ x: event.x, y: event.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, age: 0, duration: 0.9, size: (1.5 + Math.random() * 2) * scale });
        }
        a.playTone({ freq: 200, endFreq: 80, duration: 0.5, gain: 0.14, type: 'triangle' });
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

  private drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    g.addColorStop(0, '#0b2230');
    g.addColorStop(1, '#040a12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // Out-of-focus specks drifting in the liquid.
    for (const b of this.bokeh) {
      const a = 0.05 + 0.03 * Math.sin(this.time * 0.5 + b.phase);
      ctx.fillStyle = `rgba(140, 220, 220, ${a})`;
      ctx.beginPath();
      ctx.arc(b.x * w, b.y * h, b.r * this.handling.scale, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawNutrients(ctx: CanvasRenderingContext2D, scale: number): void {
    const r = this.sim.config.nutrientRadius * scale;
    for (const n of this.sim.nutrients) {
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

  private drawComplete(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number): void {
    const m: Cell = this.sim.main;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 1.5);
    const g = ctx.createRadialGradient(m.x, m.y, m.radius, m.x, m.y, m.radius * (4 + 2 * pulse));
    g.addColorStop(0, 'rgba(200, 255, 240, 0.35)');
    g.addColorStop(1, 'rgba(200, 255, 240, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius * 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(220, 245, 240, 0.55)';
    ctx.font = `${Math.round(14 * Math.max(0.8, scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('ORIGIN prototype complete (the cell-to-fish transition is not built yet). Press R to play again.', w / 2, h - 28);
  }

  private drawDebug(ctx: CanvasRenderingContext2D, h: number): void {
    const sim = this.sim;
    const extras = sim.cells.filter((c) => !c.isMain && c.state !== 'dying');
    const lines = [
      `level ${sim.level} · cells ${sim.aliveCount}/${sim.config.maxCells} · banked ${sim.banked}/${sim.config.goal} · ${sim.phase}${sim.groupReady ? ' · READY' : ''}`,
      `nutrients ${sim.nutrients.length} · weight ${this.handling.state.weight.toFixed(2)}`,
      `hunger: ${extras.map((c) => `${c.hunger.toFixed(2)}${c.state === 'forage' ? 'f' : ''}`).join(' ') || '-'}`,
    ];
    ctx.fillStyle = 'rgba(220, 245, 240, 0.7)';
    ctx.font = '12px ui-monospace, Consolas, monospace';
    ctx.textAlign = 'left';
    lines.forEach((line, i) => ctx.fillText(line, 14, h - 56 + i * 16));
  }
}
