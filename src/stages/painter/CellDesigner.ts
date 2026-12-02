/**
 * Cell designer (open with ?stage=cells). The ORIGIN twin of the fish designer:
 * - the selected kind of cell follows the mouse (shared handling) over the painted background,
 * - a row along the bottom shows individuals of the species (or the player's levels 0–4 and a hungry cell),
 * - everything is liquid, so leave it still for a while to see the shapes keep changing.
 *
 * Reroll a species until you like it, then Lock: the seeds are saved in this browser (ORIGIN uses them
 * straight away) and copied to the clipboard to paste into `src/stages/origin/CellSeeds.ts`.
 */
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { CellRole } from '../../core/painting/CellDesign.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import { CELL_POOL, CellLibrary, DEFAULT_CELL_SEEDS, clearSavedCellSeeds, loadCellSeeds, saveCellSeeds, type CellSeedTable, type CellSlot } from '../origin/CellSeeds.js';
import { paintedCell, paintedEnemy, paintedNutrient, paintedOriginBackground, type CellLike } from '../origin/PaintedOrigin.js';
import type { PlayableStage } from '../Stage.js';

const SLOTS: readonly CellSlot[] = ['player', 'prey', 'hunter', 'food', 'pours'];
const TOP_LEVEL = 4;

export class CellDesigner implements PlayableStage {
  readonly handling: HandlingModel;
  static readonly help: string[] = [
    '<b>← / →</b> kind · <b>R</b> new design · <b>U</b> undo · <b>V</b> new individuals',
    '<b>[ / ]</b> player level · <b>L</b> lock (save + copy) · <b>X</b> forget saved seeds',
  ];

  private seeds: CellSeedTable = loadCellSeeds();
  private history: { slot: CellSlot; seed: number }[] = [];
  private slot = 0;
  private variant = 0;
  private level = TOP_LEVEL;
  private lib: CellLibrary;
  private message = 'Move the mouse. R rerolls the selected kind; leave a cell still to watch it change shape.';
  private messageTime = 6;
  private time = 0;
  private scale: number;
  private keyHandler = (e: KeyboardEvent): void => this.onKey(e);

