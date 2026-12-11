/**
 * The look of the three.js plant demo (owner 2026-12-09, three passes: the first visual update after two
 * references; then "hollow", stylised lighting like Viridi, prettier colours, texture; then, with pictures of a
 * fiddle-leaf fig and a dieffenbachia in pots: different kinds of plant, much better lighting, more detailed
 * leaves, a simpler background). Every look here is a proposal.
 *
 * Leaves: each kind of plant has its own blade (outline, stalk, wavy margin) and its own painted surface
 * (veins at three scales, quilting, variegation) with a relief map. Lighting: a studio, a soft window light
 * with soft shadows on the floor, a painted environment for reflections (glossy leaves and glazes catch it),
 * a cool fill and a rim. A tree's crown is lit as one soft mass; big leaves are lit leaf by leaf.
 */
import * as THREE from 'three';
import type { Backdrop } from './PlantChoices.js';
import type { Plant } from './TreeBranches.js';
import type { Blade } from './Species.js';
import { SUCCULENT_FX } from './SucculentLook3D.js';
import { addLayer, DIALS, heightField, PARTICLES, SETS } from './MaterialLibrary.js';

type RGB = readonly [number, number, number];

// --- Shared shader parts ------------------------------------------------------------------------------

/**
 * Uniforms shared by every plant material: time, wind, rim colour (linear), how much leaves are lit as one
 * crown (0 each leaf its own .. 1 one mass), and how much a blade curls down to its tip.
 */
export const WIND = {
  uTime: { value: 0 },
  uWind: { value: 1 },
  uRim: { value: new THREE.Color().setRGB(0.66, 0.84, 0.92, THREE.SRGBColorSpace) },
  uCrown: { value: 0.72 },
  uCurl: { value: 0.18 },
};

const WIND_GLSL = /* glsl */ `
uniform float uTime;
uniform float uWind;
uniform float uCrown;
uniform float uCurl;
// A slow sway that grows with height (squared, so the base is still), plus a quicker shiver higher up.
vec3 windAt(vec3 p) {
  float h = max(0.0, p.y);
  float k = h * h * 0.022 * uWind;
  float gust = 0.65 + 0.35 * sin(uTime * 0.23 + 1.7);
  return vec3(
    (sin(uTime * 0.9 + p.x * 1.7 + p.z * 0.6) * 0.6 + sin(uTime * 2.3 + p.y * 3.1) * 0.12) * gust,
    0.0,
    (cos(uTime * 0.71 + p.z * 1.5 + p.x * 0.4) * 0.5 + cos(uTime * 2.7 + p.y * 2.3) * 0.1) * gust
  ) * k;
}
`;

const PROJECT_WITH_WIND = (originFromInstance: boolean): string => /* glsl */ `
vec4 mvPosition = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  mvPosition = instanceMatrix * mvPosition;
#endif
${originFromInstance ? '#ifdef USE_INSTANCING\n  vec3 swayAt = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;\n#else\n  vec3 swayAt = mvPosition.xyz;\n#endif' : 'vec3 swayAt = mvPosition.xyz;'}
mvPosition.xyz += windAt(swayAt);
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;
`;

/**
 * Leaves: aLeaf = (unfold 0..1, phase, -, -); aCrown = (the crown's outward direction here, depth inside the
 * crown 0 surface .. 1 centre). A closed leaf has its halves folded together along the midrib (a bud);
 * opening lays them out to a soft V and lets the tip curl down. They flutter.
 */
const LEAF_NORMAL = /* glsl */ `
vec3 objectNormal = vec3(normal);
{
  // The blade's own normal (crease, arch), turned with its half as the leaf folds, tipped by the curl.
  float sideN = position.x >= 0.0 ? 1.0 : -1.0;
  float aN = mix(1.4, 0.18, aLeaf.x);
  float th = -sideN * aN;
  vec3 n0 = normal;
  objectNormal = normalize(vec3(n0.x * cos(th) + n0.z * sin(th), n0.y - position.y * uCurl * aLeaf.x * 0.8, -n0.x * sin(th) + n0.z * cos(th)));
}
#ifdef USE_TANGENT
  vec3 objectTangent = vec3(tangent.xyz);
#endif
`;
const LEAF_VERTEX = /* glsl */ `
vec3 transformed = vec3(position);
{
  float unfold = aLeaf.x;
  float side = position.x >= 0.0 ? 1.0 : -1.0;
  // Each leaf's own bend, from its random phase: no two lie the same (owner 2026-12-11).
  float h1 = fract(aLeaf.y * 0.371);
  float h2 = fract(aLeaf.y * 1.313) - 0.5;
  float a = mix(1.4, 0.1 + 0.22 * h1, unfold);
  // Each leaf its own: one half fuller than the other (aLeaf.z), wider or narrower (aLeaf.w, 0 as drawn).
  float w = abs(position.x) * (1.0 + aLeaf.w) * (1.0 + side * aLeaf.z * 0.16);
  // Each leaf's own outline from the same blade: widest nearer the stalk or nearer the tip, a blunter or
  // sharper tip (owner 2026-12-11: no two leaves the same shape).
  float h3 = fract(aLeaf.y * 0.913) - 0.5;
  w *= 1.0 + h3 * (position.y - 0.45) * 0.7;
  w *= mix(1.0, 1.0 + h3 * 0.6, smoothstep(0.7, 1.0, position.y));
  transformed.x = side * w * cos(a);
  transformed.z = position.z + w * sin(a);
  transformed.z -= position.y * position.y * uCurl * unfold * (0.45 + 1.1 * h1);
  // The margin is never quite straight: a faint ripple along each edge, its own per leaf.
  transformed.z += sin(position.y * 23.0 + aLeaf.y * 3.0) * 0.012 * abs(position.x) * unfold;
  vLeafAlong = position.y;
  vLeafOwn = fract(aLeaf.y * 2.718);
  vBack = aBack;
  // A slight twist along the blade, one way or the other.
  transformed.z += h2 * 0.5 * transformed.x * position.y * unfold;
  // The tip sweeps a little towards the fuller side.
  transformed.x += aLeaf.z * 0.05 * position.y * position.y * unfold;
  // Flutter: a twist about the stem, more towards the tip.
  float fl = sin(uTime * 3.3 + aLeaf.y) * 0.1 + sin(uTime * 5.1 + aLeaf.y * 1.7) * 0.04;
  transformed.z += fl * position.y * 0.45 * uWind;
}
`;
/** Bend the leaf's own normal out towards the crown's surface (a tree's massed look; little for big leaves). */
const LEAF_CROWN_NORMAL = /* glsl */ `
#include <defaultnormal_vertex>
{
  vec3 crownN = normalize(normalMatrix * aCrown.xyz);
  if (uCrown > 0.5 && dot(transformedNormal, crownN) < 0.0) transformedNormal = -transformedNormal;
  transformedNormal = normalize(mix(transformedNormal, crownN, uCrown));
  vAO = aCrown.w;
}
`;

