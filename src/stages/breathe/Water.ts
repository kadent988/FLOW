import * as THREE from 'three';
import { flowAt, rapidsAt, type FallCourse } from './World.js';
import { neighbours, shoreField, NO_REACH } from './Shore.js';
import { addCloudShade, CLOUDS, type CloudField } from './Clouds.js';
import { chunked, type Chunk } from './Chunks.js';
import { DEV } from './Dev.js';

/**
 * BREATHE water drawing (owner 2026-12-15: "much better and much more realistic: actual waves that come in to
 * the shore, tide, better waterfalls, flowing rivers"). One water surface over every sea, river, lake and pond,
 * on the ground's own triangles so it meets the shore exactly; waterfalls traced down their real cliffs.
 * Every number is a proposal.
 */

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

const NOISE = `
float wHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float wNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(wHash(i), wHash(i + vec3(1, 0, 0)), f.x), mix(wHash(i + vec3(0, 1, 0)), wHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(wHash(i + vec3(0, 0, 1)), wHash(i + vec3(1, 0, 1)), f.x), mix(wHash(i + vec3(0, 1, 1)), wHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
`;

/**
 * Waves running in to the shore, only within about one unit of it: their phase is the distance from the shore, so
 * further out (where that distance peaks mid-sea) they would spread from the middle of the sea. x: height, y: its change per unit of distance from the shore, z: where in the
 * wave this is (0..1, the crest at 0.5, the shoreward face below it). The face steepens and the wave grows as it
 * nears the shore; fronts bend and wave sets come and go with slow noise.
 */
const SURF = `
const float WK = 5.0;
const float WW = 1.35;
vec3 surf(float dist, vec3 p, float t) {
  float th = dist * WK + t * WW + wNoise(p * 0.8) * 3.0;
  float s = fract(th / 6.2831853);
  float near = 1.0 - smoothstep(0.0, 1.5, dist);
  float w = s < 0.5 ? mix(0.14, 0.045, near) : mix(0.22, 0.3, near);
  float q = (s - 0.5) / w;
  float f = exp(-q * q);
  float df = f * -2.0 * q / w * (WK / 6.2831853);
  float amp = 0.05 * (0.45 + 0.55 * wNoise(p * 0.5 + vec3(t * 0.06, 0.0, -t * 0.04))) * (1.0 + 1.1 * near)
            * smoothstep(-0.4, 0.04, dist) * (1.0 - smoothstep(0.6, 1.1, dist));
  return vec3(f * amp, df * amp, s);
}
`;

/**
 * Open-sea swell driven by the clouds' wind (which circles CLOUDS.windAxis): long crests running downwind, a
 * crossing train and short chop (chop: 0 in the vertex shader, which cannot show it). x: height, yzw: its slope in
 * world space. Crests are sharpened (Gerstner-like); strongest at the wind's equator, calm toward its poles.
 * Phases go round the axis in whole numbers of waves, so there is no seam.
 */
