/**
 * Plays one of ORIGIN's boss songs (PocketSongs.ts) as a little drum machine and synth, all made live
 * with Web Audio (no samples). Owner round 2 (2026-12-04, log entry 101): in the manner of the pocket
 * operator "tonic": clean, punchy, slightly tonal drums (a pitched body plus a little filtered noise),
 * synth pad, bass, melody and plucked arpeggio, a soft room and a gentle compressor. No bit crusher and no
 * distortion; noise is kept quiet and filtered so nothing sounds scratchy. Every sound is a proposal.
 * Same controls as SoftMusic: start, stop, setLayers (group size), resolve (a reorganize).
 */
import { MAX_LAYERS } from './MusicLayers.js';
import { audibleLayers, hitHz, hitsAt, layerVolume, noteHz, stepOffset, stepSeconds, VOICE_LAYER, type Hit, type Song, type Voice } from './PocketSongs.js';

const LOOKAHEAD = 0.15;
const TICK_MS = 25;
const LAYER_FADE = 2.5;

export class PocketMusic {
  private readonly out: GainNode;
  /** The whole song's volume by layers (calm at the start). */
  private readonly body: GainNode;
  private readonly drums: GainNode;
  /** Bass and pad dip under the kick and swell back: the thump. */
  private readonly duck: GainNode;
  private readonly synth: GainNode;
  /** Melody and arpeggio go through the echo too. */
  private readonly echoIn: GainNode;
  /** The soft room (a short generated reverb). */
  private readonly room: GainNode;
  /** One volume per voice, so a layer fades in and out instead of switching. */
  private readonly voiceGain = new Map<Voice, GainNode>();
  private readonly noise: AudioBuffer;
  private timer: number | null = null;
  private nextTime = 0;
  private bar = 0;
  private step = 0;
  private layers = 1;
  /** When each layer finished fading out (its notes are scheduled until then). */
  private readonly fadeUntil: number[] = [];

