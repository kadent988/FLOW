/**
 * BREATHE's ambient wildlife (world plan phase 11): flocks of birds crossing the sky by day, small herds grazing
 * in open grassland, fish circling in deep lakes and rivers. No AI, needs or interaction: each moves on a fixed,
 * deterministic path from its site and the clock. Herds and fish show only where life has come back.
 * The paths are pure (and tested); the Wildlife class only draws them.
 */
import * as THREE from 'three';
import { COVER, gridPos, type LifeField } from './Ecology.js';
import { grove, groundAt, hash3, slopeAt, smooth } from './World.js';

export type V3 = [number, number, number];

export const WILD = {
  flocks: 4,
  /** Birds' height over sea level (world units), and the least they keep over the ground: under the camera. */
  birdAlt: 1.5,
  birdClear: 0.7,
  /** Birds keep to the distance (owner): gone within birdNear of the camera, full size past birdFar. */
  birdNear: 9,
  birdFar: 12,
  herds: 28,
  fishSpots: 40,
};

const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** Two unit tangents at a direction. */
function frame(d: V3): [V3, V3] {
  const t = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
  return [t, cross(d, t)];
}
/** A direction a small angle away from d (radians along two tangents). */
const offset = (d: V3, a: number, b: number): V3 => {
  const [t, s] = frame(d);
  return norm([d[0] + t[0] * a + s[0] * b, d[1] + t[1] * a + s[1] * b, d[2] + t[2] * a + s[2] * b]);
};

/** A flock: flies round a great circle (its axis), starting at a phase, at an angular speed (radians a second). */
export interface Flock {
  axis: V3;
  start: V3;
  phase: number;
  speed: number;
  size: number;
}

