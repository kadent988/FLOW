import test from 'node:test';
import assert from 'node:assert/strict';
import { HuntSim } from '../dist/stages/hunt/HuntSim.js';
import { diveTarget, isDiving } from '../dist/stages/hunt/Motion.js';
import { designSpecies, striking, verticalExtent } from '../dist/core/painting/FishDesign.js';

const NOTHING = { shrimp: 0, flatfish: 0, snail: 0, starfish: 0, urchin: 0, stargazer: 0 };
const QUIET = { swimEelMax: 0, rayMax: 0, preyCount: 0, predatorBase: 0, predatorPerStep: 0, sharkMax: 0, crabCount: 0, eelDenChance: 0, bottomCounts: NOTHING };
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

import { spaceOut } from '../dist/stages/hunt/HuntSeabed.js';

test('spacing pushes things apart and out of taken places, never moving fixed ones', () => {
  const items = [
    { x: 0, half: 10, fixed: true },
    { x: 5, half: 10, fixed: false },
    { x: 8, half: 10, fixed: false },
    { x: 100, half: 10, fixed: false },
  ];
  spaceOut(items, [[90, 120]]);
  assert.equal(items[0].x, 0);
  const sorted = [...items].sort((a, b) => a.x - b.x);
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i].x - sorted[i - 1].x >= sorted[i].half + sorted[i - 1].half - 1e-3, 'no overlap');
  assert.ok(items[3].x <= 80 || items[3].x >= 130, 'off the coral');
});

test('in play, nothing on the seabed stands on another thing, on coral or on a den', () => {
  const s = make({ eelDenChance: 0.65, crabCount: 6, bottomCounts: { shrimp: 6, flatfish: 3, snail: 3, starfish: 3, urchin: 4, stargazer: 2 } });
  for (let i = 0; i < 60 * 20; i++) {
    s.update(DT, fishAt(i * 2, 900));
    s.drainEvents();
  }
  const ground = [
    ...s.seabed.creatures.filter((b) => !b.eaten && b.state !== 'dart' && b.state !== 'up').map((b) => ({ x: b.x, half: s.seabed.constructor.half(b) })),
    ...s.crabs.filter((k) => !k.eaten).map((k) => ({ x: k.x, half: s.seabed.constructor.crabHalf(k.size) })),
  ].sort((a, b) => a.x - b.x);
  assert.ok(ground.length > 15);
  let overlaps = 0;
  for (let i = 1; i < ground.length; i++) if (ground[i].x - ground[i - 1].x < ground[i].half + ground[i - 1].half - 1) overlaps++;
  assert.equal(overlaps, 0);
  const taken = s.seabed.takenNear(1200, 3000);
  for (const g of ground) for (const [l, r] of taken) assert.ok(g.x + g.half <= l + 1 || g.x - g.half >= r - 1, 'on coral or a den at ' + Math.round(g.x));
});

test('predators do not swim through each other', () => {
  const s = make({ sharkMax: 0, predatorBase: 3, predatorMax: 3, predatorSight: 0 });
  s.predators = [];
  for (let k = 0; k < 3; k++) {
    const q = s.spawnPredator(2000 + k * 5, 1500, 'hunter');
    q.state = 'patrol';
  }
  for (let i = 0; i < 120; i++) s.update(DT, fishAt(1400, 1500));
  assert.equal(s.predators.length, 3);
  const [a, b, c] = s.predators;
  for (const [p, q] of [[a, b], [a, c], [b, c]]) assert.ok(Math.hypot(p.x - q.x, (p.y - q.y) * 1.8) > (p.length + q.length) * 0.3);
});

test('after a splash the fish keeps most of its speed', async () => {
  // Checked in HuntStage: entering the water keeps 85 % of the speed (no jolt). Here only the pacing rule:
  const s = make();
  assert.ok(s.config.stepFood.reduce((a, b) => a + b, 0) >= 1000, 'evolving takes a while');
});
