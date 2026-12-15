/**
 * FLOW's material library (owner 2026-12-11): photographed PBR texture sets (Poly Haven, CC0, in
 * assets/materials/<id>/) loaded once and shared, layered under the plant room's own procedural colour, shape and
 * light. A surface keeps its procedural look; the layer adds the set's grain (normal, roughness, occlusion and a
 * share of its colour detail) and can be blended out entirely. Everything is adjustable live through DIALS.
 *
 * A layer is up to two sets mixed by a mask (bark: young skin to mature bark by the wood's age; soil: damp to dry
 * by noise). Geometry carries the layer's coordinates in `aLayerUv` (world-scaled, seamless round a stem) and the
 * mix in `aLayerMask`; or, without them, the mesh's own `uv` times `uRepeat`.
 */
import * as THREE from 'three';

/** The downloaded sets (folder names are the Poly Haven ids). */
export const SETS = {
  barkMature: 'bark_willow',
  barkGrey: 'bark_brown_02',
  barkYoung: 'sakura_bark',
  barkBranch: 'bark_platanus',
  soilDamp: 'farm_soil',
  soilDry: 'brown_mud_dry',
  soilFine: 'dirt',
  terracotta: 'clay_plaster',
  ceramic: 'grey_plaster',
  concrete: 'brushed_concrete',
  stone: 'rock_surface',
  stoneOld: 'lichen_rock',
  concreteFine: 'smooth_concrete_floor',
  pebble: 'rock_boulder_dry',
  moss: 'Moss002',
} as const;
export type SetId = (typeof SETS)[keyof typeof SETS];

export interface PbrSet {
  diff: THREE.Texture;
  nor: THREE.Texture;
  rough: THREE.Texture;
  ao: THREE.Texture;
}

const loader = new THREE.TextureLoader();
const sets = new Map<string, PbrSet>();
const BASE = 'assets/materials/';

