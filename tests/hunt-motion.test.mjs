// Tests for HUNT's side view: water band, leaping, idle swimming, the fish body and the ending timing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HuntSim } from '../dist/stages/hunt/HuntSim.js';
import { FishBody, JOINTS, MAX_BEND } from '../dist/stages/hunt/FishRenderer.js';
import { IDLE_KINDS, ballistic, idleTarget, leapSpeed } from '../dist/stages/hunt/Motion.js';
import { HuntEnding } from '../dist/stages/hunt/HuntEnding.js';
import { surfaceAt, maxWave } from '../dist/stages/hunt/OceanRenderer.js';

const Y = 600;
const FISH = { x: 0, y: Y, vx: 0, vy: 0, speedNorm: 0, heading: 0 };

function makeSim(config = {}, seed = 1) {
  const s = new HuntSim(seed, config);
  s.resize(1778, 1000, 1);
  s.reset(0, Y);
  return s;
}

test('prey and predators stay in the water, between the surface and the seabed', () => {
  const s = makeSim();
  for (let i = 0; i < 60 * 20; i++) s.update(1 / 60, { ...FISH, x: Math.sin(i / 50) * 800, y: Y });
  for (const p of s.prey) assert.ok(p.y >= s.bandTop - 1e-6 && p.y <= s.bandBottom + 1e-6, `prey at ${p.y.toFixed(0)}`);
  for (const q of s.predators) assert.ok(q.y >= s.bandTop - 1e-6 && q.y <= s.bandBottom + 1e-6, `predator at ${q.y.toFixed(0)}`);
});

test('new prey and predators appear beyond the left or right edge of the screen', () => {
  const s = makeSim();
  s.update(1 / 60, FISH);
  const seen = new Set([...s.prey.map((p) => p.id), ...s.predators.map((q) => q.id)]);
  let x = 0;
  let nearest = Infinity;
  for (let i = 0; i < 60 * 20; i++) {
    x += 12;
    s.update(1 / 60, { ...FISH, x, vx: 720 });
    for (const o of [...s.prey, ...s.predators]) {
      if (seen.has(o.id)) continue;
      seen.add(o.id);
      nearest = Math.min(nearest, Math.abs(o.x - x));
    }
  }
  assert.ok(nearest > 889 * 1.5 - 80, `something appeared ${nearest.toFixed(0)} from the fish horizontally`);
});

test('a leaping fish (above the surface) cannot eat or be bitten', () => {
  const s = makeSim({ preyCount: 0, predatorBase: 0, predatorPerStep: 0 });
  const air = { ...FISH, y: -50 };
  s.spawnSchool(true);
  const p = s.prey[0];
  s.prey = [p];
  p.x = Math.cos(0) * s.fishLength * 0.12;
  p.y = -50;
  const q = s.spawnPredator(5, -50);
  q.y = -50; // pretend it reached the fish
  s.update(1 / 60, air);
  assert.equal(p.eaten, false);
  assert.equal(s.health, 1);
});

test('every idle pattern starts exactly where the fish is and stays close by', () => {
  for (const kind of IDLE_KINDS) {
    for (const dir of [1, -1]) {
      const start = idleTarget(kind, 100, 200, 0, dir, 1);
      assert.ok(Math.hypot(start.x - 100, start.y - 200) < 1e-9, `${kind} starts at the anchor`);
      let far = 0;
      for (let t = 0; t < 30; t += 0.1) {
        const p = idleTarget(kind, 100, 200, t, dir, 1);
        far = Math.max(far, Math.hypot(p.x - 100, p.y - 200));
      }
      assert.ok(far < 320, `${kind} wanders ${far.toFixed(0)} units at most`);
      assert.ok(far > 10, `${kind} actually moves`);
    }
  }
});

test('the idle patterns are different from each other', () => {
  const at = (kind) => idleTarget(kind, 0, 0, 2.5, 1, 1);
  const a = at('circle');
  const b = at('sway');
  const c = at('float');
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 20 && Math.hypot(b.x - c.x, b.y - c.y) > 20 && Math.hypot(a.x - c.x, a.y - c.y) > 20);
});

