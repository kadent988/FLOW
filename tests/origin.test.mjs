// Tests for ORIGIN's rules (OriginSim). Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim, isToxic } from '../dist/stages/origin/OriginSim.js';
import { makeMutation, makeProceduralMutation, DEFAULT_RANGES, EFFECT_LIMITS, HEALTHY_KINDS, TOXIC_KINDS, KIND_EFFECTS, kindSeed, mutationOfKind } from '../dist/stages/origin/Mutations.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
/**
 * No nutrients spawn on their own, so tests place them by hand. Reorganizing never happens by itself,
 * and wanderers walk dead straight (wanderTurn 0) unless a test says otherwise.
 */
const QUIET = { fuseNeedsMutation: false, nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0, duplicateScale: 1, antidoteChance: 0, enemyStartLevel: 99, hunterStartLevel: 99, duplicateSizeVariety: 0, zonesOn: false, currentsOn: false }; // zones and currents are tested in zones.test.mjs

/** Tests of the old size steps per level (before "Mass and endless growth"), still behind the massGrowth switch. */
const OLD_SIZES = { massGrowth: false };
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
  const s = makeSim(OLD_SIZES);
  assert.ok(Math.abs(s.main.radius - 11.7) < 0.01, `radius ${s.main.radius}`);
});

test('a cell absorbs a nutrient it touches and grows', () => {
  const s = makeSim();
  const before = s.cellMass(s.main);
  nutrientAt(s, 500, 500);
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.equal(s.nutrients.length, 0);
  // Literal mass (0.22): you gain exactly the meal's mass.
  assert.ok(Math.abs(s.cellMass(s.main) - before - s.mealValue(s.config.nutrientRadius)) < 1e-9, `mass ${s.cellMass(s.main)}`);
  assert.ok(s.drainEvents().some((e) => e.type === 'eat'));
});

test('a full cell divides: the duplicate comes out of its mass, both within their ranges (roadmap 0.21)', () => {
  const s = makeSim();
  s.main.growth = 0.5;
  for (let i = 0; i < 4; i++) nutrientAt(s, 500, 500);
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.equal(s.aliveCount, 2);
  const [a, b] = [s.main, extras(s)[0]];
  assert.ok(s.cellMass(a) >= s.massRange(a)[0] - 1e-9 && s.cellMass(a) < s.massRange(a)[1], `main ${s.cellMass(a)}`);
  assert.ok(s.cellMass(b) >= s.massRange(null)[0] - 1e-9 && s.cellMass(b) <= s.massRange(null)[1] + 1e-9, `daughter ${s.cellMass(b)}`);
  assert.ok(s.drainEvents().some((e) => e.type === 'divide'));
});

test('a cell grows back to full size as it eats', () => {
  const s = makeSim(OLD_SIZES);
  s.main.growth = 0;
  run(s, 1);
  const small = s.main.radius;
  // Most of the way to dividing, but not all (a division would halve it again).
  for (let i = 0; i < s.config.divisionCostBase - 1; i++) nutrientAt(s, 500, 500);
  s.step(1 / 60, MAIN);
  run(s, 1);
  assert.ok(s.main.radius > small * 1.3, `${small.toFixed(1)} -> ${s.main.radius.toFixed(1)}`);
});

test('extra cells can divide too, and the group cannot exceed the cell cap', () => {
  const s = makeSim({ maxCells: 4, dupCapBase: 3, dupCapPer: 0 });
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
  run(s, 20);
  assert.ok(c.hunger > 0.3 && c.hunger < 0.4, `hunger ${c.hunger.toFixed(2)} after 20 s`);
  assert.equal(c.state, 'follow');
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
  const s = makeSim(OLD_SIZES);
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
  assert.equal(s.banked, 25, '5 duplicates alive = 5 x 5 points');
  assert.equal(s.phase, 'playing');
  run(s, 1.5);
  assert.ok(s.main.radius > before, `${before.toFixed(1)} -> ${s.main.radius.toFixed(1)}`);
  assert.equal(s.groupReady, false);
});

test('cannot reorganize a single cell, even with a full meter', () => {
  const s = makeSim();
  fillMeter(s);
  s.step(1 / 60, MAIN);
  assert.equal(s.requestFuse(), false);
});

test('points are the number of duplicates squared, so a bigger group is worth far more (a reason to wait)', () => {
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
  assert.equal(small.banked, 1, '1 duplicate = 1 point');
  assert.equal(big.banked, 64, '8 duplicates = 64 points');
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
  const s = makeSim({ goal: 20 });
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
  // wanderStrength 0 = the plain formation (with wandering, some followers deliberately keep their place or lead).
  const still = makeSim({ wanderStrength: 0 });
  const fast = makeSim({ wanderStrength: 0 });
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
    const s = new OriginSim(1000, 1000, 5, { zonesOn: false }); // toxic zones have no food (zones.test.mjs)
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
  const s = new OriginSim(1000, 1000, 3, { nutrientDensity: 25, nutrientsPerLevel: 0, autoFirstFuse: false, zonesOn: false, currentsOn: false, guardChance: 0 });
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
  s.setMass(d, s.massRange(null)[1] - s.mealValue(s.config.nutrientRadius) / 2);
  const before = s.aliveCount;
  nutrientAt(s, d.x, d.y);
  s.step(1 / 60, MAIN);
  assert.equal(s.aliveCount, before + 1);
  assert.ok(s.drainEvents().some((e) => e.type === 'divide'));
});

test('while moving fast, some followers keep their place or lead instead of all trailing', () => {
  const s = makeSim({ ...QUIET });
  for (let i = 0; i < 14; i++) s.spawnExtra(500, 500);
  run(s, 4, { ...MAIN, speedNorm: 1, heading: 0 });
  const behind = extras(s).filter((c) => c.x < MAIN.x - 20).length;
  const notBehind = extras(s).filter((c) => c.x >= MAIN.x - 20).length;
  assert.ok(behind >= 3, 'some followers should still trail');
  assert.ok(notBehind >= 3, `some followers should hold their place or lead (${notBehind} did)`);
});

test('sporadic followers hop to new spots from time to time', () => {
  const s = makeSim({ ...QUIET });
  const cells = [];
  for (let i = 0; i < 15; i++) cells.push(s.spawnExtra(500, 500));
  const sporadic = cells.filter((c) => c.sporadicAmp > 0);
  assert.ok(sporadic.length >= 1, 'fifteen followers should include a sporadic one');
  run(s, 3);
  const c = sporadic[0];
  // Count the separate moments it changes direction sharply (a hop) over ten seconds.
  let hops = 0;
  let lastDx = 0;
  let lastDy = 0;
  let px = c.x;
  let py = c.y;
  for (let f = 0; f < 600; f++) {
    s.step(1 / 60, MAIN);
    const dx = c.x - px;
    const dy = c.y - py;
    px = c.x;
    py = c.y;
    if (Math.hypot(dx, dy) > 0.15 && (lastDx !== 0 || lastDy !== 0) && dx * lastDx + dy * lastDy < 0) hops++;
    lastDx = dx;
    lastDy = dy;
  }
  assert.ok(hops >= 3, `a sporadic follower should keep shifting around (${hops} reversals)`);
});

// ---- Enemies (proposals) ----

const WITH_ENEMIES = { ...QUIET, enemyStartLevel: 0, hunterStartLevel: 0 };
/** Hunters normally leave you alone while you have no duplicates (owner 2026-12-03); these tests check the hunting itself. */
const HUNTED = { hunterIgnoreBelow: 0 };

test('enemies appear from level 0, outside the screen, up to their limits', () => {
  const s = makeSim(WITH_ENEMIES);
  run(s, 30);
  assert.ok(s.enemies.some((e) => e.kind === 'prey'), 'prey should appear at level 0');
  assert.ok(s.enemies.some((e) => e.kind === 'hunter'), 'hunters should appear at level 0');
  assert.ok(s.enemies.filter((e) => e.kind === 'prey').length <= s.config.preyCap);
  assert.ok(s.enemies.filter((e) => e.kind === 'hunter').length <= s.config.hunterCap);
  const first = makeSim(WITH_ENEMIES);
  run(first, 3);
  assert.ok(Math.hypot(first.enemies[0].x - MAIN.x, first.enemies[0].y - MAIN.y) > 500, 'spawns away from the player');
});

test('enemy numbers can be switched off by setting a later start level', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99 });
  run(s, 30);
  assert.equal(s.enemies.length, 0);
});

test('the main cell eats a smaller prey it touches', () => {
  const s = makeSim({ ...OLD_SIZES,  ...QUIET, enemyStartLevel: 99, divisionCostBase: 6 }); // one prey must not fill it to a division
  const prey = s.spawnEnemy('prey', 500, 500, s.main.radius * 0.5);
  s.main.growth = 0;
  const before = s.cellMass(s.main);
  s.step(1 / 60, MAIN);
  assert.ok(prey.dying);
  assert.ok(Math.abs(s.cellMass(s.main) - before - s.mealValue(prey.units)) < 1e-6, 'gains the mass of the meal (roadmap 0.21)');
  assert.ok(s.drainEvents().some((e) => e.type === 'eatEnemy'));
});

test('prey flee from a cell that could eat them', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99 });
  const prey = s.spawnEnemy('prey', 600, 500, s.main.radius * 0.5);
  const before = Math.hypot(prey.x - 500, prey.y - 500);
  run(s, 1);
  assert.ok(Math.hypot(prey.x - 500, prey.y - 500) > before + 30, 'prey should run away');
});

test('a hunter reaching the main cell costs unbanked progress once, then backs off', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99, ...HUNTED });
  s.spawnExtra(900, 900);
  s.extraEaten = 20;
  const hunter = s.spawnEnemy('hunter', 500, 500, s.main.radius * 2);
  s.step(1 / 60, MAIN);
  assert.equal(s.extraEaten, 10);
  assert.ok(s.drainEvents().some((e) => e.type === 'hurt'));
  s.step(1 / 60, MAIN);
  assert.equal(s.extraEaten, 10, 'grace period: no second bite');
  assert.ok(hunter.backoff > 0);
  assert.equal(s.main.state, 'follow', 'the main cell is never destroyed');
});

test('a hunter eats duplicates and divides after eating enough', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99, ...HUNTED, hunterDivideAfter: 2 });
  const hunter = s.spawnEnemy('hunter', 1500, 1500, 40, true); // a breeder (chasers need more meals)
  const a = s.spawnExtra(1500, 1500);
  const b = s.spawnExtra(1505, 1500);
  s.step(1 / 60, MAIN);
  assert.equal(a.state, 'dying');
  assert.equal(b.state, 'dying');
  assert.equal(s.enemies.filter((e) => e.kind === 'hunter').length, 2, 'the hunter divided');
  assert.ok(hunter.eaten === 0);
});

test('a hunter chases a cell it can eat but not one that is bigger than it', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99, ...HUNTED, despawnDistance: 1e9 });
  const hunter = s.spawnEnemy('hunter', 800, 500, 40);
  run(s, 1);
  assert.ok(hunter.x < 800 - 100, 'chases the small main cell');
  const t = makeSim({ ...QUIET, enemyStartLevel: 99, despawnDistance: 1e9, ...HUNTED });
  t.main.growth = 1;
  t.level = 4; // the main cell is now large
  run(t, 1);
  const small = t.spawnEnemy('hunter', 800, 500, 5);
  const x0 = small.x;
  run(t, 1);
  assert.ok(small.x >= x0 - 120, 'does not rush a cell much bigger than itself');
});

