import { CAMERA_MODES, DEFAULT_CAMERA, saveCameraSettings, type CameraMode, type CameraSettings } from '../core/camera/CameraSettings.js';

/** Developer controls for the ORIGIN camera, added to the top of the tuning panel. */
export function addCameraControls(container: HTMLElement, camera: CameraSettings): void {
  const title = document.createElement('h2');
  title.textContent = 'Camera';
  title.style.marginTop = '4px';
  container.appendChild(title);

  const save = (): void => saveCameraSettings(camera);

  const select = document.createElement('select');
  select.style.cssText =
    'width:100%;font:inherit;color:inherit;background:rgba(8,12,22,0.9);border:1px solid rgba(160,230,215,0.35);border-radius:4px;';
  for (const m of CAMERA_MODES) {
    const opt = document.createElement('option');
    opt.value = m.value;
    opt.textContent = m.label;
    select.appendChild(opt);
  }
  select.value = camera.mode;
  select.addEventListener('change', () => {
    camera.mode = select.value as CameraMode;
    save();
    select.blur();
  });
  container.appendChild(select);

  const slider = (label: string, hint: string, key: 'edgeZone' | 'catchUp', min: number, max: number, step: number): void => {
    const row = document.createElement('label');
    row.title = hint;
    const name = document.createElement('span');
    name.textContent = label;
    const value = document.createElement('span');
    value.textContent = String(camera[key]);
    row.append(name, value);
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(camera[key]);
    input.title = hint;
    input.addEventListener('input', () => {
      camera[key] = Number(input.value);
      value.textContent = input.value;
      save();
    });
    input.addEventListener('pointerup', () => input.blur());
    container.append(row, input);
  };
  slider('Edge zone', 'Still-until-edge mode: how close to the screen edge the cell gets before the camera moves (bigger = camera moves sooner)', 'edgeZone', 0.05, 0.8, 0.05);
  slider('Catch-up', 'How quickly the camera catches up with the cell. Low = loose, lagging camera; high = tight', 'catchUp', 0.5, 20, 0.5);

  const check = document.createElement('label');
  check.style.cssText = 'justify-content:flex-start;gap:6px;';
  check.title = 'The steering target stays fixed in the world while the camera scrolls; it only updates when you move the mouse';
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.checked = camera.steeringIgnoresCamera;
  box.addEventListener('change', () => {
    camera.steeringIgnoresCamera = box.checked;
    save();
    box.blur();
  });
  const text = document.createElement('span');
  text.textContent = 'Camera scroll never changes steering';
  check.append(box, text);
  container.appendChild(check);

  const reset = document.createElement('button');
  reset.textContent = 'Reset camera';
  reset.style.cssText = 'margin-top:8px;width:100%;padding:4px 0;background:rgba(120,220,200,0.12);color:inherit;border:1px solid rgba(160,230,215,0.35);border-radius:5px;cursor:pointer;font:inherit;';
  reset.addEventListener('click', () => {
    Object.assign(camera, DEFAULT_CAMERA);
    save();
    window.location.reload();
  });
  container.appendChild(reset);
}