test('a leap rises, peaks and falls back to the surface', () => {
  const b = { x: 0, y: -1, vx: 300, vy: leapSpeed(-100, 260) };
  assert.equal(b.vy, -260, 'a slow exit still makes a little hop');
  let peak = 0;
  let t = 0;
  while (b.y < 0 && t < 5) {
    ballistic(b, 1 / 120, 2600);
    peak = Math.min(peak, b.y);
    t += 1 / 120;
  }
  assert.ok(peak < -10, 'it rises above the surface');
  assert.ok(t < 1, `and falls back within a second (${t.toFixed(2)} s)`);
  assert.ok(b.x > 50, 'keeping its forward speed');
  assert.equal(leapSpeed(-900, 260), -900, 'a fast exit keeps its own speed');
});

test('the fish body never folds back on itself, even in a hairpin turn', () => {
  const L = 100;
  const f = new FishBody(0, 0, 0, L);
  let x = 0;
  let heading = 0;
  // Swim right, then turn around on the spot (180 degrees in one frame), then swim left.
  for (let i = 0; i < 120; i++) {
    if (i === 40) heading = Math.PI;
    x += Math.cos(heading) * 6;
    f.update(x, 0, heading, L, 6, 1 / 60);
    const sp = f.spine;
    let ref = heading;
    for (let j = 1; j < JOINTS; j++) {
      const dir = Math.atan2(sp[j - 1].y - sp[j].y, sp[j - 1].x - sp[j].x);
      let bend = dir - ref;
      while (bend > Math.PI) bend -= 2 * Math.PI;
      while (bend < -Math.PI) bend += 2 * Math.PI;
      assert.ok(Math.abs(bend) <= MAX_BEND + 1e-6, `frame ${i}, joint ${j} bends ${bend.toFixed(2)}`);
      ref = dir;
    }
    const tail = sp[JOINTS - 1];
    assert.ok(Math.hypot(tail.x - sp[0].x, tail.y - sp[0].y) > L * 0.3, `frame ${i}: the tail is too close to the head`);
  }
});

test('the fish body keeps its length', () => {
  const L = 80;
  const f = new FishBody(0, 0, 0, L);
  for (let i = 0; i < 200; i++) f.update(Math.sin(i / 10) * 200, Math.cos(i / 13) * 150, i / 10, L, 6, 1 / 60);
  let total = 0;
  for (let j = 1; j < JOINTS; j++) total += Math.hypot(f.spine[j].x - f.spine[j - 1].x, f.spine[j].y - f.spine[j - 1].y);
  assert.ok(Math.abs(total - L) < 1e-6);
});

test('the HUNT ending pulls the camera out to the planet, then shows the text', () => {
  const e = new HuntEnding(0.005);
  assert.equal(e.zoomFactor(), 1);
  let last = 1;
  let sawPlanetBeforeText = false;
  for (let i = 0; i < 60 * 14; i++) {
    e.update(1 / 60);
    const z = e.zoomFactor();
    assert.ok(z <= last + 1e-12, 'only ever zooms out');
    last = z;
    if (e.planet > 0.9 && e.textAlpha === 0) sawPlanetBeforeText = true;
  }
  assert.ok(Math.abs(last - 0.005) < 1e-6, 'ends at the planned zoom');
  assert.ok(sawPlanetBeforeText, 'the planet is in view before the text appears');
  assert.equal(e.textAlpha, 1);
});

// ---- Deeper, varied ocean; species; crabs; waves ----

test('the seabed rises and falls: some places are much deeper than others', () => {
  const s = makeSim();
  let lo = Infinity;
  let hi = -Infinity;
  for (let x = -20000; x <= 20000; x += 50) {
    const f = s.floorAt(x);
    lo = Math.min(lo, f);
    hi = Math.max(hi, f);
    assert.ok(f <= s.depth + 1e-6, 'never deeper than the deepest point');
  }
  assert.ok(hi - lo > 300, `the seabed varies by ${(hi - lo).toFixed(0)} units`);
  // Smooth: no cliffs between neighbouring points.
  for (let x = 0; x < 5000; x += 10) assert.ok(Math.abs(s.floorAt(x + 10) - s.floorAt(x)) < 40);
});

