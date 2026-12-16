/**
 * BREATHE dev panel (lab only: opened by the lab's "BREATHE dev" jump, `?dev` in the address). A pause button and
 * sliders that feed shader uniforms live, so the look can be tuned without rebuilding. Values are not saved: copy
 * the ones you like into the code (the panel's "Copy values" button puts them on the clipboard).
 */

import { isKey, SettingsStore } from '../../ui/Settings.js';

/** Live values read by the ground and water shaders (shared `{ value }` objects, as three.js uniforms want). */
export const DEV = {
  /** Ground texture strength (0 none, 1 full). */
  uTex: { value: 0.315 },
  /** Softness of the edges where rock, sand, snow, moss and mud meet the grass. */
  uEdge: { value: 0.201 },
  /** Shifts added to the rock, sand and snow cover (negative less, positive more). */
  uRock: { value: 0 },
  uSand: { value: 0 },
  uSnow: { value: 0.005 },
  /** Strength of the layers on rock faces. */
  uStrata: { value: 0.3 },
  /** Dense grass height (0 hides it). */
  uGrass: { value: 1 },
  /** Water: wave and ripple light, foam, see-through (lower is clearer). */
  uWave: { value: 1.995 },
  uFoam: { value: 1.4 },
  uClear: { value: 1 },
};

export const DEV_ON = typeof location !== 'undefined' && new URLSearchParams(location.search).has('dev');

type Slider = [label: string, key: keyof typeof DEV, min: number, max: number];
const GROUPS: [string, Slider[]][] = [
  ['Textures', [['Strength', 'uTex', 0, 1.5], ['Edge softness', 'uEdge', 0.01, 0.3], ['Grass', 'uGrass', 0, 2]]],
  ['Terrain', [['Rock cover', 'uRock', -0.5, 0.5], ['Sand cover', 'uSand', -0.5, 0.5], ['Snow cover', 'uSnow', -0.5, 0.5]]],
  ['Water', [['Waves', 'uWave', 0, 3], ['Foam', 'uFoam', 0, 2], ['Opacity', 'uClear', 0.2, 1.5]]],
];

/** Builds the panel; `paused` reports and sets the stage's pause. */
export function devPanel(parent: HTMLElement, paused: { value: boolean }): HTMLElement {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;right:12px;top:40px;width:270px;box-sizing:border-box;padding:10px 12px;background:rgba(20,24,28,.82);color:#e8ecef;font:12px system-ui,sans-serif;border-radius:8px;z-index:20;user-select:none';
  const head = document.createElement('div');
  head.style.cssText = 'display:flex;gap:6px;margin-bottom:6px';
  const btn = (text: string, run: (b: HTMLButtonElement) => void): HTMLButtonElement => {
    const b = document.createElement('button');
    b.textContent = text;
    b.style.cssText = 'flex:1;padding:4px;background:#34404a;color:inherit;border:0;border-radius:4px;cursor:pointer;font:inherit';
    b.onclick = () => run(b);
    head.append(b);
    return b;
  };
  const toggle = (): void => {
    paused.value = !paused.value;
    pauseBtn.textContent = paused.value ? 'Play' : 'Pause';
  };
  const pauseBtn = btn('Pause', toggle);
  // The lab pause key (Settings, keybinds) pauses here too.
  const key = new SettingsStore().values.labPauseKey;
  window.addEventListener('keydown', (e) => {
    if (isKey(e, key) && !e.repeat) toggle();
  });
  btn('Reset', () => {
    for (const [k, v] of Object.entries(DEFAULTS)) DEV[k as keyof typeof DEV].value = v;
    box.querySelectorAll('input').forEach((i) => i.dispatchEvent(new Event('sync')));
  });
  btn('Copy values', () => {
    const txt = Object.entries(DEV).map(([k, u]) => `${k}: ${+u.value.toFixed(3)}`).join(', ');
    void navigator.clipboard?.writeText(txt);
  });
  box.append(head);
  for (const [title, sliders] of GROUPS) {
    const h = document.createElement('div');
    h.textContent = title;
    h.style.cssText = 'margin:8px 0 2px;font-weight:600;opacity:.8';
    box.append(h);
    for (const [label, key, min, max] of sliders) {
      const row = document.createElement('label');
      row.style.cssText = 'display:grid;grid-template-columns:90px 1fr 38px;gap:6px;align-items:center';
      const name = document.createElement('span');
      name.textContent = label;
      const input = document.createElement('input');
      input.type = 'range';
      input.min = String(min);
      input.max = String(max);
      input.step = String((max - min) / 200);
      const out = document.createElement('span');
      const sync = (): void => {
        input.value = String(DEV[key].value);
        out.textContent = DEV[key].value.toFixed(2);
      };
      input.oninput = () => {
        DEV[key].value = +input.value;
        out.textContent = DEV[key].value.toFixed(2);
      };
      input.addEventListener('sync', sync);
      sync();
      row.append(name, input, out);
      box.append(row);
    }
  }
  // Keep clicks and wheel on the panel from steering or zooming the stage.
  for (const ev of ['pointerdown', 'mousedown', 'wheel', 'click']) box.addEventListener(ev, (e) => e.stopPropagation());
  parent.append(box);
  return box;
}

const DEFAULTS = Object.fromEntries(Object.entries(DEV).map(([k, u]) => [k, u.value]));
