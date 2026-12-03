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
export type MutationStat =
  | 'speed'
  | 'hunger'
  | 'drift'
  | 'reach'
  | 'appetite'
  | 'spikes'
  | 'armour'
  | 'immunity'
  | 'extraLife'
  /** Healthy (owner, round 3): cures nearby infected duplicates (cure progress per second). */
  | 'cleanse'
  /** Healthy: slows enemies near it (fraction). */
  | 'slow'
  /** Healthy (owner, round 4): every duplicate born afterwards is this much bigger (fraction). */
  | 'growth'
  /** Healthy (owner, round 5): very slowly removes a permanent toxic debuff (chance a second to remove one fused copy). */
  | 'purify'
  | 'frailty'
  /** Toxic (owner, round 3): spreads its toxin to healthy duplicates faster (fraction added to the spread rate). */
  | 'contagion'
  /** Toxic: drawn toward traps, toxic cells and enemies (fraction of the way its place is pulled). */
  | 'attraction'
  /** Toxic: now and then freezes in place for a few seconds (freezes per second). */
  | 'freeze'
  /** Toxic (owner, round 4): very slowly wears away a permanent buff (chance a second to remove one fused copy). */
  | 'erosion';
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
    cleanse: [1 / 25, 1 / 10],
    slow: [0.15, 0.35],
    growth: [0.05, 0.12],
    purify: [1 / 40, 1 / 20], // was [1/90, 1/45]; owner: shorter cooldown
  },
  toxic: {
    speed: [-0.15, -0.05],
    hunger: [0.08, 0.22],
    drift: [-0.12, -0.04],
    appetite: [-0.25, -0.1],
    frailty: [0.04, 0.1],
    contagion: [0.5, 1.5],
    attraction: [0.15, 0.35],
    freeze: [1 / 50, 1 / 20],
    erosion: [1 / 90, 1 / 45],
  },
  healthyCount: [1, 2],
  toxicCount: [1, 1],
};

export function noEffects(): Effects {
  return { speed: 0, hunger: 0, drift: 0, reach: 0, appetite: 0, spikes: 0, armour: 0, immunity: 0, extraLife: 0, cleanse: 0, slow: 0, growth: 0, purify: 0, frailty: 0, contagion: 0, attraction: 0, freeze: 0, erosion: 0 };
}

/**
 * Caps on the total of every effect on one duplicate (owner: "make sure there are caps on all the
 * bonuses"), whatever mutations add up. Numbers are proposals.
 */
export const EFFECT_LIMITS: Record<MutationStat, [number, number]> = {
  speed: [-0.4, 0.6],
  hunger: [-0.6, 1],
  drift: [-0.2, 0.3],
  reach: [0, 1],
  appetite: [-0.5, 0.8],
  spikes: [0, 0.2],
  armour: [0, 0.7],
  immunity: [0, 0.85],
  extraLife: [0, 1 / 15],
  cleanse: [0, 0.2],
  slow: [0, 0.5],
  growth: [0, 0.25],
  purify: [0, 1 / 15],
  frailty: [0, 0.3],
  contagion: [0, 3],
  attraction: [0, 0.6],
  freeze: [0, 0.1],
  erosion: [0, 1 / 30],
};

/** Clamp every effect into its limits. */
export function capEffects(e: Effects): Effects {
  for (const k of Object.keys(e) as MutationStat[]) {
    const [lo, hi] = EFFECT_LIMITS[k];
    e[k] = Math.min(hi, Math.max(lo, e[k]));
  }
  return e;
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
    case 'cleanse':
      return `cures nearby toxic duplicates (about ${Math.round(1 / v)} s each)`;
    case 'slow':
      return `slows enemies near it by ${Math.round(v * 100)}%`;
    case 'growth':
      return `future duplicates are ${Math.round(v * 100)}% bigger`;
    case 'purify':
      return `slowly removes a permanent toxic debuff (about every ${Math.round(1 / v)} s)`;
    case 'erosion':
      return `slowly wears away a permanent buff (about every ${Math.round(1 / v)} s)`;
    case 'contagion':
      return `spreads its toxin ${Math.round(v * 100)}% faster`;
    case 'attraction':
      return `drawn toward toxicity and enemies`;
    case 'freeze':
      return `sometimes freezes in place (about every ${Math.round(1 / v)} s)`;
  }
}

export function describeMutation(m: Mutation, times = 1): string[] {
  return (Object.entries(m.effects) as [MutationStat, number][]).map(([k, v]) => describeEffect(k, v * times));
}
