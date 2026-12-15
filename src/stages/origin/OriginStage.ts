import type { AudioManager } from '../../core/audio/AudioManager.js';
import { LayerGate, layersFor } from '../../core/audio/MusicLayers.js';
import { SONG_TITLES, songForBoss, type BossSong } from '../../core/audio/PocketSongs.js';
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import type { PlayableStage, StageId } from '../Stage.js';
import { AirField, WakeTrails, type Body } from './AirField.js';
import { drawCell } from './CellRenderer.js';
import { drawEnemy } from './EnemyRenderer.js';
import { OriginSim, isToxic, massOf, type Cell, type Enemy, type Nutrient, type SimEvent } from './OriginSim.js';
import { cellInfo, drawInfoCard, drawMassTag, enemyInfo, nearestTarget, nutrientInfo, trapInfo, type DevTarget } from './DevView.js';
import { fuseFx, stepMote, type Mote } from './Payoff.js';
import { complexOf, hybridInfo, mutationOfKind, type Mutation, type MutationKind } from './Mutations.js';

/** Camouflage blends toward the water; the leech is drawn toward a dark blood red (entries 107–108). */
const WATER: Rgb = [38, 62, 120];
const LEECH_RED: Rgb = [95, 22, 34];

/** The antidote carrier's and the boss's species seeds (fixed, so they always look the same). */
/** Quils' shot: seconds in flight, then seconds of the hit's spray (looks only). */
const QUILL_FLIGHT = 0.12;
const QUILL_HIT = 0.18;
const ANTIDOTE_SEED = 0x0a11d07e;
const BOSS_SEED = 0x0b055eed;

import { CellLibrary, loadCellSeeds } from './CellSeeds.js';
import { LiquidPanel, loadLiquidSettings } from './liquid/LiquidPanel.js';
import { carrierHealth, carrierRadius, carrierShell, paintedCarrier, paintedTrap, stutter, opticsOn, setOptics } from './PaintedOrigin.js';
import { blankCell, mixDesign, type CellDesign, type PourDesign } from '../../core/painting/CellDesign.js';
import { bossBackdrop, tierBackdrop, type CreaturePainter } from './TierBackdrop.js';
import { Opening } from './Opening.js';
import { BOSS_NAMES, OPENING, type BossType } from './OriginConfig.js';
import { drawBulwarkBody, drawBulwarkBubble, drawBulwarkGuard, drawBulwarkWall, drawBulwarkWave } from './BulwarkArt.js';
import { CYAN_INKS, type BackdropFrame, type ZoneGrid } from './Backdrop.js';
import { drawUmbraBody } from './UmbraArt.js';
import { Droplets, blobPath, hash01, drawGlob, drawGlobShadow, drawMireStain, drawSpill, drawToxicBubble, drawToxicRing, drawMireBody } from './MireFx.js';
import { LOOK } from './LookConfig.js';
import { Fx, type FxBatch } from './FxBatch.js';
import { fxCarrierShell, fxTrap } from './FxShapes.js';
import { CanvasPen, curve, InsidePen, type Pen } from './Pen.js';
import { DEFAULT_LIQUID, type LiquidSettings } from './liquid/LiquidConfig.js';
import type { LiquidFrame } from './liquid/LiquidLayer.js';
import { GROUP, LiquidMotion, type LiquidBody } from './liquid/LiquidMotion.js';
import { EDGES, edgeReach, FORM, formRim } from './liquid/LiquidPack.js';
import { drawHyperParts, hyperLook } from './HyperLooks.js';

/** Parts drawn inside the body (owner 2026-12-08: innards stay inside the cell); the rest reach out on purpose. */
/** How far in from the edge innards keep (owner 2026-12-08). */
const INSIDE = 0.8;
const INNARD_KINDS = new Set<string>(['leech', 'spores', 'antibody', 'plague']);
const INNARD_HYPERS = new Set<string>(['Clam', 'Cocoon', 'Vaccine', 'Outbreak', 'Bloodletter', 'Burr', 'Seedbed', 'Hive', 'Fortress', 'Panacea', 'Coral', 'Purger', 'Lancet']);
import { loadCameraSettings, type CameraSettings } from '../../core/camera/CameraSettings.js';
import { Pilot, type View } from '../../core/handling/Pilot.js';
import { MOVEMENTS, type MovementStyle } from '../../core/handling/Movement.js';
import { HoldPrompt } from './HoldPrompt.js';
import { OpeningGuide } from './OpeningGuide.js';
import { ANTIDOTE_TINT, antidoteCross } from './AntidoteArt.js';
import { IntroSkip } from './IntroSkip.js';
import { DnaTreeView } from './DnaTree.js';
import { carried, DNA_FIND, hyperId, kindId, loadDiscovered, saveDiscovered, type FindId } from './Discovery.js';
import { DiscoveryCard } from './DiscoveryCard.js';
import { Microscope } from './Microscope.js';
import { paintedCell, paintedDrop, paintedElectron, paintedEnemy, paintedNutrient, paintedOriginBackground, backdropLayers, backdropVeil, paintedRing, paintedStreak, paintedTether, paintedWake } from './PaintedOrigin.js';
import { mix, rgba, type Rgb } from '../../core/painting/Palette.js';
import { currentLook } from '../../core/rendering/Style.js';
import { PAPER } from '../../core/rendering/CyanTone.js';
import { noise1 } from '../../core/painting/Random.js';
import type { RunPrize } from '../../meta/tree/Rewards.js';

interface Ring {
  x: number;
  y: number;
  age: number;
  duration: number;
  from: number;
  to: number;
  alpha: number;
  width: number;
  rgb: Rgb;
}

/** Ink plumes (0.7, owner: subtle): murky colour a toxic cell leaks into the water, spreading and fading. */
interface Plume {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Radius at birth and when fully spread (world units). */
  r0: number;
  r1: number;
  age: number;
  life: number;
}
/** Plume numbers (proposals): how often a toxic cell leaks, how long a plume lasts, how strong it is at most. */
/** Boss arrival darkening (0.9, owner: the screen darkens when it arrives): how dark at the peak. Proposal. */
const BOSS_ARRIVAL_GLOOM = 0.5;
/**
 * Boss update (owner 2026-12-10): while a boss lives the background turns to its own wash (proposals). The
 * Umbra's level is dark as well, so the change never rests on colour alone.
 */
const BOSS_WASH: Record<BossType, Rgb> = { toxic: [34, 52, 12], shielded: [20, 28, 44], shadow: [10, 6, 18] };
/** Each boss's own light in the water (the usual light is a cold blue-green that would turn the Mire blue). */
const BOSS_LIGHT: Record<BossType, Rgb> = { toxic: [0.075, 0.095, 0.01], shielded: [0.035, 0.07, 0.12], shadow: [0.03, 0.012, 0.05] };
const BOSS_WASH_AMOUNT = 0.2;
/** Each boss's inks for the "Background" style (deep, ink, thin; 0..1): swamp greens, steel, violet. Proposals. */
const BOSS_INKS: Record<BossType, [Rgb, Rgb, Rgb]> = {
  toxic: [[0.035, 0.05, 0.01], [0.17, 0.24, 0.05], [0.55, 0.62, 0.25]],
  shielded: [[0.035, 0.045, 0.07], [0.16, 0.2, 0.27], [0.55, 0.6, 0.68]],
  shadow: [[0.012, 0.006, 0.025], [0.09, 0.05, 0.16], [0.34, 0.27, 0.46]],
}; // light now: each boss has its own background art under it
const PLUME_EVERY = 0.45;
const PLUME_LIFE = 3.2;
const PLUME_ALPHA = 0.16;
const PLUME_MAX = 140;

interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  duration: number;
  size: number;
  /** Absent = the old pale colour. */
  rgb?: Rgb;
  seed?: number;
}

const PALE: Rgb = [170, 240, 225];
const AIR: Rgb = [190, 235, 235];
const SHADOW: Rgb = [2, 4, 12];

