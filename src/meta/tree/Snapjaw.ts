/**
 * Snapjaw (our own man-eating plant, asked for 2026-12-14): a flytrap grown huge. Two hinged, violet-spotted
 * lobes ringed with long curved thorns, a dark throat, on a thick twisted stalk, with a small second trap beside
 * it. Its leaves are the houseplant rules' (Houseplants.ts).
 */
import * as THREE from 'three';
import { snapjawGrown } from './Houseplants.js';
import { mulberry32 } from '../../core/painting/Random.js';
import { crease, grain, noise, root, Skin, type P } from './Sculpt.js';

let skin: THREE.MeshPhysicalMaterial | undefined;

const mix = (a: number, b: number, t: number): number => a + (b - a) * Math.max(0, Math.min(1, t));
const blend = (a: P, b: P, t: number): P => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

/** What a head is doing: `shut` 0 open .. 1 closed (below 0 a yawn), where it looks, and how far it licks. */
export interface Act { shut: number; yaw: number; pitch: number; roll: number; lick: number }

interface Beat { at: number; len: number; mood: number; shut: number; ease: number; yaw: number; pitch: number; roll: number; n: number }

// Moods: resting shut, hanging open, half open, snapping, chewing, yawning, licking.
const SHUT = [0.93, 0.08, 0.5, 0.2, 0.82, 0.1, 0.22] as const;
const routines = new Map<number, Beat[]>();
/** A long shuffled routine for one head, the same every time for its seed (it comes round after minutes). */
function routine(seed: number): Beat[] {
  let r = routines.get(seed);
  if (r) return r;
  const rand = mulberry32(seed * 7919 + 5);
  r = [];
  let at = 0;
  let last = -1;
  for (let i = 0; i < 96; i++) {
    let mood = [0, 0, 1, 1, 2, 3, 4, 5, 6][Math.floor(rand() * 9)]!;
    if (mood === last) mood = (mood + 1) % 7;
    last = mood;
    const len = mood === 0 ? 3 + rand() * 6 : mood === 1 ? 2 + rand() * 4 : mood === 3 ? 0.8 + rand() * 1.4 : mood === 5 ? 2 + rand() : 1.5 + rand() * 2.5;
    r.push({ at, len, mood, shut: SHUT[mood]!, ease: rand() < 0.25 ? 0.14 : 0.45 + rand() * 0.6, yaw: (rand() - 0.5) * 0.7, pitch: (rand() - 0.5) * 0.24, roll: (rand() - 0.5) * 0.22, n: 1 + Math.floor(rand() * 3) });
    at += len;
  }
  routines.set(seed, r);
  return r;
}

const smooth = (t: number): number => {
  const k = Math.max(0, Math.min(1, t));
  return k * k * (3 - 2 * k);
};

export function act(t: number, seed: number): Act {
  const r = routine(seed);
  const end = r[r.length - 1]!;
  const total = end.at + end.len;
  const time = ((t % total) + total) % total;
  let i = 0;
  while (i < r.length - 1 && r[i + 1]!.at <= time) i++;
  const b = r[i]!;
  const was = r[(i + r.length - 1) % r.length]!;
  const since = time - b.at;
  const u = since / b.len;
  const k = smooth(since / b.ease);
  const turn = smooth(since / 1.1);
  // Rises from nothing and dies away again, so a mood's own movement joins smoothly to the next.
  const window = smooth(u * 5) * smooth((1 - u) * 5);
  let shut = was.shut + (b.shut - was.shut) * k;
  if (b.mood === 1) shut += Math.sin(since * 5) * 0.035 * window;
  if (b.mood === 3) shut += (0.95 - shut) * Math.abs(Math.sin(Math.PI * u * b.n)) ** 0.6;
  if (b.mood === 4) shut += Math.sin(since * 9) * 0.11 * window;
  if (b.mood === 5) shut -= window * 0.28;
  return {
    shut,
    yaw: was.yaw + (b.yaw - was.yaw) * turn + Math.sin(t * 0.8 + seed) * 0.04,
    pitch: was.pitch + (b.pitch - was.pitch) * turn + Math.sin(t * 1.3 + seed) * 0.02,
    roll: was.roll + (b.roll - was.roll) * turn,
    lick: b.mood === 6 ? window : 0,
  };
}

