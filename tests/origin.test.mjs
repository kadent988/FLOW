// Tests for ORIGIN's rules (OriginSim). Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim } from '../dist/stages/origin/OriginSim.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
/**
 * No nutrients spawn on their own, so tests place them by hand. Reorganizing never happens by itself,
 * and wanderers walk dead straight (wanderTurn 0) unless a test says otherwise.
 */
const QUIET = { nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0 };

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
/** Pretend the duplicates have absorbed enough for a reorganization. */
const fillMeter = (s) => {
  s.extraEaten = s.reorganizeNeed;
};

test('the main cell starts small, at a size between a fresh daughter and a full cell', () => {
  const s = makeSim();
  assert.ok(Math.abs(s.main.radius - 11.7) < 0.01, `radius ${s.main.radius}`);
});

test('a cell absorbs a nutrient it touches and grows', () => {
  const s = makeSim();
  nutrientAt(s, 500, 500);
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.equal(s.nutrients.length, 0);
  assert.ok(Math.abs(s.main.growth - (0.3 + 1 / 6)) < 1e-9, `growth ${s.main.growth}`);
  assert.ok(s.drainEvents().some((e) => e.type === 'eat'));
});

test('a full cell divides, and both cells end up half size', () => {
  const s = makeSim();
  s.main.growth = 0.5;
  for (let i = 0; i < 3; i++) nutrientAt(s, 500, 500); // 0.5 growth + 3/6 = full
  const fullRadius = 18;
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.equal(s.aliveCount, 2);
  assert.equal(s.main.growth, 0);
  assert.ok(s.drainEvents().some((e) => e.type === 'divide'));
  run(s, 1.5);
  const [a, b] = [s.main, extras(s)[0]];
  assert.ok(Math.abs(a.radius - fullRadius * 0.5) < 0.3, `main ${a.radius.toFixed(2)}`);
  assert.ok(Math.abs(b.radius - fullRadius * 0.5) < 0.3, `daughter ${b.radius.toFixed(2)}`);
});

test('a cell grows back to full size as it eats', () => {
  const s = makeSim();
  s.main.growth = 0;
  run(s, 1);
  const small = s.main.radius;
  for (let i = 0; i < 5; i++) nutrientAt(s, 500, 500);
  s.step(1 / 60, MAIN);
  run(s, 1);
  assert.ok(s.main.radius > small * 1.6, `${small.toFixed(1)} -> ${s.main.radius.toFixed(1)}`);
});

