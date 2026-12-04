/**
 * The menu's backdrop (log entry 105, look a proposal): no gameplay, an abstract pour of liquid in
 * ORIGIN's deep blues and teals. Two layers of slow blobs melt into each other (blurred, then sharpened
 * into one gooey shape on a small canvas, drawn large and soft), with drifting motes, grain and a vignette.
 */

interface Blob {
  /** Path centre (0..1 of the screen), radius (units), speeds and phases of its slow loop. */
  cx: number;
  cy: number;
  ax: number;
  ay: number;
  r: number;
  fx: number;
  fy: number;
  px: number;
  py: number;
  pulse: number;
}

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  tw: number;
}

/** A seeded random number (the backdrop looks the same each time the game opens). */
function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeBlobs(rand: () => number, count: number, size: number, spread: number): Blob[] {
  const out: Blob[] = [];
  for (let i = 0; i < count; i++) {
    out.push({
      cx: 0.5 + (rand() - 0.5) * spread,
      cy: 0.5 + (rand() - 0.5) * spread * 0.8,
      ax: 0.08 + rand() * 0.22,
      ay: 0.06 + rand() * 0.18,
      r: size * (0.55 + rand() * 0.9),
      fx: 0.03 + rand() * 0.06,
      fy: 0.025 + rand() * 0.05,
      px: rand() * Math.PI * 2,
      py: rand() * Math.PI * 2,
      pulse: rand() * Math.PI * 2,
    });
  }
  return out;
}

/** One gooey layer: blobs drawn white on black, blurred and sharpened, then tinted. */
class GooLayer {
  private readonly mask = document.createElement('canvas');
  private readonly goo = document.createElement('canvas');
  private readonly rim = document.createElement('canvas');
  private readonly mctx: CanvasRenderingContext2D;
  private readonly gctx: CanvasRenderingContext2D;
  private readonly rctx: CanvasRenderingContext2D;

  constructor(
    private readonly blobs: Blob[],
    private readonly colours: [string, string, string],
    private readonly speed: number,
  ) {
    this.mctx = this.mask.getContext('2d')!;
    this.gctx = this.goo.getContext('2d')!;
    this.rctx = this.rim.getContext('2d')!;
  }

  draw(ctx: CanvasRenderingContext2D, w: number, h: number, t: number, k: number, drift: { x: number; y: number }, alpha: number): void {
    // A small canvas: the blur does the work, and drawing it large keeps the edges soft.
    const s = Math.min(1, 260 / Math.min(w, h));
    const sw = Math.max(16, Math.round(w * s));
    const sh = Math.max(16, Math.round(h * s));
    for (const c of [this.goo, this.rim]) if (c.width !== sw || c.height !== sh) Object.assign(c, { width: sw, height: sh });
    // The mask reaches past the screen's edges, so the blur has real shapes to work with there.
    const pad = 24;
    if (this.mask.width !== sw + pad * 2 || this.mask.height !== sh + pad * 2) Object.assign(this.mask, { width: sw + pad * 2, height: sh + pad * 2 });
    const m = this.mctx;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.fillStyle = '#000';
    m.fillRect(0, 0, sw + pad * 2, sh + pad * 2);
    m.translate(pad, pad);
    m.fillStyle = '#fff';
    const tt = t * this.speed;
    for (const b of this.blobs) {
      const x = (b.cx + b.ax * Math.sin(tt * b.fx * 6.283 + b.px) + drift.x) * sw;
      const y = (b.cy + b.ay * Math.sin(tt * b.fy * 6.283 + b.py) + drift.y) * sh;
      const r = b.r * k * s * (1 + 0.12 * Math.sin(tt * 0.5 + b.pulse));
      m.beginPath();
      m.arc(x, y, Math.max(1, r), 0, Math.PI * 2);
      m.fill();
    }
    const g = this.gctx;
    g.globalCompositeOperation = 'source-over';
    // Opaque black first: the blur fades to see-through at the edges, which the tint would fill.
    g.fillStyle = '#000';
    g.fillRect(0, 0, sw, sh);
    g.filter = `blur(${Math.max(3, 11 * (sh / 260))}px) contrast(22)`;
    g.drawImage(this.mask, -pad, -pad);
    g.filter = 'none';
    // The lit rim: the shape minus itself moved down and right leaves a thin crescent on the upper left
    // edge, like light on poured enamel.
    const r = this.rctx;
    r.globalCompositeOperation = 'source-over';
    r.clearRect(0, 0, sw, sh);
    r.drawImage(this.goo, 0, 0);
    r.globalCompositeOperation = 'multiply';
    r.drawImage(this.goo, 2, 2.5);
    r.globalCompositeOperation = 'difference';
    r.drawImage(this.goo, 0, 0);
    // No rim along the canvas's own top and left edges, where the moved copy leaves a gap.
    r.globalCompositeOperation = 'source-over';
    r.clearRect(0, 0, sw, 4);
    r.clearRect(0, 0, 4, sh);
    // Tint: white goo takes the gradient's colours, the black stays black (drawn with 'screen' below).
    g.globalCompositeOperation = 'multiply';
    const grad = g.createLinearGradient(sw * 0.15, 0, sw * 0.85, sh);
    grad.addColorStop(0, this.colours[0]);
    grad.addColorStop(0.55, this.colours[1]);
    grad.addColorStop(1, this.colours[2]);
    g.fillStyle = grad;
    g.fillRect(0, 0, sw, sh);
    g.globalCompositeOperation = 'source-over';
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.goo, 0, 0, w, h);
    ctx.globalAlpha = alpha * 0.55;
    ctx.drawImage(this.rim, 0, 0, w, h);
    ctx.restore();
  }
}

