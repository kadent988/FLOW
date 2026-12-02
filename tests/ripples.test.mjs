// Tests for HUNT's interactive surroundings: surface ripples and swaying plants.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SurfaceWater, SwayField } from '../dist/stages/hunt/Ripples.js';

test('a push makes a ripple that spreads sideways and dies down', () => {
  const w = new SurfaceWater(10, 400);
  w.follow(0);
  w.disturb(0, 300, 30);
  w.step(1 / 60);
  assert.ok(w.heightAt(0) > 1, 'the water at the push moves');
  assert.equal(w.heightAt(800), 0, 'far away it is still calm');
  for (let i = 0; i < 30; i++) w.step(1 / 60);
  assert.ok(Math.abs(w.heightAt(150)) > 0.05 || Math.abs(w.heightAt(-150)) > 0.05, 'the ripple has travelled');
  for (let i = 0; i < 600; i++) w.step(1 / 60);
  assert.ok(w.energy < 0.5, `ripples die down (${w.energy.toFixed(2)} left)`);
});

test('ripples stay bounded however hard the water is hit', () => {
  const w = new SurfaceWater(10, 200, 60);
  w.follow(0);
  for (let i = 0; i < 50; i++) {
    w.disturb(0, 5000, 40);
    w.step(1 / 60);
  }
  assert.ok(w.energy <= 60 + 1e-6);
  for (let i = 0; i < 2000; i++) w.step(1 / 60);
  assert.ok(Number.isFinite(w.energy) && w.energy < 1);
});

test('the strip follows the camera and keeps ripples in place in the world', () => {
  const w = new SurfaceWater(10, 400);
  w.follow(0);
  w.disturb(100, 400, 30);
  w.step(1 / 60);
  const before = w.heightAt(100);
  w.follow(500); // the camera moves right by 50 columns
  assert.ok(Math.abs(w.heightAt(100) - before) < 1e-6, 'the ripple is still at x = 100');
  w.follow(100000); // far away: everything is fresh
  assert.equal(w.heightAt(100000), 0);
});

test('a body swimming past pushes kelp aside, and it swings back', () => {
  const f = new SwayField();
  const fish = { x: -40, y: 100, vx: 600, vy: 0, radius: 20 };
  let off = 0;
  for (let i = 0; i < 20; i++) {
    fish.x += 10;
    off = f.apply(1, 0, 0, 300, [fish], 1 / 60);
    f.tick(1 / 60);
  }
  assert.ok(Math.abs(off) > 5, `the stalk moved ${off.toFixed(1)}`);
  let maxAfter = 0;
  for (let i = 0; i < 600; i++) {
    off = f.apply(1, 0, 0, 300, [], 1 / 60);
    f.tick(1 / 60);
    if (i > 300) maxAfter = Math.max(maxAfter, Math.abs(off));
  }
  assert.ok(maxAfter < 1, 'and settles back');
});

test('kelp is not pushed by things far above or beside it, and resting springs are forgotten', () => {
  const f = new SwayField();
  assert.equal(f.apply(1, 0, 0, 300, [{ x: 0, y: -500, vx: 900, vy: 0, radius: 20 }], 1 / 60), 0);
  assert.equal(f.apply(2, 0, 0, 300, [{ x: 400, y: 100, vx: 900, vy: 0, radius: 20 }], 1 / 60), 0);
  f.apply(3, 0, 0, 300, [{ x: 0, y: 100, vx: 900, vy: 0, radius: 20 }], 1 / 60);
  assert.ok(f.size >= 1);
  for (let i = 0; i < 60 * 15; i++) f.tick(1 / 60);
  // Not touched for a long time, but it was left with some offset; let it settle via apply calls.
  for (let i = 0; i < 600; i++) f.apply(3, 0, 0, 300, [], 1 / 60);
  for (let i = 0; i < 60 * 6; i++) f.tick(1 / 60);
  assert.equal(f.size, 0);
});