const SWELL = `
uniform vec3 uWAxis;
vec4 wTrain(float phi, float psi, vec3 gPhi, vec3 gPsi, float n, float m, float amp, float w, float t, float warp, vec3 gWarp) {
  float ph = n * phi + m * psi + warp - w * t;
  float s = 0.5 + 0.5 * sin(ph);
  return vec4(amp * (2.0 * s * s - 0.75), (n * gPhi + m * gPsi + gWarp) * amp * 2.0 * s * cos(ph));
}
// The bends in the crests: a broad swing and a tighter wiggle (and their slope, so the light follows the bends).
float wBend(vec3 p) { return wNoise(p * 0.45) * 5.0 + wNoise(p.zxy * 1.4 + 9.0) * 2.6; }
vec4 swell(vec3 p, float t, float chop) {
  vec3 a = uWAxis;
  float r = length(p);
  float ca = dot(p, a) / r;
  vec3 perp = p - a * dot(p, a);
  float pp = max(dot(perp, perp), 1e-4);
  vec3 e1 = normalize(cross(a, abs(a.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  float phi = atan(dot(p, cross(a, e1)), dot(p, e1));
  float psi = asin(clamp(ca, -1.0, 1.0));
  vec3 gPhi = cross(a, p) / pp;
  vec3 gPsi = (a - p / r * ca) / (r * max(sqrt(1.0 - ca * ca), 0.05));
  float warp = wBend(p);
  vec3 gW = (vec3(wBend(p + vec3(0.05, 0.0, 0.0)), wBend(p + vec3(0.0, 0.05, 0.0)), wBend(p + vec3(0.0, 0.0, 0.05))) - warp) / 0.05;
  gW -= p / r * dot(gW, p / r);
  // (Every wind round a sphere has two still points, here the wind's poles, kept under the polar ice: none within 30 degrees of them.)
  float wind = smoothstep(0.5, 0.85, sqrt(pp) / r) * (0.45 + 0.55 * wNoise(p * 0.22 + vec3(t * 0.03, 0.0, -t * 0.02)));
  vec4 o = wTrain(phi, psi, gPhi, gPsi, 88.0, 0.0, 0.028, 1.5, t, warp, gW)
         + wTrain(phi, psi, gPhi, gPsi, 64.0, 45.0, 0.015, 1.25, t, warp * 0.7, gW * 0.7)
         + wTrain(phi, psi, gPhi, gPsi, 96.0, -58.0, 0.01, 1.7, t, -warp * 0.8 + 1.7, -gW * 0.8)
         + wTrain(phi, psi, gPhi, gPsi, 250.0, -110.0, 0.0045 * chop, 2.6, t, warp * 1.3, gW * 1.3);
  return o * wind;
}
`;

/** Tide: slow rise and fall of the open sea (75 s), fading up rivers and absent in lakes. */
const TIDE = 'float tideAt(float t) { return sin(t * 0.08378) * 0.028; }\n';

/**
 * The water over every sea, lake, river and pond: the ground mesh's triangles that dip near sea level, each
 * corner knowing its ground height, its distance to the shore and which way the shore is, how open its water is,
 * and (in rivers) which way the water runs.
 */
export function waterSurface(dirs: ArrayLike<number>, index: ArrayLike<number>, hs: Float32Array, levels: Float32Array, rivers: Float32Array, marshes: Float32Array, R: number, time: { value: number }, sky: THREE.Color, shade: CloudField): { group: THREE.Group; chunks: Chunk[] } {
  const n = hs.length;
  const rest = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) rest[i] = dirs[i]! * R;
  const field = shoreField(rest, hs, index);
  const map = new Int32Array(n).fill(-1);
  const keep: number[] = [];
  const idx: number[] = [];
  for (let t = 0; t < index.length; t += 3) {
    const a = index[t]!, b = index[t + 1]!, c = index[t + 2]!;
    // Any corner near or under its water (the sea's, a river's or a lake's own height).
    if (Math.min(hs[a]! - levels[a]!, hs[b]! - levels[b]!, hs[c]! - levels[c]!) > 0.07) continue;
    for (const v of [a, b, c]) {
      if (map[v]! < 0) {
        map[v] = keep.length;
        keep.push(v);
      }
      idx.push(map[v]!);
    }
  }
  const m = keep.length;
  const pos = new Float32Array(m * 3), nor = new Float32Array(m * 3), away = new Float32Array(m * 3), flow = new Float32Array(m * 3);
  const h = new Float32Array(m), dist = new Float32Array(m), wave = new Float32Array(m), tide = new Float32Array(m), river = new Float32Array(m), level = new Float32Array(m), steep = new Float32Array(m), marsh = new Float32Array(m);
  for (let k = 0; k < m; k++) {
    const v = keep[k]!;
    const d: [number, number, number] = [dirs[v * 3]!, dirs[v * 3 + 1]!, dirs[v * 3 + 2]!];
    pos.set(rest.subarray(v * 3, v * 3 + 3), k * 3);
    nor.set(d, k * 3);
    away.set(field.away.subarray(v * 3, v * 3 + 3), k * 3);
    h[k] = hs[v]!;
    dist[k] = field.dist[v]!;
    const reach = field.reach[v]!;
    const riv = smooth(0.12, 0.7, rivers[v]!);
    river[k] = riv;
    level[k] = levels[v]!;
    marsh[k] = marshes[v]!;
    // Water above sea level (rivers and lakes inland) has no surf and no tide.
    const inland = levels[v]! > 0.02 ? 0 : 1;
    // (Open coasts only: in channels and inlets the surf, timed by shore distance, drew nested zigzag lines.)
    wave[k] = reach >= NO_REACH ? 0 : (1 - smooth(1.1, 1.5, reach)) * (1 - smooth(0, 0.1, rivers[v]!)) * inland;
    tide[k] = reach >= NO_REACH ? 0 : (1 - smooth(0.6, 3.5, reach)) * inland;
    if (riv > 0) {
      const f = flowAt(d);
      if (f) flow.set(f, k * 3);
      steep[k] = rapidsAt(d);
    }
  }
  alignFlow(flow, river, neighbours(m, idx));
  const attrs: Record<string, THREE.BufferAttribute> = {
    position: new THREE.BufferAttribute(pos, 3),
    normal: new THREE.BufferAttribute(nor, 3),
    aH: new THREE.BufferAttribute(h, 1),
    aDist: new THREE.BufferAttribute(dist, 1),
    aAway: new THREE.BufferAttribute(away, 3),
    aWave: new THREE.BufferAttribute(wave, 1),
    aTide: new THREE.BufferAttribute(tide, 1),
    aRiver: new THREE.BufferAttribute(river, 1),
    aFlow: new THREE.BufferAttribute(flow, 3),
    aLevel: new THREE.BufferAttribute(level, 1),
    aSteep: new THREE.BufferAttribute(steep, 1),
    aMarsh: new THREE.BufferAttribute(marsh, 1),
  };
  // Drawn in chunks, so only the water in view (and this side of the planet) is drawn. (nor is each corner's unit direction.)
  const high = new Float32Array(m);
  for (let k = 0; k < m; k++) high[k] = Math.max(0, h[k]!, level[k]!) + 0.1;
  return chunked(attrs, idx, nor, high, waterMaterial(time, sky, shade), false, 1);
}

