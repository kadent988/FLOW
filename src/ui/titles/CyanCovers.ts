/**
 * The second set of stage covers (owner 2026-12-07: simplified, one or two colours, very patchy and grainy,
 * like a vintage cyanotype print). Each cover is painted once into a canvas: simple silhouettes laid down as
 * "exposure" (ink density) on an ink plate, with paper cut back out of it, then printed through a patchy
 * density field and fine grain onto cream paper. Mostly bare paper, as ORIGIN and ALONE (the owner's favourites). One Prussian-blue ink everywhere; a rust second ink only on
 * a few focal points. Shapes, ink colours and texture amounts are proposals.
 */
export const CYAN_W = 640;
export const CYAN_H = 1400;

type Rgb = [number, number, number];
const PAPER: Rgb = [236, 231, 216];
const INK: Rgb = [24, 58, 118];
const INK_THIN: Rgb = [92, 128, 178];
const RUST: Rgb = [164, 66, 40];
const TAU = Math.PI * 2;

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Not willReadFrequently: that keeps the canvas on the CPU, where every blur filter is very slow (the title
// took about 4.5 s to paint its covers). Each canvas is read back only once or twice.
function canvas(w = CYAN_W, h = CYAN_H): { c: HTMLCanvasElement; x: CanvasRenderingContext2D } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return { c, x: c.getContext('2d')! };
}

/** A plate to expose: `ink(a)` lays ink of density a, `cut(a)` takes it back off (paper shows). */
class Plate {
  readonly c: HTMLCanvasElement;
  readonly x: CanvasRenderingContext2D;
  constructor() {
    ({ c: this.c, x: this.x } = canvas());
  }
  ink(a: number, blur = 0): CanvasRenderingContext2D {
    const x = this.x;
    x.globalCompositeOperation = 'source-over';
    x.fillStyle = x.strokeStyle = `rgba(0,0,0,${a})`;
    x.filter = blur > 0 ? `blur(${blur}px)` : 'none';
    return x;
  }
  cut(a: number, blur = 0): CanvasRenderingContext2D {
    const x = this.ink(a, blur);
    x.globalCompositeOperation = 'destination-out';
    return x;
  }
}

// --- shapes ---------------------------------------------------------------------------------------

function blob(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, rand: () => number, wob = 0.1, n = 12, sx = 1, sy = 1): void {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const k = r * (1 + (rand() * 2 - 1) * wob);
    pts.push([cx + Math.cos(a) * k * sx, cy + Math.sin(a) * k * sy]);
  }
  const mid = (i: number): [number, number] => {
    const p = pts[i % n]!;
    const q = pts[(i + 1) % n]!;
    return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  };
  x.beginPath();
  x.moveTo(...mid(n - 1));
  for (let i = 0; i < n; i++) x.quadraticCurveTo(pts[i]![0], pts[i]![1], ...mid(i));
  x.closePath();
}

function bird(x: CanvasRenderingContext2D, cx: number, cy: number, s: number, ang: number, flap: number): void {
  x.save();
  x.translate(cx, cy);
  x.rotate(ang);
  x.beginPath();
  x.ellipse(0, 0, s * 0.55, s * 0.16, 0, 0, TAU);
  x.fill();
  for (const side of [-1, 1]) {
    x.beginPath();
    x.moveTo(-s * 0.15, 0);
    x.quadraticCurveTo(-s * 0.1, side * s * (0.5 + flap * 0.3), -s * 0.45, side * s * (0.9 + flap * 0.2));
    x.quadraticCurveTo(s * 0.15, side * s * 0.45, s * 0.2, 0);
    x.fill();
  }
  x.beginPath();
  x.moveTo(-s * 0.5, 0);
  x.lineTo(-s * 0.85, -s * 0.14);
  x.lineTo(-s * 0.85, s * 0.14);
  x.fill();
  x.restore();
}

