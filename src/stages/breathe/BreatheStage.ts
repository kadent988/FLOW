/**
 * BREATHE, globe technical spike (2026-12-02). The planet is a large rotating globe; the player is
 * the sunlight, moved by the shared handling over the planet's surface, and vegetation grows where
 * the light passes. Not the finished stage: no ending, no sound, a small developer readout.
 *
 * How movement maps onto the sphere (PROPOSAL): the handling runs unchanged on a flat plane whose x is
 * longitude and y is latitude (one globe radius in pixels = one radian). The point of the planet under
 * the pointer is the target. The globe is seen close up and only turns when the sunlight nears the
 * edge of the screen (owner, 2026-12-02); then it turns to keep the light inside.
 */
import { HandlingModel, type HandlingParams } from '../../core/handling/HandlingModel.js';
import type { MouseInput } from '../../core/input/MouseInput.js';
import type { PlayableStage } from '../Stage.js';
import { DEFAULT_BREATHE_CONFIG, type BreatheConfig } from './BreatheConfig.js';
import { GlobeMap } from './GlobeMap.js';
import { CanvasGlobeRenderer, type GlobeRenderer } from './GlobeRenderer.js';
import { WebGLGlobeRenderer } from './WebGLGlobeRenderer.js';
import { fromView, toView, wrapAngle, type GlobeView } from './GlobeView.js';
import { mulberry32 } from '../../core/painting/Random.js';

export class BreatheStage implements PlayableStage {
  static readonly help = [
    'BREATHE (globe spike): you are the sunlight; move over the land to grow vegetation.',
    'The globe turns when the light nears the edge. G switches the globe renderer (WebGL / Canvas 2D) to compare.',
    'The readout at the bottom is for development.',
  ];
  readonly handling: HandlingModel;
  nextStage = null;
  readonly config: BreatheConfig = { ...DEFAULT_BREATHE_CONFIG };
  readonly map: GlobeMap;
  /** The globe renderer in use: WebGL when the browser has it, else Canvas 2D (G switches, to compare). */
  renderer: GlobeRenderer;
  private renderers: GlobeRenderer[];
  private onKey = (e: KeyboardEvent): void => {
    if (e.key.toLowerCase() !== 'g' || e.ctrlKey || e.metaKey || e.altKey) return;
    const i = this.renderers.indexOf(this.renderer);
    this.renderer = this.renderers[(i + 1) % this.renderers.length]!;
  };
  private width = 0;
  private height = 0;
  private radius = 1;
  private camLat = 0;
  private camLon = 0;
  sunLat = 0;
  sunLon = 0;
  private time = 0;
  private backdrop: HTMLCanvasElement | null = null;
  private rim: HTMLCanvasElement | null = null;

  constructor(
    private input: MouseInput,
    width: number,
    height: number,
    params: HandlingParams,
  ) {
    const c = this.config;
    this.map = new GlobeMap(c.mapWidth, c.landShare, c.planetSeed, c.plants);
    const gl = WebGLGlobeRenderer.create();
    this.renderers = gl ? [gl, new CanvasGlobeRenderer(c.pixelBudget)] : [new CanvasGlobeRenderer(c.pixelBudget)];
    this.renderer = this.renderers[0]!;
    window.addEventListener('keydown', this.onKey);
    this.handling = new HandlingModel(0, 0, params);
    // Start over land, so the first movement already grows something.
    const start = this.findLand();
    this.sunLat = this.camLat = start.lat;
    this.sunLon = this.camLon = start.lon;
    this.resize(width, height);
  }