// ---- Clustered nutrients, bigger size changes, zoom-aware world ----
import { AirField } from '../dist/stages/origin/AirField.js';

const WITH_NUTRIENTS = { nutrientDensity: 6 };

test('nutrients come in clusters rather than spread evenly', () => {
  const s = makeSim(WITH_NUTRIENTS, 3);
  run(s, 1);
  assert.ok(s.nutrients.length > 20, `only ${s.nutrients.length} nutrients`);
  let near = 0;
  for (const a of s.nutrients) {
    if (s.nutrients.some((b) => b !== a && Math.hypot(a.x - b.x, a.y - b.y) < 80)) near++;
  }
  assert.ok(near / s.nutrients.length > 0.6, `only ${near} of ${s.nutrients.length} nutrients have a close neighbour`);
});

test('every new game has a cluster of nutrients close to the start', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const s = makeSim(WITH_NUTRIENTS, seed);
    const closest = Math.min(...s.nutrients.map((n) => Math.hypot(n.x - 500, n.y - 500)));
    assert.ok(closest < 400, `seed ${seed}: closest nutrient ${closest.toFixed(0)}`);
  }
});

test('nothing regrows where the player can see it', () => {
  const s = makeSim({ ...WITH_NUTRIENTS, nutrientRespawn: 0.02 }, 5);
  run(s, 0.2);
  const sorted = [...s.nutrients].sort((p, q) => Math.hypot(p.x - 500, p.y - 500) - Math.hypot(q.x - 500, q.y - 500));
  // Eat the three nutrients nearest the start, one after the other, by moving the main cell over them.
  for (const n of sorted.slice(0, 3)) s.step(1 / 60, { ...MAIN, x: n.x, y: n.y });
  const visibleR = (1.6 * s.viewHalfDiag) / s.viewZoom;
  const countOnScreen = () => s.nutrients.filter((n) => Math.hypot(n.x - 500, n.y - 500) < visibleR * 0.9).length;
  run(s, 1, { ...MAIN, x: sorted[2].x, y: sorted[2].y });
  const eatenCount = countOnScreen();
  run(s, 60, { ...MAIN, x: sorted[2].x, y: sorted[2].y });
  assert.ok(countOnScreen() <= eatenCount, `${eatenCount} nutrients on screen after eating, ${countOnScreen()} a minute later`);
});

test('chunks away from the player still regrow, only inside clusters or as lone nutrients', () => {
  const s = makeSim({ ...WITH_NUTRIENTS, nutrientRespawn: 0.02 }, 5);
  run(s, 0.2);
  const visibleR = (1.6 * s.viewHalfDiag) / s.viewZoom;
  const gap = (chunk) => {
    const x0 = chunk.cx * s.chunkPx;
    const y0 = chunk.cy * s.chunkPx;
    return Math.hypot(Math.max(x0 - 500, 0, 500 - (x0 + s.chunkPx)), Math.max(y0 - 500, 0, 500 - (y0 + s.chunkPx)));
  };
  const far = [...s.chunks.entries()].filter(([, c]) => gap(c) > visibleR * 1.05 && c.target >= 1);
  assert.ok(far.length > 0, 'there are chunks outside the visible area');
  const [key, chunk] = far[0];
  // Empty the chunk, as if it had been eaten.
  s.nutrients = s.nutrients.filter((n) => n.chunk !== key);
  chunk.count = 0;
  run(s, 60);
  assert.ok(chunk.count >= 1, 'the far chunk should refill');
  for (const n of s.nutrients.filter((q) => q.chunk === key)) {
    assert.ok(chunk.centers.some((c) => Math.hypot(n.x - c.x, n.y - c.y) <= c.spread * 1.01 + 1), 'regrown inside a cluster or the chunk');
  }
});

test('chunks that load as you travel are beyond the screen, so new nutrients never pop in on screen', () => {
  const s = makeWide({ nutrientDensity: 6 });
  let x = 889;
  let worst = Infinity;
  for (let i = 0; i < 600; i++) {
    x += 12;
    const before = new Set(s.nutrients);
    s.step(1 / 60, { ...MAIN, x, y: 500 });
    for (const n of s.nutrients) {
      if (before.has(n)) continue;
      worst = Math.min(worst, Math.abs(n.x - x));
    }
  }
  // The camera can sit up to half a screen ahead of the cell, so half the width plus that is the nearest visible x.
  assert.ok(worst > 889 * 1.5, `a nutrient appeared ${worst.toFixed(0)} ahead of the cell, inside the view (needs more than ${(889 * 1.5).toFixed(0)})`);
});

test('the player grows a lot per reorganization', () => {
  const s = makeSim(OLD_SIZES);
  const mainBase = s.mainUnits;
  s.level = 3;
  s.main.growth = 0.5;
  const grownMain = s.mainUnits / mainBase;
  assert.ok(grownMain > 2, `main only grew x${grownMain.toFixed(2)}`);
});

test('enemies come in a wide range of sizes', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 0, hunterStartLevel: 0, preyMax: 40, preyBase: 30, hunterBase: 12, hunterMax: 20, enemySpawnInterval: 0.05, despawnDistance: 1e9 }, 6);
  run(s, 20);
  const sizes = s.enemies.map((e) => e.units);
  assert.ok(sizes.length > 15);
  assert.ok(Math.max(...sizes) / Math.min(...sizes) > 4, `size ratio ${(Math.max(...sizes) / Math.min(...sizes)).toFixed(1)}`);
});

test('zoomed out, more of the world is loaded and enemies spawn further away', () => {
  const near = makeSim(WITH_NUTRIENTS, 8);
  const far = makeSim(WITH_NUTRIENTS, 8);
  far.viewZoom = 0.3;
  run(far, 1);
  run(near, 1);
  const reach = (s) => Math.max(...s.nutrients.map((n) => Math.hypot(n.x - 500, n.y - 500)));
  assert.ok(reach(far) > reach(near) * 1.5, `far ${reach(far).toFixed(0)} vs near ${reach(near).toFixed(0)}`);
});

test('air particles are dragged and shoved by something moving through them', () => {
  const air = new AirField(300, 1);
  const view = { cx: 0, cy: 0, halfW: 500, halfH: 300 };
  air.update(0.016, view, [], 1);
  const p0 = air.particles[0];
  const body = { x: p0.x, y: p0.y, radius: 20, vx: 900, vy: 0 };
  const closeBefore = new Set(air.particles.filter((p) => Math.hypot(p.x - body.x, p.y - body.y) < 40));
  for (let i = 0; i < 4; i++) air.update(0.016, view, [body], 1);
  const close = air.particles.filter((p) => closeBefore.has(p));
  const far = air.particles.filter((p) => Math.hypot(p.x - body.x, p.y - body.y) > 300);
  assert.ok(close.length > 0, 'some air should be near the body');
  const meanVx = (list) => list.reduce((t, p) => t + p.vx, 0) / list.length;
  assert.ok(meanVx(close) > 50, `near air moved ${meanVx(close).toFixed(0)}`);
  assert.ok(Math.abs(meanVx(far)) < 30, 'distant air stays calm');
  assert.ok(close.some((p) => p.energy > 0.2), 'disturbed air is marked so it can be drawn brighter');
});

test('the air field keeps its particle count and stays around the view', () => {
  const air = new AirField(200, 2);
  for (let i = 0; i < 300; i++) air.update(0.016, { cx: i * 30, cy: 0, halfW: 500, halfH: 300 }, [], 1);
  assert.equal(air.particles.length, 200);
  const cx = 299 * 30;
  const inside = air.particles.filter((p) => Math.abs(p.x - cx) < 650).length;
  assert.ok(inside > 190, `${inside} of 200 particles near the camera`);
});

test('2, 3 and 4 duplicates are worth 4, 9 and 16 points', () => {
  for (const [d, points] of [[2, 4], [3, 9], [4, 16]]) {
    const t = makeSim();
    for (let i = 0; i < d; i++) t.spawnExtra(480 + i * 10, 520);
    fillMeter(t);
    t.step(1 / 60, MAIN);
    t.requestFuse();
    run(t, 1.2);
    assert.equal(t.banked, points, `${d} duplicates`);
  }
});

test('by default the game never reorganizes by itself, however long the group is ready', () => {
  const t = new OriginSim(1000, 1000, 1, { fuseNeedsMutation: false, nutrientDensity: 0, nutrientsPerLevel: 0, wanderTurn: 0, enemyStartLevel: 99, hunterStartLevel: 99, hungerRates: [0] });
  t.resize(1000, 1000, 1);
  t.spawnExtra(520, 500);
  fillMeter(t);
  run(t, 300);
  assert.equal(t.groupReady, true);
  assert.equal(t.level, 0, 'still waiting for the player to click');
  assert.equal(t.requestFuse(), true);
});

test('there is no points ending by default (owner 2026-12-03: the boss replaced it)', () => {
  assert.equal(new OriginSim(1000, 1000, 1).config.goal, Infinity);
});

test('size growth stops after the cap, but the level and score keep counting', () => {
  const t = makeSim();
  t.level = t.era = t.config.sizeLevelCap;
  const capped = t.mainUnits;
  t.level = t.era = t.config.sizeLevelCap + 10;
  assert.equal(t.mainUnits, capped);
  assert.equal(t.tier, t.config.sizeLevelCap);
});

test('followers show more kinds of movement: some sway, some lag, some keep circling at speed', () => {
  const t = makeSim({ ...QUIET });
  const cells = [];
  for (let i = 0; i < 40; i++) cells.push(t.spawnExtra(500, 500));
  assert.ok(cells.some((c) => c.wobbleAmp > 0.5), 'a wobbler');
  assert.ok(cells.some((c) => c.springMul < 0.8), 'a laggard');
  assert.ok(cells.some((c) => Math.abs(c.orbitSpeed) > 0.8 && c.trailMul < 0.2), 'a circler that keeps circling at speed');
});

test('wherever the player travels, enemies keep appearing around them, well before you get there', () => {
  const s = makeSim(WITH_ENEMIES, 12);
  run(s, 10);
  // Travel a long way (about 40 screens) at top speed, in a straight line.
  let x = 500;
  const inner = Math.max(s.config.spawnDistance, 1.15 * s.viewHalfDiag);
  // How many wait ahead swings a lot from moment to moment, so it is averaged over the last 10 seconds.
  let aheadSum = 0, samples = 0, near = [];
  for (let i = 0; i < 60 * 40; i++) {
    x += 16;
    s.step(1 / 60, { ...MAIN, x, vx: 960, speedNorm: 1, heading: 0 });
    if (i >= 60 * 30 && i % 20 === 0) {
      near = s.enemies.filter((e) => !e.dying && Math.hypot(e.x - x, e.y - 500) < inner * s.config.enemyActiveRange);
      aheadSum += near.filter((e) => e.x > x + inner * 0.8).length;
      samples++;
    }
  }
  const target = s.config.preyBase + s.config.hunterBase;
  assert.ok(near.length >= target * 0.6, `only ${near.length} enemies near the player after travelling (target ${target})`);
  // Many are already waiting ahead, beyond the edge of the screen.
  const ahead = aheadSum / samples;
  // Owner 2026-12-08: far fewer, spread out; still a share of them waiting ahead.
  assert.ok(ahead >= target * 0.15, `only ${ahead.toFixed(1)} enemies waiting ahead on average (target ${target})`);
});

