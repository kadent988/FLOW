import test from 'node:test';
import assert from 'node:assert/strict';
import { HuntSim } from '../dist/stages/hunt/HuntSim.js';
import { diveTarget, isDiving } from '../dist/stages/hunt/Motion.js';
import { designSpecies, striking, verticalExtent } from '../dist/core/painting/FishDesign.js';

const NOTHING = { shrimp: 0, flatfish: 0, snail: 0, starfish: 0, urchin: 0, stargazer: 0 };
const QUIET = { preyCount: 0, predatorBase: 0, predatorPerStep: 0, sharkMax: 0, crabCount: 0, eelDenChance: 0, bottomCounts: NOTHING };
const DT = 1 / 60;
function make(config = {}, seed = 1) {
  const s = new HuntSim(seed, { ...QUIET, ...config });
  s.resize(1000, 1000, 1);
  s.reset(0, 1500);
  return s;
}
const fishAt = (x, y, more = {}) => ({ x, y, vx: 0, vy: 0, speedNorm: 0, heading: 0, airborne: false, ...more });
const run = (s, secs, fish) => {
  const events = [];
  for (let i = 0; i < Math.round(secs * 60); i++) {
    s.update(DT, typeof fish === 'function' ? fish(i) : fish);
    events.push(...s.drainEvents().map((e) => e.type));
  }
  return events;
};

test('after a leap the fish dives before it may leap again, then is free', () => {
  assert.ok(isDiving(0, 0, 1));
  assert.ok(isDiving(0.3, 500, 1), 'for a moment even when deep');
  assert.ok(isDiving(1, 50, 1), 'longer while still shallow');
  assert.ok(!isDiving(1, 400, 1));
  assert.ok(!isDiving(3, 5, 1), 'never for ever');
  const t = diveTarget(40, -300, 0, 0, 1, 1);
  assert.ok(t.y > 100 && t.x > 0, 'a mouse above the water steers down and ahead');
  assert.deepEqual(diveTarget(40, 900, 0, 0, 1, 1), { x: 40, y: 900 }, 'a mouse already deep is followed');
});

test('eel dens are always in the same places, whatever the game seed', () => {
  const a = make({ eelDenChance: 0.65 }, 1);
  const b = make({ eelDenChance: 0.65 }, 99);
  const dens = (s) => Array.from({ length: 20 }, (_, i) => s.seabed.denIn(i - 10));
  assert.deepEqual(dens(a), dens(b));
  const n = dens(a).filter((d) => d !== null).length;
  assert.ok(n >= 6 && n < 20, n + ' dens in 20 cells');
});

function withEel() {
  const s = make({ eelDenChance: 1 });
  s.update(DT, fishAt(0, 1500));
  const e = s.seabed.eels[0];
  assert.ok(e);
  return { s, e };
}

test('an eel warns, then jabs a fish that stays near its den', () => {
  const { s, e } = withEel();
  const events = run(s, 1.5, fishAt(e.x + 10, e.y - 220, { heading: -Math.PI / 2 }));
  assert.ok(events.indexOf('windup') >= 0 && events.indexOf('windup') < events.indexOf('lunge'));
  assert.ok(events.includes('bite'));
  assert.ok(s.health < 1);
});

test('a fish that leaves during the wind-up is not bitten, and an eel never reaches past its reach', () => {
  const { s, e } = withEel();
  let warned = 0;
  let far = 0;
  const events = run(s, 2, (i) => {
    if (e.state === 'windup') warned++;
    far = Math.max(far, e.out);
    return fishAt(e.x + 10 + warned * 25, e.y - 220);
  });
  assert.ok(events.includes('lunge'));
  assert.ok(!events.includes('bite'));
  assert.ok(far <= s.config.eelReach + 1e-6);
});

test('eels rest after a jab and leave a fish out of the water alone', () => {
  const { s, e } = withEel();
  const jabs = run(s, 3, fishAt(e.x + 10, e.y - 220, { heading: -Math.PI / 2 })).filter((t) => t === 'lunge').length;
  assert.ok(jabs <= 1, jabs + ' jabs in 3 s');
  const b = withEel();
  assert.deepEqual(run(b.s, 2, fishAt(b.e.x, b.e.y - 220, { airborne: true })).filter((t) => t === 'windup'), []);
});

test('shrimp and flatfish are food; snails and starfish are not', () => {
  for (const [kind, eaten] of [['shrimp', true], ['flatfish', true], ['snail', false], ['starfish', false]]) {
    const s = make();
    const b = s.seabed.spawn(kind, 0);
    b.timer = 5; // not ready to flick away
    s.update(DT, fishAt(-s.fishLength * 0.1, b.y - 5));
    assert.equal(b.eaten, eaten, kind);
    assert.equal(s.food > 0, eaten, kind);
  }
});

