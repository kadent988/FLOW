// Tests for the end-of-ORIGIN cell-to-fish transition (timing and shape only; the look needs a human).
import test from 'node:test';
import assert from 'node:assert/strict';
import { FishTransition, fishPoints, FISH_DONE } from '../dist/stages/origin/FishTransition.js';

const W = 1600;
const H = 900;

test('the fish is made of a sensible number of cells and is wider than it is tall', () => {
  const pts = fishPoints();
  assert.ok(pts.length > 80 && pts.length < 300, `${pts.length} cells`);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const width = Math.max(...xs) - Math.min(...xs);
  const height = Math.max(...ys) - Math.min(...ys);
  assert.ok(width > height * 2, `fish ${width.toFixed(2)} wide, ${height.toFixed(2)} tall`);
  // Centred on the middle, with a tail at the back.
  assert.ok(Math.abs((Math.min(...xs) + Math.max(...xs)) / 2) < 0.05, 'centred');
  assert.ok(Math.min(...xs) < -1 && Math.max(...xs) > 1);
});

test('the final cell bursts out around its own position', () => {
  const f = new FishTransition();
  f.update(0.05);
  const dots = f.dots(800, 450, W, H, 20);
  for (const d of dots) assert.ok(Math.hypot(d.x - 800, d.y - 450) < 60, 'at the start the cells are still on the final cell');
  f.update(1.5);
  const spread = Math.max(...f.dots(800, 450, W, H, 20).map((d) => Math.hypot(d.x - 800, d.y - 450)));
  assert.ok(spread > 120, `the burst spreads to ${spread.toFixed(0)} px`);
});

test('by the end the cells have formed the fish around the centre of the screen', () => {
  const f = new FishTransition();
  for (let i = 0; i < Math.round(FISH_DONE * 60); i++) f.update(1 / 60);
  const dots = f.dots(800, 450, W, H, 6);
  const L = f.fishHalfLength(W);
  // Every cell is near its place in the fish (the tail sways a little).
  const pts = f.points;
  dots.forEach((d, i) => {
    const p = pts[i];
    const dist = Math.hypot(d.x - (800 + p.x * L), d.y - (450 + p.y * L));
    assert.ok(dist < L * 0.12, `cell ${i} is ${dist.toFixed(0)} px from its place (fish half-length ${L.toFixed(0)})`);
  });
  assert.equal(dots.filter((d) => d.eye).length, 1, 'one eye');
  assert.ok(L > W * 0.15 && L < W * 0.35, 'the fish is a good part of the screen');
});

test('the camera pulls far out, the old world dims, and the text appears only after the fish is formed', () => {
  const f = new FishTransition();
  assert.equal(f.zoomFactor(), 1);
  assert.equal(f.textAlpha, 0);
  let last = 1;
  for (let i = 0; i < 60 * 12; i++) {
    f.update(1 / 60);
    const z = f.zoomFactor();
    assert.ok(z <= last + 1e-12, 'the zoom only ever goes outward');
    last = z;
    if (f.t < FISH_DONE) assert.equal(f.textAlpha, 0, 'no text before the fish is formed');
  }
  assert.ok(last < 0.1, `final zoom factor ${last.toFixed(3)}`);
  assert.ok(f.dim > 0.4);
  assert.equal(f.textAlpha, 1);
});

test('the ending is repeatable', () => {
  const a = new FishTransition(5);
  const b = new FishTransition(5);
  a.update(2);
  b.update(2);
  assert.deepEqual(a.dots(100, 100, W, H, 10), b.dots(100, 100, W, H, 10));
});
