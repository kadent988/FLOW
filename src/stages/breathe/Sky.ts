/**
 * BREATHE's sky (owner 2026-12-15 brief, priority 4): a quick day and night, and weather fronts drifting round
 * the planet. Pure, no drawing.
 *
 * - Day: `daylight(phase)` gives the sun's height and the light's colours for a phase of the day (0..1). Day
 *   is longer than night; mornings and evenings are golden, night is blue moonlight, never black.
 * - Weather: a few fronts at once, each a patch of sky (cloudy, rain, storm or fog) moving along a great
 *   circle, swelling in and fading out. `at(place)` is the weather there; places far apart can differ. Rain
 *   over cold ground is snow (the caller knows the ground's temperature). Weather never harms life: rain
 *   only waters it.
 */
import type { Dir, V3 } from './World.js';

/** Seconds in a full day and night (configurable), the old clock's share of day and start, and the sun's tilt (radians). */
export const DAY = { length: 180, light: 0.66, start: 0.06, tilt: 0.3 };

export type RGB = [number, number, number];

export interface Daylight {
  /** The sun's height: 1 overhead, 0 on the horizon, negative below (night). */
  elev: number;
  /** 0 (full night) .. 1 (full day). */
  day: number;
  /** How golden the hour is (low sun), 0..1. */
  gold: number;
  sun: RGB;
  sunI: number;
  sky: RGB;
  ground: RGB;
  hemiI: number;
  haze: RGB;
  stars: number;
}

const mix = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const hex = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));
const ease = (a: number, b: number, x: number): number => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/**
 * The light at a phase of the day (0 = sunrise, DAY.light = sunset, then night): the old clock, kept for tests and
 * tools. The game uses `daylightAt` with the real sun's height over the place it looks at.
 */
export function daylight(phase: number): Daylight {
  const p = ((phase % 1) + 1) % 1;
  const elev = p < DAY.light ? Math.sin((Math.PI * p) / DAY.light) : -Math.sin((Math.PI * (p - DAY.light)) / (1 - DAY.light));
  return daylightAt(elev, p < DAY.light / 2 || p > (1 + DAY.light) / 2);
}

/**
 * The light at a place from the sun's height over it (`elev`: 1 overhead, 0 on the horizon, below 0 night) and
 * whether the sun is rising there (morning) or setting (evening). World plan phase 3 moods: a soft warm morning, a
 * plain bright midday, an orange and pink evening, a blue and purple twilight, a dark night that stays readable.
 */
export function daylightAt(elev: number, rising: boolean): Daylight {
  const day = ease(-0.12, 0.12, elev);
  const gold = day * (1 - ease(0.15, 0.55, elev));
  // Twilight: the sun just below the horizon.
  const dusk = ease(-0.32, -0.1, elev) * (1 - ease(-0.04, 0.1, elev));
  const warm = rising ? hex(0xffcfa6) : hex(0xff9858);
  const sun = mix(hex(0xfff2e0), warm, gold);
  const glowSky = rising ? hex(0xf2d4c4) : hex(0xeaa8bc);
  const glowHaze = rising ? hex(0xf0d6c6) : hex(0xe8a690);
  const sky = mix(mix(mix(hex(0x1c2650), hex(0xc4dcff), day), glowSky, gold * 0.85), hex(0x6a5ab0), dusk * 0.7);
  const ground = mix(mix(mix(hex(0x1c1c2a), hex(0x6a5440), day), hex(0x7a5040), gold * 0.6), hex(0x3a3460), dusk * 0.6);
  const haze = mix(mix(mix(hex(0x1e2a4a), hex(0xaccbe8), day), glowHaze, gold * 0.7), hex(0x5a5a96), dusk * 0.7);
  return {
    elev,
    day,
    gold,
    sun,
    sunI: 0.5 + 1.1 * day * (0.55 + 0.45 * ease(0, 0.5, elev)),
    sky,
    ground,
    hemiI: 0.6 + 1.1 * day,
    haze,
    stars: 1 - day * 0.85,
  };
}

/**
 * The sun's direction in the world at a time (s): it circles the planet's axis (y) once a DAY.length, a little
 * tilted, so day and night sweep round the planet and every place has its own hour. `a0` is where it starts.
 */
export function sunDir(time: number, a0: number): V3 {
  const a = a0 + (time / DAY.length) * Math.PI * 2;
  const c = Math.cos(DAY.tilt);
  return [Math.cos(a) * c, Math.sin(DAY.tilt), Math.sin(a) * c];
}

/** The moon: roughly opposite the sun, lifted a little off its path, so it lights the night side. */
export function moonDir(sun: Dir): V3 {
  const x = -sun[0], y = -sun[1] + 0.35, z = -sun[2];
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l];
}

export type FrontKind = 'cloudy' | 'rain' | 'storm' | 'fog';

