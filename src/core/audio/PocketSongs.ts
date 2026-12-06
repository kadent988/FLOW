/**
 * ORIGIN's three boss songs (owner, 2026-12-04, log entries 100–101): drum-machine music in the style of
 * the pocket operator "tonic" (clean, punchy, slightly tonal synthesized drums) with synth chords and
 * melodies, one song per boss, chosen when the run starts. Pure data and rules (no audio), so they can be
 * tested; PocketMusic.ts plays them. Every pattern, tempo and sound is a proposal.
 *
 *   the Mire (toxic)       kick and bass: syncopated kick, hard-pumping sub, almost no melody, E
 *   the Bulwark (brute)    slow, half-time, warm melody, deep round bass, E minor (owner's pick, entry 102)
 *   the Umbra (stealth)    slightly ominous: sparse, swung, rimshots, bell melody, D phrygian
 *
 * Owner round 2 (entry 101): calmer start, melodies on synthesizers, no loud scratchy layers.
 * Like the old music, the song grows with the group (layers from MusicLayers.ts):
 *   0 soft kick and pad · 1 bass · 2 melody and hats · 3 snare, clap or rim and tonal percussion
 *   4 plucked arpeggio · 5 extras and fills
 */

export type BossSong = 'mire' | 'bulwark' | 'umbra';
/** The boss songs, and ALONE's own (entry 124). */
export type SongName = BossSong | 'alone';
/** ORIGIN's boss songs (the lab's song picker lists these). */
export const SONGS: readonly BossSong[] = ['mire', 'bulwark', 'umbra'];

/** The boss each song belongs to. */
export function songForBoss(boss: 'toxic' | 'shielded' | 'shadow'): BossSong {
  return boss === 'toxic' ? 'mire' : boss === 'shielded' ? 'bulwark' : 'umbra';
}

export const SONG_TITLES: Record<SongName, string> = { mire: 'The Mire', bulwark: 'The Bulwark', umbra: 'The Umbra', alone: 'Nowhere' };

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
  /** How long and deep the kick is (1 normal). */
  kickWeight: number;
  /** How far the bass and pad dip under each kick (0 none .. 1 full): the thump. */
  pump: number;
  bassWave: OscillatorType;
  /** Bass filter cutoff in hertz. */
  bassCutoff: number;
  /** The melody's sound: a soft filtered synth, a bell (FM), or a slightly out-of-tune toy piano (ALONE). */
  lead: 'soft' | 'bell' | 'toy';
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

// The Mire (round 3, owner entry 102): little melody, all kick and bass. One chord most of the time,
// a busy syncopated kick, a sub bass locked to it and pumping hard, a low stab instead of an arpeggio.
// Round 4 (entry 103): slower, straight (no swing) and industrial: a machine kit of ticks, clanks and slams.
const E5 = [0, 7, 12];
const C5 = [-4, 3, 8];
const MIRE: Song = {
  name: 'mire',
  bpm: 88,
  swing: 0,
  metal: true,
  rootHz: 41.2, // E1
  subWeight: 1.4,
  kickWeight: 1.4,
  pump: 0.6,
  bassWave: 'sawtooth',
  bassCutoff: 170,
  lead: 'soft',
  percRatio: 3.73,
  padCutoff: 500,
  echoSteps: 3,
  echoFeedback: 0.3,
  chords: [E5, E5, E5, C5],
  pattern(bar, step) {
    const root = this.chords[bar % 4]![0]!;
    const turn = bar % 4 === 3;
    const kick = bar % 2 === 0 ? 'x..x..x...x..x..' : 'x..x..x...x.x..o';
    return [
      ...grid(kick, step, 'kick', 0.85),
      ...pad(this, bar, step, 0.45),
      // The bass hits with the kick (and once between), in the kick's rhythm.
      ...grid(bar % 2 === 0 ? 'x..x..x...x..x..' : 'x..x..x...x.x.x.', step, 'bass', 1).map((h) => ({ ...h, note: root + (step === 14 ? 12 : 0), len: step === 6 ? 3 : 2 })),
      // Hardly a melody: a low two-note call at the end of each phrase.
      ...(turn ? line([[0, 8, -12, 4], [0, 12, -9, 4]], 1, bar, step, 'lead', 0.6) : []),
      // Clockwork: an even tick on every 16th, accented on the offbeats.
      ...grid('oxoooxoooxoooxoo', step, 'hat', 0.5),
      ...grid('........x.......', step, 'clap', 0.8),
      // Clanks, like a press working.
      ...grid(bar % 2 === 0 ? '...x......x..x..' : '...x.....x....x.', step, 'perc', 0.6).map((h) => ({ ...h, note: root + 12 })),
      // A low stab on the root and fifth, not an arpeggio.
      ...arp(this, bar, step, '..x.....o.x.....', 0.6, [0, 1, 0]).map((h) => ({ ...h, note: h.note! - 12 })),
      ...grid(turn ? '............ooxx' : '..............o.', step, turn ? 'tom' : 'openHat', 0.6).map((h) => (h.voice === 'tom' ? { ...h, note: 7 - (step - 12) * 2 } : h)),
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

export const SONG: Record<SongName, Song> = { mire: MIRE, bulwark: BULWARK, umbra: UMBRA, alone: ALONE_SONG };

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
