/**
 * ORIGIN's three boss songs (owner, 2026-12-04, log entries 100–101): drum-machine music in the style of
 * the pocket operator "tonic" (clean, punchy, slightly tonal synthesized drums) with synth chords and
 * melodies, one song per boss, chosen when the run starts. Pure data and rules (no audio), so they can be
 * tested; PocketMusic.ts plays them. Every pattern, tempo and sound is a proposal.
 *
 *   the Mire (toxic)       a swamp: wobbling bass, drips and bubbles, a sickly sliding melody, E phrygian (redone 2026-12-09)
 *   the Bulwark (brute)    slow, half-time, warm melody, deep round bass, E minor (owner's pick, entry 102)
 *   the Umbra (stealth)    slightly ominous: sparse, swung, rimshots, bell melody, D phrygian
 *
 * Owner round 2 (entry 101): calmer start, melodies on synthesizers, no loud scratchy layers.
 * Like the old music, the song grows with the group (layers from MusicLayers.ts):
 *   0 soft kick and pad · 1 bass · 2 melody and hats · 3 snare, clap or rim and tonal percussion
 *   4 plucked arpeggio · 5 extras and fills
 */

export type BossSong = 'mire' | 'bulwark' | 'umbra' | 'bloom' | 'rampart' | 'hush' | 'glowtide' | 'summit' | 'lantern';
/** The boss songs, and ALONE's own (entry 124). (The holo remixes were removed, owner 2026-12-09.) */
export type SongName = BossSong | 'alone';
/** ORIGIN's boss songs (the lab's song picker lists these). */
export const SONGS: readonly BossSong[] = ['mire', 'bloom', 'rampart', 'bulwark', 'glowtide', 'summit', 'umbra', 'hush', 'lantern'];

/** Each boss's songs (music update, owner 2026-12-09: two each, then a third, catchy and adventurous). */
export const BOSS_SONGS: Record<'toxic' | 'shielded' | 'shadow', readonly BossSong[]> = {
  toxic: ['mire', 'bloom', 'rampart'], // owner 2026-12-09: the Rampart moves to the Mire, Glowtide to the Bulwark
  shielded: ['bulwark', 'glowtide', 'summit'],
  shadow: ['umbra', 'hush', 'lantern'],
};

/** The song for a boss: `variant` (rolled when the run starts) picks which of its songs. */
export function songForBoss(boss: 'toxic' | 'shielded' | 'shadow', variant = 0): BossSong {
  const list = BOSS_SONGS[boss];
  return list[Math.abs(Math.floor(variant)) % list.length]!;
}

// Names (owner 2026-12-09: all nine named; three are holos, named with a bracket, one per boss). Proposals.
export const SONG_TITLES: Record<SongName, string> = {
  mire: 'Sludgeworks', bloom: 'Acid Bloom', rampart: 'Iron Bog (March)',
  bulwark: 'Stronghold', glowtide: 'Glowtide', summit: 'Summit (Heights)',
  umbra: 'Umbra', hush: 'The Hush', lantern: 'Lantern (Wanderer)',
  alone: 'Nowhere',
};
/** The holos: one song per boss whose name carries a bracket. */
export const HOLOS: readonly BossSong[] = ['rampart', 'summit', 'lantern'];

export type Voice = 'kick' | 'snare' | 'clap' | 'rim' | 'hat' | 'openHat' | 'tom' | 'perc' | 'bass' | 'pad' | 'lead' | 'pluck';

/** One hit on one step. `note` is semitones above the song's root; `len` is in steps. */
export interface Hit {
  voice: Voice;
  vel: number;
  note?: number;
  len?: number;
}

/** The layer each voice needs. */
export const VOICE_LAYER: Record<Voice, number> = {
  kick: 0, pad: 0, bass: 1, lead: 2, hat: 2, snare: 3, clap: 3, rim: 3, perc: 3, pluck: 4, openHat: 5, tom: 5,
};

/** Octaves above the song's root each pitched voice plays in. */
export const VOICE_OCTAVE: Partial<Record<Voice, number>> = { bass: 1, tom: 2, pad: 2, perc: 3, lead: 3, pluck: 2 };

export interface Song {
  name: SongName;
  bpm: number;
  /** 0 = straight; 0.5 = every second 16th pushed half a step late. */
  swing: number;
  /** The bass root in hertz. */
  rootHz: number;
  /** How much round sub (a sine an octave under the bass) there is: the weight. */
  subWeight: number;
  /** Machine kit (owner, entry 103): hats become clockwork ticks, the clap a metal slam, the open hat a
   * soft piston hiss, the percussion a clank. */
  metal?: boolean;
  /** Swamp kit (the Mire, music update 2026-12-09): drips for hats, bubbles for percussion, a wet slap for the
   * clap, marsh hiss for the open hat, and a wobbling, gurgling bass. */
  swamp?: boolean;
  /** Crunchy drums (Glowtide, owner 2026-12-09): a little drive on the drum bus and a grit of noise on the kick and clap (0 none .. 1). */
  crunch?: number;
  /** The drums' volume (1 normal; the Hush plays them softer). */
  drumLevel?: number;
  /** How long and deep the kick is (1 normal). */
  kickWeight: number;
  /** How far the bass and pad dip under each kick (0 none .. 1 full): the thump. */
  pump: number;
  bassWave: OscillatorType;
  /** Bass filter cutoff in hertz. */
  bassCutoff: number;
  /** The melody's sound: a soft filtered synth, a bell (FM), a slightly out-of-tune toy piano (ALONE), or a sickly
   * detuned pair that scoops up into each note (the Mire). */
  lead: 'soft' | 'bell' | 'toy' | 'sick' | 'piano' | 'warm';
  /** Frequency ratio of the tonal percussion's modulator (1 woody, 2 hollow, 3.5 metallic). */
  percRatio: number;
  /** Pad filter cutoff in hertz (darker = lower). */
  padCutoff: number;
  /** Echo on the melody and arpeggio: delay in steps and feedback. */
  echoSteps: number;
  echoFeedback: number;
  /** The chord (semitones above the root) of each bar of the phrase. */
  chords: readonly (readonly number[])[];
  /** Returns the hits on `step` (0..15) of `bar` (counting from the start of the song). */
  pattern(bar: number, step: number): Hit[];
}

