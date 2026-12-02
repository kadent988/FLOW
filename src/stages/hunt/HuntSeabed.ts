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

/** One piece of coral standing on the seabed (pixels): where it is and how wide it stands. */
export interface CoralSpot {
  x: number;
  /** Drawn size (the coral fills about two thirds of this width). */
  size: number;
  /** Which painting (0..3) and which kind (0 to 1: finger, fan, branching), and whether it is mirrored. */
  k: number;
  kind: number;
  flip: boolean;
}

/** Spacing of coral cells (units). */
export const REEF_CELL = 150;

/** Something on the seabed that keeps its distance: centre x, half its width, and whether it can be pushed. */
export interface Spaced {
  x: number;
  half: number;
  fixed: boolean;
}

/**
 * Push things on the seabed apart so none stands on another, and out of the places taken by coral or a
 * den. Fixed things are never moved (they are placed apart when they appear). Returns how far each item
 * was moved.
 */
export function spaceOut(items: Spaced[], blocked: readonly [number, number][]): number[] {
  const moved = items.map(() => 0);
  const order = items.map((_, i) => i);
  for (let round = 0; round < 20; round++) {
    let changed = false;
    order.sort((a, b) => (items[a] as Spaced).x - (items[b] as Spaced).x);
    {
      for (let k = 0; k < order.length; k++) {
        const ia = order[k] as number;
        const a = items[ia] as Spaced;
        for (let j = k + 1; j < order.length; j++) {
          const ib = order[j] as number;
          const b = items[ib] as Spaced;
          const gap = a.half + b.half - Math.abs(b.x - a.x);
          if (b.x - a.x > a.half + b.half + 400) break;
          if (gap <= 1e-6 || (a.fixed && b.fixed)) continue;
          changed = true;
          const dir = b.x >= a.x ? 1 : -1;
          const share = a.fixed ? 0 : b.fixed ? 1 : 0.5;
          a.x -= dir * gap * share;
          b.x += dir * gap * (1 - share);
          moved[ia] = (moved[ia] as number) - dir * gap * share;
          moved[ib] = (moved[ib] as number) + dir * gap * (1 - share);
        }
      }
    }
    for (const [i, it] of items.entries()) {
      if (it.fixed) continue;
      for (const [l, r] of blocked) {
        if (it.x + it.half <= l + 1e-6 || it.x - it.half >= r - 1e-6) continue;
        changed = true;
        const to = it.x < (l + r) / 2 ? l - it.half : r + it.half;
        moved[i] = (moved[i] as number) + to - it.x;
        it.x = to;
      }
    }
    if (!changed) break;
  }
  return moved;
}

/** Does [x - half, x + half] touch any of the spans? */
export function overlaps(x: number, half: number, spans: readonly [number, number][]): boolean {
  return spans.some(([l, r]) => x + half > l && x - half < r);
}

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
  /** `kind` is what was eaten (it decides an upgrade). */
  eat(food: number, x: number, y: number, kind: BottomKind): void;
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
/** Half the width of a den's rocks (units). */
const DEN_HALF = 120;

function cellHash(i: number, k: number): number {
  const v = Math.sin(i * 127.1 + k * 311.7 + 4.7) * 43758.5453;
  return v - Math.floor(v);
}

export class Seabed {
  eels: Eel[] = [];
  creatures: BottomCreature[] = [];
  private prickCooldown = 0;
  /** Coral and dens near the fish, as [left, right] spans (pixels); refreshed every update. */
  blocked: [number, number][] = [];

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

  update(dt: number, fish: SeabedFish, reach: number, first: boolean, crabs: { x: number; y: number; size: number; vx: number; eaten: boolean }[] = []): void {
    this.blocked = this.takenNear(fish.x, reach * 1.25);
    this.populate(fish.x, reach, first, crabs);
    for (const e of this.eels) this.updateEel(e, fish, dt);
    this.prickCooldown = Math.max(0, this.prickCooldown - dt);
    for (const b of this.creatures) this.updateCreature(b, fish, dt);
    this.keepApart(crabs);
  }

  // --- Room on the seabed ----------------------------------------------------------------------------

  /** Half the width a creature takes up on the ground (pixels). */
  static half(b: { kind: BottomKind; size: number }): number {
    return b.size * (b.kind === 'stargazer' ? 0.62 : b.kind === 'flatfish' ? 0.6 : 0.55);
  }

  /** Half the width a crab takes up (it is drawn 1.5 times its size wide). */
  static crabHalf(size: number): number {
    return size * 0.7;
  }