function patch(material: THREE.Material, kind: 'wood' | 'leaf'): void {
  const standard = material instanceof THREE.MeshStandardMaterial;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, WIND, { uKeyDir: SUCCULENT_FX.uKeyDir, uKeyCol: SUCCULENT_FX.uKeyCol });
    const attrs = kind === 'leaf' ? 'attribute vec4 aLeaf;\nattribute vec4 aCrown;\nattribute float aBack;\nvarying float vLeafAlong;\nvarying float vLeafOwn;\nvarying float vBack;' : 'attribute float aAO;';
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${WIND_GLSL}\n${attrs}\nvarying float vAO;`)
      .replace('#include <project_vertex>', PROJECT_WITH_WIND(kind === 'leaf'));
    if (kind === 'leaf') {
      shader.vertexShader = shader.vertexShader
        .replace('#include <begin_vertex>', LEAF_VERTEX)
        .replace('#include <beginnormal_vertex>', LEAF_NORMAL)
        .replace('#include <defaultnormal_vertex>', LEAF_CROWN_NORMAL);
    } else {
      shader.vertexShader = shader.vertexShader.replace('#include <defaultnormal_vertex>', '#include <defaultnormal_vertex>\nvAO = aAO;');
    }
    if (!standard) return;
    let f = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vAO;\nuniform vec3 uRim;\nuniform float uCrown;\nuniform vec3 uKeyDir;\nuniform vec3 uKeyCol;${kind === 'leaf' ? '\nvarying float vLeafAlong;\nvarying float vLeafOwn;\nvarying float vBack;\n#define LEAF_TOP (gl_FrontFacing == (vBack < 0.25))' : ''}`);
    if (kind === 'leaf') {
      f = f
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
          // Deep inside the plant: darker and a little cooler. The underside of a big leaf is paler and duller.
          diffuseColor.rgb *= mix(vec3(1.0), vec3(0.32, 0.42, 0.4), vAO);
          // Deeper green at the stalk, a little fresher towards the tip.
          diffuseColor.rgb *= mix(vec3(0.86, 0.9, 0.86), vec3(1.05, 1.05, 0.98), smoothstep(0.0, 1.0, vLeafAlong));
          if (!LEAF_TOP && uCrown < 0.5) diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.0, 1.1, 0.9) + 0.02, 0.4);
          // The margin: the leaf's cut edge, paler.
          if (vBack > 0.25 && vBack < 0.75) diffuseColor.rgb = diffuseColor.rgb * 0.85 + vec3(0.06, 0.07, 0.03);`,
        )
        // Each leaf a little more or less matte (age, dust, wax).
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor * (0.82 + 0.36 * vLeafOwn), 0.05, 1.0);')
        // A tree crown: both faces lit as the crown is lit. A big leaf: each face its own way.
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nif (uCrown > 0.5) normal = normalize(vNormal);')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            // Light through the leaf: a little always (thin tissue), and a warm green glow where the window is
            // behind the blade (the face we see turned from the light), strongest looking towards it.
            totalEmissiveRadiance += diffuseColor.rgb * (LEAF_TOP ? 0.05 : 0.12) * (1.0 - vAO * 0.7);
            vec3 kL = normalize(uKeyDir);
            vec3 kV = normalize(vViewPosition);
            float behind = clamp(-dot(normalize(vNormal) * (gl_FrontFacing ? 1.0 : -1.0), kL), 0.0, 1.0);
            float towards = pow(clamp(dot(-kV, kL), 0.0, 1.0), 3.0);
            totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 1.12, 0.62) * uKeyCol * (behind * 0.22 + towards * 0.35) * (1.0 - vAO * 0.8);
            float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
            totalEmissiveRadiance += mix(uRim, diffuseColor.rgb * 1.6, 0.55) * pow(1.0 - facing, 3.0) * 0.16 * (1.0 - vAO);
          }`,
        );
    } else {
      f = f
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= mix(vec3(1.0), vec3(0.48, 0.56, 0.6), vAO * 0.6);')
        .replace(
          '#include <emissivemap_fragment>',
          `#include <emissivemap_fragment>
          {
            float facing = clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0);
            totalEmissiveRadiance += uRim * pow(1.0 - facing, 3.0) * 0.1 * (1.0 - vAO);
          }`,
        );
    }
    shader.fragmentShader = f;
  };
  material.customProgramCacheKey = () => `flow-plant-${kind}-${standard ? 's' : 'd'}`;
}

/** A standard material that sways (and one for its shadow, so shadows sway and unfold too). */
export function swaying(kind: 'wood' | 'leaf', params: THREE.MeshStandardMaterialParameters): { material: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial } {
  const material = new THREE.MeshStandardMaterial(params);
  patch(material, kind);
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: params.side });
  patch(depth, kind);
  return { material, depth };
}

// --- Noise and textures ----------------------------------------------------------------------------------

export function hash(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function vnoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
/** Smooth 3D value noise (for noise that wraps round a pot without streaking). */
export function vnoise3(x: number, y: number, z: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const h = (i: number, j: number, k: number): number => {
    const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const l = (a: number, b: number, t: number): number => a + (b - a) * t;
  return l(
    l(l(h(xi, yi, zi), h(xi + 1, yi, zi), u), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), u), v),
    l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), u), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), u), v),
    w,
  );
}
/** Noise that wraps round (x in 0..1 around), so textures on lathes and tubes have no seam (and no diagonal streaks). */
export function wrapNoise(x01: number, y: number, freq: number): number {
  const a = x01 * Math.PI * 2;
  // Height runs at a fifth of the rate round: callers pass height as 0..1 over a surface about a sixth as tall
  // as it is round, so features come out round rather than squashed into dashes.
  return vnoise3(Math.cos(a) * freq + 50, Math.sin(a) * freq, y * freq * 0.2);
}
/** Two octaves of wrapping noise. */
export function wrapFbm(x01: number, y: number, freq: number): number {
  return wrapNoise(x01, y, freq) * 0.65 + wrapNoise(x01, y + 3.1, freq * 2.3) * 0.35;
}
export const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const mulc = (a: RGB, k: number): RGB => [a[0] * k, a[1] * k, a[2] * k];
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** One pass paints a colour texture and a height (relief) texture together. */
export function paintedTextures(w: number, h: number, paint: (x01: number, y01: number) => { c: RGB; z: number }): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const mk = (): [HTMLCanvasElement, CanvasRenderingContext2D, ImageData] => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d')!;
    return [c, g, g.createImageData(w, h)];
  };
  const [cc, cg, ci] = mk();
  const [bc, bg, bi] = mk();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Canvas row 0 is the texture's top (v = 1).
      const { c, z } = paint(x / w, 1 - (y + 0.5) / h);
      const i = (y * w + x) * 4;
      ci.data[i] = Math.max(0, Math.min(255, c[0]));
      ci.data[i + 1] = Math.max(0, Math.min(255, c[1]));
      ci.data[i + 2] = Math.max(0, Math.min(255, c[2]));
      ci.data[i + 3] = 255;
      const zz = Math.max(0, Math.min(255, z * 255));
      bi.data[i] = bi.data[i + 1] = bi.data[i + 2] = zz;
      bi.data[i + 3] = 255;
    }
  }
  cg.putImageData(ci, 0, 0);
  bg.putImageData(bi, 0, 0);
  const tex = (c: HTMLCanvasElement, srgb: boolean): THREE.CanvasTexture => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.anisotropy = 8;
    return t;
  };
  return { map: tex(cc, true), bump: tex(bc, false) };
}

// --- Stems ----------------------------------------------------------------------------------------------

export type StemKind = 'bark' | 'smooth' | 'cane';

const stemCache = new Map<StemKind, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }>();

/**
 * Stem surfaces (pale; the plant's stem colour tints them). Bark: warped furrows, fibre, the odd crack and
 * soft lichen. Smooth: young woody skin with lenticels and leaf scars. Cane: green skin, fine stripes, rings.
 */
export function stemTextures(kind: StemKind): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const hit = stemCache.get(kind);
  if (hit) return hit;
  let out: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  if (kind === 'bark') {
    out = paintedTextures(256, 512, (x, y) => {
      // Furrows of uneven width that wander, merge and split (owner 2026-12-11: no regular stripes).
      const warp = wrapFbm(x, y * 2, 3) * 0.22 + (wrapNoise(x, y * 6, 8) - 0.5) * 0.05;
      const wide = 1 - Math.abs(Math.sin((x + warp) * Math.PI * 5));
      const narrow = 1 - Math.abs(Math.sin((x + warp * 1.4) * Math.PI * 9 + 1.3));
      const ridge = wide + (narrow - wide) * Math.min(1, Math.max(0, (wrapNoise(x + 0.5, y * 3, 5) - 0.35) * 2.5));
      const fibre = wrapNoise(x, y * 24, 30);
      const crack = Math.abs(((y * 9 + wrapNoise(x, y, 6) * 2) % 1) - 0.5) < 0.04 && ridge > 0.55 ? -0.4 : 0;
      const z = Math.max(0, Math.min(1, Math.pow(ridge, 0.6) * 0.7 + fibre * 0.3 + crack));
      const tone = wrapFbm(x, y * 1.5, 2.5);
      let c: RGB = mix([118, 112, 104], [214, 204, 186], z * 0.75 + tone * 0.25);
      c = mix(c, [176, 150, 120], Math.max(0, wrapNoise(x, y * 2, 4) - 0.55) * 1.2);
      const lichen = wrapFbm(x + 0.3, y * 3, 5);
      if (lichen > 0.7) c = mix(c, [196, 212, 180], Math.min(1, (lichen - 0.7) * 5) * 0.6 * z);
      return { c, z };
    });
  } else if (kind === 'smooth') {
    out = paintedTextures(256, 512, (x, y) => {
      const tone = wrapFbm(x, y * 2, 3);
      const streak = wrapNoise(x * 1, y * 0.5, 40) * 0.5 + 0.5;
      // Lenticels: small pale horizontal dashes.
      const lx = Math.floor(x * 24);
      const ly = Math.floor(y * 60);
      const cellX = x * 24 - lx;
      const cellY = y * 60 - ly;
      const lent = hash(lx, ly) > 0.8 && Math.abs(cellY - 0.5) < 0.12 && Math.abs(cellX - 0.5) < 0.3;
      // Leaf scars: a faint ring now and then.
      const scar = Math.abs(((y * 7 + wrapNoise(x, 0, 2) * 0.3) % 1) - 0.5) < 0.012;
      let c: RGB = mix([150, 140, 126], [206, 196, 178], tone * 0.7 + streak * 0.3);
      if (lent) c = [226, 218, 200];
      if (scar) c = mulc(c, 0.8);
      return { c, z: 0.5 + (lent ? 0.25 : 0) - (scar ? 0.3 : 0) + (streak - 0.5) * 0.2 };
    });
  } else {
    out = paintedTextures(256, 512, (x, y) => {
      const stripe = Math.sin(x * Math.PI * 2 * 22 + wrapNoise(x, y * 3, 6) * 3) * 0.5 + 0.5;
      const ring = Math.abs(((y * 6) % 1) - 0.5) < 0.02;
      const tone = wrapFbm(x, y * 2, 3);
      let c: RGB = mix([196, 220, 160], [236, 244, 214], stripe * 0.35 + tone * 0.4);
      // Cream flecks, like the reference's pale canes.
      if (wrapNoise(x, y * 8, 16) > 0.74) c = mix(c, [248, 246, 226], 0.6);
      if (ring) c = mulc(c, 0.78);
      return { c, z: 0.5 + stripe * 0.15 - (ring ? 0.35 : 0) };
    });
  }
  stemCache.set(kind, out);
  return out;
}

