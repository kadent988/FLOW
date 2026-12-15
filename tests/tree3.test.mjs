import * as THREE from 'three';
import test from 'node:test';
import assert from 'node:assert/strict';
import { GROWTH, maturity, pointsFor, pointsForProgress } from '../dist/meta/tree/TreeGrowth.js';
import { buildArchitecture, limbsAt, PLANTS } from '../dist/meta/tree/TreeBranches.js';
import { houseplantAt } from '../dist/meta/tree/Houseplants.js';
import { addRun, loadText, newRecord, progressOf, saveText, treeAt, withProgress } from '../dist/meta/tree/TreeRecord.js';

const PLAIN = { finished: true, boss: false, finds: 0 };
const SET = { seed: 5, plant: 'money' };
const runs = (n, o = PLAIN, seed = 5) => {
  let r = withProgress(newRecord(seed), 0);
  for (let i = 0; i < n; i++) r = addRun(r, o);
  return r;
};

test('growth: it takes a lot of runs to grow fully, but the first runs already show', () => {
  const m = (n) => maturity(runs(n).saplings[0].points);
  assert.ok(m(1) > 0.03, 'one run shows');
  assert.ok(m(100) < 0.95, 'not grown at 100 runs: ' + m(100));
  assert.equal(m(GROWTH.full / pointsFor(PLAIN)), 1, 'grown at full points');
});

test('growth: progress and points are inverses', () => {
  for (const p of [0, 0.1, 0.37, 0.8, 1]) assert.ok(Math.abs(maturity(pointsForProgress(p)) - p) < 1e-9, String(p));
});

test('money tree: three plaited trunks that grow, thicken and are the same every time', () => {
  const arch = buildArchitecture(SET);
  assert.deepEqual(arch, buildArchitecture(SET));
  assert.notDeepEqual(arch, buildArchitecture({ ...SET, seed: 6 }));
  assert.equal(arch.length, 5);
  assert.equal(limbsAt(arch, 0).length, 0);
  const young = limbsAt(arch, 0.2);
  const old = limbsAt(arch, 1);
  assert.ok(young[0].grown < old[0].grown && young[0].radii[0] < old[0].radii[0]);
  // The green shoots are the trunks running on, and every leaf stalk starts on one of them.
  const toPath = (p) => Math.min(...arch.flatMap((l) => l.path.slice(1).map((b, i) => {
    const a = l.path[i];
    const d = b.map((v, k) => v - a[k]);
    const t = Math.max(0, Math.min(1, d.reduce((s, v, k) => s + v * (p[k] - a[k]), 0) / d.reduce((s, v) => s + v * v, 0)));
    return Math.hypot(...d.map((v, k) => p[k] - a[k] - v * t));
  })));
  const stalks = houseplantAt('money', 5, 1).small.stems.filter((s) => s.c0[1] === 0.54);
  assert.ok(stalks.length >= 15);
  for (const s of stalks) assert.ok(toPath(s.points[0]) < 1e-6);
  // As a real one grows: leaves low on the young stems, shed by the time the braid is wood.
  const low = (p) => houseplantAt('money', 5, p).small.stems.filter((s) => s.c0[1] === 0.54 && s.points[0][1] < 0.15).length;
  assert.ok(low(0.2) > 0 && low(1) === 0);
  // Only the money tree has wood.
  for (const plant of PLANTS.filter((p) => p !== 'money' && p !== 'ficus' && p !== 'mandrake' && p !== 'snapjaw')) assert.deepEqual(buildArchitecture({ seed: 5, plant }), []);
});

