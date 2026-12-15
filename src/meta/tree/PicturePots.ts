/**
 * The pots from the owner's picture and list (2026-12-14). Names are proposals; rarity is not decided.
 *
 * Like NoveltyPots, each is a lathe pot holding the soil. Irregular ones also bend that lathe (`warp`), and some
 * add modelled parts. A warp may only move the inside wall outwards, or the soil would show through it.
 */
import * as THREE from 'three';
import { softDot, mix, mulc, paintedTextures, wrapFbm, wrapNoise } from './TreeLook3D.js';
import { add, blob, brassMaterial, front, limb, line, paint, slab, wallAt } from './NoveltyPots.js';
import type { Pot3, Profile } from './TreePots3D.js';

type Surface = Pot3['surface'];
type RGB = readonly [number, number, number];

const clamp = (t: number): number => Math.max(0, Math.min(1, t));
const smooth = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const rand = (n: number): number => Math.abs(Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1;
/** The lathe's share round at an angle in the front frame (0 faces the opening camera, + is to its right). */
const uAt = (a: number): number => (a + 0.5) / (Math.PI * 2);
/** The shortest way from one share round to another. */
const du = (a: number, b: number): number => a - b - Math.round(a - b);
/** A lathe vertex's angle in the front frame. */
const frontAngle = (x: number, z: number): number => Math.atan2(x, z) - 0.5;

/** The profile of a round belly: an ellipse from the foot up to the mouth. */
const belly = (R: number, cy: number, down: number, up: number, from: number, to: number): readonly (readonly [number, number])[] =>
  Array.from({ length: 33 }, (_, i): readonly [number, number] => {
    const a = from + ((to - from) * i) / 32;
    return [R * Math.cos(a), cy + (a < 0 ? down : up) * Math.sin(a)];
  });

/** A flat foot, then a smooth curve through the rest, so a belly never shows as bands. */
function smoothed(foot: number, points: readonly (readonly [number, number])[], n = 40): readonly (readonly [number, number])[] {
  const curve = new THREE.SplineCurve(points.map(([r, y]) => new THREE.Vector2(r, y)));
  return [[0, foot], ...curve.getPoints(n).map((q): [number, number] => [q.x, q.y])];
}

export const PICTURE_SHAPES = {
  rock: smoothed(-0.3, [[0.15, -0.3], [0.196, -0.275], [0.214, -0.18], [0.213, -0.09], [0.2, -0.028], [0.186, 0]], 72),
  rings: [
    [0, -0.32],
    ...Array.from({ length: 65 }, (_, i): readonly [number, number] => {
      const t = i / 64;
      const k = (t * 4) % 1;
      return [0.168 + 0.048 * Math.sqrt(Math.max(0, 1 - (2 * (i === 64 ? 1 : k) - 1) ** 2)), -0.32 + 0.32 * t];
    }),
  ],
  ruffle: [[0, -0.27], [0.135, -0.27], [0.155, -0.25], [0.146, -0.15], [0.158, -0.06], [0.175, 0]],
  bubble: [[0, -0.36], [0.11, -0.36], ...belly(0.235, -0.15, 0.235, 0.235, -1.107, 0.69), [0.181, 0]],
  tin: [[0, -0.34], [0.14, -0.34], [0.147, -0.332], [0.147, -0.006], [0.151, 0]],
  cat: smoothed(-0.28, [[0.11, -0.28], [0.156, -0.262], [0.179, -0.205], [0.182, -0.135], [0.172, -0.072], [0.157, -0.028], [0.152, 0]]),
  crag: smoothed(-0.3, [[0.13, -0.3], [0.174, -0.278], [0.182, -0.16], [0.182, -0.03], [0.176, 0]], 220),
  hourglass: [[0, -0.36], [0.13, -0.36], [0.135, -0.348], [0.095, -0.29], [0.064, -0.23], [0.063, -0.2], [0.09, -0.165], [0.165, -0.132], [0.202, -0.08], [0.198, -0.02], [0.186, 0]],
  column: [[0, -0.68], [0.15, -0.68], [0.156, -0.672], [0.156, -0.006], [0.15, 0]],
  // The boot's shaft as a round pot; `booted` pulls its lower part out into a foot.
  wellie: smoothed(-0.4, [[0.092, -0.4], [0.103, -0.388], [0.107, -0.36], [0.106, -0.32], [0.104, -0.27], [0.106, -0.22], [0.113, -0.15], [0.123, -0.08], [0.132, -0.02], [0.132, 0]], 72),
} satisfies Record<string, Profile>;

// --- Warps --------------------------------------------------------------------------------------------------

/** A weathered rock: soft lumps, a flat worn top, and a hole bored into the front right with a raised edge. */
export function weathered(v: THREE.Vector3, footY: number): void {
  const r = Math.hypot(v.x, v.z);
  const up = clamp((v.y - footY) / -footY);
  const u = uAt(frontAngle(v.x, v.z));
  // Only the outside (the inner wall is inside 0.135).
  const outer = smooth(0.14, 0.175, r);
  const lumps = Math.max(0, wrapFbm(u, up * 4, 6) - 0.32) * 0.17 + wrapNoise(u + 0.3, up * 6, 26) * 0.02;
  const d = holeAt(u, up);
  const hole = smooth(1.08, 0.82, d);
  const edge = Math.exp(-(((d - 1.25) / 0.24) ** 2));
  const k = 1 + outer * ((lumps * (1 - edge * 0.5) + edge * 0.075) * (1 - hole) - 0.3 * hole);
  v.set(v.x * k, v.y, v.z * k);
}
/** Distance from the hole's middle, 1 at its mouth. */
const holeAt = (u: number, up: number): number => Math.hypot(du(u, uAt(0.55)) * 1.35, (up - 0.5) * 0.3) / 0.062;

/** A broken block of stone: a few big flat faces that lean in and out, the top sawn nearly level with one step. */
export function craggy(v: THREE.Vector3, footY: number): void {
  const r = Math.hypot(v.x, v.z);
  const up = clamp((v.y - footY) / -footY);
  const a = frontAngle(v.x, v.z);
  const outer = smooth(0.135, 0.165, r);
  if (outer > 0) {
    const turn = Math.atan2(v.z, v.x);
    // The nearest face wins, eased over a hair so each edge is one clean worn line and not a row of mesh steps.
    const soft = 0.001;
    let sum = Math.exp(-0.235 / soft);
    for (let i = 0; i < 15; i++) {
      const facing = Math.cos(turn - ((i % 9) * Math.PI * 2) / 9 - rand(i) * 0.6);
      if (facing < 0.35) continue;
      // Nine main faces, then six chips that cut in towards the top or the foot.
      const chip = i >= 9;
      const lean = chip ? (i % 2 ? -0.7 : 0.6) * (0.6 + rand(i + 20)) : (rand(i + 20) - 0.5) * 0.45;
      const stand = chip ? 0.205 + rand(i + 40) * 0.03 : 0.176 + rand(i + 40) * 0.034;
      sum += Math.exp(-(stand + lean * (v.y + 0.15)) / facing / soft);
    }
    const reach = -soft * Math.log(sum);
    const k = 1 + (Math.max(0.156, reach) / 0.182 - 1) * outer;
    v.x *= k;
    v.z *= k;
  }
  // A shallow broken step on the right, and a top not quite level.
  const step = smooth(0.55, 0.4, Math.abs(Math.atan2(Math.sin(a - 1.25), Math.cos(a - 1.25))));
  v.y += up ** 8 * ((wrapNoise(uAt(a), 0.7, 7) - 0.5) * 0.005 - step * 0.012);
}

/** A thin wall pinched into five waves at the top. */
export function ruffled(v: THREE.Vector3, footY: number): void {
  const up = clamp((v.y - footY) / -footY);
  const u = uAt(frontAngle(v.x, v.z));
  const wave = 0.5 + 0.5 * Math.sin(u * Math.PI * 10 + 1.2);
  const tall = 0.7 + 0.6 * wrapNoise(u, 0.2, 4);
  const k = 1 + wave * (up ** 3 * 0.3 + up * 0.04);
  v.set(v.x * k, v.y + wave ** 2 * tall * up ** 4 * 0.085, v.z * k);
}

/** The cat's ears: the rim drawn up into two soft points, so they are one with the body. */
export function eared(v: THREE.Vector3): void {
  const a = frontAngle(v.x, v.z);
  const near = Math.max(0, 1 - Math.min(Math.abs(a - 0.55), Math.abs(a + 0.55)) / 0.4);
  v.y += near ** 1.25 * 0.082 * smooth(-0.055, -0.004, v.y);
}

/** A tin that leans: sheared about the soil line, so the soil stays put. */
export function leaning(v: THREE.Vector3): void {
  v.x += (v.y + 0.03) * 0.05;
}

/** How far the boot reaches forwards, back and sideways at heights above the ground (above, the shaft is round). */
const FOOT: readonly (readonly [number, number, number, number])[] = [
  [0, 0.232, 0.102, 0.098], [0.012, 0.25, 0.118, 0.11], [0.038, 0.256, 0.124, 0.114], [0.062, 0.25, 0.122, 0.112],
  [0.085, 0.232, 0.115, 0.108], [0.105, 0.2, 0.108, 0.105], [0.125, 0.156, 0.104, 0.103], [0.148, 0.126, 0.103, 0.103], [0.185, 0.11, 0.104, 0.104], [0.23, 0.106, 0.106, 0.106],
];
/** The toe points to the right of the opening view, a little towards the camera. */
const TOE = 0.08;
export function bootReach(y: number): readonly [number, number, number] | null {
  const up = y + 0.4;
  const last = FOOT[FOOT.length - 1]!;
  if (up >= last[0]) return null;
  const i = Math.max(1, FOOT.findIndex((f) => f[0] >= up));
  const [a, b] = [FOOT[i - 1]!, FOOT[i]!];
  const t = clamp((up - a[0]) / (b[0] - a[0]));
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
}
export function booted(v: THREE.Vector3): void {
  const reach = bootReach(v.y);
  if (!reach) return;
  const [toe, heel, half] = reach;
  const [c, s] = [Math.cos(TOE), Math.sin(TOE)];
  const along = v.x * c - v.z * s;
  const across = v.x * s + v.z * c;
  const r = Math.hypot(along, across);
  // How far from the middle this vertex was, as a share of the round pot's own wall there.
  const share = r / wallAt(PICTURE_SHAPES.wellie, v.y);
  const x = ((toe - heel) / 2 + ((toe + heel) / 2) * (along / r)) * share;
  const z = half * (across / r) * share;
  // The sole arches between heel and tread.
  if (v.y < -0.382) v.y += 0.014 * smooth(0.045, 0.02, Math.abs(x - 0.025));
  v.x = x * c + z * s;
  v.z = -x * s + z * c;
}

/** The slot cast into the column's left face. */
export function slotted(v: THREE.Vector3, footY: number): void {
  const k = 1 - 0.13 * slot(uAt(frontAngle(v.x, v.z)), clamp((v.y - footY) / -footY));
  v.x *= k;
  v.z *= k;
}
function slot(u: number, h: number): number {
  const x = Math.abs(du(u, 0.936)) * 1.1;
  const over = Math.max(0, h - 0.27) * 0.68;
  return smooth(0.022, 0.017, Math.hypot(x, over)) * smooth(0.035, 0.05, h);
}

// --- Surfaces -----------------------------------------------------------------------------------------------

/** Pale weathered stone, pitted, with a little green low down. */
export function mossStone(): Surface {
  return (a, h, inside) => {
    const n = wrapFbm(a, h * 5, 10);
    let c = mix([142, 128, 114], [196, 182, 166], clamp(n * 1.8 - 0.4));
    c = mix(c, [176, 146, 130], clamp((wrapFbm(a + 0.7, h * 5, 7) - 0.55) * 3));
    const pit = Math.max(softDot(a, h * 0.2, 90, 0.3, 5), softDot(a, h * 0.2, 240, 0.35, 9));
    const sand = wrapNoise(a, h * 5, 230) - 0.5;
    c = mulc(c, 1 - pit * 0.3 + sand * 0.2);
    const d = holeAt(a, h);
    // Deeper is darker; the worn edge catches the light.
    c = mulc(c, 1 - smooth(1.05, 0.35, d) * 0.85 + Math.exp(-(((d - 1.15) / 0.2) ** 2)) * 0.12);
    const damp = clamp((wrapFbm(a + 0.4, h * 5, 11) - 0.6) * 5) * smooth(0.6, 0.25, h);
    c = mix(c, mix([84, 100, 48], [132, 144, 70], wrapNoise(a, h * 5, 130)), damp * 0.85);
    return { c: inside ? mulc(c, h > 0.9 ? 0.92 : 0.55) : c, z: clamp(0.35 + n * 0.4 - pit * 0.3 + sand * 0.2), r: 0.92 };
  };
}

/** Pale broken sandstone: broad soft mottling and fine grit, matte. */
export function crag(): Surface {
  return (a, h, inside) => {
    const n = wrapFbm(a, h * 4, 6);
    const sand = wrapNoise(a, h * 5, 220) - 0.5;
    let c = mix([184, 160, 128], [214, 192, 160], clamp(n * 2 - 0.5));
    c = mix(c, [162, 138, 112], clamp((wrapFbm(a + 0.5, h * 6, 12) - 0.58) * 3));
    c = mulc(c, 1 + sand * 0.22 - softDot(a, h * 0.2, 200, 0.25, 21) * 0.14);
    return { c: inside ? mulc(c, h > 0.9 ? 0.95 : 0.55) : c, z: clamp(0.4 + n * 0.3 + sand * 0.25), r: 0.92 };
  };
}

/** Speckled cream stoneware. */
export function speckled(base: RGB, gloss = 0.35): Surface {
  return (a, h, inside) => {
    const dot = Math.max(softDot(a, h * 0.18, 240, 0.35, 31), softDot(a, h * 0.18, 110, 0.18, 33));
    let c = mulc(base, 0.95 + wrapFbm(a, h * 5, 12) * 0.1);
    c = mix(c, [112, 90, 70], dot * 0.55);
    return { c: inside ? mulc(c, 0.7) : c, z: 0.5 + (wrapNoise(a, h * 5, 170) - 0.5) * 0.12, r: gloss };
  };
}

/** A soft rose glaze, pooled darker where it gathers. */
export function rose(): Surface {
  return (a, h, inside) => {
    let c = mix([206, 132, 112], [236, 174, 150], clamp(wrapFbm(a, h * 4, 7) * 2 - 0.5));
    c = mix(c, [244, 214, 196], softDot(a, h * 0.18, 190, 0.25, 41) * 0.6);
    // Bare clay at the very foot.
    if (h < 0.035) return { c: [172, 138, 108], z: 0.5, r: 0.85 };
    return { c: inside ? mulc(c, 0.75) : c, z: 0.5, r: 0.16, g: 0.6 };
  };
}

/** Clear green-tinted glass (made see-through by `glassy`). */
export function glassSkin(): Surface {
  return () => ({ c: [142, 212, 172], z: 0.5, r: 0.03 });
}

export function glassy(mat: THREE.MeshPhysicalMaterial, mesh: THREE.Mesh): void {
  mat.transparent = true;
  mat.opacity = 0.24;
  mat.depthWrite = false;
  mat.envMap = brassMaterial().envMap;
  mat.envMapIntensity = 0.55;
  mat.clearcoat = 1;
  mesh.castShadow = false;
  mesh.renderOrder = 2;
}

/** An old food tin: chipped enamel, a faded blue label with a sun, rust at the seams. */
export function oldTin(): Surface {
  return (a, h, inside) => {
    let c: RGB = [206, 202, 190];
    let m = 0.35;
    let r = 0.4;
    if (h > 0.26 && h < 0.76) {
      c = mix([72, 108, 140], [110, 142, 166], wrapFbm(a, h * 5, 9));
      if (h < 0.29 || h > 0.73) c = [214, 208, 192];
      const x = du(a, uAt(0.05)) * 0.92;
      const y = (h - 0.51) * 0.34;
      const d = Math.hypot(x, y);
      const ray = 0.5 + 0.5 * Math.cos(Math.atan2(y, x) * 9);
      if (d < 0.02 || (d > 0.027 && d < 0.052 && ray > 0.8)) c = [226, 216, 190];
      m = 0;
      r = 0.65;
    }
    const worn = wrapFbm(a + 0.3, h * 5, 18) + Math.max(0, 0.14 - h) * 2.2 + Math.max(0, h - 0.88) * 2.4;
    const rust = clamp((worn - 0.64) * 6);
    const flake = softDot(a, h * 0.2, 130, 0.25, 51);
    c = mix(c, mix([120, 62, 30], [180, 112, 54], wrapNoise(a, h * 5, 110)), Math.max(rust, flake * 0.8));
    if (rust > 0.4) {
      m = 0.15;
      r = 0.85;
    }
    if (inside) return { c: mix([120, 112, 100], [130, 74, 40], wrapFbm(a, h * 3, 9)), z: 0.5, r: 0.6, m: 0.4 };
    return { c, z: 0.5 + rust * (wrapNoise(a, h * 5, 200) - 0.5) * 0.5, r, m };
  };
}

/** Cast concrete with its stones showing, and the dark inside the slot. */
export function aggregate(): Surface {
  return (a, h, inside) => {
    let c = mulc([186, 174, 158], 0.9 + wrapFbm(a, h * 9, 8) * 0.2);
    const stone = softDot(a, h * 0.42, 90, 0.6, 61);
    c = mix(c, mix([120, 106, 92], [220, 210, 192], wrapNoise(a, h * 9, 60)), stone * 0.7);
    const pit = softDot(a, h * 0.42, 220, 0.3, 63);
    c = mulc(c, 1 - pit * 0.35 + (wrapNoise(a, h * 9, 260) - 0.5) * 0.18);
    const dark = inside ? 0 : slot(a, h);
    c = mulc(c, 1 - dark * 0.6);
    return { c: inside ? mulc(c, 0.6) : c, z: 0.55 - pit * 0.35 + stone * 0.1, r: 0.93 };
  };
}

/** Glossy olive rubber: a dark sole, a pressed line above it, a bound top edge, a little mud. */
export function rubber(): Surface {
  return (a, h, inside) => {
    const up = h * 0.4;
    if (!inside && up < 0.03) return { c: [58, 46, 34], z: up > 0.026 ? 0.8 : 0.5, r: 0.78 };
    const mud = clamp((wrapFbm(a, h * 5, 18) + Math.max(0, 0.22 - h) - 0.68) * 3);
    let c = mix([86, 104, 52], [124, 98, 66], mud);
    let z = 0.5;
    if (!inside && Math.abs(up - 0.05) < 0.004) [c, z] = [[58, 72, 34], 0.15];
    if (h > 0.93 && h < 1.02) [c, z] = [[62, 74, 40], 0.7];
    return { c: inside ? mulc(c, 0.55) : c, z, r: 0.22 + mud * 0.55, g: 0.5 };
  };
}

// --- Parts --------------------------------------------------------------------------------------------------

/** Moss cushions on the rock's crown and down its shoulder. */
export function mossTufts(p: Pot3): THREE.Object3D {
  const root = new THREE.Group();
  const tuft = new THREE.IcosahedronGeometry(1, 1);
  const moss = new THREE.InstancedMesh(tuft, new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true }), 2600);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const colour = new THREE.Color();
  const at = new THREE.Vector3();
  let n = 0;
  for (let i = 0; i < 12000 && n < moss.count; i++) {
    const turn = i * 2.399963;
    const y = -(((i * 0.6180339) % 1) ** 2) * 0.24;
    const u = uAt(frontAngle(Math.cos(turn), Math.sin(turn)));
    // Thick along the top, running down the right shoulder, thin elsewhere.
    const cover = wrapFbm(u + 0.4, (y + 0.3) * 9, 8) + Math.max(0, 0.06 + y) * 5 + Math.max(0, 0.2 - Math.abs(du(u, uAt(1.25)))) * 1.6;
    if (cover < 0.8) continue;
    const r = wallAt(p.outer, y) - 0.003 - (y > -0.004 ? rand(i) * 0.02 : 0);
    at.set(Math.cos(turn) * r, y, Math.sin(turn) * r);
    weathered(at, p.outer[0]![1]);
    q.setFromEuler(new THREE.Euler(i * 1.7, i * 2.3, i * 3.1));
    const s = 0.005 + rand(i + 7) * 0.008;
    m.compose(at, q, new THREE.Vector3(s, s * 0.7, s));
    moss.setMatrixAt(n, m);
    moss.setColorAt(n, colour.setHSL(0.2 + rand(i + 3) * 0.06, 0.55, 0.12 + rand(i + 5) * 0.16));
    n++;
  }
  moss.count = n;
  moss.castShadow = moss.receiveShadow = true;
  root.add(moss);
  return root;
}

