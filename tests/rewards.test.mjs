import { test } from 'node:test';
import assert from 'node:assert/strict';
import { claimRunReward, potTier, rollReward, TIER_ODDS } from '../dist/meta/tree/Rewards.js';
import { loadText, newRecord } from '../dist/meta/tree/TreeRecord.js';
import { POTS3 } from '../dist/meta/tree/TreePots3D.js';
import { potId, SAPLING_KINDS } from '../dist/meta/tree/PlantChoices.js';

const seeded = (s = 1) => () => (s = (s * 48271) % 2147483647) / 2147483647;
const store = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
};

test('every reward is new, and in the end the player has everything', () => {
  const rng = seeded();
  let r = newRecord(1);
  const total = POTS3.length - 2 + SAPLING_KINDS.length - 1;
  for (let i = 0; i < total; i++) r = rollReward(r, POTS3, rng).record;
  assert.equal(r.pots.length, POTS3.length);
  assert.equal(new Set(r.pots).size, POTS3.length);
  assert.equal(r.saplings.length, SAPLING_KINDS.length);
  assert.equal(rollReward(r, POTS3, rng), null);
});

test('cooler pots are rarer', () => {
  const rng = seeded(7);
  const seen = {};
  for (let i = 0; i < 4000; i++) {
    const t = rollReward(newRecord(1), POTS3, rng).reward.tier;
    seen[t] = (seen[t] ?? 0) + 1;
  }
  assert.ok(seen.Common > seen.Uncommon && seen.Uncommon > seen.Rare && seen.Rare > seen['Very rare'] && seen['Very rare'] > seen.Legendary, JSON.stringify(seen));
  assert.ok(seen.Legendary / 4000 < TIER_ODDS.Legendary / 50);
  const pot = (name) => potTier(POTS3.find((p) => p.name === name));
  assert.equal(pot('Classic'), 'Common');
  assert.equal(pot('Stone cat'), 'Rare');
  assert.equal(pot('Ember Heart'), 'Legendary');
});

test('a won run saves its reward and the boss song; a lost one saves only the reward', () => {
  const s = store();
  const start = newRecord(1).saplings[0].points;
  const won = claimRunReward(s, 'room', POTS3, { won: true, song: 'glowtide' }, seeded(3));
  assert.equal(won.song, 'glowtide');
  const after = loadText(s.getItem('room'));
  assert.ok(after.songs.includes('glowtide'));
  assert.equal(after.pots.length + after.saplings.length, 4, 'the starters and one more');
  assert.equal(after.runs, 1);
  assert.equal(after.saplings[0].points - start, 2.5, 'a won run grows the plant on display');
  const again = claimRunReward(s, 'room', POTS3, { won: true, song: 'glowtide' }, seeded(4));
  assert.equal(again.song, null, 'already owned');
  const lost = claimRunReward(s, 'room', POTS3, { won: false, song: 'hush' }, seeded(5));
  assert.equal(lost.song, null);
  assert.ok(lost.reward);
  assert.ok(!loadText(s.getItem('room')).songs.includes('hush'));
  assert.equal(loadText(s.getItem('room')).saplings[0].points - start, 6, 'a lost run grows it less');
});

test('every reward pot name in the tier list is a real pot', () => {
  const ids = new Set(POTS3.map((p) => potId(p.family, p.name)));
  assert.equal(ids.size, POTS3.length);
  assert.ok(POTS3.filter((p) => potTier(p) === 'Uncommon').length === 20 && POTS3.filter((p) => potTier(p) === 'Rare').length === 12);
});