function fish(x: CanvasRenderingContext2D, cx: number, cy: number, len: number, ang: number): void {
  x.save();
  x.translate(cx, cy);
  x.rotate(ang);
  x.beginPath();
  x.moveTo(-len * 0.5, 0);
  x.quadraticCurveTo(-len * 0.1, -len * 0.32, len * 0.35, -len * 0.04);
  x.lineTo(len * 0.62, -len * 0.26);
  x.quadraticCurveTo(len * 0.52, 0, len * 0.62, len * 0.26);
  x.lineTo(len * 0.35, len * 0.04);
  x.quadraticCurveTo(-len * 0.1, len * 0.32, -len * 0.5, 0);
  x.fill();
  x.restore();
}

function star(x: CanvasRenderingContext2D, cx: number, cy: number, r: number, points: number, inner: number): void {
  x.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const a = (i / (points * 2)) * TAU - Math.PI / 2;
    const k = i % 2 ? r * inner : r;
    x.lineTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k);
  }
  x.closePath();
  x.fill();
}

/** Brush marks along the edges, where the emulsion was painted on by hand. */
function brushEdges(p: Plate, rand: () => number, strength: number): void {
  const x = p.ink(0.5 * strength, 1.2);
  for (let i = 0; i < 26; i++) {
    const side = i % 3;
    x.globalAlpha = 0.3 + 0.7 * rand();
    x.lineWidth = 6 + rand() * 30;
    x.lineCap = 'round';
    x.beginPath();
    if (side === 0) {
      const y = rand() * 70;
      const a = rand() * CYAN_W;
      x.moveTo(a, y);
      x.lineTo(a + 40 + rand() * 220, y + (rand() - 0.5) * 20);
    } else {
      const xx = side === 1 ? rand() * 16 : CYAN_W - rand() * 16;
      const y = rand() * CYAN_H;
      x.moveTo(xx, y);
      x.lineTo(xx + (rand() - 0.5) * 10, y + 60 + rand() * 300);
    }
    x.stroke();
  }
  x.globalAlpha = 1;
}

/** Ink splatters and the odd drip. */
function splatter(p: Plate, rand: () => number, n: number, area = { x: 0, y: 0, w: CYAN_W, h: CYAN_H }): void {
  const x = p.ink(0.9);
  for (let i = 0; i < n; i++) {
    const cx = area.x + rand() * area.w;
    const cy = area.y + rand() * area.h;
    const r = rand() < 0.93 ? 0.8 + rand() * 2.5 : 3 + rand() * 6;
    x.globalAlpha = 0.5 + 0.5 * rand();
    x.beginPath();
    x.arc(cx, cy, r, 0, TAU);
    x.fill();
  }
  x.globalAlpha = 1;
}

/** A dry-brushed block, like the strip at the foot of a cyanotype. */
function band(p: Plate, rand: () => number, y0: number, y1: number, a: number): void {
  const x = p.ink(a, 0.8);
  x.lineCap = 'round';
  for (let y = y0; y < y1; y += 5) {
    x.globalAlpha = 0.25 + 0.75 * rand();
    x.lineWidth = 6 + rand() * 14;
    x.beginPath();
    x.moveTo(-20 + rand() * 30, y + rand() * 4);
    x.lineTo(CYAN_W + 20 - rand() * 60, y + (rand() - 0.5) * 6);
    x.stroke();
  }
  x.globalAlpha = 1;
  // Scratches of paper through it.
  const c = p.cut(0.8, 0.5);
  for (let i = 0; i < 40; i++) {
    c.lineWidth = 1 + rand() * 3;
    c.beginPath();
    const sx = rand() * CYAN_W;
    const sy = y0 + rand() * (y1 - y0);
    c.moveTo(sx, sy);
    c.lineTo(sx + 10 + rand() * 60, sy + (rand() - 0.5) * 12);
    c.stroke();
  }
}

// --- the six covers -------------------------------------------------------------------------------

