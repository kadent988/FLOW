// Tests for the procedural painter's pure parts (seeds, designs, outlines). Run with `npm test`.
// Drawing itself needs a browser canvas and is checked by eye in ?stage=painter.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Rng, mixSeed, noise1, mulberry32 } from '../dist/core/painting/Random.js';
import { designSpecies, individual, bodyOutline, tailOutline, edgeFin, halfDepth, verticalExtent } from '../dist/core/painting/FishDesign.js';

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

test('predators are slender and sharp; prey are deeper bodied', () => {
  for (let s = 0; s < 40; s++) {
    const q = designSpecies(s, 'predator');
    assert.ok(q.snout >= 0.75, 'predator snout is pointed');
    assert.ok(q.depth <= 0.2, 'predator is slender');
    const p = designSpecies(s, 'prey');
    assert.ok(p.depth >= 0.22, 'prey is round');
  }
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
  assert.deepEqual(individual(d, 5, 0).depth, d.depth);
  assert.deepEqual(individual(d, 5), individual(d, 5), 'an individual is also fixed by its seed');
});

test('outlines are finite, closed shapes inside the fish box', () => {
  for (const role of ['player', 'prey', 'predator']) {
    for (let s = 0; s < 25; s++) {
      const d = designSpecies(s * 97, role);
      const ext = verticalExtent(d);
      assert.ok(ext > 0 && ext < 0.6, `extent ${ext}`);
      for (const pts of [bodyOutline(d), tailOutline(d), edgeFin(d, d.dorsal, -1), edgeFin(d, d.anal, 1)]) {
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
