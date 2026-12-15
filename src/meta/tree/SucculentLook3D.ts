/**
 * The look of the rosette succulent (owner 2026-12-09: small, delicate, stylised but believable, like Viridi;
 * fleshy leaves with rounded tips, tapered bases, real thickness and natural asymmetry; translucency and
 * backlight; colour and roughness variation; soft gradients; occlusion; each effect adjustable). Proposals.
 *
 * One leaf mesh (a closed, fleshy leaf built in a unit space) is drawn once per leaf by instancing. The
 * shader gives each leaf its size, bend, twist, sideways sweep and a small ripple, so no two match; the
 * leaf grows by lengthening, widening and uncurling, never by scaling up. The surface: a pale base, the body
 * colour, a blush at the tip and edges, a paler underside, a powdery bloom (sheen), fine mottling, light that
 * wraps round the soft flesh and shows through thin edges when the light is behind.
 */
import * as THREE from 'three';
import type { LeafInstance } from './SmallPlants.js';

type RGB = readonly [number, number, number];

/** Each material's own colours (leaves, petals and succulents differ). */
export interface LeafColours {
  uBlush: { value: number };
  uBase: { value: THREE.Color };
  uBody: { value: THREE.Color };
  uTip: { value: THREE.Color };
  uUnder: { value: THREE.Color };
  uSSS: { value: THREE.Color };
  /** Fine streaks along a petal (0 none .. 1), and a leaf's midrib and side veins (0 none .. 1). */
  uStreaks: { value: number };
  uVeins: { value: number };
}

const newColours = (): LeafColours => ({ uBlush: { value: 0.6 }, uBase: { value: new THREE.Color() }, uBody: { value: new THREE.Color() }, uTip: { value: new THREE.Color() }, uUnder: { value: new THREE.Color() }, uSSS: { value: new THREE.Color() }, uStreaks: { value: 0 }, uVeins: { value: 0 } });

/** Every effect's strength (1 = as designed, 0 = off), shared by all leaf materials. */
export const SUCCULENT_FX = {
  uTrans: { value: 1 },
  uBack: { value: 1 },
  uAO: { value: 1 },
  uVar: { value: 1 },
  uDry: { value: new THREE.Color().setRGB(0.42, 0.3, 0.18) },
  /** The key light: direction towards it in view space, and its colour times intensity (linear). */
  uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
  uKeyCol: { value: new THREE.Color(1, 1, 1) },
  uTime: { value: 0 },
  uWind: { value: 1 },
};

export interface SucculentPalette {
  name: string;
  base: RGB;
  body: RGB;
  tip: RGB;
  under: RGB;
  /** The colour light takes on passing through the flesh. */
  sss: RGB;
  /** Powdery bloom (0 glossy-green .. 1 chalky). */
  farina: number;
  farinaColour: RGB;
}