// --- Leaves ---------------------------------------------------------------------------------------------

export type LeafKind = Blade;

interface BladeDef {
  /** Share of the length that is stalk. */
  stalk: number;
  /** Half width at a share of the blade (0 base .. 1 tip), as a share of the length. */
  width: (b: number) => number;
  /** Margin wave (height as a share of the length) and how many waves. */
  wave: number;
  waves: number;
  rows: number;
  cols: number;
  /** Depth of the crease along the midrib, the soft arch across the blade, and the tip's droop (shares of the length). */
  crease?: number;
  arch?: number;
  drip?: number;
}

/** A drawn-out tip: the width pulled in over the last part of the blade. */
const acuminate = (b: number, from: number): number => 1 - 0.45 * smooth(from, 1, b) * smooth(from, 1, b);

const BLADES: Record<LeafKind, BladeDef> = {
  lance: { stalk: 0.07, width: (b) => 0.24 * Math.pow(Math.sin(Math.PI * Math.pow(b, 0.7)), 0.8) * acuminate(b, 0.7), wave: 0.006, waves: 3, rows: 12, cols: 6, crease: 0.022, arch: 0.025, drip: 0.05 },
  // Willow: long and narrow, a hair of a stalk, tapering to a fine point.
  willow: { stalk: 0.03, width: (b) => 0.1 * Math.pow(Math.sin(Math.PI * Math.pow(b, 0.6)), 0.85) * acuminate(b, 0.55), wave: 0, waves: 0, rows: 14, cols: 4, crease: 0.02, arch: 0.012, drip: 0.08 },
  // Elliptic: broadest in the middle, a short drawn tip, a clear stalk.
  elliptic: { stalk: 0.11, width: (b) => 0.27 * Math.pow(Math.sin(Math.PI * Math.pow(b, 0.82)), 0.72) * acuminate(b, 0.75), wave: 0.008, waves: 4, rows: 12, cols: 6, crease: 0.024, arch: 0.03, drip: 0.04 },
  // Round: small, thick-looking, broadest beyond the middle (like a jade or a box), barely a stalk.
  round: { stalk: 0.05, width: (b) => 0.36 * Math.pow(Math.sin(Math.PI * Math.pow(b, 0.58)), 0.5), wave: 0, waves: 0, rows: 10, cols: 6, crease: 0.012, arch: 0.06, drip: 0.01 },
  // A fiddle: narrow at the base, a slight waist, broad and round at the top.
  fiddle: { stalk: 0.08, width: (b) => 0.46 * Math.pow(Math.sin(Math.PI * Math.pow(b, 0.55)), 0.6) * (1 - 0.12 * Math.exp(-(((b - 0.42) / 0.12) ** 2))), wave: 0.035, waves: 5, rows: 18, cols: 8 },
  oval: { stalk: 0.09, width: (b) => 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(b, 0.85)), 0.7), wave: 0.008, waves: 3, rows: 16, cols: 8 },
  variegated: { stalk: 0.3, width: (b) => 0.28 * Math.pow(Math.sin(Math.PI * Math.pow(b, 0.8)), 0.85), wave: 0.018, waves: 4, rows: 18, cols: 8 },
};

/** The leaf blade: one unit long along +y from its stalk, face +z. */
export function leafGeometry(kind: LeafKind): THREE.BufferGeometry {
  const def = BLADES[kind];
  const { rows, cols } = def;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const under: number[] = [];
  const crease = def.crease ?? 0;
  const arch = def.arch ?? 0;
  const drip = def.drip ?? 0;
  for (let j = 0; j <= rows; j++) {
    // More rows near the base, where the stalk meets the blade.
    const v = Math.pow(j / rows, 1.1);
    const blade = Math.max(0, (v - def.stalk) / (1 - def.stalk));
    // The stalk runs into the blade along a short smooth neck (no step where the two meet).
    const neck = smooth(def.stalk * 0.6, def.stalk + 0.06, v);
    const w = 0.009 + (def.width(blade) + 0.004) * neck;
    for (let i = 0; i <= cols; i++) {
      const u = i / cols;
      const xn = u * 2 - 1;
      // Across: a crease along the midrib (the halves rise from it), the blade arching down to its margins,
      // and a gentle wave along the margin. Along: the outer part dips towards the tip.
      const a = Math.abs(xn);
      const z = neck * (crease * Math.pow(a, 0.75) * (1 - blade * 0.6) - arch * a * a + def.wave * Math.sin(blade * Math.PI * 2 * def.waves) * a * a) - drip * blade * blade * blade;
      pos.push(xn * w, v, z);
      uv.push(u, v);
      // The blade's thickness under this point: thin at the margin, the midrib standing out beneath, the
      // stalk round (owner 2026-12-11: leaves with real thickness, not paper).
      under.push(LEAF_BODY * (1 - a * a * 0.7) * (1 - blade * 0.5) + LEAF_RIB * Math.exp(-((a / 0.12) ** 2)) * (1 - blade * 0.75) + (1 - neck) * 0.008);
    }
  }
  // Upper face, then the lower face (the same grid pushed down by the thickness), then the margin joining
  // them: three parts with their own vertices, so each keeps its own crisp normals.
  const n = pos.length / 3;
  const top = (j: number, i: number): number => j * (cols + 1) + i;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const a = top(j, i);
      const b = a + cols + 1;
      // Wound so the upper face (+z) is the front; the lower face the other way.
      idx.push(a, a + 1, b, a + 1, b + 1, b);
      idx.push(n + a, n + b, n + a + 1, n + a + 1, n + b, n + b + 1);
    }
  }
  for (let k = 0; k < n; k++) {
    pos.push(pos[k * 3]!, pos[k * 3 + 1]!, pos[k * 3 + 2]! - under[k]!);
    uv.push(uv[k * 2]!, uv[k * 2 + 1]!);
  }
  const side: number[] = [...new Array<number>(n).fill(0), ...new Array<number>(n).fill(1)];
  // The margin: down each edge and round the tip, a strip from the upper face's edge to the lower's.
  const ring: number[] = [];
  for (let j = 0; j <= rows; j++) ring.push(top(j, 0));
  for (let i = 1; i <= cols; i++) ring.push(top(rows, i));
  for (let j = rows - 1; j >= 0; j--) ring.push(top(j, cols));
  const e0 = pos.length / 3;
  for (const k of ring) {
    pos.push(pos[k * 3]!, pos[k * 3 + 1]!, pos[k * 3 + 2]!, pos[(n + k) * 3]!, pos[(n + k) * 3 + 1]!, pos[(n + k) * 3 + 2]!);
    uv.push(uv[k * 2]!, uv[k * 2 + 1]!, uv[k * 2]!, uv[k * 2 + 1]!);
    side.push(0.5, 0.5);
  }
  for (let q = 0; q < ring.length - 1; q++) {
    const a = e0 + q * 2;
    idx.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aBack', new THREE.Float32BufferAttribute(side, 1));
  g.setIndex(idx);
  // The blade's own normals (its crease and arch catch the light); the shader folds them as it opens.
  g.computeVertexNormals();
  return g;
}

