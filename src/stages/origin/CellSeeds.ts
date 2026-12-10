/**
 * ORIGIN's painted species: which seed each kind of cell (and the background) is made from. Seeds are
 * LOCKED here; the cell designer (?stage=cells) can try new ones and save them in the browser, which
 * overrides these defaults until they are copied in here. Same pattern as HUNT's PaintedFish.ts.
 */
import { cellIndividual, creatureCell, designCell, type CreatureKind, designPour, toxicCell, type CellDesign, type CellRole, type PourDesign } from '../../core/painting/CellDesign.js';
import { mixSeed } from '../../core/painting/Random.js';
import { toneDesign, type ToneSide } from '../../core/rendering/CyanTone.js';
import { currentLook } from '../../core/rendering/Style.js';

/** Locked seeds. Paste values from the designer's "Lock" here to make them permanent. */
export const DEFAULT_CELL_SEEDS = {
  player: 790666917,
  prey: 202,
  hunter: 203320781,
  food: 284322732,
  pours: 505,
};

export type CellSlot = keyof typeof DEFAULT_CELL_SEEDS;
export type CellSeedTable = Record<CellSlot, number>;
const STORAGE_KEY = 'flow.cellSeeds';

export function loadCellSeeds(): CellSeedTable {
  const out = { ...DEFAULT_CELL_SEEDS };
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as Partial<CellSeedTable>;
      for (const k of Object.keys(out) as CellSlot[]) {
        const v = saved[k];
        if (typeof v === 'number' && Number.isFinite(v)) out[k] = v;
      }
    }
  } catch {
    // Storage blocked or unreadable: use the locked defaults.
  }
  return out;
}

export function saveCellSeeds(seeds: CellSeedTable): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(seeds));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedCellSeeds(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

/** How many slightly different individuals of each species there are. */
export const CELL_POOL = 8;

export class CellLibrary {
  private species = new Map<CellRole, CellDesign>();
  private people = new Map<string, CellDesign>();
  readonly pour: PourDesign;

  /** `variant` shifts which individuals are made (the designer uses it to show new ones). */
  constructor(
    readonly seeds: CellSeedTable,
    private variant = 0,
  ) {
    this.pour = designPour(seeds.pours);
  }

  private mutants = new Map<string, CellDesign>();
  /** Designs in the full Cyanotype style's colours (CyanTone.ts), made once per design and side. */
  private toned = new WeakMap<CellDesign, Map<ToneSide, CellDesign>>();

  /** `d` as it is drawn in the current style. */
  private look(d: CellDesign, side: ToneSide): CellDesign {
    if (currentLook() !== 'cyanotype') return d;
    let sides = this.toned.get(d);
    if (!sides) this.toned.set(d, (sides = new Map()));
    let t = sides.get(side);
    if (!t) sides.set(side, (t = toneDesign(d, side)));
    return t;
  }

  private static side(role: CellRole): ToneSide {
    return role === 'mutant' ? 'carrier' : role;
  }

  /** A mutation's species (its carrier), from the mutation's seed. */
  mutant(seed: number): CellDesign {
    return this.look(this.rawMutant(seed), 'carrier');
  }

  private rawMutant(seed: number): CellDesign {
    const key = `s:${seed}`;
    let d = this.mutants.get(key);
    if (!d) {
      d = designCell(seed, 'mutant');
      this.mutants.set(key, d);
    }
    return d;
  }

  /** A duplicate born with a mutation: an individual of that mutation's species. */
  mutantIndividual(seed: number, id: number): CellDesign {
    return this.look(this.rawMutantIndividual(seed, id), 'mine');
  }

  private rawMutantIndividual(seed: number, id: number): CellDesign {
    const i = Math.abs(Math.floor(id)) % CELL_POOL;
    const key = `i:${seed}:${i}`;
    let d = this.mutants.get(key);
    if (!d) {
      d = cellIndividual(this.rawMutant(seed), mixSeed(i + this.variant * CELL_POOL, 9));
      this.mutants.set(key, d);
    }
    return d;
  }

  /** The toxic version of a player cell (lookSeed null) or of a mutant duplicate. */
  toxic(lookSeed: number | null, id: number): CellDesign {
    return this.look(this.rawToxic(lookSeed, id), 'toxic');
  }

  private rawToxic(lookSeed: number | null, id: number): CellDesign {
    const i = Math.abs(Math.floor(id)) % CELL_POOL;
    const key = `t:${lookSeed ?? 'player'}:${i}`;
    let d = this.mutants.get(key);
    if (!d) {
      d = toxicCell(lookSeed === null ? this.rawIndividual('player', id) : this.rawMutantIndividual(lookSeed, id));
      this.mutants.set(key, d);
    }
    return d;
  }

  /** The spitter, mimic and thief (gameplay update 2): their own designs. */
  creature(kind: CreatureKind, id: number): CellDesign {
    const i = Math.abs(Math.floor(id)) % CELL_POOL;
    const key = `c:${kind}:${i}`;
    let d = this.mutants.get(key);
    if (!d) {
      d = creatureCell(kind === 'spitter' ? this.rawToxic(null, id) : this.rawIndividual(kind === 'thief' ? 'prey' : 'hunter', id), kind);
      this.mutants.set(key, d);
    }
    return this.look(d, kind === 'spitter' ? 'toxic' : 'hunter');
  }

  design(role: CellRole): CellDesign {
    return this.look(this.rawDesign(role), CellLibrary.side(role));
  }

  private rawDesign(role: CellRole): CellDesign {
    let d = this.species.get(role);
    if (!d) {
      d = designCell(role === 'mutant' ? 1 : this.seeds[role], role);
      this.species.set(role, d);
    }
    return d;
  }

  /** The individual for a cell, enemy or nutrient with this id. */
  individual(role: CellRole, id: number): CellDesign {
    return this.look(this.rawIndividual(role, id), CellLibrary.side(role));
  }

  private rawIndividual(role: CellRole, id: number): CellDesign {
    const i = Math.abs(Math.floor(id)) % CELL_POOL;
    const key = `${role}:${i}`;
    let d = this.people.get(key);
    if (!d) {
      d = cellIndividual(this.rawDesign(role), mixSeed(i + this.variant * CELL_POOL, 9));
      this.people.set(key, d);
    }
    return d;
  }
}
