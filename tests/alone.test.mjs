import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALONE, AloneSim, PALETTE, PHRASES, SYMBOLS, chunkKey, colourAt, kindFor, layersFor } from '../dist/stages/alone/AloneSim.js';

/** Move in a straight line at `speedNorm` (of a top speed of 1000 units/s) for `seconds`. */
function glide(sim, from, seconds, { speedNorm = 0.4, turn = 0, heading = 0, dt = 1 / 60 } = {}) {
  const speed = speedNorm * 1000;
  let x = from.x;
  let y = from.y;
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    x += Math.cos(heading) * speed * dt;
    y += Math.sin(heading) * speed * dt;
    sim.step(dt, { x, y, speed, speedNorm, heading, turn });
  }
  return { x, y };
}
const rest = (sim, at, seconds, dt = 1 / 60) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) sim.step(dt, { x: at.x, y: at.y, speed: 0, speedNorm: 0, heading: 0, turn: 0 });
};
const all = (sim) => [...sim.chunks.values()].flat();
/** A sim that never starts a phrase (letters keep their own spacing). */
const plain = (seed) => {
  const sim = new AloneSim(seed);
  sim.nextPhraseAt = Infinity;
  return sim;
};

test('alone: standing still for a moment leaves nothing behind', () => {
  const sim = new AloneSim(1);
  rest(sim, { x: 0, y: 0 }, ALONE.bloomDelay * 0.9);
  assert.equal(sim.count, 0);
});

test('alone: moving lays shapes evenly along the path', () => {
  const sim = plain(1);
  glide(sim, { x: 0, y: 0 }, 2, { speedNorm: 0.4 });
  const spacing = ALONE.spacingSlow + (ALONE.spacingFast - ALONE.spacingSlow) * 0.4;
  const expected = sim.travelled / spacing;
  assert.ok(Math.abs(sim.count - expected) <= 1, `${sim.count} shapes for ${expected.toFixed(1)}`);
  const xs = all(sim).map((s) => s.x).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i++) assert.ok(Math.abs(xs[i] - xs[i - 1] - spacing) < 1e-6, 'even spacing');
});

test('alone: even a long frame lays every shape on the path, not one big jump', () => {
  const sim = plain(1);
  sim.step(0.1, { x: 0, y: 0, speed: 0, speedNorm: 0.5, heading: 0, turn: 0 });
  sim.step(0.1, { x: 300, y: 0, speed: 3000, speedNorm: 0.5, heading: 0, turn: 0 });
  const spacing = ALONE.spacingSlow + (ALONE.spacingFast - ALONE.spacingSlow) * 0.5;
  assert.equal(sim.count, Math.floor(300 / spacing));
});

test('alone: the way you move picks the shape: slow circles, steady squares, sharp turns triangles, fast bars', () => {
  assert.equal(kindFor(0.05, 0), 'circle');
  assert.equal(kindFor(0.4, 0), 'square');
  assert.equal(kindFor(0.4, ALONE.sharpTurn + 1), 'triangle');
  assert.equal(kindFor(0.4, -ALONE.sharpTurn - 1), 'triangle');
  assert.equal(kindFor(0.9, 0), 'bar');
});

test('alone: the colour drifts slowly with distance and loops through the palette', () => {
  assert.deepEqual(colourAt(0), PALETTE[0]);
  assert.deepEqual(colourAt(ALONE.colourLength), PALETTE[1]);
  assert.deepEqual(colourAt(ALONE.colourLength * PALETTE.length), PALETTE[0]);
  const a = colourAt(500);
  const b = colourAt(530);
  assert.ok(Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 6, 'neighbours nearly the same');
});

test('alone: lingering grows a ring, kept as a shape when you move on', () => {
  const sim = new AloneSim(1);
  const at = { x: 0, y: 0 };
  sim.step(1 / 60, { ...at, speed: 0, speedNorm: 0, heading: 0, turn: 0 });
  rest(sim, at, ALONE.bloomDelay + 2);
  assert.ok(sim.bloom && sim.bloom.r > ALONE.bloomMin, 'a ring is growing');
  assert.ok(sim.bloom.r <= ALONE.bloomMax);
  glide(sim, at, 0.2, { speedNorm: 0.5 });
  assert.equal(sim.bloom, null);
  const rings = all(sim).filter((s) => s.kind === 'ring');
  assert.equal(rings.length, 1);
  assert.equal(sim.bloomsKept.length, 1);
});

test('alone: a ring too small when you move on is not kept', () => {
  const sim = new AloneSim(1);
  const at = { x: 0, y: 0 };
  rest(sim, at, ALONE.bloomDelay + 0.1);
  glide(sim, at, 0.2, { speedNorm: 0.5 });
  assert.equal(all(sim).filter((s) => s.kind === 'ring').length, 0);
});

