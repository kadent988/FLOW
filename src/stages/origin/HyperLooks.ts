/**
 * Hyper-mutation models (owner 2026-12-08): every hyper-mutation hand-designed, every pair of two
 * supports generated from its parents. A model is a body outline (HyperForms), a colour the body is
 * tinted toward, whether the outline faces where the duplicate swims, and (hand-designed) its own
 * parts. Expression only; shapes, colours and parts are proposals for the owner's playtest.
 */
import type { Rgb } from '../../core/painting/Palette.js';
import { mix } from '../../core/painting/Palette.js';
import { HYPER_FORM, GENERATED_FORM } from './liquid/HyperForms.js';
import { SUPPORT_KINDS, isToxicKind, type Mutation, type MutationKind } from './Mutations.js';
import type { Pen } from './Pen.js';

export interface HyperLook {
  form: number;
  colour: Rgb;
  /** How far the body is tinted toward `colour` (0..1). */
  k: number;
  /** The outline faces the way it swims (else it turns slowly). */
  ahead: boolean;
  /** Hand-designed: it wears its own parts, not its two kinds'. */
  hand: boolean;
}

type Hand = Omit<HyperLook, 'hand'>;

/** The hand-designed hypers, by name. */
const HAND: Record<string, Hand> = {
  Quils: { form: HYPER_FORM.quils, colour: [235, 215, 170], k: 0.75, ahead: false },
  Fortress: { form: HYPER_FORM.fortress, colour: [120, 135, 158], k: 0.75, ahead: false },
  Panacea: { form: HYPER_FORM.panacea, colour: [215, 250, 240], k: 0.75, ahead: false },
  Outbreak: { form: HYPER_FORM.outbreak, colour: [135, 22, 50], k: 0.75, ahead: false },
  Angler: { form: HYPER_FORM.angler, colour: [55, 65, 120], k: 0.75, ahead: true },
  Harpoon: { form: HYPER_FORM.harpoon, colour: [165, 95, 70], k: 0.75, ahead: true },
  Bloodletter: { form: HYPER_FORM.bloodletter, colour: [150, 22, 38], k: 0.75, ahead: false },
  Burr: { form: HYPER_FORM.burr, colour: [175, 150, 80], k: 0.75, ahead: false },
  Pearl: { form: HYPER_FORM.pearl, colour: [242, 236, 252], k: 0.75, ahead: false },
  Coral: { form: HYPER_FORM.coral, colour: [240, 125, 112], k: 0.75, ahead: false },
  Clam: { form: HYPER_FORM.clam, colour: [150, 140, 120], k: 0.75, ahead: true },
  Cocoon: { form: HYPER_FORM.cocoon, colour: [228, 216, 190], k: 0.75, ahead: true },
  Halo: { form: HYPER_FORM.halo, colour: [255, 244, 200], k: 0.75, ahead: false },
  Mender: { form: HYPER_FORM.mender, colour: [200, 240, 210], k: 0.75, ahead: false },
  Purger: { form: HYPER_FORM.purger, colour: [225, 238, 250], k: 0.75, ahead: true },
  Seedbed: { form: HYPER_FORM.seedbed, colour: [195, 228, 145], k: 0.75, ahead: false },
  Lancet: { form: HYPER_FORM.lancet, colour: [232, 240, 255], k: 0.75, ahead: true },
  Mantle: { form: HYPER_FORM.mantle, colour: [168, 200, 232], k: 0.75, ahead: false },
  Vaccine: { form: HYPER_FORM.vaccine, colour: [238, 248, 255], k: 0.75, ahead: false },
  'Happy Parasite': { form: HYPER_FORM.happyParasite, colour: [205, 225, 110], k: 0.75, ahead: true },
  'Happy Frenzy': { form: HYPER_FORM.happyFrenzy, colour: [255, 172, 92], k: 0.75, ahead: false },
  Hive: { form: HYPER_FORM.hive, colour: [195, 172, 60], k: 0.75, ahead: false },
  Rabid: { form: HYPER_FORM.rabid, colour: [200, 50, 42], k: 0.75, ahead: false },
  Ravager: { form: HYPER_FORM.ravager, colour: [112, 30, 42], k: 0.75, ahead: true },
};

/** Each support's own colour, which its generated pairs mix. */
const SUPPORT_COLOUR: Partial<Record<MutationKind, Rgb>> = {
  glow: [255, 228, 140],
  tendrils: [190, 250, 225],
  leech: [175, 30, 50],
  spores: [210, 250, 165],
  antibody: [165, 205, 255],
};

