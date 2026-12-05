/**
 * The title and pause menus, drawn on the canvas (log entry 105; revamped in entry 118, owner 2026-12-05).
 *
 * - Title: six equal columns, one per stage, left to right, each a small picture that stays grey until
 *   the cursor reaches it. Only stages that exist can be picked (ORIGIN today); the others stay grey.
 *   FLOW across the top, a settings gear in the bottom-left corner (a quit mark beside it in FLOW.exe),
 *   the version in the bottom-right corner.
 * - Pause: a column at the left edge over the frozen game; its edge is a living line that leans toward
 *   the cursor, and a small cell slides to the item under it. Settings and the lineage open beside it.
 * - The cursor is a small white circle (the system cursor, so it never lags).
 *
 * With no stages given (the ORIGIN-only edition) the title is the older list under a big FLOW.
 * Look and layout are proposals.
 */
import type { MouseInput } from '../core/input/MouseInput.js';
import { finalGlyph, glyph } from '../stages/origin/DnaTree.js';
import { codex, type LineageEntry } from '../stages/origin/Lineage.js';
import { FINALS, hyperInfo, KIND_INFO, type MutationKind } from '../stages/origin/Mutations.js';
import { MenuBackdrop } from './MenuBackdrop.js';
import { alongTrack, boxAt, lineageLayout, mainLayout, settingsLayout, sideLayout, titleLayout, unitsPer, type Box } from './MenuLayout.js';
import { formatSetting, settingAt, settingPosition, type NumberSettingKey, type SettingKey, type SettingsStore } from './Settings.js';
import { drawStageArt } from './StageArt.js';

export interface MenuItem {
  label: string;
  pick: () => void;
  /** Shown only while this is true (checked when the menu opens and after each choice). */
  when?: () => boolean;
  /** The screen this item opens beside the side menu (its row stays marked while that screen shows). */
  screen?: 'settings' | 'lineage';
}

/** One column of the title screen. */
export interface StageCard {
  name: string;
  /** False: greyed out, cannot be picked yet. */
  open: boolean;
  pick?: () => void;
}

export interface MenuOptions {
  input: MouseInput;
  settings: SettingsStore;
  /** The pause list (and the edition's title list), top to bottom. */
  items: readonly MenuItem[];
  subtitle?: string;
  footer?: string;
  /** The game's version, small in the corner. */
  version?: () => string;
  /** True while the game is paused under the menu: the side menu over the frozen game. */
  popup?: () => boolean;
  /** The title screen's six stages (entry 118). Without them, the title is the item list. */
  stages?: readonly StageCard[];
  /** Quit (FLOW.exe only): a mark beside the gear on the title screen. */
  quit?: () => void;
  /** The gene lineage, newest first (entry 118). */
  lineage?: () => LineageEntry[];
}

interface SettingRow {
  key: SettingKey | 'back';
  label: string;
}

const SETTING_ROWS: readonly SettingRow[] = [
  { key: 'master', label: 'Volume' },
  { key: 'music', label: 'Music' },
  { key: 'sounds', label: 'Sounds' },
  { key: 'resolution', label: 'Resolution' },
  { key: 'mouseSpeed', label: 'Mouse sensitivity' },
  { key: 'fullscreen', label: 'Fullscreen' },
  { key: 'back', label: 'Back' },
];
/** The first five rows are sliders. */
const SLIDERS = 5;

const FONT = '"Segoe UI Light", "Segoe UI", system-ui, sans-serif';
const APPEAR_SECONDS = 0.45;
/** Seconds the picked stage's column takes to open across the screen. */
const LAUNCH_SECONDS = 0.7;

