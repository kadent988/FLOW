/**
 * A live demo for a find's card (owner 2026-12-08: "a little video to show it doing its ability"): a tiny
 * real ORIGIN world (the game's own rules, a quiet config) with a few duplicates carrying the mutation, your
 * cell circling slowly, and the enemy its ability works on. It restarts every few seconds. Drawn simply
 * inside the card's lens; the duplicates wear their real models through the card's portrait.
 */
import { DNA_FIND, hyperId, kindId, type FindId } from './Discovery.js';
import { demoFoe, findMutation, FINAL_TREE } from './FindDetails.js';
import { mutationOfKind, type FinalKind, type Mutation } from './Mutations.js';
import { OriginSim } from './OriginSim.js';

type Rgb = [number, number, number];
type Portrait = (ctx: CanvasRenderingContext2D, id: FindId, x: number, y: number, r: number, age: number) => boolean;

const QUIET = {
  nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, enemyStartLevel: 99, hunterStartLevel: 99,
  mutationStartLevel: 99, zonesOn: false, currentsOn: false, hungerRates: [0], despawnDistance: 1e9, antidoteChance: 0, bossOnFinal: false, goal: 1e9,
};
/** Seconds a round lasts, and world units from the middle of the lens to its edge. */
const ROUND = 8;
const SPAN = 140;
const C = 500;
const FOE: Record<string, Rgb> = { hunter: [255, 120, 100], prey: [200, 235, 190], toxic: [150, 225, 90], carrier: [230, 210, 255] };
const rgba = (c: Rgb, a: number): string => `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${a})`;

export class MutationDemo {
  private sim!: OriginSim;
  private t = 0;
  private round = 0;

  constructor(private readonly id: FindId) {
    this.reset();
  }