  /** The coral in a cell of the seabed, or null; always the same, and never on a den. */
  coralIn(i: number): CoralSpot | null {
    const u = this.world.scale;
    const reef = Math.sin(i * 0.19) * 0.5 + 0.5;
    if (cellHash(i, 11) > 0.08 + 0.5 * reef) return null;
    const x = (i + cellHash(i, 12)) * REEF_CELL * u;
    const cell = this.world.config.eelDenSpacing * u;
    const c = Math.floor(x / cell);
    for (const d of [c - 1, c, c + 1]) {
      const den = this.denIn(d);
      if (den !== null && Math.abs(den - x) < DEN_HALF * u + 60 * u) return null;
    }
    return { x, size: (75 + 110 * cellHash(i, 15)) * u, k: Math.floor(cellHash(i, 13) * 4), kind: cellHash(i, 14), flip: cellHash(i, 16) < 0.5 };
  }

  /** Places taken by coral and dens between x - reach and x + reach. */
  takenNear(x: number, reach: number): [number, number][] {
    const u = this.world.scale;
    const out: [number, number][] = [];
    const cell = REEF_CELL * u;
    for (let i = Math.floor((x - reach) / cell); i <= Math.ceil((x + reach) / cell); i++) {
      const c = this.coralIn(i);
      if (c) out.push([c.x - c.size * 0.3, c.x + c.size * 0.3]);
    }
    const dc = this.world.config.eelDenSpacing * u;
    for (let i = Math.floor((x - reach) / dc); i <= Math.ceil((x + reach) / dc); i++) {
      const d = this.denIn(i);
      if (d !== null) out.push([d - DEN_HALF * u, d + DEN_HALF * u]);
    }
    return out;
  }

  /** A free place on the ground near x for something half as wide as `half`, or null if none nearby. */
  freeX(x: number, half: number, crabs: { x: number; size: number; eaten: boolean }[] = []): number | null {
    const taken: [number, number][] = [...this.blocked];
    for (const b of this.creatures) if (!b.eaten) taken.push([b.x - Seabed.half(b), b.x + Seabed.half(b)]);
    for (const k of crabs) if (!k.eaten) taken.push([k.x - Seabed.crabHalf(k.size), k.x + Seabed.crabHalf(k.size)]);
    for (let t = 0; t < 30; t++) {
      const at = x + (t % 2 ? 1 : -1) * Math.ceil(t / 2) * half * 1.6;
      if (!overlaps(at, half * 1.15, taken)) return at;
    }
    return null;
  }

  /** Nothing on the ground stands on another thing, on coral or on a den. */
  private keepApart(crabs: { x: number; y: number; size: number; vx: number; eaten: boolean }[]): void {
    const ground = this.creatures.filter((b) => !b.eaten && b.state !== 'dart' && b.state !== 'up');
    const live = crabs.filter((k) => !k.eaten);
    const items: Spaced[] = [
      ...ground.map((b) => ({ x: b.x, half: Seabed.half(b), fixed: b.kind === 'urchin' || b.kind === 'stargazer' })),
      ...live.map((k) => ({ x: k.x, half: Seabed.crabHalf(k.size), fixed: false })),
    ];
    const moved = spaceOut(items, this.blocked);
    ground.forEach((b, i) => {
      const m = moved[i] as number;
      if (m === 0) return;
      b.x = (items[i] as Spaced).x;
      b.y = this.world.floorAt(b.x) + (b.y - this.world.floorAt(b.x - m));
      // Walking into something: turn round.
      if (b.vx !== 0 && Math.sign(m) !== Math.sign(b.vx) && b.state !== 'dart') {
        b.vx = -b.vx;
        b.dir = b.vx > 0 ? 1 : -1;
      }
    });
    live.forEach((k, j) => {
      const m = moved[ground.length + j] as number;
      if (m === 0) return;
      k.x = (items[ground.length + j] as Spaced).x;
      k.y = this.world.floorAt(k.x) - k.size * 0.3;
      if (k.vx !== 0 && Math.sign(m) !== Math.sign(k.vx)) k.vx = -k.vx;
    });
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

  private populate(fishX: number, reach: number, first: boolean, crabs: { x: number; size: number; eaten: boolean }[]): void {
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
        const [lo, hi] = c.bottomSize[kind];
        const at = this.freeX(first ? fishX + (w.rng() * 2 - 1) * reach * 0.8 : w.offscreenX(), Seabed.half({ kind, size: c.fishLength * w.scale * hi }), crabs);
        if (at === null) continue; // no room there now: tried again later
        void lo;
        this.spawn(kind, at, crabs);
      }
    }
  }

  spawn(kind: BottomKind, x: number, crabs: { x: number; size: number; eaten: boolean }[] = []): BottomCreature {
    const w = this.world;
    const [lo, hi] = w.config.bottomSize[kind];
    const size = w.config.fishLength * w.scale * (lo + (hi - lo) * w.rng());
    // A free spot near where it was meant to go (if there is none, it squeezes in and is pushed aside).
    x = this.freeX(x, Seabed.half({ kind, size }), crabs) ?? x;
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
        w.eat(food, b.x, b.y, b.kind);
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