/** A leaf's thickness and how far its midrib stands out beneath, as shares of its length. */
const LEAF_BODY = 0.006;
const LEAF_RIB = 0.014;

const leafCache = new Map<LeafKind, { map: THREE.CanvasTexture; bump: THREE.CanvasTexture }>();

/**
 * A leaf's surface, painted across the blade (x 0..1 edge to edge, y 0 stalk .. 1 tip): midrib, side veins that
 * curve up to the margin, a faint net of small veins, quilting between the veins, a margin line. The tree's
 * leaf is pale (its colour comes from the palette); the others are painted in their own colours.
 */
export function leafTextures(kind: LeafKind): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const hit = leafCache.get(kind);
  if (hit) return hit;
  const stalk = BLADES[kind].stalk;
  const veins = (x: number, y: number, count: number, slope: number, width: number): { vein: number; between: number } => {
    const across = Math.abs(x - 0.5) * 2;
    const ph = y * count - Math.pow(across, 0.8) * slope;
    const f = ph - Math.floor(ph);
    const d = Math.min(f, 1 - f);
    const w = width * (1.2 - across * 0.8);
    return { vein: across > 0.03 ? 1 - smooth(0, w, d) : 0, between: Math.sin(Math.PI * f) };
  };
  const net = (x: number, y: number, f: number): number => 1 - smooth(0, 0.05, Math.abs(vnoise(x * f, y * f * 2) - 0.5));
  let out: { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
  if (kind === 'lance' || kind === 'willow' || kind === 'elliptic' || kind === 'round') {
    // Pale (the palette tints it): a soft gradient from a lighter, warmer base to the tip, darker to the
    // margins; a pale midrib; side veins (few on the narrow willow, a faint net on the round leaf).
    const count = kind === 'willow' ? 14 : kind === 'round' ? 5 : 8;
    out = paintedTextures(256, 512, (x, y) => {
      const across = Math.abs(x - 0.5) * 2;
      const rib = 1 - smooth(0, kind === 'willow' ? 0.08 : 0.045, across);
      const { vein, between } = veins(x, y, count, kind === 'willow' ? 2.4 : 1.4, 0.06);
      const n = net(x, y, 40) * (kind === 'round' ? 0.6 : 0.3);
      const shade = 0.84 + (1 - y) * 0.08 + (1 - across) * 0.08 + between * 0.03;
      // Soft blotches and a fine cell grain: a living surface, not a flat print.
      const blotch = vnoise(x * 5 + 3, y * 9) * 0.6 + vnoise(x * 13, y * 22 + 5) * 0.4;
      const cells = vnoise(x * 160, y * 320);
      const v = (200 * shade + rib * 34 + vein * 22 + n * 10 + (blotch - 0.5) * 26 + (cells - 0.5) * 10) * (across > 0.9 ? 0.86 : 1);
      const warm = (1 - y) * 0.06 + (blotch - 0.5) * 0.05;
      return { c: [v * (0.98 + warm), v, v * (0.9 - warm + vein * 0.05)], z: 0.5 + rib * 0.32 - vein * 0.12 + between * 0.12 + (cells - 0.5) * 0.04 };
    });
  } else if (kind === 'fiddle') {
    out = paintedTextures(512, 1024, (x, y) => {
      const across = Math.abs(x - 0.5) * 2;
      const b = Math.max(0, (y - stalk) / (1 - stalk));
      const rib = (1 - smooth(0, 0.035 * (1.4 - b), across)) * (y > stalk * 0.5 ? 1 : 0);
      const { vein, between } = veins(x, b, 7, 2.1, 0.035);
      const n = net(x, y, 90);
      // Deep glossy green, quilted between the veins (each panel bulges and catches light in its middle).
      let c: RGB = mix([26, 82, 26], [80, 146, 44], between * 0.55 + (1 - across) * 0.25 + vnoise(x * 6, y * 9) * 0.2);
      c = mix(c, [146, 190, 84], vein * 0.6);
      c = mix(c, [190, 176, 100], rib * 0.9);
      c = mix(c, [46, 96, 40], n * 0.15);
      if (across > 0.93) c = mix(c, [120, 160, 84], 0.5);
      if (y < stalk) c = [96, 112, 60];
      return { c, z: 0.45 + between * 0.35 - vein * 0.3 - rib * 0.2 };
    });
  } else if (kind === 'oval') {
    out = paintedTextures(512, 1024, (x, y) => {
      const across = Math.abs(x - 0.5) * 2;
      const b = Math.max(0, (y - stalk) / (1 - stalk));
      const rib = (1 - smooth(0, 0.03 * (1.4 - b), across)) * (y > stalk * 0.5 ? 1 : 0);
      // Many fine, nearly straight side veins.
      const { vein } = veins(x, b, 22, 0.5, 0.05);
      let c: RGB = mix([18, 46, 26], [44, 88, 50], (1 - across) * 0.4 + vnoise(x * 5, y * 8) * 0.3);
      c = mix(c, [70, 112, 66], vein * 0.35);
      c = mix(c, [214, 192, 160], rib * 0.85);
      if (across > 0.95) c = mix(c, [90, 120, 70], 0.4);
      if (y < stalk) c = [120, 96, 70];
      return { c, z: 0.5 + rib * 0.35 + vein * 0.08 };
    });
  } else {
    out = paintedTextures(512, 1024, (x, y) => {
      const across = Math.abs(x - 0.5) * 2;
      const b = Math.max(0, (y - stalk) / (1 - stalk));
      const rib = 1 - smooth(0, 0.03 * (1.3 - b), across);
      const { vein } = veins(x, b, 12, 1.2, 0.04);
      // A cream heart spreading out from the midrib with a feathered, blotchy edge; green flecks inside it.
      const reach = 0.62 * Math.sin(Math.PI * Math.min(1, b * 1.1)) + (vnoise(x * 14, y * 26) - 0.5) * 0.35 + (vnoise(x * 40, y * 80) - 0.5) * 0.15;
      const cream = 1 - smooth(reach - 0.08, reach + 0.08, across);
      const fleck = vnoise(x * 60, y * 110) > 0.7 ? 1 : 0;
      const green: RGB = mix([28, 86, 34], [62, 132, 50], vnoise(x * 8, y * 12) * 0.6 + vein * 0.4);
      const pale: RGB = mix([214, 226, 168], [244, 244, 214], (1 - across) * 0.7 + vein * 0.3);
      let c = mix(green, pale, cream * (1 - fleck * 0.7));
      c = mix(c, [232, 236, 196], rib * 0.7);
      if (y < stalk) c = mix([132, 172, 96], [214, 226, 176], wrapNoise(x, y, 12));
      return { c, z: 0.5 + rib * 0.25 - vein * 0.15 };
    });
  }
  leafCache.set(kind, out);
  return out;
}

// --- Plants: how each kind looks ------------------------------------------------------------------------

export interface Palette3 {
  name: string;
  /** Leaf colours from shade to light (sRGB 0..255; above 255 brightens a painted leaf). */
  leaves: readonly RGB[];
  /** Young, unfolding leaves and buds. */
  young: RGB;
  bud: RGB;
  bark: RGB;
  /** Old leaves turn towards this before they fall. */
  old: RGB;
  catkin: RGB;
}

/** The tree's leaf colours (the other plants paint their own). */
export const PALETTES3: readonly Palette3[] = [
  { name: 'Willow', leaves: [[84, 132, 112], [148, 190, 156], [214, 234, 204]], young: [226, 240, 196], bud: [190, 116, 64], bark: [150, 136, 112], old: [226, 204, 124], catkin: [244, 236, 204] },
  { name: 'Spring', leaves: [[56, 132, 70], [116, 186, 76], [204, 232, 116]], young: [222, 240, 150], bud: [170, 120, 70], bark: [132, 104, 80], old: [226, 196, 92], catkin: [240, 228, 160] },
  { name: 'Summer', leaves: [[28, 98, 70], [58, 146, 82], [136, 196, 96]], young: [176, 218, 116], bud: [136, 100, 64], bark: [118, 94, 76], old: [204, 180, 86], catkin: [228, 218, 170] },
  { name: 'Jade', leaves: [[34, 112, 108], [74, 164, 140], [164, 222, 186]], young: [196, 236, 200], bud: [160, 110, 80], bark: [124, 112, 100], old: [210, 200, 130], catkin: [226, 238, 220] },
  { name: 'Autumn', leaves: [[178, 58, 34], [236, 126, 46], [252, 200, 88]], young: [248, 220, 120], bud: [130, 74, 42], bark: [116, 88, 70], old: [132, 74, 42], catkin: [222, 180, 116] },
  { name: 'Blossom', leaves: [[214, 112, 150], [246, 172, 198], [255, 232, 240]], young: [255, 242, 246], bud: [180, 74, 96], bark: [104, 80, 80], old: [214, 160, 160], catkin: [255, 244, 248] },
];

