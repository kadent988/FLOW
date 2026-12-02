/**
 * Life on HUNT's seabed, as rules only (no drawing), so it can be tested:
 *
 * - Eels (owner: predators that jab out of hiding spots). Each lives in a den at a fixed place, shows
 *   its head, pulls back when you come close, jabs once in a straight line, and slides home.
 * - Food: shrimp that flick away backwards, flatfish that hide in the sand until disturbed.
 * - Scenery: snails and starfish, creeping about.
 * - Attackers (owner: some should attack): urchins prick whoever touches them; stargazers lie
 *   buried, tremble, and snap upward at fish that pass low over them.
 *
 * Which creature does what, and all numbers, are PROPOSALS apart from the parts marked "owner".
 */
import type { HuntConfig } from './HuntConfig.js';

export type BottomKind = 'shrimp' | 'flatfish' | 'snail' | 'starfish' | 'urchin' | 'stargazer';
export const BOTTOM_KINDS: readonly BottomKind[] = ['shrimp', 'flatfish', 'snail', 'starfish', 'urchin', 'stargazer'];

export type BottomState = 'idle' | 'hidden' | 'dart' | 'windup' | 'up' | 'down' | 'rest';

export interface BottomCreature {
  id: number;
  kind: BottomKind;
  x: number;
  /** Where it touches the ground, or is above it while hopping or snapping. */
  y: number;
  /** Width in pixels. */
  size: number;
  vx: number;
  vy: number;
  /** Facing: -1 left, 1 right. */
  dir: -1 | 1;
  state: BottomState;
  timer: number;
  eaten: boolean;
  alpha: number;
}

export type EelState = 'peek' | 'windup' | 'jab' | 'return' | 'rest';

export interface Eel {
  id: number;
  /** The mouth of the den. */
  x: number;
  y: number;
  /** Direction the head points out of the den, and how far it is out (pixels). */
  aim: number;
  out: number;
  state: EelState;
  timer: number;
}

export interface SeabedFish {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  length: number;
  /** In the water and able to be bitten. */
  vulnerable: boolean;
  /** Out of the water entirely. */
  airborne: boolean;
}

/** What the seabed needs from the rest of the simulation. */
export interface SeabedWorld {
  config: HuntConfig;
  scale: number;
  floorAt(x: number): number;
  rng(): number;
  newId(): number;
  /** A place beyond the edge of the screen. */
  offscreenX(): number;
  hurt(amount: number): void;
  eat(food: number, x: number, y: number): void;
  tell(kind: 'windup' | 'lunge', x: number, y: number): void;
}

/** Distance from a point to the front half of a fish (its head back to about its middle). */
export function distToFish(f: { x: number; y: number; heading: number }, length: number, x: number, y: number): number {
  const sx = -Math.cos(f.heading) * length * 0.35;
  const sy = -Math.sin(f.heading) * length * 0.35;
  const len2 = sx * sx + sy * sy || 1;
  const t = Math.max(0, Math.min(1, ((x - f.x) * sx + (y - f.y) * sy) / len2));
  return Math.hypot(x - (f.x + sx * t), y - (f.y + sy * t));
}

/** Fixed pseudo-random number in [0, 1) for a den cell. */
function cellHash(i: number, k: number): number {
  const v = Math.sin(i * 127.1 + k * 311.7 + 4.7) * 43758.5453;
  return v - Math.floor(v);
}

export class Seabed {
  eels: Eel[] = [];
  creatures: BottomCreature[] = [];
  private prickCooldown = 0;

  constructor(private world: SeabedWorld) {}

  clear(): void {
    this.eels = [];
    this.creatures = [];
    this.prickCooldown = 0;
  }

  /** The eel's head. */
  eelHead(e: Eel): { x: number; y: number } {
    return { x: e.x + Math.cos(e.aim) * e.out, y: e.y + Math.sin(e.aim) * e.out };
  }

  update(dt: number, fish: SeabedFish, reach: number, first: boolean): void {
    this.populate(fish.x, reach, first);
    for (const e of this.eels) this.updateEel(e, fish, dt);
    this.prickCooldown = Math.max(0, this.prickCooldown - dt);
    for (const b of this.creatures) this.updateCreature(b, fish, dt);
  }

  /** Every predator here backs off (after a regression). */
  calm(time: number): void {
    for (const e of this.eels) {
      e.state = 'return';
      e.timer = time;
    }
    for (const b of this.creatures) {
      if (b.kind === 'stargazer' && b.state !== 'hidden') {
        b.state = 'down';
        b.timer = time;
      }
    }
  }

  // --- Where things are --------------------------------------------------------------------------

  /** The den in a cell of the seabed, or null: dens are always in the same places. */
  denIn(cell: number): number | null {
    const c = this.world.config;
    if (cellHash(cell, 1) >= c.eelDenChance) return null;
    return (cell + 0.2 + 0.6 * cellHash(cell, 2)) * c.eelDenSpacing * this.world.scale;
  }

