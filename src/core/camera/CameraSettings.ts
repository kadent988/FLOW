/** Camera options of the body stages, edited in the lab's handling panel and saved in the browser (proposals). */
export type CameraMode = 'auto' | 'glide' | 'edge' | 'box' | 'locked' | 'drift';
export const CAMERA_MODES: { value: CameraMode; label: string }[] = [
  { value: 'auto', label: "The movement's own" },
  { value: 'glide', label: 'Gliding along' },
  { value: 'edge', label: 'Still until near the edge' },
  { value: 'locked', label: 'Locked on cell' },
  { value: 'drift', label: 'Always drifting, stronger at edge' },
];

export interface CameraSettings {
  mode: CameraMode;
  /** 'edge' mode: how close to the screen edge (fraction of half-screen) before the camera moves. */
  edgeZone: number;
  /** 'edge' mode: how quickly the camera catches up (per second). Low = loose and lagging, high = tight. */
  catchUp: number;
  /** Old and previous movement: the steering target stays fixed in the world while the camera scrolls. */
  steeringIgnoresCamera: boolean;
}
export const DEFAULT_CAMERA: CameraSettings = { mode: 'auto', edgeZone: 0.45, catchUp: 5, steeringIgnoresCamera: false };
const CAMERA_STORAGE_KEY = 'flow.camera.v4';

export function loadCameraSettings(): CameraSettings {
  const out = { ...DEFAULT_CAMERA };
  try {
    const saved = JSON.parse(localStorage.getItem(CAMERA_STORAGE_KEY) ?? '{}') as Partial<CameraSettings>;
    if (CAMERA_MODES.some((m) => m.value === saved.mode)) out.mode = saved.mode as CameraMode;
    if (typeof saved.edgeZone === 'number' && saved.edgeZone >= 0.05 && saved.edgeZone <= 0.8) out.edgeZone = saved.edgeZone;
    if (typeof saved.catchUp === 'number' && saved.catchUp >= 0.5 && saved.catchUp <= 20) out.catchUp = saved.catchUp;
    if (typeof saved.steeringIgnoresCamera === 'boolean') out.steeringIgnoresCamera = saved.steeringIgnoresCamera;
  } catch {
    // Storage unavailable or corrupt: use the defaults.
  }
  return out;
}

export function saveCameraSettings(settings: CameraSettings): void {
  try {
    localStorage.setItem(CAMERA_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Not critical.
  }
}
