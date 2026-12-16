import * as THREE from 'three';
import { addCloudShade, GUST_GLSL, type CloudField } from './Clouds.js';
import { DEV } from './Dev.js';

/**
 * BREATHE dense grass (polish plan F): many small tufts on the ground round the lit place, in one instanced draw.
 * They are scattered on the ground's own triangles (so they sit on it exactly, no height lookup), the same tufts
 * every time for a triangle (hashed by its index), and taken from the ground buffers: its bare and alive colours
 * (so the grass is the land's colour as it grows), its life, and its rock, sand and snow cover (no grass there). Remade when the lit
 * place has moved a little or every few seconds as life grows; the far ones shrink into the ground, so the edge of
 * the patch never shows. Wind bends them in the shader.
 */
export interface GrassGround {
  pos: ArrayLike<number>;
  /** The ground's bare and fully alive colour per corner (the grass mixes them by its own life, not waiting for the ground). */
  bare: ArrayLike<number>;
  alive: ArrayLike<number>;
  /** Per corner: rock, sand, snow weight and shade (aSurf), and dry, wet, cold, ice (aMat). */
  surf: ArrayLike<number>;
  mat: ArrayLike<number>;
  /** Each chunk's middle direction, its angular size and its triangle list (corner indices). */
  chunks: { dir: THREE.Vector3; ang: number; index: ArrayLike<number> }[];
}

export const GRASS = {
  /** Radius of the full-density patch (world units) and tufts per ground triangle (about 0.005 units² each). */
  reach: 5,
  /**
   * (Owner 2026-12-16: grass must not stop in the distance.) Out to `far` the tufts thin as (reach/d)^2.5 and grow
   * to make up for it (at most `grow` times), so the cover looks the same; past it the fog has the land.
   */
  far: 15,
  grow: 2.2,
  perTri: 2,
  /** Remade after the lit place moves this far, or after this many seconds. */
  move: 0.8,
  every: 3,
};

export class Grass {
  readonly mesh: THREE.InstancedMesh;
  private readonly cap: number;
  private at = new THREE.Vector3(1e9, 0, 0);
  private since = 1e9;
  private readonly spotU = { value: new THREE.Vector3() };
  private readonly keep: THREE.InstancedBufferAttribute;

