/**
 * Fish designer (open with ?stage=painter). A test bed for the procedural painter:
 * - a painted fish of the selected species swims after the mouse (shared handling, bent spine),
 * - a row along the bottom shows individuals of the species (or the player's evolution steps),
 * - painted seaweed and coral show how plants come out.
 *
 * Reroll a species until you like it, then Lock: the seeds are saved in this browser (HUNT uses them
 * straight away) and copied to the clipboard to paste into `src/stages/hunt/PaintedFish.ts`.
 */
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import type { CritterKind } from '../../core/painting/Creatures.js';
import { drawBent, paintBackdrop, paintCoral, paintKelp, simpleSpine, type Texture } from '../../core/painting/Painter.js';
import { mixSeed } from '../../core/painting/Random.js';
import { FishBody } from '../hunt/FishRenderer.js';
import { DEFAULT_SEEDS, FishTrail, PaintedFishLibrary, POOL, clearSavedSeeds, loadSeeds, saveSeeds, trailStrands, type SeedSlot, type SeedTable } from '../hunt/PaintedFish.js';
import type { PlayableStage } from '../Stage.js';

const SLOTS: readonly SeedSlot[] = ['player', 'sardine', 'striped', 'tang', 'grouper', 'seahorse', 'nipper', 'predator', 'shark', 'eel', 'seabed', 'kelp', 'coral'];
const CRITTERS: readonly CritterKind[] = ['crab', 'shrimp', 'flatfish', 'snail', 'starfish', 'urchin', 'stargazer'];
const isPredator = (s: SeedSlot): s is 'predator' | 'shark' | 'eel' => s === 'predator' || s === 'shark' || s === 'eel';
const TOP_STEP = 4;

export class FishDesigner implements PlayableStage {
  readonly handling: HandlingModel;
  static readonly help: string[] = [
    '<b>← / →</b> species · <b>R</b> new design · <b>U</b> undo',
    '<b>V</b> new individuals · <b>[ / ]</b> player step · <b>W</b> worn paint · <b>S</b> predator strike',
    '<b>L</b> lock (save + copy) · <b>X</b> forget saved seeds',
  ];

  private seeds: SeedTable = loadSeeds();
  private history: { slot: SeedSlot; seed: number }[] = [];
  private slot = 0;
  private variant = 0;
  private step = TOP_STEP;
  private worn = false;
  private strike = false;
  private trail = new FishTrail(1);
  private lib: PaintedFishLibrary;
  private body: FishBody;
  private backdrop: Texture | null = null;
  private plants: { kelp: Texture[]; coral: Texture[] } | null = null;
  private message = 'Move the mouse to swim. R rerolls the selected species.';
  private messageTime = 6;
  private time = 0;
  private width: number;
  private height: number;
  private keyHandler = (e: KeyboardEvent): void => this.onKey(e);

