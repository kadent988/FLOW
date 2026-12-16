/**
 * BREATHE's models. Plants come from species recipes (Species.ts) built by the plant generator (Flora.ts), each
 * species in a few seeded forms; lilies, coral and stones are made here. Shapes and the triangle collector are in
 * Shapes.ts.
 *
 * Every vertex carries `aTint`: 1 for living green parts, which take the instance's colour (dry to green as it
 * grows) and sway in the wind, 0 for wood, stone and petals.
 */
import * as THREE from 'three';
import { addCloudShade, GUST_GLSL, type CloudField } from './Clouds.js';
import { KINDS, type Kind } from './World.js';
import { SPECIES_OF, variantBase } from './Species.js';
import { flora } from './Flora.js';
import { blob, LOW, Mesher, prism, rng, shade, lin, type V } from './Shapes.js';

/** Variants of each kind: every form of every species (Species.ts); the few kinds without species keep fixed models. */
const FIXED: Partial<Record<Kind, number>> = { waterfall: 2, lily: 2, rock: 4, boulder: 3, crag: 3, coral: 4 };
export const VARIANTS: Readonly<Record<Kind, number>> = Object.fromEntries(KINDS.map((k) => [k, SPECIES_OF[k] ? variantBase(k).at(-1)! : FIXED[k] ?? 1])) as Record<Kind, number>;

export interface Model {
  kind: Kind;
  variant: number;
  near: THREE.BufferGeometry;
  /** A lighter mesh for distance (null: the kind is not drawn past `nearDist`). */
  far: THREE.BufferGeometry | null;
  /** The near mesh with simpler leaf clumps and petals, for the middle distance (null: no lighter than near). */
  mid: THREE.BufferGeometry | null;
  nearDist: number;
  farDist: number;
  shadow: boolean;
}

// --- Kinds ---------------------------------------------------------------------------------------------

const STONE = [0x8c8580, 0x9a948a, 0x7d7873, 0xa0907c].map(lin);

/** Coral on a warm sea's floor: branching fingers or a rounded brain, in reef colours. */
function coral(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(840 + v);
  const c = lin([0xe8798c, 0xf0a04a, 0xa66ac8, 0xf2d060][v % 4]!);
  if (v % 2 === 1) {
    blob(m, [0, 0.015, 0], 0.05, { squash: 0.55, detail: far ? 0 : 1, seed: v, colour: shade(c, 0.8), top: shade(c, 1.15), jag: 0.15, t: 0 });
    return m.geometry();
  }
  const n = far ? 4 : 7;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, lean = 0.25 + 0.4 * r(), hgt = 0.05 + 0.06 * r();
    const base: V = [Math.cos(a) * 0.01, -0.005, Math.sin(a) * 0.01];
    const top: V = [Math.cos(a) * lean * hgt * 1.6, hgt, Math.sin(a) * lean * hgt * 1.6];
    prism(m, base, top, 0.011, 0.006, 4, shade(c, 0.85 + 0.2 * r()), i, 0);
    blob(m, top, 0.01, { squash: 1, detail: 0, seed: i, colour: shade(c, 1.15), jag: 0.1, t: 0 });
  }
  return m.geometry();
}

/** Lily pads floating on wetland pools, notched discs; the second kind with a pink flower. */
function lily(v: number): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(495 + v);
  const c = lin(0x4f8a3a);
  for (let i = 0; i < 3; i++) {
    const a = r() * Math.PI * 2, d = i === 0 ? 0 : 0.04 + r() * 0.02;
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    const rad = 0.022 + r() * 0.012;
    const seg = 9;
    const notch = r() * Math.PI * 2;
    for (let k = 0; k < seg; k++) {
      const a0 = notch + 0.35 + (k / seg) * (Math.PI * 2 - 0.35), a1 = notch + 0.35 + ((k + 1) / seg) * (Math.PI * 2 - 0.35);
      m.tri([cx, 0, cz], [cx + Math.cos(a1) * rad, 0, cz + Math.sin(a1) * rad], [cx + Math.cos(a0) * rad, 0, cz + Math.sin(a0) * rad], shade(c, 1.15), c, c, 1);
    }
  }
  if (v === 1) blob(m, [0, 0.008, 0], 0.012, { squash: 0.7, detail: 0, seed: 7, colour: lin(0xf0a0c0), top: lin(0xfff0f4), jag: 0.3, t: 0 });
  return m.geometry();
}