  private populate(fishX: number, reach: number, first: boolean): void {
    const w = this.world;
    const c = w.config;
    const cell = c.eelDenSpacing * w.scale;
    this.eels = this.eels.filter((e) => Math.abs(e.x - fishX) < reach * 1.2);
    for (let i = Math.floor((fishX - reach) / cell); i <= Math.ceil((fishX + reach) / cell); i++) {
      const x = this.denIn(i);
      if (x === null || Math.abs(x - fishX) > reach || this.eels.some((e) => e.id === i)) continue;
      this.eels.push({ id: i, x, y: w.floorAt(x) + 6 * w.scale, aim: -Math.PI / 2, out: c.eelPeek * w.scale, state: 'peek', timer: 0 });
    }
    this.creatures = this.creatures.filter((b) => (b.eaten ? b.alpha > 0 : Math.abs(b.x - fishX) < reach));
    for (const kind of BOTTOM_KINDS) {
      const want = c.bottomCounts[kind];
      let have = 0;
      for (const b of this.creatures) if (b.kind === kind && !b.eaten) have++;
      for (let guard = 0; have < want && guard < 20; guard++, have++) {
        this.spawn(kind, first ? fishX + (w.rng() * 2 - 1) * reach * 0.8 : w.offscreenX());
      }
    }
  }

  spawn(kind: BottomKind, x: number): BottomCreature {
    const w = this.world;
    const [lo, hi] = w.config.bottomSize[kind];
    const size = w.config.fishLength * w.scale * (lo + (hi - lo) * w.rng());
    const b: BottomCreature = {
      id: w.newId(),
      kind,
      x,
      y: w.floorAt(x),
      size,
      vx: 0,
      vy: 0,
      dir: w.rng() < 0.5 ? -1 : 1,
      state: kind === 'flatfish' || kind === 'stargazer' ? 'hidden' : 'idle',
      timer: w.rng() * 3,
      eaten: false,
      alpha: 1,
    };
    this.creatures.push(b);
    return b;
  }

  // --- Eels ----------------------------------------------------------------------------------------

  private updateEel(e: Eel, fish: SeabedFish, dt: number): void {
    const w = this.world;
    const c = w.config;
    const u = w.scale;
    const dx = fish.x - e.x;
    const dy = fish.y - e.y;
    const dist = Math.hypot(dx, dy);
    e.timer = Math.max(0, e.timer - dt);
    const ease = (to: number, rate: number): void => {
      e.out += (to - e.out) * (1 - Math.exp(-rate * dt));
    };
    const turn = (to: number, rate: number): void => {
      // Only ever up and outward, never into the ground.
      const aim = Math.max(-Math.PI * 0.94, Math.min(-Math.PI * 0.06, to));
      e.aim += (aim - e.aim) * (1 - Math.exp(-rate * dt));
    };
    const toFish = Math.atan2(Math.min(dy, -1), dx);
    switch (e.state) {
      case 'peek':
        ease(c.eelPeek * u, 3);
        turn(dist < c.eelReach * u * 2.5 ? toFish : -Math.PI / 2 + 0.35 * Math.sin(e.id * 2.3 + e.x), 2.5);
        if (fish.vulnerable && dist < c.eelReach * u * 0.92) {
          e.state = 'windup';
          e.timer = c.eelWindup;
          w.tell('windup', e.x, e.y);
        }
        break;
      case 'windup':
        // Draws back into the den, head following you: the warning.
        ease(c.eelPeek * u * 0.45, 14);
        turn(toFish, 14);
        if (!fish.vulnerable) {
          e.state = 'return';
        } else if (e.timer <= 0) {
          e.state = 'jab';
          const lead = 0.06;
          const ax = dx + fish.vx * lead;
          const ay = Math.min(-1, dy + fish.vy * lead);
          e.aim = Math.max(-Math.PI * 0.94, Math.min(-Math.PI * 0.06, Math.atan2(ay, ax)));
          w.tell('lunge', e.x, e.y);
        }
        break;
      case 'jab': {
        e.out += c.eelJabSpeed * u * dt;
        const h = this.eelHead(e);
        if (fish.vulnerable && distToFish(fish, fish.length, h.x, h.y) < fish.length * 0.14 + 16 * u) {
          e.state = 'return';
          e.timer = c.eelRest;
          w.hurt(c.eelDamage);
        } else if (e.out >= c.eelReach * u) {
          e.out = c.eelReach * u;
          e.state = 'return';
          e.timer = c.eelRest;
        }
        break;
      }
      case 'return':
        ease(0, 2.6);
        if (e.out < c.eelPeek * u * 0.3) e.state = 'rest';
        break;
      case 'rest':
        ease(c.eelPeek * u * 0.25, 2);
        turn(-Math.PI / 2, 2);
        if (e.timer <= 0) e.state = 'peek';
        break;
    }
  }

  // --- Everything else on the bottom -----------------------------------------------------------------

