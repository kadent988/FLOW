/**
 * What the player can own for their plant room (owner 2026-12-09): saplings and pots are the unlockables. A
 * plant fixes its species, colouring and seed; the player starts with a money tree and the classic
 * terracotta pot. Pure. A finished run earns them (Rewards.ts, owner
 * 2026-12-14); the lab can unlock everything.
 * The room's style is a free choice, not an unlock (Proposal).
 */
import type { Plant } from './TreeBranches.js';

export type Soil = 'earth' | 'stones';
export const SOILS: readonly Soil[] = ['earth', 'stones'];
export const SOIL_NAMES: Record<Soil, string> = { earth: 'Potting soil', stones: 'Little stones' };

export type Backdrop = 'studio' | 'cyanotype';
export const BACKDROPS: readonly Backdrop[] = ['studio', 'cyanotype'];

/** One kind of plant: a species in one colouring (index into the plant's own list in the 3D look). */
export interface SaplingKind {
  key: string;
  name: string;
  plant: Plant;
  colouring: number;
}

/** Each plant's colourings, by name, in the order of the look's palette lists. */
export const COLOURING_NAMES: Record<Plant, readonly string[]> = {
  succulent: ['Echeveria serrana', 'Moonstones', 'Lola', 'Elegans', 'Perle', 'Green rose', 'Ruby', 'Sunset'],
  aloe: ['Aloe vera'],
  sedum: ['Sedum morganianum'],
  snake: ['Snake plant'],
  zebra: ['Zebra plant'],
  money: ['Money tree'],
  lily: ['Peace lily'],
  aglaonema: ['Aglaonema'],
  ficus: ['Ginseng ficus bonsai'],
  japanlily: ['Japanese peace lily'],
  sprout: ['Sprout'],
  mandrake: ['Mandrake'],
  snapjaw: ['Snapjaw'],
  fern: ['Maidenhair fern', 'Boston fern', 'Silver fern', 'Autumn fern'],
  flower: ['Pink cosmos', 'White cosmos', 'Crimson cosmos', 'Red zinnia', 'Orange zinnia', 'Pink zinnia', 'Yellow zinnia', 'Red tulip', 'Yellow tulip', 'Pink tulip', 'Purple tulip', 'White tulip'],
};

export const SAPLING_KINDS: readonly SaplingKind[] = (Object.keys(COLOURING_NAMES) as Plant[]).flatMap((plant) =>
  COLOURING_NAMES[plant].map((name, colouring): SaplingKind => ({ key: `${plant}-${colouring}`, name, plant, colouring })));

export const kindOf = (key: string): SaplingKind | undefined => SAPLING_KINDS.find((k) => k.key === key);

/** The money tree every player starts with (a proposal, in the willow's place). */
export const STARTER_SAPLING = 'money-0';

export const potId = (family: string, name: string): string => `pot:${family}/${name}`;
/** The starting pot: the basic terracotta flowerpot. */
export const STARTER_POT = potId('Terracotta', 'Classic');
/** Every pot owned from the start (owner 2026-12-14): the classic flowerpot and Kaden's Pot. */
export const STARTER_POTS: readonly string[] = [STARTER_POT, potId('Woven', "Kaden's Pot")];

/** The pot list with these added (once each, in order). */
export function unlockPots(pots: readonly string[], ...ids: string[]): string[] {
  const out = [...pots];
  for (const id of ids) if (!out.includes(id)) out.push(id);
  return out;
}

/** A saved pot list cleaned: only well-formed ids, no repeats, and always the starters. */
export function cleanPots(raw: unknown): string[] {
  const ok = /^pot:[A-Za-z ']{1,24}\/[A-Za-z ']{1,24}$/;
  const list = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && ok.test(x)) : [];
  return unlockPots(STARTER_POTS, ...list);
}

// --- Music (owner 2026-12-10) -------------------------------------------------------------------------------

/** The songs the plant room can play (PocketSongs names), the starting three first. */
export const ROOM_SONGS = ['bulwark', 'umbra', 'mire', 'bloom', 'rampart', 'glowtide', 'summit', 'hush', 'lantern'] as const;
export type RoomSong = (typeof ROOM_SONGS)[number];
/** Owned from the start: Stronghold, Umbra and Sludgeworks. The rest unlock by beating a boss to them. */
export const STARTER_SONGS: readonly RoomSong[] = ['bulwark', 'umbra', 'mire'];

/** A saved song list cleaned: known songs, no repeats, always the starting three. */
export function cleanSongs(raw: unknown): RoomSong[] {
  const out: RoomSong[] = [...STARTER_SONGS];
  if (Array.isArray(raw)) for (const s of raw) if ((ROOM_SONGS as readonly unknown[]).includes(s) && !out.includes(s as RoomSong)) out.push(s as RoomSong);
  return out;
}