function origin(p: Plate, a: Plate, rand: () => number): void {
  const focal = { x: 360, y: 720 };
  // Ghosts of cells, overlapping exposures; rings, as their insides let light through.
  for (let i = 0; i < 34; i++) {
    const r = 28 + rand() * 70;
    const cx = rand() * CYAN_W;
    const cy = 90 + rand() * 1050;
    if (Math.hypot(cx - focal.x, cy - focal.y) < 190 + r) continue;
    const x = p.ink(0.25 + rand() * 0.55, rand() < 0.5 ? 2.2 : 0.6);
    blob(x, cx, cy, r, rand, 0.08);
    x.fill();
    const c = p.cut(0.85, 0.8);
    blob(c, cx + r * 0.08, cy - r * 0.05, r * 0.62, rand, 0.12);
    c.fill();
    if (rand() < 0.6) {
      const d = p.ink(0.8);
      d.beginPath();
      d.arc(cx + r * 0.15, cy - r * 0.1, r * 0.16, 0, TAU);
      d.fill();
    }
  }
  // The one solid cell, in the second ink, and its first duplicates trailing behind.
  for (const [cx, cy, r] of [[250, 870, 40], [185, 945, 30], [140, 1015, 22], [focal.x, focal.y, 118]] as const) {
    const x = a.ink(0.95, 0.6);
    blob(x, cx, cy, r, rand, 0.05);
    x.fill();
    const n = p.ink(0.95, 0.4);
    n.beginPath();
    n.arc(cx + r * 0.1, cy - r * 0.06, r * 0.34, 0, TAU);
    n.fill();
  }
  const h = a.cut(0.9, 1);
  h.lineWidth = 12;
  h.lineCap = 'round';
  h.beginPath();
  h.arc(focal.x, focal.y, 88, Math.PI * 1.05, Math.PI * 1.45);
  h.stroke();
  band(p, rand, 1160, 1400, 0.9);
  splatter(p, rand, 120);
  brushEdges(p, rand, 1);
}

/** A fern or grass sprig growing from (x, y): a curved stem with paired leaflets, smaller toward the tip. */
function fern(x: CanvasRenderingContext2D, bx: number, by: number, height: number, lean: number, rand: () => number): void {
  const tipX = bx + lean * height;
  const tipY = by - height;
  const cX = bx + lean * height * 0.15;
  const cY = by - height * 0.55;
  const at = (t: number): [number, number] => [(1 - t) ** 2 * bx + 2 * (1 - t) * t * cX + t * t * tipX, (1 - t) ** 2 * by + 2 * (1 - t) * t * cY + t * t * tipY];
  x.lineCap = 'round';
  x.lineWidth = Math.max(2, height * 0.012);
  x.beginPath();
  x.moveTo(bx, by);
  x.quadraticCurveTo(cX, cY, tipX, tipY);
  x.stroke();
  for (let t = 0.1; t < 0.97; t += 0.055) {
    const [px, py] = at(t);
    const [qx, qy] = at(Math.min(1, t + 0.01));
    const dir = Math.atan2(qy - py, qx - px);
    const size = height * 0.16 * (1 - t * 0.85) * (0.85 + 0.3 * rand());
    for (const side of [-1, 1]) {
      const a = dir + side * (Math.PI / 2 - 0.5);
      x.beginPath();
      x.ellipse(px + Math.cos(a) * size * 0.5, py + Math.sin(a) * size * 0.5, size * 0.55, size * 0.16, a, 0, TAU);
      x.fill();
    }
  }
}

/** A row of buildings along y, some with spires; windows left as paper. */
function skyline(p: Plate, y: number, a: number, blur: number, rand: () => number, tall: number): void {
  const x = p.ink(a, blur);
  let cx = -20;
  while (cx < CYAN_W + 20) {
    const w = 26 + rand() * 60;
    const h = tall * (0.3 + rand() * 0.7);
    x.fillRect(cx, y - h, w - 3, h + 200);
    if (rand() < 0.25) {
      x.beginPath();
      x.moveTo(cx + w * 0.3, y - h);
      x.lineTo(cx + w * 0.45, y - h - 40 - rand() * 60);
      x.lineTo(cx + w * 0.6, y - h);
      x.fill();
    }
    if (a > 0.6) {
      const c = p.cut(0.85);
      for (let wy = y - h + 10; wy < y - 8; wy += 14) for (let wx = cx + 6; wx < cx + w - 10; wx += 11) if (rand() < 0.3) c.fillRect(wx, wy, 4, 6);
      p.ink(a, blur);
    }
    cx += w;
  }
}