/** 'x' = hit (full), 'o' = softer hit, '.' = rest; 16 characters. */
function grid(s: string, step: number, voice: Voice, vel = 1): Hit[] {
  const c = s[step];
  return c === 'x' ? [{ voice, vel }] : c === 'o' ? [{ voice, vel: vel * 0.55 }] : [];
}

/** [bar, step, note, length] notes of a phrase `bars` long. */
type Line = readonly (readonly [number, number, number, number])[];
function line(list: Line, bars: number, bar: number, step: number, voice: Voice, vel: number): Hit[] {
  const b = bar % bars;
  const out: Hit[] = [];
  for (const [lb, s, n, len] of list) if (lb === b && s === step) out.push({ voice, vel, note: n, len });
  return out;
}

/** The pad: the whole chord held from the bar where it starts until it changes. */
function pad(song: Song, bar: number, step: number, vel: number): Hit[] {
  if (step !== 0) return [];
  const n = song.chords.length;
  const now = song.chords[bar % n]!;
  if (bar > 0 && song.chords[(bar - 1) % n] === now) return [];
  let bars = 1;
  while (bars < n && song.chords[(bar + bars) % n] === now) bars++;
  return now.map((note) => ({ voice: 'pad' as Voice, vel, note, len: bars * 16 }));
}

/** An arpeggio over the bar's chord, up an octave, on the steps marked in `rhythm`. */
function arp(song: Song, bar: number, step: number, rhythm: string, vel: number, order: readonly number[]): Hit[] {
  const c = rhythm[step];
  if (c !== 'x' && c !== 'o') return [];
  const chord = song.chords[bar % song.chords.length]!;
  let k = 0;
  for (let s = 0; s < step; s++) if (rhythm[s] === 'x' || rhythm[s] === 'o') k++;
  const i = order[k % order.length]!;
  const note = chord[i % chord.length]! + 12 * Math.floor(i / chord.length);
  return [{ voice: 'pluck', vel: c === 'x' ? vel : vel * 0.6, note, len: 2 }];
}

// The Bulwark: this was the Mire of round 2 (owner moved it here, entry 102).
// Chords (E minor): Em, C, G, D, two bars each.
const EM = [0, 7, 10, 15];
const C_ = [-4, 3, 8, 12];
const G_ = [3, 7, 10, 14];
const D_ = [-2, 5, 10, 14];
const BULWARK_MELODY: Line = [
  [0, 0, 7, 6], [0, 8, 10, 4], [0, 12, 12, 4],
  [1, 0, 10, 8], [1, 10, 7, 6],
  [2, 0, 12, 6], [2, 8, 15, 4], [2, 12, 12, 4],
  [3, 0, 10, 14],
  [4, 0, 7, 4], [4, 4, 10, 4], [4, 8, 15, 8],
  [5, 0, 14, 6], [5, 8, 12, 8],
  [6, 0, 14, 6], [6, 8, 12, 4], [6, 12, 10, 4],
  [7, 0, 7, 14],
];

const BULWARK: Song = {
  name: 'bulwark',
  bpm: 84,
  swing: 0.1,
  rootHz: 41.2, // E1
  subWeight: 1,
  kickWeight: 1.3,
  pump: 0.45,
  bassWave: 'triangle',
  bassCutoff: 260,
  lead: 'soft',
  percRatio: 2,
  padCutoff: 900,
  echoSteps: 3,
  echoFeedback: 0.3,
  chords: [EM, EM, C_, C_, G_, G_, D_, D_],
  pattern(bar, step) {
    const root = this.chords[bar % 8]![0]!;
    const last = bar % 8 === 7;
    return [
      ...grid(bar % 2 === 0 ? 'x......x..x.....' : 'x......x..x...o.', step, 'kick', 0.85),
      ...pad(this, bar, step, 0.8),
      ...line([[0, 0, 0, 6], [0, 7, 0, 3], [0, 10, 0, 5], [0, 14, 12, 2]], 1, bar, step, 'bass', 1).map((h) => ({ ...h, note: h.note! + root })),
      ...line(BULWARK_MELODY, 8, bar, step, 'lead', 0.75),
      ...grid('..o...o...o...o.', step, 'hat', 0.6),
      ...grid('........x.......', step, 'clap', 0.8),
      ...grid('......o......x..', step, 'perc', 0.6).map((h) => ({ ...h, note: root + 7 })),
      ...arp(this, bar, step, 'x..o..x...o..o..', 0.55, [0, 1, 2, 3, 2, 1]),
      ...grid(last ? '..........o.o.xx' : '..............o.', step, last ? 'tom' : 'openHat', 0.6).map((h) => (h.voice === 'tom' ? { ...h, note: 12 - step / 2 } : h)),
    ];
  },
};

