import { AudioManager } from './core/audio/AudioManager.js';
import { installErrorHandling, reportError } from './core/errors/ErrorHandler.js';
import { MouseInput } from './core/input/MouseInput.js';
import { Renderer } from './core/rendering/Renderer.js';
import { OriginStage } from './stages/origin/OriginStage.js';
import { HandlingSandbox } from './stages/sandbox/HandlingSandbox.js';
import type { PlayableStage } from './stages/Stage.js';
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
  });
  if (!useSandbox) panel.toggle(); // Start hidden in ORIGIN; press H to tune.
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) panel.toggle();
  });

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
