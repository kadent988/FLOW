import { AudioManager } from './core/audio/AudioManager.js';
import { installErrorHandling, reportError } from './core/errors/ErrorHandler.js';
import { MouseInput } from './core/input/MouseInput.js';
import { Renderer } from './core/rendering/Renderer.js';
import { ResolutionGovernor } from './core/rendering/ResolutionGovernor.js';
import { HuntStage } from './stages/hunt/HuntStage.js';
import { FrameClock } from './core/rendering/FrameClock.js';
import { MutationLab } from './stages/origin/MutationLab.js';
import { OriginStage, loadCameraSettings } from './stages/origin/OriginStage.js';
import { OriginView } from './stages/origin/OriginView.js';
import { CellDesigner } from './stages/painter/CellDesigner.js';
import { FishDesigner } from './stages/painter/FishDesigner.js';
import { HandlingSandbox } from './stages/sandbox/HandlingSandbox.js';
import type { PlayableStage } from './stages/Stage.js';
import { addCameraControls } from './ui/CameraControls.js';
import { Menu } from './ui/Menu.js';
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
  // The page opens ORIGIN. Add ?stage=hunt to start in HUNT, ?stage=sandbox for the handling test bed,
  // ?stage=painter for the fish designer or ?stage=cells for the cell designer (procedural painter test modes),
  // ?stage=lab for the mutation lab (ORIGIN with a panel to try every mutation).
  const startId = new URLSearchParams(window.location.search).get('stage') ?? 'origin';
  const useSandbox = startId === 'sandbox';
  const testMode = useSandbox || startId === 'painter' || startId === 'cells' || startId === 'lab';
  // Keep the cursor inside the window while playing (not in the designers and test beds, which use the cursor).
  input.lockPointer = !testMode;
  // One camera setting shared by every stage (edited in the tuning panel, saved in the browser).
  const camera = loadCameraSettings();
  const makeStage = (id: string): PlayableStage => {
    const params = loadSavedParams();
    if (id === 'sandbox') return new HandlingSandbox(input, renderer.width, renderer.height, params);
    if (id === 'painter') return new FishDesigner(input, renderer.width, renderer.height, params);
    if (id === 'cells') return new CellDesigner(input, renderer.width, renderer.height, params);
    if (id === 'hunt') return new HuntStage(input, audio, renderer.width, renderer.height, params, camera);
    const origin = new OriginStage(input, audio, renderer.width, renderer.height, params, camera);
    if (id === 'lab') new MutationLab(origin);
    return origin;
  };
  const helpFor = (s: PlayableStage): string[] => (s instanceof HuntStage ? HuntStage.help : s instanceof FishDesigner ? FishDesigner.help : s instanceof CellDesigner ? CellDesigner.help : s instanceof HandlingSandbox ? HandlingSandbox.help : OriginStage.help);
  let stage = makeStage(startId);
  renderer.onResize((w, h) => stage.resize(w, h));

  const panel = new TuningPanel({
    params: stage.handling.params,
    help: helpFor(stage),
    extra: useSandbox ? undefined : (el) => addCameraControls(el, camera),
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
  // Developer things stay out of the picture while playing (visual polish): the button shows in the test
  // modes only (H always works), and the frame rate only once F has been pressed (remembered).
  const showDevButton = (id: string): void => {
    tuneButton.style.display = id === 'origin' || id === 'hunt' ? 'none' : 'block';
  };
  showDevButton(startId);

  // Small frame-rate counter in the bottom-right corner (F hides or shows it).
  const fpsLabel = document.createElement('div');
  fpsLabel.style.cssText =
    'position:fixed;right:12px;bottom:12px;z-index:20;font:11px system-ui,sans-serif;color:rgba(200,235,230,0.55);pointer-events:none;';
  const FPS_KEY = 'flow.showFps';
  fpsLabel.style.display = localStorage.getItem(FPS_KEY) === '1' ? 'block' : 'none';
  document.body.appendChild(fpsLabel);
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      fpsLabel.style.display = fpsLabel.style.display === 'none' ? 'block' : 'none';
      localStorage.setItem(FPS_KEY, fpsLabel.style.display === 'none' ? '0' : '1');
    }
  });
  let fpsFrames = 0;
  let fpsStart = performance.now();