test('houseplants: each grows from nothing, keeps gaining leaves, is deterministic, faces square to its blades', () => {
  for (const plant of ['aloe', 'sedum', 'snake', 'zebra', 'money', 'lily', 'aglaonema', 'ficus', 'japanlily', 'sprout', 'mandrake', 'snapjaw']) {
    const count = (p) => {
      const h = houseplantAt(plant, 5, p);
      return h.blades.length + h.small.leaves.length;
    };
    assert.equal(count(0), 0, plant);
    assert.ok(count(0.1) > 0 && count(1) > count(0.1), plant);
    const grown = houseplantAt(plant, 5, 1);
    assert.deepEqual(grown, houseplantAt(plant, 5, 1), plant);
    assert.ok(grown.blades.length < 14000 && grown.small.leaves.length <= 1400 && grown.small.petals.length <= 420, plant);
    for (const l of grown.blades) assert.ok(Math.abs(l.dir[0] * l.up[0] + l.dir[1] * l.up[1] + l.dir[2] * l.up[2]) < 1e-6, plant);
  }
  assert.ok(houseplantAt('lily', 5, 1).small.petals.length >= 3, 'the lily flowers');
  assert.equal(houseplantAt('lily', 5, 0.4).small.petals.length, 0, 'not while young');
  // Burro's tail goes over whatever rim it is given and hangs below it.
  const rim = { r: 0.2, y: 0.05 };
  for (const st of houseplantAt('sedum', 5, 1, rim).small.stems) {
    const end = st.points.at(-1);
    assert.ok(Math.hypot(end[0], end[2]) > rim.r && end[1] < rim.y);
  }
});

test('record: save and restore round-trips, and bad saves are refused or cleaned', () => {
  const base = runs(20);
  const r = withProgress({ ...base, pot: 3, backdrop: 'cyanotype', pots: [...base.pots, 'pot:Metal/Brass'], saplings: [{ ...base.saplings[0], kind: 'snake-0', colouring: 0, settings: { seed: 9, plant: 'snake' } }] }, 0.42);
  const back = loadText(saveText(r));
  assert.deepEqual(back, r);
  assert.ok(Math.abs(progressOf(back) - 0.42) < 1e-9);
  assert.deepEqual(treeAt(back), treeAt(r), 'the same tree comes back');
  assert.equal(loadText(null), null);
  assert.equal(loadText('not json'), null);
  assert.equal(loadText('{"settings":{}}'), null);
  assert.equal(loadText('{"saplings":[]}'), null);
  const odd = loadText(JSON.stringify({ saplings: [{ settings: { seed: 3 }, points: -5 }, 'junk'], current: 9 })).saplings[0];
  assert.equal(odd.kind, 'money-0');
  assert.equal(odd.points, 0);
  assert.equal(loadText(saveText({ ...r, soil: 'stones' })).soil, 'stones');
  assert.equal(loadText(saveText({ ...r, soil: 'lava' })).soil, 'earth');
});

test('saves from before the trees went: trees become one money tree with the most growth; old flowers keep their colour family', () => {
  const sap = (plant, colouring, points) => ({ colouring, points, settings: { seed: points + 1, plant } });
  const old = loadText(JSON.stringify({ v: 3, saplings: [sap('tree', 2, 90), sap('cane', 0, 10), sap('flower', 2, 30), sap('succulent', 4, 5)], current: 2 }));
  assert.deepEqual(old.saplings.map((s) => s.kind), ['money-0', 'flower-3', 'succulent-6']);
  assert.equal(old.saplings[0].points, 90);
  assert.equal(old.saplings[old.current].kind, 'flower-3', 'the poppy on display is now a red zinnia, still on display');
});

