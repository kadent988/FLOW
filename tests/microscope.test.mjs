// ORIGIN's microscope zoom before the opening (owner 2026-12-04, log entry 108).
import test from 'node:test';
import assert from 'node:assert/strict';
import { Microscope, MICROSCOPE } from '../dist/stages/origin/Microscope.js';
import { INNER, SCENES } from '../dist/stages/origin/MicroscopeShaders.js';
import { HOLD_PROMPT, holdGesture } from '../dist/stages/origin/HoldPrompt.js';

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

test('only a fresh press hurries it: the press that started the game, still held, does not', () => {
  const m = new Microscope(3);
  m.button(true);
  m.update(0.1);
  m.button(true);
  assert.ok(m.t < 1);
  m.button(false);
  m.button(true);
  assert.ok(m.t >= MICROSCOPE.zoom);
});

test('the zoom only ever goes in, through every layer', () => {
  const m = new Microscope(3);
  let last = m.zoomAt(0);
  assert.ok(Math.abs(last) < 1e-9);
  for (let i = 1; i <= 1000; i++) {
    const z = m.zoomAt(i / 1000);
    assert.ok(z > last, `at ${i}`);
    last = z;
  }
  assert.equal(SCENES.length, INNER.length + 1);
  const size = Math.exp(last) * INNER.reduce((a, b) => a * b, 1);
  assert.ok(size * 0.35 > Math.hypot(21 / 9, 1) / 2, 'the last cell\'s black fills even a very wide screen');
});

test('the hold sign: the button goes down, the ring fills while it stays down, then it lets go', () => {
  assert.equal(holdGesture(0).down, 0);
  const mid = holdGesture(HOLD_PROMPT.press + HOLD_PROMPT.fill / 2);
  assert.equal(mid.down, 1);
  assert.ok(Math.abs(mid.ring - 0.5) < 1e-9);
  const rest = holdGesture(HOLD_PROMPT.period - 0.01);
  assert.equal(rest.down, 0);
  assert.equal(rest.glow, 0);
  assert.deepEqual(holdGesture(0.5 + HOLD_PROMPT.period * 3).down, holdGesture(0.5).down);
});
