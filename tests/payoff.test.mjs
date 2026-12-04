// ORIGIN 0.6 (roadmap milestone 5): reorganize payoff grows with the group; kill motes always land.
import test from 'node:test';
import assert from 'node:assert/strict';
import { fusePower, fuseFx, stepMote, MOTE_MAX } from '../dist/stages/origin/Payoff.js';

test('fuse power grows with every duplicate fused and tops out', () => {
  assert.equal(fusePower(0), 0);
  let last = 0;
  for (let n = 1; n <= 40; n++) {
    const p = fusePower(n);
    assert.ok(p > last, `n=${n}`);
    last = p;
  }
  assert.equal(fusePower(40), 1);
  assert.equal(fusePower(50), 1);
  assert.ok(fusePower(1) < 0.2, 'one duplicate is gentle');
});

test('a big fusion is bigger in every way than a small one', () => {
  const small = fuseFx(2);
  const big = fuseFx(40);
  for (const k of ['flash', 'shake', 'kick', 'waves', 'reach', 'glow', 'glowTime', 'drops', 'noteLength', 'gain']) assert.ok(big[k] > small[k], k);
  assert.ok(big.notes.length > small.notes.length, 'more notes');
  assert.ok(big.notes[0] < small.notes[0], 'a deeper root');
  assert.ok(big.flash <= 1 && big.shake <= 1);
  for (const n of [1, 5, 20, 40]) {
    const f = fuseFx(n);
    for (let i = 1; i < f.notes.length; i++) assert.ok(f.notes[i] > f.notes[i - 1], 'the chord rises');
  }
});

test('kill motes burst out, then always reach their cell, even a moving one', () => {
  for (let seed = 0; seed < 50; seed++) {
    const a = seed * 2.4;
    const m = { x: 0, y: 0, vx: Math.cos(a) * 400, vy: Math.sin(a) * 400, age: 0, size: 3 };
    const cell = { x: 200, y: -100 };
    let arrived = false;
    let maxOut = 0;
    for (let i = 0; i < 200 && !arrived; i++) {
      cell.x += 300 / 60; // fleeing at 300 px/s
      arrived = stepMote(m, cell.x, cell.y, 8, 1 / 60, 1);
      if (m.age < 0.18) maxOut = Math.max(maxOut, Math.hypot(m.x, m.y));
    }
    assert.ok(arrived, `seed ${seed}`);
    assert.ok(m.age <= MOTE_MAX + 1e-9);
    assert.ok(maxOut > 20, 'it bursts outward first');
  }
});
