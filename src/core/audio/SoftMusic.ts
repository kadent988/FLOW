/**
 * Placeholder background music, made live with Web Audio (owner, 2026-12-02: "simple soft
 * microtonal music"; the owner will write the final music, so this is a stand-in).
 *
 * A slow drone of two or three soft sine tones that beat gently against each other, and sparse
 * plucked notes wandering a scale of quarter tones (24 steps per octave): neutral seconds, thirds,
 * sixths and sevenths that sit between major and minor. Everything goes through a soft low-pass
 * and a feedback echo, so it stays quiet and blurry under the sound effects.
 *
 * ORIGIN 0.8 (music driven by group size; layers in MusicLayers.ts, proposals): the music is built in
 * layers that come and go with the number of duplicates. 0 = the drone alone; 1 = the wandering notes;
 * 2 = a low pulse; 3 = a high shimmer; 4 = a warm pad; 5 = a bell melody. Each layer has its own volume,
 * which fades in and out, and its notes are only scheduled while it is on. A reorganize resolves into
 * one full chord (`resolve`). Other stages hear layer 1 (the music as it was).
 */
import { MAX_LAYERS } from './MusicLayers.js';

/** Scale degrees in 24-EDO steps (quarter tones): 0, 150, 350, 500, 700, 850, 1050 cents. */
const SCALE = [0, 3, 7, 10, 14, 17, 21];
const BASE_HZ = 98;
const BEAT = 1.25;
/** Volume of each layer when on (layer 0, the drone, is always on), and how long a layer fades. */
const LAYER_LEVEL = [1, 1, 0.9, 0.8, 0.85, 0.8];
const LAYER_FADE = 2.5;

export class SoftMusic {
  private readonly out: GainNode;
  private readonly bus: GainNode;
  private readonly layerGain: GainNode[] = [];
  private timer: number | null = null;
  private nextTime = 0;
  private beat = 0;
  private degree = 3;
  private root = 0;
  /** The extra (third) drone step this cycle, shared by the pad so they agree. */
  private colour = 7;
  private layers = 1;
  private droneVoices: { osc: OscillatorNode; gain: GainNode }[] = [];
  private padVoices: { osc: OscillatorNode; gain: GainNode }[] = [];

  constructor(
    private readonly ctx: AudioContext,
    destination: AudioNode,
    private readonly level = 0.5,
  ) {
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.connect(destination);
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 1500;
    lowpass.Q.value = 0.3;
    lowpass.connect(this.out);
    // A soft echo: the dry sound plus delayed, darker repeats.
    const delay = ctx.createDelay(2);
    delay.delayTime.value = BEAT * 0.75;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.38;
    const wet = ctx.createGain();
    wet.gain.value = 0.45;
    delay.connect(feedback).connect(delay);
    delay.connect(wet).connect(lowpass);
    this.bus = ctx.createGain();
    this.bus.connect(lowpass);
    this.bus.connect(delay);
    for (let i = 0; i <= MAX_LAYERS; i++) {
      const g = ctx.createGain();
      g.gain.value = i <= this.layers ? (LAYER_LEVEL[i] ?? 1) : 0;
      g.connect(this.bus);
      this.layerGain.push(g);
    }
  }

  get playing(): boolean {
    return this.timer !== null;
  }

  get layerCount(): number {
    return this.layers;
  }

  /** How many layers play (0..5). Layers fade in and out; their notes stop being scheduled once off. */
  setLayers(n: number): void {
    n = Math.max(0, Math.min(MAX_LAYERS, Math.round(n)));
    if (n === this.layers) return;
    const now = this.ctx.currentTime;
    const was = this.layers;
    this.layers = n;
    for (let i = 1; i <= MAX_LAYERS; i++) {
      const g = this.layerGain[i]!.gain;
      const on = i <= n;
      if (on === i <= was) continue;
      g.cancelScheduledValues(now);
      g.setValueAtTime(Math.max(0.0001, g.value), now);
      g.linearRampToValueAtTime(on ? (LAYER_LEVEL[i] ?? 1) : 0.0001, now + LAYER_FADE);
    }
    // The pad is a held chord: start it now rather than at the next drone change.
    if (n >= 4 && was < 4 && this.playing) this.startPad(now + 0.05);
    if (n < 4 && was >= 4) this.releasePad(now + LAYER_FADE, 0.5);
  }

  start(): void {
    if (this.timer !== null) return;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(Math.max(0.0001, this.out.gain.value), now);
    this.out.gain.linearRampToValueAtTime(this.level, now + 3);
    this.nextTime = now + 0.2;
    this.timer = window.setInterval(() => this.schedule(), 200);
    this.schedule();
  }

  stop(): void {
    if (this.timer === null) return;
    window.clearInterval(this.timer);
    this.timer = null;
    const now = this.ctx.currentTime;
    this.out.gain.cancelScheduledValues(now);
    this.out.gain.setValueAtTime(this.out.gain.value, now);
    this.out.gain.linearRampToValueAtTime(0, now + 1.5);
    this.releaseDrone(now, 1.5);
    this.releasePad(now, 1.5);
  }

  /**
   * A reorganize: the group becomes one cell, and the music resolves into one full chord that swells
   * and dies away; the bigger the group fused, the more of the chord sounds.
   */
  resolve(fused: number): void {
    if (!this.playing) return;
    const t = this.ctx.currentTime + 0.05;
    // Root, neutral third, fifth, neutral seventh, then the same an octave up: more of them for bigger groups.
    const chord = [0, 7, 14, 21, 24, 31, 38];
    const n = Math.min(chord.length, 3 + Math.floor(Math.sqrt(Math.max(0, fused))));
    for (let i = 0; i < n; i++) {
      const f = this.hz(chord[i]! + this.root, 1);
      this.tone(this.bus, f, t + i * 0.06, 0.9, 6, 0.03, 'sine', [-4, 5]);
    }
  }