  private reset(): void {
    const sim = new OriginSim(1000, 1000, 11 + this.round++, { ...QUIET });
    sim.resize(1000, 1000, 1);
    sim.step(1 / 60, this.input(0));
    this.sim = sim;
    this.t = 0;
    const [type, rest] = this.id.split(':') as [string, string];
    if (type === 'final') {
      for (const k of FINAL_TREE[rest as FinalKind]) sim.addToDNA(mutationOfKind(k));
      sim.bondDNA();
      sim.bondDNA();
      if (rest !== 'leviathan') for (let i = 0; i < 6; i++) sim.labBirth(undefined);
    } else {
      const m = findMutation(this.id);
      for (let i = 0; i < 4; i++) sim.labBirth(m);
      for (let i = 0; i < 2; i++) sim.labBirth(null);
    }
    this.foes();
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + 0.4;
      sim.nutrients.push({ x: C + Math.cos(a) * 60, y: C + Math.sin(a) * 60, vx: 0, vy: 0, phase: i });
    }
  }

  /** The enemy the ability works on, out at the edge. */
  private foes(): void {
    const sim = this.sim;
    const dup = (sim.massRange(null)[1] ** 0.5);
    const at = (a: number, d: number): [number, number] => [C + Math.cos(a) * d, C + Math.sin(a) * d];
    switch (demoFoe(this.id)) {
      case 'hunter': {
        const [x, y] = at(-0.6, 110);
        const h = sim.spawnEnemy('hunter', x, y, dup * 2.2, false);
        h.home = h.units;
        break;
      }
      case 'prey':
        for (let i = 0; i < 4; i++) sim.spawnEnemy('prey', ...at(i * 1.6, 90 + i * 8), dup * 0.6);
        break;
      case 'toxic':
        for (let i = 0; i < 2; i++) sim.spawnEnemy('toxic', ...at(-0.5 + i * 2.6, 95), dup * 1.4);
        break;
      case 'food':
        for (let i = 0; i < 8; i++) sim.nutrients.push({ x: C + Math.cos(i) * 100, y: C + Math.sin(i) * 100, vx: 0, vy: 0, phase: i });
        break;
    }
  }

  /** Your cell swims a slow circle in the middle. */
  private input(t: number) {
    const w = 0.5;
    const r = 25;
    return { x: C + Math.cos(t * w) * r, y: C + Math.sin(t * w) * r, vx: -Math.sin(t * w) * r * w, vy: Math.cos(t * w) * r * w, speedNorm: 0.2, heading: t * w + Math.PI / 2 };
  }

  update(dt: number): void {
    const step = Math.min(dt, 1 / 30);
    this.t += step;
    this.sim.step(step, this.input(this.t));
    if (this.t >= ROUND) this.reset();
  }

  /** Draws the demo inside a circle of radius `R` at (cx, cy) (the caller clips to it). */
  draw(ctx: CanvasRenderingContext2D, cx: number, cy: number, R: number, portrait: Portrait, accent: Rgb): void {
    const sim = this.sim;
    const m = sim.main;
    const k = R / SPAN;
    const X = (x: number): number => cx + (x - m.x) * k;
    const Y = (y: number): number => cy + (y - m.y) * k;
    const fade = Math.min(1, this.t / 0.4, (ROUND - this.t) / 0.4);
    ctx.save();
    ctx.globalAlpha *= Math.max(0, fade);
    for (const n of sim.nutrients) {
      ctx.beginPath();
      ctx.arc(X(n.x), Y(n.y), 2.2, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 215, 120, 0.85)';
      ctx.fill();
    }
    // What abilities leave in the water: decoys and baits glow, burrs and spores are small spiked or soft dots.
    const glowDot = (x: number, y: number, r: number, c: Rgb): void => {
      const g = ctx.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * 3);
      g.addColorStop(0, rgba(c, 0.9));
      g.addColorStop(1, rgba(c, 0));
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(X(x), Y(y), r * 3, 0, Math.PI * 2);
      ctx.fill();
    };
    for (const d of sim.decoys) glowDot(d.x, d.y, 4, [255, 240, 170]);
    for (const b of sim.baits) glowDot(b.x, b.y, 2.5, b.convert ? [170, 255, 200] : [255, 200, 120]);
    for (const b of sim.burrs) glowDot(b.x, b.y, 2.5, [255, 230, 200]);
    for (const s of sim.spores) glowDot(s.x, s.y, 2.5, [190, 255, 170]);
    for (const e of sim.enemies) {
      const c = FOE[e.kind] ?? [220, 220, 220];
      const a = e.dying ? Math.max(0, 1 - e.deathTime / 0.6) : 1;
      if (a <= 0) continue;
      const r = Math.max(2, e.radius * k);
      ctx.beginPath();
      ctx.arc(X(e.x), Y(e.y), r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(c, 0.35 * a);
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = rgba(c, 0.9 * a);
      if (e.kind === 'toxic') ctx.setLineDash([3, 3]); // never colour alone: toxic is dashed
      ctx.stroke();
      ctx.setLineDash([]);
      if (e.held > 0) {
        ctx.beginPath();
        ctx.arc(X(e.x), Y(e.y), r + 4, 0, Math.PI * 2);
        ctx.strokeStyle = rgba([255, 255, 255], 0.5 * a);
        ctx.stroke();
      }
    }
    const cells = [...sim.cells].sort((a, b) => Number(a.isMain) - Number(b.isMain));
    for (const c of cells) {
      if (c.state === 'dying') continue;
      const x = X(c.x);
      const y = Y(c.y);
      const r = Math.max(3, c.radius * k);
      const id = c.isMain ? null : findOf(c.mutation);
      if (id && portrait(ctx, id, x, y, r, this.t)) continue;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = c.isMain ? 'rgba(240, 255, 252, 0.95)' : rgba(accent, 0.75);
      ctx.fill();
    }
    ctx.restore();
  }
}

/** The find a duplicate's mutation shows as (its model). */
function findOf(m: Mutation | null): FindId | null {
  if (!m) return null;
  if (m.pair) return hyperId(m.pair[0], m.pair[1]);
  return kindId(m.kind);
}

/** Can this find have a demo? */
export function hasDemo(id: FindId): boolean {
  return id !== DNA_FIND;
}