export interface PlantLook {
  name: string;
  leaf: LeafKind;
  stem: StemKind;
  /** Lit as one crown (tree) or leaf by leaf. */
  crown: number;
  /** How deep inside counts as shade. */
  shade: number;
  curl: number;
  roughness: number;
  leafBump: number;
  stemBump: number;
  /** Leaf length per unit of leaf size. */
  leafLength: number;
  /** Own colours (instance tints over the painted leaf); the tree uses the chosen palette. */
  palette?: Palette3;
}

export const PLANT_LOOKS: Record<Plant, PlantLook> = {
  // The succulent's own leaves are drawn by SucculentLook3D; this only sets its stem.
  succulent: { name: 'Succulent', leaf: 'oval', stem: 'smooth', crown: 0.1, shade: 0.5, curl: 0.1, roughness: 0.5, leafBump: 1, stemBump: 1.2, leafLength: 1.8,
    palette: { name: 'Succulent', leaves: [[200, 206, 196], [226, 230, 222], [248, 252, 238]], young: [300, 310, 230], bud: [160, 190, 120], bark: [150, 160, 120], old: [320, 280, 140], catkin: [255, 255, 255] } },
  fern: { name: 'Fern', leaf: 'oval', stem: 'smooth', crown: 0.1, shade: 0.5, curl: 0.1, roughness: 0.5, leafBump: 1, stemBump: 1, leafLength: 1.8 },
  flower: { name: 'Flowering', leaf: 'oval', stem: 'smooth', crown: 0.1, shade: 0.5, curl: 0.1, roughness: 0.5, leafBump: 1, stemBump: 1, leafLength: 1.8 },
  // Lit leaf by leaf with only a little of the crown's mass (fully massed, the crown read as one green ball).
  tree: { name: 'Tree', leaf: 'lance', stem: 'bark', crown: 0.38, shade: 0.75, curl: 0.18, roughness: 0.62, leafBump: 1.3, stemBump: 4, leafLength: 1.9 },
  fiddle: {
    name: 'Fiddle fig', leaf: 'fiddle', stem: 'smooth', crown: 0.12, shade: 0.55, curl: 0.12, roughness: 0.48, leafBump: 1.6, stemBump: 1.5, leafLength: 1.75,
    palette: { name: 'Fiddle', leaves: [[168, 178, 166], [205, 212, 200], [238, 246, 222]], young: [330, 340, 210], bud: [150, 120, 80], bark: [150, 120, 96], old: [320, 270, 120], catkin: [255, 255, 255] },
  },
  rubber: {
    name: 'Rubber plant', leaf: 'oval', stem: 'smooth', crown: 0.12, shade: 0.55, curl: 0.08, roughness: 0.4, leafBump: 1.5, stemBump: 1.5, leafLength: 1.8,
    palette: { name: 'Rubber', leaves: [[190, 190, 196], [222, 222, 228], [246, 244, 244]], young: [380, 250, 230], bud: [190, 90, 80], bark: [128, 112, 92], old: [320, 270, 120], catkin: [255, 255, 255] },
  },
  umbrella: {
    name: 'Umbrella plant', leaf: 'oval', stem: 'smooth', crown: 0.15, shade: 0.6, curl: 0.1, roughness: 0.38, leafBump: 1.3, stemBump: 1.4, leafLength: 1.9,
    palette: { name: 'Umbrella', leaves: [[120, 168, 110], [168, 206, 140], [220, 240, 180]], young: [250, 270, 170], bud: [140, 150, 90], bark: [140, 124, 96], old: [300, 260, 120], catkin: [255, 255, 255] },
  },
  corn: {
    name: 'Corn plant', leaf: 'lance', stem: 'bark', crown: 0.12, shade: 0.55, curl: 0.22, roughness: 0.45, leafBump: 1.1, stemBump: 2.5, leafLength: 3.2,
    palette: { name: 'Corn', leaves: [[70, 120, 70], [150, 196, 110], [236, 236, 150]], young: [230, 250, 160], bud: [140, 140, 80], bark: [150, 130, 100], old: [240, 210, 110], catkin: [255, 255, 255] },
  },
  cane: {
    name: 'Dumb cane', leaf: 'variegated', stem: 'cane', crown: 0.1, shade: 0.5, curl: 0.16, roughness: 0.45, leafBump: 1.2, stemBump: 1.2, leafLength: 2.1,
    palette: { name: 'Cane', leaves: [[200, 206, 196], [226, 230, 222], [248, 252, 238]], young: [300, 310, 230], bud: [160, 190, 120], bark: [150, 186, 110], old: [320, 280, 140], catkin: [255, 255, 255] },
  },
};

// --- Soil -------------------------------------------------------------------------------------------------

/**
 * The soil (owner 2026-12-09: not flat; small irregular stones and subtle moss): a sculpted surface with soft
 * mounds and crumbs, rising a little against the pot wall and round the plant's base; darker and damper in the
 * hollows, drier and paler on the crests; half-buried stones of a few lumpy shapes; low cushions of moss.
 */
type Painted = { map: THREE.CanvasTexture; bump: THREE.CanvasTexture };
/** The soil's and moss's textures, painted once. */
const SOIL_TEX: { soil?: Painted; moss?: Painted } = {};
/** The soil's material, made once (its photographed layer is one shader program for every pot). */
let soilMaterial: THREE.MeshStandardMaterial | undefined;
/** Stones and moss: one material each for every pot (their photographed layers compile once). */
let stoneMaterial: THREE.MeshStandardMaterial | undefined;
let mossMaterial: THREE.MeshStandardMaterial | undefined;

/**
 * A pebble (owner 2026-12-11: pieces of rock, not coloured blobs): a lumpy ball with a few broken faces cut
 * flat and a flatter underside, the way a stone settles in soil.
 */
function rockShape(seed: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 3);
  const pos = g.getAttribute('position') as THREE.BufferAttribute;
  const facets = 3 + Math.floor(hash(seed, 1) * 4);
  const planes: { n: THREE.Vector3; d: number }[] = [{ n: new THREE.Vector3(0, -1, 0), d: 0.35 + hash(seed, 2) * 0.2 }];
  for (let f = 0; f < facets; f++) {
    const a = hash(seed, 10 + f) * Math.PI * 2;
    const y = hash(seed, 20 + f) * 1.6 - 0.6;
    planes.push({ n: new THREE.Vector3(Math.cos(a), y, Math.sin(a)).normalize(), d: 0.55 + hash(seed, 30 + f) * 0.3 });
  }
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    for (const pl of planes) {
      const over = v.dot(pl.n) - pl.d;
      if (over > 0) v.addScaledVector(pl.n, -over);
    }
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  return lumpy(g, 0.1, seed);
}
const soilRepeat = { value: new THREE.Vector2(1, 1) };
const soilOffset = { value: new THREE.Vector2(0, 0) };