  constructor(
    private input: MouseInput,
    private width: number,
    private height: number,
    params: HandlingParams,
  ) {
    this.scale = Math.min(width, height) / 1000;
    this.handling = new HandlingModel(width / 2, height / 2, params);
    this.handling.scale = this.scale;
    this.lib = new CellLibrary(this.seeds, this.variant);
    window.addEventListener('keydown', this.keyHandler);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyHandler);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.scale = Math.min(width, height) / 1000;
    this.handling.scale = this.scale;
  }

  private get current(): CellSlot {
    return SLOTS[this.slot] as CellSlot;
  }

  private say(text: string): void {
    this.message = text;
    this.messageTime = 4;
  }

  private rebuild(): void {
    this.lib = new CellLibrary(this.seeds, this.variant);
  }

  private onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const slot = this.current;
    if (k === 'arrowright' || k === 'arrowleft') {
      this.slot = (this.slot + (k === 'arrowright' ? 1 : SLOTS.length - 1)) % SLOTS.length;
      this.say(`${this.current} · seed ${this.seeds[this.current]}`);
    } else if (k === 'r') {
      this.history.push({ slot, seed: this.seeds[slot] });
      this.seeds = { ...this.seeds, [slot]: Math.floor(Math.random() * 1e9) };
      this.rebuild();
      this.say(`New ${slot} design · seed ${this.seeds[slot]}`);
    } else if (k === 'u') {
      const last = this.history.pop();
      if (!last) return this.say('Nothing to undo.');
      this.seeds = { ...this.seeds, [last.slot]: last.seed };
      this.rebuild();
      this.say(`Back to ${last.slot} seed ${last.seed}`);
    } else if (k === 'v') {
      this.variant++;
      this.rebuild();
      this.say('New individuals (same species).');
    } else if (k === '[' || k === ']') {
      this.level = Math.max(0, Math.min(TOP_LEVEL, this.level + (k === ']' ? 1 : -1)));
      this.say(`Player level ${this.level}`);
    } else if (k === 'l') {
      const ok = saveCellSeeds(this.seeds);
      const json = JSON.stringify(this.seeds);
      if (!navigator.clipboard) this.say(`Locked${ok ? ' and saved' : ''}: ${json}`);
      else
        navigator.clipboard.writeText(json).then(
          () => this.say(`Locked${ok ? ' and saved' : ''}. Copied: ${json}`),
          () => this.say(`Locked${ok ? ' and saved' : ''}: ${json}`),
        );
    } else if (k === 'x') {
      clearSavedCellSeeds();
      this.seeds = { ...DEFAULT_CELL_SEEDS };
      this.rebuild();
      this.say('Saved seeds forgotten; back to the locked defaults.');
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.messageTime -= dt;
    this.handling.update(dt, this.input.x, this.input.y);
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const s = this.scale;
    paintedOriginBackground(ctx, w, h, this.time * 30 * s, this.time * 12 * s, s, this.lib.pour);
    const m = Math.min(w, h);
    const st = this.handling.state;
    const role: CellRole = this.current === 'pours' ? 'player' : this.current;
    const r = m * (role === 'food' ? 0.035 : 0.09);
    const look = { level: this.level, time: this.time, scale: s, heading: st.heading, stretch: Math.min(1, st.speedNorm) * 0.6, readyPulse: 0 };
    this.drawOne(ctx, role, 0, st.x, st.y, st.vx, st.vy, r, look, true);
    this.drawLineup(ctx, w, h, role);
    this.drawText(ctx);
  }

  private drawOne(ctx: CanvasRenderingContext2D, role: CellRole, i: number, x: number, y: number, vx: number, vy: number, r: number, look: { level: number; time: number; scale: number; heading: number; stretch: number; readyPulse: number }, main: boolean, hunger = 0): void {
    if (role === 'player') {
      const cell: CellLike = { id: i, x, y, vx, vy, radius: r, alpha: 1, hunger, isMain: main };
      paintedCell(ctx, cell, look, main ? this.lib.design('player') : this.lib.individual('player', i));
    } else if (role === 'food') {
      paintedNutrient(ctx, { x, y, phase: this.time * 2 + i }, r / 1.5, this.time, i + 1, this.lib.individual('food', i));
    } else {
      paintedEnemy(ctx, { id: i, kind: role, x, y, vx, vy, radius: r, alpha: 1, pulse: role === 'hunter' ? Math.max(0, Math.sin(this.time * 1.5 + i)) : 0 }, this.time, look.scale, this.lib.individual(role, i));
    }
  }

  private drawLineup(ctx: CanvasRenderingContext2D, w: number, h: number, role: CellRole): void {
    const count = role === 'player' ? TOP_LEVEL + 2 : CELL_POOL;
    const cell = Math.min(w * 0.7, h * 1.3) / count;
    const y = h - cell * 0.62;
    const x0 = w / 2 - (cell * count) / 2 + cell / 2;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.4)';
    ctx.fillRect(x0 - cell * 0.55, y - cell * 0.55, cell * count + cell * 0.1, cell * 1.1);
    for (let i = 0; i < count; i++) {
      const look = { level: role === 'player' ? Math.min(i, TOP_LEVEL) : this.level, time: this.time, scale: this.scale, heading: 0, stretch: 0, readyPulse: 0 };
      const r = cell * (role === 'food' ? 0.12 : role === 'player' ? 0.22 + 0.035 * Math.min(i, TOP_LEVEL) : 0.28);
      const hungry = role === 'player' && i > TOP_LEVEL ? 0.8 : 0;
      this.drawOne(ctx, role, i + 1, x0 + i * cell, y, 0, 0, r, look, false, hungry);
    }
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 235, 240, 0.7)';
    ctx.textAlign = 'center';
    ctx.fillText(role === 'player' ? 'levels 0–4 · last: a hungry duplicate' : 'individuals of this species (V for new ones)', w / 2, y - cell * 0.62);
    ctx.textAlign = 'left';
  }

  private drawText(ctx: CanvasRenderingContext2D): void {
    const lines: string[] = ['CELL DESIGNER'];
    for (const [i, s] of SLOTS.entries()) lines.push(`${i === this.slot ? '▶ ' : '   '}${s}  ${this.seeds[s]}${this.seeds[s] !== DEFAULT_CELL_SEEDS[s] ? '  (changed)' : ''}`);
    lines.push('', '←/→ kind  R new  U undo  V individuals', `[ ] player level (${this.level})`, 'L lock  X forget saved');
    ctx.font = '12px ui-monospace, monospace';
    const lh = 16;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.6)';
    ctx.fillRect(10, 10, 320, lh * lines.length + 12);
    for (const [i, line] of lines.entries()) {
      ctx.fillStyle = i === 0 ? 'rgba(246, 210, 46, 0.9)' : i === this.slot + 1 ? 'rgba(255, 255, 255, 0.95)' : 'rgba(200, 220, 230, 0.7)';
      ctx.fillText(line, 20, 26 + i * lh);
    }
    if (this.messageTime > 0) {
      ctx.globalAlpha = Math.min(1, this.messageTime);
      ctx.fillStyle = 'rgba(240, 245, 240, 0.9)';
      ctx.font = '13px system-ui, sans-serif';
      ctx.fillText(this.message, 20, 36 + lh * lines.length);
      ctx.globalAlpha = 1;
    }
  }
}
