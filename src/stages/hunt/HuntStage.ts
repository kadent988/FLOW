import type { AudioManager } from '../../core/audio/AudioManager.js';
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import { AirField, type Body } from '../origin/AirField.js';
import type { CameraSettings } from '../origin/OriginStage.js';
import type { PlayableStage, StageId } from '../Stage.js';
import { FishBody, mixRgb, type FishLook } from './FishRenderer.js';
import { HuntEnding, PLANET_UNITS } from './HuntEnding.js';
import { HuntSim, type HuntEvent, type Predator, type Prey } from './HuntSim.js';
import { IDLE_KINDS, ballistic, idleTarget, leapSpeed, type IdleKind } from './Motion.js';

/**
 * HUNT (Phase 3): the player is a fish in an endless ocean, seen from the side. The surface is at
 * the top (leap out and fall back in) and the seabed at the bottom (coral, kelp, sand). Hunt small
 * schooling prey to evolve; avoid predators that stalk, wind up and lunge; health is the fish's
 * vibrancy. Rules live in HuntSim; this class draws, plays sounds, moves the camera, and handles the
 * leap, the idle swimming and the ending.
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

type View = { x0: number; x1: number; y0: number; y1: number };

function hash2(ix: number, iy: number, k: number): number {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(k, 2147483647)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const ZOOM_EXPONENT = 0.7;
const ZOOM_RATE = 0.8;
/** Gravity in the air (screen units per second squared), and the smallest hop when breaking the surface. */
const GRAVITY = 2600;
const MIN_HOP = 260;
/** The mouse must be left alone this long before the fish starts swimming idly; each idle pattern lasts this long. */
const IDLE_AFTER = 1.5;
const IDLE_SPELL = 7;

const VIVID = '255,150,70';
const DULL = '112,120,130';
const CORAL = ['230,110,140', '240,150,80', '170,110,210', '230,200,95', '120,200,190'];

export class HuntStage implements PlayableStage {
  static readonly help: string[] = [
    'Swim into small fish to eat them and evolve. Predators wind up, then lunge in a straight line: swerve.',
    'After the first evolution: <b>left click</b> = burst (the outline brightens when it is ready). Swim up through the surface to leap.',
    'At the top step: leap out of the water and click in mid-air.',
    '<b>R</b> restart · <b>G</b> debug text · <b>M</b> pointer marker',
  ];
  readonly handling: HandlingModel;
  readonly sim: HuntSim;
  nextStage: StageId | null = null;

  private camX = 0;
  private camY = 0;
  private zoom = 1;
  private uiScale = 1;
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
  private keyHandler = (e: KeyboardEvent): void => this.onKey(e);

