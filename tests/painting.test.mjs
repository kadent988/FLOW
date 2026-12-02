// Tests for the procedural painter's pure parts (seeds, designs, outlines). Run with `npm test`.
// Drawing itself needs a browser canvas and is checked by eye in ?stage=painter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rng, mixSeed, noise1, mulberry32 } from '../dist/core/painting/Random.js';
import { designSpecies, individual, striking, bodyOutline, tailOutline, edgeFin, edgeY, halfDepth, teeth, verticalExtent } from '../dist/core/painting/FishDesign.js';
import { PaintTrail, ribbon } from '../dist/core/painting/PaintTrail.js';

test('the same seed always gives the same numbers', () => {
  const a = mulberry32(42);
  const b = mulberry32(42);
  for (let i = 0; i < 20; i++) assert.equal(a(), b());
  assert.equal(mixSeed(1, 2, 3), mixSeed(1, 2, 3));
  assert.notEqual(mixSeed(1, 2), mixSeed(2, 1));
});

test('noise is smooth and bounded', () => {
  for (let x = 0; x < 50; x += 0.13) {
    const v = noise1(7, x);
    assert.ok(v >= -1 && v <= 1);
    assert.ok(Math.abs(noise1(7, x + 0.01) - v) < 0.05, 'neighbouring values stay close');
  }
  const r = new Rng(3);
  for (let i = 0; i < 100; i++) {
    const v = r.range(2, 5);
    assert.ok(v >= 2 && v < 5);
  }
});

test('a species seed always makes the same design (locked seeds look the same every time)', () => {
  assert.deepEqual(designSpecies(1001, 'player'), designSpecies(1001, 'player'));
  assert.notDeepEqual(designSpecies(1001, 'player'), designSpecies(1002, 'player'));
});

test('a predator can be told from prey by its outline alone', () => {
  const blade = (d) => Math.max(0, ...d.fins.filter((f) => f.side < 0).flatMap((f) => f.heights));
  for (let s = 0; s < 60; s++) {
    const q = designSpecies(s, 'predator');
    assert.ok(q.snout >= 0.75 && q.depth <= 0.2, 'slender, with a pointed snout');
    assert.ok(q.tail === 'fork' || q.tail === 'lunate', 'a sickle or forked tail');
    assert.ok(teeth(q).length >= 8, 'a mouth with teeth');
    for (const role of ['prey', 'player']) {
      const p = designSpecies(s, role);
      assert.ok(p.snout <= 0.6, 'others have a softer snout');
      assert.equal(teeth(p).length, 0, 'and no teeth');
      assert.ok(blade(p) < blade(q), 'no other fish has such a tall fin');
    }
  }
});

test('a striking predator changes its outline, not its colours', () => {
  const d = designSpecies(5005, 'predator');
  const s = striking(d);
  const gap = (x) => edgeY(x, 0.995, 1) - edgeY(x, 0.995, -1);
  assert.ok(gap(s) > gap(d) * 2.5, 'the mouth is wide open');
  assert.ok(verticalExtent(s) > verticalExtent(d), 'the fins are raised');
  for (const k of ['base', 'second', 'accent', 'fin']) assert.deepEqual(s[k], d[k]);
});

test('only predators have eyes of any size; everyone else has a tiny dot', () => {
  for (let s = 0; s < 30; s++) {
    assert.ok(designSpecies(s, 'prey').eye < 0.014 && designSpecies(s, 'player').eye < 0.014);
    assert.ok(designSpecies(s, 'predator').eye >= 0.02);
  }
});

test('nothing is mirrored: back and belly differ, and so do the two halves of the tail', () => {
  for (let s = 0; s < 40; s++) {
    const d = designSpecies(s * 13, 'prey');
    let diff = 0;
    for (let x = 0.35; x < 0.9; x += 0.05) diff += Math.abs(edgeY(d, x, -1) + edgeY(d, x, 1));
    assert.ok(diff / 11 > d.depth * 0.01, `seed ${s * 13}: back and belly are nearly the same`);
    assert.notEqual(d.lobes[0].span, d.lobes[1].span);
  }
});