  private updateCreature(b: BottomCreature, fish: SeabedFish, dt: number): void {
    if (b.eaten) {
      b.alpha = Math.max(0, b.alpha - dt * 4);
      return;
    }
    const w = this.world;
    const c = w.config;
    const u = w.scale;
    const dx = fish.x - b.x;
    const dist = Math.hypot(dx, fish.y - b.y);
    b.timer = Math.max(0, b.timer - dt);
    const ground = (): number => w.floorAt(b.x);
    switch (b.kind) {
      case 'snail':
      case 'starfish':
        if (b.timer <= 0) {
          if (w.rng() < 0.4) b.dir = b.dir === 1 ? -1 : 1;
          b.vx = w.rng() < 0.4 ? 0 : b.dir * (b.kind === 'snail' ? 9 : 4) * u;
          b.timer = 3 + 5 * w.rng();
        }
        b.x += b.vx * dt;
        b.y = ground();
        break;
      case 'shrimp':
        if (!fish.airborne && dist < c.shrimpFlickRange * u && b.state !== 'dart' && b.timer <= 0) {
          // A flick of the tail: backwards, up and away.
          b.state = 'dart';
          b.dir = dx > 0 ? 1 : -1;
          b.vx = -b.dir * (260 + 160 * w.rng()) * u;
          b.vy = -(170 + 120 * w.rng()) * u;
        }
        if (b.state === 'dart') {
          b.vx *= Math.exp(-1.6 * dt);
          b.vy += 260 * u * dt;
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.y >= ground() && b.vy > 0) {
            b.state = 'idle';
            b.vx = b.vy = 0;
            b.timer = 0.5 + 0.7 * w.rng(); // catches its breath: the moment to eat it
          }
        } else {
          if (b.timer <= 0 && w.rng() < dt) b.dir = b.dir === 1 ? -1 : 1;
          b.y = ground();
        }
        break;
      case 'flatfish':
        if (b.state === 'hidden' && !fish.airborne && dist < c.flatfishWakeRange * u) {
          b.state = 'dart';
          b.dir = dx > 0 ? -1 : 1;
          b.timer = 1.5;
        }
        if (b.state === 'dart') {
          const speed = 400 * u * Math.min(1, b.timer / 0.6);
          b.vx = b.dir * speed;
          b.x += b.vx * dt;
          b.y = ground() - (14 + 10 * Math.sin(b.timer * 14)) * u * Math.min(1, b.timer * 2);
          if (b.timer <= 0) {
            b.state = 'hidden';
            b.vx = 0;
          }
        } else b.y = ground();
        break;
      case 'urchin':
        b.y = ground();
        if (fish.vulnerable && this.prickCooldown <= 0 && distToFish(fish, fish.length, b.x, b.y - b.size * 0.35) < b.size * 0.48 + fish.length * 0.1) {
          this.prickCooldown = 1.5;
          w.hurt(c.urchinDamage);
        }
        break;
      case 'stargazer':
        this.updateStargazer(b, fish, dx, dt);
        break;
    }
    const food = b.kind === 'shrimp' ? c.shrimpFood : b.kind === 'flatfish' ? c.flatfishFood : 0;
    if (food > 0 && !fish.airborne) {
      const mx = fish.x + Math.cos(fish.heading) * fish.length * c.mouthReach;
      const my = fish.y + Math.sin(fish.heading) * fish.length * c.mouthReach;
      if (Math.hypot(b.x - mx, b.y - b.size * 0.15 - my) < fish.length * 0.16 + b.size * 0.4) {
        b.eaten = true;
        w.eat(food, b.x, b.y);
      }
    }
  }

  private updateStargazer(b: BottomCreature, fish: SeabedFish, dx: number, dt: number): void {
    const w = this.world;
    const c = w.config;
    const u = w.scale;
    const ground = w.floorAt(b.x);
    const above = ground - fish.y;
    switch (b.state) {
      case 'windup':
        b.y = ground;
        if (b.timer <= 0) {
          b.state = 'up';
          w.tell('lunge', b.x, b.y);
        }
        break;
      case 'up':
        b.y -= c.stargazerSpeed * u * dt;
        if (fish.vulnerable && distToFish(fish, fish.length, b.x, b.y - b.size * 0.3) < b.size * 0.42 + fish.length * 0.1) {
          b.state = 'down';
          b.timer = c.stargazerRest;
          w.hurt(c.stargazerDamage);
        } else if (ground - b.y >= c.stargazerReach * u) {
          b.state = 'down';
          b.timer = c.stargazerRest;
        }
        break;
      case 'down':
        b.y = Math.min(ground, b.y + 170 * u * dt);
        if (b.y >= ground) b.state = 'rest';
        break;
      case 'rest':
        b.y = ground;
        if (b.timer <= 0) b.state = 'hidden';
        break;
      default:
        b.y = ground;
        if (fish.vulnerable && Math.abs(dx) < b.size * 0.7 + 40 * u && above < c.stargazerReach * u * 0.95) {
          b.state = 'windup';
          b.timer = c.stargazerWindup;
          w.tell('windup', b.x, b.y);
        }
    }
  }
}
