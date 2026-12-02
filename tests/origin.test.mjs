// Tests for ORIGIN's rules (OriginSim). Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim } from '../dist/stages/origin/OriginSim.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
/** No nutrients spawn on their own, so tests place them by hand. Group fusing is off unless a test wants it. */
const QUIET = { nutrientDensity: 0, nutrientsPerLevel: 0, firstFuseCells: 999, readyCells: 999, autoFuseDelay: 1e9, capFuseDelay: 1e9 };

function makeSim(config = {}, seed = 1) {
  const s = new OriginSim(1000, 1000, seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  return s;
}
function run(s, seconds, main = MAIN) {
  const frames = Math.round(seconds * 60);
  for (let i = 0; i < frames; i++) s.step(1 / 60, main);
}
const nutrientAt = (s, x, y) => s.nutrients.push({ x, y, vx: 0, vy: 0, phase: 0 });
const extras = (s) => s.cells.filter((c) => !c.isMain && c.state !== 'dying');

test('a cell absorbs a nutrient it touches and grows', () => {
  const s = makeSim();
  nutrientAt(s, 500, 500);
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.equal(s.nutrients.length, 0);
  assert.ok(Math.abs(s.main.growth - 1 / 6) < 1e-9, `growth ${s.main.growth}`);
  assert.ok(s.drainEvents().some((e) => e.type === 'eat'));
});

test('a full cell divides automatically into an extra cell', () => {
  const s = makeSim();
  for (let i = 0; i < 6; i++) nutrientAt(s, 500, 500);
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.equal(s.aliveCount, 2);
  assert.equal(s.main.growth, 0);
  assert.ok(s.drainEvents().some((e) => e.type === 'divide'));
});

test('extra cells can divide too, and the group cannot exceed the cell cap', () => {
  const s = makeSim({ maxCells: 4 });
  s.spawnExtra(800, 500); // far from the main cell so it eats its own nutrients
  for (let i = 0; i < 30; i++) nutrientAt(s, 500, 500);
  for (let i = 0; i < 30; i++) nutrientAt(s, 800, 500);
  run(s, 2);
  assert.ok(s.cells.some((c) => !c.isMain && c.id > 1), 'the extra cell divided too');
  assert.equal(s.aliveCount, 4);
  assert.ok(s.main.growth <= 1);
});

test('no hunger in the first cycle', () => {
  const s = makeSim();
  const c = s.spawnExtra(520, 500);
  run(s, 200);
  assert.equal(c.hunger, 0);
  assert.equal(c.state, 'follow');
});

test('hunger grows from the second cycle, and a hungry cell starts to drift', () => {
  const s = makeSim();
  s.level = 1;
  const c = s.spawnExtra(520, 500);
  run(s, 35);
  assert.ok(c.hunger > 0.45 && c.hunger < 0.56, `hunger ${c.hunger.toFixed(2)} after 35 s`);
  run(s, 10);
  assert.equal(c.state, 'forage');
});

test('a foraging cell eats, is relieved, and rejoins the group', () => {
  const s = makeSim();
  s.level = 1;
  const c = s.spawnExtra(700, 500);
  c.hunger = 0.7;
  c.state = 'forage';
  nutrientAt(s, 850, 500);
  run(s, 3);
  assert.equal(s.nutrients.length, 0, 'it reached the nutrient');
  assert.ok(c.hunger < 0.25, `hunger ${c.hunger.toFixed(2)}`);
  assert.equal(c.state, 'follow');
  run(s, 6);
  assert.ok(Math.hypot(c.x - MAIN.x, c.y - MAIN.y) < 250, 'back near the group');
});

test('a cell that finds no food starves and is lost', () => {
  const s = makeSim();
  s.level = 1;
  const c = s.spawnExtra(600, 500);
  c.hunger = 0.9;
  c.state = 'forage';
  s.drainEvents();
  run(s, 20);
  assert.ok(s.drainEvents().some((e) => e.type === 'starve'));
  assert.equal(s.aliveCount, 1);
  assert.ok(!s.cells.includes(c), 'removed after fading');
});

test('the main cell never gets hungry', () => {
  const s = makeSim();
  s.level = 4;
  run(s, 500);
  assert.equal(s.main.hunger, 0);
  assert.equal(s.aliveCount, 1);
});

test('hunger speeds up at higher levels', () => {
  const a = makeSim();
  a.level = 1;
  const ca = a.spawnExtra(520, 500);
  const b = makeSim();
  b.level = 3;
  const cb = b.spawnExtra(520, 500);
  run(a, 20);
  run(b, 20);
  assert.ok(cb.hunger > ca.hunger * 1.4, `level 3 ${cb.hunger.toFixed(2)} vs level 1 ${ca.hunger.toFixed(2)}`);
});

test('clicking reorganizes: the group fuses into one bigger cell and progress is banked', () => {
  const s = makeSim();
  for (let i = 0; i < 5; i++) s.spawnExtra(480 + i * 10, 520);
  assert.equal(s.aliveCount, 6);
  const before = s.main.radius;
  s.drainEvents();
  assert.equal(s.requestFuse(), true);
  run(s, 1.2);
  assert.equal(s.cells.length, 1);
  assert.equal(s.level, 1);
  assert.equal(s.banked, 9, '6 cells x (1 + 0.1 x 5) = 9');
  assert.equal(s.phase, 'playing');
  const fused = s.drainEvents().find((e) => e.type === 'fuse');
  assert.ok(fused && fused.count === 6 && fused.value === 9 && fused.final === false);
  run(s, 1);
  assert.ok(s.main.radius > before, 'the reorganized cell is bigger');
});

test('cannot reorganize a single cell', () => {
  const s = makeSim();
  assert.equal(s.requestFuse(), false);
});

test('more cells fused banks more progress (the reason to wait)', () => {
  const small = makeSim();
  small.spawnExtra(520, 500);
  small.requestFuse();
  run(small, 1.2);
  const big = makeSim();
  for (let i = 0; i < 8; i++) big.spawnExtra(480 + i * 8, 520);
  big.requestFuse();
  run(big, 1.2);
  assert.ok(big.banked > small.banked * 3, `${big.banked} vs ${small.banked}`);
});

test('the first reorganization is automatic', () => {
  const s = makeSim({ firstFuseCells: 4 });
  for (let i = 0; i < 3; i++) s.spawnExtra(480 + i * 10, 520);
  s.drainEvents();
  s.step(1 / 60, MAIN);
  const events = s.drainEvents();
  assert.ok(events.some((e) => e.type === 'fuseStart' && e.auto === true));
  run(s, 1.2);
  assert.equal(s.level, 1);
});

test('the group shows a ready cue, and a slow fallback fuses it if the player never clicks', () => {
  const s = makeSim({ readyCells: 3, autoFuseDelay: 5 });
  s.spawnExtra(480, 520);
  s.spawnExtra(520, 520);
  s.drainEvents();
  run(s, 1);
  assert.equal(s.groupReady, true);
  assert.equal(s.drainEvents().filter((e) => e.type === 'ready').length, 1);
  assert.equal(s.level, 0);
  run(s, 5);
  assert.equal(s.level, 1, 'fell back to an automatic reorganization');
});

test('reaching the goal on a reorganization completes ORIGIN', () => {
  const s = makeSim({ goal: 6 });
  for (let i = 0; i < 5; i++) s.spawnExtra(480 + i * 10, 520);
  s.drainEvents();
  s.requestFuse();
  run(s, 1.2);
  assert.equal(s.phase, 'complete');
  assert.ok(s.drainEvents().some((e) => e.type === 'fuse' && e.final === true));
  assert.equal(s.requestFuse(), false);
});

test('followers trail behind and stretch out when the group moves fast', () => {
  const still = makeSim();
  const fast = makeSim();
  for (const s of [still, fast]) for (let i = 0; i < 6; i++) s.spawnExtra(500, 500);
  run(still, 3, { ...MAIN, speedNorm: 0, heading: 0 });
  run(fast, 3, { ...MAIN, speedNorm: 1, heading: 0 });
  const mean = (s) => extras(s).reduce((t, c) => t + (c.x - MAIN.x), 0) / extras(s).length;
  assert.ok(mean(fast) < mean(still) - 20, `fast ${mean(fast).toFixed(0)} vs still ${mean(still).toFixed(0)}`);
});

test('cells do not pile on top of each other', () => {
  const s = makeSim();
  for (let i = 0; i < 9; i++) s.spawnExtra(500, 500);
  run(s, 4);
  const alive = s.cells.filter((c) => c.state !== 'dying');
  let worst = Infinity;
  for (let i = 0; i < alive.length; i++)
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i];
      const b = alive[j];
      worst = Math.min(worst, Math.hypot(a.x - b.x, a.y - b.y) / (a.radius + b.radius));
    }
  assert.ok(worst > 0.7, `closest pair at ${worst.toFixed(2)} of touching distance`);
});

