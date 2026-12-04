/**
 * ORIGIN's mutations. Since ORIGIN 0.5 (roadmap milestone 4, owner 2026-12-03) a mutation is one of
 * a short list of named kinds (10 healthy, 5 toxic), each a fixed set of behaviours (KIND_EFFECTS;
 * what each does is an owner-approved proposal, the numbers are proposals). Each kind has one seed
 * (kindSeed), so every carrier, duplicate and infected cell of a kind looks the same.
 *
 * Before 0.5 (owner, 2026-12-02) mutations were procedural, not a fixed list. A mutation is made from a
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
  | 'erosion'
  // ORIGIN 0.5 behaviours (proposals):
  /** Spikes: chance a hunter's bite fails and it recoils. */
  | 'thorns'
  /** Flagella: fetches food from further away (fraction added to the range). */
  | 'fetch'
  /** Flagella: resists currents (fraction of the push removed). */
  | 'anchor'
  /** Glow: draws prey near it toward it (strength). */
  | 'lure'
  /** Spores: leaves a spore when it dies, which hatches a new duplicate. */
  | 'spore'
  /** Magnet: pulls food near it toward it (strength). */
  | 'magnet'
  /** Camouflage: hunters notice it only from this much closer (fraction of their sight removed). */
  | 'camo'
  /** Leech: its kills feed every duplicate (hunger removed from each). */
  | 'leech'
  /** Tendrils: holds the formation against currents, sweeping and traps (fraction resisted). */
  | 'tendril'
  /** Bloat (toxic): swells (fraction bigger, drawn) and lags. */
  | 'bloat'
  /** Parasite (toxic, owner 2026-12-03): extra hunger it puts on its host, per parasite clinging to it. */
  | 'parasite'
  /** Frenzy (toxic, owner 2026-12-03): no hunger; leaves to attack the closest thing in a huge range. */
  | 'frenzy'
  /** Plague (toxic, owner 2026-12-03): extra daughters when it divides (2 = three instead of one). */
  | 'plague'
  /** Drifter (toxic): drifts out of formation to wander (chance per second). */
  | 'loose';
export type Effects = Record<MutationStat, number>;

/** The named mutations (owner, 2026-12-03). */
export const HEALTHY_KINDS = ['spikes', 'flagella', 'glow', 'spores', 'magnet', 'camouflage', 'leech', 'shell', 'tendrils', 'cleanser'] as const;
export const TOXIC_KINDS = ['frenzy', 'bloat', 'contagion', 'plague', 'parasite'] as const;
export type HealthyKind = (typeof HEALTHY_KINDS)[number];
export type ToxicKind = (typeof TOXIC_KINDS)[number];
export type MutationKind = HealthyKind | ToxicKind;

/** What each kind does (proposals approved by the owner 2026-12-03; numbers are proposals). */
export const KIND_EFFECTS: Record<MutationKind, Partial<Effects>> = {
  spikes: { spikes: 0.15, thorns: 0.5 },
  flagella: { speed: 0.3, fetch: 1, anchor: 0.6 },
  glow: { lure: 1 },
  spores: { spore: 1 },
  magnet: { magnet: 1 },
  camouflage: { camo: 0.65 },
  leech: { leech: 0.2 },
  shell: { extraLife: 1 / 20 },
  tendrils: { tendril: 0.8 }, // owner 2026-12-03: everything linked to it ignores temptation, and the more are linked the less hungry they get (sim)
  cleanser: { immunity: 1, cleanse: 1 / 8 },
  // Toxic list revised by the owner 2026-12-03 (rot renamed contagion; plague added; drifter removed).
  frenzy: { frenzy: 1, speed: 0.25 },
  bloat: { bloat: 0.5, speed: -0.35, hunger: -0.4 },
  contagion: { hunger: 0.4, frailty: 0.25, contagion: 2 },
  plague: { hunger: 1, plague: 2 },
  parasite: { parasite: 0.5 },
};