// The Mire, redone (music update, owner 2026-12-09: "murky and bubbling"). Was industrial kick and bass
// (round 4, entry 103). Now a swamp: E phrygian with a sour flat fifth, a slow wobbling and gurgling bass,
// drips instead of hats, bubbles instead of clanks, a wet slap for the clap, and a sickly, slightly
// detuned melody that scoops up into each note. Everything is a proposal.
const MIRE_EM = [0, 7, 12, 15];
const MIRE_F = [1, 8, 13, 17];
const MIRE_DM = [-2, 5, 10, 13];
const MIRE_BB = [-6, 1, 6, 10];
// Round 2 (owner 2026-12-09): more melody, a little less murky, a little more industrial.
const MIRE_MELODY: Line = [
  [0, 0, 12, 3], [0, 3, 13, 3], [0, 6, 12, 2], [0, 8, 10, 4], [0, 12, 7, 4],
  [1, 0, 10, 3], [1, 3, 12, 3], [1, 6, 13, 6], [1, 12, 15, 4],
  [2, 0, 17, 4], [2, 4, 15, 2], [2, 6, 13, 4], [2, 10, 12, 2], [2, 12, 13, 4],
  [3, 0, 12, 6], [3, 8, 10, 3], [3, 11, 7, 5],
  [4, 0, 15, 3], [4, 3, 17, 3], [4, 6, 18, 4], [4, 10, 17, 2], [4, 12, 15, 4],
  [5, 0, 13, 4], [5, 4, 10, 4], [5, 8, 13, 3], [5, 11, 12, 5],
  [6, 0, 18, 4], [6, 4, 17, 2], [6, 6, 13, 4], [6, 10, 10, 2], [6, 12, 6, 4],
  [7, 0, 8, 4], [7, 4, 13, 4], [7, 8, 12, 8],
];
/** A second voice answering the melody, a sixth lower, on the bars where the melody rests longest. */
const MIRE_ANSWER: Line = [[1, 8, 3, 2], [1, 10, 5, 2], [3, 6, 1, 2], [3, 8, 3, 4], [5, 2, 5, 2], [7, 12, 3, 2], [7, 14, 1, 2]];
const MIRE: Song = {
  name: 'mire',
  bpm: 80,
  swing: 0.12,
  swamp: true,
  rootHz: 41.2, // E1
  subWeight: 1.3,
  kickWeight: 1.3,
  pump: 0.5,
  bassWave: 'sawtooth',
  bassCutoff: 300,
  lead: 'sick',
  percRatio: 3.73,
  padCutoff: 750,
  echoSteps: 3,
  echoFeedback: 0.4,
  chords: [MIRE_EM, MIRE_EM, MIRE_F, MIRE_EM, MIRE_EM, MIRE_DM, MIRE_BB, MIRE_F],
  pattern(bar, step) {
    const chord = this.chords[bar % 8]!;
    const root = chord[0]!;
    const turn = bar % 8 === 7;
    return [
      ...grid(bar % 2 === 0 ? 'x.....x...x.....' : 'x.....x...x..o..', step, 'kick', 0.85),
      ...pad(this, bar, step, 0.5),
      // A slow wobbling bass: long notes that gurgle (the wobble is in the sound), a drop an octave at the end.
      ...line([[0, 0, 0, 6], [0, 6, 0, 4], [0, 10, 0, 4], [0, 14, -12, 2]], 1, bar, step, 'bass', 1).map((h) => ({ ...h, note: h.note! + root })),
      ...line(MIRE_MELODY, 8, bar, step, 'lead', 0.72),
      ...line(MIRE_ANSWER, 8, bar, step, 'pluck', 0.5).map((h) => ({ ...h, note: h.note! + 12 })),
      // Clockwork ticks (x) with drips between them (o): the factory in the swamp.
      ...grid(['x.o.x..ox.o.x..o', 'x...x.o.x.o.x...', 'x.o.x..ox...x.o.', 'x..ox.o.x.o.x..o'][bar % 4]!, step, 'hat', 0.55),
      // Clanks, like a press working (industrial, round 2).
      ...grid(bar % 2 === 0 ? '...x......x.....' : '...x.....x....x.', step, 'rim', 0.6),
      // A metal slam on three.
      ...grid('........x.......', step, 'clap', 0.75),
      // Bubbles: little clusters that rise.
      ...grid(bar % 2 === 0 ? '...ooo......o.o.' : '.....o.o.ooo....', step, 'perc', 0.6).map((h) => ({ ...h, note: chord[step % chord.length]! + 12 })),
      // A low gloop on the chord, not a bright arpeggio.
      ...arp(this, bar, step, '..x.....o.....o.', 0.5, [0, 1, 2]).map((h) => ({ ...h, note: h.note! - 12 })),
      // Marsh hiss, and at the end of the phrase a run of bubbles sinking.
      ...grid(turn ? '..........o.o.oo' : '......o.......o.', step, turn ? 'tom' : 'openHat', 0.55).map((h) => (h.voice === 'tom' ? { ...h, note: 12 - (step - 10) * 2 } : h)),
    ];
  },
};

// Chords (D phrygian): Dm, Eb, Bb, A, two bars each.
const DM = [0, 7, 10, 15];
const EB = [1, 8, 13, 17];
const BB = [-4, 8, 12, 15];
const A7 = [-5, 7, 13, 16];
const UMBRA_MELODY: Line = [
  [0, 0, 15, 4], [0, 6, 12, 2], [0, 8, 10, 8],
  [1, 8, 7, 8],
  [2, 0, 13, 6], [2, 8, 12, 4], [2, 12, 8, 4],
  [3, 4, 7, 12],
  [4, 0, 10, 4], [4, 4, 12, 4], [4, 8, 15, 8],
  [5, 8, 13, 8],
  [6, 0, 14, 4], [6, 4, 13, 4], [6, 8, 11, 8],
  [7, 6, 7, 10],
];