function hunt(p: Plate, a: Plate, rand: () => number): void {
  // A shoal fleeing up and left in overlapping exposures, like birds on the old prints.
  for (let i = 0; i < 46; i++) {
    const t = rand();
    const cx = 40 + t * 520 + (rand() - 0.5) * 220;
    const cy = 1060 - t * 820 + (rand() - 0.5) * 260;
    const ghost = rand() < 0.55;
    fish(p.ink(ghost ? 0.2 + rand() * 0.3 : 0.65 + rand() * 0.35, ghost ? 2.5 + rand() * 2 : 0.5), cx, cy, 28 + rand() * 46, 0.62 + (rand() - 0.5) * 0.35);
  }
  // The one being chased, in rust.
  fish(a.ink(0.95, 0.4), 250, 520, 78, 0.6);
  // What chases them: a huge shadow below, barely there.
  const s = p.ink(0.26, 7);
  s.save();
  s.translate(450, 1130);
  s.rotate(Math.PI + 0.55);
  s.beginPath();
  s.moveTo(-430, 0);
  s.quadraticCurveTo(-120, -150, 330, -30);
  s.quadraticCurveTo(380, 0, 330, 40);
  s.quadraticCurveTo(-120, 130, -430, 0);
  s.fill();
  s.beginPath();
  s.moveTo(-60, -95);
  s.lineTo(30, -230);
  s.lineTo(80, -80);
  s.fill();
  s.beginPath();
  s.moveTo(-420, 0);
  s.lineTo(-560, -120);
  s.lineTo(-520, 0);
  s.lineTo(-560, 110);
  s.fill();
  s.restore();
  // The surface, dry-brushed along the top.
  const w = p.ink(0.55, 1);
  w.lineCap = 'round';
  for (let k = 0; k < 3; k++) {
    w.lineWidth = 5 - k;
    w.globalAlpha = 0.9 - k * 0.25;
    w.beginPath();
    for (let xx = -10; xx <= CYAN_W + 10; xx += 8) w.lineTo(xx, 70 + k * 22 + Math.sin(xx * 0.045 + k) * 8);
    w.stroke();
  }
  w.globalAlpha = 1;
  splatter(p, rand, 110);
  brushEdges(p, rand, 1);
}

function breathe(p: Plate, a: Plate, rand: () => number): void {
  // A pressed-plant print: ferns and grasses rising from the ground, faint ones behind solid ones.
  for (let i = 0; i < 7; i++) fern(p.ink(0.18 + rand() * 0.2, 3 + rand() * 3), 40 + rand() * 560, 1250, 380 + rand() * 420, (rand() - 0.5) * 0.6, rand);
  const solid = [[170, 1250, 720, -0.12], [420, 1250, 560, 0.18], [300, 1250, 380, 0.05]] as const;
  for (const [bx, by, h, lean] of solid) fern(p.ink(0.92, 0.5), bx, by, h, lean, rand);
  // Grass blades along the ground.
  const g = p.ink(0.7, 0.6);
  g.lineCap = 'round';
  for (let i = 0; i < 60; i++) {
    const bx = rand() * CYAN_W;
    g.lineWidth = 2 + rand() * 3;
    g.beginPath();
    g.moveTo(bx, 1255);
    g.quadraticCurveTo(bx + (rand() - 0.5) * 30, 1215, bx + (rand() - 0.5) * 60, 1160 - rand() * 90);
    g.stroke();
  }
  // The curve of the world, brushed, and the sun that grew it.
  band(p, rand, 1250, 1400, 0.85);
  const sun = a.ink(0.9, 0.8);
  blob(sun, 470, 260, 74, rand, 0.04, 16);
  sun.fill();
  const rays = p.ink(0.45, 1.5);
  rays.lineCap = 'round';
  rays.lineWidth = 5;
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * TAU + 0.1;
    rays.beginPath();
    rays.moveTo(470 + Math.cos(ang) * 100, 260 + Math.sin(ang) * 100);
    rays.lineTo(470 + Math.cos(ang) * 150, 260 + Math.sin(ang) * 150);
    rays.stroke();
  }
  for (let i = 0; i < 5; i++) bird(p.ink(0.3 + rand() * 0.6, rand() < 0.5 ? 2 : 0.5), 120 + rand() * 260, 200 + rand() * 260, 20 + rand() * 18, -0.25 + (rand() - 0.5) * 0.5, rand());
  splatter(p, rand, 90);
  brushEdges(p, rand, 1);
}

