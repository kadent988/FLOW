/**
 * Packs the cells and bridges on screen into one table of numbers the shaders read (one row each):
 * where it is, its colours, what floats inside it, and how far its rim reaches in every direction.
 * Pure (no DOM), so it can be tested. Positions and lengths are in screen (device) pixels.
 */
import { hyperRim } from './HyperForms.js';
import { drift, rimProfile } from '../../../core/painting/CellDesign.js';
import { mix, type Rgb } from '../../../core/painting/Palette.js';
import { mixSeed, noise1 } from '../../../core/painting/Random.js';
import type { LiquidSettings } from './LiquidConfig.js';
import { GROUP, RING, TRIG, type Bridge, type LiquidBody } from './LiquidMotion.js';

/** Texels (4 numbers) per row, and the most rows. */
export const ROW = 40;
export const MAX_ROWS = 512; // 100 duplicates (owner 2026-12-04) plus enemies and bridges
/** Rim samples, from texel RIM_AT on (4 per texel). */
export const RIM = RING;
/** Thinnest a neck between cells is drawn (half its width, device pixels). */
const NECK_MIN_PX = 1.5;
export const RIM_AT = 28;
/** Marks inside a cell: spots, parts and granules, two texels each, from texel MARK_AT on. */
export const MAX_MARKS = 7;
export const MARK_AT = 12;

/** Body shapes (entry 106). */
export const FORM = { none: 0, plus: 1, spiky: 2, leech: 3, spear: 4, bastion: 5, garden: 6, leviathan: 7, mirror: 8, pandemic: 9, blight: 10, spitter: 11, mimic: 12, thief: 13 } as const;

/**
 * How far a shaped body's rim reaches at `angle` (radians in the shape's own frame), as a multiple of
 * the round rim. Plus: two crossed bars. Spiky: nine points.
 */