/**
 * Rivers' flow vectors filled in: corners with none take the mean of their neighbours'. (The drainage network's
 * directions are already downstream everywhere, so none is turned round any more.)
 */
function alignFlow(flow: Float32Array, river: Float32Array, nb: { start: Uint32Array; list: Uint32Array }): void {
  const m = river.length;
  const has = (i: number): boolean => river[i]! > 0 && flow[i * 3]! * flow[i * 3]! + flow[i * 3 + 1]! * flow[i * 3 + 1]! + flow[i * 3 + 2]! * flow[i * 3 + 2]! > 1e-6;
  const seen = new Uint8Array(m);
  const queue: number[] = [];
  for (let s = 0; s < m; s++) {
    if (seen[s] || !has(s)) continue;
    seen[s] = 1;
    queue.length = 0;
    queue.push(s);
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q]!;
      for (let e = nb.start[i]!; e < nb.start[i + 1]!; e++) {
        const j = nb.list[e]!;
        if (seen[j] || !has(j)) continue;
        seen[j] = 1;
        queue.push(j);
      }
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < m; i++) {
      if (river[i]! <= 0 || has(i)) continue;
      let x = 0, y = 0, z = 0;
      for (let e = nb.start[i]!; e < nb.start[i + 1]!; e++) {
        const j = nb.list[e]!;
        if (!has(j)) continue;
        x += flow[j * 3]!;
        y += flow[j * 3 + 1]!;
        z += flow[j * 3 + 2]!;
      }
      flow[i * 3] = x;
      flow[i * 3 + 1] = y;
      flow[i * 3 + 2] = z;
    }
  }
}

function waterMaterial(time: { value: number }, sky: THREE.Color, shade: CloudField): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, metalness: 0, transparent: true });
  mat.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.uniforms.uSky = { value: sky };
    Object.assign(s.uniforms, { uWave: DEV.uWave, uFoam: DEV.uFoam, uClear: DEV.uClear });
    s.uniforms.uWAxis = { value: new THREE.Vector3(...CLOUDS.windAxis).normalize() };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aH; attribute float aDist; attribute vec3 aAway; attribute float aWave; attribute float aTide; attribute float aRiver; attribute vec3 aFlow; attribute float aLevel; attribute float aSteep; attribute float aMarsh; varying float vMarsh;