export class MenuBackdrop {
  private readonly back: GooLayer;
  private readonly front: GooLayer;
  private readonly motes: Mote[] = [];
  private grain: CanvasPattern | null = null;
  private time = 0;

  constructor() {
    const rand = seeded(0x0f10f);
    this.back = new GooLayer(makeBlobs(rand, 9, 150, 1.2), ['#0c3a5c', '#0a2a4e', '#102055'], 0.6);
    this.front = new GooLayer(makeBlobs(rand, 12, 62, 1.1), ['#2fb8b0', '#1c6e9a', '#3a4fb0'], 1);
    for (let i = 0; i < 70; i++) {
      this.motes.push({ x: rand(), y: rand(), vx: (rand() - 0.5) * 0.006, vy: -0.002 - rand() * 0.008, r: 0.6 + rand() * 1.8, tw: rand() * 6.283 });
    }
  }

  /** `look` (-1..1, the cursor's place on screen) leans the layers a little for depth. */
  draw(ctx: CanvasRenderingContext2D, w: number, h: number, dt: number, k: number, look: { x: number; y: number }): void {
    this.time += dt;
    const t = this.time;
    const base = ctx.createLinearGradient(0, 0, 0, h);
    base.addColorStop(0, '#030814');
    base.addColorStop(1, '#061428');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.42, 0, w * 0.5, h * 0.42, Math.max(w, h) * 0.6);
    glow.addColorStop(0, 'rgba(40, 140, 150, 0.16)');
    glow.addColorStop(1, 'rgba(40, 140, 150, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    this.back.draw(ctx, w, h, t, k, { x: look.x * -0.012, y: look.y * -0.012 }, 0.9);
    this.front.draw(ctx, w, h, t + 40, k, { x: look.x * -0.03, y: look.y * -0.03 }, 0.55);

    // Motes rising slowly, twinkling.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.motes) {
      m.x = (m.x + m.vx * dt + 1) % 1;
      m.y = (m.y + m.vy * dt + 1) % 1;
      const a = 0.25 + 0.25 * Math.sin(t * 1.3 + m.tw);
      ctx.fillStyle = `rgba(170, 245, 235, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc((m.x + look.x * -0.05 * m.r * 0.3) * w, (m.y + look.y * -0.05 * m.r * 0.3) * h, m.r * k, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Vignette.
    const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.6);
    v.addColorStop(0, 'rgba(1, 3, 10, 0)');
    v.addColorStop(1, 'rgba(1, 3, 10, 0.75)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);

    // Grain, moved every frame.
    this.grain ??= makeGrain(ctx);
    if (this.grain) {
      ctx.save();
      ctx.globalAlpha = 0.06;
      ctx.globalCompositeOperation = 'overlay';
      const ox = Math.floor(Math.random() * 128);
      const oy = Math.floor(Math.random() * 128);
      ctx.translate(-ox, -oy);
      ctx.fillStyle = this.grain;
      ctx.fillRect(0, 0, w + ox, h + oy);
      ctx.restore();
    }
  }
}

function makeGrain(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  if (!g) return null;
  const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = Math.random() * 255;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return ctx.createPattern(c, 'repeat');
}
