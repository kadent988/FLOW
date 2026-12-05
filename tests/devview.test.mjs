// The dev view (log entry 120): mass is radius squared, and the nearest-target hit test. Pure, so
// tested without a canvas.
import test from 'node:test';
import assert from 'node:assert/strict';
import { massOf } from '../dist/stages/origin/OriginSim.js';
import { nearestTarget } from '../dist/stages/origin/DevView.js';

test('mass is radius squared', () => {
  assert.equal(massOf(3), 9);
  assert.equal(massOf(0), 0);
  assert.ok(Math.abs(massOf(2.5) - 6.25) < 1e-9);
});

test('nearestTarget picks whichever body the cursor is over, and gives small bodies a minimum touch radius', () => {
  const targets = [
    { x: 0, y: 0, r: 10, mass: 1, info: () => ({ title: 'a', lines: [] }) },
    { x: 100, y: 0, r: 5, mass: 2, info: () => ({ title: 'b', lines: [] }) },
    // A tiny body (a bit of food): smaller than the slack, so it is still easy to point at.
    { x: 50, y: 0, r: 2, mass: 0.1, info: () => ({ title: 'c', lines: [] }) },
  ];
  assert.equal(nearestTarget(targets, 0, 0, 10)?.info().title, 'a', 'dead centre of the first');
  assert.equal(nearestTarget(targets, 102, 2, 10)?.info().title, 'b', 'inside the second, off-centre');
  assert.equal(nearestTarget(targets, 9, 0, 10)?.info().title, 'a', 'just inside the first body\'s own edge');
  assert.equal(nearestTarget(targets, 55, 0, 10)?.info().title, 'c', 'near the tiny body, inside its minimum touch radius');
  assert.equal(nearestTarget(targets, 70, 0, 10), null, 'far from every body: nothing');
  assert.equal(nearestTarget([], 0, 0), null, 'no targets: nothing');
});
