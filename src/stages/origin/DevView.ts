/**
 * The lab's dev view (owner 2026-12-05, log entry 120): a mass number floats over every round body in
 * the world — the main cell, duplicates, prey, hunters, carriers, the boss, food, traps — and, while the
 * lab is paused (a middle click frees the mouse), pointing at one shows a card with its full detail.
 * Mass is radius squared (`massOf` in OriginSim.ts), the same measure a reorganize already sums.
 *
 * The texts (`*Info`) and `nearestTarget` are pure and tested; only the two `draw*` functions touch a
 * canvas. Nothing here runs outside the lab.
 */
import { massOf, type Cell, type Enemy, type Nutrient, type Trap } from './OriginSim.js';
import { mutationName } from './Mutations.js';

export interface DevInfo {
  title: string;
  lines: string[];
}

const round = (n: number): number => Math.round(n * 10) / 10;
const pct = (n: number): string => `${Math.round(n * 100)}%`;

/** One of the world's round bodies, in screen space, ready for `nearestTarget` and the two draw calls. */
export interface DevTarget {
  x: number;
  y: number;
  /** Screen radius. */
  r: number;
  mass: number;
  info: () => DevInfo;
}

export function cellInfo(c: Cell, mass: number): DevInfo {
  const lines = [`Mass ${round(mass)}`, `Radius ${round(c.radius)}`];
  if (c.isMain) lines.push('Hunger —  (the main cell is never hungry)');
  else lines.push(`Hunger ${pct(c.hunger)}`, `Growth ${pct(c.growth)}`, `State ${c.state}`);
  if (c.mutation) lines.push(`Mutation ${mutationName(c.mutation)}${c.mutation.toxic ? ' (toxic)' : ''}`);
  if (c.toxicLife > 0) lines.push(`Dies of it in ${round(c.toxicLife)} s`);
  if (c.harm > 0) lines.push(`Worn ${pct(c.harm)}`);
  return { title: c.isMain ? 'Main cell' : 'Duplicate', lines };
}

export function enemyInfo(e: Enemy, mass: number): DevInfo {
  const lines = [`Mass ${round(mass)}`, `Radius ${round(e.radius)}`, `Size stage ${e.stage}`];
  if (e.kind === 'hunter') {
    lines.push(e.breeder ? 'Breeder (slow, divides often)' : 'Chaser (fast, rarely divides)', `Eaten ${e.eaten}`, `Divides in ${round(e.divideTimer)} s`, `Generation ${e.generation}`);
  } else if (e.kind === 'prey') {
    lines.push(`Divides in ${round(e.divideTimer)} s`, `Generation ${e.generation}`);
  } else if (e.kind === 'giant') {
    lines.push('Giant (worn down like a carrier)', `Health ${round(e.hp)} / ${round(e.maxHp)}`, `Attackers ${e.attackers}`);
  } else if (e.kind === 'carrier' || e.kind === 'toxic') {
    if (e.mutation) lines.push(`Carries ${mutationName(e.mutation)}${e.mutation.toxic ? ' (toxic)' : ''}`);
    lines.push(`Health ${round(e.hp)} / ${round(e.maxHp)}`, `Attackers ${e.attackers}`);
    if (e.antidote) lines.push('Antidote');
  } else if (e.kind === 'boss') {
    lines.push(e.orbiting ? 'Orbiting (found you)' : 'Hunting (not found you yet)');
  }
  // A boss's minion is spawned as an ordinary hunter marked `minion` (its own kind never changes).
  if (e.minion) lines.push('Boss minion');
  if (e.venom) lines.push('Venomous');
  if (e.held > 0) lines.push(`Held ${round(e.held)} s`);
  if (e.bleed > 0) lines.push(`Bleeding ${round(e.bleed)} s`);
  if (e.plagued > 0) lines.push(`Plagued ${round(e.plagued)} s`);
  if (e.riders > 0) lines.push(`Ridden by ${e.riders}`);
  return { title: cap(e.kind) + (e.minion ? ' minion' : ''), lines: lines.filter(Boolean) };
}

