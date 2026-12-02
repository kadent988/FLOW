import { AudioManager } from './core/audio/AudioManager.js';
import { installErrorHandling, reportError } from './core/errors/ErrorHandler.js';
import { Renderer } from './core/rendering/Renderer.js';
import { BootStage } from './stages/BootStage.js';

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
  const stage = new BootStage();
  renderer.onResize((w, h) => stage.resize(w, h));

  // Audio needs a user gesture; the first click enables it and plays the test sound.
  canvas.addEventListener('pointerdown', () => {
    audio
      .unlock()
      .then(() => {
        stage.audioReady = audio.unlocked;
        audio.playTestSound();
        stage.ping();
      })
      .catch((err) => reportError(err, 'Audio'));
  });

  let last = performance.now();
  let running = true;
  const frame = (now: number) => {
    if (!running) return;
    const dt = Math.min(MAX_FRAME_SECONDS, (now - last) / 1000);
    last = now;
    try {
      stage.update(dt);
      stage.render(renderer.ctx, renderer.width, renderer.height);
    } catch (err) {
      running = false; // Stop the loop so one bug does not flood the console.
      reportError(err, 'Game loop');
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Exposed for console debugging during development.
  (window as unknown as { flow: unknown }).flow = { audio, renderer, stage };
}

try {
  start();
} catch (err) {
  reportError(err, 'Startup');
}
