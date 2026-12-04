// ORIGIN's opening, "the haze" (roadmap milestone 2): the steps, the calm world, the haze lifting.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim } from '../dist/stages/origin/OriginSim.js';
import { Opening } from '../dist/stages/origin/Opening.js';
import { OPENING } from '../dist/stages/origin/OriginConfig.js';

const VIEW = { x: 0, y: 0, halfW: 640, halfH: 400 };
function setup() {
  const sim = new OriginSim(0, 0, 7);
  sim.resize(1280, 800, 0.8);
  sim.reset(0, 0);
  const opening = new Opening(sim);
  return { sim, opening };
}
/** One frame: the main cell sits at (x, y) (as if the player steered there); the opening reads the events. */
function frame(sim, opening, x, y, holding = false) {
  sim.holding = holding;
  sim.step(1 / 60, { x, y, vx: 0, vy: 0, speedNorm: 0, heading: 0 });
  opening.update(1 / 60, sim.drainEvents(), VIEW);
}
/** Where the player would go: the thing the current step is about. */
function goal(sim, opening) {
  if (opening.step === 'food') return sim.nutrients[0];
  if (opening.step === 'kin') return opening.kin;
  return sim.enemies.find((e) => !e.dying);
}
/** Play like a (very direct) player: glide toward each new thing; at the hold step, hold. Returns the steps seen. */
function play(sim, opening, seconds = 60) {
  const seen = [opening.step];
  let x = sim.main.x;
  let y = sim.main.y;
  for (let i = 0; i < seconds * 60 && opening.running; i++) {
    const g = goal(sim, opening);
    if (g && opening.step !== 'hold' && opening.step !== 'first') {
      const d = Math.hypot(g.x - x, g.y - y);
      const stepLen = Math.min(d, 8);
      if (d > 0) {
        x += ((g.x - x) / d) * stepLen;
        y += ((g.y - y) / d) * stepLen;
      }
    }
    frame(sim, opening, x, y, opening.step === 'hold');
    if (seen.at(-1) !== opening.step) seen.push(opening.step);
  }
  return seen;
}

test('the opening runs through every step, in order, and opens the map', () => {
  const { sim, opening } = setup();
  const seen = play(sim, opening);
  assert.deepEqual(seen, ['food', 'prey', 'first', 'hold', 'enemy', 'kin', 'done']);
  assert.equal(sim.calm, false, 'the world spawns again');
  assert.equal(sim.level, 1, 'the hold reorganized once');
});

test('while it runs the world is calm: nothing appears but what the opening places', () => {
  const { sim, opening } = setup();
  for (let i = 0; i < 60 * 20; i++) frame(sim, opening, 0, 0);
  assert.equal(opening.step, 'food', 'the player never moved');
  assert.equal(sim.nutrients.length, 1);
  assert.equal(sim.enemies.length, 0);
  assert.equal(sim.traps.length, 0);
});

test('the haze lifts a little with each step and is gone at the end', () => {
  const { sim, opening } = setup();
  assert.equal(opening.haze, 1);
  for (let i = 1; i < OPENING.haze.length; i++) assert.ok(OPENING.haze[i] < OPENING.haze[i - 1]);
  play(sim, opening);
  for (let i = 0; i < 60 * 8; i++) frame(sim, opening, sim.main.x, sim.main.y);
  assert.ok(opening.haze < 0.01, `haze ${opening.haze}`);
  assert.equal(opening.white, 0, 'the cells have their usual colours');
});

test('absorbing the prey makes the first duplicate', () => {
  const { sim, opening } = setup();
  let steps = 0;
  while (opening.step !== 'hold' && steps++ < 60 * 30) {
    const g = goal(sim, opening);
    frame(sim, opening, g && opening.step !== 'first' ? g.x : sim.main.x, g && opening.step !== 'first' ? g.y : sim.main.y);
  }
  assert.equal(opening.step, 'hold');
  assert.equal(sim.duplicateCount, 1);
});

test('the hold step waits for the hold: a ready pair that pulses together', () => {
  const { sim, opening } = setup();
  while (opening.step !== 'hold') {
    const g = goal(sim, opening);
    frame(sim, opening, g && opening.step !== 'first' ? g.x : sim.main.x, g && opening.step !== 'first' ? g.y : sim.main.y);
  }
  for (let i = 0; i < 60 * 10; i++) frame(sim, opening, sim.main.x, sim.main.y);
  assert.equal(opening.step, 'hold', 'nothing happens without holding');
  assert.ok(sim.groupReady);
  let held = 0;
  while (opening.step === 'hold' && held++ < 120) frame(sim, opening, sim.main.x, sim.main.y, true);
  assert.equal(opening.step, 'enemy');
  assert.ok(held < 90, `about a second of holding (${held} frames)`);
});

test('nothing the opening places can leave the screen', () => {
  const { sim, opening } = setup();
  let steps = 0;
  while (opening.step !== 'prey' || sim.enemies.length === 0) {
    const g = goal(sim, opening);
    frame(sim, opening, g ? g.x : 0, g ? g.y : 0);
    if (steps++ > 60 * 20) break;
  }
  // Chase the prey from the side it is on, so it runs for the edge.
  const prey = sim.enemies[0];
  for (let i = 0; i < 60 * 6; i++) frame(sim, opening, prey.x - Math.sign(prey.x || 1) * 40, prey.y);
  assert.ok(Math.abs(prey.x) <= VIEW.halfW && Math.abs(prey.y) <= VIEW.halfH);
});

test('skipping goes straight to the full game', () => {
  const { sim, opening } = setup();
  opening.skip();
  assert.equal(opening.running, false);
  assert.equal(sim.calm, false);
  assert.equal(opening.haze, 0);
  assert.equal(opening.white, 0);
});