const UMBRA: Song = {
  name: 'umbra',
  bpm: 92,
  swing: 0.22,
  rootHz: 36.7, // D1
  subWeight: 0.6,
  kickWeight: 1,
  pump: 0.2,
  bassWave: 'triangle',
  bassCutoff: 400,
  lead: 'bell',
  percRatio: 3.5,
  padCutoff: 700,
  echoSteps: 6,
  echoFeedback: 0.45,
  chords: [DM, DM, EB, EB, BB, BB, A7, A7],
  pattern(bar, step) {
    const root = this.chords[bar % 8]![0]!;
    const odd = bar % 2 === 1;
    return [
      ...grid(odd ? 'x.........x..o..' : 'x.........x.....', step, 'kick', 0.75),
      ...pad(this, bar, step, 0.9),
      ...line([[0, 0, 0, 8], [0, 10, 0, 3], [0, 13, 12, 3]], 1, bar, step, 'bass', 0.9).map((h) => ({ ...h, note: h.note! + root })),
      ...line(UMBRA_MELODY, 8, bar, step, 'lead', 0.7),
      ...grid('o...o.o.o...o.o.', step, 'hat', 0.4),
      ...grid(odd ? '....x.......x..o' : '....x.......x...', step, 'rim', 0.7),
      ...grid(odd ? '.......o.....o..' : '..o.............', step, 'perc', 0.55).map((h) => ({ ...h, note: 13 + (step % 3) * 5 })),
      ...arp(this, bar, step, 'x...o...x...o...', 0.4, [0, 2, 1, 3]),
      ...grid(bar % 4 === 3 ? '.......o.....o.x' : '..............o.', step, 'tom', 0.5).map((h) => ({ ...h, note: 7 - (step % 4) })),
    ];
  },
};

// ALONE's song, "Nowhere" (owner 2026-12-05, entry 124, asked for a pocket-operator song made for ALONE;
// everything about it is a proposal). A slow, lopsided lullaby for the white void: F lydian, whose raised
// fourth (B) is the one strange note; a toy-piano melody with long rests that ends on that B, unresolved;
// a dark hum of a pad; a round bass that stays on F even under the G chord (the floor that isn't there);
// a sleepy kick, a rim on three (half time), drips of glassy percussion, a slow arpeggio and a long echo.
// It grows with the drawing (layers from how much you have drawn), and starts almost silent.
const F_MAJ7 = [0, 4, 7, 11];
const G_OVER_F = [2, 6, 9, 14];
const E_M7 = [-1, 2, 6, 9];
const D_M9 = [-3, 4, 7, 11];
/** Semitones above F of F lydian (F G A B C D E), for tests and the shape tones. */
export const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const ALONE_MELODY: Line = [
  [0, 0, 12, 2], [0, 3, 16, 2], [0, 6, 19, 4], [0, 12, 23, 4],
  [1, 4, 21, 2], [1, 6, 19, 8],
  [2, 0, 18, 6], [2, 8, 14, 4], [2, 12, 18, 4],
  [3, 0, 21, 10],
  [4, 0, 19, 2], [4, 2, 18, 2], [4, 4, 14, 6], [4, 12, 11, 4],
  [5, 8, 9, 8],
  [6, 0, 16, 3], [6, 3, 14, 3], [6, 6, 11, 3], [6, 9, 9, 7],
  [7, 4, 18, 12],
];

const ALONE_SONG: Song = {
  name: 'alone',
  bpm: 74,
  swing: 0.16,
  rootHz: 43.65, // F1
  subWeight: 0.7,
  kickWeight: 0.8,
  pump: 0.15,
  bassWave: 'triangle',
  bassCutoff: 300,
  lead: 'toy',
  percRatio: 1.5,
  padCutoff: 600,
  echoSteps: 3,
  echoFeedback: 0.5,
  chords: [F_MAJ7, F_MAJ7, G_OVER_F, G_OVER_F, E_M7, E_M7, D_M9, D_M9],
  pattern(bar, step) {
    const chord = this.chords[bar % 8]!;
    const root = chord === G_OVER_F ? 0 : chord[0]!;
    const last = bar % 8 === 7;
    return [
      ...grid(bar % 4 === 3 ? 'x.........o...o.' : 'x.........o.....', step, 'kick', 0.6),
      ...pad(this, bar, step, 0.6),
      ...line([[0, 0, 0, 6], [0, 10, 0, 3], [0, 14, 12, 2]], 1, bar, step, 'bass', 0.8).map((h) => ({ ...h, note: h.note! + root })),
      ...line(ALONE_MELODY, 8, bar, step, 'lead', 0.7),
      ...grid('..o...o...o...o.', step, 'hat', 0.3),
      ...grid('........x.......', step, 'rim', 0.5),
      // Drips: a glassy note from the chord, up high, now and then.
      ...grid(bar % 2 === 1 ? '.....o.......o..' : '...........o....', step, 'perc', 0.5).map((h) => ({ ...h, note: chord[(step + bar) % chord.length]! + 12 })),
      ...arp(this, bar, step, 'x..o..x..o..x...', 0.4, [0, 2, 1, 3, 2]),
      // At the end of the phrase, three drips climb toward nothing.
      ...(last ? grid('............o.o.', step, 'tom', 0.35).map((h) => ({ ...h, note: 18 + (step - 12) * 2 })) : []),
    ];
  },
};

