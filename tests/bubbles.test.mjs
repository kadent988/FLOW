// ORIGIN 0.7: the DNA bubbles floating in the main cell's liquid layer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { GeneBubbles, DEFAULT_BUBBLES } from '../dist/stages/origin/liquid/GeneBubbles.js';

const DT = 1 / 60;
const ring = (t) => Float32Array.from({ length: 48 }, (_, i) => 0.9 + 0.15 * Math.sin(3 * (i / 48) * Math.PI * 2 + t));

test('bubbles stay in the liquid layer while the cell is shaken hard, and never overlap much', () => {
  const g = new GeneBubbles();
  g.setSizes([0.08, 0.08, 0.1, 0.07, 0.09, 0.075]);
  for (let i = 0; i < 60 * 20; i++) {
    const t = i * DT;
    // Wild shaking: direction flips several times a second.
    const x = Math.sin(t * 13) * 80 + Math.sin(t * 4.1) * 200;
    const y = Math.cos(t * 11) * 60;
    const rg = ring(t);
    g.step(DT, x, y, 20, rg);
    for (const b of g.bubbles) {
      const d = Math.hypot(b.x, b.y);
      let u = (Math.atan2(b.y, b.x) / (Math.PI * 2)) * 48;
      u = ((u % 48) + 48) % 48;
      const j = Math.floor(u);
      const rim = rg[j] * (1 - (u - j)) + rg[(j + 1) % 48] * (u - j);
      assert.ok(d + b.size <= rim * DEFAULT_BUBBLES.rimUse + 1e-6, `escaped at ${t.toFixed(2)} s`);
      // Out of the core too, wherever the layer is wide enough for the bubble.
      if (rim * DEFAULT_BUBBLES.rimUse - DEFAULT_BUBBLES.core > 2 * b.size) assert.ok(d - b.size >= DEFAULT_BUBBLES.core - 1e-6, `into the core at ${t.toFixed(2)} s`);
    }
  }
  const [p, q] = g.bubbles;
  assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > (p.size + q.size) * 0.7);
});

test('a sudden stop throws the bubbles forward; at rest they keep drifting', () => {
  const g = new GeneBubbles();
  g.setSizes([0.08, 0.08, 0.08]);
  let x = 0;
  for (let i = 0; i < 120; i++) { x += 600 * DT; g.step(DT, x, 0, 20); }
  const before = g.bubbles.reduce((t, b) => t + b.x, 0) / 3;
  for (let i = 0; i < 20; i++) g.step(DT, x, 0, 20);
  const after = g.bubbles.reduce((t, b) => t + b.x, 0) / 3;
  assert.ok(after > before + 0.05, `forward ${before.toFixed(2)} -> ${after.toFixed(2)}`);
  const snap = g.bubbles.map((b) => [b.x, b.y]);
  for (let i = 0; i < 240; i++) g.step(DT, x, 0, 20);
  assert.ok(g.bubbles.some((b, i) => Math.hypot(b.x - snap[i][0], b.y - snap[i][1]) > 0.05));
});

test('place: the stretch draws a bubble further along the heading', () => {
  const b = { x: 0.6, y: 0, vx: 0, vy: 0, size: 0.08 };
  const plain = GeneBubbles.place(b, 0, 0, 10, 0, 1);
  const long = GeneBubbles.place(b, 0, 0, 10, 0, 1.5);
  assert.ok(Math.abs(plain.x - 6) < 1e-9 && long.x > plain.x);
});