/** `wall`: the pot's inner wall radius at an angle and a height above the soil line, so the edge meets it all round. */
export function soilGroup(radius: number, seed: number, wall?: (angle: number, y: number) => number): THREE.Group {
  const group = new THREE.Group();
  let st = (seed * 7919 + 13) >>> 0;
  const rnd = (): number => {
    st = (st + 0x6d2b79f5) >>> 0;
    let t = st;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const ox = seed * 3.7;
  const tile = DIALS.soil.tile.value;
  const field = heightField(SETS.soilDamp);
  // Height of the soil at (x, z) (world units, above the soil line).
  const heightAt = (x: number, z: number): number => {
    const e = Math.min(1, Math.hypot(x, z) / radius);
    const mounds = (vnoise(x * 9 + ox, z * 9) - 0.5) * 0.02 + (vnoise(x * 24 + 3, z * 24 + ox) - 0.5) * 0.009;
    const crumbs = (vnoise(x * 70, z * 70 + ox) - 0.5) * 0.004 + (vnoise(x * 190 + ox, z * 190) - 0.5) * 0.0018;
    const wall = Math.pow(e, 6) * 0.012;
    const base = Math.exp(-((e / 0.18) ** 2)) * 0.006;
    // The photographed soil's own lumps, pushed into the surface (not at the wall, where it meets the pot).
    const relief = field ? (field.at(x / tile, 1 - z / tile) - 0.5) * DIALS.soil.displace.value * DIALS.soil.blend.value : 0;
    return 0.004 + (mounds + crumbs + relief) * (1 - Math.pow(e, 8)) + wall + base;
  };
  // A polar grid, finer near the middle where the plant is looked at most.
  const RINGS = 48;
  const SEG = 128;
  const pos: number[] = [];
  const colour: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const c = new THREE.Color();
  pos.push(0, heightAt(0, 0), 0);
  uv.push(0.5, 0.5);
  colour.push(1, 1, 1);
  // Where the soil meets the wall, round the pot (owner 2026-12-11: no gaps, nothing through the wall). The edge
  // rises against the wall, so the wall is measured at that height; a hair inside it.
  const edgeY = heightAt(radius, 0);
  const edge = Array.from({ length: SEG }, (_, k) => (wall ? Math.min(radius * 1.08, wall((k / SEG) * Math.PI * 2, edgeY)) - 0.0004 : radius));
  for (let i = 1; i <= RINGS; i++) {
    for (let k = 0; k < SEG; k++) {
      const rr = Math.pow(i / RINGS, 1.15) * edge[k]!;
      const a = (k / SEG) * Math.PI * 2;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      const y = heightAt(x, z);
      pos.push(x, y, z);
      uv.push(x * 2.2 + 0.5, z * 2.2 + 0.5);
      // Hollows hold the damp: darker; crests drier and paler; the edge against the wall darker still (a multiplier on the soil texture).
      const crest = Math.max(0, Math.min(1, (y - 0.002) / 0.012));
      const e = Math.pow(i / RINGS, 1.15);
      // Round the plant's foot the soil is darker and damp (where it is watered), so the plant sits in it.
      const lit = (0.55 + crest * 0.5 + vnoise(x * 14 + ox, z * 14) * 0.12) * (1 - Math.pow(e, 10) * 0.3) * (1 - Math.exp(-((e / 0.16) ** 2)) * 0.28);
      colour.push(lit * 1.02, lit, lit * (0.96 + crest * 0.05));
    }
  }
  for (let k = 0; k < SEG; k++) idx.push(0, 1 + ((k + 1) % SEG), 1 + k);
  for (let i = 1; i < RINGS; i++) {
    for (let k = 0; k < SEG; k++) {
      const a0 = 1 + (i - 1) * SEG + k;
      const a1 = 1 + (i - 1) * SEG + ((k + 1) % SEG);
      const b0 = a0 + SEG;
      const b1 = a1 + SEG;
      idx.push(a0, a1, b0, a1, b1, b0);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colour, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // Fine crumbs, grit and bits of bark in the texture (soft dots, so nothing is blocky up close).
  const soilTex = SOIL_TEX.soil ??= paintedTextures(1024, 1024, (x, y) => {
    const n = wrapFbm(x, y * 5, 24) * 0.6 + wrapNoise(x, y * 5, 90) * 0.4;
    const grit = softDot(x, y, 140, 0.35, 1);
    const bark = softDot(x, y, 46, 0.12, 2) * (vnoise(x * 60, y * 60) > 0.5 ? 1 : 0.4);
    const clod = softDot(x, y, 70, 0.55, 3);
    const gap = softDot(x, y, 110, 0.4, 4);
    let col = mix([60, 48, 40], [112, 92, 74], n);
    col = mix(col, [150, 132, 112], grit * 0.55);
    col = mix(col, [118, 84, 56], bark * 0.6);
    col = mix(col, mulc(col, 1.25), clod * 0.5);
    col = mix(col, mulc(col, 0.55), gap * 0.6);
    return { c: col, z: 0.3 + n * 0.3 + grit * 0.2 + bark * 0.15 + clod * 0.25 - gap * 0.2 };
  });
  soilTex.map.repeat.set(1, 1);
  if (!soilMaterial) {
    soilMaterial = new THREE.MeshStandardMaterial({ map: soilTex.map, bumpMap: soilTex.bump, bumpScale: 3, roughness: 0.97, vertexColors: true, shadowSide: THREE.DoubleSide });
    // Dry, crumbly soil and damp, darker soil in patches; the painted grit stays under it.
    addLayer(soilMaterial, { a: SETS.soilDry, b: SETS.soilDamp, dials: DIALS.soil, coords: 'uv', repeat: soilRepeat, offset: soilOffset });
  }
  soilMaterial.bumpScale = 3 * (1 - DIALS.soil.blend.value * 0.7);
  // uv runs 2.2 per world unit across the soil.
  soilRepeat.value.setScalar(1 / (2.2 * tile));
  soilOffset.value.set((seed * 0.618) % 1, (seed * 0.377) % 1);
  const soil = new THREE.Mesh(g, soilMaterial);
  soil.castShadow = true;
  soil.receiveShadow = true;
  group.add(soil);

  // Stones: a few lumpy shapes, flattened, half-buried, in clusters and singles, kept clear of the plant.
  const stoneShapes = [0, 1, 2, 3, 4].map((k) => rockShape(11 + k * 7 + seed));
  if (!stoneMaterial) {
    stoneMaterial = new THREE.MeshStandardMaterial({ roughness: 0.8 });
    addLayer(stoneMaterial, { a: SETS.pebble, b: SETS.stone, dials: DIALS.pebbles, coords: 'pos', plain: 'diffuse * vColor.rgb' });
  }
  const stoneMat = stoneMaterial;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const tints: RGB[] = [[150, 142, 130], [172, 164, 150], [112, 108, 102], [160, 150, 136], [140, 122, 104]];
  for (const [k, shape] of stoneShapes.entries()) {
    const count = 6;
    const stones = new THREE.InstancedMesh(shape, stoneMat, count);
    stones.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
    for (let i = 0; i < count; i++) {
      // Clusters: every third stone gathers near the one before.
      const a = rnd() * Math.PI * 2;
      const rr = (0.34 + Math.sqrt(rnd()) * 0.58) * radius;
      const big = rnd() < 0.15;
      const s = (big ? 0.012 + rnd() * 0.008 : 0.0035 + rnd() * 0.006) * (k === 2 ? 0.8 : 1);
      // A stone stays wholly inside the wall.
      const rc = Math.min(rr, radius * 0.96 - s * 1.4);
      const x = Math.cos(a) * rc;
      const z = Math.sin(a) * rc;
      q.setFromEuler(new THREE.Euler(rnd() * 0.6, rnd() * 6.3, rnd() * 0.6));
      // Settled: a third to a half of each stone below the surface.
      m.compose(new THREE.Vector3(x, heightAt(x, z) - s * (0.1 + rnd() * 0.15), z), q, new THREE.Vector3(s * (1 + rnd() * 0.4), s * (0.5 + rnd() * 0.3), s));
      stones.setMatrixAt(i, m);
      const t = tints[Math.floor(rnd() * tints.length)]!;
      const v = 0.9 + rnd() * 0.2;
      stones.instanceColor.setXYZ(i, ...(new THREE.Color().setRGB((t[0] / 255) * v, (t[1] / 255) * v, (t[2] / 255) * v, THREE.SRGBColorSpace).toArray() as [number, number, number]));
    }
    stones.castShadow = stones.receiveShadow = true;
    group.add(stones);
  }

  // Moss: a few soft cushions, mostly against the pot wall and beside stones.
  const cushion = lumpy(new THREE.SphereGeometry(1, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), 0.32, 5 + seed);
  const mossTex = SOIL_TEX.moss ??= paintedTextures(256, 256, (x, y) => {
    const n = wrapNoise(x, y * 5, 64) * 0.5 + wrapNoise(x + 0.3, y * 5, 160) * 0.5;
    return { c: mix([52, 70, 36], [112, 128, 66], n), z: n };
  });
  mossTex.map.repeat.set(3, 3);
  mossTex.bump.repeat.set(3, 3);
  if (!mossMaterial) {
    // Its own green under the photograph (the layer adds the photo's detail relative to its average).
    mossMaterial = new THREE.MeshStandardMaterial({ color: new THREE.Color().setRGB(0.3, 0.42, 0.16, THREE.SRGBColorSpace), map: mossTex.map, bumpMap: mossTex.bump, bumpScale: 1, roughness: 1 });
    addLayer(mossMaterial, { a: SETS.moss, dials: DIALS.moss, coords: 'pos', plain: 'diffuse * vColor.rgb' });
  }
  const mossMat = mossMaterial;
  const clumps = 3 + Math.floor(rnd() * 3);
  const per = 22;
  const moss = new THREE.InstancedMesh(cushion, mossMat, clumps * per);
  moss.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(clumps * per * 3), 3);
  for (let cI = 0; cI < clumps; cI++) {
    const ca = rnd() * Math.PI * 2;
    const cr = (0.6 + rnd() * 0.3) * radius;
    for (let j = 0; j < per; j++) {
      const a = ca + (rnd() - 0.5) * 0.3;
      const rr = Math.min(radius * 0.95, cr + (rnd() - 0.5) * radius * 0.14);
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      // Raised cushions, highest in the middle of a patch, low and thin at its edges.
      const mid = 1 - Math.min(1, Math.abs(a - ca) / 0.15);
      const s = 0.003 + rnd() * 0.006 * (0.5 + mid);
      q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.3, rnd() * 6.3, (rnd() - 0.5) * 0.3));
      m.compose(new THREE.Vector3(x, heightAt(x, z) - s * 0.15, z), q, new THREE.Vector3(s * (1 + rnd() * 0.5), s * (0.45 + rnd() * 0.45) * (0.5 + mid * 0.8), s));
      moss.setMatrixAt(cI * per + j, m);
      const v = 0.75 + rnd() * 0.35;
      moss.instanceColor.setXYZ(cI * per + j, v, v * (0.95 + rnd() * 0.1), v * 0.85);
    }
  }
  moss.castShadow = moss.receiveShadow = true;
  group.add(moss);
  // Crumbs of soil and a little white perlite: small lumps that give the surface its grain up close.
  const crumbShape = lumpy(new THREE.IcosahedronGeometry(1, 1), 0.45, 23 + seed);
  const crumbMat = new THREE.MeshStandardMaterial({ roughness: 0.95 });
  const CRUMBS = Math.round(1100 * PARTICLES.density);
  const crumbs = new THREE.InstancedMesh(crumbShape, crumbMat, CRUMBS);
  crumbs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(CRUMBS * 3), 3);
  const cc = new THREE.Color();
  for (let i = 0; i < CRUMBS; i++) {
    // Perlite only now and then, and greyed (bright white specks drew the eye from the plant).
    const perlite = i % 17 === 0;
    // Now and then a flake of bark from the potting mix: flat, longer, reddish brown.
    const chip = !perlite && i % 13 === 0;
    // In drifts, not evenly: a spot is kept where a slow noise is high enough (a few tries, then anywhere).
    let a = 0;
    let rr = 0;
    for (let tries = 0; tries < 4; tries++) {
      a = rnd() * Math.PI * 2;
      rr = Math.sqrt(rnd()) * radius * 0.96;
      if (vnoise(Math.cos(a) * rr * 14 + ox, Math.sin(a) * rr * 14) > rnd() * 0.85) break;
    }
    const x = Math.cos(a) * rr;
    const z = Math.sin(a) * rr;
    const s = perlite ? 0.0012 + rnd() * 0.0014 : 0.0012 + rnd() * rnd() * 0.0045;
    q.setFromEuler(new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3));
    if (chip) q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.4, rnd() * 6.3, (rnd() - 0.5) * 0.4));
    const sc = chip ? new THREE.Vector3(s * 2.6, s * 0.3, s * 1.3) : new THREE.Vector3(s, s * (0.6 + rnd() * 0.4), s * (0.8 + rnd() * 0.4));
    m.compose(new THREE.Vector3(x, heightAt(x, z) - (chip ? 0 : s * 0.3), z), q, sc);
    crumbs.setMatrixAt(i, m);
    if (chip) cc.setRGB(0.3 + rnd() * 0.08, 0.17 + rnd() * 0.05, 0.1 + rnd() * 0.03, THREE.SRGBColorSpace);
    else if (perlite) cc.setRGB(0.66 + rnd() * 0.08, 0.64 + rnd() * 0.08, 0.6 + rnd() * 0.08, THREE.SRGBColorSpace);
    else {
      const v = 0.22 + rnd() * 0.22;
      cc.setRGB(v * 1.08, v * 0.88, v * 0.72, THREE.SRGBColorSpace);
    }
    crumbs.instanceColor.setXYZ(i, cc.r, cc.g, cc.b);
  }
  crumbs.castShadow = crumbs.receiveShadow = true;
  group.add(crumbs);

  // Fine grains: many tiny specks, darker and lighter, the soil's texture at arm's length.
  const GRAINS = Math.round(1600 * PARTICLES.density);
  if (GRAINS > 0) {
    const grains = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), crumbMat, GRAINS);
    grains.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(GRAINS * 3), 3);
    for (let i = 0; i < GRAINS; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = Math.sqrt(rnd()) * radius * 0.97;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      const sz = 0.0005 + rnd() * 0.0008;
      q.setFromEuler(new THREE.Euler(rnd() * 6.3, rnd() * 6.3, rnd() * 6.3));
      m.compose(new THREE.Vector3(x, heightAt(x, z) - sz * 0.2, z), q, new THREE.Vector3(sz, sz * 0.7, sz));
      grains.setMatrixAt(i, m);
      const v = rnd() < 0.08 ? 0.5 + rnd() * 0.2 : 0.12 + rnd() * 0.2;
      cc.setRGB(v * 1.05, v * 0.9, v * 0.78, THREE.SRGBColorSpace);
      grains.instanceColor.setXYZ(i, cc.r, cc.g, cc.b);
    }
    grains.receiveShadow = true;
    group.add(grains);
  }

  // Coir fibres: thin strands lying on the surface, partly buried.
  const FIBRES = Math.round(90 * PARTICLES.density);
  if (FIBRES > 0) {
    const strand = new THREE.CylinderGeometry(1, 1, 1, 3, 4, true);
    strand.rotateZ(Math.PI / 2);
    const fibres = new THREE.InstancedMesh(strand, crumbMat, FIBRES);
    fibres.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(FIBRES * 3), 3);
    for (let i = 0; i < FIBRES; i++) {
      const a = rnd() * Math.PI * 2;
      const rr = Math.sqrt(rnd()) * radius * 0.9;
      const x = Math.cos(a) * rr;
      const z = Math.sin(a) * rr;
      const len = 0.006 + rnd() * 0.014;
      q.setFromEuler(new THREE.Euler(0, rnd() * 6.3, (rnd() - 0.5) * 0.3));
      m.compose(new THREE.Vector3(x, heightAt(x, z) - 0.0002, z), q, new THREE.Vector3(len, 0.00025, 0.00025));
      fibres.setMatrixAt(i, m);
      const v = 0.75 + rnd() * 0.5;
      cc.setRGB(0.42 * v, 0.27 * v, 0.14 * v, THREE.SRGBColorSpace);
      fibres.instanceColor.setXYZ(i, cc.r, cc.g, cc.b);
    }
    fibres.castShadow = false;
    fibres.receiveShadow = true;
    group.add(fibres);
  }
  // The surface's height, for keeping the plant out of it (Ground.ts).
  group.userData.heightAt = heightAt;
  return group;
}

