/**
 * What the player can own for their plant room (owner 2026-12-09): saplings and pots are the unlockables. A
 * sapling fixes the plant's type, colouring and seed; the player starts with a willow tree and the classic
 * terracotta pot. Pure. How things get unlocked is not decided yet (Open); for now only the lab unlocks them.
 * The room's style is a free choice, not an unlock (Proposal).
 */
import type { Plant } from './TreeBranches.js';
import type { SucculentForm } from './Rosette.js';

export type Backdrop = 'studio' | 'cyanotype';
export const BACKDROPS: readonly Backdrop[] = ['studio', 'cyanotype'];

/** One kind of sapling: a plant in one colouring (index into the plant's own list in the 3D look). */
export interface SaplingKind {
  key: string;
  name: string;
  plant: Plant;
  colouring: number;
  /** A succulent's form. */
  form?: SucculentForm;
}

/** Each plant's colourings, by name, in the order of the look's palette lists (TreeLook3D, SucculentLook3D). */
export const COLOURING_NAMES: Record<Plant, readonly string[]> = {
  tree: ['Willow', 'Spring', 'Summer', 'Jade', 'Autumn', 'Blossom'],
  succulent: ['Lola', 'Elegans', 'Perle', 'Green rose', 'Ruby', 'Sunset'],
  fern: ['Maidenhair', 'Boston', 'Silver', 'Autumn'],
  flower: ['Cosmos', 'Anemone', 'Poppy', 'Violet', 'Buttercup'],
  fiddle: ['Fiddle fig'],
  rubber: ['Rubber plant'],
  cane: ['Dumb cane'],
  umbrella: ['Umbrella plant'],
  corn: ['Corn plant'],
};

/** Succulent forms per colouring (proposal: a mix, so the three forms all appear). */
const SUCCULENT_FORM: readonly SucculentForm[] = ['rosette', 'rosette', 'star', 'rosette', 'tower', 'star'];

const ORDER: readonly Plant[] = ['tree', 'succulent', 'fern', 'flower', 'fiddle', 'rubber', 'cane', 'umbrella', 'corn'];

export const SAPLING_KINDS: readonly SaplingKind[] = ORDER.flatMap((plant) => COLOURING_NAMES[plant].map((c, colouring): SaplingKind => {
  const name = plant === 'tree' ? `${c} tree` : plant === 'fern' ? `${c} fern` : c;
  return plant === 'succulent' ? { key: `${plant}-${colouring}`, name, plant, colouring, form: SUCCULENT_FORM[colouring]! } : { key: `${plant}-${colouring}`, name, plant, colouring };
}));

export const kindOf = (key: string): SaplingKind | undefined => SAPLING_KINDS.find((k) => k.key === key);

/** The willow tree every player starts with. */
export const STARTER_SAPLING = 'tree-0';

export const potId = (family: string, name: string): string => `pot:${family}/${name}`;
/** The starting pot: the basic terracotta flowerpot. */
export const STARTER_POT = potId('Terracotta', 'Classic');

/** The pot list with these added (once each, in order). */
export function unlockPots(pots: readonly string[], ...ids: string[]): string[] {
  const out = [...pots];
  for (const id of ids) if (!out.includes(id)) out.push(id);
  return out;
}

/** A saved pot list cleaned: only well-formed ids, no repeats, and always the starter. */
export function cleanPots(raw: unknown): string[] {
  const ok = /^pot:[A-Za-z ]{1,24}\/[A-Za-z ]{1,24}$/;
  const list = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string' && ok.test(x)) : [];
  return unlockPots([STARTER_POT], ...list);
}

// --- Music (owner 2026-12-10) -------------------------------------------------------------------------------

/** The songs the plant room can play (PocketSongs names), the starting three first. */
export const ROOM_SONGS = ['bulwark', 'umbra', 'mire', 'bloom', 'rampart', 'glowtide', 'summit', 'hush', 'lantern'] as const;
export type RoomSong = (typeof ROOM_SONGS)[number];
/** Owned from the start: Stronghold, Umbra and Sludgeworks. The rest unlock later (how is Open). */
export const STARTER_SONGS: readonly RoomSong[] = ['bulwark', 'umbra', 'mire'];

/** A saved song list cleaned: known songs, no repeats, always the starting three. */
export function cleanSongs(raw: unknown): RoomSong[] {
  const out: RoomSong[] = [...STARTER_SONGS];
  if (Array.isArray(raw)) for (const s of raw) if ((ROOM_SONGS as readonly unknown[]).includes(s) && !out.includes(s as RoomSong)) out.push(s as RoomSong);
  return out;
}