/** The one seed of each kind (its look). */
export function kindSeed(kind: MutationKind): number {
  const all: readonly MutationKind[] = [...HEALTHY_KINDS, ...TOXIC_KINDS];
  return 0x51ed0 + all.indexOf(kind) * 7919;
}

/** The kind a seed stands for: a kind's own seed, or (any other seed) one picked from it. */
export function kindOf(seed: number, toxic: boolean): MutationKind {
  const list: readonly MutationKind[] = toxic ? TOXIC_KINDS : HEALTHY_KINDS;
  for (const k of list) if (kindSeed(k) === seed) return k;
  return list[Math.floor(rng(seed ^ 0x2545f491)() * list.length)] as MutationKind;
}

export interface Mutation {
  seed: number;
  toxic: boolean;
  /** Which named mutation it is (ORIGIN 0.5). */
  kind: MutationKind;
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
  return { speed: 0, hunger: 0, drift: 0, reach: 0, appetite: 0, spikes: 0, armour: 0, immunity: 0, extraLife: 0, cleanse: 0, slow: 0, growth: 0, purify: 0, frailty: 0, contagion: 0, attraction: 0, freeze: 0, erosion: 0, thorns: 0, fetch: 0, anchor: 0, lure: 0, spore: 0, magnet: 0, camo: 0, leech: 0, tendril: 0, bloat: 0, parasite: 0, loose: 0, frenzy: 0, plague: 0 };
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
  immunity: [0, 1],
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
  thorns: [0, 0.7],
  fetch: [0, 1.5],
  anchor: [0, 0.8],
  lure: [0, 3],
  spore: [0, 1],
  magnet: [0, 1.5],
  camo: [0, 0.8],
  leech: [0, 0.3],
  tendril: [0, 0.9],
  bloat: [0, 0.8],
  parasite: [0, 0.75],
  frenzy: [0, 1.5],
  plague: [0, 2],
  loose: [0, 0.15],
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

/** The mutation for a seed: one of the named kinds (ORIGIN 0.5). Always the same for the same seed. */
export function makeMutation(seed: number, toxic: boolean): Mutation {
  const kind = kindOf(seed, toxic);
  return { seed, toxic, kind, effects: { ...KIND_EFFECTS[kind] } };
}

/** A mutation of one named kind (with that kind's seed and look). */
export function mutationOfKind(kind: MutationKind): Mutation {
  const toxic = (TOXIC_KINDS as readonly string[]).includes(kind);
  return makeMutation(kindSeed(kind), toxic);
}

/** The old procedural mutation (before ORIGIN 0.5): random bonuses from ranges. Kept for reference and tests. */
export function makeProceduralMutation(seed: number, toxic: boolean, ranges: MutationRanges = DEFAULT_RANGES): Mutation {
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
  return { seed, toxic, kind: kindOf(seed, toxic), effects };
}

/** Add `m`'s effects times `times` into `into`. */
export function addEffects(into: Effects, m: Mutation, times = 1): Effects {
  for (const [k, v] of Object.entries(m.effects) as [MutationStat, number][]) into[k] += v * times;
  return into;
}

/** A mutation's name (for the developer panel). */
export function mutationName(m: Mutation): string {
  return m.kind.charAt(0).toUpperCase() + m.kind.slice(1);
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
    case 'thorns':
      return `${Math.round(v * 100)}% of hunter bites fail and the hunter recoils`;
    case 'fetch':
      return `fetches food from ${pct(v)} further`;
    case 'anchor':
      return `resists ${Math.round(v * 100)}% of a current's push`;
    case 'lure':
      return 'glows: draws nearby prey toward it';
    case 'spore':
      return 'leaves a spore when it dies, which hatches a new duplicate';
    case 'magnet':
      return 'pulls nearby food toward it';
    case 'camo':
      return `hunters notice it only from ${Math.round((1 - v) * 100)}% as far`;
    case 'leech':
      return `its kills feed every duplicate (−${Math.round(v * 100)}% hunger each)`;
    case 'tendril':
      return `holds the formation: resists ${Math.round(v * 100)}% of currents, sweeping and trap lures`;
    case 'bloat':
      return `swells ${Math.round(v * 100)}% bigger and lags behind`;
    case 'parasite':
      return `tiny; clings to a healthy duplicate and makes it ${Math.round(v * 100)}% hungrier (stacks); breeds new parasites; alone it starves and dies fast`;
    case 'frenzy':
      return 'never hungry; leaves to attack the closest thing from far away (click to call it back)';
    case 'plague':
      return `divides into ${Math.round(v) + 1} instead of 1, all infected`;
    case 'loose':
      return 'keeps drifting out of formation';
  }
}

