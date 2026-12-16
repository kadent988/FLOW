import * as THREE from 'three';
import { groundAt, hash3, WORLD, type Dir } from './World.js';

/**
 * BREATHE's stone monoliths (owner 2026-12-16): a few tall carved stones far apart. The light locks onto one that is
 * near; holding the left button charges it, and then life bursts from it over a wide circle. Each wakes once.
 */
export const MONOLITH = {
  count: 5,
  /** Lock within this of the stone (world units); the pointer moved this far (pixels) lets go. */
  lock: 1.8,
  letGo: 130,
  /** Seconds of holding to wake it; how far its bloom reaches, and seconds it takes to get there. */
  charge: 2.2,
  reach: 12,
  burst: 2.5,
};

/** Where they stand: dry, open, gentle ground, each as far from the others as the land allows (unit directions). */
export function monolithSites(count = MONOLITH.count): Dir[] {
  const open: Dir[] = [];
  const n = 2500;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), a = i * 2.399963;
    const d: Dir = [Math.cos(a) * r, y, Math.sin(a) * r];
    const g = groundAt(...d);
    if (g.h > 0.12 && g.h < 1.2 && g.biome !== 'ice' && !(g.level > 0.02 && g.h < g.level + 0.06) && g.river < 0.1) open.push(d);
  }
  if (!open.length) return [];
  const picked: Dir[] = [open[Math.floor(hash3(1, 2, 3, WORLD.seed) * open.length)]!];
  const near = open.map(() => Infinity);
  while (picked.length < count) {
    const last = picked[picked.length - 1]!;
    let best = 0;
    for (let i = 0; i < open.length; i++) {
      const d = open[i]!;
      near[i] = Math.min(near[i]!, Math.acos(Math.max(-1, Math.min(1, d[0] * last[0] + d[1] * last[1] + d[2] * last[2]))));
      if (near[i]! > near[best]!) best = i;
    }
    picked.push(open[best]!);
  }
  return picked;
}

const MOTES = 60;

interface Stone {
  dir: THREE.Vector3;
  foot: THREE.Vector3;
  group: THREE.Group;
  runes: THREE.Mesh[];
  motes: THREE.Points;
  halo: THREE.Mesh;
  /** 0..1 while held, then 1 for good; seconds since it woke (-1: asleep). */
  charge: number;
  woke: number;
}

export class Monoliths {
  readonly stones: Stone[] = [];
  locked: Stone | null = null;
  private readonly lockAt = { x: 0, y: 0 };
  /** The stone just let go of: no new lock on it until the pointer has left it. */
  private left: Stone | null = null;

