import test from 'node:test';
import assert from 'node:assert/strict';
import { carried, describeFind, finalId, hyperId, kindId } from '../dist/stages/origin/Discovery.js';
import { emptyTree, mutationOfKind, FINALS, HYPER_PAIRS, KIND_INFO } from '../dist/stages/origin/Mutations.js';

const dup = (mutation, extra = {}) => ({ isMain: false, state: 'normal', mutation, ...extra });

test('what is yours: duplicates and DNA, not the dying or the main', () => {
  const dna = emptyTree();
  assert.deepEqual(carried([dup(null)], dna), []);
  dna.leaves.push('shell');
  const ids = carried([dup(mutationOfKind('spikes')), dup(mutationOfKind('glow'), { state: 'dying' }), dup(mutationOfKind('leech'), { isMain: true })], dna);
  assert.deepEqual(ids.sort(), [kindId('shell'), kindId('spikes')].sort());
});

test('every find has a name and words for its card', () => {
  const ids = [...Object.keys(KIND_INFO).map(kindId), ...Object.keys(FINALS).map(finalId), ...HYPER_PAIRS.map(([a, b]) => hyperId(a, b))];
  for (const id of ids) {
    const d = describeFind(id);
    assert.ok(d.name && d.text.length > 3 && !d.text.includes('undefined'), `${id}: ${d.text}`);
  }
});

test('a pair is the same find either way round', () => {
  assert.equal(hyperId('shell', 'spikes'), hyperId('spikes', 'shell'));
});