function civilization(p: Plate, a: Plate, rand: () => number): void {
  // A city exposed several times over, rising: faint far rows, one solid near row with lit windows.
  skyline(p, 1080, 0.16, 4, rand, 520);
  skyline(p, 1140, 0.3, 2, rand, 380);
  skyline(p, 1230, 0.92, 0.5, rand, 240);
  band(p, rand, 1240, 1400, 0.9);
  // The rocket leaving it all: a long faint trail, a rust flame, a small solid rocket.
  const t = p.ink(0.22, 6);
  t.beginPath();
  t.moveTo(330, 930);
  t.quadraticCurveTo(300, 600, 360, 380);
  t.lineTo(392, 380);
  t.quadraticCurveTo(340, 620, 390, 930);
  t.fill();
  const f = a.ink(0.95, 1.2);
  f.beginPath();
  f.moveTo(364, 360);
  f.quadraticCurveTo(378, 470, 392, 360);
  f.fill();
  const r = p.ink(1, 0.4);
  r.save();
  r.translate(378, 290);
  r.rotate(0.12);
  r.beginPath();
  r.moveTo(0, -90);
  r.quadraticCurveTo(30, -40, 24, 66);
  r.lineTo(-24, 66);
  r.quadraticCurveTo(-30, -40, 0, -90);
  r.fill();
  r.beginPath();
  r.moveTo(-22, 26);
  r.lineTo(-48, 76);
  r.lineTo(-22, 66);
  r.moveTo(22, 26);
  r.lineTo(48, 76);
  r.lineTo(22, 66);
  r.fill();
  r.restore();
  const win = p.cut(1, 0.3);
  win.beginPath();
  win.arc(374, 262, 9, 0, TAU);
  win.fill();
  // Smoke drifting off over the roofs.
  for (let i = 0; i < 10; i++) {
    const s = p.ink(0.12 + rand() * 0.12, 5);
    blob(s, 220 + rand() * 260, 760 + rand() * 260, 50 + rand() * 60, rand, 0.25);
    s.fill();
  }
  splatter(p, rand, 100);
  brushEdges(p, rand, 1);
}

function expansion(p: Plate, a: Plate, rand: () => number): void {
  // A star chart: plotted on paper, faint orbits, a ghosted spiral, the relit constellation in ink.
  const o = p.ink(0.35, 0.6);
  o.lineWidth = 1.5;
  for (const r of [160, 290, 420, 560]) {
    o.beginPath();
    o.ellipse(320, 640, r, r * 0.92, 0.2, 0, TAU);
    o.stroke();
  }
  o.setLineDash([3, 9]);
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * TAU;
    o.beginPath();
    o.moveTo(320, 640);
    o.lineTo(320 + Math.cos(ang) * 600, 640 + Math.sin(ang) * 600);
    o.stroke();
  }
  o.setLineDash([]);
  const sp = p.ink(0.25, 5);
  sp.lineCap = 'round';
  for (let arm = 0; arm < 2; arm++) {
    sp.lineWidth = 26;
    sp.beginPath();
    for (let t = 0; t < 1; t += 0.02) {
      const ang = arm * Math.PI + t * 5;
      const rr = 20 + t * 230;
      sp.lineTo(200 + Math.cos(ang) * rr, 1040 + Math.sin(ang) * rr * 0.55);
    }
    sp.stroke();
  }
  for (let i = 0; i < 150; i++) {
    const s = p.ink(0.3 + rand() * 0.7, rand() < 0.3 ? 1.5 : 0);
    s.beginPath();
    s.arc(rand() * CYAN_W, rand() * CYAN_H, 0.8 + rand() * 2.6, 0, TAU);
    s.fill();
  }
  const dim: [number, number][] = [[430, 960], [520, 1060], [470, 1170], [360, 1120]];
  const lit: [number, number][] = [[90, 330], [190, 420], [170, 560], [300, 530], [400, 420]];
  const d = p.ink(0.35, 1.5);
  d.lineWidth = 2;
  d.setLineDash([6, 10]);
  d.beginPath();
  dim.forEach(([x, y], i) => (i ? d.lineTo(x, y) : d.moveTo(x, y)));
  d.stroke();
  d.setLineDash([]);
  for (const [x, y] of dim) star(d, x, y, 13, 4, 0.35);
  const l = p.ink(1, 0.3);
  l.lineWidth = 3.5;
  l.beginPath();
  lit.forEach(([x, y], i) => (i ? l.lineTo(x, y) : l.moveTo(x, y)));
  l.stroke();
  for (const [x, y] of lit) star(l, x, y, 22, 4, 0.33);
  const tr = p.ink(0.5, 1.5);
  tr.lineWidth = 4;
  tr.lineCap = 'round';
  tr.beginPath();
  tr.moveTo(400, 420);
  tr.bezierCurveTo(500, 360, 540, 260, 500, 200);
  tr.stroke();
  // The bright one, in rust.
  star(a.ink(0.95, 0.5), 500, 180, 58, 8, 0.42);
  splatter(p, rand, 80);
  brushEdges(p, rand, 1);
}