export function formRim(form: number, angle: number): number {
  if (form >= 20) return hyperRim(form, angle); // hyper-mutation models (HyperForms)
  if (form === FORM.plus) {
    // A soft, blobby plus (owner, entry 107: less obvious): only part way from round to the crossed bars.
    const bar = (a: number): number => Math.min(1.3 / Math.max(1e-6, Math.abs(Math.cos(a))), 0.6 / Math.max(1e-6, Math.abs(Math.sin(a))));
    return 1 + 0.55 * (Math.max(bar(angle), bar(angle + Math.PI / 2)) - 1);
  }
  if (form === FORM.leech) {
    // A long, worm-like body along its heading (entry 108), its tail end a little fuller (the sucker).
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return (1 / Math.sqrt((c / 1.5) ** 2 + (s / 0.66) ** 2)) * (1 - 0.08 * c);
  }
  if (form === FORM.spiky) return 0.94 + 0.3 * Math.pow(Math.max(0, Math.cos(angle * 9)), 6);
  // The main cell after its final hybrid (owner, entry 117: a different look for each); angle 0 is ahead.
  if (form === FORM.spear) {
    // A long point ahead and two swept fins behind.
    const c = Math.cos(angle);
    return 0.82 + 0.75 * Math.pow(Math.max(0, c), 6) + 0.22 * Math.pow(Math.max(0, -Math.cos(angle * 3)), 8) * (c < 0 ? 1 : 0);
  }
  if (form === FORM.bastion) return 1.02 + 0.14 * Math.pow(Math.max(0, Math.cos(angle * 8)), 0.35) - 0.07; // battlements
  if (form === FORM.garden) return 0.9 + 0.32 * Math.pow(Math.abs(Math.cos(angle * 2.5)), 2); // five petals
  if (form === FORM.leviathan) {
    // A great lumpy body with a gaping mouth ahead.
    return 1 + 0.1 * Math.cos(angle * 3 + 0.6) + 0.07 * Math.cos(angle * 5 + 1.9) - 0.32 * Math.pow(Math.max(0, Math.cos(angle)), 14);
  }
  if (form === FORM.mirror) {
    // Two matching lobes, left and right, pinched in the middle.
    const s = Math.abs(Math.sin(angle));
    return 0.72 + 0.42 * Math.pow(s, 0.8) - 0.1 * Math.pow(Math.max(0, Math.cos(angle * 4)), 4) * (1 - s);
  }
  if (form === FORM.pandemic) return 1 + 0.17 * Math.pow(Math.max(0, Math.cos(angle * 7)), 3) + 0.1 * Math.pow(Math.max(0, Math.cos(angle * 11 + 2)), 4); // boils
  if (form === FORM.blight) return 0.94 + 0.38 * Math.pow(Math.max(0, Math.sin(angle * 6)), 12) * (0.6 + 0.4 * Math.sin(angle * 6 + 0.9)); // hooked thorns
  // The gameplay update 2 enemies (owner 2026-12-09: their own models, in the liquid style). Angle 0 is ahead.
  if (form === FORM.spitter) {
    // A bulb with a flared nozzle ahead and a swollen sac behind.
    const c = Math.cos(angle);
    return 0.82 + 0.95 * Math.pow(Math.max(0, c), 22) + 0.38 * Math.pow(Math.max(0, -c), 2.5) + 0.2 * Math.pow(Math.abs(Math.sin(angle * 4)), 8) * (c < 0.3 ? 1 : 0);
  }
  if (form === FORM.mimic) {
    // A squat body with a notch of a mouth ahead (its thin legs are drawn by the stage).
    return 1 / Math.sqrt((Math.cos(angle) / 1.05) ** 2 + (Math.sin(angle) / 0.92) ** 2) - 0.3 * Math.pow(Math.max(0, Math.cos(angle)), 10);
  }
  if (form === FORM.thief) {
    // Lean, with a hooked tail curling off to one side behind.
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    let d = angle - Math.PI + 0.35;
    d = Math.atan2(Math.sin(d), Math.cos(d));
    // Two little claws ahead.
    let l = angle - 0.5;
    let rr = angle + 0.5;
    l = Math.atan2(Math.sin(l), Math.cos(l));
    rr = Math.atan2(Math.sin(rr), Math.cos(rr));
    const claws = 0.55 * Math.exp(-((l / 0.11) ** 2)) + 0.55 * Math.exp(-((rr / 0.11) ** 2));
    return 1 / Math.sqrt((c / 1.3) ** 2 + (s / 0.7) ** 2) + 1.15 * Math.exp(-((d / 0.14) ** 2)) + claws;
  }
  return 1;
}

/**
 * Tendrils (owner, entry 107): the liquid itself reaches out. Each [world angle, length] pair pulls a
 * narrow part of the rim outward by `length` radii, tapering to a point.
 */
export function reachRim(rim: Float32Array, reach: readonly number[], heading: number): void {
  const n = rim.length;
  for (let j = 0; j + 1 < reach.length; j += 2) {
    const at = reach[j]! - heading;
    const len = reach[j + 1]!;
    if (len <= 0) continue;
    for (let i = 0; i < n; i++) {
      let d = (i / n) * Math.PI * 2 - at;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      const w = Math.exp(-((d / 0.14) ** 2));
      if (w > 0.002) rim[i] = rim[i]! + len * w;
    }
  }
}

/** World to screen: screen = (world - cam) * zoom + centre. */
export interface View {
  camX: number;
  camY: number;
  zoom: number;
  cx: number;
  cy: number;
  width: number;
  height: number;
}

/**
 * Each body's edge as the shader draws it (owner 2026-12-08: innards stay inside the cell): its rim in
 * its own frame (RIM samples, x along its heading), the stretch, the heading and its radius in world
 * units. Kept from the last pack, by body key.
 */
export interface BodyEdge {
  rim: Float32Array;
  heading: number;
  stretch: number;
  r: number;
  stamp: number;
}
/** How much longer a body gets at full speed (was 0.7, then 0.35; owner 2026-12-08: motion shows as pushed liquid instead, see push). */
const STRETCH = 0.12;
export const EDGES = new Map<string, BodyEdge>();
let packs = 0;