/**
 * Rocks (polish plan B): each variant its own kind of stone, softly shaded with a few cut edges, faint layers, sunk
 * in with pebbles round the foot. The instance colour covers their tops (moss, snow, sand or ash, by biome).
 * Small: 0 a rounded stone, 1 an angular block, 2 a flat slab, 3 a little cluster.
 * Big: 0 a rounded boulder with a partner, 1 a tor (blocks stacked), 2 a standing stone.
 */
function rock(v: number, big: boolean, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(800 + v + (big ? 50 : 0));
  const stone = STONE[(v + (big ? 1 : 0)) % STONE.length]!;
  const piece = (c: V, s: number, o: { squash: number; sx?: number; sz?: number; jag?: number; detail?: number }, i: number): void =>
    blob(m, c, s, { squash: o.squash, sx: o.sx, sz: o.sz, detail: far ? 0 : o.detail ?? 1, seed: v * 19 + i + (big ? 99 : 0), colour: shade(stone, 0.92 + 0.16 * r()), top: shade(stone, 1.25), jag: o.jag ?? 0.16, t: 0, stone: true });
  const S = big ? 0.22 : 0.055;
  if (!big) {
    if (v === 0) piece([0, S * 0.1, 0], S, { squash: 0.6, sx: 1.25 }, 0);
    else if (v === 1) piece([0, S * 0.15, 0], S, { squash: 0.75, sx: 1.35, sz: 0.85, jag: 0.1, detail: 0 }, 0);
    else if (v === 2) piece([0, 0, 0], S * 1.1, { squash: 0.32, sx: 1.4, sz: 1.1, jag: 0.12 }, 0);
    else for (let i = 0; i < 3; i++) { const a = i * 2.1 + r(); piece([Math.cos(a) * S * 0.9 * Math.min(1, i), 0, Math.sin(a) * S * 0.9 * Math.min(1, i)], S * (i ? 0.55 : 0.8), { squash: 0.6 }, i); }
  } else {
    if (v === 0) {
      piece([0, -S * 0.15, 0], S, { squash: 0.7, sx: 1.15 }, 0);
      piece([S * 1.05, -S * 0.25, S * 0.3], S * 0.55, { squash: 0.65 }, 1);
    } else if (v === 1) {
      piece([0, -S * 0.2, 0], S, { squash: 0.55, sx: 1.3, sz: 1.05, jag: 0.1, detail: 0 }, 0);
      piece([S * 0.15, S * 0.32, -S * 0.1], S * 0.72, { squash: 0.5, sx: 1.2, jag: 0.1, detail: 0 }, 1);
      piece([-S * 0.05, S * 0.66, S * 0.05], S * 0.42, { squash: 0.55, jag: 0.1, detail: 0 }, 2);
    } else piece([0, S * 0.25, 0], S * 0.6, { squash: 1.9, sx: 0.9, sz: 0.75, jag: 0.12 }, 0);
  }
  // Pebbles round the foot, so it sits in the ground rather than on it.
  if (!far) {
    const n = big ? 7 : 3;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + r() * 0.8, d = S * (big ? 1.25 : 1.3) * (0.9 + 0.4 * r());
      blob(m, [Math.cos(a) * d, -S * 0.02, Math.sin(a) * d], S * (big ? 0.09 : 0.16) * (0.7 + 0.6 * r()), { squash: 0.6, detail: 0, seed: v * 7 + i + 300, colour: shade(stone, 0.85 + 0.2 * r()), jag: 0.2, t: 0, stone: true });
    }
  }
  return m.geometry();
}

