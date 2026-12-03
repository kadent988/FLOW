// Tests for the post-processing look settings (LookConfig). The shaders themselves need a browser
// with WebGL and are checked by eye (V / L in ORIGIN).
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, EFFECTS, EFFECT_SLIDERS, allOn, effectiveParams, presetCopy } from '../dist/core/rendering/LookConfig.js';

test('every preset keeps each effect inside its slider range', () => {
  for (const [name, p] of Object.entries(PRESETS)) {
    for (const fx of EFFECTS) {
      const s = EFFECT_SLIDERS[fx];
      const v = p[s.key];
      assert.ok(v >= s.min && v <= s.max, `${name}.${s.key} = ${v}`);
    }
  }
});

test('a switched-off effect gets strength 0 and the others are untouched', () => {
  const p = PRESETS['ink-wash'];
  for (const fx of EFFECTS) {
    const on = { ...allOn(), [fx]: false };
    const e = effectiveParams(p, on);
    assert.equal(e[EFFECT_SLIDERS[fx].key], 0);
    for (const other of EFFECTS) if (other !== fx) assert.equal(e[EFFECT_SLIDERS[other].key], p[EFFECT_SLIDERS[other].key]);
  }
});

test('tuning a copy never changes the preset', () => {
  const c = presetCopy('deep-gloss');
  c.bloom = 0;
  c.gain[0] = 0;
  assert.notEqual(PRESETS['deep-gloss'].bloom, 0);
  assert.notEqual(PRESETS['deep-gloss'].gain[0], 0);
});