/** A soft round dot in each of a grid of cells (wrapping across), present in `chance` of them: 0..1. */
export function softDot(x: number, y: number, cells: number, chance: number, salt: number): number {
  const gx = x * cells;
  const gy = y * cells;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const h = hash(((ix % cells) + cells) % cells + salt * 1013, iy + salt * 377);
  if (h > chance) return 0;
  const cx = 0.3 + hash(ix + 7, iy * 3 + salt) * 0.4;
  const cy = 0.3 + hash(ix * 5 + salt, iy + 11) * 0.4;
  const rad = 0.12 + hash(ix + salt, iy + 3) * 0.16;
  const d = Math.hypot(gx - ix - cx, gy - iy - cy) / rad;
  return Math.max(0, Math.min(1, (1 - d) * 2.5));
}

/** A geometry with its surface pushed in and out by smooth noise (stones, moss): irregular, not faceted. */
function lumpy(g: THREE.BufferGeometry, amount: number, seed: number): THREE.BufferGeometry {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = vnoise(v.x * 1.7 + seed, v.y * 1.7 + v.z * 1.3) * 0.7 + vnoise(v.x * 4.1 + v.z * 2 + seed, v.y * 4.1) * 0.3;
    v.multiplyScalar(1 + (n - 0.5) * amount * 2);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.deleteAttribute('normal');
  const merged = BufferGeometryUtilsMergeVertices(g);
  merged.computeVertexNormals();
  return merged;
}

