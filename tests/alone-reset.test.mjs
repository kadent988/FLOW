// ALONE's hold-to-reset (owner 2026-12-05, entry 124) and its song "Nowhere": pure timing and patterns.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { centreAt, chargeAt, cursorGrow, CURSOR_SIZE, GROW, HOLD_START, CHARGE, onePixel, zoomAt, zoomSeconds } from '../dist/stages/alone/AloneReset.js';
import { LYDIAN, SONG, SONGS, hitsAt } from '../dist/core/audio/PocketSongs.js';

test('alone reset: a short press is no hold; the effect builds over the charge and is full at its end', () => {
  assert.equal(chargeAt(HOLD_START * 0.9), 0);
  assert.ok(chargeAt(HOLD_START + CHARGE / 2) > 0.4 && chargeAt(HOLD_START + CHARGE / 2) < 0.6);
  assert.equal(chargeAt(HOLD_START + CHARGE), 1);
  assert.equal(chargeAt(99), 1);
});

test('alone reset: the zoom runs from the screen down to one pixel, always shrinking, and centres first', () => {
  const size = 12000;
  const z0 = 1.08;
  const z1 = onePixel(size, 1);
  assert.ok(Math.abs(size * z1 - 1) < 1e-9, 'the drawing is one pixel at the end');
  const secs = zoomSeconds(z0 / z1);
  assert.ok(secs > 2.4 && secs < 5, `${secs.toFixed(2)} s`);
  assert.equal(zoomAt(0, secs, z0, z1), z0);
  assert.ok(Math.abs(zoomAt(secs, secs, z0, z1) - z1) < 1e-12);
  let last = Infinity;
  for (let t = 0; t <= secs; t += secs / 50) {
    const z = zoomAt(t, secs, z0, z1);
    assert.ok(z <= last + 1e-12);
    last = z;
  }
  assert.equal(centreAt(secs / 2, secs), 1);
  assert.equal(onePixel(size, 2) * 2 * size, 1, 'one device pixel on a sharper screen');
});

test('alone reset: the new cursor grows from one pixel to its size, overshooting a little', () => {
  assert.ok(Math.abs(cursorGrow(0, 1) - 1) < 1e-9);
  assert.ok(Math.abs(cursorGrow(GROW, 1) - CURSOR_SIZE) < 1e-9);
  let peak = 0;
  for (let t = 0; t <= GROW; t += GROW / 60) peak = Math.max(peak, cursorGrow(t, 1));
  assert.ok(peak > CURSOR_SIZE && peak < CURSOR_SIZE * 1.3);
});

test('Nowhere, ALONE\'s song: its own, not a boss song; F lydian melody; starts with only a kick and a pad', () => {
  const song = SONG.alone;
  assert.ok(!SONGS.includes('alone'));
  assert.equal(song.lead, 'toy');
  const notes = new Set();
  const voices0 = new Set();
  for (let bar = 0; bar < 8; bar++) {
    for (let step = 0; step < 16; step++) {
      for (const h of hitsAt(song, bar, step, 5)) if (h.voice === 'lead') notes.add(h.note);
      for (const h of hitsAt(song, bar, step, 0)) voices0.add(h.voice);
    }
  }
  for (const n of notes) assert.ok(LYDIAN.includes(((n % 12) + 12) % 12), `note ${n} in F lydian`);
  assert.ok(notes.has(18) || notes.has(6), 'the raised fourth is in it');
  assert.deepEqual([...voices0].sort(), ['kick', 'pad']);
  assert.ok(song.bpm < 80, 'slow');
});
