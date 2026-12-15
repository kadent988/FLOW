/**
 * What a finished run earns for the plant room (owner 2026-12-14): one random pot or seed, and the song the boss
 * was beaten to. Cooler things are rarer. Pure (the storage is passed in). The tiers and their odds are
 * proposals: change them here.
 */
import type { Plant } from './TreeBranches.js';
import { addRun, giveSapling, giveSong, loadText, newRecord, ownsSapling, saveText, type TreeRecord } from './TreeRecord.js';
import { potId, SAPLING_KINDS, unlockPots, type RoomSong } from './PlantChoices.js';

export type Tier = 'Common' | 'Uncommon' | 'Rare' | 'Very rare' | 'Legendary';

/** The share of rewards from each tier; a tier with nothing left to win passes its share on to the others. */
export const TIER_ODDS: Record<Tier, number> = { Common: 55, Uncommon: 27, Rare: 13, 'Very rare': 4, Legendary: 1 };

const tiered = (tier: Tier, ...names: string[]): [string, Tier][] => names.map((n) => [n, tier]);
/** Pots above Common, by name (a pot's own `rarity` wins over this list). */
const POT_TIERS = new Map<string, Tier>([
  ...tiered('Uncommon', 'Brass', 'Copper', 'Verdigris', 'Hammered bronze', 'Jade flutes', 'Tenmoku', 'Ink drip', 'Mosaic', 'Wave mosaic', 'Diamond mosaic',
    'White marble', 'Black marble', 'Sgraffito', 'Terrazzo', 'Rose hourglass', 'Stacked rings', 'Wonky ruffle', 'Crater', 'Old tin', 'Concrete column'),
  ...tiered('Rare', 'Kintsugi', 'Tin robot', 'Carved lilac', 'Rainbow mosaic', 'Smiley rocker', 'Takeout box', 'Split slats', 'Brass on a stand',
    'Mossy hollow', 'Glass bubble', 'Stone cat', 'Garden wellie'),
]);
const SEED_TIERS: Partial<Record<Plant, Tier>> = {
  succulent: 'Uncommon', lily: 'Uncommon', aglaonema: 'Uncommon', ficus: 'Uncommon', japanlily: 'Uncommon', mandrake: 'Rare', snapjaw: 'Rare',
};

export interface PotInfo { family: string; name: string; rarity?: Tier }

export const potTier = (p: { name: string; rarity?: Tier }): Tier => p.rarity ?? POT_TIERS.get(p.name) ?? 'Common';

export interface Reward { kind: 'pot' | 'seed'; name: string; tier: Tier }

/** One thing the player does not have yet, added to the record; null when they have everything. */
export function rollReward(r: TreeRecord, pots: readonly PotInfo[], rng: () => number): { reward: Reward; record: TreeRecord } | null {
  const pool: { reward: Reward; take: () => TreeRecord }[] = [];
  for (const p of pots) {
    const id = potId(p.family, p.name);
    if (!r.pots.includes(id)) pool.push({ reward: { kind: 'pot', name: p.name, tier: potTier(p) }, take: () => ({ ...r, pots: unlockPots(r.pots, id) }) });
  }
  for (const k of SAPLING_KINDS) {
    if (!ownsSapling(r, k.key)) pool.push({ reward: { kind: 'seed', name: k.name, tier: SEED_TIERS[k.plant] ?? 'Common' }, take: () => giveSapling(r, k.key, 1 + Math.floor(rng() * 1e6)) });
  }
  const tiers = (Object.keys(TIER_ODDS) as Tier[]).filter((t) => pool.some((x) => x.reward.tier === t));
  if (tiers.length === 0) return null;
  let left = rng() * tiers.reduce((sum, t) => sum + TIER_ODDS[t], 0);
  const tier = tiers.find((t) => (left -= TIER_ODDS[t]) < 0) ?? tiers[tiers.length - 1]!;
  const of = pool.filter((x) => x.reward.tier === tier);
  const won = of[Math.floor(rng() * of.length)]!;
  return { reward: won.reward, record: won.take() };
}

export interface RunPrize {
  won: boolean;
  /** Null when the player already has every pot and seed. */
  reward: Reward | null;
  /** The song newly unlocked by beating the boss to it. */
  song: RoomSong | null;
}

/** Claim a run's rewards into the plant room saved under `key`; the run also grows the plant on display. */
export function claimRunReward(
  store: { getItem(key: string): string | null; setItem(key: string, value: string): void },
  key: string,
  pots: readonly PotInfo[],
  run: { won: boolean; song: RoomSong },
  rng: () => number = Math.random,
): RunPrize {
  let r = loadText(store.getItem(key)) ?? newRecord(1 + Math.floor(rng() * 1e6));
  // Grown before the roll, so a seed won now starts at 0%. Finds are not counted: they do not change growth.
  r = addRun(r, { finished: run.won, boss: run.won, finds: 0 });
  const song = run.won && !r.songs.includes(run.song) ? run.song : null;
  if (run.won) r = giveSong(r, run.song);
  const got = rollReward(r, pots, rng);
  store.setItem(key, saveText(got?.record ?? r));
  return { won: run.won, reward: got?.reward ?? null, song };
}