/** A texture set, loaded once (the textures fill in when their images arrive; until then they draw flat). */
export function pbrSet(id: SetId): PbrSet {
  const hit = sets.get(id);
  if (hit) return hit;
  const tex = (map: string, srgb: boolean): THREE.Texture => {
    const t = loader.load(`${BASE}${id}/${map}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  const s: PbrSet = { diff: tex('diff', true), nor: tex('nor', false), rough: tex('rough', false), ao: tex('ao', false) };
  sets.set(id, s);
  return s;
}

/** A set's height map, read back for building geometry (bark ridges, soil relief): 0..1, wrapping. */
export interface HeightField {
  readonly size: number;
  at(u: number, v: number): number;
}
const heights = new Map<string, HeightField | null>();
const waiting = new Set<() => void>();

/** The height field if it has loaded (null until then; `onHeightsLoaded` hears when one arrives). */
export function heightField(id: SetId): HeightField | null {
  if (heights.has(id)) return heights.get(id)!;
  heights.set(id, null);
  if (typeof Image === 'undefined') return null;
  const img = new Image();
  img.onload = () => {
    const size = 256;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d', { willReadFrequently: true })!;
    g.drawImage(img, 0, 0, size, size);
    const px = g.getImageData(0, 0, size, size).data;
    const h = new Float32Array(size * size);
    for (let i = 0; i < h.length; i++) h[i] = px[i * 4]! / 255;
    heights.set(id, { size, at: (u, v) => sampleWrapped(h, size, u, v) });
    for (const f of waiting) f();
  };
  img.src = `${BASE}${id}/disp.jpg`;
  return null;
}
export function onHeightsLoaded(f: () => void): () => void {
  waiting.add(f);
  return () => waiting.delete(f);
}

/** Bilinear, wrapping both ways (pure: tested). */
export function sampleWrapped(h: ArrayLike<number>, size: number, u: number, v: number): number {
  const x = (((u % 1) + 1) % 1) * size - 0.5;
  const y = (((v % 1) + 1) % 1) * size - 0.5;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const w = (n: number): number => ((n % size) + size) % size;
  const p = (i: number, j: number): number => h[w(j) * size + w(i)]!;
  return (p(x0, y0) * (1 - fx) + p(x0 + 1, y0) * fx) * (1 - fy) + (p(x0, y0 + 1) * (1 - fx) + p(x0 + 1, y0 + 1) * fx) * fy;
}

/** How many whole repeats of a texture `scale` units wide fit round a circumference (at least one): no seam. */
export function repeatsRound(circumference: number, tile: number): number {
  return Math.max(1, Math.round(circumference / tile));
}

// --- Dials ------------------------------------------------------------------------------------------------

/** One layer's live settings (uniforms: the lab's sliders set .value and every material using it follows). */
export interface LayerDials {
  /** 0 the procedural surface alone .. 1 the photographed layer in full. */
  blend: { value: number };
  /** World size of one texture tile (geometry and repeats are rebuilt when it changes). */
  tile: { value: number };
  normal: { value: number };
  roughness: { value: number };
  /** How much of the set's own colour shows (0: only its light and dark; 1: its colours). */
  colour: { value: number };
  /** Broad procedural colour variation over the surface. */
  variation: { value: number };
  /** Fine procedural noise over the texture (breaks its repeat). */
  noise: { value: number };
  /** Relief from the height map pushed into geometry (world units at full height). */
  displace: { value: number };
}
const dials = (o: { blend: number; tile: number; normal: number; roughness: number; colour: number; variation: number; noise: number; displace: number }): LayerDials => ({
  blend: { value: o.blend },
  tile: { value: o.tile },
  normal: { value: o.normal },
  roughness: { value: o.roughness },
  colour: { value: o.colour },
  variation: { value: o.variation },
  noise: { value: o.noise },
  displace: { value: o.displace },
});

/** Defaults; soil, soil stones, moss and particles as the owner set them in the lab's Materials section (2026-12-14). */
export const DIALS = {
  bark: dials({ blend: 1, tile: 0.09, normal: 1.8, roughness: 1, colour: 0.5, variation: 0.35, noise: 0.25, displace: 0.005 }),
  soil: dials({ blend: 1, tile: 0.14, normal: 1.32, roughness: 1.63, colour: 0.5, variation: 0.4, noise: 0.3, displace: 0.0041 }),
  // Each pot material its own character (owner 2026-12-11: not one generic noise on all of them).
  terracotta: dials({ blend: 0.8, tile: 0.1, normal: 1.4, roughness: 1, colour: 0.3, variation: 0.25, noise: 0.15, displace: 0 }),
  concrete: dials({ blend: 0.85, tile: 0.14, normal: 1.1, roughness: 1.05, colour: 0, variation: 0.15, noise: 0.25, displace: 0 }),
  stone: dials({ blend: 0.9, tile: 0.22, normal: 1.6, roughness: 1.1, colour: 0.15, variation: 0.3, noise: 0.1, displace: 0 }),
  ceramic: dials({ blend: 0.5, tile: 0.16, normal: 0.35, roughness: 0.75, colour: 0, variation: 0.1, noise: 0.05, displace: 0 }),
  glaze: dials({ blend: 0.3, tile: 0.2, normal: 0.2, roughness: 0.25, colour: 0, variation: 0.12, noise: 0.03, displace: 0 }),
  pebbles: dials({ blend: 1, tile: 0.108, normal: 1.43, roughness: 1.3, colour: 0.25, variation: 0.3, noise: 0.2, displace: 0 }),
  moss: dials({ blend: 1, tile: 0.11, normal: 2, roughness: 1, colour: 0.6, variation: 0.45, noise: 0.3, displace: 0 }),
};
export type LayerName = keyof typeof DIALS;

/** Soil particles (instanced crumbs, perlite, bark, fibres): a share of the default count. */
export const PARTICLES = { density: 0.9 };

// --- The layer in the shader ------------------------------------------------------------------------------

export interface LayerOpts {
  /** The set used where the mask is 1, and where it is 0 (the same set when there is no second one). */
  a: SetId;
  b?: SetId;
  dials: LayerDials;
  /** 'attr': aLayerUv / aLayerMask on the geometry. 'uv': the mesh's own uv times uRepeat; mask from noise. */
  coords: 'attr' | 'uv' | 'pos';
  /** For 'uv' coords: whole repeats (u round, v along); set per mesh by the caller. */
  repeat?: { value: THREE.Vector2 };
  /** Shifts the texture per mesh (each pot, each soil), so the same photograph never lines up twice. */
  offset?: { value: THREE.Vector2 };
  /** GLSL for the surface's colour without its own painted texture: at full blend the photograph's detail replaces
   * the painted map's (bark); without it the detail goes over the painted colour (pots, whose patterns stay). */
  plain?: string;
}

const NOISE_GLSL = /* glsl */ `
float lyrHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float lyrNoise(vec3 x) {
  vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(lyrHash(i), lyrHash(i + vec3(1,0,0)), f.x), mix(lyrHash(i + vec3(0,1,0)), lyrHash(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(lyrHash(i + vec3(0,0,1)), lyrHash(i + vec3(1,0,1)), f.x), mix(lyrHash(i + vec3(0,1,1)), lyrHash(i + vec3(1,1,1)), f.x), f.y), f.z);
}
vec3 lyrPerturb(vec3 n, vec3 p, vec2 uv, vec3 mapN) {
  vec3 dp1 = dFdx(p); vec3 dp2 = dFdy(p); vec2 duv1 = dFdx(uv); vec2 duv2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, n); vec3 dp1perp = cross(n, dp1);
  vec3 T = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 B = dp2perp * duv1.y + dp1perp * duv2.y;
  float inv = inversesqrt(max(1e-12, max(dot(T, T), dot(B, B))));
  return normalize(mat3(T * inv, B * inv, n) * mapN);
}
`;

/** 'pos' coords: from the mesh's own shape (a stone, a moss cushion: about unit size, scaled per instance), a
 * planar wrap tilted so no side streaks, shifted per instance so each piece shows its own patch. */
const POS_UV = `
  vec3 lp = position;
  #ifdef USE_INSTANCING
    vec3 sc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
    lp *= sc;
    vLyrUv = (lp.xz + lp.y * vec2(0.6, -0.45)) / lyrTile + instanceMatrix[3].xz * 31.7 + lyrOffset;
  #else
    vLyrUv = (lp.xz + lp.y * vec2(0.6, -0.45)) / lyrTile + lyrOffset;
  #endif
  vLyrMask = 0.0;`;

let layerCount = 0;

/**
 * Add the photographed layer to a material, keeping whatever its own onBeforeCompile already does (the plant
 * room's wind, shade and light patches): colour detail after the material's colour, roughness after its
 * roughness, the normal after its own normal or bump.
 */
export function addLayer(material: THREE.MeshStandardMaterial, o: LayerOpts): void {
  const A = pbrSet(o.a);
  const B = pbrSet(o.b ?? o.a);
  const d = o.dials;
  const id = ++layerCount;
  const prev = material.onBeforeCompile.bind(material);
  const prevKey = material.customProgramCacheKey.bind(material);
  material.onBeforeCompile = (shader, renderer) => {
    prev(shader, renderer);
    Object.assign(shader.uniforms, {
      lyrAD: { value: A.diff }, lyrAN: { value: A.nor }, lyrAR: { value: A.rough }, lyrAO: { value: A.ao },
      lyrBD: { value: B.diff }, lyrBN: { value: B.nor }, lyrBR: { value: B.rough }, lyrBO: { value: B.ao },
      lyrBlend: d.blend, lyrNormal: d.normal, lyrRough: d.roughness, lyrColour: d.colour, lyrVar: d.variation, lyrNoiseK: d.noise,
      lyrRepeat: o.repeat ?? { value: new THREE.Vector2(1, 1) },
      lyrOffset: o.offset ?? { value: new THREE.Vector2(0, 0) },
      lyrTile: d.tile,
    });
    const attr = o.coords === 'attr';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>
        ${attr ? 'attribute vec2 aLayerUv;\nattribute float aLayerMask;' : 'uniform vec2 lyrRepeat;\nuniform vec2 lyrOffset;\nuniform float lyrTile;'}
        varying vec2 vLyrUv; varying float vLyrMask; varying vec3 vLyrPos;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vLyrPos = position;
        ${attr ? 'vLyrUv = aLayerUv; vLyrMask = aLayerMask;' : o.coords === 'uv' ? 'vLyrUv = uv * lyrRepeat + lyrOffset; vLyrMask = 0.0;' : POS_UV}`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D lyrAD, lyrAN, lyrAR, lyrAO, lyrBD, lyrBN, lyrBR, lyrBO;
        uniform float lyrBlend, lyrNormal, lyrRough, lyrColour, lyrVar, lyrNoiseK;
        varying vec2 vLyrUv; varying float vLyrMask; varying vec3 vLyrPos;
        ${NOISE_GLSL}
        float lyrMix() {
          ${attr ? 'return clamp(vLyrMask, 0.0, 1.0);' : 'return smoothstep(0.35, 0.65, lyrNoise(vLyrPos * 14.0) * 0.7 + lyrNoise(vLyrPos * 41.0) * 0.3);'}
        }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float m = lyrMix();
          vec3 tex = mix(texture2D(lyrBD, vLyrUv).rgb, texture2D(lyrAD, vLyrUv).rgb, m);
          float occl = mix(texture2D(lyrBO, vLyrUv).r, texture2D(lyrAO, vLyrUv).r, m);
          // Relative to the set's own average (its smallest mip), so every set keeps the surface's brightness.
          vec3 mean = max(vec3(0.02), mix(textureLod(lyrBD, vec2(0.5), 12.0).rgb, textureLod(lyrAD, vec2(0.5), 12.0).rgb, m));
          const vec3 W = vec3(0.2126, 0.7152, 0.0722);
          vec3 detail = mix(vec3(dot(tex, W) / dot(mean, W)), tex / mean, lyrColour);
          detail *= mix(1.0, occl, 0.7);
          float broad = lyrNoise(vLyrPos * 9.0) - 0.5;
          float fine = lyrNoise(vLyrPos * 160.0) - 0.5;
          detail *= 1.0 + broad * lyrVar * 0.6 + fine * lyrNoiseK * 0.35;
          vec3 under = ${o.plain ?? 'diffuseColor.rgb'};
          diffuseColor.rgb = mix(diffuseColor.rgb, under * clamp(detail, 0.0, 3.0), lyrBlend);
        }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
        {
          float r = mix(texture2D(lyrBR, vLyrUv).g, texture2D(lyrAR, vLyrUv).g, lyrMix());
          roughnessFactor = mix(roughnessFactor, clamp(r * lyrRough, 0.04, 1.0), lyrBlend);
        }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          float m = lyrMix();
          vec3 mapN = mix(texture2D(lyrBN, vLyrUv).xyz, texture2D(lyrAN, vLyrUv).xyz, m) * 2.0 - 1.0;
          mapN.xy *= lyrNormal * lyrBlend;
          normal = lyrPerturb(normal, -vViewPosition, vLyrUv, normalize(mapN));
        }`);
  };
  material.customProgramCacheKey = () => `${prevKey()}|layer${id}-${o.coords}`;
  material.needsUpdate = true;
}