  private hz(step: number, octave: number): number {
    return BASE_HZ * Math.pow(2, octave + step / 24);
  }

  private schedule(): void {
    while (this.nextTime < this.ctx.currentTime + 0.8) {
      const t = this.nextTime;
      if (this.beat % 16 === 0) this.changeDrone(t);
      const L = this.layers;
      // Layer 1: sparse notes, about every other beat, sometimes a pair, wandering a step or two at a time.
      // Denser with the pad (layer 4) in.
      if (L >= 1 && Math.random() < (L >= 4 ? 0.65 : 0.5)) {
        this.degree = Math.max(0, Math.min(SCALE.length * 2 - 1, this.degree + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]!));
        this.pluck(t + Math.random() * 0.08, this.degree);
        if (Math.random() < 0.2) this.pluck(t + BEAT * 0.5, Math.max(0, this.degree - 2));
      }
      // Layer 2: a soft low pulse on the root, every other beat, a fifth now and then.
      if (L >= 2 && this.beat % 2 === 0) {
        const step = this.beat % 8 === 6 ? 14 : 0;
        this.tone(this.layerGain[2]!, this.hz(step + this.root, -1), t, 0.03, 1.6, 0.06, 'triangle', [0]);
      }
      // Layer 3: a high shimmer, two quick quiet notes a beat from the drone's chord.
      if (L >= 3) {
        const tones = [0, 14, this.colour, 24];
        for (let k = 0; k < 2; k++) {
          if (Math.random() < 0.25) continue;
          const step = tones[Math.floor(Math.random() * tones.length)]!;
          this.tone(this.layerGain[3]!, this.hz(step + this.root, 2), t + k * BEAT * 0.5, 0.02, 1.2, 0.016, 'sine', [-6, 6]);
        }
      }
      // Layer 5: a bell melody, a long note every four beats, high and clear.
      if (L >= 5 && this.beat % 4 === 2) {
        const melody = [24, 21, 17, 21, 14, 17, 21, 24];
        const step = melody[(this.beat / 4) % melody.length | 0]!;
        this.tone(this.layerGain[5]!, this.hz(step + this.root, 2), t, 0.01, 4.5, 0.024, 'triangle', [0, 7]);
      }
      this.beat++;
      this.nextTime += BEAT;
    }
  }

  private noteHz(degree: number): number {
    const octave = 1 + Math.floor(degree / SCALE.length);
    return this.hz(SCALE[degree % SCALE.length]! + this.root, octave);
  }

  /** One note: a few oscillators (detuned by `cents`) with a quick rise and a long fall. */
  private tone(to: AudioNode, f: number, t: number, attack: number, length: number, peak: number, type: OscillatorType, cents: number[]): void {
    const ctx = this.ctx;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(peak, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + length);
    gain.connect(to);
    for (const c of cents) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f * Math.pow(2, c / 1200);
      osc.connect(gain);
      osc.start(t);
      osc.stop(t + length + 0.1);
    }
  }

  private pluck(t: number, degree: number): void {
    // Two sines a few cents apart, for a soft shimmer.
    this.tone(this.layerGain[1]!, this.noteHz(degree), t, 0.05, 3, 0.05, 'sine', [-3, 4]);
  }

  private changeDrone(t: number): void {
    // The root drifts between a few calm centres now and then.
    if (this.beat > 0 && Math.random() < 0.4) this.root = [0, 0, 10, 14, -4][Math.floor(Math.random() * 5)]!;
    this.colour = Math.random() < 0.5 ? 7 : 17;
    this.releaseDrone(t, 4);
    const ctx = this.ctx;
    for (const [i, step] of [0, 14, this.colour].entries()) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = this.hz(step + this.root, 0) * Math.pow(2, ((i - 1) * 2) / 1200);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.035 : 0.022, t + 5);
      osc.connect(gain).connect(this.layerGain[0]!);
      osc.start(t);
      this.droneVoices.push({ osc, gain });
    }
    if (this.layers >= 4) {
      this.releasePad(t, 4);
      this.startPad(t);
    }
  }

  /** Layer 4: a warm held chord an octave above the drone, slowly swelling (follows the drone's changes). */
  private startPad(t: number): void {
    const ctx = this.ctx;
    for (const [i, step] of [0, this.colour, 14, 21].entries()) {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = this.hz(step + this.root, 1) * Math.pow(2, ((i % 2 ? 1 : -1) * 3) / 1200);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(0.013, t + 4);
      osc.connect(gain).connect(this.layerGain[4]!);
      osc.start(t);
      this.padVoices.push({ osc, gain });
    }
  }

  private releasePad(t: number, seconds: number): void {
    for (const v of this.padVoices) {
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setValueAtTime(v.gain.gain.value || 0.01, t);
      v.gain.gain.linearRampToValueAtTime(0.0001, t + seconds);
      v.osc.stop(t + seconds + 0.1);
    }
    this.padVoices = [];
  }

  private releaseDrone(t: number, seconds: number): void {
    for (const v of this.droneVoices) {
      v.gain.gain.cancelScheduledValues(t);
      v.gain.gain.setValueAtTime(v.gain.gain.value || 0.02, t);
      v.gain.gain.linearRampToValueAtTime(0.0001, t + seconds);
      v.osc.stop(t + seconds + 0.1);
    }
    this.droneVoices = [];
  }
}
