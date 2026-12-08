// ORIGIN's opening (roadmap milestone 2, revised 2026-12-03): fog of war, the steps in order, the calm world.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim } from '../dist/stages/origin/OriginSim.js';
import { Opening } from '../dist/stages/origin/Opening.js';
import { OPENING } from '../dist/stages/origin/OriginConfig.js';

const VIEW = { x: 0, y: 0, halfW: 640, halfH: 400 };
function setup(seed = 7) {
  const sim = new OriginSim(0, 0, seed);
  sim.resize(1280, 800, 0.8);
  sim.reset(0, 0);
  return { sim, opening: new Opening(sim) };
}
function frame(sim, opening, x, y, holding = false) {
  sim.holding = holding;
  sim.step(1 / 60, { x, y, vx: 0, vy: 0, speedNorm: 0, heading: 0 });
  opening.update(1 / 60, sim.drainEvents(), VIEW);
}
/** Where a (very direct) player goes at each step; null = stay. */
function goal(sim, o) {
  if (o.step === 'food') return sim.nutrients[0] ?? null;
  if (o.step === 'prey') return sim.enemies.find((e) => !e.dying) ?? null;
  if (o.step === 'kill') return o.hunter;
  if (o.step === 'antidote') {
    const shard = sim.enemies.find((e) => e.shardGroup > 0 && !e.dying);
    if (shard) return shard;
    return o.cure && Math.hypot(o.cure.x - sim.main.x, o.cure.y - sim.main.y) > o.cure.radius + sim.main.radius * 3 ? o.cure : null;
  }
  // A player stops beside the carrier while the duplicate strips it (ramming it pushes it away).
  if (o.step === 'carrier') return o.carrier && Math.hypot(o.carrier.x - sim.main.x, o.carrier.y - sim.main.y) > o.carrier.radius + sim.main.radius * 3 ? o.carrier : null;
  return null;
}
function play(sim, o, seconds = 90, until = 'done') {
  const seen = [o.step];
  let x = sim.main.x;
  let y = sim.main.y;
  for (let i = 0; i < seconds * 60 && o.step !== until; i++) {
    const g = goal(sim, o);
    if (g) {
      const d = Math.hypot(g.x - x, g.y - y);
      const len = Math.min(d, 6);
      if (d > 0) {
        x += ((g.x - x) / d) * len;
        y += ((g.y - y) / d) * len;
      }
    }
    frame(sim, o, x, y, o.step === 'hold');
    if (seen.at(-1) !== o.step) seen.push(o.step);
  }
  return seen;
}

test('the opening runs through every step in order, then the fog clears and the map opens', () => {
  const { sim, opening } = setup();
  const seen = play(sim, opening);
  assert.deepEqual(seen, ['food', 'prey', 'first', 'hunter', 'kill', 'second', 'toxic', 'antidote', 'carrier', 'hold', 'done']);
  assert.equal(sim.calm, false, 'the world spawns again');
  assert.equal(sim.level, 1, 'the hold reorganized once');
  for (let i = 0; i < 60 * 4; i++) frame(sim, opening, sim.main.x, sim.main.y);
  assert.equal(opening.fog, 0);
  assert.equal(opening.white, 0);
});

test('it works the same for other seeds', () => {
  for (const seed of [1, 2, 3, 99]) {
    const { sim, opening } = setup(seed);
    assert.equal(play(sim, opening).at(-1), 'done', `seed ${seed}`);
  }
});

test('the hunter eats your duplicate, then leaves you alone, and you can eat it', () => {
  const { sim, opening } = setup();
  play(sim, opening, 60, 'kill');
  assert.equal(opening.step, 'kill');
  assert.equal(sim.duplicateCount, 0);
  const h = opening.hunter;
  const x0 = h.x;
  const y0 = h.y;
  for (let i = 0; i < 60; i++) frame(sim, opening, sim.main.x, sim.main.y);
  assert.ok(Math.hypot(h.x - x0, h.y - y0) < 80, 'no longer hunting');
  for (let i = 0; i < 60 * 2; i++) frame(sim, opening, sim.main.x, sim.main.y);
  assert.ok(sim.main.radius >= h.radius * sim.config.eatRatio, 'small enough to eat');
});

test('a new duplicate pops out a moment after you eat the hunter', () => {
  const { sim, opening } = setup();
  play(sim, opening, 60, 'second');
  let frames = 0;
  while (opening.step === 'second' && frames < 600) {
    frame(sim, opening, sim.main.x, sim.main.y);
    frames++;
  }
  assert.equal(sim.duplicateCount, 1);
  assert.ok(frames / 60 >= OPENING.popDelay - 0.05, `after a delay (${(frames / 60).toFixed(2)} s)`);
});

test('the carrier is a real carrier: the duplicate strips it, and your cells turn from white', () => {
  const { sim, opening } = setup();
  play(sim, opening, 80, 'carrier');
  for (let i = 0; i < 60 * (OPENING.pause + 1) && !opening.carrier; i++) frame(sim, opening, sim.main.x, sim.main.y);
  assert.equal(opening.carrier.kind, 'carrier');
  assert.equal(opening.white, 1);
  play(sim, opening, 40, 'hold');
  assert.equal(opening.step, 'hold');
  assert.ok(sim.duplicateCount >= 1, 'the duplicate survived');
  assert.ok(sim.cells.every((c) => c.mutation === null && c.lookSeed === null), 'the duplicates it gives are normal ones');
  for (let i = 0; i < 60 * 2; i++) frame(sim, opening, sim.main.x, sim.main.y);
  assert.equal(opening.white, 0, 'blue');
});