export function describeMutation(m: Mutation, times = 1): string[] {
  return (Object.entries(m.effects) as [MutationStat, number][]).map(([k, v]) => describeEffect(k, v * times));
}

// --- Hybrids (ORIGIN 0.5, owner 2026-12-03) ------------------------------------------------
// Reorganizing writes each mutation the group carried (healthy or toxic) into the cell's DNA, up to
// `dnaMax` slots. When the DNA holds every part of a recipe, the hybrid is active and acts on every
// duplicate. Recipes and behaviours: owner; names: proposals (Bloom, Symbiote new).

export type HybridKind = 'purifier' | 'predator' | 'lantern' | 'berserker' | 'bloom' | 'symbiote';

export interface Hybrid {
  kind: HybridKind;
  /** 'group': acts on every duplicate. 'cell': the main cell births duplicates that carry it, and only they act (owner 2026-12-03). */
  reach: 'group' | 'cell';
  name: string;
  recipe: readonly MutationKind[];
  text: string;
}

export const HYBRIDS: readonly Hybrid[] = [
  { kind: 'purifier', reach: 'group', name: 'Purifier', recipe: ['cleanser', 'shell', 'tendrils'], text: 'duplicates close to each other are linked by tendrils; none can be infected' },
  { kind: 'predator', reach: 'cell', name: 'Predator', recipe: ['spikes', 'flagella', 'leech'], text: 'predator duplicates dash out at killable enemies in range, kill and come back; every kill feeds all' },
  { kind: 'lantern', reach: 'cell', name: 'Lantern swarm', recipe: ['glow', 'camouflage', 'flagella'], text: 'hunters never see lantern duplicates; they lure prey from far away' },
  { kind: 'berserker', reach: 'cell', name: 'Berserker', recipe: ['flagella', 'frenzy'], text: 'berserker duplicates are frenzied (attack the closest thing) and can never starve' },
  { kind: 'bloom', reach: 'cell', name: 'Bloom', recipe: ['spores', 'bloat'], text: 'a dying bloom duplicate bursts into infected spores that lure enemies in and kill them; each kill is a new duplicate' },
  { kind: 'symbiote', reach: 'group', name: 'Symbiote', recipe: ['contagion', 'cleanser'], text: 'tiny symbiotes cling to duplicates and breed; each makes its host less hungry (stacks)' },
];

/** The hybrids a DNA (list of kinds) makes. */
export function hybridsFor(kinds: Iterable<MutationKind>): HybridKind[] {
  const have = new Set(kinds);
  return HYBRIDS.filter((h) => h.recipe.every((k) => have.has(k))).map((h) => h.kind);
}

/** Hybrids that live in their own duplicates (births from the main cell), not across the whole group. */
export const CELL_HYBRIDS: readonly HybridKind[] = HYBRIDS.filter((h) => h.reach === 'cell').map((h) => h.kind);

export function hybridInfo(kind: HybridKind): Hybrid {
  return HYBRIDS.find((h) => h.kind === kind) as Hybrid;
}
