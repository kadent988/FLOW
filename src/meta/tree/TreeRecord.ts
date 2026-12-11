/**
 * What the plant room remembers, how it is saved and restored, and the plant built from it. Pure. Only the
 * record is saved; the plant is always rebuilt from it, so a restored plant is exactly the one that was saved.
 *
 * Owner 2026-12-09: the player owns saplings (each fixes the plant's type, colouring and seed) and each grows on
 * its own from 0%. The one on display is the one that runs grow; the player can switch at any time. Pots are
 * unlocked separately and can be changed at any time.
 */
import { buildArchitecture, limbsAt, PLANTS, SHAPES, type Limb, type LimbView, type Plant, type Shape, type TreeSettings } from './TreeBranches.js';
import { maturity, pointsFor, pointsForProgress, type RunOutcome } from './TreeGrowth.js';
import { leavesAt, type LeafView } from './TreeLeaves.js';
import { cleanRosette, ROSETTE_DEFAULTS, rosetteAt, type RosetteLeaf, type RosetteSettings } from './Rosette.js';
import { fernAt, flowerAt, type SmallPlantView } from './SmallPlants.js';
import { speciesFor, speciesOf } from './Species.js';
import { BACKDROPS, cleanPots, cleanSongs, kindOf, ROOM_SONGS, STARTER_POT, STARTER_SAPLING, STARTER_SONGS, type Backdrop, type RoomSong } from './PlantChoices.js';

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
  /** The song playing in the room (null: silence), and the songs owned. */
  song: RoomSong | null;
  songs: RoomSong[];
}

/** 3: saplings take their species' shape and rosette (older saves are moved over on load). */
export const SAVE_VERSION = 3;

/** A new sapling of a kind, at 0% growth, in its species' shape and proportions. */
export function newSapling(kind: string, seed: number): Sapling {
  const k = kindOf(kind) ?? kindOf(STARTER_SAPLING)!;
  const sp = speciesOf(k.key);
  return {
    kind: k.key,
    settings: { seed, plant: k.plant, density: 1, shape: sp.branch?.shape ?? 'round', leafDensity: 1 },
    colouring: k.colouring,
    rosette: { ...ROSETTE_DEFAULTS, ...sp.rosette, form: sp.form ?? k.form ?? ROSETTE_DEFAULTS.form },
    points: 0,
  };
}

export function newRecord(seed: number): TreeRecord {
  return { saplings: [newSapling(STARTER_SAPLING, seed)], current: 0, runs: 0, bosses: 0, finds: 0, pot: 0, pots: [STARTER_POT], backdrop: 'studio', song: STARTER_SONGS[0]!, songs: [...STARTER_SONGS] };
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

/** A sapling from before species (save version < 3): its shape and rosette become its species' own. */
function toSpecies(s: Sapling): Sapling {
  const fresh = newSapling(s.kind, s.settings.seed);
  return { ...s, settings: { ...s.settings, shape: fresh.settings.shape }, rosette: fresh.rosette };
}

function cleanSapling(raw: unknown): Sapling | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const o = raw as Record<string, unknown>;
  const s = (typeof o.settings === 'object' && o.settings !== null ? o.settings : {}) as Record<string, unknown>;
  if (typeof s.seed !== 'number' || !Number.isFinite(s.seed)) return null;
  const plant = PLANTS.includes(s.plant as Plant) ? (s.plant as Plant) : 'tree';
  const colouring = Math.floor(num(o.colouring, 0, 99, 0));
  return {
    kind: typeof o.kind === 'string' && kindOf(o.kind) ? o.kind : kindOf(`${plant}-${colouring}`) ? `${plant}-${colouring}` : STARTER_SAPLING,
    settings: {
      seed: Math.floor(s.seed),
      plant,
      density: num(s.density, 0.4, 2, 1),
      shape: SHAPES.includes(s.shape as Shape) ? (s.shape as Shape) : 'round',
      leafDensity: num(s.leafDensity, 0.3, 2, 1),
    },
    colouring,
    rosette: cleanRosette(o.rosette),
    points: num(o.points, 0, 1e7, 0),
  };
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
  let saplings: Sapling[];
  if (Array.isArray(o.saplings)) saplings = o.saplings.map(cleanSapling).filter((s): s is Sapling => s !== null);
  else {
    // An older save (one plant): it becomes the player's one sapling, keeping its growth and colouring.
    const plant = (o.settings as Record<string, unknown> | undefined)?.plant;
    const cols = (o.colourings ?? {}) as Record<string, unknown>;
    const colouring = typeof plant === 'string' && typeof cols[plant] === 'number' ? cols[plant] : plant === 'succulent' ? o.succulentPalette : o.palette;
    const one = cleanSapling({ ...o, colouring });
    saplings = one ? [one] : [];
  }
  if (saplings.length === 0) return null;
  if (typeof o.v !== 'number' || o.v < 3) saplings = saplings.map(toSpecies);
  return {
    saplings,
    current: Math.floor(num(o.current, 0, saplings.length - 1, 0)),
    runs: Math.floor(num(o.runs, 0, 1e6, 0)),
    bosses: Math.floor(num(o.bosses, 0, 1e6, 0)),
    finds: Math.floor(num(o.finds, 0, 1e6, 0)),
    pot: Math.floor(num(o.pot, 0, 99, 0)),
    pots: cleanPots(o.pots),
    backdrop: BACKDROPS.includes(o.backdrop as Backdrop) ? (o.backdrop as Backdrop) : 'studio',
    ...songsOf(o),
  };
}

export interface TreeView {
  limbs: LimbView[];
  leaves: LeafView[];
  /** A succulent's rosette (empty for other plants). */
  rosette: RosetteLeaf[];
  /** A fern's or flowering plant's leaves, petals and stems (empty for other plants). */
  small: SmallPlantView;
}

/** The sapling on display at a progress (the architecture can be passed in when already built). */
export function treeAt(r: TreeRecord, progress = progressOf(r), arch?: readonly Limb[]): TreeView {
  const s = currentSapling(r);
  const p = s.settings.plant;
  const sp = speciesFor(s);
  const rosette = p === 'succulent' ? rosetteAt(s.rosette, s.settings.seed, progress) : [];
  const small = p === 'fern' ? fernAt(s.rosette, s.settings.seed, progress, sp) : p === 'flower' ? flowerAt(s.rosette, s.settings.seed, progress, sp) : { leaves: [], petals: [], eyes: [], stems: [] };
  const limbs = arch ?? buildArchitecture(s.settings, sp);
  return { limbs: limbsAt(limbs, progress), leaves: leavesAt(limbs, s.settings, progress, r.finds, sp), rosette, small };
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