test('succulent: leaves appear one by one from the centre, then lengthen, widen, uncurl and lean out', async () => {
  const { ROSETTE_DEFAULTS, rosetteAt, cleanRosette } = await import('../dist/meta/tree/Rosette.js');
  const S = ROSETTE_DEFAULTS;
  assert.equal(rosetteAt(S, 5, 0).length, 0, 'nothing at 0');
  assert.deepEqual(rosetteAt(S, 5, 0.5), rosetteAt(S, 5, 0.5), 'deterministic');
  let count = 0;
  let last = new Map();
  for (let p = 0.01; p <= 1.0001; p += 0.01) {
    const leaves = rosetteAt(S, 5, p);
    assert.ok(leaves.length >= count, 'leaves never vanish');
    count = leaves.length;
    for (const l of leaves) {
      const b = last.get(l.rank);
      if (b && l.dry === 0) {
        assert.ok(l.length >= b.length - 1e-12, 'lengthens');
        assert.ok(l.width >= b.width - 1e-12, 'widens');
        assert.ok(l.tilt >= b.tilt - 1e-12, 'leans out');
        assert.ok(l.open >= b.open - 1e-12, 'opens');
      }
      last.set(l.rank, l);
    }
  }
  assert.equal(count, S.leaves, 'all leaves by the end');
  const grown = rosetteAt(S, 5, 1);
  // A new leaf is an upright cupped bud; the outer ones lean far out with a gentle curve.
  const young = rosetteAt(S, 5, 0.3).at(-1);
  assert.ok(young.open < 0.2 && young.tilt < 0.4 && young.curl > 1);
  assert.ok(grown[3].tilt > 1 && grown[3].curl < 0.7);
  assert.ok(grown[0].dry > 0 && grown[10].dry === 0, 'the oldest leaves dry');
  // A sapling already has a few leaves.
  assert.ok(rosetteAt(S, 5, 0.08).length >= 3);
  assert.ok(rosetteAt({ ...S, openness: 1.4 }, 5, 1)[8].tilt > rosetteAt({ ...S, openness: 0.6 }, 5, 1)[8].tilt);
  const c = cleanRosette({ leaves: 500, blush: -2 });
  assert.equal(c.leaves, 60);
  assert.equal(c.blush, 0);
  assert.equal(c.openness, S.openness);
});

test('succulent motion: leaves settle with a small overshoot; the plant leans slowly towards the light', async () => {
  const { settle, leanTowards, MOTION } = await import('../dist/meta/tree/Rosette.js');
  const target = { tilt: 1, curl: 0.5 };
  let m = settle(undefined, { tilt: 0.2, curl: 1.4 }, 0.016);
  assert.equal(m.tilt, 0.2, 'a new leaf starts where it is');
  let most = 0;
  for (let i = 0; i < 180; i++) {
    m = settle(m, target, 1 / 60);
    most = Math.max(most, m.tilt);
  }
  assert.ok(Math.abs(m.tilt - 1) < 0.01 && Math.abs(m.curl - 0.5) < 0.01, 'settled within 3 s');
  assert.ok(most > 1.001 && most < 1.25, 'a small overshoot');
  // A big step is as stable as small ones.
  assert.ok(Math.abs(settle({ tilt: 0, curl: 0, vTilt: 0, vCurl: 0 }, target, 0.5).tilt) < 2);
  let lean = [0, 0];
  for (let i = 0; i < 60; i++) lean = leanTowards(lean, 1, 0, 0.05);
  assert.ok(lean[0] > 0 && lean[0] < MOTION.lightLean * 0.5, 'gradual: under half way in 3 s');
  for (let i = 0; i < 1200; i++) lean = leanTowards(lean, 1, 0, 0.05);
  assert.ok(Math.abs(lean[0] - MOTION.lightLean) < 0.005 && Math.abs(lean[1]) < 1e-9);
});

