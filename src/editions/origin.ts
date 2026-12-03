/**
 * FLOW: ORIGIN edition. A shareable test build with only ORIGIN, played endlessly (no ending, no
 * move into HUNT), and none of the developer tools: no tuning panel, no stage keys, no test modes.
 * Built and packaged by `npm run build:origin` (scripts/build-origin.mjs), which copies only the
 * files this entry point imports.
 */
import { AudioManager } from '../core/audio/AudioManager.js';
import { installErrorHandling, reportError } from '../core/errors/ErrorHandler.js';
import { MouseInput } from '../core/input/MouseInput.js';
import { Renderer } from '../core/rendering/Renderer.js';
import { ResolutionGovernor } from '../core/rendering/ResolutionGovernor.js';
import { DEFAULT_HANDLING } from '../core/handling/HandlingModel.js';
import { OriginStage } from '../stages/origin/OriginStage.js';
import { OriginView } from '../stages/origin/OriginView.js';
import { DEFAULT_PRESET, presetCopy } from '../core/rendering/LookConfig.js';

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
  stage.devKeys = false;
  renderer.onResize((w, h) => stage.resize(w, h));

  window.addEventListener('pointerdown', () => audio.unlock().catch((err) => reportError(err, 'Audio')), { once: true });
  // M switches the background music on or off.
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'm' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat) audio.toggleMusic();
  });

  // F shows or hides a small frame-rate counter (hidden at first).
  const fps = document.createElement('div');
  fps.style.cssText = 'position:fixed;right:12px;bottom:12px;z-index:20;font:11px system-ui,sans-serif;color:rgba(200,235,230,0.55);pointer-events:none;display:none;';
  document.body.appendChild(fps);
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey) fps.style.display = fps.style.display === 'none' ? 'block' : 'none';
  });

  // The liquid cells and the default look on the GPU; without WebGL 2, the painted 2D look.
  let view: OriginView | null = null;
  const look = presetCopy(DEFAULT_PRESET);
  void OriginView.create(canvas).then((v) => {
    view = v;
    stage.gpuReady = v !== null;
    governor.reset();
  });

  const governor = new ResolutionGovernor();
  window.addEventListener('resize', () => governor.reset());
  document.addEventListener('visibilitychange', () => governor.reset());
  let last = performance.now();
  let frames = 0;
  let fpsStart = last;
  let running = true;
  const frame = (now: number): void => {
    if (!running) return;
    const dt = Math.min(MAX_FRAME_SECONDS, (now - last) / 1000);
    const scale = governor.frame((now - last) / 1000);
    if (scale !== null) renderer.setResolutionScale(scale);
    last = now;
    frames++;
    if (now - fpsStart >= 500) {
      fps.textContent = `${Math.round((frames * 1000) / (now - fpsStart))} fps`;
      frames = 0;
      fpsStart = now;
    }
    try {
      stage.update(dt);
      if (view) {
        const px = renderer.pixelRatio;
        const frame = stage.renderLiquid(renderer.ctx, view.beginOver(px), renderer.width, renderer.height, px);
        view.setActive(true);
        view.show(frame, stage.liquidSettings, look, now / 1000, look.boilFps, px);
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