test('enemies fill the whole ring around the player, not only its inner edge', () => {
  const s = makeSim(WITH_ENEMIES, 14);
  run(s, 40);
  const inner = Math.max(s.config.spawnDistance, 1.15 * s.viewHalfDiag);
  const outer = inner * s.config.enemyActiveRange;
  const dists = s.enemies.filter((e) => !e.dying).map((e) => Math.hypot(e.x - 500, e.y - 500));
  const far = dists.filter((d) => d > inner + (outer - inner) * 0.5).length;
  assert.ok(far / dists.length > 0.25, `only ${far} of ${dists.length} enemies are in the outer half of the ring`);
  assert.ok(Math.max(...dists) < outer * 1.3, 'nothing wanders far beyond the populated area');
});

test('enemies left far behind are removed', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99 });
  s.spawnEnemy('prey', 500 + 30000, 500, 8);
  s.spawnEnemy('prey', 800, 500, 8);
  s.step(1 / 60, MAIN);
  assert.equal(s.enemies.length, 1, 'the distant one is gone, the near one stays');
});

test('some chunks hold just one or two lone nutrients', () => {
  const s = makeSim({ nutrientDensity: 5 }, 21);
  s.viewZoom = 0.25;
  for (let i = 0; i < 30; i++) s.step(1 / 60, MAIN);
  const perChunk = new Map();
  for (const n of s.nutrients) perChunk.set(n.chunk, (perChunk.get(n.chunk) ?? 0) + 1);
  const counts = [...perChunk.values()];
  const lone = counts.filter((c) => c <= 2).length;
  assert.ok(counts.length > 100);
  assert.ok(lone / counts.length > 0.2, `${lone} of ${counts.length} chunks have 1-2 nutrients`);
  assert.ok(counts.some((c) => c >= 4), 'clusters still exist');
});

test('enemies divide by themselves, fairly often', () => {
  const s = makeSim({ ...QUIET, enemyDivideInterval: [2, 3], preyCap: 30 });
  s.spawnEnemy('prey', 900, 900, 8);
  const before = s.enemies.length;
  run(s, 12);
  assert.ok(s.enemies.filter((e) => !e.dying).length >= before + 2, 'the prey should have multiplied');
});

test('enemies can start as clumps, and some hunter spawns are giants (their own kind since 0.26)', () => {
  const s = makeSim({ ...WITH_ENEMIES, clumpChance: 1, giantChance: 0.5, enemySpawnInterval: 0.05, enemyDivideInterval: [1e9, 1e9], preyBase: 30, hunterBase: 12, hunterMax: 20, preyMax: 40 }, 9);
  run(s, 6);
  const clumped = s.enemies.filter((e) => s.enemies.some((o) => o !== e && Math.hypot(o.x - e.x, o.y - e.y) < 140));
  assert.ok(clumped.length >= 6, `only ${clumped.length} enemies in clumps`);
  const base = s.config.baseRadius;
  const [glo] = s.config.spawnMass.giant;
  const [, hhi] = s.config.spawnMass.hunter;
  assert.ok(s.enemies.some((e) => e.kind === 'giant' && e.home ** 2 >= glo - 1), 'a giant should exist');
  assert.ok(s.enemies.every((e) => e.kind !== 'hunter' || e.home ** 2 <= hhi + 1), 'no hunter is giant-sized');
});

test('a hungry cell dies sooner once it is wandering', () => {
  const a = makeSim();
  a.level = 1;
  const stay = a.spawnExtra(520, 500);
  stay.hunger = 0.3;
  const b = makeSim();
  b.level = 1;
  const wander = b.spawnExtra(520, 500);
  wander.hunger = 0.3;
  wander.state = 'forage';
  run(a, 10, { ...MAIN });
  run(b, 10, { ...MAIN, x: 5000, y: 5000 });
  assert.ok(wander.hunger > stay.hunger + 0.05, `wandering ${wander.hunger.toFixed(2)} vs following ${stay.hunger.toFixed(2)}`);
});

// ---- Zoomed-out world, shooting divisions, bigger nutrients ----

function makeWide(config = {}, seed = 2) {
  const s = new OriginSim(1778, 1000, seed, { ...QUIET, ...config });
  s.resize(1778, 1000, 1);
  s.step(1 / 60, { ...MAIN, x: 889, y: 500 });
  return s;
}

test('zoomed far out, nutrients are loaded all the way to the screen edges (no popping in)', () => {
  const s = makeWide({ nutrientDensity: 6 });
  s.viewZoom = 0.25;
  for (let i = 0; i < 30; i++) s.step(1 / 60, { ...MAIN, x: 889, y: 500 });
  const need = (889 * 1.5) / 0.25; // the camera may be half a screen off the cell
  const reach = Math.max(...s.nutrients.map((n) => Math.abs(n.x - 889)));
  assert.ok(reach > need * 0.9, `nutrients reach ${reach.toFixed(0)}, need about ${need.toFixed(0)}`);
});

test('enemies appear beyond the visible area at every zoom, so they never pop in on screen', () => {
  for (const zoom of [1, 0.5, 0.25]) {
    const s = makeWide({ ...WITH_ENEMIES, enemyDivideInterval: [1e9, 1e9], clumpChance: 0 });
    s.viewZoom = zoom;
    const seen = new Set(s.enemies.map((e) => e.id)); // ignore any that appeared before the zoom was set
    let nearest = Infinity;
    for (let i = 0; i < 600; i++) {
      s.step(1 / 60, { ...MAIN, x: 889, y: 500 });
      for (const e of s.enemies) {
        if (seen.has(e.id)) continue;
        seen.add(e.id);
        nearest = Math.min(nearest, Math.hypot(e.x - 889, e.y - 500));
      }
    }
    assert.ok(seen.size > 8, `zoom ${zoom}: only ${seen.size} enemies`);
    const visibleCorner = Math.hypot(889, 500) / zoom;
    assert.ok(nearest > visibleCorner, `zoom ${zoom}: an enemy appeared ${nearest.toFixed(0)} away, inside the visible corner at ${visibleCorner.toFixed(0)}`);
  }
});

test('a dividing hunter that shoots sends its new half toward the player when one is nearby', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99, enemyDivideInterval: [1e9, 1e9], divideShootChance: 1 });
  const prey = s.spawnEnemy('hunter', 900, 500, 40);
  prey.divideTimer = 0;
  s.step(1 / 60, MAIN);
  const daughter = s.enemies.find((e) => e !== prey);
  assert.ok(daughter, 'it divided');
  assert.ok(daughter.kickX < -300, `daughter kicked ${daughter.kickX.toFixed(0)} (should be toward the player at x=500)`);
  assert.ok(Math.abs(daughter.kickY) < Math.abs(daughter.kickX));
});

test('most divisions near the player are ordinary: only about one in ten shoots (owner 2026-12-04)', () => {
  let shot = 0;
  const n = 300;
  for (let i = 0; i < n; i++) {
    const s = makeSim({ ...QUIET, enemyStartLevel: 99, enemyDivideInterval: [1e9, 1e9] }, 100 + i);
    const h = s.spawnEnemy('hunter', 900, 500, 40);
    h.divideTimer = 0;
    s.step(1 / 60, MAIN);
    const d = s.enemies.find((e) => e !== h);
    assert.ok(d, 'it divided');
    if (Math.hypot(d.kickX, d.kickY) > 0) shot++;
  }
  assert.ok(shot > n * 0.04 && shot < n * 0.18, `${shot} of ${n} shot`);
});

test('a far-away dividing enemy does not shoot anything', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99, despawnDistance: 1e9 });
  const prey = s.spawnEnemy('prey', 500 + 8000, 500, 4);
  prey.divideTimer = 0;
  s.step(1 / 60, MAIN);
  // Too far from the player to count as nearby (and to divide at all), so nothing shoots.
  for (const e of s.enemies) assert.equal(Math.hypot(e.kickX, e.kickY), 0);
});

test('every second reorganization a larger nutrient size becomes available, in step with the zoom', () => {
  const s = makeSim(OLD_SIZES);
  assert.equal(s.nutrientMaxSize(), 1);
  s.level = 1;
  assert.equal(s.nutrientMaxSize(), 1);
  s.level = 2;
  const two = s.nutrientMaxSize();
  s.level = 4;
  const four = s.nutrientMaxSize();
  s.level = 6;
  const six = s.nutrientMaxSize();
  assert.ok(two > 1.8 && four > two + 0.5 && six > four + 0.5, `${two.toFixed(2)} ${four.toFixed(2)} ${six.toFixed(2)}`);
  // It matches the camera zoom at that level, so on screen it stays about the same size.
  const zoomAt = (lvl) => Math.pow(1 / (1 + s.config.levelGrowth * lvl), s.config.zoomExponent);
  assert.ok(Math.abs(two * zoomAt(2) - 1) < 0.02);
  s.level = 20; // capped like everything else
  assert.equal(s.nutrientMaxSize(), six);
});

test('small nutrients keep spawning as you grow, and bigger ones are worth more', () => {
  const s = makeSim(OLD_SIZES);
  s.level = 6;
  assert.equal(s.nutrientSize(0), 1, 'the smallest size still spawns');
  assert.equal(s.nutrientSize(0.999), s.nutrientMaxSize(), 'the largest size spawns too');
  const sizes = new Set([0, 0.3, 0.55, 0.8, 0.99].map((r) => s.nutrientSize(r)));
  assert.equal(sizes.size, 4, 'four sizes in the mix at level 6');
  const values = [...sizes].sort((p, q) => p - q).map((z) => s.nutrientValue(z));
  assert.equal(values[0], 1);
  for (let i = 1; i < values.length; i++) assert.ok(values[i] > values[i - 1], `values ${values.join(',')}`);
});

test('eating a big nutrient gives more growth and meter than a small one', () => {
  const small = makeSim();
  small.spawnExtra(900, 900);
  small.nutrients.push({ x: 900, y: 900, vx: 0, vy: 0, phase: 0, size: 1 });
  small.step(1 / 60, MAIN);
  const big = makeSim();
  big.spawnExtra(900, 900);
  big.nutrients.push({ x: 900, y: 900, vx: 0, vy: 0, phase: 0, size: 3 });
  big.step(1 / 60, MAIN);
  assert.ok(big.extraEaten > small.extraEaten * 3, `${big.extraEaten} vs ${small.extraEaten}`);
});

test('enemies also spawn bigger every second reorganization, alongside the small ones', () => {
  const s = makeSim({ ...OLD_SIZES,  ...WITH_ENEMIES, preyBase: 60, preyMax: 80, hunterBase: 0, hunterMax: 0, enemySpawnInterval: 0.05, enemyDivideInterval: [1e9, 1e9], clumpChance: 0, despawnDistance: 1e9 }, 11);
  s.level = 4;
  run(s, 20);
  const stages = new Set(s.enemies.map((e) => e.stage));
  assert.ok(stages.has(0), 'small enemies keep spawning');
  assert.ok(stages.has(2), 'the largest stage spawns');
  const mean = (st) => {
    const l = s.enemies.filter((e) => e.stage === st);
    return l.reduce((t, e) => t + e.units, 0) / l.length;
  };
  // Stage 2 is (1 + levelGrowth x 4)^zoomExponent times stage 0: about 2.5 since growth was lowered to 0.55.
  assert.ok(mean(2) > mean(0) * 1.8, `stage sizes ${mean(0).toFixed(1)} vs ${mean(2).toFixed(1)}`);
});

