import * as THREE from 'three';

/**
 * BREATHE's atmosphere (owner's world plan, phase 2): a shell a little larger than the planet, drawn from inside or
 * outside, whose colour comes from an approximate scattering of the sun's light along each view ray. The longer a ray
 * runs through the air (towards the horizon) the stronger and paler the colour; a soft glow sits round the sun; low sun
 * turns it warm, night leaves only a faint blue. It is drawn behind the land (the land hides it), so it only colours the
 * sky; distant land is hazed by the scene's fog, kept separate. All numbers are proposals.
 */
export const ATMOSPHERE = {
  /** The shell's height over sea level, and the air's scale height (how fast it thins going up). */
  top: 6,
  scale: 1.3,
  /** Strength of the sky's blue (by colour: red scatters least), and of the glow round the sun. */
  rayleigh: [0.05, 0.11, 0.24] as const,
  mie: 0.035,
};

export interface AtmosphereState {
  /** Towards the sun (unit). */
  uSun: { value: THREE.Vector3 };
  /** 0 night .. 1 day, and how golden the hour is. */
  uDay: { value: number };
  uGold: { value: number };
}

export function atmosphereShell(R: number, state: AtmosphereState): THREE.Mesh {
  const A = ATMOSPHERE;
  const mat = new THREE.ShaderMaterial({
    uniforms: { ...state, uR: { value: R }, uTop: { value: R + A.top }, uH: { value: A.scale }, uRay: { value: new THREE.Vector3(...A.rayleigh) }, uMie: { value: A.mie } },
    vertexShader: 'varying vec3 vW;\nvoid main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      uniform vec3 uSun; uniform float uDay; uniform float uGold; uniform float uR; uniform float uTop; uniform float uH;
      uniform vec3 uRay; uniform float uMie;
      varying vec3 vW;
      void main() {
        vec3 ro = cameraPosition, rd = normalize(vW - ro);
        // The stretch of the view ray inside the air, stopped by the planet (sea level) if it meets it.
        float b = dot(ro, rd), c = dot(ro, ro) - uTop * uTop, h = b * b - c;
        if (h <= 0.0) discard;
        h = sqrt(h);
        float t0 = max(0.0, -b - h), t1 = -b + h;
        float hp = b * b - (dot(ro, ro) - uR * uR);
        if (hp > 0.0 && -b - sqrt(hp) > 0.0) t1 = min(t1, -b - sqrt(hp));
        float len = max(0.0, t1 - t0);
        // How much air along it (denser low down), and how lit by the sun that air is.
        float od = 0.0, lit = 0.0;
        for (int i = 0; i < 8; i++) {
          vec3 p = ro + rd * (t0 + len * (float(i) + 0.5) / 8.0);
          float r = length(p);
          float d = exp(-max(0.0, r - uR) / uH);
          od += d;
          lit += d * smoothstep(-0.25, 0.25, dot(p / r, uSun));
        }
        od *= len / 8.0;
        lit *= len / 8.0;
        float mu = dot(rd, uSun);
        // Blue by day, warm at a low sun; and a faint blue that never quite goes at night.
        vec3 ray = mix(uRay, vec3(0.26, 0.1, 0.07), uGold * 0.7);
        vec3 col = ray * lit * (0.75 + 0.75 * mu * mu) * mix(0.06, 1.0, uDay);
        col += vec3(1.0, 0.86, 0.7) * mix(vec3(1.0), vec3(1.0, 0.7, 0.45), uGold) * lit * uMie * pow(max(mu, 0.0), 6.0) * uDay * (6.0 + 6.0 * uGold);
        col += vec3(0.02, 0.03, 0.06) * od * (1.0 - uDay);
        gl_FragColor = vec4(1.0 - exp(-col * 1.0), 1.0);
      }`,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(R + A.top, 96, 48), mat);
  mesh.frustumCulled = false;
  return mesh;
}