  constructor(
    private readonly ctx: AudioContext,
    destination: AudioNode,
    readonly song: Song,
    private readonly level = 0.5,
    /** Parts muted in the lab's music dissector (shared with the AudioManager). */
    private readonly muted: ReadonlySet<Voice> = new Set(),
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(destination);

    // Master: a gentle compressor and a soft top cut, so nothing pokes out or hisses.
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.knee.value = 12;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    const top = ctx.createBiquadFilter();
    top.type = 'lowpass';
    top.frequency.value = 10000;
    top.Q.value = 0.5;
    comp.connect(top).connect(this.out);

    this.body = ctx.createGain();
    this.body.gain.value = layerVolume(this.layers);
    this.body.connect(comp);

    const verb = ctx.createConvolver();
    verb.buffer = roomImpulse(ctx, 2.2);
    this.room = ctx.createGain();
    const roomOut = ctx.createGain();
    roomOut.gain.value = 0.22;
    this.room.connect(verb).connect(roomOut).connect(this.body);

    this.drums = ctx.createGain();
    this.drums.gain.value = 0.8 * (song.drumLevel ?? 1);
    if (song.crunch) {
      // Crunch: a soft drive on the drum bus (Glowtide).
      const drive = ctx.createWaveShaper();
      drive.curve = driveCurve(1 + song.crunch * 4);
      drive.oversample = '2x';
      this.drums.connect(drive).connect(this.body);
    } else this.drums.connect(this.body);

    this.duck = ctx.createGain();
    this.duck.connect(this.body);
    this.synth = ctx.createGain();
    this.synth.gain.value = 0.7;
    this.synth.connect(this.body);

    this.echoIn = ctx.createGain();
    const echo = ctx.createDelay(2);
    echo.delayTime.value = stepSeconds(song) * song.echoSteps;
    const fb = ctx.createGain();
    fb.gain.value = song.echoFeedback;
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 2200;
    const echoOut = ctx.createGain();
    echoOut.gain.value = 0.45;
    this.echoIn.connect(echo);
    echo.connect(soft).connect(fb).connect(echo);
    soft.connect(echoOut).connect(this.body);
    echoOut.connect(this.room);

    const into: Record<Voice, AudioNode> = {
      kick: this.drums, snare: this.drums, clap: this.drums, rim: this.drums, hat: this.drums, openHat: this.drums, tom: this.drums, perc: this.drums,
      bass: this.duck, pad: this.duck, lead: this.synth, pluck: this.synth,
    };
    // How much of each voice goes to the room and the echo.
    const roomSend: Partial<Record<Voice, number>> = { snare: 0.3, clap: 0.35, rim: 0.4, perc: 0.5, tom: 0.3, pad: 0.6, lead: 0.5, pluck: 0.45, openHat: 0.2 };
    const echoSend: Partial<Record<Voice, number>> = { lead: 0.5, pluck: 0.6, perc: song.name === 'umbra' || song.name === 'alone' || song.swamp ? 0.5 : 0.25, hat: song.swamp ? 0.35 : 0 };
    for (const v of Object.keys(into) as Voice[]) {
      const g = ctx.createGain();
      g.gain.value = VOICE_LAYER[v] <= this.layers ? 1 : 0;
      g.connect(into[v]);
      for (const [map, bus] of [[roomSend, this.room], [echoSend, this.echoIn]] as const) {
        const amount = map[v];
        if (!amount) continue;
        const send = ctx.createGain();
        send.gain.value = amount;
        g.connect(send).connect(bus);
      }
      this.voiceGain.set(v, g);
    }

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  get playing(): boolean {
    return this.timer !== null;
  }

  setLayers(n: number): void {
    n = Math.max(0, Math.min(MAX_LAYERS, Math.round(n)));
    if (n === this.layers) return;
    const now = this.ctx.currentTime;
    for (let l = n + 1; l <= this.layers; l++) this.fadeUntil[l] = now + LAYER_FADE;
    this.layers = n;
    for (const [v, g] of this.voiceGain) ramp(g.gain, now, VOICE_LAYER[v] <= n ? 1 : 0, LAYER_FADE);
    ramp(this.body.gain, now, layerVolume(n), LAYER_FADE * 2);
  }

  start(): void {
    if (this.timer !== null) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), now);
    this.out.gain.linearRampToValueAtTime(this.level, now + 2.5);
    this.nextTime = now + 0.1;
    this.bar = 0;
    this.step = 0;
    this.timer = window.setInterval(() => this.schedule(), TICK_MS);
    this.schedule();
  }

  stop(): void {
    if (this.timer === null) return;
    window.clearInterval(this.timer);
    this.timer = null;
    ramp(this.out.gain, this.ctx.currentTime, 0, 1.5);
  }

  /** A reorganize: a deep soft boom and a bell chord of the bar's chord, bigger for bigger groups. */
  resolve(fused: number): void {
    if (!this.playing) return;
    const t = this.ctx.currentTime + 0.03;
    const big = Math.min(1, 0.4 + Math.sqrt(Math.max(0, fused)) / 8);
    const s = this.song;
    this.kick(t, 0.8 * big, this.drums, 1.5);
    const chord = s.chords[this.bar % s.chords.length]!;
    const notes = chord.slice(0, 2 + Math.round(big * 2));
    for (const [i, n] of notes.entries()) this.bell(this.synth, noteHz(s, n, 3), t + i * 0.06, 2.2, 0.12 * big, 2);
  }

  private schedule(): void {
    const s = this.song;
    const barLen = stepSeconds(s) * 16;
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD) {
      // nextTime is the straight grid; swing pushes every second 16th late.
      const t = this.nextTime + stepOffset(s, this.step) - this.step * stepSeconds(s);
      const audible = audibleLayers(this.layers, this.fadeUntil, this.ctx.currentTime);
      for (const h of hitsAt(s, this.bar, this.step, audible)) this.play(h, t);
      this.step++;
      if (this.step === 16) {
        this.step = 0;
        this.bar++;
      }
      this.nextTime += barLen / 16;
    }
  }

  private play(h: Hit, t: number): void {
    if (this.muted.has(h.voice)) return;
    const s = this.song;
    const into = this.voiceGain.get(h.voice)!;
    const len = (h.len ?? 1) * stepSeconds(s);
    const hz = hitHz(s, h);
    switch (h.voice) {
      case 'kick':
        this.kick(t, h.vel, into, s.kickWeight);
        if (s.crunch) this.noiseHit(t, h.vel * 0.08 * s.crunch, into, 'bandpass', 2600, 0.8, 0.03);
        this.pump(t);
        break;
      case 'snare':
        this.drum(into, t, 185, 0.5, 0.12, h.vel * 0.5);
        this.noiseHit(t, h.vel * 0.16, into, 'bandpass', 2400, 0.9, 0.13);
        break;
      case 'clap':
        if (s.swamp) {
          // A metal slam with a little wet slap under it.
          this.bell(into, 118, t, 0.32, h.vel * 0.18, 1.41, 3);
          this.drum(into, t, 150, 0.5, 0.16, h.vel * 0.32);
          this.noiseHit(t, h.vel * 0.07, into, 'bandpass', 650, 1.8, 0.09);
          break;
        }
        if (s.metal) {
          // A metal slam: an inharmonic struck plate over a dull thud.
          this.bell(into, 118, t, 0.32, h.vel * 0.2, 1.41, 3);
          this.drum(into, t, 150, 0.5, 0.16, h.vel * 0.35);
          break;
        }
        if (s.crunch) this.noiseHit(t, h.vel * 0.1 * s.crunch, into, 'highpass', 3000, 0.7, 0.08);
        for (let k = 0; k < 3; k++) this.noiseHit(t + k * 0.012, h.vel * (k < 2 ? 0.12 : 0.2), into, 'bandpass', 1400, 1.4, k < 2 ? 0.012 : 0.14);
        this.drum(into, t, 420, 0.7, 0.05, h.vel * 0.12);
        break;
      case 'rim':
        if (s.swamp) {
          // A clank: a short metallic FM strike.
          this.bell(into, 220, t, 0.12, h.vel * 0.13, s.percRatio, 4);
          break;
        }
        // A woody click: two short pitched partials.
        this.drum(into, t, 820, 0.95, 0.045, h.vel * 0.22);
        this.drum(into, t, 1640, 0.95, 0.025, h.vel * 0.08);
        break;
      case 'hat':
        if (s.swamp && h.vel > 0.4) {
          // A full hit is a clockwork tick (industrial); a soft one a drip.
          this.drum(into, t, 3100, 0.1, 0.018, h.vel * 0.06);
          this.drum(into, t, 4700, 0.1, 0.012, h.vel * 0.03);
          break;
        }
        if (s.swamp) {
          // A drip: a short sine that jumps up in pitch, like a drop hitting water.
          this.blip(into, t, 900 + 500 * ((this.step * 7 + this.bar * 3) % 5) / 4, 2.6, 0.06, h.vel * 0.09);
          break;
        }
        if (s.metal) {
          // A clockwork tick: two short high pitched clicks, no noise.
          this.drum(into, t, 3100, 0.1, 0.018, h.vel * 0.06);
          this.drum(into, t, 4700, 0.1, 0.012, h.vel * 0.03);
          break;
        }
        this.noiseHit(t, h.vel * 0.07, into, 'highpass', 7500, 0.6, 0.035);
        break;
      case 'openHat':
        if (s.swamp) {
          // Marsh hiss: dark, slow noise, quiet.
          this.noiseHit(t, h.vel * 0.04, into, 'bandpass', 1100, 2.5, 0.3); // a soft piston hiss (round 2: less marsh)
          break;
        }
        if (s.metal) {
          // A soft piston hiss: low, narrow noise, quiet.
          this.noiseHit(t, h.vel * 0.05, into, 'bandpass', 1100, 2.5, 0.3);
          break;
        }
        this.noiseHit(t, h.vel * 0.05, into, 'highpass', 7000, 0.6, 0.2);
        break;
      case 'tom':
        if (s.swamp) this.blip(into, t, hz * 4, 1.8, 0.12, h.vel * 0.12); // a big sinking bubble
        else this.drum(into, t, hz, 0.6, 0.28, h.vel * 0.45);
        break;
      case 'perc':
        if (s.swamp) {
          // A bubble: a rounder blip that rises, and a smaller one just after.
          this.blip(into, t, hz, 2, 0.09, h.vel * 0.12);
          this.blip(into, t + 0.035, hz * 1.5, 1.7, 0.06, h.vel * 0.05);
          break;
        }
        if (s.metal) this.bell(into, hz, t, 0.12, h.vel * 0.13, s.percRatio, 4);
        else this.bell(into, hz, t, 0.18, h.vel * 0.16, s.percRatio);
        break;
      case 'bass':
        if (s.swamp) {
          // A wobbling, gurgling bass: a resonant filter that opens and closes a few times per beat.
          this.wobble(into, hz, t, len * 0.95, h.vel * 0.3);
          this.synthNote(into, 'sine', hz / 2, t, len * 0.9, h.vel * 0.4 * s.subWeight, 0.01, 0.1);
          break;
        }
        this.synthNote(into, s.bassWave, hz, t, len * 0.9, h.vel * 0.32, 0.008, 0.08, s.bassCutoff, 2);
        this.synthNote(into, 'sine', hz / 2, t, len * 0.9, h.vel * 0.4 * s.subWeight, 0.008, 0.08);
        break;
      case 'pad': {
        const attack = Math.min(1.2, len * 0.3);
        for (const detune of [-7, 7]) this.synthNote(into, 'sawtooth', hz, t, len, h.vel * 0.035, attack, 1.2, s.padCutoff, 0, detune);
        break;
      }
      case 'lead':
        if (s.lead === 'bell') this.bell(into, hz, t, len * 1.5 + 0.4, h.vel * 0.13, 3.5, 0.9);
        else if (s.lead === 'toy') {
          // A toy piano: a struck tine (FM, a bright partial dying fast) a little out of tune, plus a soft octave.
          const off = 1 + (Math.random() - 0.5) * 0.012;
          this.bell(into, hz * off, t, len * 0.8 + 1.1, h.vel * 0.15, 4, 1.3);
          this.bell(into, hz * 2 * off, t, 0.35, h.vel * 0.035, 1, 0.4);
        }
        else if (s.lead === 'piano') {
          // A soft piano: a struck string (FM with a gentle harmonic ratio, bright at the hammer, mellowing) and a
          // quieter octave, a long natural decay.
          // Warmer (owner 2026-12-09): a gentler hammer (lower FM index), no bright third partial, and a soft
          // filtered body under it.
          this.bell(into, hz, t, len * 0.9 + 1.6, h.vel * 0.13, 1, 0.55);
          this.bell(into, hz * 2, t, 0.7, h.vel * 0.025, 1, 0.3);
          this.synthNote(into, 'triangle', hz, t, len * 0.6 + 0.4, h.vel * 0.07, 0.01, 0.9, 900);
        }
        else if (s.lead === 'warm') {
          // Warm (Glowtide, owner 2026-12-09): the soft lead without its square edge, through a low filter, eased in.
          this.synthNote(into, 'triangle', hz, t, len * 0.95, h.vel * 0.17, 0.05, 0.35, 1300, 0, 0, true);
          this.synthNote(into, 'sine', hz / 2, t, len * 0.95, h.vel * 0.06, 0.06, 0.35);
        }
        else if (s.lead === 'sick') {
          // Sickly: two voices a little out of tune with each other, scooping up into the note, with a slow wide wobble.
          for (const cents of [-16, 14]) this.scoop(into, cents < 0 ? 'triangle' : 'sine', hz, t, len * 0.95, h.vel * (cents < 0 ? 0.13 : 0.1), cents);
        }
        else {
          this.synthNote(into, 'triangle', hz, t, len * 0.95, h.vel * 0.16, 0.02, 0.25, undefined, 0, 0, true);
          this.synthNote(into, 'square', hz, t, len * 0.95, h.vel * 0.035, 0.02, 0.25, 1800, 0, 4, true);
        }
        break;
      case 'pluck':
        this.synthNote(into, 'sawtooth', hz, t, 0.03, h.vel * 0.06, 0.003, 0.3, 2600, 0, 0, false, 350);
        break;
    }
  }

  /**
   * A synth note: oscillator (optionally detuned, with delayed vibrato), through an optional lowpass,
   * held for `length`, released over `release`. `sweepTo` makes the filter close quickly (a pluck).
   */
  private synthNote(
    into: AudioNode, type: OscillatorType, hz: number, t: number, length: number, peak: number,
    attack: number, release: number, cutoff?: number, q = 0, detune = 0, vibrato = false, sweepTo?: number,
  ): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    o.detune.value = detune;
    const g = ctx.createGain();
    const hold = Math.max(attack, length);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + hold + release);
    g.connect(into);
    let src: AudioNode = o;
    if (cutoff) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = q;
      f.frequency.setValueAtTime(cutoff, t);
      if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + 0.25);
      src.connect(f);
      src = f;
    }
    src.connect(g);
    if (vibrato && hold > 0.3) {
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 5;
      const depth = ctx.createGain();
      depth.gain.setValueAtTime(0, t);
      depth.gain.linearRampToValueAtTime(12, t + Math.min(0.8, hold));
      lfo.connect(depth).connect(o.detune);
      lfo.start(t);
      lfo.stop(t + hold + release + 0.05);
    }
    o.start(t);
    o.stop(t + hold + release + 0.05);
  }

  /** A pitched blip that jumps from `hz` to `hz * rise` (a drip or a bubble). */
  private blip(into: AudioNode, t: number, hz: number, rise: number, length: number, peak: number): void {
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(hz * rise, t + length * 0.7);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(into);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  /** The Mire's bass: a saw through a resonant lowpass whose cutoff an LFO swings (synced to the beat), so it gurgles. */
  private wobble(into: AudioNode, hz: number, t: number, length: number, peak: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = hz;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.Q.value = 5; // round 2: less gurgle
    f.frequency.value = this.song.bassCutoff * 1.6;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = (this.song.bpm / 60) * 1.5; // three wobbles every two beats
    const depth = ctx.createGain();
    depth.gain.value = this.song.bassCutoff * 0.9;
    lfo.connect(depth).connect(f.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.015);
    g.gain.setValueAtTime(peak, t + length);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length + 0.12);
    o.connect(f).connect(g).connect(into);
    for (const x of [o, lfo]) {
      x.start(t);
      x.stop(t + length + 0.2);
    }
  }

  /** A sickly melody voice: starts a semitone and a half under the note and slides up into it, then wobbles slowly. */
  private scoop(into: AudioNode, type: OscillatorType, hz: number, t: number, length: number, peak: number, cents: number): void {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.detune.value = cents;
    o.frequency.setValueAtTime(hz * Math.pow(2, -1.5 / 12), t);
    o.frequency.exponentialRampToValueAtTime(hz, t + 0.14);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 3.2;
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(22, t + Math.min(0.9, length));
    lfo.connect(depth).connect(o.detune);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 2200; // round 2: brighter
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.05);
    g.gain.setValueAtTime(peak, t + Math.max(0.05, length));
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(0.05, length) + 0.35);
    o.connect(f).connect(g).connect(into);
    for (const x of [o, lfo]) {
      x.start(t);
      x.stop(t + length + 0.45);
    }
  }

  /** A two-operator FM bell or tonal blip: a sine whose tone is shaped by a sine at `ratio` times it. */
  private bell(into: AudioNode, hz: number, t: number, length: number, peak: number, ratio: number, index = 1.5): void {
    const ctx = this.ctx;
    const car = ctx.createOscillator();
    car.frequency.value = hz;
    const mod = ctx.createOscillator();
    mod.frequency.value = hz * ratio;
    const amt = ctx.createGain();
    amt.gain.setValueAtTime(hz * index, t);
    amt.gain.exponentialRampToValueAtTime(hz * 0.05, t + length * 0.6);
    mod.connect(amt).connect(car.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    car.connect(g).connect(into);
    for (const o of [car, mod]) {
      o.start(t);
      o.stop(t + length + 0.05);
    }
  }

  /** A pitched drum body (tonic style): a sine that drops from `hz` by `bend` (0..1) and decays. */
  private drum(into: AudioNode, t: number, hz: number, bend: number, length: number, peak: number): void {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(hz * 1.6, t);
    o.frequency.exponentialRampToValueAtTime(hz * (1 - bend * 0.5), t + length * 0.5);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    o.connect(g).connect(into);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  private kick(t: number, vel: number, into: AudioNode, weight: number): void {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.07 * weight);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel * 0.9, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.38 * weight);
    o.connect(g).connect(into);
    o.start(t);
    o.stop(t + 0.4 * weight + 0.05);
    // A soft click for definition (a short pitched tick, not noise).
    this.drum(into, t, 900, 0.8, 0.012, vel * 0.08);
  }

  private pump(t: number): void {
    const g = this.duck.gain;
    const depth = this.song.pump;
    g.cancelScheduledValues(t);
    g.setValueAtTime(1 - depth, t);
    g.linearRampToValueAtTime(1, t + stepSeconds(this.song) * 3);
  }

  private noiseHit(t: number, vel: number, into: AudioNode, type: BiquadFilterType, hz: number, q: number, length: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    // Tame the very top so hats shimmer instead of scratching.
    const tame = this.ctx.createBiquadFilter();
    tame.type = 'lowpass';
    tame.frequency.value = 11000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vel, t + 0.001);
    g.gain.exponentialRampToValueAtTime(0.0001, t + length);
    src.connect(f).connect(tame).connect(g).connect(into);
    src.start(t, Math.random() * 0.5);
    src.stop(t + length + 0.05);
  }
}

/** A soft-clip curve for the drive: tanh, scaled so the level stays about the same. */
function driveCurve(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const c = new Float32Array(n);
  const norm = Math.tanh(amount);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(x * amount) / norm;
  }
  return c;
}

function ramp(p: AudioParam, now: number, to: number, seconds: number): void {
  p.cancelScheduledValues(now);
  p.setValueAtTime(p.value, now);
  p.linearRampToValueAtTime(to, now + seconds);
}

/** A soft room: decaying, darkening noise in stereo. */
function roomImpulse(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const n = Math.floor(ctx.sampleRate * seconds);
  const buf = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const x = i / n;
      lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.4 * x);
      d[i] = lp * Math.pow(1 - x, 3);
    }
  }
  return buf;
}