test('extra cells can divide too, and the group cannot exceed the cell cap', () => {
  const s = makeSim({ maxCells: 4 });
  s.spawnExtra(800, 500); // far from the main cell so it eats its own nutrients
  for (let i = 0; i < 30; i++) nutrientAt(s, 500, 500);
  for (let i = 0; i < 30; i++) nutrientAt(s, 800, 500);
  run(s, 2);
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

test('hunger grows from the second cycle, and a hungry cell starts to wander', () => {
  const s = makeSim();
  s.level = 1;
  const c = s.spawnExtra(520, 500);
  run(s, 35);
  assert.ok(c.hunger > 0.45 && c.hunger < 0.56, `hunger ${c.hunger.toFixed(2)} after 35 s`);
  run(s, 10);
  assert.equal(c.state, 'forage');
});

test('a wandering cell does not head for food, even close by', () => {
  const s = makeSim();
  s.level = 1;
  const c = s.spawnExtra(800, 500);
  c.hunger = 0.7;
  c.state = 'forage';
  c.wanderAngle = 0; // walking away to +x
  nutrientAt(s, 650, 500); // food behind it
  run(s, 1.5);
  assert.equal(s.nutrients.length, 1, 'food was ignored');
  assert.ok(c.x > 900, `kept walking away: x=${c.x.toFixed(0)}`);
});

test('wandering is random: different cells take different paths', () => {
  const s = makeSim({ wanderTurn: 2.5 });
  s.level = 1;
  const cells = [0, 1, 2, 3].map((i) => {
    const c = s.spawnExtra(900, 500 + i * 100);
    c.hunger = 0.7;
    c.state = 'forage';
    c.wanderAngle = 0;
    return c;
  });
  run(s, 6);
  const angles = cells.map((c) => c.wanderAngle.toFixed(2));
  assert.equal(new Set(angles).size, 4, `angles ${angles.join(' ')}`);
});

test('a wandering cell that happens onto food eats, is relieved, and rejoins the group', () => {
  const s = makeSim();
  s.level = 1;
  const c = s.spawnExtra(700, 500);
  c.hunger = 0.7;
  c.state = 'forage';
  nutrientAt(s, c.x, c.y);
  s.drainEvents();
  s.step(1 / 60, MAIN);
  s.step(1 / 60, MAIN);
  assert.equal(c.state, 'follow');
  assert.ok(c.hunger < 0.25, `hunger ${c.hunger.toFixed(2)}`);
  assert.ok(s.drainEvents().some((e) => e.type === 'reattach' && e.fed === true));
  run(s, 6);
  assert.ok(Math.hypot(c.x - MAIN.x, c.y - MAIN.y) < 250, 'back near the group');
});

test('a hungry wandering cell reattaches when the group comes close enough, then is left alone for a while', () => {
  const s = makeSim();
  s.level = 1;
  const c = s.spawnExtra(570, 500); // within reach of the main cell
  c.hunger = 0.7;
  c.state = 'forage';
  c.wanderTime = 5;
  c.wanderAngle = 0;
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.equal(c.state, 'follow');
  assert.ok(c.hunger > 0.6, 'still hungry');
  assert.ok(s.drainEvents().some((e) => e.type === 'reattach' && e.fed === false));
  run(s, 4);
  assert.equal(c.state, 'follow', 'grace period: does not wander off again at once');
  run(s, 4);
  assert.equal(c.state, 'forage', 'wanders off again once the grace period ends if still hungry');
});

test('a cell that has only just started wandering does not snap straight back', () => {
  const s = makeSim();
  s.level = 1;
  const c = s.spawnExtra(530, 500);
  c.hunger = 0.7;
  c.state = 'forage';
  c.wanderTime = 0;
  c.wanderAngle = 0;
  s.step(1 / 60, MAIN);
  assert.equal(c.state, 'forage');
});

test('a cell that finds no food starves and is lost', () => {
  const s = makeSim();
  s.level = 1;
  const c = s.spawnExtra(900, 500);
  c.hunger = 0.9;
  c.state = 'forage';
  c.wanderAngle = 0;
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

test('reorganizing is not possible until the duplicate cells have absorbed enough nutrients', () => {
  const s = makeSim();
  for (let i = 0; i < 5; i++) s.spawnExtra(480 + i * 10, 520);
  assert.equal(s.groupReady, false);
  assert.equal(s.requestFuse(), false, 'a big group alone is not enough');
  s.extraEaten = s.reorganizeNeed - 1;
  s.step(1 / 60, MAIN);
  assert.equal(s.requestFuse(), false, 'one short');
  assert.equal(s.level, 0);
});

test('only nutrients absorbed by duplicate cells fill the reorganize meter', () => {
  const s = makeSim();
  const c = s.spawnExtra(800, 500);
  nutrientAt(s, 500, 500); // the main cell eats this
  s.step(1 / 60, MAIN);
  assert.equal(s.extraEaten, 0);
  nutrientAt(s, c.x, c.y);
  s.step(1 / 60, MAIN);
  assert.equal(s.extraEaten, 1);
  assert.ok(s.reorganizeMeter > 0 && s.reorganizeMeter < 1);
});

test('once the meter is full the group is ready and clicking reorganizes it into one bigger cell', () => {
  const s = makeSim();
  for (let i = 0; i < 5; i++) s.spawnExtra(480 + i * 10, 520);
  fillMeter(s);
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.equal(s.groupReady, true);
  assert.equal(s.drainEvents().filter((e) => e.type === 'ready').length, 1);
  const before = s.main.radius;
  assert.equal(s.requestFuse(), true);
  run(s, 1.2);
  assert.equal(s.cells.length, 1);
  assert.equal(s.level, 1);
  assert.equal(s.extraEaten, 0, 'meter resets');
  assert.equal(s.banked, 38, '25 nutrients x (1 + 0.1 x 5 extra cells) = 37.5, rounded');
  assert.equal(s.phase, 'playing');
  run(s, 1.5);
  assert.ok(s.main.radius > before * 1.3, `${before.toFixed(1)} -> ${s.main.radius.toFixed(1)}`);
  assert.ok(s.main.radius > 18, 'bigger than a fully grown unreorganized cell');
  assert.equal(s.groupReady, false);
});

test('cannot reorganize a single cell, even with a full meter', () => {
  const s = makeSim();
  fillMeter(s);
  s.step(1 / 60, MAIN);
  assert.equal(s.requestFuse(), false);
});

test('a bigger group at the moment of reorganizing banks more (a reason to wait)', () => {
  const small = makeSim();
  small.spawnExtra(520, 500);
  fillMeter(small);
  small.step(1 / 60, MAIN);
  small.requestFuse();
  run(small, 1.2);
  const big = makeSim();
  for (let i = 0; i < 8; i++) big.spawnExtra(480 + i * 8, 520);
  fillMeter(big);
  big.step(1 / 60, MAIN);
  big.requestFuse();
  run(big, 1.2);
  assert.ok(big.banked > small.banked, `${big.banked} vs ${small.banked}`);
});

test('the need rises with level', () => {
  const s = makeSim();
  const l0 = s.reorganizeNeed;
  s.level = 3;
  assert.ok(s.reorganizeNeed > l0);
});

test('the first reorganization is automatic once it becomes possible', () => {
  const s = makeSim({ autoFirstFuse: true });
  for (let i = 0; i < 3; i++) s.spawnExtra(480 + i * 10, 520);
  s.step(1 / 60, MAIN);
  assert.equal(s.level, 0);
  fillMeter(s);
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.ok(s.drainEvents().some((e) => e.type === 'fuseStart' && e.auto === true));
  run(s, 1.2);
  assert.equal(s.level, 1);
});

test('a slow fallback reorganizes if the player never clicks', () => {
  const s = makeSim({ autoFuseDelay: 5 });
  s.spawnExtra(480, 520);
  s.spawnExtra(520, 520);
  fillMeter(s);
  run(s, 1);
  assert.equal(s.groupReady, true);
  assert.equal(s.level, 0);
  run(s, 5);
  assert.equal(s.level, 1, 'fell back to an automatic reorganization');
});

test('reaching the goal on a reorganization completes ORIGIN', () => {
  const s = makeSim({ goal: 6 });
  for (let i = 0; i < 5; i++) s.spawnExtra(480 + i * 10, 520);
  fillMeter(s);
  s.step(1 / 60, MAIN);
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
  assert.ok(mean(fast) < mean(still) - 8, `fast ${mean(fast).toFixed(0)} vs still ${mean(still).toFixed(0)}`);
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

// --- Infinite world ---------------------------------------------------------------------

test('the world has no edges: nutrients exist wherever the main cell goes, in every direction', () => {
  for (const [x, y] of [[-40000, 0], [0, -40000], [123456, 98765], [-9000, -7000]]) {
    const s = new OriginSim(1000, 1000, 5);
    s.resize(1000, 1000, 1);
    run(s, 0.5, { ...MAIN, x, y });
    const near = s.nutrients.filter((n) => Math.abs(n.x - x) < 1500 && Math.abs(n.y - y) < 1500).length;
    assert.ok(near >= 10, `only ${near} nutrients around (${x}, ${y})`);
  }
});

test('travelling far keeps memory bounded: far-away nutrients are dropped', () => {
  const s = new OriginSim(1000, 1000, 5);
  s.resize(1000, 1000, 1);
  for (let i = 0; i < 40; i++) run(s, 0.2, { ...MAIN, x: i * 800, y: -i * 500 });
  assert.ok(s.nutrients.length < 400, `${s.nutrients.length} nutrients held`);
  assert.ok(s.nutrients.every((n) => Math.abs(n.x - 39 * 800) < 4000));
});

test('the world is the same for the same seed and different for another seed', () => {
  const make = (seed) => {
    const s = new OriginSim(1000, 1000, seed);
    s.resize(1000, 1000, 1);
    run(s, 3, { ...MAIN, x: 7000, y: -3000 });
    return s.nutrients.map((n) => `${n.x.toFixed(3)},${n.y.toFixed(3)}`).join(';');
  };
  assert.equal(make(7), make(7));
  assert.notEqual(make(7), make(8));
});

test('wandering cells far from the main cell still find a world to wander in', () => {
  const s = makeSim({ nutrientDensity: 8 });
  s.level = 1;
  const c = s.spawnExtra(900, 500);
  c.hunger = 0.7;
  c.state = 'forage';
  c.wanderAngle = 0;
  run(s, 20);
  assert.ok(c.x > 2500 || c.state === 'dying' || !s.cells.includes(c));
  assert.ok(s.nutrients.some((n) => Math.abs(n.x - c.x) < 1200) || !s.cells.includes(c), 'chunks around the cell are loaded');
});

test('eaten nutrients regrow in their chunk', () => {
  const s = new OriginSim(1000, 1000, 3, { nutrientDensity: 25, nutrientsPerLevel: 0, autoFirstFuse: false });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  const start = s.nutrients.length;
  assert.ok(start > 100);
  s.nutrients[0].x = MAIN.x;
  s.nutrients[0].y = MAIN.y;
  s.nutrients[1].x = MAIN.x;
  s.nutrients[1].y = MAIN.y;
  s.step(1 / 60, MAIN);
  assert.equal(s.nutrients.length, start - 2);
  run(s, 30);
  assert.equal(s.nutrients.length, start);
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
  assert.equal(big.nutrients.length, small.nutrients.length, 'same nutrient count around the same view');
});

test('followers move in their own ways instead of holding a rigid formation', () => {
  const rigid = makeSim({ ...QUIET, wanderStrength: 0 });
  const lively = makeSim({ ...QUIET });
  for (const s of [rigid, lively]) {
    for (let i = 0; i < 6; i++) s.spawnExtra(500 + i * 10, 500);
    run(s, 3);
  }
  // Measure how much each follower's distance from the main cell changes over time.
  const spread = (s) => {
    const seen = extras(s).map(() => [Infinity, -Infinity]);
    for (let f = 0; f < 600; f++) {
      s.step(1 / 60, MAIN);
      extras(s).forEach((c, i) => {
        const d = Math.hypot(c.x - 500, c.y - 500);
        seen[i][0] = Math.min(seen[i][0], d);
        seen[i][1] = Math.max(seen[i][1], d);
      });
    }
    return Math.max(...seen.map(([lo, hi]) => hi - lo));
  };
  assert.ok(spread(rigid) < 1, 'rigid formation should hold still');
  assert.ok(spread(lively) > 8, 'lively followers should move around');
});

test('a duplicate cell that is fed enough divides itself', () => {
  const s = makeSim({ ...QUIET });
  const d = s.spawnExtra(700, 700);
  d.growth = 1 - 1 / 6;
  const before = s.aliveCount;
  nutrientAt(s, d.x, d.y);
  s.step(1 / 60, MAIN);
  assert.equal(s.aliveCount, before + 1);
  assert.ok(s.drainEvents().some((e) => e.type === 'divide'));
});