test('alone: a click scatters shapes around you, flying out from where you are', () => {
  const sim = new AloneSim(1);
  sim.step(1 / 60, { x: 100, y: 50, speed: 0, speedNorm: 0, heading: 0, turn: 0 }, true);
  assert.equal(sim.count, ALONE.burstCount);
  for (const s of all(sim)) {
    assert.equal(s.fromX, 100);
    assert.equal(s.fromY, 50);
    const d = Math.hypot(s.x - 100, s.y - 50);
    assert.ok(d >= ALONE.burstReach * 0.69 && d <= ALONE.burstReach * 1.11, `reach ${d}`);
  }
});

test('alone: the trace is permanent and kept by chunk, found again from anywhere', () => {
  const sim = new AloneSim(3);
  const end = glide(sim, { x: 0, y: 0 }, 30, { speedNorm: 0.9 });
  const made = sim.count;
  assert.ok(made > 500);
  assert.equal(all(sim).length, made, 'nothing removed');
  for (const [key, list] of sim.chunks) {
    for (const s of list) assert.equal(key, chunkKey(Math.floor(s.x / ALONE.chunk), Math.floor(s.y / ALONE.chunk)));
  }
  const near = sim.shapesNear(-10, -10, 10, 10);
  assert.ok(near.some((s) => s.x < 100), 'the start is still there');
  assert.ok(sim.shapesNear(end.x - 10, end.y - 10, end.x + 10, end.y + 10).length > 0);
  const ids = sim.shapesForChunk(1, 0).map((s) => s.id);
  assert.deepEqual(ids, [...ids].sort((a, b) => a - b), 'oldest first');
});

test('alone: the same seed lays the same trail', () => {
  const run = (seed) => {
    const sim = new AloneSim(seed);
    glide(sim, { x: 0, y: 0 }, 3, { speedNorm: 0.3, turn: 4, heading: 1 });
    return all(sim).map((s) => [s.kind, s.r.toFixed(4), s.angle.toFixed(4)].join());
  };
  assert.deepEqual(run(7), run(7));
  assert.notDeepEqual(run(7), run(8));
});

test('alone (entry 124): now and then the trail writes a phrase along the path, letter by letter, then goes back to shapes', () => {
  const sim = new AloneSim(4);
  glide(sim, { x: 0, y: 0 }, 20, { speedNorm: 0.4 });
  const glyphs = all(sim).filter((s) => s.kind === 'glyph').sort((a, b) => a.id - b.id);
  assert.ok(glyphs.length > 3, 'some letters');
  const written = glyphs.map((g) => g.char).join('');
  const phrases = PHRASES.map((p) => p.replace(/ /g, ''));
  assert.ok(phrases.some((p) => written.includes(p)), `a whole phrase in "${written}"`);
  assert.ok(all(sim).some((s) => s.kind === 'square'), 'shapes too');
  assert.equal(sim.phrase === null || sim.phrase.at < sim.phrase.text.length, true);
});

test('alone (entry 124): a click scatters symbols among the shapes; stray numbers and symbols turn up', () => {
  const sim = plain(2);
  let marks = 0;
  for (let i = 0; i < 30; i++) {
    const before = sim.count;
    sim.step(1 / 60, { x: i * 300, y: 0, speed: 0, speedNorm: 0, heading: 0, turn: 0 }, true);
    marks += all(sim).filter((s) => s.id > before && s.kind === 'glyph').length;
  }
  assert.ok(marks > 30 && marks < 30 * ALONE.burstCount, `${marks} symbols in 30 clicks`);
  for (const s of all(sim)) if (s.kind === 'glyph') assert.ok(SYMBOLS.includes(s.char));
  const walker = plain(9);
  glide(walker, { x: 0, y: 0 }, 60, { speedNorm: 0.4 });
  const stray = all(walker).filter((s) => s.kind === 'glyph').length / walker.count;
  assert.ok(stray > 0.01 && stray < 0.06, `stray share ${stray.toFixed(3)}`);
});

test('alone (entry 124): a lifted pen moves without drawing, and draws on from where it is', () => {
  const sim = plain(1);
  glide(sim, { x: 0, y: 0 }, 1, { speedNorm: 0.4 });
  const n = sim.count;
  sim.lift(5000, 5000);
  assert.equal(sim.count, n);
  glide(sim, { x: 5000, y: 5000 }, 0.5, { speedNorm: 0.4 });
  const after = all(sim).filter((s) => s.id > n);
  assert.ok(after.length > 0 && after.every((s) => s.x >= 5000), 'no line drawn across the gap');
});

test('alone (entry 124): the drawing keeps its bounds, and the song grows with it', () => {
  const sim = plain(1);
  assert.equal(sim.bounds, null);
  glide(sim, { x: 0, y: 0 }, 2, { speedNorm: 0.5, heading: 0.5 });
  for (const s of all(sim)) {
    assert.ok(s.x >= sim.bounds.x0 && s.x <= sim.bounds.x1 && s.y >= sim.bounds.y0 && s.y <= sim.bounds.y1);
  }
  assert.equal(layersFor(0), 0);
  assert.equal(layersFor(5000), 5);
  for (let n = 0; n < 3000; n += 7) assert.ok(layersFor(n + 7) >= layersFor(n));
});
