/**
 * The mandrake's body (owner 2026-12-14: make it look much better; our own design): one sculpted root with a
 * face pressed out of its skin, knuckled roots at its crown, two root arms over the rim and fine root hairs.
 * Its leaves are the houseplant rules' (Houseplants.ts).
 */
import * as THREE from 'three';
import { mandrakeCrown, mandrakeGrown, MANDRAKE_FACING, type Rim } from './Houseplants.js';
import { crease, grain, noise, root, Skin, type P } from './Sculpt.js';

/** The body's radius up its height: fat belly, a pinch under the chin, a broad head, a blunt crown. */
const PROFILE: readonly (readonly [number, number])[] = [[-0.015, 0.056], [0.02, 0.077], [0.055, 0.078], [0.085, 0.063], [0.11, 0.066], [0.14, 0.078], [0.185, 0.082], [0.22, 0.074], [0.245, 0.054], [0.26, 0.026], [0.266, 0.002]];

let skin: THREE.MeshStandardMaterial | undefined;

function radius(y: number): number {
  for (let i = 1; i < PROFILE.length; i++) {
    const [y0, r0] = PROFILE[i - 1]!;
    const [y1, r1] = PROFILE[i]!;
    if (y <= y1) return r0 + (r1 - r0) * Math.max(0, (y - y0) / (y1 - y0));
  }
  return 0.002;
}

/** A soft bump: 1 at its middle (`round` from the face's front, height), falling off over `w` metres across and `h` up. */
function blob(round: number, y: number, r: number, at: number, y0: number, w: number, h: number, sharp = 1): number {
  const d = (((round - at) * r) / w) ** 2 + ((y - y0) / h) ** 2;
  return Math.exp(-(d ** sharp));
}

/** The skin at a point: how far it stands off the profile, and its colour. */
function face(round: number, y: number, x: number, z: number): { push: number; c: P } {
  const r = radius(y);
  const b = (at: number, y0: number, w: number, h: number, sharp = 1): number => blob(round, y, r, at, y0, w, h, sharp);
  let push = 0;
  let dark = 0;
  let pale = 0;
  for (const side of [-1, 1]) {
    // A heavy brow that dips to the middle, deep sockets, shut lids bulging in them with a slit across.
    const inward = side * round;
    const browY = 0.199 + (inward - 0.34) * 0.022;
    const brow = b(side * 0.36, browY, 0.025, 0.0075);
    const socket = b(side * 0.34, 0.181, 0.018, 0.011);
    const lid = b(side * 0.34, 0.181, 0.012, 0.0068, 1.6);
    const slit = b(side * 0.34, 0.1775 + ((round - side * 0.34) * 2) ** 2 * 0.012, 0.0125, 0.0016);
    push += brow * 0.017 - socket * 0.012 + lid * 0.0095 - slit * 0.0045;
    pale += brow * 0.5 + lid * 0.25;
    dark += socket * 0.35 + slit * 1.1;
    // Cheeks, the folds from nose to mouth corners, ear-like knots.
    push += b(side * 0.52, 0.156, 0.019, 0.014) * 0.012 - b(side * 0.3, 0.148 - (inward - 0.3) * 0.03, 0.006, 0.017) * 0.006 + b(side * 1.55, 0.175, 0.012, 0.022) * 0.022;
    dark += b(side * 0.3, 0.147, 0.006, 0.017) * 0.45;
    pale += b(side * 0.52, 0.158, 0.016, 0.012) * 0.3;
    const nostril = b(side * 0.11, 0.1575, 0.0042, 0.0034, 2);
    push -= nostril * 0.006;
    dark += nostril * 0.9;
  }
  // A long knobbed nose, then a wide open wailing mouth between two thick lips, and a jutting chin.
  const bridge = b(0, 0.18, 0.007, 0.016);
  const tip = b(0, 0.166, 0.012, 0.0095);
  const hole = b(0, 0.124 - ((round * r) / 0.028) ** 2 * 0.006, 0.027, 0.0125, 3);
  const upper = b(0, 0.142 - ((round * r) / 0.03) ** 2 * 0.009, 0.029, 0.0052);
  const lower = b(0, 0.104 - ((round * r) / 0.03) ** 2 * 0.002, 0.026, 0.0075);
  push += bridge * 0.008 + tip * 0.024 - hole * 0.026 + upper * 0.011 + lower * 0.018 + b(0, 0.084, 0.022, 0.009) * 0.011;
  pale += tip * 0.45 + lower * 0.3 + upper * 0.2;
  dark += hole * 1.7;
  // The rest of the skin: lumps, then wrinkles that run round the belly and neck, quieter on the face.
  const quiet = 1 - 0.9 * b(0, 0.15, 0.056, 0.064, 4);
  const lumps = (noise(x * 55, y * 55, z * 55) - 0.5) * 0.012 + (noise(x * 130, y * 130, z * 130) - 0.5) * 0.0042;
  const folds = crease(x * 26, y * 95 + noise(x * 40, y * 20, z * 40) * 2.2, z * 26);
  const fine = crease(x * 110, y * 150, z * 110);
  // Warts, pores and the dark eyes of a tuber where rootlets broke off.
  const wart = Math.max(0, noise(x * 190 + 7, y * 190, z * 190) - 0.62) * 2.6;
  const pit = Math.max(0, noise(x * 88, y * 88 + 3, z * 88) - 0.74) * 3.8;
  const flake = crease(x * 62 + 9, y * 62, z * 62);
  push += lumps * 1.2 * quiet - folds * 0.0055 * quiet - fine * 0.0016 * (0.3 + quiet * 0.7) - flake * 0.0016 * quiet + wart * 0.0038 * quiet - pit * 0.004 * quiet;
  dark += folds * 0.65 * quiet + fine * 0.3 * (0.4 + quiet * 0.6) + flake * 0.22 * quiet + pit * 0.7 * quiet + Math.max(0, -lumps) * 40 * quiet;
  pale += wart * 0.35;
  pale += Math.max(0, lumps) * 40;
  // Ochre skin, ruddy in patches and towards the crown, soil-stained at the foot.
  const patch = noise(x * 21 + 4, y * 21, z * 21);
  const ruddy = Math.max(0, Math.min(1, (y - 0.19) * 16 + (patch - 0.55) * 2.4));
  const soil = Math.max(0, 1 - y / 0.045) * 0.7;
  const mix = (a: number, to: number, t: number): number => a + (to - a) * t;
  const base = [176, 128, 72] as const;
  const c = base.map((v, k) => {
    let out = mix(v, [126, 68, 46][k]!, ruddy);
    out = mix(out, [212, 172, 112][k]!, Math.min(0.8, pale));
    out = mix(out, [86, 62, 42][k]!, soil);
    out = mix(out, [58, 30, 18][k]!, Math.min(1, dark) * 0.8);
    out = mix(out, [20, 8, 6][k]!, Math.max(0, dark - 1));
    // Grain of the skin itself: freckled light and dark.
    return out * (0.84 + noise(x * 260, y * 260, z * 260) * 0.2 + noise(x * 75 + 2, y * 75, z * 75) * 0.14);
  }) as unknown as P;
  return { push, c };
}