/**
 * A crag (polish plan H): a rock outcrop of a few cut blocks standing out of steep ground, set deep (its foot well
 * below, so the downhill side never floats). 0 a buttress, 1 a broken ledge, 2 a cluster of columns.
 */
function crag(v: number, far: boolean): THREE.BufferGeometry {
  const m = new Mesher();
  const r = rng(900 + v);
  const stone = STONE[(v + 2) % STONE.length]!;
  const S = 0.3;
  const n = v === 2 ? 5 : 3 + (far ? 0 : 1);
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = i === 0 ? 0 : S * (0.5 + 0.6 * r());
    const tall = v === 2 ? 2.2 + r() * 1.0 : v === 0 ? 1.6 - i * 0.2 : 0.8;
    const s = S * (i ? 0.55 + 0.3 * r() : 1) * (v === 2 ? 0.5 : 0.8);
    blob(m, [Math.cos(a) * d * (v === 1 ? 1.6 : 1), -S * 0.6 + s * tall * 0.55, Math.sin(a) * d], s, { cut: true, squash: tall, sx: v === 1 ? 1.4 : 0.9, sz: 0.75, seed: v * 41 + i, colour: shade(stone, 0.88 + 0.2 * r()), top: shade(stone, 1.2), jag: 0.14, t: 0, stone: true, detail: far ? 0 : 1 });
  }
  return m.geometry();
}

/** A stable number from a species name (its models' seed). */
function hashName(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) % 1000003;
}

export function buildModels(): Model[] {
  const out: Model[] = [];
  const add = (kind: Kind, make: (v: number, far: boolean) => THREE.BufferGeometry, nearDist: number, farDist: number, shadow: boolean, hasFar = true): void => {
    for (let v = 0; v < VARIANTS[kind]; v++) {
      const near = make(v, false);
      LOW.on = true;
      let mid: THREE.BufferGeometry | null = make(v, false);
      LOW.on = false;
      // Only worth a bucket of its own if clearly lighter.
      if (mid.attributes.position!.count > near.attributes.position!.count * 0.8) mid = null;
      out.push({ kind, variant: v, near, mid, far: hasFar ? make(v, true) : null, nearDist, farDist, shadow });
    }
  };
  // Distances from the camera, which hovers about 10 units over the ground: [near detail, far copy, has a far copy, casts shadow].
  const DIST: Partial<Record<Kind, [number, number, boolean, boolean]>> = {
    pine: [13, 38, true, true], fir: [13, 38, true, true], oak: [13, 38, true, true], blossom: [13, 36, true, true], birch: [13, 36, true, true],
    palm: [13, 36, true, true], acacia: [13, 38, true, true], willow: [13, 38, true, true], baobab: [13, 38, true, true], jungle: [13, 38, true, true],
    cypress: [13, 36, true, true], bush: [13.5, 36, true, false], cactus: [13.5, 36, true, true], succulent: [13.5, 32, true, false], broadleaf: [13.5, 32, true, false],
    moss: [13, 13, false, false], grass: [8.5, 13, true, false], drygrass: [8.5, 13, true, false], reeds: [14, 14, false, false], flower: [8.5, 13, true, false],
    fern: [13.5, 13.5, false, false], lavender: [8.5, 13, true, false],
  };
  for (const kind of KINDS) {
    const list = SPECIES_OF[kind];
    const dist = DIST[kind];
    if (!list || !dist) continue;
    let v = 0;
    for (const sp of list)
      for (let f = 0; f < sp.forms; f++, v++) {
        const seed = hashName(sp.name) + f * 7919;
        const near = flora(sp.gen, seed, false);
        LOW.on = true;
        let mid: THREE.BufferGeometry | null = flora(sp.gen, seed, false);
        LOW.on = false;
        if (mid.attributes.position!.count > near.attributes.position!.count * 0.8) mid = null;
        out.push({ kind, variant: v, near, mid, far: dist[2] ? flora(sp.gen, seed, true) : null, nearDist: dist[0], farDist: dist[1], shadow: dist[3] });
      }
  }
  add('lily', (v) => lily(v), 13, 13, false, false);
  add('rock', (v, far) => rock(v, false, far), 12, 32, true);
  add('boulder', (v, far) => rock(v, true, far), 15, 40, true);
  add('crag', crag, 18, 44, true);
  add('coral', coral, 10, 10, false, false);
  return out;
}

