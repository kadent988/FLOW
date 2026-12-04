// ORIGIN's microscope zoom before the opening (owner 2026-12-04, log entry 108).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Microscope, MICROSCOPE } from '../dist/stages/origin/Microscope.js';

test('the microscope zooms in, fades to black, then pops exactly once', () => {
  const m = new Microscope(3);
  let pops = 0;
  let lastLight = 2;
  for (let t = 0; t < MICROSCOPE.zoom + MICROSCOPE.black + 1; t += 1 / 60) {
    m.update(1 / 60);
    if (m.popped) pops++;
    assert.ok(m.light <= lastLight + 1e-9, 'the light only ever fades');
    lastLight = m.light;
    if (m.t > MICROSCOPE.zoom) assert.equal(m.light, 0, 'black before the pop');
  }
  assert.equal(pops, 1);
  assert.ok(m.done);
});

test('a click hurries it into the dark, still before the pop', () => {
  const m = new Microscope(3);
  m.update(0.5);
  m.hurry();
  assert.equal(m.light, 0);
  assert.equal(m.done, false);
  let popped = false;
  for (let i = 0; i < 120 && !popped; i++) {
    m.update(1 / 60);
    popped = m.popped;
  }
  assert.ok(popped);
});
