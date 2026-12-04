// ORIGIN 0.8: music driven by group size (layers by duplicates, smoothed). The sound itself is not tested.
import test from 'node:test';
import assert from 'node:assert/strict';
import { layersFor, LayerGate, LAYER_AT, MAX_LAYERS } from '../dist/core/audio/MusicLayers.js';

test('each threshold of duplicates adds one layer, up to five at 50', () => {
  assert.equal(layersFor(0), 0);
  assert.equal(layersFor(1), 1);
  assert.equal(layersFor(4), 1);
  assert.equal(layersFor(5), 2);
  assert.equal(layersFor(15), 3);
  assert.equal(layersFor(30), 4);
  assert.equal(layersFor(50), MAX_LAYERS);
  assert.deepEqual([...LAYER_AT], [1, 5, 15, 30, 50]);
});

test('a layer comes in at once', () => {
  const g = new LayerGate(0);
  assert.equal(g.step(3, 1 / 60), 3);
});

test('losing cells thins the music only after a moment, one layer at a time', () => {
  const g = new LayerGate(0, 3);
  g.step(4, 1 / 60);
  // A brief dip (a cell dies and another is born) changes nothing.
  for (let i = 0; i < 60; i++) g.step(3, 1 / 60);
  assert.equal(g.step(4, 1 / 60), 4);
  // A real loss: down to 1 layer, one step at a time.
  const seen = [];
  for (let i = 0; i < 60 * 12; i++) {
    const v = g.step(1, 1 / 60);
    if (seen[seen.length - 1] !== v) seen.push(v);
  }
  assert.deepEqual(seen, [4, 3, 2, 1]);
});
