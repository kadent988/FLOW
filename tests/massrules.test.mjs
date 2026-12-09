// Mass thresholds (owner 2026-12-08, MASS_AND_GROWTH.md §0): owner rules tested as rules, numbers are proposals.
import test from 'node:test';
import assert from 'node:assert/strict';
import { dupCap, dupRange, mainRange, reorganize, thresholdOf } from '../dist/stages/origin/MassRules.js';

// The owner's example numbers: main 150-300, duplicates 50-100, first threshold 1000.
const P = { top0: 300, w0: 150, dMin: 50, dMax0: 100, thresholdRatio: 1000 / 300, thresholdGrowth: 1.15, thresholdCap: 0.98, dupCapBase: 50, dupCapPer: 25, dupCapMax: 250 };

test('a reorganize below the threshold keeps all the mass as the new top, no reset', () => {
  const r = reorganize(250 + 5 * 50, 300, 0, P);
  assert.equal(r.crossed, false);
  assert.equal(r.factor, 1);
  assert.equal(r.top, 500);
  assert.equal(r.mass, 500);
  const [lo, hi] = mainRange(r.top, P);
  assert.equal(hi, 500);
  assert.ok(lo > 300 && lo < 400, `range bottom ${lo}`);
});

test('the top never shrinks on a small reorganize', () => {
  assert.equal(reorganize(280, 500, 0, P).top, 500);
});

test('passing the threshold resets the scale once, overshoot carried, capped under the next threshold', () => {
  const r = reorganize(500 + 12 * 50, 500, 0, P);
  assert.equal(r.crossed, true);
  assert.equal(r.era, 1);
  assert.ok(Math.abs(r.mass - 1100 * 0.3) < 1e-9, `${r.mass}`);
  const huge = reorganize(100000, 500, 0, P);
  assert.equal(huge.era, 1, 'one threshold at most');
  assert.ok(huge.mass < thresholdOf(1, P), 'lands under the next threshold');
});

test('each threshold is a little higher', () => {
  assert.ok(thresholdOf(1, P) > thresholdOf(0, P));
  assert.ok(Math.abs(thresholdOf(0, P) - 1000) < 1e-9);
});

test('duplicates grow with the main cell, slower than it', () => {
  const [lo0, hi0] = dupRange(300, P);
  const [lo1, hi1] = dupRange(500, P);
  assert.equal(lo0, 50);
  assert.equal(lo1, 50);
  assert.equal(hi0, 100);
  assert.ok(hi1 > hi0 && hi1 / hi0 < 500 / 300);
});

test('the main range is always wide enough to shed a duplicate', () => {
  for (const top of [300, 500, 1000, 3000]) {
    const [lo, hi] = mainRange(top, P);
    assert.ok(hi - lo >= dupRange(top, P)[0]);
  }
});

test('most duplicates: 50 at the start, more each threshold, never over 250', () => {
  assert.equal(dupCap(0, P), 50);
  assert.equal(dupCap(1, P), 75);
  assert.equal(dupCap(100, P), 250);
});

test('the main cell never weighs more than the mass cap (owner 2026-12-08: about 10,000)', () => {
  const capped = { ...P, massCap: 10000, thresholdRatio: 1e9 };
  assert.equal(reorganize(50000, 9000, 0, capped).mass, 10000);
  assert.equal(reorganize(9500, 9000, 0, capped).mass, 9500);
});