test('shrimp flick away backwards from a fish, and land again', () => {
  const s = make();
  const b = s.seabed.spawn('shrimp', 0);
  b.timer = 0;
  const fish = fishAt(-s.config.shrimpFlickRange * 0.8, b.y - 20);
  s.update(DT, fish);
  assert.equal(b.state, 'dart');
  run(s, 0.3, fish);
  assert.ok(b.x > 30, 'away from the fish');
  run(s, 3, fishAt(-900, 1000));
  assert.ok(Math.abs(b.y - s.floorAt(b.x)) < 1);
});

test('an urchin pricks once, not every frame', () => {
  const s = make();
  const b = s.seabed.spawn('urchin', 0);
  const bites = run(s, 1, fishAt(0, b.y - b.size * 0.4)).filter((t) => t === 'bite');
  assert.equal(bites.length, 1);
  assert.ok(s.health > 0.5);
});

test('a buried stargazer trembles, then snaps at a fish passing low, and can be dodged', () => {
  const s = make();
  const b = s.seabed.spawn('stargazer', 0);
  const low = fishAt(0, b.y - 100);
  const events = run(s, 1, low);
  assert.ok(events.indexOf('windup') < events.indexOf('lunge') && events.includes('bite'));
  const t = make();
  const c = t.seabed.spawn('stargazer', 0);
  t.update(DT, fishAt(0, c.y - 100));
  assert.equal(c.state, 'windup');
  assert.ok(!run(t, 1.5, fishAt(600, c.y - 400)).includes('bite'));
  const u = make();
  const d = u.seabed.spawn('stargazer', 0);
  run(u, 1, fishAt(0, d.y - 600));
  assert.equal(d.state, 'hidden', 'a fish high above does not wake it');
});

test('sharks come from step 2, and tire of a long chase', () => {
  const s = make({ sharkMax: 2 });
  s.update(DT, fishAt(0, 1500));
  assert.equal(s.predators.length, 0);
  s.step = 2;
  s.update(DT, fishAt(0, 1500));
  assert.equal(s.predators.filter((q) => q.species === 'shark').length, 1);
  const q = s.predators[0];
  q.x = 600;
  q.y = 1500;
  let close = Infinity;
  let rested = false;
  for (let i = 0; i < 60 * 25; i++) {
    const x = -i * 6; // swims away steadily
    s.update(DT, fishAt(x, 1500, { vx: -360, heading: Math.PI }));
    s.drainEvents();
    if (!s.predators.includes(q)) break;
    close = Math.min(close, Math.hypot(q.x - x, q.y - 1500));
    if (q.state === 'rest' || q.state === 'wander' || q.state === 'roam') rested = rested || i > 120;
  }
  assert.ok(close < 600, 'it came after the fish');
  assert.ok(rested || !s.predators.includes(q), 'it gave up');
});

test('groupers are too big for a young fish; seahorses give health back', () => {
  const s = make();
  const grouper = s.config.species.find((k) => k.kind === 'grouper');
  const seahorse = s.config.species.find((k) => k.kind === 'seahorse');
  const put = (sp) => {
    s.prey = [];
    s.spawnSchool(true, sp);
    s.prey = [s.prey[s.prey.length - 1]];
    const p = s.prey[0];
    p.x = s.fishLength * 0.15;
    p.y = 1500;
    s.update(DT, fishAt(0, 1500));
    return p;
  };
  s.step = 0;
  assert.equal(put(grouper).eaten, false);
  s.step = grouper.minStep;
  assert.equal(put(grouper).eaten, true);
  s.health = 0.5;
  put(seahorse);
  assert.ok(s.health > 0.5 + seahorse.heal * 0.9);
});

test('the new species differ by outline alone, for any seed', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const shark = designSpecies(seed, 'predator', 'shark');
    const eel = designSpecies(seed, 'predator', 'eel');
    const grouper = designSpecies(seed, 'prey', 'grouper');
    assert.ok(eel.depth < shark.depth * 0.5 && shark.depth < grouper.depth * 0.75, 'seed ' + seed);
    assert.ok(shark.jaw > 0.1 && Math.max(...shark.fins[0].heights) > 0.12);
    assert.ok(striking(eel).gape > eel.gape * 3, 'the eel opens its mouth to strike');
    assert.ok(verticalExtent(shark) < 0.5);
  }
});
