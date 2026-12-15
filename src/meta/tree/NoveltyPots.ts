/**
 * Pots with modelled parts round them: the tin robot, and the ones from the owner's photos (2026-12-14).
 *
 * Each is an ordinary lathe pot (TreePots3D) holding the soil, with parts round it. Parts built with `front` are
 * placed in the pot's own front frame: +z faces the camera as the room opens, +x is its right.
 */
import * as THREE from 'three';
import { softDot, mix, mulc, wrapFbm, wrapNoise } from './TreeLook3D.js';
import type { Pot3 } from './TreePots3D.js';

type V = readonly [number, number, number];
type Parts = THREE.Object3D;
type Tick = (t: number) => void;

/** The turn that points local +z at the opening camera (angle 1.07 as atan2(z, x)). */
const FRONT = 0.5;

/** The wall's widest radius at a height (the pot's outside, however its belly swells past the rim). */
export function wallAt(outer: Pot3['outer'], y: number): number {
  let best = 0;
  for (let i = 1; i < outer.length; i++) {
    const [r0, y0] = outer[i - 1]!;
    const [r1, y1] = outer[i]!;
    if (Math.abs(y1 - y0) > 1e-9 && (y - y0) * (y - y1) <= 0) best = Math.max(best, r0 + ((r1 - r0) * (y - y0)) / (y1 - y0));
  }
  return best || outer[outer.length - 1]![0];
}

// --- Small kit ----------------------------------------------------------------------------------------------

const mats = new Map<string, THREE.MeshPhysicalMaterial>();
/** A smooth material of one colour: glazed (clearcoat), matte or metal. */
export function paint(color: number, roughness = 0.3, o: { coat?: number; metal?: number; glow?: number } = {}): THREE.MeshPhysicalMaterial {
  const key = [color, roughness, o.coat ?? 0.6, o.metal ?? 0, o.glow ?? 0].join();
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: o.coat ?? 0.6, clearcoatRoughness: 0.15, metalness: o.metal ?? 0 });
    if (o.glow) {
      m.emissive.set(color);
      m.emissiveIntensity = o.glow;
    }
    mats.set(key, m);
  }
  return m;
}

export function add(to: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, p: V = [0, 0, 0]): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...p);
  m.castShadow = m.receiveShadow = true;
  to.add(m);
  return m;
}

const BALL = new THREE.SphereGeometry(1, 40, 28);
/** An ellipsoid of radii `r`. */
export function blob(to: THREE.Object3D, mat: THREE.Material, p: V, r: V, rot: V = [0, 0, 0]): THREE.Mesh {
  const m = add(to, BALL, mat, p);
  m.scale.set(...r);
  m.rotation.set(...rot);
  return m;
}