// --- Second songs (music update, owner 2026-12-09: each boss gets two; names and everything else proposals) ---

// Acid Bloom (toxic, second song): the other side of the Mire, tense and driving instead of murky. A bass on every
// 8th that squelches (a resonant filter sweeping down), a nervous repeated melody, a pulse of ticks, F# minor.
const BL_FM = [0, 7, 12, 15];
const BL_D = [-4, 3, 8, 12];
const BL_E = [-2, 5, 10, 14];
const BL_CS = [-5, 2, 7, 11];
const BLOOM_MELODY: Line = [
  [0, 0, 12, 2], [0, 2, 15, 2], [0, 4, 12, 2], [0, 8, 19, 4], [0, 12, 17, 2], [0, 14, 15, 2],
  [1, 0, 12, 2], [1, 2, 15, 2], [1, 4, 12, 2], [1, 8, 10, 6],
  [2, 0, 12, 2], [2, 2, 15, 2], [2, 4, 12, 2], [2, 8, 20, 4], [2, 12, 19, 2], [2, 14, 17, 2],
  [3, 0, 15, 4], [3, 4, 14, 4], [3, 8, 12, 8],
  [4, 0, 19, 2], [4, 2, 17, 2], [4, 4, 15, 2], [4, 6, 17, 2], [4, 8, 19, 6],
  [5, 0, 17, 2], [5, 2, 15, 2], [5, 4, 14, 2], [5, 6, 15, 2], [5, 8, 12, 6],
  [6, 0, 15, 2], [6, 2, 17, 2], [6, 4, 19, 4], [6, 8, 22, 4], [6, 12, 20, 4],
  [7, 0, 19, 8], [7, 8, 14, 8],
];
const BLOOM: Song = {
  name: 'bloom',
  bpm: 104,
  swing: 0,
  rootHz: 46.25, // F#1
  subWeight: 1,
  kickWeight: 1,
  pump: 0.4,
  bassWave: 'sawtooth',
  bassCutoff: 380,
  lead: 'soft',
  percRatio: 2.5,
  padCutoff: 800,
  echoSteps: 3,
  echoFeedback: 0.35,
  chords: [BL_FM, BL_FM, BL_D, BL_E, BL_FM, BL_D, BL_CS, BL_CS],
  pattern(bar, step) {
    const chord = this.chords[bar % 8]!;
    const root = chord[0]!;
    const last = bar % 8 === 7;
    return [
      ...grid('x...x...x...x...', step, 'kick', 0.8),
      ...pad(this, bar, step, 0.45),
      // A bass on every 8th, jumping the octave now and then.
      ...grid('x.x.x.x.x.x.x.x.', step, 'bass', 0.9).map((h) => ({ ...h, note: root + (step === 6 || step === 14 ? 12 : 0), len: 2 })),
      ...line(BLOOM_MELODY, 8, bar, step, 'lead', 0.65),
      ...grid('.x.x.x.x.x.x.x.x', step, 'hat', 0.45),
      ...grid('....x.......x...', step, 'snare', 0.7),
      ...grid('..o.....o..o....', step, 'perc', 0.5).map((h) => ({ ...h, note: chord[2]! + 12 })),
      ...arp(this, bar, step, 'xoxoxoxoxoxoxoxo', 0.4, [0, 1, 2, 3, 2, 1]),
      ...grid(last ? '........o.o.oxox' : '..............x.', step, last ? 'tom' : 'openHat', 0.55).map((h) => (h.voice === 'tom' ? { ...h, note: 12 - (step - 8) } : h)),
    ];
  },
};

// The Rampart (shielded, second song): a slow march. Heavy toms on every beat at the end of a phrase, a deep
// round bass walking down, a proud, plain melody, C minor (Cm, Ab, Eb, Bb).
const RA_CM = [0, 7, 12, 15];
const RA_AB = [-4, 3, 8, 12];
const RA_EB = [3, 10, 15, 19];
const RA_BB = [-2, 5, 10, 14];
const RAMPART_MELODY: Line = [
  [0, 0, 12, 8], [0, 8, 15, 4], [0, 12, 14, 4],
  [1, 0, 12, 12],
  [2, 0, 15, 4], [2, 4, 17, 4], [2, 8, 19, 8],
  [3, 0, 17, 6], [3, 8, 15, 8],
  [4, 0, 19, 8], [4, 8, 22, 4], [4, 12, 20, 4],
  [5, 0, 19, 12],
  [6, 0, 17, 4], [6, 4, 15, 4], [6, 8, 14, 8],
  [7, 0, 12, 14],
];
const RAMPART: Song = {
  name: 'rampart',
  bpm: 76,
  swing: 0,
  rootHz: 32.7, // C1
  subWeight: 1.1,
  kickWeight: 1.4,
  pump: 0.35,
  bassWave: 'triangle',
  bassCutoff: 240,
  lead: 'soft',
  percRatio: 2,
  padCutoff: 1000,
  echoSteps: 4,
  echoFeedback: 0.3,
  chords: [RA_CM, RA_CM, RA_AB, RA_AB, RA_EB, RA_EB, RA_BB, RA_BB],
  pattern(bar, step) {
    const root = this.chords[bar % 8]![0]!;
    const last = bar % 4 === 3;
    return [
      // Marching: a kick on one and three.
      ...grid('x.......x.......', step, 'kick', 0.85),
      ...pad(this, bar, step, 0.85),
      ...line([[0, 0, 0, 4], [0, 4, 0, 4], [0, 8, -2, 4], [0, 12, -5, 4]], 1, bar, step, 'bass', 0.95).map((h) => ({ ...h, note: h.note! + root + 12 })),
      ...line(RAMPART_MELODY, 8, bar, step, 'lead', 0.75),
      ...grid('..o...o...o...o.', step, 'hat', 0.4),
      // A snare roll at the start of each beat pair, like a drum corps.
      ...grid(bar % 2 === 0 ? '....x.......x.oo' : '....x.......x...', step, 'snare', 0.65),
      ...grid('......o.......o.', step, 'perc', 0.45).map((h) => ({ ...h, note: root + 19 })),
      ...arp(this, bar, step, 'x...x...x...x...', 0.45, [0, 2, 1, 3]),
      // Heavy toms on every beat at the end of a phrase.
      ...grid(last ? 'x...x...x...x.o.' : '..............o.', step, last ? 'tom' : 'openHat', 0.6).map((h) => (h.voice === 'tom' ? { ...h, note: 7 - Math.floor(step / 4) * 2 } : h)),
    ];
  },
};