test('while it runs the world is calm and you see a little further with each step', () => {
  const { sim, opening } = setup();
  for (let i = 0; i < 60 * 20; i++) frame(sim, opening, 0, 0);
  assert.equal(opening.step, 'food');
  assert.equal(sim.nutrients.length, 1);
  assert.equal(sim.enemies.length, 0);
  const first = opening.sight;
  play(sim, opening, 30, 'hunter');
  for (let i = 0; i < 60 * 2; i++) frame(sim, opening, sim.main.x, sim.main.y);
  assert.ok(opening.sight > first + 0.3, `${first} -> ${opening.sight}`);
  assert.ok(opening.fog === 1);
});

test('things appear out in the fog, beyond what you can see', () => {
  const { sim, opening } = setup();
  for (let i = 0; i < 60 * 2; i++) frame(sim, opening, 0, 0);
  const n = sim.nutrients[0];
  const half = Math.min(VIEW.halfW, VIEW.halfH);
  assert.ok(Math.hypot(n.x, n.y) > opening.sight * half);
});

test('skipping goes straight to the full game', () => {
  const { sim, opening } = setup();
  opening.skip();
  assert.equal(opening.running, false);
  assert.equal(sim.calm, false);
  assert.equal(opening.fog, 0);
  assert.equal(opening.white, 0);
});

test('you cannot eat the hunter until it has taken your duplicate; then it shrinks and you can', () => {
  const { sim, opening } = setup();
  play(sim, opening, 60, 'hunter');
  while (!opening.hunter) frame(sim, opening, sim.main.x, sim.main.y);
  const h = opening.hunter;
  // Ram it: it does not die.
  for (let i = 0; i < 30 && opening.step === 'hunter'; i++) frame(sim, opening, h.x, h.y);
  assert.ok(!h.dying || sim.duplicateCount === 0);
  assert.ok(sim.main.radius < h.radius * sim.config.eatRatio, 'too big to eat while hunting');
  play(sim, opening, 30, 'kill');
  for (let i = 0; i < 60 * 2; i++) frame(sim, opening, sim.main.x + 300, sim.main.y);
  assert.ok(sim.main.radius >= h.radius * sim.config.eatRatio, 'small enough now');
});

test('at the end the sight opens to the whole screen, then the fog is gone', () => {
  const { sim, opening } = setup();
  play(sim, opening);
  for (let i = 0; i < 60 * 4; i++) frame(sim, opening, sim.main.x, sim.main.y);
  assert.ok(opening.sight > 2.6);
  assert.equal(opening.fog, 0);
});

test('a toxic cell poisons your duplicate, then the antidote cures it', () => {
  for (const seed of [7, 1, 2, 3, 99]) {
    const { sim, opening } = setup(seed);
    play(sim, opening, 80, 'antidote');
    assert.equal(opening.step, 'antidote', `seed ${seed}`);
    assert.equal(sim.cells.filter((c) => c.mutation?.toxic).length, 1);
    play(sim, opening, 60, 'carrier');
    assert.equal(opening.step, 'carrier', `seed ${seed}: cured`);
    assert.ok(sim.duplicateCount >= 1);
    assert.ok(sim.cells.every((c) => !c.mutation));
  }
});

test('you are held still only while a hunter or a toxic cell comes, and each step says what to do', () => {
  const { sim, opening } = setup();
  const said = new Map();
  let x = sim.main.x;
  let y = sim.main.y;
  for (let i = 0; i < 90 * 60 && opening.step !== 'done'; i++) {
    const g = goal(sim, opening);
    if (g) {
      const d = Math.hypot(g.x - x, g.y - y);
      if (d > 0) {
        x += ((g.x - x) / d) * Math.min(d, 6);
        y += ((g.y - y) / d) * Math.min(d, 6);
      }
    }
    frame(sim, opening, x, y, opening.step === 'hold');
    if (opening.held) assert.ok(opening.step === 'hunter' || opening.step === 'toxic');
    const guide = opening.guide();
    if (guide) said.set(opening.step, (said.get(opening.step) ?? new Set()).add(guide.words));
  }
  for (const step of ['food', 'prey', 'hunter', 'kill', 'toxic', 'antidote', 'carrier', 'hold']) assert.ok(said.has(step), step);
});

test('skipping with a poisoned duplicate cures it', () => {
  const { sim, opening } = setup();
  play(sim, opening, 80, 'antidote');
  opening.skip();
  assert.ok(sim.cells.every((c) => !c.mutation?.toxic));
});

test('after the opening you are the starting size, as in the lab (owner 2026-12-08)', () => {
  const { sim, opening } = setup();
  const start = sim.cellMass(sim.main);
  play(sim, opening);
  assert.ok(Math.abs(sim.cellMass(sim.main) - start) < 1, `${sim.cellMass(sim.main)} vs ${start}`);
  assert.equal(sim.era, 0);
});
