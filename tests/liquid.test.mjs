// ORIGIN's liquid (GPU) look: the field maths, sticky bridges, births, melting and the table for the shaders.
import assert from 'node:assert/strict';
import test from 'node:test';
import { cellIndividual, designCell } from '../dist/core/painting/CellDesign.js';
import { DEFAULT_LIQUID } from '../dist/stages/origin/liquid/LiquidConfig.js';
import { GROUP, LiquidMotion, fieldAt, neckWidth, selfBridgeGap } from '../dist/stages/origin/liquid/LiquidMotion.js';
import { LiquidPack, MARK_AT, MAX_MARKS, MAX_ROWS, RIM, RIM_AT, ROW } from '../dist/stages/origin/liquid/LiquidPack.js';

const S = DEFAULT_LIQUID;
const DT = 1 / 60;
const design = cellIndividual(designCell(7, 'player'), 1);
let nextId = 1;
const body = (x, y, r, over = {}) => {
  const id = over.id ?? nextId++;
  return { key: `c${id}`, id, group: GROUP.player, x, y, r, heading: 0, stretch: 0, t: 1, design, grey: 0, shiver: 0, level: 1, hunter: false, main: false, pulse: 0, ...over };
};
const VIEW = { camX: 0, camY: 0, zoom: 1, cx: 500, cy: 500, width: 1000, height: 1000 };
/** Run the motion for a while on fresh copies, as the stage does every frame. */
const run = (m, seconds, make, fusing = false) => {
  let bridges = [];
  let bodies = [];
  for (let t = 0; t < seconds; t += DT) {
    bodies = make().map((b) => ({ ...b }));
    bridges = m.step(DT, bodies, fusing, 0.9);
  }
  return { bridges, bodies };
};

test('a lone cell keeps its exact outline: its field is 1 at its rim, more inside, less outside', () => {
  assert.equal(fieldAt(0, 5), 1);
  assert.ok(fieldAt(-3, 5) > 1 && fieldAt(3, 5) < 1);
  assert.ok(Number.isFinite(fieldAt(-1e6, 5)) && fieldAt(1e6, 5) > 0, 'clamped, so float buffers cannot overflow');
});

test('two fields close exactly the gap they promise', () => {
  const k = 4;
  const gap = selfBridgeGap(k);
  assert.ok(Math.abs(2 * fieldAt(gap / 2, k) - 1) < 1e-9);
  assert.ok(2 * fieldAt(gap * 0.6, k) < 1);
});

test('a neck thins as it is drawn out and is gone at the snapping gap', () => {
  let last = Infinity;
  for (const gap of [0, 2, 4, 6, 7.4]) {
    const w = neckWidth(gap, 10, S);
    assert.ok(w < last && w > 0);
    last = w;
  }
  assert.equal(neckWidth(S.snapGap * 10, 10, S), 0);
  assert.ok(neckWidth(-5, 10, S) < 10 * 0.5, 'never as wide as the cell: it stays countable');
});

test('duplicates join only when they touch, stretch, then snap and let go', () => {
  const m = new LiquidMotion(S);
  // Distances from the settings: joining reach 20 + joinGap*10, snapping at 20 + snapGap*10 (radius 10 each).
  const near = 20 + S.joinGap * 10 + 2;
  const apart = 20 + S.snapGap * 10 + 2;
  const mid = (near + apart) / 2 - 1;
  const a = body(0, 0, 10);
  const b = body(near, 0, 10);
  const at = (x) => () => [a, { ...b, x }];
  assert.equal(run(m, 0.5, at(near)).bridges.length, 0, 'close but not touching');
  assert.equal(run(m, 0.5, at(20)).bridges.length, 1, 'touching');
  const held = run(m, 0.3, at(mid)).bridges;
  assert.equal(held.length, 1, 'holds on at a gap that would not have joined them');
  assert.ok(held[0].pull > 0.5 && held[0].hold === 1);
  const snapping = run(m, 0.1, at(apart)).bridges;
  assert.ok(snapping.length === 1 && snapping[0].hold < 1, 'the ends draw back');
  assert.equal(run(m, S.retract + 0.05, at(apart)).bridges.length, 0);
});