/** A smooth limb along points, thick r0 at the start to r1 at the end, its ends rounded. */
export function limb(to: THREE.Object3D, mat: THREE.Material, points: readonly V[], r0: number, r1 = r0): THREE.Group {
  const g = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const rows = 60;
  const cols = 20;
  const geo = new THREE.TubeGeometry(curve, rows, 1, cols);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i <= rows; i++) {
    const c = curve.getPointAt(i / rows);
    const r = r0 + (r1 - r0) * (i / rows);
    for (let j = 0; j <= cols; j++) {
      const k = i * (cols + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  add(g, geo, mat);
  blob(g, mat, points[0]!, [r0, r0, r0]);
  blob(g, mat, points[points.length - 1]!, [r1, r1, r1]);
  to.add(g);
  return g;
}

/** A slab with rounded corners and edges, `w` by `h` by `d`, centred. */
export function slab(to: THREE.Object3D, mat: THREE.Material, p: V, w: number, h: number, d: number, round = 0.012): THREE.Mesh {
  const s = new THREE.Shape();
  const [x, y] = [w / 2 - round, h / 2 - round];
  s.absarc(x, y, round, 0, Math.PI / 2, false);
  s.absarc(-x, y, round, Math.PI / 2, Math.PI, false);
  s.absarc(-x, -y, round, Math.PI, Math.PI * 1.5, false);
  s.absarc(x, -y, round, Math.PI * 1.5, Math.PI * 2, false);
  const b = Math.min(round * 0.6, d / 4);
  const geo = new THREE.ExtrudeGeometry(s, { depth: d - b * 2, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 4, curveSegments: 8 });
  geo.translate(0, 0, -(d - b * 2) / 2);
  return add(to, geo, mat, p);
}

/** A group facing the camera, with the helpers for putting things on the pot's own wall. */
export function front(p: Pot3): { root: THREE.Group; on: (a: number, y: number, out?: number) => V; foot: number; rim: number } {
  const root = new THREE.Group();
  root.rotation.y = FRONT;
  const on = (a: number, y: number, out = 0): V => {
    const r = wallAt(p.outer, y) + out;
    return [Math.sin(a) * r, y, Math.cos(a) * r];
  };
  return { root, on, foot: p.outer[0]![1], rim: p.outer[p.outer.length - 1]![0] };
}

/** A line drawn on the wall through (angle, height) points. */
export function line(to: THREE.Object3D, mat: THREE.Material, on: (a: number, y: number, out?: number) => V, pts: readonly (readonly [number, number])[], r: number, out = 0.002): THREE.Group {
  return limb(to, mat, pts.map(([a, y]) => on(a, y, out)), r);
}

/** 1 open, 0 shut: a quick blink every `every` seconds. */
const blink = (t: number, every: number, offset = 0): number => {
  const c = (((t + offset) % every) + every) % every;
  return c < 0.22 ? Math.max(0.08, Math.abs(c - 0.11) / 0.11) : 1;
};

/** A dented tin robot: a glowing face, a blinking antenna, bolts, claws and big feet. */
export function robot(p: Pot3): Parts {
  const { root, on, foot } = front(p);
  const steel = paint(0x9aa8b4, 0.32, { metal: 1, coat: 0.3 });
  const red = paint(0xb8382c, 0.3, { metal: 0.3 });
  const black = paint(0x10161c, 0.12, { coat: 1 });
  const glow = paint(0x58f0e0, 0.3, { glow: 1.1 });
  const lamp = new THREE.MeshPhysicalMaterial({ color: 0xff5040, emissive: 0xff3020, roughness: 0.2 });
  const face = on(0, -0.12)[2];
  slab(root, red, [0, -0.115, face - 0.012], 0.27, 0.16, 0.04, 0.035);
  slab(root, black, [0, -0.115, face + 0.008], 0.23, 0.122, 0.012, 0.025);
  const eyes = [-1, 1].map((side) => blob(root, glow, [side * 0.052, -0.095, face + 0.016], [0.026, 0.026, 0.004]));
  const bars = [-2, -1, 0, 1, 2].map((k) => slab(root, glow, [k * 0.022, -0.148, face + 0.016], 0.013, 0.014, 0.004, 0.002));
  for (const x of [-0.118, 0.118]) for (const y of [-0.05, -0.18]) blob(root, steel, [x, y, face + 0.01], [0.009, 0.009, 0.006]);
  for (const side of [-1, 1]) {
    const a = side * Math.PI / 2;
    // Ear bolts, antennae, arms.
    add(root, new THREE.CylinderGeometry(0.036, 0.036, 0.03, 32), red, on(a, -0.07, 0.012)).rotation.z = Math.PI / 2;
    add(root, new THREE.CylinderGeometry(0.018, 0.018, 0.05, 6), steel, on(a, -0.07, 0.03)).rotation.z = Math.PI / 2;
    limb(root, steel, [on(a, -0.02, -0.01), on(a, 0.05, 0.035), on(a, 0.1, 0.03)], 0.006);
    blob(root, lamp, on(a, 0.112, 0.03), [0.018, 0.018, 0.018]);
    const elbow = on(side * 1.05, -0.2, 0.09);
    const hand = on(side * 0.72, -0.19, 0.115);
    limb(root, steel, [on(side * 1.35, -0.16, -0.01), elbow, hand], 0.017);
    for (let k = 0; k < 4; k++) add(root, new THREE.TorusGeometry(0.019, 0.003, 8, 24), black, [elbow[0], elbow[1] + k * 0.001, elbow[2]]).rotation.y = k * 0.8;
    add(root, new THREE.TorusGeometry(0.024, 0.01, 12, 24, Math.PI * 1.45), red, hand).rotation.z = Math.PI * 0.8;
    slab(root, red, [side * 0.1, foot + 0.025, 0.17], 0.105, 0.048, 0.13, 0.022);
    slab(root, black, [side * 0.1, foot + 0.007, 0.17], 0.112, 0.012, 0.137, 0.005);
  }
  for (const y of [-0.012, -0.235]) {
    for (let i = 0; i < 20; i++) blob(root, steel, on((i / 20) * Math.PI * 2, y, -0.001), [0.007, 0.007, 0.007]);
  }
  root.userData.tick = ((t: number): void => {
    const open = blink(t, 3.1);
    const look = Math.sin(Math.floor(t / 2.2) * 12.9) * 0.012;
    eyes.forEach((e, i) => {
      e.scale.y = 0.026 * open;
      e.position.x = (i ? 0.052 : -0.052) + look;
    });
    bars.forEach((b, i) => (b.scale.y = 0.5 + Math.abs(Math.sin(t * 3 + i * 1.3))));
    lamp.emissiveIntensity = Math.sin(t * 4) > 0 ? 1.4 : 0.05;
  }) satisfies Tick;
  return root;
}

// --- From the owner's photos (2026-12-14) -----------------------------------------------------------------

let grainTex: THREE.CanvasTexture | undefined;
/** Carved, stained wood: long wavering streaks (wraps). */
function woodGrain(): THREE.CanvasTexture {
  if (grainTex) return grainTex;
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8a5432';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 260; i++) {
    const y = (i * 197.3) % 512;
    g.strokeStyle = i % 3 ? `rgba(48,22,10,${0.25 + (i % 5) * 0.1})` : 'rgba(196,140,92,0.3)';
    g.lineWidth = 1 + (i % 4);
    g.beginPath();
    for (let x = 0; x <= 512; x += 16) g.lineTo(x, y + Math.sin((x / 512) * Math.PI * 2 * (1 + (i % 3)) + i) * 5);
    g.stroke();
  }
  grainTex = new THREE.CanvasTexture(c);
  grainTex.colorSpace = THREE.SRGBColorSpace;
  grainTex.wrapS = grainTex.wrapT = THREE.RepeatWrapping;
  grainTex.repeat.set(2.5, 5);
  return grainTex;
}

let chairMat: THREE.MeshStandardMaterial | undefined;
/** An even cream glaze. */
export function cream(): Pot3['surface'] {
  return (_a, _h, inside) => ({ c: inside ? [168, 160, 144] : [242, 235, 218], z: 0.5, r: 0.28, g: 0.5 });
}

/** The cream smiley who sits in a carved rocking chair, arms on the rests and legs over the front. */
export function smileyRocker(p: Pot3): Parts {
  const { root, on, foot } = front(p);
  const floor = p.floor!;
  const skin = paint(0xf1e9d8, 0.32, { coat: 0.5 });
  const wood = (chairMat ??= new THREE.MeshStandardMaterial({ map: woodGrain(), bumpMap: woodGrain(), bumpScale: 2.5, roughness: 0.55 }));
  for (const side of [-1, 1]) {
    blob(root, paint(0x17120f, 0.15), on(side * 0.082, -0.08, -0.002), [0.008, 0.0095, 0.005], [0, side * 0.082, 0]);
  }
  line(root, paint(0x9a5a32, 0.4), on, [[-0.24, -0.103], [-0.14, -0.121], [0, -0.128], [0.14, -0.121], [0.24, -0.103]], 0.0028, 0.0012);
  for (const side of [-1, 1]) {
    const x = side * 0.212;
    // Arms: down the sides to rest on the chair, ending in a mitten.
    limb(root, skin, [on(side * 1.45, -0.12, -0.02), [side * 0.248, -0.17, -0.005], [side * 0.245, -0.188, 0.08]], 0.03, 0.024);
    blob(root, skin, [side * 0.24, -0.188, 0.11], [0.03, 0.022, 0.034]);
    // Legs: out over the front bar and dangling.
    limb(root, skin, [on(side * 0.42, -0.262, -0.03), [side * 0.09, -0.278, 0.235], [side * 0.1, -0.31, 0.262], [side * 0.103, -0.36, 0.268]], 0.04, 0.027);
    blob(root, skin, [side * 0.103, -0.368, 0.278], [0.03, 0.024, 0.037]);
    // One side of the chair: a deep rocker curling up in front, two posts, a panel and a broad arm.
    const s = new THREE.Shape();
    s.moveTo(-0.27, floor + 0.095);
    s.quadraticCurveTo(-0.01, floor - 0.06, 0.2, floor + 0.022);
    s.absarc(0.2, floor + 0.087, 0.065, -Math.PI / 2, Math.PI * 0.62, false);
    s.quadraticCurveTo(0.14, floor + 0.135, 0.17, floor + 0.092);
    s.quadraticCurveTo(0.185, floor + 0.062, 0.12, floor + 0.064);
    s.quadraticCurveTo(-0.03, floor + 0.035, -0.245, floor + 0.14);
    s.quadraticCurveTo(-0.3, floor + 0.14, -0.27, floor + 0.095);
    const geo = new THREE.ExtrudeGeometry(s, { depth: 0.074, bevelThickness: 0.01, bevelSize: 0.008, bevelOffset: -0.006, bevelSegments: 3, curveSegments: 40 });
    geo.translate(0, 0, -0.037);
    const x0 = side * 0.232;
    add(root, geo, wood, [x0, 0, 0]).rotation.y = -Math.PI / 2;
    slab(root, wood, [x0, (floor + 0.05 - 0.215) / 2, 0.135], 0.062, -0.215 - floor - 0.05, 0.05, 0.012);
    slab(root, wood, [x0 + side * 0.008, (floor + 0.08) / 2 - 0.04, -0.17], 0.055, -0.08 - floor - 0.08, 0.05, 0.012).rotation.x = -0.1;
    slab(root, wood, [x0 + side * 0.012, (floor - 0.19) / 2, -0.02], 0.02, -0.29 - floor, 0.1, 0.006);
    slab(root, wood, [x0, -0.222, 0.0], 0.082, 0.04, 0.34, 0.012);
    // The bracket that rises outside the hand.
    slab(root, wood, [x0 + side * 0.036, -0.19, 0.125], 0.022, 0.06, 0.05, 0.008);
    slab(root, wood, [x0, floor + 0.12, -0.02], 0.05, 0.035, 0.31);
  }
  slab(root, wood, [0, foot - 0.016, -0.01], 0.4, 0.36, 0.03).rotation.x = Math.PI / 2;
  slab(root, wood, [0, foot - 0.014, 0.205], 0.49, 0.05, 0.045, 0.008);
  slab(root, wood, [0, -0.08, -0.232], 0.42, 0.055, 0.026).rotation.x = -0.25;
  slab(root, wood, [0, -0.18, -0.21], 0.4, 0.035, 0.022).rotation.x = -0.25;
  slab(root, wood, [0, floor + 0.13, -0.15], 0.42, 0.035, 0.03);
  return root;
}

/** A flat picture drawn on a canvas, for printed card. */
function print(w: number, h: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  draw(c.getContext('2d')!, c.width, c.height);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map, transparent: true, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2 }));
}