/**
 * The one material every plant and rock uses: flat shading, vertex colours; only parts with aTint take the
 * instance's colour, and they sway gently (stronger higher up).
 */
export function lifeMaterial(time: { value: number }, shade?: CloudField, glow = 0): THREE.MeshStandardMaterial {
  // (Not flatShading: faces carry their own normals from Mesher, faceted except where leaves are rounded.)
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, metalness: 0 });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTint;\nattribute float aLeaf;\nattribute float aStone;\nvarying float vLeaf;\nuniform float uTime;\n' + GUST_GLSL)
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvLeaf = aLeaf;')
      // Stone (polish plan B3): its upward faces take the instance colour (moss, snow, sand, ash for its biome),
      // its body a little of it; it never sways.
      .replace('#include <color_vertex>', 'vColor = vec4(1.0);\nvColor.rgb *= color.rgb;\n#ifdef USE_INSTANCING_COLOR\nvColor.rgb *= mix(vec3(1.0), instanceColor.rgb, aTint);\nfloat cover = aStone * smoothstep(0.55, 0.9, normal.y + 0.25 * sin(position.x * 90.0 + position.z * 70.0));\nvColor.rgb = mix(vColor.rgb * mix(vec3(1.0), instanceColor.rgb, 0.12 * aStone), instanceColor.rgb, cover * 0.85);\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvec3 ip = instanceMatrix[3].xyz;\nfloat sway = max(0.0, position.y) * aTint * (1.0 - aStone);\ntransformed.x += sin(uTime * 1.7 + ip.x * 3.1 + ip.y * 1.3) * 0.045 * sway;\ntransformed.z += cos(uTime * 1.3 + ip.z * 2.7) * 0.035 * sway;\ntransformed.xz += gustPush(ip, mat3(instanceMatrix)) * 0.11 * sway;\n#endif');
    // Leaves (polish plan A2): light wraps a little past the shadow line, and they glow softly with the sun behind
    // them (light through the leaves). Added on top of the standard light.
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vLeaf;')
      .replace('#include <lights_fragment_end>', [
        '#include <lights_fragment_end>',
        '#if NUM_DIR_LIGHTS > 0',
        '{',
        '  vec3 Ld = directionalLights[0].direction;',
        '  float nl = dot(normal, Ld);',
        '  float wrap = max(0.0, nl * 0.5 + 0.5) - max(0.0, nl);',
        '  float back = pow(max(0.0, dot(normalize(vViewPosition), -Ld)), 3.0) * (0.4 + 0.6 * max(0.0, -nl));',
        '  reflectedLight.indirectDiffuse += vLeaf * diffuseColor.rgb * directionalLights[0].color * (wrap * 0.3 + back * 0.45);',
        // Rim light (polish plan D5): edges facing away from the view catch a little sky light, so plants stand off
        // the ground and the sky behind them.
        '  float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);',
        '  reflectedLight.indirectDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(0.85, 0.92, 1.0) * rim * 0.12 * (0.4 + 0.6 * vLeaf);',
        '}',
        '#endif',
      ].join('\n'));
    // A faint glow in the part's own colour (coral): added to the light it receives, so it shows even in shade.
    if (glow > 0) s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * ' + glow.toFixed(3) + ';');
    if (shade) addCloudShade(s, shade);
  };
  return mat;
}