/** How far a body's edge reaches from its centre toward world angle `a`, in world units (the shader's `local` turned round). */
export function edgeReach(e: BodyEdge, a: number): number {
  const c = Math.cos(a - e.heading);
  const s = Math.sin(a - e.heading);
  // A unit step in direction a, in the body's round frame.
  const lx = c / e.stretch;
  const ly = s * Math.sqrt(e.stretch);
  const l = Math.hypot(lx, ly);
  let u = (Math.atan2(ly, lx) / (Math.PI * 2)) * RIM;
  u -= Math.floor(u / RIM) * RIM;
  const i = Math.floor(u) % RIM;
  const f = u - Math.floor(u);
  const rim = (e.rim[i] as number) * (1 - f) + (e.rim[(i + 1) % RIM] as number) * f;
  return (rim / l) * e.r;
}

export class LiquidPack {
  readonly data = new Float32Array(ROW * MAX_ROWS * 4);
  /** First row and number of rows of each group. */
  readonly first = [0, 0, 0, 0];
  readonly count = [0, 0, 0, 0];
  rows = 0;
  private rim = new Float32Array(RIM);
  private tmp = new Float32Array(RIM);

  pack(bodies: readonly LiquidBody[], bridges: readonly Bridge[], view: View, s: LiquidSettings, melt: number): void {
    const byKey = new Map(bodies.map((b) => [b.key, b]));
    this.rows = 0;
    packs++;
    if (packs % 60 === 0) for (const [k, e] of EDGES) if (packs - e.stamp > 5) EDGES.delete(k);
    // The player first, then the boss: if the table ever fills up, it is far-off prey that is left out.
    for (const group of [GROUP.player, GROUP.boss, GROUP.hunter, GROUP.prey]) {
      this.first[group] = this.rows;
      const soft = group === GROUP.player ? s.soft + (s.meltSoft - s.soft) * melt : s.soft;
      for (const b of bodies) if (b.group === group && b.main) this.body(b, view, s, soft);
      for (const b of bodies) if (b.group === group && !b.main) this.body(b, view, s, soft);
      for (const l of bridges) {
        const a = byKey.get(l.a);
        const b = byKey.get(l.b);
        if (a && b && a.group === group) this.bridge(a, b, l, view, s);
      }
      this.count[group] = this.rows - (this.first[group] as number);
    }
  }

  private set(texel: number, x: number, y: number, z: number, w: number): void {
    const i = (this.rows * ROW + texel) * 4;
    this.data[i] = x;
    this.data[i + 1] = y;
    this.data[i + 2] = z;
    this.data[i + 3] = w;
  }

  private colour(texel: number, c: Rgb, w: number): void {
    this.set(texel, c[0] / 255, c[1] / 255, c[2] / 255, w);
  }