/** The healthy supports' pairs, in a fixed order: each one's number picks its generated outline. */
const HEALTHY_SUPPORTS = SUPPORT_KINDS.filter((k) => !isToxicKind(k));

function pairNumber(a: MutationKind, b: MutationKind): number {
  const i = HEALTHY_SUPPORTS.indexOf(a as never);
  const j = HEALTHY_SUPPORTS.indexOf(b as never);
  const [x, y] = i <= j ? [i, j] : [j, i];
  return x * HEALTHY_SUPPORTS.length + y;
}

/** A hyper duplicate's model, or null for a plain mutation. */
export function hyperLook(m: Mutation | null | undefined): HyperLook | null {
  if (!m?.pair || !m.name) return null;
  const hand = HAND[m.name];
  if (hand) return { ...hand, hand: true };
  const [a, b] = m.pair as [MutationKind, MutationKind];
  const ca = SUPPORT_COLOUR[a];
  const cb = SUPPORT_COLOUR[b];
  if (!ca || !cb) return null;
  const n = pairNumber(a, b);
  // Two of a kind: its colour deepened, so it is not just the plain support.
  const colour = a === b ? mix(ca, [40, 50, 90], 0.25) : mix(ca, cb, 0.5);
  return { form: GENERATED_FORM + n, colour, k: 0.65, ahead: a === 'leech' || b === 'leech', hand: false };
}

/** Whether every hyper in `names` has a hand-designed model (for tests). */
export function hasHandModel(name: string): boolean {
  return name in HAND;
}

/**
 * The parts a hand-designed hyper wears on top of its body. `r` is its radius, `t` its own time,
 * `heading` where it swims.
 */
