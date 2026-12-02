import type { AudioManager } from '../../core/audio/AudioManager.js';
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import { AirField, type Body } from '../origin/AirField.js';
import type { CameraSettings } from '../origin/OriginStage.js';
import type { PlayableStage, StageId } from '../Stage.js';
import { FishBody, MAX_BEND, mixRgb, type FishLook } from './FishRenderer.js';
import { HuntEnding, PLANET_UNITS } from './HuntEnding.js';
import { FishTrail, PaintedFishLibrary, loadSeeds, trailStrands } from './PaintedFish.js';
import { STARGAZER_TAIL } from '../../core/painting/Creatures.js';
import { drawBent, simpleSpine, smoothPath, type Spine, type Texture } from '../../core/painting/Painter.js';
import { ribbon } from '../../core/painting/PaintTrail.js';
import { HuntSim, type Crab, type HuntEvent, type Predator, type Prey } from './HuntSim.js';
import { RAY_CENTRE } from '../../core/painting/Creatures.js';
import type { Point } from './FishRenderer.js';
import type { Attribute } from './HuntConfig.js';
import { REEF_CELL, type BottomCreature, type Eel } from './HuntSeabed.js';
import {
  drawDen,
  paintedCoral,
  paintedFar,
  paintedGrass,
  paintedJellyfish,
  paintedKelp,
  paintedReflections,
  paintedSeabed,
  paintedSky,
  paintedSurfaceLine,
  paintedWater,
  wide,
} from './PaintedOcean.js';
import { IDLE_KINDS, ballistic, diveTarget, idleTarget, isDiving, leapSpeed, type IdleKind } from './Motion.js';
import { SurfaceWater, SwayField, type Pusher } from './Ripples.js';
import {
  drawCoral,
  drawFog,
  drawGlow,
  drawFar,
  drawJellyfish,
  drawKelp,
  drawSeaGrass,
  drawSeabed,
  drawShoals,
  drawSky,
  drawSnow,
  drawSurfaceLine,
  drawVignette,
  drawWater,
  hash2,
  sandAt,
  surfaceAt,
  type OceanFrame,
  type View,
} from './OceanRenderer.js';

/**
 * HUNT (Phase 3): the player is a fish in an endless ocean, seen from the side. The surface is at
 * the top (leap out and fall back in) and the seabed at the bottom (coral, kelp, sand). Hunt small
 * schooling prey to evolve; avoid predators that stalk, wind up and lunge; health is the fish's
 * vibrancy. Rules live in HuntSim; this class draws, plays sounds, moves the camera, and handles the
 * leap, the idle swimming and the ending. The ocean itself is drawn by OceanRenderer.
 *
 * Keys: R restart, G debug text, M pointer marker.
 */

interface Ring {
  x: number;
  y: number;
  age: number;
  duration: number;
  from: number;
  to: number;
  alpha: number;
  width: number;
  rgb: string;
}

interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  age: number;
  duration: number;
  size: number;
  rgb: string;
  /** Falls under gravity while above the water (splash droplets). */
  falls: boolean;
}

interface Bubble {
  x: number;
  y: number;
  r: number;
  vy: number;
  phase: number;
}

/** Gravity in the air (screen units per second squared), and the smallest hop when breaking the surface. */
const GRAVITY = 2600;
const MIN_HOP = 260;
/** The mouse must be left alone this long before the fish starts swimming idly; each idle pattern lasts this long. */
const IDLE_AFTER = 1.5;
const IDLE_SPELL = 7;

const VIVID = '255,150,70';
/** Colours of the upgrade flashes and marks (each mark also differs in shape and place, not only colour). */
const UPGRADE_RGB: Record<Attribute, string> = {
  speed: '170,225,255',
  curl: '240,150,110',
  stab: '245,235,210',
  vitality: '170,240,190',
  swift: '200,235,255',
  tough: '190,180,160',
  growth: '235,220,150',
  jaws: '255,245,235',
  menace: '120,110,140',
  shock: '150,210,255',
  barb: '230,230,240',
};
/** Pitch of each upgrade's chord. */
const UPGRADE_PITCH: Record<Attribute, number> = { speed: 587, curl: 294, stab: 440, vitality: 523, swift: 659, tough: 330, growth: 392, jaws: 220, menace: 196, shock: 740, barb: 494 };
const DULL = '112,120,130';

/** Change a spine in place: shorten or stretch it from the head, coil it into an S, and shake it. */
function reshape(spine: Spine, stretch: number, coil: number, shake: number): void {
  const pts = spine.pts;
  const head = pts[0];
  const tail = pts[pts.length - 1];
  if (!head || !tail) return;
  const hx = head.x;
  const hy = head.y;
  const l = Math.hypot(tail.x - hx, tail.y - hy) || 1;
  const nx = -(tail.y - hy) / l;
  const ny = (tail.x - hx) / l;
  pts.forEach((p, i) => {
    const u = i / (pts.length - 1);
    const side = Math.sin(u * Math.PI * 2) * coil * u ** 0.5 + shake;
    p.x = hx + (p.x - hx) * stretch + nx * side;
    p.y = hy + (p.y - hy) * stretch + ny * side;
  });
}

export class HuntStage implements PlayableStage {
  static readonly help: string[] = [
    'Swim into small fish to eat them and evolve. Predators wind up, then lunge in a straight line: swerve.',
    'After the first evolution: <b>left click</b> = burst (the outline brightens when it is ready). Swim up through the surface to leap.',
    'At the top step: leap out of the water and click in mid-air. Dev keys: 3 HUNT, 4 HUNT ending.',
    '<b>R</b> restart · <b>G</b> debug text · <b>M</b> pointer marker · <b>P</b> painted / old fish',
  ];
  readonly handling: HandlingModel;
  readonly sim: HuntSim;
  /** Painted fish (procedural painter) or the older drawn fish; P switches, for comparison. */
  private painted = true;
  private paint: PaintedFishLibrary;
  private readonly seeds = loadSeeds();
  /** Short paint trails: the player's, and one per predator and prey near the screen (by id). */
  private playerTrail = new FishTrail(1);
  private trails = new Map<number, FishTrail>();
  nextStage: StageId | null = null;

  private camX = 0;
  private camY = 0;
  private zoom = 1;
  private uiScale = 1;
  /** Ripples on the surface, pushed by anything moving near it. */
  private water = new SurfaceWater(10, 420, 60);
  /** Kelp and jellyfish pushed aside by swimmers. */
  private readonly swayField = new SwayField();
  private pushers: Pusher[] = [];
  private lastDt = 1 / 60;
  /** Detail level (0.35 to 1), lowered automatically when the frame rate drops. */
  private quality = 1;
  private frameAvg = 1 / 60;
  private width: number;
  private height: number;
  private time = 0;
  private fish: FishBody;
  private predatorBodies = new Map<number, FishBody>();
  private readonly plankton = new AirField(200, 11);
  private bubbles: Bubble[] = [];
  private rings: Ring[] = [];
  private specks: Speck[] = [];
  private hurt = 0;
  private glowFlash = 0;
  private showMarker = false;
  private showDebug = false;
  private lastEatSound = -1;
  private leftWasDown = false;
  private rightWasDown = false;
  /** 0 = stretched out, 1 = fully curled (eases toward the sim's curl). */
  private curlAmt = 0;
  private keyHandler = (e: KeyboardEvent): void => this.onKey(e);

  /** Leaping: the fish follows a ballistic arc until it falls back into the water. */
  private airborne = false;
  private airVx = 0;
  private airVy = 0;
  /** Seconds since falling back into the water (it dives before it can leap again), and which way it was going. */
  private sinceSplash = 99;
  private diveDir = 1;

  /** Idle swimming while the mouse is left alone. */
  private idleFor = 0;
  private idleKind: IdleKind = 'circle';
  private idleT = 0;
  private idleX = 0;
  private idleY = 0;
  private idleDir = 1;
  private lastPointerX = NaN;
  private lastPointerY = NaN;

  private ending: HuntEnding | null = null;
  private endZoom = 1;
  private endFishX = 0;
  private endFishY = 0;
  /** Development shortcut (key 4): leap by itself and start the ending at the top of the leap. */
  private autoEnd = false;

  constructor(
    private input: MouseInput,
    private audio: AudioManager,
    width: number,
    height: number,
    params: HandlingParams,
    private camera: CameraSettings,
  ) {
    this.width = width;
    this.height = height;
    this.handling = new HandlingModel(0, 0, params);
    this.sim = new HuntSim(Math.floor(Math.random() * 1e9));
    this.resize(width, height);
    const startY = this.sim.startY;
    this.handling.reset(0, startY);
    this.sim.reset(0, startY);
    this.camX = 0;
    this.camY = startY;
    this.fish = new FishBody(0, startY, 0, this.sim.fishLength);
    const preyPixels = Math.max(48, Math.min(240, 75 * this.uiScale * (window.devicePixelRatio || 1)));
    this.paint = new PaintedFishLibrary(this.seeds, 0, preyPixels);
    this.paint.warmUp(this.sim.topStep);
    window.addEventListener('keydown', this.keyHandler);
    this.audio.playMusic('hunt');
  }

