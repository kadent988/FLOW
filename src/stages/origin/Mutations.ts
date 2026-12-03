/**
 * ORIGIN's mutations (owner, 2026-12-02): procedural, not a fixed list. A mutation is made from a
 * seed: the same seed gives the same mutation (its bonuses here, its look in CellDesign's 'mutant'
 * species), so a carrier, the duplicates born with its mutation and their toxic versions all match.
 *
 * Healthy mutations (from carriers) give one or two random bonuses; toxic ones (from traps and toxic
 * cells) one random debuff. Healthy bonuses are drawn from stronger ranges (owner rule).
 * Which stats exist and their ranges are PROPOSALS (OriginConfig: mutationRanges).
 *
 * Pure: no DOM, testable in Node.
 */

/**
 * What a mutation can change. Values are fractions (0.2 = 20%) except drift (hunger units) and
 * extraLife (how fast a spare life recharges: 1/seconds). The healthy list is the owner's
 * (2026-12-02): speed, less hunger, wanders later, longer reattach reach, more growth from food,
 * spikes, takes less damage, avoids toxicity, an extra life on a cooldown.
 */
export type MutationStat = 'speed' | 'hunger' | 'drift' | 'reach' | 'appetite' | 'spikes' | 'armour' | 'immunity' | 'extraLife' | 'frailty';
export type Effects = Record<MutationStat, number>;

export interface Mutation {
  seed: number;
  toxic: boolean;
  effects: Partial<Effects>;
}

/** Ranges a mutation's effects are drawn from: healthy bonuses and toxic debuffs. */
export interface MutationRanges {
  healthy: Partial<Record<MutationStat, [number, number]>>;
  toxic: Partial<Record<MutationStat, [number, number]>>;
  /** How many bonuses a healthy mutation has (inclusive range), and how many debuffs a toxic one. */
  healthyCount: [number, number];
  toxicCount: [number, number];
}

export const DEFAULT_RANGES: MutationRanges = {
  healthy: {
    speed: [0.1, 0.3],
    hunger: [-0.35, -0.15],
    drift: [0.08, 0.2],
    reach: [0.2, 0.5],
    appetite: [0.15, 0.4],
    spikes: [0.05, 0.15],
    armour: [0.25, 0.55],
    immunity: [0.35, 0.75],
    extraLife: [1 / 50, 1 / 25],
  },
  toxic: {
    speed: [-0.15, -0.05],
    hunger: [0.08, 0.22],
    drift: [-0.12, -0.04],
    appetite: [-0.25, -0.1],
    frailty: [0.04, 0.1],
  },
  healthyCount: [1, 2],
  toxicCount: [1, 1],
};

export function noEffects(): Effects {
  return { speed: 0, hunger: 0, drift: 0, reach: 0, appetite: 0, spikes: 0, armour: 0, immunity: 0, extraLife: 0, frailty: 0 };
}

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The mutation for a seed: always the same for the same seed. */
export function makeMutation(seed: number, toxic: boolean, ranges: MutationRanges = DEFAULT_RANGES): Mutation {
  const r = rng(seed ^ (toxic ? 0x5bd1e995 : 0x1b873593));
  const table = toxic ? ranges.toxic : ranges.healthy;
  const pool = Object.keys(table) as MutationStat[];
  const [lo, hi] = toxic ? ranges.toxicCount : ranges.healthyCount;
  const count = Math.min(pool.length, lo + Math.floor(r() * (hi - lo + 1)));
  const effects: Partial<Effects> = {};
  for (let i = 0; i < count; i++) {
    const k = Math.floor(r() * pool.length);
    const stat = pool.splice(k, 1)[0] as MutationStat;
    const [a, b] = table[stat] as [number, number];
    effects[stat] = Math.round((a + (b - a) * r()) * 10000) / 10000;
  }
  return { seed, toxic, effects };
}

/**
 * Strength of a mutation fixed by reorganizing, after `count` duplicates carrying it were fused
 * (owner: permanent but lesser; more copies add a little more each time, less with every one):
 * strength x (1 + decay + decay^2 + ... ), count terms. With 0.35 and 0.5: 0.35, 0.53, 0.61 ... up to 0.7.
 */
export function fixedFactor(count: number, strength: number, decay: number): number {
  if (count <= 0) return 0;
  return (strength * (1 - Math.pow(decay, count))) / (1 - decay);
}

/** Add `m`'s effects times `times` into `into`. */
export function addEffects(into: Effects, m: Mutation, times = 1): Effects {
  for (const [k, v] of Object.entries(m.effects) as [MutationStat, number][]) into[k] += v * times;
  return into;
}

/** A short name for a mutation, from its seed (for the developer panel). */
export function mutationName(m: Mutation): string {
  return (m.toxic ? 'T-' : 'M-') + (m.seed >>> 0).toString(36).toUpperCase().slice(-4).padStart(4, '0');
}

/** Plain words for each effect, e.g. "+18% swim speed". */
export function describeEffect(stat: MutationStat, v: number): string {
  const pct = (x: number): string => `${x >= 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)}%`;
  switch (stat) {
    case 'speed':
      return `${pct(v)} swim speed`;
    case 'hunger':
      return `${pct(v)} hunger`;
    case 'drift':
      return v >= 0 ? `wanders later (+${v.toFixed(2)} hunger)` : `wanders sooner (${v.toFixed(2)} hunger)`;
    case 'reach':
      return `${pct(v)} reattach reach`;
    case 'appetite':
      return `${pct(v)} growth from food`;
    case 'spikes':
      return `spikes: eats enemies up to ${Math.round(v * 100)}% nearer its size, hurts what eats it`;
    case 'armour':
      return `takes ${Math.round(v * 100)}% less damage (carrier wear, toxin)`;
    case 'immunity':
      return `resists ${Math.round(v * 100)}% of infections, less drawn to traps`;
    case 'extraLife':
      return `an extra life, recharging every ${Math.round(1 / v)} s`;
    case 'frailty':
      return `starves ${Math.round(v * 100)}% sooner`;
  }
}

export function describeMutation(m: Mutation, times = 1): string[] {
  return (Object.entries(m.effects) as [MutationStat, number][]).map(([k, v]) => describeEffect(k, v * times));
}
