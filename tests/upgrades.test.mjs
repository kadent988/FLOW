// Tests for HUNT's upgrades, abilities, kill abilities and hostile fish (nipper, swimming eel, stingray).
// Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HuntSim, KILL_ABILITY } from '../dist/stages/hunt/HuntSim.js';

const Y = 600;
const FISH = { x: 0, y: Y, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const NOTHING = { shrimp: 0, flatfish: 0, snail: 0, starfish: 0, urchin: 0, stargazer: 0 };
const QUIET = { preyCount: 0, predatorBase: 0, predatorPerStep: 0, sharkMax: 0, swimEelMax: 0, rayMax: 0, crabCount: 0, eelDenChance: 0, bottomCounts: NOTHING };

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

// ---- Points and choosing ----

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
  for (const [what, attr] of [['sardine', 'speed'], ['tang', 'speed'], ['nipper', 'stab'], ['seahorse', 'vitality'], ['grouper', 'tough'], ['crab', 'curl']]) {
    const s = makeSim({ upgradeCost: 1 });
    s.step = 2; // groupers are too big before step 2
    eat(s, 'sardine'); // 1 point: primed
    assert.equal(s.primed, true);
    const ev = what === 'crab' ? eatCrab(s) : eat(s, what);
    const up = ev.find((e) => e.type === 'upgrade');
    assert.ok(up, `${what} should upgrade something`);
    assert.equal(up.attribute, attr, `${what} upgrades ${attr}`);
    assert.equal(s.levels[attr], 1);
  }
});

test('each upgrade costs more; abilities stop at 3 levels, plain boosts at 5', () => {
  const s = makeSim({ upgradeCost: 2, upgradeCostGrowth: 1 });
  assert.equal(s.upgradeCost, 2);
  for (let i = 0; i < 60; i++) eat(s, 'sardine');
  assert.equal(s.levels.speed, 3, 'speed capped');
  assert.equal(s.upgradeCost, 5);
  assert.equal(s.primed, true, 'the upgrade waits for something else');
  eatCrab(s);
  assert.equal(s.levels.curl, 1);
  assert.equal(s.maxLevel('swift'), 5);
  assert.equal(s.maxLevel('curl'), 3);
});

test('upgrades survive a regression', () => {
  const s = makeSim({ upgradeCost: 1, stepFood: [3, 99] });
  eat(s, 'sardine');
  eat(s, 'sardine');
  eat(s, 'sardine');
  assert.equal(s.step, 1);
  const before = s.levels.speed;
  assert.ok(before >= 1);
  s.hurt(5);
  assert.equal(s.step, 0);
  assert.equal(s.levels.speed, before);
});

// ---- Effects ----

test('speed and swift give a push on top of swimming', () => {
  const s = makeSim({ speedPerLevel: 0.1, swiftPerLevel: 0.04 });
  assert.equal(s.speedBoost, 0);
  s.levels.speed = 2;
  s.levels.swift = 1;
  assert.ok(Math.abs(s.speedBoost - 0.24) < 1e-9);
});

test('tough takes a share off every hit', () => {
  const a = makeSim({ toughPerLevel: 0.1 });
  const b = makeSim({ toughPerLevel: 0.1 });
  b.levels.tough = 2;
  a.hurt(0.4);
  b.hurt(0.4);
  assert.ok(Math.abs(1 - a.health - 0.4) < 1e-9);
  assert.ok(Math.abs(1 - b.health - 0.32) < 1e-9);
});

test('vitality heals all the time, even right after a bite', () => {
  const a = makeSim();
  const b = makeSim();
  b.levels.vitality = 2;
  for (const s of [a, b]) {
    s.health = 0.5;
    s.sinceBite = 0;
    for (let i = 0; i < 60; i++) s.update(1 / 60, FISH);
  }
  assert.equal(a.health, 0.5, 'no healing yet without vitality');
  assert.ok(b.health > 0.53);
});

test('growth gives more food toward evolving', () => {
  const a = makeSim();
  const b = makeSim({ growthPerLevel: 0.5 });
  b.levels.growth = 2;
  eat(a, 'tang');
  eat(b, 'tang');
  assert.equal(b.food, a.food * 2);
});

