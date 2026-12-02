import { AudioManager } from './core/audio/AudioManager.js';
import { installErrorHandling, reportError } from './core/errors/ErrorHandler.js';
import { MouseInput } from './core/input/MouseInput.js';
import { Renderer } from './core/rendering/Renderer.js';
import { OriginStage } from './stages/origin/OriginStage.js';
import { HandlingSandbox } from './stages/sandbox/HandlingSandbox.js';
import type { PlayableStage } from './stages/Stage.js';
import { addCameraControls } from './ui/CameraControls.js';
import { TuningPanel, loadSavedParams } from './ui/TuningPanel.js';

const MAX_FRAME_SECONDS = 0.1;

function start(): void {
  const canvas = document.getElementById('game');
  const fatal = document.getElementById('fatal');
  if (!(canvas instanceof HTMLCanvasElement) || !fatal) {
    throw new Error('index.html is missing the #game canvas or #fatal overlay.');
  }
  installErrorHandling(fatal);

  const renderer = new Renderer(canvas);
  const audio = new AudioManager();
  const input = new MouseInput(canvas);
  // The page opens ORIGIN. Add ?stage=sandbox to the address for the handling test bed.
  const useSandbox = new URLSearchParams(window.location.search).get('stage') === 'sandbox';
  const params = loadSavedParams();
  const stage: PlayableStage = useSandbox
    ? new HandlingSandbox(input, renderer.width, renderer.height, params)
    : new OriginStage(input, audio, renderer.width, renderer.height, params);
  renderer.onResize((w, h) => stage.resize(w, h));

  const panel = new TuningPanel({
    params: stage.handling.params,
    help: useSandbox ? HandlingSandbox.help : OriginStage.help,
    extra: stage instanceof OriginStage ? (el) => addCameraControls(el, (stage as OriginStage).camera) : undefined,
  });
  if (!useSandbox) panel.toggle(); // Start hidden in ORIGIN; press H to tune.
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) panel.toggle();
  });

  // On-screen button for the tuning (handling debug) panel; same as pressing H.
  const tuneButton = document.createElement('button');
  tuneButton.textContent = 'Tune handling (H)';
  tuneButton.style.cssText =
    'position:fixed;left:12px;bottom:12px;z-index:20;padding:6px 10px;font:12px system-ui,sans-serif;' +
    'color:#bfeee4;background:rgba(10,20,24,0.7);border:1px solid rgba(160,230,215,0.35);' +
    'border-radius:6px;cursor:pointer;';
  for (const type of ['pointerdown', 'mousedown', 'mouseup', 'click'] as const) {
    tuneButton.addEventListener(type, (e) => e.stopPropagation()); // don't trigger game clicks
  }
  tuneButton.addEventListener('click', () => {
    panel.toggle();
    tuneButton.blur(); // keep keyboard focus off the button
  });
  document.body.appendChild(tuneButton);

  // Small frame-rate counter in the bottom-right corner (F hides or shows it).
  const fpsLabel = document.createElement('div');
  fpsLabel.style.cssText =
    'position:fixed;right:12px;bottom:12px;z-index:20;font:11px system-ui,sans-serif;color:rgba(200,235,230,0.55);pointer-events:none;';
  document.body.appendChild(fpsLabel);
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      fpsLabel.style.display = fpsLabel.style.display === 'none' ? 'block' : 'none';
    }
  });
  let fpsFrames = 0;
  let fpsStart = performance.now();

  // Browsers only allow audio after a user gesture; unlock it on the first click.
  window.addEventListener(
    'pointerdown',
    () => {
      audio.unlock().catch((err) => reportError(err, 'Audio'));
    },
    { once: true },
  );

  let last = performance.now();
  let running = true;
  const frame = (now: number) => {
    if (!running) return;
    const dt = Math.min(MAX_FRAME_SECONDS, (now - last) / 1000);
    last = now;
    fpsFrames++;
    if (now - fpsStart >= 500) {
      fpsLabel.textContent = `${Math.round((fpsFrames * 1000) / (now - fpsStart))} fps`;
      fpsFrames = 0;
      fpsStart = now;
    }
    try {
      stage.update(dt);
      stage.render(renderer.ctx, renderer.width, renderer.height);
      panel.setWeight(stage.handling.state.weight);
    } catch (err) {
      running = false; // Stop the loop so one bug does not flood the console.
      reportError(err, 'Game loop');
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Exposed for console debugging during development.
  (window as unknown as { flow: unknown }).flow = { audio, renderer, input, stage };
}

try {
  start();
} catch (err) {
  reportError(err, 'Startup');
}