test('prey never shoot toward the player when they divide', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99, enemyDivideInterval: [1e9, 1e9] });
  const prey = s.spawnEnemy('prey', 900, 500, 4);
  prey.divideTimer = 0;
  s.step(1 / 60, MAIN);
  const daughter = s.enemies.find((e) => e !== prey);
  assert.ok(daughter, 'it divided');
  assert.equal(Math.hypot(daughter.kickX, daughter.kickY), 0);
});

test('hunters vary a lot in speed (top speed lowered again by the owner, 2026-12-02)', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99 });
  const speeds = [];
  for (let i = 0; i < 30; i++) speeds.push(s.spawnEnemy('hunter', 5000 + i, 5000, 30).speedMul);
  assert.ok(Math.max(...speeds) - Math.min(...speeds) > 0.4, 'a wide spread of hunter speeds');
  assert.ok(s.config.hunterChaseSpeed < 360);
});

test('no enemy moves faster than the enemy top speed, even at high levels', () => {
  const s = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0 }, 2);
  s.level = 6;
  for (let i = 0; i < 6; i++) s.spawnExtra(500 + i * 20, 500);
  let top = 0;
  for (let f = 0; f < 60 * 8; f++) {
    s.step(1 / 60, MAIN);
    for (const e of s.enemies) if (!e.dying) top = Math.max(top, Math.hypot(e.vx, e.vy));
  }
  assert.ok(top <= s.config.enemyMaxSpeed + 1e-6, `top speed ${top.toFixed(0)}`);
});

test('enemies divide slightly less often than before', () => {
  const [lo, hi] = makeSim().config.enemyDivideInterval;
  assert.ok(lo > 5 && hi > 11);
});

test('a trap draws nearby duplicates toward it, but not far-away or infected ones', () => {
  const s = makeSim();
  const near = s.spawnExtra(500, 530);
  const trap = s.spawnTrap(500, 760, 60);
  const lure = s.trapLure(near);
  assert.ok(lure && lure.w > 0, 'a duplicate near the trap is lured');
  const far = s.spawnExtra(500, 100);
  assert.equal(s.trapLure(far), null);
  assert.equal(s.trapLure(s.main), null, 'the main cell is never lured');
  // Left alone next to the main cell, the lured duplicate drifts into the trap and is infected.
  let infected = false;
  for (let f = 0; f < 60 * 6 && !infected; f++) {
    s.step(1 / 60, MAIN);
    infected = near.mutation !== null;
  }
  assert.ok(infected, `still ${Math.hypot(near.x - trap.x, near.y - trap.y).toFixed(0)} from the trap`);
  assert.equal(s.trapLure(near), null, 'once infected it is no longer pulled');
});

test('prey are the most valuable things to eat', () => {
  const eatValue = (kind, units) => {
    const s = makeSim({ ...QUIET, enemyStartLevel: 99 });
    s.main.growth = 0;
    s.main.radius = 200;
    s.spawnEnemy(kind, 500, 500, units);
    s.drainEvents();
    s.step(1 / 60, MAIN);
    return s.drainEvents().find((e) => e.type === 'eatEnemy')?.value ?? 0;
  };
  const preyValue = eatValue('prey', 9);
  const hunterValue = eatValue('hunter', 9);
  assert.ok(preyValue > hunterValue * 1.5, `prey ${preyValue} vs hunter ${hunterValue}`);
  const s = makeSim();
  s.level = 6;
  assert.ok(preyValue > s.nutrientValue(1), 'a small prey beats a small nutrient');
  assert.ok(eatValue('prey', 9 * 4) > s.nutrientValue(s.nutrientMaxSize()), 'a big prey beats the biggest nutrient');
  assert.ok(eatValue('prey', 18) > eatValue('prey', 9), 'bigger prey are worth more');
});

test('larger nutrients are spawned with their size and are easier to reach', () => {
  const s = makeSim({ ...OLD_SIZES,  nutrientDensity: 6 });
  s.level = 4;
  const fresh = makeSim({ ...OLD_SIZES,  nutrientDensity: 6 }, 4);
  fresh.level = 4;
  fresh.viewZoom = 0.3;
  for (let i = 0; i < 60; i++) fresh.step(1 / 60, { ...MAIN, x: 5000, y: 5000 });
  assert.ok(fresh.nutrients.some((n) => (n.size ?? 1) > 2), 'new nutrients carry the larger size');
  const t = makeSim();
  t.nutrients.push({ x: 500 + t.main.radius + 5 + 3, y: 500, vx: 0, vy: 0, phase: 0 });
  t.step(1 / 60, MAIN);
  assert.equal(t.nutrients.length, 1, 'a normal nutrient just out of reach is not eaten');
  t.nutrients[0].size = 3;
  t.step(1 / 60, MAIN);
  assert.equal(t.nutrients.length, 0, 'a large one at the same distance is');
  void s;
});

test('giants still spawn at later levels, and they are giant relative to the camera zoom', () => {
  const s = makeSim({ ...OLD_SIZES,  ...WITH_ENEMIES, giantChance: 1, hunterBase: 30, hunterMax: 40, preyBase: 0, preyMax: 0, enemySpawnInterval: 0.05, enemyDivideInterval: [1e9, 1e9], clumpChance: 0 }, 15);
  s.level = 6;
  s.enemies = []; // drop any spawned at level 0 before the level was set
  run(s, 10);
  const giants = s.enemies.filter((e) => e.kind === 'giant');
  assert.ok(giants.length > 5, 'giants spawn at level 6');
  // On screen (size x zoom) they are as big as level-0 giants: giantSize base radii.
  const zoom = Math.pow(1 / (1 + s.config.levelGrowth * s.tier), s.config.zoomExponent);
  for (const g of giants) {
    const onScreen = (g.home * zoom) / s.config.baseRadius;
    const [lo, hi] = s.config.giantSize;
    assert.ok(onScreen > lo - 0.2 && onScreen < hi + 0.3, `giant ${onScreen.toFixed(1)} base radii on screen`);
    assert.equal(g.stage, s.maxStage);
  }
});

test('endless ORIGIN (the shareable edition): an infinite goal never completes, however much is banked', () => {
  const s = makeSim({ goal: Infinity });
  s.banked = 100000;
  for (let i = 0; i < 5; i++) s.spawnExtra(480 + i * 10, 520);
  fillMeter(s);
  s.step(1 / 60, MAIN);
  s.drainEvents();
  s.requestFuse();
  run(s, 1.2);
  assert.equal(s.level, 1, 'the reorganization happened');
  assert.equal(s.phase, 'playing');
  assert.ok(!s.drainEvents().some((e) => e.type === 'fuse' && e.final));
});

test('balance: after reorganizing there are more hunters around, enough to fill the zoomed-out view', () => {
  const s = makeSim({ ...OLD_SIZES, ...WITH_ENEMIES });
  const t0 = s.enemyTargets();
  s.level = 2;
  const t2 = s.enemyTargets();
  assert.ok(s.areaShown > 2, 'the view shows more area after two reorganizations');
  // Hunters per area shown stay at least as dense as at level 0's 60 %, and there are many more in total.
  assert.ok(t2.hunters / s.areaShown >= (t0.hunters / 1) * 0.6, `hunters ${t0.hunters} -> ${t2.hunters} over ${s.areaShown.toFixed(2)}x the area`);
  assert.ok(t2.hunters > t0.hunters * 2);
  // Prey (food) grows more slowly than hunters.
  assert.ok(t2.prey / t0.prey < t2.hunters / t0.hunters);
});


// --- Mutations (owner rules, 2026-12-02; procedural since the owner's second round) -------------

/** A quiet sim (no enemies, traps or nutrients of its own) with `n` duplicates around the main cell. */
function mutationSim(n = 0, config = {}) {
  const s = makeSim(config);
  for (let i = 0; i < n; i++) s.spawnExtra(500 + Math.cos(i) * 30, 500 + Math.sin(i) * 30);
  return s;
}
/** A carrier far from the main cell with `attackers` duplicates pinned on its rim. Returns when it died (or Infinity). */
function fightCarrier(attackers, seconds = 40, units = 40) {
  const s = mutationSim(attackers);
  const carrier = s.spawnCarrier(2000, 2000, units, 0, 12345);
  const dupes = extras(s);
  for (let t = 0; t < seconds * 60; t++) {
    dupes.forEach((d, i) => {
      if (d.state === 'dying') return;
      const a = (i / dupes.length) * Math.PI * 2;
      d.x = carrier.x + Math.cos(a) * (carrier.radius + d.radius * 0.5);
      d.y = carrier.y + Math.sin(a) * (carrier.radius + d.radius * 0.5);
      d.hunger = 0;
    });
    s.step(1 / 60, MAIN);
    if (carrier.dying) return { s, time: t / 60, carrier };
  }
  return { s, time: Infinity, carrier };
}

test('mutations: carrier damage scales with the number of duplicates attacking it', () => {
  const two = fightCarrier(2).time;
  const six = fightCarrier(6).time;
  assert.ok(Number.isFinite(six), 'six duplicates kill a carrier');
  assert.ok(six < two / 2.5, `two attackers ${two.toFixed(1)} s, six ${six.toFixed(1)} s`);
});

test('mutations: a carrier slowly wears down the duplicates touching it', () => {
  const { s } = fightCarrier(1, 40);
  assert.equal(extras(s).length, 0, 'one duplicate alone dies before the carrier');
});

test('mutations: a carrier\'s health depends on its size', () => {
  const s = mutationSim();
  const small = s.spawnCarrier(3000, 3000, 22);
  const big = s.spawnCarrier(4000, 3000, 44);
  assert.ok(big.maxHp > small.maxHp * 3, `small ${small.maxHp.toFixed(1)} hp, big ${big.maxHp.toFixed(1)} hp`);
  assert.ok(fightCarrier(4, 40, 44).time > fightCarrier(4, 40, 22).time * 2, 'a bigger one takes longer to kill');
});

test('mutations: killing a carrier gives one mutant duplicate; only reorganizing lets the main cell birth it', () => {
  const { s, carrier } = fightCarrier(6);
  const seed = carrier.mutation.seed;
  const killed = s.drainEvents().find((e) => e.type === 'carrierKilled');
  assert.equal(killed.seed, seed);
  assert.deepEqual(s.unlocked, [], 'nothing unlocked by the kill');
  const mutants = extras(s).filter((c) => c.mutation?.seed === seed);
  assert.equal(mutants.length, 1, 'one mutant duplicate');
  // Losing it loses the mutation; reorganizing with it alive unlocks it for the main cell.
  s.finishFuse();
  assert.deepEqual(s.unlocked.map((m) => m.seed), [seed], "fused: the main cell may now birth it");
  // Divisions of the (unmutated) main cell sometimes make duplicates of that mutation.
  const t = mutationSim(0, { maxCells: 22 });
  const born777 = t.mutationFor(777, false);
  t.births = [{ mutation: born777, share: 0.5 }];
  for (let i = 0; i < 20; i++) {
    t.main.growth = 1;
    t.step(1 / 60, MAIN);
  }
  const born = extras(t);
  assert.ok(born.some((c) => c.lookSeed === born777.seed && c.mutation.seed === born777.seed) && born.some((c) => c.mutation === null), born.map((c) => c.lookSeed).join(','));
  // A mutant duplicate's daughters are the same mutation.
  const u = mutationSim(1);
  const parent = extras(u)[0];
  parent.mutation = u.mutationFor(4242, false);
  parent.lookSeed = parent.mutation.seed;
  parent.growth = 1;
  u.step(1 / 60, MAIN);
  assert.ok(extras(u).filter((c) => c.lookSeed === parent.mutation.seed).length === 2);
});

