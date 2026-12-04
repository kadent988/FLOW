/**
 * ORIGIN's very first moment (owner, 2026-12-04, log entries 108–109): a rushing zoom down a microscope,
 * through layer after layer, each one hiding inside a small part of the one before:
 *
 *   the slide (pond water, through the eyepiece) → one cell → its nucleus → a coil of DNA → an atom →
 *   the atom's nucleus → one dark cell, which swallows the screen: black for two seconds, then pop! your
 *   white cell, and the opening begins.
 *
 * Each layer is drawn in its own units with the next layer's container at its centre (radius `inner`), so
 * the zoom is one continuous scale and each layer fades in inside its container as that grows on screen.
 * Timing is pure (testable); `draw` paints it in screen space, opaque. Every look and timing is a proposal.
 */
import { mulberry32 } from '../../core/painting/Random.js';

export const MICROSCOPE = {
  /** Seconds of the zoom (it starts gently and rushes). */
  zoom: 4.6,
  /** Seconds of full black after the zoom (the screen is already inside the dark cell ~0.8 s before, so about 2 s of black in all). */
  black: 1.2,
};

type Rng = () => number;
type Paint = (ctx: CanvasRenderingContext2D, s: number, t: number, a: number) => void;

interface Layer {
  /** The radius (in this layer's units) of the part at its centre that holds the next layer. */
  inner: number;
  paint: Paint;
}

const TAU = Math.PI * 2;
const smooth = (a: number, b: number, x: number): number => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const rgba = (r: number, g: number, b: number, a: number): string => `rgba(${r | 0}, ${g | 0}, ${b | 0}, ${Math.max(0, Math.min(1, a)).toFixed(3)})`;