/**
 * One trap, built about its hinge: it opens towards the azimuth `az`, `size` long, the jaws `gape` radians
 * apart. Jaws and tongue are their own meshes so that `pose` can move them.
 */
function trap(mat: THREE.Material, az: number, tilt: number, size: number, gape: number, seed: number): { head: THREE.Group; pose: (t: number) => void } {
  const f0 = new THREE.Vector3(Math.sin(az), 0, Math.cos(az));
  const side = new THREE.Vector3(Math.cos(az), 0, -Math.sin(az));
  const up0 = new THREE.Vector3(0, 1, 0);
  const h = new THREE.Vector3();
  const head = new THREE.Group();
  const mesh = (out: Skin, parent: THREE.Object3D): THREE.Mesh => {
    const m = new THREE.Mesh(out.build(), mat);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const jaws: THREE.Group[] = [];
  let tongue: THREE.Group | undefined;
  // Where the tongue lies, and the way a lick pushes it.
  const rest = new THREE.Vector3();
  const reach = new THREE.Vector3();
  for (const jaw of [1, -1]) {
    const out = new Skin();
    const open = tilt + jaw * gape * (jaw > 0 ? 0.6 : 0.5);
    const f = f0.clone().multiplyScalar(Math.cos(open)).addScaledVector(up0, Math.sin(open));
    const u = up0.clone().multiplyScalar(Math.cos(open)).addScaledVector(f0, -Math.sin(open));
    const L = size * (jaw > 0 ? 1 : 0.94);
    /** A point of the lobe: `phi` hinge (π) to tip (0), `psi` across; `deep` its height, `out` 1 outside. */
    const at = (phi: number, psi: number, deep: number, rough: number): THREE.Vector3 => {
      const fwd = (L / 2) * (1 + Math.cos(phi));
      const wide = L * 0.5 * Math.sin(phi) ** 0.8 * Math.cos(psi);
      const rise = deep * L * Math.sin(phi) ** 0.7 * Math.sin(psi) ** 0.75 * jaw;
      return h.clone().addScaledVector(f, fwd).addScaledVector(side, wide).addScaledVector(u, rise + rough);
    };
    // Outside: swollen, ribbed, green flushing to violet, warted.
    out.grid(90, 90, false, (i, j) => {
      const phi = (i / 90) * Math.PI;
      const psi = (j / 90) * Math.PI;
      const q = at(phi, psi, 0.44, 0);
      const n = noise(q.x * 40 + seed, q.y * 40, q.z * 40);
      const vein = crease(psi * 5 + noise(phi * 4, psi * 2, seed) * 1.2, phi * 1.3, seed);
      const spot = Math.max(0, noise(q.x * 75, q.y * 75 + seed, q.z * 75) - 0.6) * 4;
      const wart = Math.max(0, noise(q.x * 210, q.y * 210, q.z * 210) - 0.66) * 3;
      q.addScaledVector(u, jaw * L * ((n - 0.5) * 0.045 - vein * 0.022 + wart * 0.012) * Math.sin(phi) * Math.sin(psi));
      let c = blend([66, 122, 40], [150, 176, 62], n * 1.4 - 0.2);
      c = blend(c, [104, 34, 92], spot * 0.85);
      c = blend(c, [40, 70, 26], vein * 0.7);
      c = blend(c, [196, 200, 120], wart * 0.5);
      // The lip round the mouth, flushed dark.
      c = blend(c, [120, 30, 70], (0.3 - Math.sin(psi)) * 4);
      return { p: [q.x, q.y, q.z], c };
    });
    // Inside: a shallow dished palate, crimson to black in the throat, stippled.
    out.grid(60, 60, false, (i, j) => {
      const phi = (i / 60) * Math.PI;
      const psi = (j / 60) * Math.PI;
      const q = at(phi, psi, 0.12, 0);
      const n = noise(q.x * 130, q.y * 130 + seed, q.z * 130);
      q.addScaledVector(u, jaw * L * (n - 0.5) * 0.02 * Math.sin(phi));
      let c = blend([150, 26, 62], [206, 60, 96], n * 2 - 0.6);
      c = blend(c, [30, 4, 26], (phi / Math.PI - 0.5) * 2.4);
      c = blend(c, [120, 150, 60], (0.16 - Math.sin(psi)) * 6);
      return { p: [q.x, q.y, q.z], c };
    });
    // The thorns round the rim: long, curved, crossing towards the other jaw.
    const teeth = 15;
    for (let k = 0; k < teeth * 2; k++) {
      const half = k < teeth ? 0 : Math.PI;
      const phi = 0.14 + ((k % teeth) / (teeth - 1)) * 2.35 + (jaw > 0 ? 0 : 0.07);
      const base = at(phi, half, 0.44, 0);
      const inward = h.clone().addScaledVector(f, base.clone().sub(h).dot(f)).sub(base).normalize();
      const len = L * (0.13 + noise(k, jaw, seed) * 0.11) * (phi > 1.9 ? 0.6 : 1);
      const mid = base.clone().addScaledVector(u, -jaw * len * 0.6).addScaledVector(inward, -len * 0.12);
      const end = base.clone().addScaledVector(u, -jaw * len).addScaledVector(inward, len * 0.34);
      root(out, [[base.x, base.y, base.z], [mid.x, mid.y, mid.z], [end.x, end.y, end.z]], L * 0.026, L * 0.0016, 0, seed + k, [238, 230, 190]);
    }
    // Trigger hairs on the palate.
    for (let k = 0; k < 6; k++) {
      const base = at(0.8 + (k % 3) * 0.55, 0.9 + (k > 2 ? 1.3 : 0), 0.12, 0);
      const end = base.clone().addScaledVector(u, -jaw * L * 0.09);
      root(out, [[base.x, base.y, base.z], [end.x, end.y, end.z]], L * 0.007, L * 0.001, 0, k, [230, 120, 150]);
    }
    const group = new THREE.Group();
    mesh(out, group);
    head.add(group);
    jaws.push(group);
    if (jaw > 0) continue;
    // The tongue: from the throat, along the floor of the mouth and lolling over the lower lip, grooved down its
    // middle. (`u` points up out of the lower jaw.)
    const spine = new THREE.CatmullRomCurve3(([[0.14, -0.08], [0.32, -0.058], [0.5, -0.048], [0.66, -0.048], [0.77, -0.035], [0.84, -0.008]] as const).map(([fwd, up]) => f.clone().multiplyScalar(fwd * L).addScaledVector(u, up * L)));
    const root0 = spine.getPointAt(0);
    const tip = new Skin();
    tip.grid(60, 24, true, (i, j) => {
      const t = i / 60;
      const a = (j / 24) * Math.PI * 2;
      const c = spine.getPointAt(t);
      const across = spine.getTangentAt(t).cross(side).normalize();
      if (across.dot(u) < 0) across.negate();
      const end = Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.8) / 0.2) ** 2));
      const w = L * (0.085 + 0.045 * Math.sin(t * Math.PI * 0.85)) * end + L * 0.002;
      const thick = L * 0.042 * (1 - t * 0.45) * end + L * 0.001;
      const groove = Math.sin(a) > 0 ? Math.exp(-((Math.cos(a) / 0.22) ** 2)) * thick * 0.5 : 0;
      const q = c.addScaledVector(side, Math.cos(a) * w).addScaledVector(across, Math.sin(a) * thick - groove).sub(root0);
      const n = noise(q.x * 260 + seed, q.y * 260, q.z * 260);
      let col = blend([190, 56, 100], [236, 122, 150], n);
      col = blend(col, [96, 14, 54], Math.max((0.35 - t) * 2.6, groove / thick));
      return { p: [q.x, q.y, q.z], c: col };
    });
    tongue = new THREE.Group();
    tongue.position.copy(root0);
    rest.copy(root0);
    reach.copy(f).multiplyScalar(L * 0.34).addScaledVector(u, L * 0.1);
    mesh(tip, tongue);
    group.add(tongue);
  }
  const pose = (t: number): void => {
    const a = act(t, seed);
    // Turning about `side` takes the front downwards, so the upper jaw closes with +, the lower with -.
    jaws[0]!.setRotationFromAxisAngle(side, a.shut * gape * 0.6);
    jaws[1]!.setRotationFromAxisAngle(side, -a.shut * gape * 0.5);
    head.rotation.set(0, a.yaw, 0);
    head.rotateOnAxis(side, a.pitch - a.shut * 0.06);
    head.rotateOnAxis(f0, a.roll);
    const loose = Math.max(0, 1 - a.shut);
    tongue!.position.copy(rest).addScaledVector(reach, a.lick);
    tongue!.quaternion.setFromAxisAngle(side, (Math.sin(t * 2.3) * 0.05 - a.lick * (0.12 + Math.sin(t * 7) * 0.1)) * loose).multiply(new THREE.Quaternion().setFromAxisAngle(up0, (Math.sin(t * 1.4) * 0.05 + a.lick * Math.sin(t * 4.5) * 0.22) * loose));
  };
  return { head, pose };
}