// The Hush (shadow, second song): even sparser than the Umbra. Half time, long rests, a bell that answers itself
// in the echo, a heartbeat kick, A minor with a dark Bb (A, F, Dm, Bb).
const HU_AM = [0, 7, 12, 15];
const HU_F = [-4, 3, 8, 12];
const HU_DM = [5, 12, 17, 20];
const HU_BB = [1, 8, 13, 17];
const HUSH_MELODY: Line = [
  [0, 0, 19, 6],
  [1, 8, 17, 4], [1, 12, 15, 4],
  [2, 4, 12, 12],
  [3, 8, 13, 8],
  [4, 0, 20, 6], [4, 8, 19, 6],
  [5, 12, 15, 4],
  [6, 0, 17, 4], [6, 4, 13, 4], [6, 8, 12, 8],
  [7, 6, 13, 10],
];
const HUSH: Song = {
  name: 'hush',
  drumLevel: 0.55, // owner 2026-12-09: softer drums
  bpm: 70,
  swing: 0.25,
  rootHz: 55, // A1
  subWeight: 0.5,
  kickWeight: 0.9,
  pump: 0.15,
  bassWave: 'triangle',
  bassCutoff: 350,
  lead: 'piano', // owner 2026-12-09: the melody on a piano
  percRatio: 3.5,
  padCutoff: 600,
  echoSteps: 6,
  echoFeedback: 0.55,
  chords: [HU_AM, HU_AM, HU_F, HU_F, HU_DM, HU_DM, HU_BB, HU_BB],
  pattern(bar, step) {
    const root = this.chords[bar % 8]![0]!;
    return [
      // A heartbeat: two soft kicks close together, once a bar.
      ...grid('x..o............', step, 'kick', 0.7),
      ...pad(this, bar, step, 0.8),
      ...line([[0, 0, 0, 12], [0, 12, -5, 4]], 1, bar, step, 'bass', 0.8).map((h) => ({ ...h, note: h.note! + root })),
      ...line(HUSH_MELODY, 8, bar, step, 'lead', 0.65),
      ...grid('......o.......o.', step, 'hat', 0.3),
      ...grid('........x.......', step, 'rim', 0.55),
      ...grid(bar % 2 === 1 ? '.....o.......o..' : '...........o....', step, 'perc', 0.45).map((h) => ({ ...h, note: 12 + (bar % 3) * 5 })),
      ...arp(this, bar, step, 'x.......o.......', 0.35, [0, 2, 3]),
      ...grid(bar % 4 === 3 ? '.......o.......o' : '..............o.', step, 'tom', 0.4).map((h) => ({ ...h, note: 5 - (step % 3) })),
    ];
  },
};

// --- Third songs (owner 2026-12-09: "super catchy (similar to the bulwark and the umbra), but adventurous too").
// Each is built round a two-bar hook that comes back, with a lift in the second half of the phrase. Proposals.

