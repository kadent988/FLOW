// ORIGIN's three boss songs (owner 2026-12-04, log entry 100): pure patterns and rules; the boss is known from the start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SONG, SONGS, VOICE_LAYER, audibleLayers, hitHz, hitsAt, layerVolume, songForBoss, stepOffset, stepSeconds, noteHz } from '../dist/core/audio/PocketSongs.js';
import { MAX_LAYERS } from '../dist/core/audio/MusicLayers.js';
import { OriginSim } from '../dist/stages/origin/OriginSim.js';

const voicesIn = (song, layers, bars = 8) => {
  const seen = new Set();
  for (let bar = 0; bar < bars; bar++) for (let step = 0; step < 16; step++) for (const h of hitsAt(song, bar, step, layers)) seen.add(h.voice);
  return seen;
};

test('each boss has its own song', () => {
  assert.equal(songForBoss('toxic'), 'mire');
  assert.equal(songForBoss('shielded'), 'bulwark');
  assert.equal(songForBoss('shadow'), 'umbra');
  assert.deepEqual([...SONGS].sort(), ['bulwark', 'mire', 'umbra']);
});

const leadNotes = (song) => {
  const notes = new Set();
  for (let bar = 0; bar < 8; bar++) for (let step = 0; step < 16; step++) for (const h of hitsAt(song, bar, step, MAX_LAYERS)) if (h.voice === 'lead') notes.add(h.note);
  return notes.size;
};
const count = (song, voice) => {
  let n = 0;
  for (let bar = 0; bar < 8; bar++) for (let step = 0; step < 16; step++) n += hitsAt(song, bar, step, MAX_LAYERS).filter((h) => h.voice === voice).length;
  return n / (8 * 16 * stepSeconds(song));
};

test('the characters (owner, entry 102): the Mire all kick and bass, the Bulwark the warm melodic one, the Umbra sparse with a bell', () => {
  const { mire, bulwark, umbra } = SONG;
  assert.ok(mire.subWeight > bulwark.subWeight && mire.subWeight > umbra.subWeight, 'the Mire has the heaviest sub');
  assert.ok(mire.pump > bulwark.pump && mire.pump > umbra.pump, 'the Mire pumps the hardest');
  assert.ok(mire.rootHz < 50, 'the Mire sits low');
  for (const other of [bulwark, umbra]) {
    assert.ok(count(mire, 'kick') > count(other, 'kick'), 'the Mire kicks the most');
    assert.ok(count(mire, 'bass') > count(other, 'bass'), 'the Mire has the most bass notes');
    assert.ok(leadNotes(mire) < leadNotes(other) / 2, 'the Mire has hardly any melody');
  }
  assert.ok(count(umbra, 'kick') < count(bulwark, 'kick'), 'the Umbra kicks the least');
  assert.equal(umbra.lead, 'bell', 'the Umbra sings with a bell');
});

test('the song grows with the group: no duplicates = kick and drone only; every layer adds its voices', () => {
  for (const name of SONGS) {
    const song = SONG[name];
    const base = voicesIn(song, 0);
    assert.ok(base.has('kick'), `${name}: kick at layer 0`);
    for (const v of base) assert.equal(VOICE_LAYER[v], 0, `${name}: ${v} plays at layer 0`);
    let prev = base.size;
    for (let l = 1; l <= MAX_LAYERS; l++) {
      const now = voicesIn(song, l);
      assert.ok(now.size > prev, `${name}: layer ${l} adds something`);
      prev = now.size;
    }
    for (const v of voicesIn(song, MAX_LAYERS)) assert.ok(VOICE_LAYER[v] <= MAX_LAYERS);
  }
});

