/**
 * The title and pause menu (owner 2026-12-04, log entry 105): drawn on the canvas, no gameplay behind it
 * and no page buttons or text boxes. The cursor is a little white dot, exactly where the mouse is (owner, entry 113): an item wakes
 * under it and is chosen with a click. The settings screen is drawn the same way. Look and layout are proposals.
 */
import type { MouseInput } from '../core/input/MouseInput.js';
import { MenuBackdrop } from './MenuBackdrop.js';
import { alongTrack, boxAt, mainLayout, pauseLayout, settingsLayout, unitsPer, type Box } from './MenuLayout.js';
import { formatSetting, settingAt, settingPosition, type NumberSettingKey, type SettingKey, type SettingsStore } from './Settings.js';

export interface MenuItem {
  label: string;
  pick: () => void;
  /** Shown only while this is true (checked when the menu opens and after each choice). */
  when?: () => boolean;
}

export interface MenuOptions {
  input: MouseInput;
  settings: SettingsStore;
  /** The main list, top to bottom. Use `menu.openSettings()` for a Settings item. */
  items: readonly MenuItem[];
  subtitle?: string;
  footer?: string;
  /** The game's version, small in the corner. */
  version?: () => string;
  /** True while the game is paused under the menu (owner, entry 107): the menu is then a small pop-up
   * over the frozen, dimmed game instead of the full title screen. */
  popup?: () => boolean;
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

/** The mouse cursor itself, drawn by the system, so it never trails behind the hand. */
const dot = (r: number, glow: number): string => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><circle cx="16" cy="16" r="${r + 4}" fill="#bff5ee" opacity="${glow}"/><circle cx="16" cy="16" r="${r}" fill="#fff"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 16 16, default`;
};
const DOT = dot(5, 0.2);
const DOT_OVER = dot(6.5, 0.35);

/** Eases `v` toward `to` at `rate` per second. */
const ease = (v: number, to: number, rate: number, dt: number): number => v + (to - v) * (1 - Math.exp(-rate * dt));

export class Menu {
  private shown = false;
  private screen: 'main' | 'settings' = 'main';
  private readonly backdrop = new MenuBackdrop();
  private canvas: HTMLCanvasElement | null = null;
  /** The pointer, softened, for the backdrop's lean. */
  private leanX = 0;
  private leanY = 0;
  private visible: MenuItem[] = [];
  /** Per row: how awake it is (0..1), and a flash when chosen. */
  private hover: number[] = [];
  private flash: number[] = [];
  private appear = 1;
  private from: HTMLCanvasElement | null = null;
  /** The content fades in after switching screens. */
  private content = 1;
  private pending: (() => void) | null = null;
  private dragging = -1;
  private time = 0;
  private lastSize = { w: 1, h: 1 };
  private hovered = -1;
  /** The paused game under the pop-up. */
  private paused: HTMLCanvasElement | null = null;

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

  /** Open on the main list. `from`: the picture on screen now, which dissolves into the menu. */
  show(from: HTMLCanvasElement | null = null): void {
    if (!this.shown) {
      this.shown = true;
      this.appear = from ? 0 : 1;
      this.from = from;
    }
    if (this.isPopup) {
      // The pop-up sits over the frozen game: no dissolve into a title screen.
      if (from) this.paused = from;
      this.appear = 0;
      this.from = null;
    } else this.paused = null;
    this.setScreen('main');
  }

  hide(): void {
    this.shown = false;
    if (this.canvas) this.canvas.style.cursor = '';
    this.paused = null;
    this.dragging = -1;
    this.from = null;
  }

  openSettings(): void {
    this.setScreen('settings');
  }

  /** Escape: from the settings back to the list. Returns false when there was nothing to go back from. */
  back(): boolean {
    if (!this.inSettings) return false;
    this.setScreen('main');
    return true;
  }

  private setScreen(s: 'main' | 'settings'): void {
    if (s !== this.screen) this.content = 0;
    this.screen = s;
    this.dragging = -1;
    this.visible = this.options.items.filter((i) => !i.when || i.when());
    const n = s === 'main' ? this.visible.length : SETTING_ROWS.length;
    this.hover = new Array<number>(n).fill(0);
    this.flash = new Array<number>(n).fill(0);
  }

  private get isPopup(): boolean {
    return this.options.popup?.() ?? false;
  }

  private rows(): Box[] {
    const { w, h } = this.lastSize;
    if (this.screen === 'main' && this.isPopup) return pauseLayout(this.visible.length, w, h).rows;
    return this.screen === 'main' ? mainLayout(this.visible.length, w, h).rows : settingsLayout(SETTING_ROWS.length, SLIDERS, w, h).rows;
  }

  /** The row under the mouse now. */
  private under(): number {
    return boxAt(this.rows(), this.options.input.x, this.options.input.y);
  }

  private onDown(e: PointerEvent): void {
    if (!this.shown) return;
    e.stopPropagation();
    if (e.button !== 0 || this.screen !== 'settings') return;
    const i = this.under();
    if (i >= 0 && i < SLIDERS) this.dragging = i;
  }

  private onUp(e: PointerEvent): void {
    if (!this.shown) return;
    e.stopPropagation();
    if (e.button !== 0) return;
    if (this.dragging >= 0) {
      this.dragging = -1;
      return;
    }
    const i = this.under();
    if (i < 0) return;
    this.flash[i] = 1;
    if (this.screen === 'main') {
      const item = this.visible[i];
      // Chosen on the next frame, so the click that chose it never reaches a stage made by it.
      if (item) this.pending = item.pick;
    } else {
      const row = SETTING_ROWS[i]!;
      if (row.key === 'back') this.pending = () => this.setScreen('main');
      else if (row.key === 'fullscreen') {
        const { settings } = this.options;
        settings.set('fullscreen', !settings.values.fullscreen);
      }
    }
  }

  private onKey(e: KeyboardEvent): void {
    if (!this.inSettings || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    const row = SETTING_ROWS[this.hovered];
    if (!row || this.hovered >= SLIDERS) return;
    const key = row.key as NumberSettingKey;
    const { settings } = this.options;
    const step = e.key === 'ArrowLeft' ? -1 : 1;
    settings.set(key, settingAt(key, settingPosition(key, settings.values[key]) + step * 0.05));
  }

  /** One frame: the backdrop and the screen. */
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
    this.hovered = this.dragging >= 0 ? this.dragging : this.under();
    this.leanX = ease(this.leanX, (input.x / w) * 2 - 1, 5, dt);
    this.leanY = ease(this.leanY, (input.y / h) * 2 - 1, 5, dt);
    this.canvas = ctx.canvas;
    this.canvas.style.cursor = this.hovered >= 0 ? DOT_OVER : DOT;
    for (let i = 0; i < this.hover.length; i++) {
      this.hover[i] = ease(this.hover[i]!, i === this.hovered ? 1 : 0, 10, dt);
      this.flash[i] = Math.max(0, this.flash[i]! - dt * 2.2);
    }
    if (this.dragging >= 0) {
      const lay = settingsLayout(SETTING_ROWS.length, SLIDERS, w, h);
      const key = SETTING_ROWS[this.dragging]!.key as NumberSettingKey;
      settings.set(key, settingAt(key, alongTrack(lay.tracks[this.dragging]!, input.x)));
    }

    ctx.save();
    const popup = this.isPopup && this.paused !== null;
    if (popup) this.drawPaused(ctx, w, h);
    else this.backdrop.draw(ctx, w, h, dt, k, { x: this.leanX, y: this.leanY });
    // Behind the settings, a soft dark veil keeps the rows easy to read over the liquid.
    if (this.screen === 'settings') {
      const veil = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.55);
      veil.addColorStop(0, `rgba(2, 6, 16, ${(0.5 * this.content).toFixed(3)})`);
      veil.addColorStop(1, 'rgba(2, 6, 16, 0)');
      ctx.fillStyle = veil;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.globalAlpha = this.content * this.content * (3 - 2 * this.content);
    if (this.screen === 'main' && popup) this.drawPause(ctx, w, h, k);
    else if (this.screen === 'main') this.drawMain(ctx, w, h, k);
    else this.drawSettings(ctx, w, h, k);
    ctx.globalAlpha = 1;
    const version = this.options.version?.() ?? '';
    if (version && !popup) {
      ctx.font = `300 ${Math.round(12 * k + 3)}px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(190, 235, 232, 0.32)';
      ctx.fillText(version, w - 28 * k, h - 28 * k);
    }
    if (this.options.footer) {
      ctx.font = `300 ${Math.round(12 * k + 3)}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      ctx.fillStyle = 'rgba(190, 235, 232, 0.32)';
      spacing(ctx, 2 * k);
      ctx.fillText(this.options.footer, w / 2, h - 28 * k);
      spacing(ctx, 0);
    }
    ctx.restore();

    // Dissolve from the picture that was on screen when the menu opened.
    if (this.from && this.appear < 1) {
      const a = 1 - this.appear;
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = a * a * (3 - 2 * a);
      ctx.drawImage(this.from, 0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.restore();
    } else this.from = null;
  }

  /** The frozen game, softly blurred and dimmed, under the pop-up. */
  private drawPaused(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const img = this.paused!;
    const e = this.appear * this.appear * (3 - 2 * this.appear);
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = `blur(${(6 * e).toFixed(1)}px)`;
    ctx.drawImage(img, 0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.filter = 'none';
    ctx.restore();
    ctx.fillStyle = `rgba(2, 6, 14, ${(0.5 * e).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  /** The pause pop-up: a small liquid-glass panel with the items. */
  private drawPause(ctx: CanvasRenderingContext2D, w: number, h: number, k: number): void {
    const lay = pauseLayout(this.visible.length, w, h);
    const p = lay.panel;
    const e = this.appear * this.appear * (3 - 2 * this.appear);
    const t = this.time;
    ctx.save();
    ctx.globalAlpha *= e;
    // The panel grows in from a little smaller, and its edge breathes like a membrane.
    const grow = 0.92 + 0.08 * e;
    ctx.translate(w / 2, h / 2);
    ctx.scale(grow, grow);
    ctx.translate(-w / 2, -h / 2);
    const N = 72;
    ctx.beginPath();
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const sx = Math.cos(a);
      const sy = Math.sin(a);
      const wob = 1 + 0.008 * Math.sin(t * 1.7 + a * 3) + 0.006 * Math.sin(t * 2.3 - a * 5);
      // A rounded box as a superellipse, so the edge can wobble.
      const x = w / 2 + Math.sign(sx) * Math.pow(Math.abs(sx), 0.2) * (p.w / 2) * wob;
      const y = h / 2 + Math.sign(sy) * Math.pow(Math.abs(sy), 0.25) * (p.h / 2) * wob;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.shadowColor = 'rgba(70, 225, 215, 0.35)';
    ctx.shadowBlur = 40 * k;
    const fill = ctx.createLinearGradient(0, p.y, 0, p.y + p.h);
    fill.addColorStop(0, 'rgba(14, 40, 52, 0.82)');
    fill.addColorStop(1, 'rgba(5, 16, 28, 0.88)');
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, 1.4 * k);
    ctx.strokeStyle = 'rgba(150, 240, 230, 0.45)';
    ctx.stroke();
    // Heading.
    ctx.font = `200 ${Math.round(34 * k)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(230, 252, 248, 0.92)';
    spacing(ctx, 10 * k);
    ctx.fillText('PAUSED', lay.titleX + 5 * k, lay.titleY);
    spacing(ctx, 0);
    ctx.restore();
    for (let i = 0; i < this.visible.length; i++) {
      const row = lay.rows[i]!;
      this.drawWord(ctx, this.visible[i]!.label, row.x + row.w / 2, row.y + row.h / 2, k, this.hover[i]!, this.flash[i]!, i);
    }
  }

  private drawMain(ctx: CanvasRenderingContext2D, w: number, h: number, k: number): void {
    const lay = mainLayout(this.visible.length, w, h);
    const t = this.time;
    // The title (owner, entry 108): big, simple, thick letters that breathe together.
    const size = 190 * k;
    ctx.font = `900 ${Math.round(size)}px "Segoe UI Black", "Arial Black", "Segoe UI", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    const y = lay.titleY + Math.sin(t * 0.9) * 4 * k;
    ctx.save();
    spacing(ctx, 14 * k);
    ctx.shadowColor = 'rgba(70, 225, 215, 0.55)';
    ctx.shadowBlur = 50 * k;
    ctx.fillStyle = `rgba(235, 253, 250, ${(0.92 + 0.08 * Math.sin(t * 0.7)).toFixed(3)})`;
    ctx.fillText('FLOW', lay.titleX + 7 * k, y);
    spacing(ctx, 0);
    ctx.restore();
    if (this.options.subtitle) {
      ctx.font = `300 ${Math.round(14 * k + 2)}px ${FONT}`;
      ctx.fillStyle = 'rgba(190, 235, 232, 0.5)';
      spacing(ctx, 5 * k);
      ctx.fillText(this.options.subtitle, lay.titleX, lay.titleY + 82 * k);
      spacing(ctx, 0);
    }

    for (let i = 0; i < this.visible.length; i++) {
      const row = lay.rows[i]!;
      this.drawWord(ctx, this.visible[i]!.label, row.x + row.w / 2, row.y + row.h / 2, k, this.hover[i]!, this.flash[i]!, i);
    }
  }

  /** One choice: a word that opens up under the cursor, held in a liquid membrane with two electrons. */
  private drawWord(ctx: CanvasRenderingContext2D, label: string, cx: number, cy: number, k: number, hv: number, fl: number, seed: number): void {
    const t = this.time;
    const size = 22 * k;
    ctx.font = `300 ${Math.round(size)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    spacing(ctx, size * (0.16 + 0.12 * hv));
    const tw = ctx.measureText(label.toUpperCase()).width;
    if (hv > 0.01) {
      const mw = tw / 2 + 34 * k;
      const mh = 22 * k;
      // Soft light behind.
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(mw / mh, 1);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, mh * 1.8);
      g.addColorStop(0, `rgba(60, 215, 205, ${(0.2 * hv + 0.25 * fl).toFixed(3)})`);
      g.addColorStop(1, 'rgba(60, 215, 205, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, mh * 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // The membrane: a wobbling capsule that grows in from the middle.
      const grow = hv * hv * (3 - 2 * hv);
      const N = 40;
      ctx.beginPath();
      for (let j = 0; j <= N; j++) {
        const a = (j / N) * Math.PI * 2;
        const wob = 1 + 0.06 * Math.sin(t * 2.2 + a * 4 + seed) + 0.04 * Math.sin(t * 3.1 - a * 6);
        const sx = Math.cos(a);
        const sy = Math.sin(a);
        // A superellipse: a flattened capsule, not an oval.
        const x = cx + Math.sign(sx) * Math.pow(Math.abs(sx), 0.45) * mw * grow * wob;
        const y = cy + Math.sign(sy) * Math.pow(Math.abs(sy), 0.8) * mh * (0.4 + 0.6 * grow) * wob;
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = `rgba(40, 170, 165, ${(0.1 * hv).toFixed(3)})`;
      ctx.fill();
      ctx.lineWidth = Math.max(1, 1.3 * k);
      ctx.strokeStyle = `rgba(160, 245, 235, ${(0.45 * hv + 0.4 * fl).toFixed(3)})`;
      ctx.stroke();
      // Two electrons around it (like a group ready to reorganize).
      for (let e = 0; e < 2; e++) {
        const a = t * 2.4 + e * Math.PI;
        const ex = cx + Math.cos(a) * (mw * grow + 6 * k);
        const ey = cy + Math.sin(a) * (mh + 6 * k);
        ctx.fillStyle = `rgba(220, 255, 250, ${(0.85 * hv).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(ex, ey, 2.2 * k + 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.save();
    ctx.shadowColor = 'rgba(70, 225, 215, 0.8)';
    ctx.shadowBlur = 14 * k * hv;
    ctx.fillStyle = `rgba(${Math.round(200 + 55 * hv)}, ${Math.round(240 + 15 * hv)}, ${Math.round(236 + 19 * hv)}, ${(0.55 + 0.45 * hv).toFixed(3)})`;
    ctx.fillText(label.toUpperCase(), cx, cy + 1);
    ctx.restore();
    spacing(ctx, 0);
  }

  private drawSettings(ctx: CanvasRenderingContext2D, w: number, h: number, k: number): void {
    const lay = settingsLayout(SETTING_ROWS.length, SLIDERS, w, h);
    const { settings } = this.options;
    const v = settings.values;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = `200 ${Math.round(44 * k)}px ${FONT}`;
    spacing(ctx, 18 * k);
    ctx.save();
    ctx.shadowColor = 'rgba(70, 225, 215, 0.6)';
    ctx.shadowBlur = 22 * k;
    ctx.fillStyle = 'rgba(230, 252, 248, 0.92)';
    ctx.fillText('SETTINGS', w / 2, lay.headingY);
    ctx.restore();
    spacing(ctx, 0);

    for (let i = 0; i < SETTING_ROWS.length; i++) {
      const row = lay.rows[i]!;
      const def = SETTING_ROWS[i]!;
      const hv = this.hover[i]!;
      const cy = row.y + row.h / 2;
      if (def.key === 'back') {
        this.drawWord(ctx, def.label, w / 2, cy + 14 * k, k, hv, this.flash[i]!, i);
        continue;
      }
      // A faint band of light under the row the cursor is on.
      if (hv > 0.01) {
        const g = ctx.createLinearGradient(row.x, 0, row.x + row.w, 0);
        g.addColorStop(0, 'rgba(60, 215, 205, 0)');
        g.addColorStop(0.5, `rgba(60, 215, 205, ${(0.08 * hv).toFixed(3)})`);
        g.addColorStop(1, 'rgba(60, 215, 205, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(row.x, row.y + row.h * 0.12, row.w, row.h * 0.76);
      }
      ctx.font = `300 ${Math.round(19 * k)}px ${FONT}`;
      ctx.textAlign = 'left';
      spacing(ctx, (3 + 2 * hv) * k);
      ctx.fillStyle = `rgba(215, 248, 244, ${(0.6 + 0.4 * hv).toFixed(3)})`;
      ctx.fillText(def.label.toUpperCase(), row.x + 18 * k, cy);
      spacing(ctx, 0);
      const track = lay.tracks[i];
      const valueX = lay.tracks[0]?.x ?? row.x;
      if (def.key === 'fullscreen') {
        this.drawToggle(ctx, valueX, cy, k, v.fullscreen, hv, this.flash[i]!);
        ctx.textAlign = 'left';
        ctx.font = `300 ${Math.round(16 * k)}px ${FONT}`;
        ctx.fillStyle = `rgba(215, 248, 244, ${(0.55 + 0.4 * hv).toFixed(3)})`;
        ctx.fillText(formatSetting('fullscreen', v.fullscreen), valueX + 76 * k, cy);
      } else if (track) {
        const key = def.key as NumberSettingKey;
        this.drawSlider(ctx, track, k, settingPosition(key, v[key]), hv, this.dragging === i);
        ctx.textAlign = 'left';
        ctx.font = `300 ${Math.round(16 * k)}px ${FONT}`;
        ctx.fillStyle = `rgba(215, 248, 244, ${(0.55 + 0.4 * hv).toFixed(3)})`;
        ctx.fillText(formatSetting(key, v[key]), track.x + track.w + 22 * k, cy);
      }
    }
  }

  /** A thin line of light with a liquid bead at the value. */
  private drawSlider(ctx: CanvasRenderingContext2D, track: Box, k: number, pos: number, hv: number, held: boolean): void {
    const y = track.y;
    const x = track.x + track.w * pos;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, 2 * k);
    ctx.strokeStyle = 'rgba(200, 240, 240, 0.16)';
    ctx.beginPath();
    ctx.moveTo(track.x, y);
    ctx.lineTo(track.x + track.w, y);
    ctx.stroke();
    const g = ctx.createLinearGradient(track.x, 0, track.x + track.w, 0);
    g.addColorStop(0, 'rgba(50, 120, 190, 0.7)');
    g.addColorStop(1, 'rgba(90, 240, 220, 0.95)');
    ctx.strokeStyle = g;
    ctx.lineWidth = Math.max(1.5, (2.5 + 1.5 * hv) * k);
    ctx.beginPath();
    ctx.moveTo(track.x, y);
    ctx.lineTo(x, y);
    ctx.stroke();
    // The bead: a small cell that wobbles more while held.
    const r = (6 + 3 * hv + (held ? 2 : 0)) * k;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 3);
    glow.addColorStop(0, `rgba(90, 235, 220, ${(0.25 + 0.3 * hv).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(90, 235, 220, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - r * 3, y - r * 3, r * 6, r * 6);
    const wob = held ? 0.12 : 0.05;
    ctx.beginPath();
    for (let j = 0; j <= 20; j++) {
      const a = (j / 20) * Math.PI * 2;
      const rr = r * (1 + wob * Math.sin(this.time * 5 + a * 3));
      if (j === 0) ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
      else ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(200, 255, 248, 0.85)';
    ctx.fill();
    ctx.restore();
  }

  /** A pill with a knob that slides across, lit when on. */
  private drawToggle(ctx: CanvasRenderingContext2D, x: number, cy: number, k: number, on: boolean, hv: number, fl: number): void {
    const w = 56 * k;
    const h = 26 * k;
    const r = h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + r, cy - r);
    ctx.lineTo(x + w - r, cy - r);
    ctx.arc(x + w - r, cy, r, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x + r, cy + r);
    ctx.arc(x + r, cy, r, Math.PI / 2, (Math.PI * 3) / 2);
    ctx.closePath();
    ctx.fillStyle = on ? `rgba(50, 190, 180, ${(0.35 + 0.15 * hv).toFixed(3)})` : 'rgba(200, 240, 240, 0.06)';
    ctx.fill();
    ctx.lineWidth = Math.max(1, 1.3 * k);
    ctx.strokeStyle = `rgba(160, 245, 235, ${(0.35 + 0.4 * hv + 0.3 * fl).toFixed(3)})`;
    ctx.stroke();
    const kx = on ? x + w - r : x + r;
    ctx.fillStyle = on ? 'rgba(225, 255, 250, 0.95)' : 'rgba(200, 235, 235, 0.5)';
    ctx.beginPath();
    ctx.arc(kx, cy, r * 0.68, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/** Canvas letter spacing (Chromium); harmless where it is missing. */
function spacing(ctx: CanvasRenderingContext2D, px: number): void {
  (ctx as unknown as { letterSpacing: string }).letterSpacing = `${px.toFixed(1)}px`;
}
