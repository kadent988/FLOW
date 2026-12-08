/**
 * Hyper-mutation body outlines (owner 2026-12-08: every hyper its own model; hand-designed hypers,
 * support pairs generated from their parents). Pure shapes only: how far the rim reaches at `angle`
 * (radians in the shape's own frame, 0 is ahead for shapes that face their heading), as a multiple of
 * the round rim. Shapes are proposals for the owner's playtest.
 */

/** Hand-designed hyper outlines; ids from 20 so they never meet the other FORMs. */
export const HYPER_FORM = {
  quils: 20,
  fortress: 21,
  panacea: 22,
  outbreak: 23,
  angler: 24,
  harpoon: 25,
  bloodletter: 26,
  burr: 27,
  pearl: 28,
  coral: 29,
  clam: 30,
  cocoon: 31,
  halo: 32,
  mender: 33,
  purger: 34,
  seedbed: 35,
  lancet: 36,
  mantle: 37,
  vaccine: 38,
  happyParasite: 39,
  happyFrenzy: 40,
  hive: 41,
  rabid: 42,
  ravager: 43,
} as const;

/** Generated support-pair outlines: GENERATED_FORM + the pair's number (0..). */
export const GENERATED_FORM = 100;

const up = (v: number, p: number): number => Math.pow(Math.max(0, v), p);

/** A small fixed hash in [0, 1) for a pair's number and a slot (the generated shapes' dice). */
export function formHash(n: number, slot: number): number {
  const v = Math.sin(n * 127.1 + slot * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/** The rim of a hyper outline, or 1 for ids that are not one. */
export function hyperRim(form: number, a: number): number {
  const c = Math.cos(a);
  const s = Math.sin(a);
  if (form >= GENERATED_FORM) {
    // A support pair: lobes and a second ripple from its own dice, never far from round.
    const n = form - GENERATED_FORM;
    const lobes = 3 + Math.floor(formHash(n, 1) * 5);
    const amp = 0.06 + 0.1 * formHash(n, 2);
    const ripple = 7 + Math.floor(formHash(n, 3) * 6);
    return 1 + amp * Math.cos(lobes * a + 6.3 * formHash(n, 4)) + 0.04 * Math.cos(ripple * a + 6.3 * formHash(n, 5));
  }
  switch (form) {
    case HYPER_FORM.quils: return 0.9 + 0.48 * up(Math.cos(a * 14), 24); // an urchin of long needles
    case HYPER_FORM.fortress: {
      // A squared block with a tower on each corner.
      const sq = 1 / Math.pow(Math.pow(Math.abs(c), 4) + Math.pow(Math.abs(s), 4), 0.25);
      return 0.86 * sq + 0.1 * up(Math.cos(a * 4 - Math.PI), 10);
    }
    case HYPER_FORM.panacea: return 0.92 + 0.2 * up(Math.abs(Math.cos(a * 4)), 3); // an eight-pointed soft star
    case HYPER_FORM.outbreak: return 1 + 0.2 * up(Math.cos(a * 3 + 0.5), 4) + 0.1 * up(Math.cos(a * 5 + 2.1), 6); // budding
    case HYPER_FORM.angler: return 0.92 + 0.12 * c - 0.18 * up(c, 30) + 0.05 * up(Math.cos(a * 10), 8) * (c > 0 ? 1 : 0); // a deep-sea fish, jaw ahead
    case HYPER_FORM.harpoon: return 0.8 + 0.65 * up(c, 12) + 0.18 * up(Math.cos(a - 2.6), 30) + 0.18 * up(Math.cos(a + 2.6), 30); // a barbed point
    case HYPER_FORM.bloodletter: return 0.92 + 0.28 * up(Math.sin(a * 5), 14) * (0.6 + 0.4 * Math.sin(a * 5 + 1)); // hooked blades
    case HYPER_FORM.burr: return 0.95 + 0.17 * up(Math.cos(a * 11), 4); // a seed head of short hooks
    case HYPER_FORM.pearl: return 1 + 0.025 * Math.cos(a * 2); // almost a perfect sphere
    case HYPER_FORM.coral: return 0.84 + 0.36 * up(Math.cos(a * 5), 3) * (0.75 + 0.25 * Math.cos(a * 15)); // branches
    case HYPER_FORM.clam: return 1 / Math.sqrt((c / 0.82) ** 2 + (s / 1.2) ** 2) - 0.28 * up(c, 24); // two valves, open ahead
    case HYPER_FORM.cocoon: return 1 / Math.sqrt((c / 1.35) ** 2 + (s / 0.78) ** 2); // a long wrapped case
    case HYPER_FORM.halo: return 1 + 0.02 * Math.cos(a * 6);
    case HYPER_FORM.mender: return 1 + 0.13 * Math.cos(a * 4); // four soft lobes
    case HYPER_FORM.purger: return (1 / Math.sqrt((c / 1.4) ** 2 + (s / 0.75) ** 2)) * (1 + 0.1 * up(c, 2)) - 0.22 * up(c, 40); // long, a wide mouth ahead
    case HYPER_FORM.seedbed: return 0.9 + 0.22 * up(Math.abs(Math.cos(a * 3)), 2); // six petals
    case HYPER_FORM.lancet: return 0.72 + 0.95 * up(c, 18) + 0.12 * up(-c, 4); // a slim needle
    case HYPER_FORM.mantle: return 1 + 0.03 * Math.cos(a * 3);
    case HYPER_FORM.vaccine: return 1 / Math.max(Math.abs(c) / 1.3, Math.pow(Math.pow(Math.abs(c) / 1.3, 6) + Math.pow(Math.abs(s) / 0.72, 6), 1 / 6)); // a capsule
    case HYPER_FORM.happyParasite: return 1 + 0.16 * c - 0.1 * up(-Math.cos(a * 2), 2); // a bean
    case HYPER_FORM.happyFrenzy: return 0.96 + 0.12 * Math.abs(Math.sin(a * 6)); // tamed zigzags
    case HYPER_FORM.hive: {
      // A hexagon.
      const k = Math.PI / 3;
      const m = ((a % k) + k) % k;
      return Math.cos(Math.PI / 6) / Math.cos(m - Math.PI / 6);
    }
    case HYPER_FORM.rabid: return 0.95 + 0.09 * Math.cos(a * 7 + 0.4) + 0.07 * Math.cos(a * 13 + 2.2) + 0.05 * Math.cos(a * 19 + 4.1); // jagged, foaming
    case HYPER_FORM.ravager: return 0.85 + 0.45 * up(Math.cos(a - 0.45), 14) + 0.45 * up(Math.cos(a + 0.45), 14); // pincers ahead
  }
  return 1;
}
