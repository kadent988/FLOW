// The title columns, the side pause menu, the lineage record and the hold-to-skip timer (log entry 118).
import test from 'node:test';
import assert from 'node:assert/strict';
import { boxAt, lineageLayout, settingsLayout, sideLayout, titleLayout } from '../dist/ui/MenuLayout.js';
import { codex, lineageEntryOf, withEntry, worthKeeping, LINEAGE_MAX } from '../dist/stages/origin/Lineage.js';
import { INTRO_SKIP, IntroSkip } from '../dist/stages/origin/IntroSkip.js';

test('the title screen is six equal columns left to right, with the gear in the bottom-left corner', () => {
  for (const [w, h] of [[1920, 1080], [1280, 720], [800, 600]]) {
    const lay = titleLayout(w, h);
    assert.equal(lay.columns.length, 6);
    for (const [i, c] of lay.columns.entries()) {
      assert.ok(Math.abs(c.w - w / 6) < 1e-9);
      assert.ok(Math.abs(c.x - (i * w) / 6) < 1e-9);
      assert.equal(c.h, h);
    }
    assert.equal(boxAt(lay.columns, 5, h / 2), 0, 'left edge is ORIGIN');
    assert.equal(boxAt(lay.columns, w - 5, h / 2), 5, 'right edge is the sixth stage');
    assert.ok(lay.gear.x < w / 6 && lay.gear.y + lay.gear.h <= h && lay.gear.y > h / 2);
  }
});

test('the pause menu sits at the left edge; settings fit in the space beside it', () => {
  for (const [w, h] of [[1920, 1080], [1280, 720], [800, 600]]) {
    const lay = sideLayout(7, w, h);
    assert.equal(lay.panel.x, 0);
    assert.ok(lay.panel.w < w / 2);
    assert.equal(lay.content.x, lay.panel.w);
    for (const r of lay.rows) assert.ok(r.x + r.w <= lay.panel.w + 1e-9 && r.y + r.h <= h);
    const s = settingsLayout(7, 5, w, h, lay.content.x, lay.content.w);
    for (const row of s.rows) assert.ok(row.x >= lay.content.x && row.x + row.w <= w + 1e-9, `${w}x${h}`);
    const l = lineageLayout(40, w, h, lay.content);
    assert.ok(l.rows.length > 0 && l.rows.length <= 40);
    assert.ok(l.rows.at(-1).y + l.rows.at(-1).h <= h);
    assert.ok(l.detail.x > l.rows[0].x + l.rows[0].w);
  }
});

test('a lineage entry keeps the genes a run wrote; the newest comes first and copies are replaced', () => {
  const e = lineageEntryOf({
    id: 'a', at: '2026-12-05T10:00:00Z', seconds: 312.4, level: 5,
    leaves: ['spikes', 'glow', 'spikes', 'leech'],
    complexes: [{ kind: 'spikes', name: 'Angler', pair: ['spikes', 'glow'] }, null],
    final: { kind: 'spear', name: 'Spear', main: 'spikes' },
  });
  assert.equal(e.seconds, 312);
  assert.deepEqual(e.complexes, [{ name: 'Angler', pair: ['spikes', 'glow'] }]);
  assert.ok(worthKeeping(e));
  assert.ok(!worthKeeping({ ...e, final: null }), 'a run without its final hybrid is not a generation (owner 2026-12-08)');
  let list = withEntry([], e);
  list = withEntry(list, { ...e, id: 'b' });
  list = withEntry(list, { ...e, level: 6 });
  assert.deepEqual(list.map((x) => x.id), ['a', 'b']);
  assert.equal(list[0].level, 6);
  for (let i = 0; i < LINEAGE_MAX + 5; i++) list = withEntry(list, { ...e, id: `n${i}` });
  assert.equal(list.length, LINEAGE_MAX);
  const c = codex([e]);
  assert.equal(c.kinds, 3);
  assert.equal(c.hypers, 1);
  assert.equal(c.finals, 1);
  assert.equal(c.finalsOf, 7);
});

test('holding the left button through the intro skips it; a click or letting go does not', () => {
  const s = new IntroSkip();
  const step = 1 / 60;
  let skipped = false;
  for (let t = 0; t < 0.3; t += step) skipped ||= s.update(step, true, true);
  s.update(step, true, false); // let go: starts again
  assert.equal(s.progress, 0);
  assert.ok(!skipped);
  let held = 0;
  while (!skipped && held < 10) {
    skipped = s.update(step, true, true);
    held += step;
  }
  assert.ok(skipped);
  assert.ok(Math.abs(held - (INTRO_SKIP.wait + INTRO_SKIP.fill)) < 0.05, `skipped after ${held.toFixed(2)} s`);
  // Outside the intro nothing happens.
  const o = new IntroSkip();
  for (let t = 0; t < 5; t += step) assert.ok(!o.update(step, false, true));
});

test("every version has what's-new notes: the newest entry is package.json's version", async () => {
  const { readFile } = await import('node:fs/promises');
  const { WHATS_NEW, notesFor } = await import('../dist/ui/WhatsNew.js');
  const pkg = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(WHATS_NEW[0].version, pkg.version, 'raise the version and add its notes in src/ui/WhatsNew.ts together');
  for (const n of WHATS_NEW) assert.ok(n.notes.length > 0 && n.title, n.version);
  assert.equal(notesFor(`v${pkg.version}`).version, pkg.version);
});
