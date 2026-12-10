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
  | 'loose'
  /** Antibody (owner 2026-12-08, gameplay update): pushes toxic enemies away from it (strength). */
  | 'repel';
export type Effects = Record<MutationStat, number>;

/**
 * Every kind ever made, in a fixed order: a kind's seed (its look) comes from its place here, so this
 * order must never change. Since the mutation tree (entry 115, owner 2026-12-04) only the active kinds
 * below are found in the world; the retired ones stay for the lab, old tests and old behaviours.
 */
export const ALL_KINDS = ['spikes', 'flagella', 'glow', 'spores', 'magnet', 'camouflage', 'leech', 'shell', 'tendrils', 'cleanser', 'frenzy', 'bloat', 'contagion', 'plague', 'parasite', 'antibody'] as const;
export type MutationKind = (typeof ALL_KINDS)[number];
/**
 * The active kinds (owner, 2026-12-04): spikes took in flagella, shell took in camouflage, glow took in
 * magnet; leech and spores came back as supports (round 4). Mains and supports: see MAIN_KINDS below.
 */
export const HEALTHY_KINDS = ['spikes', 'shell', 'cleanser', 'glow', 'tendrils', 'leech', 'spores', 'antibody'] as const;
export const TOXIC_KINDS = ['plague', 'parasite', 'frenzy'] as const;
/** Kinds no longer found in the world (entry 115). */
export const RETIRED_KINDS = ['flagella', 'magnet', 'camouflage', 'bloat', 'contagion'] as const;
export type HealthyKind = (typeof HEALTHY_KINDS)[number];
export type ToxicKind = (typeof TOXIC_KINDS)[number];
const TOXIC_SET: ReadonlySet<string> = new Set(['frenzy', 'bloat', 'contagion', 'plague', 'parasite']);
export function isToxicKind(k: MutationKind): boolean {
  return TOXIC_SET.has(k);
}

/** What each kind does (proposals approved by the owner 2026-12-03; numbers are proposals). */
export const KIND_EFFECTS: Record<MutationKind, Partial<Effects>> = {
  // Entry 115 (owner): spikes = spikes + flagella, shell = shell + camouflage, glow = glow + magnet.
  spikes: { spikes: 0.15, thorns: 0.5, speed: 0.3, fetch: 1, anchor: 0.6 },
  flagella: { speed: 0.3, fetch: 1, anchor: 0.6 },
  glow: { lure: 1, magnet: 1 },
  spores: { spore: 1 },
  magnet: { magnet: 1 },
  camouflage: { camo: 0.65 },
  leech: { leech: 0.2 },
  shell: { extraLife: 1 / 20, camo: 0.65 },
  tendrils: { tendril: 0.8 }, // owner 2026-12-03: everything linked to it ignores temptation, and the more are linked the less hungry they get (sim)
  cleanser: { immunity: 1, cleanse: 1 / 8 },
  // Toxic list revised by the owner 2026-12-03 (rot renamed contagion; plague added; drifter removed).
  frenzy: { frenzy: 1, speed: 0.25 },
  bloat: { bloat: 0.5, speed: -0.35, hunger: -0.4 },
  contagion: { hunger: 0.4, frailty: 0.25, contagion: 2 },
  plague: { hunger: 1, plague: 2 },
  parasite: { parasite: 0.5 },
  // Owner 2026-12-08 (gameplay update): a support that pushes toxic enemies away.
  antibody: { repel: 1 },
};

/** The one seed of each kind (its look). */
export function kindSeed(kind: MutationKind): number {
  return 0x51ed0 + ALL_KINDS.indexOf(kind) * 7919;
}

/** The kind a seed stands for: a kind's own seed, or (any other seed) one of the active kinds picked from it. */
export function kindOf(seed: number, toxic: boolean): MutationKind {
  for (const k of ALL_KINDS) if (kindSeed(k) === seed && isToxicKind(k) === toxic) return k;
  const list: readonly MutationKind[] = toxic ? TOXIC_KINDS : HEALTHY_KINDS;
  return list[Math.floor(rng(seed ^ 0x2545f491)() * list.length)] as MutationKind;
}