test('succulent forms: the star is narrow and pointed; the tower grows pairs up a lengthening stem; no two leaves match', async () => {
  const { ROSETTE_DEFAULTS, rosetteAt, succulentStem, cleanRosette } = await import('../dist/meta/tree/Rosette.js');
  const star = rosetteAt({ ...ROSETTE_DEFAULTS, form: 'star' }, 9, 1);
  const ros = rosetteAt(ROSETTE_DEFAULTS, 9, 1);
  const ratio = (ls) => ls.reduce((t, l) => t + l.width / l.length, 0) / ls.length;
  assert.ok(ratio(star) < ratio(ros) * 0.7, 'star leaves are narrower');
  assert.ok(star.every((l) => l.point > 0.7), 'star leaves are pointed');
  const tower = rosetteAt({ ...ROSETTE_DEFAULTS, form: 'tower' }, 9, 1);
  for (let i = 0; i + 1 < tower.length; i += 2) assert.equal(tower[i].y, tower[i + 1].y, 'leaves in pairs');
  assert.ok(Math.abs(Math.abs(tower[0].azimuth - tower[1].azimuth) - Math.PI) < 0.3, 'a pair faces opposite ways');
  let h = 0;
  for (let p = 0.05; p <= 1; p += 0.05) {
    const s = succulentStem({ ...ROSETTE_DEFAULTS, form: 'tower' }, 9, p);
    assert.ok(s.height >= h - 1e-12, 'the stem only lengthens');
    h = s.height;
  }
  assert.ok(h > 0.05, 'a visible stem');
  // Variety: lengths and tilts are all different.
  assert.equal(new Set(ros.map((l) => l.length.toFixed(5))).size, ros.length);
  assert.equal(cleanRosette({ form: 'tree' }).form, 'rosette');
});

test('fern: fronds unroll from a coil, leaflets open as the unrolling passes; deterministic', async () => {
  const { fernAt, partCount } = await import('../dist/meta/tree/SmallPlants.js');
  const { ROSETTE_DEFAULTS: S } = await import('../dist/meta/tree/Rosette.js');
  assert.equal(fernAt(S, 3, 0).stems.length, 0);
  assert.deepEqual(fernAt(S, 3, 0.5), fernAt(S, 3, 0.5));
  const grown = fernAt(S, 3, 1);
  assert.equal(grown.stems.length, partCount(S, 5, 18), 'every frond by the end');
  // A young frond is a coil: its tip turns back down near its base; a grown one reaches out.
  const young = fernAt(S, 3, 0.05).stems[0];
  const tip = young.points.at(-1);
  const len = young.points.reduce((t, p, i, a) => (i ? t + Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1], p[2] - a[i - 1][2]) : 0), 0);
  assert.ok(Math.hypot(tip[0], tip[1], tip[2]) < len * 0.6, 'a fiddlehead is coiled');
  const old = grown.stems[4].points.at(-1);
  assert.ok(Math.hypot(old[0], old[2]) > 0.08, 'a grown frond arches out');
  // Leaflets open from the base: at mid-unroll the lower leaflets are more open than the upper.
  const mid = fernAt(S, 3, 0.12);
  const opens = mid.leaves.filter((l) => l.open > 0.9).length;
  assert.ok(opens > 0 && opens < mid.leaves.length, 'some open, some still folded');
  for (const l of grown.leaves) {
    assert.ok(Math.abs(l.along[0] * l.up[0] + l.along[1] * l.up[1] + l.along[2] * l.up[2]) < 1e-6, 'face is square to the leaflet');
    assert.ok(l.thickness < l.width * 0.2, 'thin');
  }
});

test('flowering plant: buds nod then lift and open; flowers fade and drop; buds and flowers together when grown', async () => {
  const { flowerAt } = await import('../dist/meta/tree/SmallPlants.js');
  const { ROSETTE_DEFAULTS: S } = await import('../dist/meta/tree/Rosette.js');
  const grown = flowerAt(S, 4, 1);
  assert.ok(grown.leaves.length >= 7, 'low leaves and stem leaves');
  const stages = grown.eyes.map((e) => e.stage);
  assert.ok(stages.some((s) => s === 2), 'a spent seed head');
  assert.ok(stages.some((s) => s > 0.9 && s <= 1), 'an open flower');
  // Follow the first stem: its head points down as a bud, up when open.
  const headAt = (p) => {
    const st = flowerAt(S, 4, p).stems[0];
    const a = st.points.at(-2);
    const b = st.points.at(-1);
    return (b[1] - a[1]) / Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  };
  assert.ok(headAt(0.24) < headAt(0.4), 'a nodding bud lifts as it opens');
  // Petals: closed round the axis in bud, open later, gone when spent.
  const bud = flowerAt(S, 4, 0.22).petals;
  const open = flowerAt(S, 4, 0.45).petals;
  assert.ok(bud.length > 0 && open.length > 0);
  assert.ok(bud.every((p) => p.open < 0.2), 'a bud is closed');
  assert.ok(open.some((p) => p.open > 0.9), 'a flower is open');
  assert.ok(flowerAt(S, 4, 0.12 + 0.72).petals.length < open.length + flowerAt(S, 4, 0.84).eyes.length * 9, 'spent flowers lose petals');
  assert.deepEqual(flowerAt(S, 4, 0.6), flowerAt(S, 4, 0.6));
});

