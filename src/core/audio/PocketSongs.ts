/**
 * ORIGIN's three boss songs (owner, 2026-12-04, log entry 100): drum-machine music in the style of a
 * pocket operator, one song per boss, chosen when the run starts. Pure data and rules (no audio), so
 * they can be tested; PocketMusic.ts plays them. Every pattern, tempo and sound is a proposal.
 *
 *   the Mire (toxic)       heavy bass, thumpy: slow, half-time snare, distorted sub bass
 *   the Bulwark (brute)    high energy: fast four-on-the-floor, rolling bass, arpeggio
 *   the Umbra (stealth)    slightly ominous: sparse kick, rimshots, creeping minor-second bass
 *
 * Like the old music, the song grows with the group (layers from MusicLayers.ts):
 *   0 kick and drone · 1 bass · 2 hats · 3 snare, clap or rim · 4 lead · 5 extras and fills
 */

export type SongName = 'mire' | 'bulwark' | 'umbra';
export const SONGS: readonly SongName[] = ['mire', 'bulwark', 'umbra'];

/** The boss each song belongs to. */
export function songForBoss(boss: 'toxic' | 'shielded' | 'shadow'): SongName {
  return boss === 'toxic' ? 'mire' : boss === 'shielded' ? 'bulwark' : 'umbra';
}

export const SONG_TITLES: Record<SongName, string> = { mire: 'The Mire', bulwark: 'The Bulwark', umbra: 'The Umbra' };

export type Voice = 'kick' | 'snare' | 'clap' | 'rim' | 'hat' | 'openHat' | 'tom' | 'crash' | 'bass' | 'lead' | 'drone';

/** One hit on one step. `note` is semitones above the song's root; `len` is in steps. */
export interface Hit {
  voice: Voice;
  vel: number;
  note?: number;
  len?: number;
}

/** The layer each voice needs. */
export const VOICE_LAYER: Record<Voice, number> = { kick: 0, drone: 0, bass: 1, hat: 2, snare: 3, clap: 3, rim: 3, lead: 4, openHat: 5, tom: 5, crash: 5 };

export interface Song {
  name: SongName;
  bpm: number;
  /** 0 = straight; 0.5 = every second 16th pushed half a step late. */
  swing: number;
  /** The bass root in hertz (the lead plays octaves above it). */
  rootHz: number;
  /** Bit depth of the lo-fi crunch (lower = grittier). */
  crushBits: number;
  /** How hard the bass is driven (0 clean .. 1 fuzzy). */
  drive: number;
  /** Bass and lead waveforms. */
  bassWave: OscillatorType;
  leadWave: OscillatorType;
  /** Bass filter: cutoff in hertz. */
  bassCutoff: number;
  /** Echo on the lead: delay in steps and feedback. */
  echoSteps: number;
  echoFeedback: number;
  /** The chord root (semitones) of each bar in a 4-bar phrase. */
  progression: readonly number[];
  /** Returns the hits on `step` (0..15) of `bar` (counting from the start of the song). */
  pattern(bar: number, step: number): Hit[];
}

/** 'x' = hit (full), 'o' = softer hit, '.' = rest; 16 characters. */
function grid(s: string, step: number, voice: Voice, vel = 1): Hit[] {
  const c = s[step];
  return c === 'x' ? [{ voice, vel }] : c === 'o' ? [{ voice, vel: vel * 0.55 }] : [];
}

/** [step, note, length] notes. */
function notes(list: readonly (readonly [number, number, number])[], step: number, voice: Voice, vel: number, shift = 0): Hit[] {
  const out: Hit[] = [];
  for (const [s, n, len] of list) if (s === step) out.push({ voice, vel, note: n + shift, len });
  return out;
}

