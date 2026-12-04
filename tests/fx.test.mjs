// ORIGIN's small shapes as lists of numbers for the GPU (FxBatch): positions, limits, wakes.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Fx, FX, FX_MAX, FX_STRIDE, WAKE_STRIDE } from '../dist/stages/origin/FxBatch.js';

const RED = [255, 0, 0];
const row = (b, i) => [...b.data.slice(i * FX_STRIDE, (i + 1) * FX_STRIDE)];
const near = (a, b, eps = 1e-4) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);

test('shapes are stored relative to the camera, so they stay exact far from the start', () => {
  const fx = new Fx();
  fx.begin(1e7, -1e7);
  fx.over.disc(1e7 + 0.25, -1e7 - 3, 5, RED, 0.5);
  const [x, y, dx, dy, half, kind, , , r, g, b, a] = row(fx.over, 0);
  assert.deepEqual([x, y, dx, dy, half, kind], [0.25, -3, 5, 0, 5, FX.disc]);
  assert.deepEqual([r, g, b, a], [1, 0, 0, 0.5]);
});

test('a line reaches half its width past both ends; a drop is round at its head and drawn out behind', () => {
  const fx = new Fx();
  fx.begin(0, 0);
  fx.under.line(0, 0, 10, 0, 4, RED, 1);
  let [x, , dx, , half] = row(fx.under, 0);
  near(x, 5);
  near(dx, 7);
  near(half, 2);
  fx.under.drop(100, 0, 500, 0, 2, RED);
  [x, , dx, , half] = row(fx.under, 1);
  near(x + dx, 102); // the head: its centre is where the drop is
  assert.ok(x - dx < 98, 'a tail behind it');
  near(half, 2);
});

test('invisible shapes are left out, a full list takes no more, and a new frame starts empty', () => {
  const fx = new Fx();
  fx.begin(0, 0);
  fx.over.disc(0, 0, 5, RED, 0);
  fx.over.ring(0, 0, 20, 2, 1, RED, 3);
  assert.equal(fx.over.count, 0);
  for (let i = 0; i < FX_MAX + 50; i++) fx.over.disc(i, 0, 1, RED, 1);
  assert.equal(fx.over.count, FX_MAX);
  fx.begin(0, 0);
  assert.equal(fx.over.count, 0);
});

test("a ring's radius, width and age survive being packed two to a number", () => {
  const fx = new Fx();
  fx.begin(0, 0);
  fx.over.ring(0, 0, 100, 4, 0.25, RED, 1234);
  const d = row(fx.over, 0);
  near((d[6] % 1) * d[2], 4, 0.05);
  near((Math.floor(d[6]) / 1000) * d[2], 100, 0.1);
  near(d[7] % 1, 0.25, 1e-3);
});

test('a wake narrows to a point at its old end, its pieces join, and a still cell has none', () => {
  const fx = new Fx();
  fx.begin(0, 0);
  const pts = Array.from({ length: 10 }, (_, i) => ({ x: i * 10, y: 0 }));
  fx.wakes.add(pts, 20, 0.3, RED, 0, 0);
  assert.equal(fx.wakes.count, 9);
  const at = (i, k) => fx.wakes.data[i * WAKE_STRIDE + k];
  near(at(0, 5), 0);
  near(at(8, 7), 20 * 0.78);
  near(at(8, 12), 0.3);
  for (let i = 0; i < 8; i++) for (const k of [0, 1]) {
    near(at(i, 2 + k), at(i + 1, k));
    near(at(i, 6 + k), at(i + 1, 4 + k));
  }
  fx.wakes.add(pts.map(() => ({ x: 5, y: 5 })), 20, 0.3, RED, 0, 0);
  assert.equal(fx.wakes.count, 9);
});