test('saplings: a new player has a grown money tree, the classic pot and Kaden’s Pot; runs grow the one on display', async () => {
  const { SAPLING_KINDS, STARTER_POT, potId, unlockPots, cleanPots, COLOURING_NAMES } = await import('../dist/meta/tree/PlantChoices.js');
  const { newRecord, loadText, saveText, giveSapling, chooseSapling, currentSapling, ownsSapling } = await import('../dist/meta/tree/TreeRecord.js');
  const fresh = newRecord(5);
  assert.equal(progressOf(fresh), 1, 'starts fully grown');
  const r = withProgress(fresh, 0); // to watch it grow
  assert.equal(r.saplings.length, 1);
  const first = currentSapling(r);
  assert.equal(first.kind, 'money-0');
  assert.equal(first.settings.plant, 'money');
  assert.equal(COLOURING_NAMES.money[first.colouring], 'Money tree');
  assert.deepEqual(r.pots, [STARTER_POT, "pot:Woven/Kaden's Pot"]);
  assert.equal(STARTER_POT, potId('Terracotta', 'Classic'));
  // Every kind has a unique key and a name; every plant has at least one.
  assert.equal(new Set(SAPLING_KINDS.map((k) => k.key)).size, SAPLING_KINDS.length);
  for (const p of PLANTS) assert.ok(SAPLING_KINDS.some((k) => k.plant === p), p);
  // A new sapling starts at 0%, has its own seed, and runs grow only the one on display.
  let g = addRun(addRun(r, PLAIN), PLAIN);
  g = giveSapling(g, 'fern-1', 77);
  assert.equal(giveSapling(g, 'fern-1', 99), g, 'one of each kind');
  assert.ok(ownsSapling(g, 'fern-1'));
  assert.equal(g.saplings[1].points, 0);
  assert.equal(g.saplings[1].settings.seed, 77);
  assert.equal(g.saplings[1].settings.plant, 'fern');
  const before = g.saplings[0].points;
  g = addRun(chooseSapling(g, 1), PLAIN);
  assert.equal(g.saplings[0].points, before, 'the money tree did not grow while the fern was shown');
  assert.ok(g.saplings[1].points > 0);
  assert.equal(chooseSapling(g, 0).saplings[0].points, before, 'switching back keeps its growth');
  // Pots.
  assert.deepEqual(unlockPots(r.pots, 'pot:Metal/Brass', 'pot:Metal/Brass'), [STARTER_POT, "pot:Woven/Kaden's Pot", 'pot:Metal/Brass']);
  assert.deepEqual(cleanPots(['x', 7, 'pot:Metal/Brass']), [STARTER_POT, "pot:Woven/Kaden's Pot", 'pot:Metal/Brass']);
  const back = loadText(saveText({ ...g, pots: unlockPots(g.pots, 'pot:Metal/Zinc') }));
  assert.equal(back.saplings.length, 2);
  assert.equal(back.current, 1);
  assert.deepEqual(back.pots, [STARTER_POT, "pot:Woven/Kaden's Pot", 'pot:Metal/Zinc']);
  // An older save (one plant) becomes one sapling with its growth.
  const old = loadText(JSON.stringify({ settings: { seed: 3, plant: 'fern' }, points: 40, colourings: { fern: 2 } }));
  assert.equal(old.saplings.length, 1);
  assert.equal(old.saplings[0].kind, 'fern-2');
  assert.equal(old.saplings[0].points, 40);
  assert.deepEqual(old.pots, [STARTER_POT, "pot:Woven/Kaden's Pot"]);
});