function alone(p: Plate, a: Plate, rand: () => number): void {
  // Nearly blank paper: a thin trail of small shapes, fading, ending at one mark.
  const pts: [number, number][] = [];
  let x = 90;
  let y = 1220;
  let ang = -0.9;
  for (let i = 0; i < 46; i++) {
    const to = Math.atan2(260 - y, 520 - x);
    ang += (rand() - 0.5) * 1 + Math.atan2(Math.sin(to - ang), Math.cos(to - ang)) * 0.2;
    x += Math.cos(ang) * 24;
    y += Math.sin(ang) * 24;
    pts.push([x, y]);
  }
  const ln = p.ink(0.85, 0.5);
  ln.lineWidth = 2.5;
  ln.lineCap = ln.lineJoin = 'round';
  ln.beginPath();
  pts.forEach(([px, py], i) => (i ? ln.lineTo(px, py) : ln.moveTo(px, py)));
  ln.stroke();
  pts.forEach(([px, py], i) => {
    if (i % 3 !== 0) return;
    const k = 1 - i / pts.length;
    const s = 10 + 26 * k * (0.5 + 0.5 * rand());
    const sh = p.ink(0.2 + 0.6 * k, rand() < 0.5 ? 1.5 : 0.4);
    const kind = (i / 3) % 4;
    sh.save();
    sh.translate(px + (rand() - 0.5) * 30, py + (rand() - 0.5) * 30);
    sh.rotate(rand() * TAU);
    sh.beginPath();
    if (kind === 0) sh.arc(0, 0, s, 0, TAU);
    else if (kind === 1) sh.rect(-s, -s, s * 2, s * 2);
    else if (kind === 2) {
      sh.moveTo(0, -s);
      sh.lineTo(s, s * 0.8);
      sh.lineTo(-s, s * 0.8);
      sh.closePath();
    } else sh.rect(-s * 1.4, -s * 0.35, s * 2.8, s * 0.7);
    sh.fill();
    sh.restore();
  });
  // One small red triangle along the way (owner 2026-12-07).
  const [tx, ty] = pts[Math.floor(pts.length * 0.62)]!;
  const tr = a.ink(0.95, 0.4);
  tr.beginPath();
  tr.moveTo(tx + 34, ty - 4);
  tr.lineTo(tx + 52, ty + 26);
  tr.lineTo(tx + 16, ty + 26);
  tr.closePath();
  tr.fill();
  const [ex, ey] = pts.at(-1)!;
  const d = p.ink(1, 0.3);
  d.beginPath();
  d.arc(ex, ey, 8, 0, TAU);
  d.fill();
  d.lineWidth = 2;
  d.beginPath();
  d.arc(ex, ey, 22, 0, TAU);
  d.stroke();
  splatter(p, rand, 25);
  brushEdges(p, rand, 0.35);
}

const COVERS = [origin, hunt, breathe, civilization, expansion, alone];

// --- printing -------------------------------------------------------------------------------------

