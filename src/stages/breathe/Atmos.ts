import * as THREE from 'three';

/**
 * BREATHE cloud shadows (owner brief 2026-12-15, lighting: "cloud shadows"). Soft patches of shade drifting over
 * the ground, plants and water: the sun's light (not the sky's, not the player's beam) dims under them. More and
 * darker as the weather where the light falls clouds over. A proposal; not tied to each drawn cloud.
 */
export interface CloudShade {
  uTime: { value: number };
  /** 0 clear .. 1 overcast. */
  uCloud: { value: number };
}

const GLSL = `
uniform float uCloud;
varying vec3 vCloudP;
float csHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float csNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(csHash(i), csHash(i + vec3(1, 0, 0)), f.x), mix(csHash(i + vec3(0, 1, 0)), csHash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(csHash(i + vec3(0, 0, 1)), csHash(i + vec3(1, 0, 1)), f.x), mix(csHash(i + vec3(0, 1, 1)), csHash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float cloudShadeAt(vec3 p) {
  // Drifting with the wind; two scales so the patches have ragged edges.
  vec3 q = p * 0.32 + vec3(uTime * 0.035, 0.0, uTime * 0.02);
  float n = csNoise(q) * 0.7 + csNoise(q * 2.7 + 4.0) * 0.3;
  float cover = mix(0.66, 0.38, uCloud);
  return 1.0 - smoothstep(cover, cover + 0.12, n) * mix(0.3, 0.48, uCloud);
}
`;

/** Patch a standard material's shader (in its onBeforeCompile) so the sun's light dims under cloud. */
export function addCloudShade(s: THREE.WebGLProgramParametersWithUniforms, u: CloudShade): void {
  s.uniforms.uTime = u.uTime;
  s.uniforms.uCloud = u.uCloud;
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vCloudP;')
    .replace('#include <project_vertex>', '#include <project_vertex>\n#ifdef USE_INSTANCING\nvCloudP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;\n#else\nvCloudP = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#endif');
  const lights = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= cloudShadeAt( vCloudP );');
  s.fragmentShader = s.fragmentShader
    // Just before main, after every other patch's declarations (the water's own uTime among them).
    .replace('void main() {', (s.fragmentShader.includes('uniform float uTime;') ? '' : 'uniform float uTime;\n') + GLSL + 'void main() {')
    .replace('#include <lights_fragment_begin>', lights);
}
