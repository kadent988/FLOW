// ALONE, the grid (ORIGIN_ROADMAP.md section 8, owner 2026-12-07): pure rules of AloneSim.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ALONE, AloneSim, PALETTE, PAPER, cellKey, cellOf, chunkKey, chunkOf, colourFor, layersFor, shade } from '../dist/stages/alone/AloneSim.js';

/** Move in a straight line at `speedNorm` (of a top speed of 1000 units/s) for `seconds`. */
function glide(sim, from, seconds, { speedNorm = 0.4, heading = 0, dt = 1 / 60 } = {}) {
  const speed = speedNorm * 1000;
  let x = from.x;
  let y = from.y;
  for (let i = 0; i < Math.round(seconds / dt); i++) {
    x += Math.cos(heading) * speed * dt;
    y += Math.sin(heading) * speed * dt;
    sim.step(dt, { x, y, speed, speedNorm, heading, turn: 0 });
  }
  return { x, y };
}
const C = ALONE.cell;
/** A sim that never echoes. */
const plain = (seed = 1) => {
  const sim = new AloneSim(seed);
  sim.nextEchoAt = Infinity;
  return sim;
};
const mine = (sim) => [...sim.cells.values()].filter((c) => !c.echo);

test('alone grid: standing still fills only the cell you are in', () => {
  const sim = plain();
  for (let i = 0; i < 120; i++) sim.step(1 / 60, { x: 5, y: 5, speed: 0, speedNorm: 0, heading: 0, turn: 0 });
  assert.equal(sim.count, 1);
  assert.ok(sim.cell(0, 0));
});

test('alone grid: moving fills every cell crossed, one square per cell, with no gaps and no overlaps', () => {
  const sim = plain();
  const end = glide(sim, { x: C / 2, y: C / 2 }, 1, { speedNorm: 0.5 });
  const last = cellOf(end.x);
  assert.equal(sim.count, last + 1);
  for (let i = 0; i <= last; i++) assert.ok(sim.cell(i, 0), `cell ${i} filled`);
  const keys = [...sim.cells.values()].map((c) => cellKey(c.i, c.j));
  assert.equal(new Set(keys).size, keys.length, 'never two squares in one cell');
});

test('alone grid: even a long frame fills every cell on the path, not one big jump', () => {
  const sim = plain();
  sim.step(0.1, { x: C / 2, y: C / 2, speed: 0, speedNorm: 0.5, heading: 0, turn: 0 });
  sim.step(0.1, { x: C / 2 + 20 * C, y: C / 2, speed: 3000, speedNorm: 0.5, heading: 0, turn: 0 });
  assert.equal(sim.count, 21);
});

test('alone grid: speed picks the colour band and direction shifts it a little', () => {
  assert.deepEqual(colourFor(0, 0), PALETTE[0]);
  assert.deepEqual(colourFor(1, 0), PALETTE[PALETTE.length - 1]);
  const mid = colourFor(0.5, 0);
  const turned = colourFor(0.5, Math.PI / 2);
  assert.notDeepEqual(mid, turned);
  // A shift of less than one palette step.
  const d = Math.hypot(mid[0] - turned[0], mid[1] - turned[1], mid[2] - turned[2]);
  assert.ok(d > 5 && d < 150, `shift ${d.toFixed(1)}`);
});

test('alone grid: crossing an old square deepens it one step at a time, up to a limit', () => {
  const sim = plain();
  const at = (x) => ({ x, y: C / 2, speed: 300, speedNorm: 0.3, heading: 0, turn: 0 });
  sim.step(1 / 60, at(C / 2));
  for (let k = 0; k < ALONE.maxDepth + 3; k++) {
    sim.step(1 / 60, at(C * 1.5));
    sim.step(1 / 60, at(C / 2));
  }
  const first = sim.cell(0, 0);
  assert.equal(first.depth, ALONE.maxDepth);
  assert.equal(sim.count, 2, 'no new squares, only deeper ones');
  const fresh = { ...first, depth: 0 };
  assert.ok(shade(first)[0] < shade(fresh)[0], 'deeper is darker');
});

