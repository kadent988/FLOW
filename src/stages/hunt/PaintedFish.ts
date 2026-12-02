/**
 * HUNT's painted species: which seed each kind of fish (and plant) is made from, and a cache of the
 * baked textures. Seeds are LOCKED here; the fish designer (?stage=painter) can try new ones and
 * save them in the browser, which overrides these defaults until they are copied in here.
 *
 * Hybrid: each species has one fixed design; individuals vary slightly (a small pool per species).
 */
import { paintCritter, paintRay, paintSeahorse, type CritterKind } from '../../core/painting/Creatures.js';
import { designSpecies, individual, striking, type FishDesign, type FishForm, type FishRole } from '../../core/painting/FishDesign.js';
import { PaintTrail } from '../../core/painting/PaintTrail.js';
import { paintFish, type Texture } from '../../core/painting/Painter.js';
import { mixSeed } from '../../core/painting/Random.js';

/** Locked seeds. Paste values from the designer's "Lock" here to make them permanent. */
export const DEFAULT_SEEDS = {
  player: 1001,
  sardine: 2002,
  striped: 3003,
  tang: 4004,
  predator: 5005,
  shark: 8008,
  eel: 9009,
  grouper: 384871639,
  seahorse: 1212,
  nipper: 1414,
  seabed: 1313,
  kelp: 6006,
  coral: 7007,
};

export type SeedSlot = keyof typeof DEFAULT_SEEDS;
export type SeedTable = Record<SeedSlot, number>;
const STORAGE_KEY = 'flow.paintedSeeds';

/** Locked seeds, with any saved from the designer in this browser on top. */
export function loadSeeds(): SeedTable {
  const out = { ...DEFAULT_SEEDS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<SeedTable>;
      for (const k of Object.keys(out) as SeedSlot[]) {
        const v = saved[k];
        if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
      }
    }
  } catch {
    // Storage blocked or unreadable: use the locked defaults.
  }
  return out;
}

