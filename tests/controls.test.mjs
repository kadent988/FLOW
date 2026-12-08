// ORIGIN controls and group behaviour (ORIGIN roadmap milestone 1, ORIGIN 0.2): hold to reorganize,
// click to gather, hunters ignore small groups, idle duplicates forage.
import test from 'node:test';
import assert from 'node:assert/strict';
import { OriginSim } from '../dist/stages/origin/OriginSim.js';

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const MOVING = { ...MAIN, vx: 300, vy: 0, speedNorm: 0.3 };
const QUIET = { fuseNeedsMutation: false, nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, wanderTurn: 0, duplicateScale: 1, antidoteChance: 0, enemyStartLevel: 99, hunterStartLevel: 99, duplicateSizeVariety: 0, despawnDistance: 1e9, zonesOn: false, currentsOn: false };

function makeSim(config = {}, seed = 1) {
  const s = new OriginSim(1000, 1000, seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.step(1 / 60, MAIN);
  return s;
}
function run(s, seconds, main = MAIN) {
  for (let i = 0; i < Math.round(seconds * 60); i++) s.step(1 / 60, main);
}
const group = (s, n) => Array.from({ length: n }, (_, i) => s.spawnExtra(500 + 30 * Math.cos(i), 500 + 30 * Math.sin(i)));
const ready = (s) => {
  s.extraEaten = s.reorganizeNeed;
  s.step(1 / 60, MAIN);
  assert.ok(s.groupReady);
};
const spread = (s) => {
  const live = s.cells.filter((c) => !c.isMain);
  return live.reduce((a, c) => a + Math.hypot(c.x - s.main.x, c.y - s.main.y), 0) / live.length;
};

test('holding reorganizes a ready group after the hold time, not before', () => {
  const s = makeSim();
  group(s, 3);
  ready(s);
  s.holding = true;
  run(s, s.config.holdDelay + s.config.holdTime * 0.8);
  assert.equal(s.phase, 'playing', 'a short press is not a reorganize');
  run(s, s.config.holdTime * 0.3);
  assert.equal(s.phase, 'fusing');
  run(s, s.config.fuseDuration + 0.1);
  assert.equal(s.level, 1);
  assert.equal(s.banked, 9);
});

test('a hold that fused must be released before the next one counts', () => {
  const s = makeSim();
  group(s, 2);
  ready(s);
  s.holding = true;
  run(s, s.config.holdDelay + s.config.holdTime + s.config.fuseDuration + 0.2);
  assert.equal(s.level, 1);
  group(s, 2);
  ready(s);
  run(s, 2);
  assert.equal(s.phase, 'playing', 'still holding from the last time');
  s.holding = false;
  run(s, 0.1);
  s.holding = true;
  run(s, s.config.holdDelay + s.config.holdTime + 0.1);
  assert.equal(s.phase, 'fusing');
});

test('holding before the group is ready does nothing: no charge, the group stays as it is', () => {
  const s = makeSim();
  group(s, 6);
  run(s, 2);
  s.holding = true;
  run(s, 1.5);
  assert.equal(s.phase, 'playing');
  assert.equal(s.charge, 0);
});

test('a half hold that is let go eases back down; nothing jumps', () => {
  const s = makeSim();
  group(s, 4);
  ready(s);
  s.holding = true;
  run(s, s.config.holdDelay + s.config.holdTime * 0.5);
  const half = s.charge;
  assert.ok(half > 0.3 && half < 0.7);
  s.holding = false;
  let last = half;
  for (let i = 0; i < 30; i++) {
    s.step(1 / 60, MAIN);
    assert.ok(s.charge <= last && last - s.charge < 0.06, 'falls smoothly');
    last = s.charge;
  }
  assert.equal(s.phase, 'playing');
});

test('the old instant click no longer reorganizes: only the hold does', () => {
  const s = makeSim();
  group(s, 2);
  ready(s);
  s.holding = true;
  s.step(1 / 60, MAIN);
  s.holding = false;
  run(s, 1);
  assert.equal(s.phase, 'playing');
  assert.equal(s.level, 0);
});

test('a click gathers wandering duplicates, then rests for a cooldown', () => {
  const s = makeSim();
  const [a, b, c] = group(s, 3);
  for (const cell of [a, b]) {
    cell.state = 'forage';
    cell.x += 400;
  }
  s.drainEvents();
  assert.equal(s.gather(), 2);
  assert.equal(a.state, 'follow');
  assert.equal(b.state, 'follow');
  assert.equal(c.state, 'follow');
  assert.ok(s.drainEvents().some((e) => e.type === 'gather' && e.count === 2));
  run(s, 3);
  assert.ok(Math.hypot(a.x - 500, a.y - 500) < 150, 'it came back');
  a.state = 'forage';
  assert.equal(s.gather(), 0, 'cooling down');
  run(s, s.config.gatherCooldown);
  a.state = 'forage'; // (it may have rejoined by itself meanwhile)
  assert.equal(s.gather(), 1);
});

test('a gather click that calls nobody back costs nothing', () => {
  const s = makeSim();
  group(s, 2);
  assert.equal(s.gather(), 0);
  assert.equal(s.gatherCooldown, 0);
});

test('gathering also frees duplicates lured by a trap', () => {
  const s = makeSim();
  const [a] = group(s, 1);
  a.state = 'forage';
  a.lured = true;
  s.gather();
  assert.equal(a.state, 'follow');
  assert.equal(a.lured, false);
});

test('hunters leave you alone while you have no duplicates', () => {
  const s = makeSim();
  const h = s.spawnEnemy('hunter', 800, 500, 40);
  run(s, 1);
  assert.ok(Math.abs(h.x - 800) < 120, `does not chase: x ${h.x.toFixed(0)}`);
  // Right on top of the main cell: no bite either.
  h.x = 500;
  h.y = 500;
  s.extraEaten = 20;
  s.drainEvents();
  s.step(1 / 60, MAIN);
  assert.equal(s.extraEaten, 20);
  assert.ok(!s.drainEvents().some((e) => e.type === 'hurt' || e.type === 'cellEaten'));
});

test('with a single duplicate, hunters hunt the group', () => {
  const s = makeSim();
  group(s, 1);
  const h = s.spawnEnemy('hunter', 800, 500, 40);
  run(s, 1);
  assert.ok(h.x < 800 - 100, `chases: x ${h.x.toFixed(0)}`);
});

test('a small group is still prey for boss minions', () => {
  const s = makeSim(); // no duplicates at all (duplicates would swarm and kill the minion)
  const m = s.spawnEnemy('hunter', 800, 500, 40);
  m.minion = true;
  run(s, 1);
  assert.ok(m.x < 800 - 100);
});

test('when the main cell is still, duplicates fetch nearby food one each, then come back', () => {
  const s = makeSim();
  const cells = group(s, 3);
  run(s, 1);
  const food = [
    { x: 700, y: 500 },
    { x: 500, y: 720 },
  ];
  for (const f of food) s.nutrients.push({ x: f.x, y: f.y, vx: 0, vy: 0, phase: 0 });
  s.nutrients.push({ x: 1400, y: 500, vx: 0, vy: 0, phase: 0 }); // too far away
  const growth = cells.map((c) => c.growth);
  run(s, 4);
  assert.equal(s.nutrients.length, 1, 'both near ones eaten, the far one left');
  assert.ok(cells.filter((c, i) => c.growth > growth[i]).length >= 1);
  assert.ok(spread(s) < 120, `back in formation: ${spread(s).toFixed(0)}`);
});

test('while the main cell moves, duplicates do not leave to forage', () => {
  const s = makeSim();
  group(s, 3);
  s.nutrients.push({ x: 600, y: 760, vx: 0, vy: 0, phase: 0 });
  let main = { ...MOVING };
  for (let i = 0; i < 120; i++) {
    main = { ...main, x: main.x + 5 };
    s.step(1 / 60, main);
  }
  assert.equal(s.nutrients.length, 1, 'the food off to the side is left alone');
});

test('a quick click never stirs the group or the electrons', () => {
  const s = makeSim();
  group(s, 6);
  ready(s);
  s.holding = true;
  run(s, s.config.holdDelay * 0.9);
  assert.equal(s.charge, 0);
  s.holding = false;
  run(s, 0.2);
  assert.equal(s.charge, 0);
});

test('a full hold brings the whole group almost onto the main cell before it fuses', () => {
  const s = makeSim();
  group(s, 8);
  ready(s);
  run(s, 1.5);
  const loose = spread(s);
  s.holding = true;
  run(s, s.config.holdDelay + s.config.holdTime * 0.95);
  assert.equal(s.phase, 'playing');
  assert.ok(spread(s) < loose * 0.5, `gathered in: ${spread(s).toFixed(1)} vs ${loose.toFixed(1)}`);
  const total = s.config.holdDelay + s.config.holdTime + s.config.fuseDuration;
  assert.ok(total > 0.9 && total < 1.3, `about a second in all: ${total}`);
});