varying float vSteep; varying float vInland; varying float vH; varying float vDist; varying vec3 vAway; varying float vWave; varying float vRiver; varying vec3 vFlow; varying float vSurf; varying vec3 vWP; varying float vOpen;
uniform float uTime;
${NOISE}${SURF}${SWELL}${TIDE}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vH = aH; vDist = aDist; vAway = aAway; vWave = aWave; vRiver = aRiver; vMarsh = aMarsh; vFlow = aFlow; vSteep = aSteep; vInland = smoothstep(0.0, 0.08, aLevel);
// The water's own height (the sea at 0, rivers and lakes inland at theirs), then the tide and waves on it.
// Open sea (tidal, away from the shore, where the surf takes over) carries the swell.
vOpen = aTide * smoothstep(0.4, 1.0, aDist);
vSurf = aLevel + tideAt(uTime) * aTide + surf(aDist, position, uTime).x * aWave + swell(position, uTime, 0.0).x * vOpen;
transformed += normalize(position) * vSurf;
vWP = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vSteep; varying float vInland; varying float vH; varying float vDist; varying vec3 vAway; varying float vWave; varying float vRiver; varying vec3 vFlow; varying float vSurf; varying vec3 vWP; varying float vOpen;
uniform float uTime; uniform vec3 uSky; varying float vMarsh; uniform float uWave; uniform float uFoam; uniform float uClear;
${NOISE}${SURF}${SWELL}
// A river's surface: noise smeared along the current (streaks) and carried downstream in two overlapping phases, so
// it never stretches. (World position only: coordinates measured along the flow from the planet's centre, or a
// speed times ever-growing time, wound into thin bands that flashed.)
float rTap(vec3 p, vec3 f) { return (wNoise(p * 5.0) + wNoise((p - f * 0.13) * 5.0) + wNoise((p - f * 0.26) * 5.0)) / 3.0; }
float rWave(vec3 p, vec3 f, float speed) {
  float a = fract(uTime * 0.5), b = fract(uTime * 0.5 + 0.5);
  return mix(rTap(p - f * speed * 2.0 * a, f), rTap(p - f * speed * 2.0 * b + 7.3, f), abs(2.0 * a - 1.0));
}
// Ripples: the slope of two drifting noise layers. (Not plane waves in 3D: those draw rings round the two points
// where their direction meets the sphere, which read as waves spreading from spots in the sea.)
vec3 nSlope(vec3 q) {
  float c = wNoise(q);
  return vec3(wNoise(q + vec3(0.2, 0.0, 0.0)) - c, wNoise(q + vec3(0.0, 0.2, 0.0)) - c, wNoise(q + vec3(0.0, 0.0, 0.2)) - c) * 5.0;
}
vec3 ripple(vec3 rp, float t) {
  mat3 turn = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
  return transpose(turn) * nSlope(turn * rp + vec3(t * 0.4, -t * 0.3, t * 0.25)) * 0.45 + turn * nSlope(transpose(turn) * rp * 2.3 - vec3(t * 0.5, t * 0.2, -t * 0.45)) * 0.25;
}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 wUp = normalize(vWP);
vec3 wSurf = surf(vDist, vWP, uTime);
vec4 wSw = swell(vWP, uTime, 1.0) * vOpen;
float wDepth = max(vSurf - vH, 0.0);
// By depth (owner: less cyan): soft turquoise shallows, teal, then dark blue-green deep water. Inland water
// (rivers, lakes) is greener and darker, with its own depth. A broad, slow tint drift so no two bays match.
float wTint = wNoise(vWP * 0.9 + vec3(uTime * 0.01, 0.0, 0.0));
vec3 wCol = mix(vec3(0.19, 0.42, 0.37), vec3(0.05, 0.22, 0.25), smoothstep(0.0, 0.1, wDepth));
wCol = mix(wCol, vec3(0.015, 0.08, 0.13), smoothstep(0.1, 0.55, wDepth));
// (Darker than the grass round it, or under full daylight a river washes out to a pale grey-teal strip.)
vec3 wInl = mix(vec3(0.07, 0.24, 0.23), vec3(0.02, 0.11, 0.13), smoothstep(0.02, 0.25, wDepth));
// Lakes a clearer blue than the greener rivers; marsh water brown-olive.
wInl = mix(mix(vec3(0.05, 0.2, 0.28), vec3(0.015, 0.08, 0.16), smoothstep(0.02, 0.25, wDepth)), wInl, smoothstep(0.0, 0.5, vRiver));
wCol = mix(wCol, wInl, max(vInland, vRiver * 0.85));
wCol = mix(wCol, mix(vec3(0.13, 0.17, 0.07), vec3(0.05, 0.08, 0.04), smoothstep(0.02, 0.2, wDepth)), smoothstep(0.25, 0.75, vMarsh) * 0.85);
wCol *= vec3(0.93 + 0.1 * wTint, 0.96 + 0.06 * wTint, 1.04 - 0.08 * wTint);
float crest = smoothstep(0.25, 1.0, wSurf.x / 0.09) * vWave;
// Light through the thin top of a wave; the trough a little darker.
wCol = wCol * (0.88 + 0.12 * crest) + vec3(0.03, 0.2, 0.17) * crest;
// Swell crests lighter (light through them), troughs deeper.
wCol *= mix(1.0, 0.82 + 0.36 * smoothstep(-0.025, 0.03, wSw.x / max(vOpen, 0.01)), vOpen);
// Caustics: a net of light on the sand under shallow water.
float c1 = wNoise(vWP * 13.0 + vec3(uTime * 0.35, 0.0, uTime * 0.2)), c2 = wNoise(vWP * 14.5 + vec3(5.0 - uTime * 0.25, 2.0, uTime * 0.3));
wCol += vec3(0.06, 0.08, 0.06) * smoothstep(0.04, 0.0, abs(c1 - c2)) * (1.0 - smoothstep(0.02, 0.18, wDepth)) * (1.0 - vRiver) * (1.0 - vInland);
float wN = wNoise(vWP * 13.0 + vec3(0.0, uTime * 0.5, 0.0));
// Foam texture: lacy, with holes, drifting.
float lacy = wNoise(vWP * 11.0 + vec3(uTime * 0.15, 0.0, -uTime * 0.1)) * 0.6 + wNoise(vWP * 29.0 - vec3(0.0, uTime * 0.3, 0.0)) * 0.4;
// The water's edge: a bubbling line where the wash meets the sand.
// (Still water, ponds and lakes, gets only a faint edge.)
// Foam gathers in patches along the shore (where the waves wash hardest), not in an unbroken white outline.
float wPatch = smoothstep(0.42, 0.72, wNoise(vWP * 1.7 + vec3(0.0, uTime * 0.04, uTime * 0.03)));
float lace = (1.0 - smoothstep(0.0, 0.006 + 0.016 * wN, wDepth)) * smoothstep(0.35, 0.65, lacy) * (0.15 + 0.85 * wPatch) * (0.2 + 0.6 * max(vWave, vRiver * 0.5)) * (1.0 - 0.85 * vInland);
// Breaking: a bright line on the crest close in, then white water behind it that thins into lace and fades.
float zone = (1.0 - smoothstep(0.15, 0.9, vDist)) * smoothstep(-0.3, 0.02, vDist) * vWave;
float breakFoam = zone * smoothstep(0.42, 0.48, wSurf.z) * (1.0 - smoothstep(0.52, 0.58, wSurf.z)) * (0.35 + 0.65 * wPatch);
float age = clamp((wSurf.z - 0.5) / 0.4, 0.0, 1.0);
float trail = zone * step(0.5, wSurf.z) * (1.0 - age) * smoothstep(0.35 + 0.45 * age, 0.55 + 0.45 * age, lacy) * (0.3 + 0.7 * wPatch);
float caps = vWave * smoothstep(1.5, 3.0, vDist) * smoothstep(0.82, 0.95, wNoise(vWP * 2.2 + vec3(uTime * 0.3, 0.0, uTime * 0.2))) * smoothstep(0.55, 0.8, lacy) * 0.7 * (0.3 + 1.2 * smoothstep(0.008, 0.026, wSw.x));
// Rivers: streaks of foam drawn out along the current, sliding downstream.
vec3 wF = vFlow - wUp * dot(vFlow, wUp);
float riverFoam = 0.0;
float wFl = length(wF);
vec3 rGrad = vec3(0.0);
if (vRiver > 0.02 && wFl > 1e-3) {
  vec3 f = wF / wFl, side = cross(wUp, f);
  // Rapids where the river falls steeply: faster, whiter, rougher water.
  float rap = smoothstep(0.04, 0.3, vSteep);
  float run = smoothstep(0.25, 0.7, wFl);
  float sp = (0.3 + 0.3 * rap) * run;
  float c = rWave(vWP, f, sp);
  float e = 0.04;
  float du = (rWave(vWP + f * e, f, sp) - c) / e, dw = (rWave(vWP + side * e, f, sp) - c) / e;
  rGrad = (f * du + side * dw) * (0.05 + 0.04 * rap) * vRiver * run;
  float sk = smoothstep(0.3, 0.75, c);
  wCol *= mix(1.0, 0.82 + 0.4 * sk, vRiver * run);
  // Foam only in streaks on the highest crests: never a whole stretch turning white.
  riverFoam = smoothstep(0.66 - 0.08 * rap, 0.86, c) * vRiver * (0.2 + 0.3 * rap) * run;
}
float wFoam = clamp(max(max(lace, breakFoam * (0.75 + 0.25 * lacy)), max(trail * 0.85, max(caps, riverFoam))) * uFoam, 0.0, 1.0);
// River foam is greyer than surf, so it never flares past the bloom threshold.
diffuseColor.rgb = mix(wCol, mix(vec3(0.84, 0.89, 0.9), vec3(0.62, 0.7, 0.72), vRiver), wFoam);
// Rivers read as a body of water even where shallow (not a pale film over the bed).
diffuseColor.a = mix(mix(mix(0.32, 0.85, vRiver), 0.95, smoothstep(0.0, 0.3, wDepth)), 0.92, wFoam);
// Where the ground stands above the water (low land under the water mesh, more so at low tide) there is no water at all.
// (A soft, slightly ragged edge, so the water's outline is not the triangles' straight lines.)
diffuseColor.a = clamp(diffuseColor.a * uClear, 0.0, 1.0) * smoothstep(0.0, 0.018, vSurf - vH + (wNoise(vWP * 2.5) - 0.5) * 0.014);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, mix(0.42, 0.7, smoothstep(0.04, 0.3, vSteep)), vRiver), 0.85, wFoam);')
      // Sun glints sparkle but never blow out into white patches (a low sun on a calm sea).
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n// (A river sloping down a hillside can face the sun squarely: unlimited, its glare turns a whole stretch white.)\n// (A soft roll-off to a low ceiling: the sun peaks in the thousands here, so a hard cap only drew a flat grey plateau.)\n{ vec3 wCap = vec3(mix(0.07, 0.06, vRiver * vInland)); reflectedLight.directSpecular = wCap * (1.0 - exp(-reflectedLight.directSpecular / wCap)); }')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{
  // Waves: the slope of the wave in the shore's direction; ripples: small sines bent by noise; in rivers they slide downstream.
  vec3 g = vAway * wSurf.y * vWave;
  vec3 rp = vWP * 5.5 + vec3(wNoise(vWP * 1.3) * 2.0);
  // Rivers: the crests' slope (worked out with the colour), plus a little of the calm ripples.
  g += rGrad * (1.0 - wFoam * 0.5);
  g += wSw.yzw;
  // (Faint and uneven: calm patches and ruffled ones, never one pattern repeated everywhere.)
  float calm = 0.3 + 0.7 * smoothstep(0.3, 0.7, wNoise(vWP * 0.8 + vec3(uTime * 0.02)));
  // Lakes calmer than the sea.
  g += ripple(rp, uTime) * mix(mix(0.045, 0.022, vInland), 0.02, vRiver) * calm * (1.0 - wFoam * 0.7) * (1.0 - 0.6 * vOpen);
  g *= uWave;
  g -= wUp * dot(g, wUp);
  normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz);
}`)
      .replace('#include <opaque_fragment>', `float wFres = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 4.0) * (1.0 - wFoam);
