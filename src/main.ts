import { AudioManager } from './core/audio/AudioManager.js';
import type { SongName } from './core/audio/PocketSongs.js';
import { MAX_LAYERS } from './core/audio/MusicLayers.js';
import { loadCameraSettings } from './core/camera/CameraSettings.js';
import { installErrorHandling, reportError } from './core/errors/ErrorHandler.js';
import { DEFAULT_MOVEMENT, loadMovement, loadParams, saveMovement } from './core/handling/Movement.js';
import { MouseInput } from './core/input/MouseInput.js';
import { Renderer } from './core/rendering/Renderer.js';
import { AloneStage } from './stages/alone/AloneStage.js';
import { HuntStage } from './stages/hunt/HuntStage.js';
import { FrameClock } from './core/rendering/FrameClock.js';
import { MutationLab, type FrameStats, type LabHost } from './stages/origin/MutationLab.js';
import { OriginStage } from './stages/origin/OriginStage.js';
import { warmMicroscope } from './stages/origin/Microscope.js';
import { gameVersion, RunWatch } from './stages/origin/RunStore.js';
import type { EndReason } from './stages/origin/RunLog.js';
import { lineageEntryOf, loadLineage, saveLineage } from './stages/origin/Lineage.js';
import { OriginView } from './stages/origin/OriginView.js';
import { CellDesigner } from './stages/painter/CellDesigner.js';
import { FishDesigner } from './stages/painter/FishDesigner.js';
import { HandlingSandbox } from './stages/sandbox/HandlingSandbox.js';
import type { PlayableStage } from './stages/Stage.js';
import { addCameraControls } from './ui/CameraControls.js';
import { Fullscreen, isDesktop } from './ui/Fullscreen.js';
import { Menu } from './ui/Menu.js';
import { overlayOpen } from './ui/Overlay.js';
import { SettingsStore , isKey } from './ui/Settings.js';
import { mouseKeys } from './ui/MouseKeys.js';
import { setLook } from './core/rendering/Style.js';
import { TuningPanel } from './ui/TuningPanel.js';

const MAX_FRAME_SECONDS = 0.1;
/** Room kept beside the game for the lab's panel, and for its slider panels while one is open (pixels). */
const LAB_RIGHT = 330;
const LAB_LEFT = 310;

