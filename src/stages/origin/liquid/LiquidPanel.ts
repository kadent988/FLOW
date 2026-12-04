/**
 * The liquid settings panel (visual upgrade build step 5; key L in ORIGIN and the lab). Live sliders
 * for the main numbers of the liquid look, saved in this browser (ORIGIN loads them on start), with
 * Copy (to paste into LiquidConfig.ts) and Reset. A developer tool. The slider list is a proposal.
 *
 * Planned for the cell designer (?stage=cells), but the designer draws the old 2D painted cells, not
 * the GPU liquid, so the panel lives where the liquid can be seen.
 */
import { DEFAULT_LIQUID, type LiquidSettings } from './LiquidConfig.js';

const KEY = 'flow.liquid';

type Key = keyof LiquidSettings;
/** [setting, label, min, max, step], grouped. */
const GROUPS: [string, [Key, string, number, number, number][]][] = [
  ['Shape', [
    ['shape', 'design wobble kept', 0, 1.2, 0.05],
    ['soft', 'field softness', 0.05, 0.5, 0.01],
    ['core', 'solid core size', 0.2, 0.8, 0.02],
    ['drop', 'drop shape at speed', 0, 0.6, 0.02],
  ]],
  ['Slosh', [
    ['inertia', 'inertia (stop surge)', 0, 0.2, 0.005],
    ['sloshMax', 'furthest throw', 0.1, 0.7, 0.02],
    ['sloshHz', 'sway speed (Hz)', 0.5, 4, 0.1],
    ['sloshDamp', 'sway damping', 0.05, 0.9, 0.01],
    ['slosh', 'rim waves', 0, 0.25, 0.01],
  ]],
  ['Soft-body rim', [
    ['ringStiff', 'pull to rest shape', 5, 80, 1],
    ['ringTension', 'neighbour pull (waves)', 40, 600, 10],
    ['ringDamp', 'damping', 0.5, 15, 0.5],
    ['ringKick', 'thrown by speed changes', 0, 0.15, 0.005],
    ['wander', 'rest shape wander', 0, 0.4, 0.01],
    ['wanderRate', 'wander speed', 0, 1.5, 0.05],
    ['ringFloor', 'deepest dent', 0.4, 0.9, 0.01],
  ]],
  ['Bridges and reorganize', [
    ['joinGap', 'join gap', 0, 1, 0.02],
    ['snapGap', 'snap gap', 0.3, 2.5, 0.05],
    ['neck', 'neck thickness', 0.1, 0.8, 0.02],
    ['meltSoft', 'melt softness', 0.2, 1, 0.02],
    ['pour', 'pour stretch', 0, 1.5, 0.05],
    ['pourPush', 'pour push', 0, 4, 0.1],
    ['churn', 'churn', 0, 0.5, 0.01],
  ]],
  ['Paint', [
    ['skinBlend', 'skin blend', 0, 1, 0.1],
    ['drifters', 'drifting particles', 0, 6, 1],
    ['edge', 'edge softness (px)', 0.3, 4, 0.1],
    ['rag', 'ragged edge', 0, 0.8, 0.02],
    ['shade', 'shade round cells', 0, 1.2, 0.05],
    ['volume', 'light and shade on the body', 0, 1.5, 0.05],
    ['rimLight', 'light on the edge', 0, 2, 0.05],
    ['brush', 'brush marks', 0, 0.5, 0.01],
    ['grain', 'grain', 0, 0.2, 0.01],
    ['murk', 'toxic murk', 0, 1, 0.05],
  ]],
];

/** Saved values on top of the defaults (unknown or bad entries ignored). */
export function loadLiquidSettings(): Partial<LiquidSettings> {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, unknown>;
    const out: Partial<LiquidSettings> = {};
    for (const k of Object.keys(DEFAULT_LIQUID) as Key[]) if (typeof raw[k] === 'number' && Number.isFinite(raw[k])) out[k] = raw[k] as number;
    return out;
  } catch {
    return {};
  }
}

export class LiquidPanel {
  private el: HTMLDivElement | null = null;

  constructor(private settings: LiquidSettings) {}

  get open(): boolean {
    return this.el !== null;
  }

  toggle(): void {
    if (this.el) this.close();
    else this.show();
  }

  close(): void {
    this.el?.remove();
    this.el = null;
  }

  private save(): void {
    const changed: Partial<LiquidSettings> = {};
    for (const k of Object.keys(DEFAULT_LIQUID) as Key[]) if (this.settings[k] !== DEFAULT_LIQUID[k]) changed[k] = this.settings[k];
    try {
      localStorage.setItem(KEY, JSON.stringify(changed));
    } catch {
      // Storage full or blocked: the values still apply for this session.
    }
  }

  private show(): void {
    const el = document.createElement('div');
    el.style.cssText =
      'position:fixed;left:10px;top:10px;bottom:10px;width:270px;z-index:31;overflow-y:auto;padding:10px;' +
      'font:12px/1.3 system-ui,sans-serif;color:#dff4ef;background:rgba(8,16,22,0.88);border:1px solid rgba(160,230,215,0.3);border-radius:8px;';
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'wheel'] as const) el.addEventListener(type, (e) => e.stopPropagation());
    const head = document.createElement('div');
    head.innerHTML = '<b>Liquid (L)</b> <span style="opacity:.7">live; saved in this browser</span>';
    el.append(head);
    const rows: (() => void)[] = [];
    for (const [title, items] of GROUPS) {
      const h = document.createElement('div');
      h.textContent = title;
      h.style.cssText = 'margin:10px 0 4px;font-weight:600;color:#9fe3d4;';
      el.append(h);
      for (const [key, label, min, max, step] of items) {
        const row = document.createElement('label');
        row.style.cssText = 'display:block;margin:3px 0;';
        const text = document.createElement('div');
        const input = document.createElement('input');
        input.type = 'range';
        input.min = String(min);
        input.max = String(max);
        input.step = String(step);
        input.style.cssText = 'width:100%;';
        const sync = (): void => {
          input.value = String(this.settings[key]);
          const changed = this.settings[key] !== DEFAULT_LIQUID[key];
          text.innerHTML = `${label}: <b>${this.settings[key]}</b>${changed ? ` <span style="opacity:.6">(default ${DEFAULT_LIQUID[key]})</span>` : ''}`;
        };
        input.addEventListener('input', () => {
          this.settings[key] = Number(input.value);
          sync();
          this.save();
        });
        sync();
        rows.push(sync);
        row.append(text, input);
        el.append(row);
      }
    }
    const buttons = document.createElement('div');
    buttons.style.cssText = 'margin-top:10px;display:flex;gap:6px;';
    const button = (label: string, act: () => void): void => {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.cssText = 'flex:1;padding:5px;background:#16323a;color:#dff4ef;border:1px solid rgba(160,230,215,0.35);border-radius:5px;cursor:pointer;';
      b.addEventListener('click', act);
      buttons.append(b);
    };
    button('Copy values', () => {
      const lines = (Object.keys(DEFAULT_LIQUID) as Key[]).map((k) => `  ${k}: ${this.settings[k]},`).join('\n');
      void navigator.clipboard?.writeText(lines);
    });
    button('Reset', () => {
      Object.assign(this.settings, DEFAULT_LIQUID);
      try {
        localStorage.removeItem(KEY);
      } catch {
        // ignore
      }
      rows.forEach((r) => r());
    });
    el.append(buttons);
    document.body.append(el);
    this.el = el;
  }
}