outgoingLight = mix(outgoingLight, uSky * 0.7, wFres * 0.14);
diffuseColor.a = mix(diffuseColor.a, 1.0, wFres * 0.35);
#include <opaque_fragment>`);
    addCloudShade(s, shade);
  };
  return mat;
}

// --- Waterfalls ---------------------------------------------------------------------------------------

/**
 * A waterfall's geometry along its course (world positions): the stream on the top, two sheets falling (the
 * back one narrower, for body), and puffs of mist rising where it lands. aPart: x the
 * part (0 stream, 1 sheet, 2 pool, 3 mist), y a seed. uv: across 0..1 and the length from the lip (sheets and
 * stream), the pool's own flat coordinates, or the mist's corner.
 */
export function waterfallGeometry(c: FallCourse, R: number, seed: number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], part: number[] = [];
  // Seated a little into the ground: the drawn ground cuts straight across between its corners, below the true
  // surface on a bulging cliff, and water traced on the true surface would float over it.
  const at = (i: number): THREE.Vector3 => new THREE.Vector3(...c.dirs[i]!).multiplyScalar(R + c.hs[i]! - (i > c.lip ? 0.045 : 0.02));
  const up = new THREE.Vector3(...c.dirs[c.lip]!);
  const down = new THREE.Vector3(...c.down);
  const side = new THREE.Vector3().crossVectors(up, down).normalize();
  const wide = 0.85 + 0.45 * ((seed * 7.31) % 1);
  const quad = (a: THREE.Vector3, b: THREE.Vector3, cc: THREE.Vector3, d: THREE.Vector3, ua: number[], ub: number[], uc: number[], ud: number[], kind: number, s: number): void => {
    for (const [p, u] of [[a, ua], [b, ub], [cc, uc], [a, ua], [cc, uc], [d, ud]] as [THREE.Vector3, number[]][]) {
      pos.push(p.x, p.y, p.z);
      uv.push(u[0]!, u[1]!);
      part.push(kind, s);
    }
  };
  // Length along the course, 0 at the lip.
  const along: number[] = [0];
  for (let i = 1; i < c.dirs.length; i++) along.push(along[i - 1]! + at(i).distanceTo(at(i - 1)));
  const lipAt = along[c.lip]!;
  const halfAt = (i: number): number => {
    const a = along[i]! - lipAt;
    // (The sheet swells and narrows as it falls, unevenly from one fall to the next.)
    const wob = 1 + 0.22 * Math.sin(a * 6.5 + seed * 40) + 0.12 * Math.sin(a * 15 + seed * 17);
    return wide * (a < 0 ? 0.07 + 0.03 * (1 + a / 0.4) : (0.1 + 0.06 * Math.min(1, a / 1.2)) * wob);
  };
  const strip = (kind: number, s: number, scale: number, out: number, from: number, to: number): void => {
    for (let i = from; i < to; i++) {
      const p0 = at(i).addScaledVector(down, out), p1 = at(i + 1).addScaledVector(down, out);
      const w0 = halfAt(i) * scale, w1 = halfAt(i + 1) * scale;
      const a0 = along[i]! - lipAt, a1 = along[i + 1]! - lipAt;
      quad(p0.clone().addScaledVector(side, -w0), p0.clone().addScaledVector(side, w0), p1.clone().addScaledVector(side, w1), p1.clone().addScaledVector(side, -w1), [0, a0], [1, a0], [1, a1], [0, a1], kind, s);
    }
  };
  const last = c.dirs.length - 1;
  strip(0, seed, 1, 0, 0, c.lip);
  strip(1, seed, 1, 0, c.lip, last);
  strip(1, seed + 0.37, 0.7, -0.03, c.lip, last);
  // Where the fall lands, a little past its foot (no pool drawn: owner, no spiral).
  const end = new THREE.Vector3(...c.dirs[last]!);
  const centre = end.clone().multiplyScalar(R + 0.03).addScaledVector(down, 0.05);
  const fwd = new THREE.Vector3().crossVectors(side, end).normalize();
  const rad = 0.34 * wide * (0.85 + 0.35 * ((seed * 3.7) % 1));
  // Mist: puffs that rise from the pool (each a camera-facing square, its corners in uv).
  for (let k = 0; k < 40; k++) {
    const a = k * 2.4 + seed * 6, r = rad * 0.7 * (((k * 0.618 + seed) % 1) * 0.8 + 0.2);
    const p = centre.clone().addScaledVector(side, Math.cos(a) * r).addScaledVector(fwd, Math.sin(a) * r);
    quad(p, p, p, p, [-1, -1], [1, -1], [1, 1], [-1, 1], 3, (k / 40 + seed) % 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 2));
  g.computeBoundingSphere();
  return g;
}

