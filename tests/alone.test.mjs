// ALONE (owner 2026-12-08): random shapes trailed round the cursor; random colour, a click changes it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALONE, AloneSim, SHAPE_KINDS, chunkKey, chunkOf, hsl, layersFor } from '../dist/stages/alone/AloneSim.js';

/** Move in a straight line at `speedNorm` (of a top speed of 1000 units/s) for `seconds`. */
function glide(sim, from, seconds, { speedNorm = 0.4, heading = 0, dt = 1 / 60 } = {}) {
  const speed = speedNorm * 1000;
  let x = from.x;
  let y = from.y;
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    x += Math.cos(heading) * speed * dt;
    y += Math.sin(heading) * speed * dt;
    sim.step(dt, { x, y, speed, speedNorm, heading, turn: 0 });
  }
  return { x, y };
}
const all = (sim) => [...sim.chunks.values()].flat();

test('alone: standing still leaves nothing', () => {
  const sim = new AloneSim(1);
  for (let i = 0; i < 120; i++) sim.step(1 / 60, { x: 0, y: 0, speed: 0, speedNorm: 0, heading: 0, turn: 0 });
  assert.equal(sim.count, 0);
});

test('alone: moving scatters shapes round the path, within reach of where you were', () => {
  const sim = new AloneSim(2);
  glide(sim, { x: 0, y: 0 }, 2, { speedNorm: 0.5 });
  const drops = Math.floor(sim.travelled / ALONE.spacing);
  assert.ok(sim.count >= drops * ALONE.perDropSlow * 0.5, `${sim.count} shapes for ${drops} drops`);
  const maxReach = ALONE.reach + ALONE.reachFast;
  for (const s of all(sim)) {
    assert.ok(Math.hypot(s.x - s.fromX, s.y - s.fromY) <= maxReach + 1e-9, 'lands near the pen');
    assert.equal(s.fromY, 0, 'flies out from the path');
  }
});

test('alone: faster movement lays more shapes per distance and spreads them wider', () => {
  const slow = new AloneSim(3);
  glide(slow, { x: 0, y: 0 }, 4, { speedNorm: 0.1 });
  const fast = new AloneSim(3);
  glide(fast, { x: 0, y: 0 }, 0.4, { speedNorm: 1 });
  assert.ok(fast.count / fast.travelled > slow.count / slow.travelled);
});

test('alone: shapes come in random kinds and sizes', () => {
  const sim = new AloneSim(4);
  glide(sim, { x: 0, y: 0 }, 3, { speedNorm: 0.6 });
  const kinds = new Set(all(sim).map((s) => s.kind));
  assert.equal(kinds.size, SHAPE_KINDS.length, 'every kind turns up');
  const sizes = all(sim).map((s) => s.r);
  assert.ok(Math.min(...sizes) >= ALONE.sizeMin && Math.max(...sizes) <= ALONE.sizeMax);
  assert.ok(Math.max(...sizes) - Math.min(...sizes) > (ALONE.sizeMax - ALONE.sizeMin) * 0.6, 'a wide range');
});

test('alone: the colour is random at the start and a click moves it well round the wheel', () => {
  const hues = new Set([1, 2, 3, 4, 5].map((s) => Math.round(new AloneSim(s).hue)));
  assert.ok(hues.size >= 4, 'different seeds start on different colours');
  const sim = new AloneSim(9);
  for (let i = 0; i < 20; i++) {
    const before = sim.hue;
    const after = sim.recolour();
    const d = Math.abs(((after - before + 540) % 360) - 180);
    assert.ok(d >= ALONE.hueStepMin - 1e-9, `step ${d.toFixed(1)}`);
  }
});

test('alone: hsl gives the expected corners', () => {
  assert.deepEqual(hsl(0, 100, 50), [255, 0, 0]);
  assert.deepEqual(hsl(120, 100, 50), [0, 255, 0]);
  assert.deepEqual(hsl(240, 100, 50), [0, 0, 255]);
  assert.deepEqual(hsl(0, 0, 100), [255, 255, 255]);
});

test('alone: the trace is permanent and kept by chunk; a lifted pen lays nothing', () => {
  const sim = new AloneSim(5);
  glide(sim, { x: 0, y: 0 }, 1);
  const n = sim.count;
  sim.lift(9000, 9000);
  sim.step(1 / 60, { x: 9000, y: 9000, speed: 0, speedNorm: 0, heading: 0, turn: 0 });
  assert.equal(sim.count, n);
  for (const [key, list] of sim.chunks) for (const s of list) assert.equal(chunkKey(chunkOf(s.x), chunkOf(s.y)), key);
});

test('alone: the same seed lays the same drawing', () => {
  const run = () => {
    const sim = new AloneSim(7);
    glide(sim, { x: 0, y: 0 }, 1.5, { speedNorm: 0.7, heading: 0.4 });
    return all(sim).map((s) => `${s.kind},${s.x.toFixed(3)},${s.r.toFixed(3)}`).join(';');
  };
  assert.equal(run(), run());
});

test('alone: the song grows with the drawing, then thins over a long session', () => {
  assert.equal(layersFor(0), 0);
  assert.equal(layersFor(99999), 5);
  assert.equal(layersFor(99999, ALONE.thinStart), 5);
  assert.ok(layersFor(99999, ALONE.thinStart + ALONE.thinStep * 2.5) < 5);
  assert.equal(layersFor(99999, 99999), 0);
});
