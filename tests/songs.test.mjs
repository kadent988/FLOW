// ORIGIN's three boss songs (owner 2026-12-04, log entry 100): pure patterns and rules; the boss is known from the start.
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLOS, SONG, SONG_TITLES, SONGS, VOICE_LAYER, audibleLayers, hitHz, hitsAt, layerVolume, songForBoss, stepOffset, stepSeconds, noteHz } from '../dist/core/audio/PocketSongs.js';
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
  assert.equal(songForBoss('toxic', 1), 'bloom');
  assert.equal(songForBoss('shadow', 1), 'hush');
  assert.equal(songForBoss('toxic', 2), 'rampart');
  assert.equal(songForBoss('shielded', 1), 'glowtide');
  assert.equal(songForBoss('shielded', 2), 'summit');
  assert.equal(songForBoss('shadow', 2), 'lantern');
  assert.deepEqual([...SONGS].sort(), ['bloom', 'bulwark', 'glowtide', 'hush', 'lantern', 'mire', 'rampart', 'summit', 'umbra']);
  assert.equal(new Set(SONGS.map((n) => SONG_TITLES[n])).size, SONGS.length, 'every song has its own name');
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

test('the characters: the Mire a murky swamp (redone 2026-12-09), the Bulwark the warm melodic one, the Umbra sparse with a bell', () => {
  const { mire, bulwark, umbra } = SONG;
  assert.ok(mire.swamp && !mire.metal, 'the Mire uses the swamp kit');
  assert.equal(mire.lead, 'sick', 'the Mire sings sickly');
  assert.ok(mire.subWeight > bulwark.subWeight && mire.subWeight > umbra.subWeight, 'the Mire has the heaviest sub');
  assert.ok(mire.pump > bulwark.pump && mire.pump > umbra.pump, 'the Mire pumps the hardest');
  assert.ok(mire.rootHz < 50, 'the Mire sits low');
  assert.ok(leadNotes(mire) >= 5, 'the Mire now has a melody');
  assert.ok(count(mire, 'perc') > count(bulwark, 'perc'), 'the Mire bubbles more');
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

test('each boss plays any of its three songs: all come up over many runs', () => {
  const s = new OriginSim(1000, 1000, 5, QUIET);
  s.resize(1000, 1000, 1);
  const seen = new Set([s.songVariant]);
  for (let i = 0; i < 40; i++) {
    s.reset(500, 500);
    seen.add(s.songVariant);
  }
  assert.deepEqual([...seen].sort(), [0, 1, 2]);
});

test('the third songs are catchy: a two-bar hook that comes back in the second half of the phrase, and a full melody', () => {
  for (const name of ['glowtide', 'summit', 'lantern']) {
    const song = SONG[name];
    const bar = (b) => {
      const out = [];
      for (let step = 0; step < 16; step++) for (const h of song.pattern(b, step)) if (h.voice === 'lead') out.push(step + ':' + h.note);
      return out.join();
    };
    assert.equal(bar(0), bar(4), name + ': the hook returns');
    assert.ok(leadNotes(song) >= 8, name + ': ' + leadNotes(song) + ' melody notes');
  }
});

test('song updates (owner 2026-12-09): Glowtide softer melody and crunchy drums, the Hush on a piano with softer drums, Lantern without the spacey bells', () => {
  const vel = (song, voice) => {
    let m = 0;
    for (let bar = 0; bar < 8; bar++) for (let step = 0; step < 16; step++) for (const h of song.pattern(bar, step)) if (h.voice === voice) m = Math.max(m, h.vel);
    return m;
  };
  assert.ok(vel(SONG.glowtide, 'lead') <= 0.5);
  assert.ok(SONG.glowtide.crunch > 0);
  assert.equal(SONG.hush.lead, 'piano');
  assert.ok(SONG.hush.drumLevel < 1);
  assert.ok(SONG.lantern.percRatio <= 1.5, 'woody, not metallic');
  assert.ok(!('mireHolo' in SONG), 'the holos are gone');
});

test('names (owner 2026-12-09): nine named songs, three holos with a bracket, one holo per boss', () => {
  assert.equal(SONGS.length, 9);
  const bracketed = SONGS.filter((n) => SONG_TITLES[n].endsWith(")") && SONG_TITLES[n].includes(" ("));
  assert.deepEqual([...bracketed].sort(), [...HOLOS].sort());
  for (const boss of ['toxic', 'shielded', 'shadow']) assert.equal([0, 1, 2].filter((v) => HOLOS.includes(songForBoss(boss, v))).length, 1, boss);
  assert.equal(SONG.glowtide.lead, 'warm');
});