/** The fleshy plants' colours, one each: echeveria serrana (blue-green, red-edged), aloe vera, burro's tail. */
export const SUCCULENT_PALETTES: readonly SucculentPalette[] = [
  { name: 'Echeveria', base: [214, 228, 190], body: [122, 168, 142], tip: [178, 62, 66], under: [178, 196, 172], sss: [255, 180, 150], farina: 0.45, farinaColour: [218, 232, 236] },
  { name: 'Aloe', base: [176, 196, 128], body: [96, 142, 84], tip: [138, 156, 86], under: [126, 164, 100], sss: [220, 255, 140], farina: 0.2, farinaColour: [222, 236, 224] },
  { name: 'Sedum', base: [198, 216, 178], body: [146, 184, 158], tip: [182, 188, 154], under: [166, 196, 170], sss: [225, 255, 180], farina: 0.9, farinaColour: [214, 232, 240] },
  // Moonstones: grey-green, powdery, tips warming to a soft rose-brown (kept even and plump, not withered).
  { name: 'Moonstones', base: [148, 168, 126], body: [108, 140, 108], tip: [168, 116, 96], under: [136, 158, 126], sss: [236, 196, 160], farina: 0.22, farinaColour: [196, 206, 200] },
  // The succulent's other colourways (the echeveria hybrids of the first plant room).
  { name: 'Lola', base: [222, 230, 200], body: [150, 178, 170], tip: [226, 146, 156], under: [198, 210, 198], sss: [255, 196, 170], farina: 0.75, farinaColour: [214, 226, 240] },
  { name: 'Elegans', base: [216, 234, 222], body: [138, 188, 186], tip: [232, 186, 166], under: [200, 220, 214], sss: [230, 255, 214], farina: 0.9, farinaColour: [220, 236, 246] },
  { name: 'Perle', base: [206, 206, 184], body: [154, 132, 164], tip: [214, 124, 158], under: [184, 172, 190], sss: [255, 170, 190], farina: 0.7, farinaColour: [226, 214, 240] },
  { name: 'Green rose', base: [222, 236, 170], body: [112, 168, 92], tip: [204, 112, 90], under: [180, 206, 150], sss: [214, 255, 140], farina: 0.15, farinaColour: [220, 236, 210] },
  { name: 'Ruby', base: [212, 190, 140], body: [178, 82, 92], tip: [132, 32, 54], under: [196, 134, 134], sss: [255, 120, 100], farina: 0.45, farinaColour: [236, 210, 226] },
  { name: 'Sunset', base: [226, 230, 160], body: [176, 184, 92], tip: [236, 112, 60], under: [204, 208, 150], sss: [255, 200, 110], farina: 0.3, farinaColour: [236, 236, 214] },
];

/** Fern greens (proposals): the young fronds are paler, the leaflets thin enough to glow when backlit. */
export const FERN_PALETTES: readonly SucculentPalette[] = [
  { name: 'Maidenhair', base: [184, 200, 128], body: [92, 134, 70], tip: [132, 170, 92], under: [150, 186, 110], sss: [220, 255, 120], farina: 0.05, farinaColour: [230, 240, 210] },
  { name: 'Boston', base: [150, 172, 104], body: [62, 104, 58], tip: [92, 130, 70], under: [112, 150, 92], sss: [190, 240, 110], farina: 0.05, farinaColour: [220, 236, 210] },
  { name: 'Silver', base: [200, 214, 180], body: [118, 150, 128], tip: [160, 186, 150], under: [170, 192, 170], sss: [210, 255, 200], farina: 0.35, farinaColour: [226, 236, 240] },
  { name: 'Autumn', base: [214, 160, 92], body: [96, 120, 60], tip: [196, 110, 60], under: [150, 150, 96], sss: [255, 190, 110], farina: 0.05, farinaColour: [230, 220, 200] },
];

/** A flower's colouring: its petals (as a leaf palette), its centre, and its spent seed head. */
export interface FlowerPalette {
  petal: SucculentPalette;
  eye: RGB;
  seedHead: RGB;
}

const petal = (name: string, base: RGB, body: RGB, tip: RGB, eye: RGB, seedHead: RGB = [112, 96, 62]): FlowerPalette => ({
  petal: { name, base, body, tip, under: [(body[0] + 255) / 2, (body[1] + 255) / 2, (body[2] + 255) / 2], sss: [255, (body[1] + 200) / 2, (body[2] + 160) / 2], farina: 0.18, farinaColour: [255, 244, 240] },
  eye,
  seedHead,
});