  private body(b: LiquidBody, v: View, s: LiquidSettings, soft: number): void {
    const x = (b.x - v.camX) * v.zoom + v.cx;
    const y = (b.y - v.camY) * v.zoom + v.cy;
    const r = b.r * v.zoom;
    if (r < 0.3 || this.rows >= MAX_ROWS) return;
    const d = b.design;
    const k = Math.max(0.8, r * soft);
    // Owner 2026-12-08: the stretch at speed looked poor (long, pointed almonds); half as long now, so a fast
    // cell is a rounded drop, not a lens.
    const stretch = 1 + STRETCH * b.stretch;
    const spike = b.hunter ? d.spikeLength * 1.35 * (1 + 0.3 * b.pulse) : 0;

    // Sloshing, turned into the body's own frame (x along its heading).
    const hc = Math.cos(b.heading);
    const hs = Math.sin(b.heading);
    const lx = (b.sloshX ?? 0) * hc + (b.sloshY ?? 0) * hs;
    const ly = -(b.sloshX ?? 0) * hs + (b.sloshY ?? 0) * hc;
    const so = Math.hypot(lx, ly);
    const ch = b.churn ?? 0;
    const gone = b.dissolve ?? 0;
    const rim = this.rim;
    if (b.ring) {
      // The soft-body rim, stored by world angle: turned into the body's own frame. (Its shape already holds the design's.)
      let u = (b.heading / (Math.PI * 2)) * RIM;
      u -= Math.floor(u / RIM) * RIM;
      let j = Math.floor(u) % RIM;
      const f = u - Math.floor(u);
      for (let i = 0; i < RIM; i++) {
        const next = j + 1 === RIM ? 0 : j + 1;
        rim[i] = b.ring[j]! * (1 - f) + b.ring[next]! * f;
        j = next;
      }
    } else {
      rimProfile(d, b.t, rim);
      for (let i = 0; i < RIM; i++) rim[i] = 1 + (rim[i]! - 1) * s.shape;
    }
    // A calmed big main cell gets its shape after the calming (below), so the calming does not soften it.
    const late = b.calm !== undefined && b.calm < 1;
    const shape = (): void => {
      if (!b.form) return;
      const turn = b.heading - (b.spin ?? 0);
      const fm = b.formMix ?? 1;
      const f2 = b.form2 ?? 0;
      const fm2 = b.formMix2 ?? 0;
      const turn2 = b.heading - (b.spin2 ?? b.spin ?? 0);
      for (let i = 0; i < RIM; i++) {
        const a = (i / RIM) * Math.PI * 2;
        rim[i] = rim[i]! * (1 + (formRim(b.form, a + turn) - 1) * fm + (f2 ? (formRim(f2, a + turn2) - 1) * fm2 : 0));
      }
    };
    if (!late) shape();
    if (b.reach) reachRim(rim, b.reach, b.heading);
    // Waves running round the rim, the drop shape of moving liquid, and thrown liquid piling up on one
    // side. sin(k a + p) comes from tables: sin(ka) cos(p) + cos(ka) sin(p).
    const { c1, s1, c2, s2, c3, s3, c4, s4, c5, s5 } = TRIG;
    const ph = (b.id % 97) * 0.71;
    // The waves calm at speed instead of growing (they made a fast cell lumpy, owner 2026-12-08).
    const w3 = s.slosh * (0.5 + 2 * so) * (1 - 0.5 * b.stretch);
    const w5 = s.slosh * 0.5 * (1 - 0.5 * b.stretch);
    const A3 = w3 * Math.cos(ph - b.t * 2.3), B3 = w3 * Math.sin(ph - b.t * 2.3);
    const A5 = w5 * Math.cos(b.t * 3.1 + ph * 2), B5 = w5 * Math.sin(b.t * 3.1 + ph * 2);
    // Motion (owner 2026-12-08: the liquid pushed as you move quickly, not the model stretched): the front
    // presses flat against the water, the liquid sweeps back round the sides, and a soft tail trails behind
    // with a ripple running down it. The core stays round (the shader measures it without this).
    const m = b.stretch;
    const drop = s.drop * m * 0.3;
    const tailWave = b.t * 7 + ph;
    const shA = b.shiver > 0 ? b.shiver * Math.cos(b.t * 13) : 0, shB = b.shiver > 0 ? b.shiver * Math.sin(b.t * 13) : 0;
    const thrown = so > 0.001;
    let most = 1;
    for (let i = 0; i < RIM; i++) {
      let w = rim[i]! + shA * s5[i]! + shB * c5[i]!;
      w *= 1 + A3 * s3[i]! + B3 * c3[i]! + A5 * s5[i]! + B5 * c5[i]!;
      w *= 1 - drop * c1[i]!;
      if (m > 0.01) {
        const c = c1[i]!;
        const back = c < 0 ? -c : 0;
        const front = c > 0 ? c : 0;
        const side = s1[i]! * s1[i]!;
        w *= 1 - 0.12 * m * front * front + 0.1 * m * side * back * 2 + 0.55 * m * back * back * back * (1 + 0.12 * Math.sin(tailWave + back * 5));
      }
      if (thrown) {
        const c = lx * c1[i]! + ly * s1[i]!;
        w *= 1 + 0.75 * c + (c > 0 ? (0.55 * c * c) / so : 0);
      }
      rim[i] = w;
      if (w > most) most = w;
    }
    // The rim churns while a group pours in.
    if (ch > 0.001) {
      const q2 = b.t * 4.1 + ph, q3 = ph - b.t * 5.3, q4 = b.t * 6.7;
      const a2 = 0.5 * Math.cos(q2), b2 = 0.5 * Math.sin(q2), a3 = 0.35 * Math.cos(q3), b3 = 0.35 * Math.sin(q3), a4 = 0.25 * Math.cos(q4), b4 = 0.25 * Math.sin(q4);
      for (let i = 0; i < RIM; i++) {
        rim[i] = rim[i]! * (1 + s.churn * ch * (a2 * s2[i]! + b2 * c2[i]! + a3 * s3[i]! + b3 * c3[i]! + a4 * s4[i]! + b4 * c4[i]!));
        if (rim[i]! > most) most = rim[i]!;
      }
    }
    // Kept for the parts drawn on top (innards stay inside the edge).
    let edge = EDGES.get(b.key);
    if (!edge) EDGES.set(b.key, (edge = { rim: new Float32Array(RIM), heading: 0, stretch: 1, r: 0, stamp: 0 }));
    edge.rim.set(rim);
    edge.heading = b.heading;
    edge.stretch = stretch;
    edge.r = b.r;
    edge.stamp = packs;
    if (b.calm !== undefined && b.calm < 1) {
      // A big main cell (owner 2026-12-08): big liquid holds together, so its lumps are calmer, and the
      // rim is smoothed so no kinks or corners show at that size.
      const tmp = this.tmp;
      for (let p = 0; p < (b.smooth ?? 0); p++) {
        for (let i = 0; i < RIM; i++) tmp[i] = 0.25 * rim[(i + RIM - 1) % RIM]! + 0.5 * rim[i]! + 0.25 * rim[(i + 1) % RIM]!;
        rim.set(tmp);
      }
      for (let i = 0; i < RIM; i++) rim[i] = 1 + (rim[i]! - 1) * b.calm;
      shape();
      most = 1;
      for (let i = 0; i < RIM; i++) if (rim[i]! > most) most = rim[i]!;
    }
    const extent = r * (most + spike) * stretch + k * 4.5 + 2;
    if (x + extent < 0 || y + extent < 0 || x - extent > v.width || y - extent > v.height) return;
    this.data.set(this.rim, (this.rows * ROW + RIM_AT) * 4);

    this.set(0, x, y, r, 0);
    this.set(1, Math.cos(b.heading), Math.sin(b.heading), stretch, b.t);
    this.set(2, k, extent, b.grey, b.main ? 1 : 0);
    this.colour(3, d.skin, d.skinWidth);
    this.colour(4, d.body, (d.seed % 997) + (b.id % 89));
    this.colour(5, d.nucleus, b.hunter ? 0 : d.role === 'prey' ? 0 : (d.nucleusSize + 0.025 * b.level) * (1 - gone));
    this.colour(6, d.heart, d.role === 'prey' ? d.nucleusSize * 1.05 * (1 - gone) : 0);
    this.colour(7, d.fold, b.level >= 3 ? 1 : 0);
    this.set(8, b.hunter ? d.spikes : 0, spike, b.hunter ? 1 : 0, b.pulse);
    // The liquid outer layer's colour (texel 11): the spot colour, and how strongly it is used.
    this.colour(11, d.spotColour, s.outer + 10 * Math.round(s.skinBlend * 100) / 100);
    const seed = mixSeed(d.seed, b.id);
    this.set(9, noise1(seed, b.t * 0.2) * 0.08 - 0.05 * b.stretch, noise1(seed + 1, b.t * 0.2) * 0.08, 0, 0);

    // What floats inside: only worth it when it is big enough to see.
    let marks = 0;
    // Spots of colour belong to the liquid outer layer and slosh with the rim (stored with a negative
    // length); organelles float in the solid core (owner 2026-12-04).
    const put = (a: number, dist: number, size: number, c: Rgb, long = 1, liquid = false): void => {
      if (marks >= MAX_MARKS) return;
      const rim = this.rim[Math.floor((((a / (Math.PI * 2)) % 1) + 1) % 1 * RIM) % RIM] as number;
      const q = liquid ? dist * (1 - d.skinWidth) * Math.min(1.15, rim) : dist * s.core * 0.95;
      // Spots in the liquid are carried along with it when it is thrown.
      const tx = liquid ? lx * 0.6 : 0;
      const ty = liquid ? ly * 0.6 : 0;
      this.set(MARK_AT + marks * 2, Math.cos(a) * q + tx, Math.sin(a) * q + ty, size, liquid ? -long : long);
      this.colour(MARK_AT + marks * 2 + 1, c, a + 1);
      marks++;
    };
    if (r > 9 && gone < 0.6) {
      for (const [i, p] of d.spots.slice(0, 4).entries()) put(p.a + noise1(mixSeed(d.seed, i, 13), b.t * 0.15) * 0.7, p.d, p.s, d.spotColour, 1, true);
      if (b.level >= 1) {
        const n = Math.min(4, Math.max(2, Math.round((d.parts * b.level) / 5)));
        for (let i = 0; i < n; i++) {
          const q = drift(seed, 60 + i, b.t, 0.4, 0.78);
          put(q.a, q.d, 0.11, i % 2 && b.level >= 2 ? d.partB : d.partA, 1.8);
        }
      }
    }
    if (b.hunter) {
      // The hot streak inside a hunter.
      const glow = 0.55 + 0.45 * Math.sin(b.t * 1.8);
      put(2.2, 0.25, 0.26, d.heart.map((c, i) => (d.body[i] as number) + (c - (d.body[i] as number)) * glow) as Rgb, 2);
    }
    this.set(10, marks, (b.murk ?? 0) * s.murk, s.core * (1 - gone), s.drifters);
    this.rows++;
  }

