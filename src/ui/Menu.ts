/**
 * The title and pause menus, drawn on the canvas (log entry 105; revamped in entry 118, owner 2026-12-05).
 *
 * - Title: `titles/Strata.ts` (owner chose it, 2026-12-07): six columns, one per stage, the one under the
 *   cursor widening into colour. Only stages that exist can be picked.
 * - Pause: a column at the left edge over the frozen game; its edge is a living line that leans toward
 *   the cursor, and a small cell slides to the item under it. Settings and the lineage open beside it.
 * - The cursor is a small white circle (the system cursor, so it never lags).
 *
 * With no stages given (the ORIGIN-only edition) the title is the older list under a big FLOW.
 * Look and layout are proposals.
 */
import type { MouseInput } from '../core/input/MouseInput.js';
import type { LineageEntry } from '../stages/origin/Lineage.js';
import { MenuBackdrop } from './MenuBackdrop.js';
import { alongTrack, boxAt, mainLayout, settingsLayout, sideLayout, unitsPer, type Box } from './MenuLayout.js';
import { formatSetting, isKeySetting, KEY_SETTINGS, keyName, nextStyle, type KeySettingKey, settingAt, settingPosition, STYLE_NAMES, STYLE_OPTIONS, type NumberSettingKey, type SettingKey, type SettingsStore } from './Settings.js';
import type { Portrait } from '../stages/origin/DiscoveryCard.js';
import { LineageView } from './LineageView.js';
import { CURSOR, CURSOR_OVER, onOverlay } from './Overlay.js';
import { notesFor, type VersionNotes } from './WhatsNew.js';
import { Strata } from './titles/Strata.js';
import { STAGE_COLOURS, type TitleDesign, type TitleLayout, type TitleState } from './titles/TitleKit.js';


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
  /** The plant room: a little plant mark beside the gear on the title screen. */
  plant?: () => void;
  /** The song playing now, for the little now-playing mark in the pause menu (null: no music). */
  nowPlaying?: () => string | null;
  /** The gene lineage, newest first (entry 118). */
  lineage?: () => LineageEntry[];
  /** Draws a mutation's model for its card in the lineage. */
  portrait?: Portrait;
}

interface SettingRow {
  key: SettingKey | 'back' | 'keysHeading';
  label: string;
}

const SETTING_ROWS: readonly SettingRow[] = [
  { key: 'master', label: 'Volume' },
  { key: 'music', label: 'Music' },
  { key: 'sounds', label: 'Sounds' },
  { key: 'resolution', label: 'Resolution' },
  { key: 'mouseSpeed', label: 'Mouse sensitivity' },
  { key: 'fullscreen', label: 'Fullscreen' },
  { key: 'showFps', label: 'Show FPS' },
  { key: 'style', label: 'Style' },
  { key: 'keysHeading', label: 'Keybinds' }, // owner 2026-12-11: keybinds as their own section
  { key: 'pauseKey', label: 'Pause' },
  { key: 'musicKey', label: 'Music on / off' },
  { key: 'labPauseKey', label: 'Lab pause' },
  { key: 'back', label: 'Back' },
];
/** The first five rows are sliders. */
const SLIDERS = 5;