/** Weld duplicate vertices (by position) so the noise and the normals stay smooth across seams. */
function BufferGeometryUtilsMergeVertices(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const p = src.getAttribute('position') as THREE.BufferAttribute;
  const map = new Map<string, number>();
  const pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`;
    let k = map.get(key);
    if (k === undefined) {
      k = pos.length / 3;
      map.set(key, k);
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
    }
    idx.push(k);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setIndex(idx);
  return out;
}

// --- The studio: light, room, floor shadow --------------------------------------------------------------

/**
 * The light the scene is lit by (for reflections and soft fill): a dim room, a big soft window where the key
 * light comes from, a smaller one opposite, a warm bounce from the floor.
 */
export function environmentScene(key: THREE.Vector3): THREE.Scene {
  const scene = new THREE.Scene();
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uKey: { value: key.clone().normalize() } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform vec3 uKey;
      varying vec3 vDir;
      // A soft rectangle of light round a direction.
      float box(vec3 d, vec3 c, float w, float h) {
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 side = normalize(cross(up, c));
        vec3 top = cross(c, side);
        float f = dot(d, c);
        if (f <= 0.0) return 0.0;
        vec2 p = vec2(dot(d, side), dot(d, top)) / f;
        return (1.0 - smoothstep(w * 0.7, w, abs(p.x))) * (1.0 - smoothstep(h * 0.7, h, abs(p.y)));
      }
      void main() {
        vec3 d = normalize(vDir);
        vec3 col = mix(vec3(0.16, 0.15, 0.13), vec3(0.22, 0.27, 0.29), smoothstep(-0.3, 0.6, d.y));
        col += vec3(2.6, 2.4, 2.1) * box(d, uKey, 0.55, 0.75);
        col += vec3(0.9, 1.1, 1.3) * box(d, normalize(vec3(-uKey.x, 0.2, -uKey.z * 0.3) + vec3(0.0, 0.0, 0.0)), 0.4, 0.5);
        col += vec3(0.35, 0.3, 0.24) * smoothstep(0.0, -0.6, d.y);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 64, 32), mat));
  return scene;
}

export const STUDIO = {
  /** The floor (near the pot) and the far wall, sRGB (2026-12-11: warm stone and muted sage, a calm room rather than a grey viewport). */
  floor: [190, 186, 172] as RGB,
  wall: [110, 122, 114] as RGB,
};

/**
 * The room's styles (owner 2026-12-09: a style picker between this studio and a new cyanotype one). Cyanotype:
 * the deep Prussian blue of a sun print, paler near the plant as if the paper had been shaded there, with cool
 * pale motes. Colours are proposals.
 */
export const BACKDROP_LOOKS: Record<Backdrop, { name: string; floor: RGB; wall: RGB; dust: number }> = {
  studio: { name: 'Studio', floor: STUDIO.floor, wall: STUDIO.wall, dust: 0xfffbf2 },
  // Owner 2026-12-09: subtler, a less saturated blue.
  cyanotype: { name: 'Cyanotype', floor: [130, 146, 164], wall: [54, 70, 94], dust: 0xeef2f6 },
};

/**
 * Colour the room: lighter near the plant, darker away. Worked out per pixel in the shader (per vertex, the
 * coarse room mesh showed its triangles as faint wedges on the floor).
 */
export function colourCove(mesh: THREE.Mesh, floor: RGB, wall: RGB): void {
  const u = (mesh.material as THREE.Material).userData as { uNear: { value: THREE.Color }; uFar: { value: THREE.Color } };
  u.uNear.value.setRGB(floor[0] / 255, floor[1] / 255, floor[2] / 255, THREE.SRGBColorSpace);
  u.uFar.value.setRGB(wall[0] / 255, wall[1] / 255, wall[2] / 255, THREE.SRGBColorSpace);
}

/**
 * The room: a wide bowl (a photographer's cove) all round, floor curving up into the wall, so the camera can
 * go anywhere and never see an edge. Lighter near the plant, darker away; a faint plaster texture.
 */
export function studioCove(): THREE.Mesh {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const r = t < 0.55 ? (t / 0.55) * 5 : 5 + Math.sin(((t - 0.55) / 0.45) * Math.PI * 0.5) * 3;
    const y = t < 0.55 ? 0 : (1 - Math.cos(((t - 0.55) / 0.45) * Math.PI * 0.5)) * 3 + Math.max(0, (t - 0.85) / 0.15) * 6;
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 96);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  // Lay the plaster on flat from above (the lathe's own coordinates would streak out from the centre).
  const uvs: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = pos.getY(i);
    // Floor: straight down. Wall: unrolled round the room (arc length across, height up).
    if (y < 0.001) uvs.push(x * 0.35, z * 0.35);
    else uvs.push(Math.atan2(z, x) * Math.hypot(x, z) * 0.35, (y + Math.hypot(x, z)) * 0.35);
  }
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  // A plain matte surface (owner 2026-12-09: the floor still had lines). The plaster texture that was here
  // stretched into streaks at a grazing angle, and the background blur drew them out further; the film grain
  // gives the surface its texture now. No room reflection either: at this roughness it showed the reflection
  // map's cube seams as faint diagonal lines.
  const mat = new THREE.MeshStandardMaterial({ color: 0xececec, roughness: 0.95, side: THREE.BackSide, dithering: true, envMapIntensity: 0 });
  const room = { uNear: { value: new THREE.Color() }, uFar: { value: new THREE.Color() }, uKeyXZ: { value: new THREE.Vector2(-0.77, 0.64) } };
  mat.userData = room;
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, room);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vCovePos;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCovePos = position;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vCovePos;
uniform vec3 uNear;
uniform vec3 uFar;
uniform vec2 uKeyXZ;
float coveHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float coveNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); vec2 w = f * f * (3.0 - 2.0 * f);
  return mix(mix(coveHash(i), coveHash(i + vec2(1.0, 0.0)), w.x), mix(coveHash(i + vec2(0.0, 1.0)), coveHash(i + vec2(1.0, 1.0)), w.x), w.y);
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= mix(uNear, uFar, smoothstep(0.4, 5.5, length(vCovePos.xz)) * 0.9 + smoothstep(0.5, 6.0, vCovePos.y) * 0.1);
{
  // Window light on the wall across from the window, broken by the shadows of leaves outside it (the depth
  // of field softens it to a dapple); and a warm pool of light on the floor round the pot.
  float az = atan(vCovePos.z, vCovePos.x);
  float across = atan(-uKeyXZ.y, -uKeyXZ.x);
  float d = abs(mod(az - across + 3.14159265, 6.2831853) - 3.14159265);
  float patchK = (1.0 - smoothstep(0.3, 0.95, d)) * smoothstep(0.1, 1.6, vCovePos.y) * (1.0 - smoothstep(3.6, 7.5, vCovePos.y));
  vec2 q = vec2(az * 5.0, vCovePos.y * 1.3);
  float leaves = smoothstep(0.38, 0.66, coveNoise(q * 1.3) * 0.6 + coveNoise(q * 3.3 + 7.0) * 0.4);
  diffuseColor.rgb *= 1.0 + patchK * (0.1 + 0.32 * leaves) * vec3(1.08, 1.0, 0.86);
  float pool = exp(-dot(vCovePos.xz - uKeyXZ * 0.35, vCovePos.xz - uKeyXZ * 0.35) / 1.4);
  diffuseColor.rgb *= 1.0 + pool * 0.12 * vec3(1.06, 1.0, 0.88);
}`);
  };
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  colourCove(mesh, STUDIO.floor, STUDIO.wall);
  return mesh;
}

/** A soft dark pool right under the pot, where little light reaches (contact shadow). */
export function contactShadow(): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // Darkest right under the pot, a tighter falloff just past its foot (where it presses on the floor), then soft.
  gr.addColorStop(0, 'rgba(0,0,0,0.75)');
  gr.addColorStop(0.68, 'rgba(0,0,0,0.6)');
  gr.addColorStop(0.78, 'rgba(0,0,0,0.3)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

/** A soft round sprite (for dust in the light). */
export function softSprite(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)');
  gr.addColorStop(0.4, 'rgba(255,255,255,0.45)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
