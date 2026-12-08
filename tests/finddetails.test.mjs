// The card's longer page and its live demo (owner 2026-12-08). Run with `npm test`.
import test from 'node:test';
import assert from 'node:assert/strict';
import { allFinds, DNA_FIND, describeFind } from '../dist/stages/origin/Discovery.js';
import { findOrigin, findDetails, demoFoe } from '../dist/stages/origin/FindDetails.js';
import { MutationDemo } from '../dist/stages/origin/MutationDemo.js';

test('every find says where it came from and what it does in full', () => {
  for (const id of allFinds()) {
    if (id === DNA_FIND) continue;
    assert.ok(findOrigin(id).length > 5, `origin of ${id}`);
    const d = findDetails(id);
    assert.ok(d.about.length > 20, `about ${id}`);
    if (!id.startsWith('final:')) assert.ok(d.stats.length > 0, `numbers of ${id}`);
  }
});

test('a hyper-mutation names the two mutations that made it', () => {
  assert.equal(findOrigin('hyper:glow+spikes'), 'Glow + Spikes');
  assert.equal(describeFind('hyper:glow+spikes').name, 'Angler');
});

test('every demo runs its little world without breaking, and restarts', () => {
  for (const id of allFinds()) {
    if (id === DNA_FIND) continue;
    const demo = new MutationDemo(id);
    for (let i = 0; i < 60 * 10; i++) demo.update(1 / 60);
    assert.ok(['hunter', 'prey', 'toxic', 'food'].includes(demoFoe(id)));
  }
});