test('mutations (ORIGIN 0.5): a seed stands for one of the named kinds, 10 healthy and 5 toxic', () => {
  const healthy = new Set();
  const toxic = new Set();
  for (let seed = 1; seed <= 400; seed++) {
    healthy.add(makeMutation(seed, false).kind);
    toxic.add(makeMutation(seed, true).kind);
  }
  assert.deepEqual([...healthy].sort(), [...HEALTHY_KINDS].sort());
  assert.deepEqual([...toxic].sort(), [...TOXIC_KINDS].sort());
  assert.deepEqual(makeMutation(99, false), makeMutation(99, false));
  // Every mutation of a kind made in the game has that kind's seed (one look per kind).
  const s = makeSim();
  for (let seed = 1; seed <= 50; seed++) {
    const m = s.mutationFor(seed, false);
    assert.equal(m.seed, kindSeed(m.kind));
    assert.deepEqual(m.effects, KIND_EFFECTS[m.kind]);
  }
});

test('mutations: carriers hold only mains until you have one; then your main, supports and plague (owner, round 4)', () => {
  const s = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0, carrierSpawnInterval: 0, carrierMax: 3 }, 3);
  const seen = (n) => {
    const out = [];
    for (let round = 0; round < n; round++) {
      for (const e of s.enemies) if (e.kind === 'carrier') e.dying = true;
      run(s, 0.5);
      for (const e of s.enemies) if (e.kind === 'carrier' && !e.dying && !e.antidote) out.push(e.mutation.kind);
    }
    return new Set(out);
  };
  const before = seen(30);
  assert.deepEqual([...before].sort(), ['cleanser', 'plague', 'shell', 'spikes']);
  const shell = s.spawnCarrier(3000, 3000, 40, 0, mutationOfKind('shell').seed);
  assert.ok(s.addToDNA(mutationOfKind('spikes')));
  assert.ok(shell.dying, 'the other mains wither');
  const after = seen(40);
  assert.ok(!after.has('shell') && !after.has('cleanser'), 'no other main');
  assert.ok(after.has('spikes') && after.has('glow') && after.has('leech'));
  // Healthy mutations only help.
  const good = { speed: 1, spikes: 1, armour: 1, immunity: 1, extraLife: 1, cleanse: 1, thorns: 1, fetch: 1, anchor: 1, lure: 1, spore: 1, magnet: 1, camo: 1, leech: 1, tendril: 1 };
  for (const k of ['spikes', 'shell', 'cleanser', 'glow', 'tendrils', 'leech', 'spores']) for (const [stat, v] of Object.entries(KIND_EFFECTS[k])) assert.ok(good[stat] !== undefined && Math.sign(v) === good[stat], `${k} ${stat}`);
});

test('mutations: carriers do not divide and do not hunt the player', () => {
  const s = mutationSim(2);
  const carrier = s.spawnCarrier(900, 500, 40);
  carrier.hp = carrier.maxHp = 1e9;
  run(s, 30);
  assert.equal(s.enemies.filter((e) => e.kind === 'carrier').length, 1);
  assert.ok(s.drainEvents().every((e) => e.type !== 'hurt' && e.type !== 'enemyDivide'));
});

test('mutations: coming close to a carrier sends the duplicates to surround and feed on it; moving quickly away calls them back', () => {
  const s = mutationSim(5);
  run(s, 1);
  const carrier = s.spawnCarrier(800, 500, 40);
  carrier.hp = carrier.maxHp = 1e9;
  // Approach: stop just outside its edge.
  const near = { ...MAIN, x: 800 - carrier.radius - 100 };
  run(s, 3, near);
  assert.equal(s.engaged, carrier, 'engaged');
  const onRim = extras(s).filter((c) => Math.abs(Math.hypot(c.x - carrier.x, c.y - carrier.y) - carrier.radius) < c.radius * 2);
  assert.equal(onRim.length, 5, 'all duplicates surround it');
  assert.ok(carrier.attackers >= 4, `${carrier.attackers} feeding`);
  // Every side is covered, not just the near one.
  assert.ok(extras(s).some((c) => c.x > carrier.x + carrier.radius * 0.5), 'some are on the far side');
  // Drifting slowly a little away keeps them on it.
  run(s, 1, { ...near, x: near.x - 50, vx: -50 });
  assert.equal(s.engaged, carrier, 'still engaged after a slow drift');
  // Moving quickly away: they stop and follow the main cell again.
  let x = near.x - 50;
  s.drainEvents();
  for (let f = 0; f < 60; f++) {
    x -= 12;
    s.step(1 / 60, { ...MAIN, x, vx: -720, speedNorm: 0.8, heading: Math.PI });
  }
  assert.equal(s.engaged, null, 'released');
  assert.ok(s.drainEvents().some((e) => e.type === 'disengage'));
  run(s, 2, { ...MAIN, x });
  assert.ok(extras(s).every((c) => Math.hypot(c.x - x, c.y - 500) < 150), 'back with the main cell');
});

test('mutations: infection comes from traps, toxic cells and toxic duplicates, never from hunters, giants or prey', () => {
  const s = mutationSim(6);
  s.spawnEnemy('hunter', 540, 500, 60);
  s.spawnEnemy('hunter', 460, 500, 300);
  s.spawnEnemy('prey', 500, 540, 3);
  run(s, 3);
  assert.ok(s.cells.every((c) => !isToxic(c.mutation)), 'no toxic mutations from hunters, giants or prey');
  assert.ok(!s.drainEvents().some((e) => e.type === 'infect'));
  const t = mutationSim(1);
  const d = extras(t)[0];
  t.spawnTrap(500, 500, 80);
  run(t, 0.5);
  assert.ok(isToxic(d.mutation), 'a trap infects');
  assert.equal(t.main.mutation, null, 'the main cell is not affected');
  const u = mutationSim(1);
  const e = extras(u)[0];
  const toxic = u.spawnEnemy('toxic', e.x, e.y, 8);
  u.step(1 / 60, MAIN);
  assert.ok(isToxic(e.mutation), 'a toxic cell infects');
  assert.ok(toxic.dying, 'and is used up');
});

test('mutations: an infected mutant keeps its look (it becomes the toxic version of that mutation)', () => {
  const s = mutationSim(1);
  const d = extras(s)[0];
  d.mutation = s.mutationFor(555, false);
  d.lookSeed = 555;
  s.spawnTrap(d.x, d.y, 40);
  s.step(1 / 60, MAIN);
  assert.ok(isToxic(d.mutation));
  assert.equal(d.lookSeed, 555);
});

test('mutations: an infected duplicate is killed by the toxin over time', () => {
  const s = mutationSim(1, { toxicLifetime: 5 });
  s.spawnTrap(500, 500, 80);
  run(s, 0.2);
  s.traps = [];
  assert.equal(extras(s).length, 1);
  run(s, 5.5);
  assert.equal(extras(s).length, 0);
  assert.ok(s.drainEvents().some((e) => e.type === 'wither'));
});

test('mutations: a mutation bonus acts only on the duplicates that carry it', () => {
  const s = mutationSim(2);
  const [a, b] = extras(s);
  a.mutation = { seed: 1, toxic: false, effects: { speed: 0.3, hunger: -0.3 } };
  assert.ok(s.speedMul(a) > 1.29 && s.hungerMul(a) < 0.71);
  assert.equal(s.speedMul(b), 1, 'a plain duplicate is not helped');
  assert.equal(s.hungerMul(b), 1);
  a.state = 'dying';
  assert.equal(s.speedMul(b), 1, 'losing the mutant loses the bonus');
});

test('mutations: a reorganize writes one leaf, the kind most of the group carried (entry 115)', () => {
  const s = mutationSim(3);
  const [a, b, c] = extras(s);
  s.setMutation(a, mutationOfKind('shell'));
  s.setMutation(c, mutationOfKind('shell'));
  s.setMutation(b, mutationOfKind('plague'));
  fillMeter(s);
  s.step(1 / 60, MAIN);
  assert.equal(s.requestFuse(), true);
  run(s, 1.2);
  assert.deepEqual(s.dna.leaves, ['shell']);
  assert.equal(s.genes.length, 1);
  assert.equal(s.unlocked.length, 1);
  const fuse = s.drainEvents().find((e) => e.type === 'fuse');
  assert.equal(fuse.genes.length, 1);
  // A plain later duplicate only gets the leaf's weak passive (shell: armour), no speed or hunger.
  const d = s.spawnExtra(520, 500);
  assert.equal(s.speedMul(d), 1);
  assert.equal(s.hungerMul(d), 1);
  assert.ok(s.effects(d).armour > 0);
});

test('mutations: healthy mutations are stronger than toxic ones', () => {
  // ORIGIN 0.5: where a healthy and a toxic kind share an effect, the healthy one is bigger (at the base toxic strength).
  for (const h of HEALTHY_KINDS) for (const t of TOXIC_KINDS) for (const [k, v] of Object.entries(KIND_EFFECTS[h])) {
    const tv = KIND_EFFECTS[t][k];
    if (tv !== undefined && Math.sign(tv) === Math.sign(v)) assert.ok(Math.abs(v) > Math.abs(tv), `${h} vs ${t}: ${k}`);
  }
  // The old procedural ranges (kept for reference) were also stronger when healthy.
  const mean = (seeds, toxic, stat) => {
    const v = [];
    for (let seed = 1; seed <= seeds; seed++) {
      const e = makeProceduralMutation(seed, toxic).effects[stat];
      if (e !== undefined) v.push(Math.abs(e));
    }
    return v.reduce((x, y) => x + y, 0) / v.length;
  };
  for (const stat of Object.keys(DEFAULT_RANGES.toxic)) {
    if (!(stat in DEFAULT_RANGES.healthy)) continue;
    const h = mean(2000, false, stat);
    const t = mean(2000, true, stat);
    assert.ok(h > t * 1.3, `${stat}: healthy ${h.toFixed(3)} vs toxic ${t.toFixed(3)}`);
  }
  // And a healthy mutation has more effects (1-2) than a toxic one (1).
  assert.ok(DEFAULT_RANGES.healthyCount[1] > DEFAULT_RANGES.toxicCount[1]);
});