/** In the order of the flowers' colourings (PlantChoices): cosmos, zinnias, tulips, in colours they come in. */
export const FLOWER_PALETTES: readonly FlowerPalette[] = [
  petal('Pink cosmos', [252, 224, 236], [234, 140, 186], [216, 108, 162], [238, 188, 50]),
  petal('White cosmos', [252, 250, 240], [248, 244, 238], [236, 228, 230], [238, 188, 50]),
  petal('Crimson cosmos', [190, 60, 110], [190, 34, 96], [164, 24, 82], [234, 176, 40]),
  petal('Red zinnia', [150, 30, 30], [212, 40, 40], [230, 70, 50], [236, 190, 40]),
  petal('Orange zinnia', [214, 90, 20], [244, 132, 30], [252, 164, 52], [190, 110, 30]),
  petal('Pink zinnia', [176, 48, 110], [230, 90, 150], [244, 136, 178], [236, 184, 48]),
  petal('Yellow zinnia', [224, 156, 20], [250, 204, 40], [254, 226, 92], [170, 110, 30]),
  petal('Red tulip', [240, 190, 60], [204, 28, 36], [220, 44, 44], [52, 40, 40], [132, 150, 90]),
  petal('Yellow tulip', [206, 190, 70], [250, 208, 36], [254, 222, 70], [120, 104, 30], [132, 150, 90]),
  petal('Pink tulip', [252, 244, 236], [238, 134, 166], [228, 98, 140], [70, 56, 60], [132, 150, 90]),
  petal('Purple tulip', [200, 184, 220], [108, 50, 130], [88, 36, 110], [46, 34, 52], [132, 150, 90]),
  petal('White tulip', [226, 232, 180], [248, 246, 232], [252, 250, 242], [120, 130, 60], [132, 150, 90]),
];

/** A peace lily's white hood and a zebra plant's yellow bracts (drawn as petals). */
export const LILY_SPATHE: SucculentPalette = { name: 'Spathe', base: [208, 226, 176], body: [250, 250, 244], tip: [236, 242, 222], under: [236, 242, 226], sss: [240, 255, 210], farina: 0.15, farinaColour: [255, 255, 250] };
export const ZEBRA_BRACT: SucculentPalette = { name: 'Bract', base: [190, 180, 40], body: [248, 204, 36], tip: [240, 140, 40], under: [230, 200, 80], sss: [255, 220, 90], farina: 0.1, farinaColour: [255, 244, 200] };

/** The flowering plant's leaves. */
export const FLOWER_LEAVES: SucculentPalette = { name: 'Leaves', base: [176, 200, 120], body: [84, 134, 70], tip: [110, 150, 80], under: [140, 170, 116], sss: [200, 250, 130], farina: 0.08, farinaColour: [220, 236, 210] };
const srgb = (c: RGB, into: THREE.Color): THREE.Color => into.setRGB(c[0] / 255, c[1] / 255, c[2] / 255, THREE.SRGBColorSpace);

/** Set the shared colour uniforms (and a material's bloom) from a palette. */
export function applySucculentPalette(p: SucculentPalette, material: THREE.MeshPhysicalMaterial, farinaScale: number, blush: number): void {
  const c = material.userData.colours as LeafColours;
  c.uBlush.value = blush;
  srgb(p.base, c.uBase.value);
  srgb(p.body, c.uBody.value);
  srgb(p.tip, c.uTip.value);
  srgb(p.under, c.uUnder.value);
  srgb(p.sss, c.uSSS.value);
  material.sheen = p.farina * farinaScale * 0.4;
  srgb(p.farinaColour, material.sheenColor);
}

// --- The leaf -------------------------------------------------------------------------------------------

/** Half width of the leaf at a share of its length (0 base .. 1 tip): a narrow stalk-like base, widest past the middle, a round tip. */
function halfWidth(u: number, base = 0.2): number {
  const peak = 0.6;
  if (u <= peak) return 0.5 * (base + (1 - base) * Math.pow(Math.sin((u / peak) * Math.PI * 0.5), 1.15));
  const x = (u - peak) / (1 - peak);
  return 0.5 * Math.pow(Math.max(0, 1 - Math.pow(x, 2.2)), 0.6);
}

/** The flesh's thickness at a share of the length: thickest at the base, thinning towards the tip. */
function thick(u: number, base = 0.2): number {
  return (1 - 0.55 * u) * Math.min(1, (halfWidth(u, base) / 0.5) * 1.8);
}