test('a packed group keeps at most a few bridges per cell', () => {
  const m = new LiquidMotion(S);
  const cells = [];
  for (let i = 0; i < 49; i++) cells.push(body((i % 7) * 18, Math.floor(i / 7) * 18, 10));
  const { bridges } = run(m, 1, () => cells);
  const count = new Map();
  for (const l of bridges) for (const k of [l.a, l.b]) count.set(k, (count.get(k) ?? 0) + 1);
  assert.ok(bridges.length > 10);
  assert.ok(Math.max(...count.values()) <= S.bridgesPerCell);
});

test('enemies never bridge by touching, only while dividing', () => {
  const m = new LiquidMotion(S);
  const prey = (x, over) => body(x, 0, 10, { group: GROUP.prey, ...over });
  const p = prey(0, { id: 900 });
  assert.equal(run(m, 0.3, () => [p, prey(19, { id: 901 })]).bridges.length, 0);
  const child = prey(-20, { id: 902, pulse: 1 });
  const first = [{ ...p, pulse: 1 }, prey(19, { id: 901 }), { ...child }];
  m.step(DT, first, false, 0.9);
  assert.ok(Math.abs(first[2].x) < 2, 'the newborn starts inside its parent');
  const after = run(m, S.birth + 0.1, () => [p, child]);
  assert.equal(after.bodies[1].x, -20, 'and ends exactly where the rules put it');
  assert.equal(after.bridges.length, 0);
});

test('melting: the group drains into the main cell, which swells and then settles', () => {
  const m = new LiquidMotion(S);
  const main = body(0, 0, 10, { main: true });
  const others = Array.from({ length: 12 }, (_, i) => body(Math.cos(i), Math.sin(i), 10));
  const { bodies } = run(m, 0.9, () => [main, ...others], true);
  assert.equal(m.melt, 1);
  assert.ok(bodies.slice(1).every((b) => b.r < 1));
  assert.ok(bodies[0].r > 14 && bodies[0].r <= 10 * (1 + S.swell) + 1e-6);
  const settled = run(m, 3, () => [main]).bodies[0];
  assert.ok(Math.abs(settled.r - 10) < 0.1);
  assert.equal(m.melt, 0);
});

test('the table: bodies on screen only, all numbers finite, a rim sample per direction', () => {
  const p = new LiquidPack();
  p.pack([body(0, 0, 40, { main: true }), body(100, 0, 20), body(5000, 0, 20)], [], VIEW, S, 0);
  assert.equal(p.rows, 2);
  assert.equal(p.count[GROUP.player], 2);
  assert.ok(p.data.every(Number.isFinite));
  assert.deepEqual([...p.data.slice(0, 4)], [500, 500, 40, 0]);
  const rim = p.data.slice(RIM_AT * 4, RIM_AT * 4 + RIM);
  assert.ok(rim.every((v) => v > 0.4 && v < 2));
  assert.ok(MARK_AT + MAX_MARKS * 2 <= RIM_AT && RIM_AT + RIM / 4 <= ROW, 'the parts of a row do not overlap');
});

test('an overfull screen leaves out prey, never the player', () => {
  const p = new LiquidPack();
  const bodies = Array.from({ length: MAX_ROWS + 50 }, (_, i) => body((i % 30) * 10, 0, 8, { group: GROUP.prey }));
  bodies.push(body(0, 0, 20, { main: true }));
  p.pack(bodies, [], VIEW, S, 0);
  assert.equal(p.rows, MAX_ROWS);
  assert.equal(p.count[GROUP.player], 1);
  assert.equal(p.count[GROUP.prey], MAX_ROWS - 1);
});