test('mutations: toxic genes never end the stage, even many fully stacked', () => {
  const s = mutationSim(0, { hungerRates: [0.05] });
  for (let seed = 1; seed <= 12; seed++) s.genes.push({ mutation: s.mutationFor(seed, true), count: 40 });
  for (let i = 0; i < 4; i++) {
    s.main.growth = 1;
    s.step(1 / 60, MAIN);
  }
  assert.ok(s.aliveCount >= 3, `cells ${s.aliveCount}`);
  const d = extras(s)[0];
  assert.ok(s.speedMul(d) >= s.config.minSpeedMul && s.appetiteMul(d) >= s.config.minAppetiteMul && s.starveAt(d) >= s.config.minStarveAt && s.hungerMul(d) <= s.config.maxHungerMul);
  extras(s).forEach((c) => (c.hunger = 0));
  fillMeter(s);
  s.step(1 / 60, MAIN);
  assert.equal(s.requestFuse(), true);
  run(s, 1.2);
  assert.ok(s.banked > 0);
  assert.equal(s.phase, 'playing');
  run(s, 60);
  assert.equal(s.main.state, 'follow');
});

test('mutations: spiked duplicates eat enemies closer to their size, and hurt what eats them', () => {
  const s = mutationSim(1, HUNTED);
  const d = extras(s)[0];
  d.mutation = { seed: 1, toxic: false, effects: { spikes: 0.12 } };
  assert.ok(s.eatRatioFor(d) < s.config.eatRatio);
  const h = s.spawnEnemy('hunter', d.x, d.y, 60);
  const before = h.home;
  s.step(1 / 60, MAIN);
  assert.equal(d.state, 'dying');
  assert.ok(h.home < before, 'the hunter shrank');
  assert.ok(h.backoff > 0, 'and backs off');
});

test('mutations: by default carriers, toxic cells and traps appear from the very start (owner, 2026-12-02)', () => {
  const s = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0 }, 5);
  run(s, 3);
  assert.ok(s.enemies.some((e) => e.kind === 'carrier'), 'a carrier at level 0, even for a lone cell');
  assert.ok(s.enemies.some((e) => e.kind === 'toxic'), 'toxic cells at level 0');
  assert.ok(s.traps.length > 0, 'traps at level 0');
});

test('mutations: a later start level and a minimum group can still hold them back', () => {
  const s = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0, carrierSpawnInterval: 0, mutationStartLevel: 1, carrierMinGroup: 4 }, 5);
  run(s, 5);
  assert.ok(!s.enemies.some((e) => e.kind === 'carrier' || e.kind === 'toxic') && s.traps.length === 0, 'none at level 0');
  s.level = s.era = 1;
  run(s, 5);
  assert.ok(s.enemies.some((e) => e.kind === 'toxic') && s.traps.length > 0);
  assert.ok(!s.enemies.some((e) => e.kind === 'carrier'), 'no carrier for a lone cell');
  for (let i = 0; i < 4; i++) s.spawnExtra(500 + i * 25, 540);
  extras(s).forEach((c) => (c.hunger = 0));
  s.step(1 / 60, MAIN);
  assert.ok(s.enemies.some((e) => e.kind === 'carrier'));
});

test('mutations: a duplicate that avoids toxicity resists infections and is drawn less to traps', () => {
  const s = mutationSim(2);
  const [a, b] = extras(s);
  a.mutation = { seed: 3, toxic: false, effects: { immunity: 0.9 } };
  s.spawnTrap(800, 500, 60);
  a.x = b.x = 760 - 120;
  assert.ok(s.trapLure(a).w < s.trapLure(b).w * 0.2, 'less drawn');
  let resisted = 0, infected = 0;
  for (let i = 0; i < 200; i++) {
    const t = makeSim({}, i + 1);
    const c = t.spawnExtra(530, 500);
    c.mutation = { seed: 3, toxic: false, effects: { immunity: 0.6 } };
    t.spawnTrap(c.x, c.y, 30);
    t.step(1 / 60, MAIN);
    if (isToxic(c.mutation)) infected++; else resisted++;
  }
  assert.ok(resisted > 90 && infected > 50, `resisted ${resisted}, infected ${infected}`);
});

test('mutations: an extra life saves a duplicate once, then needs to recharge', () => {
  const s = mutationSim(1, HUNTED);
  const d = extras(s)[0];
  d.mutation = { seed: 4, toxic: false, effects: { extraLife: 1 / 20 } };
  run(s, 21);
  assert.equal(d.lifeCharge, 1, 'charged');
  const h = s.spawnEnemy('hunter', d.x, d.y, 80);
  s.step(1 / 60, MAIN);
  assert.notEqual(d.state, 'dying', 'survived the hunter');
  assert.ok(s.drainEvents().some((e) => e.type === 'saved'));
  assert.ok(h.backoff > 0);
  assert.ok(d.lifeCharge < 0.1, 'spent');
  // Straight away it has no spare life left.
  h.backoff = 0;
  h.x = d.x; h.y = d.y;
  s.step(1 / 60, MAIN);
  assert.equal(d.state, 'dying');
});

test('duplicates vary a little in size (their mass is rolled, 0.22)', () => {
  const s = makeSim({ ...QUIET, maxCells: 200 });
  const d = s.spawnExtra(700, 500);
  s.setMass(d, s.massRange(null)[1] * 12);
  s.step(1 / 60, MAIN);
  const r = extras(s).map((c) => s.cellMass(c));
  assert.ok(Math.max(...r) / Math.min(...r) > 1.25, `masses ${Math.min(...r).toFixed(1)}..${Math.max(...r).toFixed(1)}`);
});

test('duplicates: up to 50 of them (owner, 2026-12-02)', () => {
  assert.equal(makeSim().config.maxCells, 101);
});

test('mutations: toxic duplicates slowly spread their toxin to healthy duplicates touching them', () => {
  const s = mutationSim(2);
  const [a, b] = extras(s);
  const toxin = mutationOfKind('bloat'); // a toxin that spreads and keeps its cell in place
  a.mutation = toxin;
  a.toxicLife = 1e6;
  b.x = a.x + 5; b.y = a.y;
  let t = 0;
  for (; t < 60 * 60 && !isToxic(b.mutation); t++) {
    b.x = a.x + 5; b.y = a.y;
    s.step(1 / 60, MAIN);
  }
  assert.ok(isToxic(b.mutation), 'spread within a minute');
  assert.ok(t > 30, `not instantly (${(t / 60).toFixed(1)} s)`);
  assert.equal(b.mutation.seed, toxin.seed, 'the same toxin');
  // Far apart, nothing spreads.
  const u = mutationSim(2);
  const [c, d] = extras(u);
  c.mutation = toxin; c.toxicLife = 1e6;
  for (let i = 0; i < 60 * 20; i++) { d.x = c.x + 400; d.y = c.y; u.step(1 / 60, MAIN); }
  assert.ok(!isToxic(d.mutation));
});

test('mutations: contagion makes the toxin spread faster', () => {
  const time = (contagion) => {
    let total = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const s = makeSim({}, seed);
      const a = s.spawnExtra(500, 560), b = s.spawnExtra(505, 560);
      a.mutation = { seed: 9, toxic: true, effects: { contagion } }; a.toxicLife = 1e6;
      let t = 0;
      for (; t < 60 * 60 && !isToxic(b.mutation); t++) { b.x = a.x + 5; b.y = a.y; s.step(1 / 60, MAIN); }
      total += t;
    }
    return total;
  };
  assert.ok(time(2) < time(0) * 0.6);
});

test('mutations: a cleansing duplicate cures nearby toxic duplicates back to what they were', () => {
  const s = mutationSim(2);
  const [healer, sick] = extras(s);
  healer.mutation = { seed: 5, toxic: false, effects: { cleanse: 0.1 } };
  const old = { seed: 6, toxic: false, effects: { speed: 0.2 } };
  sick.before = old;
  sick.mutation = { seed: 7, toxic: true, effects: { hunger: 0.1 } };
  sick.toxicLife = 1e6;
  run(s, 12);
  assert.equal(sick.mutation, old, 'cured');
  assert.ok(s.drainEvents().some((e) => e.type === 'cured'));
});

test('mutations: a slowing duplicate holds back enemies near it', () => {
  const speedNear = (slow) => {
    const s = mutationSim(1);
    const d = extras(s)[0];
    if (slow) d.mutation = { seed: 8, toxic: false, effects: { slow: 0.4 } };
    const h = s.spawnEnemy('hunter', d.x + 150, d.y, 60); // big enough to chase it
    let top = 0;
    for (let i = 0; i < 30; i++) { s.step(1 / 60, MAIN); top = Math.max(top, Math.hypot(h.vx, h.vy)); }
    return top;
  };
  assert.ok(speedNear(true) < speedNear(false) * 0.8, `${speedNear(true).toFixed(0)} vs ${speedNear(false).toFixed(0)}`);
});

test('mutations: the freeze debuff now and then stops a duplicate dead for a couple of seconds', () => {
  const s = mutationSim(1);
  const d = extras(s)[0];
  d.mutation = { seed: 10, toxic: true, effects: { freeze: 0.1 } };
  d.toxicLife = 1e6;
  let frozenFor = 0;
  for (let i = 0; i < 60 * 60; i++) {
    s.step(1 / 60, { ...MAIN, x: 500 + 200 * Math.sin(i / 60), vx: 200 });
    if (d.frozen > 0) frozenFor++;
  }
  assert.ok(frozenFor > 60, 'it froze');
  assert.ok(s.drainEvents().some((e) => e.type === 'freeze'));
  d.frozen = 1;
  const x = d.x;
  s.step(1 / 60, { ...MAIN, x: 900, vx: 900 });
  assert.equal(d.x, x, 'a frozen cell does not move');
});

test('mutations: attraction draws a duplicate toward a nearby enemy or toxin', () => {
  const s = mutationSim(2);
  const [a, b] = extras(s);
  a.mutation = { seed: 12, toxic: true, effects: { attraction: 0.5 } };
  a.toxicLife = 1e6;
  const h = s.spawnEnemy('hunter', 500, 740, 4); // too small to eat them: it only pulls
  h.speedMul = 0;
  run(s, 2);
  assert.ok(a.y > b.y + 30, `attracted ${a.y.toFixed(0)} vs ${b.y.toFixed(0)}`);
});

test('mutations: every effect is capped, however many mutations add up', () => {
  const s = mutationSim(1);
  const d = extras(s)[0];
  d.mutation = { seed: 1, toxic: false, effects: { speed: 30, armour: 30, immunity: 30, slow: 30, cleanse: 30, extraLife: 30 } };
  const e = s.effects(d);
  for (const [k, [lo, hi]] of Object.entries(EFFECT_LIMITS)) assert.ok(e[k] >= lo && e[k] <= hi, `${k} ${e[k]}`);
  assert.equal(e.speed, EFFECT_LIMITS.speed[1]);
});

test('hunters split into small chasers and large slow breeders that divide more often', () => {
  const s = makeSim({ ...QUIET, enemyStartLevel: 99 });
  const hs = [];
  for (let i = 0; i < 80; i++) hs.push(s.spawnEnemy('hunter', 5000 + i * 10, 5000, 30));
  const br = hs.filter((h) => h.breeder), ch = hs.filter((h) => !h.breeder);
  assert.ok(br.length > 10 && ch.length > 30, 'both kinds appear');
  const avg = (a, f) => a.reduce((t, h) => t + f(h), 0) / a.length;
  assert.ok(avg(br, (h) => h.home) > avg(ch, (h) => h.home) * 1.5, 'breeders are larger (1.25 / 0.75 since 0.26)');
  assert.ok(avg(br, (h) => h.speedMul) < avg(ch, (h) => h.speedMul) * 0.5, 'breeders are slower');
  assert.ok(avg(br, (h) => h.divideTimer) * 5 < avg(ch, (h) => h.divideTimer), 'breeders divide far sooner');
});

