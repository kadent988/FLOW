/**
 * HUNT's painted species: which seed each kind of fish (and plant) is made from, and a cache of the
 * baked textures. Seeds are LOCKED here; the fish designer (?stage=painter) can try new ones and
 * save them in the browser, which overrides these defaults until they are copied in here.
 *
 * Hybrid: each species has one fixed design; individuals vary slightly (a small pool per species).
 */
import { designSpecies, individual, type FishDesign, type FishRole } from '../../core/painting/FishDesign.js';
import { paintFish, type Texture } from '../../core/painting/Painter.js';
import { mixSeed } from '../../core/painting/Random.js';

/** Locked seeds. Paste values from the designer's "Lock" here to make them permanent. */
export const DEFAULT_SEEDS = {
  player: 1001,
  sardine: 2002,
  striped: 3003,
  tang: 4004,
  predator: 5005,
  kelp: 6006,
  coral: 7007,
};

export type SeedSlot = keyof typeof DEFAULT_SEEDS;
export type SeedTable = Record<SeedSlot, number>;
export const FISH_SLOTS: readonly SeedSlot[] = ['player', 'sardine', 'striped', 'tang', 'predator'];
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
  return slot === 'player' ? 'player' : slot === 'predator' ? 'predator' : 'prey';
}

/** How many slightly different individuals of each species are painted. */
export const POOL = 6;

export class PaintedFishLibrary {
  private cache = new Map<string, Texture>();
  private designs = new Map<SeedSlot, FishDesign>();

  /** `variant` shifts which individuals are painted (the designer uses it to show new ones). */
  constructor(
    private seeds: SeedTable,
    private variant = 0,
  ) {}

  design(slot: SeedSlot): FishDesign {
    let d = this.designs.get(slot);
    if (!d) {
      d = designSpecies(this.seeds[slot], roleFor(slot));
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
    return this.get(`${slot}:${i}`, () => paintFish(individual(this.design(slot), mixSeed(i + this.variant * POOL, 3)), { width: 120 }));
  }

  predator(id: number): Texture {
    const i = Math.abs(id) % POOL;
    return this.get(`predator:${i}`, () => paintFish(individual(this.design('predator'), mixSeed(i + this.variant * POOL, 5)), { width: 260 }));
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
