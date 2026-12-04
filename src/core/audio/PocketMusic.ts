/**
 * Plays one of ORIGIN's boss songs (PocketSongs.ts) as a little drum machine, all made live with Web
 * Audio: a 16-step sequencer with swing, synthesized kick, snare, clap, rim, hats, toms, crash, a driven
 * bass that ducks under the kick, a lead with an echo and a low drone, through a bit crusher for the
 * lo-fi pocket-operator sound (owner, 2026-12-04, log entry 100; every sound is a proposal).
 * Same controls as SoftMusic: start, stop, setLayers (group size), resolve (a reorganize).
 */
import { MAX_LAYERS } from './MusicLayers.js';
import { audibleLayers, hitsAt, noteHz, stepOffset, stepSeconds, VOICE_LAYER, type Hit, type Song, type Voice } from './PocketSongs.js';

const LOOKAHEAD = 0.15;
const TICK_MS = 25;
const LAYER_FADE = 2;

export class PocketMusic {
  private readonly out: GainNode;
  /** Drums, bass (through drive and the kick duck) and lead (with echo) go into the crusher. */
  private readonly drums: GainNode;
  private readonly bass: GainNode;
  private readonly duck: GainNode;
  private readonly lead: GainNode;
  private readonly pad: GainNode;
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
  private drones: { osc: OscillatorNode[]; gain: GainNode; end: number }[] = [];

