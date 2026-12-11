import type { StageId } from '../../stages/Stage.js';
import { SoftMusic } from './SoftMusic.js';
import { PocketMusic } from './PocketMusic.js';
import { SONG, SONG_TITLES, type SongName, type Voice } from './PocketSongs.js';

/** The generated music: the soft placeholder (HUNT, the menu) or one of ORIGIN's three boss songs. */
export type MusicName = 'soft' | SongName;
interface MusicEngine {
  readonly playing: boolean;
  start(): void;
  stop(): void;
  setLayers(n: number): void;
  resolve(fused: number): void;
}

/** Where the music on/off choice is kept between visits. */
const MUSIC_KEY = 'flow.music';
/**
 * Owner, 2026-12-02: "make all the sound effects very soft and quieter and more subtle". Every
 * synthesized effect goes through one quiet, muffled bus; harsh waveforms are played as soft ones.
 */
const SFX_VOLUME = 0.3;
const SFX_LOWPASS_HZ = 1600;
/** Everything's level at full master volume (as before the volume settings). */
const MASTER_LEVEL = 0.8;

/**
 * Audio layer: sound effects plus one music slot per stage.
 *
 * Final music is dropped in without code changes by setting a track URL for a stage
 * (see MUSIC_TRACKS below, e.g. assets/audio/music/origin.mp3). A stage with no track is silent.
 * Browsers only allow audio after a user gesture, so call unlock() from a click or key press.
 */

/** Placeholder music tracks per stage. Set a URL to enable one; null means "no track yet". */
const MUSIC_TRACKS: Record<StageId, string | null> = {
  origin: null,
  hunt: null,
  breathe: null,
  civilization: null,
  expansion: null,
  alone: null,
};

/**
 * ORIGIN 0.8: the owner's own layered music. One file per layer (layer 0 = the base, then one per group
 * size stage, see MusicLayers.ts), all the same length so they loop together. Set a stage's list to use
 * it instead of the placeholder music, e.g. origin: ['assets/audio/music/origin-0.ogg', ..., 'origin-5.ogg'].
 */
const MUSIC_LAYERS: Partial<Record<StageId, string[]>> = {};

