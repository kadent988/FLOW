// BREATHE globe spike: the view maths and the planet map (plants near water, spreading).
import test from 'node:test';
import assert from 'node:assert/strict';
import { toView, fromView, fastAtan2, wrapAngle } from '../dist/stages/breathe/GlobeView.js';
import { GlobeMap, distanceTo } from '../dist/stages/breathe/GlobeMap.js';

const W = 256;
const fresh = () => new GlobeMap(W, 0.38, 7123);
const shared = fresh();

/** Latitude and longitude of a texel's centre. */
function where(m, x, y) {
  return { lat: Math.PI / 2 - ((y + 0.5) / m.height) * Math.PI, lon: ((x + 0.5) / m.width) * Math.PI * 2 - Math.PI };
}

/** A land texel away from the poles matching a test, and with land all around it. */
function findLand(m, ok) {
  for (let y = Math.floor(m.height * 0.3); y < m.height * 0.7; y++) {
    for (let x = 2; x < m.width - 2; x++) {
      const i = y * m.width + x;
      if (!m.land[i] || !ok(i)) continue;
      if (m.land[i - 1] && m.land[i + 1] && m.land[i - m.width] && m.land[i + m.width]) return { x, y, i };
    }
  }
  throw new Error('no such land');
}

test('the view: the middle of the screen is the view centre, and points go there and back', () => {
  const view = { centreLat: 0.4, centreLon: 2.0 };
  const c = toView(view, 0.4, 2.0);
  assert.ok(Math.abs(c.x) < 1e-9 && Math.abs(c.y) < 1e-9 && Math.abs(c.z - 1) < 1e-9);
  for (const [lat, lon] of [[0.5, 2.3], [-0.2, 1.6], [0.9, 2.0]]) {
    const v = toView(view, lat, lon);
    assert.ok(v.z > 0, 'near side');
    const back = fromView(view, v.x, v.y);
    assert.ok(Math.abs(back.lat - lat) < 1e-9 && Math.abs(wrapAngle(back.lon - lon)) < 1e-9, `${lat},${lon}`);
  }
  assert.equal(fromView(view, 0.9, 0.9), null, 'off the globe');
});

test('the fast atan2 matches Math.atan2', () => {
  let worst = 0;
  for (let i = 0; i < 2000; i++) {
    const y = Math.sin(i * 1.7) * (1 + (i % 7)), x = Math.cos(i * 0.9) * (1 + (i % 5));
    worst = Math.max(worst, Math.abs(fastAtan2(y, x) - Math.atan2(y, x)));
  }
  assert.ok(worst < 5e-4, String(worst));
});

test('distances to water cross the date line', () => {
  const Wd = 16, Hd = 8;
  const mask = new Uint8Array(Wd * Hd).fill(1);
  mask[3 * Wd + 0] = 0; // one water texel at the western edge
  const d = distanceTo(mask, Wd, Hd, 0);
  assert.equal(d[3 * Wd + 0], 0);
  assert.equal(d[3 * Wd + Wd - 1], 1, 'the eastern edge is next to it');
  assert.equal(d[3 * Wd + 1], 1);
});

test('the planet has about the asked share of land, and is the same every time', () => {
  let land = 0, all = 0;
  for (let y = 0; y < shared.height; y++) for (let x = 0; x < W; x++) {
    all += shared.rowArea[y];
    if (shared.land[y * W + x]) land += shared.rowArea[y];
  }
  assert.ok(Math.abs(land / all - 0.38) < 0.05, String(land / all));
  const again = fresh();
  assert.deepEqual(again.colour.slice(5000, 5100), shared.colour.slice(5000, 5100));
});

