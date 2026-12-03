/**
 * Placeholder background music, made live with Web Audio (owner, 2026-12-02: "simple soft
 * microtonal music"; the owner will write the final music, so this is a stand-in).
 *
 * A slow drone of two or three soft sine tones that beat gently against each other, and sparse
 * plucked notes wandering a scale of quarter tones (24 steps per octave): neutral seconds, thirds,
 * sixths and sevenths that sit between major and minor. Everything goes through a soft low-pass
 * and a feedback echo, so it stays quiet and blurry under the sound effects.
 */

/** Scale degrees in 24-EDO steps (quarter tones): 0, 150, 350, 500, 700, 850, 1050 cents. */
const SCALE = [0, 3, 7, 10, 14, 17, 21];
const BASE_HZ = 98;
const BEAT = 1.25;

export class SoftMusic {
  private readonly out: GainNode;
  private readonly bus: GainNode;
  private timer: number | null = null;
  private nextTime = 0;
  private beat = 0;
  private degree = 3;
  private root = 0;
  private droneVoices: { osc: OscillatorNode; gain: GainNode }[] = [];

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
  }

  get playing(): boolean {
    return this.timer !== null;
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
  }

  private hz(step: number, octave: number): number {
    return BASE_HZ * Math.pow(2, octave + step / 24);
  }

  private schedule(): void {
    while (this.nextTime < this.ctx.currentTime + 0.8) {
      const t = this.nextTime;
      if (this.beat % 16 === 0) this.changeDrone(t);
      // Sparse notes: about every other beat, sometimes a pair, wandering a step or two at a time.
      if (Math.random() < 0.5) {
        this.degree = Math.max(0, Math.min(SCALE.length * 2 - 1, this.degree + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]!));
        this.pluck(t + Math.random() * 0.08, this.degree);
        if (Math.random() < 0.2) this.pluck(t + BEAT * 0.5, Math.max(0, this.degree - 2));
      }
      this.beat++;
      this.nextTime += BEAT;
    }
  }

  private noteHz(degree: number): number {
    const octave = 1 + Math.floor(degree / SCALE.length);
    return this.hz(SCALE[degree % SCALE.length]! + this.root, octave);
  }

  private pluck(t: number, degree: number): void {
    const ctx = this.ctx;
    const f = this.noteHz(degree);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.05, t + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 3);
    gain.connect(this.bus);
    // Two sines a few cents apart, for a soft shimmer.
    for (const cents of [-3, 4]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = f * Math.pow(2, cents / 1200);
      osc.connect(gain);
      osc.start(t);
      osc.stop(t + 3.1);
    }
  }

  private changeDrone(t: number): void {
    // The root drifts between a few calm centres now and then.
    if (this.beat > 0 && Math.random() < 0.4) this.root = [0, 0, 10, 14, -4][Math.floor(Math.random() * 5)]!;
    this.releaseDrone(t, 4);
    const ctx = this.ctx;
    for (const [i, step] of [0, 14, Math.random() < 0.5 ? 7 : 17].entries()) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = this.hz(step + this.root, 0) * Math.pow(2, (i - 1) * 2 / 1200);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.035 : 0.022, t + 5);
      osc.connect(gain).connect(this.bus);
      osc.start(t);
      this.droneVoices.push({ osc, gain });
    }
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