  constructor(
    private readonly ctx: AudioContext,
    destination: AudioNode,
    readonly song: Song,
    private readonly level = 0.5,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(destination);
    // Lo-fi: a bit crusher (mixed with the clean signal) and a gentle top cut.
    const top = ctx.createBiquadFilter();
    top.type = 'lowpass';
    top.frequency.value = 9000;
    top.connect(this.out);
    const crush = ctx.createWaveShaper();
    crush.curve = steps(song.crushBits);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    const dry = ctx.createGain();
    dry.gain.value = 0.6;
    crush.connect(wet).connect(top);
    dry.connect(top);
    const mix = ctx.createGain();
    mix.connect(crush);
    mix.connect(dry);

    this.drums = ctx.createGain();
    this.drums.gain.value = 0.9;
    this.drums.connect(mix);

    this.duck = ctx.createGain();
    this.duck.connect(mix);
    const drive = ctx.createWaveShaper();
    drive.curve = fuzz(song.drive);
    const bassTone = ctx.createBiquadFilter();
    bassTone.type = 'lowpass';
    bassTone.frequency.value = song.bassCutoff * 2.5;
    this.bass = ctx.createGain();
    this.bass.gain.value = 0.55;
    this.bass.connect(drive).connect(bassTone).connect(this.duck);

    this.lead = ctx.createGain();
    this.lead.gain.value = 0.22;
    this.lead.connect(mix);
    const echo = ctx.createDelay(2);
    echo.delayTime.value = stepSeconds(song) * song.echoSteps;
    const fb = ctx.createGain();
    fb.gain.value = song.echoFeedback;
    const dark = ctx.createBiquadFilter();
    dark.type = 'lowpass';
    dark.frequency.value = 2400;
    this.lead.connect(echo);
    echo.connect(dark).connect(fb).connect(echo);
    dark.connect(mix);

    this.pad = ctx.createGain();
    this.pad.gain.value = 0.16;
    this.pad.connect(mix);

    const into: Record<Voice, AudioNode> = {
      kick: this.drums, snare: this.drums, clap: this.drums, rim: this.drums, hat: this.drums, openHat: this.drums, tom: this.drums, crash: this.drums,
      bass: this.bass, lead: this.lead, drone: this.pad,
    };
    for (const v of Object.keys(into) as Voice[]) {
      const g = ctx.createGain();
      g.gain.value = VOICE_LAYER[v] <= this.layers ? 1 : 0;
      g.connect(into[v]);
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
    for (const [v, g] of this.voiceGain) {
      const on = VOICE_LAYER[v] <= n ? 1 : 0;
      g.gain.cancelScheduledValues(now);
      g.gain.setValueAtTime(g.gain.value, now);
      g.gain.linearRampToValueAtTime(on, now + LAYER_FADE);
    }
  }

  start(): void {
    if (this.timer !== null) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), now);
    this.out.gain.linearRampToValueAtTime(this.level, now + 1.5);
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
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(0, now + 1.2);
    for (const d of this.drones.splice(0)) this.release(d, now, 1.2);
  }

  /** A reorganize: a crash, a deep boom and a chord stab, bigger for bigger groups. */
  resolve(fused: number): void {
    if (!this.playing) return;
    const t = this.ctx.currentTime + 0.03;
    const big = Math.min(1, 0.4 + Math.sqrt(Math.max(0, fused)) / 8);
    this.crash(t, big, this.drums);
    this.kick(t, 1, this.drums, 1.6);
    for (const [i, n] of [0, 7, 12, 15].entries()) if (i < 2 + Math.round(big * 2)) this.tone(this.lead, this.song.leadWave, noteHz(this.song, n, 3), t, 0.9, 0.35 * big, 0.01);
  }

  private schedule(): void {
    const s = this.song;
    const barLen = stepSeconds(s) * 16;
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD) {
      // nextTime is the straight grid; swing pushes every second 16th late.
      const t = this.nextTime + stepOffset(s, this.step) - this.step * stepSeconds(s);
      const now = this.ctx.currentTime;
      const audible = audibleLayers(this.layers, this.fadeUntil, now);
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
    const s = this.song;
    const into = this.voiceGain.get(h.voice)!;
    const len = (h.len ?? 1) * stepSeconds(s);
    switch (h.voice) {
      case 'kick':
        this.kick(t, h.vel, into, s.name === 'mire' ? 1.4 : s.name === 'umbra' ? 1.1 : 0.9);
        this.pump(t, s.name === 'mire' ? 0.75 : s.name === 'bulwark' ? 0.45 : 0.25);
        break;
      case 'snare':
        this.noiseHit(t, h.vel * 0.7, into, 'bandpass', s.name === 'mire' ? 1300 : 1900, 0.7, s.name === 'mire' ? 0.28 : 0.16);
        this.tone(into, 'triangle', s.name === 'mire' ? 150 : 190, t, 0.1, h.vel * 0.45, 0.002);
        break;
      case 'clap':
        for (let k = 0; k < 3; k++) this.noiseHit(t + k * 0.011, h.vel * 0.55, into, 'bandpass', 1200, 1.2, k < 2 ? 0.012 : 0.16);
        break;
      case 'rim':
        this.tone(into, 'square', 1700, t, 0.03, h.vel * 0.18, 0.001);
        this.noiseHit(t, h.vel * 0.3, into, 'bandpass', 3200, 2, 0.025);
        break;
      case 'hat':
        this.noiseHit(t, h.vel * 0.35, into, 'highpass', 7000, 0.7, 0.04);
        break;
      case 'openHat':
        this.noiseHit(t, h.vel * 0.3, into, 'highpass', 6500, 0.7, 0.26);
        break;
      case 'tom': {
        const o = this.ctx.createOscillator();
        const g = this.env(into, t, 0.003, 0.25, h.vel * 0.6);
        o.frequency.setValueAtTime(200, t);
        o.frequency.exponentialRampToValueAtTime(85, t + 0.22);
        o.connect(g);
        o.start(t);
        o.stop(t + 0.3);
        break;
      }
      case 'crash':
        this.crash(t, h.vel, into);
        break;
      case 'bass': {
        const f = noteHz(s, h.note ?? 0, 1);
        this.tone(into, s.bassWave, f, t, len * 0.92, h.vel * 0.5, 0.004, s.bassCutoff);
        // A sub an octave down for weight (heaviest in the Mire).
        this.tone(into, 'sine', f / 2, t, len * 0.92, h.vel * (s.name === 'mire' ? 0.6 : 0.3), 0.004);
        break;
      }
      case 'lead': {
        const f = noteHz(s, h.note ?? 0, 2);
        const tail = s.name === 'umbra' ? len * 1.6 : len * 0.7;
        this.tone(into, s.leadWave, f, t, tail, h.vel * 0.5, s.name === 'umbra' ? 0.04 : 0.003);
        if (s.name === 'umbra') this.tone(into, 'sine', f * Math.pow(2, 14 / 1200), t, tail, h.vel * 0.3, 0.05);
        break;
      }
      case 'drone': {
        const f = noteHz(s, h.note ?? 0, 1);
        const gain = this.ctx.createGain();
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.35 * h.vel, t + 2.5);
        gain.connect(into);
        const osc = [f, f * 1.5].map((hz, i) => {
          const o = this.ctx.createOscillator();
          o.type = 'triangle';
          o.frequency.value = hz;
          o.detune.value = i ? 4 : -4;
          o.connect(gain);
          o.start(t);
          return o;
        });
        const d = { osc, gain, end: t + len };
        this.drones = this.drones.filter((o) => o.end > this.ctx.currentTime);
        this.drones.push(d);
        this.release(d, t + len - 2, 2);
        break;
      }
    }
  }

  private release(d: { osc: OscillatorNode[]; gain: GainNode }, t: number, seconds: number): void {
    const at = Math.max(t, this.ctx.currentTime);
    d.gain.gain.cancelScheduledValues(at);
    d.gain.gain.setValueAtTime(Math.max(0.0001, d.gain.gain.value), at);
    d.gain.gain.linearRampToValueAtTime(0.0001, at + seconds);
    for (const o of d.osc) o.stop(at + seconds + 0.05);
  }

  /** An envelope: up in `attack`, down to silence by `length`. */
  private env(into: AudioNode, t: number, attack: number, length: number, peak: number): GainNode {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + Math.max(attack + 0.01, length));
    g.connect(into);
    return g;
  }

  private tone(into: AudioNode, type: OscillatorType, hz: number, t: number, length: number, peak: number, attack: number, cutoff?: number): void {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = hz;
    const g = this.env(into, t, attack, length, peak);
    if (cutoff) {
      const f = this.ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.Q.value = 4;
      f.frequency.setValueAtTime(cutoff * 3, t);
      f.frequency.exponentialRampToValueAtTime(cutoff, t + Math.min(0.15, length));
      o.connect(f).connect(g);
    } else o.connect(g);
    o.start(t);
    o.stop(t + length + 0.05);
  }

  private kick(t: number, vel: number, into: AudioNode, weight: number): void {
    const o = this.ctx.createOscillator();
    const g = this.env(into, t, 0.002, 0.28 * weight, vel);
    o.frequency.setValueAtTime(110 + 60 / weight, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.1 * weight);
    o.connect(g);
    o.start(t);
    o.stop(t + 0.35 * weight);
    this.noiseHit(t, vel * 0.25, into, 'highpass', 3000, 0.7, 0.008);
  }

  /** The bass ducks under the kick and swells back: the thump. */
  private pump(t: number, depth: number): void {
    const g = this.duck.gain;
    const back = stepSeconds(this.song) * 2.5;
    g.cancelScheduledValues(t);
    g.setValueAtTime(1 - depth, t);
    g.linearRampToValueAtTime(1, t + back);
  }

  private crash(t: number, vel: number, into: AudioNode): void {
    this.noiseHit(t, vel * 0.35, into, 'highpass', 4500, 0.5, 1.4);
    this.noiseHit(t, vel * 0.2, into, 'bandpass', 8000, 3, 0.9);
  }

  private noiseHit(t: number, vel: number, into: AudioNode, type: BiquadFilterType, hz: number, q: number, length: number): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    const g = this.env(into, t, 0.001, length, vel);
    src.connect(f).connect(g);
    const offset = Math.random() * 0.5;
    src.start(t, offset);
    src.stop(t + length + 0.05);
  }
}

/** A staircase: `bits` of resolution, for the crunch. */
function steps(bits: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const levels = 2 ** bits / 2;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.round(x * levels) / levels;
  }
  return c;
}

/** Soft clipping, harder as `amount` goes to 1. */
function fuzz(amount: number): Float32Array<ArrayBuffer> {
  const n = 1024;
  const k = 1 + amount * 12;
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = Math.tanh(k * x) / Math.tanh(k);
  }
  return c;
}