/** The jaws and their stalks at a progress (its leaves come from the houseplant rules); `userData.tick` moves it. */
export function snapjawMesh(seed: number, progress: number): THREE.Group {
  skin ??= new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.42, clearcoat: 0.5, clearcoatRoughness: 0.35, bumpMap: grain(), bumpScale: 1.6, side: THREE.DoubleSide });
  const s = snapjawGrown(progress);
  const out = new Skin();
  const g = new THREE.Group();
  const poses: ((t: number) => void)[] = [];
  const az = 0.5 + 0.75;
  /** A thick ringed stalk, twisted from two strands. */
  const stalk = (path: readonly P[], r: number): void => {
    root(out, path, r, r * 0.72, 0.5, seed, [96, 140, 50], [30, 60, -20]);
    root(out, path.map((p, i): P => [p[0] + Math.sin(i * 2.4) * r * 0.8, p[1], p[2] + Math.cos(i * 2.4) * r * 0.8]), r * 0.42, r * 0.2, 0.6, seed + 4, [110, 130, 50], [20, 60, -30]);
  };
  const head = (hinge: P, facing: number, tilt: number, size: number, gape: number, sd: number, late: number): void => {
    const t = trap(skin!, facing, tilt, size, gape, sd);
    t.head.position.set(...hinge);
    g.add(t.head);
    poses.push((time) => t.pose(time + late));
  };
  const hinge: P = [-0.035 * s, 0.3 * s, -0.02 * s];
  stalk([[0, -0.01, 0], [0.03 * s, 0.09 * s, -0.01], [-0.045 * s, 0.17 * s, 0.012], [-0.06 * s, 0.25 * s, -0.02], hinge], 0.026 * s);
  head(hinge, az, 0.22, 0.27 * s, 1.05, seed, 0);
  // The young one, on its own thin stalk, biting the air.
  if (progress > 0.35) {
    const k = snapjawGrown((progress - 0.35) * 1.5);
    const low: P = [-0.13 * k, 0.14 * k, 0.07 * k];
    stalk([[-0.02, -0.01, 0.02], [-0.09 * k, 0.05 * k, 0.04], [-0.095 * k, 0.11 * k, 0.085 * k], low], 0.009 * k);
    head(low, az - 2.3, 0.4, 0.1 * k, 0.8, seed + 9, 37);
  }
  const mesh = new THREE.Mesh(out.build(), skin);
  mesh.castShadow = mesh.receiveShadow = true;
  g.add(mesh);
  g.userData.tick = (t: number): void => poses.forEach((p) => p(t));
  return g;
}