/** The whole creature but its leaves, at a progress; `rim` is the pot's, for the arms to lie over. */
export function mandrakeMesh(seed: number, progress: number, rim: Rim): THREE.Mesh {
  skin ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.66, bumpMap: grain(), bumpScale: 3.2 });
  const s = mandrakeGrown(progress);
  const out = new Skin();
  const at = (round: number, y: number, proud: number): P => {
    const rr = radius(y) + proud;
    return [Math.sin(MANDRAKE_FACING + round) * rr, y, Math.cos(MANDRAKE_FACING + round) * rr];
  };
  out.grid(280, 340, true, (i, j) => {
    const y = -0.015 + 0.281 * (i / 280);
    const round = (j / 340) * Math.PI * 2 - Math.PI;
    const here = at(round, y, 0);
    const f = face(round, y, here[0], here[2]);
    // The lathe runs from the chin's front round to the same place behind, so nothing is mirrored.
    const p = at(round, y, i === 280 ? 0 : f.push);
    return { p: [p[0] * s, p[1] * s, p[2] * s], c: f.c };
  });
  const scaled = (p: readonly P[]): P[] => p.map((q) => [q[0] * s, q[1] * s, q[2] * s]);
  // The crown: gnarled roots that twist up out of the head, holding the leaf stalks.
  mandrakeCrown(seed).forEach((path, i) => root(out, scaled(path), 0.019 * s, 0.0085 * s, 0.85, seed + i * 3));
  /** A kinked rootlet from a point, heading `dir`, that may fork once; hairs along it. */
  const twig = (from: P, dir: P, len: number, r0: number, sd: number, forks: number): void => {
    const path: P[] = [from];
    for (let n = 1; n <= 4; n++) {
      const q = path[n - 1]!;
      const j = (k: number): number => (noise(sd * 1.7 + n * 3.1, k, seed) - 0.5) * 1.1;
      path.push([q[0] + (dir[0] + j(1)) * (len / 4), q[1] + (dir[1] + j(2) - n * 0.12) * (len / 4), q[2] + (dir[2] + j(3)) * (len / 4)]);
    }
    root(out, path, r0, 0.0006, 0.35, sd);
    if (forks > 0) twig(path[2]!, [dir[0] + noise(sd, 1, 1) - 0.5, dir[1] - 0.2, dir[2] + noise(sd, 2, 2) - 0.5], len * 0.6, r0 * 0.55, sd + 17, forks - 1);
    for (let n = 1; n < 4; n++) {
      const q = path[n]!;
      const e = (k: number): number => (noise(sd + n * 5.3, k, 9) - 0.5) * 0.03;
      root(out, [q, [q[0] + e(1), q[1] + e(2) - 0.004, q[2] + e(3)]], 0.0007, 0.0002, 0.1, sd + n);
    }
  };
  // Two arms flopped over the rim: each a twist of three roots that frays into a tangle of fingers.
  const reach = Math.max(0, Math.min(1, (progress - 0.2) / 0.55));
  if (reach > 0) {
    for (const side of [-1, 1]) {
      const a = Math.PI / 2 - MANDRAKE_FACING - side * (1.28 + noise(seed, side, 0) * 0.3);
      const R = rim.r * (rim.square?.(a) ?? 1) + 0.022;
      const p = (dist: number, y: number, swing = 0): P => [Math.cos(a + swing) * dist, y, Math.sin(a + swing) * dist];
      const whole = [p(0.035, 0.08 * s), p(0.092 * s, 0.104 * s, side * 0.12), p(R * 0.62, rim.y + 0.022, -side * 0.08), p(R * 0.9, rim.y + 0.034), p(R + 0.012, rim.y + 0.01, side * 0.05), p(R + 0.022, rim.y - 0.04, side * 0.13), p(R + 0.026, rim.y - 0.08, side * 0.1)];
      const count = Math.max(3, Math.round(whole.length * reach));
      const spine = new THREE.CatmullRomCurve3(whole.slice(0, count).map((q) => new THREE.Vector3(...q)));
      const frames = spine.computeFrenetFrames(30, false);
      // A knotted shoulder where it leaves the body.
      root(out, scaled([at(Math.atan2(side, 0.15) * 1.05, 0.075, -0.03), [whole[1]![0] / s, whole[1]![1] / s, whole[1]![2] / s]]), 0.028 * s, 0.013 * s, 0.3, seed + side * 7);
      let hand: P = whole[0]!;
      for (let strand = 0; strand < 3; strand++) {
        const path: P[] = [];
        for (let n = 0; n <= 30; n++) {
          const u = n / 30;
          const c = spine.getPointAt(u);
          const turnAt = strand * 2.1 + u * 9;
          const wide = 0.0095 * (1 - u * 0.6) * (0.4 + s * 0.6);
          const nn = frames.normals[n]!;
          const bb = frames.binormals[n]!;
          path.push([c.x + (nn.x * Math.cos(turnAt) + bb.x * Math.sin(turnAt)) * wide, c.y + (nn.y * Math.cos(turnAt) + bb.y * Math.sin(turnAt)) * wide, c.z + (nn.z * Math.cos(turnAt) + bb.z * Math.sin(turnAt)) * wide]);
        }
        root(out, path, (0.015 - strand * 0.0022) * s, 0.0045, 0.3, seed + side * 11 + strand * 5);
        hand = path[path.length - 1]!;
        // A side rootlet part-way down the arm.
        const mid = path[9 + strand * 7]!;
        twig(mid, [Math.cos(a + strand - 1) * 0.5, -0.4 + strand * 0.4, Math.sin(a + strand - 1) * 0.5], 0.035, 0.0032, seed + side * 31 + strand, 0);
      }
      if (count < whole.length) continue;
      for (let f = -2; f <= 2; f++) {
        twig(hand, [Math.cos(a) * 0.3 - Math.sin(a) * f * 0.3, -0.85, Math.sin(a) * 0.3 + Math.cos(a) * f * 0.3], 0.045 + noise(seed + f, side, 2) * 0.04, 0.0046, seed + f * 3 + side * 41, 1);
      }
    }
  }
  // Roots running out over the soil from its foot.
  for (let i = 0; i < 7; i++) {
    const round = i * 0.9 + noise(i, seed, 4);
    const len = 0.04 + noise(i, seed, 5) * 0.05;
    root(out, scaled([at(round, 0.035, -0.012), at(round + 0.08, 0.008, 0.012), at(round - 0.05, 0.004, len * 0.6), at(round + 0.12, -0.006, len)]), 0.011 * s, 0.0016, 0.3, seed + i * 13);
  }
  // Fine root hairs all over the lower body and a few off the chin and crown.
  for (let i = 0; i < 90; i++) {
    const round = noise(i, seed, 0.3) * Math.PI * 4;
    const y = 0.012 + noise(i, seed, 1.7) * 0.2;
    if (Math.abs(Math.atan2(Math.sin(round), Math.cos(round))) < 0.75 && y > 0.07) continue;
    const len = 0.008 + noise(i, seed, 2.9) * 0.028;
    root(out, scaled([at(round, y, -0.004), at(round + 0.1, y - len * 0.2, len * 0.6), at(round + 0.18, y - len, len * 0.8)]), 0.0014 * s, 0.0003, 0.1, i);
  }
  const mesh = new THREE.Mesh(out.build(), skin);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
