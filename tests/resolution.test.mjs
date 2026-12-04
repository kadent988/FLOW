import test from 'node:test';
import assert from 'node:assert/strict';
import { ResolutionGovernor, RESOLUTION_STEPS } from '../dist/core/rendering/ResolutionGovernor.js';

const feed = (g, dt, seconds) => {
  let last = null;
  for (let t = 0; t < seconds; t += dt) { const r = g.frame(dt); if (r !== null) last = r; }
  return last;
};

test('smooth frames keep full resolution', () => {
  const g = new ResolutionGovernor();
  feed(g, 1 / 120, 20);
  assert.equal(g.scale, 1);
});

test('dropped frames lower the resolution step by step, down to the floor', () => {
  const g = new ResolutionGovernor();
  feed(g, 1 / 120, 3); // the screen can show 120 frames a second
  feed(g, 1 / 17, 30); // then the game only manages 17
  assert.equal(g.scale, RESOLUTION_STEPS[RESOLUTION_STEPS.length - 1]);
});

test('a slow 60 Hz-limited game is still lowered; a steady 60 on a 60 Hz screen is not', () => {
  const g = new ResolutionGovernor();
  feed(g, 1 / 30, 10);
  assert.ok(g.scale < 1);
  const h = new ResolutionGovernor();
  feed(h, 1 / 60, 20);
  assert.equal(h.scale, 1);
});

test('once there is room again, it climbs back up', () => {
  const g = new ResolutionGovernor();
  feed(g, 1 / 120, 3);
  feed(g, 1 / 40, 6);
  const low = g.scale;
  assert.ok(low < 1);
  feed(g, 1 / 120, 60);
  assert.ok(g.scale > low);
});

test('on a fast screen, 70+ frames a second keeps full resolution; below that it still steps down', () => {
  const g = new ResolutionGovernor();
  feed(g, 1 / 144, 3); // a 144 Hz screen
  feed(g, 1 / 80, 30); // the game runs at 80
  assert.equal(g.scale, 1);
  const h = new ResolutionGovernor();
  feed(h, 1 / 144, 3);
  feed(h, 1 / 50, 10);
  assert.ok(h.scale < 1);
});
