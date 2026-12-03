/**
 * The look panel (L): pick a preset, switch each post-processing effect on or off and set its
 * strength. Settings are saved in this browser. V switches between the new look and the old one.
 */
import {
  DEFAULT_PRESET,
  EFFECTS,
  EFFECT_LABELS,
  EFFECT_SLIDERS,
  PRESETS,
  PRESET_LABELS,
  allOn,
  effectiveParams,
  presetCopy,
  type LookParams,
  type LookToggles,
  type PresetName,
} from '../core/rendering/LookConfig.js';

const KEY = 'flow.look';

interface Saved {
  enabled: boolean;
  preset: PresetName;
  params: LookParams;
  on: LookToggles;
}

export class LookState {
  enabled = true;
  preset: PresetName = DEFAULT_PRESET;
  params: LookParams = presetCopy(DEFAULT_PRESET);
  on: LookToggles = allOn();

  constructor() {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw) {
        const s = JSON.parse(raw) as Partial<Saved>;
        if (typeof s.enabled === 'boolean') this.enabled = s.enabled;
        if (s.preset && s.preset in PRESETS) this.preset = s.preset;
        this.params = { ...presetCopy(this.preset), ...(s.params ?? {}) };
        this.on = { ...allOn(), ...(s.on ?? {}) };
      }
    } catch {
      // Storage blocked or unreadable: use the defaults.
    }
  }

  get effective(): LookParams {
    return effectiveParams(this.params, this.on);
  }

  usePreset(name: PresetName): void {
    this.preset = name;
    this.params = presetCopy(name);
    this.save();
  }

  save(): void {
    try {
      window.localStorage.setItem(KEY, JSON.stringify({ enabled: this.enabled, preset: this.preset, params: this.params, on: this.on }));
    } catch {
      // ignore
    }
  }
}

export class LookPanel {
  private el: HTMLDivElement;
  private visible = false;

  constructor(
    private state: LookState,
    private onChange: () => void,
  ) {
    this.el = document.createElement('div');
    this.el.style.cssText =
      'position:fixed;top:12px;right:12px;z-index:30;width:250px;padding:10px 12px;display:none;' +
      'font:12px system-ui,sans-serif;color:#d8ecf0;background:rgba(8,14,24,0.86);' +
      'border:1px solid rgba(160,220,230,0.3);border-radius:8px;';
    for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click', 'wheel'] as const) {
      this.el.addEventListener(type, (e) => e.stopPropagation());
    }
    document.body.appendChild(this.el);
    this.build();
  }

  toggle(): void {
    this.visible = !this.visible;
    this.el.style.display = this.visible ? 'block' : 'none';
    if (this.visible) this.build();
  }

  /** Rebuild the panel from the state (after V or a preset change). */
  build(): void {
    const s = this.state;
    this.el.innerHTML = '';
    const title = document.createElement('div');
    title.innerHTML = `<b>LOOK</b> (L) · <b>V</b> ${s.enabled ? 'new look on' : 'old look'}<br><span style="opacity:.6">Visual spike: ORIGIN only. Saved in this browser.</span>`;
    title.style.marginBottom = '8px';
    this.el.appendChild(title);

    const presets = document.createElement('div');
    presets.style.cssText = 'display:flex;gap:4px;margin-bottom:8px;flex-wrap:wrap;';
    for (const name of Object.keys(PRESETS) as PresetName[]) {
      const b = document.createElement('button');
      b.textContent = PRESET_LABELS[name];
      b.style.cssText = `flex:1;padding:4px;font:11px system-ui;cursor:pointer;border-radius:4px;border:1px solid rgba(160,220,230,0.35);color:#e8f4f6;background:${name === s.preset ? 'rgba(80,160,180,0.5)' : 'rgba(20,30,44,0.8)'};`;
      b.addEventListener('click', () => {
        s.usePreset(name);
        this.build();
        this.onChange();
      });
      presets.appendChild(b);
    }
    this.el.appendChild(presets);

    for (const fx of EFFECTS) {
      const row = document.createElement('div');
      row.style.cssText = 'display:grid;grid-template-columns:18px 1fr;align-items:center;margin:3px 0;';
      const box = document.createElement('input');
      box.type = 'checkbox';
      box.checked = s.on[fx];
      box.addEventListener('change', () => {
        s.on[fx] = box.checked;
        s.save();
        this.onChange();
      });
      const right = document.createElement('div');
      const meta = EFFECT_SLIDERS[fx];
      const label = document.createElement('div');
      const value = (): string => Number(s.params[meta.key]).toFixed(meta.step < 0.01 ? 3 : 2);
      label.textContent = `${EFFECT_LABELS[fx]}  ${value()}`;
      const slider = document.createElement('input');
      slider.type = 'range';
      slider.min = String(meta.min);
      slider.max = String(meta.max);
      slider.step = String(meta.step);
      slider.value = String(s.params[meta.key]);
      slider.style.width = '100%';
      slider.addEventListener('input', () => {
        (s.params as unknown as Record<string, number>)[meta.key] = Number(slider.value);
        label.textContent = `${EFFECT_LABELS[fx]}  ${value()}`;
        s.save();
        this.onChange();
      });
      right.append(label, slider);
      row.append(box, right);
      this.el.appendChild(row);
    }

    const copy = document.createElement('button');
    copy.textContent = 'Copy values';
    copy.style.cssText = 'margin-top:8px;width:100%;padding:4px;font:11px system-ui;cursor:pointer;border-radius:4px;border:1px solid rgba(160,220,230,0.35);color:#e8f4f6;background:rgba(20,30,44,0.8);';
    copy.addEventListener('click', () => {
      const json = JSON.stringify({ preset: s.preset, params: s.params, on: s.on });
      navigator.clipboard?.writeText(json).then(
        () => (copy.textContent = 'Copied'),
        () => (copy.textContent = 'Copy failed'),
      );
    });
    this.el.appendChild(copy);
  }
}