// Glowtide (toxic): A minor lifting to C and G, a bright hook over a pulsing saw bass and a quick arpeggio.
const GT_AM = [0, 7, 12, 15];
const GT_F = [-4, 3, 8, 12];
const GT_C = [3, 10, 15, 19];
const GT_G = [-2, 5, 10, 14];
const GT_HOOK: Line = [[0, 0, 19, 2], [0, 2, 17, 2], [0, 4, 15, 2], [0, 6, 17, 4], [0, 10, 12, 2], [0, 12, 15, 4]];
const GLOWTIDE_MELODY: Line = [
  ...GT_HOOK,
  [1, 0, 17, 2], [1, 2, 15, 2], [1, 4, 12, 2], [1, 6, 10, 6], [1, 12, 12, 4],
  [2, 0, 19, 2], [2, 2, 17, 2], [2, 4, 15, 2], [2, 6, 17, 4], [2, 10, 19, 2], [2, 12, 22, 4],
  [3, 0, 22, 6], [3, 8, 19, 8],
  ...GT_HOOK.map(([, s, n, l]) => [4, s, n, l] as const),
  [5, 0, 17, 2], [5, 2, 15, 2], [5, 4, 12, 2], [5, 6, 8, 4], [5, 12, 12, 4],
  [6, 0, 15, 2], [6, 2, 17, 2], [6, 4, 19, 4], [6, 8, 22, 4], [6, 12, 24, 4],
  [7, 0, 22, 4], [7, 4, 19, 4], [7, 8, 14, 8],
];
const GLOWTIDE: Song = {
  name: 'glowtide',
  crunch: 0.6,
  lead: 'warm', // owner 2026-12-09: less sharp, a little warmer
  bpm: 98,
  swing: 0.08,
  rootHz: 55, // A1
  subWeight: 1,
  kickWeight: 1.1,
  pump: 0.4,
  bassWave: 'sawtooth',
  bassCutoff: 420,
  percRatio: 2.5,
  padCutoff: 1000,
  echoSteps: 3,
  echoFeedback: 0.35,
  chords: [GT_AM, GT_AM, GT_C, GT_G, GT_AM, GT_F, GT_C, GT_G],
  pattern(bar, step) {
    const chord = this.chords[bar % 8]!;
    const root = chord[0]!;
    const last = bar % 8 === 7;
    return [
      ...grid(bar % 2 === 0 ? 'x.....x...x.....' : 'x.....x...x...o.', step, 'kick', 0.85),
      ...pad(this, bar, step, 0.6),
      ...grid('x..x..x.x..x..x.', step, 'bass', 0.9).map((h) => ({ ...h, note: root + (step === 14 ? 12 : 0), len: 2 })),
      ...line(GLOWTIDE_MELODY, 8, bar, step, 'lead', 0.5), // owner 2026-12-09: softer
      ...grid('..o...o...o...o.', step, 'hat', 0.5),
      ...grid('....x.......x...', step, 'clap', 0.75),
      ...grid('.......o.....o..', step, 'perc', 0.5).map((h) => ({ ...h, note: chord[2]! })),
      ...arp(this, bar, step, 'x.ox.ox.x.ox.ox.', 0.45, [0, 1, 2, 3, 2, 1]),
      // The fill (owner 2026-12-09: more impact): a tom run with the kick and clap under it, then a crash on the one.
      ...grid(last ? '........x.xxx.xx' : '..............o.', step, last ? 'tom' : 'openHat', last ? 0.9 : 0.6).map((h) => (h.voice === 'tom' ? { ...h, note: 12 - (step - 8) } : h)),
      ...(last ? grid('........x...x.xx', step, 'kick', 0.85) : []),
      ...(last ? grid('............x.xx', step, 'clap', 0.9) : []),
      ...(bar % 8 === 0 && bar > 0 ? grid('x...............', step, 'openHat', 1) : []),
    ];
  },
};

// Summit (shielded): D mixolydian, a climbing hook that keeps reaching for the next step up, a warm walking
// bass, a steady stride, a lift to the high D in the second half.
const SU_D = [0, 7, 12, 16];
const SU_C = [-2, 5, 10, 14];
const SU_G = [5, 12, 17, 21];
const SU_A = [7, 14, 19, 23];
const SU_HOOK: Line = [[0, 0, 12, 3], [0, 3, 16, 3], [0, 6, 19, 6], [0, 12, 21, 2], [0, 14, 19, 2]];
const SUMMIT_MELODY: Line = [
  ...SU_HOOK,
  [1, 0, 24, 4], [1, 4, 21, 4], [1, 8, 19, 8],
  [2, 0, 22, 3], [2, 3, 19, 3], [2, 6, 17, 6], [2, 12, 19, 2], [2, 14, 17, 2],
  [3, 0, 16, 4], [3, 4, 14, 4], [3, 8, 12, 8],
  ...SU_HOOK.map(([, s, n, l]) => [4, s, n, l] as const),
  [5, 0, 24, 4], [5, 4, 26, 4], [5, 8, 24, 8],
  [6, 0, 22, 2], [6, 2, 24, 2], [6, 4, 22, 2], [6, 6, 19, 4], [6, 10, 17, 2], [6, 12, 16, 4],
  [7, 0, 19, 4], [7, 4, 21, 4], [7, 8, 19, 8],
];
const SUMMIT: Song = {
  name: 'summit',
  bpm: 88,
  swing: 0.1,
  rootHz: 36.71, // D1
  subWeight: 1,
  kickWeight: 1.2,
  pump: 0.35,
  bassWave: 'triangle',
  bassCutoff: 300,
  lead: 'soft',
  percRatio: 2,
  padCutoff: 1100,
  echoSteps: 3,
  echoFeedback: 0.3,
  chords: [SU_D, SU_D, SU_C, SU_G, SU_D, SU_D, SU_C, SU_A],
  pattern(bar, step) {
    const root = this.chords[bar % 8]![0]!;
    const last = bar % 8 === 7;
    return [
      ...grid(bar % 2 === 0 ? 'x.......x.x.....' : 'x.......x.x...o.', step, 'kick', 0.85),
      ...pad(this, bar, step, 0.75),
      ...line([[0, 0, 0, 4], [0, 4, 7, 4], [0, 8, 12, 4], [0, 12, 7, 4]], 1, bar, step, 'bass', 0.95).map((h) => ({ ...h, note: h.note! + root })),
      ...line(SUMMIT_MELODY, 8, bar, step, 'lead', 0.75),
      ...grid('..o...o...o...o.', step, 'hat', 0.55),
      ...grid('....x.......x...', step, 'snare', 0.7),
      ...grid('......o.......o.', step, 'perc', 0.45).map((h) => ({ ...h, note: root + 19 })),
      ...arp(this, bar, step, 'x..o..x...o..o..', 0.5, [0, 1, 2, 3, 2, 1]),
      ...grid(last ? '........x.x.xxxx' : '..............o.', step, last ? 'tom' : 'openHat', 0.6).map((h) => (h.voice === 'tom' ? { ...h, note: 12 - (step - 8) / 2 } : h)),
    ];
  },
};

