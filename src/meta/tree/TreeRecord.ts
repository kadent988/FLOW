/**
 * What the plant room remembers, how it is saved and restored, and the plant built from it. Pure. Only the
 * record is saved; the plant is always rebuilt from it, so a restored plant is exactly the one that was saved.
 *
 * Owner 2026-12-09: the player owns saplings (each fixes the plant's type, colouring and seed) and each grows on
 * its own from 0%. The one on display is the one that runs grow; the player can switch at any time. Pots are
 * unlocked separately and can be changed at any time.
 */
import { buildArchitecture, limbsAt, PLANTS, type Limb, type LimbView, type Plant, type TreeSettings } from './TreeBranches.js';
import { maturity, pointsFor, pointsForProgress, type RunOutcome } from './TreeGrowth.js';
import { houseplantAt, type LeafView, type Rim } from './Houseplants.js';
import { cleanRosette, ROSETTE_DEFAULTS, rosetteAt, type RosetteLeaf, type RosetteSettings } from './Rosette.js';
import { fernAt, flowerAt, type SmallPlantView } from './SmallPlants.js';
import { speciesFor, speciesOf } from './Species.js';
import { BACKDROPS, cleanPots, cleanSongs, kindOf, ROOM_SONGS, STARTER_POTS, STARTER_SAPLING, STARTER_SONGS, type Backdrop, type RoomSong , SOILS, type Soil } from './PlantChoices.js';

/** One owned sapling: its kind (PlantChoices), its plant (type, seed, shape), colouring, form, and growth. */
export interface Sapling {
  kind: string;
  settings: TreeSettings;
  colouring: number;
  rosette: RosetteSettings;
  points: number;
}

export interface TreeRecord {
  saplings: Sapling[];
  /** The sapling on display (an index into `saplings`). */
  current: number;
  runs: number;
  bosses: number;
  finds: number;
  /** The pot on display (an index into the demo's list), the pots owned (PlantChoices ids), the room. */
  pot: number;
  pots: string[];
  backdrop: Backdrop;
  /** What the pot is topped with. */
  soil: Soil;
  /** The song playing in the room (null: silence), and the songs owned. */
  song: RoomSong | null;
  songs: RoomSong[];
}

/** 4: the trees are gone and the species are named ones (older saves are moved over on load). */
export const SAVE_VERSION = 4;

/** Where the player's plant room is saved, and the lab's (kept apart, so testing never changes the player's). */
export const ROOM_KEY = 'flow.tree3d.v1';
export const LAB_ROOM_KEY = 'flow.tree3d.lab';

/** A new plant of a kind, at 0% growth, in its species' proportions. */
export function newSapling(kind: string, seed: number): Sapling {
  const k = kindOf(kind) ?? kindOf(STARTER_SAPLING)!;
  const sp = speciesOf(k.key);
  return {
    kind: k.key,
    settings: { seed, plant: k.plant },
    colouring: k.colouring,
    rosette: { ...ROSETTE_DEFAULTS, ...sp.rosette },
    points: 0,
  };
}

/** A new player's room: a fully grown money tree (owner 2026-12-14), the only plant owned. */
export function newRecord(seed: number): TreeRecord {
  return { saplings: [{ ...newSapling(STARTER_SAPLING, seed), points: pointsForProgress(1) }], current: 0, runs: 0, bosses: 0, finds: 0, pot: 0, pots: [...STARTER_POTS], backdrop: 'studio', soil: 'earth', song: STARTER_SONGS[0]!, songs: [...STARTER_SONGS] };
}

export function currentSapling(r: TreeRecord): Sapling {
  return r.saplings[r.current] ?? r.saplings[0]!;
}

/** The record with the sapling on display changed. */
export function withSapling(r: TreeRecord, change: Partial<Sapling>): TreeRecord {
  return { ...r, saplings: r.saplings.map((s, i) => (i === r.current ? { ...s, ...change } : s)) };
}

/** Put another owned sapling on display (its growth is its own). */
export function chooseSapling(r: TreeRecord, i: number): TreeRecord {
  return i >= 0 && i < r.saplings.length ? { ...r, current: i } : r;
}

export const ownsSapling = (r: TreeRecord, kind: string): boolean => r.saplings.some((s) => s.kind === kind);

/** Unlock a sapling: the player owns a new one at 0% (nothing changes if they already have that kind). */
export function giveSapling(r: TreeRecord, kind: string, seed: number): TreeRecord {
  if (ownsSapling(r, kind) || !kindOf(kind)) return r;
  return { ...r, saplings: [...r.saplings, newSapling(kind, seed)] };
}

/** The record after one more run: the sapling on display grows. */
export function addRun(r: TreeRecord, o: RunOutcome): TreeRecord {
  const grown = withSapling(r, { points: currentSapling(r).points + pointsFor(o) });
  return { ...grown, runs: r.runs + 1, bosses: r.bosses + (o.boss ? 1 : 0), finds: r.finds + o.finds };
}

export function progressOf(r: TreeRecord): number {
  return maturity(currentSapling(r).points);
}

/** The sapling on display set to a progress directly (the lab's slider): the points that give it. */
export function withProgress(r: TreeRecord, progress: number): TreeRecord {
  return withSapling(r, { points: pointsForProgress(progress) });
}