test('land near water is more fertile than land far from it', () => {
  const dist = distanceTo(shared.land, W, shared.height, 0);
  let near = 0, nn = 0, far = 0, nf = 0;
  for (let i = 0; i < shared.land.length; i++) {
    if (!shared.land[i]) continue;
    if (dist[i] <= 2) { near += shared.fertility[i]; nn++; }
    else if (dist[i] >= 8) { far += shared.fertility[i]; nf++; }
  }
  assert.ok(nn > 0 && nf > 0);
  assert.ok(near / nn > 2 * (far / nf), `near ${near / nn} far ${far / nf}`);
});

test('sunlight grows plants on land only, and more on fertile ground', () => {
  const m = fresh();
  const wet = findLand(m, (i) => m.fertility[i] > 0.6);
  const dry = findLand(m, (i) => m.fertility[i] < 0.15 && m.fertility[i] > 0);
  for (const p of [wet, dry]) {
    const at = where(m, p.x, p.y);
    m.grow(at.lat, at.lon, 0.01, 1, 0.2);
  }
  assert.ok(m.veg[wet.i] > 0, 'grows');
  assert.ok(m.veg[wet.i] > 3 * m.veg[dry.i], `wet ${m.veg[wet.i]} dry ${m.veg[dry.i]}`);
  // Sea under the light stays bare.
  const sea = m.land.findIndex((v, i) => !v && i > m.width * m.height * 0.4);
  const s = where(m, sea % m.width, Math.floor(sea / m.width));
  m.grow(s.lat, s.lon, 0.01, 1, 1);
  assert.equal(m.veg[sea], 0);
});

test('plants spread from existing plants much faster than they start from nothing', () => {
  const a = fresh(), b = fresh();
  const p = findLand(a, (i) => a.fertility[i] > 0.6);
  for (const d of [-1, 1, -W, W]) b.veg[p.i + d] = 1; // plants already next to it
  const at = where(a, p.x, p.y);
  a.grow(at.lat, at.lon, 0.005, 1, 0.05);
  b.grow(at.lat, at.lon, 0.005, 1, 0.05);
  assert.ok(b.veg[p.i] > 3 * a.veg[p.i], `next to plants ${b.veg[p.i]} from nothing ${a.veg[p.i]}`);
});

test('plants creep into their neighbours on their own, but not into the sea', () => {
  const m = fresh();
  const p = findLand(m, (i) => m.fertility[i] > 0.6);
  for (const d of [0, -1, 1, -W, W]) m.veg[p.i + d] = 1;
  // A touch of real growth marks these rows as planted (the creep skips rows with no plants).
  const at = where(m, p.x, p.y);
  m.grow(at.lat, at.lon, 0.08, 1, 0.001);
  const ring = [p.i - 2, p.i + 2, p.i - 2 * W, p.i + 2 * W].filter((i) => m.land[i] && m.fertility[i] > 0.2);
  const before = ring.map((i) => m.veg[i]);
  for (let k = 0; k < 400; k++) m.creep(1 / 60, 16);
  const after = ring.map((i) => m.veg[i]);
  assert.ok(after.some((v, k) => v > before[k] + 0.01), `before ${before} after ${after}`);
  for (let i = 0; i < m.veg.length; i++) if (!m.land[i]) assert.equal(m.veg[i], 0);
});

test('growth crosses the date line, and green land counts toward coverage', () => {
  const m = fresh();
  assert.equal(m.coverage, 0);
  // Find land on both sides of the date line.
  let y = -1;
  for (let r = Math.floor(m.height * 0.25); r < m.height * 0.75 && y < 0; r++) {
    if (m.land[r * W] && m.land[r * W + W - 1] && m.fertility[r * W] > 0.2 && m.fertility[r * W + W - 1] > 0.2) y = r;
  }
  if (y < 0) return; // this planet has no land on the date line; the seam test above still covers it
  const lat = Math.PI / 2 - ((y + 0.5) / m.height) * Math.PI;
  for (let k = 0; k < 60; k++) m.grow(lat, Math.PI - 1e-4, 0.03, 2, 0.1);
  assert.ok(m.veg[y * W] > 0.3 && m.veg[y * W + W - 1] > 0.3);
  assert.ok(m.coverage > 0);
});