test('room music: three songs to start, the rest locked, saves cleaned', async () => {
  const { ROOM_SONGS, STARTER_SONGS, cleanSongs } = await import('../dist/meta/tree/PlantChoices.js');
  const { giveSong } = await import('../dist/meta/tree/TreeRecord.js');
  const { SONG_TITLES } = await import('../dist/core/audio/PocketSongs.js');
  assert.deepEqual(STARTER_SONGS.map((s) => SONG_TITLES[s]), ['Stronghold', 'Umbra', 'Sludgeworks']);
  const r = newRecord(3);
  assert.deepEqual(r.songs, [...STARTER_SONGS]);
  assert.equal(r.song, 'bulwark');
  for (const s of ROOM_SONGS) assert.ok(SONG_TITLES[s], s);
  const more = giveSong(giveSong(r, 'hush'), 'hush');
  assert.equal(more.songs.length, 4);
  // A save: silence is kept, an unowned or unknown song falls back, unknown songs are dropped.
  assert.equal(loadText(saveText({ ...r, song: null })).song, null);
  assert.equal(loadText(saveText({ ...r, song: 'lantern' })).song, 'bulwark');
  assert.deepEqual(cleanSongs(['hush', 'nope', 'hush']), [...STARTER_SONGS, 'hush']);
  // An old save without music gets the starting three.
  const old = JSON.parse(saveText(r));
  delete old.songs;
  delete old.song;
  assert.deepEqual(loadText(JSON.stringify(old)).songs, [...STARTER_SONGS]);
});

test('species: the named plants are all there; rosettes, ferns and flowers have their own rows', async () => {
  const { SPECIES, speciesOf } = await import('../dist/meta/tree/Species.js');
  const { newSapling } = await import('../dist/meta/tree/TreeRecord.js');
  const { SAPLING_KINDS } = await import('../dist/meta/tree/PlantChoices.js');
  const names = SAPLING_KINDS.map((k) => k.name).join(', ');
  for (const n of ['Aloe vera', 'Echeveria serrana', 'Sedum morganianum', 'Snake plant', 'Zebra plant', 'Money tree', 'Peace lily', 'Aglaonema', 'Ginseng ficus', 'Japanese peace lily', 'Sprout', 'Mandrake', 'Snapjaw', 'cosmos', 'zinnia', 'tulip']) assert.ok(names.includes(n), n);
  for (const k of SAPLING_KINDS.filter((k) => ['succulent', 'fern', 'flower'].includes(k.plant))) assert.ok(SPECIES.some((s) => s.key === k.key), k.key);
  assert.equal(newSapling('succulent-0', 4).rosette.leaves, speciesOf('succulent-0').rosette.leaves);
  assert.deepEqual(speciesOf('money-0'), { key: 'money-0' });
});

test('species: silhouettes differ, not only colours', async () => {
  const { speciesOf } = await import('../dist/meta/tree/Species.js');
  const { fernAt, flowerAt } = await import('../dist/meta/tree/SmallPlants.js');
  const { ROSETTE_DEFAULTS } = await import('../dist/meta/tree/Rosette.js');
  // A Boston fern has many more, narrower leaflets than a maidenhair.
  const fern = (c) => fernAt(ROSETTE_DEFAULTS, 5, 1, speciesOf('fern-' + c)).leaves;
  assert.ok(fern(1).length > fern(0).length);
  assert.ok(fern(1)[40].width / fern(1)[40].length < fern(0)[40].width / fern(0)[40].length);
  // A zinnia is layered, a cosmos is one ring of eight, a tulip a closed cup of six.
  const flower = (c) => flowerAt(ROSETTE_DEFAULTS, 5, 0.5, speciesOf('flower-' + c));
  const petals = (c) => flower(c).petals.length / Math.max(1, flower(c).eyes.length);
  assert.ok(petals(7) <= 6 && petals(0) > 6 && petals(3) > petals(0) * 2, [petals(0), petals(3), petals(7)].join(' '));
});