// M switches the background music on or off.
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) audio.toggleMusic();
  });

  // Browsers only allow audio after a user gesture; unlock it on the first click.
  window.addEventListener(
    'pointerdown',
    () => {
      audio.unlock().catch((err) => reportError(err, 'Audio'));
    },
    { once: true, capture: true }, // capture: the menu keeps its clicks from the game
  );

  // Switching stages: the old stage's last frame fades out over the new one.
  const FADE_SECONDS = 1.5;
  let fade: { image: HTMLCanvasElement; t: number } | null = null;
  const switchTo = (id: string, afterCreate?: (s: PlayableStage) => void): void => {
    let snap: HTMLCanvasElement;
    if (view?.isActive) snap = view.snapshot();
    else {
      snap = document.createElement('canvas');
      snap.width = canvas.width;
      snap.height = canvas.height;
      snap.getContext('2d')?.drawImage(canvas, 0, 0);
    }
    fade = { image: snap, t: 0 };
    governor.reset();
    stage.dispose?.();
    stage = makeStage(id);
    showDevButton(id);
    afterCreate?.(stage);
    panel.setStage(stage.handling.params, helpFor(stage));
    debugHandle.stage = stage;
  };
  // Development keys: 1 = ORIGIN from the start, 2 = ORIGIN's ending (click after it to dive into HUNT), 3 = HUNT, 4 = HUNT's ending.
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || testMode) return;
    if (e.key === '1') switchTo('origin');
    else if (e.key === '2') switchTo('origin', (s) => (s as OriginStage).skipToEnding());
    else if (e.key === '3') switchTo('hunt');
    else if (e.key === '4') switchTo('hunt', (s) => (s as HuntStage).skipToEnding());
  });

  // Quick menu (owner 2026-12-03): shown at launch (no ?stage) and on Escape; pick ORIGIN or the mutation lab.
  // At launch a small group of cells swims behind it; on Escape the game waits (proposals).
  let attract = !new URLSearchParams(window.location.search).has('stage');
  const pick = (id: string): void => {
    attract = false;
    hideMenu();
    input.lockPointer = id !== 'lab';
    switchTo(id);
  };
  const menu = new Menu(
    [
      { label: 'ORIGIN', pick: () => pick('origin') },
      { label: 'Mutation lab', pick: () => pick('lab') },
    ],
    'Esc menu  ·  M music',
    () => hideMenu(),
  );
  const showMenu = (): void => {
    menu.show(!attract);
    if (document.pointerLockElement) document.exitPointerLock();
  };
  const hideMenu = (): void => {
    menu.hide();
    clock.reset();
  };
  if (attract) {
    (stage as OriginStage).showcase();
    showMenu();
  }
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || attract) return;
    if (menu.open) hideMenu();
    else showMenu();
  });
  // Escape while the cursor is captured only releases it (the browser eats that key press): open the menu then too.
  document.addEventListener('pointerlockchange', () => {
    if (!document.pointerLockElement && !menu.open) showMenu();
  });

  // ORIGIN on the GPU (log entry 52): liquid cells. P (in OriginStage) = liquid / painted / old. Until the
  // GPU view has started (a moment), or without WebGL 2, ORIGIN shows its painted 2D look.
  let view: OriginView | null = null;
  void OriginView.create(canvas).then((v) => {
    view = v;
    debugHandle.view = v;
    governor.reset();
  });

  const clock = new FrameClock(MAX_FRAME_SECONDS);
  let last = performance.now();
  let running = true;
  // Lowers the resolution while frames are being dropped (proposal; shown next to the fps).
  const governor = new ResolutionGovernor();
  window.addEventListener('resize', () => governor.reset());
  document.addEventListener('visibilitychange', () => governor.reset());
  const frame = (now: number) => {
    if (!running) return;
    const dt = clock.step((now - last) / 1000);
    const scale = governor.frame((now - last) / 1000);
    if (scale !== null) renderer.setResolutionScale(scale);
    last = now;
    fpsFrames++;
    if (now - fpsStart >= 500) {
      fpsLabel.textContent = `${Math.round((fpsFrames * 1000) / (now - fpsStart))} fps${renderer.resolutionScale < 1 ? ` · ${Math.round(renderer.resolutionScale * 100)}% res` : ''}`;
      fpsFrames = 0;
      fpsStart = now;
    }
    try {
      if (attract) {
        // Nobody is steering yet: the cells wander in slow loops.
        const t = now / 1000;
        input.x = renderer.width * (0.5 + 0.3 * Math.sin(t * 0.43));
        input.y = renderer.height * (0.5 + 0.28 * Math.sin(t * 0.61 + 1));
      }
      if (attract || !menu.open) stage.update(dt);
      const origin = stage instanceof OriginStage ? stage : null;
      if (origin) origin.gpuReady = view !== null;
      const over = view && origin?.usesGpu ? view.beginOver(renderer.pixelRatio) : null;
      const liquid = over && origin ? origin.renderLiquid(renderer.ctx, over, renderer.width, renderer.height, renderer.pixelRatio) : null;
      if (!liquid) stage.render(renderer.ctx, renderer.width, renderer.height);
      panel.setWeight(stage.handling.state.weight);
      // A stage asks to move on (for example ORIGIN's ending into HUNT): the new one draws from the next frame.
      if (stage.nextStage) switchTo(stage.nextStage);
      // Cross-fade from the previous stage's last frame.
      if (fade) {
        fade.t += dt / FADE_SECONDS;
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
        const on = origin !== null && liquid !== null;
        view.setActive(on);
        if (on && origin) view.show(liquid, origin.liquidSettings);
      }
    } catch (err) {
      running = false; // Stop the loop so one bug does not flood the console.
      reportError(err, 'Game loop');
      return;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);

  // Exposed for console debugging during development.
  const debugHandle = { audio, renderer, input, stage, view: view as OriginView | null };
  (window as unknown as { flow: unknown }).flow = debugHandle;
}

try {
  start();
} catch (err) {
  reportError(err, 'Startup');
}