export function saveText(r: TreeRecord): string {
  return JSON.stringify({ v: SAVE_VERSION, ...r });
}

const num = (v: unknown, lo: number, hi: number, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

/** Where an older save's flower colouring went (cosmos, anemone, poppy, violet, buttercup). */
const OLD_FLOWERS = [0, 1, 3, 10, 8];

/** A saved plant read back; `v` is the save's version. A plant that is gone (a tree) becomes a money tree. */
function cleanSapling(raw: unknown, v: number): Sapling | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const s = (typeof o.settings === 'object' && o.settings !== null ? o.settings : {}) as Record<string, unknown>;
  if (typeof s.seed !== 'number' || !Number.isFinite(s.seed)) return null;
  const plant = PLANTS.includes(s.plant as Plant) ? (s.plant as Plant) : 'money';
  let colouring = Math.floor(num(o.colouring, 0, 99, 0));
  if (v < 4 && plant === 'flower') colouring = OLD_FLOWERS[colouring] ?? 0;
  // The old succulents (Lola .. Sunset) are the new list from the third colouring on.
  if (v < 4 && plant === 'succulent') colouring += 2;
  const kind = kindOf(`${plant}-${colouring}`) ? `${plant}-${colouring}` : `${plant}-0`;
  const fresh = newSapling(kind, Math.floor(s.seed));
  return { ...fresh, rosette: v < 4 ? fresh.rosette : cleanRosette(o.rosette), points: num(o.points, 0, 1e7, 0) };
}

/** A saved record read back; anything missing or out of range falls back to safe values. Null if unusable. */
export function loadText(text: string | null): TreeRecord | null {
  if (!text) return null;
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const v = typeof o.v === 'number' ? o.v : 0;
  let saplings: Sapling[];
  if (Array.isArray(o.saplings)) saplings = o.saplings.map((s) => cleanSapling(s, v)).filter((s): s is Sapling => s !== null);
  else {
    // An older save (one plant): it becomes the player's one plant, keeping its growth and colouring.
    const plant = (o.settings as Record<string, unknown> | undefined)?.plant;
    const cols = (o.colourings ?? {}) as Record<string, unknown>;
    const colouring = typeof plant === 'string' && typeof cols[plant] === 'number' ? cols[plant] : plant === 'succulent' ? o.succulentPalette : o.palette;
    const one = cleanSapling({ ...o, colouring }, v);
    saplings = one ? [one] : [];
  }
  if (saplings.length === 0) return null;
  // Several old plants can land on one kind: keep the most grown, and keep the one that was on display shown.
  const shown = saplings[Math.floor(num(o.current, 0, saplings.length - 1, 0))]!.kind;
  const byKind = new Map<string, Sapling>();
  for (const s of saplings) if (s.points >= (byKind.get(s.kind)?.points ?? -1)) byKind.set(s.kind, s);
  saplings = [...byKind.values()];
  return {
    saplings,
    current: saplings.findIndex((s) => s.kind === shown),
    runs: Math.floor(num(o.runs, 0, 1e6, 0)),
    bosses: Math.floor(num(o.bosses, 0, 1e6, 0)),
    finds: Math.floor(num(o.finds, 0, 1e6, 0)),
    pot: Math.floor(num(o.pot, 0, 99, 0)),
    pots: cleanPots(o.pots),
    backdrop: BACKDROPS.includes(o.backdrop as Backdrop) ? (o.backdrop as Backdrop) : 'studio',
    soil: SOILS.includes(o.soil as Soil) ? (o.soil as Soil) : 'earth',
    ...songsOf(o),
  };
}

export interface TreeView {
  limbs: LimbView[];
  /** Thin painted leaves (the houseplants'). */
  leaves: LeafView[];
  /** The echeveria's rosette (empty for other plants). */
  rosette: RosetteLeaf[];
  /** Fleshy leaves, petals and stems. */
  small: SmallPlantView;
}

/** The plant on display at a progress (the architecture can be passed in when already built). */
export function treeAt(r: TreeRecord, progress = progressOf(r), arch?: readonly Limb[], rim?: Rim): TreeView {
  const s = currentSapling(r);
  const p = s.settings.plant;
  const sp = speciesFor(s);
  const rosette = p === 'succulent' ? rosetteAt(s.rosette, s.settings.seed, progress) : [];
  const house = houseplantAt(p, s.settings.seed, progress, rim);
  const small = p === 'fern' ? fernAt(s.rosette, s.settings.seed, progress, sp) : p === 'flower' ? flowerAt(s.rosette, s.settings.seed, progress, sp) : house.small;
  return { limbs: limbsAt(arch ?? buildArchitecture(s.settings), progress), leaves: house.blades, rosette, small };
}

/** A save's music: owned songs cleaned; the song playing must be owned (an old save starts on the first). */
function songsOf(o: Record<string, unknown>): { song: RoomSong | null; songs: RoomSong[] } {
  const songs = cleanSongs(o.songs);
  if (o.song === null) return { song: null, songs };
  const song = songs.includes(o.song as RoomSong) ? (o.song as RoomSong) : songs[0]!;
  return { song, songs };
}

/** The record with a song unlocked (once). */
export function giveSong(r: TreeRecord, song: RoomSong): TreeRecord {
  return r.songs.includes(song) || !ROOM_SONGS.includes(song) ? r : { ...r, songs: [...r.songs, song] };
}
