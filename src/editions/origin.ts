/**
 * FLOW: ORIGIN edition. A shareable test build with only ORIGIN, played endlessly (no ending, no
 * move into HUNT), and none of the developer tools or the lab. Esc opens a small menu; M is the music.
 * Built and packaged by `npm run build:origin` (scripts/build-origin.mjs), which copies only the
 * files this entry point imports.
 */
import { AudioManager } from '../core/audio/AudioManager.js';
import { installErrorHandling, reportError } from '../core/errors/ErrorHandler.js';
import { MouseInput } from '../core/input/MouseInput.js';
import { Renderer } from '../core/rendering/Renderer.js';
import { FrameClock } from '../core/rendering/FrameClock.js';
import { DEFAULT_HANDLING } from '../core/handling/HandlingModel.js';
import { OriginStage } from '../stages/origin/OriginStage.js';
import { OriginView } from '../stages/origin/OriginView.js';
import { RunWatch } from '../stages/origin/RunStore.js';
import { Menu } from '../ui/Menu.js';

const MAX_FRAME_SECONDS = 0.1;

function start(): void {
  const canvas = document.getElementById('game');
  const fatal = document.getElementById('fatal');
  if (!(canvas instanceof HTMLCanvasElement) || !fatal) throw new Error('The page is missing the game canvas.');
  installErrorHandling(fatal);

  const renderer = new Renderer(canvas);
  const audio = new AudioManager();
  const input = new MouseInput(canvas);
  input.lockPointer = true; // the cursor stays inside the window while playing
  // The owner-tuned handling, always (saved developer tuning is not used here).
  const stage = new OriginStage(input, audio, renderer.width, renderer.height, { ...DEFAULT_HANDLING });
  stage.makeEndless();
  renderer.onResize((w, h) => stage.resize(w, h));
  // The quiet run log (log entry 98): the launcher writes each run to a runs folder next to the program.
  const runs = new RunWatch({
    edition: 'origin',
    files: window.location.hostname === '127.0.0.1',
    size: () => ({ width: canvas.width, height: canvas.height, pixelRatio: renderer.pixelRatio }),
  });
  runs.begin(stage);

  window.addEventListener('pointerdown', () => audio.unlock().catch((err) => reportError(err, 'Audio')), { once: true });
  // M switches the background music on or off.
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) audio.toggleMusic();
  });

  // Esc (which also frees the mouse) opens the menu; the game waits.
  const close = (): void => {
    menu.hide();
    clock.reset();
  };
  const menu = new Menu(
    [
      { label: 'Skip the intro', when: () => stage.inOpening, pick: () => {
        stage.skipOpening();
        close();
      } },
      { label: 'Restart', pick: () => {
        void runs.stop('restart');
        stage.restart();
        runs.begin(stage);
        close();
      } },
    ],
    'Esc menu  ·  M music',
    close,
  );
  const open = (): void => {
    menu.show(true);
    if (document.pointerLockElement) document.exitPointerLock();
  };
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') (menu.open ? close : open)();
  });
  // While the mouse is captured the browser eats the Escape press: open the menu when it is let go.
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && !menu.open) open();
  });

  // The liquid cells and the default look on the GPU; without WebGL 2, the painted 2D look.
  let view: OriginView | null = null;
  void OriginView.create(canvas).then((v) => {
    view = v;
    stage.gpuReady = v !== null;
  });

  const clock = new FrameClock(MAX_FRAME_SECONDS);
  let last = performance.now();
  let running = true;
  const frame = (now: number): void => {
    if (!running) return;
    const dt = clock.step((now - last) / 1000);
    if (!menu.open) runs.frame((now - last) / 1000);
    last = now;
    try {
      if (!menu.open) stage.update(dt);
      if (view) {
        const px = renderer.pixelRatio;
        const frame = stage.renderLiquid(renderer.ctx, view.beginOver(px), renderer.width, renderer.height, px);
        view.setActive(true);
        view.show(frame, stage.liquidSettings);
      } else stage.render(renderer.ctx, renderer.width, renderer.height);
    } catch (err) {
      running = false;
      reportError(err, 'Game loop');
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}

try {
  start();
} catch (err) {
  reportError(err, 'Startup');
}
