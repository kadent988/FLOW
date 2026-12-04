// ORIGIN's three boss songs (owner 2026-12-04, log entry 100): pure patterns and rules; the boss is known from the start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SONG, SONGS, VOICE_LAYER, audibleLayers, hitsAt, songForBoss, stepOffset, stepSeconds, noteHz } from '../dist/core/audio/PocketSongs.js';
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

test('the characters: the Mire slow and heaviest in the bass, the Bulwark fastest, the Umbra in between and sparse', () => {
  const { mire, bulwark, umbra } = SONG;
  assert.ok(mire.bpm < umbra.bpm && umbra.bpm < bulwark.bpm, `${mire.bpm} / ${umbra.bpm} / ${bulwark.bpm}`);
  assert.ok(mire.drive > bulwark.drive && mire.drive > umbra.drive, 'the Mire has the most driven bass');
  assert.ok(mire.rootHz < 50, 'the Mire sits low');
  const kicks = (song) => {
    let n = 0;
    for (let bar = 0; bar < 4; bar++) for (let step = 0; step < 16; step++) n += hitsAt(song, bar, step, MAX_LAYERS).filter((h) => h.voice === 'kick').length;
    return n;
  };
  assert.ok(kicks(umbra) < kicks(bulwark), 'the Umbra kicks less than the Bulwark');
  const hits = (song) => {
    let n = 0;
    for (let bar = 0; bar < 4; bar++) for (let step = 0; step < 16; step++) n += hitsAt(song, bar, step, MAX_LAYERS).length;
    return n / (4 * 16 * stepSeconds(song));
  };
  assert.ok(hits(bulwark) > hits(umbra) * 1.5, 'the Bulwark is the busiest per second');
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
            const hz = noteHz(song, h.note, h.voice === 'lead' ? 2 : 1);
            assert.ok(hz > 20 && hz < 5000, `${name} ${h.voice} ${hz.toFixed(0)} Hz`);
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
const QUIET = { nutrientDensity: 0, nutrientsPerLevel: 0, autoFirstFuse: false, autoFuseDelay: 1e9, enemyStartLevel: 99, hunterStartLevel: 99, zonesOn: false, currentsOn: false, hungerRates: [0] };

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