/** A soft glowing ball (radial gradient), used for lights, organelles and atoms. */
function ball(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, core: [number, number, number], edge: [number, number, number], a: number, shine = 0.35): void {
  if (r < 0.3) return;
  const g = ctx.createRadialGradient(x - r * shine, y - r * shine, r * 0.05, x, y, r);
  g.addColorStop(0, rgba(core[0], core[1], core[2], a));
  g.addColorStop(1, rgba(edge[0], edge[1], edge[2], a));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.fill();
}

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, c: [number, number, number], a: number): void {
  if (r < 0.5 || a <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(c[0], c[1], c[2], a));
  g.addColorStop(1, rgba(c[0], c[1], c[2], 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

/** A wobbly closed blob (a cell's membrane). */
function blob(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, wob: number, phase: number, t: number): void {
  const n = 72;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU;
    const k = 1 + wob * (Math.sin(a * 3 + phase + t * 1.3) * 0.6 + Math.sin(a * 5 - phase * 1.7 - t) * 0.4);
    const px = x + Math.cos(a) * r * k;
    const py = y + Math.sin(a) * r * k;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

/** Fill the whole visible area (the layer's background), in layer space. */
function backdrop(ctx: CanvasRenderingContext2D, s: number, inner: string, outer: string, a: number): void {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 4 * s);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.globalAlpha = a;
  ctx.fillStyle = g;
  ctx.fillRect(-1e5, -1e5, 2e5, 2e5);
  ctx.globalAlpha = 1;
}

function makeLayers(seed: number): Layer[] {
  const rng: Rng = mulberry32(seed);
  const r = (lo: number, hi: number): number => lo + (hi - lo) * rng();

  // 0. The slide: bright warm light, pond-water cells drifting; the one in the middle is ours.
  const cells = Array.from({ length: 110 }, () => {
    const a = rng() * TAU;
    const d = 0.16 + Math.pow(rng(), 0.8) * 1.9;
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: r(0.025, 0.075), p: rng() * TAU, kind: rng() < 0.18 ? 1 : 0, turn: rng() * Math.PI };
  });
  const slide: Layer = {
    inner: 0.07,
    paint: (ctx, s, t, a) => {
      backdrop(ctx, s, rgba(250, 246, 226, a), rgba(205, 200, 170, a), 1);
      for (const c of cells) {
        const x = c.x * s + Math.sin(t * 0.6 + c.p) * 0.01 * s;
        const y = c.y * s + Math.cos(t * 0.5 + c.p) * 0.01 * s;
        const rr = c.r * s;
        if (c.kind === 1) {
          // A long diatom.
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(c.turn);
          ctx.fillStyle = rgba(190, 170, 90, 0.35 * a);
          ctx.strokeStyle = rgba(120, 100, 40, 0.7 * a);
          ctx.lineWidth = Math.max(1, rr * 0.08);
          ctx.beginPath();
          ctx.ellipse(0, 0, rr * 2.4, rr * 0.5, 0, 0, TAU);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          continue;
        }
        blob(ctx, x, y, rr, 0.06, c.p, t);
        ctx.fillStyle = rgba(150, 200, 130, 0.38 * a);
        ctx.fill();
        ctx.strokeStyle = rgba(70, 120, 70, 0.8 * a);
        ctx.lineWidth = Math.max(1, rr * 0.09);
        ctx.stroke();
        ball(ctx, x + rr * 0.2, y - rr * 0.15, rr * 0.32, [110, 150, 90], [70, 110, 70], 0.75 * a);
      }
      // Ours, in the middle.
      const rr = 0.07 * s;
      blob(ctx, 0, 0, rr, 0.05, 1, t);
      ctx.fillStyle = rgba(160, 215, 150, 0.6 * a);
      ctx.fill();
      ctx.strokeStyle = rgba(60, 120, 80, 0.9 * a);
      ctx.lineWidth = Math.max(1, rr * 0.08);
      ctx.stroke();
      ball(ctx, 0, 0, rr * 0.32, [150, 120, 200], [90, 70, 150], 0.9 * a);
    },
  };

  // 1. One cell: cytoplasm, mitochondria, vesicles, folds; the nucleus in the middle.
  const mito = Array.from({ length: 11 }, () => {
    const a = rng() * TAU;
    const d = r(0.45, 0.8);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, len: r(0.1, 0.17), turn: rng() * Math.PI, p: rng() * TAU };
  });
  const vesicles = Array.from({ length: 34 }, () => {
    const a = rng() * TAU;
    const d = r(0.38, 0.9);
    return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: r(0.015, 0.045), p: rng() * TAU };
  });
  const cell: Layer = {
    inner: 0.3,
    paint: (ctx, s, t, a) => {
      backdrop(ctx, s, rgba(120, 190, 150, a), rgba(30, 80, 70, a), 1);
      // The membrane, just inside the edge of what the slide showed.
      blob(ctx, 0, 0, s * 0.98, 0.02, 2, t);
      const g = ctx.createRadialGradient(0, 0, s * 0.2, 0, 0, s);
      g.addColorStop(0, rgba(190, 235, 200, a));
      g.addColorStop(1, rgba(95, 170, 140, a));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.strokeStyle = rgba(40, 100, 80, a);
      ctx.lineWidth = Math.max(1, s * 0.03);
      ctx.stroke();
      // Folds of the reticulum round the nucleus.
      ctx.strokeStyle = rgba(80, 150, 130, 0.55 * a);
      ctx.lineWidth = Math.max(1, s * 0.012);
      for (let k = 0; k < 3; k++) {
        ctx.beginPath();
        for (let i = 0; i <= 60; i++) {
          const ang = (i / 60) * TAU;
          const rr = s * (0.38 + k * 0.05 + 0.015 * Math.sin(ang * 9 + k + t));
          if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
          else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
        }
        ctx.stroke();
      }
      for (const v of vesicles) ball(ctx, v.x * s, v.y * s, v.r * s, [235, 250, 235], [140, 200, 170], 0.8 * a);
      for (const m of mito) {
        ctx.save();
        ctx.translate(m.x * s, m.y * s);
        ctx.rotate(m.turn + Math.sin(t + m.p) * 0.1);
        ctx.fillStyle = rgba(225, 140, 110, 0.9 * a);
        ctx.strokeStyle = rgba(150, 70, 60, a);
        ctx.lineWidth = Math.max(1, s * 0.008);
        ctx.beginPath();
        ctx.ellipse(0, 0, m.len * s, m.len * 0.42 * s, 0, 0, TAU);
        ctx.fill();
        ctx.stroke();
        // Inner folds.
        ctx.beginPath();
        for (let i = 0; i <= 8; i++) {
          const x = (-0.8 + (1.6 * i) / 8) * m.len * s;
          const y = (i % 2 ? 0.3 : -0.3) * m.len * s;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
      // The nucleus: a double membrane with pores.
      ball(ctx, 0, 0, s * 0.3, [150, 120, 215], [70, 50, 140], a, 0.3);
      ctx.strokeStyle = rgba(200, 180, 250, 0.8 * a);
      ctx.lineWidth = Math.max(1, s * 0.01);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.3, 0, TAU);
      ctx.stroke();
      for (let i = 0; i < 18; i++) {
        const ang = (i / 18) * TAU;
        ball(ctx, Math.cos(ang) * s * 0.3, Math.sin(ang) * s * 0.3, s * 0.012, [240, 230, 255], [160, 140, 220], a);
      }
    },
  };

  // 2. The nucleus: chromatin threads in deep violet; in the middle, a bright coil of DNA.
  const threads = Array.from({ length: 16 }, () => ({ a: rng() * TAU, d: r(0.2, 0.85), len: r(0.5, 1.2), p: rng() * TAU, w: r(0.01, 0.025) }));
  const nucleus: Layer = {
    inner: 0.1,
    paint: (ctx, s, t, a) => {
      backdrop(ctx, s, rgba(110, 80, 190, a), rgba(30, 15, 70, a), 1);
      ball(ctx, s * 0.5, -s * 0.35, s * 0.22, [70, 40, 130], [40, 20, 90], 0.8 * a);
      for (const th of threads) {
        ctx.strokeStyle = rgba(190, 160, 255, 0.55 * a);
        ctx.lineWidth = Math.max(1, th.w * s);
        ctx.beginPath();
        for (let i = 0; i <= 30; i++) {
          const k = i / 30;
          const ang = th.a + (k - 0.5) * th.len;
          const d = th.d + 0.06 * Math.sin(k * 14 + th.p + t * 0.8);
          const x = Math.cos(ang) * d * s;
          const y = Math.sin(ang) * d * s;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      glow(ctx, 0, 0, s * 0.3, [120, 230, 255], 0.5 * a);
      ball(ctx, 0, 0, s * 0.1, [210, 250, 255], [90, 190, 240], a);
      ctx.strokeStyle = rgba(255, 255, 255, 0.7 * a);
      ctx.lineWidth = Math.max(1, s * 0.006);
      ctx.beginPath();
      for (let i = 0; i <= 40; i++) {
        const k = i / 40;
        const ang = k * TAU * 3;
        const rr = s * 0.08 * (0.3 + 0.7 * k);
        if (i === 0) ctx.moveTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
        else ctx.lineTo(Math.cos(ang) * rr, Math.sin(ang) * rr);
      }
      ctx.stroke();
    },
  };

  // 3. DNA: a double helix with coloured rungs; in the middle, one glowing atom.
  const BASES: [number, number, number][] = [[255, 110, 120], [255, 210, 90], [110, 220, 160], [120, 170, 255]];
  const dna: Layer = {
    inner: 0.09,
    paint: (ctx, s, t, a) => {
      backdrop(ctx, s, rgba(20, 60, 110, a), rgba(4, 10, 30, a), 1);
      ctx.save();
      ctx.rotate(-0.5);
      const amp = 0.32;
      const N = 70;
      for (let i = 0; i < N; i++) {
        const x = (-3 + (6 * i) / N) * s;
        const ph = i * 0.45 + t * 1.2;
        const y1 = Math.sin(ph) * amp * s;
        const y2 = Math.sin(ph + Math.PI) * amp * s;
        const front = Math.cos(ph);
        const c = BASES[i % 4]!;
        ctx.strokeStyle = rgba(c[0], c[1], c[2], (0.45 + 0.35 * Math.abs(front)) * a);
        ctx.lineWidth = Math.max(1, s * 0.018);
        ctx.beginPath();
        ctx.moveTo(x, y1);
        ctx.lineTo(x, y2);
        ctx.stroke();
        ball(ctx, x, y1, s * (0.035 + 0.012 * front), [200, 240, 255], [60, 130, 210], a);
        ball(ctx, x, y2, s * (0.035 - 0.012 * front), [200, 240, 255], [60, 130, 210], a);
      }
      ctx.restore();
      glow(ctx, 0, 0, s * 0.35, [150, 240, 255], 0.6 * a);
      ball(ctx, 0, 0, s * 0.09, [255, 255, 255], [120, 210, 255], a, 0.25);
    },
  };

  // 4. An atom: orbits of electrons round a tight nucleus.
  const atom: Layer = {
    inner: 0.12,
    paint: (ctx, s, t, a) => {
      backdrop(ctx, s, rgba(10, 30, 60, a), rgba(0, 3, 10, a), 1);
      glow(ctx, 0, 0, s * 1.1, [60, 140, 255], 0.25 * a);
      for (let k = 0; k < 3; k++) {
        const turn = (k * Math.PI) / 3 + t * 0.15;
        ctx.save();
        ctx.rotate(turn);
        ctx.strokeStyle = rgba(140, 210, 255, 0.45 * a);
        ctx.lineWidth = Math.max(1, s * 0.006);
        ctx.beginPath();
        ctx.ellipse(0, 0, s * 0.85, s * 0.3, 0, 0, TAU);
        ctx.stroke();
        const e = t * (2.4 + k * 0.6) + k * 2;
        const ex = Math.cos(e) * s * 0.85;
        const ey = Math.sin(e) * s * 0.3;
        glow(ctx, ex, ey, s * 0.12, [160, 230, 255], 0.8 * a);
        ball(ctx, ex, ey, s * 0.025, [255, 255, 255], [150, 220, 255], a);
        ctx.restore();
      }
      glow(ctx, 0, 0, s * 0.35, [255, 200, 150], 0.5 * a);
      // The nucleus, a cluster of nucleons.
      for (let i = 0; i < 7; i++) {
        const ang = (i / 7) * TAU + 0.4;
        const d = i === 0 ? 0 : 0.06;
        ball(ctx, Math.cos(ang) * d * s, Math.sin(ang) * d * s, s * 0.05, i % 2 ? [255, 160, 140] : [170, 190, 255], i % 2 ? [190, 70, 60] : [80, 100, 200], a);
      }
      ball(ctx, 0, 0, s * 0.055, [255, 200, 170], [200, 90, 70], a);
    },
  };

  // 5. Inside the nucleus: nucleons, and the one in the middle is a dark cell.
  const nucleons = Array.from({ length: 9 }, (_, i) => ({ a: (i / 9) * TAU + r(-0.2, 0.2), d: r(0.75, 0.95), red: i % 2 === 0 }));
  const core: Layer = {
    inner: 0.42,
    paint: (ctx, s, t, a) => {
      backdrop(ctx, s, rgba(70, 25, 30, a), rgba(10, 2, 6, a), 1);
      for (const n of nucleons) {
        const x = Math.cos(n.a + t * 0.1) * n.d * s;
        const y = Math.sin(n.a + t * 0.1) * n.d * s;
        ball(ctx, x, y, s * 0.4, n.red ? [255, 150, 130] : [160, 180, 255], n.red ? [140, 40, 40] : [50, 60, 150], a);
      }
      // The dark one in the middle.
      ball(ctx, 0, 0, s * 0.42, [60, 50, 60], [10, 8, 12], a, 0.3);
    },
  };

  // 6. One cell, dark, its rim catching the last light; the zoom goes through it into black.
  const last: Layer = {
    inner: 0.5,
    paint: (ctx, s, t, a) => {
      backdrop(ctx, s, rgba(8, 6, 10, a), rgba(0, 0, 0, a), 1);
      blob(ctx, 0, 0, s * 0.9, 0.03, 4, t);
      const inside = ctx.createRadialGradient(0, 0, 0, 0, 0, s * 0.9); inside.addColorStop(0, rgba(0, 0, 0, a)); inside.addColorStop(0.75, rgba(6, 22, 24, a)); inside.addColorStop(1, rgba(20, 60, 60, a)); ctx.fillStyle = inside;
      ctx.fill();
      ctx.strokeStyle = rgba(120, 220, 210, 0.75 * a);
      ctx.lineWidth = Math.max(1, s * 0.02);
      ctx.stroke();
    },
  };

  return [slide, cell, nucleus, dna, atom, core, last];
}

export class Microscope {
  t = 0;
  /** True on the frame the cell pops in (the stage plays the pop), then the intro is over. */
  popped = false;
  private readonly layers: Layer[];
  /** Total zoom, in e-folds, from the slide to past the last cell's rim. */
  private readonly depth: number;

  constructor(seed = 7) {
    this.layers = makeLayers(seed);
    let d = 0;
    for (const l of this.layers.slice(0, -1)) d += Math.log(1 / l.inner);
    // ...and on through the last cell until its rim is far off screen.
    this.depth = d + Math.log(1 / 0.9) + 2.2;
  }

  get done(): boolean {
    return this.t >= MICROSCOPE.zoom + MICROSCOPE.black;
  }

  /** How far the zoom has gone, 0..1. */
  get progress(): number {
    return Math.min(1, this.t / MICROSCOPE.zoom);
  }

  /** How bright it still is (1 until the last moments of the zoom, 0 from its end). */
  get light(): number {
    return 1 - smooth(0.82, 1, this.progress);
  }

  update(dt: number): void {
    const was = this.done;
    this.t += dt;
    this.popped = !was && this.done;
  }

  /** A click hurries it: straight to the dark, just before the pop. */
  hurry(): void {
    this.t = Math.max(this.t, MICROSCOPE.zoom + MICROSCOPE.black * 0.6);
  }

  /** The zoom in e-folds at progress p: a gentle start, then a rush, easing at the very end. */
  private zoomAt(p: number): number {
    const k = p < 0.85 ? Math.pow(p / 0.85, 2.2) * 0.93 : 0.93 + 0.07 * smooth(0.85, 1, p);
    return k * this.depth;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    const p = this.progress;
    const cx = w / 2;
    const cy = h / 2;
    const short = Math.min(w, h);
    const diag = Math.hypot(w, h) / 2;
    ctx.save();
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, w, h);
    if (this.t < MICROSCOPE.zoom) {
      const z = this.zoomAt(p);
      // Pixels per unit of layer 0; each layer's units are its container's radius.
      let s = short * 0.42 * Math.exp(z);
      ctx.translate(cx, cy);
      // Draw from the outermost layer that still matters, nesting each next one in its container.
      let alpha = 1;
      let clips = 0;
      for (let i = 0; i < this.layers.length; i++) {
        const layer = this.layers[i]!;
        const next = s * layer.inner;
        // Skip a layer whose container already covers the screen: only its inside is seen.
        if (next < diag * 1.2 || i === this.layers.length - 1) {
          ctx.save();
          ctx.rotate(i * 0.6 + this.t * 0.05 * (i % 2 ? -1 : 1));
          layer.paint(ctx, s, this.t, alpha);
          ctx.restore();
        }
        if (i === this.layers.length - 1) break;
        // The next layer shows inside the container once it is a few pixels across.
        const fade = smooth(6, 70, next);
        if (fade <= 0) break;
        // Clip to the container only while its edge is on screen; once it covers the screen no clip is needed.
        if (next < diag * 1.2) {
          ctx.save();
          clips++;
          ctx.beginPath();
          ctx.arc(0, 0, next, 0, TAU);
          ctx.clip();
        }
        alpha = fade;
        s = next;
      }
      for (; clips > 0; clips--) ctx.restore();
      ctx.restore();
      ctx.save();
      // Speed: streaks rushing outward as the zoom quickens, and the eyepiece's rim at the very start.
      const speed = p < 0.85 ? Math.pow(p / 0.85, 1.2) : 1 - smooth(0.85, 1, p);
      if (speed > 0.05) {
        const rng = mulberry32(Math.floor(this.t * 30));
        ctx.save();
        ctx.translate(cx, cy);
        for (let i = 0; i < 40; i++) {
          const ang = rng() * TAU;
          const d0 = diag * (0.25 + rng() * 0.7);
          const len = diag * 0.18 * speed * (0.5 + rng());
          ctx.strokeStyle = `rgba(255, 255, 255, ${(0.12 * speed * this.light * rng()).toFixed(3)})`;
          ctx.lineWidth = 1 + rng() * 1.5;
          ctx.beginPath();
          ctx.moveTo(Math.cos(ang) * d0, Math.sin(ang) * d0);
          ctx.lineTo(Math.cos(ang) * (d0 + len), Math.sin(ang) * (d0 + len));
          ctx.stroke();
        }
        ctx.restore();
      }
      const eye = 1 - smooth(0.02, 0.22, p);
      if (eye > 0) {
        const R = short * (0.44 + 1.2 * smooth(0, 0.22, p));
        const rim = ctx.createRadialGradient(cx, cy, R * 0.8, cx, cy, R);
        rim.addColorStop(0, 'rgba(0, 0, 0, 0)');
        rim.addColorStop(1, `rgba(0, 0, 0, ${eye.toFixed(3)})`);
        ctx.fillStyle = rim;
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = `rgba(0, 0, 0, ${eye.toFixed(3)})`;
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.arc(cx, cy, R, 0, TAU, true);
        ctx.fill();
      }
      // Into the dark at the end.
      const dark = 1 - this.light;
      if (dark > 0) {
        ctx.fillStyle = `rgba(0, 0, 0, ${dark.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }
      // A soft vignette all along.
      const v = ctx.createRadialGradient(cx, cy, diag * 0.55, cx, cy, diag);
      v.addColorStop(0, 'rgba(0, 0, 0, 0)');
      v.addColorStop(1, 'rgba(0, 0, 0, 0.55)');
      ctx.fillStyle = v;
      ctx.fillRect(0, 0, w, h);
    }
    ctx.restore();
  }
}