/** Our own drawing of a pagoda: a spire, four swept roofs, walls with windows, a plinth. */
function pagoda(g: CanvasRenderingContext2D, W: number, H: number): void {
  g.fillStyle = '#c4222e';
  const mid = W / 2;
  g.fillRect(mid - 4, 0, 8, H * 0.14);
  g.beginPath();
  g.arc(mid, H * 0.07, 11, 0, Math.PI * 2);
  g.fill();
  for (let i = 0; i < 4; i++) {
    const y = H * (0.14 + i * 0.2);
    const half = W * (0.2 + i * 0.085);
    g.beginPath();
    g.moveTo(mid - half * 0.25, y);
    g.quadraticCurveTo(mid - half * 0.55, y + H * 0.07, mid - half - 14, y + H * 0.045);
    g.quadraticCurveTo(mid - half * 0.8, y + H * 0.1, mid - half * 0.6, y + H * 0.095);
    g.lineTo(mid + half * 0.6, y + H * 0.095);
    g.quadraticCurveTo(mid + half * 0.8, y + H * 0.1, mid + half + 14, y + H * 0.045);
    g.quadraticCurveTo(mid + half * 0.55, y + H * 0.07, mid + half * 0.25, y);
    g.closePath();
    g.fill();
    const wall = half * 0.55;
    g.fillRect(mid - wall, y + H * 0.11, wall * 2, H * 0.085);
    for (let k = -1; k <= 1; k++) g.clearRect(mid + k * wall * 0.6 - 9, y + H * 0.128, 18, H * 0.067);
  }
  g.fillRect(mid - W * 0.44, H * 0.945, W * 0.88, H * 0.055);
}

