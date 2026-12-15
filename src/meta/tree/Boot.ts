/**
 * The old boot (owner's reference photos, 2026-12-14): a soft brown leather work boot with a high round toe, a
 * dip at the instep, a tall wavy-mouthed leg, a flat sole with a separate heel, and thin laces trailing on the
 * floor. The leg's lathe (TreePots3D) is the inside that holds the soil; this is the boot round it.
 */
import * as THREE from 'three';
import { crease, noise, pebbles, Skin, type P } from './Sculpt.js';

/** Which way the toe points, as atan2(z, x). */
const TOE = 2.5;

let leather: THREE.MeshPhysicalMaterial | undefined;
let lace: THREE.MeshStandardMaterial | undefined;
let dull: THREE.MeshStandardMaterial | undefined;

/** Piecewise-linear through (at, value) pairs. */
function through(pairs: readonly (readonly [number, number])[], s: number): number {
  for (let i = 1; i < pairs.length; i++) {
    const [s0, v0] = pairs[i - 1]!;
    const [s1, v1] = pairs[i]!;
    if (s <= s1) return v0 + (v1 - v0) * Math.max(0, (s - s0) / (s1 - s0));
  }
  return pairs[pairs.length - 1]![1];
}

/** The front from the sole up (x, height): round toe, its high dome, the dip at the instep, then the shin. */
const FRONT: readonly (readonly [number, number])[] = [[0.335, 0], [0.374, 0.018], [0.396, 0.053], [0.397, 0.097], [0.379, 0.14], [0.341, 0.177], [0.283, 0.199], [0.223, 0.19], [0.178, 0.17], [0.146, 0.182], [0.131, 0.215], [0.129, 0.253], [0.15, 0.3]];
/** Back and side reach by height: a heel that curves out, a waist at the ankle, a mouth that flares. */
const BACK = [[0, 0.142], [0.018, 0.165], [0.055, 0.183], [0.095, 0.174], [0.135, 0.146], [0.175, 0.126], [0.215, 0.128], [0.26, 0.141], [0.3, 0.162]] as const;
const WIDTH = [[0, 0.118], [0.015, 0.14], [0.048, 0.158], [0.095, 0.15], [0.14, 0.132], [0.18, 0.12], [0.235, 0.127], [0.3, 0.155]] as const;
/** How much the toe's dome draws in from side to side as it rises. */
const DOME = [[0, 0.94], [0.05, 1.04], [0.1, 0.97], [0.145, 0.82], [0.18, 0.64], [0.2, 0.46]] as const;
/** A foot's plan: wide at the ball, a waist at the arch (a factor on the half width along the boot). */
const PLAN = [[-0.2, 0.97], [-0.09, 1.02], [0.04, 0.9], [0.14, 0.98], [0.24, 1.09], [0.33, 1], [0.4, 0.92]] as const;