/** Cheap deterministic hash to [0, 1) for placing background specks on an endless grid. */
function hash2(ix: number, iy: number, k: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(k, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/**
 * ORIGIN prototype (roadmap Phase 2, milestone 1: sections 2A-2D).
 * The world is endless: the camera follows the main cell, and the pointer steers toward a point in
 * the world. Everything below is drawn in world coordinates unless noted.
 * Keys: M pointer marker, G debug text, R restart.
 */
/** Camera zoom: it zooms out as the main cell grows so the cell looks only a little bigger on screen. */
const MIN_ZOOM = 0.25;
const ZOOM_RATE = 0.8; // per second, how quickly the zoom eases toward its target
/** Mass growth: how quickly the camera pulls back out after you grow (per second; about 12 s to settle). Proposal. */
const GROW_ZOOM_RATE = 0.6; // was 0.15; owner 2026-12-07: the camera settles to your new size, then a slight zoom-in
/** Seconds between a first find and its card, so you see it happen first (proposal). */
const FIND_DELAY = 1.2;
/** Seconds a new find is pointed out after its card, and seconds per pulse (proposals). */
const SPOTLIGHT_TIME = 5;
const SPOTLIGHT_BEAT = 0.9;
/** The boss clock's heartbeat starts this many seconds before time runs out (ORIGIN 0.9, proposal). */
const BOSS_BEAT_FROM = 20;
/** Mass growth: the background drifts past more slowly the bigger you have grown, per reorganize, down to a floor (owner plan, numbers proposals). */
const PARALLAX_PER_LEVEL = 0.88;
const PARALLAX_FLOOR = 0.35;
const ELECTRONS = 8; // electrons shown around the main cell when the reorganize meter is full

/** Eating (owner 2026-12-08; proposals): bites within this many seconds climb this scale (semitones); a gulp lasts GULP s. */
const EAT_RUN_GAP = 0.7;
const EAT_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
const GULP = 0.18;

/** Seconds the background crossfades when the tier changes (owner 2026-12-08; a proposal). */
const BACKGROUND_FADE = 3.5;

export class OriginStage implements PlayableStage {
  /** How the camera follows the main cell (edited from the tuning panel). */
  readonly camera: CameraSettings;
  nextStage: StageId | null = null;
  /** Called once, on the reorganize that ends the run; `prize` is what it earned, when known. */
  onRunOver: ((won: boolean, song: BossSong) => void) | null = null;
  prize: RunPrize | null = null;
  /** Set by the click on the closing card: the game goes back to the title. */
  leaveRun = false;
  private removeClick: () => void;
  private steerX = 0;
  private steerY = 0;
  readonly handling: HandlingModel;
  readonly sim: OriginSim;
  static readonly help: string[] = ['<b>Hold</b> left click to reorganize once the group is ready (little electrons orbit your cell as the duplicates eat; all eight, spinning fast, means ready) · a short <b>click</b> calls wandering duplicates back'];

  private rings: Ring[] = [];
  private specks: Speck[] = [];
  private plumes: Plume[] = [];
  /** ORIGIN 0.9: the screen darkens as the boss arrives (arrival 1 -> 0), and stays a little darker while it lives. */
  private gloom = 0;
  /** Boss update: how far the background has turned to the boss's wash (0..1, eased), and the health bar's shown fill. */
  private bossBg = 0;
  private shownHp = 1;
  /** The health bar and name (0..1): the Mire's only show once it has surfaced (owner). */
  private barShow = 0;
  /** The Mire's flung droplets, when its splash sounds last played, and whether you were in its sludge. */
  private readonly mireDrops = new Droplets();
  private splatAt = -1;
  private inSludge = false;
  /** The Umbra's recent places on screen (for the red streak its eyes leave when it darts), and its giants' last fuse ticks. */
  private umbraTrail: { x: number; y: number; t: number }[] = [];
  private readonly giantTicks = new Map<number, number>();
  private shiftSoundAt = -1;
  private whisperAt = 0;
  /** The boss clock's heartbeat (ORIGIN 0.9): time to the next beat, and the last beat's pulse (1 -> 0). */
  private beatIn = 0;
  private beat = 0;
  private arrival = 0;
  /** ORIGIN 0.8: music layers from the group size, smoothed so they do not flicker. */
  private readonly musicGate = new LayerGate(0);
  private plumeClock = new Map<number, number>();
  /** Kill feedback (ORIGIN 0.6): bits of a killed enemy flying to your cells to be soaked up. */
  private motes: (Mote & { target: Cell; rgb: Rgb; seed: number })[] = [];
  /** Soft lights at the centre of a fusion (bigger the more were fused). */
  private glows: { x: number; y: number; age: number; duration: number; radius: number }[] = [];
  /** Reorganize bursts (owner 2026-12-08: bigger, more impact): rays, a shockwave to the screen's edge, a hot core. */
  /**
   * Ink left on the paper behind moving things in the full Cyanotype style (owner 2026-12-08: "leaking ink"):
   * small drops that soak in and fade. Numbers are proposals.
   */
  private stains: { x: number; y: number; r: number; c: Rgb; age: number; life: number; seed: number }[] = [];
  private dripFrom = new Map<number, { x: number; y: number }>();
  /** Full Cyanotype: the ink each body leaks as it swims (owner 2026-12-08: a line of liquid ink, not dots). */
  private inkTrails = new Map<number, { c: Rgb; live: boolean; dist: number; since: number; pts: { x: number; y: number; r: number; w: number; age: number; life: number; pool: number }[] }>();
  private bursts: { x: number; y: number; age: number; duration: number; power: number; spin: number }[] = [];
  /** Quils' shots in flight (owner 2026-12-08: visible projectiles; the hit itself is instant in the rules). */
  private quills: { x: number; y: number; tx: number; ty: number; r: number; age: number }[] = [];
  private lastSoakSound = 0;
  /** Camera centre in world coordinates. */
  private camX = 0;
  private camY = 0;
  private flash = 0;
  /** Camera zoom (1 = normal, below 1 = zoomed out) and pixels per screen unit (without zoom). */
  private zoom = 1;
  /** The zoom the camera is easing toward (mass growth: the background is drawn bigger while the zoom lags). */
  private targetZoom = 1;
  /** The background's own scroll position, so it slows as you grow and never jumps when the world rescales. */
  private bgX = 0;
  private bgY = 0;
  private lastCamX = NaN;
  private lastCamY = NaN;
  private uiScale = 1;
  private readonly air = new AirField();
  private readonly wake = new WakeTrails();
  private hurtFlash = 0;
  /** The opening, "the haze" (roadmap milestone 2); null once skipped. Plays on every fresh start (proposal); N skips it. */
  opening: Opening | null = null;
  /** The microscope zoom before the opening (entry 108); null once over or skipped. */
  microscope: Microscope | null = null;
  private readonly pilot: Pilot;
  /** The opening's "hold the left button" sign (entry 110). */
  private readonly holdPrompt = new HoldPrompt();
  /** The opening's lines and words, and where you are held while something comes for your duplicate. */
  private readonly guide = new OpeningGuide();
  private heldAt: { x: number; y: number } | null = null;
  /** Hold the left button to skip the intro (owner, entry 118). */
  private readonly introSkip = new IntroSkip();
  /** The DNA tree in the bottom-left corner (entry 115). */
  private readonly dnaTree = new DnaTreeView();
  /** First-time finds (owner 2026-12-07): what was ever found, what waits for its card, and the card. */
  private found: Set<FindId> | null = null;
  private findQueue: FindId[] = [];
  private findWait = 0;
  private readonly findCard = new DiscoveryCard();
  /** The find being pointed out once its card closes: the duplicate pulses and its DNA slot lights. */
  private spotlight: { id: FindId; time: number } | null = null;
  private openingStep = '';
  /** Fog of war (the opening), at a quarter size. */
  private fogCanvas: HTMLCanvasElement | null = null;
  private blanks = new WeakMap<CellDesign, CellDesign>();
  private readonly darks = new Map<CellDesign, CellDesign>();
  private readonly camos = new Map<CellDesign, CellDesign[]>();
  /** The main cell tinted for its final hybrid (entry 117), by design and colour. */
  private readonly finalTints = new Map<CellDesign, Map<string, CellDesign>>();
  /** Left button held last frame (to spot a press). */
  private wasDown = false;
  /** The lab's E key stands in for the right button there (a right click pauses the lab). */
  /** How far the hold charge got, in eighths (for the rising tone). */
  private chargeStep = 0;
  private vignetteCanvas: HTMLCanvasElement | null = null;
  /** Zone tints (milestone 3): a small picture of the zones on screen, stretched over it (one to darken, one to lighten). */
  private zones: ZoneGrid | null = null;
  /** Scale tiers (roadmap milestone 4): each tier's background, made when first needed. */
  private readonly tierPours = new Map<number, PourDesign>();
  /** The next tier's creatures, blurred, far behind. */
  private zoneShade: HTMLCanvasElement | null = null;
  private zoneGlow: HTMLCanvasElement | null = null;
  private zoneTimer = 0;
  /** Faint streaks drifting along currents (world space). */
  private streaks: { x: number; y: number; vx: number; vy: number; strength: number; life: number; max: number }[] = [];
  /** Seconds since the run ended; null while it is going. */
  private ending: { t: number } | null = null;
  private time = 0;
  private orbitPhase = 0;
  /** A ring round the pointer (a lab tool). */
  showMarker = false;
  /** The dev view (a lab tool, entry 120): a mass number over everything; a card for what the cursor
   * points at while the lab is paused (the mouse free, `!this.input.locked`). */
  devView = false;
  /**
   * The looks: liquid (GPU cells, when the host has a GPU view) -> painted (Canvas 2D) -> old.
   * `painted` is also true in the liquid look: everything that is not a cell is still painted.
   */
  private painted = true;
  private liquid = true;
  /** Set by the host when it can show `renderLiquid` (OriginView). */
  gpuReady = false;
  /** The lab's saved slider values on top of the defaults. */
  readonly liquidSettings: LiquidSettings = { ...DEFAULT_LIQUID, ...loadLiquidSettings() };
  readonly liquidPanel = new LiquidPanel(this.liquidSettings);
  private motion = new LiquidMotion(this.liquidSettings);
  /** The painted species, from the seeds locked in CellSeeds.ts or saved by the cell designer. */
  private cells = new CellLibrary(loadCellSeeds());
  /** Nutrients have no ids; each gets one the first time it is drawn, so it keeps its own shape. */
  private foodIds = new WeakMap<object, number>();
  private nextFoodId = 1;
  /**
   * Camera effects (proposals; expression only). `shake` 0..1 decays after a hit; `kick` briefly pushes
   * the view in (fusing, dividing); `speedZoom` pulls the view out a little at speed. They change only
   * what is shown and where the pointer lands in the world, never the handling (it uses the plain zoom).
   */
  private shake = 0;
  private kick = 0;
  private speedZoom = 1;
  private width: number;
  private height: number;
  private lastEatSound = -1;
  /** Eating (owner 2026-12-08): each cell's last gulp (it squashes), and the run of quick bites (the pitch climbs). */
  private gulps = new Map<number, number>();
  private eatRun = 0;
  private lastEat = -9;
  /** Darker versions of giants' designs as their time runs out. */
  private dimmed = new Map<CellDesign, CellDesign[]>();

  constructor(
    private input: MouseInput,
    readonly audio: AudioManager,
    width: number,
    height: number,
    params: HandlingParams,
    camera?: CameraSettings,
    movement?: MovementStyle,
  ) {
    this.camera = camera ?? loadCameraSettings();
    this.width = width;
    this.height = height;
    // The world starts at (0, 0) and has no edges.
    this.handling = new HandlingModel(0, 0, params, movement);
    this.pilot = new Pilot(input, this.handling, this.camera);
    this.handling.reset(0, 0);
    this.sim = new OriginSim(0, 0, Math.floor(Math.random() * 1e9));
    this.zoom = this.sim.config.cameraCloser;
    this.resize(width, height);
    this.sim.reset(0, 0);
    this.opening = new Opening(this.sim);
    this.microscope = new Microscope(Math.floor(Math.random() * 1e6));

    this.removeClick = input.onClick((button) => {
      if (button !== 0) return;
      // After the run, a click closes its card (once it has been up a moment).
      // (Reorganizing is a hold and gathering a press: both are read every frame in update.)
      if (this.ending && this.ending.t > 2.2) this.leaveRun = true;
    });
    this.audio.playMusic('origin');
  }

  /** Endless ORIGIN (the shareable ORIGIN-only edition): the goal is never reached, so there is no ending. */
  endless = false;

  makeEndless(): void {
    this.endless = true;
    this.sim.config.goal = Infinity;
  }

  /** Behind the title: a small well-fed group in open water, nothing hunting it. */
  showcase(): void {
    this.isShowcase = true;
    this.microscope = null;
    this.opening?.skip();
    const c = this.sim.config;
    c.hunterStartLevel = c.mutationStartLevel = 99;
    c.hungerRates = [0];
    c.autoFuseDelay = c.goal = 1e9;
    for (let i = 0; i < 12; i++) this.sim.spawnExtra(this.sim.main.x + Math.cos(i * 2.4) * (50 + i * 8), this.sim.main.y + Math.sin(i * 2.4) * (50 + i * 8));
  }

  /** A lab shortcut: straight to the end of a won run (its reward card), as if it had just reorganized. */
  skipToEnding(): void {
    if (this.sim.phase === 'complete') return;
    this.microscope = null;
    this.opening?.skip();
    this.sim.phase = 'complete';
  }

  /** Things attached to this stage (the mutation lab) that go away with it. */
  readonly attached: { dispose(): void }[] = [];
  /** The title screen's swimming cells (not a run). */
  private isShowcase = false;
  /** Hears every sim step and its events (the quiet run log, log entry 98). Changes nothing in play. */
  stepListener: ((dt: number, events: readonly SimEvent[]) => void) | null = null;

  dispose(): void {
    for (const a of this.attached) a.dispose();
    this.liquidPanel.close();
    this.removeClick();
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    const scale = Math.min(width, height) / 1000;
    this.uiScale = scale;
    this.handling.scale = scale / this.zoom;
    this.sim.resize(width, height, scale);
  }

  /** Nothing moves this frame, not even the liquid (the lab's pause). */
  hold(): void {
    this.frameDt = 1e-5; // not 0: speeds are measured over it
  }

  update(dt: number): void {
    if (this.findCard.open) {
      // The game waits under the card; the mouse steers nothing meanwhile.
      this.input.takeDelta();
      this.findCard.update(dt, this.input.isDown(0), this.input.isDown(2)); // right click: MORE
      this.hold();
      return;
    }
    this.frameDt = dt;
    // Hold the left button through the intro to skip it (owner, entry 118); not in the lab.
    const intro = (this.microscope !== null || this.inOpening) && this.attached.length === 0 && !this.isShowcase;
    if (this.introSkip.update(dt, intro, this.input.isDown(0))) {
      this.skipOpening();
      this.sim.holding = false;
    }
    if (this.microscope) {
      // The microscope zoom (entry 108): the world waits under it; a click hurries it along.
      const m = this.microscope;
      m.button(this.input.isDown(0));
      this.input.takeDelta(); // the mouse steers nothing yet
      m.update(dt);
      if (!m.done) return;
      this.microscope = null;
      this.pop();
    }
    this.time += dt;
    // Electrons move by a running angle, so changing their speed (ready, holding) never makes them jump.
    this.orbitPhase += dt * ((this.sim.groupReady ? 3.2 : 1.4) + 7 * this.sim.charge);
    const scale = this.uiScale;
    // Zoom out as the main cell grows (the cell gets much bigger in the world, a little bigger on screen).
    const c = this.sim.config;
    // The zoom only changes when you reorganize (growth between reorganizations does not move it).
    // Boss update 2 (owner 2026-12-10): the camera pulls out for a boss fight.
    const bossZoom = this.sim.boss && !this.sim.boss.dying ? c.bossZoom : 1;
    const targetZoom = bossZoom * c.cameraCloser * Math.min(1, Math.max(MIN_ZOOM, Math.pow(1 / (1 + c.levelGrowth * this.sim.sizeTier), c.zoomExponent)));
    // The camera eases to the zoom for the current level. Pulling back out after growing is slow (about 12 s); other zoom changes ease at the usual rate.
    this.zoom += (targetZoom - this.zoom) * (1 - Math.exp(-(this.zoom > targetZoom * 1.01 && c.massGrowth ? GROW_ZOOM_RATE : ZOOM_RATE) * dt));
    this.sim.viewZoom = this.zoom;
    // ORIGIN 0.8 (owner): the number of duplicates changes the music, in stages.
    this.audio.setMusicLayers(this.musicGate.step(layersFor(this.sim.duplicateCount), dt));
    // Owner 2026-12-04 (entry 100): the song of the boss this run will face (the lab can pick one); the
    // title screen's showcase keeps the soft music.
    this.audio.setSong(this.isShowcase ? 'soft' : (this.audio.songOverride ?? songForBoss(this.sim.upcomingBoss, this.sim.songVariant)));
    this.targetZoom = targetZoom;
    this.sim.viewTargetZoom = targetZoom;
    this.sim.viewX = this.camX;
    this.sim.viewY = this.camY;
    // Keep the handling feeling the same on screen: distances and speeds grow as the world gets bigger on screen.
    // A big main cell swims a little slower (owner 2026-12-08).
    this.handling.scale = (this.uiScale / Math.max(this.zoom, 0.05)) * this.sim.bigSlowdown * this.sim.sludgeSpeed;
    // Camera effects: a slight pull-out at speed, a faint breathing when the group is ready to fuse.
    const sn = Math.min(1, this.handling.state.speedNorm);
    const wantSpeedZoom = this.ending ? 1 : 1 - 0.045 * sn * sn + (this.sim.groupReady ? 0.006 * Math.sin(this.time * 2.4) : 0);
    this.speedZoom += (wantSpeedZoom - this.speedZoom) * (1 - Math.exp(-1.6 * dt));
    this.kick *= Math.exp(-3.2 * dt);
    this.shake = Math.max(0, this.shake - dt * 2.5);
    // Where the mouse wants you to go. The camera effects are left out: they must not tug at the steering
    // (the old movement did read the pointer through the divide/reorganize kick).
    const steer = this.pilot.target(this.sight(this.handling.style === 'classic' ? this.view : this.zoom * this.speedZoom));
    if (this.opening?.running) {
      // The cell can only move within the screen while the camera is still.
      const kx = (this.width / 2 / this.view) * 0.92;
      const ky = (this.height / 2 / this.view) * 0.92;
      steer.x = Math.max(this.camX - kx, Math.min(this.camX + kx, steer.x));
      steer.y = Math.max(this.camY - ky, Math.min(this.camY + ky, steer.y));
    }
    // The opening holds you still while a hunter or a toxic cell comes for your duplicate.
    if (!this.opening?.held) this.heldAt = null;
    else {
      this.heldAt ??= { x: this.handling.state.x, y: this.handling.state.y };
      steer.x = this.heldAt.x;
      steer.y = this.heldAt.y;
      steer.ride = false;
    }
    if (this.ending) {
      // The run is over: the cell stays where it is under the closing card.
      steer.x = this.handling.state.x;
      steer.y = this.handling.state.y;
    }
    this.steerX = steer.x;
    this.steerY = steer.y;
    this.sim.config.followCarry = MOVEMENTS[this.handling.style].groupCarry;
    // In the Mire's sludge you are heavy too: slower to get going and to turn (owner).
    this.handling.update(dt * (0.5 + 0.5 * this.sim.sludgeSpeed), steer.x, steer.y, steer.ride);
    if (!this.opening?.running && !this.ending) {
      const hs = this.handling.state;
      const cur = this.sim.currentAt(hs.x, hs.y);
      const push = this.sim.config.currentPushMain * dt;
      hs.x += cur.vx * push;
      hs.y += cur.vy * push;
      // A guard giant's slam carries you off.
      hs.x += this.sim.knockX * dt;
      hs.y += this.sim.knockY * dt;
      // Nothing swims through an enemy it cannot eat (owner).
      this.sim.keepOut(hs);
      // Bastion closed (entry 116): you slow down inside the shell.
      if (this.sim.bastionClosed) {
        hs.x -= hs.vx * dt * 0.6;
        hs.y -= hs.vy * dt * 0.6;
      }
    }
    // The final hybrid's ability (entry 116), aimed where the pointer steers: right button, and since
    // entry 117 (owner: no reorganizing after the final, mouse only) the left button too.
    const abilityDown = this.input.isDown(1) || (this.sim.dna.final !== null && this.input.isDown(0));
    this.sim.setAbility(abilityDown && !this.ending && !this.opening?.running, steer.x, steer.y);

    // Left button: a press gathers wandering duplicates, holding it reorganizes (roadmap milestone 1).
    const down = this.input.isDown(0) && !this.ending;
    if (down && !this.wasDown) this.sim.gather();
    this.wasDown = down;
    this.sim.holding = down;
    // A rising tone while the hold charges: soft notes climbing a scale, so holding sounds like it builds.
    const step = Math.floor(this.sim.charge * 8);
    if (step > this.chargeStep && this.sim.groupReady) {
      const scaleHz = [262, 294, 330, 392, 440, 523, 587, 659];
      this.audio.playTone({ freq: scaleHz[Math.min(7, step)] ?? 659, duration: 0.18, gain: 0.05 + 0.01 * step, type: 'triangle' });
    }
    this.chargeStep = step;

    const s = this.handling.state;
    if (this.opening?.step !== 'hold') this.sim.introFuse = false; // skipped: the next reorganize writes DNA as usual
    this.sim.step(dt, { x: s.x, y: s.y, vx: s.vx, vy: s.vy, speedNorm: s.speedNorm, heading: s.heading });
    const events = this.sim.drainEvents();
    this.stepListener?.(dt, events);
    for (const event of events) this.onEvent(event, scale);
    // The Umbra in the dark, now and then: a far whisper from where it lurks, and a slow heartbeat.
    const ub = this.sim.boss;
    if (ub && !ub.dying && this.sim.bossType === 'shadow' && this.sim.bossPhase !== 'intro' && this.time >= this.whisperAt) {
      this.whisperAt = this.time + 5 + Math.random() * 6;
      const { pan } = this.heard(ub.x, ub.y);
      const f = 900 + Math.random() * 900;
      this.audio.playNoise({ duration: 1.2, gain: 0.018, from: f, to: f * 1.6, filter: 'bandpass', q: 9, attack: 0.5, pan });
      this.audio.playNoise({ duration: 0.9, gain: 0.012, from: f * 2.1, to: f * 1.4, filter: 'bandpass', q: 9, attack: 0.4, delay: 0.5, pan });
      for (const [i, g] of [0.07, 0.05].entries()) this.audio.playTone({ freq: 48, endFreq: 40, duration: 0.18, gain: g, type: 'sine', delay: 1.4 + i * 0.28 });
    }
    // The Umbra's giants tick, quicker as their fuses run down.
    for (const e of this.sim.enemies) {
      if (e.fuse < 0 || e.dying || !this.visible(e.x, e.y, e.radius * 4)) {
        this.giantTicks.delete(e.id);
        continue;
      }
      const every = 0.12 + 0.9 * (e.fuse / this.sim.config.giantFuse);
      const last = this.giantTicks.get(e.id) ?? -1;
      if (this.time - last < every) continue;
      this.giantTicks.set(e.id, this.time);
      const { pan, vol } = this.heard(e.x, e.y);
      this.audio.playTone({ freq: 880 + 600 * (1 - e.fuse / this.sim.config.giantFuse), duration: 0.06, gain: 0.03 * vol, pan });
    }
    // Into the Mire's sludge, and out again: a thick squelch.
    const sludged = this.sim.sludge > 0.5;
    if (sludged !== this.inSludge) {
      this.inSludge = sludged;
      this.audio.playNoise({ duration: sludged ? 0.5 : 0.3, gain: 0.08, from: sludged ? 900 : 300, to: sludged ? 150 : 900, filter: 'lowpass', q: 5 });
      if (sludged) this.audio.playTone({ freq: 120, endFreq: 70, duration: 0.4, gain: 0.07, type: 'triangle' });
    }
    this.updateStreaks(dt);
    if (this.opening) this.updateOpening(dt, events, scale);
    // After the boss, the hold prompt comes back (a few seconds on) to say the last reorganize is yours.
    const lastHold = (this.sim.bossBeaten || this.sim.bossLost) && this.sim.groupReady && this.sim.readyFor > 3;
    this.holdPrompt.update(dt, (this.opening?.step === 'hold' || lastHold) && this.sim.phase === 'playing');
    this.guide.update(dt, this.opening?.guide() ?? null);
    this.dnaTree.update(dt, this.sim.dna, this.sim.holding, this.sim.abilityReady);
    this.stepFinds(dt);
    this.stepSpotlight(dt);

    if (this.sim.phase === 'complete' && !this.ending) {
      this.ending = { t: 0 };
      for (const [i, f] of [392, 494, 587].entries()) this.audio.playTone({ freq: f, duration: 3, gain: 0.07, delay: 0.4 + i * 0.12 });
      this.onRunOver?.(!this.sim.bossLost, (this.audio.songOverride !== 'alone' && this.audio.songOverride) || songForBoss(this.sim.upcomingBoss, this.sim.songVariant));
    }
    if (this.ending) this.ending.t += dt;

    for (const ring of this.rings) ring.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.duration);
    this.updateMotes(dt);
    for (const g of this.glows) g.age += dt;
    this.glows = this.glows.filter((g) => g.age < g.duration);
    this.stepStains(dt);
    for (const b of this.bursts) b.age += dt;
    for (const q of this.quills) q.age += dt;
    this.quills = this.quills.filter((q) => q.age < QUILL_FLIGHT + QUILL_HIT);
    this.bursts = this.bursts.filter((b) => b.age < b.duration);
    this.ooze(dt);
    for (const p of this.specks) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-2 * dt);
      p.vy *= Math.exp(-2 * dt);
    }
    this.specks = this.specks.filter((p) => p.age < p.duration);
    this.stepPlumes(dt);
    this.arrival = Math.max(0, this.arrival - dt / 4);
    const living = this.sim.boss && !this.sim.boss.dying ? 1 : 0;
    this.bossBg += (living - this.bossBg) * (1 - Math.exp(-dt / 1.5));
    this.gloom += (BOSS_ARRIVAL_GLOOM * Math.sin(Math.PI * Math.min(1, this.arrival * 1.2)) - this.gloom) * (1 - Math.exp(-dt * 3));
    this.stepBossClock(dt);
    this.flash = Math.max(0, this.flash - dt * 1.6);
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.2);
    const dx = s.x - this.camX;
    const dy = s.y - this.camY;
    if (this.opening?.running) {
      // The opening: the camera stays still on the first screen (the map is not open yet).
      this.camX = this.opening.anchor.x;
      this.camY = this.opening.anchor.y;
    } else [this.camX, this.camY] = this.pilot.follow(dt, this.sight(this.zoom), s.x, s.y);

    // Air particles are pushed aside by everything that moves; cells leave wakes.
    const bodies: Body[] = [];
    const wakeCells: { id: number; x: number; y: number }[] = [];
    for (const cell of this.sim.cells) {
      if (cell.state === 'dying') continue;
      bodies.push({ x: cell.x, y: cell.y, radius: cell.radius, vx: cell.vx, vy: cell.vy });
      wakeCells.push(cell);
    }
    for (const e of this.sim.enemies) if (!e.dying) bodies.push({ x: e.x, y: e.y, radius: e.radius, vx: e.vx, vy: e.vy });
    this.air.update(dt, { cx: this.camX, cy: this.camY, halfW: this.width / 2 / this.view, halfH: this.height / 2 / this.view }, bodies, scale);
    this.wake.update(wakeCells);
  }

  /** A red edge for the hurt flash, painted once per screen shape at a quarter size. */
  /** The boss, its minions and antidote shards. */
  /** The Umbra is not drawn as a cell (owner): drawUmbra shows its shadow near you, and its red eyes. */
  private umbraHidden(e: Enemy): boolean {
    return e.kind === 'boss' && this.sim.bossType === 'shadow';
  }

  private drawSpecial(ctx: CanvasRenderingContext2D, enemy: Enemy, scale: number): void {
    if (this.umbraHidden(enemy) || this.ownArt(enemy)) return;
    // The boss and its minions share one dark, complex species; antidote shards are the antidote's.
    const boss = enemy.kind === 'boss';
    const r = enemy.radius * (1 + 0.08 * enemy.pulse);
    const heading = boss ? this.turnBoss(enemy, scale) : Math.atan2(enemy.vy, enemy.vx);
    const look = { level: boss ? 4 : 2, time: this.time * (boss ? 0.5 : 1), scale, heading, stretch: 0, readyPulse: 0 };
    const d = this.specialDesign(enemy);
    paintedCell(ctx, { id: enemy.id, x: enemy.x, y: enemy.y, vx: enemy.vx, vy: enemy.vy, radius: r, alpha: enemy.alpha, hunger: 0, isMain: true }, look, d);
  }

  /** Drawn by its own art (BulwarkArt, MireFx) rather than as a cell. */
  private ownArt(e: Enemy): boolean {
    return e.guard || (e.kind === 'boss' && this.sim.bossType !== 'shadow');
  }

  private specialDesign(enemy: Enemy): CellDesign {
    if (enemy.shardGroup > 0) return this.camo(this.cells.mutantIndividual(ANTIDOTE_SEED, enemy.id), 0.4, ANTIDOTE_TINT);
    // The toxic boss and its minions are toxic versions of the boss species (0.9).
    if (this.sim.bossType === 'toxic' && (enemy.kind === 'boss' || enemy.venom)) return this.cells.toxic(null, BOSS_SEED);
    return this.cells.mutant(BOSS_SEED);
  }

  /** The boss turns its body slowly toward where it moves (its raw heading flickers when it is slow). */
  private turnBoss(enemy: Enemy, scale: number): number {
    const want = Math.atan2(enemy.vy, enemy.vx);
    const diff = Math.atan2(Math.sin(want - this.bossHeading), Math.cos(want - this.bossHeading));
    this.bossHeading += diff * Math.min(1, 0.6 * this.frameDt * Math.min(1, Math.hypot(enemy.vx, enemy.vy) / (80 * scale)));
    return this.bossHeading;
  }

  private dangerGlow: HTMLCanvasElement | null = null;
  /** Quick collision warnings: threat id -> brightness (decays fast). */
  private warnings = new Map<number, { v: number; x: number; y: number }>();
  private bossHeading = 0;
  private frameDt = 1 / 60;

  /**
   * Collision warnings (owner, round 8): racing at full speed, the camera trails and you cannot see
   * what you are about to hit. Any threat on a collision course within the next moment (the boss,
   * minions, shards, toxic cells, hunters that can eat you or a duplicate) gives a quick, sharp
   * flash: a short bright arc on the side of your cell facing it, and a small mark where it is (kept
   * on screen). It fades in a fraction of a second once the danger passes. Proposal.
   */
  private drawDangerAhead(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const st = this.handling.state;
    const dt = this.frameDt;
    for (const [id, wv] of this.warnings) {
      wv.v -= dt * 3.5;
      if (wv.v <= 0) this.warnings.delete(id);
    }
    const m = this.sim.main;
    if (this.sim.phase === 'playing' && st.speedNorm > 0.85) {
      const small = m.radius * this.sim.config.duplicateScale * this.sim.config.eatRatio * 0.85;
      const horizon = 1.6; // seconds ahead (was 0.9; owner: earlier)
      for (const e of this.sim.enemies) {
        if (e.dying || this.sim.mimicHidden(e)) continue;
        const danger = e.kind === 'boss' || e.minion || e.shardGroup > 0 || e.kind === 'toxic' || (e.kind === 'hunter' && e.radius >= small);
        if (!danger) continue;
        // Closest approach of the two on their current courses.
        const rx = e.x - m.x;
        const ry = e.y - m.y;
        const vx = e.vx - st.vx;
        const vy = e.vy - st.vy;
        const vv = vx * vx + vy * vy;
        if (vv < 1) continue;
        const t = -(rx * vx + ry * vy) / vv;
        if (t <= 0 || t > horizon) continue;
        const cx = rx + vx * t;
        const cy = ry + vy * t;
        const reach = e.radius + m.radius * 4; // was 2.5; owner: slightly wider
        if (cx * cx + cy * cy > reach * reach) continue;
        const v = 1 - t / horizon;
        const have = this.warnings.get(e.id);
        if (!have || have.v < v) this.warnings.set(e.id, { v: Math.max(v, have?.v ?? 0), x: e.x, y: e.y });
        else {
          have.x = e.x;
          have.y = e.y;
        }
      }
    }
    if (this.warnings.size === 0) return;
    const mx = w / 2 + (m.x - this.camX) * this.view;
    const my = h / 2 + (m.y - this.camY) * this.view;
    const mr = Math.max(6, m.radius * this.view);
    const flick = 0.75 + 0.25 * Math.sin(this.time * 30);
    ctx.save();
    ctx.lineCap = 'round';
    for (const wv of this.warnings.values()) {
      const sx = w / 2 + (wv.x - this.camX) * this.view;
      const sy = h / 2 + (wv.y - this.camY) * this.view;
      const a = Math.atan2(sy - my, sx - mx);
      const alpha = Math.min(1, wv.v * 1.4) * flick;
      // A short bright arc on the side of your cell facing the danger.
      ctx.strokeStyle = `rgba(255,235,225,${0.85 * alpha})`;
      ctx.lineWidth = Math.max(2, mr * 0.22);
      ctx.beginPath();
      ctx.arc(mx, my, mr * 1.7, a - 0.45, a + 0.45);
      ctx.stroke();
      // A small mark where it is, kept just inside the screen.
      const pad = 18;
      const px = Math.min(w - pad, Math.max(pad, sx));
      const py = Math.min(h - pad, Math.max(pad, sy));
      const size = 7 + 5 * wv.v;
      ctx.fillStyle = `rgba(255,90,80,${0.8 * alpha})`;
      ctx.beginPath();
      ctx.moveTo(px + Math.cos(a) * size, py + Math.sin(a) * size);
      ctx.lineTo(px + Math.cos(a + 2.4) * size, py + Math.sin(a + 2.4) * size);
      ctx.lineTo(px + Math.cos(a - 2.4) * size, py + Math.sin(a - 2.4) * size);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
  private vignette(width: number, height: number): HTMLCanvasElement {
    const w = Math.max(16, Math.round(width / 4));
    const h = Math.max(16, Math.round(height / 4));
    let c = this.vignetteCanvas;
    if (!c || c.width !== w || c.height !== h) {
      c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g2 = c.getContext('2d');
      if (g2) {
        const g = g2.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
        g.addColorStop(0, 'rgba(255, 70, 60, 0)');
        g.addColorStop(1, 'rgba(255, 70, 60, 1)');
        g2.fillStyle = g;
        g2.fillRect(0, 0, w, h);
      }
      this.vignetteCanvas = c;
    }
    return c;
  }

  /** The whole stage on one 2D canvas (the painted and old looks, and wherever there is no GPU view). */
  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    this.drawUnder(ctx, width, height);
    ctx.save();
    this.toWorld(ctx, width, height);
    this.drawBodies(ctx);
    for (const e of this.sim.enemies) if ((e.antidote || e.shardGroup > 0) && this.visible(e.x, e.y, e.radius * 3)) this.markAntidote(ctx, e);
    this.drawWorldEffects(ctx);
    // The boss is in front of everything.
    for (const e of this.sim.enemies) if (e.kind === 'boss' && this.visible(e.x, e.y, e.radius * 3)) this.drawSpecial(ctx, e, this.uiScale);
    ctx.restore();
    this.drawScreen(ctx, width, height);
  }

  /** Is the liquid look on? Then the host calls `renderLiquid` instead of `render`. */
  get usesGpu(): boolean {
    return this.gpuReady && this.liquid;
  }

  /** The liquid look: what goes under the cells, what goes over them, and the cells for the GPU to draw. */
  renderLiquid(under: CanvasRenderingContext2D, over: CanvasRenderingContext2D, width: number, height: number, pixelRatio: number): LiquidFrame {
    // Everything small is a list of numbers the GPU draws (Fx); the two canvases only hold the rare big
    // things (the toxic arena, fog, the ending), and the view skips them while they are empty.
    const fx = this.fx;
    fx.begin(this.camX, this.camY);
    this.fxUnder(fx);
    this.drawBossWash(under, width, height);
    this.drawMireGround(under, width, height);
    for (const c of this.sim.cells) if (c.state !== 'dying' && this.visible(c.x, c.y, c.radius * 3)) this.drawCellExtras(fx.over, c, Math.atan2(c.vy, c.vx));
    if (!this.ending) this.drawFinalFx(fx.over);
    // Carriers wear their mutation's parts too (owner, entry 106), so each kind reads at a glance.
    for (const e of this.sim.enemies) {
      if (e.kind !== 'carrier' || e.dying || e.antidote || !e.mutation || e === this.opening?.carrier || !this.visible(e.x, e.y, e.radius * 3)) continue;
      {
        const ce = this.carrierAsCell(e);
        const k = e.mutation.kind;
        this.drawParts(INNARD_KINDS.has(k) ? this.insidePen(fx.over, ce, 1) : fx.over, ce, k, Math.atan2(e.vy, e.vx), 1, this.uiScale);
      }
    }
    this.fxOver(fx);
    if (this.sim.bossType === 'shielded' || this.sim.bossType === 'toxic') {
      over.save();
      this.toWorld(over, width, height);
      this.drawShield(over);
      over.restore();
    }
    over.save();
    this.toWorld(over, width, height);
    for (const e of this.sim.enemies) if ((e.antidote || e.shardGroup > 0) && this.visible(e.x, e.y, e.radius * 3)) this.markAntidote(over, e);
    over.restore();
    this.drawScreen(over, width, height);

    const bodies = this.liquidBodies();
    const bridges = this.motion.step(this.frameDt, bodies, this.sim.phase === 'fusing', this.sim.config.fuseDuration);
    // The DNA bubbles in the main cell are gone (owner, entry 117): the corner tree shows the DNA.
    const [sx, sy] = this.sway();
    return {
      backdrop: this.backdropFrame(width, height, pixelRatio),
      finish: opticsOn(),
      fx,
      bodies,
      bridges,
      view: { camX: this.camX, camY: this.camY, zoom: this.view * pixelRatio, cx: (width / 2 + sx) * pixelRatio, cy: (height / 2 + sy) * pixelRatio, width: width * pixelRatio, height: height * pixelRatio },
      pixelRatio,
      melt: this.motion.melt,
      shade: mix(this.cells.pour.base, [0, 0, 0], 0.45),
    };
  }

  private readonly fx = new Fx();

  /** Everything small that lies under the cells, for the GPU (drawUnder is the 2D canvas's version). */
  private fxUnder(fx: Fx): void {
    const u = fx.under;
    const scale = this.uiScale;
    const base = this.cells.pour.base;
    // Ink stains soaking into the paper (full Cyanotype style), fading as they dry.
    for (const s of this.stains) {
      if (!this.visible(s.x, s.y, s.r * 2)) continue;
      const t = s.age / s.life;
      u.blob(s.x, s.y, s.r * (1 + 0.25 * Math.min(1, t * 4)), s.seed, s.c, 0.6 * (1 - t) ** 1.4);
    }
    // Full Cyanotype: ink lines leaking behind every body, spreading and drying (they replace the wakes).
    const inked = currentLook() === 'cyanotype';
    if (inked) for (const tr of this.inkTrails.values()) {
      const pts = tr.pts;
      if (pts.length < 2) continue;
      const last = pts[pts.length - 1]!;
      if (!this.visible(last.x, last.y, last.r * 40)) continue;
      const out = pts.map((p) => {
        const k = p.age / p.life;
        // It soaks outward as it dries, and fades; pools stay darker for longer.
        return { x: p.x, y: p.y, w: p.w * (1 + 1.2 * k), a: 0.2 * (1 + 0.4 * p.pool) * Math.pow(1 - k, 1.5), dry: 0 }; // no drying: it just disperses (owner 2026-12-08)
      });
      fx.wakes.addInk(out, mix(tr.c, PAPER, 0.55), this.camX, this.camY); // subtle, toward the paper (owner 2026-12-08)
    }
    // A wake takes a pale version of its cell's paint.
    if (!inked) for (const c of this.sim.cells) {
      if (c.state === 'dying' || !this.visible(c.x, c.y, c.radius * 12)) continue;
      fx.wakes.add(this.wake.points(c.id), c.radius, c.isMain ? 0.34 : 0.26, mix(this.cells.individual('player', c.id).body, base, 0.25), this.camX, this.camY);
    }
    this.eachStreak((x, y, dx, dy, w, a) => u.streak(x, y, dx, dy, w, a));
    for (const p of this.air.particles) {
      const speed = Math.hypot(p.vx, p.vy);
      // Fix (owner 2026-12-08): at full speed these drew long lines behind the cells; a stirred mote now only
      // stretches a little (at most a few of its own sizes), and fainter.
      if (speed > 25 * scale) {
        const k = Math.min(0.16, (p.size * 2.5) / speed);
        u.streak(p.x, p.y, p.vx * k, p.vy * k, p.size * (1.5 + p.energy), 0.12 + 0.3 * p.energy);
      }
      else u.disc(p.x, p.y, p.size * 0.8, AIR, 0.12 + 0.4 * p.energy);
    }
    const food = this.sim.config.nutrientRadius * scale;
    if (opticsOn()) {
      const stamp = (x: number, y: number, r: number, a: number): void => {
        if (r > 0 && a > 0.02 && this.visible(x, y, r * 2)) u.soft(x + r * 0.14, y + r * 0.2, r * 1.5, SHADOW, 0.55 * a);
      };
      for (const c of this.sim.cells) if (c.state !== 'dying') stamp(c.x, c.y, c.radius, c.alpha);
      for (const e of this.sim.enemies) if (e.kind !== 'boss') stamp(e.x, e.y, e.radius, e.alpha * (e.dying ? 0.5 : 1));
      for (const n of this.sim.nutrients) stamp(n.x, n.y, food * (n.size ?? 1) * 1.2, 0.8);
    }
    const bit = (x: number, y: number, r: number, phase: number, id: number): void => {
      const d = this.cells.individual('food', id);
      u.food(x, y, r * 1.5 * (1 + 0.12 * Math.sin(phase * 3)), d.skin, d.body, this.time + id * 3.7);
    };
    for (const n of this.sim.nutrients) {
      const r = food * (n.size ?? 1);
      if (this.visible(n.x, n.y, r * 5)) bit(n.x, n.y, r, n.phase, this.foodId(n));
    }
    const m = this.sim.main;
    for (const c of this.sim.cells) {
      if (!this.hungerLine(c)) continue;
      u.thread(m.x, m.y, c.x, c.y, 1 - c.hunger, 1.8 * scale, mix(this.cells.individual('player', c.id).body, base, 0.25), this.time * 2 + c.id);
    }
    this.drawMimicLegs(u);
    for (const b of this.mimicBits(food)) if (this.visible(b.x, b.y, b.r * 5)) bit(b.x, b.y, b.r, b.phase, b.id);
    for (const trap of this.sim.traps) {
      if (!this.visible(trap.x, trap.y, trap.radius * 1.5)) continue;
      fxTrap(u, trap, this.time);
    }
    this.drawPlumes(u);
    for (const e of this.sim.enemies) if (e.kind === 'carrier' && this.visible(e.x, e.y, e.radius * 3)) fxCarrierShell(u, e, this.time, this.carrierDesign(e));
    for (const e of this.sim.enemies) if (e.kind === 'carrier' && !e.antidote && e.mutation?.kind === 'glow' && this.visible(e.x, e.y, e.radius * 4)) this.drawGlow(u, this.carrierAsCell(e));
    for (const c of this.sim.cells) {
      if (c.state === 'dying') continue;
      if (this.hasGlow(c)) this.drawGlow(u, c);
      // A faint halo in the mutation's colour under a healthy mutant duplicate (0.7 step 2).
      else if (c.mutation && !c.mutation.toxic && !c.isMain && c.mutation.kind !== 'camouflage') u.soft(c.x, c.y, c.radius * (2.2 + 0.15 * Math.sin(this.time * 2 + c.id)), this.mutationColour(c.mutation), 0.3);
    }
  }

  /** The effects over the cells, for the GPU (drawWorldEffects is the 2D canvas's version). */
  private fxOver(fx: Fx): void {
    const u = fx.over;
    const scale = this.uiScale;
    this.drawFuseGlows(u);
    for (const ring of this.rings) {
      if (ring.age < 0) continue;
      const t = ring.age / ring.duration;
      const e = 1 - (1 - t) * (1 - t);
      u.ring(ring.x, ring.y, Math.max(0.5, ring.from + (ring.to - ring.from) * e), ring.width * 2, t, ring.rgb, Math.round(ring.x * 3 + ring.y * 7));
    }
    // Drops shrink away instead of fading, like the paint trails.
    for (const p of this.specks) u.drop(p.x, p.y, p.vx, p.vy, p.size * (1 - p.age / p.duration), p.rgb ?? PALE);
    for (const p of this.motes) u.drop(p.x, p.y, p.vx, p.vy, p.size, p.rgb);
    // A spitter's spray (owner 2026-12-09: a thick spray of liquid, not bullets): a wet haze over the stream, and drops
    // drawn out along their flight, shrinking as they slow and spend.
    const venom = this.cells.creature('spitter', 0).body;
    const venomLight = mix(venom, [246, 238, 78], 0.35);
    const globs = this.sim.globs;
    for (let i = 0; i < globs.length; i++) {
      const g = globs[i]!;
      const gr = this.sim.config.spitSize * scale * (g.s ?? 1);
      if (!this.visible(g.x, g.y, gr * 8)) continue;
      const left = Math.min(1, g.life / 0.4);
      // A wet haze round each drop: close together they merge into one thick, misty stream.
      u.soft(g.x, g.y, gr * 5.5, venom, 0.3 * left);
      // Drops poured one after another stay joined by a thinning thread of liquid while they are close: one stream.
      const next = globs[i + 1];
      if (next && next.s !== undefined) {
        const d = Math.hypot(next.x - g.x, next.y - g.y);
        if (d < gr * 7) u.line(g.x, g.y, next.x, next.y, gr * 1.1 * (1 - d / (gr * 7)) * left, venom, 0.85);
      }
      const k = g.k ?? 0.5;
      const sp = Math.max(1e-6, Math.hypot(g.vx, g.vy));
      const px = -g.vy / sp;
      const py = g.vx / sp;
      const size = gr * (0.55 + 0.45 * left);
      // Blobs (owner 2026-12-09: more blobby): a fat round gob that wobbles, with smaller gobs clinging to it.
      const wob = 1 + 0.18 * Math.sin(this.time * 14 + k * 40);
      u.drop(g.x, g.y, g.vx * 0.08, g.vy * 0.08, size * 1.5 * wob, k < 0.3 ? venomLight : venom);
      for (const side of [-1, 1]) {
        const off = size * (0.9 + 0.8 * ((k * (side > 0 ? 7.3 : 3.1)) % 1));
        const lag = size * (side > 0 ? k : 1 - k) * 1.2;
        u.drop(g.x + px * off * side - (g.vx / sp) * lag, g.y + py * off * side - (g.vy / sp) * lag, g.vx * 0.05, g.vy * 0.05, size * (0.7 + 0.2 * Math.sin(this.time * 11 + side + k * 20)), venom);
      }
    }
    this.drawSpores(u, scale);
    this.drawBlooms(u, scale);
    if (this.sim.hasHybrid('purifier')) this.drawPurifierLinks(u, scale);
    this.eachElectron((x, y, size, c, a) => u.bead(x, y, size, c, a));
    if (this.sim.mainGrace > 0) {
      const m = this.sim.main;
      u.ring(m.x, m.y, m.radius * 1.5, 3.5 * scale, 0.45 - 0.3 * (0.5 + 0.5 * Math.sin(this.time * 10)), this.cells.design('player').skin, 77);
    }
  }

  /** Every cell and enemy in view, as the liquid look draws it (the same designs as the painted look). */
  private liquidBodies(): LiquidBody[] {
    const out: LiquidBody[] = [];
    const scale = this.uiScale;
    // Dying cells drain away instead of fading: paint gets smaller, it does not go see-through.
    const drain = (alpha: number): number => Math.sqrt(Math.max(0, alpha));
    for (const e of this.sim.enemies) {
      if (!this.visible(e.x, e.y, e.radius * 3) || this.sim.mimicHidden(e)) continue;
      if (this.umbraHidden(e)) continue; // practically invisible (owner): drawUmbra draws its trace and eyes
      const hunter = e.kind === 'hunter';
      const special = e.kind === 'boss' || e.minion || e.shardGroup > 0;
      let r = e.radius * (1 + 0.1 * e.pulse);
      let ex = e.x;
      let ey = e.y;
      let t = this.time;
      let heading = Math.atan2(e.vy, e.vx);
      let stretch = 0;
      let level = 1;
      if (this.ownArt(e)) continue;
      let grey = 0;
      let design: CellDesign;
      if (e.kind === 'carrier') {
        design = this.carrierDesign(e);
        if (!e.antidote && e.mutation?.kind === 'leech' && e !== this.opening?.carrier) design = this.camo(design, 0.5, LEECH_RED);
        r = carrierRadius(e);
        t *= 0.6;
        level = 3;
        grey = 0.9 * (1 - carrierHealth(e));
      } else if (special) {
        design = this.specialDesign(e);
        r = e.radius * (1 + 0.08 * e.pulse);
        level = e.kind === 'boss' ? 4 : 2;
        if (e.kind === 'boss') {
          t *= 0.5;
          heading = this.turnBoss(e, scale);
        }
        // The shadow boss and its minions are drained of colour (0.9).
        if (this.sim.bossType === 'shadow' && !e.shardGroup) grey = 0.85;
      } else if (e.kind === 'giant') {
        // A giant (owner 2026-12-07): a big, slow hunter-like cell; it greys and shrinks as it is worn down.
        design = this.cells.individual('hunter', e.id);
        t = t * 0.5 + e.id * 5.1;
        level = 3;
        grey = 0.7 * (1 - (e.maxHp > 0 ? Math.max(0, e.hp / e.maxHp) : 1));
        // As its time runs out it darkens and trembles (owner 2026-12-08), more and more toward the end.
        const left = e.fight > 0 ? Math.min(1, e.fight / this.sim.config.siegeTime) : 0;
        const w = left * left;
        if (w > 0.01) {
          design = this.dimmer(design, w);
          const shake = e.radius * 0.045 * w;
          ex += Math.sin(this.time * 47 + e.id) * shake;
          ey += Math.cos(this.time * 53 + e.id * 1.7) * shake;
        }
      } else if (e.kind === 'toxic') {
        design = e.spits ? this.cells.creature('spitter', e.id) : this.cells.toxic(null, e.id);
        if (e.spits) heading = e.aim; // the spitter faces what it sprays at
        r = e.radius * (1 + 0.12 * stutter(e.id, this.time) + 0.1 * e.pulse);
      } else {
        design = this.cells.individual(hunter ? 'hunter' : 'prey', e.id);
        // A mimic is a hunter gone dark (paler while Glow lights it); a thief a darkened prey.
        if (e.mimic) design = e.sprung ? this.cells.creature('mimic', e.id) : this.camo(this.cells.creature('mimic', e.id), 0.3);
        else if (e.thief) design = this.cells.creature('thief', e.id);
        stretch = Math.min(0.6, Math.hypot(e.vx, e.vy) / (300 * scale));
        t = t * (hunter ? 0.9 : 1.2) + e.id * 5.1;
        level = 0;
      }
      if (e.kind === 'carrier' || e.kind === 'toxic' || special) t += e.id * 7.3;
      const group = (hunter || e.kind === 'giant') && !special ? GROUP.hunter : special ? GROUP.boss : GROUP.prey;
      const own = e.spits ? FORM.spitter : e.mimic ? FORM.mimic : e.thief ? FORM.thief : 0;
      const shape = own || (e.kind === 'carrier' && !e.antidote && e !== this.opening?.carrier ? this.formOf(e.mutation?.kind) : 0);
      const reach = e.kind === 'carrier' && !e.antidote && e.mutation?.kind === 'tendrils' ? this.reachFor(e.x, e.y, carrierRadius(e), e.id, 4) : undefined;
      out.push({ reach, form: shape, spin: e.mutation?.kind === 'leech' || own ? heading : this.spinOf(e.id + 50000), key: `e${e.id}`, id: e.id, group, x: ex, y: ey, r: r * drain(e.alpha), heading, stretch, t, design, grey, shiver: 0, level, hunter: hunter && !special && !e.mimic, main: e.kind === 'boss', pulse: e.pulse, murk: e.kind === 'toxic' || (special && this.sim.bossType === 'toxic' && (e.kind === 'boss' || e.venom)) ? 1 : 0 });
    }
        const readyPulse = this.sim.groupReady ? 0.5 + 0.5 * Math.sin(this.time * 4) : 0;
    const maxSpeed = this.handling.params.maxSpeed * this.handling.scale;
    const hs = this.handling.state;
    for (const c of this.sim.cells) {
      const hunger = c.isMain ? 0 : c.hunger;
      const sick = (isToxic(c.mutation) ? 1 + 0.1 * stutter(c.id, this.time) : 1) * (c.mutation?.kind === 'bloat' ? 1 + this.sim.effects(c).bloat : 1);
      const kind = c.isMain ? undefined : c.mutation?.kind;
      // The main cell takes its final hybrid's shape and colour (owner, entry 117).
      const fin = c.isMain ? this.finalLook() : null;
      // Hyper-mutations wear their own model (owner 2026-12-08, HyperLooks).
      const hl = c.isMain ? null : hyperLook(c.mutation);
      // Bloat (entry 106): heavy, the liquid barely sways; frenzy shivers.
      const slow = kind === 'bloat' ? 0.3 : 1;
      out.push({
        form: fin ? fin.form : hl ? hl.form : this.formOf(kind),
        formMix: fin?.mix,
        form2: fin?.form2,
        formMix2: fin?.mix2,
        spin2: fin?.form2 ? (fin.ahead2 ? hs.heading : this.spinOf(c.id) + 1.3) : undefined,
        spin: fin ? (fin.ahead ? hs.heading : this.spinOf(c.id)) : hl ? (hl.ahead ? Math.atan2(c.vy, c.vx) : this.spinOf(c.id)) : kind === 'leech' ? (c.isMain ? 0 : Math.atan2(c.vy, c.vx)) : this.spinOf(c.id),
        reach: kind === 'tendrils' && !hl?.hand ? this.reachFor(c.x, c.y, c.radius, c.id, 3) : undefined,
        key: `c${c.id}`,
        id: c.id,
        group: GROUP.player,
        x: c.x,
        y: c.y,
        r: c.radius * sick * (1 - 0.12 * hunger) * (1 + 0.06 * readyPulse) * drain(c.alpha) * this.gulp(c.id),
        heading: c.isMain ? hs.heading : Math.atan2(c.vy, c.vx),
        stretch: c.isMain ? Math.min(1, hs.speedNorm) * 0.6 : Math.min(1, Math.hypot(c.vx, c.vy) / (maxSpeed * 0.8)),
        t: this.time * (1 + 1.5 * hunger * hunger) * slow + c.id * 7.3,
        // Camouflage (entry 107): blended toward the water's colour, flickering in and out of sight.
        design: fin ? this.finalTint(this.cellDesign(c), fin.colour, fin.k) : hl ? this.finalTint(this.cellDesign(c), hl.colour, hl.k) : kind === 'camouflage' ? this.camo(this.cellDesign(c), 0.78 + 0.17 * Math.sin(this.time * 1.7 + c.id)) : kind === 'leech' ? this.camo(this.cellDesign(c), 0.5, LEECH_RED) : this.cellDesign(c),
        grey: hunger,
        shiver: 0.03 * hunger + (kind === 'frenzy' ? 0.06 : 0),
        level: this.sim.visualLevel,
        hunter: false,
        main: c.isMain,
        // A big main cell's liquid is calmer and smoother (owner 2026-12-08).
        calm: c.isMain ? 1 / (1 + 0.35 * (this.sim.mainGrowth - 1)) : undefined,
        smooth: c.isMain ? Math.min(3, Math.round(this.sim.mainGrowth - 1)) : undefined,
        pulse: c.pulse,
        murk: isToxic(c.mutation) ? 1 : 0,
      });
    }
    return out;
  }

  /** The main cell's look after its final hybrid (owner, entry 117; shapes and colours are proposals). */
  private finalLook(): { form: number; ahead: boolean; colour: Rgb; k: number; mix?: number; form2?: number; mix2?: number; ahead2?: boolean; parts?: string[] } | null {
    const f = this.sim.dna.final;
    if (!f) {
      // Owner 2026-12-08: before its final hybrid, each hyper-mutation is half of the main cell's look: one
      // hyper and your own look share it half and half; two hypers make the whole look between them
      // (colour, outline and parts each half). (The look of each hyper is in HyperLooks.)
      const looks = this.sim.dna.complexes.map((m) => (m ? { m, l: hyperLook(m) } : null)).filter((x) => x?.l) as { m: Mutation; l: NonNullable<ReturnType<typeof hyperLook>> }[];
      if (looks.length === 0) return null;
      const [one, two] = looks as [(typeof looks)[number], (typeof looks)[number] | undefined];
      const newest = two ?? one;
      // A hyper's own full tint is its k (a duplicate wears it at that); half of the look is half of it.
      const colour = two ? (one.l.colour.map((v, i) => (v + (two.l.colour[i] as number)) / 2) as Rgb) : one.l.colour;
      const k = two ? (one.l.k + two.l.k) / 2 : one.l.k * 0.5;
      const parts = looks.filter((x) => x.l.hand).map((x) => x.m.name!);
      return { form: one.l.form, ahead: newest.l.ahead, colour, k, mix: 0.5, form2: two?.l.form, mix2: two ? 0.5 : 0, ahead2: two?.l.ahead, parts };
    }
    switch (f.kind) {
      case 'spear': return { form: FORM.spear, ahead: true, colour: [240, 120, 70], k: 0.45 };
      case 'bastion': return { form: FORM.bastion, ahead: false, colour: [150, 175, 205], k: 0.5 };
      case 'garden': return { form: FORM.garden, ahead: false, colour: [130, 220, 120], k: 0.45 };
      case 'mirror': return { form: FORM.mirror, ahead: true, colour: [215, 205, 255], k: 0.5 };
      case 'pandemic': return { form: FORM.blight, ahead: false, colour: [150, 40, 70], k: 0.55 };
      case 'blight': return { form: FORM.pandemic, ahead: false, colour: [150, 195, 60], k: 0.55 };
      case 'leviathan': {
        // Its version shows in its colour: spikes red, shell steel, cleanser pale.
        const colour: Rgb = f.main === 'spikes' ? [190, 60, 50] : f.main === 'shell' ? [90, 120, 150] : [210, 235, 240];
        return { form: FORM.leviathan, ahead: true, colour, k: 0.65 };
      }
    }
    return null;
  }

  private finalTint(d: CellDesign, colour: Rgb, k: number): CellDesign {
    let byColour = this.finalTints.get(d);
    if (!byColour) {
      byColour = new Map();
      this.finalTints.set(d, byColour);
    }
    const key = colour.join(',') + ':' + k;
    let b = byColour.get(key);
    if (!b) {
      const m = (c: Rgb): Rgb => mix(c, colour, k);
      b = { ...d, skin: m(d.skin), body: m(d.body), nucleus: m(d.nucleus), heart: m(d.heart), granule: m(d.granule), partA: m(d.partA), partB: m(d.partB), fold: m(d.fold), spotColour: m(d.spotColour) };
      byColour.set(key, b);
    }
    return b;
  }

  /** Body shapes by mutation (owner 2026-12-04, entry 106): the cleanser a plus, spikes spiky. */
  private formOf(kind: string | undefined): number {
    return kind === 'cleanser' ? FORM.plus : kind === 'spikes' ? FORM.spiky : kind === 'leech' ? FORM.leech : FORM.none;
  }

  /**
   * Tendrils (owner, entry 107): the liquid reaches toward nearby duplicates (the ones it can latch onto),
   * up to `most` of them; with none near, a few short tendrils probe the water.
   */
  private reachFor(x: number, y: number, r: number, id: number, most: number): number[] {
    const range = Math.max(r * 4, this.sim.config.tendrilLink * this.sim.scale);
    const near: [number, number][] = [];
    for (const o of this.sim.cells) {
      if (o.isMain || o.state === 'dying' || (o.x === x && o.y === y)) continue;
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < range && d > r) near.push([d, Math.atan2(o.y - y, o.x - x)]);
    }
    near.sort((a, b) => a[0] - b[0]);
    const out: number[] = [];
    const t = this.time;
    for (const [i, [d, a]] of near.slice(0, most).entries()) {
      const sway = Math.sin(t * 2.1 + id + i * 1.7);
      out.push(a + 0.12 * sway, Math.min(2.4, Math.max(0.3, ((d - r) / r) * 0.9)) * (0.85 + 0.15 * sway));
    }
    if (out.length === 0) {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + t * 0.3 + id;
        out.push(a + 0.3 * Math.sin(t * 0.9 + i), 0.45 + 0.35 * Math.sin(t * 1.3 + id + i * 2.1));
      }
    }
    return out;
  }

  /** The world angle of a shaped body (carriers, as stand-in cells, have ids from 50000 up and turn slower). */
  private spinOf(id: number): number {
    return id >= 50000 ? this.time * 0.25 + (id - 50000) : this.time * 0.6 + id;
  }

  /** A carrier as a stand-in cell, so it can wear its mutation's parts like a duplicate does. */
  private carrierAsCell(e: Enemy): Cell {
    return { x: e.x, y: e.y, radius: carrierRadius(e), id: e.id + 50000, lifeCharge: 1, host: null, mutation: e.mutation, vx: e.vx, vy: e.vy } as unknown as Cell;
  }

  private hasGlow(cell: Cell): boolean {
    return !cell.isMain && (cell.mutation?.kind === 'glow' || cell.hybrid === 'lantern');
  }

  /** What a duplicate wears on top of its body: mutation parts, symbiote feelers, a hybrid's parts and gold rim (both looks). */
  private drawCellExtras(pen: Pen, cell: Cell, heading: number, spin?: number): void {
    if (cell.isMain) {
      // The main cell wears its newest hyper-mutation's parts (owner 2026-12-08), smaller, until its final hybrid.
      for (const name of this.finalLook()?.parts ?? []) drawHyperParts(INNARD_HYPERS.has(name) ? new InsidePen(pen, cell.x, cell.y, () => cell.radius * INSIDE) : pen, name, cell.x, cell.y, cell.radius, heading, this.time, cell.id);
      return;
    }
    const scale = this.uiScale;
    const kind = cell.mutation?.kind ?? null;
    const swell = kind === 'bloat' ? 1 + this.sim.effects(cell).bloat : 1;
    const hl = hyperLook(cell.mutation);
    const inner = this.insidePen(pen, cell, swell, spin);
    if (hl?.hand) {
      // A hand-designed hyper (owner 2026-12-08) wears its own parts; the innards stay inside its body.
      const name = cell.mutation!.name!;
      drawHyperParts(INNARD_HYPERS.has(name) ? inner : pen, name, cell.x, cell.y, cell.radius * swell, heading, this.time + cell.id * 0.37, cell.id);
    } else {
      if (kind) this.drawParts(INNARD_KINDS.has(kind) ? inner : pen, cell, kind, heading, swell, scale);
      // A complex duplicate (entry 115) and a support pair wear both its kinds' parts.
      const second = cell.mutation?.pair?.[1];
      if (second && second !== kind) this.drawParts(INNARD_KINDS.has(second) ? inner : pen, cell, second, heading, 1, scale);
    }
    if (cell.symbiote) this.drawSymbiote(pen, cell, scale);
    if (cell.hybrid) {
      // A hybrid duplicate wears the parts of its whole recipe, and a gold rim.
      for (const k of hybridInfo(cell.hybrid).recipe) if (k !== kind) this.drawParts(pen, cell, k, heading, 1, scale);
      pen.circle(cell.x, cell.y, cell.radius * 1.12, Math.max(1, 1.6 * scale), [255, 215, 120], 0.9);
    }
  }

  /**
   * A pen that keeps innards inside this cell's body (owner 2026-12-08): the same outline and turn the
   * liquid body is drawn with, a little inside it. Carriers (ids from 50000) wear their kind's outline.
   */
  private insidePen(pen: Pen, cell: Cell, swell: number, spin?: number): Pen {
    const kind = cell.mutation?.kind;
    const carrier = cell.id >= 50000;
    const hl = carrier ? null : hyperLook(cell.mutation);
    const form = hl ? hl.form : this.formOf(kind);
    const along = Math.atan2(cell.vy, cell.vx);
    const turn = spin ?? (hl ? (hl.ahead ? along : this.spinOf(cell.id)) : kind === 'leech' ? along : this.spinOf(cell.id));
    // In play: the edge the liquid body was last drawn with (stretch, waves, soft-body rim and all).
    const edge = spin === undefined ? EDGES.get(carrier ? `e${cell.id - 50000}` : `c${cell.id}`) : undefined;
    if (edge && edge.stamp > 0) return new InsidePen(pen, cell.x, cell.y, (a) => edgeReach(edge, a) * INSIDE);
    const R = cell.radius * swell * (1 - 0.12 * (cell.hunger ?? 0)) * INSIDE;
    return new InsidePen(pen, cell.x, cell.y, (a) => R * (form ? formRim(form, a - turn) : 1));
  }

  /** The cross on the antidote carrier and on each of its pieces. */
  private markAntidote(ctx: CanvasRenderingContext2D, e: Enemy): void {
    antidoteCross(ctx, e.x, e.y, e.shardGroup > 0 ? e.radius : carrierRadius(e), e.alpha);
  }

  private carrierDesign(e: Enemy): CellDesign {
    // The opening's carrier is a carrier of your own kind of cell, in its usual colours: what you become.
    if (e === this.opening?.carrier) return this.cells.design('player');
    if (e.antidote) return this.camo(this.cells.mutant(ANTIDOTE_SEED), 0.4, ANTIDOTE_TINT);
    return this.cells.mutant(e.mutation?.seed ?? e.id);
  }

  /** Shake: a slow, small sway strongest right after a hit (a fast jitter read as the game stuttering). */
  private sway(): [number, number] {
    const amp = this.shake * this.shake * 6 * this.uiScale;
    return [noise1(11, this.time * 7) * amp, noise1(12, this.time * 7) * amp];
  }

  private toWorld(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const [sx, sy] = this.sway();
    ctx.translate(width / 2 + sx, height / 2 + sy);
    ctx.scale(this.view, this.view);
    ctx.translate(-this.camX, -this.camY);
  }

  /** Background, specks, food, threads and traps: everything behind the cells. */
  private drawUnder(ctx: CanvasRenderingContext2D, width: number, height: number, background = true): void {
    const scale = this.uiScale;
    if (background) {
      this.drawBackground(ctx, width, height);
      this.drawBossWash(ctx, width, height);
      this.drawMireGround(ctx, width, height);
      if (!this.ending && this.bossBg <= 0.5) this.drawZones(ctx, width, height);
    }
    ctx.save();
    this.toWorld(ctx, width, height);
    const pen = new CanvasPen(ctx);
    this.eachStreak((x, y, dx, dy, w, a) => paintedStreak(ctx, x, y, dx, dy, w, a));
    this.air.draw(ctx, scale, (x, y, dx, dy, width, alpha) => paintedStreak(ctx, x, y, dx, dy, width, alpha));
    if (opticsOn()) this.drawShadows(ctx);
    this.drawNutrients(ctx, scale);
    this.drawTethers(ctx);

    for (const trap of this.sim.traps) {
      if (!this.visible(trap.x, trap.y, trap.radius * 1.5)) continue;
      paintedTrap(ctx, trap, this.time);
    }
    this.drawPlumes(pen);
    ctx.restore();
  }

  /** Toxic cells on screen leak a puff of ink now and then; puffs drift a little, spread and fade. */
  private stepPlumes(dt: number): void {
    for (const p of this.plumes) {
      p.age += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= Math.exp(-0.8 * dt);
      p.vy *= Math.exp(-0.8 * dt);
    }
    this.plumes = this.plumes.filter((p) => p.age < p.life);
    const alive = new Set<number>();
    for (const e of this.sim.enemies) {
      if (e.kind !== 'toxic' || e.dying || !this.visible(e.x, e.y, e.radius * 4)) continue;
      alive.add(e.id);
      const t = (this.plumeClock.get(e.id) ?? Math.random() * PLUME_EVERY) - dt;
      if (t > 0 || this.plumes.length >= PLUME_MAX) {
        this.plumeClock.set(e.id, Math.max(t, 0));
        continue;
      }
      this.plumeClock.set(e.id, PLUME_EVERY * (0.7 + 0.6 * Math.random()));
      const a = Math.random() * Math.PI * 2;
      const off = e.radius * 0.5;
      // Left behind as the cell moves (it keeps a little of the cell's motion), with a slow random drift.
      this.plumes.push({
        x: e.x + Math.cos(a) * off,
        y: e.y + Math.sin(a) * off,
        vx: e.vx * 0.15 + Math.cos(a) * e.radius * 0.25,
        vy: e.vy * 0.15 + Math.sin(a) * e.radius * 0.25,
        r0: e.radius * 0.8,
        r1: e.radius * (2.6 + Math.random()),
        age: 0,
        life: PLUME_LIFE * (0.8 + 0.4 * Math.random()),
      });
    }
    for (const id of this.plumeClock.keys()) if (!alive.has(id)) this.plumeClock.delete(id);
  }

  /** The Bulwark's defensive bubble (owner): a thick domed membrane with glints sliding round it. */
  private drawShield(ctx: CanvasRenderingContext2D): void {
    if (this.sim.bossType === 'toxic') return this.drawMire(ctx);
    const b = this.sim.boss;
    if (!b || this.sim.bossType !== 'shielded') return;
    const t = this.time;
    const a = this.sim.arena;
    if (a) drawBulwarkWall(ctx, a.x, a.y, a.r, t, (x, y, r) => this.visible(x, y, r));
    const R = b.radius * this.sim.config.shieldReach;
    if (!this.visible(b.x, b.y, R * 1.2)) return;
    ctx.save();
    ctx.globalAlpha = b.alpha;
    drawBulwarkBody(ctx, b.x, b.y, b.radius, this.turnBoss(b, this.uiScale), t, b.pulse, Math.min(1, this.sim.bossHealth));
    ctx.restore();
    if (!this.sim.shieldUp) return;
    // Its facets light on your side as you press on it.
    const near = Math.max(0, 1 - Math.max(0, Math.hypot(this.sim.main.x - b.x, this.sim.main.y - b.y) - R) / (R * 0.35));
    drawBulwarkBubble(ctx, b.x, b.y, R, t, near, Math.atan2(this.sim.main.y - b.y, this.sim.main.x - b.x));
  }

  private drawMire(ctx: CanvasRenderingContext2D): void {
    // Every body of it (it splits), the dying ones draining away.
    for (const b of this.sim.enemies) {
      if (b.kind !== 'boss' || !this.visible(b.x, b.y, b.radius * 2.5)) continue;
      ctx.save();
      ctx.globalAlpha = b.alpha;
      drawMireBody(ctx, b.x, b.y, b.radius * Math.sqrt(Math.max(0, b.alpha)), this.turnBoss(b, this.uiScale), this.time, b.pulse, Math.min(1, this.sim.bossHealth), b.id * 1.7);
      ctx.restore();
    }
  }

  private drawPlumes(pen: Pen): void {
    for (const p of this.plumes) {
      const k = p.age / p.life;
      const r = p.r0 + (p.r1 - p.r0) * (1 - (1 - k) * (1 - k));
      // Fades in quickly, then thins out as it spreads.
      if (this.visible(p.x, p.y, r)) pen.soft(p.x, p.y, r, [106, 145, 58], PLUME_ALPHA * Math.min(1, k * 6) * (1 - k) * (1 - k));
    }
  }

  private shadowSprite: HTMLCanvasElement | null = null;

  /**
   * Soft contact shadows under every cell, enemy and bit of food (owner 2026-12-04: more pop for the
   * game's own things). One baked soft disc, stamped a little down and right of each, so things sit on
   * top of the background instead of in it. Numbers are proposals; part of the optics (O).
   */
  private drawShadows(ctx: CanvasRenderingContext2D): void {
    let s = this.shadowSprite;
    if (!s) {
      s = document.createElement('canvas');
      s.width = s.height = 64;
      const g2 = s.getContext('2d');
      if (g2) {
        const g = g2.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(2, 4, 12, 0.55)');
        g.addColorStop(0.55, 'rgba(2, 4, 12, 0.32)');
        g.addColorStop(1, 'rgba(2, 4, 12, 0)');
        g2.fillStyle = g;
        g2.fillRect(0, 0, 64, 64);
      }
      this.shadowSprite = s;
    }
    const stamp = (x: number, y: number, r: number, a: number): void => {
      if (r <= 0 || a <= 0.02 || !this.visible(x, y, r * 2)) return;
      const R = r * 1.5;
      ctx.globalAlpha = a;
      ctx.drawImage(s, x + r * 0.14 - R, y + r * 0.2 - R, R * 2, R * 2);
    };
    const was = ctx.globalAlpha;
    for (const c of this.sim.cells) if (c.state !== 'dying') stamp(c.x, c.y, c.radius, c.alpha);
    for (const e of this.sim.enemies) if (e.kind !== 'boss') stamp(e.x, e.y, e.radius, e.alpha * (e.dying ? 0.5 : 1));
    const base = this.sim.config.nutrientRadius * this.uiScale;
    for (const n of this.sim.nutrients) stamp(n.x, n.y, base * (n.size ?? 1) * 1.2, 0.8);
    ctx.globalAlpha = was;
  }

  private drawWakes(ctx: CanvasRenderingContext2D): void {
    const living = this.sim.cells.filter((cell) => cell.state !== 'dying');
    if (this.painted) for (const cell of living) paintedWake(ctx, this.wake.points(cell.id), cell.radius, cell.isMain, cell.id, this.cells.individual('player', cell.id), this.cells.pour.base);
    else this.wake.draw(ctx, living, this.uiScale);
  }

  /** Enemies and cells on the 2D canvas (the boss is drawn later, in front). */
  private drawBodies(ctx: CanvasRenderingContext2D): void {
    const pen = new CanvasPen(ctx);
    const scale = this.uiScale;
    for (const enemy of this.sim.enemies) {
      if (!this.visible(enemy.x, enemy.y, enemy.radius * 3) || this.sim.mimicHidden(enemy)) continue;
      // Carriers and toxic cells have only the painted look (also with P's old look on).
      if (enemy.kind === 'carrier') paintedCarrier(ctx, enemy, this.time, scale, this.carrierDesign(enemy));
      else if (enemy.kind === 'boss') continue;
      else if (enemy.minion || enemy.shardGroup > 0) this.drawSpecial(ctx, enemy, scale);
      else if (enemy.kind === 'toxic') {
        // A toxic cell is a toxic version of the player's own cell, its pulse stuttering.
        const r = enemy.radius * (1 + 0.12 * stutter(enemy.id, this.time) + 0.1 * enemy.pulse);
        const look = { level: 1, time: this.time, scale, heading: Math.atan2(enemy.vy, enemy.vx), stretch: 0, readyPulse: 0 };
        paintedCell(ctx, { id: enemy.id, x: enemy.x, y: enemy.y, vx: enemy.vx, vy: enemy.vy, radius: r, alpha: enemy.alpha, hunger: 0, isMain: true }, look, this.cells.toxic(null, enemy.id));
      } else if (enemy.kind === 'giant') {
        const e = { ...enemy, kind: 'hunter' } as Enemy & { kind: 'hunter' };
        if (this.painted) paintedEnemy(ctx, e, this.time * 0.5, scale, this.cells.individual('hunter', enemy.id));
        else drawEnemy(ctx, e, this.time * 0.5, scale);
      } else {
        const e = enemy as Enemy & { kind: 'prey' | 'hunter' };
        if (this.painted) paintedEnemy(ctx, e, this.time, scale, this.cells.individual(e.kind, e.id));
        else drawEnemy(ctx, e, this.time, scale);
      }
    }

    const readyPulse = this.sim.groupReady ? 0.5 + 0.5 * Math.sin(this.time * 4) : 0;
    this.drawWakes(ctx);
    const maxSpeed = this.handling.params.maxSpeed * this.handling.scale;
    const order = [...this.sim.cells].sort((a, b) => Number(a.isMain) - Number(b.isMain));
    for (const cell of order) {
      const hs = this.handling.state;
      const heading = cell.isMain ? hs.heading : Math.atan2(cell.vy, cell.vx);
      const stretch = cell.isMain ? Math.min(1, hs.speedNorm) * 0.6 : Math.min(1, Math.hypot(cell.vx, cell.vy) / (maxSpeed * 0.8));
      const look = { level: this.sim.visualLevel, time: this.time, scale, heading, stretch, readyPulse };
      const sick = isToxic(cell.mutation);
      // Mutant and infected duplicates have their own models in both looks.
      // Named mutations (ORIGIN 0.5): bloat swells, camouflage fades, and each kind gets a small body part.
      const kind = cell.isMain ? null : cell.mutation?.kind ?? null;
      const swell = kind === 'bloat' ? 1 + this.sim.effects(cell).bloat : 1;
      if (this.hasGlow(cell)) this.drawGlow(pen, cell);
      ctx.save();
      if (kind === 'camouflage') ctx.globalAlpha = 0.45;
      if (this.painted || cell.lookSeed !== null || sick) {
        const drawn = sick || swell !== 1 ? { ...cell, radius: cell.radius * swell * (sick ? 1 + 0.1 * stutter(cell.id, this.time) : 1), hunger: cell.hunger } : cell;
        paintedCell(ctx, drawn, look, this.cellDesign(cell));
      } else drawCell(ctx, cell, look);
      ctx.restore();
      this.drawCellExtras(pen, cell, heading);
    }
  }

  private drawWorldEffects(ctx: CanvasRenderingContext2D): void {
    const scale = this.uiScale;
    const pen = new CanvasPen(ctx);
    this.drawFuseGlows(pen);
    this.drawEffects(ctx);
    this.drawMotes(ctx);
    this.drawSpores(pen, scale);
    this.drawBlooms(pen, scale);
    if (this.sim.hasHybrid('purifier')) this.drawPurifierLinks(pen, scale);
    this.drawElectrons(ctx);
    this.drawGraceRing(ctx, scale);
    this.drawShield(ctx);
  }

  /**
   * The boss clock has no HUD (the world is the HUD): the dark at the screen's edge closes in as time
   * runs out, and in the last BOSS_BEAT_FROM s a heartbeat thumps, faster toward the end.
   */
  private stepBossClock(dt: number): void {
    this.beat = Math.max(0, this.beat - dt * 2.5);
    const left = this.sim.bossClock;
    if (!this.sim.bossFight || left > BOSS_BEAT_FROM) {
      this.beatIn = 0;
      return;
    }
    this.beatIn -= dt;
    if (this.beatIn > 0) return;
    this.beatIn = 0.45 + 0.65 * (left / BOSS_BEAT_FROM);
    this.beat = 1;
    this.audio.playTone({ freq: 62, endFreq: 40, duration: 0.18, gain: 0.16 });
    this.audio.playTone({ freq: 58, endFreq: 38, duration: 0.16, gain: 0.11, delay: 0.17 });
  }

  private drawBossClock(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const s = this.sim;
    if (!s.bossFight || s.bossLimit <= 0 || !s.bossFound) return;
    const used = 1 - s.bossClock / s.bossLimit;
    const R = Math.hypot(width, height) / 2;
    // At the start only the far corners darken; at the end the dark reaches well in.
    const inner = R * (0.95 - 0.7 * used - 0.06 * this.beat);
    const g = ctx.createRadialGradient(width / 2, height / 2, Math.max(0, inner), width / 2, height / 2, R);
    const a = Math.min(0.97, 0.5 + 0.45 * used + 0.12 * this.beat);
    g.addColorStop(0, 'rgba(3, 1, 4, 0)');
    g.addColorStop(0.55, `rgba(3, 1, 4, ${a * 0.7})`);
    g.addColorStop(1, `rgba(3, 1, 4, ${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
  }

  /**
   * Boss update (owner 2026-12-10): a very subtle white health bar at the bottom of the screen with the
   * boss's name above it. It reads by length, not colour, and fades in and out with the boss's background.
   */
  /**
   * The Mire on screen (boss update 3, owner): its intro boils your screen (bubbles rising everywhere, a
   * green throb at the edges, harder as it nears); its attack phase rings you in toxin past the screen's
   * edge; a doomed duplicate wears a shrinking ring that counts down to it withering.
   */
  private drawMireScreen(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number): void {
    const s = this.sim;
    if (s.bossType !== 'toxic' || !s.boss || s.boss.dying) return;
    const c = s.config;
    const v = this.view;
    const sx = (x: number): number => width / 2 + (x - this.camX) * v;
    const sy = (y: number): number => height / 2 + (y - this.camY) * v;
    const TAU = Math.PI * 2;
    const t = this.time;
    ctx.save();
    if (s.bossPhase === 'intro') {
      const k = Math.min(1, s.bossPhaseTime / c.mireIntro);
      const edge = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.25, width / 2, height / 2, Math.hypot(width, height) / 2);
      edge.addColorStop(0, 'rgba(60, 90, 10, 0)');
      edge.addColorStop(1, `rgba(70, 105, 10, ${(0.4 + 0.2 * Math.sin(t * 9)) * Math.max(0.3, k)})`);
      ctx.fillStyle = edge;
      ctx.fillRect(0, 0, width, height);
      // Bubbles rising through the water, more and bigger as it comes.
      const n = Math.round(20 + 70 * k);
      for (let i = 0; i < n; i++) {
        const seed = (i * 7919) % 1000 / 1000;
        const life = 1.2 + seed * 1.6;
        const p = ((t + seed * 13) % life) / life;
        const x = ((i * 0.6180339 + seed) % 1) * width + Math.sin(t * 3 + i) * 6 * scale;
        const y = height * (1.05 - p * 1.15);
        const r = (3 + 16 * seed * (0.3 + 0.7 * k)) * scale * (0.6 + 0.4 * p);
        ctx.strokeStyle = `rgba(200, 240, 110, ${0.85 * (1 - p) * (0.5 + 0.5 * k)})`;
        ctx.lineWidth = Math.max(1, 1.5 * scale);
        ctx.beginPath();
        ctx.arc(x, y, r, 0, TAU);
        ctx.stroke();
      }
      // It builds itself (owner): toxin streams in from all round, spiralling into a swelling, churning mass.
      const build = s.mireBuild;
      const b = s.boss;
      if (build > 0 && b) {
        const bx = sx(b.x);
        const by = sy(b.y);
        const full = b.home * s.scale * v;
        const far = Math.hypot(width, height) * 0.7;
        const n = 70;
        for (let i = 0; i < n; i++) {
          const seed = ((i * 4931) % 1000) / 1000;
          const p = (t * (0.35 + 0.3 * seed) + seed) % 1;
          const a0 = (i / n) * TAU + seed * 3;
          const a = a0 + p * p * 2.4; // curls in as it nears
          const d = full * 0.3 + (far - full * 0.3) * (1 - p) ** 1.5;
          const r = (3 + 10 * seed) * scale * (0.5 + p) * (0.6 + 0.4 * build);
          ctx.fillStyle = `rgba(160, 210, 60, ${0.75 * Math.min(1, p * 4) * (0.5 + 0.5 * build)})`;
          ctx.beginPath();
          ctx.arc(bx + Math.cos(a) * d, by + Math.sin(a) * d, r, 0, TAU);
          ctx.fill();
        }
        // The churning core: a murky swirl, swelling as it builds, under its growing body.
        const core = full * (0.4 + 0.8 * build);
        const g = ctx.createRadialGradient(bx, by, 0, bx, by, core * 1.4);
        g.addColorStop(0, `rgba(150, 200, 50, ${0.55 * build})`);
        g.addColorStop(0.6, `rgba(70, 110, 20, ${0.4 * build})`);
        g.addColorStop(1, 'rgba(40, 60, 10, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, by, core * 1.4, 0, TAU);
        ctx.fill();
        ctx.lineWidth = Math.max(2, 4 * scale);
        for (let k = 0; k < 3; k++) {
          ctx.strokeStyle = `rgba(205, 245, 110, ${0.45 * build})`;
          ctx.beginPath();
          ctx.arc(bx, by, core * (0.6 + 0.3 * k), t * (1.5 + k) + k * 2, t * (1.5 + k) + k * 2 + 2.2);
          ctx.stroke();
        }
      }
      // A few big ones breaking the surface: a pop ring.
      for (let i = 0; i < 5; i++) {
        const seed = ((i + 1) * 3571) % 1000 / 1000;
        const p = ((t * (0.5 + seed) + seed * 5) % 1);
        if (p > k + 0.2) continue;
        const x = ((i * 0.381966 + seed * 0.7) % 1) * width;
        const y = ((i * 0.7548 + seed * 0.3) % 1) * height;
        ctx.strokeStyle = `rgba(190, 235, 90, ${0.45 * (1 - p)})`;
        ctx.lineWidth = Math.max(1.5, 3 * scale * (1 - p));
        ctx.beginPath();
        ctx.arc(x, y, (10 + 60 * p) * scale, 0, TAU);
        ctx.stroke();
      }
    }
    // Doomed duplicates: a ring shrinking onto each, gone when it withers.
    for (const cell of s.cells) {
      if (cell.doom < 0 || cell.state === 'dying') continue;
      const k = Math.max(0, cell.doom / c.ringWither);
      ctx.strokeStyle = `rgba(215, 250, 120, ${0.35 + 0.4 * (1 - k)})`;
      ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.beginPath();
      ctx.arc(sx(cell.x), sy(cell.y), cell.radius * v * (1.3 + 1.5 * k), 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * The Mire's ground (under the cells): its toxic ring and the drowned world past it, the soaked swamp
   * under each of its bodies, where its globs will land, and the spills they leave.
   */
  private drawMireGround(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const s = this.sim;
    if (this.ending || s.bossType !== 'toxic' || !s.boss || s.boss.dying) return;
    const c = s.config;
    const v = this.view;
    const sx = (x: number): number => width / 2 + (x - this.camX) * v;
    const sy = (y: number): number => height / 2 + (y - this.camY) * v;
    const t = this.time;
    const scale = this.uiScale;
    ctx.save();
    const R = s.mireRing;
    if (R) {
      const d = Math.hypot(s.main.x - R.x, s.main.y - R.y);
      const near = Math.max(0, Math.min(1, 1 - (R.inner - d) / (R.inner * 0.2)));
      drawToxicRing(ctx, sx(R.x), sy(R.y), R.inner * v, R.r * v, t, Math.min(1, R.t / 1.2), near, scale, width, height);
    }
    if (s.bossPhase !== 'intro') for (const b of s.bossBodies) if (this.visible(b.x, b.y, b.radius * 2)) drawMireStain(ctx, sx(b.x), sy(b.y), b.radius * v, t, b.id * 1.7);
    for (const h of s.bossHazards) {
      if (h.kind !== 'spray' || h.dark || h.linger === undefined || h.t < 0 || !this.visible(h.x, h.y, h.r * 2)) continue;
      const fall = h.fall ?? c.sprayFall;
      const seed = (h.x * 0.013 + h.y * 0.007) % 100;
      if (h.t < fall) drawGlobShadow(ctx, sx(h.x), sy(h.y), h.r * v, h.t / fall, seed, t, scale);
      else drawSpill(ctx, sx(h.x), sy(h.y), h.r * v, seed, t, h.t - fall, h.linger, scale);
    }
    ctx.restore();
  }

  /** A sound at a world point: its stereo pan and how loud it is (fading off screen). */
  private heard(x: number, y: number): { pan: number; vol: number } {
    const dx = (x - this.camX) * this.view;
    const dy = (y - this.camY) * this.view;
    const half = Math.max(1, this.width / 2);
    const d = Math.hypot(dx, dy) / Math.hypot(half, this.height / 2);
    return { pan: Math.max(-0.8, Math.min(0.8, dx / half)) * 0.8, vol: Math.max(0.15, Math.min(1, 1.6 - d)) };
  }

  private drawBossHealth(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number): void {
    const s = this.sim;
    this.barShow += ((s.bossPhase === 'intro' ? 0 : 1) - this.barShow) * Math.min(1, this.frameDt * 2.5);
    const k = this.bossBg * this.barShow;
    if (k < 0.01 || !s.bossType) return;
    this.shownHp += (s.bossHealth - this.shownHp) * Math.min(1, this.frameDt * 5);
    const w = Math.min(width * 0.36, 520 * scale);
    const x = (width - w) / 2;
    const y = height - 30 * scale;
    const h = Math.max(2, 3 * scale);
    ctx.save();
    ctx.globalAlpha = k;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.fillRect(x, y, w * Math.max(0, Math.min(1, this.shownHp)), h);
    ctx.font = `${Math.round(12 * Math.max(0.8, scale))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fillText(BOSS_NAMES[s.bossType].toUpperCase().split('').join('\u2009'), width / 2, y - 7 * scale);
    ctx.restore();
  }

  /**
   * The Bulwark's waste beam: a thin dashed warning line, then a bright stream in its own blue, edged by rippling
   * membrane, leaving a trail of vesicles that fades.
   */
  private drawWasteBeam(ctx: CanvasRenderingContext2D, x: number, y: number, a: number, len: number, t: number, seed: number): void {
    const c = this.sim.config;
    const b = this.sim.boss;
    if (t < 0 || !b) return;
    const scale = this.uiScale;
    const w = c.beamWidth * this.sim.main.radius * this.view;
    const from = b.radius * this.view * c.shieldReach;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.lineCap = 'round';
    if (t < c.beamWarn) {
      const u = t / c.beamWarn;
      ctx.fillStyle = `rgba(110, 185, 255, ${0.04 + 0.1 * u})`;
      ctx.fillRect(from, -w / 2, len, w);
      ctx.setLineDash([6 * scale, 10 * scale]);
      ctx.lineDashOffset = -this.time * 90 * scale;
      ctx.strokeStyle = `rgba(200, 232, 255, ${0.25 + 0.6 * u})`;
      ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.beginPath();
      ctx.moveTo(from, 0);
      ctx.lineTo(from + len, 0);
      ctx.stroke();
      // Its rippling edges, and scale-shaped arcs racing down it: the way it will come.
      ctx.setLineDash([]);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        for (let d = 0; d <= len; d += w * 0.25) ctx.lineTo(from + d, side * w * (0.5 + 0.06 * Math.sin(d / (w * 0.3) - this.time * 8)));
        ctx.stroke();
      }
      ctx.lineWidth = Math.max(2, 2.5 * scale);
      for (let d = (this.time * 320 * scale) % (90 * scale); d < len; d += 90 * scale) {
        ctx.beginPath();
        ctx.moveTo(from + d, -w * 0.38);
        ctx.quadraticCurveTo(from + d + w * 0.75, 0, from + d, w * 0.38);
        ctx.stroke();
      }
      ctx.restore();
      return;
    }
    const after = t - c.beamWarn - c.beamFire;
    const fade = after < 0 ? 1 : Math.max(0, 1 - after / c.beamTrail);
    if (after < 0) {
      for (const [wide, colour] of [[2.2, 'rgba(60, 110, 180, 0.3)'], [1, 'rgba(95, 160, 225, 0.75)'], [0.3, 'rgba(235, 250, 255, 0.92)']] as const) {
        ctx.strokeStyle = colour;
        ctx.lineWidth = w * wide;
        ctx.beginPath();
        ctx.moveTo(from, 0);
        ctx.lineTo(from + len, 0);
        ctx.stroke();
      }
      // Rippling membrane edges, and a swelling where it leaves the bubble.
      ctx.strokeStyle = 'rgba(200, 235, 255, 0.9)';
      ctx.lineWidth = Math.max(1.5, 2 * scale);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        for (let d = 0; d <= len; d += w * 0.25) ctx.lineTo(from + d, side * w * (0.62 + 0.14 * Math.sin(d / (w * 0.35) - this.time * 22 + side)));
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(225, 245, 255, 0.95)';
      blobPath(ctx, from, 0, w * 1.1, seed, this.time * 14, 0.55, 14);
      ctx.fill();
    } else {
      // The sagging thread of waste left behind.
      ctx.strokeStyle = `rgba(110, 165, 220, ${0.4 * fade})`;
      ctx.lineWidth = w * 0.3 * fade;
      ctx.beginPath();
      for (let d = 0; d <= len; d += 24 * scale) ctx.lineTo(from + d, Math.sin(d * 0.03 + seed + this.time * 3) * w * 0.3 * (1 - fade));
      ctx.stroke();
    }
    // Vesicles, spreading as they fade.
    const n = Math.min(60, Math.ceil(len / (26 * scale)));
    for (let k = 0; k < n; k++) {
      const h = hash01(k * 131 + Math.round(seed * 100));
      const h2 = hash01(k * 57 + 11 + Math.round(seed * 100));
      const px = from + ((k + h) / n) * len;
      const py = (h2 - 0.5) * w * (1.4 + 2.2 * Math.max(0, after));
      ctx.fillStyle = h > 0.5 ? `rgba(170, 215, 255, ${0.65 * fade})` : `rgba(70, 115, 170, ${0.65 * fade})`;
      blobPath(ctx, px, py, w * (0.18 + 0.45 * h2 * h2) * (0.5 + 0.5 * fade), k + seed, this.time * 2, 0.25, 10);
      ctx.fill();
    }
    ctx.restore();
  }

  /** The Bulwark's guard giants: armour plates that break away as they are worn, a countdown ring, a mark at the edge when off screen. */
  private drawGuards(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number): void {
    const s = this.sim;
    const v = this.view;
    const TAU = Math.PI * 2;
    ctx.save();
    ctx.lineCap = 'round';
    for (const e of s.enemies) {
      if (!e.guard || e.dying) continue;
      const x = width / 2 + (e.x - this.camX) * v;
      const y = height / 2 + (e.y - this.camY) * v;
      const r = e.radius * v;
      const left = Math.max(0, e.fuse / s.config.guardTime);
      const urgent = e.fuse < 4 ? 0.5 + 0.5 * Math.sin(this.time * 14) : 0;
      if (x < -r || y < -r || x > width + r || y > height + r) {
        const cx = width / 2;
        const cy = height / 2;
        const k = Math.min((cx - 18 * scale) / Math.max(1e-6, Math.abs(x - cx)), (cy - 18 * scale) / Math.max(1e-6, Math.abs(y - cy)));
        ctx.save();
        ctx.translate(cx + (x - cx) * k, cy + (y - cy) * k);
        ctx.rotate(Math.atan2(y - cy, x - cx));
        ctx.fillStyle = `rgba(215, 235, 255, ${0.55 + 0.4 * urgent})`;
        const q = (9 + 4 * urgent) * scale;
        ctx.beginPath();
        ctx.moveTo(q, 0);
        ctx.lineTo(-q, q * 0.75);
        ctx.lineTo(-q * 0.4, 0);
        ctx.lineTo(-q, -q * 0.75);
        ctx.fill();
        ctx.restore();
        continue;
      }
      drawBulwarkGuard(ctx, x, y, r, this.time, e.id, Math.max(0, e.hp) / e.maxHp, urgent);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = Math.max(2, 3 * scale);
      ctx.beginPath();
      ctx.arc(x, y, r * 1.32, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, ${Math.round(225 - 130 * urgent)}, ${Math.round(150 - 90 * urgent)}, 0.9)`;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.32, -Math.PI / 2, -Math.PI / 2 + TAU * left);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * The bosses' attacks (boss update), in screen space over the dark so they can always be read. Each
   * reads by shape and motion, not colour alone: a closing ring where a glob will land, a band with a gap,
   * eyes and a line before a lunge.
   */
  private drawBossHazards(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number): void {
    const s = this.sim;
    const c = s.config;
    const v = this.view;
    const sx = (x: number) => width / 2 + (x - this.camX) * v;
    const sy = (y: number) => height / 2 + (y - this.camY) * v;
    const TAU = Math.PI * 2;
    const b0 = s.boss;
    if (b0 && s.bossType === 'shadow') this.drawUmbra(ctx, width, height, scale);
    this.drawMireScreen(ctx, width, height, scale);
    this.drawGuards(ctx, width, height, scale);
    this.mireDrops.step(this.frameDt);
    this.mireDrops.draw(ctx, sx, sy, v);
    if (s.bossHazards.length === 0) return;
    ctx.save();
    for (const h of s.bossHazards) {
      if (h.kind === 'bubble') {
        if (h.t < 0 || !this.visible(h.x, h.y, h.r * 3)) continue;
        const on = Math.min(1, h.t / c.bubbleForm);
        const live = h.t > c.bubbleForm ? 1 : 0;
        const sp = Math.max(1e-6, Math.hypot(h.vx, h.vy));
        drawToxicBubble(ctx, sx(h.x), sy(h.y), h.r * v * (0.3 + 0.7 * on), h.r * 0.017, this.time, live, h.vx / sp, h.vy / sp, scale);
        continue;
      }
      if (h.kind === 'beam') {
        this.drawWasteBeam(ctx, sx(h.x), sy(h.y), h.a, h.len * v, h.t, h.x * 0.013 + h.a * 7);
        continue;
      }
      if (h.kind === 'spray' && h.dark) {
        // The Umbra's snare: a ring of dark hooks closing in, then a snap.
        if (h.t < 0) continue;
        const x = sx(h.x);
        const y = sy(h.y);
        const r = h.r * v;
        const fall = h.fall ?? c.sprayFall;
        if (h.t < fall) {
          const u = h.t / fall;
          const rr = r * (1.8 - 0.8 * u);
          ctx.fillStyle = `rgba(4, 2, 10, ${0.25 + 0.35 * u})`;
          ctx.beginPath();
          ctx.arc(x, y, rr, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = `rgba(200, 180, 240, ${0.25 + 0.5 * u})`;
          ctx.lineWidth = Math.max(1.5, 2 * scale);
          for (let k = 0; k < 8; k++) {
            const a = (k / 8) * TAU + h.x * 0.003 + u * 0.8;
            ctx.beginPath();
            ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
            ctx.lineTo(x + Math.cos(a + 0.25) * rr * (0.75 - 0.2 * u), y + Math.sin(a + 0.25) * rr * (0.75 - 0.2 * u));
            ctx.stroke();
          }
        } else {
          const u = Math.min(1, (h.t - fall) / (c.sprayLinger * 0.4));
          ctx.fillStyle = `rgba(2, 0, 6, ${0.8 * (1 - u)})`;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = `rgba(220, 200, 255, ${0.6 * (1 - u)})`;
          ctx.stroke();
        }
      } else if (h.kind === 'spray' && h.linger !== undefined) {
        // A thrown glob of the Mire's: arcing up off it and down onto its mark, a drip trail behind it
        // (its shadow and its spill are on the ground layer, drawMireGround).
        const fall = h.fall ?? c.sprayFall;
        if (h.t < 0 || h.t >= fall) continue;
        const at = (u: number): [number, number, number] => {
          const lift = Math.sin(Math.PI * u);
          const x = sx(h.fromX + (h.x - h.fromX) * u);
          const y = sy(h.fromY + (h.y - h.fromY) * u);
          const arc = Math.min(Math.hypot(h.x - h.fromX, h.y - h.fromY) * v * 0.45, Math.min(width, height) * 0.4);
          return [x, y - lift * arc, lift];
        };
        const u = h.t / fall;
        const r = h.r * v;
        for (let k = 4; k >= 1; k--) {
          const [tx, ty] = at(Math.max(0, u - k * 0.035));
          ctx.fillStyle = `rgba(150, 205, 50, ${0.5 * (1 - k / 5)})`;
          ctx.beginPath();
          ctx.arc(tx, ty, Math.max(1, r * (0.3 - 0.05 * k)), 0, TAU);
          ctx.fill();
        }
        const [gx, gy, lift] = at(u);
        drawGlob(ctx, gx, gy, Math.max(2.5 * scale, r * (0.45 + 0.3 * lift)), h.x * 0.01, this.time, scale);
      } else if (h.kind === 'spray') {
        if (h.t < 0) continue; // a torrent glob still waiting its turn
        const x = sx(h.x);
        const y = sy(h.y);
        const r = h.r * v;
        const fall = h.fall ?? c.sprayFall;
        if (h.t < fall) {
          const u = h.t / fall;
          // Where it lands: a dashed ring closing to its size, its inside filling as it comes down.
          ctx.setLineDash([6 * scale, 5 * scale]);
          ctx.lineWidth = Math.max(1.5, 2 * scale);
          ctx.strokeStyle = `rgba(205, 235, 130, ${0.3 + 0.45 * u})`;
          ctx.beginPath();
          ctx.arc(x, y, r * (1.6 - 0.6 * u), 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = `rgba(150, 200, 60, ${0.22 * u})`;
          ctx.beginPath();
          ctx.arc(x, y, r * u, 0, TAU);
          ctx.fill();
          // The glob: thrown up the screen from the Mire, then down onto the mark, bigger the higher it is.
          const lift = h.fromX === h.x ? 0 : Math.sin(Math.PI * u); // from above: a straight drop, growing as it nears
          const gx = sx(h.fromX + (h.x - h.fromX) * u);
          const gy = sy(h.fromY + (h.y - h.fromY) * u) - lift * 0.3 * Math.min(width, height);
          ctx.fillStyle = 'rgba(165, 210, 70, 0.85)';
          ctx.strokeStyle = 'rgba(40, 55, 15, 0.8)';
          ctx.lineWidth = Math.max(1, 1.5 * scale);
          ctx.beginPath();
          ctx.arc(gx, gy, Math.max(3 * scale, r * (lift > 0 ? 0.3 + 0.35 * lift : 0.2 + 0.35 * u)), 0, TAU);
          ctx.fill();
          ctx.stroke();
          if (lift === 0) {
            // Its drip trail.
            ctx.strokeStyle = `rgba(165, 210, 70, ${0.35 * u})`;
            ctx.lineWidth = Math.max(2, r * 0.18 * u);
            ctx.beginPath();
            ctx.moveTo(gx, gy);
            ctx.lineTo(gx, gy - r * 2.5 * u);
            ctx.stroke();
          }
        } else {
          // The splash: a burning patch with droplets, fading. The Mire's spills last, bubbling, and fade
          // only at the end.
          const last = h.linger ?? c.sprayLinger;
          if (h.linger !== undefined) {
            const age = h.t - fall;
            const fade = Math.min(1, age / 0.3) * Math.min(1, (last - age) / 2);
            const pool = ctx.createRadialGradient(x, y, 0, x, y, r * 1.1);
            pool.addColorStop(0, `rgba(120, 175, 35, ${0.55 * fade})`);
            pool.addColorStop(0.8, `rgba(150, 205, 55, ${0.5 * fade})`);
            pool.addColorStop(1, 'rgba(150, 205, 55, 0)');
            ctx.fillStyle = pool;
            ctx.beginPath();
            ctx.arc(x, y, r * 1.1, 0, TAU);
            ctx.fill();
            ctx.strokeStyle = `rgba(210, 245, 120, ${0.55 * fade})`;
            ctx.lineWidth = Math.max(1, 1.5 * scale);
            ctx.beginPath();
            ctx.arc(x, y, r * (0.98 + 0.03 * Math.sin(this.time * 3 + h.x)), 0, TAU);
            ctx.stroke();
            for (let i = 0; i < 3; i++) {
              const p = (this.time * 0.8 + i / 3 + (h.x % 1)) % 1;
              const a = i * 2.1 + h.y * 0.01;
              ctx.beginPath();
              ctx.arc(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.1 * (0.4 + p), 0, TAU);
              ctx.strokeStyle = `rgba(220, 250, 140, ${0.6 * (1 - p) * fade})`;
              ctx.stroke();
            }
            continue;
          }
          const u = Math.min(1, (h.t - fall) / last);
          ctx.fillStyle = `rgba(150, 200, 60, ${0.5 * (1 - u)})`;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, TAU);
          ctx.fill();
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * TAU + h.x * 0.01;
            const d = r * (1 + 0.5 * u);
            ctx.beginPath();
            ctx.arc(x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.12 * (1 - u), 0, TAU);
            ctx.fill();
          }
        }
      } else if (h.kind === 'wave') {
        // The shockwave: a band all round the Bulwark, but for its gap.
        const r = s.waveRadius(h) * v;
        if (r <= 0) continue;
        const gap = Math.min(Math.PI, (c.waveGap * s.main.radius * v) / r / 2);
        const fade = Math.max(0, 1 - r / (Math.hypot(width, height) * 1.2));
        drawBulwarkWave(ctx, sx(h.x), sy(h.y), r, Math.max(2, c.waveWidth * s.main.radius * v), h.gap, gap, fade);
      } else {
        const b = s.boss;
        if (!b || h.dx !== 0 || h.dy !== 0) continue;
        const u = Math.min(1, h.t / s.lungeWarn);
        const bx = sx(b.x);
        const by = sy(b.y);
        const a = Math.atan2(sy(h.y) - by, sx(h.x) - bx);
        // The Umbra marking you (owner: stealthy, a split second): a red glint runs to you and flares.
        ctx.lineWidth = Math.max(1, 1.2 * scale);
        ctx.strokeStyle = `rgba(255, 50, 40, ${0.02 + 0.14 * u * (0.6 + 0.4 * Math.sin(this.time * 60))})`;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(sx(h.x), sy(h.y));
        ctx.stroke();
        ctx.strokeStyle = `rgba(255, 70, 60, ${0.5 * u})`;
        ctx.beginPath();
        ctx.arc(sx(h.x), sy(h.y), s.main.radius * v * (3 - 1.6 * u), 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /**
   * The Umbra (owner 2026-12-10): fog wisps drifting through its dark, a faint ripple where its body is, and
   * its red eyes glowing through the fog, flaring as it marks you and streaking when it darts. Its giants
   * wear a red fuse ring that closes and quickens.
   */
  private drawUmbra(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number): void {
    const s = this.sim;
    const v = this.view;
    const sx = (x: number): number => width / 2 + (x - this.camX) * v;
    const sy = (y: number): number => height / 2 + (y - this.camY) * v;
    const t = this.time;
    const dark = s.darkness;
    ctx.save();
    const b = s.boss;
    for (const d of s.enemies) if (d.kind === 'boss' && d.dying) drawUmbraBody(ctx, sx(d.x), sy(d.y), d.radius * v * (2 - d.alpha), 0, t, d.id, d.alpha, 0, false, s.hasGlow);
    if (b && !b.dying) {
      const bx = sx(b.x);
      const by = sy(b.y);
      const r = b.radius * v;
      const lunge = s.bossHazards.find((h) => h.kind === 'lunge');
      const marking = lunge && lunge.dx === 0 && lunge.dy === 0 ? Math.min(1, lunge.t / s.lungeWarn) : 0;
      const darting = !!lunge && !marking;
      // Its streak: where it was, the last fraction of a second.
      this.umbraTrail.push({ x: b.x, y: b.y, t });
      this.umbraTrail = this.umbraTrail.filter((p) => t - p.t < 0.12);
      // It looks where it is going as it stalks and lunges (owner: it does not turn to you mid-lunge).
      const face = darting ? Math.atan2(lunge!.dy, lunge!.dx) : s.bossPhase === 'intro' ? Math.atan2(b.vy - s.main.vy, b.vx - s.main.vx) : Math.atan2(s.main.y - b.y, s.main.x - b.x);
      // Its body (owner: almost impossible to see): a faint black shape only near you; glow shows it from
      // further off and a little clearer, never lit.
      const glows = s.hasGlow;
      const near = Math.max(0, 1 - Math.hypot(b.x - s.main.x, b.y - s.main.y) / (s.umbraLurk * (glows ? 1.35 : 0.6)));
      drawUmbraBody(ctx, bx, by, r, face, t, b.id, s.bossPhase === 'intro' ? (glows ? 0.45 : 0.06) : glows ? Math.min(0.85, near * 2.5) : near * 0.08, marking, darting, glows);
      // The eyes leave red streaks when it moves fast.
      const apart = Math.max(5 * scale, r * 0.28);
      const lit = s.bossPhase !== 'minions'; // in its minion phase its eyes are shut (owner): it just follows in the dark
      if (darting && lit) {
        ctx.lineCap = 'round';
        for (const side of [-1, 1]) {
          ctx.beginPath();
          for (const [k, p] of this.umbraTrail.entries()) {
            const px = sx(p.x) + Math.cos(face) * r * 0.45 - Math.sin(face) * apart * side;
            const py = sy(p.y) + Math.sin(face) * r * 0.45 + Math.cos(face) * apart * side;
            if (k === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.strokeStyle = 'rgba(255, 40, 30, 0.07)';
          ctx.lineWidth = Math.max(1, 1 * scale);
          ctx.stroke();
        }
      }
      // The eyes: all you really see of it, very faintly aglow; plainer only as it marks you.
      const mist = 0.55 + 0.45 * Math.sin(t * 0.8 + b.id) * Math.sin(t * 0.37 + 2);
      const glow = lit ? 0.22 + 0.06 * mist + 0.55 * marking + (darting ? 0.3 : 0) : 0;
      // Off screen as it marks you: a red glint at the edge of the screen where it will come from.
      if (marking > 0 && (bx < 0 || by < 0 || bx > width || by > height)) {
        const cx = width / 2;
        const cy = height / 2;
        const k = Math.min((cx - 12 * scale) / Math.max(1e-6, Math.abs(bx - cx)), (cy - 12 * scale) / Math.max(1e-6, Math.abs(by - cy)));
        const ex = cx + (bx - cx) * k;
        const ey = cy + (by - cy) * k;
        const halo = (20 + 30 * marking) * scale;
        const eg = ctx.createRadialGradient(ex, ey, 0, ex, ey, halo);
        eg.addColorStop(0, `rgba(255, 40, 30, ${0.25 * marking})`);
        eg.addColorStop(1, 'rgba(255, 30, 20, 0)');
        ctx.fillStyle = eg;
        ctx.fillRect(ex - halo, ey - halo, halo * 2, halo * 2);
      }
      for (const side of [-1, 1]) {
        const ex = bx + Math.cos(face) * r * 0.45 - Math.sin(face) * apart * side;
        const ey = by + Math.sin(face) * r * 0.45 + Math.cos(face) * apart * side;
        const halo = (14 + 22 * marking) * scale;
        const g = ctx.createRadialGradient(ex, ey, 0, ex, ey, halo);
        g.addColorStop(0, `rgba(255, 40, 30, ${lit ? 0.12 + 0.2 * marking : 0})`);
        g.addColorStop(1, 'rgba(255, 30, 20, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(ex - halo, ey - halo, halo * 2, halo * 2);
        const blink = (t * 0.37 + b.id) % 4 < 0.08 ? 0.15 : 1; // now and then it blinks
        ctx.fillStyle = `rgba(255, 60, 45, ${Math.min(1, glow * 1.5) * blink})`;
        ctx.beginPath();
        // Narrow slits, slanted in toward each other.
        ctx.ellipse(ex, ey, Math.max(2.5, 4.2 * scale) * (1 + 0.3 * marking), Math.max(0.8, 1.2 * scale) * (1 + marking) * blink, face + Math.PI / 2 - 0.35 * side, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Giants: a red fuse ring closing on each, pulsing faster as it runs down; they glow through the fog.
    for (const e of s.enemies) {
      if (e.fuse < 0 || e.dying || !this.visible(e.x, e.y, e.radius * 4)) continue;
      const k = Math.max(0, e.fuse / s.config.giantFuse);
      const x = sx(e.x);
      const y = sy(e.y);
      const r = e.radius * v;
      const beat = 0.5 + 0.5 * Math.sin(t * (4 + 22 * (1 - k)));
      const blast = r * s.config.giantBlast;
      ctx.fillStyle = `rgba(255, 40, 30, ${(0.04 + 0.1 * (1 - k)) * beat})`;
      ctx.beginPath();
      ctx.arc(x, y, blast, 0, Math.PI * 2);
      ctx.fill();
      ctx.setLineDash([8 * scale, 8 * scale]);
      ctx.strokeStyle = `rgba(255, 70, 55, ${0.25 + 0.3 * (1 - k)})`;
      ctx.lineWidth = Math.max(1, 1.5 * scale);
      ctx.beginPath();
      ctx.arc(x, y, blast, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = `rgba(255, 60, 45, ${0.55 + 0.4 * beat})`;
      ctx.lineWidth = Math.max(2, 3.5 * scale);
      ctx.beginPath();
      ctx.arc(x, y, r * 1.25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k);
      ctx.stroke();
      const g = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.2);
      g.addColorStop(0, `rgba(255, 40, 25, ${0.3 * beat})`);
      g.addColorStop(1, 'rgba(255, 40, 25, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /** The Umbra's pale eyes at the front of its body (screen space), `k` how open (0..1), with a flicker. */
  private drawEyes(ctx: CanvasRenderingContext2D, bx: number, by: number, a: number, k: number, r: number, scale: number): void {
    const eye = Math.max(2, 3.5 * scale) * (0.6 + 0.4 * k);
    const apart = Math.max(6 * scale, r * 0.25);
    ctx.fillStyle = `rgba(240, 235, 255, ${k * (0.75 + 0.25 * Math.sin(this.time * 30))})`;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(bx + Math.cos(a) * r * 0.5 - Math.sin(a) * apart * side, by + Math.sin(a) * r * 0.5 + Math.cos(a) * apart * side, eye * 1.6, eye * 0.7, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Everything in screen space, on top: the ending, markers, flashes, text and panels. */
  /** Something new of yours: after a moment to see it happen, its card comes up (not in the lab, opening or ending). */
  private stepFinds(dt: number): void {
    if (this.isShowcase || this.attached.length > 0 || this.inOpening || this.ending || this.sim.phase !== 'playing') return;
    this.found ??= loadDiscovered();
    const news = carried(this.sim.cells, this.sim.dna).filter((id) => !this.found!.has(id));
    if (news.length > 0) {
      for (const id of news) this.found.add(id);
      saveDiscovered(this.found);
      if (this.findQueue.length === 0) this.findWait = FIND_DELAY;
      this.findQueue.push(...news);
    }
    if (this.findQueue.length === 0) return;
    this.findWait -= dt;
    if (this.findWait > 0 || this.sim.holding) return;
    const id = this.findQueue.shift()!;
    this.findCard.show(id);
    this.spotlight = { id, time: SPOTLIGHT_TIME };
    this.dnaTree.light(id, SPOTLIGHT_TIME);
    this.findWait = 0;
  }

  /**
   * The found thing's model for its card (owner 2026-12-07): a duplicate wearing it, painted as in the game
   * and blown up to radius `r`. A final hybrid shows your main cell with a gold rim.
   */
  drawPortrait(ctx: CanvasRenderingContext2D, id: FindId, x: number, y: number, r: number, age: number): boolean {
    const scale = this.uiScale;
    const r0 = 16 * scale;
    const [type, rest] = id.split(':') as [string, string];
    let mutation: Mutation | null = null;
    if (type === 'kind') mutation = mutationOfKind(rest as MutationKind);
    else if (type === 'hyper') {
      const pair = rest.split('+') as [MutationKind, MutationKind];
      mutation = complexOf(pair[0], pair[1]); // the whole hyper, with its name, so it wears its own model
    }
    // Yours, if one of your duplicates wears it, so it is the very model you have.
    const mine = this.sim.cells.find((c) => !c.isMain && c.mutation && (c.mutation.pair ? hyperId(...(c.mutation.pair as [MutationKind, MutationKind])) : kindId(c.mutation.kind)) === id);
    const cell = {
      id: mine?.id ?? 7,
      x: 0,
      y: 0,
      vx: 0,
      vy: -1,
      radius: r0,
      alpha: 1,
      hunger: 0,
      isMain: type === 'final',
      mutation: mine?.mutation ?? mutation,
      lookSeed: mine ? mine.lookSeed : mutation && !mutation.toxic ? mutation.seed : null,
      lifeCharge: 1,
      host: null,
      symbiote: false,
      hybrid: null,
    } as unknown as Cell;
    const was = this.time;
    this.time = was + age;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(r / r0, r / r0);
    const pen = new CanvasPen(ctx);
    if (this.hasGlow(cell)) this.drawGlow(pen, cell);
    const look = { level: this.sim.visualLevel, time: this.time, scale, heading: -Math.PI / 2, stretch: 0, readyPulse: 0 };
    // The model as it swims (owner 2026-12-08: the lineage shows each mutation's real model): a shaped
    // body (its outline and tint) where it has one, else the painted cell.
    const hl = type === 'final' ? null : hyperLook(cell.mutation);
    const form = hl ? hl.form : type === 'final' ? 0 : this.formOf(cell.mutation?.kind);
    if (form) {
      const d = this.plainDesign(cell);
      this.portraitBody(ctx, form, hl?.ahead || cell.mutation?.kind === 'leech' ? -Math.PI / 2 : 0, hl ? this.finalTint(d, hl.colour, hl.k) : d, r0);
    } else paintedCell(ctx, cell, look, this.plainDesign(cell)); // true colours, even during the white opening
    this.drawCellExtras(pen, cell, -Math.PI / 2, hl?.ahead || cell.mutation?.kind === 'leech' ? -Math.PI / 2 : 0);
    if (type === 'final') pen.circle(0, 0, r0 * 1.25, 1.6 * scale, [255, 215, 120], 0.9);
    ctx.restore();
    this.time = was;
    return true;
  }

  /** A shaped body for a portrait: its outline filled with its colours, a soft skin and a nucleus. */
  private portraitBody(ctx: CanvasRenderingContext2D, form: number, spin: number, d: CellDesign, r: number): void {
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const rr = r * formRim(form, a - spin) * (1 + 0.015 * Math.sin(a * 5 + this.time * 2));
      if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    const g = ctx.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r * 1.3);
    g.addColorStop(0, rgba(mix(d.body, [255, 255, 255], 0.25), 1));
    g.addColorStop(0.7, rgba(d.body, 1));
    g.addColorStop(1, rgba(d.skin, 1));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = Math.max(1, r * 0.08);
    ctx.strokeStyle = rgba(mix(d.skin, [0, 0, 0], 0.25), 0.8);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.05, r * 0.05, r * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = rgba(d.nucleus, 0.85);
    ctx.fill();
  }

  /** The duplicates that carry the new find. */
  private spotlit(): Cell[] {
    const id = this.spotlight?.id;
    if (!id) return [];
    return this.sim.cells.filter((c) => !c.isMain && c.state !== 'dying' && c.mutation && (c.mutation.pair ? hyperId(...(c.mutation.pair as [MutationKind, MutationKind])) : kindId(c.mutation.kind)) === id);
  }

  private stepSpotlight(dt: number): void {
    if (!this.spotlight) return;
    const before = this.spotlight.time;
    this.spotlight.time -= dt;
    // A beat of the body each time a ring starts.
    if (Math.floor(before / SPOTLIGHT_BEAT) !== Math.floor(this.spotlight.time / SPOTLIGHT_BEAT)) for (const c of this.spotlit()) c.pulse = 1.8;
    if (this.spotlight.time <= 0) this.spotlight = null;
  }

  /** Rings spreading from the new mutant (both looks; look is a proposal). */
  private drawSpotlight(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number): void {
    if (!this.spotlight || this.findCard.open) return;
    const fade = Math.min(1, this.spotlight.time);
    ctx.save();
    for (const c of this.spotlit()) {
      const x = width / 2 + (c.x - this.camX) * this.view;
      const y = height / 2 + (c.y - this.camY) * this.view;
      const r = Math.max(6 * scale, c.radius * this.view);
      for (let i = 0; i < 2; i++) {
        const u = (this.time / SPOTLIGHT_BEAT + i / 2) % 1;
        ctx.beginPath();
        ctx.arc(x, y, r * (1.3 + 2 * u), 0, Math.PI * 2);
        ctx.lineWidth = 2.5 * scale * (1 - u);
        ctx.strokeStyle = `rgba(255, 244, 205, ${0.85 * (1 - u) * fade})`;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  /** A big enemy under attack: a thin ring round it that runs out with its time limit. */
  private drawSiegeClocks(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number): void {
    const limit = this.sim.config.siegeTime;
    for (const e of this.sim.enemies) {
      if (e.dying || e.fight <= 0 || !this.visible(e.x, e.y, e.radius * 2)) continue;
      const left = Math.max(0, 1 - e.fight / limit);
      const x = width / 2 + (e.x - this.camX) * this.view;
      const y = height / 2 + (e.y - this.camY) * this.view;
      const r = e.radius * this.view * 1.18 + 6 * scale;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineWidth = 3 * scale + 0.5;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      // It blinks in the last moments.
      ctx.strokeStyle = `rgba(255, 245, 225, ${left < 0.3 ? 0.5 + 0.4 * Math.sin(this.time * 18) : 0.8})`;
      ctx.beginPath();
      ctx.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + left * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawScreen(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const scale = this.uiScale;
    if (this.opening && this.opening.fog > 0.005) this.drawFog(ctx, width, height, this.opening);
    if (this.microscope) {
      this.microscope.draw(ctx, width, height);
      this.introSkip.draw(ctx, width, height, scale);
      return;
    }
    this.introSkip.draw(ctx, width, height, scale);
    const me = this.sim.main;
    if (!this.ending) this.drawSiegeClocks(ctx, width, height, scale);
    if (this.opening) this.guide.draw(ctx, this.opening.guide(), { width, height, camX: this.camX, camY: this.camY, zoom: this.view }, me, scale);
    this.holdPrompt.draw(ctx, width / 2 + (me.x - this.camX) * this.view, height / 2 + (me.y - this.camY) * this.view, me.radius * this.view, scale, height, this.sim.holding, this.sim.charge);
    if (!this.ending) this.dnaTree.draw(ctx, height, scale, this.sim.dna, (m) => this.sim.hyperLevel(m.ability));
    if (!this.ending) this.drawSpotlight(ctx, width, height, scale);
    // ORIGIN 0.9: the shadow boss's dark level, and the darkening that marks any boss's arrival.
    if (this.sim.darkness > 0.01 && !this.ending) {
      const umbra = this.sim.bossType === 'shadow';
      const glows = umbra && this.sim.hasGlow;
      this.drawFog(ctx, width, height, { fog: this.sim.darkness * (glows ? 0.8 : 1), sight: this.sim.config.shadowSight * (glows ? this.sim.config.glowSight : 1) }, glows ? 0.7 : 0.45, umbra);
    }
    if (this.gloom > 0.005 && !this.ending) {
      ctx.fillStyle = `rgba(2, 3, 10, ${this.gloom})`;
      ctx.fillRect(0, 0, width, height);
    }
    if (!this.ending) this.drawBossClock(ctx, width, height);
    if (!this.ending) this.drawBossHazards(ctx, width, height, scale);
    if (!this.ending) this.drawBossHealth(ctx, width, height, scale);
    if (!this.ending) this.pilot.drawAim(ctx, this.frameDt, this.sight(this.view), me.radius * this.view, scale);

    this.drawDangerAhead(ctx, width, height);

    if (this.hurtFlash > 0) {
      // The red edge is painted once, small (it is a soft gradient), and stretched over the screen.
      const v = this.vignette(width, height);
      ctx.save();
      ctx.globalAlpha = 0.5 * this.hurtFlash;
      ctx.drawImage(v, 0, 0, width, height);
      ctx.restore();
    }

    this.drawBursts(ctx, width, height);
    if (this.flash > 0) {
      ctx.fillStyle = `rgba(220, 255, 245, ${0.35 * this.flash})`;
      ctx.fillRect(0, 0, width, height);
    }

    if (this.sim.phase === 'complete') this.drawComplete(ctx, width, height, scale);
    if (this.devView) this.drawDevView(ctx, width, height, scale);
    this.findCard.draw(ctx, width, height, scale, (c, id, x, y, r, age) => this.drawPortrait(c, id, x, y, r, age));
  }

  /**
   * The dev view (a lab tool, entry 120): a mass number floats over every round body; while the lab is
   * paused (the mouse free) the body under the cursor gets a full card. See DevView.ts.
   */
  private drawDevView(ctx: CanvasRenderingContext2D, width: number, height: number, scale: number): void {
    const margin = 120 * scale;
    const onScreen = (x: number, y: number): boolean => x > -margin && x < width + margin && y > -margin && y < height + margin;
    const targets: DevTarget[] = [];
    const place = (x: number, y: number, r: number): { x: number; y: number; r: number } | null => {
      const sx = width / 2 + (x - this.camX) * this.view;
      const sy = height / 2 + (y - this.camY) * this.view;
      const sr = r * this.view;
      return onScreen(sx, sy) ? { x: sx, y: sy, r: sr } : null;
    };
    for (const c of this.sim.cells) {
      if (c.state === 'dying') continue;
      const p = place(c.x, c.y, c.radius);
      if (!p) continue;
      const m = this.sim.shownMass(c); // without swelling; with tiers in the frame where you are ~150 (owner 2026-12-07)
      targets.push({ ...p, mass: m, info: () => cellInfo(c, m) });
    }
    for (const e of this.sim.enemies) {
      if (e.dying || this.sim.mimicHidden(e)) continue;
      const p = place(e.x, e.y, e.radius);
      if (!p) continue;
      const m = this.sim.shownMassOfRadius(e.radius);
      targets.push({ ...p, mass: m, info: () => enemyInfo(e, m) });
    }
    for (const n of this.sim.nutrients) {
      const r = this.sim.nutrientRadius(n);
      const p = place(n.x, n.y, r);
      if (!p) continue;
      const m = this.sim.shownMassOfRadius(r);
      targets.push({ ...p, mass: m, info: () => nutrientInfo(n, r, m) });
    }
    for (const t of this.sim.traps) {
      const p = place(t.x, t.y, t.radius);
      if (!p) continue;
      const m = this.sim.shownMassOfRadius(t.radius);
      targets.push({ ...p, mass: m, info: () => trapInfo(t, m) });
    }
    for (const t of targets) drawMassTag(ctx, t.x, t.y, t.r, t.mass, scale);
    // The full card only while the lab is paused: the mouse is then free and `input.x/y` is where it points.
    if (this.input.locked) return;
    const hit = nearestTarget(targets, this.input.x, this.input.y, 10 * scale);
    if (hit) drawInfoCard(ctx, hit, this.input.x, this.input.y, width, height, scale);
  }

  // ---------------------------------------------------------------------------------------

  /** The zoom things are shown at: the camera zoom with the camera effects on top. */
  private get view(): number {
    return this.zoom * (1 + this.kick) * this.speedZoom;
  }

  private sight(zoom: number): View {
    return { camX: this.camX, camY: this.camY, zoom, width: this.width, height: this.height };
  }

  /** Is a world point inside (or near) the visible area? Used so off-screen events stay silent. */
  private visible(x: number, y: number, margin = 0): boolean {
    return Math.abs(x - this.camX) < this.width / 2 / this.view + margin && Math.abs(y - this.camY) < this.height / 2 / this.view + margin;
  }

  /**
   * The model a player cell is drawn with: the main cell's design; a duplicate's individual; a mutant
   * duplicate is an individual of its mutation's species; an infected one is the toxic version of
   * whichever of those it looked like.
   */
  private cellDesign(cell: Cell): CellDesign {
    const d = this.plainDesign(cell);
    // A poisoned duplicate keeps its sick colours even while you are still white.
    const white = isToxic(cell.mutation) ? 0 : this.opening?.white ?? 0;
    return white > 0 ? mixDesign(this.blank(d), d, 1 - white) : d;
  }

  /** The opening's blank white version of a design (made once per design). */
  private blank(d: CellDesign): CellDesign {
    let b = this.blanks.get(d);
    if (!b) {
      b = blankCell(d);
      this.blanks.set(d, b);
    }
    return b;
  }

  /** Camouflage (entry 107): the design blended toward the colour of the water, `k` of the way (in 8 steps, cached). */
/** A cell's size after a bite: a quick swell that settles back (1.08 -> 1 over GULP seconds). */
  private gulp(id: number): number {
    const at = this.gulps.get(id);
    if (at === undefined) return 1;
    const u = (this.time - at) / GULP;
    if (u >= 1 || u < 0) {
      this.gulps.delete(id);
      return 1;
    }
    return 1 + 0.08 * (1 - u) * (1 - u);
  }

  /** A design pulled toward a deep dark red-black by k (0..1), in six steps, made once each. */
  private dimmer(d: CellDesign, k: number): CellDesign {
    const step = Math.max(0, Math.min(6, Math.round(k * 6)));
    if (step === 0) return d;
    let list = this.dimmed.get(d);
    if (!list) this.dimmed.set(d, (list = []));
    let b = list[step];
    if (!b) {
      const m = (c: Rgb): Rgb => mix(c, [26, 10, 16], (step / 6) * 0.6);
      b = { ...d, skin: m(d.skin), body: m(d.body), nucleus: m(d.nucleus), heart: m(d.heart), granule: m(d.granule), partA: m(d.partA), partB: m(d.partB), fold: m(d.fold), spotColour: m(d.spotColour) };
      list[step] = b;
    }
    return b;
  }

  private camo(d: CellDesign, k: number, toward: Rgb = WATER): CellDesign {
    const step = Math.round(Math.max(0, Math.min(1, k)) * 8) + (toward === WATER ? 0 : 9);
    let byStep = this.camos.get(d);
    if (!byStep) {
      byStep = [];
      this.camos.set(d, byStep);
    }
    let b = byStep[step];
    if (!b) {
      const m = (c: Rgb): Rgb => mix(c, toward, (step % 9) / 8);
      b = { ...d, skin: m(d.skin), body: m(d.body), nucleus: m(d.nucleus), heart: m(d.heart), granule: m(d.granule), partA: m(d.partA), partB: m(d.partB), fold: m(d.fold), spotColour: m(d.spotColour) };
      byStep[step] = b;
    }
    return b;
  }

  /** Plague (owner, entry 106): a much darker version of a design (made once per design). */
  private darker(d: CellDesign): CellDesign {
    let b = this.darks.get(d);
    if (!b) {
      // Still the toxic green, only darker (owner, entry 107), with a red heart.
      const k = (c: Rgb): Rgb => [Math.round(c[0] * 0.42), Math.round(c[1] * 0.55), Math.round(c[2] * 0.38)];
      b = { ...d, skin: k(d.skin), body: k(d.body), nucleus: [130, 18, 32], heart: [200, 30, 45], granule: k(d.granule), partA: k(d.partA), partB: k(d.partB), fold: k(d.fold), spotColour: k(d.spotColour) };
      this.darks.set(d, b);
    }
    return b;
  }

  private plainDesign(cell: Cell): CellDesign {
    if (cell.isMain) return this.cells.design('player');
    if (isToxic(cell.mutation)) return cell.mutation?.kind === 'plague' ? this.darker(this.cells.toxic(cell.lookSeed, cell.id)) : this.cells.toxic(cell.lookSeed, cell.id);
    if (cell.lookSeed !== null) return this.cells.mutantIndividual(cell.lookSeed, cell.id);
    return this.cells.individual('player', cell.id);
  }

  /** Colour of a mutation: the body paint of its species (toxic ones: a seed-made murky tint). */
  mutationColour(m: Mutation): [number, number, number] {
    return m.toxic ? this.cells.toxic(null, m.seed).body : this.cells.mutant(m.seed).body;
  }

  private onEvent(event: SimEvent, scale: number): void {
    const a = this.audio;
    switch (event.type) {
      case 'rescale': {
        this.zoneTimer = 0;
        // Mass growth: the world shrank about the main cell. Shrink everything drawn in world space the
        // same way and zoom in to match, so nothing jumps; then the camera slowly pulls back out (owner:
        // the zoom lags behind growth, so you fill the screen for a while and feel bigger).
        const { x, y, f } = event;
        const at = (p: { x: number; y: number }): void => {
          p.x = x + (p.x - x) * f;
          p.y = y + (p.y - y) * f;
        };
        this.camX = x + (this.camX - x) * f;
        this.camY = y + (this.camY - y) * f;
        this.zoom /= f;
        this.lastCamX = this.camX;
        this.lastCamY = this.camY;
        for (const r of this.rings) {
          at(r);
          r.from *= f;
          r.to *= f;
          r.width *= f;
        }
        for (const s of this.specks) at(s);
        for (const p of this.plumes) {
          at(p);
          p.r0 *= f;
          p.r1 *= f;
        }
        for (const g of this.glows) {
          at(g);
          g.radius *= f;
        }
        for (const m of this.motes) at(m);
        for (const s of this.streaks) at(s);
        for (const p of this.air.particles) at(p);
        this.wake.rescale(f, x, y);
        break;
      }
      case 'eat': {
        if (!this.visible(event.x, event.y)) break;
        this.splash(event.x, event.y, 4, 110, 2, this.cells.design('food').skin);
        this.gulps.set(event.cellId, this.time);
        // Bigger nutrients make a bigger ring.
        this.addRing(event.x, event.y, 0.35, 4 * scale, 16 * scale * (0.7 + 0.3 * Math.sqrt(event.value)), 0.7, 1.5 * scale, [255, 235, 150]);
        // Quick bites climb a pentatonic scale, so a feeding run plays a rising little tune (owner 2026-12-08).
        this.eatRun = this.time - this.lastEat < EAT_RUN_GAP ? Math.min(EAT_SCALE.length - 1, this.eatRun + 1) : 0;
        this.lastEat = this.time;
        if (this.time - this.lastEatSound > 0.06) {
          this.lastEatSound = this.time;
          const f = 560 * Math.pow(2, EAT_SCALE[this.eatRun]! / 12);
          a.playTone({ freq: f, endFreq: f * 1.35, duration: 0.09, gain: 0.07 });
        }
        break;
      }
      case 'divide': {
        if (!this.visible(event.x, event.y)) break;
        this.addRing(event.x, event.y, 0.6, 10 * scale, 70 * scale, 0.8, 2.5 * scale, [170, 255, 235]);
        this.splash(event.x, event.y, 7, 160, 2.6, this.cells.design('player').body);
        this.kick += 0.008;
        a.playTone({ freq: 300, endFreq: 480, duration: 0.2, gain: 0.2 });
        break;
      }
      case 'eatEnemy': {
        if (!this.visible(event.x, event.y)) break;
        this.addRing(event.x, event.y, 0.45, 6 * scale, 40 * scale * (0.7 + 0.15 * Math.sqrt(event.value)), 0.9, 2.5 * scale, [255, 225, 160]);
        this.splash(event.x, event.y, 4, 170, 2.6, this.cells.design('prey').heart);
        this.burstInto(event.x, event.y, Math.min(14, 4 + event.value), this.cells.design('prey').heart);
        a.playTone({ freq: 420, endFreq: 760, duration: 0.18, gain: 0.16 });
        break;
      }
      case 'cellEaten': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.5, 6 * scale, 50 * scale, 0.8, 2.5 * scale, [255, 110, 90]);
        this.splash(event.x, event.y, 9, 190, 2.6, this.cells.design('player').body);
        this.shake = Math.max(this.shake, 0.4);
        a.playTone({ freq: 260, endFreq: 110, duration: 0.3, gain: 0.16, type: 'sawtooth' });
        break;
      }
      case 'antidoteBurst': {
        this.splash(event.x, event.y, 20, 300, 3, [255, 240, 170]);
        this.addRing(event.x, event.y, 0.8, 20 * scale, 200 * scale, 0.8, 3 * scale, [255, 240, 170]);
        a.playTone({ freq: 520, endFreq: 260, duration: 0.4, gain: 0.08 });
        break;
      }
      case 'antidote': {
        this.flash = Math.max(this.flash, 0.6);
        this.addRing(event.x, event.y, 1.2, 20 * scale, 600 * scale, 0.9, 4 * scale, [255, 245, 200]);
        a.playTone({ freq: 520, endFreq: 1040, duration: 0.6, gain: 0.08 });
        break;
      }
      case 'bossFound': {
        // Its intro is over and the fight starts: the Mire bellows, the Bulwark roars, the Umbra hisses close by.
        const t = this.sim.bossType;
        this.shake = Math.max(this.shake, t === 'shadow' ? 0.2 : 0.8);
        if (t === 'shadow') a.playTone({ freq: 400, endFreq: 120, duration: 1.4, gain: 0.06 });
        else if (t === 'shielded') {
          a.playTone({ freq: 90, endFreq: 50, duration: 1.3, gain: 0.2, type: 'sawtooth' });
          a.playTone({ freq: 135, endFreq: 70, duration: 1.1, gain: 0.1, type: 'sawtooth', delay: 0.05 });
        } else a.playTone({ freq: 65, endFreq: 40, duration: 1.6, gain: 0.22, type: 'sawtooth' });
        break;
      }
      case 'bossPhase': {
        // A new phase: a low swell into an attack; a wet tearing as it starts splitting off minions.
        const b = this.sim.boss;
        this.shake = Math.max(this.shake, 0.4);
        if (event.phase === 'attack') a.playTone({ freq: 70, endFreq: 95, duration: 0.9, gain: 0.12, type: 'sawtooth' });
        else {
          a.playTone({ freq: 240, endFreq: 90, duration: 0.7, gain: 0.09 });
          // The Bulwark's shield bursts as it drops.
          if (b && this.sim.bossType === 'shielded') this.addRing(b.x, b.y, 0.7, b.radius * this.sim.config.shieldReach, b.radius * 2.4, 0.8, 4 * scale, [190, 235, 255]);
        }
        break;
      }
      case 'bossAttack': {
        const k = event.kind;
        if (k === 'spray') {
          // The Mire heaves and hurls: a wet gulp, a low grunt, and the whoosh of the throw.
          const { pan } = this.heard(event.x, event.y);
          a.playNoise({ duration: 0.22, gain: 0.07, from: 260, to: 120, filter: 'lowpass', q: 6, pan });
          a.playTone({ freq: 95, endFreq: 52, duration: 0.35, gain: 0.1, type: 'triangle', pan });
          a.playNoise({ duration: 0.45, gain: 0.05, from: 400, to: 2200, filter: 'bandpass', q: 0.8, delay: 0.12, attack: 0.15, pan });
        } else if (k === 'bubbles') {
          // It blows: a deep gurgle, then bubbles welling up.
          a.playNoise({ duration: 1.2, gain: 0.08, from: 140, to: 320, filter: 'lowpass', q: 8, attack: 0.2 });
          for (let i = 0; i < 7; i++) a.playTone({ freq: 260 + 90 * i + Math.random() * 60, endFreq: 520 + 120 * i, duration: 0.09, gain: 0.03, delay: 0.15 + i * 0.1 + Math.random() * 0.05, pan: Math.random() * 1.2 - 0.6 });
        }
        else if (k === 'beam') {
          // A wet charging whine, then the lance and its hiss.
          const w = this.sim.config.beamWarn;
          a.playTone({ freq: 140, endFreq: 420, duration: w, gain: 0.035, type: 'triangle' });
          a.playNoise({ duration: w, gain: 0.03, from: 200, to: 900, filter: 'bandpass', q: 5, attack: w * 0.8 });
          a.playNoise({ duration: 0.5, gain: 0.1, from: 3200, to: 500, filter: 'bandpass', q: 1.5, delay: w });
          a.playTone({ freq: 220, endFreq: 55, duration: 0.45, gain: 0.1, type: 'sawtooth', delay: w });
        }
        else if (k === 'lunge' || k === 'flurry') {
          if (this.sim.bossType === 'shadow') {
            // The Umbra marks you: a swelling inhale from where it is, two detuned tones rising into a
            // glassy ping as it locks (the ping is your cue to move).
            const { pan } = this.heard(event.x, event.y);
            const w = this.sim.lungeWarn;
            a.playNoise({ duration: w + 0.05, gain: 0.07, from: 1200, to: 5200, filter: 'bandpass', q: 3, attack: w * 0.9, pan });
            a.playNoise({ duration: w + 0.05, gain: 0.04, from: 180, to: 420, filter: 'lowpass', q: 6, attack: w * 0.8, pan });
            a.playTone({ freq: 310, endFreq: 620, duration: w, gain: 0.02, pan });
            a.playTone({ freq: 317, endFreq: 640, duration: w, gain: 0.02, pan });
            a.playTone({ freq: 1760, endFreq: 1700, duration: 0.18, gain: 0.03, type: 'triangle', delay: w - 0.04, pan });
            a.playTone({ freq: 2637, endFreq: 2600, duration: 0.12, gain: 0.012, type: 'sine', delay: w - 0.04, pan });
          } else a.playTone({ freq: 180, endFreq: 150, duration: 0.8, gain: 0.04 });
        }
        break;
      }
      case 'bossSplash': {
        if (!this.visible(event.x, event.y, 400)) break;
        // The Mire's intro throws harmless sludge about: a splat and a quick ring, so it reads as chaos.
        if (event.harmless) this.addRing(event.x, event.y, 0.5, 6 * scale, 60 * scale, 0.5, 3 * scale, [150, 200, 60]);
        if (event.dark) a.playTone({ freq: 120, endFreq: 60, duration: 0.15, gain: 0.08 });
        else if (this.sim.bossType === 'toxic' && !event.harmless) {
          // A glob lands: droplets fly, a splat ring, and a wet slap (a few at most at once, so a clump is one splat).
          const size = this.sim.main.radius * 2.2;
          this.mireDrops.splash(event.x, event.y, size, 5, [168, 222, 70]);
          this.addRing(event.x, event.y, 0.35, size * 0.3, size * 1.4, 0.45, 2.5 * scale, [200, 245, 110]);
          if (this.time - this.splatAt > 0.07) {
            this.splatAt = this.time;
            const { pan, vol } = this.heard(event.x, event.y);
            a.playNoise({ duration: 0.16, gain: 0.09 * vol, from: 1400, to: 260, filter: 'bandpass', q: 1.4, pan });
            a.playTone({ freq: 170 + Math.random() * 40, endFreq: 60, duration: 0.14, gain: 0.07 * vol, pan });
          }
        } else a.playTone({ freq: 160, endFreq: 55, duration: 0.25, gain: event.harmless ? 0.05 : 0.07 });
        break;
      }
      case 'ringTouch': {
        // You swam into the Mire's ring: everything you have turns.
        this.addRing(event.x, event.y, 1.2, this.sim.main.radius, this.sim.main.radius * 12, 0.8, 6 * scale, [180, 230, 80]);
        a.playTone({ freq: 220, endFreq: 70, duration: 1.2, gain: 0.12, type: 'sawtooth' });
        a.playNoise({ duration: 1.4, gain: 0.08, from: 4000, to: 600, filter: 'highpass', attack: 0.05 });
        this.mireDrops.splash(event.x, event.y, this.sim.main.radius * 3, 18, [180, 232, 80]);
        this.shake = Math.max(this.shake, 0.6);
        break;
      }
      case 'minionWave': {
        // The next, bigger wave: it swells and heaves them out, a deeper groan each time.
        for (const b of this.sim.bossBodies) {
          b.pulse = 1.4;
          this.addRing(b.x, b.y, 0.7, b.radius, b.radius * 1.8, 0.6, 5 * scale, [170, 225, 70]);
          this.mireDrops.splash(b.x, b.y, b.radius * 0.4, 12, [160, 215, 60]);
        }
        const f = 110 - 25 * event.wave;
        a.playTone({ freq: f, endFreq: f * 0.55, duration: 0.8, gain: 0.13, type: 'sawtooth' });
        a.playNoise({ duration: 0.7, gain: 0.08, from: 200, to: 900, filter: 'bandpass', q: 2, attack: 0.2 });
        this.shake = Math.max(this.shake, 0.4 + 0.2 * event.wave);
        break;
      }
      case 'mireForm': {
        // The Mire starts to gather: a deep rising groan.
        a.playTone({ freq: 40, endFreq: 110, duration: 6, gain: 0.16, type: 'sawtooth' });
        a.playTone({ freq: 60, endFreq: 165, duration: 6, gain: 0.06, type: 'triangle' });
        a.playNoise({ duration: 6, gain: 0.07, from: 90, to: 600, filter: 'lowpass', q: 4, attack: 2 });
        for (let i = 0; i < 14; i++) a.playTone({ freq: 180 + Math.random() * 300, endFreq: 500 + Math.random() * 400, duration: 0.08, gain: 0.025, delay: 0.3 + i * 0.4 + Math.random() * 0.2, pan: Math.random() * 1.4 - 0.7 });
        break;
      }
      case 'bossSplit': {
        // The Mire tears itself in two.
        const b = this.sim.boss;
        if (b) this.addRing(b.x, b.y, 1.2, b.radius, b.radius * 4, 0.9, 8 * scale, [170, 220, 70]);
        for (const [i, f] of [98, 82, 65].entries()) a.playTone({ freq: f, endFreq: f * 0.6, duration: 0.7, gain: 0.14, delay: i * 0.15, type: 'sawtooth' });
        // A wet tearing, and its insides spatter out.
        a.playNoise({ duration: 0.9, gain: 0.1, from: 180, to: 1400, filter: 'bandpass', q: 3, attack: 0.25 });
        a.playNoise({ duration: 0.3, gain: 0.08, from: 1200, to: 200, filter: 'lowpass', delay: 0.7 });
        if (b) this.mireDrops.splash(b.x, b.y, b.radius * 0.6, 30, [160, 215, 60]);
        this.shake = Math.max(this.shake, 1);
        break;
      }
      case 'bubblePop': {
        if (!this.visible(event.x, event.y, event.r)) break;
        // The bubble bursts: its skin flies apart in droplets, with a wet pop.
        this.addRing(event.x, event.y, 0.3, event.r, event.r * 1.5, 0.6, 3 * scale, [215, 250, 130]);
        this.mireDrops.splash(event.x, event.y, event.r * 0.5, 12, [200, 242, 110]);
        const heard = this.heard(event.x, event.y);
        a.playNoise({ duration: 0.07, gain: 0.05 * heard.vol, from: 3000, to: 900, filter: 'bandpass', q: 2, pan: heard.pan });
        a.playTone({ freq: 700, endFreq: 1500, duration: 0.07, gain: 0.03 * heard.vol, pan: heard.pan });
        break;
      }
      case 'bossRegain': {
        // You lost your group: its minions flow back into it.
        const b = this.sim.boss;
        if (b) this.addRing(b.x, b.y, 1.1, b.radius * 4, b.radius, 0.7, 5 * scale, [200, 190, 220]);
        for (const [i, f] of [262, 233, 196].entries()) a.playTone({ freq: f, duration: 0.6, gain: 0.07, delay: i * 0.12, type: 'triangle' });
        break;
      }
      case 'bossSpawn': {
        this.shownHp = 1;
        // Its intro starts (boss update 2): the Umbra comes quietly, the light just fading; the others with a boom.
        if (this.sim.bossType === 'shadow') {
          // The Umbra: the light goes, and a low breath fills the dark.
          a.playTone({ freq: 50, endFreq: 42, duration: 3, gain: 0.035, type: 'triangle' });
          a.playTone({ freq: 53, endFreq: 44, duration: 3, gain: 0.02, type: 'triangle' });
          a.playNoise({ duration: 5, gain: 0.05, from: 200, to: 90, filter: 'lowpass', q: 3, attack: 1.5 });
          break;
        }
        this.shake = 1;
        this.arrival = 1;
        a.playTone({ freq: 70, endFreq: 40, duration: 1.4, gain: 0.25, type: 'sawtooth' });
        break;
      }
      case 'bossDart': {
        if (this.sim.bossType === 'shadow') {
          // The Umbra lunges: a tearing whoosh that sweeps from its side across to the other (a doppler
          // pass), a hiss on top and a sub thump under it.
          const { pan } = this.heard(event.x, event.y);
          a.playNoise({ duration: 0.22, gain: 0.11, from: 500, to: 2800, filter: 'bandpass', q: 1.4, attack: 0.08, pan });
          a.playNoise({ duration: 0.35, gain: 0.09, from: 2800, to: 400, filter: 'bandpass', q: 1.4, delay: 0.16, pan: -pan * 0.8 });
          a.playNoise({ duration: 0.3, gain: 0.03, from: 6000, filter: 'highpass', attack: 0.15, delay: 0.05 });
          a.playTone({ freq: 95, endFreq: 32, duration: 0.4, gain: 0.14, type: 'sine', delay: 0.14 });
          a.playTone({ freq: 190, endFreq: 70, duration: 0.2, gain: 0.04, type: 'triangle', delay: 0.14 });
          break;
        }
        a.playTone({ freq: 120, endFreq: 260, duration: 0.5, gain: 0.08 });
        break;
      }
      case 'umbraShift': {
        // It flits through the dark: a soft rush, from where it went.
        if (this.sim.bossPhase === 'intro' || this.time - this.shiftSoundAt < 0.4) break;
        this.shiftSoundAt = this.time;
        const { pan } = this.heard(event.x, event.y);
        // Like cloth through air: a soft swell that falls away, with a breathy top.
        a.playNoise({ duration: 0.45, gain: 0.028, from: 900, to: 260, filter: 'lowpass', q: 1.5, attack: 0.12, pan });
        a.playNoise({ duration: 0.3, gain: 0.008, from: 3500, to: 2000, filter: 'bandpass', q: 4, attack: 0.1, pan });
        break;
      }
      case 'giantBlast': {
        // A giant goes off: a red flash, a shock ring, a deep boom.
        this.addRing(event.x, event.y, 0.6, event.r * 0.2, event.r, 0.9, 8 * scale, [255, 70, 50]);
        this.addRing(event.x, event.y, 0.9, event.r * 0.5, event.r * 1.4, 0.4, 4 * scale, [140, 90, 200]);
        this.mireDrops.splash(event.x, event.y, event.r * 0.3, 26, [60, 20, 70]);
        this.shake = Math.max(this.shake, 1.2);
        const { pan, vol } = this.heard(event.x, event.y);
        a.playNoise({ duration: 1.4, gain: 0.18 * vol, from: 1400, to: 50, filter: 'lowpass', q: 1, pan });
        a.playNoise({ duration: 0.12, gain: 0.1 * vol, from: 3000, filter: 'highpass', pan });
        for (let i = 0; i < 6; i++) a.playNoise({ duration: 0.05, gain: 0.04 * vol, from: 2000 + 2000 * Math.random(), filter: 'bandpass', q: 3, delay: 0.08 + i * 0.07 + Math.random() * 0.05, pan: pan + Math.random() * 0.4 - 0.2 });
        a.playTone({ freq: 70, endFreq: 26, duration: 1.1, gain: 0.22 * vol, type: 'sine', pan });
        a.playTone({ freq: 140, endFreq: 50, duration: 0.5, gain: 0.06 * vol, type: 'triangle', pan });
        break;
      }
      case 'stomp': {
        this.shake = Math.max(this.shake, 0.15 + 0.6 * event.near);
        a.playTone({ freq: 55, endFreq: 35, duration: 0.35, gain: 0.08 + 0.2 * event.near });
        if (this.sim.bossType === 'shielded') {
          // The Bulwark's footfalls roll away in echoes, and a ring spreads from where it treads.
          const { pan } = this.heard(event.x, event.y);
          a.playNoise({ duration: 0.3, gain: 0.05 + 0.08 * event.near, from: 320, to: 60, filter: 'lowpass', pan });
          a.playTone({ freq: 150, endFreq: 55, duration: 0.28, gain: 0.1 + 0.16 * event.near, type: 'triangle', pan });
          a.playNoise({ duration: 0.14, gain: 0.07 + 0.11 * event.near, from: 1100, to: 250, filter: 'bandpass', q: 0.8, pan });
          a.playTone({ freq: 410, endFreq: 370, duration: 0.5, gain: 0.015 + 0.03 * event.near, delay: 0.03, echo: true, pan });
          for (let i = 0; i < 3; i++) a.playNoise({ duration: 0.05, gain: 0.02 + 0.03 * event.near, from: 1800 + 700 * i, filter: 'bandpass', q: 4, delay: 0.1 + i * 0.07, pan });
          for (const [i, g] of [0.45, 0.22, 0.1].entries()) a.playTone({ freq: 52, endFreq: 34, duration: 0.4, gain: (0.04 + 0.16 * event.near) * g, delay: 0.28 * (i + 1), pan: pan * (i % 2 ? -0.6 : 1) });
          const b = this.sim.boss;
          if (b && this.sim.bossPhase === 'intro') for (let i = 0; i < 2; i++) this.addRing(event.x, event.y, 1.6, b.radius, b.radius * 9, 0.35 - 0.12 * i, 5 * scale, [190, 225, 255], i * 0.25);
        }
        break;
      }
      case 'guardSpawn': {
        const b = this.sim.boss;
        if (b) this.addRing(event.x, event.y, 0.8, b.radius * 3, b.radius * 0.8, 0.8, 5 * scale, [200, 230, 255]);
        const { pan } = this.heard(event.x, event.y);
        a.playNoise({ duration: 0.6, gain: 0.07, from: 120, to: 900, filter: 'bandpass', q: 3, attack: 0.4, pan });
        a.playTone({ freq: 160, endFreq: 70, duration: 0.5, gain: 0.08, type: 'square', delay: 0.4, pan });
        break;
      }
      case 'guardSlam': {
        const R = this.sim.main.radius * 14;
        this.addRing(event.x, event.y, 0.8, R * 0.1, R, 0.8, 9 * scale, [225, 240, 255]);
        this.shake = 1;
        this.hurtFlash = Math.max(this.hurtFlash, 0.6);
        a.playTone({ freq: 90, endFreq: 30, duration: 0.8, gain: 0.25 });
        a.playNoise({ duration: 0.6, gain: 0.14, from: 1600, to: 80, filter: 'lowpass' });
        break;
      }
      case 'bossFailed': {
        // Out of time: the group dissolves, you shrink back a level, the boss sinks into the dark.
        this.hurtFlash = 1;
        this.shake = 1;
        this.arrival = 0.6;
        this.addRing(event.x, event.y, 1.2, 600 * scale, 40 * scale, 0.8, 5 * scale, [120, 90, 140]);
        for (const [i, f] of [392, 330, 262, 196].entries()) a.playTone({ freq: f, duration: 0.9, gain: 0.08, delay: i * 0.16, type: 'triangle' });
        break;
      }
      case 'bossDefeated': {
        this.flash = Math.max(this.flash, 0.8);
        this.shake = 1;
        this.splash(event.x, event.y, 30, 400, 4, this.cells.mutant(BOSS_SEED).body);
        this.addRing(event.x, event.y, 1.4, 40 * scale, 700 * scale, 0.9, 5 * scale, [255, 240, 210]);
        for (const [i, f] of [330, 440, 554, 659].entries()) a.playTone({ freq: f, duration: 0.7, gain: 0.1, delay: i * 0.09 });
        break;
      }
      case 'minion': {
        if (this.visible(event.x, event.y, 200)) a.playTone({ freq: 140, endFreq: 220, duration: 0.2, gain: 0.06 });
        break;
      }
      case 'hurt': {
        this.hurtFlash = 1;
        this.shake = 1;
        this.splash(event.x, event.y, 12, 230, 3, [232, 24, 32]);
        this.addRing(event.x, event.y, 0.7, 10 * scale, 110 * scale, 0.9, 3 * scale, [255, 90, 80]);
        a.playTone({ freq: 180, endFreq: 60, duration: 0.45, gain: 0.25, type: 'sawtooth' });
        break;
      }
      case 'enemyDivide': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.6, 10 * scale, 80 * scale, 0.7, 2.5 * scale, [255, 110, 90]);
        a.playTone({ freq: 200, endFreq: 320, duration: 0.25, gain: 0.14, type: 'square' });
        break;
      }
      case 'starve': {
        if (!this.visible(event.x, event.y, 200)) break;
        for (let i = 0; i < 10; i++) {
          const ang = Math.random() * Math.PI * 2;
          const sp = (30 + Math.random() * 80) * scale;
          this.specks.push({ x: event.x, y: event.y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, age: 0, duration: 0.9, size: (1.5 + Math.random() * 2) * scale });
        }
        a.playTone({ freq: 200, endFreq: 80, duration: 0.5, gain: 0.14, type: 'triangle' });
        break;
      }
      case 'infect': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.6, 6 * scale, 45 * scale, 0.8, 2.5 * scale, [150, 160, 90]);
        this.splash(event.x, event.y, 6, 120, 2.2, this.cells.toxic(event.lookSeed, event.seed).body);
        // A sour, wavering tone (placeholder).
        a.playTone({ freq: 240, endFreq: 190, duration: 0.35, gain: 0.12, type: 'square' });
        break;
      }
      case 'wither': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.splash(event.x, event.y, 8, 120, 2.4, [110, 120, 70]);
        a.playTone({ freq: 160, endFreq: 70, duration: 0.5, gain: 0.13, type: 'triangle' });
        break;
      }
      case 'toxicPopped': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.splash(event.x, event.y, 5, 100, 2, [110, 120, 70]);
        a.playTone({ freq: 300, endFreq: 220, duration: 0.12, gain: 0.08, type: 'square' });
        break;
      }
      case 'carrierKilled': {
        this.kick += 0.02;
        this.shake = Math.max(this.shake, 0.35);
        this.splash(event.x, event.y, 10, 260, 3, this.cells.mutant(event.seed).body);
        this.burstInto(event.x, event.y, 30, this.cells.mutant(event.seed).body);
        this.addRing(event.x, event.y, 0.9, 20 * scale, 220 * scale, 0.9, 3.5 * scale, [255, 240, 200]);
        for (const [i, f] of [440, 554, 659].entries()) a.playTone({ freq: f, duration: 0.5, gain: 0.1, delay: i * 0.07 });
        break;
      }
      case 'repel': {
        // It holds out: it throws your duplicates off and swells.
        this.kick += 0.03;
        this.shake = Math.max(this.shake, 0.55);
        this.addRing(event.x, event.y, 0.8, event.radius, event.radius * 3.2, 0.9, 4 * scale, [255, 235, 220]);
        a.playTone({ freq: 180, endFreq: 80, duration: 0.6, gain: 0.15, type: 'sawtooth' });
        break;
      }
      case 'giantKilled': {
        this.kick += 0.015;
        this.shake = Math.max(this.shake, 0.3);
        this.addRing(event.x, event.y, 0.9, 20 * scale, 200 * scale, 0.8, 3 * scale, [230, 235, 240]);
        for (const [i, f] of [330, 392, 494].entries()) a.playTone({ freq: f, duration: 0.45, gain: 0.09, delay: i * 0.07 });
        break;
      }
      case 'saved': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.7, 8 * scale, 70 * scale, 0.9, 2.5 * scale, [255, 250, 210]);
        a.playTone({ freq: 520, endFreq: 880, duration: 0.3, gain: 0.08 });
        break;
      }
      case 'thorns': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.35, 6 * scale, 45 * scale, 0.9, 2.5 * scale, [255, 240, 200]);
        a.playTone({ freq: 980, endFreq: 620, duration: 0.1, gain: 0.05, type: 'square' });
        break;
      }
      case 'leech': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.8, 10 * scale, 160 * scale, 0.6, 2 * scale, [255, 140, 150]);
        a.playTone({ freq: 330, endFreq: 440, duration: 0.3, gain: 0.05 });
        break;
      }
      case 'spore': {
        this.addRing(event.x, event.y, 0.5, 4 * scale, 30 * scale, 0.7, 2 * scale, [210, 255, 170]);
        break;
      }
      case 'bloom': {
        this.addRing(event.x, event.y, 0.7, 6 * scale, 70 * scale, 0.8, 2.5 * scale, [170, 200, 90]);
        a.playTone({ freq: 260, endFreq: 180, duration: 0.3, gain: 0.05 });
        break;
      }
      case 'bloomKill': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.5, 4 * scale, 50 * scale, 0.9, 2 * scale, [200, 230, 110]);
        this.burstInto(event.x, event.y, 6, [200, 230, 110]);
        a.playTone({ freq: 420, endFreq: 300, duration: 0.15, gain: 0.05, type: 'square' });
        break;
      }
      case 'dash': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.3, 4 * scale, 30 * scale, 0.7, 1.5 * scale, [255, 210, 180]);
        a.playTone({ freq: 520, endFreq: 880, duration: 0.08, gain: 0.04 });
        break;
      }
      case 'symbiote': {
        this.addRing(event.x, event.y, 0.5, 3 * scale, 26 * scale, 0.8, 1.5 * scale, [150, 240, 255]);
        a.playTone({ freq: 880, endFreq: 1100, duration: 0.12, gain: 0.04 });
        break;
      }
      case 'hatch': {
        this.addRing(event.x, event.y, 0.6, 6 * scale, 60 * scale, 0.9, 2.5 * scale, [210, 255, 170]);
        a.playTone({ freq: 600, endFreq: 900, duration: 0.2, gain: 0.05 });
        break;
      }
      case 'resist': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.4, 6 * scale, 40 * scale, 0.7, 2 * scale, [200, 255, 220]);
        a.playTone({ freq: 700, endFreq: 760, duration: 0.12, gain: 0.05 });
        break;
      }
      case 'cured': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.6, 8 * scale, 60 * scale, 0.8, 2.5 * scale, [210, 255, 230]);
        a.playTone({ freq: 600, endFreq: 900, duration: 0.25, gain: 0.06 });
        break;
      }
      case 'purified': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.6, 8 * scale, 60 * scale, 0.8, 2.5 * scale, [255, 250, 220]);
        a.playTone({ freq: 660, endFreq: 990, duration: 0.25, gain: 0.05 });
        break;
      }
      case 'eroded': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, 0.7, 40 * scale, 8 * scale, 0.6, 2 * scale, [120, 140, 90]);
        a.playTone({ freq: 300, endFreq: 200, duration: 0.3, gain: 0.05 });
        break;
      }
      case 'freeze': {
        if (!this.visible(event.x, event.y, 200)) break;
        this.addRing(event.x, event.y, this.sim.config.freezeTime, 30 * scale, 26 * scale, 0.6, 2 * scale, [190, 220, 255]);
        a.playTone({ freq: 900, endFreq: 600, duration: 0.3, gain: 0.04 });
        break;
      }
      case 'engage': {
        this.addRing(event.x, event.y, 0.6, 30 * scale, 120 * scale, 0.5, 2 * scale, [220, 240, 255]);
        a.playTone({ freq: 330, endFreq: 440, duration: 0.25, gain: 0.08 });
        break;
      }
      case 'disengage': {
        a.playTone({ freq: 440, endFreq: 330, duration: 0.2, gain: 0.06 });
        break;
      }
      case 'reattach': {
        this.addRing(event.x, event.y, 0.5, 6 * scale, 40 * scale, 0.7, 2 * scale, [170, 255, 235]);
        if (this.visible(event.x, event.y)) a.playTone({ freq: 520, endFreq: 780, duration: 0.15, gain: 0.1 });
        break;
      }
      case 'gather': {
        // A soft call: a ring drawn in toward the main cell.
        this.addRing(event.x, event.y, 0.6, 220 * scale, 20 * scale, 0.35, 2 * scale, [190, 255, 240]);
        a.playTone({ freq: 660, endFreq: 440, duration: 0.22, gain: 0.06 });
        break;
      }
      case 'ready': {
        a.playTone({ freq: 880, duration: 0.14, gain: 0.08 });
        a.playTone({ freq: 1320, duration: 0.18, gain: 0.06, delay: 0.1 });
        break;
      }
      case 'fuseStart': {
        const m = this.sim.main;
        this.addRing(m.x, m.y, this.sim.config.fuseDuration, 320 * scale, 10 * scale, 0.5, 3 * scale, [190, 255, 240]);
        const p = fuseFx(this.sim.duplicateCount).power;
        a.playTone({ freq: 150 - 60 * p, endFreq: 420, duration: this.sim.config.fuseDuration, gain: 0.12 + 0.12 * p });
        break;
      }
      case 'teleport': {
        // Mirror swap: you jump to your mirror image.
        const hs = this.handling.state;
        hs.x = event.x;
        hs.y = event.y;
        this.addRing(event.fromX, event.fromY, 0.7, 10 * scale, 160 * scale, 0.8, 3 * scale, [200, 230, 255]);
        this.addRing(event.x, event.y, 0.7, 160 * scale, 10 * scale, 0.8, 3 * scale, [200, 230, 255]);
        a.playTone({ freq: 880, endFreq: 440, duration: 0.25, gain: 0.06, type: 'triangle' });
        break;
      }
      case 'ability': {
        const col: Record<string, [number, number, number]> = { spear: [255, 200, 170], bastion: [190, 220, 255], garden: [190, 255, 200], leviathan: [230, 240, 255], mirror: [200, 230, 255], pandemic: [170, 230, 110], blight: [220, 120, 150] };
        this.addRing(event.x, event.y, 0.8, 20 * scale, 260 * scale, 0.8, 4 * scale, col[event.final] ?? [255, 255, 255]);
        a.playTone({ freq: 330, endFreq: 660, duration: 0.3, gain: 0.07, type: 'triangle' });
        break;
      }
      case 'spit': {
        a.playTone({ freq: 260, endFreq: 150, duration: 0.14, gain: 0.03, type: 'sine' });
        break;
      }
      case 'steal': {
        a.playTone({ freq: 520, endFreq: 260, duration: 0.14, gain: 0.035, type: 'triangle' });
        this.addRing(event.x, event.y, 0.3, 5 * scale, 40 * scale, 0.45, 2 * scale, [235, 190, 110]);
        break;
      }
      case 'rescue': {
        a.playTone({ freq: 330, endFreq: 640, duration: 0.12, gain: 0.035, type: 'sine' });
        this.addRing(event.x, event.y, 0.35, 5 * scale, 45 * scale, 0.5, 2 * scale, [190, 235, 200]);
        break;
      }
      case 'hyperLevel': {
        // A hyper-mutation levelled up: a rising tone, a gold ring round the duplicate, and its place in the tree lights.
        a.playTone({ freq: 440 + 110 * event.level, endFreq: 660 + 150 * event.level, duration: 0.25, gain: 0.04, type: 'sine' });
        this.addRing(event.x, event.y, 0.6, 8 * scale, 70 * scale, 0.6, 3 * scale, [255, 220, 120]);
        if (event.pair) this.dnaTree.light('hyper:' + event.pair, 4);
        break;
      }
      case 'mimicSpring': {
        a.playTone({ freq: 190, endFreq: 420, duration: 0.12, gain: 0.04, type: 'triangle' });
        this.addRing(event.x, event.y, 0.3, 6 * scale, 50 * scale, 0.5, 2.5 * scale, [255, 200, 120]);
        break;
      }
      case 'globHit': {
        this.addRing(event.x, event.y, 0.3, 4 * scale, 30 * scale, 0.4, 2 * scale, [190, 235, 120]);
        break;
      }
      case 'hyper': {
        if (event.ability === 'quills' && event.tx !== undefined && event.ty !== undefined) {
          // A quill flies out to what it hit; no ring round the shooter, only a small puff where it lands.
          this.quills.push({ x: event.x, y: event.y, tx: event.tx, ty: event.ty ?? event.y, r: event.r ?? 8 * scale, age: 0 });
          a.playTone({ freq: 1400, endFreq: 700, duration: 0.07, gain: 0.025, type: 'triangle' });
          break;
        }
        this.addRing(event.x, event.y, 0.5, 6 * scale, 70 * scale, 0.6, 2 * scale, [255, 235, 190]);
        break;
      }
      case 'fuse': {
        // ORIGIN 0.6 (owner): the payoff grows with the number of duplicates fused.
        const fx = fuseFx(event.count - 1);
        // The music resolves into one chord as the group becomes one cell (0.8).
        this.audio.musicResolve(event.count - 1);
        this.flash = Math.max(this.flash, fx.flash);
        this.kick += fx.kick * (event.final ? 0.6 : 1);
        this.shake = Math.max(this.shake, fx.shake);
        this.splash(event.x, event.y, fx.drops, 200 + 300 * fx.power, 2.6 + 1.6 * fx.power, this.cells.design('player').skin);
        this.glows.push({ x: event.x, y: event.y, age: 0, duration: fx.glowTime, radius: fx.glow * scale });
        this.bursts.push({ x: event.x, y: event.y, age: 0, duration: 1.4 + 0.8 * fx.power, power: 0.45 + 0.55 * fx.power, spin: Math.random() * Math.PI * 2 });
        this.kick += 0.05 + 0.05 * fx.power;
        this.shake = Math.max(this.shake, 0.55 + 0.45 * fx.power);
        if (!event.final) this.queueDnaCard();
        for (let i = 0; i < fx.waves; i++) {
          const k = (i + 1) / fx.waves;
          this.addRing(event.x, event.y, 0.9 + 0.6 * k, 20 * scale, fx.reach * k * scale, 0.9 - 0.3 * k, (2 + 3 * fx.power) * scale, i % 2 ? [255, 235, 170] : [220, 255, 245], i * fx.waveGap);
        }
        for (const [i, f] of fx.notes.entries()) a.playTone({ freq: f, duration: event.final ? 2.2 : fx.noteLength, gain: fx.gain, delay: i * (0.04 + 0.03 * fx.power) });
        if (fx.power > 0.5) a.playTone({ freq: 65, endFreq: 45, duration: 1 + fx.power, gain: 0.15 * fx.power }); // a deep thump for a big fusion
        if (event.hybrids.length > 0) {
          // A bond in the DNA tree (entry 115): a golden ring and a higher chord after the fuse; the final hybrid more so.
          const big = event.finalHybrid ? 1.8 : 1;
          this.addRing(event.x, event.y, 2 * big, 30 * scale, 520 * big * scale, 0.9, 5 * big * scale, [255, 215, 120]);
          if (event.finalHybrid) this.addRing(event.x, event.y, 3, 40 * scale, 1100 * scale, 0.7, 4 * scale, [255, 240, 200], 0.3);
          const chord = event.finalHybrid ? [523, 659, 784, 988, 1175, 1568] : [784, 988, 1175, 1568];
          for (const [i, f] of chord.entries()) a.playTone({ freq: f, duration: 1.4 * big, gain: 0.07, delay: 0.45 + i * 0.09 });
        }
        break;
      }
    }
  }

  /** The opening's moments: sounds and paint as you see further, the new duplicate, the blue arriving, the map opening. */
  private updateOpening(dt: number, events: SimEvent[], scale: number): void {
    const o = this.opening;
    if (!o) return;
    o.update(dt, events, { x: this.camX, y: this.camY, halfW: this.width / 2 / this.view, halfH: this.height / 2 / this.view });
    const m = this.sim.main;
    for (const cue of o.cues) {
      if (cue === 'step') {
        // You see a little further: a soft rising pair of notes.
        this.audio.playTone({ freq: 330, endFreq: 392, duration: 0.6, gain: 0.04 });
        this.audio.playTone({ freq: 494, duration: 0.8, gain: 0.03, delay: 0.15 });
      } else if (cue === 'pop') {
        // The new duplicate pops out of you: a swell, a ring and a bright plop.
        this.kick += 0.05;
        this.addRing(m.x, m.y, 0.9, m.radius * 0.8, m.radius * 5, 0.8, 2.5 * scale, [220, 255, 245]);
        this.splash(m.x, m.y, 10, 160, 2.4, this.cellDesign(m).skin);
        this.audio.playTone({ freq: 392, endFreq: 784, duration: 0.25, gain: 0.09, type: 'triangle' });
        this.audio.playTone({ freq: 988, duration: 0.4, gain: 0.05, delay: 0.12 });
      } else if (cue === 'blue') {
        // The carrier is done: your cells take on their colour.
        this.flash = 0.45;
        this.splash(m.x, m.y, 22, 280, 3, this.cells.design('player').skin);
        this.addRing(m.x, m.y, 1.4, 20 * scale, 300 * scale, 0.6, 3 * scale, [170, 210, 255]);
        for (const [i, f] of [392, 494, 587].entries()) this.audio.playTone({ freq: f, duration: 1.8, gain: 0.06, delay: i * 0.08 });
      } else if (cue === 'open') {
        // The fog clears and the map opens.
        for (const [i, f] of [523, 659, 784, 1047].entries()) this.audio.playTone({ freq: f, duration: 2.6, gain: 0.05, delay: 0.3 + i * 0.1 });
      } else if (cue === 'pulse') {
        // The hold invitation: a soft heartbeat as the cells pulse together.
        this.audio.playTone({ freq: 196, endFreq: 262, duration: 0.35, gain: 0.05, type: 'triangle' });
      }
    }
    o.cues = [];
    if (!o.running && o.white <= 0 && o.fog <= 0) this.opening = null;
  }

  /**
   * Fog of war: dark everywhere except round your cells (your sight grows with each step). Kept
   * in screen space (the camera does not move during the opening) at a quarter size, stretched over
   * the screen.
   */
  /** Fog of war: dark everywhere but round your cells (the opening, and the shadow boss's dark level). */
  /**
   * The Umbra's fog (owner: polished): banks of violet-grey mist at three depths, fixed to the world so they
   * slide past as you move, drifting and breathing, stretched into wisps; drawn into the fog canvas (scale q).
   */
  private paintMist(fc: CanvasRenderingContext2D, fw: number, fh: number, q: number): void {
    const t = this.time;
    const v = this.view * q;
    const sc = this.uiScale * q;
    for (let layer = 0; layer < 3; layer++) {
      const drift = 0.45 + 0.3 * layer;
      const cell = (300 + 160 * layer) * sc;
      const ox = -this.camX * v * drift + t * (6 + 5 * layer) * sc;
      const oy = -this.camY * v * drift + t * (layer % 2 ? -3 : 2) * sc;
      const x0 = Math.floor(-ox / cell) - 1;
      const y0 = Math.floor(-oy / cell) - 1;
      for (let gx = x0; gx <= x0 + Math.ceil(fw / cell) + 2; gx++) {
        for (let gy = y0; gy <= y0 + Math.ceil(fh / cell) + 2; gy++) {
          const h = hash01(gx * 92821 + gy * 68917 + layer * 31);
          if (h < 0.3) continue;
          const x = ox + (gx + hash01(gx * 13 + gy * 7 + layer)) * cell;
          const y = oy + (gy + hash01(gx * 5 + gy * 17 + layer)) * cell;
          const r = cell * (0.6 + 0.7 * h) * (1 + 0.1 * Math.sin(t * 0.3 + h * 20));
          const a = (0.05 + 0.035 * layer) * (0.5 + 0.5 * Math.sin(t * 0.2 + h * 40));
          fc.save();
          fc.translate(x, y);
          fc.rotate(h * 0.8 - 0.4 + 0.05 * Math.sin(t * 0.1 + h * 9));
          fc.scale(1.9, 0.75);
          const g = fc.createRadialGradient(0, 0, 0, 0, 0, r);
          g.addColorStop(0, `rgba(${70 + 20 * layer}, ${58 + 14 * layer}, ${100 + 20 * layer}, ${a})`);
          g.addColorStop(0.6, `rgba(50, 40, 80, ${a * 0.45})`);
          g.addColorStop(1, 'rgba(40, 30, 70, 0)');
          fc.fillStyle = g;
          fc.fillRect(-r, -r, r * 2, r * 2);
          fc.restore();
        }
      }
    }
  }

  private drawFog(ctx: CanvasRenderingContext2D, w: number, h: number, o: { fog: number; sight: number }, dupSight = OPENING.dupSight, mist = false): void {
    const q = 0.25;
    const fw = Math.max(1, Math.round(w * q));
    const fh = Math.max(1, Math.round(h * q));
    const fog = (this.fogCanvas ??= document.createElement('canvas'));
    if (fog.width !== fw || fog.height !== fh) {
      fog.width = fw;
      fog.height = fh;
    }
    const fc = fog.getContext('2d');
    if (!fc) return;
    const sight = o.sight * Math.min(w, h) * 0.5 * q;
    const hole = (c: CanvasRenderingContext2D, x: number, y: number, r: number, a: number): void => {
      const g = c.createRadialGradient(x, y, r * 0.35, x, y, r);
      g.addColorStop(0, `rgba(0,0,0,${a})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(x - r, y - r, r * 2, r * 2);
    };
    const lights: { x: number; y: number; r: number }[] = [];
    for (const cell of this.sim.cells) {
      if (cell.state === 'dying') continue;
      const x = (w / 2 + (cell.x - this.camX) * this.view) * q;
      const y = (h / 2 + (cell.y - this.camY) * this.view) * q;
      lights.push({ x, y, r: cell.isMain ? sight : sight * dupSight });
    }
    fc.globalCompositeOperation = 'source-over';
    fc.clearRect(0, 0, fw, fh);
    fc.fillStyle = mist ? 'rgb(3, 2, 9)' : 'rgb(4, 7, 16)';
    fc.fillRect(0, 0, fw, fh);
    if (mist) this.paintMist(fc, fw, fh, q);
    fc.globalCompositeOperation = 'destination-out';
    for (const l of lights) hole(fc, l.x, l.y, l.r, 1);
    fc.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = Math.min(1, o.fog * 0.96);
    ctx.drawImage(fog, 0, 0, w, h);
    ctx.restore();
  }

  private addRing(x: number, y: number, duration: number, from: number, to: number, alpha: number, width: number, rgb: Rgb, delay = 0): void {
    this.rings.push({ x, y, age: -delay, duration, from, to, alpha, width, rgb });
  }

  /**
   * Kill feedback: the dead enemy bursts into motes that fly to the nearest of your cells (up to four
   * near it) and are soaked up there.
   */
  private burstInto(x: number, y: number, count: number, rgb: Rgb): void {
    const sc = this.sim.scale;
    const mine = this.sim.cells.filter((c) => c.state !== 'dying');
    if (mine.length === 0) return;
    mine.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    const near = mine.filter((c, i) => i === 0 || Math.hypot(c.x - x, c.y - y) < 260 * sc).slice(0, 4);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (140 + Math.random() * 260) * sc;
      this.motes.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, size: (2 + Math.random() * 2.5) * sc, target: near[i % near.length] as Cell, rgb, seed: Math.floor(Math.random() * 1e6) });
    }
  }

  private updateMotes(dt: number): void {
    if (this.motes.length === 0) return;
    const sc = this.sim.scale;
    const keep: typeof this.motes = [];
    for (const m of this.motes) {
      // A cell that died (or fused) hands its motes to the main cell.
      if (m.target.state === 'dying' || !this.sim.cells.includes(m.target)) m.target = this.sim.main;
      const t = m.target;
      if (stepMote(m, t.x, t.y, t.radius * 0.8, dt, sc)) {
        // Soaked up: a small swell of colour at the cell and, now and then, a soft drink sound.
        this.addRing(t.x, t.y, 0.3, t.radius * 0.9, t.radius * 1.5, 0.5, 1.5 * sc, m.rgb);
        if (this.time - this.lastSoakSound > 0.05) {
          this.lastSoakSound = this.time;
          this.audio.playTone({ freq: 700 + Math.random() * 500, endFreq: 1300, duration: 0.05, gain: 0.025 });
        }
        continue;
      }
      keep.push(m);
    }
    this.motes = keep;
  }

  private drawMotes(ctx: CanvasRenderingContext2D): void {
    for (const m of this.motes) {
      if (this.painted) paintedDrop(ctx, m.x, m.y, m.vx, m.vy, m.size, m.rgb, m.seed, this.time);
      else {
        ctx.fillStyle = `rgba(${m.rgb.join(',')}, 0.9)`;
        ctx.beginPath();
        ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /**
   * The reorganize burst, in screen space (owner 2026-12-08: "make it look bigger and more impactful"): a hot
   * white core, light rays turning slowly outward, and a bright shockwave that runs past the screen's edge,
   * all added as light. Numbers are proposals.
   */
  private drawBursts(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    if (this.bursts.length === 0) return;
    const v = this.view;
    const diag = Math.hypot(width, height);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.bursts) {
      const t = b.age / b.duration;
      const x = width / 2 + (b.x - this.camX) * v;
      const y = height / 2 + (b.y - this.camY) * v;
      const p = b.power;
      // The core: a white flare that swells and fades in the first third.
      const ct = Math.min(1, t * 3);
      const cr = (60 + 160 * p) * this.uiScale * (0.5 + ct);
      const core = ctx.createRadialGradient(x, y, 0, x, y, cr);
      core.addColorStop(0, `rgba(255, 255, 250, ${(0.9 * (1 - ct)).toFixed(3)})`);
      core.addColorStop(0.35, `rgba(200, 255, 240, ${(0.45 * (1 - ct)).toFixed(3)})`);
      core.addColorStop(1, 'rgba(120, 220, 210, 0)');
      ctx.fillStyle = core;
      ctx.fillRect(x - cr, y - cr, cr * 2, cr * 2);
      // Rays: thin wedges reaching out, turning slowly.
      const rays = Math.round(14 + 14 * p);
      const reach = diag * (0.35 + 0.75 * Math.min(1, t * 1.6));
      const ra = 0.32 * p * (1 - t) * (1 - t);
      if (ra > 0.003) {
        const g = ctx.createRadialGradient(x, y, 0, x, y, reach);
        g.addColorStop(0, `rgba(235, 255, 248, ${ra.toFixed(3)})`);
        g.addColorStop(0.5, `rgba(200, 250, 235, ${(ra * 0.4).toFixed(3)})`);
        g.addColorStop(1, 'rgba(200, 250, 235, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        for (let i = 0; i < rays; i++) {
          const a = b.spin + (i / rays) * Math.PI * 2 + t * 0.5;
          const w = (0.025 + 0.03 * Math.abs(Math.sin(i * 7.31))) * (1 - 0.5 * t);
          const len = reach * (0.55 + 0.45 * Math.abs(Math.sin(i * 3.7 + 1)));
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a - w) * len, y + Math.sin(a - w) * len);
          ctx.lineTo(x + Math.cos(a + w) * len, y + Math.sin(a + w) * len);
          ctx.closePath();
        }
        ctx.fill();
      }
      // The shockwave: a bright band racing out past the edge of the screen, eased.
      for (const [lag, k] of [[0, 1], [0.12, 0.5]] as const) {
        const st = Math.max(0, Math.min(1, (t - lag) / 0.75));
        if (st <= 0 || st >= 1) continue;
        const e = 1 - (1 - st) ** 3;
        const r = 20 + e * diag * (0.7 + 0.4 * p);
        const band = (30 + 70 * p) * this.uiScale * (1 - 0.4 * e);
        const al = k * (0.5 + 0.3 * p) * (1 - st) ** 1.5;
        const ring = ctx.createRadialGradient(x, y, Math.max(0, r - band), x, y, r + band * 0.35);
        ring.addColorStop(0, 'rgba(180, 255, 235, 0)');
        ring.addColorStop(0.7, `rgba(220, 255, 245, ${al.toFixed(3)})`);
        ring.addColorStop(0.85, `rgba(255, 245, 210, ${(al * 0.8).toFixed(3)})`);
        ring.addColorStop(1, 'rgba(255, 240, 200, 0)');
        ctx.fillStyle = ring;
        ctx.beginPath();
        ctx.arc(x, y, r + band * 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  private stepStains(dt: number): void {
    for (const s of this.stains) s.age += dt;
    this.stains = this.stains.filter((s) => s.age < s.life);
    for (const tr of this.inkTrails.values()) {
      for (const p of tr.pts) p.age += dt;
      while (tr.pts.length > 0 && tr.pts[0]!.age >= tr.pts[0]!.life) tr.pts.shift();
    }
    if (currentLook() !== 'cyanotype') {
      this.dripFrom.clear();
      this.inkTrails.clear();
      return;
    }
    for (const tr of this.inkTrails.values()) {
      tr.live = false;
      tr.since += dt;
    }
    // The ink line: a new point each time the body has moved a little; its width wanders, and now and
    // then the ink pools (wider, darker) before running thin again.
    const leak = (key: number, x: number, y: number, r: number, c: Rgb): void => {
      let tr = this.inkTrails.get(key);
      if (!tr) {
        tr = { c, live: true, dist: 0, since: 0, pts: [] };
        this.inkTrails.set(key, tr);
      }
      tr.live = true;
      tr.c = c;
      const last = tr.pts[tr.pts.length - 1];
      if (last && Math.hypot(x - last.x, y - last.y) < r * 0.5) {
        // Standing still, it keeps bleeding into the spot it is on.
        last.w = Math.min(r * 0.9, last.w + r * 0.002);
        last.age = Math.min(last.age, 0.3);
        return;
      }
      // Fast, the ink is drawn out thin; slow, it spreads and pools. Its width and a slight sideways
      // wander follow the distance travelled, so the line is uneven like real ink, never ruled.
      const moved = last ? Math.hypot(x - last.x, y - last.y) : 0;
      const speed = moved / Math.max(1e-3, tr.since);
      tr.since = 0;
      tr.dist += moved;
      const u = tr.dist / Math.max(1, r) + key * 3.1;
      const thin = Math.min(1.4, Math.max(0.65, (160 * this.sim.scale) / Math.max(1, speed)));
      const wander = 0.5 + 0.5 * Math.sin(u * 0.9) * Math.sin(u * 0.31 + 1.3);
      const pool = Math.pow(Math.max(0, Math.sin(u * 0.13)), 10) * Math.min(1, thin);
      const side = r * 0.12 * Math.sin(u * 0.55) * Math.sin(u * 0.17 + 2);
      const lx = last ? -(y - last.y) / Math.max(1e-6, moved) : 0;
      const ly = last ? (x - last.x) / Math.max(1e-6, moved) : 0;
      tr.pts.push({ x: x + lx * side, y: y + ly * side, r, w: r * ((0.34 + 0.24 * wander) * thin + 0.5 * pool), age: 0, life: 1.3 + 0.5 * pool, pool }); // disperses quickly (owner 2026-12-08; was 6-9 s of drying)
      // Only age takes ink away (owner 2026-12-08: it was cut off from behind at speed); this cap is a safety net.
      if (tr.pts.length > 600) tr.pts.shift();
    };
    for (const c of this.sim.cells) if (c.state !== 'dying') leak(c.id, c.x, c.y, c.radius, this.cellDesign(c).skin);
    for (const e of this.sim.enemies) {
      if (e.dying || e.kind === 'boss') continue;
      const d = e.kind === 'carrier' ? this.carrierDesign(e) : e.kind === 'toxic' ? this.cells.toxic(null, e.id) : this.cells.individual(e.kind === 'prey' ? 'prey' : 'hunter', e.id);
      leak(-1 - e.id, e.x, e.y, e.radius, d.skin);
    }
    for (const [k, tr] of this.inkTrails) if (!tr.live && tr.pts.length === 0) this.inkTrails.delete(k);
  }

  /** The first reorganize that writes DNA (owner 2026-12-08): a card explaining it, once per save. */
  private queueDnaCard(): void {
    if (this.isShowcase || this.inOpening || this.sim.introFuse) return;
    this.found ??= loadDiscovered();
    if (this.found.has(DNA_FIND)) return;
    this.found.add(DNA_FIND);
    saveDiscovered(this.found);
    if (this.findQueue.length === 0) this.findWait = FIND_DELAY + 1;
    this.findQueue.unshift(DNA_FIND);
  }

  private drawFuseGlows(pen: Pen): void {
    for (const g of this.glows) {
      const t = g.age / g.duration;
      const r = g.radius * (0.6 + 0.4 * t);
      pen.soft(g.x, g.y, r, [200, 255, 235], 0.28 * (1 - t));
      pen.soft(g.x, g.y, r * 0.6, [235, 255, 248], 0.35 * (1 - t));
    }
  }

  /** Drops of paint flung out from a point (painted look only); speeds and sizes in screen units. */
  private splash(x: number, y: number, count: number, speed: number, size: number, c: Rgb): void {
    if (!this.painted) return;
    const s = this.uiScale;
    for (let i = 0; i < count; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = speed * s * (0.4 + Math.random() * 0.8);
      this.specks.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, age: 0, duration: 0.5 + Math.random() * 0.4, size: size * s * (0.6 + Math.random() * 0.7), rgb: c, seed: Math.floor(Math.random() * 1e6) });
    }
  }

  /** Start ORIGIN again where you are (the opening only plays the first time). */
  restart(): void {
    this.microscope = null;
    this.findCard.close();
    this.findQueue = [];
    this.spotlight = null;
    const s = this.handling.state;
    this.handling.reset(s.x, s.y);
    this.pilot.reset();
    this.sim.reset(s.x, s.y);
    // Always the game as it is right after the intro, also when restarted in the middle of it (the intro
    // keeps the world calm: nothing spawned; owner 2026-12-04).
    this.sim.calm = false;
    this.resize(this.width, this.height);
    this.camX = s.x;
    this.camY = s.y;
    this.rings = [];
    this.specks = [];
    this.motes = [];
    this.glows = [];
    this.bursts = [];
    this.stains = [];
    this.dripFrom.clear();
    this.inkTrails.clear();
    this.flash = 0;
    this.hurtFlash = 0;
    this.ending = null;
    this.prize = null;
    this.leaveRun = false;
    this.zoom = this.sim.config.cameraCloser;
    this.shake = 0;
    this.kick = 0;
    this.speedZoom = 1;
    this.opening = null;
    this.motion.reset();
  }

  get inOpening(): boolean {
    return this.opening?.running ?? false;
  }

  skipOpening(): void {
    this.microscope = null;
    if (this.inOpening) this.opening?.skip();
  }

  /** Pop! Out of the black, your white cell (entry 108). */
  private pop(): void {
    const m = this.sim.main;
    const scale = this.uiScale;
    m.pulse = 1.5;
    this.addRing(m.x, m.y, 0.5, m.radius, m.radius * 4, 0.9, 2.5 * scale, [255, 255, 255]);
    this.audio.playTone({ freq: 520, endFreq: 1400, duration: 0.09, gain: 0.12, type: 'sine' });
    this.audio.playTone({ freq: 180, endFreq: 70, duration: 0.25, gain: 0.1, type: 'sine' });
  }

  get look(): string {
    return this.usesGpu ? 'liquid' : this.painted ? 'painted' : 'old';
  }

  /** Liquid (GPU) -> painted -> old -> liquid. */
  nextLook(): void {
    if (this.usesGpu) this.liquid = false;
    else if (this.painted) this.painted = false;
    else {
      this.painted = true;
      this.liquid = true;
      this.motion.reset();
    }
  }

  // --- Drawing ---------------------------------------------------------------------------

  /** Glow: a warm halo under the cell (it lures prey). */
  private drawGlow(pen: Pen, cell: Cell): void {
    pen.soft(cell.x, cell.y, cell.radius * (3.2 + 0.3 * Math.sin(this.time * 3 + cell.id)), [255, 230, 140], 0.36);
  }

  /** Hybrid Bloom: infected spores, spiky and throbbing, with a faint lure halo. */
  private drawBlooms(pen: Pen, scale: number): void {
    const c = this.sim.config;
    for (const b of this.sim.blooms) {
      const fade = Math.max(0, Math.min(1, (c.bloomLife - b.t) / 2));
      const r = 6 * scale * (1 + 0.2 * Math.sin(this.time * 7 + b.x));
      pen.circle(b.x, b.y, c.bloomLure * this.sim.scale * (0.6 + 0.4 * ((this.time * 0.7) % 1)), 2 * scale, [180, 210, 90], 0.18 * fade);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + this.time;
        const ux = Math.cos(a) * r;
        const uy = Math.sin(a) * r;
        pen.line(b.x + ux, b.y + uy, b.x + ux * 1.9, b.y + uy * 1.9, 1.5 * scale, [120, 140, 40], 0.95 * fade);
      }
      pen.disc(b.x, b.y, r, [165, 190, 70], 0.95 * fade);
    }
  }

  /** Hybrid Purifier: soft threads between linked duplicates (each to its nearest linked neighbour). */
  private drawPurifierLinks(pen: Pen, scale: number): void {
    const list = [...this.sim.tethered];
    for (const a of list) {
      let best = null;
      let bestD = Infinity;
      for (const b of list) {
        if (b === a) continue;
        const d = (b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
      if (best) curve(pen, a.x, a.y, (a.x + best.x) / 2 + Math.sin(this.time * 2 + a.id) * 5 * scale, (a.y + best.y) / 2 + Math.cos(this.time * 2 + a.id) * 5 * scale, best.x, best.y, Math.max(1, 1.3 * scale), [220, 255, 240], 0.4);
    }
  }

  /** Hybrid Symbiote: a tiny bright cell with a bright solid rim and feelers into its host. */
  private drawSymbiote(pen: Pen, cell: Cell, scale: number): void {
    const r = cell.radius;
    const w = Math.max(1, 1.5 * scale);
    const c: Rgb = [160, 245, 255];
    pen.circle(cell.x, cell.y, r * 1.25, w, c, 0.95);
    const h = cell.host;
    if (!h || h.state === 'dying') return;
    const a = Math.atan2(h.y - cell.y, h.x - cell.x);
    for (const k of [-0.4, 0.4]) pen.line(cell.x + Math.cos(a + k) * r, cell.y + Math.sin(a + k) * r, cell.x + Math.cos(a + k * 0.5) * r * 2.2, cell.y + Math.sin(a + k * 0.5) * r * 2.2, w, c, 0.95);
  }

  /** Spores waiting to hatch: small pale seeds that swell and throb faster as they get close. */
  private drawSpores(pen: Pen, scale: number): void {
    const hatch = this.sim.config.sporeHatch;
    for (const sp of this.sim.spores) {
      const k = Math.min(1, sp.t / hatch);
      const r = (3 + 4 * k) * scale * (1 + 0.15 * Math.sin(this.time * (4 + 10 * k)));
      pen.disc(sp.x, sp.y, r + 0.6 * scale, [90, 140, 60], 0.9);
      pen.disc(sp.x, sp.y, r - 0.6 * scale, [215, 255, 175], 0.95);
    }
  }

  /** Contagion (owner, entry 106): it oozes, leaving a trail of drops that linger. */
  private ooze(dt: number): void {
    const scale = this.uiScale;
    for (const c of this.sim.cells) {
      if (c.isMain || c.state === 'dying' || c.mutation?.kind !== 'contagion' || !this.visible(c.x, c.y, c.radius * 4)) continue;
      if (Math.random() > 9 * dt) continue;
      const a = Math.random() * Math.PI * 2;
      const r = c.radius * (0.85 + 0.2 * Math.random());
      this.specks.push({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r, vx: Math.cos(a) * 6 * scale, vy: Math.sin(a) * 6 * scale, age: 0, duration: 2.2 + Math.random(), size: c.radius * (0.18 + 0.14 * Math.random()), rgb: Math.random() < 0.5 ? [96, 112, 38] : [70, 84, 30] });
    }
  }

  /** A small body part for each named mutation, so the group shows its DNA (ORIGIN 0.5; looks are proposals). */
  /** What the final hybrids and hyper-mutations leave in the world (entry 116): plain marks, proposals. */
  private drawFinalFx(pen: Pen): void {
    const sim = this.sim;
    const s = this.uiScale;
    const m = sim.main;
    const t = this.time;
    const pulse = 0.5 + 0.5 * Math.sin(t * 4);
    if (sim.plant) {
      pen.circle(sim.plant.x, sim.plant.y, sim.config.gardenRange * sim.scale * 0.35, 2 * s, [190, 255, 200], 0.25 + 0.15 * pulse);
      pen.soft(sim.plant.x, sim.plant.y, 30 * s, [190, 255, 200], 0.35);
    }
    if (sim.mirrorPivot && sim.activeFinal === 'mirror') pen.circle(sim.mirrorPivot.x, sim.mirrorPivot.y, 10 * s, 1.5 * s, [200, 230, 255], 0.35);
    if (sim.bastionClosed) pen.circle(m.x, m.y, sim.bastionRadius() + m.radius * 0.3, 3 * s, [190, 220, 255], 0.5 + 0.2 * pulse);
    if (sim.lunge) pen.soft(sim.lunge.x, sim.lunge.y, 40 * s, [255, 200, 170], 0.4);
    if (sim.engulf > 0) pen.circle(m.x, m.y, m.radius * 1.7, 4 * s, [230, 240, 255], 0.6);
    for (const d of sim.decoys) pen.soft(d.x, d.y, 26 * s, [255, 240, 170], 0.5 * Math.min(1, d.t));
    // Support-pair abilities (gameplay update; looks are proposals).
    for (const w of sim.whirls) {
      // Siren: three turning arcs, by shape not colour.
      const fade = Math.min(1, w.t, sim.config.whirlTime - w.t + 0.2);
      const R = sim.config.whirlRange * sim.scale;
      for (let i = 0; i < 3; i++) {
        const a0 = t * 1.6 + (i * Math.PI * 2) / 3;
        for (let j = 0; j < 6; j++) {
          const r1 = R * (1 - j / 7);
          const r2 = R * (1 - (j + 1) / 7);
          const a1 = a0 + j * 0.35;
          const a2 = a0 + (j + 1) * 0.35;
          pen.line(w.x + Math.cos(a1) * r1, w.y + Math.sin(a1) * r1, w.x + Math.cos(a2) * r2, w.y + Math.sin(a2) * r2, 2 * s, [210, 235, 255], 0.35 * fade);
        }
      }
    }
    for (const n of sim.nets) pen.line(n.x1, n.y1, n.x2, n.y2, 1.5 * s, [235, 240, 220], 0.35 + 0.1 * pulse);
    for (const w of sim.wisps) {
      const k = (t * 0.8) % 1;
      pen.soft(w.x1 + (w.x2 - w.x1) * k, w.y1 + (w.y2 - w.y1) * k, 10 * s, [255, 245, 200], 0.6);
    }
    for (const x of sim.cells) if (x.mutation?.ability === 'lumen' && x.state !== 'dying') pen.soft(x.x, x.y, x.radius * 5, [255, 250, 215], 0.12 + 0.05 * pulse);
    for (const e of sim.enemies) {
      // A spitter wears a thin outer ring that swells as it readies a shot.
      // A mimic Glow has lit up: a double ring says it is an enemy, not food (and harmless while lit).
      if (e.mimic && !e.sprung && e.lit > 0 && !e.dying) {
        pen.circle(e.x, e.y, e.radius * 1.3, Math.max(1, e.radius * 0.06), [255, 240, 170], 0.6);
        pen.circle(e.x, e.y, e.radius * 1.5, Math.max(1, e.radius * 0.04), [255, 240, 170], 0.3);
      }
      if (e.thief && !e.dying) {
        // A thread runs from a thief to the duplicate it is dragging off.
        if (e.loot) {
          const flick = 0.5 + 0.3 * Math.sin(this.time * 12);
          pen.line(e.x, e.y, e.loot.x, e.loot.y, Math.max(1, e.radius * 0.1), [235, 190, 110], flick);
          pen.circle(e.loot.x, e.loot.y, e.loot.radius * 1.4, Math.max(1, e.loot.radius * 0.1), [235, 190, 110], flick);
        }
      }
    }
    for (const q of this.quills) {
      const dx = q.tx - q.x;
      const dy = q.ty - q.y;
      const len = Math.max(1e-6, Math.hypot(dx, dy));
      const ux = dx / len;
      const uy = dy / len;
      if (q.age < QUILL_FLIGHT) {
        // A pale needle with a fading streak behind it.
        const k = q.age / QUILL_FLIGHT;
        const hx = q.x + dx * k;
        const hy = q.y + dy * k;
        const needle = Math.min(len * 0.4, q.r * 1.3);
        pen.line(hx - ux * needle * 2.4, hy - uy * needle * 2.4, hx - ux * needle, hy - uy * needle, Math.max(1, q.r * 0.12), [255, 245, 220], 0.3);
        pen.spike(hx - ux * needle, hy - uy * needle, hx, hy, Math.max(2, q.r * 0.32), [255, 248, 228], 0.95);
      } else {
        // The hit: a short spray where it went in.
        const k = (q.age - QUILL_FLIGHT) / QUILL_HIT;
        for (let i = -1; i <= 1; i++) {
          const a = Math.atan2(-uy, -ux) + i * 0.6;
          const d0 = q.r * (0.4 + 1.0 * k);
          pen.line(q.tx + Math.cos(a) * d0, q.ty + Math.sin(a) * d0, q.tx + Math.cos(a) * (d0 + 5 * s), q.ty + Math.sin(a) * (d0 + q.r * 0.5), Math.max(1, q.r * 0.14), [255, 240, 210], 0.8 * (1 - k));
        }
      }
    }
    for (const b of sim.burrs) for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + b.t;
      pen.spike(b.x, b.y, b.x + Math.cos(a) * b.r, b.y + Math.sin(a) * b.r, 2 * s, [230, 230, 210], 0.7 * Math.min(1, b.t));
    }
    // Cocoon and Seedbed lure spores (owner 2026-12-07; look is a proposal): a glowing seed; the poison
    // one wears a dark ring, the converting one a pale halo, so they differ by shape as well as colour.
    for (const b of sim.baits) {
      const fade = Math.min(1, b.t);
      const r = 5 * s * (1 + 0.15 * Math.sin(t * 6 + b.x));
      pen.soft(b.x, b.y, r * 4, b.convert ? [200, 255, 210] : [255, 210, 160], 0.35 * fade);
      pen.disc(b.x, b.y, r, b.convert ? [215, 255, 200] : [240, 200, 150], 0.9 * fade);
      if (b.lure) pen.soft(b.x, b.y, r * 7, [255, 245, 190], 0.3 * fade); // Firefly: just a bright lure, no ring
      else if (b.convert) pen.circle(b.x, b.y, r * 2, 1.2 * s, [230, 255, 230], 0.5 * fade);
      else pen.circle(b.x, b.y, r * 1.3, 2 * s, [90, 40, 60], 0.8 * fade);
    }
    for (const e of sim.enemies) {
      if (e.dying) continue;
      if (e.plagued > 0) {
        // Infected (gameplay update): boils rising and bursting on its skin.
        pen.soft(e.x, e.y, e.radius * 1.3, [150, 220, 90], 0.3);
        for (let i = 0; i < 4; i++) {
          const k = (t * 0.8 + i / 4 + e.id * 0.37) % 1;
          const a = i * 2.4 + e.id;
          const r = e.radius * (0.5 + 0.35 * Math.sin(i * 1.7));
          pen.circle(e.x + Math.cos(a) * r, e.y + Math.sin(a) * r, e.radius * (0.1 + 0.22 * k), 1.5 * s, [200, 240, 150], 0.8 * (1 - k));
        }
      }
      // Enemy states (gameplay update): each has a shape or motion cue, never colour alone (looks are proposals).
      if (e.held > 0) {
        // Held: a ring and short strands that pin it.
        pen.circle(e.x, e.y, e.radius * 1.15, 2.5 * s, [240, 240, 220], 0.6);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.3;
          const w = Math.sin(t * 5 + i) * 0.15;
          pen.line(e.x + Math.cos(a) * e.radius * 1.15, e.y + Math.sin(a) * e.radius * 1.15, e.x + Math.cos(a + w) * e.radius * 1.7, e.y + Math.sin(a + w) * e.radius * 1.7, 1.5 * s, [240, 240, 220], 0.5);
        }
      }
      if (e.bleed > 0) {
        // Wounded: a trail of drops behind it.
        pen.soft(e.x, e.y, e.radius * 1.1, [200, 40, 50], 0.25);
        const sp = Math.hypot(e.vx, e.vy);
        const bx = sp > 1 ? -e.vx / sp : 0;
        const by = sp > 1 ? -e.vy / sp : 1;
        for (let i = 0; i < 4; i++) {
          const k = (t * 0.9 + i / 4) % 1;
          const d = e.radius * (0.9 + 1.6 * k);
          pen.disc(e.x + bx * d, e.y + by * d, Math.max(1.5 * s, e.radius * 0.12 * (1 - k)), [170, 30, 40], 0.7 * (1 - k));
        }
      }
      if (e.exposed > 0) {
        // Exposed: plates breaking off its rim.
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + e.id;
          const k = (t * 0.7 + i / 5) % 1;
          const r1 = e.radius * (1 + 0.6 * k);
          pen.spike(e.x + Math.cos(a - 0.25) * r1, e.y + Math.sin(a - 0.25) * r1, e.x + Math.cos(a + 0.25) * r1, e.y + Math.sin(a + 0.25) * r1, 3 * s, [235, 225, 205], 0.8 * (1 - k));
        }
      }
      if (e.gathered) {
        // Gathered: small chevrons pressing in on it.
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2 + t * 0.6;
          const r0 = e.radius * (1.55 + 0.1 * Math.sin(t * 3));
          const r1 = e.radius * 1.3;
          for (const side of [-0.18, 0.18]) pen.line(e.x + Math.cos(a + side) * r0, e.y + Math.sin(a + side) * r0, e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1, 1.5 * s, [225, 230, 240], 0.45);
        }
      }
      if (e.riders > 0) pen.circle(e.x, e.y, e.radius * 1.1, 1.5 * s, [220, 120, 150], 0.5);
    }
    for (const c of sim.cells) {
      if (c.isMain || c.state === 'dying') continue;
      if (c.walled > 0) pen.circle(c.x, c.y, c.radius * 2.6, 3 * s, [200, 220, 255], 0.5);
      if (c.towing && !c.towing.dying) pen.line(c.x, c.y, c.towing.x, c.towing.y, 1.5 * s, [230, 230, 200], 0.4);
    }
  }

  private drawParts(pen: Pen, cell: Cell, kind: string, heading: number, swell: number, scale: number): void {
    const r = cell.radius * swell;
    const x = cell.x;
    const y = cell.y;
    const t = this.time + cell.id * 0.37;
    // A short stroke pointing out from the cell, from `d0` to `d1` radii.
    const ray = (a: number, d0: number, d1: number, width: number, c: Rgb, alpha: number, a1 = a): void => pen.line(x + Math.cos(a) * r * d0, y + Math.sin(a) * r * d0, x + Math.cos(a1) * r * d1, y + Math.sin(a1) * r * d1, width, c, alpha);
    const dot = (a: number, d: number, size: number, c: Rgb, alpha: number): void => pen.disc(x + Math.cos(a) * r * d, y + Math.sin(a) * r * d, size, c, alpha);
    switch (kind) {
      case 'spikes':
        for (let i = 0; i < 9; i++) {
          const a = (i / 9) * Math.PI * 2 + t * 0.3;
          const ux = Math.cos(a) * r;
          const uy = Math.sin(a) * r;
          pen.spike(x + ux * 0.91, y + uy * 0.91, x + ux * 1.45, y + uy * 1.45, r * 0.3, [250, 240, 215], 0.95);
        }
        break;
      case 'flagella': {
        const back = heading + Math.PI;
        const bx = Math.cos(back);
        const by = Math.sin(back);
        const w = Math.max(1, r * 0.18);
        let px = 0;
        let py = 0;
        for (let i = 0; i <= 12; i++) {
          const d = r * (0.9 + i * 0.22);
          const wave = Math.sin(t * 14 - i * 0.9) * r * 0.25 * (i / 12);
          const qx = x + bx * d - by * wave;
          const qy = y + by * d + bx * wave;
          if (i > 0) pen.line(px, py, qx, qy, w, [230, 250, 255], 0.9);
          px = qx;
          py = qy;
        }
        break;
      }
      case 'spores':
        for (let i = 0; i < 4; i++) dot(t * 0.8 + (i / 4) * Math.PI * 2, 0.85, Math.max(1.2, r * 0.16), [215, 255, 175], 0.95);
        break;
      case 'magnet':
        for (let i = 0; i < 2; i++) {
          const k = (t * 0.9 + i * 0.5) % 1;
          pen.circle(x, y, r * (1.35 + 0.35 * k), Math.max(1, r * 0.12), [170, 200, 255], 0.8 * (1 - k));
        }
        break;
      case 'leech': {
        // Redone (owner, entry 108): a long worm-like body (FORM.leech), ringed with segments that ripple
        // back along it, blood drawn from the front to the back, and a round sucker at its tail.
        const ux = Math.cos(heading);
        const uy = Math.sin(heading);
        const half = r * 0.66;
        for (let i = 0; i < 6; i++) {
          const along = r * (1.05 - i * 0.42) + Math.sin(t * 5 - i * 1.1) * r * 0.06;
          const w = half * Math.sqrt(Math.max(0.05, 1 - (along / (r * 1.5)) ** 2)) * 0.9;
          const cx = x + ux * along;
          const cy = y + uy * along;
          pen.line(cx - uy * w, cy + ux * w, cx + uy * w, cy - ux * w, Math.max(1, r * 0.07), [40, 10, 20], 0.35);
        }
        for (let i = 0; i < 3; i++) {
          const k = (t * 0.7 + i / 3) % 1;
          const along = r * (1.0 - 2.1 * k);
          pen.disc(x + ux * along, y + uy * along, r * (0.16 - 0.05 * k), [175, 20, 40], 0.8 * Math.sin(Math.PI * k));
        }
        const bx = x - ux * r * 1.22;
        const by = y - uy * r * 1.22;
        pen.circle(bx, by, r * 0.3, Math.max(1, r * 0.09), [110, 15, 30], 0.75);
        break;
      }
      case 'camouflage':
        // Dappled like the water around it, its outline broken (entry 107).
        for (let i = 0; i < 5; i++) dot(i * 1.3 + cell.id + Math.sin(t * 0.4 + i) * 0.4, 0.35 + 0.12 * (i % 3), r * (0.22 + 0.06 * (i % 2)), [70, 110, 170], 0.45);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2 + t * 0.2;
          ray(a, 1.05, 1.05, Math.max(1, r * 0.08), [170, 210, 255], 0.25 + 0.2 * Math.sin(t * 3 + i), a + 0.22);
        }
        break;
      case 'shell': {
        const whole = cell.lifeCharge >= 1;
        if (!whole) {
          // Spent, it grows back round the cell, thin and faint until it is whole.
          pen.circle(x, y, r * 1.12, Math.max(1, r * 0.12), [235, 225, 200], 0.35, Math.max(0.05, cell.lifeCharge));
          break;
        }
        // A shaded shield (owner, entry 106): a thick pale shell, dark on the lower right, lit on the upper left.
        pen.circle(x, y, r * 1.14, Math.max(2, r * 0.3), [205, 195, 170], 0.55);
        const arc = (from: number, to: number, d: number, w: number, c: Rgb, alpha: number): void => {
          const n = 8;
          for (let i = 0; i < n; i++) {
            const a0 = from + ((to - from) * i) / n;
            const a1 = from + ((to - from) * (i + 1)) / n;
            pen.line(x + Math.cos(a0) * r * d, y + Math.sin(a0) * r * d, x + Math.cos(a1) * r * d, y + Math.sin(a1) * r * d, w, c, alpha);
          }
        };
        arc(-0.2, 1.9, 1.2, Math.max(1.5, r * 0.18), [95, 85, 70], 0.5);
        arc(Math.PI + 0.3, Math.PI * 1.75, 1.1, Math.max(1, r * 0.1), [255, 252, 240], 0.85);
        break;
      }
      case 'tendrils': {
        // The tentacles are the liquid itself reaching out (reachFor, entry 107); here only the latch threads.
        // Threads to every duplicate linked to it (they ignore temptation while linked).
        const reach = this.sim.config.tendrilLink * this.sim.scale;
        let n = 0;
        for (const o of this.sim.tethered) {
          if (n >= 8) break;
          if (o === cell || Math.abs(o.x - x) > reach || Math.hypot(o.x - x, o.y - y) > reach) continue;
          n++;
          // Polish (owner 2026-12-08): a soft, sagging thread that sways, fading with distance, not a straight wire.
          const dx = o.x - x;
          const dy = o.y - y;
          const len = Math.hypot(dx, dy) || 1;
          const sag = len * (0.18 + 0.06 * Math.sin(t * 1.3 + n)) * (n % 2 ? 1 : -1);
          const fade = 1 - Math.min(1, len / reach);
          curve(pen, x, y, (x + o.x) / 2 - (dy / len) * sag, (y + o.y) / 2 + (dx / len) * sag, o.x, o.y, Math.max(0.8, r * 0.07), [200, 255, 230], 0.12 + 0.28 * fade);
        }
        break;
      }
      case 'cleanser':
        // The body itself is a soft plus (entries 106–107).
        break;
      case 'antibody':
        // Small Y marks round its rim (owner 2026-12-08: its own look; proposal).
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + t * 0.25;
          ray(a, 0.6, 0.85, Math.max(1, r * 0.06), [165, 205, 255], 0.85);
          ray(a, 0.85, 1.0, Math.max(1, r * 0.05), [165, 205, 255], 0.85, a + 0.25);
          ray(a, 0.85, 1.0, Math.max(1, r * 0.05), [165, 205, 255], 0.85, a - 0.25);
        }
        break;
      case 'frenzy':
        for (let i = 0; i < 6; i++) ray((i / 6) * Math.PI * 2 + Math.sin(t * 30 + i) * 0.4, 1.05, 1.35, Math.max(1, r * 0.12), [255, 90, 60], 0.85);
        break;
      case 'plague':
        for (let i = 0; i < 7; i++) dot(i * 0.9 + cell.id, 0.55, Math.max(1, r * (0.3 + 0.12 * (i % 3)) * (1 + 0.2 * Math.sin(t * 5 + i)) * 0.35), [120, 10, 30], 0.85);
        break;
      case 'contagion':
        // Oozing (entry 106): drops swell on the rim and run off (the trail is in ooze()).
        for (let i = 0; i < 5; i++) {
          const k = (t * 0.5 + i * 0.37) % 1;
          dot(i * 1.9 + cell.id, 0.95 + 0.35 * k, r * (0.22 - 0.1 * k), [96, 112, 38], 0.85 * (1 - k * 0.6));
        }
        for (let i = 0; i < 4; i++) dot(i * 2.4 + cell.id, 0.45, r * (0.14 + 0.05 * i), [60, 45, 20], 0.7);
        break;
      case 'parasite': {
        // Tiny; hooks reaching into its host.
        const h = cell.host;
        const w = Math.max(1, r * 0.25);
        if (h && h.state !== 'dying') {
          const a = Math.atan2(h.y - y, h.x - x);
          for (const k of [-0.5, 0, 0.5]) ray(a + k, 1, 2.4, w, [190, 210, 80], 0.9, a + k * 0.6);
        } else for (let i = 0; i < 5; i++) ray((i / 5) * Math.PI * 2 + Math.sin(t * 8 + i), 1, 1.8, w, [190, 210, 80], 0.9);
        break;
      }
    }
  }

  /**
   * Zone looks (milestone 3, proposal until the GPU look in 0.7): dark zones are deeper and bluer,
   * toxic zones murky green, light zones pale and bright. A coarse grid of the zones on screen is
   * painted into two small canvases, stretched smoothly over the screen (multiply, then screen).
   */
  private drawZones(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (!this.sim.config.zonesOn) return;
    const gw = 40;
    const gh = Math.max(8, Math.round((gw * h) / Math.max(1, w)));
    if (!this.zoneShade || this.zoneShade.width !== gw || this.zoneShade.height !== gh) {
      this.zoneShade = document.createElement('canvas');
      this.zoneGlow = document.createElement('canvas');
      this.zoneShade.width = this.zoneGlow!.width = gw;
      this.zoneShade.height = this.zoneGlow!.height = gh;
      this.zoneTimer = 0;
    }
    const shade = this.zoneShade;
    const glow = this.zoneGlow!;
    // Zones are huge, so the picture only needs refreshing a few times a second... but the camera moves, so keep it smooth.
    this.zoneTimer -= 1;
    if (this.zoneTimer <= 0) {
      this.zoneTimer = 2;
      const sc = shade.getContext('2d')!;
      const gc = glow.getContext('2d')!;
      const a = sc.createImageData(gw, gh);
      const b = gc.createImageData(gw, gh);
      // One cell of margin each side so the stretched picture has no hard edge.
      for (let j = 0; j < gh; j++) {
        for (let i = 0; i < gw; i++) {
          const wx = this.camX + ((i + 0.5) / gw - 0.5) * (w / this.view) * 1.1;
          const wy = this.camY + ((j + 0.5) / gh - 0.5) * (h / this.view) * 1.1;
          const z = this.sim.zoneAt(wx, wy);
          if (!z) continue;
          const k = (j * gw + i) * 4;
          // Darken: dark -> deep blue, toxic -> murky green (multiply; white = no change).
          a.data[k] = Math.round(255 - z.dark * 140 - z.toxic * 120);
          a.data[k + 1] = Math.round(255 - z.dark * 125 - z.toxic * 55);
          a.data[k + 2] = Math.round(255 - z.dark * 70 - z.toxic * 170);
          a.data[k + 3] = 255;
          // Lighten: light -> pale glow (screen; black = no change); toxic gets a faint sickly sheen.
          b.data[k] = Math.round(z.light * 48 + z.toxic * 20);
          b.data[k + 1] = Math.round(z.light * 62 + z.toxic * 34);
          b.data[k + 2] = Math.round(z.light * 60);
          b.data[k + 3] = 255;
        }
      }
      sc.putImageData(a, 0, 0);
      gc.putImageData(b, 0, 0);
    }
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    const ox = -w * 0.05;
    const oy = -h * 0.05;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(shade, ox, oy, w * 1.1, h * 1.1);
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(glow, ox, oy, w * 1.1, h * 1.1);
    ctx.restore();
  }

  /** Streaks along currents: born where a stream runs, carried by it, faded in and out. */
  private updateStreaks(dt: number): void {
    const sim = this.sim;
    if ((!sim.config.currentsOn && !sim.forcedCurrent) || sim.calm || this.ending) {
      this.streaks.length = 0;
      return;
    }
    const halfW = (this.width / 2 / this.view) * 1.1;
    const halfH = (this.height / 2 / this.view) * 1.1;
    for (const p of this.streaks) {
      p.life += dt;
      const cur = sim.currentAt(p.x, p.y);
      p.vx = cur.vx;
      p.vy = cur.vy;
      p.strength = cur.strength;
      p.x += cur.vx * dt * 1.6;
      p.y += cur.vy * dt * 1.6;
      if (cur.strength < 0.05) p.life = Math.max(p.life, p.max - 0.4);
    }
    this.streaks = this.streaks.filter((p) => p.life < p.max && Math.abs(p.x - this.camX) < halfW * 1.2 && Math.abs(p.y - this.camY) < halfH * 1.2);
    // Keep about 90 on screen; try a few random spots each frame and keep those inside a stream.
    for (let t = 0; t < 30 && this.streaks.length < 90; t++) {
      const x = this.camX + (Math.random() * 2 - 1) * halfW;
      const y = this.camY + (Math.random() * 2 - 1) * halfH;
      const cur = sim.currentAt(x, y);
      if (cur.strength > 0.2) this.streaks.push({ x, y, vx: cur.vx, vy: cur.vy, strength: cur.strength, life: 0, max: 1.5 + Math.random() * 2 });
    }
  }

  private eachStreak(draw: (x: number, y: number, dx: number, dy: number, width: number, alpha: number) => void): void {
    for (const p of this.streaks) {
      const fade = Math.min(1, p.life / 0.5, (p.max - p.life) / 0.5);
      draw(p.x, p.y, p.vx * 0.6, p.vy * 0.6, 7 * this.uiScale, Math.max(0, 0.42 * fade * Math.min(1, p.strength * 1.5)));
    }
  }

  /** Where the background has slid to (once per frame), and how much bigger or smaller than normal it is drawn. */
  private moveBackground(): { x: number; y: number; shrink: number } {
    const c = this.sim.config;
    // Mass growth: the background slides past more slowly as you grow (you are bigger than it now), and
    // while the zoom lags after a reorganize it is drawn bigger too, then recedes as the camera pulls out.
    const k = c.massGrowth ? Math.max(PARALLAX_FLOOR, Math.pow(PARALLAX_PER_LEVEL, this.sim.stepsUp)) : 1;
    if (Number.isFinite(this.lastCamX)) {
      this.bgX += (this.camX - this.lastCamX) * k;
      this.bgY += (this.camY - this.lastCamY) * k;
    }
    this.lastCamX = this.camX;
    this.lastCamY = this.camY;
    const grow = c.massGrowth ? Math.max(1, this.zoom / this.targetZoom) : 1;
    return { x: this.bgX, y: this.bgY, shrink: grow };
  }

  /**
   * The background at your scale tier: tier 0 is the run's own pours; every tier after it is its own
   * painted place (TierBackdrop, owner 2026-12-07), with a few of the next size class's creatures painted
   * into it. When the group is ready to reorganize, the next tier's tiles are painted between frames, so
   * the change at the reorganize does not hitch.
   */
  private backgroundPour(w: number, h: number, px: number, x: number, y: number, shrink: number): PourDesign {
    const sim = this.sim;
    // Boss update (owner 2026-12-10): each boss has its own background art while it lives (eased in and out).
    const boss = sim.boss && !sim.boss.dying && !this.ending ? sim.bossType : null;
    if (boss) {
      let d = this.bossPours.get(boss);
      if (!d) this.bossPours.set(boss, (d = bossBackdrop(boss, this.cells.pour.seed)));
      return d;
    }
    if (!sim.tiersOn) return this.cells.pour;
    const at = (tier: number): PourDesign => {
      let d = this.tierPours.get(tier);
      if (!d) {
        d = tier === 0 ? this.cells.pour : tierBackdrop(this.cells.pour, tier, this.creaturePainter(tier));
        this.tierPours.set(tier, d);
        // Warm the tiles once (painted between frames, since tiles for this size already exist).
        if (tier > sim.tier) backdropLayers(w, h, px, x, y, this.uiScale, d, shrink, this.time);
      }
      return d;
    };
    if (sim.groupReady && sim.reorganizeCrosses && sim.tier < sim.config.sizeLevelCap) at(sim.tier + 1);
    return at(sim.tier);
  }

  /** Paints the next size class's creatures into a tier's background (null at the top tier). */
  private creaturePainter(tier: number): CreaturePainter | null {
    if (tier >= this.sim.config.sizeLevelCap) return null;
    return (ctx, x, y, r, i, heading) => {
      const kind = i % 2 === 0 ? 'hunter' : 'prey';
      const id = 900000 + tier * 10 + i;
      const e = { id, kind, x, y, vx: Math.cos(heading), vy: Math.sin(heading), radius: r, alpha: 1, pulse: 0 } as const;
      paintedEnemy(ctx, e, i * 3.7, 1, this.cells.individual(kind, id));
    };
  }