const MUSIC_FADE_SECONDS = 1.5;

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private sfxBuffers = new Map<string, AudioBuffer>();
  private musicTracks: Record<StageId, string | null> = { ...MUSIC_TRACKS };
  private currentMusic: { stage: StageId; element: HTMLAudioElement } | null = null;
  private sfx: AudioNode | null = null;
  /** Volume settings (log entry 105): the music bus and the sound-effect bus, under the master. */
  private musicBus: GainNode | null = null;
  private sfxLevel: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private volume = { master: 1, music: 1, sounds: 1 };
  /** The music engine playing now, and every one made so far (made when first needed). */
  private soft: MusicEngine | null = null;
  private readonly engines = new Map<MusicName, MusicEngine>();
  /** The generated music wanted now (setSong). */
  private song: MusicName = 'soft';
  /** The lab can pick a song for ORIGIN by hand; null = the run's boss decides. */
  songOverride: SongName | null = null;
  /** The lab can play every layer to hear a whole song; null = the group size decides. */
  layerOverride: number | null = null;
  /** The lab's music dissector: parts (voices) muted in every boss song. */
  readonly mutedParts = new Set<Voice>();
  /** The playing layered track (owner's files), if any, with one volume per layer. */
  private layered: { stage: StageId; sources: AudioBufferSourceNode[]; gains: GainNode[] } | null = null;
  private layerCount = 1;
  /** The stage whose music was last asked for (its layer files start once audio is unlocked). */
  private stage: StageId | null = null;
  /** Background music on or off (key M); remembered between visits. On by default. */
  musicOn = readMusicChoice();
  /** The echo for tones played with `echo` (made when first needed). */
  private echo: AudioNode | null = null;

  get unlocked(): boolean {
    return this.ctx !== null && this.ctx.state === 'running';
  }

  /** Create/resume the audio context. Must be called from a user gesture. */
  async unlock(): Promise<void> {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) throw new Error('Web Audio is not available in this browser.');
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = MASTER_LEVEL * this.volume.master;
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.volume.music;
      this.musicBus.connect(this.master);
      const sfxGain = this.ctx.createGain();
      sfxGain.gain.value = SFX_VOLUME * this.volume.sounds;
      this.sfxLevel = sfxGain;
      const muffle = this.ctx.createBiquadFilter();
      muffle.type = 'lowpass';
      muffle.frequency.value = SFX_LOWPASS_HZ;
      muffle.Q.value = 0.4;
      muffle.connect(sfxGain).connect(this.master);
      this.sfx = muffle;
      this.soft = this.engineFor(this.song);
    }
    if (this.ctx.state === 'suspended') await this.ctx.resume();
    if (this.musicOn) {
      const layers = this.stage ? MUSIC_LAYERS[this.stage] : undefined;
      if (layers && this.stage) void this.playLayers(this.stage, layers);
      else if (!this.silenced) this.soft?.start();
    }
  }

  /**
   * ORIGIN 0.8: how many music layers play (0..5, from the group size). Drives the placeholder music, or
   * the owner's layer files when a stage has them.
   */
  setMusicLayers(n: number): void {
    if (this.layerOverride !== null) n = this.layerOverride;
    if (n === this.layerCount) return;
    this.layerCount = n;
    this.soft?.setLayers(n);
    if (this.layered && this.ctx) {
      const now = this.ctx.currentTime;
      this.layered.gains.forEach((g, i) => {
        g.gain.cancelScheduledValues(now);
        g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
        g.gain.linearRampToValueAtTime(i <= n ? 0.6 : 0.0001, now + 2.5);
      });
    }
  }

  /** The generated music to play: 'soft', or a boss song. Crossfades if it changes while playing. */
  setSong(name: MusicName): void {
    if (name === this.song) return;
    this.song = name;
    if (!this.ctx) return;
    const wasPlaying = this.soft?.playing ?? false;
    this.soft?.stop();
    this.soft = this.engineFor(name);
    this.soft.setLayers(this.layerCount);
    if (!this.silenced && (wasPlaying || (this.musicOn && this.unlocked && !this.layered))) this.soft.start();
  }

  /** The title of the music playing now, or null when it is off (the pause menu shows it). */
  get nowPlaying(): string | null {
    if (!this.musicOn || this.silenced) return null;
    return this.song === 'soft' ? 'Ambient' : SONG_TITLES[this.song];
  }

  get currentSong(): MusicName {
    return this.song;
  }

  private engineFor(name: MusicName): MusicEngine {
    let e = this.engines.get(name);
    if (!e) {
      e = name === 'soft' ? new SoftMusic(this.ctx!, this.musicBus!) : new PocketMusic(this.ctx!, this.musicBus!, SONG[name], undefined, this.mutedParts);
      this.engines.set(name, e);
    }
    return e;
  }

  /** A reorganize resolves the music into one chord (placeholder music only). */
  musicResolve(fused: number): void {
    if (this.musicOn) this.soft?.resolve(fused);
  }

  private async playLayers(stage: StageId, urls: string[]): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || !this.master) return;
    try {
      const buffers = await Promise.all(urls.map(async (u) => ctx.decodeAudioData(await (await fetch(u)).arrayBuffer())));
      if (this.layered || !this.musicOn) return;
      const at = ctx.currentTime + 0.1;
      const gains = buffers.map((_, i) => {
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.linearRampToValueAtTime(i <= this.layerCount ? 0.6 : 0.0001, at + MUSIC_FADE_SECONDS);
        g.connect(this.musicBus ?? this.master!);
        return g;
      });
      const sources = buffers.map((b, i) => {
        const s = ctx.createBufferSource();
        s.buffer = b;
        s.loop = true;
        s.connect(gains[i]!);
        s.start(at);
        return s;
      });
      this.soft?.stop();
      this.layered = { stage, sources, gains };
    } catch (err) {
      console.warn(`[flow] Could not load the music layers for "${stage}"; using the placeholder music:`, err);
    }
  }

  private stopLayers(): void {
    const l = this.layered;
    if (!l || !this.ctx) return;
    this.layered = null;
    const now = this.ctx.currentTime;
    for (const g of l.gains) {
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(Math.max(0.0001, g.gain.value), now);
      g.gain.linearRampToValueAtTime(0.0001, now + MUSIC_FADE_SECONDS);
    }
    for (const s of l.sources) s.stop(now + MUSIC_FADE_SECONDS + 0.1);
  }

  /** Volume settings, each 0..1 (log entry 105). Applied at once, with a short glide so nothing clicks. */
  setVolumes(v: { master: number; music: number; sounds: number }): void {
    this.volume = { ...v };
    const ctx = this.ctx;
    if (ctx) {
      const at = ctx.currentTime;
      this.master?.gain.setTargetAtTime(MASTER_LEVEL * v.master, at, 0.03);
      this.musicBus?.gain.setTargetAtTime(v.music, at, 0.03);
      this.sfxLevel?.gain.setTargetAtTime(SFX_VOLUME * v.sounds, at, 0.03);
    }
    if (this.currentMusic) this.currentMusic.element.volume = 0.6 * v.music * v.master;
  }

  /** The plant room's Silence (owner 2026-12-10): the music stops without changing the on/off setting. */
  private silenced = false;
  setSilenced(on: boolean): void {
    if (on === this.silenced) return;
    this.silenced = on;
    if (on) this.soft?.stop();
    else if (this.musicOn && this.unlocked && !this.layered) this.soft?.start();
  }

  /** Switch the background music on or off. Returns whether it is now on. */
  toggleMusic(): boolean {
    this.musicOn = !this.musicOn;
    try {
      localStorage.setItem(MUSIC_KEY, this.musicOn ? '1' : '0');
    } catch {
      // storage unavailable: the choice lasts for this visit only
    }
    if (this.musicOn) {
      if (this.unlocked && !this.silenced) this.soft?.start();
    } else {
      this.soft?.stop();
      this.stopLayers();
    }
    return this.musicOn;
  }

  /** A long, soft echo on the sound-effect bus: a delay feeding back through a muffling filter. */
  private echoBus(): AudioNode | null {
    if (this.echo || !this.ctx || !this.sfx) return this.echo;
    const ctx = this.ctx;
    const input = ctx.createGain();
    const delay = ctx.createDelay(2);
    delay.delayTime.value = 0.62;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.6;
    const dark = ctx.createBiquadFilter();
    dark.type = 'lowpass';
    dark.frequency.value = 1700;
    input.connect(delay);
    delay.connect(dark).connect(feedback).connect(delay);
    dark.connect(this.sfx);
    this.echo = input;
    return input;
  }

  /** Short synthesized two-note blip used to confirm audio works. */
  playTestSound(): void {
    if (!this.ctx || !this.master) return;
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const notes = [440, 660];
    notes.forEach((freq, i) => {
      const start = now + i * 0.16;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.35, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);
      osc.connect(gain).connect(this.master!);
      osc.start(start);
      osc.stop(start + 0.32);
    });
  }

  /**
   * Play a short synthesized tone (placeholder sound effects until real ones exist).
   * Does nothing until audio has been unlocked by a click.
   */
  playTone(options: { freq: number; endFreq?: number; duration: number; gain?: number; type?: OscillatorType; delay?: number; echo?: boolean; pan?: number }): void {
    if (!this.ctx || !this.master || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const start = ctx.currentTime + (options.delay ?? 0);
    const end = start + options.duration;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    // Harsh waveforms (square, sawtooth) are played as soft triangles.
    osc.type = options.type === 'square' || options.type === 'sawtooth' ? 'triangle' : (options.type ?? 'sine');
    osc.frequency.setValueAtTime(options.freq, start);
    if (options.endFreq) osc.frequency.exponentialRampToValueAtTime(options.endFreq, end);
    const peak = options.gain ?? 0.2;
    gain.gain.setValueAtTime(0.0001, start);
    // A softer attack (no click) than before.
    gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(0.045, options.duration / 3));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    osc.connect(gain).connect(this.panned(options.pan));
    if (options.echo) {
      const echo = this.echoBus();
      if (echo) gain.connect(echo);
    }
    osc.start(start);
    osc.stop(end + 0.02);
  }

  /**
   * A burst of filtered noise (wet, breathy and gritty sounds: splats, hisses, rumbles), its filter swept
   * from `from` to `to` Hz. Does nothing until audio has been unlocked.
   */
  playNoise(options: { duration: number; gain?: number; from: number; to?: number; filter?: BiquadFilterType; q?: number; delay?: number; pan?: number; attack?: number }): void {
    if (!this.ctx || !this.master || this.ctx.state !== 'running') return;
    const ctx = this.ctx;
    const start = ctx.currentTime + (options.delay ?? 0);
    const end = start + options.duration;
    if (!this.noise) {
      // Two seconds of white noise, made once and played from a random point each time.
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = options.filter ?? 'lowpass';
    filter.Q.value = options.q ?? 1;
    filter.frequency.setValueAtTime(options.from, start);
    if (options.to) filter.frequency.exponentialRampToValueAtTime(options.to, end);
    const gain = ctx.createGain();
    const peak = options.gain ?? 0.1;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(peak, start + Math.min(options.attack ?? 0.01, options.duration / 2));
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    src.connect(filter).connect(gain).connect(this.panned(options.pan));
    src.start(start, Math.random() * 1.5);
    src.stop(end + 0.02);
  }

  /** The sound bus, through a stereo pan (-1 left .. 1 right) when one is given. */
  private panned(pan?: number): AudioNode {
    const bus = this.sfx ?? (this.master as AudioNode);
    if (!pan || !this.ctx || typeof this.ctx.createStereoPanner !== 'function') return bus;
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(bus);
    return p;
  }

  /** Load a sound effect file so it can be played by name. */
  async loadSfx(name: string, url: string): Promise<void> {
    if (!this.ctx) throw new Error('Call unlock() before loading sound effects.');
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Could not load sound effect "${name}" (${response.status}) from ${url}`);
    const buffer = await this.ctx.decodeAudioData(await response.arrayBuffer());
    this.sfxBuffers.set(name, buffer);
  }

  playSfx(name: string, volume = 1): void {
    if (!this.ctx || !this.master) return;
    const buffer = this.sfxBuffers.get(name);
    if (!buffer) return;
    const source = this.ctx.createBufferSource();
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    source.buffer = buffer;
    source.connect(gain).connect(this.sfxLevel ?? this.master);
    source.start();
  }

  /** Point a stage's music slot at a track (or null to clear it). */
  setMusicTrack(stage: StageId, url: string | null): void {
    this.musicTracks[stage] = url;
  }

  /** Crossfade to the given stage's music. Stages with no track simply fade the music out. */
  playMusic(stage: StageId): void {
    this.stage = stage;
    // Group-size layers belong to ORIGIN; other stages hear the placeholder music as it always was.
    if (stage !== 'origin') {
      this.setMusicLayers(1);
      this.setSong('soft');
    }
    if (this.layered && this.layered.stage !== stage) {
      this.stopLayers();
      if (this.musicOn && this.unlocked) this.soft?.start();
    }
    const layers = MUSIC_LAYERS[stage];
    if (layers && !this.layered && this.musicOn) void this.playLayers(stage, layers);
    if (this.currentMusic?.stage === stage) return;
    this.fadeOutCurrentMusic();

    const url = this.musicTracks[stage];
    if (!url) return;

    const element = new Audio(url);
    element.loop = true;
    element.volume = 0;
    element.play().catch((err) => console.warn(`[flow] Could not play music for "${stage}":`, err));
    this.currentMusic = { stage, element };
    fadeVolume(element, 0.6 * this.volume.music * this.volume.master, MUSIC_FADE_SECONDS);
  }

  stopMusic(): void {
    this.fadeOutCurrentMusic();
  }

  private fadeOutCurrentMusic(): void {
    const previous = this.currentMusic;
    this.currentMusic = null;
    if (!previous) return;
    fadeVolume(previous.element, 0, MUSIC_FADE_SECONDS, () => previous.element.pause());
  }
}

function readMusicChoice(): boolean {
  try {
    return localStorage.getItem(MUSIC_KEY) !== '0';
  } catch {
    return true;
  }
}

function fadeVolume(element: HTMLAudioElement, target: number, seconds: number, done?: () => void): void {
  const startVolume = element.volume;
  const startTime = performance.now();
  const step = () => {
    const t = Math.min(1, (performance.now() - startTime) / (seconds * 1000));
    element.volume = startVolume + (target - startVolume) * t;
    if (t < 1) requestAnimationFrame(step);
    else done?.();
  };
  requestAnimationFrame(step);
}
