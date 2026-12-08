// ORIGIN "Mass and endless growth" (0.7): a reorganize adds up the mass of the group; you keep your size
// and the world shrinks around you; outgrown enemies drift together into clumps, and tiny ones fade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim } from '../dist/stages/origin/OriginSim.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const QUIET = { fuseNeedsMutation: false, tiers: false, nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0, antidoteChance: 0, enemyStartLevel: 99, hunterStartLevel: 99, duplicateSizeVariety: 0, zonesOn: false, currentsOn: false };
function makeSim(config = {}, seed = 1) {
  const s = new OriginSim(1000, 1000, seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  return s;
}
function run(s, seconds) {
  for (let i = 0; i < Math.round(seconds * 60); i++) s.step(1 / 60, MAIN);
}
/** A group of n duplicates around the main cell, then a full reorganize; returns the rescale event. */
function reorganize(s, n) {
  for (let i = 0; i < n; i++) s.spawnExtra(480 + i * 6, 520);
  s.extraEaten = s.reorganizeNeed;
  s.step(1 / 60, MAIN);
  const massNow = () => s.cells.filter((c) => c.state !== 'dying').reduce((a, c) => a + c.radius * c.radius, 0);
  let mass = massNow();
  assert.equal(s.requestFuse(), true);
  const events = [];
  for (let i = 0; i < 90 && s.phase !== 'playing'; i++) {
    if (s.cells.length > 1) mass = massNow(); // the group's mass on the frame it fuses
    s.step(1 / 60, MAIN);
    events.push(...s.drainEvents());
  }
  for (let i = 0; i < 90 && s.level === 0; i++) {
    s.step(1 / 60, MAIN);
    events.push(...s.drainEvents());
  }
  return { mass, rescale: events.find((e) => e.type === 'rescale') };
}

test('mass growth is on, and the main cell grows on screen with each reorganize (entry 117)', () => {
  const s = makeSim();
  assert.equal(s.config.massGrowth, true);
  assert.equal(s.sizeTier, 0);
  reorganize(s, 8);
  const first = s.main.radius;
  assert.equal(s.level, 1);
  reorganize(s, 8);
  assert.equal(s.level, 2);
  const grow = (1 + 2 * s.config.mainGrowPerLevel) / (1 + s.config.mainGrowPerLevel);
  assert.ok(Math.abs(s.main.radius / first / grow - 1) < 0.02, `${first.toFixed(2)} -> ${s.main.radius.toFixed(2)}`);
});

test('a reorganize shrinks the world by the mass gained: your radius / sqrt(group mass)', () => {
  const s = makeSim();
  const { mass, rescale } = reorganize(s, 10);
  assert.ok(rescale, 'a rescale event');
  const expected = s.main.radius / Math.sqrt(mass);
  assert.ok(Math.abs(rescale.f / expected - 1) < 0.04, // cells still grow on the last frame
    `f ${rescale.f.toFixed(4)} vs ${expected.toFixed(4)}`);
  assert.ok(rescale.f < 0.8, `ten duplicates is a big step (f ${rescale.f.toFixed(2)})`);
});

test('the world shrinks about the main cell: enemies and food move in and get smaller', () => {
  const s = makeSim({ despawnDistance: 1e9 });
  s.nutrients.push({ x: 700, y: 500, vx: 0, vy: 0, phase: 0, size: 2 });
  const e = s.spawnEnemy('prey', 200, 500, 30);
  e.vx = e.vy = 0;
  const units = e.units;
  const { rescale } = reorganize(s, 6);
  const f = rescale.f;
  const n = s.nutrients.find((q) => q.x !== 700);
  assert.ok(n && Math.abs(n.size - 2 * f) < 1e-6, 'food shrank');
  assert.ok(Math.abs(e.units - units * f) < 1e-6, 'enemy shrank');
  assert.ok(Math.abs(e.x - s.main.x) < 300 * 0.95, 'enemy moved in');
});

test('outgrown enemies drift together and merge into one harmless clump of their mass', () => {
  const s = makeSim({ despawnDistance: 1e9 });
  const tiny = 0.08 * s.config.baseRadius;
  const a = s.spawnEnemy('hunter', 450, 850, tiny);
  const b = s.spawnEnemy('prey', 550, 850, tiny);
  for (const e of [a, b]) e.home = tiny;
  assert.ok(s.outgrown(a) && s.outgrown(b));
  const home = Math.hypot(a.home, b.home);
  run(s, 4);
  const alive = [a, b].filter((e) => !e.dying);
  assert.equal(alive.length, 1, 'merged');
  assert.equal(alive[0].kind, 'prey', 'a clump is harmless');
  assert.ok(Math.abs(alive[0].home - home) < 1e-6, 'mass adds up (its size eases toward this)');
});

test('enemies shrunk below the fade size fade away; a normal one stays', () => {
  const s = makeSim({ despawnDistance: 1e9 });
  const base = s.config.baseRadius;
  const small = s.spawnEnemy('prey', 700, 500, base * 0.06);
  const big = s.spawnEnemy('prey', 300, 500, base * 2);
  small.home = base * 0.06;
  big.home = base * 2;
  s.rescaleWorld(0.5, 500, 500);
  assert.equal(small.dying, true);
  assert.equal(big.dying, false);
  assert.ok(Math.abs(big.x - 400) < 1e-6);
});

test('only things far smaller than you clump (owner: you meet what you outgrew for longer)', () => {
  const s = makeSim({ despawnDistance: 1e9 });
  const e = s.spawnEnemy('prey', 300, 800, 0.2 * s.config.baseRadius);
  e.home = 0.2 * s.config.baseRadius;
  assert.equal(s.outgrown(e), false);
  e.home = 0.1 * s.config.baseRadius;
  assert.equal(s.outgrown(e), true);
});