export function nutrientInfo(n: Nutrient, radius: number, mass: number): DevInfo {
  return { title: 'Food', lines: [`Mass ${round(mass)}`, `Radius ${round(radius)}`, `Size ${n.size ?? 1}×`] };
}

export function trapInfo(t: Trap, mass: number): DevInfo {
  return { title: t.bait ? 'Bait (looks like food)' : 'Toxic trap', lines: [`Mass ${round(mass)}`, `Radius ${round(t.radius)}`] };
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The target nearest the cursor, counting anything within `slack` pixels of its edge as a hit (pure). */
export function nearestTarget(targets: readonly DevTarget[], x: number, y: number, slack = 10): DevTarget | null {
  let best: DevTarget | null = null;
  let closest = Infinity;
  for (const t of targets) {
    const d = Math.hypot(x - t.x, y - t.y) - Math.max(t.r, slack);
    if (d < closest) {
      closest = d;
      best = t;
    }
  }
  return closest <= 0 ? best : null;
}

/** A small, quiet mass number under every body (always on with the dev view). */
export function drawMassTag(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, mass: number, scale: number): void {
  if (r < 2) return;
  const text = Math.round(mass).toString();
  ctx.save();
  ctx.font = `${Math.max(9, 10 * scale)}px "Consolas", "Segoe UI", monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = 'rgba(0, 10, 10, 0.65)';
  ctx.strokeText(text, x, y + r + 2);
  ctx.fillStyle = 'rgba(160, 255, 235, 0.85)';
  ctx.fillText(text, x, y + r + 2);
  ctx.restore();
}

/** The detail card for whatever the cursor points at (while the lab is paused), plus a ring round it. */
export function drawInfoCard(ctx: CanvasRenderingContext2D, target: DevTarget, cx: number, cy: number, width: number, height: number, scale: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 230, 140, 0.9)';
  ctx.lineWidth = Math.max(1.5, 2 * scale);
  ctx.beginPath();
  ctx.arc(target.x, target.y, target.r + 3 * scale, 0, Math.PI * 2);
  ctx.stroke();

  const info = target.info();
  const font = Math.max(11, 13 * scale);
  ctx.font = `600 ${font}px "Segoe UI", sans-serif`;
  const titleW = ctx.measureText(info.title).width;
  ctx.font = `${Math.max(10, 12 * scale)}px "Consolas", "Segoe UI", monospace`;
  const lineW = info.lines.reduce((m, l) => Math.max(m, ctx.measureText(l).width), 0);
  const w = Math.max(titleW, lineW) + 24 * scale;
  const h = font * 1.5 + info.lines.length * font * 1.35 + 14 * scale;
  let x = cx + 18 * scale;
  let y = cy + 18 * scale;
  if (x + w > width) x = cx - w - 18 * scale;
  if (y + h > height) y = cy - h - 18 * scale;
  x = Math.max(4, x);
  y = Math.max(4, y);

  ctx.fillStyle = 'rgba(6, 18, 22, 0.88)';
  ctx.strokeStyle = 'rgba(255, 230, 140, 0.55)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6 * scale);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.font = `600 ${font}px "Segoe UI", sans-serif`;
  ctx.fillStyle = 'rgba(255, 240, 200, 0.95)';
  ctx.fillText(info.title, x + 10 * scale, y + 8 * scale);
  ctx.font = `${Math.max(10, 12 * scale)}px "Consolas", "Segoe UI", monospace`;
  ctx.fillStyle = 'rgba(210, 250, 245, 0.9)';
  let ly = y + 8 * scale + font * 1.4;
  for (const line of info.lines) {
    ctx.fillText(line, x + 10 * scale, ly);
    ly += font * 1.35;
  }
  ctx.restore();
}