  /** Leaping: the fish follows a ballistic arc until it falls back into the water. */
  private airborne = false;
  private airVx = 0;
  private airVy = 0;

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
    window.addEventListener('keydown', this.keyHandler);
    this.audio.playMusic('hunt');
  }

  dispose(): void {
    window.removeEventListener('keydown', this.keyHandler);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.uiScale = Math.min(width, height) / 1000;
    this.handling.scale = this.uiScale / Math.max(this.zoom, 0.05);
    this.sim.resize(width, height, this.uiScale);
  }

  // --- Update ---------------------------------------------------------------------------------

  update(dt: number): void {
    this.time += dt;
    const scale = this.uiScale;
    const sim = this.sim;
    const c = sim.config;
    if (this.ending) {
      this.ending.update(dt);
      this.zoom = this.endZoom * this.ending.zoomFactor();
    } else {
      const targetZoom = Math.pow(1 / (1 + c.lengthPerStep * sim.step), ZOOM_EXPONENT);
      this.zoom += (targetZoom - this.zoom) * (1 - Math.exp(-ZOOM_RATE * dt));
    }
    sim.viewZoom = Math.max(this.zoom, 0.05);
    const worldScale = this.uiScale / Math.max(this.zoom, 0.05); // pixels per unit, as seen on screen
    this.handling.scale = worldScale;
    const s = this.handling.state;

    // Left mouse button: pressed this frame?
    const down = this.input.isDown(0);
    const pressed = down && !this.leftWasDown;
    this.leftWasDown = down;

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
      if (pressed && sim.step >= sim.topStep) this.startEnding();
      else if (s.y >= 0 && body.vy > 0) this.splashDown();
    } else {
      // Normal swimming: steer to the pointer, or idle when the mouse has been left alone.
      let tx = this.camX + (this.input.x - this.width / 2) / this.zoom;
      let ty = this.camY + (this.input.y - this.height / 2) / this.zoom;
      if (this.idleFor > IDLE_AFTER) {
        const t = idleTarget(this.idleKind, this.idleX, this.idleY, this.idleT, this.idleDir, worldScale);
        tx = t.x;
        ty = t.y;
      }
      this.handling.update(dt, tx, ty);
      if (pressed) sim.requestBurst(s.heading);
      // The burst is pushed on top of the handling's own movement.
      s.x += sim.burstVx * dt;
      s.y += sim.burstVy * dt;
      vx = s.vx + sim.burstVx;
      vy = s.vy + sim.burstVy;
      // The seabed stops the fish.
      const floor = sim.depth - sim.fishLength * 0.2;
      if (s.y > floor) {
        s.y = floor;
        if (s.vy > 0) s.vy = 0;
      }
      // Breaking the surface: a leap.
      if (s.y < 0) this.leap(vx, vy, worldScale);
    }

    const maxV = this.handling.params.maxSpeed * worldScale;
    sim.update(dt, { x: s.x, y: s.y, vx, vy, speedNorm: Math.min(1.5, Math.hypot(vx, vy) / maxV), heading: s.heading });
    for (const e of sim.drainEvents()) this.onEvent(e, scale);

    const burst = Math.hypot(sim.burstVx, sim.burstVy) / (maxV || 1);
    const beat = this.ending ? 2 : this.airborne ? 10 : 3 + 12 * Math.min(1, s.speedNorm) + 18 * Math.min(1, burst);
    this.fish.update(s.x, s.y, s.heading, sim.fishLength, beat, dt);
    this.updatePredatorBodies(dt, scale);
    this.updateEffects(dt, worldScale);
    this.updateCamera(dt, s.x, s.y);

    // Plankton is pushed aside by everything that swims, so fish leave wakes.
    const bodies: Body[] = [{ x: s.x, y: s.y, radius: sim.fishLength * 0.18, vx, vy }];
    for (const q of sim.predators) bodies.push({ x: q.x, y: q.y, radius: q.length * 0.15, vx: Math.cos(q.heading) * q.speed, vy: Math.sin(q.heading) * q.speed });
    this.plankton.update(dt, { cx: this.camX, cy: this.camY, halfW: this.width / 2 / this.zoom, halfH: this.height / 2 / this.zoom }, bodies, worldScale);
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
    s.y = Math.min(s.y, -1);
    this.splash(s.x, Math.hypot(vx, vy) / worldScale);
  }

  private splashDown(): void {
    const s = this.handling.state;
    this.airborne = false;
    s.y = 1;
    // Some speed is lost hitting the water; the handling carries on from there.
    s.vx = this.airVx * 0.6;
    s.vy = this.airVy * 0.35;
    this.splash(s.x, Math.hypot(this.airVx, this.airVy) / this.handling.scale);
  }

  private splash(x: number, speedUnits: number): void {
    const scale = this.uiScale;
    const strength = Math.min(1, speedUnits / 900);
    for (let i = 0; i < 10 + 18 * strength; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.6;
      const sp = (150 + 400 * strength * Math.random()) * scale;
      this.specks.push({ x, y: -2, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, duration: 1.1, size: (1.5 + 2 * Math.random()) * scale, rgb: '225,245,255', falls: true });
    }
    for (let i = 0; i < 8; i++) this.addBubble(x + (Math.random() - 0.5) * 40 * scale, 20 * scale + Math.random() * 40 * scale, 1.5 + Math.random() * 3);
    this.addRing(x, 0, 0.6, 6 * scale, 70 * scale * (0.5 + strength), 0.6, 2 * scale, '225,245,255');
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
        body = new FishBody(q.x, q.y, q.heading, q.length);
        this.predatorBodies.set(q.id, body);
      }
      const beat = q.state === 'lunge' ? 14 : q.state === 'windup' ? 1 : 3 + q.speed / (60 * scale);
      body.update(q.x, q.y, q.heading, q.length, beat, dt);
    }
    for (const id of [...this.predatorBodies.keys()]) if (!live.has(id)) this.predatorBodies.delete(id);
  }

  private updateEffects(dt: number, worldScale: number): void {
    for (const r of this.rings) r.age += dt;
    this.rings = this.rings.filter((r) => r.age < r.duration);
    const g = GRAVITY * worldScale;
    for (const p of this.specks) {
      p.age += dt;
      if (p.falls && p.y < 0) p.vy += g * dt;
      else {
        p.vx *= Math.exp(-2 * dt);
        p.vy *= Math.exp(-2 * dt);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.specks = this.specks.filter((p) => p.age < p.duration && !(p.falls && p.y > 4 && p.vy > 0));
    this.hurt = Math.max(0, this.hurt - dt * 2);
    this.glowFlash = Math.max(0, this.glowFlash - dt * 1.2);

    // Bubbles: drifting up from the seabed and from the fish, popping at the surface.
    const halfW = this.width / 2 / this.zoom;
    if (!this.ending && Math.random() < dt * 7) {
      // Seabed vents are fixed places, so bubbles rise in columns.
      const cell = 260 * this.uiScale;
      const cx = Math.floor((this.camX - halfW + Math.random() * halfW * 2) / cell);
      if (hash2(cx, 7, 3) < 0.4) this.addBubble((cx + 0.5) * cell + (Math.random() - 0.5) * 12 * this.uiScale, this.sim.depth - 30 * this.uiScale, 1 + Math.random() * 3);
    }
    if (!this.airborne && !this.ending && Math.random() < dt * 0.4) {
      const s = this.handling.state;
      for (let i = 0; i < 2; i++) this.addBubble(s.x + Math.cos(s.heading) * this.sim.fishLength * 0.1, s.y, 1 + Math.random() * 1.5);
    }
    for (const b of this.bubbles) {
      b.vy = Math.max(b.vy - 40 * this.uiScale * dt, -(70 + 25 * b.r / this.uiScale) * this.uiScale);
      b.y += b.vy * dt;
      b.x += Math.sin(this.time * 3 + b.phase) * 12 * this.uiScale * dt;
    }
    this.bubbles = this.bubbles.filter((b) => b.y > 0 && Math.abs(b.x - this.camX) < halfW * 2);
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
      this.camY = this.endFishY + (R - this.endFishY) * k;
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
    if (planet < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - planet;
      this.drawSky(ctx, view);
      this.drawWater(ctx, view);
      this.drawFarLayer(ctx, view);
      this.drawSeabed(ctx, view);
      this.drawKelp(ctx, view, 1, 1);
      this.drawCoral(ctx, view);
      ctx.restore();
    }
    if (planet > 0) this.drawPlanet(ctx, planet);

    if (planet < 0.6) {
      ctx.save();
      ctx.globalAlpha = 1 - planet / 0.6;
      this.drawPlankton(ctx, scale);
      this.drawBubbles(ctx);
      for (const p of this.sim.prey) if (this.visible(p.x, p.y, p.length * 2)) this.drawPrey(ctx, p);
      for (const q of this.sim.predators) if (this.visible(q.x, q.y, q.length * 1.5)) this.drawPredator(ctx, q, scale);
      this.drawSurface(ctx, view);
      ctx.restore();
    }
    this.drawPlayer(ctx, scale);
    this.drawEffects(ctx);
    ctx.restore();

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

  private drawSky(ctx: CanvasRenderingContext2D, v: View): void {
    if (v.y0 >= 0) return;
    const g = ctx.createLinearGradient(0, v.y0, 0, 0);
    g.addColorStop(0, 'rgb(120, 180, 225)');
    g.addColorStop(1, 'rgb(210, 235, 245)');
    ctx.fillStyle = g;
    ctx.fillRect(v.x0, v.y0, v.x1 - v.x0, -v.y0);
    // The sun, stronger once the fish has reached the top step.
    const top = this.sim.step >= this.sim.topStep;
    const sx = this.camX + (v.x1 - v.x0) * 0.25;
    const sy = Math.min(-60 * this.uiScale, v.y0 + (v.y1 - v.y0) * 0.12);
    const r = (top ? 260 : 160) * this.uiScale;
    const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
    sg.addColorStop(0, `rgba(255, 250, 225, ${top ? 0.95 : 0.7})`);
    sg.addColorStop(0.25, `rgba(255, 240, 200, ${top ? 0.5 : 0.3})`);
    sg.addColorStop(1, 'rgba(255, 240, 200, 0)');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Water: lighter near the surface, deep blue below, with slanting shafts of light from above. */
  private drawWater(ctx: CanvasRenderingContext2D, v: View): void {
    const depth = this.sim.depth;
    const top = Math.max(0, v.y0);
    const bottom = Math.min(depth + 400 * this.uiScale, v.y1);
    if (bottom <= top) return;
    const g = ctx.createLinearGradient(0, 0, 0, depth);
    g.addColorStop(0, 'rgb(46, 140, 170)');
    g.addColorStop(0.25, 'rgb(20, 85, 125)');
    g.addColorStop(0.6, 'rgb(9, 45, 80)');
    g.addColorStop(1, 'rgb(4, 20, 42)');
    ctx.fillStyle = g;
    ctx.fillRect(v.x0, top, v.x1 - v.x0, bottom - top);

    // Light shafts: anchored to the surface, swaying slowly; stronger at the top step.
    const shaftStrength = this.sim.step >= this.sim.topStep ? 0.12 : 0.07;
    const cell = 220 * this.uiScale;
    const i0 = Math.floor((v.x0 - depth * 0.4) / cell);
    const i1 = Math.ceil(v.x1 / cell);
    for (let i = i0; i <= i1; i++) {
      if (hash2(i, 3, 41) < 0.45) continue;
      const x = (i + hash2(i, 3, 42)) * cell + Math.sin(this.time * 0.25 + i) * 30 * this.uiScale;
      const w = (20 + 60 * hash2(i, 3, 43)) * this.uiScale;
      const len = depth * (0.35 + 0.35 * hash2(i, 3, 44));
      const slant = len * 0.35;
      const a = shaftStrength * (0.6 + 0.4 * Math.sin(this.time * 0.6 + i * 2));
      const lg = ctx.createLinearGradient(0, 0, 0, len);
      lg.addColorStop(0, `rgba(200, 240, 255, ${a})`);
      lg.addColorStop(1, 'rgba(200, 240, 255, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + w, 0);
      ctx.lineTo(x + w * 2.2 + slant, len);
      ctx.lineTo(x + slant, len);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** Distant reef and rocks near the seabed, moving more slowly than the foreground (parallax). */
  private drawFarLayer(ctx: CanvasRenderingContext2D, v: View): void {
    const depth = this.sim.depth;
    if (v.y1 < depth * 0.5) return;
    const p = 0.5;
    const shift = this.camX * (1 - p);
    ctx.fillStyle = 'rgba(8, 36, 58, 0.85)';
    const cell = 300 * this.uiScale;
    const i0 = Math.floor((v.x0 - shift) / cell) - 1;
    const i1 = Math.ceil((v.x1 - shift) / cell) + 1;
    ctx.beginPath();
    ctx.moveTo(v.x0 - cell, depth + 500 * this.uiScale);
    for (let i = i0; i <= i1; i++) {
      const x = i * cell + shift;
      const h = (80 + 220 * hash2(i, 9, 51)) * this.uiScale;
      ctx.lineTo(x, depth - h);
      ctx.lineTo(x + cell * 0.5, depth - h * (0.6 + 0.4 * hash2(i, 9, 52)));
    }
    ctx.lineTo(v.x1 + cell, depth + 500 * this.uiScale);
    ctx.closePath();
    ctx.fill();
    this.drawKelp(ctx, v, p, 0.45);
  }

  private sandTop(x: number): number {
    const u = this.uiScale;
    return this.sim.depth - (35 + 14 * Math.sin(x / (170 * u)) + 9 * Math.sin(x / (61 * u) + 2)) * u;
  }

  private drawSeabed(ctx: CanvasRenderingContext2D, v: View): void {
    const depth = this.sim.depth;
    if (v.y1 < depth - 80 * this.uiScale) return;
    const step = 20 * this.uiScale;
    const g = ctx.createLinearGradient(0, depth - 60 * this.uiScale, 0, depth + 300 * this.uiScale);
    g.addColorStop(0, 'rgb(96, 88, 66)');
    g.addColorStop(1, 'rgb(28, 26, 22)');
    ctx.fillStyle = g;
    ctx.beginPath();
    const start = Math.floor(v.x0 / step) * step - step;
    ctx.moveTo(start, v.y1 + 10);
    for (let x = start; x <= v.x1 + step; x += step) ctx.lineTo(x, this.sandTop(x));
    ctx.lineTo(v.x1 + step, v.y1 + 10);
    ctx.closePath();
    ctx.fill();
    // Pebbles.
    const cell = 50 * this.uiScale;
    for (let i = Math.floor(v.x0 / cell); i <= Math.ceil(v.x1 / cell); i++) {
      if (hash2(i, 5, 61) < 0.6) continue;
      const x = (i + hash2(i, 5, 62)) * cell;
      const r = (3 + 7 * hash2(i, 5, 63)) * this.uiScale;
      ctx.fillStyle = `rgba(${hash2(i, 5, 64) < 0.5 ? '70,66,58' : '120,112,90'}, 0.9)`;
      ctx.beginPath();
      ctx.ellipse(x, this.sandTop(x) + r * 0.4, r, r * 0.6, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /** Kelp stalks rising from the seabed, swaying. `parallax` < 1 draws a distant, dimmer layer. */
  private drawKelp(ctx: CanvasRenderingContext2D, v: View, parallax: number, alpha: number): void {
    const depth = this.sim.depth;
    const u = this.uiScale;
    const shift = this.camX * (1 - parallax);
    const far = parallax < 1;
    const cell = (far ? 140 : 110) * u;
    const i0 = Math.floor((v.x0 - shift) / cell) - 1;
    const i1 = Math.ceil((v.x1 - shift) / cell) + 1;
    const k = far ? 71 : 72;
    for (let i = i0; i <= i1; i++) {
      if (hash2(i, 1, k) < (far ? 0.55 : 0.68)) continue;
      const baseX = (i + hash2(i, 1, k + 1)) * cell + shift;
      const height = depth * (0.25 + 0.45 * hash2(i, 1, k + 2));
      const baseY = far ? depth - 40 * u : this.sandTop(baseX);
      if (baseY - height > v.y1 || baseY < v.y0) continue;
      const segs = 12;
      const seed = hash2(i, 1, k + 3) * 6.28;
      const pts: { x: number; y: number }[] = [];
      for (let j = 0; j <= segs; j++) {
        const f = j / segs;
        const sway = Math.sin(this.time * 0.7 + seed + f * 2.2) * 40 * u * f * f + Math.sin(this.time * 1.7 + seed) * 6 * u * f;
        pts.push({ x: baseX + sway, y: baseY - height * f });
      }
      const col = far ? '10,48,52' : mixRgb('40,120,70', '70,140,60', hash2(i, 1, k + 4));
      ctx.strokeStyle = `rgba(${col}, ${alpha})`;
      ctx.lineWidth = (far ? 5 : 6) * u;
      ctx.lineCap = 'round';
      ctx.beginPath();
      pts.forEach((p, j) => (j === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      // Leaves along the stalk, alternating sides.
      ctx.fillStyle = `rgba(${col}, ${alpha * 0.9})`;
      for (let j = 2; j < segs; j += 1) {
        const p = pts[j] as { x: number; y: number };
        const side = j % 2 === 0 ? 1 : -1;
        const lean = Math.sin(this.time * 0.9 + seed + j) * 0.3;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(side * (0.9 + lean));
        ctx.beginPath();
        ctx.ellipse(0, -12 * u, 5 * u, 14 * u, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  /** Coral on the seabed: branching coral, sea fans, round brain coral and anemones. */
  private drawCoral(ctx: CanvasRenderingContext2D, v: View): void {
    const u = this.uiScale;
    if (v.y1 < this.sim.depth - 400 * u) return;
    const cell = 150 * u;
    for (let i = Math.floor(v.x0 / cell) - 1; i <= Math.ceil(v.x1 / cell) + 1; i++) {
      if (hash2(i, 2, 81) < 0.35) continue;
      const x = (i + hash2(i, 2, 82)) * cell;
      const y = this.sandTop(x);
      const col = CORAL[Math.floor(hash2(i, 2, 83) * CORAL.length)] ?? '230,110,140';
      const size = (40 + 60 * hash2(i, 2, 84)) * u;
      const kind = Math.floor(hash2(i, 2, 85) * 4);
      ctx.save();
      ctx.translate(x, y);
      if (kind === 0) this.branchCoral(ctx, size, col, i);
      else if (kind === 1) this.fanCoral(ctx, size, col, i);
      else if (kind === 2) this.brainCoral(ctx, size * 0.5, col);
      else this.anemone(ctx, size * 0.6, col, i);
      ctx.restore();
    }
  }

  private branchCoral(ctx: CanvasRenderingContext2D, size: number, col: string, seed: number): void {
    ctx.strokeStyle = `rgba(${col}, 0.9)`;
    ctx.lineCap = 'round';
    const branch = (len: number, angle: number, depth: number, k: number): void => {
      ctx.lineWidth = Math.max(1, len * 0.16);
      const sway = Math.sin(this.time * 0.8 + seed + k) * 0.04;
      ctx.rotate(angle + sway);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -len);
      ctx.stroke();
      ctx.translate(0, -len);
      if (depth > 0) {
        for (const [j, a] of [-0.5, 0.45].entries()) {
          ctx.save();
          branch(len * (0.65 + 0.15 * hash2(seed, k, j + 90)), a, depth - 1, k * 2 + j + 1);
          ctx.restore();
        }
      } else {
        ctx.fillStyle = `rgba(${mixRgb(col, '255,255,255', 0.3)}, 0.9)`;
        ctx.beginPath();
        ctx.arc(0, 0, len * 0.18, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    branch(size * 0.4, 0, 3, 1);
  }

  private fanCoral(ctx: CanvasRenderingContext2D, size: number, col: string, seed: number): void {
    ctx.rotate(Math.sin(this.time * 0.6 + seed) * 0.05);
    ctx.fillStyle = `rgba(${col}, 0.45)`;
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.55, size * 0.55, size * 0.55, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(size * 0.05, 0);
    ctx.lineTo(-size * 0.05, 0);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = `rgba(${col}, 0.9)`;
    ctx.lineWidth = Math.max(1, size * 0.025);
    for (let k = 0; k <= 8; k++) {
      const a = Math.PI + (k / 8) * Math.PI;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * size * 0.55, -size * 0.55 + Math.sin(a) * size * 0.55);
      ctx.stroke();
    }
  }

  private brainCoral(ctx: CanvasRenderingContext2D, r: number, col: string): void {
    ctx.fillStyle = `rgba(${col}, 0.85)`;
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.6, r, r * 0.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(${mixRgb(col, '0,0,0', 0.35)}, 0.7)`;
    ctx.lineWidth = Math.max(1, r * 0.06);
    for (let k = -2; k <= 2; k++) {
      ctx.beginPath();
      for (let j = 0; j <= 20; j++) {
        const sx = -1 + j / 10;
        const x = sx * r * 0.85 * Math.sqrt(Math.max(0, 1 - (k / 3) ** 2));
        const y = -r * 0.6 + (k / 3) * r * 0.6 + Math.sin(sx * 9 + k) * r * 0.06;
        if (j === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }

  private anemone(ctx: CanvasRenderingContext2D, size: number, col: string, seed: number): void {
    ctx.strokeStyle = `rgba(${col}, 0.85)`;
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, size * 0.08);
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k / 8 - 0.5) * 1.8;
      const sway = Math.sin(this.time * 1.3 + seed + k * 0.7) * size * 0.15;
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.2);
      ctx.quadraticCurveTo(Math.cos(a) * size * 0.5 + sway, -size * 0.2 + Math.sin(a) * size * 0.5, Math.cos(a) * size + sway * 1.5, -size * 0.2 + Math.sin(a) * size);
      ctx.stroke();
    }
    ctx.fillStyle = `rgba(${mixRgb(col, '0,0,0', 0.3)}, 0.9)`;
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.1, size * 0.25, size * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawPlankton(ctx: CanvasRenderingContext2D, scale: number): void {
    // Only under water (the field covers the whole view).
    const v = this.viewRect();
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x0, 0, v.x1 - v.x0, this.sim.depth);
    ctx.clip();
    this.plankton.draw(ctx, scale);
    ctx.restore();
  }

  private drawBubbles(ctx: CanvasRenderingContext2D): void {
    for (const b of this.bubbles) {
      if (!this.visible(b.x, b.y, b.r * 2)) continue;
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

  /** The surface: a bright, gently moving waterline, with a pale band just under it. */
  private drawSurface(ctx: CanvasRenderingContext2D, v: View): void {
    if (v.y0 > 40 * this.uiScale) return;
    const u = this.uiScale;
    const wave = (x: number): number => Math.sin(x / (90 * u) + this.time * 1.4) * 4 * u + Math.sin(x / (37 * u) - this.time * 2.1) * 2 * u;
    const step = 12 * u;
    const start = Math.floor(v.x0 / step) * step - step;
    const g = ctx.createLinearGradient(0, 0, 0, 40 * u);
    g.addColorStop(0, 'rgba(210, 245, 255, 0.35)');
    g.addColorStop(1, 'rgba(210, 245, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(start, 40 * u);
    for (let x = start; x <= v.x1 + step; x += step) ctx.lineTo(x, wave(x));
    ctx.lineTo(v.x1 + step, 40 * u);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(235, 252, 255, 0.85)';
    ctx.lineWidth = 2 * u;
    ctx.beginPath();
    ctx.moveTo(start, wave(start));
    for (let x = start + step; x <= v.x1 + step; x += step) ctx.lineTo(x, wave(x));
    ctx.stroke();
  }

  private drawPrey(ctx: CanvasRenderingContext2D, p: Prey): void {
    const L = p.length;
    const a = Math.atan2(p.vy, p.vx);
    const flip = Math.cos(a) < 0 ? -1 : 1;
    const shimmer = 0.75 + 0.25 * Math.sin(this.time * 6 + p.id * 1.3);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(a);
    ctx.scale(1, flip); // keep the back on top
    ctx.globalAlpha *= p.alpha;
    const wag = Math.sin(this.time * (8 + Math.hypot(p.vx, p.vy) / 40) + p.id) * L * 0.08;
    ctx.fillStyle = `rgba(${Math.round(190 * shimmer + 40)}, ${Math.round(215 * shimmer + 30)}, 240, 0.92)`;
    ctx.beginPath();
    ctx.ellipse(0, 0, L * 0.5, L * 0.17, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-L * 0.42, 0);
    ctx.lineTo(-L * 0.72, -L * 0.18 + wag);
    ctx.lineTo(-L * 0.72, L * 0.18 + wag);
    ctx.closePath();
    ctx.fill();
    // A darker back stripe so they read against bright water.
    ctx.fillStyle = 'rgba(60, 90, 120, 0.5)';
    ctx.beginPath();
    ctx.ellipse(0, -L * 0.07, L * 0.42, L * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawPredator(ctx: CanvasRenderingContext2D, q: Predator, scale: number): void {
    const body = this.predatorBodies.get(q.id);
    if (!body) return;
    const hunting = q.state === 'stalk' || q.state === 'windup' || q.state === 'lunge';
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
    body.draw(ctx, q.length, q.state === 'lunge' ? 1 : q.speed / (this.sim.config.predatorStalkSpeed * scale), look, scale, this.time);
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
    // A soft glow around a healthy fish; during the ending, the light gathers around it.
    const endGlow = this.ending ? this.ending.glow : 0;
    const gr = sim.fishLength * (0.8 + 2.5 * endGlow);
    const g = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, gr);
    g.addColorStop(0, `rgba(${endGlow > 0 ? '255,245,215' : VIVID}, ${0.16 * vivid + 0.6 * endGlow})`);
    g.addColorStop(1, `rgba(${VIVID}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(s.x, s.y, gr, 0, Math.PI * 2);
    ctx.fill();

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
    this.fish.draw(ctx, sim.fishLength, Math.max(s.speedNorm, Math.min(1, push / (sim.config.burstSpeed * scale))), look, scale, this.time);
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
        this.ending = null;
        this.idleFor = 0;
        this.predatorBodies.clear();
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
    }
  }

  private drawDebug(ctx: CanvasRenderingContext2D, h: number): void {
    const sim = this.sim;
    const lines = [
      `HUNT · step ${sim.step}/${sim.topStep} · food ${sim.food}/${sim.foodNeeded === Infinity ? '-' : sim.foodNeeded} · health ${sim.health.toFixed(2)}${sim.recovery > 0 ? ` · recovering ${sim.recovery.toFixed(1)}s` : ''}${this.airborne ? ' · LEAPING' : ''}`,
      `burst ${sim.hasBurst ? (sim.burstReady ? 'ready' : sim.burstCooldown.toFixed(1) + 's') : 'not learned'} · idle ${this.idleFor > IDLE_AFTER ? this.idleKind : '-'} · prey ${sim.prey.filter((p) => !p.eaten).length} · predators ${sim.predators.map((q) => q.state).join(', ')} · zoom ${this.zoom.toFixed(2)}`,
    ];
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.font = '12px monospace';
    ctx.textAlign = 'left';
    lines.forEach((line, i) => ctx.fillText(line, 12, h - 48 + i * 16));
  }
}