  constructor(private readonly ground: GrassGround, time: { value: number }, shade: CloudField, private readonly life: (corner: number) => number) {
    this.cap = 130000;
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.uTime = time;
      s.uniforms.uGrass = DEV.uGrass;
      s.uniforms.uReach = { value: GRASS.reach };
      s.uniforms.uFar = { value: GRASS.far };
      s.uniforms.uGrow = { value: GRASS.grow };
      s.uniforms.uSpot = this.spotU;
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uGrass; uniform float uReach; uniform float uFar; uniform float uGrow; uniform vec3 uSpot; attribute float aKeep;\n' + GUST_GLSL)
        // Lit like the ground beneath (the blade's own normal would flicker dark and light as it turns).
        .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
        .replace('#include <begin_vertex>', [
          'vec3 transformed = position;',
          'vec3 ip = instanceMatrix[3].xyz;',
          // Far off: fewer, bigger tufts (each fades by its own keep value, so none pops), gone into the fog at uFar.
          'float d = length(ip - uSpot);',
          'float pv = pow(min(1.0, uReach / max(d, 1e-3)), 2.5), p = pv / 0.75;',
          'float k = (1.0 - smoothstep(p * 0.75, p, aKeep)) * (1.0 - smoothstep(uFar * 0.85, uFar, d)) * uGrass;',
          'transformed *= min(uGrow, pow(pv, -0.4));',
          'transformed.y *= k;',
          'float bend = transformed.y * transformed.y;',
          'transformed.x += (sin(uTime * 1.9 + ip.x * 2.3 + ip.z * 1.7) * 0.6 + sin(uTime * 3.7 + ip.y * 5.0) * 0.25) * 0.35 * bend;',
          'transformed.z += cos(uTime * 1.5 + ip.z * 2.1) * 0.25 * bend;',
          // Gusts roll over the hills: the tufts lean with them and flash paler.
          'transformed.xz += gustPush(ip, mat3(instanceMatrix)) * 0.8 * bend;',
          'vColor.rgb *= 1.0 + 0.16 * gustAt(ip) * position.y;',
        ].join('\n'));
      addCloudShade(s, shade);
    };
    this.mesh = new THREE.InstancedMesh(tuft(), mat, this.cap);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3);
    this.keep = new THREE.InstancedBufferAttribute(new Float32Array(this.cap), 1);
    this.mesh.geometry.setAttribute('aKeep', this.keep);
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
    this.mesh.count = 0;
  }

  /** Remakes the patch round `spot` (a point on the ground) when it has moved or grown enough. */
  update(dt: number, spot: THREE.Vector3, show: boolean): void {
    this.mesh.visible = show;
    this.spotU.value.copy(spot);
    this.since += dt;
    if (!show || (spot.distanceTo(this.at) < GRASS.move && this.since < GRASS.every)) return;
    this.at.copy(spot);
    this.since = 0;
    this.mesh.count = scatter(this.ground, spot, this.life, this.mesh.instanceMatrix.array as Float32Array, this.mesh.instanceColor!.array as Float32Array, this.cap, this.keep.array as Float32Array);
    this.keep.needsUpdate = true;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** Hash of two integers to 0..1. */
function h2(a: number, b: number): number {
  let x = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  x ^= x >>> 15;
  x = Math.imul(x, 0x27d4eb2d);
  x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}

/**
 * Writes tufts on the triangles within reach of `spot` into `m` (instance matrices) and `col` (colours); returns
 * how many. Pure apart from the arrays, so it can be tested.
 */
export function scatter(g: GrassGround, spot: THREE.Vector3, life: (corner: number) => number, m: Float32Array, col: Float32Array, cap: number, keep?: Float32Array): number {
  const r = spot.length();
  const sx = spot.x / r, sy = spot.y / r, sz = spot.z / r;
  const reach = GRASS.reach, far = GRASS.far, reach2 = far * far, span = far / r;
  const { pos, bare: gb, alive: ga, surf, mat } = g;
  let n = 0;
  for (const ch of g.chunks) {
    if (ch.dir.x * sx + ch.dir.y * sy + ch.dir.z * sz < Math.cos(Math.min(Math.PI, ch.ang + span))) continue;
    const idx = ch.index;
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t]!, b = idx[t + 1]!, c = idx[t + 2]!;
      const ax = pos[a * 3]!, ay = pos[a * 3 + 1]!, az = pos[a * 3 + 2]!;
      const dx = ax - spot.x, dy = ay - spot.y, dz = az - spot.z;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > reach2) continue;
      // Far off, only the tufts the shader can show before the next remake (a margin for the spot moving meanwhile).
      const thin = d2 > reach * reach ? Math.min(1, 1.5 * (reach / Math.max(0.1, Math.sqrt(d2) - GRASS.move * 1.5)) ** 2.5) : 1;
      // No grass on rock, sand, snow, ice or dry desert, nor where life has not come (the first corner speaks for the triangle).
      const bare = Math.max(surf[a * 4]!, surf[a * 4 + 1]!, surf[a * 4 + 2]!, mat[a * 4 + 3]!);
      const dry = mat[a * 4]!;
      const la = life(a);
      const grown = la * (1 - smooth(0.25, 0.5, bare)) * (1 - smooth(0.55, 0.95, dry));
      if (grown < 0.05) continue;
      const tid = t + (a & 0xffff) * 7;
      for (let k = 0; k < GRASS.perTri; k++) {
        if (n >= cap) return n;
        if (h2(tid, k * 5 + 1) > grown) continue;
        const kp = h2(tid, k * 5 + 7);
        if (kp > thin) continue;
        if (keep) keep[n] = kp;
        let u = h2(tid, k * 5 + 2), v = h2(tid, k * 5 + 3);
        if (u + v > 1) {
          u = 1 - u;
          v = 1 - v;
        }
        const w = 1 - u - v;
        const px = ax * w + pos[b * 3]! * u + pos[c * 3]! * v;
        const py = ay * w + pos[b * 3 + 1]! * u + pos[c * 3 + 1]! * v;
        const pz = az * w + pos[b * 3 + 2]! * u + pos[c * 3 + 2]! * v;
        const pl = Math.hypot(px, py, pz);
        const ux = px / pl, uy = py / pl, uz = pz / pl;
        // A tangent turned by the tuft's own yaw, and the third axis.
        let tx = -uz, ty = 0, tz = ux;
        if (Math.abs(uy) > 0.9) {
          tx = 0;
          ty = uz;
          tz = -uy;
        }
        const tl = Math.hypot(tx, ty, tz);
        tx /= tl;
        ty /= tl;
        tz /= tl;
        const bx = uy * tz - uz * ty, by = uz * tx - ux * tz, bz = ux * ty - uy * tx;
        const yaw = h2(tid, k * 5 + 4) * Math.PI * 2, cs = Math.cos(yaw), sn = Math.sin(yaw);
        const ex = tx * cs + bx * sn, ey = ty * cs + by * sn, ez = tz * cs + bz * sn;
        const fx = bx * cs - tx * sn, fy = by * cs - ty * sn, fz = bz * cs - tz * sn;
        // Taller where wetter and more alive, shorter in dry country.
        const hgt = (0.04 + 0.048 * h2(tid, k * 5 + 5)) * (0.5 + 0.5 * grown) * (1 - 0.45 * dry) * (1 + 0.4 * mat[a * 4 + 1]!);
        const wid = 0.04;
        const o = n * 16;
        m[o] = ex * wid; m[o + 1] = ey * wid; m[o + 2] = ez * wid; m[o + 3] = 0;
        m[o + 4] = ux * hgt; m[o + 5] = uy * hgt; m[o + 6] = uz * hgt; m[o + 7] = 0;
        m[o + 8] = fx * wid; m[o + 9] = fy * wid; m[o + 10] = fz * wid; m[o + 11] = 0;
        m[o + 12] = px; m[o + 13] = py; m[o + 14] = pz; m[o + 15] = 1;
        // The ground's colour there, a little brighter and greener, each tuft its own shade.
        const j = 0.88 + 0.24 * h2(tid, k * 5 + 6);
        const cr = gb[a * 3]! + (ga[a * 3]! - gb[a * 3]!) * la, cg = gb[a * 3 + 1]! + (ga[a * 3 + 1]! - gb[a * 3 + 1]!) * la, cb = gb[a * 3 + 2]! + (ga[a * 3 + 2]! - gb[a * 3 + 2]!) * la;
        col[n * 3] = cr * 1.05 * j;
        col[n * 3 + 1] = cg * 1.15 * j;
        col[n * 3 + 2] = cb * 0.95 * j;
        n++;
      }
    }
  }
  return n;
}

function smooth(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** One tuft: five thin bent blades fanned round its foot, dark at the root and lighter at the tip (unit size). */
function tuft(): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [], idx: number[] = [];
  const blades = 5, segs = 3;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + i * 0.7;
    const ox = Math.cos(a) * 0.35, oz = Math.sin(a) * 0.35;
    const lean = 0.25 + 0.2 * ((i * 37) % 5) / 5;
    const tall = 0.7 + 0.3 * ((i * 53) % 7) / 7;
    const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const f = s / segs, w = 0.065 * (1 - f) + 0.003;
      const x = ox + Math.cos(a) * lean * f * f, z = oz + Math.sin(a) * lean * f * f, y = tall * f;
      // Across the blade: perpendicular to its lean direction.
      const cx = -Math.sin(a) * w, cz = Math.cos(a) * w;
      pos.push(x - cx, y, z - cz, x + cx, y, z + cz);
      const shade = 0.55 + 0.6 * f;
      col.push(shade, shade, shade, shade, shade, shade);
    }
    for (let s = 0; s < segs; s++) {
      const p = base + s * 2;
      idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(idx);
  return g;
}