test('carriers have no spawn timer: the area is filled at once and refills as you travel', () => {
  const s = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0, carrierMinGroup: 0 }, 3);
  s.step(1 / 60, MAIN);
  assert.equal(s.enemies.filter((e) => e.kind === 'carrier').length, s.config.carrierBase);
});

test('mutations: plain duplicates never birth unlocked mutants; only the main cell does', () => {
  const t = mutationSim(1, { maxCells: 40 });
  t.births = [{ mutation: t.mutationFor(555, false), share: 1 }];
  const d = extras(t)[0];
  d.growth = 1;
  t.step(1 / 60, MAIN);
  assert.ok(extras(t).every((c) => c.lookSeed !== 555));
});

test('mutations: growth makes newborn duplicates bigger; erosion wears away a permanent buff', () => {
  const t = mutationSim(1, { maxCells: 40 });
  const grow = { seed: 1, toxic: false, effects: { growth: 0.2 } };
  const parent = extras(t)[0];
  parent.mutation = grow;
  assert.ok(Math.abs(t.growthFor(parent) - 0.2) < 1e-9);
  assert.equal(t.growthFor(null), 0, 'no weak copies from the DNA');
  const s = mutationSim(1);
  const buff = { seed: 2, toxic: false, effects: { speed: 0.2 } };
  s.dna.leaves = ['spikes', 'spikes'];
  s.refreshDNA();
  const sick = extras(s)[0];
  sick.mutation = { seed: 3, toxic: true, effects: { erosion: 1 / 30 } };
  sick.toxicLife = 1e6;
  for (let i = 0; i < 60 * 200 && s.genes.length > 0; i++) s.step(1 / 60, MAIN);
  assert.equal(s.genes.length, 0, 'both leaves worn away (they had not bonded yet)');
  assert.equal(s.unlocked.length, 0);
});

test('antidote: killing one bursts into shards; eating them all cures toxic duplicates (the DNA is left alone)', () => {
  const s = mutationSim(3, { antidoteShards: 3 });
  const sick = extras(s)[0];
  s.infect(sick);
  assert.ok(sick.mutation.toxic);
  const bad = { seed: 9, toxic: true, effects: { hunger: 0.1 } };
  s.addToDNA(mutationOfKind('plague'));
  const car = s.spawnCarrier(3000, 3000, 40);
  car.antidote = true;
  car.hp = 0.0001;
  for (const p of extras(s).slice(1)) { p.x = car.x + car.radius; p.y = car.y; }
  s['carrierContacts'](car, s.cells, 1 / 60);
  assert.ok(car.dying);
  const shards = s.enemies.filter((e) => e.shardGroup > 0);
  assert.equal(shards.length, 3, 'three hostile shards');
  assert.ok(extras(s).every((c) => c.mutation === null || c.mutation.toxic), 'no mutant from an antidote');
  for (const sh of shards) {
    sh.x = s.main.x;
    sh.y = s.main.y;
    s['enemyContacts'](sh, [s.main], 1 / 60);
  }
  assert.ok(shards.every((e) => e.dying), 'the main cell ate them');
  assert.ok(!sick.mutation?.toxic, 'cured');
  assert.equal(s.genes.length, 1, 'the DNA is a choice now: the antidote leaves it alone');
  assert.ok(s.drainEvents().some((e) => e.type === 'antidote'));
});

test('boss: kills what it touches and buds (shrinking), orbits, can be absorbed', () => {
  const s = makeSim({ bossBudCooldown: 0 });
  s.banked = 4999;
  s.step(1 / 60, MAIN);
  assert.equal(s.boss, null);
  s.skipToBoss('toxic'); // the rules all three types share (0.9); the shielded one cannot bud behind its shield
  const b = s.boss;
  assert.ok(b && b.kind === 'boss');
  assert.ok(b.radius > s.main.radius * 3, 'very large');
  const prey = s.spawnEnemy('prey', b.x, b.y, 10);
  const hp = b.hp;
  const home = b.home;
  s['bossContacts'](b, []);
  assert.ok(prey.dying && b.hp > hp, 'kills and gains health');
  assert.equal(s.enemies.filter((e) => e.minion).length, 1, 'it duplicates when it eats');
  assert.ok(b.home < home, 'and shrinks');
  // Killing all its minions makes it bud again.
  s['updateBoss'](1 / 60);
  for (const e of s.enemies) if (e.minion) e.dying = true;
  s['updateBoss'](1 / 60);
  assert.equal(s.enemies.filter((e) => e.minion && !e.dying).length, 1, 'budded after its minions were killed');
  for (let i = 0; i < 60 * 60 && !b.orbiting; i++) s.step(1 / 60, { ...MAIN, x: s.main.x, y: s.main.y });
  assert.ok(b.orbiting, 'found the player');
  // Shrunk small enough, the main cell absorbs it.
  b.home = b.units = 1;
  b.radius = s.main.radius * 0.5;
  b.x = s.main.x;
  b.y = s.main.y;
  s['updateBoss'](1 / 60);
  assert.ok(b.dying && s.drainEvents().some((e) => e.type === 'bossDefeated'));
});

test('duplicates are smaller than the main cell by default', () => {
  // (idleForageRange 0: a still main cell would otherwise send the duplicate to eat, and it would grow.)
  const s = new OriginSim(1000, 1000, 1, { duplicateSizeVariety: 0, enemyStartLevel: 99, hunterStartLevel: 99, idleForageRange: 0 });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  const d = s.spawnExtra(520, 500);
  s.main.growth = d.growth;
  run(s, 3);
  assert.ok(d.radius < s.main.radius * 0.85, `${d.radius} vs ${s.main.radius}`);
});

test('boss minions: duplicates swarm and kill even big ones, and minions wear duplicates down', () => {
  const s = mutationSim(6, { bossBudCooldown: 0 });
  s.skipToBoss();
  s.boss.x = s.main.x + 1e5; // keep the boss out of it
  const m = s.spawnEnemy('hunter', s.main.x + 200, s.main.y, (s.main.radius / s.scale) * 1.5, false);
  m.minion = true;
  m.hp = m.maxHp = s.config.minionHpPerSize * 2.25;
  const dups = extras(s);
  dups.forEach((d, i) => { d.x = m.x + Math.cos(i) * m.radius; d.y = m.y + Math.sin(i) * m.radius; });
  for (let i = 0; i < 30 && !m.dying; i++) s['minionSwarm'](m, dups, 1 / 10);
  assert.ok(m.dying, 'a minion 1.5x your size was swarmed to death');
  assert.ok(dups.some((d) => d.harm > 0), 'it wore down the duplicates on it');
  // A swarm slot is on the rim of a nearby minion.
  const m2 = s.spawnEnemy('hunter', dups[0].x + 100, dups[0].y, 20, false);
  m2.minion = true;
  const slot = s['swarmSlot'](dups[0]);
  assert.ok(slot && Math.abs(Math.hypot(slot.x - m2.x, slot.y - m2.y) - (m2.radius + dups[0].radius * 0.45)) < 1e-6);
});

test('enemy division is capped: one spawned enemy makes at most four (owner 2026-12-04)', () => {
  const s = makeSim({ enemyDivideInterval: [0.2, 0.3], preyCap: 999, despawnDistance: 1e9, enemyMaxGenerations: 2 });
  s.enemies.length = 0;
  s.spawnEnemy('prey', 520, 900, 6);
  run(s, 20);
  const prey = s.enemies.filter((e) => e.kind === 'prey' && !e.dying);
  assert.ok(prey.length >= 2, `it divided (${prey.length})`);
  assert.ok(prey.length <= 4, `${prey.length} prey from one`);
  assert.ok(prey.every((e) => e.generation <= 2));
});

test('no enemy spawns on screen, even while the camera is still pulled in after growing', () => {
  const s = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0, preyBase: 60, preyMax: 80, hunterBase: 20, hunterMax: 30, enemySpawnInterval: 0.02, despawnDistance: 1e9 }, 3);
  s.viewZoom = 2.5;
  s.viewTargetZoom = 1;
  s.viewX = 560;
  s.viewY = 470;
  const seen = new Set(s.enemies.map((e) => e.id));
  const r = (s.viewHalfDiag * s.scale) / 1; // the view once pulled back out
  let fresh = 0;
  for (let i = 0; i < 300; i++) {
    s.step(1 / 60, MAIN);
    for (const e of s.enemies) {
      if (seen.has(e.id)) continue;
      seen.add(e.id);
      if (e.generation > 0) continue; // a division, not a spawn
      fresh++;
      assert.ok(Math.hypot(e.x - 560, e.y - 470) > r, `spawned ${Math.hypot(e.x - 560, e.y - 470).toFixed(0)} from the view centre (view ${r.toFixed(0)})`);
    }
  }
  assert.ok(fresh > 10, `${fresh} spawned`);
});

test('roadmap 0.21: a meal adds its mass; over the maximum a cell sheds duplicates out of its own mass', () => {
  const s = makeSim({ enemyStartLevel: 99, maxCells: 200 });
  const nm = s.mealValue(s.config.nutrientRadius);
  assert.equal(nm, s.config.nutrientRadius ** 2, 'a nutrient mass is its size squared (0.22)');
  assert.ok(Math.abs(s.mealValue(s.config.nutrientRadius * 2) - 4 * nm) < 1e-6, 'twice the radius: four times the mass');
  const [dMin, dMax] = s.massRange(null);
  const M1 = dMax + 0.05 * dMin, M4 = 4.2 * dMax;
  assert.ok(dMax >= 2 * dMin - 1e-9, 'the range is at least as wide as its minimum, so a cell over its maximum can always shed');
  // The owner's example, scaled: near its top, it eats a little and sheds one small duplicate.
  const d = s.spawnExtra(700, 500);
  s.setMass(d, M1);
  const n0 = s.aliveCount;
  s.step(1 / 60, MAIN);
  assert.equal(s.aliveCount, n0 + 1, 'one duplicate');
  const child = s.cells.at(-1);
  assert.ok(s.cellMass(child) >= dMin - 1e-9 && s.cellMass(child) <= M1 - dMin + 1e-9, `child ${s.cellMass(child)} keeps the parent at its minimum`);
  assert.ok(Math.abs(s.cellMass(child) + s.cellMass(d) - M1) < 1e-6, 'mass is conserved');
  // A big meal sheds several, all in range, mass conserved.
  const big = s.spawnExtra(300, 500);
  s.setMass(big, M4);
  const n1 = s.cells.length;
  s.step(1 / 60, MAIN);
  const born = s.cells.slice(n1);
  assert.ok(born.length >= 3, `${born.length} duplicates`);
  for (const c of [big, ...born]) assert.ok(s.cellMass(c) >= dMin - 1e-9 && s.cellMass(c) <= dMax + 1e-9, `${s.cellMass(c)} in range`);
  const total = born.reduce((a, c) => a + s.cellMass(c), s.cellMass(big));
  assert.ok(Math.abs(total - M4) < 1e-6, 'mass is conserved');
  // The main cell's range grows with reorganizing and is always wide enough to shed from.
  s.level = 6;
  s.mainTop = 2 * s.top; // mass thresholds: the main range grows as reorganizing adds mass
  const [mMin, mMax] = s.massRange(s.main);
  assert.ok(mMax > dMax && mMax - mMin >= dMin, `main ${mMin}-${mMax} dup ${dMin}-${dMax}`);
  // A big meal swells the cell that ate it.
  const e = s.spawnExtra(900, 500);
  s.setMass(e, dMin);
  const prey = s.spawnEnemy('prey', 900, 500, 3);
  prey.units = s.config.nutrientRadius * 4;
  prey.radius = e.radius * 0.5;
  s.step(1 / 60, MAIN);
  assert.ok(prey.dying && e.pulse > 1);
});

