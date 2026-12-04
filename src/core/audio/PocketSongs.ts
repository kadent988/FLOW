/**
 * ORIGIN's three boss songs (owner, 2026-12-04, log entries 100–101): drum-machine music in the style of
 * the pocket operator "tonic" (clean, punchy, slightly tonal synthesized drums) with synth chords and
 * melodies, one song per boss, chosen when the run starts. Pure data and rules (no audio), so they can be
 * tested; PocketMusic.ts plays them. Every pattern, tempo and sound is a proposal.
 *
 *   the Mire (toxic)       heavy, thumpy, calm: slow, half-time, deep round sub bass, E minor
 *   the Bulwark (brute)    high energy: four-on-the-floor, offbeat bass, bright arpeggio, A major
 *   the Umbra (stealth)    slightly ominous: sparse, swung, rimshots, bell melody, D phrygian
 *
 * Owner round 2 (entry 101): calmer start, melodies on synthesizers, no loud scratchy layers.
 * Like the old music, the song grows with the group (layers from MusicLayers.ts):
 *   0 soft kick and pad · 1 bass · 2 melody and hats · 3 snare, clap or rim and tonal percussion
 *   4 plucked arpeggio · 5 extras and fills
 */

export type SongName = 'mire' | 'bulwark' | 'umbra';
export const SONGS: readonly SongName[] = ['mire', 'bulwark', 'umbra'];

/** The boss each song belongs to. */
export function songForBoss(boss: 'toxic' | 'shielded' | 'shadow'): SongName {
  return boss === 'toxic' ? 'mire' : boss === 'shielded' ? 'bulwark' : 'umbra';
}

export const SONG_TITLES: Record<SongName, string> = { mire: 'The Mire', bulwark: 'The Bulwark', umbra: 'The Umbra' };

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
  /** How far the bass and pad dip under each kick (0 none .. 1 full): the thump. */
  pump: number;
  bassWave: OscillatorType;
  /** Bass filter cutoff in hertz. */
  bassCutoff: number;
  /** The melody's sound: a soft filtered synth, or a bell (FM). */
  lead: 'soft' | 'bell';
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

// Chords (E minor): Em, C, G, D, two bars each.
const EM = [0, 7, 10, 15];
const C_ = [-4, 3, 8, 12];
const G_ = [3, 7, 10, 14];
const D_ = [-2, 5, 10, 14];
const MIRE_MELODY: Line = [
  [0, 0, 7, 6], [0, 8, 10, 4], [0, 12, 12, 4],
  [1, 0, 10, 8], [1, 10, 7, 6],
  [2, 0, 12, 6], [2, 8, 15, 4], [2, 12, 12, 4],
  [3, 0, 10, 14],
  [4, 0, 7, 4], [4, 4, 10, 4], [4, 8, 15, 8],
  [5, 0, 14, 6], [5, 8, 12, 8],
  [6, 0, 14, 6], [6, 8, 12, 4], [6, 12, 10, 4],
  [7, 0, 7, 14],
];

const MIRE: Song = {
  name: 'mire',
  bpm: 84,
  swing: 0.1,
  rootHz: 41.2, // E1
  subWeight: 1,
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
      ...line(MIRE_MELODY, 8, bar, step, 'lead', 0.75),
      ...grid('..o...o...o...o.', step, 'hat', 0.6),
      ...grid('........x.......', step, 'clap', 0.8),
      ...grid('......o......x..', step, 'perc', 0.6).map((h) => ({ ...h, note: root + 7 })),
      ...arp(this, bar, step, 'x..o..x...o..o..', 0.55, [0, 1, 2, 3, 2, 1]),
      ...grid(last ? '..........o.o.xx' : '..............o.', step, last ? 'tom' : 'openHat', 0.6).map((h) => (h.voice === 'tom' ? { ...h, note: 12 - step / 2 } : h)),
    ];
  },
};

// Chords (A major): A, E, F#m, D, a bar each.
const A_ = [0, 7, 11, 16];
const E_ = [-5, 7, 11, 14];
const FSM = [-3, 7, 12, 16];
const D2 = [-7, 9, 12, 17];
const BULWARK_MELODY: Line = [
  [0, 0, 12, 2], [0, 3, 16, 2], [0, 6, 19, 2], [0, 8, 16, 4], [0, 12, 14, 2], [0, 14, 12, 2],
  [1, 0, 11, 4], [1, 6, 14, 2], [1, 8, 19, 6], [1, 14, 16, 2],
  [2, 0, 16, 2], [2, 3, 21, 2], [2, 6, 19, 2], [2, 8, 16, 4], [2, 12, 14, 4],
  [3, 0, 17, 4], [3, 4, 16, 2], [3, 6, 14, 2], [3, 8, 12, 8],
  [4, 0, 12, 2], [4, 3, 16, 2], [4, 6, 19, 2], [4, 8, 24, 4], [4, 12, 21, 4],
  [5, 0, 23, 4], [5, 6, 21, 2], [5, 8, 19, 6], [5, 14, 16, 2],
  [6, 0, 16, 2], [6, 3, 21, 2], [6, 6, 19, 2], [6, 8, 16, 4], [6, 12, 19, 4],
  [7, 0, 21, 4], [7, 4, 19, 2], [7, 6, 16, 2], [7, 8, 12, 8],
];

const BULWARK: Song = {
  name: 'bulwark',
  bpm: 124,
  swing: 0,
  rootHz: 55, // A1
  subWeight: 0.45,
  pump: 0.35,
  bassWave: 'sawtooth',
  bassCutoff: 700,
  lead: 'soft',
  percRatio: 1.48,
  padCutoff: 1500,
  echoSteps: 3,
  echoFeedback: 0.25,
  chords: [A_, E_, FSM, D2],
  pattern(bar, step) {
    const root = this.chords[bar % 4]![0]!;
    const fill = bar % 8 === 7;
    return [
      ...grid('x...x...x...x...', step, 'kick', 0.8),
      ...pad(this, bar, step, 0.6),
      ...grid('..x...x...x...xo', step, 'bass', 0.9).map((h) => ({ ...h, note: root + (step === 15 ? 12 : 0), len: 2 })),
      ...line(BULWARK_MELODY, 8, bar, step, 'lead', 0.7).map((h) => ({ ...h, note: h.note! - 12 })),
      ...grid('oooxoooxoooxooox', step, 'hat', 0.5),
      ...grid('....x.......x...', step, 'clap', 0.8),
      ...grid('...o......o...o.', step, 'perc', 0.6).map((h) => ({ ...h, note: 19 })),
      ...arp(this, bar, step, 'x.oox.oox.oox.oo', 0.5, [0, 1, 2, 3, 4, 3, 2, 1]),
      ...grid('..x...x...x...x.', step, 'openHat', 0.5),
      ...(fill ? grid('............ooxx', step, 'tom', 0.6).map((h) => ({ ...h, note: 14 - (step - 12) * 2 })) : []),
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

export const SONG: Record<SongName, Song> = { mire: MIRE, bulwark: BULWARK, umbra: UMBRA };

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