/** What shows through the glass: a bed of soil with moss and pebbles under water, and a window's rim. */
export function terrarium(p: Pot3): THREE.Object3D {
  const root = new THREE.Group();
  const floor = p.outer[0]![1];
  const inside = (y: number): number => wallAt(p.outer, y) - 0.007;
  const [bed, level] = [-0.243, -0.165];
  const wallUpTo = (from: number, to: number): THREE.Vector2[] => Array.from({ length: 17 }, (_, i) => {
    const y = from + ((to - from) * i) / 16;
    return new THREE.Vector2(inside(y), y);
  });
  const mud = new THREE.MeshStandardMaterial({ color: 0x6a4a2c, roughness: 1, side: THREE.DoubleSide });
  add(root, new THREE.LatheGeometry([new THREE.Vector2(0, floor + 0.008), ...wallUpTo(floor + 0.012, bed), new THREE.Vector2(0.001, bed)], 72), mud);
  const tuft = new THREE.IcosahedronGeometry(1, 1);
  const leafy = new THREE.MeshStandardMaterial({ roughness: 1, flatShading: true });
  const moss = new THREE.InstancedMesh(tuft, leafy, 420);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const colour = new THREE.Color();
  for (let i = 0; i < moss.count; i++) {
    const a = i * 2.399963;
    // In cushions round the edge of the soil, where the demo's own soil stops.
    const r = 0.11 + rand(i) * 0.09;
    const s = 0.004 + rand(i + 7) * 0.008;
    q.setFromEuler(new THREE.Euler(i * 1.7, i * 2.3, i * 3.1));
    m.compose(new THREE.Vector3(Math.cos(a) * r, bed + 0.004 + Math.max(0, Math.sin(a * 3 + r * 40)) * 0.02, Math.sin(a) * r), q, new THREE.Vector3(s, s * 0.7, s));
    moss.setMatrixAt(i, m);
    moss.setColorAt(i, colour.setHSL(0.21 + rand(i + 3) * 0.07, 0.6, 0.11 + rand(i + 5) * 0.17));
  }
  root.add(moss);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.399963 + 1;
    const s = 0.012 + rand(i + 21) * 0.012;
    blob(root, paint(0x9a9082, 0.5, { coat: 0.3 }), [Math.cos(a) * 0.17, bed + 0.008, Math.sin(a) * 0.17], [s, s * 0.6, s * 0.85], [0, a, 0]);
  }
  const water = new THREE.MeshPhysicalMaterial({ color: 0x6cbc8c, roughness: 0.04, transparent: true, opacity: 0.34, depthWrite: false, clearcoat: 1 });
  add(root, new THREE.LatheGeometry(wallUpTo(bed, level), 72), water).renderOrder = 1;
  add(root, new THREE.RingGeometry(0.001, inside(level), 72), water, [0, level, 0]).rotation.x = -Math.PI / 2;
  const clear = new THREE.MeshPhysicalMaterial({ color: 0xd6f2e0, roughness: 0.03, transparent: true, opacity: 0.55, depthWrite: false, clearcoat: 1, envMap: brassMaterial().envMap, envMapIntensity: 0.7 });
  add(root, new THREE.TorusGeometry(p.outer[p.outer.length - 1]![0] - 0.003, 0.0075, 12, 120), clear).rotation.x = Math.PI / 2;
  // The window: a ring lying on the sphere at the front right.
  const centre = new THREE.Vector3(0, -0.15, 0);
  const to = new THREE.Vector3(Math.sin(0.62), 0.2, Math.cos(0.62)).normalize();
  const e1 = new THREE.Vector3(0, 1, 0).cross(to).normalize();
  const e2 = to.clone().cross(e1);
  const open = 0.4;
  const ring = new THREE.CatmullRomCurve3(Array.from({ length: 40 }, (_, i) => {
    const t = (i / 40) * Math.PI * 2;
    return to.clone().multiplyScalar(Math.cos(open)).addScaledVector(e1, Math.sin(open) * Math.cos(t)).addScaledVector(e2, Math.sin(open) * Math.sin(t)).multiplyScalar(0.236).add(centre);
  }), true);
  const view = new THREE.Group();
  view.rotation.y = 0.5;
  add(view, new THREE.TubeGeometry(ring, 120, 0.0075, 12, true), clear);
  root.add(view);
  return root;
}