test('species have clearly different shapes', () => {
  const list = Array.from({ length: 60 }, (_, s) => designSpecies(s, 'prey'));
  const depths = list.map((d) => d.depth);
  assert.ok(Math.max(...depths) / Math.min(...depths) > 3, 'from ribbons to discs');
  assert.equal(new Set(list.map((d) => d.tail)).size, 5, 'every tail shape appears');
  assert.ok(new Set(list.map((d) => d.fins.length)).size >= 4, 'different numbers of fins');
});

test('individuals vary only slightly from their species, and amount 0 is identical', () => {
  const d = designSpecies(3003, 'prey');
  for (let i = 0; i < 30; i++) {
    const v = individual(d, i);
    assert.equal(v.pattern, d.pattern, 'same pattern kind');
    assert.equal(v.tail, d.tail, 'same tail shape');
    assert.ok(Math.abs(v.depth / d.depth - 1) <= 0.09, 'depth within about 8 %');
    for (let c = 0; c < 3; c++) assert.ok(Math.abs(v.base[c] - d.base[c]) <= 0.13 * 255, 'colour shift is small');
  }
  assert.deepEqual(individual(d, 5, 0), d);
  assert.deepEqual(individual(d, 5), individual(d, 5), 'an individual is also fixed by its seed');
});

test('outlines are finite, closed shapes inside the fish box', () => {
  for (const role of ['player', 'prey', 'predator']) {
    for (let s = 0; s < 25; s++) {
      const d = designSpecies(s * 97, role);
      const ext = verticalExtent(d);
      assert.ok(ext > 0 && ext < 0.6, `extent ${ext}`);
      for (const pts of [bodyOutline(d), tailOutline(d), ...d.fins.map((f) => edgeFin(d, f))]) {
        for (const p of pts) {
          assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
          assert.ok(p.x >= -0.01 && p.x <= 1.01, 'x stays within nose and tail');
          assert.ok(Math.abs(p.y) <= ext + 1e-9);
        }
      }
      assert.equal(halfDepth(d, 1), 0, 'the snout comes to a point or round nose');
    }
  }
});

test('a paint trail is short, follows the fish, pulls apart and disappears', () => {
  const t = new PaintTrail(5, 0.8, 18);
  for (let i = 0; i < 120; i++) t.update(i * 8, 0, 5, 10, 1 / 60);
  const fresh = t.pieces();
  const xs = fresh.flatMap((p) => p.line.map((q) => q.x));
  assert.ok(119 * 8 - Math.min(...xs) <= 18 * 10 + 16, 'never longer than its reach');
  assert.ok(119 * 8 - Math.max(...xs) <= 16, 'starts at the fish');
  // The fish stops: the paint thins and breaks into more pieces before it is gone.
  let most = fresh.length;
  let thickness = Infinity;
  for (let i = 0; i < 60; i++) {
    t.update(119 * 8, 0, 5, 10, 1 / 60);
    const p = t.pieces();
    most = Math.max(most, p.length);
    const sum = p.reduce((a, q) => a + q.half.reduce((x, y) => x + y, 0), 0);
    assert.ok(sum <= thickness * 1.15 + 1e-9, 'paint does not grow back');
    thickness = Math.min(thickness, sum);
  }
  assert.ok(most > fresh.length, 'it pulls apart');
  assert.equal(t.pieces().length, 0, 'and is gone');
});

test('a drifting fish leaves no paint, and a jump is not a stroke', () => {
  const t = new PaintTrail(5);
  for (let i = 0; i < 40; i++) t.update(i * 8, 0, 0, 10, 1 / 60);
  assert.equal(t.pieces().length, 0);
  for (let i = 0; i < 40; i++) t.update(i * 8, 0, 5, 10, 1 / 60);
  t.update(90000, 0, 5, 10, 1 / 60);
  assert.equal(t.length, 1);
});

test('a ribbon has the asked thickness on both sides of its line', () => {
  const line = [0, 10, 20, 30].map((x) => ({ x, y: 0 }));
  const r = ribbon(line, (i) => 1 + i);
  assert.equal(r.length, 8);
  for (let i = 0; i < 4; i++) {
    assert.ok(Math.abs(r[i].y - (1 + i)) < 1e-9);
    assert.ok(Math.abs(r[7 - i].y + (1 + i)) < 1e-9);
  }
});
