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

test('sloshing: stop suddenly and the liquid surges forward, swings back and settles', () => {
  const m = new LiquidMotion(S);
  let x = 0;
  const speed = 600;
  const step = (moving) => {
    if (moving) x += speed * DT;
    const b = body(x, 0, 20, { id: 900, main: true });
    m.step(DT, [b], false, 0.9);
    return b;
  };
  // Cruising: once settled, the liquid is barely thrown.
  for (let i = 0; i < 120; i++) step(true);
  assert.ok(Math.abs(step(true).sloshX) < 0.02);
  // A sudden stop throws it forward (the way it was going)...
  let most = 0;
  let back = 0;
  const after = [];
  for (let i = 0; i < 180; i++) after.push(step(false).sloshX);
  for (const o of after) most = Math.max(most, o);
  for (const o of after) back = Math.min(back, o);
  assert.ok(most > 0.15 && most <= S.sloshMax + 1e-9, `forward surge ${most.toFixed(3)}`);
  // ...then it swings back past the middle and settles.
  assert.ok(back < -0.01, `swing back ${back.toFixed(3)}`);
  assert.ok(Math.abs(after.at(-1)) < 0.02, `settled ${after.at(-1).toFixed(3)}`);
});

test('sloshing: setting off leaves the liquid behind; a jump is not movement', () => {
  const m = new LiquidMotion(S);
  let x = 0;
  const at = (dx) => {
    x += dx;
    const b = body(x, 0, 20, { id: 901 });
    m.step(DT, [b], false, 0.9);
    return b;
  };
  for (let i = 0; i < 30; i++) at(0);
  let least = 0;
  for (let i = 0; i < 20; i++) least = Math.min(least, at(600 * DT).sloshX);
  assert.ok(least < -0.1, `lagged ${least.toFixed(3)}`);
  const m2 = new LiquidMotion(S);
  m2.step(DT, [body(0, 0, 20, { id: 902 })], false, 0.9);
  const jumped = body(100000, 0, 20, { id: 902 });
  m2.step(DT, [jumped], false, 0.9);
  assert.equal(jumped.sloshX, 0);
});

test('reorganizing: the cells dissolve and pour in along streams, churning the main cell', () => {
  const m = new LiquidMotion(S);
  const main = body(0, 0, 20, { id: 950, main: true });
  // Six cells come in from one side (a 120° arc), closing in over the fusion.
  let t = 0;
  let last = null;
  let churn = 0;
  let thrown = 0;
  for (; t < 0.9; t += DT) {
    const d = 120 * (1 - t / 0.9);
    const bodies = [{ ...main }, ...Array.from({ length: 6 }, (_, i) => body(Math.cos(i * 0.4 - 1) * d, Math.sin(i * 0.4 - 1) * d, 12, { id: 960 + i }))];
    const bridges = m.step(DT, bodies, true, 0.9);
    churn = Math.max(churn, bodies[0].churn);
    thrown = Math.max(thrown, Math.hypot(bodies[0].sloshX, bodies[0].sloshY));
    last = { bodies, bridges };
    if (t > 0.3 && t < 0.4) {
      // Mid-way: every cell is dissolving, drawn out toward the main one, and joined to it by a stream.
      for (const b of bodies.slice(1)) {
        assert.ok(b.dissolve > 0.3, `dissolve ${b.dissolve}`);
        assert.ok(Math.abs(Math.cos(b.heading - Math.atan2(-b.y, -b.x)) - 1) < 1e-6);
      }
      assert.ok(bridges.filter((l) => l.b === 'c950').length >= 6);
    }
  }
  assert.ok(churn > 0.2, `churn ${churn.toFixed(2)}`);
  assert.ok(thrown > 0.1, `thrown ${thrown.toFixed(3)}`);
  // The table hides a dissolved cell's nucleus and core.
  const p = new LiquidPack();
  const gone = body(0, 0, 30, { dissolve: 1 });
  p.pack([gone], [], VIEW, S, 1);
  assert.equal(p.data[5 * 4 + 3], 0);
  assert.equal(p.data[10 * 4 + 2], 0);
  assert.ok(last.bodies.slice(1).every((b) => b.r < 12));
});

test('soft-body rim: it flattens against an enemy, bulges on the far side, and keeps its area', () => {
  const m = new LiquidMotion(S);
  const mine = () => body(0, 0, 20, { id: 1001, main: true });
  const foe = () => body(34, 0, 20, { id: 1002, group: GROUP.hunter });
  let bodies = [];
  for (let i = 0; i < 90; i++) {
    bodies = [mine(), foe()];
    m.step(DT, bodies, false, 0.9);
  }
  const ring = bodies[0].ring;
  assert.ok(ring && ring.length === 48);
  // Sample 0 points at the enemy (angle 0), sample 24 away from it.
  assert.ok(ring[0] < 0.8, `flattened ${ring[0].toFixed(2)}`);
  assert.ok(ring[24] > ring[0] + 0.2, `far side ${ring[24].toFixed(2)}`);
  // Never into the hard core, and the same amount of liquid.
  assert.ok(Math.min(...ring) >= S.ringFloor - 1e-6);
  const area = ring.reduce((t, h) => t + h * h, 0) / 48;
  assert.ok(area > 0.85 && area < 1.25, `area ${area.toFixed(2)}`);
});

test('soft-body rim: at rest it never settles back into one fixed form', () => {
  const m = new LiquidMotion(S);
  const snap = [];
  for (let i = 0; i < 60 * 12; i++) {
    const b = body(0, 0, 20, { id: 1003, t: i * DT });
    m.step(DT, [b], false, 0.9);
    if (i % 240 === 239) snap.push(Array.from(b.ring));
  }
  const diff = (p, q) => Math.max(...p.map((v, i) => Math.abs(v - q[i])));
  assert.ok(diff(snap[0], snap[1]) > 0.03 && diff(snap[1], snap[2]) > 0.03, `shapes drift: ${diff(snap[0], snap[1]).toFixed(3)}, ${diff(snap[1], snap[2]).toFixed(3)}`);
});

test('soft-body rim: a sudden stop throws the front of the rim out', () => {
  const m = new LiquidMotion(S);
  let x = 0;
  let b;
  for (let i = 0; i < 120; i++) { x += 600 * DT; b = body(x, 0, 20, { id: 1004 }); m.step(DT, [b], false, 0.9); }
  const before = b.ring[0] - b.ring[24];
  let most = -Infinity;
  for (let i = 0; i < 30; i++) { b = body(x, 0, 20, { id: 1004 }); m.step(DT, [b], false, 0.9); most = Math.max(most, b.ring[0] - b.ring[24]); }
  assert.ok(most > before + 0.1, `front vs back ${before.toFixed(2)} -> ${most.toFixed(2)}`);
});