/**
 * A point on the leaf's surface: u along (0..1), t around (0..1; 0 the middle of the upper face). The section is
 * a thin lens: the edges come to a thin margin; the upper face is nearly flat with a shallow channel down the
 * middle; the underside is rounder with a soft keel along the midline.
 */
function surface(u: number, t: number, base = 0.2): [number, number, number] {
  const a = t * Math.PI * 2;
  const s = Math.sin(a);
  const c = Math.cos(a);
  const w = halfWidth(u, base);
  const th = thick(u, base);
  const x = w * s;
  const along = Math.min(1, u * 3) * (1 - u * 0.5);
  const z = c >= 0
    ? th * (0.3 * Math.pow(c, 0.8) - 0.02 * Math.exp(-((s / 0.32) ** 2)) * along)
    : -th * (0.5 * Math.pow(-c, 1.1) + 0.06 * Math.exp(-((s / 0.22) ** 2)) * along);
  return [x, u, z];
}

/**
 * The leaf in a unit space: y along it (0 base .. 1 tip), x across (about -0.5..0.5), z up through the
 * upper face (the shader scales it to the leaf's size). Attribute aLeafUV = (u along, across -1..1,
 * which face: +1 upper .. -1 under).
 */
/** `base`: the leaf's width where it joins the plant (0.2 a narrow stalk; a rosette leaf clasps wider). */
export function fleshyLeafGeometry(NU = 36, NT = 36, base = 0.2): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const leafUV: number[] = [];
  const idx: number[] = [];
  const e = 1e-3;
  for (let i = 0; i <= NU; i++) {
    // More rings near the base and the tip, where the shape turns.
    const f = i / NU;
    const u = 0.5 - 0.5 * Math.cos(f * Math.PI);
    for (let j = 0; j <= NT; j++) {
      const t = j / NT;
      const p = surface(u, t, base);
      // Normal from the surface's own slopes (smooth across the seam).
      const pu = surface(Math.min(1, u + e), t, base);
      const pu0 = surface(Math.max(0, u - e), t, base);
      const pt = surface(u, t + e, base);
      const pt0 = surface(u, t - e, base);
      const du: [number, number, number] = [pu[0] - pu0[0], pu[1] - pu0[1], pu[2] - pu0[2]];
      const dt: [number, number, number] = [pt[0] - pt0[0], pt[1] - pt0[1], pt[2] - pt0[2]];
      let n: [number, number, number] = [du[1] * dt[2] - du[2] * dt[1], du[2] * dt[0] - du[0] * dt[2], du[0] * dt[1] - du[1] * dt[0]];
      let l = Math.hypot(n[0]!, n[1]!, n[2]!);
      // At the very tip and base the slopes vanish: point along the leaf.
      if (l < 1e-9) n = [0, u > 0.5 ? 1 : -1, 0];
      l = Math.hypot(n[0]!, n[1]!, n[2]!);
      // Outward: the upper face's normal points +z.
      let sign = 1;
      if ((t < 0.25 || t > 0.75) && n[2]! < 0) sign = -1;
      if (t > 0.25 && t < 0.75 && n[2]! > 0) sign = -1;
      pos.push(p[0], p[1], p[2]);
      nor.push((n[0]! / l) * sign, (n[1]! / l) * sign, (n[2]! / l) * sign);
      const a = t * Math.PI * 2;
      leafUV.push(u, Math.sin(a), Math.cos(a));
    }
  }
  for (let i = 0; i < NU; i++) {
    for (let j = 0; j < NT; j++) {
      const a = i * (NT + 1) + j;
      const b = a + NT + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('aLeafUV', new THREE.Float32BufferAttribute(leafUV, 3));
  g.setIndex(idx);
  // Make sure faces point out whichever way the rings were wound.
  const p0 = new THREE.Vector3();
  const p1 = new THREE.Vector3();
  const p2 = new THREE.Vector3();
  const pa = g.getAttribute('position') as THREE.BufferAttribute;
  const na = g.getAttribute('normal') as THREE.BufferAttribute;
  const k = (Math.floor(NU / 2) * (NT + 1) + 1) * 1;
  const tri = idx.slice(k * 6, k * 6 + 3);
  p0.fromBufferAttribute(pa, tri[0]!);
  p1.fromBufferAttribute(pa, tri[1]!);
  p2.fromBufferAttribute(pa, tri[2]!);
  const face = p1.sub(p0).cross(p2.sub(p0));
  const n0 = new THREE.Vector3().fromBufferAttribute(na, tri[0]!);
  if (face.dot(n0) < 0) {
    for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2]!, idx[i + 1]!];
    g.setIndex(idx);
  }
  return g;
}