  private bridge(a: LiquidBody, b: LiquidBody, l: Bridge, v: View, s: LiquidSettings): void {
    if (this.rows >= MAX_ROWS) return;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const px = (wx: number): number => (wx - v.camX) * v.zoom + v.cx;
    const py = (wy: number): number => (wy - v.camY) * v.zoom + v.cy;
    // From inside one body to inside the other.
    const ax = px(a.x + (dx / len) * a.r * 0.7);
    const ay = py(a.y + (dy / len) * a.r * 0.7);
    const bx = px(b.x - (dx / len) * b.r * 0.7);
    const by = py(b.y - (dy / len) * b.r * 0.7);
    if (l.width * v.zoom < 0.4) return;
    // Never thinner than a line the screen can show whole, or only its dark edge is left: a black dotted hair.
    const w = Math.max(l.width * v.zoom, NECK_MIN_PX);
    const k = Math.max(0.6, w * 0.3);
    const extent = Math.hypot(bx - ax, by - ay) / 2 + w + k * 4.5 + 2;
    const mx = (ax + bx) / 2;
    const my = (ay + by) / 2;
    if (mx + extent < 0 || my + extent < 0 || mx - extent > v.width || my - extent > v.height) return;
    this.set(0, mx, my, w, 1);
    this.set(1, ax, ay, bx, by);
    this.set(2, k, extent, (a.grey + b.grey) / 2, Math.max(1 - (1 - s.waist) * l.pull, NECK_MIN_PX / w));
    // Mostly the cells' own paint: pale skin-coloured necks flashed white between small cells.
    this.colour(3, mix(a.design.skin, a.design.body, 0.7), l.hold);
    this.colour(4, mix(b.design.skin, b.design.body, 0.7), 0);
    this.set(10, 0, 0, 0, 0);
    this.rows++;
  }
}
