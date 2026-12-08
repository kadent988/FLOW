// Hyper-mutation models (owner 2026-12-08): every hyper-mutation hand-designed, every pair of two
// healthy supports generated from its parents. Looks are proposals; who gets which kind is the rule.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ALL_HYPER_PAIRS, complexOf, SUPPORT_KINDS, isToxicKind } from '../dist/stages/origin/Mutations.js';
import { hyperLook, hasHandModel } from '../dist/stages/origin/HyperLooks.js';
import { hyperRim } from '../dist/stages/origin/liquid/HyperForms.js';

const supportPair = (a, b) => SUPPORT_KINDS.includes(a) && SUPPORT_KINDS.includes(b) && !isToxicKind(a) && !isToxicKind(b);

test('every hyper-mutation has its own model: hand-designed, or generated for two supports', () => {
  const forms = new Set();
  for (const [a, b, info] of ALL_HYPER_PAIRS) {
    const look = hyperLook(complexOf(a, b));
    assert.ok(look, `${info.name} has a model`);
    assert.equal(look.hand, !supportPair(a, b), `${info.name}: ${supportPair(a, b) ? 'generated' : 'hand-designed'}`);
    if (!supportPair(a, b)) assert.ok(hasHandModel(info.name));
    assert.ok(!forms.has(look.form), `${info.name}'s outline is its own`);
    forms.add(look.form);
  }
});

test('hyper outlines stay a sane size all the way round', () => {
  for (const [a, b] of ALL_HYPER_PAIRS) {
    const { form } = hyperLook(complexOf(a, b));
    for (let i = 0; i < 64; i++) {
      const r = hyperRim(form, (i / 64) * Math.PI * 2);
      assert.ok(r > 0.4 && r < 2, `form ${form} rim ${r}`);
    }
  }
});

test('a plain mutation has no hyper model', () => {
  assert.equal(hyperLook(null), null);
});