  private findLand(): { lat: number; lon: number } {
    const m = this.map;
    for (let k = 0; k < 4000; k++) {
      const lat = (((k * 0.618) % 1) - 0.5) * 1.2;
      const lon = (((k * 0.414) % 1) - 0.5) * Math.PI * 2;
      const t = m.texel(lat, lon);
      const i = t.y * m.width + t.x;
      // Near a coast, where plants grow well.
      if (m.land[i] && m.fertility[i]! > 0.7) return { lat, lon };
    }
    return { lat: 0.3, lon: 0 };
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKey);
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.radius = Math.max(40, this.config.globeRadius * Math.min(width, height));
    this.handling.scale = Math.min(width, height) / 1000;
    // The handling lives on the flat longitude/latitude plane, in pixels of this globe.
    const s = this.handling.state;
    this.handling.reset(this.sunLon * this.radius, -this.sunLat * this.radius);
    s.heading = 0;
    this.backdrop = null;
    this.rim = null;
  }

  /** Share of the land that is green (0..1). */
  get coverage(): number {
    return this.map.coverage;
  }

  update(dt: number): void {
    this.time += dt;
    const c = this.config;
    const R = this.radius;
    // The point of the planet under the pointer (off the globe: the nearest point on its edge).
    let px = (this.input.x - this.width / 2) / R;
    let py = (this.height / 2 - this.input.y) / R;
    const d = Math.hypot(px, py);
    if (d > 0.995) {
      px *= 0.995 / d;
      py *= 0.995 / d;
    }
    const under = fromView(this.view, px, py);
    if (under) {
      const lon = this.sunLon + wrapAngle(under.lon - this.sunLon);
      this.handling.update(dt, lon * R, -under.lat * R);
    }
    const s = this.handling.state;
    const lim = c.maxLatitude * R;
    if (s.y < -lim || s.y > lim) {
      s.y = Math.max(-lim, Math.min(lim, s.y));
      s.vy = 0;
    }
    this.sunLon = s.x / R;
    this.sunLat = -s.y / R;
    // The globe turns only when the light is near the edge of the screen.
    const v = toView(this.view, this.sunLat, this.sunLon);
    const k = 1 - Math.exp(-c.edgeFollowRate * dt);
    const outX = Math.abs(v.x * R) - (c.freeZone * this.width) / 2;
    const outY = Math.abs(v.y * R) - (c.freeZone * this.height) / 2;
    if (outX > 0) this.camLon += (Math.sign(v.x) * outX * k) / (R * Math.max(0.3, Math.cos(this.sunLat)));
    if (outY > 0) this.camLat = Math.max(-c.maxTilt, Math.min(c.maxTilt, this.camLat + (Math.sign(v.y) * outY * k) / R));
    this.map.grow(this.sunLat, wrapAngle(this.sunLon), c.sunRadius, c.growRate, dt);
    this.map.creep(dt, c.creepRowsPerFrame);
  }

  private get view(): GlobeView {
    return { centreLat: this.camLat, centreLon: this.camLon };
  }

  render(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const cx = w / 2, cy = h / 2, R = this.radius;
    ctx.drawImage(this.getBackdrop(w, h), 0, 0, w, h);
    const view = this.view;
    const sun = toView(view, this.sunLat, this.sunLon);
    this.renderer.draw(ctx, this.map, view, { sun, ambient: this.config.ambient }, cx, cy, R, w, h);
    ctx.drawImage(this.getRim(), cx - R * 1.02, cy - R * 1.02, R * 2.04, R * 2.04);
    // The sunlight itself: a soft warm bloom where it touches the planet (its light is painted into the globe).
    if (sun.z > 0) {
      const x = cx + sun.x * R, y = cy - sun.y * R;
      const r = R * this.config.sunRadius * 1.6;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      const pulse = 0.85 + 0.15 * Math.sin(this.time * 1.7);
      g.addColorStop(0, `rgba(255, 236, 190, ${0.32 * pulse})`);
      g.addColorStop(0.4, `rgba(255, 200, 120, ${0.12 * pulse})`);
      g.addColorStop(1, 'rgba(255, 180, 90, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    // Developer readout (temporary; the finished stage has no HUD).
    ctx.save();
    ctx.textAlign = 'center';
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(220, 230, 240, 0.45)';
    ctx.fillText(`${Math.round(this.coverage * 100)}% green  ·  globe ${this.renderer.lastMs.toFixed(1)} ms (${this.renderer.name}, ${Math.round(this.renderer.pixels / 1000)}k px)`, cx, h - 14);
    ctx.restore();
  }

  /** Space, stars and the glow of air around the planet; painted once per screen size. */
  private getBackdrop(w: number, h: number): HTMLCanvasElement {
    if (this.backdrop) return this.backdrop;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    const g = c.getContext('2d')!;
    const bg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
    bg.addColorStop(0, 'rgb(14, 18, 34)');
    bg.addColorStop(1, 'rgb(4, 5, 12)');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
    const r = mulberry32(99);
    for (let i = 0; i < 420; i++) {
      const s = r() < 0.92 ? 0.8 : 1.6;
      g.fillStyle = `rgba(235, 240, 255, ${0.15 + 0.6 * r() * r()})`;
      g.fillRect(r() * w, r() * h, s, s);
    }
    const R = this.radius;
    const halo = g.createRadialGradient(w / 2, h / 2, R * 0.96, w / 2, h / 2, R * 1.18);
    halo.addColorStop(0, 'rgba(110, 170, 255, 0.35)');
    halo.addColorStop(1, 'rgba(110, 170, 255, 0)');
    g.fillStyle = halo;
    g.beginPath();
    g.arc(w / 2, h / 2, R * 1.18, 0, Math.PI * 2);
    g.fill();
    this.backdrop = c;
    return c;
  }

  /** A thin haze of air over the planet's edge. */
  private getRim(): HTMLCanvasElement {
    if (this.rim) return this.rim;
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d')!;
    const m = size / 2, R = m / 1.02;
    const grad = g.createRadialGradient(m, m, R * 0.82, m, m, R);
    grad.addColorStop(0, 'rgba(140, 190, 255, 0)');
    grad.addColorStop(1, 'rgba(160, 205, 255, 0.4)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(m, m, R, 0, Math.PI * 2);
    g.fill();
    this.rim = c;
    return c;
  }
}