  constructor(
    private input: MouseInput,
    width: number,
    height: number,
    params: HandlingParams,
  ) {
    this.width = width;
    this.height = height;
    this.handling = new HandlingModel(width / 2, height / 2, params);
    this.handling.scale = Math.min(width, height) / 1000;
    this.lib = new PaintedFishLibrary(this.seeds, this.variant);
    this.body = new FishBody(width / 2, height / 2, 0, this.fishLength());
    window.addEventListener('keydown', this.keyHandler);
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyHandler);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.handling.scale = Math.min(width, height) / 1000;
    this.backdrop = null;
  }

  private get current(): SeedSlot {
    return SLOTS[this.slot] as SeedSlot;
  }

  /** The species that swims: plants show the player's fish. */
  private get swimmer(): SeedSlot {
    const s = this.current;
    return s === 'kelp' || s === 'coral' || s === 'seabed' ? 'player' : s;
  }

  private fishLength(): number {
    const m = Math.min(this.width, this.height);
    const s = this.swimmer;
    return m * (s === 'eel' ? 0.62 : s === 'shark' ? 0.5 : s === 'player' || s === 'predator' || s === 'grouper' ? 0.3 : 0.17);
  }

  private rebuild(plants = false): void {
    this.lib = new PaintedFishLibrary(this.seeds, this.variant);
    if (plants) this.plants = null;
  }

  private say(text: string): void {
    this.message = text;
    this.messageTime = 4;
  }

  private onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toLowerCase();
    const slot = this.current;
    if (k === 'arrowright' || k === 'arrowleft') {
      this.slot = (this.slot + (k === 'arrowright' ? 1 : SLOTS.length - 1)) % SLOTS.length;
      const L = this.fishLength();
      const s = this.handling.state;
      this.body.reset(s.x, s.y, s.heading, L);
      this.trail = new FishTrail(1, this.swimmer !== 'player' && !isPredator(this.swimmer));
      this.say(`${this.current} · seed ${this.seeds[this.current]}`);
    } else if (k === 'r') {
      this.history.push({ slot, seed: this.seeds[slot] });
      this.seeds = { ...this.seeds, [slot]: Math.floor(Math.random() * 1e9) };
      this.rebuild(slot === 'kelp' || slot === 'coral');
      this.say(`New ${slot} design · seed ${this.seeds[slot]}`);
    } else if (k === 'u') {
      const last = this.history.pop();
      if (!last) return this.say('Nothing to undo.');
      this.seeds = { ...this.seeds, [last.slot]: last.seed };
      this.rebuild(last.slot === 'kelp' || last.slot === 'coral');
      this.say(`Back to ${last.slot} seed ${last.seed}`);
    } else if (k === 'v') {
      this.variant++;
      this.rebuild(true);
      this.say('New individuals (same species).');
    } else if (k === '[' || k === ']') {
      this.step = Math.max(0, Math.min(TOP_STEP, this.step + (k === ']' ? 1 : -1)));
      this.say(`Player step ${this.step}`);
    } else if (k === 'w') {
      this.worn = !this.worn;
      this.say(this.worn ? 'Worn paint (low health).' : 'Healthy paint.');
    } else if (k === 's') {
      this.strike = !this.strike;
      this.say(this.strike ? 'Predator striking (mouth open, fins raised).' : 'Predator at rest.');
    } else if (k === 'l') {
      const ok = saveSeeds(this.seeds);
      const json = JSON.stringify(this.seeds);
      navigator.clipboard?.writeText(json).then(
        () => this.say(`Locked${ok ? ' and saved' : ''}. Copied: ${json}`),
        () => this.say(`Locked${ok ? ' and saved' : ''}: ${json}`),
      );
      if (!navigator.clipboard) this.say(`Locked${ok ? ' and saved' : ''}: ${json}`);
    } else if (k === 'x') {
      clearSavedSeeds();
      this.seeds = { ...DEFAULT_SEEDS };
      this.rebuild(true);
      this.say('Saved seeds forgotten; back to the locked defaults.');
    }
  }

  update(dt: number): void {
    this.time += dt;
    this.messageTime -= dt;
    this.handling.update(dt, this.input.x, this.input.y);
    const s = this.handling.state;
    this.body.update(s.x, s.y, s.heading, this.fishLength(), 5 + 14 * s.speedNorm, dt);
    this.trail.update(this.body.tail, this.fishLength(), s.speedNorm, dt);
  }

  private swimTexture(): Texture {
    const slot = this.swimmer;
    if (slot === 'player') return this.lib.player(this.step, this.worn);
    if (isPredator(slot)) return this.lib.predator(0, this.strike, slot);
    return this.lib.prey(slot, 0);
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (!this.backdrop || this.backdrop.w !== w || this.backdrop.h !== h) this.backdrop = paintBackdrop(w, h, 4242);
    ctx.drawImage(this.backdrop.canvas, 0, 0, w, h);
    const m = Math.min(w, h);

    // Plants along the bottom, swaying a little (a shear, so the base stays put).
    if (!this.plants) {
      const ks = this.seeds.kelp;
      const cs = this.seeds.coral;
      this.plants = {
        kelp: [0, 1, 2].map((i) => paintKelp(mixSeed(ks, i + this.variant * 3), 380)),
        coral: [0, 1].map((i) => paintCoral(mixSeed(cs, i + this.variant * 2), 220)),
      };
    }
    const kelpX = [0.06, 0.14, 0.9];
    for (const [i, t] of this.plants.kelp.entries()) {
      const hh = m * (0.62 + 0.12 * i);
      const ww = (t.w / t.h) * hh;
      const x = w * (kelpX[i] as number);
      ctx.save();
      ctx.translate(x, h);
      ctx.transform(1, 0, Math.sin(this.time * 0.7 + i * 1.7) * 0.08, 1, 0, 0);
      ctx.drawImage(t.canvas, -ww / 2, -hh, ww, hh);
      ctx.restore();
    }
    for (const [i, t] of this.plants.coral.entries()) {
      const s = m * (0.26 - 0.06 * i);
      ctx.drawImage(t.canvas, w * (0.75 + 0.08 * i) - s / 2, h - s, s, s);
    }

    // The row of individuals (or the player's evolution steps).
    this.drawLineup(ctx, w, h);

    // The swimmer.
    const L = this.fishLength();
    const tex = this.swimTexture();
    const d = this.lib.design(this.swimmer);
    if (this.swimmer === 'seahorse') {
      // Upright: it does not swim nose first.
      const s = this.handling.state;
      const hh = L * 1.6;
      ctx.save();
      ctx.translate(s.x, s.y + Math.sin(this.time * 2) * 4);
      ctx.scale(Math.cos(s.heading) < 0 ? -1 : 1, 1);
      ctx.rotate(0.25 * s.speedNorm);
      ctx.drawImage(tex.canvas, -((tex.w / tex.h) * hh) / 2, -hh / 2, (tex.w / tex.h) * hh, hh);
      ctx.restore();
      this.drawText(ctx);
      return;
    }
    const sp = this.body.swimSpine(L, this.handling.state.speedNorm, d.tailLen);
    this.trail.draw(ctx, d, this.swimmer === 'player' ? trailStrands(this.step) : 2);
    drawBent(ctx, tex, sp);

    this.drawText(ctx);
  }

  private drawLineup(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const slot = this.current;
    if (slot === 'kelp' || slot === 'coral') return;
    const count = slot === 'player' ? TOP_STEP + 2 : slot === 'seabed' ? CRITTERS.length : POOL;
    const cell = Math.min(w * 0.6, h * 1.2) / count;
    const y = h - cell * 0.6;
    const x0 = w / 2 - (cell * count) / 2 + cell / 2;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.45)';
    ctx.fillRect(x0 - cell * 0.55, y - cell * 0.5, cell * count + cell * 0.1, cell);
    for (let i = 0; i < count; i++) {
      let tex: Texture;
      if (slot === 'player') tex = i <= TOP_STEP ? this.lib.player(i, false) : this.lib.player(this.step, true);
      else if (isPredator(slot)) tex = this.lib.predator(i, this.strike, slot);
      else if (slot === 'seabed') tex = this.lib.critter(CRITTERS[i] as CritterKind, this.variant, this.strike || Math.sin(this.time * 4) > 0.6 ? 1 : 0);
      else tex = this.lib.prey(slot, i);
      const len = cell * 0.86;
      if (slot === 'seabed' || slot === 'seahorse') {
        const k = Math.min(len / tex.w, (cell * 0.9) / tex.h);
        ctx.drawImage(tex.canvas, x0 + i * cell - (tex.w * k) / 2, slot === 'seabed' ? y + cell * 0.4 - tex.h * k : y - (tex.h * k) / 2, tex.w * k, tex.h * k);
        continue;
      }
      const wag = Math.sin(this.time * 3 + i) * 0.05;
      drawBent(ctx, tex, simpleSpine(x0 + i * cell, y, 0, len, wag));
    }
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 235, 240, 0.6)';
    ctx.textAlign = 'center';
    ctx.fillText(slot === 'player' ? 'evolution steps 0–4 · last: worn paint' : slot === 'seabed' ? 'crab · shrimp · flatfish · snail · starfish · urchin · stargazer' : 'individuals of this species (V for new ones)', w / 2, y - cell * 0.55);
    ctx.textAlign = 'left';
  }

  private drawText(ctx: CanvasRenderingContext2D): void {
    const lines: string[] = ['FISH DESIGNER'];
    for (const [i, s] of SLOTS.entries()) lines.push(`${i === this.slot ? '▶ ' : '   '}${s}  ${this.seeds[s]}${this.seeds[s] !== DEFAULT_SEEDS[s] ? '  (changed)' : ''}`);
    lines.push('', '←/→ species  R new  U undo  V individuals', '[ ] player step  W worn  S strike', 'L lock  X forget saved');
    ctx.font = '12px ui-monospace, monospace';
    const lh = 16;
    const bw = 340;
    ctx.fillStyle = 'rgba(8, 14, 26, 0.6)';
    ctx.fillRect(10, 10, bw, lh * lines.length + 12);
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