/** The mouse cursor (owner, entry 118: a little white circle), drawn by the system so it never trails. */
const circle = (r: number, fill: number): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="${r}" fill="#fff" fill-opacity="${fill}" stroke="#fff" stroke-width="1.6"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, default`;
};
const CURSOR = circle(5, 0.15);
const CURSOR_OVER = circle(8, 0.35);

/** Eases `v` toward `to` at `rate` per second. */
const ease = (v: number, to: number, rate: number, dt: number): number => v + (to - v) * (1 - Math.exp(-rate * dt));
const smooth = (x: number): number => x * x * (3 - 2 * x);

type Screen = 'main' | 'settings' | 'lineage';

/** Something the cursor can point at. */
interface Target {
  id: string;
  box: Box;
  click: () => void;
}

export class Menu {
  private shown = false;
  private screen: Screen = 'main';
  private readonly backdrop = new MenuBackdrop();
  private canvas: HTMLCanvasElement | null = null;
  private leanX = 0;
  private leanY = 0;
  private visible: MenuItem[] = [];
  /** How awake each target is (0..1), and a flash when chosen, by target id. */
  private readonly hover = new Map<string, number>();
  private readonly flash = new Map<string, number>();
  private appear = 1;
  private from: HTMLCanvasElement | null = null;
  private content = 1;
  private pending: (() => void) | null = null;
  private dragging = -1;
  private time = 0;
  private lastSize = { w: 1, h: 1 };
  private hoveredId = '';
  /** The paused game under the side menu. */
  private paused: HTMLCanvasElement | null = null;
  /** The side menu's sliding cell: where it is (y) and how much it shows. */
  private markY = -1;
  private markA = 0;
  /** The side menu's edge leans toward the cursor. */
  private edgeLean = 0;
  /** A stage column opening across the screen before its stage starts. */
  private launch: { i: number; t: number } | null = null;
  /** The lineage page: which generation is chosen. */
  private chosen = 0;
  private lineage: LineageEntry[] = [];

  constructor(private readonly options: MenuOptions) {
    // While open, the menu takes the clicks: nothing reaches the game (or captures the mouse).
    window.addEventListener('pointerdown', (e) => this.onDown(e), { capture: true });
    window.addEventListener('pointerup', (e) => this.onUp(e), { capture: true });
    window.addEventListener('keydown', (e) => this.onKey(e));
  }

  get open(): boolean {
    return this.shown;
  }

  get inSettings(): boolean {
    return this.shown && this.screen === 'settings';
  }

  /** Open on the main screen. `from`: the picture on screen now (the paused game, or what dissolves into the title). */
  show(from: HTMLCanvasElement | null = null): void {
    if (!this.shown) {
      this.shown = true;
      this.appear = from ? 0 : 1;
      this.from = from;
    }
    this.launch = null;
    if (this.isSide) {
      if (from) this.paused = from;
      this.appear = 0;
      this.from = null;
      this.markA = 0;
      this.markY = -1;
    } else this.paused = null;
    this.setScreen('main');
  }

  hide(): void {
    this.shown = false;
    if (this.canvas) this.canvas.style.cursor = '';
    this.paused = null;
    this.dragging = -1;
    this.from = null;
    this.launch = null;
  }

  openSettings(): void {
    this.setScreen(this.isSide && this.screen === 'settings' ? 'main' : 'settings');
  }

  openLineage(): void {
    this.lineage = this.options.lineage?.() ?? [];
    this.chosen = 0;
    this.setScreen(this.screen === 'lineage' ? 'main' : 'lineage');
  }

  /** Escape: back from settings or the lineage. Returns false when there was nothing to go back from. */
  back(): boolean {
    if (!this.shown || this.screen === 'main') return false;
    this.setScreen('main');
    return true;
  }

  private setScreen(s: Screen): void {
    if (s !== this.screen) this.content = 0;
    this.screen = s;
    this.dragging = -1;
    this.visible = this.options.items.filter((i) => !i.when || i.when());
  }

  /** The pause menu: at the side, over the frozen game. */
  private get isSide(): boolean {
    return this.options.popup?.() ?? false;
  }

  private get isColumns(): boolean {
    return !this.isSide && (this.options.stages?.length ?? 0) > 0;
  }

  /** Every target on screen now. */
  private targets(): Target[] {
    const { w, h } = this.lastSize;
    const out: Target[] = [];
    if (this.isSide) {
      const lay = sideLayout(this.visible.length, w, h);
      this.visible.forEach((item, i) => out.push({ id: `item${i}`, box: lay.rows[i]!, click: () => (this.pending = item.pick) }));
      if (this.screen === 'settings') this.settingTargets(out, settingsLayout(SETTING_ROWS.length, SLIDERS, w, h, lay.content.x, lay.content.w));
      if (this.screen === 'lineage') {
        const ll = lineageLayout(this.lineage.length, w, h, lay.content);
        ll.rows.forEach((box, i) => out.push({ id: `gen${i}`, box, click: () => (this.chosen = i) }));
      }
      return out;
    }
    if (this.screen === 'settings') {
      this.settingTargets(out, settingsLayout(SETTING_ROWS.length, SLIDERS, w, h));
      return out;
    }
    if (this.isColumns) {
      if (this.launch) return out;
      const lay = titleLayout(w, h);
      out.push({ id: 'gear', box: lay.gear, click: () => (this.pending = () => this.setScreen('settings')) });
      if (this.options.quit) out.push({ id: 'quit', box: lay.quit, click: () => (this.pending = this.options.quit!) });
      (this.options.stages ?? []).forEach((st, i) => {
        if (st.open) out.push({ id: `stage${i}`, box: lay.columns[i]!, click: () => (this.launch = { i, t: 0 }) });
        else out.push({ id: `stage${i}`, box: lay.columns[i]!, click: () => {} });
      });
      return out;
    }
    const lay = mainLayout(this.visible.length, w, h);
    this.visible.forEach((item, i) => out.push({ id: `item${i}`, box: lay.rows[i]!, click: () => (this.pending = item.pick) }));
    return out;
  }

  private settingTargets(out: Target[], lay: ReturnType<typeof settingsLayout>): void {
    SETTING_ROWS.forEach((row, i) => {
      out.push({ id: `set${i}`, box: lay.rows[i]!, click: () => {
        if (row.key === 'back') this.pending = () => this.setScreen('main');
        else if (row.key === 'fullscreen') this.options.settings.set('fullscreen', !this.options.settings.values.fullscreen);
      } });
    });
  }

  private under(): Target | null {
    const list = this.targets();
    const i = boxAt(list.map((t) => t.box), this.options.input.x, this.options.input.y);
    return i >= 0 ? list[i]! : null;
  }

  private onDown(e: PointerEvent): void {
    if (!this.shown) return;
    e.stopPropagation();
    this.options.input.follow(e); // the click counts where it happened, even before any move

    if (e.button !== 0 || this.screen !== 'settings') return;
    const t = this.under();
    if (!t?.id.startsWith('set')) return;
    const i = Number(t.id.slice(3));
    if (i < SLIDERS) this.dragging = i;
  }

  private onUp(e: PointerEvent): void {
    if (!this.shown) return;
    e.stopPropagation();
    this.options.input.follow(e);
    if (e.button !== 0) return;
    if (this.dragging >= 0) {
      this.dragging = -1;
      return;
    }
    const t = this.under();
    if (!t) return;
    // A greyed-out stage cannot be picked; it only shivers.
    this.flash.set(t.id, 1);
    t.click();
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.inSettings || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const i = this.hoveredId.startsWith('set') ? Number(this.hoveredId.slice(3)) : -1;
    const row = SETTING_ROWS[i];
    if (!row || i >= SLIDERS) return;
    const key = row.key as NumberSettingKey;
    const { settings } = this.options;
    const step = e.key === 'ArrowLeft' ? -1 : 1;
    settings.set(key, settingAt(key, settingPosition(key, settings.values[key]) + step * 0.05));
  }

  private hv(id: string): number {
    return this.hover.get(id) ?? 0;
  }

  private fl(id: string): number {
    return this.flash.get(id) ?? 0;
  }

  /** One frame. */
  render(ctx: CanvasRenderingContext2D, w: number, h: number, dt: number): void {
    if (this.pending) {
      const run = this.pending;
      this.pending = null;
      run();
      if (!this.shown) return;
    }
    this.lastSize = { w, h };
    this.time += dt;
    this.appear = Math.min(1, this.appear + dt / APPEAR_SECONDS);
    this.content = Math.min(1, this.content + dt / 0.3);
    const k = unitsPer(w, h);
    const { input, settings } = this.options;
    const over = this.under();
    this.hoveredId = this.dragging >= 0 ? `set${this.dragging}` : (over?.id ?? '');
    this.leanX = ease(this.leanX, (input.x / w) * 2 - 1, 5, dt);
    this.leanY = ease(this.leanY, (input.y / h) * 2 - 1, 5, dt);
    this.canvas = ctx.canvas;
    const clickable = over !== null && !(over.id.startsWith('stage') && !this.options.stages?.[Number(over.id.slice(5))]?.open);
    this.canvas.style.cursor = clickable ? CURSOR_OVER : CURSOR;
    for (const t of this.targets()) if (!this.hover.has(t.id)) this.hover.set(t.id, 0);
    for (const [id, v] of this.hover) this.hover.set(id, ease(v, id === this.hoveredId ? 1 : 0, 9, dt));
    for (const [id, v] of this.flash) this.flash.set(id, Math.max(0, v - dt * 2.2));
    if (this.dragging >= 0) {
      const lay = this.isSide
        ? (() => {
            const s = sideLayout(this.visible.length, w, h);
            return settingsLayout(SETTING_ROWS.length, SLIDERS, w, h, s.content.x, s.content.w);
          })()
        : settingsLayout(SETTING_ROWS.length, SLIDERS, w, h);
      const key = SETTING_ROWS[this.dragging]!.key as NumberSettingKey;
      settings.set(key, settingAt(key, alongTrack(lay.tracks[this.dragging]!, input.x)));
    }

    ctx.save();
    if (this.isSide) this.drawSide(ctx, w, h, k, dt);
    else if (this.isColumns) this.drawTitle(ctx, w, h, k, dt);
    else this.drawListTitle(ctx, w, h, k, dt);
    ctx.restore();

    // Dissolve from the picture that was on screen when the menu opened.
    if (this.from && this.appear < 1) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = smooth(1 - this.appear);
      ctx.drawImage(this.from, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    } else this.from = null;
  }

  // ----- Title: six stages -----

  private drawTitle(ctx: CanvasRenderingContext2D, w: number, h: number, k: number, dt: number): void {
    const lay = titleLayout(w, h);
    const stages = this.options.stages ?? [];
    const settingsOpen = this.screen === 'settings';
    ctx.fillStyle = '#05070b';
    ctx.fillRect(0, 0, w, h);
    let launched: number | null = null;
    if (this.launch) {
      this.launch.t = Math.min(1, this.launch.t + dt / LAUNCH_SECONDS);
      launched = this.launch.i;
      if (this.launch.t >= 1) {
        const pick = stages[this.launch.i]?.pick;
        this.launch = null;
        if (pick) this.pending = pick;
      }
    }
    const lt = this.launch ? smooth(this.launch.t) : launched !== null ? 1 : 0;
    for (let i = 0; i < 6; i++) {
      const st = stages[i];
      if (!st || i === launched) continue;
      this.drawColumn(ctx, i, lay.columns[i]!, st, k, settingsOpen, 1 - lt);
    }
    if (launched !== null) {
      // The picked column opens across the whole screen.
      const b = lay.columns[launched]!;
      const box = { x: b.x * (1 - lt), y: 0, w: b.w + (w - b.w) * lt, h };
      this.drawColumn(ctx, launched, box, stages[launched]!, k, false, 1, 1);
    }
    // Hairlines between the columns.
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.07 * (1 - lt)).toFixed(3)})`;
    for (let i = 1; i < 6; i++) ctx.fillRect(Math.round(lay.columns[i]!.x), 0, 1, h);

    const ui = 1 - lt;
    ctx.globalAlpha = ui;
    this.drawWordmark(ctx, w / 2, lay.titleY, k, settingsOpen ? 0.35 : 1);
    if (!settingsOpen) {
      this.drawGear(ctx, lay.gear, k);
      if (this.options.quit) this.drawQuit(ctx, lay.quit, k);
    }
    const version = this.options.version?.() ?? '';
    if (version) {
      ctx.font = `300 ${Math.round(12 * k + 3)}px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      spacing(ctx, 2 * k);
      ctx.fillText(version, w - 28 * k, h - 30 * k);
      spacing(ctx, 0);
    }
    ctx.globalAlpha = 1;
    if (settingsOpen) {
      ctx.fillStyle = `rgba(3, 5, 9, ${(0.72 * this.content).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = smooth(this.content);
      this.drawSettings(ctx, w, h, k, settingsLayout(SETTING_ROWS.length, SLIDERS, w, h), 'white');
      ctx.globalAlpha = 1;
    }
  }

  /** One stage column: its picture (grey until the cursor wakes it), its number and name. */
  private drawColumn(ctx: CanvasRenderingContext2D, i: number, b: Box, st: StageCard, k: number, quiet: boolean, alpha: number, force = 0): void {
    const id = `stage${i}`;
    const hv = quiet ? 0 : Math.max(force, this.hv(id));
    const fl = this.fl(id);
    // Greyed-out stages wake only a little: brighter, never coloured.
    const colour = st.open ? hv : 0;
    const t = this.time;
    ctx.save();
    ctx.globalAlpha = alpha;
    drawStageArt(ctx, i, b, t, colour);
    const veil = st.open ? 0.45 * (1 - hv) : 0.55 - 0.15 * hv;
    ctx.fillStyle = `rgba(5, 7, 11, ${veil.toFixed(3)})`;
    ctx.fillRect(b.x, b.y, b.w, b.h);
    // Its name at the foot, a number above it.
    const cx = b.x + b.w / 2;
    const name = st.name.toUpperCase();
    let size = 17 * k;
    ctx.font = `300 ${Math.round(size)}px ${FONT}`;
    spacing(ctx, 6 * k);
    const fit = ctx.measureText(name).width;
    if (fit > b.w * 0.82) {
      size *= (b.w * 0.82) / fit;
      ctx.font = `300 ${Math.round(size)}px ${FONT}`;
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const y = b.y + b.h - 92 * k;
    const shiver = !st.open && fl > 0 ? Math.sin(fl * 40) * 4 * k * fl : 0;
    ctx.fillStyle = `rgba(255, 255, 255, ${(st.open ? 0.5 + 0.5 * hv : 0.28 + 0.12 * hv).toFixed(3)})`;
    ctx.fillText(name, cx + 3 * k + shiver, y);
    ctx.font = `300 ${Math.round(11 * k + 2)}px ${FONT}`;
    spacing(ctx, 4 * k);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.22 + 0.2 * hv).toFixed(3)})`;
    ctx.fillText(`0${i + 1}`, cx + 2 * k, y - 30 * k);
    // Under it: a short line that grows on hover (open), or "not yet" (greyed out).
    if (st.open) {
      const lw = (14 + 46 * hv) * k;
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.25 + 0.6 * hv).toFixed(3)})`;
      ctx.fillRect(cx - lw / 2, y + 24 * k, lw, Math.max(1, 1.2 * k));
    } else if (hv > 0.02) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.35 * hv).toFixed(3)})`;
      ctx.fillText('NOT YET', cx + 2 * k + shiver, y + 26 * k);
    }
    spacing(ctx, 0);
    ctx.restore();
  }

  /** FLOW, thin and wide, breathing a little. */
  private drawWordmark(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, a: number): void {
    const size = 46 * k;
    ctx.save();
    ctx.font = `200 ${Math.round(size)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    spacing(ctx, 34 * k);
    ctx.shadowColor = 'rgba(0, 0, 0, 0.6)';
    ctx.shadowBlur = 24 * k;
    ctx.fillStyle = `rgba(255, 255, 255, ${(a * (0.86 + 0.08 * Math.sin(this.time * 0.8))).toFixed(3)})`;
    ctx.fillText('FLOW', x + 17 * k, y);
    ctx.restore();
  }

  private drawGear(ctx: CanvasRenderingContext2D, b: Box, k: number): void {
    const hv = this.hv('gear');
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const r = 11 * k + 2;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(this.time * 0.15 + hv * 0.8);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.4 + 0.55 * hv).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, 1.5 * k);
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const tooth = Math.cos(a * 8) > 0.35 ? 1 : 0.78;
      const rr = r * tooth;
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawQuit(ctx: CanvasRenderingContext2D, b: Box, k: number): void {
    const hv = this.hv('quit');
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const r = 9 * k + 2;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.3 + 0.6 * hv).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, 1.5 * k);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2 + 0.6, -Math.PI / 2 - 0.6 + Math.PI * 2);
    ctx.moveTo(cx, cy - r * 1.15);
    ctx.lineTo(cx, cy - r * 0.2);
    ctx.stroke();
    ctx.restore();
  }

  // ----- The edition's list title (no stages) -----

  private drawListTitle(ctx: CanvasRenderingContext2D, w: number, h: number, k: number, dt: number): void {
    this.backdrop.draw(ctx, w, h, dt, k, { x: this.leanX, y: this.leanY });
    ctx.globalAlpha = smooth(this.content);
    if (this.screen === 'settings') {
      const veil = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.55);
      veil.addColorStop(0, 'rgba(2, 6, 16, 0.5)');
      veil.addColorStop(1, 'rgba(2, 6, 16, 0)');
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, w, h);
      this.drawSettings(ctx, w, h, k, settingsLayout(SETTING_ROWS.length, SLIDERS, w, h), 'teal');
    } else {
      const lay = mainLayout(this.visible.length, w, h);
      const t = this.time;
      ctx.save();
      ctx.font = `900 ${Math.round(190 * k)}px "Segoe UI Black", "Arial Black", "Segoe UI", system-ui, sans-serif`;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      spacing(ctx, 14 * k);
      ctx.shadowColor = 'rgba(70, 225, 215, 0.55)';
      ctx.shadowBlur = 50 * k;
      ctx.fillStyle = 'rgba(235, 253, 250, 0.95)';
      ctx.fillText('FLOW', lay.titleX + 7 * k, lay.titleY + Math.sin(t * 0.9) * 4 * k);
      ctx.restore();
      if (this.options.subtitle) {
        ctx.font = `300 ${Math.round(14 * k + 2)}px ${FONT}`;
        ctx.fillStyle = 'rgba(190, 235, 232, 0.5)';
        spacing(ctx, 5 * k);
        ctx.fillText(this.options.subtitle, lay.titleX, lay.titleY + 82 * k);
        spacing(ctx, 0);
      }
      this.visible.forEach((item, i) => {
        const row = lay.rows[i]!;
        this.drawWord(ctx, item.label, row.x + row.w / 2, row.y + row.h / 2, k, this.hv(`item${i}`), this.fl(`item${i}`));
      });
    }
    ctx.globalAlpha = 1;
    const version = this.options.version?.() ?? '';
    ctx.font = `300 ${Math.round(12 * k + 3)}px ${FONT}`;
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(190, 235, 232, 0.32)';
    if (version) {
      ctx.textAlign = 'right';
      ctx.fillText(version, w - 28 * k, h - 28 * k);
    }
    if (this.options.footer) {
      ctx.textAlign = 'center';
      ctx.fillText(this.options.footer, w / 2, h - 28 * k);
    }
  }

  /** A word that brightens and spreads under the cursor. */
  private drawWord(ctx: CanvasRenderingContext2D, label: string, cx: number, cy: number, k: number, hv: number, fl: number): void {
    const size = 22 * k;
    ctx.save();
    ctx.font = `300 ${Math.round(size)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    spacing(ctx, size * (0.16 + 0.12 * hv));
    ctx.shadowColor = 'rgba(70, 225, 215, 0.8)';
    ctx.shadowBlur = 14 * k * (hv + fl);
    ctx.fillStyle = `rgba(235, 252, 250, ${(0.55 + 0.45 * hv).toFixed(3)})`;
    ctx.fillText(label.toUpperCase(), cx, cy + 1);
    ctx.restore();
  }

  // ----- Pause: the side menu -----

  private drawSide(ctx: CanvasRenderingContext2D, w: number, h: number, k: number, dt: number): void {
    const lay = sideLayout(this.visible.length, w, h);
    const e = smooth(this.appear);
    const pw = lay.panel.w * (0.85 + 0.15 * e);
    const busy = this.screen !== 'main';
    // The frozen game, softly blurred, darker toward the menu and behind an open page.
    if (this.paused) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.filter = `blur(${((busy ? 10 : 4) * e).toFixed(1)}px)`;
      ctx.drawImage(this.paused, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.filter = 'none';
      ctx.restore();
    } else {
      ctx.fillStyle = '#05070b';
      ctx.fillRect(0, 0, w, h);
    }
    const dim = ctx.createLinearGradient(0, 0, w, 0);
    dim.addColorStop(0, `rgba(3, 5, 9, ${(0.55 * e).toFixed(3)})`);
    dim.addColorStop(1, `rgba(3, 5, 9, ${((busy ? 0.62 : 0.2) * e).toFixed(3)})`);
    ctx.fillStyle = dim;
    ctx.fillRect(0, 0, w, h);

    // The panel and its living edge, which leans toward the cursor.
    const { input } = this.options;
    const near = Math.max(0, 1 - Math.abs(input.x - pw) / (220 * k));
    this.edgeLean = ease(this.edgeLean, near, 6, dt);
    const edge = (y: number): number => pw + Math.sin(y / (90 * k) + this.time * 1.1) * 3 * k + 22 * k * this.edgeLean * Math.exp(-(((y - input.y) / (110 * k)) ** 2));
    ctx.beginPath();
    ctx.moveTo(0, 0);
    for (let y = 0; y <= h; y += 8) ctx.lineTo(edge(y), y);
    ctx.lineTo(0, h);
    ctx.closePath();
    const fill = ctx.createLinearGradient(0, 0, pw, 0);
    fill.addColorStop(0, `rgba(4, 8, 13, ${(0.9 * e).toFixed(3)})`);
    fill.addColorStop(1, `rgba(6, 12, 18, ${(0.72 * e).toFixed(3)})`);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.beginPath();
    for (let y = 0; y <= h; y += 8) {
      if (y === 0) ctx.moveTo(edge(y), y);
      else ctx.lineTo(edge(y), y);
    }
    ctx.strokeStyle = `rgba(255, 255, 255, ${((0.14 + 0.2 * this.edgeLean) * e).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, 1.2 * k);
    ctx.stroke();

    ctx.globalAlpha = e;
    // FLOW and "paused", quiet at the top of the column.
    const lx = 46 * k;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `200 ${Math.round(28 * k)}px ${FONT}`;
    spacing(ctx, 14 * k);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText('FLOW', lx, lay.titleY);
    ctx.font = `300 ${Math.round(11 * k + 2)}px ${FONT}`;
    spacing(ctx, 5 * k);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillText('PAUSED', lx + 2 * k, lay.titleY + 32 * k);

    // The items, and the small cell that slides to the one under the cursor (or to the open page's).
    let markTo = -1;
    this.visible.forEach((item, i) => {
      if (this.hoveredId === `item${i}`) markTo = i;
    });
    if (markTo < 0 && busy) markTo = this.visible.findIndex((it) => it.screen === this.screen);
    const rowY = (i: number): number => lay.rows[i]!.y + lay.rows[i]!.h / 2;
    if (markTo >= 0) {
      this.markY = this.markY < 0 ? rowY(markTo) : ease(this.markY, rowY(markTo), 14, dt);
      this.markA = ease(this.markA, 1, 10, dt);
    } else this.markA = ease(this.markA, 0, 6, dt);
    this.visible.forEach((item, i) => {
      const hv = this.hv(`item${i}`);
      const on = busy && item.screen === this.screen ? 1 : 0;
      const lit = Math.max(hv, on);
      ctx.font = `300 ${Math.round(18 * k)}px ${FONT}`;
      spacing(ctx, (4 + 2 * lit) * k);
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.45 + 0.55 * lit + 0.3 * this.fl(`item${i}`)).toFixed(3)})`;
      ctx.fillText(item.label.toUpperCase(), lx + 14 * k * lit, rowY(i));
    });
    if (this.markA > 0.01 && this.markY >= 0) {
      const r = 4.5 * k + 1;
      const mx = lx - 20 * k;
      const g = ctx.createRadialGradient(mx, this.markY, 0, mx, this.markY, r * 4);
      g.addColorStop(0, `rgba(255, 255, 255, ${(0.3 * this.markA).toFixed(3)})`);
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(mx - r * 4, this.markY - r * 4, r * 8, r * 8);
      ctx.beginPath();
      for (let j = 0; j <= 24; j++) {
        const a = (j / 24) * Math.PI * 2;
        const rr = r * (1 + 0.12 * Math.sin(a * 3 + this.time * 4));
        if (j === 0) ctx.moveTo(mx + Math.cos(a) * rr, this.markY + Math.sin(a) * rr);
        else ctx.lineTo(mx + Math.cos(a) * rr, this.markY + Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.95 * this.markA).toFixed(3)})`;
      ctx.fill();
    }
    const version = this.options.version?.() ?? '';
    ctx.font = `300 ${Math.round(11 * k + 2)}px ${FONT}`;
    spacing(ctx, 2 * k);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.textBaseline = 'alphabetic';
    if (version) ctx.fillText(version, lx, h - 30 * k);
    spacing(ctx, 0);

    ctx.globalAlpha = e * smooth(this.content);
    if (this.screen === 'settings') this.drawSettings(ctx, w, h, k, settingsLayout(SETTING_ROWS.length, SLIDERS, w, h, lay.content.x, lay.content.w), 'white');
    if (this.screen === 'lineage') this.drawLineage(ctx, w, h, k, lay.content);
    ctx.globalAlpha = 1;
  }

  // ----- Settings -----

  private drawSettings(ctx: CanvasRenderingContext2D, w: number, h: number, k: number, lay: ReturnType<typeof settingsLayout>, look: 'white' | 'teal'): void {
    const { settings } = this.options;
    const v = settings.values;
    const cx = lay.rows[0] ? lay.rows[0].x + lay.rows[0].w / 2 : w / 2;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `200 ${Math.round(36 * k)}px ${FONT}`;
    spacing(ctx, 16 * k);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillText('SETTINGS', cx + 8 * k, lay.headingY);
    spacing(ctx, 0);
    SETTING_ROWS.forEach((def, i) => {
      const row = lay.rows[i]!;
      const id = `set${i}`;
      const hv = this.hv(id);
      const cy = row.y + row.h / 2;
      if (def.key === 'back') {
        // On the side menu the page closes from its own item, or Escape; the title screen needs Back.
        if (!this.isSide) this.drawWord(ctx, def.label, cx, cy + 14 * k, k, hv, this.fl(id));
        return;
      }
      if (hv > 0.01) {
        const g = ctx.createLinearGradient(row.x, 0, row.x + row.w, 0);
        g.addColorStop(0, 'rgba(255, 255, 255, 0)');
        g.addColorStop(0.5, `rgba(255, 255, 255, ${(0.05 * hv).toFixed(3)})`);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(row.x, row.y + row.h * 0.12, row.w, row.h * 0.76);
      }
      ctx.font = `300 ${Math.round(17 * k)}px ${FONT}`;
      ctx.textAlign = 'left';
      spacing(ctx, (3 + 2 * hv) * k);
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.55 + 0.45 * hv).toFixed(3)})`;
      ctx.fillText(def.label.toUpperCase(), row.x + 18 * k, cy);
      spacing(ctx, 0);
      const track = lay.tracks[i];
      const valueX = lay.tracks[0]?.x ?? row.x;
      ctx.font = `300 ${Math.round(15 * k)}px ${FONT}`;
      if (def.key === 'fullscreen') {
        this.drawToggle(ctx, valueX, cy, k, v.fullscreen, hv, this.fl(id), look);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.5 + 0.4 * hv).toFixed(3)})`;
        ctx.fillText(formatSetting('fullscreen', v.fullscreen), valueX + 76 * k, cy);
      } else if (track) {
        const key = def.key as NumberSettingKey;
        this.drawSlider(ctx, track, k, settingPosition(key, v[key]), hv, this.dragging === i, look);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.5 + 0.4 * hv).toFixed(3)})`;
        ctx.fillText(formatSetting(key, v[key]), track.x + track.w + 22 * k, cy);
      }
    });
    ctx.restore();
  }

  /** A thin line with a small bead at the value. */
  private drawSlider(ctx: CanvasRenderingContext2D, track: Box, k: number, pos: number, hv: number, held: boolean, look: 'white' | 'teal'): void {
    const y = track.y;
    const x = track.x + track.w * pos;
    const lit = look === 'teal' ? '90, 240, 220' : '255, 255, 255';
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, 1.5 * k);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.beginPath();
    ctx.moveTo(track.x, y);
    ctx.lineTo(track.x + track.w, y);
    ctx.stroke();
    ctx.strokeStyle = `rgba(${lit}, ${(0.55 + 0.35 * hv).toFixed(3)})`;
    ctx.lineWidth = Math.max(1.5, (2 + 1 * hv) * k);
    ctx.beginPath();
    ctx.moveTo(track.x, y);
    ctx.lineTo(x, y);
    ctx.stroke();
    const r = (5 + 2.5 * hv + (held ? 2 : 0)) * k;
    ctx.beginPath();
    for (let j = 0; j <= 20; j++) {
      const a = (j / 20) * Math.PI * 2;
      const rr = r * (1 + (held ? 0.12 : 0.05) * Math.sin(this.time * 5 + a * 3));
      if (j === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = `rgba(${lit}, 0.95)`;
    ctx.fill();
    ctx.restore();
  }

  /** A pill with a knob that slides across, lit when on. */
  private drawToggle(ctx: CanvasRenderingContext2D, x: number, cy: number, k: number, on: boolean, hv: number, fl: number, look: 'white' | 'teal'): void {
    const w = 52 * k;
    const r = 12 * k;
    const lit = look === 'teal' ? '50, 190, 180' : '255, 255, 255';
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, cy - r, w, r * 2, r);
    ctx.fillStyle = on ? `rgba(${lit}, ${(0.22 + 0.12 * hv).toFixed(3)})` : 'rgba(255, 255, 255, 0.05)';
    ctx.fill();
    ctx.lineWidth = Math.max(1, 1.2 * k);
    ctx.strokeStyle = `rgba(255, 255, 255, ${(0.3 + 0.4 * hv + 0.3 * fl).toFixed(3)})`;
    ctx.stroke();
    ctx.fillStyle = on ? 'rgba(255, 255, 255, 0.95)' : 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(on ? x + w - r : x + r, cy, r * 0.66, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ----- The lineage page -----

  private drawLineage(ctx: CanvasRenderingContext2D, w: number, h: number, k: number, region: Box): void {
    const list = this.lineage;
    const lay = lineageLayout(list.length, w, h, region);
    const x0 = region.x + 40 * k;
    ctx.save();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = `200 ${Math.round(36 * k)}px ${FONT}`;
    spacing(ctx, 16 * k);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.fillText('LINEAGE', x0, lay.headingY);
    ctx.font = `300 ${Math.round(12 * k + 2)}px ${FONT}`;
    spacing(ctx, 3 * k);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    if (list.length === 0) {
      ctx.fillText('No generations yet. Every run of ORIGIN you play becomes one, with the genes it wrote.', x0, lay.headingY + 44 * k);
      ctx.restore();
      return;
    }
    const cx = codex(list);
    ctx.fillText(`${list.length} generation${list.length === 1 ? '' : 's'}  ·  mutations ${cx.kinds}/${cx.kindsOf}  ·  hyper-mutations ${cx.hypers}/${cx.hypersOf}  ·  finals ${cx.finals}/${cx.finalsOf}`, x0, lay.headingY + 44 * k);

    // The generations, newest first; the one under the cursor shows, a click keeps it.
    let shown = this.chosen;
    lay.rows.forEach((row, i) => {
      const id = `gen${i}`;
      const hv = this.hv(id);
      if (this.hoveredId === id) shown = i;
      const e = list[i]!;
      const lit = Math.max(hv, i === this.chosen ? 0.7 : 0);
      const cy = row.y + row.h / 2;
      if (lit > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.05 * lit).toFixed(3)})`;
        ctx.fillRect(row.x, row.y + 3 * k, row.w, row.h - 6 * k);
      }
      ctx.font = `300 ${Math.round(15 * k)}px ${FONT}`;
      spacing(ctx, 3 * k);
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.5 + 0.5 * lit).toFixed(3)})`;
      ctx.fillText(`GENERATION ${list.length - i}`, row.x + 12 * k, cy - 7 * k);
      ctx.font = `300 ${Math.round(11 * k + 2)}px ${FONT}`;
      spacing(ctx, 1 * k);
      ctx.fillStyle = `rgba(255, 255, 255, ${(0.3 + 0.3 * lit).toFixed(3)})`;
      ctx.fillText(`${dateOf(e.at)}  ·  ${minutes(e.seconds)}  ·  ${e.final ? e.final.name : `${e.leaves.length} gene${e.leaves.length === 1 ? '' : 's'}`}`, row.x + 12 * k, cy + 11 * k);
      if (e.final) finalGlyph(ctx, e.final.kind, row.x + row.w - 18 * k, cy, 8 * k, 0.5 + 0.5 * lit, e.final.main);
    });
    const e = list[Math.min(shown, list.length - 1)];
    if (e) this.drawGeneration(ctx, k, lay.detail, e);
    spacing(ctx, 0);
    ctx.restore();
  }

  /** One generation's genes, each with what it does. */
  private drawGeneration(ctx: CanvasRenderingContext2D, k: number, d: Box, e: LineageEntry): void {
    let y = d.y + 10 * k;
    const x = d.x;
    const head = (text: string): void => {
      ctx.font = `300 ${Math.round(11 * k + 2)}px ${FONT}`;
      spacing(ctx, 5 * k);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fillText(text, x, y);
      y += 28 * k;
    };
    const line = (name: string, body: string, icon?: () => void): void => {
      if (icon) icon();
      const tx = icon ? x + 30 * k : x;
      ctx.font = `300 ${Math.round(16 * k)}px ${FONT}`;
      spacing(ctx, 2 * k);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fillText(name, tx, y);
      y += 20 * k;
      ctx.font = `300 ${Math.round(12 * k + 2)}px ${FONT}`;
      spacing(ctx, 0.5 * k);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      for (const l of wrap(ctx, body, d.w - (tx - x))) {
        ctx.fillText(l, tx, y);
        y += 18 * k;
      }
      y += 12 * k;
    };
    if (e.final) {
      const f = FINALS[e.final.kind];
      head('FINAL HYBRID');
      line(e.final.name, `${f.group}. ${f.ability}.`, () => finalGlyph(ctx, e.final!.kind, x + 10 * k, y, 9 * k, 0.9, e.final!.main));
    }
    if (e.complexes.length > 0) {
      head('HYPER-MUTATIONS');
      for (const c of e.complexes) {
        const info = hyperInfo(c.pair[0], c.pair[1]);
        const text = info?.text ? `${c.pair.join(' + ')}: ${info.text}.` : `${c.pair.join(' + ')}: their effects add up.`;
        line(c.name, text);
      }
    }
    if (e.leaves.length > 0) {
      head('MUTATIONS');
      for (const kind of e.leaves) {
        const info = KIND_INFO[kind as MutationKind];
        line(cap(kind), info ? `${info.role}. ${info.text}.` : '', () => glyph(ctx, kind, x + 10 * k, y, 8 * k, 0.85));
      }
    } else {
      ctx.font = `300 ${Math.round(13 * k + 2)}px ${FONT}`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.fillText('This generation wrote no genes.', x, y);
      y += 30 * k;
    }
    ctx.font = `300 ${Math.round(11 * k + 2)}px ${FONT}`;
    spacing(ctx, 2 * k);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
    ctx.fillText(`${e.level} reorganization${e.level === 1 ? '' : 's'}  ·  ${minutes(e.seconds)}`, x, y);
  }
}

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

function minutes(s: number): string {
  const m = Math.floor(s / 60);
  return m > 0 ? `${m} min` : `${Math.round(s)} s`;
}

function dateOf(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

/** Lines of `text` no wider than `max`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** Canvas letter spacing (Chromium); harmless where it is missing. */
function spacing(ctx: CanvasRenderingContext2D, px: number): void {
  (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px.toFixed(1)}px`;
}