// --- The shader -----------------------------------------------------------------------------------------

const VERTEX_COMMON = /* glsl */ `
attribute vec3 aLeafUV;
attribute vec4 aDims;
attribute vec4 aLeafA;
attribute vec4 aLeafB;
uniform float uTime;
uniform float uWind;
varying vec3 vLeaf;
varying vec4 vInfo;
attribute vec4 aLeafC;
// The leaf's shape from its unit mesh: tip, sweep, cupping, edge wave, size, twist and upward bend.
void succulentShape(in vec3 p, in vec3 n, out vec3 P, out vec3 N) {
  float u = p.y;
  float asym = aLeafA.w;
  float side = p.x * 2.0;
  // Tip: rounder or drawn to a point (the width pulls in over the outer half).
  float pointed = aLeafC.x * smoothstep(0.45, 1.0, u);
  p.x *= 1.0 - pointed * 0.6;
  // One side a little fuller; the blade sweeps sideways; a gentle lengthwise ripple.
  p.x *= 1.0 + asym * 0.14 * sign(p.x);
  p.x += asym * 0.1 * u * u;
  p.z += sin(u * 5.0 + aLeafB.y) * 0.03 * u;
  vec3 q = vec3(p.x * aDims.y, u * aDims.x, p.z * aDims.z);
  vec3 m = normalize(vec3(n.x / aDims.y, n.y / aDims.x, n.z / aDims.z));
  // Cupping across: the margins lift (more on young leaves); a soft wave along the margins.
  float W = max(aDims.y, 1e-4);
  float cupK = aLeafC.y * 1.3 / W;
  float edge = side * side * side;
  float waveZ = aLeafC.z * W * 0.06 * sin(u * 13.0 + aLeafB.y * 3.0) * abs(edge);
  q.z += cupK * q.x * q.x * smoothstep(0.0, 0.3, u) + waveZ;
  m.x -= 2.0 * cupK * q.x * m.z * smoothstep(0.0, 0.3, u);
  m = normalize(m);
  float tw = aLeafB.x * u;
  float ct = cos(tw);
  float st = sin(tw);
  q.xz = vec2(ct * q.x - st * q.z, st * q.x + ct * q.z);
  m.xz = vec2(ct * m.x - st * m.z, st * m.x + ct * m.z);
  float k = aDims.w;
  float a = k * u;
  float ca = cos(a);
  float sa = sin(a);
  vec3 C = k > 0.001 ? vec3(0.0, aDims.x / k * sa, aDims.x / k * (1.0 - ca)) : vec3(0.0, q.y, 0.0);
  P = C + vec3(q.x, 0.0, 0.0) + q.z * vec3(0.0, -sa, ca);
  N = normalize(vec3(m.x, m.y * ca - m.z * sa, m.y * sa + m.z * ca));
  // Wind: only the tip stirs, very little.
  float w = u * u * uWind * 0.05 * aDims.x;
  P.x += sin(uTime * 1.3 + aLeafB.y) * w;
  P.z += sin(uTime * 1.7 + aLeafB.y * 1.3) * w * 0.6;
}
`;

