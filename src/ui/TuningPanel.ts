import { DEFAULT_HANDLING, HANDLING_PARAM_META, type HandlingParams } from '../core/handling/HandlingModel.js';

/**
 * Developer tool (not part of the game's look): sliders for the handling parameters.
 * Values are saved in the browser so tuning survives a refresh. Toggle with H.
 */

const STORAGE_KEY = 'flow.handling.v1';

/** Load saved parameters, ignoring anything missing or out of range. */
export function loadSavedParams(): HandlingParams {
  const params: HandlingParams = { ...DEFAULT_HANDLING };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return params;
    const saved = JSON.parse(raw) as Partial<Record<keyof HandlingParams, unknown>>;
    for (const meta of HANDLING_PARAM_META) {
      const v = saved[meta.key];
      if (typeof v === 'number' && Number.isFinite(v) && v >= meta.min && v <= meta.max) params[meta.key] = v;
    }
  } catch {
    // Storage unavailable or corrupt: fall back to defaults.
  }
  return params;
}

function saveParams(params: HandlingParams): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(params));
  } catch {
    // Not critical.
  }
}

export interface TuningPanelOptions {
  /** The live parameter object the sliders edit. */
  params: HandlingParams;
  /** Lines of help text shown under the sliders. */
  help: string[];
  /** Optional stage-specific controls added at the top of the panel (e.g. camera options). */
  extra?: (container: HTMLElement) => void;
}

export class TuningPanel {
  private root: HTMLDivElement;
  private weightBar: HTMLDivElement;
  private helpEl: HTMLDivElement;
  private inputs = new Map<keyof HandlingParams, { input: HTMLInputElement; value: HTMLSpanElement }>();

  constructor(private options: TuningPanelOptions) {
    const style = document.createElement('style');
    style.textContent = `
      .flow-panel { position: fixed; top: 12px; right: 12px; width: 250px; padding: 12px 14px; box-sizing: border-box;
        background: rgba(8, 12, 22, 0.78); color: #d6efe9; border: 1px solid rgba(160, 230, 215, 0.25); border-radius: 8px;
        font: 12px/1.4 system-ui, sans-serif; z-index: 5; user-select: none; }
      .flow-panel h2 { margin: 0 0 8px; font-size: 12px; letter-spacing: 0.12em; text-transform: uppercase; opacity: 0.8; }
      .flow-panel label { display: flex; justify-content: space-between; margin-top: 8px; }
      .flow-panel input[type=range] { width: 100%; margin: 2px 0 0; }
      .flow-panel .row { display: flex; gap: 8px; margin-top: 12px; }
      .flow-panel button { flex: 1; padding: 5px 0; background: rgba(120, 220, 200, 0.12); color: inherit;
        border: 1px solid rgba(160, 230, 215, 0.35); border-radius: 5px; cursor: pointer; font: inherit; }
      .flow-panel button:hover { background: rgba(120, 220, 200, 0.25); }
      .flow-panel .help { margin-top: 10px; opacity: 0.65; font-size: 11px; }
      .flow-panel .note { min-height: 14px; margin-top: 4px; color: #9ff0d8; font-size: 11px; }
    `;
    document.head.appendChild(style);

    this.root = document.createElement('div');
    this.root.className = 'flow-panel';
    options.extra?.(this.root);
    const title = document.createElement('h2');
    title.textContent = 'Handling';
    if (options.extra) title.style.marginTop = '14px';
    this.root.appendChild(title);

    // Live readout of how heavy the handling is right now (0 = light/pinpoint, 1 = heavy).
    const weightRow = document.createElement('label');
    weightRow.title = 'How heavy the handling is right now: light for small slow movements, heavy for big or fast ones';
    const weightName = document.createElement('span');
    weightName.textContent = 'Weight now';
    weightRow.appendChild(weightName);
    const track = document.createElement('div');
    track.style.cssText = 'height:6px;margin:4px 0 2px;background:rgba(160,230,215,0.15);border-radius:3px;overflow:hidden;';
    this.weightBar = document.createElement('div');
    this.weightBar.style.cssText = 'height:100%;width:0;background:#7fe3cf;';
    track.appendChild(this.weightBar);
    this.root.append(weightRow, track);

    for (const meta of HANDLING_PARAM_META) {
      const label = document.createElement('label');
      label.title = meta.hint;
      const name = document.createElement('span');
      name.textContent = meta.label;
      const value = document.createElement('span');
      label.append(name, value);

      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(meta.min);
      input.max = String(meta.max);
      input.step = String(meta.step);
      input.title = meta.hint;
      input.addEventListener('input', () => {
        options.params[meta.key] = Number(input.value);
        value.textContent = input.value;
        saveParams(options.params);
      });
      // Let key presses (1/2/3, T, ...) reach the game instead of the slider.
      input.addEventListener('pointerup', () => input.blur());

      this.root.append(label, input);
      this.inputs.set(meta.key, { input, value });
    }

    const note = document.createElement('div');
    note.className = 'note';

    const row = document.createElement('div');
    row.className = 'row';
    const reset = document.createElement('button');
    reset.textContent = 'Reset';
    reset.addEventListener('click', () => {
      Object.assign(options.params, DEFAULT_HANDLING);
      saveParams(options.params);
      this.sync();
      note.textContent = 'Reset to defaults';
    });
    const copy = document.createElement('button');
    copy.textContent = 'Copy values';
    copy.addEventListener('click', () => {
      const text = JSON.stringify(options.params, null, 2);
      navigator.clipboard
        .writeText(text)
        .then(() => (note.textContent = 'Copied to clipboard'))
        .catch(() => (note.textContent = text.replace(/\s+/g, ' ')));
    });
    row.append(reset, copy);
    this.root.append(row, note);

    const help = document.createElement('div');
    help.className = 'help';
    help.innerHTML = options.help.map((line) => `<div>${line}</div>`).join('');
    this.root.appendChild(help);
    this.helpEl = help;

    document.body.appendChild(this.root);
    this.sync();
  }

  /** Point the panel at a new stage's handling parameters and help text (when the game moves on to another stage). */
  setStage(params: HandlingParams, help: string[]): void {
    this.options.params = params;
    this.helpEl.innerHTML = help.map((line) => `<div>${line}</div>`).join('');
    this.sync();
  }

  /** Show or hide it (no argument = the other way round); returns whether it is showing now. */
  toggle(show = this.root.style.display === 'none'): boolean {
    this.root.style.display = show ? 'block' : 'none';
    return show;
  }

  /** The lab's own panel is on the right, so there it opens on the left. */
  setSide(side: 'left' | 'right'): void {
    this.root.style.left = side === 'left' ? '12px' : 'auto';
    this.root.style.right = side === 'right' ? '12px' : 'auto';
  }

  /** Show the current handling weight (0 to 1). Cheap enough to call every frame. */
  setWeight(weight: number): void {
    this.weightBar.style.width = `${Math.round(Math.min(1, Math.max(0, weight)) * 100)}%`;
  }

  /** Refresh slider positions from the parameter object. */
  sync(): void {
    for (const [key, { input, value }] of this.inputs) {
      input.value = String(this.options.params[key]);
      value.textContent = String(this.options.params[key]);
    }
  }
}