// Lantern (shadow): B dorian, swung, a bell hook that dances up and back, light rims, a bass that skips;
// mysterious like the Umbra but walking forward into the dark instead of creeping.
const LA_BM = [0, 7, 12, 15];
const LA_E = [5, 9, 12, 17];
const LA_A = [-2, 2, 5, 10];
const LA_G = [-4, 0, 3, 8];
const LA_FSM = [-5, -2, 2, 7];
const LA_HOOK: Line = [[0, 0, 7, 2], [0, 2, 10, 2], [0, 4, 12, 4], [0, 8, 10, 2], [0, 10, 7, 2], [0, 12, 5, 4]];
const LANTERN_MELODY: Line = [
  ...LA_HOOK,
  [1, 0, 3, 4], [1, 4, 5, 2], [1, 6, 7, 10],
  [2, 0, 10, 2], [2, 2, 12, 2], [2, 4, 14, 4], [2, 8, 12, 2], [2, 10, 10, 2], [2, 12, 9, 4],
  [3, 0, 12, 4], [3, 4, 9, 4], [3, 8, 5, 8],
  ...LA_HOOK.map(([, s, n, l]) => [4, s, n, l] as const),
  [5, 0, 3, 2], [5, 2, 5, 2], [5, 4, 7, 4], [5, 8, 8, 4], [5, 12, 12, 4],
  [6, 0, 14, 3], [6, 3, 12, 3], [6, 6, 10, 4], [6, 10, 14, 2], [6, 12, 17, 4],
  [7, 0, 14, 4], [7, 4, 10, 4], [7, 8, 7, 8],
];
const LANTERN: Song = {
  name: 'lantern',
  bpm: 100,
  swing: 0.2,
  rootHz: 61.74, // B1
  subWeight: 0.7,
  kickWeight: 1,
  pump: 0.25,
  bassWave: 'triangle',
  bassCutoff: 380,
  lead: 'bell',
  percRatio: 1, // owner 2026-12-09: the spacey bell percussion is now woody blocks
  padCutoff: 750,
  echoSteps: 3,
  echoFeedback: 0.4,
  chords: [LA_BM, LA_BM, LA_A, LA_E, LA_BM, LA_G, LA_A, LA_FSM],
  pattern(bar, step) {
    const root = this.chords[bar % 8]![0]!;
    const odd = bar % 2 === 1;
    return [
      ...grid(odd ? 'x.....x...x..o..' : 'x.....x...x.....', step, 'kick', 0.8),
      ...pad(this, bar, step, 0.8),
      ...grid('x..x....x..x..x.', step, 'bass', 0.85).map((h) => ({ ...h, note: root + (step === 14 ? 12 : 0), len: 2 })),
      ...line(LANTERN_MELODY, 8, bar, step, 'lead', 0.75),
      ...grid('o.o.o.o.o.o.o.o.', step, 'hat', 0.4),
      ...grid(odd ? '....x.......x..o' : '....x.......x...', step, 'rim', 0.7),
      // Woody blocks answering the rim (replaces the spacey bells, owner 2026-12-09).
      ...grid(odd ? '..o....o..o....o' : '..o.......o..o..', step, 'perc', 0.5).map((h) => ({ ...h, note: step % 4 === 2 ? 12 : 7 })),
      ...arp(this, bar, step, 'x..o..x..o..x...', 0.45, [0, 2, 1, 3]),
      // The fill: a short dry tom run down, no ringing.
      ...grid(bar % 4 === 3 ? '..........o.o.xx' : '..............o.', step, bar % 4 === 3 ? 'tom' : 'openHat', 0.55).map((h) => (h.voice === 'tom' ? { ...h, note: 10 - (step - 10) } : h)),
    ];
  },
};

export const SONG: Record<SongName, Song> = { mire: MIRE, bloom: BLOOM, glowtide: GLOWTIDE, bulwark: BULWARK, rampart: RAMPART, summit: SUMMIT, umbra: UMBRA, hush: HUSH, lantern: LANTERN, alone: ALONE_SONG };

/** The hits to play on this step with this many layers on (voices above the layer count are silent). */
export function hitsAt(song: Song, bar: number, step: number, layers: number): Hit[] {
  return song.pattern(bar, step).filter((h) => VOICE_LAYER[h.voice] <= layers && h.vel > 0);
}

/**
 * The highest layer still heard: the layers on, or a higher one that is still fading out (its notes keep
 * playing until the fade ends). `fadeUntil[l]` is when layer l finished fading; it may have gaps.
 */
export function audibleLayers(layers: number, fadeUntil: readonly (number | undefined)[], now: number): number {
  let top = layers;
  for (let l = 0; l < fadeUntil.length; l++) {
    const u = fadeUntil[l];
    if (u !== undefined && u > now && l > top) top = l;
  }
  return top;
}

/**
 * The whole song's volume by layers on: the start is calm (owner, entry 101), and it fills out as the
 * group grows.
 */
export function layerVolume(layers: number): number {
  return 0.55 + 0.45 * Math.min(1, Math.max(0, layers) / 5);
}

/** Seconds per 16th step. */
export function stepSeconds(song: Song): number {
  return 60 / song.bpm / 4;
}

/** When a step starts within its bar (seconds), with swing pushing every second 16th late. */
export function stepOffset(song: Song, step: number): number {
  const s = stepSeconds(song);
  return step * s + (step % 2 === 1 ? song.swing * s : 0);
}

/** A note's frequency: semitones above the root, `octave` octaves up. */
export function noteHz(song: Song, note: number, octave = 0): number {
  return song.rootHz * Math.pow(2, octave + note / 12);
}

/** A hit's frequency in its voice's octave. */
export function hitHz(song: Song, h: Hit): number {
  return noteHz(song, h.note ?? 0, VOICE_OCTAVE[h.voice] ?? 0);
}