test('shrimp give swift and flatfish give growth', () => {
  for (const [kind, attr] of [['shrimp', 'swift'], ['flatfish', 'growth']]) {
    const s = makeSim({ upgradeCost: 1, bottomCounts: { ...NOTHING, [kind]: 1 } });
    s.upgradePoints = 5;
    // Seabed creatures appear around the fish; find one and swim the mouth onto it.
    s.update(1 / 60, FISH);
    const b = s.seabed.creatures.find((c) => c.kind === kind);
    assert.ok(b, kind + ' exists');
    for (let i = 0; i < 4 && !b.eaten; i++) {
      s.update(1 / 60, { ...FISH, x: b.x - s.fishLength * 0.12, y: b.y - b.size * 0.15 });
    }
    assert.ok(b.eaten, kind + ' eaten');
    assert.equal(s.levels[attr], 1, kind + ' gives ' + attr);
  }
});

// ---- Curl (right click) ----

test('curl: learned from crabs, blocks every attack for a moment, then recharges', () => {
  const s = makeSim();
  assert.equal(s.requestCurl(), false, 'not known');
  s.levels.curl = 1;
  assert.equal(s.requestCurl(), true);
  assert.equal(s.curled, true);
  s.hurt(0.5);
  const ev = s.drainEvents();
  assert.equal(s.health, 1, 'blocked');
  assert.ok(ev.some((e) => e.type === 'block'));
  assert.equal(s.requestCurl(), false, 'not again straight away');
  for (let i = 0; i < 60 * 8; i++) s.update(1 / 60, FISH);
  assert.equal(s.curled, false);
  assert.equal(s.curlReady, true);
});

test('a predator that bites a curled fish glances off', () => {
  const s = makeSim();
  s.levels.curl = 3;
  const q = s.spawnPredator(s.fishLength * 0.1, Y);
  q.heading = Math.PI;
  s.requestCurl();
  s.update(1 / 60, FISH);
  assert.equal(s.health, 1);
  assert.equal(q.state, 'sated');
});

// ---- Spike (nipper) and kill abilities ----

/** An enemy lying across the fish's path, its body just ahead of the nose. */
function enemyAhead(s, kind = 'hunter') {
  const q = s.spawnPredator(0, Y, kind);
  q.heading = Math.PI / 2; // side-on to the fish
  q.x = s.fishLength * 0.12;
  q.y = kind === 'ray' ? Y : Y + q.length * 0.3; // head below, body crossing the path
  q.state = 'patrol';
  return q;
}
const FAST = { ...FISH, vx: 900, speedNorm: 0.9 };

test('without the spike, ramming an enemy does nothing to it', () => {
  const s = makeSim();
  const q = enemyAhead(s);
  s.update(1 / 60, FAST);
  assert.ok(!q.dead);
});

test('a spike kill of each kind teaches its own ability', () => {
  const learned = new Set();
  for (const kind of ['hunter', 'shark', 'eel', 'ray']) {
    const s = makeSim({ stabHits: { hunter: 1, shark: 1, eel: 1, ray: 1 } });
    s.levels.stab = 1;
    const q = enemyAhead(s, kind);
    const food = s.food;
    s.update(1 / 60, FAST);
    const ev = s.drainEvents();
    assert.ok(q.dead && !s.predators.includes(q), kind + ' killed');
    assert.ok(ev.some((e) => e.type === 'stab' && e.species === kind));
    assert.ok(s.food > food, 'and eaten');
    const ab = KILL_ABILITY[kind];
    assert.equal(s.levels[ab], 1, kind + ' teaches ' + ab);
    assert.ok(ev.some((e) => e.type === 'upgrade' && e.kill && e.attribute === ab));
    learned.add(ab);
  }
  assert.equal(learned.size, 4, 'four different abilities');
});

test('each kind takes its own number of hits: predator 3, shark 5', () => {
  for (const [kind, hits] of [['hunter', 3], ['shark', 5], ['eel', 2], ['ray', 2]]) {
    const s = makeSim();
    s.levels.stab = 3;
    const q = enemyAhead(s, kind);
    for (let i = 1; i <= hits; i++) {
      assert.ok(!q.dead, kind + ' alive before hit ' + i);
      q.hitGap = 0;
      q.state = 'patrol';
      q.x = s.fishLength * 0.12;
      q.y = kind === 'ray' ? Y : Y + q.length * 0.3;
      q.heading = Math.PI / 2;
      s.update(1 / 60, FAST);
      assert.equal(q.wounds, i, kind + ' hit ' + i);
    }
    assert.ok(q.dead, kind + ' dies on hit ' + hits);
  }
});