  constructor(scene: THREE.Scene, soft: THREE.Texture) {
    const rock = new THREE.MeshStandardMaterial({ color: 0x55586a, roughness: 0.9, flatShading: true });
    const Y = new THREE.Vector3(0, 1, 0);
    for (const [i, d] of monolithSites().entries()) {
      const dir = new THREE.Vector3(...d);
      const foot = dir.clone().multiplyScalar(WORLD.radius + groundAt(...d).h - 0.08);
      const group = new THREE.Group();
      group.position.copy(foot);
      group.scale.setScalar(0.7);
      group.quaternion.setFromUnitVectors(Y, dir).multiply(new THREE.Quaternion().setFromAxisAngle(Y, i * 1.7));
      // A tapering four-sided slab with a pointed head, and two small stones leaning by it.
      const slab = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 2.1, 4).translate(0, 1.05, 0), rock);
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.32, 4).translate(0, 2.26, 0), rock);
      slab.scale.z = head.scale.z = 0.62;
      group.add(slab, head);
      for (const [x, z, h] of [[0.62, 0.2, 0.55], [-0.55, -0.25, 0.38]] as const) {
        const small = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, h, 4).translate(0, h / 2, 0), rock);
        small.position.set(x, 0, z);
        small.rotation.z = -x * 0.25;
        group.add(small);
      }
      // Carved marks up both faces: dim at rest, they light from the foot up as it charges (a shape cue, not colour alone).
      const runes: THREE.Mesh[] = [];
      for (let k = 0; k < 6; k++) {
        const y = 0.35 + k * 0.28, inset = (0.38 - (0.14 * y) / 2.1) * 0.707 * 0.62 + 0.012;
        const mat = new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.3, depthWrite: false });
        const mark = new THREE.Mesh(new THREE.BoxGeometry(k % 2 ? 0.2 : 0.11, k % 3 ? 0.05 : 0.14, inset * 2), mat);
        mark.position.y = y;
        mark.rotation.z = k % 2 ? 0 : 0.6;
        runes.push(mark);
        group.add(mark);
      }
      // A ring hovering over the head, and sparks circling it, so it is noticed from a way off.
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.025, 6, 40).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.85 }));
      halo.position.y = 2.75;
      group.add(halo);
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
      const motes = new THREE.Points(g, new THREE.PointsMaterial({ map: soft, color: 0xffd890, size: 0.11, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      motes.frustumCulled = false;
      group.add(motes);
      scene.add(group);
      this.stones.push({ dir, foot, group, runes, motes, halo, charge: 0, woke: -1 });
    }
  }

  /** Lock onto a stone near `aim` (unit), and keep it until the pointer moves well away. Returns the locked one. */
  aim(aim: THREE.Vector3, x: number, y: number, held: boolean): Stone | null {
    if (this.locked && !held && Math.hypot(x - this.lockAt.x, y - this.lockAt.y) > MONOLITH.letGo) {
      this.left = this.locked;
      this.locked = null;
    }
    if (this.locked) return this.locked;
    const near = this.stones.find((s) => s.dir.angleTo(aim) * WORLD.radius < MONOLITH.lock) ?? null;
    if (near !== this.left) {
      this.left = null;
      if (near) {
        this.locked = near;
        this.lockAt.x = x;
        this.lockAt.y = y;
      }
    }
    return this.locked;
  }

  /** Charge the locked stone while held; `bloom(dir, radius)` is called as a woken stone's life spreads out. */
  update(dt: number, time: number, held: boolean, bloom: (dir: THREE.Vector3, radius: number, age: number) => void): void {
    for (const s of this.stones) {
      const here = s === this.locked;
      if (s.woke < 0) {
        s.charge = Math.max(0, Math.min(1, s.charge + (here && held ? dt / MONOLITH.charge : -dt)));
        if (s.charge >= 1) s.woke = 0;
      } else if (s.woke < MONOLITH.burst) {
        s.woke = Math.min(MONOLITH.burst, s.woke + dt);
        const u = s.woke / MONOLITH.burst;
        bloom(s.dir, MONOLITH.reach * (1 - (1 - u) * (1 - u)), u);
      }
      const awake = s.woke >= 0;
      s.runes.forEach((r, k) => {
        (r.material as THREE.MeshBasicMaterial).opacity = awake || s.charge * 6 > k ? 1 : here ? 0.55 : 0.25 + 0.15 * Math.sin(time * 1.6 + k * 0.7);
      });
      // Locked: the ring drops round the stone and turns; charging draws it down and the sparks in and up.
      s.halo.position.y = 2.75 + Math.sin(time * 1.4) * 0.08 - s.charge * (awake ? 0 : 1.6);
      s.halo.scale.setScalar(here && !awake ? 1.8 + Math.sin(time * 6) * 0.12 - s.charge * 0.9 : 1);
      const flare = awake && s.woke < MONOLITH.burst ? s.woke / MONOLITH.burst : 0;
      const spin = awake ? 0.5 : 0.7 + s.charge * 5;
      const pos = s.motes.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < MOTES; i++) {
        const k = i / MOTES, a = i * 2.4 + time * spin * (0.6 + k);
        const rise = (k + time * (0.08 + s.charge * 0.5)) % 1;
        const rad = flare ? 0.5 + flare * 4 * (0.5 + k) : (0.75 - 0.45 * s.charge) * (1 - rise * 0.4) + (here && !awake ? 0.3 * (1 - s.charge) : 0);
        pos.setXYZ(i, Math.cos(a) * rad, rise * (2.8 + flare * 3), Math.sin(a) * rad);
      }
      pos.needsUpdate = true;
      (s.motes.material as THREE.PointsMaterial).size = 0.11 + s.charge * (awake ? 0 : 0.08);
      (s.motes.material as THREE.PointsMaterial).opacity = flare ? 1 - flare * flare : 1;
    }
  }
}