export function makeFlocks(n = WILD.flocks): Flock[] {
  const out: Flock[] = [];
  for (let i = 0; i < n; i++) {
    const axis = norm([hash3(i, 1, 1) - 0.5, (hash3(i, 2, 1) - 0.5) * 0.6, hash3(i, 3, 1) - 0.5]);
    const start = norm(cross(axis, Math.abs(axis[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    out.push({ axis, start, phase: hash3(i, 4, 1) * Math.PI * 2, speed: 0.035 + 0.02 * hash3(i, 5, 1), size: 6 + Math.floor(hash3(i, 6, 1) * 6) });
  }
  return out;
}

/** A flock's centre (unit direction) and heading (unit tangent) at a time. */
export function flockAt(f: Flock, t: number): { at: V3; fwd: V3 } {
  const a = f.phase + f.speed * t;
  const b = cross(f.axis, f.start);
  const c = Math.cos(a), s = Math.sin(a);
  return { at: [f.start[0] * c + b[0] * s, f.start[1] * c + b[1] * s, f.start[2] * c + b[2] * s], fwd: [-f.start[0] * s + b[0] * c, -f.start[1] * s + b[1] * c, -f.start[2] * s + b[2] * c] };
}

/** Bird k of a flock: its place in a loose V behind the leader, drifting a little. */
export function birdAt(f: Flock, k: number, t: number): { at: V3; fwd: V3; alt: number } {
  const { at, fwd } = flockAt(f, t);
  const side = cross(at, fwd);
  const row = Math.ceil(k / 2), arm = k % 2 ? 1 : -1;
  const back = row * 0.012, lat = row * 0.011 * arm;
  const wob = Math.sin(t * 0.7 + k * 1.9) * 0.002;
  const d = norm([at[0] - fwd[0] * back + side[0] * (lat + wob), at[1] - fwd[1] * back + side[1] * (lat + wob), at[2] - fwd[2] * back + side[2] * (lat + wob)]);
  return { at: d, fwd, alt: WILD.birdAlt + Math.sin(t * 0.5 + k) * 0.05 + row * 0.01 };
}

/** Open, gentle grassland for herds: savanna, temperate meadows, mediterranean hills; dry and not in the woods. */
export function herdSites(n = WILD.herds): V3[] {
  const out: V3[] = [];
  const N = 30000;
  for (let i = 0; i < N && out.length < n; i++) {
    // A scrambled walk over the sphere so the sites spread evenly round the planet.
    const j = (i * 7919) % N;
    const z = 1 - (2 * (j + 0.5)) / N, a = j * 2.399963, r = Math.sqrt(1 - z * z);
    const d: V3 = [Math.cos(a) * r, z, Math.sin(a) * r];
    const g = groundAt(d[0], d[1], d[2]);
    // (In clearings and open plains, never inside a wood.)
    if (g.h < 0.08 || g.h > 1.1 || g.level > 0.02 || g.river > 0.02 || g.forest > 0.5 || grove(d) > 0.2) continue;
    if (g.w.rainforest + g.w.wetland > 0.2) continue;
    if (g.w.savanna + g.w.temperate + g.w.mediterranean < 0.7) continue;
    if (slopeAt(d, g.h) > 0.12) continue;
    if (out.some((o) => o[0] * d[0] + o[1] * d[1] + o[2] * d[2] > Math.cos(0.18))) continue;
    out.push(d);
  }
  return out;
}

/** Animal k of a herd at a site: grazing slowly round its own little circle, the herd drifting a little. */
export function animalAt(site: V3, k: number, t: number): { at: V3; fwd: V3 } {
  const h = (s: number): number => hash3(Math.round(site[0] * 1e4), k, s);
  const rad = 0.004 + 0.006 * h(1), dir = h(2) < 0.5 ? 1 : -1;
  const ang = h(3) * Math.PI * 2 + t * 0.03 * dir;
  const cx = (h(4) - 0.5) * 0.014 + Math.sin(t * 0.011 + h(5) * 6) * 0.004, cy = (h(6) - 0.5) * 0.014 + Math.cos(t * 0.009 + h(7) * 6) * 0.004;
  const at = offset(site, cx + Math.cos(ang) * rad, cy + Math.sin(ang) * rad);
  const [tt, ss] = frame(site);
  const fx = -Math.sin(ang) * dir, fy = Math.cos(ang) * dir;
  return { at, fwd: norm([tt[0] * fx + ss[0] * fy, tt[1] * fx + ss[1] * fy, tt[2] * fx + ss[2] * fy]) };
}

/** Deep enough inland water (lakes, wide rivers) for fish: the place and its water level. */
export function fishSites(n = WILD.fishSpots): { at: V3; level: number }[] {
  const out: { at: V3; level: number }[] = [];
  const N = 40000;
  for (let i = 0; i < N && out.length < n; i++) {
    const j = (i * 104729) % N;
    const z = 1 - (2 * (j + 0.5)) / N, a = j * 2.399963, r = Math.sqrt(1 - z * z);
    const d: V3 = [Math.cos(a) * r, z, Math.sin(a) * r];
    const g = groundAt(d[0], d[1], d[2]);
    if (g.level < 0.02 || g.level - g.h < 0.09) continue;
    if (out.some((o) => o.at[0] * d[0] + o.at[1] * d[1] + o.at[2] * d[2] > Math.cos(0.03))) continue;
    out.push({ at: d, level: g.level });
  }
  return out;
}

/** Fish k at a site: circling just under the surface. */
export function fishAt(site: V3, k: number, t: number): { at: V3; fwd: V3 } {
  const rad = 0.002 + 0.0025 * hash3(Math.round(site[1] * 1e4), k, 1);
  const ang = k * 2.1 + t * (0.5 + 0.2 * k);
  const at = offset(site, Math.cos(ang) * rad, Math.sin(ang) * rad);
  const [tt, ss] = frame(site);
  return { at, fwd: norm([-tt[0] * Math.sin(ang) + ss[0] * Math.cos(ang), -tt[1] * Math.sin(ang) + ss[1] * Math.cos(ang), -tt[2] * Math.sin(ang) + ss[2] * Math.cos(ang)]) };
}

/** A model part: a box (centre, size, pitch about x) or flat triangles, and how light or dark it is. */
type Part = { box: [V3, V3, number?]; shade?: number } | { tris: number[]; shade?: number };
/** Parts into one geometry, with a per-vertex shade (as colour) so muzzles, hooves and fins can be darker. */
function model(parts: Part[]): THREE.BufferGeometry {
  const pos: number[] = [], colour: number[] = [];
  for (const p of parts) {
    let v: ArrayLike<number>;
    if ('box' in p) {
      const [c, s, pitch] = p.box;
      const g = new THREE.BoxGeometry(s[0], s[1], s[2]).toNonIndexed();
      if (pitch) g.rotateX(pitch);
      g.translate(c[0], c[1], c[2]);
      v = g.attributes.position!.array as Float32Array;
    } else v = p.tris;
    for (let i = 0; i < v.length; i++) pos.push(v[i]!);
    for (let i = 0; i < v.length / 3; i++) colour.push(p.shade ?? 1, p.shade ?? 1, p.shade ?? 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  g.computeVertexNormals();
  return g;
}

/** A grazing animal facing +z, head down to the grass: chest, back and rump, neck, head, ears, horns, tail, legs. */
const BEAST = model([
  { box: [[0, 0.034, 0], [0.02, 0.018, 0.05]] },
  { box: [[0, 0.036, 0.017], [0.022, 0.022, 0.018]] },
  { box: [[0, 0.036, -0.019], [0.021, 0.02, 0.016]] },
  { box: [[0, 0.027, 0], [0.016, 0.006, 0.036]], shade: 1.15 },
  { box: [[0, 0.034, 0.034], [0.01, 0.011, 0.022], 0.6] },
  { box: [[0, 0.021, 0.047], [0.01, 0.011, 0.016], 1.0] },
  { box: [[0, 0.013, 0.054], [0.008, 0.007, 0.008], 1.0], shade: 0.45 },
  { box: [[0.0065, 0.03, 0.043], [0.004, 0.007, 0.002], -0.3] },
  { box: [[-0.0065, 0.03, 0.043], [0.004, 0.007, 0.002], -0.3] },
  { box: [[0.004, 0.032, 0.047], [0.002, 0.009, 0.002], -0.5], shade: 0.5 },
  { box: [[-0.004, 0.032, 0.047], [0.002, 0.009, 0.002], -0.5], shade: 0.5 },
  { box: [[0, 0.032, -0.03], [0.003, 0.016, 0.003], -0.25], shade: 0.7 },
  ...[[1, 1], [-1, 1], [1, -1], [-1, -1]].flatMap(([sx, sz]): Part[] => [
    { box: [[sx! * 0.007, 0.019, sz! * 0.018], [0.006, 0.016, 0.007]] },
    { box: [[sx! * 0.007, 0.007, sz! * 0.018], [0.004, 0.012, 0.004]], shade: 0.8 },
    { box: [[sx! * 0.007, 0.001, sz! * 0.018], [0.0045, 0.002, 0.0045]], shade: 0.35 },
  ]),
]);

/** A bird facing +z, wings along x (the outer part longer and swept back, so it flaps more): body, head, beak, tail. */
const BIRD = model([
  { box: [[0, 0, 0], [0.011, 0.009, 0.046]] },
  { box: [[0, 0.003, 0.028], [0.009, 0.009, 0.012]] },
  { tris: [-0.002, 0.002, 0.034, 0.002, 0.002, 0.034, 0, 0.001, 0.044] },
  { tris: [0, 0, -0.018, -0.014, 0, -0.044, 0.014, 0, -0.044] },
  ...[1, -1].flatMap((s): Part[] => [
    { tris: [s * 0.004, 0, 0.012, s * 0.042, 0, 0.008, s * 0.004, 0, -0.012, s * 0.004, 0, -0.012, s * 0.042, 0, 0.008, s * 0.042, 0, -0.014] },
    { tris: [s * 0.042, 0, 0.008, s * 0.088, 0, -0.022, s * 0.042, 0, -0.014] },
  ]),
]);

/** A fish facing +z: a slim body, tail fin, back fin. */
const FISH = model([
  { box: [[0, 0, 0.002], [0.008, 0.006, 0.026]] },
  { box: [[0, 0, 0.017], [0.006, 0.0045, 0.008]] },
  { box: [[0, 0, -0.014], [0.005, 0.004, 0.01]] },
  { tris: [0, 0, -0.018, -0.0, 0.008, -0.03, 0, -0.008, -0.03] },
  { tris: [0, 0.003, 0.006, 0, 0.008, -0.002, 0, 0.003, -0.008] },
]);

const FISH_EACH = 3;

/** Draws the wildlife: three instanced meshes, their matrices set each frame. */
export class Wildlife {
  private readonly flocks = makeFlocks();
  private readonly herds = herdSites();
  private readonly fish = fishSites();
  private readonly herdSize: number[];
  private readonly birds: THREE.InstancedMesh;
  private readonly beasts: THREE.InstancedMesh;
  private readonly swimmers: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];

  constructor(scene: THREE.Scene, private readonly R: number, time: { value: number }) {
    this.herdSize = this.herds.map((_, i) => 4 + Math.floor(hash3(i, 9, 2) * 4));
    // Birds: a dark V of two wings that flap (each its own beat).
    const bird = BIRD.clone();
    const nBirds = this.flocks.reduce((s, f) => s + f.size, 0);
    const phase = new Float32Array(nBirds).map((_, i) => hash3(i, 3, 3) * 6.28);
    bird.setAttribute('aPhase', new THREE.InstancedBufferAttribute(phase, 1));
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x26282c, side: THREE.DoubleSide, transparent: true });
    birdMat.onBeforeCompile = (s) => {
      s.uniforms.uTime = time;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPhase; uniform float uTime;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n// Wingbeats with glides between.\nfloat beat = sin(uTime * 9.0 + aPhase) * (0.4 + 0.6 * step(0.0, sin(uTime * 0.6 + aPhase)));\ntransformed.y += beat * abs(position.x) * 0.8;');
    };
    this.birds = new THREE.InstancedMesh(bird, birdMat, nBirds);
    // Grazing animals: body, a lowered neck and head, four legs; coats per herd.
    const beast = BEAST;
    const nBeasts = this.herdSize.reduce((s, n) => s + n, 0);
    this.beasts = new THREE.InstancedMesh(beast, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true, vertexColors: true }), nBeasts);
    let k = 0;
    const coats = [0x8a6a48, 0x6e5440, 0xa88a62, 0x5c4a3e, 0xd8d0c0];
    this.herds.forEach((_, i) => {
      const c = new THREE.Color(coats[Math.floor(hash3(i, 8, 2) * coats.length)]!);
      for (let j = 0; j < this.herdSize[i]!; j++) this.beasts.setColorAt(k++, c.clone().multiplyScalar(0.9 + 0.2 * hash3(i, j, 4)));
    });
    // Fish: dark slips under the water.
    this.swimmers = new THREE.InstancedMesh(FISH, new THREE.MeshBasicMaterial({ color: 0x1d2a2c, transparent: true, opacity: 0.55, depthWrite: false }), this.fish.length * FISH_EACH);
    for (const mesh of [this.birds, this.beasts, this.swimmers]) {
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    }
    // Fish under the water surface: drawn before it.
    this.swimmers.renderOrder = -1;
    scene.add(this.birds, this.beasts, this.swimmers);
  }

  /** Place one instance: at a direction and height, facing fwd, scaled. */
  private put(mesh: THREE.InstancedMesh, i: number, at: V3, r: number, fwd: V3, scale: number): void {
    const [p, up, f, side] = this.v;
    up!.set(at[0], at[1], at[2]);
    f!.set(fwd[0], fwd[1], fwd[2]);
    side!.crossVectors(up!, f!).normalize();
    f!.crossVectors(side!, up!);
    this.m.makeBasis(side!.multiplyScalar(scale), up!.clone().multiplyScalar(scale), f!.multiplyScalar(scale));
    p!.set(at[0] * r, at[1] * r, at[2] * r);
    this.m.setPosition(p!);
    mesh.setMatrixAt(i, this.m);
  }

  /** day: 0 night .. 1 day (birds roost at night); field: life, so herds and fish come back with it. */
  update(t: number, day: number, field: LifeField, cam: THREE.Vector3): void {
    const R = this.R;
    let i = 0;
    for (const f of this.flocks)
      for (let k = 0; k < f.size; k++) {
        const b = birdAt(f, k, t);
        const ground = groundAt(b.at[0], b.at[1], b.at[2]).h;
        const r = R + Math.max(b.alt, ground + WILD.birdClear);
        const far = smooth(WILD.birdNear, WILD.birdFar, Math.hypot(b.at[0] * r - cam.x, b.at[1] * r - cam.y, b.at[2] * r - cam.z));
        this.put(this.birds, i++, b.at, r, b.fwd, day > 0.25 ? 1.3 * far : 0);
      }
    (this.birds.material as THREE.MeshBasicMaterial).opacity = Math.min(1, day * 2);
    i = 0;
    this.herds.forEach((site, h) => {
      const [fr, fc] = gridPos(site);
      const life = field.sample(fr, fc, COVER);
      const grown = Math.max(0, Math.min(1, (life - 0.55) / 0.2));
      for (let k = 0; k < this.herdSize[h]!; k++) {
        const a = animalAt(site, k, t);
        const g = groundAt(a.at[0], a.at[1], a.at[2]);
        this.put(this.beasts, i++, a.at, R + g.h - 0.004, a.fwd, grown * 0.8);
      }
    });
    i = 0;
    for (const s of this.fish) {
      const [fr, fc] = gridPos(s.at);
      const alive = field.sample(fr, fc, COVER) > 0.4 ? 1.1 : 0;
      for (let k = 0; k < FISH_EACH; k++) {
        const f = fishAt(s.at, k, t);
        this.put(this.swimmers, i++, f.at, R + s.level - 0.035, f.fwd, alive);
      }
    }
    for (const mesh of [this.birds, this.beasts, this.swimmers]) mesh.instanceMatrix.needsUpdate = true;
  }
}