/** The tin's rolled rims and pressed ribs. */
export function tinRibs(p: Pot3): THREE.Object3D {
  const root = new THREE.Group();
  const steel = paint(0xa89c8a, 0.4, { metal: 0.9, coat: 0.2 });
  for (const [y, thick] of [[-0.001, 0.0065], [-0.04, 0.0032], [-0.3, 0.0032], [-0.334, 0.0065]] as const) {
    const at = new THREE.Vector3(0, y, 0);
    leaning(at);
    add(root, new THREE.TorusGeometry(wallAt(p.outer, y) + 0.001, thick, 10, 120), steel, [at.x, y, 0]).rotation.x = Math.PI / 2;
  }
  return root;
}

/** A little stone cat: a drawn face, four stubby legs of the same stone and a tail (the ears are the pot). */
export function catParts(p: Pot3): THREE.Object3D {
  const { root, on, foot } = front(p);
  const body = p.surface;
  const skin = paintedTextures(256, 256, (x, y) => body(x, y, false));
  const stone = new THREE.MeshPhysicalMaterial({ map: skin.map, bumpMap: skin.bump, bumpScale: 1.4, roughness: 0.6 });
  const ink = paint(0x33241c, 0.3);
  for (const side of [-1, 1]) {
    for (const z of [-0.088, 0.088]) {
      limb(root, stone, [[side * 0.084, foot + 0.05, z * 0.9], [side * 0.098, foot - 0.012, z], [side * 0.104, foot - 0.056, z * 1.06]], 0.047, 0.031);
    }
    blob(root, ink, on(side * 0.37, -0.082, -0.001), [0.0088, 0.0105, 0.0055], [0, side * 0.37, 0]);
    line(root, ink, on, [[0, -0.116], [side * 0.024, -0.127], [side * 0.058, -0.129], [side * 0.082, -0.118]], 0.0022, 0.001);
    for (const k of [-1, 1]) line(root, ink, on, [[side * 0.6, -0.11 + k * 0.009], [side * 0.74, -0.11 + k * 0.015], [side * 0.88, -0.11 + k * 0.022]], 0.0014, 0.0008);
  }
  blob(root, ink, on(0, -0.107, -0.001), [0.0092, 0.0066, 0.0055]);
  line(root, ink, on, [[0, -0.108], [0, -0.117]], 0.0018, 0.001);
  limb(root, stone, [on(2.85, -0.22, -0.02), on(2.7, -0.205, 0.04), on(2.45, -0.14, 0.05), on(2.35, -0.09, 0.03)], 0.028, 0.02);
  return root;
}

/** The loop to pull a wellington on by. */
export function bootLoop(p: Pot3): THREE.Object3D {
  const { root } = front(p);
  const lip = p.outer[p.outer.length - 1]![0];
  add(root, new THREE.TorusGeometry(0.026, 0.0065, 10, 24, Math.PI), paint(0x3e4a28, 0.45), [-lip + 0.002, 0.002, 0]).rotation.y = Math.PI / 2;
  return root;
}
