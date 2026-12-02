// Tests for HUNT's rules (HuntSim). Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HuntSim } from '../dist/stages/hunt/HuntSim.js';

/** The ocean is seen from the side: the surface is y = 0, so the test fish swims at depth 600. */
const Y = 600;
const FISH = { x: 0, y: Y, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
/** No prey or predators appear on their own; tests place them by hand. */
const NOTHING = { shrimp: 0, flatfish: 0, snail: 0, starfish: 0, urchin: 0, stargazer: 0 };
const QUIET = { swimEelMax: 0, rayMax: 0, preyCount: 0, predatorBase: 0, predatorPerStep: 0, sharkMax: 0, eelDenChance: 0, bottomCounts: NOTHING };

function makeSim(config = {}, seed = 1) {
  const s = new HuntSim(seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.reset(0, Y);
  return s;
}
function run(s, seconds, fish = FISH) {
  for (let i = 0; i < Math.round(seconds * 60); i++) s.update(1 / 60, fish);
}
/** Put one prey right in front of the fish's mouth (and remove the rest of its school). */
function preyAtMouth(s, fish = FISH) {
  s.spawnSchool(true, s.config.species[0]); // sardines: 1 food each
  const p = s.prey[s.prey.length - 1];
  s.prey = s.prey.filter((q) => q === p || q.school !== p.school);
  p.x = fish.x + Math.cos(fish.heading) * s.fishLength * 0.12;
  p.y = fish.y + Math.sin(fish.heading) * s.fishLength * 0.12;
  return p;
}
/** A predator that is already facing the fish from the right. */
function predatorFacing(s, x = 400) {
  const q = s.spawnPredator(x, Y);
  q.heading = Math.PI;
  return q;
}

test('eating enough prey evolves the fish one step, and it gets bigger', () => {
  const s = makeSim();
  const before = s.fishLength;
  const need = s.foodNeeded;
  const events = [];
  for (let i = 0; i < need; i++) {
    preyAtMouth(s);
    s.update(1 / 60, FISH);
    events.push(...s.drainEvents());
  }
  assert.equal(s.step, 1);
  assert.equal(events.filter((e) => e.type === 'eat').length, need);
  assert.equal(events.filter((e) => e.type === 'evolve').length, 1);
  assert.ok(s.fishLength > before * 1.2);
});

test('prey a little to the side of the mouth are not eaten; the fish has to aim', () => {
  const s = makeSim();
  const p = preyAtMouth(s);
  p.y += s.fishLength * 0.6;
  s.update(1 / 60, FISH);
  assert.equal(p.eaten, false);
});

test('prey dart away from the fish when it comes close', () => {
  const s = makeSim();
  s.spawnSchool(true);
  const p = s.prey[0];
  p.x = 100;
  p.y = Y;
  run(s, 0.4);
  assert.ok(p.x > 160, `prey at ${p.x.toFixed(0)} should have fled`);
});

test('a school stays together when nothing threatens it', () => {
  const s = makeSim();
  s.fishX = 5000;
  s.fishY = 5000;
  s.spawnSchool(false);
  run(s, 5, { ...FISH, x: 5000, y: 5000 });
  const members = s.prey.filter((p) => !p.eaten);
  assert.ok(members.length > 0);
  const cx = members.reduce((t, p) => t + p.x, 0) / members.length;
  const cy = members.reduce((t, p) => t + p.y, 0) / members.length;
  for (const p of members) assert.ok(Math.hypot(p.x - cx, p.y - cy) < 250, 'stays with the school');
});

test('a predator stalks, winds up visibly, then lunges in a straight line', () => {
  const s = makeSim();
  const q = predatorFacing(s, 500);
  const seen = new Set();
  let lungeHeading = null;
  let straight = true;
  for (let i = 0; i < 240; i++) {
    s.update(1 / 60, FISH);
    seen.add(q.state);
    if (q.state === 'lunge') {
      if (lungeHeading === null) lungeHeading = q.heading;
      else if (Math.abs(q.heading - lungeHeading) > 1e-9) straight = false;
    }
    if (q.state === 'sated' || q.state === 'rest') break;
  }
  for (const st of ['stalk', 'windup', 'lunge']) assert.ok(seen.has(st), `went through ${st}`);
  assert.ok(straight, 'the lunge does not steer');
});

test('a fish that holds still is bitten; one that swerves once the lunge starts escapes', () => {
  const still = makeSim();
  predatorFacing(still);
  run(still, 3);
  assert.ok(still.health < 1, 'the still fish was bitten');

  const swerve = makeSim();
  const q = predatorFacing(swerve);
  let y = Y;
  let dodging = false;
  for (let i = 0; i < 180; i++) {
    if (q.state === 'lunge') dodging = true;
    if (dodging) y += 900 / 60; // swim sideways at speed once the lunge is committed
    swerve.update(1 / 60, { ...FISH, y, vy: dodging ? 900 : 0, heading: dodging ? Math.PI / 2 : 0, speedNorm: dodging ? 0.9 : 0 });
    if (q.state === 'rest') break;
  }
  assert.equal(swerve.health, 1, 'the swerving fish escaped the lunge');
});

test('a bite costs health, which comes back slowly when left alone', () => {
  const s = makeSim();
  predatorFacing(s);
  run(s, 3);
  const bitten = s.health;
  assert.ok(bitten < 1 && bitten > 0);
  s.predators = [];
  const since = s.sinceBite;
  run(s, Math.max(0, s.config.regenDelay - since - 0.5));
  assert.ok(Math.abs(s.health - bitten) < 1e-9, 'not right away');
  run(s, 5);
  assert.ok(s.health > bitten + 0.1, 'then it returns');
});

test('running out of health regresses exactly one step, followed by a recovery window', () => {
  const s = makeSim();
  s.step = 3;
  s.health = 0.1;
  predatorFacing(s);
  const events = [];
  for (let i = 0; i < 180; i++) {
    s.update(1 / 60, FISH);
    events.push(...s.drainEvents());
  }
  assert.equal(events.filter((e) => e.type === 'regress').length, 1);
  assert.equal(s.step, 2, 'one step, never a cascade');
  // Several predators right on top of the fish during the recovery window cannot bite.
  s.health = 1;
  for (let i = 0; i < 4; i++) s.spawnPredator(5, Y).heading = Math.PI;
  run(s, s.config.recoveryTime * 0.5);
  assert.equal(s.step, 2);
  assert.equal(s.health, 1);
});

test('regressing at the first step loses progress but no step', () => {
  const s = makeSim();
  s.food = 5;
  s.health = 0.1;
  predatorFacing(s);
  run(s, 3);
  assert.equal(s.step, 0);
  assert.equal(s.food, 0);
  assert.ok(s.recovery > 0);
});

test('the top step is announced once and the fish stops evolving there', () => {
  const s = makeSim();
  s.step = s.topStep - 1;
  s.food = s.foodNeeded - 6;
  const events = [];
  for (let i = 0; i < 40; i++) {
    preyAtMouth(s);
    s.update(1 / 60, FISH);
    events.push(...s.drainEvents());
  }
  assert.equal(s.step, s.topStep);
  assert.equal(events.filter((e) => e.type === 'top').length, 1);
});

test('prey and predators keep appearing around the player, beyond the screen after the start', () => {
  const s = new HuntSim(4);
  s.resize(1778, 1000, 1);
  s.reset(0, Y);
  s.update(1 / 60, FISH);
  assert.ok(s.prey.length >= s.config.preyCount, 'the start is stocked');
  const nearestStart = Math.min(...s.prey.map((p) => Math.hypot(p.x, p.y - Y)));
  assert.ok(nearestStart > 100, 'nothing spawns right on top of the fish');
  const seen = new Set([...s.prey.map((p) => p.id), ...s.predators.map((p) => p.id)]);
  let nearestNew = Infinity;
  let x = 0;
  for (let i = 0; i < 60 * 20; i++) {
    x += 12;
    s.update(1 / 60, { ...FISH, x, vx: 720, speedNorm: 0.7 });
    for (const o of [...s.prey, ...s.predators]) {
      if (seen.has(o.id)) continue;
      seen.add(o.id);
      nearestNew = Math.min(nearestNew, Math.abs(o.x - x));
    }
  }
  assert.ok(nearestNew > s.spawnRadius() - 100, `something appeared ${nearestNew.toFixed(0)} away (screen corner ${s.spawnRadius().toFixed(0)})`);
  const aliveNear = s.prey.filter((p) => !p.eaten && Math.abs(p.x - x) < s.spawnRadius() * 2).length;
  assert.ok(aliveNear > s.config.preyCount * 0.5, 'still plenty of prey after travelling');
});

test('more predators come as the fish evolves', () => {
  const s = makeSim({ predatorBase: 1, predatorPerStep: 0.75, predatorMax: 4 });
  s.update(1 / 60, FISH);
  const at0 = s.predators.length;
  s.step = 4;
  s.update(1 / 60, FISH);
  assert.equal(at0, 1);
  assert.equal(s.predators.length, 4);
});

test('the same seed gives the same ocean', () => {
  const a = new HuntSim(9);
  const b = new HuntSim(9);
  for (const s of [a, b]) {
    s.resize(1000, 1000, 1);
    s.reset(0, Y);
    run(s, 2);
  }
  assert.deepEqual(
    a.prey.map((p) => [p.x, p.y]),
    b.prey.map((p) => [p.x, p.y]),
  );
});

// ---- Burst ability (owner-approved: may push the fish beyond the shared handling) ----

test('the burst is learned with the first speed upgrade (schooling prey), announced once', () => {
  const s = makeSim({ upgradeCost: 3 });
  assert.equal(s.requestBurst(0), false, 'not known at the start');
  const events = [];
  for (let i = 0; i < 10; i++) {
    preyAtMouth(s);
    s.update(1 / 60, FISH);
    events.push(...s.drainEvents());
  }
  assert.ok(s.levels.speed >= 1);
  assert.equal(events.filter((e) => e.type === 'unlock').length, 1);
  assert.equal(s.requestBurst(0), true);
});

test('a burst pushes along the heading, fades quickly, and needs to recharge', () => {
  const s = makeSim();
  s.levels.speed = 1;
  assert.equal(s.requestBurst(Math.PI / 2), true);
  assert.ok(s.burstVy > 500 && Math.abs(s.burstVx) < 1e-6, 'pushes along the heading');
  assert.equal(s.requestBurst(0), false, 'cannot burst again straight away');
  run(s, 0.6);
  assert.ok(Math.hypot(s.burstVx, s.burstVy) < 100, 'the push fades within about half a second');
  const events = [];
  for (let i = 0; i < 60 * 3; i++) {
    s.update(1 / 60, FISH);
    events.push(...s.drainEvents());
  }
  assert.equal(events.filter((e) => e.type === 'burstReady').length, 1, 'announces when recharged');
  assert.equal(s.requestBurst(0), true);
});

test('the burst grows stronger and recharges faster with more speed upgrades', () => {
  const low = makeSim();
  low.levels.speed = 1;
  low.requestBurst(0);
  const high = makeSim();
  high.levels.speed = high.config.upgradeMax;
  high.requestBurst(0);
  assert.ok(high.burstVx > low.burstVx * 1.3, `${high.burstVx.toFixed(0)} vs ${low.burstVx.toFixed(0)}`);
  assert.ok(high.burstCooldown < low.burstCooldown * 0.7);
});

test('regressing keeps the burst (upgrades are kept)', () => {
  const s = makeSim();
  s.step = 1;
  s.levels.speed = 1;
  s.health = 0.1;
  predatorFacing(s);
  run(s, 3);
  assert.equal(s.step, 0);
  assert.equal(s.hasBurst, true);
});

test('a well-timed burst out of the way escapes a lunge', () => {
  const s = makeSim();
  s.levels.speed = 1;
  const q = predatorFacing(s);
  let y = Y;
  for (let i = 0; i < 180; i++) {
    if (q.state === 'lunge' && s.burstReady) s.requestBurst(Math.PI / 2);
    y += s.burstVy / 60; // the stage adds the push to the fish's position
    s.update(1 / 60, { ...FISH, y, vy: s.burstVy, heading: Math.PI / 2 });
    if (q.state === 'rest') break;
  }
  assert.equal(s.health, 1, 'escaped');
});