const MIRE: Song = {
  name: 'mire',
  bpm: 84,
  swing: 0.12,
  rootHz: 41.2, // E1
  crushBits: 6,
  drive: 0.85,
  bassWave: 'sawtooth',
  leadWave: 'square',
  bassCutoff: 320,
  echoSteps: 3,
  echoFeedback: 0.35,
  progression: [0, 0, 3, 1],
  pattern(bar, step) {
    const p = this.progression[bar % 4]!;
    const b = bar % 2 === 0;
    const last = bar % 4 === 3;
    return [
      ...grid(b ? 'x..x....x.x.....' : 'x..x....x..x..o.', step, 'kick'),
      ...(step === 0 && bar % 4 === 0 ? [{ voice: 'drone' as Voice, vel: 1, note: 0, len: 64 }] : []),
      ...notes([[0, 0, 3], [3, 0, 2], [6, 0, 2], [8, 0, 3], [11, 1, 2], [14, -2, 2]], step, 'bass', 1, p),
      ...grid('..o...o...o...xo', step, 'hat', 0.55),
      ...grid('........x.......', step, 'snare', 1),
      ...(b ? notes([[0, 12, 2], [7, 15, 1], [10, 13, 3]], step, 'lead', 0.8, p) : notes([[2, 10, 2], [8, 12, 4]], step, 'lead', 0.7, p)),
      ...grid(last ? '............oxox' : '......o.........', step, last ? 'tom' : 'openHat', 0.7),
      ...(step === 0 && bar % 8 === 0 ? [{ voice: 'crash' as Voice, vel: 0.6 }] : []),
    ];
  },
};

const BULWARK: Song = {
  name: 'bulwark',
  bpm: 138,
  swing: 0,
  rootHz: 55, // A1
  crushBits: 7,
  drive: 0.4,
  bassWave: 'square',
  leadWave: 'square',
  bassCutoff: 900,
  echoSteps: 3,
  echoFeedback: 0.25,
  progression: [0, 0, -4, -2],
  pattern(bar, step) {
    const p = this.progression[bar % 4]!;
    const fill = bar % 8 === 7;
    const arp = [0, 3, 7, 12, 15, 12, 7, 3];
    return [
      ...grid('x...x...x...x...', step, 'kick'),
      ...(step === 0 && bar % 4 === 0 ? [{ voice: 'drone' as Voice, vel: 0.7, note: 12, len: 64 }] : []),
      // Rolling bass between the kicks, octave up on the offbeats.
      ...(step % 4 === 0 ? [] : [{ voice: 'bass' as Voice, vel: step % 4 === 2 ? 1 : 0.7, note: p + (step % 4 === 2 ? 12 : 0), len: 1 }]),
      ...grid('xoxoxoxoxoxoxoxo', step, 'hat', 0.6),
      ...grid('....x.......x...', step, 'clap', 1),
      ...(fill ? grid('........oooxxxxx', step, 'snare', 0.8) : []),
      { voice: 'lead' as Voice, vel: step % 4 === 0 ? 0.75 : 0.5, note: 24 + p + arp[step % 8]!, len: 1 },
      ...grid('..x...x...x...x.', step, 'openHat', 0.55),
      ...(step === 0 && bar % 4 === 0 ? [{ voice: 'crash' as Voice, vel: 0.8 }] : []),
    ];
  },
};

const UMBRA: Song = {
  name: 'umbra',
  bpm: 96,
  swing: 0.28,
  rootHz: 36.7, // D1
  crushBits: 5,
  drive: 0.2,
  bassWave: 'triangle',
  leadWave: 'sine',
  bassCutoff: 500,
  echoSteps: 6,
  echoFeedback: 0.55,
  progression: [0, 1, 0, -1],
  pattern(bar, step) {
    const p = this.progression[bar % 4]!;
    const odd = bar % 2 === 1;
    return [
      ...grid(odd ? 'x.........x..o..' : 'x.........x.....', step, 'kick', 0.9),
      ...(step === 0 && bar % 4 === 0 ? [{ voice: 'drone' as Voice, vel: 1, note: 0, len: 64 }, { voice: 'drone' as Voice, vel: 0.5, note: 1, len: 64 }] : []),
      ...notes([[0, 0, 6], [8, 1, 3], [12, 0, 4]], step, 'bass', 0.9, p),
      ...grid('o.o.x.o.o.o.x.o.', step, 'hat', 0.4),
      ...grid(odd ? '....x.......x..x' : '....x.......x...', step, 'rim', 0.8),
      ...(bar % 4 === 1 ? notes([[2, 18, 3], [9, 13, 4]], step, 'lead', 0.6) : bar % 4 === 3 ? notes([[6, 12, 2], [7, 13, 6]], step, 'lead', 0.55) : []),
      ...grid(bar % 4 === 3 ? '.......o.....o.x' : '..............o.', step, 'tom', 0.5),
      ...(step === 0 && bar % 8 === 0 ? [{ voice: 'crash' as Voice, vel: 0.35 }] : []),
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
