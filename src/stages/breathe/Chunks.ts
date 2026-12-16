import * as THREE from 'three';

/**
 * BREATHE terrain chunking (owner brief 2026-12-15, performance: "terrain chunking and level of detail"). The
 * ground (800k triangles) and the water (400k) are one vertex buffer each, but drawn as many chunk meshes that
 * share it: each chunk has its own triangle list and bounds, so three drops the ones outside the view (and the
 * shadow view), and `cullChunks` drops the ones over the planet's horizon. A proposal; chunk size is a guess.
 */
export interface Chunk {
  mesh: THREE.Mesh;
  /** Unit direction of the chunk's middle, how wide it is (radians), and its highest point above the sea. */
  dir: THREE.Vector3;
  ang: number;
  high: number;
}

const ROWS = 16;
const COLS = 32;

/**
 * Split triangles into chunks by where they lie on the sphere. `attrs` are shared by every chunk (so they upload
 * once); `dirs` are each corner's unit direction and `heights` its height above the sea.
 */
export function chunked(attrs: Record<string, THREE.BufferAttribute>, index: ArrayLike<number>, dirs: ArrayLike<number>, heights: ArrayLike<number>, material: THREE.Material, shadow: boolean, renderOrder = 0): { group: THREE.Group; chunks: Chunk[] } {
  const bins = new Map<number, number[]>();
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]!, b = index[t + 1]!, c = index[t + 2]!;
    const x = dirs[a * 3]! + dirs[b * 3]! + dirs[c * 3]!, y = dirs[a * 3 + 1]! + dirs[b * 3 + 1]! + dirs[c * 3 + 1]!, z = dirs[a * 3 + 2]! + dirs[b * 3 + 2]! + dirs[c * 3 + 2]!;
    const l = Math.hypot(x, y, z) || 1;
    const row = Math.min(ROWS - 1, Math.floor(((Math.asin(Math.max(-1, Math.min(1, y / l))) + Math.PI / 2) / Math.PI) * ROWS));
    const col = Math.min(COLS - 1, Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * COLS));
    const key = row * COLS + col;
    const list = bins.get(key);
    if (list) list.push(t);
    else bins.set(key, [t]);
  }
  const pos = attrs.position!.array as ArrayLike<number>;
  const group = new THREE.Group();
  const chunks: Chunk[] = [];
  for (const tris of bins.values()) {
    const idx = new Uint32Array(tris.length * 3);
    const used = new Set<number>();
    tris.forEach((t, i) => {
      for (let k = 0; k < 3; k++) {
        const v = index[t + k]!;
        idx[i * 3 + k] = v;
        used.add(v);
      }
    });
    let cx = 0, cy = 0, cz = 0, px = 0, py = 0, pz = 0, high = 0;
    for (const v of used) {
      cx += dirs[v * 3]!;
      cy += dirs[v * 3 + 1]!;
      cz += dirs[v * 3 + 2]!;
      px += pos[v * 3]!;
      py += pos[v * 3 + 1]!;
      pz += pos[v * 3 + 2]!;
      high = Math.max(high, heights[v]!);
    }
    const n = used.size;
    const dir = new THREE.Vector3(cx, cy, cz).normalize();
    const centre = new THREE.Vector3(px / n, py / n, pz / n);
    let radius = 0, cos = 1;
    for (const v of used) {
      radius = Math.max(radius, Math.hypot(pos[v * 3]! - centre.x, pos[v * 3 + 1]! - centre.y, pos[v * 3 + 2]! - centre.z));
      cos = Math.min(cos, dirs[v * 3]! * dir.x + dirs[v * 3 + 1]! * dir.y + dirs[v * 3 + 2]! * dir.z);
    }
    const geo = new THREE.BufferGeometry();
    for (const k in attrs) geo.setAttribute(k, attrs[k]!);
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    // (computeBoundingSphere would look at every shared corner, not just this chunk's.)
    geo.boundingSphere = new THREE.Sphere(centre, radius + 0.05);
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    mesh.renderOrder = renderOrder;
    group.add(mesh);
    chunks.push({ mesh, dir, ang: Math.acos(Math.max(-1, Math.min(1, cos))), high });
  }
  return { group, chunks };
}

/**
 * Hide the chunks over the planet's horizon from the camera: a chunk can be seen if it is within the horizon's
 * angle, widened by its own size and by how high its tallest point stands.
 */
export function cullChunks(chunks: readonly Chunk[], cam: THREE.Vector3, R: number): void {
  const L = cam.length();
  const cx = cam.x / L, cy = cam.y / L, cz = cam.z / L;
  const reach = Math.acos(Math.min(1, R / L));
  for (const c of chunks) {
    const lim = reach + c.ang + (c.high > 0 ? Math.acos(R / (R + c.high)) : 0) + 0.03;
    c.mesh.visible = lim >= Math.PI || c.dir.x * cx + c.dir.y * cy + c.dir.z * cz >= Math.cos(lim);
  }
}
