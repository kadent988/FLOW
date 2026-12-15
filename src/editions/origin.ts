/**
 * FLOW: ORIGIN edition. A shareable test build with only ORIGIN, played endlessly (no ending, no
 * move into HUNT), and none of the developer tools or the lab. It opens on the title menu (log entry 105);
 * Esc pauses; M is the music.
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
import { gameVersion, RunWatch } from '../stages/origin/RunStore.js';
import { Fullscreen } from '../ui/Fullscreen.js';
import { Menu } from '../ui/Menu.js';
import { SettingsStore , isKey } from '../ui/Settings.js';
import { mouseKeys } from '../ui/MouseKeys.js';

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

  window.addEventListener('pointerdown', () => audio.unlock().catch((err) => reportError(err, 'Audio')), { once: true, capture: true });
  // Settings (log entry 105), applied live and saved; fullscreen on the first click.
  const settings = new SettingsStore();
  mouseKeys(settings, () => menu.isBinding); // before the other listeners: a bound button does nothing else
  settings.watch((v) => {
    audio.setVolumes(v);
    renderer.resolutionScale = v.resolution;
    input.sensitivity = v.mouseSpeed;
  });
  new Fullscreen(settings);
  // M switches the background music on or off.
  window.addEventListener('keydown', (e) => {
    if (isKey(e, settings.values.musicKey) && !e.repeat) audio.toggleMusic(); // the music key (keybinds setting)
  });

  // The menu, drawn on the canvas (log entry 105): the title first, then Esc (which also frees the mouse)
  // pauses. The game waits behind it, unseen.
  let title = true;
  let fade: { image: HTMLCanvasElement; t: number; seconds: number } | null = null;
  const snapshot = (): HTMLCanvasElement => {
    if (view?.isActive) return view.snapshot();
    const c = document.createElement('canvas');
    c.width = canvas.width;
    c.height = canvas.height;
    c.getContext('2d')?.drawImage(canvas, 0, 0);
    return c;
  };
  const close = (seconds = 0.45): void => {
    fade = { image: snapshot(), t: 0, seconds };
    menu.hide();
    clock.reset();
    input.capture(() => !menu.open);
  };
  const menu = new Menu({
    input,
    settings,
    nowPlaying: () => audio.nowPlaying,
    subtitle: 'origin',
    version: gameVersion,
    footer: 'Esc  back    ·    M  music',
    items: [
      { label: 'Play', when: () => title, pick: () => {
        title = false;
        runs.begin(stage);
        close(1.5);
      } },
      { label: 'Continue', when: () => !title, pick: () => close() },
      { label: 'Skip the intro', when: () => !title && stage.inOpening, pick: () => {
        stage.skipOpening();
        close();
      } },
      { label: 'Restart', when: () => !title, pick: () => {
        void runs.stop('restart');
        stage.restart();
        runs.begin(stage);
        close();
      } },
      { label: 'Settings', pick: () => menu.openSettings() },
    ],
  });
  menu.show();
  // Ignore an Esc that arrives straight after the menu opened (see main.ts).
  let menuOpenedAt = -1e9;
  const open = (): void => {
    if (document.pointerLockElement) document.exitPointerLock();
    if (menu.open) return;
    menuOpenedAt = performance.now();
    menu.show(snapshot());
  };
  window.addEventListener('keydown', (e) => {
    if ((e.key !== 'Escape' && !isKey(e, settings.values.pauseKey)) || e.repeat) return; // Escape always, and the pause key
    if (!menu.open) open();
    else if (performance.now() - menuOpenedAt < 350) return;
    // Title: Esc steps back from settings. Pause menu: Esc resumes from any page (owner 2026-12-07).
    else if (title) menu.back();
    else close();
  });
  // While the mouse is captured the browser eats the Escape press: open the menu when it is let go.
  // Closing the menu with Esc captures the mouse at once, and that same Esc can release the new capture:
  // only a release after the mouse was captured a while opens the menu (owner 2026-12-07: it reopened).
  let lockedAt = 0;
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement) {
      lockedAt = performance.now();
      return;
    }
    if (performance.now() - lockedAt < 600) return;
    if (!menu.open) open();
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
      if (menu.open) {
        view?.setActive(false);
        const px = renderer.pixelRatio;
        renderer.ctx.setTransform(px, 0, 0, px, 0, 0);
        menu.render(renderer.ctx, renderer.width, renderer.height, dt);
        requestAnimationFrame(frame);
        return;
      }
      stage.update(dt);
      // A finished run's closing card was clicked: a fresh run, from the title.
      if (stage.leaveRun) {
        void runs.stop('ending');
        stage.restart();
        title = true;
        menu.show();
      }
      const px = renderer.pixelRatio;
      const over = view ? view.beginOver(px) : null;
      const liquid = view && over ? stage.renderLiquid(renderer.ctx, over, renderer.width, renderer.height, px) : null;
      if (!view) stage.render(renderer.ctx, renderer.width, renderer.height);
      // Cross-fade from the menu.
      if (fade) {
        fade.t += dt / fade.seconds;
        if (fade.t >= 1) fade = null;
        else {
          const c = over ?? renderer.ctx;
          c.save();
          c.setTransform(1, 0, 0, 1, 0, 0);
          c.globalAlpha = 1 - fade.t * fade.t * (3 - 2 * fade.t);
          c.drawImage(fade.image, 0, 0, canvas.width, canvas.height);
          c.restore();
        }
      }
      if (view) {
        view.setActive(true);
        view.show(liquid, stage.liquidSettings);
      }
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