test('patterns are fixed (the same bar sounds the same) and notes are sensible', () => {
  for (const name of SONGS) {
    const song = SONG[name];
    for (let step = 0; step < 16; step++) assert.deepEqual(hitsAt(song, 5, step, MAX_LAYERS), hitsAt(song, 5, step, MAX_LAYERS));
    for (let bar = 0; bar < 8; bar++) {
      for (let step = 0; step < 16; step++) {
        for (const h of hitsAt(song, bar, step, MAX_LAYERS)) {
          assert.ok(h.vel > 0 && h.vel <= 1, `${name} ${h.voice} vel ${h.vel}`);
          if (h.note !== undefined) {
            const hz = hitHz(song, h);
            assert.ok(hz > 25 && hz < 2000, `${name} ${h.voice} ${hz.toFixed(0)} Hz`);
          }
        }
      }
    }
  }
});

test('layers that are fading out stay heard until the fade ends (gaps in the list are fine: this once silenced the song)', () => {
  const fade = [];
  fade[4] = 10;
  fade[5] = 10;
  assert.equal(audibleLayers(2, fade, 5), 5);
  assert.equal(audibleLayers(2, fade, 11), 2);
  assert.equal(audibleLayers(3, [], 0), 3);
  assert.ok(Number.isFinite(audibleLayers(0, fade, 0)));
});

test('the start is calm: layer 0 has no hats, claps or noise, only a soft kick and the pad; volume grows with layers', () => {
  for (const name of SONGS) {
    assert.deepEqual([...voicesIn(SONG[name], 0)].sort(), ['kick', 'pad'], name);
    for (let bar = 0; bar < 8; bar++) for (let step = 0; step < 16; step++) for (const h of hitsAt(SONG[name], bar, step, 0)) if (h.voice === 'kick') assert.ok(h.vel <= 0.85);
  }
  for (let l = 1; l <= MAX_LAYERS; l++) assert.ok(layerVolume(l) > layerVolume(l - 1));
  assert.ok(layerVolume(0) <= 0.6);
});

test('the Bulwark and the Umbra have a melody that comes in early (layer 2) and changes over the phrase', () => {
  for (const name of ['bulwark', 'umbra']) {
    const notes = new Set();
    for (let bar = 0; bar < 8; bar++) for (let step = 0; step < 16; step++) for (const h of hitsAt(SONG[name], bar, step, 2)) if (h.voice === 'lead') notes.add(h.note);
    assert.ok(notes.size >= 5, name + ': ' + notes.size + ' melody notes');
  }
});

test('swing pushes only every second step, and never past the next one', () => {
  for (const name of SONGS) {
    const song = SONG[name];
    const s = stepSeconds(song);
    for (let step = 0; step < 16; step++) {
      const at = stepOffset(song, step);
      if (step % 2 === 0) assert.ok(Math.abs(at - step * s) < 1e-12);
      else assert.ok(at >= step * s && at < (step + 1) * s);
    }
  }
});

const MAIN = { x: 500, y: 500, vx: 0, vy: 0, speedNorm: 0, heading: 0 };
const QUIET = { fuseNeedsMutation: false, nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, enemyStartLevel: 99, hunterStartLevel: 99, zonesOn: false, currentsOn: false, hungerRates: [0] };

test('the boss is known when the run starts, and it is the one that arrives', () => {
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed++) {
    const s = new OriginSim(1000, 1000, seed, QUIET);
    s.resize(1000, 1000, 1);
    s.step(1 / 60, MAIN);
    const planned = s.upcomingBoss;
    seen.add(planned);
    s.skipToBoss();
    assert.equal(s.bossType, planned, `seed ${seed}`);
  }
  assert.deepEqual([...seen].sort(), ['shadow', 'shielded', 'toxic'], 'all three come up');
});

test('a restart may bring a different boss; the lab can still swap one in', () => {
  const s = new OriginSim(1000, 1000, 3, QUIET);
  s.resize(1000, 1000, 1);
  const bosses = new Set([s.upcomingBoss]);
  for (let i = 0; i < 12; i++) {
    s.reset(500, 500);
    bosses.add(s.upcomingBoss);
  }
  assert.ok(bosses.size >= 2, [...bosses].join());
  s.swapBoss('shadow');
  assert.equal(s.upcomingBoss, 'shadow');
});