const FONT = '"Segoe UI Light", "Segoe UI", system-ui, sans-serif';
const APPEAR_SECONDS = 0.45;
/** Seconds the picked stage's column takes to open across the screen. */
const LAUNCH_SECONDS = 0.7;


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
  /** A keybind row waiting for its new key (owner 2026-12-11). */
  private binding: KeySettingKey | null = null;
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
  private readonly lineageView = new LineageView();
  /** What's new in this version (entry 119): open after a click on the version number. */
  private notes: VersionNotes | null = null;
  private notesA = 0;
  /** The title screen (owner chose Strata, 2026-12-07), and the last stage the cursor woke. */
  private readonly design: TitleDesign = new Strata();
  private focus = 0;

  private titleLayout(w: number, h: number): TitleLayout {
    return this.design.layout(w, h, unitsPer(w, h), !!this.options.quit);
  }

  constructor(private readonly options: MenuOptions) {
    if (options.portrait) this.lineageView.portrait = options.portrait;
    // While open, the menu takes the clicks: nothing reaches the game (or captures the mouse).
    window.addEventListener('pointerdown', (e) => this.onDown(e), { capture: true });
    window.addEventListener('pointerup', (e) => this.onUp(e), { capture: true });
    window.addEventListener('keydown', (e) => this.onKey(e), { capture: true }); // first, so a key being bound does nothing else
    window.addEventListener('wheel', (e) => {
      if (this.shown && this.screen === 'lineage') this.lineageView.wheel(e.deltaY);
    });
  }

  get open(): boolean {
    return this.shown;
  }

  /** A keybind row is waiting for its key or mouse button. */
  get isBinding(): boolean {
    return this.inSettings && this.binding !== null;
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

  /** Open settings; `then` runs when the player leaves them (the plant room's pause menu returns to the room). */
  openSettings(then?: () => void): void {
    if (then) {
      this.afterSettings = then;
      this.setScreen('settings');
      return;
    }
    this.setScreen(this.isSide && this.screen === 'settings' ? 'main' : 'settings');
  }

  openLineage(): void {
    this.lineage = this.options.lineage?.() ?? [];
    this.chosen = 0;
    this.lineageView.open(this.lineage);
    this.setScreen(this.screen === 'lineage' ? 'main' : 'lineage');
  }

  /** Escape: back from settings or the lineage. Returns false when there was nothing to go back from. */
  back(): boolean {
    if (this.shown && this.notes) {
      this.notes = null;
      return true;
    }
    if (!this.shown || this.screen === 'main') return false;
    this.setScreen('main');
    return true;
  }

  private afterSettings: (() => void) | null = null;

  private setScreen(s: Screen): void {
    if (this.screen === 'settings' && s !== 'settings' && this.afterSettings) {
      const then = this.afterSettings;
      this.afterSettings = null;
      queueMicrotask(then);
    }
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
      out.push({ id: 'version', box: { x: 30 * lay.k, y: h - 52 * lay.k, w: 120 * lay.k, h: 40 * lay.k }, click: () => this.openNotes() });
      return out;
    }
    if (this.screen === 'settings') {
      this.settingTargets(out, settingsLayout(SETTING_ROWS.length, SLIDERS, w, h));
      return out;
    }
    if (this.isColumns) {
      if (this.launch) return out;
      const lay = this.titleLayout(w, h);
      out.push({ id: 'version', box: lay.version, click: () => this.openNotes() });
      out.push({ id: 'gear', box: lay.gear, click: () => (this.pending = () => this.setScreen('settings')) });
      if (this.options.quit) out.push({ id: 'quit', box: lay.quit, click: () => (this.pending = this.options.quit!) });
      if (this.options.plant) out.push({ id: 'plant', box: lay.plant, click: () => (this.pending = this.options.plant!) });
      (this.options.stages ?? []).forEach((st, i) => {
        const box = lay.stages[i];
        if (!box) return;
        if (st.open) out.push({ id: `stage${i}`, box, click: () => (this.launch = { i, t: 0 }) });
        else out.push({ id: `stage${i}`, box, click: () => {} });
      });
      return out;
    }
    const lay = mainLayout(this.visible.length, w, h);
    this.visible.forEach((item, i) => out.push({ id: `item${i}`, box: lay.rows[i]!, click: () => (this.pending = item.pick) }));
    return out;
  }

  private settingTargets(out: Target[], lay: ReturnType<typeof settingsLayout>): void {
    SETTING_ROWS.forEach((row, i) => {
      if (row.key === 'keysHeading') return;
      out.push({ id: `set${i}`, box: lay.rows[i]!, click: () => {
        if (row.key === 'back') this.pending = () => this.setScreen('main');
        else if (row.key === 'fullscreen') this.options.settings.set('fullscreen', !this.options.settings.values.fullscreen);
        else if (row.key === 'showFps') this.options.settings.set('showFps', !this.options.settings.values.showFps);
        else if (row.key === 'style') this.options.settings.set('style', nextStyle(this.options.settings.values.style));
        else if (isKeySetting(row.key)) this.binding = this.binding === row.key ? null : row.key;
      } });
    });
  }

  private under(): Target | null {
    const list = this.targets();
    const i = boxAt(list.map((t) => t.box), this.options.input.x, this.options.input.y);
    return i >= 0 ? list[i]! : null;
  }

  private onDown(e: PointerEvent): void {
    // A page over the menu (the plant room) has its own clicks.
    if (!this.shown || onOverlay(e)) return;
    e.stopPropagation();
    this.options.input.follow(e); // the click counts where it happened, even before any move

    if (e.button !== 0 || this.screen !== 'settings') return;
    const t = this.under();
    if (!t?.id.startsWith('set')) return;
    const i = Number(t.id.slice(3));
    if (i < SLIDERS) this.dragging = i;
  }

  private onUp(e: PointerEvent): void {
    if (!this.shown || onOverlay(e)) return;
    e.stopPropagation();
    this.options.input.follow(e);
    if (e.button !== 0) return;
    if (this.dragging >= 0) {
      this.dragging = -1;
      return;
    }
    // The what's-new card closes on any click.
    if (this.notes) {
      this.notes = null;
      return;
    }
    const { input } = this.options;
    if (this.isSide && this.screen === 'lineage' && this.lineageView.click(input.x, input.y)) return;
    const t = this.under();
    if (!t) return;
    // A greyed-out stage cannot be picked; it only shivers.
    this.flash.set(t.id, 1);
    t.click();
  }

  private onKey(e: KeyboardEvent): void {
    if (this.binding) {
      // The next key becomes the bind; Escape cancels (it stays free to open the menu anyway).
      if (!this.inSettings) {
        this.binding = null;
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      if (e.repeat || ['shift', 'control', 'alt', 'meta'].includes(e.key.toLowerCase())) return;
      const key = e.key.toLowerCase();
      const taken = KEY_SETTINGS.some((o) => o !== this.binding && this.options.settings.values[o] === key);
      if (key !== 'escape' && !taken) this.options.settings.set(this.binding, key);
      this.binding = null;
      return;
    }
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
    const clickable = (over !== null && !(over.id.startsWith('stage') && !this.options.stages?.[Number(over.id.slice(5))]?.open)) || (this.isSide && this.screen === 'lineage' && this.lineageView.overClickable(input.x, input.y));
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
    this.notesA = Math.max(0, Math.min(1, this.notesA + (this.notes ? dt : -dt) / 0.25));
    if (this.notesA > 0.001 && (this.notes || this.lastNotes)) this.drawNotes(ctx, w, h, k);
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
    const stages = this.options.stages ?? [];
    const settingsOpen = this.screen === 'settings';
    // Kept for this frame even once it ends, so the last frame is the dark one the stage fades from.
    const launch = this.launch;
    if (this.launch) {
      this.launch.t = Math.min(1, this.launch.t + dt / LAUNCH_SECONDS);
      if (this.launch.t >= 1) {
        const pick = stages[this.launch.i]?.pick;
        this.launch = null;
        if (pick) this.pending = pick;
      }
    }
    const hovered = this.hoveredId.startsWith('stage') ? Number(this.hoveredId.slice(5)) : -1;
    if (hovered >= 0) this.focus = hovered;
    const state: TitleState = {
      ctx, w, h, k, time: this.time, dt,
      mx: this.options.input.x, my: this.options.input.y, leanX: this.leanX, leanY: this.leanY,
      stages, hover: (id) => (settingsOpen ? 0 : this.hv(id)), flash: (id) => this.fl(id),
      hovered: settingsOpen ? -1 : hovered, focus: this.focus,
      version: this.options.version?.() ?? '', hasQuit: !!this.options.quit, hasPlant: !!this.options.plant,
      launch, quiet: settingsOpen,
    };
    ctx.save();
    this.design.draw(state);
    ctx.restore();
    // The launch: the picked stage's colour floods in, then black.
    if (launch) {
      const lt = smooth(launch.t);
      const c = STAGE_COLOURS[launch.i]?.deep ?? [0, 0, 0];
      ctx.fillStyle = `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${Math.min(1, lt * 1.4).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = `rgba(0, 0, 0, ${smooth(Math.max(0, (lt - 0.5) * 2)).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (settingsOpen) {
      ctx.fillStyle = `rgba(3, 5, 9, ${(0.9 * this.content).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalAlpha = smooth(this.content);
      this.drawSettings(ctx, w, h, k, settingsLayout(SETTING_ROWS.length, SLIDERS, w, h), 'white');
      ctx.globalAlpha = 1;
    }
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
    // Now playing (owner 2026-12-11): three little bars bouncing, and the song's name.
    const song = this.options.nowPlaying?.() ?? null;
    if (song) {
      const by = h - 62 * k;
      const bw = Math.max(2, 3 * k);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      for (let j = 0; j < 3; j++) {
        const bh = (4 + 8 * (0.5 + 0.5 * Math.sin(this.time * (5 + 2.3 * j) + j * 1.7))) * k;
        ctx.fillRect(lx + j * (bw + 2.5 * k), by - bh, bw, bh);
      }
      ctx.font = `300 ${Math.round(12 * k + 2)}px ${FONT}`;
      spacing(ctx, 1.5 * k);
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.fillText(song, lx + 3 * (bw + 2.5 * k) + 8 * k, by);
      spacing(ctx, 0);
    }
    const version = this.options.version?.() ?? '';
    ctx.font = `300 ${Math.round(11 * k + 2)}px ${FONT}`;
    spacing(ctx, 2 * k);
    ctx.fillStyle = `rgba(255, 255, 255, ${(0.25 + 0.65 * this.hv('version')).toFixed(3)})`;
    ctx.textBaseline = 'alphabetic';
    if (version) ctx.fillText(version, lx, h - 30 * k);
    spacing(ctx, 0);

    ctx.globalAlpha = e * smooth(this.content);
    if (this.screen === 'settings') this.drawSettings(ctx, w, h, k, settingsLayout(SETTING_ROWS.length, SLIDERS, w, h, lay.content.x, lay.content.w), 'white');
    if (this.screen === 'lineage') this.lineageView.draw(ctx, lay.content, k, input.x, input.y, dt);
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
      if (def.key === 'keysHeading') {
        // The keybinds section: a small heading over a thin rule.
        ctx.font = `300 ${Math.round(13 * k)}px ${FONT}`;
        ctx.textAlign = 'left';
        spacing(ctx, 6 * k);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
        ctx.fillText(def.label.toUpperCase(), row.x + 18 * k, cy + 8 * k);
        spacing(ctx, 0);
        ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
        ctx.fillRect(row.x + 18 * k, cy + 22 * k, row.w - 36 * k, Math.max(1, k));
        return;
      }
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
      if (def.key === 'style') {
        // Three choices in a row (owner 2026-12-08); the chosen one lit and underlined. A click moves on to the next.
        let x = valueX;
        for (const opt of STYLE_OPTIONS) {
          const on = v.style === opt;
          const name = STYLE_NAMES[opt].toUpperCase();
          spacing(ctx, 2 * k);
          ctx.fillStyle = `rgba(255, 255, 255, ${(on ? 0.95 : 0.3 + 0.2 * hv).toFixed(3)})`;
          ctx.fillText(name, x, cy);
          const tw = ctx.measureText(name).width;
          if (on) ctx.fillRect(x, cy + 11 * k, tw, Math.max(1, 1.2 * k));
          spacing(ctx, 0);
          x += tw + 22 * k;
        }
      } else if (isKeySetting(def.key)) {
        // A key cap; while it waits for a key it says so and breathes.
        const waiting = this.binding === def.key;
        const text = waiting ? 'PRESS A KEY OR MOUSE BUTTON' : keyName(v[def.key]).toUpperCase();
        spacing(ctx, 2 * k);
        const tw = ctx.measureText(text).width;
        const pad = 12 * k;
        const pulse = waiting ? 0.5 + 0.5 * Math.sin(this.time * 6) : 0;
        ctx.strokeStyle = `rgba(255, 255, 255, ${(0.25 + 0.3 * hv + 0.4 * pulse).toFixed(3)})`;
        ctx.lineWidth = Math.max(1, 1.2 * k);
        ctx.beginPath();
        ctx.roundRect(valueX, cy - 15 * k, tw + pad * 2, 30 * k, 6 * k);
        ctx.stroke();
        ctx.fillStyle = `rgba(255, 255, 255, ${(waiting ? 0.6 + 0.4 * pulse : 0.6 + 0.35 * hv).toFixed(3)})`;
        ctx.fillText(text, valueX + pad, cy);
        spacing(ctx, 0);
      } else if (def.key === 'fullscreen' || def.key === 'showFps') {
        const key = def.key;
        this.drawToggle(ctx, valueX, cy, k, v[key], hv, this.fl(id), look);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.5 + 0.4 * hv).toFixed(3)})`;
        ctx.fillText(formatSetting(key, v[key]), valueX + 76 * k, cy);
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

  // ----- What's new (entry 119) -----

  private lastNotes: VersionNotes | null = null;

  private openNotes(): void {
    this.notes = notesFor(this.options.version?.() ?? '');
    this.lastNotes = this.notes;
  }

  /**
   * A quiet card in the middle: the version, its title and what changed. Every line is wrapped to the card
   * (the title too), and if the card would not fit the screen its text is scaled down until it does.
   */
  private drawNotes(ctx: CanvasRenderingContext2D, w: number, h: number, k: number): void {
    const n = this.notes ?? this.lastNotes;
    if (!n) return;
    const a = smooth(this.notesA);
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = 'rgba(3, 5, 9, 0.6)';
    ctx.fillRect(0, 0, w, h);
    const cw = Math.min(w - 40 * k, 560 * k);
    const pad = 40 * k;
    const header = `WHAT'S NEW  ·  V${n.version}  ·  ${n.date}`;
    // Lay the card out at text scale t; shrink t until it fits the screen.
    const layout = (t: number) => {
      ctx.font = `300 ${Math.round((11 * k + 2) * t)}px ${FONT}`;
      spacing(ctx, 5 * k * t);
      const head = wrap(ctx, header, cw - pad * 2);
      ctx.font = `200 ${Math.round(28 * k * t)}px ${FONT}`;
      spacing(ctx, 6 * k * t);
      const title = wrap(ctx, n.title.toUpperCase(), cw - pad * 2);
      ctx.font = `300 ${Math.round((14 * k + 2) * t)}px ${FONT}`;
      spacing(ctx, 0.5 * k * t);
      const lines = n.notes.map((l) => wrap(ctx, l, cw - pad - 22 * k - pad));
      const headH = 18 * k * t;
      const titleH = 34 * k * t;
      const lineH = 22 * k * t;
      const ch = pad + head.length * headH + 14 * k * t + title.length * titleH + 18 * k * t + lines.reduce((sum, l) => sum + l.length * lineH + 10 * k * t, 0) + pad - 10 * k * t;
      return { head, title, lines, headH, titleH, lineH, ch };
    };
    let t = 1;
    let L = layout(t);
    while (L.ch > h - 30 * k && t > 0.5) {
      t *= 0.92;
      L = layout(t);
    }
    const x = w / 2 - cw / 2;
    const y = Math.max(15 * k, h / 2 - L.ch / 2) + (1 - a) * 12 * k;
    ctx.beginPath();
    ctx.roundRect(x, y, cw, L.ch, 18 * k);
    ctx.fillStyle = 'rgba(7, 14, 20, 0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = Math.max(1, k);
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    let ly = y + pad;
    ctx.font = `300 ${Math.round((11 * k + 2) * t)}px ${FONT}`;
    spacing(ctx, 5 * k * t);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
    for (const part of L.head) {
      ctx.fillText(part, x + pad, ly);
      ly += L.headH;
    }
    ly += 14 * k * t + L.titleH / 2 - L.headH / 2;
    ctx.font = `200 ${Math.round(28 * k * t)}px ${FONT}`;
    spacing(ctx, 6 * k * t);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    for (const part of L.title) {
      ctx.fillText(part, x + pad, ly);
      ly += L.titleH;
    }
    ly += 18 * k * t - L.titleH / 2 + L.lineH / 2;
    ctx.font = `300 ${Math.round((14 * k + 2) * t)}px ${FONT}`;
    spacing(ctx, 0.5 * k * t);
    for (const l of L.lines) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(x + pad + 6 * k, ly, (2.2 * k + 0.5) * t, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      for (const part of l) {
        ctx.fillText(part, x + pad + 22 * k, ly);
        ly += L.lineH;
      }
      ly += 10 * k * t;
    }
    ctx.restore();
  }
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