test('alone grid: echoes copy a block of old squares elsewhere, pale, incomplete, and never on top of anything', () => {
  const sim = new AloneSim(3);
  // Draw a dense patch: rows back and forth.
  for (let r = 0; r < 10; r++) glide(sim, { x: 0, y: r * C + C / 2 }, 0.4, { speedNorm: 0.5, heading: 0 });
  const before = sim.cells.size;
  sim.nextEchoAt = 0;
  sim.step(1 / 60, { x: 200, y: 9.5 * C, speed: 500, speedNorm: 0.5, heading: 0, turn: 0 });
  const echoes = [...sim.cells.values()].filter((c) => c.echo);
  assert.ok(echoes.length > 0, 'an echo appeared');
  assert.equal(sim.echoes, 1);
  assert.ok(sim.cells.size > before);
  for (const e of echoes) {
    const p = shade(e);
    assert.ok(Math.abs(p[0] - PAPER[0]) < Math.abs(PALETTE[1][0] - PAPER[0]) + 1, 'pale');
  }
  const side = ALONE.echoMax;
  assert.ok(echoes.length < side * side, 'incomplete');
  const keys = [...sim.cells.values()].map((c) => cellKey(c.i, c.j));
  assert.equal(new Set(keys).size, keys.length, 'never two squares in one cell');
});

test('alone grid: crossing an echo makes it a square of yours', () => {
  const sim = plain();
  sim.step(1 / 60, { x: C / 2, y: C / 2, speed: 0, speedNorm: 0.3, heading: 0, turn: 0 });
  const e = sim.put({ i: 1, j: 0, colour: [200, 200, 200], depth: 0, echo: true });
  sim.step(1 / 60, { x: C * 1.5, y: C / 2, speed: 300, speedNorm: 0.3, heading: 0, turn: 0 });
  assert.equal(e.echo, false);
  assert.equal(sim.count, 2);
});

test('alone grid: the cells are kept by chunk; a lifted pen moves without drawing', () => {
  const sim = plain();
  glide(sim, { x: C / 2, y: C / 2 }, 0.5);
  const n = sim.count;
  sim.lift(5000, 5000);
  sim.step(1 / 60, { x: 5000, y: 5000, speed: 0, speedNorm: 0, heading: 0, turn: 0 });
  assert.equal(sim.count, n, 'lifting and landing again draws nothing in between');
  const total = [...sim.chunks.values()].reduce((a, l) => a + l.length, 0);
  assert.equal(total, sim.cells.size);
  assert.ok(sim.chunks.has(chunkKey(chunkOf(0), chunkOf(0))));
});

test('alone grid: a folded drawing is planted as the new first cell', () => {
  const sim = plain();
  const c = sim.plant(0, 0, 0);
  assert.equal(c.picture, 0);
  assert.equal(sim.count, 1);
  sim.step(1 / 60, { x: C / 2, y: C / 2, speed: 0, speedNorm: 0, heading: 0, turn: 0 });
  assert.equal(sim.count, 1, 'the pen starts on it without adding another');
  assert.equal(c.depth, 0);
});

test('alone grid: the same seed draws and echoes the same', () => {
  const run = () => {
    const sim = new AloneSim(7);
    for (let r = 0; r < 12; r++) glide(sim, { x: 0, y: r * C * 2 }, 1, { speedNorm: 0.6, heading: r % 2 ? 0.3 : -0.3 });
    return [...sim.cells.values()].map((c) => `${c.i},${c.j},${c.echo}`).join(';');
  };
  assert.equal(run(), run());
});

test('alone grid: the song grows with the drawing, then thins over a long session', () => {
  assert.equal(layersFor(0), 0);
  assert.equal(layersFor(5000), 5);
  assert.equal(layersFor(5000, ALONE.thinStart), 5);
  assert.ok(layersFor(5000, ALONE.thinStart + ALONE.thinStep * 2.5) < 5);
  assert.equal(layersFor(5000, 99999), 0);
  assert.equal(layersFor(10, 0), 0);
});

test('alone grid: mine() count matches count', () => {
  const sim = new AloneSim(2);
  for (let r = 0; r < 8; r++) glide(sim, { x: 0, y: r * C }, 0.5);
  assert.equal(mine(sim).length, sim.count);
});