/** Waterfalls' moving water: lit by the day (`light`), streaks racing down, frayed edges, churning foam, mist. */
export function waterfallMaterial(time: { value: number }, light: { value: number }): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: time, uLight: light },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `attribute vec2 aPart; varying vec2 vUv; varying vec2 vPart; varying float vFade; uniform float uTime;
void main() {
  vUv = uv; vPart = aPart; vFade = 1.0;
  if (aPart.x > 2.5) {
    float life = fract(uTime * 0.2 + aPart.y);
    vec3 c = position + normalize(position) * (0.02 + life * 0.85);
    vec4 mv = viewMatrix * vec4(c, 1.0);
    mv.xy += uv * (0.09 + life * 0.3);
    vFade = sin(life * 3.14159);
    gl_Position = projectionMatrix * mv;
  } else {
    gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0);
  }
}`,
    fragmentShader: `varying vec2 vUv; varying vec2 vPart; varying float vFade; uniform float uTime; uniform float uLight;
float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main() {
  // (Owner: less bright and ribbon-like: greyer white water, the sheet partly see-through.)
  vec3 blue = vec3(0.07, 0.27, 0.3), white = vec3(0.74, 0.79, 0.8);
  vec3 col; float a;
  float kind = vPart.x, sd = vPart.y * 31.0;
  if (kind < 0.5) {
    // The stream: ripples and foam running towards the lip, fading in upstream.
    float n = n2(vec2(vUv.x * 7.0 + sd, vUv.y * 4.0 - uTime * 2.4)) * 0.6 + n2(vec2(vUv.x * 15.0, vUv.y * 9.0 - uTime * 3.6)) * 0.4;
    col = mix(blue, white, smoothstep(0.55, 0.85, n) * 0.7 + smoothstep(-0.12, 0.0, vUv.y) * 0.25);
    a = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.75, vUv.x) * smoothstep(-0.4, -0.22, vUv.y) * (0.7 + 0.25 * n);
  } else if (kind < 1.5) {
    // The sheet: glassy at the lip, tearing into white streaks as it falls, the edges fraying.
    float d = vUv.y, x = vUv.x;
    // (No finer layer: it shimmers into stripes from afar.)
    float n = n2(vec2(x * 9.0 + sd, d * 1.7 - uTime * 2.7)) * 0.62 + n2(vec2(x * 20.0 + sd, d * 4.0 - uTime * 4.6)) * 0.38;
    float aer = smoothstep(0.0, 0.45, d);
    float wh = clamp(smoothstep(0.42, 0.8, n) * (0.3 + 0.6 * aer) + aer * 0.2, 0.0, 1.0);
    col = mix(blue * 1.1, white, wh);
    float fray = n2(vec2(x * 4.0 + sd, d * 2.5 - uTime * 3.0)) * aer;
    // Torn into strands: gaps open in the sheet as it falls.
    float gap = (1.0 - smoothstep(0.25, 0.45, n2(vec2(x * 6.0 + sd, d * 1.2 - uTime * 2.2)))) * aer;
    a = smoothstep(0.0, 0.15 + 0.3 * fray, x) * smoothstep(1.0, 0.85 - 0.3 * fray, x) * mix(0.55, 0.85, wh) * (1.0 - 0.45 * gap);
  } else {
    float r = length(vUv);
    col = white * 0.95;
    float soft = 1.0 - smoothstep(0.0, 1.0, r);
    a = soft * soft * vFade * 0.12;
  }
  gl_FragColor = vec4(col * uLight, clamp(a, 0.0, 0.95));
}`,
  });
}