/** A takeaway carton: four flared flaps, a pagoda on two faces, thanks on the others, chopsticks. */
export function takeout(p: Pot3): Parts {
  const root = new THREE.Group();
  const card = new THREE.MeshStandardMaterial({ color: 0xf6f4ee, roughness: 0.72, side: THREE.DoubleSide });
  const fold = new THREE.MeshStandardMaterial({ color: 0xd9d5cb, roughness: 0.8 });
  const half = (y: number): number => 0.9 * wallAt(p.outer, y);
  const top = half(-0.004);
  const lean = Math.atan2(half(-0.008) - half(-0.33), 0.322);
  for (let k = 0; k < 4; k++) {
    const angle = 0.4 + (k * Math.PI) / 2;
    const face = new THREE.Group();
    face.rotation.y = Math.PI / 2 - angle;
    root.add(face);
    // The flap above the mouth: a trapezoid, so a V opens at each corner.
    const s = new THREE.Shape();
    s.moveTo(-top, 0);
    s.lineTo(top, 0);
    s.lineTo(top * 0.82, 0.072);
    s.lineTo(-top * 0.82, 0.072);
    s.closePath();
    const flap = new THREE.Group();
    flap.position.set(0, -0.008, top - 0.004);
    flap.rotation.x = 0.2;
    add(flap, new THREE.ExtrudeGeometry(s, { depth: 0.006, bevelEnabled: false }), card);
    face.add(flap);
    const wall = new THREE.Group();
    wall.position.set(0, -0.18, half(-0.18) + 0.0015);
    wall.rotation.x = lean;
    face.add(wall);
    if (k % 2 === 1) {
      wall.add(print(0.22, 0.24, pagoda));
    } else {
      const thanks = print(0.24, 0.05, (g, W, H) => {
        g.fillStyle = '#c4222e';
        g.font = `italic bold ${H * 0.82}px "Trebuchet MS", sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('THANK YOU', W / 2, H / 2, W * 0.96);
      });
      thanks.position.set(0, 0.034, 0.0072);
      flap.add(thanks);
      // The folded-in ends: two creases crossing down the face.
      const at = (x: number, y: number): V => [x * half(-0.18 + y), y, 0];
      for (const [a, b] of [[at(-0.55, 0.15), at(0.25, 0.04)], [at(0.25, 0.04), at(-0.95, -0.14)], [at(0.55, 0.15), at(-0.05, 0.065)], [at(-0.02, -0.005), at(0.9, -0.14)]] as const) {
        limb(wall, fold, [a, b], 0.0018);
      }
    }
  }
  const bamboo = new THREE.MeshStandardMaterial({ color: 0xe3bd84, roughness: 0.55 });
  // The back corner as the room opens; they lean out over it.
  const corner = 0.4 + (5 * Math.PI) / 4;
  for (const side of [-1, 1]) {
    const at = (r: number, y: number, turn: number): V => [Math.cos(corner + turn) * r, y, Math.sin(corner + turn) * r];
    limb(root, bamboo, [at(0.19, -0.08, side * 0.1), at(0.29, 0.27, side * 0.2)], 0.007, 0.0095);
  }
  return root;
}

let printed: THREE.CanvasTexture | undefined;
type V2 = readonly [number, number];

/** Thick slats round a small pot, split by a zig-zag gap that climbs and falls. */
/** How far the slats reach at a height (leaves go round them). */
export function slatReach(y: number): number {
  const t = (y + 0.288) / 0.26;
  if (t < 0 || t > 1) return 0;
  const SHAPE = [[0, 0.64], [0.16, 0.83], [0.34, 0.96], [0.48, 1], [0.6, 0.98], [0.8, 0.84], [1, 0.66]] as const;
  const i = Math.max(1, SHAPE.findIndex((s) => s[0] >= t));
  const [[t0, r0], [t1, r1]] = [SHAPE[i - 1]!, SHAPE[i]!];
  return 0.262 * (r0 + ((r1 - r0) * (t - t0)) / (t1 - t0));
}

export function splitRibs(p: Pot3): Parts {
  if (!printed) {
    const c = document.createElement('canvas');
    c.width = 4;
    c.height = 8;
    const g = c.getContext('2d')!;
    for (let y = 0; y < 8; y++) {
      g.fillStyle = `rgb(${[128, 190, 220, 190, 128, 70, 45, 70][y]},0,0)`.replace(/(\d+),0,0/, '$1,$1,$1');
      g.fillRect(0, y, 4, 1);
    }
    printed = new THREE.CanvasTexture(c);
    printed.wrapS = printed.wrapT = THREE.RepeatWrapping;
  }
  const mat = new THREE.MeshPhysicalMaterial({ color: 0x80915f, roughness: 0.55, clearcoat: 0.15, bumpMap: printed, bumpScale: 0.16, side: THREE.DoubleSide });
  const root = new THREE.Group();
  const [y0, y1] = [p.outer[0]![1] + 0.012, -0.028];
  // +1 on the right of the view, -1 on the left.
  const side = (a: number): number => (2 / Math.PI) * Math.asin(Math.sin(1.07 - a));
  const N = 36;
  const ROWS = 14;
  for (let i = 0; i < N; i++) {
    const a0 = (i / N) * Math.PI * 2;
    const a1 = a0 + ((Math.PI * 2) / N) * 0.62;
    // Each slat breaks on its own level, so the gap climbs in steps; it gapes on the left.
    const mid = -0.135 + 0.072 * Math.max(-1, Math.min(1, 1.6 * side((a0 + a1) / 2)));
    const gap = 0.026 + 0.048 * Math.max(0, -side((a0 + a1) / 2)) ** 1.5;
    for (const upper of [false, true]) {
      const [from, to] = upper ? [mid + gap / 2, y1] : [y0, mid - gap / 2];
      const core = (y: number): number => wallAt(p.outer, y) - 0.004;
      // Each row: a point on the slat's inner edge and one on its outer, as [radius, height].
      const rows: [V2, V2][] = [];
      const bevel = Math.min(0.06, (to - from) * 0.55);
      for (let k = 0; k <= ROWS; k++) {
        const t = k / ROWS;
        if (upper) {
          // Outside, the slat turns at a crease and runs back in and down to its end.
          const y = from + bevel + (to - from - bevel) * t;
          rows.push([[core(from + (to - from) * t), from + (to - from) * t], [slatReach(y), y]]);
        } else {
          // Its top is a face sloping up and inwards from the outer edge.
          const y = from + (to - from) * t;
          rows.push([[core(y + gap * 0.7 * t), y + gap * 0.7 * t], [slatReach(y), y]]);
        }
      }
      if (upper) rows.unshift([[core(from), from], [core(from) + 0.012, from]]);
      const pos: number[] = [];
      const uv: number[] = [];
      const at = (a: number, q: V2): V => [Math.cos(a) * q[0], q[1], Math.sin(a) * q[0]];
      const quad = (a: V, b: V, c: V, d: V): void => {
        for (const q of [a, b, c, a, c, d]) {
          pos.push(...q);
          uv.push(0, q[1] * 160);
        }
      };
      for (let k = 1; k < rows.length; k++) {
        const [[bi, bo], [ti, to_]] = [rows[k - 1]!, rows[k]!];
        quad(at(a0, bi), at(a0, bo), at(a0, to_), at(a0, ti));
        quad(at(a0, bo), at(a1, bo), at(a1, to_), at(a0, to_));
        quad(at(a1, bo), at(a1, bi), at(a1, ti), at(a1, to_));
      }
      for (const [inner, outer] of [rows[0]!, rows[rows.length - 1]!]) quad(at(a0, inner), at(a0, outer), at(a1, outer), at(a1, inner));
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geo.computeVertexNormals();
      add(root, geo, mat);
    }
  }
  return root;
}

let brass: THREE.MeshPhysicalMaterial | undefined;
/** Polished brass with its own surroundings to mirror: a bright window or two and dark between, as in a room. */
export function brassMaterial(): THREE.MeshPhysicalMaterial {
  if (brass) return brass;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 512;
  const g = c.getContext('2d')!;
  const sky = g.createLinearGradient(0, 0, 0, 512);
  for (const [at, colour] of [[0, '#fff8e8'], [0.3, '#b9ab90'], [0.55, '#8a7a5c'], [0.72, '#4a3218'], [1, '#2a1a0c']] as const) sky.addColorStop(at, colour);
  g.fillStyle = sky;
  g.fillRect(0, 0, 1024, 512);
  // Tall soft-edged strips all the way round: what draws the upright bands on a polished cylinder.
  const strips: readonly (readonly [number, number, string])[] = [[40, 60, '#ffffff'], [150, 34, '#4e3f24'], [250, 90, '#fff3d6'], [385, 46, '#3d3019'], [470, 22, '#ffffff'], [560, 70, '#57462a'], [690, 110, '#fffaf0'], [830, 30, '#42341c'], [905, 56, '#f4e2b8']];
  g.filter = 'blur(7px)';
  for (const [x, w, colour] of strips) {
    g.fillStyle = colour;
    g.fillRect(x, 70, w, 340);
  }
  const map = new THREE.CanvasTexture(c);
  map.mapping = THREE.EquirectangularReflectionMapping;
  map.colorSpace = THREE.SRGBColorSpace;
  brass = new THREE.MeshPhysicalMaterial({ color: 0xdcbc7c, metalness: 1, roughness: 0.2, clearcoat: 0.4, clearcoatRoughness: 0.08, envMap: map, envMapIntensity: 1.35, side: THREE.DoubleSide });
  return brass;
}

/** The brass cylinder's mirror skin and its thin stand (four bent legs crossing on the floor). */
export function brassStand(p: Pot3): Parts {
  const root = new THREE.Group();
  const metal = brassMaterial();
  add(root, new THREE.LatheGeometry(p.outer.map(([r, y]) => new THREE.Vector2(r + 0.0016, y < -0.37 ? y - 0.0012 : y)), 144), metal);
  const rim = p.outer[p.outer.length - 1]![0];
  add(root, new THREE.TorusGeometry(rim - 0.001, 0.0048, 12, 144), metal, [0, 0.002, 0]).rotation.x = Math.PI / 2;
  const floor = p.floor! + 0.0075;
  const [post, top, hold] = [0.208, -0.25, -0.366];
  for (let k = 0; k < 4; k++) {
    const a = 1.07 + (k * Math.PI) / 2;
    const at = (r: number, y: number): THREE.Vector3 => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
    const path = new THREE.CurvePath<THREE.Vector3>();
    path.add(new THREE.LineCurve3(at(post, top), at(post, floor + 0.05)));
    path.add(new THREE.QuadraticBezierCurve3(at(post, floor + 0.05), at(post, floor), at(post - 0.055, floor)));
    path.add(new THREE.LineCurve3(at(post - 0.055, floor), at(0, floor)));
    add(root, new THREE.TubeGeometry(path, 120, 0.0075, 16), metal);
    const cap = at(post, top);
    blob(root, metal, [cap.x, cap.y, cap.z], [0.0075, 0.0075, 0.0075]);
    const [from, to] = [at(post, hold), at(wallAt(p.outer, hold) - 0.004, hold)];
    limb(root, metal, [[from.x, from.y, from.z], [to.x, to.y, to.z]], 0.0065);
  }
  return root;
}

// --- Their painted surfaces -----------------------------------------------------------------------------

/** Where a square pot's front-right face is, as a share round the lathe. */
const FRONT_FACE = 0.186;

const hash1 = (n: number): number => Math.abs(Math.sin(n * 127.1 + 311.7) * 43758.5453) % 1;
const clamp01 = (t: number): number => Math.max(0, Math.min(1, t));

/** Hand-carved stoneware: buff clay under a thin lilac wash that sits in upright grooves, an aqua splash, a mark. */
export function driftwood(): Pot3['surface'] {
  const N = 62;
  return (a, h, inside) => {
    const grain = wrapNoise(a, h * 46, 300);
    const fine = wrapNoise(a + 0.7, h * 4, 70);
    // Sand in the clay: one tone to each small cell, about as tall as it is wide.
    const sand = hash1(Math.floor(a * 700) + Math.floor(h * 150) * 701) - 0.5;
    const coarse = wrapNoise(a + 0.2, h * 5, 190) - 0.5;
    const blotch = wrapFbm(a + 0.2, h * 3, 6);
    // Each groove is drawn by hand: its own place, lean, wander, width and depth.
    const at = Math.floor(a * N);
    let valley = 0;
    for (let k = at - 2; k <= at + 2; k++) {
      const i = ((k % N) + N) % N;
      const c = (k + 0.5 + (hash1(i) - 0.5) * 0.8) / N + (h - 0.5) * (hash1(i + 50) - 0.35) * 0.028 + (wrapNoise(i / N, h, 9) - 0.5) * 0.011;
      const w = (0.16 + hash1(i + 90) * 0.14) / N;
      valley = Math.max(valley, Math.exp(-(((a - c) / w) ** 2)) * (0.55 + hash1(i + 130) * 0.45));
    }
    // The carving stops short of the rim and fades near the foot.
    valley *= clamp01((0.93 - h) / 0.04) * clamp01((h - 0.02) / 0.1);
    let c = mix([174, 160, 138], [150, 142, 146], clamp01(0.5 + (blotch - 0.5) * 3 + (0.3 - h) * 1.3));
    c = mix(c, [122, 112, 118], clamp01(valley));
    c = mulc(c, 0.98 + grain * 0.06 + (fine - 0.5) * 0.08 + sand * 0.2 + coarse * 0.22);
    let z = 0.74 - valley * 0.52 + sand * 0.07 + coarse * 0.09;
    let r = 0.9;
    // Rim: pale, rubbed, with the clay showing warm along its outer edge.
    if (h > 0.945) {
      c = mix([158, 149, 150], [184, 166, 134], clamp01((0.972 - h) * 34));
      c = mulc(c, 0.96 + grain * 0.08 + sand * 0.2 + coarse * 0.2);
    }
    let du = a - FRONT_FACE;
    du -= Math.round(du);
    // The splash: crystals and specks along a band that climbs to the right, on an ochre halo.
    const slope = Math.max(-0.14, Math.min(0.14, du * 1.15));
    const band = Math.abs(h - 0.55 - slope + (wrapNoise(a, 0.7, 14) - 0.5) * 0.2);
    const near = clamp01(1 - band / 0.17);
    if (!inside && near > 0) {
      c = mix(c, [146, 128, 92], clamp01(near * 1.4) * clamp01(wrapFbm(a + 0.6, h * 5, 18) * 2.4 - 0.7));
      const clot = clamp01((wrapNoise(a, h * 5, 48) * 0.65 + wrapNoise(a + 0.4, h * 5, 150) * 0.35 - 0.55) * 9);
      // Broken up by the sand, so it reads as a rough bloom of glaze rather than spots.
      const crystal = clot * clamp01(near * 2 - 0.3) * clamp01(0.65 + sand * 1.6 + coarse * 1.4);
      if (crystal > 0.12) {
        c = mix(c, mix([134, 178, 164], [192, 216, 198], wrapNoise(a, h * 60, 200)), clamp01(crystal * 1.5));
        z += crystal * 0.22;
        r = 0.35;
      }
    }
    // The mark pressed in low on the front (our own: a sprout in a ring).
    du = a - (FRONT_FACE - 0.082);
    du -= Math.round(du);
    const [x, y] = [du * 1.25, (h - 0.19) * 0.32];
    const d = Math.hypot(x, y);
    if (d < 0.038 && !inside) {
      const stem = Math.abs(x) < 0.0028 && y > -0.022 && y < 0.008;
      const leaf = (s: number): boolean => ((x - s * 0.012) / 0.013) ** 2 + ((y - 0.012 - s * x * 0.3) / 0.007) ** 2 < 1;
      const raised = d > 0.029 || stem || leaf(-1) || leaf(1);
      c = mulc(raised ? [170, 150, 126] : [112, 96, 104], 0.9 + grain * 0.2);
      z = raised ? 0.9 : 0.3;
    }
    if (inside) return { c: mulc(c, h > 0.9 ? 0.92 : 0.6), z: 0.5, r: 0.9 };
    return { c, z, r };
  };
}

/** Small glazed tiles of every colour, set in grey grout. */
export function rainbowTiles(): Pot3['surface'] {
  const TILES = [[214, 42, 40], [240, 128, 40], [244, 204, 56], [96, 156, 70], [52, 112, 76], [86, 186, 196], [84, 110, 190], [140, 176, 214], [190, 112, 110], [228, 156, 160], [240, 234, 222], [28, 26, 28], [172, 108, 64]] as const;
  return (a, h, inside) => {
    if (inside) return { c: [150, 84, 56], z: 0.5, r: 0.9 };
    const u = a * 56;
    const v = h * 16;
    const [i, j] = [Math.floor(u), Math.floor(v)];
    const edge = Math.min(Math.min(u - i, i + 1 - u), Math.min(v - j, j + 1 - v));
    if (edge < 0.085) return { c: mulc([150, 140, 126], 0.85 + wrapNoise(a, h * 40, 300) * 0.3), z: 0.25, r: 0.9 };
    const pick = Math.abs(Math.sin(i * 127.1 + j * 311.7) * 43758.5453) % 1;
    const bevel = Math.min(1, (edge - 0.085) / 0.12);
    const c = mulc(TILES[Math.floor(pick * TILES.length)]!, 0.9 + wrapNoise(a, h * 12, 70) * 0.2);
    return { c, z: 0.55 + bevel * 0.3, r: 0.12, g: 1 };
  };
}

/** Plain white card. */
export function cardboard(): Pot3['surface'] {
  return (a, h, inside) => {
    const fibre = wrapNoise(a, h * 40, 300);
    return { c: mulc([244, 242, 236], (inside ? 0.8 : 0.97) + fibre * 0.05), z: 0.5 + (fibre - 0.5) * 0.08, r: 0.75 };
  };
}

/** A matte printed olive, finely layered. */
export function olivePrint(): Pot3['surface'] {
  return (_a, h, inside) => {
    const layer = (h * 120) % 1;
    return { c: mulc([122, 138, 90], (inside ? 0.6 : h > 0.9 ? 0.82 : 0.42) + layer * 0.08), z: 0.5, r: 0.6 };
  };
}

/** Polished brass, faintly brushed upright. */
export function brushedBrass(): Pot3['surface'] {
  return (a, h, inside) => {
    const streak = wrapNoise(a, h * 2, 160) * 0.6 + wrapNoise(a, h * 4, 420) * 0.4;
    const c = mulc([255, 224, 150], 0.9 + streak * 0.18);
    return { c: inside ? mulc(c, 0.55) : c, z: 0.5, r: 0.14 + streak * 0.1, m: inside ? 0.4 : 0.62 };
  };
}