test('nutrients respawn up to the target count', () => {
  const s = new OriginSim(1000, 1000, 3, { nutrientDensity: 15, nutrientsPerLevel: 0 });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  const target = s.nutrients.length;
  assert.equal(target, 15);
  s.nutrients.length = 5;
  run(s, 10);
  assert.equal(s.nutrients.length, target);
});

test('same seed gives the same world; a different seed does not', () => {
  const make = (seed) => {
    const s = new OriginSim(1000, 1000, seed);
    s.resize(1000, 1000, 1);
    run(s, 3);
    return s.nutrients.map((n) => `${n.x.toFixed(3)},${n.y.toFixed(3)}`).join(';');
  };
  assert.equal(make(7), make(7));
  assert.notEqual(make(7), make(8));
});

test('the stage scales with screen size', () => {
  const small = new OriginSim(1000, 1000, 1);
  small.resize(1000, 1000, 1);
  small.step(1 / 60, MAIN);
  const big = new OriginSim(2000, 2000, 1);
  big.resize(2000, 2000, 2);
  big.step(1 / 60, { ...MAIN, x: 1000, y: 1000 });
  for (let i = 0; i < 60; i++) {
    small.step(1 / 60, MAIN);
    big.step(1 / 60, { ...MAIN, x: 1000, y: 1000 });
  }
  assert.ok(Math.abs(big.main.radius - small.main.radius * 2) < 0.5);
  assert.equal(big.nutrients.length, small.nutrients.length, 'same nutrient count on the same screen shape');
});