export interface Front {
  kind: FrontKind;
  /** Where it is now, and the axis it travels round. */
  dir: V3;
  axis: V3;
  /** Radians per second along its path, its radius (radians), how strong at its heart, age and lifetime (s). */
  speed: number;
  radius: number;
  strength: number;
  age: number;
  life: number;
}

export interface WeatherHere {
  cloud: number;
  rain: number;
  storm: number;
  fog: number;
}

const KINDS: readonly [FrontKind, number][] = [['cloudy', 0.32], ['rain', 0.34], ['storm', 0.14], ['fog', 0.2]];

export class Weather {
  readonly fronts: Front[] = [];
  private seed: number;

  constructor(seed = 7, count = 7) {
    this.seed = seed >>> 0 || 1;
    for (let i = 0; i < count; i++) {
      const f = this.make();
      f.age = this.rand() * f.life; // already under way
      this.fronts.push(f);
    }
  }

  private rand(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  private make(): Front {
    const z = this.rand() * 2 - 1, a = this.rand() * Math.PI * 2, r = Math.sqrt(1 - z * z);
    const dir: V3 = [Math.cos(a) * r, z, Math.sin(a) * r];
    // A random axis at right angles to where it starts.
    const t: V3 = Math.abs(dir[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let axis: V3 = [dir[1] * t[2] - dir[2] * t[1], dir[2] * t[0] - dir[0] * t[2], dir[0] * t[1] - dir[1] * t[0]];
    const k = this.rand() * Math.PI * 2;
    const b: V3 = [dir[1] * axis[2] - dir[2] * axis[1], dir[2] * axis[0] - dir[0] * axis[2], dir[0] * axis[1] - dir[1] * axis[0]];
    axis = norm([axis[0] * Math.cos(k) + b[0] * Math.sin(k), axis[1] * Math.cos(k) + b[1] * Math.sin(k), axis[2] * Math.cos(k) + b[2] * Math.sin(k)]);
    let pick = this.rand(), kind: FrontKind = 'cloudy';
    for (const [kk, p] of KINDS) {
      if (pick < p) {
        kind = kk;
        break;
      }
      pick -= p;
    }
    return {
      kind,
      dir: norm(dir),
      axis,
      speed: 0.008 + this.rand() * 0.014,
      radius: kind === 'fog' ? 0.18 + this.rand() * 0.12 : 0.24 + this.rand() * 0.24,
      strength: kind === 'rain' ? 0.35 + this.rand() * 0.65 : 0.6 + this.rand() * 0.4,
      age: 0,
      life: 70 + this.rand() * 90,
    };
  }

  /** Fronts move along their paths and age; a spent front gives way to a new one somewhere else. */
  step(dt: number): void {
    for (let i = 0; i < this.fronts.length; i++) {
      const f = this.fronts[i]!;
      f.age += dt;
      if (f.age >= f.life) {
        this.fronts[i] = this.make();
        continue;
      }
      f.dir = rotate(f.dir, f.axis, f.speed * dt);
    }
  }

  /** How strong a front is at a place (0..1): soft at its edge, swelling in and fading out over its life. */
  static reach(f: Front, d: Dir): number {
    const c = f.dir[0] * d[0] + f.dir[1] * d[1] + f.dir[2] * d[2];
    const ang = Math.acos(Math.max(-1, Math.min(1, c)));
    if (ang >= f.radius) return 0;
    const life = ease(0, 12, f.age) * (1 - ease(f.life - 15, f.life, f.age));
    return f.strength * life * (1 - ease(f.radius * 0.45, f.radius, ang));
  }

  /** The weather at a place: the strongest of each over the fronts there (all 0..1). */
  at(d: Dir): WeatherHere {
    const w: WeatherHere = { cloud: 0, rain: 0, storm: 0, fog: 0 };
    for (const f of this.fronts) {
      const k = Weather.reach(f, d);
      if (k <= 0) continue;
      if (f.kind === 'fog') {
        w.fog = Math.max(w.fog, k);
        w.cloud = Math.max(w.cloud, k * 0.2);
        continue;
      }
      w.cloud = Math.max(w.cloud, f.kind === 'cloudy' ? k : Math.min(1, k * 1.3));
      if (f.kind === 'rain') w.rain = Math.max(w.rain, k);
      if (f.kind === 'storm') {
        w.rain = Math.max(w.rain, k);
        w.storm = Math.max(w.storm, k);
      }
    }
    return w;
  }
}

function norm(a: V3): V3 {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** A direction turned about a unit axis by an angle (Rodrigues). */
function rotate(v: V3, k: V3, a: number): V3 {
  const c = Math.cos(a), s = Math.sin(a);
  const d = k[0] * v[0] + k[1] * v[1] + k[2] * v[2];
  const x: V3 = [k[1] * v[2] - k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1] - k[1] * v[0]];
  return norm([v[0] * c + x[0] * s + k[0] * d * (1 - c), v[1] * c + x[1] * s + k[1] * d * (1 - c), v[2] * c + x[2] * s + k[2] * d * (1 - c)]);
}