  /**
   * Development shortcut (key 4): the fish at the top step, rising toward the surface; it leaps by
   * itself and the ending starts at the top of the leap.
   */
  skipToEnding(): void {
    const s = this.handling.state;
    this.sim.step = this.sim.topStep;
    const y = 220 * this.uiScale;
    this.handling.reset(s.x, y);
    this.fish.reset(s.x, y, -Math.PI / 3, this.sim.fishLength);
    this.camY = 0;
    // Launch straight into a leap.
    this.airborne = true;
    this.airVx = 300 * this.uiScale;
    this.airVy = -1500 * this.uiScale;
    this.handling.state.y = -2;
    this.autoEnd = true;
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyHandler);
  }

  resize(width: number, height: number): void {
    const u = Math.min(width, height) / 1000;
    if (Math.abs(u - this.uiScale) > 1e-6) this.water = new SurfaceWater(10 * u, 420, 60 * u);
    this.width = width;
    this.height = height;
    this.uiScale = Math.min(width, height) / 1000;
    this.handling.scale = this.uiScale / Math.max(this.zoom, 0.05);
    this.sim.resize(width, height, this.uiScale);
  }

  /** Height of the water surface at x: the regular waves plus ripples from things moving near it. */
  private surface(x: number): number {
    return surfaceAt(x, this.time, this.uiScale) + this.water.heightAt(x);
  }

  // --- Update ---------------------------------------------------------------------------------

  update(dt: number): void {
    this.time += dt;
    const scale = this.uiScale;
    const sim = this.sim;
    if (this.ending) {
      this.ending.update(dt);
      this.zoom = this.endZoom * this.ending.zoomFactor();
    } else {
      // The camera does not zoom out as the fish evolves (owner request); only the fish changes.
      this.zoom += (1 - this.zoom) * (1 - Math.exp(-2 * dt));
    }
    sim.viewZoom = Math.max(this.zoom, 0.05);
    const worldScale = this.uiScale / Math.max(this.zoom, 0.05); // pixels per unit, as seen on screen
    this.handling.scale = worldScale;
    const s = this.handling.state;

    // Left mouse button: pressed this frame?
    const down = this.input.isDown(0);
    const pressed = down && !this.leftWasDown;
    this.leftWasDown = down;
    // Right mouse button: curl up (crab ability).
    const rdown = this.input.isDown(2);
    if (rdown && !this.rightWasDown && !this.ending && !this.airborne) sim.requestCurl();
    this.rightWasDown = rdown;
    this.curlAmt += ((sim.curled ? 1 : 0) - this.curlAmt) * (1 - Math.exp(-14 * dt));

    this.updateIdle(dt);

    let vx = s.vx;
    let vy = s.vy;
    if (this.ending) {
      // The fish hangs in the light at the top of its leap.
      s.x = this.endFishX;
      s.y = this.endFishY;
      vx = vy = 0;
    } else if (this.airborne) {
      const body = ballistic({ x: s.x, y: s.y, vx: this.airVx, vy: this.airVy }, dt, GRAVITY * worldScale);
      s.x = body.x;
      s.y = body.y;
      this.airVx = body.vx;
      this.airVy = body.vy;
      s.vx = vx = body.vx;
      s.vy = vy = body.vy;
      s.heading = Math.atan2(body.vy, body.vx);
      // The player-chosen moment: at the top step, a click in mid-air ends HUNT.
      if ((pressed && sim.step >= sim.topStep) || (this.autoEnd && body.vy >= 0)) this.startEnding();
      else if (s.y >= this.surface(s.x) && body.vy > 0) this.splashDown();
    } else {
      // Normal swimming: steer to the pointer, or idle when the mouse has been left alone.
      let tx = this.camX + (this.input.x - this.width / 2) / this.zoom;
      let ty = this.camY + (this.input.y - this.height / 2) / this.zoom;
      if (this.idleFor > IDLE_AFTER) {
        const t = idleTarget(this.idleKind, this.idleX, this.idleY, this.idleT, this.idleDir, worldScale);
        tx = t.x;
        ty = t.y;
      }
      this.sinceSplash += dt;
      const surfaceY = this.surface(s.x);
      const diving = isDiving(this.sinceSplash, s.y - surfaceY, worldScale);
      if (diving) {
        const t = diveTarget(tx, ty, s.x, surfaceY, this.diveDir, worldScale);
        tx = t.x;
        ty = t.y;
      }
      this.handling.update(dt, tx, ty);
      if (pressed) sim.requestBurst(s.heading);
      // The burst is pushed on top of the handling's own movement.
      s.x += sim.burstVx * dt;
      s.y += sim.burstVy * dt;
      // The speed upgrade: a little extra push along the way the fish is already swimming, also on top.
      const boost = sim.speedBoost;
      s.x += s.vx * boost * dt;
      s.y += s.vy * boost * dt;
      vx = s.vx * (1 + boost) + sim.burstVx;
      vy = s.vy * (1 + boost) + sim.burstVy;
      // The seabed stops the fish.
      const floor = sim.floorAt(s.x) - sim.fishLength * 0.2;
      if (s.y > floor) {
        s.y = floor;
        if (s.vy > 0) s.vy = 0;
      }
      // Breaking the surface: a leap.
      if (s.y < this.surface(s.x)) {
        if (diving) {
          // Just back in: the splash's own ripple must not drag it about. Only the regular waves keep it
          // under, and gently.
          const calm = surfaceAt(s.x, this.time, this.uiScale) + 2 * this.uiScale;
          if (s.y < calm) {
            s.y += (calm - s.y) * Math.min(1, dt * 20);
            s.vy = Math.max(0, s.vy);
          }
        } else this.leap(vx, vy, worldScale);
      }
    }

    const maxV = this.handling.params.maxSpeed * worldScale;
    sim.update(dt, { x: s.x, y: s.y, vx, vy, speedNorm: Math.min(1.5, Math.hypot(vx, vy) / maxV), heading: s.heading, airborne: this.airborne || !!this.ending });
    for (const e of sim.drainEvents()) this.onEvent(e, scale);

    const burst = Math.hypot(sim.burstVx, sim.burstVy) / (maxV || 1);
    const beat = this.ending ? 2 : this.airborne ? 10 : 3 + 12 * Math.min(1, s.speedNorm) + 18 * Math.min(1, burst);
    this.fish.update(s.x, s.y, s.heading, sim.fishLength, beat, dt);
    this.updatePredatorBodies(dt, scale);
    this.updateTrails(dt, Math.hypot(vx, vy) / (maxV || 1));
    this.updateEffects(dt, worldScale);
    this.updateCamera(dt, s.x, s.y);
    this.updateSurroundings(dt, vx, vy);

    // Plankton is pushed aside by everything that swims, so fish leave wakes.
    const bodies: Body[] = [{ x: s.x, y: s.y, radius: sim.fishLength * 0.18, vx, vy }];
    for (const q of sim.predators) bodies.push({ x: q.x, y: q.y, radius: q.length * 0.15, vx: Math.cos(q.heading) * q.speed, vy: Math.sin(q.heading) * q.speed });
    this.plankton.update(dt, { cx: this.camX, cy: this.camY, halfW: this.width / 2 / this.zoom, halfH: this.height / 2 / this.zoom }, bodies, worldScale);
  }

  /** Ripples, swaying plants, sand stirred up from the seabed, and the automatic detail level. */
  private updateSurroundings(dt: number, vx: number, vy: number): void {
    const s = this.handling.state;
    const sim = this.sim;
    const u = this.uiScale;
    this.lastDt = dt;
    // Detail level follows the frame rate (slowly, so it does not flicker).
    this.frameAvg += (dt - this.frameAvg) * 0.05;
    const fps = 1 / Math.max(1e-3, this.frameAvg);
    const target = Math.max(0.35, Math.min(1, (fps - 28) / 25));
    this.quality += (target - this.quality) * Math.min(1, dt * 0.8);

    // Everything that swims pushes plants and ripples the surface.
    this.pushers = [{ x: s.x, y: s.y, vx, vy, radius: sim.fishLength * 0.35 }];
    for (const q of sim.predators) {
      if (!this.visible(q.x, q.y, 400 * u)) continue;
      this.pushers.push({ x: q.x, y: q.y, vx: Math.cos(q.heading) * q.speed, vy: Math.sin(q.heading) * q.speed, radius: q.length * 0.3 });
    }
    this.swayField.tick(dt);
    this.water.follow(this.camX);
    if (!this.airborne && !this.ending) {
      for (const b of this.pushers) {
        const below = b.y - this.surface(b.x);
        const near = 1 - below / (b.radius * 3 + 30 * u);
        if (near <= 0) continue;
        // Rising under the surface lifts it; moving along just below it raises a travelling bulge.
        this.water.disturb(b.x, (b.vy * 0.35 - Math.hypot(b.vx, b.vy) * 0.06) * near * dt * 8, b.radius * 1.6);
      }
    }
    this.water.step(dt);

    // Sand kicked up by fast swimming close to the seabed.
    for (const b of this.pushers) {
      const speed = Math.hypot(b.vx, b.vy);
      const gap = sim.floorAt(b.x) - b.y;
      if (gap > b.radius * 1.5 + 40 * u || speed < 220 * u) continue;
      if (Math.random() < dt * (speed / (40 * u)) * this.quality) {
        const sx = b.x + (Math.random() - 0.5) * b.radius;
        this.specks.push({
          x: sx,
          y: sim.floorAt(sx) - 4 * u,
          vx: (Math.random() - 0.5) * 60 * u + b.vx * 0.1,
          vy: -(20 + 50 * Math.random()) * u,
          age: 0,
          duration: 1.6 + Math.random(),
          size: (2.5 + 4 * Math.random()) * u,
          rgb: '196,178,136',
          falls: false,
        });
      }
    }
  }

  /** Track how long the mouse has been left alone, and pick and refresh idle patterns. */
  private updateIdle(dt: number): void {
    const moved = this.input.x !== this.lastPointerX || this.input.y !== this.lastPointerY;
    this.lastPointerX = this.input.x;
    this.lastPointerY = this.input.y;
    if (moved || this.airborne || this.ending) {
      this.idleFor = 0;
      return;
    }
    const wasIdle = this.idleFor > IDLE_AFTER;
    this.idleFor += dt;
    if (this.idleFor <= IDLE_AFTER) return;
    this.idleT += dt;
    if (!wasIdle || this.idleT > IDLE_SPELL) this.newIdleSpell();
  }

  private newIdleSpell(): void {
    const s = this.handling.state;
    const others = IDLE_KINDS.filter((k) => k !== this.idleKind);
    this.idleKind = others[Math.floor(Math.random() * others.length)] ?? 'float';
    this.idleT = 0;
    this.idleDir = Math.random() < 0.5 ? -1 : 1;
    // Keep the idle patterns well inside the water.
    const margin = this.sim.depth * 0.12;
    this.idleX = s.x;
    this.idleY = Math.max(margin, Math.min(this.sim.depth - margin, s.y));
  }

  private leap(vx: number, vy: number, worldScale: number): void {
    const s = this.handling.state;
    this.airborne = true;
    this.airVx = vx;
    this.airVy = leapSpeed(vy, MIN_HOP * worldScale);
    this.sim.burstVx = 0;
    this.sim.burstVy = 0;
    const surface = this.surface(s.x);
    s.y = Math.min(s.y, surface - 1);
    this.splash(s.x, surface, Math.hypot(vx, vy) / worldScale);
    this.water.disturb(s.x, -Math.min(900, Math.abs(vy)) * 0.5, this.sim.fishLength);
  }

  private splashDown(): void {
    const s = this.handling.state;
    this.airborne = false;
    const surface = this.surface(s.x);
    s.y = surface + 1;
    // A little speed is lost hitting the water; the handling carries on from there without a jolt.
    s.vx = this.airVx * 0.85;
    s.vy = this.airVy * 0.85;
    this.sinceSplash = 0;
    this.diveDir = Math.abs(this.airVx) > 20 * this.uiScale ? Math.sign(this.airVx) : this.diveDir;
    this.splash(s.x, surface, Math.hypot(this.airVx, this.airVy) / this.handling.scale);
    this.water.disturb(s.x, Math.min(1400, Math.abs(this.airVy)) * 0.6, this.sim.fishLength * 1.2);
  }

  private splash(x: number, y: number, speedUnits: number): void {
    const scale = this.uiScale;
    const strength = Math.min(1, speedUnits / 900);
    for (let i = 0; i < 10 + 18 * strength; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const sp = (150 + 400 * strength * Math.random()) * scale;
      this.specks.push({ x, y: y - 2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, duration: 1.1, size: (1.5 + 2 * Math.random()) * scale, rgb: '225,245,255', falls: true });
    }
    for (let i = 0; i < 8; i++) this.addBubble(x + (Math.random() - 0.5) * 40 * scale, y + 20 * scale + Math.random() * 40 * scale, 1.5 + Math.random() * 3);
    this.audio.playTone({ freq: 500, endFreq: 140, duration: 0.25, gain: 0.08 + 0.08 * strength, type: 'triangle' });
  }

  private startEnding(): void {
    const s = this.handling.state;
    const R = PLANET_UNITS * this.uiScale;
    // Pull out until the whole planet fills about two thirds of the shorter side of the screen.
    const finalZoom = (0.33 * Math.min(this.width, this.height)) / R;
    this.ending = new HuntEnding(Math.min(1, finalZoom / this.zoom));
    this.endZoom = this.zoom;
    this.endFishX = s.x;
    this.endFishY = s.y;
    this.glowFlash = 1;
    this.audio.playTone({ freq: 220, endFreq: 880, duration: 7, gain: 0.1 });
    for (const [i, f] of [392, 523, 659, 784].entries()) this.audio.playTone({ freq: f, duration: 4, gain: 0.06, delay: 6 + i * 0.15 });
  }

  private updatePredatorBodies(dt: number, scale: number): void {
    const live = new Set<number>();
    for (const q of this.sim.predators) {
      live.add(q.id);
      let body = this.predatorBodies.get(q.id);
      if (!body) {
        body = new FishBody(q.x, q.y, q.heading, q.length, q.species === 'shark' ? MAX_BEND * 0.5 : q.species === 'eel' ? MAX_BEND * 1.8 : MAX_BEND);
        this.predatorBodies.set(q.id, body);
      }
      const beat = q.state === 'lunge' ? 14 : q.state === 'windup' ? 1 : 3 + q.speed / (60 * scale);
      body.update(q.x, q.y, q.heading, q.length, beat, dt);
    }
    for (const id of [...this.predatorBodies.keys()]) if (!live.has(id)) this.predatorBodies.delete(id);
  }

  private updateTrails(dt: number, effort: number): void {
    const sim = this.sim;
    // Out of the water the brush is lifted.
    this.playerTrail.update(this.fish.tail, sim.fishLength, this.airborne || this.ending || this.sinceSplash < 0.35 ? 0 : effort, dt);
    const live = new Set<number>();
    const of = (id: number, small: boolean): FishTrail => {
      live.add(id);
      let t = this.trails.get(id);
      if (!t) {
        t = new FishTrail(id, small);
        this.trails.set(id, t);
      }
      return t;
    };
    for (const q of sim.predators) {
      const body = this.predatorBodies.get(q.id);
      if (body && q.species !== 'ray' && this.visible(q.x, q.y, q.length * 2)) of(q.id, false).update(body.tail, q.length, q.speed / (sim.config.predatorStalkSpeed * 2 * this.uiScale), dt);
    }
    // Small trails are the first thing to go when the frame rate drops.
    if (this.quality > 0.5) {
      const flee = sim.config.preyFleeSpeed * this.uiScale;
      for (const p of sim.prey) {
        if (p.eaten || p.kind === 'seahorse' || !this.visible(p.x, p.y, p.length * 3)) continue;
        const sp = Math.hypot(p.vx, p.vy);
        const back = sp > 1 ? (p.length * 0.4) / sp : 0;
        of(p.id, true).update({ x: p.x - p.vx * back, y: p.y - p.vy * back }, p.length, sp / flee, dt);
      }
    }
    for (const id of this.trails.keys()) if (!live.has(id)) this.trails.delete(id);
  }

  private updateEffects(dt: number, worldScale: number): void {
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.duration);
    const g = GRAVITY * worldScale;
    for (const p of this.specks) {
      p.age += dt;
      if (p.falls && p.y < this.surface(p.x)) p.vy += g * dt;
      else {
        p.vx *= Math.exp(-2 * dt);
        p.vy *= Math.exp(-2 * dt);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.specks = this.specks.filter((p) => p.age < p.duration && !(p.falls && p.y > this.surface(p.x) + 4 && p.vy > 0));
    this.hurt = Math.max(0, this.hurt - dt * 2);
    this.glowFlash = Math.max(0, this.glowFlash - dt * 1.2);

    // Bubbles: drifting up from the seabed and from the fish, popping at the surface.
    const halfW = this.width / 2 / this.zoom;
    if (!this.ending && Math.random() < dt * 7) {
      // Seabed vents are fixed places, so bubbles rise in columns.
      const cell = 260 * this.uiScale;
      const cx = Math.floor((this.camX - halfW + Math.random() * halfW * 2) / cell);
      if (hash2(cx, 7, 3) < 0.4) {
        const bx = (cx + 0.5) * cell + (Math.random() - 0.5) * 12 * this.uiScale;
        this.addBubble(bx, this.sim.floorAt(bx) - 20 * this.uiScale, 1 + Math.random() * 3);
      }
    }
    if (!this.airborne && !this.ending && Math.random() < dt * 0.4) {
      const s = this.handling.state;
      for (let i = 0; i < 2; i++) this.addBubble(s.x + Math.cos(s.heading) * this.sim.fishLength * 0.1, s.y, 1 + Math.random() * 1.5);
    }
    for (const b of this.bubbles) {
      for (const q of this.pushers) {
        const dx = b.x - q.x;
        const dy = b.y - q.y;
        const d2 = dx * dx + dy * dy;
        const r = q.radius * 2;
        if (d2 > r * r) continue;
        const d = Math.sqrt(d2) || 1;
        const k = (1 - d / r) * dt;
        b.x += (dx / d) * 120 * this.uiScale * k + q.vx * 0.5 * k;
        b.y += (dy / d) * 120 * this.uiScale * k + q.vy * 0.5 * k;
      }
      b.vy = Math.max(b.vy - 40 * this.uiScale * dt, -(70 + 25 * b.r / this.uiScale) * this.uiScale);
      b.y += b.vy * dt;
      b.x += Math.sin(this.time * 3 + b.phase) * 12 * this.uiScale * dt;
    }
    this.bubbles = this.bubbles.filter((b) => b.y > this.surface(b.x) + 2 && Math.abs(b.x - this.camX) < halfW * 2);
  }

  private addBubble(x: number, y: number, r: number): void {
    if (this.bubbles.length > 220) return;
    this.bubbles.push({ x, y, r: r * this.uiScale, vy: -20 * this.uiScale, phase: Math.random() * 6.28 });
  }

  private updateCamera(dt: number, x: number, y: number): void {
    if (this.ending) {
      // From the fish to the centre of the planet as the camera pulls out.
      // Keep the horizon in the middle of the screen while the sea is still huge, then move to the
      // planet's centre once the whole planet starts to fit on screen.
      const R = PLANET_UNITS * this.uiScale;
      const onScreen = R * this.zoom;
      const h = Math.min(this.width, this.height);
      const u = Math.min(1, Math.max(0, (2.2 * h - onScreen) / (2.2 * h - 0.33 * h)));
      const k = u * u * (3 - 2 * u);
      this.camX = this.endFishX;
      // ...but never so far down that the top of the planet (the sea surface) leaves the upper part of the screen.
      const keepTop = (0.3 * this.height) / Math.max(this.zoom, 1e-6);
      this.camY = Math.min(this.endFishY + (R - this.endFishY) * k, Math.max(this.endFishY, keepTop));
      return;
    }
    const dx = x - this.camX;
    const dy = y - this.camY;
    if (this.camera.mode === 'locked') {
      this.camX = x;
      this.camY = y;
    } else if (this.camera.mode === 'edge') {
      const hx = (this.width / 2 / this.zoom) * (1 - this.camera.edgeZone);
      const hy = (this.height / 2 / this.zoom) * (1 - this.camera.edgeZone);
      const gx = Math.abs(dx) > hx ? x - Math.sign(dx) * hx : this.camX;
      const gy = Math.abs(dy) > hy ? y - Math.sign(dy) * hy : this.camY;
      const k = 1 - Math.exp(-this.camera.catchUp * dt);
      this.camX += (gx - this.camX) * k;
      this.camY += (gy - this.camY) * k;
    } else {
      const half = Math.min(this.width, this.height) / 2 / this.zoom;
      const n = Math.min(1.5, Math.hypot(dx, dy) / (half * 0.7));
      const k = 1 - Math.exp(-(0.8 + 14 * n * n) * dt);
      this.camX += dx * k;
      this.camY += dy * k;
    }
    // Do not show much sky above the surface or much ground below the seabed.
    const halfH = this.height / 2 / this.zoom;
    const minY = halfH * 0.35;
    const maxY = this.sim.depth - halfH * 0.45;
    this.camY = minY > maxY ? (minY + maxY) / 2 : Math.max(minY, Math.min(maxY, this.camY));
  }

  // --- Drawing --------------------------------------------------------------------------------

  render(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const scale = this.uiScale;
    const planet = this.ending ? this.ending.planet : 0;
    // Behind everything: open sky, turning to space during the ending.
    ctx.fillStyle = `rgb(${mixRgb('150,200,230', '3,5,14', planet)})`;
    ctx.fillRect(0, 0, width, height);
    if (planet > 0) this.drawStars(ctx, width, height, planet);

    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-this.camX, -this.camY);

    const view = this.viewRect();
    const ocean: OceanFrame = {
      time: this.time,
      u: scale,
      depth: this.sim.depth,
      floorAt: (x) => this.sim.floorAt(x),
      camX: this.camX,
      view,
      bright: this.sim.step >= this.sim.topStep ? 1 : 0,
      surface: (x) => this.surface(x),
      sway: (id, x, yTop, yBottom) => this.swayField.apply(id, x, yTop, yBottom, this.pushers, this.lastDt),
      quality: this.quality,
      pushers: this.pushers,
      dens: this.sim.seabed.eels.map((e) => e.x),
      coralIn: (i) => this.sim.seabed.coralIn(i),
      reefCell: REEF_CELL * scale,
    };
    if (planet < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - planet;
      if (this.painted) {
        paintedSky(ctx, ocean);
        paintedWater(ctx, ocean);
        paintedReflections(ctx, ocean);
        paintedFar(ctx, ocean);
        if (!wide(ocean)) {
          drawShoals(ctx, ocean);
          drawSnow(ctx, ocean);
        }
        paintedJellyfish(ctx, ocean);
        paintedKelp(ctx, ocean);
        paintedCoral(ctx, ocean, this.seeds.coral);
        this.drawHiding(ctx, ocean);
        paintedSeabed(ctx, ocean);
        this.drawDenFronts(ctx, ocean);
        paintedGrass(ctx, ocean);
      } else {
        drawSky(ctx, ocean);
        drawWater(ctx, ocean);
        drawFar(ctx, ocean);
        drawShoals(ctx, ocean);
        drawSnow(ctx, ocean);
        drawJellyfish(ctx, ocean);
        this.drawHiding(ctx, ocean);
        drawSeabed(ctx, ocean);
        this.drawDenFronts(ctx, ocean);
        drawKelp(ctx, ocean, 1, 1);
        drawCoral(ctx, ocean);
        drawSeaGrass(ctx, ocean);
        drawFog(ctx, ocean);
      }
      this.drawShadows(ctx);
      ctx.restore();
    }
    if (planet > 0) this.drawPlanet(ctx, planet);

    if (planet < 0.6) {
      ctx.save();
      ctx.globalAlpha = 1 - planet / 0.6;
      this.drawPlankton(ctx, scale);
      this.drawBubbles(ctx);
      for (const b of this.sim.seabed.creatures) if (b.kind !== 'stargazer' && !(b.kind === 'flatfish' && b.state === 'hidden') && this.visible(b.x, b.y, b.size * 2)) this.drawBottom(ctx, ocean, b);
      for (const k of this.sim.crabs) if (this.visible(k.x, k.y, k.size * 2)) this.drawCrab(ctx, k);
      if (this.painted) {
        for (const p of this.sim.prey) this.trails.get(p.id)?.draw(ctx, this.paint.design(p.kind));
        for (const q of this.sim.predators) this.trails.get(q.id)?.draw(ctx, this.paint.design(q.species === 'shark' ? 'shark' : 'predator'));
      }
      for (const p of this.sim.prey) if (this.visible(p.x, p.y, p.length * 2)) this.drawPrey(ctx, p);
      for (const q of this.sim.predators) if (this.visible(q.x, q.y, q.length * 1.5)) this.drawPredator(ctx, q, scale);
      if (this.painted) paintedSurfaceLine(ctx, ocean);
      else drawSurfaceLine(ctx, ocean);
      ctx.restore();
    }
    if (this.painted && !this.ending) this.playerTrail.draw(ctx, this.paint.design('player'), trailStrands(this.sim.step));
    this.drawPlayer(ctx, scale);
    this.drawEffects(ctx);
    ctx.restore();

    if (planet < 1) {
      // Darker corners, and a little darker overall the deeper the camera is.
      if (!this.painted) drawVignette(ctx, width, height, Math.min(1, Math.max(0, this.camY / this.sim.depth)) * (1 - planet));
    }
    if (this.hurt > 0) {
      const g = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.75);
      g.addColorStop(0, 'rgba(255, 60, 50, 0)');
      g.addColorStop(1, `rgba(255, 60, 50, ${0.45 * this.hurt})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, width, height);
    }
    if (this.glowFlash > 0) {
      ctx.fillStyle = `rgba(255, 240, 210, ${0.25 * this.glowFlash})`;
      ctx.fillRect(0, 0, width, height);
    }
    if (this.ending && this.ending.textAlpha > 0) this.drawEndText(ctx, width, height);
    if (this.showMarker) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(this.input.x, this.input.y, 7 * scale, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (this.showDebug) this.drawDebug(ctx, height);
  }

  private viewRect(): View {
    const hw = this.width / 2 / this.zoom;
    const hh = this.height / 2 / this.zoom;
    return { x0: this.camX - hw, x1: this.camX + hw, y0: this.camY - hh, y1: this.camY + hh };
  }

  private visible(x: number, y: number, margin = 0): boolean {
    return Math.abs(x - this.camX) < this.width / 2 / this.zoom + margin && Math.abs(y - this.camY) < this.height / 2 / this.zoom + margin;
  }

  private drawPlankton(ctx: CanvasRenderingContext2D, scale: number): void {
    // Only under water (the field covers the whole view).
    const v = this.viewRect();
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x0, 20 * this.uiScale, v.x1 - v.x0, this.sim.depth);
    ctx.clip();
    this.plankton.draw(ctx, scale);
    ctx.restore();
  }

  private drawBubbles(ctx: CanvasRenderingContext2D): void {
    for (const b of this.bubbles) {
      if (!this.visible(b.x, b.y, b.r * 2)) continue;
      if (this.painted) {
        // A loose ring that does not quite close.
        const r = b.r * 1.5;
        ctx.strokeStyle = 'rgba(206, 236, 226, 0.8)';
        ctx.lineWidth = Math.max(0.8, r * 0.28);
        ctx.beginPath();
        ctx.ellipse(b.x, b.y, r, r * 0.88, b.phase, 0.5, Math.PI * 2 - 0.3 * (b.phase % 2));
        ctx.stroke();
        continue;
      }
      ctx.strokeStyle = 'rgba(220, 245, 255, 0.55)';
      ctx.lineWidth = Math.max(0.6, b.r * 0.25);
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private drawPrey(ctx: CanvasRenderingContext2D, p: Prey): void {
    const L = p.length;
    const a = Math.atan2(p.vy, p.vx);
    if (p.kind === 'seahorse') {
      this.drawSeahorse(ctx, p);
      return;
    }
    if (this.painted || p.kind === 'grouper') {
      const sp = Math.hypot(p.vx, p.vy);
      const wag = Math.sin(this.time * (8 + sp / (40 * this.uiScale)) + p.id) * 0.1;
      drawBent(ctx, this.paint.prey(p.kind, p.id), simpleSpine(p.x, p.y, a, L * 1.15, wag), p.alpha, 1);
      return;
    }
    const flip = Math.cos(a) < 0 ? -1 : 1;
    const speed = Math.hypot(p.vx, p.vy);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a);
    ctx.scale(1, flip); // keep the back on top
    ctx.globalAlpha *= p.alpha;
    const wag = Math.sin(this.time * (8 + speed / (40 * this.uiScale)) + p.id) * L * 0.08;
    const tail = (h: number, col: string): void => {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(-L * 0.4, 0);
      ctx.lineTo(-L * 0.7, -h + wag);
      ctx.lineTo(-L * 0.62, wag * 0.5);
      ctx.lineTo(-L * 0.7, h + wag);
      ctx.closePath();
      ctx.fill();
    };
    if (p.kind === 'sardine') {
      // Small, silver, blue-backed; they flash as they turn.
      const shimmer = 0.75 + 0.25 * Math.sin(this.time * 6 + p.id * 1.3 + a * 3);
      const silver = `${Math.round(200 * shimmer + 40)}, ${Math.round(220 * shimmer + 30)}, 245`;
      tail(L * 0.16, `rgba(${silver}, 0.85)`);
      ctx.fillStyle = `rgba(${silver}, 0.95)`;
      ctx.beginPath();
      ctx.ellipse(0, 0, L * 0.48, L * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(50, 90, 140, 0.75)';
      ctx.beginPath();
      ctx.ellipse(0, -L * 0.06, L * 0.42, L * 0.06, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'striped') {
      // Taller yellow fish with dark bands and a fin on the back.
      tail(L * 0.2, 'rgba(240, 200, 70, 0.9)');
      ctx.fillStyle = 'rgba(240, 200, 70, 0.9)';
      ctx.beginPath();
      ctx.moveTo(-L * 0.15, -L * 0.18);
      ctx.lineTo(L * 0.1, -L * 0.32);
      ctx.lineTo(L * 0.2, -L * 0.16);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(248, 214, 84, 0.97)';
      ctx.beginPath();
      ctx.ellipse(0, 0, L * 0.45, L * 0.22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, L * 0.45, L * 0.22, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = 'rgba(40, 40, 50, 0.7)';
      for (const sx of [-0.22, 0, 0.2]) ctx.fillRect(sx * L - L * 0.035, -L * 0.25, L * 0.07, L * 0.5);
      ctx.restore();
    } else {
      // Tang: a deep blue oval with a yellow tail and a dark mark.
      tail(L * 0.2, 'rgba(250, 210, 60, 0.95)');
      ctx.fillStyle = 'rgba(40, 110, 220, 0.97)';
      ctx.beginPath();
      ctx.ellipse(0, 0, L * 0.42, L * 0.27, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15, 30, 60, 0.85)';
      ctx.lineWidth = L * 0.05;
      ctx.beginPath();
      ctx.moveTo(L * 0.25, -L * 0.12);
      ctx.quadraticCurveTo(-L * 0.05, -L * 0.2, -L * 0.3, L * 0.02);
      ctx.stroke();
    }
    // Eye.
    ctx.fillStyle = 'rgba(15, 20, 30, 0.95)';
    ctx.beginPath();
    ctx.arc(L * 0.3, -L * 0.03, Math.max(0.8, L * 0.045), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** A crab on the seabed: shell, claws and walking legs. */
  private drawCrab(ctx: CanvasRenderingContext2D, k: Crab): void {
    const s = k.size;
    const walking = Math.abs(k.vx) > 1;
    if (this.painted) {
      const pose = walking && Math.sin(this.time * (k.fear > 0 ? 22 : 10) + k.id) > 0 ? 1 : 0;
      this.stampCritter(ctx, this.paint.critter('crab', k.id, pose), k.x, k.y + s * 0.3, s * 1.5, 1, k.alpha);
      return;
    }
    const step = walking ? Math.sin(this.time * (k.fear > 0 ? 22 : 10) + k.id) : 0;
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.globalAlpha *= k.alpha;
    ctx.strokeStyle = 'rgba(170, 60, 40, 0.95)';
    ctx.lineWidth = Math.max(1, s * 0.07);
    ctx.lineCap = 'round';
    // Legs, three a side, stepping.
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const phase = (i % 2 === 0 ? 1 : -1) * step;
        const bx = side * s * (0.18 + i * 0.1);
        ctx.beginPath();
        ctx.moveTo(bx, 0);
        ctx.lineTo(bx + side * s * 0.22, -s * 0.12 + phase * s * 0.06);
        ctx.lineTo(bx + side * s * 0.3, s * 0.28);
        ctx.stroke();
      }
    }
    // Claws, raised a little.
    for (const side of [-1, 1]) {
      const raise = Math.sin(this.time * 2 + k.id + side) * 0.1;
      ctx.beginPath();
      ctx.moveTo(side * s * 0.3, -s * 0.1);
      ctx.lineTo(side * s * 0.48, -s * (0.32 + raise));
      ctx.stroke();
      ctx.fillStyle = 'rgba(214, 84, 54, 0.98)';
      ctx.beginPath();
      ctx.ellipse(side * s * 0.52, -s * (0.38 + raise), s * 0.12, s * 0.08, side * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Shell.
    const g = ctx.createLinearGradient(0, -s * 0.35, 0, s * 0.1);
    g.addColorStop(0, 'rgba(240, 120, 80, 1)');
    g.addColorStop(1, 'rgba(170, 60, 40, 1)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, -s * 0.08, s * 0.36, s * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    // Eyes on stalks.
    ctx.strokeStyle = 'rgba(170, 60, 40, 0.95)';
    ctx.lineWidth = Math.max(1, s * 0.04);
    ctx.fillStyle = 'rgba(20, 20, 20, 1)';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(side * s * 0.08, -s * 0.26);
      ctx.lineTo(side * s * 0.1, -s * 0.38);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(side * s * 0.1, -s * 0.4, Math.max(0.8, s * 0.045), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawPredator(ctx: CanvasRenderingContext2D, q: Predator, scale: number): void {
    const body = this.predatorBodies.get(q.id);
    if (!body) return;
    const hunting = q.state === 'stalk' || q.state === 'windup' || q.state === 'lunge';
    if (q.species === 'ray') {
      this.drawRay(ctx, q, scale);
      return;
    }
    if (this.painted || q.species !== 'hunter') {
      this.drawPaintedPredator(ctx, q, body, scale);
      return;
    }
    // The wind-up is the tell: the eyes flare and a glow gathers at the head.
    if (q.state === 'windup') {
      const t = 1 - q.timer / this.sim.config.lungeWindup;
      const r = q.length * (0.15 + 0.25 * t);
      const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, r);
      g.addColorStop(0, `rgba(255, 80, 60, ${0.4 * t})`);
      g.addColorStop(1, 'rgba(255, 80, 60, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(q.x, q.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    if (q.state === 'lunge') {
      ctx.strokeStyle = 'rgba(220, 235, 245, 0.3)';
      ctx.lineWidth = 2 * scale;
      for (let i = -1; i <= 1; i++) {
        const ox = -Math.sin(q.heading) * i * q.length * 0.06;
        const oy = Math.cos(q.heading) * i * q.length * 0.06;
        ctx.beginPath();
        ctx.moveTo(q.x + ox - Math.cos(q.heading) * q.length * 0.3, q.y + oy - Math.sin(q.heading) * q.length * 0.3);
        ctx.lineTo(q.x + ox - Math.cos(q.heading) * q.length * 1.1, q.y + oy - Math.sin(q.heading) * q.length * 1.1);
        ctx.stroke();
      }
    }
    const look: FishLook = {
      body: '62,78,98',
      belly: '170,182,192',
      edge: hunting ? '200,215,230' : '120,140,160',
      alpha: 1,
      width: 0.1,
      dorsal: 0.16,
      pectoral: 0.17,
      tail: 0.24,
      fray: 0,
      spots: 0,
      spotRgb: '0,0,0',
      glow: 0,
      eye: hunting ? '230,60,40' : '20,24,30',
      eyeSize: 0.016,
      pointed: true,
    };
    const swim = q.state === 'lunge' ? 1 : q.speed / (this.sim.config.predatorStalkSpeed * scale);
    body.draw(ctx, q.length, swim, look, scale, this.time);
  }

  /**
   * Danger has to read without any colour. At rest a predator is told by its outline (one tall blade of
   * a fin, sickle tail, long toothed jaw). Winding up, the whole shape changes: it stops, coils and
   * bunches up, shakes, opens its mouth and raises its fins, while pale strokes jab in at its head.
   * Lunging, it stretches out straight.
   */
  private drawPaintedPredator(ctx: CanvasRenderingContext2D, q: Predator, body: FishBody, scale: number): void {
    const swim = q.state === 'lunge' ? 1 : q.speed / (this.sim.config.predatorStalkSpeed * scale);
    const slot = q.species === 'shark' ? 'shark' : q.species === 'eel' ? 'eel' : 'predator';
    const spine = body.swimSpine(q.length, swim, this.paint.design(slot).tailLen);
    const strike = q.state === 'windup' || q.state === 'lunge';
    let thick = 1;
    if (q.state === 'windup') {
      const t = Math.max(0, Math.min(1, 1 - q.timer / this.sim.huntParams(q.species).windup));
      const e = 1 - (1 - t) * (1 - t);
      this.strikeMarks(ctx, q, e, scale);
      thick = 1 + 0.22 * e;
      reshape(spine, 1 - 0.2 * e, q.length * 0.085 * e, Math.sin(this.time * 70) * q.length * 0.012 * e);
    } else if (q.state === 'lunge') {
      thick = 0.88;
      reshape(spine, 1.1, 0, 0);
    }
    // Swimming eels are drawn thinner than the den eels they share a design with (owner: "slightly skinnier").
    drawBent(ctx, this.paint.predator(q.id, strike, slot), spine, 1, 3, q.species === 'eel' ? thick * 0.72 : thick);
  }

  /**
   * A stingray, seen a little from above: the disc tilts with its heading, the wings flap (the disc
   * squashes and stretches), and winding up it rears its tail with pale strokes at the head as the tell.
   */
  private drawRay(ctx: CanvasRenderingContext2D, q: Predator, scale: number): void {
    const tex = this.paint.ray(q.id);
    const w = q.length * 1.25;
    const h = (w * tex.h) / tex.w;
    const dir = Math.cos(q.heading) < 0 ? -1 : 1;
    const pitch = Math.atan2(Math.sin(q.heading), Math.abs(Math.cos(q.heading))) * 0.5;
    const flapRate = q.state === 'lunge' ? 9 : q.state === 'windup' ? 1 : 2.4;
    const flap = 0.78 + 0.22 * Math.sin(this.time * flapRate + q.id);
    if (q.state === 'windup') {
      const t = Math.max(0, Math.min(1, 1 - q.timer / this.sim.huntParams('ray').windup));
      this.strikeMarks(ctx, q, 1 - (1 - t) * (1 - t), scale);
    }
    ctx.save();
    ctx.translate(q.x, q.y);
    ctx.rotate(pitch * dir);
    ctx.scale(dir, flap);
    ctx.drawImage(tex.canvas, -w * RAY_CENTRE.x, -h * RAY_CENTRE.y, w, h);
    ctx.restore();
  }

  /** A baked creature standing with its feet at (x, y). */
  private stampCritter(ctx: CanvasRenderingContext2D, tex: Texture, x: number, y: number, width: number, dir: number, alpha: number, tilt = 0): void {
    const h = (width * tex.h) / tex.w;
    ctx.save();
    ctx.globalAlpha *= alpha;
    ctx.translate(x, y);
    if (tilt) ctx.rotate(tilt);
    ctx.scale(dir, 1);
    ctx.drawImage(tex.canvas, -width / 2, -h, width, h);
    ctx.restore();
  }

  /** Life on the seabed. Feet follow the drawn ground; hops are measured from it. */
  private drawBottom(ctx: CanvasRenderingContext2D, o: OceanFrame, b: BottomCreature): void {
    const y = sandAt(o, b.x) + (b.y - this.sim.floorAt(b.x)) + 3 * this.uiScale;
    const slope = Math.atan2(sandAt(o, b.x + b.size * 0.4) - sandAt(o, b.x - b.size * 0.4), b.size * 0.8) * 0.7;
    const tex = this.paint.critter(b.kind, b.id, b.kind === 'shrimp' && b.state === 'dart' ? 1 : 0);
    const crawl = b.kind === 'snail' && b.vx !== 0 ? 1 + 0.05 * Math.sin(this.time * 4 + b.id) : 1;
    const bob = b.kind === 'shrimp' && b.state !== 'dart' ? Math.sin(this.time * 3 + b.id) * 0.06 : 0;
    this.stampCritter(ctx, tex, b.x, y, b.size * 1.25 * crawl, b.dir, b.alpha, b.state === 'dart' ? 0 : slope + bob);
  }

  /**
   * What hides in or behind the ground, drawn before it so the ground covers the rest: eels in their
   * dens, buried stargazers (only eyes and teeth show; they shake before they snap) and flatfish.
   */
  private drawHiding(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
    const sim = this.sim;
    for (const b of sim.seabed.creatures) {
      if (!this.visible(b.x, b.y, b.size * 2)) continue;
      const ground = sandAt(o, b.x);
      if (b.kind === 'flatfish' && b.state === 'hidden') {
        this.stampCritter(ctx, this.paint.critter('flatfish', b.id), b.x, ground + b.size * 0.17, b.size * 1.25, b.dir, b.alpha);
      } else if (b.kind === 'stargazer') {
        const w = b.size * 1.2;
        const up = sim.floorAt(b.x) - b.y;
        const open = b.state === 'windup' || b.state === 'up';
        // Trembling: it rises a little out of the sand, shaking harder as the time runs out.
        const t = b.state === 'windup' ? 1 - b.timer / sim.config.stargazerWindup : 0;
        const shake = t > 0 ? Math.sin(this.time * 75) * w * 0.03 * (0.5 + t) : 0;
        const sink = b.state === 'rest' ? 0.44 : 0.33 - 0.14 * t;
        this.stampCritter(ctx, this.paint.critter('stargazer', b.id, open ? 1 : 0), b.x + shake, ground - up + w * (STARGAZER_TAIL + sink * Math.max(0, 1 - up / (w * 0.6))), w, b.dir, 1);
      }
    }
    for (const e of sim.seabed.eels) {
      if (!this.visible(e.x, e.y, 500 * this.uiScale)) continue;
      drawDen(ctx, o, e.id, e.x, false);
      this.drawEel(ctx, o, e);
    }
  }

  private drawDenFronts(ctx: CanvasRenderingContext2D, o: OceanFrame): void {
    for (const e of this.sim.seabed.eels) if (this.visible(e.x, e.y, 500 * this.uiScale)) drawDen(ctx, o, e.id, e.x, true);
  }

  /**
   * An eel leans out of its den along a curve; the rest of it runs down into the ground. Its warning is
   * a change of shape: it whips back into the hole, shaking, mouth wide open, with pale strokes around it.
   */
  private drawEel(ctx: CanvasRenderingContext2D, o: OceanFrame, e: Eel): void {
    const u = this.uiScale;
    const c = this.sim.config;
    const strike = e.state === 'windup' || e.state === 'jab';
    const dx = Math.cos(e.aim);
    const dy = Math.sin(e.aim);
    const ground = sandAt(o, e.x) - 22 * u;
    const t = e.state === 'windup' ? 1 - e.timer / c.eelWindup : 0;
    const shake = t > 0 ? Math.sin(this.time * 80) * 5 * u * (0.4 + t) : 0;
    // The nose, a little past where the rules put the head, so it is never less far out than it looks.
    const out = e.out + 22 * u;
    const hx = e.x + dx * out + shake;
    const hy = ground + dy * out;
    const sway = e.state === 'jab' ? 0 : Math.sin(this.time * 1.7 + e.id) * Math.min(16 * u, out * 0.16);
    const total = (c.eelReach + 230) * u;
    const pts: { x: number; y: number }[] = [];
    let used = 0;
    const N = 9;
    for (let i = 0; i <= N; i++) {
      const f = 1 - i / N; // 1 at the head
      const a = 2 * f * (1 - f);
      const b = f * f;
      const wave = Math.sin(f * Math.PI) * sway;
      const p = { x: e.x + a * dx * out * 0.2 + b * (hx - e.x) - dy * wave, y: ground + a * -out * 0.62 + b * (hy - ground) + dx * wave };
      const last = pts[pts.length - 1];
      if (last) used += Math.hypot(p.x - last.x, p.y - last.y);
      pts.push(p);
    }
    const rest = Math.max(60 * u, total - used);
    for (let i = 1; i <= 4; i++) pts.push({ x: e.x + Math.sin(i) * 3 * u, y: ground + (rest * i) / 4 });
    if (t > 0) this.strikeMarks(ctx, { id: e.id, x: hx, y: hy, heading: e.aim, length: 170 * u }, t, u);
    drawBent(ctx, this.paint.predator(e.id, strike, 'eel'), { pts, facing: dx < 0 ? -1 : 1 }, 1, 3, t > 0 ? 1.4 + 0.2 * t : e.state === 'jab' ? 1.25 : 1.4);
  }

  /** Seahorses stay upright, bob, and lean into the way they go. */
  private drawSeahorse(ctx: CanvasRenderingContext2D, p: Prey): void {
    const tex = this.paint.prey('seahorse', p.id);
    const h = p.length * 1.75;
    const w = (h * tex.w) / tex.h;
    ctx.save();
    ctx.globalAlpha *= p.alpha;
    ctx.translate(p.x, p.y + Math.sin(this.time * 2.2 + p.id) * p.length * 0.06);
    ctx.scale(p.vx < 0 ? -1 : 1, 1);
    ctx.rotate(Math.min(0.5, Math.abs(p.vx) / (300 * this.uiScale)));
    ctx.drawImage(tex.canvas, -w / 2, -h / 2, w, h);
    ctx.restore();
  }

  /** Loose pale strokes around a predator's head, closing in as the wind-up runs out. */
  private strikeMarks(ctx: CanvasRenderingContext2D, q: { id: number; x: number; y: number; heading: number; length: number }, t: number, scale: number): void {
    const n = 7;
    ctx.fillStyle = `rgba(250, 248, 242, ${Math.min(1, 0.5 + t)})`;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const a = q.heading + (i / (n - 1) - 0.5) * 3.4 + (hash2(q.id, i, 5) - 0.5) * 0.25;
      const near = q.length * (0.42 - 0.2 * t + 0.06 * hash2(q.id, i, 6));
      const far = near + q.length * (0.05 + 0.12 * t) * (0.6 + 0.8 * hash2(q.id, i, 7));
      const w = q.length * 0.013 * (0.6 + 0.8 * hash2(q.id, i, 8)) * (0.5 + t) + scale;
      // A flick of the brush: pointed toward the head, fat and uneven at the far end.
      const line = [0, 0.3, 0.65, 1].map((k) => {
        const b = a + (hash2(q.id, i, 9) - 0.5) * 0.25 * k * k;
        return { x: q.x + Math.cos(b) * (near + (far - near) * k), y: q.y + Math.sin(b) * (near + (far - near) * k) };
      });
      smoothPath(ctx, ribbon(line, (k) => w * ([0.15, 0.8, 1.3, 0.7][k] ?? 1) * (0.7 + 0.6 * hash2(q.id, i * 7 + k, 10))));
    }
    ctx.fill();
  }

  /** Soft shadows on the seabed under the fish and predators: darker and tighter the closer they are. */
  private drawShadows(ctx: CanvasRenderingContext2D): void {
    const u = this.uiScale;
    const s = this.handling.state;
    const list: { x: number; y: number; len: number }[] = [{ x: s.x, y: s.y, len: this.sim.fishLength }];
    for (const q of this.sim.predators) if (this.visible(q.x, q.y, q.length)) list.push({ x: q.x, y: q.y, len: q.length });
    for (const f of list) {
      const floor = this.sim.floorAt(f.x);
      const h = floor - f.y;
      const reach = 700 * u;
      if (h > reach || h < 0) continue;
      const t = 1 - h / reach;
      ctx.fillStyle = `rgba(0, 10, 20, ${0.3 * t * t})`;
      ctx.beginPath();
      ctx.ellipse(f.x, floor - 6 * u, f.len * (0.35 + 0.4 * (1 - t)), f.len * 0.06 * (0.6 + 0.6 * (1 - t)), 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** The player's fish: its colours are its health (vivid when healthy, grey and frayed when hurt). */
  private drawPlayer(ctx: CanvasRenderingContext2D, scale: number): void {
    const sim = this.sim;
    const h = Math.max(0, Math.min(1, sim.health));
    const step = sim.step;
    const vivid = Math.pow(h, 0.8);
    const recovering = sim.recovery > 0;
    const s = this.handling.state;
    const look: FishLook = {
      body: mixRgb(DULL, VIVID, vivid),
      belly: mixRgb('170,172,176', '255,220,170', vivid),
      edge: mixRgb(mixRgb('150,156,162', '255,228,195', vivid), '255,255,240', sim.burstReady ? 0.45 : 0),
      alpha: recovering ? 0.55 + 0.45 * Math.abs(Math.sin(this.time * 9)) : 1,
      width: 0.15,
      dorsal: 0.08 + 0.025 * step,
      pectoral: step >= 1 ? 0.14 + 0.025 * step : 0.08,
      tail: 0.22 + 0.05 * step,
      fray: Math.max(0, Math.min(1, (0.65 - h) / 0.65)),
      spots: step >= 2 ? Math.min(2, step - 1) : 0,
      spotRgb: mixRgb('170,170,175', '255,240,175', vivid),
      glow: step >= sim.topStep ? vivid : 0,
      eye: '16,18,28',
      eyeSize: 0.026,
    };
    // A soft glow around a healthy fish (the painted one stands out by its colours instead); during the
    // ending, the light gathers around it.
    const endGlow = this.ending ? this.ending.glow : 0;
    if (!this.painted || endGlow > 0) {
      const gr = sim.fishLength * (0.8 + 2.5 * endGlow);
      const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, gr);
      g.addColorStop(0, `rgba(${endGlow > 0 ? '255,245,215' : VIVID}, ${0.16 * vivid + 0.6 * endGlow})`);
      g.addColorStop(1, `rgba(${VIVID}, 0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(s.x, s.y, gr, 0, Math.PI * 2);
      ctx.fill();
    }

    const push = Math.hypot(sim.burstVx, sim.burstVy);
    if (push > 150 * scale) {
      const dirX = sim.burstVx / push;
      const dirY = sim.burstVy / push;
      const strength = Math.min(1, push / (sim.config.burstSpeed * scale));
      ctx.strokeStyle = `rgba(230, 245, 255, ${0.35 * strength})`;
      ctx.lineWidth = 1.5 * scale;
      for (let i = -1; i <= 1; i++) {
        const ox = -dirY * i * sim.fishLength * 0.08;
        const oy = dirX * i * sim.fishLength * 0.08;
        ctx.beginPath();
        ctx.moveTo(s.x + ox - dirX * sim.fishLength * 0.4, s.y + oy - dirY * sim.fishLength * 0.4);
        ctx.lineTo(s.x + ox - dirX * sim.fishLength * (0.4 + 1.2 * strength), s.y + oy - dirY * sim.fishLength * (0.4 + 1.2 * strength));
        ctx.stroke();
      }
    }
    const swim = Math.max(s.speedNorm, Math.min(1, push / (sim.config.burstSpeed * scale)));
    // Leaping: a faint, wobbling reflection in the water below.
    if (this.airborne || (this.ending && s.y < 0)) {
      const sy = this.surface(s.x);
      ctx.save();
      ctx.beginPath();
      ctx.rect(s.x - sim.fishLength * 3, sy, sim.fishLength * 6, 220 * scale);
      ctx.clip();
      // Mirrored about the waterline, squashed and faint, wobbling with the water.
      ctx.translate(Math.sin(this.time * 9) * 2 * scale, sy);
      ctx.scale(1, -0.65);
      ctx.translate(0, -sy);
      this.drawPlayerFish(ctx, swim, look, vivid, 0.2, scale);
      ctx.restore();
    }
    // Near the surface the fish catches the light: a glow on top of it.
    const depthBelow = s.y - this.surface(s.x);
    if (depthBelow > 0 && depthBelow < 300 * scale) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(ctx, s.x, s.y - sim.fishLength * 0.1, sim.fishLength * 0.7, '200,240,255', 0.18 * (1 - depthBelow / (300 * scale)) * (0.7 + 0.3 * Math.sin(this.time * 5 + s.x * 0.05)));
      ctx.restore();
    }
    this.drawPlayerFish(ctx, swim, look, vivid, 1, scale);
    this.drawUpgrades(ctx, swim, scale, look.alpha);
  }

  /**
   * Upgrades show on the fish itself (no HUD), each in its own place and shape (not only colour):
   * speed = pale streaks off the tail; curl = shell plates along the back; spike = a pale nose spike;
   * vitality = soft green dots on the flank; jaws = teeth at the mouth; menace = a dark band along the
   * back; shock = little sparks; barb = a barb on the tail. Plain boosts (swift, tough, growth) have no
   * mark. When an upgrade is ready (the next thing eaten decides it) a ring of small dabs circles the
   * fish; while curled a pale shell glints round it.
   */
  private drawUpgrades(ctx: CanvasRenderingContext2D, swim: number, scale: number, alpha: number): void {
    const sim = this.sim;
    const L = sim.fishLength;
    const lv = sim.levels;
    if (alpha <= 0.01) return;
    const { pts } = this.playerSpine(swim);
    const n = pts.length;
    // A point along the body (0 = nose, 1 = tail tip), the direction toward the tail, and "up" off the back.
    const at = (u: number): { x: number; y: number; tx: number; ty: number; nx: number; ny: number } => {
      const f = Math.max(0, Math.min(1, u)) * (n - 1);
      const i = Math.min(n - 2, Math.floor(f));
      const a = pts[i] as Point;
      const b = pts[i + 1] as Point;
      const t = f - i;
      let tx = b.x - a.x;
      let ty = b.y - a.y;
      const l = Math.hypot(tx, ty) || 1;
      tx /= l;
      ty /= l;
      let nx = -ty;
      let ny = tx;
      if (ny > 0) {
        nx = -nx;
        ny = -ny;
      }
      // Curled, "up" is away from the middle of the C.
      if (this.curlAmt > 0.5) {
        const mid = pts[Math.floor(n / 2)] as Point;
        const ox = a.x - (pts[0] as Point).x * 0.5 - mid.x * 0.5;
        const oy = a.y - (pts[0] as Point).y * 0.5 - mid.y * 0.5;
        if (ox * nx + oy * ny < 0) {
          nx = -nx;
          ny = -ny;
        }
      }
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx, ty, nx, ny };
    };
    ctx.save();
    ctx.globalAlpha *= alpha;
    const dot = (x: number, y: number, r: number, rgb: string, al: number): void => {
      ctx.fillStyle = `rgba(${rgb}, ${al})`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    };
    if (lv.speed > 0 && swim > 0.15 && this.curlAmt < 0.3) {
      const tail = at(1);
      ctx.strokeStyle = `rgba(${UPGRADE_RGB.speed}, ${0.5 * Math.min(1, swim)})`;
      ctx.lineWidth = Math.max(1, 1.6 * scale);
      ctx.lineCap = 'round';
      for (let k = 0; k < lv.speed; k++) {
        const off = (k - (lv.speed - 1) / 2) * L * 0.07;
        const len = L * (0.35 + 0.15 * k) * Math.min(1, swim);
        const sx = tail.x + tail.nx * off;
        const sy = tail.y + tail.ny * off;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + tail.tx * len, sy + tail.ty * len);
        ctx.stroke();
      }
    }
    if (lv.menace > 0) {
      ctx.strokeStyle = `rgba(${UPGRADE_RGB.menace}, 0.85)`;
      ctx.lineWidth = L * (0.02 + 0.008 * lv.menace);
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (let k = 0; k <= 8; k++) {
        const q = at(0.12 + 0.55 * (k / 8));
        const x = q.x + q.nx * L * 0.05;
        const y = q.y + q.ny * L * 0.05;
        if (k === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    if (lv.curl > 0) {
      const count = lv.curl * 2;
      for (let k = 0; k < count; k++) {
        const q = at(0.22 + (0.42 * k) / Math.max(1, count - 1));
        const r = L * 0.045;
        const x = q.x + q.nx * L * 0.085;
        const y = q.y + q.ny * L * 0.085;
        ctx.fillStyle = 'rgba(120, 52, 40, 0.92)';
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.2, r * 0.8, Math.atan2(q.ty, q.tx), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(${UPGRADE_RGB.curl}, 0.85)`;
        ctx.beginPath();
        ctx.ellipse(x + q.nx * r * 0.25, y + q.ny * r * 0.25, r * 0.7, r * 0.35, Math.atan2(q.ty, q.tx), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (lv.stab > 0 && this.curlAmt < 0.5) {
      const h = at(0);
      const len = sim.spikeLength;
      const w = L * 0.022;
      ctx.fillStyle = `rgba(${UPGRADE_RGB.stab}, 0.95)`;
      ctx.beginPath();
      ctx.moveTo(h.x + h.nx * w, h.y + h.ny * w);
      ctx.lineTo(h.x - h.tx * len, h.y - h.ty * len);
      ctx.lineTo(h.x - h.nx * w, h.y - h.ny * w);
      ctx.closePath();
      ctx.fill();
    }
    if (lv.jaws > 0) {
      const h = at(0.03);
      for (let k = 0; k < 2 + lv.jaws; k++) {
        const u = (k / (1 + lv.jaws)) * L * 0.07;
        const x = h.x + h.tx * u - h.nx * L * 0.015;
        const y = h.y + h.ty * u - h.ny * L * 0.015;
        ctx.fillStyle = `rgba(${UPGRADE_RGB.jaws}, 0.95)`;
        ctx.beginPath();
        ctx.moveTo(x - h.tx * L * 0.012, y - h.ty * L * 0.012);
        ctx.lineTo(x + h.tx * L * 0.012, y + h.ty * L * 0.012);
        ctx.lineTo(x - h.nx * L * 0.03, y - h.ny * L * 0.03);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (lv.barb > 0) {
      const t = at(0.86);
      const w = L * 0.03;
      const len = L * (0.08 + 0.03 * lv.barb);
      const bx = t.x + t.nx * L * 0.04;
      const by = t.y + t.ny * L * 0.04;
      ctx.fillStyle = `rgba(${UPGRADE_RGB.barb}, 0.95)`;
      ctx.beginPath();
      ctx.moveTo(bx - t.tx * w, by - t.ty * w);
      ctx.lineTo(bx + t.tx * w, by + t.ty * w);
      ctx.lineTo(bx + t.nx * len + t.tx * len * 0.6, by + t.ny * len + t.ty * len * 0.6);
      ctx.closePath();
      ctx.fill();
    }
    if (lv.vitality > 0) {
      const count = lv.vitality * 2;
      for (let k = 0; k < count; k++) {
        const q = at(0.28 + (0.34 * k) / Math.max(1, count - 1));
        dot(q.x - q.nx * L * 0.02, q.y - q.ny * L * 0.02, L * 0.026, UPGRADE_RGB.vitality, 0.55 + 0.35 * Math.sin(this.time * 2.2 + k * 1.3));
      }
    }
    if (lv.shock > 0) {
      // Little sparks that flick on and off along the body.
      for (let k = 0; k < 2 * lv.shock; k++) {
        const ph = Math.sin(this.time * 9 + k * 2.7);
        if (ph < 0.3) continue;
        const q = at(((k * 0.37 + this.time * 0.6) % 0.8) + 0.1);
        const side = k % 2 ? 1 : -1;
        const x = q.x + q.nx * L * 0.1 * side;
        const y = q.y + q.ny * L * 0.1 * side;
        ctx.strokeStyle = `rgba(${UPGRADE_RGB.shock}, ${ph})`;
        ctx.lineWidth = Math.max(1, 1.4 * scale);
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + L * 0.03, y - L * 0.02);
        ctx.lineTo(x + L * 0.01, y + L * 0.01);
        ctx.lineTo(x + L * 0.05, y);
        ctx.stroke();
      }
    }
    if (this.curlAmt > 0.05) {
      // The shell: a glinting ring round the curled fish.
      const mid = at(0.45);
      const c = { x: (pts[0] as Point).x * 0.5 + mid.x * 0.5, y: (pts[0] as Point).y * 0.5 + mid.y * 0.5 };
      ctx.strokeStyle = `rgba(255, 225, 200, ${0.5 * this.curlAmt})`;
      ctx.lineWidth = Math.max(1.5, L * 0.025);
      ctx.beginPath();
      ctx.arc(c.x, c.y, L * 0.42, this.time * 3, this.time * 3 + Math.PI * 1.3);
      ctx.stroke();
    }
    if (sim.primed) {
      const c = at(0.4);
      const ang = Math.atan2(-c.ty, -c.tx);
      const glow = 0.75 + 0.25 * Math.sin(this.time * 3);
      for (let k = 0; k < 8; k++) {
        const a = this.time * 0.9 + (k / 8) * Math.PI * 2;
        const ex = Math.cos(a) * L * 0.62;
        const ey = Math.sin(a) * L * 0.3;
        const x = c.x + ex * Math.cos(ang) - ey * Math.sin(ang);
        const y = c.y + ex * Math.sin(ang) + ey * Math.cos(ang);
        dot(x, y, L * (0.028 + 0.008 * Math.sin(a * 3)), '255,240,205', glow * (0.6 + 0.4 * Math.sin(a * 2 + this.time)));
      }
    }
    ctx.restore();
  }

  /**
   * The player's swimming spine, bent into a C (back outward, like a curled-up crab tucking in) as far
   * as the curl has gone.
   */
  private playerSpine(swim: number): { pts: Point[]; facing: number } {
    const sim = this.sim;
    const spine = this.fish.swimSpine(sim.fishLength, swim, this.painted ? this.paint.design('player').tailLen : 0.3);
    const e = this.curlAmt;
    if (e < 0.01) return spine;
    const pts = spine.pts;
    const h = pts[0] as Point;
    const n1 = pts[1] as Point;
    let dx = n1.x - h.x;
    let dy = n1.y - h.y;
    const dl = Math.hypot(dx, dy) || 1;
    dx /= dl;
    dy /= dl;
    // Curl toward the belly, so the back (and its plates) faces outward.
    let nx = -dy;
    let ny = dx;
    if (ny < 0) {
      nx = -nx;
      ny = -ny;
    }
    let total = 0;
    for (let i = 1; i < pts.length; i++) total += Math.hypot((pts[i] as Point).x - (pts[i - 1] as Point).x, (pts[i] as Point).y - (pts[i - 1] as Point).y);
    const R = total / (1.65 * Math.PI);
    let along = 0;
    const out: Point[] = [];
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) along += Math.hypot((pts[i] as Point).x - (pts[i - 1] as Point).x, (pts[i] as Point).y - (pts[i - 1] as Point).y);
      const th = along / R;
      const cx = h.x + dx * R * Math.sin(th) + nx * R * (1 - Math.cos(th));
      const cy = h.y + dy * R * Math.sin(th) + ny * R * (1 - Math.cos(th));
      const o = pts[i] as Point;
      out.push({ x: o.x + (cx - o.x) * e, y: o.y + (cy - o.y) * e });
    }
    return { pts: out, facing: spine.facing };
  }

  /** The player's fish body: painted (worn paint shows through as health drops) or the older drawing. */
  private drawPlayerFish(ctx: CanvasRenderingContext2D, swim: number, look: FishLook, vivid: number, alpha: number, scale: number): void {
    const sim = this.sim;
    if (!this.painted) {
      this.fish.draw(ctx, sim.fishLength, swim, { ...look, alpha: look.alpha * alpha }, scale, this.time);
      return;
    }
    const step = Math.min(sim.step, sim.topStep);
    const spine = this.playerSpine(swim);
    const a = look.alpha * alpha;
    if (vivid < 0.98) drawBent(ctx, this.paint.player(step, true), spine, a);
    drawBent(ctx, this.paint.player(step, false), spine, a * vivid);
  }

  private drawEffects(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      const t = r.age / r.duration;
      const e = 1 - (1 - t) * (1 - t);
      ctx.strokeStyle = `rgba(${r.rgb}, ${r.alpha * (1 - t)})`;
      ctx.lineWidth = r.width * (1 - 0.5 * t);
      ctx.beginPath();
      ctx.arc(r.x, r.y, Math.max(0.5, r.from + (r.to - r.from) * e), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const p of this.specks) {
      const t = p.age / p.duration;
      ctx.fillStyle = `rgba(${p.rgb}, ${0.85 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // --- Ending drawing --------------------------------------------------------------------------

  private drawStars(ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number): void {
    for (let i = 0; i < 140; i++) {
      const x = hash2(i, 1, 101) * w;
      const y = hash2(i, 1, 102) * h;
      const r = 0.5 + 1.2 * hash2(i, 1, 103);
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha * (0.3 + 0.6 * hash2(i, 1, 104)) * (0.8 + 0.2 * Math.sin(this.time * 2 + i))})`;
      ctx.fillRect(x, y, r, r);
    }
  }

  /** The whole planet: the ocean surface the fish leapt from is the top of this circle. */
  private drawPlanet(ctx: CanvasRenderingContext2D, alpha: number): void {
    const R = PLANET_UNITS * this.uiScale;
    const cx = this.endFishX;
    const cy = R;
    ctx.save();
    ctx.globalAlpha = alpha;
    const atmo = ctx.createRadialGradient(cx, cy, R * 0.98, cx, cy, R * 1.08);
    atmo.addColorStop(0, 'rgba(130, 200, 255, 0.55)');
    atmo.addColorStop(1, 'rgba(130, 200, 255, 0)');
    ctx.fillStyle = atmo;
    ctx.beginPath();
    ctx.arc(cx, cy, R * 1.08, 0, Math.PI * 2);
    ctx.fill();
    const sea = ctx.createRadialGradient(cx - R * 0.35, cy - R * 0.35, R * 0.1, cx, cy, R);
    sea.addColorStop(0, 'rgb(60, 140, 200)');
    sea.addColorStop(1, 'rgb(12, 40, 90)');
    ctx.fillStyle = sea;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    // Bare land (BREATHE will turn it green).
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.clip();
    for (let i = 0; i < 7; i++) {
      const a = hash2(i, 4, 111) * Math.PI * 2;
      const d = R * (0.2 + 0.6 * hash2(i, 4, 112));
      const lx = cx + Math.cos(a) * d;
      const ly = cy + Math.sin(a) * d;
      // Keep the land away from the top of the circle, where the fish leapt from open sea.
      if (ly < cy - R * 0.7) continue;
      ctx.fillStyle = `rgba(${hash2(i, 4, 113) < 0.5 ? '140,118,82' : '118,100,72'}, 0.95)`;
      ctx.beginPath();
      ctx.ellipse(lx, ly, R * (0.12 + 0.18 * hash2(i, 4, 114)), R * (0.08 + 0.12 * hash2(i, 4, 115)), a, 0, Math.PI * 2);
      ctx.fill();
    }
    // Night side.
    const shade = ctx.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    shade.addColorStop(0.45, 'rgba(0, 0, 10, 0)');
    shade.addColorStop(1, 'rgba(0, 0, 10, 0.6)');
    ctx.fillStyle = shade;
    ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.restore();
    ctx.restore();
  }

  private drawEndText(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const a = this.ending?.textAlpha ?? 0;
    const s = Math.max(0.8, this.uiScale);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = `rgba(230, 240, 250, ${0.8 * a})`;
    ctx.font = `${Math.round(22 * s)}px system-ui, sans-serif`;
    ctx.fillText('BREATHE', w / 2, h * 0.9);
    ctx.fillStyle = `rgba(230, 240, 250, ${0.45 * a})`;
    ctx.font = `${Math.round(13 * s)}px system-ui, sans-serif`;
    ctx.fillText('(placeholder: the next stage is not built yet)  ·  R to play HUNT again', w / 2, h * 0.9 + 24 * s);
    ctx.restore();
  }

  // --- Events and keys -------------------------------------------------------------------------

  private onEvent(e: HuntEvent, scale: number): void {
    const a = this.audio;
    switch (e.type) {
      case 'eat': {
        this.addRing(e.x, e.y, 0.35, 4 * scale, 22 * scale, 0.7, 1.5 * scale, '235,248,255');
        for (let i = 0; i < 5; i++) this.addSpeck(e.x, e.y, 60, 0.5, 1.5, '235,248,255', scale);
        if (this.time - this.lastEatSound > 0.05) {
          this.lastEatSound = this.time;
          a.playTone({ freq: 520 + Math.random() * 160, endFreq: 760, duration: 0.07, gain: 0.07 });
        }
        break;
      }
      case 'evolve': {
        this.glowFlash = 1;
        this.addRing(e.x, e.y, 1.1, 20 * scale, 300 * scale, 0.8, 4 * scale, '255,200,140');
        for (const [i, f] of [392, 523, 659].entries()) a.playTone({ freq: f, duration: 0.8, gain: 0.09, delay: i * 0.07 });
        break;
      }
      case 'top': {
        for (const [i, f] of [523, 659, 784, 1047].entries()) a.playTone({ freq: f, duration: 1.6, gain: 0.08, delay: 0.4 + i * 0.1 });
        break;
      }
      case 'bite': {
        this.hurt = 0.8;
        this.addRing(e.x, e.y, 0.5, 10 * scale, 90 * scale, 0.8, 3 * scale, '255,90,80');
        for (let i = 0; i < 8; i++) this.addSpeck(e.x, e.y, 110, 0.8, 2.2, '255,150,110', scale);
        a.playTone({ freq: 160, endFreq: 70, duration: 0.3, gain: 0.22, type: 'sawtooth' });
        break;
      }
      case 'regress': {
        this.hurt = 1;
        this.addRing(e.x, e.y, 1.0, 10 * scale, 200 * scale, 0.9, 4 * scale, '200,200,210');
        for (let i = 0; i < 24; i++) this.addSpeck(e.x, e.y, 160, 1.4, 2.8, '230,170,120', scale);
        a.playTone({ freq: 420, endFreq: 110, duration: 0.9, gain: 0.18, type: 'triangle' });
        break;
      }
      case 'burst': {
        const t = this.fish.tail;
        for (let i = 0; i < 6; i++) this.addSpeck(t.x, t.y, 90, 0.7, 2, '220,240,255', scale);
        for (let i = 0; i < 6; i++) this.addBubble(t.x, t.y, 1 + Math.random() * 2);
        a.playTone({ freq: 300, endFreq: 900, duration: 0.18, gain: 0.08, type: 'triangle' });
        break;
      }
      case 'burstReady': {
        const st = this.handling.state;
        this.addRing(st.x, st.y, 0.4, this.sim.fishLength * 0.3, this.sim.fishLength * 0.7, 0.35, 1.5 * scale, '255,235,200');
        a.playTone({ freq: 1200, duration: 0.05, gain: 0.03 });
        break;
      }
      case 'unlock': {
        const st = this.handling.state;
        this.addRing(st.x, st.y, 1.2, this.sim.fishLength * 0.3, this.sim.fishLength * 2.2, 0.7, 2.5 * scale, '255,235,200');
        this.addRing(st.x, st.y, 1.6, this.sim.fishLength * 0.2, this.sim.fishLength * 1.4, 0.5, 2 * scale, '255,235,200');
        break;
      }
      case 'primed': {
        const st = this.handling.state;
        this.addRing(st.x, st.y, 0.9, this.sim.fishLength * 0.4, this.sim.fishLength * 1.1, 0.5, 2 * scale, '255,240,205');
        a.playTone({ freq: 880, duration: 0.25, gain: 0.05 });
        a.playTone({ freq: 1320, duration: 0.35, gain: 0.04, delay: 0.08 });
        break;
      }
      case 'upgrade': {
        const st = this.handling.state;
        const rgb = UPGRADE_RGB[e.attribute];
        this.glowFlash = Math.max(this.glowFlash, 0.6);
        this.addRing(st.x, st.y, 1.0, this.sim.fishLength * 0.3, this.sim.fishLength * 1.8, 0.8, 3 * scale, rgb);
        for (let i = 0; i < 14; i++) this.addSpeck(st.x, st.y, 140, 0.9, 2.2, rgb, scale);
        const base = UPGRADE_PITCH[e.attribute];
        // A kill ability gets a darker, longer chord and a second, wider ring.
        const chord = e.kill ? [1, 1.2, 1.5, 2] : [1, 1.25, 1.5];
        for (const [i, k] of chord.entries()) a.playTone({ freq: base * k, duration: e.kill ? 0.9 : 0.5, gain: 0.08, delay: i * 0.07 });
        if (e.kill) this.addRing(st.x, st.y, 1.4, this.sim.fishLength * 0.5, this.sim.fishLength * 3, 0.6, 2.5 * scale, rgb);
        break;
      }
      case 'stab': {
        // A wound: a small ring and a few specks; a kill: a big ring, many specks and a low thud.
        this.addRing(e.x, e.y, e.killed ? 0.9 : 0.45, 6 * scale, (e.killed ? 160 : 70) * scale, 0.9, 3 * scale, '255,235,215');
        for (let i = 0; i < (e.killed ? 22 : 9); i++) this.addSpeck(e.x, e.y, e.killed ? 200 : 130, 0.8, 2.4, '230,90,80', scale);
        a.playTone({ freq: 620, endFreq: 220, duration: 0.18, gain: 0.14, type: 'square' });
        if (e.killed) a.playTone({ freq: 180, endFreq: 60, duration: 0.6, gain: 0.14, type: 'triangle', delay: 0.05 });
        break;
      }
      case 'barb': {
        this.addRing(e.x, e.y, 0.6, 4 * scale, 70 * scale, 0.8, 2 * scale, UPGRADE_RGB.barb);
        for (let i = 0; i < 10; i++) this.addSpeck(e.x, e.y, 140, 0.6, 2, '230,90,80', scale);
        a.playTone({ freq: 900, endFreq: 300, duration: 0.12, gain: 0.1, type: 'square' });
        break;
      }
      case 'curl': {
        const st = this.handling.state;
        this.addRing(st.x, st.y, 0.4, this.sim.fishLength * 0.2, this.sim.fishLength * 0.6, 0.6, 2 * scale, UPGRADE_RGB.curl);
        a.playTone({ freq: 260, endFreq: 180, duration: 0.15, gain: 0.1, type: 'triangle' });
        break;
      }
      case 'curlReady': {
        a.playTone({ freq: 700, duration: 0.05, gain: 0.03 });
        break;
      }
      case 'block': {
        this.addRing(e.x, e.y, 0.35, 6 * scale, 50 * scale, 0.9, 2.5 * scale, '255,235,210');
        for (let i = 0; i < 8; i++) this.addSpeck(e.x, e.y, 160, 0.4, 1.8, '255,235,210', scale);
        a.playTone({ freq: 1500, endFreq: 1100, duration: 0.1, gain: 0.08, type: 'square' });
        break;
      }
      case 'nip': {
        for (let i = 0; i < 4; i++) this.addSpeck(e.x, e.y, 70, 0.4, 1.6, '255,150,110', scale);
        break;
      }
      case 'windup': {
        if (!this.visible(e.x, e.y, 100 * scale)) break;
        a.playTone({ freq: 70, endFreq: 95, duration: this.sim.config.lungeWindup, gain: 0.12, type: 'sawtooth' });
        break;
      }
      case 'lunge': {
        if (!this.visible(e.x, e.y, 100 * scale)) break;
        a.playTone({ freq: 240, endFreq: 90, duration: 0.35, gain: 0.1, type: 'triangle' });
        break;
      }
    }
  }

  private addRing(x: number, y: number, duration: number, from: number, to: number, alpha: number, width: number, rgb: string): void {
    this.rings.push({ x, y, age: 0, duration, from, to, alpha, width, rgb });
  }

  private addSpeck(x: number, y: number, speed: number, duration: number, size: number, rgb: string, scale: number): void {
    const ang = Math.random() * Math.PI * 2;
    const sp = (0.3 + 0.7 * Math.random()) * speed * scale;
    this.specks.push({ x, y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, age: 0, duration, size: (0.6 + 0.8 * Math.random()) * size * scale, rgb, falls: false });
  }

  private onKey(e: KeyboardEvent): void {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (e.key.toLowerCase()) {
      case 'r': {
        const y = this.sim.startY;
        this.handling.reset(this.handling.state.x, y);
        this.sim.reset(this.handling.state.x, y);
        this.zoom = 1;
        this.rings = [];
        this.specks = [];
        this.bubbles = [];
        this.airborne = false;
        this.sinceSplash = 99;
        this.ending = null;
        this.autoEnd = false;
        this.idleFor = 0;
        this.predatorBodies.clear();
        this.trails.clear();
        this.playerTrail.clear();
        this.camY = y;
        this.fish.reset(this.handling.state.x, y, 0, this.sim.fishLength);
        break;
      }
      case 'g':
        this.showDebug = !this.showDebug;
        break;
      case 'm':
        this.showMarker = !this.showMarker;
        break;
      case 'p':
        this.painted = !this.painted;
        break;
    }
  }

  private drawDebug(ctx: CanvasRenderingContext2D, h: number): void {
    const sim = this.sim;
    const lines = [
      `HUNT · step ${sim.step}/${sim.topStep} · food ${sim.food}/${sim.foodNeeded === Infinity ? '-' : sim.foodNeeded} · health ${sim.health.toFixed(2)}${sim.recovery > 0 ? ` · recovering ${sim.recovery.toFixed(1)}s` : ''}${this.airborne ? ' · LEAPING' : ''}`,
      `burst ${sim.hasBurst ? (sim.burstReady ? 'ready' : sim.burstCooldown.toFixed(1) + 's') : 'not learned'} · idle ${this.idleFor > IDLE_AFTER ? this.idleKind : '-'} · prey ${sim.prey.filter((p) => !p.eaten).length} · predators ${sim.predators.map((q) => q.state).join(', ')} · zoom ${this.zoom.toFixed(2)} · detail ${this.quality.toFixed(2)}`,
    ];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    lines.forEach((line, i) => ctx.fillText(line, 12, h - 48 + i * 16));
  }
}
