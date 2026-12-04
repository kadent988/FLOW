/**
 * Between the mouse, the shared handling and the camera (log entry 112), for every stage with a body: where the
 * mouse wants you to go, how the camera follows, and the small mark that shows the aim.
 */
import type { CameraSettings } from '../camera/CameraSettings.js';
import { FollowCamera } from '../camera/FollowCamera.js';
import { GlideCamera } from '../camera/GlideCamera.js';
import type { MouseInput } from '../input/MouseInput.js';
import type { HandlingModel } from './HandlingModel.js';
import { MOVEMENTS } from './Movement.js';

/** What is on screen: the camera, its zoom for steering, and the size of the picture. */
export interface View {
  camX: number;
  camY: number;
  zoom: number;
  width: number;
  height: number;
}

/** A world point to steer to. `ride`: the aim of the captured mouse (see HandlingModel.update). */
export interface Target {
  x: number;
  y: number;
  ride: boolean;
}

export class Pilot {
  private readonly edge = new FollowCamera();
  private readonly glide = new GlideCamera();
  /** Did the mouse move since the last frame? */
  moved = false;
  private seenX = NaN;
  private seenY = NaN;
  private steerX = 0;
  private steerY = 0;
  private shown = 0;

  constructor(
    private readonly input: MouseInput,
    private readonly handling: HandlingModel,
    private readonly camera: CameraSettings,
  ) {}

  reset(): void {
    this.edge.reset();
    this.glide.reset();
    this.seenX = NaN;
    this.shown = 0;
  }

  /** Once per frame: where the mouse wants you to go. */
  target(view: View): Target {
    const { input, handling } = this;
    const [dx, dy] = input.takeDelta();
    this.moved = dx !== 0 || dy !== 0 || input.x !== this.seenX || input.y !== this.seenY;
    const read = this.moved || !this.camera.steeringIgnoresCamera;
    this.seenX = input.x;
    this.seenY = input.y;
    if (handling.rides && input.locked) {
      const aim = handling.moveAim(dx / view.zoom, dy / view.zoom);
      return { ...aim, ride: true };
    }
    // The world point under the pointer. With steeringIgnoresCamera it is only read again when the mouse moves.
    const s = handling.state;
    const leash = MOVEMENTS[handling.style].leash * handling.scale * view.zoom;
    if (leash > 0) input.leash(view.width / 2 + (s.x - view.camX) * view.zoom, view.height / 2 + (s.y - view.camY) * view.zoom, leash);
    else input.unleash();
    if (read) {
      this.steerX = view.camX + (input.x - view.width / 2) / view.zoom;
      this.steerY = view.camY + (input.y - view.height / 2) / view.zoom;
    }
    return { x: this.steerX, y: this.steerY, ride: false };
  }

  /** The camera's new position, following (x, y). */
  follow(dt: number, view: View, x: number, y: number): [number, number] {
    const own = MOVEMENTS[this.handling.style].camera;
    const c = this.camera;
    const mode = c.mode === 'auto' ? own : c.mode;
    const halfW = view.width / 2 / view.zoom;
    const halfH = view.height / 2 / view.zoom;
    const dx = x - view.camX;
    const dy = y - view.camY;
    if (mode === 'glide') return this.glide.step(dt, view.camX, view.camY, x, y, 6000 * this.handling.scale);
    this.glide.reset();
    if (mode === 'locked') return [x, y];
    if (mode === 'edge') return this.edge.step(dt, view.camX, view.camY, x, y, halfW, halfH, c.edgeZone, c.catchUp);
    if (mode === 'box') {
      // Entirely still until you pass the edge of a box in the middle of the screen.
      const hx = halfW * 0.55;
      const hy = halfH * 0.55;
      const k = 1 - Math.exp(-8 * dt);
      const over = (d: number, half: number): number => (Math.abs(d) > half ? d - Math.sign(d) * half : 0);
      return [view.camX + over(dx, hx) * k, view.camY + over(dy, hy) * k];
    }
    // Always drifting gently, pulled harder the nearer you are to the screen's edge.
    const n = Math.min(1.5, Math.hypot(dx, dy) / (Math.min(halfW, halfH) * 0.7));
    const k = 1 - Math.exp(-(0.8 + 14 * n * n) * dt);
    return [view.camX + dx * k, view.camY + dy * k];
  }

  /**
   * The aim, as a small soft light in the water (a proposal: with the mouse captured there is no cursor to see).
   * It fades in as the aim leaves the body, so it is gone while you rest. `body`: your size on screen.
   */
  drawAim(ctx: CanvasRenderingContext2D, dt: number, view: View, body: number, scale: number): void {
    if (!this.handling.rides || !this.input.locked) {
      this.shown = 0;
      return;
    }
    const aim = this.handling.aim;
    const s = this.handling.state;
    const away = Math.hypot(aim.x - s.x, aim.y - s.y) * view.zoom;
    const want = Math.min(1, Math.max(0, (away - body * 1.1) / (40 * scale)));
    this.shown += (want - this.shown) * (1 - Math.exp(-12 * dt));
    if (this.shown < 0.02) return;
    const x = view.width / 2 + (aim.x - view.camX) * view.zoom;
    const y = view.height / 2 + (aim.y - view.camY) * view.zoom;
    const r = 13 * scale;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, `rgba(235, 255, 250, ${(0.75 * this.shown).toFixed(3)})`);
    glow.addColorStop(0.22, `rgba(225, 252, 248, ${(0.5 * this.shown).toFixed(3)})`);
    glow.addColorStop(0.35, `rgba(190, 240, 238, ${(0.16 * this.shown).toFixed(3)})`);
    glow.addColorStop(1, 'rgba(190, 240, 238, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}