/** A patchy density field (0..255): random cells at three scales, smoothed by scaling up. */
function density(rand: () => number): Uint8ClampedArray {
  const { c, x } = canvas();
  x.fillStyle = 'rgb(128,128,128)';
  x.fillRect(0, 0, CYAN_W, CYAN_H);
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  for (const [cell, a] of [[90, 0.6], [26, 0.45], [7, 0.3]] as const) {
    const w = Math.ceil(CYAN_W / cell) + 1;
    const h = Math.ceil(CYAN_H / cell) + 1;
    const small = canvas(w, h);
    const img = small.x.createImageData(w, h);
    for (let i = 0; i < w * h; i++) {
      const v = Math.floor(rand() * 256);
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    small.x.putImageData(img, 0, 0);
    x.globalAlpha = a;
    x.drawImage(small.c, 0, 0, w * cell, h * cell);
  }
  return x.getImageData(0, 0, CYAN_W, CYAN_H).data;
}

/** A printed cover: the picture, the rust ink alone (its alpha is where the red is) and where the red sits. */
export type CyanPrint = { print: HTMLCanvasElement; accent: HTMLCanvasElement; focusX: number; focusY: number };

/** Stage i's cover, printed onto paper. */
export function paintCyanCover(i: number): CyanPrint {
  const rand = rng(9001 + i * 7919);
  const plate = new Plate();
  const accent = new Plate();
  COVERS[i]!(plate, accent, rand);
  const inkA = plate.x.getImageData(0, 0, CYAN_W, CYAN_H).data;
  const accA = accent.x.getImageData(0, 0, CYAN_W, CYAN_H).data;
  const dens = density(rand);
  const stain = density(rand);
  const out = canvas();
  const img = out.x.createImageData(CYAN_W, CYAN_H);
  const o = img.data;
  for (let p = 0; p < CYAN_W * CYAN_H; p++) {
    const q = p * 4;
    const d = dens[q]! / 255;
    const grain = rand();
    // Paper: faintly stained and grainy.
    const shade = 0.955 + 0.06 * (stain[q]! / 255) + (grain - 0.5) * 0.05;
    let r = PAPER[0] * shade;
    let g = PAPER[1] * shade;
    let b = PAPER[2] * shade;
    // Ink, printed through the patchy density; thin ink is paler and bluer.
    const ia = inkA[q + 3]! / 255;
    if (ia > 0.003) {
      let k = ia * (0.5 + 1.1 * (d - 0.5) + 0.5 + (grain - 0.5) * 0.35);
      if (grain < 0.025 * ia) k *= 0.3; // pinholes
      k = Math.max(0, Math.min(1, k));
      const t = Math.min(1, k * 1.25);
      const ink0 = INK_THIN[0] + (INK[0] - INK_THIN[0]) * t;
      const ink1 = INK_THIN[1] + (INK[1] - INK_THIN[1]) * t;
      const ink2 = INK_THIN[2] + (INK[2] - INK_THIN[2]) * t;
      r += (ink0 - r) * k;
      g += (ink1 - g) * k;
      b += (ink2 - b) * k;
    }
    const aa = accA[q + 3]! / 255;
    if (aa > 0.003) {
      const k = Math.max(0, Math.min(1, aa * (0.6 + 0.8 * (d - 0.5) + 0.35 + (grain - 0.5) * 0.3)));
      r += (RUST[0] - r) * k;
      g += (RUST[1] - g) * k;
      b += (RUST[2] - b) * k;
    }
    o[q] = r;
    o[q + 1] = g;
    o[q + 2] = b;
    o[q + 3] = 255;
  }
  out.x.putImageData(img, 0, 0);
  // Where the rust sits (its weighted middle), for the depth of field to focus on.
  let sum = 0;
  let sx = 0;
  let sy = 0;
  for (let p = 0; p < CYAN_W * CYAN_H; p += 3) {
    const aa = accA[p * 4 + 3]!;
    if (aa < 8) continue;
    sum += aa;
    sx += (p % CYAN_W) * aa;
    sy += Math.floor(p / CYAN_W) * aa;
  }
  const focusX = sum > 0 ? sx / sum / CYAN_W : 0.5;
  const focusY = sum > 0 ? sy / sum / CYAN_H : 0.5;
  return { print: out.c, accent: accent.c, focusX, focusY };
}