test('one ram counts once; a wounded predator flees, a wounded shark strikes back', () => {
  const s = makeSim();
  s.levels.stab = 1;
  const q = enemyAhead(s);
  s.update(1 / 60, FAST);
  s.update(1 / 60, FAST);
  assert.equal(q.wounds, 1, 'not hit twice by the same ram');
  assert.equal(q.state, 'sated');
  const t = makeSim();
  t.levels.stab = 1;
  const k = enemyAhead(t, 'shark');
  t.update(1 / 60, FAST);
  assert.equal(k.wounds, 1);
  assert.equal(k.state, 'windup', 'the shark winds up to bite back at once');
  let bitten = false;
  for (let i = 0; i < 60 && !bitten; i++) {
    t.update(1 / 60, FISH);
    bitten = t.drainEvents().some((e) => e.type === 'bite');
  }
  assert.ok(bitten, 'and bites a fish that stays put');
});

test('the spike also kills a lunging predator, but needs some speed', () => {
  const s = makeSim({ stabHits: { hunter: 1, shark: 1, eel: 1, ray: 1 } });
  s.levels.stab = 1;
  const q = enemyAhead(s);
  s.update(1 / 60, { ...FISH, speedNorm: 0.1 });
  assert.ok(!q.dead, 'too slow');
  q.state = 'lunge';
  q.timer = 0.5;
  q.x = s.fishLength * 0.12;
  q.y = Y + q.length * 0.3;
  s.update(1 / 60, FAST);
  assert.ok(q.dead, 'killed mid-lunge');
});

test('jaws reach further; menace makes enemies notice later', () => {
  const s = makeSim();
  const near = s.huntParams('hunter').sight;
  s.levels.menace = 2;
  assert.ok(s.huntParams('hunter').sight < near * 0.7);
  // Jaws: a sardine just beyond normal reach is caught.
  const a = makeSim();
  const b = makeSim();
  b.levels.jaws = 3;
  for (const t of [a, b]) {
    t.spawnSchool(true, species(t, 'sardine'));
    const p = t.prey[t.prey.length - 1];
    t.prey = [p];
    p.x = t.fishLength * 0.42;
    p.y = Y;
    t.update(1 / 60, FISH);
  }
  assert.equal(a.prey[0].eaten, false);
  assert.equal(b.prey[0].eaten, true);
});

test('shock: a biter is stunned and its bite is weaker', () => {
  const a = makeSim();
  const b = makeSim();
  b.levels.shock = 2;
  const qs = [];
  for (const s of [a, b]) {
    const q = s.spawnPredator(s.fishLength * 0.1, Y);
    q.heading = Math.PI;
    q.state = 'lunge';
    q.timer = 0.3;
    q.speed = 0;
    s.update(1 / 60, FISH);
    qs.push(q);
  }
  assert.ok(1 - b.health < (1 - a.health) * 0.6);
  assert.ok(qs[1].timer >= b.config.shockStun - 0.1);
});

test('barb: an enemy that catches the back half of the fish is stung to death', () => {
  const s = makeSim();
  s.levels.barb = 1;
  const q = s.spawnPredator(-s.fishLength * 0.75, Y);
  q.heading = 0; // chasing from behind
  q.state = 'stalk';
  s.update(1 / 60, FISH);
  assert.ok(q.dead);
  assert.equal(s.health, 1);
  assert.equal(s.levels.menace, 0, 'barb kills teach nothing');
});

// ---- Hostile fish ----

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

test('swimming eels and stingrays hunt the fish and bite', () => {
  for (const kind of ['eel', 'ray']) {
    const s = makeSim();
    const q = s.spawnPredator(450, Y, kind);
    q.heading = Math.PI;
    let bitten = false;
    for (let i = 0; i < 60 * 6 && !bitten; i++) {
      s.update(1 / 60, FISH);
      bitten = s.drainEvents().some((e) => e.type === 'bite');
    }
    assert.ok(bitten, kind + ' bites');
  }
});

test('eels and rays appear around the fish; rays stay near the seabed', () => {
  const s = makeSim({ swimEelMax: 1, swimEelFromStep: 0, rayMax: 1 });
  s.update(1 / 60, FISH);
  const ray = s.predators.find((q) => q.species === 'ray');
  assert.ok(s.predators.some((q) => q.species === 'eel'));
  assert.ok(ray);
  assert.ok(ray.y > s.bottomAt(ray.x) - s.config.rayHeight * 1.01);
});