/** `foot`: the pot's lowest point (negative). */
export function bootParts(foot: number): THREE.Object3D {
  // Waxed, pebbled leather: a soft broad sheen over a matte grain.
  leather ??= new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.3, clearcoatRoughness: 0.38, vertexColors: true, bumpMap: pebbles(), bumpScale: 0.9, side: THREE.DoubleSide });
  lace ??= new THREE.MeshStandardMaterial({ color: 0x2b160c, roughness: 0.6 });
  dull ??= new THREE.MeshStandardMaterial({ color: 0x140a05, roughness: 0.7, metalness: 0.3 });
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material): THREE.Mesh => {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = m.receiveShadow = true;
    g.add(m);
    return m;
  };
  // In the boot's own frame: x towards the toe, z across.
  const [cx, cz] = [Math.cos(TOE), Math.sin(TOE)];
  const turn = (x: number, y: number, z: number): [number, number, number] => [x * cx - z * cz, y, x * cz + z * cx];
  const base = foot + 0.05;
  const top = -0.002 - base;
  const pts = FRONT.map(([x, h]) => [x, Math.min(h, top)] as const);
  pts[pts.length - 1] = [pts[pts.length - 1]![0], top];
  const run = [0];
  for (let i = 1; i < pts.length; i++) run.push(run[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  const along = (v: number, k: 0 | 1): number => through(run.map((r, i) => [r / run[run.length - 1]!, pts[i]![k]] as const), v);
  /** A point of the upper, `v` up it and `a` round it (0 at the toe), `proud` off the leather. */
  const upper = (v: number, a: number, proud: number): [number, number, number] => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    // The front follows the toe and instep; the back simply climbs.
    const fx = along(v, 0);
    const near = Math.max(0, c);
    const h = v * top + (along(v, 1) - v * top) * near * near * (3 - 2 * near);
    const e = c > 0 ? 0.92 : 1;
    const x = Math.sign(c) * Math.abs(c) ** e * (c > 0 ? fx : through(BACK, h));
    const dome = 1 - (1 - through(DOME, along(v, 1))) * Math.max(0, Math.min(1, (x - 0.12) / 0.14));
    let z = Math.sign(s) * Math.abs(s) ** e * through(WIDTH, h) * dome * (1 + (through(PLAN, x) - 1) * Math.max(0, Math.min(1, (0.2 - h) / 0.1)));
    // Slumped with wear: the leg leans and bulges, never true.
    z += (noise(x * 9, h * 9, a) - 0.5) * 0.016 * Math.min(1, h / 0.05) * (1 - Math.max(0, Math.min(1, (h - top + 0.03) / 0.03)));
    const k = 1 + proud / Math.max(0.05, Math.hypot(x, z));
    // The mouth is wavy, dipping in front and pulled to a peak at the heel.
    const mouth = Math.max(0, (v - 0.82) / 0.18) ** 2 * (0.006 + 0.008 * Math.sin(a * 3 + 1) + 0.022 * Math.max(0, -c) ** 6);
    return turn(x * k, base + h + Math.max(0, mouth) + Math.max(0, x - 0.24) ** 2 * 0.9 * Math.max(0, 1 - h / 0.08), z * k);
  };
  const mix = (from: number, to: number, t: number): number => from + (to - from) * Math.max(0, Math.min(1, t));
  const out = new Skin();
  out.grid(230, 280, true, (i, j) => {
    const v = i / 230;
    const a = (j / 280) * Math.PI * 2 - Math.PI;
    const h = along(v, 1);
    const flat = upper(v, a, 0);
    const off = Math.abs(a);
    let proud = 0;
    let dark = 0;
    // Deep soft creases fanning out from the instep where the foot has bent a thousand times.
    const bend = Math.exp(-(((h - 0.162) / 0.035) ** 2)) * Math.exp(-((a / 1.5) ** 2));
    const fold = crease((h - 0.17) * 55 + off * 3.2 + noise(a * 3, h * 20, 1) * 1.6, off * 0.8, 4);
    proud += -fold * 0.009 * bend + bend * 0.002;
    dark += fold * bend * 0.75;
    // The front of the leg is open: a dark slit and tongue between two thick edges.
    if (h > 0.176 && v > 0.55) {
      if (off < 0.2) { proud -= 0.014; dark += 0.75; }
      else if (off < 0.3) proud += 0.006;
    }
    // One seam round below the mouth, and the mouth's rolled lip.
    const seam = Math.abs(h - (top - 0.042));
    if (seam < 0.0035 && v > 0.6) { proud -= 0.0025; dark += 0.6; }
    if (v > 0.95) proud += Math.sin(((v - 0.95) / 0.05) * Math.PI) * 0.009;
    const n = noise(flat[0] * 18, flat[1] * 18, flat[2] * 18);
    const fine = noise(flat[0] * 90, flat[1] * 90, flat[2] * 90);
    const scratch = crease(flat[0] * 30 + flat[1] * 55, flat[2] * 30 - flat[1] * 12, 2) * Math.max(0, noise(flat[0] * 12, flat[1] * 12, flat[2] * 12) - 0.45) * 2.5;
    proud += (noise(flat[0] * 24 + 4, flat[1] * 24, flat[2] * 24) - 0.5) * 0.006;
    // Rubbed lighter on the toe's crown and the heel; darker down by the sole.
    const rub = Math.max(0, 1 - Math.hypot(flat[0] - turn(0.34, 0, 0)[0], (h - 0.16) * 2, flat[2] - turn(0.34, 0, 0)[2]) / 0.2);
    const c = [146, 78, 40].map((base0, k) => {
      let q = base0 * (0.78 + n * 0.4 + fine * 0.1 - scratch * 0.07);
      q = mix(q, [186, 120, 70][k]!, rub * 0.75);
      q = mix(q, [56, 26, 14][k]!, Math.max(0, 1 - h / 0.035) * 0.55);
      return mix(q, [26, 10, 5][k]!, dark);
    }) as unknown as P;
    return { p: upper(v, a, proud), c };
  });
  add(out.build(), leather);

  // The sole: flat slabs of the same leather, a black welt above, the arch lifted between toe and heel.
  const outline = (a: number, grow: number): [number, number] => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    const e = c > 0 ? 0.92 : 1;
    const x = Math.sign(c) * Math.abs(c) ** e * ((c > 0 ? 0.365 : 0.158) + grow);
    const z = Math.sign(s) * Math.abs(s) ** e * (0.138 + grow) * through(PLAN, x);
    return [x, z];
  };
  const layers: readonly (readonly [number, number, P])[] = [
    [0, -0.018, [62, 30, 16]], [0.003, 0.002, [86, 44, 22]], [0.009, 0.014, [112, 58, 30]], [0.019, 0.017, [124, 64, 32]], [0.028, 0.012, [100, 50, 26]], [0.033, -0.001, [26, 11, 6]], [0.043, 0.006, [34, 15, 8]], [0.049, 0.004, [62, 30, 16]], [0.056, -0.022, [70, 32, 16]],
  ];
  const sole = new Skin();
  sole.grid(layers.length - 1, 260, true, (i, j) => {
    const [h, grow, colour] = layers[i]!;
    const a = (j / 260) * Math.PI * 2 - Math.PI;
    const wave = (noise(a * 7, i, 3) - 0.5) * 0.006;
    const [x, z] = outline(a, grow + wave);
    // Under the arch the sole is thin and clear of the floor; the toe turns up.
    const arch = Math.exp(-(((x - 0.03) / 0.05) ** 4)) * 0.02 * Math.max(0, 1 - h / 0.033);
    const n = 0.84 + noise(x * 60, h * 60, z * 60) * 0.34;
    return { p: turn(x, foot + h + arch + Math.max(0, x - 0.24) ** 2 * 0.9, z), c: [colour[0] * n, colour[1] * n, colour[2] * n] };
  });
  add(sole.build(), leather);

  // Eyelets down the two edges of the opening, one crossing and a knot low on the instep.
  const vAt = (h: number): number => {
    for (let v = 1; v > 0.4; v -= 0.005) if (along(v, 1) <= h) return v;
    return 0.6;
  };
  const eyeAt = (i: number, side: number): THREE.Vector3 => new THREE.Vector3(...upper(vAt(0.186 + i * 0.028), side * 0.37, 0.008));
  const eye = new THREE.TorusGeometry(0.0085, 0.0032, 8, 18);
  const cord = (p: THREE.Vector3[], r = 0.0034): void => { add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 80, r, 7), lace!); };
  for (let i = 0; i < 4; i++) {
    for (const side of [-1, 1]) {
      const p = eyeAt(i, side);
      const m = add(eye, dull);
      m.position.copy(p);
      m.lookAt(p.clone().add(new THREE.Vector3(cx - cz * side * 0.4, 0.1, cz + cx * side * 0.4)));
      if (i < 3) cord([p, new THREE.Vector3(...upper(vAt(0.2 + i * 0.028), 0, 0.006 + (side > 0 ? 0.004 : 0))), eyeAt(i + 1, -side)]);
    }
  }
  // The loose ends: over the side of the foot, down to the floor and snaking away.
  const floor = foot + 0.004;
  const free = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(...turn(x, y, z));
  for (const [side, far] of [[1, 1], [-1, 0.55]] as const) {
    cord([
      eyeAt(2, side),
      new THREE.Vector3(...upper(vAt(0.188), side * 0.75, 0.014)),
      new THREE.Vector3(...upper(0.3, side * 0.95, 0.014)),
      new THREE.Vector3(...upper(0.09, side * 1.05, 0.03)),
      free(0.14, floor, side * 0.2),
      free(0.14 + 0.07 * far, floor, side * (0.2 + 0.07 * far)),
      free(0.08 + 0.05 * far, floor, side * (0.2 + 0.14 * far)),
      free(0.04 - 0.08 * far, floor, side * (0.22 + 0.16 * far)),
    ]);
  }
  // Short frayed ends at the knot.
  for (let i = 0; i < 4; i++) {
    const side = i % 2 ? 1 : -1;
    cord([eyeAt(0, side), new THREE.Vector3(...upper(vAt(0.181), side * (0.2 + i * 0.12), 0.016)), new THREE.Vector3(...upper(vAt(0.174), side * (0.5 + i * 0.12), 0.012))], 0.0022);
  }
  return g;
}
