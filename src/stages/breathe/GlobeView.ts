/**
 * How the globe is seen (no DOM): the camera looks at the point (centreLat, centreLon) from far
 * away (orthographic). View space: x to the right, y up, z toward the viewer, on a unit sphere.
 */
export interface GlobeView {
  centreLat: number;
  centreLon: number;
}

export interface ViewPoint {
  x: number;
  y: number;
  /** Above 0 on the near side (visible). */
  z: number;
}

/** A point on the planet (radians) in view space. */
export function toView(view: GlobeView, lat: number, lon: number): ViewPoint {
  const cl = Math.cos(lat);
  const wx = cl * Math.sin(lon - view.centreLon);
  const wy = Math.sin(lat);
  const wz = cl * Math.cos(lon - view.centreLon);
  const s = Math.sin(view.centreLat), c = Math.cos(view.centreLat);
  return { x: wx, y: wy * c - wz * s, z: wy * s + wz * c };
}

/** A visible point of the unit disc (x right, y up) back to the planet; null outside the globe. */
export function fromView(view: GlobeView, x: number, y: number): { lat: number; lon: number } | null {
  const r2 = x * x + y * y;
  if (r2 > 1) return null;
  const z = Math.sqrt(1 - r2);
  const s = Math.sin(view.centreLat), c = Math.cos(view.centreLat);
  const wy = y * c + z * s;
  const wz = -y * s + z * c;
  return { lat: Math.asin(Math.max(-1, Math.min(1, wy))), lon: wrapAngle(view.centreLon + Math.atan2(x, wz)) };
}

/** An angle wrapped to [-PI, PI). */
export function wrapAngle(a: number): number {
  return a - Math.floor((a + Math.PI) / (Math.PI * 2)) * Math.PI * 2;
}

/** Fast atan2 (error under 3e-4 rad, a small fraction of a map texel), for the per-pixel globe painter. */
export function fastAtan2(y: number, x: number): number {
  const ax = Math.abs(x), ay = Math.abs(y);
  const mx = Math.max(ax, ay);
  if (mx === 0) return 0;
  const a = Math.min(ax, ay) / mx;
  const s = a * a;
  let r = ((-0.0464964749 * s + 0.15931422) * s - 0.327622764) * s * a + a;
  if (ay > ax) r = Math.PI / 2 - r;
  if (x < 0) r = Math.PI - r;
  return y < 0 ? -r : r;
}