export interface Mutation {
  seed: number;
  toxic: boolean;
  /** Which named mutation it is (ORIGIN 0.5). */
  kind: MutationKind;
  effects: Partial<Effects>;
  /** A complex mutation (entry 115): the two kinds that bonded, `kind` being the first. */
  pair?: readonly [MutationKind, MutationKind];
  /** A complex mutation's name. */
  name?: string;
  /** A hyper-mutation's own ability (round 4). */
  ability?: HyperAbility;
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
  return { speed: 0, hunger: 0, drift: 0, reach: 0, appetite: 0, spikes: 0, armour: 0, immunity: 0, extraLife: 0, cleanse: 0, slow: 0, growth: 0, purify: 0, frailty: 0, contagion: 0, attraction: 0, freeze: 0, erosion: 0, thorns: 0, fetch: 0, anchor: 0, lure: 0, spore: 0, magnet: 0, camo: 0, leech: 0, tendril: 0, bloat: 0, parasite: 0, loose: 0, frenzy: 0, plague: 0, repel: 0 };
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
  repel: [0, 2],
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
  return makeMutation(kindSeed(kind), isToxicKind(kind));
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
  if (m.name) return m.name;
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
    case 'repel':
      return 'pushes toxic enemies away from it';
  }
}

/** Only the effects that change anything (a stat at 0, or rounding to 0%, is left out: the lab, owner 2026-12-07). */
export function describeMutation(m: Mutation, times = 1): string[] {
  return (Object.entries(m.effects) as [MutationStat, number][]).filter(([, v]) => Math.abs(v * times) >= 0.005).map(([k, v]) => describeEffect(k, v * times));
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

// --- The mutation tree (entries 115-116, owner 2026-12-04) ---------------------------------------
// Owner rules (round 4): one main per run (spikes, shell, cleanser or plague); supports around it
// (glow, tendrils, leech, spores; parasite and frenzy are toxic supports). Four leaves, one per
// reorganize, the kind most of the group carried among those allowed. Pairs (leaves 1+2, 3+4) bond
// into hyper-mutations at the next reorganize, and the two into a final hybrid at the one after.
// Final hybrids: Pandemic, Blight, Leviathan (3 versions), Mirror, then by category Spear, Bastion,
// Garden. Names, abilities and numbers are proposals.

/** Leaf slots in the DNA (owner: "maybe 4"). */
export const DNA_LEAVES = 4;

/** The main kinds (owner, round 4). The first one written is the run's main; no other main after it. */
export const MAIN_KINDS = ['spikes', 'shell', 'cleanser', 'plague'] as const;
export const SUPPORT_KINDS = ['glow', 'tendrils', 'leech', 'spores', 'antibody', 'parasite', 'frenzy'] as const;
export type MainKind = (typeof MAIN_KINDS)[number];
export type Category = 'attack' | 'defence' | 'support';
/** Each healthy kind's category (owner: glow support, tendrils defence; the rest proposals). Toxic supports have none: they make Blight. */
export const CATEGORY: Partial<Record<MutationKind, Category>> = {
  spikes: 'attack', leech: 'attack',
  shell: 'defence', tendrils: 'defence', spores: 'defence', antibody: 'defence',
  cleanser: 'support', glow: 'support',
};

export function isMainKind(k: MutationKind): boolean {
  return (MAIN_KINDS as readonly string[]).includes(k);
}

/** The run's main: the first main kind in the leaves (null before one is written). */
export function mainOf(leaves: readonly MutationKind[]): MutationKind | null {
  return leaves.find(isMainKind) ?? null;
}

/**
 * Whether a kind may be written as the next leaf (owner, round 4; plague round 5): before a main only
 * a main; with plague as the main only plague; otherwise the main again or any support. Never a second
 * main this way — except plague, which can always take hold, however full the tree: it infects every
 * leaf already there instead of needing its own slot (see `applyLeaf`).
 */
export function canWriteLeaf(leaves: readonly MutationKind[], k: MutationKind): boolean {
  if (!(ALL_KINDS as readonly string[]).includes(k)) return false;
  if (k === 'plague') return true;
  if (leaves.length >= DNA_LEAVES) return false;
  const main = mainOf(leaves);
  if (!main) return isMainKind(k);
  if (main === 'plague') return false; // k is never 'plague' here (handled above)
  return k === main || (SUPPORT_KINDS as readonly string[]).includes(k);
}

/**
 * Write a leaf into the tree, or — plague, caught with an established different main (owner round 5) —
 * have it infect every leaf already there (turning them all to plague) instead of taking its own slot,
 * clearing whatever had bonded so the tree can head to Pandemic fresh. Returns whether anything changed.
 */
export function applyLeaf(t: DNATree, k: MutationKind): boolean {
  if (!canWriteLeaf(t.leaves, k)) return false;
  if (k === 'plague' && t.leaves.length > 0 && t.leaves.some((x) => x !== 'plague')) {
    // Owner 2026-12-08: plague replaces everything at once: every leaf becomes plague, every bonded
    // hyper-mutation becomes Outbreak, and a final already formed becomes Pandemic.
    for (let i = 0; i < t.leaves.length; i++) t.leaves[i] = 'plague';
    t.complexes = t.complexes.map((c) => (c ? complexOf('plague', 'plague') : null));
    if (t.final) t.final = finalHybridOf(t.leaves);
    return true;
  }
  if (t.leaves.length >= DNA_LEAVES) return false;
  t.leaves.push(k);
  return true;
}

/**
 * The leaf a reorganize writes (owner, ORIGIN roadmap 0.19): the most common allowed kind among the
 * fused duplicates that is not written yet. A kind already written is written again only when it is
 * the only mutated kind the duplicates carried (main spikes; 2 spikes + 1 glow writes glow). Plain
 * duplicates are never counted. Ties go to the kind counted first.
 */
export function pickLeaf(leaves: readonly MutationKind[], tally: ReadonlyMap<MutationKind, number>): MutationKind | null {
  const present = [...tally].filter(([, n]) => n > 0);
  const allowed = present.filter(([k]) => canWriteLeaf(leaves, k));
  const fresh = allowed.filter(([k]) => !leaves.includes(k));
  const pool = fresh.length > 0 ? fresh : present.length === 1 ? allowed : [];
  let best: [MutationKind, number] | null = null;
  for (const e of pool) if (best === null || e[1] > best[1]) best = e;
  return best ? best[0] : null;
}

function cap1(k: string): string {
  return k.charAt(0).toUpperCase() + k.slice(1);
}

/** Two kinds in their fixed order: healthy before toxic, then ALL_KINDS order. */
export function orderPair(a: MutationKind, b: MutationKind): [MutationKind, MutationKind] {
  const rank = (k: MutationKind): number => (isToxicKind(k) ? 100 : 0) + ALL_KINDS.indexOf(k);
  return rank(a) <= rank(b) ? [a, b] : [b, a];
}

function pairKey(a: MutationKind, b: MutationKind): string {
  const [x, y] = orderPair(a, b);
  return `${x}+${y}`;
}

/**
 * What a hyper-mutation duplicate can do: each combines its parents' abilities (owner, ORIGIN roadmap
 * 0.20, `Documents/MUTATIONS.md`; numbers are proposals).
 */
export type HyperAbility =
  | 'quills' | 'wall' | 'sanctuary'
  | 'decoy' | 'cling' | 'bleed' | 'burrs'
  | 'hoard' | 'reef' | 'clamp' | 'baitPoison'
  | 'dawn' | 'mend' | 'purge' | 'baitConvert'
  | 'outbreak'
  | 'latch' | 'picky'
  | 'drain' | 'rabid' | 'ravage'
  // Gameplay update (owner 2026-12-08): Antibody's pairs.
  | 'lance' | 'mantle'
  | 'vaccine' | 'serum' | 'beacon' | 'filter' | 'phage' | 'inoculum'
  // Gameplay update (owner 2026-12-08: support pairs get small abilities; the abilities are proposals).
  | 'lumen' | 'whirl' | 'lure' | 'wisp' | 'net' | 'strangle' | 'sprout' | 'ride' | 'tick' | 'puff';

export interface HyperInfo {
  name: string;
  ability?: HyperAbility;
  text?: string;
}

/** Happy Parasite and Happy Frenzy (owner 2026-12-07): one mutation each, whatever healthy kind tamed it. */
const HAPPY_PARASITE_INFO: HyperInfo = { name: 'Happy Parasite', ability: 'latch', text: 'latches onto enemies instead of the group, draining them' };
const HAPPY_FRENZY_INFO: HyperInfo = { name: 'Happy Frenzy', ability: 'picky', text: 'only attacks enemies smaller than it' };

const HYPER_LIST: [MutationKind, MutationKind, HyperInfo][] = [
  // Main twice.
  ['spikes', 'spikes', { name: 'Quils', ability: 'quills', text: 'automatically shoots the nearest enemy nearby, shrinking it; kills it outright once small enough' }],
  ['shell', 'shell', { name: 'Fortress', ability: 'wall', text: 'when a hunter comes near it stops and becomes a wall hunters cannot pass' }],
  ['cleanser', 'cleanser', { name: 'Panacea', ability: 'sanctuary', text: 'fully immune to infection; infected duplicates near it stop losing life' }],
  ['plague', 'plague', { name: 'Outbreak', ability: 'outbreak', text: 'its daughters are born ready to divide again' }],
  // Main + support (owner: these get abilities; two supports only add up).
  ['spikes', 'glow', { name: 'Angler', ability: 'decoy', text: 'drops a glowing decoy that hunters chase instead' }],
  ['spikes', 'tendrils', { name: 'Harpoon', ability: 'cling', text: 'clings to enemies and lowers their size' }],
  ['spikes', 'leech', { name: 'Bloodletter', ability: 'bleed', text: 'enemies it touches bleed and shrink, and the bleeding feeds the group' }],
  ['spikes', 'spores', { name: 'Burr', ability: 'burrs', text: 'when it dies it bursts into spiked spores that hatch as spikes duplicates' }],
  ['shell', 'glow', { name: 'Pearl', ability: 'hoard', text: 'glows so hunters attack it instead of the others, and bounce off' }],
  ['shell', 'tendrils', { name: 'Coral', ability: 'reef', text: 'duplicates near it share its armour' }],
  ['shell', 'leech', { name: 'Clam', ability: 'clamp', text: 'clamps a hunter that touches it and feeds on it while it is held' }],
  ['shell', 'spores', { name: 'Cocoon', ability: 'baitPoison', text: 'launches spores that attract enemies; an enemy that eats one dies' }],
  ['cleanser', 'glow', { name: 'Halo', ability: 'dawn', text: 'draws nearby toxic enemies in and converts what it catches into a duplicate; duplicates near it cannot catch toxic water' }],
  ['cleanser', 'tendrils', { name: 'Mender', ability: 'mend', text: 'nearby duplicates share what they have eaten, hunger evening out between them' }],
  ['cleanser', 'leech', { name: 'Purger', ability: 'purge', text: 'each kill cures the nearest infected duplicate' }],
  ['cleanser', 'spores', { name: 'Seedbed', ability: 'baitConvert', text: 'launches spores that attract enemies; an enemy that eats one becomes your duplicate' }],
  // Antibody (owner 2026-12-08, gameplay update): spikes and shell get their toxin counter from it.
  ['spikes', 'antibody', { name: 'Lancet', ability: 'lance', text: 'kills a toxic enemy it touches at once, and is never infected by one' }],
  ['shell', 'antibody', { name: 'Mantle', ability: 'mantle', text: 'a membrane toxic enemies cannot come close to' }],
  ['cleanser', 'antibody', { name: 'Vaccine', ability: 'vaccine', text: 'when a toxic enemy comes near, the duplicates around it are immune for a while' }],
  // Any healthy kind + a toxic support (owner 2026-12-07): one Happy mutation each (listed once).
  ['spikes', 'parasite', HAPPY_PARASITE_INFO],
  ['spikes', 'frenzy', HAPPY_FRENZY_INFO],
  // Two supports: their effects add up (owner 2026-12-07), plus a small ability each (owner 2026-12-08; abilities are proposals).
  ['glow', 'glow', { name: 'Lumen', ability: 'lumen', text: 'a wide light round the group that pushes back darkness' }],
  ['tendrils', 'tendrils', { name: 'Weaver', ability: 'net', text: 'a net between it and the duplicates linked to it; enemies that cross it are held' }],
  ['leech', 'leech', { name: 'Lamprey', ability: 'ride', text: 'latches onto a bleeding enemy and rides it, draining it' }],
  ['spores', 'spores', { name: 'Puffball', ability: 'puff', text: 'a spore cloud that bursts on a clump of enemies' }],
  ['glow', 'tendrils', { name: 'Siren', ability: 'whirl', text: 'now and then a slow whirlpool drags nearby enemies into a clump' }],
  ['glow', 'leech', { name: 'Wisp', ability: 'wisp', text: 'small lights seek out bleeding enemies near it and drain them' }],
  ['glow', 'spores', { name: 'Firefly', ability: 'lure', text: 'glowing spores that lure enemies to where they land, away from the group' }],
  ['tendrils', 'leech', { name: 'Strangler', ability: 'strangle', text: 'held enemies near it are drained and shrink; it briefly holds what it touches' }],
  ['tendrils', 'spores', { name: 'Mycelium', ability: 'sprout', text: 'when a linked duplicate near it dies, spores sprout where it fell' }],
  ['leech', 'spores', { name: 'Tick', ability: 'tick', text: 'every kill near it leaves a tick that jumps to the next enemy and makes it bleed' }],
  ['antibody', 'antibody', { name: 'Serum', ability: 'serum', text: 'every so often one infected duplicate in the group is cured' }],
  ['glow', 'antibody', { name: 'Beacon', ability: 'beacon', text: 'draws toxic enemies away from the group into one clump' }],
  ['tendrils', 'antibody', { name: 'Filter', ability: 'filter', text: 'duplicates near it cannot be infected' }],
  ['leech', 'antibody', { name: 'Phage', ability: 'phage', text: 'feeds on toxic enemies it touches, draining them to death' }],
  ['spores', 'antibody', { name: 'Inoculum', ability: 'inoculum', text: 'now and then a spore puff cures an infected duplicate near it and withers a toxic enemy' }],
  // Toxic support pairs (owner 2026-12-07): harmful abilities.
  ['parasite', 'parasite', { name: 'Hive', ability: 'drain', text: 'slowly drains its host' }],
  ['frenzy', 'frenzy', { name: 'Rabid', ability: 'rabid', text: 'now and then attacks a duplicate with a healthy mutation' }],
  ['parasite', 'frenzy', { name: 'Ravager', ability: 'ravage', text: 'parasite-sized; attaches to your main cell, and every other duplicate you birth withers' }],
];

/** The pairs that make a hyper-mutation with its own ability (for the lineage "All genes" table, entry 117). */
export const HYPER_PAIRS: readonly (readonly [MutationKind, MutationKind, HyperInfo])[] = HYPER_LIST.filter(([, , h]) => h.ability !== undefined);
/** Every hyper-mutation pair there is, ability or not (the lab, entry 121: "let me see what they all do"). */
export const ALL_HYPER_PAIRS: readonly (readonly [MutationKind, MutationKind, HyperInfo])[] = HYPER_LIST;

/** Hyper-mutation names and abilities, keyed by pair. */
export const HYPERS: ReadonlyMap<string, HyperInfo> = new Map(HYPER_LIST.map(([a, b, info]) => [pairKey(a, b), info]));

/** The toxic support a healthy kind tames into a Happy mutation, if this pair is one. */
export function happyOf(a: MutationKind, b: MutationKind): MutationKind | null {
  const [x, y] = orderPair(a, b);
  return !isToxicKind(x) && (y === 'parasite' || y === 'frenzy') ? y : null;
}

export function hyperInfo(a: MutationKind, b: MutationKind): HyperInfo {
  const happy = happyOf(a, b);
  if (happy) return happy === 'parasite' ? HAPPY_PARASITE_INFO : HAPPY_FRENZY_INFO;
  const known = HYPERS.get(pairKey(a, b));
  if (known) return known;
  const [x, y] = orderPair(a, b);
  return { name: `${cap1(x)}-${cap1(y)}` };
}

export function complexName(a: MutationKind, b: MutationKind): string {
  return hyperInfo(a, b).name;
}

/** How much stronger a hyper-mutation of one kind twice is than the kind alone (proposal). */
export const DOUBLE_STRENGTH = 1.5;

/**
 * Effect tweaks beyond the plain sum: the Happy mutations lose their drawback (Happy Frenzy is tougher
 * for it); Hive, Rabid and Ravager stay debuffs on top of their abilities.
 */
const COMPLEX_OVERRIDES: Partial<Record<string, (e: Partial<Effects>) => void>> = {
  [pairKey('parasite', 'parasite')]: (e) => (e.frailty = (e.frailty ?? 0) + 0.15),
  [pairKey('frenzy', 'frenzy')]: (e) => (e.drift = (e.drift ?? 0) - 0.15),
  [pairKey('parasite', 'frenzy')]: (e) => (e.frailty = (e.frailty ?? 0) + 0.2),
  // Lancet is never infected by the toxic enemies it kills.
  [pairKey('spikes', 'antibody')]: (e) => (e.immunity = 1),
};

/**
 * A hyper-mutation: both parents' effects together (one kind twice: 1.5x), plus its own ability.
 * Two toxic kinds stay toxic. It looks like its first kind and wears both kinds' parts.
 * A Happy mutation (owner 2026-12-07) is the same whatever tamed it: the toxic support's own effects
 * without its drawback, its look, and its kind (the pair still records both parents).
 */
export function complexOf(a: MutationKind, b: MutationKind): Mutation {
  // Dull (owner, roadmap 0.22): with a mutation it forms no hyper, the pair just stays that mutation
  const [x, y] = orderPair(a, b);
  const effects: Partial<Effects> = {};
  const add = (k: MutationKind, times: number): void => {
    for (const [stat, v] of Object.entries(KIND_EFFECTS[k]) as [MutationStat, number][]) effects[stat] = (effects[stat] ?? 0) + v * times;
  };
  const happy = happyOf(x, y);
  if (happy) {
    add(happy, 1);
    if (happy === 'parasite') effects.parasite = 0;
    else effects.armour = (effects.armour ?? 0) + 0.2;
    const info = hyperInfo(x, y);
    return { seed: kindSeed(happy), toxic: false, kind: happy, effects, pair: [x, y], name: info.name, ability: info.ability };
  }
  if (x === y) add(x, DOUBLE_STRENGTH);
  else {
    add(x, 1);
    add(y, 1);
  }
  COMPLEX_OVERRIDES[pairKey(x, y)]?.(effects);
  const info = hyperInfo(x, y);
  const m: Mutation = { seed: kindSeed(x), toxic: isToxicKind(x) && isToxicKind(y), kind: x, effects, pair: [x, y], name: info.name };
  if (info.ability) m.ability = info.ability;
  return m;
}

/** The weak passive each leaf gives every duplicate (per leaf of that kind; proposals). */
export const PASSIVES: Partial<Record<MutationKind, Partial<Effects>>> = {
  spikes: { thorns: 0.12, spikes: 0.03 },
  shell: { armour: 0.2, camo: 0.12 },
  glow: { magnet: 0.25, lure: 0.2 },
  cleanser: { immunity: 0.25 },
  tendrils: { tendril: 0.2 },
  leech: { leech: 0.04 },
  spores: { spore: 0.15 },
  plague: { hunger: 0.12 },
  parasite: { frailty: 0.05 },
  frenzy: { drift: -0.05 },
  antibody: { repel: 0.25 },
};

export type FinalKind = 'spear' | 'bastion' | 'garden' | 'leviathan' | 'mirror' | 'pandemic' | 'blight';

export interface FinalInfo {
  name: string;
  /** How the group moves. */
  group: string;
  /** The right-click ability. */
  ability: string;
}

export const FINALS: Record<FinalKind, FinalInfo> = {
  spear: { name: 'Spear', group: 'the group forms a wedge ahead of you', ability: 'Lunge: the wedge shoots to the pointer and flows back' },
  bastion: { name: 'Bastion', group: 'the group forms a ring around you', ability: 'Hold to close: the ring shrinks into a shell hunters bounce off; you slow down' },
  garden: { name: 'Garden', group: 'the group can be planted and left to feed and heal', ability: 'Plant the group at the pointer; click again to call it home' },
  leviathan: { name: 'Leviathan', group: 'no duplicates: you are one huge body that slowly loses mass and is swarmed', ability: 'Engulf: a wide mouth swallows everything smaller around you' },
  mirror: { name: 'Mirror', group: 'half the group moves as your mirror image', ability: 'Swap: jump to your mirror image' },
  pandemic: { name: 'Pandemic', group: 'every birth is plague', ability: 'Outbreak: every plague duplicate bursts; what it infects becomes yours' },
  blight: { name: 'Blight', group: 'duplicates ride enemies and steer them toward you', ability: 'Harvest: every ridden enemy bursts into new duplicates' },
};

export interface FinalHybrid {
  kind: FinalKind;
  name: string;
  /** The run's main (Leviathan's version). */
  main: MutationKind | null;
  /** How many of the four leaves each kind filled. */
  counts: Partial<Record<MutationKind, number>>;
}

/** Which final hybrid four leaves in two pairs make (owner's order, round 4). */
export function finalKindOf(leaves: readonly MutationKind[]): FinalKind {
  const main = mainOf(leaves);
  if (main === 'plague') return 'pandemic';
  if (leaves.some((k) => k === 'parasite' || k === 'frenzy')) return 'blight';
  if (main && leaves.every((k) => k === main)) return 'leviathan';
  const p1 = [leaves[0], leaves[1]].sort().join('+');
  const p2 = [leaves[2], leaves[3]].sort().join('+');
  if (p1 === p2 && leaves[0] !== leaves[1]) return 'mirror';
  const score: Record<Category, number> = { attack: 0, defence: 0, support: 0 };
  for (const k of leaves) {
    const cat = CATEGORY[k];
    if (cat) score[cat]++;
  }
  const mainCat = main ? CATEGORY[main] : undefined;
  let best: Category = mainCat ?? 'attack';
  for (const cat of ['attack', 'defence', 'support'] as Category[]) if (score[cat] > score[best]) best = cat;
  return best === 'attack' ? 'spear' : best === 'defence' ? 'bastion' : 'garden';
}

export function finalHybridOf(leaves: readonly MutationKind[], _complexes?: readonly Mutation[]): FinalHybrid {
  const counts: Partial<Record<MutationKind, number>> = {};
  for (const k of leaves) counts[k] = (counts[k] ?? 0) + 1;
  const kind = finalKindOf(leaves);
  const main = mainOf(leaves);
  const name = kind === 'leviathan' && main ? `${cap1(main)} Leviathan` : FINALS[kind].name;
  return { kind, name, main, counts };
}

/** The final hybrid's steady effects on the main cell and on every duplicate (proposals). */
export function finalPowers(f: FinalHybrid | null): { main: Effects; group: Effects } {
  const main = noEffects();
  const group = noEffects();
  if (!f) return { main, group };
  if (f.kind === 'leviathan') {
    // The kind flavours the Leviathan: spikes pricks biters and eats nearer its size, shell takes
    // less from bites (sim), cleanser drains slower (sim) and cures nothing (it has no duplicates).
    if (f.main === 'spikes') {
      main.spikes = 0.2;
      main.thorns = 0.5;
    }
    if (f.main === 'shell') main.armour = 0.5;
  }
  if (f.kind === 'blight') group.hunger = 0.1;
  return { main, group };
}

/** The DNA: four leaves, two hyper-mutations, one final hybrid. */
export interface DNATree {
  leaves: MutationKind[];
  complexes: (Mutation | null)[];
  final: FinalHybrid | null;
}

export function emptyTree(): DNATree {
  return { leaves: [], complexes: [null, null], final: null };
}

/** A pair (0: leaves 1+2, 1: leaves 3+4) is full and waits to bond at the next reorganize. */
export function pairReady(t: DNATree, i: number): boolean {
  return !t.complexes[i] && t.leaves.length >= 2 * i + 2;
}

/** Both hyper-mutations are there and wait to bond into the final hybrid. */
export function finalReady(t: DNATree): boolean {
  return !t.final && !!t.complexes[0] && !!t.complexes[1];
}

/**
 * One reorganize: first what was waiting bonds (hyper-mutations, or the final hybrid), then the new
 * leaf is written if it is allowed and there is room. Returns what happened, and changes `t`.
 */
export function treeStep(t: DNATree, leaf: MutationKind | null): { leaf: MutationKind | null; complexes: Mutation[]; final: FinalHybrid | null } {
  const out = { leaf: null as MutationKind | null, complexes: [] as Mutation[], final: null as FinalHybrid | null };
  if (finalReady(t)) {
    t.final = finalHybridOf(t.leaves);
    out.final = t.final;
  }
  for (let i = 0; i < 2; i++) {
    if (!pairReady(t, i)) continue;
    const m = complexOf(t.leaves[2 * i] as MutationKind, t.leaves[2 * i + 1] as MutationKind);
    t.complexes[i] = m;
    out.complexes.push(m);
  }
  if (leaf && applyLeaf(t, leaf)) {
    out.leaf = leaf;
  }
  return out;
}

/** One thing the main cell may birth and the share of its births that carry it (0..1). */
export interface BirthShare {
  mutation: Mutation;
  share: number;
}

/**
 * What the main cell births (owner, ORIGIN roadmap 0.19): each written leaf is `leafShare` of new
 * duplicates; a bonded hyper-mutation is `hyperShare` and its two leaves are no longer birthed; the
 * rest (empty slots) are plain duplicates. Pandemic births only plague.
 */
export function birthShares(t: DNATree, leafShare = 0.25, hyperShare = 0.5): BirthShare[] {
  if (t.final?.kind === 'pandemic') return [{ mutation: mutationOfKind('plague'), share: 1 }]; // owner: Pandemic births only plague
  const out: BirthShare[] = [];
  for (let i = 0; i < 2; i++) {
    const c = t.complexes[i];
    if (c) out.push({ mutation: c, share: hyperShare });
    else for (const k of t.leaves.slice(2 * i, 2 * i + 2)) out.push({ mutation: mutationOfKind(k), share: leafShare });
  }
  return out;
}

/** What can be birthed at all: the top of each branch (a hyper-mutation, or its leaves until it bonds). */
export function birthPool(t: DNATree): Mutation[] {
  return birthShares(t).map((b) => b.mutation);
}

/** One birth by a weighted roll (proposal: organic, not rotating). `r` in [0, 1); null = a plain duplicate. */
export function rollBirth(shares: readonly BirthShare[], r: number): Mutation | null {
  let acc = 0;
  for (const b of shares) {
    acc += b.share;
    if (r < acc) return b.mutation;
  }
  return null;
}

/** Every duplicate's passive from the leaves. */
export function passiveEffects(leaves: readonly MutationKind[]): Effects {
  const e = noEffects();
  for (const k of leaves) for (const [stat, v] of Object.entries(PASSIVES[k] ?? {}) as [MutationStat, number][]) e[stat] += v;
  return e;
}

/** What each active kind does, in one line (the lineage and the table, entry 118). */
export const KIND_INFO: Partial<Record<MutationKind, { role: string; text: string }>> = {
  spikes: { role: 'main · attack', text: 'eats enemies nearer its size; bites on it can fail; swims faster' },
  shell: { role: 'main · defence', text: 'survives a hit now and then; hard for hunters to see' },
  cleanser: { role: 'main · support', text: 'immune to toxins; cures toxic duplicates near it' },
  plague: { role: 'special', text: 'it can take hold at any point: every leaf becomes plague and every hyper-mutation Outbreak, in your DNA and your group; divides extra duplicates, but they are hungrier and the toxin kills in time' },
  glow: { role: 'support', text: 'lures prey and pulls food in' },
  tendrils: { role: 'support · defence', text: 'holds the group together; linked duplicates ignore traps' },
  spores: { role: 'support · defence', text: 'leaves a spore when it dies that hatches a new duplicate' },
  leech: { role: 'support · attack', text: 'its kills feed the whole group' },
  antibody: { role: 'support · defence', text: 'pushes toxic enemies away from it' },
  parasite: { role: 'support · toxic', text: 'small, feeds off the group' },
  frenzy: { role: 'support · toxic', text: 'fast, attacks everything, wanders off' },
};
