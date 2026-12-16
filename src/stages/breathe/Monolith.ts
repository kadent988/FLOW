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
  crystal: THREE.Mesh;
  shards: THREE.Group;
  glow: THREE.Mesh;
  /** 0..1 while held, then 1 for good; seconds since it woke (-1: asleep). */
  charge: number;
  woke: number;
}

/** A stone's geometry made rough (the same shift for corners that meet, so no cracks) and weathered: mottled, mossy low down. */
function weathered(geo: THREE.BufferGeometry, rough: number, moss: number, seed: number): THREE.BufferGeometry {
  const g = geo.toNonIndexed();
  const p = g.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(p.count * 3);
  const stone = new THREE.Color(0x6d7082), dark = new THREE.Color(0x4a4c5e), green = new THREE.Color(0x55763c), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = (k: number): number => hash3(Math.round(x * 97) + k, Math.round(y * 97), Math.round(z * 97), seed) - 0.5;
    p.setXYZ(i, x + n(1) * rough, y + n(2) * rough, z + n(3) * rough);
    c.copy(stone).lerp(dark, n(4) + 0.5);
    if (y < moss + n(5) * 0.35) c.lerp(green, 0.75);
    col.set([c.r, c.g, c.b], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** One carved sign (spiral, sun, waves, leaf, eye, branch) as a glowing line drawing. */
function glyph(k: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  g.strokeStyle = '#fff';
  g.lineWidth = 9;
  g.lineCap = g.lineJoin = 'round';
  g.shadowColor = '#fff';
  g.shadowBlur = 12;
  g.translate(64, 64);
  g.beginPath();
  if (k === 0) for (let a = 0; a < 15; a += 0.2) g.lineTo(Math.cos(a) * a * 3, Math.sin(a) * a * 3);
  else if (k === 1) {
    g.arc(0, 0, 20, 0, 7);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.moveTo(Math.cos(a) * 32, Math.sin(a) * 32);
      g.lineTo(Math.cos(a) * 46, Math.sin(a) * 46);
    }
  } else if (k === 2) for (const y of [-24, 4, 32]) for (let x = -40; x <= 40; x += 4) g[x === -40 ? 'moveTo' : 'lineTo'](x, y + Math.sin(x / 11) * 10);
  else if (k === 3) {
    g.moveTo(0, 46);
    g.bezierCurveTo(-52, 10, -20, -34, 0, -46);
    g.bezierCurveTo(20, -34, 52, 10, 0, 46);
    g.lineTo(0, -16);
  } else if (k === 4) {
    g.moveTo(-46, 0);
    g.quadraticCurveTo(0, -40, 46, 0);
    g.quadraticCurveTo(0, 40, -46, 0);
    g.moveTo(10, 0);
    g.arc(0, 0, 10, 0, 7);
  } else {
    g.moveTo(0, 46);
    g.lineTo(0, -46);
    for (const y of [22, -4, -30]) {
      g.moveTo(-28, y - 20);
      g.lineTo(0, y);
      g.lineTo(28, y - 20);
    }
  }
  g.stroke();
  return new THREE.CanvasTexture(c);
}

export class Monoliths {
  readonly stones: Stone[] = [];
  locked: Stone | null = null;
  private readonly lockAt = { x: 0, y: 0 };
  /** The stone just let go of: no new lock on it until the pointer has left it. */
  private left: Stone | null = null;

  constructor(scene: THREE.Scene, soft: THREE.Texture) {
    const rock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, flatShading: true });
    const gold = new THREE.MeshStandardMaterial({ color: 0xffe2a0, emissive: 0xd89a3c, emissiveIntensity: 0.9, roughness: 0.25, flatShading: true });
    const signs = [0, 1, 2, 3, 4, 5].map(glyph);
    const Y = new THREE.Vector3(0, 1, 0);
    for (const [i, d] of monolithSites().entries()) {
      const dir = new THREE.Vector3(...d);
      const foot = dir.clone().multiplyScalar(WORLD.radius + groundAt(...d).h - 0.08);
      const group = new THREE.Group();
      group.position.copy(foot);
      group.scale.setScalar(0.8);
      group.quaternion.setFromUnitVectors(Y, dir).multiply(new THREE.Quaternion().setFromAxisAngle(Y, i * 1.7));
      const add = (geo: THREE.BufferGeometry, x = 0, y = 0, z = 0): THREE.Mesh => {
        const m = new THREE.Mesh(geo, rock);
        m.position.set(x, y, z);
        m.castShadow = m.receiveShadow = true;
        group.add(m);
        return m;
      };
      // A stepped round plinth, then the slab itself: tapering, chipped, with a slanted pointed head.
      add(weathered(new THREE.CylinderGeometry(0.82, 0.95, 0.34, 10), 0.07, 0.04, i), 0, -0.03);
      add(weathered(new THREE.CylinderGeometry(0.56, 0.66, 0.18, 8), 0.05, 0.14, i + 9), 0, 0.22);
      const shaft = new THREE.CylinderGeometry(0.27, 0.4, 2, 4, 9).rotateY(Math.PI / 4).translate(0, 1.3, 0).scale(1, 1, 0.62);
      add(weathered(shaft, 0.035, 0.55, i + 21));
      add(weathered(new THREE.ConeGeometry(0.27, 0.36, 4).rotateY(Math.PI / 4).translate(0, 2.48, 0).scale(1, 1, 0.62), 0.03, 0, i + 33));
      // A ring of small leaning stones round it.
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2 + 0.3, h = 0.32 + 0.3 * hash3(i, k, 5);
        const small = add(weathered(new THREE.CylinderGeometry(0.07, 0.14, h, 5).translate(0, h / 2, 0), 0.04, 0.2, i + k), Math.cos(a) * 1.35, -0.1, Math.sin(a) * 1.35);
        small.rotation.set(Math.sin(a) * 0.22, a, -Math.cos(a) * 0.22);
      }
      // Carved signs up both broad faces: faint at rest, they light from the foot up as it charges (a shape cue, not colour alone).
      const runes: THREE.Mesh[] = [];
      for (let k = 0; k < 6; k++) {
        const y = 0.62 + k * 0.29, half = (0.4 - (0.13 * (y - 0.3)) / 2) * 0.707 * 0.62 + 0.022;
        const mat = new THREE.MeshBasicMaterial({ map: signs[(k + i) % 6]!, color: 0xffd47a, transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending });
        const front = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.25), mat);
        front.position.set(0, y, half);
        front.rotation.x = -0.029;
        const back = new THREE.Mesh(front.geometry, mat);
        back.position.set(0, y, -half);
        back.rotation.set(-0.029, Math.PI, 0, 'YXZ');
        runes.push(front);
        group.add(front, back);
      }
      // A crystal floating over the head with three shards circling it, so it is noticed from a way off.
      const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.17).scale(1, 1.7, 1), gold);
      const shards = new THREE.Group();
      for (let k = 0; k < 3; k++) {
        const a = (k / 3) * Math.PI * 2;
        const shard = new THREE.Mesh(new THREE.TetrahedronGeometry(0.09), rock.clone());
        (shard.material as THREE.MeshStandardMaterial).vertexColors = false;
        (shard.material as THREE.MeshStandardMaterial).color.set(0x8a8da0);
        shard.position.set(Math.cos(a) * 0.52, Math.sin(a * 2) * 0.08, Math.sin(a) * 0.52);
        shard.rotation.set(a, a * 2, 0);
        shards.add(shard);
      }
      // A soft light on the plinth, and the ring that closes round the stone when the light locks on.
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: soft, color: 0xffc870, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
      glow.position.y = 0.34;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.022, 6, 48).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0.9 }));
      group.add(crystal, shards, glow, halo);
      const g = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
      const motes = new THREE.Points(g, new THREE.PointsMaterial({ map: soft, color: 0xffd890, size: 0.07, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
      motes.frustumCulled = false;
      group.add(motes);
      scene.add(group);
      this.stones.push({ dir, foot, group, runes, motes, halo, crystal, shards, glow, charge: 0, woke: -1 });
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
        (r.material as THREE.MeshBasicMaterial).opacity = awake || s.charge * 6 > k ? 1 : here ? 0.6 : 0.3 + 0.15 * Math.sin(time * 1.6 - k * 0.7);
      });
      // Locked: a ring appears round the stone; charging draws it up, and the shards in round the crystal.
      s.halo.visible = here && !awake;
      s.halo.position.y = 0.5 + s.charge * 2.3;
      s.halo.scale.setScalar(1 + Math.sin(time * 6) * 0.04 - s.charge * 0.5);
      s.crystal.position.y = 3.05 + Math.sin(time * 1.4) * 0.07 + (awake ? 0.25 : 0);
      s.crystal.rotation.y = time * (awake ? 1.2 : 0.6 + s.charge * 5);
      s.crystal.scale.setScalar(1 + s.charge * 0.25);
      s.shards.position.y = s.crystal.position.y;
      s.shards.rotation.y = -time * (0.8 + (awake ? 0 : s.charge * 6));
      s.shards.scale.setScalar(awake ? 1.35 : 1 - s.charge * 0.45);
      (s.glow.material as THREE.MeshBasicMaterial).opacity = awake ? 0.6 : 0.22 + s.charge * 0.5 + (here ? 0.15 : 0);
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
      (s.motes.material as THREE.PointsMaterial).size = 0.07 + s.charge * (awake ? 0 : 0.06);
      (s.motes.material as THREE.PointsMaterial).opacity = flare ? 1 - flare * flare : 1;
    }
  }
}