function patchSucculent(material: THREE.Material, colours: LeafColours): void {
  const physical = material instanceof THREE.MeshPhysicalMaterial;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, SUCCULENT_FX, colours);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX_COMMON}`)
      .replace(
        '#include <begin_vertex>',
        `vec3 transformed;
        vec3 sN;
        succulentShape(position, normal, transformed, sN);
        vLeaf = aLeafUV;
        // Occlusion: the base sits down inside the rosette; upper faces near it are shaded most.
        float baseAO = (1.0 - smoothstep(0.0, 0.6, aLeafUV.x)) * (aLeafUV.z > 0.0 ? 0.8 : 0.55) * aLeafC.w;
        // Older leaves lie under the newer: shaded along their inner half, more on the upper face.
        float under = aLeafB.z * (1.0 - smoothstep(0.15, 0.85, aLeafUV.x)) * (aLeafUV.z > 0.0 ? 0.55 : 0.3);
        vInfo = vec4(aLeafA.x, aLeafA.y, aLeafA.z, clamp(baseAO + under, 0.0, 0.92));`,
      );
    if (physical) {
      shader.vertexShader = shader.vertexShader.replace(
        '#include <beginnormal_vertex>',
        `vec3 objectNormal;
        { vec3 sP; succulentShape(position, normal, sP, objectNormal); }
        #ifdef USE_TANGENT
          vec3 objectTangent = vec3(tangent.xyz);
        #endif`,
      );
    }
    if (!physical) return;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uTrans;
        uniform float uBack;
        uniform float uAO;
        uniform float uVar;
        uniform float uBlush;
        uniform vec3 uBase;
        uniform vec3 uBody;
        uniform vec3 uTip;
        uniform vec3 uUnder;
        uniform vec3 uDry;
        uniform vec3 uSSS;
        uniform float uStreaks;
        uniform float uVeins;
        uniform vec3 uKeyDir;
        uniform vec3 uKeyCol;
        varying vec3 vLeaf;
        varying vec4 vInfo;
        float sHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float sNoise(vec2 p) {
          vec2 i = floor(p); vec2 f = fract(p); vec2 w = f * f * (3.0 - 2.0 * f);
          return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), w.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0, 1.0)), w.x), w.y);
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float sU = vLeaf.x;
        float sAc = abs(vLeaf.y);
        float sTop = vLeaf.z;
        float sNz = sNoise(vec2(sU * 38.0, vLeaf.y * 9.0 + vInfo.z * 17.0)) * 0.6 + sNoise(vec2(sU * 120.0, vLeaf.y * 30.0)) * 0.4;
        {
          // Pale where the leaf is hidden at its base, the body colour out along it.
          vec3 col = mix(uBase, uBody, smoothstep(0.02, 0.5, sU));
          // Lighter along the middle of the upper face, a shade deeper to the edges: a soft gradient across.
          col *= 1.0 + (0.45 - sAc) * 0.14 * step(0.0, sTop);
          // A paler midrib, and faint streaks running along the leaf.
          col = mix(col, col * vec3(1.06, 1.07, 1.02), exp(-pow(vLeaf.y / 0.12, 2.0)) * smoothstep(0.05, 0.4, sU) * (1.0 - smoothstep(0.7, 1.0, sU)));
          col *= 1.0 + (sNoise(vec2(sU * 7.0, vLeaf.y * 46.0 + vInfo.z * 9.0)) - 0.5) * 0.07 * uVar;
          // A petal's fine streaks fanning from its base; a leaf's side veins curving up to the margin
          // (owner 2026-12-11: leaf textures, flowers looked plain).
          float streak = pow(0.5 + 0.5 * sin(vLeaf.y * 70.0 + sNoise(vec2(sU * 4.0, vLeaf.y * 6.0)) * 3.0), 5.0);
          col *= 1.0 - uStreaks * 0.16 * streak * smoothstep(0.0, 0.3, sU) * (1.0 - smoothstep(0.8, 1.0, sU));
          col = mix(col, col * 0.8 + uBase * 0.2, uStreaks * smoothstep(0.35, 0.0, sU) * 0.6);
          float vph = sU * 9.0 - pow(sAc, 0.8) * 1.6;
          float vd = abs(fract(vph) - 0.5) * 2.0;
          float sideVein = smoothstep(0.9, 1.0, vd) * smoothstep(0.04, 0.12, sAc) * (1.0 - smoothstep(0.85, 1.0, sAc));
          float rib = exp(-pow(vLeaf.y / 0.05, 2.0));
          col = mix(col, col * vec3(1.12, 1.15, 1.02) + 0.02, uVeins * (rib * 0.7 + sideVein * 0.35) * step(0.0, sTop));
          col *= 1.0 + uVeins * (sNoise(vec2(sU * 40.0, vLeaf.y * 40.0)) - 0.5) * 0.14;
          // A net of fine veins, and soft pale and dark patches, each leaf its own.
          float fine = 1.0 - smoothstep(0.0, 0.07, abs(sNoise(vec2(sU * 17.0 + vInfo.z * 9.0, vLeaf.y * 11.0)) - 0.5));
          col = mix(col, col * 1.18 + 0.012, uVeins * fine * 0.45);
          col *= 1.0 + uVeins * (sNoise(vec2(sU * 5.0 + vInfo.z * 31.0, vLeaf.y * 4.0)) - 0.5) * 0.28;
          // A blush at the tip and creeping up the edges.
          float blush = smoothstep(0.6, 1.0, sU) * 0.7 + smoothstep(0.72, 1.0, sAc) * smoothstep(0.4, 0.95, sU) * 0.4;
          blush *= uBlush * (0.75 + vInfo.z * 0.5);
          col = mix(col, uTip, clamp(blush, 0.0, 1.0));
          // Each leaf a little different in shade and warmth; fine mottling in the skin.
          col *= 1.0 + (vInfo.z - 0.5) * 0.14 * uVar;
          col = mix(col, col * vec3(1.06, 1.0, 0.9), vInfo.z * 0.6 * uVar);
          col *= 1.0 + (sNz - 0.5) * 0.08 * uVar;
          // The underside: paler and cooler, little blush.
          if (sTop < 0.0) col = mix(col, uUnder, 0.45);
          // A young leaf is fresher and lighter.
          col = mix(col, col * vec3(1.04, 1.1, 0.96), (1.0 - vInfo.x) * 0.5);
          // Drying: tan, then brown, from the tip.
          float dry = vInfo.y * smoothstep(0.2 - vInfo.y * 0.4, 0.9, sU + 0.2);
          col = mix(col, uDry * (0.8 + sNz * 0.4), clamp(dry * 1.3, 0.0, 1.0));
          // Occlusion: darker and a touch cooler deep in the rosette.
          col *= mix(vec3(1.0), vec3(0.42, 0.48, 0.5), vInfo.w * uAO);
          diffuseColor.rgb = col;
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = clamp(roughnessFactor + (sNz - 0.5) * 0.22 * uVar + vInfo.y * 0.25 - (1.0 - vInfo.x) * 0.08, 0.08, 1.0);`,
      )
      .replace(
        '#include <lights_fragment_end>',
        `#include <lights_fragment_end>
        {
          // Light in the flesh. Thin parts (edges, tip) let more through.
          vec3 L = normalize(uKeyDir);
          vec3 V = normalize(vViewPosition);
          vec3 N = normal;
          float thin = mix(0.3, 1.0, smoothstep(0.45, 1.0, max(sAc, sU)));
          float open = 1.0 - vInfo.w * 0.8;
          // Backlight: looking towards the light through the leaf.
          vec3 H = normalize(L + N * 0.4);
          float through = pow(clamp(dot(V, -H), 0.0, 1.0), 3.0);
          vec3 glow = uSSS * diffuseColor.rgb * 2.2;
          reflectedLight.directDiffuse += uKeyCol * glow * through * thin * open * uBack * 0.9;
          // Wrap: light creeping round into the shaded side, as in a soft fleshy body.
          float nl = dot(N, L);
          float wrapd = max(0.0, (nl + 0.6) / 1.6) - max(0.0, nl);
          reflectedLight.directDiffuse += uKeyCol * diffuseColor.rgb * uSSS * wrapd * 0.3 * uTrans * open;
          // Ambient light scattered inside the leaf.
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uSSS * 0.05 * uTrans * thin * open;
        }`,
      );
  };
  material.customProgramCacheKey = () => `flow-succulent-${physical ? 'p' : 'd'}`;
}

/** The leaf material (and its shadow), shared by every leaf of every succulent. */
export function succulentMaterials(): { material: THREE.MeshPhysicalMaterial; depth: THREE.MeshDepthMaterial } {
  const colours = newColours();
  // Matte flesh with a soft powdery sheen and a faint specular, not a plastic gloss.
  const material = new THREE.MeshPhysicalMaterial({ roughness: 0.62, metalness: 0, specularIntensity: 0.55, sheen: 0.7, sheenRoughness: 0.6, clearcoat: 0.04, clearcoatRoughness: 0.6 });
  patchSucculent(material, colours);
  material.userData.colours = colours;
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
  patchSucculent(depth, colours);
  return { material, depth };
}

/** Instance data for up to `max` leaves on a shared mesh. */
export class SucculentMesh {
  readonly mesh: THREE.InstancedMesh;
  private readonly dims: THREE.InstancedBufferAttribute;
  private readonly a: THREE.InstancedBufferAttribute;
  private readonly b: THREE.InstancedBufferAttribute;
  private readonly c: THREE.InstancedBufferAttribute;
  private readonly m = new THREE.Matrix4();
  private readonly X = new THREE.Vector3();
  private readonly Y = new THREE.Vector3();
  private readonly Z = new THREE.Vector3();

  /** `detail`: rings along and around the leaf (tiny leaflets and petals need far fewer than a succulent's flesh). */
  constructor(material: THREE.Material, depth: THREE.Material, readonly max = 80, detail: readonly [number, number] = [36, 36], base = 0.2) {
    const g = fleshyLeafGeometry(detail[0], detail[1], base);
    this.dims = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.b = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
    g.setAttribute('aDims', this.dims);
    g.setAttribute('aLeafA', this.a);
    g.setAttribute('aLeafB', this.b);
    g.setAttribute('aLeafC', this.c);
    this.mesh = new THREE.InstancedMesh(g, material, max);
    this.mesh.customDepthMaterial = depth;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.count = 0;
    // The leaves bend in the shader, so the mesh's own bounds are too small: never cull it.
    this.mesh.frustumCulled = false;
  }

  /** Lay out the leaves, leaflets or petals (each placed by its rules or the animation). */
  set(items: readonly LeafInstance[]): void {
    const n = Math.min(this.max, items.length);
    const d = this.dims.array as Float32Array;
    const a = this.a.array as Float32Array;
    const b = this.b.array as Float32Array;
    const c = this.c.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const l = items[i]!;
      this.Y.set(l.along[0], l.along[1], l.along[2]);
      this.Z.set(l.up[0], l.up[1], l.up[2]);
      this.X.crossVectors(this.Y, this.Z).normalize();
      this.m.makeBasis(this.X, this.Y, this.Z).setPosition(l.pos[0], l.pos[1], l.pos[2]);
      this.mesh.setMatrixAt(i, this.m);
      d.set([l.length, l.width, l.thickness, l.curl], i * 4);
      a.set([l.open, l.dry, l.tint, l.asym], i * 4);
      b.set([l.twist, l.phase, l.under, 0], i * 4);
      c.set([l.point, l.cup, l.wave, l.nest], i * 4);
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    this.dims.needsUpdate = this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = true;
  }
}