test('spitter (0.56.0): keeps its distance, shoots a glob that infects a healthy duplicate, never the main cell', () => {
  const s = mutationSim(1);
  const dup = extras(s)[0];
  const x0 = dup.x;
  const y0 = dup.y;
  const plain = s.spawnEnemy('toxic', 5000, 5000, 8);
  assert.equal(plain.spits, false, 'ordinary toxic cells do not spit');
  const sp = s.spawnEnemy('toxic', dup.x + 250 * s.scale, dup.y, 8);
  sp.spits = true;
  sp.spitTimer = 0;
  s.step(1 / 60, MAIN);
  for (let i = 0; i < 20; i++) { dup.x = x0; dup.y = y0; s.step(1 / 60, MAIN); }
  assert.ok(s.globs.length >= 8, 'it pours a spray of drops from range');
  for (let i = 0; i < 180 && !isToxic(dup.mutation); i++) {
    dup.x = x0; dup.y = y0; // held still, so the shot lands
    s.step(1 / 60, MAIN);
  }
  assert.ok(isToxic(dup.mutation), 'the glob infects the duplicate');
  for (let i = 0; i < 180; i++) { dup.x = x0; dup.y = y0; s.step(1 / 60, MAIN); }
  assert.equal(s.globs.length, 0, 'and the droplets are used up or spent');
});

test('spitter (0.56.0): a glob that meets the main cell does nothing, and arrival waits for its reorganize', () => {
  const s = mutationSim(0);
  s.globs.push({ x: s.main.x - 40, y: s.main.y, vx: 200, vy: 0, life: 2 });
  for (let i = 0; i < 60; i++) s.step(1 / 60, MAIN);
  assert.equal(s.main.mutation, null);
  assert.equal(s.globs.length, 0);
  const early = makeSim({ enemyStartLevel: 0, hunterStartLevel: 99, spitterTier: 99 });
  run(early, 5);
  assert.ok(early.enemies.every((e) => !e.spits), 'no spitters before their reorganize');
});

/** A mimic of 8 units beside a duplicate of its own size or smaller, with the hunter-ignore rule off so it acts. */
function mimicSetup() {
  const s = mutationSim(1, { hunterIgnoreBelow: 0 });
  const dup = extras(s)[0];
  dup.x = 1500;
  dup.y = 1500;
  const m = s.spawnEnemy('hunter', 1500 + 400 * s.scale, 1500, 40, false);
  m.mimic = true;
  m.vx = 0;
  m.vy = 0;
  return { s, dup, m };
}

test('mimic (0.57.0): sits still as food, springs on a cell it can eat that comes close, then hunts', () => {
  const { s, dup, m } = mimicSetup();
  assert.ok(s.mimicHidden(m), 'passes as food');
  for (let i = 0; i < 60; i++) {
    dup.x = 1500; dup.y = 1500;
    s.step(1 / 60, MAIN);
  }
  assert.ok(!m.sprung && Math.hypot(m.vx, m.vy) < 1, 'far from any cell it just sits');
  dup.x = m.x - m.radius - 20 * s.scale;
  dup.y = m.y;
  s.step(1 / 60, MAIN);
  assert.ok(m.sprung && !s.mimicHidden(m), 'it springs when a duplicate comes close');
  assert.ok(s.events.some((e) => e.type === 'mimicSpring') || m.sprung);
});

test('mimic (0.57.0): Glow exposes it and keeps it from springing or biting; it is not counted as a hunter', () => {
  const { s, dup, m } = mimicSetup();
  s.setMutation(dup, mutationOfKind('glow'));
  dup.x = m.x - 250 * s.scale; // its light reaches the mimic before it is near enough to be sprung on
  dup.y = m.y;
  s.step(1 / 60, MAIN);
  s.step(1 / 60, MAIN);
  assert.ok(m.lit > 0, 'the light reaches it');
  for (let i = 0; i < 60; i++) {
    dup.x = m.x - m.radius - 20 * s.scale;
    dup.y = m.y;
    s.step(1 / 60, MAIN);
  }
  assert.ok(m.lit > 0 && !m.sprung && !s.mimicHidden(m), 'lit, exposed and still');
  assert.ok(dup.state !== 'dying', 'a lit mimic does not bite');
  const quiet = makeSim({ enemyStartLevel: 0, hunterStartLevel: 0, mimicTier: 99 });
  run(quiet, 5);
  assert.ok(quiet.enemies.every((e) => !e.mimic), 'no mimics before their reorganize');
});

/** A thief of 5 units and a duplicate of its own size, with the main cell far to the left. */
function thiefSetup() {
  const s = mutationSim(1, { hunterIgnoreBelow: 0 });
  const dup = extras(s)[0];
  dup.x = 1500;
  dup.y = 1500;
  const t = s.spawnEnemy('prey', 1500 + 60 * s.scale, 1500, 5);
  t.thief = true;
  return { s, dup, t };
}

test('thief (0.57.0): grabs a duplicate it touches and drags it off, and the duplicate is lost if not freed', () => {
  const { s, dup, t } = thiefSetup();
  for (let i = 0; i < 150 && !t.loot; i++) {
    dup.x = 1500; dup.y = 1500;
    s.step(1 / 60, MAIN);
  }
  assert.equal(t.loot, dup, 'it takes the duplicate');
  assert.ok(s.events.some((e) => e.type === 'steal') || dup.stolenBy === t);
  const x1 = t.x;
  for (let i = 0; i < 120; i++) s.step(1 / 60, MAIN);
  assert.ok(Math.hypot(dup.x - t.x, dup.y - t.y) < dup.radius + t.radius * 2, 'the duplicate is dragged along with it');
  assert.ok(Math.hypot(t.x - MAIN.x, t.y - MAIN.y) > Math.hypot(x1 - MAIN.x, x1 - MAIN.y), 'running from the main cell');
  for (let i = 0; i < 60 * (s.config.thiefHold + 1) && dup.state !== 'dying'; i++) s.step(1 / 60, MAIN);
  assert.equal(dup.state, 'dying', 'lost when the time runs out');
});

test('thief (0.57.0): killing the thief frees the duplicate; a Tendrils link keeps it from being taken', () => {
  const a = thiefSetup();
  for (let i = 0; i < 150 && !a.t.loot; i++) {
    a.dup.x = 1500; a.dup.y = 1500;
    a.s.step(1 / 60, MAIN);
  }
  assert.ok(a.t.loot);
  a.t.dying = true;
  a.s.step(1 / 60, MAIN);
  assert.equal(a.dup.stolenBy, null);
  assert.notEqual(a.dup.state, 'dying', 'freed');
  const b = thiefSetup();
  b.s.tethered.add(b.dup);
  assert.equal(b.s.stealable(b.dup), false, 'a linked duplicate cannot be stolen');
  const none = makeSim({ enemyStartLevel: 0, hunterStartLevel: 99, thiefTier: 99 });
  run(none, 5);
  assert.ok(none.enemies.every((e) => !e.thief), 'no thieves before their reorganize');
});

test('mimic (0.59.0): springing and moving shoves the food out of its body and behind it', () => {
  const { s, dup, m } = mimicSetup();
  nutrientAt(s, m.x + 2, m.y);
  const n = s.nutrients[s.nutrients.length - 1];
  dup.x = m.x - m.radius - 20 * s.scale;
  dup.y = m.y;
  s.step(1 / 60, MAIN);
  assert.ok(m.sprung);
  assert.equal(s.nutrients.length, 2, 'the food it hid under is left behind it');
  const bait = s.nutrients[1];
  assert.ok(Math.hypot(bait.x - m.x, bait.y - m.y) >= m.radius, 'out of its body');
  assert.ok(bait.x > m.x, 'on the far side from the duplicate');
  assert.ok(bait.fling && bait.fling.vx > 0, 'flung backwards');
  n.x = m.x; n.y = m.y;
  s.step(1 / 60, MAIN);
  assert.ok(Math.hypot(n.x - m.x, n.y - m.y) > 1, 'food inside its body is pushed out');
});

test('hyper levels (0.60.0): kills by a duplicate with the hyper raise its level, and each level boosts its stats', () => {
  const s = mutationSim(1);
  const dup = extras(s)[0];
  s.setMutation(dup, s.mutationFor(0, false));
  dup.mutation = { ...dup.mutation, ability: 'quills', pair: ['spikes', 'spikes'], kind: 'spikes' };
  assert.equal(s.hyperLevel('quills'), 0);
  const base = s.hyperConfig(dup).quillCooldown;
  assert.equal(base, s.config.quillCooldown, 'level 0 changes nothing');
  const [k1, k2, k3] = s.config.hyperLevelKills;
  for (let i = 0; i < k1; i++) s.creditKill(dup);
  assert.equal(s.hyperLevel('quills'), 1);
  assert.ok(s.events.some((e) => e.type === 'hyperLevel' && e.level === 1), 'a level-up event');
  assert.ok(Math.abs(s.hyperConfig(dup).quillRange - s.config.quillRange * 1.25) < 1e-9, 'level 1: reach +25%');
  for (let i = k1; i < k3; i++) s.creditKill(dup);
  assert.equal(s.hyperLevel('quills'), 3, 'capped at 3');
  for (let i = 0; i < 50; i++) s.creditKill(dup);
  assert.equal(s.hyperLevel('quills'), 3);
  assert.ok(s.hyperConfig(dup).quillCooldown < s.config.quillCooldown * 0.75, 'level 3: fires faster');
  const plain = extras(s)[0];
  plain.mutation = null;
  assert.equal(s.hyperConfig(plain), s.config, 'a duplicate without a hyper-mutation is untouched');
  void k2;
});

test('hyper levels: the later hypers (Burr, Ravager, Happy Frenzy, Pearl) take their boosts', () => {
  const s = mutationSim(1);
  const dup = extras(s)[0];
  const [k1, , k3] = s.config.hyperLevelKills;
  const as = (ability) => { dup.mutation = { ...s.mutationFor(0, false), ability, pair: ['spikes', 'spikes'], kind: 'spikes' }; s.hyperKills.clear(); };
  as('burrs');
  assert.equal(Math.round(s.hyperConfig(dup).burrSpores), 3);
  s.hyperKills.set('burrs', k3);
  assert.equal(Math.round(s.hyperConfig(dup).burrSpores), 6, 'level 3: six spores');
  as('ravage');
  s.hyperKills.set('ravage', k1);
  assert.equal(Math.round(s.hyperConfig(dup).ravageEvery), 3);
  as('picky');
  s.hyperKills.set('picky', k3);
  assert.ok(s.hyperConfig(dup).pickyRatio > 1.5);
  as('hoard');
  s.hyperKills.set('hoard', k1);
  assert.ok(s.hyperConfig(dup).pearlLure > s.config.pearlLure);
  assert.ok(k1 >= 30 && k3 >= 200, 'levels are slow to earn');
});
