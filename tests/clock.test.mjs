import test from 'node:test';
import assert from 'node:assert/strict';
import { FrameClock } from '../dist/core/rendering/FrameClock.js';

test('jittery frame times become even steps, and no time is lost', () => {
  const c = new FrameClock();
  let real = 0;
  let game = 0;
  const steps = [];
  for (let i = 0; i < 600; i++) {
    const raw = 1 / 100 + (i % 2 ? 0.002 : -0.002);
    real += raw;
    const dt = c.step(raw);
    game += dt;
    if (i > 100) steps.push(dt);
  }
  assert.ok(Math.max(...steps) - Math.min(...steps) < 0.0012, 'jitter of 4 ms cut to about 1 ms or less');
  assert.ok(Math.abs(real - game) < 0.01, `drift ${real - game}`);
});

test('a hitch passes straight through, capped', () => {
  const c = new FrameClock(0.1);
  for (let i = 0; i < 50; i++) c.step(0.01);
  assert.ok(Math.abs(c.step(0.05) - 0.05) < 0.002);
  assert.ok(c.step(3) <= 0.11);
});

test('a change of refresh rate settles on the new one', () => {
  const c = new FrameClock();
  for (let i = 0; i < 50; i++) c.step(0.01);
  let dt = 0;
  for (let i = 0; i < 100; i++) dt = c.step(1 / 60);
  assert.ok(Math.abs(dt - 1 / 60) < 0.0005);
});
