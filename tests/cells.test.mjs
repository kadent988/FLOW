// Tests for ORIGIN's procedural cell designs (pure parts). Drawing is checked by eye in ?stage=cells.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cellIndividual, cellOutline, designCell, designPour, drift, liquidBlob, rimAt } from '../dist/core/painting/CellDesign.js';

const roles = ['player', 'prey', 'hunter', 'food'];

test('the same seed gives the same cell design; different seeds differ', () => {
  for (const role of roles) {
    assert.deepEqual(designCell(77, role), designCell(77, role));
    const a = designCell(1, role);
    const b = designCell(2, role);
    assert.notDeepEqual(a, b, role);
  }
  assert.deepEqual(designPour(5), designPour(5));
});

test('layers of a cell are different paints, so it never reads as one flat blob', () => {
  const apart = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  let fails = 0;
  for (let seed = 1; seed <= 200; seed++) {
    for (const role of ['player', 'prey']) {
      const d = designCell(seed, role);
      if (apart(d.skin, d.body) < 110) fails++;
      if (role === 'prey' && apart(d.heart, d.body) < 110) fails++;
    }
  }
  assert.ok(fails <= 4, `${fails} designs with layers too alike`);
});

test('only hunters have spikes', () => {
  for (let seed = 1; seed <= 50; seed++) {
    assert.equal(designCell(seed, 'player').spikes, 0);
    assert.equal(designCell(seed, 'prey').spikes, 0);
    assert.ok(designCell(seed, 'hunter').spikes >= 7);
  }
});

test('individuals vary a little but stay the same make', () => {
  const d = designCell(9, 'prey');
  const a = cellIndividual(d, 1);
  const b = cellIndividual(d, 2);
  assert.notDeepEqual(a.lobes, b.lobes);
  assert.equal(a.lobes.length, d.lobes.length);
  assert.equal(a.skinWidth, d.skinWidth);
  assert.equal(a.spots.length, d.spots.length);
});

test('the outline is a liquid: it keeps changing shape over time but stays a sane blob', () => {
  for (const role of roles) {
    for (let seed = 1; seed <= 20; seed++) {
      const d = designCell(seed, role);
      let lo = Infinity;
      let hi = 0;
      const shapes = [];
      for (let t = 0; t < 30; t += 0.5) {
        const shape = [];
        for (let i = 0; i < 24; i++) {
          const v = rimAt(d.lobes, d.seed, (i / 24) * Math.PI * 2, t, d.pods);
          lo = Math.min(lo, v);
          hi = Math.max(hi, v);
          shape.push(v);
        }
        shapes.push(shape);
      }
      assert.ok(lo >= 0.42 && hi <= 2.4, `${role} ${seed}: rim ${lo.toFixed(2)}..${hi.toFixed(2)}`);
      // Over half a minute the shape moves clearly away from how it started.
      const diff = Math.max(...shapes.slice(6).map((sh) => Math.max(...shapes[0].map((v, i) => Math.abs(v - sh[i])))));
      assert.ok(diff > 0.07, `${role} ${seed}: shape barely changed (${diff.toFixed(3)})`);
      // And it moves smoothly: no jumps between frames a 60th of a second apart.
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        assert.ok(Math.abs(rimAt(d.lobes, d.seed, a, 5, d.pods) - rimAt(d.lobes, d.seed, a, 5 + 1 / 60, d.pods)) < 0.04);
      }
    }
  }
});

test('outline points sit around the centre at about the radius, and stretch along the heading', () => {
  const d = designCell(4, 'player');
  const pts = cellOutline(d, d.lobes, { x: 100, y: 50, r: 20, heading: 0, stretch: 0, t: 3 });
  assert.equal(pts.length, 22);
  for (const p of pts) {
    const dist = Math.hypot(p.x - 100, p.y - 50);
    assert.ok(dist > 20 * 0.4 && dist < 20 * 2.4);
  }
  const wide = (s) => {
    const q = cellOutline(d, d.lobes, { x: 0, y: 0, r: 20, heading: 0, stretch: s, t: 3, points: 40 });
    const xs = q.map((p) => p.x);
    const ys = q.map((p) => p.y);
    return (Math.max(...xs) - Math.min(...xs)) / (Math.max(...ys) - Math.min(...ys));
  };
  assert.ok(wide(1) > wide(0) * 1.3);
});

test('parts drift inside the body and liquid blobs stay near their size', () => {
  for (let i = 0; i < 10; i++) {
    for (let t = 0; t < 20; t += 0.7) {
      const q = drift(123, i, t, 0.3, 0.7);
      assert.ok(q.d >= 0.3 - 1e-9 && q.d <= 0.7 + 1e-9);
    }
  }
  const b = liquidBlob(0, 0, 10, 6, 5, 2.5);
  for (const p of b) assert.ok(Math.hypot(p.x, p.y) < 10 * 1.3);
});