export function drawHyperParts(pen: Pen, name: string, x: number, y: number, r: number, heading: number, t: number, id: number): void {
  const ray = (a: number, d0: number, d1: number, w: number, c: Rgb, alpha: number, a1 = a): void =>
    pen.line(x + Math.cos(a) * r * d0, y + Math.sin(a) * r * d0, x + Math.cos(a1) * r * d1, y + Math.sin(a1) * r * d1, w, c, alpha);
  const dot = (a: number, d: number, size: number, c: Rgb, alpha: number): void => pen.disc(x + Math.cos(a) * r * d, y + Math.sin(a) * r * d, size, c, alpha);
  const w = (k: number): number => Math.max(1, r * k);
  const ux = Math.cos(heading);
  const uy = Math.sin(heading);
  switch (name) {
    case 'Quils':
      // Loaded quills lying along the body, ready to fire.
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + t * 0.15;
        ray(a, 0.25, 0.8, w(0.07), [255, 245, 220], 0.8, a + 0.35);
      }
      break;
    case 'Fortress':
      // Brick courses and a dark gate.
      pen.circle(x, y, r * 0.62, w(0.1), [70, 80, 100], 0.55);
      for (let i = 0; i < 8; i++) ray((i / 8) * Math.PI * 2 + Math.PI / 8, 0.62, 0.9, w(0.06), [70, 80, 100], 0.5);
      pen.disc(x, y, r * 0.24, [40, 45, 60], 0.7);
      break;
    case 'Panacea':
      // A pale cross inside a calm light.
      pen.soft(x, y, r * 1.5, [220, 255, 245], 0.25);
      ray(0, 0, 0.55, w(0.16), [255, 255, 255], 0.85, 0);
      ray(Math.PI, 0, 0.55, w(0.16), [255, 255, 255], 0.85, Math.PI);
      ray(Math.PI / 2, 0, 0.55, w(0.16), [255, 255, 255], 0.85, Math.PI / 2);
      ray(-Math.PI / 2, 0, 0.55, w(0.16), [255, 255, 255], 0.85, -Math.PI / 2);
      break;
    case 'Outbreak':
      // Daughters growing inside it (owner: no innards outside the body), swelling, then splitting in two.
      for (let i = 0; i < 4; i++) {
        const k = (t * 0.45 + i / 4) % 1;
        const a = i * 1.57 + id + 0.3 * Math.sin(t * 0.7 + i);
        const split = Math.max(0, k - 0.7) / 0.3;
        const size = r * (0.08 + 0.12 * Math.min(1, k / 0.7)) * (1 - 0.35 * split);
        dot(a - 0.18 * split, 0.45, size, [150, 25, 55], 0.85 * (1 - 0.6 * split));
        if (split > 0) dot(a + 0.18 * split, 0.45, size, [150, 25, 55], 0.85 * (1 - 0.6 * split));
      }
      pen.disc(x, y, r * 0.16, [80, 8, 25], 0.7);
      break;
    case 'Angler': {
      // A lure on a stalk ahead, and a row of teeth.
      const sx = x + ux * r * 0.6 - uy * r * 0.3;
      const sy = y + uy * r * 0.6 + ux * r * 0.3;
      const bob = Math.sin(t * 3) * r * 0.12;
      const lx = x + ux * r * 1.7 - uy * bob;
      const ly = y + uy * r * 1.7 + ux * bob;
      pen.line(sx, sy, lx, ly, w(0.06), [120, 130, 170], 0.85);
      pen.soft(lx, ly, r * 0.7, [255, 235, 140], 0.5);
      pen.disc(lx, ly, r * 0.16, [255, 245, 190], 0.95);
      for (let i = -2; i <= 2; i++) ray(heading + i * 0.18, 0.78, 0.95, w(0.06), [240, 240, 230], 0.8);
      break;
    }
    case 'Harpoon':
      // Barbs at the point and a coiled line trailing behind.
      ray(heading + 0.5, 0.9, 1.25, w(0.08), [240, 225, 200], 0.9, heading + 0.25);
      ray(heading - 0.5, 0.9, 1.25, w(0.08), [240, 225, 200], 0.9, heading - 0.25);
      for (let i = 0; i < 8; i++) {
        const d = r * (0.9 + i * 0.22);
        const wave = Math.sin(t * 4 - i) * r * 0.15;
        const d1 = r * (0.9 + (i + 1) * 0.22);
        const wave1 = Math.sin(t * 4 - i - 1) * r * 0.15;
        pen.line(x - ux * d - uy * wave, y - uy * d + ux * wave, x - ux * d1 - uy * wave1, y - uy * d1 + ux * wave1, w(0.05), [200, 180, 150], 0.6 * (1 - i / 8));
      }
      break;
    case 'Bloodletter':
      // Blood running in channels out toward its blades (kept inside the body).
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
        const k = (t * 0.7 + i * 0.29) % 1;
        ray(a, 0.3, 0.85, w(0.05), [120, 10, 25], 0.5);
        dot(a, 0.3 + 0.55 * k, r * (0.09 - 0.03 * k), [190, 20, 40], 0.9 * Math.sin(Math.PI * k));
      }
      pen.disc(x, y, r * 0.3, [90, 8, 20], 0.6);
      break;
    case 'Burr':
      // Spiked spores packed inside, ready to burst.
      for (let i = 0; i < 6; i++) {
        const a = i * 1.05 + id + t * 0.1;
        dot(a, 0.45, r * 0.13, [230, 215, 140], 0.9);
        ray(a, 0.45, 0.62, w(0.04), [120, 100, 50], 0.8);
      }
      break;
    case 'Pearl':
      // Lustre: a bright highlight and a slow sheen around it.
      pen.soft(x - r * 0.3, y - r * 0.35, r * 0.55, [255, 255, 255], 0.75);
      pen.circle(x, y, r * 0.86, w(0.08), [230, 220, 255], 0.5, 0.35 + 0.1 * Math.sin(t));
      pen.soft(x, y, r * 2, [250, 245, 220], 0.18 + 0.08 * Math.sin(t * 2));
      break;
    case 'Coral':
      // Polyps at the tips of its branches, opening and closing.
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        dot(a, 0.82, r * (0.1 + 0.05 * Math.sin(t * 2 + i)), [255, 215, 200], 0.9);
      }
      pen.disc(x, y, r * 0.2, [200, 80, 80], 0.5);
      break;
    case 'Clam':
      // The hinge across its back and the growth ridges of its valves.
      ray(heading + Math.PI, 0.3, 1.0, w(0.08), [90, 82, 70], 0.7);
      for (let i = 1; i <= 3; i++) pen.circle(x - ux * r * 0.2, y - uy * r * 0.2, r * (0.3 + i * 0.2), w(0.05), [100, 92, 80], 0.45, 0.4);
      dot(heading, 0.55, r * 0.14, [240, 220, 220], 0.8);
      break;
    case 'Cocoon':
      // Silk wrapped round it in bands.
      for (let i = -2; i <= 2; i++) {
        const cx = x + ux * r * i * 0.4;
        const cy = y + uy * r * i * 0.4;
        const half = r * 0.78 * Math.sqrt(Math.max(0.1, 1 - (i * 0.4 / 1.35) ** 2));
        pen.line(cx - uy * half + ux * r * 0.12, cy + ux * half + uy * r * 0.12, cx + uy * half - ux * r * 0.12, cy - ux * half - uy * r * 0.12, w(0.06), [255, 250, 235], 0.6);
      }
      break;
    case 'Halo':
      // A ring of light floating round it.
      pen.circle(x, y, r * 1.55, w(0.1), [255, 245, 200], 0.6 + 0.2 * Math.sin(t * 2));
      pen.soft(x, y, r * 1.8, [255, 240, 190], 0.25);
      break;
    case 'Mender':
      // Stitches across its four lobes.
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        for (let j = -1; j <= 1; j++) ray(a + j * 0.2, 0.8, 1.05, w(0.05), [255, 255, 255], 0.75);
      }
      break;
    case 'Purger':
      // A wide pale mouth ahead.
      pen.circle(x + ux * r * 0.78, y + uy * r * 0.78, r * 0.26, w(0.09), [255, 255, 255], 0.85);
      pen.disc(x + ux * r * 0.78, y + uy * r * 0.78, r * 0.15 * (0.8 + 0.2 * Math.sin(t * 4)), [60, 30, 40], 0.7);
      break;
    case 'Seedbed':
      // Seeds in a ring at its heart.
      for (let i = 0; i < 6; i++) dot((i / 6) * Math.PI * 2 + t * 0.2, 0.42, r * 0.11, [110, 85, 40], 0.85);
      pen.disc(x, y, r * 0.2, [250, 230, 120], 0.8);
      break;
    case 'Lancet':
      // A bright point and antibody marks along its shaft.
      pen.disc(x + ux * r * 1.55, y + uy * r * 1.55, r * 0.12, [255, 255, 255], 0.95);
      for (const side of [-1, 1]) {
        const bx = x - uy * r * 0.4 * side;
        const by = y + ux * r * 0.4 * side;
        pen.line(bx, by, bx + ux * r * 0.3, by + uy * r * 0.3, w(0.05), [150, 190, 255], 0.8);
      }
      break;
    case 'Mantle':
      // A loose membrane wobbling round it.
      for (let i = 0; i < 16; i++) {
        const a0 = (i / 16) * Math.PI * 2;
        const a1 = ((i + 1) / 16) * Math.PI * 2;
        const d0 = 1.4 + 0.06 * Math.sin(t * 2 + i * 1.3);
        const d1 = 1.4 + 0.06 * Math.sin(t * 2 + (i + 1) * 1.3);
        ray(a0, d0, d1, w(0.05), [180, 215, 255], 0.55, a1);
      }
      break;
    case 'Vaccine': {
      // A capsule: two halves and an antibody mark.
      const spin = t * 0.6 + id;
      const cx = Math.cos(spin + Math.PI / 2);
      const cy = Math.sin(spin + Math.PI / 2);
      pen.line(x - cx * r * 0.7, y - cy * r * 0.7, x + cx * r * 0.7, y + cy * r * 0.7, w(0.08), [120, 170, 220], 0.7);
      dot(spin, 0.55, r * 0.2, [150, 200, 255], 0.6);
      break;
    }
    case 'Happy Parasite':
      // Hooks forward, and a small bright eye.
      for (const k of [-0.4, 0, 0.4]) ray(heading + k, 1.05, 1.5, w(0.1), [215, 235, 120], 0.9, heading + k * 0.6);
      dot(heading - 0.6, 0.5, r * 0.16, [255, 255, 230], 0.9);
      break;
    case 'Happy Frenzy':
      // Calm sparks: slower, warmer than the frenzy.
      for (let i = 0; i < 6; i++) ray((i / 6) * Math.PI * 2 + t * 0.5, 1.05, 1.25, w(0.09), [255, 190, 100], 0.75);
      break;
    case 'Hive':
      // Cells of a comb, a few of them lit.
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
        const lit = Math.sin(t * 2 + i * 1.7) > 0.4;
        pen.circle(x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.2, w(0.05), [110, 90, 30], 0.7);
        if (lit) dot(a, 0.5, r * 0.12, [240, 210, 90], 0.8);
      }
      break;
    case 'Rabid':
      // Foam at its front, trembling.
      for (let i = 0; i < 6; i++) dot(heading + (i - 2.5) * 0.22 + Math.sin(t * 20 + i) * 0.05, 0.8 + 0.05 * Math.sin(t * 15 + i), r * 0.1, [255, 245, 240], 0.85);
      break;
    case 'Ravager':
      // Dark pincers' tips.
      dot(heading + 0.45, 1.25, r * 0.12, [40, 10, 15], 0.9);
      dot(heading - 0.45, 1.25, r * 0.12, [40, 10, 15], 0.9);
      break;
  }
}
