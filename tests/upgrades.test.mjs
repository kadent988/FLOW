// Tests for HUNT's attribute upgrades and the small hostile "nipper" fish. Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HuntSim } from '../dist/stages/hunt/HuntSim.js';

const Y = 600;
const FISH = { x: 0, y: Y, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const NOTHING = { shrimp: 0, flatfish: 0, snail: 0, starfish: 0, urchin: 0, stargazer: 0 };
const QUIET = { preyCount: 0, predatorBase: 0, predatorPerStep: 0, sharkMax: 0, eelDenChance: 0, bottomCounts: NOTHING };

function makeSim(config = {}, seed = 1) {
  const s = new HuntSim(seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.reset(0, Y);
  return s;
}
function species(s, kind) {
  return s.config.species.find((sp) => sp.kind === kind);
}
/** Put one fish of this kind in front of the mouth and let the sim eat it. */
function eat(s, kind, fish = FISH) {
  s.spawnSchool(true, species(s, kind));
  const p = s.prey[s.prey.length - 1];
  s.prey = s.prey.filter((q) => q === p || q.school !== p.school);
  p.x = fish.x + Math.cos(fish.heading) * s.fishLength * 0.12;
  p.y = fish.y + Math.sin(fish.heading) * s.fishLength * 0.12;
  p.nip = 99; // a nipper placed at the mouth must not nip first
  s.update(1 / 60, fish);
  return s.drainEvents();
}
/** Crabs walk on the seabed, so the fish goes down to one and faces it. */
function eatCrab(s) {
  const k = s.spawnCrab(false, 0);
  s.update(1 / 60, { ...FISH, y: 0 });
  s.drainEvents();
  const fish = { ...FISH, x: k.x - s.fishLength * 0.12, y: k.y };
  s.update(1 / 60, fish);
  return s.drainEvents();
}

test('eating gives upgrade points; once there are enough the fish is primed', () => {
  const s = makeSim({ upgradeCost: 3 });
  assert.equal(s.primed, false);
  eat(s, 'sardine');
  eat(s, 'sardine');
  assert.equal(s.upgradePoints, 2);
  assert.equal(s.primed, false);
  const ev = eat(s, 'sardine');
  assert.equal(s.primed, true);
  assert.ok(ev.some((e) => e.type === 'primed'));
  assert.equal(s.upgradeCount, 0, 'reaching the points does not upgrade by itself');
});

test('the next thing eaten after being primed decides the upgrade', () => {
  for (const [what, attr] of [['sardine', 'speed'], ['tang', 'speed'], ['nipper', 'stab'], ['seahorse', 'vitality'], ['crab', 'armour']]) {
    const s = makeSim({ upgradeCost: 1 });
    eat(s, 'sardine'); // 1 point: primed
    assert.equal(s.primed, true);
    const ev = what === 'crab' ? eatCrab(s) : eat(s, what);
    const up = ev.find((e) => e.type === 'upgrade');
    assert.ok(up, `${what} should upgrade something`);
    assert.equal(up.attribute, attr, `${what} upgrades ${attr}`);
    assert.equal(s.levels[attr], 1);
    assert.equal(s.upgradeCount, 1);
  }
});

test('each upgrade costs more, and an attribute stops at its maximum', () => {
  const s = makeSim({ upgradeCost: 2, upgradeCostGrowth: 1, upgradeMax: 2 });
  assert.equal(s.upgradeCost, 2);
  for (let i = 0; i < 40; i++) eat(s, 'sardine');
  assert.equal(s.levels.speed, 2, 'speed capped');
  assert.equal(s.upgradeCost, 4);
  assert.equal(s.primed, true, 'the upgrade waits for something else');
  eatCrab(s);
  assert.equal(s.levels.armour, 1);
});

test('upgrades survive a regression', () => {
  const s = makeSim({ upgradeCost: 1, stepFood: [3, 99] });
  eat(s, 'sardine');
  eat(s, 'sardine');
  eat(s, 'sardine');
  assert.equal(s.step, 1);
  assert.ok(s.levels.speed >= 1);
  const before = s.levels.speed;
  s.hurt(5);
  assert.equal(s.step, 0);
  assert.equal(s.levels.speed, before);
});

test('speed upgrade gives a push on top of swimming', () => {
  const s = makeSim({ speedPerLevel: 0.1 });
  assert.equal(s.speedBoost, 0);
  s.levels.speed = 2;
  assert.ok(Math.abs(s.speedBoost - 0.2) < 1e-9);
});

test('armour takes a share off every bite', () => {
  const a = makeSim({ armourPerLevel: 0.25 });
  const b = makeSim({ armourPerLevel: 0.25 });
  b.levels.armour = 2;
  a.hurt(0.4);
  b.hurt(0.4);
  assert.ok(Math.abs(1 - a.health - 0.4) < 1e-9);
  assert.ok(Math.abs(1 - b.health - 0.2) < 1e-9);
});

test('vitality makes health return faster', () => {
  const a = makeSim();
  const b = makeSim();
  b.levels.vitality = 2;
  for (const s of [a, b]) {
    s.health = 0.5;
    s.sinceBite = 99;
    for (let i = 0; i < 60; i++) s.update(1 / 60, FISH);
  }
  assert.ok(b.health - 0.5 > (a.health - 0.5) * 1.8);
});

/** A predator lying across the fish's path, its middle just ahead of the nose. */
function predatorAhead(s) {
  const q = s.spawnPredator(0, Y);
  q.heading = Math.PI / 2; // swimming down, side-on to the fish
  q.x = s.fishLength * 0.2;
  q.y = Y + q.length * 0.4;
  q.state = 'patrol';
  return q;
}
const FAST = { ...FISH, vx: 900, speedNorm: 0.9 };

test('without the stab upgrade, ramming a predator does nothing to it', () => {
  const s = makeSim();
  const q = predatorAhead(s);
  s.update(1 / 60, FAST);
  assert.equal(q.wounds, undefined);
});

test('stab: ramming a predator fast wounds it and it flees; enough stabs kill it', () => {
  const s = makeSim({ stabHealth: 3 });
  s.levels.stab = 2;
  const q = predatorAhead(s);
  s.update(1 / 60, FAST);
  let ev = s.drainEvents();
  assert.ok(ev.some((e) => e.type === 'stab' && !e.killed));
  assert.equal(q.wounds, 1);
  assert.equal(q.state, 'sated', 'a stabbed predator turns away');
  assert.ok(s.predators.includes(q));
  q.state = 'patrol';
  q.x = s.fishLength * 0.2;
  q.y = Y + q.length * 0.4;
  const food = s.food;
  s.update(1 / 60, FAST);
  ev = s.drainEvents();
  assert.ok(ev.some((e) => e.type === 'stab' && e.killed));
  assert.ok(!s.predators.includes(q), 'killed predators are gone');
  assert.ok(s.food > food, 'and eaten');
});

test('stab needs speed, and never works on a lunging predator', () => {
  const s = makeSim();
  s.levels.stab = 3;
  const q = predatorAhead(s);
  s.update(1 / 60, { ...FISH, speedNorm: 0.2 });
  assert.equal(q.wounds, undefined, 'too slow');
  q.state = 'lunge';
  q.timer = 0.5;
  s.update(1 / 60, FAST);
  assert.equal(q.wounds, undefined, 'lunging');
});

test('nippers dart in, nip once, then back off', () => {
  const s = makeSim();
  s.spawnSchool(true, species(s, 'nipper'));
  const n = s.prey.filter((p) => p.kind === 'nipper');
  assert.ok(n.length >= 2 && n.every((p) => p.hostile));
  for (const p of n) {
    p.x = -250; // behind the fish, so they reach its body rather than its mouth
    p.y = Y;
  }
  let nips = 0;
  for (let i = 0; i < 180; i++) {
    s.update(1 / 60, FISH);
    nips += s.drainEvents().filter((e) => e.type === 'nip').length;
  }
  assert.ok(nips >= 1, 'they reached the fish');
  assert.ok(nips <= n.length * 2, 'each backs off after a nip');
  assert.ok(s.health < 1);
});