test('material library: seamless wrap sampling and whole repeats round a stem', async () => {
  const { sampleWrapped, repeatsRound } = await import('../dist/meta/tree/MaterialLibrary.js');
  const h = [0, 1, 1, 0];
  assert.ok(Math.abs(sampleWrapped(h, 2, 0.1, 0.3) - sampleWrapped(h, 2, 1.1, -0.7)) < 1e-9, 'wraps both ways');
  assert.ok(Math.abs(sampleWrapped(h, 2, 0.25, 0.25) - 0) < 1e-9);
  assert.equal(repeatsRound(0.001, 0.09), 1);
  assert.equal(repeatsRound(0.2, 0.09), 2);
});

test('ground: parts sink neither into the soil nor through the pot wall; blades turn up to clear', async () => {
  const { clearOf, clearBlade } = await import('../dist/meta/tree/Ground.js');
  const b = { rimTop: 0.03, soil: () => 0.01, inner: () => 0.08, outer: () => 0.09, floor: -0.1 };
  assert.deepEqual(clearOf(b, [0.02, -0.01, 0]), [0.02, 0.0115, 0]);
  const w = clearOf(b, [0.086, 0, 0]);
  assert.ok(Math.abs(w[0] - 0.0915) < 1e-9);
  assert.deepEqual(clearOf(b, [0.2, -0.2, 0]), [0.2, -0.0985, 0]);
  assert.deepEqual(clearOf(b, [0.05, 0.05, 0]), [0.05, 0.05, 0]);
  // A broad leaf hanging over the lip: its tip is clear outside, its middle is not, until it is lifted.
  const { bladeHits, clearStem } = await import('../dist/meta/tree/Ground.js');
  const over = [0.05, 0.03, 0];
  const hang = [0.8, -0.6, 0];
  const shape = { up: [0.6, 0.8, 0], half: 0.2, drop: 0.1 };
  assert.ok(bladeHits(b, over, hang, 0.14, shape));
  assert.ok(!bladeHits(b, over, clearBlade(b, over, hang, 0.14, shape), 0.14, shape));
  assert.ok(clearStem(b, [[0, 0, 0], [0.04, 0.02, 0], [0.12, b.rimTop - 0.01, 0]])[2][1] > b.rimTop);
  const d = clearBlade(b, [0, 0.012, 0], [1, -0.3, 0].map((x) => x / Math.hypot(1, 0.3)), 0.05);
  assert.ok(0.012 + d[1] * 0.05 >= 0.0114);
});

test("pots: Kaden's Pot and three mosaics are there, their names survive a save, the new patterns differ", async () => {
  const { POTS3 } = await import('../dist/meta/tree/TreePots3D.js');
  const { potId, cleanPots } = await import('../dist/meta/tree/PlantChoices.js');
  const kaden = POTS3.find((p) => p.name === "Kaden's Pot");
  assert.ok(cleanPots([potId(kaden.family, kaden.name)]).includes("pot:Woven/Kaden's Pot"));
  for (const p of POTS3) assert.ok(cleanPots([potId(p.family, p.name)]).includes(potId(p.family, p.name)), p.name);
  const mosaics = POTS3.filter((p) => /mosaic/i.test(p.name));
  assert.equal(mosaics.length, 4);
  // The very rare ones: Kaden's Pot and the two legendary pots, never the starter.
  assert.deepEqual(POTS3.filter((p) => p.rarity).map((p) => p.name), ["Kaden's Pot", 'Little Universe', 'Living Current', "Evan's Pot", 'Old boot', 'Ember Heart']);
  assert.equal(POTS3[0].rarity, undefined);
  const paint = (p) => Array.from({ length: 200 }, (_, i) => p.surface((i % 20) / 20 + 0.01, Math.floor(i / 20) / 10 + 0.05, false).c.join()).join();
  assert.equal(new Set(mosaics.map(paint)).size, 4);
});