test('the ocean is deep: the fish starts well below the surface', () => {
  const s = makeSim();
  assert.ok(s.config.depth >= 3000);
  assert.ok(s.startY > 1000, `starts at depth ${s.startY.toFixed(0)}`);
  assert.ok(s.startY < s.floorAt(0) - 300, 'and well above the seabed');
});

test('schools come in several kinds, each with its own food value', () => {
  const s = makeSim();
  for (let i = 0; i < 40; i++) s.spawnSchool(false);
  const kinds = new Set(s.prey.map((p) => p.kind));
  assert.ok(kinds.size >= 3, [...kinds].join(','));
  // A school is one kind only.
  const bySchool = new Map();
  for (const p of s.prey) {
    if (!bySchool.has(p.school)) bySchool.set(p.school, p.kind);
    assert.equal(bySchool.get(p.school), p.kind);
  }
  const food = new Map(s.prey.map((p) => [p.kind, p.food]));
  assert.ok(food.get('striped') > food.get('sardine'));
});

test('crabs walk on the seabed, flee from the fish, and are worth eating', () => {
  const s = makeSim({ preyCount: 0, predatorBase: 0, predatorPerStep: 0, crabCount: 0, sharkMax: 0, eelDenChance: 0, bottomCounts: { shrimp: 0, flatfish: 0, snail: 0, starfish: 0, urchin: 0, stargazer: 0 } });
  s.seabed.coralIn = () => null; // open ground, nothing in the way
  const crab = s.spawnCrab(false, 300);
  for (let i = 0; i < 120; i++) {
    s.update(1 / 60, { ...FISH, x: -1200 });
    assert.ok(Math.abs(crab.y - (s.floorAt(crab.x) - crab.size * 0.3)) < 1e-6, 'stays on the seabed');
  }
  // The fish swims down to it: it scuttles away along the seabed.
  const x0 = crab.x;
  for (let i = 0; i < 30; i++) s.update(1 / 60, { ...FISH, x: crab.x - 120, y: crab.y });
  assert.ok(crab.x > x0 + 20, 'it fled sideways');
  // Catch it.
  const food0 = s.food;
  s.update(1 / 60, { ...FISH, x: crab.x - s.fishLength * 0.12, y: crab.y, heading: 0 });
  assert.equal(crab.eaten, true);
  assert.equal(s.food, food0 + s.config.crabFood);
});

test('crabs keep appearing around the player as it travels', () => {
  const s = makeSim();
  let x = 0;
  for (let i = 0; i < 60 * 15; i++) {
    x += 12;
    s.update(1 / 60, { ...FISH, x, vx: 720 });
  }
  const near = s.crabs.filter((k) => !k.eaten && Math.abs(k.x - x) < s.spawnRadius() * 2);
  assert.ok(near.length >= s.config.crabCount * 0.6, `${near.length} crabs nearby`);
});

test('the waves move and stay within their height', () => {
  const u = 1;
  let changed = false;
  for (let x = -2000; x <= 2000; x += 37) {
    for (let t = 0; t < 10; t += 0.7) {
      const y = surfaceAt(x, t, u);
      assert.ok(Math.abs(y) <= maxWave(u) + 1e-9);
      if (Math.abs(y - surfaceAt(x, t + 0.5, u)) > 1) changed = true;
    }
  }
  assert.ok(changed, 'the surface moves over time');
});

test('prey stay between the surface and the seabed wherever it is', () => {
  const s = makeSim();
  for (let i = 0; i < 60 * 20; i++) s.update(1 / 60, { ...FISH, x: Math.sin(i / 50) * 800 });
  for (const p of s.prey) assert.ok(p.y <= s.bottomAt(p.x) + 1e-6 && p.y >= s.bandTop - 1e-6);
  for (const q of s.predators) assert.ok(q.y <= s.bottomAt(q.x) + 1e-6 && q.y >= s.bandTop - 1e-6);
});