export function saveSeeds(seeds: SeedTable): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeds));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedSeeds(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function roleFor(slot: SeedSlot): FishRole {
  // Nippers are small but hostile, so they get a predator's mean face.
  return slot === 'player' ? 'player' : slot === 'predator' || slot === 'shark' || slot === 'eel' || slot === 'nipper' ? 'predator' : 'prey';
}

export function formFor(slot: SeedSlot): FishForm {
  return slot === 'shark' || slot === 'eel' || slot === 'grouper' ? slot : 'fish';
}

/** How many slightly different individuals of each species are painted. */
export const POOL = 6;

/** How a fish's paint trail behaves, by the size of the fish. Lengths are fractions of the fish's length. */
const BIG_TRAIL = { life: 0.9, reach: 24, spacing: 0.075, half: 0.055 };
const SMALL_TRAIL = { life: 0.6, reach: 8, spacing: 0.17, half: 0.07 };

/** Colours in the player's trail at an evolution step: one at first, then the second colour, then the accent. */
export function trailStrands(step: number): number {
  return step >= 3 ? 3 : step >= 1 ? 2 : 1;
}

/** The short trail of paint one fish leaves from its tail. */
export class FishTrail {
  private trail: PaintTrail;
  private cfg: typeof BIG_TRAIL;
  private length = 1;

  constructor(
    seed: number,
    private small = false,
  ) {
    this.cfg = small ? SMALL_TRAIL : BIG_TRAIL;
    this.trail = new PaintTrail(mixSeed(seed, 808), this.cfg.life, this.cfg.reach);
  }

  /** `effort`: 0 drifting (leaves nothing) to 1 swimming hard; a burst may go above 1 (thicker paint). */
  update(tail: { x: number; y: number }, length: number, effort: number, dt: number): void {
    this.length = length;
    const e = Math.max(0, Math.min(1.5, (effort - 0.1) / 0.6));
    this.trail.update(tail.x, tail.y, length * this.cfg.half * Math.sqrt(e), length * this.cfg.spacing, dt);
  }

  clear(): void {
    this.trail.clear();
  }

  /**
   * In the fish's own colours. `strands` 1 = body colour only; 2 adds the second colour beside it, 3 a
   * thin line of the accent (the player earns these by evolving).
   */
  draw(ctx: CanvasRenderingContext2D, d: FishDesign, strands = 2): void {
    const w = this.length * this.cfg.half;
    this.trail.draw(ctx, d.base, { gloss: !this.small });
    if (this.small) return;
    if (strands >= 2) this.trail.draw(ctx, d.second, { strand: 1, shift: w * 1.1, scale: 0.6, gloss: true });
    if (strands >= 3) this.trail.draw(ctx, d.accent, { strand: 2, shift: -w * 1.2, scale: 0.38 });
  }
}

export class PaintedFishLibrary {
  private cache = new Map<string, Texture>();
  private designs = new Map<SeedSlot, FishDesign>();

  /**
   * `variant` shifts which individuals are painted (the designer uses it to show new ones). `preyPixels`
   * is how wide prey are painted: close to their size on screen, or they shimmer when drawn small.
   */
  constructor(
    private seeds: SeedTable,
    private variant = 0,
    private preyPixels = 240,
  ) {}

  design(slot: SeedSlot): FishDesign {
    let d = this.designs.get(slot);
    if (!d) {
      d = designSpecies(this.seeds[slot], roleFor(slot), formFor(slot));
      this.designs.set(slot, d);
    }
    return d;
  }

  /** The player's fish at an evolution step; `worn` is the low-health version. */
  player(step: number, worn: boolean): Texture {
    return this.get(`player:${step}:${worn ? 1 : 0}`, () => paintFish(this.design('player'), { width: 260, layers: step, worn }));
  }

  /** One of the individuals of a prey species, chosen by the fish's id. */
  prey(slot: SeedSlot, id: number): Texture {
    const i = Math.abs(id) % POOL;
    if (slot === 'seahorse') return this.get(`seahorse:${i}`, () => paintSeahorse(this.seeds.seahorse, i + this.variant * POOL, 180, Math.max(0.6, this.preyPixels / 120)));
    if (slot === 'grouper') return this.get(`grouper:${i}`, () => paintFish(individual(this.design(slot), mixSeed(i + this.variant * POOL, 3)), { width: 240, res: Math.min(2, (this.preyPixels * 3) / 240) }));
    return this.get(`${slot}:${i}`, () => paintFish(individual(this.design(slot), mixSeed(i + this.variant * POOL, 3)), { width: 120, res: this.preyPixels / 120 }));
  }

  /** `strike`: the same individual with its mouth wide open and fins raised (winding up and lunging). */
  predator(id: number, strike = false, slot: 'predator' | 'shark' | 'eel' = 'predator'): Texture {
    const i = Math.abs(id) % POOL;
    return this.get(`${slot}:${i}:${strike ? 1 : 0}`, () => {
      const d = individual(this.design(slot), mixSeed(i + this.variant * POOL, 5));
      return paintFish(strike ? striking(d) : d, { width: slot === 'eel' ? 520 : slot === 'shark' ? 380 : 260, res: slot === 'predator' ? 2 : 1.6 });
    });
  }

  /** A seabed creature; `pose` 1 is the other leg position, the curled shrimp or the open stargazer. */
  critter(kind: CritterKind, id: number, pose = 0): Texture {
    const i = Math.abs(id) % POOL;
    const width = kind === 'stargazer' || kind === 'flatfish' ? 130 : 90;
    return this.get(`${kind}:${i}:${pose}`, () => paintCritter(kind, mixSeed(this.seeds.seabed, i % 3), i + this.variant * POOL, pose, width, Math.max(0.8, Math.min(2, this.preyPixels / 60))));
  }

  /** A stingray (hostile, glides near the seabed). */
  ray(id: number): Texture {
    const i = Math.abs(id) % POOL;
    return this.get(`ray:${i}`, () => paintRay(mixSeed(this.seeds.seabed, 77), i + this.variant * POOL, 300, 1.4));
  }

  /** Paint everything likely to be needed now, so the first appearance does not stall a frame. */
  warmUp(topStep: number): void {
    for (let s = 0; s <= topStep; s++) this.player(s, false);
    this.player(0, true);
  }

  private get(key: string, make: () => Texture): Texture {
    let t = this.cache.get(key);
    if (!t) {
      t = make();
      this.cache.set(key, t);
    }
    return t;
  }
}