test('the Snapjaw has a varied routine: long shut, long open, no jumps', async () => {
  const { act } = await import('../dist/meta/tree/Snapjaw.js');
  const all = Array.from({ length: 6000 }, (_, i) => act(i * 0.05, 3));
  assert.ok(all.every((a) => a.shut >= -0.2 && a.shut <= 1));
  for (let i = 1; i < all.length; i++) assert.ok(Math.abs(all[i].shut - all[i - 1].shut) < 0.45, 'jump at ' + i);
  assert.ok(all.filter((a) => a.shut > 0.9).length > 600 && all.filter((a) => a.shut < 0.15).length > 600);
  assert.ok(all.some((a) => a.lick > 0.9));
  assert.notEqual(act(10, 3).yaw, act(10, 4).yaw);
});

test('novelty pots: things are fixed to the belly, not sunk inside it', async () => {
  const { wallAt } = await import('../dist/meta/tree/NoveltyPots.js');
  const belly = [[0, -0.3], [0.1, -0.3], [0.24, -0.15], [0.19, 0]];
  assert.ok(Math.abs(wallAt(belly, -0.15) - 0.24) < 1e-9);
  assert.ok(wallAt(belly, -0.075) > 0.21);
});

test('flowers keep their own room: open heads do not grow into each other', async () => {
  const { flowerAt } = await import('../dist/meta/tree/SmallPlants.js');
  const { ROSETTE_DEFAULTS } = await import('../dist/meta/tree/Rosette.js');
  const { speciesOf } = await import('../dist/meta/tree/Species.js');
  for (let c = 0; c < 12; c++) {
    const sp = speciesOf('flower-' + c);
    for (const seed of [1, 5, 77, 9137]) {
      for (const p of [0.5, 0.7, 1]) {
        const { eyes } = flowerAt({ ...ROSETTE_DEFAULTS, leaves: 60 }, seed, p, sp);
        const open = eyes.filter((e) => e.stage >= 0.8);
        for (let i = 0; i < open.length; i++) {
          for (let j = i + 1; j < open.length; j++) {
            const d = Math.hypot(...open[i].pos.map((v, k) => v - open[j].pos[k]));
            assert.ok(d > sp.flower.petal * 1.4, `flower-${c} seed ${seed} at ${p}: heads ${d.toFixed(3)} apart`);
          }
        }
      }
    }
  }
});

test('bent pots keep their inner wall clear of the soil', async () => {
  const { POTS3 } = await import('../dist/meta/tree/TreePots3D.js');
  const v = new THREE.Vector3();
  for (const p of POTS3.filter((q) => q.warp)) {
    const inner = p.outer.at(-1)[0] - p.lip;
    for (let k = 0; k < 64; k++) {
      for (const y of [-0.004, -p.depth, -p.depth - 0.012]) {
        const a = (k / 64) * Math.PI * 2;
        v.set(Math.cos(a) * inner, y, Math.sin(a) * inner);
        p.warp(v, p.outer[0][1]);
        assert.ok(Math.hypot(v.x, v.z) > inner - 0.008, `${p.name} at ${k}, ${y}`);
      }
    }
  }
});

test('a stem at the soil is carried on under it; one in the air or outside the pot is left alone', async () => {
  const { bury, BURY } = await import('../dist/meta/tree/Ground.js');
  const bowl = { soil: () => 0.005, inner: () => 0.2 };
  const feet = [];
  const stem = bury(bowl, [[0, 0, 0], [0, 0.1, 0]], 0.006, feet);
  assert.equal(stem.length, 3);
  assert.equal(stem[0][1], -BURY);
  assert.equal(bury(bowl, [[0.01, 0.1, 0], [0.01, 0.2, 0]], 0.006, feet).length, 2);
  assert.equal(bury(bowl, [[0.3, 0, 0], [0.3, -0.1, 0]], 0.006, feet).length, 2);
  bury(bowl, [[0.002, 0, 0], [0, 0.1, 0]], 0.008, feet);
  assert.deepEqual(feet, [{ x: 0, z: 0, r: 0.008 }]);
});