function start(): void {
  const canvas = document.getElementById('game');
  const fatal = document.getElementById('fatal');
  if (!(canvas instanceof HTMLCanvasElement) || !fatal) {
    throw new Error('index.html is missing the #game canvas or #fatal overlay.');
  }
  installErrorHandling(fatal);
  // ?stage=breathe: the BREATHE demo (its own three.js page; the rest of the game is not started).
  if (new URLSearchParams(window.location.search).get('stage') === 'breathe') {
    void import('./stages/breathe/BreatheDemo.js').then((m) => {
      const demo = new m.BreatheDemo();
      demo.open();
      (window as unknown as { flow: unknown }).flow = demo; // the debug handle, as the game's own
    }).catch((err) => reportError(err, 'Breathe'));
    return;
  }

  const renderer = new Renderer(canvas);
  const audio = new AudioManager();
  /** The song the plant room is playing (undefined: not in the room, or silence there). */
  let roomSong: SongName | undefined;
  /** The plant room's pause menu is open (the game's own side menu, with the room's few items). */
  let room: { resume: () => void; leave: () => void } | null = null;
  const resumeRoom = (): void => {
    const r = room;
    room = null;
    menu.show(); // the title, under the room again
    r?.resume();
  };
  const leaveRoom = (): void => {
    const r = room;
    room = null;
    r?.leave();
    menu.show();
  };
  const input = new MouseInput(canvas);
  // The page opens ORIGIN. Add ?stage=hunt to start in HUNT, ?stage=sandbox for the handling test bed,
  // ?stage=painter for the fish designer or ?stage=cells for the cell designer (procedural painter test modes),
  // ?stage=lab for the lab (ORIGIN with a panel holding every developer tool).
  const startId = new URLSearchParams(window.location.search).get('stage') ?? 'origin';
  const useSandbox = startId === 'sandbox';
  const testBed = useSandbox || startId === 'painter' || startId === 'cells';
  // Keep the cursor inside the window while playing (not in the designers and the test bed, which use the cursor).
  input.lockPointer = !testBed;
  // One camera setting shared by every stage (edited in the tuning panel, saved in the browser).
  const camera = loadCameraSettings();
  // Developer tools live in the lab only. It measures the frames and reaches the page through this.
  const stats: FrameStats = { fps: 0, work: 0, worst: 0, width: 0, height: 0 };
  /** HUNT was opened as a developer: from the lab, or by its address. */
  let devHunt = startId === 'hunt';
  /** The lab's panel, while the lab is open. */
  let lab: MutationLab | null = null;
  /** The lab is paused by a right click: the mouse is free for its panels. Opened by its address, it waits for a click. */
  let labPaused = startId === 'lab';
  const labHost: LabHost = {
    stats,
    setMovement: (style) => {
      saveMovement(style);
      stage.handling.setStyle(style, loadParams(style));
      panel?.setStage(stage.handling, helpFor(stage));
    },
    tuneHandling: (show) => panel?.toggle(show) ?? false,
    jump: (to) => {
      // BREATHE is its own page (it takes the whole screen), so the game reloads into it.
      if (to === 'breathe' || to === 'breathe-grown' || to === 'breathe-dev') {
        window.location.href = window.location.pathname + '?stage=breathe' + (to === 'breathe-grown' ? '&grown' : to === 'breathe-dev' ? '&grown&dev' : '');
        return;
      }
      pauseLab(false);
      devHunt = true;
      if (to === 'origin' || to === 'hunt') switchTo(to);
      else if (to === 'origin-end') switchTo('origin', (s) => (s as OriginStage).skipToEnding());
      else switchTo('hunt', (s) => (s as HuntStage).skipToEnding());
    },
  };
  let panel: TuningPanel | null = null;
  // The quiet run log (log entry 98): one per ORIGIN run picked from the menu (or opened by ?stage=origin);
  // never the title screen's showcase, the lab or a lab jump. Files are written only by FLOW's desktop program.
  const runs = new RunWatch({
    edition: 'full',
    files: window.location.protocol === 'app:',
    size: () => ({ width: canvas.width, height: canvas.height, pixelRatio: renderer.pixelRatio }),
  });
  // The gene lineage (owner, entry 118): each logged run is a generation, saved with the genes it wrote.
  let generation: { id: string; at: string; stage: OriginStage } | null = null;
  const saveGeneration = (): void => {
    if (!generation) return;
    const s = generation.stage.sim;
    const f = s.dna.final;
    saveLineage(lineageEntryOf({ id: generation.id, at: generation.at, seconds: s.playTime, level: s.level, leaves: s.dna.leaves, complexes: s.dna.complexes, final: f ? { kind: f.kind, name: f.name, main: f.main } : null }));
  };
  const beginRun = (s: OriginStage): void => {
    saveGeneration();
    runs.begin(s);
    generation = { id: Date.now().toString(36) + '-' + Math.floor(Math.random() * 1e6).toString(36), at: new Date().toISOString(), stage: s };
  };
  const stopRun = (reason: EndReason): Promise<void> => {
    saveGeneration();
    generation = null;
    return runs.stop(reason);
  };
  window.setInterval(saveGeneration, 10000);
  window.addEventListener('pagehide', saveGeneration);
  let logNext = startId === 'origin' && new URLSearchParams(window.location.search).has('stage');
  const makeStage = (id: string): PlayableStage => {
    const movement = id === 'lab' ? loadMovement() : DEFAULT_MOVEMENT;
    const params = loadParams(movement);
    lab = null;
    if (id === 'sandbox') return new HandlingSandbox(input, renderer.width, renderer.height, params);
    if (id === 'painter') return new FishDesigner(input, renderer.width, renderer.height, params);
    if (id === 'cells') return new CellDesigner(input, renderer.width, renderer.height, params);
    if (id === 'alone') return new AloneStage(input, audio, renderer.width, renderer.height, params, camera, movement);
    if (id === 'hunt') {
      const hunt = new HuntStage(input, audio, renderer.width, renderer.height, params, camera, movement);
      hunt.devKeys = devHunt;
      return hunt;
    }
    const origin = new OriginStage(input, audio, renderer.width, renderer.height, params, camera, movement);
    // The run's end earns a pot or seed for the plant room (the lab's and its jumps' go to the lab's own room).
    const tool = id === 'lab' || devHunt;
    origin.onRunOver = (won, song) => void Promise.all([import('./meta/tree/Rewards.js'), import('./meta/tree/TreeRecord.js'), import('./meta/tree/TreePots3D.js')])
      .then(([rewards, rec, pots]) => {
        origin.prize = rewards.claimRunReward(localStorage, tool ? rec.LAB_ROOM_KEY : rec.ROOM_KEY, pots.POTS3, { won, song });
      })
      .catch((err) => console.error('[flow] Run reward:', err));
    if (id === 'lab') lab = new MutationLab(origin, labHost);
    return origin;
  };
  const helpFor = (s: PlayableStage): string[] => (s instanceof AloneStage ? AloneStage.help : s instanceof HuntStage ? HuntStage.help : s instanceof FishDesigner ? FishDesigner.help : s instanceof CellDesigner ? CellDesigner.help : s instanceof HandlingSandbox ? HandlingSandbox.help : OriginStage.help);
  let stage = makeStage(startId);
  if (logNext && stage instanceof OriginStage) beginRun(stage);
  logNext = false;
  renderer.onResize((w, h) => stage.resize(w, h));

  panel = new TuningPanel({
    handling: stage.handling,
    help: helpFor(stage),
    extra: useSandbox ? undefined : (el) => addCameraControls(el, camera),
  });
  const sliders = panel;
  if (startId === 'lab') sliders.setSide('left');
  // The sandbox and the designers show the handling sliders themselves: open in the sandbox, H elsewhere.
  if (!useSandbox) sliders.toggle(false);
  if (testBed) {
    window.addEventListener('keydown', (e) => {
      if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) sliders.toggle();
    });
  }

  // M switches the background music on or off.
  window.addEventListener('keydown', (e) => {
    if (isKey(e, settings.values.musicKey) && !e.repeat) audio.toggleMusic(); // the music key (keybinds setting)
  });

  // Browsers only allow audio after a user gesture; unlock it on the first click.
  window.addEventListener(
    'pointerdown',
    () => {
      audio.unlock().catch((err) => reportError(err, 'Audio'));
    },
    { once: true, capture: true }, // capture: the menu keeps its clicks from the game
  );

  // Settings (log entry 105): volumes, resolution, mouse speed and fullscreen, applied live and saved.
  const settings = new SettingsStore();
  mouseKeys(settings, () => menu.isBinding); // before the other listeners: a bound button does nothing else
  settings.watch((v) => {
    audio.setVolumes(v);
    renderer.resolutionScale = v.resolution;
    input.sensitivity = v.mouseSpeed;
  });
  const fullscreen = new Fullscreen(settings);

  // The picture on screen now, as a 2D canvas (for cross-fades).
  // `plain`: the 2D canvas only (the title draws there; the GPU picture may be an old one under it).
  const snapshot = (plain = false): HTMLCanvasElement => {
    if (view?.isActive && !plain) return view.snapshot();
    const snap = document.createElement('canvas');
    snap.width = canvas.width;
    snap.height = canvas.height;
    snap.getContext('2d')?.drawImage(canvas, 0, 0);
    return snap;
  };

  // Switching stages: the old stage's last frame fades out over the new one.
  const FADE_SECONDS = 1.5;
  let fade: { image: HTMLCanvasElement; t: number; seconds: number } | null = null;
  const switchTo = (id: string, afterCreate?: (s: PlayableStage) => void, fromTitle = false): void => {
    // ORIGIN from the title goes straight into its black intro (owner 2026-12-09): the title's picture fading over it showed as a flash of the menu.
    fade = fromTitle && id === 'origin' ? null : { image: snapshot(fromTitle), t: 0, seconds: FADE_SECONDS };
    if (runs.isWatching(stage)) void stopRun(stage instanceof OriginStage && stage.sim.phase === 'complete' ? 'ending' : 'quit');
    stage.dispose?.();
    stage = makeStage(id);
    if (logNext && id === 'origin' && stage instanceof OriginStage) beginRun(stage);
    logNext = false;
    sliders.setSide(id === 'lab' ? 'left' : 'right');
    afterCreate?.(stage);
    sliders.setStage(stage.handling, helpFor(stage));
    debugHandle.stage = stage;
  };

  // The lab (owner 2026-12-04, log entry 112): the game keeps clear of its panels, and a right click pauses it and
  // frees the mouse for them. Another right click, or a click on the game, plays on.
  const pauseLab = (on: boolean): void => {
    labPaused = on && lab !== null;
    input.buttons = 0;
    lab?.showPaused(labPaused);
    canvas.style.cursor = labPaused ? 'default' : '';
    if (labPaused) {
      if (document.pointerLockElement) document.exitPointerLock();
    } else input.capture(() => !menu.open && !labPaused);
  };
  const arrange = (): void => {
    // The lab's panels go away under the title and the pause menu (entry 119).
    const away = title || menu.open;
    const room = lab && !away;
    renderer.setSides(room && (sliders.open || lab!.leftPanel) ? LAB_LEFT : 0, room && lab!.open ? LAB_RIGHT : 0);
    lab?.arrange(away, canvas.offsetLeft + renderer.width / 2);
  };
  let swallow = false;
  window.addEventListener('pointerdown', (e) => {
    if (overlayOpen()) return;
    // Middle click pauses the game like Escape (and resumes from the pause menu); never on the title.
    if (e.button === 1) {
      e.stopPropagation();
      swallow = true;
      e.preventDefault(); // no autoscroll on a middle click
      if (room) return resumeRoom();
      if (title) return;
      if (!menu.open) showMenu();
      else hideMenu();
      return;
    }
    if (!lab || menu.open || !(labPaused && e.target === canvas)) return;
    e.stopPropagation();
    swallow = true;
    pauseLab(false);
  }, { capture: true });
  // The lab pauses (mouse free for its panels) on minus.
  window.addEventListener('keydown', (e) => {
    if (!isKey(e, settings.values.labPauseKey) || e.repeat || !lab || menu.open || overlayOpen()) return; // the lab pause key (keybinds)
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    pauseLab(!labPaused);
  });
  window.addEventListener('pointerup', (e) => {
    if (swallow) e.stopPropagation();
    swallow = false;
  }, { capture: true });
  window.addEventListener('contextmenu', (e) => {
    if (lab) e.preventDefault();
  });

  // The menu (owner 2026-12-04, log entries 105 and 112): drawn on the canvas, with a white dot as the mouse cursor
  // and nothing of the game behind it. The title screen at launch (no ?stage) and on Main menu;
  // the pause menu on Escape. Items are proposals.
  let title = !new URLSearchParams(window.location.search).has('stage');
  if (title) warmMicroscope(renderer.width, renderer.height); // the intro's shaders, ready before ORIGIN is chosen
  const pick = (id: string): void => {
    const fromTitle = title;
    title = false;
    menu.hide();
    clock.reset();
    devHunt = false;
    logNext = id === 'origin';
    switchTo(id, undefined, fromTitle);
    pauseLab(false);
  };
  const menu = new Menu({
    input,
    settings,
    nowPlaying: () => audio.nowPlaying,
    version: gameVersion,
    // Owner 2026-12-05 (entry 118): pausing opens the side menu over the frozen game.
    popup: () => !title || room !== null,
    // The title screen's six stages, left to right; ORIGIN and ALONE can be played so far.
    stages: [
      { name: 'Origin', open: true, pick: () => pick('origin') },
      { name: 'Hunt', open: false },
      // BREATHE is its own page (it takes the whole screen), so the game reloads into it.
      { name: 'Breathe', open: true, pick: () => { window.location.href = window.location.pathname + '?stage=breathe'; } },
      { name: 'Civilization', open: false },
      { name: 'Expansion', open: false },
      { name: 'Alone', open: true, pick: () => pick('alone') },
    ],
    quit: isDesktop() ? () => fullscreen.quit() : undefined,
    // Owner 2026-12-09: the player's plant room (no settings panel; loaded only when opened).
    plant: () => void import('./meta/tree/TreeDemo3D.js').then((m) => new m.TreeDemo3D({
      // The room's pause menu: the title's own settings (the room comes back when they close), and Quit.
      host: {
        pause: (still, resume, leave) => {
          room = { resume, leave };
          menuOpenedAt = performance.now();
          menu.hide();
          menu.show(still);
        },
        // The room's songs play whole (every layer); Silence stops the music; leaving gives the title its music back.
        music: (song) => {
          roomSong = song ?? undefined;
          audio.setSilenced(song === null);
          if (song) audio.setSong(song);
          audio.setMusicLayers(MAX_LAYERS);
        },
        leave: () => {
          roomSong = undefined;
          audio.setSilenced(false);
          audio.setSong('soft');
          audio.setMusicLayers(1);
        },
      },
    }).open()),
    lineage: loadLineage,
    portrait: (ctx, id, x, y, r, age) => stage instanceof OriginStage && stage.drawPortrait(ctx, id, x, y, r, age),
    items: [
      { label: 'Resume', pick: () => (room ? resumeRoom() : hideMenu()) },
      { label: 'Settings', screen: 'settings', pick: () => menu.openSettings() },
      { label: 'Lineage', screen: 'lineage', when: () => !room, pick: () => {
        saveGeneration(); // the run going on now shows too
        menu.openLineage();
      } },
      { label: 'Lab', when: () => !room, pick: () => {
        if (runs.isWatching(stage)) void stopRun('quit');
        pick('lab');
      } },
      { label: 'Restart', when: () => !room && !title && (stage instanceof OriginStage || stage instanceof HuntStage || stage instanceof AloneStage), pick: () => {
        // The lab restarts as the lab; a stage starts again without its opening.
        if (stage instanceof OriginStage && stage.attached.length > 0) pick('lab');
        else {
          const logged = runs.isWatching(stage);
          if (logged) void stopRun('restart');
          (stage as OriginStage | HuntStage | AloneStage).restart();
          if (logged && stage instanceof OriginStage) beginRun(stage);
          hideMenu();
        }
      } },
      { label: 'Main menu', pick: () => {
        if (room) return leaveRoom();
        if (runs.isWatching(stage)) void stopRun('quit');
        title = true;
        menu.show();
      } },
      { label: 'Quit', when: isDesktop, pick: () => fullscreen.quit() },
    ],
  });
  // One Esc press while the mouse is captured both releases it (opening the menu) and may still arrive
  // as a key press: ignore an Esc that comes straight after the menu opened, or it closes again at once.
  let menuOpenedAt = -1e9;
  const showMenu = (): void => {
    if (document.pointerLockElement) document.exitPointerLock();
    if (menu.open) return;
    menuOpenedAt = performance.now();
    menu.show(snapshot());
  };
  const hideMenu = (): void => {
    // The menu dissolves back into the game.
    fade = { image: snapshot(), t: 0, seconds: 0.45 };
    menu.hide();
    clock.reset();
    pauseLab(false); // captures the mouse at once, so the sensitivity setting counts from the first moment
  };
  if (title) menu.show();
  window.addEventListener('keydown', (e) => {
    if ((e.key !== 'Escape' && !isKey(e, settings.values.pauseKey)) || e.repeat) return; // Escape always, and the pause key
    if (room) {
      if (performance.now() - menuOpenedAt >= 350) resumeRoom();
      return;
    }
    if (!menu.open) showMenu();
    else if (performance.now() - menuOpenedAt < 350) return;
    // Title: Esc steps back from settings. Pause menu: Esc resumes from any page (owner 2026-12-07).
    else if (title) menu.back();
    else hideMenu();
  });
  // Escape while the cursor is captured only releases it (the browser eats that key press): open the menu then too.
  // Closing the menu with Esc captures the mouse at once, and that same Esc can release the new capture:
  // only a release after the mouse was captured a while opens the menu (owner 2026-12-07: it reopened).
  let lockedAt = 0;
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement) {
      lockedAt = performance.now();
      return;
    }
    if (performance.now() - lockedAt < 600) return;
    if (!menu.open && !labPaused) showMenu();
  });
  if (labPaused) pauseLab(true);
  // Keep the mouse in the game (owner 2026-12-08: with two monitors it could slip onto the other one). A
  // browser only captures it on a click; FLOW.exe captures it again by itself whenever the game is being
  // played and the capture was lost (alt-tab, a refused capture, the window losing focus and coming back).
  // Never while a page is open over the game (the plant room has its own mouse).
  const wantsCapture = (): boolean => input.lockPointer && !menu.open && !labPaused && !title && !overlayOpen() && document.hasFocus();
  (window as unknown as { flowCapture?: () => void }).flowCapture = () => {
    if (wantsCapture() && !document.pointerLockElement) input.capture();
  };
  let askedCapture = -1e9;
  const keepCaptured = (): void => {
    if (!isDesktop() || document.pointerLockElement || !wantsCapture()) return;
    const now = performance.now();
    if (now - askedCapture < 1500) return;
    askedCapture = now;
    void fetch('/__window/capture', { method: 'POST' }).catch(() => undefined);
  };

  // ORIGIN on the GPU (log entry 52): liquid cells. Until the GPU view has started (a moment), or without
  // WebGL 2, ORIGIN shows its painted 2D look.
  let view: OriginView | null = null;
  let gpuWarm = false;
  void OriginView.create(canvas).then((v) => {
    view = v;
    debugHandle.view = v;
  });

  /** Settings → Show FPS: a small counter in the corner, the same number the lab's Info tab already tracks. */
  const drawFps = (): void => {
    if (!settings.values.showFps) return;
    const ctx = renderer.ctx;
    const text = `${stats.fps} fps`;
    ctx.save();
    ctx.font = '600 13px "Consolas", "Segoe UI", monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
    ctx.strokeText(text, renderer.width - 10, 8);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText(text, renderer.width - 10, 8);
    ctx.restore();
  };

  const clock = new FrameClock(MAX_FRAME_SECONDS);
  let last = performance.now();
  let running = true;
  // Frame statistics for the lab, twice a second.
  let frames = 0;
  let work = 0;
  let worst = 0;
  let since = last;
  const frame = (now: number) => {
    if (!running) return;
    const dt = clock.step((now - last) / 1000);
    if (!menu.open) runs.frame((now - last) / 1000);
    worst = Math.max(worst, now - last);
    last = now;
    frames++;
    if (now - since >= 500) {
      Object.assign(stats, { fps: Math.round((frames * 1000) / (now - since)), work: work / frames, worst, width: canvas.width, height: canvas.height });
      frames = work = worst = 0;
      since = now;
    }
    const began = performance.now();
    try {
      arrange();
      if (menu.open) {
        // The menu alone: no game behind it. The title has the soft music.
        // The plant room picks its own song while it is open.
        if (title) audio.setSong(roomSong ?? 'soft');
        view?.setActive(false);
        const px = renderer.pixelRatio;
        if (title && view && !gpuWarm) {
          // Once, behind the title (owner 2026-12-09: choosing ORIGIN hitched for about a second while the GPU built
          // its shaders): a throwaway ORIGIN frame, silent and never shown, so the real one starts at once.
          gpuWarm = true;
          try {
            const quiet = new Proxy({}, { get: () => () => undefined }) as unknown as AudioManager;
            const w = new OriginStage(input, quiet, renderer.width, renderer.height, loadParams(DEFAULT_MOVEMENT), camera, DEFAULT_MOVEMENT);
            w.gpuReady = true;
            w.update(1 / 60);
            const over = view.beginOver(px);
            const liquid = w.renderLiquid(renderer.ctx, over, renderer.width, renderer.height, px);
            if (liquid) view.show(liquid, w.liquidSettings);
            w.dispose();
          } catch (err) {
            console.warn('GPU warm-up skipped:', err);
          }
          view.setActive(false);
        }
        renderer.ctx.setTransform(px, 0, 0, px, 0, 0);
        menu.render(renderer.ctx, renderer.width, renderer.height, dt);
        drawFps();
        work += performance.now() - began;
        requestAnimationFrame(frame);
        return;
      }
      if (!labPaused) stage.update(dt);
      else if (stage instanceof OriginStage) stage.hold();
      const origin = stage instanceof OriginStage ? stage : null;
      if (origin) origin.gpuReady = view !== null;
      const over = view && origin?.usesGpu ? view.beginOver(renderer.pixelRatio) : null;
      const liquid = over && origin ? origin.renderLiquid(renderer.ctx, over, renderer.width, renderer.height, renderer.pixelRatio) : null;
      if (!liquid) stage.render(renderer.ctx, renderer.width, renderer.height);
      sliders.setWeight(stage.handling.state.weight);
      // A stage asks to move on: the new one draws from the next frame.
      if (stage.nextStage) switchTo(stage.nextStage);
      // The closing card was clicked: the run is over, back to the title.
      if (stage instanceof OriginStage && stage.leaveRun) {
        stage.leaveRun = false;
        if (runs.isWatching(stage)) void stopRun('ending');
        title = true;
        menu.show();
      }
      // Cross-fade from the previous stage's last frame.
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
        const on = origin !== null && liquid !== null;
        view.setActive(on);
        if (on && origin) view.show(liquid, origin.liquidSettings);
      }
      // The style (owner 2026-12-08): the stages draw it themselves (no copy of the screen).
      setLook(settings.values.style);
      keepCaptured();
      drawFps();
    } catch (err) {
      running = false; // Stop the loop so one bug does not flood the console.
      reportError(err, 'Game loop');
      return;
    }
    work += performance.now() - began;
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