/** The tier background fading out after a change (owner 2026-12-08: ease it), and when it started. */
  private shownPour: PourDesign | null = null;
  private bossPours = new Map<BossType, PourDesign>();
  private fadeFrom: { pour: PourDesign; at: number } | null = null;

  /** The background for the GPU: the painted tiles, the veil, the zones, caustics and the focus. */
  private backdropFrame(w: number, h: number, pixelRatio: number): BackdropFrame {
    const { x, y, shrink } = this.moveBackground();
    const pour = this.backgroundPour(w, h, pixelRatio, x, y, shrink);
    if (this.shownPour && pour !== this.shownPour) this.fadeFrom = { pour: this.shownPour, at: this.time };
    this.shownPour = pour;
    const u = this.fadeFrom ? (this.time - this.fadeFrom.at) / BACKGROUND_FADE : 1;
    if (u >= 1) this.fadeFrom = null;
    const fade = this.fadeFrom ? { layers: backdropLayers(w, h, pixelRatio, x, y, this.uiScale, this.fadeFrom.pour, shrink, this.time), amount: 1 - u * u * (3 - 2 * u) } : null;
    const m = this.sim.main;
    const veil = backdropVeil(pour);
    const type = this.sim.bossType;
    const light = type && this.bossBg > 0.001 ? mix([...LOOK.light] as Rgb, BOSS_LIGHT[type], this.bossBg) : undefined;
    const inks = type && this.bossBg > 0.001 ? CYAN_INKS.map((c, i) => mix([...c] as Rgb, BOSS_INKS[type][i] as Rgb, this.bossBg)) : undefined;
    return {
      inks,
      light,
      fade,
      focus: m && !this.ending ? { x: m.x, y: m.y, r: m.radius } : null,
      time: this.time,
      layers: backdropLayers(w, h, pixelRatio, x, y, this.uiScale, pour, shrink, this.time),
      veil: veil.colour,
      veilAmount: veil.amount,
      zones: this.ending || this.bossBg > 0.5 ? null : this.zoneGrid(w, h), // a boss fight shows only its own art
    };
  }

  /** Boss update: the background turns to the boss's wash while it lives (over the background, under the cells). */
  private drawBossWash(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const type = this.sim.bossType;
    if (this.bossBg <= 0.001 || !type) return;
    ctx.fillStyle = rgba(BOSS_WASH[type], BOSS_WASH_AMOUNT * this.bossBg);
    ctx.fillRect(0, 0, width, height);
  }

  /**
   * The zones round the camera on a coarse grid pinned to the world, refreshed a few times a second: it
   * covers more than the view, and the GPU slides it with the camera, so zone borders never lag or jump.
   */
  private zoneGrid(w: number, h: number): ZoneGrid | null {
    if (!this.sim.config.zonesOn) return null;
    const gw = 48;
    const gh = Math.max(8, Math.round((gw * h) / Math.max(1, w)));
    const z = (this.zones ??= { data: new Uint8Array(gw * gh * 4), width: gw, height: gh, x: 0, y: 0, w: 0, h: 0 });
    if (z.height !== gh) {
      z.data = new Uint8Array(gw * gh * 4);
      z.height = gh;
      z.w = 0;
    }
    const vw = w / this.view;
    const vh = h / this.view;
    const inside = this.camX - vw / 2 > z.x && this.camX + vw / 2 < z.x + z.w && this.camY - vh / 2 > z.y && this.camY + vh / 2 < z.y + z.h;
    if (--this.zoneTimer > 0 && inside) return z;
    this.zoneTimer = LOOK.zoneEvery;
    z.w = vw * 1.4;
    z.h = vh * 1.4;
    z.x = this.camX - z.w / 2;
    z.y = this.camY - z.h / 2;
    for (let j = 0; j < gh; j++) {
      for (let i = 0; i < gw; i++) {
        const zone = this.sim.zoneAt(z.x + ((i + 0.5) / gw) * z.w, z.y + ((j + 0.5) / gh) * z.h);
        const k = (j * gw + i) * 4;
        z.data[k] = zone ? Math.round(zone.light * 255) : 0;
        z.data[k + 1] = zone ? Math.round(zone.dark * 255) : 0;
        z.data[k + 2] = zone ? Math.round(zone.toxic * 255) : 0;
        z.data[k + 3] = 255;
      }
    }
    return z;
  }

  /** Screen-space background: a gradient plus out-of-focus specks on two parallax layers, generated endlessly from a grid. */
  private drawBackground(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.painted) {
      const { x, y, shrink } = this.moveBackground();
      const px = Math.abs(ctx.getTransform().a) || 1;
      paintedOriginBackground(ctx, w, h, x, y, this.uiScale, this.backgroundPour(w, h, px, x, y, shrink), shrink, this.time);
      return;
    }
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    g.addColorStop(0, '#0b2230');
    g.addColorStop(1, '#040a12');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const scale = this.uiScale;
    // Distant to near: big soft blobs, then smaller and sharper specks. More layers = a deeper background.
    const layers = [
      { parallax: 0.08, tile: 560, size: 70, alpha: 0.035, k: 5 },
      { parallax: 0.18, tile: 380, size: 40, alpha: 0.05, k: 1 },
      { parallax: 0.32, tile: 260, size: 22, alpha: 0.06, k: 2 },
      { parallax: 0.5, tile: 190, size: 12, alpha: 0.075, k: 3 },
      { parallax: 0.75, tile: 140, size: 6, alpha: 0.09, k: 4 },
    ];
    for (const layer of layers) {
      const tile = layer.tile * scale;
      const ox = this.camX * layer.parallax - w / 2;
      const oy = this.camY * layer.parallax - h / 2;
      const x0 = Math.floor(ox / tile) - 1;
      const y0 = Math.floor(oy / tile) - 1;
      const nx = Math.ceil(w / tile) + 3;
      const ny = Math.ceil(h / tile) + 3;
      for (let ix = x0; ix < x0 + nx; ix++) {
        for (let iy = y0; iy < y0 + ny; iy++) {
          if (hash2(ix, iy, layer.k) < 0.25) continue;
          const px = (ix + hash2(ix, iy, layer.k + 10)) * tile - ox;
          const py = (iy + hash2(ix, iy, layer.k + 20)) * tile - oy;
          const r = (layer.size * (0.3 + hash2(ix, iy, layer.k + 30))) * scale;
          const phase = hash2(ix, iy, layer.k + 40) * 6.28;
          const a = layer.alpha * (0.6 + 0.4 * Math.sin(this.time * 0.5 + phase));
          ctx.fillStyle = `rgba(140, 220, 220, ${a})`;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  /** Which of the food designs a bit of food wears (it keeps it). */
  private foodId(n: Nutrient): number {
    let id = this.foodIds.get(n);
    if (id === undefined) {
      id = this.nextFoodId++;
      this.foodIds.set(n, id);
    }
    return id;
  }

  /**
   * A mimic's thin crawling legs (owner 2026-12-09). Hidden, a few short ones stick out from under its food and
   * twitch now and then; sprung, many longer ones scuttle under its body. Drawn under the food and bodies.
   */
  private drawMimicLegs(u: Pen): void {
    const sim = this.sim;
    const food = sim.config.nutrientRadius * this.uiScale;
    const ink: Rgb = [14, 12, 18];
    for (const e of sim.enemies) {
      if (!e.mimic || e.dying || e.kind !== 'hunter' || !this.visible(e.x, e.y, e.radius * 4)) continue;
      const hidden = sim.mimicHidden(e);
      const t = this.time + e.id * 3.1;
      const moving = Math.hypot(e.vx, e.vy) > 8 * this.uiScale;
      const r = hidden ? food * e.baitSize : e.radius;
      const n = hidden ? 6 : 12;
      const reach = hidden ? r * 0.6 : r * 0.95; // hidden: only the tips peek out
      const width = Math.max(0.7, hidden ? r * 0.05 : r * 0.045);
      const facing = moving ? Math.atan2(e.vy, e.vx) : e.wanderAngle;
      for (let k = 0; k < n; k++) {
        // Legs fan round the sides, not straight ahead or behind.
        const side = k % 2 === 0 ? 1 : -1;
        const j = Math.floor(k / 2) / Math.max(1, Math.ceil(n / 2) - 1);
        const at = facing + side * (0.55 + 2.0 * j);
        const step = hidden ? 0.15 * Math.pow(Math.max(0, Math.sin(t * 1.1 + k * 2.3)), 8) : Math.sin(t * (moving ? 11 : 3) + k * 1.7 + (side > 0 ? 0 : Math.PI)) * 0.28;
        const bx = e.x + Math.cos(at) * r * 0.55;
        const by = e.y + Math.sin(at) * r * 0.55;
        // Out to a knee, then bent down to the foot.
        const ka = at + step;
        const kx = e.x + Math.cos(ka) * ((hidden ? r * 0.8 : r) + reach * 0.6);
        const ky = e.y + Math.sin(ka) * ((hidden ? r * 0.8 : r) + reach * 0.6);
        const fa = ka + side * 0.35 + step * 0.5;
        const fx = kx + Math.cos(fa) * reach * 0.65;
        const fy = ky + Math.sin(fa) * reach * 0.65;
        u.line(bx, by, kx, ky, width, ink, 0.9);
        u.line(kx, ky, fx, fy, width * 0.75, ink, 0.85);
      }
    }
  }

  /** Mimics still passing as food, as food bits of the size of the food they hide under (it looks like any other food). */
  private mimicBits(food: number): { x: number; y: number; r: number; phase: number; id: number }[] {
    const out: { x: number; y: number; r: number; phase: number; id: number }[] = [];
    for (const e of this.sim.enemies) {
      if (!this.sim.mimicHidden(e)) continue;
      out.push({ x: e.x, y: e.y, r: food * e.baitSize, phase: e.id * 1.7 + this.time, id: 30000 + e.id }); // pulses like any food
    }
    return out;
  }

  private drawNutrients(ctx: CanvasRenderingContext2D, scale: number): void {
    const base = this.sim.config.nutrientRadius * scale;
    // Hidden mimics are drawn here as food, in the same look (the stage never shows them as enemies).
    const bits: { n: Nutrient; r: number; id: number }[] = this.sim.nutrients.map((n) => ({ n, r: base * (n.size ?? 1), id: -1 }));
    for (const b of this.mimicBits(base)) bits.push({ n: { x: b.x, y: b.y, vx: 0, vy: 0, phase: b.phase }, r: b.r, id: b.id });
    for (const bit of bits) {
      const { n, r } = bit;
      // The margin covers the whole halo, so nutrients slide in from the edge instead of popping in.
      if (!this.visible(n.x, n.y, r * 5)) continue;
      if (this.painted) {
        const id = bit.id >= 0 ? bit.id : this.foodId(n);
        paintedNutrient(ctx, n, r, this.time, id, this.cells.individual('food', id));
        continue;
      }
      const pulse = 1 + 0.2 * Math.sin(n.phase * 3);
      const halo = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, r * 4);
      halo.addColorStop(0, 'rgba(255, 235, 150, 0.45)');
      halo.addColorStop(1, 'rgba(255, 235, 150, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(n.x, n.y, r * 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 245, 190, 0.95)';
      ctx.beginPath();
      ctx.arc(n.x, n.y, r * pulse, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** A thin line from the main cell to each foraging cell; it thins and fades as hunger grows. */
  /** A line back to the main cell only for a duplicate wandering off hungry and still on screen, never for a frenzy one (owner 2026-12-08). */
  private hungerLine(c: Cell): boolean {
    // Proximity (owner 2026-12-08): only while the hungry duplicate is on screen.
    return !c.isMain && c.state === 'forage' && c.hungry && !c.lured && !c.dash && c.mutation?.kind !== 'frenzy' && this.visible(c.x, c.y, c.radius);
  }

  private drawTethers(ctx: CanvasRenderingContext2D): void {
    const m = this.sim.main;
    const scale = this.uiScale;
    for (const cell of this.sim.cells) {
      if (!this.hungerLine(cell)) continue;
      const strength = 1 - cell.hunger;
      if (this.painted) {
        paintedTether(ctx, m.x, m.y, cell.x, cell.y, strength, 1.8 * scale, mix(this.cells.individual('player', cell.id).body, this.cells.pour.base, 0.25), cell.id, this.time);
        continue;
      }
      ctx.strokeStyle = `rgba(170, 245, 230, ${0.1 + 0.4 * strength})`;
      ctx.lineWidth = Math.max(0.5, 2.5 * strength) * scale;
      ctx.setLineDash([6 * scale, 8 * scale]);
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(cell.x, cell.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawEffects(ctx: CanvasRenderingContext2D): void {
    if (this.painted) {
      for (const ring of this.rings) {
        if (ring.age < 0) continue;
        const t = ring.age / ring.duration;
        const e = 1 - (1 - t) * (1 - t);
        paintedRing(ctx, ring.x, ring.y, Math.max(0.5, ring.from + (ring.to - ring.from) * e), ring.width * 2, t, ring.rgb, Math.round(ring.x * 3 + ring.y * 7));
      }
      for (const p of this.specks) {
        const t = p.age / p.duration;
        // Drops shrink away instead of fading, like the paint trails.
        paintedDrop(ctx, p.x, p.y, p.vx, p.vy, p.size * (1 - t), p.rgb ?? PALE, p.seed ?? 1, this.time);
      }
      return;
    }
    for (const ring of this.rings) {
      if (ring.age < 0) continue;
      const t = ring.age / ring.duration;
      const e = 1 - (1 - t) * (1 - t);
      const radius = ring.from + (ring.to - ring.from) * e;
      ctx.strokeStyle = rgba(ring.rgb, ring.alpha * (1 - t));
      ctx.lineWidth = ring.width * (1 - 0.5 * t);
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, Math.max(0.5, radius), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of this.specks) {
      const t = p.age / p.duration;
      ctx.fillStyle = `rgba(170, 240, 225, ${0.7 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** A faint pulsing ring while the main cell cannot be hurt again (after a bite). */
  private drawGraceRing(ctx: CanvasRenderingContext2D, scale: number): void {
    if (this.sim.mainGrace <= 0) return;
    const m = this.sim.main;
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 10);
    if (this.painted) {
      paintedRing(ctx, m.x, m.y, m.radius * 1.5, 3.5 * scale, 0.45 - 0.3 * pulse, this.cells.design('player').skin, 77);
      return;
    }
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.25 + 0.3 * pulse})`;
    ctx.lineWidth = 2 * scale;
    ctx.setLineDash([6 * scale, 6 * scale]);
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.radius * 1.5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  /**
   * Little electrons orbit the cells instead of a UI ring. On the main cell one more appears for
   * each eighth of the reorganize meter; each duplicate carries a few smaller, fainter ones. When
   * the group is ready they all speed up and pulse. (Proposal.)
   */
  private eachElectron(draw: (x: number, y: number, size: number, c: Rgb, alpha: number, seed: number) => void): void {
    const sim = this.sim;
    if (sim.phase !== 'playing' || sim.aliveCount < 2) return;
    const meter = sim.reorganizeMeter;
    if (meter <= 0) return;
    // When ready, all electrons flash gently together.
    const pulse = sim.groupReady ? Math.pow(0.5 + 0.5 * Math.sin(this.time * 5), 3) : 0;
    const d = this.cells.design('player');
    const colour = pulse > 0.3 ? mix(d.skin, d.partA, pulse) : d.skin;
    const scale = this.uiScale;
    const squeeze = 1 - 0.4 * sim.charge;
    for (const cell of sim.cells) {
      if (cell.state === 'dying' || !this.visible(cell.x, cell.y, cell.radius * 3)) continue;
      // A duplicate's are smaller and fainter than the main cell's.
      const count = cell.isMain ? ELECTRONS : 4;
      const strength = cell.isMain ? 1 : 0.55;
      for (let i = 0; i < count; i++) {
        const fill = Math.min(1, Math.max(0, meter * count - i)); // 0 = not yet, 1 = fully arrived
        if (fill <= 0) continue;
        const tilt = (i / count) * Math.PI + 0.3 + cell.id * 0.7;
        const rx = (cell.radius * (1.6 + 0.18 * (i % 3)) + 2 * scale) * squeeze;
        const ang = this.orbitPhase * (i % 2 === 0 ? 1 : -1) + i * 2.1 + cell.id;
        const ex = Math.cos(ang) * rx;
        const ey = Math.sin(ang) * rx * 0.5;
        const ct = Math.cos(tilt);
        const st = Math.sin(tilt);
        const size = (1.5 + pulse) * scale * (0.5 + 0.5 * fill) * (0.6 + 0.4 * strength) * 1.3;
        draw(cell.x + ex * ct - ey * st, cell.y + ex * st + ey * ct, size, colour, Math.min(1, (0.6 + 0.4 * fill) * (0.5 + strength * 0.5)), i + cell.id * 13);
      }
    }
  }

  private drawElectrons(ctx: CanvasRenderingContext2D): void {
    this.eachElectron((x, y, size, c, alpha, seed) => {
      if (this.painted) paintedElectron(ctx, x, y, size, c, alpha, seed);
      else {
        ctx.fillStyle = `rgba(225, 255, 248, ${0.6 * alpha})`;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  /** The closing card: what the run earned. Words carry it (never colour alone). */
  private drawComplete(ctx: CanvasRenderingContext2D, w: number, h: number, scale: number): void {
    const t = this.ending?.t ?? 0;
    const alpha = Math.min(1, Math.max(0, (t - 1) / 0.8));
    if (alpha <= 0) return;
    const p = this.prize;
    const lines: [string, number, number][] = [[p && !p.won ? 'Out of time' : 'ORIGIN complete', 22, 0.75]];
    if (p?.reward) lines.push([`New ${p.reward.kind}: ${p.reward.name}`, 28, 0.95], [`${p.reward.tier} · now in your plant room`, 14, 0.6]);
    else if (p) lines.push(['You already have every pot and seed', 16, 0.8]);
    if (p?.song) lines.push([`Song unlocked: ${SONG_TITLES[p.song]}`, 16, 0.8]);
    const k = Math.max(0.8, scale);
    ctx.save();
    ctx.fillStyle = `rgba(4, 12, 16, ${0.75 * alpha})`;
    ctx.fillRect(0, h * 0.62, w, h * 0.34);
    ctx.textAlign = 'center';
    let y = h * 0.62 + 40 * k;
    for (const [text, size, strength] of lines) {
      ctx.fillStyle = `rgba(225, 246, 242, ${strength * alpha})`;
      ctx.font = `${Math.round(size * k)}px system-ui, sans-serif`;
      ctx.fillText(text, w / 2, y);
      y += (size + 14) * k;
    }
    if (t > 2.2) {
      ctx.fillStyle = `rgba(225, 246, 242, ${0.6 * alpha})`;
      ctx.font = `${Math.round(13 * k)}px system-ui, sans-serif`;
      ctx.fillText('Click to continue', w / 2, y);
    }
    ctx.restore();
  }

}
